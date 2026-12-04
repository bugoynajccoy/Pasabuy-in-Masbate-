import { useCallback, useEffect, useState } from 'react'
import AdminSheet from './AdminSheet.jsx'
import ReasonDialog from './ReasonDialog.jsx'
import { Avatar, Pill, when } from './AdminBits.jsx'
import { adminService, reportService, verificationService } from '../services/index.js'
import { peso, timeAgo } from '../utils/format.js'

const Stat = ({ k, v }) => <div><b>{v}</b>{k}</div>

// Everything about one person in one place: details, ID record (photos only on request, and every view is logged), deals done, reports against them.
export default function AdminUserSheet({ id, onClose, onChanged }) {
  const [d, setD] = useState(null); const [err, setErr] = useState(''); const [photos, setPhotos] = useState(null); const [busy, setBusy] = useState(false)
  const [dialog, setDialog] = useState(null); const [allTx, setAllTx] = useState(false); const [finalName, setFinalName] = useState('')
  const load = useCallback(async () => { try { const x = await adminService.userDetail(id); setD(x); setErr(''); setFinalName((n) => n || x.verification?.nameOnId || '') } catch (e) { setErr(e.message) } }, [id])
  useEffect(() => { load() }, [load])
  const done = async () => { setDialog(null); await load(); onChanged?.() }
  const showId = async () => { setBusy(true); setErr(''); try { setPhotos(await adminService.viewIdPhotos(d.verification.id)) } catch (e) { setErr(e.message); load() } finally { setBusy(false) } }
  const approve = async () => { setBusy(true); setErr(''); try { await verificationService.approve(d.verification.id, null, finalName.trim()); setPhotos(null); await done() } catch (e) { setErr(e.message) } finally { setBusy(false) } }

  const u = d?.user; const v = d?.verification; const suspended = u?.accountStatus === 'suspended'
  const completed = d ? d.transactions.filter((t) => t.status === 'completed').length : 0
  const openReports = d ? d.reports.filter((r) => r.status === 'open').length : 0
  const tx = d ? (allTx ? d.transactions : d.transactions.slice(0, 5)) : []

  return (
    <>
      <AdminSheet title={u ? u.name || u.username : 'User'} sub={u && `@${u.username}`} lead={u && <Avatar user={u} size={42} />} onClose={onClose}
        footer={u && (suspended
          ? <button type="button" className="ad-btn primary grow" onClick={() => setDialog('reactivate')}>Reactivate account</button>
          : <button type="button" className="ad-btn soft-danger grow" onClick={() => setDialog('suspend')}>Suspend account</button>)}>
        {err && <div className="ad-error" role="alert">{err}</div>}
        {!d && !err && <div className="ad-empty">Loading…</div>}
        {d && (
          <>
            <div className="ad-sec">
              <div className="d-flex flex-wrap gap-2 mb-3">
                {u.verified && <Pill s="verified" />}{suspended && <Pill s="suspended" />}{!u.verified && <Pill s="pending" label="Not verified" />}
                <span className="badge rounded-pill bg-secondary bg-opacity-25 text-secondary">{u.userType || 'User'}</span>
              </div>
              <dl className="ad-kv">
                <dt>Email</dt><dd>{u.email || '—'}</dd><dt>Mobile</dt><dd>{u.phone || '—'}</dd><dt>Location</dt><dd>{u.location || '—'}</dd>
                <dt>Joined</dt><dd>{when(u.createdAt)}</dd><dt>Last seen</dt><dd>{u.lastSeenAt ? timeAgo(u.lastSeenAt) : 'Never'}</dd>
              </dl>
            </div>

            <div className="ad-sec ad-stats">
              <Stat k="Deals" v={d.transactions.length} /><Stat k="Completed" v={completed} />
              <Stat k="Rating" v={d.reviews ? `${d.rating}★` : '—'} /><Stat k="Open reports" v={openReports} />
            </div>

            <div className="ad-sec">
              <p className="ad-sub">ID verification</p>
              {!v ? <div className="ad-note">No ID submitted yet.</div> : (
                <>
                  <div className="d-flex justify-content-between align-items-center mb-2"><span className="fw-bold">{v.idType}</span><Pill s={v.status} /></div>
                  <dl className="ad-kv mb-2"><dt>Name on ID</dt><dd>{v.nameOnId}</dd><dt>Submitted</dt><dd>{when(v.createdAt)}</dd>{v.reviewedAt && <><dt>Decided</dt><dd>{when(v.reviewedAt)}</dd></>}{v.reason && <><dt>Reason</dt><dd>{v.reason}</dd></>}</dl>
                  {v.hasImages && !photos && (
                    <>
                      <button type="button" className="ad-btn" onClick={showId} disabled={busy}>{busy ? 'Opening…' : 'Show ID photos'}</button>
                      <div className="ad-note mt-1">Opening the photos is written to the activity log.</div>
                    </>
                  )}
                  {photos && (
                    <>
                      <div className="ad-note mb-2">This view was recorded in the activity log.</div>
                      <div className="mb-2"><div className="ad-note">ID</div><img className="ad-img" src={photos.idImage} alt="Submitted ID" /></div>
                      <div className="mb-2"><div className="ad-note">Selfie with ID</div><img className="ad-img" src={photos.selfieImage} alt="Selfie holding the ID" /></div>
                      <ul className="ad-note ps-3"><li>Name on the ID matches the account</li><li>Face in the selfie matches the ID photo</li><li>ID is not expired and is readable</li></ul>
                      <label className="ad-note" htmlFor="ad-final">Name to put on the verified account</label>
                      <div className="ad-dialog p-0 shadow-none bg-transparent"><input id="ad-final" type="text" maxLength={100} value={finalName} onChange={(e) => setFinalName(e.target.value)} /></div>
                      <div className="d-flex gap-2"><button type="button" className="ad-btn primary grow" onClick={approve} disabled={busy || finalName.trim().length < 2}>Approve ID</button><button type="button" className="ad-btn soft-danger grow" onClick={() => setDialog('reject')} disabled={busy}>Reject</button></div>
                    </>
                  )}
                  {!v.hasImages && v.status !== 'pending' && <div className="ad-note">ID photos are deleted as soon as a decision is made, so only this record is kept.</div>}
                </>
              )}
            </div>

            <div className="ad-sec">
              <p className="ad-sub">Transactions done ({d.transactions.length})</p>
              {tx.length === 0 ? <div className="ad-note">No transactions yet.</div> : (
                <div className="ad-list">
                  {tx.map((t) => (
                    <div className="ad-row" key={t.id}>
                      <div className="ad-main"><div className="ad-t">{t.item}</div><div className="ad-s">{t.role} · with @{t.withUser} · {when(t.createdAt)}</div></div>
                      <div className="ad-meta"><b>{peso(t.amount)}</b><Pill s={t.status} /></div>
                    </div>
                  ))}
                  {d.transactions.length > 5 && <button type="button" className="ad-btn sm align-self-start mt-1" onClick={() => setAllTx(!allTx)}>{allTx ? 'Show fewer' : `Show all ${d.transactions.length}`}</button>}
                </div>
              )}
            </div>

            <div className="ad-sec">
              <p className="ad-sub">Reports against this user ({d.reports.length})</p>
              {d.reports.length === 0 ? <div className="ad-note">No reports. Reports never suspend an account on their own: you review them first.</div> : d.reports.map((r) => (
                <div className="ad-card mb-2" key={r.id}>
                  <div className="d-flex justify-content-between align-items-start gap-2"><div className="small">{r.reason}</div><Pill s={r.status} /></div>
                  <div className="ad-note mt-1">by @{r.reporter || 'unknown'} · {when(r.createdAt)}</div>
                  {r.decision && <div className="ad-note mt-1">Decision: {r.decision}</div>}
                  {r.status === 'open' && <div className="d-flex gap-2 mt-2"><button type="button" className="ad-btn sm" onClick={() => setDialog({ report: r, status: 'resolved' })}>Resolve</button><button type="button" className="ad-btn sm" onClick={() => setDialog({ report: r, status: 'dismissed' })}>Dismiss</button></div>}
                </div>
              ))}
            </div>
          </>
        )}
      </AdminSheet>

      {dialog === 'suspend' && <ReasonDialog title={`Suspend @${u.username}?`} hint="They will not be able to use the account. The reason is written to the activity log." confirm="Suspend" danger onClose={() => setDialog(null)} onConfirm={async (r) => { await adminService.setSuspended(id, true, r); await done() }} />}
      {dialog === 'reactivate' && <ReasonDialog title={`Reactivate @${u.username}?`} label="Note" min={0} confirm="Reactivate" onClose={() => setDialog(null)} onConfirm={async (r) => { await adminService.setSuspended(id, false, r); await done() }} />}
      {dialog === 'reject' && <ReasonDialog title="Reject this ID?" hint="The user sees this reason, so they know what to fix." label="Reason" input="input" confirm="Reject" danger onClose={() => setDialog(null)} onConfirm={async (r) => { await verificationService.reject(v.id, null, r); setPhotos(null); await done() }} />}
      {dialog?.report && <ReasonDialog title={dialog.status === 'resolved' ? 'Resolve this report' : 'Dismiss this report'} label="Your decision" hint="Write what you checked and what you decided." confirm={dialog.status === 'resolved' ? 'Resolve' : 'Dismiss'} onClose={() => setDialog(null)} onConfirm={async (r) => { await reportService.resolve(dialog.report.id, null, r, dialog.status); await done() }} />}
    </>
  )
}
