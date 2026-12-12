<?php
/**
 * Shared Bootstrap, Session Auth, RBAC, JSON Helpers & Business Rules.
 */

declare(strict_types=1);

date_default_timezone_set('Asia/Jakarta');

require_once __DIR__ . '/../config/database.php';

if (session_status() === PHP_SESSION_NONE) {
    $isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');

    session_set_cookie_params([
        'lifetime' => 0,
        'path'     => '/',
        'secure'   => $isHttps,
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();
}

function jsonResponse(array $payload, int $status = 200): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('X-Content-Type-Options: nosniff');
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function jsonSuccess($data = null, int $status = 200, string $message = ''): void
{
    $payload = ['success' => true, 'data' => $data];
    if ($message !== '') {
        $payload['message'] = $message;
    }
    jsonResponse($payload, $status);
}

function jsonError(string $message, int $status = 400, array $extra = []): void
{
    jsonResponse(array_merge(['success' => false, 'error' => $message], $extra), $status);
}

function readJsonBody(): array
{
    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') {
        return [];
    }
    $decoded = json_decode($raw, true);
    if (!is_array($decoded)) {
        jsonError('Invalid JSON request body.', 400);
    }
    return $decoded;
}

function requireMethod(string ...$methods): void
{
    $method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
    if (!in_array($method, $methods, true)) {
        jsonError('Method not allowed.', 405);
    }
}

function currentUser(): ?array
{
    return $_SESSION['user'] ?? null;
}

function getClientIp(): string
{
    $ip = $_SERVER['REMOTE_ADDR'] ?? '127.0.0.1';
    return substr((string) $ip, 0, 45);
}

function validateStrongPassword(string $password): ?string
{
    if (strlen($password) < 8) {
        return 'Password must be at least 8 characters long.';
    }
    if (!preg_match('/[A-Z]/', $password) || !preg_match('/[a-z]/', $password) || !preg_match('/\d/', $password)) {
        return 'Password must include uppercase, lowercase, and at least one number.';
    }
    return null;
}

function normalizeValidPhone(string $phone): ?string
{
    $cleaned = preg_replace('/[\s\-\(\)]+/', '', trim($phone));
    if (!preg_match('/^\+?\d{9,15}$/', (string) $cleaned)) {
        return null;
    }
    return $cleaned;
}

function requireAuth(): array
{
    $user = currentUser();
    if (!$user || empty($user['user_id']) || empty($user['role'])) {
        jsonError('Authentication required. Please sign in first.', 401);
    }

    // Re-verify live account status so deactivated/rejected accounts are blocked immediately
    $pdo = getPDO();
    $stmt = $pdo->prepare('SELECT role, approval_status, is_active FROM users WHERE user_id = ? LIMIT 1');
    $stmt->execute([(int) $user['user_id']]);
    $live = $stmt->fetch();

    if (!$live || $live['approval_status'] !== 'Approved' || (int) $live['is_active'] !== 1) {
        $_SESSION = [];
        session_destroy();
        jsonError('Your account is no longer active or approved.', 403);
    }

    $user['role'] = $live['role'];
    return $user;
}

function requireRole(string ...$roles): array
{
    $user = requireAuth();
    if (!in_array($user['role'], $roles, true)) {
        jsonError('Access denied. Insufficient permissions for this action.', 403);
    }
    return $user;
}

function wibNow(): DateTimeImmutable
{
    return new DateTimeImmutable('now', new DateTimeZone('Asia/Jakarta'));
}

function zoneDefaultCoords(string $zone): array
{
    $map = [
        'Jababeka I'   => [-6.2868, 107.1435],
        'Jababeka II'  => [-6.2942, 107.1578],
        'Jababeka III' => [-6.3025, 107.1684],
    ];
    return $map[$zone] ?? [-6.2910, 107.1530];
}

function computeIntakeDeadlines(string $serviceType, DateTimeImmutable $receivedAt): array
{
    $deadline = null;
    $eligibleAt = $receivedAt;
    $deliveryDate = $receivedAt->format('Y-m-d');

    if ($serviceType === 'Express') {
        $deadline = $receivedAt->modify('+4 hours');
        $deliveryDate = $receivedAt->format('Y-m-d');
    } elseif ($serviceType === 'Regular') {
        $deadline = $receivedAt->modify('+48 hours');
        $deliveryDate = $deadline->format('Y-m-d');
    } elseif ($serviceType === 'Next Day') {
        $nextDay = $receivedAt->modify('+1 day')->format('Y-m-d');
        $eligibleAt = new DateTimeImmutable($nextDay . ' 18:00:00', new DateTimeZone('Asia/Jakarta'));
        $deliveryDate = $nextDay;
    }

    return [
        'received_at'          => $receivedAt->format('Y-m-d H:i:s'),
        'service_deadline'     => $deadline ? $deadline->format('Y-m-d H:i:s') : null,
        'delivery_eligible_at' => $eligibleAt->format('Y-m-d H:i:s'),
        'delivery_date'        => $deliveryDate,
    ];
}

function generateOrderCode(PDO $pdo): string
{
    $stmt = $pdo->query("SELECT COALESCE(MAX(order_id), 248) + 249 AS next_num FROM orders");
    $row = $stmt->fetch();
    $num = (int) ($row['next_num'] ?? 249);

    // Ensure uniqueness even if rows were deleted
    for ($i = 0; $i < 20; $i++) {
        $code = 'VL-' . str_pad((string) ($num + $i), 4, '0', STR_PAD_LEFT);
        $chk = $pdo->prepare('SELECT 1 FROM orders WHERE order_code = ? LIMIT 1');
        $chk->execute([$code]);
        if (!$chk->fetch()) {
            return $code;
        }
    }
    return 'VL-' . strtoupper(substr(bin2hex(random_bytes(3)), 0, 6));
}

function recordStatusHistory(
    PDO $pdo,
    int $orderId,
    ?int $assignmentId,
    string $status,
    ?int $userId,
    ?string $notes = null
): void {
    $stmt = $pdo->prepare(
        'INSERT INTO delivery_status (order_id, assignment_id, status, updated_by, notes)
         VALUES (?, ?, ?, ?, ?)'
    );
    $stmt->execute([$orderId, $assignmentId, $status, $userId, $notes]);
}
