// Bộ đối soát một chiều (0 byte PII khách hàng) từ `bang-thay-doi@1` sang lô hàng mở (`erp-xnk`) & tập đồng bộ (`hs-code-api`).
import { homNay, khoa } from './registry.mjs';

export const CHUAN_DOI_SOAT = 'doi-soat-anh-huong@1';
const RE_TRUONG_NHAY_CAM_PII = /^(?:mst|ma_so_thue|tax_id|ten_khach|ten_khach_hang|khach_hang|customer|customer_name|client_name|partnerEntityId|partner_name|so_to_khai|to_khai|customs_declaration_no|so_hoa_don|invoice|invoice_no|gia_tri|tri_gia|so_tien|amount|sdt|so_dien_thoai|phone|mobile|email|dia_chi|address|cccd|cmnd|passport)$/i;

function khopTienToHs(a, b) {
  return a === b || a.startsWith(b) || b.startsWith(a);
}

/**
 * Tường lửa chống lọt dữ liệu cá nhân / doanh nghiệp khách hàng (Q2-Đ5).
 * Ném lỗi VI_PHAM_BAO_MAT_DU_LIEU_KHACH nếu payload có bất kỳ trường định danh khách/đơn hàng nào.
 */
export function kiemTraKhongChuaDuLieuKhach(payload, path = 'root') {
  if (!payload || typeof payload !== 'object') return true;
  if (Array.isArray(payload)) {
    for (let i = 0; i < payload.length; i += 1) {
      kiemTraKhongChuaDuLieuKhach(payload[i], `${path}[${i}]`);
    }
    return true;
  }
  for (const [k, v] of Object.entries(payload)) {
    if (RE_TRUONG_NHAY_CAM_PII.test(k)) {
      const err = new Error(
        `VI_PHAM_BAO_MAT_DU_LIEU_KHACH: Phát hiện trường nhạy cảm "${k}" tại ${path}. Kho công khai chỉ nhận ref_id ẩn danh và mã HS.`,
      );
      err.code = 'VI_PHAM_BAO_MAT_DU_LIEU_KHACH';
      throw err;
    }
    if (v && typeof v === 'object') {
      kiemTraKhongChuaDuLieuKhach(v, `${path}.${k}`);
    }
  }
  return true;
}

/**
 * Đối soát danh sách lô hàng/đơn mở (chỉ gồm `{ ref_id, ma_hs, ngay_du_kien?, so_hieu_tham_chieu? }`)
 * với `bang-thay-doi@1`. Trả danh sách lô cần rà soát kèm cờ `CAN_RA_SOAT_PHAP_LY` và thống kê tần suất gộp.
 */
