import { useState } from 'react';
import API from '../../api/client';
import SmsConsentCapture from '../SmsConsentCapture';
import ProgressTrackerStatic from './ProgressTrackerStatic';
import { J, PRACTICE_ON } from './simJourney';

// Assessment passed, simulator still to do (Phase 2a). One obvious action:
// a 60-second warm-up, then the scored call. On phones we recommend
// finishing on a computer and offer to email the link, with an escape hatch.

const card = { background: J.panel, border: `1px solid ${J.line}`, borderRadius: 8 };
const goldBtn = {
  background: J.goldGrad, color: '#1A1206', border: 'none', borderRadius: 6, padding: '17px 28px',
  fontWeight: 800, fontSize: 17, fontFamily: J.font, cursor: 'pointer', minHeight: 48,
};
const outlineBtn = {
  background: 'none', color: J.gold, border: `1px solid ${J.gold}`, borderRadius: 6, padding: '15px 22px',
  fontWeight: 700, fontSize: 16, fontFamily: J.font, cursor: 'pointer', minHeight: 48,
};

function looksLikePhone() {
  if (typeof window === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/iPhone|iPod|Android.*Mobile|Windows Phone/i.test(ua)) return true;
  return !!(window.matchMedia && window.matchMedia('(pointer: coarse) and (max-width: 760px)').matches);
}

