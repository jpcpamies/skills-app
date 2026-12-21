// Archivador Skills web app · systems: every group of skills that work together, in one page.
// A card opens the skill that leads the system, on its «Sistemas de skills» tab.
(function () {
  const AS = window.AS;
  const h = AS.h;

  const systems = (AS.systems = { shown: false });
  const root = () => document.getElementById('systems');

  function open(sys) {
    const lead = sys.direct[0] || sys.members[0];
    AS.detail.open(lead, { tab: 'systems', systemId: sys.id });
  }

  function card(sys) {
    const names = sys.members.slice(0, 4).map((m) => AS.titleOf(m)).join(', ') + (sys.members.length > 4 ? ` y ${sys.members.length - 4} más` : '');
    return h(
      'button.sys-card',
      { onclick: () => open(sys) },
      h('span.sys-icon', AS.icon(sys.task ? 'clock' : 'link', 20)),
      h('span.sys-text', h('span.sys-name', AS.systemName(sys)), h('span.sys-sum', AS.systemSummary(sys)), h('span.sys-members', AS.plural(sys.members.length, 'skill', 'skills') + ' · ' + names)),
      AS.icon('chevron', 16),
    );
  }

  function section(title, note, list) {
    if (!list.length) return null;
    return h('section.lsec', h('div.sec-head', h('span.sec-name', title), h('span.sec-count', list.length)), h('p.sec-note', note), h('div.sys-cards', list.map(card)));
  }

  /** Claude names and explains every system still on the app's own sketch. */
  function explainAll() {
    for (const sys of AS.data.systems) if (!AS.hasSystemCard(sys) && !AS.ai.isMakingSystem(sys)) AS.ai.makeSystem(sys).catch(() => {});
    render();
  }

  function render() {
    if (!systems.shown) return;
    const all = AS.data.systems;
    const pending = all.filter((s) => !AS.hasSystemCard(s));
    const busy = all.filter((s) => AS.ai.isMakingSystem(s)).length;
    const action = busy
      ? h('span.pill.busy', AS.icon('spark', 14), busy === 1 ? 'Claude explica un sistema' : `Claude explica ${busy} sistemas`)
      : pending.length && AS.ai.usable()
        ? h('button.btn.small.outline', { title: 'Claude pone nombre a cada sistema y dibuja cómo se reparten el trabajo sus skills', onclick: explainAll }, AS.icon('spark', 15), pending.length === all.length ? 'Explicar todos con Claude' : `Explicar los ${pending.length} que faltan`)
        : null;
    const body = all.length
      ? [
          section('Con tarea programada', 'Una tarea programada pone en marcha varios skills, uno detrás de otro.', all.filter((s) => s.task)),
          section('Skills que trabajan juntos', 'Skills que se pasan el trabajo o se apoyan unos en otros, sin tarea programada.', all.filter((s) => !s.task)),
        ]
      : h('div.empty', h('div.empty-art', AS.icon('link', 44)), h('h2', 'Aún no hay sistemas'), h('p', 'Aparecen cuando una tarea programada encadena varios skills o cuando tus skills se nombran entre sí.'));
    root().replaceChildren(
      h(
        'div.top.sys-top',
        h('div.top-row', h('h1', 'Sistemas de skills'), h('span.count', all.length ? AS.plural(all.length, 'sistema', 'sistemas') : ''), h('span.spacer'), action),
        h('p.top-note', 'Un skill hace una sola cosa; un sistema son varios trabajando juntos. Abre uno para ver cómo se reparten el trabajo.'),
      ),
      h('div.scroll', h('div.content', body)),
    );
  }

  systems.open = () => {
    systems.shown = true;
    root().classList.remove('hidden');
    render();
  };
  systems.close = () => {
    if (!systems.shown) return;
    systems.shown = false;
    root().classList.add('hidden');
  };
  systems.refresh = render;
  AS.ai.onChange(AS.debounce(render, 150));
})();
