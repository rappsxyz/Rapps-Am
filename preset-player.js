/* RAPPSXYZ Preset Player — AM Runtime bridge */
const $pp=id=>document.getElementById(id);
const pp={am:null,loaded:false,playing:false,raf:0,duration:0,time:0,layers:[],selected:null,urls:new Set(),busy:false,zoom:1,capabilities:null};
const ppHas=name=>!!pp.am&&typeof pp.am[name]==="function";
const ppCall=(name,...args)=>{if(!ppHas(name))throw new Error("Fitur ini belum disediakan oleh AM Runtime ("+name+").");return pp.am[name](...args)};
function ppStatus(message,type=""){const el=$pp("ppStatus");if(el){el.textContent=message;el.className="pp-status"+(type?" is-"+type:"");}}
function ppFmt(ms){const s=Math.max(0,Number(ms)||0)/1000;return String(Math.floor(s/60)).padStart(2,"0")+":"+(s%60).toFixed(2).padStart(5,"0");}
function ppDownload(blob,name){if(!(blob instanceof Blob)||!blob.size)throw new Error("Runtime tidak menghasilkan file unduhan yang valid.");const previous=$pp("ppDownloadResult");if(previous){try{URL.revokeObjectURL(previous.dataset.objectUrl)}catch{}previous.remove();}const u=URL.createObjectURL(blob),a=document.createElement("a");pp.urls.add(u);a.id="ppDownloadResult";a.dataset.objectUrl=u;a.href=u;a.download=name;a.className="button button-dark";a.textContent="UNDUH HASIL EXPORT ↓";a.style.display="inline-flex";a.style.marginTop="14px";a.style.justifyContent="center";a.style.width="100%";const progress=$pp("ppProgress");if(progress)progress.after(a);else $pp("ppExport")?.after(a);ppStatus("Render selesai. Tekan tombol UNDUH HASIL EXPORT untuk menyimpan file.","ok");return a;}
function ppEnsureRuntime(){return new Promise((resolve,reject)=>{if(window.AMPP?.createAM)return resolve();let s=document.querySelector('script[data-am-runtime]');if(!s){s=document.createElement("script");s.src="https://am.zervida.my.id/cdn/am-runtime.js";s.dataset.amRuntime="1";s.async=true;document.head.append(s);}s.addEventListener("load",()=>window.AMPP?.createAM?resolve():reject(new Error("AM Runtime loaded, tetapi AMPP.createAM tidak tersedia.")),{once:true});s.addEventListener("error",()=>reject(new Error("Gagal memuat AM Runtime dari am.zervida.my.id.")),{once:true});});}
async function ppInitEngine(){if(pp.am)return pp.am;await ppEnsureRuntime();const stage=$pp("ppCanvas")?.parentElement;if(!stage)throw new Error("Preview stage tidak ditemukan.");stage.querySelector("#ppCanvas")?.remove();pp.am=window.AMPP.createAM({attribution:false,videoFallback:true,videoSeekTimeoutMs:15000,videoReadyTimeoutMs:10000});pp.am.mount(stage,{attribution:false});const canvas=pp.am.canvasElement||stage.querySelector("canvas");if(canvas){canvas.id="ppCanvas";canvas.setAttribute("aria-label","Alight Motion live preview");}if(pp.am.onLog)pp.unsubscribe=pp.am.onLog(entry=>{const msg=typeof entry==="string"?entry:entry?.message||entry?.text;if(msg)console.debug("[AM Runtime]",msg);});if(pp.am.getCapabilities)pp.capabilities=pp.am.getCapabilities();return pp.am;}
function ppSetBusy(on,label="Memproses preset…"){pp.busy=on;const b=$pp("ppImportUrl");if(b){b.disabled=on;b.textContent=on?"MEMPROSES…":"AMBIL PRESET DARI LINK ↗";}const f=$pp("ppFile");if(f)f.disabled=on;if(on)ppStatus(label);}
function ppLayerKey(l,i){return l.key??l.id??l.uuid??i;}
function ppLayerStart(l){return Number(l.startMs??l.startTimeMs??l.startTime??l.inPoint??0)||0;}
function ppLayerEnd(l,d){const v=Number(l.endMs??l.endTimeMs??l.endTime??l.outPoint);return Number.isFinite(v)&&v>0?v:d;}
function ppKeyframes(layer){const found=[];const scan=(v,path="",depth=0)=>{if(!v||depth>4)return;if(Array.isArray(v)){for(const x of v){if(x&&typeof x==="object"){const time=Number(x.timeMs??x.time??x.timestamp??x.frame);if(Number.isFinite(time)&&time>=0&&(Object.hasOwn(x,"value")||Object.hasOwn(x,"v")))found.push({time,value:x.value??x.v,path});else scan(x,path,depth+1);}}return;}if(typeof v==="object"){for(const [k,x] of Object.entries(v)){if(/keyframes?|points|animat/i.test(k))scan(x,path?path+"."+k:k,depth+1);}}};scan(layer);return found.sort((a,b)=>a.time-b.time);}
function ppBuildTimeline(){const tracks=$pp("ppTrackList");if(!tracks)return;tracks.replaceChildren();const head=document.createElement("div");head.className="pp-timeline-ruler";for(let i=0;i<=4;i++){const tick=document.createElement("span");tick.textContent=ppFmt(pp.duration*i/4);tick.style.left=(i*25)+"%";head.append(tick);}tracks.append(head);
pp.layers.forEach((l,i)=>{const row=document.createElement("div");row.className="pp-track"+(pp.selected===ppLayerKey(l,i)?" active":"");const name=document.createElement("button");name.type="button";name.className="pp-track-name";name.textContent=(l.name||l.label||l.id||"Layer "+(i+1)).slice(0,18);name.title=l.name||l.label||l.id||"Layer";name.addEventListener("click",()=>ppSelect(ppLayerKey(l,i)));const rail=document.createElement("div");rail.className="pp-track-rail";const bar=document.createElement("button");bar.type="button";bar.className="pp-track-bar";const start=Math.max(0,ppLayerStart(l)),end=Math.max(start,ppLayerEnd(l,pp.duration));bar.style.left=(pp.duration?start/pp.duration*100:0)+"%";bar.style.width=(pp.duration?Math.max(1,(end-start)/pp.duration*100):100)+"%";bar.title=(l.name||"Layer")+" · "+ppFmt(start)+" – "+ppFmt(end);bar.addEventListener("click",()=>{ppSelect(ppLayerKey(l,i));ppSeek(start)});rail.append(bar);for(const k of ppKeyframes(l)){const marker=document.createElement("button");marker.type="button";marker.className="pp-keyframe";marker.style.left=(pp.duration?Math.min(100,k.time/pp.duration*100):0)+"%";marker.title="Keyframe "+ppFmt(k.time);marker.addEventListener("click",()=>{ppSelect(ppLayerKey(l,i));ppSeek(k.time)});rail.append(marker);}const cursor=document.createElement("i");cursor.className="pp-track-playhead";cursor.style.left=(pp.duration?pp.time/pp.duration*100:0)+"%";rail.append(cursor);row.append(name,rail);tracks.append(row);});}
function ppUpdateState(){if(!pp.am)return;let s;try{s=ppCall("getState")}catch(e){ppStatus(e.message,"error");return;}pp.loaded=!!(s&&Number(s.width)>0&&Number(s.durationMs)>0);pp.duration=Number(s?.durationMs)||0;pp.time=Number(s?.currentTimeMs)||0;try{pp.layers=ppHas("getLayers")?(ppCall("getLayers")||[]):[]}catch(e){pp.layers=[];ppStatus("Proyek terbuka, tetapi layer gagal dibaca: "+e.message,"error");}
const textLayers=ppHas("getTextLayers")?(ppCall("getTextLayers")||[]):pp.layers.filter(x=>String(x.type).toLowerCase()==="text");const total=pp.layers.length,text=textLayers.length;let media=[];try{media=ppHas("getMediaSlots")?(ppCall("getMediaSlots")||[]):[]}catch{} ppRenderMedia(media);
$pp("ppEmpty")?.classList.toggle("hidden",pp.loaded);$pp("ppClear").disabled=!pp.loaded;$pp("ppExport").disabled=!pp.loaded;$pp("ppSeek").disabled=!pp.loaded;$pp("ppPlay").disabled=!pp.loaded;
$pp("ppSeek").max=String(pp.duration);$pp("ppSeek").value=String(pp.time);$pp("ppTimeLabel").textContent=ppFmt(pp.time)+" / "+ppFmt(pp.duration);
$pp("ppPreviewMeta").textContent=pp.loaded?(s.width+" × "+s.height+" · "+(s.fps||30)+" FPS"):"BELUM ADA PROYEK";if(ppHas("getPreviewResolution")&&$pp("ppPreviewResolution")){try{const pr=ppCall("getPreviewResolution");if(pr?.shortSide)$pp("ppPreviewResolution").value=String(pr.shortSide);}catch{}}
$pp("ppLayerCount").textContent=total+" ITEMS";$pp("ppStatLayers").textContent=total;$pp("ppStatText").textContent=text;$pp("ppStatMedia").textContent=media.length;$pp("ppStatOther").textContent=Math.max(0,total-text-media.length);
$pp("ppDuration").value=(pp.duration/1000).toFixed(2);$pp("ppDuration").disabled=true;$pp("ppFps").disabled=true;
const list=$pp("ppLayers");list.replaceChildren();if(!total){list.innerHTML='<div class="pp-empty-list">Runtime belum memberikan data layer untuk proyek ini.</div>';}else pp.layers.forEach((layer,i)=>{const key=ppLayerKey(layer,i),row=document.createElement("div");row.className="pp-layer"+(pp.selected===key?" active":"");const select=document.createElement("button");select.type="button";select.className="pp-layer-select";select.setAttribute("aria-label","Pilih layer "+(layer.name||layer.label||layer.id||i+1));const icon=document.createElement("span");icon.className="pp-layer-icon";icon.textContent=({text:"T",image:"▧",video:"▶",audio:"♫",shape:"◇",group:"▣"})[String(layer.type).toLowerCase()]||"◇";const copy=document.createElement("span");copy.className="pp-layer-copy";const strong=document.createElement("strong");strong.textContent=layer.name||layer.label||layer.id||"Layer "+(i+1);const small=document.createElement("small");small.textContent=String(layer.type||"LAYER").toUpperCase()+" · "+ppFmt(ppLayerStart(layer))+" – "+ppFmt(ppLayerEnd(layer,pp.duration));copy.append(strong,small);select.append(icon,copy);select.addEventListener("click",()=>ppSelect(key));const hidden=layer.visible===false||layer.hidden===true;const eye=document.createElement("button");eye.type="button";eye.className="pp-layer-visibility"+(hidden?" is-hidden":"");eye.textContent=hidden?"◉":"◉";eye.title=hidden?"Tampilkan layer":"Sembunyikan layer";eye.setAttribute("aria-label",eye.title);eye.setAttribute("aria-pressed",String(!hidden));eye.addEventListener("click",async()=>{eye.disabled=true;try{await ppCall("setLayerVisibility",key,hidden);ppUpdateState();ppStatus(hidden?"Layer ditampilkan kembali.":"Layer disembunyikan.","ok");}catch(error){ppStatus(error.message||"Gagal mengubah visibility layer.","error");eye.disabled=false;}});row.append(select,eye);list.append(row);});
ppRenderFonts();ppRenderAudioTracks();let choices=s.availableProjects||[];if(!choices.length&&ppHas("getAvailableProjects")){try{choices=ppCall("getAvailableProjects")||[]}catch{}}ppRenderProjectChoices(choices);if($pp("ppPreviewVolume")){$pp("ppPreviewVolume").value=String(s.volume??1);$pp("ppPreviewMuted").checked=!!s.muted;}ppBuildTimeline();if(pp.selected&&!pp.layers.some((l,i)=>ppLayerKey(l,i)===pp.selected))pp.selected=null;if(pp.selected)ppSelect(pp.selected);else $pp("ppInspector").innerHTML='<p class="pp-empty-list">Pilih layer untuk melihat properti yang tersedia.</p>';
$pp("ppExportNote").textContent=ppHas("renderVideo")?"Render dijalankan melalui AM Runtime. Pilihan yang belum didukung runtime tidak bisa digunakan.":"Fungsi ekspor video belum tersedia di runtime ini.";
}
function ppStorageSize(bytes){const n=Number(bytes)||0;return n>=1048576?(n/1048576).toFixed(1)+" MB":Math.max(1,Math.round(n/1024))+" KB";}
let ppStorageItems=[];
async function ppStorageLoad(){
 const root=$pp("amMediaGrid"),status=$pp("amMediaStatus"),count=$pp("amMediaCount"),upload=$pp("amMediaUpload");
 if(!root)return;
 if(!window.AMAPI?.isAuthenticated()){root.innerHTML='<p class="empty-state">Masuk ke akun AM untuk melihat media milikmu.</p>';if(status)status.textContent="Login diperlukan untuk mengakses penyimpanan.";if(upload)upload.disabled=true;if(count)count.textContent="0 FILE";return;}
 if(status)status.textContent="Memuat daftar media…";
 try{
  const data=await window.AMAPI.request("/media");
  ppStorageItems=Array.isArray(data.items)?data.items:[];
  if(count)count.textContent=ppStorageItems.length+" / 50 FILE";
  if(upload)upload.disabled=false;
  root.replaceChildren();
  if(!ppStorageItems.length){const empty=document.createElement("p");empty.className="empty-state";empty.textContent="Belum ada gambar tersimpan. Upload gambar pertama lu.";root.append(empty);}
  ppStorageItems.forEach(item=>{
   const card=document.createElement("article");card.className="am-media-item";
   const icon=document.createElement("div");icon.className="am-media-item-icon";icon.innerHTML='<i data-lucide="image"></i>';
   const copy=document.createElement("div");copy.className="am-media-item-copy";
   const name=document.createElement("strong");name.textContent=item.name||"Media";
   const meta=document.createElement("small");meta.textContent=String(item.mime||"IMAGE").replace("image/","").toUpperCase()+" · "+ppStorageSize(item.size);
   copy.append(name,meta);
   const del=document.createElement("button");del.type="button";del.className="am-media-delete";del.textContent="HAPUS";del.addEventListener("click",async()=>{
    if(!confirm("Hapus media ini dari penyimpanan akun?"))return;
    del.disabled=true;try{await window.AMAPI.request("/media/"+encodeURIComponent(item.id),{method:"DELETE"});await ppStorageLoad();ppStatus("Media berhasil dihapus dari library.","ok");}catch(e){if(status)status.textContent=e.message||"Gagal menghapus media.";del.disabled=false;}
   });
   card.append(icon,copy,del);root.append(card);
  });
  if(window.lucide)window.lucide.createIcons();
  if(status)status.textContent=ppStorageItems.length+" file tersimpan · "+ppStorageSize(data.used_bytes||0)+" dari 50 MB digunakan.";
 }catch(error){if(status)status.textContent=error.message||"Gagal memuat Media Storage.";root.innerHTML='<p class="empty-state">Media Storage belum dapat dimuat. Coba refresh.</p>';}
}
async function ppStorageUpload(files){
 const status=$pp("amMediaStatus"),button=$pp("amMediaUpload");
 if(!window.AMAPI?.isAuthenticated()){window.AMAPI?.openLogin?.();return;}
 if(!files.length)return;
 button.disabled=true;let done=0;
 try{
  for(const file of files){
   if(!/^image\/(jpeg|png|webp|gif)$/i.test(file.type)||file.size>5*1024*1024)throw new Error("Gunakan JPG, PNG, WEBP, atau GIF maksimal 5 MB per file.");
   const body=new FormData();body.append("file",file,file.name);
   if(status)status.textContent="Mengunggah "+file.name+" ("+(done+1)+"/"+files.length+")…";
   await window.AMAPI.request("/media",{method:"POST",body});done++;
  }
  if(status)status.textContent=done+" file berhasil disimpan.";
  await ppStorageLoad();
 }catch(error){if(status)status.textContent=(error.message||"Upload gagal.")+(done?" · "+done+" file berhasil diunggah sebelumnya.":"");}
 finally{button.disabled=false;}
}
async function ppApplyStoredMedia(item,slot,dialog){
 const button=dialog.querySelector("[data-media-id='"+item.id+"']");if(button)button.disabled=true;
 try{
  const response=await window.AMAPI.raw("/media/"+encodeURIComponent(item.id)+"/content");
  if(!response.ok){const data=await response.json().catch(()=>({}));throw new Error(data.error||"File media tidak dapat diunduh.");}
  const blob=await response.blob(),file=new File([blob],item.name||"am-media-image",{type:item.mime||blob.type||"image/png"});
  for(const id of slot.ids)await ppCall("applyMedia",id,file);
  await ppCall("waitReady");ppUpdateState();ppStatus("Media dari Storage berhasil diterapkan ke "+slot.ids.length+" slot.","ok");dialog.close();dialog.remove();
 }catch(error){ppStatus(error.message||"Gagal menerapkan media.","error");if(button)button.disabled=false;}
}
async function ppApplyLocalMedia(file,slot,dialog){
 if(!file)return;
 if(!/^image\\/(jpeg|png|webp|gif)$/i.test(file.type)){ppStatus("Pilih file gambar JPG, PNG, WEBP, atau GIF.","error");return;}
 try{
  ppStatus("Menerapkan "+file.name+"…");
  for(const id of slot.ids)await ppCall("applyMedia",id,file);
  await ppCall("waitReady");ppUpdateState();ppStatus("Foto dari perangkat berhasil diterapkan ke "+slot.ids.length+" slot.","ok");
  dialog.close();dialog.remove();
 }catch(error){ppStatus(error.message||"Gagal menerapkan foto dari perangkat.","error");}
}
function ppOpenMediaSource(slot){
 if(!ppHas("applyMedia")){ppStatus("AM Runtime belum mendukung penggantian media.","error");return;}
 if(String(slot.type||"").toLowerCase()==="video"){ppStatus("Penggantian video belum didukung.","error");return;}
 const dialog=document.createElement("dialog");dialog.className="pp-media-picker";
 const head=document.createElement("div");head.className="pp-media-picker-head";
 const title=document.createElement("strong");title.textContent="PILIH SUMBER FOTO";
 const close=document.createElement("button");close.type="button";close.textContent="×";close.setAttribute("aria-label","Tutup");close.addEventListener("click",()=>{dialog.close();dialog.remove();});
 head.append(title,close);
 const hint=document.createElement("p");hint.textContent="Pilih foto dari Media Storage atau langsung dari file perangkat.";
 const choices=document.createElement("div");choices.className="pp-media-picker-list";
 const storage=document.createElement("button");storage.type="button";storage.className="pp-media-picker-item";storage.innerHTML="<strong>PILIH DARI STORAGE</strong><small>Gunakan gambar yang sudah tersimpan di akun AM.</small>";
 storage.addEventListener("click",()=>{dialog.close();dialog.remove();ppOpenMediaPicker(slot);});
 const local=document.createElement("button");local.type="button";local.className="pp-media-picker-item";local.innerHTML="<strong>PILIH DARI FILE</strong><small>Buka galeri atau file di perangkat.</small>";
 const input=document.createElement("input");input.type="file";input.accept="image/jpeg,image/png,image/webp,image/gif";input.hidden=true;
 input.addEventListener("change",()=>{const file=input.files?.[0];if(file)ppApplyLocalMedia(file,slot,dialog);});
 local.addEventListener("click",()=>input.click());
 choices.append(storage,local,input);dialog.append(head,hint,choices);document.body.append(dialog);dialog.showModal();
}
function ppOpenMediaPicker(slot){
 const dialog=document.createElement("dialog");dialog.className="pp-media-picker";
 const head=document.createElement("div");head.className="pp-media-picker-head";
 const title=document.createElement("strong");title.textContent="PILIH DARI MEDIA STORAGE";
 const close=document.createElement("button");close.type="button";close.textContent="×";close.setAttribute("aria-label","Tutup");close.addEventListener("click",()=>{dialog.close();dialog.remove();});
 head.append(title,close);
 const hint=document.createElement("p");hint.textContent="Pilih gambar yang sudah tersimpan di akun lu.";
 const list=document.createElement("div");list.className="pp-media-picker-list";
 if(!ppStorageItems.length){const empty=document.createElement("p");empty.className="pp-empty-list";empty.textContent="Library masih kosong. Upload gambar melalui menu Media Storage.";list.append(empty);}
 ppStorageItems.forEach(item=>{
  const pick=document.createElement("button");pick.type="button";pick.className="pp-media-picker-item";pick.dataset.mediaId=item.id;
  const name=document.createElement("strong");name.textContent=item.name||"Media";
  const meta=document.createElement("small");meta.textContent=ppStorageSize(item.size)+" · "+String(item.mime||"image").replace("image/","").toUpperCase();
  pick.append(name,meta);pick.addEventListener("click",()=>ppApplyStoredMedia(item,slot,dialog));list.append(pick);
 });
 const footer=document.createElement("div");footer.className="pp-media-picker-foot";
 const manage=document.createElement("a");manage.href="/media";manage.textContent="BUKA MEDIA STORAGE ↗";
 footer.append(manage);dialog.append(head,hint,list,footer);document.body.append(dialog);dialog.showModal();
}
function ppRenderMedia(slots=[]){
 const root=$pp("ppMediaList");if(!root)return;root.replaceChildren();
 if(!pp.loaded){root.innerHTML='<div class="pp-empty-list">Import project terlebih dahulu untuk melihat media.</div>';return;}
 const groups=new Map();
 for(const slot of slots){const key=String(slot.url||slot.sourceUrl||slot.previewUrl||slot.name||slot.id||Math.random());if(!groups.has(key))groups.set(key,{...slot,ids:[]});groups.get(key).ids.push(slot.id);}
 const unique=[...groups.values()];
 if(!unique.length){root.innerHTML='<div class="pp-empty-list">Project ini tidak memiliki slot media gambar/video yang dapat diganti.</div>';return;}
 const heading=document.createElement("div");heading.className="pp-media-summary";heading.textContent=unique.length+" MEDIA UNIK · Media yang sama dikelompokkan";root.append(heading);
 unique.forEach((slot,index)=>{
  const card=document.createElement("article");card.className="pp-media-card";
  const thumb=document.createElement("div");thumb.className="pp-media-thumb";
  const preview=slot.previewUrl||slot.thumbnailUrl||slot.url;
  if(preview){const img=document.createElement("img");img.src=preview;img.alt=slot.name||("Media "+(index+1));thumb.append(img);}else{const icon=document.createElement("span");icon.textContent=String(slot.type).toLowerCase()==="video"?"▶":"▧";thumb.append(icon);}
  const info=document.createElement("div");info.className="pp-media-info";const top=document.createElement("div");top.className="pp-media-title";
  const kind=document.createElement("span");kind.className="pp-media-kind";kind.textContent=String(slot.type||"MEDIA").toUpperCase();
  const name=document.createElement("strong");name.textContent=slot.name||("Media "+(index+1));top.append(kind,name);
  const id=document.createElement("small");id.textContent=slot.ids.length+" slot terkait";
  const used=document.createElement("small");used.className="pp-media-used";used.textContent=slot.ids.length+" layer/slot menggunakan media ini";
  info.append(top,id,used);
  const replace=document.createElement("button");replace.type="button";replace.className="pp-media-replace";replace.disabled=String(slot.type||"").toLowerCase()==="video"||!(slot.replaceable??slot.isReplaceable??true)||!ppHas("applyMedia");replace.textContent="↻  PILIH DARI STORAGE";
  replace.addEventListener("click",()=>ppOpenMediaPicker(slot));
  const crop=document.createElement("button");crop.type="button";crop.className="pp-media-crop";crop.textContent="CROP";crop.disabled=!ppHas("cropMedia");
  crop.addEventListener("click",()=>{const raw=prompt("Crop normalized: x,y,w,h (0–1). Contoh: 0,0,1,1","0,0,1,1");if(raw===null)return;const v=raw.split(",").map(Number);if(v.length!==4||v.some(n=>!Number.isFinite(n)||n<0||n>1)||v[2]<=0||v[3]<=0||v[0]+v[2]>1||v[1]+v[3]>1){ppStatus("Crop harus berupa x,y,w,h ternormalisasi antara 0–1.","error");return;}ppAction("Crop media",()=>Promise.all(slot.ids.map(id=>ppCall("cropMedia",id,{x:v[0],y:v[1],w:v[2],h:v[3]}))));});
  card.append(thumb,info,replace,crop);root.append(card);
 });
}
function ppField(panel,label,value,readOnly=true){const field=document.createElement("label");field.className="pp-property-field";field.textContent=label;const input=document.createElement("input");input.value=value==null?"":String(value);input.readOnly=readOnly;field.append(input);panel.append(field);}
function ppSelect(key){
 pp.selected=key;const i=pp.layers.findIndex((l,n)=>ppLayerKey(l,n)===key);let l=pp.layers[i];if(ppHas("getLayer")){try{l=ppCall("getLayer",key)||l}catch{}}if(!l)return;const panel=$pp("ppInspector");panel.replaceChildren();
 const title=document.createElement("strong");title.textContent=l.name||l.label||l.id||"Layer";panel.append(title);
 const meta=document.createElement("small");meta.className="pp-empty-list";meta.textContent=String(l.type||"layer").toUpperCase()+" · "+(l.id||key);panel.append(meta);
 const addField=(label,value,fn,type="text")=>{const field=document.createElement("label");field.className="pp-property-field";field.textContent=label;const input=document.createElement(type==="textarea"?"textarea":"input");if(type!=="textarea")input.type=type;input.value=value==null?"":String(value);if(fn)input.addEventListener("change",()=>fn(input));else input.readOnly=true;field.append(input);panel.append(field);return input;};
 const run=async(label,fn)=>{try{await fn();await ppCall("waitReady");ppUpdateState();ppStatus(label+" berhasil diperbarui.","ok");}catch(e){ppStatus(e.message||label+" gagal.","error");}};
 if(String(l.type).toLowerCase()==="text"&&ppHas("setText"))addField("TEXT CONTENT",l.text??l.textContent??"",input=>run("Teks",()=>ppCall("setText",key,input.value)),"textarea");
 addField("LAYER NAME",l.name||l.label||"",null);
 addField("LAYER ID",l.id||key,null);
 const timing=l.timing||{};
 addField("WAKTU MULAI (MS)",timing.startTime??l.startTime??ppLayerStart(l),input=>{const v=Number(input.value);if(Number.isFinite(v))run("Timing",()=>ppCall("setLayerTiming",key,{startTime:v}));});
 addField("END TIME (MS)",timing.endTime??l.endTime??ppLayerEnd(l,pp.duration),input=>{const v=Number(input.value);if(Number.isFinite(v))run("Timing",()=>ppCall("setLayerTiming",key,{endTime:v}));});
 const isHidden = l.visible === false || l.hidden === true;
 const visibilityButton = document.createElement("button");
 visibilityButton.type = "button";
 visibilityButton.className = "pp-media-replace";
 visibilityButton.textContent = isHidden ? "TAMPILKAN LAYER" : "SEMBUNYIKAN LAYER";
 visibilityButton.setAttribute("aria-pressed", String(isHidden));
 visibilityButton.addEventListener("click", async () => {
  visibilityButton.disabled = true;
  try {
   await ppCall("setLayerVisibility", key, isHidden);
   await ppCall("waitReady");
   ppUpdateState();
   ppStatus(isHidden ? "Layer ditampilkan kembali." : "Layer berhasil disembunyikan.", "ok");
  } catch (e) {
   ppStatus(e.message || "Gagal mengubah visibility layer.", "error");
  } finally {
   visibilityButton.disabled = false;
  }
 });
 panel.append(visibilityButton);
 if(l.transform&&ppHas("setLayerTransform"))for(const [channel,label] of [["location","POSITION"],["scale","SCALE"],["rotation","ROTATION"],["opacity","OPACITY"]]){
  const raw=l.transform[channel]?.value??l.transform[channel];if(raw==null)continue;
  const value=Array.isArray(raw)?raw.join(","):raw;
  addField(label,value,input=>{const vals=input.value.split(",").map(Number);const next=Array.isArray(raw)?vals:vals[0];if(vals.length&&vals.every(Number.isFinite))run(label,()=>ppCall("setLayerTransform",key,{[channel]:next}));});
 }
 if(["audio","video"].includes(String(l.type).toLowerCase())&&ppHas("setLayerVolume"))addField("VOLUME (0–1)",l.volume??1,input=>{const v=Number(input.value);if(v>=0&&v<=1)run("Volume",()=>ppCall("setLayerVolume",key,v));},"number");
 if(ppHas("getEffects")){const effects=ppCall("getEffects",key)||[];const head=document.createElement("strong");head.textContent="EFFECTS · "+effects.length;panel.append(head);
  effects.forEach((effect,n)=>{const row=document.createElement("div");row.className="pp-effect-row";const label=document.createElement("span");label.textContent=effect.name||effect.id||("Effect "+(n+1));const toggle=document.createElement("input");toggle.type="checkbox";toggle.checked=effect.enabled!==false;toggle.addEventListener("change",()=>run("Effect",()=>ppCall("setEffectEnabled",key,effect.id??n,toggle.checked)));const remove=document.createElement("button");remove.type="button";remove.className="pp-effect-remove";remove.textContent="HAPUS";remove.disabled=!ppHas("removeEffect");remove.addEventListener("click",()=>run("Hapus efek",()=>ppCall("removeEffect",key,effect.id??n)));row.append(label,toggle,remove);panel.append(row);
   for(const param of effect.params||effect.parameters||[]){const pid=param.id??param.key;if(pid==null)continue;addField((param.name||pid).toString(),param.value,input=>run("Effect parameter",()=>ppCall("setEffectParam",key,effect.id??n,pid,Number(input.value))));}
  });
  if(ppHas("addEffect")){const add=document.createElement("button");add.type="button";add.className="pp-media-replace";add.textContent="TAMBAH EFEK";add.addEventListener("click",()=>{const id=prompt("Masukkan Effect ID yang tersedia di runtime:");if(id)run("Tambah efek",()=>ppCall("addEffect",key,id));});panel.append(add);}
 }
 const note=document.createElement("p");note.className="pp-empty-list";note.textContent="Perubahan langsung diterapkan ke AM Runtime.";panel.append(note);ppBuildTimeline();
}
async function ppLoad(source){if(!source)throw new Error("Sumber preset kosong.");ppStop();ppSetBusy(true,"Memuat proyek melalui AM Runtime…");try{const am=await ppInitEngine();if(typeof am.loadPreset!=="function")throw new Error("Runtime tidak menyediakan loadPreset().");await am.loadPreset(source);if(typeof am.waitReady==="function")await am.waitReady();pp.selected=null;ppUpdateState();if(!pp.loaded)throw new Error("Runtime menerima sumber, tetapi belum melaporkan project siap. Periksa format file/link.");ppStatus("Project berhasil dimuat · "+pp.layers.length+" layer terdeteksi.","ok");}finally{ppSetBusy(false);}}
async function ppImportFromURL(){const source=($pp("ppUrl")?.value||"").trim();if(!source){ppStatus("Tempel link preset terlebih dahulu.","error");return;}let url;try{url=new URL(source)}catch{ppStatus("Format link tidak valid.","error");return;}if(url.protocol!=="https:"){ppStatus("Gunakan link HTTPS.","error");return;}try{await ppLoad(source);}catch(e){ppStatus(e.message||"Import link gagal.","error");}}
function ppStop(){pp.playing=false;cancelAnimationFrame(pp.raf);if($pp("ppPlay"))$pp("ppPlay").textContent="PLAY ▶";try{pp.am?.pause?.()}catch{}}
async function ppSeek(value){if(!pp.am||!ppHas("seek"))return;const ms=Math.max(0,Math.min(pp.duration,Number(value)||0));try{await ppCall("seek",ms);pp.time=ms;$pp("ppTimeLabel").textContent=ppFmt(ms)+" / "+ppFmt(pp.duration);ppBuildTimeline();}catch(e){ppStatus(e.message,"error");}}
function ppTogglePlay(){if(!pp.am||!pp.loaded||!ppHas("play"))return;if(pp.playing){ppStop();return;}pp.playing=true;$pp("ppPlay").textContent="PAUSE Ⅱ";try{ppCall("play")}catch(e){ppStop();ppStatus(e.message,"error");return;}pp.raf=requestAnimationFrame(function tick(){if(!pp.playing)return;try{const s=ppCall("getState");pp.time=Number(s.currentTimeMs)||0;$pp("ppSeek").value=String(pp.time);$pp("ppTimeLabel").textContent=ppFmt(pp.time)+" / "+ppFmt(pp.duration);$pp("ppTrackList")?.querySelectorAll(".pp-track-playhead").forEach(cursor=>cursor.style.left=(pp.duration?pp.time/pp.duration*100:0)+"%");if(pp.time>=pp.duration){ppStop();ppUpdateState();return;}}catch(e){ppStop();ppStatus(e.message,"error");return;}pp.raf=requestAnimationFrame(tick);});}
async function ppExport(){
 if(!pp.am||!pp.loaded)return;const mode=$pp("ppOutput").value,progress=$pp("ppProgress"),bar=$pp("ppProgressBar"),label=$pp("ppProgressLabel");
 const downloadResult=async(result,fallbackName)=>{let blob=result instanceof Blob?result:result?.blob;if(!blob&&result?.blobUrl){const response=await fetch(result.blobUrl);if(!response.ok)throw new Error("Tidak dapat mengambil hasil render dari runtime.");blob=await response.blob();}if(!blob&&(typeof result==="string"||result?.base64)){const encoded=typeof result==="string"?result:result.base64;const raw=encoded.split(",").pop();const bytes=Uint8Array.from(atob(raw),c=>c.charCodeAt(0));blob=new Blob([bytes],{type:result?.mimeType||(fallbackName.endsWith(".png")?"image/png":"video/webm")});}if(!blob&&result instanceof ArrayBuffer)blob=new Blob([result],{type:fallbackName.endsWith(".png")?"image/png":"video/webm"});if(!blob)throw new Error("Render selesai, tetapi format hasil dari Runtime tidak dikenali. Tidak ada file unduhan yang dapat dibuat.");const type=String(result?.type||blob.type||"").toLowerCase();const name=type.includes("webm")?"rappsxyz-alight-motion-render.webm":type.includes("mp4")?"rappsxyz-alight-motion-render.mp4":fallbackName;ppDownload(blob,name);};
 progress.classList.remove("hidden");bar.style.width="0%";label.textContent=mode==="frame"?"Menyiapkan render PNG…":"Menyiapkan render video…";
 if($pp("ppDownloadResult")){$pp("ppDownloadResult").remove();}
 try{
  if(mode==="frame"){label.textContent="Merender frame PNG…";const frame=await ppCall("renderFrame",{timeMs:pp.time,height:Number($pp("ppResolution").value)||720,base64:false});await downloadResult(frame,"rappsxyz-preset-frame.png");bar.style.width="100%";label.textContent="SELESAI · 100% — File siap diunduh.";return;}
  const fps=Number($pp("ppExportFps").value)||30,height=Number($pp("ppResolution").value)||720;
  label.textContent="Memeriksa dukungan encoder…";
  const support=await ppCall("checkExportSupport",{height,fps,needAudio:!!ppCall("getState")?.hasAudio});
  if(support?.mode==="none")throw new Error(support.reason||"Browser tidak mendukung ekspor video.");
  bar.style.width="0%";label.textContent="Rendering video… 0%";if($pp("ppCancelExport"))$pp("ppCancelExport").hidden=false;
  const result=await ppCall("renderVideo",{height,fps,quality:"high",audio:true,onProgress:p=>{const state=ppHas("getRenderProgress")?ppCall("getRenderProgress"):p;const raw=Number(state.progressPct??state.progress??p.progressPct??p.progress??0);const pct=raw<=1?raw*100:raw;const safe=Math.max(0,Math.min(100,pct));bar.style.width=safe+"%";label.textContent=p.statsText||p.message||("Rendering video… "+Math.round(safe)+"%");}});
  const ext=String(result?.type||result?.blob?.type||"").includes("webm")?"webm":"mp4";await downloadResult(result,ext==="webm"?"rappsxyz-alight-motion-render.webm":"rappsxyz-alight-motion-render.mp4");bar.style.width="100%";label.textContent="SELESAI · 100% — File siap diunduh.";
 }catch(e){label.textContent="RENDER GAGAL — "+(e.message||"Terjadi kesalahan.");ppStatus(e.message||"Export gagal.","error");}finally{if($pp("ppCancelExport"))$pp("ppCancelExport").hidden=true;}
}

