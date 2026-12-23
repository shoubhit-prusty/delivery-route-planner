async function request(path, options) {
  const response = await fetch(`/api${path}`, options);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error ?? 'The server did not answer. Try again.');
  return body;
}

const post = (path, body = {}) =>
  request(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

export const getStore = (id) => request(`/stores/${id}`);
export const createDemo = (options) => post('/demo', options);
export const optimize = (id) => post(`/stores/${id}/plans`);
export const addOrder = (id, order) => post(`/stores/${id}/orders`, order);
