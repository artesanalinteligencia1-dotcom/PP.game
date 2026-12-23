# HANDOFF — Paulet: Andes to Orbit

Punto de entrada para cualquier sesión de Claude (o persona) que retome el proyecto. El dueño trabaja desde varias
cuentas que **no comparten historial**: lo único que pasa de una sesión a otra son los archivos de este repo.
**Al terminar cada tarea: mover la tarea a "Hecho", actualizar "Pendiente" y el siguiente paso, y hacer commit.**

Última actualización: 2026-12-23. El juego del concurso NASA Space Apps 2026 (se esperan resultados; resumen en
`docs/hackathon-2026/HANDOFF.md`) ya está dentro de este repo, en la rama `promesa-130`: es la base de la versión
siguiente, **«Paulet: A 130-Year Promise»**.

**Handoffs menores** (bitácora por fecha; solo uno abierto):
| Archivo | Fechas | Trata de | Estado |
|---|---|---|---|
| `handoffs/2026-12-22_inicio-e-historia.md` | 2026-12-22 → | Película de inicio, personaje, recorrido, cuerdas; vuelo con las manos, página del cuaderno, pinturas que se mueven, Vuelo 4 por dentro | abierto |
| `handoffs/2026-12-22_promesa-130.md` | 2026-12-22 | Traspaso del concurso, misiones con tripulación y su unión a la carrera | cerrado |

## Siguiente paso exacto
1. `promesa-130` ya está en el PR #3 hacia `cloud/fase-1`: falta que el dueño decida unirlo.
2. **Misiones con tripulación, en primera persona** (decisión del dueño, 2026-12-22): «Vuelo 4» (despegue), «El hilo»
   (caminata espacial), «Tres golpes» (acople a una estación muerta) y «La sombra» (Luna) se juegan en la rama
   `prototipo-luna`, sin PR. Ya están **unidas a la carrera**: la nave se paga al salir y quien se pierde no vuelve a volar
   (menos en «Vuelo 4», donde nadie se pierde: desde el 2026-12-23 se ve desde la plataforma y luego por dentro, un gesto a la vez).
   **Falta que el dueño juegue una carrera** para afinar precios y pagos, y decida si alguien puede morir en pantalla (hoy no).
   El inicio ya es una película que se puede saltar, elegir personaje y ver el recorrido: **falta que el dueño confirme la historia**.
   Desde el 2026-12-23 el vuelo se juega con las manos y las pinturas se mueven por código: **falta su opinión y probarlo en un teléfono real**.
   Ideas para la siguiente: Apolo 13 / Observatorio Lagrange, Varado en Marte, Respirar en Marte.
3. Después, **un video animado por rol, presentado por Kuntur** (PLAYBOOK §6c; detalle en `CLOUD_NEXT.md`, punto 5):
   HyperFrames en local, sin costo; voz solo con el costo aprobado. Antes, revisar qué cubren ya las 16 películas.

## Dónde está cada cosa
| Qué | Dónde |
|---|---|
| Repo | `artesanalinteligencia1-dotcom/PP.game`, rama de trabajo `promesa-130` (sale de `cloud/fase-1`), clon local `C:\Paulet\PP.game` |
| Producción | https://paulet-andes-to-orbit.vercel.app/ (rama `main`; se actualiza con un PR desde `cloud/fase-1`) |
| Cómo se construyó y reglas aprendidas | `docs/PLAYBOOK.md` (leer primero) |
| Cola de trabajo y detalle del siguiente paso | `CLOUD_NEXT.md` |
| Qué se hizo, numerado y con detalle | `PROGRESS.md` |
| Decisiones (qué, alternativa, por qué) | `DECISIONS.md` |
| Cada fórmula y cada número del juego | `docs/model.md` |
| Especificación original y sus addenda (en español) | `docs/HANDOFF.md` |
| Tareas que necesitan al dueño o su PC | `LOCAL_TODO.md` |
| Medios (intro, tráiler, música) | `C:\Paulet\{intro-a,trailer-final,trailer-test,soundtrack,media_raw,tools}` |
| Servidor de desarrollo | configuración `paulet-dev` en `C:\Paulet\.claude\launch.json` (puerto 5173) |
| Pruebas | `npm test` dentro de `PP.game` (262 en verde en `promesa-130` y 339 en `prototipo-luna`, al 2026-12-23) |

## Reglas vigentes
- Explicaciones al dueño en español; código, documentos técnicos y textos del juego en inglés. El juego se elige en
  inglés o español: todo texto nuevo va en `src/i18n/strings/en.json` y `es.json`, nunca escrito en el código.
- El motor (`src/engine`) es puro y determinista: todo azar pasa por `rng.ts` con semilla.
- Nada de gasto en generación (ElevenLabs, etc.) sin decir antes el costo y recibir aprobación. Video con IA: lo
  genera el dueño en Gemini a partir de nuestros prompts. Música: ACE-Step local.
- Los hechos sobre Paulet se presentan como "afirmados", no como probados. Sin logos de agencias ni de empresas; los
  cohetes y misiones reales se pueden nombrar como dato histórico.
- **Poco texto** (dueño, 2026-12-22): una frase por panel, sin paréntesis ni fuentes al jugar (van en Aprender); lo que falta lo dicen los personajes.
- Interfaz: nada de cuadros estándar; marcos de tinta y trazos de pincel. **Cuerdas solo con dos sentidos:** hilo rojo = la persona atada a ti; cuerda que arde = lo que te queda. **Regla del miedo:** todo susto sale de un hecho real
  que se cuenta al final; solo sugerencia, sin sangre; respeta el movimiento reducido.
