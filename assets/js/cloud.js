'use strict';
// Only public credentials are allowed. Authorization is enforced in PostgreSQL.
const cloudConfig=window.APP_CONFIG;
const sessionKey = 'inhaxio-static-auth-v1';
const rememberKey = 'inhaxio-giao-ly-remember-v1';
const rememberMs = 30 * 24 * 60 * 60 * 1000;
let renewing = null, expiryTimer;

function readSession(persistent) {
  try {
    const store = persistent ? localStorage : sessionStorage;
    const key = persistent ? rememberKey : sessionKey;
    const s = JSON.parse(store.getItem(key) || 'null');
    if (!s) return null;
    if (!s.access_token || !s.refresh_token ||
        (persistent && (!Number.isFinite(s.until) || s.until <= Date.now() ||
                        s.until > Date.now() + rememberMs || !s.id))) {
      store.removeItem(key);
      return null;
    }
    if (!persistent) delete s.until;
    return s;
  } catch { return null; }
}

let cloudSession = readSession(false) || readSession(true);

function clearCloudSession() {
  clearTimeout(expiryTimer);
  cloudSession = null;
  renewing = null;
  try { sessionStorage.removeItem(sessionKey); } catch {}
  try { localStorage.removeItem(rememberKey); } catch {}
}

// Only store the two tokens and session metadata. Never persist the login form.
function saveCloudSession(data, until, id) {
  const s = {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: data.expires_at || Math.floor(Date.now()/1000) + (data.expires_in || 3600)
  };
  if (until) {
    s.until = until;
    s.id = id;
    try {
      localStorage.setItem(rememberKey, JSON.stringify(s));
      cloudSession = s;
      checkRememberedSession();
      return true;
    } catch {
      try { localStorage.removeItem(rememberKey); } catch {}
      delete s.until;
      delete s.id;
    }
  }
  cloudSession = s;
  try { sessionStorage.setItem(sessionKey, JSON.stringify(s)); } catch {}
  return !until;
}

// A tab may be suspended for days on a phone, or another tab may sign out.
function checkRememberedSession() {
  clearTimeout(expiryTimer);
  if (!cloudSession?.until) return;
  const latest = readSession(true);
  if (latest?.id !== cloudSession.id) {
    cloudSession = null;
    location.reload();
    return;
  }
  cloudSession = latest;
  expiryTimer = setTimeout(checkRememberedSession, Math.min(latest.until - Date.now(), 86400000));
}
checkRememberedSession();
window.addEventListener('storage', e => {
  if (e.key === rememberKey || e.key === null) checkRememberedSession();
});
window.addEventListener('pageshow', checkRememberedSession);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) checkRememberedSession();
});

function cloudReady(){
 if(!/^https:\/\/[^/]+$/.test(cloudConfig.supabaseUrl)||!cloudConfig.supabaseKey)throw Error('Chưa cấu hình Supabase trong assets/config.js.');
 if(cloudConfig.supabaseKey.startsWith('sb_secret_'))throw Error('Không được dùng Secret key trên trình duyệt.');
 try {const payload=JSON.parse(atob(cloudConfig.supabaseKey.split('.')[1]));if(payload.role==='service_role')throw Error('SECRET');}catch(e){if(e.message==='SECRET')throw Error('Không được dùng service_role key trên trình duyệt.');}
}
async function cloudFetch(path,body,token,method='POST'){
 cloudReady();
 const headers={apikey:cloudConfig.supabaseKey,'Content-Type':'application/json'};
 if(token)headers.Authorization='Bearer '+token;
 let response;try{response=await fetch(cloudConfig.supabaseUrl+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});}catch{throw Error('Không kết nối được Supabase. Kiểm tra địa chỉ dự án và kết nối mạng.');}
 const data=await response.json().catch(()=>({}));
 if(!response.ok){const err=Error(data.msg||data.message||data.error_description||'Không thể xử lý yêu cầu.');err.status=response.status;throw err;}return data;
}
async function cloudToken() {
  checkRememberedSession();
  const previous = cloudSession;
  if (!previous) return null;
  if (previous.expires_at * 1000 > Date.now() + 60000) return previous.access_token;
  if (renewing) return renewing;
  const renew = async () => {
    checkRememberedSession();
    const s = cloudSession;
    if (!s || s.refresh_token !== previous.refresh_token) {
      return previous.id && previous.id === s?.id ? s.access_token : null;
    }
    try {
      const fresh = await cloudFetch('/auth/v1/token?grant_type=refresh_token',
        {refresh_token: s.refresh_token});
      checkRememberedSession();
      // A late response must never restore a logged-out or expired session.
      if (cloudSession?.refresh_token !== s.refresh_token) return null;
      if (!saveCloudSession(fresh, s.until, s.id)) {
        notify('Thiết bị không cho phép ghi nhớ. Phiên này chỉ dùng trong tab hiện tại.');
      }
      return fresh.access_token;
    } catch (err) {
      checkRememberedSession();
      if (cloudSession?.refresh_token === s.refresh_token && [400,401,403].includes(err.status)) {
        clearCloudSession();
        location.reload();
        return null;
      }
      throw err;
    }
  };
  // Supabase rotates refresh tokens. Serialize refreshes from multiple tabs.
  const pending = previous.until && navigator.locks
    ? navigator.locks.request(rememberKey, renew) : renew();
  renewing = pending;
  try { return await pending; }
  finally { if (renewing === pending) renewing = null; }
}
async function request(path,method='GET',body){
 if(path==='/api/login'){
  const username=String(body.username||'').trim().toLowerCase();
  if(!/^[a-z0-9_]{3,40}$/.test(username))throw Error('Tên tài khoản gồm 3–40 ký tự: chữ không dấu, số hoặc dấu gạch dưới.');
  const s=await cloudFetch('/auth/v1/token?grant_type=password',{email:username+'@users.inhaxio.invalid',password:body.password});
  clearCloudSession();
  const remember = body.remember === true;
  const saved = saveCloudSession(s, remember ? Date.now() + rememberMs : 0,
    remember ? crypto.getRandomValues(new Uint32Array(4)).join('-') : null);
  return {ok:true, warning:saved ? '' : 'Thiết bị không cho phép ghi nhớ. Phiên này chỉ dùng trong tab hiện tại.'};
 }
 if(path==='/api/logout'){
  const token=cloudSession?.access_token;clearCloudSession();
  if(token)await cloudFetch('/auth/v1/logout?scope=local',{},token).catch(()=>{});return {ok:true};
 }
 const token=await cloudToken();
 if(path==='/api/state')return cloudFetch('/rest/v1/rpc/giaoly_web_state',{},token);
 if(path==='/api/links'&&method==='PUT')return cloudFetch('/rest/v1/rpc/giaoly_web_links',{p_links:body},token);
 const m=path.match(/^\/api\/events(?:\/(\d+))?$/);
 if(m&&['POST','PUT','DELETE'].includes(method))return cloudFetch('/rest/v1/rpc/giaoly_web_event',{p_action:method,p_id:m[1]?Number(m[1]):null,p_data:body||{}},token);
 throw Error('Chức năng này thuộc app Bầu cử riêng.');
}
