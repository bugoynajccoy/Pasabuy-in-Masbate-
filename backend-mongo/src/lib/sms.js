// Sends a text message through Semaphore (https://semaphore.co, a Philippine SMS provider).
// Set SEMAPHORE_API_KEY (and optionally SMS_SENDER_NAME) in backend-mongo/.env. To use another provider (Twilio, Vonage...), only this file changes.
// True once SEMAPHORE_API_KEY is set. Until then phone sign-up / reset is refused with a clear message instead of pretending to send.
export const smsEnabled = () => !!process.env.SEMAPHORE_API_KEY

export async function sendSms(to, message) {
  const apikey = process.env.SEMAPHORE_API_KEY
  if (!apikey) {
    // Development convenience only: with no SMS key the message is printed in the API console instead of sent.
    if (process.env.NODE_ENV === 'production') throw new Error('SMS is not configured (set SEMAPHORE_API_KEY in backend-mongo/.env).')
    console.log(`[sms] SEMAPHORE_API_KEY not set. Message for ${to}: ${message}`)
    return
  }
  const body = new URLSearchParams({ apikey, number: to, message })
  if (process.env.SMS_SENDER_NAME) body.set('sendername', process.env.SMS_SENDER_NAME)
  const res = await fetch('https://api.semaphore.co/api/v4/messages', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body })
  if (!res.ok) throw new Error(`SMS provider answered ${res.status}`)
}
