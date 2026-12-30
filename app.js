const API = "https://am-premium-free-api.rappsxyz.workers.dev";
const SESSION_KEY = "am_premium_free_session_v1";
const $ = (id) => document.getElementById(id);
let currentUser = null;
let currentRole = "GUEST";
let isSignUp = false;
let generatorStep = 0;
let generatorMode = "personal";
let activeTempMailbox = null;
const TEMP_MAIL_STORE = "rappsxyz_am_bulk_mailboxes_v1";

// Keep the page behind native dialogs from scrolling (including on mobile/PWA).
function syncModalScrollLock() {
  const hasOpenDialog = [...document.querySelectorAll("dialog")].some(dialog => dialog.open);
  document.body.classList.toggle("modal-open", hasOpenDialog);
}
const dialogScrollLockObserver = new MutationObserver(syncModalScrollLock);
document.querySelectorAll("dialog").forEach(dialog => {
  dialogScrollLockObserver.observe(dialog, { attributes: true, attributeFilter: ["open"] });
  dialog.addEventListener("close", syncModalScrollLock);
});
syncModalScrollLock();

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
  const isFormData = typeof FormData !== "undefined" && fetchOptions.body instanceof FormData;
  const headers = { ...(isFormData ? {} : { "Content-Type": "application/json" }), ...(fetchOptions.headers || {}) };
  if (auth && currentUser?.token) headers.Authorization = "Bearer " + currentUser.token;
  const response = await fetch(API + path, { ...fetchOptions, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) { const error = new Error(data.error || "Request gagal (" + response.status + ")"); error.status = response.status; throw error; }
  return data;
}
window.AMAPI = {
  request: (path, options = {}) => api(path, { ...options, auth: true }),
  raw: (path, options = {}) => {
    const headers = new Headers(options.headers || {});
    if (currentUser?.token) headers.set("Authorization", "Bearer " + currentUser.token);
    return fetch(API + path, { ...options, headers });
  },
  isAuthenticated: () => !!currentUser?.token,
  openLogin: () => openAuth()
};

function setAuthMode(signup) {
  isSignUp = signup;
  $("authTitle").innerHTML = signup ? "JOIN THE<br><span>WORKSHOP.</span>" : "ENTER THE<br><span>WORKSHOP.</span>";
  $("authCopy").textContent = signup ? "Buat nama pengguna dan kata sandi untuk akun AM." : "Masuk menggunakan nama pengguna AM.";
  $("authSubmit").textContent = signup ? "BUAT AKUN ↗" : "MASUK ↗";
  $("authMode").textContent = signup ? "Sudah punya akun? Masuk" : "Belum punya akun? Daftar";
  $("password").autocomplete = signup ? "new-password" : "current-password";
  $("password").minLength = 8;
  $("authMessage").textContent = "";
}

function openAuth() {
  $("authDialog").showModal();
}

function setSignedIn(user, persist = true) {
  currentUser = user;
  currentRole = String(user?.role || "GUEST").trim().toUpperCase();
  window.dispatchEvent(new Event("am:auth"));
  if (!user && typeof updateRoleToolsNav === "function") updateRoleToolsNav("GUEST");
  if (persist) {
    if (user?.token) localStorage.setItem(SESSION_KEY, user.token);
    else localStorage.removeItem(SESSION_KEY);
  }
  $("authOpen").classList.toggle("hidden", !!user);
  $("signOut").classList.toggle("hidden", !user);
  $("accountAction").textContent = user ? "ACCOUNT CONNECTED ✓" : "MASUK UNTUK LANJUT ↗";
  $("profileName").textContent = user ? user.username.toUpperCase() : "PENGUNJUNG";
  const roleEl = $("profileRole"); if (roleEl) roleEl.innerHTML = "";
  $("profileEmail").textContent = user ? "AKUN ANGGOTA" : "Masuk untuk melihat profil";
  $("avatar").textContent = user ? user.username.slice(0, 1).toUpperCase() : "?";
  if (user) loadDashboard();
  else {
    $("planValue").textContent = "GUEST";
    $("telegramValue").textContent = "NOT LINKED";
    $("quotaUsed").textContent = "—";
    $("quotaLimit").textContent = "—";
    $("quotaRing").style.strokeDashoffset = "282.743";
    $("quotaReset").textContent = "PERLU MASUK";
    $("notificationList").innerHTML = '<p class="empty-state">Masuk untuk melihat kabar akun.</p>';
    $("jobList").innerHTML = '<p class="empty-state">Belum ada riwayat proses.</p>';
  }
}

async function loadStats() {
  const setNumber = (id, value) => {
    const element = $(id);
    if (element) element.textContent = Number(value || 0).toLocaleString("id-ID");
  };
  try {
    const stats = await api("/stats");
    setNumber("totalUsers", stats.total_users);
    setNumber("totalAmCreations", stats.total_success);
    setNumber("todayAmUsage", stats.used_today);
    const updated = $("statsUpdatedAt");
    if (updated) updated.textContent = "UPDATED " + new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  } catch (error) {
    ["totalUsers", "totalAmCreations", "todayAmUsage"].forEach(id => {
      const element = $(id);
      if (element) element.textContent = "—";
    });
    console.error("Stats:", error);
  }
}

async function loadDashboard() {
  if (!currentUser?.token) return;
  try {
    const me = await api("/me", { auth: true });
    $("profileName").textContent = me.username.toUpperCase();
    const role = String(me.role || "MEMBER").trim().toUpperCase();
    currentRole = role;
    const rank = ({MEMBER:0,PREMIUM:1,MODERATOR:2,ADMIN:3,DEVELOPER:4})[role] ?? 0;
    const roleEl = $("profileRole");
    if (roleEl) roleEl.innerHTML = '<span class="role-badge role-' + role.toLowerCase() + '">' + role + '</span>' + (role === "MEMBER" || role === "PREMIUM" ? "" : '<span class="verified-badge" title="Verified ' + role + '" aria-label="Verified ' + role + '"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#ff922e"/><path d="m6.8 12.2 3.3 3.3 7.1-7.2" fill="none" stroke="#17191c" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></span>');
    $("profileEmail").textContent = role + " ACCOUNT";
    if (window.lucide) window.lucide.createIcons();
    $("planValue").textContent = me.unlimited ? role + " · UNLIMITED" : "FREE";
    updateRoleToolsNav(role);
    if (rank >= 2) loadAdminUsers();
    $("telegramValue").textContent = "WEB ACCOUNT";
    $("quotaUsed").textContent = me.unlimited ? "∞" : (me.used_today ?? 0);
    $("quotaLimit").textContent = me.unlimited ? "∞" : (me.daily_limit ?? 10);
    const limit = Number(me.daily_limit || 10);
    const quotaPercent = me.unlimited ? 100 : Math.min(100, Math.max(0, (Number(me.used_today || 0) / Math.max(1, limit)) * 100));
    const ringLength = 282.743;
    $("quotaRing").style.strokeDashoffset = String(ringLength * (1 - quotaPercent / 100));
    $("quotaRing").setAttribute("aria-valuenow", String(Math.round(quotaPercent)));
    $("quotaReset").textContent = "RESETS DAILY · ASIA/JAKARTA";
    $("jobList").innerHTML = '<p class="empty-state">Riwayat proses akan muncul di sini.</p>';
  } catch (error) {
    console.warn("Dashboard refresh failed:", error);
    if (error.status === 401) {
      setSignedIn(null);
      toast("Sesi akun sudah berakhir. Silakan login kembali.");
    } else {
      toast("Profil gagal diperbarui. Login tetap tersimpan; coba refresh lagi.");
    }
  }
}

