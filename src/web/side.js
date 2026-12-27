// Skills web app · the sidebar.
// At the left of every view, with as little as it can: where you are (skills, systems, scheduled tasks, mirror),
// the categories folded away, and one button for Claude, the folders and the settings.
(function () {
  const AS = window.AS;
  const h = AS.h;

  const side = (AS.side = {});
  const root = () => document.getElementById('side');

  /** The view on top, from what each view says about itself. */
  function current() {
    if (AS.tasks && AS.tasks.shown) return 'tasks';
    if (AS.systems && AS.systems.shown) return 'systems';
    if (AS.mirror && AS.mirror.shown) return AS.mirror.filter === 'missing' ? 'unfiled' : 'mirror';
    return 'home';
  }

  function go(where, arg) {
    AS.detail.close();
    if (where !== 'systems') AS.systems.close();
    if (where !== 'mirror') AS.mirror.close();
    if (where !== 'tasks') AS.tasks.close();
    if (where === 'systems') AS.systems.open();
    if (where === 'mirror') AS.mirror.open(arg);
    if (where === 'tasks') AS.tasks.open();
    if (where === 'category') AS.home.goCategory(arg);
    side.render();
  }

  const item = (icon, label, count, active, onclick, title) =>
    h('button.side-item', { class: active ? 'active' : '', onclick, title: title || '' }, icon, h('span.side-label', label), count || count === 0 ? h('span.side-count', count) : null);

  const CLAUDE = { ok: 'Claude conectado', ready: 'Claude conectado', login: 'Iniciar sesión en Claude', 'no-cli': 'Falta Claude Code', limit: 'Límite de uso alcanzado', model: 'Modelo no disponible', failed: 'Claude no responde' };

  /** Everything that is not a place to go lives behind one button: Claude, the folders, the settings. */
  function settingsMenu(anchor) {
    const s = AS.ai.status;
    AS.menu(anchor, [
      { label: CLAUDE[s] || 'Claude', icon: 'spark', onclick: () => (s === 'login' ? AS.app.login() : AS.settings.open('claude')) },
      { label: 'Volver a leer las carpetas', icon: 'refresh', hint: '⌘R', onclick: () => AS.app.reload() },
      'sep',
      { label: 'Abrir ajustes…', icon: 'gear', hint: '⌘,', onclick: () => AS.settings.open() },
    ]);
  }

  side.render = () => {
    const el = root();
    if (!el) return;
    side.apply();
    const here = current();
    const scroll = el.querySelector('.side-scroll');
    const top = scroll ? scroll.scrollTop : 0;
    const categories = AS.data.categories.filter((c) => c.id !== AS.UNFILED);
    const open = !!AS.state.sideCats;
    const s = AS.ai.status;
    // Claude only shows up here when it needs you.
    const warn = s === 'ok' || s === 'ready' || s === 'unknown' ? null : h('span.side-dot.bad', { title: CLAUDE[s] || '' });
    const settings = h('button.side-item', { title: 'Claude, carpetas y ajustes', onclick: () => settingsMenu(settings) }, AS.icon('gear'), h('span.side-label', 'Ajustes'), warn);
    el.replaceChildren(
      h('div.side-top'),
      h('div.brand', h('img.brand-logo', { src: 'logo.png', alt: '' }), 'Skills'),
      h(
        'div.side-scroll',
        item(AS.icon('grid'), 'Todos los skills', null, here === 'home', () => go('home')),
        item(AS.icon('link'), 'Sistemas de skills', null, here === 'systems', () => go('systems'), 'Los skills que trabajan juntos'),
        item(AS.icon('clock'), 'Programadas', null, here === 'tasks', () => go('tasks'), 'Tus tareas programadas de Claude y cómo funciona cada una'),
        item(AS.icon('mirror'), 'Espejo', null, here === 'mirror' || here === 'unfiled', () => go('mirror'), 'Lo instalado en cada plataforma frente a lo guardado en tu repositorio'),
        categories.length
          ? h(
              'button.side-head',
              {
                class: open ? 'open' : '',
                onclick: () => {
                  AS.state.sideCats = !open;
                  AS.saveState();
                  side.render();
                },
              },
              'Categorías',
              AS.icon('chevron', 12),
            )
          : null,
        open ? categories.map((c) => item(AS.icon('folder'), c.label, c.skills.length, false, () => go('category', c.id))) : null,
      ),
      h('div.side-foot', settings),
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
    for (const id of ['home', 'mirror', 'systems', 'tasks', 'detail']) {
      const view = document.getElementById(id);
      if (view) watch.observe(view, { attributes: true, attributeFilter: ['class'] });
    }
    document.body.append(toggleBtn);
    side.render();
  });
})();
