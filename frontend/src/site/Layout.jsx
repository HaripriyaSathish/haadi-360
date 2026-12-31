import { useEffect, useState } from 'react'
import { Menu, X } from 'lucide-react'
import { SocialIcon, WhatsAppIcon } from '../lib/icons.jsx'
import { useSite } from '../lib/site.js'
import { A } from './ui.jsx'

export function Header({ c, path }) {
  const [open, setOpen] = useState(false)
  const { site } = useSite()
  useEffect(() => setOpen(false), [path])
  return (
    <header className="header">
      <A href="/" className="brand">
        <img src={c.logo} alt="" width="64" height="64" />
        <span><b>{c.brand_name} <i>{c.brand_accent}</i></b>{c.brand_sub && <span className="sub">{c.brand_sub}</span>}{c.tagline && <span className="tag">{c.tagline}</span>}</span>
      </A>
      <button type="button" className="burger" aria-expanded={open} aria-controls="menu" onClick={() => setOpen(!open)}>{open ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}<span className="sr">{open ? site.menu_close : site.menu_open}</span></button>
      <nav id="menu" aria-label={site.menu_name} className={open ? 'open' : ''}>
        {c.links.map((l, i) => <A key={i} href={l.url} aria-current={l.url === path ? 'page' : undefined} onClick={() => setOpen(false)}>{l.label}</A>)}
      </nav>
    </header>
  )
}
const Column = ({ title, links }) => <nav aria-label={title || undefined}>{title && <h2>{title}</h2>}<ul>{links.map((l, i) => <li key={i}><A href={l.url}>{l.label}</A></li>)}</ul></nav>
export function Footer({ c }) {
  return (
    <footer className="footer">
      <div className="wrap">
        <div className="footer-top">
          <div className="footer-brand"><img src={c.logo} alt="" width="74" height="74" loading="lazy" /><div><p className="fb">{c.brand}</p><p className="ft">{c.tagline}</p></div></div>
          <Column title={c.links_title} links={c.links} />
          <Column title={c.services_title} links={c.services} />
        </div>
        <div className="footer-bottom">
          <p>{c.copyright}</p>
          <ul>{c.legal.map((l, i) => <li key={i}><A href={l.url}>{l.label}</A></li>)}</ul>
          <ul>{c.socials.map((s, i) => <li key={i}>{s.url ? <A href={s.url}><SocialIcon name={s.platform} />{s.platform}</A> : <span className="nolink"><SocialIcon name={s.platform} />{s.platform}</span>}</li>)}</ul>
        </div>
        {c.credit_label && <p className="footer-credit">{c.credit_text} {c.credit_url ? <A href={c.credit_url}>{c.credit_label}</A> : c.credit_label}</p>}
      </div>
    </footer>
  )
}
export const WhatsApp = ({ c }) => <aside aria-label={c.label}><a className="whatsapp" href={`https://wa.me/${c.number.replace(/\D/g, '')}${c.message ? `?text=${encodeURIComponent(c.message)}` : ''}`} target="_blank" rel="noopener noreferrer"><WhatsAppIcon /><span className="sr">{c.label}</span></a></aside>
