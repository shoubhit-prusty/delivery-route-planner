// Where a rider is right now, worked out from the trip's planned times.
export function riderPosition(state, trip) {
  const { store } = state;
  const clock = store.clockMinutes;
  let place = store;
  let leaves = trip.leftAt;

  const stops = tripStops(state, trip).map((order) => ({ ...order, leaves: order.arriveAt + state.serviceMinutes }));
  for (const stop of [...stops, { ...store, arriveAt: trip.returnsAt }]) {
    if (clock <= leaves) return place; // still at the door
    if (clock < stop.arriveAt) {
      const part = (clock - leaves) / (stop.arriveAt - leaves);
      return { lat: place.lat + (stop.lat - place.lat) * part, lng: place.lng + (stop.lng - place.lng) * part };
    }
    place = stop;
    leaves = stop.leaves;
  }
  return store;
}

export const tripStops = (state, trip) =>
  state.orders.filter((order) => order.tripId === trip.id).sort((a, b) => a.arriveAt - b.arriveAt);

// Routes in the plan that have not started yet.
export function waitingRoutes(state) {
  const waiting = new Set(state.orders.filter((order) => order.status === 'waiting').map((order) => order.id));
  return (state.plan?.routes ?? []).filter((route) => route.stops.length > 0 && route.stops.every((stop) => waiting.has(stop.orderId)));
}
