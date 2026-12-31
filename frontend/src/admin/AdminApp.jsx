import { useCallback, useEffect, useState } from 'react'
import { Link, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { ChevronDown, ExternalLink, Globe, Images, Inbox as InboxIcon, LayoutDashboard, LogOut, Mail, Menu, ShieldCheck, UserRoundCheck, X } from 'lucide-react'
import { embedded } from '../lib/site.js'
import { api, when } from './api.js'
import { AccountPage, SettingsPage } from './Account.jsx'
import { sectionIcon } from './icons.jsx'
import { Inbox } from './Inbox.jsx'
import { Login } from './Login.jsx'
import { MediaPage } from './Media.jsx'
import { PageOverview, SectionPage } from './Pages.jsx'
import { SmtpPage } from './Smtp.jsx'
import { Loading, PageHead, PopupProvider, usePopup } from './ui.jsx'
import './admin.css'

const brand = embedded('admin-data') || {}
const first = api('GET', 'auth/me') // one request, shared by both StrictMode renders

export default function AdminApp() {
  const [state, setState] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => { first.then(setState, (e) => setError(e.message)) }, [])
  if (error) return <main className="login"><div className="login-card"><h1>The admin panel could not be opened</h1><p>{error}</p></div></main>
  if (!state) return null
  return <PopupProvider>{state.stage === 'ready' ? <Panel me={state} setState={setState} /> : <Login state={state} setState={setState} />}</PopupProvider>
}

