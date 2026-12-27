<p align="center">
  <img src="docs/icon.png" width="160" alt="Icono de Skills">
</p>

<h1 align="center">Skills</h1>

<p align="center">
  Recupera el control de tus skills.<br>
  Todo lo que tienes instalado en Claude, ChatGPT y Grokbot, guardado y ordenado en un único sitio: tu carpeta.
</p>

<p align="center">
  <a href="../../releases/latest"><b>⬇︎ Descargar la última versión</b></a>
</p>

<p align="center">
  <img src="docs/capturas/portada.png" width="880" alt="Portada de Skills: la lista de skills por categorías, con el resumen que Claude escribe de cada uno">
</p>

<p align="center"><sub>Las capturas de esta página usan una biblioteca de ejemplo.</sub></p>

---

## Por qué existe

Los skills se pierden de vista enseguida. Instalas uno en Claude Code, otro en Claude Cowork, un tercero en Codex, y al cabo de unos meses ya no sabes cuáles tienes, dónde está cada uno ni qué hace. Es normal: cada plataforma los guarda en su propio sitio y ninguna te enseña el conjunto.

Skills te devuelve ese control con una idea sencilla: **tu repositorio manda**. Tu repositorio es una carpeta de tu Mac (mejor si es un repositorio de Git) donde vive una copia de cada skill, ordenada por plataforma, superficie y categoría. La app compara esa carpeta con lo que cada plataforma tiene instalado, te enseña las diferencias y te propone guardar lo que falta.

Con todo en un sitio y bien ordenado puedes entender lo que tienes, ver qué skill depende de cuál y construir sistemas con IA más sólidos sobre una base que controlas.

## El espejo

El **Espejo** pone frente a frente lo instalado y lo guardado. Una fila por skill y una columna por sitio:

<p align="center">
  <img src="docs/capturas/espejo.png" width="880" alt="El Espejo: una fila por skill y una columna por sitio, con los que faltan en tu repositorio arriba">
</p>

De un vistazo ves tres cosas:

- **Faltan en tu repositorio**: skills instalados en una plataforma que no tienes guardados. Son los que se pierden.
- **En los dos sitios**: instalados y guardados. Bajo control.
- **Solo en tu repositorio**: guardados, pero no instalados en ninguna plataforma.

### Guardar lo que falta

Cuando la app encuentra skills instalados que no están en tu repositorio, **te propone crear su carpeta**. Tú decides:

1. La app lista los skills que faltan y dónde está instalado cada uno.
2. Claude lee cada skill y propone su categoría, usando las que ya tienes. Puedes cambiarla o escribir una nueva.
3. Ves la ruta exacta donde se creará cada carpeta y desmarcas los que no quieras.
4. Al aceptar, la app copia cada skill a tu repositorio.

La app **pide permiso antes de escribir** en tu carpeta, una vez, y puedes retirarlo en Ajustes. Solo crea carpetas nuevas: no borra, no mueve y no sobrescribe nada, y lo instalado en cada plataforma se queda como está.

### Tu repositorio, ordenado como una base de datos

Los skills que guarda la app se archivan por **plataforma › superficie › categoría**:

```
mis-skills/
├── claude/
│   ├── claude-code/
│   │   ├── desarrollo-web/
│   │   │   └── revisar-pull-request/SKILL.md
│   │   └── youtube-y-video/
│   ├── claude-cowork/
│   │   └── documentos/
│   └── compartidos/          ← sirven en Claude Code y en Cowork
├── chatgpt/
│   └── codex/
│       └── documentos/
└── grokbot/
    └── correo/
```

Si tu carpeta ya está ordenada solo por categoría, la app la lee igual y sigue guardando así hasta que elijas la otra forma en Ajustes › Carpetas. Lo que ya tienes no se mueve nunca solo.

## Y además, te los explica

Skills no es un visor de carpetas: Claude lee cada skill y escribe lo que ves.

