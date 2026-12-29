// Audio & speech notification helpers for Exam Timer using Web Audio API & SpeechSynthesis

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function unlockTimerAudio(): void {
  const ctx = getAudioContext();
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
}

function playTone(freq: number, startOffsetSec: number, durationSec: number, volume = 0.25, type: OscillatorType = 'sine'): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime + startOffsetSec);

    gain.gain.setValueAtTime(0.0001, ctx.currentTime + startOffsetSec);
    gain.gain.exponentialRampToValueAtTime(volume, ctx.currentTime + startOffsetSec + 0.02);
    gain.gain.exponentialRampToValueAtTime(
      0.0001,
      ctx.currentTime + startOffsetSec + durationSec
    );

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(ctx.currentTime + startOffsetSec);
    osc.stop(ctx.currentTime + startOffsetSec + durationSec + 0.03);
  } catch {
    // Ignore Web Audio blocks when autoplay policy applies
  }
}

export function playOneMinuteWarningSound(): void {
  // Pleasant two-tone attention chime
  playTone(587.33, 0, 0.22, 0.25, 'triangle');
  playTone(880, 0.22, 0.35, 0.28, 'triangle');

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance('Waktu sisa satu menit');
      utter.lang = 'id-ID';
      utter.rate = 1.0;
      utter.pitch = 1.0;
      window.speechSynthesis.speak(utter);
    } catch {
      // SpeechSynthesis optional fallback
    }
  }
}

export function playCountdownTickSound(): void {
  playTone(740, 0, 0.08, 0.14, 'sine');
}

export function playTimeUpAlarmSound(): void {
  // Urgent 3-pulse alarm
  playTone(880, 0, 0.25, 0.35, 'sawtooth');
  playTone(660, 0.28, 0.25, 0.35, 'sawtooth');
  playTone(880, 0.56, 0.35, 0.35, 'sawtooth');
  playTone(660, 0.94, 0.45, 0.35, 'sawtooth');

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance('Waktu sidang telah habis');
      utter.lang = 'id-ID';
      utter.rate = 1.0;
      window.speechSynthesis.speak(utter);
    } catch {
      // Ignore
    }
  }
}
