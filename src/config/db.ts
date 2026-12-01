import mongoose from 'mongoose';
import { env } from './env';

export async function connectDB(uri = env.MONGODB_URI): Promise<typeof mongoose> {
  mongoose.set('strictQuery', true);
  // Build indexes automatically outside production; in production they are
  // synced once at boot via syncIndexes() so a deploy never misses one.
  mongoose.set('autoIndex', !env.isProd);

  const conn = await mongoose.connect(uri, {
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 10_000,
  });

  if (env.isProd) {
    await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
  }

  console.log(`✅ MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
  return conn;
}

export async function disconnectDB(): Promise<void> {
  await mongoose.disconnect();
}
