import { createClient } from "https://esm.sh/@supabase/supabase-js@2.120.0";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./config.js";

const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const $ = (id) => document.getElementById(id);
let currentUser = null;
let isSignUp = false;
let toastTimer;

function toast(message) {
  const el = $("toast"); el.textContent = message; el.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove("show"), 2800);
}
function setAuthMode(signup) {
  isSignUp = signup;
  $("authTitle").innerHTML = signup ? "JOIN THE<br><span>WORKSHOP.</span>" : "ENTER THE<br><span>WORKSHOP.</span>";
  $("authCopy").textContent = signup ? "Create your AM account to get started." : "Sign in to sync your AM account.";
  $("authSubmit").textContent = signup ? "CREATE ACCOUNT ↗" : "SIGN IN ↗";
  $("authMode").textContent = signup ? "Already have an account? Sign in" : "New here? Create an account";
  $("usernameWrap").classList.toggle("hidden", !signup);
  $("password").autocomplete = signup ? "new-password" : "current-password";
  $("authMessage").textContent = "";
}
function openAuth() { $("authDialog").showModal(); }
function setSignedIn(user) {
  currentUser = user;
  $("authOpen").classList.toggle("hidden", !!user);
  $("signOut").classList.toggle("hidden", !user);
  $("accountAction").textContent = user ? "ACCOUNT CONNECTED ✓" : "SIGN IN TO CONTINUE ↗";
  $("profileName").textContent = user ? (user.user_metadata?.username || user.email?.split("@")[0] || "AM PLAYER").toUpperCase() : "GUEST PLAYER";
  $("profileEmail").textContent = user?.email || "Sign in to load your profile";
  $("avatar").textContent = user ? (user.user_metadata?.username || user.email || "A").slice(0,1).toUpperCase() : "?";
  if (user) loadDashboard();
  else {
    $("planValue").textContent = "GUEST"; $("telegramValue").textContent = "NOT LINKED";
    $("quotaUsed").textContent = "—"; $("quotaLimit").textContent = "—";
    $("quotaReset").textContent = "SIGN IN REQUIRED";
    $("notificationList").innerHTML = '<p class="empty-state">Sign in to receive platform updates.</p>';
    $("jobList").innerHTML = '<p class="empty-state">Sign in to load your history.</p>';
  }
}
async function loadDashboard() {
  if (!currentUser) return;
  const uid = currentUser.id;
  const [profileRes, notificationRes, jobsRes, serverRes] = await Promise.all([
    supabase.from("profiles").select("username,telegram_id,plan,daily_limit,used_today,usage_reset_at").eq("id",uid).maybeSingle(),
    supabase.from("notifications").select("id,title,body,kind,read_at,created_at").eq("user_id",uid).order("created_at",{ascending:false}).limit(5),
    supabase.from("service_jobs").select("id,service,status,server_no,created_at").eq("user_id",uid).order("created_at",{ascending:false}).limit(5),
    supabase.from("server_status").select("server_no,label,status,checked_at").order("server_no")
  ]);
  if (profileRes.error) console.error("Profile:",profileRes.error);
  const p = profileRes.data;
  if (p) {
    $("profileName").textContent = (p.username || currentUser.email?.split("@")[0] || "AM PLAYER").toUpperCase();
    $("planValue").textContent = (p.plan || "free").toUpperCase();
    $("telegramValue").textContent = p.telegram_id ? "LINKED" : "NOT LINKED";
    $("quotaUsed").textContent = p.used_today ?? 0;
    $("quotaLimit").textContent = ["premium","owner"].includes(p.plan) ? "∞" : (p.daily_limit ?? 10);
    const limit = ["premium","owner"].includes(p.plan) ? 0 : (p.daily_limit || 10);
    $("quotaBar").style.width = limit ? Math.min(100,(p.used_today/limit)*100)+"%" : "100%";
    $("quotaReset").textContent = "RESET " + (p.usage_reset_at || "DAILY");
  }
  if (notificationRes.error) console.error("Notifications:",notificationRes.error);
  $("notificationList").innerHTML = notificationRes.data?.length ? notificationRes.data.map(n => `<div class="notification-item"><strong>${escapeHtml(n.title)}</strong><p>${escapeHtml(n.body || "")}</p><time>${new Date(n.created_at).toLocaleString("id-ID")}</time></div>`).join("") : '<p class="empty-state">No notifications yet. Updates from AM Bot will appear here.</p>';
  if (jobsRes.error) console.error("Jobs:",jobsRes.error);
  $("jobList").innerHTML = jobsRes.data?.length ? jobsRes.data.map(j => `<div class="job-row"><span>${escapeHtml(j.service)} · S${j.server_no ?? "-"}</span><b>${escapeHtml(j.status.toUpperCase())}</b></div>`).join("") : '<p class="empty-state">No requests yet.</p>';
  if (serverRes.error) console.error("Servers:",serverRes.error);
  $("serverList").innerHTML = serverRes.data?.length ? serverRes.data.map(s => `<div class="server-row"><span>${escapeHtml(s.label.toUpperCase())}</span><b class="status ${s.status}">${escapeHtml(s.status.toUpperCase())}</b></div>`).join("") : '<p class="empty-state">Server status not reported yet.</p>';
}
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}

$("authOpen").addEventListener("click", openAuth);
$("heroStart").addEventListener("click", () => currentUser ? $("workspace").scrollIntoView({behavior:"smooth"}) : openAuth());
$("accountAction").addEventListener("click", () => currentUser ? $("workspace").scrollIntoView({behavior:"smooth"}) : openAuth());
$("authMode").addEventListener("click", () => setAuthMode(!isSignUp));
$("authForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const email = $("email").value.trim();
  const password = $("password").value;
  const username = $("username").value.trim();
  const submit = $("authSubmit");
  submit.disabled = true; submit.textContent = "PLEASE WAIT…"; $("authMessage").textContent = "";
  try {
    if (isSignUp) {
      const {data,error} = await supabase.auth.signUp({email,password,options:{data:{username:username || email.split("@")[0]}}});
      if (error) throw error;
      if (data.session) { $("authDialog").close(); toast("Account created. Welcome to AM."); }
      else $("authMessage").textContent = "Account created. Check your email to confirm, then sign in.";
    } else {
      const {error} = await supabase.auth.signInWithPassword({email,password});
      if (error) throw error;
      $("authDialog").close(); toast("Welcome back.");
    }
  } catch (error) { $("authMessage").textContent = error.message || "Authentication failed."; }
  finally { submit.disabled = false; submit.textContent = isSignUp ? "CREATE ACCOUNT ↗" : "SIGN IN ↗"; }
});
$("signOut").addEventListener("click", async () => {
  const {error} = await supabase.auth.signOut();
  if (error) toast(error.message); else { setSignedIn(null); toast("Signed out."); }
});
$("themeToggle").addEventListener("click", () => document.body.classList.toggle("dark"));

supabase.auth.onAuthStateChange((_event,session) => setSignedIn(session?.user || null));
const {data:{session}} = await supabase.auth.getSession();
setSignedIn(session?.user || null);

supabase.channel("am-platform-live")
  .on("postgres_changes",{event:"*",schema:"public",table:"server_status"},() => loadDashboard())
  .on("postgres_changes",{event:"INSERT",schema:"public",table:"notifications"},(payload) => {
    if (currentUser && payload.new.user_id === currentUser.id) { toast("New AM notification"); loadDashboard(); }
  })
  .on("postgres_changes",{event:"*",schema:"public",table:"service_jobs"},(payload) => {
    if (currentUser && payload.new.user_id === currentUser.id) loadDashboard();
  }).subscribe();