// Lightweight in-memory fixed-window rate limiter middleware.
// Expired entries are swept periodically so the map cannot grow without bound.
const createRateLimiter = ({
  windowMs = 15 * 60 * 1000,
  max = 30,
  message = 'Too many requests, please try again later.',
  keyGenerator = (req) => req.ip || req.socket?.remoteAddress || 'unknown',
} = {}) => {
  const hits = new Map();

  const sweep = () => {
    const now = Date.now();
    for (const [key, record] of hits) {
      if (now > record.resetAt) hits.delete(key);
    }
  };
  const sweepTimer = setInterval(sweep, Math.min(windowMs, 60 * 1000));
  sweepTimer.unref?.();

  const limiter = (req, res, next) => {
    const key = keyGenerator(req);
    const now = Date.now();
    const record = hits.get(key);

    if (!record || now > record.resetAt) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      res.setHeader('RateLimit-Remaining', String(max - 1));
      return next();
    }

    if (record.count >= max) {
      const retryAfterSeconds = Math.ceil((record.resetAt - now) / 1000);
      res.setHeader('Retry-After', String(retryAfterSeconds));
      return res.status(429).json({ success: false, message });
    }

    record.count += 1;
    res.setHeader('RateLimit-Remaining', String(Math.max(0, max - record.count)));
    return next();
  };

  limiter.size = () => hits.size;
  limiter.sweep = sweep;
  limiter.stop = () => clearInterval(sweepTimer);
  return limiter;
};

export default createRateLimiter;
