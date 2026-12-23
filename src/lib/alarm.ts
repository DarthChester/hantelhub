/* Ton, Vibration und Bildschirm-wach-halten für den Pausentimer */

let audio: AudioContext | null = null

/** Muss durch einen Tipp ausgelöst werden (Browser-Vorgabe), z. B. beim Trainingsstart. */
export function unlockAudio() {
  try {
    if (!audio) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      audio = new Ctor()
    }
    if (audio.state === 'suspended') void audio.resume()
  } catch {
    audio = null
  }
}

export function beep() {
  if (!audio) return
  const t = audio.currentTime
  for (let i = 0; i < 3; i++) {
    const osc = audio.createOscillator()
    const gain = audio.createGain()
    osc.frequency.value = 880
    osc.connect(gain)
    gain.connect(audio.destination)
    const start = t + i * 0.35
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.exponentialRampToValueAtTime(0.5, start + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.25)
    osc.start(start)
    osc.stop(start + 0.3)
  }
}

export function vibrate() {
  if ('vibrate' in navigator) navigator.vibrate([300, 150, 300, 150, 300])
}

let lock: WakeLockSentinel | null = null
let wanted = false

async function requestLock() {
  try {
    if ('wakeLock' in navigator && document.visibilityState === 'visible') {
      lock = await navigator.wakeLock.request('screen')
    }
  } catch {
    lock = null
  }
}

const onVisible = () => {
  if (wanted && document.visibilityState === 'visible') void requestLock()
}

export async function keepAwake(on: boolean) {
  wanted = on
  if (on) {
    document.addEventListener('visibilitychange', onVisible)
    await requestLock()
  } else {
    document.removeEventListener('visibilitychange', onVisible)
    try {
      await lock?.release()
    } catch {
      /* ignorieren */
    }
    lock = null
  }
}
