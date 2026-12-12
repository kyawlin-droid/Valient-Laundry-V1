<?php
/**
 * POST /api/upload-proof.php (multipart/form-data)
 * Uploads a proof photo (JPEG/PNG/WebP, max 10 MB), saves recipient_name & notes,
 * marks the assignment Completed, and transitions the order to "Picked up" or "Delivered".
 */

declare(strict_types=1);

require_once __DIR__ . '/../includes/bootstrap.php';

requireMethod('POST');
$user = requireAuth();

$assignmentId  = (int) ($_POST['assignment_id'] ?? 0);
$recipientName = trim((string) ($_POST['recipient_name'] ?? ''));
$notes         = trim((string) ($_POST['notes'] ?? ''));

if ($assignmentId <= 0) {
    jsonError('Valid assignment_id is required.', 422);
}
if ($recipientName === '') {
    jsonError('Recipient name is required.', 422);
}
if (empty($_FILES['photo']) || $_FILES['photo']['error'] !== UPLOAD_ERR_OK) {
    jsonError('A proof photo file is required.', 422);
}

$file = $_FILES['photo'];
$maxBytes = 10 * 1024 * 1024;
if ($file['size'] <= 0 || $file['size'] > $maxBytes) {
    jsonError('Proof photo must be between 1 byte and 10 MB.', 422);
}

$finfo = new finfo(FILEINFO_MIME_TYPE);
$mimeType = $finfo->file($file['tmp_name']);
$allowedMimes = [
    'image/jpeg' => 'jpg',
    'image/png'  => 'png',
    'image/webp' => 'webp',
];
if (!isset($allowedMimes[$mimeType])) {
    jsonError('Proof photo must be a JPEG, PNG, or WebP image.', 422);
}
$ext = $allowedMimes[$mimeType];

try {
    $pdo = getPDO();
    $pdo->beginTransaction();

    $stmt = $pdo->prepare(
        'SELECT ca.*, o.order_code, o.status AS order_status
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

    if ($task['assignment_status'] !== 'On the Way') {
        $pdo->rollBack();
        jsonError('Courier must mark the task "On the Way" before submitting proof.', 409);
    }

    $uploadDir = __DIR__ . '/../uploads/proofs';
    if (!is_dir($uploadDir) && !mkdir($uploadDir, 0755, true) && !is_dir($uploadDir)) {
        $pdo->rollBack();
        jsonError('Server upload directory could not be prepared.', 500);
    }

    $filename = sprintf('proof_%d_%s.%s', (int) $task['order_id'], bin2hex(random_bytes(8)), $ext);
    $destPath = $uploadDir . '/' . $filename;
    $relPath  = 'uploads/proofs/' . $filename;

    if (!move_uploaded_file($file['tmp_name'], $destPath)) {
        $pdo->rollBack();
        jsonError('Failed to save uploaded proof photo.', 500);
    }

    $proofType = $task['task_type'] === 'PICKUP' ? 'PICKUP' : 'DELIVERY';
    $finalOrderStatus = $task['task_type'] === 'PICKUP' ? 'Picked up' : 'Delivered';

    $insProof = $pdo->prepare(
        'INSERT INTO proof_of_delivery (order_id, assignment_id, courier_id, proof_type, recipient_name, photo_path, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    $insProof->execute([
        (int) $task['order_id'],
        $assignmentId,
        (int) $task['courier_id'],
        $proofType,
        $recipientName,
        $relPath,
        $notes !== '' ? $notes : null,
    ]);
    $proofId = (int) $pdo->lastInsertId();

    $pdo->prepare("UPDATE courier_assignments SET assignment_status = 'Completed', completed_at = NOW() WHERE assignment_id = ?")
        ->execute([$assignmentId]);

    $pdo->prepare('UPDATE orders SET status = ? WHERE order_id = ?')
        ->execute([$finalOrderStatus, (int) $task['order_id']]);

    recordStatusHistory(
        $pdo,
        (int) $task['order_id'],
        $assignmentId,
        $finalOrderStatus,
        (int) $user['user_id'],
        "Proof submitted (Recipient: {$recipientName})" . ($notes !== '' ? " - {$notes}" : '')
    );

    $pdo->commit();

    jsonSuccess([
        'proof_id'          => $proofId,
        'order_id'          => (int) $task['order_id'],
        'order_code'        => $task['order_code'],
        'assignment_id'     => $assignmentId,
        'assignment_status' => 'Completed',
        'order_status'      => $finalOrderStatus,
        'recipient_name'    => $recipientName,
        'photo_path'        => $relPath,
    ], 201, "Order {$task['order_code']} marked as {$finalOrderStatus}.");
} catch (Throwable $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    jsonError('Failed to upload proof of delivery.', 500);
}
