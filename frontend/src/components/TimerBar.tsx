export function TimerBar({ remaining, total }: { remaining: number; total: number }) {
  const pct   = Math.max(0, (remaining / total) * 100);
  const mm    = String(Math.floor(remaining / 60)).padStart(2, '0');
  const ss    = String(remaining % 60).padStart(2, '0');
  const color = pct > 40 ? 'rgb(46, 159, 224)' : pct > 20 ? 'var(--warn)' : 'var(--danger)';
  return (
    <div className="timer-bar-wrap">
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
        <span style={{ fontSize: '.72rem', color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '.05em', fontWeight: 600 }}>
          Time Remaining
        </span>
        <span style={{ fontWeight: 700, color, fontSize: '1rem' }}>{mm}:{ss}</span>
      </div>
      <div className="timer-bar-track">
        <div className="timer-bar-fill"
          style={{ width: `${pct}%`, background: color, boxShadow: `0 0 8px ${color}60` }} />
      </div>
    </div>
  );
}
