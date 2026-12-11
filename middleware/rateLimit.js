const buckets = new Map();

const prune = (now) => {
    if (buckets.size < 5000) return;
    for (const [key, entry] of buckets) {
        if (entry.resetAt <= now) buckets.delete(key);
    }
};

const hit = (key, limit, windowMs) => {
    const now = Date.now();
    prune(now);
    const entry = buckets.get(key);
    if (!entry || entry.resetAt <= now) {
        buckets.set(key, { count: 1, resetAt: now + windowMs });
        return { allowed: true, remaining: limit - 1, retryAfterMs: 0 };
    }
    entry.count += 1;
    return { 
        allowed: entry.count <= limit,
        remaining: Math.max(0, limit - entry.count),
        retryAfterMs: Math.max(0, entry.resetAt - now)
    };
};

const rateLimit = ({ name, limit, windowMs, keyFn }) => (req, res, next) => {
    const identity = keyFn ? keyFn(req) : req.ip;
    const result = hit(`${name}:${identity}`, limit, windowMs);
    if (!result.allowed) {
        res.set('Retry-After', Math.ceil(result.retryAfterMs / 1000));
        return res.status(429).json({
            success: false,
            code: 'RATE_LIMITED',
            message: 'Too many requests. Please try again shortly.'
        });
    }
    next();
};

const resetRateLimits = () => buckets.clear();

module.exports = { rateLimit, hit, resetRateLimits };