function getTempMailboxes() {
  try { const value = JSON.parse(localStorage.getItem(TEMP_MAIL_STORE) || "[]"); return Array.isArray(value) ? value : []; }
  catch { return []; }
}
function setActiveTempMailbox(mailbox) {
  activeTempMailbox = mailbox || null;
  $("generatorBulkEmail").textContent = activeTempMailbox?.email || "Belum ada email";
  $("generatorBulkRefresh").disabled = !activeTempMailbox?.token;
  if (activeTempMailbox?.email) $("generatorEmail").value = activeTempMailbox.email;
}
function setGeneratorMode(mode) {
  generatorMode = mode === "bulk" ? "bulk" : "personal";
  $("modePersonal").classList.toggle("active", generatorMode === "personal");
  $("modeBulk").classList.toggle("active", generatorMode === "bulk");
  $("modePersonal").disabled = generatorStep === 1;
  $("modeBulk").disabled = generatorStep === 1;
  $("generatorEmailLabel").classList.toggle("hidden", generatorMode === "bulk");
  $("generatorBulkPanel").classList.toggle("hidden", generatorMode !== "bulk");
  $("generatorEmail").required = generatorMode === "personal";
  $("generatorEmail").disabled = generatorMode === "bulk" || generatorStep === 1;
  if (generatorMode === "bulk" && activeTempMailbox?.email) $("generatorEmail").value = activeTempMailbox.email;
}
async function createGeneratorBulkEmail() {
  const button = $("generatorBulkCreate"), box = $("generatorBulkInbox");
  button.disabled = true; button.textContent = "MEMBUAT EMAIL…";
  try {
    const response = await fetch("https://tempail.top/api/email/create/ApiTempail", { method: "POST", headers: { "Content-Type": "application/json" }, body: "null" });
    const data = await response.json();
    if (!response.ok || data?.status !== "success" || !data.data?.email || !data.data?.email_token) throw new Error(data?.message || "Gagal membuat email sementara.");
    const mailbox = { email: data.data.email, token: data.data.email_token, deletedIn: data.data.deleted_in, createdAt: Date.now() };
    const list = getTempMailboxes().filter(item => item.email !== mailbox.email); list.unshift(mailbox);
    localStorage.setItem(TEMP_MAIL_STORE, JSON.stringify(list.slice(0, 5)));
    setActiveTempMailbox(mailbox); setGeneratorMode("bulk");
    box.textContent = "Email siap digunakan. Kirim magic link, lalu cek inbox dari panel ini tanpa meninggalkan proses.";
  } catch (error) { box.textContent = error.message || "Layanan email sementara tidak tersedia."; }
  finally { button.disabled = false; button.textContent = "BUAT EMAIL BARU"; }
}
function isAlightMagicLink(value) {
  try { const url = new URL(value); return url.protocol === "https:" && url.hostname === "alight-creative.firebaseapp.com" && !url.username && !url.password; }
  catch { return false; }
}
function findMagicLinks(message) {
  const found = new Set(), raw = String(message?.content || "");
  try {
    const doc = new DOMParser().parseFromString(raw, "text/html");
    doc.querySelectorAll("a[href]").forEach(anchor => { if (isAlightMagicLink(anchor.href)) found.add(anchor.href); });
  } catch {}
  const matches = raw.match(/https:\/\/alight-creative\.firebaseapp\.com\/[^\s<>]+/g) || [];
  matches.forEach(link => { const clean = link.replace(/[),.;]+$/, ""); if (isAlightMagicLink(clean)) found.add(clean); });
  return [...found];
}
async function refreshGeneratorBulkInbox() {
  if (!activeTempMailbox?.token) return;
  const button = $("generatorBulkRefresh"), box = $("generatorBulkInbox");
  button.disabled = true; button.textContent = "MEMERIKSA…"; box.textContent = "Memuat inbox…";
  try {
    const response = await fetch("https://tempail.top/api/messages/" + encodeURIComponent(activeTempMailbox.token) + "/ApiTempail");
    const data = await response.json();
    if (!response.ok || data?.status !== "success") throw new Error(data?.message || "Gagal mengambil inbox.");
    const messages = data.data?.messages || []; box.replaceChildren();
    if (!messages.length) { box.textContent = "Belum ada pesan masuk. Tunggu sebentar lalu cek lagi."; return; }
    messages.forEach(message => {
      const card = document.createElement("article"); card.className = "generator-mail-item";
      const subject = document.createElement("strong"); subject.textContent = message.subject || "(Tanpa subjek)";
      const sender = document.createElement("small"); sender.textContent = message.from_email || message.from || "Pengirim tidak diketahui";
      card.append(subject, sender);
      const links = findMagicLinks(message);
      if (!links.length) { const note = document.createElement("p"); note.textContent = "Magic link belum ditemukan di pesan ini."; card.append(note); }
      links.forEach(link => {
        const actions = document.createElement("div"); actions.className = "generator-link-actions";
        const use = document.createElement("button"); use.type = "button"; use.className = "button button-red"; use.textContent = "GUNAKAN MAGIC LINK";
        use.addEventListener("click", () => { $("magicLink").value = link; $("magicLinkWrap").classList.remove("hidden"); $("generatorMessage").textContent = "Magic link sudah dimasukkan. Tekan VERIFY MAGIC LINK; tidak perlu mengirim ulang."; });
        const copy = document.createElement("button"); copy.type = "button"; copy.className = "button button-outline"; copy.textContent = "SALIN LINK";
        copy.addEventListener("click", async () => { try { await navigator.clipboard.writeText(link); copy.textContent = "TERSALIN ✓"; } catch { $("generatorMessage").textContent = "Clipboard tidak tersedia. Coba salin manual."; } });
        actions.append(use, copy); card.append(actions);
        const anchor = document.createElement("a"); anchor.href = link; anchor.target = "_blank"; anchor.rel = "noopener noreferrer"; anchor.textContent = "BUKA LINK ASLI ↗"; anchor.className = "generator-original-link"; card.append(anchor);
      });
      box.append(card);
    });
  } catch (error) { box.textContent = error.message || "Inbox tidak dapat dimuat."; }
  finally { button.disabled = !activeTempMailbox?.token; button.textContent = "CEK INBOX ↻"; }
}
async function restorePendingGenerator() {
  if (!currentUser?.token) return;
  try {
    const result = await api("/pending", { auth: true });
    if (!result?.pending) { if (result?.expired) $("generatorMessage").textContent = "Sesi verifikasi sudah kedaluwarsa. Mulai permintaan magic link baru."; return; }
    const pending = result.pending; generatorStep = 1;
    $("generatorServer").value = pending.serverId; $("generatorEmail").value = pending.email;
    const mailbox = getTempMailboxes().find(item => item.email === pending.email);
    if (mailbox) { setActiveTempMailbox(mailbox); setGeneratorMode("bulk"); } else setGeneratorMode("personal");
    $("generatorEmail").disabled = true; $("generatorServer").disabled = true;
    $("magicLinkWrap").classList.remove("hidden"); $("magicLink").required = true;
    $("generatorSubmit").textContent = "VERIFY MAGIC LINK ↗";
    $("generatorMessage").textContent = "Sesi verifikasi ditemukan. Lanjutkan dari sini; email tidak perlu dimasukkan atau dikirim ulang.";
    if (mailbox) refreshGeneratorBulkInbox();
  } catch (error) { console.warn("Pending session restore:", error); }
}

function resetGenerator() {
  generatorStep = 0;
  $("generatorForm").reset();
  setActiveTempMailbox(getTempMailboxes()[0] || null);
  setGeneratorMode("personal");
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
  toast("Kamu sudah keluar dari akun.");
});
$("accountAction").addEventListener("click", () => currentUser ? window.scrollTo({ top: 0, behavior: "smooth" }) : openAuth());
let authModeTransitioning = false;
function transitionAuthMode(nextMode) {
  if (authModeTransitioning || nextMode === isSignUp) return;
  const dialog = $("authDialog");
  if (!dialog?.open) { setAuthMode(nextMode); return; }
  authModeTransitioning = true;

  let morph = dialog.querySelector(".auth-morph");
  if (!morph) {
    morph = document.createElement("div");
    morph.className = "auth-morph";
    morph.setAttribute("aria-hidden", "true");
    morph.innerHTML = '<span class="auth-morph-glow"></span>';
    dialog.append(morph);
  }
  dialog.classList.remove("auth-morphing-in");
  dialog.classList.add("auth-morphing-out");
  morph.className = "auth-morph is-covering";

  window.setTimeout(() => {
    setAuthMode(nextMode);
    dialog.classList.remove("auth-morphing-out");
    dialog.classList.add("auth-morphing-in");
    morph.className = "auth-morph is-revealing";
    window.setTimeout(() => {
      morph.remove();
      dialog.classList.remove("auth-morphing-in");
      authModeTransitioning = false;
    }, 620);
  }, 520);
}
$("authMode").addEventListener("click", () => transitionAuthMode(!isSignUp));
$("authForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const username = $("usernameAuth").value.trim();
  const password = $("password").value;
  const submit = $("authSubmit");
  submit.disabled = true;
  submit.textContent = "TUNGGU SEBENTAR…";
  $("authMessage").textContent = "";
  try {
    if (isSignUp) {
      await api("/register", { method: "POST", body: JSON.stringify({ username, password }) });
      const result = await api("/login", { method: "POST", body: JSON.stringify({ username, password }) });
      setSignedIn({ username: result.username || username, token: result.token });
      $("authDialog").close();
      $("password").value = "";
      toast("Akun berhasil dibuat.");
      loadStats();
    } else {
      const result = await api("/login", { method: "POST", body: JSON.stringify({ username, password }) });
      setSignedIn({ username: result.username || username, token: result.token });
      $("authDialog").close();
      $("password").value = "";
      toast("Berhasil masuk.");
      loadStats();
    }
  } catch (error) {
    $("authMessage").textContent = error.message || "Gagal masuk. Periksa kembali data akunmu.";
  } finally {
    submit.disabled = false;
    submit.textContent = isSignUp ? "BUAT AKUN ↗" : "MASUK ↗";
  }
});

$("openGenerator").addEventListener("click", () => {
  if (!currentUser) return openAuth();
  resetGenerator();
  $("generatorDialog").showModal();
  restorePendingGenerator();
});

$("generatorDialog").addEventListener("close", () => {
  $("generatorForm").classList.remove("is-complete");
  resetGenerator();
});

