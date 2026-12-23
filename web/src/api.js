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
export const setClock = (id, running) =>
  request(`/stores/${id}/clock`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ running }) });

// Calls onState with the newest state after every change. Reconnects by itself.
// Returns a function that stops watching.
export function watchStore(id, onState, onConnection) {
  let socket;
  let timer;
  let stopped = false;
  function connect() {
    socket = new WebSocket(`${location.origin.replace(/^http/, 'ws')}/api/stores/${id}/live`);
    socket.onmessage = (event) => {
      onConnection(true);
      onState(JSON.parse(event.data));
    };
    socket.onclose = () => {
      if (stopped) return;
      onConnection(false);
      timer = setTimeout(connect, 2000);
    };
  }
  connect();
  return () => {
    stopped = true;
    clearTimeout(timer);
    socket.close();
  };
}
