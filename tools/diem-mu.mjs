#!/usr/bin/env node
// Phát hiện điểm mù của thư viện: thứ đang thiếu, đang mâu thuẫn, đang dựa vào nguồn yếu.
// Không gọi AI, không cần mạng. Kết quả là danh sách việc cụ thể cho người và agent.
//   node tools/diem-mu.mjs            → ghi bao-cao/diem-mu.md + bao-cao/diem-mu.json
//   node tools/diem-mu.mjs --stdout   → in markdown ra màn hình (dùng làm nội dung issue)
// Có nhu-cau/hs-code-api.json (tools/nhu-cau.mjs) thì xếp thêm việc theo số mã HS chịu ảnh hưởng.
// Có nhu-cau/hang-that.json thì thêm mã HS của hàng thật chưa bảng KTCN 2026 nào phủ.
// Có nhu-cau/bieu-thue-van-ban.json thì thêm văn bản biểu thuế XNK Tổng cục nêu mà sổ chưa có / đã hết hiệu lực.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import yaml from 'js-yaml';
import { napSo, khoa, boDau, bacNguon, chuanCanh, dungDoThi, homNay, ROOT, QUAN_HE_LAM_MAT_HIEU_LUC } from './lib/registry.mjs';
import { napDanhMuc, kiemDinhDang, doiChieu, docBieuThue, laVanBanDanhMuc, docAnhXaAhtn } from './lib/danh-muc.mjs';
import { laDieuRac, timVanBanTheoSlug } from './lib/dieu-khoan-dist.mjs';

const MUC = { CAO: 'Cao', VUA: 'Vừa', THAP: 'Thấp' };
// Số hiệu văn bản trong chữ: 28/2026/TT-BCT, 08/2015/NĐ-CP, 1182/QĐ-BCT, 54/2014/QH13
export const RE_SO_HIEU = /\b\d{1,4}\/(?:\d{4}\/)?(?:TT|NĐ|ND|QĐ|QD|NQ|TTLT|CT)-[A-ZĐa-z]+(?:-[A-ZĐ]+)?\b|\b\d{1,3}\/\d{4}\/QH\d{2}\b/g;
const NHANH_COT_LOI_WIKI = new Set(['hai-quan', 'thue', 'xuat-xu-fta', 'quan-ly-ngoai-thuong', 'kiem-tra-chuyen-nganh', 'xu-phat']);
const RE_LICH_SU_WIKI = /hết hiệu lực|bị thay|bị bãi bỏ|bãi bỏ bởi|thay thế bởi|tiền thân|trước đây|lịch sử|tạm ngưng|không còn áp dụng/i;
const RE_CHUYEN_TIEP_HD = /chuyển tiếp|hiệu lực độc lập|giữ hiệu lực|tiếp tục có hiệu lực|tiếp tục áp dụng/i;
const RE_NGU_CANH_LICH_SU_QA = /(hết(?:\s|\*|_|`)*hiệu lực|hết(?:\s|\*|_|`)*hl|có hiệu lực đến|hết hạn|đã ngưng|ngưng hiệu lực|bị thay|thay(?:\s|\*|_|`)*thế|bị bãi bỏ|bãi bỏ|tiền thân|trước đây|trước đó|từng áp dụng|trước\s+\d{1,2}\/\d{1,2}\/\d{4}|lịch sử|tạm ngưng|không còn|đã hết|cũ|chuyển tiếp|đã thay|thay cho|đừng dẫn|không dẫn|hết từ|\bthay\b|HET_HIEU_LUC)/i;
const RE_DA_XAC_NHAN_HET_HL_QA = /(hết(?:\s|\*|_|`)*hiệu lực|HET_HIEU_LUC|đã bị bãi bỏ|bị bãi bỏ)/i;
const RE_NGU_CANH_CHUA_CAP_NHAT_QA = /(sắp thay|sắp đổi|chưa xác minh)/i;
const RE_NGU_CANH_CHUA_HIEU_LUC_QA = /(chưa có hiệu lực|CHUA_CO_HIEU_LUC)/i;
const RE_MUC_NGUYEN_VAN_NGUON_QA = /^##\s*(Toàn văn|Toan van|Nguyên văn|Nguyen van|Nội dung|Noi dung|Key claims|Căn cứ pháp lý|Can cu phap ly|Điều\s+\d+|Phụ lục|Evidence)\b/i;
const HAU_TO_DOC_HIEU_QA = ['-body-ocr', '-ocr-body', '-toanvan', '-body', '-ocr', '-tiep'];

/** Thông báo kết quả phân loại / xác định trước cá biệt (TB-TCHQ, TB-CHQ). */
export const laTbTchq = (d) => d.loai === 'THONG_BAO' && /TB-(?:TCHQ|CHQ)/i.test(String(d.so_hieu || ''));

function quetWikiMuc(root, dirs = ['summary', 'concepts']) {
  const out = [];
  for (const sub of dirs) {
    const dir = join(root, 'wiki', sub);
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir).sort()) {
      const fp = join(dir, f);
      if (statSync(fp).isFile() && f.endsWith('.md')) out.push(fp);
    }
  }
  return out;
}

function kiemTraWikiHetHieuLuc({ root, theoKhoa, nguoc, add }) {
  const daPhat = new Set();
  for (const f of quetWikiMuc(root, ['summary', 'concepts'])) {
    const raw = readFileSync(f, 'utf8');
    const body = raw.replace(/^---[\s\S]*?\r?\n---\s*(?:\r?\n|$)/, '');
    const tapTrang = new Set((body.match(RE_SO_HIEU) || []).map(khoa));
    const rel = relative(root, f).replace(/\\/g, '/');
    const lines = body.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      for (const m of line.match(RE_SO_HIEU) || []) {
        const d = theoKhoa(m);
        if (!d || d.tinh_trang !== 'HET_HIEU_LUC' || laTbTchq(d)) continue;
        const k = khoa(d.so_hieu);
        const dedupeKey = `${rel}\0${k}`;
        if (daPhat.has(dedupeKey)) continue;
        const ng = nguoc.get(k) || {};
        const thayBoi = [...(ng.bi_thay_the_boi || []), ...(ng.bi_bai_bo_boi || [])];
        const daCoThay = thayBoi.some((e) => {
          const src = theoKhoa(e.tu);
          return [e.tu, ...(src?.so_hieu_khac || [])].some((s) => tapTrang.has(khoa(s)));
        });
        if (daCoThay || RE_LICH_SU_WIKI.test(line)) continue;
        daPhat.add(dedupeKey);
        const thayList = [...new Set((ng.bi_thay_the_boi || []).map((e) => e.tu))];
        const baiList = [...new Set((ng.bi_bai_bo_boi || []).map((e) => e.tu))];
        const thayText = [
          thayList.length ? `thay thế bởi ${thayList.join(', ')}` : '',
          baiList.length ? `bãi bỏ bởi ${baiList.join(', ')}` : '',
        ].filter(Boolean).join('; ');
        add(
          'WIKI_DAN_VB_HET_HIEU_LUC',
          MUC.VUA,
          `${rel}: dẫn ${d.so_hieu} đã hết hiệu lực${thayText ? ` (${thayText})` : ''}`,
          d.so_hieu,
          `Dòng ${i + 1} của ${rel} dẫn ${d.so_hieu} (HET_HIEU_LUC${d.het_hieu_luc_tu ? ` từ ${d.het_hieu_luc_tu}` : ''})${thayText ? ` — ${thayText}` : ''}. Cập nhật sang văn bản thay thế hoặc ghi rõ ngữ cảnh lịch sử.`,
          'doc-hieu',
        );
      }
    }
  }
}

