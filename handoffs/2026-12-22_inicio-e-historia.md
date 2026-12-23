# Menor · Inicio, historia y menos texto (abierto el 2026-12-22)

## 2026-12-22 · El juego empieza con una historia (rama `prototipo-luna`)
- **Pedido del dueño:** demasiado texto; sobran las fuentes y lo que va entre paréntesis; un video al inicio que se pueda saltar
  (historia, qué hay que hacer, recorrido); elegir personaje sin escribir un nombre; organizar el viaje es secundario;
  «Tu equipo dice» debe ser visual; había botones encimados y las cuerdas no se entendían.
- **Historia que se cuenta (propuesta, falta que el dueño la confirme):** cuatro amigos prometen terminar el cuaderno que Paulet
  dejó. Cada página es una misión; ellos mismos suben, y alguno puede no volver. Y allá arriba alguien golpea.
- **Inicio nuevo:** película de 47 s → «¿Quién eres?» (cuatro rostros) → el recorrido Arequipa, Órbita, Luna, Marte → Primera Luz.
  La primera vez arranca sola; después, «Nueva carrera» va directo a los rostros y la película queda en Extras.
- **Carrera:** es ese mismo recorrido, con las 15 misiones como paradas. Dinero, inversionistas y tecnología pasaron al «Instituto».
- **Taller:** la pestaña Misión es una imagen de los cuatro: la luz va a quien tiene algo pendiente y lo dice; «Muéstrame» lleva al
  lugar. Con todo listo, la escena pasa al techo con cielo despejado. En las otras pestañas habla quien cuida esa parte.
- **Cuerdas (regla):** solo significan dos cosas. **Hilo rojo = la persona atada a ti. Cuerda que arde = lo que te queda.** Marcos,
  botones y líneas ahora son tinta y pincel (`art/ui/ink.py`); el juego lo dice al elegir pareja.
- **Textos:** sin paréntesis en lo que se ve al jugar; siguen en tarjetas de datos reales (años), Aprender y ayudas emergentes. Una frase
  por panel. Las fuentes solo están en Aprender y Extras. Se quitaron unos 120 textos sin uso.
- **Archivos:** `Opening.tsx`, `Journey.tsx`, `CampaignScreen.tsx`, `FirstLightScreen.tsx`, `CrewRow.tsx` en `src/ui/hub/`;
  `src/ui/team/TeamTalk.tsx`; `src/ui/guide/pointAt.ts`; pruebas `tests/journey.test.ts`. `Profile.who` guarda el personaje; las
  partidas viejas, con nombre escrito, siguen abriendo.

### Cómo se hizo la película (sin costo; todo en esta PC salvo la voz)
- **Voz:** Google AI Studio, modelo Gemini 3.8 Flash TTS, voz Riko, instrucción de estilo en inglés, una toma por idioma.
  `art/opening/voice.py` la corta por frases y escribe los subtítulos; Whisper confirma que se entiende, también ya mezclada.
- **Video:** ComfyUI + Wan 2.2 sobre las ilustraciones del juego (`animate.py`, unos 5 min por toma); el plano del hilo es
  `thread.html` fotografiado cuadro a cuadro con `film.cjs`; dos tomas ya existían (`open-roof`, `open-salsa`).
- **Música:** ACE-Step local (`music.py`, 1 a 2 min, dos versiones; se usó la A).
- **Montaje:** `cut.py` (RIFE para suavizar, tabla SHOTS y tabla HITS con sonidos aprobados: proyector, golpe suave, latido…).
  Resultado en `public/videos/opening.{es,en}.mp4`, 7,9 MB cada uno, unos −19 LUFS, pico −1 dB.
- **Originales:** `G:\Mi unidad\MI\Paulet\media_raw\pelicula-inicio-2026-12-22\` (voces, música, imagen sin sonido, dos tomas).

### Trampas
1. ComfyUI se cayó una vez a mitad de una toma: relanzarlo y pedir solo esa toma.
2. La viñeta de ffmpeg por defecto oscurece demasiado: PI/8. El plano del hilo necesita gamma 1,28.
3. Un SVG de fondo que se estira necesita `preserveAspectRatio="none"` o sale corto (pasó con la línea de los deslizadores).
4. Los subtítulos no deben pisarse: hay una prueba que lo revisa, y también la velocidad de lectura.
5. El video no se guarda para jugar sin conexión (pesa); si no carga, el juego pasa solo a elegir personaje.
6. Los rostros de la escena del taller se ubican en porcentajes (`IN_RAIN`, `ON_ROOF`): si cambia la imagen, cambian ahí.

### Comprobado y sin comprobar
- **Comprobado:** 321 pruebas, tipos, build y, en Chrome: primera vez completa, saltar con teclado, ratón y táctil simulado, movimiento
  reducido, español e inglés, 1440×810 y 844×390, partida vieja, Primera Luz de principio a fin, taller y misiones; 0 errores.
- **Sin comprobar:** sonido de oído (solo medido y transcrito), teléfono real y una carrera entera jugada a mano.
- **Queda:** los rótulos de la plataforma de lanzamiento siguen en inglés aunque el juego esté en español.
