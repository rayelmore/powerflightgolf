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
    .map(r => ({ n: r['Lesson #'], d: r['Date'] ? iso(r['Date']) : '', t: r['Title'], x: r["Coach's recap"] }));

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
      ss.getSheetByName('Join Requests').appendRow([new Date(), r.name, "'" + (r.phone || ''), r.email, r.prog,
        r.exp, r.hcp, r.hand, r.pain, [r.goals, r.goal].filter(Boolean).join(' — '),
        [r.days, r.times].filter(Boolean).join(' · '), r.more, 'New']);
      MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'New student request: ' + r.name,
        'A new join request is in the Power Flight Golf – Students sheet (Join Requests tab).\n\n' +
        r.name + ' · ' + (r.phone || '') + ' · ' + (r.email || '') + '\nProgram: ' + r.prog);
      return json({ ok: true });
    }
    if (body.action === 'practice') {
      const code = String(body.code || '').toUpperCase();
      const exists = rows(ss.getSheetByName('Students')).some(r => String(r['Student code']).toUpperCase() === code);
      if (!exists) return json({ error: 'not found' });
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
function json(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
