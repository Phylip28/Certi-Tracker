# Design system · Certi-Tracker

Identidad visual del sitio: **morado predominante sobre blanco**.
Los valores viven en [`frontend/src/theme/tokens.css`](frontend/src/theme/tokens.css): es la única fuente
de verdad. Este documento explica qué es cada token y cuándo usarlo.

## Principios

1. **El morado manda, el blanco respira.** El morado ocupa la barra lateral, el bloque de
   la meta, los botones principales y los estados activos. Las tarjetas y el contenido van
   en blanco para que leer sea cómodo.
2. **Un solo acento.** No hay un segundo color de marca. Las series de datos usan colores
   distintos al morado de los botones solo donde hace falta distinguir categorías.
3. **Los componentes solo usan tokens semánticos.** Nunca un `#hex` suelto ni un paso de la
   rampa (`--purple-600`) dentro de un componente. Si hace falta un rol nuevo, se agrega
   primero en `tokens.css`.

## Rampa de marca (morado)

| Token | Hex | Uso típico |
|---|---|---|
| `--purple-50`  | `#f6f3ff` | Fondo suave (hover, filas activas) |
| `--purple-100` | `#ede7fe` | Botón suave, chips |
| `--purple-200` | `#dcd2fd` | Bordes destacados |
| `--purple-300` | `#c2b1fb` | Texto morado en modo oscuro |
| `--purple-400` | `#a487f7` | Acentos de gráficas en modo oscuro |
| `--purple-500` | `#8b5cf6` | Ilustraciones de herramientas |
| `--purple-600` | `#7c3aed` | **Primario** (botones, foco, barras de magnitud) |
| `--purple-700` | `#6a2bd4` | Hover del primario, enlaces, inicio del degradado de marca |
| `--purple-800` | `#5622ad` | — |
| `--purple-900` | `#451d88` | Final del degradado de marca |
| `--purple-950` | `#2a1060` | Base de las sombras |

Neutros: blanco `#ffffff` para las tarjetas, `#faf9fc` para la página y
`#1c1825` / `#625d6e` para el texto. Todos están levemente teñidos de morado para que
combinen con la marca.

## Tokens semánticos

| Rol | Claro | Oscuro | Para qué |
|---|---|---|---|
| `--page` | `#faf9fc` | `#110e18` | Fondo de la página |
| `--surface` | `#ffffff` | `#1a1625` | Tarjetas, formularios, tablas |
| `--surface-2` | `#f6f3ff` | `#241e33` | Hover, pistas de barras, fondos de chips |
| `--text` / `--text-2` | `#1c1825` / `#625d6e` | `#f1eef7` / `#a39db2` | Texto principal y secundario |
| `--border` | morado al 11 % | blanco al 9 % | Bordes finos |
| `--primary` | `#7c3aed` | `#7c3aed` | Botón principal, foco, barras de magnitud (texto blanco encima: 5.7:1) |
| `--primary-hover` | `#6a2bd4` | `#6a2bd4` | Hover del principal |
| `--primary-soft` | `#ede7fe` | `#2e2547` | Botón secundario (`button.soft`) |
| `--primary-ink` | `#6a2bd4` | `#c2b1fb` | Texto morado sobre blanco: enlaces, estados activos |
| `--on-primary` | `#ffffff` | `#ffffff` | Texto sobre morado |
| `--brand-surface` | degradado 700 → 900 | degradado violeta profundo | Barra lateral y tarjeta de la meta (`.brand-card`) |
| `--on-brand` / `--on-brand-2` | blanco / blanco al 72 % | igual | Texto sobre la superficie de marca |
| `--brand-inset` / `--brand-line` | blanco al 8 % / al 16 % | igual | Panel y líneas dentro de la superficie de marca (cuenta regresiva) |
| `--brand-shadow` | sombra morada | contorno sutil | Profundidad del bloque de la meta |
| `--nav-active-bg` / `--nav-active-ink` | blanco / `#6a2bd4` | `#7c3aed` / blanco | Sección activa en la barra lateral |
| `--border-strong` | morado al 17 % | blanco al 14 % | Contorno de campos y botones (algo más visible que `--border`) |
| `--primary-ring` | `#c2b1fb` | violeta al 55 % | Hover de campos y de tarjetas que se abren |

## Colores de datos

Las gráficas tienen sus propios colores, en orden fijo y validados para daltonismo
(separación ΔE ≥ 12 entre pares adyacentes en los dos modos):

