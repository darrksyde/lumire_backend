import express from 'express';
import axios from 'axios';
import { query } from './db.js';

const router = express.Router();

const OPAY_PUBLIC_KEY = process.env.VITE_OPAY_PUBLIC_KEY;
const OPAY_MERCHANT_ID = process.env.VITE_OPAY_MERCHANT_ID;
// Note: OPay Create API uses PUBLIC KEY, but we proxy it to keep logic centralized 
// and to handle DB insertion securely.
const OPAY_BASE_URL = 'https://testapi.opaycheckout.com/api/v1/international'; // Staging

router.post('/initialize', async (req, res) => {
  const { email, amount, name, reference } = req.body;

  try {
    // 1. Call OPay API
    const response = await axios.post(
      `${OPAY_BASE_URL}/cashier/create`,
      {
        country: 'NG',
        reference: reference, // Unique ref from frontend or generated here
        amount: {
          total: amount * 100, // OPay expects kobo/cents
          currency: 'NGN'
        },
        returnUrl: `${req.headers.origin}/checkout/success`, // Dynamic origin
        cancelUrl: `${req.headers.origin}/checkout/cancel`,
        product: {
          name: 'Lumière Jewelry',
          description: 'Luxury Purchase'
        },
        userInfo: {
          userEmail: email,
          userName: name
        }
      },
      {
        headers: {
          'Authorization': `Bearer ${OPAY_PUBLIC_KEY}`,
          'MerchantId': OPAY_MERCHANT_ID,
          'Content-Type': 'application/json'
        }
      }
    );

    const data = response.data;

    if (data.code === '00000') {
       // 2. Save to Neon DB
       await query(
        `INSERT INTO orders (reference, email, amount, provider, status)
         VALUES ($1, $2, $3, $4, $5)`,
        [reference, email, amount, 'opay', 'pending']
      );

      res.json({ status: true, data: data.data });
    } else {
      throw new Error(data.message);
    }

  } catch (error) {
    console.error('OPay Init Error:', error.response?.data || error.message);
    res.status(500).json({ 
      status: false, 
      message: 'OPay initialization failed',
      error: error.response?.data 
    });
  }
});

export default router;
