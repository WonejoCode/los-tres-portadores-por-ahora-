// Sistema de apuestas: saldo guardado en el navegador, entrada por partida, premios por puesto
// y minijuego de cartas para desempatar los puestos con premio.
import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Trophy, RotateCcw, Home, Coins, Shuffle } from 'lucide-react';
import { CYCLES, shuffle } from './game/engine.js';
import { Card } from './components.jsx';

export const START_BALANCE = 150;
export const ENTRY_FEE = 20;
export const PRIZES = [40, 10, 5]; // 1º, 2º y 3º
export const OTHER_PRIZE = 1;
export const prizeFor = (pos) => PRIZES[pos] ?? OTHER_PRIZE;

const KEY = 'ltp-saldo';
const PENDING = 'ltp-entrada-pendiente';
// La entrada se liquida al terminar o abandonar la partida, en una sola operación con el premio.
// Si se cerró la página a mitad de partida, la entrada pendiente se cobra al volver.
export function loadBalance() {
  try {
    const raw = localStorage.getItem(KEY);
    let v = raw != null && Number.isFinite(Number(raw)) ? Number(raw) : START_BALANCE;
    if (localStorage.getItem(PENDING)) {
      v -= ENTRY_FEE;
      localStorage.setItem(KEY, String(v));
      localStorage.removeItem(PENDING);
    }
    return v;
  } catch {
    return START_BALANCE;
  }
}
export function setEntryPending(on) {
  try {
    if (on) localStorage.setItem(PENDING, '1');
    else localStorage.removeItem(PENDING);
  } catch {
    /* sin almacenamiento */
  }
}
export function saveBalance(v) {
  try {
    localStorage.setItem(KEY, String(v));
  } catch {
    /* sin almacenamiento: el saldo dura mientras la página esté abierta */
  }
}

// Agrupa por puntuación (de mayor a menor). Cada grupo: { start, players }.
export function scoreGroups(players) {
  const sorted = [...players].sort((a, b) => b.score - a.score || a.id - b.id);
  const groups = [];
  for (const p of sorted) {
    const last = groups[groups.length - 1];
    if (last && last.players[0].score === p.score) last.players.push(p);
    else groups.push({ start: groups.reduce((s, g) => s + g.players.length, 0), players: [p] });
  }
  return groups;
}

// Un empate necesita minijuego si comparte un puesto con premio (1º a 3º).
const needsTieBreak = (g) => g.players.length > 1 && g.start < PRIZES.length;

