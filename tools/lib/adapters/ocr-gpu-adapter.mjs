// Hợp đồng Đầu nối Rút-Cắm dùng chung: oz-wiki-plhq × oz-shtt (Apache-2.0 / MIT)
// Biến môi trường duy nhất: process.env.OZ_GPU_OCR_URL (cấm gắn cứng địa chỉ mạng nội bộ)
import { createHash } from 'node:crypto';
import { auditLegalTableCells, mergeContinuedTablesAcrossPages, parseTableMarkupToGrid } from '../bang-bieu-ocr.mjs';
export { auditLegalTableCells, isValidCasMod10, mergeContinuedTablesAcrossPages, parseTableMarkupToGrid, scoreTableCellExtractionF1 } from '../bang-bieu-ocr.mjs';

export const ADAPTER_SCHEMA_VERSION = 'ocr-cau-truc@1.0.0';
const RE_CHUONG = /^CHƯƠNG\s+([IVXLCDM\d]+)\b[:.\s–-]*(.*)$/ius;
const RE_MUC = /^MỤC\s+(\d+[A-ZĐ]?)\b[:.\s–-]*(.*)$/ius;
const RE_DIEU = /^Điều\s+(\d+[a-zđ]?)\s*[.:–-]\s*(.*)$/ius;
const RE_KHOAN = /^(\d+)\.\s+(.*)$/us;
export const sha256Hex = (bufOrStr) => createHash('sha256').update(bufOrStr).digest('hex');

export function taoCauHinhLocDauDoHSV(overrides = {}) {
  return { enabled: true, dpi: 300, redHueLow: [0, 12], redHueHigh: [165, 180], minSaturation: 70, minValue: 50, preserveDarkInkValueMax: 85, ...overrides };
}

export async function nhanDienTaiLieuQuaGpu({
  pdfBytes, docId, lang = 'vi+zh', endpoint = process.env.OZ_GPU_OCR_URL,
  timeoutMs = 45_000, hsvConfig = taoCauHinhLocDauDoHSV(), engines = {}, fetchImpl = globalThis.fetch,
}) {
  if (!Buffer.isBuffer(pdfBytes) && !(pdfBytes instanceof Uint8Array)) throw new TypeError('pdfBytes phải là Buffer hoặc Uint8Array của tệp PDF gốc');
  if (!endpoint || typeof endpoint !== 'string') throw new Error('Thiếu biến môi trường OZ_GPU_OCR_URL trỏ tới trạm GPU nội bộ');
  const buf = Buffer.isBuffer(pdfBytes) ? pdfBytes : Buffer.from(pdfBytes.buffer, pdfBytes.byteOffset, pdfBytes.byteLength);
  const sha256_pdf = sha256Hex(buf);
  const res = await fetchImpl(`${endpoint.trim().replace(/\/+$/, '')}/v1/ocr-structured`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    signal: AbortSignal.timeout(timeoutMs),
    body: JSON.stringify({
      schema: ADAPTER_SCHEMA_VERSION,
      doc_id: docId,
      sha256_pdf,
      pdf_base64: buf.toString('base64'),
      lang,
      preprocess: { hsv_red_seal_removal: hsvConfig, table_formats: ['otsl', 'html'] },
      engines: { pdf_renderer: 'pypdfium2', primary: 'paddleocr-ppstructure-v3', layout_builder: 'docling', escalated_vlm: 'qwen3-vl-8b-instruct', ...engines },
    }),
  });
  if (!res.ok) throw new Error(`Trạm GPU OCR trả mã lỗi HTTP ${res.status}`);
  return chuanHoaVaKiemChungKetQuaOcr(await res.json(), sha256_pdf, docId);
}

