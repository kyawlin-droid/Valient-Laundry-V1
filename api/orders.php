<?php
/**
 * /api/orders.php
 * GET  : List orders (Admin) with search/filters, or single order detail (?id=...)
 * POST : Create a new order (Admin)
 * PUT  : Edit order details or run workflow actions: intake | ready | complete_pickup | cancel (Admin)
 */

declare(strict_types=1);

require_once __DIR__ . '/../includes/bootstrap.php';

requireMethod('GET', 'POST', 'PUT', 'DELETE');
$method = strtoupper($_SERVER['REQUEST_METHOD']);

try {
    $pdo = getPDO();

    if ($method === 'GET') {
        $user = requireAuth();

        if (!empty($_GET['id'])) {
            $orderId = (int) $_GET['id'];
            if ($orderId <= 0) {
                jsonError('Invalid order ID.', 400);
            }

            if ($user['role'] === 'Courier') {
                $chk = $pdo->prepare(
                    'SELECT 1 FROM courier_assignments WHERE order_id = ? AND courier_id = ? LIMIT 1'
                );
                $chk->execute([$orderId, (int) $user['courier_id']]);
                if (!$chk->fetch()) {
                    jsonError('Access denied. This order is not assigned to you.', 403);
                }
            }

            $stmt = $pdo->prepare(
                'SELECT o.*, c.full_name AS customer_name, c.phone_number AS customer_phone,
                        c.address, c.zone_area, c.latitude, c.longitude, c.whatsapp_opt_in
                 FROM orders o
                 INNER JOIN customers c ON c.customer_id = o.customer_id
                 WHERE o.order_id = ?
                 LIMIT 1'
            );
            $stmt->execute([$orderId]);
            $order = $stmt->fetch();
            if (!$order) {
                jsonError('Order not found.', 404);
            }

            $assignStmt = $pdo->prepare(
                'SELECT ca.*, sp.full_name AS courier_name, sp.phone_number AS courier_phone,
                        cr.vehicle_type, cr.plate_number
                 FROM courier_assignments ca
                 INNER JOIN couriers cr ON cr.courier_id = ca.courier_id
                 INNER JOIN staff_profiles sp ON sp.profile_id = cr.staff_profile_id
                 WHERE ca.order_id = ?
                 ORDER BY ca.assigned_at DESC'
            );
            $assignStmt->execute([$orderId]);

            $histStmt = $pdo->prepare(
                'SELECT ds.*, sp.full_name AS updated_by_name
                 FROM delivery_status ds
                 LEFT JOIN users u ON u.user_id = ds.updated_by
                 LEFT JOIN staff_profiles sp ON sp.user_id = u.user_id
                 WHERE ds.order_id = ?
                 ORDER BY ds.created_at ASC, ds.status_id ASC'
            );
            $histStmt->execute([$orderId]);

            $proofStmt = $pdo->prepare(
                'SELECT pod.*, sp.full_name AS courier_name
                 FROM proof_of_delivery pod
                 LEFT JOIN couriers cr ON cr.courier_id = pod.courier_id
                 LEFT JOIN staff_profiles sp ON sp.profile_id = cr.staff_profile_id
                 WHERE pod.order_id = ?
                 ORDER BY pod.created_at DESC'
            );
            $proofStmt->execute([$orderId]);

            $order['assignments'] = $assignStmt->fetchAll();
            $order['history'] = $histStmt->fetchAll();
            $order['proofs'] = $proofStmt->fetchAll();

            jsonSuccess($order);
        }

        // List all orders: Admin only
        requireRole('Admin');

        $where = [];
        $params = [];

        $search = trim((string) ($_GET['search'] ?? ''));
        if ($search !== '') {
            $where[] = '(o.order_code LIKE ? OR c.full_name LIKE ? OR c.phone_number LIKE ? OR c.address LIKE ?)';
            $like = '%' . $search . '%';
            array_push($params, $like, $like, $like, $like);
        }

        $status = trim((string) ($_GET['status'] ?? ''));
        if ($status !== '') {
            $where[] = 'o.status = ?';
            $params[] = $status;
        }

        $priority = trim((string) ($_GET['priority'] ?? ''));
        if ($priority !== '') {
            $where[] = 'o.priority = ?';
            $params[] = $priority;
        }

        $zone = trim((string) ($_GET['zone'] ?? ''));
        if ($zone !== '') {
            $where[] = 'c.zone_area = ?';
            $params[] = $zone;
        }

        $sql = 'SELECT o.*, c.full_name AS customer_name, c.phone_number AS customer_phone,
                       c.address, c.zone_area, c.latitude, c.longitude, c.whatsapp_opt_in,
                       (SELECT sp.full_name
                        FROM courier_assignments ca
                        INNER JOIN couriers cr ON cr.courier_id = ca.courier_id
                        INNER JOIN staff_profiles sp ON sp.profile_id = cr.staff_profile_id
                        WHERE ca.order_id = o.order_id AND ca.assignment_status IN (\'Assigned\', \'On the Way\')
                        ORDER BY ca.assigned_at DESC LIMIT 1) AS active_courier_name
                FROM orders o
                INNER JOIN customers c ON c.customer_id = o.customer_id';

        if ($where) {
            $sql .= ' WHERE ' . implode(' AND ', $where);
        }

        $sql .= " ORDER BY (o.priority = 'Express' AND o.status NOT IN ('Delivered', 'Cancelled')) DESC, o.created_at DESC LIMIT 200";

        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        jsonSuccess($stmt->fetchAll());
    }

    if ($method === 'POST') {
        $admin = requireRole('Admin');
        $body = readJsonBody();

        $customerName  = trim((string) ($body['customer_name'] ?? ''));
        $customerPhone = trim((string) ($body['customer_phone'] ?? ''));
        $address       = trim((string) ($body['address'] ?? ''));
        $zoneArea      = trim((string) ($body['zone_area'] ?? 'Jababeka I'));
        $serviceType   = trim((string) ($body['service_type'] ?? 'Regular'));
        $pickupMethod  = trim((string) ($body['pickup_method'] ?? 'COURIER_PICKUP'));
        $returnMethod  = trim((string) ($body['return_method'] ?? 'COURIER_DELIVERY'));
        $weightKg      = (float) ($body['weight_kg'] ?? 0);
        $totalPrice    = (float) ($body['total_price'] ?? 0);
        $paymentStatus = trim((string) ($body['payment_status'] ?? 'PAID - CASH'));
        $packageDetails= trim((string) ($body['package_details'] ?? '1 sealed bag'));
        $notes         = trim((string) ($body['notes'] ?? ''));
        $whatsappOptIn = !empty($body['whatsapp_opt_in']) ? 1 : 0;

        $lat = isset($body['latitude']) && $body['latitude'] !== '' ? (float) $body['latitude'] : null;
        $lng = isset($body['longitude']) && $body['longitude'] !== '' ? (float) $body['longitude'] : null;

        if ($customerName === '' || $customerPhone === '' || $address === '') {
            jsonError('Customer name, phone number, and address are required.', 422);
        }
        if (!in_array($serviceType, ['Express', 'Regular', 'Next Day'], true)) {
            jsonError('Invalid service type.', 422);
        }
        if (!in_array($pickupMethod, ['COURIER_PICKUP', 'CUSTOMER_DROPOFF'], true)) {
            jsonError('Invalid pickup method.', 422);
        }
        if (!in_array($returnMethod, ['COURIER_DELIVERY', 'CUSTOMER_PICKUP'], true)) {
            jsonError('Invalid return method.', 422);
        }
        if ($weightKg < 0.1 || $totalPrice < 0) {
            jsonError('Weight must be at least 0.1 kg and price cannot be negative.', 422);
        }

        $now = wibNow();
        if ($serviceType === 'Express' && (int) $now->format('His') > 170000) {
            jsonError('Express orders are accepted until 17:00 WIB.', 422);
        }

        if ($lat === null || $lng === null) {
            [$lat, $lng] = zoneDefaultCoords($zoneArea);
        }

        $priority = $serviceType === 'Express' ? 'Express' : 'Regular';
        $initialStatus = $pickupMethod === 'COURIER_PICKUP' ? 'Awaiting pickup' : 'Awaiting drop-off';

        $pdo->beginTransaction();

        $custStmt = $pdo->prepare(
            'INSERT INTO customers (full_name, phone_number, address, zone_area, latitude, longitude, whatsapp_opt_in)
             VALUES (?, ?, ?, ?, ?, ?, ?)'
        );
        $custStmt->execute([$customerName, $customerPhone, $address, $zoneArea, $lat, $lng, $whatsappOptIn]);
        $customerId = (int) $pdo->lastInsertId();

        $orderCode = generateOrderCode($pdo);

        $ordStmt = $pdo->prepare(
            'INSERT INTO orders (
                order_code, customer_id, service_type, priority, pickup_method, return_method,
                weight_kg, total_price, payment_status, package_details, status, notes, created_by
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        );
        $ordStmt->execute([
            $orderCode,
            $customerId,
            $serviceType,
            $priority,
            $pickupMethod,
            $returnMethod,
            $weightKg,
            $totalPrice,
            $paymentStatus !== '' ? $paymentStatus : 'PAID - CASH',
            $packageDetails !== '' ? $packageDetails : '1 sealed bag',
            $initialStatus,
            $notes !== '' ? $notes : null,
            (int) $admin['user_id'],
        ]);
        $orderId = (int) $pdo->lastInsertId();

        recordStatusHistory($pdo, $orderId, null, $initialStatus, (int) $admin['user_id'], 'Order created');

        $pdo->commit();

        $getStmt = $pdo->prepare(
            'SELECT o.*, c.full_name AS customer_name, c.phone_number AS customer_phone,
                    c.address, c.zone_area, c.latitude, c.longitude, c.whatsapp_opt_in
             FROM orders o
             INNER JOIN customers c ON c.customer_id = o.customer_id
             WHERE o.order_id = ?'
        );
        $getStmt->execute([$orderId]);

        jsonSuccess($getStmt->fetch(), 201, "Order {$orderCode} created.");
    }

    if ($method === 'PUT') {
        $admin = requireRole('Admin');
        $body = readJsonBody();
        $orderId = (int) ($body['order_id'] ?? 0);
        $action = trim((string) ($body['action'] ?? 'edit'));

        if ($orderId <= 0) {
            jsonError('Valid order_id is required.', 422);
        }

        $pdo->beginTransaction();

        $stmt = $pdo->prepare('SELECT * FROM orders WHERE order_id = ? FOR UPDATE');
        $stmt->execute([$orderId]);
        $order = $stmt->fetch();
        if (!$order) {
            $pdo->rollBack();
            jsonError('Order not found.', 404);
        }

        if ($action === 'intake') {
            $allowed = ['Awaiting pickup', 'Awaiting drop-off', 'Picked up', 'At branch'];
            if (!empty($order['received_at']) || !in_array($order['status'], $allowed, true)) {
                $pdo->rollBack();
                jsonError('Laundry has already been received at the outlet.', 409);
            }
            $sla = computeIntakeDeadlines($order['service_type'], wibNow());
            $upd = $pdo->prepare(
                'UPDATE orders
                 SET received_at = ?, service_deadline = ?, delivery_eligible_at = ?, status = ?
                 WHERE order_id = ?'
            );
            $upd->execute([
                $sla['received_at'],
                $sla['service_deadline'],
                $sla['delivery_eligible_at'],
                'Processing',
                $orderId,
            ]);
            recordStatusHistory($pdo, $orderId, null, 'Processing', (int) $admin['user_id'], 'Outlet intake recorded');
        } elseif ($action === 'ready') {
            if ($order['status'] !== 'Processing') {
                $pdo->rollBack();
                jsonError('Only orders currently Processing can be marked ready.', 409);
            }
            $upd = $pdo->prepare("UPDATE orders SET status = 'Ready for delivery' WHERE order_id = ?");
            $upd->execute([$orderId]);
            recordStatusHistory($pdo, $orderId, null, 'Ready for delivery', (int) $admin['user_id'], 'Marked ready for dispatch');
        } elseif ($action === 'complete_pickup') {
            if ($order['return_method'] !== 'CUSTOMER_PICKUP' || $order['status'] !== 'Ready for delivery') {
                $pdo->rollBack();
                jsonError('Order is not ready for customer outlet pickup.', 409);
            }
            $upd = $pdo->prepare("UPDATE orders SET status = 'Delivered' WHERE order_id = ?");
            $upd->execute([$orderId]);
            recordStatusHistory($pdo, $orderId, null, 'Delivered', (int) $admin['user_id'], 'Customer collected at outlet');
        } elseif ($action === 'cancel') {
            if ($order['status'] === 'Delivered') {
                $pdo->rollBack();
                jsonError('Delivered orders cannot be cancelled.', 409);
            }
            $pdo->prepare("UPDATE orders SET status = 'Cancelled' WHERE order_id = ?")->execute([$orderId]);
            $pdo->prepare("UPDATE courier_assignments SET assignment_status = 'Cancelled' WHERE order_id = ? AND assignment_status IN ('Assigned', 'On the Way')")->execute([$orderId]);
            recordStatusHistory($pdo, $orderId, null, 'Cancelled', (int) $admin['user_id'], trim((string) ($body['notes'] ?? 'Cancelled by Admin')));
        } else {
            // Standard edit of order + customer fields
            $customerName  = trim((string) ($body['customer_name'] ?? ''));
            $customerPhone = trim((string) ($body['customer_phone'] ?? ''));
            $address       = trim((string) ($body['address'] ?? ''));
            $zoneArea      = trim((string) ($body['zone_area'] ?? ''));
            $serviceType   = trim((string) ($body['service_type'] ?? $order['service_type']));
            $weightKg      = isset($body['weight_kg']) ? (float) $body['weight_kg'] : (float) $order['weight_kg'];
            $totalPrice    = isset($body['total_price']) ? (float) $body['total_price'] : (float) $order['total_price'];
            $paymentStatus = trim((string) ($body['payment_status'] ?? $order['payment_status']));
            $packageDetails= trim((string) ($body['package_details'] ?? $order['package_details']));
            $notes         = array_key_exists('notes', $body) ? trim((string) $body['notes']) : $order['notes'];

            if ($customerName === '' || $customerPhone === '' || $address === '' || $zoneArea === '') {
                $pdo->rollBack();
                jsonError('Customer name, phone, address, and zone area are required.', 422);
            }
            if (!in_array($serviceType, ['Express', 'Regular', 'Next Day'], true)) {
                $pdo->rollBack();
                jsonError('Invalid service type.', 422);
            }
            if ($weightKg < 0.1 || $totalPrice < 0) {
                $pdo->rollBack();
                jsonError('Weight must be at least 0.1 kg and price cannot be negative.', 422);
            }

            $priority = $serviceType === 'Express' ? 'Express' : 'Regular';

            $custUpd = $pdo->prepare(
                'UPDATE customers SET full_name = ?, phone_number = ?, address = ?, zone_area = ? WHERE customer_id = ?'
            );
            $custUpd->execute([$customerName, $customerPhone, $address, $zoneArea, (int) $order['customer_id']]);

            $ordUpd = $pdo->prepare(
                'UPDATE orders
                 SET service_type = ?, priority = ?, weight_kg = ?, total_price = ?,
                     payment_status = ?, package_details = ?, notes = ?
                 WHERE order_id = ?'
            );
            $ordUpd->execute([
                $serviceType,
                $priority,
                $weightKg,
                $totalPrice,
                $paymentStatus,
                $packageDetails,
                $notes !== '' ? $notes : null,
                $orderId,
            ]);
        }

        $pdo->commit();

        $outStmt = $pdo->prepare(
            'SELECT o.*, c.full_name AS customer_name, c.phone_number AS customer_phone,
                    c.address, c.zone_area, c.latitude, c.longitude, c.whatsapp_opt_in
             FROM orders o
             INNER JOIN customers c ON c.customer_id = o.customer_id
             WHERE o.order_id = ?'
        );
        $outStmt->execute([$orderId]);
        jsonSuccess($outStmt->fetch(), 200, 'Order updated.');
    }

    if ($method === 'DELETE') {
        $admin = requireRole('Admin');
        $orderId = (int) ($_GET['order_id'] ?? 0);
        if ($orderId <= 0) {
            $body = readJsonBody();
            $orderId = (int) ($body['order_id'] ?? 0);
        }
        if ($orderId <= 0) {
            jsonError('Valid order_id is required.', 422);
        }

        $pdo->beginTransaction();
        $stmt = $pdo->prepare('SELECT * FROM orders WHERE order_id = ? FOR UPDATE');
        $stmt->execute([$orderId]);
        $order = $stmt->fetch();
        if (!$order) {
            $pdo->rollBack();
            jsonError('Order not found.', 404);
        }
        if ($order['status'] === 'Delivered') {
            $pdo->rollBack();
            jsonError('Delivered orders cannot be deleted or cancelled to preserve operational history.', 409);
        }

        $pdo->prepare("UPDATE orders SET status = 'Cancelled' WHERE order_id = ?")->execute([$orderId]);
        $pdo->prepare("UPDATE courier_assignments SET assignment_status = 'Cancelled' WHERE order_id = ? AND assignment_status IN ('Assigned', 'On the Way')")->execute([$orderId]);
        recordStatusHistory($pdo, $orderId, null, 'Cancelled', (int) $admin['user_id'], 'Order cancelled by Admin');
        $pdo->commit();

        jsonSuccess(['order_id' => $orderId, 'status' => 'Cancelled'], 200, "Order {$order['order_code']} cancelled.");
    }
} catch (Throwable $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    jsonError('Order operation failed.', 500);
}
