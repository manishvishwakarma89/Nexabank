const express = require('express');
const mongoose = require('mongoose');
const { createClient } = require('redis');

const PORT = process.env.PORT || 5000;
const MONGO_URL = process.env.MONGO_URL || 'mongodb://localhost:27017/appdb';
const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';
const CACHE_TTL = parseInt(process.env.CACHE_TTL || '60', 10);

const app = express();
app.use(express.json());

// ---------- Redis ----------
const redis = createClient({ url: REDIS_URL });
redis.on('error', (err) => console.error('Redis error:', err.message));

// Cache failures never break the request. We fall back to MongoDB.
async function cacheGet(key) {
  try {
    const value = await redis.get(key);
    return value ? JSON.parse(value) : null;
  } catch {
    return null;
  }
}

async function cacheSet(key, value) {
  try {
    await redis.set(key, JSON.stringify(value), { EX: CACHE_TTL });
  } catch {
    /* ignore: caching is best-effort */
  }
}

async function cacheDel(...keys) {
  try {
    if (keys.length) await redis.del(keys);
  } catch {
    /* ignore */
  }
}

// ---------- MongoDB model ----------
const itemSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    price: { type: Number, required: true, min: 0 },
  },
  { timestamps: true }
);
const Item = mongoose.model('Item', itemSchema);

// ---------- Routes ----------
app.get('/health', (req, res) => {
  const mongoOk = mongoose.connection.readyState === 1;
  const redisOk = redis.isReady;
  res.status(mongoOk ? 200 : 503).json({ mongo: mongoOk, redis: redisOk });
});

// List all items (cache-aside)
app.get('/items', async (req, res, next) => {
  try {
    const key = 'items:all';
    const cached = await cacheGet(key);
    if (cached) return res.set('X-Cache', 'HIT').json(cached);

    const items = await Item.find().lean();
    await cacheSet(key, items);
    res.set('X-Cache', 'MISS').json(items);
  } catch (err) {
    next(err);
  }
});

// Get one item (cache-aside)
app.get('/items/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid id' });
    }
    const key = `items:${req.params.id}`;
    const cached = await cacheGet(key);
    if (cached) return res.set('X-Cache', 'HIT').json(cached);

    const item = await Item.findById(req.params.id).lean();
    if (!item) return res.status(404).json({ error: 'Not found' });

    await cacheSet(key, item);
    res.set('X-Cache', 'MISS').json(item);
  } catch (err) {
    next(err);
  }
});

// Create (invalidate list cache)
app.post('/items', async (req, res, next) => {
  try {
    const item = await Item.create(req.body);
    await cacheDel('items:all');
    res.status(201).json(item);
  } catch (err) {
    next(err);
  }
});

// Update (invalidate item and list caches)
app.put('/items/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid id' });
    }
    const item = await Item.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    }).lean();
    if (!item) return res.status(404).json({ error: 'Not found' });

    await cacheDel(`items:${req.params.id}`, 'items:all');
    res.json(item);
  } catch (err) {
    next(err);
  }
});

// Delete (invalidate item and list caches)
app.delete('/items/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid id' });
    }
    const item = await Item.findByIdAndDelete(req.params.id).lean();
    if (!item) return res.status(404).json({ error: 'Not found' });

    await cacheDel(`items:${req.params.id}`, 'items:all');
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

// ---------- Error handler ----------
app.use((err, req, res, next) => {
  if (err.name === 'ValidationError' || err.name === 'CastError') {
    return res.status(400).json({ error: err.message });
  }
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

// ---------- Startup and shutdown ----------
let server;

async function start() {
  await mongoose.connect(MONGO_URL);
  console.log('MongoDB connected');

  try {
    await redis.connect();
    console.log('Redis connected');
  } catch (err) {
    // The API still runs without cache. Node-redis retries in the background.
    console.error('Redis unavailable at startup:', err.message);
  }

  server = app.listen(PORT, () => console.log(`API listening on :${PORT}`));
}

async function shutdown() {
  console.log('Shutting down...');
  server?.close();
  await Promise.allSettled([mongoose.disconnect(), redis.quit()]);
  process.exit(0);
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

start().catch((err) => {
  console.error('Failed to start:', err);
  process.exit(1);
});
