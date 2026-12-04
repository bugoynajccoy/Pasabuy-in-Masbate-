// Headless UI test of the mock GCash/Maya checkout (jsdom). Run from the project root:
//   npm i --no-save jsdom && npx esbuild tools/checkout-ui.test.jsx --bundle --platform=node --format=esm --jsx=automatic --outfile=/tmp/checkout.mjs --external:jsdom --banner:js="import { createRequire } from 'module'; const require = createRequire(import.meta.url);" && node -e "import('jsdom').then(async ({JSDOM})=>{const d=new JSDOM('<body></body>',{pretendToBeVisual:true});for(const k of ['window','document','navigator','HTMLInputElement','Event','MouseEvent','KeyboardEvent','HTMLElement','Node'])Object.defineProperty(globalThis,k,{value:d.window[k],configurable:true,writable:true});await import('/tmp/checkout.mjs')})"
import { createRoot } from 'react-dom/client'
import { act } from 'react'
import MockCheckout from '../src/components/MockCheckout.jsx'
globalThis.IS_REACT_ACT_ENVIRONMENT = true
let pass = 0, bad = 0; const ok = (n, c) => { c ? pass++ : (bad++, console.log('FAIL', n)) }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const type = (el, v) => { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })) }
const click = (el) => el.dispatchEvent(new MouseEvent('click', { bubbles: true }))
const btn = (txt) => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === txt || b.getAttribute('aria-label') === txt)
const text = () => document.body.textContent

for (const method of ['GCash', 'Maya', 'Bank transfer']) {
  document.body.innerHTML = '<div id="r"></div>'
  const calls = []; let closed = null
  const root = createRoot(document.getElementById('r'))
  await act(async () => root.render(<MockCheckout method={method} amount={1250} item="Cake" traveler="bob" onPay={async (m) => { calls.push(m); return { reference: 'PB-TEST12' } }} onClose={(done) => { closed = done }} />))
  ok(`${method}: shows simulation warning`, /SIMULATION/.test(text()) && /Never type your real PIN/.test(text()))
  ok(`${method}: amount shown`, /1,250/.test(text()))
  ok(`${method}: Next disabled until a number is typed`, btn('Next').disabled)
  await act(async () => type(document.getElementById('mc-mobile'), '09abc123'))
  ok(`${method}: non-digits stripped`, document.getElementById('mc-mobile').value === '09123')
  await act(async () => click(btn('Next')))
  ok(`${method}: OTP screen`, /6-digit code/.test(text()) && btn('Confirm').disabled)
  await act(async () => type(document.querySelector('input[aria-label="6-digit code"]'), '000000'))
  await act(async () => click(btn('Confirm')))
  ok(`${method}: PIN screen with ${method === 'GCash' ? 'MPIN' : 'PIN'}`, new RegExp(`Enter your ${method === 'GCash' ? 'MPIN' : 'PIN'}`).test(text()))
  ok(`${method}: not paid before PIN`, calls.length === 0)
  for (const d of ['1', '1', '1']) await act(async () => click(btn(d)))
  ok(`${method}: 3 digits do not pay`, calls.length === 0)
  await act(async () => click(btn('1'))); await act(async () => sleep(500))
  ok(`${method}: review screen, still unpaid`, /Review payment/.test(text()) && /Service fee/.test(text()) && /Total/.test(text()) && calls.length === 0)
  await act(async () => click(btn('Pay ₱1,250'))); await act(async () => sleep(2200))
  ok(`${method}: paid exactly once with the method`, calls.length === 1 && calls[0] === method)
  ok(`${method}: receipt`, /Payment held/.test(text()) && /PB-TEST12/.test(text()) && /bob/.test(text()))
  await act(async () => click(btn('Done'))); ok(`${method}: Done closes with success`, closed === true)
  root.unmount()
}
// failure path
document.body.innerHTML = '<div id="r"></div>'; const root = createRoot(document.getElementById('r'))
await act(async () => root.render(<MockCheckout method="GCash" amount={5} item="x" traveler="t" onPay={async () => { throw new Error('This transaction was just updated.') }} onClose={() => {}} />))
await act(async () => type(document.getElementById('mc-mobile'), '1')); await act(async () => click(btn('Next')))
await act(async () => type(document.querySelector('input[aria-label="6-digit code"]'), '123456')); await act(async () => click(btn('Confirm')))
for (const d of ['2', '2', '2', '2']) await act(async () => click(btn(d))); await act(async () => sleep(500)); await act(async () => click(btn('Pay ₱5'))); await act(async () => sleep(2200))
ok('failure shown with server message and retry', /Payment failed/.test(text()) && /just updated/.test(text()) && !!btn('Try again'))
console.log(`checkout UI tests: ${pass} passed, ${bad} failed`); process.exit(bad ? 1 : 0)
