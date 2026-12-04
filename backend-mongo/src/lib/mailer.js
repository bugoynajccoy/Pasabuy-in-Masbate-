import nodemailer from 'nodemailer'

// SMTP settings come from backend-mongo/.env (SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS, MAIL_FROM).
// Works with Gmail (app password), Mailtrap, SendGrid/Resend SMTP, etc.
let tx
const transport = () => (tx ??= nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT || 587),
  secure: process.env.SMTP_SECURE === 'true', // true for port 465, false for 587 (STARTTLS)
  auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
}))
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

async function sendCode(to, name, code, why) {
  if (!process.env.SMTP_HOST) {
    // Development convenience only: with no SMTP configured the code is printed in the API console instead of emailed.
    if (process.env.NODE_ENV === 'production') throw new Error('SMTP is not configured (set SMTP_HOST in backend-mongo/.env).')
    console.log(`[mail] SMTP not configured. ${why} code for ${to}: ${code}`)
    return
  }
  await transport().sendMail({
    from: process.env.MAIL_FROM || `Pasabuy <${process.env.SMTP_USER}>`,
    to,
    subject: 'Your Pasabuy verification code',
    text: `Hi ${name || 'there'},\n\nYour Pasabuy verification code is ${code}.\nIt expires in 10 minutes. If you did not request it, you can ignore this email.`,
    html: `<div style="font-family:Arial,sans-serif;max-width:420px"><p>Hi ${esc(name || 'there')},</p><p>Your Pasabuy verification code is:</p><p style="font-size:30px;font-weight:700;letter-spacing:8px;margin:12px 0">${code}</p><p style="color:#666">It expires in 10 minutes. If you did not request it, you can ignore this email.</p></div>`,
  })
}
export const sendResetCode = (to, name, code) => sendCode(to, name, code, 'Password reset')
export const sendSignupCode = (to, code) => sendCode(to, '', code, 'Sign-up')
