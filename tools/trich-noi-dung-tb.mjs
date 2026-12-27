#!/usr/bin/env node
// Trích nội dung cấu trúc của 1 TB-TCHQ từ file PDF (nền của việc nạp tầng nội dung TB — issue #232).
//
//   node tools/trich-noi-dung-tb.mjs <file.pdf> [--out-dir=<thư mục>] [--so-hieu=<số hiệu>] [--nhom=<hs4>]
//
// Cách làm:
//   1. thử `pdftotext -layout` — PDF có lớp chữ thì lấy thẳng;
//   2. không có lớp chữ (đa số TB-TCHQ là ảnh scan) → `pdftoppm -r 150 -png` + `tesseract -l vie --psm 4` từng trang;
//   3. rút 5 trường: ten_hang, dac_tinh, ma_ket_luan_8_so, ly_do (nhóm→phân nhóm→mã), don_vi_de_nghi;
//   4. bỏ tên doanh nghiệp / MST / số tờ khai (luật riêng tư của kho công khai);
//   5. ghi 1 tệp JSON/TB vào --out-dir. Nếu đã qua OCR → canh_bao_ocr: true.
//   6. văn bản đã có trong sổ đăng ký (registry/van-ban/<slug>.yaml) → ghi thêm khối `doi_chieu_so`:
//      mã kết luận / SHA-256 tệp / số hiệu ở đầu văn bản / ngày ký số có khớp sổ không. Toàn văn KHÔNG
//      lưu (có tên doanh nghiệp) nên mọi phép so cần toàn văn phải làm ngay ở bước này.
//
// Tuỳ chọn: --dpi 300 (PDF scan của Cục Hải quan từ 2025 đọc ở 150 dpi sai nhiều) ·
//           --bo-dem-chu <thư mục NGOÀI repo> giữ chữ OCR theo SHA-256 của PDF để trích lại không phải OCR lại.
//
// KHÔNG bịa: không trích được thì ghi trang_thai "khong_trich_duoc" + lý do cụ thể.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, resolve } from 'node:path';
import yaml from 'js-yaml';
import {
  cacMa8SoSauChuMaSo, maTrongSo, moTaTuSo, ngayKySo, sha256TrongSo, soHieuThayTrongDau, tyLeTuCoTrongVanBan,
} from './lib/lo-noi-dung-tb.mjs';
import {
  docArg, giaiMaSoHieuTrongVanBan, slugTB,
  tachSoHieu, trichDacTinh, trichDonViDeNghi, trichLyDo, trichMaKetLuan8So, trichTenHang,
} from './lib/tb-tchq.mjs';

const ROOT = resolve(dirname(new URL(import.meta.url).pathname), '..');

