import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import AdminSheet from '../../components/AdminSheet.jsx'
import ReasonDialog from '../../components/ReasonDialog.jsx'
import { Empty, Pill, SearchBox, when } from '../../components/AdminBits.jsx'
import useLive from '../../hooks/useLive.js'
import { adminService } from '../../services/index.js'
import { peso } from '../../utils/format.js'
import '../../styles/feedfilter.css'

const STAGES = [['held', 'Held'], ['pending_release', 'Pending release'], ['released', 'Released'], ['disputed', 'Disputed'], ['refunded', 'Refunded']]
const HINT = { held: 'Paid and waiting for delivery', pending_release: 'Delivered, waiting for the requester to confirm (or the 48 h auto-release)', released: 'Paid out to the traveler', disputed: 'Frozen until an admin rules', refunded: 'Returned to the requester' }

function PaymentSheet({ p, onClose, onChanged }) {
  const nav = useNavigate(); const [dialog, setDialog] = useState(null)
  const rule = (outcome) => setDialog(outcome)
  return (
    <>
      <AdminSheet title={p.item || 'Payment'} sub={`${p.reference} · ${peso(p.amount)}`} onClose={onClose}
        footer={p.stage === 'disputed' && <><button type="button" className="ad-btn primary grow" onClick={() => rule('release')}>Release to traveler</button><button type="button" className="ad-btn soft-danger grow" onClick={() => rule('refund')}>Refund requester</button></>}>
        <div className="ad-sec">
          <div className="d-flex justify-content-between align-items-center mb-2"><Pill s={p.stage} /><span className="ad-note">{HINT[p.stage]}</span></div>
          <dl className="ad-kv">
            <dt>Requester</dt><dd><button type="button" className="btn btn-link p-0 text-decoration-none" onClick={() => nav(`/admin/users?user=${p.requester.id}`)}>@{p.requester.username}</button></dd>
            <dt>Traveler</dt><dd><button type="button" className="btn btn-link p-0 text-decoration-none" onClick={() => nav(`/admin/users?user=${p.traveler.id}`)}>@{p.traveler.username}</button></dd>
            <dt>Amount</dt><dd>{peso(p.amount)} via {p.method}</dd><dt>Held on</dt><dd>{when(p.heldAt, true)}</dd>
            {p.autoReleaseAt && p.stage === 'pending_release' && <><dt>Auto-release</dt><dd>{when(p.autoReleaseAt, true)}</dd></>}
            {p.releasedAt && <><dt>Released</dt><dd>{when(p.releasedAt, true)}</dd></>}{p.refundedAt && <><dt>Refunded</dt><dd>{when(p.refundedAt, true)}</dd></>}
          </dl>
        </div>
        <div className="ad-sec">
          <p className="ad-sub">The deal</p>
          <dl className="ad-kv"><dt>Item</dt><dd>{p.item}{p.quantity > 1 ? ` ×${p.quantity}` : ''}</dd><dt>Pickup</dt><dd>{p.pickup || '—'}</dd><dt>Deliver to</dt><dd>{p.deliverTo || '—'}{p.deliverAt ? `, ${p.deliverAt}` : ''}</dd>{p.notes && <><dt>Notes</dt><dd>{p.notes}</dd></>}<dt>Deal status</dt><dd><Pill s={p.txStatus} /></dd></dl>
        </div>
        <div className="ad-sec">
          <p className="ad-sub">Payment history</p>
          <ul className="ad-tl">{p.events.length === 0 ? <li>No events.</li> : p.events.map((e, i) => <li key={i}>{e.note || e.type}<small>{when(e.at, true)}</small></li>)}</ul>
        </div>
        <p className="ad-note">Payment holds are simulated. No real money is held or moved.</p>
      </AdminSheet>
      {dialog && <ReasonDialog title={dialog === 'release' ? `Release ${peso(p.amount)} to @${p.traveler.username}?` : `Refund ${peso(p.amount)} to @${p.requester.username}?`} hint="Both people are told the outcome. Your reason is saved in the payment history and the activity log."
        confirm={dialog === 'release' ? 'Release' : 'Refund'} danger={dialog === 'refund'} onClose={() => setDialog(null)}
        onConfirm={async (reason) => { await adminService.resolveDispute(p.transactionId, dialog, reason); setDialog(null); onChanged(); onClose() }} />}
    </>
  )
}

// Tab 3: oversee the money. Held -> pending release -> released, with disputes and refunds on the side.
export default function AdminPayments() {
  const [params, setParams] = useSearchParams(); const view = STAGES.some(([k]) => k === params.get('view')) ? params.get('view') : 'held'
  const [data, setData] = useState(null); const [err, setErr] = useState(''); const [q, setQ] = useState(''); const [open, setOpen] = useState(null)
  const load = useCallback(async () => { try { setData(await adminService.paymentsOverview()); setErr('') } catch (e) { setErr(e.message) } }, [])
  useEffect(() => { load() }, [load]); useLive(load, { poll: 30000 })
  const rows = useMemo(() => {
    const m = q.trim().toLowerCase()
    return (data?.items || []).filter((p) => p.stage === view && (!m || `${p.reference} ${p.item} ${p.requester.username} ${p.traveler.username}`.toLowerCase().includes(m)))
  }, [data, view, q])
  const s = data?.summary

  return (
    <div className="ad-page">
      <div className="ad-head"><h4>Payments</h4><span className="ad-note">Simulated holds</span></div>
      {err && <div className="ad-error" role="alert">{err}</div>}
      {s && (
        <div className="ad-grid ad-kpis">
          <div className="ad-card ad-kpi"><div className="l">Held</div><div className="v">{peso(s.held.amount)}</div><div className="s">{s.held.count} waiting for delivery</div></div>
          <div className="ad-card ad-kpi"><div className="l">Pending release</div><div className="v">{peso(s.pending_release.amount)}</div><div className="s">{s.pending_release.count} delivered</div></div>
          <div className="ad-card ad-kpi"><div className="l">Released</div><div className="v">{peso(s.released.amount)}</div><div className="s">{s.released.count} paid out</div></div>
          <div className="ad-card ad-kpi"><div className="l">Disputed</div><div className="v">{peso(s.disputed.amount)}</div><div className="s">{s.disputed.count} to rule on</div></div>
        </div>
      )}
      <div className="ad-chips" role="tablist" aria-label="Payment stages">
        {STAGES.map(([k, label]) => <button key={k} type="button" role="tab" aria-selected={view === k} className={`pb-filter${view === k ? ' on' : ''}`} onClick={() => setParams({ view: k }, { replace: true })}>{label}{s ? ` (${s[k].count})` : ''}</button>)}
      </div>
      <SearchBox placeholder="Search reference, item or username" label="Search payments" value={q} onChange={(e) => setQ(e.target.value)} />
      {rows.length === 0 ? <Empty emoji={data ? '🛍️' : undefined}>{data ? 'Nothing in this stage.' : 'Loading…'}</Empty> : (
        <div className="ad-list">
          {rows.map((p) => (
            <button type="button" className="ad-row" key={p.id} onClick={() => setOpen(p)}>
              <div className="ad-main"><div className="ad-t">{p.item || p.reference}</div><div className="ad-s">@{p.requester.username} → @{p.traveler.username} · {when(p.heldAt)}</div></div>
              <div className="ad-meta"><b>{peso(p.amount)}</b>{p.method}</div>
            </button>
          ))}
        </div>
      )}
      {open && <PaymentSheet p={open} onClose={() => setOpen(null)} onChanged={load} />}
    </div>
  )
}
