import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { connectDB } from '../src/config/db';
import { Doctor } from '../src/models/Doctor';
import { Patient } from '../src/models/Patient';
import { ensureAdmin } from '../src/seed/bootstrap';
import { buildSearchFilter, buildSearchTokens } from '../src/utils/search';

const app = createApp();
const agent = request.agent(app); // keeps the auth cookie between requests

const doctorInput = {
  name: 'Dr. Nusrat Rahman',
  specialization: 'Cardiology',
  hospital: 'Square Hospital',
  phone: '+8801711000001',
  email: 'nusrat@example.com',
};

beforeAll(async () => {
  await connectDB();
  await mongoose.connection.dropDatabase();
  await Promise.all([Doctor.syncIndexes(), Patient.syncIndexes()]);
  await ensureAdmin();
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

describe('search tokens', () => {
  it('tokenises names, emails and phone numbers', () => {
    const tokens = buildSearchTokens({ text: ['Nusrat Rahman'], emails: ['n.rahman@x.com'], phones: ['+880 1711-000001'] });
    expect(tokens).toEqual(expect.arrayContaining(['nusrat', 'rahman', 'n.rahman@x.com', '8801711000001', '01711000001']));
  });

  it('builds anchored, escaped prefix regexes', () => {
    const f = buildSearchFilter('Rah (sq') as { searchTokens: { $all: RegExp[] } };
    expect(f.searchTokens.$all.map(String)).toEqual(['/^rah/', '/^sq/']);
  });
});

describe('auth', () => {
  it('blocks protected routes without a session', async () => {
    const res = await request(app).get('/api/doctors');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('rejects wrong credentials with a generic message', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'admin@test.com', password: 'nope' });
    expect(res.status).toBe(401);
    expect(res.body.error.message).toBe('Invalid email or password');
  });

  it('logs in and sets an httpOnly cookie', async () => {
    const res = await agent.post('/api/auth/login').send({ email: 'admin@test.com', password: 'Password123' });
    expect(res.status).toBe(200);
    expect(res.headers['set-cookie']?.[0]).toMatch(/dt_token=.*HttpOnly/i);
    const me = await agent.get('/api/auth/me');
    expect(me.body.data.user.email).toBe('admin@test.com');
    expect(res.headers['set-cookie']?.[0]).toMatch(/Max-Age=/i);
  });

  it('uses a session cookie when "remember me" is off', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'admin@test.com', password: 'Password123', remember: false });
    expect(res.status).toBe(200);
    expect(res.headers['set-cookie']?.[0]).not.toMatch(/Max-Age=|Expires=/i);
  });
});

describe('doctors & patients', () => {
  let doctorId: string;
  let patientId: string;

  it('validates input', async () => {
    const res = await agent.post('/api/doctors').send({ name: 'X', email: 'bad' });
    expect(res.status).toBe(422);
    expect(res.body.error.details.map((d: { field: string }) => d.field)).toEqual(
      expect.arrayContaining(['name', 'specialization', 'hospital', 'phone', 'email']),
    );
  });

  it('creates a doctor and rejects a duplicate email', async () => {
    const res = await agent.post('/api/doctors').send(doctorInput);
    expect(res.status).toBe(201);
    expect(res.body.data.searchTokens).toBeUndefined();
    doctorId = res.body.data._id;

    const dup = await agent.post('/api/doctors').send(doctorInput);
    expect(dup.status).toBe(409);
  });

  it('adds a patient under the doctor', async () => {
    const res = await agent.post(`/api/doctors/${doctorId}/patients`).send({
      name: 'Karim Uddin',
      age: 52,
      gender: 'male',
      phone: '01811000002',
      condition: 'critical',
      diagnosis: 'Hypertension',
    });
    expect(res.status).toBe(201);
    expect(res.body.data.doctor.name).toBe(doctorInput.name);
    patientId = res.body.data._id;
  });

  it('searches, filters and paginates', async () => {
    const byPrefix = await agent.get('/api/doctors?search=nus squ');
    expect(byPrefix.body.data).toHaveLength(1);
    expect(byPrefix.body.data[0].patientCount).toBe(1);

    const filtered = await agent.get('/api/patients?condition=critical&ageMin=50&search=hyper');
    expect(filtered.body.meta.total).toBe(1);

    const none = await agent.get('/api/patients?condition=stable');
    expect(none.body.meta.total).toBe(0);

    const bad = await agent.get('/api/patients?limit=1000');
    expect(bad.status).toBe(422);
  });

  it('updates a patient and rebuilds search tokens', async () => {
    const res = await agent.patch(`/api/patients/${patientId}`).send({ name: 'Rafiq Uddin', condition: 'recovering' });
    expect(res.body.data.condition).toBe('recovering');
    const found = await agent.get('/api/patients?search=rafiq');
    expect(found.body.meta.total).toBe(1);
  });

  it('returns dashboard analytics', async () => {
    const res = await agent.get('/api/dashboard?range=30d&tz=Asia/Dhaka');
    expect(res.status).toBe(200);
    expect(res.body.data.totals.doctors).toBe(1);
    expect(res.body.data.totals.patients).toBe(1);
    expect(res.body.data.timeline).toHaveLength(30);
    expect(res.body.data.patientsPerDoctor[0].patients).toBe(1);
  });

  it('removes a patient from the doctor and deletes the doctor', async () => {
    const del = await agent.delete(`/api/doctors/${doctorId}/patients/${patientId}`);
    expect(del.status).toBe(200);
    const gone = await agent.get(`/api/patients/${patientId}`);
    expect(gone.status).toBe(404);
    const delDoc = await agent.delete(`/api/doctors/${doctorId}`);
    expect(delDoc.status).toBe(200);
  });
});
