import { J } from './simJourney';

// Presentational three-step tracker. ProgressTracker derives the steps from
// /me/state; screens that already know the state (assessment result) pass
// steps directly. step.state: done | issued | current | todo | locked.

function Dot({ n, state }) {
  const base = {
    width: 40, height: 40, borderRadius: '50%', flex: 'none', boxSizing: 'border-box',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    fontWeight: 800, fontSize: 16, fontFamily: J.font,
  };
  if (state === 'done') return <span aria-hidden="true" style={{ ...base, background: J.green, color: '#08110C' }}>&#10003;</span>;
  if (state === 'issued') return <span aria-hidden="true" style={{ ...base, background: J.gold, color: '#1A1206' }}>&#10003;</span>;
  if (state === 'current') return <span aria-hidden="true" style={{ ...base, border: `2px solid ${J.gold}`, color: J.gold }}>{n}</span>;
  return <span aria-hidden="true" style={{ ...base, border: '2px solid #3A4354', color: J.subtle }}>{n}</span>;
}

const NOTE_COLOR = { done: J.greenText, issued: J.goldSoft, current: J.goldSoft, todo: J.goldSoft, locked: J.subtle };
const STATE_WORD = { done: 'complete', issued: 'complete', current: 'current step', todo: 'current step', locked: 'not started' };

export default function ProgressTrackerStatic({ steps }) {
  return (
    <nav aria-label="Your progress" className="vault-up" style={{ marginBottom: 24 }}>
      <style>{`
        .jr-track { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:16px; }
        @media (max-width: 760px) { .jr-track { grid-template-columns:minmax(0,1fr); gap:12px; } }
      `}</style>
      <ol className="jr-track" style={{
        listStyle: 'none', margin: 0, padding: '20px 24px', background: J.panel,
        border: `1px solid ${J.line}`, borderRadius: 8, fontFamily: J.font,
      }}>
        {steps.map((s, i) => (
          <li key={s.title} aria-current={s.state === 'current' || s.state === 'todo' ? 'step' : undefined}
            style={{ display: 'flex', gap: 14, alignItems: 'center', minWidth: 0 }}>
            <Dot n={i + 1} state={s.state === 'todo' ? 'current' : s.state} />
            <div style={{ minWidth: 0 }}>
              <div style={{ color: J.heading, fontWeight: 700, fontSize: 16, lineHeight: 1.35 }}>
                {i + 1}. {s.title}<span style={{ position: 'absolute', left: -9999 }}>, {STATE_WORD[s.state]}</span>
              </div>
              <div style={{ color: NOTE_COLOR[s.state], fontSize: 15, lineHeight: 1.4 }}>{s.note}</div>
            </div>
          </li>
        ))}
      </ol>
    </nav>
  );
}
