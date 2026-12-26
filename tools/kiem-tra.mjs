#!/usr/bin/env node
// Kiểm sổ đăng ký văn bản. LỖI → chặn PR (exit 1). CẢNH BÁO → in ra, không chặn.
//   node tools/kiem-tra.mjs [--json]
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { napSo, khoa, slugTuSoHieu, bacNguon, chuanCanh, dungDoThi, homNay, ROOT,
  LOAI, TINH_TRANG, MUC_XAC_MINH, CHAN_HIEU_LUC, QUAN_HE } from './lib/registry.mjs';
import { napDanhMuc, kiemDinhDang, kiemPhuLucDaBaiBo, kiemDanhMucCas, docCsv, docAnhXaAhtn, kiemAnhXaAhtn, docBieuThue } from './lib/danh-muc.mjs';
import { docChinhSachMoTa, kiemChinhSachMoTa } from './lib/chinh-sach-mo-ta.mjs';
import { kiemTraSuaDoiDieu } from './lib/sua-doi-dieu.mjs';
import { docXuatXuFta, kiemTraXuatXuFta } from './lib/xuat-xu-fta.mjs';
import { docPhongVeThuongMai, kiemTraPhongVeThuongMai } from './lib/phong-ve-thuong-mai.mjs';
import { docThuTucChuyenNganh, kiemTraThuTucChuyenNganh } from './lib/thu-tuc-chuyen-nganh.mjs';
import { docBienGioiVanChuyen, kiemTraBienGioiVanChuyen } from './lib/bien-gioi-van-chuyen.mjs';
import { docShttBienGioi, kiemTraShttBienGioi } from './lib/shtt-bien-gioi.mjs';
import { docKtstqAeo, kiemTraKtstqAeo } from './lib/ktstq-aeo.mjs';
import { kiemTraLoaiHinhHaiQuan } from './lib/thuc-the-plhq.mjs';
import { kiemTraKhoDreamDeXuat } from './lib/ngu-mo-plhq.mjs';

const NGAY = /^\d{4}-\d{2}-\d{2}$/;
const RE_KIRIN = /[\u0400-\u04FF]/u;

function timKyTuKirin(val, pathStr, out = []) {
  if (typeof val === 'string') {
    const m = RE_KIRIN.exec(val);
    if (m) {
      const ch = m[0];
      const code = `U+${ch.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`;
      out.push({ path: pathStr, ch, code });
    }
    return out;
  }
  if (Array.isArray(val)) {
    for (let i = 0; i < val.length; i++) timKyTuKirin(val[i], `${pathStr}[${i}]`, out);
    return out;
  }
  if (val && typeof val === 'object') {
    for (const [k, v] of Object.entries(val)) {
      if (k.startsWith('_')) continue;
      timKyTuKirin(v, pathStr ? `${pathStr}.${k}` : k, out);
    }
  }
  return out;
}
const TRUONG = new Set(['so_hieu', 'loai', 'ten', 'co_quan', 'ngay_ban_hanh', 'hieu_luc_tu', 'het_hieu_luc_tu',
  'tinh_trang', 'nhanh', 'quan_he', 'nguon', 'toan_van', 'trich_dan_trong_bieu_thue', 'xac_minh', 'ghi_chu', 'tu_khoa', 'so_hieu_khac', 'danh_muc_hs',
  'phu_luc_cua', 'danh_muc_thay_boi', 'danh_muc_khong_ma_hs',
  // TB-TCHQ subtype (research): tools/lib/loai-phan-loai-tb-tchq.mjs
  'loai_phan_loai', 'loai_phan_loai_can_cu', 'loai_phan_loai_ngay']);
const LOAI_PHAN_LOAI = ['XAC_DINH_TRUOC', 'KIEM_TRA_XAC_DINH_LAI', 'DINH_CHINH', 'CHUA_XAC_DINH'];
const LOAI_CAP_LUAT = new Set(['HIEN_PHAP', 'LUAT', 'NGHI_QUYET']);
export const PHIEN_BAN_AHTN = new Set(['AHTN_2017', 'AHTN_2022', 'AHTN_2028']);

