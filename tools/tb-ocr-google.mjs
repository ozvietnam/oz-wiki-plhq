#!/usr/bin/env node
// Đọc lại TB-TCHQ bản scan bằng Google Cloud Vision thay Tesseract (issue #232).
//
//   node tools/tb-ocr-google.mjs --out-dir=<thư mục kết quả> [--chon=ocr|loi] [--so-hieu=a,b]
//        [--limit=N] [--offset=N] [--pdf-dir=/opt/oz-wiki-data/tb-pdf] [--toi-da-trang=2500] [--ap-dung]
//
// Cần khoá: GOOGLE_VISION_API_KEY hoặc GOOGLE_VISION_API_KEY_FILE (xem tools/lib/ocr-google-vision.mjs).
//
// Việc, với mỗi TB đang có trong data/customs/processed/tb-noi-dung:
//   1. chọn: --chon=ocr (mặc định) = TB trước đây lấy chữ bằng Tesseract; --chon=loi = TB `khong_trich_duoc`;
//   2. PDF: dùng tệp có sẵn trong --pdf-dir, chưa có thì tải (tools/tai-pdf-tb.mjs);
//   3. chữ: Vision đọc một lần rồi cất `<pdf-dir>/<slug>.vision.txt` — chạy lại không tốn tiền;
//   4. trích 5 trường bằng ĐÚNG hàm cũ (`trichNoiDung`), ghi JSON vào --out-dir (không đụng kho);
//   5. so với bản Tesseract → `<out-dir>/so-sanh.jsonl` + tóm tắt:
//        giong (cùng mã) · moi_trich_duoc (cũ lỗi → mới ok) · mat (cũ ok → mới lỗi) ·
//        doi_ma (cả hai ok, khác mã) · van_loi;
//   6. --ap-dung: chép bản mới vào kho CHỈ khi đã chứng minh được (xem `quyetApDung`); quyết định
//      từng TB ghi ở `<out-dir>/ap-dung.jsonl`. `doi_ma` để người/mô hình mạnh soát theo luật.
//
// Trần chi: --toi-da-trang (mặc định 2500 trang Vision/lượt chạy, ~3,75 USD). Ctrl-C: dừng sau TB đang chạy.
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import {
  CSV_MAC_DINH, THU_MUC_NOI_DUNG_MAC_DINH, docArg, docChiMucPDF, docCsvObject, ghiJsonl,
} from './lib/tb-tchq.mjs';
import { docKhoaVision, ocrPdfGoogle } from './lib/ocr-google-vision.mjs';
import { taiMotTB } from './tai-pdf-tb.mjs';
import { trichNoiDung } from './trich-noi-dung-tb.mjs';

const ROOT = resolve(dirname(new URL(import.meta.url).pathname), '..');

/** Xếp loại thay đổi giữa bản Tesseract và bản Vision. */
export function xepLoai(cu, moi) {
  const cuOk = cu && cu.trang_thai === 'ok';
  const moiOk = moi && moi.trang_thai === 'ok';
  if (cuOk && moiOk) return cu.ma_ket_luan_8_so === moi.ma_ket_luan_8_so ? 'giong' : 'doi_ma';
  if (!cuOk && moiOk) return 'moi_trich_duoc';
  if (cuOk && !moiOk) return 'mat';
  return 'van_loi';
}

/** Năm trong số hiệu yêu cầu ("1804/TB-TCHQ/2023" → 2023). */
const namYeuCau = (soHieu) => Number((String(soHieu || '').match(/\/(\d{4})\s*$/) || [])[1]) || null;

/**
 * Có chép bản Vision vào kho không — chỉ khi đã CHỨNG MINH được ("thà thiếu còn hơn sai"):
 *  - giong: cùng mã với bản cũ → chép (chữ sạch hơn, mã không đổi);
 *  - moi_trich_duoc: số hiệu đọc được trong PDF phải KHỚP số hiệu yêu cầu; nếu cùng tệp PDF
 *    (sha256) đang gắn cho TB khác (hay gặp: cùng số, khác năm) thì năm trong PDF phải đúng năm yêu cầu;
 *  - mat: chỉ khi PDF chứng minh là văn bản KHÁC (so_hieu_khop === false) → bản cũ sai, thay bằng
 *    bản "không trích được" có lý do;
 *  - doi_ma, van_loi, còn lại: giữ bản cũ, để người/mô hình mạnh soát theo luật.
 * @param shaDungChung số TB khác đang dùng cùng tệp PDF
 */
