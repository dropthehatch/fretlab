import { useEffect, useRef, useState } from 'react'
import { FRETS, stringNames } from '@/lib/theory'
import type { FretWindow } from '@/lib/explorer'

export interface BoardItem {
  s: number; f: number
  cls: string            // role class: r | t3 | t5 | t7 | tone | out, plus modifiers (faint, sel, ext)
  label: string
  order?: number         // small step number beside the dot
  r?: number             // radius
  title?: string
  badge?: boolean        // small marker beside the dot
  opacity?: number       // fade a dot (the next chord in a progression)
}

const G = { PAD: 12, OPENW: 38, FW: 54, TOP: 14, GAP: 30, MARG: 16, STRIP: 26 }

export function boardGeom(nStrings: number, frets: number) {
  const nutX = G.PAD + G.OPENW, boardH = G.MARG * 2 + G.GAP * (nStrings - 1)
  return {
    nutX, boardH, frets, n: nStrings,
    W: nutX + G.FW * frets + G.PAD, H: G.TOP + boardH + 10 + G.STRIP + 8,
    x: (f: number) => (f === 0 ? G.PAD + G.OPENW / 2 : nutX + (f - 0.5) * G.FW),
    y: (s: number) => G.TOP + G.MARG + (nStrings - 1 - s) * G.GAP,
  }
}

const SINGLE = [3, 5, 7, 9, 15, 17, 19, 21]
const DOUBLE = [12, 24]
/** Window picked by a single click on a fret number. */
const CLICK_SPAN = 5

/**
 * A guitar neck. It fits the width of its container on larger screens and scrolls sideways on phones.
 * The fret numbers under the neck double as a window picker when `onWindow` is given:
 * click a fret for a 5-fret window starting there, drag across numbers for any range, click the window's first fret again to clear.
 */
