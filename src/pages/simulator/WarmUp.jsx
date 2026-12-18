/**
 * ATAC Platform - 60-second warm-up call (Phase 2a candidate journey).
 * Route: /simulator/warmup
 *
 * Before the scored call, the candidate checks their microphone, then talks
 * to "Sam", a friendly test caller, for under a minute. Nothing is scored,
 * no simulator session is created and no cooldown applies: the backend
 * (POST /api/sim-live/warmup-start) only hands out a signed URL for the
 * warm-up agent. The goal is to catch microphone, browser and connection
 * problems before they cost an attempt.
 *
 * Flow: mic check -> call Sam -> "Sam heard you" -> briefing (/simulator?auto=true).
 * If the warm-up is unavailable (503) or used up for today (429), the
 * candidate goes straight to the briefing, which keeps its own mic check.
 */
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Conversation } from '@elevenlabs/client';
import API from '../../api/client';
import { useMicCheck, METER_BARS } from '../../hooks/useMicCheck';
import { J, PRACTICE_ON } from '../../components/journey/simJourney';

const MAX_SECONDS = 75;

const card = { background: J.panel, border: `1px solid ${J.line}`, borderRadius: 8 };
const eyebrow = { fontSize: 12, fontWeight: 700, letterSpacing: '0.16em', textTransform: 'uppercase' };
const goldBtn = {
  background: J.goldGrad, color: '#1A1206', border: 'none', borderRadius: 6, padding: '16px 26px',
  fontWeight: 800, fontSize: 16, fontFamily: J.font, cursor: 'pointer', minHeight: 48,
};
const outlineBtn = {
  background: 'none', color: J.gold, border: `1px solid ${J.gold}`, borderRadius: 6, padding: '15px 22px',
  fontWeight: 700, fontSize: 16, fontFamily: J.font, cursor: 'pointer', minHeight: 48,
};

