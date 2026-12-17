/**
 * CandidateStateRenderer
 *
 * Phase 5 dashboard state-machine UI. Consumes the resolved {nextStep,
 * reason, action, timers, context} bundle from GET /api/candidate/me/state
 * (backend commit 77e01f8) and renders one of 12 contextual hero cards.
 *
 * Returns null for states where the existing Dashboard render handles
 * the surface (start_assessment, view_credential), or when a sibling
 * component is already covering the same action (pioneer_revalidate
 * when the Pioneer card is rendering).
 *
 * Matches existing Vault Design System tokens; no new colors, no new
 * fonts, no new dependencies.
 */

import { useEffect, useState } from 'react';
import CooldownPanel from '../components/journey/CooldownPanel';

/* -- Vault tokens (mirror per-file convention used in Dashboard.jsx) -- */
const BG    = '#080B12';
const BG1   = '#0C1018';
const GOLD  = '#C9A84C';
const TEAL2 = '#22A67E';
const RED   = '#C45C5C';
const AMBER = '#C48A2A';
const WHITE = '#EEE9DF';
const MUTED = 'rgba(238,233,223,0.45)';
const BORDER  = 'rgba(201,168,76,0.15)';
const BORDER2 = 'rgba(238,233,223,0.07)';
const FAINT   = 'rgba(238,233,223,0.04)';
const VAULT_DISPLAY = "'Cormorant Garamond', Georgia, serif";
const VAULT_BODY    = "'Syne', 'DM Sans', sans-serif";

const SUPPORT_EMAIL = 'credentials@atacglobalcx.com';

// Backend may return action.url as an absolute origin URL (for example
// 'https://app.atacglobalcx.com/simulator?auto=true'). React Router treats
// an absolute string as a relative path and stitches it onto the current
// location, producing /dashboard/https://... and a 404. Normalize through
// the URL parser: same-origin targets feed only the path + search into
// navigate(); cross-origin targets get a full-page assign so SPA routing
// never sees them. Malformed values fall back to the original behavior.
function navigateNormalized(navigate, rawUrl) {
  if (!rawUrl) return;
  let parsed;
  try {
    parsed = new URL(rawUrl, typeof window !== 'undefined' ? window.location.origin : 'http://localhost');
  } catch (_) {
    navigate(rawUrl);
    return;
  }
  if (typeof window !== 'undefined' && parsed.origin !== window.location.origin) {
    window.location.assign(parsed.href);
    return;
  }
  navigate(parsed.pathname + parsed.search + parsed.hash);
}

// Never show a raw ISO timestamp to a candidate. The backend resolver embeds
// them in some `reason` strings (e.g. the simulator cooldown reason
// "... Available again at 2026-...Z"). Strip any ISO 8601 datetime and tidy a
// dangling "at/on/by" connector so a leaked timestamp can never reach the UI.
const ISO_DATETIME_RE = /\b\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?/g;
function stripIsoTimestamps(text) {
  if (typeof text !== 'string' || !text) return text;
  return text
    .replace(ISO_DATETIME_RE, '')
    .replace(/\s+(?:at|on|by)\s*(?=[.,;:!?]|$)/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([.,;:!?])/g, '$1')
    .trim();
}