- **Barra lateral.** Solo lo esencial: Todos los skills, Sistemas de skills, Programadas y Espejo. Las categorías se despliegan al pulsar su título y «Ajustes» guarda lo demás (tu cuenta de Claude, volver a leer las carpetas). Se pliega con el botón junto a los semáforos o con ⌥⌘S.
- **Claro u oscuro.** La app sigue el aspecto del Mac y cambia con él, también los diagramas.
- **Portada.** Un buscador, un desplegable para ver solo una aplicación (Claude, ChatGPT o Grokbot) y las categorías en una barra que se queda fija arriba. Cada skill lleva su título y una frase escrita por Claude que dice para qué sirve.

<p align="center">
  <img src="docs/capturas/ficha.png" width="880" alt="Ficha de un skill: la descripción escrita por Claude">
</p>

- **Pregunta por uso.** Escribe «¿qué skills uso para los vídeos de YouTube?» y pulsa Intro. Claude responde y te enseña los skills agrupados por aplicación y por superficie (Claude Code, Claude Cowork).
- **Fichas por adelantado.** Tras leer tus carpetas, Claude prepara en segundo plano la ficha de cada skill y el dibujo de cada sistema, para que se abran al instante. Se guardan en tu Mac y solo se rehacen si el skill cambia. Se puede apagar en Ajustes › Fichas.
- **Siempre al día, sin cerrarse.** La app vuelve a mirar tus carpetas cada cinco minutos y cuando vuelves a ella: un skill nuevo o cambiado aparece solo y Claude lo prepara. Si no quieres esperar, pulsa **Actualizar** (⌘R): lo busca al momento, te dice qué hay nuevo o cambiado y lo abres desde el aviso. Lo ya escrito queda guardado; si cierras la app a medias, al abrirla sigue por donde iba.
- **Ficha de cada skill**, con tres pestañas:
  - **Descripción**: un README escrito por Claude (qué hace, cuándo usarlo, qué necesita, qué entrega).
  - **Cómo funciona el skill**: el skill contado en 3 a 5 fases, cada una en una tarjeta ilustrada con su dibujo, su nombre y una frase llana. Sin ramas ni tecnicismos: pensado para entenderlo de un vistazo. Se puede mover y ampliar.
  - **Sistemas de skills**: el sistema del que forma parte, contado igual: una tarjeta por skill, en el orden en que trabajan, con lo que aporta cada uno. Cada tarjeta se puede pulsar para abrir su ficha y seguir el recorrido. Si pertenece a varios sistemas, primero ves una tarjeta por sistema.

<p align="center">
  <img src="docs/capturas/diagrama.png" width="880" alt="Cómo funciona el skill: cinco fases en tarjetas ilustradas">
</p>

- **Sistemas de skills.** Un skill hace una sola cosa; un sistema son varios trabajando juntos. La app los detecta (una tarea programada y los skills que encadena, o skills que se nombran entre sí) y Claude les pone nombre y explica cómo se reparten el trabajo.

<p align="center">
  <img src="docs/capturas/sistemas.png" width="880" alt="Sistemas de skills: una tarea programada y los skills que encadena, cada uno abre su ficha">
</p>

- **Tareas programadas.** «Programadas» enseña tus tareas de Claude, las de este Mac y las de la nube, con su horario. Cada una es un pipeline, y su ficha lo explica en dos pestañas: **Descripción** y **Cómo funciona**, un documento que se lee de arriba abajo, con los pasos a la izquierda y los skills que hacen cada uno a la derecha. Al pulsar un skill se abre su ficha.

<p align="center">
  <img src="docs/capturas/programada.png" width="880" alt="Cómo funciona una tarea programada: los pasos a la izquierda y los skills que hacen cada uno a la derecha">
</p>

- **Dónde se usa.** Bajo el nombre, la etiqueta de Claude Code, Claude Cowork o ambos. Si el skill forma parte de una tarea programada, aparece «Programada»: al pasar el ratón dice cuál y permite ver cómo funciona.

