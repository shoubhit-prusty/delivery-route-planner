import { useState } from 'react';
import { addOrder } from './api.js';

export function AddOrder({ storeId, place, onDone, onCancel }) {
  const [form, setForm] = useState({ customerName: 'New customer', size: 1, deliverWithinMinutes: 90 });
  const [error, setError] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const change = (name, read = 'value') => (event) => setForm({ ...form, [name]: event.target[read] });

  async function submit(event) {
    event.preventDefault();
    setIsBusy(true);
    try {
      await addOrder(storeId, { ...form, lat: place.lat, lng: place.lng });
      onDone();
    } catch (problem) {
      setError(problem.message);
      setIsBusy(false);
    }
  }

  return (
    <form className="card add-order" onSubmit={submit}>
      <h2>New order here</h2>
      <label>Customer<input required maxLength="100" value={form.customerName} onChange={change('customerName')} autoFocus /></label>
      <div className="row">
        <label>Bag space<input type="number" min="1" max="100" required value={form.size} onChange={change('size', 'valueAsNumber')} /></label>
        <label>Deliver within (min)<input type="number" min="5" max="600" required value={form.deliverWithinMinutes} onChange={change('deliverWithinMinutes', 'valueAsNumber')} /></label>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="row">
        <button className="primary" disabled={isBusy}>Add order</button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
