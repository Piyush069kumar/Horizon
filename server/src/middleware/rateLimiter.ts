import { Request, Response, NextFunction } from 'express';
import { AppError } from '../utils/errors';
import { redis } from '../config/redis';

export interface RateLimiterOptions {
  windowMs: number;
  max: number;
  message?: string;
  skipInTest?: boolean;
  prefix?: string;
}

// Atomic Lua script executed 100% inside Redis (Zero Node.js RAM footprint)
const RATE_LIMIT_LUA = `
local current = redis.call('INCR', KEYS[1])
if current == 1 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
end
local ttl = redis.call('PTTL', KEYS[1])
if ttl == -1 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
  ttl = tonumber(ARGV[1])
end
return {current, ttl}
`;

export function createRateLimiter(options: RateLimiterOptions) {
  const {
    windowMs,
    max,
    message = 'Too many requests. Please try again later.',
    skipInTest = true,
    prefix = 'global',
  } = options;

  return async (req: Request, res: Response, next: NextFunction) => {
    // Skip in test environment if configured
    if (skipInTest && process.env.NODE_ENV === 'test') {
      return next();
    }

    // If Redis is not initialized, pass through without consuming any Node RAM
    if (!redis) {
      return next();
    }

    const ip =
      (req.headers['x-forwarded-for'] as string)?.split(',')[0].trim() ||
      req.ip ||
      req.socket.remoteAddress ||
      'unknown-client';

    try {
      const key = `ratelimit:${prefix}:${ip}`;
      const [count, ttlMs] = (await redis.eval(
        RATE_LIMIT_LUA,
        1,
        key,
        windowMs
      )) as [number, number];

      const remaining = Math.max(0, max - count);
      const resetTime = Math.ceil((Date.now() + Math.max(0, ttlMs)) / 1000);

      res.setHeader('RateLimit-Limit', max);
      res.setHeader('RateLimit-Remaining', remaining);
      res.setHeader('RateLimit-Reset', resetTime);

      if (count > max) {
        res.setHeader('Retry-After', Math.ceil(Math.max(0, ttlMs) / 1000));
        return next(AppError.tooManyRequests(message));
      }

      return next();
    } catch (error) {
      // Fail-open: If Redis is temporarily unreachable, allow request without storing anything in Node RAM
      console.warn('⚠️ Redis rate limiter error (bypassing):', error instanceof Error ? error.message : error);
      return next();
    }
  };
}

// Strict rate limiter for Authentication endpoints (max 10 attempts per 15 minutes per IP)
export const authRateLimiter = createRateLimiter({
  prefix: 'auth',
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10,                   // 10 attempts
  message: 'Too many authentication attempts from this IP. Please try again in 15 minutes.',
});

// General API Rate Limiter (max 1000 requests per 15 minutes per IP)
export const generalApiLimiter = createRateLimiter({
  prefix: 'api',
  windowMs: 15 * 60 * 1000,
  max: 1000,
  message: 'API rate limit exceeded. Please throttle your requests.',
});