const ORD = ['1º', '2º', '3º'];
const posLabel = (i) => ORD[i] ?? `${i + 1}º`;
const joinY = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} y ${a[a.length - 1]}` : a[0]);

/* -------- Minijuego de desempate -------- */

function TieBreak({ group, rng, onDone }) {
  const size = Math.max(3, group.players.length);
  const [cards] = useState(() => shuffle(Array.from({ length: size }, (_, i) => i + 1), rng));
  const [picks, setPicks] = useState({}); // playerId -> índice de carta
  const human = group.players.find((p) => p.isHuman);
  const humanPicked = !human || picks[human.id] != null;
  const done = group.players.every((p) => picks[p.id] != null);
  const [revealed, setRevealed] = useState(false);

  // La IA elige al azar entre las cartas que quedan, una tras otra.
  useEffect(() => {
    if (!humanPicked || done) return;
    const next = group.players.find((p) => !p.isHuman && picks[p.id] == null);
    const t = setTimeout(() => {
      const taken = new Set(Object.values(picks));
      const free = cards.map((_, i) => i).filter((i) => !taken.has(i));
      setPicks((pk) => ({ ...pk, [next.id]: free[Math.floor(rng() * free.length)] }));
    }, 550);
    return () => clearTimeout(t);
  }, [humanPicked, done, picks, group, cards, rng]);

  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => setRevealed(true), 500);
    return () => clearTimeout(t);
  }, [done]);

  const owner = (i) => group.players.find((p) => picks[p.id] === i);
  const ordered = done ? [...group.players].sort((a, b) => cards[picks[b.id]] - cards[picks[a.id]]) : [];
  const places = joinY(group.players.map((_, i) => posLabel(group.start + i)));

  return (
    <motion.div className="end-card" initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
      <Shuffle size={34} className="end-trophy" />
      <h1>Desempate</h1>
      <p className="lede">
        {joinY(group.players.map((p) => (p.isHuman ? 'tú' : p.name)))} empatan con {group.players[0].score} puntos por los puestos {places}.
        Hay {size} cartas del 1 al {size} boca abajo y barajadas. Cada uno elige una y la carta más alta se queda el mejor puesto.
      </p>
      <div className="tb-cards" role="group" aria-label="Cartas de desempate">
        {cards.map((v, i) => {
          const who = owner(i);
          const canPick = human && !humanPicked && !who;
          return (
            <div key={i} className="tb-slot">
              <Card value={v} revealed={revealed} size="md" onClick={canPick ? () => setPicks((pk) => ({ ...pk, [human.id]: i })) : undefined} />
              <span className={`tb-owner ${who?.isHuman ? 'me' : ''}`}>{who ? (who.isHuman ? 'Tú' : who.name) : canPick ? 'Elegir' : '—'}</span>
            </div>
          );
        })}
      </div>
      {human && !humanPicked && <p className="hint">Toca una carta para elegirla.</p>}
      {revealed && (
        <ol className="tb-result">
          {ordered.map((p, i) => (
            <li key={p.id} className={p.isHuman ? 'me' : ''}>
              <b>{posLabel(group.start + i)}</b> {p.isHuman ? 'Tú' : p.name} <span>carta {cards[picks[p.id]]}</span>
            </li>
          ))}
        </ol>
      )}
      <div className="menu-actions">
        <button type="button" className="btn btn-primary" disabled={!revealed} onClick={() => onDone(ordered)}>Continuar</button>
      </div>
    </motion.div>
  );
}

/* -------- Pantalla final con premios -------- */

export function EndScreen({ game, rng, balance, onPayout, onReplay, onMenu }) {
  const initial = useMemo(() => scoreGroups(game.players), [game]);
  const [groups, setGroups] = useState(initial);
  const pending = groups.findIndex((g) => needsTieBreak(g) && !g.resolved);
  const ranking = pending === -1 ? groups.flatMap((g) => g.players) : null;
  const paid = useRef(false);
  const [before, setBefore] = useState(balance);

  useEffect(() => {
    if (!ranking || paid.current) return;
    paid.current = true;
    setBefore(balance);
    onPayout(prizeFor(ranking.findIndex((p) => p.isHuman)));
  }, [ranking, balance, onPayout]);

  if (pending !== -1) {
    const g = groups[pending];
    return (
      <div className="end-wrap">
        <TieBreak
          key={pending} group={g} rng={rng}
          onDone={(ordered) => setGroups((gs) => gs.map((x, i) => (i === pending ? { ...x, players: ordered, resolved: true } : x)))}
        />
      </div>
    );
  }

  const winner = ranking[0];
  const humanPos = ranking.findIndex((p) => p.isHuman);
  const humanPrize = prizeFor(humanPos);
  const tieBroken = new Set(groups.filter((g) => g.resolved).flatMap((g) => g.players.map((p) => p.id)));
  const totalCollapses = game.log.filter((e) => e.type === 'collapse').length;
  const canReplay = balance >= ENTRY_FEE;

  return (
    <div className="end-wrap">
      <motion.div className="end-card" initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
        <Trophy size={40} className="end-trophy" />
        <h1>{winner.isHuman ? '¡Has ganado!' : `${winner.name} gana`}</h1>
        <p className="lede">{game.n} participantes · {game.k * CYCLES} rondas · {totalCollapses} colapsos</p>

        <div className="wallet-summary">
          <Coins size={20} />
          <div>
            <strong>Quedas {posLabel(humanPos)} y cobras {humanPrize} {humanPrize === 1 ? 'punto' : 'puntos'}</strong>
            <span>Entrada −{ENTRY_FEE} · premio +{humanPrize} · balance de la partida {humanPrize - ENTRY_FEE >= 0 ? '+' : ''}{humanPrize - ENTRY_FEE}</span>
            <span>Saldo: {before} → <b>{balance}</b></span>
          </div>
        </div>

        <table className="ranking">
          <thead><tr><th>#</th><th>Participante</th><th>Puntos</th><th>Premio</th></tr></thead>
          <tbody>
            {ranking.map((p, i) => (
              <tr key={p.id} className={`${p.isHuman ? 'me' : ''} ${i === 0 ? 'win' : ''}`}>
                <td>{i + 1}</td>
                <td>{p.name}{tieBroken.has(p.id) && <span className="tb-tag">desempate</span>}</td>
                <td>{p.score}</td>
                <td>+{prizeFor(i)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!canReplay && <p className="hint">No te queda saldo para otra entrada de {ENTRY_FEE}. Puedes reiniciarlo a {START_BALANCE} desde el menú.</p>}
        <div className="menu-actions">
          <button type="button" className="btn btn-primary" disabled={!canReplay} onClick={onReplay}><RotateCcw size={16} /> Repetir partida (−{ENTRY_FEE})</button>
          <button type="button" className="btn btn-ghost" onClick={onMenu}><Home size={16} /> Volver al menú</button>
        </div>
      </motion.div>
    </div>
  );
}
