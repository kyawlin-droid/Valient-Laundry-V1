<?php
/**
 * POST /api/assign-courier.php
 * Assigns an order task (PICKUP or DELIVERY) to a courier while preventing duplicate active assignments.
 */

declare(strict_types=1);

require_once __DIR__ . '/../includes/bootstrap.php';

requireMethod('POST');
$admin = requireRole('Admin');

$body = readJsonBody();
$orderId   = (int) ($body['order_id'] ?? 0);
$courierId = (int) ($body['courier_id'] ?? 0);
$taskType  = strtoupper(trim((string) ($body['task_type'] ?? '')));
$shiftDate = trim((string) ($body['shift_date'] ?? wibNow()->format('Y-m-d')));

if ($orderId <= 0 || $courierId <= 0) {
    jsonError('Valid order_id and courier_id are required.', 422);
}
if (!in_array($taskType, ['PICKUP', 'DELIVERY'], true)) {
    jsonError('task_type must be PICKUP or DELIVERY.', 422);
}
if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $shiftDate)) {
    jsonError('shift_date must be in YYYY-MM-DD format.', 422);
}

try {
    $pdo = getPDO();
    $pdo->beginTransaction();

    $ordStmt = $pdo->prepare('SELECT * FROM orders WHERE order_id = ? FOR UPDATE');
    $ordStmt->execute([$orderId]);
    $order = $ordStmt->fetch();
    if (!$order) {
        $pdo->rollBack();
        jsonError('Order not found.', 404);
    }

    if ($taskType === 'PICKUP' && ($order['pickup_method'] !== 'COURIER_PICKUP' || $order['status'] !== 'Awaiting pickup')) {
        $pdo->rollBack();
        jsonError('Order is not awaiting courier pickup.', 409);
    }
    if ($taskType === 'DELIVERY' && ($order['return_method'] !== 'COURIER_DELIVERY' || $order['status'] !== 'Ready for delivery')) {
        $pdo->rollBack();
        jsonError('Order is not ready for courier delivery.', 409);
    }

    $crStmt = $pdo->prepare(
        "SELECT cr.courier_id, sp.full_name
         FROM couriers cr
         INNER JOIN staff_profiles sp ON sp.profile_id = cr.staff_profile_id
         INNER JOIN users u ON u.user_id = sp.user_id
         WHERE cr.courier_id = ? AND u.is_active = 1 AND u.approval_status = 'Approved' AND u.role = 'Courier'
         LIMIT 1"
    );
    $crStmt->execute([$courierId]);
    $courier = $crStmt->fetch();
    if (!$courier) {
        $pdo->rollBack();
        jsonError('Selected courier not found or inactive.', 404);
    }

    // Prevent duplicate active assignment for the same order & task_type
    $dupStmt = $pdo->prepare(
        "SELECT assignment_id FROM courier_assignments
         WHERE order_id = ? AND task_type = ? AND assignment_status IN ('Assigned', 'On the Way')
         LIMIT 1"
    );
    $dupStmt->execute([$orderId, $taskType]);
    if ($dupStmt->fetch()) {
        $pdo->rollBack();
        jsonError("This order already has an active {$taskType} courier assignment.", 409);
    }

    $priorityRank = $order['service_type'] === 'Express' ? 1 : ($order['service_type'] === 'Next Day' ? 2 : 3);

    $insStmt = $pdo->prepare(
        "INSERT INTO courier_assignments (order_id, courier_id, task_type, priority_rank, shift_date, assignment_status, assigned_by)
         VALUES (?, ?, ?, ?, ?, 'Assigned', ?)"
    );
    $insStmt->execute([$orderId, $courierId, $taskType, $priorityRank, $shiftDate, (int) $admin['user_id']]);
    $assignmentId = (int) $pdo->lastInsertId();

    recordStatusHistory(
        $pdo,
        $orderId,
        $assignmentId,
        'Assigned',
        (int) $admin['user_id'],
        "{$taskType} assigned to {$courier['full_name']}"
    );

    $pdo->commit();

    jsonSuccess([
        'assignment_id' => $assignmentId,
        'order_id'      => $orderId,
        'courier_id'    => $courierId,
        'courier_name'  => $courier['full_name'],
        'task_type'     => $taskType,
        'shift_date'    => $shiftDate,
        'priority_rank' => $priorityRank,
    ], 201, "Assigned {$order['order_code']} ({$taskType}) to {$courier['full_name']}.");
} catch (Throwable $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    jsonError('Failed to assign courier.', 500);
}
