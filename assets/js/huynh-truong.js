"use strict";
const STAFF_CLASSES = ['Chiên Con', 'Ấu Nhi', 'Thiếu Nhi', 'Trưởng ban'];
const STAFF_CLASS_LABELS = {
    'Chiên Con': 'Lớp Chiên Con (Khai Tâm)',
    'Ấu Nhi': 'Lớp Ấu Nhi (XTRL)',
    'Thiếu Nhi': 'Lớp Thiếu Nhi (Thêm Sức)',
    'Trưởng ban': 'Trưởng ban'
};
function staffClassLabel(value) { return STAFF_CLASS_LABELS[value] || value; }
function staffClassValue(label) { return STAFF_CLASSES.find(value => staffClassLabel(value) === label) || label; }

let staffBirthdayEpoch = 0;
let staffMoving = false, staffIdentityEpoch = 0;
let staffEpoch = 0, staffRows = [], staffImport = [], staffEditing = null;
function clearStaff() {
    staffBirthdayEpoch++; $('#birthday-staff-body').replaceChildren(); $('#birthday-staff-count').textContent = '';
    staffIdentityEpoch++; $('#staff-search').value = '';
    for (const id of ['staff-add', 'staff-import-open', 'staff-reload']) { const b = document.getElementById(id); if (b) b.disabled = false; }
    staffEpoch++; staffRows = []; staffImport = []; staffEditing = null;
    document.querySelector('#staff-body')?.replaceChildren();
    document.querySelector('#staff-preview')?.replaceChildren();
    document.querySelectorAll('.staff-dialog').forEach(d => { if (d.open) d.close(); });
    document.querySelector('#staff-form')?.reset();
    const f = document.querySelector('#staff-file'); if (f) f.value = '';
}
function staffButton(label, action, cls = 'secondary-button') {
    const b = textElement('button', cls, label); b.type = 'button'; b.addEventListener('click', action); return b;
}
function staffBirthday(d, m) {
    if (d === null && m === null) return true;
    return Number.isInteger(d) && Number.isInteger(m) && m >= 1 && m <= 12 && d >= 1 && d <= [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
}
async function staffCall(path, body, method = 'POST') {
    const token = await cloudToken(); if (!token) throw Error('Vui lòng đăng nhập lại.');
    return cloudFetch('/rest/v1/' + path, body, token, method);
}
function staffDraw(target = '#staff-body', rows = staffRows, editable = true) {
    const body = typeof target === 'string' ? $(target) : target; body.replaceChildren();
    if (target === '#staff-body') { const total = rows.length; rows = rows.filter(r => rosterMatch(r, $('#staff-search').value)); $('#staff-count').textContent = $('#staff-search').value.trim() ? rows.length + ' / ' + total + ' thành viên' : total + ' thành viên'; }
    if (!rows.length) { body.append(textElement('p', '', $('#staff-search').value.trim() ? 'Không tìm thấy tên phù hợp.' : 'Chưa có Huynh trưởng – Giáo lý viên.')); return; }
    const admin = editable && state.user?.role === 'admin';
    const wrap = textElement('div', 'staff-table-wrap', ''), table = document.createElement('table');
    const headers = ['STT', 'Tên Thánh', 'Họ tên', 'Phụ trách', 'Sinh nhật', ...(admin ? ['Thao tác'] : [])];
    const head = table.createTHead().insertRow();
    headers.forEach(t => { const th = textElement('th', '', t); th.scope = 'col'; head.append(th); });
    const tb = table.createTBody();
    rows.forEach((r, index) => {
        const tr = tb.insertRow();
        const values = [String(index + 1), r.saint_name || '—', r.full_name, '', r.birth_day ? String(r.birth_day).padStart(2, '0') + '/' + String(r.birth_month).padStart(2, '0') : '—'];
        values.forEach((value, i) => {
            const td = textElement('td', 'staff-col-' + i, value); td.dataset.label = headers[i]; tr.append(td);
            if (i === 3) { const tags = textElement('div', 'staff-tags', ''); r.assignments.forEach(v => { const tag = textElement('span', 'staff-class-tag', staffClassLabel(v)); tag.dataset.group = String(STAFF_CLASSES.indexOf(v)); tags.append(tag); }); if (!r.assignments.length) tags.textContent = '—'; td.append(tags); }
        });
        if (admin) {
            const td = tr.insertCell(); td.dataset.label = 'Thao tác'; td.className = 'staff-actions-cell'; const actions = textElement('div', 'staff-row-actions', '');
            const edit = staffButton('✎', () => staffOpen(r), 'staff-icon'); edit.title = 'Sửa thông tin'; edit.setAttribute('aria-label', 'Sửa ' + r.full_name); edit.disabled = staffMoving; actions.append(edit);
            for (const direction of [-1, 1]) { const label = direction < 0 ? 'Đưa lên' : 'Đưa xuống'; const b = staffButton(direction < 0 ? '↑' : '↓', () => staffMove(r.id, direction), 'staff-icon'); b.title = label; b.setAttribute('aria-label', label + ' ' + r.full_name); b.dataset.member = r.id; b.dataset.direction = String(direction); b.disabled = staffMoving || !!$('#staff-search').value.trim() || (direction < 0 ? index === 0 : index === rows.length - 1); actions.append(b); }
            td.append(actions);
        }
    });
    wrap.append(table); body.append(wrap);
}
async function staffMove(id, direction) {
    if (staffMoving || state.user?.role !== 'admin') return;
    const index = staffRows.findIndex(r => r.id === id), neighbor = staffRows[index + direction]; if (index < 0 || !neighbor) return;
    const epoch = staffEpoch, identity = staffIdentityEpoch; staffMoving = true; staffDraw();
    for (const id of ['staff-add', 'staff-import-open', 'staff-reload']) $('#' + id).disabled = true;
    try {
        await staffCall('rpc/giaoly_staff_move', { p_id: id, p_neighbor: neighbor.id, p_direction: direction });
        if (epoch !== staffEpoch) return;
        await renderStaff(); notify('Đã lưu thứ tự danh sách.');
    } catch (e) { if (epoch === staffEpoch) { notify(e.message); await renderStaff(); } }
    finally { staffMoving = false; if (identity === staffIdentityEpoch) { for (const id of ['staff-add', 'staff-import-open', 'staff-reload']) $('#' + id).disabled = false; } if (identity === staffIdentityEpoch && state.user && $('#staff-body table')) { staffDraw(); const button = [...document.querySelectorAll('[data-member]')].find(b => b.dataset.member === id && b.dataset.direction === String(direction)); if (button && !button.disabled) button.focus({ preventScroll: true }); } }
}
async function renderStaff() {
    const epoch = ++staffEpoch, allowed = !!state.user, admin = state.user?.role === 'admin';
    $('#staff-admin').hidden = !admin; $('#staff-count').textContent = ''; $('#staff-body').replaceChildren();
    if (!allowed) { $('#staff-body').append(textElement('p', '', 'Đăng nhập để xem danh sách Huynh trưởng – Giáo lý viên.'), staffButton('Đăng nhập', openAuth)); return; }
    $('#staff-body').textContent = 'Đang tải danh sách…';
    try {
        let rows = [], offset = 0;
        while (true) { const page = await staffCall('giaoly_staff?select=id,saint_name,full_name,assignments,birth_day,birth_month,updated_at,sort_order&order=sort_order.asc,id.asc&limit=500&offset=' + offset, undefined, 'GET'); if (epoch !== staffEpoch) return; rows.push(...page); if (page.length < 500) break; offset += 500; }
        staffRows = rows; staffDraw();
    } catch (e) { if (epoch === staffEpoch) { $('#staff-body').textContent = e.message; $('#staff-body').append(staffButton('Thử lại', renderStaff)); } }
}
function staffOpen(r = null) {
    if (state.user?.role !== 'admin') return;
    staffEditing = r; $('#staff-form').reset(); $('#staff-error').textContent = '';
    $('#staff-edit-title').textContent = r ? 'SỬA THÔNG TIN' : 'THÊM HUYNH TRƯỞNG – GIÁO LÝ VIÊN';
    $('#staff-saint').value = r?.saint_name || ''; $('#staff-name').value = r?.full_name || '';
    $('#staff-day').value = r?.birth_day || ''; $('#staff-month').value = r?.birth_month || '';
    document.querySelectorAll('[name="staff-class"]').forEach(c => c.checked = !!r?.assignments.includes(c.value));
    $('#staff-save').disabled = false; $('#staff-edit-dialog').showModal();
}
$('#staff-form').addEventListener('submit', async e => {
    e.preventDefault(); if (state.user?.role !== 'admin') return;
    const row = { saint_name: $('#staff-saint').value.trim(), full_name: $('#staff-name').value.trim(), assignments: [...document.querySelectorAll('[name="staff-class"]:checked')].map(c => c.value), birth_day: Number($('#staff-day').value) || null, birth_month: Number($('#staff-month').value) || null };
    if (!row.full_name || !staffBirthday(row.birth_day, row.birth_month)) { $('#staff-error').textContent = 'Nhập họ tên và chọn sinh nhật hợp lệ (hoặc để trống cả ngày, tháng).'; return; }
    const epoch = staffEpoch; $('#staff-save').disabled = true; $('#staff-error').textContent = '';
    try { await staffCall('rpc/giaoly_staff_save', { p_id: staffEditing?.id || null, p_version: staffEditing?.updated_at || null, p_row: row }); if (epoch !== staffEpoch) return; $('#staff-edit-dialog').close(); notify('Đã lưu thông tin.'); await renderStaff(); }
    catch (err) { if (epoch === staffEpoch) $('#staff-error').textContent = err.message; }
    finally { $('#staff-save').disabled = false; }
});
// CSV: quoted delimiters/newlines, UTF-8 BOM, comma or semicolon.
function staffParseCSV(text) {
    text = text.replace(/^\uFEFF/, ''); let first = '', quoted = false;
    for (let i = 0; i < text.length; i++) { const c = text[i]; if (c === '"') quoted = !quoted; if ((c === '\n' || c === '\r') && !quoted) break; first += c; }
    const delimiter = (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ';' : ',';
    let rows = [], row = [], cell = '', mode = 0;
    for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (mode === 1) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else mode = 2; } else cell += c; continue; }
        if (c === delimiter || c === '\n' || c === '\r') { row.push(cell); cell = ''; mode = 0; if (c !== delimiter) { if (c === '\r' && text[i + 1] === '\n') i++; if (row.some(v => v.trim())) rows.push(row); row = []; } continue; }
        if (c === '"' && mode === 0 && cell === '') { mode = 1; continue; }
        if (c === '"' || mode === 2) throw Error('CSV có dấu ngoặc kép không hợp lệ. Xuất lại dạng CSV UTF-8.');
        cell += c;
    }
    if (mode === 1) throw Error('CSV thiếu dấu ngoặc kép đóng.');
    row.push(cell); if (row.some(v => v.trim())) rows.push(row);
    const normalize = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').toLowerCase().trim().replace(/\s+/g, ' ');
    const expected = ['ten thanh', 'ho ten', 'lop giao ly phu trach', 'ngay sinh nhat'];
    if (!rows.length || rows[0].length !== 4 || rows[0].some((v, i) => normalize(v) !== expected[i])) throw Error('Tiêu đề CSV chưa đúng. Hãy dùng file mẫu.');
    rows.shift(); if (!rows.length || rows.length > 500) throw Error('Mỗi lần nhập từ 1 đến 500 người.');
    return rows.map((r, i) => {
        let errors = []; if (r.length !== 4) errors.push('Cần đúng 4 cột');
        const [saint = '', name = '', classes = '', birthday = ''] = r.map(v => v.trim());
        const assignments = classes ? classes.split('|').map(v => staffClassValue(v.trim())) : [];
        let day = null, month = null;
        if (birthday) { const match = /^(\d{1,2})\/(\d{1,2})$/.exec(birthday); if (match) { day = Number(match[1]); month = Number(match[2]); } else errors.push('Sinh nhật phải là ngày/tháng'); }
        if (!staffBirthday(day, month)) errors.push('Ngày sinh nhật không hợp lệ');
        if (!name || name.length > 120) errors.push('Họ tên cần từ 1 đến 120 ký tự');
        if (saint.length > 80) errors.push('Tên Thánh tối đa 80 ký tự');
        if (assignments.some(v => !STAFF_CLASSES.includes(v)) || new Set(assignments).size !== assignments.length) errors.push('Lớp phụ trách không hợp lệ hoặc trùng');
        return { line: i + 2, row: { saint_name: saint, full_name: name, assignments, birth_day: day, birth_month: month }, errors };
    });
}
$('#staff-file').addEventListener('change', async e => {
    staffImport = []; $('#staff-import-save').disabled = true; $('#staff-preview').replaceChildren();
    const file = e.target.files[0], epoch = staffEpoch; if (!file) return;
    try {
        if (file.size > 1048576) throw Error('File tối đa 1 MB.');
        const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()); if (epoch !== staffEpoch) return;
        const entries = staffParseCSV(text), bad = entries.filter(r => r.errors.length);
        $('#staff-preview').append(textElement('p', '', `${entries.length} dòng · ${bad.length} dòng cần sửa. Dòng trùng dữ liệu đã có sẽ được bỏ qua.`));
        entries.forEach(v => $('#staff-preview').append(textElement('p', v.errors.length ? 'staff-error' : '', `Dòng ${v.line}: ${v.row.saint_name} ${v.row.full_name} · ${v.row.assignments.map(staffClassLabel).join(', ')} · ${v.row.birth_day ? v.row.birth_day + '/' + v.row.birth_month : '—'}${v.errors.length ? ' — ' + v.errors.join('; ') : ''}`)));
        if (!bad.length) { staffImport = entries.map(v => v.row); $('#staff-import-save').disabled = false; }
    } catch (err) { if (epoch === staffEpoch) $('#staff-preview').textContent = err.message; }
});
$('#staff-import-save').addEventListener('click', async () => {
    if (state.user?.role !== 'admin' || !staffImport.length) return;
    const epoch = staffEpoch; $('#staff-import-save').disabled = true;
    try { const r = await staffCall('rpc/giaoly_staff_import', { p_rows: staffImport }); if (epoch !== staffEpoch) return; $('#staff-import-dialog').close(); staffImport = []; notify(`Đã thêm ${r.inserted} người; bỏ qua ${r.skipped} dòng trùng.`); await renderStaff(); }
    catch (err) { if (epoch === staffEpoch) { $('#staff-preview').prepend(textElement('p', 'staff-error', err.message)); $('#staff-import-save').disabled = false; } }
});
$('#staff-add').addEventListener('click', () => staffOpen());
$('#staff-import-open').addEventListener('click', () => { if (state.user?.role !== 'admin') return; staffImport = []; $('#staff-file').value = ''; $('#staff-preview').replaceChildren(); $('#staff-import-save').disabled = true; $('#staff-import-dialog').showModal(); });
$('#staff-reload').addEventListener('click', renderStaff);
for (const [id, max] of [['staff-day', 31], ['staff-month', 12]]) for (let i = 1; i <= max; i++) { const o = textElement('option', '', String(i)); o.value = String(i); $('#' + id).append(o); }
STAFF_CLASSES.forEach(value => { const label = document.createElement('label'), input = document.createElement('input'); input.type = 'checkbox'; input.name = 'staff-class'; input.value = value; label.append(input, document.createTextNode(' ' + staffClassLabel(value))); $('#staff-classes').append(label); });

