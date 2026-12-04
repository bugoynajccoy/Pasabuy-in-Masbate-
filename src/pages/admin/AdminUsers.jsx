import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import AdminUserSheet from '../../components/AdminUserSheet.jsx'
import ReasonDialog from '../../components/ReasonDialog.jsx'
import { Avatar, Empty, Pill, SearchBox, when } from '../../components/AdminBits.jsx'
import useLive from '../../hooks/useLive.js'
import { adminService, reportService } from '../../services/index.js'
import '../../styles/feedfilter.css'

const VIEWS = [['all', 'All'], ['active', 'Most active'], ['reported', 'Most reported'], ['verified', 'Verified'], ['unverified', 'Unverified'], ['suspended', 'Suspended'], ['posts', 'Reported posts']]
const byName = (u) => `${u.name} ${u.username} ${u.email || ''} ${u.phone || ''}`.toLowerCase()

// Tab 2: monitor people. Tap anyone to see their details, ID, deals and reports, and to act on them.
export default function AdminUsers() {
  const [params, setParams] = useSearchParams(); const view = VIEWS.some(([k]) => k === params.get('view')) ? params.get('view') : 'all'; const openId = params.get('user')
  const [users, setUsers] = useState([]); const [reports, setReports] = useState([]); const [err, setErr] = useState(''); const [q, setQ] = useState(''); const [dialog, setDialog] = useState(null)
  const load = useCallback(async () => {
    try { const [u, r] = await Promise.all([adminService.getAllUsers(), reportService.getAll()]); setUsers(u); setReports(r); setErr('') } catch (e) { setErr(e.message) }
  }, [])
  useEffect(() => { load() }, [load]); useLive(load, { poll: 30000 })
  const set = (patch) => setParams((p) => { const n = new URLSearchParams(p); Object.entries(patch).forEach(([k, v]) => (v ? n.set(k, v) : n.delete(k))); return n }, { replace: true })

  const list = useMemo(() => {
    const m = q.trim().toLowerCase(); let rows = users.filter((u) => !m || byName(u).includes(m))
    if (view === 'active') rows = rows.filter((u) => u.deals > 0).sort((a, b) => b.recentDeals - a.recentDeals || b.deals - a.deals)
    else if (view === 'reported') rows = rows.filter((u) => u.reportsTotal > 0).sort((a, b) => b.reportsOpen - a.reportsOpen || b.reportsTotal - a.reportsTotal)
    else if (view === 'verified') rows = rows.filter((u) => u.verified)
    else if (view === 'unverified') rows = rows.filter((u) => !u.verified).sort((a, b) => Number(b.pendingId) - Number(a.pendingId))
    else if (view === 'suspended') rows = rows.filter((u) => u.accountStatus === 'suspended')
    return rows
  }, [users, view, q])
  const postReports = useMemo(() => reports.filter((r) => r.targetType === 'post' && r.status === 'open' && (!q || `${r.targetLabel} ${r.reason}`.toLowerCase().includes(q.trim().toLowerCase()))), [reports, q])

  const meta = (u) => {
    if (view === 'active') return <><b>{u.recentDeals}</b>deal{u.recentDeals === 1 ? '' : 's'} in 30 days</>
    if (view === 'reported') return <><b>{u.reportsOpen} open</b>{u.reportsTotal} total</>
    if (view === 'unverified') return u.pendingId ? <Pill s="pending" label="ID waiting" /> : 'No ID yet'
    return u.rating ? <><b>{u.rating}★</b>{u.deals} deal{u.deals === 1 ? '' : 's'}</> : <>{u.deals} deal{u.deals === 1 ? '' : 's'}</>
  }

  return (
    <div className="ad-page">
      <div className="ad-head"><h4>Users</h4><span className="ad-note">{view === 'posts' ? `${postReports.length} reported` : `${list.length} of ${users.length}`}</span></div>
      {err && <div className="ad-error" role="alert">{err}</div>}
      <div className="ad-chips" role="tablist" aria-label="User views">
        {VIEWS.map(([k, label]) => <button key={k} type="button" role="tab" aria-selected={view === k} className={`pb-filter${view === k ? ' on' : ''}`} onClick={() => set({ view: k === 'all' ? '' : k })}>{label}</button>)}
      </div>
      <SearchBox placeholder={view === 'posts' ? 'Search reported posts' : 'Search name, username, email or phone'} label="Search" value={q} onChange={(e) => setQ(e.target.value)} />

      {view === 'posts' ? (
        postReports.length === 0 ? <Empty emoji="🎉">No reported posts waiting.</Empty> : postReports.map((r) => (
          <div className="ad-card mb-2" key={r.id}>
            <div className="d-flex justify-content-between align-items-start gap-2"><div className="fw-bold small">{r.targetLabel}</div><Pill s="open" /></div>
            <div className="small mt-1">{r.reason}</div>
            <div className="ad-note mt-1">Reported by @{r.reporter || 'unknown'} · {when(r.createdAt)}</div>
            <div className="d-flex gap-2 mt-2">
              <button type="button" className="ad-btn sm soft-danger" onClick={() => setDialog({ kind: 'remove', r })}>Remove post</button>
              <button type="button" className="ad-btn sm" onClick={() => setDialog({ kind: 'dismiss', r })}>Dismiss report</button>
            </div>
          </div>
        ))
      ) : list.length === 0 ? <Empty emoji={users.length ? '🙏' : undefined}>{users.length ? 'No users here.' : 'Loading…'}</Empty> : (
        <div className="ad-list">
          {list.map((u, i) => (
            <button type="button" className="ad-row" key={u.id} onClick={() => set({ user: u.id })}>
              {view === 'active' && <span className="ad-rank">{i + 1}</span>}
              <Avatar user={u} />
              <div className="ad-main"><div className="ad-t">{u.name || u.username} {u.verified && <Pill s="verified" label="Verified" />} {u.accountStatus === 'suspended' && <Pill s="suspended" />}</div><div className="ad-s">@{u.username}</div></div>
              <div className="ad-meta">{meta(u)}</div>
            </button>
          ))}
        </div>
      )}

      {openId && <AdminUserSheet id={openId} onClose={() => set({ user: '' })} onChanged={load} />}
      {dialog?.kind === 'remove' && <ReasonDialog title="Remove this post?" hint="The author is notified with your reason. It is also written to the activity log." confirm="Remove post" danger onClose={() => setDialog(null)}
        onConfirm={async (reason) => { await adminService.removePost(dialog.r.targetId, reason); await reportService.resolve(dialog.r.id, null, `Post removed: ${reason}`, 'resolved'); setDialog(null); load() }} />}
      {dialog?.kind === 'dismiss' && <ReasonDialog title="Dismiss this report?" label="Your decision" hint="Write why the post can stay." confirm="Dismiss" onClose={() => setDialog(null)}
        onConfirm={async (reason) => { await reportService.resolve(dialog.r.id, null, reason, 'dismissed'); setDialog(null); load() }} />}
    </div>
  )
}
