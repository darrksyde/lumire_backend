import express from 'express';
import axios from 'axios';
import { query } from './db.js';

const router = express.Router();

const PAYSTACK_BASE_URL = 'https://api.paystack.co';

// Initialize Transaction
router.post('/initialize', async (req, res) => {
  const { email, amount, metadata } = req.body;
  const PAYSTACK_SECRET_KEY = process.env.PAYSTACK_SECRET_KEY;

  if (!PAYSTACK_SECRET_KEY) {
    console.error('PAYSTACK_SECRET_KEY is missing');
    return res.status(500).json({ status: false, message: 'Server configuration error: Missing API Key' });
  }

  try {
    // 1. Call Paystack API
    const response = await axios.post(
      `${PAYSTACK_BASE_URL}/transaction/initialize`,
      {
        email,
        amount, // Amount in kobo
        metadata,
        callback_url: req.body.callback_url // Optional: override default
      },
      {
        headers: {
          Authorization: `Bearer ${PAYSTACK_SECRET_KEY}`,
          'Content-Type': 'application/json'
        }
      }
    );

    const { authorization_url, access_code, reference } = response.data.data;

    // 2. Save to Neon DB
    await query(
      `INSERT INTO orders (reference, email, amount, provider, status, metadata)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [reference, email, amount / 100, 'paystack', 'pending', metadata]
    );

    res.json({
      status: true,
      data: { authorization_url, access_code, reference }
    });

  } catch (error) {
    console.error('Paystack Init Error:', error.response?.data || error.message);
    res.status(500).json({ 
      status: false, 
      message: error.response?.data?.message || 'Payment initialization failed',
      error: error.response?.data 
    });
  }
});

// Verify Transaction
router.get('/verify/:reference', async (req, res) => {
  const { reference } = req.params;
  const PAYSTACK_SECRET_KEY = process.env.PAYSTACK_SECRET_KEY;

  try {
    // 1. Call Paystack API
    const response = await axios.get(
      `${PAYSTACK_BASE_URL}/transaction/verify/${reference}`,
      {
        headers: { Authorization: `Bearer ${PAYSTACK_SECRET_KEY}` }
      }
    );

    const data = response.data.data;

    // 2. Update Neon DB
    if (data.status === 'success') {
      await query(
        `UPDATE orders SET status = $1 WHERE reference = $2`,
        ['success', reference]
      );
    } else {
       await query(
        `UPDATE orders SET status = $1 WHERE reference = $2`,
        [data.status, reference]
      );
    }

    res.json({ status: true, data });

  } catch (error) {
    console.error('Paystack Verify Error:', error.response?.data || error.message);
    res.status(500).json({ status: false, message: 'Verification failed' });
  }
});

// Webhook Handler (Optional but recommended)
router.post('/webhook', async (req, res) => {
  // Validate event signature here (omitted for brevity, but crucial for production)
  const event = req.body;

  if (event.event === 'charge.success') {
    const { reference } = event.data;
    await query(
      `UPDATE orders SET status = 'success' WHERE reference = $1`,
      [reference]
    );
  }

  res.sendStatus(200);
});

export default router;
