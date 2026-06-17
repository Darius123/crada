'use client'

import { useState, useMemo } from 'react'

// Replace with your Formspree form ID (formspree.io → New Form → copy the ID)
const FORMSPREE_ID = 'xlgkkgbo'

interface Investor {
  id: string
  name: string
  role: string
  twitter: string
}

const INVESTORS: Investor[] = [
  { id: 'balaji', name: 'Balaji Srinivasan', role: 'Serial entrepreneur, angel investor', twitter: 'balajis' },
  { id: 'naval', name: 'Naval Ravikant', role: 'AngelList co-founder, angel investor', twitter: 'naval' },
  { id: 'shayne', name: 'Shayne Coplan', role: 'Founder, Polymarket', twitter: 'ShayneCoplan' },
  { id: 'anatoly', name: 'Anatoly Yakovenko', role: 'Co-founder, Solana', twitter: 'aeyakovenko' },
  { id: 'raj', name: 'Raj Gokal', role: 'Co-founder, Solana', twitter: 'rajgokal' },
  { id: 'yash', name: 'Yash Agarwal', role: 'SuperteamDAO, Solana ecosystem', twitter: 'yashhsm' },
  { id: 'varun', name: 'Varun Srinivasan', role: 'Co-founder, Farcaster', twitter: 'varunsrin' },
  { id: 'dan', name: 'Dan Romero', role: 'Co-founder, Farcaster / Ex-Coinbase VP', twitter: 'dwr' },
  { id: 'stani', name: 'Stani Kulechov', role: 'Founder, Aave', twitter: 'StaniKulechov' },
  { id: 'kain', name: 'Kain Warwick', role: 'Founder, Synthetix', twitter: 'kaiynne' },
  { id: 'santiago', name: 'Santiago Santos', role: 'Crypto angel investor', twitter: 'santiagoroel' },
  { id: 'joel', name: 'Joel John', role: 'Founder, Decentralised.co', twitter: 'joel_john95' },
  { id: 'meltem', name: 'Meltem Demirors', role: 'Crypto investor & ex-CSO, CoinShares', twitter: 'Melt_Dem' },
  { id: 'ryan', name: 'Ryan Selkis', role: 'Co-founder, Messari', twitter: 'twobitidiot' },
  { id: 'sandeep', name: 'Sandeep Nailwal', role: 'Co-founder, Polygon', twitter: 'sandeepnailwal' },
  { id: 'mable', name: 'Mable Jiang', role: 'Founder, Trends / ex-Multicoin Capital', twitter: 'Mable_Jiang' },
  { id: 'dingaling', name: 'dingaling', role: 'NFT & Crypto angel investor', twitter: 'dingalingts' },
  { id: 'tyler', name: 'Tyler Winklevoss', role: 'Co-founder, Gemini', twitter: 'tylerwinklevoss' },
  { id: 'tim-draper', name: 'Tim Draper', role: 'Founder, Draper Associates', twitter: 'TimDraper' },
  { id: 'mark-cuban', name: 'Mark Cuban', role: 'Serial entrepreneur, Shark Tank investor', twitter: 'mcuban' },
  { id: 'olaf', name: 'Olaf Carlson-Wee', role: 'Founder & CEO, Polychain Capital', twitter: 'olafolsson' },
  { id: 'joel-monegro', name: 'Joel Monegro', role: 'Partner, Placeholder VC', twitter: 'jmonegro' },
  { id: 'packy', name: 'Packy McCormick', role: 'Founder, Not Boring Capital', twitter: 'packym' },
  { id: 'mert', name: 'Mert Mumtaz', role: 'CEO & Co-founder, Helius', twitter: '0xMert_' },
  { id: 'tristan', name: 'Tristan Frizza', role: 'Founder, Zeta Markets', twitter: 'tfrizzle' },
  { id: 'cobie', name: 'Cobie', role: 'Crypto investor, UpOnly co-host', twitter: 'cobie' },
  { id: 'pomp', name: 'Anthony Pompliano', role: 'Founder, Professional Capital Management', twitter: 'APompliano' },
  { id: 'raoul', name: 'Raoul Pal', role: 'CEO, Real Vision', twitter: 'RaoulGMI' },
  { id: 'niraj', name: 'Niraj Pant', role: 'Co-founder, Ritual AI / ex-Polychain', twitter: 'nirajrpant' },
  { id: 'nic-carter', name: 'Nic Carter', role: 'Partner, Castle Island Ventures', twitter: 'nic__carter' },
  { id: 'tushar', name: 'Tushar Jain', role: 'Co-founder, Multicoin Capital', twitter: 'TusharJain_' },
  { id: 'kyle-samani', name: 'Kyle Samani', role: 'Co-founder, Multicoin Capital', twitter: 'KyleSamani' },
  { id: 'dcfgod', name: 'DCF God', role: 'Crypto analyst & angel investor', twitter: 'DCFgod' },
  { id: 'mike-dudas', name: 'Mike Dudas', role: 'Founder, 6th Man Ventures / Co-founder, The Block', twitter: 'mdudas' },
  { id: 'jason-yanowitz', name: 'Jason Yanowitz', role: 'Co-founder, Blockworks', twitter: 'JasonYanowitz' },
  { id: 'austin-federa', name: 'Austin Federa', role: 'Co-founder, DoubleZero / ex-Solana Foundation', twitter: 'Austin_Federa' },
  { id: 'chris-burniske', name: 'Chris Burniske', role: 'Partner, Placeholder VC', twitter: 'cburniske' },
  { id: 'defi-dad', name: 'DeFi Dad', role: 'DeFi investor & educator', twitter: 'DeFi_Dad' },
  { id: 'alex-svanevik', name: 'Alex Svanevik', role: 'CEO, Nansen', twitter: 'AlexSvanevik' },
  { id: 'hayden', name: 'Hayden Adams', role: 'Founder, Uniswap', twitter: 'haydenzadams' },
  { id: 'leshner', name: 'Robert Leshner', role: 'Founder, Compound / Superstate', twitter: 'rleshner' },
  { id: 'cronje', name: 'Andre Cronje', role: 'Founder, Yearn Finance / Fantom', twitter: 'AndreCronjeTech' },
  { id: 'sam-kazemian', name: 'Sam Kazemian', role: 'Founder, Frax Finance', twitter: 'samkazemian' },
  { id: 'rune', name: 'Rune Christensen', role: 'Founder, MakerDAO / Sky', twitter: 'RuneKristensen' },
  { id: 'haseeb', name: 'Haseeb Qureshi', role: 'Managing Partner, Dragonfly Capital', twitter: 'hosseeb' },
  { id: 'tom-schmidt', name: 'Tom Schmidt', role: 'Partner, Dragonfly Capital', twitter: 'tomhschmidt' },
  { id: 'chris-dixon', name: 'Chris Dixon', role: 'General Partner, a16z crypto', twitter: 'cdixon' },
  { id: 'arianna', name: 'Arianna Simpson', role: 'General Partner, a16z crypto', twitter: 'ariannasimpson' },
  { id: 'paul-vera', name: 'Paul Veradittakit', role: 'Partner, Pantera Capital', twitter: 'pveradittakit' },
  { id: 'spencer-noon', name: 'Spencer Noon', role: 'Partner, Variant Fund', twitter: 'spencernoon' },
  { id: 'jesse-walden', name: 'Jesse Walden', role: 'Founder, Variant Fund', twitter: 'jessewldn' },
  { id: 'vance', name: 'Vance Spencer', role: 'Co-founder, Framework Ventures', twitter: 'spencecoin' },
  { id: 'kinjal', name: 'Kinjal Shah', role: 'Partner, Blockchain Capital', twitter: 'kinjal_nyc' },
  { id: 'linda-xie', name: 'Linda Xie', role: 'Co-founder, Scalar Capital', twitter: 'ljxie' },
  { id: 'joe-mccann', name: 'Joe McCann', role: 'Founder & CIO, Asymmetric', twitter: 'joemccann' },
  { id: 'travis-kling', name: 'Travis Kling', role: 'Founder, Ikigai Asset Management', twitter: 'travis_kling' },
  { id: 'matt-huang', name: 'Matt Huang', role: 'Co-founder, Paradigm', twitter: 'matthuang' },
  { id: 'avichal', name: 'Avichal Garg', role: 'Co-founder, Electric Capital', twitter: 'avichal' },
  { id: 'tekin', name: 'Tekin Salimi', role: 'Founder, dao5', twitter: 'tek_salimi' },
  { id: 'ryan-adams', name: 'Ryan Sean Adams', role: 'Co-founder, Bankless', twitter: 'RyanSAdams' },
  { id: 'david-hoffman', name: 'David Hoffman', role: 'Co-founder, Bankless', twitter: 'TrustlessState' },
  { id: 'camila', name: 'Camila Russo', role: 'Founder, The Defiant', twitter: 'CamiRusso' },
  { id: 'laura-shin', name: 'Laura Shin', role: 'Host, Unchained Podcast', twitter: 'laurashin' },
  { id: 'willy-woo', name: 'Willy Woo', role: 'On-chain analyst & investor', twitter: 'woonomic' },
  { id: 'arthur-hayes', name: 'Arthur Hayes', role: 'Co-founder, BitMEX / Maelstrom', twitter: 'CryptoHayes' },
  { id: 'novogratz', name: 'Mike Novogratz', role: 'CEO, Galaxy Digital', twitter: 'novogratz' },
  { id: 'jack', name: 'Jack Dorsey', role: 'CEO, Block (Square)', twitter: 'jack' },
  { id: 'chamath', name: 'Chamath Palihapitiya', role: 'CEO, Social Capital', twitter: 'chamath' },
  { id: 'matthew-roszak', name: 'Matthew Roszak', role: 'Co-founder, Tally Capital', twitter: 'matthewroszak' },
  { id: 'punk6529', name: 'Punk6529', role: 'NFT collector / crypto investor', twitter: 'punk6529' },
  { id: 'kevin-rose', name: 'Kevin Rose', role: 'Founder, PROOF / Moonbirds', twitter: 'kevinrose' },
  { id: 'gmoney', name: 'Gmoney', role: 'NFT investor & Web3 entrepreneur', twitter: 'gmoneyNFT' },
  { id: 'muneeb', name: 'Muneeb Ali', role: 'Co-founder, Stacks (Bitcoin L2)', twitter: 'muneeb' },
  { id: 'hsaka', name: 'Hsaka', role: 'Crypto trader & investor', twitter: 'HsakaTrades' },
  { id: 'frank-degods', name: 'Frank DeGods', role: 'Founder, DeGods / Dust Labs', twitter: 'frankdegods' },
  { id: 'vibhu', name: 'Vibhu Norby', role: 'Developer Growth, Solana Foundation', twitter: 'vibhu' },
  { id: 'brian-friel', name: 'Brian Friel', role: 'Developer Relations, Phantom', twitter: 'brian_friel9' },
  { id: 'nader', name: 'Nader Dabit', role: 'Developer advocate & Web3 investor', twitter: 'dabit3' },
  { id: 'lyn-alden', name: 'Lyn Alden', role: 'Macro investor & analyst', twitter: 'LynAldenContact' },
  { id: 'andrew-keys', name: 'Andrew Keys', role: 'Co-founder, DARMA Capital', twitter: 'AndrewKeys' },
  { id: 'ashwin', name: 'Ashwin Ramachandran', role: 'Partner, Dragonfly Capital', twitter: 'ashwinrr' },
  { id: 'jake-brukhman', name: 'Jake Brukhman', role: 'Founder, CoinFund', twitter: 'jbrukh' },
  { id: 'alex-pack', name: 'Alex Pack', role: 'Co-founder, Hack VC', twitter: 'alexapack' },
  { id: 'teng-yan', name: 'Teng Yan', role: 'Founder, Chain of Thought / ex-Delphi Digital', twitter: '0xPrismatic' },
  { id: 'jose-macedo', name: 'Jose Macedo', role: 'Partner, Delphi Digital', twitter: 'josemazorra' },
  { id: 'ali-yahya', name: 'Ali Yahya', role: 'General Partner, a16z crypto', twitter: 'ali01' },
  { id: 'sam-williams', name: 'Sam Williams', role: 'Founder, Arweave', twitter: 'samecwilliams' },
  { id: 'luca-netz', name: 'Luca Netz', role: 'CEO, Pudgy Penguins', twitter: 'LucaNetz' },
  { id: 'robbie-petersen', name: 'Robbie Petersen', role: 'Researcher, Delphi Digital', twitter: '0xRobbie' },
  { id: 'adam-cochran', name: 'Adam Cochran', role: 'Partner, Cinneamhain Ventures', twitter: 'adamscochran' },
  { id: 'neeraj', name: 'Neeraj Agrawal', role: 'Comms, Coin Center / Crypto investor', twitter: 'NeerajKA' },
  { id: 'dani-grant', name: 'Dani Grant', role: 'Founder, Jam Fund', twitter: 'thedanigrant' },
  { id: 'vinny-lingham', name: 'Vinny Lingham', role: 'Co-founder, Civic Technologies', twitter: 'VinnyLingham' },
  { id: 'malaika', name: 'Malaika Ajani', role: 'Partner, Blockchain Africa / crypto investor', twitter: 'MalaikaAjani' },
]

