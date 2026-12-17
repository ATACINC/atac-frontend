import { shortDate } from './simJourney';
import useSimHistory from '../../hooks/useSimHistory';
import ProgressTrackerStatic from './ProgressTrackerStatic';

// Three-step candidate progress tracker: Knowledge assessment, Call
// simulator, Credential. Driven entirely by the /me/state bundle plus the
// candidate's best simulator score (from /api/sim-live/history).
//
// Hidden before the candidate can act on step 1 (verify email, pay,
// register): those states have their own single-purpose hero.

const HIDDEN_STEPS = new Set(['verify_email', 'pay', 'register']);
const SIM_STEPS = new Set([
  'take_simulator', 'simulator_cooldown', 'simulator_incomplete_cooldown',
  'simulator_queued', 'simulator_pending_review',
]);
const CRED_STEPS = new Set(['view_credential', 'pioneer_revalidate', 'credential_expired', 'credential_revoked']);

function pct(v) {
  const n = typeof v === 'string' ? parseFloat(v) : v;
  return Number.isFinite(n) ? `${Math.round(n)}%` : null;
}

function deriveSteps(flowState, bestSimScore) {
  const step = flowState?.nextStep;
  const ctx = flowState?.context || {};
  const passedRow = ctx.passedAwaitingSimAssessment
    || (ctx.latestAssessment && ctx.latestAssessment.passed === true ? ctx.latestAssessment : null);
  const cred = ctx.latestCredential || null;
  const hasCred = CRED_STEPS.has(step) || step === 'mint_failed';

  const s1 = { title: 'Knowledge assessment', state: 'todo', note: 'Your next step' };
  const s2 = { title: 'Call simulator', state: 'locked', note: 'Unlocks when you pass step 1' };
  const s3 = { title: 'Credential', state: 'locked', note: 'Issued when you pass step 2' };

  if (passedRow || SIM_STEPS.has(step) || hasCred) {
    const p = pct(passedRow?.percentage ?? cred?.assessment_score);
    Object.assign(s1, { state: 'done', note: p ? `Passed, ${p}` : 'Passed' });
  } else {
    Object.assign(s1, { state: 'current', note: step === 'resume_assessment' ? 'In progress' : 'Your next step' });
  }

  if (hasCred) {
    const sim = cred?.simulator_score != null ? Math.round(Number(cred.simulator_score)) : null;
    Object.assign(s2, { state: 'done', note: sim != null ? `Passed, ${sim}` : 'Passed' });
  } else if (SIM_STEPS.has(step)) {
    let note = 'Your next step';
    if (step === 'simulator_pending_review') note = 'Under review';
    else if (bestSimScore != null) note = `In progress, best score ${Math.round(bestSimScore)}`;
    Object.assign(s2, { state: 'current', note });
    s3.note = 'Issued when you pass step 2';
  }

  if (step === 'mint_failed') {
    Object.assign(s3, { state: 'current', note: 'Being finalized' });
  } else if (step === 'credential_revoked') {
    Object.assign(s3, { state: 'locked', note: 'Revoked' });
  } else if (step === 'credential_expired') {
    Object.assign(s3, { state: 'done', note: 'Expired' });
  } else if (hasCred) {
    const d = shortDate(cred?.issued_at);
    Object.assign(s3, { state: 'issued', note: d ? `Issued ${d}` : 'Issued' });
  }
  return [s1, s2, s3];
}

export default function ProgressTracker({ flowState }) {
  const inSim = SIM_STEPS.has(flowState?.nextStep);
  const { attempts } = useSimHistory(inSim);
  if (!flowState?.nextStep || HIDDEN_STEPS.has(flowState.nextStep)) return null;
  const bestSimScore = attempts.length
    ? Math.max(...attempts.map((a) => Number(a.score_overall)).filter(Number.isFinite))
    : null;
  const steps = deriveSteps(flowState, Number.isFinite(bestSimScore) ? bestSimScore : null);
  return <ProgressTrackerStatic steps={steps} />;
}