export default function CandidateStateRenderer({
  flowState,
  navigate,
  pioneerCardActive,
  onOpenPhotoVerification,
}) {
  if (!flowState || !flowState.nextStep) return null;
  const { nextStep, reason: rawReason, action, timers } = flowState;
  // Sanitize before any display path uses `reason`. The simulator_cooldown
  // branch below already drops reason entirely; this guards every other
  // surface (generic hero body, queued card, revoked banner) so no raw ISO
  // timestamp from the resolver can ever render to a candidate.
  const reason = stripIsoTimestamps(rawReason);

  // States the existing render handles: do not render a hero here.
  if (nextStep === 'view_credential') return null;
  if (nextStep === 'start_assessment') return null;

  // Authenticated-user safety net: register should never reach the
  // dashboard. If it does, log and bounce to /login.
  if (nextStep === 'register') {
    console.error('[CandidateStateRenderer] Unexpected register state for authenticated user');
    if (typeof window !== 'undefined') {
      window.location.assign('/login');
    }
    return null;
  }

  // Pioneer card on Dashboard:500 is the canonical Pioneer surface.
  // Suppress this state-machine block when it is already showing.
  if (nextStep === 'pioneer_revalidate' && pioneerCardActive) return null;

  if (nextStep === 'credential_revoked') {
    return <RevokedBanner reason={reason} />;
  }

  if (nextStep === 'simulator_cooldown') {
    // Note: the backend `reason` for this state embeds a raw ISO
    // timestamp ("Available again at 2026-...Z"), so it is intentionally
    // NOT passed through. Phase 1 journey: CooldownPanel replaced the old
    // dead-end card (disabled button + timer). It shows the last score, the
    // scorer's feedback, focus areas, attempt history and the countdown, and
    // switches to "Take the call simulator" once the timer reaches zero.
    return <CooldownPanel endsAt={timers?.simulator_cooldown_ends_at} navigate={navigate} />;
  }

  // Retry-ready: the candidate has a scored call that did not pass and the
  // wait is over. Keep the same panel (score, feedback, focus areas, history)
  // with the ready button, instead of dropping back to the generic hero.
  if (nextStep === 'take_simulator') {
    const last = flowState.context && flowState.context.latestSimSession;
    if (last && last.score_overall != null && last.pass_fail === false) {
      return <CooldownPanel openNow navigate={navigate} />;
    }
  }

  if (nextStep === 'simulator_queued') {
    // Display-only. Admission into the call is driven by the /assign re-poll
    // on the simulator page, NOT by /me/state; this card just keeps the
    // dashboard consistent for a candidate who is waiting in line. The CTA
    // re-enters the simulator (which re-takes a place in the queue).
    return (
      <QueuedCard
        position={flowState.position ?? flowState.context?.position}
        reason={reason}
        actionUrl={action?.url}
        navigate={navigate}
      />
    );
  }

  if (nextStep === 'verify_email') {
    // Returning unverified candidates (including Gmail registrants whose code
    // landed in spam) recover here. Real resend affordance with the same
    // press-triggered cooldown and states as the checkout gate (Payment.jsx).
    return <VerifyEmailCard reason={reason} />;
  }

  // All other states use the generic hero card.
  const cfg = HERO_CONFIG[nextStep];
  if (!cfg) {
    console.warn('[CandidateStateRenderer] Unknown nextStep:', nextStep);
    return null;
  }

  const heading = typeof cfg.heading === 'function' ? cfg.heading(flowState) : cfg.heading;
  const ctaLabel = typeof cfg.ctaLabel === 'function' ? cfg.ctaLabel(flowState) : cfg.ctaLabel;
  // Phase 2a: the simulator hero goes through the 60-second warm-up first;
  // the warm-up hands off to /simulator?auto=true (the resolver's own URL).
  const ctaTarget = nextStep === 'take_simulator'
    ? '/simulator/warmup'
    : (action?.url || cfg.fallbackUrl || null);

  const handleClick = () => {
    if (cfg.handler === 'navigate') {
      if (ctaTarget) navigateNormalized(navigate, ctaTarget);
      return;
    }
    if (cfg.handler === 'mailto') {
      if (typeof window !== 'undefined') {
        window.location.href = `mailto:${cfg.mailto || SUPPORT_EMAIL}`;
      }
      return;
    }
    if (cfg.handler === 'photo') {
      if (typeof onOpenPhotoVerification === 'function') onOpenPhotoVerification();
      return;
    }
  };

  return (
    <HeroCard
      accent={cfg.accent}
      heading={heading}
      body={reason}
      ctaLabel={ctaLabel}
      onClick={handleClick}
      ctaDisabled={!!cfg.ctaDisabled}
      subtext={cfg.subtext}
    />
  );
}

