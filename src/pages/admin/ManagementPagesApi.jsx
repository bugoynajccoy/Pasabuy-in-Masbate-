import { useCallback, useEffect, useState } from 'react'
import AdminTable from '../../components/AdminTable.jsx'
import useLive from '../../hooks/useLive.js'
import { adminService, reportService } from '../../services/index.js'

// Admin tables backed by the MongoDB API (used when VITE_API_BASE_URL is set). Every action is re-checked on the server (role=admin).
const when = (v) => (v ? new Date(v).toLocaleString('en-PH', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '')
const short = (id) => `TX-${String(id).slice(-6).toUpperCase()}`
const HOLD = { unpaid: 'Not held', held: 'Held (simulated)', released: 'Released (simulated)', refunded: 'Refunded (simulated)' }

// Loads rows, refreshes them whenever data changes, and shows API errors above the table.
function useApiRows(fetchRows, deps = []) {
  const [rows, setRows] = useState([]); const [err, setErr] = useState('')
  const load = useCallback(async () => { try { setRows(await fetchRows()); setErr('') } catch (e) { setErr(e.message) } }, deps) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load() }, [load]); useLive(load)
  const run = async (fn) => { try { await fn(); await load() } catch (e) { window.alert(e.message) } }
  return { rows, err, run }
}
const Err = ({ err }) => (err ? <div className="alert alert-danger py-2">{err}</div> : null)

export function UserManagement() {
  const { rows, err, run } = useApiRows(async () => (await adminService.getAllUsers()).map((u) => ({
    id: u.id, name: u.name, username: u.username, email: u.email, phone: u.phone, status: u.accountStatus, verified: u.verified, verificationStatus: u.verificationStatus, rating: u.rating, joined: when(u.createdAt) })))
  return (
    <>
      <Err err={err} />
      <AdminTable title="User Management" rows={rows} searchKeys={['name', 'username', 'email']}
        columns={[['name', 'Name'], ['username', 'Username'], ['email', 'Email'], ['status', 'Status'], ['verificationStatus', 'Verification'], ['rating', 'Rating'], ['joined', 'Joined']]}
        filterKey="status" filterOptions={['active', 'suspended']}
        actions={(u) => [
          { label: u.verified ? 'Remove badge' : 'Give badge', cls: 'outline-dark', onClick: () => window.confirm(`${u.verified ? 'Remove badge from' : 'Give the verified badge to'} ${u.username}? To verify by ID, use ID Verifications.`) && run(() => adminService.setVerified(u.id, !u.verified)) },
          { label: u.status === 'active' ? 'Suspend' : 'Reactivate', cls: u.status === 'active' ? 'danger' : 'success', onClick: () => window.confirm(`${u.status === 'active' ? 'Suspend' : 'Reactivate'} ${u.username}?`) && run(() => adminService.setSuspended(u.id, u.status === 'active')) },
        ]} />
    </>
  )
}

export function PostManagement() {
  const { rows, err, run } = useApiRows(async () => (await adminService.getAllPosts()).map((p) => ({
    id: p.id, title: p.title, kind: p.type === 'trip' ? 'Traveler offer' : 'Requester post', author: p.author?.username || '', route: `${p.origin} to ${p.destination}`, status: p.status, offers: p.offerCount, posted: when(p.createdAt) })))
  return (
    <>
      <Err err={err} />
      <AdminTable title="Post Management" rows={rows} searchKeys={['title', 'author', 'route']} columns={[['title', 'Title'], ['kind', 'Type'], ['author', 'Author'], ['route', 'Route'], ['status', 'Status'], ['offers', 'Offers'], ['posted', 'Posted']]}
        filterKey="status" filterOptions={['active', 'expired', 'closed', 'removed']}
        actions={(p) => (p.status === 'removed' ? [] : [{ label: 'Remove', cls: 'danger', onClick: () => window.confirm(`Remove "${p.title}"? The author is notified.`) && run(() => adminService.removePost(p.id)) }])} />
    </>
  )
}

export function TransactionManagement() {
  const { rows, err, run } = useApiRows(async () => {
    const [txs, users] = await Promise.all([adminService.getAllTransactions(), adminService.getAllUsers()])
    const name = (id) => users.find((u) => u.id === id)?.username || '(removed)'
    return txs.map((t) => ({ id: t.id, ref: short(t.id), item: t.itemDetails, requester: name(t.requesterId), traveler: name(t.travelerId), amount: `₱${Number(t.agreedPrice || 0).toLocaleString('en-PH')}`, status: t.transactionStatus, hold: HOLD[t.paymentStatus] || t.paymentStatus, created: when(t.createdAt) }))
  })
  const resolve = (t, outcome) => window.confirm(outcome === 'release' ? `Release the payment of ${t.amount} to ${t.traveler}? (simulated)` : `Refund ${t.amount} to ${t.requester}? (simulated)`) && run(() => adminService.resolveDispute(t.id, outcome))
  return (
    <>
      <Err err={err} />
      <AdminTable title="Transaction Management" rows={rows} searchKeys={['ref', 'item', 'requester', 'traveler']} note="Payment holding and release are simulated. No real money is held. Cash on Delivery is not supported."
        columns={[['ref', 'ID'], ['item', 'Item'], ['requester', 'Requester'], ['traveler', 'Traveler'], ['amount', 'Amount'], ['status', 'Status'], ['hold', 'Payment holding'], ['created', 'Created']]}
        filterKey="status" filterOptions={['pending', 'approved', 'paid', 'in_transit', 'delivered', 'completed', 'cancelled', 'disputed']}
        actions={(t) => (t.status === 'disputed' ? [{ label: 'Release to traveler', onClick: () => resolve(t, 'release') }, { label: 'Refund requester', cls: 'outline-dark', onClick: () => resolve(t, 'refund') }] : [])} />
    </>
  )
}

const KIND = { post: 'Post report', user: 'User report', transaction: 'Transaction dispute' }
export function Reports() {
  const { rows, err, run } = useApiRows(async () => (await reportService.getAll()).map((r) => ({ id: r.id, type: KIND[r.targetType] || r.targetType, target: r.targetLabel, reason: r.reason, reporter: r.reporter, status: r.status, decision: r.decision, reported: when(r.createdAt) })))
  const decide = (r, status) => { const d = window.prompt(`${status === 'resolved' ? 'Resolve' : 'Dismiss'} this report. Record your decision:`); if (d && d.trim()) run(() => reportService.resolve(r.id, null, d.trim(), status)) }
  return (
    <>
      <Err err={err} />
      <AdminTable title="Reports and Disputes" rows={rows} searchKeys={['type', 'target', 'reason', 'reporter']} columns={[['type', 'Type'], ['target', 'Target'], ['reason', 'Reason'], ['reporter', 'Reported by'], ['status', 'Status'], ['reported', 'Date']]}
        filterKey="status" filterOptions={['open', 'resolved', 'dismissed']}
        actions={(r) => (r.status === 'open' ? [{ label: 'Resolve', onClick: () => decide(r, 'resolved') }, { label: 'Dismiss', cls: 'outline-dark', onClick: () => decide(r, 'dismissed') }] : [])} />
    </>
  )
}

export function ActivityLogs() {
  const { rows, err } = useApiRows(async () => (await adminService.getLogs()).map((l) => ({ id: l.id, time: when(l.time), actor: l.actor, text: l.text })))
  return (
    <>
      <Err err={err} />
      <AdminTable title="Activity Logs" rows={rows} searchKeys={['text', 'actor']} columns={[['time', 'Time'], ['actor', 'Actor'], ['text', 'Action']]} />
    </>
  )
}
