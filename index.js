/**
 * MediSync Secure Notification Serverless Function
 *
 * This function is triggered securely on the server whenever a new
 * appointment document is created in Firestore. It uses securely
 * configured environment variables for Twilio and SendGrid to send
 * the actual SMS/WhatsApp reminder and email confirmation.
 *
 * NOTE: This code must be deployed separately to Firebase Cloud Functions,
 * it cannot run inside the client-side HTML file.
 */

const functions = require('firebase-functions');

// --- 1. TWILIO SETUP ---
// You MUST install the Twilio SDK: npm install twilio
const twilio = require('twilio');
// Securely load credentials from Firebase Environment Config
const TWILIO_ACCOUNT_SID = functions.config().twilio.sid;
const TWILIO_AUTH_TOKEN = functions.config().twilio.auth_token;
const TWILIO_PHONE_NUMBER = functions.config().twilio.phone_number;

if (!TWILIO_ACCOUNT_SID || !TWILIO_AUTH_TOKEN || !TWILIO_PHONE_NUMBER) {
    console.error("Twilio credentials are not set in Firebase config. Messages will fail.");
}
const twilioClient = twilio(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN);


// --- 2. SENDGRID SETUP ---
// You MUST install the SendGrid SDK: npm install @sendgrid/mail
const sgMail = require('@sendgrid/mail');
// Securely load API Key from Firebase Environment Config
const SENDGRID_API_KEY = functions.config().sendgrid.api_key;
const SENDER_EMAIL = functions.config().sendgrid.sender_email; // e.g., 'no-reply@medisync.com'

if (!SENDGRID_API_KEY || !SENDER_EMAIL) {
    console.error("SendGrid credentials are not set in Firebase config. Emails will fail.");
} else {
    sgMail.setApiKey(SENDGRID_API_KEY);
}


// --- 3. FIRESTORE TRIGGER FUNCTION ---

// This path must match the collection path used in your client-side HTML:
// artifacts/{appId}/public/data/appointments/{appointmentId}
exports.sendAppointmentNotifications = functions.firestore
    .document('artifacts/{appId}/public/data/appointments/{appointmentId}')
    .onCreate(async (snap, context) => {

        const appointmentData = snap.data();
        const { patientName, phoneNo, email, doctorName, appointmentTime } = appointmentData;
        const appId = context.params.appId;
        const appointmentId = context.params.appointmentId;

        console.log(`[MediSync: ${appId}] New appointment created for ${patientName}. ID: ${appointmentId}`);

        // --- A. SMS/WhatsApp Notification via Twilio ---
        try {
            const smsBody = `MediSync: Hi ${patientName}, your appt with ${doctorName} is confirmed for ${appointmentTime}. Check your email for details. We'll send a reminder 30 mins before!`;
            
            await twilioClient.messages.create({
                body: smsBody,
                to: phoneNo, 
                from: TWILIO_PHONE_NUMBER 
            });
            console.log(`[Twilio Success] SMS sent to ${phoneNo}`);
        } catch (error) {
            console.error(`[Twilio Error] Failed to send SMS to ${phoneNo}:`, error.message);
        }

        // --- B. Email Confirmation via SendGrid ---
        try {
            const emailSubject = `✅ Appointment Confirmed: ${doctorName} on ${appointmentTime}`;
            const emailText = `Dear ${patientName},\n\nYour appointment at MediSync Hospital with Dr. ${doctorName} is confirmed for ${appointmentTime}.\n\nWe look forward to seeing you!\n\nReference ID: ${appointmentId}`;
            const emailHtml = `
                <div style="font-family: Inter, Arial, sans-serif; padding: 20px; border: 1px solid #1e40af; border-radius: 8px;">
                    <h2 style="color: #1e40af;">Appointment Confirmed!</h2>
                    <p>Dear <strong>${patientName}</strong>,</p>
                    <p>Your appointment at MediSync Hospital with <strong>Dr. ${doctorName}</strong> is confirmed for:</p>
                    <p style="font-size: 1.25em; font-weight: bold; color: #059669;">⏰ ${appointmentTime}</p>
                    <p>A final reminder will be sent to your phone (${phoneNo}) 30 minutes before the scheduled time.</p>
                    <small style="color: #6b7280;">Reference ID: ${appointmentId}</small>
                </div>`;

            const msg = {
                to: email,
                from: SENDER_EMAIL, 
                subject: emailSubject,
                text: emailText,
                html: emailHtml,
            };

            await sgMail.send(msg);
            console.log(`[SendGrid Success] Email sent to ${email}`);
        } catch (error) {
            console.error(`[SendGrid Error] Failed to send email to ${email}:`, error.message);
        }

        // It is crucial not to use early returns here, so both notification attempts run.
        return null;
    });
