// Touch only. Never repeat a pulse while a control is held.
const key = 'valet.haptics';
export const supported = globalThis.navigator?.maxTouchPoints > 0 &&
  typeof navigator.vibrate === 'function';
export let enabled = true;
let touched = false, nextTap = 0, until = 0;
if (supported) {
  try { enabled = localStorage.getItem(key) !== 'off'; } catch {}
}

export function stopPulse() {
  if (until > performance.now()) {
    try { navigator.vibrate(0); } catch {}
  }
  until = nextTap = 0;
}

export function pulse(kind = 'tap') {
  if (!supported || !enabled || !touched || document.hidden) return;
  const now = performance.now();
  if (kind === 'tap' && now < nextTap) return;
  const pattern = kind === 'perfect' ? [15, 38, 24] : kind === 'success' ? 22 : 9;
  try {
    if (navigator.vibrate(pattern)) {
      until = now + (Array.isArray(pattern) ? 77 : pattern);
      nextTap = now + (kind === 'tap' ? 75 : 145);
    }
  } catch { /* Vibration may be blocked in an embedded game. */ }
}

export function touchDown() {
  touched = true;
  pulse();
}

export function toggleHaptics() {
  enabled = !enabled;
  try { localStorage.setItem(key, enabled ? 'on' : 'off'); } catch {}
  if (enabled) touchDown();
  else stopPulse();
}
