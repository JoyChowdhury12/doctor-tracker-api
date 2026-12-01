import { Router } from 'express';
import { idParams, validate } from '../../middleware/validate';
import { createPatientSchema, listPatientsQuery, updatePatientSchema } from './patient.schema';
import * as patients from './patient.service';

const router = Router();

/** GET /api/patients?page&limit&search&sort&condition&gender&bloodGroup&doctor&ageMin&ageMax&from&to */
router.get('/', validate({ query: listPatientsQuery }), async (req, res) => {
  const { data, meta } = await patients.listPatients(req.valid.query);
  res.json({ success: true, data, meta });
});

router.post('/', validate({ body: createPatientSchema }), async (req, res) => {
  res.status(201).json({ success: true, data: await patients.createPatient(req.valid.body) });
});

router.get('/:id', validate({ params: idParams }), async (req, res) => {
  res.json({ success: true, data: await patients.getPatient(req.valid.params.id) });
});

router.patch('/:id', validate({ params: idParams, body: updatePatientSchema }), async (req, res) => {
  res.json({ success: true, data: await patients.updatePatient(req.valid.params.id, req.valid.body) });
});

router.delete('/:id', validate({ params: idParams }), async (req, res) => {
  res.json({ success: true, data: await patients.deletePatient(req.valid.params.id) });
});

export default router;
