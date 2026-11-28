import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Users, Play, RotateCcw, Home, HelpCircle, X, Eye, ArrowRightLeft, Hand, Gauge, Trophy, Scale, Flag, Crown, Skull, Layers, Coins,
} from 'lucide-react';
import {
  PLAYER_MODES, COLORS, COLOR_LABEL, CYCLES, COLLAPSE_AT, SAFE_LIMIT,
  createGame, cardsPerCycle, commitPicks, resolutionOrder, placeStone, advanceRound,
  allowedCarriers, starterOf, standings, winners, makeRng,
} from './game/engine.js';
import { chooseCardToken, decidePass, chooseCarrier } from './game/ai.js';
import { Card, Token, Carrier, UsedStrip } from './components.jsx';
import { EndScreen, loadBalance, saveBalance, setEntryPending, START_BALANCE, ENTRY_FEE, PRIZES, OTHER_PRIZE } from './betting.jsx';

const SPEEDS = { normal: 950, rapido: 380 };

export default function App() {
  const [screen, setScreen] = useState('menu');
  const [config, setConfig] = useState({ players: 5, balanced: false });
  const [game, setGame] = useState(null);
  const [help, setHelp] = useState(false);
  const [round, setRound] = useState(null); // estado de la ronda en curso
  const [speed, setSpeed] = useState('normal');
  const [collapseFx, setCollapseFx] = useState(null);
  const [confirmMenu, setConfirmMenu] = useState(false);
  const rngRef = useRef(makeRng(Date.now()));
  const [balance, setBalanceState] = useState(loadBalance);
  const setBalance = (fn) => setBalanceState((b) => { const v = typeof fn === 'function' ? fn(b) : fn; saveBalance(v); return v; });

  // Abandonar la partida (menú o reiniciar) cobra la entrada sin premio.
  const abandon = () => { setBalance((b) => b - ENTRY_FEE); setEntryPending(false); };
  const start = (cfg = config, avail = balance) => {
    if (avail < ENTRY_FEE) { setScreen('menu'); return; }
    setEntryPending(true); // la entrada se cobra al terminar (junto al premio) o al abandonar
    const seed = Math.floor(Math.random() * 2 ** 31);
    rngRef.current = makeRng(seed ^ 0x9e3779b9);
    setGame(createGame({ players: cfg.players, balanced: cfg.balanced, seed }));
    setRound(newRound());
    setCollapseFx(null);
    setConfirmMenu(false);
    setScreen('game');
  };

  if (screen === 'menu') return <Menu config={config} setConfig={setConfig} onStart={start} help={help} setHelp={setHelp} balance={balance} onResetBalance={() => setBalance(START_BALANCE)} />;
  if (screen === 'end') return <EndScreen key={game.seed} game={game} rng={rngRef.current} balance={balance} onPayout={(prize) => { setBalance((b) => b - ENTRY_FEE + prize); setEntryPending(false); }} onReplay={() => start()} onMenu={() => setScreen('menu')} />;

  return (
    <GameScreen
      game={game} setGame={setGame} round={round} setRound={setRound}
      rng={rngRef.current} speed={speed} setSpeed={setSpeed}
      collapseFx={collapseFx} setCollapseFx={setCollapseFx}
      onEnd={() => setScreen('end')}
      confirmMenu={confirmMenu} setConfirmMenu={setConfirmMenu}
      onMenu={() => { abandon(); setScreen('menu'); }} onRestart={() => { abandon(); start(config, balance - ENTRY_FEE); }} balance={balance}
      help={help} setHelp={setHelp}
    />
  );
}

function newRound() {
  return { phase: 'choose', sel: { card: null, tokenId: null }, picks: null, passes: null, order: [], step: 0, revealed: false, cycleNotice: null };
}

/* ---------------- Menú ---------------- */