export default function WarmUp() {
  const navigate = useNavigate();
  const mic = useMicCheck();
  // phase: mic | connecting | live | done | failed | unavailable
  const [phase, setPhase] = useState('mic');
  const [failReason, setFailReason] = useState('');
  const [notice, setNotice] = useState('');
  const [seconds, setSeconds] = useState(0);
  const [samSpeaking, setSamSpeaking] = useState(false);
  const convRef = useRef(null);
  const heardRef = useRef(0);
  const timerRef = useRef(null);

  const goBriefing = () => navigate('/simulator?auto=true');

  const endCall = () => {
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
    const c = convRef.current;
    convRef.current = null;
    if (c) { try { c.endSession(); } catch { /* ignore */ } }
  };

  useEffect(() => () => endCall(), []);

  const callSam = async () => {
    const deviceId = mic.confirmedDeviceId();
    mic.stop(); // release the meter stream before the voice SDK opens the mic
    setPhase('connecting');
    setFailReason('');
    heardRef.current = 0;
    setSeconds(0);
    let signedUrl;
    try {
      const res = await API.post('/api/sim-live/warmup-start');
      signedUrl = res.data && res.data.signed_url;
    } catch (err) {
      const status = err?.response?.status;
      if (status === 503 || status === 429) {
        setNotice(err?.response?.data?.error || 'The warm-up is not available right now.');
        setPhase('unavailable');
        return;
      }
      setFailReason('connect');
      setPhase('failed');
      return;
    }
    try {
      const opts = {
        signedUrl,
        onConnect: () => {
          setPhase('live');
          timerRef.current = setInterval(() => {
            setSeconds((s) => {
              if (s + 1 >= MAX_SECONDS) endCall();
              return s + 1;
            });
          }, 1000);
        },
        onMessage: (msg) => {
          const src = (msg && (msg.source || msg.role)) || '';
          const text = (msg && (msg.message || msg.text)) || '';
          if (src === 'user' && text.trim().length > 1) heardRef.current += 1;
        },
        onModeChange: (m) => setSamSpeaking(((m && (m.mode || m)) || '') === 'speaking'),
        onDisconnect: () => {
          if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
          convRef.current = null;
          if (heardRef.current > 0) setPhase('done');
          else { setFailReason('silence'); setPhase('failed'); }
        },
        onError: () => {
          endCall();
          setFailReason('connect');
          setPhase('failed');
        },
      };
      if (deviceId) opts.inputDeviceId = deviceId;
      let conv;
      try {
        conv = await Conversation.startSession(opts);
      } catch (e) {
        if (!opts.inputDeviceId) throw e;
        delete opts.inputDeviceId; // stale device: retry once on the system default
        conv = await Conversation.startSession(opts);
      }
      convRef.current = conv;
    } catch {
      setFailReason('connect');
      setPhase('failed');
    }
  };

  const retry = () => { setPhase('mic'); mic.start(); };

  const bars = Array.from({ length: METER_BARS }, (_, i) => (mic.level / 100) * METER_BARS > i);
  const micReady = mic.status === 'ready';
  const remaining = Math.max(0, MAX_SECONDS - seconds);

  return (
    <div style={{ minHeight: '100vh', background: J.bg, color: J.body, fontFamily: J.font, fontSize: 16, lineHeight: 1.6 }}>
      <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 16, padding: '18px 24px', borderBottom: '1px solid #1B2230' }}>
        <button type="button" onClick={() => { endCall(); navigate('/dashboard'); }}
          style={{ background: 'none', border: 'none', color: J.body, fontWeight: 600, fontSize: 16, cursor: 'pointer', fontFamily: J.font, padding: '10px 0' }}>
          &larr; Dashboard
        </button>
        <span style={{ fontSize: 14, color: J.greenText, fontWeight: 700 }}>Warm-up, not scored</span>
      </header>
      <main style={{ maxWidth: 960, margin: '0 auto', padding: '36px 20px 56px', display: 'flex', flexDirection: 'column', gap: 22 }}>
        <div>
          <div style={{ ...eyebrow, color: J.goldSoft }}>Before your scored call</div>
          <h1 style={{ fontFamily: J.display, fontWeight: 500, fontSize: 'clamp(30px, 5vw, 40px)', color: J.heading, margin: '10px 0 6px', lineHeight: 1.15 }}>
            Make sure Sam can hear you.
          </h1>
          <p style={{ margin: 0, fontSize: 18 }}>
            Sam is a test caller. This takes about a minute, is never scored and is not recorded.
          </p>
        </div>

        {phase === 'mic' && (
          <section style={{ ...card, padding: 26 }} aria-live="polite">
            <h2 style={{ margin: '0 0 10px', fontSize: 20, color: J.heading }}>1. Check your microphone</h2>
            {mic.status === 'idle' && (
              <>
                <p style={{ margin: '0 0 16px' }}>Put your headset on. Your browser will ask to use the microphone: choose Allow.</p>
                <button type="button" style={goldBtn} onClick={() => mic.start()}>Check my microphone</button>
              </>
            )}
            {mic.status === 'requesting' && <p style={{ margin: 0 }}>Waiting for microphone permission...</p>}
            {mic.status === 'failed' && (
              <>
                <p style={{ margin: '0 0 10px', color: J.redText }}>{mic.errorText}</p>
                <ul style={{ margin: '0 0 16px', paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <li>Plug in your headset, then click Try again.</li>
                  <li>Click the lock icon by the web address and set Microphone to Allow.</li>
                  <li>Close other apps that use the microphone, like Zoom or Teams.</li>
                </ul>
                <button type="button" style={outlineBtn} onClick={() => mic.start()}>Try again</button>
              </>
            )}
            {micReady && (
              <>
                {mic.devices.length > 1 && (
                  <label style={{ display: 'block', marginBottom: 14 }}>
                    <span style={{ display: 'block', fontSize: 14, color: J.subtle, marginBottom: 6 }}>Microphone</span>
                    <select value={mic.selectedId} onChange={(e) => mic.selectDevice(e.target.value)}
                      style={{ width: '100%', maxWidth: 480, padding: '12px', background: J.panelDeep, color: J.heading, border: `1px solid ${J.line}`, borderRadius: 6, fontSize: 16, fontFamily: J.font }}>
                      {mic.devices.map((d) => <option key={d.deviceId} value={d.deviceId}>{d.label || 'Microphone'}</option>)}
                    </select>
                  </label>
                )}
                <p style={{ margin: '0 0 8px' }}>Say a few words. The bars should move.</p>
                <div aria-hidden="true" style={{ display: 'flex', gap: 4, alignItems: 'flex-end', height: 36, marginBottom: 18 }}>
                  {bars.map((on, i) => (
                    <span key={i} style={{ width: 10, height: 8 + i * 2.2, borderRadius: 2, background: on ? J.green : J.track }} />
                  ))}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
                  <button type="button" style={goldBtn} onClick={callSam}>Call Sam</button>
                  <button type="button" style={outlineBtn} onClick={goBriefing}>Skip to my briefing</button>
                </div>
              </>
            )}
          </section>
        )}

        {(phase === 'connecting' || phase === 'live') && (
          <section style={{ ...card, padding: 28, borderColor: J.goldLine, textAlign: 'center' }} aria-live="polite">
            <div style={{ ...eyebrow, color: J.goldSoft }}>2. Say hello to Sam</div>
            <div style={{ fontSize: 'clamp(44px, 8vw, 60px)', fontWeight: 800, color: J.heading, lineHeight: 1.1, margin: '10px 0', fontVariantNumeric: 'tabular-nums' }}>
              {phase === 'connecting' ? '...' : `0:${String(remaining).padStart(2, '0')}`}
            </div>
            <p style={{ margin: '0 0 18px', fontSize: 18 }}>
              {phase === 'connecting' ? 'Connecting to Sam...' : (samSpeaking ? 'Sam is speaking.' : 'Your turn. Answer Sam the way you would on a real call.')}
            </p>
            <button type="button" style={outlineBtn} onClick={endCall}>End warm-up</button>
          </section>
        )}

        {phase === 'done' && (
          <section style={{ ...card, padding: 28, borderColor: '#2F5A47' }} aria-live="polite">
            <div style={{ ...eyebrow, color: J.greenText }}>You are ready</div>
            <h2 style={{ margin: '8px 0 6px', fontSize: 26, color: J.heading }}>Sam heard you clearly. You are good to go.</h2>
            <p style={{ margin: '0 0 20px' }}>Your scored call uses the same microphone and browser. Next is your briefing, where you meet your customer.</p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
              <button type="button" style={goldBtn} onClick={goBriefing}>Go to my briefing</button>
              {PRACTICE_ON && (
                <button type="button" style={outlineBtn} onClick={() => navigate('/simulator/practice')}>Do a practice call first</button>
              )}
              <button type="button" style={outlineBtn} onClick={() => navigate('/dashboard')}>Not now, back to dashboard</button>
            </div>
          </section>
        )}

        {phase === 'unavailable' && (
          <section style={{ ...card, padding: 28 }} aria-live="polite">
            <h2 style={{ margin: '0 0 6px', fontSize: 22, color: J.heading }}>{notice}</h2>
            <p style={{ margin: '0 0 18px' }}>Your briefing has its own microphone check, so you can go straight there.</p>
            <button type="button" style={goldBtn} onClick={goBriefing}>Go to my briefing</button>
          </section>
        )}

        {phase === 'failed' && (
          <section style={{ ...card, padding: 28, borderColor: '#5A2A2E' }} aria-live="polite">
            <h2 style={{ margin: '0 0 8px', fontSize: 22, color: J.heading }}>
              {failReason === 'silence' ? 'Sam could not hear you.' : 'We could not connect you to Sam.'}
            </h2>
            <p style={{ margin: '0 0 10px' }}>Good thing this was not your scored call. Try these, then run the warm-up again:</p>
            <ul style={{ margin: '0 0 18px', paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 4 }}>
              <li>Click the lock icon by the web address and set Microphone to Allow.</li>
              <li>Choose your headset, not the laptop microphone, in step 1.</li>
              <li>Close other apps that use the microphone, like Zoom or Teams.</li>
              <li>Use Chrome or Edge on a computer, on a steady internet connection.</li>
            </ul>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
              <button type="button" style={goldBtn} onClick={retry}>Try the warm-up again</button>
              <button type="button" style={outlineBtn} onClick={goBriefing}>Skip to my briefing</button>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
