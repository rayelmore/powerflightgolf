/**
 * Power Flight Golf – Student Flight Deck connector
 * Paste into the "Power Flight Golf – Students" sheet: Extensions > Apps Script.
 * Deploy > New deployment > Web app: Execute as "Me", Who has access "Anyone".
 * Students only ever receive their own record, looked up by student code.
 */

const SHEET_ID = '1vpoZ1GAJcYRiYJf15gXM8tRgqeyxaV5MW1eQjGtE-h4';
const SKILLS = ['Full swing', 'Short game', 'Putting', 'Course management', 'Power & distance', 'Mental game'];

function doGet(e) {
  const code = String((e.parameter.code || '')).trim().toUpperCase();
  if (!code) return json({ error: 'missing code' });
  const ss = SpreadsheetApp.openById(SHEET_ID);
  const students = rows(ss.getSheetByName('Students'));
  const s = students.find(r => String(r['Student code']).toUpperCase() === code);
  if (!s) return json({ error: 'not found' });

  const lessons = rows(ss.getSheetByName('Lessons'))
    .filter(r => String(r['Student code']).toUpperCase() === code)
    .sort((a, b) => b['Lesson #'] - a['Lesson #'])
    .map(r => ({ n: r['Lesson #'], d: r['Date'] ? iso(r['Date']) : '', t: r['Title'], x: r["Coach's recap"],
      dl: media(r['Down the line']), fo: media(r['Face on']) }));

  const drills = rows(ss.getSheetByName('Drills'))
    .filter(r => String(r['Student code']).toUpperCase() === code && String(r['Active']).toLowerCase() !== 'no')
    .map((r, i) => ({ id: 'd' + i, n: r['Drill'], r: r['Reps or goal'] }));

  const d0 = new Date(); d0.setDate(d0.getDate() - 30); const since = iso(d0);
  const log = {};
  rows(ss.getSheetByName('Practice Log'))
    .filter(r => String(r['Student code']).toUpperCase() === code && r['Date'] && iso(r['Date']) >= since)
    .forEach(r => { const d = iso(r['Date']); (log[d] = log[d] || []).push(String(r['Drill'])); });

  const num = v => (v === '' || v === null) ? null : Number(v);
  const base = SKILLS.map(k => num(s[k + ' start']));
  const now = SKILLS.map(k => num(s[k + ' now']));

  return json({
    name: s['Name'], program: s['Program'],
    total: s['Lessons in program'], used: s['Lessons played'],
    goal: s['Goal'], next: s['Next lesson'],
    focus: { title: s['Working on'], why: s['Why it matters'], drills },
    hcp: { start: s['Handicap start'], now: s['Handicap now'], goal: s['Handicap goal'] },
    base: base.some(v => v === null) ? null : base,
    now: now.some(v => v === null) ? null : now,
    notes: lessons, log
  });
}

function doPost(e) {
  const body = JSON.parse(e.postData.contents || '{}');
  const ss = SpreadsheetApp.openById(SHEET_ID);
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    if (body.action === 'join') {
      const r = body.request || {};
      if (r.website) return json({ ok: true });            // hidden field only bots fill in: drop quietly
      const cache = CacheService.getScriptCache();
      const n = Number(cache.get('joins') || 0);            // flood guard: at most 15 requests an hour
      if (n >= 15) return json({ error: 'busy' });
      cache.put('joins', String(n + 1), 3600);
      const c = k => clean(r[k]);
      ss.getSheetByName('Join Requests').appendRow([new Date(), c('name'), "'" + clean(r.phone, 30).replace(/^'/, ''), c('email'), c('prog'),
        c('exp'), c('hcp'), c('hand'), c('pain'), clean([r.goals, r.goal].filter(Boolean).join(' — ')),
        clean([r.days, r.times].filter(Boolean).join(' · ')), c('more'), 'New']);
      MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'New student request: ' + clean(r.name, 80),
        'A new join request is in the Power Flight Golf – Students sheet (Join Requests tab).\n\n' +
        clean(r.name, 80) + ' · ' + clean(r.phone, 30) + ' · ' + clean(r.email, 120) + '\nProgram: ' + clean(r.prog, 60));
      return json({ ok: true });
    }
    if (body.action === 'practice') {
      const code = String(body.code || '').toUpperCase();
      const exists = rows(ss.getSheetByName('Students')).some(r => String(r['Student code']).toUpperCase() === code);
      if (!exists) return json({ error: 'not found' });
      const known = rows(ss.getSheetByName('Drills'))      // only the student's own assigned drills can be logged
        .some(r => String(r['Student code']).toUpperCase() === code && String(r['Drill']) === String(body.drill));
      if (!known) return json({ error: 'unknown drill' });
      const sh = ss.getSheetByName('Practice Log');
      const today = /^\d{4}-\d\d-\d\d$/.test(body.date || '') ? body.date : iso(new Date());
      const data = sh.getDataRange().getValues();
      for (let i = data.length - 1; i >= 1; i--) {   // un-check removes today's row
        if (iso(data[i][0]) === today && String(data[i][1]).toUpperCase() === code && data[i][2] === body.drill) {
          if (!body.done) sh.deleteRow(i + 1);
          return json({ ok: true });
        }
      }
      if (body.done) sh.appendRow(["'" + today, code, body.drill]);
      return json({ ok: true });
    }
    return json({ error: 'unknown action' });
  } finally { lock.releaseLock(); }
}

function rows(sh) {
  const v = sh.getDataRange().getValues(); const h = v.shift();
  return v.filter(r => r.join('') !== '').map(r => Object.fromEntries(h.map((k, i) => [k, r[i]])));
}
function iso(d) {
  if (typeof d === 'string' && /^'?\d{4}-\d\d-\d\d/.test(d)) return d.replace("'", '').slice(0, 10);
  return Utilities.formatDate(d instanceof Date ? d : new Date(d), Session.getScriptTimeZone(), 'yyyy-MM-dd');
}
// Text from the public form is stored as plain text, never as a formula, and kept to a sane length.
function clean(v, max) {
  let t = String(v == null ? '' : v).trim().slice(0, max || 1000);
  if (/^[=+\-@\t\r]/.test(t)) t = "'" + t;
  return t;
}
// A lesson photo/video cell holds a Google Drive share link. The app gets only the file id.
// The file (or its folder) must be shared "Anyone with the link – Viewer".
function media(v) {
  const t = String(v || '').trim();
  if (!t) return null;
  const m = t.match(/\/d\/([-\w]{20,})/) || t.match(/[?&]id=([-\w]{20,})/) || t.match(/^([-\w]{20,})$/);
  return m ? m[1] : null;
}
function json(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
