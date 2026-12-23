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
- [x] Local search and simulated annealing
- [x] Exact solver for checking small problems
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
