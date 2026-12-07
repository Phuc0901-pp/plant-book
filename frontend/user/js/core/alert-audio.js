let _sharedCtx = null;
let _unlockBound = false;

function getAudioContext() {
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  if (!_sharedCtx) _sharedCtx = new Ctor();
  if (_sharedCtx.state === 'suspended') {
    _sharedCtx.resume().catch(() => {});
  }
  return _sharedCtx;
}

function bindFirstGestureUnlock() {
  if (_unlockBound || typeof window === 'undefined') return;
  _unlockBound = true;
  const unlock = () => {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
  };
  window.addEventListener('pointerdown', unlock, { passive: true, once: true });
  window.addEventListener('keydown', unlock, { passive: true, once: true });
}
bindFirstGestureUnlock();

function scheduleTone(ctx, { startAt, duration, freqStart, freqEnd, type = 'sine', peakGain = 0.18 }) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, startAt);
  if (freqEnd && freqEnd !== freqStart) {
    osc.frequency.exponentialRampToValueAtTime(freqEnd, startAt + duration * 0.75);
  }
  gain.gain.setValueAtTime(0.0001, startAt);
  gain.gain.linearRampToValueAtTime(peakGain, startAt + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(startAt);
  osc.stop(startAt + duration + 0.02);
}

export function playCheerfulChime() {
  try {
    const ctx = getAudioContext();
    if (!ctx) return false;
    const base = ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      scheduleTone(ctx, { startAt: base + i * 0.09, duration: 0.28, freqStart: freq, type: 'sine', peakGain: 0.16 });
    });
    return true;
  } catch (_) {
    return false;
  }
}

export function playDoubleAlert() {
  try {
    const ctx = getAudioContext();
    if (!ctx) return false;
    const base = ctx.currentTime;
    [0, 0.2].forEach((offset) => {
      scheduleTone(ctx, { startAt: base + offset, duration: 0.16, freqStart: 784, freqEnd: 987.77, type: 'triangle', peakGain: 0.2 });
    });
    return true;
  } catch (_) {
    return false;
  }
}

export function playStrongAlert() {
  try {
    const ctx = getAudioContext();
    if (!ctx) return false;
    const base = ctx.currentTime;
    [0, 0.18, 0.36].forEach((offset) => {
      scheduleTone(ctx, { startAt: base + offset, duration: 0.14, freqStart: 660, freqEnd: 990, type: 'triangle', peakGain: 0.24 });
    });
    return true;
  } catch (_) {
    return false;
  }
}

export function playAlertAudio(profile = 'chime') {
  const key = String(profile || 'chime').toLowerCase();
  if (key === 'silent' || key === 'audit_silent') return false;
  if (key === 'danger' || key === 'siren') return playStrongAlert();
  if (key === 'warning' || key === 'alert_double') return playDoubleAlert();
  return playCheerfulChime();
}

export function previewAlertSound(profile = 'chime') {
  return playAlertAudio(profile);
}
