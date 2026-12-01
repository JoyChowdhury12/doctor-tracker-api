import { Doctor } from '../../models/Doctor';
import { Patient } from '../../models/Patient';
import { dashboardCache } from '../../utils/cache';

export type RangeKey = '7d' | '30d' | '90d' | '12m';
type Granularity = 'day' | 'week' | 'month';

const RANGE_DAYS: Record<RangeKey, number> = { '7d': 7, '30d': 30, '90d': 90, '12m': 365 };
const GRANULARITY: Record<RangeKey, Granularity> = { '7d': 'day', '30d': 'day', '90d': 'week', '12m': 'month' };
const DAY = 86_400_000;

/* ───────────── Time-bucket helpers (shared by Mongo and Node so keys match) ───────────── */

function localParts(date: Date, tz: string) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const get = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  return { y: get('year'), m: get('month'), d: get('day') };
}

const pad = (n: number) => String(n).padStart(2, '0');

function bucketKey(date: Date, tz: string, g: Granularity): string {
  const { y, m, d } = localParts(date, tz);
  if (g === 'month') return `${y}-${pad(m)}`;
  if (g === 'day') return `${y}-${pad(m)}-${pad(d)}`;
  // week → the Monday of that local week
  const utc = new Date(Date.UTC(y, m - 1, d));
  const shift = (utc.getUTCDay() + 6) % 7; // Mon=0 … Sun=6
  utc.setUTCDate(utc.getUTCDate() - shift);
  return utc.toISOString().slice(0, 10);
}

/** All bucket keys in [from, to] so the chart has no gaps on empty days. */
function allBuckets(from: Date, to: Date, tz: string, g: Granularity): string[] {
  const keys = new Set<string>();
  for (let t = from.getTime(); t <= to.getTime(); t += DAY) keys.add(bucketKey(new Date(t), tz, g));
  keys.add(bucketKey(to, tz, g));
  return [...keys];
}

/** Mongo expression producing the same key as bucketKey(). */
function mongoBucketExpr(field: string, tz: string, g: Granularity) {
  if (g === 'week') {
    return {
      $dateToString: {
        format: '%Y-%m-%d',
        timezone: tz,
        date: { $dateTrunc: { date: field, unit: 'week', startOfWeek: 'monday', timezone: tz } },
      },
    };
  }
  return { $dateToString: { format: g === 'month' ? '%Y-%m' : '%Y-%m-%d', date: field, timezone: tz } };
}

const pctChange = (current: number, previous: number) =>
  previous === 0 ? (current > 0 ? 100 : 0) : Math.round(((current - previous) / previous) * 1000) / 10;

/* ───────────── Main entry ───────────── */

export async function getDashboard(range: RangeKey, tz: string) {
  return dashboardCache.wrap(`dashboard:${range}:${tz}`, () => computeDashboard(range, tz));
}

