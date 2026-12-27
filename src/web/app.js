// Skills web app · start-up and the few actions several views share.
(function () {
  const AS = window.AS;
  const h = AS.h;

  const app = (AS.app = {});

  /** Reads the folders again and redraws. False when they could not be read. */
  app.rescan = async () => {
    const openId = AS.detail.skill && AS.detail.skill.id;
    const tab = AS.detail.tab;
    let read = true;
    try {
      await AS.scan();
    } catch (e) {
      read = false;
      AS.toast('No se han podido leer las carpetas: ' + (e.message || e));
    }
    AS.home.render();
    AS.mirror.refresh();
    AS.systems.refresh();
    AS.tasks.refresh();
    if (openId) {
      const again = AS.data.skills.find((s) => s.id === openId);
      if (again) {
        AS.detail.skill = again;
        AS.detail.tab = tab;
        AS.detail.refresh();
      } else AS.detail.close();
    }
    app.summarize();
    return read;
  };

  /** What there was, to tell later what is new. */
  const inventory = () => new Map(AS.data.skills.map((s) => [s.key, s.hash]));

  /** Says what has changed since `before`; each new or changed skill can be opened from there. False if nothing. */
  function announce(before) {
    const now = inventory();
    const fresh = AS.data.skills.filter((s) => !before.has(s.key));
    const changed = AS.data.skills.filter((s) => before.has(s.key) && before.get(s.key) !== s.hash);
    const gone = [...before.keys()].filter((k) => !now.has(k)).length;
    const line = (list, one, many) =>
      list.length
        ? h(
            'div',
            AS.plural(list.length, one, many) + ': ',
            list.slice(0, 3).map((s, i) => [i ? ', ' : '', h('button.toast-link', { title: 'Abrir', onclick: () => open(s.key) }, AS.titleOf(s))]),
            list.length > 3 ? ` y ${list.length - 3} más` : '',
          )
        : null;
    const open = (key) => {
      const skill = AS.data.skills.find((s) => s.key === key);
      document.querySelectorAll('.toast').forEach((t) => t.remove());
      if (skill) AS.detail.open(skill);
    };
    const lines = [line(fresh, 'skill nuevo', 'skills nuevos'), line(changed, 'skill modificado', 'skills modificados'), gone ? h('div', AS.plural(gone, 'skill ya no está', 'skills ya no están')) : null];
    if (!lines.some(Boolean)) return false;
    AS.toast(lines, 9000);
    return true;
  }

  /** The person asks: the folders are read right now, and the answer always says what was found. */
  app.reload = async () => {
    if (app.reloading || !AS.hasFolders()) return;
    app.reloading = true;
    AS.home.refreshStatus();
    app.cloudTasks(true); // takes a few seconds more: it follows on its own
    const before = inventory();
    const started = Date.now();
    try {
      // A look already under way may have passed by before the last change: wait for it and look again.
      while (app.checking || AS.data.scanning) await pause(80);
      lastCheck = Date.now();
      const read = await app.rescan();
      await pause(500 - (Date.now() - started)); // long enough to see it happen
      const n = AS.data.skills.length;
      if (!read) return; // the failure is already on screen
      if (!before.size) AS.toast(`${AS.plural(n, 'skill leído', 'skills leídos')}.`);
      else if (!announce(before)) AS.toast(`Sin cambios: ${AS.plural(n, 'skill', 'skills')} al día.`);
    } finally {
      app.reloading = false;
      AS.home.refreshStatus();
    }
  };
  const pause = (ms) => new Promise((r) => setTimeout(r, Math.max(0, ms)));

  /** Summaries in the background, when the account works and the user wants them. */
  app.summarize = async () => {
    if (!AS.ai.usable() || !AS.data.skills.length) return;
    if (AS.state.autoSummaries) await AS.ai.summarizeMissing();
    if (AS.state.autoSummaries) await AS.ai.classifyLoose();
    app.prepare();
  };

  /**
   * Gets every skill and every system ready before you open it: Claude writes what is missing
   * in the background, two at a time, after the summaries. What you open goes first.
   */
  // A task leans on many skills, and any of them may change several times a day: in the background it is
  // explained again once a day at most. Opening it brings it up to date there and then.
  const outdated = (task) => !AS.hasPipeline(task) || (!AS.hasPipeline(task, true) && Date.now() - new Date(task.card.at) > 864e5);
  const gaveUp = new Set(); // not again in this session: a card that failed once
  app.prepare = async () => {
    const ai = AS.ai;
    if (ai.working.prepare || !AS.state.autoCards || !ai.usable()) return;
    const todo = () => [
      ...AS.data.tasks.filter((t) => t.state !== 'done' && outdated(t) && !gaveUp.has(t.key + t.hash)).map((t) => ['task', t.key]),
      ...AS.data.skills.filter((s) => !AS.hasCard(s) && !gaveUp.has(s.key)).map((s) => ['skill', s.key]),
      ...AS.data.skills.filter((s) => AS.hasCard(s) && !AS.hasDiagram(s) && !gaveUp.has(s.key)).map((s) => ['diagram', s.key]),
      ...AS.data.systems.filter((y) => !AS.hasSystemCard(y) && !gaveUp.has(y.key)).map((y) => ['system', y.key]),
    ];
    const jobs = todo();
    if (!jobs.length) return;
    const work = (ai.working.prepare = { total: jobs.length, done: 0, stopped: false });
    ai.changed();
    const worker = async () => {
      while (jobs.length && !work.stopped && AS.state.autoCards) {
        const [kind, key] = jobs.shift();
        // Looked up again each time: the folders may have been read anew meanwhile.
        const it = kind === 'task' ? AS.data.tasks.find((t) => t.key === key) : kind === 'system' ? AS.data.systems.find((y) => y.key === key) : AS.data.skills.find((s) => s.key === key);
        try {
          if (it && kind === 'task' && outdated(it)) await ai.makePipeline(it);
          if (it && kind === 'skill' && !AS.hasCard(it)) await ai.makeCard(it);
          if (it && kind === 'diagram' && AS.hasCard(it) && !AS.hasDiagram(it)) await ai.makeDiagram(it);
          if (it && kind === 'system' && !AS.hasSystemCard(it)) await ai.makeSystem(it);
        } catch (e) {
          // No account or no quota left: stop here and leave the rest for the next look.
          if (['login', 'no-cli', 'limit', 'model'].includes(e.code)) work.stopped = true;
          else gaveUp.add(kind === 'task' && it ? key + it.hash : key);
        }
        work.done++;
        ai.changed();
      }
    };
    await Promise.all([worker(), worker()]);
    const stopped = work.stopped;
    ai.working.prepare = null;
    ai.changed();
    AS.settings.refresh();
    // Skills that arrived while this ran.
    if (!stopped && AS.state.autoCards && todo().length) app.prepare();
  };

  app.addFolder = async (appId) => {
    if (await AS.settings.addFolder(appId)) await app.reload();
  };

  /**
   * Signs in to Claude without leaving the app: Claude Code does it out of sight and the
   * browser is all the user sees. `terminal` does it in the Terminal instead, as a way out.
   */
  app.login = async (terminal) => {
    await AS.ai.check();
    if (AS.ai.status === 'no-cli') {
      AS.toast('Primero instala Claude Code: la app lo usa para hablar con Claude.');
      return;
    }
    if (terminal === true) {
      try {
        await AS.native.call('claude.login', { terminal: true });
        AS.toast('Se ha abierto el Terminal. Inicia sesión allí y vuelve a la app.', 6000);
        app.awaitingLogin = true;
      } catch (e) {
        AS.toast('No se ha podido abrir el Terminal: ' + (e.message || e));
      }
      return;
    }
    if (app.signingIn) return;
    app.signingIn = true;
    let open = true;
    const close = AS.dialog(
      AS.h(
        'div.dialog.mid.login',
        AS.h('div.spinner'),
        AS.h('h3', 'Inicia sesión en Claude'),
        AS.h('p.dialog-text', 'Se ha abierto tu navegador. Entra con tu cuenta de Claude y pulsa «Autorizar»; al terminar, vuelve aquí: esta ventana se cierra sola.'),
        AS.h(
          'div.dialog-actions',
          AS.h('button.btn.ghost', { title: 'Si el navegador te pide pegar un código, hazlo desde el Terminal', onclick: () => { close(); app.login(true); } }, 'Hacerlo en el Terminal'),
          AS.h('button.btn.outline', { onclick: () => close() }, 'Cancelar'),
        ),
      ),
      { onclose: () => { if (open) AS.native.call('claude.login.cancel').catch(() => {}); open = false; } },
    );
    let reply;
    try {
      reply = await AS.native.call('claude.login');
    } catch (e) {
      reply = { ok: false, error: 'failed', detail: e.message || String(e) };
    }
    app.signingIn = false;
    const wasOpen = open;
    open = false;
    if (wasOpen) close();
    if (reply && reply.ok) await app.connect();
    else if (wasOpen && (!reply || reply.error !== 'cancelled')) AS.toast('No se ha completado el inicio de sesión.' + (reply && reply.detail ? ' ' + reply.detail : ''), 6000);
  };

  /** Checks the account with one small real request, then catches up with the summaries. */
  app.connect = async () => {
    const ok = await AS.ai.test();
    AS.home.render();
    AS.settings.refresh();
    if (ok) {
      AS.toast('Claude conectado.');
      app.summarize();
    } else AS.toast(AS.ai.message(AS.ai.status, AS.ai.detail));
    return ok;
  };

  /** The person says whether the app reads the folders it has come across. */
  app.answerFolders = async (found, yes) => {
    const paths = found.map((f) => f.path);
    if (yes) AS.state.folders.claude = [...new Set([...AS.state.folders.claude, ...paths])];
    else AS.state.ignoredFolders = [...new Set([...(AS.state.ignoredFolders || []), ...paths])];
    await AS.saveState();
    if (yes) await app.reload();
    else AS.home.render();
    AS.settings.refresh();
  };

  /**
   * The scheduled tasks that live in the account and not on this Mac. Asking takes a few seconds,
   * so the last answer is kept and asked for again every six hours, or when the person wants.
   */
  app.cloudTasks = async (now) => {
    const known = AS.cache[AS.CLOUD_KEY] || {};
    if (app.readingCloud || !AS.ai.usable() || (!now && Date.now() - (known.at || 0) < 6 * 3600e3)) return;
    app.readingCloud = true;
    AS.tasks.refresh();
    let reply;
    try {
      reply = await AS.native.call('tasks.cloud');
    } catch (e) {
      reply = { ok: false };
    }
    app.readingCloud = false;
    // A failed look keeps what was known, and says so in the list.
    const next = reply.ok ? { at: Date.now(), tasks: reply.tasks, partial: !!reply.partial } : Object.assign({ tasks: [] }, known, { failed: true });
    const changed = JSON.stringify(next.tasks) !== JSON.stringify(known.tasks || []);
    AS.cache[AS.CLOUD_KEY] = next;
    if (reply.ok) await AS.native.call('cache.save', { key: AS.CLOUD_KEY, json: JSON.stringify(next) }).catch(() => {});
    while (AS.data.scanning || app.checking) await pause(80);
    if (changed) await app.rescan();
    else AS.tasks.refresh();
  };

  const redrawSoon = AS.debounce(() => {
    if (AS.detail.skill) return;
    AS.rebuildCategories();
    AS.home.render();
  }, 400);

  async function start() {
    await AS.loadState();
    AS.info = await AS.native.call('app.info').catch(() => ({}));
    try {
      const raw = await AS.native.call('cache.load');
      for (const [key, json] of Object.entries(raw || {})) {
        try {
          AS.cache[key] = JSON.parse(json);
        } catch (e) {
          /* a broken card is simply written again */
        }
      }
    } catch (e) {
      console.warn('cache', e);
    }
    AS.home.render();

    AS.ai.onChange(() => {
      AS.home.refreshStatus();
      redrawSoon();
    });
    AS.native.on('menu', (m) => {
      if (m.action === 'settings') AS.settings.open();
      if (m.action === 'search') AS.home.focusSearch();
      if (m.action === 'refresh') app.reload();
    });
    // Back from the Terminal after signing in: try the account without being asked.
    AS.native.on('app-active', () => {
      if (app.awaitingLogin) {
        app.awaitingLogin = false;
        app.connect();
      }
    });

    // A new version installed while the app is open: the app takes it in without closing.
    AS.native.on('update', (m) => {
      if (m.program) {
        app.restartNeeded = true;
        AS.home.refreshStatus();
        return;
      }
      const d = AS.detail;
      try {
        sessionStorage.setItem('as-resume', JSON.stringify({ view: AS.tasks.shown ? 'tasks' : AS.systems.shown ? 'systems' : AS.mirror.shown ? 'mirror' : '', filter: AS.mirror.filter, task: AS.tasks.task && AS.tasks.task.id, taskTab: AS.tasks.tab, skill: d.skill && d.skill.id, tab: d.tab, systemId: d.systemId }));
      } catch (e) {
        /* it just opens on the front page */
      }
      AS.native.call('claude.cancel.all').catch(() => {}).then(() => AS.native.call('app.reload'));
    });

    AS.ai.check().then(() => AS.home.render());
    if (AS.hasFolders()) await app.rescan();
    else {
      AS.data.scanned = true;
      AS.home.render();
    }
    resume();
    app.cloudTasks();

    // The folders are looked at again by the app itself: every few minutes, and when you come back to it.
    setInterval(() => app.check(), 5 * 60 * 1000);
    AS.native.on('app-active', () => Date.now() - lastCheck > 60 * 1000 && app.check());
  }

  /** Back where you were, after the interface was loaded again. */
  function resume() {
    let at = null;
    try {
      at = JSON.parse(sessionStorage.getItem('as-resume') || 'null');
      sessionStorage.removeItem('as-resume');
    } catch (e) {
      /* nothing to go back to */
    }
    if (!at) return;
    if (at.view === 'systems') AS.systems.open();
    if (at.view === 'mirror') AS.mirror.open(at.filter);
    if (at.view === 'tasks') AS.tasks.open(AS.data.tasks.find((t) => t.id === at.task), at.taskTab);
    const skill = at.skill && AS.data.skills.find((s) => s.id === at.skill);
    if (skill) AS.detail.open(skill, { tab: at.tab, systemId: at.systemId });
  }

  const signature = () =>
    AS.data.tasks.map((t) => [t.id, t.name, t.state, t.hash]).join('|') + '#' + AS.data.suggested.map((f) => f.path + f.count).join('|') + '#' +
    AS.data.skills.map((s) => `${s.key}:${s.hash}:${s.unfiled ? 1 : 0}:${JSON.stringify(s.installed || {})}`).join('|') + '#' + AS.data.systems.map((y) => `${y.key}:${y.hash}`).join('|');
  let lastCheck = Date.now();

  /**
   * Looks at the folders again without being asked. Nothing moves on screen unless a skill,
   * a task or an installed copy has changed; then the lists follow and Claude writes what is new.
   */
  app.check = async () => {
    if (app.checking || AS.data.scanning || !AS.data.scanned || !AS.hasFolders()) return;
    app.checking = true;
    lastCheck = Date.now();
    const before = signature();
    const had = inventory();
    const kept = Object.assign({}, AS.data);
    try {
      await AS.scan();
      if (signature() === before) {
        // The same: what is on screen stays as it is, except when each task last ran.
        const ran = new Map(AS.data.tasks.map((t) => [t.id, t]));
        Object.assign(AS.data, kept);
        for (const t of AS.data.tasks) Object.assign(t, { last: ran.get(t.id).last, next: ran.get(t.id).next });
        AS.tasks.refresh();
      }
      else {
        Object.assign(AS.data, kept);
        await app.rescan();
        if (!app.reloading) announce(had);
      }
    } catch (e) {
      Object.assign(AS.data, kept);
    } finally {
      app.checking = false;
    }
    // Whatever was left unwritten (a limit reached, a failure) gets another try: one tiny
    // request tells whether Claude answers again.
    if (['limit', 'failed'].includes(AS.ai.status)) await AS.ai.test();
    app.cloudTasks();
    app.summarize();
  };

  start();
})();
