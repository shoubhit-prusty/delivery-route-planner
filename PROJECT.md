# The project, explained simply

## 1. What it is

A store has orders to deliver and a few riders. This app decides:

- **who** delivers each order,
- **in what sequence**, and
- **when** each order arrives.

It tries to use the least travel while keeping every deadline and never
overfilling a bag.

The formal name is the **Vehicle Routing Problem with Time Windows (VRPTW)**.

## 2. Why it is hard

With 10 stops, one rider can visit them in 3.6 million different sequences. With
20 stops it is about 2.4 quintillion. Nobody can try them all, so we make a good
plan quickly and then improve it.

## 3. The algorithm

> Make a plan -> try small changes -> keep the best one.

```
  D --- C ------ SHOP ------ A --- B
 -7    -5         0          5     7    (minutes from the shop)
```

**Step 1: cheapest insertion** (`cheapestInsertion.js`)
Take the most urgent order first and put it where it adds the least travel.
If Ravi is already going to A, adding B costs only 4 minutes: 2 further out and
2 further back.

    extra = time(before -> new) + time(new -> after) - time(before -> after)

**Step 2: local search** (`localSearch.js`, `moves.js`)
Try small changes and keep the ones that help:

| Change | What it does |
|---|---|
| Relocate | Moves one order to another place or rider |
| Swap | Exchanges two orders |
| 2-opt | Reverses part of a route, which removes crossings |

Example: Ravi does A, C (20 min) and Sam does B, D (28 min), 48 in total. Swap C
and B, and it becomes 14 + 14 = 28.

**Step 3: simulated annealing** (`simulatedAnnealing.js`)
Local search stops when no single change helps, even if a better plan exists. So
we sometimes accept a slightly worse plan: often at the start, rarely at the end.
The best plan seen is always kept.

    chance of accepting = e^(-extra / temperature)

**Checking it: bitmask DP** (`exact.js`)
For small problems we can find the perfect answer and compare. A bitmask is a
number whose bits say which orders are done: `0101` means orders 1 and 3. The
work grows about 3 times with every order, so it can't be the main algorithm.

## 4. Results

From `npm run compare`: 100 made-up problems, 50 orders, 5 riders.

| | Nearest order first | Our planner |
|---|---|---|
| Problems with every order delivered | 29 of 100 | 100 of 100 |
| Travel, where both deliver everything | | 24.8% less |

On 50 small problems it found the perfect answer in 49. The largest gap was 0.40%.

These are simulations, not a real delivery company. Always say so.

## 5. What happens when you use it

1. **You press Optimize.** The API saves a "queued" plan, puts a job in Redis,
   and answers at once.
2. **The worker takes the job.** It reads the orders, gets travel times, and runs
   the algorithm in a separate thread.
3. **It checks and saves the plan,** but only if the orders have not changed.
4. **The browser is told** through a WebSocket and draws the routes.
5. **You press Start.** Every second the store's clock moves one minute. Free
   riders leave, orders are delivered, and riders come back.
6. **You add an order.** A new plan is made. Orders already in a bag stay with
   their rider; only waiting orders are planned.
7. **Customers get an email** through PingFlow, if it is connected.

## 6. The folders

| Folder | What is inside |
|---|---|
| `src/algorithm` | The planner. Plain functions with no database, so easy to test |
| `src/data` | Sample orders and travel time estimates |
| `src/db` | Database connection, tables (`migrations/`) and queries |
| `src/planning` | The queue, the solver thread, travel times, saving plans |
| `src/live` | The clock, trips and WebSockets |
| `src/notifications` | Messages to PingFlow |
| `src/server` | The API |
| `src/worker` | Starts the background work |
| `web` | The website |
| `test` | Tests |

## 7. Problems we met, and the fixes

**1. The first algorithm travelled more than the simple one.**
Cheapest insertion delivered more orders on time but travelled 27.6% more. Taking
urgent orders first made riders zigzag. We tried five other sequences; those that
clearly cut travel missed many more orders. Local search fixed it: 14.3% *less* travel than
the baseline, and 24.8% less with simulated annealing.

**2. An order could be added while a plan was being made.**
The finished plan would miss it. Every change adds 1 to the store's `version`. A
plan is saved only if the version is still the same; otherwise we plan again.
This is called *optimistic locking*.

**3. A free rider was ignored.**
A new order went to a rider who was still out, because the travel was equal. Now
each minute of delay costs a little in the score.

**4. Pressing Optimize again could give a worse plan.**
The search is partly random, so the same 40 orders gave anything from 229 to 241
minutes. Now a new plan replaces the current one only if it is better.

**5. Planning would freeze the API.**
It keeps the CPU busy for a second, and Node.js does one thing at a time. It runs
in a worker thread, and the API answers "accepted" without waiting.

**6. A message could be lost in a crash.**
If we saved "delivered" and crashed before sending the email, it would never go
out. We save the message in the same transaction and send it afterwards
(*transactional outbox*). Repeats use the same key, so PingFlow never sends twice.

**7. The test server hid a mistake.**
Our pretend PingFlow accepted any login header, so the tests passed with the
wrong one. Reading PingFlow's code showed it, and a run against the real PingFlow confirmed the
fix. The pretend server now checks it too.

## 8. Why these tools

| Tool | Why |
|---|---|
| PostgreSQL | Transactions and row locks keep orders and trips correct |
| Redis + BullMQ | Queue with retries; also the cache and messages between processes |
| Worker thread | Keeps heavy work away from the API |
| WebSocket | The server can push changes, so the browser need not keep asking |
| OSRM | Free road times. One request gets the whole table, and it is cached |

## 9. STAR answer

- **Situation:** Sending each rider to the nearest order looks sensible, but it
  wastes travel and misses deadlines.
- **Task:** I wanted a system that plans routes for many riders with bag limits
  and deadlines, and re-plans when new orders arrive.
- **Action:** I built the planner in three steps (cheapest insertion, local search
  and simulated annealing), ran it in a background worker, handled orders that
  arrive during planning with version checks, and showed it on a live map.
- **Result:** On 100 simulated problems it delivered every order, against 29 of
  100 for the simple method, with 24.8% less travel where both delivered
  everything. On small problems it matched the perfect answer in 49 of 50.

**In one minute:** "It is a delivery route planner. Given orders with deadlines
and riders with limited bags, it decides who delivers what and in which sequence.
The problem is NP-hard, so I build a plan greedily, improve it with local search,
and use simulated annealing to avoid getting stuck. I checked it against an exact
solver on small cases. Planning runs in the background, and the map updates live."

## 10. Questions you may be asked

**Why not use bitmask DP for everything?**
The work grows about 3 times per order. 12 orders is fine; 50 is impossible.

**Is your answer the best possible?**
Not guaranteed. On small problems it was in 49 of 50. For large ones the perfect
answer is unknown, so I compare with a baseline.

**Why is the 24.8% measured on only 29 problems?**
In the others the simple method skipped orders. Skipping orders also reduces
travel, so comparing them would be unfair.

**What if two workers run at once?**
Moving the clock is one database update that only succeeds if a second has
passed, so it happens once. The database also refuses two trips for one rider.

**What if OSRM is down?**
We use estimated times and the website says so.

**Can a rider get a new order while out?**
No. The goods are at the store, so it goes on a later trip or to a free rider.

**How would you handle 10,000 orders?**
Split the city into areas and plan each on its own, with more workers. I have not
built or tested that.

**What would you improve next?**
User accounts, routes drawn along real roads, traffic, and orders picked up from
many restaurants.
