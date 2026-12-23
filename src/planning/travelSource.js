import { buildTravelTable } from '../data/travelTime.js';
import { config } from '../config.js';
import { redis } from '../redis.js';

const CACHE_SECONDS = 24 * 60 * 60;

// Returns { travel, source } for a list of places. If the road service is down,
// planning continues with estimated times.
export async function getTravelTable(places) {
  const estimate = buildTravelTable(places);
  if (config.travelProvider === 'estimate') return { travel: estimate, source: 'estimate' };

  try {
    const roads = (await readCache(places)) ?? (await fetchFromOsrm(places));
    // OSRM gives null when there is no road between two places.
    const travel = roads.map((row, i) => row.map((minutes, j) => minutes ?? estimate[i][j]));
    return { travel, source: 'osrm' };
  } catch (error) {
    console.error('Road times unavailable, using estimates:', error.message);
    return { travel: estimate, source: 'estimate' };
  }
}

const name = (place) => `${place.lng.toFixed(5)},${place.lat.toFixed(5)}`;
const cacheKeys = (places) => places.flatMap((from) => places.map((to) => `road:${name(from)}:${name(to)}`));

// Each pair is cached on its own, so any mix of known places is a hit.
async function readCache(places) {
  const values = await redis.mget(cacheKeys(places));
  if (values.includes(null)) return null;
  return places.map((_, i) => values.slice(i * places.length, (i + 1) * places.length).map(JSON.parse));
}

// One request for the whole table, instead of one per pair.
async function fetchFromOsrm(places) {
  const url = `${config.osrmUrl}/table/v1/driving/${places.map(name).join(';')}?annotations=duration`;
  const response = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error(`OSRM answered ${response.status}`);
  const { durations } = await response.json();
  const minutes = durations.map((row) => row.map((seconds) => (seconds === null ? null : seconds / 60)));

  const values = minutes.flat();
  const save = redis.pipeline();
  cacheKeys(places).forEach((key, i) => save.set(key, JSON.stringify(values[i]), 'EX', CACHE_SECONDS));
  await save.exec();
  return minutes;
}
