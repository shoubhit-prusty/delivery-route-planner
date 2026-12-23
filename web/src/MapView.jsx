import L from 'leaflet';
import { useEffect, useRef } from 'react';
import { riderColor } from './format.js';

const point = ({ lat, lng }) => [lat, lng];
const dot = (text, className, color, size) =>
  L.divIcon({
    html: `<span${color ? ` style="background:${color}"` : ''}>${text}</span>`,
    className: `marker ${className}`,
    iconSize: [size, size],
  });

// Leaflet draws on its own, outside React. One effect creates the map; the
// other clears and redraws the layers whenever the data changes.
export function MapView({ state, routes, unassigned, onMapClick }) {
  const element = useRef(null);
  const map = useRef(null);
  const layers = useRef(null);
  const handleClick = useRef(onMapClick);
  handleClick.current = onMapClick;

  useEffect(() => {
    const { lat, lng } = state.store;
    map.current = L.map(element.current).setView([lat, lng], 13);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map.current);
    layers.current = L.layerGroup().addTo(map.current);
    map.current.on('click', ({ latlng }) => handleClick.current(latlng));
    if (state.orders.length > 0) {
      map.current.fitBounds(L.latLngBounds([point(state.store), ...state.orders.map(point)]), { padding: [30, 30] });
    }
    return () => map.current.remove();
  }, [state.store.id]);

  useEffect(() => {
    const group = layers.current;
    group.clearLayers();
    const orders = new Map(state.orders.map((order) => [order.id, order]));
    const riders = new Map(state.riders.map((rider) => [rider.id, rider]));
    const problems = new Set(unassigned);
    const stops = new Map(); // order id -> { color, position }

    for (const { riderId, orderIds } of routes) {
      const color = riderColor(riders.get(riderId));
      const path = [state.store, ...orderIds.map((id) => orders.get(id)), state.store].map(point);
      if (orderIds.length > 0) L.polyline(path, { color, weight: 4, opacity: 0.75, interactive: false }).addTo(group);
      orderIds.forEach((id, i) => stops.set(id, { color, position: i + 1 }));
    }

    for (const order of state.orders) {
      const stop = stops.get(order.id);
      const isProblem = problems.has(order.id);
      const icon = stop ? dot(stop.position, 'stop', stop.color, 24) : dot(isProblem ? '!' : '', isProblem ? 'problem' : 'waiting', '', isProblem ? 24 : 14);
      const label = document.createElement('span');
      label.textContent = `Order ${order.number}: ${order.customerName}`; // textContent, so names can't inject HTML
      L.marker(point(order), { icon, keyboard: false }).bindTooltip(label).addTo(group);
    }
    L.marker(point(state.store), { icon: dot('🏪', 'store', '', 36), zIndexOffset: 1000, keyboard: false })
      .bindTooltip('Store').addTo(group);
  }, [state, routes, unassigned]);

  return <div ref={element} className="map" />;
}
