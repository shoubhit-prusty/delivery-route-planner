-- Goes up by one whenever the orders change. A plan is only saved if the number
-- is still what it was when planning started.
ALTER TABLE stores ADD COLUMN version INT NOT NULL DEFAULT 0;

CREATE TABLE plans (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id      UUID NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  status        TEXT NOT NULL DEFAULT 'queued'
                CHECK (status IN ('queued', 'running', 'done', 'failed')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at   TIMESTAMPTZ,
  -- A plan is written once and always read whole, so JSON is simpler than rows.
  routes        JSONB,
  unassigned    JSONB,
  travel        DOUBLE PRECISION,
  baseline      JSONB, -- the simple plan, to compare with
  travel_source TEXT
);

CREATE INDEX plans_latest ON plans (store_id, finished_at DESC) WHERE status = 'done';
