const API_VERSION="0.3.0",UA="RappsXYZ-AM-Premium-Free/1.0";
const SERVERS={
 server1:{base:"https://alightmotionpremium.zone.id/api",send:"/send-link",verify:"/verify-link",ts:30000,tv:60000},
 server2:{base:"https://am.kyzzz.xyz",send:"/api/send-link",verify:"/api/verify",ts:30000,tv:60000},
 server3:{base:"https://am.zervida.my.id",send:"/api/amprem/link",verify:"/api/amprem/claim",ts:30000,tv:60000}
};
export default {async fetch(request,env){
 const origin=request.headers.get("Origin")||"",allowed=(env.ALLOWED_ORIGIN||"").split(",").map(x=>x.trim()).filter(Boolean);
 const cors={"Access-Control-Allow-Origin":allowed.includes(origin)?origin:(allowed[0]||""),"Access-Control-Allow-Methods":"GET,POST,OPTIONS","Access-Control-Allow-Headers":"Content-Type,Authorization","Vary":"Origin"};
 if(request.method==="OPTIONS")return new Response(null,{headers:cors});
 const json=(v,s=200)=>new Response(JSON.stringify(v),{status:s,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
 try{
  const path=new URL(request.url).pathname;
  if(path==="/health")return json({ok:true,service:"AM Premium Free API",version:API_VERSION});
  if(path==="/activity"&&request.method==="GET"){const d=await readDB(env);const activities=(Array.isArray(d.activity_events)?d.activity_events:[]).slice(-12).reverse().map(x=>({label:String(x.label||"AM Premium berhasil dibuat").slice(0,120),username:String(x.username||""),action:String(x.action||"Berhasil Premium"),created_at:Number(x.created_at)||0}));return json({activities,updated_at:Date.now()});}
  if(path==="/announcements"&&request.method==="GET"){const username=await authenticate(request,env);if(!username)return json({error:"Akses ditolak."},401);const d=await readDB(env),user=d.users.find(u=>u.username===username),readIds=new Set(Array.isArray(user.read_announcements)?user.read_announcements:[]),hiddenIds=new Set(Array.isArray(user.hidden_announcements)?user.hidden_announcements:[]),announcements=(Array.isArray(d.announcements)?d.announcements:[]).filter(x=>!hiddenIds.has(x.id)).slice(-50).reverse().map(x=>({...x,read:readIds.has(x.id),can_delete:roleRank(getRole(user))===4}));return json({announcements,unread_count:announcements.filter(x=>!x.read).length});}
  if(path==="/admin/users"&&request.method==="GET"){const username=await authenticate(request,env);if(!username)return json({error:"Akses ditolak."},401);const d=await readDB(env),actor=getRole(d.users.find(u=>u.username===username));if(roleRank(actor)<2)return json({error:"Akses ditolak."},403);return json({users:d.users.map(u=>({username:u.username,role:getRole(u),total_success:Number(u.total_success)||0,used_today:u.usage_date===jakartaDate()?Number(u.used_today)||0:0})).sort((a,b)=>a.username.localeCompare(b.username))});}
  if(path==="/admin/role"&&request.method==="POST"){const username=await authenticate(request,env);if(!username)return json({error:"Akses ditolak."},401);const b=await request.json(),targetName=cleanUsername(b.username),nextRole=String(b.role||"MEMBER").toUpperCase(),d=await readDB(env),actorUser=d.users.find(u=>u.username===username),actorRank=roleRank(getRole(actorUser));if(!targetName||!["MEMBER","PREMIUM","MODERATOR","ADMIN","DEVELOPER"].includes(nextRole))return json({error:"Data role tidak valid."},400);if(actorRank<2)return json({error:"Akses ditolak."},403);const target=d.users.find(u=>u.username.toLowerCase()===targetName.toLowerCase());if(!target)return json({error:"Pengguna tidak ditemukan."},404);const targetRole=getRole(target),targetRank=roleRank(targetRole),nextRank=roleRank(nextRole);if(target.username.toLowerCase()==="rappsxyz00"&&username.toLowerCase()!=="rappsxyz00")return json({error:"Akun pemilik utama dilindungi."},403);if(target.username.toLowerCase()===username.toLowerCase()&&username.toLowerCase()!=="rappsxyz00")return json({error:"Role akun sendiri tidak dapat diubah."},403);if(actorRank!==4&&(targetRank>=actorRank||nextRank>=actorRank))return json({error:"Lu hanya bisa mengelola role di bawah posisi lu."},403);target.role=nextRole;await writeDB(env,d);return json({ok:true,username:target.username,role:nextRole});}
  if(path==="/announcements"&&request.method==="POST"){const username=await authenticate(request,env);if(!username)return json({error:"Akses ditolak."},401);const d=await readDB(env),actor=d.users.find(u=>u.username===username),role=getRole(actor),rank=roleRank(role);if(rank<3)return json({error:"Hanya ADMIN dan DEVELOPER yang bisa membuat pengumuman."},403);const b=await request.json(),message=String(b.message||"").trim();if(!message||message.length>500)return json({error:"Pengumuman harus 1–500 karakter."},400);d.announcements=Array.isArray(d.announcements)?d.announcements:[];const post={id:crypto.randomUUID(),message,username,role,created_at:Date.now(),show_ticker:b.show_ticker!==false};d.announcements.push(post);if(d.announcements.length>100)d.announcements=d.announcements.slice(-100);await writeDB(env,d);return json({ok:true,announcement:post},201);}
  if(path==="/announcements/read"&&request.method==="POST"){const username=await authenticate(request,env);if(!username)return json({error:"Akses ditolak."},401);const b=await request.json(),ids=[...new Set((Array.isArray(b.ids)?b.ids:[b.id]).map(x=>String(x||"")).filter(Boolean))];if(!ids.length||ids.length>50)return json({error:"ID pengumuman tidak valid."},400);const d=await readDB(env),user=d.users.find(u=>u.username===username);if(!user)return json({error:"Akun tidak ditemukan."},404);const valid=new Set((Array.isArray(d.announcements)?d.announcements:[]).map(x=>x.id));user.read_announcements=Array.isArray(user.read_announcements)?user.read_announcements:[];for(const id of ids)if(valid.has(id)&&!user.read_announcements.includes(id))user.read_announcements.push(id);if(user.read_announcements.length>200)user.read_announcements=user.read_announcements.slice(-200);await writeDB(env,d);return json({ok:true,read_count:user.read_announcements.length});}if(path==="/announcements/hide"&&request.method==="POST"){const username=await authenticate(request,env);if(!username)return json({error:"Akses ditolak."},401);const b=await request.json(),ids=[...new Set((Array.isArray(b.ids)?b.ids:[b.id]).map(x=>String(x||"")).filter(Boolean))];if(!ids.length||ids.length>50)return json({error:"ID pengumuman tidak valid."},400);const d=await readDB(env),user=d.users.find(u=>u.username===username);if(!user)return json({error:"Akun tidak ditemukan."},404);const valid=new Set((Array.isArray(d.announcements)?d.announcements:[]).map(x=>x.id));user.hidden_announcements=Array.isArray(user.hidden_announcements)?user.hidden_announcements:[];for(const id of ids)if(valid.has(id)&&!user.hidden_announcements.includes(id))user.hidden_announcements.push(id);if(user.hidden_announcements.length>200)user.hidden_announcements=user.hidden_announcements.slice(-200);await writeDB(env,d);return json({ok:true,hidden_count:user.hidden_announcements.length});}
  if(path.startsWith("/announcements/")&&request.method==="DELETE"){const username=await authenticate(request,env);if(!username)return json({error:"Akses ditolak."},401);const d=await readDB(env),actor=d.users.find(u=>String(u.username||"").toLowerCase()===String(username).toLowerCase());if(roleRank(getRole(actor))<4)return json({error:"Hanya DEVELOPER yang bisa menghapus pengumuman."},403);const id=decodeURIComponent(path.slice("/announcements/".length));if(!id||id.includes("/"))return json({error:"ID pengumuman tidak valid."},400);d.announcements=Array.isArray(d.announcements)?d.announcements:[];const before=d.announcements.length;d.announcements=d.announcements.filter(x=>String(x.id)!==id);if(d.announcements.length===before)return json({error:"Pengumuman tidak ditemukan atau sudah dihapus."},404);await writeDB(env,d);return json({ok:true,deleted_id:id,deleted_count:before-d.announcements.length});}
  if(path==="/stats"&&request.method==="GET"){const d=await readDB(env),today=jakartaDate(),all=[...d.users,...(d.telegram_users||[])];return json({total_users:all.length,total_success:all.reduce((n,u)=>n+(Number(u.total_success)||0),0),used_today:all.reduce((n,u)=>n+(u.usage_date===today?(Number(u.used_today)||0):0),0),date:today,updated_at:Date.now()});}
  if(path==="/telegram/generate"&&request.method==="POST"){
   const auth=(request.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
   if(!env.TELEGRAM_BOT_TOKEN||auth!==env.TELEGRAM_BOT_TOKEN)return json({error:"Akses ditolak."},401);
   const b=await request.json(),tid=String(b.telegramId||"").trim(),action=String(b.action||""),serverId=String(b.serverId||"server1"),server=SERVERS[serverId];
   if(!/^\d{1,24}$/.test(tid)||!server)return json({error:"Parameter tidak valid."},400);
   const d=await readDB(env);d.telegram_users||=[];
   let user=d.telegram_users.find(x=>x.telegram_id===tid);
   if(!user){user={telegram_id:tid,total_success:0,total_failed:0,used_today:0,usage_date:jakartaDate(),last_request_at:0,pending:null};d.telegram_users.push(user);}
   if(user.usage_date!==jakartaDate()){user.usage_date=jakartaDate();user.used_today=0;}
   const unlimited=b.unlimited===true;
   if(action==="send-link"){
    const email=String(b.email||"").trim();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254)return json({error:"Format email tidak valid."},400);
    const limit=dailyLimit(env),used=Number(user.used_today)||0;
    if(!unlimited&&used>=limit)return json({error:"Kuota harian bersama habis.",used_today:used,daily_limit:limit},429);
    const wait=60000-(Date.now()-(Number(user.last_request_at)||0));if(!unlimited&&wait>0)return json({error:"Tunggu "+Math.ceil(wait/1000)+" detik sebelum meminta link baru."},429);
    const result=await providerRequest(serverId,"send",{email},server.ts);
    if(serverId==="server3"&&result.data?.status==="premium")return json({success:true,already_premium:true,message:"Akun sudah premium."});
    if(serverId==="server1"&&result.data?.success!==true)return json({success:false,message:String(result.data?.message||"Layanan menolak permintaan.").slice(0,300)});
    if(serverId==="server2"&&(result.data?.success??true)!==true)return json({success:false,message:String(result.data?.message||"Layanan menolak permintaan.").slice(0,300)});
    user.used_today=used+1;user.last_request_at=Date.now();user.pending={email,serverId,created_at:Date.now()};
    await writeDB(env,d);return json({success:true,message:"Magic link diminta.",used_today:user.used_today,daily_limit:limit});
   }
   if(action==="verify-link"){
    const pending=user.pending,email=String(b.email||pending?.email||"").trim(),link=String(b.magicLink||"").trim();
    if(!pending||pending.serverId!==serverId||pending.email!==email)return json({success:false,message:"Tidak ada sesi permintaan yang cocok."},400);
    const maxAge=serverId==="server3"?300000:1800000;
    if(Date.now()-Number(pending.created_at||0)>maxAge){user.pending=null;await writeDB(env,d);return json({success:false,message:"Sesi verifikasi kedaluwarsa."},410);}
    if(!validMagicLink(link))return json({success:false,message:"Magic link tidak sesuai domain Alight Creative."},400);
    const payload=serverId==="server1"?{email,magicLink:link}:{email,link};
    const result=await providerRequest(serverId,"verify",payload,server.tv);
    const success=serverId==="server3"?result.data?.status==="premium":serverId==="server2"?(result.data?.success??true)===true:result.data?.success===true;
    if(!success){user.total_failed=(Number(user.total_failed)||0)+1;await writeDB(env,d);return json({success:false,message:String(result.data?.message||result.data?.error||"Verifikasi belum berhasil.").slice(0,350)});}
    user.pending=null;user.total_success=(Number(user.total_success)||0)+1;addActivityEvent(d,{label:"AM Premium berhasil dibuat",source:"telegram"});await writeDB(env,d);
    const notification_sent=await notifyTelegram(env,{username:"Telegram "+tid,email,serverId,totalSuccess:user.total_success});
    return json({success:true,data:result.data,total_success:user.total_success,notification_sent});
   }
   return json({error:"Action tidak dikenal."},400);
  }
  if(path==="/register"&&request.method==="POST"){
   const b=await request.json(),u=cleanUsername(b.username),p=String(b.password||"");
   if(!u||p.length<8||p.length>128)return json({error:"Username harus 3–24 karakter dan password 8–128 karakter."},400);
   const d=await readDB(env);if(d.users.some(x=>String(x.username).toLowerCase()===u.toLowerCase()))return json({error:"Username sudah digunakan."},409);
   d.users.push({username:u,password:await hashPassword(p),total_success:0,used_today:0,usage_date:jakartaDate(),last_request_at:0,pending:null});
   await writeDB(env,d);return json({ok:true},201);
  }
  if(path==="/login"&&request.method==="POST"){
   const b=await request.json(),u=cleanUsername(b.username),d=await readDB(env),x=d.users.find(x=>String(x.username).toLowerCase()===String(u||"").toLowerCase());
   if(!x||!(await verifyPassword(String(b.password||""),x.password)))return json({error:"Username atau password salah."},401);
   return json({ok:true,token:await createSession(x.username,env),username:x.username,total_success:Number(x.total_success)||0,daily_limit:dailyLimit(env)});
  }
  if(path==="/pending"&&request.method==="GET"){
   const username=await authenticate(request,env);if(!username)return json({error:"Akses ditolak."},401);
   const d=await readDB(env),user=d.users.find(x=>x.username===username);if(!user)return json({error:"Akun tidak ditemukan."},404);
   const pending=user.pending;
   if(!pending)return json({pending:null});
   const pendingMaxAge=pending.serverId==="server1"?1800000:300000;
   if(Date.now()-Number(pending.created_at||0)>pendingMaxAge){user.pending=null;await writeDB(env,d);return json({pending:null,expired:true});}
   return json({pending:{email:pending.email,serverId:pending.serverId,created_at:pending.created_at}});
  }
  if(path==="/me"&&request.method==="GET"){
   const u=await authenticate(request,env);if(!u)return json({error:"Akses ditolak."},401);
   const d=await readDB(env),x=d.users.find(x=>x.username===u);if(!x)return json({error:"Akun tidak ditemukan."},404);
   const role=getRole(x),unlimited=roleRank(role)>=1;return json({username:u,total_success:Number(x.total_success)||0,used_today:x.usage_date===jakartaDate()?Number(x.used_today)||0:0,daily_limit:unlimited?null:dailyLimit(env),unlimited,role,verified:role!=="MEMBER"});
  }
  if(path==="/generate"&&request.method==="POST"){
   const username=await authenticate(request,env);if(!username)return json({error:"Akses ditolak."},401);
   const b=await request.json(),action=String(b.action||""),serverId=String(b.serverId||"server1"),server=SERVERS[serverId];
   if(!server)return json({error:"Server tidak dikenal."},400);
   const d=await readDB(env),user=d.users.find(x=>x.username===username);if(!user)return json({error:"Akun tidak ditemukan."},404);
   if(action==="send-link"){
    const email=String(b.email||"").trim();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254)return json({error:"Format email tidak valid."},400);
    if(user.usage_date!==jakartaDate()){user.usage_date=jakartaDate();user.used_today=0;}
    const unlimited=roleRank(getRole(user))>=1,limit=dailyLimit(env),used=Number(user.used_today)||0;if(!unlimited&&used>=limit){await writeDB(env,d);return json({error:"Kuota harian sudah habis. Coba lagi setelah reset harian.",used_today:used,daily_limit:limit},429);}
    const cooldown=60000-(Date.now()-(Number(user.last_request_at)||0));if(!unlimited&&cooldown>0)return json({error:"Tunggu "+Math.ceil(cooldown/1000)+" detik sebelum meminta link baru."},429);
    const result=await providerRequest(serverId,"send",{email},server.ts);
    if(serverId==="server3"&&result.data?.status==="premium")return json({ok:true,already_premium:true,message:"Akun ini sudah berstatus premium."});
    if(serverId!=="server3"&&result.data?.success!==true)return json({error:String(result.data?.message||result.data?.error||"Layanan menolak permintaan.").slice(0,300)},502);
    if(!unlimited)user.used_today=used+1;user.usage_date=jakartaDate();user.last_request_at=Date.now();user.pending={email,serverId,created_at:Date.now()};
    await writeDB(env,d);return json({ok:true,message:"Magic link diminta. Periksa email milik lu.",used_today:user.used_today,daily_limit:unlimited?null:limit,unlimited});
   }
   if(action==="verify-link"){
    const email=String(b.email||"").trim(),link=String(b.magicLink||"").trim(),pending=user.pending;
    if(!pending||pending.serverId!==serverId||pending.email!==email)return json({error:"Tidak ada sesi permintaan yang cocok. Minta magic link baru."},400);
    if(Date.now()-Number(pending.created_at||0)>300000){user.pending=null;await writeDB(env,d);return json({error:"Sesi verifikasi kedaluwarsa. Mulai proses dari awal."},410);}
    if(!validMagicLink(link))return json({error:"Magic link tidak sesuai domain Alight Creative."},400);
    const payload=serverId==="server2"||serverId==="server3"?{email,link}:{email,magicLink:link};
    const result=await providerRequest(serverId,"verify",payload,server.tv);
    const success=serverId==="server3"?result.data?.status==="premium":serverId==="server2"?(result.data?.success??true)===true:result.data?.success===true;
    if(!success)return json({error:String(result.data?.message||result.data?.error||"Verifikasi belum berhasil. Coba lagi.") .slice(0,350)},422);
    user.pending=null;user.total_success=(Number(user.total_success)||0)+1;addActivityEvent(d,{label:"AM Premium berhasil dibuat",username:user.username,action:"Berhasil Premium",source:"web"});await writeDB(env,d);
    const notification_sent=await notifyTelegram(env,{username:user.username,email,serverId,totalSuccess:user.total_success});
    return json({ok:true,success:true,message:"Proses berhasil diselesaikan.",total_success:user.total_success,notification_sent});
   }
   return json({error:"Action tidak dikenal."},400);
  }
  return json({error:"Not found"},404);
 }catch(e){console.error("[AM API ERROR]",{url:new URL(request.url).pathname,message:String(e?.message||e),stack:e?.stack||null});return json({error:"Terjadi kesalahan pada server."},500);}
}};
function getRole(user){if(!user)return "MEMBER";if(String(user.username||"").toLowerCase()==="rappsxyz00")return "DEVELOPER";const role=String(user.role||"MEMBER").toUpperCase();return ["MEMBER","PREMIUM","MODERATOR","ADMIN","DEVELOPER"].includes(role)?role:"MEMBER";}
function roleRank(role){return ({MEMBER:0,PREMIUM:1,MODERATOR:2,ADMIN:3,DEVELOPER:4})[role]??0;}
function announcementLabel(x){const role=String(x.role||"MEMBER").toUpperCase(),message=String(x.message||"").slice(0,500);return role==="DEVELOPER"?"[ PENGUMUMAN RESMI ] "+message+" [ DEVELOPER ]":"[ "+role+" ] "+message;}
function addActivityEvent(d,event){d.activity_events=Array.isArray(d.activity_events)?d.activity_events:[];d.activity_events.push({label:event.label,username:event.username||"",action:event.action||"Berhasil Premium",source:event.source,created_at:Date.now()});if(d.activity_events.length>40)d.activity_events=d.activity_events.slice(-40);}
function cleanUsername(v){v=String(v||"").trim();return /^[a-zA-Z0-9_]{3,24}$/.test(v)?v:null;}
function dailyLimit(e){const n=Number(e.DAILY_LIMIT||10);return Number.isInteger(n)&&n>0?n:10;}
function jakartaDate(){return new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Jakarta",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());}
function validMagicLink(v){try{const u=new URL(v);return u.protocol==="https:"&&u.hostname==="alight-creative.firebaseapp.com"&&!u.username&&!u.password;}catch{return false;}}
async function providerRequest(id,action,payload,timeout){const s=SERVERS[id],controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeout);try{const r=await fetch(s.base+(action==="send"?s.send:s.verify),{method:"POST",headers:{"Content-Type":"application/json","User-Agent":UA},body:JSON.stringify(payload),signal:controller.signal});const raw=await r.text();let data;try{data=raw?JSON.parse(raw):{};}catch{data={message:raw.slice(0,400)};}if(!r.ok)throw new Error(String(data?.message||data?.error||"Provider HTTP "+r.status).slice(0,300));return{data,status:r.status};}finally{clearTimeout(timer);}}
async function readDB(e){if(!e.GITHUB_TOKEN)throw Error("GITHUB_TOKEN missing");const u="https://api.github.com/repos/"+e.GITHUB_OWNER+"/"+e.GITHUB_REPO+"/contents/users.json",r=await fetch(u,{headers:{Authorization:"Bearer "+e.GITHUB_TOKEN,Accept:"application/vnd.github+json","User-Agent":UA}}),raw=await r.text();let f;try{f=JSON.parse(raw);}catch{f=null;}if(!r.ok)throw Error("GitHub API "+r.status+": "+String(f?.message||raw).slice(0,300));if(!f||typeof f.content!=="string")throw Error("users.json content missing");const d=JSON.parse(atob(f.content.replace(/\n/g,"")));if(!d||!Array.isArray(d.users))throw Error("users.json format invalid");return{...d,users:d.users};}
async function writeDB(e,d){const u="https://api.github.com/repos/"+e.GITHUB_OWNER+"/"+e.GITHUB_REPO+"/contents/users.json",h={Authorization:"Bearer "+e.GITHUB_TOKEN,Accept:"application/vnd.github+json","Content-Type":"application/json","User-Agent":UA},g=await fetch(u,{headers:h});if(!g.ok)throw Error("GitHub file read "+g.status);const f=await g.json(),content=btoa(unescape(encodeURIComponent(JSON.stringify(d,null,2)+"\n"))),r=await fetch(u,{method:"PUT",headers:h,body:JSON.stringify({message:"Update AM Premium Free users",content,sha:f.sha})});if(!r.ok)throw Error("GitHub write "+r.status+": "+(await r.text()).slice(0,250));}
async function hashPassword(p){const iterations=100000,salt=crypto.getRandomValues(new Uint8Array(16)),k=await crypto.subtle.importKey("raw",new TextEncoder().encode(p),"PBKDF2",false,["deriveBits"]),bits=await crypto.subtle.deriveBits({name:"PBKDF2",salt,iterations,hash:"SHA-256"},k,256);return"pbkdf2$"+iterations+"$"+btoa(String.fromCharCode(...salt))+"$"+btoa(String.fromCharCode(...new Uint8Array(bits)));}
async function verifyPassword(p,v){try{const[t,i,s,h]=String(v||"").split("$"),iterations=Number(i);if(t!=="pbkdf2"||!Number.isInteger(iterations)||iterations<1||iterations>100000)return false;const salt=Uint8Array.from(atob(s),c=>c.charCodeAt(0)),expected=Uint8Array.from(atob(h),c=>c.charCodeAt(0)),k=await crypto.subtle.importKey("raw",new TextEncoder().encode(p),"PBKDF2",false,["deriveBits"]),bits=new Uint8Array(await crypto.subtle.deriveBits({name:"PBKDF2",salt,iterations,hash:"SHA-256"},k,256));return bits.length===expected.length&&bits.every((x,i)=>x===expected[i]);}catch{return false;}}
async function createSession(u,e){if(!e.SESSION_SECRET)throw Error("SESSION_SECRET missing");const p=btoa(u+"|"+(Date.now()+30*24*60*60*1000)),k=await crypto.subtle.importKey("raw",new TextEncoder().encode(e.SESSION_SECRET),{name:"HMAC",hash:"SHA-256"},false,["sign"]),s=await crypto.subtle.sign("HMAC",k,new TextEncoder().encode(p));return p+"."+btoa(String.fromCharCode(...new Uint8Array(s)));}
async function authenticate(r,e){try{const t=(r.headers.get("Authorization")||"").replace(/^Bearer\s+/i,""),[p,s]=t.split(".");if(!p||!s||!e.SESSION_SECRET)return null;const k=await crypto.subtle.importKey("raw",new TextEncoder().encode(e.SESSION_SECRET),{name:"HMAC",hash:"SHA-256"},false,["verify"]),ok=await crypto.subtle.verify("HMAC",k,Uint8Array.from(atob(s),c=>c.charCodeAt(0)),new TextEncoder().encode(p));if(!ok)return null;const[u,exp]=atob(p).split("|");return Number(exp)>Date.now()?u:null;}catch{return null;}}
function maskEmail(v){const[a,b]=String(v||"").split("@");if(!a||!b)return"email tidak tersedia";return a.slice(0,Math.min(2,a.length))+"***@"+b;}
async function notifyTelegram(e,d){if(!e.TELEGRAM_BOT_TOKEN||!e.TELEGRAM_NOTIFY_CHAT_ID)return false;const name=d.serverId==="server2"?"Server 2":d.serverId==="server3"?"Server 3":"Server 1",message=["⟡ CREATE AM SELESAI","","✓ Hasil: Berhasil","▣ Server: "+name,"⌁ Email: "+maskEmail(d.email),"♙ User web: "+d.username,"▦ Total berhasil user: "+d.totalSuccess,"⌗ "+new Date().toLocaleString("id-ID",{timeZone:"Asia/Jakarta"}),"","RAPPSXYZ • Notifikasi otomatis"].join("\n");try{const r=await fetch("https://api.telegram.org/bot"+e.TELEGRAM_BOT_TOKEN+"/sendMessage",{method:"POST",headers:{"Content-Type":"application/json","User-Agent":UA},body:JSON.stringify({chat_id:e.TELEGRAM_NOTIFY_CHAT_ID,text:message})}),j=await r.json().catch(()=>({}));return r.ok&&j.ok===true;}catch{return false;}}
