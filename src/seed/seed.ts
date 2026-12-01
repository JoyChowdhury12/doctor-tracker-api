/**
 * npm run seed   → wipes doctors & patients, recreates demo data and the admin user.
 */
import { connectDB, disconnectDB } from '../config/db';
import { Doctor } from '../models/Doctor';
import { Patient } from '../models/Patient';
import { User } from '../models/User';
import { env } from '../config/env';
import { ensureAdmin, insertDemoData } from './bootstrap';

async function run() {
  await connectDB();
  await Promise.all([Doctor.syncIndexes(), Patient.syncIndexes(), User.syncIndexes()]);

  await Promise.all([Doctor.deleteMany({}), Patient.deleteMany({})]);
  await User.deleteOne({ email: env.ADMIN_EMAIL });

  await ensureAdmin();
  await insertDemoData();

  console.log(`\n✅ Done. Log in with ${env.ADMIN_EMAIL} / ${env.ADMIN_PASSWORD}`);
  await disconnectDB();
}

run().catch(async (err) => {
  console.error(err);
  await disconnectDB();
  process.exit(1);
});
