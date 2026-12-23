// The three small changes we can make to a plan. Each one returns the changed
// routes as [riderIndex, newRoute] pairs and leaves the original untouched.

// Relocate: take one order out and put it somewhere else (same rider or another).
export function relocate(routes, fromRider, fromPosition, toRider, toPosition) {
  const order = routes[fromRider][fromPosition];
  const without = routes[fromRider].toSpliced(fromPosition, 1);
  if (fromRider === toRider) return [[fromRider, without.toSpliced(toPosition, 0, order)]];
  return [
    [fromRider, without],
    [toRider, routes[toRider].toSpliced(toPosition, 0, order)],
  ];
}

// Swap: two orders trade places (same rider or two riders).
export function swap(routes, riderA, positionA, riderB, positionB) {
  const orderA = routes[riderA][positionA];
  const orderB = routes[riderB][positionB];
  if (riderA === riderB) {
    return [[riderA, routes[riderA].with(positionA, orderB).with(positionB, orderA)]];
  }
  return [
    [riderA, routes[riderA].with(positionA, orderB)],
    [riderB, routes[riderB].with(positionB, orderA)],
  ];
}

// 2-opt: reverse the part of one route between two positions.
// This removes crossings: A -> C -> B -> D becomes A -> B -> C -> D.
export function reversePart(routes, rider, start, end) {
  const route = routes[rider];
  return [[rider, [...route.slice(0, start), ...route.slice(start, end + 1).reverse(), ...route.slice(end + 1)]]];
}
