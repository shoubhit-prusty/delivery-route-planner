import { useState } from 'react';
import { createDemo } from './api.js';

export function StartScreen({ onCreated }) {
  const [orderCount, setOrderCount] = useState(30);
  const [riderCount, setRiderCount] = useState(5);
  const [error, setError] = useState('');
  const [isBusy, setIsBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setIsBusy(true);
    setError('');
    try {
      onCreated(await createDemo({ orderCount, riderCount, seed: Math.floor(Math.random() * 100_000) }));
    } catch (problem) {
      setError(problem.message);
      setIsBusy(false);
    }
  }

  return (
    <main className="start">
      <h1>Delivery Route Planner</h1>
      <p>Decides which rider delivers each order, and in what sequence, so everything arrives on time with the least travel.</p>
      <form onSubmit={submit}>
        <label>
          Orders
          <input type="number" min="1" max="60" required value={orderCount} onChange={(e) => setOrderCount(e.target.valueAsNumber)} />
        </label>
        <label>
          Riders
          <input type="number" min="1" max="8" required value={riderCount} onChange={(e) => setRiderCount(e.target.valueAsNumber)} />
        </label>
        <button className="primary" disabled={isBusy}>{isBusy ? 'Creating…' : 'Create a sample store'}</button>
      </form>
      {error && <p className="error" role="alert">{error}</p>}
    </main>
  );
}
