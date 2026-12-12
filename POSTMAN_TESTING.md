# Postman API Testing Guide

All API endpoints use **PHP session cookies** (`PHPSESSID`) for authentication and return JSON in the format:
```json
{ "success": true, "data": { ... }, "message": "..." }
```

> **Tip**: Postman automatically stores and sends cookies per domain. Always run **1. Login** first so your Postman Cookie Jar holds a valid `PHPSESSID`.

Set a Postman environment variable `baseUrl` = `http://localhost/valient-laundry-dispatch/api` (or `http://127.0.0.1:8000/api` if using `php -S`).

---

## 1. Login (Admin)
- **Method**: `POST`
- **URL**: `{{baseUrl}}/login.php`
- **Headers**: `Content-Type: application/json`
- **Body (raw JSON)**:
```json
{
  "email": "admin@valientlaundry.local",
  "password": "Admin@1234"
}
```
- **Expected**: `200 OK` with `"role": "Admin"`.

---

## 2. Create Order (Admin)
- **Method**: `POST`
- **URL**: `{{baseUrl}}/orders.php`
- **Headers**: `Content-Type: application/json`
- **Body (raw JSON)**:
```json
{
  "customer_name": "Hendra Wijaya",
  "customer_phone": "081298765432",
  "address": "Jl. Industri Selatan 8, Jababeka II",
  "zone_area": "Jababeka II",
  "service_type": "Regular",
  "pickup_method": "COURIER_PICKUP",
  "return_method": "COURIER_DELIVERY",
  "weight_kg": 4.5,
  "total_price": 45000,
  "package_details": "2 sealed bags",
  "notes": "Call before arrival",
  "whatsapp_opt_in": true
}
```
- **Expected**: `201 Created` with the newly created order object (note the returned `order_id`).
- *Note*: Testing `"service_type": "Express"` after `17:00 WIB` returns `422 Unprocessable Entity` (`"Express orders are accepted until 17:00 WIB."`).

---

## 3. Retrieve Orders (Admin)
- **Method**: `GET`
- **URL**: `{{baseUrl}}/orders.php`
- Optional query parameters:
  - `?search=Hendra`
  - `?priority=Express`
  - `?status=Awaiting pickup`
  - `?zone=Jababeka II`
  - `?id=1` (single order detail with assignments, history, and proofs)
- **Expected**: `200 OK` with an array of orders (or single order object).

---

## 4. Assign Courier (Admin)
- **Method**: `POST`
- **URL**: `{{baseUrl}}/assign-courier.php`
- **Headers**: `Content-Type: application/json`
- **Body (raw JSON)** (use the `order_id` from Step 2 and `courier_id: 1` for Rina):
```json
{
  "order_id": 5,
  "courier_id": 1,
  "task_type": "PICKUP",
  "shift_date": "2026-12-11"
}
```
- **Expected**: `201 Created` with `assignment_id`.
- Sending the same request again returns `409 Conflict` (duplicate active assignment protection).

---

## 5. Login as Courier & Update Delivery Status
First, sign in as Courier Rina (`POST {{baseUrl}}/login.php`):
```json
{
  "email": "rina@valientlaundry.local",
  "password": "Courier@1234"
}
```
Verify role isolation: calling `GET {{baseUrl}}/orders.php` (without `?id=`) as a Courier returns `403 Forbidden`.

Now view Courier Queue (`GET {{baseUrl}}/assignments.php`) to get the `assignment_id`, then update status to **On the Way**:
- **Method**: `POST`
- **URL**: `{{baseUrl}}/update-status.php`
- **Headers**: `Content-Type: application/json`
- **Body (raw JSON)**:
```json
{
  "assignment_id": 3,
  "status": "On the Way",
  "notes": "Heading to Jababeka II"
}
```
- **Expected**: `200 OK` with `"assignment_status": "On the Way"`.

---

## 6. Upload Proof of Delivery (Courier)
- **Method**: `POST`
- **URL**: `{{baseUrl}}/upload-proof.php`
- **Body**: `form-data` (do NOT manually set `Content-Type` header; Postman sets multipart boundary automatically)
  - `assignment_id` (Text): `3`
  - `recipient_name` (Text): `Hendra Wijaya`
  - `notes` (Text): `Picked up 2 sealed bags`
  - `photo` (File): select a `.jpg`, `.png`, or `.webp` image (<= 10 MB)
- **Expected**: `201 Created` with `proof_id`, `photo_path`, and `"assignment_status": "Completed"`.