export function doiSoatDanhSachLoHang(bangThayDoi, dsLoHang = [], { today = homNay() } = {}) {
  kiemTraKhongChuaDuLieuKhach(dsLoHang, 'lo_hang');
  if (!Array.isArray(dsLoHang)) {
    throw new Error('dsLoHang phải là mảng.');
  }

  const hsAnhHuong = Array.isArray(bangThayDoi?.ma_hs_anh_huong) ? bangThayDoi.ma_hs_anh_huong : [];
  const doiTinhTrangMap = new Map();
  for (const d of bangThayDoi?.doi_tinh_trang || []) {
    if (d?.so_hieu) doiTinhTrangMap.set(khoa(d.so_hieu), d);
  }
  const dieuSuaMap = new Map();
  for (const dk of bangThayDoi?.dieu_khoan_bi_sua || []) {
    if (dk?.so_hieu) {
      const k = khoa(dk.so_hieu);
      if (!dieuSuaMap.has(k)) dieuSuaMap.set(k, []);
      dieuSuaMap.get(k).push(dk);
    }
  }

  const loBiAnhHuong = [];
  const tanSuatHs = new Map();

  for (const lo of dsLoHang) {
    const refId = String(lo?.ref_id || '').trim();
    const maHs = String(lo?.ma_hs || '').replace(/[\s.]/g, '').trim();
    if (!refId || !/^\d{4,8}$/.test(maHs)) {
      throw new Error(`Bản ghi lô hàng phải có ref_id hợp lệ và ma_hs 4-8 chữ số (nhận: ref_id="${lo?.ref_id}", ma_hs="${lo?.ma_hs}").`);
    }

    const lyDo = new Set();
    const vanBan = new Set();
    const thuTucIds = new Set();
    const pvtmIds = new Set();
    const maHsKhop = new Set();

    for (const muc of hsAnhHuong) {
      if (!muc?.ma_hs || !khopTienToHs(maHs, String(muc.ma_hs))) continue;
      maHsKhop.add(muc.ma_hs);
      for (const r of muc.ly_do || []) lyDo.add(r);
      for (const sh of muc.van_ban || []) vanBan.add(sh);
      for (const tt of muc.thu_tuc_ids || []) thuTucIds.add(tt);
      for (const pv of muc.pvtm_ids || []) pvtmIds.add(pv);
    }

    for (const shRef of lo?.so_hieu_tham_chieu || []) {
      const k = khoa(shRef);
      if (doiTinhTrangMap.has(k)) {
        lyDo.add('VAN_BAN_THAM_CHIEU_DOI_TINH_TRANG');
        vanBan.add(doiTinhTrangMap.get(k).so_hieu);
      }
      if (dieuSuaMap.has(k)) {
        lyDo.add('VAN_BAN_THAM_CHIEU_SUA_DIEU');
        vanBan.add(shRef);
      }
    }

    if (lyDo.size > 0) {
      tanSuatHs.set(maHs, (tanSuatHs.get(maHs) || 0) + 1);
      loBiAnhHuong.push({
        ref_id: refId,
        ma_hs: maHs,
        ...(lo.ngay_du_kien ? { ngay_du_kien: lo.ngay_du_kien } : {}),
        co_canh_bao: 'CAN_RA_SOAT_PHAP_LY',
        ly_do: [...lyDo].sort(),
        ma_hs_khop_bang: [...maHsKhop].sort(),
        van_ban: [...vanBan].sort(),
        thu_tuc_ids: [...thuTucIds].sort(),
        pvtm_ids: [...pvtmIds].sort(),
      });
    }
  }

  return {
    chuan_doi_soat: CHUAN_DOI_SOAT,
    ngay_doi_soat: today,
    tu_phien_ban: bangThayDoi?.tu_phien_ban || null,
    den_phien_ban: bangThayDoi?.den_phien_ban || bangThayDoi?.phien_ban || null,
    tong_lo_kiem: dsLoHang.length,
    tong_lo_anh_huong: loBiAnhHuong.length,
    an_toan_khong_pii: true,
    lo_anh_huong: loBiAnhHuong,
    tan_suat_ma_hs_gop: Object.fromEntries([...tanSuatHs.entries()].sort((a, b) => a[0].localeCompare(b[0]))),
  };
}

/** Rút gọn danh sách mã HS và số hiệu văn bản cho tác vụ đồng bộ gia tăng `sync-plhq` trên `hs-code-api`. */
export function trichTapDongBoHsCodeApi(bangThayDoi) {
  const maHs = (bangThayDoi?.ma_hs_anh_huong || []).map((x) => x.ma_hs).filter(Boolean);
  const vbSet = new Set();
  for (const x of bangThayDoi?.van_ban_moi || []) if (x?.so_hieu) vbSet.add(x.so_hieu);
  for (const x of bangThayDoi?.doi_tinh_trang || []) if (x?.so_hieu) vbSet.add(x.so_hieu);
  for (const x of bangThayDoi?.dieu_khoan_bi_sua || []) if (x?.so_hieu) vbSet.add(x.so_hieu);
  return {
    chuan_thay_doi: bangThayDoi?.chuan_thay_doi || 'bang-thay-doi@1',
    tu_phien_ban: bangThayDoi?.tu_phien_ban || null,
    den_phien_ban: bangThayDoi?.den_phien_ban || null,
    tong_ma_hs_can_dung_lai: maHs.length,
    ma_hs_can_dung_lai: [...new Set(maHs)].sort(),
    van_ban_thay_doi: [...vbSet].sort(),
  };
}
