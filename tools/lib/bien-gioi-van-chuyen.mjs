// Dựng và kiểm chuẩn gói dist/bien-gioi-van-chuyen.json (chuan_bien_gioi: bien-gioi-van-chuyen@1, lop_du_lieu: LUAT).
// Phục vụ trực tiếp cho oz-freight-api và ho-so-tuan-thu@1:
//   - Cửa khẩu nhập bắt buộc (QĐ 31/2026/QĐ-TTg + danh-muc/31-2026-qd-ttg.csv)
//   - Thương mại biên giới, cửa khẩu phụ, lối mở (NĐ 14/2018, NĐ 122/2024, TT 33/2025/TT-BCT)
//   - Vận chuyển chịu sự giám sát hải quan (OLA), quá cảnh và trung chuyển cảng biển.
// Tuyệt đối không chứa dữ liệu khách hàng hay bảng tính thuế/cước vận tải nội bộ.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import yaml from 'js-yaml';
import { ROOT, khoa, bacNguon, homNay, LUOC_DO_PHIEN_BAN } from './registry.mjs';
import { LOP_DU_LIEU, tinhVanTay, idDieuKhoan } from './van-tay.mjs';
import { docCsv } from './danh-muc.mjs';
import { docDieuKhoanDayDu } from './dieu-khoan-dist.mjs';

export const CHUAN_BIEN_GIOI_VAN_CHUYEN = 'bien-gioi-van-chuyen@1';
export const GIAY_PHEP = 'CC BY 4.0 — https://creativecommons.org/licenses/by/4.0/';
export const MIEN_TRU = 'Tham khảo, không phải tư vấn pháp lý. Xem và đối chiếu văn bản gốc nguồn bậc A trước khi áp dụng.';

export const PHUONG_THUC_CHUAN = Object.freeze([
  'DUONG_BIEN',
  'DUONG_HANG_KHONG',
  'DUONG_SAT',
  'DUONG_BO',
  'DUONG_THUY_NOI_DIA',
  'BUU_CHINH_CHUYEN_PHAT_NHANH',
]);

function taoTapIdDieuKhoan(root) {
  const { fullBySlug } = docDieuKhoanDayDu(root);
  const ids = new Set();
  for (const [slug, items] of fullBySlug.entries()) {
    for (const c of items) {
      ids.add(idDieuKhoan(slug, c.dieu, c.khoan, c.diem));
      if (c.dieu != null) ids.add(idDieuKhoan(slug, c.dieu));
    }
  }
  return ids;
}

