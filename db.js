const { Pool } = require('pg');

const isProduction = process.env.NODE_ENV === 'production';

const pool = new Pool({
  connectionString: isProduction
    ? process.env.DATABASE_URL   // Supabase in production
    : undefined,

  host: isProduction ? undefined : process.env.DB_HOST || 'localhost',
  port: isProduction ? undefined : process.env.DB_PORT || 5432,
  database: isProduction ? undefined : process.env.DB_NAME || 'bike_rental',
  user: isProduction ? undefined : process.env.DB_USER || 'postgres',
  password: isProduction ? undefined : process.env.DB_PASSWORD || 'pd2828',

  ssl: isProduction
    ? { rejectUnauthorized: false }
    : false
});

pool.on('connect', () => {
  console.log('✅ Connected to PostgreSQL database');
});

pool.on('error', (err) => {
  console.error('❌ Database error:', err);
});

module.exports = pool;