import mongoose from "mongoose";

const cache = global._mongoose || (global._mongoose = { conn: null, promise: null });

export async function connectDB() {
  if (cache.conn) return cache.conn;
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is not set in .env.local");
  if (!process.env.JWT_SECRET) throw new Error("JWT_SECRET is not set in .env.local");
  try {
    cache.promise ||= mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 8000 });
    cache.conn = await cache.promise;
    return cache.conn;
  } catch (e) {
    cache.promise = null;
    throw e;
  }
}
