# Delivery Route Planner

Plans delivery routes for several riders from one store. It decides who
delivers each order and in what sequence, respecting each rider's bag limit and
each order's deadline.

This is the Vehicle Routing Problem with Time Windows (VRPTW). It is NP-hard, so
trying every possible plan is not practical. The planner builds a good plan
quickly and then improves it.

## Status

- [x] Sample data, plan checker and tests
- [x] Nearest neighbour (baseline)
- [x] Cheapest insertion (greedy)
- [ ] Local search and simulated annealing
- [ ] Database and API
- [ ] Map
- [ ] Background worker and caching
- [ ] Live riders and re-planning

## Run it

Needs Node.js 22 or newer. There is nothing to install.

```bash
npm test
npm run compare
```

## How it works

1. **Travel table:** minutes between every pair of places. For now this is
   straight-line distance x 1.3 at 20 km/h, not real roads.
2. **Nearest neighbour:** each rider keeps going to the nearest order that is
   still possible.
3. **Cheapest insertion:** takes the most urgent order first and puts it where
   it adds the least travel, trying every position of every rider.

A plan's score is its travel minutes plus 1000 for each undelivered order. Lower
is better.

## Results so far

Averages over 100 made-up problems with 50 orders and 5 riders each:

| Algorithm | Travel (min) | Undelivered orders | Problems with everything delivered |
|---|---|---|---|
| Nearest neighbour | 393.1 | 1.25 | 29 of 100 |
| Cheapest insertion | 510.2 | 0.29 | 88 of 100 |

Cheapest insertion delivers more orders on time but travels further. Serving
urgent orders first makes the routes zigzag. On the 25 problems where both
deliver everything, it travels 27.6% more. Local search is the next step, to
reduce that travel.
