'use client'
import { useState, useEffect, useRef, useCallback } from 'react'
import './globals.css'

// ─── Types & Constants ──────────────────────────────────────────────────────
type Screen = 'home' | 'betting' | 'live' | 'result' | 'leaderboard'
type Direction = 'up' | 'down' | null
type Coin = { id: string; symbol: string; name: string; icon: string; color: string }

const COINS: Coin[] = [
  { id: 'bitcoin', symbol: 'BTC', name: 'Bitcoin', icon: '₿', color: '#f59e0b' },
  { id: 'ethereum', symbol: 'ETH', name: 'Ethereum', icon: 'Ξ', color: '#7c3aed' },
  { id: 'solana', symbol: 'SOL', name: 'Solana', icon: '◎', color: '#22c55e' },
  { id: 'dogecoin', symbol: 'DOGE', name: 'Dogecoin', icon: 'Ð', color: '#f97316' },
]

const BET_OPTIONS = [100, 500, 1000, 5000, 10000]
const ROUND_DURATION = 60
const STARTING_COINS = 10000

// ─── Helpers ────────────────────────────────────────────────────────────────
function getCoins(): number { try { return parseInt(localStorage.getItem('cb_coins') || String(STARTING_COINS)) } catch { return STARTING_COINS } }
function saveCoins(n: number) { try { localStorage.setItem('cb_coins', String(Math.max(0, n))) } catch {} }
function getBestWin(): number { try { return parseInt(localStorage.getItem('cb_best') || '0') } catch { return 0 } }
function saveBestWin(n: number) { try { if (n > getBestWin()) localStorage.setItem('cb_best', String(n)) } catch {} }
function getStreak(): number { try { return parseInt(localStorage.getItem('cb_streak') || '0') } catch { return 0 } }
function saveStreak(n: number) { try { localStorage.setItem('cb_streak', String(n)) } catch {} }
function fmtPrice(n: number): string { return n >= 1000 ? n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : n.toFixed(4) }
function fmtCoins(n: number): string { return n >= 1000 ? n.toLocaleString() : String(n) }

// ─── Price fetcher ───────────────────────────────────────────────────────────
async function fetchPrice(coinId: string): Promise<number> {
  const r = await fetch(`https://api.coingecko.com/api/v3/simple/price?ids=${coinId}&vs_currencies=usd`, { cache: 'no-store' })
  const d = await r.json()
  return d[coinId]?.usd ?? 0
}

// ─── Coin Particle ───────────────────────────────────────────────────────────
function CoinParticle({ x, y, amount }: { x: number; y: number; amount: number }) {
  return (
    <div style={{ position: 'fixed', left: x - 20, top: y - 20, fontSize: '14px', fontWeight: 800, color: '#f59e0b', pointerEvents: 'none', animation: 'coinFly 0.8s ease-out forwards', zIndex: 9999 }}>
      +{fmtCoins(amount)}🪙
    </div>
  )
}

