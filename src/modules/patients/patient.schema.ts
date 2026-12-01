import { z } from 'zod';
import { BLOOD_GROUPS, GENDERS, PATIENT_CONDITIONS } from '../../models/constants';
import { csvList, dateParam, listQueryBase, objectId, phone } from '../../middleware/validate';

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v === '' ? undefined : v));

export const patientFields = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  age: z.coerce.number().int('Age must be a whole number').min(0).max(130),
  gender: z.enum(GENDERS, { error: 'Choose a gender' }),
  phone,
  email: z
    .union([z.email('Enter a valid email').trim().toLowerCase(), z.literal('')])
    .optional()
    .transform((v) => (v === '' ? undefined : v)),
  bloodGroup: z
    .union([z.enum(BLOOD_GROUPS), z.literal('')])
    .optional()
    .transform((v) => (v === '' ? undefined : v)),
  condition: z.enum(PATIENT_CONDITIONS).default('stable'),
  diagnosis: optionalText(200),
  notes: optionalText(1000),
  admittedAt: dateParam.optional(),
});

/** POST /patients — doctor is required in the body */
export const createPatientSchema = patientFields.extend({ doctor: objectId });

/** POST /doctors/:id/patients — doctor comes from the URL */
export const createPatientForDoctorSchema = patientFields;

export const updatePatientSchema = patientFields
  .extend({ doctor: objectId })
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Provide at least one field to update');

export const listPatientsQuery = listQueryBase.extend({
  condition: csvList([...PATIENT_CONDITIONS]).optional(),
  gender: csvList([...GENDERS]).optional(),
  bloodGroup: z.enum(BLOOD_GROUPS).optional(),
  doctor: objectId.optional(),
  ageMin: z.coerce.number().int().min(0).max(130).optional(),
  ageMax: z.coerce.number().int().min(0).max(130).optional(),
});

export const doctorPatientParams = z.object({ id: objectId, patientId: objectId });

export type CreatePatientInput = z.infer<typeof createPatientSchema>;
export type UpdatePatientInput = z.infer<typeof updatePatientSchema>;
export type ListPatientsQuery = z.infer<typeof listPatientsQuery>;
