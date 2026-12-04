import { useCallback, useEffect, useState } from 'react'
import StatCard from '../../components/StatCard.jsx'
import BarChart from '../../components/BarChart.jsx'
import AreaChart from '../../components/AreaChart.jsx'
import DonutChart from '../../components/DonutChart.jsx'
import { dashboardService, AuthRequired } from '../../services/dashboardService.js'

const STATUS_COLORS = { pending: 'var(--gh-attention-fg)', approved: 'var(--gh-attention-fg)', paid: 'var(--gh-blue)', in_transit: 'var(--gh-blue)', delivered: 'var(--gh-blue)', completed: 'var(--gh-green)', cancelled: 'var(--gh-muted)', disputed: 'var(--gh-danger)' }
const REFRESH_MS = 30000

function ConnectForm({ onDone, message }) {
  const [id, setId] = useState(''); const [pw, setPw] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false)
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr('')
    try { await dashboardService.connect(id, pw); onDone() } catch (x) { setErr(x.message) } finally { setBusy(false) }
  }
  return (
    <div className="card mb-3"><div className="card-body">
      <h6 className="fw-bold">Connect to live data</h6>
      <p className="small text-secondary mb-3">{message || 'Sign in to the API with your administrator account to load charts from MongoDB.'}</p>
      <form className="row g-2" onSubmit={submit}>
        <div className="col-md-5"><input className="form-control" placeholder="Admin email" value={id} onChange={(e) => setId(e.target.value)} autoComplete="username" /></div>
        <div className="col-md-5"><input className="form-control" type="password" placeholder="Password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" /></div>
        <div className="col-md-2 d-grid"><button className="btn btn-success" disabled={busy}>{busy ? 'Connecting…' : 'Connect'}</button></div>
      </form>
      {err && <div className="text-danger small mt-2">{err}</div>}
    </div></div>
  )
}

export default function AdminDashboard() {
  const [data, setData] = useState(null); const [needsAuth, setNeedsAuth] = useState(false); const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    try { setData(await dashboardService.get()); setNeedsAuth(false); setError('') }
    catch (e) { if (e instanceof AuthRequired) setNeedsAuth(true); else setError(e.message) }
  }, [])

  useEffect(() => { refresh() }, [refresh])
  useEffect(() => { // keep live charts fresh
    if (data?.source !== 'live') return undefined
    const t = setInterval(refresh, REFRESH_MS); return () => clearInterval(t)
  }, [data?.source, refresh])

  const live = data?.source === 'live'
  const sub = live ? 'Live from MongoDB' : 'From this browser'
  const t = data?.totals

  return (
    <>
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h4 className="fw-bold m-0">Dashboard</h4>
        {data && <button className="btn btn-sm btn-outline-secondary" onClick={refresh}>Refresh</button>}
      </div>
      {needsAuth && <ConnectForm onDone={refresh} message="Sign in as administrator to load live charts from the MongoDB API." />}
      {error && <div className="alert alert-danger py-2">{error}</div>}
      {data && (
        <>
          <div className="row g-3 mb-3">
            <StatCard label="Registered users" value={t.users} />
            <StatCard label="Travelers" value={t.travelers} />
            <StatCard label="Requesters" value={t.requesters} />
            <StatCard label="Active posts" value={t.activePosts} />
            <StatCard label="Transactions" value={t.transactions} />
            <StatCard label="Pending" value={t.pending} tone="amber" />
            <StatCard label="Completed" value={t.completed} tone="green" />
            <StatCard label="Cancelled" value={t.cancelled} tone="red" />
            {t.verifiedUsers !== undefined && <StatCard label="Verified users" value={t.verifiedUsers} tone="green" />}
            {t.pendingVerifications !== undefined && <StatCard label="ID checks waiting" value={t.pendingVerifications} tone="amber" />}
            {t.openReports !== undefined && <StatCard label="Open reports" value={t.openReports} tone="red" />}
            {t.disputed !== undefined && <StatCard label="Disputed" value={t.disputed} tone="red" />}
          </div>
          {!live && <p className="small text-secondary">Showing the data saved in this browser. Connect the API (VITE_API_BASE_URL) to see live MongoDB numbers.</p>}
          <div className="row g-3">
            <div className="col-lg-6"><AreaChart title="User registrations" subtitle={sub} data={data.registrations} /></div>
            <div className="col-lg-6"><DonutChart title="Transactions by status" subtitle={sub} centerLabel="Transactions"
              data={data.transactionsByStatus.map(([s, n]) => [s, n, STATUS_COLORS[s]])} /></div>
            <div className="col-lg-6"><BarChart title="Marketplace activity" subtitle={sub} data={data.marketplace} color="var(--gh-blue)" /></div>
            {data.usage && <div className="col-lg-6"><AreaChart title="Monthly platform usage" subtitle={sub} color="var(--gh-green)" data={data.usage} /></div>}
          </div>
        </>
      )}
    </>
  )
}
