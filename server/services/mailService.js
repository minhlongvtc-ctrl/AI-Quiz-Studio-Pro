const nodemailer = require('nodemailer');
const env = require('../config/env');

let cachedSmtpTransporter = null;

function resolveAppBaseUrl(reqOrigin) {
  const configured = (env.PUBLIC_URL || env.RENDER_EXTERNAL_URL || '').trim().replace(/\/+$/, '');
  if (configured) return configured;
  if (reqOrigin && /^https?:\/\//i.test(reqOrigin)) {
    return String(reqOrigin).replace(/\/+$/, '');
  }
  return `http://localhost:${env.PORT || 3000}`;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildVerificationEmailContent({
  fullName,
  otp,
  activationUrl,
  rewardVnd = 0,
  eventName = ''
}) {
  const safeName = escapeHtml(fullName || 'Thầy/Cô');
  const safeOtp = escapeHtml(otp);
  const safeUrl = escapeHtml(activationUrl);
  const hasBonus = Number(rewardVnd) > 0;
  const formattedBonus = hasBonus ? `${Number(rewardVnd).toLocaleString('vi-VN')}đ` : '';

  const subject = hasBonus
    ? `[AI Quiz Studio Pro] Mã kích hoạt ${otp} — Nhận ${formattedBonus} ví trải nghiệm`
    : `[AI Quiz Studio Pro] Mã kích hoạt tài khoản của bạn: ${otp}`;

  const bonusBlockHtml = hasBonus
    ? `<div style="margin: 18px 0; padding: 14px 16px; border-radius: 12px; background: #F0FDFA; border: 1px solid #99F6E4; color: #0F766E; font-size: 14px; line-height: 1.55;">
         <strong>Ưu đãi sự kiện${eventName ? ` (${escapeHtml(eventName)})` : ''}:</strong>
         Ngay sau khi xác thực email, hệ thống tự động cộng <strong>+${formattedBonus}</strong> vào ví cùng <strong>3 lượt tạo đề AI miễn phí</strong>.
       </div>`
    : `<div style="margin: 18px 0; padding: 14px 16px; border-radius: 12px; background: #F8FAFC; border: 1px solid #E2E8F0; color: #334155; font-size: 14px; line-height: 1.55;">
         Sau khi xác thực email, tài khoản của bạn có sẵn <strong>3 lượt tạo đề AI miễn phí</strong> và bộ đề mẫu trong Thư viện.
       </div>`;

  const html = `<!DOCTYPE html>
<html lang="vi">
<head><meta charset="UTF-8" /></head>
<body style="margin:0;padding:24px;background:#F8FAFC;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0F172A;">
  <div style="max-width:540px;margin:0 auto;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:18px;padding:28px;">
    <div style="font-size:16px;font-weight:600;color:#0F2440;margin-bottom:16px;">
      AI Quiz <span style="color:#0D9488;">Studio Pro</span>
    </div>
    <h1 style="font-size:20px;font-weight:600;color:#0F172A;margin:0 0 10px;">
      Xác thực địa chỉ email của bạn
    </h1>
    <p style="font-size:14.5px;line-height:1.6;color:#475569;margin:0 0 16px;">
      Xin chào <strong>${safeName}</strong>, vui lòng nhập mã OTP 6 chữ số dưới đây hoặc nhấn nút kích hoạt để hoàn tất đăng ký tài khoản (hiệu lực trong <strong>15 phút</strong>):
    </p>
    <div style="text-align:center;margin:20px 0;padding:16px;border-radius:14px;background:#FFFBF3;border:1px dashed #F59E0B;">
      <div style="font-size:12px;color:#92400E;margin-bottom:6px;font-weight:500;">MÃ KÍCH HOẠT OTP (6 SỐ)</div>
      <div style="font-size:30px;font-weight:700;letter-spacing:6px;color:#0F2440;font-variant-numeric:tabular-nums;">
        ${safeOtp}
      </div>
    </div>
    <div style="text-align:center;margin:22px 0;">
      <a href="${safeUrl}" style="display:inline-block;padding:12px 24px;border-radius:12px;background:#0D9488;color:#FFFFFF;text-decoration:none;font-size:14.5px;font-weight:600;">
        Kích hoạt tài khoản ngay →
      </a>
    </div>
    ${bonusBlockHtml}
    <p style="font-size:12.5px;line-height:1.5;color:#64748B;margin:18px 0 0;word-break:break-all;">
      Hoặc mở liên kết trực tiếp: <a href="${safeUrl}" style="color:#0D9488;">${safeUrl}</a>
    </p>
    <hr style="border:none;border-top:1px solid #F1F5F9;margin:20px 0 14px;" />
    <p style="font-size:12px;color:#94A3B8;margin:0;">
      Nếu bạn không thực hiện đăng ký này, vui lòng bỏ qua email.
    </p>
  </div>
</body>
</html>`;

  const text = [
    `Xin chào ${fullName || 'Thầy/Cô'},`,
    '',
    `Mã OTP kích hoạt tài khoản AI Quiz Studio Pro của bạn là: ${otp} (hiệu lực 15 phút).`,
    `Hoặc bấm liên kết kích hoạt trực tiếp: ${activationUrl}`,
    hasBonus
      ? `Sau khi kích hoạt thành công, ví của bạn được cộng +${formattedBonus} và 3 lượt tạo đề AI miễn phí.`
      : 'Sau khi kích hoạt thành công, bạn nhận ngay 3 lượt tạo đề AI miễn phí.',
    '',
    'Nếu bạn không thực hiện đăng ký này, vui lòng bỏ qua email.'
  ].join('\n');

  return { subject, html, text };
}

async function sendViaResend({ to, subject, html, text }) {
  if (!env.RESEND_API_KEY) {
    const err = new Error('Chưa cấu hình RESEND_API_KEY cho dịch vụ gửi email.');
    err.statusCode = 500;
    throw err;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: env.EMAIL_FROM,
        to: [to],
        subject,
        html,
        text
      })
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      console.error('[MailService Resend Error]', res.status, errText.slice(0, 240));
      const err = new Error('Không thể gửi email xác thực vào lúc này. Vui lòng thử lại sau ít phút.');
      err.statusCode = 502;
      throw err;
    }
    return { provider: 'resend' };
  } finally {
    clearTimeout(timer);
  }
}

