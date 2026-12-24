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

function parseSender(value) {
    let text = String(value || '').trim();
    if (/^".*"$/.test(text) && !/^".*"\s*<.*>$/.test(text)) text = text.slice(1, -1).trim();
    const match = text.match(/^(.*?)\s*<([^>]+)>$/);
    return match
        ? { name: match[1].replace(/^"|"$/g, '').trim() || undefined, email: match[2].trim() }
        : { email: text };
}

async function sendWithBrevo({ to, subject, text, html }) {
    const sender = parseSender(process.env.MAIL_FROM || process.env.SMTP_USER);
    if (!sender.email) throw new Error('MAIL_FROM is empty');

    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
            accept: 'application/json',
              'content-type': 'application/json',
              'api-key': process.env.BREVO_API_KEY
        },
        body: JSON.stringify({
            sender,
            to: [{ email: to }],
            subject,
            textContent: text,
            htmlContent: html
        }),
        signal: AbortSignal.timeout(10000)
    });

    if (!response.ok) {
        let reason = '';
        try { reason = (await response.json()).message || ''; } catch {}
        throw new Error(`Brevo answered ${response.status}${reason ? `: ${reason}` : ''}`);
    }
}

async function sendMail({ to, subject, text, html }){

    if(process.env.BREVO_API_KEY) {
        return sendWithBrevo({ to, subject, text, html });
    }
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

async function sendVerificationCodeEmail({ to, username, code, minutes }){
    const text = [
        `Hello ${username || ''},`.trim(),
        '',
        `Your Bayroll System verification code is: ${code}`,
        `It is valid for ${minutes} minutes.`,
        '',
        'If you did not ask for this, ignore this message.'
    ].join('\n');

    const html = `
      <p>Hello ${escapeHtml(username || '')},</p>
      <p>Your Bayroll System verification code is:</p>
      <p style="font-size:24px;letter-spacing:4px"><b>${escapeHtml(code)}</b></p>
      <p>It is valid for ${minutes} minutes. If you did not ask for this, ignore this message.</p>`;

    await sendMail({ to, subject: 'Your Bayroll System verification code', text, html });
}

module.exports = { sendMail, sendPasswordResetEmail, sendVerificationCodeEmail }