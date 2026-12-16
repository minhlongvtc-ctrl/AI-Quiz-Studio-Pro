export const MAX_DOCUMENT_UPLOAD_MB = 100;
// Cộng thêm 2MB biên độ sai số làm tròn giữa hệ thập phân (100 MB = 100,000,000B) và nhị phân (MiB)
export const MAX_DOCUMENT_UPLOAD_BYTES = (MAX_DOCUMENT_UPLOAD_MB + 2) * 1024 * 1024;

export function formatFileSize(bytes) {
  const num = Number(bytes || 0);
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

export function validateDocumentFileSize(file) {
  if (!file) return null;
  if (file.size > MAX_DOCUMENT_UPLOAD_BYTES) {
    return `Tệp "${file.name}" (${formatFileSize(file.size)}) vượt quá dung lượng tối đa ${MAX_DOCUMENT_UPLOAD_MB}MB. Vui lòng chọn tệp nhỏ hơn.`;
  }
  return null;
}