/* ============================================================
 * Hero config table
 * ============================================================ */

const HERO_CONFIG = {
  pay: {
    heading: 'Choose your tier',
    ctaLabel: 'Choose Your Tier',
    handler: 'navigate',
    fallbackUrl: '/payment',
    accent: GOLD,
  },
  upload_photo: {
    heading: 'Upload your verification photo',
    ctaLabel: 'Upload Photo',
    handler: 'photo',
    accent: GOLD,
  },
  mint_failed: {
    heading: 'Credential minting hit an error',
    ctaLabel: 'Contact Support',
    handler: 'mailto',
    mailto: SUPPORT_EMAIL,
    accent: RED,
    subtext: 'No charge to retry. Our team will resolve this for you.',
  },
  resume_assessment: {
    heading: 'Resume your assessment',
    ctaLabel: 'Continue Assessment',
    handler: 'navigate',
    fallbackUrl: '/assessment',
    accent: GOLD,
  },
  take_simulator: {
    // First-time vs repeat is sourced from flowState.reason. Default is
    // first-time copy. The "again" wording fires ONLY when the resolver
    // explicitly indicates a prior attempt (cooldown, failure, retry).
    // First-timers must never see "again".
    heading: (state) => {
      const r = (state.reason || '').toLowerCase();
      const isRetry =
        r.includes('cooldown') ||
        r.includes('failed') ||
        r.includes('try again') ||
        r.includes('retake') ||
        r.includes('retry') ||
        r.includes('attempt again');
      if (isRetry) return 'Try the simulator again';
      return "You're halfway there";
    },
    ctaLabel: 'Take the Simulator',
    handler: 'navigate',
    fallbackUrl: '/simulator?auto=true',
    accent: GOLD,
  },
  pioneer_revalidate: {
    heading: 'Validate your credential',
    ctaLabel: 'Run the Simulator',
    handler: 'navigate',
    fallbackUrl: '/simulator',
    accent: GOLD,
  },
  credential_expired: {
    heading: 'Credential expired',
    ctaLabel: 'Contact Support to Renew',
    handler: 'mailto',
    mailto: SUPPORT_EMAIL,
    accent: AMBER,
  },
};

/* ============================================================
 * Generic hero card
 * ============================================================ */

function HeroCard({ accent, heading, body, ctaLabel, onClick, ctaDisabled, subtext }) {
  return (
    <div
      className="vault-up"
      style={{
        background: BG1,
        border: `1px solid ${BORDER2}`,
        borderLeft: `3px solid ${accent || GOLD}`,
        borderRadius: 4,
        padding: '28px 32px',
        marginBottom: 28,
        fontFamily: VAULT_BODY,
      }}
    >
      <h2
        style={{
          fontFamily: VAULT_DISPLAY,
          fontSize: 28,
          fontWeight: 400,
          color: WHITE,
          margin: '0 0 12px',
          lineHeight: 1.15,
        }}
      >
        {heading}
      </h2>
      {body && (
        <p
          style={{
            fontSize: 14,
            color: 'rgba(238,233,223,0.76)',
            lineHeight: 1.7,
            margin: '0 0 22px',
            maxWidth: 720,
          }}
        >
          {body}
        </p>
      )}
      {ctaLabel && (
        <button
          type="button"
          onClick={onClick}
          disabled={ctaDisabled}
          style={{
            background: ctaDisabled ? 'rgba(201,168,76,0.4)' : (accent || GOLD),
            color: BG,
            border: 'none',
            borderRadius: 2,
            padding: '13px 26px',
            fontSize: 12,
            fontWeight: 700,
            letterSpacing: '0.18em',
            textTransform: 'uppercase',
            cursor: ctaDisabled ? 'not-allowed' : 'pointer',
            fontFamily: VAULT_BODY,
          }}
        >
          {ctaLabel}
        </button>
      )}
      {subtext && (
        <div
          style={{
            marginTop: 16,
            fontSize: 12,
            color: MUTED,
            fontStyle: 'italic',
            lineHeight: 1.55,
            maxWidth: 720,
          }}
        >
          {subtext}
        </div>
      )}
    </div>
  );
}

