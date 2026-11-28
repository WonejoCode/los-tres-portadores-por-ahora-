# los-tres-portadores-por-ahora-
Juego de pensar y analizar 

**Jugar online:** https://wonejocode.github.io/los-tres-portadores-por-ahora-/


Juego de navegador para 1 persona contra la IA (5, 7, 8 o 10 participantes), hecho con React, Vite, Framer Motion y Lucide.

## Cómo arrancarlo

```bash
npm install
npm run dev          # abre http://localhost:5173
npm run build        # versión para publicar en Vercel/Netlify (carpeta dist/)
npm run build:single # un único index.html autocontenido (carpeta dist-single/)
npm test             # simula 2.400 partidas de IA y comprueba las reglas
```

También puedes abrir `Los_Tres_Portadores_jugable.html` (en la carpeta superior) directamente en el navegador, sin instalar nada.

## Estructura

- `src/game/engine.js` — reglas puras: reparto, orden de resolución, colapso, ciclos y puntuación.
- `src/game/ai.js` — IA que calcula riesgos (estilos prudente, calculador y audaz).
- `src/App.jsx` — pantallas: menú, partida (elegir, revelar, decidir, resolver) y resultado final.
- `src/components.jsx` — carta, ficha, portador y piedras con animaciones.
- `src/styles.css` — diseño adaptable para ordenador y móvil.
- `scripts/simulate.mjs` — pruebas de reglas y equilibrio.

## Decisiones tomadas donde el documento no cerraba la regla

- **Orden de resolución (regla de Tabo):** actúan primero quienes usan la ficha arcoíris y después el resto, en ambos casos de la carta mayor a la menor. En un empate de cartas va primero quien inicia la ronda (etiqueta «Inicia», rota cada ronda) y los demás empatados siguen en el sentido de las agujas del reloj.
- **Pasar:** quienes pasan forman un grupo final que se ordena por dentro con la misma regla (arcoíris primero, carta mayor antes, empates desde quien inicia).
- **Puntuación:** todos empiezan en 0; cada colapso resta. Gana la puntuación más alta (la menos negativa). Si hay empate, la victoria es compartida.
- **Colapso (cambio pedido por Tabo):** quien provoca el colapso se lleva las piedras que ya estaban en el portador y pierde un punto por cada una. Su propia piedra se queda en el portador, que vuelve a empezar cargando solo ese peso. La carta 0 también cuenta como piedra.
- **Jugador inicial:** se marca con la etiqueta «Inicia» en su asiento (no indica quién va ganando). Quien va ganando lleva una corona; si hay empate en cabeza, la llevan todos los empatados, y no aparece mientras todos tengan la misma puntuación.
- **Pasar:** la IA y la persona deciden a la vez, sin ver qué hacen los demás.
- **Portador con ficha de color:** la persona también lo toca (o pulsa «Colocar»), para seguir el documento.
- **Cartas por ciclo:** tabla del documento principal (una por participante). El menú incluye un «Modo equilibrado» opcional con la tabla del documento de cartas y fichas (5→5, 7→6, 8→7, 10→7).

## Sistema de apuestas

- Saldo inicial de 150 puntos, guardado en el navegador entre partidas.
- Cada partida cuesta 20 de entrada. Se descuenta al terminar, junto con el premio, en una sola operación (150 − 20 + 1 = 131). Si abandonas la partida se cobra la entrada sin premio, y si cierras la página a mitad se cobra al volver. Los puntos de las piedras no afectan al saldo: solo deciden el puesto.
- Premios según la puntuación final: 1º +40, 2º +10, 3º +5, resto +1. Las cantidades están en `src/betting.jsx` (`ENTRY_FEE`, `PRIZES`, `OTHER_PRIZE`).
- Empate en un puesto con premio: minijuego de cartas del 1 al 3 boca abajo y barajadas (del 1 al N si empatan más de tres). Cada empatado elige una y la más alta se queda el mejor puesto. Los empates fuera de los premios no se juegan, porque todos cobran +1.
- Sin saldo para la entrada no se puede jugar; el menú ofrece reiniciar el saldo a 150.

## Skin

Las cartas y fichas usan la skin predeterminada de Tabo (`src/assets/skin/`). Los PNG originales se convirtieron a WebP a 168×252 (cartas) y 132×132 (fichas): unos 60 KB en total frente a 2,9 MB del zip. Para cambiar de skin basta con sustituir esos archivos con los mismos nombres.

Los portadores usan las «Columnas del templo» (`src/assets/pillars/`). Cada columna se partió en capitel, fuste repetible y basa (WebP, unos 90 KB en total), para poder ajustar la altura: en PC se ve entera y en móvil solo el capitel con un trozo de fuste, para que los portadores fijos no ocupen media pantalla. Las piedras se apilan sobre la plataforma del capitel.
