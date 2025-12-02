import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { initDB, query } from './db.js';
import paystackRoutes from './paystack.js';
import opayRoutes from './opay.js';
import adminRoutes from './admin.js';
import uploadRoutes from './upload.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load env vars
dotenv.config({ path: path.resolve(__dirname, '../.env.local') });
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());

// Serve uploaded files statically
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// Initialize DB
initDB().catch(err => console.error('InitDB Failed:', err));

// Routes
app.use('/api/paystack', paystackRoutes);
app.use('/api/opay', opayRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/upload', uploadRoutes);

// Public API: Get all active products for the store
app.get('/api/products', async (req, res) => {
  try {
    const result = await query('SELECT * FROM products WHERE is_active = true ORDER BY created_at DESC');
    res.json({ status: true, data: result.rows });
  } catch (error) {
    console.error('Get Products Error:', error);
    res.status(500).json({ status: false, message: 'Failed to fetch products' });
  }
});

// Health Check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'Lumière Backend is running' });
});

const server = app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});

// Keep alive - important for Windows
setInterval(() => {}, 1000);

process.on('SIGTERM', () => {
  console.log('SIGTERM received');
  server.close(() => {
    console.log('Process terminated');
  });
});

process.on('exit', (code) => {
  console.log(`Process exiting with code: ${code}`);
});
