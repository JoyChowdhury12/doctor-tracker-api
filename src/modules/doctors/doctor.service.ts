import { Types } from 'mongoose';
import { Doctor } from '../../models/Doctor';
import { Patient } from '../../models/Patient';
import { ApiError } from '../../utils/ApiError';
import { dashboardCache } from '../../utils/cache';
import { dateRange, pageMeta, sortSpec } from '../../utils/pagination';
import { buildSearchFilter } from '../../utils/search';
import type { CreateDoctorInput, ListDoctorsQuery, UpdateDoctorInput } from './doctor.schema';

/**
 * Count patients for just the doctors on the current page.
 * One $group over the { doctor, admittedAt } index — cheap no matter how many
 * patients exist, and never out of sync (unlike a denormalised counter).
 */
async function patientCounts(doctorIds: Types.ObjectId[]) {
  if (!doctorIds.length) return new Map<string, number>();
  const rows = await Patient.aggregate<{ _id: Types.ObjectId; count: number }>([
    { $match: { doctor: { $in: doctorIds } } },
    { $group: { _id: '$doctor', count: { $sum: 1 } } },
  ]);
  return new Map(rows.map((r) => [String(r._id), r.count]));
}

export async function listDoctors(q: ListDoctorsQuery) {
  const filter: Record<string, unknown> = { ...buildSearchFilter(q.search) };
  if (q.specialization?.length) filter.specialization = { $in: q.specialization };
  if (q.hospital) filter.hospital = q.hospital;
  const created = dateRange(q.from, q.to);
  if (created) filter.createdAt = created;

  const skip = (q.page - 1) * q.limit;

  // Page + total run in parallel; lean() skips Mongoose hydration for speed
  const [items, total] = await Promise.all([
    Doctor.find(filter).sort(sortSpec(q.sort, 'createdAt')).skip(skip).limit(q.limit).lean(),
    Doctor.countDocuments(filter),
  ]);

  const counts = await patientCounts(items.map((d) => d._id));
  const data = items.map(({ searchTokens: _t, __v: _v, ...d }) => ({
    ...d,
    patientCount: counts.get(String(d._id)) ?? 0,
  }));

  return { data, meta: pageMeta(q.page, q.limit, total) };
}

export async function getDoctor(id: string) {
  const doctor = await Doctor.findById(id).lean();
  if (!doctor) throw ApiError.notFound('Doctor');

  const byCondition = await Patient.aggregate<{ _id: string; count: number }>([
    { $match: { doctor: new Types.ObjectId(id) } },
    { $group: { _id: '$condition', count: { $sum: 1 } } },
  ]);

  const { searchTokens: _t, __v: _v, ...rest } = doctor;
  return {
    ...rest,
    patientCount: byCondition.reduce((s, r) => s + r.count, 0),
    conditionBreakdown: Object.fromEntries(byCondition.map((r) => [r._id, r.count])),
  };
}

export async function createDoctor(input: CreateDoctorInput) {
  const doctor = await Doctor.create(input);
  dashboardCache.clear();
  return doctor.toJSON();
}

export async function updateDoctor(id: string, input: UpdateDoctorInput) {
  const doctor = await Doctor.findById(id);
  if (!doctor) throw ApiError.notFound('Doctor');
  doctor.set(input);
  await doctor.save(); // save() (not findOneAndUpdate) so search tokens are rebuilt
  dashboardCache.clear();
  return doctor.toJSON();
}

/** Deleting a doctor also deletes their patients (the UI confirms this first). */
export async function deleteDoctor(id: string) {
  const doctor = await Doctor.findByIdAndDelete(id);
  if (!doctor) throw ApiError.notFound('Doctor');
  const { deletedCount } = await Patient.deleteMany({ doctor: doctor._id });
  dashboardCache.clear();
  return { id, deletedPatients: deletedCount };
}

/** Lightweight list for dropdowns / comboboxes (id, name, specialization only). */
export async function doctorOptions(search: string | undefined, limit: number) {
  return Doctor.find({ ...buildSearchFilter(search) }, { name: 1, specialization: 1, hospital: 1 })
    .sort({ name: 1, _id: 1 })
    .limit(limit)
    .lean();
}

/** Values that populate the filter dropdowns. distinct() is answered from indexes. */
export async function doctorFacets() {
  const [hospitals, specializations] = await Promise.all([
    Doctor.distinct('hospital'),
    Doctor.distinct('specialization'),
  ]);
  return { hospitals: hospitals.sort(), specializations: specializations.sort() };
}

export async function assertDoctorExists(id: string | Types.ObjectId) {
  const exists = await Doctor.exists({ _id: id });
  if (!exists) throw ApiError.notFound('Doctor');
}
