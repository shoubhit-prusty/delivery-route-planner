import { useCallback, useEffect, useMemo, useState } from 'react';
import { AddOrder } from './AddOrder.jsx';
import { getStore, optimize } from './api.js';
import { MapView } from './MapView.jsx';
import { Comparison, RiderList, Undelivered } from './Results.jsx';

const NOTHING = [];

export function StoreScreen({ initialState, onLeave }) {
  const [state, setState] = useState(initialState);
  const [view, setView] = useState('optimized');
  const [place, setPlace] = useState(null); // where the user clicked to add an order
  const [error, setError] = useState('');
  const { store, plan, isPlanning } = state;

  const refresh = useCallback(() => getStore(store.id).then(setState, (problem) => setError(problem.message)), [store.id]);

  // While a plan is being made, check every half second.
  useEffect(() => {
    if (!isPlanning) return undefined;
    const timer = setInterval(refresh, 500);
    return () => clearInterval(timer);
  }, [isPlanning, refresh]);

  const routes = useMemo(() => {
    if (!plan) return NOTHING;
    if (view === 'baseline') {
      return plan.baseline.routes.map((orderIds, i) => ({ riderId: state.riders[i].id, orderIds }));
    }
    return plan.routes.map((route) => ({ riderId: route.riderId, orderIds: route.stops.map((stop) => stop.orderId) }));
  }, [state, view]);

  const unassigned = useMemo(() => {
    if (!plan) return NOTHING;
    if (view === 'optimized') return plan.unassigned.map((item) => item.orderId);
    const planned = new Set(plan.baseline.routes.flat());
    return [...plan.routes.flatMap((route) => route.stops), ...plan.unassigned]
      .map((item) => item.orderId)
      .filter((id) => !planned.has(id));
  }, [state, view]);

  async function run(action) {
    setError('');
    try {
      await action();
      await refresh();
    } catch (problem) {
      setError(problem.message);
    }
  }

  return (
    <div className="store-screen">
      <aside>
        <header>
          <h1>{store.name}</h1>
          <p>{state.orders.length} orders · {state.riders.length} riders</p>
        </header>
        <button className="primary" disabled={isPlanning} onClick={() => run(() => optimize(store.id))}>
          {isPlanning ? 'Planning routes…' : 'Optimize routes'}
        </button>
        {error && <p className="error" role="alert">{error}</p>}
        {place ? (
          <AddOrder key={`${place.lat},${place.lng}`} storeId={store.id} place={place} onCancel={() => setPlace(null)}
            onDone={() => { setPlace(null); refresh(); }} />
        ) : (
          <p className="hint">Click the map to add an order.</p>
        )}
        {plan && (
          <>
            <Comparison plan={plan} view={view} onView={setView} />
            <Undelivered state={state} />
            <RiderList state={state} />
          </>
        )}
        <button className="link" onClick={onLeave}>Start again with a new store</button>
      </aside>
      <MapView state={state} routes={routes} unassigned={unassigned} onMapClick={setPlace} />
    </div>
  );
}