export function Fretboard({ tuning, items, frets = FRETS, focus, onPick, scrollTo, label, win, onWindow }: {
  tuning: number[]
  items: BoardItem[]
  frets?: number
  focus?: string | null
  onPick?: (key: string) => void
  scrollTo?: { lo: number; hi: number } | null
  label: string
  win?: FretWindow
  onWindow?: (w: FretWindow) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const g = boardGeom(tuning.length, frets)
  const names = stringNames(tuning)
  const T = G.TOP, bh = g.boardH, stripY = T + bh + 10
  const [drag, setDrag] = useState<{ start: number; end: number; moved: boolean } | null>(null)

  // On narrow screens the neck scrolls: keep the interesting part centered when it changes.
  useEffect(() => {
    const el = ref.current
    if (!el || !scrollTo || el.scrollWidth <= el.clientWidth + 2) return
    const scale = el.scrollWidth / g.W
    const cx = ((g.x(scrollTo.lo) + g.x(scrollTo.hi)) / 2) * scale
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollTo({ left: Math.max(0, cx - el.clientWidth / 2), behavior: reduce ? 'auto' : 'smooth' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scrollTo?.lo, scrollTo?.hi, frets, tuning.length])

  // Dragging across the fret numbers.
  useEffect(() => {
    if (!drag || !onWindow) return
    const move = (e: PointerEvent) => {
      const el = (document.elementFromPoint(e.clientX, e.clientY) as Element | null)?.closest('[data-fret]')
      const f = el ? Number(el.getAttribute('data-fret')) : NaN
      if (!Number.isNaN(f) && f !== drag.end) setDrag({ ...drag, end: f, moved: true })
    }
    const up = () => {
      const d = drag
      setDrag(null)
      if (d.moved) onWindow({ lo: Math.min(d.start, d.end), hi: Math.max(d.start, d.end) })
      else if (win && win.lo === d.start) onWindow(null)
      else onWindow({ lo: d.start, hi: Math.min(frets, d.start + CLICK_SPAN - 1) })
    }
    const cancel = () => setDrag(null)
    document.addEventListener('pointermove', move)
    document.addEventListener('pointerup', up)
    document.addEventListener('pointercancel', cancel)
    return () => {
      document.removeEventListener('pointermove', move)
      document.removeEventListener('pointerup', up)
      document.removeEventListener('pointercancel', cancel)
    }
  }, [drag, onWindow, win, frets])

  const shown: FretWindow = drag ? { lo: Math.min(drag.start, drag.end), hi: Math.max(drag.start, drag.end) } : win ?? null
  const cellX = (f: number) => (f === 0 ? G.PAD + 2 : g.nutX + (f - 1) * G.FW + 2)
  const cellW = (f: number) => (f === 0 ? G.OPENW - 8 : G.FW - 4)

  return (
    <div ref={ref} className="overflow-x-auto">
      <svg width="100%" viewBox={`0 0 ${g.W} ${g.H}`} role="img" aria-label={label} className="block min-w-[860px] select-none">
        <rect x={g.nutX} y={T} width={G.FW * g.frets} height={bh} fill="var(--board)" />
        {shown && (() => {
          const x1 = shown.lo === 0 ? G.PAD : g.nutX + Math.max(0, shown.lo - 1) * G.FW, x2 = g.nutX + shown.hi * G.FW
          return <rect x={x1} y={T - 6} width={x2 - x1} height={bh + 12} rx={6} fill="var(--primary)" opacity={0.14} />
        })()}
        {SINGLE.filter(f => f <= g.frets).map(f => <circle key={'i' + f} cx={g.x(f)} cy={T + bh / 2} r={6} fill="var(--inlay)" />)}
        {DOUBLE.filter(f => f <= g.frets).map(f => (
          <g key={'d' + f}>
            <circle cx={g.x(f)} cy={T + bh * 0.3} r={6} fill="var(--inlay)" />
            <circle cx={g.x(f)} cy={T + bh * 0.7} r={6} fill="var(--inlay)" />
          </g>
        ))}
        {Array.from({ length: g.frets }, (_, i) => i + 1).map(f => (
          <line key={'f' + f} x1={g.nutX + f * G.FW} x2={g.nutX + f * G.FW} y1={T} y2={T + bh} stroke="var(--fret)" strokeWidth={2} />
        ))}
        <rect x={g.nutX - 5} y={T} width={6} height={bh} fill="var(--nut)" />
        {tuning.map((_, s) => (
          <g key={'s' + s}>
            <line x1={G.PAD + 8} x2={g.W - G.PAD} y1={g.y(s)} y2={g.y(s)} stroke="var(--string)"
              strokeWidth={g.n > 1 ? 1 + 1.6 * (g.n - 1 - s) / (g.n - 1) : 1.5} />
            <text className="sname" x={G.PAD - 2} y={g.y(s)}>{names[s]}</text>
          </g>
        ))}

        {/* Fret numbers: a window picker when onWindow is set, plain labels otherwise. */}
        <g className={onWindow ? 'fstrip pick' : 'fstrip'}>
          {Array.from({ length: g.frets + 1 }, (_, f) => f).map(f => {
            const on = shown != null && f >= shown.lo && f <= shown.hi
            return (
              <g key={'c' + f} data-fret={f} className={on ? 'on' : undefined}
                onPointerDown={onWindow ? e => { if (e.button > 0) return; e.preventDefault(); setDrag({ start: f, end: f, moved: false }) } : undefined}>
                <rect x={cellX(f)} y={stripY} width={cellW(f)} height={G.STRIP} rx={4} />
                <text x={cellX(f) + cellW(f) / 2} y={stripY + G.STRIP / 2 + 0.5}>{f}</text>
                {onWindow && <title>{on && win?.lo === f ? 'Click to show the whole neck' : `Click: frets ${f}–${Math.min(g.frets, f + CLICK_SPAN - 1)} · drag for any range`}</title>}
              </g>
            )
          })}
        </g>

        {items.map(it => {
          const k = `${it.s}-${it.f}`, x = g.x(it.f), y = g.y(it.s)
          return (
            <g key={k + it.cls} className={`dot ${it.cls}${focus === k ? ' focus' : ''}${onPick ? ' pick' : ''}`}
              style={it.opacity != null && it.opacity < 1 ? { opacity: it.opacity } : undefined} onClick={onPick ? () => onPick(k) : undefined}>
              <circle cx={x} cy={y} r={it.r ?? 12.5} />
              <text x={x} y={y}>{it.label}</text>
              {it.title && <title>{it.title}</title>}
              {it.order ? <text className="ord" x={x + 15} y={y - 10}>{it.order}</text> : null}
              {it.badge && <circle className="badge" cx={x + 9} cy={y + 9} r={4} />}
            </g>
          )
        })}
      </svg>
    </div>
  )
}
