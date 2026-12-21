<p align="center">
  <img src="docs/icon.png" width="160" alt="Icono de Archivador Skills">
</p>

<h1 align="center">Archivador Skills</h1>

<p align="center">
  Todos tus skills de Claude, ChatGPT y Grokbot en un solo sitio.<br>
  Claude los resume, te explica cómo funcionan con un diagrama y responde a «¿qué skill tengo para…?».
</p>

<p align="center">
  <a href="../../releases/latest"><b>⬇︎ Descargar la última versión</b></a>
</p>

---

## Qué hace

Archivador Skills lee las carpetas donde guardas tus skills y te las enseña ordenadas por categoría. No es un visor de carpetas: Claude lee cada skill y escribe lo que ves.

- **Portada.** Un buscador, un filtro por aplicación (Claude, ChatGPT, Grokbot) y las categorías en una barra que se queda fija arriba. Cada skill lleva su título y una frase escrita por Claude que dice para qué sirve.
- **Pregunta por uso.** Escribe «¿qué skills uso para los vídeos de YouTube?» y pulsa Intro. Claude responde y te enseña los skills agrupados por aplicación y por superficie (Claude Code, Claude Cowork).
- **Ficha de cada skill**, con dos pestañas:
  - **Descripción**: un README escrito por Claude (qué hace, cuándo usarlo, qué necesita, qué entrega).
  - **Cómo funciona el skill**: un diagrama elegido por Claude según el skill (flujo, secuencia, estados…), sobre una pizarra con notas que explican los pasos clave y una leyenda de colores. Se puede mover y ampliar; los botones −, + y «ajustar» están abajo a la derecha.
- **Dónde se usa.** Bajo el nombre, la etiqueta de Claude Code, Claude Cowork o ambos. Si el skill forma parte de una tarea programada, aparece «Programada»: al pasar el ratón dice cuál y permite abrirla.
- **Sin archivar.** Si Claude o ChatGPT tienen instalado un skill que no está en tu carpeta, la app lo avisa y te deja guardarlo en la categoría que elijas (lo copia; no mueve ni borra nada).

La app solo lee tus carpetas. Lo único que escribe en ellas es la copia de un skill cuando pulsas «Guardar en mi carpeta».

## Requisitos

- macOS 13 Ventura o posterior. Mac con Apple silicon o Intel.
- [Claude Code](https://claude.com/claude-code) instalado y con la sesión iniciada con tu suscripción de Claude. La app lo usa para todo lo que escribe Claude; sin él, verás tus skills con su descripción original, sin resúmenes, fichas ni respuestas.

## Instalación

1. Descarga `Archivador-Skills-<versión>.zip` desde [Releases](../../releases/latest).
2. Haz doble clic en el zip para descomprimirlo.
3. Arrastra **Archivador Skills** a la carpeta **Aplicaciones**.
4. Ábrela. La primera vez, macOS te avisará de que no puede verificar la app (ver abajo).

### Primera apertura: aviso de macOS

La app todavía no está firmada con un certificado de desarrollador de Apple, así que macOS la bloquea la primera vez:

1. Intenta abrirla y cierra el aviso.
2. Ve a **Ajustes del Sistema › Privacidad y seguridad**.
3. Baja hasta el mensaje sobre «Archivador Skills» y pulsa **Abrir igualmente**.

## Primeros pasos

1. **Elige tu carpeta de skills.** La app espera una subcarpeta por categoría y, dentro, una carpeta por skill con su `SKILL.md`.
2. **Conecta Claude.** Si la app dice que falta iniciar sesión, pulsa **Iniciar sesión**: se abre el Terminal con `claude auth login`. Al terminar, vuelve y pulsa **Ya he iniciado sesión**.
3. **Añade ChatGPT y Grokbot** si los usas, en Ajustes › Carpetas. Para Grokbot vale una carpeta de documentos sueltos (`.md` o `.txt`): cada uno cuenta como una habilidad.

Claude escribe los resúmenes al abrir la app y la ficha de cada skill la primera vez que lo abres. Todo queda guardado y solo se rehace si el skill cambia.

## Tu cuenta de Claude y tus datos

- La app **no pide ni guarda tu contraseña** y no tiene inicio de sesión propio: ejecuta el Claude Code que ya tienes, con tu sesión. El consumo cuenta en tu suscripción.
- A Claude se le envía el texto de los skills que resume o explica y, con cada pregunta, el índice de tus skills y el contenido de los más relacionados. Nada más, y a nadie más.
- Claude tiene la instrucción de no copiar en lo que escribe datos sensibles (NIF, IBAN, contraseñas, claves, teléfonos, correos).
- Lo generado se guarda en tu Mac, en `~/Library/Application Support/Archivador Skills`.

## Límites conocidos

- **Abrir una tarea programada.** Claude no ofrece un enlace directo a una tarea concreta: la app abre Claude y te dice cuál buscar en «Programadas».
- **Qué skill usa cada tarea** se deduce del texto de la tarea y de los skills que encadena; puede faltar alguno si no se nombra.
- **Superficie (Code o Cowork).** La decide Claude al leer el skill; si no lo ha leído aún, la app se guía por dónde está instalado.

## Desarrollo

```bash
scripts/build.sh              # compila, firma e instala en /Applications
scripts/build.sh --no-install # solo compila en build/
scripts/release.sh            # binario universal + zip en dist/
python3 scripts/dev.py --fake # la interfaz en el navegador, con un Claude simulado
```

- `src/main.swift`: la app nativa (ventana, menús, lectura de carpetas, llamada a `claude`).
- `src/web/`: la interfaz (HTML, CSS y JavaScript sin dependencias, más Mermaid para los diagramas).
- `scripts/fake-claude`: sustituto de `claude` para probar sin cuenta (`ARCHIVADOR_CLAUDE_BIN=scripts/fake-claude`).

Archivador Skills no es un producto de Anthropic ni está avalado por ella. Los diagramas se dibujan con [Mermaid](https://mermaid.js.org) (licencia MIT).
