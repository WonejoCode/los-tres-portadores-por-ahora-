import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { COLOR_LABEL, SAFE_LIMIT, COLLAPSE_AT } from './game/engine.js';

// Columnas del templo: capitel + fuste repetible + basa, para ajustar la altura a cada pantalla.
const PILLAR = Object.fromEntries(
  Object.entries(import.meta.glob('./assets/pillars/*.webp', { eager: true, import: 'default' })).map(([k, v]) => [k.split('/').pop().replace('.webp', ''), v]),
);

// Carta rectangular con volteo 3D.
export function Card({ value, revealed = true, selected, disabled, onClick, size = 'md', dimmed }) {
  const reduce = useReducedMotion();
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      className={`card card-${size} ${selected ? 'is-selected' : ''} ${dimmed ? 'is-dimmed' : ''}`}
      onClick={onClick}
      disabled={onClick ? disabled : undefined}
      aria-label={revealed ? `Carta ${value}` : 'Carta boca abajo'}
      aria-pressed={onClick ? !!selected : undefined}
    >
      <motion.div
        className="flip"
        initial={false}
        animate={{ rotateY: revealed ? 0 : 180 }}
        transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 160, damping: 18 }}
      >
        <div className="face card-front">
          <span className="card-corner">{value}</span>
          <span className="card-value">{value}</span>
          <span className="card-corner card-corner-b">{value}</span>
        </div>
        <div className="face card-back" aria-hidden="true" />
      </motion.div>
    </Tag>
  );
}

// Ficha redonda con volteo.
export function Token({ color, revealed = true, selected, disabled, onClick, size = 'md', dimmed }) {
  const reduce = useReducedMotion();
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      className={`token token-${size} ${selected ? 'is-selected' : ''} ${dimmed ? 'is-dimmed' : ''}`}
      onClick={onClick}
      disabled={onClick ? disabled : undefined}
      aria-label={revealed ? `Ficha ${COLOR_LABEL[color]}` : 'Ficha boca abajo'}
      aria-pressed={onClick ? !!selected : undefined}
      title={revealed ? `Ficha ${COLOR_LABEL[color]}` : undefined}
    >
      <motion.div
        className="flip"
        initial={false}
        animate={{ rotateY: revealed ? 0 : 180 }}
        transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 160, damping: 18, delay: 0.08 }}
      >
        <div className={`face token-front tc-${color}`} />
        <div className="face token-back" aria-hidden="true" />
      </motion.div>
    </Tag>
  );
}

// Piedra: su tamaño crece con el peso.
function Stone({ value, owner, index }) {
  const shapes = ['48% 52% 44% 56% / 55% 45% 55% 45%', '56% 44% 52% 48% / 46% 56% 44% 54%', '44% 56% 58% 42% / 52% 48% 52% 48%'];
  const px = 26 + value * 2.6;
  return (
    <motion.div
      className="stone"
      layout
      initial={{ y: -90, opacity: 0, rotate: -12 }}
      animate={{ y: 0, opacity: 1, rotate: (index % 3) * 6 - 6 }}
      exit={{ y: 40, opacity: 0, scale: 0.6, transition: { duration: 0.35 } }}
      transition={{ type: 'spring', stiffness: 260, damping: 16 }}
      style={{ width: px, height: px * 0.82, borderRadius: shapes[index % 3] }}
      title={`${owner}: ${value}`}
    >
      {value}
    </motion.div>
  );
}

export function Carrier({ color, data, players, selectable, highlight, onSelect, collapse }) {
  const pct = Math.min(data.load / SAFE_LIMIT, 1) * 100;
  const danger = data.load >= 10 ? 'is-critical' : data.load >= 7 ? 'is-warn' : '';
  const Tag = selectable ? 'button' : 'div';
  return (
    <Tag
      type={selectable ? 'button' : undefined}
      className={`carrier cc-${color} ${selectable ? 'is-selectable' : ''} ${highlight ? 'is-highlight' : ''} ${collapse ? 'is-collapsing' : ''}`}
      onClick={selectable ? onSelect : undefined}
      aria-label={`Portador ${COLOR_LABEL[color]}, carga ${data.load} de ${SAFE_LIMIT}${selectable ? '. Pulsa para colocar tu piedra' : ''}`}
    >
      <div className="carrier-head">
        <span className="carrier-name"><span className="cn-word">Portador </span>{COLOR_LABEL[color]}</span>
        <span className="carrier-stones">{data.stones.length} {data.stones.length === 1 ? 'piedra' : 'piedras'}</span>
      </div>
      <div className="carrier-stage">
        <div className="carrier-tray">
          <AnimatePresence>
            {data.stones.map((s, i) => (
              <Stone key={s.id} value={s.value} owner={players[s.playerId]?.name} index={i} />
            ))}
          </AnimatePresence>
          {data.stones.length === 0 && <span className="tray-empty">vacío</span>}
        </div>
        <div className="pillar" aria-hidden="true">
          <img className="pillar-cap" src={PILLAR[`${color}_cap`]} alt="" draggable="false" />
          <div className="pillar-shaft" style={{ backgroundImage: `url(${PILLAR[`${color}_shaft`]})` }} />
          <img className="pillar-base" src={PILLAR[`${color}_base`]} alt="" draggable="false" />
        </div>
      </div>
      <div className={`meter ${danger}`}>
        <div className="meter-fill" style={{ width: `${pct}%` }} />
        <span className="meter-text">
          <strong>{data.load}</strong>/{SAFE_LIMIT}
        </span>
      </div>
      <div className="carrier-foot">
        {data.load < COLLAPSE_AT && <span>Colapsa con {COLLAPSE_AT - data.load}+</span>}
      </div>
      <AnimatePresence>
        {collapse && (
          <motion.div
            className="collapse-badge"
            initial={{ scale: 0.4, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            ¡Colapso! {collapse.name} −{collapse.penalty}
          </motion.div>
        )}
      </AnimatePresence>
      {selectable && <span className="carrier-cta">Colocar aquí</span>}
    </Tag>
  );
}

export function UsedStrip({ used, cycle }) {
  const current = used.filter((u) => u.cycle === cycle);
  if (!current.length) return <div className="used-strip used-empty">Sin gastos en este ciclo</div>;
  return (
    <div className="used-strip" aria-label="Gastado en este ciclo">
      {current.map((u, i) => (
        <span key={i} className={`used-chip uc-${u.color}`} title={`Ronda ${u.round}: carta ${u.card}, ficha ${COLOR_LABEL[u.color]}`}>
          {u.card}
        </span>
      ))}
    </div>
  );
}
