// IA de Los Tres Portadores: calcula riesgos en lugar de elegir al azar.
// Estilos: prudente (teme más el colapso), calculador (equilibrado), audaz (más ruido, tiende trampas).
import { COLORS, SAFE_LIMIT, COLLAPSE_AT, allowedCarriers, resolutionOrder, seatDistance } from './engine.js';

const STYLE = {
  prudente: { riskWeight: 1.4, noise: 0.15, rainbowCost: 0.8, bluff: 0.02 },
  calculador: { riskWeight: 1.0, noise: 0.1, rainbowCost: 0.6, bluff: 0.04 },
  audaz: { riskWeight: 0.7, noise: 0.35, rainbowCost: 0.4, bluff: 0.1 },
};

const styleOf = (p) => STYLE[p.style] ?? STYLE.calculador;

// Probabilidad de que un rival juegue cada color, según las fichas que le quedan (información pública).
function colorOdds(player) {
  const odds = { green: 0, red: 0, blue: 0 };
  const total = player.tokens.length || 1;
  for (const t of player.tokens) {
    if (t.color === 'rainbow') COLORS.forEach((c) => (odds[c] += 1 / 3 / total));
    else odds[t.color] += 1 / total;
  }
  return odds;
}

// Estima la carga que habrá en `color` antes de que se resuelva una carta de valor `card`.
// Orden: arcoíris primero, luego de mayor a menor carta; empate a favor de quien está antes desde el inicial.
function estimateBefore(game, me, color, card, myRainbow) {
  const carrier = game.carriers[color];
  let load = carrier.load;
  let stones = carrier.stones.length;
  for (const p of game.players) {
    if (p.id === me.id || p.cards.length === 0) continue;
    const odds = colorOdds(p);
    const pRainbow = p.tokens.filter((t) => t.color === 'rainbow').length / (p.tokens.length || 1);
    const earlier = seatDistance(game, p.id) < seatDistance(game, me.id);
    const ahead = (v) => v > card || (v === card && earlier);
    const avg = (f) => p.cards.filter(f).reduce((s, v) => s + v, 0) / p.cards.length;
    const share = (f) => p.cards.filter(f).length / p.cards.length;
    // Sus jugadas arcoíris (1/3 hacia este color) van antes que mis jugadas normales.
    const rbW = pRainbow / 3;
    const plainW = odds[color] - rbW;
    if (myRainbow) {
      load += rbW * avg(ahead); stones += rbW * share(ahead);
    } else {
      load += rbW * avg(() => true) + plainW * avg(ahead);
      stones += rbW + plainW * share(ahead);
    }
  }
  return { load, stones };
}

function riskOf(game, me, color, card, myRainbow) {
  const { load, stones } = estimateBefore(game, me, color, card, myRainbow);
  const margin = SAFE_LIMIT - (load + card);
  const spread = 1.2 + 0.35 * Math.sqrt(game.n);
  const risk = 1 / (1 + Math.exp(margin / spread));
  return { risk, stones: Math.max(stones, 0.5) };
}

// Elige carta y ficha en secreto.
export function chooseCardToken(game, me, rng) {
  const s = styleOf(me);
  const options = [];
  const seenColors = new Set();
  const tokens = me.tokens.filter((t) => !seenColors.has(t.color) && seenColors.add(t.color));
  const lastRounds = me.tokens.length <= 2;
  for (const card of me.cards) {
    for (const token of tokens) {
      const colors = allowedCarriers(token.color);
      const best = colors
        .map((c) => riskOf(game, me, c, card, token.color === 'rainbow'))
        .reduce((a, b) => (a.risk * a.stones <= b.risk * b.stones ? a : b));
      let score = s.riskWeight * best.risk * best.stones;
      score -= 0.12 * card * (1 - best.risk); // soltar cartas altas cuando es seguro
      if (token.color === 'rainbow' && !lastRounds) score += s.rainbowCost;
      score += (rng() - 0.5) * 2 * s.noise;
      options.push({ card, tokenId: token.id, color: token.color, score });
    }
  }
  options.sort((a, b) => a.score - b.score);
  const { card, tokenId, color } = options[0];
  return { card, tokenId, color };
}

// Elección de portador para simulaciones: el portador seguro menos cargado, o el de menos piedras.
function simpleCarrier(carriers, color, card) {
  const allowed = allowedCarriers(color);
  const safe = allowed.filter((c) => carriers[c].load + card <= SAFE_LIMIT);
  if (safe.length) return safe.reduce((a, b) => (carriers[a].load <= carriers[b].load ? a : b));
  return allowed.reduce((a, b) => (carriers[a].stones.length <= carriers[b].stones.length ? a : b));
}

// Simula la ronda completa y devuelve la penalización que recibiría `playerId`.
export function simulatePenalty(game, picks, passes, playerId) {
  const carriers = Object.fromEntries(
    COLORS.map((c) => [c, { load: game.carriers[c].load, stones: [...game.carriers[c].stones] }]),
  );
  let penalty = 0;
  for (const id of resolutionOrder(game, picks, passes)) {
    const { card, color } = picks[id];
    const target = simpleCarrier(carriers, color, card);
    const c = carriers[target];
    if (c.load + card >= COLLAPSE_AT) {
      if (id === playerId) penalty += c.stones.length;
      carriers[target] = { load: card, stones: [card] };
    } else {
      c.stones.push(card);
      c.load += card;
    }
  }
  return penalty;
}

// Tras revelar: ¿mantengo mi posición o paso?
export function decidePass(game, me, picks, rng) {
  const s = styleOf(me);
  const none = Object.fromEntries(game.players.map((p) => [p.id, false]));
  const keepPenalty = simulatePenalty(game, picks, none, me.id);
  const passPenalty = simulatePenalty(game, picks, { ...none, [me.id]: true }, me.id);
  if (passPenalty < keepPenalty) return true;
  if (passPenalty === 0 && keepPenalty === 0) return rng() < s.bluff;
  return false;
}

// Cuando llega su turno con una ficha arcoíris (o la única opción permitida).
export function chooseCarrier(game, me, color, card) {
  const allowed = allowedCarriers(color);
  if (allowed.length === 1) return allowed[0];
  const safe = allowed.filter((c) => game.carriers[c].load + card <= SAFE_LIMIT);
  if (safe.length) {
    // El audaz deja el portador lo más cargado posible para tender una trampa; el resto juega seguro.
    const byLoad = [...safe].sort((a, b) => game.carriers[a].load - game.carriers[b].load);
    return me.style === 'audaz' ? byLoad[byLoad.length - 1] : byLoad[0];
  }
  // Colapso inevitable: minimizar la penalización.
  return allowed.reduce((a, b) => (game.carriers[a].stones.length <= game.carriers[b].stones.length ? a : b));
}
