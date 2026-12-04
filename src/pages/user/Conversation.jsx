import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { messageService, conversationId, transactionService, paymentService, userService, postService, reportService, PAY_METHODS, AUTO_RELEASE_HOURS } from '../../services/index.js'
import useActor from '../../hooks/useActor.js'
import useLive from '../../hooks/useLive.js'
import { usePresence } from '../../hooks/usePresence.js'
import { Avatar } from '../../components/MessageList.jsx'
import { peso, fmtDate } from '../../utils/format.js'
import { SLOTS } from '../../data/masbate.js'
import RatePanel from '../../components/RatePanel.jsx'
import MockCheckout from '../../components/MockCheckout.jsx'
import VerifiedBadge from '../../components/VerifiedBadge.jsx'
import TransactionWizard from '../../components/TransactionWizard.jsx'
import { PhotoPreview, PhotoViewer, ChatImage } from '../../components/ChatPhoto.jsx'
import { readImage } from '../../utils/format.js'

const TX_LABEL = { pending: 'Awaiting approval', approved: 'Approved', paid: 'Payment held', in_transit: 'In transit', delivered: 'Delivered', completed: 'Completed', cancelled: 'Declined', disputed: 'Disputed' }
const STEPS = ['Approved', 'Paid', 'In transit', 'Delivered']
const REACHED = { pending: 0, approved: 1, paid: 2, in_transit: 3, delivered: 4, completed: 4 } // how many progress steps are done
const TX_TONE = { completed: 'success', disputed: 'danger', cancelled: 'secondary' }
const when = (v) => (v ? new Date(v).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '')
const deliverWhen = (t) => (t.deliverSlot && t.deliverAt ? `${fmtDate(t.deliverAt.slice(0, 10))}, ${SLOTS[t.deliverSlot]?.label || ''}` : when(t.deliverAt))
const PAY_LABEL = { held: 'Held', disputed: 'Held (disputed)', released: 'Released', refunded: 'Refunded' }
const REASONS = [['scam', 'Scam or fake item'], ['pay', 'Asked to pay outside Pasabuy'], ['rude', 'Rude or harassing messages'], ['noshow', "Didn't show up"]]

// Buttons that make sense for this person on this form right now.
function formActions(t, actor) {
  const requester = actor === t.requesterId; const creator = actor === t.history[0]?.by; const s = t.transactionStatus
  if (s === 'pending') return creator ? { note: 'Waiting for the other person to approve.', buttons: [['cancel', 'Cancel form', 'btn-outline-dark']] } : { buttons: [['approve', 'Approve', 'btn-warning'], ['cancel', 'Decline', 'btn-danger']] }
  if (s === 'approved') return requester ? { note: 'Simulated payment: no real money moves.', buttons: [['pay', 'Pay', 'btn-warning'], ['cancel', 'Decline', 'btn-danger']] } : { note: 'Waiting for the requester to pay.', buttons: [['cancel', 'Cancel form', 'btn-outline-dark']] }
  if (s === 'paid') return requester ? { note: 'Payment is held until you confirm receipt.', buttons: [], canDispute: true } : { note: "The requester's payment is held. Start delivery to continue.", buttons: [['ship', 'Start delivery', 'btn-warning']], canDispute: true }
  if (s === 'in_transit') return requester ? { note: 'The traveler is on the way. Your payment stays held.', buttons: [], canDispute: true } : { buttons: [['deliver', 'Mark as delivered', 'btn-warning']], canDispute: true }
  if (s === 'delivered') return requester ? { note: `Confirm receipt to release the payment. It releases by itself ${AUTO_RELEASE_HOURS} hours after delivery.`, buttons: [['confirm', 'Confirm receipt', 'btn-warning']], canDispute: true } : { note: 'Waiting for the requester to confirm. Payment releases to you after confirmation.', buttons: [], canDispute: true }
  if (s === 'disputed') return { note: 'Payment stays held while an admin reviews this dispute.', buttons: [] }
  return { buttons: [] }
}

