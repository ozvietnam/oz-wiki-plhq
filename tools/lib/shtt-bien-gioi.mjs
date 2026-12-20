// Dựng và kiểm chuẩn gói dist/shtt-bien-gioi.json (chuan_shtt_bien_gioi: shtt-bien-gioi@1, lop_du_lieu: LUAT).
// Phục vụ trực tiếp cho oz-shtt và ho-so-tuan-thu@1:
//   - Giám sát, chủ động tạm dừng & tạm dừng thông quan SHTT theo yêu cầu (54/2014/QH13, 50/2005/QH11, 07/2022/QH15, 13/2015, 13/2020, 06/2026/TT-BTC)
//   - Ghi nhãn gốc thông quan, nhãn phụ tiếng Việt, nhãn điện tử & TMĐT (NĐ 37/2026/NĐ-CP)
// Tuyệt đối không chứa dữ liệu khách hàng, danh sách nhãn hiệu tư nhân hay thuật toán nhận diện ảnh.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import yaml from 'js-yaml';
import { ROOT, khoa, bacNguon, homNay, LUOC_DO_PHIEN_BAN } from './registry.mjs';
import { LOP_DU_LIEU, tinhVanTay, idDieuKhoan } from './van-tay.mjs';
import { docDieuKhoanDayDu } from './dieu-khoan-dist.mjs';

export const CHUAN_SHTT_BIEN_GIOI = 'shtt-bien-gioi@1';
export const GIAY_PHEP = 'CC BY 4.0 — https://creativecommons.org/licenses/by/4.0/';
export const MIEN_TRU = 'Tham khảo, không phải tư vấn pháp lý. Xem và đối chiếu văn bản gốc nguồn bậc A trước khi áp dụng.';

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

/** Đọc tệp registry/shtt-bien-gioi.yaml; trả null nếu không tồn tại. */
export function docShttBienGioi(root = ROOT) {
  const tep = join(root, 'registry', 'shtt-bien-gioi.yaml');
  if (!existsSync(tep)) return null;
  const parsed = yaml.load(readFileSync(tep, 'utf8'), { schema: yaml.CORE_SCHEMA });
  return parsed ?? null;
}

