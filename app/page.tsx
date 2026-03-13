'use client'
import { useState, useEffect, useRef, useCallback } from 'react'
import './globals.css'

type Screen = 'home' | 'live' | 'result'
type Direction = 'up' | 'down' | null
type Coin = { id: string; symbol: string; name: string; icon: string; color: string; bg: string }

const COINS: Coin[] = [
  { id: 'bitcoin',  symbol: 'BTC',  name: 'Bitcoin',  icon: '₿', color: '#f59e0b', bg: 'rgba(245,158,11,0.12)' },
  { id: 'ethereum', symbol: 'ETH',  name: 'Ethereum', icon: 'Ξ', color: '#7c3aed', bg: 'rgba(124,58,237,0.12)' },
  { id: 'solana',   symbol: 'SOL',  name: 'Solana',   icon: '◎', color: '#22c55e', bg: 'rgba(34,197,94,0.12)'  },
  { id: 'dogecoin', symbol: 'DOGE', name: 'Dogecoin', icon: 'Ð', color: '#f97316', bg: 'rgba(249,115,22,0.12)' },
]

const BETS = [100, 500, 1000, 5000, 10000]
const DURATION = 60
const START_COINS = 10000

function gc(): number  { try { return parseInt(localStorage.getItem('cb_coins') || String(START_COINS)) } catch { return START_COINS } }
function sc(n: number) { try { localStorage.setItem('cb_coins', String(Math.max(0, n))) } catch {} }
function gs(): number  { try { return parseInt(localStorage.getItem('cb_streak') || '0') } catch { return 0 } }
function ss(n: number) { try { localStorage.setItem('cb_streak', String(n)) } catch {} }
function gb(): number  { try { return parseInt(localStorage.getItem('cb_best') || '0') } catch { return 0 } }
function sb(n: number) { try { if (n > gb()) localStorage.setItem('cb_best', String(n)) } catch {} }
function fp(n: number) { return n >= 1000 ? n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : n.toFixed(4) }
function fc(n: number) { return n >= 1000 ? n.toLocaleString() : String(n) }

async function getPrice(id: string): Promise<number> {
  const r = await fetch(`https://api.coingecko.com/api/v3/simple/price?ids=${id}&vs_currencies=usd`, { cache: 'no-store' })
  const d = await r.json()
  return d[id]?.usd ?? 0
}

function Coin({ x, y, amt }: { x: number; y: number; amt: number }) {
  return <div style={{ position: 'fixed', left: x - 24, top: y - 16, fontSize: '15px', fontWeight: 900, color: '#f59e0b', pointerEvents: 'none', animation: 'coinFly 0.9s ease-out forwards', zIndex: 9999, whiteSpace: 'nowrap' }}>+{fc(amt)} 🪙</div>
}

