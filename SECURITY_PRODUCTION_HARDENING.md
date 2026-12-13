# Security Production Hardening Runbook

Ngày rà soát: 2026-12-13. Phạm vi: toàn bộ source, cấu hình deploy, dependency production, database local, upload/tài liệu, authentication/authorization, phòng thi public và AI integration.

## Kết luận

**Chưa đủ điều kiện public trực tiếp lên Internet.** Các blocker chính:

1. GET /api/media/:id tại server/routes/media.routes.js không yêu cầu đăng nhập và không lọc theo user_id: có nguy cơ IDOR, lộ ảnh người dùng khác.
2. Các route exam/answer/submit/reveal dùng roomCode + MSSV + name do client gửi làm định danh; có thể mạo danh, đọc bài, sửa đáp án hoặc phá tính toàn vẹn kỳ thi.
3. Cookie JWT dùng cho request thay đổi trạng thái nhưng chưa có CSRF token/origin enforcement; không có rate limit cho login, upload, AI và room public.
4. server/config/env.js có fallback JWT secret dạng dev-secret; production phải fail-fast nếu thiếu secret.
5. Upload kiểm tra extension/MIME nhưng chưa kiểm tra magic bytes, AV/CDR/sandbox, quota và giới hạn parser đủ chặt.
6. Error handler và nhiều catch trả err.message cho client, có thể lộ path, dependency, provider hoặc dữ liệu nội bộ.
7. npm audit backend báo HIGH với xlsx (prototype pollution và ReDoS; bản hiện tại nằm trong range advisory, không có fix tự động).
8. .env và data/quiz.db đang tồn tại trong workspace. Hiện không nằm trong Git tracked list, nhưng phải rotation secret và kiểm tra toàn bộ history/backup.

Mục tiêu: OWASP ASVS 5.0 Level 2 cho app, Level 3 cho host/admin, tài liệu, export điểm và AI secrets. Tham chiếu: https://asvs.owasp.org/

## Bằng chứng theo mức độ

| Mức | Vị trí | Rủi ro |
|---|---|---|
| Critical | server/routes/media.routes.js:143-160 | Media private đọc được không cần auth/ownership |
| Critical | server/routes/rooms.routes.js:321-431,474+ | Identity thí sinh không có attempt proof |
| High | server/config/env.js | JWT secret mặc định có thể làm giả token |
| High | server/index.js:20-22 và POST routes | CSRF thiếu; cookie tự gửi qua cross-site |
| High | server/middleware/upload.js | Tin extension/MIME; parser xử lý file độc hại |
| High | server/index.js:84-88 và catch routes | Error detail bị trả ra ngoài |
| High | package.json: xlsx | ReDoS/prototype pollution ở parser production |
| Medium | auth.routes.js | Password tối thiểu 6, không lockout/rate limit/MFA |
| Medium | middleware/auth.js | JWT 7 ngày, chưa rotation/revocation |
| Medium | roomManager.js:16-25 | Room code dùng Math.random |
| Medium | PrimaryVisualSvg.jsx:20 | dangerouslySetInnerHTML cần allow-list SVG nghiêm ngặt |
| Medium | database.js | Tài liệu/prompt/đáp án plaintext trong SQLite |

## P0 — bắt buộc trước deploy

- Media private phải có auth + WHERE id = ? AND user_id = ?; media cho room dùng signed URL/token ngắn hạn, không dùng ID trần.
- Khi register thí sinh, server tạo attempt token bằng crypto.randomBytes; mọi exam/answer/submit/reveal kiểm tra token gắn với room, participant, expiry và trạng thái. Không dùng MSSV làm credential.
- Room code dùng crypto.randomInt/randomBytes; giới hạn thử code theo IP/device; mask MSSV trên public session/leaderboard.
- Production fail-fast nếu thiếu JWT_SECRET, encryption key hoặc secret provider; bỏ fallback dev-secret. Access token 15–30 phút, refresh rotation/reuse detection, revoke theo session.
- Cookie dùng __Host-..., HttpOnly, Secure, SameSite Strict/Lax có lý do, Path=/, không Domain.
- CSRF token + Origin/Referer allow-list cho mọi POST/PUT/PATCH/DELETE dùng cookie.
- Rate limit shared-store (Redis/managed) cho auth, upload, AI, room join/answer/submit và media GET.
- Thêm Helmet-equivalent headers: CSP, HSTS sau khi HTTPS ổn định, frame-ancestors, Permissions-Policy, Referrer-Policy, nosniff; CORS deny-by-default.
- Upload: extension + magic bytes + cấu trúc file; quota user/IP/storage; object storage ngoài webroot; AV/CDR/sandbox; parser worker non-root, no-network, read-only FS, CPU/memory/timeout limit.
- Nâng/cô lập xlsx sau regression test; nếu chưa chứng minh an toàn thì tắt XLS/XLSX production.
- Client chỉ nhận error code + request ID; log JSON không có password/JWT/API key/document body/prompt đầy đủ/MSSV đầy đủ.

## P1/P2 — kiến trúc và vận hành

