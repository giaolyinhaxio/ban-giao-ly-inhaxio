"use strict";
const GioiThieu = (() => {
  const ban = document.querySelector('#page-ban-giao-ly .ban-about');
  const defaults = {
    'ban-giao-ly': [ban.querySelector('h2').textContent, Array.from(ban.querySelectorAll('p'), p => p.textContent.trim().replace(/\s+/g,' ')).join('\n\n')],
    'lop-giao-ly': ['Cùng các em lớn lên trong đức tin', 'Tại giáo xứ Thánh Inhaxio, các em cùng học Giáo lý bằng tiếng Việt, lắng nghe Lời Chúa và tập cầu nguyện với nhau.\n\nTừ Chiên Con đến Ấu Nhi và Thiếu Nhi, mỗi lớp có những bài học và sinh hoạt phù hợp với lứa tuổi. Các anh chị huynh trưởng cùng gia đình giúp các em thực hành điều đã học qua những việc nhỏ mỗi ngày.'],
    'chien-con': ['Chiên Con · Khai Tâm', 'Qua những câu chuyện về Chúa Giêsu, bài hát và lời kinh ngắn, các em làm quen với đời sống đức tin.\n\nVới khẩu hiệu “Hiền lành”, các em tập lắng nghe, nhường nhịn và nói lời cảm ơn với những người bên cạnh.'],
    'au-nhi': ['Ấu Nhi · Xưng tội và Rước lễ lần đầu', 'Các em tìm hiểu Thánh lễ và chuẩn bị tâm hồn để lãnh nhận bí tích Hòa Giải và Thánh Thể.\n\nVới khẩu hiệu “Ngoan”, các em tập nhận lỗi, xin lỗi và tha thứ cho nhau ở nhà cũng như ở lớp.'],
    'thieu-nhi': ['Thiếu Nhi · Thêm Sức', 'Các em cùng tìm hiểu Lời Chúa, học về Chúa Thánh Thần và chuẩn bị lãnh nhận bí tích Thêm Sức.\n\nVới khẩu hiệu “Hy sinh”, các em tập dành thời gian giúp đỡ gia đình, quan tâm đến bạn bè và phục vụ cộng đoàn.'],
    'su-kien': ['Những dịp cùng nhau gặp gỡ', 'Từ đêm hội Trung thu đến chương trình Giáng sinh, mỗi dịp gặp gỡ là cơ hội để các em, gia đình và các anh chị huynh trưởng cùng chia sẻ niềm vui.\n\nMời bạn theo dõi những hoạt động sắp tới và xem lại các chương trình của Ban Giáo lý qua từng năm.']
  };
  const rows = new Map(), cards = new Map();
  const pageFor = k => document.getElementById('page-' + (['chien-con','au-nhi','thieu-nhi'].includes(k) ? 'class' : k));
  const node = (tag, cls, label='') => {
    const el=document.createElement(tag);
    el.className=cls; el.textContent=label; return el;
  };
  const titleFor = k => rows.get(k)?.title || defaults[k][0];
  const textFor = k => rows.get(k)?.content || defaults[k][1];
  const detailKey = path => path.startsWith('tieu-su-') && Object.hasOwn(defaults,path.slice(8)) ? path.slice(8) : '';
  let current='', detail='', draft=null, loading=true, saving=false;
  for (const [key,[title]] of Object.entries(defaults)) {
    const card=node('a','ban-about bio-card');
    card.href='#tieu-su-'+key;
    card.setAttribute('aria-label','Đọc toàn bộ giới thiệu · '+title);
    card.append(node('h2','',title), node('p','',textFor(key)));
    cards.set(key,card);
    if (key==='ban-giao-ly') ban.replaceWith(card);
    else pageFor(key).querySelector('.page-intro').after(card);
  }
  const classPage=pageFor('lop-giao-ly');
  const lists=classPage.querySelector('.child-entry-grid');
  const calendar=classPage.querySelector('#all-calendar-entry');
  const signup=classPage.querySelector('.registration-card');
  if(lists && calendar && signup){
    const grid=node('div','class-actions');
    lists.before(grid);
    grid.append(lists,calendar,signup);
  }
  const back=node('button','', '←');
  back.id='app-parent';back.type='button';back.title='Quay lại';back.setAttribute('aria-label','Quay lại');
  document.querySelector('main').before(back);
  const screen=node('section','page content-page bio-screen');
  screen.id='page-tieu-su'; screen.hidden=true;
  const heading=node('h1',''), article=node('article','bio-full'), copy=node('p','');
  const edit=node('button','secondary-button','Chỉnh sửa');
  const form=node('form','bio-editor'), field=node('textarea','');
  const titleInput=node('input',''), titleLabel=node('label','','Tiêu đề giới thiệu');
  titleInput.id='intro-title';titleInput.type='text';titleInput.required=true;titleInput.maxLength=120;
  titleLabel.htmlFor=titleInput.id;
  field.required=true;field.maxLength=6000;field.rows=12;field.id='intro-text';
  const label=node('label','','Nội dung giới thiệu công khai');label.htmlFor=field.id;
  const save=node('button','primary-button','Lưu'), cancel=node('button','secondary-button','Hủy');
  cancel.type='button';
  const actions=node('div','bio-actions'); actions.append(cancel,save);
  form.append(titleLabel,titleInput,label,field,actions);
  const status=node('p','bio-status');status.setAttribute('role','status');
  article.append(copy,edit,form,status);screen.append(heading,article);
  document.querySelector('main').append(screen);
  const admin=()=>state.user?.role==='admin';
  function draw() {
    for(const [key,card] of cards) {
      card.hidden = key!==current || !!detail;
      card.querySelector('h2').textContent=titleFor(key);
      card.setAttribute('aria-label','Đọc toàn bộ giới thiệu · '+titleFor(key));
      card.querySelector('p').textContent=textFor(key);
    }
    screen.hidden=!detail;
    back.hidden=current==='trang-chu';
    if (!detail) return;
    pageFor(detail).hidden=true;
    heading.textContent=titleFor(detail);
    copy.textContent=textFor(detail);
    form.hidden=!draft;
    copy.hidden=!!draft;
    edit.hidden=!admin() || !!draft || !rows.has(detail);
    if(!draft) status.textContent=loading?'Đang tải…':!rows.has(detail)?'Đang hiển thị bản giới thiệu có sẵn. Hãy tải lại để xem bản cập nhật.':'';
  }
  function show(path,key) {
    current=path;
    if(detail!==key || !admin()) {draft=null; field.value='';}
    detail=key;
    draw();
  }
  edit.onclick=()=>{
    if(!admin()||!rows.has(detail))return;
    draft={key:detail,revision:rows.get(detail).revision};
    titleInput.value=titleFor(detail);field.value=textFor(detail);draw();titleInput.focus();
  };
  cancel.onclick=()=>{ draft=null;draw(); };
  form.onsubmit=async e=>{
    e.preventDefault();
    if(!admin()||saving||!draft)return;
    const title=titleInput.value.trim();
    if(!title){status.textContent='Hãy nhập tiêu đề.';titleInput.focus();return;}
    const content=field.value.trim(), item=draft;
    if(!content){status.textContent='Hãy nhập nội dung giới thiệu.';return;}
    saving=save.disabled=cancel.disabled=titleInput.disabled=field.disabled=true;
    status.textContent='Đang lưu…';
    try {
      const row=await cloudFetch('/rest/v1/rpc/giaoly_intro_title_save',{p_slug:item.key,p_title:title,p_content:content,p_revision:item.revision},await cloudToken());
      if(row.slug!==item.key||row.title!==title||!row.content)throw Error('Chưa xác nhận được thay đổi.');
      rows.set(item.key,row);
      if(item===draft){draft=null;notify('Đã lưu giới thiệu.');}
      draw();
    } catch(err){ if(item===draft)status.textContent=err.message; }
    finally {saving=save.disabled=cancel.disabled=titleInput.disabled=field.disabled=false;}
  };
  back.onclick=()=>{
    if(detail){location.hash=detail;return;}
    if(current==='lich-hoc')return $('#cal-back').click();
    goToPreviousPage();
  };
  if(/^https:\/\//.test(window.APP_CONFIG.electionUrl)){
    document.querySelectorAll('a[href="#bau-cu"]').forEach(a=>a.href=window.APP_CONFIG.electionUrl);
  }
  async function load(){
    try{
      const data=await cloudFetch('/rest/v1/giaoly_intro?select=slug,title,content,revision',undefined,null,'GET');
      for(const row of data)if(Object.hasOwn(defaults,row.slug)) rows.set(row.slug,row);
    }catch{ /* Nội dung mặc định vẫn đọc được khi không có mạng. */ }
    finally{loading=false;draw();}
  }
  load();
  return {show,detailKey};
})();