/** Kiểm chuẩn dữ liệu SHTT biên giới & ghi nhãn đối với sổ đăng ký và kho điều khoản. */
export function kiemTraShttBienGioi(doc, so, root = ROOT) {
  const loi = [];
  if (!doc || typeof doc !== 'object') {
    loi.push('registry/shtt-bien-gioi.yaml phải là object hợp lệ');
    return loi;
  }
  if (doc.chuan_shtt_bien_gioi !== CHUAN_SHTT_BIEN_GIOI) {
    loi.push(`chuan_shtt_bien_gioi phải là "${CHUAN_SHTT_BIEN_GIOI}"`);
  }
  const clauseIds = taoTapIdDieuKhoan(root);
  const theoKhoa = so?.theoKhoa || so?.byKhoa;
  const checkVbVaDieu = (soHieu, idDieu, ctx) => {
    if (soHieu && !theoKhoa?.has(khoa(soHieu))) {
      loi.push(`${ctx}: so_hieu "${soHieu}" không tồn tại trong registry/van-ban/`);
    }
    if (idDieu && !clauseIds.has(idDieu)) {
      loi.push(`${ctx}: id_dieu "${idDieu}" không tồn tại trong data/dieu-khoan-day-du/`);
    }
  };

  const gs = doc.giam_sat_va_tam_dung_thong_quan_shtt;
  if (!gs || typeof gs !== 'object') {
    loi.push('thiếu giam_sat_va_tam_dung_thong_quan_shtt');
  } else {
    for (const [i, vb] of (gs.van_ban_khung || []).entries()) {
      checkVbVaDieu(vb?.so_hieu, vb?.id_dieu, `giam_sat.van_ban_khung[${i}]`);
    }
    for (const reqProc of [
      'NOP_DON_KIEM_TRA_GIAM_SAT_SHTT',
      'TAM_DUNG_LAM_THU_TUC_HAI_QUAN_THEO_YEU_CAU',
      'CHU_DONG_TAM_DUNG_VA_TMDT_BIEN_GIOI',
    ]) {
      if (!(gs.quy_trinh_nghiep_vu || []).some((p) => p?.ma_quy_trinh === reqProc)) {
        loi.push(`giam_sat.quy_trinh_nghiep_vu thiếu quy trình ${reqProc}`);
      }
    }
    for (const [i, p] of (gs.quy_trinh_nghiep_vu || []).entries()) {
      if (p?.id_dieu && !clauseIds.has(p.id_dieu)) {
        loi.push(`quy_trinh_nghiep_vu[${i}]: id_dieu "${p.id_dieu}" không tồn tại`);
      }
      if (p?.can_cu_bo_sung && !clauseIds.has(p.can_cu_bo_sung)) {
        loi.push(`quy_trinh_nghiep_vu[${i}]: can_cu_bo_sung "${p.can_cu_bo_sung}" không tồn tại`);
      }
      if (p?.can_cu_tmdt && !clauseIds.has(p.can_cu_tmdt)) {
        loi.push(`quy_trinh_nghiep_vu[${i}]: can_cu_tmdt "${p.can_cu_tmdt}" không tồn tại`);
      }
      if (p?.khoan_bao_dam?.id_dieu && !clauseIds.has(p.khoan_bao_dam.id_dieu)) {
        loi.push(`quy_trinh_nghiep_vu[${i}].khoan_bao_dam: id_dieu "${p.khoan_bao_dam.id_dieu}" không tồn tại`);
      }
    }
    for (const [i, ct] of (gs.che_tai_vi_pham_shtt || []).entries()) {
      checkVbVaDieu(ct?.so_hieu, ct?.id_dieu, `che_tai_vi_pham_shtt[${i}]`);
    }
    const pb = gs.phan_biet_nhap_khau_song_song_va_hang_gia_mao;
    if (pb && typeof pb === 'object') {
      for (const [kPb, itemPb] of Object.entries(pb)) {
        if (!itemPb || typeof itemPb !== 'object') continue;
        for (const fId of ['id_dieu', 'can_cu_tiep_tuc_thong_quan', 'can_cu_xu_phat']) {
          if (itemPb[fId] && !clauseIds.has(itemPb[fId])) {
            loi.push(`phan_biet_nhap_khau_song_song_va_hang_gia_mao.${kPb}.${fId} "${itemPb[fId]}" không tồn tại`);
          }
        }
      }
    }
  }

  const gn = doc.ghi_nhan_hang_hoa_nhap_khau_va_xuat_xu;
  if (!gn || typeof gn !== 'object') {
    loi.push('thiếu ghi_nhan_hang_hoa_nhap_khau_va_xuat_xu');
  } else {
    checkVbVaDieu(gn.van_ban_hien_hanh, gn.nhan_goc_khi_thong_quan?.id_dieu, 'ghi_nhan.van_ban_hien_hanh');
    for (const oldSh of gn.thay_the_van_ban || []) {
      checkVbVaDieu(oldSh, null, 'ghi_nhan.thay_the_van_ban');
    }
    if (gn.nhan_phu_tieng_viet_truoc_luu_thong?.id_dieu && !clauseIds.has(gn.nhan_phu_tieng_viet_truoc_luu_thong.id_dieu)) {
      loi.push(`nhan_phu.id_dieu "${gn.nhan_phu_tieng_viet_truoc_luu_thong.id_dieu}" không tồn tại`);
    }
    if (gn.nhan_phu_tieng_viet_truoc_luu_thong?.can_cu_bo_sung && !clauseIds.has(gn.nhan_phu_tieng_viet_truoc_luu_thong.can_cu_bo_sung)) {
      loi.push(`nhan_phu.can_cu_bo_sung "${gn.nhan_phu_tieng_viet_truoc_luu_thong.can_cu_bo_sung}" không tồn tại`);
    }
    for (const [i, m] of (gn.truong_hop_mien_ghi_nhan_hoac_mien_nhan_phu || []).entries()) {
      if (m?.id_dieu && !clauseIds.has(m.id_dieu)) {
        loi.push(`truong_hop_mien[${i}]: id_dieu "${m.id_dieu}" không tồn tại`);
      }
    }
    if (gn.chuyen_tiep_nhan_cu?.id_dieu && !clauseIds.has(gn.chuyen_tiep_nhan_cu.id_dieu)) {
      loi.push(`chuyen_tiep_nhan_cu.id_dieu "${gn.chuyen_tiep_nhan_cu.id_dieu}" không tồn tại`);
    }
  }
  return loi;
}

