// Khi đổi Google Form, chỉ sửa formUrl tương ứng rồi đẩy lên GitHub.
// Giữ nguyên tên dang-ky.html và giá trị loai để mã QR cũ tiếp tục dùng được.
window.GIAOLY_REGISTRATION = Object.freeze({
  'giao-ly': Object.freeze({
    title: 'Đăng ký học Giáo lý',
    formUrl: 'https://docs.google.com/forms/d/e/1FAIpQLSd8ZV_BDSrn7PqBRAOFoMsmqDlAR2LhwHBN8oljJdczEzmNow/viewform',
    fixedUrl: 'https://giaolyinhaxio.github.io/ban-giao-ly-inhaxio/dang-ky.html?loai=giao-ly',
    qr: 'assets/qr/dang-ky-giao-ly-direct.png'
  }),
  'huynh-truong': Object.freeze({
    title: 'Đăng ký Huynh trưởng – Giáo lý viên',
    formUrl: 'https://docs.google.com/forms/d/e/1FAIpQLSeYKQPOyLJb2ZZSW-aSAr9D_IC4daOXKkHkCHnwUeUVkEloZg/viewform',
    fixedUrl: 'https://giaolyinhaxio.github.io/ban-giao-ly-inhaxio/dang-ky.html?loai=huynh-truong',
    qr: 'assets/qr/dang-ky-huynh-truong-direct.png'
  })
});
