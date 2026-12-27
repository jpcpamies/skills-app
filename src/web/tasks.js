// Skills web app · scheduled tasks: the list, as Claude shows it, and the page of each one.
// A task is a pipeline that runs by itself: its page explains what it does and draws how it works
// (pipeline.js). The skills it uses open on top, and «back» returns here.
(function () {
  const AS = window.AS;
  const h = AS.h;

  const tasks = (AS.tasks = { shown: false, task: null, tab: 'pipeline' });
  const root = () => document.getElementById('tasks');
  const failed = new Map(); // task key → why Claude could not explain it
  let doneOpen = false;
  let scrollEl = null;

  tasks.openInClaude = async (task) => {
    const opened = await AS.native.call('app.open', { name: 'claude' });
    AS.toast(opened ? `En Claude, abre Programadas › ${task.name}` : 'No encuentro la app de Claude en este Mac.');
  };

  // ---------- the list ----------

  const tile = (task, big) => h('span.t-tile', { class: big ? 'big' : '' }, AS.icon(task.kind === 'code' ? 'code' : 'clock', big ? 32 : 20));
  const place = (task) => (task.cloud ? null : h('span.t-local', AS.icon('local', 15), 'Solo en este ordenador'));

  function row(task) {
    return h(
      'button.t-row',
      { onclick: () => show(task) },
      tile(task),
      h(
        'span.t-body',
        h('span.t-name', task.name),
        h('span.t-sub', h('span.t-when', AS.schedule.text(task) || 'Sin horario'), place(task), h('span.t-desc', task.desc)),
      ),
      task.last ? h('span.t-last', { title: 'Última ejecución' }, 'Última: ' + AS.schedule.moment(task.last)) : null,
    );
  }

  function group(title, list) {
    return list.length ? h('section.t-group', h('h2', title), list.map(row)) : null;
  }

  function cloudNote() {
    const cloud = AS.cache[AS.CLOUD_KEY] || {};
    const retry = h('button.t-more', { onclick: () => AS.app.cloudTasks(true) }, 'Reintentar');
    if (AS.app.readingCloud) return null;
    if (cloud.failed) return h('p.t-note', 'No he podido leer las tareas que tienes en la nube. ', retry);
    if (cloud.partial) return h('p.t-note', 'Puede que falte alguna tarea de la nube: actualiza la app de Claude o Claude Code para verlas todas. ', retry);
    return null;
  }

  function list() {
    const all = AS.data.tasks;
    const by = (state, key) => all.filter((t) => t.state === state).sort((a, b) => key(a) - key(b) || a.name.localeCompare(b.name, 'es'));
    const on = by('on', (t) => t.next || Infinity), paused = by('paused', (t) => -t.last), done = by('done', (t) => -(t.last || t.fireAt));
    const live = on.length + paused.length;
    const busy = AS.app.readingCloud;
    return [
      h(
        'div.top.sys-top',
        h('div.top-row', h('h1', 'Programadas'), h('span.count', live ? AS.plural(live, 'tarea', 'tareas') : ''), h('span.spacer'), h('button.reload', { class: busy ? 'busy' : '', title: 'Vuelve a leer tus tareas ahora mismo (⌘R)', onclick: () => AS.app.reload() }, AS.icon('refresh', 15), busy ? 'Leyendo la nube…' : 'Actualizar')),
      ),
      (scrollEl = h(
        'div.scroll',
        h(
          'div.content.t-list',
          all.length
            ? [
                group('Activo', on),
                group('En pausa', paused),
                cloudNote(),
                done.length ? h('button.t-more.t-done', { onclick: () => { doneOpen = !doneOpen; render(); } }, doneOpen ? 'Ocultar las terminadas' : `Mostrar las terminadas (${done.length})`) : null,
                doneOpen ? group('Terminadas', done) : null,
              ]
            : h('div.empty', h('div.empty-art', AS.icon('clock', 44)), h('h2', 'No tienes tareas programadas'), h('p', 'Cuando crees una en Claude, aparecerá aquí con la explicación de cómo funciona.'), cloudNote()),
        ),
      )),
    ];
  }

  // ---------- one task ----------

  function explain(task, force) {
    if (AS.ai.isMakingPipeline(task) || (failed.has(task.key) && !force)) return;
    failed.delete(task.key);
    AS.ai
      .makePipeline(task, { priority: true })
      .catch((e) => failed.set(task.key, e.code === 'cancelled' ? '' : e.message))
      .finally(() => tasks.refresh());
  }

  /** What is going on with the explanation, when it is not simply there. */
  function status(task) {
    const written = AS.hasPipeline(task);
    if (AS.ai.isMakingPipeline(task)) return h('div.writing', AS.icon('spark', 14), written ? 'La tarea ha cambiado: Claude está poniendo esto al día…' : 'Claude está leyendo la tarea y sus skills…');
    if (AS.hasPipeline(task, true)) return null;
    const login = AS.ai.status === 'login', missing = AS.ai.status === 'no-cli';
    return h(
      'div.banner.soft',
      AS.icon('spark', 18),
      h('div.banner-text', failed.get(task.key) || (written ? 'La tarea o alguno de sus skills ha cambiado desde que Claude escribió esto.' : AS.ai.usable() ? 'Esta tarea aún no está explicada.' : AS.ai.message(AS.ai.status, AS.ai.detail))),
      missing ? null : h('button.btn.small.primary', { onclick: () => (login ? AS.app.login() : (explain(task, true), tasks.refresh())) }, login ? 'Iniciar sesión' : written ? 'Ponerlo al día' : 'Explicar con Claude'),
    );
  }

  const byline = (task) =>
    h('p.byline', `Escrito por Claude${task.card.metodo ? ' con tu skill construir-pipelines' : ''} el ${new Date(task.card.at).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })}, a partir de la tarea y de sus skills.`);

  const skeleton = () => h('div.skeleton', h('i'), h('i'), h('i.short'), h('i'), h('i.short'));

  function descTab(task) {
    const fact = (label, value) => (value ? [h('dt', label), h('dd', value)] : null);
    const written = AS.hasPipeline(task);
    return h(
      'div.readme',
      status(task),
      h(
        'dl.t-facts',
        fact('Horario', AS.schedule.text(task)),
        fact('Próxima vez', task.state === 'on' && task.next ? AS.schedule.moment(task.next) : task.state === 'paused' ? 'En pausa' : ''),
        fact('Última vez', AS.schedule.moment(task.last)),
        fact('Dónde corre', task.cloud ? 'En la nube, aunque el Mac esté apagado' : 'Solo en este ordenador'),
      ),
      written
        ? AS.md(task.card.readme, { skillLink: (name) => { const s = AS.findSkill(name); return s ? () => AS.detail.open(s) : null; } })
        : AS.ai.isMakingPipeline(task)
          ? skeleton()
          : [h('h4.plain-title', 'Descripción de la tarea'), h('p.plain', task.desc || 'Sin descripción.')],
      written ? byline(task) : null,
    );
  }

  function pipelineTab(task) {
    if (AS.hasPipeline(task)) return h('div.pl-page', status(task), AS.pipelineBoard(task, task.card.pipeline), byline(task));
    // Until Claude has explained it: the skills it uses, as the app sees them.
    return h('div.pl-page', status(task), task.members.length ? [h('p.pl-draft', 'Mientras tanto, estos son los skills que usa:'), AS.pipelineBoard(task, AS.pipelineDraft(task))] : AS.ai.isMakingPipeline(task) ? skeleton() : null);
  }

  function showOriginal(task) {
    const close = AS.dialog(h('div.dialog.wide', h('h3', task.name), h('pre.original', task.text), h('div.dialog-actions', h('button.btn.primary', { onclick: () => close() }, 'Cerrar'))));
  }

  function moreMenu(anchor, task) {
    AS.menu(anchor, [
      { label: 'Ver las instrucciones originales', icon: 'doc', onclick: () => showOriginal(task) },
      ...(task.path ? [{ label: 'Mostrar en el Finder', icon: 'folder', onclick: () => AS.native.call('file.reveal', { path: task.path }) }] : []),
      'sep',
      { label: AS.hasPipeline(task) ? 'Volver a explicarla' : 'Explicar con Claude', icon: 'spark', onclick: () => { explain(task, true); tasks.refresh(); } },
    ]);
  }

  function page(task) {
    const tab = (id, label) => h('button', { class: tasks.tab === id ? 'on' : '', onclick: () => { tasks.tab = id; render(); } }, label);
    return [
      h(
        'div.d-top',
        h('button.backlink', { onclick: () => show(null) }, AS.icon('back', 17), 'Programadas'),
        h(
          'div.d-head',
          tile(task, true),
          h(
            'div.d-titles',
            h('h1', { title: task.name }, task.name),
            h('div.d-labels', h('span.label', AS.icon('clock', 15), AS.schedule.text(task) || 'Sin horario'), task.cloud ? h('span.label', 'En la nube') : h('span.label', AS.icon('local', 15), 'Solo en este ordenador'), task.state === 'on' ? null : h('span.label-meta', task.state === 'done' ? 'Terminada' : 'En pausa')),
          ),
          h('span.spacer'),
          h('button.btn.small.outline', { onclick: () => tasks.openInClaude(task) }, 'Abrir en Claude'),
          h('button.iconbtn', { title: 'Más', onclick: (e) => moreMenu(e.currentTarget, task) }, AS.icon('dots')),
        ),
        h('div.tabs', tab('desc', 'Descripción'), tab('pipeline', 'Cómo funciona')),
      ),
      (scrollEl = h('div.d-body', tasks.tab === 'desc' ? descTab(task) : pipelineTab(task))),
    ];
  }

  // ---------- showing ----------

  let drawn = ''; // what is on screen, to keep the place when the same thing is drawn again
  function render() {
    if (!tasks.shown) return;
    // First visit, or something has changed since: Claude explains it straight away, or as soon as it is ready.
    if (tasks.task && !AS.hasPipeline(tasks.task, true) && AS.ai.usable()) explain(tasks.task);
    const now = tasks.task ? tasks.task.id + ':' + tasks.tab : 'list';
    const top = drawn === now && scrollEl ? scrollEl.scrollTop : 0;
    root().replaceChildren(...(tasks.task ? page(tasks.task) : list()));
    scrollEl.scrollTop = top;
    drawn = now;
  }

  let listTop = 0;
  function show(task, tab) {
    if (task && !tasks.task && scrollEl) listTop = scrollEl.scrollTop;
    tasks.task = task || null;
    tasks.tab = tab || 'pipeline';
    if (task) failed.delete(task.key); // opening it again is asking again
    render();
    if (!task) scrollEl.scrollTop = listTop;
  }

  /** The list or, with a task, its page. */
  tasks.open = (task, tab) => {
    tasks.shown = true;
    root().classList.remove('hidden');
    listTop = 0;
    show(task, tab);
  };
  tasks.close = () => {
    if (!tasks.shown) return;
    tasks.shown = false;
    tasks.task = null;
    root().classList.add('hidden');
  };
  tasks.refresh = () => {
    if (!tasks.shown) return;
    // The tasks may have been read anew: the one on screen is looked up again.
    if (tasks.task) tasks.task = AS.data.tasks.find((t) => t.id === tasks.task.id) || null;
    render();
  };
  AS.ai.onChange(AS.debounce(() => tasks.refresh(), 150));

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && tasks.shown && tasks.task && !document.querySelector('.backdrop, .menu')) show(null);
  });
})();
