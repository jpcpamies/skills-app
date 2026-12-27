// Skills web app · data: reads the folders and builds the list of skills.
//
// A skill comes from one of three places:
// - the user's own folders, one per app (Claude, ChatGPT, Grokbot), with categories as subfolders;
// - what each app has installed (to mark a skill as installed, and to find the ones
//   that are installed but not filed in the user's folders);
// - scheduled tasks, to mark the skills a routine runs.
//
// Skills seldom work alone: a routine chains several, and a skill hands work to others.
// Those groups are the «systems» (see buildSystems).
(function () {
  const AS = window.AS;

  AS.APPS = {
    claude: { label: 'Claude', noun: 'skills' },
    chatgpt: { label: 'ChatGPT', noun: 'skills' },
    grokbot: { label: 'Grokbot', noun: 'habilidades' },
  };
  AS.SURFACES = { code: 'Claude Code', cowork: 'Claude Cowork', ambos: 'Claude Code y Cowork' };

  const INSTALLED = {
    code: '~/.claude/skills',
    cowork: '~/Library/Application Support/Claude/local-agent-mode-sessions/skills-plugin',
    chatgpt: '~/.codex/skills',
  };
  const SCHEDULED = ['~/.claude/scheduled-tasks', '~/Documents/Claude/Scheduled'];
  const UNFILED = 'Sin archivar';
  // Folder names of the platform/surface/category layout of the user's repository.
  const PLATFORM_DIRS = { claude: /^claude$/i, chatgpt: /^(chatgpt|codex|openai)$/i, grokbot: /^grok(bot)?$/i };
  const SURFACE_DIRS = { 'claude-code': 'code', code: 'code', 'claude-cowork': 'cowork', cowork: 'cowork', compartidos: 'ambos', codex: 'codex', 'chatgpt-work': 'work' };
  const GENERAL = 'General';

  AS.data = { skills: [], categories: [], tasks: [], systems: [], missing: [], suggested: [], scanning: false, scanned: false };
  AS.cache = {};

  const base = (p) => p.slice(p.lastIndexOf('/') + 1);
  const dirOf = (p) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');
  const join = (a, b) => (b ? a.replace(/\/$/, '') + '/' + b : a);

  /** Folder name → label: «youtube-y-video» → «YouTube y vídeo» stays close to what the user typed. */
  AS.catLabel = (name) =>
    AS.humanize(name)
      .replace(/\byoutube\b/gi, 'YouTube')
      .replace(/\bia\b/gi, 'IA')
      .replace(/\bchatgpt\b/gi, 'ChatGPT')
      .replace(/\bmcp\b/gi, 'MCP');

  /** Front matter of a SKILL.md: plain scalars, quoted scalars and folded/literal blocks. */
  AS.parseSkill = (text) => {
    const out = { name: '', description: '', body: text };
    const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
    if (!m) return out;
    out.body = text.slice(m[0].length);
    const lines = m[1].split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const kv = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(lines[i]);
      if (!kv) continue;
      let value = kv[2].trim();
      if (/^[>|][+-]?$/.test(value)) {
        const buf = [];
        while (i + 1 < lines.length && (/^\s+/.test(lines[i + 1]) || !lines[i + 1].trim())) buf.push(lines[++i].trim());
        value = buf.join(value.startsWith('|') ? '\n' : ' ').trim();
      } else {
        while (i + 1 < lines.length && /^\s+\S/.test(lines[i + 1])) value += ' ' + lines[++i].trim();
        if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
      }
      const key = kv[1].toLowerCase();
      if (key === 'name' || key === 'description') out[key] = value.replace(/\s+/g, ' ').trim();
    }
    return out;
  };

  /** An ability that is a plain document (no SKILL.md): title from its first heading. */
  function parseDocument(text, fallbackName) {
    const parsed = AS.parseSkill(text);
    const body = parsed.body;
    const heading = /^#\s+(.+)$/m.exec(body);
    const paragraph = body
      .split(/\n\s*\n/)
      .map((p) => p.trim())
      .find((p) => p && !p.startsWith('#') && !p.startsWith('---') && !p.startsWith('```'));
    return {
      name: parsed.name || fallbackName,
      title: heading ? heading[1].trim() : '',
      description: parsed.description || (paragraph || '').replace(/\s+/g, ' ').slice(0, 420),
    };
  }

  function guessSurface(skill) {
    const text = (skill.desc + '\n' + skill.content.slice(0, 2500)).toLowerCase();
    const tag = /\[(claude code|cowork)\s*·/.exec(text);
    if (tag) return tag[1] === 'cowork' ? 'cowork' : 'code';
    const code = (text.match(/claude code/g) || []).length;
    const cowork = (text.match(/cowork/g) || []).length;
    if (code && cowork) return 'ambos';
    if (code) return 'code';
    if (cowork) return 'cowork';
    if (skill.installed.code && skill.installed.cowork) return 'ambos';
    if (skill.installed.code) return 'code';
    if (skill.installed.cowork) return 'cowork';
    return '';
  }

  function firstSentence(text, max) {
    const clean = String(text || '').replace(/^[>\-"'\s]+/, '').replace(/^\[[^\]]+\]\s*/, '').replace(/\s+/g, ' ').trim();
    const cut = /^(.{40,}?[.!?])\s/.exec(clean + ' ');
    const s = cut ? cut[1] : clean;
    return s.length > max ? s.slice(0, max - 1).replace(/\s+\S*$/, '') + '…' : s;
  }

  // What the views read.
  AS.titleOf = (s) => (s.card && s.card.hash === s.hash && s.card.titulo) || s.docTitle || AS.humanize(s.name);
  AS.summaryOf = (s) => (s.card && s.card.hash === s.hash && s.card.resumen) || firstSentence(s.desc, 150) || 'Sin descripción.';
  AS.surfaceOf = (s) => {
    if (!s.apps.includes('claude')) return '';
    const ai = s.card && s.card.hash === s.hash && s.card.superficie;
    return ai || s.surfaceGuess;
  };
  AS.hasCard = (s) => !!(s.card && s.card.hash === s.hash && s.card.readme);
  /** The diagram in today's form: a few phases. Older ones (a circuit of steps) are drawn again. */
  AS.hasDiagram = (s) => AS.hasCard(s) && !!(s.card.diagrama && s.card.diagrama.v === 3);
  AS.hasSummary = (s) => !!(s.card && s.card.hash === s.hash && s.card.resumen);
  AS.findSkill = (name) => {
    const n = AS.norm(name).replace(/^\//, '');
    return AS.data.skills.find((s) => AS.norm(s.name) === n) || AS.data.skills.find((s) => AS.norm(AS.titleOf(s)) === n);
  };

  AS.cachePut = async (skill, patch) => {
    const card = Object.assign({}, skill.card && skill.card.hash === skill.hash ? skill.card : {}, patch, { hash: skill.hash, name: skill.name, at: new Date().toISOString() });
    skill.card = card;
    AS.cache[skill.key] = card;
    try {
      await AS.native.call('cache.save', { key: skill.key, json: JSON.stringify(card) });
    } catch (e) {
      console.warn('cache', e);
    }
  };

  async function readMany(paths, cap) {
    const out = {};
    for (let i = 0; i < paths.length; i += 40) Object.assign(out, await AS.native.call('fs.read', { paths: paths.slice(i, i + 40), cap: cap || 200000 }));
    return out;
  }

  async function safeTree(root, depth) {
    try {
      return await AS.native.call('fs.tree', { root, depth });
    } catch (e) {
      return { missing: true, entries: [], error: e.message };
    }
  }

  function makeSkill(fields) {
    const s = Object.assign(
      { apps: [fields.app], kind: 'skill', unfiled: false, installed: { code: false, cowork: false, chatgpt: false }, tasks: [], systems: [], files: [], desc: '', content: '', docTitle: '' },
      fields,
    );
    s.id = s.app + ':' + s.main;
    s.key = 'k' + AS.hash(s.id);
    s.hash = AS.hash(s.content);
    s.catLabel = s.category === GENERAL || s.category === UNFILED ? s.category : AS.catLabel(s.category);
    s.card = AS.cache[s.key] || null;
    return s;
  }

  /** Folder names are compared without separators: «_to_delete» also leaves out «to-delete». */
  const plainName = (name) => name.toLowerCase().replace(/[\s_-]+/g, '');

  /** The skills kept in one of the user's folders. */
  async function scanFolder(app, root, excluded) {
    const tree = await safeTree(root, 6);
    if (tree.missing) return { skills: [], missing: true };
    const entries = tree.entries;
    const skip = (rel) => rel.split('/').some((seg) => seg.startsWith('.') || excluded.has(plainName(seg)));
    const skillDirs = entries
      .filter((e) => !e.dir && base(e.rel).toLowerCase() === 'skill.md' && !skip(e.rel))
      .map((e) => dirOf(e.rel))
      .sort((a, b) => a.length - b.length);
    // A skill inside another skill (a bundled copy) is part of the outer one.
    const dirs = [];
    for (const d of skillDirs) if (!dirs.some((p) => p === '' || d.startsWith(p + '/'))) dirs.push(d);

    const found = [];
    for (const d of dirs) {
      const segs = d ? d.split('/') : [];
      let skillApp = app;
      let repoSurface = '';
      let byPlatform = false;
      // The repository may be laid out as platform/surface/category/skill: a top folder named
      // after an assistant holds that assistant's skills, and the next one may name the surface.
      if (app === 'claude' && segs.length > 1) {
        const platform = Object.keys(PLATFORM_DIRS).find((k) => PLATFORM_DIRS[k].test(segs[0]));
        if (platform) {
          skillApp = platform;
          byPlatform = platform === 'claude' || segs.length > 2;
          segs.shift();
        }
      }
      if (segs.length > 1 && SURFACE_DIRS[segs[0].toLowerCase()]) repoSurface = SURFACE_DIRS[segs.shift().toLowerCase()];
      const prefix = d ? d + '/' : '';
      const mainEntry = entries.find((e) => !e.dir && e.rel.toLowerCase() === (prefix + 'skill.md').toLowerCase());
      found.push({
        app: skillApp,
        repoSurface,
        byPlatform,
        name: d ? base(d) : base(root),
        category: segs.length > 1 ? segs[0] : GENERAL,
        dir: join(root, d),
        main: join(root, mainEntry.rel),
        mtime: mainEntry.mtime,
        files: entries.filter((e) => !e.dir && e.rel.startsWith(prefix)).slice(0, 300).map((e) => e.rel.slice(prefix.length)),
      });
    }

    // Grokbot abilities are often plain documents, one per file.
    if (app === 'grokbot') {
      const inSkill = (rel) => dirs.some((p) => p === '' || rel.startsWith(p + '/'));
      for (const e of entries) {
        if (e.dir || skip(e.rel) || inSkill(e.rel) || e.size > 400000) continue;
        const name = base(e.rel);
        if (!/\.(md|markdown|txt)$/i.test(name) || /^(readme|license|changelog|agents|claude)\b/i.test(name)) continue;
        const segs = e.rel.split('/');
        found.push({ app, kind: 'doc', name: name.replace(/\.[^.]+$/, ''), category: segs.length > 1 ? segs[0] : GENERAL, dir: join(root, dirOf(e.rel)), main: join(root, e.rel), mtime: e.mtime, files: [name] });
      }
    }

    const texts = await readMany(found.map((f) => f.main));
    const skills = found
      .filter((f) => texts[f.main] !== undefined)
      .map((f) => {
        const content = texts[f.main];
        if (f.kind === 'doc') {
          const doc = parseDocument(content, f.name);
          return makeSkill(Object.assign(f, { content, desc: doc.description, docTitle: doc.title }));
        }
        const parsed = AS.parseSkill(content);
        return makeSkill(Object.assign(f, { content, desc: parsed.description, name: parsed.name && /^[\w.-]+$/.test(parsed.name) ? parsed.name : f.name }));
      });
    return { skills, missing: false };
  }

  /** What each app has installed: [{where: 'code'|'cowork'|'chatgpt', name, dir, link}]. */
  async function scanInstalled() {
    const out = [];
    const code = await safeTree(INSTALLED.code, 2);
    for (const e of code.entries) {
      if (!e.dir) continue;
      const segs = e.rel.split('/');
      if (segs[0].startsWith('.')) continue;
      if (segs.length === 1 && segs[0] !== 'synced') out.push({ where: 'code', name: segs[0], dir: join(code.root, e.rel), link: e.link || '' });
      // Skills synced from the claude.ai account are the ones Cowork uses.
      if (segs.length === 2 && segs[0] === 'synced') out.push({ where: 'cowork', name: segs[1], dir: join(code.root, e.rel), link: e.link || '' });
    }
    const cowork = await safeTree(INSTALLED.cowork, 3);
    const manifests = cowork.entries.filter((e) => !e.dir && base(e.rel) === 'manifest.json').map((e) => join(cowork.root, e.rel));
    const texts = await readMany(manifests, 400000);
    for (const path of manifests) {
      try {
        for (const s of JSON.parse(texts[path]).skills || []) {
          if (s.creatorType === 'anthropic' || s.enabled === false) continue;
          out.push({ where: 'cowork', name: s.name || s.skillId, dir: join(dirOf(path), 'skills/' + s.skillId), link: '' });
        }
      } catch (e) {
        /* an unreadable manifest only means fewer marks */
      }
    }
    const chatgpt = await safeTree(INSTALLED.chatgpt, 1);
    for (const e of chatgpt.entries) if (e.dir && !e.rel.startsWith('.')) out.push({ where: 'chatgpt', name: e.rel, dir: join(chatgpt.root, e.rel), link: e.link || '' });
    return out;
  }

  /** ISO text or milliseconds, whichever Claude wrote → milliseconds. */
  const stamp = (v) => (v ? new Date(v).getTime() || 0 : 0);

  function makeTask(fields) {
    const t = Object.assign({ name: '', desc: '', text: '', path: '', dir: '', kind: 'code', cloud: false, listed: true, enabled: true, cron: '', fireAt: 0, last: 0, next: 0, members: [], direct: [] }, fields);
    // «done»: it was to run once and it has.
    t.state = t.enabled ? 'on' : t.fireAt && !t.cron && (t.last || t.fireAt < Date.now()) ? 'done' : 'paused';
    if (t.state === 'on' && !t.next) t.next = t.cron ? +(AS.schedule.next(t.cron) || 0) : t.fireAt;
    t.key = 't' + AS.hash('task:' + t.id);
    return t;
  }

  /** The tasks kept in the user's Claude account, as last read (see app.cloudTasks). */
  function cloudTasks() {
    return ((AS.cache[AS.CLOUD_KEY] || {}).tasks || []).map((t) =>
      makeTask({ id: t.id, name: t.title || 'Tarea sin nombre', desc: t.prompt.replace(/\s+/g, ' ').slice(0, 400), text: t.prompt, kind: 'cloud', cloud: true, enabled: t.enabled, cron: t.cron || '', fireAt: stamp(t.fireAt), last: stamp(t.last), next: stamp(t.next) }),
    );
  }

  /**
   * Every scheduled task: its text sits in a folder of its own, and when it runs is in Claude's own
   * list. A folder that Claude no longer lists is a task the user deleted: it is left out.
   */
  async function scanTasks() {
    const schedule = await AS.native.call('tasks.schedule').catch(() => ({ found: false, tasks: [] }));
    const listed = new Map(schedule.tasks.map((t) => [t.id, t]));
    const tasks = [];
    for (const root of SCHEDULED) {
      const tree = await safeTree(root, 2);
      const files = tree.entries.filter((e) => !e.dir && /^[^/]+\/SKILL\.md$/i.test(e.rel)).map((e) => join(tree.root, e.rel));
      const texts = await readMany(files, 60000);
      for (const path of files) {
        const text = texts[path];
        if (text === undefined) continue;
        const parsed = AS.parseSkill(text);
        const id = base(dirOf(path));
        const plan = listed.get(id);
        if (schedule.found && !plan) continue;
        const own = parsed.name && parsed.name !== id ? parsed.name : AS.humanize(id);
        const when = plan ? { kind: plan.kind, enabled: plan.enabled, cron: plan.cron || '', fireAt: stamp(plan.fireAt), last: stamp(plan.last) } : {};
        tasks.push(makeTask(Object.assign({ id, name: (plan && plan.title) || own, desc: parsed.description, text, path, dir: dirOf(path) }, when)));
      }
    }
    return tasks.concat(cloudTasks());
  }

  const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  /**
   * Does `text` say it uses the skill `name`? A bare mention is not enough: skills often
   * name others to say what they do NOT do («NO transcribe (otro-skill)»), so a sentence
   * that negates before the name does not count. Short one-word names («handoff») only
   * count when written as a skill: `handoff`, /handoff or «skill handoff».
   */
  function uses(text, name) {
    const n = escapeRe(name);
    const strong = name.includes('-') && name.length >= 8;
    const re = strong ? new RegExp('(^|[^\\w-])' + n + '($|[^\\w-])', 'i') : new RegExp('(^|\\s)(`|/|[Ss]kill\\s+)' + n + '($|[^\\w-])');
    for (const sentence of text.split(/[.\n;]+/)) {
      const m = re.exec(sentence);
      if (!m) continue;
      const before = sentence.slice(0, m.index);
      if (/(^|[^\wáéíóú])(NO|no es para|no es|nunca|en vez de|tampoco|ni)\s[^.]*$/.test(before)) continue;
      return true;
    }
    return false;
  }

  function linkTasks(skills, tasks) {
    for (const s of skills) s.tasks = [];
    const collator = new Intl.Collator('es', { sensitivity: 'base' });
    for (const task of tasks) {
      const direct = skills.filter((s) => uses(task.text, s.name));
      for (const s of direct) s.tasks.push({ task, via: '' });
      // The skill a task runs may be an orchestrator: the skills it chains are scheduled too.
      for (const lead of direct) {
        if (direct.length > 1 && !/^tarea-programada/.test(lead.name)) continue;
        for (const s of skills) {
          if (s === lead || s.tasks.some((t) => t.task === task)) continue;
          if (s.name.includes('-') && s.name.length >= 8 && uses(lead.content, s.name)) s.tasks.push({ task, via: lead.name });
        }
      }
      // Launched first, chained after: the order in which the app and Claude name them (K1, K2…).
      const chained = skills.filter((s) => !direct.includes(s) && s.tasks.some((t) => t.task === task));
      task.direct = direct.sort((a, b) => collator.compare(a.name, b.name));
      task.members = task.direct.concat(chained.sort((a, b) => collator.compare(a.name, b.name)));
      task.hash = AS.hash([task.text, task.cron, task.fireAt, ...task.members.map((m) => m.name + ':' + m.hash)].join('|'));
      task.card = AS.cache[task.key] || null;
    }
    // A task that already did its one run no longer uses its skills.
    for (const s of skills) s.tasks = s.tasks.filter((t) => t.task.state !== 'done');
  }

  // ---------- systems: the skills that work together ----------

  /** Which other skills each skill names as part of its work: Map(skill → Set(skill)). */
  function linkSkills(skills) {
    const byName = new Map();
    for (const s of skills) byName.set(s.name, (byName.get(s.name) || []).concat(s));
    const links = new Map(skills.map((s) => [s, new Set()]));
    for (const a of skills) {
      const lower = a.content.toLowerCase();
      for (const [name, group] of byName) {
        if (name === a.name || !lower.includes(name.toLowerCase()) || !uses(a.content, name)) continue;
        // The same skill kept for two assistants: the one of this skill's own assistant.
        links.get(a).add(group.find((b) => b.app === a.app) || group[0]);
      }
    }
    return links;
  }

  /**
   * The drawing the app can make by itself, before Claude explains the system: the routine
   * (if any) and its skills, in a row. Skill cards are K1, K2… in the order of `members`;
   * Claude keeps those ids, which is what makes each card open its skill.
   */
  function baseDiagram(system) {
    const { task, members } = system;
    const direct = new Set(system.direct);
    // The ones the routine launches first; six cards at most, as in Claude's drawing.
    const order = members.map((m, i) => ({ m, i })).sort((a, b) => (direct.has(b.m) ? 1 : 0) - (direct.has(a.m) ? 1 : 0)).slice(0, 6);
    const fases = order.map(({ m, i }) => ({ id: 'K' + (i + 1), dibujo: 'piezas', texto: AS.hasSummary(m) ? AS.summaryOf(m) : '' }));
    if (task) fases.unshift({ id: 'T', dibujo: 'reloj', texto: task.name });
    return { v: 3, titulo: system.fallbackName, fases, borrador: true };
  }

  function makeSystem(id, fields) {
    const sys = Object.assign({ id, key: 'y' + AS.hash(id), task: null, direct: [] }, fields);
    const inside = new Set(sys.members);
    sys.edges = [];
    for (const a of sys.members) for (const b of sys.links.get(a)) if (inside.has(b)) sys.edges.push([a, b]);
    delete sys.links;
    sys.hash = AS.hash((sys.task ? sys.task.text : '') + '|' + sys.members.map((m) => m.name + ':' + m.hash).join('|'));
    sys.card = AS.cache[sys.key] || null;
    sys.base = baseDiagram(sys);
    return sys;
  }

  /**
   * Systems come from two places:
   * - a scheduled task and the skills it runs (two or more);
   * - skills outside any routine that name each other (each connected group).
   */
  function buildSystems(skills, tasks) {
    const collator = new Intl.Collator('es', { sensitivity: 'base' });
    const links = linkSkills(skills);
    const systems = [];
    const seen = new Set();
    for (const task of tasks) {
      const members = skills.filter((s) => s.tasks.some((t) => t.task === task));
      const sign = members.map((m) => m.id).sort().join('|');
      if (members.length < 2 || seen.has(sign)) continue;
      seen.add(sign);
      const direct = members.filter((s) => s.tasks.some((t) => t.task === task && !t.via));
      // Launched first, chained after; the drawing reads left to right in that order.
      members.sort((a, b) => direct.includes(b) - direct.includes(a) || collator.compare(a.name, b.name));
      systems.push(makeSystem('task:' + task.id, { kind: 'task', task, members, direct, links, fallbackName: task.name }));
    }

    // Outside the routines. Skills that name each other both ways are the core of a system;
    // every other skill joins the core most of its links go to. Plain connected groups do
    // not work here: a few skills (a tone guide, a maintenance helper) are named by half
    // the library and would tie everything into one blob.
    const around = new Map(skills.map((s) => [s, new Set()]));
    const mutual = new Map(skills.map((s) => [s, new Set()]));
    for (const a of skills) {
      for (const b of links.get(a)) {
        around.get(a).add(b);
        around.get(b).add(a);
        if (links.get(b).has(a)) mutual.get(a).add(b);
      }
    }
    const home = new Map();
    const groups = [];
    const spread = (start, net, allowed) => {
      const group = [];
      const queue = [start];
      home.set(start, group);
      while (queue.length) {
        const s = queue.shift();
        group.push(s);
        for (const n of net.get(s)) if (!home.has(n) && allowed(n)) home.set(n, group), queue.push(n);
      }
      return group;
    };
    for (const s of skills) if (!home.has(s) && mutual.get(s).size) groups.push(spread(s, mutual, () => true));
    const loose = skills.filter((s) => !home.has(s) && around.get(s).size).sort((a, b) => around.get(b).size - around.get(a).size);
    for (const s of loose) {
      const tally = new Map();
      for (const n of around.get(s)) if (home.has(n)) tally.set(home.get(n), (tally.get(home.get(n)) || 0) + 1);
      const best = [...tally].sort((a, b) => b[1] - a[1])[0];
      if (best && (best[1] >= 2 || around.get(s).size === 1)) best[0].push(s), home.set(s, best[0]);
    }
    // What is left and still tied to something forms its own small groups.
    for (const s of loose) if (!home.has(s) && [...around.get(s)].some((n) => !home.has(n))) groups.push(spread(s, around, (n) => !home.has(n)));

    for (const group of groups) {
      if (group.length < 2 || systems.some((sys) => group.every((m) => sys.members.includes(m)))) continue;
      const inside = (m) => [...around.get(m)].filter((n) => group.includes(n)).length;
      // The one the others hang from goes first and lends its name.
      group.sort((a, b) => inside(b) - inside(a) || collator.compare(a.name, b.name));
      const id = 'group:' + group.map((m) => m.id).sort().join('|');
      systems.push(makeSystem(id, { kind: 'group', members: group, links, fallbackName: `${AS.titleOf(group[0])} y ${group.length - 1} más` }));
    }

    for (const s of skills) s.systems = systems.filter((sys) => sys.members.includes(s));
    return systems;
  }

  AS.systemName = (sys) => (sys.card && sys.card.hash === sys.hash && sys.card.nombre) || sys.fallbackName;
  AS.systemSummary = (sys) =>
    (sys.card && sys.card.hash === sys.hash && sys.card.resumen) ||
    (sys.task ? `La tarea programada «${sys.task.name}» pone en marcha ${AS.plural(sys.members.length, 'skill', 'skills')}.` : `${AS.plural(sys.members.length, 'skill', 'skills')} que se nombran entre sí.`);
  AS.hasSystemCard = (sys) => !!(sys.card && sys.card.hash === sys.hash && sys.card.diagrama && sys.card.diagrama.v === 3);
  /** Keeps what Claude wrote about a system or a scheduled task. */
  AS.systemPut = async (sys, patch) => {
    const card = Object.assign({}, patch, { hash: sys.hash, id: sys.id, at: new Date().toISOString() });
    sys.card = card;
    AS.cache[sys.key] = card;
    try {
      await AS.native.call('cache.save', { key: sys.key, json: JSON.stringify(card) });
    } catch (e) {
      console.warn('cache', e);
    }
  };

  /** A task's pipeline is written; `fresh` also asks that neither the task nor its skills changed since. */
  AS.hasPipeline = (task, fresh) => !!(task.card && task.card.pipeline && task.card.pipeline.v === 1 && (!fresh || task.card.hash === task.hash));
  AS.CLOUD_KEY = 'tareas-nube';

  /** Reads everything again. Views call this and then render from AS.data. */
  AS.scan = async () => {
    if (AS.data.scanning) return;
    AS.data.scanning = true;
    try {
      const excluded = new Set(AS.state.exclude.split(',').map(plainName).filter(Boolean));
      const skills = [];
      const missing = [];
      for (const app of Object.keys(AS.APPS)) {
        for (const root of AS.state.folders[app] || []) {
          const result = await scanFolder(app, root, excluded);
          if (result.missing) missing.push(root);
          skills.push(...result.skills);
        }
      }
      // The same skill reached through two folders counts once, and so does an identical copy kept in both.
      const seen = new Set();
      const unique = skills.filter((s) => {
        const copy = [s.app, s.name, s.hash].join(':');
        if (seen.has(s.id) || seen.has(copy)) return false;
        seen.add(s.id).add(copy);
        return true;
      });

      const installed = await scanInstalled();
      const extraPaths = [];
      const extras = [];
      for (const item of installed) {
        const homeApp = item.where === 'chatgpt' ? 'chatgpt' : 'claude';
        const match =
          unique.find((s) => item.link && s.dir === item.link) ||
          unique.find((s) => s.app === homeApp && s.name === item.name) ||
          unique.find((s) => s.name === item.name);
        if (match) {
          match.installed[item.where] = true;
          if (!match.apps.includes(homeApp)) match.apps.push(homeApp);
          continue;
        }
        const again = extras.find((x) => x.app === homeApp && x.name === item.name);
        if (again) {
          again.installed[item.where] = true;
          continue;
        }
        const main = join(item.dir, 'SKILL.md');
        extraPaths.push(main);
        extras.push({ app: homeApp, name: item.name, category: UNFILED, dir: item.dir, main, unfiled: true, installed: { code: item.where === 'code', cowork: item.where === 'cowork', chatgpt: item.where === 'chatgpt' } });
      }
      const extraTexts = await readMany(extraPaths);
      for (const x of extras) {
        const content = extraTexts[x.main];
        if (content === undefined) continue;
        const parsed = AS.parseSkill(content);
        unique.push(makeSkill(Object.assign(x, { content, desc: parsed.description, files: ['SKILL.md'] })));
      }

      AS.data.suggested = (await AS.native.call('folders.suggest').catch(() => [])) || [];

      const tasks = await scanTasks();
      linkTasks(unique, tasks);
      for (const s of unique) s.surfaceGuess = s.apps.includes('claude') ? guessSurface(s) : '';

      const collator = new Intl.Collator('es', { sensitivity: 'base' });
      unique.sort((a, b) => collator.compare(AS.titleOf(a), AS.titleOf(b)));
      AS.data.skills = unique;
      AS.data.tasks = tasks;
      AS.data.systems = buildSystems(unique, tasks);
      AS.data.missing = missing;
      AS.data.scanned = true;
      AS.rebuildCategories();
    } finally {
      AS.data.scanning = false;
    }
  };

  /** A skill that sits loose in its folder, with no category folder above it. */
  AS.isLoose = (s) => s.category === GENERAL && !s.unfiled;
  /**
   * The category a skill is listed under: its folder or, when it sits loose, the one Claude
   * proposed. The proposal lives in the app's own notes: the user's folders are never changed.
   */
  AS.catOf = (s) => {
    const proposed = AS.isLoose(s) && s.card && s.card.hash === s.hash && s.card.categoria;
    return proposed ? { id: proposed, label: AS.catLabel(proposed), proposed: true } : { id: s.category, label: s.catLabel, proposed: false };
  };

  /** Categories of the skills the current filter shows, in the order they are listed. */
  AS.rebuildCategories = () => {
    const collator = new Intl.Collator('es', { sensitivity: 'base' });
    const order = (c) => (c === UNFILED ? 3 : c === GENERAL ? 2 : 1);
    const map = new Map();
    for (const s of AS.visibleSkills()) {
      const cat = AS.catOf(s);
      if (!map.has(cat.id)) map.set(cat.id, { id: cat.id, label: cat.label, skills: [] });
      map.get(cat.id).skills.push(s);
    }
    AS.data.categories = [...map.values()].sort((a, b) => order(a.id) - order(b.id) || collator.compare(a.label, b.label));
    for (const c of AS.data.categories) c.skills.sort((a, b) => collator.compare(AS.titleOf(a), AS.titleOf(b)));
  };

  AS.visibleSkills = () => {
    const f = AS.state.filter;
    return f === 'all' ? AS.data.skills : AS.data.skills.filter((s) => s.apps.includes(f));
  };

  AS.UNFILED = UNFILED;

  // ---------- the repository: where the user keeps everything ----------

  /** The user's own skills folder: the first one added for Claude. */
  AS.repoRoot = () => AS.state.folders.claude[0] || '';

  /**
   * How new records are filed: 'plataforma' (platform/surface/category/skill) or 'categoria'
   * (category/skill, the older shape). Chosen in Settings; otherwise whatever the folder already uses,
   * and by platform when it is still empty.
   */
  AS.repoLayout = () => {
    if (AS.state.layout === 'plataforma' || AS.state.layout === 'categoria') return AS.state.layout;
    const filed = AS.data.skills.filter((s) => !s.unfiled && s.dir.startsWith(AS.repoRoot() + '/'));
    return !filed.length || filed.some((s) => s.byPlatform) ? 'plataforma' : 'categoria';
  };

  /** Surface folder of an installed skill, from where it is installed. */
  AS.surfaceDir = (skill) => {
    if (skill.app === 'chatgpt') return 'codex';
    if (skill.app !== 'claude') return '';
    const i = skill.installed;
    return i.code && i.cowork ? 'compartidos' : i.cowork ? 'claude-cowork' : 'claude-code';
  };

  const cleanSeg = (s) => String(s || '').replace(/[\/\\:]+/g, '-').trim();

  /** Where the record of an installed skill would be created, for a category. */
  AS.recordPath = (skill, category) => {
    const root = AS.repoRoot();
    if (!root) return '';
    const cat = cleanSeg(category) || 'sin-clasificar';
    if (AS.repoLayout() === 'plataforma') return [root, skill.app, AS.surfaceDir(skill), cat, skill.name].filter(Boolean).join('/');
    if (skill.app === 'claude') return [root, cat, skill.name].join('/');
    const own = AS.state.folders[skill.app][0];
    return [own || root + '/' + AS.APPS[skill.app].label, cat, skill.name].join('/');
  };

  /** Categories the repository already has for an app, as folder names. */
  AS.repoCategories = (app) => {
    const all = AS.data.skills.filter((s) => !s.unfiled && s.category !== GENERAL && s.kind === 'skill');
    const own = all.filter((s) => s.app === app);
    return [...new Set((own.length ? own : all).map((s) => s.category))].sort();
  };

  /** One line of the mirror per skill: what the repository holds against what each platform has installed. */
  AS.mirrorRows = () =>
    AS.data.skills.map((s) => {
      const installed = s.installed.code || s.installed.cowork || s.installed.chatgpt || s.app === 'grokbot';
      return { skill: s, repo: !s.unfiled, code: s.installed.code, cowork: s.installed.cowork, codex: s.installed.chatgpt, grokbot: s.app === 'grokbot', status: s.unfiled ? 'missing' : installed ? 'both' : 'repo' };
    });

  /**
   * Asks once, per repository, for leave to create folders in it. The native side checks the same list
   * before writing, so nothing is written without this answer.
   */
  AS.allowWrite = async () => {
    const root = AS.repoRoot();
    if (!root) {
      AS.toast('Primero añade tu carpeta de skills en Ajustes.');
      return false;
    }
    AS.state.writeAllowed = AS.state.writeAllowed || [];
    if (AS.state.writeAllowed.includes(root)) return true;
    const ok = await AS.confirm(
      '¿Dejas que Skills escriba en tu carpeta de skills?',
      `Para guardar en tu repositorio los skills que tienes instalados, la app necesita crear carpetas en ${root}. Solo crea carpetas nuevas con la copia de cada skill: no borra, no mueve y no sobrescribe nada. Puedes retirar el permiso en Ajustes › Carpetas.`,
      'Permitir',
    );
    if (!ok) return false;
    AS.state.writeAllowed.push(root);
    await AS.saveState();
    return true;
  };

  /** Creates the record of one installed skill. Throws with the reason when it cannot. */
  AS.createRecord = (skill, category, reveal) => AS.native.call('skill.archive', { from: skill.dir, to: AS.recordPath(skill, category), reveal: !!reveal });
  AS.hasFolders = () => Object.values(AS.state.folders).some((list) => list.length);
})();
