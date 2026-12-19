// تنبيهات حضوري: بيشتغل من GitHub Actions بس (الملف ده مش جزء من التطبيق).
// gen: يعمل مفاتيح VAPID مرة واحدة ويحفظ الخاص في كاش الـ Actions والعام في push/vapid-public.txt
// add: يضيف كل طلبات التسجيل المفتوحة (ISSUES) ويبعت لكل موبايل تنبيه تجربة
// slot: يقول هل دلوقتي وقت تنبيه الصبح (am) أو العصر (pm) بتوقيت القاهرة
// send am|pm: يبعت التنبيه لكل الموبايلات المتسجلة
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const webpush = require('web-push');

const HERE = path.dirname(new URL(import.meta.url).pathname);
const KEYDIR = path.join(process.env.HOME || '.', '.vapid');
const KEYFILE = path.join(KEYDIR, 'vapid.json');
const PUBFILE = path.join(HERE, 'vapid-public.txt');
const SUBS = path.join(HERE, 'subs.json');
const MSG = {
  am: { title: 'حضوري', body: 'سجّل حضورك النهاردة', kind: 'day' },
  pm: { title: 'اوفر تايم؟', body: 'قاعد اوفر تايم النهاردة؟ سجّل الساعات', kind: 'ot' },
  test: { title: 'حضوري', body: 'تمام، التنبيهات اشتغلت على الموبايل ده ✅', kind: 'ot' },
};

const readSubs = () => { try { const a = JSON.parse(fs.readFileSync(SUBS, 'utf8')); return Array.isArray(a) ? a : [] } catch { return [] } };
const writeSubs = a => fs.writeFileSync(SUBS, JSON.stringify(a, null, 1) + '\n');
function keys() {
  const k = JSON.parse(fs.readFileSync(KEYFILE, 'utf8'));
  webpush.setVapidDetails('https://github.com/' + (process.env.GITHUB_REPOSITORY || ''), k.publicKey, k.privateKey);
  return k;
}
function cairo() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hour12: false }).formatToParts(new Date()).map(x => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, mins: Number(p.hour) % 24 * 60 + Number(p.minute), wd: p.weekday };
}
async function push(subs, msg) {
  const keep = [];
  let ok = 0;
  for (const s of subs) {
    try { await webpush.sendNotification(s, JSON.stringify(msg), { TTL: 3 * 3600, urgency: 'high' }); ok++; keep.push(s) }
    catch (e) {
      const c = e && e.statusCode;
      if (c === 404 || c === 410) console.log('اشتراك قديم اتشال');
      else { console.log('فشل:', c || (e && e.message)); keep.push(s) }
    }
  }
  console.log(`اتبعت لـ ${ok} من ${subs.length}`);
  return keep;
}

const mode = process.argv[2];
if (mode === 'gen') {
  if (!fs.existsSync(KEYFILE)) {
    fs.mkdirSync(KEYDIR, { recursive: true });
    fs.writeFileSync(KEYFILE, JSON.stringify(webpush.generateVAPIDKeys()));
    console.log('مفاتيح جديدة اتعملت');
  }
  const k = JSON.parse(fs.readFileSync(KEYFILE, 'utf8'));
  fs.writeFileSync(PUBFILE, k.publicKey + '\n');
} else if (mode === 'add') {
  // بيقرا كل طلبات التسجيل المفتوحة (من أي حد) من ملف ISSUES، ويكتب نتيجة كل طلب في RESULT
  keys();
  let issues = []; try { issues = JSON.parse(fs.readFileSync(process.env.ISSUES, 'utf8')) } catch { }
  issues = (Array.isArray(issues) ? issues : []).filter(it => /alerts/i.test(String(it.title || '')));
  // تسجيلات من غير حساب: التطبيق بيبعتها لـ ntfy.sh، وهنا بنقراها (كل سطر JSON فيه message)
  try { for (const line of fs.readFileSync(process.env.NTFY, 'utf8').split('\n')) { try { const j = JSON.parse(line); if (j.event === 'message' && j.message) issues.push({ number: 0, title: 'alerts', body: j.message }) } catch { } } } catch { }
  const MAX = 200;
  let a = readSubs();
  const out = [];
  for (const it of issues) {
    const m = String(it.body || '').match(/\{[\s\S]*\}/);
    let s = null; try { s = m && JSON.parse(m[0]) } catch { }
    if (!s || typeof s.endpoint !== 'string' || !/^https:\/\/(web\.push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com)\//i.test(s.endpoint) || s.endpoint.length > 1000 || !s.keys || typeof s.keys.p256dh !== 'string' || typeof s.keys.auth !== 'string' || s.keys.p256dh.length > 200 || s.keys.auth.length > 100) { out.push({ n: it.number, ok: false }); continue }
    const sub = { endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth } };
    if (a.some(x => x.endpoint === sub.endpoint)) { out.push({ n: it.number, ok: true }); continue }
    if (a.length >= MAX) { out.push({ n: it.number, ok: false, full: true }); continue }
    const kept = await push([sub], MSG.test);
    if (!kept.length) { out.push({ n: it.number, ok: false }); continue }
    a.push(sub); out.push({ n: it.number, ok: true });
  }
  writeSubs(a);
  fs.writeFileSync(process.env.RESULT, out.map(o => `${o.n} ${o.ok ? 'ok' : (o.full ? 'full' : 'bad')}`).join('\n') + (out.length ? '\n' : ''));
} else if (mode === 'slot') {
  const t = cairo();
  let slot = '';
  if (t.wd !== 'Fri') {
    if (t.mins >= 8 * 60 && t.mins < 10 * 60 + 30) slot = 'am';
    else if (t.mins >= 16 * 60 && t.mins < 18 * 60 + 30) slot = 'pm';
  }
  console.log(`slot=${slot}`);
  console.log(`tag=${t.date}-${slot}`);
} else if (mode === 'send') {
  keys();
  const slot = process.argv[3];
  if (!MSG[slot]) process.exit(1);
  const subs = readSubs();
  const keep = await push(subs, MSG[slot]);
  if (keep.length !== subs.length) writeSubs(keep);
} else {
  console.log('usage: gen | add | slot | send am|pm'); process.exit(1);
}
