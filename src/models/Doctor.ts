import { Schema, model, type InferSchemaType } from 'mongoose';
import { buildSearchTokens } from '../utils/search';
import { SPECIALIZATIONS } from './constants';

const doctorSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    specialization: { type: String, required: true, enum: SPECIALIZATIONS },
    hospital: { type: String, required: true, trim: true, maxlength: 150 },
    phone: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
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
doctorSchema.index({ email: 1 }, { unique: true });          // uniqueness + lookup
doctorSchema.index({ searchTokens: 1 });                     // prefix search (multikey)
doctorSchema.index({ createdAt: -1, _id: -1 });              // default list: newest first
doctorSchema.index({ name: 1, _id: 1 });                     // sort A→Z
doctorSchema.index({ specialization: 1, createdAt: -1, _id: -1 });  // filter by specialization
doctorSchema.index({ hospital: 1, createdAt: -1, _id: -1 });        // filter by hospital

function tokensFor(d: { name?: string; specialization?: string; hospital?: string; email?: string; phone?: string }) {
  return buildSearchTokens({
    text: [d.name?.replace(/^dr\.?\s+/i, ''), d.specialization, d.hospital],
    emails: [d.email],
    phones: [d.phone],
  });
}

doctorSchema.pre('save', function () {
  this.searchTokens = tokensFor(this);
});

export type DoctorAttrs = InferSchemaType<typeof doctorSchema>;
export const Doctor = model('Doctor', doctorSchema);
export { tokensFor as doctorSearchTokens };