/** Dựng gói JSON chuẩn shtt-bien-gioi@1 (xuất ra dist/shtt-bien-gioi.json hoặc dùng in-memory). */
export function dungShttBienGioi(so, root = ROOT, today = homNay()) {
  const raw = docShttBienGioi(root) || {};
  const gs = raw.giam_sat_va_tam_dung_thong_quan_shtt || {};
  const gn = raw.ghi_nhan_hang_hoa_nhap_khau_va_xuat_xu || {};

  const giamSat = {
    van_ban_khung: (gs.van_ban_khung || []).map((v) => ({
      ...tomTatVb(v.so_hieu, so),
      id_dieu: v.id_dieu || null,
      vai_tro: v.vai_tro || null,
    })),
    quy_trinh_nghiep_vu: gs.quy_trinh_nghiep_vu || [],
    che_tai_vi_pham_shtt: (gs.che_tai_vi_pham_shtt || []).map((c) => ({
      ...tomTatVb(c.so_hieu, so),
      id_dieu: c.id_dieu || null,
      noi_dung: c.noi_dung || '',
    })),
    ...(gs.phan_biet_nhap_khau_song_song_va_hang_gia_mao
      ? { phan_biet_nhap_khau_song_song_va_hang_gia_mao: gs.phan_biet_nhap_khau_song_song_va_hang_gia_mao }
      : {}),
  };

  const ghiNhan = {
    van_ban_hien_hanh: gn.van_ban_hien_hanh ? tomTatVb(gn.van_ban_hien_hanh, so) : null,
    thay_the_van_ban: (gn.thay_the_van_ban || []).map((sh) => tomTatVb(sh, so)),
    hieu_luc_tu: gn.hieu_luc_tu || null,
    nhan_goc_khi_thong_quan: gn.nhan_goc_khi_thong_quan || null,
    nhan_phu_tieng_viet_truoc_luu_thong: gn.nhan_phu_tieng_viet_truoc_luu_thong || null,
    truong_hop_mien_ghi_nhan_hoac_mien_nhan_phu: gn.truong_hop_mien_ghi_nhan_hoac_mien_nhan_phu || [],
    chuyen_tiep_nhan_cu: gn.chuyen_tiep_nhan_cu || null,
  };

  const thamChieuDoiUng = raw.tham_chieu_doi_ung_dau_xuat_khau
    ? { ...raw.tham_chieu_doi_ung_dau_xuat_khau, lop_du_lieu: LOP_DU_LIEU.BO_TRO }
    : null;

  const payloadKhongVan = {
    luoc_do_phien_ban: LUOC_DO_PHIEN_BAN,
    chuan_shtt_bien_gioi: CHUAN_SHTT_BIEN_GIOI,
    ngay_dung: today,
    lop_du_lieu: LOP_DU_LIEU.LUAT,
    lop_du_lieu_khoi: {
      giam_sat_va_tam_dung_thong_quan_shtt: LOP_DU_LIEU.LUAT,
      ghi_nhan_hang_hoa_nhap_khau_va_xuat_xu: LOP_DU_LIEU.LUAT,
      ...(thamChieuDoiUng ? { tham_chieu_doi_ung_dau_xuat_khau: LOP_DU_LIEU.BO_TRO } : {}),
    },
    doi_tac_tieu_thu: ['oz-shtt', 'erp-xnk', 'ozplugin'],
    ghi_nguon: GIAY_PHEP,
    mien_tru: MIEN_TRU,
    thong_ke: {
      so_van_ban_khung_shtt: giamSat.van_ban_khung.length,
      so_quy_trinh_shtt: giamSat.quy_trinh_nghiep_vu.length,
      so_ngoai_le_mien_nhan: ghiNhan.truong_hop_mien_ghi_nhan_hoac_mien_nhan_phu.length,
    },
    giam_sat_va_tam_dung_thong_quan_shtt: giamSat,
    ghi_nhan_hang_hoa_nhap_khau_va_xuat_xu: ghiNhan,
    ...(thamChieuDoiUng ? { tham_chieu_doi_ung_dau_xuat_khau: thamChieuDoiUng } : {}),
  };

  return {
    ...payloadKhongVan,
    van: tinhVanTay(payloadKhongVan),
  };
}