export function quyetApDung(loai, moi, shaDungChung = 0) {
  const n = (moi && moi.nguon) || {};
  if (loai === 'giong') return { ap_dung: true, ly_do: 'cùng mã' };
  if (loai === 'moi_trich_duoc') {
    if (n.so_hieu_khop !== true) return { ap_dung: false, ly_do: 'chưa đọc được số hiệu trong PDF để đối chiếu' };
    if (shaDungChung > 0 && n.nam_trong_pdf !== namYeuCau(moi.so_hieu)) {
      return { ap_dung: false, ly_do: `PDF dùng chung với ${shaDungChung} TB khác, năm trong PDF (${n.nam_trong_pdf}) không khớp năm yêu cầu` };
    }
    return { ap_dung: true, ly_do: 'số hiệu khớp' };
  }
  if (loai === 'mat' && n.so_hieu_khop === false) return { ap_dung: true, ly_do: 'PDF là văn bản khác — bản cũ sai' };
  return { ap_dung: false, ly_do: 'giữ bản cũ, cần soát' };
}

/** sha256 PDF → tập slug đang dùng nó (theo kho). */
function banDoSha(vaoDir) {
  const m = new Map();
  for (const f of readdirSync(vaoDir).filter((x) => x.endsWith('.json'))) {
    let j;
    try { j = JSON.parse(readFileSync(join(vaoDir, f), 'utf8')); } catch { continue; }
    const sha = j.nguon && j.nguon.sha256;
    if (!sha) continue;
    if (!m.has(sha)) m.set(sha, new Set());
    m.get(sha).add(f.replace(/\.json$/, ''));
  }
  return m;
}

/** Chọn TB cần đọc lại từ thư mục kết quả cũ. */
export function chonTB(vaoDir, { chon = 'ocr', soHieu = null } = {}) {
  const ds = [];
  for (const f of readdirSync(vaoDir).filter((x) => x.endsWith('.json')).sort()) {
    let j;
    try { j = JSON.parse(readFileSync(join(vaoDir, f), 'utf8')); } catch { continue; }
    const slug = f.replace(/\.json$/, '');
    if (soHieu) {
      if (!soHieu.includes(j.so_hieu)) continue;
    } else if (chon === 'ocr') {
      if (!j.nguon || j.nguon.cach_lay_chu !== 'ocr') continue;
    } else if (chon === 'loi') {
      if (j.trang_thai === 'ok') continue;
    }
    ds.push({ slug, cu: j });
  }
  return ds;
}

let dung = false;

