'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Public_Sans, IBM_Plex_Mono } from 'next/font/google';
import { bestEdge, fairValue, type Asset, type EdgeMarket } from '@/lib/edge';
import type { Signal } from '@/lib/signals';
import { GapStrip } from '@/app/components/terminal/ui';
import '@/app/landing.css';

const ui = Public_Sans({ subsets: ['latin'], weight: ['400', '500', '600', '700'], variable: '--font-ui' });
const num = IBM_Plex_Mono({ subsets: ['latin'], weight: ['400', '500'], variable: '--font-num' });

interface Row { q: string; p: number; v24: number; cat: string; venue: 'p' | 'k'; img?: string }
type AssetInfo = Record<Asset, { spot: number | null; vol: number | null }>;

const pct = (p: number) => (p * 100).toFixed(p < 0.1 ? 1 : 0) + '%';
const usdK = (n: number) => n >= 1e6 ? `$${(n / 1e6).toFixed(2)}M` : `$${(n / 1e3).toFixed(1)}K`;

// [name, logo, invert to white, show name beside icon, logo height px (default 20)]
const PARTNERS: [string, string?, boolean?, boolean?, number?][] = [
  ['Polymarket', '/logos/polymarket.png', true], ['Kalshi', '/logos/kalshi.svg'], ['CoinGecko', '/logos/coingecko.svg', false, false, 24], ['Phoenix', '/logos/phoenix.svg'], ['World', '/logos/world.png', false, false, 34],
  ['Jupiter', '/logos/jupiter.svg'], ['MoonPay', '/logos/moonpay.svg'], ['Privy', '/logos/privy.svg', true], ['Phantom', '/logos/phantom.svg', true],
  ['Solflare', '/logos/solflare.svg', true], ['DFlow', '/logos/dflow.svg', false, true], ['SNS', '/logos/sns.svg', false, true],
  ['AllDomains', '/logos/alldomains.svg'], ['Solana', '/logos/solana.svg'],
];

const ERAS = [
  ['1865', 'The telegraph', 'News that took days by horse arrived in minutes. Whoever read the wire first traded first.', '/landing/military-telegraph-operators-in-richmond-virginia-june.jpg', 'Military telegraph operators seated outside their tents in Richmond, Virginia, 1865'],
  ['1900', 'The stock ticker', 'Prices printed on paper tape as they changed. Offices paid every month to have one.', '/landing/stock-ticker-western-union-oakland-museum-of.jpg', 'A Western Union stock ticker under a glass dome, printing prices on paper tape'],
  ['1921', 'The Curb Market', 'Traders moved inside from the street, but the rule stayed the same: be first to the price.', '/landing/new-york-curb-market-37484099131.jpg', 'The stone front of the New York Curb Market building'],
  ['Today', 'The trading floor', 'Screens replaced paper. The edge became software.', '/landing/stock-exchange-trading-floor.jpg', 'A modern stock exchange trading floor with rows of desks and screens'],
  ['Now', 'Crada', 'The same head start, for prediction markets: every price, what moved it, and who is trading.', '', ''],
] as const;

const PLANS = [
  { n: 'Free', p: '$0', per: 'forever', inc: 'Every market, market pages, search, and five signals a day.', cta: 'Start free' },
  { n: 'Pro', p: '$9.99', per: 'a month', was: 'Launch price. $14.99 after.', inc: 'All signals, the leaderboard and following top traders, 30 AI explanations a month and alerts in the app.', cta: 'Get Pro' },
  { n: 'Max', p: '$24.99', per: 'a month', was: 'Launch price. $34.99 after.', inc: 'Everything in Pro, plus 150 AI explanations, Telegram alerts, large-wallet alerts and priority support.', cta: 'Get Max' },
  { n: 'Enterprise', p: 'Custom', per: '', inc: 'API access, your own signal rules, custom data feeds and a service agreement.', cta: 'Talk to us' },
];

