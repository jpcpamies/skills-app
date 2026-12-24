// Skills web app · home: title, search, app filter, category chips and the skills.
(function () {
  const AS = window.AS;
  const h = AS.h;

  const home = (AS.home = { query: '', answer: null, built: false });
  let root, input, countEl, titleEl, statusEl, reloadBtn, chipsEl, contentEl, scrollEl, segEl, clearBtn, askBtn;

  // ---------- one skill row ----------

  /** Small marks at the right of a row: where it runs and whether a routine uses it. */
  function marks(skill) {
    const out = [];
    const surface = AS.surfaceOf(skill);
    if (surface === 'code' || surface === 'ambos') out.push(h('span.mark', { title: 'Claude Code' }, AS.icon('code', 16)));
    if (surface === 'cowork' || surface === 'ambos') out.push(h('span.mark', { title: 'Claude Cowork' }, AS.icon('cowork', 16)));
    if (skill.tasks.length) out.push(h('span.mark.sched', { title: 'Programada: ' + skill.tasks.map((t) => t.task.name).join(', ') }, AS.icon('clock', 16)));
    for (const app of skill.apps) if (app !== 'claude') out.push(h('span.app-pill.' + app, AS.APPS[app].label));
    if (AS.catOf(skill).proposed) out.unshift(h('span.mark', { title: 'Categoría propuesta por Claude. Tu carpeta no cambia.' }, AS.icon('spark', 15)));
    return out;
  }

  AS.skillRow = (skill, sub) =>
    h(
      'button.card',
      { onclick: () => AS.detail.open(skill) },
      h('span.tile', AS.cube(26)),
      h('span.card-body', h('span.card-title', AS.titleOf(skill)), h('span.card-sub', { class: AS.hasSummary(skill) || sub ? '' : 'raw' }, sub || AS.summaryOf(skill))),
      h('span.card-marks', marks(skill)),
    );

  // ---------- building the fixed parts ----------

  function build() {
    root = document.getElementById('home');
    input = h('input.search-input', {
      type: 'text',
      placeholder: 'Busca o pregunta: «¿qué uso para YouTube?»',
      spellcheck: false,
      oninput: () => {
        home.query = input.value;
        release();
        if (home.answer && home.answer.question !== input.value.trim()) dropAnswer();
        syncSearchButtons();
        renderListSoon();
      },
      onkeydown: (e) => {
        if (e.key === 'Enter' && input.value.trim()) ask(input.value.trim());
        if (e.key === 'Escape') clearSearch();
      },
    });
    clearBtn = h('button.search-x.hidden', { title: 'Borrar', onclick: clearSearch }, AS.icon('close', 15));
    askBtn = h('button.ask-btn.hidden', { title: 'Preguntar a Claude (Intro)', onclick: () => input.value.trim() && ask(input.value.trim()) }, AS.icon('spark', 15), 'Preguntar');
    segEl = h('div.seg');
    // The app's name, the mirror, the settings and the rest live in the sidebar (side.js).
    titleEl = h('h1');
    countEl = h('span.count');
    statusEl = h('span.status');
    reloadBtn = h('button.reload', { title: 'Vuelve a leer tus carpetas ahora mismo y te dice qué hay de nuevo (⌘R)', onclick: () => AS.app.reload() }, AS.icon('refresh', 15), 'Actualizar');
    chipsEl = h('div.chips');
    contentEl = h('div.content');
    scrollEl = h('div.scroll', { onscroll: spy }, chipsEl, contentEl);
    // The person takes the wheel: the glide stops and the chips follow what is on screen again.
    for (const type of ['wheel', 'touchstart']) scrollEl.addEventListener(type, release, { passive: true });
    scrollEl.addEventListener('mousedown', (e) => e.target === scrollEl && release());
    document.addEventListener('keydown', (e) => /^(Arrow(Up|Down)|Page(Up|Down)|Home|End| )$/.test(e.key) && release());
    new ResizeObserver(() => { fit(); spy(); }).observe(scrollEl);

    root.replaceChildren(
      h(
        'div.top',
        h(
          'div.top-row',
          titleEl,
          countEl,
          h('span.spacer'),
          statusEl,
          reloadBtn,
        ),
        h('div.ask-row', h('label.search', AS.icon('search', 18), input, clearBtn, askBtn), segEl),
      ),
      scrollEl,
    );
    home.built = true;
  }

  function syncSearchButtons() {
    const has = !!input.value.trim();
    clearBtn.classList.toggle('hidden', !has);
    askBtn.classList.toggle('hidden', !has || !!(home.answer && home.answer.question === input.value.trim()));
  }

  function clearSearch() {
    release();
    input.value = '';
    home.query = '';
    dropAnswer();
    syncSearchButtons();
    renderList();
  }

  function dropAnswer() {
    if (home.answer && home.answer.cancel && home.answer.loading) home.answer.cancel();
    home.answer = null;
  }

  home.focusSearch = () => {
    AS.detail.close();
    input && input.focus();
    input && input.select();
  };

  // ---------- header pieces ----------

  function renderSeg() {
    const counts = { all: AS.data.skills.length };
    for (const app of Object.keys(AS.APPS)) counts[app] = AS.data.skills.filter((s) => s.apps.includes(app)).length;
    const item = (id, label) =>
      h(
        'button',
        {
          class: AS.state.filter === id ? 'on' : '',
          onclick: () => {
            AS.state.filter = id;
            AS.saveState();
            AS.rebuildCategories();
            release();
            home.render();
            scrollEl.scrollTop = 0;
          },
        },
        label,
        h('span.seg-n', counts[id]),
      );
    segEl.replaceChildren(item('all', 'Todos'), ...Object.keys(AS.APPS).map((app) => item(app, AS.APPS[app].label)));
  }

  function renderStatus() {
    reloadBtn.classList.toggle('hidden', !AS.hasFolders());
    reloadBtn.classList.toggle('busy', !!AS.app.reloading);
    const w = AS.ai.working;
    if (AS.app.restartNeeded) {
      statusEl.replaceChildren(h('button.pill.busy', { title: 'Hay una versión nueva instalada. La app sigue funcionando; reiníciala cuando te venga bien.', onclick: () => AS.native.call('app.restart') }, AS.icon('refresh', 14), 'Versión nueva · Reiniciar'));
      return;
    }
    if (w.summaries) {
      statusEl.replaceChildren(h('span.pill.busy', AS.icon('spark', 14), `Claude resume tus skills · ${w.summaries.done}/${w.summaries.total}`));
    } else if (w.prepare) {
      statusEl.replaceChildren(h('span.pill.busy', { title: 'Claude lee cada skill y deja escrita su ficha, para que se abra al instante' }, AS.icon('spark', 14), `Claude prepara las fichas · ${w.prepare.done}/${w.prepare.total}`));
    } else if (w.cards > 0) {
      statusEl.replaceChildren(h('span.pill.busy', AS.icon('spark', 14), w.cards === 1 ? 'Claude escribe una ficha' : `Claude escribe ${w.cards} fichas`));
    } else statusEl.replaceChildren();
  }

  function renderCount() {
    const f = AS.state.filter;
    titleEl.textContent = f === 'all' ? 'Todos los skills' : f === 'grokbot' ? 'Habilidades de Grokbot' : 'Skills de ' + AS.APPS[f].label;
    const n = AS.visibleSkills().length;
    const cats = AS.data.categories.filter((c) => c.id !== AS.UNFILED).length;
    countEl.textContent = AS.data.scanned && AS.hasFolders() ? `${AS.plural(n, 'skill', 'skills')} · ${AS.plural(cats, 'categoría', 'categorías')}` : '';
  }

  // ---------- chips ----------

  // The chips are kept as they are while the categories do not change: drawn again on every
  // refresh they would blink, and the list is refreshed often while Claude writes.
  function renderChips(categories) {
    if (home.answer || !categories.length) {
      chipsEl.classList.add('hidden');
      return;
    }
    chipsEl.classList.remove('hidden');
    const sig = categories.map((c) => c.id + '\u0001' + c.label + '\u0001' + c.skills.length).join('\u0002');
    if (sig === chipsSig) return;
    chipsSig = sig;
    marked = null;
    chipsEl.replaceChildren(
      h('button.chip', { 'data-cat': '', onclick: () => jump('') }, 'Todas'),
      ...categories.map((c) => h('button.chip', { 'data-cat': c.id, onclick: () => jump(c.id) }, c.label, h('span.chip-n', c.skills.length))),
    );
  }

  // ---------- moving between categories ----------

  let chipsSig = '';
  let marked = null; // the chip shown as current
  let held = null; // the category just asked for: its chip stays on until the person scrolls
  let glide = null; // the move in progress

  const sectionOf = (id) => (id ? contentEl.querySelector(`[data-section="${CSS.escape(id)}"]`) : null);
  /** Where the list has to be for a category to sit right under the chips. */
  function topOf(id) {
    if (!id) return 0;
    const section = sectionOf(id);
    return section ? Math.max(0, Math.min(section.offsetTop - chipsEl.offsetHeight - 4, scrollEl.scrollHeight - scrollEl.clientHeight)) : null;
  }

  /**
   * Room below the last category so that any of them can reach the top: without it the last
   * ones stop halfway and the chip of another category ends up marked.
   */
  function fit() {
    const sections = contentEl.querySelectorAll('[data-section]');
    const last = sections[sections.length - 1];
    if (!last || home.answer) return void (contentEl.style.paddingBottom = '');
    const end = contentEl.lastElementChild;
    const tail = end.offsetTop + end.offsetHeight - last.offsetTop;
    contentEl.style.paddingBottom = Math.max(60, Math.ceil(scrollEl.clientHeight - chipsEl.offsetHeight - 4 - tail)) + 'px';
  }

  /**
   * Glides to a category. The app moves the list itself, frame by frame, towards where the
   * category is right now: the list may be drawn again on the way and the move still arrives.
   */
  function jump(id) {
    if (topOf(id) == null) return;
    held = id;
    mark(id);
    const from = scrollEl.scrollTop;
    const ms = Math.min(560, 240 + Math.abs(topOf(id) - from) * 0.1);
    const start = performance.now();
    const move = (glide = { id });
    const step = (now) => {
      if (glide !== move) return;
      const to = topOf(id);
      if (to == null) return void (glide = null);
      const t = Math.min(1, (now - start) / ms);
      scrollEl.scrollTop = from + (to - from) * (1 - Math.pow(1 - t, 4));
      if (t < 1) return requestAnimationFrame(step);
      glide = null;
      const name = id && sectionOf(id) && sectionOf(id).querySelector('.sec-name');
      if (name) {
        name.classList.remove('arrived');
        void name.offsetWidth;
        name.classList.add('arrived');
      }
    };
    requestAnimationFrame(step);
  }

  function release() {
    glide = null;
    if (held == null) return;
    held = null;
    spy();
  }

  /** Turns one chip on and brings it into view inside the row of chips. */
  function mark(current) {
    if (current === marked) return;
    marked = current;
    for (const chip of chipsEl.children) {
      const on = chip.dataset.cat === current;
      chip.classList.toggle('on', on);
      if (on) chipsEl.scrollTo({ left: chip.offsetLeft - (chipsEl.clientWidth - chip.offsetWidth) / 2, behavior: 'smooth' });
    }
  }

  /** Marks the chip of the category on screen. */
  function spy() {
    if (chipsEl.classList.contains('hidden')) return;
    chipsEl.classList.toggle('stuck', scrollEl.scrollTop > 4);
    if (held != null) return mark(held);
    const line = scrollEl.scrollTop + chipsEl.offsetHeight + 24;
    let current = '';
    for (const section of contentEl.querySelectorAll('[data-section]')) if (section.offsetTop <= line) current = section.dataset.section;
    if (scrollEl.scrollTop < 3) current = '';
    mark(current);
  }

  // ---------- banners ----------

  function claudeBanner() {
    const s = AS.ai.status;
    if (s === 'no-cli') {
      return h(
        'div.banner',
        AS.icon('spark', 18),
        h('div.banner-text', h('b', 'Falta Claude Code en este Mac.'), ' Skills usa Claude con tu cuenta a través de Claude Code: instálalo e inicia sesión para tener resúmenes, descripciones, diagramas y respuestas.'),
        h('button.btn.small.outline', { onclick: () => AS.native.call('url.open', { url: 'https://code.claude.com/docs/es/setup' }) }, 'Cómo instalarlo'),
        h('button.btn.small.primary', { onclick: () => AS.app.connect() }, 'Comprobar'),
      );
    }
    if (s === 'login') {
      return h(
        'div.banner',
        AS.icon('spark', 18),
        h('div.banner-text', h('b', 'Conecta tu cuenta de Claude.'), ' Con ella Claude resume cada skill, explica cómo funciona y responde a tus preguntas. Se abre tu navegador para que entres con tu cuenta.'),
        h('button.btn.small.outline', { onclick: () => AS.app.connect() }, 'Ya he iniciado sesión'),
        h('button.btn.small.primary', { onclick: () => AS.app.login() }, 'Iniciar sesión'),
      );
    }
    if (s === 'limit' || s === 'model' || s === 'failed') {
      return h('div.banner.soft', AS.icon('warn', 18), h('div.banner-text', AS.ai.message(s, AS.ai.detail)), h('button.btn.small.outline', { onclick: () => AS.app.connect() }, 'Reintentar'));
    }
    return null;
  }

  function unfiledBanner(categories) {
    const cat = categories.find((c) => c.id === AS.UNFILED);
    if (!cat || home.query.trim() || home.answer) return null;
    // Say where they are: «installed» alone does not tell which app has them.
    const rows = AS.mirrorRows().filter((r) => r.status === 'missing');
    const where = [['code', 'Claude Code'], ['cowork', 'Claude Cowork'], ['codex', 'ChatGPT · Codex']]
      .map(([key, label]) => [rows.filter((r) => r[key]).length, label])
      .filter(([n]) => n)
      .map(([n, label]) => `${n} en ${label}`);
    const n = rows.length || cat.skills.length;
    return h(
      'div.banner.soft',
      AS.icon('inbox', 18),
      h(
        'div.banner-text',
        h('b', `${AS.plural(n, 'skill está instalado', 'skills están instalados')} en tu Mac, pero no ${n === 1 ? 'tiene' : 'tienen'} copia en tu carpeta de skills.`),
        where.length ? ` ${where.join(' · ')}.` : '',
      ),
      h('button.btn.small.outline', { onclick: () => AS.mirror.open('missing') }, 'Ver cuáles'),
      h('button.btn.small.primary', { onclick: () => AS.mirror.propose() }, 'Guardarlos…'),
    );
  }

  // ---------- list ----------

  function filtered() {
    const q = AS.norm(home.query.trim());
    if (!q || home.answer) return AS.data.categories;
    const words = q.split(/\s+/);
    return AS.data.categories
      .map((c) => ({
        id: c.id,
        label: c.label,
        skills: c.skills.filter((s) => {
          const hay = AS.norm([s.name, AS.titleOf(s), AS.summaryOf(s), s.desc, c.label].join(' '));
          return words.every((w) => hay.includes(w));
        }),
      }))
      .filter((c) => c.skills.length);
  }

  function section(id, label, skills, note, rowSub) {
    return h(
      'section.lsec',
      { 'data-section': id },
      h('div.sec-head', h('span.sec-name', label), h('span.sec-count', skills.length)),
      note ? h('p.sec-note', note) : null,
      h('div.grid', skills.map((s) => AS.skillRow(s, rowSub && rowSub(s)))),
    );
  }

  function emptyState(icon, title, text, ...actions) {
    return h('div.empty', h('div.empty-art', AS.icon(icon, 44)), h('h2', title), h('p', text), actions.length ? h('div.empty-actions', actions) : null);
  }

  function renderAnswer() {
    const a = home.answer;
    const head = h('div.answer-head', AS.icon('spark', 16), h('span', a.loading ? 'Claude está leyendo tus skills…' : 'Respuesta de Claude'), h('span.spacer'), a.loading ? h('button.btn.small.ghost', { onclick: clearSearch }, 'Cancelar') : null);
    const body = a.error
      ? h('div.answer-error', a.error, a.errorCode === 'login' ? h('div.empty-actions', h('button.btn.small.primary', { onclick: () => AS.app.login() }, 'Iniciar sesión')) : null)
      : a.text
        ? AS.md(a.text, { skillLink: (name) => { const s = AS.findSkill(name); return s ? () => AS.detail.open(s) : null; } })
        : h('div.skeleton', h('i'), h('i'), h('i.short'));
    const out = [h('div.answer', { class: a.loading ? 'loading' : '' }, head, body)];
    if (!a.loading && !a.error) {
      // The skills behind the answer, by app and by work surface.
      const groups = new Map();
      for (const item of a.skills) {
        const s = item.skill;
        for (const app of s.apps) {
          const surface = app === 'claude' ? AS.surfaceOf(s) : '';
          const label = app === 'claude' ? (surface ? AS.SURFACES[surface] : 'Claude') : AS.APPS[app].label;
          const key = app + ':' + surface;
          if (!groups.has(key)) groups.set(key, { label, app, items: [] });
          groups.get(key).items.push(item);
        }
      }
      const order = ['claude:code', 'claude:cowork', 'claude:ambos', 'claude:', 'chatgpt:', 'grokbot:'];
      const sorted = [...groups.entries()].sort((x, y) => order.indexOf(x[0]) - order.indexOf(y[0]));
      for (const [key, g] of sorted) out.push(section('answer-' + key, g.label, g.items.map((i) => i.skill), null, (s) => (g.items.find((i) => i.skill === s) || {}).why));
      if (!a.skills.length) out.push(h('p.sec-note', 'Claude no ha señalado ningún skill concreto para esta pregunta.'));
    }
    return out;
  }

  function renderList() {
    if (!home.built) return;
    const top = scrollEl.scrollTop;
    const categories = filtered();
    renderChips(categories);
    const out = [];
    const banner = claudeBanner();
    if (banner) out.push(banner);

    if (home.answer) {
      out.push(...renderAnswer());
    } else if (!AS.hasFolders()) {
      out.push(
        h(
          'div.empty.welcome',
          h('span.tile.huge', AS.cube(58)),
          h('h2', '¿Dónde guardas tus skills?'),
          h('p', 'Elige la carpeta donde los tienes ordenados: una subcarpeta por categoría y, dentro, una carpeta por skill. La app solo la lee; no cambia nada en ella.'),
          h('div.empty-actions', h('button.btn.primary', { onclick: () => AS.app.addFolder('claude') }, AS.icon('folder', 16), 'Elegir carpeta…')),
          h('p.welcome-note', 'Después podrás añadir, en Ajustes, las carpetas de ChatGPT y de Grokbot.'),
        ),
      );
    } else if (!AS.data.scanned) {
      out.push(h('div.empty', h('div.spinner'), h('p', 'Leyendo tus carpetas…')));
    } else if (!AS.visibleSkills().length) {
      const f = AS.state.filter;
      if (f === 'grokbot') out.push(emptyState('folder', '¿Dónde tienes guardadas tus habilidades para Grokbot?', 'Elige la carpeta donde las guardas. Cada documento o cada carpeta con un SKILL.md cuenta como una habilidad, y Claude la resume igual que un skill.', h('button.btn.primary', { onclick: () => AS.app.addFolder('grokbot') }, 'Elegir carpeta…')));
      else if (f === 'chatgpt') out.push(emptyState('folder', '¿Dónde guardas tus skills de ChatGPT?', 'Elige su carpeta, o crea una carpeta «ChatGPT» dentro de tu carpeta de skills.', h('button.btn.primary', { onclick: () => AS.app.addFolder('chatgpt') }, 'Elegir carpeta…')));
      else out.push(emptyState('folder', 'No hay skills en tus carpetas', 'Revisa en Ajustes qué carpetas lee la app.', h('button.btn.primary', { onclick: () => AS.settings.open('folders') }, 'Abrir ajustes')));
    } else if (!categories.length) {
      out.push(
        emptyState('search', 'Ningún skill coincide con esas palabras', 'Pulsa Intro y Claude buscará por lo que hacen, no por cómo se llaman.', h('button.btn.primary', { onclick: () => ask(input.value.trim()) }, AS.icon('spark', 15), 'Preguntar a Claude')),
      );
    } else {
      const unfiled = unfiledBanner(categories);
      if (unfiled) out.push(unfiled);
      for (const c of categories) out.push(section(c.id, c.label, c.skills, c.id === AS.UNFILED ? 'Instalados en Claude o ChatGPT, pero no guardados en tu carpeta de skills.' : null));
      if (AS.data.missing.length) out.push(h('p.sec-note', 'No encuentro estas carpetas: ' + AS.data.missing.join(', ')));
    }
    contentEl.replaceChildren(...out);
    if (held && !sectionOf(held)) release();
    fit();
    scrollEl.scrollTop = top;
    spy();
  }
  const renderListSoon = AS.debounce(renderList, 90);

  // ---------- asking Claude ----------

  function ask(question) {
    dropAnswer();
    const a = (home.answer = { question, text: '', skills: [], loading: true, error: '' });
    syncSearchButtons();
    release();
    scrollEl.scrollTop = 0;
    renderList();
    const run = AS.ai.ask(question, {
      onText: (t) => {
        if (home.answer !== a) return;
        a.text = t;
        renderListSoon();
      },
    });
    a.cancel = run.cancel;
    run.promise
      .then((res) => {
        a.text = res.text;
        a.skills = res.skills;
      })
      .catch((e) => {
        if (e.code === 'cancelled') return;
        a.error = e.message;
        a.errorCode = e.code;
      })
      .finally(() => {
        a.loading = false;
        if (home.answer === a) renderList();
      });
  }
  home.ask = (q) => {
    input.value = q;
    home.query = q;
    ask(q);
  };

  home.render = () => {
    if (!home.built) build();
    renderSeg();
    renderCount();
    renderStatus();
    renderList();
    if (AS.side) AS.side.render();
  };
  /** From the sidebar: back to the plain list, at one category. */
  home.goCategory = (id) => {
    if (home.query || home.answer) clearSearch();
    requestAnimationFrame(() => jump(id));
  };
  home.refreshStatus = () => home.built && (renderStatus(), 0);
  home.show = (on) => root && root.classList.toggle('hidden', !on);
})();
