import { env } from '../config/env';
import { Doctor } from '../models/Doctor';
import { Patient } from '../models/Patient';
import { User } from '../models/User';
import { generateDemoData } from './data';

/** Creates the admin account from env vars if it doesn't exist yet. */
export async function ensureAdmin() {
  const existing = await User.exists({ email: env.ADMIN_EMAIL });
  if (existing) return false;
  await User.create({ name: env.ADMIN_NAME, email: env.ADMIN_EMAIL, password: env.ADMIN_PASSWORD });
  console.log(`👤 Admin user created: ${env.ADMIN_EMAIL}`);
  return true;
}

export async function insertDemoData() {
  const { doctors, patients } = generateDemoData();
  // insertMany with timestamps:false keeps the historical createdAt values
  await Doctor.insertMany(doctors, { timestamps: false } as never);
  await Patient.insertMany(patients, { timestamps: false } as never);
  console.log(`🌱 Seeded ${doctors.length} doctors and ${patients.length} patients`);
}

/** Runs on boot: always ensures the admin; seeds demo data only when AUTO_SEED=true and the DB is empty. */
export async function ensureSeedData() {
  await ensureAdmin();
  if (!env.AUTO_SEED) return;
  const hasDoctors = await Doctor.exists({});
  if (!hasDoctors) await insertDemoData();
}