$("generatorCreateAgain").addEventListener("click", () => {
  $("generatorSuccessDialog").close();
  resetGenerator();
  $("generatorDialog").showModal();
});
$("generatorSuccessBack").addEventListener("click", () => $("generatorSuccessDialog").close());
$("modePersonal").addEventListener("click", () => setGeneratorMode("personal"));
$("modeBulk").addEventListener("click", () => { setActiveTempMailbox(activeTempMailbox || getTempMailboxes()[0] || null); setGeneratorMode("bulk"); });
$("generatorBulkCreate").addEventListener("click", createGeneratorBulkEmail);
$("generatorBulkRefresh").addEventListener("click", refreshGeneratorBulkInbox);
document.addEventListener("am-bulk-use-magic-link", async event => {
  const email = String(event.detail?.email || "").trim();
  const link = String(event.detail?.link || "").trim();
  if (!email || !link) return;
  if (!currentUser) { openAuth(); return; }
  if (!$("generatorDialog").open) { resetGenerator(); $("generatorDialog").showModal(); }
  const mailbox = getTempMailboxes().find(item => item.email === email) || { email, token: null };
  setActiveTempMailbox(mailbox); setGeneratorMode("bulk"); $("generatorEmail").value = email;
  await restorePendingGenerator();
  $("magicLink").value = link;
  $("magicLinkWrap").classList.remove("hidden");
  $("generatorMessage").textContent = "Magic link dari inbox AM Bulk sudah dimasukkan. Tekan VERIFY MAGIC LINK untuk melanjutkan.";
});
document.addEventListener("am-bulk-use-email", event => {
  const email = String(event.detail?.email || "").trim(); if (!email) return;
  if (!currentUser) { openAuth(); return; }
  if (!$("generatorDialog").open) { resetGenerator(); $("generatorDialog").showModal(); }
  const mailbox = getTempMailboxes().find(item => item.email === email) || { email, token: null };
  setActiveTempMailbox(mailbox); setGeneratorMode("bulk"); $("generatorEmail").value = email;
  restorePendingGenerator();
});

$("generatorForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!currentUser) return openAuth();
  const submit = $("generatorSubmit");
  submit.disabled = true;
  $("generatorMessage").textContent = "";
  try {
    if (generatorStep === 0) {
      const requestEmail = $("generatorEmail").value.trim();
      if (!requestEmail) throw new Error("Pilih atau buat email AM Bulk terlebih dahulu.");
      const result = await api("/generate", {
        method: "POST",
        auth: true,
        body: JSON.stringify({
          action: "send-link",
          serverId: $("generatorServer").value,
          email: requestEmail
        })
      });
      if (result.already_premium) {
        $("generatorMessage").textContent = "Akun ini sudah Premium. Tidak ada permintaan yang diproses.";
        loadDashboard();
        return;
      }
      generatorStep = 1;
      setGeneratorMode(generatorMode);
      $("generatorEmail").value = requestEmail;
      $("generatorEmail").disabled = true;
      $("generatorServer").disabled = true;
      $("magicLinkWrap").classList.remove("hidden");
      $("magicLink").required = true;
      $("generatorEmail").disabled = true;
      $("generatorServer").disabled = true;
      $("generatorSubmit").textContent = "VERIFY MAGIC LINK ↗";
      $("generatorMessage").textContent = generatorMode === "bulk" ? "Magic link dikirim ke AM Bulk. Cek inbox di panel ini; tidak perlu keluar dari proses." : "Magic link diminta. Cek inbox email pribadi lalu tempel link di sini.";
      if (generatorMode === "bulk") refreshGeneratorBulkInbox();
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
      const serverLabel = $("generatorServer").selectedOptions[0]?.textContent?.trim() || $("generatorServer").value;
      const completedAt = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "medium", timeZone: "Asia/Jakarta" }).format(new Date());
      const report = [
        "AM PREMIUM BERHASIL",
        "Status : SUCCESS",
        "Email : " + $("generatorEmail").value.trim(),
        "Server : " + serverLabel,
        "Akun : " + (currentUser?.username || "—"),
        "Waktu : " + completedAt + " WIB",
        "Total Berhasil : " + Number(result.total_success || 0).toLocaleString("id-ID"),
        "Notifikasi Telegram : " + (result.notification_sent ? "TERKIRIM" : "BELUM TERKONFIRMASI"),
        "",
        "CREATED BY RAPPSXYZ"
      ].join("\n");
      $("generatorSuccessDetails").textContent = report;
      $("generatorSuccessCopy").textContent = "SALIN HASIL ↗";
      $("generatorSuccessCopy").onclick = async () => {
        try { await navigator.clipboard.writeText(report); $("generatorSuccessCopy").textContent = "BERHASIL DISALIN ✓"; }
        catch { $("generatorSuccessCopy").textContent = "GAGAL MENYALIN"; }
      };
      $("generatorDialog").close();
      $("generatorSuccessDialog").showModal();
      toast(result.notification_sent ? "AM berhasil dibuat." : "AM berhasil dibuat; notifikasi belum terkonfirmasi.");
      loadDashboard();
      loadStats();
    }
  } catch (error) {
    $("generatorMessage").textContent = error.message || "Process failed.";
    if (generatorStep === 0) loadDashboard();
  } finally {
    submit.disabled = false;
  }
});

