<?php
/**
 * GET /api/dashboard.php
 * Admin-only operational KPIs, recent order activity, and GIS map markers.
 */

declare(strict_types=1);

require_once __DIR__ . '/../includes/bootstrap.php';

requireMethod('GET');
requireRole('Admin');

try {
    $pdo = getPDO();

    $statsStmt = $pdo->query(
        "SELECT
            COUNT(*) AS total_orders,
            SUM(CASE WHEN status IN ('Awaiting pickup', 'Awaiting drop-off', 'At branch', 'Processing', 'Ready for delivery') THEN 1 ELSE 0 END) AS pending_orders,
            SUM(CASE WHEN priority = 'Express' AND status NOT IN ('Delivered', 'Cancelled') THEN 1 ELSE 0 END) AS express_orders,
            SUM(CASE WHEN status IN ('On the way to pickup', 'Picked up', 'On the way to customer') THEN 1 ELSE 0 END) AS active_deliveries,
            SUM(CASE WHEN status = 'Delivered' THEN 1 ELSE 0 END) AS completed_deliveries
         FROM orders"
    );
    $stats = $statsStmt->fetch() ?: [];

    $recentStmt = $pdo->query(
        "SELECT o.order_id, o.order_code, o.service_type, o.priority, o.status,
                o.service_deadline, o.total_price, o.created_at,
                c.full_name AS customer_name, c.zone_area
         FROM orders o
         INNER JOIN customers c ON c.customer_id = o.customer_id
         ORDER BY (o.priority = 'Express') DESC, o.created_at DESC
         LIMIT 8"
    );
    $recent = $recentStmt->fetchAll();

    $mapStmt = $pdo->query(
        "SELECT o.order_id, o.order_code, o.service_type, o.priority, o.status,
                o.service_deadline, c.full_name AS customer_name, c.address,
                c.zone_area, c.latitude, c.longitude
         FROM orders o
         INNER JOIN customers c ON c.customer_id = o.customer_id
         WHERE o.status <> 'Cancelled'
         ORDER BY (o.priority = 'Express') DESC, o.created_at DESC
         LIMIT 50"
    );
    $markers = $mapStmt->fetchAll();

    foreach ($markers as &$m) {
        if ($m['latitude'] === null || $m['longitude'] === null) {
            [$lat, $lng] = zoneDefaultCoords($m['zone_area']);
            $m['latitude'] = $lat;
            $m['longitude'] = $lng;
        } else {
            $m['latitude'] = (float) $m['latitude'];
            $m['longitude'] = (float) $m['longitude'];
        }
    }
    unset($m);

    $pendingRegCount = (int) $pdo->query(
        "SELECT COUNT(*) FROM users WHERE role = 'Courier' AND approval_status = 'Pending'"
    )->fetchColumn();

    jsonSuccess([
        'stats' => [
            'total_orders'          => (int) ($stats['total_orders'] ?? 0),
            'pending_orders'        => (int) ($stats['pending_orders'] ?? 0),
            'express_orders'        => (int) ($stats['express_orders'] ?? 0),
            'active_deliveries'     => (int) ($stats['active_deliveries'] ?? 0),
            'completed_deliveries'  => (int) ($stats['completed_deliveries'] ?? 0),
            'pending_registrations' => $pendingRegCount,
        ],
        'recent_orders' => $recent,
        'map_markers'   => $markers,
    ]);
} catch (Throwable $e) {
    jsonError('Failed to load dashboard data.', 500);
}
