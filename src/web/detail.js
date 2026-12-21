// Archivador Skills web app · detail: one skill, with its description and its diagram.
(function () {
  const AS = window.AS;
  const h = AS.h;

  const detail = (AS.detail = { skill: null, tab: 'desc' });
  let root, bodyEl, tabsEl;
  let retried = new Set();

  // ---------- labels under the name ----------

  function taskCard(skill) {
    return h(
      'div.task-card',
      h('div.task-head', skill.tasks.length === 1 ? 'Forma parte de esta tarea programada' : 'Forma parte de estas tareas programadas'),
      skill.tasks.map(({ task, via }) =>
        h(
          'div.task',
          h('div.task-name', AS.icon('clock', 15), task.name),
          task.desc ? h('div.task-desc', task.desc) : null,
          via ? h('div.task-via', 'A través del skill ', h('code', via)) : null,
          h(
            'div.task-actions',
            h(
              'button.btn.small.primary',
              {
                onclick: async () => {
                  const opened = await AS.native.call('app.open', { name: 'claude' });
                  AS.toast(opened ? `En Claude, abre Programadas › ${task.name}` : 'No encuentro la app de Claude en este Mac.');
                },
              },
              'Abrir en Claude',
            ),
            h('button.btn.small.outline', { onclick: () => AS.native.call('file.reveal', { path: task.path }) }, 'Ver su archivo'),
          ),
        ),
      ),
    );
  }

  function labels(skill) {
    const out = [];
    const surface = AS.surfaceOf(skill);
    if (skill.apps.includes('claude')) {
      if (surface === 'code' || surface === 'ambos') out.push(h('span.label', AS.icon('code', 15), 'Claude Code'));
      if (surface === 'cowork' || surface === 'ambos') out.push(h('span.label', AS.icon('cowork', 15), 'Claude Cowork'));
      if (!surface) out.push(h('span.label', 'Claude'));
    }
    for (const app of skill.apps) if (app !== 'claude') out.push(h('span.label', AS.APPS[app].label));
    if (skill.tasks.length) {
      const pill = h('button.label.sched', AS.icon('clock', 15), 'Programada');
      AS.hoverCard(pill, () => taskCard(skill));
      out.push(pill);
    }
    out.push(h('span.label-meta', skill.unfiled ? 'Sin archivar' : skill.catLabel, skill.kind === 'skill' ? [' · ', h('code', '/' + skill.name)] : null));
    return out;
  }

  function installedText(skill) {
    const where = [];
    if (skill.installed.code) where.push('Claude Code');
    if (skill.installed.cowork) where.push('Cowork');
    if (skill.installed.chatgpt) where.push('ChatGPT');
    return where.length ? 'Instalado en ' + where.join(', ').replace(/, ([^,]*)$/, ' y $1') : '';
  }

  // ---------- actions ----------

  function moreMenu(anchor, skill) {
    AS.menu(anchor, [
      skill.kind === 'skill' && { label: 'Copiar /' + skill.name, icon: 'copy', onclick: () => AS.native.call('clipboard.write', { text: '/' + skill.name }).then(() => AS.toast('Copiado: /' + skill.name)) },
      { label: 'Mostrar en el Finder', icon: 'folder', onclick: () => AS.native.call('file.reveal', { path: skill.main }) },
      { label: 'Ver el texto original', icon: 'doc', onclick: () => showOriginal(skill) },
      'sep',
      { label: AS.hasCard(skill) ? 'Volver a generar la ficha' : 'Generar la ficha con Claude', icon: 'spark', onclick: () => generate(skill, true) },
    ].filter(Boolean));
  }

  function showOriginal(skill) {
    let close;
    close = AS.dialog(
      h('div.dialog.wide', h('h3', skill.files.length > 1 ? skill.name + ' · SKILL.md' : skill.name), h('pre.original', skill.content), h('div.dialog-actions', h('button.btn.primary', { onclick: () => close() }, 'Cerrar'))),
    );
  }

  /** Copies an installed skill into the user's folder, under the category they pick. */
  function archive(skill) {
    const app = skill.app;
    const claudeRoot = AS.state.folders.claude[0];
    const target = app === 'claude' ? claudeRoot : AS.state.folders[app][0] || (claudeRoot ? claudeRoot + '/' + AS.APPS[app].label : '');
    if (!target) {
      AS.toast('Primero añade tu carpeta de skills en Ajustes.');
      return;
    }
    const existing = [...new Set(AS.data.skills.filter((s) => s.app === app && !s.unfiled && s.category !== 'General').map((s) => s.category))].sort();
    let chosen = existing[0] || '';
    const field = h('input.field', { type: 'text', placeholder: 'o escribe una categoría nueva', spellcheck: false, oninput: () => { chosen = field.value.trim(); sync(); } });
    const chips = h('div.pick-chips');
    const dest = h('p.dialog-path');
    const sync = () => {
      chips.replaceChildren(...existing.map((c) => h('button.chip', { class: c === chosen ? 'on' : '', onclick: () => { chosen = c; field.value = ''; sync(); } }, AS.catLabel(c))));
      dest.textContent = [target, chosen, skill.name].filter(Boolean).join('/');
    };
    sync();
    let close;
    close = AS.dialog(
      h(
        'div.dialog.mid',
        h('h3', `Guardar «${AS.titleOf(skill)}» en tu carpeta`),
        h('p.dialog-text', 'Se copia la carpeta del skill; el original instalado no se toca. ¿En qué categoría?'),
        chips,
        field,
        dest,
        h(
          'div.dialog-actions',
          h('button.btn.ghost', { onclick: () => close() }, 'Cancelar'),
          h(
            'button.btn.primary',
            {
              onclick: async () => {
                const category = chosen.replace(/[\/\\:]+/g, '-').trim();
                try {
                  await AS.native.call('skill.archive', { from: skill.dir, to: [target, category, skill.name].filter(Boolean).join('/') });
                  close();
                  AS.toast('Guardado en tu carpeta.');
                  detail.close();
                  AS.app.rescan(false);
                } catch (e) {
                  AS.toast(e.message || String(e));
                }
              },
            },
            'Guardar copia',
          ),
        ),
      ),
    );
  }

  // ---------- generating ----------

  function generate(skill, force, fixError) {
    if (AS.ai.isMaking(skill) && !force) return;
    const live = { text: '' };
    skill._live = live;
    skill._error = '';
    const promise = AS.ai.makeCard(skill, {
      priority: true,
      fixError,
      onText: (t) => {
        live.text = t;
        if (detail.skill === skill) renderBodySoon();
      },
    });
    promise
      .catch((e) => {
        if (e.code !== 'cancelled') skill._error = e.message;
        skill._errorCode = e.code;
      })
      .finally(() => {
        skill._live = null;
        if (detail.skill === skill) render();
      });
    if (detail.skill === skill) renderBody();
  }

  // ---------- tabs ----------

  function generating(skill, what) {
    const m = skill._live && /<<<\s*DESCRIPCION\s*>>>([\s\S]*?)(<<<|$)/.exec(skill._live.text);
    const partial = m ? m[1].trim() : '';
    if (what === 'desc' && partial) return h('div.readme', h('div.writing', AS.icon('spark', 14), 'Claude está escribiendo…'), AS.md(partial));
    return h('div.readme', h('div.writing', AS.icon('spark', 14), what === 'desc' ? 'Claude está leyendo el skill…' : 'Claude está dibujando el diagrama…'), h('div.skeleton', h('i'), h('i'), h('i.short'), h('i'), h('i.short')));
  }

  function needsClaude(skill) {
    const loginNeeded = AS.ai.status === 'login' || skill._errorCode === 'login';
    const missing = AS.ai.status === 'no-cli';
    return h(
      'div.readme',
      h(
        'div.banner.soft',
        AS.icon('spark', 18),
        h('div.banner-text', skill._error ? skill._error : 'Esta ficha aún no está escrita. Claude lee el skill y te lo explica.'),
        loginNeeded ? h('button.btn.small.primary', { onclick: () => AS.app.login() }, 'Iniciar sesión') : null,
        missing ? null : h('button.btn.small.' + (loginNeeded ? 'outline' : 'primary'), { onclick: () => generate(skill, true) }, 'Generar con Claude'),
      ),
      h('h4.plain-title', 'Descripción del autor'),
      h('p.plain', skill.desc || 'Sin descripción.'),
    );
  }

  function descTab(skill) {
    if (AS.hasCard(skill)) {
      const card = skill.card;
      const date = card.at ? new Date(card.at).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
      return h(
        'div.readme',
        AS.md(card.readme, { skillLink: (name) => { const s = AS.findSkill(name); return s && s !== skill ? () => detail.open(s) : null; } }),
        skill.files.length > 1 ? h('details.files', h('summary', AS.plural(skill.files.length, 'archivo', 'archivos') + ' en su carpeta'), h('ul', skill.files.slice(0, 80).map((f) => h('li', f)))) : null,
        h('p.byline', `Escrita por Claude${date ? ' el ' + date : ''} a partir del texto del skill. `, installedText(skill)),
      );
    }
    if (AS.ai.isMaking(skill)) return generating(skill, 'desc');
    return needsClaude(skill);
  }

  function diagramTab(skill) {
    if (AS.ai.isMaking(skill)) return generating(skill, 'diagram');
    if (!AS.hasCard(skill)) return needsClaude(skill);
    const d = skill.card.diagrama;
    if (!d || !d.mermaid) {
      return h('div.readme', h('div.banner.soft', AS.icon('warn', 18), h('div.banner-text', 'Claude no ha dibujado un diagrama para este skill.'), h('button.btn.small.primary', { onclick: () => generate(skill, true) }, 'Volver a generar')));
    }
    const holder = h('div.board-holder', h('div.board-wait', h('div.spinner')));
    // Mounted once the holder is on the page: the notes need real sizes.
    requestAnimationFrame(() =>
      AS.diagram.mount(holder, d).catch((e) => {
        const message = (e && (e.str || e.message)) || String(e);
        if (!retried.has(skill.key) && AS.ai.usable()) {
          retried.add(skill.key);
          generate(skill, true, message);
          return;
        }
        holder.replaceChildren(
          h(
            'div.readme',
            h('div.banner.soft', AS.icon('warn', 18), h('div.banner-text', 'El diagrama que ha escrito Claude no se puede dibujar.'), h('button.btn.small.primary', { onclick: () => generate(skill, true, message) }, 'Volver a generar')),
            h('pre.original', d.mermaid),
          ),
        );
      }),
    );
    return holder;
  }

  function renderBody() {
    if (!detail.skill) return;
    bodyEl.className = 'd-body ' + detail.tab;
    bodyEl.replaceChildren(detail.tab === 'desc' ? descTab(detail.skill) : diagramTab(detail.skill));
  }
  const renderBodySoon = AS.debounce(() => detail.tab === 'desc' && renderBody(), 120);

  function render() {
    const skill = detail.skill;
    if (!skill) return;
    const installed = installedText(skill);
    const tab = (id, label) => h('button', { class: detail.tab === id ? 'on' : '', onclick: () => { detail.tab = id; render(); } }, label);
    tabsEl = h('div.tabs', tab('desc', 'Descripción'), tab('diagram', 'Cómo funciona el skill'));
    bodyEl = h('div.d-body');
    root.replaceChildren(
      h(
        'div.d-top',
        h('button.backlink', { onclick: () => detail.close() }, AS.icon('back', 17), 'Archivador'),
        h(
          'div.d-head',
          h('span.tile.big', AS.cube(40)),
          h('div.d-titles', h('h1', AS.titleOf(skill)), h('div.d-labels', labels(skill))),
          h('span.spacer'),
          skill.unfiled ? h('button.btn.primary', { onclick: () => archive(skill) }, AS.icon('inbox', 16), 'Guardar en mi carpeta') : installed ? h('span.installed', AS.icon('check', 16), installed) : h('span.not-installed', 'No instalado'),
          h('button.iconbtn', { title: 'Más', onclick: (e) => moreMenu(e.currentTarget, skill) }, AS.icon('dots')),
        ),
        tabsEl,
      ),
      bodyEl,
    );
    renderBody();
  }

  detail.open = (skill) => {
    root = document.getElementById('detail');
    detail.skill = skill;
    detail.tab = 'desc';
    skill._error = '';
    AS.home.show(false);
    root.classList.remove('hidden');
    render();
    // First visit: Claude writes the card straight away.
    if (!AS.hasCard(skill) && !AS.ai.isMaking(skill) && AS.ai.usable()) generate(skill, false);
  };

  detail.close = () => {
    if (!detail.skill) return;
    detail.skill = null;
    document.querySelectorAll('.hovercard').forEach((c) => c.remove());
    root.classList.add('hidden');
    root.replaceChildren();
    AS.home.show(true);
    AS.home.render();
  };

  detail.refresh = () => detail.skill && render();

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && detail.skill && !document.querySelector('.backdrop, .menu')) detail.close();
  });
})();