/* ============================================================
 * Verify-email card (dashboard recovery surface with real resend)
 * ============================================================ */

function VerifyEmailCard({ reason }) {
  const [cooldown, setCooldown] = useState(0);
  const [status, setStatus] = useState('');

  // Tick the press-triggered cooldown down to zero (mirrors Payment.jsx).
  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const t = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  // Resend the verification email. Same contract as the checkout gate: POST
  // with the Bearer token; the backend resolves the authenticated email.
  // Anti-abuse: disable + start the countdown on press (not after the
  // round-trip), so rapid repeats are impossible; reset on a transient error
  // so a returning candidate is never stranded; a 429 honors the server wait.
  const resend = async () => {
    if (cooldown > 0) return;
    setStatus('');
    setCooldown(60);
    try {
      const res = await fetch(
        `${import.meta.env.VITE_API_URL}/api/auth/resend-verification`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${localStorage.getItem('atac_token')}` },
        }
      );
      const data = await res.json();

      if (res.status === 429 && data.waitSeconds) {
        setCooldown(data.waitSeconds);
        setStatus('Please wait before requesting another code.');
        return;
      }
      if (!res.ok) {
        setCooldown(0);
        setStatus(data.error || 'Could not resend code. Please try again.');
        return;
      }
      setStatus('New code sent. Check your inbox and spam folder.');
    } catch {
      setCooldown(0);
      setStatus('Network error. Please try again.');
    }
  };

  return (
    <div
      className="vault-up"
      style={{
        background: BG1,
        border: `1px solid ${BORDER2}`,
        borderLeft: `3px solid ${GOLD}`,
        borderRadius: 4,
        padding: '28px 32px',
        marginBottom: 28,
        fontFamily: VAULT_BODY,
      }}
    >
      <h2 style={{ fontFamily: VAULT_DISPLAY, fontSize: 28, fontWeight: 400, color: WHITE, margin: '0 0 12px', lineHeight: 1.15 }}>
        Verify your email to continue
      </h2>
      <p style={{ fontSize: 14, color: 'rgba(238,233,223,0.76)', lineHeight: 1.7, margin: '0 0 18px', maxWidth: 720 }}>
        {reason || 'We sent a verification email when you signed up. Confirm your email to unlock the rest of your certification.'}
      </p>
      <p style={{ fontSize: 13, color: MUTED, lineHeight: 1.6, margin: '0 0 14px', maxWidth: 720 }}>
        Didn't get the email? Check your spam folder, it may be there. Still nothing?
      </p>
      {/* Live region so the resend confirmation/error is announced. */}
      <div role="status" aria-live="polite">
        {status && (
          <div style={{ fontSize: 13, color: status.includes('sent') ? TEAL2 : MUTED, margin: '0 0 14px' }}>
            {status}
          </div>
        )}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 18, flexWrap: 'wrap' }}>
        <button
          type="button"
          onClick={resend}
          disabled={cooldown > 0}
          aria-disabled={cooldown > 0 ? 'true' : undefined}
          style={{
            background: cooldown > 0 ? 'rgba(201,168,76,0.4)' : GOLD,
            color: BG,
            border: 'none',
            borderRadius: 2,
            padding: '13px 26px',
            fontSize: 12,
            fontWeight: 700,
            letterSpacing: '0.18em',
            textTransform: 'uppercase',
            cursor: cooldown > 0 ? 'not-allowed' : 'pointer',
            fontFamily: VAULT_BODY,
            opacity: cooldown > 0 ? 0.7 : 1,
          }}
        >
          {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
        </button>
        <a
          href={`mailto:${SUPPORT_EMAIL}?subject=Verification%20email%20help`}
          style={{ fontSize: 12, color: MUTED, fontFamily: VAULT_BODY, textDecoration: 'underline', textUnderlineOffset: 3 }}
        >
          Still stuck? Contact support
        </a>
      </div>
    </div>
  );
}

/* ============================================================
 * Simulator queue card (display-only; admission is driven elsewhere)
 * ============================================================ */

function QueuedCard({ position, reason, actionUrl, navigate }) {
  const hasPosition = typeof position === 'number' && position > 0;
  return (
    <div
      className="vault-up"
      style={{
        background: BG1,
        border: `1px solid ${BORDER2}`,
        borderLeft: `3px solid ${AMBER}`,
        borderRadius: 4,
        padding: '28px 32px',
        marginBottom: 28,
        fontFamily: VAULT_BODY,
      }}
    >
      <div
        style={{
          fontSize: 11,
          color: AMBER,
          letterSpacing: '0.22em',
          textTransform: 'uppercase',
          fontWeight: 700,
          marginBottom: 14,
        }}
      >
        Waiting for an open line
      </div>
      <h2
        style={{
          fontFamily: VAULT_DISPLAY,
          fontSize: 28,
          fontWeight: 400,
          color: WHITE,
          margin: '0 0 12px',
          lineHeight: 1.15,
        }}
      >
        You are in the simulator queue
      </h2>
      {hasPosition && (
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: 12 }}>
          <span style={{ fontSize: 11, color: MUTED, letterSpacing: '0.22em', textTransform: 'uppercase', fontWeight: 700 }}>
            Position
          </span>
          <span
            style={{
              fontFamily: "'Consolas', 'Menlo', monospace",
              fontSize: 30,
              fontWeight: 700,
              color: GOLD,
              lineHeight: 1,
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {position}
          </span>
        </div>
      )}
      <p
        style={{
          fontSize: 14,
          color: 'rgba(238,233,223,0.76)',
          lineHeight: 1.7,
          margin: '0 0 22px',
          maxWidth: 720,
        }}
      >
        {reason ||
          'All simulator lines are busy right now. Reopen the simulator to take your place in line; we will connect you automatically when a line opens.'}
      </p>
      <button
        type="button"
        onClick={() => navigateNormalized(navigate, actionUrl || '/simulator?auto=true')}
        style={{
          background: GOLD,
          color: BG,
          border: 'none',
          borderRadius: 2,
          padding: '13px 26px',
          fontSize: 12,
          fontWeight: 700,
          letterSpacing: '0.18em',
          textTransform: 'uppercase',
          cursor: 'pointer',
          fontFamily: VAULT_BODY,
        }}
      >
        Return to Simulator
      </button>
    </div>
  );
}

/* ============================================================
 * Credential-revoked banner (small, non-hero, allows content below)
 * ============================================================ */

function RevokedBanner({ reason }) {
  return (
    <div
      role="alert"
      style={{
        background: 'rgba(196,92,92,0.07)',
        border: '1px solid rgba(196,92,92,0.32)',
        borderRadius: 3,
        padding: '14px 18px',
        marginBottom: 22,
        fontFamily: VAULT_BODY,
      }}
    >
      <div
        style={{
          fontSize: 11,
          color: RED,
          letterSpacing: '0.18em',
          textTransform: 'uppercase',
          fontWeight: 700,
          marginBottom: 6,
        }}
      >
        Credential revoked
      </div>
      <div style={{ fontSize: 13, color: WHITE, lineHeight: 1.55 }}>
        {reason || 'Your credential has been revoked. Contact support for details.'}
      </div>
    </div>
  );
}

// Reference unused color tokens so lint stays clean. Part of the
// canonical palette; kept declared to mirror the per-file convention.
void TEAL2;
void BORDER;
void FAINT;
