const nodemailer = require('nodemailer');

let transporter = null;

function getTransporter() {
    if(!transporter) {
        transporter = nodemailer.createTransport({
            host: process.env.SMTP_HOST,
            port: Number(process.env.SMTP_PORT) || 587,
            secure: process.env.SMTP_SECURE === 'true',
            auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
        });
    }
    return transporter;
}

const escapeHtml = (text) => String(text)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;')
  .replace(/>/g, '&gt;').replace(/"/g, '&quot;');

async function sendMail({ to, subject, text, html }){
    // if no mail server configured, the message will printed to terminal
    if(!process.env.SMTP_HOST){
        console.log(`\n[mail not sent, SMTP_HOST is empty]\nTo: ${to}\nSubject: ${subject}\n\n${text}\n`);
        return;
    }
    await getTransporter().sendMail({
        from: process.env.MAIL_FROM || process.env.SMTP_USER,
        to, subject, text, html
    });
}

async function sendPasswordResetEmail({ to, username, link, minutes }) {
    const text = [
        `Hello ${username},`,
        '',
        'We received a request to reset the password of your Bayroll System account.',
        `Open this link to choose a new password (valid for ${minutes} minutes):`,
        '',
        link,
        '',
        'If you did not ask for this, ignore this message. Your password stays the same.'
    ].join('\n');

    const html = `
      <p>Hello ${escapeHtml(username)},</p>
      <p>We received a request to reset the password of your Payroll System account.</p>
      <p><a href="${escapeHtml(link)}">Choose a new password</a> (valid for ${minutes} minutes)</p>
      <p>If you did not ask for this, ignore this message. Your password stays the same.</p>`;

    await sendMail({ to, subject: 'Reset your Bayroll System password', text, html });
}

module.exports = { sendMail, sendPasswordResetEmail }