function getSmtpTransporter() {
  if (cachedSmtpTransporter) return cachedSmtpTransporter;
  if (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASS) {
    const err = new Error('Chưa cấu hình đầy đủ SMTP_HOST / SMTP_USER / SMTP_PASS.');
    err.statusCode = 500;
    throw err;
  }
  cachedSmtpTransporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT || 587,
    secure: Boolean(env.SMTP_SECURE),
    auth: {
      user: env.SMTP_USER,
      pass: env.SMTP_PASS
    },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000
  });
  return cachedSmtpTransporter;
}

async function sendViaSmtp({ to, subject, html, text }) {
  const transporter = getSmtpTransporter();
  await transporter.sendMail({
    from: env.EMAIL_FROM,
    to,
    subject,
    html,
    text
  });
  return { provider: 'smtp' };
}

/**
 * Gửi email kích hoạt tài khoản (Link + OTP 6 số).
 * - Production: bắt buộc dùng 'resend' hoặc 'smtp'.
 * - Development + EMAIL_PROVIDER='console': in rõ Link kích hoạt & OTP ra terminal.
 */
async function sendVerificationEmail({
  to,
  fullName,
  rawToken,
  otp,
  rewardVnd = 0,
  eventName = '',
  reqOrigin = ''
}) {
  const baseUrl = resolveAppBaseUrl(reqOrigin);
  const activationUrl = `${baseUrl}/verify-email?token=${encodeURIComponent(rawToken)}`;
  const directApiUrl = `${baseUrl}/api/auth/verify-email?token=${encodeURIComponent(rawToken)}`;

  const { subject, html, text } = buildVerificationEmailContent({
    fullName,
    otp,
    activationUrl,
    rewardVnd,
    eventName
  });

  const provider = env.EMAIL_PROVIDER || 'console';

  if (env.NODE_ENV === 'production' && provider === 'console') {
    const err = new Error(
      'Cấu hình EMAIL_PROVIDER=console không được phép trên môi trường production. Vui lòng dùng resend hoặc smtp.'
    );
    err.statusCode = 500;
    throw err;
  }

  if (provider === 'resend') {
    return sendViaResend({ to, subject, html, text });
  }

  if (provider === 'smtp') {
    return sendViaSmtp({ to, subject, html, text });
  }

  // Chế độ console dành cho môi trường phát triển local
  console.log('\n======================================================');
  console.log('  [DEV EMAIL VERIFICATION — AI QUIZ STUDIO PRO]');
  console.log(`  To             : ${to}`);
  console.log(`  OTP (6 digits) : ${otp}`);
  console.log(`  Web Link       : ${activationUrl}`);
  console.log(`  Direct API     : ${directApiUrl}`);
  if (Number(rewardVnd) > 0) {
    console.log(`  Event Bonus    : +${Number(rewardVnd).toLocaleString('vi-VN')}đ (${eventName})`);
  }
  console.log('======================================================\n');

  return { provider: 'console' };
}

module.exports = {
  resolveAppBaseUrl,
  sendVerificationEmail
};
