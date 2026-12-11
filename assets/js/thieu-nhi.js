"use strict";
const CHILD_CLASSES = ['Chiên Con', 'Ấu Nhi', 'Thiếu Nhi'];
const CHILD_CLASS_LABELS = {
    'Chiên Con': 'Lớp Chiên Con (Khai Tâm)',
    'Ấu Nhi': 'Lớp Ấu Nhi (XTRL)',
    'Thiếu Nhi': 'Lớp Thiếu Nhi (Thêm Sức)',

};
function childClassLabel(value) { return CHILD_CLASS_LABELS[value] || value; }
function childClassValue(label) { return CHILD_CLASSES.find(value => childClassLabel(value) === label) || label; }

let childMoving = false, childIdentityEpoch = 0;
let childEpoch = 0, childRows = [], childImport = [], childEditing = null;
function clearChildren() {
    childIdentityEpoch++; classChildRows = []; $('#child-search').value = ''; $('#class-child-search').value = '';
    for (const id of ['child-add', 'child-import-open', 'child-reload']) { const b = document.getElementById(id); if (b) b.disabled = false; }
    childEpoch++; document.querySelectorAll('#class-child-body,#birthday-child-body').forEach(n => n.replaceChildren()); $('#class-child-count').textContent = ''; $('#birthday-child-count').textContent = ''; childRows = []; childImport = []; childEditing = null;
    document.querySelector('#child-body')?.replaceChildren();
    document.querySelector('#child-preview')?.replaceChildren();
    document.querySelectorAll('.child-dialog').forEach(d => { if (d.open) d.close(); });
    document.querySelector('#child-form')?.reset();
    const f = document.querySelector('#child-file'); if (f) f.value = '';
}
function childButton(label, action, cls = 'secondary-button') {
    const b = textElement('button', cls, label); b.type = 'button'; b.addEventListener('click', action); return b;
}
function childBirthday(d, m, y) {
    if (d === null && m === null && y === null) return true;
    if (!Number.isInteger(y) || y < 1900 || y > 2100 || !Number.isInteger(d) || !Number.isInteger(m) || m < 1 || m > 12) return false;
    const leap = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
    return d >= 1 && d <= [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
}
function childBirthText(r) {
    if (!r.birth_day) return '—';
    const day = String(r.birth_day).padStart(2, '0') + '/' + String(r.birth_month).padStart(2, '0');
    return day + (r.birth_year ? '/' + r.birth_year : ' (chưa có năm)');
}
async function childCall(path, body, method = 'POST') {
    const token = await cloudToken(); if (!token) throw Error('Vui lòng đăng nhập lại.');
    return cloudFetch('/rest/v1/' + path, body, token, method);
}
function childDraw(target = '#child-body', rows = null, editable = true) {
    const body = typeof target === 'string' ? $(target) : target; body.replaceChildren();
    if (!rows) rows = childRows;
    if (target === '#child-body') { const total = rows.length; rows = rows.filter(r => rosterMatch(r, $('#child-search').value)); $('#child-count').textContent = $('#child-search').value.trim() ? rows.length + ' / ' + total + ' thiếu nhi' : total + ' thiếu nhi'; }
    if (!rows.length) { body.append(textElement('p', '', 'Không có thiếu nhi phù hợp.')); return; }
    const admin = editable && state.user?.role === 'admin';
    const wrap = textElement('div', 'staff-table-wrap', ''), table = document.createElement('table');
    const headers = ['STT', 'Tên Thánh', 'Họ tên', 'Lớp', 'Ngày sinh', ...(admin ? ['Thao tác'] : [])];
    const head = table.createTHead().insertRow();
    headers.forEach(t => { const th = textElement('th', '', t); th.scope = 'col'; head.append(th); });
    const tb = table.createTBody();
    rows.forEach((r, index) => {
        const tr = tb.insertRow();
        const values = [String(index + 1), r.saint_name || '—', r.full_name, '', childBirthText(r)];
        values.forEach((value, i) => {
            const td = textElement('td', 'staff-col-' + i, value); td.dataset.label = headers[i]; tr.append(td);
            if (i === 3) { const tags = textElement('div', 'staff-tags', ''); r.assignments.forEach(v => { const tag = textElement('span', 'staff-class-tag', childClassLabel(v)); tag.dataset.group = String(CHILD_CLASSES.indexOf(v)); tags.append(tag); }); if (!r.assignments.length) tags.textContent = '—'; td.append(tags); }
        });
        if (admin) {
            const td = tr.insertCell(); td.dataset.label = 'Thao tác'; td.className = 'staff-actions-cell'; const actions = textElement('div', 'staff-row-actions', '');
            const edit = childButton('✎', () => childOpen(r), 'staff-icon'); edit.title = 'Sửa thông tin'; edit.setAttribute('aria-label', 'Sửa ' + r.full_name); edit.disabled = childMoving; actions.append(edit);
            for (const direction of [-1, 1]) { const label = direction < 0 ? 'Đưa lên' : 'Đưa xuống'; const b = childButton(direction < 0 ? '↑' : '↓', () => childMove(r.id, direction), 'staff-icon'); b.title = label; b.setAttribute('aria-label', label + ' ' + r.full_name); b.dataset.member = r.id; b.dataset.direction = String(direction); const neighbor = rows[index + direction]; b.disabled = childMoving || !!$('#child-search').value.trim() || !neighbor || neighbor.assignments[0] !== r.assignments[0]; actions.append(b); }
            td.append(actions);
        }
    });
    wrap.append(table); body.append(wrap);
}
async function childMove(id, direction) {
    if (childMoving || state.user?.role !== 'admin') return;
    const index = childRows.findIndex(r => r.id === id), neighbor = childRows[index + direction]; if (index < 0 || !neighbor || neighbor.assignments[0] !== childRows[index].assignments[0]) return;
    const epoch = childEpoch, identity = childIdentityEpoch; childMoving = true; childDraw();
    for (const id of ['child-add', 'child-import-open', 'child-reload']) $('#' + id).disabled = true;
    try {
        await childCall('rpc/giaoly_children_move', { p_id: id, p_neighbor: neighbor.id, p_direction: direction });
        if (epoch !== childEpoch) return;
        await renderChildren(); notify('Đã lưu thứ tự danh sách.');
    } catch (e) { if (epoch === childEpoch) { notify(e.message); await renderChildren(); } }
    finally { childMoving = false; if (identity === childIdentityEpoch) { for (const id of ['child-add', 'child-import-open', 'child-reload']) $('#' + id).disabled = false; } if (identity === childIdentityEpoch && state.user && $('#child-body table')) { childDraw(); const button = [...document.querySelectorAll('[data-member]')].find(b => b.dataset.member === id && b.dataset.direction === String(direction)); if (button && !button.disabled) button.focus({ preventScroll: true }); } }
}
async function renderChildren(target = '#child-body', className = '', month = null) {
    const epoch = ++childEpoch, allowed = !!state.user, admin = state.user?.role === 'admin';
    if (target === '#class-child-body') { classChildRows = []; $('#class-child-count').textContent = ''; }
    $('#child-admin').hidden = !admin; $('#child-count').textContent = ''; $(target).replaceChildren();
    if (!allowed) { $(target).textContent = 'Đăng nhập để xem danh sách này.'; return; }
    $(target).textContent = 'Đang tải danh sách…';
    try {
        let rows = [], offset = 0;
        while (true) { const page = await childCall('giaoly_children?select=id,saint_name,full_name,assignments,birth_day,birth_month,birth_year,updated_at,sort_order&order=class_rank.asc,sort_order.asc,id.asc&limit=500&offset=' + offset, undefined, 'GET'); if (epoch !== childEpoch) return; rows.push(...page); if (page.length < 500) break; offset += 500; }
        childRows = rows; const visible = rows.filter(r => (!className || r.assignments.includes(className)) && (month === null || r.birth_month === month)); if (month !== null) visible.sort((a, b) => a.birth_day - b.birth_day || a.full_name.localeCompare(b.full_name, 'vi')); if (target === '#birthday-child-body') childBirthdayList(visible); else if (target === '#class-child-body') { classChildRows = visible; drawClassChildren(); } else childDraw(target, target === '#child-body' ? null : visible, target === '#child-body'); if (target === '#birthday-child-body') $('#birthday-child-count').textContent = visible.length + ' thiếu nhi';
    } catch (e) { if (epoch === childEpoch) { $(target).textContent = e.message; $(target).append(childButton('Thử lại', () => renderChildren(target, className, month))); } }
}
function childOpen(r = null) {
    if (state.user?.role !== 'admin') return;
    childEditing = r; $('#child-form').reset(); $('#child-error').textContent = '';
    $('#child-edit-title').textContent = r ? 'SỬA THÔNG TIN' : 'THÊM THIẾU NHI';
    $('#child-saint').value = r?.saint_name || ''; $('#child-name').value = r?.full_name || '';
    $('#child-day').value = r?.birth_day || ''; $('#child-month').value = r?.birth_month || ''; $('#child-year').value = r?.birth_year || '';
    document.querySelectorAll('[name="child-class"]').forEach(c => c.checked = !!r?.assignments.includes(c.value));
    $('#child-save').disabled = false; $('#child-edit-dialog').showModal();
}
$('#child-form').addEventListener('submit', async e => {
    e.preventDefault(); if (state.user?.role !== 'admin') return;
    const row = { saint_name: $('#child-saint').value.trim(), full_name: $('#child-name').value.trim(), assignments: [...document.querySelectorAll('[name="child-class"]:checked')].map(c => c.value), birth_day: Number($('#child-day').value) || null, birth_month: Number($('#child-month').value) || null, birth_year: Number($('#child-year').value) || null };
    if (row.assignments.length !== 1 || !row.full_name || !childBirthday(row.birth_day, row.birth_month, row.birth_year)) { $('#child-error').textContent = 'Chọn một lớp, nhập họ tên và chọn đủ ngày/tháng/năm sinh hợp lệ (hoặc để trống cả ba).'; return; }
    const epoch = childEpoch; $('#child-save').disabled = true; $('#child-error').textContent = '';
    try { await childCall('rpc/giaoly_children_save', { p_id: childEditing?.id || null, p_version: childEditing?.updated_at || null, p_row: row }); if (epoch !== childEpoch) return; $('#child-edit-dialog').close(); notify('Đã lưu thông tin.'); await renderChildren(); }
    catch (err) { if (epoch === childEpoch) $('#child-error').textContent = err.message; }
    finally { $('#child-save').disabled = false; }
});
// CSV: quoted delimiters/newlines, UTF-8 BOM, comma or semicolon.
function childParseCSV(text) {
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
    const expected = ['ten thanh', 'ho ten', 'lop giao ly phu trach', 'ngay thang nam sinh'];
    if (!rows.length || rows[0].length !== 4 || rows[0].some((v, i) => i === 2 ? !['lop giao ly', 'lop giao ly phu trach'].includes(normalize(v)) : i === 3 ? !['ngay thang nam sinh', 'ngay sinh', 'ngay sinh nhat'].includes(normalize(v)) : normalize(v) !== expected[i])) throw Error('Tiêu đề CSV chưa đúng. Hãy dùng file mẫu.');
    rows.shift(); if (!rows.length || rows.length > 500) throw Error('Mỗi lần nhập từ 1 đến 500 người.');
    return rows.map((r, i) => {
        let errors = []; if (r.length !== 4) errors.push('Cần đúng 4 cột');
        const [saint = '', name = '', classes = '', birthday = ''] = r.map(v => v.trim());
        const assignments = classes ? classes.split('|').map(v => childClassValue(v.trim())) : [];
        let day = null, month = null, year = null;
        if (birthday) { const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(birthday); if (match) { day = Number(match[1]); month = Number(match[2]); year = Number(match[3]); } else errors.push('Ngày sinh phải là DD/MM/YYYY, ví dụ 05/11/2020'); }
        if (!childBirthday(day, month, year)) errors.push('Ngày tháng năm sinh không hợp lệ');
        if (!name || name.length > 120) errors.push('Họ tên cần từ 1 đến 120 ký tự');
        if (saint.length > 80) errors.push('Tên Thánh tối đa 80 ký tự');
        if (assignments.length !== 1 || assignments.some(v => !CHILD_CLASSES.includes(v)) || new Set(assignments).size !== assignments.length) errors.push('Lớp phụ trách không hợp lệ hoặc trùng');
        return { line: i + 2, row: { saint_name: saint, full_name: name, assignments, birth_day: day, birth_month: month, birth_year: year }, errors };
    });
}
$('#child-file').addEventListener('change', async e => {
    childImport = []; $('#child-import-save').disabled = true; $('#child-preview').replaceChildren();
    const file = e.target.files[0], epoch = childEpoch; if (!file) return;
    try {
        if (file.size > 1048576) throw Error('File tối đa 1 MB.');
        const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()); if (epoch !== childEpoch) return;
        const entries = childParseCSV(text), bad = entries.filter(r => r.errors.length);
        $('#child-preview').append(textElement('p', '', `${entries.length} dòng · ${bad.length} dòng cần sửa. Dòng trùng dữ liệu đã có sẽ được bỏ qua.`));
        entries.forEach(v => $('#child-preview').append(textElement('p', v.errors.length ? 'staff-error' : '', `Dòng ${v.line}: ${v.row.saint_name} ${v.row.full_name} · ${v.row.assignments.map(childClassLabel).join(', ')} · ${childBirthText(v.row)}${v.errors.length ? ' — ' + v.errors.join('; ') : ''}`)));
        if (!bad.length) { childImport = entries.map(v => v.row); $('#child-import-save').disabled = false; }
    } catch (err) { if (epoch === childEpoch) $('#child-preview').textContent = err.message; }
});
$('#child-import-save').addEventListener('click', async () => {
    if (state.user?.role !== 'admin' || !childImport.length) return;
    const epoch = childEpoch; $('#child-import-save').disabled = true;
    try { const r = await childCall('rpc/giaoly_children_import', { p_rows: childImport }); if (epoch !== childEpoch) return; $('#child-import-dialog').close(); childImport = []; notify(`Đã thêm ${r.inserted} người; bỏ qua ${r.skipped} dòng trùng.`); await renderChildren(); }
    catch (err) { if (epoch === childEpoch) { $('#child-preview').prepend(textElement('p', 'staff-error', err.message)); $('#child-import-save').disabled = false; } }
});
$('#child-add').addEventListener('click', () => childOpen());
$('#child-import-open').addEventListener('click', () => { if (state.user?.role !== 'admin') return; childImport = []; $('#child-file').value = ''; $('#child-preview').replaceChildren(); $('#child-import-save').disabled = true; $('#child-import-dialog').showModal(); });
$('#child-reload').addEventListener('click', () => renderChildren());
for (const [id, max] of [['child-day', 31], ['child-month', 12]]) for (let i = 1; i <= max; i++) { const o = textElement('option', '', String(i)); o.value = String(i); $('#' + id).append(o); }
CHILD_CLASSES.forEach(value => { const label = document.createElement('label'), input = document.createElement('input'); input.type = 'radio'; input.name = 'child-class'; input.value = value; label.append(input, document.createTextNode(' ' + childClassLabel(value))); $('#child-classes').append(label); });

