const API = "https://am-premium-free-api.rappsxyz.workers.dev";
const SESSION_KEY = "am_premium_free_session_v1";
const $ = (id) => document.getElementById(id);
let currentUser = null;
let isSignUp = false;
let generatorStep = 0;
let toastTimer;

function toast(message) {
  const el = $("toast");
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2800);
}

async function api(path, options = {}) {
  const { auth, ...fetchOptions } = options;
  const headers = { "Content-Type": "application/json", ...(fetchOptions.headers || {}) };
  if (auth && currentUser?.token) headers.Authorization = "Bearer " + currentUser.token;
  const response = await fetch(API + path, { ...fetchOptions, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Request gagal (" + response.status + ")");
  return data;
}

function setAuthMode(signup) {
  isSignUp = signup;
  $("authTitle").innerHTML = signup ? "JOIN THE<br><span>WORKSHOP.</span>" : "ENTER THE<br><span>WORKSHOP.</span>";
  $("authCopy").textContent = signup ? "Create your AM username and password." : "Sign in with your AM username.";
  $("authSubmit").textContent = signup ? "CREATE ACCOUNT ↗" : "SIGN IN ↗";
  $("authMode").textContent = signup ? "Already registered? Sign in" : "New here? Create an account";
  $("password").autocomplete = signup ? "new-password" : "current-password";
  $("password").minLength = 8;
  $("authMessage").textContent = "";
}

function openAuth() {
  $("authDialog").showModal();
}

function setSignedIn(user, persist = true) {
  currentUser = user;
  if (persist) {
    if (user?.token) localStorage.setItem(SESSION_KEY, user.token);
    else localStorage.removeItem(SESSION_KEY);
  }
  $("authOpen").classList.toggle("hidden", !!user);
  $("signOut").classList.toggle("hidden", !user);
  $("accountAction").textContent = user ? "ACCOUNT CONNECTED ✓" : "SIGN IN TO CONTINUE ↗";
  $("profileName").textContent = user ? user.username.toUpperCase() : "GUEST PLAYER";
  $("profileEmail").textContent = user ? "GITHUB JSON ACCOUNT" : "Sign in to load your profile";
  $("avatar").textContent = user ? user.username.slice(0, 1).toUpperCase() : "?";
  if (user) loadDashboard();
  else {
    $("planValue").textContent = "GUEST";
    $("telegramValue").textContent = "NOT LINKED";
    $("quotaUsed").textContent = "—";
    $("quotaLimit").textContent = "—";
    $("quotaBar").style.width = "0%";
    $("quotaReset").textContent = "SIGN IN REQUIRED";
    $("notificationList").innerHTML = '<p class="empty-state">Sign in to view account updates.</p>';
    $("jobList").innerHTML = '<p class="empty-state">No history loaded.</p>';
  }
}

async function loadStats() {
  try {
    const stats = await api("/stats");
    $("totalUsers").textContent = Number(stats.total_users || 0).toLocaleString("id-ID");
  } catch (error) {
    $("totalUsers").textContent = "—";
    console.error("Stats:", error);
  }
}

async function loadDashboard() {
  if (!currentUser?.token) return;
  try {
    const me = await api("/me", { auth: true });
    $("profileName").textContent = me.username.toUpperCase();
    $("planValue").textContent = "FREE";
    $("telegramValue").textContent = "WEB ACCOUNT";
    $("quotaUsed").textContent = me.used_today ?? 0;
    $("quotaLimit").textContent = me.daily_limit ?? 10;
    const limit = Number(me.daily_limit || 10);
    $("quotaBar").style.width = Math.min(100, (Number(me.used_today || 0) / limit) * 100) + "%";
    $("quotaReset").textContent = "RESETS DAILY · ASIA/JAKARTA";
    $("notificationList").innerHTML = '<p class="empty-state">Platform notifications will appear here.</p>';
    $("jobList").innerHTML = '<p class="empty-state">Your processing history will appear here.</p>';
  } catch (error) {
    toast(error.message);
    setSignedIn(null);
  }
}

function resetGenerator() {
  generatorStep = 0;
  $("generatorForm").reset();
  $("magicLinkWrap").classList.add("hidden");
  $("magicLink").required = false;
  $("generatorEmail").disabled = false;
  $("generatorServer").disabled = false;
  $("generatorSubmit").textContent = "SEND MAGIC LINK ↗";
  $("generatorMessage").textContent = "";
}

$("authOpen").addEventListener("click", openAuth);
$("signOut").addEventListener("click", () => {
  setSignedIn(null);
  toast("You have signed out.");
});
$("heroStart")?.addEventListener("click", () => currentUser ? window.scrollTo({ top: 0, behavior: "smooth" }) : openAuth());
$("accountAction").addEventListener("click", () => currentUser ? window.scrollTo({ top: 0, behavior: "smooth" }) : openAuth());
$("authMode").addEventListener("click", () => setAuthMode(!isSignUp));
$("authForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const username = $("usernameAuth").value.trim();
  const password = $("password").value;
  const submit = $("authSubmit");
  submit.disabled = true;
  submit.textContent = "PLEASE WAIT…";
  $("authMessage").textContent = "";
  try {
    if (isSignUp) {
      await api("/register", { method: "POST", body: JSON.stringify({ username, password }) });
      const result = await api("/login", { method: "POST", body: JSON.stringify({ username, password }) });
      setSignedIn({ username: result.username || username, token: result.token });
      $("authDialog").close();
      $("password").value = "";
      toast("Account created. Welcome to AM Multi Service.");
      loadStats();
    } else {
      const result = await api("/login", { method: "POST", body: JSON.stringify({ username, password }) });
      setSignedIn({ username: result.username || username, token: result.token });
      $("authDialog").close();
      $("password").value = "";
      toast("Welcome to AM Multi Service.");
      loadStats();
    }
  } catch (error) {
    $("authMessage").textContent = error.message || "Authentication failed.";
  } finally {
    submit.disabled = false;
    submit.textContent = isSignUp ? "CREATE ACCOUNT ↗" : "SIGN IN ↗";
  }
});

$("openGenerator").addEventListener("click", () => {
  if (!currentUser) return openAuth();
  resetGenerator();
  $("generatorDialog").showModal();
});

$("generatorForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!currentUser) return openAuth();
  const submit = $("generatorSubmit");
  submit.disabled = true;
  $("generatorMessage").textContent = "";
  try {
    if (generatorStep === 0) {
      const result = await api("/generate", {
        method: "POST",
        auth: true,
        body: JSON.stringify({
          action: "send-link",
          serverId: $("generatorServer").value,
          email: $("generatorEmail").value.trim()
        })
      });
      if (result.already_premium) {
        $("generatorMessage").textContent = "This account is already premium. No request was charged.";
        loadDashboard();
        return;
      }
      generatorStep = 1;
      $("magicLinkWrap").classList.remove("hidden");
      $("magicLink").required = true;
      $("generatorEmail").disabled = true;
      $("generatorServer").disabled = true;
      $("generatorSubmit").textContent = "VERIFY MAGIC LINK ↗";
      $("generatorMessage").textContent = "Magic link requested. Check your own email inbox or spam, then paste the link here.";
      loadDashboard();
    } else {
      const result = await api("/generate", {
        method: "POST",
        auth: true,
        body: JSON.stringify({
          action: "verify-link",
          serverId: $("generatorServer").value,
          email: $("generatorEmail").value.trim(),
          magicLink: $("magicLink").value.trim()
        })
      });
      const notice = result.notification_sent ? "Process berhasil. Notifikasi Telegram terkirim." : "Proses berhasil, tetapi notifikasi Telegram belum terkonfirmasi.";
      $("generatorMessage").textContent = notice;
      toast(result.notification_sent ? "AM process completed." : "AM completed; notification pending.");
      loadDashboard();
      loadStats();
      setTimeout(() => {
        $("generatorDialog").close();
        resetGenerator();
      }, 1300);
    }
  } catch (error) {
    $("generatorMessage").textContent = error.message || "Process failed.";
    if (generatorStep === 0) loadDashboard();
  } finally {
    submit.disabled = false;
  }
});

