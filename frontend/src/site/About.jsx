import { useEffect, useState } from 'react'
import { ContentIcon } from '../lib/icons.jsx'
import { Statement } from './statement.jsx'
import { Compass, Counter, Lines, Paragraphs, Reveal } from './ui.jsx'

/** Banner photos: the first appears, moves up and changes, then the second comes in from the right. */
function Hero({ c }) {
  const two = !!(c.image_after && c.image_second)
  const [go, setGo] = useState(false)
  useEffect(() => {
    if (!two) return
    let timer
    let off = false
    const ready = [c.image, c.image_after, c.image_second].map((src) => { const im = new Image(); im.src = src; return im.decode().catch(() => {}) })
    Promise.all(ready).then(() => { if (!off) timer = setTimeout(() => setGo(true), matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1400) })
    return () => { off = true; clearTimeout(timer) }
  }, [c, two])
  const alt = (two ? [c.image_after_alt, c.image_second_alt] : [c.image_alt]).filter(Boolean).join('. ')
  const [before, after] = c.highlight && c.title.includes(c.highlight) ? [c.title.slice(0, c.title.lastIndexOf(c.highlight)), c.title.slice(c.title.lastIndexOf(c.highlight) + c.highlight.length)] : [c.title, null]
  return (
    <section id="hero" className={`hero about-hero ${go ? 'go' : ''}`}>
      <svg className="wave" viewBox="0 0 1200 160" preserveAspectRatio="none" aria-hidden="true"><path fill="var(--pale)" d="M0 39C130 12 300 28 420 50 600 84 700 99 780 97 840 95 880 88 920 81L1200 30V260H0Z" /></svg>
      <svg className="hero-art" viewBox="804 0 636 810" preserveAspectRatio="xMinYMin meet" role="img" aria-label={alt || undefined} aria-hidden={alt ? undefined : true}>
        <defs>
          <clipPath id="pill"><path d="M1540 24H1035a181 181 0 0 0 0 362h505Z" /></clipPath>
          <clipPath id="pill2"><path d="M1540 338H1144a171 171 0 0 0 0 342h396Z" /></clipPath>
        </defs>
        <g className="grow"><path className="blob" fill="var(--pale)" d="M1094 0C924 40 814 190 814 364c0 180 120 330 284 356L1540 809V0Z" /></g>
        <g className="lines" fill="none" stroke="#b8901d" strokeWidth="1.400"><g className="oval"><ellipse cx="1118" cy="359" rx="126" ry="386" transform="rotate(22 1118 359)" /></g><g className="oval two"><ellipse cx="1248" cy="302" rx="150" ry="360" transform="rotate(-38 1248 302)" /></g></g>
        <g className="first"><g clipPath="url(#pill)">
          <image href={c.image} x="854" y="16" width="672" height="378" preserveAspectRatio="xMidYMid slice" />
          {two && <image className="after" href={c.image_after} x="803" y="14" width="681" height="379" preserveAspectRatio="xMidYMid slice" />}
        </g></g>
        {two && <g className="second"><g clipPath="url(#pill2)"><image href={c.image_second} x="972" y="203" width="470" height="627" preserveAspectRatio="xMidYMid slice" /></g></g>}
      </svg>
      <div className="hero-text"><h1><Lines text={before} />{after !== null && <><span className="turns-gold">{c.highlight}</span>{after}</>}</h1>{c.lead && <p className="lead">{c.lead}</p>}{c.text && <p>{c.text}</p>}</div>
    </section>
  )
}

export function About({ s, name }) {
  return (
    <>
      {s.hero ? <Hero c={s.hero} /> : <h1 className="sr">{name}</h1>}
      {['vision', 'mission'].map((k) => s[k] && <Statement key={k} id={k} c={s[k]} />)}
      {s.values && <Reveal as="section" id="values" className="dark-band values"><h2>{s.values.title}</h2><div className="compass-grid"><Compass dark /><ul>{s.values.items.map((v, i) => <li key={i} style={{ '--d': `${.3 + Math.floor(i / 2) * .16}s` }}><h3>{v}</h3></li>)}</ul></div></Reveal>}
      {s.leadership && (
        <section id="leadership" className="wrap leaders">
          <h2>{s.leadership.title}</h2>
          {s.leadership.people.map((p, i) => (
            <Reveal as="article" at={.2} key={i} className={i % 2 ? 'flip' : ''}>
              <img src={p.image} alt={p.name} width="900" height="1168" loading="lazy" />
              <div className="bio"><h3>{p.name}</h3><p className="role">{p.role}</p><Paragraphs text={p.bio} />
                {p.highlights.length > 0 && <div className="highlights">{p.highlights_title && <p className="role">{p.highlights_title}</p>}<ul>{p.highlights.map((h, j) => <li key={j} style={{ '--d': `${1.05 + j * .15}s` }}><i><ContentIcon name={h.icon} /></i><span><b>{h.value}</b><br />{h.label}</span></li>)}</ul></div>}
              </div>
            </Reveal>
          ))}
        </section>
      )}
      {s.experience && <Reveal as="section" at={.5} id="experience" className="green-banner experience"><h2 className="gold"><Counter value={String(s.experience.number)} /> <span className="words">{s.experience.text}</span></h2></Reveal>}
      {s.credentials && <Reveal as="section" id="credentials" className="wrap credentials">{s.credentials.eyebrow && <p className="eyebrow">{s.credentials.eyebrow}</p>}<h2>{s.credentials.title}</h2><ul>{s.credentials.items.map((c, i) => <li key={i} style={{ '--d': `${.2 + i * .18}s` }}><h3>{c.title}</h3><p className="eyebrow">{c.status}</p></li>)}</ul></Reveal>}
    </>
  )
}
