import { useEffect, useRef, useState } from 'react'
import { beep, vibrate } from '../lib/alarm'

type Props = {
  endsAt: number
  duration: number
  nextLabel: string
  onAdjust: (deltaSeconds: number) => void
  onClose: () => void
}

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

export default function RestTimer({ endsAt, duration, nextLabel, onAdjust, onClose }: Props) {
  const [now, setNow] = useState(() => Date.now())
  const fired = useRef(false)

  useEffect(() => {
    fired.current = false
  }, [endsAt])

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(t)
  }, [])

  const remaining = Math.max(0, Math.ceil((endsAt - now) / 1000))
  const done = remaining === 0

  useEffect(() => {
    if (done && !fired.current) {
      fired.current = true
      beep()
      vibrate()
    }
  }, [done])

  const progress = duration > 0 ? Math.min(1, Math.max(0, 1 - (endsAt - now) / (duration * 1000))) : 1

  return (
    <div className="pb-safe fixed inset-x-0 bottom-16 z-30 px-3" role="timer" aria-live="polite">
      <div className={`mx-auto max-w-xl rounded-2xl p-4 text-white shadow-2xl ${done ? 'bg-green-700' : 'bg-bordeaux-800'}`}>
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wide opacity-80">{done ? 'Pause vorbei' : 'Pause'}</p>
            <p className="font-mono text-4xl font-bold tabular-nums">{fmt(remaining)}</p>
            <p className="truncate text-xs opacity-80">Weiter: {nextLabel}</p>
          </div>
          <div className="flex shrink-0 flex-col gap-2">
            <div className="flex gap-2">
              <button type="button" onClick={() => onAdjust(-15)} className="h-11 w-14 rounded-xl bg-white/15 font-semibold hover:bg-white/25">−15</button>
              <button type="button" onClick={() => onAdjust(15)} className="h-11 w-14 rounded-xl bg-white/15 font-semibold hover:bg-white/25">+15</button>
            </div>
            <button type="button" onClick={onClose} className="h-11 rounded-xl bg-white px-3 font-semibold text-bordeaux-800">
              {done ? 'Los geht’s' : 'Überspringen'}
            </button>
          </div>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/20">
          <div className="h-full bg-white transition-[width]" style={{ width: `${progress * 100}%` }} />
        </div>
      </div>
    </div>
  )
}
