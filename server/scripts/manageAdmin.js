#!/usr/bin/env node
/**
 * CLI Quản trị quyền Admin nội bộ (chỉ chạy trực tiếp trên máy chủ, không mở qua HTTP/Internet)
 *
 * Cách dùng:
 *   node server/scripts/manageAdmin.js list
 *   node server/scripts/manageAdmin.js grant <email>
 *   node server/scripts/manageAdmin.js revoke <email>
 *   node server/scripts/manageAdmin.js reset-2fa <email>
 */
const { db } = require('../db/database');

const [cmd, rawEmail] = process.argv.slice(2);
const email = String(rawEmail || '').trim().toLowerCase();

function printUsage() {
  console.log('Cách dùng:');
  console.log('  npm run admin:manage -- list');
  console.log('  npm run admin:manage -- grant <email>');
  console.log('  npm run admin:manage -- revoke <email>');
  console.log('  npm run admin:manage -- reset-2fa <email>');
}

if (!cmd || cmd === 'help' || cmd === '--help') {
  printUsage();
  process.exit(0);
}

if (cmd === 'list') {
  const admins = db
    .prepare(
      `SELECT id, email, full_name, totp_enabled, is_locked, created_at
       FROM users WHERE role = 'admin' ORDER BY created_at ASC`
    )
    .all();
  console.log(`\nDanh sách tài khoản Admin (${admins.length}):`);
  for (const a of admins) {
    console.log(
      ` - ${a.email} (${a.full_name}) | 2FA: ${a.totp_enabled ? 'ĐÃ BẬT' : 'Chưa bật'} | Khóa: ${a.is_locked ? 'CÓ' : 'Không'}`
    );
  }
  process.exit(0);
}

if (!email) {
  console.error('Lỗi: Vui lòng cung cấp email tài khoản.');
  printUsage();
  process.exit(1);
}

const user = db.prepare('SELECT id, email, full_name, role, totp_enabled FROM users WHERE lower(email) = ?').get(email);
if (!user) {
  console.error(`Lỗi: Không tìm thấy tài khoản với email "${email}".`);
  process.exit(1);
}

if (cmd === 'grant') {
  db.prepare(
    `UPDATE users
     SET role = 'admin', admin_token_version = COALESCE(admin_token_version, 1) + 1
     WHERE id = ?`
  ).run(user.id);
  console.log(`Đã cấp quyền ADMIN cho ${user.email} (${user.full_name}).`);
  console.log('Lưu ý: Lần đầu vào /admin, tài khoản này BẮT BUỘC kích hoạt 2FA (Google Authenticator / Authy).');
  process.exit(0);
}

if (cmd === 'revoke') {
  db.prepare(
    `UPDATE users
     SET role = 'user', admin_token_version = COALESCE(admin_token_version, 1) + 1
     WHERE id = ?`
  ).run(user.id);
  console.log(`Đã thu hồi quyền ADMIN và vô hiệu hóa toàn bộ phiên Admin của ${user.email}.`);
  process.exit(0);
}

if (cmd === 'reset-2fa') {
  db.prepare(
    `UPDATE users
     SET totp_enabled = 0, totp_secret_enc = '', totp_recovery_hashes = '[]',
         admin_token_version = COALESCE(admin_token_version, 1) + 1
     WHERE id = ?`
  ).run(user.id);
  console.log(`Đã đặt lại 2FA cho ${user.email}. Lần tới vào /admin sẽ yêu cầu thiết lập mã QR 2FA mới.`);
  process.exit(0);
}

console.error(`Lệnh không hợp lệ: "${cmd}"`);
printUsage();
process.exit(1);
