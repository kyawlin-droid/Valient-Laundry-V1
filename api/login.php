<?php
/**
 * POST /api/login.php
 * Authenticates Admin or Courier using email + password (bcrypt).
 * Enforces:
 *   - Rapid repeated login request throttling per IP
 *   - Maximum 5 consecutive failed attempts -> 15-minute lockout stored in MySQL
 *   - Approval status checks (Pending / Rejected cannot sign in)
 *   - Active account check (Deactivated cannot sign in)
 *   - Generic error messages so email existence is not leaked
 */

declare(strict_types=1);

require_once __DIR__ . '/../includes/bootstrap.php';

requireMethod('POST');

$body = readJsonBody();
$email = strtolower(trim((string) ($body['email'] ?? '')));
$password = (string) ($body['password'] ?? '');

if ($email === '' || $password === '') {
    jsonError('Email and password are required.', 422);
}

$ip = getClientIp();

try {
    $pdo = getPDO();

    // 1. Basic rapid-request throttling: > 10 failed attempts from same IP in last 60s
    $rateStmt = $pdo->prepare(
        'SELECT COUNT(*) FROM login_attempts
         WHERE ip_address = ? AND success = 0 AND attempted_at >= DATE_SUB(NOW(), INTERVAL 60 SECOND)'
    );
    $rateStmt->execute([$ip]);
    if ((int) $rateStmt->fetchColumn() >= 10) {
        jsonError('Too many login requests. Please wait a minute before trying again.', 429);
    }

    // 2. Look up user
    $stmt = $pdo->prepare(
        'SELECT u.user_id, u.email, u.password_hash, u.role, u.approval_status, u.is_active,
                u.failed_attempts, u.locked_until,
                sp.profile_id, sp.full_name, sp.phone_number, sp.assigned_zone,
                c.courier_id, c.vehicle_type, c.plate_number, c.availability_status
         FROM users u
         INNER JOIN staff_profiles sp ON sp.user_id = u.user_id
         LEFT JOIN couriers c ON c.staff_profile_id = sp.profile_id
         WHERE u.email = ?
         LIMIT 1'
    );
    $stmt->execute([$email]);
    $row = $stmt->fetch();

    // Check if account is currently locked (or unknown email with >=5 recent failures from this IP+email)
    if ($row && !empty($row['locked_until'])) {
        $lockedUntil = new DateTimeImmutable($row['locked_until'], new DateTimeZone('Asia/Jakarta'));
        $now = wibNow();
        if ($lockedUntil > $now) {
            $minsLeft = (int) ceil(($lockedUntil->getTimestamp() - $now->getTimestamp()) / 60);
            $pdo->prepare('INSERT INTO login_attempts (ip_address, email, success) VALUES (?, ?, 0)')
                ->execute([$ip, $email]);
            jsonError(
                "Too many failed login attempts. Login is temporarily locked for {$minsLeft} minute(s).",
                429
            );
        }
    } elseif (!$row) {
        $unkStmt = $pdo->prepare(
            'SELECT COUNT(*) FROM login_attempts
             WHERE ip_address = ? AND email = ? AND success = 0
               AND attempted_at >= DATE_SUB(NOW(), INTERVAL 15 MINUTE)'
        );
        $unkStmt->execute([$ip, $email]);
        if ((int) $unkStmt->fetchColumn() >= 5) {
            $pdo->prepare('INSERT INTO login_attempts (ip_address, email, success) VALUES (?, ?, 0)')
                ->execute([$ip, $email]);
            jsonError('Too many failed login attempts. Login is temporarily locked for 15 minute(s).', 429);
        }
    }

    // 3. Verify password
    if (!$row || !password_verify($password, $row['password_hash'])) {
        $pdo->prepare('INSERT INTO login_attempts (ip_address, email, success) VALUES (?, ?, 0)')
            ->execute([$ip, $email]);

        if ($row) {
            $newAttempts = (int) $row['failed_attempts'] + 1;
            if ($newAttempts >= 5) {
                $pdo->prepare(
                    'UPDATE users
                     SET failed_attempts = ?, last_failed_at = NOW(),
                         locked_until = DATE_ADD(NOW(), INTERVAL 15 MINUTE)
                     WHERE user_id = ?'
                )->execute([$newAttempts, (int) $row['user_id']]);

                jsonError('Too many failed login attempts. Account login is temporarily locked for 15 minutes.', 429);
            } else {
                $pdo->prepare(
                    'UPDATE users SET failed_attempts = ?, last_failed_at = NOW(), locked_until = NULL WHERE user_id = ?'
                )->execute([$newAttempts, (int) $row['user_id']]);
            }
        }

        jsonError('Invalid email or password.', 401);
    }

    // 4. Password matched — check approval and active status
    if ($row['approval_status'] === 'Pending') {
        jsonError('Your account is pending Admin approval. Please wait for an Admin to approve your registration.', 403, ['code' => 'pending_approval']);
    }

    if ($row['approval_status'] === 'Rejected') {
        jsonError('Your registration was rejected by an Admin and cannot be used to sign in.', 403, ['code' => 'rejected']);
    }

    if ((int) $row['is_active'] !== 1) {
        jsonError('This staff account has been deactivated by an Admin.', 403, ['code' => 'deactivated']);
    }

    if ($row['role'] === 'Courier' && empty($row['courier_id'])) {
        jsonError('Courier profile is not configured for this account.', 403);
    }

    // 5. Success: reset failed attempt counter & lockout
    $pdo->prepare(
        'UPDATE users SET failed_attempts = 0, locked_until = NULL, last_failed_at = NULL WHERE user_id = ?'
    )->execute([(int) $row['user_id']]);

    $pdo->prepare('INSERT INTO login_attempts (ip_address, email, success) VALUES (?, ?, 1)')
        ->execute([$ip, $email]);

    session_regenerate_id(true);

    $userSession = [
        'user_id'         => (int) $row['user_id'],
        'profile_id'      => (int) $row['profile_id'],
        'courier_id'      => $row['courier_id'] ? (int) $row['courier_id'] : null,
        'email'           => $row['email'],
        'full_name'       => $row['full_name'],
        'phone_number'    => $row['phone_number'],
        'role'            => $row['role'],
        'approval_status' => $row['approval_status'],
        'assigned_zone'   => $row['assigned_zone'],
    ];

    $_SESSION['user'] = $userSession;

    jsonSuccess($userSession, 200, 'Signed in successfully.');
} catch (Throwable $e) {
    jsonError('Database error while signing in.', 500);
}
