import { faker } from '@faker-js/faker';
import { Types } from 'mongoose';
import { BLOOD_GROUPS, type PatientCondition, type Specialization } from '../models/constants';
import { doctorSearchTokens } from '../models/Doctor';
import { patientSearchTokens } from '../models/Patient';

const MALE = ['Rahim', 'Karim', 'Tanvir', 'Arif', 'Imran', 'Sabbir', 'Fahim', 'Nayeem', 'Rakib', 'Shakil', 'Mahmud', 'Asif', 'Sajid', 'Hasan', 'Rafiq', 'Zahid', 'Mehedi', 'Rashed', 'Ashraf', 'Anwar', 'Jamal', 'Kamrul', 'Shahriar', 'Tahmid', 'Ayaan', 'Nafis', 'Riyad', 'Sohel', 'Biplob', 'Ananta', 'Pritom', 'Sourav'];
const FEMALE = ['Nusrat', 'Farzana', 'Sharmin', 'Tasnim', 'Ayesha', 'Fatema', 'Sadia', 'Nadia', 'Rumana', 'Sumaiya', 'Mahiya', 'Jannat', 'Tahmina', 'Lamia', 'Sabrina', 'Afsana', 'Rokeya', 'Shirin', 'Maliha', 'Tanzila', 'Anika', 'Priya', 'Moumita', 'Ishita', 'Rupa', 'Shanta'];
const SURNAMES = ['Rahman', 'Hossain', 'Ahmed', 'Islam', 'Chowdhury', 'Khan', 'Uddin', 'Akter', 'Begum', 'Sarker', 'Talukder', 'Mia', 'Haque', 'Kabir', 'Siddique', 'Alam', 'Karim', 'Roy', 'Das', 'Saha', 'Bhuiyan', 'Molla', 'Sheikh', 'Majumder', 'Paul', 'Barua'];

const HOSPITALS = [
  'Square Hospital',
  'Evercare Hospital Dhaka',
  'United Hospital',
  'Labaid Specialized Hospital',
  'Popular Medical College Hospital',
  'Dhaka Medical College Hospital',
  'BIRDEM General Hospital',
  'Ibn Sina Hospital',
  'Bangabandhu Sheikh Mujib Medical University',
  'Green Life Medical College Hospital',
];

const DIAGNOSES: Record<Specialization, string[]> = {
  Cardiology: ['Hypertension', 'Coronary artery disease', 'Arrhythmia', 'Heart failure', 'Angina'],
  Dermatology: ['Eczema', 'Psoriasis', 'Fungal infection', 'Acne vulgaris', 'Urticaria'],
  Endocrinology: ['Type 2 diabetes', 'Hypothyroidism', 'Hyperthyroidism', 'PCOS', 'Obesity'],
  ENT: ['Chronic sinusitis', 'Tonsillitis', 'Otitis media', 'Deviated septum', 'Vertigo'],
  Gastroenterology: ['Peptic ulcer', 'GERD', 'Fatty liver', 'IBS', 'Hepatitis B'],
  'General Medicine': ['Dengue fever', 'Typhoid', 'Viral fever', 'Anemia', 'Urinary tract infection'],
  Gynecology: ['Pregnancy follow-up', 'Fibroids', 'Endometriosis', 'Menstrual disorder', 'Ovarian cyst'],
  Nephrology: ['Chronic kidney disease', 'Kidney stones', 'Nephrotic syndrome', 'Acute kidney injury'],
  Neurology: ['Migraine', 'Stroke', 'Epilepsy', 'Parkinson’s disease', 'Peripheral neuropathy'],
  Oncology: ['Breast cancer', 'Lung cancer', 'Lymphoma', 'Colorectal cancer', 'Leukemia'],
  Ophthalmology: ['Cataract', 'Glaucoma', 'Diabetic retinopathy', 'Conjunctivitis', 'Myopia'],
  Orthopedics: ['Fracture', 'Osteoarthritis', 'Back pain', 'ACL tear', 'Frozen shoulder'],
  Pediatrics: ['Pneumonia', 'Diarrhoea', 'Asthma', 'Malnutrition', 'Bronchiolitis'],
  Psychiatry: ['Depression', 'Anxiety disorder', 'Bipolar disorder', 'Insomnia', 'OCD'],
  Pulmonology: ['Asthma', 'COPD', 'Tuberculosis', 'Pneumonia', 'Bronchitis'],
  Urology: ['Prostate enlargement', 'Kidney stones', 'Urinary incontinence', 'UTI'],
};

const SPEC_PLAN: Specialization[] = [
  'Cardiology', 'Cardiology', 'Cardiology', 'General Medicine', 'General Medicine', 'General Medicine',
  'Pediatrics', 'Pediatrics', 'Pediatrics', 'Gynecology', 'Gynecology', 'Orthopedics', 'Orthopedics',
  'Neurology', 'Neurology', 'Endocrinology', 'Endocrinology', 'Gastroenterology', 'Gastroenterology',
  'Dermatology', 'Dermatology', 'Pulmonology', 'Pulmonology', 'Oncology', 'Oncology', 'Nephrology',
  'ENT', 'ENT', 'Ophthalmology', 'Ophthalmology', 'Psychiatry', 'Urology', 'Cardiology', 'Pediatrics',
  'General Medicine', 'Neurology',
];