function Menu({ config, setConfig, onStart, help, setHelp, balance, onResetBalance }) {
  const broke = balance < ENTRY_FEE;
  const k = cardsPerCycle(config.players, config.balanced);
  return (
    <div className="menu-wrap">
      <header className="menu-hero">
        <div className="hero-carriers" aria-hidden="true">
          {COLORS.map((c, i) => (
            <motion.span key={c} className={`hero-pillar cc-${c}`} initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.1 * i }}>
              {Array.from({ length: 3 - (i % 2) }).map((_, j) => <i key={j} />)}
            </motion.span>
          ))}
        </div>
        <h1>Los Tres Portadores</h1>
        <p className="lede">Elige carta y ficha en secreto, revela, decide si pasas y coloca tu piedra. Quien haga llegar un portador a {COLLAPSE_AT} se lleva las piedras que había.</p>
      </header>

      <section className="menu-panel" aria-labelledby="mp-title">
        <h2 id="mp-title"><Users size={18} /> Participantes</h2>
        <div className="mode-grid" role="radiogroup" aria-label="Número de participantes">
          {PLAYER_MODES.map((n) => (
            <button
              key={n} type="button" role="radio" aria-checked={config.players === n}
              className={`mode ${config.players === n ? 'is-on' : ''}`}
              onClick={() => setConfig({ ...config, players: n })}
            >
              <span className="mode-n">{n}</span>
              <span className="mode-sub">Tú + {n - 1} IA</span>
            </button>
          ))}
        </div>

        <dl className="setup-facts">
          <div><dt>Cartas</dt><dd>0 al {k - 1}</dd></div>
          <div><dt>Rondas por ciclo</dt><dd>{k}</dd></div>
          <div><dt>Rondas totales</dt><dd>{k * CYCLES}</dd></div>
          <div><dt>Colapso</dt><dd>{COLLAPSE_AT} o más</dd></div>
        </dl>

        <label className="toggle">
          <input id="balanced" type="checkbox" checked={config.balanced} onChange={(e) => setConfig({ ...config, balanced: e.target.checked })} />
          <span className="toggle-ui" aria-hidden="true" />
          <span>
            <strong><Scale size={14} /> Modo equilibrado</strong>
            <small>Usa la tabla propuesta en «Sistema de cartas y fichas»: máximo 7 cartas en partidas grandes.</small>
          </span>
        </label>

        <div className="wallet">
          <div className="wallet-main">
            <Coins size={22} />
            <div>
              <span className="wallet-label">Tu saldo</span>
              <strong className="wallet-amount">{balance} puntos</strong>
            </div>
          </div>
          <p className="wallet-rules">Entrar cuesta {ENTRY_FEE}. Premios: 1º +{PRIZES[0]}, 2º +{PRIZES[1]}, 3º +{PRIZES[2]}, resto +{OTHER_PRIZE}. Los empates en puestos con premio se deciden con un minijuego de cartas.</p>
          {broke && (
            <div className="wallet-broke">
              <span>No tienes saldo para la entrada de {ENTRY_FEE}.</span>
              <button type="button" className="btn" onClick={onResetBalance}><RotateCcw size={16} /> Reiniciar saldo a {START_BALANCE}</button>
            </div>
          )}
        </div>

        <div className="menu-actions">
          <button type="button" className="btn btn-primary btn-lg" disabled={broke} onClick={() => onStart(config)}><Play size={18} /> Empezar partida (−{ENTRY_FEE})</button>
          <button type="button" className="btn btn-ghost" onClick={() => setHelp(true)}><HelpCircle size={18} /> Cómo se juega</button>
        </div>
      </section>
      <HelpModal open={help} onClose={() => setHelp(false)} />
    </div>
  );
}

