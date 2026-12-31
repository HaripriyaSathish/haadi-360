import { Button, CheckList, Cta, Lines, Orbits, Reveal } from './ui.jsx'

export function Services({ s, name }) {
  return (
    <>
      {s.hero ? (
        <section id="hero" className="wrap services-hero">
          <Orbits />
          <div><h1><Lines text={s.hero.title} /></h1>{s.hero.text && <p>{s.hero.text}</p>}</div>
          <div className="mosaic">{s.hero.images.map((m, i) => <img key={i} src={m.image} alt={m.image_alt} width="900" height="600" />)}</div>
        </section>
      ) : <h1 className="sr">{name}</h1>}
      {s.banner && <section id="banner" className="green-banner"><h2>{s.banner.title}</h2></section>}
      {['education', 'learning', 'talent', 'business'].map((k, i) => s[k] && (
        <Reveal as="section" at={.25} id={k} key={k} className={`service ${i % 2 ? 'tint' : ''}`}>
          <div className="wrap">
            <div className="service-photo"><img className={`shape-${i}`} src={s[k].image} alt={s[k].image_alt} width="1300" height="975" /></div>
            <div className="service-text"><h2>{s[k].title}</h2><p>{s[k].text}</p><CheckList items={s[k].points} /><div className="btns">{s[k].buttons.map((b, j) => <Button key={j} href={b.url} file={b.file}>{b.label}</Button>)}</div></div>
          </div>
        </Reveal>
      ))}
      {s.cta && <Cta c={s.cta} spark />}
    </>
  )
}
