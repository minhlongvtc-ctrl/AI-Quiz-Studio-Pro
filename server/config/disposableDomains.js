/**
 * Danh sách tên miền email dùng 1 lần / tạm thời phổ biến bị chặn khi đăng ký tài khoản
 * nhằm ngăn lạm dụng tạo tài khoản ảo nhận thưởng ví sự kiện.
 */
const DISPOSABLE_DOMAIN_LIST = [
  'mailinator.com',
  '10minutemail.com',
  '10minutemail.net',
  '10minutemail.org',
  '10minemail.com',
  'guerrillamail.com',
  'guerrillamail.net',
  'guerrillamail.org',
  'guerrillamail.biz',
  'guerrillamail.de',
  'guerrillamail.info',
  'guerrillamailblock.com',
  'grr.la',
  'pokemail.net',
  'spam4.me',
  'sharklasers.com',
  'yopmail.com',
  'yopmail.fr',
  'yopmail.net',
  'cool.fr.nf',
  'jetable.fr.nf',
  'courriel.fr.nf',
  'moncourrier.fr.nf',
  'tempmail.com',
  'temp-mail.org',
  'temp-mail.io',
  'temp-mail.ru',
  'tempmail.net',
  'tempmail.org',
  'tempmail.plus',
  'tempmailo.com',
  'tmpmail.org',
  'tmpmail.net',
  'trashmail.com',
  'trashmail.net',
  'trashmail.org',
  'trashmail.me',
  'trashmail.io',
  'dispostable.com',
  'getnada.com',
  'nada.ltd',
  'nada.email',
  'mohmal.com',
  'mohmal.im',
  'mohmal.in',
  'maildrop.cc',
  'mailnesia.com',
  'mailcatch.com',
  'fakeinbox.com',
  'throwawaymail.com',
  'throwaway.email',
  'tempr.email',
  'discard.email',
  'discardmail.com',
  'discardmail.de',
  'spambog.com',
  'spambog.de',
  'spambog.ru',
  'emailondeck.com',
  'burnermail.io',
  'moakt.com',
  'moakt.cc',
  'moakt.ws',
  'tmail.ws',
  'harakirimail.com',
  'mailtemp.info',
  'mintemail.com',
  'mytemp.email',
  'incognitomail.org',
  'incognitomail.com',
  'getairmail.com',
  'airmail.cc',
  'crazymailing.com',
  'dropmail.me',
  'emkei.cz',
  'fakemailgenerator.com',
  'armyspy.com',
  'cuvox.de',
  'dayrep.com',
  'einrot.com',
  'fleckens.hu',
  'gustr.com',
  'jourrapide.com',
  'rhyta.com',
  'superrito.com',
  'teleworm.us',
  'bccto.me',
  'chacuo.net',
  '027168.com',
  'linshiyouxiang.net',
  'luxusmail.org',
  'spamgourmet.com',
  'mailexpire.com',
  'mailforspam.com',
  'mailnull.com',
  'mailsac.com',
  'meltmail.com',
  'InstantEmailAddress.com'.toLowerCase(),
  'wegwerfmail.de',
  'wegwerfmail.net',
  'wegwerfmail.org',
  'tempail.com',
  'tempinbox.com',
  'emailfake.com',
  'generator.email',
  'inboxkitten.com',
  '20minutemail.com',
  '20minutemail.it',
  '33mail.com',
  ' Duck.com '.trim().toLowerCase() === '__never__' ? '' : 'mailpoof.com',
  'owlymail.com',
  'internxt.com'
].filter(Boolean);

const DISPOSABLE_DOMAINS = new Set(DISPOSABLE_DOMAIN_LIST.map((d) => d.toLowerCase()));

/**
 * Chuẩn hóa email (Lớp 1 chống tài khoản ảo):
 * - Chuyển chữ thường, cắt khoảng trắng
 * - Với gmail.com / googlemail.com: hợp nhất về gmail.com, bỏ toàn bộ dấu chấm '.' và hậu tố '+...'
 * - Với các nhà cung cấp phổ biến hỗ trợ subaddressing (+tag): bỏ hậu tố '+...' ở phần tên
 */
function normalizeEmail(rawEmail) {
  const cleaned = String(rawEmail || '').trim().toLowerCase();
  const atIdx = cleaned.lastIndexOf('@');
  if (atIdx <= 0 || atIdx === cleaned.length - 1) {
    return cleaned;
  }

  let local = cleaned.slice(0, atIdx);
  let domain = cleaned.slice(atIdx + 1).trim();

  if (domain === 'gmail.com' || domain === 'googlemail.com') {
    domain = 'gmail.com';
    const plusIdx = local.indexOf('+');
    if (plusIdx !== -1) {
      local = local.slice(0, plusIdx);
    }
    local = local.replace(/\./g, '');
  } else if (
    domain === 'outlook.com' ||
    domain === 'hotmail.com' ||
    domain === 'live.com' ||
    domain === 'icloud.com' ||
    domain === 'me.com' ||
    domain === 'proton.me' ||
    domain === 'protonmail.com' ||
    domain === 'yahoo.com'
  ) {
    const plusIdx = local.indexOf('+');
    if (plusIdx !== -1) {
      local = local.slice(0, plusIdx);
    }
  }

  if (!local) {
    local = cleaned.slice(0, atIdx);
  }

  return `${local}@${domain}`;
}

function extractEmailDomain(rawEmail) {
  const cleaned = String(rawEmail || '').trim().toLowerCase();
  const atIdx = cleaned.lastIndexOf('@');
  if (atIdx <= 0 || atIdx === cleaned.length - 1) return '';
  return cleaned.slice(atIdx + 1).replace(/\.+$/, '');
}

/**
 * Kiểm tra email có thuộc dịch vụ email rác / dùng 1 lần hay không (bao gồm cả subdomain)
 */
function isDisposableEmail(rawEmail) {
  const domain = extractEmailDomain(rawEmail);
  if (!domain) return true;
  if (DISPOSABLE_DOMAINS.has(domain)) return true;

  const parts = domain.split('.');
  for (let i = 1; i < parts.length - 1; i += 1) {
    const parent = parts.slice(i).join('.');
    if (DISPOSABLE_DOMAINS.has(parent)) return true;
  }
  return false;
}

module.exports = {
  DISPOSABLE_DOMAINS,
  normalizeEmail,
  extractEmailDomain,
  isDisposableEmail
};
