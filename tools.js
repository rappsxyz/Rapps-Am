// RAPPSXYZ Toolbox: AM Finder, AM Bulk, TikTok Downloader.
const $t = id => document.getElementById(id);
const page = $t("page-tools");
if (page) {
page.insertAdjacentHTML("beforeend", `
<div class="toolbox-intro"><p>Tiga alat RAPPSXYZ ada di sini. Gunakan hanya untuk akun dan konten yang boleh kamu akses.</p><span>RAPPSXYZ / AM TOOLBOX</span></div>
<div class="tools-grid">
<article class="tool-panel"><div class="tool-kicker">TOOL / 001 · PRESET SEARCH</div><h2>AM <span>Finder.</span></h2><p>Tempel link video TikTok untuk mencari tautan preset Alight Motion yang dibagikan.</p><form id="amFindForm" class="tool-form"><label>LINK VIDEO TIKTOK<input id="amFindUrl" type="url" placeholder="https://www.tiktok.com/@user/video/..." required></label><button class="button button-red full" id="amFindSubmit">CARI PRESET ↗</button></form><div class="tool-result" id="amFindStatus" aria-live="polite">Masukkan link TikTok untuk mulai mencari.</div><div class="amfind-results" id="amFindResults"></div><small class="tool-attribution">Hasil pencarian mengikuti ketersediaan API dan tautan preset yang dibagikan secara publik.</small></article>
<article class="tool-panel"><div class="tool-kicker">TOOL / 002 · TEMPORARY MAIL</div><h2>AM <span>Bulk.</span></h2><p>Buat alamat email sementara, periksa pesan masuk, dan baca isi pesan.</p><button class="button button-red full" id="tempCreate">BUAT EMAIL BARU ↗</button><div class="temp-mailbox"><span class="temp-label">EMAIL AKTIF</span><div class="temp-address" id="tempAddress">Belum ada email</div><div class="temp-meta" id="tempExpiry">Buat email untuk memulai.</div><div class="temp-controls"><button class="button button-outline" id="tempCopy" disabled>SALIN</button><button class="button button-dark" id="tempRefresh" disabled>CEK INBOX ↻</button><button class="button button-red" id="tempUseForPremium" type="button" disabled>PAKAI UNTUK AM PREM ↗</button></div></div><div class="tool-result temp-inbox" id="tempInbox" aria-live="polite">Pesan masuk akan muncul di sini.</div><div class="temp-read" id="tempRead"></div><small class="tool-attribution">Jangan gunakan email sementara untuk akun penting, data pribadi, atau pemulihan akun.</small></article>
<article class="tool-panel tiktok-panel"><div class="tool-kicker">TOOL / 003 · VIDEO & AUDIO</div><h2>TikTok <span>Downloader.</span></h2><p>Ambil pilihan video atau audio MP3 dari tautan TikTok publik. Pastikan kamu memiliki hak untuk menggunakan kontennya.</p><form id="ttDownloadForm" class="tool-form"><label>LINK VIDEO TIKTOK<input id="ttDownloadUrl" type="url" placeholder="https://vt.tiktok.com/..." required></label><button class="button button-red full" id="ttDownloadSubmit">PROSES LINK ↗</button></form><div class="tool-result" id="ttDownloadStatus" aria-live="polite">Tempel tautan TikTok untuk melihat file yang tersedia.</div><div class="tt-download-results" id="ttDownloadResults"></div><small class="tool-attribution">Hasil unduhan bergantung pada layanan sumber.</small></article>
</div>`);
const json = async (url, options={}, timeout=30000) => {
 const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),timeout);
 try { const response=await fetch(url,{...options,signal:controller.signal,headers:{Accept:"application/json",...(options.headers||{})}}); const raw=await response.text(); let data; try{data=JSON.parse(raw)}catch{data=raw} if(!response.ok)throw new Error(data?.message||data?.error||"HTTP "+response.status); return data; }
 finally{clearTimeout(timer)}
};
const busy=(button,on,label)=>{if(on){button.dataset.old=button.textContent;button.disabled=true;button.textContent=label||"MEMPROSES…"}else{button.disabled=false;if(button.dataset.old)button.textContent=button.dataset.old;delete button.dataset.old}};
const err=(el,e)=>el.textContent=e?.name==="AbortError"?"Waktu permintaan habis. Coba lagi.":(e?.message||"Layanan sedang tidak tersedia.") ;
const validTikTok=value=>{try{const u=new URL(value);return /^https?:$/.test(u.protocol)&&/(^|\.)tiktok\.com$/i.test(u.hostname)}catch{return false}};
const allowedPreset=value=>{try{const u=new URL(value);return /^https?:$/.test(u.protocol)&&/(^|\.)((alightcreative\.com)|(alight\.link)|(alightmotion\.com)|(drive\.google\.com)|(docs\.google\.com)|(mediafire\.com)|(mega\.nz)|(dropbox\.com)|(gofile\.io)|(terabox\.com)|(sfile\.mobi))$/i.test(u.hostname)}catch{return false}};

