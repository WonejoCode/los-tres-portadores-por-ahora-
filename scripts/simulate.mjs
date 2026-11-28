// Simula partidas completas solo con IA para comprobar reglas y equilibrio: npm test
import { createGame, commitPicks, resolutionOrder, placeStone, advanceRound, makeRng, winners, PLAYER_MODES, cardsPerCycle } from '../src/game/engine.js';
import { chooseCardToken, decidePass, chooseCarrier } from '../src/game/ai.js';

function play(n, balanced, seed) {
  const rng = makeRng(seed);
  let g = createGame({ players: n, balanced, seed });
  const sameCombo = new Set();
  let rounds = 0, collapses = 0, passes = 0;
  for (;;) {
    // todos reciben la misma combinación, con arcoíris y los tres colores
    const combos = g.players.map((p) => JSON.stringify(p.tokens.map((t) => t.color)));
    if (g.round === 1) {
      if (new Set(combos).size !== 1) throw new Error('combinación distinta');
      for (const c of ['rainbow', 'green', 'red', 'blue']) if (!g.combo.includes(c)) throw new Error('falta ' + c);
      sameCombo.add(combos[0]);
    }
    const picks = Object.fromEntries(g.players.map((p) => [p.id, chooseCardToken(g, p, rng)]));
    const pass = Object.fromEntries(g.players.map((p) => [p.id, decidePass(g, p, picks, rng)]));
    passes += Object.values(pass).filter(Boolean).length;
    const order = resolutionOrder(g, picks, pass);
    // orden: jugar antes que pasar; arcoíris antes; carta mayor antes; empate desde el inicial en sentido horario
    const key = (id) => [pass[id] ? 1 : 0, picks[id].color === 'rainbow' ? 0 : 1, -picks[id].card, (id - g.roundIndex % g.n + g.n) % g.n];
    for (let i = 1; i < order.length; i++) {
      const a = key(order[i - 1]), b = key(order[i]);
      const j = a.findIndex((x, k) => x !== b[k]);
      if (j < 0 || a[j] > b[j]) throw new Error('orden de resolución incorrecto');
    }
    g = commitPicks(g, picks);
    for (const id of order) {
      const me = g.players[id];
      const carrier = chooseCarrier(g, me, picks[id].color, picks[id].card);
      if (picks[id].color !== 'rainbow' && carrier !== picks[id].color) throw new Error('color no permitido');
      const r = placeStone(g, id, carrier, picks[id].card);
      g = r.game;
      if (r.event.type === 'collapse') {
        collapses++;
        const c = g.carriers[carrier];
        if (c.stones.length !== 1 || c.load !== picks[id].card || c.stones[0].playerId !== id) throw new Error('la piedra del colapso no se quedó');
      }
      for (const c of Object.values(g.carriers)) if (c.load > 12) throw new Error('carga > 12 sin colapso');
    }
    rounds++;
    const adv = advanceRound(g);
    if (adv.status === 'cycle') {
      if (g.players.some((p) => p.cards.length || p.tokens.length)) throw new Error('recursos sin gastar');
      const loads = JSON.stringify(g.carriers);
      if (JSON.stringify(adv.game.carriers) !== loads) throw new Error('las cargas no persisten');
    }
    g = adv.game;
    if (adv.status === 'end') break;
  }
  const k = cardsPerCycle(n, balanced);
  if (rounds !== 2 * k) throw new Error(`rondas ${rounds} != ${2 * k}`);
  return { rounds, collapses, passes, scores: g.players.map((p) => p.score), win: winners(g).map((p) => p.id) };
}

for (const balanced of [false, true]) {
  for (const n of PLAYER_MODES) {
    let col = 0, pas = 0, humanWins = 0, minScore = 0, rounds = 0;
    const N = 300;
    for (let s = 1; s <= N; s++) {
      const r = play(n, balanced, s * 7919 + n);
      col += r.collapses; pas += r.passes; rounds = r.rounds;
      if (r.win.includes(0)) humanWins++;
      minScore = Math.min(minScore, ...r.scores);
    }
    console.log(`${balanced ? 'equilibrado' : 'estándar   '} ${String(n).padStart(2)} jug · ${rounds} rondas · colapsos/partida ${(col / N).toFixed(1)} · pasar/partida ${(pas / N).toFixed(1)} · peor puntuación ${minScore} · gana asiento 0 ${(100 * humanWins / N).toFixed(0)}%`);
  }
}
console.log('OK: todas las comprobaciones de reglas pasaron');
