"use strict";
let eventYear = 'all', eventListOpen = false, selectedEvent = null;
const eventDetails = e => e.details || {};
const eventAdmin = () => state.user?.role === 'admin';
const evNode = (tag, text = '', cls = '') => textElement(tag, cls, text);
function evButton(label, action) { const b = evNode('button', label); b.type = 'button'; b.onclick = action; return b; }
function evTime(value) {
  if (!value) return NaN;
  return Date.parse(/[zZ]|[+-]\d\d:\d\d$/.test(value) ? value : value + '+09:00');
}
function evDate(value) {
  const time = evTime(value);

  return Number.isFinite(time)
    ? new Intl.DateTimeFormat("vi-VN", {
      timeZone: "Asia/Tokyo",
      day: "2-digit",
      month: "2-digit",
      year: "numeric"
    }).format(time)
    : "Đang cập nhật";
}
function evLocal(value) { const t = evTime(value); if (!Number.isFinite(t)) return ''; return new Date(t + 9 * 3600000).toISOString().slice(0, 16); }
function evYear(e) { return String(eventDetails(e).year || evLocal(e.event_date).slice(0, 4)); }
function evStatus(e) {
  const d = eventDetails(e); if (d.status === 'cancelled') return 'Đã hủy'; if (d.status === 'postponed') return 'Hoãn'; if (d.unknown_date) return 'Dự kiến';
  const now = Date.now(), start = evTime(e.event_date), end = d.end ? evTime(d.end) : evTime(evLocal(e.event_date).slice(0, 10) + 'T23:59');
  return now < start ? 'Sắp diễn ra' : now <= end ? 'Đang diễn ra' : 'Đã diễn ra';
}
function evLink(label, url) { if (!url || !/^https:\/\//i.test(url)) return null; const a = evNode('a', label, 'ev-link'); a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; return a; }
function renderEvents() {
  $('#add-event').hidden = !eventAdmin() || !!selectedEvent; const root = $('#events-list'); root.replaceChildren();
  if (selectedEvent) { const e = state.events.find(e => String(e.id) === String(selectedEvent)); if (e) { renderEventDetail(e, root); return; } selectedEvent = null; $('#add-event').hidden = !eventAdmin(); }
  const all = state.events.filter(e => eventDetails(e).visibility !== 'trash');
  {
    const upcoming = all.filter(e => ['Sắp diễn ra', 'Đang diễn ra', 'Dự kiến'].includes(evStatus(e)) && (eventDetails(e).visibility || 'published') === 'published').sort((a, b) => evTime(a.event_date) - evTime(b.event_date));
    const box = evNode('section', '', 'ev-section'); box.append(evNode('h2', 'SẮP DIỄN RA')); if (!upcoming.length) box.append(evNode('p', 'Chưa có sự kiện sắp diễn ra.')); upcoming.forEach(e => box.append(eventCard(e))); root.append(box);
  }
  const archive = evNode('section', '', 'ev-archive ev-accordion'); root.append(archive);
  const toggle = evButton('', () => { eventListOpen = !eventListOpen; renderEvents(); }); toggle.className = 'ev-accordion-toggle';
  toggle.append(evNode('span', 'DANH SÁCH SỰ KIỆN'), evNode('span', eventListOpen ? '⌃' : '⌄', 'ev-chevron'));
  toggle.setAttribute('aria-expanded', String(eventListOpen)); toggle.setAttribute('aria-controls', 'event-archive-body'); archive.append(toggle);
  const body = evNode('div', '', 'ev-accordion-body'); body.id = 'event-archive-body'; body.hidden = !eventListOpen; archive.append(body);
  const toolbar = evNode('div', '', 'ev-actions');
  const years = [...new Set(all.map(evYear))].sort().reverse(); if (eventYear !== 'all' && !years.includes(eventYear)) eventYear = 'all';
  const label = evNode('label', 'Lọc theo năm '); const select = evNode('select'); select.setAttribute('aria-label', 'Lọc sự kiện theo năm');
  for (const y of ['all', ...years]) { const o = evNode('option', y === 'all' ? 'Tất cả' : y); o.value = y; select.append(o); }
  select.value = eventYear; select.onchange = () => { eventYear = select.value; renderEvents(); }; label.append(select); toolbar.append(label); archive.insertBefore(toolbar, body);
  if (!eventListOpen) return;
  const rows = all.filter(e => eventYear === 'all' || evYear(e) === eventYear).sort((a, b) => evTime(b.event_date) - evTime(a.event_date)); if (!rows.length) body.append(evNode('p', 'Chưa có sự kiện.')); rows.forEach(e => body.append(eventCard(e)));
}
function eventCard(e) {
  const card = evNode('article', '', 'ev-card ev-click-card'); const info = evNode('div');
  const open = () => { selectedEvent = e.id; renderEvents(); $('#page-su-kien').scrollIntoView(); };
  const heading = evNode('h3'); const title = evButton(e.title, open); title.className = 'ev-card-title'; title.setAttribute('aria-label', 'Xem sự kiện ' + e.title); heading.append(title);
  info.append(heading, evNode('p', (eventDetails(e).unknown_date ? 'Chưa chốt ngày' : evDate(e.event_date)) + ' · ' + (e.location || 'Địa điểm đang cập nhật')), evNode('p', e.description || '')); card.append(info);
  card.onclick = ev => { if (!ev.target.closest('button,a,input,select,textarea')) open(); };
  if (eventAdmin()) { const actions = evNode('div', '', 'ev-actions'); addEventActions(e, actions); card.append(actions); } return card;
}

function evIcon(label, path, action) {
  const button = evButton('', action); button.title = label; button.setAttribute('aria-label', label); button.className = 'ev-icon';
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true');
  const line = document.createElementNS(svg.namespaceURI, 'path'); line.setAttribute('d', path); svg.append(line); button.append(svg); return button;
}
function addEventActions(e, box) {
  const v = eventDetails(e).visibility || 'published';
  box.append(evIcon('Sửa sự kiện', 'M16 3l5 5-12 12H4v-5L16 3z M14 5l5 5', () => openEvent(e)),
    evIcon('Xóa sự kiện', 'M3 6h18 M9 6V3h6v3 M5 6l1 15h12l1-15 M10 10v7 M14 10v7', () => deleteEvent(e)));
}