// AM FINDER: two public lookup sources, merge and deduplicate links.
$t("amFindForm").addEventListener("submit",async e=>{
 e.preventDefault();const url=$t("amFindUrl").value.trim(),status=$t("amFindStatus"),out=$t("amFindResults"),btn=$t("amFindSubmit");
 if(!validTikTok(url)){status.textContent="Masukkan URL TikTok yang valid.";return}
 busy(btn,true,"MENCARI PRESET…");status.textContent="Menghubungi sumber pencarian preset…";out.replaceChildren();
 const engines=[
 async()=>{const d=await json("https://apiii-xrina.my.id/search/amfinder?url="+encodeURIComponent(url),{},35000);if(d?.status!==true||!d.data)throw new Error(d?.message||"Rin API tidak menemukan preset.");const v=d.data.video||{},s=v.stats||{};return{source:"Rin API",title:v.title||"",author:d.data.author||"",links:(d.data.presetLinks||[]).map(x=>({label:x.title||x.type||"Preset Alight Motion",url:x.url})).filter(x=>allowedPreset(x.url))}},
 async()=>{const d=await json("https://preset-finder.izzcs.my.id/?cari="+encodeURIComponent(url),{headers:{Accept:"application/json, text/html;q=0.9, */*;q=0.8"}},45000);const raw=typeof d==="string"?d:JSON.stringify(d);let parsed=d;if(typeof d==="string"){try{parsed=JSON.parse(d)}catch{parsed=null}}const strings=[];const walk=(v,n=0)=>{if(n>8||v==null)return;if(typeof v==="string")strings.push(v);else if(Array.isArray(v))v.forEach(x=>walk(x,n+1));else if(typeof v==="object")Object.values(v).forEach(x=>walk(x,n+1))};walk(parsed||raw.replace(/&amp;/g,"&"));const found=new Set();strings.forEach(v=>(v.match(/https?:\/\/[^\s"'<>\\)]+/g)||[]).forEach(x=>found.add(x.replace(/[.,;]+$/,""))));const links=[...found].filter(allowedPreset).map(x=>({label:/alightcreative\.com|alight\.link|alightmotion\.com/i.test(new URL(x).hostname)?"Preset Alight Motion":"File preset / XML",url:x}));if(!links.length)throw new Error("Preset Finder tidak menemukan tautan preset.");const field=(...keys)=>{for(const scope of [parsed,parsed?.data,parsed?.result])if(scope&&typeof scope==="object")for(const k of keys)if(typeof scope[k]==="string"&&scope[k].trim())return scope[k].trim();return""};return{source:"Preset Finder",title:field("title","judul","caption","desc"),author:field("author","creator","username","nickname"),links}}
 ];
 try{
  const settled=await Promise.allSettled(engines.map(fn=>fn())),good=settled.filter(x=>x.status==="fulfilled").map(x=>x.value),unique=new Map();
  good.flatMap(x=>x.links).forEach(x=>{const k=x.url.replace(/#.*$/,"").replace(/\/+$/,"").toLowerCase();if(!unique.has(k))unique.set(k,x)});
  const links=[...unique.values()];if(!links.length)throw settled.find(x=>x.status==="rejected")?.reason||new Error("Preset belum ditemukan.");
  const meta=[good.find(x=>x.title)?.title,good.find(x=>x.author)?.author?"Creator: "+good.find(x=>x.author).author:""].filter(Boolean).join(" · ");
  status.textContent="Ditemukan "+links.length+" tautan · Sumber: "+good.map(x=>x.source).join(" + ");
  if(meta){const p=document.createElement("p");p.className="amfind-meta";p.textContent=meta;out.append(p)}
  links.forEach((x,i)=>{const card=document.createElement("div");card.className="amfind-link";const name=document.createElement("strong");name.textContent=(i+1)+". "+x.label;const link=document.createElement("span");link.textContent=x.url;const a=document.createElement("a");a.href=x.url;a.target="_blank";a.rel="noopener noreferrer";a.textContent="BUKA PRESET ↗";card.append(name,link,a);out.append(card)});
 }catch(e){err(status,e)}finally{busy(btn,false)}
});

// AM BULK: Tempail mailbox token is kept in this browser profile.
const STORE="rappsxyz_am_bulk_mailboxes_v1";
const getMails=()=>{try{const x=JSON.parse(localStorage.getItem(STORE)||"[]");return Array.isArray(x)?x:[]}catch{return[]}};
let mailbox=getMails()[0]||null;
const renderMail=()=>{$t("tempAddress").textContent=mailbox?.email||"Belum ada email";$t("tempExpiry").textContent=mailbox?.deletedIn?"Masa aktif hingga: "+mailbox.deletedIn:"Buat email untuk memulai.";$t("tempRefresh").disabled=!mailbox?.token;$t("tempCopy").disabled=!mailbox?.email};
renderMail();
$t("tempUseForPremium").disabled = !mailbox?.email;
$t("tempCreate").addEventListener("click",async()=>{const b=$t("tempCreate"),box=$t("tempInbox");busy(b,true,"MEMBUAT EMAIL…");box.textContent="Meminta alamat email sementara…";$t("tempRead").replaceChildren();try{const d=await json("https://tempail.top/api/email/create/ApiTempail",{method:"POST",headers:{"Content-Type":"application/json"},body:"null"},25000);if(d?.status!=="success"||!d.data?.email||!d.data?.email_token)throw new Error(d?.message||"Penyedia tidak mengembalikan email.");mailbox={email:d.data.email,token:d.data.email_token,deletedIn:d.data.deleted_in,createdAt:Date.now()};const all=getMails().filter(x=>x.email!==mailbox.email);all.unshift(mailbox);localStorage.setItem(STORE,JSON.stringify(all.slice(0,5)));renderMail();$t("tempUseForPremium").disabled=false;box.textContent="Email berhasil dibuat. Tekan CEK INBOX untuk memeriksa pesan."}catch(e){err(box,e)}finally{busy(b,false)}});
$t("tempCopy").addEventListener("click",async()=>{if(!mailbox?.email)return;try{await navigator.clipboard.writeText(mailbox.email);$t("tempCopy").textContent="TERSALIN ✓";setTimeout(()=>$t("tempCopy").textContent="SALIN",1500)}catch{$t("tempInbox").textContent="Clipboard tidak tersedia. Pilih alamat lalu salin manual."}});
async function readTemp(id){
 const output=$t("tempRead");output.replaceChildren();output.textContent="Memuat isi pesan…";
 try{
  const data=await json("https://tempail.top/api/message/"+encodeURIComponent(id)+"/ApiTempail",{},20000);
  if(data?.status!=="success"||!data.data?.[0])throw new Error(data?.message||"Pesan tidak tersedia.");
  const message=data.data[0],raw=String(message.content||"");
  const title=document.createElement("strong");title.textContent=message.subject||"(Tanpa subjek)";
  const sender=document.createElement("small");sender.textContent="Dari: "+(message.from_email||message.from||"-")+" · "+(message.receivedAt||"");
  const body=document.createElement("pre");body.className="temp-message-body";
  let plain=raw;try{const parsed=new DOMParser().parseFromString(raw,"text/html");plain=parsed.body?.textContent||raw;}catch{}
  body.textContent=plain.replace(/\s+\n/g,"\n").trim()||"(Pesan kosong)";
  output.replaceChildren(title,sender,body);
  const links=new Set();
  try{const parsed=new DOMParser().parseFromString(raw,"text/html");parsed.querySelectorAll("a[href]").forEach(a=>{try{const u=new URL(a.href);if(u.protocol==="https:"&&u.hostname==="alight-creative.firebaseapp.com")links.add(u.href)}catch{}})}catch{}
  (raw.match(/https:\/\/alight-creative\.firebaseapp\.com\/[^\s<>]+/g)||[]).forEach(link=>{const clean=link.replace(/[),.;]+$/,"");try{const u=new URL(clean);if(u.protocol==="https:"&&u.hostname==="alight-creative.firebaseapp.com")links.add(clean)}catch{}});
  if(links.size){
   const heading=document.createElement("strong");heading.textContent="MAGIC LINK TERDETEKSI";output.append(heading);
   links.forEach(link=>{
    const actions=document.createElement("div");actions.className="temp-link-actions";
    const anchor=document.createElement("a");anchor.href=link;anchor.target="_blank";anchor.rel="noopener noreferrer";anchor.textContent="BUKA MAGIC LINK ↗";
    const copy=document.createElement("button");copy.type="button";copy.className="button button-outline";copy.textContent="SALIN MAGIC LINK";
    copy.addEventListener("click",async()=>{try{await navigator.clipboard.writeText(link);copy.textContent="TERSALIN ✓"}catch{copy.textContent="SALIN MANUAL"}});
    const use=document.createElement("button");use.type="button";use.className="button button-red";use.textContent="PAKAI DI AM PREM";
    use.addEventListener("click",()=>window.dispatchEvent(new CustomEvent("am-bulk-use-magic-link",{detail:{email:mailbox?.email,link}})));
    actions.append(anchor,copy,use);output.append(actions);
   });
  }
 }catch(error){output.textContent=error?.message||"Isi pesan tidak dapat dimuat."}
}
$t("tempUseForPremium").addEventListener("click",()=>{if(!mailbox?.email)return;window.dispatchEvent(new CustomEvent("am-bulk-use-email",{detail:{email:mailbox.email}}));});
$t("tempRefresh").addEventListener("click",async()=>{if(!mailbox?.token)return;const b=$t("tempRefresh"),box=$t("tempInbox");busy(b,true,"MEMERIKSA…");box.textContent="Memuat inbox…";$t("tempRead").replaceChildren();try{const d=await json("https://tempail.top/api/messages/"+encodeURIComponent(mailbox.token)+"/ApiTempail",{},20000);if(d?.status!=="success")throw new Error(d?.message||"Gagal mengambil inbox.");const messages=d.data?.messages||[];box.replaceChildren();const h=document.createElement("p");h.className="temp-inbox-heading";h.textContent="INBOX · "+(d.data.mailbox||mailbox.email)+" · "+messages.length+" pesan";box.append(h);if(!messages.length){const p=document.createElement("p");p.className="tool-empty";p.textContent="Belum ada pesan masuk.";box.append(p)}messages.forEach(m=>{const row=document.createElement("div");row.className="temp-message";const subject=document.createElement("strong");subject.textContent=m.subject||"(Tanpa subjek)";const from=document.createElement("small");from.textContent=m.from_email||m.from||"Pengirim tidak diketahui";const btn=document.createElement("button");btn.type="button";btn.className="button button-outline";btn.textContent="BACA PESAN";btn.addEventListener("click",()=>readTemp(m.id));row.append(subject,from,btn);box.append(row)})}catch(e){err(box,e)}finally{busy(b,false)}});

// TikTok downloader: show an inline preview and download media without leaving the toolbox.
const downloadMedia=async(item,button)=>{
 const old=button.textContent;button.disabled=true;button.textContent="MENYIAPKAN…";
 try{
  const response=await fetch(item.url,{mode:"cors"});
  if(!response.ok)throw new Error("HTTP "+response.status);
  const blob=await response.blob();
  if(!blob.size)throw new Error("File kosong.");
  const ext=item.type==="audio"?"mp3":"mp4";
  const objectUrl=URL.createObjectURL(blob),a=document.createElement("a");
  a.href=objectUrl;a.download="Rappsxyz-TikTok-"+Date.now()+"."+ext;
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(objectUrl),60000);
  button.textContent="BERHASIL ✓";
 }catch(error){
  const fallback=document.createElement("a");fallback.href=item.url;fallback.target="_blank";fallback.rel="noopener noreferrer";fallback.className="tt-direct-fallback";fallback.textContent="BUKA FILE MEDIA ↗";
  button.insertAdjacentElement("afterend",fallback);
  button.textContent="UNDUHAN LANGSUNG DIBATASI";
  status.textContent="Browser atau server media membatasi unduhan langsung. Gunakan tautan file media di samping tombol; ini bukan halaman downloader.";
 }finally{button.disabled=false;if(button.textContent==="MENYIAPKAN…")button.textContent=old}
};
$t("ttDownloadForm").addEventListener("submit",async e=>{
 e.preventDefault();
 const url=$t("ttDownloadUrl").value.trim(),status=$t("ttDownloadStatus"),out=$t("ttDownloadResults"),b=$t("ttDownloadSubmit");
 if(!validTikTok(url)){status.textContent="Masukkan URL TikTok yang valid.";return}
 busy(b,true,"MEMPROSES LINK…");status.textContent="Mengambil informasi video…";out.replaceChildren();
 try{
  let media=[],title="",author="",provider="",cover="";
  try{
   const d=await json("https://api.yuulabs.web.id/api/downloader/tiktok?url="+encodeURIComponent(url),{},35000);
   if(!d?.status||!d.result)throw new Error(d?.message||"YuuLabs tidak mengembalikan media.");
   const r=d.result;title=r.description||"";author=r.author||"";cover=r.cover||r.coverUrl||r.thumbnail||"";provider="YuuLabs";
   if(r.videoUrl)media.push({type:"video",label:"Video tanpa watermark",url:r.videoUrl});
   if(r.hdVideo)media.push({type:"video",label:"Video HD",url:r.hdVideo});
   if(r.audioUrl)media.push({type:"audio",label:"Audio MP3",url:r.audioUrl});
  }catch(primary){
   const endpoint="https://www.tikwm.com/api/?url="+encodeURIComponent(url)+"&count=12&cursor=0&web=1&hd=1";
   const d=await json(endpoint,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded;charset=UTF-8"},body:""},35000);
   const r=d?.data;if(!r)throw new Error(primary?.message||d?.msg||"TikTok API tidak mengembalikan data.");
   title=r.title||"";author=r.author?.nickname||r.author?.unique_id||"";cover=r.cover||r.origin_cover||"";provider="TikWM";
   const abs=x=>{try{return new URL(x,"https://www.tikwm.com").href}catch{return""}};
   if(r.hdplay)media.push({type:"video",label:"Video HD",url:abs(r.hdplay)});
   if(r.play)media.push({type:"video",label:"Video tanpa watermark",url:abs(r.play)});
   const audio=r.music_info?.play||r.music;if(audio)media.push({type:"audio",label:"Audio MP3",url:abs(audio)});
  }
  media=media.filter(x=>/^https?:\/\//i.test(x.url||""));
  if(!media.length)throw new Error("Link unduhan tidak ditemukan untuk video ini.");
  const video=media.find(x=>x.type==="video");
  status.textContent="Media ditemukan · "+provider+(author?" · @"+author:"");
  const preview=document.createElement("section");preview.className="tt-preview";
  if(video){
   const player=document.createElement("video");player.className="tt-preview-video";player.controls=true;player.playsInline=true;player.preload="metadata";player.src=video.url;
   if(cover&&/^https?:\/\//i.test(cover))player.poster=cover;
   preview.append(player);
  }
  const info=document.createElement("div");info.className="tt-preview-info";
  const heading=document.createElement("strong");heading.textContent=title||"VIDEO TIKTOK";
  const byline=document.createElement("small");byline.textContent=(author?"@"+author+" · ":"")+provider;
  info.append(heading,byline);preview.append(info);
  const actions=document.createElement("div");actions.className="tt-media-actions";
  media.forEach(item=>{
   const wrap=document.createElement("div");wrap.className="tt-media-action";
   const label=document.createElement("span");label.textContent=item.label;
   const button=document.createElement("button");button.type="button";button.className="button button-red full";button.textContent="DOWNLOAD "+(item.type==="audio"?"MP3":"VIDEO")+" ↓";
   button.addEventListener("click",()=>downloadMedia(item,button));
   wrap.append(label,button);actions.append(wrap);
  });
  preview.append(actions);out.append(preview);
 }catch(e){err(status,e)}finally{busy(b,false)}
});
}