/**
 * Tra cứu nghĩa vụ nhãn gốc, nhãn phụ tiếng Việt và rủi ro kiểm soát SHTT tại biên giới cho một lô hàng.
 */
const MA_LOAI_HINH_CHUNG = new Set(['A11', 'A12', 'H11']);

export function traQuyDinhShttVaNhan(shttDist, opts = {}) {
  const mucDich = opts.muc_dich_nhap ? String(opts.muc_dich_nhap).trim().toUpperCase() : null;
  const loaiHinh = opts.loai_hinh_to_khai ? String(opts.loai_hinh_to_khai).trim().toUpperCase() : null;
  const phuongThuc = opts.phuong_thuc_van_tai ? String(opts.phuong_thuc_van_tai).trim().toUpperCase() : null;

  const gn = shttDist?.ghi_nhan_hang_hoa_nhap_khau_va_xuat_xu || {};
  const gs = shttDist?.giam_sat_va_tam_dung_thong_quan_shtt || {};

  const danhSachMien = gn.truong_hop_mien_ghi_nhan_hoac_mien_nhan_phu || [];
  const mienKhop = danhSachMien.filter((m) => {
    if (mucDich) {
      return Array.isArray(m.muc_dich_ap_dung) && m.muc_dich_ap_dung.includes(mucDich);
    }
    if (loaiHinh && !MA_LOAI_HINH_CHUNG.has(loaiHinh) && Array.isArray(m.loai_hinh_goi_y) && m.loai_hinh_goi_y.includes(loaiHinh)) {
      return true;
    }
    return false;
  });

  const laMienToanBoNhan = mienKhop.some((m) => m.ma_mien === 'M35_LOAI_TRU_GHI_NHAN_CHUYEN_CHE');
  const batBuocNhanPhu = mienKhop.length === 0;
  const laTmdt = phuongThuc === 'BUU_CHINH_CHUYEN_PHAT_NHANH' || mucDich === 'BUU_CHINH_TMDT';

  const tamDungProc = (gs.quy_trinh_nghiep_vu || []).find(
    (p) => p.ma_quy_trinh === 'TAM_DUNG_LAM_THU_TUC_HAI_QUAN_THEO_YEU_CAU',
  );
  const chuDongProc = (gs.quy_trinh_nghiep_vu || []).find(
    (p) => p.ma_quy_trinh === 'CHU_DONG_TAM_DUNG_VA_TMDT_BIEN_GIOI',
  );

  return {
    chuan_shtt_bien_gioi: shttDist?.chuan_shtt_bien_gioi || CHUAN_SHTT_BIEN_GIOI,
    van_ban_nhan: gn.van_ban_hien_hanh?.so_hieu || '37/2026/NĐ-CP',
    bat_buoc_nhan_goc_thong_quan: !laMienToanBoNhan,
    yeu_cau_nhan_goc: gn.nhan_goc_khi_thong_quan || null,
    bat_buoc_nhan_phu_tieng_viet_luu_thong: batBuocNhanPhu,
    can_cu_nhan_phu: gn.nhan_phu_tieng_viet_truoc_luu_thong?.id_dieu || 'vb:37-2026-nd-cp:d:39:k:3',
    mien_nhan_phu_khop: mienKhop,
    khuyen_cao_kiem_tra_shtt: {
      chu_dong_tam_dung_hai_quan: chuDongProc?.mo_ta || null,
      ap_dung_kiem_soat_tmdt_dieu_14a: laTmdt,
      thoi_han_tam_dung_theo_yeu_cau_ngay: tamDungProc
        ? [tamDungProc.thoi_han_tam_dung_ban_dau_ngay_lam_viec, tamDungProc.thoi_han_tam_dung_toi_da_sau_gia_han_ngay_lam_viec]
        : [10, 20],
      muc_bao_dam_tai_chinh: tamDungProc?.khoan_bao_dam || null,
      che_tai_tham_chieu: (gs.che_tai_vi_pham_shtt || []).map((c) => `${c.so_hieu} (${c.id_dieu})`),
    },
  };
}