const DAY = 86_400_000;
const bdPhone = () => `+8801${faker.helpers.arrayElement(['3', '5', '6', '7', '8', '9'])}${faker.string.numeric(8)}`;
const slug = (s: string) => s.toLowerCase().replace(/[^a-z]+/g, '');

function personName(gender: 'male' | 'female') {
  const first = faker.helpers.arrayElement(gender === 'male' ? MALE : FEMALE);
  return `${first} ${faker.helpers.arrayElement(SURNAMES)}`;
}

function conditionFor(daysAgo: number): PatientCondition {
  // Older admissions are much more likely to have been discharged
  if (daysAgo > 120 && Math.random() < 0.55) return 'discharged';
  if (daysAgo > 45 && Math.random() < 0.3) return 'discharged';
  return faker.helpers.weightedArrayElement([
    { value: 'stable', weight: 38 },
    { value: 'recovering', weight: 27 },
    { value: 'under_observation', weight: 17 },
    { value: 'critical', weight: 8 },
    { value: 'discharged', weight: 10 },
  ]);
}

function ageFor(spec: Specialization) {
  if (spec === 'Pediatrics') return faker.number.int({ min: 0, max: 15 });
  if (spec === 'Gynecology') return faker.number.int({ min: 18, max: 55 });
  if (spec === 'Cardiology' || spec === 'Oncology' || spec === 'Nephrology') return faker.number.int({ min: 35, max: 85 });
  return faker.helpers.weightedArrayElement([
    { value: faker.number.int({ min: 13, max: 18 }), weight: 8 },
    { value: faker.number.int({ min: 19, max: 30 }), weight: 25 },
    { value: faker.number.int({ min: 31, max: 45 }), weight: 30 },
    { value: faker.number.int({ min: 46, max: 60 }), weight: 24 },
    { value: faker.number.int({ min: 61, max: 88 }), weight: 13 },
  ]);
}

export function generateDemoData({ doctors: doctorCount = 36, patients: patientCount = 1500 } = {}) {
  faker.seed(20261201);
  const now = Date.now();
  const usedEmails = new Set<string>();

  const doctors = Array.from({ length: doctorCount }, (_, i) => {
    const gender = i % 3 === 0 ? 'female' : faker.helpers.arrayElement(['male', 'female'] as const);
    const name = personName(gender);
    const specialization = SPEC_PLAN[i % SPEC_PLAN.length];
    let email = `${slug(name.split(' ')[0])}.${slug(name.split(' ')[1])}@${faker.helpers.arrayElement(['gmail.com', 'yahoo.com', 'outlook.com'])}`;
    while (usedEmails.has(email)) email = email.replace('@', `${faker.number.int(9)}@`);
    usedEmails.add(email);

    // Most doctors joined 6–14 months ago; a handful joined recently
    const daysAgo = i < doctorCount - 5 ? faker.number.int({ min: 240, max: 430 }) : faker.number.int({ min: 2, max: 50 });
    const createdAt = new Date(now - daysAgo * DAY - faker.number.int(DAY));

    const doc = {
      _id: new Types.ObjectId(),
      name: `Dr. ${name}`,
      specialization,
      hospital: faker.helpers.arrayElement(HOSPITALS),
      phone: bdPhone(),
      email,
      createdAt,
      updatedAt: createdAt,
    };
    return { ...doc, searchTokens: doctorSearchTokens(doc) };
  });

  // Popular doctors get more patients (gives the "patients per doctor" chart some shape)
  // …scaled by tenure so a doctor who joined last week doesn't get a year's worth of patients
  const weights = doctors.map(
    (d) => faker.number.float({ min: 0.3, max: 3 }) * Math.min(1, (now - d.createdAt.getTime()) / (365 * DAY)),
  );

  const patients = Array.from({ length: patientCount }, () => {
    const doctor = faker.helpers.weightedArrayElement(doctors.map((d, i) => ({ value: d, weight: weights[i] })));
    const spec = doctor.specialization as Specialization;
    const gender: 'male' | 'female' = spec === 'Gynecology' ? 'female' : faker.helpers.arrayElement(['male', 'female']);

    // Admission after the doctor joined; density increases toward today (growing clinic)
    const span = now - doctor.createdAt.getTime();
    const admittedAt = new Date(doctor.createdAt.getTime() + span * Math.pow(Math.random(), 0.8));
    const daysAgo = (now - admittedAt.getTime()) / DAY;
    const name = personName(gender);

    const p = {
      _id: new Types.ObjectId(),
      name,
      age: ageFor(spec),
      gender,
      phone: bdPhone(),
      email: Math.random() < 0.6 ? `${slug(name.split(' ')[0])}${faker.number.int(999)}@gmail.com` : undefined,
      bloodGroup: Math.random() < 0.85 ? faker.helpers.arrayElement(BLOOD_GROUPS) : undefined,
      condition: conditionFor(daysAgo),
      diagnosis: faker.helpers.arrayElement(DIAGNOSES[spec]),
      doctor: doctor._id,
      admittedAt,
      createdAt: admittedAt,
      updatedAt: admittedAt,
    };
    return { ...p, searchTokens: patientSearchTokens(p) };
  });

  return { doctors, patients };
}
