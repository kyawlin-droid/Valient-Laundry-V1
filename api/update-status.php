<?php
/**
 * POST /api/update-status.php
 * Allows a Courier (for their own task) or Admin to advance task status to "On the Way"
 * (and updates the order status to "On the way to pickup" or "On the way to customer").
 * Completing a task ("Picked up" / "Delivered") requires proof upload via /api/upload-proof.php.
 */

declare(strict_types=1);

require_once __DIR__ . '/../includes/bootstrap.php';

requireMethod('POST');
$user = requireAuth();

$body = readJsonBody();
$assignmentId = (int) ($body['assignment_id'] ?? 0);
$targetStatus = trim((string) ($body['status'] ?? ''));
$notes        = trim((string) ($body['notes'] ?? ''));

if ($assignmentId <= 0 || $targetStatus === '') {
    jsonError('assignment_id and status are required.', 422);
}

try {
    $pdo = getPDO();
    $pdo->beginTransaction();

    $stmt = $pdo->prepare(
        'SELECT ca.*, o.status AS order_status, o.order_code, o.delivery_eligible_at
         FROM courier_assignments ca
         INNER JOIN orders o ON o.order_id = ca.order_id
         WHERE ca.assignment_id = ?
         FOR UPDATE'
    );
    $stmt->execute([$assignmentId]);
    $task = $stmt->fetch();

    if (!$task) {
        $pdo->rollBack();
        jsonError('Assignment not found.', 404);
    }

    if ($user['role'] === 'Courier' && (int) $task['courier_id'] !== (int) $user['courier_id']) {
        $pdo->rollBack();
        jsonError('Access denied. This task is not assigned to you.', 403);
    }

    if ($task['assignment_status'] === 'Completed' || $task['assignment_status'] === 'Cancelled') {
        $pdo->rollBack();
        jsonError('This assignment is already closed.', 409);
    }

    if ($targetStatus === 'On the Way') {
        if ($task['assignment_status'] !== 'Assigned') {
            $pdo->rollBack();
            jsonError('Task is already in progress.', 409);
        }

        if ($task['task_type'] === 'DELIVERY' && !empty($task['delivery_eligible_at'])) {
            $eligible = new DateTimeImmutable($task['delivery_eligible_at'], new DateTimeZone('Asia/Jakarta'));
            if ($eligible > wibNow()) {
                $pdo->rollBack();
                jsonError('This Next Day order is not eligible for delivery until ' . $eligible->format('d M H:i') . ' WIB.', 409);
            }
        }

        $newOrderStatus = $task['task_type'] === 'PICKUP' ? 'On the way to pickup' : 'On the way to customer';

        $pdo->prepare("UPDATE courier_assignments SET assignment_status = 'On the Way' WHERE assignment_id = ?")
            ->execute([$assignmentId]);

        $pdo->prepare('UPDATE orders SET status = ? WHERE order_id = ?')
            ->execute([$newOrderStatus, (int) $task['order_id']]);

        recordStatusHistory(
            $pdo,
            (int) $task['order_id'],
            $assignmentId,
            $newOrderStatus,
            (int) $user['user_id'],
            $notes !== '' ? $notes : 'Courier started route'
        );

        $pdo->commit();

        jsonSuccess([
            'assignment_id'     => $assignmentId,
            'assignment_status' => 'On the Way',
            'order_status'      => $newOrderStatus,
        ], 200, "Order {$task['order_code']} updated to {$newOrderStatus}.");
    }

    if (in_array($targetStatus, ['Delivered', 'Picked up', 'Completed'], true)) {
        $pdo->rollBack();
        jsonError('Completing a pickup or delivery requires uploading Proof of Delivery via /api/upload-proof.php.', 422);
    }

    $pdo->rollBack();
    jsonError('Unsupported status transition.', 422);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    jsonError('Failed to update status.', 500);
}
