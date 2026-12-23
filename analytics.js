// Local playtest diagnostics only. No account IDs, URLs, error messages or network requests.
const key = 'valetDiagnostics1';
const session = Math.random().toString(36).slice(2);
const milestones = [60, 120, 300, 600];
let history = [];
try {
  const stored = JSON.parse(localStorage.getItem(key));
  if (Array.isArray(stored)) history = stored.slice(-300).filter(row => row && typeof row.event === 'string');
} catch { /* storage may be blocked */ }
let sequence = 0, active = 0, milestone = 0, attempt = 0, timer;
let context = {};
export function flush() {
  clearTimeout(timer);
  timer = null;
  try { localStorage.setItem(key, JSON.stringify(history)); } catch { /* session only */ }
}
export function track(event, fields = {}) {
  if (event === 'guide_complete' || event === 'guide_skip') context.tutorial = false;
  history.push({ build: 'week4.3', variant: 'relaunch', session, seq: ++sequence,
    utcDay: new Date(Date.now()).toISOString().slice(0,10),
    ms: Math.round(performance.now()), activeMs: Math.round(active * 1000),
    device: globalThis.document?.body?.dataset.touch === 'true' ? 'touch' : 'desktop',
    attempt, ...context, event, ...fields });
  if (history.length > 300) history.shift();
  if (!timer) timer = setTimeout(flush, 750);
}
export function startAttempt(shift, mode, venue = shift, tutorial = false) {
  attempt++;
  context = { shift, mode, venue, tutorial };
  track('shift_start');
}
export function firstInput(input) {
  if (!attempt || context.input) return;
  context.input = input;
  track('first_input');
}
// Bounded active frame sample, reset after each 15 seconds of play.
let frames = [], elapsed = 0;
export function tickActive(seconds) {
  if (seconds <= 0 || seconds >= 5) return;
  active += seconds;
  frames.push(Math.round(seconds * 1000));
  elapsed += seconds;
  if (elapsed >= 15) {
    frames.sort((a,b) => a-b);
    track('frame_sample', { p90Ms: frames[Math.ceil(frames.length * 0.9)-1], frames: frames.length });
    frames = [];
    elapsed = 0;
  }
  while (active >= milestones[milestone]) track('active_' + milestones[milestone++] + 's');
}
export const diagnostics = () => history.slice();

export const debugEnabled = new URLSearchParams(globalThis.location?.search).has('debug');