async function findStaffBirthdays() {
    if (!state.user) return;
    const epoch = ++staffBirthdayEpoch, month = Number($('#staff-birthday-month').value), body = $('#birthday-staff-body'); body.textContent = 'Đang tìm sinh nhật…'; $('#birthday-staff-count').textContent = '';
    try {
        let rows = [], offset = 0;
        while (true) { const page = await staffCall('giaoly_staff?select=id,saint_name,full_name,assignments,birth_day,birth_month&birth_month=eq.' + month + '&order=birth_day.asc,full_name.asc,id.asc&limit=500&offset=' + offset, undefined, 'GET'); if (epoch !== staffBirthdayEpoch) return; rows.push(...page); if (page.length < 500) break; offset += 500; }
        body.replaceChildren(); $('#birthday-staff-count').textContent = rows.length + ' thành viên';
        if (!rows.length) { body.textContent = 'Không có Huynh trưởng – Giáo lý viên sinh nhật trong tháng này.'; return; }
        const classOrder = ['Chiên Con', 'Ấu Nhi', 'Thiếu Nhi', 'Trưởng ban'];

        function classRank(person) {
            const index = classOrder.findIndex(
                name => person.assignments.includes(name)
            );
            return index === -1 ? classOrder.length : index;
        }

        const sortedRows = [...rows].sort((a, b) =>
            classRank(a) - classRank(b) ||
            a.birth_day - b.birth_day ||
            a.full_name.localeCompare(b.full_name, 'vi')
        );

        staffDraw('#birthday-staff-body', sortedRows, false);
    } catch (err) { if (epoch === staffBirthdayEpoch) { body.textContent = err.message; body.append(staffButton('Thử lại', findStaffBirthdays)); } }
}
for (let i = 1; i <= 12; i++) { const o = textElement('option', '', 'Tháng ' + i); o.value = String(i); $('#staff-birthday-month').append(o); }
$('#staff-birthday-month').value = String(new Date().getMonth() + 1);
$('#staff-birthday-form').addEventListener('submit', e => { e.preventDefault(); findStaffBirthdays(); });

$('#staff-search').addEventListener('input', () => staffDraw());
