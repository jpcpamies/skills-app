// Skills web app · the drawings on the cards of a diagram.
// A small library of flat illustrations in one style: navy shapes with a lighter facet on
// the right, orange accents, no outlines. Claude picks one by name for each phase
// (AS.drawings.list goes into its instructions); the app draws it.
(function () {
  const AS = window.AS;

  // The blues and the shadow follow the light or dark look of the system (app.css); the rest stays.
  const N = 'var(--dw-n)', L = 'var(--dw-l)', M = 'var(--dw-m)', D = 'var(--dw-d)', B = 'var(--dw-b)';
  const O = '#e17c3b', E = '#c05f26';
  const C = '#f6f0e3', W = '#fff8ee', S = '#e7dcc6';

  let uid = 0;
  const p = (d, fill, extra) => `<path d="${d}" fill="${fill}"${extra ? ' ' + extra : ''}/>`;
  const r = (x, y, w, h, rx, fill, extra) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}"${extra ? ' ' + extra : ''}/>`;
  const c = (cx, cy, rad, fill) => `<circle cx="${cx}" cy="${cy}" r="${rad}" fill="${fill}"/>`;
  const e = (cx, cy, rx, ry, fill, extra) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}"${extra ? ' ' + extra : ''}/>`;
  /** A line: round ends, no fill. */
  const k = (d, stroke, width, extra) => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"${extra ? ' ' + extra : ''}/>`;
  const ring = (cx, cy, rad, stroke, width) => `<circle cx="${cx}" cy="${cy}" r="${rad}" fill="none" stroke="${stroke}" stroke-width="${width}"/>`;
  /** The shadow on the table. */
  const g = (cx, rx, cy) => e(cx, cy || 110, rx, 4, 'var(--dw-shadow)');
  /** A shape with its facet: the part to the right of `x` in a second colour. */
  const two = (d, fill, x, light) => {
    const id = 'dw' + ++uid;
    return p(d, fill) + `<clipPath id="${id}"><path d="${d}"/></clipPath><rect x="${x}" y="0" width="${120 - x}" height="120" fill="${light}" clip-path="url(#${id})"/>`;
  };
  /** The outline of a rounded box, for `two`. */
  const box = (x, y, w, h, q) => `M${x + q} ${y} h${w - 2 * q} a${q} ${q} 0 0 1 ${q} ${q} v${h - 2 * q} a${q} ${q} 0 0 1 -${q} ${q} h-${w - 2 * q} a${q} ${q} 0 0 1 -${q} -${q} v-${h - 2 * q} a${q} ${q} 0 0 1 ${q} -${q}z`;
  const disc = (cx, cy, rad, fill, light) => c(cx, cy, rad, fill) + p(`M${cx} ${cy - rad} a${rad} ${rad} 0 0 1 0 ${rad * 2}z`, light);

  const ART = {
    microfono: ['voz, audio, grabar, escuchar', () =>
      g(60, 32) + two('M43 29 a17 17 0 0 1 34 0 v25 a17 17 0 0 1 -34 0z', N, 60, L) + r(43, 33, 34, 5, 0, C) + r(43, 43, 34, 5, 0, C) +
      p('M43 54 a17 17 0 0 0 34 0z', O) + p('M60 54 h17 a17 17 0 0 1 -17 17z', E) +
      k('M31 52 v5 a29 29 0 0 0 58 0 v-5', D, 7) + r(56.5, 86, 7, 14, 0, D) + r(40, 98, 40, 8, 4, O)],
    documento: ['texto, nota, documento, leer un archivo', () =>
      g(58, 34) + two('M34 10 H68 L88 30 V92 a8 8 0 0 1 -8 8 H34 a8 8 0 0 1 -8 -8 V18 a8 8 0 0 1 8 -8z', N, 57, M) + p('M68 10 L88 30 H74 a6 6 0 0 1 -6 -6z', B) +
      p('M36 10 h12 v24 l-6 -5 l-6 5z', O) + r(37, 46, 40, 5.5, 2.75, C) + r(37, 58, 40, 5.5, 2.75, C) + r(37, 70, 40, 5.5, 2.75, C) + r(37, 82, 24, 5.5, 2.75, C)],
    lapiz: ['escribir, redactar, corregir, editar un texto', () =>
      g(52, 30) + k('M20 100 h30', N, 5) + `<g transform="rotate(38 62 56)">` + r(50, 22, 24, 56, 0, O) + r(62, 22, 12, 56, 0, E) + r(50, 12, 24, 12, 0, L) + p('M50 12 v-2 a8 8 0 0 1 8 -8 h8 a8 8 0 0 1 8 8 v2z', N) +
      p('M50 78 h24 l-12 24z', '#f1d8b0') + p('M56.5 91 h11 l-5.500 11z', D) + '</g>'],
    brillo: ['limpiar, pulir, mejorar, dejar bonito', () =>
      g(56, 30) + p('M54 18 C58 44 68 54 94 58 C68 62 58 72 54 98 C50 72 40 62 14 58 C40 54 50 44 54 18z', N) + p('M54 18 C58 44 68 54 94 58 C68 62 58 72 54 98z', L) +
      p('M94 12 C95.5 22 99 25.500 109 27 C99 28.500 95.5 32 94 42 C92.5 32 89 28.500 79 27 C89 25.500 92.5 22 94 12z', O) + p('M94 12 C95.5 22 99 25.500 109 27 C99 28.500 95.5 32 94 42z', E) +
      p('M92 78 C93 85 95 87 102 88 C95 89 93 91 92 98 C91 91 89 89 82 88 C89 87 91 85 92 78z', O) + c(24, 26, 4, O)],
    carpeta: ['guardar, archivar, ordenar en carpetas', () =>
      g(60, 40) + p('M16 34 a8 8 0 0 1 8 -8 h22 l10 10 h40 a8 8 0 0 1 8 8 v46 a8 8 0 0 1 -8 8 H24 a8 8 0 0 1 -8 -8z', D) +
      `<g transform="rotate(-5 58 49)">` + r(32, 24, 52, 50, 6, O) + r(40, 36, 34, 4.5, 2.25, W) + r(40, 46, 24, 4.5, 2.25, W) + '</g>' +
      two('M10 54 h100 l-7 40 a8 8 0 0 1 -8 6.500 H25 a8 8 0 0 1 -8 -6.500z', N, 60, L) + r(48, 70, 24, 7, 3.500, C)],
    bandeja: ['recibir, recoger lo que entra, buzón de entrada', () =>
      g(60, 42) + p('M30 26 h60 l18 38 H12z', L) + r(36, 14, 48, 44, 6, W) + r(44, 24, 32, 5, 2.500, O) + r(44, 35, 22, 5, 2.500, S) +
      two('M12 62 h26 a22 14 0 0 0 44 0 h26 v28 a10 10 0 0 1 -10 10 H22 a10 10 0 0 1 -10 -10z', N, 60, M)],
    lista: ['tareas, pasos pendientes, comprobaciones', () =>
      g(60, 36) + two('M36 18 h48 a10 10 0 0 1 10 10 v66 a10 10 0 0 1 -10 10 H36 a10 10 0 0 1 -10 -10 V28 a10 10 0 0 1 10 -10z', N, 60, M) + two('M51 10 h18 a7 7 0 0 1 7 7 v3 a7 7 0 0 1 -7 7 h-18 a7 7 0 0 1 -7 -7 v-3 a7 7 0 0 1 7 -7z', O, 60, E) +
      k('M38 47 l5 5 l9 -11', O, 5) + r(60, 45, 24, 5.5, 2.75, C) + k('M38 66 l5 5 l9 -11', O, 5) + r(60, 64, 24, 5.5, 2.75, C) + ring(45, 86, 5.500, B, 3.500) + r(60, 83, 16, 5.5, 2.75, B)],
    check: ['terminado, aprobado, validado, listo', () => g(60, 30) + disc(60, 58, 42, O, E) + k('M40 60 l14 14 l27 -31', W, 10)],
    lupa: ['buscar, revisar, analizar, encontrar', () =>
      g(58, 34) + k('M74 72 L98 96', O, 13) + k('M90 88 L98 96', E, 13) + disc(52, 50, 32, N, L) + c(52, 50, 20, C) + k('M40 46 a13 13 0 0 1 10 -9', S, 5)],
    engranaje: ['procesar, configurar, automatizar, poner en marcha', () =>
      g(60, 30) + [0, 45, 90, 135, 180, 225, 270, 315].map((a) => r(51.500, 12, 17, 22, 5, a > 0 && a < 180 ? L : N, `transform="rotate(${a} 60 58)"`)).join('') + disc(60, 58, 31, N, L) + c(60, 58, 14, O) + c(60, 58, 6, C)],
    calendario: ['fecha, agenda, programar un día', () =>
      g(60, 38) + r(22, 24, 76, 78, 10, N) + p('M60 24 h28 a10 10 0 0 1 10 10 v58 a10 10 0 0 1 -10 10 h-28z', M) + p('M22 34 a10 10 0 0 1 10 -10 h56 a10 10 0 0 1 10 10 v14 h-76z', O) + p('M60 24 h28 a10 10 0 0 1 10 10 v14 h-38z', E) +
      r(37, 14, 8, 20, 4, D) + r(75, 14, 8, 20, 4, D) + [0, 1, 2].map((i) => r(33 + i * 21, 58, 12, 12, 3.500, C) + r(33 + i * 21, 78, 12, 12, 3.500, i === 1 ? O : C)).join('')],
    reloj: ['tarea programada, horario, esperar, cada cierto tiempo', () =>
      g(60, 32) + disc(60, 58, 42, N, L) + c(60, 58, 30, C) + k('M60 58 V40', D, 6) + k('M60 58 L75 66', O, 6) + c(60, 58, 5, D)],
    sobre: ['correo, enviar un mensaje, email', () =>
      g(60, 40) + r(16, 30, 88, 64, 10, N) + p('M60 30 h34 a10 10 0 0 1 10 10 v44 a10 10 0 0 1 -10 10 h-34z', M) + k('M24 42 L60 68 L96 42', C, 5.500) + c(94, 32, 13, O) + p('M94 19 a13 13 0 0 1 0 26z', E)],
    bocadillo: ['conversación, preguntar, responder, chat', () =>
      g(52, 30) + two('M24 20 h72 a12 12 0 0 1 12 12 v36 a12 12 0 0 1 -12 12 H56 L36 98 V80 H24 a12 12 0 0 1 -12 -12 V32 a12 12 0 0 1 12 -12z', N, 60, L) + c(38, 50, 6, C) + c(60, 50, 6, O) + c(82, 50, 6, C)],
    campana: ['avisar, notificar, recordar', () =>
      g(60, 34) + p('M46 92 a14 14 0 0 0 28 0z', O) + two('M60 14 a8 8 0 0 1 8 8 a27 27 0 0 1 19 26 v22 l11 16 H22 l11 -16 V48 a27 27 0 0 1 19 -26 a8 8 0 0 1 8 -8z', N, 60, L) + c(90, 24, 11, O)],
    persona: ['una persona, el usuario, un cliente, tú', () =>
      g(60, 36, 106) + disc(60, 36, 19, O, E) + two('M24 102 a36 36 0 0 1 72 0z', N, 60, L)],
    grupo: ['equipo, reunión, varias personas', () =>
      g(60, 46, 108) + c(32, 44, 13, D) + p('M10 98 a22 22 0 0 1 44 0z', D) + c(88, 44, 13, M) + p('M66 98 a22 22 0 0 1 44 0z', M) +
      c(60, 42, 21, C) + p('M26 104 a34 34 0 0 1 68 0z', C) + disc(60, 42, 17, O, E) + two('M30 104 a30 30 0 0 1 60 0z', N, 60, L)],
    bombilla: ['idea, pensar, decidir, proponer', () =>
      g(60, 22) + two('M42 68 a30 30 0 1 1 36 0 v10 h-36z', O, 60, E) + k('M51 52 l9 9 l9 -9', W, 4.500) + r(44, 80, 32, 8, 3, N) + r(47, 90, 26, 7, 3, N) + r(53, 99, 14, 5, 2.500, D)],
    grafico: ['datos, cifras, informe, medir resultados', () =>
      r(22, 62, 20, 40, 5, N) + r(50, 42, 20, 60, 5, L) + two(box(78, 20, 20, 82, 5), O, 88, E) + r(12, 100, 96, 7, 3.500, D)],
    tabla: ['hoja de cálculo, tabla, registro, lista de datos', () =>
      g(60, 40) + r(16, 22, 88, 80, 10, N) + p('M60 22 h34 a10 10 0 0 1 10 10 v60 a10 10 0 0 1 -10 10 h-34z', M) + p('M16 32 a10 10 0 0 1 10 -10 h68 a10 10 0 0 1 10 10 v12 h-88z', O) + p('M60 22 h34 a10 10 0 0 1 10 10 v12 h-44z', E) +
      [54, 69, 84].map((y) => r(26, y, 26, 7, 3.500, C) + r(60, y, 34, 7, 3.500, B)).join('')],
    datos: ['base de datos, base de conocimiento, memoria', () =>
      g(60, 36) + two('M24 30 v56 a36 13 0 0 0 72 0 V30z', N, 60, L) + e(60, 30, 36, 13, B) + k('M24 50 a36 13 0 0 0 72 0', C, 4) + k('M24 68 a36 13 0 0 0 72 0', C, 4) + c(40, 82, 4.500, O)],
    libro: ['manual, guía, aprender, normas', () =>
      g(60, 44) + p('M12 26 C28 20 46 22 60 32 V100 C46 90 28 88 12 94z', N) + p('M108 26 C92 20 74 22 60 32 V100 C74 90 92 88 108 94z', L) +
      k('M22 42 C32 39 42 41 50 46', C, 4) + k('M22 56 C32 53 42 55 50 60', C, 4) + k('M22 70 C32 67 42 69 50 74', C, 4) + k('M70 60 C78 55 88 53 98 56', C, 4) + k('M70 74 C78 69 88 67 98 70', C, 4) + p('M76 21 h13 v28 l-6.500 -6 l-6.500 6z', O)],
    video: ['vídeo, grabación de pantalla, película', () =>
      g(60, 40) + r(14, 24, 92, 70, 12, N) + p('M60 24 h34 a12 12 0 0 1 12 12 v46 a12 12 0 0 1 -12 12 h-34z', M) + c(60, 59, 22, O) + p('M60 37 a22 22 0 0 1 0 44z', E) + p('M53 47 L73 59 L53 71z', W)],
    imagen: ['imagen, foto, diseño, ilustración', () =>
      g(60, 40) + r(16, 22, 88, 78, 10, N) + r(24, 30, 72, 62, 5, C) + c(44, 48, 8, O) + p('M24 92 L46 64 L62 82 L50 92z', N) + p('M46 92 L74 60 L96 86 V92z', L)],
    nota: ['música, sonido, melodía', () =>
      g(56, 34) + p('M44 26 L88 16 V34 L44 44z', N) + k('M48 84 V30', N, 8) + k('M84 74 V22', N, 8) + e(36, 86, 15, 11, O, 'transform="rotate(-20 36 86)"') + e(72, 76, 15, 11, E, 'transform="rotate(-20 72 76)"')],
    nube: ['subir a internet, sincronizar, la nube', () =>
      g(60, 38) + two('M34 90 a21 21 0 0 1 -3 -41.500 a27 27 0 0 1 51 -5 a23.500 23.500 0 0 1 4 46.500z', N, 60, L) + k('M60 78 V54', O, 8) + p('M45 60 L60 42 L75 60z', O)],
    descarga: ['descargar, traer, importar', () =>
      g(60, 42) + k('M60 12 V52', O, 11) + p('M38 46 L60 74 L82 46z', O) + p('M60 46 h22 L60 74z', E) + two('M12 68 h24 l7 12 h34 l7 -12 h24 v24 a10 10 0 0 1 -10 10 H22 a10 10 0 0 1 -10 -10z', N, 60, L)],
    cohete: ['publicar, lanzar, entregar el resultado', () =>
      g(60, 26) + p('M43 60 L22 90 L45 82z', O) + p('M77 60 L98 90 L75 82z', E) + two('M60 6 C80 26 84 52 78 82 H42 C36 52 40 26 60 6z', N, 60, L) + c(60, 42, 9, C) + c(60, 42, 5, O) + p('M50 84 h20 l-10 22z', O) + p('M60 84 h10 l-10 22z', E)],
    escudo: ['seguridad, proteger, comprobar que es correcto', () =>
      g(60, 28) + two('M60 10 L96 24 V54 C96 78 80 94 60 104 C40 94 24 78 24 54 V24z', N, 60, L) + k('M43 56 l12 12 l22 -25', O, 9)],
    candado: ['permisos, acceso, contraseña, privado', () =>
      g(60, 36) + k('M42 52 V38 a18 18 0 0 1 36 0 V52', D, 10) + two('M38 48 h44 a10 10 0 0 1 10 10 v34 a10 10 0 0 1 -10 10 H38 a10 10 0 0 1 -10 -10 V58 a10 10 0 0 1 10 -10z', N, 60, L) + c(60, 70, 8, O) + r(56.500, 72, 7, 16, 3.500, O)],
    codigo: ['código, programar, terminal, script', () =>
      g(60, 40) + r(12, 22, 96, 78, 10, N) + p('M60 22 h38 a10 10 0 0 1 10 10 v58 a10 10 0 0 1 -10 10 h-38z', M) + c(26, 35, 4, O) + c(38, 35, 4, C) + c(50, 35, 4, C) +
      k('M44 56 L30 68 L44 80', C, 6) + k('M76 56 L90 68 L76 80', C, 6) + k('M66 52 L54 84', O, 6)],
    ordenador: ['pantalla, aplicación, programa, interfaz', () =>
      g(60, 36) + p('M50 80 h20 l4 16 h-28z', D) + r(34, 94, 52, 8, 4, N) + r(12, 16, 96, 66, 10, N) + r(20, 24, 80, 50, 5, C) + r(28, 32, 30, 7, 3.500, O) + r(28, 46, 56, 5.5, 2.75, B) + r(28, 58, 40, 5.5, 2.75, B)],
    robot: ['inteligencia artificial, asistente, Claude', () =>
      g(60, 36) + k('M60 34 V20', D, 6) + c(60, 16, 8, O) + r(12, 52, 12, 22, 5, D) + r(96, 52, 12, 22, 5, D) + two('M36 32 h48 a14 14 0 0 1 14 14 v32 a14 14 0 0 1 -14 14 H36 a14 14 0 0 1 -14 -14 V46 a14 14 0 0 1 14 -14z', N, 60, M) +
      c(45, 58, 9, C) + c(75, 58, 9, C) + c(45, 58, 4, O) + c(75, 58, 4, O) + r(47, 76, 26, 6, 3, C)],
    enlace: ['conectar, enlazar, unir dos cosas', () =>
      g(60, 38) + `<g transform="rotate(-40 60 58)"><rect x="10" y="42" width="60" height="32" rx="16" fill="none" stroke="${N}" stroke-width="11"/><rect x="50" y="42" width="60" height="32" rx="16" fill="none" stroke="${O}" stroke-width="11"/>` + k('M52 42 h18', N, 11, 'stroke-linecap="butt"') + '</g>'],
    embudo: ['filtrar, clasificar, quedarse con lo importante', () =>
      c(34, 14, 6.500, O) + c(60, 10, 6.500, L) + c(86, 16, 6.500, O) + two('M18 40 h84 l-30 36 v22 l-24 10 V76z', N, 60, L) + r(10, 28, 100, 13, 6.500, D)],
    tijeras: ['cortar, recortar, quitar lo que sobra', () =>
      g(60, 38) + k('M43 76 L80 14', N, 10) + k('M77 76 L40 14', L, 10) + ring(34, 90, 13, O, 9) + ring(86, 90, 13, E, 9) + c(60, 47, 5, C)],
    piezas: ['juntar, montar, combinar varias partes', () =>
      g(60, 44) + r(16, 16, 40, 40, 9, N) + r(16, 62, 40, 40, 9, L) + r(62, 62, 40, 40, 9, N) + '<g transform="rotate(10 86 30)">' + two(box(66, 10, 40, 40, 9), O, 86, E) + '</g>'],
    bifurcacion: ['elegir un camino, decidir entre opciones, repartir', () =>
      k('M20 60 H46 C64 60 62 90 84 90', L, 9) + k('M20 60 H46 C64 60 62 30 84 30', N, 9) + c(20, 60, 11, D) + disc(92, 30, 13, O, E) + c(92, 90, 13, L)],
    ciclo: ['repetir, actualizar, volver a empezar', () =>
      k('M26 52 a35 35 0 0 1 60 -15', N, 10) + p('M98 22 L98 50 L72 42z', N) + k('M94 68 a35 35 0 0 1 -60 15', O, 10) + p('M22 98 L22 70 L48 78z', O)],
    ruta: ['plan, ruta, pasos hasta un destino', () =>
      g(84, 14, 66) + k('M30 92 C62 92 44 64 70 62', N, 6, 'stroke-dasharray="1 13"') + disc(26, 92, 10, N, L) + two('M84 12 a18 18 0 0 1 18 18 c0 14 -18 32 -18 32 c0 0 -18 -18 -18 -32 a18 18 0 0 1 18 -18z', O, 84, E) + c(84, 30, 7, W)],
    diana: ['objetivo, meta, acertar', () =>
      g(60, 34) + disc(60, 58, 42, N, L) + c(60, 58, 30, C) + disc(60, 58, 18, O, E) + c(60, 58, 6, W) + k('M60 58 L94 24', D, 5) + p('M86 18 L104 14 L100 32z', D)],
    dinero: ['dinero, precio, factura, cobro', () =>
      g(60, 32) + disc(60, 58, 42, O, E) + ring(60, 58, 31, W, 3) + `<text x="59" y="75" text-anchor="middle" font-family="-apple-system, 'Helvetica Neue', Arial, sans-serif" font-size="48" font-weight="800" fill="${W}">€</text>`],
    mundo: ['web, internet, idiomas, traducir', () =>
      g(60, 32) + disc(60, 58, 42, N, L) + `<ellipse cx="60" cy="58" rx="18" ry="42" fill="none" stroke="${C}" stroke-width="4"/>` + k('M18 58 H102', C, 4, 'stroke-linecap="butt"') + k('M26 36 C46 44 74 44 94 36', C, 4) + k('M26 80 C46 72 74 72 94 80', C, 4) + c(88, 26, 11, O)],
  };

  const names = Object.keys(ART);
  const plain = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, '');

  AS.drawings = {
    /** What Claude can choose from: [{id, usa}]. */
    list: names.map((id) => ({ id, usa: ART[id][0] })),
    fallback: 'engranaje',
    /** The name as the library knows it («Micrófono» → microfono), or '' if it has no such drawing. */
    find(name) {
      const key = plain(name);
      return names.includes(key) ? key : '';
    },
    svg(name) {
      const art = ART[AS.drawings.find(name) || AS.drawings.fallback];
      return `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${art[1]()}</svg>`;
    },
  };
})();
