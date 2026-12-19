/* RAPPSXYZ Preset Player — browser-side compatibility engine.
 * Parses generic XML project structures and ZIP-based project bundles.
 * This is a diagnostic/early renderer, not a complete Alight Motion renderer.
 */
const $pp = id => document.getElementById(id);
const ppState = {
  doc:null, xmlName:"project.xml", sourceName:"", zipFiles:new Map(), layers:[],
  selected:null, overrides:new Map(), urls:new Set(), duration:5, time:0, playing:false,
  playRAF:0, lastFrame:0, width:1080, height:1920, exporting:false
};
const PP_MEDIA_EXT=/\.(png|jpe?g|webp|gif|bmp|avif|mp4|mov|webm|m4v|mp3|wav|m4a|aac|ogg)(?:[?#].*)?$/i;
const PP_IMAGE_EXT=/\.(png|jpe?g|webp|gif|bmp|avif)(?:[?#].*)?$/i;
const PP_VIDEO_EXT=/\.(mp4|mov|webm|m4v)(?:[?#].*)?$/i;
const PP_AUDIO_EXT=/\.(mp3|wav|m4a|aac|ogg)(?:[?#].*)?$/i;
const ppEsc = value => String(value??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
function ppStatus(message,type=""){
  const el=$pp("ppStatus");if(!el)return;
  el.textContent=message;el.className="pp-status"+(type?" is-"+type:"");
}
function ppDownload(blob,name){
  const url=URL.createObjectURL(blob);ppState.urls.add(url);
  const a=document.createElement("a");a.href=url;a.download=name;document.body.append(a);a.click();a.remove();
  setTimeout(()=>{URL.revokeObjectURL(url);ppState.urls.delete(url)},30000);
}
function ppAttr(element,names){
  for(const name of names){if(element.hasAttribute(name))return{name,value:element.getAttribute(name)};}
  return null;
}
function ppLayerId(el,index){return el.getAttribute("id")||el.getAttribute("uuid")||el.getAttribute("name")||"layer-"+index;}
function ppClassify(el){
  const tag=el.localName.toLowerCase(), attrs=[...el.attributes].map(a=>[a.name.toLowerCase(),a.value]);
  const values=attrs.map(x=>x[1]);
  const path=attrs.find(([k,v])=>(/source|src|path|file|uri|asset|media|resource|href/i.test(k)&&v&&PP_MEDIA_EXT.test(v))||PP_MEDIA_EXT.test(v));
  const pathValue=path?.[1]||"";
  const declaredType=String(el.getAttribute("type")||el.getAttribute("kind")||el.getAttribute("mediaType")||"").toLowerCase();
  if(PP_IMAGE_EXT.test(pathValue)||/image|bitmap|photo|picture/.test(tag)||declaredType==="image")return{type:"image",path};
  if(PP_VIDEO_EXT.test(pathValue)||/video|movie|footage/.test(tag)||declaredType==="video")return{type:"video",path};
  if(PP_AUDIO_EXT.test(pathValue)||/audio|sound|music/.test(tag)||declaredType==="audio")return{type:"audio",path};
  const textAttr=attrs.find(([k,v])=>/^(text|string|content|caption|title)$/i.test(k)&&String(v).trim());
  if(textAttr||/(^|[_-])text(layer|object)?$/i.test(tag)||tag==="text"||declaredType==="text")return{type:"text",textAttr};
  const hasTransform=attrs.some(([k])=>/^(x|y|width|height|rotation|scale|opacity|alpha|start|duration|end|in|out)$/i.test(k));
  if(pathValue)return{type:"media",path};
  if(/layer|shape|group|solid|rectangle|ellipse|vector|composition|clip/.test(tag)||hasTransform)return{type:"other"};
  return null;
}
function ppParseXML(xmlText){
  const doc=new DOMParser().parseFromString(xmlText,"application/xml");
  const error=doc.querySelector("parsererror");
  if(error)throw new Error("XML tidak valid: "+(error.textContent||"periksa struktur file").slice(0,180));
  const all=[...doc.getElementsByTagName("*")],layers=[];
  all.forEach((el,index)=>{
    const kind=ppClassify(el);if(!kind)return;
    const id=ppLayerId(el,index),attrs=[...el.attributes];
    const name=el.getAttribute("name")||el.getAttribute("label")||el.getAttribute("title")||el.localName+" "+(layers.length+1);
    const textNode=kind.type==="text"&&!kind.textAttr?[...el.childNodes].find(n=>n.nodeType===Node.TEXT_NODE&&n.nodeValue.trim()):null;
    const timeAttr=ppAttr(el,["start","startTime","in","begin"]);
    const durationAttr=ppAttr(el,["duration","length"]);
    const endAttr=ppAttr(el,["end","out"]);
    const start=Math.max(0,Number(timeAttr?.value)||0);
    const duration=Number(durationAttr?.value);
    const end=endAttr?Math.max(start,Number(endAttr.value)||0):(Number.isFinite(duration)&&duration>0?start+duration:Infinity);
    layers.push({id,el,index,type:kind.type,name,tag:el.localName,textAttr:kind.textAttr?.[0]||null,textNode,
      text:kind.textAttr?.[1]??textNode?.nodeValue?.trim()??(kind.type==="text"?el.textContent.trim():""),
      pathAttr:kind.path?.[0]||null,path:kind.path?.[1]||"",start,end,sourcePath:kind.path?.[1]||"",
      media:null,override:null,visible:true});
  });
  const root=doc.documentElement, rootAttrs=[...root.attributes];
  const getNum=names=>{for(const n of names){const a=rootAttrs.find(x=>x.name.toLowerCase()===n.toLowerCase());if(a&&Number(a.value)>0)return Number(a.value)}return 0};
  let width=getNum(["width","canvasWidth","projectWidth"]),height=getNum(["height","canvasHeight","projectHeight"]);
  if(!width||!height){const dim=all.find(el=>el!==root&&el.hasAttribute("width")&&el.hasAttribute("height"));if(dim){width=Number(dim.getAttribute("width"));height=Number(dim.getAttribute("height"));}}
  return{doc,layers,width:width||1080,height:height||1920};
}
async function ppReadZip(file){
  if(!window.JSZip)throw new Error("Library ZIP belum termuat. Coba XML langsung atau refresh halaman.");
  const zip=await JSZip.loadAsync(file,{checkCRC32:false});
  const entries=Object.values(zip.files).filter(x=>!x.dir);
  if(entries.length>500)throw new Error("Package memiliki terlalu banyak file (maksimum 500).");
  const xmlEntries=entries.filter(x=>/\.xml$/i.test(x.name)).sort((a,b)=>((/project|preset|composition/i.test(b.name)?1:0)-(/project|preset|composition/i.test(a.name)?1:0)));
  if(!xmlEntries.length)throw new Error("Tidak ditemukan file XML di dalam package. Format ini mungkin bukan ZIP/XML yang didukung.");
  const xmlEntry=xmlEntries[0],xmlText=await xmlEntry.async("string");
  ppState.zipFiles.clear();
  for(const entry of entries){if(entry===xmlEntry)continue;if(PP_MEDIA_EXT.test(entry.name)){try{ppState.zipFiles.set(entry.name,await entry.async("blob"))}catch{}}}
  return{xmlText,xmlName:xmlEntry.name,mediaCount:ppState.zipFiles.size};
}
function ppFindZipMedia(path){
  if(!path)return null;
  const clean=path.replace(/\\/g,"/").replace(/^\.\//,"");
  if(ppState.zipFiles.has(clean))return ppState.zipFiles.get(clean);
  const base=clean.split("/").pop().toLowerCase();
  for(const [name,blob] of ppState.zipFiles)if(name.split("/").pop().toLowerCase()===base)return blob;
  return null;
}
async function ppImportFromURL(){
  const input=$pp("ppUrl"),button=$pp("ppImportUrl"),source=(input?.value||"").trim();
  if(!source){ppStatus("Tempel link preset terlebih dahulu.","error");return;}
  let parsed;try{parsed=new URL(source)}catch{ppStatus("Format link tidak valid.","error");return;}
  if(parsed.protocol!=="https:"){ppStatus("Gunakan link HTTPS.","error");return;}
  button.disabled=true;button.textContent="MENGAMBIL PRESET…";ppStatus("Menghubungi importer dan mengambil file preset…");
  try{
    const endpoint="https://rapps-am-preset-importer.rappsxyz.workers.dev/?url="+encodeURIComponent(source);
    const response=await fetch(endpoint,{method:"GET",headers:{Accept:"application/octet-stream, application/json"}});
    if(!response.ok){let message="Gagal mengambil preset dari link (HTTP "+response.status+").";try{const data=await response.json();if(data.error)message=data.error+(data.hint?" "+data.hint:"");}catch{}throw new Error(message);}
    const blob=await response.blob();if(!blob.size)throw new Error("File dari link kosong.");
    const filename=response.headers.get("X-Preset-Filename")||"linked-preset.xml";
    await ppImport(new File([blob],filename,{type:blob.type||"application/xml"}));
  }catch(error){ppStatus(error.message||"Import dari link gagal.","error");}
  finally{button.disabled=false;button.textContent="AMBIL PRESET DARI LINK ↗";}
}
async function ppImport(file){
  ppStop();
  ppState.urls.forEach(URL.revokeObjectURL);ppState.urls.clear();
  ppState.doc=null;ppState.layers=[];ppState.selected=null;ppState.overrides.clear();ppState.zipFiles.clear();
  let xmlText="",mediaCount=0,xmlName=file.name;
  const isZip=/\.zip$|\.alight$|\.amp$/i.test(file.name);
  try{
    if(file.size>150*1024*1024)throw new Error("Ukuran file terlalu besar. Batas import awal adalah 150 MB.");
    if(isZip){const result=await ppReadZip(file);xmlText=result.xmlText;xmlName=result.xmlName;mediaCount=result.mediaCount;}
    else if(/\.xml$/i.test(file.name)||file.type.includes("xml")||file.type.startsWith("text/"))xmlText=await file.text();
    else throw new Error("Format belum dikenali. Gunakan XML atau project package ZIP yang berisi XML.");
    const parsed=ppParseXML(xmlText);
    ppState.doc=parsed.doc;ppState.layers=parsed.layers;ppState.xmlName=xmlName;ppState.sourceName=file.name;
    ppState.width=parsed.width;ppState.height=parsed.height;
    const media=ppState.layers.filter(x=>["image","video","audio","media"].includes(x.type));
    for(const layer of media){const blob=ppFindZipMedia(layer.path);if(blob&&layer.type==="image"){layer.media=await ppMakeImage(blob);}}
    ppState.duration=ppDetectDuration(parsed.doc,parsed.layers);
    ppState.time=0;
    ppRenderAll();
    const textCount=ppState.layers.filter(x=>x.type==="text").length;
    ppStatus("Berhasil membaca "+file.name+" · "+ppState.layers.length+" kandidat layer · "+textCount+" teks · "+media.length+" media"+(mediaCount?" · "+mediaCount+" file media di package":""),"ok");
  }catch(error){ppState.doc=null;ppState.layers=[];ppRenderAll();ppStatus(error.message||"Preset gagal dibaca.","error");}
}
function ppDetectDuration(doc,layers){
  const root=doc.documentElement;
  for(const key of ["duration","durationSeconds","length","totalDuration"]){const value=Number(root.getAttribute(key));if(value>0&&value<3600)return value;}
  const ends=layers.map(x=>x.end).filter(Number.isFinite);
  return Math.max(5,...ends,5);
}
function ppMakeImage(blob){
  return new Promise(resolve=>{
    const url=URL.createObjectURL(blob);ppState.urls.add(url);
    const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>resolve(null);img.src=url;
  });
}
function ppRenderAll(){
  const has=!!ppState.doc;
  $pp("ppEmpty").classList.toggle("hidden",has);
  $pp("ppClear").disabled=!has;$pp("ppExport").disabled=!has;
  $pp("ppSeek").disabled=!has;$pp("ppPlay").disabled=!has;
  $pp("ppDuration").disabled=!has;$pp("ppFps").disabled=!has;
  $pp("ppResolution").disabled=!has;$pp("ppExportFps").disabled=!has;$pp("ppOutput").disabled=!has;
  const text=ppState.layers.filter(x=>x.type==="text").length;
  const media=ppState.layers.filter(x=>["image","video","audio","media"].includes(x.type)).length;
  $pp("ppStatLayers").textContent=ppState.layers.length;$pp("ppStatText").textContent=text;
  $pp("ppStatMedia").textContent=media;$pp("ppStatOther").textContent=ppState.layers.length-text-media;
  $pp("ppLayerCount").textContent=ppState.layers.length+" ITEMS";
  $pp("ppPreviewMeta").textContent=has?(ppState.width+" × "+ppState.height):"NO PROJECT";
  $pp("ppSeek").max=String(ppState.duration);$pp("ppSeek").value=String(ppState.time);
  $pp("ppDuration").value=String(ppState.duration);
  $pp("ppLayers").replaceChildren();
  if(!has){$pp("ppLayers").innerHTML='<div class="pp-empty-list">Belum ada layer yang dibaca.</div>';$pp("ppTrackList").textContent="Tracks will appear after import.";$pp("ppInspector").innerHTML='<p class="pp-empty-list">Pilih layer untuk mengubah properti.</p>';ppDraw();ppTimeLabel();return;}
  ppState.layers.forEach(layer=>{
    const button=document.createElement("button");button.type="button";button.className="pp-layer"+(ppState.selected===layer.id?" active":"");
    const icon=document.createElement("span");icon.className="pp-layer-icon";icon.textContent=({text:"T",image:"▧",video:"▶",audio:"♫",media:"◇",other:"▣"})[layer.type]||"◇";
    const copy=document.createElement("span");copy.className="pp-layer-copy";
    const strong=document.createElement("strong");strong.textContent=layer.name;
    const small=document.createElement("small");small.textContent=layer.type.toUpperCase()+" · "+layer.tag;
    copy.append(strong,small);button.append(icon,copy);button.addEventListener("click",()=>ppSelect(layer.id));$pp("ppLayers").append(button);
  });
  $pp("ppTrackList").replaceChildren();
  ppState.layers.slice(0,40).forEach(layer=>{
    const row=document.createElement("div");row.className="pp-track";
    const name=document.createElement("span");name.textContent=layer.name.slice(0,16);
    const bar=document.createElement("div");const fill=document.createElement("i");
    const start=Math.max(0,Math.min(ppState.duration,layer.start||0));
    const end=Number.isFinite(layer.end)?Math.min(ppState.duration,layer.end):ppState.duration;
    fill.style.marginLeft=(start/ppState.duration*100)+"%";fill.style.width=Math.max(2,(end-start)/ppState.duration*100)+"%";
    bar.append(fill);row.append(name,bar);$pp("ppTrackList").append(row);
  });
  if(ppState.selected&&!ppState.layers.some(x=>x.id===ppState.selected))ppState.selected=null;
  if(ppState.selected)ppSelect(ppState.selected);else $pp("ppInspector").innerHTML='<p class="pp-empty-list">Pilih layer untuk mengubah properti.</p>';
  ppDraw();ppTimeLabel();
}
function ppSelect(id){
  ppState.selected=id;const layer=ppState.layers.find(x=>x.id===id);if(!layer)return;
  $pp("ppLayers").querySelectorAll(".pp-layer").forEach((el,i)=>el.classList.toggle("active",ppState.layers[i]?.id===id));
  const panel=$pp("ppInspector");panel.replaceChildren();
  const title=document.createElement("strong");title.textContent=layer.name;panel.append(title);
  const type=document.createElement("small");type.className="pp-empty-list";type.textContent=layer.type.toUpperCase()+" / "+layer.tag;panel.append(type);
  if(layer.type==="text"){
    const field=document.createElement("label");field.className="pp-property-field";field.textContent="TEXT CONTENT";
    const input=document.createElement("textarea");input.value=layer.text;input.addEventListener("input",()=>{layer.text=input.value;if(layer.textAttr)layer.el.setAttribute(layer.textAttr,input.value);else if(layer.textNode)layer.textNode.nodeValue=input.value;ppDraw();});
    field.append(input);panel.append(field);
  }
  if(["image","video","audio","media"].includes(layer.type)){
    const wrap=document.createElement("label");wrap.className="pp-replace";
    const strong=document.createElement("strong");strong.textContent="REPLACE MEDIA";
    const input=document.createElement("input");input.type="file";input.accept=layer.type==="image"?"image/*":layer.type==="audio"?"audio/*":layer.type==="video"?"video/*":"image/*,video/*,audio/*";
    const note=document.createElement("small");note.textContent=layer.path||"No source path detected";
    input.addEventListener("change",async()=>{const file=input.files?.[0];if(!file)return;const url=URL.createObjectURL(file);ppState.urls.add(url);layer.override={file,url};if(file.type.startsWith("image/"))layer.media=await ppMakeImage(file);else layer.media=null;ppDraw();note.textContent="Replacement: "+file.name;});
    wrap.append(strong,input,note);panel.append(wrap);
  }
  const nameField=document.createElement("label");nameField.className="pp-property-field";nameField.textContent="LAYER LABEL";
  const nameInput=document.createElement("input");nameInput.value=layer.name;nameInput.addEventListener("change",()=>{layer.name=nameInput.value;if(layer.el.hasAttribute("name"))layer.el.setAttribute("name",layer.name);else if(layer.el.hasAttribute("label"))layer.el.setAttribute("label",layer.name);ppRenderAll()});nameField.append(nameInput);panel.append(nameField);
  const timing=document.createElement("div");timing.className="pp-empty-list";timing.textContent="Visible range: "+layer.start.toFixed(2)+"s – "+(Number.isFinite(layer.end)?layer.end.toFixed(2):"project end")+"s";panel.append(timing);
}
function ppDraw(){
  const canvas=$pp("ppCanvas"),ctx=canvas.getContext("2d");if(!ctx)return;
  if(ppState.doc){const previewWidth=540,previewHeight=Math.max(180,Math.round(previewWidth*ppState.height/ppState.width));if(canvas.width!==previewWidth||canvas.height!==previewHeight){canvas.width=previewWidth;canvas.height=previewHeight;canvas.style.aspectRatio=ppState.width+" / "+ppState.height;}}
  const w=canvas.width,h=canvas.height;ctx.clearRect(0,0,w,h);
  const bg=ctx.createLinearGradient(0,0,w,h);bg.addColorStop(0,"#202027");bg.addColorStop(1,"#09090c");ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
  ctx.save();ctx.strokeStyle="rgba(255,255,255,.055)";ctx.lineWidth=1;
  for(let x=0;x<w;x+=Math.max(24,Math.round(w/12))){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,h);ctx.stroke();}
  for(let y=0;y<h;y+=Math.max(24,Math.round(h/12))){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke();}
  ctx.strokeStyle="rgba(255,255,255,.22)";ctx.setLineDash([5,7]);ctx.strokeRect(w*.08,h*.08,w*.84,h*.84);ctx.setLineDash([]);
  ctx.fillStyle="rgba(230,50,43,.9)";const mark=10;[[w*.08,h*.08],[w*.92,h*.08],[w*.08,h*.92],[w*.92,h*.92]].forEach(([x,y],i)=>{ctx.fillRect(x-(i%2?mark:0),y-(i<2?0:mark),mark,mark);});
  ctx.restore();
  if(!ppState.doc){ctx.fillStyle="#f1eee7";ctx.textAlign="center";ctx.font="800 15px Arial";ctx.fillText("PREVIEW STAGE",w/2,h*.46);ctx.fillStyle="#a7a4a0";ctx.font="11px monospace";ctx.fillText("IMPORT A PROJECT TO INSPECT ITS CONTENT",w/2,h*.5);return;}
  const active=ppState.layers.filter(l=>ppState.time>=l.start&&ppState.time<=l.end);
  const images=active.filter(l=>l.type==="image"&&l.media);
  images.forEach((layer,index)=>{
    const img=layer.media;if(!img?.naturalWidth)return;
    const scale=Math.min(w/img.naturalWidth,h/img.naturalHeight);
    const dw=img.naturalWidth*scale,dh=img.naturalHeight*scale;
    const x=(w-dw)/2,y=(h-dh)/2;
    ctx.globalAlpha=.92;ctx.drawImage(img,x,y,dw,dh);ctx.globalAlpha=1;
  });
  const texts=active.filter(l=>l.type==="text"&&l.text);
  texts.forEach((layer,index)=>{
    const value=layer.text, size=Math.max(22,Math.round(w*.065));
    ctx.save();ctx.textAlign="center";ctx.textBaseline="middle";ctx.font="800 "+size+"px Arial,sans-serif";
    ctx.lineWidth=Math.max(2,w*.006);ctx.strokeStyle="#101014";ctx.fillStyle="#fff";
    const lines=String(value).split(/\r?\n/).slice(0,8),lineH=size*1.25;
    lines.forEach((line,n)=>{const y=h*.5+(index-(texts.length-1)/2)*lineH+(n-(lines.length-1)/2)*lineH;ctx.strokeText(line,w/2,y, w*.88);ctx.fillText(line,w/2,y,w*.88)});
    ctx.restore();
  });
  if(!images.length&&!texts.length){ctx.fillStyle="#f0eee9";ctx.textAlign="center";ctx.font="800 13px Arial";ctx.fillText("NO RENDERABLE CONTENT",w/2,h*.48);ctx.fillStyle="#aaa";ctx.font="10px monospace";ctx.fillText(ppState.layers.length+" LAYERS DETECTED",w/2,h*.52);}
}
function ppTimeLabel(){
  const format=n=>{const m=Math.floor(n/60),s=n%60;return String(m).padStart(2,"0")+":"+s.toFixed(2).padStart(5,"0")};
  $pp("ppTimeLabel").textContent=format(ppState.time)+" / "+format(ppState.duration);
}
function ppSetTime(value){ppState.time=Math.max(0,Math.min(ppState.duration,Number(value)||0));$pp("ppSeek").value=String(ppState.time);ppTimeLabel();ppDraw();}
function ppStop(){ppState.playing=false;cancelAnimationFrame(ppState.playRAF);if($pp("ppPlay"))$pp("ppPlay").textContent="PLAY ▶";}
function ppTick(now){
  if(!ppState.playing)return;
  if(!ppState.lastFrame)ppState.lastFrame=now;
  const delta=(now-ppState.lastFrame)/1000;ppState.lastFrame=now;
  ppSetTime(ppState.time+delta);
  if(ppState.time>=ppState.duration){ppStop();return;}
  ppState.playRAF=requestAnimationFrame(ppTick);
}
function ppTogglePlay(){
  if(!ppState.doc)return;
  if(ppState.playing){ppStop();return;}
  if(ppState.time>=ppState.duration)ppSetTime(0);
  ppState.playing=true;ppState.lastFrame=0;$pp("ppPlay").textContent="PAUSE Ⅱ";ppState.playRAF=requestAnimationFrame(ppTick);
}
function ppCanvasSize(resolution){
  const portrait=ppState.height>=ppState.width;
  const base=Number(resolution)||1080;
  if(portrait)return{width:Math.round(base*9/16),height:base};
  return{width:base,height:Math.round(base*9/16)};
}
function ppRenderFrameAt(time){ppSetTime(time)}
async function ppExport(){
  if(!ppState.doc)return;
  const mode=$pp("ppOutput").value;
  try{
    if(mode==="xml"){const xml=new XMLSerializer().serializeToString(ppState.doc);ppDownload(new Blob([xml],{type:"application/xml"}),ppState.sourceName.replace(/\.[^.]+$/,"")+"_edited.xml");ppStatus("XML hasil edit berhasil disiapkan.","ok");return;}
    if(mode==="project"){
      if(!window.JSZip)throw new Error("Library ZIP belum tersedia.");
      const zip=new JSZip();
      for(const [path,blob] of ppState.zipFiles)zip.file(path,blob);
      for(const layer of ppState.layers){if(layer.override){const path="media/"+layer.override.file.name; if(layer.pathAttr)layer.el.setAttribute(layer.pathAttr,path);zip.file(path,layer.override.file);}}
      const updated=new XMLSerializer().serializeToString(ppState.doc);zip.file(ppState.xmlName.split("/").pop(),updated);
      const blob=await zip.generateAsync({type:"blob"});ppDownload(blob,ppState.sourceName.replace(/\.[^.]+$/,"")+"_edited_bundle.zip");ppStatus("Bundle XML + media berhasil dibuat. Ini bundle generik, bukan jaminan package native AM.","ok");return;
    }
    if(mode==="frame"){const blob=await new Promise(resolve=>$pp("ppCanvas").toBlob(resolve,"image/png"));if(!blob)throw new Error("Gagal membuat PNG.");ppDownload(blob,"preset-frame.png");ppStatus("Frame PNG berhasil diekspor.","ok");return;}
    await ppExportVideo();
  }catch(error){ppStatus(error.message||"Export gagal.","error");}
}
async function ppExportVideo(){
  const canvas=$pp("ppCanvas"),fps=Number($pp("ppExportFps").value)||30,size=ppCanvasSize($pp("ppResolution").value);
  const test=document.createElement("canvas");test.width=size.width;test.height=size.height;
  const streamCanvas=test,ctx=test.getContext("2d");
  if(!window.MediaRecorder||!HTMLCanvasElement.prototype.captureStream)throw new Error("Browser ini belum mendukung perekaman canvas. Coba Chrome/Edge versi terbaru.");
  const mimeCandidates=["video/mp4;codecs=avc1.42E01E","video/mp4","video/webm;codecs=vp9","video/webm;codecs=vp8","video/webm"];
  const mime=mimeCandidates.find(x=>MediaRecorder.isTypeSupported(x));
  if(!mime)throw new Error("Browser ini tidak menyediakan encoder video yang didukung.");
  const recorder=new MediaRecorder(streamCanvas.captureStream(fps),{mimeType:mime,videoBitsPerSecond:Math.min(50000000,Math.max(4000000,size.width*size.height*fps*.07))});
  const chunks=[];recorder.ondataavailable=e=>{if(e.data?.size)chunks.push(e.data)};
  const ext=mime.includes("mp4")?"mp4":"webm";
  const progress=$pp("ppProgress"),bar=$pp("ppProgressBar"),label=$pp("ppProgressLabel");
  progress.classList.remove("hidden");bar.style.width="0%";label.textContent="Rendering video…";
  const duration=ppState.duration,started=performance.now();
  const originalW=canvas.width,originalH=canvas.height;
  const draw=now=>{
    const elapsed=(now-started)/1000,t=Math.min(duration,elapsed);
    ppSetTime(t);ctx.clearRect(0,0,test.width,test.height);ctx.drawImage(canvas,0,0,test.width,test.height);
    bar.style.width=(t/duration*100)+"%";label.textContent="Rendering "+Math.round(t/duration*100)+"%";
    if(t<duration&&recorder.state==="recording")requestAnimationFrame(draw);
    else if(recorder.state==="recording")recorder.stop();
  };
  recorder.onstop=()=>{
    const blob=new Blob(chunks,{type:mime});ppDownload(blob,"rappsxyz-preset-render."+ext);
    progress.classList.add("hidden");ppStatus("Video selesai diekspor sebagai "+ext.toUpperCase()+". Audio dan efek AM yang belum diterjemahkan tidak ikut dirender.","ok");
    ppSetTime(0);
  };
  recorder.start(250);requestAnimationFrame(draw);
}
function ppDemo(){
  const xml='<?xml version="1.0"?><project width="1080" height="1920" duration="5"><composition name="RAPPSXYZ Demo"><layer id="title" name="Main Title" type="text" text="YOUR MOTION"/><layer id="subtitle" name="Subtitle" type="text" text="PRESET PLAYER DEMO"/><layer id="photo" name="Photo Placeholder" type="image" src="media/photo.png"/><layer id="shape" name="Accent Shape" type="shape" x="0.5" y="0.5" opacity="1"/></composition></project>';
  const parsed=ppParseXML(xml);ppState.doc=parsed.doc;ppState.layers=parsed.layers;ppState.sourceName="rappsxyz-demo.xml";ppState.xmlName="rappsxyz-demo.xml";ppState.width=parsed.width;ppState.height=parsed.height;ppState.duration=5;ppState.time=0;ppState.zipFiles.clear();ppRenderAll();ppStatus("Demo project dimuat. Ini contoh struktur XML generik, bukan file native Alight Motion.","ok");
}
function ppClear(){
  ppStop();ppState.doc=null;ppState.layers=[];ppState.selected=null;ppState.overrides.clear();ppState.zipFiles.clear();ppState.time=0;
  ppState.urls.forEach(URL.revokeObjectURL);ppState.urls.clear();ppRenderAll();ppStatus("Project dibersihkan.");
}
function ppInit(){
  if(!$pp("ppFile"))return;
  $pp("ppFile").addEventListener("change",e=>{const file=e.target.files?.[0];if(file)ppImport(file);e.target.value="";});
  $pp("ppImportUrl").addEventListener("click",ppImportFromURL);
  $pp("ppUrl").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();ppImportFromURL();}});
  $pp("ppLoadDemo").addEventListener("click",ppDemo);
  $pp("ppClear").addEventListener("click",ppClear);
  $pp("ppPlay").addEventListener("click",ppTogglePlay);
  $pp("ppSeek").addEventListener("input",e=>{ppStop();ppSetTime(e.target.value)});
  $pp("ppDuration").addEventListener("change",e=>{ppState.duration=Math.max(1,Math.min(120,Number(e.target.value)||5));ppSetTime(ppState.time);ppRenderAll()});
  $pp("ppExport").addEventListener("click",ppExport);
  $pp("ppResolution").addEventListener("change",()=>{$pp("ppExportNote").textContent="Output "+$pp("ppResolution").value+"p. Video memakai MediaRecorder; MP4 bergantung dukungan browser, selain itu WebM."});
  ppRenderAll();
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",ppInit,{once:true});else ppInit();
window.RAPPSXYZPresetPlayer={version:"0.1.0",parseXML:ppParseXML,getState:()=>({loaded:!!ppState.doc,layers:ppState.layers.length,types:ppState.layers.reduce((a,x)=>(a[x.type]=(a[x.type]||0)+1,a),{})})};
