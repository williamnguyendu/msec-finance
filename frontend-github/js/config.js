const APP_CONFIG = {
  // Thay URL bên dưới bằng Web App URL (kết thúc bằng /exec) sau khi Deploy Google Apps Script
  GAS_API_URL: 'https://script.google.com/macros/s/AKfycbxgei53I68nKaW4h4SxK3lS5BhTLbn9NBjrmJLGUII-fhXqdMDb169DZ9pJEeY2AY6L/exec',

  // Thời gian không thao tác tự động đăng xuất: 1 giờ = 3600 giây
  IDLE_TIMEOUT_SECONDS: 3600,

  // Key lưu token tạm thời trong tab hiện tại (KHÔNG dùng localStorage để không ghi nhớ đăng nhập)
  SESSION_TOKEN_KEY: 'FIN_PORTAL_SESSION_TOKEN'
};