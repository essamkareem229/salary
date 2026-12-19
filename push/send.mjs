// تنبيهات حضوري: بيشتغل من GitHub Actions بس (الملف ده مش جزء من التطبيق).
// gen: يعمل مفاتيح VAPID مرة واحدة ويحفظ الخاص في كاش الـ Actions والعام في push/vapid-public.txt
// add: يضيف اشتراك موبايل من issue (BODY)، ويبعتله تنبيه تجربة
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
  keys();
  const body = String(process.env.BODY || '');
  const m = body.match(/\{[\s\S]*\}/);
  let s = null; try { s = m && JSON.parse(m[0]) } catch { }
  if (!s || typeof s.endpoint !== 'string' || !/^https:\/\//.test(s.endpoint) || !s.keys || !s.keys.p256dh || !s.keys.auth) { console.log('الكود مش صحيح'); process.exit(1) }
  const sub = { endpoint: s.endpoint, keys: { p256dh: String(s.keys.p256dh), auth: String(s.keys.auth) } };
  const a = readSubs().filter(x => x.endpoint !== sub.endpoint);
  a.push(sub);
  writeSubs(a);
  await push([sub], MSG.test);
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
