const C='salary-v16';const F=['./','index.html','manifest.json','icon-192.png','icon-512.png','icon-180.png','fonts/inter.woff2','fonts/cairo-ar.woff2'];
// التثبيت: لو نزل ملف وفشل، منسيبش العامل الجديد معلق في التثبيت
self.addEventListener('install',e=>{e.waitUntil((async()=>{try{const c=await caches.open(C);await c.addAll(F.map(u=>new Request(u,{cache:'reload'}))).catch(()=>c.add(new Request('index.html',{cache:'reload'})).catch(()=>{}))}catch(x){}try{await self.skipWaiting()}catch(x){}})())});
// التفعيل: مسح الكاش القديم مالوش انهيار، والـ claim بيحصل دايماً
self.addEventListener('activate',e=>{const keep=[C,'att-state','pushlog'];e.waitUntil((async()=>{try{const k=await caches.keys();await Promise.all(k.filter(x=>keep.indexOf(x)<0).map(x=>caches.delete(x).catch(()=>false)))}catch(x){}try{await self.clients.claim()}catch(x){}})())});
// الكاش الاول: الصفحة بتفتح من النسخة المحفوظة على طول، والنسخة الجديدة بتنزل في الخلفية وبتشتغل مع الفتحة الجاية
// وفي حالة واحدة بس بنروح للشبكة: لو الكاش علّق اكتر من 6 ثواني، عشان الصفحة ماتفضلش معلقة
const T=ms=>new Promise(r=>setTimeout(()=>r(null),ms));
self.addEventListener('fetch',e=>{const req=e.request;if(req.method!=='GET')return;if(new URL(req.url).pathname.indexOf('/push/')>=0)return;const nav=req.mode==='navigate';
 e.respondWith((async()=>{
  try{const r=await Promise.race([caches.open(C).then(c=>(nav?c.match('index.html',{ignoreSearch:true}):c.match(req,{ignoreSearch:true})).then(hit=>hit||fetch(req).then(r=>{if(r&&r.ok){const cp=r.clone();c.put(nav?'index.html':req,cp).catch(()=>{})}return r}).catch(()=>c.match('index.html')))),T(6000)]);if(r)return r}catch(x){}
  try{const r=await fetch(req);return r}catch(x){}
  try{const c=await caches.open(C);const h=await c.match('index.html',{ignoreSearch:true});if(h)return h}catch(x){}
  return new Response('',{status:504,statusText:'offline'});
 })())});
// هل سجل حضوره النهاردة؟ (التاريخ بتوقيت القاهرة، من المرآة اللي الصفحة بتكتبها)
async function attDoneToday(){
 try{
  const c=await caches.open('att-state');
  const r=await c.match('/__att');
  if(!r)return false;
  const d=await r.json();
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Cairo'}).format(new Date());
  return !!d.lastDate&&d.lastDate===today;
 }catch(x){return false}
}
// kind: 'day' (التنبيه العادي، بيسكت لو اليوم متسجل) أو 'ot' (سؤال الاضافي الساعة 4، بييجي حتى لو اليوم متسجل)
self.addEventListener('push',e=>{let t='السالاري',b='سجل يومك',k='day';
 try{const d=JSON.parse(e.data.text());if(d.title)t=d.title;if(d.body)b=d.body;if(d.kind)k=String(d.kind)}catch(x){}
 e.waitUntil((async()=>{
  if(k!=='ot'&&await attDoneToday())return;
  try{const c=await caches.open('pushlog');await c.put('/__lastpush',new Response(new Date().toISOString()))}catch(x){}
  try{const cs=await self.clients.matchAll({type:'window',includeUncontrolled:true});cs.forEach(cl=>{try{cl.postMessage({type:'push',title:t,body:b,at:Date.now()})}catch(x){}})}catch(x){}
  await self.registration.showNotification(t,{body:b,lang:'ar',dir:'rtl',icon:'icon-192.png',badge:'icon-192.png',tag:k==='ot'?'salary-ot':'salary-morning',data:{url:'./'}})
 })())});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil((async()=>{const cs=await self.clients.matchAll({type:'window',includeUncontrolled:true});for(const c of cs){if('focus'in c){await c.focus();return}}if(self.clients.openWindow)await self.clients.openWindow('./')})())});
