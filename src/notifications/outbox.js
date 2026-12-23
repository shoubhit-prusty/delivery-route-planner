import { config } from '../config.js';
import { pool } from '../db/pool.js';

export const ON_THE_WAY = 'order_on_the_way';
export const DELIVERED = 'order_delivered';

const BATCH = 10;
const MAX_ATTEMPTS = 8;
const RETRY_AFTER_SECONDS = 30; // if this process dies while sending, try again after this
const isEnabled = () => Boolean(config.pingflowUrl && config.pingflowApiKey);

// Saves messages for these orders. Must use the caller's transaction, so the
// messages exist exactly when the event does.
export async function saveNotifications(client, template, orderIds) {
  if (!isEnabled() || orderIds.length === 0) return;
  await client.query(
    `INSERT INTO notifications (order_id, template, data)
     SELECT orders.id, $1, jsonb_build_object(
       'customerName', customer_name,
       'storeName', stores.name,
       'minutesAway', greatest(1, round(arrive_at - clock_minutes))
     )
     FROM orders JOIN stores ON stores.id = store_id
     WHERE orders.id = ANY($2) AND customer_email IS NOT NULL
     ON CONFLICT DO NOTHING`,
    [template, orderIds],
  );
}

// Sends the messages that are due.
export async function sendNotifications() {
  if (!isEnabled()) return;

  // Claim a batch by moving its next try into the future. SKIP LOCKED lets
  // several workers do this at once without taking the same messages.
  const { rows } = await pool.query(
    `UPDATE notifications SET attempts = attempts + 1, next_try_at = now() + $2 * interval '1 second'
     FROM orders
     WHERE orders.id = order_id AND notifications.id IN (
       SELECT id FROM notifications WHERE status = 'pending' AND next_try_at <= now()
       ORDER BY next_try_at LIMIT $1 FOR UPDATE SKIP LOCKED
     )
     RETURNING notifications.*, customer_email`,
    [BATCH, RETRY_AFTER_SECONDS],
  );
  await Promise.all(rows.map(sendOne));
}

async function sendOne(notification) {
  let problem;
  let isPermanent = false;
  try {
    const response = await fetch(`${config.pingflowUrl}/v1/notifications`, {
      method: 'POST',
      headers: {
        'x-api-key': config.pingflowApiKey,
        'content-type': 'application/json',
        // If our last try did arrive, PingFlow sees the same key and won't send twice.
        'idempotency-key': notification.id,
      },
      body: JSON.stringify({
        user: { id: notification.order_id, email: notification.customer_email },
        channels: ['email'],
        template: notification.template,
        data: notification.data,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (response.ok) return setStatus(notification.id, 'sent');
    problem = `PingFlow answered ${response.status}`;
    // 4xx means our request is wrong, so repeating it won't help. The
    // exceptions are "too slow" and "too many requests".
    isPermanent = response.status < 500 && ![408, 429].includes(response.status);
  } catch (error) {
    problem = error.message;
  }

  console.error(`Notification ${notification.id}, try ${notification.attempts}: ${problem}`);
  if (isPermanent || notification.attempts >= MAX_ATTEMPTS) return setStatus(notification.id, 'failed');
  const waitSeconds = Math.min(2 ** notification.attempts, 300) * (0.5 + Math.random() / 2);
  return pool.query("UPDATE notifications SET next_try_at = now() + $2 * interval '1 second' WHERE id = $1", [notification.id, waitSeconds]);
}

const setStatus = (id, status) => pool.query('UPDATE notifications SET status = $2 WHERE id = $1', [id, status]);
