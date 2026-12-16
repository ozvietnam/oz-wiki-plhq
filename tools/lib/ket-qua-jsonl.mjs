// Tiện ích điểm dừng JSONL chạy tiếp an toàn cho bảng điều phối việc GPU (`gpu-viec`, ADR-0039/ADR-0043).
import { appendFileSync, closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, statSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

/**
 * Đọc tập hợp `id` đã hoàn thành từ tệp JSONL (bỏ qua dòng cuối viết dở nếu tiến trình bị ngắt).
 */
export function docKetQuaDaXong(ketQuaPath) {
  const doneIds = new Set();
  if (!ketQuaPath || !existsSync(ketQuaPath)) return doneIds;
  const lines = readFileSync(ketQuaPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const obj = JSON.parse(trimmed);
      if (obj && typeof obj.id === 'string' && obj.id) doneIds.add(obj.id);
    } catch {
      // Bỏ qua dòng hỏng/viết dở khi bị SIGTERM giữa chừng
    }
  }
  return doneIds;
}

/**
 * Ghi nối nguyên tử 1 dòng JSON kết quả (tránh trùng `id` khi chạy lại từ chỗ dừng).
 */
export function ghiDongKetQua(ketQuaPath, rec, doneIds = null) {
  if (!ketQuaPath || !rec || typeof rec.id !== 'string' || !rec.id) return false;
  if (doneIds && doneIds.has(rec.id)) return false;
  if (doneIds) doneIds.add(rec.id);
  mkdirSync(dirname(ketQuaPath), { recursive: true });
  let needsLeadingNewline = false;
  if (existsSync(ketQuaPath)) {
    const st = statSync(ketQuaPath);
    if (st.size > 0) {
      const fd = openSync(ketQuaPath, 'r');
      try {
        const lastByte = Buffer.allocUnsafe(1);
        readSync(fd, lastByte, 0, 1, st.size - 1);
        needsLeadingNewline = lastByte[0] !== 0x0a;
      } finally {
        closeSync(fd);
      }
    }
  }
  appendFileSync(ketQuaPath, `${needsLeadingNewline ? '\n' : ''}${JSON.stringify(rec)}\n`, 'utf8');
  return true;
}

/**
 * Xuất tệp danh sách đầu vào `vao.jsonl` duy nhất ở lần chạy đầu (không ghi đè khi chạy lại).
 */
export function xuatDanhSachVaoJsonl(vaoPath, rows = []) {
  if (!vaoPath || existsSync(vaoPath)) return false;
  mkdirSync(dirname(vaoPath), { recursive: true });
  const body = rows.map((r) => JSON.stringify(r)).join('\n') + (rows.length ? '\n' : '');
  writeFileSync(vaoPath, body, 'utf8');
  return true;
}
