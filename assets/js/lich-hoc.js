'use strict';
const CAL_CLASSES = [['chien-con', 'Lớp Chiên Con (Khai Tâm)'], ['au-nhi', 'Lớp Ấu Nhi (XTRL)'], ['thieu-nhi', 'Lớp Thiếu Nhi (Thêm Sức)']];
const CAL_TYPES = ['Giáo lý', 'Sinh hoạt', 'Tìm hiểu Kinh Thánh', 'Sự kiện', 'Nghỉ', 'Khác'];
let calEpoch = 0, calEditEpoch = 0, calRows = [], calEditing = null, calSaving = false;
const calEl = id => document.getElementById(id);
function calButton(text, label, fn) { const b = textElement('button', 'staff-icon', text); b.type = 'button'; b.title = label; b.setAttribute('aria-label', label); b.addEventListener('click', fn); return b; }
function calDateLabel(iso) { const [y, m, d] = iso.split('-'); return d + '/' + m + '/' + y; }
// Calendar dates use UTC arithmetic only; displayed values are plain dates.
function calDates(year, month) { const days = []; let ordinal = 0; for (let d = 1; d <= new Date(Date.UTC(year, month, 0)).getUTCDate(); d++) { if (new Date(Date.UTC(year, month - 1, d)).getUTCDay() !== 0) continue; ordinal++; if ([1, 3, 5].includes(ordinal)) days.push(year + '-' + String(month).padStart(2, '0') + '-' + String(d).padStart(2, '0')); } return days; }
function calSchoolDates(year) {
    const dates = [];
    for (let month = 9; month <= 12; month++)dates.push(...calDates(year, month));
    for (let month = 1; month <= 7; month++)dates.push(...calDates(year + 1, month));
    return dates;
}
function clearCalendar() { calEpoch++; calEditEpoch++; calRows = []; calEditing = null; calSaving = false; calEl('cal-body').replaceChildren(); calEl('cal-edit-rows').replaceChildren(); calEl('cal-staff-options').replaceChildren(); if (calEl('cal-dialog').open) calEl('cal-dialog').close(); }
function calendarRoute(path) { clearCalendar(); document.querySelectorAll('[data-calendar-member]').forEach(n => n.hidden = !state.user); const entry = calEl('class-calendar-entry'); if (CAL_CLASSES.some(c => c[0] === path)) entry.dataset.class = path; if (path === 'lich-hoc') renderCalendar(); }
async function calCall(path, body, method = 'POST') { const token = await cloudToken(); if (!token) throw Error('Vui lòng đăng nhập lại.'); return cloudFetch('/rest/v1/' + path, body, token, method); }
async function renderCalendar() {
    const selectedClass = calEl('cal-class').value;
    calEl('cal-back').href = selectedClass === 'all'
        ? '#lop-giao-ly'
        : '#' + selectedClass;
    const epoch = ++calEpoch, body = calEl('cal-body'); body.replaceChildren();
    if (!state.user) { body.textContent = 'Đăng nhập để xem lịch học.'; return; }
    const year = Number(calEl('cal-year').value), start = year + '-09-01', end = (year + 1) + '-07-31';
    calEl('cal-range').textContent = 'Từ 01/09/' + year + ' đến 31/07/' + (year + 1);
    body.textContent = 'Đang tải lịch học…';
    try { const rows = await calCall('giaoly_class_schedule?select=class_key,lesson_date,lessons,revision&lesson_date=gte.' + start + '&lesson_date=lte.' + end + '&order=lesson_date.asc,class_key.asc&limit=500', undefined, 'GET'); if (epoch !== calEpoch) return; calRows = rows; drawCalendar(year); }
    catch (err) { if (epoch === calEpoch) { body.textContent = 'Không tải được lịch học. ' + err.message; body.append(calButton('↻', 'Thử lại', renderCalendar)); } }
}
function drawCalendar(year) {
    const body = calEl('cal-body'); body.replaceChildren(); const choice = calEl('cal-class').value;
    for (const date of calSchoolDates(year)) {
        const card = textElement('article', 'cal-day', ''), header = document.createElement('header'); header.append(textElement('h2', '', 'CHÚA NHẬT · ' + calDateLabel(date))); card.append(header);
        for (const [key, label] of CAL_CLASSES.filter(c => choice === 'all' || c[0] === choice)) {
            const section = textElement('section', 'cal-section', ''); section.dataset.class = key; const top = textElement('div', 'cal-section-heading', ''); top.append(textElement('h3', '', label));
            if (state.user?.role === 'admin') top.append(calButton('✎', 'Sửa lịch ' + label + ' ngày ' + calDateLabel(date), () => openCalendar(date, key)));
            section.append(top); const row = calRows.find(r => r.lesson_date === date && r.class_key === key);
            if (!row?.lessons.length) section.append(textElement('p', 'cal-empty', 'Chưa có nội dung tiết học.'));
            else {
                const table = document.createElement('table'), head = table.createTHead().insertRow();['Tiết học', 'Nội dung', 'Người phụ trách'].forEach(label => { const th = textElement('th', '', label); th.scope = 'col'; head.append(th); }); const tbody = table.createTBody();
                for (const lesson of row.lessons) { const tr = tbody.insertRow(), type = textElement('span', 'cal-type', lesson.type); type.dataset.kind = lesson.type; tr.insertCell().append(type); tr.insertCell().textContent = lesson.content || '—'; tr.insertCell().textContent = lesson.teacher || '—'; } section.append(table);
            }
            card.append(section);
        } body.append(card);
    }
}
function calRenumber() { calEl('cal-edit-rows').querySelectorAll('.cal-edit-row').forEach((r, i) => r.querySelector('strong').textContent = 'Tiết ' + (i + 1)); }
function calLessonRow(lesson = { type: 'Giáo lý', content: '', teacher: '' }) {
    const wrap = textElement('div', 'cal-edit-row', ''), top = textElement('div', 'cal-edit-row-top', ''), actions = textElement('div', 'cal-row-actions', ''); top.append(textElement('strong', '', ''));
    for (const [symbol, label, action] of [['↑', 'Đưa tiết lên', () => { if (wrap.previousElementSibling) wrap.previousElementSibling.before(wrap); }], ['↓', 'Đưa tiết xuống', () => { if (wrap.nextElementSibling) wrap.nextElementSibling.after(wrap); }], ['×', 'Bỏ tiết này', () => wrap.remove()]]) actions.append(calButton(symbol, label, () => { if (!calSaving) { action(); calRenumber(); } })); top.append(actions); wrap.append(top);
    const type = document.createElement('select'); type.className = 'cal-type-input'; CAL_TYPES.forEach(t => type.append(new Option(t, t))); type.value = lesson.type;
    const content = document.createElement('textarea'); content.className = 'cal-content-input'; content.maxLength = 2000; content.value = lesson.content; content.placeholder = 'Tên bài học hoặc hoạt động…';
    const teacher = document.createElement('input'); teacher.className = 'cal-teacher-input'; teacher.maxLength = 180; teacher.setAttribute('list', 'cal-staff-options'); teacher.value = lesson.teacher; teacher.placeholder = 'Chọn hoặc nhập người phụ trách';
    for (const [label, input] of [['Tiết học', type], ['Nội dung', content], ['Người phụ trách', teacher]]) { const l = document.createElement('label'); l.append(document.createTextNode(label), input); wrap.append(l); } calEl('cal-edit-rows').append(wrap); calRenumber(); return content;
}
async function openCalendar(date, key) {
    if (state.user?.role !== 'admin') return;
    const row = calRows.find(r => r.lesson_date === date && r.class_key === key); calEditing = { lesson_date: date, class_key: key, revision: row?.revision || 0 }; calSaving = false; const epoch = ++calEditEpoch;
    calEl('cal-edit-title').textContent = 'SỬA LỊCH HỌC'; calEl('cal-edit-date').textContent = calDateLabel(date) + ' · ' + CAL_CLASSES.find(c => c[0] === key)[1]; calEl('cal-error').textContent = ''; calEl('cal-staff-error').textContent = ''; calEl('cal-edit-rows').replaceChildren(); (row ? row.lessons : [{ type: 'Giáo lý', content: '', teacher: '' }]).forEach(calLessonRow); calSetBusy(false); calEl('cal-dialog').showModal();
    const options = calEl('cal-staff-options'); options.replaceChildren();
    try { let offset = 0; while (true) { const people = await calCall('giaoly_staff?select=saint_name,full_name,id&order=full_name.asc,id.asc&limit=500&offset=' + offset, undefined, 'GET'); if (epoch !== calEditEpoch) return; for (const person of people) { const name = [person.saint_name, person.full_name].filter(Boolean).join(' '); options.append(new Option(name, name)); } if (people.length < 500) break; offset += 500; } }
    catch (err) { if (epoch === calEditEpoch) calEl('cal-staff-error').textContent = 'Chưa tải được danh sách người phụ trách. Có thể nhập tên trực tiếp.'; }
}
function calSetBusy(busy) { calSaving = busy; calEl('cal-form').querySelectorAll('input,select,textarea,button:not([data-close-dialog])').forEach(n => n.disabled = busy); }
calEl('cal-form').addEventListener('submit', async e => {
    e.preventDefault(); if (state.user?.role !== 'admin' || !calEditing || calSaving) return;
    const lessons = [...calEl('cal-edit-rows').children].map(r => ({ type: r.querySelector('.cal-type-input').value, content: r.querySelector('.cal-content-input').value.trim(), teacher: r.querySelector('.cal-teacher-input').value.trim() }));
    if (lessons.length > 20) { calEl('cal-error').textContent = 'Mỗi ngày tối đa 20 tiết cho một lớp.'; return; }
    const epoch = calEpoch, editEpoch = calEditEpoch, editing = { ...calEditing }; calSetBusy(true); calEl('cal-error').textContent = '';
    try { await calCall('rpc/giaoly_schedule_save', { p_class: editing.class_key, p_date: editing.lesson_date, p_revision: editing.revision, p_lessons: lessons }); if (epoch !== calEpoch || editEpoch !== calEditEpoch) return; calEl('cal-dialog').close(); await renderCalendar(); notify('Đã lưu lịch học.'); }
    catch (err) { if (editEpoch === calEditEpoch) calEl('cal-error').textContent = err.message; }
    finally { if (editEpoch === calEditEpoch) calSetBusy(false); }
});
calEl('cal-dialog').addEventListener('close', () => { calEditEpoch++; calEditing = null; calSaving = false; });
calEl('cal-add-row').addEventListener('click', () => { if (state.user?.role === 'admin' && !calSaving) { if (calEl('cal-edit-rows').children.length >= 20) { calEl('cal-error').textContent = 'Mỗi ngày tối đa 20 tiết.'; return; } calLessonRow().focus(); } });
const calToday = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit' }).formatToParts(new Date());
const calNowYear = Number(calToday.find(x => x.type === 'year').value), calNowMonth = Number(calToday.find(x => x.type === 'month').value);
for (let y = 2020; y <= calNowYear + 10; y++)calEl('cal-year').append(new Option(y + '–' + (y + 1), String(y)));
calEl('cal-year').value = String(calNowYear - (calNowMonth < 9 ? 1 : 0));
for (const id of ['cal-year', 'cal-class']) calEl(id).addEventListener('change', () => { clearCalendar(); renderCalendar(); });
calEl('cal-filters').addEventListener('submit', e => e.preventDefault()); calEl('cal-reload').addEventListener('click', () => { clearCalendar(); renderCalendar(); });
// Entry cards are installed once after the static HTML is loaded.
for (const [parent, id, choice] of [['page-lop-giao-ly', 'all-calendar-entry', 'all'], ['page-class', 'class-calendar-entry', 'all']]) {
    const a = textElement('a', 'staff-entry-card cal-entry', ''); a.id = id; a.href = '#lich-hoc'; a.dataset.calendarMember = ''; a.dataset.class = choice; a.hidden = true; a.append(textElement('h2', '', 'LỊCH HỌC'), textElement('span', '', '→')); a.addEventListener('click', () => { calEl('cal-class').value = a.dataset.class; calEl('cal-back').href = a.dataset.class === 'all' ? '#lop-giao-ly' : '#' + a.dataset.class; });
    const page = calEl(parent), anchor = page.querySelector('.registration-card'); if (anchor) anchor.before(a); else page.append(a);
}
