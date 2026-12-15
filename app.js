const API = "https://am-premium-free-api.rappsxyz.workers.dev";
const $ = (id) => document.getElementById(id);
let currentUser = null;
let isSignUp = false;
let toastTimer;

function toast(message) {
  const el = $("toast");
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2800);
}

async function api(path, options = {}) {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  if (options.auth && currentUser?.token) headers.Authorization = "Bearer " + currentUser.token;
  const response = await fetch(API + path, { ...options, headers });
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

function setSignedIn(user) {
  currentUser = user;
  $("authOpen").classList.toggle("hidden", !!user);
  $("signOut").classList.add("hidden");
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
    $("telegramValue").textContent = "BOT NOT LINKED";
    $("quotaUsed").textContent = me.used_today ?? 0;
    $("quotaLimit").textContent = me.daily_limit ?? 10;
    const limit = Number(me.daily_limit || 10);
    $("quotaBar").style.width = Math.min(100, (Number(me.used_today || 0) / limit) * 100) + "%";
    $("quotaReset").textContent = "DAILY LIMIT";
    $("notificationList").innerHTML = '<p class="empty-state">Platform notifications will appear here.</p>';
    $("jobList").innerHTML = '<p class="empty-state">Your processing history will appear here.</p>';
  } catch (error) {
    toast(error.message);
    setSignedIn(null);
  }
}

$("authOpen").addEventListener("click", openAuth);
$("heroStart").addEventListener("click", () => currentUser ? $("workspace").scrollIntoView({ behavior: "smooth" }) : openAuth());
$("accountAction").addEventListener("click", () => currentUser ? $("workspace").scrollIntoView({ behavior: "smooth" }) : openAuth());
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
      $("authMessage").textContent = "Account created. Sign in with your new username.";
      $("password").value = "";
      setAuthMode(false);
      $("usernameAuth").value = username;
      $("authMessage").textContent = "Account created. You can sign in now.";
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

$("themeToggle").addEventListener("click", () => document.body.classList.toggle("dark"));
setAuthMode(false);
setSignedIn(null);
loadStats();
