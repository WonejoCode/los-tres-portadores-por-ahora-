// Lógica pura de Los Tres Portadores. Sin React: se puede probar con Node.

export const COLORS = ['green', 'red', 'blue'];
export const COLOR_LABEL = { green: 'verde', red: 'rojo', blue: 'azul', rainbow: 'arcoíris' };
export const SAFE_LIMIT = 12; // carga máxima segura
export const COLLAPSE_AT = 13; // colapsa al alcanzar 13 o más
export const CYCLES = 2;
export const PLAYER_MODES = [5, 7, 8, 10];

// Tabla del documento principal: una carta por participante (0 a n-1).
// Tabla alternativa de equilibrio (documento de cartas y fichas).
const BALANCED_CARDS = { 5: 5, 7: 6, 8: 7, 10: 7 };

export function cardsPerCycle(players, balanced) {
  return balanced ? BALANCED_CARDS[players] ?? players : players;
}

const AI_NAMES = ['Lucía', 'Mateo', 'Valeria', 'Bruno', 'Inés', 'Tomás', 'Carmen', 'Diego', 'Olivia'];
const AI_STYLES = ['prudente', 'calculador', 'audaz'];

// RNG con semilla (mulberry32) para poder reproducir partidas en pruebas.
export function makeRng(seed = Date.now()) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle(arr, rng) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Combinación de fichas idéntica para todos: arcoíris + verde + roja + azul + resto aleatorio, mezclada.
export function makeTokenCombo(count, rng) {
  const combo = ['rainbow', 'green', 'red', 'blue'];
  while (combo.length < count) combo.push(COLORS[Math.floor(rng() * 3)]);
  return shuffle(combo.slice(0, count), rng);
}

export function emptyCarriers() {
  return Object.fromEntries(COLORS.map((c) => [c, { load: 0, stones: [] }]));
}

function dealResources(players, k, combo) {
  return players.map((p) => ({
    ...p,
    cards: Array.from({ length: k }, (_, i) => i),
    tokens: combo.map((color, i) => ({ id: `t${i}`, color })),
  }));
}

export function createGame({ players: n, balanced = false, humanName = 'Tú', seed = Date.now() }) {
  const rng = makeRng(seed);
  const k = cardsPerCycle(n, balanced);
  const names = shuffle(AI_NAMES, rng);
  const base = Array.from({ length: n }, (_, i) => ({
    id: i,
    name: i === 0 ? humanName : names[i - 1],
    isHuman: i === 0,
    style: i === 0 ? null : AI_STYLES[Math.floor(rng() * AI_STYLES.length)],
    score: 0,
    collapses: 0,
    used: [], // historial público: {cycle, round, card, color}
  }));
  const combo = makeTokenCombo(k, rng);
  return {
    seed,
    rngState: Math.floor(rng() * 2 ** 31),
    n,
    k,
    balanced,
    cycle: 1,
    round: 1,
    roundIndex: 0, // ronda global (0..2k-1), sirve para el jugador inicial rotatorio
    combo,
    players: dealResources(base, k, combo),
    carriers: emptyCarriers(),
    log: [],
  };
}

export function starterOf(game) {
  return game.roundIndex % game.n;
}

// Distancia de asiento desde el jugador inicial de la ronda (desempate).
export function seatDistance(game, playerId) {
  return (playerId - starterOf(game) + game.n) % game.n;
}

// Orden de resolución: primero quienes juegan, luego quienes pasan.
// Dentro de cada grupo: primero las fichas arcoíris, después el resto; en ambos casos de la carta
// mayor a la menor. En empate de carta va primero quien inicia y después, en el sentido de las
// agujas del reloj (orden de asiento) a partir de él.
export function resolutionOrder(game, picks, passes) {
  const rb = (id) => (picks[id].color === 'rainbow' ? 0 : 1);
  const cmp = (a, b) => rb(a) - rb(b) || picks[b].card - picks[a].card || seatDistance(game, a) - seatDistance(game, b);
  const ids = game.players.map((p) => p.id);
  const keep = ids.filter((id) => !passes[id]).sort(cmp);
  const pass = ids.filter((id) => passes[id]).sort(cmp);
  return [...keep, ...pass];
}

// Gasta la carta y la ficha elegidas y deja constancia pública.
export function commitPicks(game, picks) {
  return {
    ...game,
    players: game.players.map((p) => {
      const pick = picks[p.id];
      return {
        ...p,
        cards: p.cards.filter((c) => c !== pick.card),
        tokens: p.tokens.filter((t) => t.id !== pick.tokenId),
        used: [...p.used, { cycle: game.cycle, round: game.round, card: pick.card, color: pick.color }],
      };
    }),
  };
}

export function allowedCarriers(color) {
  return color === 'rainbow' ? [...COLORS] : [color];
}

// Coloca una piedra. Si la carga llega a 13 o más, el portador colapsa:
// quien lo provoca se lleva las piedras que ya estaban (penalización = cuántas eran)
// y su propia piedra se queda sola en el portador, que pasa a cargar solo su peso.
export function placeStone(game, playerId, carrier, card) {
  const c = game.carriers[carrier];
  const stone = { id: `${game.cycle}-${game.round}-${playerId}`, value: card, playerId };
  const stones = [...c.stones, stone];
  const load = c.load + card;
  if (load >= COLLAPSE_AT) {
    const penalty = c.stones.length;
    const event = { type: 'collapse', playerId, carrier, card, load, penalty, cycle: game.cycle, round: game.round };
    return {
      game: {
        ...game,
        carriers: { ...game.carriers, [carrier]: { load: card, stones: [stone] } },
        players: game.players.map((p) =>
          p.id === playerId ? { ...p, score: p.score - penalty, collapses: p.collapses + 1 } : p,
        ),
        log: [...game.log, event],
      },
      event,
    };
  }
  const event = { type: 'place', playerId, carrier, card, load, cycle: game.cycle, round: game.round };
  return {
    game: { ...game, carriers: { ...game.carriers, [carrier]: { load, stones } }, log: [...game.log, event] },
    event,
  };
}

// Avanza a la siguiente ronda. Devuelve también si empieza un ciclo nuevo o termina la partida.
export function advanceRound(game) {
  const roundIndex = game.roundIndex + 1;
  if (game.round < game.k) {
    return { game: { ...game, round: game.round + 1, roundIndex }, status: 'round' };
  }
  if (game.cycle >= CYCLES) {
    return { game: { ...game, roundIndex }, status: 'end' };
  }
  const rng = makeRng(game.rngState);
  const combo = makeTokenCombo(game.k, rng);
  return {
    game: {
      ...game,
      cycle: game.cycle + 1,
      round: 1,
      roundIndex,
      combo,
      rngState: Math.floor(rng() * 2 ** 31),
      players: dealResources(game.players, game.k, combo),
      log: [...game.log, { type: 'cycle', cycle: game.cycle + 1 }],
    },
    status: 'cycle',
  };
}

export function standings(game) {
  return [...game.players].sort((a, b) => b.score - a.score || a.collapses - b.collapses || a.id - b.id);
}

export function winners(game) {
  const best = Math.max(...game.players.map((p) => p.score));
  return game.players.filter((p) => p.score === best);
}