export default function App() {
  const [screen, setScreen]           = useState<Screen>('home')
  const [coins, setCoins]             = useState(START_COINS)
  const [coin, setCoin]               = useState<Coin>(COINS[0])
  const [bet, setBet]                 = useState(1000)
  const [dir, setDir]                 = useState<Direction>(null)
  const [entryP, setEntryP]           = useState(0)
  const [liveP, setLiveP]             = useState(0)
  const [history, setHistory]         = useState<number[]>([])
  const [timeLeft, setTimeLeft]       = useState(DURATION)
  const [streak, setStreak]           = useState(0)
  const [best, setBest]               = useState(0)
  const [flash, setFlash]             = useState<'up'|'down'|null>(null)
  const [loading, setLoading]         = useState(false)
  const [result, setResult]           = useState<{won:boolean;exit:number;change:number}|null>(null)
  const [particles, setParticles]     = useState<{id:number;x:number;y:number;amt:number}[]>([])
  const timerI  = useRef<ReturnType<typeof setInterval>|null>(null)
  const priceI  = useRef<ReturnType<typeof setInterval>|null>(null)
  const betRef  = useRef(bet)
  const coinsRef = useRef(coins)
  const dirRef  = useRef(dir)
  const coinRef = useRef(coin)
  const entryRef = useRef(0)

  useEffect(() => { setCoins(gc()); setStreak(gs()); setBest(gb()) }, [])
  useEffect(() => { betRef.current = bet }, [bet])
  useEffect(() => { coinsRef.current = coins }, [coins])
  useEffect(() => { dirRef.current = dir }, [dir])
  useEffect(() => { coinRef.current = coin }, [coin])

  const stop = () => { if (timerI.current) clearInterval(timerI.current); if (priceI.current) clearInterval(priceI.current) }

  const finish = useCallback(async () => {
    stop()
    const exit = await getPrice(coinRef.current.id)
    const entry = entryRef.current
    const change = ((exit - entry) / entry) * 100
    const won = dirRef.current === 'up' ? exit > entry : exit < entry
    const payout = won ? betRef.current * 2 : 0
    const newCoins = coinsRef.current - betRef.current + payout
    sc(newCoins); setCoins(newCoins)
    const newStreak = won ? gs() + 1 : 0
    ss(newStreak); setStreak(newStreak)
    if (won) { sb(betRef.current); setBest(gb()) }
    setResult({ won, exit, change })
    setScreen('result')
  }, [])

  const placeBet = async () => {
    if (!dir || coins < bet) return
    setLoading(true)
    try {
      const price = await getPrice(coin.id)
      entryRef.current = price
      setEntryP(price); setLiveP(price); setHistory([price]); setTimeLeft(DURATION)
      setScreen('live'); setLoading(false)
      let t = DURATION
      timerI.current = setInterval(() => { t -= 1; setTimeLeft(t); if (t <= 0) finish() }, 1000)
      priceI.current = setInterval(async () => {
        try {
          const p = await getPrice(coinRef.current.id)
          setFlash(prev => { return null })
          setLiveP(prev => { setFlash(p > prev ? 'up' : 'down'); return p })
          setHistory(h => [...h.slice(-39), p])
          setTimeout(() => setFlash(null), 500)
        } catch {}
      }, 3000)
    } catch { setLoading(false) }
  }

  const spawn = (e: React.MouseEvent, amt: number) => {
    const p = { id: Date.now(), x: e.clientX, y: e.clientY, amt }
    setParticles(prev => [...prev, p])
    setTimeout(() => setParticles(prev => prev.filter(x => x.id !== p.id)), 1000)
  }

  const reset = () => { stop(); setDir(null); setResult(null); setScreen('home') }

  const diff = liveP - entryP
  const pct  = entryP > 0 ? ((liveP - entryP) / entryP) * 100 : 0
  const winning = dir === 'up' ? liveP > entryP : liveP < entryP
  const ringR = 32, ringC = 2 * Math.PI * ringR

  // ── HOME ──────────────────────────────────────────────────────────────────
  if (screen === 'home') return (
    <div style={{ minHeight: '100vh', background: 'radial-gradient(ellipse at 50% 0%, #1a0d00 0%, #06060f 55%)', color: '#fff', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      {particles.map(p => <Coin key={p.id} {...p} amt={p.amt} />)}
      <div style={{ width: '100%', maxWidth: '430px', padding: '20px 20px 36px', display: 'flex', flexDirection: 'column', gap: '0', animation: 'fadeIn 0.4s ease' }}>

        {/* Header */}
        <div style={{ textAlign: 'center', paddingTop: '16px', marginBottom: '24px' }}>
          <div style={{ fontSize: '48px', animation: 'float 3s infinite', display: 'inline-block' }}>🚀</div>
          <h1 style={{ fontSize: '34px', fontWeight: 900, letterSpacing: '-1.5px', background: 'linear-gradient(135deg,#f59e0b,#ef4444)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', lineHeight: 1 }}>CryptoBet</h1>
          <p style={{ color: 'rgba(255,255,255,0.35)', fontSize: '13px', marginTop: '4px' }}>Predict live prices · Win virtual coins</p>
        </div>

        {/* Balance bar */}
        <div style={{ background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.2)', borderRadius: '16px', padding: '14px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
          <div>
            <p style={{ fontSize: '11px', color: 'rgba(255,255,255,0.4)', marginBottom: '2px' }}>YOUR BALANCE</p>
            <p style={{ fontSize: '24px', fontWeight: 900, color: '#f59e0b', letterSpacing: '-0.5px' }}>{fc(coins)} <span style={{ fontSize: '16px' }}>🪙</span></p>
          </div>
          <div style={{ textAlign: 'right' }}>
            <p style={{ fontSize: '11px', color: 'rgba(255,255,255,0.4)', marginBottom: '2px' }}>STREAK / BEST</p>
            <p style={{ fontSize: '16px', fontWeight: 700 }}>{streak}🔥 / {fc(best)}🏆</p>
          </div>
        </div>

        {/* Coin selector */}
        <p style={{ fontSize: '11px', color: 'rgba(255,255,255,0.4)', fontWeight: 700, letterSpacing: '0.8px', marginBottom: '10px' }}>CHOOSE A COIN</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: '8px', marginBottom: '20px' }}>
          {COINS.map(c => (
            <button key={c.id} onClick={() => setCoin(c)}
              style={{ background: coin.id === c.id ? c.bg : 'rgba(255,255,255,0.03)', border: `2px solid ${coin.id === c.id ? c.color : 'rgba(255,255,255,0.07)'}`, borderRadius: '14px', padding: '12px 6px', cursor: 'pointer', transition: 'all 0.15s', transform: coin.id === c.id ? 'scale(1.04)' : 'scale(1)' }}>
              <div style={{ fontSize: '22px', color: c.color, marginBottom: '4px' }}>{c.icon}</div>
              <div style={{ fontSize: '11px', fontWeight: 800, color: coin.id === c.id ? c.color : 'rgba(255,255,255,0.45)' }}>{c.symbol}</div>
            </button>
          ))}
        </div>

        {/* Bet amount */}
        <p style={{ fontSize: '11px', color: 'rgba(255,255,255,0.4)', fontWeight: 700, letterSpacing: '0.8px', marginBottom: '10px' }}>BET AMOUNT</p>
        <div style={{ display: 'flex', gap: '7px', marginBottom: '24px', flexWrap: 'wrap' }}>
          {BETS.map(b => (
            <button key={b} onClick={() => setBet(b)} disabled={b > coins}
              style={{ background: bet === b ? 'rgba(245,158,11,0.18)' : 'rgba(255,255,255,0.04)', border: `1.5px solid ${bet === b ? '#f59e0b' : 'rgba(255,255,255,0.08)'}`, borderRadius: '10px', padding: '8px 12px', fontSize: '13px', fontWeight: 700, color: bet === b ? '#f59e0b' : b > coins ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.55)', cursor: b > coins ? 'not-allowed' : 'pointer', transition: 'all 0.15s' }}>
              {fc(b)}
            </button>
          ))}
        </div>

        {/* UP / DOWN — heroes of the screen */}
        <p style={{ fontSize: '11px', color: 'rgba(255,255,255,0.4)', fontWeight: 700, letterSpacing: '0.8px', marginBottom: '10px' }}>WILL {coin.symbol} GO UP OR DOWN IN 60 SECONDS?</p>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '20px' }}>
          <button onClick={e => { setDir('up'); spawn(e, 0) }}
            style={{ background: dir === 'up' ? 'rgba(34,197,94,0.18)' : 'rgba(34,197,94,0.05)', border: `2.5px solid ${dir === 'up' ? '#22c55e' : 'rgba(34,197,94,0.2)'}`, borderRadius: '20px', padding: '22px 12px', cursor: 'pointer', transition: 'all 0.15s', transform: dir === 'up' ? 'scale(1.03)' : 'scale(1)', animation: dir === 'up' ? 'glowGreen 1.5s infinite' : 'none' }}>
            <div style={{ fontSize: '36px', marginBottom: '8px' }}>📈</div>
            <div style={{ fontSize: '22px', fontWeight: 900, color: '#22c55e' }}>UP</div>
            <div style={{ fontSize: '12px', color: 'rgba(255,255,255,0.4)', marginTop: '4px' }}>Win 2× bet</div>
          </button>
          <button onClick={e => { setDir('down'); spawn(e, 0) }}
            style={{ background: dir === 'down' ? 'rgba(239,68,68,0.18)' : 'rgba(239,68,68,0.05)', border: `2.5px solid ${dir === 'down' ? '#ef4444' : 'rgba(239,68,68,0.2)'}`, borderRadius: '20px', padding: '22px 12px', cursor: 'pointer', transition: 'all 0.15s', transform: dir === 'down' ? 'scale(1.03)' : 'scale(1)', animation: dir === 'down' ? 'glowRed 1.5s infinite' : 'none' }}>
            <div style={{ fontSize: '36px', marginBottom: '8px' }}>📉</div>
            <div style={{ fontSize: '22px', fontWeight: 900, color: '#ef4444' }}>DOWN</div>
            <div style={{ fontSize: '12px', color: 'rgba(255,255,255,0.4)', marginTop: '4px' }}>Win 2× bet</div>
          </button>
        </div>

        {/* Place bet CTA */}
        <button onClick={placeBet} disabled={!dir || coins < bet || loading}
          style={{ width: '100%', background: dir ? `linear-gradient(135deg,${dir === 'up' ? '#22c55e,#16a34a' : '#ef4444,#b91c1c'})` : 'rgba(255,255,255,0.06)', border: 'none', color: '#fff', padding: '18px', borderRadius: '18px', fontSize: '18px', fontWeight: 900, cursor: !dir || loading ? 'not-allowed' : 'pointer', opacity: !dir || coins < bet ? 0.45 : 1, letterSpacing: '-0.3px', transition: 'all 0.2s', boxShadow: dir === 'up' ? '0 8px 40px rgba(34,197,94,0.35)' : dir === 'down' ? '0 8px 40px rgba(239,68,68,0.35)' : 'none', marginBottom: '12px' }}>
          {loading ? '⏳ Getting live price…' : dir ? `${dir === 'up' ? '📈' : '📉'} Bet ${fc(bet)} coins ${dir.toUpperCase()}` : 'Pick UP or DOWN first'}
        </button>

        {coins <= 0 && (
          <button onClick={() => { sc(START_COINS); setCoins(START_COINS) }}
            style={{ width: '100%', background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.3)', color: '#f59e0b', padding: '14px', borderRadius: '14px', fontSize: '14px', fontWeight: 700, cursor: 'pointer', marginBottom: '12px' }}>
            🎁 Broke? Get 10,000 free coins
          </button>
        )}

        <p style={{ textAlign: 'center', fontSize: '11px', color: 'rgba(255,255,255,0.2)' }}>Virtual coins only · No real money · Prices by CoinGecko</p>
      </div>
    </div>
  )

  // ── LIVE ──────────────────────────────────────────────────────────────────
  if (screen === 'live') {
    const minP = Math.min(...history), maxP = Math.max(...history)
    const range = maxP - minP || 0.0001
    const W = 340, H = 90
    const flashColor = flash === 'up' ? '#22c55e' : flash === 'down' ? '#ef4444' : undefined

    return (
      <div style={{ minHeight: '100vh', background: `radial-gradient(ellipse at 50% 0%, ${winning ? '#001a0a' : '#1a0000'} 0%, #06060f 55%)`, color: '#fff', display: 'flex', flexDirection: 'column', alignItems: 'center', transition: 'background 1s' }}>
        <div style={{ width: '100%', maxWidth: '430px', padding: '24px 20px 36px', display: 'flex', flexDirection: 'column', gap: '0' }}>

          {/* Timer + header */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '24px' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '22px', color: coin.color }}>{coin.icon}</span>
                <span style={{ fontSize: '20px', fontWeight: 800 }}>{coin.name}</span>
              </div>
              <p style={{ fontSize: '12px', color: 'rgba(255,255,255,0.35)', marginTop: '2px' }}>Round ends in {timeLeft}s</p>
            </div>
            {/* Ring timer */}
            <div style={{ position: 'relative', width: '72px', height: '72px', flexShrink: 0 }}>
              <svg width="72" height="72" style={{ transform: 'rotate(-90deg)' }}>
                <circle cx="36" cy="36" r={ringR} fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="5" />
                <circle cx="36" cy="36" r={ringR} fill="none"
                  stroke={timeLeft > 30 ? '#22c55e' : timeLeft > 10 ? '#f59e0b' : '#ef4444'}
                  strokeWidth="5" strokeDasharray={ringC} strokeDashoffset={ringC * (1 - timeLeft / DURATION)}
                  style={{ transition: 'stroke-dashoffset 0.8s linear', strokeLinecap: 'round' }} />
              </svg>
              <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column' }}>
                <span style={{ fontSize: '20px', fontWeight: 900, color: timeLeft <= 10 ? '#ef4444' : '#fff', lineHeight: 1 }}>{timeLeft}</span>
                <span style={{ fontSize: '9px', color: 'rgba(255,255,255,0.3)' }}>secs</span>
              </div>
            </div>
          </div>

          {/* Big live price */}
          <div style={{ textAlign: 'center', marginBottom: '20px' }}>
            <p style={{ fontSize: '11px', color: 'rgba(255,255,255,0.35)', letterSpacing: '1px', marginBottom: '8px' }}>LIVE PRICE</p>
            <div style={{ fontSize: '52px', fontWeight: 900, letterSpacing: '-2px', color: flashColor || '#fff', transition: 'color 0.3s', textShadow: flashColor ? `0 0 30px ${flashColor}88` : 'none' }}>
              ${fp(liveP)}
            </div>
            <div style={{ fontSize: '15px', fontWeight: 700, marginTop: '6px', color: diff >= 0 ? '#22c55e' : '#ef4444' }}>
              {diff >= 0 ? '▲' : '▼'} ${Math.abs(diff).toFixed(4)} ({pct >= 0 ? '+' : ''}{pct.toFixed(4)}%)
            </div>
          </div>

          {/* Chart */}
          <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: '16px', padding: '14px', marginBottom: '18px' }}>
            <svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ display: 'block' }}>
              {history.length > 1 && (() => {
                const lineColor = diff >= 0 ? '#22c55e' : '#ef4444'
                const pts = history.map((p, i) => {
                  const x = (i / (history.length - 1)) * W
                  const y = H - 8 - ((p - minP) / range) * (H - 16)
                  return `${x},${y}`
                })
                const d = pts.map((pt, i) => `${i===0?'M':'L'}${pt}`).join(' ')
                const fill = `${d} L${W},${H} L0,${H} Z`
                return <>
                  <defs>
                    <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={lineColor} stopOpacity="0.25" />
                      <stop offset="100%" stopColor={lineColor} stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <path d={fill} fill="url(#g)" />
                  <path d={d} fill="none" stroke={lineColor} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                  {/* Entry line */}
                  {(() => { const ey = H - 8 - ((entryP - minP) / range) * (H - 16); return <line x1="0" y1={ey} x2={W} y2={ey} stroke="rgba(255,255,255,0.2)" strokeWidth="1" strokeDasharray="4,3" /> })()}
                </>
              })()}
            </svg>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '6px' }}>
              <span style={{ fontSize: '11px', color: 'rgba(255,255,255,0.3)' }}>Entry ${fp(entryP)}</span>
              <span style={{ fontSize: '11px', color: 'rgba(255,255,255,0.3)' }}>Now ${fp(liveP)}</span>
            </div>
          </div>

          {/* Status card */}
          <div style={{ background: winning ? 'rgba(34,197,94,0.08)' : 'rgba(239,68,68,0.08)', border: `1.5px solid ${winning ? 'rgba(34,197,94,0.3)' : 'rgba(239,68,68,0.3)'}`, borderRadius: '18px', padding: '18px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', animation: 'winPulse 2s infinite' }}>
            <div>
              <p style={{ fontSize: '11px', color: 'rgba(255,255,255,0.4)', marginBottom: '4px' }}>YOUR PREDICTION</p>
              <p style={{ fontSize: '20px', fontWeight: 900, color: dir === 'up' ? '#22c55e' : '#ef4444' }}>
                {dir === 'up' ? '📈 UP' : '📉 DOWN'} · {fc(bet)} coins
              </p>
            </div>
            <div style={{ textAlign: 'right' }}>
              <p style={{ fontSize: '11px', color: 'rgba(255,255,255,0.4)', marginBottom: '4px' }}>CURRENT</p>
              <p style={{ fontSize: '22px', fontWeight: 900, color: winning ? '#22c55e' : '#ef4444' }}>
                {winning ? '✅ WIN' : '❌ LOSE'}
              </p>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // ── RESULT ────────────────────────────────────────────────────────────────
  if (screen === 'result' && result) {
    const { won, exit, change } = result
    return (
      <div style={{ minHeight: '100vh', background: `radial-gradient(ellipse at 50% 30%, ${won ? '#001a0a' : '#1a0000'} 0%, #06060f 60%)`, color: '#fff', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        {particles.map(p => <Coin key={p.id} {...p} amt={p.amt} />)}
        <div style={{ width: '100%', maxWidth: '430px', padding: '40px 20px 36px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0', animation: 'fadeIn 0.4s ease' }}>

          <div style={{ fontSize: '72px', marginBottom: '10px', animation: 'pop 0.5s ease' }}>{won ? '🎉' : '💀'}</div>
          <h2 style={{ fontSize: '40px', fontWeight: 900, letterSpacing: '-2px', color: won ? '#22c55e' : '#ef4444', marginBottom: '4px' }}>{won ? 'YOU WON!' : 'YOU LOST'}</h2>
          <p style={{ color: 'rgba(255,255,255,0.4)', fontSize: '14px', marginBottom: '32px' }}>{coin.symbol} moved {change >= 0 ? '▲ +' : '▼ '}{Math.abs(change).toFixed(4)}%</p>

          {/* P&L big card */}
          <div style={{ width: '100%', background: won ? 'rgba(34,197,94,0.1)' : 'rgba(239,68,68,0.1)', border: `2px solid ${won ? 'rgba(34,197,94,0.3)' : 'rgba(239,68,68,0.3)'}`, borderRadius: '24px', padding: '28px', textAlign: 'center', marginBottom: '20px', animation: won ? 'winPulse 2s infinite' : 'none' }}>
            <p style={{ fontSize: '12px', color: 'rgba(255,255,255,0.4)', letterSpacing: '1px', marginBottom: '8px' }}>{won ? 'WINNINGS' : 'LOST'}</p>
            <p style={{ fontSize: '56px', fontWeight: 900, letterSpacing: '-2px', color: won ? '#22c55e' : '#ef4444' }}>{won ? '+' : '-'}{fc(bet)}</p>
            <p style={{ fontSize: '16px', color: 'rgba(255,255,255,0.5)', marginTop: '4px' }}>coins</p>
          </div>

          {/* Stats grid */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', width: '100%', marginBottom: '24px' }}>
            {[
              { label: 'Entry price', value: `$${fp(entryP)}` },
              { label: 'Exit price',  value: `$${fp(exit)}` },
              { label: 'Balance',     value: `${fc(coins)} 🪙` },
              { label: 'Win streak',  value: `${streak}x 🔥` },
            ].map(s => (
              <div key={s.label} style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.07)', borderRadius: '14px', padding: '14px' }}>
                <p style={{ fontSize: '10px', color: 'rgba(255,255,255,0.35)', marginBottom: '4px' }}>{s.label}</p>
                <p style={{ fontSize: '15px', fontWeight: 800 }}>{s.value}</p>
              </div>
            ))}
          </div>

          <button onClick={() => {
            const txt = won
              ? `🎉 I just won ${fc(bet)} coins predicting ${coin.symbol} on CryptoBet!\nBalance: ${fc(coins)} 🪙 | Streak: ${streak}🔥\n\nPlay free 👉 cryptobet-six.vercel.app`
              : `💀 ${coin.symbol} crushed me on CryptoBet. Lost ${fc(bet)} coins.\nI'll get it back next round 😤\n\nPlay free 👉 cryptobet-six.vercel.app`
            if (navigator.share) navigator.share({ text: txt })
            else { navigator.clipboard?.writeText(txt); alert('Copied!') }
          }}
            style={{ width: '100%', background: `linear-gradient(135deg,${won ? '#22c55e,#16a34a' : '#ef4444,#b91c1c'})`, border: 'none', color: '#fff', padding: '17px', borderRadius: '18px', fontSize: '16px', fontWeight: 900, cursor: 'pointer', marginBottom: '10px', boxShadow: won ? '0 8px 40px rgba(34,197,94,0.4)' : '0 8px 40px rgba(239,68,68,0.4)' }}>
            📤 Share result
          </button>
          <button onClick={reset}
            style={{ width: '100%', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff', padding: '16px', borderRadius: '18px', fontSize: '16px', fontWeight: 700, cursor: 'pointer' }}>
            🔄 Bet again
          </button>
        </div>
      </div>
    )
  }

  return null
}
