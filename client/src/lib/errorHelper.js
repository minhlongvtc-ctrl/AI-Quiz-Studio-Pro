/**
 * Phân loại lỗi từ API để quyết định hiển thị Popup "Hệ thống đang bận (đếm ngược 60s)"
 * hay thông báo rõ ràng về Ví (402 / không đủ số dư), đồng thời lọc sạch mọi chuỗi kỹ thuật
 * (429, token, quota, gemini-*, API Key...) không cho lọt ra giao diện người dùng.
 */

const TECHNICAL_BUSY_RE =
  /429|resource_exhausted|quota|rate[_\s-]?limit|too many requests|overloaded|503|gemini-|flash-lite|api\s*key|free\s*tier|vượt quá giới hạn request|token/i;

export function isWalletError(err) {
  const status = err?.status || err?.statusCode;
  const code = String(err?.data?.code || err?.code || '').toUpperCase();
  const msg = String(err?.message || '').toLowerCase();
  return (
    status === 402 ||
    code.includes('INSUFFICIENT') ||
    code.includes('WALLET') ||
    msg.includes('số dư ví') ||
    msg.includes('không đủ tiền') ||
    msg.includes('nạp ví')
  );
}

export function isSystemBusyError(err) {
  if (!err || isWalletError(err)) return false;
  const status = err?.status || err?.statusCode;
  const code = String(err?.data?.code || err?.code || '').toUpperCase();
  const msg = String(err?.message || '');
  return (
    code === 'AI_BUSY' ||
    code === 'AI_RATE_LIMIT' ||
    code === 'AI_OVERLOADED' ||
    status === 429 ||
    status === 503 ||
    TECHNICAL_BUSY_RE.test(msg)
  );
}

export function buildPopupErrorPayload(err, fallbackTitle = 'Hệ thống đang bận') {
  if (isWalletError(err)) {
    return {
      isWallet: true,
      title: 'Thông báo về Ví tài khoản',
      message:
        err?.data?.error ||
        err?.message ||
        'Số dư ví hiện tại không đủ để thực hiện tác vụ này. Vui lòng nạp thêm vào ví để tiếp tục.',
      walletNote: 'Vui lòng kiểm tra số dư ví ở góc trên thanh điều hướng hoặc bấm Nạp ví để tiếp tục.',
      countdownSec: 0
    };
  }

  if (isSystemBusyError(err)) {
    return {
      isWallet: false,
      title: fallbackTitle,
      message: 'Hệ thống đang bận, vui lòng thử lại sau ít phút.',
      walletNote:
        err?.data?.walletNote ||
        'Số dư ví & lượt dùng thử của bạn được bảo toàn (không bị trừ / hoàn lại 100%).',
      countdownSec: Number(err?.data?.retryAfterSec) > 0 ? Number(err.data.retryAfterSec) : 60
    };
  }

  return {
    isWallet: false,
    title: 'Chưa thể hoàn tất yêu cầu',
    message: err?.message || 'Hệ thống đang bận, vui lòng thử lại sau ít phút.',
    walletNote:
      err?.data?.walletNote ||
      'Số dư ví & lượt dùng thử của bạn được bảo toàn / hoàn lại 100%.',
    countdownSec: 0
  };
}
