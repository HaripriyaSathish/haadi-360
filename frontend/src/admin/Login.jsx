import { useEffect, useState } from 'react'
import { ArrowRight, LogIn } from 'lucide-react'
import { Compass } from '../site/ui.jsx'
import { embedded, SiteText } from '../lib/site.js'
import { api } from './api.js'
import { Input, useSimpleForm } from './ui.jsx'

const brand = embedded('admin-data') || {}
export function Login({ state, setState }) {
  useEffect(() => { window.scrollTo(0, 0) }, [state.stage])
  return (
    <main className="login">
      <SiteText.Provider value={{ site: brand }}><Compass dark className="login-compass" /></SiteText.Provider>
      <div className="login-card">
        <div className="login-brand"><img src={brand.logo} alt="" width="64" height="64" /><span><b>{brand.name} <i>{brand.accent}</i></b><small>Admin panel</small></span></div>
        {state.stage === 'login' ? <Password setState={setState} /> : <Code setState={setState} />}
      </div>
    </main>
  )
}
function Message({ text }) { return <p className="f-error form-error" role="alert">{text}</p> }

/** Shows sign-in problems inside the form instead of a popup. */
const inline = (setMsg, send) => async (v) => { setMsg(''); try { await send(v) } catch (e) { if (!Object.keys(e.errors).length) { setMsg(e.message); return } throw e } }

function Password({ setState }) {
  const [msg, setMsg] = useState('')
  const f = useSimpleForm({ username: '', password: '' }, (v) => ({ username: v.username.trim() ? '' : 'Enter your username.', password: v.password ? '' : 'Enter your password.' }), inline(setMsg, async (v) => setState(await api('POST', 'auth/login', v))))
  return (
    <form ref={f.form} noValidate onSubmit={f.submit}>
      <h1>Sign in</h1>
      <Input label="Username" required autoComplete="username" autoCapitalize="none" {...f.bind('username')} />
      <Input label="Password" type="password" required autoComplete="current-password" {...f.bind('password')} />
      <Message text={msg} />
      <button className="abtn full-btn" disabled={f.busy}><LogIn size={18} aria-hidden="true" />{f.busy ? 'Signing in…' : 'Sign in'}</button>
    </form>
  )
}

function Code({ setState }) {
  const [msg, setMsg] = useState('')
  const [recovery, setRecovery] = useState(false)
  const f = useSimpleForm({ code: '' }, (v) => { const c = v.code.replace(/\s/g, ''); return { code: !c ? 'Enter the security code.' : recovery ? (/^[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}$/i.test(c) ? '' : 'Enter a recovery code like 1A2B-3C4D-5E6F.') : /^\d{6}$/.test(c) ? '' : 'Enter the 6 numbers from your app.' } }, inline(setMsg, async (v) => {
    setState(await api('POST', 'auth/verify', v))
  }))
  const restart = async () => { await api('POST', 'auth/logout').catch(() => {}); setState(await api('GET', 'auth/me')) }
  return (
    <form ref={f.form} noValidate onSubmit={f.submit}>
      <h1>Two-step verification</h1>
      <p className="card-text">{recovery ? 'Enter one of the recovery codes you saved. Each works once.' : 'Open your authenticator app and enter the 6-digit security code.'}</p>
      <Input key={recovery} label={recovery ? 'Recovery code' : 'Security code'} required inputMode={recovery ? 'text' : 'numeric'} autoComplete="one-time-code" maxLength={recovery ? 14 : 7} autoFocus className="code-input" {...f.bind('code')} />
      <Message text={msg} />
      <button className="abtn full-btn" disabled={f.busy}>{f.busy ? 'Checking…' : 'Verify'}<ArrowRight size={18} aria-hidden="true" /></button>
      <div className="login-links">
        <button type="button" className="link-btn" onClick={() => { setRecovery(!recovery); setMsg(''); f.setValues({ code: '' }); f.setErrors({}) }}>{recovery ? 'Use the authenticator app' : 'Use a recovery code'}</button>
        <button type="button" className="link-btn" onClick={restart}>Back to sign in</button>
      </div>
    </form>
  )
}
