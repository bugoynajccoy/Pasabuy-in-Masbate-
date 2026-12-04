import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import AreaChart from '../../components/AreaChart.jsx'
import DonutChart from '../../components/DonutChart.jsx'
import { Empty, SearchBox, when } from '../../components/AdminBits.jsx'
import useLive from '../../hooks/useLive.js'
import { adminService } from '../../services/index.js'
import { dashboardService } from '../../services/dashboardService.js'
import { peso, timeAgo } from '../../utils/format.js'

const STATUS_COLORS = { pending: 'var(--gh-attention-fg)', approved: 'var(--gh-attention-fg)', paid: 'var(--gh-blue)', in_transit: 'var(--gh-blue)', delivered: 'var(--gh-blue)', completed: 'var(--gh-green)', cancelled: 'var(--gh-muted)', disputed: 'var(--gh-danger)' }
const Kpi = ({ label, value, sub }) => <div className="ad-card ad-kpi"><div className="l">{label}</div><div className="v">{value}</div>{sub && <div className="s">{sub}</div>}</div>
const Attn = ({ to, n, text }) => <Link to={to} className={n > 0 ? 'hot' : ''}><span className="n">{n}</span><span className="t">{text}</span></Link>

// Tab 1: how the platform is doing, what needs an admin right now, and what admins did lately.
export default function AdminHome() {
  const [ov, setOv] = useState(null); const [dash, setDash] = useState(null); const [err, setErr] = useState('')
  const [logs, setLogs] = useState(null); const [q, setQ] = useState('')
  const load = useCallback(async () => {
    try { const [o, d] = await Promise.all([adminService.overview(), dashboardService.get()]); setOv(o); setDash(d); setErr('') } catch (e) { setErr(e.message) }
  }, [])
  useEffect(() => { load() }, [load]); useLive(load, { poll: 30000 })
  const showAll = async () => { try { setLogs(await adminService.getLogs()) } catch (e) { setErr(e.message) } }
  const rows = (logs || ov?.recent || []).filter((l) => !q || `${l.actor} ${l.text}`.toLowerCase().includes(q.toLowerCase()))

  return (
    <div className="ad-page">
      <div className="ad-head"><h4>Dashboard</h4><button type="button" className="ad-btn sm" onClick={load}>Refresh</button></div>
      {err && <div className="ad-error" role="alert">{err}</div>}
      {ov && (
        <>
          <div className="ad-grid ad-kpis">
            <Kpi label="Total users" value={ov.totalUsers.toLocaleString('en-PH')} />
            <Kpi label="Active users" value={ov.activeUsers.toLocaleString('en-PH')} sub="Used the app in the last 7 days" />
            <Kpi label="Active transactions" value={ov.activeTransactions.toLocaleString('en-PH')} sub="Not yet completed or cancelled" />
            <Kpi label="Payments held" value={peso(ov.paymentsHeld)} sub={`${ov.paymentsHeldCount} payment${ov.paymentsHeldCount === 1 ? '' : 's'}`} />
          </div>

          <p className="ad-sub">Needs attention</p>
          <div className="ad-grid ad-attn">
            <Attn to="/admin/users?view=reported" n={ov.attention.openReports} text="Open reports" />
            <Attn to="/admin/payments?view=disputed" n={ov.attention.disputes} text="Disputes to rule on" />
            <Attn to="/admin/users?view=unverified" n={ov.attention.idChecks} text="ID checks waiting" />
          </div>

          {dash && (
            <div className="ad-grid ad-two">
              <AreaChart title="New users" subtitle="Last 6 months" data={dash.registrations} />
              <DonutChart title="Transactions by status" subtitle="All time" centerLabel="Transactions" data={dash.transactionsByStatus.map(([s, n]) => [s, n, STATUS_COLORS[s]])} />
            </div>
          )}

          <div className="ad-card">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <p className="ad-sub m-0">{logs ? 'All activity' : 'Recent activity'}</p>
              {logs ? <button type="button" className="ad-btn sm" onClick={() => { setLogs(null); setQ('') }}>Show less</button> : <button type="button" className="ad-btn sm" onClick={showAll}>Show all</button>}
            </div>
            {logs && <SearchBox placeholder="Search activity" value={q} onChange={(e) => setQ(e.target.value)} />}
            {rows.length === 0 ? <Empty emoji={logs ? '🙏' : '✅'}>{logs ? 'No activity matches.' : 'No admin activity yet.'}</Empty> : (
              <ul className="ad-tl">
                {rows.map((l) => <li key={l.id}>{l.text}<small>{l.actor} · {logs ? when(l.time, true) : timeAgo(l.time)}</small></li>)}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  )
}
