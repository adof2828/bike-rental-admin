# 🛡️ VeloRide Admin Panel

A secure, full-featured admin panel for the VeloRide bike rental system. Connects to the same PostgreSQL database as the main app.

---

## 🚀 Quick Setup

```bash
# 1. Run the admin schema against your bike_rental DB
psql -d bike_rental -f admin_schema.sql

# 2. Configure environment
cp .env.example .env
# Edit .env with your DB password

# 3. Install dependencies
npm install

# 4. Start admin server (port 3001)
npm start

# Open: http://localhost:3001
```

> Main app runs on port 3000. Admin panel runs on port **3001**.

---

## 👤 Admin Accounts

| Username | Password | Role | City Access |
|---|---|---|---|
| `superadmin` | `Admin@1234` | Super Admin | All cities |
| `delhi_mgr` | `Delhi@5678` | Manager | New Delhi |
| `mumbai_mgr` | `Mumbai@9012` | Manager | Mumbai |
| `goa_staff` | `Goa@3456` | Staff | Goa |
| `manali_mgr` | `Manali@7890` | Manager | Manali |
| `leh_staff` | `Leh@2345` | Staff | Leh |

> Staff accounts only see bookings from their assigned city. Managers & superadmin see all.

---

## 📋 Features

### 1. Login Page
- Username + password authentication with session management
- Role-based access control (superadmin / manager / staff)
- Demo credentials shown on login page (click to auto-fill)
- 8-hour session expiry

### 2. Verify Booking (Main Screen)
- Enter any booking code (e.g. `BRXY34AB`)
- Displays ALL fields from the bookings table:
  - `id`, `booking_code`, `bike_id`, `customer_name`, `customer_phone`, `city_id`
  - `start_time`, `end_time`, `total_hours`, `total_amount`, `status`, `created_at`
  - Plus joined data: bike name, category, city name, price/hr
- **Start Ride** button — appears for `confirmed` bookings
- **End Ride & Bill** button — appears for `active` bookings, shows final bill modal
- Live timer shown for active rides (auto-updates every second)

### 3. All Bookings
- Paginated list of all bookings
- Filter by: status, city, free-text search (name/code/phone)
- Click any row to jump to verify page with that code pre-loaded

### 4. Dashboard
- 6 stat cards: Confirmed, Active, Completed, Total Revenue, Today's Bookings, Today's Revenue
- Recent bookings table

### 5. Activity Log
- Every admin login, ride start, and ride end is logged
- Shows: action, admin name, booking code, details, timestamp

---

## 🗄️ New Database Tables

```sql
-- Admin users
admin_users (id, username, password_hash, full_name, role, city_id, is_active, last_login, created_at)

-- All admin actions logged here
admin_activity_log (id, admin_id, action, target_code, details, ip_address, created_at)
```

---

## 🔌 API Endpoints

| Method | Route | Description |
|---|---|---|
| POST | `/api/auth/login` | Login `{username, password}` |
| POST | `/api/auth/logout` | Logout |
| GET | `/api/auth/me` | Current session |
| GET | `/api/bookings/verify/:code` | Full booking details |
| POST | `/api/bookings/admin-start` | Start ride `{booking_code}` |
| POST | `/api/bookings/admin-end` | End ride + bill `{booking_code}` |
| GET | `/api/bookings/list` | List with filters |
| GET | `/api/bookings/stats` | Dashboard stats |
| GET | `/api/bookings/activity-log` | Admin activity |
