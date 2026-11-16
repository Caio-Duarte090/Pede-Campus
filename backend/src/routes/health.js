import { Router } from 'express';
import { pool } from '../db/pool.js';

const router = Router();
const HEALTHY_RESPONSE = Object.freeze({ status: 'ok', database: 'connected' });
const UNAVAILABLE_RESPONSE = Object.freeze({ status: 'error', database: 'unavailable' });

router.get('/', async (_request, response) => {
  try {
    await pool.query('SELECT 1');
    response.status(200).json(HEALTHY_RESPONSE);
  } catch {
    console.error('Health check failed: database unavailable');
    response.status(503).json(UNAVAILABLE_RESPONSE);
  }
});

export default router;
