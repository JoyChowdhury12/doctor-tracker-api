import "dotenv/config";
import mongoose from 'mongoose';
import { Doctor } from '../src/models/Doctor';
import { Patient } from '../src/models/Patient';
import { buildSearchFilter } from '../src/utils/search';
function summary(e: any) {
  const s = e.executionStats; const plan = JSON.stringify(e.queryPlanner.winningPlan);
  const idx = [...plan.matchAll(/"indexName":"([^"]+)"/g)].map(m => m[1]);
  return `${idx.join(',') || 'COLLSCAN'} | returned ${s.nReturned}, keysExamined ${s.totalKeysExamined}, docsExamined ${s.totalDocsExamined}`;
}
(async () => {
  await mongoose.connect(process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/doctor-tracker');
  const cases: [string, any][] = [
    ['patients default page', Patient.find({}).sort({ admittedAt: -1, _id: -1 }).limit(10)],
    ['patients search "rah"', Patient.find(buildSearchFilter('rah')!).sort({ admittedAt: -1, _id: -1 }).limit(10)],
    ['patients condition+date', Patient.find({ condition: { $in: ['critical'] }, admittedAt: { $gte: new Date('2026-09-01') } }).sort({ admittedAt: -1, _id: -1 }).limit(10)],
    ['patients by doctor', Patient.find({ doctor: (await Doctor.findOne())!._id }).sort({ admittedAt: -1, _id: -1 }).limit(10)],
    ['doctors by specialization', Doctor.find({ specialization: { $in: ['Cardiology'] } }).sort({ createdAt: -1, _id: -1 }).limit(10)],
    ['doctors search "square card"', Doctor.find(buildSearchFilter('square card')!).sort({ createdAt: -1, _id: -1 }).limit(10)],
  ];
  for (const [name, q] of cases) console.log(name.padEnd(30), summary(await q.explain('executionStats')));
  await mongoose.disconnect();
})();
