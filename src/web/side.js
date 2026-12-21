// Archivador Skills web app · the sidebar.
// Always on screen, at the left of every view: where you are (skills, systems, mirror), the
// categories of the list, and at the bottom the state of Claude and the settings.
(function () {
  const AS = window.AS;
  const h = AS.h;

  const side = (AS.side = {});
  const root = () => document.getElementById('side');

  /** The view on top, from what each view says about itself. */
  function current() {
    if (AS.systems && AS.systems.shown) return 'systems';
    if (AS.mirror && AS.mirror.shown) return AS.mirror.filter === 'missing' ? 'unfiled' : 'mirror';
    return 'home';
  }

  function go(where, arg) {
    AS.detail.close();
    if (where !== 'systems') AS.systems.close();
    if (where !== 'mirror') AS.mirror.close();
    if (where === 'systems') AS.systems.open();
    if (where === 'mirror') AS.mirror.open(arg);
    if (where === 'category') AS.home.goCategory(arg);
    side.render();
  }

  const item = (icon, label, count, active, onclick, title) =>
    h('button.side-item', { class: active ? 'active' : '', onclick, title: title || '' }, icon, h('span.side-label', label), count || count === 0 ? h('span.side-count', count) : null);

  function claudeItem() {
    const s = AS.ai.status;
    const good = s === 'ok' || s === 'ready';
    const text = { ok: 'Claude conectado', ready: 'Claude conectado', login: 'Iniciar sesión en Claude', 'no-cli': 'Falta Claude Code', limit: 'Límite de uso alcanzado', model: 'Modelo no disponible', failed: 'Claude no responde' }[s] || 'Claude';
    const dot = h('span.side-dot', { class: good ? 'good' : s === 'unknown' ? '' : 'bad' });
    return item(dot, text, null, false, () => (s === 'login' ? AS.app.login() : AS.settings.open('claude')), 'La cuenta con la que Claude lee y explica tus skills');
  }

  side.render = () => {
    const el = root();
    if (!el) return;
    side.apply();
    const here = current();
    const scroll = el.querySelector('.side-scroll');
    const top = scroll ? scroll.scrollTop : 0;
    const unfiled = AS.data.skills.filter((s) => s.unfiled).length;
    const categories = AS.data.categories.filter((c) => c.id !== AS.UNFILED);
    el.replaceChildren(
      h('div.side-top'),
      h('div.brand', AS.cube(24), 'Archivador Skills'),
      h(
        'div.side-scroll',
        item(AS.icon('grid'), 'Skills', AS.data.skills.length || null, here === 'home', () => go('home')),
        item(AS.icon('link'), 'Sistemas de skills', AS.data.systems.length || null, here === 'systems', () => go('systems'), 'Los skills que trabajan juntos'),
        item(AS.icon('mirror'), 'Espejo', null, here === 'mirror', () => go('mirror'), 'Lo instalado en cada plataforma frente a lo guardado en tu repositorio'),
        unfiled ? item(AS.icon('inbox'), 'Sin archivar', unfiled, here === 'unfiled', () => go('mirror', 'missing'), 'Skills instalados que no están en tu carpeta') : null,
        categories.length ? h('div.side-head', 'Categorías') : null,
        categories.map((c) => item(AS.icon('folder'), c.label, c.skills.length, false, () => go('category', c.id))),
      ),
      h(
        'div.side-foot',
        claudeItem(),
        item(AS.icon('refresh'), 'Volver a leer las carpetas', null, false, () => AS.app.rescan(true), '⌘R'),
        item(AS.icon('gear'), 'Ajustes', null, false, () => AS.settings.open(), '⌘,'),
      ),
    );
    el.querySelector('.side-scroll').scrollTop = top;
  };

  /** Folds the sidebar away, or brings it back. The choice is remembered. */
  side.toggle = (hidden) => {
    AS.state.sideHidden = hidden === undefined ? !AS.state.sideHidden : !!hidden;
    AS.saveState();
    side.apply();
  };
  side.apply = () => {
    const off = !!(AS.state && AS.state.sideHidden);
    document.documentElement.classList.toggle('side-off', off);
    if (toggleBtn) toggleBtn.title = (off ? 'Mostrar' : 'Ocultar') + ' la barra lateral (⌥⌘S)';
  };
  // One button, always in the same place beside the window's traffic lights.
  const toggleBtn = h('button.side-toggle', { onclick: () => side.toggle() }, AS.icon('sidebar', 18));
  document.addEventListener('keydown', (e) => {
    if (e.metaKey && e.altKey && e.code === 'KeyS') {
      e.preventDefault();
      side.toggle();
    }
  });

  const soon = AS.debounce(() => side.render(), 60);
  AS.ai.onChange(soon);
  // A view that opens or closes by itself (its own back button) changes what is active here.
  document.addEventListener('DOMContentLoaded', () => {
    const watch = new MutationObserver(soon);
    for (const id of ['home', 'mirror', 'systems', 'detail']) {
      const view = document.getElementById(id);
      if (view) watch.observe(view, { attributes: true, attributeFilter: ['class'] });
    }
    document.body.append(toggleBtn);
    side.render();
  });
})();
