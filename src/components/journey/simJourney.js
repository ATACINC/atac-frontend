// Shared candidate-journey helpers (Phase 1): dimension labels, one-line
// tips per rubric dimension, and next-attempt formatting. Copy here is
// candidate-facing: no em dashes, plain tone.

export const SIM_DIMS = ['greeting', 'empathy', 'resolution', 'tone', 'close'];

export const SIM_DIM_LABEL = {
  greeting:   'Greeting',
  empathy:    'Empathy',
  resolution: 'Resolution',
  tone:       'Tone',
  close:      'Call close',
};

// One concrete move per dimension. Derived from the briefing's five moves.
export const SIM_DIM_TIP = {
  greeting:   'Open with a greeting, your name, the company name and an offer to help.',
  empathy:    'Name the customer’s feeling once in your own words, then move to action.',
  resolution: 'Before you close, give the cause, the fix, a reference number and when it will happen.',
  tone:       'Keep a steady pace and say what you are checking, so silence never feels like a dead line.',
  close:      'Recap in one sentence, ask if there is anything else, then thank the customer by name.',
};

export const PASS_MARK_DEFAULT = 70;
// Practice calls (Phase 2b) show only when the build flag is on, so the
// feature can ship dark and be switched on separately.
export const PRACTICE_ON = import.meta.env.VITE_PRACTICE_ENABLED === 'true';
export const SIM_RETAKE_HOURS = 24;

export function dimLabel(key) {
  if (SIM_DIM_LABEL[key]) return SIM_DIM_LABEL[key];
  return String(key || '').replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
}

// Ordered dimension keys for a breakdown object (v1 order first, then any
// v2 keys in their stored order).
export function dimKeys(breakdown) {
  if (!breakdown || typeof breakdown !== 'object') return [];
  const keys = Object.keys(breakdown).filter((k) => typeof breakdown[k] === 'number');
  const v1 = SIM_DIMS.filter((k) => keys.includes(k));
  return v1.length ? v1.concat(keys.filter((k) => !SIM_DIMS.includes(k))) : keys;
}

// Lowest dimensions under the pass mark, at most `max`.
export function weakDims(breakdown, passMark = PASS_MARK_DEFAULT, max = 2) {
  return dimKeys(breakdown)
    .map((k) => ({ key: k, score: breakdown[k] }))
    .filter((d) => d.score < passMark)
    .sort((a, b) => a.score - b.score)
    .slice(0, max);
}

// "Thu, Dec 17 at 10:20 AM" in the viewer's locale and time zone.
export function formatWhen(dateLike) {
  if (!dateLike) return '';
  const d = new Date(dateLike);
  if (Number.isNaN(d.getTime())) return '';
  const day = d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return `${day} at ${time}`;
}

export function nextAttemptAt(scoredAt) {
  if (!scoredAt) return null;
  const t = new Date(scoredAt).getTime();
  if (Number.isNaN(t)) return null;
  return new Date(t + SIM_RETAKE_HOURS * 3600 * 1000);
}

export function shortDate(dateLike) {
  if (!dateLike) return '';
  const d = new Date(dateLike);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

// Shared Phase 1 type scale and contrast (lifted from the 11-13px muted grey).
export const J = {
  bg: '#080B12',
  panel: '#0E1420',
  panelDeep: '#080D16',
  line: '#232B3A',
  track: '#1B2230',
  goldLine: '#5A4A1C',
  gold: '#EFC03C',
  goldSoft: '#F2CB5C',
  heading: '#F5F1E6',
  body: '#C9CBD2',
  quote: '#E6E3DA',
  subtle: '#9AA0AC',
  green: '#7FCBA6',
  greenText: '#9FE0C2',
  amber: '#F2B45A',
  redText: '#E98086',
  goldGrad: 'linear-gradient(90deg, #EFC03C, #FFD86B)',
  display: "'Playfair Display', Georgia, serif",
  font: "'Hanken Grotesk', system-ui, sans-serif",
};
