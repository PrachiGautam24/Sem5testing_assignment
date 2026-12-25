const Redis = require('ioredis');
const { REDIS_URL, REDIS_CACHE_TTL } = require('./env');

let redisClient = null;
let isRedisConnected = false;

// Initialize Redis Client
const initRedis = () => {
  // Use in-memory mock during tests only when no real REDIS_URL is provided
  if (process.env.NODE_ENV === 'test' && !process.env.REDIS_URL) {
    try {
      const RedisMock = require('ioredis-mock');
      redisClient = new RedisMock();
      isRedisConnected = true;
      console.log('[Redis] Running in-memory mock for test environment');
      return redisClient;
    } catch {
      console.warn('[Redis] ioredis-mock not found, caching will be bypassed in test');
      return null;
    }
  }

  try {
    redisClient = new Redis(REDIS_URL, {
      maxRetriesPerRequest: 1,
      connectTimeout: 5000,
      retryStrategy(times) {
        if (times > 3) {
          console.warn('[Redis] Reached maximum retry attempts. Running in cache-bypass mode.');
          return null; // Stop retrying
        }
        return Math.min(times * 100, 2000);
      },
      reconnectOnError: () => false,
      lazyConnect: true
    });

    redisClient.on('ready', () => {
      isRedisConnected = true;
      console.log(`[Redis] Connected and ready at ${REDIS_URL}`);
    });

    redisClient.on('error', (err) => {
      isRedisConnected = false;
      if (err.code !== 'ECONNREFUSED') {
        console.warn(`[Redis] Error: ${err.message}`);
      }
    });

    redisClient.on('close', () => {
      isRedisConnected = false;
    });

    redisClient.connect().catch((err) => {
      isRedisConnected = false;
      console.warn(`[Redis] Connection failed: ${err.message}. Cache bypass enabled.`);
    });

    return redisClient;
  } catch (err) {
    console.warn(`[Redis] Failed to initialize client: ${err.message}`);
    isRedisConnected = false;
    return null;
  }
};

redisClient = initRedis();

const ensureRedisReady = async () => {
  if (!redisClient) return false;
  if (isRedisConnected) return true;
  if (redisClient.status === 'ready') {
    isRedisConnected = true;
    return true;
  }
  return new Promise((resolve) => {
    const timeout = setTimeout(() => resolve(false), 3000);
    redisClient.once('ready', () => {
      clearTimeout(timeout);
      isRedisConnected = true;
      resolve(true);
    });
    redisClient.once('error', () => {
      clearTimeout(timeout);
      resolve(false);
    });
  });
};

const getCache = async (key) => {
  if (!isRedisConnected || !redisClient) return null;
  try {
    const data = await redisClient.get(key);
    return data ? JSON.parse(data) : null;
  } catch (err) {
    console.warn(`[Redis] Get error for key ${key}: ${err.message}`);
    return null;
  }
};

const setCache = async (key, value, ttl = REDIS_CACHE_TTL) => {
  if (!isRedisConnected || !redisClient) return false;
  try {
    const serialized = JSON.stringify(value);
    if (ttl && ttl > 0) {
      await redisClient.set(key, serialized, 'EX', ttl);
    } else {
      await redisClient.set(key, serialized);
    }
    return true;
  } catch (err) {
    console.warn(`[Redis] Set error for key ${key}: ${err.message}`);
    return false;
  }
};

const delCache = async (key) => {
  if (!isRedisConnected || !redisClient) return false;
  try {
    await redisClient.del(key);
    return true;
  } catch (err) {
    console.warn(`[Redis] Del error for key ${key}: ${err.message}`);
    return false;
  }
};

const delCachePattern = async (pattern) => {
  if (!isRedisConnected || !redisClient) return false;
  try {
    const keys = await redisClient.keys(pattern);
    if (keys && keys.length > 0) {
      await redisClient.del(...keys);
    }
    return true;
  } catch (err) {
    console.warn(`[Redis] DelPattern error for pattern ${pattern}: ${err.message}`);
    return false;
  }
};

const flushCache = async () => {
  if (!isRedisConnected || !redisClient) return false;
  try {
    await delCachePattern('products:*');
    return true;
  } catch (err) {
    console.warn(`[Redis] Flush error: ${err.message}`);
    return false;
  }
};

const closeRedis = async () => {
  if (redisClient) {
    try {
      await redisClient.quit();
    } catch {
      redisClient.disconnect();
    }
    isRedisConnected = false;
  }
};

module.exports = {
  redisClient,
  initRedis,
  ensureRedisReady,
  getCache,
  setCache,
  delCache,
  delCachePattern,
  flushCache,
  closeRedis,
  isConnected: () => isRedisConnected
};