function cong(ngay, soNgay) {
  const d = new Date(`${ngay}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + soNgay);
  return d.toISOString().slice(0, 10);
}

function quetWiki(root) {
  const dir = join(root, 'wiki');
  const out = [];
  const walk = (p) => {
    if (!existsSync(p)) return;
    for (const f of readdirSync(p)) {
      const fp = join(p, f);
      if (statSync(fp).isDirectory()) { if (f !== 'graph') walk(fp); } else if (f.endsWith('.md')) out.push(fp);
    }
  };
  walk(dir);
  return out;
}

/** Đọc nhu cầu của ứng dụng đang dùng sổ (null nếu chưa có). */
export function docNhuCau(root = ROOT) {
  const p = join(root, 'nhu-cau', 'hs-code-api.json');
  if (!existsSync(p)) return null;
  try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; }
}

/** Đọc văn bản mà biểu thuế XNK Tổng cục nêu (nhu-cau/bieu-thue-van-ban.json — hs-code-api skill bieu-thue-xnk). null nếu chưa có. */
export function docVanBanBieuThue(root = ROOT) {
  const p = join(root, 'nhu-cau', 'bieu-thue-van-ban.json');
  if (!existsSync(p)) return null;
  try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; }
}

/** Đọc nhu cầu từ hàng thật (nhu-cau/hang-that.json — hs-code-api /api/demand). null nếu chưa có. */
export function docHangThat(root = ROOT) {
  const p = join(root, 'nhu-cau', 'hang-that.json');
  if (!existsSync(p)) return null;
  try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; }
}

/** Đọc danh sách chủ đề khách hỏi nhưng kho chưa phủ (nhu-cau/chu-de-thieu.json). null nếu chưa có. */
export function docChuDeThieu(root = ROOT) {
  const p = join(root, 'nhu-cau', 'chu-de-thieu.json');
  if (!existsSync(p)) return null;
  try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; }
}

function tonTaiTrongBieuThue(bt, maHs) {
  if (!bt?.la || !maHs) return false;
  if (bt.la.has(maHs)) return true;
  for (const k of bt.la) {
    if (k.startsWith(maHs)) return true;
  }
  return false;
}

function kiemTraChatLuongDocHieu({ root, so, add }) {
  const dhDir = join(root, 'data', 'doc-hieu');
  if (!existsSync(dhDir)) return;
  const bySlug = new Map(so.vanBan.map((d) => [d._slug, d]));
  const files = readdirSync(dhDir).filter((f) => f.endsWith('.dieu.jsonl')).sort();
  for (const f of files) {
    const rawSlug = f.replace(/\.dieu\.jsonl$/, '');
    const { d, slug } = timVanBanTheoSlug(rawSlug, so, bySlug);
    const mucTieu = d?.so_hieu || slug;
    const nhanVb = d ? `${d.so_hieu} (data/doc-hieu/${f})` : `data/doc-hieu/${f}`;
    const raw = readFileSync(join(dhDir, f), 'utf8');
    let soRac = 0;
    let soMaHs = 0;
    let soHopLe = 0;
    let soThieuNghiaVu = 0;
    let soDieuThuc = 0;
    let soDieuThucThieuNv = 0;
    for (const line of raw.split(/\r?\n/)) {
      const s = line.trim();
      if (!s) continue;
      let rec;
      try {
        rec = JSON.parse(s);
      } catch {
        continue;
      }
      if (!rec || typeof rec !== 'object' || Array.isArray(rec)) continue;
      if (laDieuRac(rec.dieu)) {
        soRac += 1;
        continue;
      }
      const dieuStr = String(rec.dieu || '').trim();
      if (/^\d{2}\.\d{2}\b|^\d{4}\.\d{2}\b/.test(dieuStr)) {
        soMaHs += 1;
        continue;
      }
      soHopLe += 1;
      const nv = Array.isArray(rec.nghia_vu_xnk)
        ? rec.nghia_vu_xnk.map(String).filter((x) => x.trim())
        : [];
      if (!nv.length) soThieuNghiaVu += 1;
      if (/^Điều\s+\d+/i.test(dieuStr)) {
        soDieuThuc += 1;
        if (!nv.length) soDieuThucThieuNv += 1;
      }
    }
    if (soRac > 0) {
      add(
        'DOC_HIEU_DIEU_RAC',
        MUC.THAP,
        `${nhanVb}: có ${soRac} dòng điều rác / placeholder`,
        mucTieu,
        `Rà lại data/doc-hieu/${f}: loại bỏ ${soRac} dòng không có số điều thực (dieu rỗng / "-" / placeholder) hoặc trích lại phần điều khoản.`,
        'doc-hieu',
      );
    }
    // Với tệp tách biểu thuế/chú giải HS (≥50% dòng là mã HS), chỉ đánh giá thiếu nghĩa vụ trên các dòng "Điều N" thực sự.
    const laBangBieuThue = soMaHs > 0 && soMaHs >= soHopLe;
    const mauSo = laBangBieuThue ? soDieuThuc : soHopLe;
    const tuSo = laBangBieuThue ? soDieuThucThieuNv : soThieuNghiaVu;
    if (mauSo > 0 && tuSo * 2 >= mauSo) {
      const tyLe = Math.round((tuSo * 100) / mauSo);
      add(
        'DOC_HIEU_THIEU_NGHIA_VU',
        MUC.THAP,
        `${nhanVb}: ${tuSo}/${mauSo} (${tyLe}%) điều hợp lệ trống nghia_vu_xnk`,
        mucTieu,
        `Soát tay data/doc-hieu/${f}: ${tuSo}/${mauSo} điều hợp lệ đang để trống nghia_vu_xnk (≥50%), bổ sung nghĩa vụ XNK nếu điều có tác động.`,
        'doc-hieu',
      );
    }
  }
}

/**
 * Kết luận đối chiếu của người (doi-chieu/hang-that.csv: ma_hs,ket_luan,can_cu,ngay,ghi_chu) —
 * mã đã đối chiếu KHÔNG thuộc diện (hoặc đã xử lý) thì không đưa lại vào điểm mù.
 */
export function docDoiChieu(root = ROOT) {
  const p = join(root, 'doi-chieu', 'hang-that.csv');
  if (!existsSync(p)) return new Map();
  const lines = readFileSync(p, 'utf8').split(/\r?\n/).filter((l) => l.trim() && !l.startsWith('#'));
  const head = (lines.shift() || '').split(',').map((h) => h.trim());
  const iMa = head.indexOf('ma_hs');
  const iKl = head.indexOf('ket_luan');
  const out = new Map();
  for (const l of lines) {
    const c = l.split(',');
    const ma = (c[iMa] || '').trim();
    if (/^\d{4,8}$/.test(ma)) out.set(ma, (c[iKl] || '').trim());
  }
  return out;
}

/** Văn bản danh mục thuộc khung KTCN 2026 (nhánh kiểm tra chuyên ngành, hiệu lực từ 01/7/2026). */
const laKtcn2026 = (d) => (d.nhanh || []).some((n) => n.startsWith('kiem-tra-chuyen-nganh')) && String(d.hieu_luc_tu || '') >= '2026-07-01';

export function timDiemMu(so, { today = homNay(), root = ROOT, nhuCau = docNhuCau(root), bieuThue = docBieuThue(root), hangThat = docHangThat(root), ketLuan = docDoiChieu(root), vanBanBieuThue = docVanBanBieuThue(root), chuDeThieu = docChuDeThieu(root), mappingAhtn = docAnhXaAhtn(root), boQuaEvalQa = false } = {}) {
  const ds = [];
  // trongSo: xếp trong cùng nhóm (vd số mã HS chịu ảnh hưởng) — lớn trước.
  const add = (ma, muc, tieuDe, muc_tieu, viec, luong, trongSo = 0) => ds.push({ ma, muc, tieuDe, muc_tieu, viec, luong, trongSo });
  const { nguoc, thieu } = dungDoThi(so);
  const theoKhoa = (s) => so.theoKhoa.get(khoa(s))?.[0];

  // D0 — nguồn tham chiếu pháp lý cốt lõi theo TT 85/2026/TT-BTC Điều 6.1
  // (a) Chú giải chi tiết HS WCO  → chỉ dùng tax.json + wco-hs-international.csv thay thế
  // (b) Tuyển tập ý kiến WCO      → chưa có (trả phí) — hs-code-api mua bản quyền WCO Bookshop, xử lý nội bộ (xem xac_minh.nguon_rieng_tu trên TT 85/2026)
  // (c) Chú giải bổ sung AHTN SEN  → chưa có (cần đăng ký ATR) — hs-code-api đã có SEN 2022 (395 mục / 683 mã), không cần nạp vào kho công khai
  // Bỏ qua điểm mù khi VB tham chiếu (TT 85/2026) đã ghi nguon_rieng_tu có key tương ứng.
  const ahtnPath = join(root, 'raw', 'download', 'asean.org', 'ahtn-2022.pdf');
  const wcoCompendiumPath = join(root, 'raw', 'download', 'wco.org', 'compendium-classification-opinions.pdf');
  const coNguonRiengTu = (key) => {
    const tt85 = so.vanBan.find((d) => khoa(d.so_hieu) === '85/2026/TT-BTC');
    return !!tt85?.xac_minh?.nguon_rieng_tu?.[key];
  };
  if (!existsSync(ahtnPath) && !coNguonRiengTu('ahtn_sen')) {
    add('THIEU_NGUON_AHTN', MUC.CAO,
      'AHTN 2022 (ASEAN Harmonized Tariff Nomenclature): chưa có toàn văn trong raw/download/asean.org/ — TT 85/2026/TT-BTC Điều 6.1(c) yêu cầu dùng SEN (Chú giải bổ sung) AHTN khi không xác định được mã. Hiện dùng tạm tax.json (mã 8 số VN = AHTN 8 số) thay thế.',
      'AHTN-2022',
      'Sếp chỉ định: (a) mua bản PDF chính thức, (b) screenshot từ atr.asean.org bằng session browser, (c) chấp nhận dùng tax.json làm nguồn tạm thời, hoặc (d) ghi xac_minh.nguon_rieng_tu.ahtn_sen trên TT 85/2026 để báo nguồn do hs-code-api giữ riêng.',
      'truy-vet-nguon');
  }
  if (!existsSync(wcoCompendiumPath) && !coNguonRiengTu('wco_compendium')) {
    add('THIEU_NGUON_WCO_COMPENDIUM', MUC.CAO,
      'WCO Compendium of Classification Opinions: chưa có toàn văn trong raw/download/wco.org/ — TT 85/2026/TT-BTC Điều 6.1(b) yêu cầu dùng Tuyển tập ý kiến WCO làm nguồn ưu tiên thứ 2. Bản chính thức bán qua WCO Bookshop (~500 EUR). Hiện dùng tạm TB-TCHQ VN (LV=313) làm "Compendium VN" thay thế.',
      'WCO-COMPENDIUM',
      'Sếp chỉ định: (a) mua bản chính thức, (b) tải từng Classification Opinion mới nhất từ wcoomd.org (~50 opinions/session, 2 session/năm), (c) chấp nhận dùng TB-TCHQ thay thế, hoặc (d) ghi xac_minh.nguon_rieng_tu.wco_compendium trên TT 85/2026 để báo nguồn do hs-code-api mua và giữ riêng.',
      'truy-vet-nguon');
  }

  // D1 — văn bản được nhắc trong quan hệ nhưng chưa có trong sổ
  for (const t of thieu.values()) {
    add('THIEU_VAN_BAN', MUC.CAO, `Chưa có trong sổ: ${t.so_hieu}`, t.so_hieu,
      `Tạo registry/van-ban/ cho ${t.so_hieu} (được nhắc bởi ${t.nhacBoi.join(', ')}). Dùng: node tools/them-van-ban.mjs "${t.so_hieu}"`, 'he-thong-hoa');
  }

  for (const d of so.vanBan) {
    const nguon = d.nguon || [];
    const coA = nguon.some((n) => bacNguon(n.url, so.nguon) === 'A');
    const ng = nguoc.get(khoa(d.so_hieu)) || {};

    // D4 — mâu thuẫn hiệu lực: còn ghi CON_HIEU_LUC nhưng đã bị thay/bãi bỏ toàn bộ bởi văn bản đang có hiệu lực
    if (d.tinh_trang === 'CON_HIEU_LUC') {
      for (const ten of ['bi_thay_the_boi', 'bi_bai_bo_boi']) {
        for (const e of ng[ten] || []) {
          if (e.pham_vi) continue;
          const src = theoKhoa(e.tu);
          if (!src || !['CON_HIEU_LUC', 'HET_HIEU_LUC_MOT_PHAN'].includes(src.tinh_trang)) continue;
          const tu = e.tu_ngay || src.hieu_luc_tu;
          if (tu && tu > today) continue;
          add('MAU_THUAN_HIEU_LUC', MUC.CAO, `${d.so_hieu} còn ghi "còn hiệu lực" nhưng ${ten === 'bi_thay_the_boi' ? 'đã bị thay bởi' : 'đã bị bãi bỏ bởi'} ${e.tu}`, d.so_hieu,
            `Đối chiếu nguồn A rồi sửa tinh_trang/het_hieu_luc_tu trong ${d._file}, hoặc sửa quan hệ ở văn bản ${e.tu} nếu sai.`, 'hieu-luc');
        }
      }
    }

    // D5 — sắp hết / sắp có hiệu lực (60 ngày)
    if (d.het_hieu_luc_tu && d.het_hieu_luc_tu > today && d.het_hieu_luc_tu <= cong(today, 60)) {
      add('SAP_HET_HIEU_LUC', MUC.CAO, `${d.so_hieu} hết hiệu lực ngày ${d.het_hieu_luc_tu}`, d.so_hieu,
        `Tới ngày thì chuyển tinh_trang; rà mọi trang wiki và văn bản đang dẫn chiếu ${d.so_hieu}.`, 'hieu-luc');
    }
    if (d.tinh_trang === 'CHUA_CO_HIEU_LUC' && d.hieu_luc_tu && d.hieu_luc_tu <= cong(today, 60)) {
      add('SAP_CO_HIEU_LUC', MUC.VUA, `${d.so_hieu} có hiệu lực ngày ${d.hieu_luc_tu}`, d.so_hieu,
        `Tới ngày thì chuyển CON_HIEU_LUC; nạp toàn văn và tóm tắt vào wiki trước ngày hiệu lực.`, 'doc-hieu');
    }
    if (d.tinh_trang === 'CHUA_CO_HIEU_LUC' && d.hieu_luc_tu && d.hieu_luc_tu <= today) {
      add('MAU_THUAN_HIEU_LUC', MUC.CAO, `${d.so_hieu} ghi "chưa có hiệu lực" nhưng ngày hiệu lực ${d.hieu_luc_tu} đã qua`, d.so_hieu,
        `Chuyển tinh_trang sang CON_HIEU_LUC sau khi đối chiếu.`, 'hieu-luc');
    }

    // D6 — hướng dẫn mồ côi: văn bản còn hiệu lực nhưng mọi văn bản nó hướng dẫn đã hết hiệu lực
    const hd = (d.quan_he?.huong_dan || []).map(chuanCanh).filter(Boolean);
    let daMoCoi = false;
    if (d.tinh_trang === 'CON_HIEU_LUC' && hd.length) {
      const goc = hd.map((c) => theoKhoa(c.so_hieu)).filter(Boolean);
      daMoCoi = goc.length === hd.length && goc.every((g) => g.tinh_trang === 'HET_HIEU_LUC');
      if (daMoCoi) {
        add('HUONG_DAN_MO_COI', MUC.CAO, `${d.so_hieu} hướng dẫn văn bản đã hết hiệu lực (${hd.map((c) => c.so_hieu).join(', ')})`, d.so_hieu,
          'Kiểm tra văn bản này còn được áp dụng không (thường hết hiệu lực theo văn bản gốc), hoặc đã có văn bản hướng dẫn mới.', 'hieu-luc');
      }
    }
    // D6b — DAN_CHIEU_VB_HET_HIEU_LUC: văn bản còn hiệu lực (bỏ qua TB-TCHQ và đã chặn) dẫn văn bản căn cứ đã hết hiệu lực trong huong_dan
    if (d.tinh_trang === 'CON_HIEU_LUC' && hd.length && !daMoCoi && !laTbTchq(d) && !d.xac_minh?.chan?.ma) {
      const ghiChuText = `${d.xac_minh?.pham_vi || ''} ${d.ghi_chu || ''}`;
      if (!RE_CHUYEN_TIEP_HD.test(ghiChuText)) {
        const hdKeys = new Set(hd.map((c) => khoa(c.so_hieu)));
        const daThayKey = new Set();
        const hetChuaXuLy = [];
        for (const c of hd) {
          const target = theoKhoa(c.so_hieu);
          if (!target || target.tinh_trang !== 'HET_HIEU_LUC') continue;
          const tk = khoa(target.so_hieu);
          if (daThayKey.has(tk)) continue;
          daThayKey.add(tk);
          const ngTarget = nguoc.get(tk) || {};
          const thayBoi = [...(ngTarget.bi_thay_the_boi || []), ...(ngTarget.bi_bai_bo_boi || [])];
          const daCoCanCuMoi = thayBoi.some((e) => {
            const src = theoKhoa(e.tu);
            if (!src || src.tinh_trang === 'HET_HIEU_LUC') return false;
            return [e.tu, ...(src.so_hieu_khac || [])].some((s) => hdKeys.has(khoa(s)));
          });
          if (!daCoCanCuMoi) hetChuaXuLy.push({ target, thayBoi });
        }
        if (hetChuaXuLy.length) {
          const dsGoc = hetChuaXuLy.map((x) => x.target.so_hieu);
          const chiTiet = hetChuaXuLy.map(({ target, thayBoi }) => {
            const dsThay = [...new Set(thayBoi.map((e) => e.tu))];
            return dsThay.length ? `${target.so_hieu} (thay/bãi bởi ${dsThay.join(', ')})` : `${target.so_hieu} (HET_HIEU_LUC)`;
          });
          add(
            'DAN_CHIEU_VB_HET_HIEU_LUC',
            MUC.VUA,
            `${d.so_hieu} còn hiệu lực nhưng huong_dan dẫn văn bản đã hết hiệu lực (${dsGoc.join(', ')})`,
            d.so_hieu,
            `Đối chiếu hiệu lực áp dụng của ${d.so_hieu}: quan_he.huong_dan đang dẫn ${chiTiet.join('; ')}. Nếu tiếp tục áp dụng theo quy định chuyển tiếp/hiệu lực độc lập, bổ sung văn bản căn cứ mới vào quan_he.huong_dan hoặc ghi xác nhận chuyển tiếp vào xac_minh.pham_vi / ghi_chu trong ${d._file}.`,
            'hieu-luc',
          );
        }
      }
    }
    // D15 — văn bản quy phạm pháp luật (VBQPPL) bị sửa đổi ≥3 lần mà chưa có văn bản hợp nhất (VBHN)
    const laVbqppl = ['HIEN_PHAP', 'LUAT', 'PHAP_LENH', 'NGHI_QUYET', 'NGHI_DINH', 'THONG_TU', 'THONG_TU_LIEN_TICH'].includes(d.loai)
      || (d.loai === 'QUYET_DINH' && /\/\d{4}\/Q[ĐD]-/i.test(d.so_hieu || ''));
    const soLanSua = (ng.bi_sua_doi_boi || []).length;
    if (laVbqppl && soLanSua >= 3) {
      const kd = khoa(d.so_hieu);
      const laVbhnCuaD = (x) => {
        if (x === d) return false;
        // Cách 1: VB có số hiệu dạng <gốc>-VBHN hoặc <gốc>/VBHN → match theo prefix
        const xK = khoa(x.so_hieu || '');
        if (xK.startsWith(kd + '-VBHN') || xK.startsWith(kd + '/VBHN')) return true;
        // Cách 2: VB có `ten` chứa "VBHN"/"hợp nhất" + có quan hệ trỏ về d
        const laVbhn = /VBHN|hợp nhất/i.test(x.ten || '');
        if (!laVbhn) return false;
        const hn = (x.quan_he?.hop_nhat || []).map(chuanCanh).filter(Boolean);
        const ts = (x.quan_he?.thay_the || []).map(chuanCanh).filter(Boolean);
        return hn.some((c) => khoa(c.so_hieu) === kd) || ts.some((c) => khoa(c.so_hieu) === kd);
      };
      const daCoVbhn = so.vanBan.some(laVbhnCuaD);
      if (!daCoVbhn) {
        add('THIEU_VBHN', soLanSua >= 5 ? MUC.CAO : MUC.VUA, `${d.so_hieu} đã bị sửa đổi ${soLanSua} lần nhưng chưa có văn bản hợp nhất`, d.so_hieu,
          `Tìm văn bản hợp nhất (VBHN) của ${d.so_hieu} trên vanban.chinhphu.vn; nếu có, thêm vào sổ kèm quan_he.hop_nhat trỏ về ${d.so_hieu}.`, 'nap-lam-sach');
      }
    }

    // D2 — không có nguồn bậc A (tách tầng TB-TCHQ cá biệt vs VBQPPL)
    if (!coA) {
      if (laTbTchq(d)) {
        add('TB_TCHQ_KHONG_NGUON_A', MUC.THAP,
          `${d.so_hieu}: TB-TCHQ chưa có nguồn chính thống${d.xac_minh?.muc === 'NGUON_THU_CAP' ? ' (đang dựa vào nguồn thứ cấp)' : ''}`,
          d.so_hieu,
          'Tìm thông báo phân loại trên customs.gov.vn, thêm vào nguon, ghi truy_cap.', 'tb-tchq');
      } else {
        const nang = !d.xac_minh?.chan?.ma && ((d.trich_dan_trong_bieu_thue || 0) >= 50 || d.tinh_trang === 'CON_HIEU_LUC');
        add('KHONG_NGUON_A', nang ? MUC.VUA : MUC.THAP, `${d.so_hieu}: chưa có nguồn chính thống${d.xac_minh?.muc === 'NGUON_THU_CAP' ? ' (đang dựa vào nguồn thứ cấp)' : ''}`, d.so_hieu,
          'Tìm trang văn bản trên congbao.chinhphu.vn / vanban.chinhphu.vn / vbpl.vn, thêm vào nguon, ghi truy_cap.', 'truy-vet-nguon');
      }
    }
    // D13 — cảnh báo nguồn
    if (d.xac_minh?.canh_bao) add('CANH_BAO_NGUON', MUC.CAO, `${d.so_hieu}: ${d.xac_minh.canh_bao}`, d.so_hieu, 'Xác minh với cơ quan ban hành hoặc Công báo.', 'truy-vet-nguon');

    // D3 — hiệu lực chưa đối chiếu nguồn A (tách tầng TB-TCHQ cá biệt vs VBQPPL)
    if (!d.xac_minh?.hieu_luc_da_doi_chieu) {
      if (laTbTchq(d)) {
        add('TB_TCHQ_CHUA_DOI_CHIEU', MUC.THAP,
          `${d.so_hieu}: TB-TCHQ tình trạng "${d.tinh_trang}" chưa đối chiếu nguồn A`, d.so_hieu,
          'Đối chiếu thông báo trên customs.gov.vn hoặc hồ sơ nguồn, đặt xac_minh.hieu_luc_da_doi_chieu: true + ngay + boi.', 'tb-tchq');
      } else {
        add('HIEU_LUC_CHUA_DOI_CHIEU', !d.xac_minh?.chan?.ma && (d.trich_dan_trong_bieu_thue || 0) >= 100 ? MUC.VUA : MUC.THAP,
          `${d.so_hieu}: tình trạng "${d.tinh_trang}" chưa đối chiếu nguồn A`, d.so_hieu,
          'Mở trang văn bản nguồn A, xem lược đồ hiệu lực, đặt xac_minh.hieu_luc_da_doi_chieu: true + ngay + boi.', 'hieu-luc');
      }
    }
    // D12 — xác minh cũ
    if (d.xac_minh?.ngay && d.xac_minh.ngay < cong(today, -180) && d.tinh_trang === 'CON_HIEU_LUC') {
      add('XAC_MINH_CU', MUC.THAP, `${d.so_hieu}: lần đối chiếu cuối ${d.xac_minh.ngay}`, d.so_hieu, 'Đối chiếu lại hiệu lực.', 'hieu-luc');
    }
    // D9 — chưa có toàn văn
    if (!d.toan_van && d.tinh_trang !== 'HET_HIEU_LUC' && !d.xac_minh?.chan?.ma) {
      add('KHONG_TOAN_VAN', (d.trich_dan_trong_bieu_thue || 0) >= 100 || d.loai === 'LUAT' ? MUC.VUA : MUC.THAP,
        `${d.so_hieu}: chưa có toàn văn trong raw/`, d.so_hieu, `node tools/nap.mjs <url PDF/HTML nguồn A> --so-hieu "${d.so_hieu}" --ghi`, 'nap-lam-sach');
    }
    // D10 — văn bản khung
    if (/^\(chưa có tiêu đề\)/.test(d.ten || '') && !d.xac_minh?.chan?.ma) add('VAN_BAN_KHUNG', MUC.VUA, `${d.so_hieu}: chưa có tiêu đề, ngày, nguồn`, d.so_hieu, 'Bổ sung ten, ngay_ban_hanh, hieu_luc_tu, nguon.', 'he-thong-hoa');
    // D8 — chưa xếp vào cây
    if ((d.nhanh || []).includes('chua-phan-loai')) add('CHUA_PHAN_LOAI', MUC.THAP, `${d.so_hieu}: chưa xếp vào cây`, d.so_hieu, 'Chọn nút phù hợp trong registry/cay-xnk.yaml; thiếu nút thì đề xuất nút mới.', 'cay-du-lieu');
    // D14 — cơ quan đã sáp nhập nhưng văn bản còn hiệu lực (bỏ qua TB-TCHQ cá biệt)
    const cq = so.coQuan.find((c) => c.ky_hieu === d.co_quan);
    if (!laTbTchq(d) && cq?.sap_nhap_vao && d.tinh_trang === 'CON_HIEU_LUC') {
      add('CO_QUAN_DA_SAP_NHAP', MUC.THAP, `${d.so_hieu} (${cq.ten}) còn ghi hiệu lực — cơ quan đã sáp nhập vào ${cq.sap_nhap_vao}`, d.so_hieu,
        `Kiểm tra ${cq.sap_nhap_vao} đã ban hành văn bản thay thế chưa.`, 'do-tham');
    }

    // D17 — văn bản nền tảng đã có toàn văn nhưng chưa có trang wiki/sources/<slug>.md
    const thuocNhanhCotLoi = (d.nhanh || []).some((n) => NHANH_COT_LOI_WIKI.has(String(n).split('/')[0]));
    const laNenTang = ((d.loai === 'LUAT' || d.loai === 'NGHI_DINH') && thuocNhanhCotLoi)
      || (d.trich_dan_trong_bieu_thue || 0) >= 100;
    if (d.tinh_trang === 'CON_HIEU_LUC' && d.toan_van && laNenTang && !existsSync(join(root, 'wiki', 'sources', `${d._slug}.md`))) {
      add('WIKI_CHUA_CO_VB_NEN_TANG', MUC.VUA,
        `${d.so_hieu}: văn bản nền tảng chưa có trang wiki/sources/${d._slug}.md`, d.so_hieu,
        `Đã có toàn văn (${d.toan_van}) nhưng chưa có wiki/sources/${d._slug}.md. Tóm tắt và nạp vào wiki/sources/ theo wiki/chuan-mau-wiki-source.md.`,
        'doc-hieu', d.trich_dan_trong_bieu_thue || 0);
    }
  }

  // D7 — nút cây trống / thiếu loại văn bản cần có
  const theoNut = new Map();
  for (const d of so.vanBan) for (const n of d.nhanh || []) {
    for (const p of so.nutCay.filter((x) => n === x.path || n.startsWith(`${x.path}/`))) {
      if (!theoNut.has(p.path)) theoNut.set(p.path, []);
      theoNut.get(p.path).push(d);
    }
  }
  for (const n of so.nutCay) {
    if (n.id === 'chua-phan-loai') continue;
    const docs = (theoNut.get(n.path) || []).filter(
      (d) => !laTbTchq(d) && (d.tinh_trang === 'CON_HIEU_LUC' || d.tinh_trang === 'HET_HIEU_LUC_MOT_PHAN'),
    );
    if (!docs.length) add('NUT_CAY_TRONG', n.soCon ? MUC.VUA : MUC.CAO, `Nhánh "${n.ten}" (${n.path}) chưa có văn bản còn hiệu lực`, n.path,
      'Do thám và thêm các văn bản thuộc nhánh này.', 'do-tham');
    for (const loai of n.can_co || []) {
      if (!docs.some((d) => d.loai === loai)) add('NUT_THIEU_LOAI', MUC.CAO, `Nhánh "${n.ten}" thiếu ${loai} còn hiệu lực`, n.path, `Tìm ${loai} đang điều chỉnh nhánh này.`, 'do-tham');
    }
  }

  // D11 — số hiệu nhắc trong wiki chưa có trong sổ (kể cả so_hieu_khac)
  const daDangKy = new Set();
  for (const d of so.vanBan) {
    daDangKy.add(khoa(d.so_hieu));
    for (const alias of d.so_hieu_khac || []) daDangKy.add(khoa(alias));
  }
  const nhacWiki = new Map();
  for (const f of quetWiki(root)) {
    const txt = readFileSync(f, 'utf8');
    for (const m of txt.match(RE_SO_HIEU) || []) {
      const k = khoa(m);
      if (daDangKy.has(k)) continue;
      if (!nhacWiki.has(k)) nhacWiki.set(k, { so_hieu: m, files: new Set() });
      nhacWiki.get(k).files.add(relative(root, f));
    }
  }
  for (const v of nhacWiki.values()) {
    add('WIKI_NHAC_CHUA_DANG_KY', MUC.VUA, `Wiki nhắc ${v.so_hieu} nhưng sổ chưa có`, v.so_hieu,
      `Thêm vào sổ (${[...v.files].join(', ')}).`, 'lien-ket-cheo');
  }

  // D16 — trang wiki nghiệp vụ (summary/concepts) dẫn văn bản đã hết hiệu lực
  kiemTraWikiHetHieuLuc({ root, theoKhoa, nguoc, add });

  // D-DH — chất lượng dữ liệu trích điều khoản nháp data/doc-hieu/*.dieu.jsonl
  kiemTraChatLuongDocHieu({ root, so, add });

  // D-DM — lớp mã HS ↔ văn bản (docs/luoc-do-danh-muc-hs.md)
  const bangDm = napDanhMuc(so, root);
  const daCoBang = new Set(bangDm.map((it) => khoa(it.vanBan.so_hieu)));
  const soMaDan = new Map((nhuCau?.vanBanDuocDan || []).map((v) => [khoa(v.soHieu), v.soMaHs]));
  for (const d of so.vanBan) {
    if (daCoBang.has(khoa(d.so_hieu)) || !laVanBanDanhMuc(d, so) || d.xac_minh?.chan?.ma) continue;
    const dan = soMaDan.get(khoa(d.so_hieu)) || d.trich_dan_trong_bieu_thue || 0;
    const ktcn2026 = (d.nhanh || []).some((n) => n.startsWith('kiem-tra-chuyen-nganh')) && String(d.hieu_luc_tu || '') >= '2026-07-01';
    add('DANH_MUC_CHUA_TRICH', ktcn2026 || dan >= 50 ? MUC.CAO : MUC.VUA, `Chưa trích bảng mã HS: ${d.so_hieu}`, d.so_hieu,
      `Văn bản danh mục chưa có danh-muc/${d._slug}.csv. Tìm bản có phụ lục (ưu tiên Công báo có lớp chữ), trích theo docs/luoc-do-danh-muc-hs.md, kiểm bằng npm test.${dan ? ` Biểu thuế đang dẫn ${dan} mã.` : ''}`, 'danh-muc-hs', ktcn2026 ? 10000 + dan : dan);
  }
  const anhXaMap = mappingAhtn?.mapping || null;
  for (const it of bangDm) {
    if (!it.vanBan.danh_muc_hs?.phien_ban_ahtn) {
      add(
        'DANH_MUC_THIEU_PHIEN_BAN_AHTN',
        MUC.THAP,
        `${it.vanBan.so_hieu}: danh_muc_hs chưa gắn phien_ban_ahtn`,
        it.vanBan.so_hieu,
        `Bổ sung danh_muc_hs.phien_ban_ahtn (AHTN_2017 | AHTN_2022 | AHTN_2028) vào ${it.vanBan._file} để sẵn sàng đối chiếu khi chuyển biểu thuế HS 2028.`,
        'danh-muc-hs',
      );
    }
    if (kiemDinhDang(it).length) continue;
    const { khongTonTai, danChieu } = doiChieu(it, { bt: bieuThue, so });
    for (const o of khongTonTai) {
      const anhXa = anhXaMap && Object.prototype.hasOwnProperty.call(anhXaMap, o.ma_hs) ? anhXaMap[o.ma_hs] : null;
      if (anhXa?.hs_moi && tonTaiTrongBieuThue(bieuThue, anhXa.hs_moi)) {
        const loai = anhXa.loai || 'chua_ro';
        add(
          'HS_AHTN_CU_DA_ANH_XA',
          MUC.THAP,
          `${it.vanBan.so_hieu}: mã ${o.ma_hs} (AHTN cũ) → đã ánh xạ sang ${anhXa.hs_moi} (${loai})`,
          it.vanBan.so_hieu,
          `${it.tep} dòng ${o._dong} ("${o.mo_ta.slice(0, 60)}"). Đã ánh xạ sang hs_moi: ${anhXa.hs_moi} (loai: ${loai}) trong registry/phien-ban-bieu-thue-mapping.yaml; đối chiếu bản gốc khi cập nhật danh-muc/.`,
          'danh-muc-hs',
        );
      } else {
        const pbAhtn = it.vanBan.danh_muc_hs?.phien_ban_ahtn;
        const pbBt = bieuThue?.phien_ban || null;
        const nhanPhienBan = pbAhtn ? ` [${pbAhtn}${pbBt ? ` vs biểu thuế ${pbBt}` : ''}]` : '';
        const ctxPhienBan = pbAhtn ? ` (danh mục theo ${pbAhtn}${pbBt ? `, biểu thuế đối chiếu ${pbBt}` : ''})` : '';
        add('HS_KHONG_TON_TAI', MUC.VUA, `${it.vanBan.so_hieu}: mã ${o.ma_hs} không có trong biểu thuế${nhanPhienBan}`, it.vanBan.so_hieu,
          `${it.tep} dòng ${o._dong} ("${o.mo_ta.slice(0, 60)}")${ctxPhienBan}. Kiểm lại bản gốc: lỗi trích, mã của biểu thuế cũ, hay biểu thuế đối chiếu chưa cập nhật (chuyển tiếp AHTN/HS 2028).`, 'danh-muc-hs');
      }
    }
    for (const [sh, dc] of danChieu) {
      if (dc && daCoBang.has(khoa(dc.so_hieu))) continue;
      // Dẫn sang chính danh mục hàng hoá XNK / biểu thuế (phân loại theo GIR) — không phải bảng cần trích.
      if (dc && (dc.nhanh || []).some((n) => n.startsWith('phan-loai-hs'))) continue;
      add('DAN_CHIEU_CHUA_CO_BANG', MUC.VUA, `${it.vanBan.so_hieu} dẫn mã HS sang ${sh} — ${dc ? 'văn bản đó chưa có bảng' : 'chưa có trong sổ'}`, sh,
        `${it.tep} có dòng không ghi mã mà dẫn chiếu ${sh}. ${dc ? `Trích danh-muc/${dc._slug}.csv` : `Thêm ${sh} vào sổ rồi trích bảng`} để mã HS của các dòng này tra được.`, 'danh-muc-hs');
    }
  }

  // D-HT — HÀNG THẬT (hs-code-api /api/demand): mã HS của món hàng thật chưa có dòng nào trong bảng
  // danh mục KTCN 2026 đã trích. Bảng đã trích có mã (hoặc tiền tố 4/6 số) phủ mã đó → việc tự biến mất.
  if (hangThat?.maHs?.length) {
    // Bảng KTCN 2026 hợp lệ: mã đã phủ + bảng nào có dòng CÙNG NHÓM 4 số (gợi ý đúng chỗ cần đối chiếu).
    const phu = [];
    const theoNhom = new Map();
    for (const it of bangDm) {
      if (!laKtcn2026(it.vanBan) || kiemDinhDang(it).length) continue;
      for (const o of it.dong) {
        if (!o.ma_hs) continue;
        phu.push(o.ma_hs);
        const n4 = o.ma_hs.slice(0, 4);
        if (!theoNhom.has(n4)) theoNhom.set(n4, new Set());
        theoNhom.get(n4).add(it.vanBan.so_hieu);
      }
    }
    const trongSo = { Cao: 3, 'Vừa': 2, 'Thấp': 1 };
    for (const x of hangThat.maHs) {
      if (phu.some((p) => x.hs.startsWith(p))) continue;
      if (ketLuan.has(x.hs) || ketLuan.has(x.hs.slice(0, 6)) || ketLuan.has(x.hs.slice(0, 4))) continue;
      const muc = x.uuTien === 'Cao' ? MUC.CAO : x.uuTien === 'Vừa' ? MUC.VUA : MUC.THAP;
      const dan = x.vanBanDangDan?.length ? ` Biểu thuế đang dẫn: ${x.vanBanDangDan.join(', ')}.` : '';
      const lienQuan = [...(theoNhom.get(x.hs.slice(0, 4)) || [])];
      const goiY = lienQuan.length
        ? `Bảng KTCN 2026 có dòng cùng nhóm ${x.hs.slice(0, 4)}: ${lienQuan.join(', ')} — mở bản gốc đối chiếu xem mã ${x.hs} có bị trích sót không.`
        : `Chưa bảng KTCN 2026 nào có dòng nhóm ${x.hs.slice(0, 4)} — nhiều khả năng không thuộc diện; xác nhận theo phạm vi các danh mục.`;
      add('HANG_THAT_CHUA_DOI_CHIEU_KTCN', muc, `Hàng thật mã ${x.hs} chưa đối chiếu danh mục KTCN 2026`, x.hs,
        `Món hàng thật (OZ, gặp gần nhất ${x.gapGanNhat || '?'}) mang mã ${x.hs} nhưng chưa bảng danh mục KTCN 2026 nào trong danh-muc/ phủ mã này.${dan} ${goiY} Kết luận: thuộc diện → bổ sung dòng vào bảng (docs/luoc-do-danh-muc-hs.md); không thuộc diện → ghi 1 dòng vào doi-chieu/hang-that.csv (ma_hs,ket_luan,can_cu,ngay,ghi_chu) để việc tự đóng.`,
        'danh-muc-hs', (trongSo[x.uuTien] || 0) * 1000 + (lienQuan.length ? 500 : 0));
    }
    // Bản chụp hàng thật quá cũ (API lỗi nhiều tuần) → báo, đừng im lặng dùng dữ liệu cũ.
    if (hangThat.ngay && hangThat.ngay < cong(today, -14)) {
      add('HANG_THAT_CU', MUC.VUA, `Nhu cầu hàng thật đã cũ (${hangThat.ngay})`, 'nhu-cau/hang-that.json',
        `Chưa kéo được ${'/api/demand'} của hs-code-api hơn 14 ngày. Kiểm workflow bao-cao-tuan và https://hs-kb.uythacnhapkhau.com/api/demand.`, 'diem-mu');
    }
  }

  // D-HS — nhu cầu thật từ hs-code-api: văn bản biểu thuế đang dẫn, xếp theo số mã HS chịu ảnh hưởng.
  // Đối chiếu với sổ HIỆN TẠI (bản đo có thể cũ hơn sổ): việc đã làm xong thì tự biến mất.
  if (nhuCau) {
    const tenApp = 'hs-code-api';
    for (const v of nhuCau.vanBanDuocDan || []) {
      const d = theoKhoa(v.soHieu);
      if (!d) {
        add('HS_API_CHUA_CO', MUC.CAO, `Biểu thuế dẫn nhưng sổ chưa có: ${v.soHieu} (${v.soMaHs} mã HS)`, v.soHieu,
          `${v.soMaHs} mã HS trong ${tenApp} dẫn văn bản này ở cột chính sách. Thêm vào sổ: node tools/them-van-ban.mjs "${v.soHieu}"`, 'he-thong-hoa', v.soMaHs);
      } else if (!d.xac_minh?.hieu_luc_da_doi_chieu) {
        const chan = d.xac_minh?.chan;
        if (chan?.ma) {
          // Đã săn hết đường A khả thi — không đẩy lại hàng đợi Cao (agent sẽ lặp probe vô ích).
          add('HS_API_CHO_MO_CHAN', MUC.THAP, `Chờ mở chặn ${d.so_hieu} (${chan.ma}) — ${v.soMaHs} mã HS`, d.so_hieu,
            `Đã ghi xac_minh.chan: ${chan.ma} (${chan.ngay}). Việc tiếp: ${chan.viec_tiep}. Không săn lại cùng URL chết — chạy node tools/san-hieu-luc.mjs để xem hàng đợi còn làm được.`, 'hieu-luc', v.soMaHs);
        } else {
          add('HS_API_UU_TIEN_DOI_CHIEU', v.soMaHs >= 50 ? MUC.CAO : MUC.VUA, `Đối chiếu hiệu lực ${d.so_hieu} — ${v.soMaHs} mã HS đang dẫn`, d.so_hieu,
            `Sổ ghi ${d.tinh_trang} nhưng chưa đối chiếu nguồn A; ${v.soMaHs} mã HS của ${tenApp} dựa vào dòng này để báo căn cứ còn/hết hiệu lực. Mở điều khoản hiệu lực, ghi hieu_luc_da_doi_chieu: true kèm nguồn. Kẹt cứng thì ghi xac_minh.chan (xem docs/huong-dan-agent.md) thay vì săn lặp.`, 'hieu-luc', v.soMaHs);
        }
      }
    }
    const lech = new Map();
    for (const x of nhuCau.thuVienLech || []) {
      const k = khoa(x.soHieu || x.code);
      if (!lech.has(k)) lech.set(k, { ...x, cachViet: new Set() });
      lech.get(k).cachViet.add(x.code);
    }
    for (const x of lech.values()) {
      const d = theoKhoa(x.soHieu || x.code);
      if (!d || d.tinh_trang !== x.so) continue; // sổ đã đổi từ lúc đo → chờ lần đo sau
      add('HS_API_LECH_THU_VIEN', MUC.VUA, `${d.so_hieu}: ${tenApp} ghi ${x.thuVien}, sổ ghi ${x.so}`, d.so_hieu,
        `Thư viện /api/legal-docs của ${tenApp} (${[...x.cachViet].join(', ')}) ghi khác sổ. Đối chiếu nguồn A: sổ sai thì sửa sổ; sổ đúng thì ghi hieu_luc_da_doi_chieu: true và mở issue bên ${tenApp}.`, 'hieu-luc');
    }
  }

  // D-BT — văn bản mà BIỂU THUẾ XNK Tổng cục nêu (sheet "Hệ thống văn bản": hiện hành / bị thay; cột chính sách mặt hàng).
  // Chỉ số hiệu + vai trò từ hs-code-api; sổ HIỆN TẠI quyết định có/chưa, còn/hết — việc xong thì tự biến mất.
  if (vanBanBieuThue) {
    const TEN_VAI = { HIEN_HANH: 'văn bản hiện hành của biểu/danh mục', BI_THAY_THE: 'văn bản bị thay (theo biểu)', CHINH_SACH_MA_HS: 'cột chính sách mặt hàng' };
    for (const v of vanBanBieuThue.vanBan || []) {
      const vai = Array.isArray(v.vaiTro) ? v.vaiTro : [];
      const hienHanh = vai.includes('HIEN_HANH');
      const moTa = vai.map((x) => TEN_VAI[x] || x).join(', ') + (v.soMaHs ? ` (${v.soMaHs} mã HS)` : '') + (v.noiDung?.length ? ` — ${v.noiDung.join(' / ')}` : '');
      const d = theoKhoa(v.soHieu);
      if (!d) {
        // Văn bản chỉ xuất hiện ở cột chính sách đã có việc HS_API_CHUA_CO xếp theo số mã HS — không lặp.
        if (!hienHanh && !vai.includes('BI_THAY_THE')) continue;
        add('BIEU_THUE_CHUA_CO', hienHanh ? MUC.CAO : MUC.VUA, `Biểu thuế Tổng cục nêu nhưng sổ chưa có: ${v.soHieu}`, v.soHieu,
          `${moTa}. Thêm vào sổ: node tools/them-van-ban.mjs "${v.soHieu}"`, 'he-thong-hoa', v.soMaHs || 0);
      } else if (hienHanh && (d.tinh_trang === 'HET_HIEU_LUC' || d.tinh_trang === 'TAM_NGUNG_HIEU_LUC')) {
        // Quan hệ đóng việc là cả thay/sửa lẫn bãi bỏ/tạm ngưng tường minh — nguyên văn ghi "bãi bỏ" thì không suy ra thay_the.
        const q = nguoc.get(khoa(d.so_hieu)) || {};
        const dong = [
          ...(q.bi_thay_the_boi || []).map((c) => `thay bởi ${c.tu}`),
          ...(q.bi_bai_bo_boi || []).map((c) => `bãi bỏ bởi ${c.tu}`),
          ...(q.bi_tam_ngung_boi || []).map((c) => `tạm ngưng bởi ${c.tu}`),
        ];
        const daDoiChieu = d.xac_minh?.hieu_luc_da_doi_chieu === true;
        // Sổ đã đối chiếu nguồn A (cả khi hết theo thời hạn biện pháp, không có văn bản thay) → phần sổ xong, lệch nằm bên biểu.
        const muc = daDoiChieu ? MUC.THAP : (v.soMaHs >= 50 ? MUC.CAO : MUC.VUA);
        add('BIEU_THUE_HIEN_HANH_DA_HET', muc, `Biểu thuế ${vanBanBieuThue.bieuThue || ''} còn dẫn ${d.so_hieu} nhưng sổ ghi ${d.tinh_trang}`, d.so_hieu,
          dong.length
            ? (daDoiChieu
              ? `${moTa}. Sổ ghi bị ${dong.join(', ')} (đã đối chiếu nguồn A) — phần sổ đã xong; lệch còn lại nằm ở bản chụp biểu của Tổng cục, cầu nối hs-code-api báo khi sổ đổi.`
              : `${moTa}. Sổ ghi bị ${dong.join(', ')} — hs-code-api sẽ báo người khai dùng văn bản mới; kiểm lại đối chiếu nguồn A.`)
            : (daDoiChieu
              ? `${moTa}. Sổ ghi ${d.tinh_trang} từ ${d.het_hieu_luc_tu || 'ngày đã đối chiếu'} (đã đối chiếu nguồn A), không có văn bản thay/bãi trong sổ — phần sổ đã xong; lệch còn lại nằm ở bản chụp biểu của Tổng cục, cầu nối hs-code-api báo khi sổ đổi.`
              : `${moTa}. Sổ ghi ${d.tinh_trang} nhưng CHƯA ghi văn bản thay — ghi quan hệ thay_the/bai_bo ở văn bản mới (chiều đi) kèm điều khoản, để hs-code-api dẫn người khai sang văn bản đúng.`),
          'hieu-luc', v.soMaHs || 0);
      }
    }
  }
  // D-CD — chủ đề khách hỏi nhưng kho/wiki chưa có văn bản hiện hành phủ
  kiemTraChuDeThieu({ root, so, chuDeThieu, add });

  // D-QA — câu hỏi nghiệp vụ trong eval/cau-hoi-nghiep-vu.yaml chưa đạt DAT_NGUON_A
  kiemTraCauHoiNghiepVu({ root, so, nguoc, boQuaEvalQa, add });
  return ds;
}

