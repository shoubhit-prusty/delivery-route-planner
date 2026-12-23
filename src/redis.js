import { Redis } from 'ioredis';
import { config } from './config.js';

// For caching and messages. BullMQ makes its own connections.
export const redis = new Redis(config.redisUrl, { maxRetriesPerRequest: 2 });
redis.on('error', (error) => console.error('Redis:', error.message));
