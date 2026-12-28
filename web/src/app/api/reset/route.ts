import { NextResponse } from "next/server";
import { getPool } from "@/lib/db";

export const runtime = "nodejs";

const DELETE_SQL = `DELETE FROM orders WHERE id IN ('ORD-101', 'ORD-102', 'ORD-103', 'ORD-104', 'ORD-105', 'ORD-106');`;

const INSERT_RETURNING_SQL = `
INSERT INTO orders (id, customer, phone_last4, item, amount, payment, status, courier, tracking, ordered_at, delivered_at, eta)
VALUES
  ('ORD-101', 'Aarav Sharma', '4321', 'Vitamin C Glow Serum (30ml)', 899, 'PREPAID', 'Out for Delivery', 'BlueDart', 'BD-77410239', NOW() - INTERVAL '3 days', NULL, 'Today by 6 PM'),
  ('ORD-102', 'Priya Nair', '8890', 'Hydra-Barrier Night Cream', 1299, 'PREPAID', 'Delivered', 'Delhivery', 'DL-55290184', NOW() - INTERVAL '18 days', NOW() - INTERVAL '14 days', NULL),
  ('ORD-103', 'Rohan Verma', '1177', 'Green Tea Face Wash and Toner', 749, 'COD', 'Processing', NULL, NULL, NOW() - INTERVAL '6 hours', NULL, 'Expected in 3-4 days'),
  ('ORD-104', 'Sneha Kapoor', '5612', 'Niacinamide Pore Refining Serum', 999, 'PREPAID', 'Delivered', 'Delhivery', 'DL-66381209', NOW() - INTERVAL '7 days', NOW() - INTERVAL '3 days', NULL),
  ('ORD-105', 'Vikram Joshi', '7345', 'SPF 50 Mineral Sunscreen Gel', 649, 'COD', 'Shipped', 'BlueDart', 'BD-88120477', NOW() - INTERVAL '2 days', NULL, 'Expected tomorrow'),
  ('ORD-106', 'Ananya Iyer', '2468', 'Rosehip Botanical Facial Oil', 1499, 'PREPAID', 'Delivered', 'XpressBees', 'XB-33901742', NOW() - INTERVAL '4 days', NOW() - INTERVAL '1 day', NULL)
RETURNING id, customer, phone_last4, item, amount, payment, status,
          courier, tracking, ordered_at, delivered_at, eta;
`;

export async function POST() {
  try {
    const pool = getPool();
    await pool.query("BEGIN");
    let rows;
    try {
      await pool.query(DELETE_SQL);
      const inserted = await pool.query(INSERT_RETURNING_SQL);
      await pool.query("COMMIT");
      rows = inserted.rows;
    } catch (innerErr) {
      await pool.query("ROLLBACK");
      throw innerErr;
    }

    return NextResponse.json({ ok: true, orders: rows });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Reset failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
