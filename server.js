import express from 'express';
import sqlite3 from 'sqlite3';
import dotenv from 'dotenv';
import { processCheckout } from './salesService.js';

dotenv.config();

const app = express();
const port = Number.parseInt(process.env.PORT, 10) || 3105;
const dbPath = process.env.SQLITE_PATH || './bookstore_105.db';

const sqlite = sqlite3.verbose();
const db = new sqlite.Database(dbPath);

db.serialize(() => {
  db.run('PRAGMA foreign_keys = ON;');
});

app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', task: 'TASK-105', database: dbPath });
});

app.post('/api/sales/checkout', async (req, res) => {
  try {
    const result = await processCheckout(db, {
      items: req.body?.items,
      paymentMethod: req.body?.payment_method ?? req.body?.paymentMethod ?? 'Cash'
    });
    res.status(201).json(result);
  } catch (err) {
    const status = err.statusCode || 500;
    if (status >= 500) {
      console.error('Checkout error:', err);
    }
    res.status(status).json({ error: err.message });
  }
});

app.listen(port, () => {
  console.log(`TASK-105 checkout service running at http://localhost:${port}`);
});