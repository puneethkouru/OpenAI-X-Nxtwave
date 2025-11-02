require('dotenv').config();
const notify = require('./notify');

async function sendDemo() {
  // ✅ Change these to your test contact details
  const toEmail = "kavurpuneeth@gmail.com";     // Your verified SendGrid email
  const toPhone = "+916304292395";                 // Your verified Twilio WhatsApp number

  const appointmentDetails = {
    patientName: "Puneeth Kumar",
    doctorName: "Dr. Ramesh – General Physician",
    appointmentTime: "2025-11-03 10:30 AM",
    clinicName: "MediSync Health Center",
    location: "Vijayawada, Andhra Pradesh",
  };

  // ✉️ Email & WhatsApp message content
  const subject = `Appointment Confirmed – ${appointmentDetails.clinicName}`;
  const text = `
Hello ${appointmentDetails.patientName},

Your appointment has been successfully scheduled with ${appointmentDetails.doctorName}.
🕒 Date & Time: ${appointmentDetails.appointmentTime}
🏥 Location: ${appointmentDetails.location}

Please arrive 10 minutes early and carry your ID proof.

— Team ${appointmentDetails.clinicName}
MediSync | AI-Powered Healthcare Scheduling
  `;

  console.log("📨 Sending professional demo email & WhatsApp message...");

  await notify.sendEmail(toEmail, subject, text);
  await notify.sendWhatsApp(toPhone, text);

  console.log("✅ Demo message sent successfully! Check your inbox or WhatsApp.");
}

sendDemo();
