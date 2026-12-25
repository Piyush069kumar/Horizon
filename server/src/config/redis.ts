import Redis from 'ioredis';
import { env } from './env';

let redisClient: Redis | null = null;
let isReady = false;

if (env.REDIS_URL) {
  try {
    redisClient = new Redis(env.REDIS_URL, {
      connectTimeout: 5000,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      lazyConnect: false,
      retryStrategy(times) {
        if (times > 3) {
          // Stop retrying aggressively so the application can run on in-memory fallback
          return null;
        }
        return Math.min(times * 300, 1500);
      },
    });

    redisClient.on('connect', () => {
      console.log('⚡ Redis connecting to distributed cluster...');
    });

    redisClient.on('ready', () => {
      isReady = true;
      console.log('⚡ Redis connected successfully! Distributed rate limiting & caching active.');
    });

    redisClient.on('error', (err) => {
      isReady = false;
      // Log concise warning without flooding console
      console.warn('⚠️  Redis connection alert (fallback to in-memory store):', err.message);
    });

    redisClient.on('close', () => {
      isReady = false;
    });
  } catch (err) {
    console.warn('⚠️  Redis initialization skipped (running with in-memory fallback):', err instanceof Error ? err.message : err);
    redisClient = null;
    isReady = false;
  }
} else {
  console.log('ℹ️  No REDIS_URL provided; using in-memory rate limiting & caching.');
}

/**
 * Returns true if Redis is initialized, connected, and ready to accept commands.
 */
export const isRedisReady = (): boolean => isReady && redisClient !== null && redisClient.status === 'ready';

/**
 * Returns the active Redis client if ready, or null if running on in-memory fallback.
 */
export const getRedisClient = (): Redis | null => (isRedisReady() ? redisClient : null);

/**
 * Gracefully close Redis connection on server shutdown.
 */
export const closeRedis = async (): Promise<void> => {
  if (redisClient) {
    try {
      await redisClient.quit();
      console.log('⚡ Redis client disconnected cleanly.');
    } catch {
      redisClient.disconnect();
    } finally {
      isReady = false;
    }
  }
};

export { redisClient as redis };
