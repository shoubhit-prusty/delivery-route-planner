import { useEffect, useState } from 'react';
import { getStore } from './api.js';
import { StartScreen } from './StartScreen.jsx';
import { StoreScreen } from './StoreScreen.jsx';

// The store id is kept in the address (#id), so a refresh or shared link works.
export function App() {
  const [state, setState] = useState(null);
  const [isLoading, setIsLoading] = useState(location.hash.length > 1);

  useEffect(() => {
    if (!isLoading) return;
    getStore(location.hash.slice(1))
      .then(setState, () => history.replaceState(null, '', location.pathname))
      .finally(() => setIsLoading(false));
  }, []);

  function open(newState) {
    history.replaceState(null, '', `#${newState.store.id}`);
    setState(newState);
  }
  function leave() {
    history.replaceState(null, '', location.pathname);
    setState(null);
  }

  if (isLoading) return <main className="start"><p>Loading…</p></main>;
  if (!state) return <StartScreen onCreated={open} />;
  return <StoreScreen key={state.store.id} initialState={state} onLeave={leave} />;
}
