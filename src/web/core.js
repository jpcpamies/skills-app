// Archivador Skills web app · core: native bridge, saved settings and small helpers.
// Everything hangs from the global `AS`.
(function () {
  const AS = (window.AS = {});

  // ---------- helpers ----------

  /** Tiny element builder: h('div.row', {onclick}, child, …). */
  AS.h = function h(spec, props, ...kids) {
    const [tag, ...classes] = spec.split('.');
    const el = document.createElement(tag || 'div');
    if (classes.length) el.className = classes.join(' ');
    if (props && (typeof props !== 'object' || props instanceof Node || Array.isArray(props))) {
      kids.unshift(props);
      props = null;
    }
    for (const [k, v] of Object.entries(props || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'class') el.className += ' ' + v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k === 'html') el.innerHTML = v;
      else if (k in el && k !== 'list') el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    const add = (kid) => {
      if (kid === null || kid === undefined || kid === false) return;
      if (Array.isArray(kid)) kid.forEach(add);
      else el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
    };
    kids.forEach(add);
    return el;
  };
  const h = AS.h;

  AS.clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  AS.uid = () => Math.random().toString(36).slice(2, 10);

  /** Lowercase, no accents: how text is compared when filtering. */
  AS.norm = (s) =>
    String(s || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

  /** Short stable fingerprint of a text (cyrb53): tells when a skill has changed. */
  AS.hash = (str) => {
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
  };

  AS.debounce = (fn, ms) => {
    let t;
    return (...a) => {
      clearTimeout(t);
      t = setTimeout(() => fn(...a), ms);
    };
  };

  /** «desarrollo-con-goal» → «Desarrollo con goal». */
  AS.humanize = (slug) => {
    const s = String(slug || '').replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' ').trim();
    return s ? s[0].toUpperCase() + s.slice(1) : '';
  };

  AS.plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);

  /** Inline SVG icons (stroke, 20 px grid). */
  const ICONS = {
    search: '<circle cx="9" cy="9" r="5.5"/><path d="m13.2 13.2 3.6 3.6"/>',
    plus: '<path d="M10 4v12M4 10h12"/>',
    minus: '<path d="M4 10h12"/>',
    fit: '<path d="M3.5 7.5v-4h4M16.5 7.5v-4h-4M3.5 12.5v4h4M16.5 12.5v4h-4"/>',
    dots: '<circle cx="4.5" cy="10" r="1.2" fill="currentColor" stroke="none"/><circle cx="10" cy="10" r="1.2" fill="currentColor" stroke="none"/><circle cx="15.5" cy="10" r="1.2" fill="currentColor" stroke="none"/>',
    folder: '<path d="M2.8 6.2c0-.9.7-1.6 1.6-1.6h3.1l1.6 1.8h6.5c.9 0 1.6.7 1.6 1.6v6c0 .9-.7 1.6-1.6 1.6H4.4c-.9 0-1.6-.7-1.6-1.6z"/>',
    check: '<path d="m4.5 10.5 3.6 3.6 7.4-8"/>',
    chevron: '<path d="m7.5 5 5 5-5 5"/>',
    back: '<path d="M16 10H4.5M9 5 4 10l5 5"/>',
    close: '<path d="m5 5 10 10M15 5 5 15"/>',
    gear: '<circle cx="10" cy="10" r="2.4"/><path d="M10 2.6v2M10 15.4v2M2.6 10h2M15.4 10h2M4.8 4.8l1.4 1.4M13.8 13.8l1.4 1.4M4.8 15.2l1.4-1.4M13.8 6.2l1.4-1.4"/>',
    refresh: '<path d="M16 10a6 6 0 0 1-10.4 4.1M4 10a6 6 0 0 1 10.4-4.1"/><path d="M14.6 2.8v3.4h-3.4M5.4 17.2v-3.4h3.4"/>',
    // The marks the Claude desktop app uses for its two work surfaces and for scheduled tasks.
    code: '<path d="m6.5 6.5-3.5 3.5 3.5 3.5M13.5 6.5 17 10l-3.5 3.5M11.3 4.8 8.7 15.2"/>',
    cowork: '<path d="M9.6 15.6H7.2l-3 1.6.6-2.9A6.3 6.3 0 1 1 16.2 9"/><circle cx="14" cy="13.6" r="2.3"/><path d="m15.7 15.3 1.7 1.7"/>',
    clock: '<circle cx="10" cy="10" r="7"/><path d="M10 6v4.2l2.8 1.6"/>',
    external: '<path d="M8 5H5.5c-.8 0-1.5.7-1.5 1.5v8c0 .8.7 1.5 1.5 1.5h8c.8 0 1.5-.7 1.5-1.5V12M11 4h5v5M16 4l-7 7"/>',
    copy: '<rect x="7" y="7" width="9.5" height="9.5" rx="2"/><path d="M4.5 13V5.5c0-.6.4-1 1-1H13"/>',
    spark: '<path d="M10 3.2 11.5 8l4.8 1.5-4.8 1.5L10 15.8 8.5 11 3.7 9.5 8.5 8z"/>',
    warn: '<path d="M10 3.5 17.2 16H2.8z"/><path d="M10 8.4v3.6M10 14.1v.2"/>',
    doc: '<path d="M5.5 2.8h6l3.5 3.5v9.9c0 .6-.4 1-1 1h-8.5c-.6 0-1-.4-1-1V3.8c0-.6.4-1 1-1z"/><path d="M11.3 2.9v3.6h3.6"/>',
    inbox: '<path d="M3.2 11.2 5.4 4.6c.2-.5.6-.8 1.1-.8h7c.5 0 .9.3 1.1.8l2.2 6.6v3.4c0 .7-.5 1.2-1.2 1.2H4.4c-.7 0-1.2-.5-1.2-1.2z"/><path d="M3.4 11.2h3.8l.9 1.8h3.8l.9-1.8h3.8"/>',
    link: '<path d="M8.6 11.4a3 3 0 0 0 4.2 0l2.6-2.6a3 3 0 0 0-4.2-4.2l-.9.9M11.4 8.6a3 3 0 0 0-4.2 0l-2.6 2.6a3 3 0 0 0 4.2 4.2l.9-.9"/>',
    stop: '<rect x="5.5" y="5.5" width="9" height="9" rx="2" fill="currentColor" stroke="none"/>',
    arrowUp: '<path d="M10 15.5v-11M5.5 9 10 4.5 14.5 9"/>',
    sidebar: '<rect x="2.8" y="4" width="14.4" height="12" rx="2.6"/><path d="M7.6 4.2v11.6"/>',
    grid: '<rect x="3.2" y="3.2" width="5.6" height="5.6" rx="1.4"/><rect x="11.2" y="3.2" width="5.6" height="5.6" rx="1.4"/><rect x="3.2" y="11.2" width="5.6" height="5.6" rx="1.4"/><rect x="11.2" y="11.2" width="5.6" height="5.6" rx="1.4"/>',
    mirror: '<path d="M10 2.8v14.4" stroke-dasharray="2 2.4"/><path d="M7.2 5.6 3 14.4h4.2zM12.8 5.6 17 14.4h-4.2z"/>',
  };
  AS.icon = (name, size = 18) =>
    h('span.ic', {
      html: `<svg width="${size}" height="${size}" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ''}</svg>`,
    });

  /** The skill tile: always the same small cube. */
  AS.cube = (size = 26) =>
    h('span.ic', {
      html: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none">
        <path d="M12 2.6 20.2 7.3 12 12 3.8 7.3Z" fill="#F6A04D"/>
        <path d="M12 2.6 20.2 7.3 16.1 9.65 7.9 4.95Z" fill="#EF7B45"/>
        <path d="M3.8 7.3 12 12v4.7L3.8 12Z" fill="#F7CF4A"/>
        <path d="M3.8 12 12 16.7v4.7L3.8 16.7Z" fill="#C8B8F8"/>
        <path d="M20.2 7.3 12 12v4.7l8.2-4.7Z" fill="#E9604E"/>
        <path d="M20.2 12 12 16.7v4.7l8.2-4.7Z" fill="#7D64EA"/>
      </svg>`,
    });

  /** The mark of the app: the same building brick as its icon. */
  AS.brick = (size = 26) =>
    h('span.ic', {
      html: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none">
        <path d="M4 9.2 12 13.2v6.6L4 15.8Z" fill="#8B7BF5"/>
        <path d="M12 13.2 20 9.2v6.6l-8 4Z" fill="#4F55EE"/>
        <path d="M12 5.2 20 9.2 12 13.2 4 9.2Z" fill="#B4A5FF"/>
        <ellipse cx="12" cy="7.2" rx="2.5" ry="1.25" fill="#7E6FF2"/><rect x="9.5" y="5.9" width="5" height="1.3" fill="#7E6FF2"/><ellipse cx="12" cy="5.9" rx="2.5" ry="1.25" fill="#D2C8FF"/><ellipse cx="16" cy="9.2" rx="2.5" ry="1.25" fill="#7E6FF2"/><rect x="13.5" y="7.8999999999999995" width="5" height="1.3" fill="#7E6FF2"/><ellipse cx="16" cy="7.8999999999999995" rx="2.5" ry="1.25" fill="#D2C8FF"/><ellipse cx="8" cy="9.2" rx="2.5" ry="1.25" fill="#7E6FF2"/><rect x="5.5" y="7.8999999999999995" width="5" height="1.3" fill="#7E6FF2"/><ellipse cx="8" cy="7.8999999999999995" rx="2.5" ry="1.25" fill="#D2C8FF"/><ellipse cx="12" cy="11.2" rx="2.5" ry="1.25" fill="#7E6FF2"/><rect x="9.5" y="9.899999999999999" width="5" height="1.3" fill="#7E6FF2"/><ellipse cx="12" cy="9.899999999999999" rx="2.5" ry="1.25" fill="#D2C8FF"/>
        <path d="M4 9.2 12 13.2 20 9.2M12 13.2v6.6" stroke="#fff" stroke-opacity=".9" stroke-width=".75" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>`,
    });

  // ---------- native bridge ----------

  const handler = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.native;
  const listeners = {};
  AS.native = {
    available: !!handler,
    /** Ask the shell for something. Rejects with a Spanish message when it fails. */
    async call(cmd, args) {
      if (handler) return handler.postMessage(Object.assign({ cmd }, args || {}));
      if (AS.mock) return AS.mock.call(cmd, args || {});
      throw new Error('Sin conexión con la app.');
    },
    on(type, fn) {
      (listeners[type] = listeners[type] || []).push(fn);
      return () => (listeners[type] = listeners[type].filter((f) => f !== fn));
    },
    emit(message) {
      (listeners[message.type] || []).slice().forEach((fn) => fn(message));
    },
  };
  window.ASNative = AS.native;

  // ---------- saved settings ----------

  AS.DEFAULTS = {
    folders: { claude: [], chatgpt: [], grokbot: [] },
    exclude: '_to_delete, descatalogados, _descatalogado',
    model: 'claude-sonnet-5-5',
    filter: 'all',
    autoSummaries: true,
    autoCards: true,
    welcomed: false, sideHidden: false, sideCats: false,
    layout: 'auto', // 'auto' | 'plataforma' | 'categoria'
    writeAllowed: [], // repositories where the user let the app create folders
  };
  AS.state = JSON.parse(JSON.stringify(AS.DEFAULTS));

  AS.loadState = async () => {
    try {
      const raw = await AS.native.call('state.load');
      if (raw) {
        const saved = JSON.parse(raw);
        AS.state = Object.assign({}, AS.DEFAULTS, saved, { folders: Object.assign({}, AS.DEFAULTS.folders, saved.folders || {}) });
      }
    } catch (e) {
      console.warn('settings', e);
    }
  };
  AS.saveState = () => AS.native.call('state.save', { json: JSON.stringify(AS.state, null, 2) }).catch((e) => AS.toast('No se han podido guardar los ajustes: ' + e.message));

  // ---------- overlays: toast, menu, dialog, hover card ----------

  const overlays = () => document.getElementById('overlays');

  AS.toast = (text, ms = 3200) => {
    document.querySelectorAll('.toast').forEach((t) => t.remove());
    const el = h('div.toast', text);
    overlays().append(el);
    setTimeout(() => {
      el.classList.add('out');
      setTimeout(() => el.remove(), 320);
    }, ms);
  };

  /** Pop-up menu next to `anchor`. items: {label, icon, onclick, danger, disabled} | 'sep' | {header}. */
  AS.menu = (anchor, items) => {
    const close = () => {
      shield.remove();
      menu.remove();
    };
    const shield = h('div.menu-shield', { onmousedown: close });
    const menu = h(
      'div.menu',
      items.map((it) => {
        if (it === 'sep') return h('div.menu-sep');
        if (it.header) return h('div.menu-header', it.header);
        return h(
          'div.menu-item',
          {
            class: (it.danger ? 'danger ' : '') + (it.disabled ? 'disabled' : ''),
            onclick: () => {
              if (it.disabled) return;
              close();
              it.onclick && it.onclick();
            },
          },
          it.icon ? AS.icon(it.icon, 16) : null,
          h('span.menu-label', it.label),
          it.hint ? h('span.menu-hint', it.hint) : null,
        );
      }),
    );
    overlays().append(shield, menu);
    const r = anchor.getBoundingClientRect();
    const m = menu.getBoundingClientRect();
    let x = r.right - m.width;
    let y = r.bottom + 6;
    if (x < 8) x = 8;
    if (y + m.height > innerHeight - 8) y = Math.max(8, r.top - m.height - 6);
    menu.style.left = x + 'px';
    menu.style.top = y + 'px';
    return close;
  };

  /** Modal dialog. Returns a function that closes it. */
  AS.dialog = (content, opts = {}) => {
    const close = () => {
      backdrop.remove();
      document.removeEventListener('keydown', onKey, true);
      opts.onclose && opts.onclose();
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close();
      }
    };
    const backdrop = h('div.backdrop', { onmousedown: (e) => e.target === backdrop && !opts.sticky && close() }, content);
    overlays().append(backdrop);
    document.addEventListener('keydown', onKey, true);
    return close;
  };

  AS.confirm = (title, text, okLabel = 'Aceptar') =>
    new Promise((resolve) => {
      let close;
      const done = (v) => {
        close();
        resolve(v);
      };
      close = AS.dialog(
        h(
          'div.dialog',
          h('h3', title),
          h('p.dialog-text', text),
          h('div.dialog-actions', h('button.btn.ghost', { onclick: () => done(false) }, 'Cancelar'), h('button.btn.primary', { onclick: () => done(true) }, okLabel)),
        ),
        { sticky: true },
      );
    });

  /** A small card that shows while the pointer is on `anchor` (or on the card itself), and can hold buttons. */
  AS.hoverCard = (anchor, build) => {
    let card, timer;
    const hide = () => {
      timer = setTimeout(() => {
        card && card.remove();
        card = null;
      }, 160);
    };
    const show = () => {
      clearTimeout(timer);
      if (card) return;
      card = h('div.hovercard', { onmouseenter: () => clearTimeout(timer), onmouseleave: hide }, build());
      overlays().append(card);
      const r = anchor.getBoundingClientRect();
      const c = card.getBoundingClientRect();
      let x = AS.clamp(r.left + r.width / 2 - c.width / 2, 10, innerWidth - c.width - 10);
      let y = r.bottom + 8;
      if (y + c.height > innerHeight - 10) y = r.top - c.height - 8;
      card.style.left = x + 'px';
      card.style.top = y + 'px';
    };
    anchor.addEventListener('mouseenter', show);
    anchor.addEventListener('mouseleave', hide);
    anchor.addEventListener('click', (e) => {
      e.stopPropagation();
      show();
    });
  };

  // ---------- Markdown → DOM (text only goes in through textContent) ----------

  function inline(text, opts) {
    const out = [];
    const re = /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(\*[^*\s][^*\n]*\*)|(\[[^\]\n]+\]\((https?:\/\/[^)\s]+)\))/g;
    let last = 0, m;
    while ((m = re.exec(text))) {
      if (m.index > last) out.push(text.slice(last, m.index));
      if (m[1]) {
        const code = m[1].slice(1, -1);
        const skill = opts && opts.skillLink && opts.skillLink(code);
        out.push(skill ? h('button.skill-ref', { onclick: skill }, code) : h('code', code));
      } else if (m[2]) out.push(h('strong', inline(m[2].slice(2, -2), opts)));
      else if (m[3]) out.push(h('em', inline(m[3].slice(1, -1), opts)));
      else if (m[4]) {
        const label = m[4].slice(1, m[4].indexOf(']('));
        const url = m[5];
        out.push(h('a', { href: url, onclick: (e) => { e.preventDefault(); AS.native.call('url.open', { url }); } }, label));
      }
      last = re.lastIndex;
    }
    if (last < text.length) out.push(text.slice(last));
    return out;
  }

  /** Renders the Markdown Claude writes (headings, lists, tables, code, quotes). */
  AS.md = (source, opts) => {
    const root = h('div.md');
    const lines = String(source || '').replace(/\r/g, '').split('\n');
    let i = 0;
    const isBlockStart = (l) => /^(#{1,4}\s|[-*]\s|\d+[.)]\s|>|```|\|)/.test(l.trim());
    while (i < lines.length) {
      const line = lines[i];
      const t = line.trim();
      if (!t) { i++; continue; }
      if (t.startsWith('```')) {
        const buf = [];
        i++;
        while (i < lines.length && !lines[i].trim().startsWith('```')) buf.push(lines[i++]);
        i++;
        root.append(h('pre', h('code', buf.join('\n'))));
        continue;
      }
      const heading = /^(#{1,4})\s+(.*)$/.exec(t);
      if (heading) {
        root.append(h('h' + Math.min(4, heading[1].length), inline(heading[2].replace(/#+$/, '').trim(), opts)));
        i++;
        continue;
      }
      if (/^(-{3,}|\*{3,})$/.test(t)) { root.append(h('hr')); i++; continue; }
      if (t.startsWith('|') && i + 1 < lines.length && /^\|?\s*:?-{2,}/.test(lines[i + 1].trim())) {
        const cells = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
        const head = cells(t);
        i += 2;
        const rows = [];
        while (i < lines.length && lines[i].trim().startsWith('|')) rows.push(cells(lines[i++]));
        root.append(h('table', h('thead', h('tr', head.map((c) => h('th', inline(c, opts))))), h('tbody', rows.map((r) => h('tr', r.map((c) => h('td', inline(c, opts))))))));
        continue;
      }
      if (t.startsWith('>')) {
        const buf = [];
        while (i < lines.length && lines[i].trim().startsWith('>')) buf.push(lines[i++].trim().replace(/^>\s?/, ''));
        root.append(h('blockquote', inline(buf.join(' '), opts)));
        continue;
      }
      const bullet = /^(\s*)([-*]|\d+[.)])\s+(.*)$/.exec(line);
      if (bullet) {
        const ordered = /\d/.test(bullet[2]);
        const list = h(ordered ? 'ol' : 'ul');
        let current = null;
        while (i < lines.length) {
          const m = /^(\s*)([-*]|\d+[.)])\s+(.*)$/.exec(lines[i]);
          if (m && m[1].length < 2) {
            current = h('li', inline(m[3], opts));
            list.append(current);
            i++;
          } else if (m && current) {
            let sub = current.querySelector(':scope > ul');
            if (!sub) current.append((sub = h('ul')));
            sub.append(h('li', inline(m[3], opts)));
            i++;
          } else if (lines[i].trim() && /^\s{2,}/.test(lines[i]) && current) {
            current.append(' ', ...inline(lines[i].trim(), opts));
            i++;
          } else break;
        }
        root.append(list);
        continue;
      }
      const buf = [t];
      i++;
      while (i < lines.length && lines[i].trim() && !isBlockStart(lines[i])) buf.push(lines[i++].trim());
      root.append(h('p', inline(buf.join(' '), opts)));
    }
    return root;
  };
})();
