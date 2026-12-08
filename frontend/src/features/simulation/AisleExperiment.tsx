import { useEffect, useState } from 'react';
import type { Position } from '../../types';

interface Replay {
  original: Position[];
  detour: Position[];
  block: Position;
  walls: Position[];
  width: number;
  height: number;
}

const points = (route: Position[]) => route.map(p => `${p.x + 0.5},${p.y + 0.5}`).join(' ');

export function AisleExperiment() {
  const [replay, setReplay] = useState<Replay | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const [tick, setTick] = useState<number | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setFailed(false);
    fetch('/api/simulations/aisle-demo', { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error('Replay unavailable');
        return response.json();
      }).then(setReplay).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [attempt]);

  const last = replay ? replay.detour.length - 1 : 0;
  useEffect(() => {
    if (tick === null || tick >= last) return;
    const timer = window.setTimeout(() => setTick(tick + 1), 200);
    return () => window.clearTimeout(timer);
  }, [tick, last]);

  const robot = replay?.detour[tick ?? 0];
  return <section className="aisle-experiment">
    <div>
      <h2>Aisle experiment</h2>
      <p>Close the highlighted cell between Pickup A and Outbound Bay 1. Watch the robot find its way around it.</p>
      {replay && <button className="delivery-action" disabled={tick !== null && tick < last}
        onClick={() => setTick(window.matchMedia('(prefers-reduced-motion: reduce)').matches ? last : 0)}>
        {tick === null ? 'Block this aisle' : tick === last ? 'Replay detour' : 'Following detour…'}
      </button>}
      <p role="status">{failed ? 'The experiment could not load.' : !replay ? 'Loading routes…' :
        tick === last ? `Open aisle: ${replay.original.length - 1} ticks. Blocked aisle: ${last} ticks. Detour added ${last - replay.original.length + 1} ticks.` :
        'Dashed line: open aisle. Solid line: detour.'}</p>
      {failed && <button onClick={() => setAttempt(attempt + 1)}>Retry</button>}
    </div>
    {replay && robot && <svg viewBox={`0 0 ${replay.width} 7`} role="img" aria-label="Delivery route past the highlighted aisle cell">
      {replay.walls.filter(p => p.y < 7).map(p => <rect key={`${p.x}-${p.y}`} x={p.x} y={p.y} width=".96" height=".96" fill="var(--rack-fill)" />)}
      <polyline points={points(replay.original)} fill="none" stroke="var(--muted)" strokeWidth=".16" strokeDasharray=".35 .25"/>
      {tick !== null && <polyline points={points(replay.detour.slice(0, tick + 1))} fill="none" stroke="#14b8a6" strokeWidth=".16"/>}
      <rect x={replay.block.x + .1} y={replay.block.y + .1} width=".8" height=".8" rx=".12" fill={tick === null ? 'none' : '#ef4444'} stroke="#f59e0b" strokeWidth=".14"/>
      <circle cx={robot.x + .5} cy={robot.y + .5} r=".32" fill="#14b8a6" stroke="var(--copy)" strokeWidth=".09"/>
    </svg>}
  </section>;
}
