const express = require('express');
const router  = express.Router();
const pool    = require('../db');

// Auth middleware
function requireAuth(req, res, next) {
  if (!req.session.admin)
    return res.status(401).json({ success: false, message: 'Authentication required' });
  next();
}

// ── GET /api/bookings/verify/:code  ── full booking detail
router.get('/verify/:code', requireAuth, async (req, res) => {
  try {
    const code = req.params.code.trim().toUpperCase();
    const result = await pool.query(
      `SELECT
         bk.id,
         bk.booking_code,
         bk.bike_id,
         bk.customer_name,
         bk.customer_phone,
         bk.city_id,
         bk.start_time,
         bk.end_time,
         bk.total_hours,
         bk.total_amount,
         bk.status,
         bk.created_at,
         b.name          AS bike_name,
         b.price_per_hour,
         bc.name         AS category_name,
         c.name          AS city_name,
         c.state         AS city_state
       FROM bookings bk
       JOIN bikes          b  ON bk.bike_id    = b.id
       JOIN bike_categories bc ON b.category_id = bc.id
       JOIN cities          c  ON bk.city_id    = c.id
       WHERE bk.booking_code = $1`,
      [code]
    );

    if (result.rows.length === 0)
      return res.status(404).json({ success: false, message: 'Booking code not found' });

    const bk = result.rows[0];
    let elapsed_minutes = null;
    let estimated_amount = null;

    if (bk.status === 'active' && bk.start_time) {
      elapsed_minutes  = Math.floor((Date.now() - new Date(bk.start_time)) / 60000);
      estimated_amount = Math.ceil((elapsed_minutes / 60) * parseFloat(bk.price_per_hour));
    }

    res.json({
      success: true,
      data: { ...bk, elapsed_minutes, estimated_amount },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ── POST /api/bookings/admin-start  ── start ride (admin triggers)
router.post('/admin-start', requireAuth, async (req, res) => {
  const { booking_code } = req.body;
  if (!booking_code)
    return res.status(400).json({ success: false, message: 'Booking code required' });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const code = booking_code.trim().toUpperCase();

    const bkRes = await client.query(
      `SELECT bk.*, b.name AS bike_name FROM bookings bk
       JOIN bikes b ON bk.bike_id = b.id
       WHERE bk.booking_code = $1 FOR UPDATE`, [code]
    );

    if (bkRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Booking not found' });
    }

    const bk = bkRes.rows[0];

    if (bk.status === 'active') {
      await client.query('ROLLBACK');
      return res.json({ success: true, already_active: true, message: 'Ride already in progress', data: bk });
    }
    if (bk.status !== 'confirmed') {
      await client.query('ROLLBACK');
      return res.status(400).json({ success: false, message: `Cannot start — status is "${bk.status}"` });
    }

    const startTime = new Date();
    await client.query(
      `UPDATE bookings SET status = 'active', start_time = $1 WHERE booking_code = $2`,
      [startTime, code]
    );

    // Log
    await client.query(
      `INSERT INTO admin_activity_log (admin_id, action, target_code, details, ip_address)
       VALUES ($1, 'START_RIDE', $2, $3, $4)`,
      [req.session.admin.id, code, `Started ride for ${bk.customer_name}`, req.ip]
    );

    await client.query('COMMIT');
    res.json({ success: true, message: '🏍️ Ride started!', start_time: startTime });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  } finally {
    client.release();
  }
});

// ── POST /api/bookings/admin-end  ── end ride + calculate bill
router.post('/admin-end', requireAuth, async (req, res) => {
  const { booking_code } = req.body;
  if (!booking_code)
    return res.status(400).json({ success: false, message: 'Booking code required' });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const code = booking_code.trim().toUpperCase();

    const bkRes = await client.query(
      `SELECT bk.*, b.name AS bike_name, b.price_per_hour, b.id AS bike_db_id
       FROM bookings bk JOIN bikes b ON bk.bike_id = b.id
       WHERE bk.booking_code = $1 FOR UPDATE`, [code]
    );

    if (bkRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Booking not found' });
    }

    const bk = bkRes.rows[0];

    if (bk.status !== 'active') {
      await client.query('ROLLBACK');
      return res.status(400).json({
        success: false,
        message: bk.status === 'completed'
          ? 'This ride is already completed'
          : 'Ride has not been started yet',
      });
    }

    const endTime    = new Date();
    const diffMs     = endTime - new Date(bk.start_time);
    const totalHours = Math.max(diffMs / (1000 * 60 * 60), 1 / 12);
    const totalAmt   = Math.ceil(totalHours * parseFloat(bk.price_per_hour));
    const totalMins  = Math.floor(diffMs / 60000);

    await client.query(
      `UPDATE bookings
       SET status='completed', end_time=$1, total_hours=$2, total_amount=$3
       WHERE booking_code=$4`,
      [endTime, totalHours.toFixed(4), totalAmt, code]
    );

    await client.query(
      'UPDATE bikes SET status=$1 WHERE id=$2', ['available', bk.bike_db_id]
    );

    await client.query(
      `INSERT INTO admin_activity_log (admin_id, action, target_code, details, ip_address)
       VALUES ($1, 'END_RIDE', $2, $3, $4)`,
      [req.session.admin.id, code,
       `Ended ride for ${bk.customer_name} — ₹${totalAmt} for ${totalMins}min`, req.ip]
    );

    await client.query('COMMIT');

    res.json({
      success: true,
      message: '✅ Ride ended!',
      data: {
        booking_code: code,
        bike_name:    bk.bike_name,
        customer_name: bk.customer_name,
        start_time:   bk.start_time,
        end_time:     endTime,
        total_minutes: totalMins,
        total_hours:  totalHours.toFixed(2),
        price_per_hour: bk.price_per_hour,
        total_amount: totalAmt,
        duration_display: `${Math.floor(totalMins/60)}h ${totalMins%60}m`,
      },
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  } finally {
    client.release();
  }
});

// ── GET /api/bookings/list  ── paginated booking list with filters
router.get('/list', requireAuth, async (req, res) => {
  try {
    const { status, city_id, search, page = 1, limit = 20 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);
    const params = [];
    let where    = 'WHERE 1=1';

    // City-restricted staff
    const admin = req.session.admin;
    if (admin.role === 'staff' && admin.city_id) {
      params.push(admin.city_id);
      where += ` AND bk.city_id = $${params.length}`;
    } else if (city_id) {
      params.push(city_id);
      where += ` AND bk.city_id = $${params.length}`;
    }

    if (status) {
      params.push(status);
      where += ` AND bk.status = $${params.length}`;
    }

    if (search) {
      params.push(`%${search.toUpperCase()}%`);
      params.push(`%${search}%`);
      where += ` AND (bk.booking_code ILIKE $${params.length - 1} OR bk.customer_name ILIKE $${params.length} OR bk.customer_phone ILIKE $${params.length})`;
    }

    const countRes = await pool.query(
      `SELECT COUNT(*) FROM bookings bk ${where}`, params
    );

    params.push(parseInt(limit), offset);
    const dataRes = await pool.query(
      `SELECT
         bk.id, bk.booking_code, bk.customer_name, bk.customer_phone,
         bk.city_id, bk.start_time, bk.end_time, bk.total_hours,
         bk.total_amount, bk.status, bk.created_at, bk.bike_id,
         b.name AS bike_name, b.price_per_hour,
         bc.name AS category_name,
         c.name AS city_name
       FROM bookings bk
       JOIN bikes b ON bk.bike_id = b.id
       JOIN bike_categories bc ON b.category_id = bc.id
       JOIN cities c ON bk.city_id = c.id
       ${where}
       ORDER BY bk.created_at DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );

    res.json({
      success: true,
      total:   parseInt(countRes.rows[0].count),
      page:    parseInt(page),
      limit:   parseInt(limit),
      data:    dataRes.rows,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ── GET /api/bookings/stats  ── dashboard summary numbers
router.get('/stats', requireAuth, async (req, res) => {
  try {
    const admin  = req.session.admin;
    let cityFilter = '';
    const params   = [];

    if (admin.role === 'staff' && admin.city_id) {
      params.push(admin.city_id);
      cityFilter = `WHERE city_id = $1`;
    }

    const [totals, today, revenue] = await Promise.all([
      pool.query(
        `SELECT
           COUNT(*) FILTER (WHERE status='confirmed') AS confirmed,
           COUNT(*) FILTER (WHERE status='active')    AS active,
           COUNT(*) FILTER (WHERE status='completed') AS completed,
           COUNT(*) FILTER (WHERE status='cancelled') AS cancelled,
           COUNT(*) AS total
         FROM bookings ${cityFilter}`, params
      ),
      pool.query(
        `SELECT COUNT(*) AS today_bookings
         FROM bookings
         WHERE created_at >= CURRENT_DATE ${params.length ? 'AND city_id=$1' : ''}`, params
      ),
      pool.query(
        `SELECT
           COALESCE(SUM(total_amount),0) AS total_revenue,
           COALESCE(SUM(total_amount) FILTER (WHERE created_at >= CURRENT_DATE), 0) AS today_revenue
         FROM bookings WHERE status='completed' ${params.length ? 'AND city_id=$1' : ''}`, params
      ),
    ]);

    res.json({
      success: true,
      stats: {
        ...totals.rows[0],
        today_bookings: today.rows[0].today_bookings,
        total_revenue:  revenue.rows[0].total_revenue,
        today_revenue:  revenue.rows[0].today_revenue,
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ── GET /api/bookings/activity-log  ── recent admin actions
router.get('/activity-log', requireAuth, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT al.*, au.full_name AS admin_name, au.username
       FROM admin_activity_log al
       JOIN admin_users au ON al.admin_id = au.id
       ORDER BY al.created_at DESC LIMIT 30`
    );
    res.json({ success: true, data: result.rows });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

module.exports = router;
