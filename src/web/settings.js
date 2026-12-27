// Skills web app · settings: folders, Claude, generated cards, about.
(function () {
  const AS = window.AS;
  const h = AS.h;

  const MODELS = [
    ['claude-sonnet-5-5', 'Sonnet 5.5 (recomendado)'],
    ['claude-opus-5-5', 'Opus 5.5'],
    ['claude-haiku-5-5', 'Haiku 5.5 (más rápido)'],
  ];
  const QUESTIONS = {
    claude: 'Elige la carpeta donde guardas tus skills de Claude',
    chatgpt: 'Elige la carpeta donde guardas tus skills de ChatGPT',
    grokbot: 'Elige la carpeta donde guardas tus habilidades de Grokbot',
  };

  const settings = (AS.settings = { tab: 'folders', close: null });
  let pane;

  /** Asks for a folder and adds it to an app. Returns true when one was added. */
  settings.addFolder = async (app) => {
    const path = await AS.native.call('folder.pick', { message: QUESTIONS[app], prompt: 'Elegir' });
    if (!path) return false;
    const list = AS.state.folders[app];
    if (!list.includes(path)) list.push(path);
    AS.state.welcomed = true;
    await AS.saveState();
    return true;
  };

  function row(label, hint, control) {
    return h('div.set-row', h('div.set-text', h('div.set-label', label), hint ? h('div.set-hint', hint) : null), h('div.set-control', control));
  }

  function foldersPane() {
    const block = (app, hint) => {
      const list = AS.state.folders[app];
      const held = (path) => AS.data.skills.filter((s) => !s.unfiled && s.main.startsWith(path.replace(/\/$/, '') + '/')).length;
      const offered = app === 'claude' ? AS.data.suggested.filter((f) => !list.includes(f.path)) : [];
      return [
        h('h4', AS.APPS[app].label),
        h('p.set-note', hint),
        list.length
          ? h(
              'div.folder-list',
              list.map((path) =>
                h(
                  'div.folder-row',
                  AS.icon('folder', 17),
                  h('div.folder-text', path, h('span.folder-n', [app === 'claude' && list.length > 1 && path === list[0] ? 'Tu repositorio' : '', AS.data.scanned ? AS.plural(held(path), 'skill', 'skills') : ''].filter(Boolean).join(' · '))),
                  h('button.iconbtn.small', { title: 'Mostrar en el Finder', onclick: () => AS.native.call('file.reveal', { path }) }, AS.icon('external', 15)),
                  h(
                    'button.iconbtn.small',
                    {
                      title: 'Quitar de la lista (no borra nada del disco)',
                      onclick: async () => {
                        AS.state.folders[app] = list.filter((p) => p !== path);
                        await AS.saveState();
                        render();
                        AS.app.rescan();
                      },
                    },
                    AS.icon('close', 15),
                  ),
                ),
              ),
            )
          : null,
        h('div.set-foot', h('button.btn.small.outline', { onclick: async () => (await settings.addFolder(app)) && (render(), AS.app.rescan()) }, AS.icon('plus', 15), list.length ? 'Añadir otra carpeta…' : 'Añadir carpeta…')),
        offered.length
          ? [
              h('p.set-note', 'También usas skills de estas carpetas, que la app aún no lee:'),
              h('div.folder-list', offered.map((f) => h('div.folder-row', AS.icon('folder', 17), h('div.folder-text', f.path, h('span.folder-n', AS.plural(f.count, 'skill instalado', 'skills instalados'))), h('button.btn.small.outline', { onclick: () => AS.app.answerFolders([f], true) }, 'Añadir')))),
            ].flat()
          : null,
      ].flat();
    };
    const exclude = h('input.field', {
      type: 'text',
      value: AS.state.exclude,
      spellcheck: false,
      onchange: async () => {
        AS.state.exclude = exclude.value;
        await AS.saveState();
        AS.app.rescan();
      },
    });
    return [
      h('h2', 'Carpetas'),
      h('p.set-intro', 'La app lee estas carpetas. Dentro, cada carpeta con un SKILL.md es un skill; las carpetas por encima dicen su plataforma, su superficie y su categoría (o solo la categoría).'),
      ...block('claude', 'Las carpetas donde guardas tus skills de Claude: puedes añadir varias, por ejemplo la de los tuyos y la de los que has descargado. Si dentro hay una carpeta «ChatGPT» o «Grokbot», sus skills se cuentan en esa aplicación.'),
      ...block('chatgpt', 'Opcional: una carpeta aparte con tus skills de ChatGPT.'),
      ...block('grokbot', 'La carpeta donde guardas las habilidades de Grokbot. Vale un documento por habilidad.'),
      h('h4', 'Tu repositorio'),
      h('p.set-note', 'La primera carpeta de Claude es tu repositorio: ahí guarda la app los skills instalados que le faltan, cuando tú lo aceptas en el Espejo.'),
      row(
        'Organización',
        'Cómo se archivan los skills que guardes a partir de ahora. Lo que ya tienes no se mueve.',
        (() => {
          const select = h('select.select', { onchange: async () => { AS.state.layout = select.value; await AS.saveState(); render(); } }, [['auto', 'Como esté la carpeta'], ['plataforma', 'Plataforma › superficie › categoría'], ['categoria', 'Solo por categoría']].map(([v, l]) => h('option', { value: v, selected: AS.state.layout === v ? '' : null }, l)));
          select.value = AS.state.layout || 'auto';
          return select;
        })(),
      ),
      row(
        'Permiso para escribir',
        (AS.state.writeAllowed || []).includes(AS.repoRoot()) ? 'Concedido: la app puede crear carpetas nuevas en tu repositorio. No borra ni sobrescribe.' : 'Sin conceder. La app te lo pedirá la primera vez que guardes un skill.',
        (AS.state.writeAllowed || []).includes(AS.repoRoot())
          ? h('button.btn.small.outline', { onclick: async () => { AS.state.writeAllowed = AS.state.writeAllowed.filter((p) => p !== AS.repoRoot()); await AS.saveState(); render(); } }, 'Retirar')
          : h('button.btn.small.outline', { class: AS.repoRoot() ? '' : 'disabled', onclick: async () => { await AS.allowWrite(); render(); } }, 'Conceder'),
      ),
      h('h4', 'Carpetas que no se leen'),
      h('p.set-note', 'Nombres de carpeta separados por comas: lo que haya dentro no aparece en la app.'),
      exclude,
    ];
  }

  function claudePane() {
    const ai = AS.ai;
    const texts = {
      ok: 'Conectado. Claude responde con tu cuenta.',
      ready: 'Claude Code está instalado y con sesión iniciada.',
      unknown: 'Comprobando…',
      'no-cli': 'No encuentro Claude Code en este Mac.',
      login: 'Hace falta iniciar sesión.',
    };
    const good = ai.status === 'ok' || ai.status === 'ready';
    const select = h(
      'select.select',
      {
        onchange: async () => {
          AS.state.model = select.value;
          await AS.saveState();
        },
      },
      MODELS.map(([id, label]) => h('option', { value: id, selected: AS.state.model === id }, label)),
    );
    const testBtn = h(
      'button.btn.small.outline',
      {
        onclick: async () => {
          testBtn.textContent = 'Probando…';
          const ok = await ai.test();
          AS.toast(ok ? 'Claude ha respondido: todo en orden.' : ai.message(ai.status, ai.detail));
          render();
          AS.home.render();
        },
      },
      'Probar',
    );
    return [
      h('h2', 'Claude'),
      h('p.set-intro', 'Skills no guarda tu contraseña ni habla con Anthropic por su cuenta: usa Claude Code, que ya tienes instalado, con la sesión de tu suscripción de Claude.'),
      row('Estado', texts[ai.status] || ai.message(ai.status, ai.detail), h('span.state-dot', { class: good ? 'good' : ai.status === 'unknown' ? '' : 'bad' })),
      row('Cuenta', 'Se abre tu navegador para que entres con tu cuenta de Claude. La sesión la guarda Claude Code, no esta app.', [h('button.btn.small.outline', { onclick: () => AS.app.login() }, 'Iniciar sesión'), testBtn]),
      row('Modelo', 'El que escribe los resúmenes, las fichas y las respuestas.', select),
      ai.status === 'no-cli' ? h('p.set-note', 'Instala Claude Code desde ', h('a', { href: '#', onclick: (e) => { e.preventDefault(); AS.native.call('url.open', { url: 'https://code.claude.com/docs/es/setup' }); } }, 'code.claude.com'), ' y vuelve a abrir la app.') : null,
      h('h4', 'Qué se envía a Claude'),
      h('p.set-note', 'Solo cuando hace falta: el texto de los skills y de las tareas programadas que resume o explica y, con cada pregunta, el índice de tus skills y el contenido de los más relacionados. Claude tiene la instrucción de no copiar datos sensibles en lo que escribe.'),
    ];
  }

  function cardsPane() {
    const skills = AS.data.skills;
    const withSummary = skills.filter(AS.hasSummary).length;
    const withCard = skills.filter(AS.hasCard).length;
    const auto = h('button.switch', {
      class: AS.state.autoSummaries ? 'on' : '',
      onclick: async () => {
        AS.state.autoSummaries = !AS.state.autoSummaries;
        await AS.saveState();
        render();
        if (AS.state.autoSummaries) AS.app.summarize();
      },
    }, h('i'));
    const prepare = h('button.switch', {
      class: AS.state.autoCards ? 'on' : '',
      onclick: async () => {
        AS.state.autoCards = !AS.state.autoCards;
        await AS.saveState();
        render();
        if (AS.state.autoCards) AS.app.prepare();
      },
    }, h('i'));
    return [
      h('h2', 'Fichas'),
      h('p.set-intro', 'Claude escribe un resumen de cada skill, su descripción y su diagrama, y explica cada tarea programada. Se guardan en este Mac y solo se rehacen si el skill cambia.'),
      row('Resúmenes automáticos', `Al leer las carpetas, Claude resume los skills nuevos o cambiados. Hechos: ${withSummary} de ${skills.length}.`, auto),
      row(
        'Fichas por adelantado',
        `Claude prepara en segundo plano la descripción y el diagrama de cada skill, el dibujo de cada sistema y la explicación de cada tarea programada, para que se abran al instante. Gasta uso de tu plan la primera vez. Hechas: ${withCard} de ${skills.length}.`,
        prepare,
      ),
      row(
        'Borrar lo generado',
        'Quita resúmenes, descripciones y diagramas. Tus skills no se tocan.',
        h(
          'button.btn.small.outline',
          {
            onclick: async () => {
              if (!(await AS.confirm('Borrar las fichas generadas', 'Se borran los resúmenes, descripciones y diagramas que ha escrito Claude. Tus skills no cambian. No se puede deshacer, pero Claude puede volver a escribirlas.', 'Borrar'))) return;
              await AS.native.call('cache.clear');
              AS.cache = {};
              for (const it of [...AS.data.skills, ...AS.data.systems, ...AS.data.tasks]) it.card = null;
              AS.rebuildCategories();
              render();
              AS.home.render();
              AS.app.cloudTasks(true);
              AS.toast('Fichas borradas.');
            },
          },
          'Borrar',
        ),
      ),
    ];
  }

  function aboutPane(info) {
    return [
      h('h2', 'Acerca de'),
      h('p.set-intro', 'Skills te enseña qué skills tienes, por categorías y por aplicación, y te los explica con Claude.'),
      row('Versión', null, h('span.set-value', info.version || '—')),
      row(
        'Buscar actualizaciones automáticas',
        info.autoUpdate ? 'La app busca una versión nueva al abrirse y una vez al día.' : 'Desactivado: la app solo busca una versión nueva cuando tú lo pides.',
        h('button.switch', { class: info.autoUpdate ? 'on' : '', onclick: async () => { await AS.native.call('update.auto', { on: !info.autoUpdate }).catch(() => {}); render(); } }, h('i')),
      ),
      row('Actualizaciones', null, h('button.btn.small.outline', { onclick: () => AS.native.call('update.check') }, 'Buscar ahora')),
      row('Ajustes', info.statePath, h('button.btn.small.outline', { onclick: () => AS.native.call('file.reveal', { path: info.statePath }) }, 'Mostrar')),
      row('Fichas generadas', info.cachePath, h('button.btn.small.outline', { onclick: () => AS.native.call('file.reveal', { path: info.cachePath }) }, 'Mostrar')),
      h('p.set-note', 'Las actualizaciones las hace Sparkle (licencia MIT). La app no es un producto de Anthropic ni está avalada por ella.'),
    ];
  }

  async function render() {
    if (!pane) return;
    const info = settings.tab === 'about' ? await AS.native.call('app.info').catch(() => ({})) : {};
    const content = { folders: foldersPane, claude: claudePane, cards: cardsPane, about: () => aboutPane(info) }[settings.tab]();
    pane.replaceChildren(...content.flat().filter(Boolean));
    for (const b of document.querySelectorAll('.set-tab')) b.classList.toggle('on', b.dataset.tab === settings.tab);
  }

  settings.open = (tab) => {
    if (settings.close) settings.close();
    settings.tab = tab || settings.tab;
    pane = h('div.set-pane');
    const item = (id, icon, label) => h('button.set-tab', { 'data-tab': id, onclick: () => { settings.tab = id; render(); } }, AS.icon(icon, 17), label);
    const close = AS.dialog(
      h(
        'div.settings',
        h('div.set-nav', h('button.iconbtn.set-close', { onclick: () => close() }, AS.icon('close', 17)), item('folders', 'folder', 'Carpetas'), item('claude', 'spark', 'Claude'), item('cards', 'doc', 'Fichas'), item('about', 'check', 'Acerca de')),
        pane,
      ),
      { onclose: () => { settings.close = null; pane = null; } },
    );
    settings.close = close;
    render();
  };
  settings.refresh = () => render();
})();
