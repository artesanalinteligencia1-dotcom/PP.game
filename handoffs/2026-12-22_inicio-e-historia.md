# Menor · Inicio, historia, vuelo y pinturas (abierto el 2026-12-22)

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

## 2026-12-23 · Se juega con las manos y las pinturas se mueven (rama `prototipo-luna`)
- **Pedido del dueño:** nada de texto innecesario; el vuelo y el informe «se reducen a dos opciones que no emocionan».
- **Lanzamiento:** sin paneles; se mantiene apretado hasta que enciende y soltar lo cancela (`HoldGo.tsx`). Los paneles quedan en «Datos».
- **Vuelo:** la pintura llena la ventana y cada evento es un gesto: encuadrar y disparar, girar, sostener el rumbo, aguantar y soltar,
  buscar la voz (`src/engine/watch.ts`, `src/ui/watch/moments.tsx`). La habilidad entra al motor como `play~83`. Máximo seis por vuelo.
- **Informe:** una página del cuaderno con tus fotos, una frase y un sello. Al pasarla se cobra y aparece la siguiente misión en una
  sola imagen (`PageScreen.tsx`, `NextScreen.tsx`).
- **Salas en línea:** conservan las pantallas viejas con paneles y opciones, porque ahí cada rol decide y todos ven lo mismo.

### Pinturas que se mueven (sin costo; idea aprobada por el dueño)
- **Regla:** se pinta con IA local (`art/flight/paint.py`, Z-Image Turbo, 1 a 2 min cada una) y se mueve con código. Wan solo para personas o
  movimientos difíciles: así no pesa, no se repite como un video y se corrige en segundos.
- **Motor:** `src/ui/watch/alive.ts`, un solo sombreador con ocho movimientos (girar, fluir, flotar, ondular, fuego, luz, latido, sombra), más
  partículas, estrellas y cámara lenta. La receta de cada pintura está en `recipes.ts`; **si se repinta una, hay que mirar su receta otra vez**.
- **Dónde:** cielo del vuelo, visor de fotos y página siguiente. Con movimiento reducido o sin WebGL queda la pintura quieta.
- **Video:** `art/flight/reel.cjs` (cuadro a cuadro, con el mismo sombreador) y `mix.py` (música del juego y sonidos aprobados). Muestra de 35 s en
  `G:\Mi unidad\MI\Paulet\capturas\2026-12-23_pinturas-en-movimiento.mp4`; pinturas originales en `media_raw\pinturas-vuelo-2026-12-23\`.

### Trampas
1. ComfyUI y Chrome a la vez llenan la memoria de la tarjeta: ComfyUI falla con `hostbuf_file_reader_read failed`. Uno a la vez.
2. Windows no distingue `alive.ts` de `Alive.tsx`: el componente se llama `Living.tsx`.
3. `--x` y `--y` están registradas como porcentaje en `talk.css`: en el vuelo se usan `--cx` y `--cy`.
4. El primer cuadro de una animación puede traer un tiempo negativo: limitar `dt` a 0 o más.
5. Tras editar un módulo, importarlo a mano en una prueba de Chrome da **otra copia** (la buena lleva `?t=`): tomar la dirección de `performance`.
6. El generador puso una luna como la nuestra en el cielo de Marte (`next_alone`): se borró a mano. Si se repinta, revisarlo.
7. **Fallo corregido:** sin prestigio suficiente, `nextStop` devolvía a la primera misión; ahora espera en la primera que falta volar.

### Comprobado y sin comprobar
- **Comprobado:** 339 pruebas, tipos, build y, en Chrome: los momentos, buen y mal final, las 15 páginas siguientes, el paso a una misión con
  tripulación y la plataforma de una sala en línea; español e inglés, 1440×810 y 844×390, movimiento reducido; 0 errores; 119 cuadros por
  segundo en esta PC.
- **Sin comprobar:** sonido de oído, teléfono real (fluidez y batería), una sala en línea real con dos personas y una carrera entera a mano.

## 2026-12-23 · Vuelo 4: plataforma primero, luego dentro de la nave
- **Pedido del dueño:** «mantén la zona de despegue de antes hasta que pase el inicio y, si no explota, sigue a los astronautas dentro
  de la nave; mejora lo que se ve; no entiendo qué hacer, perdí las 4». Su partida tenía 3 perdidos en Vuelo 4 y ya no podía volar.
- **Ahora:** elegir compañero → plataforma 3D de siempre con cápsula y torre de escape (mantener para encender) → a los 8,5 s, dentro:
  las caras de los dos en los cascos → rumbo → rayo (linterna y botón rojo) → motor (mantener y soltar) → etapa (dos círculos) → órbita.
  Antes de cada gesto el vuelo se detiene y una tarjeta lo explica en una frase.
- **Nadie se pierde en Vuelo 4** y los perdidos ahí vuelven al abrir la partida (`readRoster` en `save.ts`). En los otros tres vuelos sí.
- **La plataforma solo puede explotar** si alguien ya llegó a la órbita antes (12 %); el seguro devuelve la nave.
- **Dónde:** reglas `src/engine/liftoff.ts` (`docs/model.md` §29); `src/ui/moon/LiftGame.tsx`, `LiftOutside.tsx`, `LiftInside.tsx`,
  `lift.css`; cápsula `src/ui/launch/three/crewTop.ts`; pinturas `art/flight/paint.py` y `cabin.py` (ventanas transparentes).
- **Trampas:** `.lift` lo usan también «El hilo» y «Tres golpes» (por eso aquí es `.lift4`); el centro y radio del círculo están en
  `lift.css` y en `LiftInside.tsx` y deben coincidir; con el ratón, dejarlo quieto en el centro no basta; las tarjetas ignoran la
  primera pulsación durante 0,7 s, porque quien ya apretaba algo las cerraba sin leerlas.
- **Comprobado:** 343 pruebas, tipos, build; jugado entero en Chrome con teclado, ratón y dedo (1440×810, 977×949, 844×390), español e
  inglés, movimiento reducido, los cuatro finales y una partida con tres perdidos; 0 errores.
- **Sin comprobar:** sonido de oído, teléfono real y la opinión del dueño. **Idea siguiente:** enseñar igual los gestos de «El hilo»,
  «Tres golpes» y «La sombra», que aún muestran la lista de teclas.
