const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const { ensureRedisReady, flushCache, closeRedis } = require('../src/config/redis');

let mongoServer;

exports.mochaHooks = {
  async beforeAll() {
    this.timeout(60000);

    // Use real MongoDB URI in CI when provided; otherwise spin up MongoMemoryServer locally
    if (process.env.MONGODB_URI) {
      await mongoose.connect(process.env.MONGODB_URI, {
        autoIndex: true
      });
    } else {
      mongoServer = await MongoMemoryServer.create();
      const mongoUri = mongoServer.getUri();
      await mongoose.connect(mongoUri, {
        autoIndex: true
      });
    }

    await ensureRedisReady();
  },

  async beforeEach() {
    if (mongoose.connection.readyState === 1) {
      const collections = mongoose.connection.collections;
      for (const key in collections) {
        await collections[key].deleteMany({});
      }
    }
    await flushCache();
  },

  async afterAll() {
    await flushCache();
    if (mongoose.connection.readyState === 1) {
      await mongoose.disconnect();
    }
    if (mongoServer) {
      await mongoServer.stop();
    }
    await closeRedis();
  }
};
