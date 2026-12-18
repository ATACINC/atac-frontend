/**
 * ATAC Platform - unscored practice calls (Phase 2b candidate journey).
 * Route: /simulator/practice
 *
 * The candidate picks a practice customer, checks their microphone, takes the
 * call with coaching tips on screen, then gets a five-area debrief on the same
 * rubric as the scored call, with a tip and a "say it like this" line per area.
 *
 * Backend: GET /api/practice/options, POST /api/practice/start,
 * POST /api/practice/score. Practice never touches the simulator session,
 * score, cooldown or credential tables, so it cannot help or hurt the
 * credential. Coaching appears here only; the scored call has none.
 */
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Conversation } from '@elevenlabs/client';
import API from '../../api/client';
import { useMicCheck, METER_BARS } from '../../hooks/useMicCheck';
import { J } from '../../components/journey/simJourney';

const MAX_SECONDS = 12 * 60;
const SCORE_TRIES = 8;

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

const COACH_TIPS = [
  { when: 'Opening', text: 'Greet, give your name and the company, and offer to help.' },
  { when: 'Listening', text: 'Let them finish. Then say back the problem in one sentence.' },
  { when: 'Empathy', text: 'Name the feeling once in your own words, then move to action.' },
  { when: 'Checking', text: 'Say what you are checking, so silence never feels like a dead line.' },
  { when: 'Resolution', text: 'Give the cause, the fix, a reference number and when it will happen.' },
  { when: 'Close', text: 'Recap in one sentence, ask if there is anything else, thank them by name.' },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const scoreColor = (n, pass) => (n == null ? J.subtle : n >= pass ? J.greenText : J.amber);
const fmtClock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export default function Practice() {
  const navigate = useNavigate();
  const mic = useMicCheck();
  // phase: loading | pick | mic | connecting | live | scoring | debrief | empty | failed | closed
  const [phase, setPhase] = useState('loading');
  const [options, setOptions] = useState(null);
  const [notice, setNotice] = useState('');
  const [chosen, setChosen] = useState(null);
  const [seconds, setSeconds] = useState(0);
  const [speaking, setSpeaking] = useState(false);
  const [tipIdx, setTipIdx] = useState(0);
  const [result, setResult] = useState(null);
  const [nextStep, setNextStep] = useState(null);
  const convRef = useRef(null);
  const convIdRef = useRef(null);
  const turnsRef = useRef([]);
  const timerRef = useRef(null);
  const practiceIdRef = useRef(null);

  const endCall = () => {
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
    const c = convRef.current;
    convRef.current = null;
    if (c) { try { c.endSession(); } catch { /* ignore */ } }
  };

  const load = async () => {
    setPhase('loading');
    try {
      const res = await API.get('/api/practice/options');
      setOptions(res.data);
      setPhase('pick');
    } catch (err) {
      setNotice(err?.response?.data?.error || 'Practice calls are not available right now.');
      setPhase('closed');
    }
  };

  useEffect(() => {
    load();
    API.get('/api/candidate/me/state')
      .then((r) => setNextStep(r?.data?.nextStep || null))
      .catch(() => {});
    return () => endCall();
  }, []);

  const pick = (s) => { setChosen(s); setPhase('mic'); mic.start(); };

  const scoreCall = async () => {
    setPhase('scoring');
    const id = practiceIdRef.current;
    for (let i = 0; i < SCORE_TRIES; i++) {
      try {
        const res = await API.post('/api/practice/score', {
          practiceId: id,
          conversation_id: convIdRef.current || 'client-transcript',
          transcript: turnsRef.current.length ? turnsRef.current : undefined,
        });
        if (res.status === 202) { await sleep(3000); continue; }
        setResult(res.data);
        setPhase('debrief');
        return;
      } catch (err) {
        if (err?.response?.status === 422) {
          setNotice(err.response.data?.error || 'We did not catch enough of that call to give feedback.');
          setPhase('empty');
          return;
        }
        await sleep(3000);
      }
    }
    setNotice('We could not get feedback for that call. It did not count toward your credential.');
    setPhase('failed');
  };

  const startCall = async () => {
    const deviceId = mic.confirmedDeviceId();
    mic.stop();
    setPhase('connecting');
    turnsRef.current = [];
    convIdRef.current = null;
    setSeconds(0);
    setTipIdx(0);
    let data;
    try {
      const res = await API.post('/api/practice/start', { scenarioCode: chosen.code });
      data = res.data;
    } catch (err) {
      setNotice(err?.response?.data?.error || 'Could not start the practice call.');
      setPhase(err?.response?.status === 429 ? 'closed' : 'failed');
      return;
    }
    practiceIdRef.current = data.practice_id;
    try {
      const opts = {
        signedUrl: data.signed_url,
        onConnect: (payload) => {
          const cid = payload && (payload.conversationId || payload.conversation_id);
          if (cid) convIdRef.current = cid;
          setPhase('live');
          timerRef.current = setInterval(() => {
            setSeconds((s) => {
              if (s + 1 >= MAX_SECONDS) endCall();
              return s + 1;
            });
          }, 1000);
        },
        onMessage: (msg) => {
          const source = (msg && (msg.source || msg.role)) || '';
          const message = (msg && (msg.message || msg.text)) || '';
          if (message.trim()) turnsRef.current.push({ source, message });
          if (source === 'user') setTipIdx((n) => Math.min(n + 1, COACH_TIPS.length - 1));
        },
        onModeChange: (m) => setSpeaking(((m && (m.mode || m)) || '') === 'speaking'),
        onDisconnect: () => {
          if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
          convRef.current = null;
          scoreCall();
        },
        onError: () => {
          endCall();
        },
      };
      if (deviceId) opts.inputDeviceId = deviceId;
      let conv;
      try {
        conv = await Conversation.startSession(opts);
      } catch (e) {
        if (!opts.inputDeviceId) throw e;
        delete opts.inputDeviceId;
        conv = await Conversation.startSession(opts);
      }
      convRef.current = conv;
      if (!convIdRef.current && typeof conv.getId === 'function') {
        try { convIdRef.current = conv.getId(); } catch { /* ignore */ }
      }
    } catch {
      setNotice('We could not connect the call. Check your microphone and connection, then try again.');
      setPhase('failed');
    }
  };

  const bars = Array.from({ length: METER_BARS }, (_, i) => (mic.level / 100) * METER_BARS > i);
  const leftToday = result?.left_today ?? options?.left_today ?? 0;
  const scoredCallNext = nextStep === 'take_simulator';

  return (
    <div style={{ minHeight: '100vh', background: J.bg, color: J.body, fontFamily: J.font, fontSize: 16, lineHeight: 1.6 }}>
      <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 16, padding: '18px 24px', borderBottom: '1px solid #1B2230' }}>
        <button type="button" onClick={() => { endCall(); navigate('/dashboard'); }}
          style={{ background: 'none', border: 'none', color: J.body, fontWeight: 600, fontSize: 16, cursor: 'pointer', fontFamily: J.font, padding: '10px 0' }}>
          &larr; Dashboard
        </button>
        <span style={{ fontSize: 14, color: J.greenText, fontWeight: 700 }}>Practice, not counted toward your credential</span>
      </header>
      <main style={{ maxWidth: 960, margin: '0 auto', padding: '36px 20px 56px', display: 'flex', flexDirection: 'column', gap: 22 }}>
        <div>
          <div style={{ ...eyebrow, color: J.goldSoft }}>Practice calls</div>
          <h1 style={{ fontFamily: J.display, fontWeight: 500, fontSize: 'clamp(30px, 5vw, 40px)', color: J.heading, margin: '10px 0 6px', lineHeight: 1.15 }}>
            {phase === 'debrief' ? 'Here is how that call went.' : 'Practise a real call first.'}
          </h1>
          <p style={{ margin: 0, fontSize: 18 }}>
            Same five areas as your scored call. Coaching tips on screen. Nothing here counts toward your credential.
          </p>
        </div>

        {phase === 'loading' && <p>Loading your practice calls...</p>}

        {phase === 'closed' && (
          <section style={{ ...card, padding: 28 }} aria-live="polite">
            <h2 style={{ margin: '0 0 12px', fontSize: 22, color: J.heading }}>{notice}</h2>
            <button type="button" style={goldBtn} onClick={() => navigate('/dashboard')}>Back to my dashboard</button>
          </section>
        )}

        {phase === 'pick' && options && (
          <>
            <div style={{ fontSize: 20, fontWeight: 800, color: leftToday > 0 ? J.heading : J.amber }}>
              {leftToday > 0 ? `${leftToday} practice ${leftToday === 1 ? 'call' : 'calls'} left today` : 'No practice calls left today. More open tomorrow.'}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
              {options.scenarios.map((s) => (
                <section key={s.code} style={{ ...card, padding: 22, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ ...eyebrow, color: J.goldSoft }}>{s.sector}{s.difficulty ? ` · ${s.difficulty}` : ''}</div>
                  <h2 style={{ margin: 0, fontFamily: J.display, fontWeight: 500, fontSize: 28, color: J.heading }}>{s.persona?.name}</h2>
                  <div style={{ fontSize: 15, color: J.subtle }}>{s.emotionalRead}</div>
                  <p style={{ margin: '4px 0 12px', fontSize: 16 }}>{s.aboutCustomer}</p>
                  <button type="button" style={{ ...goldBtn, marginTop: 'auto', opacity: leftToday > 0 ? 1 : 0.5 }}
                    disabled={leftToday <= 0} onClick={() => pick(s)}>
                    Practise with {s.persona?.name}
                  </button>
                </section>
              ))}
            </div>
          </>
        )}

        {phase === 'mic' && chosen && (
          <section style={{ ...card, padding: 26 }} aria-live="polite">
            <h2 style={{ margin: '0 0 6px', fontSize: 22, color: J.heading }}>Your call with {chosen.persona?.name}</h2>
            <p style={{ margin: '0 0 6px' }}><strong style={{ color: J.heading }}>Your role:</strong> {chosen.role}</p>
            <p style={{ margin: '0 0 6px' }}><strong style={{ color: J.heading }}>What good looks like:</strong> {chosen.whatGoodLooksLike}</p>
            <p style={{ margin: '0 0 18px' }}><strong style={{ color: J.heading }}>You speak first:</strong> {chosen.firstLine}</p>
            {mic.status === 'requesting' && <p style={{ margin: 0 }}>Waiting for microphone permission...</p>}
            {mic.status === 'failed' && (
              <>
                <p style={{ margin: '0 0 12px', color: J.redText }}>{mic.errorText}</p>
                <button type="button" style={outlineBtn} onClick={() => mic.start()}>Try again</button>
              </>
            )}
            {mic.status === 'ready' && (
              <>
                <p style={{ margin: '0 0 8px' }}>Say a few words. The bars should move.</p>
                <div aria-hidden="true" style={{ display: 'flex', gap: 4, alignItems: 'flex-end', height: 36, marginBottom: 18 }}>
                  {bars.map((on, i) => (
                    <span key={i} style={{ width: 10, height: 8 + i * 2.2, borderRadius: 2, background: on ? J.green : J.track }} />
                  ))}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
                  <button type="button" style={goldBtn} onClick={startCall}>Start practice call</button>
                  <button type="button" style={outlineBtn} onClick={() => { mic.stop(); setPhase('pick'); }}>Choose another customer</button>
                </div>
              </>
            )}
          </section>
        )}

        {(phase === 'connecting' || phase === 'live') && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16 }}>
            <section style={{ ...card, padding: 26, borderColor: J.goldLine, textAlign: 'center' }} aria-live="polite">
              <div style={{ ...eyebrow, color: J.goldSoft }}>On the call with {chosen?.persona?.name}</div>
              <div style={{ fontSize: 'clamp(44px, 8vw, 60px)', fontWeight: 800, color: J.heading, lineHeight: 1.1, margin: '10px 0', fontVariantNumeric: 'tabular-nums' }}>
                {phase === 'connecting' ? '...' : fmtClock(seconds)}
              </div>
              <p style={{ margin: '0 0 18px', fontSize: 18 }}>
                {phase === 'connecting' ? 'Connecting...' : (speaking ? `${chosen?.persona?.name} is speaking.` : 'Your turn.')}
              </p>
              <button type="button" style={outlineBtn} onClick={endCall}>End call and get feedback</button>
            </section>
            <section style={{ ...card, padding: 22, borderColor: '#2F5A47' }}>
              <div style={{ ...eyebrow, color: J.greenText }}>Coach</div>
              <div style={{ fontSize: 14, color: J.subtle, marginTop: 6 }}>{COACH_TIPS[tipIdx].when}</div>
              <p style={{ margin: '4px 0 14px', fontSize: 20, fontWeight: 700, color: J.heading, lineHeight: 1.4 }}>{COACH_TIPS[tipIdx].text}</p>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" style={{ ...outlineBtn, padding: '8px 14px', minHeight: 40, fontSize: 14 }}
                  onClick={() => setTipIdx((n) => Math.max(0, n - 1))}>Previous tip</button>
                <button type="button" style={{ ...outlineBtn, padding: '8px 14px', minHeight: 40, fontSize: 14 }}
                  onClick={() => setTipIdx((n) => Math.min(COACH_TIPS.length - 1, n + 1))}>Next tip</button>
              </div>
            </section>
          </div>
        )}

        {phase === 'scoring' && (
          <section style={{ ...card, padding: 28, textAlign: 'center' }} aria-live="polite">
            <h2 style={{ margin: 0, fontSize: 24, color: J.heading }}>Getting your feedback...</h2>
            <p style={{ margin: '8px 0 0' }}>This usually takes under a minute.</p>
          </section>
        )}

        {(phase === 'empty' || phase === 'failed') && (
          <section style={{ ...card, padding: 28 }} aria-live="polite">
            <h2 style={{ margin: '0 0 8px', fontSize: 22, color: J.heading }}>{notice}</h2>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 12 }}>
              <button type="button" style={goldBtn} onClick={load}>Back to practice calls</button>
              <button type="button" style={outlineBtn} onClick={() => navigate('/dashboard')}>Back to my dashboard</button>
            </div>
          </section>
        )}

        {phase === 'debrief' && result && (
          <>
            <section style={{ ...card, padding: 28, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 24 }}>
              <div style={{ fontSize: 'clamp(64px, 12vw, 96px)', fontWeight: 800, lineHeight: 1, color: scoreColor(result.overall, result.pass_mark), fontVariantNumeric: 'tabular-nums' }}>
                {result.overall ?? '--'}
              </div>
              <div style={{ flex: '1 1 260px' }}>
                <div style={{ fontSize: 20, fontWeight: 800, color: J.heading }}>
                  {result.overall >= result.pass_mark
                    ? `That would pass. The pass mark is ${result.pass_mark}.`
                    : `The pass mark is ${result.pass_mark}. Work on the areas at the top first.`}
                </div>
                <div style={{ fontSize: 16, color: J.subtle }}>Practice score. It does not count toward your credential.</div>
              </div>
            </section>
            {[...result.areas].sort((a, b) => (a.score ?? 0) - (b.score ?? 0)).map((a) => (
              <section key={a.key} style={{ ...card, padding: 22 }}>
                <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
                  <h2 style={{ margin: 0, fontSize: 22, color: J.heading }}>{a.label}</h2>
                  <span style={{ fontSize: 32, fontWeight: 800, color: scoreColor(a.score, result.pass_mark), fontVariantNumeric: 'tabular-nums' }}>{a.score ?? '--'}</span>
                </div>
                {a.feedback && <p style={{ margin: '8px 0', color: '#E6E3DA', fontSize: 17 }}>{a.feedback}</p>}
                <p style={{ margin: '8px 0 4px' }}><strong style={{ color: J.heading }}>Try this:</strong> {a.tip}</p>
                <p style={{ margin: 0, padding: '12px 14px', background: J.panelDeep, borderLeft: `3px solid ${J.gold}`, borderRadius: 4, fontStyle: 'italic', color: J.heading }}>
                  Say it like this: &ldquo;{a.example}&rdquo;
                </p>
              </section>
            ))}
            <section style={{ ...card, padding: 24, display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
              {scoredCallNext && (
                <button type="button" style={goldBtn} onClick={() => navigate('/simulator?auto=true')}>Take my scored call</button>
              )}
              {leftToday > 0 && (
                <button type="button" style={scoredCallNext ? outlineBtn : goldBtn} onClick={() => { setResult(null); load(); }}>
                  Practise again ({leftToday} left today)
                </button>
              )}
              <button type="button" style={outlineBtn} onClick={() => navigate('/dashboard')}>Back to my dashboard</button>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