| Serie | Claro | Oscuro |
|---|---|---|
| Teoría | `#7c3aed` (morado) | `#9775f5` |
| Práctica | `#f47230` (naranja) | `#e76624` |
| Evaluación | `#00b894` (aqua) | `#00a888` |

- Teoría usa el morado de marca, así que la gráfica también tiene la identidad del sitio.
- En modo claro, naranja y aqua tienen menos de 3:1 de contraste con el blanco. Por eso
  toda gráfica va con leyenda y con un tooltip o una tabla con los valores.
- Para magnitudes de una sola serie (confianza, tiempo por dominio) se usa solo `--primary`.
- Si cambias estos colores, valídalos de nuevo antes de usarlos.

## Estados

`--good`, `--warn` y `--bad`, cada uno con su fondo `-bg`. **Siempre van con ícono y texto**
(✓ En meta, ▲ Cerca, ● Por reforzar), nunca solo con el color. Se reservan para estados:
no se usan como color de una serie.

## Forma, tipografía y profundidad

- Tipografía: dos familias empaquetadas con la app (sin CDN, funcionan sin internet):
  - **Bricolage Grotesque** (`--font-display`) para títulos y cifras grandes: la cuenta regresiva,
    el temporizador, los puntajes. Con eje óptico, se aprieta en tamaños grandes.
  - **Atkinson Hyperlegible Next** (`--font-sans`) para el texto, los formularios y las preguntas:
    está diseñada para leerse sin esfuerzo, que es lo que más se hace en la app.
  - Atkinson dibuja el cero tachado; por eso los dígitos, el `%` y los `:` se toman de Bricolage
    (cara `"Certi Cifras"` con `unicode-range`, en `tokens.css`).
  - Escala (`--fs-xs` … `--fs-hero`, base 15 px, razón ~1,25). Las cifras que se alinean en columnas
    usan `.num` (`tabular-nums`). Las etiquetas van en minúscula, nunca en versalitas.
- Radios: `--radius-sm` 8 px (inputs, botones), `--radius` 14 px (tarjetas), `--radius-lg` 20 px (solo el bloque de la meta) y `--radius-pill`
  (badges).
- Movimiento: `--dur-1` (140 ms) para responder a una acción (hover, clic), `--dur-2` (260 ms) para revelar;
  ambos con `--ease`. La única animación sin acción del usuario es el llenado de la pista de preparación al
  entrar al inicio. `prefers-reduced-motion` las apaga todas.
- Racha: los cuadros se llenan de izquierda a derecha y el marcado es hoy.
- Gráfica por día: 7 barras a la vez. Las flechas recorren tramos de 7 días y el rótulo dice cuál se ve y su total.
- Métricas: van en una sola franja (`.card.stat-strip`) dividida con líneas finas, no en tarjetas sueltas.
- Sombras: `--shadow-1` en las tarjetas y `--shadow-2` en los elementos flotantes (tooltips).
  En modo oscuro las tarjetas no llevan sombra.

## Inicio: la línea de aprobación

El bloque de marca del inicio no es una cifra suelta: muestra la preparación sobre una pista de
0 a 100 %, con el puntaje objetivo marcado como una línea vertical. Lo que se lee es cuánto falta
("faltan 6 puntos"). Es el único elemento llamativo de la app; el resto se mantiene sobrio.

En un curso el mismo bloque muestra el avance, sin línea de aprobación, y debajo la lección que sigue con su botón
para marcarla. El panel de la derecha lleva los días a la fecha meta y el ritmo que hace falta.

## Navegación

La barra lateral lleva solo lo que se usa a diario: Inicio, Sesiones y las dos secciones del tipo de proyecto
(Exámenes y Errores, o Contenido y Prácticas). Las secciones y los textos de cada tipo salen de `src/projectKinds.ts`. Lo que se
configura de vez en cuando (Ajustes, con Herramientas como pestaña) y el modo oscuro van al pie.
Antes de sumar una quinta sección, revisa si cabe dentro de una que ya existe.

## Interacción

- **Foco visible** en todo lo que se puede tocar (`--focus-ring`). Las tarjetas de herramientas se
  abren con teclado.
- **Un clic, una acción**: los botones de guardar quedan inactivos mientras se envía (`useAction`),
  así un doble clic no duplica un examen.
