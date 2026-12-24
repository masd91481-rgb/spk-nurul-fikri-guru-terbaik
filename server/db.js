import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Muat server/.env hanya pada lingkungan lokal (bukan di Railway / Render)
if (!process.env.RAILWAY_ENVIRONMENT && !process.env.RENDER && !process.env.MYSQLHOST && !process.env.MYSQL_URL) {
  dotenv.config({ path: path.join(__dirname, '.env') });
}

function firstNonEmpty(...keys) {
  for (const key of keys) {
    const val = process.env[key];
    if (val !== undefined && val !== '') {
      return val;
    }
  }
  return undefined;
}

const useSsl = String(process.env.DB_SSL || '').toLowerCase() === 'true';
const connectionUrl = firstNonEmpty('MYSQL_URL', 'DATABASE_URL');

const dbConfig = connectionUrl
  ? {
      uri: connectionUrl,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {})
    }
  : {
      host: firstNonEmpty('DB_HOST', 'MYSQLHOST') || 'localhost',
      user: firstNonEmpty('DB_USER', 'MYSQLUSER') || 'root',
      password: firstNonEmpty('DB_PASSWORD', 'MYSQLPASSWORD') ?? '',
      database: firstNonEmpty('DB_NAME', 'MYSQLDATABASE') || 'spk_guru_db',
      port: Number(firstNonEmpty('DB_PORT', 'MYSQLPORT')) || 3306,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {})
    };

const pool = connectionUrl ? mysql.createPool(dbConfig.uri) : mysql.createPool(dbConfig);

const DEFAULT_KRITERIA_SEED = [
  ['C1', 'Kehadiran', 10, 'Benefit', 'Persentase kehadiran tatap muka & daring'],
  ['C2', 'Kedisiplinan', 10, 'Benefit', 'Ketepatan waktu memulai & menyelesaikan KBM'],
  ['C3', 'Kualitas Mengajar', 10, 'Benefit', 'Metode penyampaian & interaksi dengan siswa'],
  ['C4', 'Penguasaan Materi', 40, 'Benefit', 'Kedalaman & pemahaman kurikulum bimbingan belajar'],
  ['C5', 'Persiapan Mengajar', 8, 'Benefit', 'Kelengkapan modul, silabus & latihan soal'],
  ['C6', 'Kemampuan Komunikasi', 8, 'Benefit', 'Komunikasi persuasif dengan siswa & orang tua'],
  ['C7', 'Pengelolaan Kelas', 7, 'Benefit', 'Kondusivitas & keterlibatan aktif kelas'],
  ['C8', 'Hasil Belajar Siswa', 7, 'Benefit', 'Rata-rata peningkatan nilai try out / evaluasi siswa']
];

// Fungsi untuk mengetes koneksi database saat server mulai
export async function testConnection() {
  try {
    const connection = await pool.getConnection();
    console.log(`[Database] Berhasil terhubung ke MySQL database: ${dbConfig.database || 'URL'}`);
    connection.release();
    return true;
  } catch (error) {
    console.error('[Database] Gagal terhubung ke MySQL:', error.message);
    return false;
  }
}

// Inisialisasi tabel database otomatis jika belum ada (khususnya saat deploy baru di cloud)
export async function initDatabase() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS guru (
        id INT AUTO_INCREMENT PRIMARY KEY,
        kode_guru VARCHAR(50) NOT NULL UNIQUE,
        nama_guru VARCHAR(255) NOT NULL,
        mata_pelajaran VARCHAR(255) NOT NULL,
        pengalaman VARCHAR(50) DEFAULT '1 Tahun',
        status VARCHAR(50) DEFAULT 'Aktif',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS penilaian (
        id INT AUTO_INCREMENT PRIMARY KEY,
        kode_guru VARCHAR(50) NOT NULL,
        kode_kriteria VARCHAR(20) NOT NULL,
        tanggal_penilaian VARCHAR(20) NOT NULL DEFAULT '2026-11-06',
        nilai DECIMAL(5,2) NOT NULL DEFAULT 0,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uq_guru_kriteria_tanggal (kode_guru, kode_kriteria, tanggal_penilaian)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS kriteria (
        id INT AUTO_INCREMENT PRIMARY KEY,
        kode VARCHAR(20) NOT NULL UNIQUE,
        nama VARCHAR(255) NOT NULL,
        bobot DECIMAL(5,2) NOT NULL DEFAULT 0,
        jenis VARCHAR(20) NOT NULL DEFAULT 'Benefit',
        keterangan TEXT NULL,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS pengaturan (
        kunci VARCHAR(100) PRIMARY KEY,
        nilai TEXT NOT NULL,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    const [countRows] = await pool.query('SELECT COUNT(*) AS total FROM kriteria');
    if (Number(countRows[0]?.total || 0) === 0) {
      for (const row of DEFAULT_KRITERIA_SEED) {
        await pool.query(
          `INSERT INTO kriteria (kode, nama, bobot, jenis, keterangan)
           VALUES (?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE nama = VALUES(nama), bobot = VALUES(bobot), jenis = VALUES(jenis), keterangan = VALUES(keterangan)`,
          row
        );
      }
      console.log('[Database] Seed 8 kriteria awal PRD berhasil ditambahkan.');
    }

    console.log('[Database] Verifikasi tabel (guru, penilaian, kriteria, pengaturan) selesai.');
    return true;
  } catch (error) {
    console.error('[Database] Gagal inisialisasi tabel database:', error.message);
    return false;
  }
}

export default pool;
