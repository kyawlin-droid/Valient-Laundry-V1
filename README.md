# Valient Laundry Smart Dispatch & Priority Logistics System

Centralized web application for **Valient Laundry – Jababeka Branch, Cikarang, Indonesia**, built with **HTML5, CSS3, Bootstrap 5, JavaScript, Leaflet.js (GIS), PHP 8+, and MySQL (PDO)**.

## Key Features

### Admin Portal (Desktop & Tablet)
- **Operations Dashboard**: Live KPIs (Total Orders, Pending, Active Express, Active Deliveries, Completed), Recent Order Activity, and an interactive **Jababeka GIS Dispatch Map** highlighting Express orders in amber and Regular orders in cyan.
- **Order & Priority Management**: Create, edit, search, filter, and inspect orders with Express (4h SLA, 17:00 WIB cutoff), Regular (48h SLA), and Next Day (18:00 WIB next day) workflows, plus optional GIS map pin coordinates.
- **Courier Assignment**: View available couriers and their active workload, assign `PICKUP` and `DELIVERY` tasks by shift date, and prevent duplicate active assignments.
- **Delivery Monitoring & Proofs**: Monitor live assignment statuses, completed deliveries, and view uploaded Proof-of-Delivery photos with recipient names and notes.

### Courier Portal (Mobile-First)
- **Courier Dashboard & Task Queue**: Assigned, Pending, and Completed counters; Express tasks visually highlighted and sorted first; interactive **GIS Route Map**.
- **Task Detail & Actions**: Customer info, address, one-tap **Google Maps** navigation, one-tap **WhatsApp** customer update, and status progression (`Assigned` -> `On the Way` -> `Completed`).
- **Proof of Delivery**: Upload delivery/pickup photo (JPEG, PNG, WebP up to 10 MB), record recipient name and optional notes.
- **Delivery History**: Review completed tasks, timestamps, recipient names, and proof photos.

## Project Structure

```text
valient-laundry-dispatch/
├── api/
│   ├── assign-courier.php    # POST assign courier (prevents duplicates)
│   ├── assignments.php       # GET admin eligible/active or courier queue/history
│   ├── couriers.php          # GET active couriers & availability
│   ├── dashboard.php         # GET admin KPIs, recent orders & GIS markers
│   ├── login.php             # POST session login (bcrypt)
│   ├── logout.php            # POST session logout
│   ├── me.php                # GET current authenticated staff profile
│   ├── monitoring.php        # GET delivery monitoring & proof records
│   ├── orders.php            # GET / POST / PUT orders & workflow actions
│   ├── update-status.php     # POST courier route start ("On the Way")
│   └── upload-proof.php      # POST multipart proof photo + recipient name
├── assets/                   # Logo & bundled fonts
├── config/
│   ├── database.example.php  # InfinityFree / production config template
│   └── database.php          # PDO MySQL connection loader
├── css/styles.css            # Dark navy / blue-gray + green accent theme
├── includes/bootstrap.php    # Session auth, RBAC, JSON helpers, SLA rules
├── js/
│   ├── api.js                # Fetch REST client & formatters
│   └── app.js                # Admin & Courier SPA + Leaflet GIS maps
├── uploads/proofs/           # Uploaded proof photos (.htaccess protected)
├── .env.example              # Environment variable template
├── .htaccess                 # Security rules
├── database.sql              # Complete MySQL schema & seed data
├── index.html                # Application entry point
├── POSTMAN_TESTING.md        # Postman API testing guide
├── INFINITYFREE_DEPLOYMENT.md# InfinityFree shared hosting guide
└── README.md
```

## Local Setup (XAMPP / PHP + MySQL)

1. Start **Apache** and **MySQL** in XAMPP Control Panel.
2. Open **phpMyAdmin** (`http://localhost/phpmyadmin`), create a database named `valient_laundry`, and import `database.sql`.
3. Copy the project folder into `C:\xampp\htdocs\valient-laundry-dispatch` (or run `php -S localhost:8000` inside the project folder).
4. If your local MySQL uses a non-empty password, copy `config/database.example.php` to `config/database.local.php` and update the credentials.
5. Open `http://localhost/valient-laundry-dispatch/` in your browser.

### Seeded Staff Accounts (for local testing & demonstration)
| Role    | Email                         | Password       |
|---------|-------------------------------|----------------|
| Admin   | `admin@valientlaundry.local`  | `Admin@1234`   |
| Courier | `rina@valientlaundry.local`   | `Courier@1234` |
| Courier | `dodi@valientlaundry.local`   | `Courier@1234` |

> **Security Note**: Change or delete these default accounts before going live in production.
