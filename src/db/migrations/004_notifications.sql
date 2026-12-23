-- Messages for customers. They are saved in the same transaction as the event
-- (rider left, order delivered) and sent afterwards, so a crash or a PingFlow
-- outage can't lose one. This is the "transactional outbox" pattern.
CREATE TABLE notifications (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(), -- also the Idempotency-Key
  order_id    UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  template    TEXT NOT NULL,
  data        JSONB NOT NULL,
  status      TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed')),
  attempts    INT NOT NULL DEFAULT 0,
  next_try_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (order_id, template)
);

CREATE INDEX notifications_due ON notifications (next_try_at) WHERE status = 'pending';
