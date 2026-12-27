// Skills web app · pipeline: how a scheduled task works, as one vertical document.
// The board of the «construir-pipelines» skill: a line that goes down like a metro line, with the
// steps on the left and, on the right, the skills that do each one. Every skill opens its own page.
(function () {
  const AS = window.AS;
  const h = AS.h;

  const COLOURS = ['blue', 'red', 'green', 'violet'];

  /** The skill behind a reference: one of the task's own (K1…) or, by name, any other in the library. */
  function skillOf(task, ref) {
    const m = /^K(\d+)$/.exec(ref);
    return (m && task.members[m[1] - 1]) || AS.findSkill(ref) || null;
  }

  /** What each skill is called on the board. A reference that leads nowhere has no name to show. */
  const nameOf = (task, ref) => (skillOf(task, ref) || {}).name || (/^K\d+$/.test(ref) ? '' : ref);

  function skillName(task, ref) {
    const skill = skillOf(task, ref);
    if (!skill) return h('div.pl-skill.lost', h('code', nameOf(task, ref)), h('span.pl-tag', { title: 'La tarea lo nombra, pero no está en las carpetas que lee la app' }, 'No está en tus carpetas'));
    return h('button.pl-skill', { title: `Abrir «${AS.titleOf(skill)}»`, onclick: () => AS.detail.open(skill) }, h('code', skill.name), AS.icon('chevron', 14));
  }

  /** «Listo cuando…», whether or not Claude already began the sentence that way. */
  function ready(text) {
    const t = text.replace(/^listo cuando\s+/i, '').replace(/\.$/, '');
    return 'Listo cuando ' + (/^[A-ZÁÉÍÓÚÑ][a-záéíóúñ]*(\s|$)/.test(t) ? t[0].toLowerCase() + t.slice(1) : t) + '.';
  }

  function step(task, s) {
    const skills = s.skills.filter((k) => nameOf(task, k.ref));
    return h(
      'div.pl-step',
      h('i.pl-line'),
      h('div.pl-a', h('h3', s.paso), h('p', s.que), s.listo ? h('p.pl-ok', ready(s.listo)) : null),
      h('div.pl-b', skills.length ? skills.map((k) => h('div.pl-use', skillName(task, k.ref), k.que ? h('p', k.que) : null)) : h('p.pl-none', s.manual || 'Lo hace la propia tarea, sin ningún skill.')),
    );
  }

  /** `p` is what Claude wrote (see ai.makePipeline) or the app's own draft. */
  AS.pipelineBoard = (task, p) => {
    let turn = 0;
    const zones = p.zonas.map((z, i) => {
      const colour = z.aparte ? 'amber' : COLOURS[turn++ % COLOURS.length];
      const next = p.zonas[i + 1];
      // The line stops where the next zone stands apart, and at the end of the board.
      return h(
        'section.pl-zone.' + colour,
        { class: (!i || z.aparte ? 'first ' : '') + (!next || next.aparte ? 'last' : '') },
        h('div.pl-place', h('i.pl-line'), h('h2', z.zona)),
        z.pasos.map((s) => step(task, s)),
      );
    });
    const lead = p.orquestador;
    return h(
      'div.pl',
      p.resumen ? h('p.pl-sum', p.resumen) : null,
      h(
        'div.pl-boss',
        h('div', h('span.pl-cap', 'Cuándo arranca'), h('p', p.arranque || AS.schedule.text(task) || 'Cuando tú la lanzas.')),
        h('div', h('span.pl-cap', 'Quién dirige'), lead && nameOf(task, lead.ref) ? skillName(task, lead.ref) : h('b.pl-self', 'La propia tarea'), h('p', (lead && lead.que) || 'Sigue sus instrucciones de principio a fin.')),
      ),
      h('div.pl-cols', h('span', 'Pasos'), h('span', 'Skills')),
      zones,
      p.notas && p.notas.length ? h('div.pl-notes', p.notas.map((n) => h('p', h('b', n.titulo.replace(/\.$/, '') + '. '), n.texto))) : null,
    );
  };

  /** What the app can draw by itself, before Claude explains the task: its skills, one under another. */
  AS.pipelineDraft = (task) => ({
    resumen: '',
    arranque: '',
    orquestador: task.direct.length === 1 && task.members.length > 1 ? { ref: 'K1', que: 'Lanza los demás skills en orden.' } : null,
    zonas: [
      {
        zona: 'Skills de la tarea',
        pasos: task.members
          .map((m, i) => ({ paso: AS.titleOf(m), que: AS.summaryOf(m), skills: [{ ref: 'K' + (i + 1), que: '' }] }))
          .slice(task.direct.length === 1 && task.members.length > 1 ? 1 : 0),
      },
    ],
  });
})();
