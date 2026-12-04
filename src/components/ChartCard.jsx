// Shared card shell for admin charts.
export default function ChartCard({ title, subtitle, badge, children }) {
  return (
    <div className="card h-100 chart-card">
      <div className="card-body">
        <div className="d-flex justify-content-between align-items-start mb-3 gap-2">
          <div>
            <h6 className="fw-bold m-0">{title}</h6>
            {subtitle && <div className="small text-secondary">{subtitle}</div>}
          </div>
          {badge && <span className="chart-badge">{badge}</span>}
        </div>
        {children}
      </div>
    </div>
  )
}