- Đổi SQLite filesystem sang PostgreSQL managed TLS, least privilege, versioned migration, PITR và restore drill nếu chạy nhiều instance.
- Tách API, parser/AI worker, queue và object storage; Redis cho rate limit/attempt/room coordination.
- Dùng signed URL ngắn hạn cho private object; CDN chỉ cache public asset.
- Argon2id hoặc bcrypt cost benchmark; passphrase dài, chống enumeration, MFA cho host/admin.
- Transaction cho register/seed/save; validate Zod mọi route và max length mọi text field.
- Rà soát SVG renderer: allow-list tag/attribute, chặn event handler/script/external URL.
- CI: npm ci, audit/SCA, secret scan history, SAST, unit/integration/security tests, build hash, approval.

## Tiêu chí nghiệm thu

- [ ] Không có secret thật, DB, backup, upload, log hoặc PII trong Git/artifact/image.
- [ ] Đã rotate mọi secret từng commit hoặc từng gửi ra ngoài.
- [ ] User A không đọc media/document của user B.
- [ ] Đổi MSSV/name/roomCode hoặc replay attempt token không truy cập attempt khác.
- [ ] CSRF thiếu token/origin bị chặn.
- [ ] Rate-limit test đạt với auth/upload/AI/room.
- [ ] File giả extension, polyglot, ZIP bomb, malformed PDF/DOCX/XLSX và oversized request bị chặn/sandbox.
- [ ] Error response không có stack/path/provider detail.
- [ ] npm audit sạch hoặc exception được phê duyệt; xlsx không còn blocker.
- [ ] HTTPS/HSTS/CSP được kiểm tra trên domain thật; backup restore/key rotation/incident response đã diễn tập.

## Lệnh kiểm tra trước deploy (PowerShell)

~~~powershell
$ErrorActionPreference = 'Stop'
git ls-files | Select-String -Pattern '(^|/)(\.env($|\.)|.*\.(db|sqlite|sqlite3|pem|key|p12|pfx|bak|dump|log))$'
if ($LASTEXITCODE -eq 0) { throw 'Sensitive file is tracked by Git.' }
git status --short --branch
git diff --check
rg -n --hidden -g '!node_modules/**' -g '!client/node_modules/**' -g '!.git/**' -g '!.env' -e 'AIza[0-9A-Za-z_-]{20,}' -e 'sk-[0-9A-Za-z]{20,}' -e '-----BEGIN (RSA|OPENSSH|EC|PRIVATE) KEY-----' .
npm.cmd ci
npm.cmd --prefix client ci
npm.cmd audit --omit=dev --audit-level=high
npm.cmd --prefix client audit --omit=dev --audit-level=high
npm.cmd run build
Get-ChildItem server -Recurse -Filter *.js | ForEach-Object { node --check $_.FullName }
Get-ChildItem client\dist -Recurse -File | Get-FileHash -Algorithm SHA256 | Sort-Object Path | ConvertTo-Json -Depth 3 | Set-Content client-dist.sha256.json
node -e "for (const n of ['NODE_ENV','JWT_SECRET']) { if (!process.env[n]) throw new Error('Missing '+n) }; if(process.env.NODE_ENV!=='production') throw new Error('NODE_ENV must be production'); console.log('required production env present')"
~~~

Markdown không tự chạy được; dùng block trên trong CI/release shell. Nếu dùng ChatGPT/Codex để triển khai, dùng prompt:

~~~text
Đọc SECURITY_PRODUCTION_HARDENING.md và thực hiện P0 -> P1 -> P2.
Không đọc hoặc in giá trị .env/secret/API key. Không xóa dữ liệu người dùng.
Mỗi phase phải sửa code, thêm test tenant isolation/CSRF/attempt authorization/upload/error redaction, chạy npm.cmd ci, npm.cmd --prefix client ci, build, node --check và audit.
Nếu thấy secret trong history: dừng deploy, không in secret, yêu cầu rotation.
Không đánh dấu production-ready nếu chưa đạt toàn bộ tiêu chí nghiệm thu hoặc có exception được phê duyệt.
~~~

## Tài liệu tham chiếu

## Trạng thái triển khai phase đầu

Đã triển khai trong source hiện tại:

- Production fail-fast cho JWT secret, request ID, security headers, CSRF double-submit và rate limit cơ bản.
- Signed media URL + tenant ownership check; media không còn đọc được chỉ bằng ID trần.
- Attempt token ngẫu nhiên, hash trong database và kiểm tra token cho exam/answer/reveal/submit/rank.
- Cookie auth production dạng `__Host-...`, upload signature validation cho tài liệu và ảnh, giảm JSON body limit.
- Client tự gửi CSRF token và attempt token; frontend build và server syntax check đã đạt.

Chưa được coi là hoàn tất production:

- Rate limit hiện là in-memory; khi scale phải đổi sang Redis/managed shared store.
- `xlsx` vẫn là dependency cần nâng cấp được xác minh hoặc cô lập/tắt XLS/XLSX.
- SQLite/object storage/parser worker isolation, AV/CDR, refresh-token rotation và MFA chưa được triển khai đầy đủ.
- Cần test integration/DAST trên domain thật, kiểm tra secret history và diễn tập backup/restore.

- OWASP ASVS 5.0: https://asvs.owasp.org/
- OWASP Node.js Security Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Nodejs_Security_Cheat_Sheet.html
- OWASP File Upload Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html
- OWASP CSRF Prevention Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html
