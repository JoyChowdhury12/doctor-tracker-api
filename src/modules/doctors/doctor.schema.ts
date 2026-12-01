import { z } from 'zod';
import { SPECIALIZATIONS } from '../../models/constants';
import { csvList, listQueryBase, phone } from '../../middleware/validate';

export const createDoctorSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  specialization: z.enum(SPECIALIZATIONS, { error: 'Choose a valid specialization' }),
  hospital: z.string().trim().min(2, 'Hospital is required').max(150),
  phone,
  email: z.email('Enter a valid email').trim().toLowerCase(),
});

export const updateDoctorSchema = createDoctorSchema
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Provide at least one field to update');

export const listDoctorsQuery = listQueryBase.extend({
  specialization: csvList([...SPECIALIZATIONS]).optional(),
  hospital: z.string().trim().max(150).optional(),
});

export const doctorOptionsQuery = z.object({
  search: z.string().trim().max(100).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export type CreateDoctorInput = z.infer<typeof createDoctorSchema>;
export type UpdateDoctorInput = z.infer<typeof updateDoctorSchema>;
export type ListDoctorsQuery = z.infer<typeof listDoctorsQuery>;
