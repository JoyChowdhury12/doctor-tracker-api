import { Patient } from '../../models/Patient';
import { ApiError } from '../../utils/ApiError';
import { dashboardCache } from '../../utils/cache';
import { dateRange, pageMeta, sortSpec } from '../../utils/pagination';
import { buildSearchFilter } from '../../utils/search';
import { assertDoctorExists } from '../doctors/doctor.service';
import type { CreatePatientInput, ListPatientsQuery, UpdatePatientInput } from './patient.schema';

const DOCTOR_FIELDS = 'name specialization hospital';

export async function listPatients(q: ListPatientsQuery) {
  const filter: Record<string, unknown> = { ...buildSearchFilter(q.search) };
  if (q.doctor) filter.doctor = q.doctor;
  if (q.condition?.length) filter.condition = { $in: q.condition };
  if (q.gender?.length) filter.gender = { $in: q.gender };
  if (q.bloodGroup) filter.bloodGroup = q.bloodGroup;
  if (q.ageMin !== undefined || q.ageMax !== undefined) {
    filter.age = {
      ...(q.ageMin !== undefined ? { $gte: q.ageMin } : {}),
      ...(q.ageMax !== undefined ? { $lte: q.ageMax } : {}),
    };
  }
  const admitted = dateRange(q.from, q.to);
  if (admitted) filter.admittedAt = admitted;

  const skip = (q.page - 1) * q.limit;

  const [items, total] = await Promise.all([
    Patient.find(filter)
      .select('-searchTokens -__v')
      .sort(sortSpec(q.sort, 'admittedAt'))
      .skip(skip)
      .limit(q.limit)
      // populate = one extra query with $in for the page's doctors, not N queries
      .populate('doctor', DOCTOR_FIELDS)
      .lean(),
    Patient.countDocuments(filter),
  ]);

  return { data: items, meta: pageMeta(q.page, q.limit, total) };
}

export async function getPatient(id: string) {
  const patient = await Patient.findById(id).populate('doctor', DOCTOR_FIELDS);
  if (!patient) throw ApiError.notFound('Patient');
  return patient.toJSON();
}

export async function createPatient(input: CreatePatientInput) {
  await assertDoctorExists(input.doctor);
  const patient = await Patient.create(input);
  await patient.populate('doctor', DOCTOR_FIELDS);
  dashboardCache.clear();
  return patient.toJSON();
}

export async function updatePatient(id: string, input: UpdatePatientInput) {
  const patient = await Patient.findById(id);
  if (!patient) throw ApiError.notFound('Patient');
  if (input.doctor && String(input.doctor) !== String(patient.doctor)) {
    await assertDoctorExists(input.doctor);
  }
  // Optional fields sent as "" were turned into undefined → unset them
  for (const key of ['email', 'bloodGroup', 'diagnosis', 'notes'] as const) {
    if (key in input && input[key] === undefined) patient.set(key, undefined);
  }
  patient.set(input);
  await patient.save(); // rebuilds search tokens
  await patient.populate('doctor', DOCTOR_FIELDS);
  dashboardCache.clear();
  return patient.toJSON();
}

/** When doctorId is given, the patient must belong to that doctor. */
export async function deletePatient(id: string, doctorId?: string) {
  const filter: Record<string, unknown> = { _id: id };
  if (doctorId) filter.doctor = doctorId;
  const patient = await Patient.findOneAndDelete(filter);
  if (!patient) throw ApiError.notFound('Patient');
  dashboardCache.clear();
  return { id };
}
