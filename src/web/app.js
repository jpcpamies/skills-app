// Archivador Skills web app · start-up and the few actions several views share.
(function () {
  const AS = window.AS;

  const app = (AS.app = {});

  /** Reads the folders again and redraws. */
  app.rescan = async (announce) => {
    const openId = AS.detail.skill && AS.detail.skill.id;
    const tab = AS.detail.tab;
    try {
      await AS.scan();
    } catch (e) {
      AS.toast('No se han podido leer las carpetas: ' + (e.message || e));
    }
    AS.home.render();
    AS.mirror.refresh();
    AS.systems.refresh();
    if (openId) {
      const again = AS.data.skills.find((s) => s.id === openId);
      if (again) {
        AS.detail.skill = again;
        AS.detail.tab = tab;
        AS.detail.refresh();
      } else AS.detail.close();
    }
    if (announce) AS.toast(`${AS.plural(AS.data.skills.length, 'skill leído', 'skills leídos')}.`);
    app.summarize();
  };

  /** Summaries in the background, when the account works and the user wants them. */
  app.summarize = () => {
    if (!AS.state.autoSummaries || !AS.ai.usable() || !AS.data.skills.length) return;
    AS.ai.summarizeMissing();
  };

  app.addFolder = async (appId) => {
    if (await AS.settings.addFolder(appId)) await app.rescan(true);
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

  /** Writes the cards of many skills, a few at a time. */
  app.makeAll = async (skills) => {
    AS.toast(`Claude va a escribir ${AS.plural(skills.length, 'ficha', 'fichas')}. Puedes seguir usando la app.`, 5000);
    let failed = 0;
    for (const skill of skills) {
      if (!AS.ai.usable()) break;
      try {
        await AS.ai.makeCard(skill);
      } catch (e) {
        failed++;
        if (['login', 'no-cli', 'limit', 'model'].includes(e.code)) break;
      }
    }
    AS.toast(failed ? 'Fichas terminadas, con algunas sin escribir.' : 'Fichas terminadas.');
  };

  const redrawSoon = AS.debounce(() => {
    if (AS.detail.skill) return;
    AS.rebuildCategories();
    AS.home.render();
  }, 400);

  async function start() {
    await AS.loadState();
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
      if (m.action === 'refresh') app.rescan(true);
    });
    // Back from the Terminal after signing in: try the account without being asked.
    AS.native.on('app-active', () => {
      if (app.awaitingLogin) {
        app.awaitingLogin = false;
        app.connect();
      }
    });

    AS.ai.check().then(() => AS.home.render());
    if (AS.hasFolders()) await app.rescan(false);
    else {
      AS.data.scanned = true;
      AS.home.render();
    }
  }

  start();
})();