// AM now uses one permanent Modern Dark theme; no legacy light/dark toggle.
setAuthMode(false);
setSignedIn(null, false);
async function restoreSession() {
  const token = localStorage.getItem(SESSION_KEY);
  if (!token) return;
  currentUser = { username: "", token };
  try {
    const me = await api("/me", { auth: true });
    setSignedIn({ username: me.username, token, role: me.role });
  } catch (error) {
    console.warn("Session restore failed:", error);
    if (error.status === 401) {
      setSignedIn(null);
      toast("Sesi akun sudah berakhir. Silakan login kembali.");
    } else {
      // Keep the saved token when the failure is a temporary network/server issue.
      toast("Belum bisa memeriksa sesi. Login tetap disimpan; coba refresh lagi.");
    }
  }
}
restoreSession();
loadStats();
setInterval(() => { if (!document.hidden) loadStats(); }, 10000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) loadStats(); });
window.addEventListener("focus", loadStats);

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
  const home = makePage("home","AM MULTI SERVICE / OVERVIEW","BERANDA <span>.</span>","STATUS AKUN<br>PEMAKAIAN HARIAN");
  const services = makePage("services","CHAPTER 01 / WORKSPACE","LAYANAN <span>.</span>","LAYANAN TERSEDIA<br>MULAI PROSES");
  const historyPage = makePage("history","CHAPTER 02 / ACTIVITY","RIWAYAT <span>.</span>","PERMINTAAN TERBARU<br>RIWAYAT PROSES");
  const inbox = makePage("inbox","CHAPTER 03 / WHAT'S NEW","PEMBARUAN <span>.</span>","FITUR BARU<br>DAN PERBAIKAN");
  const system = makePage("system","SYSTEM / STATUS","SISTEM <span>.</span>","SERVER NETWORK<br>LIVE STATUS");
  const toolsPage = makePage("tools","CHAPTER 04 / PUBLIC API TOOLS","TOOLBOX <span>.</span>","ALAT BERBASIS API<br>RAPPSXYZ");
  const presetPlayerPage = makePage("preset-player","CHAPTER 05 / MOTION WORKSPACE","PRESET <span>PLAYER.</span>","PROYEK ALIGHT MOTION<br>RUANG EDITOR");
  const mediaStoragePage = makePage("media-storage","CHAPTER 06 / PERSONAL ASSETS","MEDIA <span>STORAGE.</span>","PENYIMPANAN MEDIA<br>AKUN PENGGUNA");
  mediaStoragePage.insertAdjacentHTML("beforeend", `
    <div class="media-storage-shell">
      <section class="comic-card am-media-upload">
        <div class="card-top"><span>01 / UPLOAD CENTER</span><span class="card-symbol"><i data-lucide="cloud-upload"></i></span></div>
        <h2>YOUR MEDIA <span>LIBRARY.</span></h2>
        <p>Simpan gambar di akunmu, lalu gunakan kembali saat mengedit preset. File hanya bisa diakses oleh pemilik akun.</p>
        <div class="am-media-upload-actions">
          <label class="button button-dark" for="amMediaFiles"><i data-lucide="image-plus"></i> PILIH GAMBAR</label>
          <input id="amMediaFiles" type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple hidden>
          <button id="amMediaUpload" class="button button-red" type="button" disabled>UPLOAD MEDIA ↗</button>
          <button id="amMediaRefresh" class="button button-outline" type="button">REFRESH ↻</button>
        </div>
        <p id="amMediaStatus" class="am-media-status" role="status">Masuk untuk membuka Media Storage.</p>
        <div class="am-media-limits">JPG · PNG · WEBP · GIF <span>MAKS. 5 MB / FILE · KUOTA 50 MB</span></div>
      </section>
      <section class="comic-card am-media-library">
        <div class="card-top"><span>02 / PERSONAL LIBRARY</span><span id="amMediaCount" class="am-media-count">0 FILE</span></div>
        <div id="amMediaGrid" class="am-media-grid"><p class="empty-state">Media akan muncul setelah akun masuk.</p></div>
      </section>
    </div>`);

  presetPlayerPage.insertAdjacentHTML("beforeend", `
<section id="presetPlayerDeveloper" class="preset-player-dev">
  <div class="preset-player-intro">
    <div><div class="eyebrow">RAPPSXYZ / MOTION ENGINE</div><p>Import preset, periksa layer yang terdeteksi, edit konten, lalu buat preview dan render lokal.</p></div>
    <div class="preset-player-dev-badge"><i></i> GLOBAL ACCESS</div>
  </div>
  <section class="pp-import comic-card">
    <div class="pp-import-copy"><div class="card-top"><span>01 / PROJECT INPUT</span><span class="card-symbol"><i data-lucide="file-up"></i></span></div><h3>IMPORT <span>PRESET.</span></h3><p>Masukkan link preset atau pilih file XML. Project dibuka melalui AM Runtime; kontrol edit ditampilkan hanya jika runtime menyediakan fungsi terkait.</p></div>
    <div class="pp-source-stack">
      <div class="pp-link-import">
        <div class="pp-link-heading"><i data-lucide="link-2"></i><strong>IMPORT DARI LINK</strong><span>URL</span></div>
        <input id="ppUrl" type="url" inputmode="url" placeholder="Tempel link preset Alight Motion / Google Drive XML" autocomplete="url">
        <button id="ppImportUrl" class="button button-red full" type="button">AMBIL PRESET DARI LINK ↗</button>
        <small>Link publik Alight Motion atau Google Drive. Batas file 60 MB.</small>
      </div>
      <label class="pp-drop" for="ppFile"><i data-lucide="upload-cloud"></i><strong>ATAU PILIH FILE</strong><small>XML PROJECT</small><input id="ppFile" type="file" accept=".xml,application/xml,text/xml"></label>
    </div>
    <div class="pp-import-actions"><button id="ppClear" class="button button-dark" type="button" disabled>HAPUS PROYEK</button></div>
    <p id="ppStatus" class="pp-status" role="status">Menunggu file preset. Import XML untuk mulai memeriksa struktur.</p>
  </section>
  <div class="pp-stats" id="ppStats">
    <div><strong id="ppStatLayers">0</strong><span>LAYERS</span></div><div><strong id="ppStatText">0</strong><span>TEXT</span></div><div><strong id="ppStatMedia">0</strong><span>MEDIA</span></div><div><strong id="ppStatOther">0</strong><span>OTHER</span></div>
  </div>
  <div class="pp-workspace">
    <section class="pp-stage-column">
      <div class="pp-panel-head"><div><div class="eyebrow">02 / LIVE COMPOSITION</div><h3>PREVIEW <span>STAGE.</span></h3></div><span id="ppPreviewMeta">BELUM ADA PROYEK</span></div>
      <div class="pp-stage-wrap"><canvas id="ppCanvas" width="540" height="960" aria-label="Preset preview canvas"></canvas><div id="ppEmpty" class="pp-empty"><i data-lucide="film"></i><strong>BELUM ADA PROYEK</strong><small>Import XML atau project package untuk melihat preview.</small></div></div>
      <div class="pp-timeline">
        <div class="pp-timeline-top"><strong>TIMELINE</strong><span id="ppTimeLabel">00:00.00 / 00:05.00</span></div>
        <input id="ppSeek" type="range" min="0" max="5" step="0.01" value="0" disabled aria-label="Timeline position">
        <div class="pp-play-controls"><button id="ppPlay" type="button" class="button button-dark" disabled>PLAY ▶</button><label>DURATION <input id="ppDuration" type="number" min="1" max="120" step="0.5" value="5" disabled></label><label>FPS <select id="ppFps" disabled><option>24</option><option selected>30</option><option>60</option></select></label></div>
        <div id="ppTrackList" class="pp-track-list"><span>Track akan muncul setelah preset dimuat.</span></div>
      </div>
    </section>
    <aside class="pp-inspector-column">
      <section class="pp-inspector">
        <div class="pp-panel-head"><div><div class="eyebrow">03 / PROJECT CONTENT</div><h3>DETECTED <span>LAYERS.</span></h3></div><span id="ppLayerCount">0 ITEMS</span></div>
        <div id="ppLayers" class="pp-layers"><div class="pp-empty-list">Belum ada layer yang dibaca.</div></div>
      </section>
      <section class="pp-inspector pp-properties">
        <div class="pp-panel-head"><div><div class="eyebrow">04 / PROPERTY CONTROL</div><h3>EDIT <span>ELEMENT.</span></h3></div></div>
        <div id="ppInspector" class="pp-inspector-body"><p class="pp-empty-list">Pilih layer untuk mengubah properti.</p></div>
      </section>
    </aside>
  </div>
  <section class="pp-export comic-card">
    <div class="card-top"><span>05 / LOCAL RENDER</span><span class="card-symbol"><i data-lucide="clapperboard"></i></span></div>
    <h3>EXPORT <span>OUTPUT.</span></h3>
    <div class="pp-export-controls">
      <label>RESOLUTION<select id="ppResolution"><option value="720">720p</option><option value="1080" selected>1080p</option><option value="1440">2K</option><option value="2160">4K</option></select></label>
      <label>FRAME RATE<select id="ppExportFps"><option>24</option><option selected>30</option><option>60</option></select></label>
      <label>OUTPUT<select id="ppOutput"><option value="video">VIDEO</option><option value="frame">FRAME SAAT INI · PNG</option></select></label>
    </div>
    <div class="pp-export-foot"><p id="ppExportNote">Video export memakai MediaRecorder browser. Format MP4 hanya tersedia jika browser mendukungnya; selain itu hasilnya WebM.</p><button id="ppExport" class="button button-red" type="button" disabled>EXPORT ↗</button></div>
    <div class="pp-progress hidden" id="ppProgress"><span id="ppProgressLabel">Menyiapkan render…</span><div><i id="ppProgressBar"></i></div></div>
  </section>
  <p class="pp-disclaimer">ENGINE STATUS: RUNTIME BRIDGE · Data layer dan keyframe ditampilkan dari data yang diberikan AM Runtime. Kontrol edit hanya aktif untuk method runtime yang tersedia; fitur yang belum didukung tidak disimulasikan.</p>
</section>`);
  // Build true Preset Player subpages by moving existing editor panels into independent containers.
  const ppRoot = presetPlayerPage.querySelector("#presetPlayerDeveloper");
  const ppImport = ppRoot.querySelector(".pp-import");
  const ppStats = ppRoot.querySelector(".pp-stats");
  const ppWorkspace = ppRoot.querySelector(".pp-workspace");
  const ppStage = ppWorkspace.querySelector(".pp-stage-column");
  const ppDetected = ppWorkspace.querySelector(".pp-inspector");
  const ppProperties = ppWorkspace.querySelector(".pp-properties");
  const ppExport = ppRoot.querySelector(".pp-export");
  const ppDisclaimer = ppRoot.querySelector(".pp-disclaimer");
  const ppMakeSubpage = (id, title) => {
    const page = document.createElement("section");
    page.className = "pp-subpage" + (id === "project" ? " active" : "");
    page.dataset.ppPage = id;
    page.setAttribute("aria-label", title);
    const heading = document.createElement("div");
    heading.className = "pp-subpage-heading";
    heading.innerHTML = "<span>PRESET PLAYER / WORKSPACE</span><strong>" + title + "</strong>";
    page.append(heading);
    ppRoot.append(page);
    return page;
  };
  const ppPersistentPreview = document.createElement("section");
  ppPersistentPreview.className = "pp-persistent-preview";
  ppPersistentPreview.setAttribute("aria-label", "Pratinjau proyek");
  const ppTimeline = ppStage.querySelector(".pp-timeline");
  let ppPlaybackDock = null;
  if (ppTimeline) {
    ppPlaybackDock = document.createElement("div");
    ppPlaybackDock.className = "pp-playback-dock";
    ppPlaybackDock.setAttribute("aria-label", "Kontrol pemutaran");
    const timelineTop = ppTimeline.querySelector(".pp-timeline-top");
    const seekControl = ppTimeline.querySelector("#ppSeek");
    const playControls = ppTimeline.querySelector(".pp-play-controls");
    [timelineTop, seekControl, playControls].forEach(node => { if (node) ppPlaybackDock.append(node); });
    ppTimeline.remove();
  }
  ppPersistentPreview.append(ppStage);
  if (ppPlaybackDock) ppPersistentPreview.append(ppPlaybackDock);
  ppRoot.append(ppPersistentPreview);
  const ppProjectPage = ppMakeSubpage("project", "MASUKKAN PROYEK");
  const ppPreviewPage = ppMakeSubpage("preview", "PENGATURAN PREVIEW");
  const ppLayersPage = ppMakeSubpage("layers", "LAYER PROYEK");
  const ppMediaPage = ppMakeSubpage("media", "MEDIA LIBRARY");
  const ppMediaList = document.createElement("div"); ppMediaList.id = "ppMediaList"; ppMediaList.className = "pp-media-list";
  ppMediaList.innerHTML = '<div class="pp-empty-list">Import project untuk melihat media yang digunakan.</div>';
  ppMediaPage.append(ppMediaList);
  const ppEditPage = ppMakeSubpage("edit", "EDIT ELEMENT");
  const ppExportPage = ppMakeSubpage("export", "HASIL EKSPOR");
  ppProjectPage.append(ppImport, ppStats);
  if (ppTimeline) {
    const trackList = ppTimeline.querySelector("#ppTrackList");
    if (trackList) {
      const trackPanel = document.createElement("section");
      trackPanel.className = "pp-timeline pp-track-panel";
      trackPanel.append(trackList);
      ppPreviewPage.append(trackPanel);
    }
  }
  ppPreviewPage.insertAdjacentHTML("beforeend", '<p class="pp-preview-hint">Video dan kontrol playback tetap tersedia di bagian atas saat lu berpindah menu.</p>');
  ppLayersPage.append(ppDetected);
  ppEditPage.append(ppProperties);
  ppExportPage.append(ppExport, ppDisclaimer);
  ppWorkspace.remove();
  const ppNav = document.createElement("nav");
  ppNav.className = "pp-bottom-nav";
  ppNav.setAttribute("aria-label", "Preset Player workspace menu");
  ppNav.innerHTML = [
    ["project","folder-open","Proyek"], ["preview","clapperboard","Preview"],
    ["layers","layers","Layer"], ["media","images","Media"], ["edit","type","Teks"], ["export","download","Ekspor"]
  ].map(([id,icon,label]) => '<button type="button" class="pp-nav-item' + (id === "project" ? ' active' : '') + '" data-pp-target="' + id + '" aria-current="' + (id === "project" ? 'page' : 'false') + '"><i data-lucide="' + icon + '"></i><span>' + label + '</span></button>').join("");
  ppNav.id = "presetPlayerFloatingNav";
  ppNav.classList.add("is-visible");
  document.body.append(ppNav);
  ppNav.addEventListener("click", event => {
    const button = event.target.closest("[data-pp-target]");
    if (!button) return;
    const target = button.dataset.ppTarget;
    ppRoot.querySelectorAll(".pp-subpage").forEach(page => page.classList.toggle("active", page.dataset.ppPage === target));
    ppNav.querySelectorAll(".pp-nav-item").forEach(item => {
      const active = item === button;
      item.classList.toggle("active", active);
      item.setAttribute("aria-current", active ? "page" : "false");
    });
    if (window.lucide) window.lucide.createIcons();
    presetPlayerPage.scrollIntoView({block:"start",behavior:"instant"});
  });
  if (window.lucide) window.lucide.createIcons();
  const managementPage = makePage("management","ROLE CONTROL / ADMINISTRATION","TOOLS <span>.</span>","ROLE MANAGEMENT<br>ANNOUNCEMENT CENTER");
  managementPage.insertAdjacentHTML("beforeend", '<div class="role-tools-grid"><section class="comic-card"><div class="card-top"><span>ROLE MANAGEMENT</span><span class="card-symbol">◇</span></div><p class="role-tools-copy">Kelola akun sesuai tingkat akses role lu.</p><div id="adminUserList" class="admin-user-list"><p class="empty-state">Memuat pengguna…</p></div></section><section class="comic-card" id="announcementComposer"><div class="card-top"><span>UPDATE CENTER</span><span class="card-symbol">!</span></div><form id="announcementForm" class="announcement-form"><label for="announcementMessage">ISI PEMBARUAN</label><textarea id="announcementMessage" maxlength="500" required placeholder="Tulis detail pembaruan AM…"></textarea><button class="button button-primary" type="submit">POST PEMBARUAN ↗</button><p id="announcementStatus" class="empty-state"></p></form></section><section class="comic-card hidden" id="supportLinksPanel"><div class="card-top"><span>CS LINK CONFIGURATION</span><span class="card-symbol">↗</span></div><p class="role-tools-copy">Atur tautan WhatsApp dan Telegram yang tampil pada tombol CS di pojok kanan bawah website.</p><form id="supportLinksForm" class="announcement-form"><label for="supportWhatsapp">WHATSAPP CHANNEL</label><input id="supportWhatsapp" type="url" maxlength="300" required placeholder="https://whatsapp.com/channel/..."><label for="supportTelegram">TELEGRAM CHANNEL</label><input id="supportTelegram" type="url" maxlength="300" required placeholder="https://t.me/..."><button class="button button-primary" type="submit" id="supportLinksSave">SIMPAN LINK CS ↗</button><p id="supportLinksStatus" class="empty-state" role="status">Memuat konfigurasi…</p></form></section></div>');
  window.AMManagementNav = function(){ if(!navItems.some(x=>x[0]==="management")) navItems.push(["management","shield-check","TOOLS ROLE"]); renderNavItems(); };


  const grid = document.createElement("div"); grid.className="workspace-grid";
  if(accountCard) grid.append(accountCard);
  if(quotaCard) grid.append(quotaCard);
  const statsPanel = document.createElement("section");
  statsPanel.className = "global-stats";
  statsPanel.setAttribute("aria-label", "Statistik global AM");
  statsPanel.innerHTML = `
    <div class="global-stats-head">
      <div><div class="eyebrow">GLOBAL ACTIVITY / ALL USERS</div><h2>LIVE <span>STATISTICS.</span></h2></div>
      <div class="stats-live"><i></i> REALTIME · AUTO REFRESH</div>
    </div>
    <div class="global-stats-grid">
      <article class="global-stat"><span>01 / TOTAL PENGGUNA</span><strong id="totalUsers">—</strong><small>WEB + TELEGRAM</small></article>
      <article class="global-stat"><span>02 / TOTAL PEMBUATAN AM</span><strong id="totalAmCreations">—</strong><small>BERHASIL · ALL TIME</small></article>
      <article class="global-stat"><span>03 / TERPAKAI HARI INI</span><strong id="todayAmUsage">—</strong><small>RESET SETIAP HARI · WIB</small></article>
    </div>
    <div class="stats-updated" id="statsUpdatedAt">MENUNGGU DATA…</div>`;
  home.append(statsPanel, grid);
  if(serviceMain) services.append(serviceMain);
  if(historyCard) historyPage.append(historyCard);
  if(inboxCard) inbox.append(inboxCard);
  const systemGrid=document.createElement("div");systemGrid.className="workspace-grid";
  if(serverCard)systemGrid.append(serverCard);
  system.append(systemGrid);

  if(serverCard){
    serverCard.classList.add("system-monitor-card");
    serverCard.innerHTML = `
      <div class="card-top"><span>01 / SERVER HEALTH MONITOR</span><span class="system-monitor-live"><i></i> LIVE CHECK</span></div>
      <div class="system-monitor-summary">
        <div><small>NETWORK STATUS</small><strong id="systemOverall">MEMERIKSA…</strong></div>
        <div><small>API GATEWAY</small><strong id="systemGateway">—</strong></div>
        <div><small>LAST CHECK</small><strong id="systemCheckedAt">—</strong></div>
      </div>
      <div id="serverList" class="server-list system-server-list">
        <div class="system-server-skeleton">Menghubungkan ke server…</div>
        <div class="system-server-skeleton">Menghubungkan ke server…</div>
        <div class="system-server-skeleton">Menghubungkan ke server…</div>
      </div>
      <div class="system-monitor-footer"><p id="systemStatusNote">Pemeriksaan koneksi sedang disiapkan.</p><button class="button button-dark" id="systemRefresh" type="button"><i data-lucide="refresh-cw"></i> PERIKSA ULANG</button></div>`;
  }
  const refreshSystemStatus = async () => {
    const list=document.getElementById("serverList"),refresh=document.getElementById("systemRefresh");
    if(!list||refresh?.disabled)return;
    if(refresh){refresh.disabled=true;refresh.innerHTML='<i data-lucide="loader-circle"></i> MEMERIKSA…';}
    const overall=document.getElementById("systemOverall"),gateway=document.getElementById("systemGateway"),checked=document.getElementById("systemCheckedAt"),note=document.getElementById("systemStatusNote");
    if(overall)overall.textContent="MEMERIKSA…";
    try{
      const response=await fetch(API+"/system/status",{cache:"no-store",signal:AbortSignal.timeout(12000)});
      const data=await response.json();
      if(!response.ok||!Array.isArray(data.servers))throw new Error(data.error||"Status server tidak tersedia.");
      const online=data.servers.filter(x=>x.status==="online").length;
      const maintenance=data.servers.filter(x=>x.status==="maintenance").length;
      const offline=data.servers.filter(x=>x.status==="offline").length;
      if(overall){overall.textContent=online===3?"ALL SYSTEMS UP":offline?"NETWORK ISSUE":maintenance?"PARTIAL SERVICE":"CHECK COMPLETE";overall.dataset.state=offline?"offline":maintenance?"maintenance":"online";}
      if(gateway){gateway.textContent=data.gateway?.status==="online"?"ONLINE":"OFFLINE";gateway.dataset.state=data.gateway?.status||"offline";}
      if(checked)checked.textContent=new Date(data.checked_at||Date.now()).toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit",second:"2-digit"});
      list.replaceChildren();
      data.servers.forEach(server=>{
        const row=document.createElement("div");row.className="system-server-row";
        const identity=document.createElement("div");identity.className="system-server-identity";
        const dot=document.createElement("i");dot.className="system-status-dot "+server.status;
        const name=document.createElement("strong");name.textContent=server.name;
        const detail=document.createElement("small");detail.textContent=server.detail||"Provider endpoint";
        identity.append(dot,name,detail);
        const metrics=document.createElement("div");metrics.className="system-server-metrics";
        const latency=document.createElement("strong");latency.textContent=Number.isFinite(server.latency_ms)?server.latency_ms+" ms":"—";
        const badge=document.createElement("b");badge.className="status "+server.status;badge.textContent=server.status.toUpperCase();
        metrics.append(latency,badge);row.append(identity,metrics);list.append(row);
      });
      if(note)note.textContent=online+" ONLINE · "+maintenance+" MAINTENANCE · "+offline+" OFFLINE. Respons provider diperiksa dari gateway.";
    }catch(error){
      if(overall){overall.textContent="CHECK FAILED";overall.dataset.state="offline";}
      if(gateway){gateway.textContent="UNREACHABLE";gateway.dataset.state="offline";}
      if(note)note.textContent=error.message||"Gagal mengambil status jaringan.";
      list.innerHTML='<p class="empty-state">Data status belum dapat dimuat. Tekan Periksa Ulang.</p>';
    }finally{
      if(refresh){refresh.disabled=false;refresh.innerHTML='<i data-lucide="refresh-cw"></i> PERIKSA ULANG';}
      if(window.lucide)window.lucide.createIcons();
    }
  };
  document.getElementById("systemRefresh")?.addEventListener("click",refreshSystemStatus);
  window.addEventListener("am:page",event=>{if(event.detail?.page==="system")refreshSystemStatus();});
  refreshSystemStatus();
  setInterval(()=>{if(!document.hidden&&document.getElementById("page-system")?.classList.contains("active"))refreshSystemStatus();},60000);
  [hero,ticker,workspaceHead,workspaceGrid,serviceHead,servicesGrid,bottomBanner].forEach(el=>el?.remove());

  const navItems=[
    ["home","house","Beranda"],
    ["services","layers","Layanan"],
    ["history","history","Riwayat"],
    ["inbox","bell","Pembaruan"],
    ["system","server","Sistem"],
    ["tools","wrench","Toolbox"],
    ["media-storage","images","Media Storage"],
    ["preset-player","clapperboard","Preset Player"]
  ];
  const shade=document.createElement("div");shade.className="drawer-shade";shade.id="drawerShade";
  const drawer=document.createElement("aside");drawer.className="menu-drawer";drawer.setAttribute("aria-label","Navigasi utama");
  drawer.innerHTML='<div class="drawer-head"><div class="drawer-brand">AM<span>!</span> CONTROL DECK</div><button class="drawer-close" id="drawerClose" aria-label="Tutup menu">×</button></div><div class="drawer-caption">NAVIGATION / PAGES</div><nav class="drawer-links" id="drawerLinks"></nav><div class="drawer-foot">AM MULTI SERVICE<br>WEB × TELEGRAM ECOSYSTEM</div>';
  document.body.append(shade,drawer);
  const links=drawer.querySelector("#drawerLinks");
  const pagePaths = {home:"/halaman",services:"/layanan",history:"/riwayat",inbox:"/pembaruan",system:"/sistem",tools:"/tools","media-storage":"/media","preset-player":"/presetplayer",management:"/management"};
  const pathPages = Object.fromEntries(Object.entries(pagePaths).map(([id,path])=>[path,id]));
  const renderNavItems = () => {
    links.innerHTML="";
    navItems.forEach(([id,icon,label])=>{
      const a=document.createElement("a");
      a.href=pagePaths[id]||"/halaman";
      a.className="drawer-link";
      a.dataset.page=id;
      a.innerHTML="<span class='drawer-icon'><i data-lucide='"+icon+"' aria-hidden='true'></i></span><b>"+label+"</b>";
      a.addEventListener("click",e=>{e.preventDefault();showPage(id);});
      links.append(a);
    });
    // Re-render Lucide icons after every menu rebuild, including role tools added after login.
    if(window.lucide && typeof window.lucide.createIcons==="function"){
      window.lucide.createIcons({attrs:{"stroke-width":2}});
    }
  };
  renderNavItems();
  const toggle=document.getElementById("menuToggle");
  if (!toggle) { console.error("AM navigation: menuToggle button missing"); return; }
  const close=()=>{document.body.classList.remove("menu-open");toggle?.setAttribute("aria-expanded","false");};
  const routeFromLocation = () => {
    const requested = new URLSearchParams(location.search).get("__route");
    const path = (requested || location.pathname).replace(/\/+$/, "") || "/";
    const legacyHash = location.hash.replace(/^#/, "");
    // Accept old hash URLs once, then immediately canonicalize them to real paths.
    if (path === "/" && pagePaths[legacyHash]) return legacyHash;
    return pathPages[path] || "home";
  };
  // Start unset so the first showPage() call always activates the initial page.
  // Initializing this from the URL made showPage() treat first render as a no-op,
  // leaving every .page-view hidden because none had the .active class yet.
  let activePageId = null;
  let pendingNavigation = null;
  let navigationFrame = 0;
  const showPage=(id,updateUrl=true)=>{
    if(!pagePaths[id] || !document.getElementById("page-"+id)) return;
    // Collapse multiple taps made before the next paint into one page change.
    pendingNavigation = {id,updateUrl};
    if(navigationFrame) return;
    navigationFrame = requestAnimationFrame(()=>{
      navigationFrame = 0;
      const next = pendingNavigation;
      pendingNavigation = null;
      if(!next) return;
      const {id:target,updateUrl:shouldUpdateUrl} = next;
      close();
      if(target===activePageId){
        if(shouldUpdateUrl){
          const samePath=pagePaths[target];
          if(location.pathname!==samePath || location.search) history.replaceState({page:target},"",samePath);
        }
        return;
      }
      activePageId = target;
      document.querySelectorAll(".page-view.active").forEach(p=>p.classList.remove("active"));
      document.getElementById("page-"+target)?.classList.add("active");
      const ppNav=document.getElementById("presetPlayerFloatingNav");
      ppNav?.classList.toggle("is-visible",target==="preset-player");
      const supportRoot=document.getElementById("floatingSupport");
      supportRoot?.classList.toggle("preset-player-offset",target==="preset-player");
      links.querySelectorAll(".drawer-link.active").forEach(a=>a.classList.remove("active"));
      links.querySelector(`.drawer-link[data-page="${target}"]`)?.classList.add("active");
      if(shouldUpdateUrl){
        const path=pagePaths[target]||"/halaman";
        if(location.pathname!==path || location.search) history.pushState({page:target},"",path);
      }
      window.scrollTo({top:0,behavior:"instant"});
      window.dispatchEvent(new CustomEvent("am:page",{detail:{page:target}}));
    });
  };
  window.addEventListener("popstate",()=>showPage(routeFromLocation(),false));
  toggle.addEventListener("click",()=>{const open=!document.body.classList.contains("menu-open");document.body.classList.toggle("menu-open",open);toggle.setAttribute("aria-expanded",String(open));});
  drawer.querySelector("#drawerClose").addEventListener("click",close);
  shade.addEventListener("click",close);
  document.addEventListener("keydown",e=>{if(e.key==="Escape")close();});
  const initialRoute = routeFromLocation();
  const routeParams = new URLSearchParams(location.search);
  const canonicalPath = pagePaths[initialRoute] || "/halaman";
  if (routeParams.has("__route") || location.pathname !== canonicalPath || location.hash) {
    window.history.replaceState({page:initialRoute},"",canonicalPath);
  }
  showPage(initialRoute,false);
  // Apply the role already restored from the first /me response after page panels exist.
  updateRoleToolsNav(currentRole);
  if(window.lucide)window.lucide.createIcons();
  managementPage.querySelector("#announcementForm").addEventListener("submit", postAnnouncement);
  managementPage.querySelector("#supportLinksForm").addEventListener("submit", saveSupportLinks);
})();



