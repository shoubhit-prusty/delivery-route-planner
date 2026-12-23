import L from 'leaflet';
import { useEffect, useRef } from 'react';
import { riderColor } from './format.js';
import { riderPosition } from './live.js';

const point = ({ lat, lng }) => [lat, lng];
const dot = (text, className, color, size) =>
  L.divIcon({
    html: `<span${color ? ` style="background:${color}"` : ''}>${text}</span>`,
    className: `marker ${className}`,
    iconSize: [size, size],
  });

const riderIcon = (color) =>
  L.divIcon({ html: `<span style="border-color:${color}">🛵</span>`, className: 'marker rider-now', iconSize: [36, 36] });

// textContent, so a customer's name can never be run as HTML.
function label(text) {
  const element = document.createElement('span');
  element.textContent = text;
  return element;
}

// Leaflet draws on its own, outside React. The first effect creates the map, the
// second redraws routes and orders, and the third moves the riders.
export function MapView({ state, routes, unassigned, onMapClick }) {
  const element = useRef(null);
  const map = useRef(null);
  const layers = useRef(null);
  const riderMarkers = useRef(new Map());
  const handleClick = useRef(onMapClick);
  handleClick.current = onMapClick;

  useEffect(() => {
    map.current = L.map(element.current).setView(point(state.store), 13);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map.current);
    layers.current = L.layerGroup().addTo(map.current);
    map.current.on('click', ({ latlng }) => handleClick.current(latlng.wrap()));
    if (state.orders.length > 0) {
      map.current.fitBounds(L.latLngBounds([state.store, ...state.orders].map(point)), { padding: [30, 30] });
    }
    return () => {
      map.current.remove();
      riderMarkers.current.clear();
    };
  }, [state.store.id]);

  // The clock changes every second but the routes rarely do. This text is equal
  // when nothing on the map changed, which avoids redrawing it all.
  const drawing = JSON.stringify([routes, unassigned, state.orders.map((order) => [order.id, order.status])]);

  useEffect(() => {
    const group = layers.current;
    group.clearLayers();
    const orders = new Map(state.orders.map((order) => [order.id, order]));
    const riders = new Map(state.riders.map((rider) => [rider.id, rider]));
    const problems = new Set(unassigned);
    const stops = new Map(); // order id -> { color, position }

    for (const { riderId, orderIds, isWaiting } of routes) {
      const color = riderColor(riders.get(riderId));
      const path = [state.store, ...orderIds.map((id) => orders.get(id)), state.store].map(point);
      L.polyline(path, { color, weight: 4, opacity: isWaiting ? 0.45 : 0.75, dashArray: isWaiting ? '4 9' : null, interactive: false }).addTo(group);
      orderIds.forEach((id, i) => stops.set(id, { color, position: i + 1 }));
    }

    for (const order of state.orders) {
      const stop = stops.get(order.id);
      let icon = dot('', 'waiting', '', 14);
      if (order.status === 'delivered') icon = dot('✓', 'delivered', '', 20);
      else if (stop) icon = dot(stop.position, 'stop', stop.color, 24);
      else if (problems.has(order.id)) icon = dot('!', 'problem', '', 24);
      L.marker(point(order), { icon, keyboard: false })
        .bindTooltip(label(`Order ${order.number}: ${order.customerName}`))
        .addTo(group);
    }
    L.marker(point(state.store), { icon: dot('🏪', 'store', '', 36), zIndexOffset: 500, keyboard: false })
      .bindTooltip('Store')
      .addTo(group);
  }, [state.store.id, drawing]);

  // Rider markers are kept and moved, so CSS can slide them smoothly.
  useEffect(() => {
    const markers = riderMarkers.current;
    const out = new Set(state.trips.map((trip) => trip.riderId));
    for (const [riderId, marker] of markers) {
      if (!out.has(riderId)) {
        marker.remove();
        markers.delete(riderId);
      }
    }
    for (const trip of state.trips) {
      const position = point(riderPosition(state, trip));
      if (markers.has(trip.riderId)) {
        markers.get(trip.riderId).setLatLng(position);
        continue;
      }
      const rider = state.riders.find((r) => r.id === trip.riderId);
      const marker = L.marker(position, { icon: riderIcon(riderColor(rider)), zIndexOffset: 1000, keyboard: false })
        .bindTooltip(label(rider.name))
        .addTo(map.current);
      markers.set(trip.riderId, marker);
    }
  }, [state]);

  return <div ref={element} className="map" />;
}