function PaymentPanel({ pay, t, actor }) {
  if (!pay) return null
  const requester = actor === t.requesterId
  const due = pay.status === 'held' && pay.autoReleaseAt ? when(pay.autoReleaseAt) : ''
  const msg = { held: requester ? 'Held safely. The traveler is paid only after you confirm receipt.' : 'Held safely for you. It is released after the requester confirms receipt.', disputed: 'On hold while an admin reviews the dispute.', released: requester ? 'Released to the traveler.' : 'Released to you.', refunded: requester ? 'Refunded to you.' : 'Refunded to the requester.' }[pay.status]
  const tone = pay.status === 'released' ? 'success' : pay.status === 'refunded' ? 'secondary' : 'warning'
  return (
    <div className="pb-inner rounded-4 p-3 mb-2">
      <div className="d-flex justify-content-between align-items-center"><small className="fw-bold text-secondary">Payment (simulated)</small><span className={`badge rounded-pill bg-${tone} bg-opacity-25 text-${tone}`}>{PAY_LABEL[pay.status]}</span></div>
      <div className="fw-bold text-black">{peso(pay.amount)} <small className="fw-normal text-secondary">via {pay.method}</small></div>
      <small className="text-dark-emphasis d-block">{msg}</small>
      {due && <small className="text-secondary d-block">Auto-release: {due}</small>}
      <small className="text-secondary d-block">Ref {pay.reference}. Held {when(pay.heldAt)}.</small>
    </div>
  )
}

const WALLETS = ['GCash', 'Maya', 'Bank transfer']
function PayStep({ t, other, busy, onBack, onConfirm, onWallet }) {
  const [method, setMethod] = useState(PAY_METHODS[0]); const [ok, setOk] = useState(false)
  return (
    <div className="pb-inner rounded-4 p-3 mb-2">
      <h6 className="fw-bold mb-2">Pay and hold</h6>
      <div className="d-flex justify-content-between"><small className="text-secondary">Item</small><small className="text-black">{t.itemDetails}{t.quantity > 1 ? ` ×${t.quantity}` : ''}</small></div>
      <div className="d-flex justify-content-between"><small className="text-secondary">Traveler</small><small className="text-black">{other?.username || 'Traveler'}</small></div>
      <div className="d-flex justify-content-between mb-2"><small className="text-secondary">Amount to hold</small><small className="text-black fw-bold">{peso(t.agreedPrice)}</small></div>
      <p className="fw-bold mb-1 small">Pay with</p>
      {PAY_METHODS.map((m, i) => <div className="form-check mb-1" key={m}><input className="form-check-input" type="radio" name={`method-${t.id}`} id={`m-${t.id}-${i}`} checked={method === m} onChange={() => setMethod(m)} /><label className="form-check-label" htmlFor={`m-${t.id}-${i}`}>{m}</label></div>)}
      <div className="form-check my-2"><input className="form-check-input" type="checkbox" id={`c-${t.id}`} checked={ok} onChange={(e) => setOk(e.target.checked)} /><label className="form-check-label small" htmlFor={`c-${t.id}`}>I understand the payment is held and only released to the traveler after I confirm receipt (or {AUTO_RELEASE_HOURS} hours after delivery).</label></div>
      <small className="text-secondary d-block mb-2">Demo only: the {method} screens are a practice simulation. No real money moves and no account is charged.</small>
      <div className="row g-2">
        <div className="col-5"><button type="button" className="btn btn-outline-dark w-100" aria-label="Back" title="Back" disabled={busy} onClick={onBack}><svg className="bi bi-md align-middle" aria-hidden="true"><use href="/instagram-icons/sprite.svg#bi-chevron-left" /></svg></button></div>
        <div className="col-7"><button type="button" className="btn btn-warning w-100 fw-bold text-nowrap" disabled={busy || !ok} onClick={() => (WALLETS.includes(method) ? onWallet(method) : onConfirm(method))}>{WALLETS.includes(method) ? 'Continue' : `Hold ${peso(t.agreedPrice)}`}</button></div>
      </div>
    </div>
  )
}