function updateRoleToolsNav(role){
 role = String(role || "GUEST").trim().toUpperCase();
 const rank=({MEMBER:0,PREMIUM:1,MODERATOR:2,ADMIN:3,DEVELOPER:4})[role]??0;
 if(rank>=2)window.AMManagementNav?.();
 const h=document.querySelector("#page-management .page-heading h1");if(h)h.innerHTML="TOOLS <span>"+role+"</span>";const nav=document.querySelector('.drawer-link[data-page="management"] b');if(nav)nav.textContent="TOOLS "+role;
 const c=$("announcementComposer");if(c)c.classList.toggle("hidden",rank<3);
 const supportPanel=$("supportLinksPanel");if(supportPanel)supportPanel.classList.toggle("hidden",String(currentUser?.username||"").toLowerCase()!=="rappsxyz00"||role!=="DEVELOPER");
 if(supportPanel&&String(currentUser?.username||"").toLowerCase()==="rappsxyz00"&&role==="DEVELOPER")loadSupportEditor();
 const presetPlayerPanel=$("presetPlayerDeveloper");if(presetPlayerPanel)presetPlayerPanel.classList.remove("hidden");
}
function escapeHTML(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}

let announcementPopupTimer=null,announcementPopupId=null;
let announcementLoadSequence=0;
let announcementLoadInFlight=false;
const ANNOUNCEMENT_POPUP_SEEN="am_announcement_popup_seen_v1";
function popupSeenIds(){try{return JSON.parse(sessionStorage.getItem(ANNOUNCEMENT_POPUP_SEEN)||"[]")}catch{return[]}}
function markPopupSeen(id){const ids=popupSeenIds();if(!ids.includes(id))ids.push(id);sessionStorage.setItem(ANNOUNCEMENT_POPUP_SEEN,JSON.stringify(ids.slice(-100)));}
function closeAnnouncementPopup(){const p=$("announcementPopup");if(p)p.classList.remove("is-visible");clearTimeout(announcementPopupTimer);announcementPopupTimer=null;announcementPopupId=null;}
function ensureAnnouncementPopup(){
 let p=$("announcementPopup");if(p)return p;
 p=document.createElement("section");p.id="announcementPopup";p.className="announcement-popup";p.setAttribute("role","dialog");p.setAttribute("aria-live","polite");p.setAttribute("aria-label","Pembaruan AM terbaru");
 const head=document.createElement("div");head.className="announcement-popup-head";
 const tag=document.createElement("strong");tag.id="announcementPopupTag";tag.textContent="[ PEMBARUAN AM ]";
 const close=document.createElement("button");close.type="button";close.className="announcement-popup-close";close.textContent="×";close.setAttribute("aria-label","Tutup pengumuman");close.addEventListener("click",closeAnnouncementPopup);
 head.append(tag,close);
 const marquee=document.createElement("div");marquee.className="announcement-popup-marquee";
 const track=document.createElement("div");track.id="announcementPopupText";track.className="announcement-popup-track";marquee.append(track);
 const note=document.createElement("small");note.className="announcement-popup-note";note.textContent="POPUP OTOMATIS TERTUTUP DALAM 60 DETIK";
 p.append(head,marquee,note);document.body.append(p);return p;
}
function showAnnouncementPopup(item){
 if(!item||popupSeenIds().includes(item.id))return;
 ensureAnnouncementPopup();const p=$("announcementPopup"),tag=$("announcementPopupTag"),track=$("announcementPopupText");
 closeAnnouncementPopup();announcementPopupId=item.id;markPopupSeen(item.id);tag.replaceChildren(document.createTextNode("[ PEMBARUAN AM ]"));
 if(item.role==="DEVELOPER"){const badge=document.createElement("span");badge.className="announcement-popup-badge";badge.textContent="UPDATE RESMI";tag.append(badge);}
 track.textContent=String(item.message||"");p.classList.add("is-visible");
 announcementPopupTimer=setTimeout(closeAnnouncementPopup,60000);
}
async function readAnnouncementJsonLimited(response,maxBytes=131072){
 const declared=Number(response.headers.get("content-length")||0);
 if(declared>maxBytes)throw new Error("Respons pengumuman terlalu besar.");
 if(!response.body?.getReader){
  const raw=await response.text();
  if(new TextEncoder().encode(raw).byteLength>maxBytes)throw new Error("Respons pengumuman terlalu besar.");
  return JSON.parse(raw||"{}");
 }
 const reader=response.body.getReader(),decoder=new TextDecoder();
 let total=0,raw="";
 try{
  while(true){
   const part=await reader.read();
   if(part.done)break;
   total+=part.value.byteLength;
   if(total>maxBytes){await reader.cancel();throw new Error("Respons pengumuman melewati batas aman.");}
   raw+=decoder.decode(part.value,{stream:true});
  }
  raw+=decoder.decode();
  return JSON.parse(raw||"{}");
 }finally{
  try{reader.releaseLock();}catch{}
 }
}
let announcementItemsCache=[];
function renderAnnouncementTabs(){
 const box=$("notificationList");if(!box)return;
 box.replaceChildren();
 if(!announcementItemsCache.length){
  const note=document.createElement("p");
  note.className="empty-state notification-announcement-note";
  note.textContent="Belum ada pembaruan. Update AM terbaru akan muncul di sini.";
  box.append(note);return;
 }
 announcementItemsCache.forEach(item=>{
  const article=document.createElement("article");
  article.className="notification-item update-item";
  const tag=document.createElement("span");
  tag.className="announcement-tag";
  tag.textContent="PEMBARUAN AM";
  const heading=document.createElement("strong");
  heading.textContent="Apa yang baru?";
  const message=document.createElement("p");
  message.textContent=String(item.message||"");
  const time=document.createElement("time");
  const rawDate=item.created_at||item.createdAt||item.timestamp;
  const date=rawDate?new Date(rawDate):null;
  time.textContent=date&&!Number.isNaN(date.getTime())
   ?date.toLocaleString("id-ID",{dateStyle:"medium",timeStyle:"short"})
   :"Update AM";
  article.append(tag,heading,message,time);
  box.append(article);
 });
}

