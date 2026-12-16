import { api } from './api';

export const CHUNK_SIZE_BYTES = 5 * 1024 * 1024; // 5MB / mảnh (luôn dưới giới hạn proxy 10MB–100MB)
export const CHUNK_THRESHOLD_BYTES = 8 * 1024 * 1024; // File > 8MB tự động chia mảnh

function createUploadId() {
  const rand = Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10);
  return `u_${Date.now().toString(36)}_${rand}`.slice(0, 40);
}

async function sendChunkWithRetry(formData, maxRetries = 2) {
  let lastErr;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      return await api.upload('/api/uploads/chunk', formData);
    } catch (err) {
      lastErr = err;
      // Không retry nếu là lỗi 4xx (định dạng không hỗ trợ, vượt 100MB, chưa đăng nhập)
      if (err?.status && err.status >= 400 && err.status < 500) {
        throw err;
      }
      if (attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
      }
    }
  }
  throw lastErr;
}

export function shouldUseChunkedUpload(file) {
  return Boolean(file && file.size > CHUNK_THRESHOLD_BYTES);
}

/**
 * Tải lên 1 tệp lớn bằng cách cắt thành từng mảnh 5MB, báo tiến trình % thực tế và ghép trên server.
 * Trả về { uploadToken, fileName, fileSize }.
 */
export async function uploadFileInChunks(file, { onProgress } = {}) {
  const uploadId = createUploadId();
  const totalChunks = Math.max(1, Math.ceil(file.size / CHUNK_SIZE_BYTES));

  onProgress?.({
    phase: 'uploading',
    fileName: file.name,
    percent: 0,
    loadedBytes: 0,
    totalBytes: file.size,
    chunkIndex: 0,
    totalChunks
  });

  for (let chunkIndex = 0; chunkIndex < totalChunks; chunkIndex += 1) {
    const start = chunkIndex * CHUNK_SIZE_BYTES;
    const end = Math.min(file.size, start + CHUNK_SIZE_BYTES);
    const blob = file.slice(start, end);

    const fd = new FormData();
    fd.append('uploadId', uploadId);
    fd.append('chunkIndex', String(chunkIndex));
    fd.append('totalChunks', String(totalChunks));
    fd.append('fileName', file.name);
    fd.append('totalSize', String(file.size));
    fd.append('chunk', blob, `${file.name}.part${chunkIndex}`);

    await sendChunkWithRetry(fd);

    const percent = Math.min(95, Math.round(((chunkIndex + 1) / totalChunks) * 95));
    onProgress?.({
      phase: 'uploading',
      fileName: file.name,
      percent,
      loadedBytes: end,
      totalBytes: file.size,
      chunkIndex: chunkIndex + 1,
      totalChunks
    });
  }

  onProgress?.({
    phase: 'assembling',
    fileName: file.name,
    percent: 97,
    loadedBytes: file.size,
    totalBytes: file.size,
    chunkIndex: totalChunks,
    totalChunks
  });

  const completed = await api.post('/api/uploads/complete', {
    uploadId,
    totalChunks,
    fileName: file.name
  });

  onProgress?.({
    phase: 'processing',
    fileName: file.name,
    percent: 100,
    loadedBytes: file.size,
    totalBytes: file.size,
    chunkIndex: totalChunks,
    totalChunks
  });

  return completed;
}
