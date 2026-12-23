# Delivery Route Planner

Plans delivery routes for several riders from one store. It decides who
delivers each order and in what sequence, respecting each rider's bag limit and
each order's deadline.

This is the Vehicle Routing Problem with Time Windows (VRPTW). It is NP-hard, so
trying every possible plan is not practical. The planner builds a good plan
quickly and then improves it.

**New here?** [PROJECT.md](PROJECT.md) explains the whole project in simple words.

## What it does

- Plans routes for many riders in about a second
- Compares the plan with simply sending riders to the nearest order
- Simulates the day on a live map: riders leave, move, deliver and return
- Plans again by itself when a new order arrives
- Says why, when an order can't be delivered
- Emails customers through [PingFlow](https://github.com/shoubhit-prusty/PingFlow) (optional)

## Run it

Needs Node.js 22 or newer, and Docker for PostgreSQL and Redis.

```bash
docker compose up -d
npm install
npm run build
npm start
```

Open http://localhost:4000. No `.env` file is needed; see
[.env.example](.env.example) for the options.

| Command | What it does |
|---|---|
| `npm test` | Algorithm tests (no database needed) |
| `npm run test:api` | API, planning, live and notification tests |
| `npm run compare` | Measures the algorithms |
| `npm run dev` and `npm run dev:web` | Development with automatic reload, on http://localhost:5173 |
| `npm run worker` | Background work as its own process (set `RUN_WORKER_IN_API=false`) |

## Architecture

```mermaid
flowchart LR
    browser["Website<br/>React + Leaflet"]
    api["API<br/>Fastify"]
    worker["Worker<br/>planning + clock"]
    thread["Solver thread"]
    pg[("PostgreSQL")]
    redis[("Redis<br/>queue, cache, messages")]
    osrm["OSRM road times<br/>(optional)"]
    pingflow["PingFlow<br/>(optional)"]

    browser -->|HTTP| api
    api -->|WebSocket| browser
    api --> pg
    api -->|plan jobs| redis
    redis --> worker
    worker --> thread
    worker --> pg
    worker -->|"store changed"| redis
    worker --> osrm
    worker --> pingflow
```

## How it works

1. **Travel table:** minutes between every pair of places. By default this is
   straight-line distance x 1.3 at 20 km/h. Set `TRAVEL_PROVIDER=osrm` for road
   times.
2. **Nearest neighbour:** each rider keeps going to the nearest order that is
   still possible.
3. **Cheapest insertion:** takes the most urgent order first and puts it where
   it adds the least travel, trying every position of every rider.

4. **Local search:** tries small changes (move an order, swap two orders,
   reverse part of a route) and keeps the ones that help.
5. **Simulated annealing:** sometimes accepts a slightly worse plan, so it does
   not get stuck. It always keeps the best plan it has seen.

A plan's score is its travel minutes plus 1000 for each undelivered order. Lower
is better.

## Results

100 made-up problems with 50 orders and 5 riders each (`npm run compare`):

| Algorithm | Travel (min) | Undelivered orders | Problems with everything delivered | Travel vs baseline* |
|---|---|---|---|---|
| Nearest neighbour (baseline) | 393.1 | 1.25 | 29 of 100 | |
| Cheapest insertion | 510.2 | 0.29 | 88 of 100 | +27.6% |
| + local search | 345.3 | 0.02 | 99 of 100 | -14.3% |
| + simulated annealing | 304.2 | 0 | 100 of 100 | **-24.8%** |

\* Only counts problems where both deliver every order (25 to 29 of the 100),
because a plan that skips orders also travels less.

On 50 smaller problems (10 orders, 3 riders), the planner found the best possible
answer in 49. The largest gap was 0.40%.

## Deploy

[render.yaml](render.yaml) sets up a free deployment on Render. Create a
PostgreSQL database (for example on Supabase), choose **New > Blueprint** on
Render, pick this repository, and enter the database address as `DATABASE_URL`.

## Limits

- There are no user accounts. Anyone with a store's link can see and change it.
- Orders and riders are simulated, and results are from made-up data.
- Lines on the map are straight, even with real road times.
- Traffic is not considered.