function TxCard({ t, actor, post, other, onChanged }) {
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [paying, setPaying] = useState(false); const [checkout, setCheckout] = useState(null); const [pay, setPay] = useState(null)
  const { buttons, note, canDispute } = formActions(t, actor)
  const tone = TX_TONE[t.transactionStatus] || 'warning'; const reached = REACHED[t.transactionStatus]
  useEffect(() => { let live = true; paymentService.getByTransaction(t.id, actor).then((p) => live && setPay(p)).catch(() => live && setPay(null)); return () => { live = false } }, [t.id, t.transactionStatus, t.paymentStatus, actor])
  const run = async (action, opts) => { setErr(''); setBusy(true); try { await transactionService.act(t.id, actor, action, opts); setPaying(false); onChanged() } catch (e) { setErr(e.message) } finally { setBusy(false) } }
  // Called by the mock checkout at the very end: records the (simulated) hold on the server and returns the payment record for the receipt.
  const payWallet = async (method) => {
    await transactionService.act(t.id, actor, 'pay', { method })
    const p = await paymentService.getByTransaction(t.id, actor).catch(() => null); onChanged(); return p
  }
  const dispute = () => window.confirm('Open a dispute? The payment stays held and an admin will decide whether to release or refund it.') && run('dispute')
  const click = (a) => (a === 'pay' ? setPaying(true) : run(a))
  return (
    <div className="pb-txcard my-2">
      {checkout && <MockCheckout method={checkout} amount={t.agreedPrice} item={t.itemDetails} traveler={other?.username || 'Traveler'} onPay={payWallet} onClose={() => { setCheckout(null); setPaying(false) }} />}
      <div className="d-flex justify-content-between align-items-center mb-2">
        <span className="pb-txcard-kicker">Transaction form</span>
        <span className={`badge rounded-pill bg-${tone} bg-opacity-25 text-${tone}`}>{TX_LABEL[t.transactionStatus] || t.transactionStatus}</span>
      </div>
      <div className="d-flex justify-content-between align-items-start gap-3">
        <h6 className="fw-bold text-black m-0">{t.itemDetails}{t.quantity > 1 ? ` ×${t.quantity}` : ''}</h6>
        <div className="pb-txcard-price">{peso(t.agreedPrice)}</div>
      </div>
      {reached != null && (
        <div className="pb-steps" role="img" aria-label={`Progress: ${TX_LABEL[t.transactionStatus]}`}>
          {STEPS.map((label, i) => <div key={label} className={`pb-step${i < reached ? ' on' : ''}${i === reached - 1 ? ' now' : ''}`}><i /><span>{label}</span></div>)}
        </div>
      )}
      <dl className="pb-txcard-rows">
        <dt>Pickup</dt><dd className="text-black">{t.pickup || post?.origin || '—'}</dd>
        <dt>Deliver</dt><dd className="text-black">{t.deliverTo || post?.destination || '—'}{t.deliverAt ? `, ${deliverWhen(t)}` : ''}</dd>
        {t.notes && <><dt>Notes</dt><dd className="text-black">{t.notes}</dd></>}
      </dl>
      <PaymentPanel pay={pay} t={t} actor={actor} />
      {t.transactionStatus === 'completed' && other && <RatePanel t={t} actor={actor} other={other} />}
      {note && <small className="text-secondary d-block mb-2">{note}</small>}
      {err && <div className="alert alert-danger py-1 my-2">{err}</div>}
      {paying ? <PayStep t={t} other={other} busy={busy} onBack={() => setPaying(false)} onConfirm={(method) => run('pay', { method })} onWallet={setCheckout} /> : buttons.length > 0 && (
        <div className="row g-2">
          {buttons.map(([a, label, cls]) => <div className={buttons.length > 1 ? 'col-6' : 'col-12'} key={a}><button className={`btn ${cls} w-100 fw-bold`} disabled={busy} onClick={() => click(a)}>{label}</button></div>)}
        </div>
      )}
      {canDispute && !paying && <button type="button" className="btn btn-link text-danger p-0 mt-2 small" disabled={busy} onClick={dispute}>Report a problem and open a dispute</button>}
    </div>
  )
}

