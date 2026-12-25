const { getCache, setCache } = require('../config/redis');
const { REDIS_CACHE_TTL } = require('../config/env');

const buildProductListCacheKey = (query = {}) => {
  const page = parseInt(query.page, 10) || 1;
  const limit = parseInt(query.limit, 10) || 10;
  const category = query.category ? String(query.category).toLowerCase() : 'all';
  const minPrice = query.minPrice !== undefined ? query.minPrice : 'none';
  const maxPrice = query.maxPrice !== undefined ? query.maxPrice : 'none';
  const sort = query.sort || '-createdAt';

  return `products:list:p${page}:l${limit}:c${category}:min${minPrice}:max${maxPrice}:s${sort}`;
};

const buildProductItemCacheKey = (id) => `products:item:${id}`;

/**
 * Express middleware that caches GET responses in Redis and sets X-Cache header.
 * Falls back gracefully to MongoDB when Redis is unavailable.
 */
const cacheResponse = (keyBuilder, ttl = REDIS_CACHE_TTL) => {
  return async (req, res, next) => {
    const cacheKey = keyBuilder(req);

    try {
      const cached = await getCache(cacheKey);
      if (cached !== null) {
        res.set('X-Cache', 'HIT');
        return res.status(200).json(cached);
      }
    } catch {
      // Gracefully continue on cache read error
    }

    res.set('X-Cache', 'MISS');

    const originalJson = res.json.bind(res);
    res.json = (body) => {
      if (res.statusCode === 200 && body && body.success !== false) {
        setCache(cacheKey, body, ttl)
          .catch(() => {
            // Ignore cache write errors so responses are never blocked
          })
          .finally(() => {
            originalJson(body);
          });
        return res;
      }
      return originalJson(body);
    };

    return next();
  };
};

module.exports = {
  cacheResponse,
  buildProductListCacheKey,
  buildProductItemCacheKey
};
