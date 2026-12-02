import { Request, Response, NextFunction } from 'express';

export function securityHeadersMiddleware(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=()');
  next();
}

export interface RateLimiterOptions {
  windowMs: number;
  maxRequests: number;
  skipInTest?: boolean;
}

export function createRateLimiter(options: RateLimiterOptions) {
  const { windowMs, maxRequests, skipInTest = true } = options;
  const hits = new Map<string, { count: number; resetAt: number }>();

  return function rateLimiter(req: Request, res: Response, next: NextFunction): void {
    if (skipInTest && process.env.NODE_ENV === 'test') {
      next();
      return;
    }

    const now = Date.now();
    const clientIp = req.ip || req.socket?.remoteAddress || 'unknown';
    const existing = hits.get(clientIp);

    if (!existing || existing.resetAt <= now) {
      if (hits.size > 5000) {
        for (const [key, entry] of hits.entries()) {
          if (entry.resetAt <= now) hits.delete(key);
        }
      }
      hits.set(clientIp, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }

    if (existing.count >= maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        success: false,
        error: 'Too many requests. Please try again later.',
      });
      return;
    }

    existing.count += 1;
    next();
  };
}
