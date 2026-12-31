import { useEffect, useLayoutEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Footer, Header, WhatsApp } from './Layout.jsx'
import { Home } from './Home.jsx'
import { About } from './About.jsx'
import { Services } from './Services.jsx'
import { Careers } from './Careers.jsx'
import { Contact } from './Contact.jsx'
import { Legal, NotFound } from './Legal.jsx'
import { embedded, SiteText } from '../lib/site.js'
import './site.css'

const initial = embedded('site-data')
const VIEWS = { home: Home, about: About, services: Services, careers: Careers, contact: Contact, privacy: Legal, terms: Legal }

// Blocks without an entrance of their own. Lists come in one item after another.
const REVEAL = '.pillars li, .split-head, .approach > .eyebrow, .approach > h2, .approach .compass-grid, .why h2, .why .ticks li, .cta, .green-banner:not(.experience) h2, .leaders > h2, .updates h2, .updates li, .interest, .info, .enquiry, .map, .legal section, .footer-top > *'
function useScrollReveal(path, ready) {
  useLayoutEffect(() => {
    if (!ready || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const io = new IntersectionObserver((all) => all.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('seen'); io.unobserve(e.target) } }), { threshold: .1, rootMargin: '0px 0px -6% 0px' })
    document.querySelectorAll(REVEAL).forEach((el) => {
      if (el.classList.contains('seen')) return
      if (el.tagName === 'LI') el.style.setProperty('--wait', `${Math.min([...el.parentElement.children].indexOf(el), 5) * .08}s`)
      el.classList.add('reveal')
      io.observe(el)
    })
    return () => io.disconnect()
  }, [path, ready])
}

export default function SiteApp() {
  const [site, setSite] = useState(initial)
  const [failed, setFailed] = useState(false)
  const { pathname, hash, key } = useLocation()
  useEffect(() => {
    if (!site) fetch('/api/site').then((r) => (r.ok ? r.json() : Promise.reject())).then(setSite, () => setFailed(true))
  }, [site])

  const path = pathname.replace(/\/+$/, '') || '/'
  const page = site && Object.values(site).find((p) => p.path === path)
  useEffect(() => {
    if (!site) return
    document.title = page ? page.meta_title : site.global.sections.notfound.meta_title
    if (page) document.querySelector('meta[name=description]')?.setAttribute('content', page.meta_description)
    const el = hash && document.getElementById(decodeURIComponent(hash.slice(1)))
    if (el) el.scrollIntoView()
    else window.scrollTo(0, 0)
  }, [site, page, hash, key])

  useScrollReveal(path, !!site)

  if (failed) return <main className="notfound"><h1>Please refresh the page</h1></main>
  if (!site) return null
  const View = page ? VIEWS[page.slug] : NotFound
  const g = site.global.sections
  return (
    <SiteText.Provider value={g}><div className="site">
      <a className="skip" href="#main">{g.site.skip}</a>
      {g.header && <Header c={g.header} path={path} />}
      <main id="main" tabIndex={-1} key={path}><View s={page?.sections} name={page?.title} /></main>
      {g.footer && <Footer c={g.footer} />}
      {g.whatsapp && <WhatsApp c={g.whatsapp} />}
    </div></SiteText.Provider>
  )
}
