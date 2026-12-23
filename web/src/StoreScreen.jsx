import { useEffect, useMemo, useState } from 'react';
import { AddOrder } from './AddOrder.jsx';
import { optimize, setClock, watchStore } from './api.js';
import { clockTime } from './format.js';
import { tripStops, waitingRoutes } from './live.js';
import { MapView } from './MapView.jsx';
import { Comparison, Progress, RiderList, Undelivered } from './Results.jsx';

export function StoreScreen({ initialState, onLeave }) {
  const [state, setState] = useState(initialState);
  const [isConnected, setIsConnected] = useState(true);
  const [view, setView] = useState('optimized');
  const [place, setPlace] = useState(null); // where the user clicked to add an order
  const [error, setError] = useState('');
  const { store, plan, isPlanning } = state;
  const hasStarted = store.clockMinutes > 0;
  const isBaseline = view === 'baseline' && !hasStarted;

  useEffect(() => watchStore(store.id, setState, setIsConnected), [store.id]);

  const routes = useMemo(() => {
    if (!plan) return [];
    if (isBaseline) {
      return plan.baseline.routes
        .map((orderIds, i) => ({ riderId: state.riders[i].id, orderIds }))
        .filter((route) => route.orderIds.length > 0);
    }
    const out = state.trips.map((trip) => ({
      riderId: trip.riderId,
      orderIds: tripStops(state, trip).map((order) => order.id),
    }));
    const next = waitingRoutes(state).map((route) => ({
      riderId: route.riderId,
      orderIds: route.stops.map((stop) => stop.orderId),
      isWaiting: hasStarted,
    }));
    return [...out, ...next];
  }, [state, isBaseline]);

  const unassigned = useMemo(() => {
    if (!plan) return [];
    if (!isBaseline) return plan.unassigned.map((item) => item.orderId);
    const planned = new Set(plan.baseline.routes.flat());
    return state.orders.map((order) => order.id).filter((id) => !planned.has(id));
  }, [state, isBaseline]);

  async function run(action) {
    setError('');
    try {
      await action();
    } catch (problem) {
      setError(problem.message);
    }
  }

  const canRun = store.running || routes.length > 0;
  let dayButton = hasStarted ? 'Continue' : 'Start deliveries';
  if (store.running) dayButton = 'Pause';

  return (
    <div className="store-screen">
      <aside>
        <header>
          <h1>{store.name}</h1>
          <p>{state.orders.length} orders · {state.riders.length} riders</p>
        </header>
        {!hasStarted && (
          <button className={plan ? '' : 'primary'} disabled={isPlanning} onClick={() => run(() => optimize(store.id))}>
            {isPlanning ? 'Planning routes…' : plan ? 'Optimize again' : 'Optimize routes'}
          </button>
        )}
        {plan && (
          <div className="day">
            <button className="primary" disabled={!canRun} onClick={() => run(() => setClock(store.id, !store.running))}>{dayButton}</button>
            {hasStarted && isPlanning && <span className="hint">Re-planning…</span>}
            <strong>{clockTime(store.clockMinutes)}</strong>
          </div>
        )}
        {!isConnected && <p className="error" role="status">Connection lost. Trying again…</p>}
        {error && <p className="error" role="alert">{error}</p>}
        {place ? (
          <AddOrder key={`${place.lat},${place.lng}`} storeId={store.id} place={place}
            onCancel={() => setPlace(null)} onDone={() => setPlace(null)} />
        ) : (
          <p className="hint">Click the map to add an order.</p>
        )}
        {plan && (
          <>
            {hasStarted ? <Progress state={state} /> : <Comparison plan={plan} view={view} onView={setView} />}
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