export default function Landing({ onEnter }: { onEnter: () => void }) {
  const [poly, setPoly] = useState<Row[]>([]);
  const [kal, setKal] = useState<Row[]>([]);
  const [edge, setEdge] = useState<{ markets: EdgeMarket[]; assets: AssetInfo } | null>(null);
  const [signals, setSignals] = useState<Signal[]>([]);
  const [moved, setMoved] = useState<{ ticker: string; title: string; h: { t: number; p: number }[] } | null>(null);
  const [cat, setCat] = useState('all');
  const [fi, setFi] = useState(0);
  const [era, setEra] = useState(0);
  const [mult, setMult] = useState(1);
  const [plan, setPlan] = useState(1);

  useEffect(() => {
    fetch('/api/markets').then(r => r.json()).then(d => setPoly((d.markets ?? []).map((m: { question: string; probability: number; volume24h: number; category: string; image?: string }) => ({ q: m.question, p: m.probability, v24: m.volume24h, cat: m.category, venue: 'p' as const, img: m.image })))).catch(() => {});
    fetch('/api/dflow').then(r => r.json()).then(d => setKal((d.markets ?? []).filter((m: { yesPct: number | null }) => m.yesPct != null).map((m: { question: string; yesPct: number; volume24h: number; category: string; image?: string }) => ({ q: m.question, p: m.yesPct / 100, v24: m.volume24h, cat: m.category, venue: 'k' as const, img: m.image })))).catch(() => {});
    fetch('/api/edge').then(r => r.json()).then(d => d.markets && setEdge(d)).catch(() => {});
    fetch('/api/signals').then(r => r.json()).then(d => {
      setSignals(d.signals ?? []);
      const mv = (d.signals as Signal[] ?? []).find(s => s.kind === 'move' && s.venue === 'Kalshi' && !s.thin);
      const ticker = mv?.href.split('/kalshi/')[1] ?? 'KXBTCMINY-27JAN01-45000.00';
      fetch(`/api/kalshi/${ticker}/history`).then(r => r.json()).then(h => setMoved({ ticker, title: mv?.title ?? 'BTC dips to $45,000 before 2027', h: (h.history ?? []).slice(-30) })).catch(() => {});
    }).catch(() => {});
  }, []);

  const ALL = useMemo(() => [...poly, ...kal].sort((a, b) => b.v24 - a.v24), [poly, kal]);
  const priced = useMemo(() => (edge?.markets ?? []).map(m => {
    const a = edge!.assets[m.asset];
    const f = a.spot && a.vol ? fairValue(m, a.spot, a.vol * mult) : m.fair;
    return { ...m, f, ...bestEdge(f, m.yesAsk, m.noAsk) };
  }), [edge, mult]);
  const base = useMemo(() => (edge?.markets ?? []).map(m => ({ side: m.side, edge: m.edge })), [edge]);
  const mis = priced.filter(m => m.edge > 0.01).length;
  const flips = priced.filter((m, i) => m.edge > 0.01 && base[i]?.edge > 0.01 && m.side !== base[i].side).length;

  const rowsFor = (c: string, n: number) => ALL.filter(r => c === 'all' || r.cat === c).slice(0, n);
  const marketRows = (rows: Row[], vol = true) => rows.map((m, i) => (
    <tr key={i}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <td><div className="qc">{m.img ? <img src={m.img} alt="" /> : null}<span>{m.q}</span></div></td>
      <td><span className={`ven ${m.venue}`}><i />{m.venue === 'p' ? 'Polymarket' : 'Kalshi'}</span></td>
      <td className="r num">{pct(m.p)}</td>
      {vol && <td className="r num">{usdK(m.v24)}</td>}
    </tr>
  ));

  const FEATS = [
    { t: 'Every market in one place', s: 'Polymarket and Kalshi side by side, sorted by what people are trading right now.',
      p: <><div className="fh"><b>Markets</b><span className="faint">Most traded, 24h</span></div><table><tbody>{marketRows(rowsFor('all', 7), false)}</tbody></table></> },
    { t: 'See why it moved', s: 'Every market page puts the price next to the news and the real-world price that drives it.',
      p: (() => {
        const h = moved?.h ?? [], W = 640, Hh = 200;
        if (h.length < 2) return <div className="fh"><b>Loading…</b></div>;
        const X = (i: number) => 18 + i / (h.length - 1) * (W - 36), Y = (v: number) => 30 + (1 - v / Math.max(0.5, ...h.map(x => x.p))) * (Hh - 50);
        const first = h[h.length - 2].p, lastP = h[h.length - 1].p;
        return <><div className="fh"><b>{moved!.title}</b><span className="num">{pct(lastP)}</span></div>
          <svg width={W} height={Hh} style={{ display: 'block' }}><polyline fill="none" stroke="#7c3aed" strokeWidth={2} points={h.map((p, i) => `${X(i)},${Y(p.p)}`).join(' ')} />
            <line x1={X(h.length - 1)} x2={X(h.length - 1)} y1={24} y2={Hh - 10} stroke="#3a3a41" />
            <text x={X(h.length - 1) - 8} y={20} textAnchor="end" fill="#f5f5f6" fontSize={12}>Last day: {pct(first)} → {pct(lastP)}</text></svg></>;
      })() },
    { t: 'Follow the money', s: 'Signals flag big moves, trades over $20,000 and prices that differ between venues.',
      p: <><div className="fh"><b>Signals</b><span className="faint">Large trades</span></div><table><tbody>{signals.filter(s => s.kind === 'whale').slice(0, 6).map(s => <tr key={s.id}><td><span style={{ whiteSpace: 'normal' }}>{s.title}</span><div className="faint" style={{ fontSize: 12 }}>{s.detail}</div></td><td className="r num">${Math.round(s.size).toLocaleString()}</td></tr>)}</tbody></table></> },
    { t: 'Spot mispriced crypto markets', s: 'Crada Edge works out a fair price for Bitcoin, Ether and Solana markets and shows where the crowd is off.',
      p: <><div className="fh"><b>Edge</b><span className="faint">Market vs fair price</span></div><table><tbody>{[...priced].sort((a, b) => b.edge - a.edge).slice(0, 6).map(m => <tr key={m.ticker}><td>{m.asset} {m.label.toLowerCase()}</td><td><GapStrip market={m.mid ?? m.yesAsk ?? 0} fair={m.f} width={120} /></td><td className="r">{m.side && <span className={`side-${m.side}`}>Buy {m.side.toUpperCase()}</span>}</td></tr>)}</tbody></table></> },
    { t: 'Track what you own', s: 'Your positions on every venue in one view, with what each is worth right now.',
      p: <><div className="fh"><b>Portfolio</b><span className="faint">Connect a wallet to see yours</span></div><table><tbody><tr><td>Kalshi positions on Solana</td><td className="r faint">via DFlow</td></tr><tr><td>Polymarket positions</td><td className="r faint">by wallet</td></tr><tr><td>Perp hedges</td><td className="r faint">Phoenix</td></tr><tr><td>USDC and SOL balances</td><td className="r faint">Solana</td></tr></tbody></table></> },
  ];

  const P = PLANS[plan];
  const partners = PARTNERS.map(([n, src, inv, withName, h], i) => (
    // eslint-disable-next-line @next/next/no-img-element
    <span key={i}>{src ? <img src={src} alt={n} className={inv ? 'inv' : ''} style={h ? { height: h } : undefined} /> : null}{!src || withName ? n : null}</span>
  ));

  return (
    <div className={`landing ${ui.variable} ${num.variable}`}>
      <header className="wrap">
        <nav className="nav" aria-label="Main">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <Link href="/"><img src="/crada-logo.png" alt="Crada" width={1600} height={800} /></Link>
          <ul>
            <li><a href="#features">Features</a></li><li><a href="#edge">Edge</a></li><li><a href="#pricing">Pricing</a></li><li><button onClick={onEnter} style={{ background: 'none', border: 0, color: 'var(--soft)', cursor: 'pointer' }}>Sign in</button></li>
            <li><button className="btn" onClick={onEnter}>Open the terminal</button></li>
          </ul>
        </nav>
      </header>

      <main>
        <div className="hero wrap">
          <h1>Prediction markets, made easy.</h1>
          <p className="lede">Crada is a Bloomberg-style terminal for prediction markets. See the odds on Polymarket and Kalshi side by side, what moved them, and who is trading, all in one place.</p>
          <div className="acts"><button className="btn" onClick={onEnter}>Open the terminal</button><a className="btn ghost" href="#features">See what&apos;s inside</a></div>
          <div className="stage" aria-label="The Crada terminal, live">
            <div className="stage-inner">
              <div className="frag" data-ui>
                <div className="fh"><b>Markets</b>
                  <div className="ftabs" role="tablist">{[['all', 'All'], ['crypto', 'Crypto'], ['politics', 'Politics'], ['sports', 'Sports']].map(([k, l]) => <button key={k} role="tab" aria-selected={k === cat} onClick={() => setCat(k)}>{l}</button>)}</div>
                  <span className="faint">Most traded, 24h</span></div>
                <table><thead><tr><th>Market</th><th>Venue</th><th className="r">Chance</th><th className="r">24h volume</th></tr></thead><tbody>{marketRows(rowsFor(cat, 6))}</tbody></table>
              </div>
            </div>
          </div>
        </div>

        <div className="powered" aria-label="Powered by">
          <p>Powered by</p>
          <div className="ticker">{partners}<span aria-hidden="true" style={{ display: 'contents' }}>{partners}</span></div>
        </div>

        <section className="wrap" id="features" aria-labelledby="fH">
          <h2 className="sec-h" id="fH">Everything you need to trade prediction markets</h2>
          <p className="sec-p">A prediction market lets you buy a share in an outcome, like &ldquo;Will Bitcoin fall below $45,000?&rdquo;. The price is the crowd&apos;s guess of the chance it happens. Crada shows you all of them, and why they move.</p>
          <div className="feat">
            <ul className="flist" role="tablist" aria-label="Terminal features">
              {FEATS.map((f, i) => <li key={f.t}><button role="tab" aria-selected={i === fi} onClick={() => setFi(i)}><b>{f.t}</b><small>{f.s}</small></button></li>)}
            </ul>
            <div className="fstage"><div className="frag" data-ui>{FEATS[fi].p}</div></div>
          </div>
        </section>

        <section className="wrap" aria-labelledby="tmH">
          <h2 className="sec-h" id="tmH">Traders have always paid to know first</h2>
          <div className="tm">
            <div className="tm-view">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {ERAS.slice(0, 4).map(([y, , , src, alt], i) => <img key={y} src={src} alt={alt} className={i === era ? 'on' : ''} loading={i ? 'lazy' : undefined} style={i === 1 ? { objectPosition: 'center 35%' } : undefined} />)}
              <div className={`tm-now ${era === 4 ? 'on' : ''}`}><div className="frag" data-ui><div className="fh"><b>Markets</b><span className="faint">Live</span></div><table><tbody>{rowsFor('all', 5).map((m, i) => <tr key={i}><td><div className="qc"><span>{m.q}</span></div></td><td className="r num">{pct(m.p)}</td></tr>)}</tbody></table></div></div>
            </div>
            <div>
              <div className="tm-year">{ERAS[era][0]}</div>
              <p className="tm-cap">{ERAS[era][1]}</p>
              <p className="tm-sub">{ERAS[era][2]}</p>
              <input type="range" min={0} max={4} step={1} value={era} onChange={e => setEra(+e.target.value)} aria-label="Move through time" />
              <div className="eras">{ERAS.map(([y], i) => <button key={y} aria-pressed={i === era} onClick={() => setEra(i)}>{y}</button>)}</div>
            </div>
          </div>
        </section>

        <div id="edge" className={`show ${mult > 1.25 ? 'wild' : ''}`} aria-labelledby="showH">
          <div className="copy">
            <h2 className="sec-h" id="showH" style={{ fontSize: 'clamp(28px,2.6vw,40px)' }}>Try Crada Edge</h2>
            <p>For Bitcoin, Ether and Solana markets, Crada works out what the price should be. Drag the slider to say how wild you think crypto will get, and watch the answers change.</p>
            <p className="flip">{edge ? `${mis} of ${priced.length} crypto markets look mispriced${flips ? `, and ${flips} now point the other way` : ''}.` : 'Pricing every crypto market…'}</p>
          </div>
          <div className="bigctl" data-ui>
            <div className="lbl"><span>How wild will crypto get?</span><span className="num">{mult < 0.8 ? 'Calmer' : mult > 1.25 ? 'Wilder' : 'About the same'}</span></div>
            <div className="sub num">{mult.toFixed(2)}× the last 90 days</div>
            <input type="range" min={0.5} max={2} step={0.01} value={mult} onChange={e => setMult(+e.target.value)} aria-label="How wild crypto will get, compared with the last 90 days" />
            <div className="scale"><span>Calmer</span><span>Like the last 90 days</span><span>Wilder</span></div>
          </div>
        </div>

        <section className="wrap pricing" id="pricing" aria-label="Pricing">
          <ul className="plans">{PLANS.map((p, i) => <li key={p.n}><button aria-pressed={i === plan} onClick={() => setPlan(i)} onFocus={() => setPlan(i)}>{p.n}</button></li>)}</ul>
          <div className="plan-stage" aria-live="polite">
            <div className="price">{P.p}<span className="per">{P.per}</span></div>
            {P.was && <p className="was">{P.was}</p>}
            <p className="inc">{P.inc}</p>
            {P.n === 'Enterprise' ? <a className="btn" href="mailto:hello@crada.fun">{P.cta}</a> : <button className="btn" onClick={onEnter}>{P.cta}</button>}
          </div>
        </section>

        <section className="wrap faq" aria-labelledby="faqH">
          <h2 id="faqH">Questions</h2>
          <div>
            {[
              ['What is a prediction market?', "A market where you buy shares in an outcome. A share pays $1 if it happens and $0 if it doesn't, so a share priced at 40¢ means the crowd thinks there's a 40% chance."],
              ['Is Crada a betting site?', 'No. Crada is the screen you look at before you trade. You trade on Kalshi, Polymarket or Phoenix with your own account and wallet. Crada never holds your money.'],
              ['Where does the data come from?', 'Straight from the markets themselves (Polymarket and Kalshi), prices from CoinGecko, perps from Phoenix, and news from public sources.'],
              ['What are signals?', 'Alerts for things worth a look: a market that moved a lot, a very large trade, or the same question priced differently on two venues.'],
              ['What is Crada Edge?', "An extra tool for crypto markets. It works out a fair price from Bitcoin's, Ether's or Solana's real price and how much they move, then shows where the market looks too high or too low. It's a model, not advice."],
              ['How do I sign in?', 'With your email, or a Solana wallet like Phantom or Solflare.'],
            ].map(([q, a], i) => <details key={q} name="faq" open={i === 0}><summary>{q}<span className="plus" aria-hidden="true" /></summary><p>{a}</p></details>)}
          </div>
        </section>
      </main>

      <footer className="ofoot">
        <div className="grid">
          <div className="brand">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/crada-logo.png" alt="Crada" width={1600} height={800} />
            <p>The premium intelligence layer for prediction markets. Know before the odds move.</p>
            <div className="soc">
              <a href="https://x.com/cradaHQ" target="_blank" rel="noreferrer" aria-label="Crada on X"><svg width="16" height="16" viewBox="0 0 24 24" fill="#fff"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" /></svg></a>
              <a href="#" aria-label="Docs"><svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="#fff" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg></a>
              <a href="mailto:hello@crada.fun" aria-label="Email"><svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="#fff" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg></a>
            </div>
          </div>
          <div><h4>Ecosystem</h4><ul>{['Markets', 'Signals', 'Whale Watch', 'Terminal Access'].map(x => <li key={x}><button onClick={onEnter}>{x}</button></li>)}</ul></div>
          <div><h4>Developers</h4><ul>{['API Reference', 'SDK Docs', 'System Status'].map(x => <li key={x}><a href="#">{x}</a></li>)}</ul></div>
          <div className="nl"><h4>Newsletter</h4><form className="news" onSubmit={e => e.preventDefault()}><input type="email" placeholder="your@email.com" aria-label="Your email" /><button>JOIN</button></form></div>
        </div>
        <div className="bottom"><p>© 2026 Crada Intelligence Labs</p><p>&ldquo;Know before the odds move.&rdquo;</p></div>
        <p className="credits">Photos: <a href="https://commons.wikimedia.org/w/index.php?curid=25767227">Military telegraph operators, Richmond, 1865</a>, CC0; <a href="https://commons.wikimedia.org/w/index.php?curid=37637211">Stock ticker, Western Union</a> by Daderot, CC0; <a href="https://commons.wikimedia.org/w/index.php?curid=74145003">New York Curb Market</a> by Billie Grace Ward, <a href="https://creativecommons.org/licenses/by/2.0/">CC BY 2.0</a>; <a href="https://commons.wikimedia.org/w/index.php?curid=82528018">Stock exchange trading floor</a> by S.aderogba, <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>. Via Wikimedia Commons. Market data by Polymarket, Kalshi and CoinGecko API.</p>
      </footer>
    </div>
  );
}
