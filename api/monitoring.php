<?php
/**
 * GET /api/monitoring.php
 * Admin delivery monitoring: all courier assignments + proof of delivery records.
 */

declare(strict_types=1);

require_once __DIR__ . '/../includes/bootstrap.php';

requireMethod('GET');
requireRole('Admin');

try {
    $pdo = getPDO();

    $assignments = $pdo->query(
        "SELECT ca.*, o.order_code, o.service_type, o.priority, o.status AS order_status,
                o.service_deadline, c.full_name AS customer_name, c.zone_area, c.address,
                sp.full_name AS courier_name, sp.phone_number AS courier_phone,
                pod.proof_id, pod.recipient_name, pod.photo_path, pod.notes AS proof_notes, pod.created_at AS proof_at
         FROM courier_assignments ca
         INNER JOIN orders o ON o.order_id = ca.order_id
         INNER JOIN customers c ON c.customer_id = o.customer_id
         INNER JOIN couriers cr ON cr.courier_id = ca.courier_id
         INNER JOIN staff_profiles sp ON sp.profile_id = cr.staff_profile_id
         LEFT JOIN proof_of_delivery pod ON pod.assignment_id = ca.assignment_id
         ORDER BY ca.assigned_at DESC
         LIMIT 100"
    )->fetchAll();

    $proofs = $pdo->query(
        "SELECT pod.*, o.order_code, o.priority, o.service_type,
                c.full_name AS customer_name, c.zone_area,
                sp.full_name AS courier_name
         FROM proof_of_delivery pod
         INNER JOIN orders o ON o.order_id = pod.order_id
         INNER JOIN customers c ON c.customer_id = o.customer_id
         LEFT JOIN couriers cr ON cr.courier_id = pod.courier_id
         LEFT JOIN staff_profiles sp ON sp.profile_id = cr.staff_profile_id
         ORDER BY pod.created_at DESC
         LIMIT 100"
    )->fetchAll();

    jsonSuccess([
        'assignments' => $assignments,
        'proofs'      => $proofs,
    ]);
} catch (Throwable $e) {
    jsonError('Failed to load delivery monitoring data.', 500);
}
