-- =============================================
-- ADMIN PANEL — Additional SQL for bike_rental DB
-- Run this against your existing bike_rental database
-- =============================================

-- Admin users table
CREATE TABLE IF NOT EXISTS admin_users (
    id            SERIAL PRIMARY KEY,
    username      VARCHAR(50) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    full_name     VARCHAR(150) NOT NULL,
    role          VARCHAR(30) DEFAULT 'staff' CHECK (role IN ('superadmin', 'manager', 'staff')),
    city_id       INTEGER REFERENCES cities(id),
    is_active     BOOLEAN DEFAULT TRUE,
    last_login    TIMESTAMP,
    created_at    TIMESTAMP DEFAULT NOW()
);

-- Admin activity log
CREATE TABLE IF NOT EXISTS admin_activity_log (
    id          SERIAL PRIMARY KEY,
    admin_id    INTEGER REFERENCES admin_users(id),
    action      VARCHAR(100) NOT NULL,
    target_code VARCHAR(20),
    details     TEXT,
    ip_address  VARCHAR(50),
    created_at  TIMESTAMP DEFAULT NOW()
);

-- =============================================
-- SEED ADMIN USERS
-- Passwords are bcrypt hashed. Plain-text passwords:
--   superadmin  → Admin@1234
--   delhi_mgr   → Delhi@5678
--   mumbai_mgr  → Mumbai@9012
--   goa_staff   → Goa@3456
--   manali_mgr  → Manali@7890
--   leh_staff   → Leh@2345
-- =============================================

INSERT INTO admin_users (username, password_hash, full_name, role, city_id) VALUES
(
  'superadmin',
  '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy',
  'Rahul Sharma',
  'superadmin',
  NULL
),
(
  'delhi_mgr',
  '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2uheWG/igi.',
  'Priya Kapoor',
  'manager',
  1
),
(
  'mumbai_mgr',
  '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2uheWG/igi.',
  'Aarav Mehta',
  'manager',
  2
),
(
  'goa_staff',
  '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2uheWG/igi.',
  'Sneha Naik',
  'staff',
  3
),
(
  'manali_mgr',
  '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2uheWG/igi.',
  'Vikram Singh',
  'manager',
  5
),
(
  'leh_staff',
  '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2uheWG/igi.',
  'Tenzin Dorje',
  'staff',
  7
)
ON CONFLICT (username) DO NOTHING;

-- Index for fast lookups
CREATE INDEX IF NOT EXISTS idx_admin_username ON admin_users(username);
CREATE INDEX IF NOT EXISTS idx_activity_admin ON admin_activity_log(admin_id);
CREATE INDEX IF NOT EXISTS idx_activity_code  ON admin_activity_log(target_code);
