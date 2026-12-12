# InfinityFree Shared Hosting Deployment Guide (v2)

This application is built specifically for **InfinityFree** (PHP 8.x + MySQL + static HTML/CSS/JS) with **zero Node.js, Python, or Supabase dependencies**.

---

## Step 1: Create an InfinityFree Account & Hosting Volume
1. Register at [https://www.infinityfree.com](https://www.infinityfree.com) and create a hosting account.
2. Open **Control Panel (VistaPanel)** once the account is **Active**.

## Step 2: Create a MySQL Database
1. In **VistaPanel**, open **MySQL Databases**.
2. Create a database (e.g., `valient`) and note your **MySQL Hostname**, **Database Name**, **Username**, and **Password**.

## Step 3: Import `database.sql` (or `migration_v2.sql`) via phpMyAdmin
1. Open **phpMyAdmin** from VistaPanel and select your database in the left sidebar.
2. **Fresh installation**: Import `database.sql`.
   **Existing v1 installation**: Back up first, then import `migration_v2.sql` (preserves all existing orders and delivery history).
3. Verify tables (`users`, `login_attempts`, `staff_profiles`, `customers`, `orders`, `couriers`, `courier_assignments`, `delivery_status`, `proof_of_delivery`) are present.

## Step 4: Configure Database Credentials
1. Copy `config/database.example.php` to `config/database.local.php`.
2. Fill in your InfinityFree MySQL credentials in `config/database.local.php`.
3. Never commit `config/database.local.php` to public repositories.

## Step 5: Upload Application Files
1. Upload all contents of `valient-laundry-dispatch/` into your InfinityFree `htdocs/` directory via FTP (FileZilla) or Online File Manager.
2. Ensure `uploads/proofs/` exists and is writable (`755`).

## Step 6: Verify Deployed Functionality
1. Open your live site URL.
2. Sign in as Admin (`admin@valientlaundry.local` / `Admin@1234`), verify Dashboard, Orders CRUD, Courier Management, and GIS Map.
3. Test **Sign Up as Courier** from the login screen:
   - Confirm the new account shows **Pending Approval** and cannot log in yet.
   - Approve it from Admin -> **Couriers & Requests**, then sign in as the newly approved courier.
4. Test **5 failed login attempts** to verify the 15-minute lockout protection.
5. Change default seed passwords before live production use.
