const express = require('express');
const cors = require('cors');
require('dotenv').config();

const pool = require('./config/db');
const profileRoutes = require('./routes/profileRoutes');

const app = express();
const PORT = process.env.PORT || 5003;

app.use(express.json());
app.use(cors());

app.get('/health', async (req, res) => {
    try {
        const result = await pool.query('SELECT NOW()');
        res.status(200).json({
            status: 'ok',
            service: 'user-profile-engine',
            db_time: result.rows[0].now,
        });
    } catch (err) {
        console.error('[User-Profile] Health check DB error:', err);
        res.status(500).json({
            status: 'error',
            service: 'user-profile-engine',
            message: 'Database unreachable',
        });
    }
});

app.use('/api/profile', profileRoutes);

app.listen(PORT, () => {
    console.log(`[User-Profile] Server running on port ${PORT}`);
});