// ─── Main ────────────────────────────────────────────────────────────────────
export default function CryptoBet() {
  const [screen, setScreen] = useState<Screen>('home')
  const [coins, setCoins] = useState(STARTING_COINS)
  const [selectedCoin, setSelectedCoin] = useState<Coin>(COINS[0])
  const [betAmount, setBetAmount] = useState(1000)
  const [direction, setDirection] = useState<Direction>(null)
  const [entryPrice, setEntryPrice] = useState(0)
  const [currentPrice, setCurrentPrice] = useState(0)
  const [prevPrice, setPrevPrice] = useState(0)
  const [timeLeft, setTimeLeft] = useState(ROUND_DURATION)
  const [priceHistory, setPriceHistory] = useState<number[]>([])
  const [resultData, setResultData] = useState<{ won: boolean; payout: number; exitPrice: number; change: number } | null>(null)
  const [streak, setStreak] = useState(0)
  const [bestWin, setBestWin] = useState(0)
  const [particles, setParticles] = useState<{ id: number; x: number; y: number; amount: number }[]>([])
  const [priceFlash, setPriceFlash] = useState<'up' | 'down' | null>(null)
  const [loading, setLoading] = useState(false)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const priceRef = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    setCoins(getCoins()); setStreak(getStreak()); setBestWin(getBestWin())
  }, [])

  const stopIntervals = () => {
    if (timerRef.current) clearInterval(timerRef.current)
    if (priceRef.current) clearInterval(priceRef.current)
  }

  const endRound = useCallback(async (coin: Coin, dir: Direction, entry: number, bet: number, curCoins: number) => {
    stopIntervals()
    const exit = await fetchPrice(coin.id)
    const change = ((exit - entry) / entry) * 100
    const won = dir === 'up' ? exit > entry : exit < entry
    const payout = won ? bet * 2 : 0
    const newCoins = curCoins - bet + payout
    saveCoins(newCoins)
    setCoins(newCoins)
    const newStreak = won ? getStreak() + 1 : 0
    saveStreak(newStreak)
    setStreak(newStreak)
    if (won) { saveBestWin(bet * 2); setBestWin(getBestWin()) }
    setResultData({ won, payout, exitPrice: exit, change })
    setScreen('result')
  }, [])

  const startRound = async () => {
    if (!direction || coins < betAmount) return
    setLoading(true)
    try {
      const price = await fetchPrice(selectedCoin.id)
      setEntryPrice(price); setCurrentPrice(price); setPrevPrice(price)
      setPriceHistory([price]); setTimeLeft(ROUND_DURATION)
      const coinsBeforeBet = coins
      setScreen('live')
      setLoading(false)

      let t = ROUND_DURATION
      timerRef.current = setInterval(() => {
        t -= 1; setTimeLeft(t)
        if (t <= 0) endRound(selectedCoin, direction, price, betAmount, coinsBeforeBet)
      }, 1000)

      priceRef.current = setInterval(async () => {
        try {
          const p = await fetchPrice(selectedCoin.id)
          setPrevPrice(prev => { setPriceFlash(p > prev ? 'up' : 'down'); return prev })
          setCurrentPrice(p)
          setPriceHistory(h => [...h.slice(-29), p])
          setTimeout(() => setPriceFlash(null), 400)
        } catch {}
      }, 3000)
    } catch {
      setLoading(false)
    }
  }

  const reset = () => {
    stopIntervals(); setDirection(null); setEntryPrice(0); setCurrentPrice(0)
    setPriceHistory([]); setResultData(null); setTimeLeft(ROUND_DURATION)
    setScreen('home')
  }

  const spawnParticles = (e: React.MouseEvent, amount: number) => {
    const ps = [{ id: Date.now(), x: e.clientX, y: e.clientY, amount }]
    setParticles(prev => [...prev, ...ps])
    setTimeout(() => setParticles(prev => prev.filter(p => p.id !== ps[0].id)), 900)
  }

  const priceDiff = currentPrice - entryPrice
  const pricePct = entryPrice > 0 ? ((currentPrice - entryPrice) / entryPrice) * 100 : 0
  const winning = direction === 'up' ? currentPrice > entryPrice : currentPrice < entryPrice

  // ─── Shared bg ──────────────────────────────────────────────────────────────
  const BG: React.CSSProperties = { position: 'fixed', inset: 0, background: 'radial-gradient(ellipse at top, #140c00 0%, #06060f 60%)', color: '#fff', display: 'flex', flexDirection: 'column', alignItems: 'center', overflow: 'hidden' }

  // ─── HOME ────────────────────────────────────────────────────────────────────
  if (screen === 'home') return (
    <div style={BG}>
      {particles.map(p => <CoinParticle key={p.id} {...p} />)}
      <div style={{ position: 'absolute', top: '-20%', left: '-20%', width: '600px', height: '600px', borderRadius: '50%', background: 'radial-gradient(circle, rgba(245,158,11,0.08) 0%, transparent 70%)', pointerEvents: 'none' }} />

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '32px 24px', maxWidth: '480px', width: '100%', animation: 'fadeIn 0.5s ease', gap: '0' }}>
        {/* Logo */}
        <div style={{ fontSize: '64px', marginBottom: '8px', animation: 'pulse 2s infinite' }}>🚀</div>
        <h1 style={{ fontSize: '40px', fontWeight: 900, letterSpacing: '-2px', background: 'linear-gradient(135deg,#f59e0b,#ef4444)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', marginBottom: '4px' }}>CryptoBet</h1>
        <p style={{ color: 'rgba(255,255,255,0.4)', fontSize: '14px', marginBottom: '40px' }}>Live prices · Virtual coins · 60 seconds</p>

        {/* Stats */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px', width: '100%', marginBottom: '32px' }}>
          {[
            { label: '🪙 Your coins', value: fmtCoins(coins) },
            { label: '🔥 Streak', value: `${streak}x` },
            { label: '🏆 Best win', value: fmtCoins(bestWin) },
          ].map(s => (
            <div key={s.label} style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.07)', borderRadius: '16px', padding: '14px', textAlign: 'center' }}>
              <p style={{ fontSize: '10px', color: 'rgba(255,255,255,0.35)', marginBottom: '6px' }}>{s.label}</p>
              <p style={{ fontSize: '18px', fontWeight: 800 }}>{s.value}</p>
            </div>
          ))}
        </div>

        {/* Coin selector */}
        <div style={{ width: '100%', marginBottom: '20px' }}>
          <p style={{ fontSize: '11px', color: 'rgba(255,255,255,0.4)', marginBottom: '10px', fontWeight: 600, letterSpacing: '0.5px', textTransform: 'uppercase' }}>Pick a coin</p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: '8px' }}>
            {COINS.map(c => (
              <button key={c.id} onClick={() => setSelectedCoin(c)}
                style={{ background: selectedCoin.id === c.id ? `${c.color}22` : 'rgba(255,255,255,0.03)', border: `2px solid ${selectedCoin.id === c.id ? c.color : 'rgba(255,255,255,0.07)'}`, borderRadius: '14px', padding: '12px 8px', textAlign: 'center', cursor: 'pointer', transition: 'all 0.15s' }}>
                <div style={{ fontSize: '20px', marginBottom: '4px', color: c.color }}>{c.icon}</div>
                <div style={{ fontSize: '11px', fontWeight: 700, color: selectedCoin.id === c.id ? c.color : 'rgba(255,255,255,0.5)' }}>{c.symbol}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Bet amount */}
        <div style={{ width: '100%', marginBottom: '20px' }}>
          <p style={{ fontSize: '11px', color: 'rgba(255,255,255,0.4)', marginBottom: '10px', fontWeight: 600, letterSpacing: '0.5px', textTransform: 'uppercase' }}>Bet amount</p>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {BET_OPTIONS.map(b => (
              <button key={b} onClick={() => setBetAmount(b)} disabled={b > coins}
                style={{ background: betAmount === b ? 'rgba(245,158,11,0.2)' : 'rgba(255,255,255,0.03)', border: `1px solid ${betAmount === b ? '#f59e0b' : 'rgba(255,255,255,0.07)'}`, borderRadius: '10px', padding: '8px 14px', fontSize: '13px', fontWeight: 700, color: betAmount === b ? '#f59e0b' : b > coins ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.6)', cursor: b > coins ? 'not-allowed' : 'pointer', transition: 'all 0.15s' }}>
                {fmtCoins(b)}
              </button>
            ))}
          </div>
        </div>

        {/* Direction */}
        <div style={{ width: '100%', marginBottom: '28px' }}>
          <p style={{ fontSize: '11px', color: 'rgba(255,255,255,0.4)', marginBottom: '10px', fontWeight: 600, letterSpacing: '0.5px', textTransform: 'uppercase' }}>Will {selectedCoin.symbol} go…</p>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <button onClick={e => { setDirection('up'); spawnParticles(e, 0) }}
              style={{ background: direction === 'up' ? 'rgba(34,197,94,0.15)' : 'rgba(255,255,255,0.03)', border: `2px solid ${direction === 'up' ? '#22c55e' : 'rgba(255,255,255,0.07)'}`, borderRadius: '18px', padding: '20px', cursor: 'pointer', transition: 'all 0.15s', transform: direction === 'up' ? 'scale(1.02)' : 'scale(1)' }}>
              <div style={{ fontSize: '36px', marginBottom: '8px' }}>📈</div>
              <div style={{ fontSize: '18px', fontWeight: 900, color: '#22c55e' }}>UP</div>
              <div style={{ fontSize: '12px', color: 'rgba(255,255,255,0.35)', marginTop: '4px' }}>Win 2× your bet</div>
            </button>
            <button onClick={e => { setDirection('down'); spawnParticles(e, 0) }}
              style={{ background: direction === 'down' ? 'rgba(239,68,68,0.15)' : 'rgba(255,255,255,0.03)', border: `2px solid ${direction === 'down' ? '#ef4444' : 'rgba(255,255,255,0.07)'}`, borderRadius: '18px', padding: '20px', cursor: 'pointer', transition: 'all 0.15s', transform: direction === 'down' ? 'scale(1.02)' : 'scale(1)' }}>
              <div style={{ fontSize: '36px', marginBottom: '8px' }}>📉</div>
              <div style={{ fontSize: '18px', fontWeight: 900, color: '#ef4444' }}>DOWN</div>
              <div style={{ fontSize: '12px', color: 'rgba(255,255,255,0.35)', marginTop: '4px' }}>Win 2× your bet</div>
            </button>
          </div>
        </div>

        <button onClick={startRound} disabled={!direction || coins < betAmount || loading}
          style={{ width: '100%', background: direction ? 'linear-gradient(135deg,#f59e0b,#ef4444)' : 'rgba(255,255,255,0.05)', border: 'none', color: '#fff', padding: '18px', borderRadius: '18px', fontSize: '18px', fontWeight: 900, cursor: !direction || loading ? 'not-allowed' : 'pointer', opacity: !direction || coins < betAmount ? 0.4 : 1, letterSpacing: '-0.5px', boxShadow: direction ? '0 0 60px rgba(245,158,11,0.3)' : 'none', animation: direction ? 'glow 2s infinite' : 'none' }}>
          {loading ? '⏳ Getting live price...' : direction ? `🚀 Place ${fmtCoins(betAmount)} coin bet` : 'Select UP or DOWN'}
        </button>

        {coins <= 0 && (
          <button onClick={() => { saveCoins(STARTING_COINS); setCoins(STARTING_COINS) }}
            style={{ marginTop: '16px', background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.3)', color: '#f59e0b', padding: '12px 24px', borderRadius: '12px', fontSize: '14px', fontWeight: 700, cursor: 'pointer' }}>
            🎁 Free refill — get 10,000 coins
          </button>
        )}

        <p style={{ marginTop: '16px', fontSize: '11px', color: 'rgba(255,255,255,0.2)', textAlign: 'center' }}>Virtual coins only · No real money · Prices from CoinGecko</p>
      </div>
    </div>
  )

  // ─── LIVE ROUND ──────────────────────────────────────────────────────────────
  if (screen === 'live') {
    const pct = timeLeft / ROUND_DURATION
    const RADIUS = 36
    const CIRC = 2 * Math.PI * RADIUS
    const minP = Math.min(...priceHistory)
    const maxP = Math.max(...priceHistory)
    const range = maxP - minP || 1
    const W = 320, H = 80

    return (
      <div style={BG}>
        <div style={{ position: 'absolute', inset: 0, background: `radial-gradient(ellipse at center, ${winning ? 'rgba(34,197,94,0.06)' : 'rgba(239,68,68,0.06)'} 0%, transparent 70%)`, transition: 'all 1s', pointerEvents: 'none' }} />

        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '28px 24px', maxWidth: '480px', width: '100%', gap: '0' }}>
          {/* Header */}
          <div style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '28px' }}>
            <div>
              <p style={{ fontSize: '11px', color: 'rgba(255,255,255,0.35)', marginBottom: '2px' }}>BETTING ON</p>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '22px', color: selectedCoin.color }}>{selectedCoin.icon}</span>
                <span style={{ fontSize: '18px', fontWeight: 800 }}>{selectedCoin.name}</span>
              </div>
            </div>
            {/* Countdown ring */}
            <div style={{ position: 'relative', width: '88px', height: '88px' }}>
              <svg width="88" height="88" style={{ transform: 'rotate(-90deg)' }}>
                <circle cx="44" cy="44" r={RADIUS} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="6" />
                <circle cx="44" cy="44" r={RADIUS} fill="none"
                  stroke={timeLeft > 30 ? '#22c55e' : timeLeft > 10 ? '#f59e0b' : '#ef4444'}
                  strokeWidth="6" strokeDasharray={CIRC} strokeDashoffset={CIRC * (1 - pct)}
                  style={{ transition: 'stroke-dashoffset 0.5s linear', strokeLinecap: 'round' }} />
              </svg>
              <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                <span style={{ fontSize: '22px', fontWeight: 900, color: timeLeft <= 10 ? '#ef4444' : '#fff' }}>{timeLeft}</span>
                <span style={{ fontSize: '9px', color: 'rgba(255,255,255,0.35)' }}>secs</span>
              </div>
            </div>
          </div>

          {/* Live price */}
          <div style={{ textAlign: 'center', marginBottom: '24px' }}>
            <p style={{ fontSize: '11px', color: 'rgba(255,255,255,0.35)', marginBottom: '8px', letterSpacing: '1px' }}>LIVE PRICE</p>
            <div style={{ fontSize: '48px', fontWeight: 900, letterSpacing: '-2px', color: priceFlash === 'up' ? '#22c55e' : priceFlash === 'down' ? '#ef4444' : '#fff', transition: 'color 0.3s', animation: priceFlash ? 'priceFlash 0.3s' : 'none' }}>
              ${fmtPrice(currentPrice)}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', marginTop: '8px' }}>
              <span style={{ fontSize: '14px', color: priceDiff >= 0 ? '#22c55e' : '#ef4444', fontWeight: 700 }}>
                {priceDiff >= 0 ? '▲' : '▼'} ${Math.abs(priceDiff).toFixed(4)} ({pricePct >= 0 ? '+' : ''}{pricePct.toFixed(4)}%)
              </span>
            </div>
          </div>

          {/* Mini chart */}
          <div style={{ width: '100%', background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: '16px', padding: '16px', marginBottom: '20px' }}>
            <svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
              {priceHistory.length > 1 && (
                <>
                  <defs>
                    <linearGradient id="chartGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={priceDiff >= 0 ? '#22c55e' : '#ef4444'} stopOpacity="0.3" />
                      <stop offset="100%" stopColor={priceDiff >= 0 ? '#22c55e' : '#ef4444'} stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <path
                    d={priceHistory.map((p, i) => {
                      const x = (i / (priceHistory.length - 1)) * W
                      const y = H - ((p - minP) / range) * (H - 8) - 4
                      return `${i === 0 ? 'M' : 'L'}${x},${y}`
                    }).join(' ')}
                    fill="none" stroke={priceDiff >= 0 ? '#22c55e' : '#ef4444'} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                  <path
                    d={[...priceHistory.map((p, i) => {
                      const x = (i / (priceHistory.length - 1)) * W
                      const y = H - ((p - minP) / range) * (H - 8) - 4
                      return `${i === 0 ? 'M' : 'L'}${x},${y}`
                    }), `L${W},${H}`, `L0,${H}`, 'Z'].join(' ')}
                    fill="url(#chartGrad)" />
                </>
              )}
              {/* Entry price line */}
              {entryPrice > 0 && range > 0 && (
                <line x1="0" y1={H - ((entryPrice - minP) / range) * (H - 8) - 4} x2={W} y2={H - ((entryPrice - minP) / range) * (H - 8) - 4}
                  stroke="rgba(255,255,255,0.25)" strokeWidth="1" strokeDasharray="4,4" />
              )}
            </svg>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '6px' }}>
              <span style={{ fontSize: '11px', color: 'rgba(255,255,255,0.3)' }}>Entry: ${fmtPrice(entryPrice)}</span>
              <span style={{ fontSize: '11px', color: 'rgba(255,255,255,0.3)' }}>{priceHistory.length} ticks</span>
            </div>
          </div>

          {/* Bet status */}
          <div style={{ width: '100%', background: winning ? 'rgba(34,197,94,0.08)' : 'rgba(239,68,68,0.08)', border: `1px solid ${winning ? 'rgba(34,197,94,0.25)' : 'rgba(239,68,68,0.25)'}`, borderRadius: '16px', padding: '16px 20px', marginBottom: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <p style={{ fontSize: '11px', color: 'rgba(255,255,255,0.4)', marginBottom: '4px' }}>YOUR BET</p>
                <p style={{ fontSize: '22px', fontWeight: 900, color: direction === 'up' ? '#22c55e' : '#ef4444' }}>
                  {direction === 'up' ? '📈 UP' : '📉 DOWN'} · {fmtCoins(betAmount)} coins
                </p>
              </div>
              <div style={{ textAlign: 'right' }}>
                <p style={{ fontSize: '11px', color: 'rgba(255,255,255,0.4)', marginBottom: '4px' }}>STATUS</p>
                <p style={{ fontSize: '18px', fontWeight: 900, color: winning ? '#22c55e' : '#ef4444' }}>
                  {winning ? '✅ WINNING' : '❌ LOSING'}
                </p>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '12px', width: '100%' }}>
            <div style={{ flex: 1, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: '12px', padding: '12px', textAlign: 'center' }}>
              <p style={{ fontSize: '10px', color: 'rgba(255,255,255,0.3)', marginBottom: '4px' }}>IF WIN</p>
              <p style={{ fontSize: '16px', fontWeight: 800, color: '#22c55e' }}>+{fmtCoins(betAmount)} 🪙</p>
            </div>
            <div style={{ flex: 1, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: '12px', padding: '12px', textAlign: 'center' }}>
              <p style={{ fontSize: '10px', color: 'rgba(255,255,255,0.3)', marginBottom: '4px' }}>IF LOSE</p>
              <p style={{ fontSize: '16px', fontWeight: 800, color: '#ef4444' }}>-{fmtCoins(betAmount)} 🪙</p>
            </div>
            <div style={{ flex: 1, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: '12px', padding: '12px', textAlign: 'center' }}>
              <p style={{ fontSize: '10px', color: 'rgba(255,255,255,0.3)', marginBottom: '4px' }}>BALANCE</p>
              <p style={{ fontSize: '16px', fontWeight: 800 }}>{fmtCoins(coins)} 🪙</p>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // ─── RESULT ──────────────────────────────────────────────────────────────────
  if (screen === 'result' && resultData) {
    const { won, payout, exitPrice, change } = resultData
    return (
      <div style={BG}>
        {particles.map(p => <CoinParticle key={p.id} {...p} />)}
        <div style={{ position: 'absolute', inset: 0, background: `radial-gradient(ellipse at center, ${won ? 'rgba(34,197,94,0.12)' : 'rgba(239,68,68,0.12)'} 0%, transparent 60%)`, pointerEvents: 'none' }} />

        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '32px 24px', maxWidth: '480px', width: '100%', animation: 'fadeIn 0.4s ease', gap: '0' }}>
          <div style={{ fontSize: '72px', marginBottom: '8px', animation: 'pop 0.5s ease' }}>{won ? '🎉' : '💀'}</div>
          <h2 style={{ fontSize: '36px', fontWeight: 900, letterSpacing: '-1px', color: won ? '#22c55e' : '#ef4444', marginBottom: '4px' }}>{won ? 'YOU WON!' : 'YOU LOST'}</h2>
          <p style={{ color: 'rgba(255,255,255,0.4)', fontSize: '14px', marginBottom: '32px' }}>{selectedCoin.name} went {change >= 0 ? '▲' : '▼'} {Math.abs(change).toFixed(4)}%</p>

          {/* P&L */}
          <div style={{ width: '100%', background: won ? 'rgba(34,197,94,0.08)' : 'rgba(239,68,68,0.08)', border: `2px solid ${won ? 'rgba(34,197,94,0.25)' : 'rgba(239,68,68,0.25)'}`, borderRadius: '20px', padding: '28px', textAlign: 'center', marginBottom: '24px' }}>
            <p style={{ fontSize: '12px', color: 'rgba(255,255,255,0.4)', marginBottom: '8px', letterSpacing: '1px' }}>
              {won ? 'WINNINGS' : 'LOST'}
            </p>
            <p style={{ fontSize: '52px', fontWeight: 900, color: won ? '#22c55e' : '#ef4444', letterSpacing: '-2px' }}>
              {won ? '+' : '-'}{fmtCoins(betAmount)}
            </p>
            <p style={{ fontSize: '14px', color: 'rgba(255,255,255,0.4)', marginTop: '8px' }}>coins</p>
          </div>

          {/* Stats */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', width: '100%', marginBottom: '28px' }}>
            {[
              { label: 'Entry price', value: `$${fmtPrice(entryPrice)}` },
              { label: 'Exit price', value: `$${fmtPrice(exitPrice)}` },
              { label: 'New balance', value: `${fmtCoins(coins)} 🪙` },
              { label: 'Win streak', value: `${streak}x 🔥` },
            ].map(s => (
              <div key={s.label} style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)', borderRadius: '14px', padding: '14px' }}>
                <p style={{ fontSize: '11px', color: 'rgba(255,255,255,0.35)', marginBottom: '4px' }}>{s.label}</p>
                <p style={{ fontSize: '15px', fontWeight: 700 }}>{s.value}</p>
              </div>
            ))}
          </div>

          {/* Share */}
          <button onClick={() => {
            const txt = won
              ? `🎉 I just won ${fmtCoins(betAmount)} coins on CryptoBet predicting ${selectedCoin.symbol}! Balance: ${fmtCoins(coins)} 🪙 Win streak: ${streak}x 🔥 Play free: cryptobet-beta.vercel.app`
              : `💀 ${selectedCoin.symbol} got me. Lost ${fmtCoins(betAmount)} coins on CryptoBet. I'll get it back. Play free: cryptobet-beta.vercel.app`
            if (navigator.share) navigator.share({ text: txt })
            else navigator.clipboard?.writeText(txt)
          }}
            style={{ width: '100%', background: 'linear-gradient(135deg,#f59e0b,#ef4444)', border: 'none', color: '#fff', padding: '16px', borderRadius: '16px', fontSize: '16px', fontWeight: 800, cursor: 'pointer', marginBottom: '12px', boxShadow: '0 0 40px rgba(245,158,11,0.3)' }}>
            📤 Share result
          </button>
          <button onClick={e => { reset(); spawnParticles(e, 0) }}
            style={{ width: '100%', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff', padding: '15px', borderRadius: '16px', fontSize: '16px', fontWeight: 700, cursor: 'pointer' }}>
            🔄 Bet again
          </button>
        </div>
      </div>
    )
  }

  return null
}
