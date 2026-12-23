ALTER TABLE stores
  ADD COLUMN running   BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN ticked_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- When the rider is back at the store and can take another trip.
ALTER TABLE riders ADD COLUMN free_at DOUBLE PRECISION NOT NULL DEFAULT 0;

-- A trip is a route a rider has really started. A plan can still change; a trip
-- can't, because the orders are already in the rider's bag.
CREATE TABLE trips (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id   UUID NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  rider_id   UUID NOT NULL REFERENCES riders(id) ON DELETE CASCADE,
  left_at    DOUBLE PRECISION NOT NULL,
  returns_at DOUBLE PRECISION NOT NULL,
  finished   BOOLEAN NOT NULL DEFAULT false
);

-- The database itself refuses to send a rider on two trips at once.
CREATE UNIQUE INDEX one_trip_per_rider ON trips (rider_id) WHERE NOT finished;

ALTER TABLE orders
  ADD COLUMN trip_id   UUID REFERENCES trips(id) ON DELETE SET NULL,
  ADD COLUMN arrive_at DOUBLE PRECISION;

-- Which version of the orders a plan was made for.
ALTER TABLE plans ADD COLUMN store_version INT;

CREATE INDEX stores_running ON stores (id) WHERE running;