function Panel({ me, setState }) {
  const popup = usePopup()
  const go = useNavigate()
  const { pathname } = useLocation()
  const [pages, setPages] = useState(null)
  const [stats, setStats] = useState(null)
  const [menu, setMenu] = useState(false)
  const [open, setOpen] = useState({})
  const refresh = useCallback(() => api('GET', 'admin/dashboard').then(setStats, () => {}), [])
  useEffect(() => { api('GET', 'admin/pages').then((r) => setPages(r.pages), (e) => e.status !== 401 && popup.error('Pages could not be loaded', e.message)) }, [popup])
  useEffect(() => { refresh(); setMenu(false); window.scrollTo(0, 0) }, [pathname, refresh])
  useEffect(() => {
    const out = async () => { const s = await api('GET', 'auth/me'); await popup.error('Please sign in again', 'You were signed out to keep your website safe.'); setState(s) }
    window.addEventListener('admin-signed-out', out, { once: true })
    return () => window.removeEventListener('admin-signed-out', out)
  }, [popup, setState])
  const update = (slug, id, change) => setPages((all) => all.map((p) => (p.slug !== slug ? p : id ? { ...p, sections: p.sections.map((s) => (s.id === id ? { ...s, ...change } : s)) } : { ...p, ...change })))
  const logout = async () => {
    if (!(await popup.confirm({ title: 'Sign out?', text: 'You will need your password and a security code to sign in again.', action: 'Sign out' }))) return
    try { await api('POST', 'auth/logout'); setState(await api('GET', 'auth/me')); go('/admin') } catch (e) { popup.error('Not signed out', e.message) }
  }
  const slug = pathname.match(/^\/admin\/page\/([\w-]+)/)?.[1]
  const item = (to, Icon, text, n) => <li><NavLink end={to === '/admin'} to={to}><Icon size={20} aria-hidden="true" /><span>{text}</span>{n > 0 && <b className="count"><span className="sr">New: </span>{n}</b>}</NavLink></li>
  return (
    <div className="admin">
      <a className="skip-link" href="#content">Skip to content</a>
      <header className="topbar"><button type="button" className="icon-btn light" aria-label={menu ? 'Close menu' : 'Open menu'} aria-expanded={menu} aria-controls="side" onClick={() => setMenu(!menu)}>{menu ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}</button><b>{brand.name} <i>{brand.accent}</i></b></header>
      <aside id="side" className={`sidebar ${menu ? 'open' : ''}`}>
        <Link className="side-brand" to="/admin"><img src={brand.logo} alt="" width="48" height="48" /><span><b>{brand.name} <i>{brand.accent}</i></b><small>Admin panel</small></span></Link>
        <nav aria-label="Admin">
          <ul>{item('/admin', LayoutDashboard, 'Dashboard')}</ul>
          <h2>Website pages</h2>
          <ul>
            {pages?.map((p) => {
              const Icon = sectionIcon(p.icon)
              const isOpen = open[p.slug] ?? slug === p.slug
              return (
                <li key={p.slug}>
                  <div className="nav-page"><NavLink end to={`/admin/page/${p.slug}`} onClick={() => setOpen((o) => ({ ...o, [p.slug]: true }))}><Icon size={20} aria-hidden="true" /><span>{p.title}</span></NavLink><button type="button" aria-label={`Sections of ${p.title}`} aria-expanded={isOpen} onClick={() => setOpen((o) => ({ ...o, [p.slug]: !isOpen }))}><ChevronDown size={18} className={isOpen ? 'flip' : ''} aria-hidden="true" /></button></div>
                  {isOpen && <ul className="sub">{p.sections.map((s) => { const I = sectionIcon(s.icon); return <li key={s.id}><NavLink to={`/admin/page/${p.slug}/${s.key}`}><I size={17} aria-hidden="true" /><span>{s.name}</span>{!s.visible && <small>Hidden</small>}</NavLink></li> })}</ul>}
                </li>
              )
            })}
          </ul>
          <h2>Messages</h2>
          <ul>{item('/admin/enquiries', InboxIcon, 'Enquiries', stats?.enquiries_new)}{item('/admin/applications', UserRoundCheck, 'Interest forms', stats?.applications_new)}</ul>
          <h2>Settings</h2>
          <ul>{item('/admin/media', Images, 'Media library')}{item('/admin/smtp', Mail, 'Email')}{item('/admin/settings', Globe, 'Website settings')}{item('/admin/account', ShieldCheck, 'Account & security')}</ul>
        </nav>
        <div className="side-foot"><a href="/" target="_blank" rel="noopener"><ExternalLink size={20} aria-hidden="true" />View website</a><button type="button" onClick={logout}><LogOut size={20} aria-hidden="true" />Sign out</button></div>
      </aside>
      {menu && <button type="button" className="shade" aria-label="Close menu" onClick={() => setMenu(false)} />}
      <main id="content" tabIndex={-1}>
        {!pages ? <Loading /> : (
          <Routes>
            <Route index element={<Dashboard pages={pages} stats={stats} />} />
            <Route path="page/:slug" element={<PageOverview pages={pages} update={update} />} />
            <Route path="page/:slug/:key" element={<SectionPage pages={pages} update={update} />} />
            <Route path="enquiries" element={<Inbox key="e" kind="enquiries" onRead={refresh} />} />
            <Route path="applications" element={<Inbox key="a" kind="applications" onRead={refresh} />} />
            <Route path="media" element={<MediaPage />} />
            <Route path="smtp" element={<SmtpPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="account" element={<AccountPage me={me} onChanged={(changes) => setState({ ...me, ...changes })} />} />
            <Route path="*" element={<PageHead title="Page not found" text="Choose an item from the menu." />} />
          </Routes>
        )}
      </main>
    </div>
  )
}

function Dashboard({ pages, stats }) {
  if (!stats) return <Loading />
  const hidden = pages.flatMap((p) => p.sections.filter((s) => !s.visible).map((s) => ({ p, s })))
  const cards = [['/admin/enquiries', InboxIcon, stats.enquiries_new, 'New enquiries', `${stats.enquiries} in total`], ['/admin/applications', UserRoundCheck, stats.applications_new, 'New interest forms', `${stats.applications} in total`], ['/admin/media', Images, stats.media, 'Images and PDFs', 'In the media library'], ['/admin/smtp', Mail, stats.smtp_ready ? 'On' : 'Off', 'Email notifications', stats.smtp_ready ? 'Form entries are emailed to you' : 'Set up to get form entries by email']]
  return (
    <>
      <PageHead icon={LayoutDashboard} title="Dashboard" text="Choose a page to edit, or check new messages." />
      <ul className="stats">{cards.map(([to, Icon, n, label, note]) => <li key={to}><Link className="card stat" to={to}><Icon size={24} aria-hidden="true" /><strong>{n}</strong><b>{label}</b><span>{note}</span></Link></li>)}</ul>
      <section className="card pad"><h2 className="card-title">Edit a page</h2><ul className="quick">{pages.map((p) => { const Icon = sectionIcon(p.icon); return <li key={p.slug}><Link to={`/admin/page/${p.slug}`}><Icon size={22} aria-hidden="true" /><span><b>{p.title}</b>{p.sections.length} {p.sections.length === 1 ? 'section' : 'sections'}</span></Link></li> })}</ul></section>
      {hidden.length > 0 && <section className="card pad"><h2 className="card-title">Hidden sections</h2><ul className="plain">{hidden.map(({ p, s }) => <li key={s.id}><Link to={`/admin/page/${p.slug}/${s.key}`}>{p.title}: {s.name}</Link></li>)}</ul></section>}
      <div className="two">
        <section className="card pad"><h2 className="card-title">Latest enquiries</h2>{stats.recent.length ? <ul className="plain">{stats.recent.map((r) => <li key={r.id}><b>{r.name}</b>{r.subject}<small>{when(r.created_at)}</small></li>)}</ul> : <p>No enquiries yet.</p>}</section>
        <section className="card pad"><h2 className="card-title">Recent activity</h2><ul className="plain">{stats.activity.map((r, i) => <li key={i}>{r.action}<small>{when(r.created_at)}</small></li>)}</ul></section>
      </div>
    </>
  )
}
