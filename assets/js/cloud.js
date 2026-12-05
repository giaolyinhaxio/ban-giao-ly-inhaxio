'use strict';
// Only public credentials are allowed. Authorization is enforced in PostgreSQL.
const cloudConfig=window.APP_CONFIG;
let cloudSession=null, renewing=null;
const sessionKey='inhaxio-static-auth-v1';
try {cloudSession=JSON.parse(sessionStorage.getItem(sessionKey)||'null');}catch{}
function saveCloudSession(s){if(s&&!s.expires_at)s.expires_at=Math.floor(Date.now()/1000)+(s.expires_in||3600);cloudSession=s;try{if(s)sessionStorage.setItem(sessionKey,JSON.stringify(s));else sessionStorage.removeItem(sessionKey);}catch{}}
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
async function cloudToken(){
 if(!cloudSession)return null;
 if(cloudSession.expires_at*1000>Date.now()+60000)return cloudSession.access_token;
 if(!renewing)renewing=cloudFetch('/auth/v1/token?grant_type=refresh_token',{refresh_token:cloudSession.refresh_token}).then(s=>{saveCloudSession(s);return s.access_token;}).catch(e=>{if(e.status===400||e.status===401)saveCloudSession(null);throw e;}).finally(()=>renewing=null);
 return renewing;
}
async function request(path,method='GET',body){
 if(path==='/api/login'){
  const username=String(body.username||'').trim().toLowerCase();
  if(!/^[a-z0-9_]{3,40}$/.test(username))throw Error('Tên tài khoản gồm 3–40 ký tự: chữ không dấu, số hoặc dấu gạch dưới.');
  const s=await cloudFetch('/auth/v1/token?grant_type=password',{email:username+'@users.inhaxio.invalid',password:body.password});saveCloudSession(s);return {ok:true};
 }
 if(path==='/api/logout'){
  const token=cloudSession?.access_token;saveCloudSession(null);
  if(token)await cloudFetch('/auth/v1/logout',{},token).catch(()=>{});return {ok:true};
 }
 const token=await cloudToken();
 if(path==='/api/state')return cloudFetch('/rest/v1/rpc/giaoly_web_state',{},token);
 if(path==='/api/links'&&method==='PUT')return cloudFetch('/rest/v1/rpc/giaoly_web_links',{p_links:body},token);
 const m=path.match(/^\/api\/events(?:\/(\d+))?$/);
 if(m&&['POST','PUT','DELETE'].includes(method))return cloudFetch('/rest/v1/rpc/giaoly_web_event',{p_action:method,p_id:m[1]?Number(m[1]):null,p_data:body||{}},token);
 throw Error('Chức năng này thuộc app Bầu cử riêng.');
}
