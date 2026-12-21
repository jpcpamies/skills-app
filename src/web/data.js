// Archivador Skills web app · data: reads the folders and builds the list of skills.
//
// A skill comes from one of three places:
// - the user's own folders, one per app (Claude, ChatGPT, Grokbot), with categories as subfolders;
// - what each app has installed (to mark a skill as installed, and to find the ones
//   that are installed but not filed in the user's folders);
// - scheduled tasks, to mark the skills a routine runs.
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
  const GENERAL = 'General';

  AS.data = { skills: [], categories: [], tasks: [], missing: [], scanning: false, scanned: false };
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
      { apps: [fields.app], kind: 'skill', unfiled: false, installed: { code: false, cowork: false, chatgpt: false }, tasks: [], files: [], desc: '', content: '', docTitle: '' },
      fields,
    );
    s.id = s.app + ':' + s.main;
    s.key = 'k' + AS.hash(s.id);
    s.hash = AS.hash(s.content);
    s.catLabel = s.category === GENERAL || s.category === UNFILED ? s.category : AS.catLabel(s.category);
    s.card = AS.cache[s.key] || null;
    return s;
  }

  /** The skills kept in one of the user's folders. */
  async function scanFolder(app, root, excluded) {
    const tree = await safeTree(root, 6);
    if (tree.missing) return { skills: [], missing: true };
    const entries = tree.entries;
    const skip = (rel) => rel.split('/').some((seg) => seg.startsWith('.') || excluded.has(seg.toLowerCase()));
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
      // Inside the Claude folder, a top folder named after another assistant holds that assistant's skills.
      if (app === 'claude' && segs.length > 1) {
        if (/^(chatgpt|codex|openai)$/i.test(segs[0])) skillApp = 'chatgpt';
        else if (/^grok(bot)?$/i.test(segs[0])) skillApp = 'grokbot';
        if (skillApp !== app) segs.shift();
      }
      const prefix = d ? d + '/' : '';
      const mainEntry = entries.find((e) => !e.dir && e.rel.toLowerCase() === (prefix + 'skill.md').toLowerCase());
      found.push({
        app: skillApp,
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

  async function scanTasks() {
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
        tasks.push({ id, name: parsed.name || id, desc: parsed.description, text, path, dir: dirOf(path) });
      }
    }
    return tasks;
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
    }
  }

  /** Reads everything again. Views call this and then render from AS.data. */
  AS.scan = async () => {
    if (AS.data.scanning) return;
    AS.data.scanning = true;
    try {
      const excluded = new Set(AS.state.exclude.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean));
      const skills = [];
      const missing = [];
      for (const app of Object.keys(AS.APPS)) {
        for (const root of AS.state.folders[app] || []) {
          const result = await scanFolder(app, root, excluded);
          if (result.missing) missing.push(root);
          skills.push(...result.skills);
        }
      }
      // The same skill reached through two folders counts once.
      const seen = new Set();
      const unique = skills.filter((s) => !seen.has(s.id) && seen.add(s.id));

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

      const tasks = await scanTasks();
      linkTasks(unique, tasks);
      for (const s of unique) s.surfaceGuess = s.apps.includes('claude') ? guessSurface(s) : '';

      const collator = new Intl.Collator('es', { sensitivity: 'base' });
      unique.sort((a, b) => collator.compare(AS.titleOf(a), AS.titleOf(b)));
      AS.data.skills = unique;
      AS.data.tasks = tasks;
      AS.data.missing = missing;
      AS.data.scanned = true;
      AS.rebuildCategories();
    } finally {
      AS.data.scanning = false;
    }
  };

  /** Categories of the skills the current filter shows, in the order they are listed. */
  AS.rebuildCategories = () => {
    const collator = new Intl.Collator('es', { sensitivity: 'base' });
    const order = (c) => (c === UNFILED ? 3 : c === GENERAL ? 2 : 1);
    const map = new Map();
    for (const s of AS.visibleSkills()) {
      if (!map.has(s.category)) map.set(s.category, { id: s.category, label: s.catLabel, skills: [] });
      map.get(s.category).skills.push(s);
    }
    AS.data.categories = [...map.values()].sort((a, b) => order(a.id) - order(b.id) || collator.compare(a.label, b.label));
    for (const c of AS.data.categories) c.skills.sort((a, b) => collator.compare(AS.titleOf(a), AS.titleOf(b)));
  };

  AS.visibleSkills = () => {
    const f = AS.state.filter;
    return f === 'all' ? AS.data.skills : AS.data.skills.filter((s) => s.apps.includes(f));
  };

  AS.UNFILED = UNFILED;
  AS.hasFolders = () => Object.values(AS.state.folders).some((list) => list.length);
})();
