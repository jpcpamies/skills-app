// Skills web app · when a scheduled task runs: its cron line in plain Spanish, and its next run.
(function () {
  const AS = window.AS;

  const DAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

  /** One cron field as the list of values it allows; null when it is not one this app can read. */
  function values(field, lo, hi) {
    const out = new Set();
    for (const part of field.split(',')) {
      const m = /^(\*|\d+(?:-\d+)?)(?:\/(\d+))?$/.exec(part);
      if (!m) return null;
      const step = Number(m[2] || 1);
      let [from, to] = m[1] === '*' ? [lo, hi] : m[1].split('-').map(Number);
      if (to === undefined) to = m[2] ? hi : from;
      if (!step || from < lo || to > hi || from > to) return null;
      for (let v = from; v <= to; v += step) out.add(v);
    }
    return [...out].sort((a, b) => a - b);
  }

  function parse(cron) {
    const f = String(cron || '').replace(/^CRON_TZ=\S+\s+/, '').trim().split(/\s+/);
    if (f.length !== 5) return null;
    const c = { raw: f, min: values(f[0], 0, 59), hour: values(f[1], 0, 23), dom: values(f[2], 1, 31), mon: values(f[3], 1, 12), dow: values(f[4], 0, 7) };
    if (Object.values(c).some((v) => v === null)) return null;
    c.dow = [...new Set(c.dow.map((d) => d % 7))].sort((a, b) => a - b);
    return c;
  }

  const list = (items) => (items.length < 2 ? items.join('') : items.slice(0, -1).join(', ') + ' y ' + items[items.length - 1]);
  const run = (v) => v.length > 2 && v.every((x, i) => !i || x === v[i - 1] + 1);
  const time = (h, m) => h + ':' + String(m).padStart(2, '0');
  const clock = (d) => time(d.getHours(), d.getMinutes());

  /** «Todos los días a las 20:00». `about` puts a «~» before the time: Claude may start a few minutes later. */
  function describe(cron, about) {
    const c = parse(cron);
    if (!c) return cron || '';
    const mark = about ? '~' : '';
    const [, , dom, mon, dow] = c.raw;

    let when;
    if (c.hour.length === 24) when = c.min.length === 1 ? 'cada hora' : c.min.length === 60 ? 'cada minuto' : `cada ${c.min[1] - c.min[0]} minutos`;
    else if (c.min.length > 1) when = `cada ${c.min[1] - c.min[0]} minutos, de ${mark}${time(c.hour[0], 0)} a ${time(c.hour[c.hour.length - 1], 59)}`;
    else if (c.hour.length > 4 && run(c.hour)) when = `cada hora, de ${mark}${time(c.hour[0], c.min[0])} a ${time(c.hour[c.hour.length - 1], c.min[0])}`;
    else when = (c.hour[0] === 1 && c.hour.length === 1 ? 'a la ' : 'a las ') + mark + list(c.hour.map((h) => time(h, c.min[0])));

    let days;
    const week = [...c.dow].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)); // the week starts on Monday
    const monday = week.map((d) => (d + 6) % 7);
    if (dow !== '*' && c.dow.length < 7) {
      if (week.length === 1) days = 'cada ' + DAYS[week[0]];
      else if (run(monday)) days = `de ${DAYS[week[0]]} a ${DAYS[week[week.length - 1]]}`;
      else days = list(week.map((d) => DAYS[d]));
    } else if (/^\*\/\d+$/.test(dom)) days = `cada ${dom.slice(2)} días desde el día 1`;
    else if (dom !== '*') days = c.dom.length === 1 ? `el día ${c.dom[0]} de cada mes` : run(c.dom) ? `del ${c.dom[0]} al ${c.dom[c.dom.length - 1]} de cada mes` : `los días ${list(c.dom)} del mes`;
    else days = /^cada/.test(when) ? '' : 'todos los días';

    let text = (days ? days + ' ' : '') + when;
    if (mon !== '*') text += ', en ' + list(c.mon.map((m) => MONTHS[m - 1]));
    return text[0].toUpperCase() + text.slice(1);
  }

  /** The next time a cron line comes round, in this Mac's time. */
  function next(cron, from = new Date()) {
    const c = parse(cron);
    if (!c) return null;
    const anyDom = c.raw[2].startsWith('*'), anyDow = c.raw[4].startsWith('*');
    for (let i = 0; i < 1500; i++) {
      const day = new Date(from.getFullYear(), from.getMonth(), from.getDate() + i);
      if (!c.mon.includes(day.getMonth() + 1)) continue;
      const dom = c.dom.includes(day.getDate()), dow = c.dow.includes(day.getDay());
      // Cron's own rule: with both days given, either will do.
      if (!(anyDom || anyDow ? dom && dow : dom || dow)) continue;
      for (const h of c.hour) for (const m of c.min) {
        const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m);
        if (at > from) return at;
      }
    }
    return null;
  }

  /** «hoy, 18:07», «ayer, 22:38», «15 dic, 9:02». */
  function moment(value) {
    const d = new Date(value);
    if (!value || isNaN(d)) return '';
    const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate());
    const now = new Date();
    const gap = Math.round((day(d) - day(now)) / 864e5);
    const name = { 0: 'hoy', 1: 'mañana', '-1': 'ayer' }[gap];
    const date = d.getDate() + ' ' + MONTHS[d.getMonth()].slice(0, 3) + (d.getFullYear() === now.getFullYear() || Math.abs(gap) < 180 ? '' : ' ' + d.getFullYear());
    return (name || date) + ', ' + clock(d);
  }

  /** What a list says of a task: when it runs. */
  function text(task) {
    if (task.cron) return describe(task.cron, !task.cloud);
    if (task.fireAt) return 'Una vez, ' + moment(task.fireAt);
    return '';
  }

  AS.schedule = { describe, next, moment, text };
})();
