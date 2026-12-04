import { useEffect, useState } from 'react'
import { useAuth } from '../../context/AuthContext.jsx'
import { authService, adminService } from '../../services/index.js'

// Admin settings backed by MongoDB: password change goes to the API (bcrypt), platform settings are stored in the `settings` collection.
export default function AdminSettingsApi() {
  const { session } = useAuth()
  const [pw, setPw] = useState({ cur: '', next: '', confirm: '' }); const [msg, setMsg] = useState(null); const [saved, setSaved] = useState(null)
  const [platform, setPlatform] = useState({ name: 'Pasabuy', maintenance: false })
  useEffect(() => { adminService.getSettings().then(setPlatform).catch((e) => setSaved({ ok: false, t: e.message })) }, [])
  const changePassword = async (e) => {
    e.preventDefault()
    try { await authService.changePassword(null, pw.cur, pw.next, pw.confirm); setPw({ cur: '', next: '', confirm: '' }); setMsg({ ok: true, t: 'Password updated.' }) } catch (x) { setMsg({ ok: false, t: x.message }) }
  }
  const savePlatform = async () => { try { setPlatform(await adminService.saveSettings(platform)); setSaved({ ok: true, t: 'Saved.' }) } catch (x) { setSaved({ ok: false, t: x.message }) } }
  return (
    <>
      <h4 className="fw-bold mb-3">Settings</h4>
      <div className="row g-3">
        <div className="col-lg-4"><div className="card card-body"><h6 className="fw-bold">Admin profile</h6><div>{session.name}</div><div className="text-secondary">@{session.username}</div></div></div>
        <div className="col-lg-4"><form className="card card-body" onSubmit={changePassword}>
          <h6 className="fw-bold">Change password</h6>
          {msg && <div className={`alert py-2 alert-${msg.ok ? 'success' : 'danger'}`}>{msg.t}</div>}
          {[['cur', 'Current'], ['next', 'New'], ['confirm', 'Confirm new']].map(([k, l]) => <input key={k} type="password" className="form-control mb-2" placeholder={l} autoComplete={k === 'cur' ? 'current-password' : 'new-password'} value={pw[k]} onChange={(e) => setPw({ ...pw, [k]: e.target.value })} />)}
          <button className="btn btn-dark">Update password</button>
        </form></div>
        <div className="col-lg-4"><div className="card card-body">
          <h6 className="fw-bold">Platform settings</h6>
          {saved && <div className={`alert py-2 alert-${saved.ok ? 'success' : 'danger'}`}>{saved.t}</div>}
          <input className="form-control mb-2" value={platform.name} onChange={(e) => setPlatform({ ...platform, name: e.target.value })} />
          <div className="form-check form-switch mb-2"><input id="mt" type="checkbox" className="form-check-input" checked={platform.maintenance} onChange={(e) => setPlatform({ ...platform, maintenance: e.target.checked })} /><label className="form-check-label" htmlFor="mt">Maintenance mode</label></div>
          <button className="btn btn-dark" onClick={savePlatform}>Save</button>
        </div></div>
      </div>
    </>
  )
}
