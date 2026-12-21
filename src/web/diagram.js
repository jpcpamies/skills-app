// Archivador Skills web app · the diagram board.
// A diagram is a handful of phases, told as illustrated cards in a row: a flat drawing (see
// drawings.js), a name and one plain sentence each, joined by arrows. More than four go in
// two rows. The board can be dragged and zoomed.
(function () {
  const AS = window.AS;
  const h = AS.h;

  const NAVY = '#213a5c', ORANGE = '#e17c3b';
  /** The measures of a card in app.css, to choose between one row and two before drawing. */
  const CARD = { w: 236, h: 330, gap: 46, rows: 58 };
  const arrow = () => h('div.pro-arrow', { html: `<svg viewBox="0 0 64 24"><path d="M8 12 H44" stroke="${NAVY}" stroke-width="3.5" stroke-linecap="round" fill="none"/><path d="M42 3.5 L57 12 L42 20.5 Z" fill="${ORANGE}"/></svg>` });

  AS.diagram = {
    /**
     * Draws a diagram: `diagrama.fases` is the list of cards ({dibujo, titulo, texto}, with an
     * `id` in a system). opts.nodes: {id: {onclick, current, title, label}} for the cards that
     * are skills; opts.subtitle and opts.action dress the board.
     */
    async mount(container, diagrama, opts = {}) {
      const known = opts.nodes || {};
      const fases = diagrama.fases || [];
      if (fases.length < 2) throw new Error('El diagrama no tiene fases.');
      let dragged = 0;
      let skills = 0;
      // A reference that slipped into a sentence («deja a K1…») is said by the skill's name.
      const say = (t) => String(t || '').replace(/\bK\d+\b/g, (ref) => (known[ref] && known[ref].label ? '«' + known[ref].label + '»' : ref));
      const cards = fases.map((f, i) => {
        const task = f.id === 'T';
        const link = known[f.id];
        const open = link && !link.current;
        // In a system each card is a skill (or the routine that starts it); in a skill, a phase.
        const step = task ? 'Arranque' : f.id ? 'Skill ' + ++skills : 'Fase ' + (i + 1);
        return h(
          'div.pro-card' + (task ? '.task' : '') + (link && link.current ? '.current' : '') + (open ? '.skill-node' : ''),
          { title: open ? link.title || null : null, onclick: open ? () => dragged < 5 && link.onclick() : null },
          link && link.current ? h('span.pro-tag', 'Este skill') : null,
          h('div.pro-art', { html: AS.drawings.svg(f.dibujo) }),
          h('div.pro-step', step),
          h('h3', f.titulo || (link && link.label) || (task ? 'Tarea programada' : '')),
          f.texto ? h('p', say(f.texto)) : null,
        );
      });
      // More than four may go in two rows, read like a text: the first row, then the second.
      // Whichever leaves the cards bigger in the space there is.
      const n = cards.length, split = Math.ceil(n / 2);
      const room = { w: Math.max(container.clientWidth - 80, 320), h: Math.max(container.clientHeight - 120, 240) };
      const size = (perRow, lines) => Math.min(room.w / (perRow * CARD.w + (perRow - 1) * CARD.gap + 28), room.h / (lines * CARD.h + (lines - 1) * CARD.rows + 50));
      const half = n > 4 && size(split, 2) > size(n, 1) ? split : n;
      const row = (list) => h('div.pro-row', list.flatMap((card, i) => (i ? [arrow(), card] : [card])));
      const rows = [row(cards.slice(0, half))];
      if (half < cards.length) rows.push(row(cards.slice(half)));
      const stage = h('div.stage.pro', rows);

      const zoomLabel = h('button.zoom-pct', { title: 'Tamaño real', onclick: () => zoomTo(1) }, '100%');
      const controls = h(
        'div.board-controls',
        h('button', { title: 'Alejar', onclick: () => zoomBy(1 / 1.25) }, AS.icon('minus', 16)),
        zoomLabel,
        h('button', { title: 'Acercar', onclick: () => zoomBy(1.25) }, AS.icon('plus', 16)),
        h('span.sep'),
        h('button', { title: 'Ajustar al espacio', onclick: () => fit(true) }, AS.icon('fit', 16)),
      );
      const title = h('div.board-title', h('b', diagrama.titulo || 'Cómo funciona'), h('span', opts.subtitle || `En ${cards.length} fases`));
      const board = h('div.board.pro', stage, title, opts.action ? h('div.board-action', opts.action) : null, controls);
      container.replaceChildren(board);

      const W = stage.offsetWidth, H = stage.offsetHeight;
      if (rows.length > 1) {
        // From the end of the first row down and back to the start of the second.
        const from = cards[half - 1], to = cards[half];
        const x1 = from.offsetLeft + from.offsetWidth / 2, y1 = from.offsetTop + from.offsetHeight + 8;
        const x2 = to.offsetLeft + to.offsetWidth / 2, y2 = to.offsetTop - 22;
        const mid = (y1 + y2) / 2, q = Math.min(16, Math.abs(x1 - x2) / 2, (y2 - y1) / 2);
        const d = Math.abs(x1 - x2) < 2 ? `M${x1} ${y1} V${y2}` : `M${x1} ${y1} V${mid - q} a${q} ${q} 0 0 1 -${q} ${q} H${x2 + q} a${q} ${q} 0 0 0 -${q} ${q} V${y2}`;
        stage.append(h('div.pro-turn', { html: `<svg width="${W}" height="${H}"><path d="${d}" stroke="${NAVY}" stroke-width="3.5" stroke-linecap="round" fill="none"/><path d="M${x2 - 8.5} ${y2 - 2} L${x2} ${y2 + 13} L${x2 + 8.5} ${y2 - 2} Z" fill="${ORANGE}"/></svg>` }));
      }
      // Room for the «Este skill» label above and the shadows below.
      const bounds = { x0: -14, y0: -24, x1: W + 14, y1: H + 26 };
      const bw = bounds.x1 - bounds.x0, bh = bounds.y1 - bounds.y0;

      // ----- pan and zoom -----
      const view = { x: 0, y: 0, k: 1, touched: false };
      const apply = () => {
        stage.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.k})`;
        const dot = 22 * view.k;
        board.style.backgroundSize = `${dot}px ${dot}px`;
        board.style.backgroundPosition = `${view.x}px ${view.y}px`;
        zoomLabel.textContent = Math.round(view.k * 100) + '%';
      };
      function fit(animate) {
        const cw = board.clientWidth, ch = board.clientHeight;
        if (!cw || !ch) return;
        // Room for the title on top; a little air all around.
        const left = 40, right = 40, top = 84, bottom = 36;
        view.k = AS.clamp(Math.min((cw - left - right) / bw, (ch - top - bottom) / bh), 0.15, 1.15);
        view.x = left + (cw - left - right - bw * view.k) / 2 - bounds.x0 * view.k;
        view.y = top + (ch - top - bottom - bh * view.k) / 2 - bounds.y0 * view.k;
        view.touched = false;
        stage.classList.toggle('smooth', !!animate);
        apply();
      }
      function zoomAt(k, cx, cy) {
        k = AS.clamp(k, 0.15, 4);
        view.x = cx - ((cx - view.x) / view.k) * k;
        view.y = cy - ((cy - view.y) / view.k) * k;
        view.k = k;
        view.touched = true;
        apply();
      }
      function zoomBy(f) {
        stage.classList.add('smooth');
        zoomAt(view.k * f, board.clientWidth / 2, board.clientHeight / 2);
      }
      function zoomTo(k) {
        stage.classList.add('smooth');
        zoomAt(k, board.clientWidth / 2, board.clientHeight / 2);
      }
      board.addEventListener(
        'wheel',
        (e) => {
          e.preventDefault();
          stage.classList.remove('smooth');
          const r = board.getBoundingClientRect();
          if (e.ctrlKey || e.metaKey) zoomAt(view.k * Math.exp(-e.deltaY * 0.012), e.clientX - r.left, e.clientY - r.top);
          else {
            view.x -= e.deltaX;
            view.y -= e.deltaY;
            view.touched = true;
            apply();
          }
        },
        { passive: false },
      );
      let drag = null;
      board.addEventListener('mousedown', (e) => {
        if (e.button !== 0 || e.target.closest('.board-controls, .board-action')) return;
        drag = { x: e.clientX - view.x, y: e.clientY - view.y, x0: e.clientX, y0: e.clientY };
        dragged = 0;
        board.classList.add('grabbing');
        stage.classList.remove('smooth');
      });
      const move = (e) => {
        if (!drag) return;
        dragged = Math.max(dragged, Math.abs(e.clientX - drag.x0) + Math.abs(e.clientY - drag.y0));
        view.x = e.clientX - drag.x;
        view.y = e.clientY - drag.y;
        view.touched = true;
        apply();
      };
      const up = () => {
        drag = null;
        board.classList.remove('grabbing');
      };
      window.addEventListener('mousemove', move);
      window.addEventListener('mouseup', up);
      board.addEventListener('dblclick', (e) => {
        if (e.target.closest('.board-controls, .board-action, .skill-node')) return;
        const r = board.getBoundingClientRect();
        stage.classList.add('smooth');
        zoomAt(view.k * 1.5, e.clientX - r.left, e.clientY - r.top);
      });
      const observer = new ResizeObserver(() => !view.touched && fit(false));
      observer.observe(board);
      fit(false);
      // Clean up the window listeners when the board leaves the page.
      const gone = new MutationObserver(() => {
        if (!board.isConnected) {
          window.removeEventListener('mousemove', move);
          window.removeEventListener('mouseup', up);
          observer.disconnect();
          gone.disconnect();
        }
      });
      gone.observe(document.body, { childList: true, subtree: true });
      return { fit };
    },
  };
})();
