require('dotenv').config();
const bcrypt = require('bcryptjs');
const { Pool } = require('pg');

const pool = new Pool({
  host:     process.env.DB_HOST     || 'localhost',
  database: process.env.DB_NAME     || 'bike_rental',
  user:     process.env.DB_USER     || 'postgres',
  password: process.env.DB_PASSWORD || 'pd2828',
  port:     5432,
});

const users = [
  { username: 'superadmin', password: 'Admin@1234' },
  { username: 'delhi_mgr',  password: 'Delhi@5678' },
  { username: 'mumbai_mgr', password: 'Mumbai@9012' },
  { username: 'goa_staff',  password: 'Goa@3456' },
  { username: 'manali_mgr', password: 'Manali@7890' },
  { username: 'leh_staff',  password: 'Leh@2345' },
];

async function fixPasswords() {
  console.log('Fixing password hashes...\n');
  for (const u of users) {
    const hash = await bcrypt.hash(u.password, 10);
    await pool.query(
      'UPDATE admin_users SET password_hash = $1 WHERE username = $2',
      [hash, u.username]
    );
    console.log(`✅ ${u.username} → updated`);
  }
  console.log('\nDone! All passwords fixed.');
  await pool.end();
}

fixPasswords().catch(console.error);