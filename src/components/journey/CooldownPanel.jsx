import { useEffect, useState } from 'react';
import useSimHistory from '../../hooks/useSimHistory';
import {
  J, dimKeys, dimLabel, weakDims, formatWhen, shortDate, SIM_DIM_TIP, PASS_MARK_DEFAULT, PRACTICE_ON,
} from './simJourney';

// Simulator retake cooldown (Phase 1). Replaces the old dead-end card
// (disabled button + timer) with: the last score against the pass mark,
// the countdown with a real date, a link to the full feedback, the two
// weakest areas with the scorer's own words and one tip each, attempt
// history, and how each area moved between the last two attempts.

function countdown(endsAt, nowMs) {
  if (!endsAt) return { ready: false, text: '' };
  const end = new Date(endsAt).getTime();
  if (Number.isNaN(end)) return { ready: false, text: '' };
  if (end <= nowMs) return { ready: true, text: 'Open now' };
  const ms = end - nowMs;
  const h = Math.floor(ms / 3600000);
  const m = Math.max(1, Math.floor((ms % 3600000) / 60000));
  return { ready: false, text: h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m` };
}

const card = { background: J.panel, border: `1px solid ${J.line}`, borderRadius: 8 };
const h2 = { fontFamily: J.display, fontWeight: 500, fontSize: 28, color: J.heading, margin: 0, lineHeight: 1.2 };
const eyebrow = { fontSize: 12, fontWeight: 700, letterSpacing: '0.16em', textTransform: 'uppercase', color: J.goldSoft };
const goldBtn = {
  display: 'inline-block', background: J.goldGrad, color: '#1A1206', border: 'none', borderRadius: 6,
  padding: '16px 26px', fontWeight: 800, fontSize: 16, fontFamily: J.font, cursor: 'pointer', textDecoration: 'none',
};
const outlineBtn = {
  display: 'inline-block', background: 'none', color: J.gold, border: `1px solid ${J.gold}`, borderRadius: 6,
  padding: '15px 24px', fontWeight: 700, fontSize: 16, fontFamily: J.font, cursor: 'pointer',
};

export default function CooldownPanel({ endsAt, navigate, openNow = false }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  const { attempts, loading } = useSimHistory(true);
  // openNow: the wait is already over (retry-ready state), so there is no
  // countdown to show: go straight to the ready layout.
  const cd = openNow ? { ready: true, text: 'Open now' } : countdown(endsAt, now);
  const latest = attempts[0] || null;
  const prev = attempts[1] || null;
  const passMark = latest?.pass_threshold ?? PASS_MARK_DEFAULT;
  const score = latest?.score_overall != null ? Math.round(latest.score_overall) : null;
  const gap = score != null ? Math.max(0, passMark - score) : null;
  const delta = (score != null && prev?.score_overall != null) ? score - Math.round(prev.score_overall) : null;
  const weak = latest ? weakDims(latest.scores_breakdown, passMark, 2) : [];
  const openResults = (id) => navigate(`/simulator/results/${id}`);

  let lead;
  if (score == null) {
    lead = loading ? '' : 'Your next scored call opens soon.';
  } else {
    const parts = [`That is ${gap} ${gap === 1 ? 'point' : 'points'} to go`];
    if (delta != null && delta !== 0) parts[0] += `, ${delta > 0 ? 'up' : 'down'} ${Math.abs(delta)} from your previous try`;
    lead = `${parts[0]}. ${cd.ready ? 'Your next scored call is open now.' : 'Your next scored call opens soon.'}${weak.length ? (cd.ready ? ' Look over the areas below first.' : ' Use the time on the areas below.') : ''}`;
  }

  return (
    <div style={{ fontFamily: J.font, color: J.body, fontSize: 16, lineHeight: 1.6, display: 'flex', flexDirection: 'column', gap: 24, marginBottom: 28 }}>
      <style>{`
        .jr-hero { display:flex; flex-wrap:wrap; gap:32px; align-items:center; }
        .jr-hero-main { flex:999 1 480px; min-width:0; }
        .jr-hero-timer { flex:1 1 240px; }
        .jr-two { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:20px; }
        .jr-trend-row { display:grid; grid-template-columns:110px minmax(0,1fr) 92px; gap:12px; align-items:center; }
        @media (max-width: 760px) {
          .jr-two { grid-template-columns:minmax(0,1fr); }
          .jr-hero-card { padding:22px 18px !important; }
          .jr-hero-h1 { font-size:30px !important; }
          .jr-btns a, .jr-btns button { width:100%; text-align:center; box-sizing:border-box; }
          .jr-trend-row { grid-template-columns:96px minmax(0,1fr) 72px; }
        }
      `}</style>

      <section className="vault-up jr-hero-card" style={{ ...card, borderColor: J.goldLine, padding: 36 }}>
        <div className="jr-hero">
          <div className="jr-hero-main">
            <div style={eyebrow}>{latest ? `Call simulator, attempt ${latest.attempt_number} scored` : 'Call simulator'}</div>
            <h2 className="jr-hero-h1" style={{ ...h2, fontSize: 40, margin: '12px 0 10px', lineHeight: 1.15 }}>
              {score != null ? `You scored ${score}. You need ${passMark}.` : 'Your next scored call'}
            </h2>
            {lead && <p style={{ margin: '0 0 24px', fontSize: 18, maxWidth: 620 }}>{lead}</p>}
            <div className="jr-btns" style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
              {cd.ready ? (
                <button type="button" style={goldBtn} onClick={() => navigate('/simulator/warmup')}>Take the call simulator</button>
              ) : latest ? (
                <button type="button" style={goldBtn} onClick={() => openResults(latest.session_id)}>Review your call feedback</button>
              ) : null}
              {cd.ready && latest && (
                <button type="button" style={outlineBtn} onClick={() => openResults(latest.session_id)}>Review your last call first</button>
              )}
              {PRACTICE_ON && (
                <button type="button" style={outlineBtn} onClick={() => navigate('/simulator/practice')}>Practise in the meantime (not scored)</button>
              )}
            </div>
          </div>
          <div className="jr-hero-timer" style={{ textAlign: 'center', background: J.panelDeep, borderRadius: 8, padding: 24 }}>
            <div style={{ fontSize: 13, fontWeight: 700, letterSpacing: '0.14em', color: J.subtle, textTransform: 'uppercase' }}>Next scored attempt</div>
            <div style={{ fontSize: 'clamp(40px, 6vw, 56px)', fontWeight: 800, color: cd.ready ? J.greenText : J.heading, lineHeight: 1.1, margin: '8px 0', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
              {cd.text || '...'}
            </div>
            {!cd.ready && endsAt && <div>{formatWhen(endsAt)}</div>}
          </div>
        </div>
      </section>

      {weak.length > 0 && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
            <h2 style={h2}>{weak.length === 1 ? 'Your focus area' : 'Your two focus areas'}</h2>
            <span style={{ color: J.subtle }}>Below {passMark} on your last call</span>
          </div>
          <div className="jr-two">
            {weak.map((d) => {
              const fb = latest.feedback && latest.feedback[d.key];
              const tip = SIM_DIM_TIP[d.key];
              return (
                <article key={d.key} style={{ ...card, padding: 26 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
                    <h3 style={{ margin: 0, fontSize: 20, color: J.heading }}>{dimLabel(d.key)}</h3>
                    <span style={{ fontSize: 44, fontWeight: 800, color: J.amber, lineHeight: 1 }}>{Math.round(d.score)}</span>
                  </div>
                  <div style={{ height: 8, background: J.track, borderRadius: 4, margin: '14px 0 16px' }}>
                    <div style={{ width: `${Math.max(0, Math.min(100, d.score))}%`, height: 8, background: J.amber, borderRadius: 4 }} />
                  </div>
                  {fb && <p style={{ margin: '0 0 14px', color: J.quote }}>&ldquo;{fb}&rdquo;</p>}
                  {tip && <p style={{ margin: 0, fontSize: 15 }}><b style={{ color: J.goldSoft }}>Try this:</b> {tip}</p>}
                </article>
              );
            })}
          </div>
        </section>
      )}

      {attempts.length > 0 && (
        <section className="jr-two">
          <div style={{ ...card, padding: 24 }}>
            <h2 style={{ ...h2, fontFamily: J.font, fontWeight: 700, fontSize: 20, marginBottom: 10 }}>Attempt history</h2>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ color: J.subtle, fontSize: 13, textAlign: 'left' }}>
                  <th scope="col" style={{ padding: '8px 8px 8px 0', fontWeight: 600 }}>Attempt</th>
                  <th scope="col" style={{ padding: 8, fontWeight: 600 }}>Date</th>
                  <th scope="col" style={{ padding: 8, fontWeight: 600 }}>Score</th>
                  <th scope="col" style={{ padding: '8px 0 8px 8px', fontWeight: 600 }}><span style={{ position: 'absolute', left: -9999 }}>Feedback</span></th>
                </tr>
              </thead>
              <tbody>
                {attempts.slice(0, 6).map((a) => {
                  const s = Math.round(a.score_overall);
                  const passed = a.pass_fail === true;
                  return (
                    <tr key={a.session_id} style={{ borderTop: `1px solid ${J.line}` }}>
                      <td style={{ padding: '12px 8px 12px 0' }}>{a.attempt_number}</td>
                      <td style={{ padding: 8 }}>{shortDate(a.scored_at)}</td>
                      <td style={{ padding: 8 }}><b style={{ fontSize: 22, color: passed ? J.green : J.amber }}>{s}</b></td>
                      <td style={{ padding: '8px 0 8px 8px', textAlign: 'right' }}>
                        <button type="button" onClick={() => openResults(a.session_id)}
                          style={{ background: 'none', border: 'none', color: J.gold, fontWeight: 700, fontSize: 16, cursor: 'pointer', padding: '10px 0', fontFamily: J.font }}>
                          View feedback
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {latest && (
            <div style={{ ...card, padding: 24 }}>
              <h2 style={{ ...h2, fontFamily: J.font, fontWeight: 700, fontSize: 20, marginBottom: 4 }}>
                {prev ? 'How each area moved' : 'Your last call by area'}
              </h2>
              <p style={{ margin: '0 0 14px', fontSize: 14, color: J.subtle }}>
                {prev ? `Attempt ${prev.attempt_number} to attempt ${latest.attempt_number}. ` : ''}The gold line is the {passMark} mark.
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {dimKeys(latest.scores_breakdown).map((k) => {
                  const v = Math.round(latest.scores_breakdown[k]);
                  const pv = prev?.scores_breakdown && typeof prev.scores_breakdown[k] === 'number'
                    ? Math.round(prev.scores_breakdown[k]) : null;
                  const dlt = pv != null ? v - pv : null;
                  return (
                    <div key={k} className="jr-trend-row">
                      <span style={{ color: J.heading, fontWeight: 600 }}>{dimLabel(k)}</span>
                      <div style={{ position: 'relative', height: 10, background: J.track, borderRadius: 5 }}>
                        <div style={{ width: `${Math.max(0, Math.min(100, v))}%`, height: 10, background: v >= passMark ? J.green : J.amber, borderRadius: 5 }} />
                        <div aria-hidden="true" style={{ position: 'absolute', left: `${passMark}%`, top: -4, width: 2, height: 18, background: J.gold }} />
                      </div>
                      <span style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                        <b style={{ color: J.heading, fontSize: 18 }}>{v}</b>
                        {dlt != null && dlt !== 0 && (
                          <span style={{ color: dlt > 0 ? J.greenText : J.redText, fontSize: 14 }}> {dlt > 0 ? '+' : ''}{dlt}</span>
                        )}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
