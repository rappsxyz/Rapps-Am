/* AM Holiday Popup — seasonal module.
 * Remove this file and its script tag from index.html after New Year.
 */
(() => {
  const start = () => {
    if (document.getElementById("amHolidayPopup")) return;
    const style = document.createElement("style");
    style.textContent = `
      #amHolidayPopup{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;padding:18px;background:rgba(8,8,10,.78);-webkit-backdrop-filter:blur(5px);backdrop-filter:blur(5px);opacity:0;visibility:hidden;transition:opacity .28s ease,visibility .28s ease}
      #amHolidayPopup.is-open{opacity:1;visibility:visible}
      #amHolidayPopup .am-holiday-card{position:relative;width:min(920px,calc(100vw - 36px));aspect-ratio:16/9;max-height:calc(100dvh - 36px);border:2px solid #171717;background:#171717;box-shadow:0 18px 70px rgba(0,0,0,.48),7px 7px 0 #e6322b;transform:translateY(14px) scale(.97);transition:transform .32s cubic-bezier(.2,.8,.2,1);overflow:hidden}
      #amHolidayPopup.is-open .am-holiday-card{transform:translateY(0) scale(1)}
      #amHolidayPopup .am-holiday-image{display:block;width:100%;height:100%;object-fit:contain}
      #amHolidayPopup .am-holiday-close{position:absolute;top:10px;right:10px;z-index:2;width:38px;height:38px;display:grid;place-items:center;padding:0;border:2px solid #171717;border-radius:50%;background:#f4f0e8;color:#171717;font:700 26px/1 Arial,sans-serif;cursor:pointer;box-shadow:3px 3px 0 #171717}
      #amHolidayPopup .am-holiday-close:hover{background:#e6322b;color:#fff}
      @media(max-width:560px){#amHolidayPopup{padding:12px}#amHolidayPopup .am-holiday-card{width:calc(100vw - 24px)}#amHolidayPopup .am-holiday-close{top:6px;right:6px;width:30px;height:30px;font-size:21px}}
      @media(prefers-reduced-motion:reduce){#amHolidayPopup,#amHolidayPopup .am-holiday-card{transition:none}}
    `;
    document.head.appendChild(style);
    const popup=document.createElement("div");
    popup.id="amHolidayPopup";
    popup.setAttribute("role","dialog");
    popup.setAttribute("aria-modal","true");
    popup.setAttribute("aria-label","Ucapan hari raya");
    const card=document.createElement("div");
    card.className="am-holiday-card";
    const closeButton=document.createElement("button");
    closeButton.className="am-holiday-close";
    closeButton.type="button";
    closeButton.setAttribute("aria-label","Tutup popup");
    closeButton.textContent="×";
    const img=document.createElement("img");
    img.className="am-holiday-image";
    img.alt="Gambar ucapan tahun baru";
    img.src=new URL("/assets/file_00000000b578821185fa9c8439fe1058.png",window.location.origin).href;
    img.onerror=()=>{card.style.background="#f4f0e8";card.style.display="grid";card.style.placeItems="center";const msg=document.createElement("p");msg.textContent="Gambar popup tidak dapat dimuat";msg.style.cssText="color:#171717;font:600 16px Arial";card.appendChild(msg);};
    card.append(closeButton,img);
    popup.appendChild(card);
    document.body.appendChild(popup);
    const close=()=>{popup.classList.remove("is-open");document.body.style.removeProperty("overflow");window.setTimeout(()=>popup.remove(),320);};
    closeButton.addEventListener("click",close);
    popup.addEventListener("click",e=>{if(e.target===popup)close();});
    const onKey=e=>{if(e.key==="Escape"&&document.getElementById("amHolidayPopup")){close();document.removeEventListener("keydown",onKey);}};
    document.addEventListener("keydown",onKey);
    requestAnimationFrame(()=>{document.body.style.overflow="hidden";popup.classList.add("is-open");});
  };
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",start,{once:true});
  else start();
})();