export async function chay(options) {
  const {
    vaoDir = join(ROOT, THU_MUC_NOI_DUNG_MAC_DINH), outDir, pdfDir = '/opt/oz-wiki-data/tb-pdf',
    csv = join(ROOT, CSV_MAC_DINH), chon = 'ocr', soHieu = null, limit = 0, offset = 0,
    toiDaTrang = 2500, apDung = false, rateSleepMs = 1100, ocr = ocrPdfGoogle, inTienTrinh = true,
  } = options;
  if (!outDir) throw new Error('thiếu --out-dir (thư mục kết quả Vision, tách khỏi kho)');
  if (ocr === ocrPdfGoogle && !docKhoaVision()) {
    throw new Error('chưa cấu hình khoá Vision: đặt GOOGLE_VISION_API_KEY hoặc GOOGLE_VISION_API_KEY_FILE');
  }
  mkdirSync(outDir, { recursive: true });
  mkdirSync(pdfDir, { recursive: true });
  const tatCa = chonTB(vaoDir, { chon, soHieu });
  const ds = (limit > 0 ? tatCa.slice(offset, offset + limit) : tatCa.slice(offset));
  const log = inTienTrinh ? console.log : () => {};
  log(`Chọn ${tatCa.length} TB (--chon=${soHieu ? 'so-hieu' : chon}) · lần này ${ds.length} · trần ${toiDaTrang} trang`);
  const chiMuc = docChiMucPDF(docCsvObject(existsSync(csv) ? readFileSync(csv, 'utf8') : ''));
  const tepSoSanh = join(outDir, 'so-sanh.jsonl');
  const dem = { giong: 0, moi_trich_duoc: 0, mat: 0, doi_ma: 0, van_loi: 0, loi_pdf: 0, loi_ocr: 0, da_ap_dung: 0 };
  let trangDaDoc = 0;
  const sha = banDoSha(vaoDir);
  const ketQua = [];
  for (const [i, { slug, cu }] of ds.entries()) {
    if (dung) break;
    if (trangDaDoc >= toiDaTrang) { log(`Chạm trần ${toiDaTrang} trang — dừng.`); break; }
    const tepPdf = join(pdfDir, `${slug}.pdf`);
    if (!existsSync(tepPdf)) {
      const tai = await taiMotTB(cu.so_hieu, {
        chiMuc, out: pdfDir, log: join(pdfDir, 'nap-tb.jsonl'), loiNap: join(pdfDir, 'loi-nap.jsonl'), rateSleepMs,
      });
      if (tai.trang_thai !== 'ok' || !existsSync(tepPdf)) {
        dem.loi_pdf += 1;
        ghiJsonl(tepSoSanh, { so_hieu: cu.so_hieu, slug, loai: 'loi_pdf', ly_do: tai.trang_thai });
        continue;
      }
    }
    const tepChu = join(pdfDir, `${slug}.vision.txt`);
    let chuSan;
    if (existsSync(tepChu) && existsSync(`${tepChu}.json`)) {
      const meta = JSON.parse(readFileSync(`${tepChu}.json`, 'utf8'));
      chuSan = { chu: readFileSync(tepChu, 'utf8'), cach: 'google_vision', trang: meta.trang, canh_bao_ocr: true, loi: null };
    } else {
      chuSan = await ocr(tepPdf);
      trangDaDoc += chuSan.trang || 0;
      if (chuSan.loi) {
        dem.loi_ocr += 1;
        ghiJsonl(tepSoSanh, { so_hieu: cu.so_hieu, slug, loai: 'loi_ocr', ly_do: chuSan.loi });
        continue;
      }
      writeFileSync(tepChu, chuSan.chu);
      writeFileSync(`${tepChu}.json`, `${JSON.stringify({ trang: chuSan.trang, luc: new Date().toISOString() })}\n`);
    }
    const moi = trichNoiDung(tepPdf, { outDir, soHieu: cu.so_hieu, nhomHs: cu.nhom_hs, chuSan });
    const loai = xepLoai(cu, moi);
    dem[loai] += 1;
    if (moi.nguon.sha256) {
      if (!sha.has(moi.nguon.sha256)) sha.set(moi.nguon.sha256, new Set());
      sha.get(moi.nguon.sha256).add(slug);
    }
    ketQua.push({ slug, loai, moi });
    ghiJsonl(tepSoSanh, {
      so_hieu: cu.so_hieu, slug, loai,
      cu: { trang_thai: cu.trang_thai, ma: cu.ma_ket_luan_8_so, so_hieu_trong_pdf: cu.nguon?.so_hieu_trong_pdf ?? null },
      moi: {
        trang_thai: moi.trang_thai, ma: moi.ma_ket_luan_8_so,
        so_hieu_trong_pdf: moi.nguon.so_hieu_trong_pdf, so_hieu_khop: moi.nguon.so_hieu_khop,
        nam_trong_pdf: moi.nguon.nam_trong_pdf, ly_do_khong_trich: moi.ly_do_khong_trich,
      },
    });
    if ((i + 1) % 20 === 0 || i + 1 === ds.length) {
      log(`  ${i + 1}/${ds.length} · trang Vision ${trangDaDoc} · ${JSON.stringify(dem)}`);
    }
  }
  // Quyết định chép vào kho SAU khi đọc hết lượt, để biết tệp PDF nào đang dùng chung cho nhiều TB.
  const tepApDung = join(outDir, 'ap-dung.jsonl');
  for (const { slug, loai, moi } of ketQua) {
    const dungChung = sha.has(moi.nguon.sha256) ? [...sha.get(moi.nguon.sha256)].filter((x) => x !== slug).length : 0;
    const q = quyetApDung(loai, moi, dungChung);
    if (q.ap_dung) dem.du_dieu_kien_ap_dung = (dem.du_dieu_kien_ap_dung || 0) + 1;
    if (apDung && q.ap_dung) {
      copyFileSync(moi.tepJson, join(vaoDir, `${slug}.json`));
      dem.da_ap_dung += 1;
    }
    ghiJsonl(tepApDung, { so_hieu: moi.so_hieu, slug, loai, ...q, da_chep: !!(apDung && q.ap_dung) });
  }
  const tomTat = { luc: new Date().toISOString(), chon: soHieu ? 'so-hieu' : chon, tong: ds.length, trang_vision: trangDaDoc, ...dem, dung };
  writeFileSync(join(outDir, 'so-sanh-tom-tat.json'), `${JSON.stringify(tomTat, null, 2)}\n`);
  log(`Xong: ${JSON.stringify(tomTat)}`);
  return tomTat;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.on('SIGINT', () => {
    if (dung) process.exit(130);
    dung = true;
    console.log('\n⏹ Sẽ dừng sau TB đang chạy (Ctrl-C lần nữa để thoát ngay).');
  });
  const { gia } = docArg(process.argv.slice(2));
  try {
    const kq = await chay({
      vaoDir: resolve(gia['vao-dir'] || join(ROOT, THU_MUC_NOI_DUNG_MAC_DINH)),
      outDir: gia['out-dir'] ? resolve(gia['out-dir']) : null,
      pdfDir: resolve(gia['pdf-dir'] || '/opt/oz-wiki-data/tb-pdf'),
      csv: resolve(gia.csv || join(ROOT, CSV_MAC_DINH)),
      chon: gia.chon || 'ocr',
      soHieu: gia['so-hieu'] ? String(gia['so-hieu']).split(',').map((s) => s.trim()).filter(Boolean) : null,
      limit: Number(gia.limit || 0) || 0,
      offset: Number(gia.offset || 0) || 0,
      toiDaTrang: Number(gia['toi-da-trang'] || 2500),
      apDung: !!gia['ap-dung'],
    });
    process.exit(kq.dung ? 130 : 0);
  } catch (e) {
    console.error(String(e.message || e));
    process.exit(2);
  }
}