$("themeToggle").addEventListener("click", () => document.body.classList.toggle("dark"));
setAuthMode(false);
setSignedIn(null, false);
async function restoreSession() {
  const token = localStorage.getItem(SESSION_KEY);
  if (!token) return;
  currentUser = { username: "", token };
  try {
    const me = await api("/me", { auth: true });
    setSignedIn({ username: me.username, token });
  } catch {
    setSignedIn(null);
    toast("Your session expired. Please sign in again.");
  }
}
restoreSession();
loadStats();

document.addEventListener("gesturestart", event => event.preventDefault(), {passive:false});
document.addEventListener("gesturechange", event => event.preventDefault(), {passive:false});
document.addEventListener("gestureend", event => event.preventDefault(), {passive:false});
document.addEventListener("wheel", event => { if (event.ctrlKey) event.preventDefault(); }, {passive:false});
let lastTouchEnd = 0;
document.addEventListener("touchend", event => {
 const now = Date.now();
 if (now - lastTouchEnd <= 300) event.preventDefault();
 lastTouchEnd = now;
}, {passive:false});
const sideLinks = [...document.querySelectorAll(".side-link")];
sideLinks.forEach(link => link.addEventListener("click", () => {
 sideLinks.forEach(item => item.classList.toggle("active", item === link));
}));


