const { Pool, types } = require('pg');
require('dotenv').config();

types.setTypeParser(1082, (val) => val);

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: {
        rejectUnauthorized: false,
    },
});

pool.on('connect', () => {
    console.log('[User-Profile] PostgreSQL pool connected (Railway).');
});

pool.on('error', (err) => {
    console.error('[User-Profile] Unexpected PG pool error:', err);
    process.exit(-1);
});

module.exports = pool;