export default function IntroPage() {
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [search, setSearch] = useState('')
  const [senderName, setSenderName] = useState('')
  const [senderEmail, setSenderEmail] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const filtered = useMemo(
    () =>
      search.trim()
        ? INVESTORS.filter(
            (i) =>
              i.name.toLowerCase().includes(search.toLowerCase()) ||
              i.role.toLowerCase().includes(search.toLowerCase()),
          )
        : INVESTORS,
    [search],
  )

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const handleSubmit = async () => {
    if (!senderName.trim() || !senderEmail.trim()) {
      setError('Please enter your name and email.')
      return
    }
    if (selected.size === 0) {
      setError('Please select at least one investor you know.')
      return
    }
    setError('')
    setSubmitting(true)

    const selectedList = INVESTORS.filter((i) => selected.has(i.id))
      .map((i) => `• ${i.name} (@${i.twitter}) — ${i.role}`)
      .join('\n')

    try {
      const res = await fetch(`https://formspree.io/f/${FORMSPREE_ID}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          _subject: `Warm intro connections from ${senderName}`,
          _replyto: senderEmail,
          name: senderName,
          email: senderEmail,
          investors: selectedList,
          count: selected.size,
        }),
      })

      if (!res.ok) throw new Error('Submission failed')
      setSubmitted(true)
    } catch {
      setError('Something went wrong. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  if (submitted) {
    return (
      <div style={styles.page}>
        <div style={styles.successWrap}>
          <div style={styles.successIcon}>✓</div>
          <h2 style={styles.successTitle}>Got it, thank you!</h2>
          <p style={styles.successText}>
            Darius will reach out to you shortly with a short blurb you can
            forward to each connection.
          </p>
          <p style={styles.successSub}>
            You flagged <strong style={{ color: '#7c3aed' }}>{selected.size} investor{selected.size !== 1 ? 's' : ''}</strong>
          </p>
        </div>
      </div>
    )
  }

  return (
    <div style={styles.page}>
      {/* Header */}
      <div style={styles.header}>
        <div style={styles.badge}>Crada · Pre-seed</div>
        <h1 style={styles.title}>Hey Legend, do you know any of these investors?</h1>
        <p style={styles.subtitle}>
          I&apos;m raising a $100K pre-seed for{' '}
          <a href="https://crada.fun" target="_blank" rel="noreferrer" style={styles.link}>
            Crada
          </a>{' '}
          — the Bloomberg Terminal for prediction markets. If you know anyone on this list personally,
          check them off and submit. I&apos;ll send you a short blurb you can forward as a warm intro.
        </p>
      </div>

      {/* Search + Count */}
      <div style={styles.controls}>
        <div style={styles.searchWrap}>
          <svg style={styles.searchIcon} viewBox="0 0 20 20" fill="none">
            <circle cx="8.5" cy="8.5" r="5.5" stroke="rgba(255,255,255,0.3)" strokeWidth="1.5" />
            <path d="M13 13L17 17" stroke="rgba(255,255,255,0.3)" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          <input
            style={styles.search}
            placeholder="Search investors..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        {selected.size > 0 && (
          <div style={styles.count}>
            <span style={styles.countDot} />
            {selected.size} selected
          </div>
        )}
      </div>

      {/* Grid */}
      <div style={styles.grid}>
        {filtered.map((investor) => {
          const isSelected = selected.has(investor.id)
          return (
            <button
              key={investor.id}
              onClick={() => toggle(investor.id)}
              style={{
                ...styles.card,
                ...(isSelected ? styles.cardSelected : {}),
              }}
              aria-pressed={isSelected}
            >
              {/* Checkbox */}
              <div
                style={{
                  ...styles.checkbox,
                  ...(isSelected ? styles.checkboxSelected : {}),
                }}
              >
                {isSelected && (
                  <svg width="10" height="8" viewBox="0 0 10 8" fill="none">
                    <path d="M1 4L3.5 6.5L9 1" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
              </div>

              {/* Avatar + info */}
              <div style={styles.cardBody}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/avatars/${investor.twitter}.jpg`}
                  alt={investor.name}
                  style={styles.avatar}
                  onError={(e) => {
                    const target = e.currentTarget
                    target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(investor.name)}&background=7c3aed&color=fff&size=96`
                  }}
                />
                <div style={styles.info}>
                  <span style={styles.name}>{investor.name}</span>
                  <span style={styles.role}>{investor.role}</span>
                  <a
                    href={`https://x.com/${investor.twitter}`}
                    target="_blank"
                    rel="noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    style={styles.twitterLink}
                  >
                    @{investor.twitter}
                  </a>
                </div>
              </div>
            </button>
          )
        })}
        {filtered.length === 0 && (
          <p style={styles.empty}>No investors match &quot;{search}&quot;</p>
        )}
      </div>

      {/* Submit section */}
      <div style={styles.submitSection}>
        <div style={styles.submitCard}>
          <h3 style={styles.submitTitle}>
            {selected.size === 0
              ? 'Select the investors you know above'
              : `You know ${selected.size} investor${selected.size !== 1 ? 's' : ''} on this list`}
          </h3>
          {selected.size > 0 && (
            <p style={styles.submitSub}>
              Let Darius know and he&apos;ll send you a short blurb to forward.
            </p>
          )}
          <div style={styles.inputRow}>
            <input
              style={styles.input}
              placeholder="Your name"
              value={senderName}
              onChange={(e) => setSenderName(e.target.value)}
            />
            <input
              style={styles.input}
              type="email"
              placeholder="Your email"
              value={senderEmail}
              onChange={(e) => setSenderEmail(e.target.value)}
            />
          </div>
          {error && <p style={styles.errorText}>{error}</p>}
          <button
            style={{
              ...styles.submitBtn,
              ...(selected.size === 0 || submitting ? styles.submitBtnDisabled : {}),
            }}
            onClick={handleSubmit}
            disabled={selected.size === 0 || submitting}
          >
            {submitting ? 'Sending...' : `Submit${selected.size > 0 ? ` (${selected.size})` : ''}`}
          </button>
        </div>
      </div>

      {/* Footer */}
      <div style={styles.footer}>
        <span>Built by Darius · </span>
        <a href="https://crada.fun" target="_blank" rel="noreferrer" style={styles.link}>
          crada.fun
        </a>
      </div>
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  page: {
    background: '#0a0a0a',
    minHeight: '100vh',
    color: '#fff',
    fontFamily: 'inherit',
    paddingBottom: 80,
  },
  header: {
    maxWidth: 720,
    margin: '0 auto',
    padding: '64px 24px 32px',
    textAlign: 'center',
  },
  badge: {
    display: 'inline-block',
    background: 'rgba(124,58,237,0.15)',
    border: '1px solid rgba(124,58,237,0.35)',
    color: '#a78bfa',
    fontSize: 12,
    fontWeight: 600,
    padding: '4px 12px',
    borderRadius: 20,
    marginBottom: 20,
    letterSpacing: '0.05em',
    textTransform: 'uppercase',
  },
  title: {
    fontSize: 'clamp(24px, 5vw, 40px)',
    fontWeight: 700,
    letterSpacing: '-0.02em',
    margin: '0 0 16px',
    lineHeight: 1.2,
  },
  subtitle: {
    color: 'rgba(255,255,255,0.55)',
    fontSize: 15,
    lineHeight: 1.65,
    margin: 0,
  },
  link: {
    color: '#a78bfa',
    textDecoration: 'none',
  },
  controls: {
    maxWidth: 1200,
    margin: '0 auto',
    padding: '0 24px 20px',
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    flexWrap: 'wrap' as const,
  },
  searchWrap: {
    position: 'relative' as const,
    flex: 1,
    minWidth: 200,
    maxWidth: 360,
  },
  searchIcon: {
    position: 'absolute' as const,
    left: 12,
    top: '50%',
    transform: 'translateY(-50%)',
    width: 16,
    height: 16,
    pointerEvents: 'none' as const,
  },
  search: {
    width: '100%',
    background: 'rgba(255,255,255,0.05)',
    border: '1px solid rgba(255,255,255,0.10)',
    borderRadius: 10,
    padding: '10px 12px 10px 38px',
    color: '#fff',
    fontSize: 14,
    outline: 'none',
    boxSizing: 'border-box' as const,
  },
  count: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    fontSize: 13,
    color: '#a78bfa',
    fontWeight: 600,
  },
  countDot: {
    width: 7,
    height: 7,
    borderRadius: '50%',
    background: '#7c3aed',
    display: 'inline-block',
  },
  grid: {
    maxWidth: 1200,
    margin: '0 auto',
    padding: '0 24px',
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
    gap: 12,
  },
  card: {
    background: 'rgba(255,255,255,0.03)',
    border: '1px solid rgba(255,255,255,0.08)',
    borderRadius: 14,
    padding: '14px 16px',
    cursor: 'pointer',
    textAlign: 'left' as const,
    position: 'relative' as const,
    transition: 'border-color 0.15s, background 0.15s',
    display: 'flex',
    flexDirection: 'column' as const,
    gap: 0,
  },
  cardSelected: {
    background: 'rgba(124,58,237,0.08)',
    border: '1px solid rgba(124,58,237,0.4)',
  },
  checkbox: {
    position: 'absolute' as const,
    top: 14,
    right: 14,
    width: 20,
    height: 20,
    borderRadius: 5,
    border: '1.5px solid rgba(255,255,255,0.2)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    transition: 'border-color 0.15s, background 0.15s',
  },
  checkboxSelected: {
    background: '#7c3aed',
    border: '1.5px solid #7c3aed',
  },
  cardBody: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    paddingRight: 28,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: '50%',
    objectFit: 'cover' as const,
    flexShrink: 0,
    background: 'rgba(255,255,255,0.05)',
  },
  info: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: 2,
    minWidth: 0,
  },
  name: {
    fontSize: 14,
    fontWeight: 600,
    color: '#fff',
    lineHeight: 1.3,
    whiteSpace: 'nowrap' as const,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  role: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.4)',
    lineHeight: 1.3,
    whiteSpace: 'nowrap' as const,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  twitterLink: {
    fontSize: 11,
    color: '#60a5fa',
    textDecoration: 'none',
    marginTop: 2,
  },
  empty: {
    gridColumn: '1 / -1',
    color: 'rgba(255,255,255,0.3)',
    fontSize: 14,
    textAlign: 'center' as const,
    padding: '40px 0',
  },
  submitSection: {
    maxWidth: 720,
    margin: '48px auto 0',
    padding: '0 24px',
  },
  submitCard: {
    background: 'rgba(255,255,255,0.03)',
    border: '1px solid rgba(255,255,255,0.10)',
    borderRadius: 16,
    padding: '28px 28px',
  },
  submitTitle: {
    fontSize: 16,
    fontWeight: 600,
    margin: '0 0 4px',
    color: '#fff',
  },
  submitSub: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.45)',
    margin: '0 0 20px',
  },
  inputRow: {
    display: 'flex',
    gap: 10,
    flexWrap: 'wrap' as const,
    marginBottom: 14,
  },
  input: {
    flex: 1,
    minWidth: 160,
    background: 'rgba(255,255,255,0.06)',
    border: '1px solid rgba(255,255,255,0.12)',
    borderRadius: 9,
    padding: '10px 14px',
    color: '#fff',
    fontSize: 14,
    outline: 'none',
    boxSizing: 'border-box' as const,
  },
  errorText: {
    color: '#f87171',
    fontSize: 12,
    margin: '0 0 12px',
  },
  submitBtn: {
    width: '100%',
    background: '#7c3aed',
    color: '#fff',
    border: 'none',
    borderRadius: 10,
    padding: '13px 24px',
    fontSize: 15,
    fontWeight: 600,
    cursor: 'pointer',
    transition: 'opacity 0.15s',
  },
  submitBtnDisabled: {
    opacity: 0.4,
    cursor: 'not-allowed',
  },
  footer: {
    textAlign: 'center' as const,
    marginTop: 48,
    fontSize: 12,
    color: 'rgba(255,255,255,0.2)',
  },
  successWrap: {
    maxWidth: 480,
    margin: '0 auto',
    padding: '120px 24px',
    textAlign: 'center' as const,
  },
  successIcon: {
    width: 56,
    height: 56,
    borderRadius: '50%',
    background: 'rgba(124,58,237,0.2)',
    border: '1px solid rgba(124,58,237,0.4)',
    color: '#a78bfa',
    fontSize: 22,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    margin: '0 auto 20px',
  },
  successTitle: {
    fontSize: 24,
    fontWeight: 700,
    margin: '0 0 12px',
  },
  successText: {
    color: 'rgba(255,255,255,0.55)',
    fontSize: 15,
    lineHeight: 1.6,
    margin: '0 0 16px',
  },
  successSub: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.4)',
    margin: 0,
  },
}
