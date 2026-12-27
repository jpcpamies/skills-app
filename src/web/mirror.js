// Skills web app · the mirror.
// What each platform has installed against what the user's repository holds, and the proposal to
// create in the repository the record of every installed skill that is missing from it.
(function () {
  const AS = window.AS;
  const h = AS.h;
  const mirror = (AS.mirror = { filter: 'all', shown: false });
  const root = () => document.getElementById('mirror');

  const COLUMNS = [
    ['repo', 'Tu repositorio'],
    ['code', 'Claude Code'],
    ['cowork', 'Claude Cowork'],
    ['codex', 'ChatGPT · Codex'],
    ['grokbot', 'Grokbot'],
  ];
  const FILTERS = [
    ['all', 'Todos'],
    ['missing', 'Faltan en tu repositorio'],
    ['both', 'En los dos sitios'],
    ['repo', 'Solo en tu repositorio'],
  ];
  // Which platform columns can hold a skill of each app: the others stay blank, not «missing».
  const APPLIES = { claude: ['code', 'cowork'], chatgpt: ['codex'], grokbot: ['grokbot'] };

  function cell(row, key) {
    const s = row.skill;
    if (key === 'repo') return row.repo ? h('span.m-yes', { title: s.dir }, AS.icon('check', 15)) : h('span.m-miss', 'Falta');
    if (row[key]) return h('span.m-yes', AS.icon('check', 15));
    return s.apps.some((a) => APPLIES[a].includes(key)) ? h('span.m-no', '—') : null;
  }

  function render() {
    if (!mirror.shown) return;
    const rows = AS.mirrorRows();
    const count = (f) => (f === 'all' ? rows.length : rows.filter((r) => r.status === f).length);
    const missing = count('missing');
    const shown = rows.filter((r) => mirror.filter === 'all' || r.status === mirror.filter);
    const order = { missing: 0, both: 1, repo: 2 };
    shown.sort((a, b) => order[a.status] - order[b.status]);
    const repo = AS.repoRoot();

    // Closed by the user, the notice only comes back when another skill is missing, or under its own filter.
    const pending = AS.hash(AS.data.skills.filter((s) => s.unfiled).map((s) => s.id).sort().join('|'));
    const closed = AS.state.mirrorNotice === pending && mirror.filter !== 'missing';
    const banner = !repo
      ? h('div.banner', AS.icon('folder', 18), h('div.banner-text', h('b', 'Aún no has elegido tu repositorio de skills.'), ' Es la carpeta donde quedará guardado todo.'), h('button.btn.small.primary', { onclick: async () => (await AS.settings.addFolder('claude')) && AS.app.rescan() }, 'Elegir carpeta…'))
      : missing
        ? closed
          ? null
          : h(
            'div.banner',
            AS.icon('inbox', 18),
            h('div.banner-text', h('b', `${AS.plural(missing, 'skill está instalado', 'skills están instalados')} en tu Mac sin copia en tu carpeta de skills.`), ' La columna marcada dice en qué aplicación está cada uno. La app puede crear su carpeta aquí; tú decides cuáles.'),
            h('button.btn.small.primary', { onclick: () => mirror.propose() }, 'Revisar y guardar…'),
            mirror.filter === 'missing' ? null : AS.closer(async () => { AS.state.mirrorNotice = pending; render(); await AS.saveState(); }),
          )
        : h('div.banner.soft', AS.icon('check', 18), h('div.banner-text', h('b', 'Tu repositorio está al día.'), ' Todo lo que tienes instalado está guardado en él.'));

    root().replaceChildren(
      h(
        'div.d-top.m-top',
        h('button.backlink', { onclick: () => mirror.close() }, AS.icon('back', 16), 'Skills'),
        h('div.m-head', h('h1', 'Espejo'), h('p', 'Cada fila es un skill. «Tu repositorio» es tu carpeta de skills; las demás columnas dicen en qué aplicación está instalado.'), repo ? h('p.dialog-path', AS.shortPath(repo), ' · organizado ', AS.repoLayout() === 'plataforma' ? 'por plataforma, superficie y categoría' : 'por categoría') : null),
        h(
          'div.seg.m-seg',
          FILTERS.map(([id, label]) => h('button', { class: mirror.filter === id ? 'on' : '', onclick: () => { mirror.filter = id; render(); } }, label, h('span.seg-n', count(id)))),
        ),
      ),
      h(
        'div.d-body',
        h(
          'div.m-wrap',
          banner,
          h(
            'div.m-table',
            h('div.m-row.m-headrow', h('div', 'Skill'), h('div', 'Categoría'), COLUMNS.map(([, label]) => h('div.m-c', label))),
            shown.map((r) =>
              h(
                'button.m-row',
                { class: r.status, onclick: () => AS.detail.open(r.skill) },
                h('div.m-name', h('span.tile.mini', AS.cube(16)), h('span', AS.titleOf(r.skill))),
                h('div.m-cat', r.repo ? r.skill.catLabel : '—'),
                COLUMNS.map(([key]) => h('div.m-c', cell(r, key))),
              ),
            ),
            shown.length ? null : h('div.m-empty', 'Nada que mostrar con este filtro.'),
          ),
          h('p.set-note', 'Lo instalado se lee de las carpetas de Claude Code, de los skills de tu cuenta que usa Claude Cowork y de Codex. Grokbot lee sus habilidades directamente de la carpeta que le indicaste. «ChatGPT Work» no deja sus skills en el Mac, así que no aparece.'),
        ),
      ),
    );
  }

  mirror.open = (filter) => {
    mirror.filter = filter || 'all';
    mirror.shown = true;
    root().classList.remove('hidden');
    render();
  };
  mirror.close = () => {
    mirror.shown = false;
    root().classList.add('hidden');
  };
  mirror.refresh = render;

  /**
   * The proposal: every installed skill that the repository lacks, with the folder where its record
   * would go. Nothing is created until the user accepts, and only what stays ticked.
   */
  mirror.propose = async () => {
    const pending = AS.data.skills.filter((s) => s.unfiled);
    if (!pending.length) return AS.toast('No falta ningún skill en tu repositorio.');
    if (!AS.repoRoot()) return AS.toast('Primero añade tu carpeta de skills en Ajustes.');

    const picks = new Map(pending.map((s) => [s.id, { on: true, cat: 'sin-clasificar' }]));
    const cats = (app) => [...new Set([...AS.repoCategories(app), ...[...picks.values()].map((p) => p.cat), 'sin-clasificar'])].sort();
    const list = h('div.p-list');
    const okBtn = h('button.btn.primary');
    const note = h('span.p-note');
    let busy = false;

    const draw = () => {
      list.replaceChildren(
        ...pending.map((s) => {
          const p = picks.get(s.id);
          const select = p.typing
            ? h('input.field.p-new', { type: 'text', placeholder: 'categoria-nueva', spellcheck: false, onchange: (e) => { const v = e.target.value.trim().toLowerCase().replace(/[^a-z0-9ñáéíóúü]+/g, '-').replace(/^-|-$/g, ''); p.typing = false; if (v) p.cat = v; draw(); } })
            : h('select.select', { onchange: (e) => { if (e.target.value === '+') p.typing = true; else p.cat = e.target.value; draw(); } }, cats(s.app).map((c) => h('option', { value: c, selected: c === p.cat ? '' : null }, AS.catLabel(c))), h('option', { value: '+' }, 'Categoría nueva…'));
          if (!p.typing) select.value = p.cat;
          const where = [s.installed.code && 'Claude Code', s.installed.cowork && 'Claude Cowork', s.installed.chatgpt && 'Codex'].filter(Boolean).join(' y ');
          return h(
            'div.p-row',
            { class: p.on ? '' : 'off' },
            h('button.switch', { class: p.on ? 'on' : '', onclick: () => { p.on = !p.on; draw(); } }, h('i')),
            h('div.p-text', h('div.p-title', AS.titleOf(s), h('span.p-where', 'Instalado en ' + where)), h('div.p-path', AS.recordPath(s, p.cat).replace(AS.repoRoot() + '/', ''))),
            select,
          );
        }),
      );
      const n = [...picks.values()].filter((p) => p.on).length;
      okBtn.replaceChildren(busy ? 'Creando…' : `Crear ${AS.plural(n, 'carpeta', 'carpetas')}`);
      okBtn.classList.toggle('disabled', !n || busy);
    };

    let close;
    okBtn.onclick = async () => {
      if (!(await AS.allowWrite())) return;
      busy = true;
      draw();
      let made = 0;
      const failed = [];
      for (const s of pending) {
        const p = picks.get(s.id);
        if (!p.on) continue;
        try {
          await AS.createRecord(s, p.cat, false);
          made++;
        } catch (e) {
          failed.push(`${s.name}: ${e.message || e}`);
        }
      }
      close();
      await AS.app.rescan();
      AS.toast(failed.length ? `${AS.plural(made, 'skill guardado', 'skills guardados')}. No se pudo con ${failed.length}: ${failed[0]}` : `${AS.plural(made, 'skill guardado', 'skills guardados')} en tu repositorio.`, failed.length ? 9000 : 4000);
    };
    close = AS.dialog(
      h(
        'div.dialog.wide.propose',
        h('h3', `Guardar en tu repositorio ${AS.plural(pending.length, 'skill instalado', 'skills instalados')}`),
        h('p.dialog-text', 'Los tienes instalados, pero no guardados en tu carpeta. La app crea una carpeta por skill con su copia, en el sitio que ves debajo de cada uno. Lo instalado no se toca. Desmarca los que no quieras y cambia la categoría si no encaja.'),
        list,
        h('div.dialog-actions', note, h('span.spacer'), h('button.btn.ghost', { onclick: () => close() }, 'Cancelar'), okBtn),
      ),
      { sticky: true },
    );
    draw();

    // Claude reads what each one does and proposes its category; the user can still change it.
    if (AS.ai.usable()) {
      note.replaceChildren(AS.icon('spark', 14), ' Claude está proponiendo las categorías…');
      try {
        const proposed = {};
        for (const app of [...new Set(pending.map((s) => s.app))]) Object.assign(proposed, await AS.ai.suggestCategories(pending.filter((s) => s.app === app), AS.repoCategories(app)));
        for (const [id, cat] of Object.entries(proposed)) if (picks.get(id).cat === 'sin-clasificar') picks.get(id).cat = cat;
        note.replaceChildren(AS.icon('spark', 14), ' Categorías propuestas por Claude.');
        draw();
      } catch (e) {
        note.textContent = 'Claude no ha podido proponer categorías: elígelas tú.';
      }
    } else note.textContent = 'Sin Claude conectado: elige tú la categoría de cada uno.';
  };
})();
