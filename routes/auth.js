const express  = require('express');
const bcrypt   = require('bcryptjs');
const router   = express.Router();
const pool     = require('../db');

// POST /api/auth/login
router.post('/login', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password)
    return res.status(400).json({ success: false, message: 'Username and password required' });

  try {
    const result = await pool.query(
      `SELECT au.*, c.name AS city_name
       FROM admin_users au
       LEFT JOIN cities c ON au.city_id = c.id
       WHERE au.username = $1 AND au.is_active = TRUE`,
      [username.trim().toLowerCase()]
    );

    if (result.rows.length === 0)
      return res.status(401).json({ success: false, message: 'Invalid credentials' });

    const admin = result.rows[0];
    const valid = await bcrypt.compare(password, admin.password_hash);
    if (!valid)
      return res.status(401).json({ success: false, message: 'Invalid credentials' });

    // Update last login
    await pool.query('UPDATE admin_users SET last_login = NOW() WHERE id = $1', [admin.id]);

    // Set session
    req.session.admin = {
      id:        admin.id,
      username:  admin.username,
      full_name: admin.full_name,
      role:      admin.role,
      city_id:   admin.city_id,
      city_name: admin.city_name,
    };

    // Log activity
    await pool.query(
      `INSERT INTO admin_activity_log (admin_id, action, ip_address) VALUES ($1, $2, $3)`,
      [admin.id, 'LOGIN', req.ip]
    );

    res.json({
      success: true,
      admin: req.session.admin,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// POST /api/auth/logout
router.post('/logout', (req, res) => {
  req.session.destroy();
  res.json({ success: true });
});

// GET /api/auth/me
router.get('/me', (req, res) => {
  if (!req.session.admin)
    return res.status(401).json({ success: false, message: 'Not logged in' });
  res.json({ success: true, admin: req.session.admin });
});

module.exports = router;