function chuanChuDeText(s) {
  return boDau(String(s || ''))
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function vanBanHoacWikiPhuTuKhoa(hayText, tuKhoaList) {
  if (!hayText || !tuKhoaList.length) return false;
  const hay = ` ${hayText} `;
  return tuKhoaList.every((kw) => {
    const kNorm = chuanChuDeText(kw);
    if (!kNorm) return true;
    if (hay.includes(` ${kNorm} `) || hayText.includes(kNorm)) return true;
    const toks = kNorm.split(' ').filter((t) => t.length >= 2);
    return toks.length >= 2 && toks.every((t) => hay.includes(` ${t} `));
  });
}

function kiemTraChuDeThieu({ root, so, chuDeThieu, add }) {
  const dsChuDe = Array.isArray(chuDeThieu)
    ? chuDeThieu
    : (Array.isArray(chuDeThieu?.chuDe) ? chuDeThieu.chuDe : (Array.isArray(chuDeThieu?.chu_de_thieu) ? chuDeThieu.chu_de_thieu : []));
  if (!dsChuDe.length) return;

  const dkDayDuDir = join(root, 'data', 'dieu-khoan-day-du');
  const activeSlugs = new Set();
  const corpusTexts = [];

  for (const d of so.vanBan) {
    if (laTbTchq(d)) continue;
    if (d.tinh_trang !== 'CON_HIEU_LUC' && d.tinh_trang !== 'HET_HIEU_LUC_MOT_PHAN') continue;
    activeSlugs.add(d._slug);
    const parts = [
      d.so_hieu,
      d.ten,
      d.ghi_chu,
      d.xac_minh?.pham_vi,
      ...(d.tu_khoa || []),
      ...(d.xac_minh?.dieu_khoan || []).map((dk) => dk?.noi_dung || ''),
    ];
    const fullPath = join(dkDayDuDir, `${d._slug}.dieu.jsonl`);
    if (existsSync(fullPath)) {
      try { parts.push(readFileSync(fullPath, 'utf8')); } catch {}
    }
    const norm = chuanChuDeText(parts.join(' '));
    if (norm) corpusTexts.push(norm);
  }

  for (const f of quetWiki(root)) {
    const rel = relative(root, f).replace(/\\/g, '/');
    if (rel.startsWith('wiki/sources/')) {
      const slug = rel.slice('wiki/sources/'.length, -3);
      if (!activeSlugs.has(slug)) continue;
    } else if (!rel.startsWith('wiki/concepts/') && !rel.startsWith('wiki/summary/')) {
      continue;
    }
    try {
      const norm = chuanChuDeText(readFileSync(f, 'utf8'));
      if (norm) corpusTexts.push(norm);
    } catch {}
  }

  for (const item of dsChuDe) {
    if (!item || typeof item !== 'object') continue;
    const chuDe = String(item.chu_de ?? item.chuDe ?? item.topic ?? item.ten ?? '').trim();
    const rawKw = item.tu_khoa ?? item.tuKhoa ?? item.keywords ?? [];
    const tuKhoa = (Array.isArray(rawKw) ? rawKw : String(rawKw).split(/[,;|]/))
      .map((x) => String(x || '').trim())
      .filter(Boolean);
    const checkList = tuKhoa.length ? tuKhoa : (chuDe ? [chuDe] : []);
    if (!checkList.length) continue;

    const daPhu = corpusTexts.some((txt) => vanBanHoacWikiPhuTuKhoa(txt, checkList));
    if (daPhu) continue;

    const nhan = chuDe || tuKhoa.join(', ');
    const soLuot = Math.max(1, Number(item.so_luot ?? item.soLuot ?? item.count ?? 1) || 1);
    const cauHoiMau = String(item.cau_hoi_mau ?? item.cauHoiMau ?? '').trim();
    add(
      'CHU_DE_KHACH_HOI_CHUA_CO',
      MUC.CAO,
      `Chủ đề khách hỏi chưa có văn bản/wiki phủ: ${nhan}${soLuot > 1 ? ` (${soLuot} lượt)` : ''}`,
      nhan,
      `Nghiên cứu, tìm văn bản nguồn bậc A và nạp vào sổ/wiki cho chủ đề "${nhan}"${tuKhoa.length ? ` (từ khóa: ${tuKhoa.join(', ')})` : ''}${cauHoiMau ? `. Câu hỏi mẫu: "${cauHoiMau.slice(0, 140)}"` : ''}.`,
      'do-tham',
      soLuot,
    );
  }
}

function chuanHoaSlugDocHieuQa(tenTep) {
  let slug = tenTep.replace(/\.dieu\.jsonl$/i, '');
  let daDoi = true;
  while (daDoi) {
    daDoi = false;
    for (const hauTo of HAU_TO_DOC_HIEU_QA) {
      if (slug.endsWith(hauTo)) {
        slug = slug.slice(0, -hauTo.length);
        daDoi = true;
        break;
      }
    }
  }
  if (slug.endsWith('ocr') && !slug.endsWith('-ocr')) slug = slug.slice(0, -3);
  return slug;
}

function napChiMucDocHieuQa(root) {
  const dir = join(root, 'data', 'doc-hieu');
  const map = new Map();
  if (!existsSync(dir)) return map;
  for (const name of readdirSync(dir)) {
    if (!name.endsWith('.dieu.jsonl')) continue;
    const slug = chuanHoaSlugDocHieuQa(name);
    if (!map.has(slug)) map.set(slug, []);
    map.get(slug).push(name);
  }
  return map;
}

function chonBanGhiQa(ds, k) {
  if (!Array.isArray(ds) || !ds.length) return null;
  if (ds.length === 1) return ds[0];
  const score = (d) =>
    (khoa(d.so_hieu) === k ? 8 : 0) +
    (d.tinh_trang !== 'HET_HIEU_LUC' ? 4 : 0) +
    (d.xac_minh?.muc === 'NGUON_A' ? 2 : 0);
  return [...ds].sort((a, b) => (score(b) - score(a)) || String(b.ngay_ban_hanh || '').localeCompare(String(a.ngay_ban_hanh || '')))[0];
}

function traCuuVanBanQa(theoKhoaMap, soHieu) {
  const k = khoa(soHieu);
  if (!k) return null;
  const val = theoKhoaMap instanceof Map ? theoKhoaMap.get(k) : theoKhoaMap?.[k];
  if (!val) return null;
  return Array.isArray(val) ? chonBanGhiQa(val, k) : val;
}

function tachDongThanMarkdownQa(noiDung) {
  const lines = noiDung.split(/\r?\n/);
  let i = 0;
  if (lines[0]?.trim() === '---') {
    i = 1;
    while (i < lines.length && lines[i].trim() !== '---') i += 1;
    if (i < lines.length) i += 1;
  }
  const ketQua = [];
  let trongCode = false;
  for (; i < lines.length; i += 1) {
    const dong = lines[i];
    if (/^\s*```/.test(dong)) {
      trongCode = !trongCode;
      ketQua.push('');
      continue;
    }
    ketQua.push(trongCode ? '' : dong);
  }
  return ketQua;
}

function trichMenhDeQa(dong, viTri, doDai) {
  let start = 0;
  let end = dong.length;
  for (let i = viTri - 1; i >= 0; i -= 1) {
    const ch = dong[i];
    if (ch === '|' || ch === ';') { start = i + 1; break; }
    if (ch === '.' && /\s/.test(dong[i + 1] || '') && !/\d/.test(dong[i - 1] || '')) { start = i + 1; break; }
  }
  for (let i = viTri + doDai; i < dong.length; i += 1) {
    const ch = dong[i];
    if (ch === '|' || ch === ';') { end = i; break; }
    if (ch === '.' && (i + 1 === dong.length || /\s/.test(dong[i + 1])) && !/\d/.test(dong[i - 1] || '')) { end = i + 1; break; }
  }
  return dong.slice(start, end).trim();
}

function kiemTraTrangWikiQa({ root, slug, so, nguoc, docTheoSlug, tapCanTranh }) {
  const relPath = `wiki/${slug}.md`;
  const absPath = join(root, relPath);
  if (!existsSync(absPath)) {
    return { slug, path: relPath, ton_tai: false, loi_thoi: false, dan_vb_can_tranh: false, canh_bao: ['KHONG_TON_TAI'] };
  }
  const canhBao = [];
  let danVbCanTranh = false;
  const laTrangNguon = slug.startsWith('sources/');
  if (laTrangNguon) {
    const docNguon = docTheoSlug.get(slug.slice('sources/'.length));
    if (docNguon && docNguon.tinh_trang === 'HET_HIEU_LUC') canhBao.push(`NGUON_HET_HIEU_LUC: ${docNguon.so_hieu} đã HET_HIEU_LUC`);
  }
  const dongThan = tachDongThanMarkdownQa(readFileSync(absPath, 'utf8'));
  const daGhi = new Set();
  let mucHienTai = '';
  let boQuaNguyenVan = false;
  for (let idx = 0; idx < dongThan.length; idx += 1) {
    const dong = dongThan[idx];
    if (!dong) continue;
    if (/^##\s+/.test(dong)) {
      mucHienTai = dong;
      boQuaNguyenVan = laTrangNguon && RE_MUC_NGUYEN_VAN_NGUON_QA.test(dong);
      continue;
    }
    if (boQuaNguyenVan) continue;
    const matches = [...dong.matchAll(new RegExp(RE_SO_HIEU.source, 'g'))];
    if (!matches.length) continue;
    const laBangHoacMuc = /^\s*(?:\||[-*]\s)/.test(dong);
    const nguCanhRong = laBangHoacMuc ? `${mucHienTai} ${dong}` : `${mucHienTai} ${dongThan[idx - 1] || ''} ${dong}`;
    for (const m of matches) {
      const rawSo = m[0];
      const k = khoa(rawSo);
      const doc = traCuuVanBanQa(so.theoKhoa, rawSo);
      if (!doc || doc.loai === 'THONG_BAO') continue;
      const menhDe = trichMenhDeQa(dong, m.index ?? 0, rawSo.length);
      const laCanTranh = tapCanTranh.has(k);
      const laLichSu = RE_NGU_CANH_LICH_SU_QA.test(nguCanhRong);
      const nutDoThi = nguoc.get(k);
      const coVbThayThe = Boolean(nutDoThi?.bi_thay_the_boi?.length || nutDoThi?.bi_bai_bo_boi?.length);
      const capNhatCu = menhDe.match(RE_NGU_CANH_CHUA_CAP_NHAT_QA);
      const biDanhDauChuaCapNhat = Boolean(capNhatCu) && (/(sắp thay|sắp đổi)/i.test(capNhatCu[0]) || !RE_DA_XAC_NHAN_HET_HL_QA.test(menhDe));
      if (doc.tinh_trang === 'HET_HIEU_LUC') {
        if (!laLichSu) {
          const msg = `${slug}: dòng ${idx + 1} dẫn ${doc.so_hieu} (HET_HIEU_LUC) không kèm ngữ cảnh lịch sử/thay thế`;
          if (!daGhi.has(msg)) { canhBao.push(msg); daGhi.add(msg); }
          if (laCanTranh) danVbCanTranh = true;
        } else if (biDanhDauChuaCapNhat && coVbThayThe) {
          const msg = `${slug}: dòng ${idx + 1} ghi "${rawSo}" theo ngữ cảnh cũ (${capNhatCu[0]}) dù đã có văn bản thay thế/bãi bỏ`;
          if (!daGhi.has(msg)) { canhBao.push(msg); daGhi.add(msg); }
          if (laCanTranh) danVbCanTranh = true;
        }
      } else if (doc.tinh_trang === 'CON_HIEU_LUC' && RE_NGU_CANH_CHUA_HIEU_LUC_QA.test(menhDe)) {
        const msg = `${slug}: dòng ${idx + 1} đánh dấu ${doc.so_hieu} là chưa có hiệu lực dù sổ ghi CON_HIEU_LUC`;
        if (!daGhi.has(msg)) { canhBao.push(msg); daGhi.add(msg); }
      }
    }
  }
  return { slug, path: relPath, ton_tai: true, loi_thoi: canhBao.length > 0, dan_vb_can_tranh: danVbCanTranh, canh_bao: canhBao };
}

function kiemTraCauHoiNghiepVu({ root, so, nguoc, boQuaEvalQa, add }) {
  if (boQuaEvalQa || !root) return;
  const evalPath = join(root, 'eval', 'cau-hoi-nghiep-vu.yaml');
  if (!existsSync(evalPath)) return;
  let boCauHoi;
  try {
    boCauHoi = yaml.load(readFileSync(evalPath, 'utf8'), { schema: yaml.CORE_SCHEMA });
  } catch {
    return;
  }
  if (!boCauHoi || !Array.isArray(boCauHoi.cau_hoi)) return;
  const docHieuMap = napChiMucDocHieuQa(root);
  const docTheoSlug = new Map(so.vanBan.map((d) => [d._slug, d]));
  for (const cauHoi of boCauHoi.cau_hoi) {
    if (!cauHoi?.id) continue;
    const batBuoc = Array.isArray(cauHoi.van_ban_bat_buoc) ? cauHoi.van_ban_bat_buoc : [];
    const canTranh = Array.isArray(cauHoi.van_ban_het_hieu_luc_can_tranh) ? cauHoi.van_ban_het_hieu_luc_can_tranh : [];
    const trangWiki = Array.isArray(cauHoi.trang_wiki) ? cauHoi.trang_wiki : (Array.isArray(cauHoi.wiki_lien_quan) ? cauHoi.wiki_lien_quan : []);
    const chiTietVb = batBuoc.map((soHieu) => {
      const doc = traCuuVanBanQa(so.theoKhoa, soHieu);
      if (!doc) return { so_hieu: soHieu, ton_tai: false, tinh_trang: null, muc: null, hieu_luc_da_doi_chieu: false, dat_a: false, dat_c: false };
      const coDieuKhoan = Array.isArray(doc.xac_minh?.dieu_khoan) && doc.xac_minh.dieu_khoan.length > 0;
      const coDocHieu = (docHieuMap.get(doc._slug) || []).length > 0;
      const hieuLucDoiChieu = doc.xac_minh?.hieu_luc_da_doi_chieu === true;
      const muc = doc.xac_minh?.muc || null;
      const tinhTrang = doc.tinh_trang || null;
      const datA = tinhTrang !== 'HET_HIEU_LUC' && muc === 'NGUON_A' && hieuLucDoiChieu;
      return { so_hieu: doc.so_hieu, slug: doc._slug, ton_tai: true, tinh_trang: tinhTrang, muc, hieu_luc_da_doi_chieu: hieuLucDoiChieu, dat_a: datA, dat_c: coDieuKhoan || coDocHieu };
    });
    const tapCanTranh = new Set(canTranh.map((s) => khoa(s)));
    const chiTietWiki = trangWiki.map((slug) => kiemTraTrangWikiQa({ root, slug, so, nguoc, docTheoSlug, tapCanTranh }));
    const tieuChiA = batBuoc.length > 0 && chiTietVb.every((v) => v.dat_a);
    const wikiTonTai = chiTietWiki.filter((w) => w.ton_tai);
    const wikiSach = wikiTonTai.filter((w) => !w.loi_thoi);
    const coDanVbCanTranh = wikiTonTai.some((w) => w.dan_vb_can_tranh);
    const tieuChiB = wikiTonTai.length > 0 && wikiSach.length > 0 && !coDanVbCanTranh;
    const tieuChiC = batBuoc.length > 0 && chiTietVb.some((v) => v.dat_c);
    if (tieuChiA && tieuChiB && tieuChiC) continue;

    const lyDo = [];
    const viecChiTiet = [];
    if (!tieuChiA) {
      const vbThieu = chiTietVb.filter((v) => !v.ton_tai).map((v) => v.so_hieu);
      const vbHet = chiTietVb.filter((v) => v.tinh_trang === 'HET_HIEU_LUC').map((v) => v.so_hieu);
      const vbChuaA = chiTietVb.filter((v) => v.ton_tai && v.tinh_trang !== 'HET_HIEU_LUC' && !v.dat_a)
        .map((v) => `${v.so_hieu} (${v.muc || '?'}${v.hieu_luc_da_doi_chieu ? '' : ', chưa đối chiếu HL'})`);
      const parts = [];
      if (!batBuoc.length) parts.push('chưa khai báo van_ban_bat_buoc');
      if (vbThieu.length) parts.push(`thiếu sổ: ${vbThieu.join(', ')}`);
      if (vbHet.length) parts.push(`hết HL: ${vbHet.join(', ')}`);
      if (vbChuaA.length) parts.push(`chưa NGUON_A: ${vbChuaA.join(', ')}`);
      lyDo.push(`tiêu chí (a): ${parts.join('; ')}`);
      viecChiTiet.push(`Bổ sung/xác minh nguồn A cho ${parts.join('; ')}`);
    }
    if (!tieuChiB) {
      const cbWiki = chiTietWiki.flatMap((w) => w.canh_bao.filter((c) => c !== 'KHONG_TON_TAI'));
      const thieuWiki = chiTietWiki.filter((w) => !w.ton_tai).map((w) => w.path);
      const msgB = !trangWiki.length
        ? 'chưa khai báo trang_wiki'
        : (!wikiTonTai.length ? `chưa có ${thieuWiki.join(', ')}` : `wiki lỗi thời (${cbWiki.join('; ')})`);
      lyDo.push(`tiêu chí (b): ${msgB}`);
      viecChiTiet.push(`Tạo/cập nhật ${trangWiki.length ? trangWiki.map((s) => `wiki/${s}.md`).join(', ') : 'trang wiki liên quan'}`);
    }
    if (!tieuChiC) {
      lyDo.push('tiêu chí (c): thiếu xac_minh.dieu_khoan và data/doc-hieu');
      viecChiTiet.push(`Trích điều khoản cho một trong các văn bản (${batBuoc.join(', ')})`);
    }
    add(
      'CAU_HOI_NGHIEP_VU_CHUA_DAT_A',
      MUC.VUA,
      `${cauHoi.id}: câu hỏi nghiệp vụ chưa đạt DAT_NGUON_A (${lyDo.join('; ')})`,
      cauHoi.id,
      `Hoàn thiện ${cauHoi.id} ("${String(cauHoi.cau_hoi || '').slice(0, 80)}") trong eval/cau-hoi-nghiep-vu.yaml: ${viecChiTiet.join('; ')}.`,
      'truy-vet-nguon',
    );
  }
}

const THU_TU = { Cao: 0, 'Vừa': 1, 'Thấp': 2 };
const TEN_MA = {
  MAU_THUAN_HIEU_LUC: 'Mâu thuẫn hiệu lực', SAP_HET_HIEU_LUC: 'Sắp hết hiệu lực (≤60 ngày)', SAP_CO_HIEU_LUC: 'Sắp có hiệu lực (≤60 ngày)',
  HUONG_DAN_MO_COI: 'Văn bản hướng dẫn mất gốc', THIEU_VAN_BAN: 'Được nhắc nhưng chưa có trong sổ', CANH_BAO_NGUON: 'Cảnh báo nguồn',
  NUT_CAY_TRONG: 'Nhánh cây chưa có văn bản', NUT_THIEU_LOAI: 'Nhánh cây thiếu loại văn bản bắt buộc', VAN_BAN_KHUNG: 'Văn bản khung thiếu thông tin',
  WIKI_NHAC_CHUA_DANG_KY: 'Wiki nhắc văn bản chưa đăng ký', KHONG_NGUON_A: 'Chưa có nguồn chính thống', KHONG_TOAN_VAN: 'Chưa có toàn văn',
  HIEU_LUC_CHUA_DOI_CHIEU: 'Hiệu lực chưa đối chiếu nguồn A', XAC_MINH_CU: 'Đối chiếu đã cũ', CHUA_PHAN_LOAI: 'Chưa xếp vào cây', CO_QUAN_DA_SAP_NHAP: 'Văn bản của cơ quan đã sáp nhập',
  HS_API_CHUA_CO: 'Biểu thuế (hs-code-api) dẫn nhưng sổ chưa có', HS_API_UU_TIEN_DOI_CHIEU: 'Ưu tiên đối chiếu — theo số mã HS đang dẫn (hs-code-api)',
  HS_API_CHO_MO_CHAN: 'HS_API đã chặn săn — chờ nguồn A / số hiệu đúng (không săn lặp)',
  HS_API_LECH_THU_VIEN: 'Thư viện hs-code-api ghi khác sổ',
  DANH_MUC_CHUA_TRICH: 'Văn bản danh mục chưa trích bảng mã HS', DANH_MUC_THIEU_PHIEN_BAN_AHTN: 'Danh mục HS chưa gắn phiên bản AHTN (AHTN_2017/2022/2028)', HS_KHONG_TON_TAI: 'Mã HS trong bảng không có trong biểu thuế',
  HS_AHTN_CU_DA_ANH_XA: 'Mã HS AHTN cũ đã ánh xạ sang biểu thuế EN2022',
  DAN_CHIEU_CHUA_CO_BANG: 'Bảng dẫn chiếu mã HS sang văn bản chưa có bảng',
  HANG_THAT_CHUA_DOI_CHIEU_KTCN: 'Mã HS có hàng thật chưa đối chiếu KTCN 2026 (hs-code-api /api/demand)',
  HANG_THAT_CU: 'Nhu cầu hàng thật đã cũ',
  BIEU_THUE_CHUA_CO: 'Biểu thuế XNK Tổng cục nêu nhưng sổ chưa có (hs-code-api skill bieu-thue-xnk)',
  BIEU_THUE_HIEN_HANH_DA_HET: 'Biểu thuế Tổng cục còn coi là hiện hành nhưng sổ ghi hết/tạm ngưng — cần văn bản thay',
  TB_TCHQ_KHONG_NGUON_A: 'TB-TCHQ cá biệt chưa có nguồn chính thống',
  TB_TCHQ_CHUA_DOI_CHIEU: 'TB-TCHQ cá biệt chưa đối chiếu nguồn A',
  WIKI_DAN_VB_HET_HIEU_LUC: 'Trang wiki dẫn văn bản đã hết hiệu lực',
  WIKI_CHUA_CO_VB_NEN_TANG: 'Văn bản nền tảng (có toàn văn) chưa có trang wiki/sources/',
  DOC_HIEU_DIEU_RAC: 'Tệp doc-hieu chứa dòng điều rác / placeholder',
  DOC_HIEU_THIEU_NGHIA_VU: 'Tệp doc-hieu thiếu nghĩa vụ XNK (≥50% điều hợp lệ trống)',
  DAN_CHIEU_VB_HET_HIEU_LUC: 'Văn bản còn hiệu lực dẫn chiếu văn bản căn cứ đã hết hiệu lực',
  CHU_DE_KHACH_HOI_CHUA_CO: 'Chủ đề khách hỏi chưa có văn bản / wiki phủ',
  CAU_HOI_NGHIEP_VU_CHUA_DAT_A: 'Câu hỏi nghiệp vụ (eval/cau-hoi-nghiep-vu.yaml) chưa đạt DAT_NGUON_A',
};

export function veMarkdown(ds, { today = homNay(), gioiHan = 40 } = {}) {
  const nhom = new Map();
  for (const d of ds) {
    if (!nhom.has(d.ma)) nhom.set(d.ma, []);
    nhom.get(d.ma).push(d);
  }
  const dem = { Cao: 0, 'Vừa': 0, 'Thấp': 0 };
  for (const d of ds) dem[d.muc] += 1;
  const lines = [
    `# Báo cáo điểm mù — ${today}`,
    '',
    `Tổng ${ds.length} điểm: **${dem.Cao} cao**, ${dem['Vừa']} vừa, ${dem['Thấp']} thấp. Sinh bởi \`node tools/diem-mu.mjs\` (không dùng AI).`,
    '',
    'Nhận một dòng: mở issue theo mẫu "Điểm mù" hoặc PR ghi mã điểm mù trong mô tả.',
    '',
    '| Nhóm | Mức | Số điểm | Luồng việc |',
    '|---|---|---|---|',
  ];
  const ma = [...nhom.keys()].sort((a, b) => THU_TU[nhom.get(a)[0].muc] - THU_TU[nhom.get(b)[0].muc] || nhom.get(b).length - nhom.get(a).length);
  for (const m of ma) lines.push(`| ${TEN_MA[m] || m} | ${nhom.get(m)[0].muc} | ${nhom.get(m).length} | \`${nhom.get(m)[0].luong}\` |`);
  for (const m of ma) {
    const items = nhom.get(m).sort((a, b) => THU_TU[a.muc] - THU_TU[b.muc] || (b.trongSo || 0) - (a.trongSo || 0));
    lines.push('', `## ${TEN_MA[m] || m} (${items.length})`, '');
    for (const d of items.slice(0, gioiHan)) lines.push(`- [ ] **${d.tieuDe}** — ${d.viec}`);
    if (items.length > gioiHan) lines.push(`- … và ${items.length - gioiHan} điểm khác (xem bao-cao/diem-mu.json)`);
  }
  return lines.join('\n') + '\n';
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const today = homNay();
  const ds = timDiemMu(napSo(), { today });
  const md = veMarkdown(ds, { today });
  if (process.argv.includes('--stdout')) process.stdout.write(md);
  else {
    mkdirSync(join(ROOT, 'bao-cao'), { recursive: true });
    writeFileSync(join(ROOT, 'bao-cao', 'diem-mu.md'), md);
    writeFileSync(join(ROOT, 'bao-cao', 'diem-mu.json'), JSON.stringify({ ngay: today, tong: ds.length, diem: ds }, null, 2) + '\n');
    console.log(`${ds.length} điểm mù → bao-cao/diem-mu.md`);
  }
}