// Drawer navigation and independent page views.
(function setupPageNavigation(){
  const main = document.querySelector("main");
  if (!main || document.getElementById("page-home")) return;
  const hero = main.querySelector(".hero");
  const ticker = main.querySelector(".ticker");
  const workspaceHead = main.querySelector("#workspace");
  const workspaceGrid = main.querySelector(".workspace-grid");
  const serviceHead = main.querySelector(".service-heading");
  const servicesGrid = main.querySelector(".services-grid");
  const bottomBanner = main.querySelector(".bottom-banner");
  const accountCard = main.querySelector(".account-card");
  const quotaCard = main.querySelector(".quota-card");
  const serverCard = main.querySelector(".server-card");
  const inboxCard = main.querySelector(".notifications-card");
  const serviceMain = main.querySelector(".service-main");
  const historyCard = main.querySelector(".service-history");

  const makePage = (id, eyebrow, title, subtitle) => {
    const page = document.createElement("section");
    page.className = "page-view";
    page.id = "page-" + id;
    const heading = document.createElement("div");
    heading.className = "page-heading";
    heading.innerHTML = '<div><div class="eyebrow">' + eyebrow + '</div><h1>' + title + '</h1></div><div class="page-subtitle">' + subtitle + '</div>';
    page.append(heading);
    main.append(page);
    return page;
  };
  const home = makePage("home","AM MULTI SERVICE / OVERVIEW","BERANDA <span>.</span>","ACCOUNT STATUS<br>DAILY USAGE");
  const services = makePage("services","CHAPTER 01 / WORKSPACE","LAYANAN <span>.</span>","AVAILABLE TOOLS<br>START A PROCESS");
  const history = makePage("history","CHAPTER 02 / ACTIVITY","RIWAYAT <span>.</span>","RECENT REQUESTS<br>PROCESS LOG");
  const inbox = makePage("inbox","CHAPTER 03 / UPDATES","NOTIFIKASI <span>.</span>","ACCOUNT & PLATFORM<br>ANNOUNCEMENTS");
  const system = makePage("system","SYSTEM / STATUS","SISTEM <span>.</span>","SERVER NETWORK<br>LIVE STATUS");

  const grid = document.createElement("div"); grid.className="workspace-grid";
  if(accountCard) grid.append(accountCard);
  if(quotaCard) grid.append(quotaCard);
  home.append(grid);
  if(serviceMain) services.append(serviceMain);
  if(historyCard) history.append(historyCard);
  if(inboxCard) inbox.append(inboxCard);
  const systemGrid=document.createElement("div");systemGrid.className="workspace-grid";
  if(serverCard)systemGrid.append(serverCard);
  system.append(systemGrid);
  [hero,ticker,workspaceHead,workspaceGrid,serviceHead,servicesGrid,bottomBanner].forEach(el=>el?.remove());

  const navItems=[
    ["home","⌂","Beranda"],
    ["services","✳","Layanan"],
    ["history","▤","Riwayat"],
    ["inbox","✉","Notifikasi"],
    ["system","◉","Sistem"]
  ];
  const shade=document.createElement("div");shade.className="drawer-shade";shade.id="drawerShade";
  const drawer=document.createElement("aside");drawer.className="menu-drawer";drawer.setAttribute("aria-label","Navigasi utama");
  drawer.innerHTML='<div class="drawer-head"><div class="drawer-brand">AM<span>!</span> CONTROL DECK</div><button class="drawer-close" id="drawerClose" aria-label="Tutup menu">×</button></div><div class="drawer-caption">NAVIGATION / PAGES</div><nav class="drawer-links" id="drawerLinks"></nav><div class="drawer-foot">AM MULTI SERVICE<br>WEB × TELEGRAM ECOSYSTEM</div>';
  document.body.append(shade,drawer);
  const links=drawer.querySelector("#drawerLinks");
  navItems.forEach(([id,icon,label])=>{
    const a=document.createElement("a");a.href="#"+id;a.className="drawer-link";a.dataset.page=id;
    a.innerHTML="<span>"+icon+"</span><b>"+label+"</b>";
    a.addEventListener("click",e=>{e.preventDefault();showPage(id);});
    links.append(a);
  });
  const toggle=document.getElementById("menuToggle");
  if (!toggle) { console.error("AM navigation: menuToggle button missing"); return; }
  const close=()=>{document.body.classList.remove("menu-open");toggle?.setAttribute("aria-expanded","false");};
  const showPage=id=>{
    document.querySelectorAll(".page-view").forEach(p=>p.classList.toggle("active",p.id==="page-"+id));
    links.querySelectorAll(".drawer-link").forEach(a=>a.classList.toggle("active",a.dataset.page===id));
    close();window.scrollTo({top:0,behavior:"smooth"});
  };
  toggle.addEventListener("click",()=>{const open=!document.body.classList.contains("menu-open");document.body.classList.toggle("menu-open",open);toggle.setAttribute("aria-expanded",String(open));});
  drawer.querySelector("#drawerClose").addEventListener("click",close);
  shade.addEventListener("click",close);
  document.addEventListener("keydown",e=>{if(e.key==="Escape")close();});
  showPage("home");
})();
