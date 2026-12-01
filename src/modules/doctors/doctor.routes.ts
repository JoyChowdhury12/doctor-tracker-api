import { Router } from 'express';
import { idParams, validate } from '../../middleware/validate';
import * as patients from '../patients/patient.service';
import {
  createPatientForDoctorSchema,
  doctorPatientParams,
  listPatientsQuery,
} from '../patients/patient.schema';
import {
  createDoctorSchema,
  doctorOptionsQuery,
  listDoctorsQuery,
  updateDoctorSchema,
} from './doctor.schema';
import * as doctors from './doctor.service';

const router = Router();

/** GET /api/doctors?page&limit&search&sort&specialization&hospital&from&to */
router.get('/', validate({ query: listDoctorsQuery }), async (req, res) => {
  const { data, meta } = await doctors.listDoctors(req.valid.query);
  res.json({ success: true, data, meta });
});

/** GET /api/doctors/options?search — for doctor pickers */
router.get('/options', validate({ query: doctorOptionsQuery }), async (req, res) => {
  const { search, limit } = req.valid.query;
  res.json({ success: true, data: await doctors.doctorOptions(search, limit) });
});

/** GET /api/doctors/facets — values for filter dropdowns */
router.get('/facets', async (_req, res) => {
  res.json({ success: true, data: await doctors.doctorFacets() });
});

router.post('/', validate({ body: createDoctorSchema }), async (req, res) => {
  res.status(201).json({ success: true, data: await doctors.createDoctor(req.valid.body) });
});

router.get('/:id', validate({ params: idParams }), async (req, res) => {
  res.json({ success: true, data: await doctors.getDoctor(req.valid.params.id) });
});

router.patch('/:id', validate({ params: idParams, body: updateDoctorSchema }), async (req, res) => {
  res.json({ success: true, data: await doctors.updateDoctor(req.valid.params.id, req.valid.body) });
});

router.delete('/:id', validate({ params: idParams }), async (req, res) => {
  res.json({ success: true, data: await doctors.deleteDoctor(req.valid.params.id) });
});

/* ───────────── Nested: a doctor's patients ───────────── */

/** GET /api/doctors/:id/patients — same filters as /api/patients, scoped to the doctor */
router.get(
  '/:id/patients',
  validate({ params: idParams, query: listPatientsQuery.omit({ doctor: true }) }),
  async (req, res) => {
    await doctors.assertDoctorExists(req.valid.params.id);
    const { data, meta } = await patients.listPatients({ ...req.valid.query, doctor: req.valid.params.id });
    res.json({ success: true, data, meta });
  },
);

/** POST /api/doctors/:id/patients — add a patient under this doctor */
router.post(
  '/:id/patients',
  validate({ params: idParams, body: createPatientForDoctorSchema }),
  async (req, res) => {
    const data = await patients.createPatient({ ...req.valid.body, doctor: req.valid.params.id });
    res.status(201).json({ success: true, data });
  },
);

/** DELETE /api/doctors/:id/patients/:patientId — remove from this doctor's list */
router.delete('/:id/patients/:patientId', validate({ params: doctorPatientParams }), async (req, res) => {
  const { id, patientId } = req.valid.params;
  res.json({ success: true, data: await patients.deletePatient(patientId, id) });
});

export default router;
