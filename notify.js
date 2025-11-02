require('dotenv').config();
console.log('[debug] Loaded env:', {
  SENDGRID_KEY: !!process.env.SENDGRID_API_KEY,
  TWILIO_SID: !!process.env.TWILIO_ACCOUNT_SID,
  TWILIO_TOKEN: !!process.env.TWILIO_AUTH_TOKEN,
  TWILIO_FROM: !!process.env.TWILIO_WHATSAPP_FROM,
});

const SENDGRID_KEY = process.env.SENDGRID_API_KEY || null;
const TWILIO_SID = process.env.TWILIO_ACCOUNT_SID || null;
const TWILIO_TOKEN = process.env.TWILIO_AUTH_TOKEN || null;
const TWILIO_WHATSAPP_FROM = process.env.TWILIO_WHATSAPP_FROM || null; // e.g. 'whatsapp:+1415XXXXXXX'
const NOTIFY_FROM_EMAIL = process.env.NOTIFY_FROM_EMAIL || 'no-reply@medisync.test';
const { parsePhoneNumberFromString } = require('libphonenumber-js');
const fs = require('fs');
const path = require('path');
const NOTIFY_LOG = path.join(__dirname, 'notifications.json');


function appendNotifyLog(entry) {
  try {
    let arr = [];
    if (fs.existsSync(NOTIFY_LOG)) {
      const raw = fs.readFileSync(NOTIFY_LOG, 'utf8');
      arr = JSON.parse(raw || '[]');
    }
    arr.push({ timestamp: new Date().toISOString(), ...entry });
    fs.writeFileSync(NOTIFY_LOG, JSON.stringify(arr, null, 2));
  } catch (e) {
    console.warn('[notify] failed to write notify log', e.message || e);
  }
}

let sgMail = null;
let twilioClient = null;

if (SENDGRID_KEY) {
  try {
    sgMail = require('@sendgrid/mail');
    sgMail.setApiKey(SENDGRID_KEY);
    console.log('[notify] SendGrid initialized');
  } catch (e) {
    console.warn('[notify] Failed to initialize SendGrid:', e.message || e);
    sgMail = null;
  }
}

if (TWILIO_SID && TWILIO_TOKEN) {
  try {
    const Twilio = require('twilio');
    twilioClient = Twilio(TWILIO_SID, TWILIO_TOKEN);
    console.log('[notify] Twilio initialized');
  } catch (e) {
    console.warn('[notify] Failed to initialize Twilio:', e.message || e);
    twilioClient = null;
  }
}

async function sendEmail(to, subject, text) {
  if (sgMail) {
    try {
      const msg = {
        to,
        from: NOTIFY_FROM_EMAIL,
        subject,
        text,
      };
      await sgMail.send(msg);
      console.log('[notify] Email sent to', to);
      appendNotifyLog({ type: 'email', to, subject, text, success: true });
      return true;
    } catch (err) {
      console.error('[notify] SendGrid send error', err && err.response ? err.response.body : err);
      appendNotifyLog({ type: 'email', to, subject, text, success: false, error: err && err.response ? err.response.body : String(err) });
      return false;
    }
  }
  // fallback: log
  console.log('[notify] (noop) Email would be sent to', to, 'subject:', subject, 'text:', text);
  return false;
}

async function sendWhatsApp(toPhone, body) {
  if (twilioClient && TWILIO_WHATSAPP_FROM) {
    try {
      // Normalize/validate incoming number to E.164 (Twilio requires E.164)
      const normalized = normalizePhone(toPhone);
      if (!normalized) {
        console.warn('[notify] Invalid phone number, skipping WhatsApp send:', toPhone);
        return false;
      }
      const to = normalized.startsWith('whatsapp:') ? normalized : `whatsapp:${normalized}`;
      const from = TWILIO_WHATSAPP_FROM;
      const msg = await twilioClient.messages.create({ body, from, to });
      console.log('[notify] WhatsApp sent to', to, 'sid:', msg.sid);
      appendNotifyLog({ type: 'whatsapp', to, body, success: true, sid: msg.sid });
      return true;
    } catch (err) {
      console.error('[notify] Twilio WhatsApp error', err && err.message ? err.message : err);
      appendNotifyLog({ type: 'whatsapp', to: toPhone, body, success: false, error: err && err.message ? err.message : String(err) });
      return false;
    }
  }
  console.log('[notify] (noop) WhatsApp would be sent to', toPhone, 'body:', body);
  appendNotifyLog({ type: 'whatsapp', to: toPhone, body, success: false, note: 'noop' });
  return false;
}

module.exports = {
  sendEmail,
  sendWhatsApp,
  normalizePhone: (v) => normalizePhone(v),
};

function normalizePhone(value) {
  if (!value) return null;
  try {
    // Try parsing with no default country first
    let pn = parsePhoneNumberFromString(String(value));
    if (pn && pn.isValid()) return pn.number; // E.164
    // Try with common default country (US) as a fallback
    pn = parsePhoneNumberFromString(String(value), 'US');
    if (pn && pn.isValid()) return pn.number;
  } catch (e) {
    // ignore parse errors
  }
  return null;
}
