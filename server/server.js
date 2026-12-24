import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import pool, { testConnection, initDatabase } from './db.js';
import guruRoutes from './routes/guruRoutes.js';
import penilaianRoutes from './routes/penilaianRoutes.js';
import kriteriaRoutes from './routes/kriteriaRoutes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

if (!process.env.RAILWAY_ENVIRONMENT && !process.env.RENDER && !process.env.MYSQLHOST && !process.env.MYSQL_URL) {
  dotenv.config({ path: path.join(__dirname, '.env') });
}

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());

// Logging sederhana untuk setiap request
app.use((req, res, next) => {
  console.log(`[${new Date().toLocaleTimeString()}] ${req.method} ${req.url}`);
  next();
});

// Endpoint Routes
app.use('/api/guru', guruRoutes);
app.use('/api/penilaian', penilaianRoutes);
app.use('/api/kriteria', kriteriaRoutes);

// Health check endpoint (memverifikasi status server & database)
app.get('/api/health', async (req, res) => {
  let dbStatus = 'disconnected';
  try {
    await pool.query('SELECT 1');
    dbStatus = 'connected';
  } catch {
    dbStatus = 'disconnected';
  }

  res.json({
    status: 'online',
    database: dbStatus,
    timestamp: new Date().toISOString(),
    service: 'SPK Guru Nurul Fikri Backend API'
  });
});

// Jalankan server (bind 0.0.0.0 agar kompatibel dengan Railway / Render)
app.listen(PORT, '0.0.0.0', async () => {
  console.log(`====================================================`);
  console.log(`🚀 SPK Guru Nurul Fikri - Express Backend Server`);
  console.log(`📡 URL API: http://localhost:${PORT}`);
  console.log(`====================================================`);
  const connected = await testConnection();
  if (connected) {
    await initDatabase();
  }
});
