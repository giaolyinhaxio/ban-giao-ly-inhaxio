"use strict";
"use strict";

const $ = (selector) => document.querySelector(selector);
document.querySelectorAll("[data-close-dialog]").forEach((button) => button.addEventListener("click", () => button.closest("dialog").close()));
const state = { initialized: true, user: null, links: {}, events: [] };
const classInfo = {
  "chien-con": { title: "Chiên Con", description: "Những bước đầu tiên làm quen với Chúa và cộng đoàn.", key: "chien_con", materialsUrl: "https://drive.google.com/drive/folders/1mZdYIKdlgh3rO6v77OMRa1jwuwBGa08i?usp=share_link" },
  "au-nhi": { title: "Ấu Nhi", description: "Cùng tìm hiểu, đặt câu hỏi và lớn lên trong đức tin.", key: "au_nhi", materialsUrl: "https://drive.google.com/drive/folders/1br7xLF0zghy7j3fA7uKXOxBe-zczAi4x?usp=share_link" },
  "thieu-nhi": { title: "Thiếu Nhi", description: "Học hỏi và đem điều đã học vào cuộc sống mỗi ngày.", key: "thieu_nhi", materialsUrl: "https://drive.google.com/drive/folders/1ZxfTxryogrUajqP_exw8UraWYUahg_Yx?usp=share_link" }
};
let authMode = "login";
let toastTimer;
let electionData = { election: null, candidates: [] };
let pendingVote = null;
let electionAdminView = "home";
let electionHistoryBack = null;
let electionPoll = null;
let lastRoute = "";
let previousPages = [];
let returningToPage = false;
try { previousPages = JSON.parse(sessionStorage.getItem("inhaxio-previous-pages") || "[]"); } catch { }
if (!Array.isArray(previousPages)) previousPages = [];
function goToPreviousPage() {
  const page = lastRoute || location.hash.slice(1) || 'trang-chu';

  // Chi tiết sự kiện → danh sách sự kiện.
  if (
    page === 'su-kien' &&
    typeof selectedEvent !== 'undefined' &&
    selectedEvent !== null
  ) {
    selectedEvent = null;
    renderEvents();
    window.scrollTo(0,0);
    return;
  }

  const parents = {
    'huynh-truong': 'ban-giao-ly',
    'sinh-nhat-huynh-truong': 'ban-giao-ly',
    'so-do-ban': 'ban-giao-ly',

    'chien-con': 'lop-giao-ly',
    'au-nhi': 'lop-giao-ly',
    'thieu-nhi': 'lop-giao-ly',
    'danh-sach-thieu-nhi': 'lop-giao-ly',
    'sinh-nhat-thieu-nhi': 'lop-giao-ly',
    'lich-hoc': 'lop-giao-ly',

    'danh-sach-chien-con': 'chien-con',
    'danh-sach-au-nhi': 'au-nhi',
    'danh-sach-thieu-nhi-lop': 'thieu-nhi',

    'ban-giao-ly': 'trang-chu',
    'lop-giao-ly': 'trang-chu',
    'su-kien': 'trang-chu',
    'quan-tri': 'trang-chu'
  };

  const target = parents[page] || 'trang-chu';

  if (page === target) return;

  returningToPage = true;
  location.hash = target;
}
document.querySelectorAll(".page-back").forEach(button => button.addEventListener("click", goToPreviousPage));
let memberData = [];


function notify(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 4400);
}

function toggleMenu(open) {
  const drawer = $("#drawer");
  drawer.hidden = !open;
  drawer.inert = !open;
  $("#drawer-backdrop").hidden = !open;
  $("#menu-button").setAttribute("aria-expanded", String(open));

  if (open) $("#close-menu").focus();
  else $("#menu-button").focus();
}

function route() {
  let path = location.hash.slice(1) || "trang-chu";
  const bioKey = GioiThieu.detailKey(path);
  if (bioKey) path = bioKey;
  if (path === 'bau-cu') { const u = window.APP_CONFIG.electionUrl; if (/^https:\/\//.test(u)) { location.replace(u); return; } notify('Chưa cấu hình liên kết app Bầu cử.'); path = 'trang-chu'; }
  const classLists = ['danh-sach-chien-con', 'danh-sach-au-nhi', 'danh-sach-thieu-nhi-lop'];
  // The Thiếu Nhi class uses an explicit suffix to distinguish the all-children list.
  if (!["lich-hoc", "trang-chu", "lop-giao-ly", "ban-giao-ly", "huynh-truong", "danh-sach-thieu-nhi", "sinh-nhat-thieu-nhi", "sinh-nhat-huynh-truong", "so-do-ban", "su-kien", "bau-cu", "quan-tri", ...classLists].includes(path) && !Object.hasOwn(classInfo, path)) path = 'trang-chu';
  if (["lich-hoc", "danh-sach-thieu-nhi", "sinh-nhat-thieu-nhi", ...classLists].includes(path) && !state.user) path = 'lop-giao-ly';
  if (['sinh-nhat-huynh-truong', 'so-do-ban'].includes(path) && !state.user) path = 'ban-giao-ly';
  if (path === 'quan-tri' && state.user?.role !== 'admin') path = 'trang-chu';
  const isClass = Object.hasOwn(classInfo, path), isClassList = classLists.includes(path);
  document.querySelectorAll('[data-staff-member]').forEach(n => n.hidden = !state.user);
  staffBirthdayEpoch++;
  clearOrg();
  if (path === 'sinh-nhat-huynh-truong') { $('#birthday-staff-body').textContent = 'Chọn tháng và nhấn Tìm.'; $('#birthday-staff-count').textContent = ''; }
  if (lastRoute && lastRoute !== path && !returningToPage) {
    previousPages.push(lastRoute);
    previousPages = previousPages.slice(-50);
    try { sessionStorage.setItem("inhaxio-previous-pages", JSON.stringify(previousPages)); } catch { }
  }
  returningToPage = false;
  lastRoute = path;

  document.querySelectorAll(".page").forEach((page) => { page.hidden = true; });
  $(isClass ? "#page-class" : isClassList ? "#page-danh-sach-lop" : `#page-${path}`).hidden = false;
  document.querySelectorAll("[data-nav]").forEach((link) => {
    link.classList.toggle("active", link.dataset.nav === (isClass || isClassList || ["lich-hoc", "danh-sach-thieu-nhi", "sinh-nhat-thieu-nhi"].includes(path) ? "lop-giao-ly" : ["huynh-truong", "sinh-nhat-huynh-truong", "so-do-ban"].includes(path) ? "ban-giao-ly" : path));
  });
  if (isClass) renderClass(path);
  childrenRoute(path);
  calendarRoute(path);
  if (path === 'so-do-ban') renderOrg();
  if (path === "su-kien") renderEvents();
  if (path === "huynh-truong") renderStaff();

  if (path === "quan-tri") renderAdmin();
  GioiThieu.show(path, bioKey);
  if (!$("#drawer").inert) toggleMenu(false);
  scrollTo({ top: 0, behavior: "auto" });
}

function textElement(tag, className, value) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = value;
  return node;
}


function rosterMatch(row, query) { const normal = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().trim(); return normal((row.saint_name || '') + ' ' + row.full_name).includes(normal(query)); }