export function chuanHoaVaKiemChungKetQuaOcr(raw, sha256_pdf, docId) {
  // BẤT BIẾN SỐNG CÒN: Chuẩn hóa NFC toàn văn TRƯỚC KHI tính slice(start, end)
  const pagesNfc = (raw?.pages || []).map((p, i) => {
    const blocks = Array.isArray(p?.blocks) ? p.blocks : [];
    const blockSpans = blocks.map((b) => String(b?.text || '').normalize('NFC').replace(/\r\n?/g, '\n').trim()).filter(Boolean);
    const rawPageText = typeof p?.text === 'string' && p.text.trim()
      ? p.text.normalize('NFC').replace(/\r\n?/g, '\n').trim()
      : blockSpans.join('\n');
    return { trang_pdf: Number(p?.page || i + 1), text: rawPageText, blocks };
  });
  const fullTextNfc = pagesNfc.map((p) => p.text).join('\n\f\n');
  const nodes = [];
  let ctx = { chuong: null, muc: null, dieu: null };
  let pageBaseOffset = 0;

  for (let pi = 0; pi < pagesNfc.length; pi += 1) {
    const p = pagesNfc[pi];
    let localCursor = 0;
    for (const b of p.blocks) {
      const spanText = String(b?.text || '').normalize('NFC').replace(/\r\n?/g, '\n').trim();
      if (!spanText) continue;
      const relIdx = p.text.indexOf(spanText, localCursor);
      if (relIdx === -1) throw new Error(`Vi phạm Exact-Span tại ${docId} trang ${p.trang_pdf}`);
      const start = pageBaseOffset + relIdx;
      const end = start + spanText.length;
      localCursor = relIdx + spanText.length;
      if (fullTextNfc.slice(start, end) !== spanText) {
        throw new Error(`Lệch tọa độ NFC slice(${start},${end}) tại ${docId}`);
      }
      let cap = b.kind === 'table' ? 'BANG_PHU_LUC' : 'DOAN';
      let ma_nut = b.table_id || null;
      const mC = cap !== 'BANG_PHU_LUC' && spanText.match(RE_CHUONG);
      const mM = cap !== 'BANG_PHU_LUC' && !mC && spanText.match(RE_MUC);
      const mD = cap !== 'BANG_PHU_LUC' && !mC && !mM && spanText.match(RE_DIEU);
      const mK = cap !== 'BANG_PHU_LUC' && !mC && !mM && !mD && spanText.match(RE_KHOAN);
      if (mC) { cap = 'CHUONG'; ctx = { chuong: mC[1], muc: null, dieu: null }; ma_nut = mC[1]; }
      else if (mM) { cap = 'MUC'; ctx.muc = mM[1]; ctx.dieu = null; ma_nut = mM[1]; }
      else if (mD) { cap = 'DIEU'; ctx.dieu = mD[1]; ma_nut = mD[1]; }
      else if (mK && ctx.dieu) { cap = 'KHOAN'; ma_nut = `${ctx.dieu}.${mK[1]}`; }

      let bangGrid = null;
      if (cap === 'BANG_PHU_LUC') {
        const markup = typeof b.otsl === 'string' && b.otsl.trim() ? b.otsl : (typeof b.html === 'string' && b.html.trim() ? b.html : null);
        bangGrid = Array.isArray(b.rows)
          ? { format: b.format || 'rows', columnCount: b.rows[0]?.length || 0, headerRowCount: Number(b.header_row_count || 0), rows: b.rows }
          : (markup ? parseTableMarkupToGrid(markup) : { format: 'empty', columnCount: 0, headerRowCount: 0, rows: [] });
      }

      nodes.push({
        id: `${docId}:${cap.toLowerCase()}:${nodes.length + 1}`,
        tang_tin_cay: 'NGUYEN_VAN_NGUON_A',
        cap,
        ma_nut,
        duong_dan_phan_cap: { ...ctx },
        trang_pdf: p.trang_pdf,
        bbox: Array.isArray(b.bbox) && b.bbox.length === 4 ? b.bbox.map(Number) : [0, 0, 0, 0],
        slice: [start, end],
        noi_dung: spanText,
        bang_json: cap === 'BANG_PHU_LUC' ? bangGrid.rows : null,
        ...(bangGrid?.rows?.length ? {
          cau_truc_bang: { format: bangGrid.format, columnCount: bangGrid.columnCount, headerRowCount: bangGrid.headerRowCount, continuedHint: Boolean(b.continued_hint) },
          kiem_dinh_bang: auditLegalTableCells(bangGrid),
        } : {}),
        sha256_pdf,
        van: sha256Hex(spanText),
      });
    }
    pageBaseOffset += p.text.length + 3; // '\n\f\n'.length === 3
  }
  const bangXuyenTrang = mergeContinuedTablesAcrossPages(
    nodes.filter((n) => n.cap === 'BANG_PHU_LUC' && n.bang_json?.length).map((n) => ({
      page: n.trang_pdf, tableId: n.ma_nut, continuedHint: n.cau_truc_bang?.continuedHint,
      columnCount: n.cau_truc_bang?.columnCount, headerRowCount: n.cau_truc_bang?.headerRowCount, rows: n.bang_json,
    })),
  );
  return {
    schema: ADAPTER_SCHEMA_VERSION, doc_id: docId, so_trang: pagesNfc.length, sha256_pdf,
    full_text_nfc: fullTextNfc, nodes, ...(bangXuyenTrang.length ? { bang_xuyen_trang: bangXuyenTrang } : {}),
  };
}