export function kiemTra(so, opts = {}) {
  const { today = homNay(), root = ROOT } = opts;
  const checkChinhSachMoTa = opts.kiemChinhSachMoTa ?? opts.kiemMoTa ?? (opts.root !== undefined);
  const checkAnhXaAhtn = opts.kiemAnhXaAhtn ?? opts.kiemAnhXa ?? (opts.root !== undefined);
  const checkSuaDoiDieu = opts.kiemSuaDoiDieu ?? (opts.root !== undefined);
  const checkFta = opts.kiemFta ?? opts.kiemXuatXuFta ?? (opts.root !== undefined);
  const checkPvtm = opts.kiemPvtm ?? opts.kiemPhongVeThuongMai ?? (opts.root !== undefined);
  const checkThuTuc = opts.kiemThuTuc ?? opts.kiemThuTucChuyenNganh ?? (opts.root !== undefined);
  const checkBienGioiShtt = opts.kiemBienGioiShtt ?? (opts.root !== undefined);
  const checkKtstqAeo = opts.kiemKtstqAeo ?? (opts.root !== undefined);
  const checkLoaiHinh = opts.kiemLoaiHinh ?? (opts.root !== undefined);
  const checkDream = opts.kiemDream ?? (opts.root !== undefined);
  const checkPhuLucBaiBo = opts.kiemPhuLucBaiBo ?? false;
  const loi = [];
  const canhBao = [];
  const L = (file, msg) => loi.push({ file, msg });
  const W = (file, msg) => canhBao.push({ file, msg });

  for (const e of so.loiDoc) L(e.file, `YAML hỏng: ${e.message}`);
  const nut = new Set(so.nutCay.map((n) => n.path));
  // Chấp nhận cả id-only (backward-compatible): mỗi nút được tham chiếu bằng id hoặc path đầy đủ.
  for (const n of so.nutCay) nut.add(n.id);
  const coQuan = new Set(so.coQuan.map((c) => c.ky_hieu));
  const idCay = new Map();
  for (const n of so.nutCay) {
    if (!/^[a-z0-9-]+$/.test(n.id)) L('registry/cay-xnk.yaml', `id nút "${n.id}" phải là chữ thường không dấu, gạch ngang`);
    if (idCay.has(n.path)) L('registry/cay-xnk.yaml', `trùng nút ${n.path}`);
    idCay.set(n.path, true);
  }

  for (const [k, ds] of so.theoKhoa) {
    if (ds.length > 1) L(ds.map((d) => d._file).join(', '), `trùng số hiệu (khoá ${k}) giữa ${ds.map((d) => d.so_hieu).join(' và ')} — gộp lại, sửa so_hieu_khac, hoặc ghi rõ năm nếu là hai quyết định khác năm`);
  }

  for (const d of so.vanBan) {
    const f = d._file;
    if (!d || typeof d !== 'object') { L(f, 'không phải object'); continue; }
    for (const kr of timKyTuKirin(d, '')) {
      L(f, `trường "${kr.path}" chứa ký tự chữ Kirin "${kr.ch}" (${kr.code}) — phải dùng chữ Latin`);
    }
    for (const k of Object.keys(d)) if (!k.startsWith('_') && !TRUONG.has(k)) W(f, `trường lạ "${k}"`);
    if (!d.so_hieu) L(f, 'thiếu so_hieu');
    if (d.so_hieu_khac != null && !Array.isArray(d.so_hieu_khac)) L(f, 'so_hieu_khac phải là danh sách');
    if (!d.ten) L(f, 'thiếu ten');
    if (!LOAI.includes(d.loai)) L(f, `loai "${d.loai}" không hợp lệ (${LOAI.join(', ')})`);
    if (!TINH_TRANG.includes(d.tinh_trang)) L(f, `tinh_trang "${d.tinh_trang}" không hợp lệ (${TINH_TRANG.join(', ')})`);
    if (d.loai_phan_loai != null) {
      if (!LOAI_PHAN_LOAI.includes(d.loai_phan_loai)) L(f, `loai_phan_loai "${d.loai_phan_loai}" không hợp lệ (${LOAI_PHAN_LOAI.join(', ')})`);
      if (d.loai_phan_loai_can_cu != null && (typeof d.loai_phan_loai_can_cu !== 'string' || !String(d.loai_phan_loai_can_cu).trim())) {
        L(f, 'loai_phan_loai_can_cu phải là chuỗi không rỗng khi có');
      }
      if (d.loai_phan_loai_ngay != null && !NGAY.test(String(d.loai_phan_loai_ngay))) L(f, 'loai_phan_loai_ngay phải dạng YYYY-MM-DD');
    }
    if (d.co_quan && !coQuan.has(d.co_quan)) L(f, `co_quan "${d.co_quan}" chưa có trong registry/co-quan.yaml`);
    for (const k of ['ngay_ban_hanh', 'hieu_luc_tu', 'het_hieu_luc_tu']) {
      if (d[k] != null && !NGAY.test(String(d[k]))) L(f, `${k} phải dạng YYYY-MM-DD`);
    }
    if (d.ngay_ban_hanh && d.hieu_luc_tu && d.hieu_luc_tu < d.ngay_ban_hanh) L(f, 'hieu_luc_tu trước ngay_ban_hanh');
    if (d.so_hieu) {
      const nam = String(d.ngay_ban_hanh || '').slice(0, 4) || null;
      const ky = slugTuSoHieu(d.so_hieu, nam);
      if (d._slug !== ky && !d._slug.startsWith(ky.replace(/-\d{4}$/, ''))) W(f, `tên file nên là ${ky}.yaml`);
    }
    if (!Array.isArray(d.nhanh) || !d.nhanh.length) L(f, 'thiếu nhanh (gắn ít nhất một nút cây, chưa biết thì "chua-phan-loai")');
    for (const n of d.nhanh || []) if (!nut.has(n)) L(f, `nhanh "${n}" không có trong registry/cay-xnk.yaml`);

    // Tình trạng ↔ ngày
    if (d.tinh_trang === 'CHUA_CO_HIEU_LUC' && d.hieu_luc_tu && d.hieu_luc_tu <= today) W(f, `ghi CHUA_CO_HIEU_LUC nhưng hieu_luc_tu ${d.hieu_luc_tu} đã qua`);
    if (d.tinh_trang === 'CON_HIEU_LUC' && d.het_hieu_luc_tu && d.het_hieu_luc_tu <= today) L(f, `ghi CON_HIEU_LUC nhưng het_hieu_luc_tu ${d.het_hieu_luc_tu} đã qua`);
    if (d.tinh_trang === 'HET_HIEU_LUC' && d.het_hieu_luc_tu && d.het_hieu_luc_tu > today) L(f, `ghi HET_HIEU_LUC nhưng het_hieu_luc_tu ${d.het_hieu_luc_tu} chưa tới`);

    // Quan hệ
    for (const [qh, arr] of Object.entries(d.quan_he || {})) {
      if (!QUAN_HE[qh]) { L(f, `quan_he "${qh}" không hợp lệ (${Object.keys(QUAN_HE).join(', ')})`); continue; }
      if (!Array.isArray(arr)) { L(f, `quan_he.${qh} phải là danh sách`); continue; }
      const seenQh = new Set();
      for (const raw of arr) {
        const c = chuanCanh(raw);
        if (!c) { L(f, `quan_he.${qh}: phần tử phải là số hiệu hoặc {so_hieu, pham_vi, tu_ngay, can_cu}`); continue; }
        const dupKey = `${khoa(c.so_hieu)}|${String(c.pham_vi || '').trim()}`;
        if (seenQh.has(dupKey)) W(f, `quan_he.${qh} trùng cạnh tới ${c.so_hieu}${c.pham_vi ? ` (${c.pham_vi})` : ''}`);
        seenQh.add(dupKey);
        if (khoa(c.so_hieu) === khoa(d.so_hieu)) L(f, `quan_he.${qh} trỏ vào chính nó`);
        if (c.tu_ngay && !NGAY.test(String(c.tu_ngay))) L(f, `quan_he.${qh}.tu_ngay phải dạng YYYY-MM-DD`);
        // Chiều đi & vai trò quan hệ: văn bản mới tác động văn bản cũ; văn bản dưới hướng dẫn văn bản trên; chỉ VBHN mới hợp nhất.
        if (qh === 'huong_dan' && LOAI_CAP_LUAT.has(d.loai)) {
          L(f, `quan_he.huong_dan không được xuất phát từ văn bản cấp ${d.loai} (${d.so_hieu} → ${c.so_hieu}) — văn bản dưới hướng dẫn văn bản trên`);
        }
        if (qh === 'hop_nhat' && d.loai !== 'VAN_BAN_HOP_NHAT') {
          L(f, `quan_he.hop_nhat chỉ hợp lệ cho VAN_BAN_HOP_NHAT (${d.loai} ${d.so_hieu} → ${c.so_hieu})`);
        }
        const t = so.theoKhoa.get(khoa(c.so_hieu))?.[0];
        if (d.ngay_ban_hanh && t?.ngay_ban_hanh && String(d.ngay_ban_hanh) < String(t.ngay_ban_hanh)) {
          L(f, `quan_he.${qh} đi ngược chiều thời gian: ${d.so_hieu} (${d.ngay_ban_hanh}) → ${t.so_hieu} (${t.ngay_ban_hanh})`);
        }
      }
    }

    // Nguồn + xác minh
    const nguon = d.nguon || [];
    for (const n of nguon) {
      if (!n?.url || !/^https?:\/\//.test(n.url)) L(f, 'nguon: mỗi mục cần url http(s)');
      if (n?.truy_cap && !NGAY.test(String(n.truy_cap))) L(f, 'nguon.truy_cap phải dạng YYYY-MM-DD');
    }
    const xm = d.xac_minh || {};
    if (!MUC_XAC_MINH.includes(xm.muc)) L(f, `xac_minh.muc "${xm.muc}" không hợp lệ (${MUC_XAC_MINH.join(', ')})`);
    if (xm.muc === 'NGUON_A' && !nguon.some((n) => bacNguon(n.url, so.nguon) === 'A')) L(f, 'xac_minh.muc = NGUON_A nhưng không có nguồn bậc A (registry/nguon-uy-tin.yaml)');
    if (xm.hieu_luc_da_doi_chieu === true && !nguon.some((n) => bacNguon(n.url, so.nguon) === 'A')) L(f, 'hieu_luc_da_doi_chieu = true cần ít nhất một nguồn bậc A');
    if (xm.chan != null) {
      if (typeof xm.chan !== 'object' || Array.isArray(xm.chan)) L(f, 'xac_minh.chan phải là object {ma, ngay, viec_tiep}');
      else {
        if (!CHAN_HIEU_LUC.includes(xm.chan.ma)) L(f, `xac_minh.chan.ma "${xm.chan.ma}" không hợp lệ (${CHAN_HIEU_LUC.join(', ')})`);
        if (!xm.chan.ngay || !NGAY.test(String(xm.chan.ngay))) L(f, 'xac_minh.chan.ngay phải dạng YYYY-MM-DD');
        if (!xm.chan.viec_tiep || !String(xm.chan.viec_tiep).trim()) L(f, 'xac_minh.chan.viec_tiep không được trống');
        const chuaCoToanVan = !d.toan_van || d.toan_van === 'chua_co';
        const chanChoPhepSauDoiChieu = xm.chan.ma === 'THIEU_PDF_A' || xm.chan.ma === 'SO_HIEU_LECH';
        if (xm.hieu_luc_da_doi_chieu === true && !(chanChoPhepSauDoiChieu && chuaCoToanVan)) L(f, 'không vừa hieu_luc_da_doi_chieu: true vừa có xac_minh.chan — xóa chan khi đã đối chiếu xong');
      }
    }
    // xac_minh.dieu_khoan: danh sách điều khoản có cấu trúc (cho hs-code-api). Mỗi entry bắt buộc có "dieu" (số nguyên) và "noi_dung" (chuỗi).
    if (xm.dieu_khoan != null) {
      if (!Array.isArray(xm.dieu_khoan)) L(f, 'xac_minh.dieu_khoan phải là danh sách');
      else for (let i = 0; i < xm.dieu_khoan.length; i++) {
        const it = xm.dieu_khoan[i];
        if (!it || typeof it !== 'object') L(f, `xac_minh.dieu_khoan[${i}] phải là object`);
        else {
          if (typeof it.dieu !== 'number' || !Number.isInteger(it.dieu) || it.dieu < 1) L(f, `xac_minh.dieu_khoan[${i}].dieu phải là số nguyên >= 1`);
          if (typeof it.noi_dung !== 'string' || !it.noi_dung.trim()) L(f, `xac_minh.dieu_khoan[${i}].noi_dung không được trống`);
        }
      }
    }
    // xac_minh.nguon_rieng_tu: map key (wco_compendium | ahtn_sen | ...) → chuỗi mô tả. Cho biết nguồn do bên thứ ba (hs-code-api) giữ riêng, không nạp vào kho công khai.
    if (xm.nguon_rieng_tu != null) {
      if (typeof xm.nguon_rieng_tu !== 'object' || Array.isArray(xm.nguon_rieng_tu)) L(f, 'xac_minh.nguon_rieng_tu phải là object {key: mô_tả}');
      else for (const [k, v] of Object.entries(xm.nguon_rieng_tu)) {
        if (typeof v !== 'string' || !v.trim()) L(f, `xac_minh.nguon_rieng_tu.${k} phải là chuỗi mô tả`);
      }
    }
  }

  // Phụ lục tách riêng: trỏ về văn bản mẹ (mã HS đã nằm ở mẹ — không tạo CSV riêng)
  for (const d of so.vanBan) {
    if (d.phu_luc_cua == null) continue;
    if (typeof d.phu_luc_cua !== 'string' || !d.phu_luc_cua.trim()) {
      L(d._file, 'phu_luc_cua phải là chuỗi số hiệu văn bản mẹ');
      continue;
    }
    const me = so.theoKhoa.get(khoa(d.phu_luc_cua))?.[0];
    if (!me) {
      L(d._file, `phu_luc_cua "${d.phu_luc_cua}" không có trong sổ`);
      continue;
    }
    if (!me.danh_muc_hs) {
      W(d._file, `phu_luc_cua trỏ ${d.phu_luc_cua} nhưng văn bản mẹ chưa có danh_muc_hs`);
    }
  }

  // Danh mục đã bị văn bản khác thay toàn bộ: trỏ về văn bản thay (bảng mã HS nằm ở đó)
  for (const d of so.vanBan) {
    if (d.danh_muc_thay_boi == null) continue;
    if (typeof d.danh_muc_thay_boi !== 'string' || !d.danh_muc_thay_boi.trim()) {
      L(d._file, 'danh_muc_thay_boi phải là chuỗi số hiệu văn bản thay danh mục');
      continue;
    }
    const moi = so.theoKhoa.get(khoa(d.danh_muc_thay_boi))?.[0];
    if (!moi) {
      L(d._file, `danh_muc_thay_boi "${d.danh_muc_thay_boi}" không có trong sổ`);
      continue;
    }
    if (!moi.danh_muc_hs) {
      W(d._file, `danh_muc_thay_boi trỏ ${d.danh_muc_thay_boi} nhưng văn bản thay chưa có danh_muc_hs`);
    }
  }

  // Văn bản danh mục không gắn mã HS trong bản gốc bậc A
  for (const d of so.vanBan) {
    if (d.danh_muc_khong_ma_hs == null) continue;
    if (typeof d.danh_muc_khong_ma_hs !== 'string' || !d.danh_muc_khong_ma_hs.trim()) {
      L(d._file, 'danh_muc_khong_ma_hs phải là chuỗi không rỗng mô tả căn cứ bản gốc không gắn mã HS');
      continue;
    }
    if (d.danh_muc_hs != null) {
      L(d._file, 'không khai đồng thời danh_muc_hs và danh_muc_khong_ma_hs');
    }
    if (d.xac_minh?.muc !== 'NGUON_A') {
      L(d._file, 'danh_muc_khong_ma_hs chỉ được khai khi xac_minh.muc = NGUON_A (đã đối chiếu bản gốc bậc A)');
    }
  }

  // Bảng danh mục mã HS (docs/luoc-do-danh-muc-hs.md)
  for (const d of so.vanBan) {
    const dm = d.danh_muc_hs;
    if (dm == null) continue;
    if (typeof dm !== 'object' || Array.isArray(dm)) { L(d._file, 'danh_muc_hs phải là object {tep, nguon, trich_boi, ngay}'); continue; }
    if (!/^danh-muc\/[a-z0-9-]+\.csv$/.test(String(dm.tep || ''))) L(d._file, 'danh_muc_hs.tep phải dạng danh-muc/<slug>.csv');
    if (dm.nguon != null && !/^https?:\/\//.test(String(dm.nguon))) L(d._file, 'danh_muc_hs.nguon phải là URL http(s) của bản có phụ lục');
    if (dm.ngay != null && !NGAY.test(String(dm.ngay))) L(d._file, 'danh_muc_hs.ngay phải dạng YYYY-MM-DD');
    if (dm.da_doi_chieu === true && !dm.nguon) L(d._file, 'danh_muc_hs.da_doi_chieu = true cần nguon (bản có phụ lục đã mở)');
    if (dm.phien_ban_ahtn != null && (typeof dm.phien_ban_ahtn !== 'string' || !PHIEN_BAN_AHTN.has(dm.phien_ban_ahtn))) {
      L(d._file, `danh_muc_hs.phien_ban_ahtn "${dm.phien_ban_ahtn}" không hợp lệ (AHTN_2017, AHTN_2022, AHTN_2028)`);
    }
  }
  const dsDanhMuc = napDanhMuc(so, root);
  for (const it of dsDanhMuc) for (const msg of kiemDinhDang(it)) L(it.vanBan._file, msg);
  if (checkPhuLucBaiBo) {
    // Hai bảng đang có PR mở dọn phụ lục đã bãi bỏ (#1333 cho 08-2023 và PR A #1336 cho 22-2018);
    // 01-2024-tt-bnnptnt.csv và toàn bộ các bảng còn lại không nằm trong map -> trần 0, chặn cứng L.
    const CHO_GOP_PHU_LUC_BAI_BO = new Map([
      ['danh-muc/08-2023-tt-bct.csv', 251],
      ['danh-muc/22-2018-tt-btttt.csv', 18],
    ]);
    const viPhamPl = kiemPhuLucDaBaiBo(so, dsDanhMuc, { today });
    const tongTheoTep = new Map();
    for (const v of viPhamPl) {
      tongTheoTep.set(v.tep, (tongTheoTep.get(v.tep) || 0) + v.so_dong);
    }
    for (const v of viPhamPl) {
      if (!CHO_GOP_PHU_LUC_BAI_BO.has(v.tep) || tongTheoTep.get(v.tep) > CHO_GOP_PHU_LUC_BAI_BO.get(v.tep)) {
        L(v.file, v.msg);
      } else {
        W(v.file, `${v.msg} (đang chờ gộp PR dọn bảng)`);
      }
    }
  }

  // Mỗi tệp CSV trong danh-muc/: số cột mỗi dòng phải bằng header (chống lệch cột → điểm mù giả);
  // riêng *-cas.csv kiểm thêm lược đồ 11 cột cố định, định dạng + checksum mod-10 mã CAS và tổ hợp (phu_luc, muc, nhom).
  const dmDir = join(root, 'danh-muc');
  try {
    for (const name of readdirSync(dmDir).filter((f) => f.endsWith('.csv')).sort()) {
      const tep = `danh-muc/${name}`;
      let raw;
      let rows;
      try {
        raw = readFileSync(join(dmDir, name), 'utf8');
        rows = docCsv(raw);
      }
      catch (e) { L(tep, `không đọc được: ${e.message}`); continue; }
      if (!rows.length) continue;
      const nCot = rows[0].length;
      rows.forEach((r, i) => {
        if (r.length !== nCot) L(tep, `dòng ${i + 1}: số cột ${r.length} khác header (${nCot})`);
      });
      if (name.endsWith('-cas.csv')) {
        for (const msg of kiemDanhMucCas(tep, raw)) L(tep, msg);
      }
    }
  } catch (e) {
    if (e && e.code !== 'ENOENT') L('danh-muc/', `không đọc được thư mục: ${e.message}`);
  }

  // Kiểm ánh xạ mã AHTN cũ → EN2022 và danh mục Tầng 2 theo mô tả (chỉ bật khi truyền root/opts hoặc chạy CLI trên ROOT
  // để không áp nhầm tệp của ROOT lên sổ giả lập trong bộ nhớ khi caller gọi kiemTra(mockSo, {})).
  if (checkAnhXaAhtn) {
    const tepAnhXa = 'registry/phien-ban-bieu-thue-mapping.yaml';
    if (existsSync(join(root, tepAnhXa))) {
      const anhXa = docAnhXaAhtn(root);
      if (!anhXa) L(tepAnhXa, 'YAML hỏng hoặc không phải object hợp lệ');
      else for (const msg of kiemAnhXaAhtn(anhXa, docBieuThue(root))) L(tepAnhXa, msg);
    }
  }
  if (checkChinhSachMoTa) {
    const tepMoTa = 'danh-muc/chinh-sach-mo-ta.yaml';
    if (existsSync(join(root, tepMoTa))) {
      try {
        const csMoTa = docChinhSachMoTa(root);
        for (const msg of kiemChinhSachMoTa(csMoTa, so)) L(tepMoTa, msg);
      } catch (e) {
        L(tepMoTa, `không đọc được: ${e.message.split('\n')[0]}`);
      }
    }
  }

  if (checkSuaDoiDieu) {
    const ktSd = kiemTraSuaDoiDieu(so, root);
    for (const e of ktSd.loi) L(e.file, e.msg);
    for (const w of ktSd.canhBao) W(w.file, w.msg);
  }

  if (checkFta) {
    const tepFta = 'registry/xuat-xu-fta.yaml';
    if (existsSync(join(root, tepFta))) {
      try {
        const ftaDoc = docXuatXuFta(root);
        for (const msg of kiemTraXuatXuFta(ftaDoc, so, root)) L(tepFta, msg);
      } catch (e) {
        L(tepFta, `không đọc được: ${e.message.split('\n')[0]}`);
      }
    }
  }

  if (checkPvtm) {
    const tepPvtm = 'registry/phong-ve-thuong-mai.yaml';
    if (existsSync(join(root, tepPvtm))) {
      try {
        const pvtmDoc = docPhongVeThuongMai(root);
        for (const msg of kiemTraPhongVeThuongMai(pvtmDoc, so)) L(tepPvtm, msg);
      } catch (e) {
        L(tepPvtm, `không đọc được: ${e.message.split('\n')[0]}`);
      }
    }
  }

  if (checkThuTuc) {
    const tepThuTuc = 'registry/thu-tuc-chuyen-nganh.yaml';
    if (existsSync(join(root, tepThuTuc))) {
      try {
        const thuTucDoc = docThuTucChuyenNganh(root);
        for (const msg of kiemTraThuTucChuyenNganh(thuTucDoc, so, root)) L(tepThuTuc, msg);
      } catch (e) {
        L(tepThuTuc, `không đọc được: ${e.message.split('\n')[0]}`);
      }
    }
  }

  if (checkBienGioiShtt) {
    const tepBg = 'registry/bien-gioi-van-chuyen.yaml';
    if (existsSync(join(root, tepBg))) {
      try {
        const bgDoc = docBienGioiVanChuyen(root);
        for (const msg of kiemTraBienGioiVanChuyen(bgDoc, so, root)) L(tepBg, msg);
      } catch (e) {
        L(tepBg, `không đọc được: ${e.message.split('\n')[0]}`);
      }
    }
    const tepShtt = 'registry/shtt-bien-gioi.yaml';
    if (existsSync(join(root, tepShtt))) {
      try {
        const shttDoc = docShttBienGioi(root);
        for (const msg of kiemTraShttBienGioi(shttDoc, so, root)) L(tepShtt, msg);
      } catch (e) {
        L(tepShtt, `không đọc được: ${e.message.split('\n')[0]}`);
      }
    }
  }

  if (checkKtstqAeo) {
    const tepKtstq = 'registry/ktstq-aeo.yaml';
    if (existsSync(join(root, tepKtstq))) {
      try {
        const ktstqDoc = docKtstqAeo(root);
        for (const msg of kiemTraKtstqAeo(ktstqDoc, so, root)) L(tepKtstq, msg);
      } catch (e) {
        L(tepKtstq, `không đọc được: ${e.message.split('\n')[0]}`);
      }
    }
  }

  if (checkLoaiHinh) {
    const tepLh = 'registry/loai-hinh-hai-quan.yaml';
    if (existsSync(join(root, tepLh))) {
      try {
        for (const msg of kiemTraLoaiHinhHaiQuan(so, root)) L(tepLh, msg);
      } catch (e) {
        L(tepLh, `không đọc được: ${e.message.split('\n')[0]}`);
      }
    }
  }

  if (checkDream) {
    const kqDream = kiemTraKhoDreamDeXuat(so, root);
    for (const e of kqDream.loi) L(e.file, e.msg);
  }

  // Chu trình thay thế (A thay B, B thay A)
  const { nguoc } = dungDoThi(so);
  for (const d of so.vanBan) {
    for (const raw of d.quan_he?.thay_the || []) {
      const c = chuanCanh(raw);
      const back = nguoc.get(khoa(d.so_hieu))?.bi_thay_the_boi || [];
      if (c && back.some((b) => khoa(b.tu) === khoa(c.so_hieu))) L(d._file, `chu trình thay thế với ${c.so_hieu}`);
    }
  }
  return { loi, canhBao, soVanBan: so.vanBan.length };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const r = kiemTra(napSo(), { root: ROOT, kiemChinhSachMoTa: true, kiemAnhXaAhtn: true, kiemSuaDoiDieu: true, kiemFta: true, kiemPvtm: true, kiemThuTuc: true, kiemBienGioiShtt: true, kiemKtstqAeo: true, kiemLoaiHinh: true, kiemDream: true, kiemPhuLucBaiBo: true });
  if (process.argv.includes('--json')) console.log(JSON.stringify(r, null, 2));
  else {
    for (const w of r.canhBao) console.log(`CẢNH BÁO ${w.file}: ${w.msg}`);
    for (const e of r.loi) console.log(`LỖI     ${e.file}: ${e.msg}`);
    console.log(`\n${r.soVanBan} văn bản · ${r.loi.length} lỗi · ${r.canhBao.length} cảnh báo`);
  }
  process.exit(r.loi.length ? 1 : 0);
}
