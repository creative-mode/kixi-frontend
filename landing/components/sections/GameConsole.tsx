'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { spritePath } from './Bug';
import { GameboyBody } from './Gameboy';

/**
 * O Game Boy do herói: um mini-jogo de naves no ecrã de 160 x 144.
 *
 * Sozinho, a nave do Kixi escolhe o inimigo mais baixo, alinha-se por baixo e dispara (modo `auto`).
 * Dura 5 s e pára no último fotograma (WCAG 2.2.2); com movimento reduzido nem arranca.
 * Quem quiser joga: setas e espaço com o foco na consola, os botões desenhados com o dedo ou o rato,
 * ou o botão «Jogar». Sem toques durante 10 s, volta a ficar parado. O estado é função do `tick`,
 * por isso servidor e cliente desenham o mesmo primeiro fotograma.
 */
const W = 160;
const H = 144;
const COLS = 6;
const ROWS = 3;
const GAP_X = 19;
const GAP_Y = 15;
const START_X = 14;
const START_Y = 22;
const SHIP_Y = 120;
const KINDS = ['moth', 'fly', 'fly'] as const;
const AUTO_MS = 5000;
const IDLE_MS = 10000;

type Enemy = { col: number; row: number; alive: boolean };
type State = { t: number; wave: number; ox: number; oy: number; dir: 1 | -1; enemies: Enemy[]; shipX: number; cool: number; bullets: { x: number; y: number }[]; booms: { x: number; y: number; age: number }[]; score: number };
type Input = { dir: -1 | 0 | 1; fire: boolean };
type Mode = 'auto' | 'play' | 'idle';

const wave = (n: number, score: number): State => ({
  t: 0, wave: n, ox: 0, oy: 0, dir: 1, shipX: 80, cool: 0, bullets: [], booms: [], score,
  enemies: Array.from({ length: COLS * ROWS }, (_, i) => ({ col: i % COLS, row: Math.floor(i / COLS), alive: true })),
});
const pos = (s: State, e: Enemy) => ({ x: START_X + e.col * GAP_X + s.ox, y: START_Y + e.row * GAP_Y + s.oy });

function step(s: State, manual: Input | null): State {
  const t = s.t + 1;
  let { ox, oy, dir } = s;
  // a formação desliza de lado aos saltos e desce uma linha em cada ponta, como nos jogos antigos
  if (t % 5 === 0) {
    const alive = s.enemies.filter((e) => e.alive);
    const left = Math.min(...alive.map((e) => pos(s, e).x));
    const right = Math.max(...alive.map((e) => pos(s, e).x + 10));
    if ((dir === 1 && right + 3 > W - 8) || (dir === -1 && left - 3 < 8)) { dir = (dir * -1) as 1 | -1; oy += 3; } else ox += dir * 3;
  }
  const next: State = { ...s, t, ox, oy, dir, bullets: s.bullets.map((b) => ({ x: b.x, y: b.y - 6 })).filter((b) => b.y > 8), booms: s.booms.map((b) => ({ ...b, age: b.age + 1 })).filter((b) => b.age < 4), enemies: s.enemies.map((e) => ({ ...e })) };

  const alive = next.enemies.filter((e) => e.alive);
  if (alive.length === 0 || next.oy > 50) return wave(s.wave + 1, s.score);
  next.cool = Math.max(0, s.cool - 1);
  if (manual) {
    next.shipX = Math.max(10, Math.min(W - 10, s.shipX + manual.dir * 4));
    if (manual.fire && next.cool === 0) { next.bullets.push({ x: Math.round(next.shipX), y: SHIP_Y - 2 }); next.cool = 6; }
  } else {
    // a nave alinha-se por baixo do inimigo mais baixo e mais próximo, e dispara quando lá chega
    const low = Math.max(...alive.map((e) => e.row));
    const target = alive.filter((e) => e.row === low).map((e) => pos(next, e).x + 5).sort((a, b) => Math.abs(a - s.shipX) - Math.abs(b - s.shipX))[0];
    const dx = target - s.shipX;
    next.shipX = Math.max(10, Math.min(W - 10, s.shipX + Math.sign(dx) * Math.min(3, Math.abs(dx))));
    if (Math.abs(dx) <= 4 && next.cool === 0) { next.bullets.push({ x: Math.round(next.shipX), y: SHIP_Y - 2 }); next.cool = 7; }
  }

  for (const b of next.bullets) {
    for (const e of next.enemies) {
      if (!e.alive) continue;
      const p = pos(next, e);
      if (b.x >= p.x - 1 && b.x <= p.x + 11 && b.y >= p.y && b.y <= p.y + 9) {
        e.alive = false; b.y = -99;
        next.booms.push({ x: p.x + 4, y: p.y + 3, age: 0 });
        next.score += 10 * (ROWS - e.row);
      }
    }
  }
  next.bullets = next.bullets.filter((b) => b.y > 0);
  return next;
}

const pad = (n: number) => String(n % 10000).padStart(4, '0');