export default function Conversation() {
  const actor = useActor(); const nav = useNavigate(); const [params] = useSearchParams()
  const otherId = params.get('with'); const postParam = params.get('post')
  const convId = actor && otherId ? conversationId(actor, otherId) : null
  const [state, setState] = useState(null); const [text, setText] = useState(''); const [sendErr, setSendErr] = useState('')
  const [formKey, setFormKey] = useState(0); const [formErr, setFormErr] = useState(''); const [reportMsg, setReportMsg] = useState(''); const [optErr, setOptErr] = useState('')
  const endRef = useRef(null); const closeRef = useRef(null); const formRef = useRef(null); const fileRef = useRef(null); const detailsCloseRef = useRef(null)
  const [pending, setPending] = useState(''); const [photoBusy, setPhotoBusy] = useState(false); const [photoErr, setPhotoErr] = useState(''); const [viewing, setViewing] = useState('')
  const presence = usePresence(otherId)

  const load = useCallback(async () => {
    if (!convId) return
    try {
      const [other, thread, txs, prefs, trips] = await Promise.all([userService.getById(otherId), messageService.getThread(actor, convId), transactionService.getBetween(actor, otherId), messageService.getPrefs(actor, convId), postService.getAll({ userId: otherId, type: 'trip' })])
      const postId = postParam || [...thread].reverse().find((m) => m.relatedId)?.relatedId
      let post = null; if (postId) { try { post = await postService.getById(postId) } catch { /* removed */ } }
      setState({ other, thread, txs: txs.filter((t) => t.transactionStatus !== 'cancelled'), prefs, post, isTraveler: trips.length > 0 })
    } catch (e) { setState({ error: e.message }) }
  }, [actor, otherId, convId, postParam])
  useEffect(() => { load() }, [load])
  useLive(load, { poll: 8000 })
  const count = state?.thread?.length
  useEffect(() => { endRef.current?.scrollIntoView?.({ block: 'end' }) }, [count, state?.txs?.length])
  // Messenger-style: the page is exactly the visible area, so when the keyboard opens the header stays put and the message box rides on top of the keyboard.
  useEffect(() => {
    const vv = window.visualViewport; const root = document.documentElement; let last = vv?.height || 0
    const fit = () => {
      if (!vv) return
      root.style.setProperty('--pb-vvh', vv.height + 'px'); root.style.setProperty('--pb-vvt', vv.offsetTop + 'px')
      if (vv.height < last) endRef.current?.scrollIntoView?.({ block: 'end' })
      last = vv.height
      if (window.scrollY) window.scrollTo(0, 0)
    }
    fit(); vv?.addEventListener('resize', fit); vv?.addEventListener('scroll', fit)
    document.body.classList.add('pb-chat-open')
    return () => { vv?.removeEventListener('resize', fit); vv?.removeEventListener('scroll', fit); root.style.removeProperty('--pb-vvh'); root.style.removeProperty('--pb-vvt'); document.body.classList.remove('pb-chat-open') }
  }, [])

  if (!otherId) return <Navigate to="/messages" replace />
  if (!state) return <div className="text-center text-secondary my-5">Loading chat…</div>
  if (state.error) return <div className="container text-center my-5"><p className="text-secondary">{state.error}</p><Link to="/messages" className="btn btn-warning fw-bold px-4" aria-label="Back to Messages" title="Back to Messages"><svg className="bi bi-md align-middle" aria-hidden="true"><use href="/instagram-icons/sprite.svg#bi-chevron-left" /></svg></Link></div>
  const { other, thread, txs, prefs, post } = state
  const lastTx = txs.at(-1)
  const items = [...thread.map((m) => ({ k: 'm', at: m.createdAt, m })), ...txs.map((t) => ({ k: 't', at: t.createdAt, t }))].sort((a, b) => a.at.localeCompare(b.at))
  const sendable = !prefs.blocked

  const send = async () => {
    if (!text.trim() || !sendable) return
    setSendErr(''); const body = text
    try { setText(''); await messageService.send(actor, otherId, body, post?.id || null); load() } catch (e) { setText(body); setSendErr(e.message) }
  }
  const pickPhoto = async (e) => {
    const f = e.target.files?.[0]; e.target.value = ''; if (!f) return
    setSendErr('')
    try { setPhotoErr(''); setPending(await readImage(f, 2048)) } catch (x) { setSendErr(x.message || 'Could not read that photo.') }
  }
  const sendPhoto = async (caption) => {
    setPhotoBusy(true); setPhotoErr('')
    try { await messageService.send(actor, otherId, caption, post?.id || null, pending); setPending(''); load() } catch (x) { setPhotoErr(x.message) }
    setPhotoBusy(false)
  }
  const submitForm = async (f) => {
    setFormErr('')
    try {
      await transactionService.createFromForm(actor, { otherId, item: f.item, quantity: f.quantity, price: f.price, pickupTown: f.pickupTown, pickupLandmark: f.pickupLandmark, deliverTown: f.deliverTown, deliverLandmark: f.deliverLandmark, date: f.date, slot: f.slot, notes: f.notes, postId: post?.id || null })
      setFormKey((k) => k + 1); closeRef.current?.click(); load()
    } catch (x) { setFormErr(x.message) }
  }
  // Bootstrap's data-bs-dismiss cancels a link's click before React Router can act on it, so close the panel ourselves, then go.
  const goProfile = (e) => {
    e.preventDefault(); const el = document.getElementById('conversationSetting'); const url = `/profile?user=${other.id}`
    let went = false; const go = () => { if (!went) { went = true; nav(url) } }
    if (el?.classList.contains('show')) { el.addEventListener('hidden.bs.offcanvas', go, { once: true }); detailsCloseRef.current?.click(); setTimeout(go, 700) } else go()
  }
  const setPref = async (patch) => { await messageService.setPref(actor, convId, patch); load() }
  const report = async (e) => {
    e.preventDefault(); setOptErr(''); const f = new FormData(e.currentTarget); const reason = REASONS.find((r) => r[0] === f.get('reportReason'))?.[1]; const more = (f.get('reportDetails') || '').toString().trim()
    try { await reportService.create(actor, { targetId: otherId, targetType: 'user', reason: `${reason}${more ? `: ${more}` : ''}` }); e.currentTarget.reset(); setReportMsg('Report sent. Our team will review it.') } catch (x) { setOptErr(x.message) }
  }
  const block = async () => { setOptErr(''); try { await (prefs.blockedByMe ? messageService.unblock(actor, otherId) : messageService.block(actor, otherId)); if (!prefs.blockedByMe) { nav('/messages'); return } load() } catch (x) { setOptErr(x.message) } }
  const del = async () => { await messageService.clear(actor, convId); nav('/messages') }
  const role = state.isTraveler ? 'Traveler' : 'Requester'

  return (
    <>
<div className="pb-chat">
<nav className="navbar navbar-expand-lg bg-white text-black flex-shrink-0 pb-chat-head" style={{borderBottom:'2px solid rgba(128, 128, 128, 0.13)'}}>
  <div className="container">
    <div className="d-flex flex-row gap-2">
      <div className="d-flex align-items-center justify-content-center"><Link to="/messages" aria-label="Back"><svg className="bi bi-md align-middle text-secondary"><use href="/instagram-icons/sprite.svg#bi-chevron-left" /></svg></Link></div>
      <Link to={`/profile?user=${other.id}`} aria-label={`View ${other.username} profile`} className="text-decoration-none flex-shrink-0"><Avatar user={other} /></Link>
      <div className="d-flex justify-content-between align-items-center w-100">
        <div className="d-flex flex-column">
          <p className="text-black fw-bold m-0"><Link to={`/profile?user=${other.id}`} className="text-black text-decoration-none">{other.username}</Link>{other.verified && <VerifiedBadge />}</p>
          <p className="m-0 text-secondary">{role}. {presence}</p>
        </div>
      </div>
    </div>
    <ul className="navbar-nav"><div className="d-flex flex-row"><li className="nav-item px-2">
      <a type="button" data-bs-target="#conversationSetting" data-bs-toggle="offcanvas" className="nav-link text-black" aria-label="Chat details"><svg className="bi bi-md align-middle"><use href="/instagram-icons/sprite.svg#bi-three-dots-vertical" /></svg></a>
    </li></div></ul>
  </div>
</nav>
<div className="pb-chat-body">
  <div className="container p-0">
    <div className="p-2">
      {post && (
        <div className="bg-warning bg-opacity-10 rounded-3 p-2 my-2 d-flex justify-content-between gap-2">
          <small className="text-secondary fw-bold flex-shrink-0">About this post</small>
          <small className="text-black text-truncate">{post.type === 'request' ? post.title : `${post.origin} to ${post.destination}`}</small>
        </div>
      )}
      {items.length === 0 && <p className="text-center text-secondary my-5">No messages yet. Say hi to {other.username}.</p>}
      {items.map((it) => it.k === 't' ? <TxCard key={it.t.id} t={it.t} actor={actor} post={post} other={other} onChanged={load} /> : it.m.senderId === actor ? (
        <div key={it.m.id} className="d-flex flex-row gap-2 align-items-center my-2 justify-content-end">
          <div className="bg-warning text-black bg-opacity-25 rounded-3 overflow-hidden" style={{maxWidth:'75%', padding: it.m.image && !it.m.content ? 0 : '.5rem'}}>{it.m.image && <ChatImage src={it.m.image} onOpen={setViewing} />}{it.m.content && <p className="m-0" style={{overflowWrap:'anywhere',whiteSpace:'pre-wrap', marginTop: it.m.image ? '.4rem !important' : 0}}>{it.m.content}</p>}</div>
        </div>
      ) : (
        <div key={it.m.id} className="d-flex flex-row gap-2 align-items-center my-2">
          <Avatar user={other} />
          <div className="bg-secondary bg-opacity-10 rounded-3 overflow-hidden" style={{maxWidth:'75%', padding: it.m.image && !it.m.content ? 0 : '.5rem'}}>{it.m.image && <ChatImage src={it.m.image} onOpen={setViewing} />}{it.m.content && <p className="m-0" style={{overflowWrap:'anywhere',whiteSpace:'pre-wrap', marginTop: it.m.image ? '.4rem !important' : 0}}>{it.m.content}</p>}</div>
        </div>
      ))}
      {txs.length > 0 && <div className="d-flex align-items-center justify-content-center my-2"><small className="text-secondary text-center">Payment starts after both of you approve and is held until receipt is confirmed.</small></div>}
      <div ref={endRef} />
    </div>
  </div>
  <div className="offcanvas offcanvas-bottom rounded-top-4 px-2 py-2" style={{ height: 'min(85dvh, 640px)' }} tabIndex="-1" id="TransactionForm">
    <div className="offcanvas-header py-0">
      <div className="d-flex flex-row justify-content-between"><div className="d-flex flex-column"><h4 className="text-start">Create transaction form</h4><small className="text-secondary">Fill what you agreed on. Both of you must approve.</small></div></div>
      <button className="btn btn-close" data-bs-dismiss="offcanvas" ref={closeRef} aria-label="Close"></button>
    </div>
    <div className="offcanvas-body d-flex flex-column pt-2" style={{ minHeight: 0 }}>
      <TransactionWizard key={`${formKey}-${post?.id || 0}`} post={post} error={formErr} onSubmit={submitForm} />
    </div>
  </div>
  <div className="offcanvas offcanvas-end" tabIndex="-1" id="conversationSetting" aria-labelledby="conversationSettingLabel">
    <div className="offcanvas-header border-bottom"><h5 className="offcanvas-title fw-bold" id="conversationSettingLabel">Chat details</h5><button type="button" className="btn btn-close" data-bs-dismiss="offcanvas" aria-label="Close" ref={detailsCloseRef}></button></div>
    <div className="offcanvas-body p-0">
      <div className="d-flex flex-column align-items-center text-center p-3 pb-2">
        <Avatar user={other} size={70} cls="h2" />
        <h6 className="fw-bold m-0 mt-2">{other.username}</h6>
        {other.verified ? <div style={{ color: 'var(--gh-blue)' }}><VerifiedBadge className="me-1" /><small>Verified {role}</small></div> : <div className="text-secondary"><small>{role}</small></div>}
        <small className="text-secondary">{other.location ? `${other.location}. ` : ''}{presence}</small>
      </div>
      {lastTx && (
        <div className="bg-warning bg-opacity-10 p-2 mx-3 mb-3 rounded-4">
          <div className="d-flex justify-content-between"><small className="text-secondary m-0 fw-bold">Shared form</small><span className="badge rounded-pill bg-warning bg-opacity-25 text-warning">{TX_LABEL[lastTx.transactionStatus]}</span></div>
          <p className="text-black fw-bold m-0">{lastTx.itemDetails}</p>
          <small className="text-dark-emphasis">{lastTx.pickup || post?.origin} to {lastTx.deliverTo || post?.destination}. {peso(lastTx.agreedPrice)}</small>
        </div>
      )}
      <div id="chatOptions">
        <div className="list-group list-group-flush border-top">
          <Link to={`/profile?user=${other.id}`} onClick={goProfile} className="list-group-item list-group-item-action d-flex align-items-center gap-3 py-3">
            <svg className="bi bi-md align-middle text-secondary flex-shrink-0"><use href="/instagram-icons/sprite.svg#bi-person" /></svg>
            <div className="d-flex flex-column"><span className="text-black">View profile</span><small className="text-secondary">Ratings, trips and reviews</small></div>
          </Link>
          <div className="list-group-item d-flex align-items-center gap-3 py-3">
            <svg className="bi bi-md align-middle text-secondary flex-shrink-0"><use href="/instagram-icons/sprite.svg#bi-bell-slash" /></svg>
            <label className="d-flex flex-column flex-grow-1" htmlFor="muteChat"><span className="text-black">Mute notifications</span><small className="text-secondary">Stop alerts from this chat</small></label>
            <div className="form-check form-switch m-0"><input className="form-check-input" type="checkbox" role="switch" id="muteChat" name="muteChat" checked={!!prefs.muted} onChange={(e) => setPref({ muted: e.target.checked })} /></div>
          </div>
          <div className="list-group-item d-flex align-items-center gap-3 py-3">
            <svg className="bi bi-md align-middle text-secondary flex-shrink-0"><use href="/instagram-icons/sprite.svg#bi-bookmark" /></svg>
            <label className="d-flex flex-column flex-grow-1" htmlFor="pinChat"><span className="text-black">Pin conversation</span><small className="text-secondary">Keep it at the top of Messages</small></label>
            <div className="form-check form-switch m-0"><input className="form-check-input" type="checkbox" role="switch" id="pinChat" name="pinChat" checked={!!prefs.pinned} onChange={(e) => setPref({ pinned: e.target.checked })} /></div>
          </div>
          <button type="button" className="list-group-item list-group-item-action d-flex align-items-center gap-3 py-3" data-bs-toggle="collapse" data-bs-target="#reportUser">
            <svg className="bi bi-md align-middle text-secondary flex-shrink-0"><use href="/instagram-icons/sprite.svg#bi-flag" /></svg>
            <div className="d-flex flex-column align-items-start text-start"><span className="text-black">Report</span><small className="text-secondary">Scam, rude messages or payment outside Pasabuy</small></div>
          </button>
        </div>
        <div className="collapse" id="reportUser" data-bs-parent="#chatOptions">
          <form className="p-3 pb-subpanel" onSubmit={report}>
            <p className="fw-bold mb-2">What happened?</p>
            {REASONS.map(([v, label], i) => <div className="form-check mb-1" key={v}><input className="form-check-input" type="radio" name="reportReason" id={`reason${i}`} defaultValue={v} required={i === 0} /><label className="form-check-label" htmlFor={`reason${i}`}>{label}</label></div>)}
            <label htmlFor="reportDetails" className="form-label mt-2 mb-1"><small className="text-secondary">More details (optional)</small></label>
            <textarea className="form-control mb-2" id="reportDetails" name="reportDetails" rows="3" placeholder="Tell us what happened"></textarea>
            {reportMsg && <div className="alert alert-success py-1">{reportMsg}</div>}
            <button type="submit" className="btn btn-danger w-100 fw-bold">Send report</button>
          </form>
        </div>
        <div className="list-group list-group-flush">
          <button type="button" className="list-group-item list-group-item-action d-flex align-items-center gap-3 py-3" data-bs-toggle="collapse" data-bs-target="#blockUser">
            <svg className="bi bi-md align-middle text-secondary flex-shrink-0"><use href="/instagram-icons/sprite.svg#bi-slash-circle" /></svg>
            <div className="d-flex flex-column align-items-start text-start"><span className="text-black">{prefs.blockedByMe ? 'Unblock' : 'Block'} {other.username}</span><small className="text-secondary">{prefs.blockedByMe ? 'They will be able to message you again' : "They won't be able to message you"}</small></div>
          </button>
        </div>
        <div className="collapse" id="blockUser" data-bs-parent="#chatOptions">
          <div className="p-3 pb-subpanel">
            <p className="fw-bold mb-1">{prefs.blockedByMe ? 'Unblock' : 'Block'} {other.username}?</p>
            <small className="text-secondary d-block mb-2">You can't block while a payment is held for an active transaction.</small>
            {optErr && <div className="alert alert-danger py-1">{optErr}</div>}
            <div className="row g-2">
              <div className="col-6"><button type="button" className="btn btn-outline-dark w-100" data-bs-toggle="collapse" data-bs-target="#blockUser">Cancel</button></div>
              <div className="col-6"><button type="button" className="btn btn-danger w-100 fw-bold" onClick={block}>{prefs.blockedByMe ? 'Unblock' : 'Block'}</button></div>
            </div>
          </div>
        </div>
        <div className="list-group list-group-flush">
          <button type="button" className="list-group-item list-group-item-action d-flex align-items-center gap-3 py-3" data-bs-toggle="collapse" data-bs-target="#deleteChat">
            <svg className="bi bi-md align-middle text-secondary flex-shrink-0"><use href="/instagram-icons/sprite.svg#bi-trash" /></svg>
            <div className="d-flex flex-column align-items-start text-start"><span className="text-black">Delete conversation</span><small className="text-secondary">Removes the chat from your list</small></div>
          </button>
        </div>
        <div className="collapse" id="deleteChat" data-bs-parent="#chatOptions">
          <div className="p-3 pb-subpanel">
            <p className="fw-bold mb-1">Delete this conversation?</p>
            <small className="text-secondary d-block mb-2">Your transaction form stays in Activity.</small>
            <div className="row g-2">
              <div className="col-6"><button type="button" className="btn btn-outline-dark w-100" data-bs-toggle="collapse" data-bs-target="#deleteChat">Cancel</button></div>
              <div className="col-6"><button type="button" className="btn btn-danger w-100 fw-bold" onClick={del}>Delete</button></div>
            </div>
          </div>
        </div>
      </div>
      <div className="d-flex align-items-start gap-2 text-secondary p-3">
        <svg className="bi bi-sm align-middle flex-shrink-0 mt-1"><use href="/instagram-icons/sprite.svg#bi-shield-check" /></svg>
        <small>Keep chats and payment in Pasabuy. We can protect deals and transactions made here.</small>
      </div>
    </div>
  </div>
</div>
  <nav className="navbar navbar-expand-lg bg-white flex-shrink-0 py-2 pb-chat-foot" style={{borderTop:'2px solid rgba(128, 128, 128, 0.13)'}}>
    <div className="container d-flex flex-column align-items-center justify-content-center">
      {sendErr && <small className="text-danger mb-1">{sendErr}</small>}
      {!sendable && <small className="text-secondary mb-1">You can't message this user.</small>}
      <ul className="navbar-nav w-100"><div className="d-flex w-100 align-items-center gap-2">
        <li className="nav-item bg-warning bg-opacity-25 rounded-circle flex-shrink-0" style={{width:'40px',height:'40px'}}>
          <button type="button" aria-label="Create transaction form" className="nav-link text-warning d-flex flex-column justify-content-center align-items-center bg-transparent border-0 w-100 h-100" data-bs-toggle="offcanvas" data-bs-target="#TransactionForm"><svg className="bi bi-md align-middle"><use href="/instagram-icons/sprite.svg#bi-plus-circle" /></svg></button>
        </li>
        <li className="nav-item bg-warning bg-opacity-25 rounded-circle flex-shrink-0" style={{width:'40px',height:'40px'}}>
          <button type="button" aria-label="Send a photo" className="nav-link text-warning d-flex flex-column justify-content-center align-items-center bg-transparent border-0 w-100 h-100" disabled={!sendable} onClick={() => fileRef.current?.click()}><svg className="bi bi-md align-middle"><use href="/instagram-icons/sprite.svg#bi-image" /></svg></button>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={pickPhoto} />
        </li>
        <div className="flex-grow-1" style={{minWidth:0}}><input type="text" placeholder="Message" className="form-control rounded-5 w-100" style={{minWidth:0}} value={text} disabled={!sendable} maxLength={1000} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && (e.preventDefault(), send())} /></div>
        <li className="nav-item bg-warning rounded-circle flex-shrink-0" style={{width:'40px',height:'40px'}}>
          <button type="button" aria-label="Send" className="nav-link text-black d-flex flex-column justify-content-center align-items-center bg-transparent border-0 w-100 h-100" disabled={!sendable} onClick={send}><svg className="bi bi-md align-middle"><use href="/instagram-icons/sprite.svg#bi-send" /></svg></button>
        </li>
      </div></ul>
    </div>
  </nav>
{pending && <PhotoPreview src={pending} busy={photoBusy} error={photoErr} onSend={sendPhoto} onCancel={() => setPending('')} />}
{viewing && <PhotoViewer src={viewing} name={`pasabuy-${other.username}`} onClose={() => setViewing('')} />}
</div>
    </>
  )
}