- **Nada de elegir entre dos botones** (dueño, 2026-12-23): un evento es un gesto que se puede hacer bien o mal. El premio es la imagen siguiente, no un informe.
- **Imágenes vivas:** pintar con IA local y mover con código (`src/ui/watch/recipes.ts`); Wan solo para personas o movimientos difíciles.
- Misiones con tripulación: en la carrera todo tiene consecuencia (sin segundo intento); en el menú principal se practica sin perder nada.
- Antes de cada tarea grande: estimar el consumo y proponerla en entregas.
- `git push` solo desde la terminal del dueño, tras `git rebase origin/cloud/fase-1`. Nunca `--force`.
- Verificar en un navegador real (sin errores de consola, flujo completo) antes de dar algo por hecho.

## Hecho
| Fecha | Tarea |
|---|---|
| 2026-11-02 | Juego base, fases 0 a 4: motor, diseño, lanzamiento, vuelo con decisiones, informe; carrera del Acto 1; Acto 2 (Luna y L2 con tres cuerpos) |
| 2026-11-02 | Banda sonora, intro (31 s) y tráiler (54 s) |
| 2026-11-03 | Juego sin conexión: PWA instalable e instalador de Windows (Tauri); interfaz tipo HUD de agencia espacial |
| 2026-11-05 | Lanzamiento en 3D (Three.js) para todos los lanzadores y el prólogo Paulet-1. Fin del juego base |
| 2026-11-06 | Enlace público en Vercel |
| 2026-11-08 | Idiomas inglés y español en todo el juego |
| 2026-11-13 | Taller del Ingeniero de cohetes (4 entregas): piezas, masa / empuje / Δv en vivo, vista 3D, tu cohete en las misiones y la carrera |
| 2026-11-13 | Laboratorio del Astrobiólogo, con vista 3D del mundo |
| 2026-11-13 | Multijugador asíncrono: retos por enlace (mismo escenario y semilla) |
| 2026-11-13 | Marte, entrega a: motor (`src/engine/mars.ts`): ventanas cada 25,6 meses, viaje, retardo de radio, conjunción, aerofrenado |
| 2026-11-13 | Marte, entrega b: contrato "Red Horizon" (orbitador), primer contrato jugable del Acto 3 |
| 2026-11-14 | Marte, entrega c: entrada, descenso y aterrizaje (`src/engine/edl.ts`) y la misión "Stranded" (suministros a la superficie) |
| 2026-11-14 | Marte, entrega d: planta de oxígeno (`src/engine/isru.ts`) y la misión "Breathing Mars". El Acto 3 queda jugable completo |
| 2026-11-14 | Robot guía, entrega 1: tres aspectos para elegir (Kuntur, Inti, Chaska), con cinco caras y frases de ejemplo en inglés y español |
| 2026-11-14 | Robot guía, entrega 2: el dueño eligió **Kuntur**. Da pistas en el diseño, explica el resultado de cada misión y guía la primera misión con un tutorial; se apaga o se repite en Ajustes |
| 2026-12-22 | Traspaso del juego del concurso: salas en línea, votación por roles, control de vuelo, películas, modo móvil, valores de Goicochea y datos de NASA |
| 2026-12-22 | Prototipo con tripulación (rama `prototipo-luna`): «Vuelo 4», «La sombra», «El hilo» y «Tres golpes», interfaz de quipu y terror, modelos hechos en Blender por código (`art/blender/`) |
| 2026-12-22 | Inicio nuevo: película de 47 s, elegir personaje sin escribir nombre, recorrido ilustrado, taller donde habla el equipo, mucho menos texto (rama `prototipo-luna`) |
| 2026-12-23 | Lanzamiento, vuelo e informe nuevos: gestos en vez de opciones, página del cuaderno, 23 pinturas movidas por código (rama `prototipo-luna`) |
| 2026-12-22 | Las cuatro misiones, unidas a la carrera: nave pagada al salir, pérdida permanente, prestigio por las personas (`src/engine/crewed.ts`) |

## Pendiente (en orden)
1. **Un video animado por rol** (Director de misión, Ingeniero de la nave, Astrofísico, Astrobiólogo e Ingeniero de
   cohetes), presentado por Kuntur (HyperFrames, local).
2. **Kuntur en más pantallas**: plataforma de lanzamiento, decisiones en vuelo, carrera, taller de cohetes y
   laboratorio de astrobiología (ideas en `CLOUD_NEXT.md`).
3. **Más calidad de animación y diseño** (PLAYBOOK §6c).
4. **Multijugador**: las salas en línea ya están en el código; falta un proyecto de Firebase propio para este juego
   (el del concurso no se usa) y el marcador compartido.
5. **Acto 4**: terraformación como gran desafío (especulativo, etiquetado como tal). Hoy es una tarjeta de avance en
   la carrera (`mars_terraform`).
6. Ideas sueltas anotadas en `CLOUD_NEXT.md` (punto 5): lección sobre ventanas de lanzamiento, Marte en 3D en la
   vista de vuelo, sitio de aterrizaje elegible, comprobar que el aeroescudo cabe en la cofia, una fuente de energía
   nocturna para plantas de oxígeno grandes.
7. Del dueño (`LOCAL_TODO.md`): escuchar el audio nuevo, probar el instalador de Windows y la PWA sin conexión,
   publicar a producción con un PR de `cloud/fase-1` a `main` cuando quiera.
