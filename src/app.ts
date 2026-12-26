import 'dotenv/config';
import cors from 'cors';
import express, { type Express, type Request, type Response } from 'express';
import router from '../routes/index.js';
import uploadRouter from "./models/upload/upload.route.js";
import analyticsRouter from './models/analytics/analytics.route.js';
import authRouter from './models/auth/auth.route.js';
import adminRouter from './models/admin/admin.route.js';
import appointmentsRouter from './models/booking/appointment.route.js';
import slotsRouter from './models/booking/slot.route.js';
import doctorRouter from './models/doctor/doctor.route.js';

const app: Express = express();

app.use(
  cors({
    origin: process.env.FRONTEND_URL,
    credentials: true,
  }),
);
app.use(express.json({ limit: '10mb' }));

app.use('/api/v1', router);

// Top-level aliases (challenge / integration friendly):
// - /api/auth/*          JWT issue + identity
// - /api/analytics/operator  MongoDB aggregation analytics
// - /api/appointments/*  JWT-protected appointments
// - /api/slots           JWT-protected slot lookup
// - /api/admin/*         JWT + admin role protected admin API
// - /api/doctors/search  Compound doctor search
app.use('/api/auth', authRouter);
app.use('/api/analytics', analyticsRouter);
app.use('/api/appointments', appointmentsRouter);
app.use('/api/slots', slotsRouter);
app.use('/api/admin', adminRouter);
app.use('/api/doctors', doctorRouter);

app.use('/api/upload', uploadRouter);

app.get('/', (_req: Request, res: Response) => {
  res.send('Hello World!');
});

export default app;