function Screen({ s, mode }: { s: State; mode: Mode }) {
  const ship = spritePath('ship');
  const kinds = { moth: spritePath('moth'), fly: spritePath('fly') };
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="gb__game" shapeRendering="crispEdges" preserveAspectRatio="xMidYMid slice" aria-hidden="true" fill="var(--lcd-3)" style={{ fontFamily: 'var(--font-pixel)' }}>
      <text x="8" y="14" fontSize="7">{pad(s.score)}</text>
      <text x={W - 8} y="14" fontSize="7" textAnchor="end">W{s.wave}</text>
      {s.enemies.map((e) => {
        if (!e.alive) return null;
        const p = pos(s, e);
        const k = kinds[KINDS[e.row]];
        const bob = (s.t >> 2) & 1;
        return <path key={`${e.col}-${e.row}`} d={k.d} transform={`translate(${Math.round(p.x)} ${Math.round(p.y) + bob})`} />;
      })}
      {s.booms.map((b, i) => (
        <g key={i} transform={`translate(${b.x} ${b.y})`}>
          <path d={`M${-1 - b.age} 0h${3 + b.age * 2}v1h-${3 + b.age * 2}zM0 ${-1 - b.age}v${3 + b.age * 2}h1v-${3 + b.age * 2}z`} />
        </g>
      ))}
      {s.bullets.map((b, i) => <rect key={i} x={b.x} y={b.y} width="1" height="4" />)}
      <g transform={`translate(${Math.round(s.shipX) - 6} ${SHIP_Y})`}><path d={ship.d} /></g>
      <rect x="6" y="134" width={W - 12} height="1" />
      {mode === 'idle' && ((s.t >> 3) & 1) === 0 ? <text x={W / 2} y="142" fontSize="5" textAnchor="middle">JOGA TU</text> : null}
    </svg>
  );
}

export function GameConsole() {
  const [s, setS] = useState<State>(() => wave(1, 0));
  const [mode, setMode] = useState<Mode>('auto');
  const [tabHidden, setTabHidden] = useState(false);
  const input = useRef<Input>({ dir: 0, fire: false });
  const held = useRef({ left: false, right: false });
  const idleTimer = useRef<number | undefined>(undefined);

  const stop = useCallback(() => {
    window.clearTimeout(idleTimer.current);
    held.current = { left: false, right: false };
    input.current = { dir: 0, fire: false };
    setMode('idle');
  }, []);

  /** Qualquer toque passa ao modo manual e rearma o temporizador de inatividade. */
  const touch = useCallback(() => {
    setMode('play');
    window.clearTimeout(idleTimer.current);
    idleTimer.current = window.setTimeout(stop, IDLE_MS);
  }, [stop]);

  const sync = () => { input.current.dir = held.current.left === held.current.right ? 0 : held.current.left ? -1 : 1; };
  const press = (k: 'left' | 'right' | 'fire', down: boolean) => {
    if (k === 'fire') input.current.fire = down; else { held.current[k] = down; sync(); }
    if (down) touch();
  };

  useEffect(() => {
    const onVis = () => setTabHidden(document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  // arranque: demonstração de 5 s, e nada com movimento reduzido
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setMode('idle'); return; }
    const id = window.setTimeout(() => setMode((m) => (m === 'auto' ? 'idle' : m)), AUTO_MS);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => () => window.clearTimeout(idleTimer.current), []);

  useEffect(() => {
    if (mode === 'idle' || tabHidden) return;
    const id = window.setInterval(() => setS((x) => step(x, mode === 'play' ? input.current : null)), 70);
    return () => window.clearInterval(id);
  }, [mode, tabHidden]);

  function onKey(e: React.KeyboardEvent, down: boolean) {
    const k = e.key;
    if (down && k === 'Escape') { stop(); return; }
    const map: Record<string, 'left' | 'right' | 'fire'> = { ArrowLeft: 'left', ArrowRight: 'right', ' ': 'fire', Enter: 'fire' };
    const action = map[k];
    if (!action || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    press(action, down);
  }

  const pointer = (k: 'left' | 'right' | 'fire') => ({
    onPointerDown: (e: React.PointerEvent) => { e.currentTarget.setPointerCapture(e.pointerId); press(k, true); },
    onPointerUp: () => press(k, false),
    onPointerCancel: () => press(k, false),
    onKeyDown: (e: React.KeyboardEvent) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); press(k, true); } },
    onKeyUp: (e: React.KeyboardEvent) => { if (e.key === ' ' || e.key === 'Enter') press(k, false); },
  });

  const playing = mode === 'play';
  return (
    <figure className="gbx">
      <div
        className="gb"
        role="group"
        aria-label="Game Boy do Kixi: mini-jogo opcional. Com o foco aqui, usa as setas para mover a nave e o espaço para disparar. Escape para parar."
        tabIndex={0}
        onKeyDown={(e) => onKey(e, true)}
        onKeyUp={(e) => onKey(e, false)}
        onBlur={() => { held.current = { left: false, right: false }; input.current = { dir: 0, fire: false }; }}
      >
        <GameboyBody />
        <div className="gb__lcd" aria-hidden="true"><Screen s={s} mode={mode} /></div>
        <button type="button" tabIndex={-1} aria-label="Esquerda" className="gb__key gb__key--l" {...pointer('left')} />
        <button type="button" tabIndex={-1} aria-label="Direita" className="gb__key gb__key--r" {...pointer('right')} />
        <button type="button" tabIndex={-1} aria-label="Disparar" className="gb__key gb__key--a" {...pointer('fire')} />
      </div>
      <figcaption className="gbx__cap">
        <button type="button" className="gbx__toggle" aria-pressed={playing} onClick={() => (playing ? stop() : touch())}>
          {playing ? 'Parar o jogo' : 'Jogar'}
        </button>
        <span className="gbx__hint">Toca nos botões ou usa as setas e o espaço.</span>
      </figcaption>
    </figure>
  );
}