function HelpModal({ open, onClose }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="modal-back" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div className="modal" role="dialog" aria-modal="true" aria-labelledby="help-title" initial={{ y: 20 }} animate={{ y: 0 }} onClick={(e) => e.stopPropagation()}>
            <button type="button" className="icon-btn modal-x" onClick={onClose} aria-label="Cerrar"><X size={18} /></button>
            <h2 id="help-title">Cómo se juega</h2>
            <ol className="rules">
              <li><strong>Elige en secreto</strong> una carta numérica (el peso) y una ficha de color (el portador permitido).</li>
              <li><strong>Revelación:</strong> todas las cartas y fichas se voltean a la vez.</li>
              <li><strong>Jugar o pasar:</strong> pasar no cancela tu jugada; la mueve detrás de quienes juegan.</li>
              <li><strong>Orden:</strong> actúan primero quienes usan la ficha arcoíris y después el resto, en ambos casos de la carta mayor a la menor. Si dos cartas empatan, va primero quien inicia la ronda (etiqueta «Inicia», rota cada ronda) y los demás empatados siguen en el sentido de las agujas del reloj. Quienes pasan van al final, ordenados de la misma forma.</li>
              <li><strong>Coloca tu piedra</strong> en el portador de tu ficha. El arcoíris te deja elegir cualquiera.</li>
              <li><strong>Colapso:</strong> si la carga llega a {COLLAPSE_AT} o más, el portador cae. Quien lo provoca se lleva las piedras que ya estaban y pierde un punto por cada una. Su propia piedra se queda en el portador, que empieza de nuevo cargando solo ese peso.</li>
              <li><strong>Dos ciclos.</strong> Al acabar el primero se renuevan cartas y fichas, pero las cargas se quedan. Todos empiezan con 0 puntos y gana quien tenga más al final.</li>
              <li><strong>Apuestas:</strong> empiezas con {START_BALANCE} de saldo y cada partida cuesta {ENTRY_FEE}, que se descuenta al terminar junto con el premio (o al abandonarla). Al final cobran 1º +{PRIZES[0]}, 2º +{PRIZES[1]}, 3º +{PRIZES[2]} y el resto +{OTHER_PRIZE}. Si hay empate en un puesto con premio, los empatados eligen una carta boca abajo (del 1 al 3, o más si empatan más de tres) y la más alta se queda el mejor puesto.</li>
            </ol>
            <p className="hint">Todos reciben las mismas cartas y fichas. Fíjate en lo que ya gastó cada rival para deducir lo que le queda.</p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ---------------- Partida ---------------- */

function GameScreen({ game, setGame, round, setRound, rng, speed, setSpeed, collapseFx, setCollapseFx, onEnd, confirmMenu, setConfirmMenu, onMenu, onRestart, help, setHelp, balance }) {
  const human = game.players[0];
  const { phase, sel, picks, passes, order, step, revealed } = round;
  const current = phase === 'resolve' && step < order.length ? order[step] : null;
  const humanTurn = current === 0;

  // En pantallas bajas (móvil en horizontal) los portadores pueden quedar fuera de la vista: los acercamos en tu turno.
  useEffect(() => {
    if (!humanTurn) return;
    const el = document.querySelector('.carriers');
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (r.top < 0 || r.bottom > window.innerHeight * 0.6) el.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [humanTurn]);
  const humanPick = picks?.[0];
  const delay = SPEEDS[speed];

  // Revelación: se voltean las cartas poco después de colocarlas boca abajo.
  useEffect(() => {
    if (phase !== 'reveal' || revealed) return;
    const t = setTimeout(() => setRound((r) => ({ ...r, revealed: true })), 700);
    return () => clearTimeout(t);
  }, [phase, revealed, setRound]);

  // Resolución automática de la IA.
  useEffect(() => {
    if (phase !== 'resolve') return;
    if (step >= order.length) {
      const t = setTimeout(() => setRound((r) => ({ ...r, phase: 'roundEnd' })), delay * 0.6);
      return () => clearTimeout(t);
    }
    if (current === 0) return;
    const t = setTimeout(() => {
      const me = game.players[current];
      const { card, color } = picks[current];
      doPlace(current, chooseCarrier(game, me, color, card));
    }, delay);
    return () => clearTimeout(t);
  }, [phase, step, order, current, game, picks, delay]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!collapseFx) return;
    const t = setTimeout(() => setCollapseFx(null), 1600);
    return () => clearTimeout(t);
  }, [collapseFx, setCollapseFx]);

  function doPlace(playerId, carrier) {
    const { card } = picks[playerId];
    const { game: g, event } = placeStone(game, playerId, carrier, card);
    setGame(g);
    if (event.type === 'collapse') setCollapseFx({ carrier, penalty: event.penalty, name: game.players[playerId].name, key: Date.now() });
    setRound((r) => ({ ...r, step: r.step + 1 }));
  }

  function confirmChoice() {
    const token = human.tokens.find((t) => t.id === sel.tokenId);
    const all = { 0: { card: sel.card, tokenId: token.id, color: token.color } };
    for (const p of game.players) if (!p.isHuman) all[p.id] = chooseCardToken(game, p, rng);
    setRound((r) => ({ ...r, phase: 'reveal', picks: all, revealed: false }));
  }

  function decide(humanPasses) {
    const all = { 0: humanPasses };
    for (const p of game.players) if (!p.isHuman) all[p.id] = decidePass(game, p, picks, rng);
    const ord = resolutionOrder(game, picks, all);
    setGame(commitPicks(game, picks));
    setRound((r) => ({ ...r, phase: 'resolve', passes: all, order: ord, step: 0 }));
  }

  function nextRound() {
    const { game: g, status } = advanceRound(game);
    setGame(g);
    if (status === 'end') return onEnd();
    setRound({ ...newRound(), cycleNotice: status === 'cycle' ? g.combo : null });
  }

  // Últimas rondas: elección forzada si solo queda una opción.
  useEffect(() => {
    if (phase !== 'choose') return;
    const auto = {};
    if (human.cards.length === 1 && sel.card == null) auto.card = human.cards[0];
    if (human.tokens.length === 1 && sel.tokenId == null) auto.tokenId = human.tokens[0].id;
    if (Object.keys(auto).length) setRound((r) => ({ ...r, sel: { ...r.sel, ...auto } }));
  }, [phase, human.cards, human.tokens, sel.card, sel.tokenId, setRound]);

  const starter = starterOf(game);
  // Corona para quien va ganando (todos los empatados en cabeza). No se muestra si todos van igual.
  const scores = game.players.map((p) => p.score);
  const best = Math.max(...scores);
  const leaders = new Set(scores.some((s) => s !== best) ? game.players.filter((p) => p.score === best).map((p) => p.id) : []);
  const passCount = passes ? Object.values(passes).filter(Boolean).length : 0;
  const placedIds = new Set(order.slice(0, step));

  return (
    <div className="game">
      <header className="topbar">
        <div className="brand">Los Tres Portadores</div>
        <div className="status-pills">
          <span className="pill"><Layers size={14} /> <span className="pill-word">Ciclo </span>{game.cycle}/{CYCLES}</span>
          <span className="pill">Ronda {game.round}/{game.k}</span>
          <span className="pill pill-soft pill-starter" title="El jugador inicial gana los empates de cartas iguales y rota cada ronda"><Flag size={13} /> Inicia: {game.players[starter].name}</span>
          <span className="pill pill-soft" title={`Tu saldo: ${balance}. La entrada de ${ENTRY_FEE} se descuenta al terminar la partida.`}><Coins size={13} /> {balance}</span>
        </div>
        <div className="top-actions">
          <button type="button" className="icon-btn" onClick={() => setSpeed(speed === 'normal' ? 'rapido' : 'normal')} aria-label="Cambiar velocidad de la IA" title="Velocidad de la IA">
            <Gauge size={18} /><span className="icon-label">{speed === 'normal' ? 'Normal' : 'Rápido'}</span>
          </button>
          <button type="button" className="icon-btn" onClick={() => setHelp(true)} aria-label="Cómo se juega"><HelpCircle size={18} /></button>
          <button type="button" className="icon-btn" onClick={() => setConfirmMenu(true)} aria-label="Salir al menú"><Home size={18} /></button>
        </div>
      </header>

      <main className="board">
        <section className="carriers" aria-label="Portadores">
          {COLORS.map((c) => {
            const can = humanTurn && allowedCarriers(humanPick.color).includes(c);
            return (
              <Carrier
                key={c} color={c} data={game.carriers[c]} players={game.players}
                selectable={can} highlight={current != null && current !== 0 && allowedCarriers(picks[current].color).includes(c)}
                onSelect={() => doPlace(0, c)}
                collapse={collapseFx?.carrier === c ? collapseFx : null}
              />
            );
          })}
        </section>

        <section className="seats" aria-label="Participantes" style={{ '--cols': game.n <= 5 ? 5 : game.n <= 8 ? 4 : 5 }}>
          {game.players.map((p) => {
            const pick = picks?.[p.id];
            const pos = order.indexOf(p.id);
            const isPassing = passes?.[p.id];
            return (
              <article key={p.id} className={`seat ${p.isHuman ? 'is-human' : ''} ${current === p.id ? 'is-active' : ''} ${placedIds.has(p.id) ? 'is-done' : ''}`}>
                <div className="seat-head">
                  <span className="seat-name">
                    {leaders.has(p.id) && <Crown size={15} className="leader-ic" aria-label="Va ganando" title="Va ganando" />}
                    {p.name}
                    {p.id === starter && (
                      <span className="starter-tag" title="Jugador inicial de esta ronda: gana los empates de cartas iguales">
                        <Flag size={11} /> Inicia
                      </span>
                    )}
                  </span>
                  <span className={`seat-score ${p.score < 0 ? 'neg' : ''}`}>{p.score}</span>
                </div>
                <div className="seat-sub">{p.isHuman ? 'Tú' : `IA ${p.style}`}{p.collapses ? ` · ${p.collapses} colapso${p.collapses > 1 ? 's' : ''}` : ''}</div>
                <div className="seat-play">
                  {pick ? (
                    <>
                      <Card size="sm" value={pick.card} revealed={revealed} />
                      <Token size="sm" color={pick.color} revealed={revealed} />
                    </>
                  ) : (
                    <span className="thinking">{phase === 'choose' ? (p.isHuman ? 'Eligiendo…' : 'Pensando…') : ''}</span>
                  )}
                  {passes && (
                    <span className={`decision ${isPassing ? 'pass' : 'keep'}`}>
                      {isPassing ? 'Pasa' : 'Juega'}
                      {pos >= 0 && <b>#{pos + 1}</b>}
                    </span>
                  )}
                </div>
                <UsedStrip used={p.used} cycle={game.cycle} />
              </article>
            );
          })}
        </section>

        <aside className="side">
          {order.length > 0 && (
            <div className="panel">
              <h3>Orden de resolución</h3>
              <ol className="order-list">
                {order.map((id, i) => (
                  <li key={id} className={`${i < step ? 'done' : ''} ${i === step ? 'now' : ''} ${passes[id] ? 'passed' : ''}`}>
                    <span className="ord-n">{i + 1}</span>
                    <span className="ord-name">{game.players[id].name}</span>
                    <span className={`ord-tok tc-${picks[id].color}`} aria-label={COLOR_LABEL[picks[id].color]} />
                    <span className="ord-card">{picks[id].card}</span>
                    {passes[id] && <span className="ord-pass">pasa</span>}
                  </li>
                ))}
              </ol>
            </div>
          )}
          <Log game={game} />
        </aside>
      </main>

      <HandPanel
        phase={phase} human={human} sel={sel} setSel={(s) => setRound((r) => ({ ...r, sel: { ...r.sel, ...s } }))}
        revealed={revealed} picks={picks} humanTurn={humanTurn} current={current} game={game}
        onConfirm={confirmChoice} onReveal={() => setRound((r) => ({ ...r, phase: 'decide' }))}
        onDecide={decide} onPlaceForced={() => doPlace(0, humanPick.color)} onNext={nextRound}
        passCount={passCount}
      />

      <AnimatePresence>
        {round.cycleNotice && (
          <motion.div className="modal-back" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div className="modal" role="dialog" aria-modal="true" aria-labelledby="cyc-title" initial={{ scale: 0.92 }} animate={{ scale: 1 }}>
              <h2 id="cyc-title">Empieza el ciclo {game.cycle}</h2>
              <p>Todos recuperan las cartas del 0 al {game.k - 1} y reciben una nueva combinación de fichas, la misma para todos:</p>
              <div className="combo-row">{round.cycleNotice.map((c, i) => <Token key={i} color={c} size="md" />)}</div>
              <p className="hint">Las cargas de los portadores se mantienen: verde {game.carriers.green.load}, rojo {game.carriers.red.load}, azul {game.carriers.blue.load}.</p>
              <button type="button" className="btn btn-primary" onClick={() => setRound((r) => ({ ...r, cycleNotice: null }))}>Seguir</button>
            </motion.div>
          </motion.div>
        )}
        {confirmMenu && (
          <motion.div className="modal-back" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setConfirmMenu(false)}>
            <motion.div className="modal modal-sm" role="dialog" aria-modal="true" aria-labelledby="exit-title" onClick={(e) => e.stopPropagation()}>
              <h2 id="exit-title">¿Dejar la partida?</h2>
              <p>Se perderá el progreso de esta partida y se cobrará su entrada de {ENTRY_FEE}, sin premio. Reiniciar empieza una partida nueva con su propia entrada.</p>
              <div className="modal-actions">
                <button type="button" className="btn btn-ghost" onClick={() => setConfirmMenu(false)}>Seguir jugando</button>
                <button type="button" className="btn" disabled={balance - ENTRY_FEE < ENTRY_FEE} onClick={onRestart}><RotateCcw size={16} /> Reiniciar (−{ENTRY_FEE})</button>
                <button type="button" className="btn btn-primary" onClick={onMenu}><Home size={16} /> Menú</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      <HelpModal open={help} onClose={() => setHelp(false)} />
    </div>
  );
}

function HandPanel({ phase, human, sel, setSel, revealed, picks, humanTurn, current, game, onConfirm, onReveal, onDecide, onPlaceForced, onNext, passCount }) {
  const humanPick = picks?.[0];
  let title, body, action;

  if (phase === 'choose') {
    title = 'Elige en secreto una carta y una ficha';
    const seen = new Set();
    body = (
      <div className="hand">
        <div className="hand-row" role="group" aria-label="Tus cartas">
          {Array.from({ length: game.k }, (_, v) => {
            const has = human.cards.includes(v);
            return <Card key={v} value={v} selected={sel.card === v} disabled={!has} dimmed={!has} onClick={() => setSel({ card: v })} />;
          })}
        </div>
        <div className="hand-row" role="group" aria-label="Tus fichas">
          {human.tokens.map((t) => {
            const dup = seen.has(t.color); seen.add(t.color);
            return dup ? null : (
              <div key={t.id} className="token-slot">
                <Token color={t.color} selected={human.tokens.find((x) => x.id === sel.tokenId)?.color === t.color} onClick={() => setSel({ tokenId: t.id })} />
                <span className="token-count">×{human.tokens.filter((x) => x.color === t.color).length}</span>
              </div>
            );
          })}
        </div>
      </div>
    );
    action = (
      <button type="button" className="btn btn-primary" disabled={sel.card == null || sel.tokenId == null} onClick={onConfirm}>
        <Hand size={16} /> Colocar boca abajo
      </button>
    );
  } else if (phase === 'reveal') {
    title = revealed ? 'Todas las elecciones están a la vista' : 'Volteando cartas y fichas…';
    body = <p className="hand-note">Mira qué ha elegido cada participante y calcula cómo quedará cada portador.</p>;
    action = <button type="button" className="btn btn-primary" disabled={!revealed} onClick={onReveal}><Eye size={16} /> Decidir</button>;
  } else if (phase === 'decide') {
    title = '¿Mantienes tu posición o pasas?';
    body = (
      <p className="hand-note">
        Tu jugada: carta <b>{humanPick.card}</b> con ficha <b>{COLOR_LABEL[humanPick.color]}</b>. Pasar no la cancela: la mueve detrás de quienes juegan. Los rivales deciden a la vez que tú.
      </p>
    );
    action = (
      <div className="btn-pair">
        <button type="button" className="btn btn-primary" onClick={() => onDecide(false)}><Play size={16} /> Jugar</button>
        <button type="button" className="btn" onClick={() => onDecide(true)}><ArrowRightLeft size={16} /> Pasar</button>
      </div>
    );
  } else if (phase === 'resolve') {
    if (humanTurn) {
      const rainbow = humanPick.color === 'rainbow';
      title = rainbow ? 'Tu turno: elige cualquier portador' : `Tu turno: coloca tu piedra en el portador ${COLOR_LABEL[humanPick.color]}`;
      body = <p className="hand-note">Peso de tu piedra: <b>{humanPick.card}</b>. Toca un portador resaltado.</p>;
      action = !rainbow && <button type="button" className="btn btn-primary" onClick={onPlaceForced}>Colocar en {COLOR_LABEL[humanPick.color]}</button>;
    } else {
      title = current != null ? `Juega ${game.players[current].name}…` : 'Ronda resuelta';
      body = <p className="hand-note">{passCount ? `${passCount} participante${passCount > 1 ? 's pasan' : ' pasa'} esta ronda.` : 'Nadie pasa esta ronda.'}</p>;
    }
  } else if (phase === 'roundEnd') {
    const last = game.round === game.k;
    const end = last && game.cycle === CYCLES;
    title = end ? 'Última ronda terminada' : last ? `Fin del ciclo ${game.cycle}` : `Fin de la ronda ${game.round}`;
    body = <p className="hand-note">Cargas: verde {game.carriers.green.load}, rojo {game.carriers.red.load}, azul {game.carriers.blue.load}. Tu puntuación: <b>{human.score}</b>.</p>;
    action = (
      <button type="button" className="btn btn-primary" onClick={onNext}>
        {end ? <><Trophy size={16} /> Ver resultado</> : last ? 'Empezar ciclo 2' : 'Siguiente ronda'}
      </button>
    );
  }

  return (
    <section className={`hand-panel ${humanTurn ? 'is-turn' : ''}`} aria-live="polite">
      <div className="hand-text">
        <h2>{title}</h2>
        {body}
      </div>
      {action && <div className="hand-action">{action}</div>}
    </section>
  );
}

function Log({ game }) {
  const items = [...game.log].reverse().slice(0, 30);
  return (
    <div className="panel">
      <h3>Registro</h3>
      {items.length === 0 ? (
        <p className="muted">Aún no hay piedras colocadas.</p>
      ) : (
        <ul className="log">
          {items.map((e, i) => {
            if (e.type === 'cycle') return <li key={i} className="log-cycle">Comienza el ciclo {e.cycle}</li>;
            const name = game.players[e.playerId].name;
            return e.type === 'collapse' ? (
              <li key={i} className="log-collapse">
                <Skull size={13} /> {name} pone {e.card} en {COLOR_LABEL[e.carrier]} ({e.load}), lo hace colapsar y se lleva {e.penalty} piedra{e.penalty === 1 ? '' : 's'}: −{e.penalty}. Su piedra se queda ({e.card})
              </li>
            ) : (
              <li key={i}><span className={`dot tc-${e.carrier}`} /> {name} pone {e.card} en {COLOR_LABEL[e.carrier]} → {e.load}</li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

