-- All times are minutes on the store's own clock, which starts at 0. The
-- simulation can then run faster than real time, and the algorithm uses the
-- same numbers.
CREATE TABLE stores (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name          TEXT NOT NULL,
  lat           DOUBLE PRECISION NOT NULL,
  lng           DOUBLE PRECISION NOT NULL,
  clock_minutes DOUBLE PRECISION NOT NULL DEFAULT 0,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE riders (
  id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id  UUID NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  number    INT NOT NULL,
  name      TEXT NOT NULL,
  bag_limit INT NOT NULL CHECK (bag_limit > 0),
  UNIQUE (store_id, number)
);

CREATE TABLE orders (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id       UUID NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  number         INT NOT NULL,
  customer_name  TEXT NOT NULL,
  customer_email TEXT,
  lat            DOUBLE PRECISION NOT NULL,
  lng            DOUBLE PRECISION NOT NULL,
  size           INT NOT NULL CHECK (size > 0),
  deadline       DOUBLE PRECISION NOT NULL,
  status         TEXT NOT NULL DEFAULT 'waiting'
                 CHECK (status IN ('waiting', 'on_the_way', 'delivered')),
  UNIQUE (store_id, number)
);

CREATE INDEX orders_by_status ON orders (store_id, status);