async function loadAnnouncements(allowPopup=true,force=false){
 if(announcementLoadInFlight)return;
 if(!force&&announcementItemsCache.length&&Date.now()-(window.amAnnouncementsFetchedAt||0)<30000){renderAnnouncementTabs();return;}
 announcementLoadInFlight=true;
 const loadId=++announcementLoadSequence;
 try{
  // Render the lightweight local update immediately; account API must never hold the page open.
  const updateResponse=await fetch("./updates.json",{cache:"no-store",signal:AbortSignal.timeout(7000)});
  if(!updateResponse.ok)throw new Error("Update log HTTP "+updateResponse.status);
  const staticUpdates=await updateResponse.json();
  if(loadId!==announcementLoadSequence)return;
  const localItems=Array.isArray(staticUpdates)?staticUpdates.slice(0,20):[];
  announcementItemsCache=localItems;
  renderAnnouncementTabs();
  const localLatest=announcementItemsCache[0];
  if(allowPopup&&localLatest&&!popupSeenIds().includes(localLatest.id))showAnnouncementPopup(localLatest);

  // Load signed-in announcements only after the local feed is already visible.
  if(currentUser?.token){
   try{
    const response=await fetch(API+"/announcements",{cache:"no-store",signal:AbortSignal.timeout(7000),headers:{Authorization:"Bearer "+currentUser.token}});
    if(!response.ok)throw new Error("Announcements HTTP "+response.status);
    const d=await readAnnouncementJsonLimited(response);
    if(loadId!==announcementLoadSequence)return;
    const serverUpdates=Array.isArray(d.announcements)?d.announcements.slice(0,20).map(item=>({
     id:String(item?.id||"").slice(0,100),
     message:String(item?.message||"").slice(0,500),
     created_at:Number(item?.created_at)||0
    })).filter(item=>item.id||item.message):[];
    const merged=[...localItems,...serverUpdates];
    announcementItemsCache=merged.sort((a,b)=>{
     const da=Number(a.created_at)||new Date(a.date||a.createdAt||a.timestamp||0).getTime()||0;
     const db=Number(b.created_at)||new Date(b.date||b.createdAt||b.timestamp||0).getTime()||0;
     return db-da;
    }).slice(0,20);
    window.amAnnouncementsFetchedAt=Date.now();
    renderAnnouncementTabs();
    const latest=announcementItemsCache[0];
    if(allowPopup&&latest&&!popupSeenIds().includes(latest.id))showAnnouncementPopup(latest);
   }catch(error){
    console.warn("Server announcements unavailable; keeping local update visible:",error);
   }
  }
 }catch(e){
  console.warn("AM update log:",e);
  const box=$("notificationList");
  if(box){box.replaceChildren();const note=document.createElement("p");note.className="empty-state notification-announcement-note";note.textContent="Pembaruan belum dapat dimuat. Coba muat ulang halaman.";box.append(note);}
 }finally{
  announcementLoadInFlight=false;
 }
}
window.addEventListener("am:page",event=>{if(event.detail?.page==="inbox")loadAnnouncements(false);});
async function loadAdminUsers(){
 if(!currentUser?.token)return;
 try{const d=await api("/admin/users",{auth:true}),box=$("adminUserList");if(!box)return;
 const role=($("profileRole")?.querySelector(".role-badge")?.textContent||"MEMBER").trim(),rank=({MEMBER:0,PREMIUM:1,MODERATOR:2,ADMIN:3,DEVELOPER:4})[role]??0;
 const choices=rank===4?["MEMBER","PREMIUM","MODERATOR","ADMIN","DEVELOPER"]:rank===3?["MEMBER","PREMIUM","MODERATOR"]:["MEMBER","PREMIUM"];
 box.innerHTML=d.users.map(u=>'<div class="admin-user-row"><div><strong>'+escapeHTML(u.username)+'</strong><small>'+escapeHTML(u.role)+' · '+Number(u.total_success||0)+' sukses</small></div><select data-user="'+escapeHTML(u.username)+'">'+choices.map(r=>'<option value="'+r+'" '+(u.role===r?"selected":"")+'>'+r+'</option>').join("")+'</select></div>').join("");
 box.querySelectorAll("select").forEach(s=>s.addEventListener("change",async()=>{try{const r=await api("/admin/role",{method:"POST",auth:true,body:JSON.stringify({username:s.dataset.user,role:s.value})});toast(r.username+" sekarang "+r.role);loadAdminUsers();}catch(e){toast(e.message);loadAdminUsers();}}));
 }catch(e){const box=$("adminUserList");if(box)box.innerHTML='<p class="empty-state">'+escapeHTML(e.message)+'</p>';}
}
async function postAnnouncement(e){
 e.preventDefault();const message=$("announcementMessage").value.trim(),status=$("announcementStatus"),btn=e.currentTarget.querySelector("button[type=submit]");if(!message)return;btn.disabled=true;status.textContent="Mengirim…";
 try{await api("/announcements",{method:"POST",auth:true,body:JSON.stringify({message})});$("announcementMessage").value="";status.textContent="Pembaruan berhasil diposting.";toast("Pembaruan berhasil diposting.");loadAnnouncements(true,true);loadGlobalActivity();}
 catch(err){status.textContent=err.message;toast(err.message);}finally{btn.disabled=false;}
}