/** Chạy lệnh hệ thống; null = không có lệnh trên máy. */
function chay(cmd, argv, { maxBuffer = 64 * 1024 * 1024 } = {}) {
  try {
    // stderr của poppler/tesseract (cảnh báo từng trang) không phải kết quả — không đổ ra màn hình
    return execFileSync(cmd, argv, { encoding: 'utf8', maxBuffer, stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    if (e && e.code === 'ENOENT') return null;
    return e.stdout || '';
  }
}

/** Số trang của PDF (pdfinfo nếu có, không có thì đếm "Trang N/M"). */
export function demTrang(tep) {
  const info = chay('pdfinfo', [tep]);
  if (info) {
    const m = info.match(/^Pages:\s+(\d+)/m);
    if (m) return Number(m[1]);
  }
  const txt = chay('pdftotext', ['-layout', tep, '-']);
  if (!txt) return 0;
  const ds = [...txt.matchAll(/\bTrang\s+\d+\s*\/\s*(\d+)/gi)].map((m) => Number(m[1]));
  return ds.length ? Math.max(...ds) : 0;
}

/** Lấy chữ trong PDF: lớp chữ trước, không có thì OCR từng trang. */
export function layChuTrongPDF(tep, { minChu = 200, dpi = 150, lang = 'vie', psm = 4, boDemChu = null } = {}) {
  const txt = chay('pdftotext', ['-layout', tep, '-']);
  if (txt === null) {
    return { chu: '', cach: 'khong_co_pdftotext', trang: 0, canh_bao_ocr: false, loi: 'máy không có pdftotext (poppler)' };
  }
  if (txt.replace(/\s/g, '').length >= minChu) {
    return { chu: txt, cach: 'pdftotext', trang: demTrang(tep), canh_bao_ocr: false };
  }
  // Bộ đệm chữ OCR: khoá = SHA-256 của PDF + tham số OCR. Chữ thô có tên doanh nghiệp ⇒ thư mục đệm
  // phải nằm NGOÀI repo (không bao giờ commit).
  const tepDem = boDemChu
    ? join(boDemChu, `${createHash('sha256').update(readFileSync(tep)).digest('hex')}.dpi${dpi}.psm${psm}.${lang}.txt`)
    : null;
  if (tepDem && existsSync(tepDem)) {
    return { chu: readFileSync(tepDem, 'utf8'), cach: 'ocr', trang: demTrang(tep), canh_bao_ocr: true, loi: null, tu_bo_dem: true };
  }
  // realpath: trên macOS /tmp là symlink → /private/tmp; leptonica (tesseract) đọc
  // đường dẫn bắt đầu bằng "/tmp/" thì không mở được tệp ảnh.
  const thuMuc = mkdtempSync(join(realpathSync(tmpdir()), 'tb-ocr-'));
  try {
    const tien = join(thuMuc, 'trang');
    const kq = chay('pdftoppm', ['-r', String(dpi), '-png', tep, tien]);
    if (kq === null) {
      return { chu: '', cach: 'khong_co_pdftoppm', trang: 0, canh_bao_ocr: false, loi: 'máy không có pdftoppm (poppler)' };
    }
    const anhs = readdirSync(thuMuc)
      .filter((f) => f.endsWith('.png'))
      .sort((a, b) => Number(a.match(/(\d+)\.png$/)?.[1] || 0) - Number(b.match(/(\d+)\.png$/)?.[1] || 0));
    if (!anhs.length) {
      return { chu: '', cach: 'khong_co_anh', trang: 0, canh_bao_ocr: false, loi: 'pdftoppm không sinh được ảnh trang nào' };
    }
    const trang = [];
    let loi = null;
    for (const anh of anhs) {
      const t = chay('tesseract', [join(thuMuc, anh), 'stdout', '-l', lang, '--psm', String(psm)]);
      if (t === null) { loi = 'máy không có tesseract'; break; }
      trang.push(t);
    }
    const chu = trang.join('\n');
    if (tepDem && !loi) { mkdirSync(boDemChu, { recursive: true }); writeFileSync(tepDem, chu); }
    return { chu, cach: 'ocr', trang: anhs.length, canh_bao_ocr: true, loi };
  } finally {
    rmSync(thuMuc, { recursive: true, force: true });
  }
}

/**
 * Số hiệu TB đọc được trong PDF (danh sách số) + năm ký.
 * Năm lấy ở ngày NGAY SAU dòng "Số:" — nếu lấy ngày đầu tiên trong văn bản thì
 * dễ dính năm của văn bản được dẫn ở phần "Căn cứ" (vd "Luật Hải quan … năm 2014").
 */
export function docSoHieuPDF(chu) {
  const nums = giaiMaSoHieuTrongVanBan(chu);
  const viTriSo = String(chu).search(/Số\s*:?|S[oóòỏõọôồổỗộ]\s*:/i);
  const vung = viTriSo >= 0 ? String(chu).slice(viTriSo, viTriSo + 400) : String(chu).slice(0, 600);
  const nam = (vung.match(/ngày\s+(\d{1,2})\s*tháng\s*(\d{1,2})\s*năm\s*(\d{4})/i) || [])[3];
  return { nums, nam: nam ? Number(nam) : null };
}

/** Số hiệu trong PDF có khớp số hiệu yêu cầu không (chấp nhận nhoè 1–2 số của OCR). */
export function soHieuKhop(numYeuCau, numsTrongPDF) {
  if (!numYeuCau) return null;
  if (!numsTrongPDF || !numsTrongPDF.length) return null;
  if (numsTrongPDF.includes(numYeuCau)) return true;
  const a = String(numYeuCau);
  let coCungDoDai = false;
  for (const n of numsTrongPDF) {
    const b = String(n);
    // khác độ dài → OCR ăn mất chữ số, KHÔNG đủ cơ sở kết luận là văn bản khác
    if (a.length !== b.length) continue;
    coCungDoDai = true;
    let lech = 0;
    for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) lech += 1;
    if (lech <= 1) return true;   // sai 1 chữ số: nhiễu OCR hợp lý
  }
  // cùng độ dài mà khác từ 2 chữ số trở lại → VĂN BẢN KHÁC
  return coCungDoDai ? false : null;
}

/** Rút 5 trường + tự kiểm "không bịa": thiếu gì thì nói rõ, không đoán bừa. */
export function trichTruong(chu) {
  const tenHang = trichTenHang(chu);
  const dacTinh = trichDacTinh(chu);
  const ma = trichMaKetLuan8So(chu);
  const lyDo = trichLyDo(chu);
  const donVi = trichDonViDeNghi(chu);
  const thieu = [];
  if (!ma) thieu.push('không tìm thấy mã kết luận 8 số');
  if (!lyDo) thieu.push('không tìm thấy chuỗi kết luận "thuộc nhóm … mã số …"');
  if (!tenHang && !dacTinh) thieu.push('không tìm thấy tên hàng lẫn đặc tính hàng hóa');
  return {
    ten_hang: tenHang,
    dac_tinh: dacTinh,
    ma_ket_luan_8_so: ma,
    ly_do: lyDo ? lyDo.ly_do : null,
    don_vi_de_nghi: donVi,
    trang_thai: thieu.length ? 'khong_trich_duoc' : 'ok',
    ly_do_khong_trich: thieu.length ? thieu.join('; ') : null,
  };
}

/**
 * Đối chiếu lần đọc PDF với sổ đăng ký (registry/van-ban/<slug>.yaml). null = văn bản chưa vào sổ.
 * Hai lần đọc độc lập (người/agent vào sổ ↔ máy đọc PDF) phải khớp thì tools/dong-goi-lo-tb-tchq.mjs
 * (--vao-noi-dung) mới cho bản ghi vào lô gửi hs-code-api.
 */
export function doiChieuVoiSo({ slug, thuMucSo, chu, sha256, maKetLuan }) {
  const tepSo = slug && thuMucSo ? join(thuMucSo, `${slug}.yaml`) : null;
  if (!tepSo || !existsSync(tepSo)) return null;
  let vb;
  try { vb = yaml.load(readFileSync(tepSo, 'utf8'), { schema: yaml.CORE_SCHEMA }); } catch { return null; }
  if (!vb || typeof vb !== 'object') return null;
  const maSo = maTrongSo(vb);
  const shaSo = sha256TrongSo(vb);
  const so = String(vb.so_hieu || '').split('/')[0];
  const moTa = moTaTuSo(vb).moTa;
  return {
    tep_so: tepSo.startsWith(`${ROOT}/`) ? relative(ROOT, tepSo) : basename(tepSo),
    so_hieu_so: vb.so_hieu || null,
    ngay_ban_hanh_so: vb.ngay_ban_hanh || null,
    ma_trong_so: maSo,
    // mã kết luận máy đọc được có đúng là mã (duy nhất) sổ ghi không; sổ không ghi mã → null
    ma_khop_so: maSo.length ? (maSo.length === 1 && !!maKetLuan && maSo[0] === maKetLuan) : null,
    // tệp PDF này có đúng là tệp người vào sổ đã đối chiếu (SHA-256 ghi ở xac_minh.pham_vi) không
    sha256_khop_so: shaSo ? shaSo === sha256 : null,
    so_hieu_thay_o_dau: soHieuThayTrongDau(chu, so),
    ngay_ky_so: ngayKySo(chu),
    ma_8_so_sau_chu_ma_so: cacMa8SoSauChuMaSo(chu),
    // tỉ lệ từ của mô tả hàng (lấy từ sổ) có mặt trong chữ đọc từ PDF — chống mô tả không có trong văn bản
    ty_le_tu_mo_ta_so: moTa ? Number(tyLeTuCoTrongVanBan(moTa, chu).toFixed(3)) : null,
  };
}

/** Trích 1 TB từ 1 tệp PDF; ghi JSON nếu ghi=true. */
export function trichNoiDung(tep, options = {}) {
  const {
    outDir = join(ROOT, 'data/customs/processed/tb-noi-dung'), soHieu = null, nhomHs = null,
    minChu = 200, dpi = 150, lang = 'vie', psm = 4, ghi = true, chuSan = null, boDemChu = null,
    thuMucSo = join(ROOT, 'registry/van-ban'),
  } = options;
  if (!existsSync(tep)) throw new Error(`không thấy tệp PDF: ${tep}`);
  const bytes = statSync(tep).size;
  const sha256 = createHash('sha256').update(readFileSync(tep)).digest('hex');
  // chuSan: chữ đã đọc sẵn bằng cách khác (vd Google Vision — tools/tb-ocr-google.mjs), cùng dạng
  // kết quả của layChuTrongPDF; có thì không gọi pdftotext/Tesseract nữa.
  const { chu, cach, trang, canh_bao_ocr, loi } = chuSan || layChuTrongPDF(tep, { minChu, dpi, lang, psm, boDemChu });
  const trong = docSoHieuPDF(chu);
  const req = tachSoHieu(soHieu);
  const khop = soHieuKhop(req.num, trong.nums);
  let soHieuDung = soHieu;
  if (!soHieuDung && trong.nums.length) {
    soHieuDung = `${trong.nums[0]}/TB-TCHQ${trong.nam ? `/${trong.nam}` : ''}`;
  }
  const slug = soHieuDung ? slugTB(soHieuDung) : basename(tep).replace(/\.pdf$/i, '');
  const du = trichTruong(chu);
  let trang_thai = du.trang_thai;
  let ly_do_khong_trich = du.ly_do_khong_trich;
  if (khop === false) {
    trang_thai = 'khong_trich_duoc';
    ly_do_khong_trich = `PDF không chứa số hiệu đã yêu cầu (${req.num}; trong PDF đọc được: ${trong.nums.join(', ') || 'không đọc được'})`;
  }
  // Lệch năm KHÔNG loại nội dung: năm trong PDF có thể bị OCR đọc sai, còn số hiệu
  // (mốc nhận diện văn bản) mới là thứ phải khớp. Lệch năm thì ghi cảnh báo.
  const lechNam = !!(req.nam && trong.nam && req.nam !== trong.nam);
  const ket = {
    so_hieu: soHieuDung,
    nhom_hs: nhomHs || null,
    ten_hang: du.ten_hang,
    dac_tinh: du.dac_tinh,
    ma_ket_luan_8_so: du.ma_ket_luan_8_so,
    ly_do: du.ly_do,
    don_vi_de_nghi: du.don_vi_de_nghi,
    trang_thai,
    ly_do_khong_trich,
    canh_bao_ocr: !!canh_bao_ocr,
    nguon: {
      // tệp nằm trong repo thì ghi đường dẫn tương đối (không lộ cấu trúc máy chạy)
      tep: tep.startsWith(`${ROOT}/`) ? relative(ROOT, tep) : tep,
      sha256,
      bytes,
      trang,
      cach_lay_chu: cach,
      ...(cach === 'ocr' ? { ocr: { dpi, psm, lang } } : {}),
      so_hieu_trong_pdf: trong.nums.length ? trong.nums.join(', ') : null,
      so_hieu_khop: khop,
      nam_trong_pdf: trong.nam,
      canh_bao_nam: lechNam,
      loi_he_thong: loi || null,
    },
    trich_xuat_luc: new Date().toISOString(),
  };
  const doiChieu = doiChieuVoiSo({ slug, thuMucSo, chu, sha256, maKetLuan: du.ma_ket_luan_8_so });
  if (doiChieu) ket.doi_chieu_so = doiChieu;
  let tepJson = null;
  if (ghi) {
    mkdirSync(outDir, { recursive: true });
    tepJson = join(outDir, `${slug}.json`);
    writeFileSync(tepJson, `${JSON.stringify(ket, null, 2)}\n`);
  }
  return { ...ket, slug, tepJson };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { gia, duong } = docArg(process.argv.slice(2));
  if (!duong.length) {
    console.error('Cách dùng: node tools/trich-noi-dung-tb.mjs <file.pdf> [--out-dir <dir>] [--so-hieu <số hiệu>] [--nhom <hs4>] [--dpi 300] [--bo-dem-chu <thư mục ngoài repo>]');
    process.exit(2);
  }
  const kq = trichNoiDung(resolve(duong[0]), {
    outDir: resolve(gia['out-dir'] || join(ROOT, 'data/customs/processed/tb-noi-dung')),
    soHieu: gia['so-hieu'] || null,
    nhomHs: gia.nhom || null,
    minChu: Number(gia['min-chu'] || 200),
    dpi: Number(gia.dpi || 150),
    lang: gia.lang || 'vie',
    psm: Number(gia.psm || 4),
    boDemChu: gia['bo-dem-chu'] ? resolve(gia['bo-dem-chu']) : null,
  });
  console.log(`${kq.so_hieu || basename(duong[0])} → ${kq.trang_thai}${kq.canh_bao_ocr ? ' (OCR)' : ''} · ${kq.tepJson}`);
  if (kq.trang_thai !== 'ok') console.log(`  lý do: ${kq.ly_do_khong_trich}`);
  process.exit(kq.trang_thai === 'ok' ? 0 : 1);
}