- **Aviso breve** (`.toast`) al guardar o borrar, con el mismo verbo del botón.
- **Errores en español** y con qué corregir ("Minutos: el máximo es 1.440."). Si se cae la
  conexión sale un solo aviso con **Reintentar**, y las listas no dicen "no hay datos".
- **Confirmaciones en un modal propio** (`useConfirm`, sobre `<dialog>`), nunca `window.confirm`.
  El título es la pregunta («¿Borrar esta sesión?»), el cuerpo dice qué se pierde y qué se
  conserva, y el botón repite el verbo («Borrar sesión»). En las destructivas el botón es rojo
  (`button.destructive`) y el foco empieza en «Cancelar». Esc o un clic fuera cancelan, y el foco
  vuelve al botón que lo abrió. En móvil sale desde abajo con botones a lo ancho.
- **Al terminar una sesión** se abre un modal con sus datos (`FinishSessionDialog`). Llega con lo que ya se sabía, el foco va
  a lo primero que falta y nada es obligatorio. Esc vuelve al temporizador sin perder lo escrito; un clic fuera no lo cierra.
- **Formularios que no se pierden**: «Cancelar» o «Cerrar» con cambios sin guardar piden descartar
  (`useDiscardGuard`); sin cambios, cierran de una.
- **Repaso con teclado**: <kbd>Espacio</kbd> muestra la respuesta, <kbd>1</kbd> no la sabía,
  <kbd>2</kbd> la sabía.
- Con `prefers-reduced-motion` se apagan las animaciones.

## Componentes base

| Clase | Qué es |
|---|---|
| `.card` / `.card.brand-card` | Tarjeta blanca / tarjeta morada de marca |
| `button.primary` / `button.soft` / `button.ghost` | Acción principal / secundaria / terciaria |
| `.badge` (+ `.good`, `.warn`, `.bad`) | Etiquetas y estados |
| `.chip` | Filtros que se activan y desactivan |
| `.progress` | Barras de avance |
| `.readiness` | Pista de preparación con la línea de aprobación |
| `.switcher` | Selector de proyecto: arriba de la navegación, porque decide qué datos muestra todo lo demás. Se cierra con Esc o al salir |
| `.tabs` | Pestañas dentro de una página (Ajustes: General y Herramientas). Son enlaces, cada una con su dirección |
| `.kind-picker` | Elección del tipo de proyecto, con lo que trae cada uno |
| `.module` / `.lesson` | Módulo plegable del temario / lección con casilla. La que sigue va resaltada (`.next`) y con el texto «Sigue esta» |
| `.practice-row` | Práctica, con su siguiente paso como botón principal |
| `.project-row` | Fila de la lista de proyectos, con la preparación y su línea de aprobación |
| `.toast` | Confirmación breve tras una acción |
| `.modal` / `button.destructive` | Modal de confirmación / acción destructiva con relleno rojo |

## Modo claro y oscuro

Los tokens oscuros se activan con `<html data-theme="dark">`. El botón de la barra lateral
alterna entre los dos modos y guarda la elección en `localStorage`. Si nunca se eligió, se sigue
al sistema operativo. Un script corto en `index.html` aplica el tema antes de pintar, así no
hay destello. La lógica está en `src/theme.ts`.

## Responsive

| Ancho | Qué cambia |
|---|---|
| ≤ 1100 px | Métricas de 4 en 2 columnas; filas de proyecto en 2 columnas; las acciones de cada examen bajan a su propia línea |
| ≤ 900 px | La barra lateral pasa a ser una barra superior fija, con Ajustes y el modo oscuro como íconos; las grillas pasan a 1 columna |
| ≤ 600 px | Las cuatro secciones con el nombre bajo el ícono, sin deslizar; formularios a lo ancho (con pares cortos lado a lado), exámenes y sesiones apilados como tarjetas, herramientas 2 por fila, preguntas en una sola línea |

Las gráficas se dibujan al ancho real de su contenedor (`useWidth`), así el texto conserva
siempre su tamaño. En pantallas táctiles las acciones que en escritorio aparecen al pasar el
mouse están siempre visibles.

## Cómo cambiar la identidad

1. Cambia la rampa `--purple-*` en `tokens.css`.
2. Revisa que `--primary-ink` sobre `--surface` y el blanco sobre `--primary` sigan teniendo un contraste de al menos 4.5:1.
3. Si tocas las series de datos, valídalas otra vez.
