import express from 'express';
import { query } from './db.js';

const router = express.Router();

// ============ PRODUCTS ============

// Get all products
router.get('/products', async (req, res) => {
  try {
    const result = await query('SELECT * FROM products ORDER BY created_at DESC');
    res.json({ status: true, data: result.rows });
  } catch (error) {
    console.error('Get Products Error:', error);
    res.status(500).json({ status: false, message: 'Failed to fetch products' });
  }
});

// Get single product
router.get('/products/:id', async (req, res) => {
  try {
    const result = await query('SELECT * FROM products WHERE id = $1', [req.params.id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ status: false, message: 'Product not found' });
    }
    res.json({ status: true, data: result.rows[0] });
  } catch (error) {
    console.error('Get Product Error:', error);
    res.status(500).json({ status: false, message: 'Failed to fetch product' });
  }
});

// Create product
router.post('/products', async (req, res) => {
  const { name, price, category, image, images, description, material, stock } = req.body;
  
  try {
    const result = await query(
      `INSERT INTO products (name, price, category, image, images, description, material, stock)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [name, price, category, image || (images && images[0]) || '', images || [], description, material, stock || 0]
    );
    res.json({ status: true, data: result.rows[0] });
  } catch (error) {
    console.error('Create Product Error:', error);
    res.status(500).json({ status: false, message: 'Failed to create product' });
  }
});

// Update product
router.put('/products/:id', async (req, res) => {
  const { name, price, category, image, images, description, material, stock, is_active } = req.body;
  
  try {
    const result = await query(
      `UPDATE products 
       SET name = $1, price = $2, category = $3, image = $4, images = $5, description = $6, 
           material = $7, stock = $8, is_active = $9, updated_at = CURRENT_TIMESTAMP
       WHERE id = $10
       RETURNING *`,
      [name, price, category, image || (images && images[0]) || '', images || [], description, material, stock, is_active, req.params.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ status: false, message: 'Product not found' });
    }
    res.json({ status: true, data: result.rows[0] });
  } catch (error) {
    console.error('Update Product Error:', error);
    res.status(500).json({ status: false, message: 'Failed to update product' });
  }
});

// Delete product
router.delete('/products/:id', async (req, res) => {
  try {
    const result = await query('DELETE FROM products WHERE id = $1 RETURNING *', [req.params.id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ status: false, message: 'Product not found' });
    }
    res.json({ status: true, message: 'Product deleted' });
  } catch (error) {
    console.error('Delete Product Error:', error);
    res.status(500).json({ status: false, message: 'Failed to delete product' });
  }
});

// ============ ORDERS ============

// Get all orders
router.get('/orders', async (req, res) => {
  try {
    const result = await query(`
      SELECT o.*, 
             COALESCE(json_agg(oi.*) FILTER (WHERE oi.id IS NOT NULL), '[]') as items
      FROM orders o
      LEFT JOIN order_items oi ON o.id = oi.order_id
      GROUP BY o.id
      ORDER BY o.created_at DESC
    `);
    res.json({ status: true, data: result.rows });
  } catch (error) {
    console.error('Get Orders Error:', error);
    res.status(500).json({ status: false, message: 'Failed to fetch orders' });
  }
});

// Get single order
router.get('/orders/:id', async (req, res) => {
  try {
    const orderResult = await query('SELECT * FROM orders WHERE id = $1', [req.params.id]);
    if (orderResult.rows.length === 0) {
      return res.status(404).json({ status: false, message: 'Order not found' });
    }
    
    const itemsResult = await query('SELECT * FROM order_items WHERE order_id = $1', [req.params.id]);
    
    res.json({ 
      status: true, 
      data: { ...orderResult.rows[0], items: itemsResult.rows } 
    });
  } catch (error) {
    console.error('Get Order Error:', error);
    res.status(500).json({ status: false, message: 'Failed to fetch order' });
  }
});

// Update order status
router.patch('/orders/:id/status', async (req, res) => {
  const { status } = req.body;
  const validStatuses = ['pending', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded'];
  
  if (!validStatuses.includes(status)) {
    return res.status(400).json({ status: false, message: 'Invalid status' });
  }
  
  try {
    const result = await query(
      'UPDATE orders SET status = $1 WHERE id = $2 RETURNING *',
      [status, req.params.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ status: false, message: 'Order not found' });
    }
    res.json({ status: true, data: result.rows[0] });
  } catch (error) {
    console.error('Update Order Status Error:', error);
    res.status(500).json({ status: false, message: 'Failed to update order status' });
  }
});

// ============ DASHBOARD STATS ============

router.get('/stats', async (req, res) => {
  try {
    const totalOrders = await query('SELECT COUNT(*) as count FROM orders');
    const totalRevenue = await query("SELECT COALESCE(SUM(amount), 0) as total FROM orders WHERE status = 'success'");
    const totalProducts = await query('SELECT COUNT(*) as count FROM products WHERE is_active = true');
    const pendingOrders = await query("SELECT COUNT(*) as count FROM orders WHERE status = 'pending'");
    const recentOrders = await query('SELECT * FROM orders ORDER BY created_at DESC LIMIT 5');

    res.json({
      status: true,
      data: {
        totalOrders: parseInt(totalOrders.rows[0].count),
        totalRevenue: parseFloat(totalRevenue.rows[0].total) || 0,
        totalProducts: parseInt(totalProducts.rows[0].count),
        pendingOrders: parseInt(pendingOrders.rows[0].count),
        recentOrders: recentOrders.rows
      }
    });
  } catch (error) {
    console.error('Get Stats Error:', error);
    res.status(500).json({ status: false, message: 'Failed to fetch stats' });
  }
});

// ============ AUTH ============

// Simple login (for demo - in production use proper auth)
router.post('/login', async (req, res) => {
  const { password } = req.body;
  const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'lumiere2024';

  if (password === ADMIN_PASSWORD) {
    res.json({ status: true, message: 'Login successful' });
  } else {
    res.status(401).json({ status: false, message: 'Invalid password' });
  }
});

export default router;
