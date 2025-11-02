MediSync backend (local demo)

This backend provides a simple local API to support the MediSync frontend. It includes:
- SQLite persistence (better-sqlite3)
- Authentication (email/password) with JWT
- Appointments CRUD
- A scheduler (node-cron) that marks appointments as "Reminded" when they are within 30 minutes
- An OpenAI proxy simulation endpoint (no network calls) for local development

Quick start (Windows PowerShell):

1. Copy environment template and edit

  cp .env.example .env
  # then open .env and set JWT_SECRET

2. Install dependencies

  npm install

3. Run the server

  npm run dev

Server will listen on the port in `.env` (default 4000).

Notes:
- This is a demo scaffold intended for local development only. Do not use the JWT_SECRET from `.env.example` in production.
- For production you must:
  - Use a managed RDBMS and secure backups
  - Move scheduling and message delivery to a background worker (e.g., BullMQ, Sidekiq)
  - Securely store OpenAI/API keys on server-side and never expose them to the browser
  - Integrate a reliable SMS/email provider for reminders

  Demo credentials (local development)

    Email: demo@medisync.test
    Password: password123

  You can override these by setting `DEMO_EMAIL` and `DEMO_PASSWORD` in your `.env` file before starting the server.

  Frontend integration

  - The current frontend (`index.html`) can be pointed to this backend by setting `window.BACKEND_ORIGIN` before the frontend scripts run (defaults to same origin). Example in a browser console:

    window.BACKEND_ORIGIN = 'http://localhost:4000';

  - When authenticated, the frontend will store a JWT in localStorage under the key `medisync_token_v1` and use it to call protected endpoints.

  Notifications (Email & WhatsApp)

  This demo backend supports sending real emails (via SendGrid) and WhatsApp messages (via Twilio) when reminders are triggered or appointments are created. To enable:

  1. Sign up for SendGrid and create an API key. Set it in `.env`:

    SENDGRID_API_KEY=your-sendgrid-api-key
    NOTIFY_FROM_EMAIL=no-reply@yourdomain.com

  2. Sign up for Twilio, enable WhatsApp in the console, and set these in `.env`:

    TWILIO_ACCOUNT_SID=your-twilio-sid
    TWILIO_AUTH_TOKEN=your-twilio-auth-token
    TWILIO_WHATSAPP_FROM=whatsapp:+1415XXXXXXX

  3. Restart the server. When the scheduler marks an appointment as reminded, the server will attempt to send a WhatsApp message to the appointment phone and an email to the user's email (if available). Manual reminder endpoint (`POST /api/appointments/:id/remind`) will also send notifications immediately.

  If provider credentials are not present the server will log the intended notifications instead of sending.

  Phone normalization

  The server normalizes phone numbers using `libphonenumber-js` to E.164 format before storing and before sending messages. You can enter numbers in common formats (e.g., `555-123-4567`, `(415) 555 1234`) and the server will attempt to normalize them. For best results provide numbers in E.164 (e.g., `+14155551234`). If a number cannot be normalized it will be stored as-is and sending may fail.
