'use strict';
const ORG_SLOTS=[
 ['cha-dac-trach','Cha đặc trách','lead'],['cha-phu-trach','Cha phụ trách','lead'],['so-dong-hanh','Sơ đồng hành','lead'],['truong-ban','Trưởng ban','lead'],
 ['su-kien','Sự kiện','team'],['hau-can','Hậu cần – Quản kho','team'],['thu-ky','Thư ký','team'],['truyen-thong','Truyền thông','team'],['thu-quy','Thủ quỹ','team'],['phung-vu','Ban Phụng vụ','team'],['sinh-hoat','Ban Sinh hoạt','team'],
 ['chien-con','Lớp Chiên Con (Khai Tâm)','class'],['au-nhi','Lớp Ấu Nhi (XTRL)','class'],['thieu-nhi','Lớp Thiếu Nhi (Thêm Sức)','class']
];
let orgEpoch=0,orgEditEpoch=0,orgRows=[],orgEditing=null,orgSaving=false;
function clearOrg(){orgEpoch++;orgEditEpoch++;orgRows=[];orgEditing=null;$('#org-body').replaceChildren();$('#org-edit-rows').replaceChildren();$('#org-picker').replaceChildren();if($('#org-dialog').open)$('#org-dialog').close();orgSaving=false;$('#org-save').disabled=false;}
async function renderOrg(){
 const epoch=++orgEpoch,body=$('#org-body');body.replaceChildren();
 if(!state.user){body.textContent='Đăng nhập để xem sơ đồ.';return;}
 body.textContent='Đang tải sơ đồ…';
 try{const rows=await staffCall('giaoly_org_slots?select=slot_key,members,revision',undefined,'GET');if(epoch!==orgEpoch)return;orgRows=rows;drawOrg();}
 catch(err){if(epoch!==orgEpoch)return;body.textContent='Không tải được sơ đồ. '+err.message;body.append(staffButton('Thử lại',renderOrg));}
}
function drawOrg(){
 const body=$('#org-body');body.replaceChildren();
 const tree=textElement('div','org-tree',''),lead=textElement('div','org-lead',''),branches=textElement('div','org-branches','');
 const teams=textElement('section','org-branch',''),classes=textElement('section','org-branch','');
 teams.append(textElement('h2','org-branch-title','CÁC BAN PHỤC VỤ'));classes.append(textElement('h2','org-branch-title','CÁC LỚP GIÁO LÝ'));
 for(const [key,title,group] of ORG_SLOTS){
  const row=orgRows.find(r=>r.slot_key===key),card=textElement('section','org-card org-'+key,'');
  const header=textElement('div','org-card-heading','');header.append(textElement('h3','',title));
  if(state.user?.role==='admin'&&row){const edit=staffButton('✎',()=>openOrg(key),'staff-icon');edit.setAttribute('aria-label','Sửa '+title);edit.title='Thêm / sửa người';header.append(edit);}
  card.append(header);
  if(!row)card.append(textElement('p','org-empty','Chưa có cấu hình ô này. Cần chạy bản cập nhật sơ đồ trong Supabase.'));
  else if(!row.members.length)card.append(textElement('p','org-empty','Chưa phân công'));
  else {const list=document.createElement('ul');for(const person of row.members){const li=document.createElement('li');li.append(textElement('span','org-person-name',person.name));if(person.note)li.append(textElement('small','org-person-note',person.note));list.append(li);}card.append(list);}
  (group==='lead'?lead:group==='team'?teams:classes).append(card);
 }
 branches.append(teams,classes);tree.append(lead,branches);body.append(tree);
}
function orgPersonRow(person={name:'',note:''}){
 const wrap=textElement('div','org-edit-person','');
 const name=document.createElement('input');name.className='org-name';name.required=true;name.maxLength=180;name.value=person.name;name.placeholder='Tên Thánh và họ tên';name.setAttribute('aria-label','Tên Thánh và họ tên');
 const note=document.createElement('input');note.className='org-note';note.maxLength=160;note.value=person.note||'';note.placeholder='Vai trò / ghi chú (không bắt buộc)';note.setAttribute('aria-label','Vai trò hoặc ghi chú');
 const controls=textElement('div','org-person-controls','');
 for(const [label,title,fn] of [['↑','Đưa lên',()=>{if(wrap.previousElementSibling)wrap.previousElementSibling.before(wrap);}],['↓','Đưa xuống',()=>{if(wrap.nextElementSibling)wrap.nextElementSibling.after(wrap);}],['×','Bỏ người khỏi ô này',()=>wrap.remove()]]){const b=staffButton(label,()=>{if(!orgSaving)fn();},'staff-icon');b.title=title;b.setAttribute('aria-label',title);controls.append(b);}
 wrap.append(name,note,controls);$('#org-edit-rows').append(wrap);return name;
}
async function openOrg(key){
 if(state.user?.role!=='admin')return;
 const row=orgRows.find(r=>r.slot_key===key);if(!row)return;
 orgEditing=structuredClone(row);const epoch=++orgEditEpoch;orgSaving=false;
 $('#org-edit-title').textContent=ORG_SLOTS.find(s=>s[0]===key)[1];$('#org-error').textContent='';$('#org-picker-error').textContent='';$('#org-edit-rows').replaceChildren();row.members.forEach(orgPersonRow);$('#org-form').querySelectorAll('input,select,button').forEach(n=>n.disabled=false);
 const picker=$('#org-picker');picker.replaceChildren(new Option('Đang tải…',''));$('#org-dialog').showModal();
 try{let rows=[],offset=0;while(true){const page=await staffCall('giaoly_staff?select=id,saint_name,full_name&order=full_name.asc,id.asc&limit=500&offset='+offset,undefined,'GET');if(epoch!==orgEditEpoch||state.user?.role!=='admin')return;rows.push(...page);if(page.length<500)break;offset+=500;}
 picker.replaceChildren(new Option('Chọn người…',''));for(const r of rows){const name=[r.saint_name,r.full_name].filter(Boolean).join(' ');picker.append(new Option(name,name));}
 }catch(err){if(epoch===orgEditEpoch){picker.replaceChildren(new Option('Nhập tên trực tiếp bên dưới',''));$('#org-picker-error').textContent='Chưa tải được danh sách. Có thể nhập tên bằng nút “Thêm người”.';}}
}
$('#org-person-add').addEventListener('click',()=>{if(state.user?.role==='admin'&&!orgSaving)orgPersonRow().focus();});
$('#org-pick-add').addEventListener('click',()=>{if(state.user?.role==='admin'&&!orgSaving&&$('#org-picker').value)orgPersonRow({name:$('#org-picker').value,note:''}).focus();});
$('#org-dialog').addEventListener('close',()=>{orgEditEpoch++;orgEditing=null;});
$('#org-form').addEventListener('submit',async e=>{
 e.preventDefault();if(state.user?.role!=='admin'||!orgEditing||orgSaving)return;
 const members=[...document.querySelectorAll('#org-edit-rows .org-edit-person')].map(n=>({name:n.querySelector('.org-name').value.trim(),note:n.querySelector('.org-note').value.trim()}));
 if(members.length>60||members.some(p=>!p.name||p.name.length>180||p.note.length>160)){$('#org-error').textContent='Mỗi ô tối đa 60 người. Nhập tên cho từng người.';return;}
 const epoch=orgEditEpoch,routeEpoch=orgEpoch,row=orgEditing;orgSaving=true;$('#org-save').disabled=true;$('#org-form').querySelectorAll('input,select,button:not([data-close-dialog])').forEach(n=>n.disabled=true);$('#org-error').textContent='';
 try{const saved=await staffCall('rpc/giaoly_org_save',{p_slot:row.slot_key,p_revision:row.revision,p_members:members});if(routeEpoch!==orgEpoch)return;
 orgRows=orgRows.map(r=>r.slot_key===saved.slot_key?saved:r);drawOrg();
 if(epoch===orgEditEpoch){$('#org-dialog').close();notify('Đã lưu phân công.');}
 }catch(err){if(epoch===orgEditEpoch)$('#org-error').textContent=err.message;}
 finally{if(epoch===orgEditEpoch){orgSaving=false;$('#org-form').querySelectorAll('input,select,button').forEach(n=>n.disabled=false);}}
});
$('#org-reload').addEventListener('click',()=>{clearOrg();renderOrg();});