async function ppClear(){ppStop();if(pp.unsubscribe){try{pp.unsubscribe()}catch{}pp.unsubscribe=null;}try{pp.am?.destroy?.()}catch{}pp.am=null;pp.loaded=false;pp.layers=[];pp.selected=null;pp.duration=0;const stage=$pp("ppCanvas")?.parentElement;if(stage&&!stage.querySelector("#ppCanvas")){const canvas=document.createElement("canvas");canvas.id="ppCanvas";canvas.width=540;canvas.height=960;stage.prepend(canvas);}ppUpdateState();$pp("ppEmpty")?.classList.remove("hidden");ppStatus("Project dibersihkan.");}
function ppBuildAdvancedUI(){
 const stage=$pp("ppCanvas")?.parentElement; if(!stage||$pp("ppPreviewControls"))return;
 const controls=document.createElement("section");controls.id="ppPreviewControls";controls.className="pp-advanced-controls comic-card";
 controls.innerHTML='<div class="card-top"><span>PENGATURAN PREVIEW</span><span class="card-symbol">◉</span></div><div class="pp-advanced-grid"><label>RESOLUSI PREVIEW<select id="ppPreviewResolution"><option value="240">240p · Rendah</option><option value="360">360p</option><option value="480" selected>480p · Sedang</option><option value="720">720p · Tinggi</option></select></label><label>VOLUME PREVIEW<input id="ppPreviewVolume" type="range" min="0" max="1" step="0.05" value="1"></label><label class="pp-check-field"><input id="ppPreviewMuted" type="checkbox"> MATIKAN AUDIO</label></div>';
 stage.after(controls);
 const audio=document.createElement("section");audio.id="ppAudioPanel";audio.className="pp-advanced-controls comic-card";
 audio.innerHTML='<div class="card-top"><span>AUDIO PROYEK</span><span class="card-symbol">♫</span></div><div class="pp-advanced-grid"><label>GANTI AUDIO<input id="ppAudioFile" type="file" accept="audio/*"></label><button id="ppRestoreAudio" type="button" class="button button-outline">KEMBALIKAN AUDIO ASLI</button></div><div id="ppAudioTracks" class="pp-font-list"></div>';
 $pp("ppMediaList")?.parentElement?.append(audio);
 const fonts=document.createElement("section");fonts.id="ppFontsPanel";fonts.className="pp-advanced-controls comic-card";
 fonts.innerHTML='<div class="card-top"><span>DAFTAR FONT</span><span class="card-symbol">T</span></div><div id="ppFontList" class="pp-font-list"><span class="pp-empty-list">Masukkan proyek untuk melihat font.</span></div>';
 $pp("ppInspector")?.parentElement?.append(fonts);
 const cancel=document.createElement("button");cancel.id="ppCancelExport";cancel.type="button";cancel.className="button button-outline";cancel.textContent="BATALKAN RENDER";cancel.hidden=true;cancel.addEventListener("click",()=>ppAction("Cancel render",()=>ppCall("cancelRender")));$pp("ppExport")?.parentElement?.append(cancel);
 const effects=document.createElement("section");effects.id="ppSceneEffects";effects.className="pp-advanced-controls comic-card";
 effects.innerHTML='<div class="card-top"><span>EFEK ADEGAN</span><span class="card-symbol">✦</span></div><label class="pp-check-field"><input id="ppEffectsEnabled" type="checkbox" checked> AKTIFKAN SEMUA EFEK</label>';
 $pp("ppInspector")?.parentElement?.append(effects);
 $pp("ppPreviewResolution").addEventListener("change",e=>ppAction("Preview resolution",()=>ppCall("setPreviewResolution",Number(e.target.value))));
 $pp("ppPreviewVolume").addEventListener("input",e=>{if(ppHas("setPreviewVolume"))ppCall("setPreviewVolume",Number(e.target.value));});
 $pp("ppPreviewMuted").addEventListener("change",e=>ppAction("Mute",()=>ppCall("setPreviewMuted",e.target.checked)));
 $pp("ppAudioFile").addEventListener("change",e=>{const file=e.target.files?.[0];if(file)ppAction("Audio project",()=>ppCall("setAudio",file));e.target.value="";});
 $pp("ppRestoreAudio").addEventListener("click",()=>ppAction("Audio original",()=>ppCall("setAudio",null)));
 $pp("ppEffectsEnabled").addEventListener("change",e=>ppAction("Scene effects",()=>ppCall("setEffectsEnabled",e.target.checked)));
}
async function ppAction(label,fn){try{await fn();await ppCall("waitReady");ppUpdateState();ppStatus(label+" berhasil diperbarui.","ok");}catch(e){ppStatus(e.message||label+" gagal.","error");}}
function ppRenderFonts(){
 const root=$pp("ppFontList");if(!root||!ppHas("getFonts"))return;const fonts=ppCall("getFonts")||[];root.replaceChildren();
 if(!fonts.length){root.textContent="Tidak ada font terdeteksi.";return;}
 fonts.forEach(font=>{const row=document.createElement("div");row.className="pp-font-row";const name=document.createElement("span");name.textContent=font.name||font.family||font.id||"Font";const status=document.createElement("small");status.textContent=font.loaded?"LOADED":"MISSING";const input=document.createElement("input");input.type="file";input.accept=".ttf,.otf,.woff,.woff2,font/*";input.addEventListener("change",e=>{const file=e.target.files?.[0];if(file)ppAction("Font",()=>ppCall("loadFont",font.name||font.family||font.id,file));});row.append(name,status,input);root.append(row);});
}
function ppRenderAudioTracks(){
 const root=$pp("ppAudioTracks");if(!root||!ppHas("getAudioTracks"))return;const tracks=ppCall("getAudioTracks")||[];root.replaceChildren();
 const label=document.createElement("small");label.textContent=tracks.length+" AUDIO TRACK(S)";root.append(label);
 tracks.forEach(track=>{const row=document.createElement("div");row.className="pp-font-row";row.textContent=track.name||track.label||track.id||"Audio layer";root.append(row);});
}
function ppRenderProjectChoices(projects=[]){
 let select=$pp("ppProjectChoice");if(!select){select=document.createElement("select");select.id="ppProjectChoice";select.className="pp-project-choice";select.setAttribute("aria-label","Pilih proyek dari tautan");$pp("ppImportUrl")?.parentElement?.append(select);select.addEventListener("change",()=>{if(select.value)ppAction("Project",()=>ppCall("selectProject",select.value));});}
 select.replaceChildren();if(!projects.length){select.classList.add("hidden");return;}select.classList.remove("hidden");
 const first=document.createElement("option");first.value="";first.textContent="Pilih proyek dari tautan…";select.append(first);
 projects.forEach(project=>{const option=document.createElement("option");option.value=project.name||project.id||project;option.textContent=project.title||project.name||project.id||String(project);select.append(option);});
}
function ppInit(){
 const mediaInput=$pp("amMediaFiles"),mediaUpload=$pp("amMediaUpload"),mediaRefresh=$pp("amMediaRefresh");
 if(mediaInput&&mediaUpload){
  mediaInput.addEventListener("change",()=>{mediaUpload.disabled=!mediaInput.files?.length;const status=$pp("amMediaStatus");if(status&&mediaInput.files?.length)status.textContent=mediaInput.files.length+" file dipilih. Tekan UPLOAD MEDIA untuk menyimpan.";});
  mediaUpload.addEventListener("click",async()=>{const files=Array.from(mediaInput.files||[]);await ppStorageUpload(files);mediaInput.value="";mediaUpload.disabled=true;});
  mediaRefresh?.addEventListener("click",ppStorageLoad);
 }
 window.addEventListener("am:auth",()=>ppStorageLoad());
 window.addEventListener("am:page",event=>{if(event.detail?.page==="media-storage")ppStorageLoad();});
 if(!$pp("ppFile")){if(window.AMAPI?.isAuthenticated())ppStorageLoad();return;}
 ppBuildAdvancedUI();

 $pp("ppFile").addEventListener("change",async e=>{const file=e.target.files?.[0];if(file)try{if(!/\.xml$/i.test(file.name)&&!file.type.includes("xml"))throw new Error("Pilih file XML proyek Alight Motion.");await ppLoad(file);}catch(err){ppStatus(err.message,"error");}e.target.value="";});
 $pp("ppImportUrl").addEventListener("click",ppImportFromURL);$pp("ppUrl").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();ppImportFromURL();}});
 $pp("ppClear").addEventListener("click",ppClear);$pp("ppPlay").addEventListener("click",ppTogglePlay);
 $pp("ppSeek").addEventListener("input",e=>{$pp("ppTrackList")?.querySelectorAll(".pp-track-playhead").forEach(cursor=>cursor.style.left=(pp.duration?Number(e.target.value)/pp.duration*100:0)+"%");});
 $pp("ppSeek").addEventListener("change",e=>ppSeek(e.target.value));$pp("ppExport").addEventListener("click",ppExport);
 ppUpdateState();
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",ppInit,{once:true});else ppInit();
window.RAPPSXYZPresetPlayer={version:"1.1.0",getState:()=>({loaded:pp.loaded,layers:pp.layers.length,runtime:!!pp.am,capabilities:pp.am?Object.fromEntries(["loadPreset","getState","getCapabilities","getLayers","getLayer","getTextLayers","getMediaSlots","applyMedia","cropMedia","setAudio","getAudioTracks","loadFont","getFonts","setText","setLayerTransform","setLayerTiming","setLayerVisibility","setLayerVolume","getEffects","setEffectsEnabled","setEffectEnabled","setEffectParam","addEffect","removeEffect","seek","play","pause","setPreviewResolution","getPreviewResolution","setPreviewVolume","setPreviewMuted","renderFrame","renderVideo","checkExportSupport","cancelRender","getRenderProgress"].map(k=>[k,typeof pp.am[k]==="function"])):{}}),getRuntime:()=>pp.am};
