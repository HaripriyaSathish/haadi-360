import { useEffect, useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { Spark, SymbolIcon } from '../lib/icons.jsx'
import { A, Button, CheckList, Compass, Counter, Cta, Lines, Paragraphs, Slide } from './ui.jsx'

/** Photo positions measured from the design, on its 1440px canvas. Other photos fill the default box. */
const CROPS = {
  '/uploads/hero-home.webp': [819, -152, 736, 981],
  '/uploads/hero-home-2.webp': [762, -18, 830, 753],
  '/uploads/hero-home-3.webp': [826, -108, 702, 936],
  '/uploads/hero-home-4.webp': [804, -18, 747, 757],
}
/** The banner photos: each one stays for a while, then slowly dissolves into the next (the fade time is in site.css). */
function useSlides(slides) {
  const [now, setNow] = useState({ cur: 0, prev: null })
  useEffect(() => {
    if (slides.length < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let off = false
    let timer
    const step = (i) => {
      timer = setTimeout(async () => {
        const next = (i + 1) % slides.length
        const im = new Image()
        im.src = slides[next].image
        await im.decode().catch(() => {}) // wait for the photo so the fade never shows a blank circle
        if (off) return
        setNow({ cur: next, prev: i })
        step(next)
      }, 4500)
    }
    step(0)
    return () => { off = true; clearTimeout(timer) }
  }, [slides])
  return now
}

function Hero({ c }) {
  const { cur, prev } = useSlides(c.slides)
  const alt = c.slides[cur].image_alt
  return (
    <section id="hero" className="hero home-hero">
      <svg className="wave" viewBox="0 0 1440 259" preserveAspectRatio="none" aria-hidden="true"><path fill="var(--pale)" d="M0 65C157 37 318 55 472 87 600 111 720 124 835 124 1040 124 1240 70 1440 0V259H0Z" /></svg>
      <svg className="hero-art" viewBox="738 0 702 760" role="img" aria-label={alt || undefined} aria-hidden={alt ? undefined : true}>
        <defs><clipPath id="disc"><path d="M1134 0C968 65 830 159 822 349 821 611 1088 753 1327 737 1366 737 1403 726 1440 719V0Z" /></clipPath></defs>
        <path className="breathe" fill="var(--pale)" d="M877 0C778 104 739 206 739 349 748 573 878 593 927 713 950 745 1080 755 1200 742L1440 719V0Z" />
        <g clipPath="url(#disc)">{[prev, cur].map((i) => {
          if (i === null) return null
          const [x, y, width, height] = CROPS[c.slides[i].image] || [804, -18, 747, 757]
          return <image key={i} className={i === cur && prev !== null ? 'fade' : undefined} href={c.slides[i].image} x={x} y={y} width={width} height={height} preserveAspectRatio="xMidYMid slice" />
        })}</g>
        <circle className="ring" cx="1081" cy="333" r="321" fill="none" stroke="var(--gold)" strokeOpacity=".6" strokeDasharray="7 7" />
        <path className="breathe" fill="var(--gold)" d="M1055 0C833 81 728 286 834 500.500 776 285 882 82 1094 0Z" />
        <path className="breathe" fill="var(--gold)" d="M741 470C853 673 1112 735 1327 737 1129 778 821 675 741 470Z" />
      </svg>
      <div className="hero-text">
        <h1><Lines text={c.title} highlight={c.highlight} /></h1>
        {c.lead && <p className="lead">{c.lead}</p>}{c.text && <p>{c.text}</p>}
        <div className="btns"><Button href={c.button1_url}>{c.button1_label}</Button><Button href={c.button2_url} outline>{c.button2_label}</Button></div>
      </div>
    </section>
  )
}
export function Home({ s, name }) {
  return (
    <>
      {s.hero ? <Hero c={s.hero} /> : <h1 className="sr">{name}</h1>}
      {s.pillars && <section id="pillars" aria-label={s.pillars.label} className={`pillars ${s.hero ? 'overlap' : ''}`}><ul>{s.pillars.items.map((p, i) => <li key={i}><SymbolIcon name={p.icon} /><span>{p.label}</span></li>)}</ul></section>}
      {s.who && (
        <section id="who" className="wrap who">
          <Slide from="corners" late className="who-photos"><span className="big"><img src={s.who.image_main} alt={s.who.image_main_alt} width="900" height="912" /></span><span className="small"><img src={s.who.image_small} alt={s.who.image_small_alt} width="900" height="600" /></span></Slide>
          <span className="who-spark" aria-hidden="true"><Spark size={32} /></span>
          <Slide from="right-soft" late className="who-text"><h2>{s.who.title}</h2><Paragraphs text={s.who.text} />{s.who.quote && <p className="quote">{s.who.quote}</p>}</Slide>
        </section>
      )}
      {s.services && (
        <section id="services" className="wrap verticals">
          <div className="split-head"><div>{s.services.eyebrow && <p className="eyebrow">{s.services.eyebrow}</p>}<h2>{s.services.title}</h2></div>{s.services.intro && <p>{s.services.intro}</p>}</div>
          {s.services.items.map((v, i) => (
            <Slide key={i} late from={i % 2 ? 'card-right' : 'card-left'}>
              <article className={`vertical ${i % 2 ? 'flip' : ''} ${i % 4 === 0 || i % 4 === 3 ? 'solid' : ''}`}>
                <img src={v.image} alt={v.image_alt} width="1300" height="740" loading="lazy" />
                <div><span className="num" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span><ArrowUpRight className="go" aria-hidden="true" /><h3><A href={v.url}>{v.title}</A></h3><p>{v.text}</p></div>
              </article>
            </Slide>
          ))}
        </section>
      )}
      {s.approach && (
        <section id="approach" className="dark-band approach">
          <svg className="arcs" viewBox="0 0 842 842" aria-hidden="true"><circle cx="421" cy="421" r="420" /><circle cx="421" cy="421" r="310" strokeDasharray="6 6" /></svg>
          {s.approach.eyebrow && <p className="eyebrow">{s.approach.eyebrow}</p>}<h2>{s.approach.title}</h2>
          <div className="compass-grid"><Compass /><div className="sides">{[0, 1].map((side) => <ul key={side}>{s.approach.items.map((v, i) => i % 2 === side && <li key={i} style={{ order: i }}><h3>{v.title}</h3><p>{v.text}</p></li>)}</ul>)}</div></div>
        </section>
      )}
      {s.why && (
        <section id="why" className="wrap why">
          <div><h2>{s.why.title}</h2>{s.why.number && <div className="fifty"><Counter value={String(s.why.number)} /><i aria-hidden="true"><Spark size={46} /></i></div>}</div>
          <CheckList items={s.why.items} />
        </section>
      )}
      {s.cta && <Cta c={s.cta} home />}
    </>
  )
}
