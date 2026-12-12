const crypto = require('crypto');

/**
 * Trả JSON kèm cơ chế Private Caching (ETag + Cache-Control: private)
 * - Chỉ trình duyệt của chính chủ tài khoản được cache (cấm CDN/proxy/search engine).
 * - Trả 304 Not Modified khi dữ liệu chưa thay đổi để tiết kiệm tối đa băng thông.
 */
function sendPrivateWithEtag(req, res, payload, maxAgeSec = 60) {
  const json = JSON.stringify(payload);
  const hash = crypto.createHash('sha1').update(json).digest('hex').slice(0, 20);
  const etag = `W/"${hash}"`;

  res.setHeader('Cache-Control', `private, max-age=${maxAgeSec}, must-revalidate`);
  res.setHeader('Vary', 'Cookie, Authorization');
  res.setHeader('ETag', etag);

  const clientTag = req.get('if-none-match');
  if (clientTag && clientTag === etag) {
    return res.status(304).end();
  }

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  return res.send(json);
}

module.exports = { sendPrivateWithEtag };
