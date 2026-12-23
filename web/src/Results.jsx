import { clockTime, riderColor } from './format.js';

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

export function RiderList({ state }) {
  const orders = new Map(state.orders.map((order) => [order.id, order]));
  return (
    <section>
      <h2>Riders</h2>
      {state.riders.map((rider) => {
        const route = state.plan.routes.find((r) => r.riderId === rider.id);
        const stops = (route?.stops ?? []).filter((stop) => orders.has(stop.orderId));
        const load = stops.reduce((sum, stop) => sum + orders.get(stop.orderId).size, 0);
        return (
          <details key={rider.id} className="rider">
            <summary>
              <i style={{ background: riderColor(rider) }} />
              <strong>{rider.name}</strong>
              <span>{stops.length ? `${stops.length} stops · ${minutes(route.travel)} · bag ${load}/${rider.bagLimit}` : 'Free'}</span>
            </summary>
            <ol>
              {stops.map((stop) => {
                const order = orders.get(stop.orderId);
                return (
                  <li key={stop.orderId}>
                    {order.customerName}
                    <span>{clockTime(stop.arriveAt)} <small>by {clockTime(order.deadline)}</small></span>
                  </li>
                );
              })}
            </ol>
          </details>
        );
      })}
    </section>
  );
}

export function Undelivered({ state }) {
  const orders = new Map(state.orders.map((order) => [order.id, order]));
  const list = state.plan.unassigned.filter((item) => orders.has(item.orderId));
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