async function computeDashboard(range: RangeKey, tz: string) {
  const g = GRANULARITY[range];
  const to = new Date();
  const from = new Date(to.getTime() - (RANGE_DAYS[range] - 1) * DAY);
  from.setUTCHours(0, 0, 0, 0);
  const prevFrom = new Date(from.getTime() - RANGE_DAYS[range] * DAY);

  /*
   * Several small aggregations run in parallel instead of one big $facet:
   * each has its own $match at the start and can use an index, whereas
   * sub-pipelines inside $facet can never use indexes.
   */
  const [
    totalDoctors,
    totalPatients,
    criticalPatients,
    newPatients,
    newPatientsPrev,
    newDoctors,
    newDoctorsPrev,
    patientTimeline,
    doctorTimeline,
    perDoctor,
    conditions,
    ageGroups,
    genders,
    recentPatients,
  ] = await Promise.all([
    Doctor.estimatedDocumentCount(), // O(1) from collection metadata
    Patient.estimatedDocumentCount(),
    Patient.countDocuments({ condition: 'critical' }), // { condition, admittedAt } index
    Patient.countDocuments({ admittedAt: { $gte: from, $lte: to } }), // { admittedAt } index
    Patient.countDocuments({ admittedAt: { $gte: prevFrom, $lt: from } }),
    Doctor.countDocuments({ createdAt: { $gte: from, $lte: to } }),
    Doctor.countDocuments({ createdAt: { $gte: prevFrom, $lt: from } }),

    // Patients admitted per bucket, split by condition for a stacked view
    Patient.aggregate<{ _id: { k: string; c: string }; n: number }>([
      { $match: { admittedAt: { $gte: from, $lte: to } } },
      { $group: { _id: { k: mongoBucketExpr('$admittedAt', tz, g), c: '$condition' }, n: { $sum: 1 } } },
    ]),

    Doctor.aggregate<{ _id: string; n: number }>([
      { $match: { createdAt: { $gte: from, $lte: to } } },
      { $group: { _id: mongoBucketExpr('$createdAt', tz, g), n: { $sum: 1 } } },
    ]),

    // Group first (collapses patients → one row per doctor), THEN join doctor info.
    // The $lookup therefore runs once per doctor, not once per patient.
    Patient.aggregate<{ _id: unknown; count: number; critical: number; doctor: { name: string; specialization: string; hospital: string } }>([
      {
        $group: {
          _id: '$doctor',
          count: { $sum: 1 },
          critical: { $sum: { $cond: [{ $eq: ['$condition', 'critical'] }, 1, 0] } },
        },
      },
      { $sort: { count: -1 } },
      {
        $lookup: {
          from: 'doctors',
          localField: '_id',
          foreignField: '_id',
          as: 'doctor',
          pipeline: [{ $project: { name: 1, specialization: 1, hospital: 1 } }],
        },
      },
      { $unwind: '$doctor' },
    ]),

    Patient.aggregate<{ _id: string; count: number }>([
      { $group: { _id: '$condition', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),

    Patient.aggregate<{ _id: number | string; count: number }>([
      {
        $bucket: {
          groupBy: '$age',
          boundaries: [0, 13, 19, 31, 46, 61, 131],
          default: 'unknown',
          output: { count: { $sum: 1 } },
        },
      },
    ]),

    Patient.aggregate<{ _id: string; count: number }>([{ $group: { _id: '$gender', count: { $sum: 1 } } }]),

    Patient.find({}, { name: 1, condition: 1, admittedAt: 1, doctor: 1, age: 1, gender: 1 })
      .sort({ admittedAt: -1, _id: -1 })
      .limit(6)
      .populate('doctor', 'name specialization')
      .lean(),
  ]);

  /* ── Shape the timeline (fill empty buckets with zeros) ── */
  const buckets = allBuckets(from, to, tz, g);
  const timelineMap = new Map(
    buckets.map((k) => [k, { date: k, patients: 0, critical: 0, doctors: 0 } as Record<string, number | string>]),
  );
  for (const row of patientTimeline) {
    const b = timelineMap.get(row._id.k);
    if (!b) continue;
    b.patients = (b.patients as number) + row.n;
    if (row._id.c === 'critical') b.critical = (b.critical as number) + row.n;
  }
  for (const row of doctorTimeline) {
    const b = timelineMap.get(row._id);
    if (b) b.doctors = row.n;
  }

  /* ── Per-specialization rollup from the per-doctor rows (no extra query) ── */
  const specMap = new Map<string, { specialization: string; patients: number; doctors: number }>();
  for (const r of perDoctor) {
    const s = specMap.get(r.doctor.specialization) ?? { specialization: r.doctor.specialization, patients: 0, doctors: 0 };
    s.patients += r.count;
    s.doctors += 1;
    specMap.set(r.doctor.specialization, s);
  }

  const doctorsWithPatients = perDoctor.length;
  const AGE_LABELS: Record<string, string> = { '0': '0–12', '13': '13–18', '19': '19–30', '31': '31–45', '46': '46–60', '61': '60+' };

  return {
    range: { key: range, from, to, granularity: g, timezone: tz },
    totals: {
      doctors: totalDoctors,
      patients: totalPatients,
      critical: criticalPatients,
      avgPatientsPerDoctor: totalDoctors ? Math.round((totalPatients / totalDoctors) * 10) / 10 : 0,
      doctorsWithoutPatients: Math.max(0, totalDoctors - doctorsWithPatients),
      newPatients: { current: newPatients, previous: newPatientsPrev, change: pctChange(newPatients, newPatientsPrev) },
      newDoctors: { current: newDoctors, previous: newDoctorsPrev, change: pctChange(newDoctors, newDoctorsPrev) },
    },
    timeline: [...timelineMap.values()],
    patientsPerDoctor: perDoctor.slice(0, 10).map((r) => ({
      doctorId: r._id,
      name: r.doctor.name,
      specialization: r.doctor.specialization,
      hospital: r.doctor.hospital,
      patients: r.count,
      critical: r.critical,
    })),
    bySpecialization: [...specMap.values()].sort((a, b) => b.patients - a.patients),
    byCondition: conditions.map((c) => ({ condition: c._id, count: c.count })),
    byAgeGroup: ageGroups.map((a) => ({ group: AGE_LABELS[String(a._id)] ?? 'Unknown', count: a.count })),
    byGender: genders.map((x) => ({ gender: x._id, count: x.count })),
    recentPatients,
  };
}
