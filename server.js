import express from 'express';
import sqlite3 from 'sqlite3';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
const dbPath = process.env.SQLITE_PATH || './bookstore_106.db';
const sqlite = sqlite3.verbose();
const db = new sqlite.Database(dbPath);

// Ensure foreign keys are enforced on the SQLite connection
db.serialize(() => {
  db.run('PRAGMA foreign_keys = ON;');
});

// Simple async wrappers around sqlite3 callbacks
function dbAll(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) return reject(err);
      resolve(rows);
    });
  });
}

function dbGet(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) return reject(err);
      resolve(row);
    });
  });
}

app.use(express.json());
app.use(express.static('public'));

// 1. Daily & Monthly Sales Revenue Summary
app.get('/api/accounting/summary', async (req, res) => {
  const { period = 'daily', start, end, year } = req.query;

  try {
    if (period === 'monthly') {
      const targetYear = parseInt(year, 10) || new Date().getFullYear();
      const yearStr = String(targetYear);
      const sql = `
        SELECT
          strftime('%Y-%m', sale_timestamp) AS period_label,
          CAST(COUNT(*) AS INTEGER) AS transaction_count,
          ROUND(SUM(total_amount), 2) AS total_revenue
        FROM sales
        WHERE strftime('%Y', sale_timestamp) = ?
        GROUP BY strftime('%Y-%m', sale_timestamp)
        ORDER BY period_label ASC;
      `;
      const rows = await dbAll(sql, [yearStr]);
      return res.json({ period: 'monthly', year: targetYear, results: rows });
    }

    // Default: daily summary
    const conditions = [];
    const params = [];
    if (start) {
      params.push(start);
      conditions.push(`date(sale_timestamp) >= date(?)`);
    }
    if (end) {
      params.push(end);
      conditions.push(`date(sale_timestamp) <= date(?)`);
    }
    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const sql = `
      SELECT
        strftime('%Y-%m-%d', sale_timestamp) AS period_label,
        CAST(COUNT(*) AS INTEGER) AS transaction_count,
        ROUND(SUM(total_amount), 2) AS total_revenue
      FROM sales
      ${whereClause}
      GROUP BY strftime('%Y-%m-%d', sale_timestamp)
      ORDER BY period_label DESC;
    `;
    const rows = await dbAll(sql, params);
    res.json({ period: 'daily', results: rows });
  } catch (err) {
    console.error('Summary error:', err);
    res.status(500).json({ error: err.message });
  }
});

// 2. Search Past Sales Receipts (by optional saleId or date)
app.get('/api/receipts', async (req, res) => {
  const { saleId, date } = req.query;
  const conditions = [];
  const params = [];

  if (saleId) {
    params.push(parseInt(saleId, 10));
    conditions.push(`sale_id = ?`);
  }
  if (date) {
    params.push(date);
    conditions.push(`date(sale_timestamp) = date(?)`);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const sql = `
    SELECT sale_id, sale_timestamp, total_amount, payment_method
    FROM sales
    ${whereClause}
    ORDER BY sale_timestamp DESC;
  `;

  try {
    const rows = await dbAll(sql, params);
    res.json(rows);
  } catch (err) {
    console.error('Receipt search error:', err);
    res.status(500).json({ error: err.message });
  }
});

// 3. Get Single Itemized Receipt
app.get('/api/receipts/:saleId', async (req, res) => {
  const saleId = parseInt(req.params.saleId, 10);
  if (Number.isNaN(saleId) || String(saleId) !== req.params.saleId.trim()) {
    return res.status(400).json({ error: 'Invalid saleId' });
  }

  try {
    const header = await dbGet(
      'SELECT sale_id, sale_timestamp, total_amount, payment_method FROM sales WHERE sale_id = ?',
      [saleId]
    );
    if (!header) {
      return res.status(404).json({ error: 'Receipt not found' });
    }

    const items = await dbAll(
      `SELECT si.item_id, b.title, b.isbn, si.quantity, si.unit_price,
              ROUND(si.quantity * si.unit_price, 2) AS line_total
       FROM sale_items si
       JOIN books b ON si.book_id = b.book_id
       WHERE si.sale_id = ?`,
      [saleId]
    );

    res.json({
      receipt: header,
      items
    });
  } catch (err) {
    console.error('Receipt detail error:', err);
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 3106;
app.listen(PORT, () => {
  console.log(`TASK-106 SQLite module running at http://localhost:${PORT} (${dbPath})`);
});