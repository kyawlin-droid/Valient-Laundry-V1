<?php
/**
 * /api/couriers.php (Admin Only)
 * GET    : List approved couriers (optionally ?active_only=1)
 * POST   : Manually create an approved & active courier account
 * PUT    : Update courier profile, vehicle, availability, or active status
 * DELETE : Deactivate courier (or permanently delete only if no assignments/proofs exist)
 */

declare(strict_types=1);

require_once __DIR__ . '/../includes/bootstrap.php';

requireMethod('GET', 'POST', 'PUT', 'DELETE');
$admin = requireRole('Admin');
$method = strtoupper($_SERVER['REQUEST_METHOD']);

try {
    $pdo = getPDO();

    if ($method === 'GET') {
        $activeOnly = !empty($_GET['active_only']);
        $sql = "SELECT cr.courier_id, cr.vehicle_type, cr.plate_number, cr.availability_status, cr.current_zone,
                       sp.profile_id, sp.full_name, sp.phone_number, sp.assigned_zone,
                       u.user_id, u.email, u.is_active, u.approval_status, u.created_at,
                       (SELECT COUNT(*)
                        FROM courier_assignments ca
                        WHERE ca.courier_id = cr.courier_id
                          AND ca.assignment_status IN ('Assigned', 'On the Way')) AS active_tasks,
                       (SELECT COUNT(*)
                        FROM courier_assignments ca2
                        WHERE ca2.courier_id = cr.courier_id
                          AND ca2.assignment_status = 'Completed') AS completed_tasks
                FROM couriers cr
                INNER JOIN staff_profiles sp ON sp.profile_id = cr.staff_profile_id
                INNER JOIN users u ON u.user_id = sp.user_id
                WHERE u.role = 'Courier' AND u.approval_status = 'Approved'";
        if ($activeOnly) {
            $sql .= ' AND u.is_active = 1';
        }
        $sql .= ' ORDER BY u.is_active DESC, sp.full_name ASC';

        $stmt = $pdo->query($sql);
        jsonSuccess($stmt->fetchAll());
    }

    if ($method === 'POST') {
        $body = readJsonBody();
        $fullName    = trim((string) ($body['full_name'] ?? ''));
        $email       = strtolower(trim((string) ($body['email'] ?? '')));
        $phoneRaw    = trim((string) ($body['phone_number'] ?? ''));
        $password    = (string) ($body['password'] ?? '');
        $vehicleType = trim((string) ($body['vehicle_type'] ?? 'Motorcycle'));
        $plateNumber = trim((string) ($body['plate_number'] ?? ''));
        $zone        = trim((string) ($body['current_zone'] ?? 'Jababeka I'));
        $avail       = trim((string) ($body['availability_status'] ?? 'Available'));

        if ($fullName === '' || $email === '' || $phoneRaw === '' || $password === '') {
            jsonError('Full name, email, phone number, and password are required.', 422);
        }
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            jsonError('Invalid email address.', 422);
        }
        $phone = normalizeValidPhone($phoneRaw);
        if ($phone === null) {
            jsonError('Invalid phone number (9 to 15 digits).', 422);
        }
        $pwErr = validateStrongPassword($password);
        if ($pwErr !== null) {
            jsonError($pwErr, 422);
        }
        if (!in_array($avail, ['Available', 'Busy', 'Offline'], true)) {
            jsonError('Invalid availability status.', 422);
        }

        $dupEmail = $pdo->prepare('SELECT 1 FROM users WHERE email = ? LIMIT 1');
        $dupEmail->execute([$email]);
        if ($dupEmail->fetch()) {
            jsonError('An account with this email already exists.', 409);
        }

        $dupPhone = $pdo->prepare('SELECT 1 FROM staff_profiles WHERE phone_number = ? LIMIT 1');
        $dupPhone->execute([$phone]);
        if ($dupPhone->fetch()) {
            jsonError('This phone number is already in use.', 409);
        }

        $pdo->beginTransaction();

        $insUser = $pdo->prepare(
            "INSERT INTO users (email, password_hash, role, approval_status, approved_by, approved_at, is_active)
             VALUES (?, ?, 'Courier', 'Approved', ?, NOW(), 1)"
        );
        $insUser->execute([$email, password_hash($password, PASSWORD_DEFAULT), (int) $admin['user_id']]);
        $userId = (int) $pdo->lastInsertId();

        $insProf = $pdo->prepare(
            'INSERT INTO staff_profiles (user_id, full_name, phone_number, assigned_zone) VALUES (?, ?, ?, ?)'
        );
        $insProf->execute([$userId, $fullName, $phone, $zone]);
        $profileId = (int) $pdo->lastInsertId();

        $insCourier = $pdo->prepare(
            'INSERT INTO couriers (staff_profile_id, vehicle_type, plate_number, availability_status, current_zone)
             VALUES (?, ?, ?, ?, ?)'
        );
        $insCourier->execute([$profileId, $vehicleType ?: 'Motorcycle', $plateNumber ?: null, $avail, $zone]);
        $courierId = (int) $pdo->lastInsertId();

        $pdo->commit();

        jsonSuccess(['courier_id' => $courierId, 'user_id' => $userId, 'full_name' => $fullName], 201, "Courier {$fullName} created.");
    }

    if ($method === 'PUT') {
        $body = readJsonBody();
        $courierId = (int) ($body['courier_id'] ?? 0);
        if ($courierId <= 0) {
            jsonError('Valid courier_id is required.', 422);
        }

        $stmt = $pdo->prepare(
            'SELECT cr.*, sp.profile_id, sp.user_id, sp.full_name, sp.phone_number, u.is_active
             FROM couriers cr
             INNER JOIN staff_profiles sp ON sp.profile_id = cr.staff_profile_id
             INNER JOIN users u ON u.user_id = sp.user_id
             WHERE cr.courier_id = ? LIMIT 1'
        );
        $stmt->execute([$courierId]);
        $existing = $stmt->fetch();
        if (!$existing) {
            jsonError('Courier not found.', 404);
        }

        $fullName    = trim((string) ($body['full_name'] ?? $existing['full_name']));
        $phoneRaw    = trim((string) ($body['phone_number'] ?? $existing['phone_number']));
        $vehicleType = trim((string) ($body['vehicle_type'] ?? $existing['vehicle_type']));
        $plateNumber = array_key_exists('plate_number', $body) ? trim((string) $body['plate_number']) : $existing['plate_number'];
        $zone        = trim((string) ($body['current_zone'] ?? $existing['current_zone']));
        $avail       = trim((string) ($body['availability_status'] ?? $existing['availability_status']));
        $isActive    = array_key_exists('is_active', $body) ? (int) (bool) $body['is_active'] : (int) $existing['is_active'];

        if ($fullName === '') {
            jsonError('Courier full name is required.', 422);
        }
        $phone = normalizeValidPhone($phoneRaw);
        if ($phone === null) {
            jsonError('Invalid phone number.', 422);
        }
        if (!in_array($avail, ['Available', 'Busy', 'Offline'], true)) {
            jsonError('Invalid availability status.', 422);
        }

        $dupPhone = $pdo->prepare('SELECT 1 FROM staff_profiles WHERE phone_number = ? AND profile_id <> ? LIMIT 1');
        $dupPhone->execute([$phone, (int) $existing['profile_id']]);
        if ($dupPhone->fetch()) {
            jsonError('This phone number is already used by another staff member.', 409);
        }

        $pdo->beginTransaction();

        $pdo->prepare('UPDATE staff_profiles SET full_name = ?, phone_number = ?, assigned_zone = ? WHERE profile_id = ?')
            ->execute([$fullName, $phone, $zone, (int) $existing['profile_id']]);

        $pdo->prepare(
            'UPDATE couriers SET vehicle_type = ?, plate_number = ?, availability_status = ?, current_zone = ? WHERE courier_id = ?'
        )->execute([$vehicleType ?: 'Motorcycle', $plateNumber ?: null, $avail, $zone, $courierId]);

        $pdo->prepare('UPDATE users SET is_active = ? WHERE user_id = ?')
            ->execute([$isActive, (int) $existing['user_id']]);

        $pdo->commit();

        jsonSuccess(['courier_id' => $courierId, 'is_active' => $isActive], 200, "Courier {$fullName} updated.");
    }

    if ($method === 'DELETE') {
        $courierId = (int) ($_GET['courier_id'] ?? 0);
        if ($courierId <= 0) {
            $body = readJsonBody();
            $courierId = (int) ($body['courier_id'] ?? 0);
        }
        if ($courierId <= 0) {
            jsonError('Valid courier_id is required.', 422);
        }

        $stmt = $pdo->prepare(
            'SELECT cr.courier_id, sp.user_id, sp.full_name
             FROM couriers cr
             INNER JOIN staff_profiles sp ON sp.profile_id = cr.staff_profile_id
             WHERE cr.courier_id = ? LIMIT 1'
        );
        $stmt->execute([$courierId]);
        $courier = $stmt->fetch();
        if (!$courier) {
            jsonError('Courier not found.', 404);
        }

        // Check active assignments before deactivating
        $actStmt = $pdo->prepare(
            "SELECT COUNT(*) FROM courier_assignments
             WHERE courier_id = ? AND assignment_status IN ('Assigned', 'On the Way')"
        );
        $actStmt->execute([$courierId]);
        if ((int) $actStmt->fetchColumn() > 0) {
            jsonError('Cannot deactivate courier while they still have active Assigned or On the Way tasks.', 409);
        }

        // Soft-deactivate so delivery history is preserved
        $pdo->prepare('UPDATE users SET is_active = 0 WHERE user_id = ?')->execute([(int) $courier['user_id']]);
        $pdo->prepare("UPDATE couriers SET availability_status = 'Offline' WHERE courier_id = ?")->execute([$courierId]);

        jsonSuccess(['courier_id' => $courierId, 'is_active' => 0], 200, "Courier {$courier['full_name']} deactivated (history preserved).");
    }
} catch (Throwable $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    jsonError('Courier operation failed.', 500);
}