// Ticker aktivitas global memakai dua grup teks agar animasinya tetap tersambung.
function setActivityTicker(items){
 const message=$("activityMessage"),live=$("activityLive");if(!message||!live)return;
 const structured=Array.isArray(items)?items:null;
 const tickerKey=structured?JSON.stringify(structured):String(items||"HARAP GUNAKAN LAYANAN DENGAN BIJAK");
 if(message.dataset.tickerText!==tickerKey){
  message.dataset.tickerText=tickerKey;message.replaceChildren();
  for(let copyIndex=0;copyIndex<2;copyIndex++){
   const copy=document.createElement("span");copy.className="activity-copy";
   if(structured&&structured.length){
    structured.forEach((item,index)=>{
     if(index){const sep=document.createElement("span");sep.className="activity-separator";sep.textContent="   |   ";copy.append(sep);}
     if(item.username){
      const name=document.createElement("span");name.className="activity-user";name.textContent=String(item.username);copy.append(name);
      const action=document.createElement("span");action.className="activity-action";action.textContent=" "+String(item.action||"Berhasil Premium");copy.append(action);
     }else{const fallback=document.createElement("span");fallback.textContent=String(item.label||"AM Premium berhasil dibuat");copy.append(fallback);}
    });
    const brand=document.createElement("span");brand.className="activity-separator";brand.textContent="   |   RAPPSXYZ AM";copy.append(brand);
   }else copy.textContent=String(items||"HARAP GUNAKAN LAYANAN DENGAN BIJAK");
   if(copyIndex===1)copy.setAttribute("aria-hidden","true");message.appendChild(copy);
  }
  message.classList.remove("is-moving");void message.offsetWidth;message.classList.add("is-moving");
 }
 live.classList.remove("is-idle");
}
async function loadGlobalActivity(){
 try{
  const response=await fetch(API+"/activity",{cache:"no-store"});
  if(!response.ok)throw new Error("Activity unavailable");
  const data=await response.json(),items=Array.isArray(data.activities)?data.activities:[];
  const latest=items.slice(0,8).filter(item=>item.username||item.label);
  setActivityTicker(latest.length?latest:"HARAP GUNAKAN LAYANAN DENGAN BIJAK");
 }catch(error){setActivityTicker("HARAP GUNAKAN LAYANAN DENGAN BIJAK");console.warn("Global activity:",error);}
}

