<?php
/**
 * GET /api/assignments.php
 * - Admin: returns orders eligible for assignment + current assignments list.
 * - Courier: returns courier dashboard KPIs, active task queue (Express prioritized), and completed delivery history.
 */

declare(strict_types=1);

require_once __DIR__ . '/../includes/bootstrap.php';

requireMethod('GET');
$user = requireAuth();

try {
    $pdo = getPDO();

    if ($user['role'] === 'Admin') {
        $eligibleStmt = $pdo->query(
            "SELECT o.order_id, o.order_code, o.service_type, o.priority, o.pickup_method,
                    o.return_method, o.status, o.service_deadline, o.delivery_eligible_at,
                    c.full_name AS customer_name, c.phone_number AS customer_phone,
                    c.address, c.zone_area,
                    CASE
                        WHEN o.status = 'Awaiting pickup' AND o.pickup_method = 'COURIER_PICKUP' THEN 'PICKUP'
                        WHEN o.status = 'Ready for delivery' AND o.return_method = 'COURIER_DELIVERY' THEN 'DELIVERY'
                        ELSE NULL
                    END AS needed_task_type
             FROM orders o
             INNER JOIN customers c ON c.customer_id = o.customer_id
             WHERE (
                 (o.status = 'Awaiting pickup' AND o.pickup_method = 'COURIER_PICKUP')
                 OR (o.status = 'Ready for delivery' AND o.return_method = 'COURIER_DELIVERY')
             )
             AND NOT EXISTS (
                 SELECT 1 FROM courier_assignments ca
                 WHERE ca.order_id = o.order_id
                   AND ca.assignment_status IN ('Assigned', 'On the Way')
                   AND ca.task_type = (
                       CASE WHEN o.status = 'Awaiting pickup' THEN 'PICKUP' ELSE 'DELIVERY' END
                   )
             )
             ORDER BY (o.priority = 'Express') DESC, o.created_at ASC"
        );

        $assignedStmt = $pdo->query(
            "SELECT ca.*, o.order_code, o.service_type, o.priority, o.status AS order_status,
                    o.service_deadline, o.weight_kg, o.total_price,
                    c.full_name AS customer_name, c.address, c.zone_area,
                    sp.full_name AS courier_name, sp.phone_number AS courier_phone
             FROM courier_assignments ca
             INNER JOIN orders o ON o.order_id = ca.order_id
             INNER JOIN customers c ON c.customer_id = o.customer_id
             INNER JOIN couriers cr ON cr.courier_id = ca.courier_id
             INNER JOIN staff_profiles sp ON sp.profile_id = cr.staff_profile_id
             WHERE ca.assignment_status IN ('Assigned', 'On the Way')
             ORDER BY (o.priority = 'Express') DESC, ca.priority_rank ASC, ca.shift_date ASC"
        );

        jsonSuccess([
            'eligible_orders'    => $eligibleStmt->fetchAll(),
            'active_assignments' => $assignedStmt->fetchAll(),
        ]);
    }

    // Courier role
    $courierId = (int) ($user['courier_id'] ?? 0);
    if ($courierId <= 0) {
        jsonError('Courier profile not found.', 403);
    }

    $queueStmt = $pdo->prepare(
        "SELECT ca.*, o.order_code, o.service_type, o.priority, o.status AS order_status,
                o.service_deadline, o.delivery_eligible_at, o.weight_kg, o.total_price,
                o.package_details, o.notes AS order_notes,
                c.full_name AS customer_name, c.phone_number AS customer_phone,
                c.address, c.zone_area, c.latitude, c.longitude, c.whatsapp_opt_in
         FROM courier_assignments ca
         INNER JOIN orders o ON o.order_id = ca.order_id
         INNER JOIN customers c ON c.customer_id = o.customer_id
         WHERE ca.courier_id = ?
           AND ca.assignment_status IN ('Assigned', 'On the Way')
         ORDER BY (o.priority = 'Express') DESC, ca.priority_rank ASC, ca.shift_date ASC, ca.assigned_at ASC"
    );
    $queueStmt->execute([$courierId]);
    $queue = $queueStmt->fetchAll();

    foreach ($queue as &$item) {
        if ($item['latitude'] === null || $item['longitude'] === null) {
            [$lat, $lng] = zoneDefaultCoords($item['zone_area']);
            $item['latitude'] = $lat;
            $item['longitude'] = $lng;
        } else {
            $item['latitude'] = (float) $item['latitude'];
            $item['longitude'] = (float) $item['longitude'];
        }
    }
    unset($item);

    $historyStmt = $pdo->prepare(
        "SELECT ca.*, o.order_code, o.service_type, o.priority, o.status AS order_status,
                o.weight_kg, o.total_price,
                c.full_name AS customer_name, c.address, c.zone_area,
                pod.recipient_name, pod.photo_path, pod.notes AS proof_notes, pod.created_at AS proof_created_at
         FROM courier_assignments ca
         INNER JOIN orders o ON o.order_id = ca.order_id
         INNER JOIN customers c ON c.customer_id = o.customer_id
         LEFT JOIN proof_of_delivery pod ON pod.assignment_id = ca.assignment_id
         WHERE ca.courier_id = ?
           AND ca.assignment_status = 'Completed'
         ORDER BY ca.completed_at DESC, ca.assigned_at DESC
         LIMIT 50"
    );
    $historyStmt->execute([$courierId]);
    $history = $historyStmt->fetchAll();

    $pendingCount = 0;
    $inTransitCount = 0;
    foreach ($queue as $q) {
        if ($q['assignment_status'] === 'Assigned') {
            $pendingCount++;
        } else {
            $inTransitCount++;
        }
    }

    jsonSuccess([
        'stats' => [
            'assigned_total' => count($queue),
            'pending_tasks'  => $pendingCount,
            'in_transit'     => $inTransitCount,
            'completed'      => count($history),
        ],
        'queue'   => $queue,
        'history' => $history,
    ]);
} catch (Throwable $e) {
    jsonError('Failed to load assignments.', 500);
}
