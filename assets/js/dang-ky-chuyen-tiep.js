(() => {
  'use strict';
  const key = new URLSearchParams(location.search).get('loai');
  const entries = window.GIAOLY_REGISTRATION;
  if (!entries || !Object.hasOwn(entries, key)) {
    document.getElementById('registration-message').textContent =
      'Đường dẫn đăng ký chưa đúng. Hãy trở về trang chủ và chọn mục đăng ký.';
    return;
  }
  const entry = entries[key];
  document.title = entry.title + ' · Giáo lý Inhaxio';
  document.getElementById('registration-title').textContent = entry.title;
  const link = document.getElementById('registration-fallback');
  link.href = entry.formUrl;
  link.hidden = false;
  location.replace(entry.formUrl);
})();
