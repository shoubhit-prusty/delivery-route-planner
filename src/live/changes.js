import { config } from '../config.js';
import { redis } from '../redis.js';

export const CHANGES = `${config.queuePrefix}:store-changed`;

// Tells every API process that a store changed, so each can update the browsers
// connected to it. Losing one of these is harmless: the next one catches up.
export function announceChange(storeId) {
  redis.publish(CHANGES, storeId).catch((error) => console.error('Could not announce change:', error.message));
}