export default function AssessmentPassedNext({ scorePct, passMarkPct, domainRows = [], navigate }) {
  const [phone] = useState(looksLikePhone);
  const [linkState, setLinkState] = useState('idle'); // idle | sending | sent | error
  const [linkMsg, setLinkMsg] = useState('');
  const start = () => navigate('/simulator/warmup');

  const emailLink = async () => {
    setLinkState('sending');
    try {
      await API.post('/api/sim-live/email-link');
      setLinkState('sent');
      setLinkMsg('Sent. Open the email on your computer to continue.');
    } catch (err) {
      setLinkState('error');
      setLinkMsg(err?.response?.data?.error || 'We could not send the email. Please try again.');
    }
  };

  return (
    <div style={{ minHeight: '100vh', background: J.bg, color: J.body, fontFamily: J.font, fontSize: 16, lineHeight: 1.6 }}>
      <style>{`
        .jr-pass-hero { display:flex; flex-wrap:wrap; gap:40px; align-items:center; }
        .jr-three { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:20px; }
        .jr-doms { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px 32px; }
        @media (max-width: 760px) {
          .jr-three, .jr-doms { grid-template-columns:minmax(0,1fr); }
          .jr-pass-hero { gap:20px; }
          .jr-pass-card { padding:24px 18px !important; }
          .jr-pass-btns button { width:100%; }
        }
      `}</style>
      <main style={{ maxWidth: 1180, margin: '0 auto', padding: '32px 20px 64px', display: 'flex', flexDirection: 'column', gap: 24 }}>
        <ProgressTrackerStatic steps={[
          { title: 'Knowledge assessment', state: 'done', note: `Passed, ${scorePct}%` },
          { title: 'Call simulator', state: 'current', note: 'Your next step' },
          { title: 'Credential', state: 'locked', note: 'Issued when you pass step 2' },
        ]} />

        <section className="vault-up jr-pass-card" style={{ ...card, padding: 40, borderColor: '#2F5A47' }}>
          <div className="jr-pass-hero">
            <div style={{ flex: '1 1 200px', textAlign: 'center' }}>
              <div style={{ fontSize: 'clamp(88px, 14vw, 130px)', fontWeight: 800, color: J.green, lineHeight: 0.95 }}>
                {scorePct}<span style={{ fontSize: '0.43em' }}>%</span>
              </div>
              <div style={{ fontSize: 17, color: J.heading, fontWeight: 700, marginTop: 8 }}>Assessment passed</div>
              {passMarkPct != null && <div style={{ fontSize: 15, color: J.subtle }}>{passMarkPct}% to pass</div>}
            </div>
            <div style={{ flex: '999 1 460px', minWidth: 0 }}>
              <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.16em', textTransform: 'uppercase', color: J.greenText }}>Step 1 done</div>
              <h1 style={{ fontFamily: J.display, fontWeight: 500, fontSize: 'clamp(32px, 5vw, 44px)', lineHeight: 1.15, color: J.heading, margin: '12px 0 10px' }}>
                You passed. One call to go.
              </h1>
              <p style={{ margin: '0 0 22px', fontSize: 18, maxWidth: 620 }}>
                A live voice call with a simulated customer, about 5 minutes. Score 70 or higher and your credential is issued on the spot.
              </p>

              {phone && (
                <div style={{ background: J.panelDeep, border: `1px solid ${J.goldLine}`, borderRadius: 8, padding: 16, marginBottom: 16 }}>
                  <b style={{ color: J.goldSoft }}>Best on a computer.</b> The call works best with a headset in Chrome or Edge on a computer. We can email you a link to open there.
                </div>
              )}

              <div className="jr-pass-btns" style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
                {phone ? (
                  <>
                    <button type="button" style={goldBtn} onClick={emailLink} disabled={linkState === 'sending' || linkState === 'sent'}>
                      {linkState === 'sending' ? 'Sending...' : linkState === 'sent' ? 'Link sent' : 'Email me the link'}
                    </button>
                    <button type="button" style={outlineBtn} onClick={start}>Start on this phone anyway</button>
                  </>
                ) : (
                  <button type="button" style={goldBtn} onClick={start}>Check my mic and start</button>
                )}
                {PRACTICE_ON && (
                  <button type="button" style={outlineBtn} onClick={() => navigate('/simulator/practice')}>Practise first (not scored)</button>
                )}
              </div>
              {linkMsg && <p role="status" style={{ margin: '12px 0 0', color: linkState === 'error' ? J.redText : J.greenText }}>{linkMsg}</p>}
              <p style={{ margin: '14px 0 0', fontSize: 15, color: J.subtle }}>
                Not ready right now? Your next step stays on your dashboard, and we will email you a reminder.{' '}
                <button type="button" onClick={() => navigate('/dashboard')}
                  style={{ background: 'none', border: 'none', color: J.gold, fontWeight: 700, cursor: 'pointer', padding: 0, fontSize: 15, fontFamily: J.font }}>
                  Go to my dashboard
                </button>
              </p>
            </div>
          </div>
        </section>

        <section className="jr-three">
          {[
            ['01', '60-second mic check', 'A friendly test caller says hello so you know your headset works before anything counts.'],
            ['02', 'Read your briefing', 'Meet your customer and the five moves the score rewards.'],
            ['03', 'Take the scored call', 'Your score and written feedback arrive about 15 seconds after you hang up.'],
          ].map(([n, t, d]) => (
            <div key={n} style={{ ...card, padding: 24 }}>
              <div style={{ fontSize: 28, fontWeight: 800, color: J.gold }}>{n}</div>
              <h2 style={{ margin: '6px 0', fontSize: 19, color: J.heading }}>{t}</h2>
              <p style={{ margin: 0 }}>{d}</p>
            </div>
          ))}
        </section>

        <SmsConsentCapture
          source="post_pass_v1"
          title="Get text updates on your credential"
          body="Optional. Add your mobile and we will text you simulator reminders and your credential the moment it is issued."
        />

        {domainRows.length > 0 && (
          <section style={{ ...card, padding: '24px 28px' }}>
            <h2 style={{ margin: '0 0 14px', fontSize: 20, color: J.heading }}>Your assessment by area</h2>
            <div className="jr-doms">
              {domainRows.map((d) => (
                <div key={d.key} style={{ display: 'grid', gridTemplateColumns: '170px minmax(0,1fr) 52px', gap: 12, alignItems: 'center' }}>
                  <span style={{ color: J.heading }}>{d.label}</span>
                  <div style={{ height: 8, background: J.track, borderRadius: 4 }}>
                    <div style={{ width: `${d.pct}%`, height: 8, background: J.green, borderRadius: 4 }} />
                  </div>
                  <b style={{ textAlign: 'right', color: J.heading }}>{d.pct}%</b>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
