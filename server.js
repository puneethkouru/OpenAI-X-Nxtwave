require('dotenv').config();
const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const cron = require('node-cron');
const db = require('./db');
const notify = require('./notify');

const authRoutes = require('./routes/auth');
const apptRoutes = require('./routes/appointments');

const app = express();
const PORT = process.env.PORT || 4000;
const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret';

app.use(cors());
app.use(bodyParser.json());

// Simple auth middleware to attach user from Bearer token
function authMiddleware(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth) return res.status(401).json({ error: 'Missing auth' });
  const parts = auth.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer') return res.status(401).json({ error: 'Invalid auth format' });
  const token = parts[1];
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = payload;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid token' });
  }
}

// Public routes
app.use('/api/auth', authRoutes);

// Protected API
app.use('/api/appointments', authMiddleware, apptRoutes);

// OpenAI proxy simulation (demo only) - in production forward to OpenAI servers
app.post('/api/openai-proxy', authMiddleware, (req, res) => {
  const { patientName, doctorName, appointmentTime, phone } = req.body;
  const message = `Hello ${patientName}, your appointment with ${doctorName || 'the clinic'} is scheduled for ${appointmentTime}.`;
  const confirmation = `${message} Please arrive 10 minutes early. Contact: ${phone || 'N/A'}.`;
  res.json({ confirmation });
});

// Scheduler: runs every minute and marks appointments as reminded if within next 30 minutes
cron.schedule('* * * * *',  () => {
  try {
    const now = new Date();
    const ms30 = 30 * 60 * 1000;
    // Fetch upcoming appointments not yet reminded
    const rows = db.prepare('SELECT * FROM appointments WHERE reminded = 0').all();
    rows.forEach(appt => {
      const apptTime = new Date(appt.appointment_time);
      if (isNaN(apptTime)) return;
      const diff = apptTime - now;
      if (diff <= ms30 && diff > -60 * 60 * 1000) { // within next 30 minutes (or slightly past)
          db.prepare('UPDATE appointments SET reminded = 1, status = ? WHERE id = ?').run('Reminded', appt.id);
          console.log('[scheduler] Marked reminded:', appt.id, appt.patient_name);
          // Attempt to notify patient (email + WhatsApp) — best-effort
          try {
            const subject = `Reminder: your appointment at ${appt.appointment_time}`;
            const text = `Hello ${appt.patient_name}, this is a reminder for your appointment at ${appt.appointment_time} with ${appt.doctor_name || 'the clinic'}. Please arrive 10 minutes early.`;
            if (appt.phone) notify.sendWhatsApp(appt.phone, text);
            if (appt.user_id) {
              // try to find user email for this user_id
              const user = db.prepare('SELECT id, email, name FROM users WHERE id = ?').get(appt.user_id);
              if (user && user.email) notify.sendEmail(user.email, subject, text);
            }
          } catch (e) {
            console.error('[scheduler] Notification error', e);
          }
        }
    });
  } catch (err) {
    console.error('Scheduler error', err);
  }
});

app.listen(PORT, () => {
  console.log(`MediSync backend running on http://localhost:${PORT}`);
});

// --- Seed a demo user for local development (email/password) ---
const bcrypt = require('bcryptjs');
try {
  const demoEmail = process.env.DEMO_EMAIL || 'demo@medisync.test';
  const demoPassword = process.env.DEMO_PASSWORD || 'password123';
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(demoEmail);
  if (!existing) {
    const hash = bcrypt.hashSync(demoPassword, 10);
    const info = db.prepare('INSERT INTO users (email, password_hash, name) VALUES (?, ?, ?)').run(demoEmail, hash, 'Demo Admin');
    console.log('[seed] Created demo user:', demoEmail);
  } else {
    console.log('[seed] Demo user already exists:', demoEmail);
  }
} catch (err) {
  console.error('Failed to seed demo user', err);
}
