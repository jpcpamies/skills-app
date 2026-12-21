// Archivador Skills web app · the diagram board.
// A diagram is a handful of phases, told as cards in a row: Mermaid lays the cards and the arrows
// out, and the board gives them their modelling-clay look. It can be dragged and zoomed.
(function () {
  const AS = window.AS;
  const h = AS.h;

  /** The clay colours, one per card in turn: the body, its shaded edge and the ink on it. */
  const CLAY = [
    { fill: '#b9a4ff', edge: '#8468e6', ink: '#221747' },
    { fill: '#8fc6ff', edge: '#4f8fdc', ink: '#0d2a47' },
    { fill: '#8fe0b0', edge: '#48ac78', ink: '#0d3520' },
    { fill: '#ffc188', edge: '#e58f45', ink: '#45260a' },
    { fill: '#ffa2bd', edge: '#dd6486', ink: '#4a1022' },
    { fill: '#ffdc74', edge: '#d6a724', ink: '#403106' },
  ];
  const TASK = { fill: '#4b4563', edge: '#231f33', ink: '#ffffff' };

  let ready = false;
  function init() {
    if (ready) return;
    window.mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      theme: 'base',
      fontFamily: "ui-rounded, 'SF Pro Rounded', -apple-system, BlinkMacSystemFont, 'Helvetica Neue', Arial, sans-serif",
      themeVariables: { fontSize: '15px', primaryColor: '#cbbcff', primaryBorderColor: '#cbbcff', primaryTextColor: '#2a1f55', lineColor: '#b9b2d6', textColor: '#2a1f55' },
      // The sizes of the text are in app.css (svg[id^="mmd"]): Mermaid measures the cards with them.
      flowchart: { curve: 'basis', htmlLabels: true, padding: 22, nodeSpacing: 52, rankSpacing: 52, wrappingWidth: 184, useMaxWidth: false },
    });
    ready = true;
  }

  const safe = (t) => String(t || '').replace(/[`"*<>\[\]{}|\\]/g, ' ').replace(/\s+/g, ' ').trim();

  /**
   * The phases as Mermaid: one card after another, each with its title and its sentence.
   * More than four go in two rows, read like a text: the first row, then the second.
   */
  function toMermaid(cards) {
    const card = (c) => `${c.id}["\`**${safe(c.title) || ' '}**${c.text ? '\n' + safe(c.text) : ''}\`"]:::${c.cls}`;
    const chain = (list, pad) => list.slice(1).map((c, i) => `${pad}${list[i].id} --> ${c.id}`);
    let lines;
    if (cards.length > 4) {
      const half = Math.ceil(cards.length / 2);
      const row = (name, list) => [`  subgraph ${name}[" "]`, '    direction LR', ...list.map((c) => '    ' + card(c)), ...chain(list, '    '), '  end'];
      lines = ['flowchart TB', ...row('ROW1', cards.slice(0, half)), ...row('ROW2', cards.slice(half)), '  ROW1 --> ROW2'];
    } else {
      lines = ['flowchart LR', ...cards.map((c) => '  ' + card(c)), ...chain(cards, '  ')];
    }
    CLAY.forEach((c, i) => lines.push(`  classDef c${i + 1} fill:${c.fill},stroke:${c.fill},color:${c.ink};`));
    lines.push(`  classDef tarea fill:${TASK.fill},stroke:${TASK.fill},color:${TASK.ink};`);
    return lines.join('\n');
  }

  const NS = 'http://www.w3.org/2000/svg';
  const el = (name, attrs) => {
    const node = document.createElementNS(NS, name);
    for (const [k, v] of Object.entries(attrs || {})) node.setAttribute(k, v);
    return node;
  };

  /**
   * The clay look: a shape pressed by hand (its edge wobbles a little), a soft light from
   * above on the body, a fine grain, a darker lip below and a shadow on the table.
   */
  function clayFilter(id, edge, seed) {
    const f = el('filter', { id, x: '-20%', y: '-25%', width: '140%', height: '175%', 'color-interpolation-filters': 'sRGB' });
    const add = (name, attrs, kids) => {
      const node = el(name, attrs);
      (kids || []).forEach((k) => node.append(k));
      f.append(node);
    };
    // pressed by hand: the outline is not a perfect rectangle
    add('feTurbulence', { type: 'fractalNoise', baseFrequency: 0.011, numOctaves: 2, seed, result: 'wave' });
    add('feDisplacementMap', { in: 'SourceGraphic', in2: 'wave', scale: 13, xChannelSelector: 'R', yChannelSelector: 'G', result: 'shape' });
    add('feColorMatrix', { in: 'shape', values: '0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0', result: 'mask' });
    // the lip: the same shape, lower and darker
    add('feOffset', { in: 'mask', dy: 8, result: 'low' });
    add('feFlood', { 'flood-color': edge, result: 'edgeColor' });
    add('feComposite', { in: 'edgeColor', in2: 'low', operator: 'in', result: 'lip' });
    // the shadow on the table
    add('feGaussianBlur', { in: 'low', stdDeviation: 10, result: 'blur' });
    add('feOffset', { in: 'blur', dy: 10, result: 'far' });
    add('feColorMatrix', { in: 'far', values: '0 0 0 0 0.16  0 0 0 0 0.12  0 0 0 0 0.35  0 0 0 0.3 0', result: 'shadow' });
    // the grain of the clay
    add('feTurbulence', { type: 'fractalNoise', baseFrequency: 0.85, numOctaves: 2, seed: seed + 7, result: 'noise' });
    add('feColorMatrix', { in: 'noise', values: '0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0.9 0 0 0 -0.36', result: 'specks' });
    add('feComposite', { in: 'specks', in2: 'mask', operator: 'in', result: 'grain' });
    // the light: round edges, brighter above and darker below
    add('feGaussianBlur', { in: 'mask', stdDeviation: 9, result: 'bump' });
    add('feDiffuseLighting', { in: 'bump', surfaceScale: 9, diffuseConstant: 1.05, 'lighting-color': '#ffffff', result: 'diffuse' }, [el('feDistantLight', { azimuth: 250, elevation: 62 })]);
    add('feBlend', { in: 'shape', in2: 'diffuse', mode: 'multiply', result: 'lit' });
    add('feComposite', { in: 'lit', in2: 'mask', operator: 'in', result: 'litBody' });
    add('feSpecularLighting', { in: 'bump', surfaceScale: 7, specularConstant: 0.5, specularExponent: 26, 'lighting-color': '#ffffff', result: 'spec' }, [el('feDistantLight', { azimuth: 250, elevation: 52 })]);
    add('feComposite', { in: 'spec', in2: 'mask', operator: 'in', result: 'shine' });
    add('feMerge', {}, [el('feMergeNode', { in: 'shadow' }), el('feMergeNode', { in: 'lip' }), el('feMergeNode', { in: 'litBody' }), el('feMergeNode', { in: 'grain' }), el('feMergeNode', { in: 'shine' })]);
    return f;
  }

  AS.diagram = {
    /**
     * Draws a diagram: `diagrama.fases` is the list of cards ({emoji, titulo, texto}, with an
     * `id` in a system). opts.nodes: {id: {onclick, current, title, label}} for the cards that
     * are skills; opts.subtitle and opts.action dress the board.
     */
    async mount(container, diagrama, opts = {}) {
      init();
      const known = opts.nodes || {};
      const cards = (diagrama.fases || []).map((f, i) => {
        const id = f.id || 'P' + (i + 1);
        const task = id === 'T';
        return { id, cls: task ? 'tarea' : 'c' + ((i % CLAY.length) + 1), clay: task ? TASK : CLAY[i % CLAY.length], emoji: f.emoji || '', title: f.titulo || (known[id] && known[id].label) || (task ? 'Tarea programada' : ''), text: f.texto || '' };
      });
      if (cards.length < 2) throw new Error('El diagrama no tiene fases.');
      const src = toMermaid(cards);
      const id = 'mmd' + AS.uid();
      let svgText;
      try {
        svgText = (await window.mermaid.render(id, src)).svg;
      } finally {
        document.querySelectorAll(`#d${id}, body > #${id}`).forEach((x) => x.remove());
      }

      const stage = h('div.stage.clay', { html: svgText });
      const svg = stage.querySelector('svg');
      const vb = svg.viewBox && svg.viewBox.baseVal;
      const W = vb && vb.width ? vb.width : svg.getBoundingClientRect().width || 800;
      const H = vb && vb.height ? vb.height : 600;
      svg.removeAttribute('style');
      svg.setAttribute('width', W);
      svg.setAttribute('height', H);
      svg.style.overflow = 'visible';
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
      const title = h('div.board-title', h('b', diagrama.titulo || 'Cómo funciona'), h('span', opts.subtitle || `En ${cards.length} fases`));
      const board = h('div.board', stage, title, opts.action ? h('div.board-action', opts.action) : null, controls);
      container.replaceChildren(board);

      const svgRect = svg.getBoundingClientRect();
      const scale = svgRect.width ? W / svgRect.width : 1;
      const nodeOf = (nodeId) => {
        const s = CSS.escape(nodeId);
        return svg.querySelector(`g.node[data-id="${s}"], g.node[id*="flowchart-${s}-"], g.node[id$="-${s}"], g[id="${s}"]`);
      };
      const boxOf = (node) => {
        const r = node.getBoundingClientRect();
        return { x: (r.left - svgRect.left) * scale, y: (r.top - svgRect.top) * scale, w: r.width * scale, h: r.height * scale };
      };

      // ----- the clay: round bodies, a lip and a shadow, fat arrows -----
      const defs = el('defs');
      svg.prepend(defs);
      const filters = new Map();
      const bounds = { x0: -18, y0: -30, x1: W + 18, y1: H + 34 };
      let dragged = 0;
      for (const card of cards) {
        const node = nodeOf(card.id);
        if (!node) continue;
        const box = boxOf(node); // before the filter, which makes the shape look bigger
        const shape = node.querySelector('rect, polygon, path');
        if (shape) {
          shape.setAttribute('rx', 30);
          shape.setAttribute('ry', 30);
          // One filter per card: each has its own wobble, as if made by hand.
          const fid = `clay${filters.size}-${id}`;
          defs.append(clayFilter(fid, card.clay.edge, 3 + filters.size * 11));
          filters.set(card.id, fid);
          shape.setAttribute('filter', `url(#${fid})`);
        }
        // the emoji, as a button of clay stuck on the corner of the card
        if (card.emoji) stage.append(h('div.clay-badge', { style: { left: box.x - 16 + 'px', top: box.y - 26 + 'px' } }, card.emoji));

        const link = known[card.id];
        if (!link) continue;
        if (link.current) {
          stage.append(h('div.node-ring', { style: { left: box.x - 9 + 'px', top: box.y - 9 + 'px', width: box.w + 18 + 'px', height: box.h + 25 + 'px' } }, h('span', 'Este skill')));
          continue;
        }
        node.classList.add('skill-node');
        if (link.title) {
          const tip = el('title');
          tip.textContent = link.title;
          node.prepend(tip);
        }
        node.addEventListener('click', () => dragged < 5 && link.onclick());
      }
      svg.querySelectorAll('marker').forEach((m) => {
        m.setAttribute('markerWidth', 5);
        m.setAttribute('markerHeight', 5);
        m.setAttribute('markerUnits', 'strokeWidth');
      });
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
