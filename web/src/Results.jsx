import { clockTime, riderColor } from './format.js';
import { tripStops, waitingRoutes } from './live.js';

const minutes = (value) => `${Math.round(value)} min`;

export function Comparison({ plan, view, onView }) {
  const { baseline } = plan;
  const options = [
    { id: 'baseline', name: 'Nearest first', travel: baseline.travel, undelivered: baseline.undelivered },
    { id: 'optimized', name: 'Optimized', travel: plan.travel, undelivered: plan.unassigned.length },
  ];
  // Travel is only comparable when both plans deliver the same number of orders.
  const saved = baseline.undelivered === plan.unassigned.length && baseline.travel > 0
    ? Math.round((1 - plan.travel / baseline.travel) * 100)
    : 0;

  return (
    <section>
      <div className="compare" role="group" aria-label="Plan shown on the map">
        {options.map((option) => (
          <button key={option.id} aria-pressed={view === option.id} onClick={() => onView(option.id)}>
            <span>{option.name}</span>
            <strong>{minutes(option.travel)}</strong>
            <span className={option.undelivered ? 'bad' : ''}>
              {option.undelivered ? `${option.undelivered} undelivered` : 'all delivered'}
            </span>
          </button>
        ))}
      </div>
      {saved > 0 && <p className="saved">{saved}% less travel than sending riders to the nearest order</p>}
      <p className="hint">
        {plan.travelSource === 'osrm' ? 'Real road times.' : 'Estimated travel times.'} Lines on the map are straight, not roads.
      </p>
    </section>
  );
}

export function Progress({ state }) {
  const count = (status) => state.orders.filter((order) => order.status === status).length;
  const delivered = count('delivered');
  return (
    <section>
      <progress max={state.orders.length} value={delivered} aria-label="Orders delivered" />
      <p>{delivered} of {state.orders.length} delivered · {count('on_the_way')} on the way · {count('waiting')} waiting</p>
    </section>
  );
}

export function RiderList({ state }) {
  const orders = new Map(state.orders.map((order) => [order.id, order]));
  const planned = new Map(waitingRoutes(state).map((route) => [route.riderId, route]));

  return (
    <section>
      <h2>Riders</h2>
      {state.riders.map((rider) => {
        const trip = state.trips.find((t) => t.riderId === rider.id);
        const route = planned.get(rider.id);
        const stops = trip
          ? tripStops(state, trip)
          : (route?.stops ?? []).map((stop) => ({ ...orders.get(stop.orderId), arriveAt: stop.arriveAt }));
        const load = stops.reduce((sum, stop) => sum + stop.size, 0);
        const left = stops.filter((stop) => stop.status !== 'delivered').length;

        let summary = 'Free';
        if (trip) summary = left ? `Out · ${left} of ${stops.length} stops left` : `Back at ${clockTime(trip.returnsAt)}`;
        else if (route) summary = `${stops.length} stops · ${minutes(route.travel)} · bag ${load}/${rider.bagLimit}`;

        return (
          <details key={rider.id} className="rider">
            <summary>
              <i style={{ background: riderColor(rider) }} />
              <strong>{rider.name}</strong>
              <span>{summary}</span>
            </summary>
            <ol>
              {stops.map((stop) => (
                <li key={stop.id} className={stop.status}>
                  {stop.customerName}
                  <span>{clockTime(stop.arriveAt)} <small>by {clockTime(stop.deadline)}</small></span>
                </li>
              ))}
            </ol>
            {trip && route && <p className="hint">Next trip: {route.stops.length} stops</p>}
          </details>
        );
      })}
    </section>
  );
}

export function Undelivered({ state }) {
  const orders = new Map(state.orders.map((order) => [order.id, order]));
  const list = state.plan.unassigned.filter((item) => orders.get(item.orderId)?.status === 'waiting');
  if (list.length === 0) return null;
  return (
    <section>
      <h2 className="bad">Can't deliver ({list.length})</h2>
      <ul className="undelivered">
        {list.map(({ orderId, reason }) => (
          <li key={orderId}><strong>{orders.get(orderId).customerName}</strong> {reason}</li>
        ))}
      </ul>
    </section>
  );
}