const DEFAULT_SUPPORT_LINKS={whatsapp:"https://whatsapp.com/channel/0029VbEJY22EquiKqSjJvr3U",telegram:"https://t.me/alightbotupdate"};
let activeSupportLinks={...DEFAULT_SUPPORT_LINKS};
function validSupportUrl(value,kind){
 try{const u=new URL(String(value||""));if(u.protocol!=="https:")return false;return kind==="whatsapp"?/(^|\.)whatsapp\.com$/i.test(u.hostname)&&u.pathname.startsWith("/channel/"):/(^|\.)t\.me$/i.test(u.hostname)&&u.pathname.length>1;}catch{return false;}
}
function renderSupportWidget(){
 let root=$("floatingSupport");
 if(!root){root=document.createElement("div");root.id="floatingSupport";root.className="floating-support";document.body.append(root);}
 root.classList.add("floating-support");
 // Sync visibility with the active route, including first load where showPage ran before this widget was created.
 root.classList.toggle("preset-player-offset",!!$("page-preset-player")?.classList.contains("active"));
 // Keep the support widget attached to body so page containers cannot hide or clip it.
 if(root.parentElement!==document.body)document.body.append(root);
 // Selalu sinkronkan markup agar widget lama dari cache tidak tertinggal.
 if(root.dataset.brandIconsVersion!=="9"){
  root.innerHTML='<button type="button" class="support-launch" id="supportLaunch" aria-label="Hubungi customer service" aria-expanded="false"><svg class="support-headset-icon" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 14v-3a9 9 0 0 1 18 0v3"/><path d="M5 14h2a2 2 0 0 1 2 2v3H7a4 4 0 0 1-4-4v-1Zm14 0h-2a2 2 0 0 0-2 2v3h2a4 4 0 0 0 4-4v-1Z"/></svg><span>CS</span></button><div class="support-popover" id="supportPopover"><div class="support-popover-head"><strong>Customer Service</strong><small>PILIH SALURAN RESMI</small></div><a class="support-channel support-wa" id="supportWhatsappLink" target="_blank" rel="noopener noreferrer"><span class="support-brand-icon" aria-hidden="true"><svg viewBox="0 0 32 32"><path fill="currentColor" d="M16 3.2A12.7 12.7 0 0 0 5.1 22.4L3.5 28.5l6.3-1.6A12.8 12.8 0 1 0 16 3.2Zm0 23.2c-2 0-3.9-.5-5.6-1.5l-.4-.2-3.7 1 1-3.6-.3-.4A10.3 10.3 0 1 1 16 26.4Zm5.7-7.7c-.3-.2-1.8-.9-2.1-1s-.5-.2-.7.2-.8 1-1 1.2-.4.2-.7.1a8.4 8.4 0 0 1-2.5-1.5 9.3 9.3 0 0 1-1.7-2.1c-.2-.3 0-.5.1-.7l.5-.5.3-.6c.1-.2 0-.4 0-.6l-1-2.3c-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.6.1-.9.4s-1.2 1.2-1.2 2.8 1.2 3.2 1.4 3.4a11.7 11.7 0 0 0 4.5 4c.6.2 1.1.4 1.5.5.6.2 1.2.2 1.7.1.5-.1 1.8-.7 2-1.4.3-.7.3-1.3.2-1.4s-.2-.2-.5-.3Z"/></svg></span><span><b>WhatsApp</b><small>Channel informasi</small></span></a><a class="support-channel support-tele" id="supportTelegramLink" target="_blank" rel="noopener noreferrer"><span class="support-brand-icon" aria-hidden="true"><svg viewBox="0 0 32 32"><path fill="currentColor" d="M28.8 5.2 24.5 26c-.3 1.5-1.2 1.9-2.4 1.2l-6.6-4.9-3.2 3.1c-.4.4-.7.7-1.4.7l.5-6.7L23.6 8.8c.5-.5-.1-.8-.8-.3L8.2 17.8l-6.4-2c-1.4-.4-1.4-1.4.3-2L27 4.2c1.2-.4 2.2.3 1.8 1Z"/></svg></span><span><b>Telegram</b><small>Channel informasi</small></span></a></div>';
  root.dataset.brandIconsVersion="9";
  $("supportLaunch").addEventListener("click",()=>{const open=!root.classList.contains("is-open");root.classList.toggle("is-open",open);$("supportPopover").classList.toggle("is-open",open);$("supportLaunch").setAttribute("aria-expanded",String(open));});
 }
 if(!root.dataset.outsideListener){
  document.addEventListener("click",e=>{if(!root.contains(e.target)){root.classList.remove("is-open");$("supportPopover")?.classList.remove("is-open");$("supportLaunch")?.setAttribute("aria-expanded","false");}});
  root.dataset.outsideListener="1";
 }
 $("supportWhatsappLink").href=activeSupportLinks.whatsapp;
 $("supportTelegramLink").href=activeSupportLinks.telegram;
}
async function loadSupportLinks(){
 // Tampilkan widget global seketika dengan tautan default; jangan tunggu API selesai.
 renderSupportWidget();
 try{
  const response=await fetch(API+"/support",{cache:"no-store"});
  if(!response.ok)throw Error("Support links unavailable");
  const data=await response.json();
  activeSupportLinks={whatsapp:validSupportUrl(data.whatsapp,"whatsapp")?data.whatsapp:DEFAULT_SUPPORT_LINKS.whatsapp,telegram:validSupportUrl(data.telegram,"telegram")?data.telegram:DEFAULT_SUPPORT_LINKS.telegram};
 }catch(error){console.warn("Support links:",error);}
 renderSupportWidget();
}
async function saveSupportLinks(event){
 event.preventDefault();const wa=$("supportWhatsapp").value.trim(),tg=$("supportTelegram").value.trim(),status=$("supportLinksStatus"),button=$("supportLinksSave");
 if(!validSupportUrl(wa,"whatsapp")||!validSupportUrl(tg,"telegram")){status.textContent="Pastikan link WhatsApp channel dan Telegram valid.";return;}
 button.disabled=true;status.textContent="Menyimpan konfigurasi…";
 try{const data=await api("/support",{method:"POST",auth:true,body:JSON.stringify({whatsapp:wa,telegram:tg})});activeSupportLinks={whatsapp:data.whatsapp,telegram:data.telegram};renderSupportWidget();status.textContent="Link CS berhasil diperbarui.";toast("Link CS berhasil disimpan.");}
 catch(error){status.textContent=error.message||"Gagal menyimpan link CS.";}
 finally{button.disabled=false;}
}
async function loadSupportEditor(){
 const status=$("supportLinksStatus");if(!status)return;
 try{const response=await fetch(API+"/support",{cache:"no-store"});if(!response.ok)throw Error("Gagal memuat link CS.");const data=await response.json();$("supportWhatsapp").value=data.whatsapp||DEFAULT_SUPPORT_LINKS.whatsapp;$("supportTelegram").value=data.telegram||DEFAULT_SUPPORT_LINKS.telegram;status.textContent="Link aktif saat ini berhasil dimuat.";}
 catch(error){$("supportWhatsapp").value=DEFAULT_SUPPORT_LINKS.whatsapp;$("supportTelegram").value=DEFAULT_SUPPORT_LINKS.telegram;status.textContent=error.message;}
}


loadSupportLinks();
window.addEventListener("am:auth",()=>{const panel=$("supportLinksPanel");if(panel){const isOwner=String(currentUser?.username||"").toLowerCase()==="rappsxyz00"&&currentRole==="DEVELOPER";panel.classList.toggle("hidden",!isOwner);if(isOwner)loadSupportEditor();}});

loadGlobalActivity();setInterval(loadGlobalActivity,15000);
// Pembaruan hanya dimuat saat menu dibuka; tidak ada polling database berkala.
