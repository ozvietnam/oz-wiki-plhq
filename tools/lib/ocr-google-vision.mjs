// Đọc chữ PDF scan bằng Google Cloud Vision (`files:annotate`, DOCUMENT_TEXT_DETECTION).
//
// Vì sao: đa số TB-TCHQ là ảnh scan; Tesseract 150 dpi đọc nhoè số hiệu, mã 8 số và tên hàng
// (939/992 tệp `tb-noi-dung` mang `canh_bao_ocr`, 58 tệp `khong_trich_duoc`). Vision đọc tiếng
// Việt có dấu tốt hơn hẳn; giá ~1,5 USD/1.000 trang, 1.000 trang đầu mỗi tháng miễn phí.
//
// Khoá: biến môi trường GOOGLE_VISION_API_KEY, hoặc GOOGLE_VISION_API_KEY_FILE (đường dẫn tệp chứa
// khoá, chmod 600, NGOÀI repo). Khoá gửi bằng header `x-goog-api-key`, không nằm trong URL, không ghi log.
// Repo công khai: không commit khoá, mã dự án hay đường dẫn máy nội bộ.
//
// Vision nhận PDF gửi thẳng tối đa 5 trang mỗi lượt → tự chia lượt theo `totalPages` lượt đầu trả về.
import { readFileSync } from 'node:fs';

export const DIEM_VISION = 'https://vision.googleapis.com/v1/files:annotate';
const TRANG_MOI_LUOT = 5;

/** Lấy khoá Vision từ môi trường; null = chưa cấu hình. */
export function docKhoaVision(env = process.env) {
  if (env.GOOGLE_VISION_API_KEY) return String(env.GOOGLE_VISION_API_KEY).trim();
  if (env.GOOGLE_VISION_API_KEY_FILE) {
    try {
      return readFileSync(env.GOOGLE_VISION_API_KEY_FILE, 'utf8').trim() || null;
    } catch {
      return null;
    }
  }
  return null;
}

const ngu = (ms) => new Promise((r) => setTimeout(r, ms));

/** Gọi 1 lượt files:annotate cho danh sách trang; thử lại khi 429/5xx. */
async function goiMotLuot(noiDungB64, trang, { apiKey, ngonNgu, fetchImpl, thuLai, choThuLaiMs }) {
  const than = JSON.stringify({
    requests: [{
      inputConfig: { content: noiDungB64, mimeType: 'application/pdf' },
      features: [{ type: 'DOCUMENT_TEXT_DETECTION' }],
      imageContext: { languageHints: ngonNgu },
      pages: trang,
    }],
  });
  let loiCuoi = null;
  for (let lan = 0; lan <= thuLai; lan += 1) {
    if (lan > 0) await ngu(choThuLaiMs * 2 ** (lan - 1));
    let res;
    try {
      res = await fetchImpl(DIEM_VISION, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
        body: than,
      });
    } catch (e) {
      loiCuoi = `mạng: ${String(e.message || e).split('\n')[0]}`;
      continue;
    }
    let d = null;
    try { d = await res.json(); } catch { d = null; }
    if (res.ok && d && Array.isArray(d.responses)) return { d: d.responses[0] || {}, loi: null };
    const msg = d && d.error
      ? `${d.error.code || res.status} ${d.error.status || ''} ${String(d.error.message || '').slice(0, 200)}`
      : `HTTP ${res.status}`;
    loiCuoi = `Vision: ${msg.trim()}`;
    if (res.status !== 429 && res.status < 500) break;   // lỗi khoá/quyền/đầu vào: thử lại vô ích
  }
  return { d: null, loi: loiCuoi };
}

/**
 * OCR cả tệp PDF bằng Vision.
 * @returns {Promise<{chu:string, cach:'google_vision', trang:number, canh_bao_ocr:true, loi:string|null}>}
 */
export async function ocrPdfGoogle(tep, {
  apiKey = docKhoaVision(), ngonNgu = ['vi'], fetchImpl = globalThis.fetch, thuLai = 2,
  choThuLaiMs = 2000, toiDaTrang = 60,
} = {}) {
  if (!apiKey) {
    return {
      chu: '', cach: 'google_vision', trang: 0, canh_bao_ocr: true,
      loi: 'chưa cấu hình khoá Vision (GOOGLE_VISION_API_KEY hoặc GOOGLE_VISION_API_KEY_FILE)',
    };
  }
  const b64 = readFileSync(tep).toString('base64');
  const cacTrang = [];
  let tong = null;
  let loi = null;
  for (let dau = 1; tong === null || dau <= Math.min(tong, toiDaTrang); dau += TRANG_MOI_LUOT) {
    const cuoi = tong === null
      ? Math.min(dau + TRANG_MOI_LUOT - 1, toiDaTrang)
      : Math.min(dau + TRANG_MOI_LUOT - 1, tong, toiDaTrang);
    const trang = [];
    for (let p = dau; p <= cuoi; p += 1) trang.push(p);
    const { d, loi: l } = await goiMotLuot(b64, trang, { apiKey, ngonNgu, fetchImpl, thuLai, choThuLaiMs });
    if (!d) { loi = l; break; }
    if (tong === null) tong = Number(d.totalPages) || trang.length;
    for (const [i, r] of (d.responses || []).entries()) {
      if (r.error) loi = `trang ${trang[i]}: ${String(r.error.message || r.error.code).slice(0, 160)}`;
      cacTrang.push(r.fullTextAnnotation ? r.fullTextAnnotation.text || '' : '');
    }
    if (tong <= cuoi) break;
  }
  if (tong !== null && tong > toiDaTrang && !loi) loi = `chỉ đọc ${toiDaTrang}/${tong} trang (vượt trần toiDaTrang)`;
  return { chu: cacTrang.join('\n'), cach: 'google_vision', trang: tong ?? 0, canh_bao_ocr: true, loi };
}
