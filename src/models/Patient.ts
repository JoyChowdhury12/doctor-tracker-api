import { Schema, model, type InferSchemaType } from 'mongoose';
import { buildSearchTokens } from '../utils/search';
import { BLOOD_GROUPS, GENDERS, PATIENT_CONDITIONS } from './constants';

const patientSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    age: { type: Number, required: true, min: 0, max: 130 },
    gender: { type: String, required: true, enum: GENDERS },
    phone: { type: String, required: true, trim: true },
    email: { type: String, trim: true, lowercase: true },
    bloodGroup: { type: String, enum: BLOOD_GROUPS },
    condition: { type: String, required: true, enum: PATIENT_CONDITIONS, default: 'stable' },
    diagnosis: { type: String, trim: true, maxlength: 200 },
    notes: { type: String, trim: true, maxlength: 1000 },
    doctor: { type: Schema.Types.ObjectId, ref: 'Doctor', required: true },
    admittedAt: { type: Date, required: true, default: Date.now },
    searchTokens: { type: [String], select: false },
  },
  {
    timestamps: true,
    toJSON: {
      versionKey: false,
      transform: (_doc, ret: Record<string, unknown>) => {
        delete ret.searchTokens;
        return ret;
      },
    },
  },
);

/* ───────────── Indexes (each one backs a real query in the API) ───────────── */
patientSchema.index({ doctor: 1, admittedAt: -1, _id: -1 });        // a doctor's patients + per-doctor counts
patientSchema.index({ admittedAt: -1, _id: -1 });            // default list + date-range filter + time-series
patientSchema.index({ condition: 1, admittedAt: -1, _id: -1 });     // filter by condition (+ date)
patientSchema.index({ name: 1, _id: 1 });                    // sort A→Z
patientSchema.index({ searchTokens: 1 });                    // prefix search (multikey)

function tokensFor(p: { name?: string; email?: string | null; phone?: string; diagnosis?: string | null }) {
  return buildSearchTokens({ text: [p.name, p.diagnosis], emails: [p.email], phones: [p.phone] });
}

patientSchema.pre('save', function () {
  this.searchTokens = tokensFor(this);
});

export type PatientAttrs = InferSchemaType<typeof patientSchema>;
export const Patient = model('Patient', patientSchema);
export { tokensFor as patientSearchTokens };