function childrenAccess() { document.querySelectorAll('[data-children-admin]').forEach(n => n.hidden = !state.user); }
function childrenRoute(path) {
    childEpoch++;
    childrenAccess();
    if (!state.user) { clearChildren(); return; }
    if (path === 'danh-sach-thieu-nhi') renderChildren();
    const classes = { 'chien-con': 'Chiên Con', 'au-nhi': 'Ấu Nhi', 'thieu-nhi': 'Thiếu Nhi' };
    if (classes[path]) $('#class-child-entry').href = '#danh-sach-' + path + (path === 'thieu-nhi' ? '-lop' : '');
    const key = path === 'danh-sach-thieu-nhi-lop' ? 'thieu-nhi' : path.replace(/^danh-sach-/, '');
    if (path !== 'danh-sach-thieu-nhi' && path.startsWith('danh-sach-') && classes[key]) { $('#class-child-search').value = ''; $('#class-list-back').href = '#' + key; $('#class-list-label').textContent = childClassLabel(classes[key]); renderChildren('#class-child-body', classes[key]); }
    if (path === 'sinh-nhat-thieu-nhi') { $('#birthday-child-body').textContent = 'Chọn tháng và nhấn Tìm.'; $('#birthday-child-count').textContent = ''; }
}

for (let i = 1; i <= 12; i++) { const o = textElement('option', '', 'Tháng ' + i); o.value = String(i); $('#child-birthday-month').append(o); }
$('#child-birthday-month').value = String(new Date().getMonth() + 1);
$('#child-birthday-form').addEventListener('submit', e => { e.preventDefault(); if (state.user) renderChildren('#birthday-child-body', '', Number($('#child-birthday-month').value)); });

function childBirthdayList(rows) {
    const body = $('#birthday-child-body');
    body.replaceChildren();

    if (!rows.length) {
        body.textContent = 'Không có thiếu nhi có sinh nhật trong tháng này.';
        return;
    }

    const classOrder = ['Chiên Con', 'Ấu Nhi', 'Thiếu Nhi'];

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

    childDraw('#birthday-child-body', sortedRows, false);
}


let classChildRows = [];
function drawClassChildren() { const rows = classChildRows.filter(r => rosterMatch(r, $('#class-child-search').value)); childDraw('#class-child-body', rows, false); $('#class-child-count').textContent = $('#class-child-search').value.trim() ? rows.length + ' / ' + classChildRows.length + ' thiếu nhi' : classChildRows.length + ' thiếu nhi'; }
$('#child-search').addEventListener('input', () => childDraw());
$('#class-child-search').addEventListener('input', drawClassChildren);
