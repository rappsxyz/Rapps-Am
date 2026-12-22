const API_VERSION="0.6.0",UA="RappsXYZ-AM-Premium-Free/1.0";
const SERVERS={
 server1:{base:"https://alightmotionpremium.zone.id/api",send:"/send-link",verify:"/verify-link",ts:30000,tv:60000},
 server2:{base:"https://am.kyzzz.xyz",send:"/api/send-link",verify:"/api/verify",ts:30000,tv:60000},
 server3:{base:"https://am.zervida.my.id",send:"/api/amprem/link",verify:"/api/amprem/claim",ts:30000,tv:60000}
};
export default {async fetch(request,env){
 const origin=request.headers.get("Origin")||"",allowed=(env.ALLOWED_ORIGIN||"").split(",").map(x=>x.trim()).filter(Boolean);
 const cors={"Access-Control-Allow-Origin":allowed.includes(origin)?origin:(allowed[0]||""),"Access-Control-Allow-Methods":"GET,POST,DELETE,OPTIONS","Access-Control-Allow-Headers":"Content-Type,Authorization","Vary":"Origin"};
 if(request.method==="OPTIONS")return new Response(null,{headers:cors});
 const json=(v,s=200)=>new Response(JSON.stringify(v),{status:s,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
 try{
  const path=new URL(request.url).pathname;
  if(path==="/health")return json({ok:true,service:"AM Premium Free API",version:API_VERSION});
  if(path==="/system/status"&&request.method==="GET"){
   const checkedAt=Date.now();
   const probe=async(id,name)=>{
    const server=SERVERS[id],controller=new AbortController(),started=Date.now(),timer=setTimeout(()=>controller.abort(),6500);
    try{
     const response=await fetch(server.base,{method:"GET",redirect:"manual",signal:controller.signal,headers:{"User-Agent":UA,"Accept":"application/json, text/plain, */*"}});
     const latency=Date.now()-started;
     const status=response.status>=500?"maintenance":"online";
     return{id,name,status,latency_ms:latency,http_status:response.status,detail:status==="online"?"Host merespons · HTTP "+response.status:"Host merespons dengan gangguan · HTTP "+response.status};
    }catch(error){
     return{id,name,status:"offline",latency_ms:null,http_status:null,detail:error?.name==="AbortError"?"Tidak merespons dalam 6,5 detik":"Host tidak dapat dijangkau"};
    }finally{clearTimeout(timer);}
   };
   const [gateway, ...servers]=await Promise.all([
    (async()=>({status:"online",version:API_VERSION}))(),
    probe("server1","AM SERVER 01"),
    probe("server2","AM SERVER 02"),
    probe("server3","AM SERVER 03")
   ]);
   return json({gateway,servers,checked_at:checkedAt});
  }


  if(path==="/media"&&request.method==="GET"){
   const username=await authenticate(request,env);if(!username)return json({error:"Akses ditolak."},401);
   const d=await readMediaDB(env),items=d.items.filter(x=>x.username===username).sort((a,b)=>Number(b.created_at)-Number(a.created_at)).map(({id,name,mime,size,created_at})=>({id,name,mime,size,created_at}));
   return json({items,total:items.length,used_bytes:items.reduce((n,x)=>n+Number(x.size||0),0),max_file_bytes:5*1024*1024,max_total_bytes:50*1024*1024});
  }
  if(path==="/media"&&request.method==="POST"){
   const username=await authenticate(request,env);if(!username)return json({error:"Akses ditolak."},401);
   const form=await request.formData(),file=form.get("file");
   if(!file||typeof file.arrayBuffer!=="function")return json({error:"File gambar tidak ditemukan."},400);
   const mime=String(file.type||"").toLowerCase(),extensions={"image/jpeg":"jpg","image/png":"png","image/webp":"webp","image/gif":"gif"};
   if(!extensions[mime])return json({error:"Format tidak didukung. Gunakan JPG, PNG, WEBP, atau GIF."},415);
   if(file.size<1||file.size>5*1024*1024)return json({error:"Ukuran file maksimal 5 MB."},413);
   const d=await readMediaDB(env),mine=d.items.filter(x=>x.username===username),used=mine.reduce((n,x)=>n+Number(x.size||0),0);
   if(mine.length>=50)return json({error:"Maksimal 50 file per akun."},409);
   if(used+file.size>50*1024*1024)return json({error:"Kuota Media Storage akun mencapai 50 MB."},413);
   const id=crypto.randomUUID().replace(/-/g,""),safeName=String(file.name||("media."+extensions[mime])).replace(/[^a-zA-Z0-9._ -]/g,"_").slice(0,100)||("media."+extensions[mime]),path="media/"+username+"/"+id+"."+extensions[mime];
   const bytes=new Uint8Array(await file.arrayBuffer()),content=bytesToBase64(bytes),url=githubContentUrl(env,path);
   const upload=await fetch(url,{method:"PUT",headers:githubJsonHeaders(env),body:JSON.stringify({message:"Upload AM media "+id,content})});
   const uploaded=await upload.json().catch(()=>({}));
   if(!upload.ok)throw new Error("GitHub media upload "+upload.status+": "+String(uploaded.message||"gagal").slice(0,200));
   const item={id,username,name:safeName,mime,size:file.size,created_at:Date.now(),path,sha:uploaded.content?.sha||""};
   await writeMediaDB(env,current=>({items:[...current.items.filter(x=>x.id!==item.id),item]}));
   return json({ok:true,item:{id,name:safeName,mime,size:file.size,created_at:item.created_at}},201);
  }
  const mediaContentMatch=path.match(/^\/media\/([a-f0-9]{32})\/content$/);
  if(mediaContentMatch&&request.method==="GET"){
   const username=await authenticate(request,env);if(!username)return json({error:"Akses ditolak."},401);
   const d=await readMediaDB(env),item=d.items.find(x=>x.id===mediaContentMatch[1]&&x.username===username);
   if(!item)return json({error:"Media tidak ditemukan."},404);
   const fileResponse=await fetch(githubContentUrl(env,item.path),{headers:githubRawHeaders(env)});
   if(!fileResponse.ok)return json({error:"File media tidak dapat diambil dari GitHub."},502);
   return new Response(fileResponse.body,{status:200,headers:{...cors,"Content-Type":item.mime,"Content-Disposition":"inline; filename*=UTF-8''"+encodeURIComponent(item.name),"Cache-Control":"private, max-age=60","X-Content-Type-Options":"nosniff"}});
  }
  const mediaDeleteMatch=path.match(/^\/media\/([a-f0-9]{32})$/);
  if(mediaDeleteMatch&&request.method==="DELETE"){
   const username=await authenticate(request,env);if(!username)return json({error:"Akses ditolak."},401);
   const d=await readMediaDB(env),item=d.items.find(x=>x.id===mediaDeleteMatch[1]&&x.username===username);
   if(!item)return json({error:"Media tidak ditemukan."},404);
   await writeMediaDB(env,current=>({items:current.items.filter(x=>x.id!==item.id)}));
   if(item.sha){
    const removed=await fetch(githubContentUrl(env,item.path),{method:"DELETE",headers:githubJsonHeaders(env),body:JSON.stringify({message:"Delete AM media "+item.id,sha:item.sha})});
    if(!removed.ok&&removed.status!==404)throw new Error("GitHub media delete "+removed.status);
   }
   return json({ok:true,deleted_id:item.id});
  }

  if(path==="/support"&&request.method==="GET"){const d=await readDB(env),saved=d.support_links&&typeof d.support_links==="object"?d.support_links:{},defaults={whatsapp:"https://whatsapp.com/channel/0029VbEJY22EquiKqSjJvr3U",telegram:"https://t.me/alightbotupdate"};return json({whatsapp:validSupportChannel(saved.whatsapp,"whatsapp")?saved.whatsapp:defaults.whatsapp,telegram:validSupportChannel(saved.telegram,"telegram")?saved.telegram:defaults.telegram,updated_at:Number(d.support_links_updated_at)||0});}
  if(path==="/support"&&request.method==="POST"){const username=await authenticate(request,env);if(!username)return json({error:"Akses ditolak."},401);const d=await readDB(env),actor=d.users.find(u=>String(u.username||"").toLowerCase()===username.toLowerCase());if(username.toLowerCase()!=="rappsxyz00"||roleRank(getRole(actor))!==4)return json({error:"Hanya akun developer utama yang bisa mengubah link CS."},403);const b=await request.json(),whatsapp=String(b.whatsapp||"").trim(),telegram=String(b.telegram||"").trim();if(!validSupportChannel(whatsapp,"whatsapp")||!validSupportChannel(telegram,"telegram"))return json({error:"Link WhatsApp atau Telegram tidak valid."},400);d.support_links={whatsapp,telegram};d.support_links_updated_at=Date.now();await writeDB(env,d);return json({ok:true,whatsapp,telegram,updated_at:d.support_links_updated_at});}
  if(path==="/activity"&&request.method==="GET"){const d=await readDB(env);const activities=(Array.isArray(d.activity_events)?d.activity_events:[]).slice(-12).reverse().map(x=>({label:String(x.label||"AM Premium berhasil dibuat").slice(0,120),username:String(x.username||""),action:String(x.action||"Berhasil Premium"),created_at:Number(x.created_at)||0}));return json({activities,updated_at:Date.now()});}
  if(path==="/announcements"&&request.method==="GET"){const username=await authenticate(request,env);if(!username)return json({error:"Akses ditolak."},401);const d=await readDB(env),user=d.users.find(u=>u.username===username);if(!user)return json({error:"Akun tidak ditemukan."},404);const now=Date.now(),expiry=86400000,readAt=user.read_announcements_at&&typeof user.read_announcements_at==="object"&&!Array.isArray(user.read_announcements_at)?{...user.read_announcements_at}:{},legacy=Array.isArray(user.read_announcements)?user.read_announcements:[];let changed=false;for(const id of legacy)if(!Object.prototype.hasOwnProperty.call(readAt,id)){readAt[id]=now;changed=true;}const hiddenIds=new Set(Array.isArray(user.hidden_announcements)?user.hidden_announcements:[]);for(const [id,at] of Object.entries(readAt)){if(!Number.isFinite(Number(at))||now-Number(at)>=expiry){delete readAt[id];hiddenIds.add(id);changed=true;}}const readIds=new Set(Object.keys(readAt));if(JSON.stringify(legacy)!==JSON.stringify([...readIds]))changed=true;user.read_announcements_at=readAt;user.read_announcements=[...readIds];user.hidden_announcements=[...hiddenIds];if(changed)await writeDB(env,d);const announcements=(Array.isArray(d.announcements)?d.announcements:[]).filter(x=>!hiddenIds.has(x.id)).slice(-50).reverse().map(x=>({...x,read:readIds.has(x.id),can_delete:roleRank(getRole(user))===4}));return json({announcements,unread_count:announcements.filter(x=>!x.read).length});}
  if(path==="/admin/users"&&request.method==="GET"){const username=await authenticate(request,env);if(!username)return json({error:"Akses ditolak."},401);const d=await readDB(env),actor=getRole(d.users.find(u=>u.username===username));if(roleRank(actor)<2)return json({error:"Akses ditolak."},403);return json({users:d.users.map(u=>({username:u.username,role:getRole(u),total_success:Number(u.total_success)||0,used_today:u.usage_date===jakartaDate()?Number(u.used_today)||0:0})).sort((a,b)=>a.username.localeCompare(b.username))});}
  if(path==="/admin/role"&&request.method==="POST"){const username=await authenticate(request,env);if(!username)return json({error:"Akses ditolak."},401);const b=await request.json(),targetName=cleanUsername(b.username),nextRole=String(b.role||"MEMBER").toUpperCase(),d=await readDB(env),actorUser=d.users.find(u=>u.username===username),actorRank=roleRank(getRole(actorUser));if(!targetName||!["MEMBER","PREMIUM","MODERATOR","ADMIN","DEVELOPER"].includes(nextRole))return json({error:"Data role tidak valid."},400);if(actorRank<2)return json({error:"Akses ditolak."},403);const target=d.users.find(u=>u.username.toLowerCase()===targetName.toLowerCase());if(!target)return json({error:"Pengguna tidak ditemukan."},404);const targetRole=getRole(target),targetRank=roleRank(targetRole),nextRank=roleRank(nextRole);if(target.username.toLowerCase()==="rappsxyz00"&&username.toLowerCase()!=="rappsxyz00")return json({error:"Akun pemilik utama dilindungi."},403);if(target.username.toLowerCase()===username.toLowerCase()&&username.toLowerCase()!=="rappsxyz00")return json({error:"Role akun sendiri tidak dapat diubah."},403);if(actorRank!==4&&(targetRank>=actorRank||nextRank>=actorRank))return json({error:"Lu hanya bisa mengelola role di bawah posisi lu."},403);target.role=nextRole;await writeDB(env,d);return json({ok:true,username:target.username,role:nextRole});}
  if(path==="/announcements"&&request.method==="POST"){const username=await authenticate(request,env);if(!username)return json({error:"Akses ditolak."},401);const d=await readDB(env),actor=d.users.find(u=>u.username===username),role=getRole(actor),rank=roleRank(role);if(rank<3)return json({error:"Hanya ADMIN dan DEVELOPER yang bisa membuat pengumuman."},403);const b=await request.json(),message=String(b.message||"").trim();if(!message||message.length>500)return json({error:"Pengumuman harus 1–500 karakter."},400);d.announcements=Array.isArray(d.announcements)?d.announcements:[];const post={id:crypto.randomUUID(),message,username,role,created_at:Date.now(),show_ticker:b.show_ticker!==false};d.announcements.push(post);if(d.announcements.length>100)d.announcements=d.announcements.slice(-100);await writeDB(env,d);return json({ok:true,announcement:post},201);}
  if(path==="/announcements/read"&&request.method==="POST"){const username=await authenticate(request,env);if(!username)return json({error:"Akses ditolak."},401);const b=await request.json(),ids=[...new Set((Array.isArray(b.ids)?b.ids:[b.id]).map(x=>String(x||"")).filter(Boolean))];if(!ids.length||ids.length>50)return json({error:"ID pengumuman tidak valid."},400);const d=await readDB(env),user=d.users.find(u=>u.username===username);if(!user)return json({error:"Akun tidak ditemukan."},404);const valid=new Set((Array.isArray(d.announcements)?d.announcements:[]).map(x=>x.id)),now=Date.now();user.read_announcements_at=user.read_announcements_at&&typeof user.read_announcements_at==="object"&&!Array.isArray(user.read_announcements_at)?user.read_announcements_at:{};for(const id of ids)if(valid.has(id))user.read_announcements_at[id]=now;user.read_announcements=Object.keys(user.read_announcements_at);await writeDB(env,d);return json({ok:true,read_count:user.read_announcements.length});}if(path==="/announcements/hide"&&request.method==="POST"){const username=await authenticate(request,env);if(!username)return json({error:"Akses ditolak."},401);const b=await request.json(),ids=[...new Set((Array.isArray(b.ids)?b.ids:[b.id]).map(x=>String(x||"")).filter(Boolean))];if(!ids.length||ids.length>50)return json({error:"ID pengumuman tidak valid."},400);const d=await readDB(env),user=d.users.find(u=>u.username===username);if(!user)return json({error:"Akun tidak ditemukan."},404);const valid=new Set((Array.isArray(d.announcements)?d.announcements:[]).map(x=>x.id));user.hidden_announcements=Array.isArray(user.hidden_announcements)?user.hidden_announcements:[];for(const id of ids)if(valid.has(id)&&!user.hidden_announcements.includes(id))user.hidden_announcements.push(id);if(user.hidden_announcements.length>200)user.hidden_announcements=user.hidden_announcements.slice(-200);await writeDB(env,d);return json({ok:true,hidden_count:user.hidden_announcements.length});}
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
},
async scheduled(controller,env){
 try{
  const d=await readDB(env),now=Date.now(),expiry=86400000;let changed=false;
  for(const user of d.users){
   const readAt=user.read_announcements_at&&typeof user.read_announcements_at==="object"&&!Array.isArray(user.read_announcements_at)?{...user.read_announcements_at}:{};
   const legacy=Array.isArray(user.read_announcements)?user.read_announcements:[];
   for(const id of legacy)if(!Object.prototype.hasOwnProperty.call(readAt,id)){readAt[id]=now;changed=true;}
   const hidden=new Set(Array.isArray(user.hidden_announcements)?user.hidden_announcements:[]);
   for(const [id,at] of Object.entries(readAt))if(!Number.isFinite(Number(at))||now-Number(at)>=expiry){delete readAt[id];hidden.add(id);changed=true;}
   const next=Object.keys(readAt);if(JSON.stringify(legacy)!==JSON.stringify(next))changed=true;
   if(legacy.length||Object.keys(readAt).length||user.read_announcements_at){user.read_announcements_at=readAt;user.read_announcements=next;}
   if(JSON.stringify(user.hidden_announcements||[])!==JSON.stringify([...hidden]))changed=true;
   user.hidden_announcements=[...hidden];
  }
  if(changed)await writeDB(env,d);
 }catch(error){console.error("[AM ANNOUNCEMENT CLEANUP]",String(error?.message||error));}
}
};
function getRole(user){if(!user)return "MEMBER";if(String(user.username||"").toLowerCase()==="rappsxyz00")return "DEVELOPER";const role=String(user.role||"MEMBER").toUpperCase();return ["MEMBER","PREMIUM","MODERATOR","ADMIN","DEVELOPER"].includes(role)?role:"MEMBER";}
function roleRank(role){return ({MEMBER:0,PREMIUM:1,MODERATOR:2,ADMIN:3,DEVELOPER:4})[role]??0;}
function announcementLabel(x){const role=String(x.role||"MEMBER").toUpperCase(),message=String(x.message||"").slice(0,500);return role==="DEVELOPER"?"[ PENGUMUMAN RESMI ] "+message+" [ DEVELOPER ]":"[ "+role+" ] "+message;}
function addActivityEvent(d,event){d.activity_events=Array.isArray(d.activity_events)?d.activity_events:[];d.activity_events.push({label:event.label,username:event.username||"",action:event.action||"Berhasil Premium",source:event.source,created_at:Date.now()});if(d.activity_events.length>40)d.activity_events=d.activity_events.slice(-40);}
function cleanUsername(v){v=String(v||"").trim();return /^[a-zA-Z0-9_]{3,24}$/.test(v)?v:null;}
function dailyLimit(e){const n=Number(e.DAILY_LIMIT||10);return Number.isInteger(n)&&n>0?n:10;}
function jakartaDate(){return new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Jakarta",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());}
function validSupportChannel(value,kind){try{const u=new URL(String(value||""));if(u.protocol!=="https:"||u.username||u.password)return false;return kind==="whatsapp"?/(^|\.)whatsapp\.com$/i.test(u.hostname)&&u.pathname.startsWith("/channel/"):/(^|\.)t\.me$/i.test(u.hostname)&&u.pathname.length>1;}catch{return false;}}
function validMagicLink(v){try{const u=new URL(v);return u.protocol==="https:"&&u.hostname==="alight-creative.firebaseapp.com"&&!u.username&&!u.password;}catch{return false;}}
async function providerRequest(id,action,payload,timeout){const s=SERVERS[id],controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeout);try{const r=await fetch(s.base+(action==="send"?s.send:s.verify),{method:"POST",headers:{"Content-Type":"application/json","User-Agent":UA},body:JSON.stringify(payload),signal:controller.signal});const raw=await r.text();let data;try{data=raw?JSON.parse(raw):{};}catch{data={message:raw.slice(0,400)};}if(!r.ok)throw new Error(String(data?.message||data?.error||"Provider HTTP "+r.status).slice(0,300));return{data,status:r.status};}finally{clearTimeout(timer);}}
async function readDB(e){if(!e.GITHUB_TOKEN)throw Error("GITHUB_TOKEN missing");const u="https://api.github.com/repos/"+e.GITHUB_OWNER+"/"+e.GITHUB_REPO+"/contents/users.json",r=await fetch(u,{headers:{Authorization:"Bearer "+e.GITHUB_TOKEN,Accept:"application/vnd.github+json","User-Agent":UA}}),raw=await r.text();let f;try{f=JSON.parse(raw);}catch{f=null;}if(!r.ok)throw Error("GitHub API "+r.status+": "+String(f?.message||raw).slice(0,300));if(!f||typeof f.content!=="string")throw Error("users.json content missing");const d=JSON.parse(atob(f.content.replace(/\n/g,"")));if(!d||!Array.isArray(d.users))throw Error("users.json format invalid");return{...d,users:d.users};}
async function writeDB(e,d){const u="https://api.github.com/repos/"+e.GITHUB_OWNER+"/"+e.GITHUB_REPO+"/contents/users.json",h={Authorization:"Bearer "+e.GITHUB_TOKEN,Accept:"application/vnd.github+json","Content-Type":"application/json","User-Agent":UA},g=await fetch(u,{headers:h});if(!g.ok)throw Error("GitHub file read "+g.status);const f=await g.json(),content=btoa(unescape(encodeURIComponent(JSON.stringify(d,null,2)+"\n"))),r=await fetch(u,{method:"PUT",headers:h,body:JSON.stringify({message:"Update AM Premium Free users",content,sha:f.sha})});if(!r.ok)throw Error("GitHub write "+r.status+": "+(await r.text()).slice(0,250));}

function githubContentUrl(e,path){return "https://api.github.com/repos/"+encodeURIComponent(e.GITHUB_OWNER)+"/"+encodeURIComponent(e.GITHUB_REPO)+"/contents/"+String(path).split("/").map(encodeURIComponent).join("/");}
function githubJsonHeaders(e){return{Authorization:"Bearer "+e.GITHUB_TOKEN,Accept:"application/vnd.github+json","Content-Type":"application/json","User-Agent":UA};}
function githubRawHeaders(e){return{Authorization:"Bearer "+e.GITHUB_TOKEN,Accept:"application/vnd.github.raw","User-Agent":UA};}
function bytesToBase64(bytes){let binary="";for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,Math.min(i+0x8000,bytes.length)));return btoa(binary);}
async function readMediaDB(e){
 if(!e.GITHUB_TOKEN)throw Error("GITHUB_TOKEN missing");
 const r=await fetch(githubContentUrl(e,"media.json"),{headers:githubJsonHeaders(e)});
 if(r.status===404)return{items:[]};
 const f=await r.json().catch(()=>({}));
 if(!r.ok)throw Error("GitHub media read "+r.status+": "+String(f.message||"failed").slice(0,200));
 if(typeof f.content!=="string")throw Error("media.json content missing");
 const d=JSON.parse(atob(f.content.replace(/\n/g,"")));
 if(!d||!Array.isArray(d.items))throw Error("media.json format invalid");
 return{items:d.items};
}
async function writeMediaDB(e,update){
 const url=githubContentUrl(e,"media.json");
 for(let attempt=0;attempt<4;attempt++){
  const current=await fetch(url,{headers:githubJsonHeaders(e)});
  let sha=null,latest={items:[]};
  if(current.ok){const f=await current.json();sha=f.sha;if(typeof f.content!=="string")throw Error("media.json content missing");latest=JSON.parse(atob(f.content.replace(/\\n/g,"")));if(!Array.isArray(latest.items))latest={items:[]};}
  else if(current.status!==404)throw Error("GitHub media read "+current.status);
  const next=typeof update==="function"?update(latest):update;
  const body={message:"Update AM Media Storage metadata",content:btoa(unescape(encodeURIComponent(JSON.stringify(next,null,2)+"\\n")))};
  if(sha)body.sha=sha;
  const saved=await fetch(url,{method:"PUT",headers:githubJsonHeaders(e),body:JSON.stringify(body)});
  if(saved.ok)return next;
  if(saved.status===409||saved.status===422){await new Promise(resolve=>setTimeout(resolve,100*(attempt+1)));continue;}
  const err=await saved.json().catch(()=>({}));
  throw Error("GitHub media metadata write "+saved.status+": "+String(err.message||"failed").slice(0,200));
 }
 throw Error("Media Storage sedang menerima perubahan lain. Coba ulangi.");
}

async function hashPassword(p){const iterations=100000,salt=crypto.getRandomValues(new Uint8Array(16)),k=await crypto.subtle.importKey("raw",new TextEncoder().encode(p),"PBKDF2",false,["deriveBits"]),bits=await crypto.subtle.deriveBits({name:"PBKDF2",salt,iterations,hash:"SHA-256"},k,256);return"pbkdf2$"+iterations+"$"+btoa(String.fromCharCode(...salt))+"$"+btoa(String.fromCharCode(...new Uint8Array(bits)));}
async function verifyPassword(p,v){try{const[t,i,s,h]=String(v||"").split("$"),iterations=Number(i);if(t!=="pbkdf2"||!Number.isInteger(iterations)||iterations<1||iterations>100000)return false;const salt=Uint8Array.from(atob(s),c=>c.charCodeAt(0)),expected=Uint8Array.from(atob(h),c=>c.charCodeAt(0)),k=await crypto.subtle.importKey("raw",new TextEncoder().encode(p),"PBKDF2",false,["deriveBits"]),bits=new Uint8Array(await crypto.subtle.deriveBits({name:"PBKDF2",salt,iterations,hash:"SHA-256"},k,256));return bits.length===expected.length&&bits.every((x,i)=>x===expected[i]);}catch{return false;}}
async function createSession(u,e){if(!e.SESSION_SECRET)throw Error("SESSION_SECRET missing");const p=btoa(u+"|"+(Date.now()+30*24*60*60*1000)),k=await crypto.subtle.importKey("raw",new TextEncoder().encode(e.SESSION_SECRET),{name:"HMAC",hash:"SHA-256"},false,["sign"]),s=await crypto.subtle.sign("HMAC",k,new TextEncoder().encode(p));return p+"."+btoa(String.fromCharCode(...new Uint8Array(s)));}
async function authenticate(r,e){try{const t=(r.headers.get("Authorization")||"").replace(/^Bearer\s+/i,""),[p,s]=t.split(".");if(!p||!s||!e.SESSION_SECRET)return null;const k=await crypto.subtle.importKey("raw",new TextEncoder().encode(e.SESSION_SECRET),{name:"HMAC",hash:"SHA-256"},false,["verify"]),ok=await crypto.subtle.verify("HMAC",k,Uint8Array.from(atob(s),c=>c.charCodeAt(0)),new TextEncoder().encode(p));if(!ok)return null;const[u,exp]=atob(p).split("|");return Number(exp)>Date.now()?u:null;}catch{return null;}}
function maskEmail(v){const[a,b]=String(v||"").split("@");if(!a||!b)return"email tidak tersedia";return a.slice(0,Math.min(2,a.length))+"***@"+b;}
async function notifyTelegram(e,d){if(!e.TELEGRAM_BOT_TOKEN||!e.TELEGRAM_NOTIFY_CHAT_ID)return false;const name=d.serverId==="server2"?"Server 2":d.serverId==="server3"?"Server 3":"Server 1",message=["⟡ CREATE AM SELESAI","","✓ Hasil: Berhasil","▣ Server: "+name,"⌁ Email: "+maskEmail(d.email),"♙ User web: "+d.username,"▦ Total berhasil user: "+d.totalSuccess,"⌗ "+new Date().toLocaleString("id-ID",{timeZone:"Asia/Jakarta"}),"","RAPPSXYZ • Notifikasi otomatis"].join("\n");try{const r=await fetch("https://api.telegram.org/bot"+e.TELEGRAM_BOT_TOKEN+"/sendMessage",{method:"POST",headers:{"Content-Type":"application/json","User-Agent":UA},body:JSON.stringify({chat_id:e.TELEGRAM_NOTIFY_CHAT_ID,text:message})}),j=await r.json().catch(()=>({}));return r.ok&&j.ok===true;}catch{return false;}}
