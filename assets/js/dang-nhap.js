"use strict";
let accountRefreshVersion=0;
function renderAccount() {
  // Clear links even when signing out on another page or while offline.
  $("#class-link").removeAttribute("href");
  $("#class-link").hidden = $("#class-empty").hidden = true;
  if (!state.user) state.links = {};
  if (state.user?.role !== "admin") $("#links-form").reset();
  $("#header-auth").hidden = !!state.user;
  $("#header-logout").hidden = !state.user;
  $("#drawer-logout").hidden = !state.user;
  $("#drawer-auth").hidden = !!state.user;
  $("#account-chip").hidden = !state.user;
  if (state.user) $("#account-chip").textContent = `${state.user.name} · ${state.user.role === "admin" ? "Quản trị" : "Thành viên"}`;
  const existing = $("#admin-nav");
  if (existing) existing.remove();
  if (state.user?.role === "admin") {
    const link = textElement("a", "", "Quản trị liên kết");
    link.id = "admin-nav";
    link.href = "#quan-tri";
    link.dataset.nav = "quan-tri";
    $(".drawer-separator").before(link);
  }
}

async function refresh() {
  const version=++accountRefreshVersion;
  const incoming = await request("/api/state");
  if(version!==accountRefreshVersion)return;
  clearStaff(); clearChildren(); clearOrg();
  Object.assign(state, incoming);
  renderAccount();
  const ban=$('#ban-link');if(ban){ban.hidden=!state.user||!state.links.ban_giao_ly;ban.removeAttribute('href');if(!ban.hidden)ban.href=state.links.ban_giao_ly;}
  route();
}

function setAuthMode(mode) {
  authMode = mode;
  const setup = mode === "setup";
  const login = mode === "login";
  $("#auth-title").textContent = setup ? "Tạo quản trị viên" : login ? "Đăng nhập" : "Tạo tài khoản";
  $("#auth-subtitle").textContent = setup ? "Bước đầu tiên: tạo tài khoản quản trị trên máy này." : login ? "Đăng nhập bằng tên tài khoản và mật khẩu." : "Tạo tài khoản người dùng để xem thông tin nội bộ.";
  $("#auth-remember-row").hidden = !login;
  $("#auth-name-row").hidden = login;
  $("#auth-name").required = !login;
  $("#auth-password").autocomplete = login ? "current-password" : "new-password";
  $("#auth-submit").textContent = setup ? "Tạo tài khoản quản trị" : login ? "Đăng nhập" : "Tạo tài khoản";
  $("#auth-switch").hidden = true;
  $("#auth-switch").textContent = login ? "Chưa có tài khoản? Tạo tài khoản người dùng" : "Đã có tài khoản? Đăng nhập";
  $("#auth-error").hidden = true;
}

function openAuth() {
  setAuthMode("login");
  $("#auth-form").reset();
  $("#auth-remember").checked = false;
  $("#auth-dialog").showModal();
}

async function submitAuth(event) {
  event.preventDefault();
  const error = $("#auth-error");
  error.hidden = true;
  const body = { username: $("#auth-username").value.trim(), password: $("#auth-password").value };
  body.remember = authMode === "login" && $("#auth-remember").checked;
  if (authMode !== "login") body.name = $("#auth-name").value.trim();
  try {
    $("#auth-submit").disabled = true;
    const result = await request("/api/login", "POST", body);
    $("#auth-password").value = "";
    $("#auth-dialog").close();
    await refresh();
    if (result.warning) notify(result.warning);
    else notify(state.user?`Xin chào, ${state.user.name}!`:'Tài khoản chưa được cấp quyền. Liên hệ quản trị viên.');
  } catch (err) {
    error.textContent = err.message;
    error.hidden = false;
  } finally {
    $("#auth-submit").disabled = false;
  }
}

$("#auth-dialog").addEventListener("close", () => $("#auth-form").reset());
$("#header-auth").addEventListener("click", openAuth);
$("#header-logout").addEventListener("click", () => $("#drawer-logout").click());
$("#drawer-auth").addEventListener("click", () => { toggleMenu(false); openAuth(); });
$("#drawer-logout").addEventListener("click", async () => {
  toggleMenu(false);
  accountRefreshVersion++;
  clearStaff(); clearChildren(); clearOrg(); state.user=null; renderAccount(); route();
  try { await request("/api/logout", "POST", {}); await refresh(); notify("Đã đăng xuất."); }
  catch (err) { notify(err.message); }
});
$("#auth-switch").addEventListener("click", () => setAuthMode(authMode === "login" ? "register" : "login"));
$("#auth-form").addEventListener("submit", submitAuth);