function tomTatVb(soHieu, so) {
  const d = (so?.theoKhoa || so?.byKhoa)?.get(khoa(soHieu))?.[0] || null;
  const ds = (d?.nguon || []).filter((n) => n?.url && bacNguon(n.url, so?.nguon || {}) === 'A');
  const pdf = ds.find((n) => /\.pdf(?:$|\?)/i.test(n.url) || /\/file\//i.test(n.url));
  return {
    so_hieu: d?.so_hieu || soHieu,
    ten: d?.ten || null,
    tinh_trang: d?.tinh_trang || null,
    hieu_luc_tu: d?.hieu_luc_tu ?? null,
    het_hieu_luc_tu: d?.het_hieu_luc_tu ?? null,
    nguon_bac_a: (pdf || ds[0])?.url || null,
  };
}

function docDanhMuc312026(root = ROOT) {
  const tep = join(root, 'danh-muc', '31-2026-qd-ttg.csv');
  if (!existsSync(tep)) return [];
  const rows = docCsv(readFileSync(tep, 'utf8'));
  if (rows.length < 2) return [];
  const header = rows[0].map((h) => String(h || '').trim());
  const idx = (name) => header.indexOf(name);
  const iMa = idx('ma_hs');
  const iMoTa = idx('mo_ta');
  const iNhom = idx('nhom');
  const iPhuLuc = idx('phu_luc');
  const iDk = idx('dieu_kien');
  const iTrang = idx('trang');
  const out = [];
  for (let r = 1; r < rows.length; r += 1) {
    const row = rows[r];
    const maGoc = String(row[iMa] || '').trim();
    const maSo = maGoc.replace(/\D/g, '');
    if (!maSo) continue;
    out.push({
      ma_hs: maSo,
      ma_hs_goc: maGoc,
      mo_ta: String(row[iMoTa] || '').trim(),
      nhom: String(row[iNhom] || '').trim() || null,
      phu_luc: String(row[iPhuLuc] || '').trim() || null,
      dieu_kien: String(row[iDk] || '').trim() || null,
      trang_pdf: iTrang >= 0 && row[iTrang] ? Number(row[iTrang]) || null : null,
    });
  }
  return out;
}

/** Đọc tệp registry/bien-gioi-van-chuyen.yaml; trả null nếu không tồn tại. */
export function docBienGioiVanChuyen(root = ROOT) {
  const tep = join(root, 'registry', 'bien-gioi-van-chuyen.yaml');
  if (!existsSync(tep)) return null;
  const parsed = yaml.load(readFileSync(tep, 'utf8'), { schema: yaml.CORE_SCHEMA });
  return parsed ?? null;
}

/** Kiểm chuẩn dữ liệu biên giới & vận chuyển đối với sổ đăng ký và kho điều khoản. Trả mảng lỗi (`[]` nếu sạch). */
export function kiemTraBienGioiVanChuyen(doc, so, root = ROOT) {
  const loi = [];
  if (!doc || typeof doc !== 'object') {
    loi.push('registry/bien-gioi-van-chuyen.yaml phải là object hợp lệ');
    return loi;
  }
  if (doc.chuan_bien_gioi !== CHUAN_BIEN_GIOI_VAN_CHUYEN) {
    loi.push(`chuan_bien_gioi phải là "${CHUAN_BIEN_GIOI_VAN_CHUYEN}"`);
  }
  const clauseIds = taoTapIdDieuKhoan(root);
  const theoKhoa = so?.theoKhoa || so?.byKhoa;
  const checkVbVaDieu = (soHieu, idDieu, ctx) => {
    if (!soHieu || !theoKhoa?.has(khoa(soHieu))) {
      loi.push(`${ctx}: so_hieu "${soHieu}" không tồn tại trong registry/van-ban/`);
    }
    if (idDieu && !clauseIds.has(idDieu)) {
      loi.push(`${ctx}: id_dieu "${idDieu}" không tồn tại trong data/dieu-khoan-day-du/`);
    }
  };

  const ck = doc.cua_khau_nhap_bat_buoc;
  if (!ck || typeof ck !== 'object') {
    loi.push('thiếu cua_khau_nhap_bat_buoc');
  } else {
    checkVbVaDieu(ck.van_ban_chinh, null, 'cua_khau_nhap_bat_buoc.van_ban_chinh');
    checkVbVaDieu(ck.thay_the_van_ban, null, 'cua_khau_nhap_bat_buoc.thay_the_van_ban');
    for (const [i, cc] of (ck.can_cu_phap_ly || []).entries()) {
      checkVbVaDieu(cc?.so_hieu, cc?.id_dieu, `cua_khau_nhap_bat_buoc.can_cu_phap_ly[${i}]`);
    }
    for (const pt of PHUONG_THUC_CHUAN) {
      if (!(ck.dinh_nghia_cua_khau_theo_phuong_thuc || []).some((x) => x?.phuong_thuc === pt)) {
        loi.push(`cua_khau_nhap_bat_buoc.dinh_nghia_cua_khau_theo_phuong_thuc thiếu phương thức ${pt}`);
      }
    }
    for (const [i, dn] of (ck.dinh_nghia_cua_khau_theo_phuong_thuc || []).entries()) {
      if (dn?.id_dieu && !clauseIds.has(dn.id_dieu)) {
        loi.push(`dinh_nghia_cua_khau_theo_phuong_thuc[${i}]: id_dieu "${dn.id_dieu}" không tồn tại`);
      }
    }
    for (const [i, ex] of (ck.truong_hop_mien_cua_khau_bat_buoc || []).entries()) {
      if (ex?.id_dieu && !clauseIds.has(ex.id_dieu)) {
        loi.push(`truong_hop_mien_cua_khau_bat_buoc[${i}]: id_dieu "${ex.id_dieu}" không tồn tại`);
      }
    }
    if (!ck.tep_danh_muc_hs || !existsSync(join(root, ck.tep_danh_muc_hs))) {
      loi.push(`không tìm thấy tệp danh mục cửa khẩu nhập "${ck.tep_danh_muc_hs}"`);
    }
  }

  const tmb = doc.thuong_mai_bien_gioi_va_cua_khau_phu;
  if (!tmb || typeof tmb !== 'object') {
    loi.push('thiếu thuong_mai_bien_gioi_va_cua_khau_phu');
  } else {
    for (const [i, vb] of (tmb.van_ban_khung || []).entries()) {
      checkVbVaDieu(vb?.so_hieu, vb?.id_dieu, `thuong_mai_bien_gioi.van_ban_khung[${i}]`);
    }
  }

  const cds = Array.isArray(doc.che_do_van_chuyen_hai_quan) ? doc.che_do_van_chuyen_hai_quan : [];
  for (const reqMode of ['VAN_CHUYEN_CHIU_GIAM_SAT_HAI_QUAN', 'QUA_CANH', 'TRUNG_CHUYEN']) {
    if (!cds.some((c) => c?.ma_che_do === reqMode)) {
      loi.push(`che_do_van_chuyen_hai_quan thiếu chế độ bắt buộc ${reqMode}`);
    }
  }
  for (const [i, cd] of cds.entries()) {
    for (const [j, vb] of (cd?.van_ban_ap_dung || []).entries()) {
      checkVbVaDieu(vb?.so_hieu, vb?.id_dieu, `che_do_van_chuyen_hai_quan[${i}].van_ban_ap_dung[${j}]`);
    }
  }
  return loi;
}

/** Dựng gói JSON chuẩn bien-gioi-van-chuyen@1 (để ghi dist/bien-gioi-van-chuyen.json hoặc dùng in-memory). */
export function dungBienGioiVanChuyen(so, root = ROOT, today = homNay()) {
  const raw = docBienGioiVanChuyen(root) || {};
  const danhMucHs = docDanhMuc312026(root);
  const ck = raw.cua_khau_nhap_bat_buoc || {};
  const nhomHsSet = new Set(danhMucHs.map((x) => String(x.nhom || '').split('.')[0]).filter(Boolean));
  for (const khongMa of ck.nhom_khong_in_ma_hs || []) {
    if (khongMa?.nhom) nhomHsSet.add(String(khongMa.nhom));
  }

  const cuaKhauNhapBatBuoc = {
    van_ban_chinh: ck.van_ban_chinh ? tomTatVb(ck.van_ban_chinh, so) : null,
    thay_the_van_ban: ck.thay_the_van_ban ? tomTatVb(ck.thay_the_van_ban, so) : null,
    hieu_luc_tu: ck.hieu_luc_tu || null,
    tep_danh_muc_hs: ck.tep_danh_muc_hs || null,
    can_cu_phap_ly: (ck.can_cu_phap_ly || []).map((c) => ({
      ...tomTatVb(c.so_hieu, so),
      id_dieu: c.id_dieu || null,
      vai_tro: c.vai_tro || null,
    })),
    dinh_nghia_cua_khau_theo_phuong_thuc: ck.dinh_nghia_cua_khau_theo_phuong_thuc || [],
    quy_tac_van_don_hon_hop: ck.quy_tac_van_don_hon_hop || null,
    nhom_khong_in_ma_hs: ck.nhom_khong_in_ma_hs || [],
    truong_hop_mien_cua_khau_bat_buoc: ck.truong_hop_mien_cua_khau_bat_buoc || [],
  };

  const tmb = raw.thuong_mai_bien_gioi_va_cua_khau_phu || {};
  const thuongMaiBienGioi = {
    van_ban_khung: (tmb.van_ban_khung || []).map((v) => ({
      ...tomTatVb(v.so_hieu, so),
      id_dieu: v.id_dieu || null,
      noi_dung_chinh: v.noi_dung_chinh || '',
    })),
    nhom_chuong_duoc_phep_cua_khau_phu: tmb.nhom_chuong_duoc_phep_cua_khau_phu || [],
    quy_tac_ma_hs_33_2025: tmb.quy_tac_ma_hs_33_2025 || [],
    bat_buoc_kiem_dich_attp: tmb.bat_buoc_kiem_dich_attp || '',
  };

  const cheDoVanChuyen = (raw.che_do_van_chuyen_hai_quan || []).map((cd) => ({
    ...cd,
    van_ban_ap_dung: (cd.van_ban_ap_dung || []).map((v) => ({
      ...tomTatVb(v.so_hieu, so),
      id_dieu: v.id_dieu || null,
    })),
  }));

  const payloadKhongVan = {
    luoc_do_phien_ban: LUOC_DO_PHIEN_BAN,
    chuan_bien_gioi: CHUAN_BIEN_GIOI_VAN_CHUYEN,
    ngay_dung: today,
    lop_du_lieu: LOP_DU_LIEU.LUAT,
    doi_tac_tieu_thu: ['oz-freight-api', 'erp-xnk', 'ozplugin'],
    ghi_nguon: GIAY_PHEP,
    mien_tru: MIEN_TRU,
    thong_ke: {
      so_dong_hs_31_2026: danhMucHs.length,
      so_nhom_31_2026: nhomHsSet.size,
      so_ngoai_le_cua_khau: cuaKhauNhapBatBuoc.truong_hop_mien_cua_khau_bat_buoc.length,
      so_chuong_cua_khau_phu_33_2025: thuongMaiBienGioi.nhom_chuong_duoc_phep_cua_khau_phu.length,
      so_che_do_van_chuyen: cheDoVanChuyen.length,
    },
    cua_khau_nhap_bat_buoc: cuaKhauNhapBatBuoc,
    danh_muc_hs_cua_khau_bat_buoc: danhMucHs,
    thuong_mai_bien_gioi_va_cua_khau_phu: thuongMaiBienGioi,
    che_do_van_chuyen_hai_quan: cheDoVanChuyen,
  };

  return {
    ...payloadKhongVan,
    van: tinhVanTay(payloadKhongVan),
  };
}

const MA_LOAI_HINH_CHUNG = new Set(['A11', 'A12', 'H11']);

function kiemTraMaHsCuaKhauPhu332025(maSo, tmb) {
  const chuongHs = maSo.length >= 2 ? maSo.slice(0, 2) : null;
  if (!chuongHs) return { duocPhep: false, moTaQuyTac: null };
  const quyTacList = Array.isArray(tmb?.quy_tac_ma_hs_33_2025) ? tmb.quy_tac_ma_hs_33_2025 : [];
  if (!quyTacList.length) {
    const ok = (tmb?.nhom_chuong_duoc_phep_cua_khau_phu || []).includes(chuongHs);
    return { duocPhep: ok, moTaQuyTac: null };
  }
  const rule = quyTacList.find((r) => r?.chuong === chuongHs);
  if (!rule) return { duocPhep: false, moTaQuyTac: null };

  if (rule.loai_pham_vi === 'TOAN_BO') {
    return { duocPhep: true, moTaQuyTac: rule.mo_ta || null };
  }
  if (maSo.length < 4) {
    return {
      duocPhep: false,
      moTaQuyTac: rule.mo_ta || `Chương ${chuongHs} chỉ áp dụng có điều kiện — cần đủ mã HS 4–8 số để đối chiếu.`,
    };
  }
  const nhom4 = maSo.slice(0, 4);
  if (rule.loai_pham_vi === 'CHI_GOM') {
    const ok = (rule.tien_to_cho_phep || []).some((p) => maSo.startsWith(String(p)));
    return { duocPhep: ok, moTaQuyTac: rule.mo_ta || null };
  }
  if (rule.loai_pham_vi === 'TRU_NHOM') {
    const excluded = (rule.tien_to_loai_tru || []).some((p) => maSo.startsWith(String(p)));
    return { duocPhep: !excluded, moTaQuyTac: rule.mo_ta || null };
  }
  if (rule.loai_pham_vi === 'TRU_KHOANG') {
    const excluded = (rule.khoang_loai_tru || []).some(([a, b]) => nhom4 >= String(a) && nhom4 <= String(b));
    return { duocPhep: !excluded, moTaQuyTac: rule.mo_ta || null };
  }
  return { duocPhep: false, moTaQuyTac: rule.mo_ta || null };
}

/**
 * Tra cứu ràng buộc cửa khẩu nhập, cửa khẩu phụ và chế độ vận chuyển theo mã HS & phương thức vận tải.
 * Dùng chung cho `ho-so-tuan-thu@1` và các client `oz-freight-api`.
 */
export function traBienGioiTheoHsVaPhuongThuc(bienGioiDist, opts = {}) {
  const maSo = String(opts.ma_hs || '').replace(/\D/g, '');
  const phuongThuc = opts.phuong_thuc_van_tai
    ? String(opts.phuong_thuc_van_tai).trim().toUpperCase()
    : null;
  const loaiHinh = opts.loai_hinh_to_khai
    ? String(opts.loai_hinh_to_khai).trim().toUpperCase()
    : null;
  const mucDich = opts.muc_dich_nhap
    ? String(opts.muc_dich_nhap).trim().toUpperCase()
    : null;

  const dm = Array.isArray(bienGioiDist?.danh_muc_hs_cua_khau_bat_buoc)
    ? bienGioiDist.danh_muc_hs_cua_khau_bat_buoc
    : [];
  const dongKhop = [];
  if (maSo.length >= 4) {
    for (const row of dm) {
      const k = String(row.ma_hs || '');
      if (!k) continue;
      if (maSo.startsWith(k) || k.startsWith(maSo)) {
        dongKhop.push(row);
      }
    }
  }

  const ck = bienGioiDist?.cua_khau_nhap_bat_buoc || {};
  const quyTacPt = phuongThuc
    ? (ck.dinh_nghia_cua_khau_theo_phuong_thuc || []).find((x) => x.phuong_thuc === phuongThuc) || null
    : null;

  const tatCaNgoaiLe = ck.truong_hop_mien_cua_khau_bat_buoc || [];
  const ngoaiLeKhop = tatCaNgoaiLe.filter((ex) => {
    if (Array.isArray(ex.ma_hs_ap_dung) && ex.ma_hs_ap_dung.length > 0) {
      if (!ex.ma_hs_ap_dung.some((p) => maSo.startsWith(String(p)))) return false;
    }
    if (phuongThuc && Array.isArray(ex.phuong_thuc_van_tai) && ex.phuong_thuc_van_tai.includes(phuongThuc)) {
      return true;
    }
    if (mucDich) {
      return Array.isArray(ex.muc_dich_ap_dung) && ex.muc_dich_ap_dung.includes(mucDich);
    }
    if (loaiHinh && !MA_LOAI_HINH_CHUNG.has(loaiHinh) && Array.isArray(ex.loai_hinh_goi_y) && ex.loai_hinh_goi_y.includes(loaiHinh)) {
      return true;
    }
    return false;
  });

  const thuocPhuLuc = dongKhop.length > 0;
  const chuongHs = maSo.length >= 2 ? maSo.slice(0, 2) : null;
  const tmb = bienGioiDist?.thuong_mai_bien_gioi_va_cua_khau_phu || {};
  const { duocPhep: duocCuaKhauPhu, moTaQuyTac: moTaQuyTac33 } = kiemTraMaHsCuaKhauPhu332025(maSo, tmb);

  const duocMienChuyenCuaKhau = thuocPhuLuc && ngoaiLeKhop.length > 0;
  let canhBaoCuaKhauPhu = null;
  if (thuocPhuLuc && !duocMienChuyenCuaKhau) {
    if (phuongThuc === 'DUONG_BO' || phuongThuc === 'DUONG_THUY_NOI_DIA' || phuongThuc === 'DUONG_SAT') {
      canhBaoCuaKhauPhu = `Hàng thuộc Phụ lục QĐ 31/2026/QĐ-TTg: BẮT BUỘC làm thủ tục tại cửa khẩu nhập (${quyTacPt?.cua_khau_nhap_cho_phep ? quyTacPt.cua_khau_nhap_cho_phep.charAt(0).toLowerCase() + quyTacPt.cua_khau_nhap_cho_phep.slice(1) : 'cửa khẩu quốc tế / cửa khẩu chính'}), KHÔNG được thông quan qua cửa khẩu phụ hoặc lối mở biên giới.`;
    } else {
      canhBaoCuaKhauPhu = `Hàng thuộc Phụ lục QĐ 31/2026/QĐ-TTg: phải làm thủ tục tại hải quan cửa khẩu nhập${quyTacPt ? ` (${quyTacPt.cua_khau_nhap_cho_phep})` : ''}, không chuyển cửa khẩu về nội địa trừ trường hợp thuộc khoản 3 Điều 3.`;
    }
  } else if ((phuongThuc === 'DUONG_BO' || phuongThuc === 'DUONG_THUY_NOI_DIA') && chuongHs && !duocCuaKhauPhu) {
    const chiTietQuyTac = moTaQuyTac33 ? ` (${moTaQuyTac33})` : '';
    canhBaoCuaKhauPhu = `Mã HS ${maSo || chuongHs} KHÔNG thuộc danh mục hàng hóa mua bán qua cửa khẩu phụ/lối mở biên giới theo Phụ lục Thông tư 33/2025/TT-BCT${chiTietQuyTac} — chỉ đi qua cửa khẩu quốc tế hoặc cửa khẩu chính theo Nghị định 14/2018/NĐ-CP.`;
  }

  let cheDoGoiY = 'VAN_CHUYEN_CHIU_GIAM_SAT_HAI_QUAN';
  if (mucDich === 'TRUNG_CHUYEN' && (!phuongThuc || phuongThuc === 'DUONG_BIEN')) {
    cheDoGoiY = 'TRUNG_CHUYEN';
  } else if (mucDich === 'QUA_CANH' || mucDich === 'KHO_NGOAI_QUAN_QUA_CANH' || loaiHinh === 'C21') {
    cheDoGoiY = 'QUA_CANH';
  }
  const cdObj = (bienGioiDist?.che_do_van_chuyen_hai_quan || []).find((c) => c.ma_che_do === cheDoGoiY) || null;

  return {
    chuan_bien_gioi: bienGioiDist?.chuan_bien_gioi || CHUAN_BIEN_GIOI_VAN_CHUYEN,
    van_ban_chinh: '31/2026/QĐ-TTg',
    thuoc_phu_luc_31_2026: thuocPhuLuc,
    duoc_mien_cua_khau_bat_buoc: duocMienChuyenCuaKhau,
    dong_khop: dongKhop,
    phuong_thuc_van_tai: phuongThuc,
    cua_khau_cho_phep: quyTacPt?.cua_khau_nhap_cho_phep || null,
    quy_tac_van_don_hon_hop: ck.quy_tac_van_don_hon_hop?.mo_ta || null,
    canh_bao_cua_khau_phu: canhBaoCuaKhauPhu,
    duoc_phep_cua_khau_phu_33_2025: Boolean(duocCuaKhauPhu && !thuocPhuLuc),
    ngoai_le_mien_cua_khau_khop: ngoaiLeKhop,
    ngoai_le_tham_khao_khac: tatCaNgoaiLe.filter((x) => !ngoaiLeKhop.includes(x)).slice(0, 5),
    che_do_van_chuyen_goi_y: cdObj
      ? {
          ma_che_do: cdObj.ma_che_do,
          ten: cdObj.ten,
          thoi_han_toi_da_ngay: cdObj.thoi_han_toi_da_ngay ?? null,
          luu_y_van_hanh: cdObj.luu_y_van_hanh,
        }
      : null,
  };
}
