// Archivador Skills web app · diagram: «Cómo funciona el skill».
//
// Claude writes a Mermaid diagram plus a legend and a few notes. This file draws the
// Mermaid on a dotted board you can pan and zoom, colours the phases, and lays the notes
// around it like sticky notes tied to the step they explain.
(function () {
  const AS = window.AS;
  const h = AS.h;

  /** Colours of the classes Claude may give to a node. The legend uses the same ones. */
  const CLASSES = {
    f1: { fill: '#efecff', stroke: '#6d5cf6' },
    f2: { fill: '#e4efff', stroke: '#3b82f6' },
    f3: { fill: '#e3f6ea', stroke: '#1f9d63' },
    f4: { fill: '#fde9d9', stroke: '#e07a2f' },
    f5: { fill: '#ffe6ee', stroke: '#d9477a' },
    f6: { fill: '#e0f5f7', stroke: '#1593a5' },
    io: { fill: '#ffffff', stroke: '#8a8a8e', dash: '5 4' },
    humano: { fill: '#fff4cf', stroke: '#d39a00' },
    ext: { fill: '#f1f1f3', stroke: '#8a8a8e' },
    tarea: { fill: '#2b2b2e', stroke: '#0d0d0d', color: '#ffffff' },
  };
  const TYPE_LABELS = { flowchart: 'Diagrama de flujo', graph: 'Diagrama de flujo', sequence: 'Diagrama de secuencia', state: 'Diagrama de estados', mindmap: 'Mapa mental', journey: 'Recorrido', timeline: 'Línea de tiempo' };

  let ready = false;
  function init() {
    if (ready) return;
    window.mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      theme: 'base',
      fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Helvetica Neue', Arial, sans-serif",
      themeVariables: {
        fontSize: '14px',
        primaryColor: '#ffffff',
        primaryBorderColor: '#c4c4cb',
        primaryTextColor: '#1c1c1e',
        secondaryColor: '#f4f4f6',
        tertiaryColor: '#fafafa',
        lineColor: '#8d8d94',
        textColor: '#1c1c1e',
        clusterBkg: '#fbfbfc',
        clusterBorder: '#dcdce2',
        edgeLabelBackground: '#ffffff',
        noteBkgColor: '#fff4cf',
        noteBorderColor: '#e2c56a',
        actorBkg: '#efecff',
        actorBorder: '#6d5cf6',
        signalColor: '#5f5f66',
        labelBoxBkgColor: '#f4f4f6',
        labelBoxBorderColor: '#c4c4cb',
      },
      flowchart: { curve: 'basis', htmlLabels: true, padding: 14, nodeSpacing: 46, rankSpacing: 54, useMaxWidth: false },
      sequence: { useMaxWidth: false, mirrorActors: false },
      state: { useMaxWidth: false },
      mindmap: { useMaxWidth: false },
    });
    ready = true;
  }

  /** Removes what the app owns (colours, init blocks) and adds the class colours. */
  function prepare(code) {
    let src = String(code)
      .replace(/^\s*%%\{[\s\S]*?\}%%\s*$/gm, '')
      .split('\n')
      .filter((l) => !/^\s*(classDef|style|linkStyle|click)\s/.test(l))
      .join('\n')
      .trim();
    if (/^\s*(flowchart|graph)\b/.test(src)) {
      const defs = Object.entries(CLASSES).map(([name, c]) => `classDef ${name} fill:${c.fill},stroke:${c.stroke},stroke-width:1.5px,color:${c.color || '#1c1c1e'}${c.dash ? ',stroke-dasharray:' + c.dash : ''};`);
      src += '\n' + defs.join('\n');
    }
    return src;
  }

  function swatch(cls) {
    const c = CLASSES[cls];
    if (!c) return h('span.sw.dot');
    return h('span.sw', { style: { background: c.fill, border: `1.5px ${c.dash ? 'dashed' : 'solid'} ${c.stroke}` } });
  }

  /**
   * Draws `diagrama` inside `container`. Resolves when drawn; rejects with the Mermaid
   * error when the code cannot be drawn.
   * `opts.nodes` makes nodes clickable: {nodeId: {onclick, current, title}}; the `current`
   * one gets a ring. `opts.subtitle` replaces the kind of diagram under the title and
   * `opts.action` is an element shown at the top right.
   */
  AS.diagram = {
    async mount(container, diagrama, opts = {}) {
      init();
      const src = prepare(diagrama.mermaid);
      await window.mermaid.parse(src);
      const id = 'mmd' + AS.uid();
      let svgText;
      try {
        svgText = (await window.mermaid.render(id, src)).svg;
      } finally {
        document.querySelectorAll(`#d${id}, body > #${id}`).forEach((el) => el.remove());
      }

      const stage = h('div.stage', { html: svgText });
      const svg = stage.querySelector('svg');
      const vb = svg.viewBox && svg.viewBox.baseVal;
      const W = vb && vb.width ? vb.width : svg.getBoundingClientRect().width || 800;
      const H = vb && vb.height ? vb.height : 600;
      svg.removeAttribute('style');
      svg.setAttribute('width', W);
      svg.setAttribute('height', H);
      stage.style.width = W + 'px';
      stage.style.height = H + 'px';

      const zoomLabel = h('button.zoom-pct', { title: 'Tamaño real', onclick: () => zoomTo(1) }, '100%');
      const controls = h(
        'div.board-controls',
        h('button', { title: 'Alejar', onclick: () => zoomBy(1 / 1.25) }, AS.icon('minus', 16)),
        zoomLabel,
        h('button', { title: 'Acercar', onclick: () => zoomBy(1.25) }, AS.icon('plus', 16)),
        h('span.sep'),
        h('button', { title: 'Ajustar al espacio', onclick: () => fit(true) }, AS.icon('fit', 16)),
      );
      const legend = diagrama.leyenda && diagrama.leyenda.length ? h('div.legend', h('div.legend-title', 'Leyenda'), diagrama.leyenda.map((l) => h('div.legend-row', swatch(l.clase), h('span', l.texto)))) : null;
      const type = (diagrama.tipo || '').toLowerCase().replace(/diagram.*$/, '').trim();
      const title = h('div.board-title', h('b', diagrama.titulo || 'Cómo funciona'), h('span', opts.subtitle || TYPE_LABELS[type] || TYPE_LABELS[(/^\s*(\w+)/.exec(src) || [])[1]] || 'Diagrama'));
      const board = h('div.board', stage, title, legend, opts.action ? h('div.board-action', opts.action) : null, controls);
      container.replaceChildren(board);

      // ----- notes, placed at the side of the step they explain -----
      const NOTE_W = 214, GAP = 56;
      const svgRect = svg.getBoundingClientRect();
      const scale = svgRect.width ? W / svgRect.width : 1;
      const nodeOf = (nodeId) => {
        if (!nodeId || nodeId === '-') return null;
        const safe = CSS.escape(nodeId);
        return svg.querySelector(`g.node[data-id="${safe}"], g.node[id*="flowchart-${safe}-"], g.node[id$="-${safe}"], g[id="${safe}"]`);
      };
      const boxOf = (nodeId) => {
        const el = nodeOf(nodeId);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { x: (r.left - svgRect.left) * scale, y: (r.top - svgRect.top) * scale, w: r.width * scale, h: r.height * scale };
      };

      // ----- nodes that open something (the skills of a system) -----
      let dragged = 0;
      for (const [nodeId, node] of Object.entries(opts.nodes || {})) {
        const el = nodeOf(nodeId);
        if (!el) continue;
        if (node.current) {
          const b = boxOf(nodeId);
          stage.append(h('div.node-ring', { style: { left: b.x - 7 + 'px', top: b.y - 7 + 'px', width: b.w + 14 + 'px', height: b.h + 14 + 'px' } }, h('span', 'Este skill')));
          continue;
        }
        el.classList.add('skill-node');
        if (node.title) {
          const tip = document.createElementNS('http://www.w3.org/2000/svg', 'title');
          tip.textContent = node.title;
          el.prepend(tip);
        }
        el.addEventListener('click', () => dragged < 5 && node.onclick());
      }
      const notes = (diagrama.notas || []).slice(0, 6).map((n, i) => ({ n: i + 1, text: n.texto, box: boxOf(n.nodo) }));
      for (const note of notes) {
        note.el = h('div.note', { style: { width: NOTE_W + 'px', transform: `rotate(${((note.n * 37) % 5) * 0.5 - 1}deg)` } }, h('span.note-n', note.n), note.text);
        stage.append(note.el);
        note.h = note.el.offsetHeight;
      }
      // A wide diagram gets its notes above and below; a tall one, at its sides.
      const wide = W > H * 1.15;
      const bounds = { x0: 0, y0: 0, x1: W, y1: H };
      const wires = [];
      const place = (note, x, y) => {
        note.el.style.left = x + 'px';
        note.el.style.top = y + 'px';
        bounds.x0 = Math.min(bounds.x0, x);
        bounds.y0 = Math.min(bounds.y0, y);
        bounds.x1 = Math.max(bounds.x1, x + NOTE_W);
        bounds.y1 = Math.max(bounds.y1, y + note.h);
      };
      const groups = [[], []];
      for (const note of notes) {
        const c = note.box ? (wide ? note.box.y + note.box.h / 2 < H / 2 : note.box.x + note.box.w / 2 < W / 2) : groups[0].length > groups[1].length;
        groups[c ? 0 : 1].push(note);
      }
      groups.forEach((list, g) => {
        const first = g === 0;
        const along = (n) => (n.box ? (wide ? n.box.x : n.box.y) : 1e9);
        list.sort((p, q) => along(p) - along(q));
        let cursor = 0;
        for (const note of list) {
          if (wide) {
            const wanted = note.box ? note.box.x + note.box.w / 2 - NOTE_W / 2 : cursor;
            const x = Math.max(cursor, Math.max(0, wanted));
            const y = first ? -(GAP + note.h) : H + GAP;
            place(note, x, y);
            cursor = x + NOTE_W + 18;
            if (note.box) wires.push({ vertical: true, from: { x: x + NOTE_W / 2, y: first ? y + note.h : y }, to: { x: note.box.x + note.box.w / 2, y: first ? note.box.y : note.box.y + note.box.h } });
          } else {
            const wanted = note.box ? note.box.y + note.box.h / 2 - note.h / 2 : cursor;
            const y = Math.max(cursor, Math.max(0, wanted));
            const x = first ? -(NOTE_W + GAP) : W + GAP;
            place(note, x, y);
            cursor = y + note.h + 16;
            if (note.box) wires.push({ from: { x: first ? x + NOTE_W : x, y: y + Math.min(note.h / 2, 26) }, to: { x: first ? note.box.x : note.box.x + note.box.w, y: note.box.y + note.box.h / 2 } });
          }
        }
      });
      if (wires.length) {
        const ns = 'http://www.w3.org/2000/svg';
        const overlay = document.createElementNS(ns, 'svg');
        overlay.setAttribute('class', 'wires');
        overlay.setAttribute('width', bounds.x1 - bounds.x0);
        overlay.setAttribute('height', bounds.y1 - bounds.y0);
        overlay.style.left = bounds.x0 + 'px';
        overlay.style.top = bounds.y0 + 'px';
        for (const w of wires) {
          const x1 = w.from.x - bounds.x0, y1 = w.from.y - bounds.y0, x2 = w.to.x - bounds.x0, y2 = w.to.y - bounds.y0;
          const path = document.createElementNS(ns, 'path');
          const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
          path.setAttribute('d', w.vertical ? `M${x1},${y1} C${x1},${my} ${x2},${my} ${x2},${y2}` : `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`);
          overlay.append(path);
          const dot = document.createElementNS(ns, 'circle');
          dot.setAttribute('cx', x2);
          dot.setAttribute('cy', y2);
          dot.setAttribute('r', 4);
          overlay.append(dot);
        }
        stage.prepend(overlay);
      }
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
        view.k = AS.clamp(Math.min((cw - left - right) / bw, (ch - top - bottom) / bh), 0.15, 1.4);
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
        if (e.button !== 0 || e.target.closest('.board-controls, .legend, .board-action')) return;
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
        if (e.target.closest('.board-controls, .legend, .board-action, .skill-node')) return;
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