## Requisitos

- macOS 13 Ventura o posterior. Mac con Apple silicon o Intel.
- [Claude Code](https://claude.com/claude-code) instalado y con la sesión iniciada con tu suscripción de Claude. La app lo usa para todo lo que escribe Claude; sin él, verás tus skills con su descripción original, sin resúmenes, fichas ni respuestas.

## Instalación

1. Descarga `Skills-<versión>.dmg` desde [Releases](../../releases/latest).
2. Ábrelo con doble clic: aparece una ventana con Skills, una flecha y la carpeta Aplicaciones.
3. Arrastra **Skills** sobre **Aplicaciones**.
4. Expulsa el disco «Skills» y abre la app desde Aplicaciones. La primera vez, macOS te avisará de que no puede verificarla (ver abajo).

### Primera apertura: aviso de macOS

La propia imagen de disco lo explica: la ventana de instalación muestra los tres pasos y el archivo **Primeros pasos** incluye un botón que abre Ajustes del Sistema en el sitio correcto.

La app todavía no está firmada con un certificado de desarrollador de Apple, así que macOS la bloquea la primera vez. Para abrirla:

1. Intenta abrirla y cierra el aviso con **Aceptar**. No pulses «Trasladar a la papelera»: eso borra la app recién instalada.
2. Ve a **Ajustes del Sistema › Privacidad y seguridad**.
3. Baja hasta el mensaje sobre «Skills» y pulsa **Abrir igualmente**.
4. Confirma con tu contraseña. A partir de ahí se abre con normalidad.

En macOS 14 o anterior es más corto: clic derecho sobre Skills en Aplicaciones, **Abrir**, y otra vez **Abrir** en el aviso.

### Actualizaciones

La app busca una versión nueva al abrirse y una vez al día. Si la hay, enseña sus novedades y un botón **Instalar actualización**: la descarga, sustituye la app y la vuelve a abrir, sin perder ajustes ni fichas. También se puede pedir a mano en el menú **Skills › Buscar actualizaciones…** o en **Ajustes › Acerca de**, donde un interruptor desactiva la búsqueda automática.

De esto se encarga [Sparkle](https://sparkle-project.org) (licencia MIT), que comprueba la firma de cada versión antes de instalarla. Como la app no está firmada con un certificado de Apple, tras actualizar macOS puede volver a pedir permiso para leer tus carpetas.

## Primeros pasos

1. **Elige tu repositorio de skills.** Es la carpeta donde quieres tenerlo todo. Puede estar vacía o tener ya tus skills (una carpeta por skill con su `SKILL.md`, dentro de carpetas de categoría).
2. **Conecta Claude.** Si la app dice que falta iniciar sesión, pulsa **Iniciar sesión**: se abre tu navegador, entras con tu cuenta de Claude y la app sigue sola. La sesión la guarda Claude Code, no la app.
3. **Abre el Espejo** (en la barra lateral) y guarda en tu repositorio lo que tengas instalado y te falte.
4. **Añade tus otras carpetas**, si guardas skills en más de una (por ejemplo, los tuyos y los descargados). La app detecta las que ya usas y las añade con un clic; también puedes elegirlas en Ajustes › Carpetas. La primera de la lista es tu repositorio: ahí guarda lo que falta.
5. **Añade ChatGPT y Grokbot** si los usas, en Ajustes › Carpetas. Para Grokbot vale una carpeta de documentos sueltos (`.md` o `.txt`): cada uno cuenta como una habilidad. Si están sueltos, sin carpetas de categoría, Claude propone una categoría para cada uno y la app los enseña ordenados; tus carpetas no cambian.

Con la app abierta, Claude escribe en segundo plano el resumen y la ficha de cada skill y el dibujo de cada sistema. Todo queda guardado en tu Mac y solo se rehace si el skill cambia; si cierras la app a medias, sigue donde lo dejó.

## Tu cuenta de Claude y tus datos

- La app **no pide ni guarda tu contraseña** y no tiene inicio de sesión propio: ejecuta el Claude Code que ya tienes, con tu sesión. El consumo cuenta en tu suscripción.
- A Claude se le envía el texto de los skills y de las tareas programadas que resume o explica y, con cada pregunta, el índice de tus skills y el contenido de los más relacionados. Nada más, y a nadie más.
- Claude tiene la instrucción de no copiar en lo que escribe datos sensibles (NIF, IBAN, contraseñas, claves, teléfonos, correos).
- Las tareas programadas de la nube se piden con tu Claude Code, que solo puede listarlas: la app no las crea, no las cambia y no las lanza.
- Lo generado se guarda en tu Mac, en `~/Library/Application Support/Skills`.

## Límites conocidos

- **Qué plataformas ve el espejo.** Claude Code, los skills de tu cuenta que usa Claude Cowork y Codex, porque dejan sus skills en el Mac. «ChatGPT Work» no los deja, así que no aparece. Grokbot lee sus habilidades de la carpeta que le indiques.
- **Del repositorio a las plataformas.** La app guarda en tu repositorio lo instalado; todavía no instala en una plataforma lo que solo está en el repositorio, ni avisa si una copia ha cambiado respecto a la otra.
- **Reordenar lo que ya tienes.** La app no mueve los skills que ya están en tu carpeta: otras herramientas pueden depender de esas rutas.
- **Abrir una tarea programada.** Claude no ofrece un enlace directo a una tarea concreta: la app abre Claude y te dice cuál buscar en «Programadas».
- **«Nueva ejecución».** La marca que pone Claude en una tarea con resultados sin leer no se puede consultar desde fuera: la app enseña cuándo se ejecutó por última vez.
- **Tareas de la nube.** Hacen falta la sesión de Claude iniciada y un Claude Code reciente; con uno antiguo puede faltar alguna, y la app lo avisa.
- **Qué skill usa cada tarea** se deduce del texto de la tarea y de los skills que encadena; puede faltar alguno si no se nombra.
- **Qué skills forman un sistema** se deduce de las tareas programadas y de qué skills nombra cada uno. Un skill nombrado de pasada puede colarse en un sistema; Claude lo deja fuera del dibujo cuando lo explica.
- **Superficie (Code o Cowork).** La decide Claude al leer el skill; si no lo ha leído aún, la app se guía por dónde está instalado.

## Desarrollo

```bash
scripts/build.sh              # compila, firma e instala en /Applications
scripts/build.sh --no-install # solo compila en build.noindex/
scripts/release.sh            # binario universal + imagen de disco (.dmg) y appcast.xml en dist/
python3 scripts/dev.py --fake # la interfaz en el navegador, con un Claude simulado
```

- `src/main.swift`: la app nativa (ventana, menús, lectura de carpetas, llamada a `claude`).
- `src/web/`: la interfaz (HTML, CSS y JavaScript sin dependencias); `drawings.js` guarda las ilustraciones de las tarjetas.
- `scripts/sparkle.sh`: trae Sparkle a `vendor/` la primera vez (versión y huella fijadas); `scripts/appcast.py` escribe el aviso de versión nueva que leen las apps instaladas.
- `scripts/fake-claude`: sustituto de `claude` para probar sin cuenta (`SKILLS_CLAUDE_BIN=scripts/fake-claude`).
- `SKILLS_HOME=<carpeta>`: hace que la app lea lo instalado de esa carpeta en vez de tu carpeta de usuario, para demos y capturas con una biblioteca de ejemplo.

## Licencia

© 2026 Jordi Pàmies. Todos los derechos reservados. Puedes descargar y usar la app; ver [LICENSE](LICENSE).

Skills no es un producto de Anthropic ni está avalado por ella. Las actualizaciones las hace [Sparkle](https://sparkle-project.org) (licencia MIT).
