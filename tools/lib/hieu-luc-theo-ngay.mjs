// Tính toán hiệu lực văn bản, trạng thái & tái tạo điều khoản tại một ngày cụ thể (Point-in-Time / KTSTQ hop-nhat-tai-ngay@1).
import { chuanCanh, khoa, slugTuSoHieu } from './registry.mjs';
import {
  rutTrichDanThayThe,
  soSanhTacDong,
  timTieuMucKhoanNguon,
  tinhTrangThaiDieu,
} from './sua-doi-dieu.mjs';
import { idDieuKhoan, tinhVanTay } from './van-tay.mjs';

export const CHUAN_HOP_NHAT_TAI_NGAY = 'hop-nhat-tai-ngay@1';
export const MUC_DO_TAI_TAO_DIEU = Object.freeze([
  'NGUYEN_BAN_GOC',
  'DA_BAI_BO_TOAN_DIEU',
  'DA_HOP_NHAT_TRICH_DAN',
  'DA_SUA_DOI_CAN_DOI_CHIEU_KHOAN',
  'VAN_BAN_CHUA_CO_HIEU_LUC',
  'VAN_BAN_HET_HIEU_LUC',
]);

const RE_NGAY_ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Kiểm tra và chuẩn hóa chuỗi ngày `tai_ngay` theo chuẩn ISO `YYYY-MM-DD`.
 * @param {string|null|undefined} taiNgay
 * @returns {{ hopLe: boolean, giaTri: string|null, loi: string|null }}
 */
export function chuanHoaTaiNgay(taiNgay) {
  if (taiNgay === undefined || taiNgay === null || String(taiNgay).trim() === '') {
    return { hopLe: true, giaTri: null, loi: null };
  }
  const s = String(taiNgay).trim();
  const m = s.match(RE_NGAY_ISO);
  if (!m) {
    return { hopLe: false, giaTri: null, loi: `Tham số tai_ngay "${s}" không hợp lệ (cần định dạng YYYY-MM-DD).` };
  }
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) {
    return { hopLe: false, giaTri: null, loi: `Ngày lịch "${s}" không tồn tại (YYYY-MM-DD).` };
  }
  return { hopLe: true, giaTri: s, loi: null };
}

function ngayHieuLucCanh(edge, store) {
  if (edge?.tu_ngay && RE_NGAY_ISO.test(String(edge.tu_ngay))) return String(edge.tu_ngay);
  if (store?.byKhoa instanceof Map && edge?.tu) {
    const k = khoa(edge.tu);
    const list = store.byKhoa.get(k);
    const srcDoc = Array.isArray(list) ? list[0] : list;
    if (srcDoc?.hieu_luc_tu && RE_NGAY_ISO.test(String(srcDoc.hieu_luc_tu))) {
      return String(srcDoc.hieu_luc_tu);
    }
  }
  return null;
}

/**
 * Xác định tình trạng hiệu lực của 1 văn bản tại `taiNgay` (`YYYY-MM-DD`).
 * Không suy đoán khi thiếu dữ liệu ngày (`do_chinh_xac_ngay: 'THIEU_NGAY_HIEU_LUC'`).
 * @param {object|null} doc
 * @param {string} taiNgay
 * @param {object|null} [store]
 */
export function tinhTinhTrangTaiNgay(doc, taiNgay, store = null) {
  if (!doc) {
    return {
      tinh_trang_tai_ngay: null,
      do_chinh_xac_ngay: 'THIEU_NGAY_HIEU_LUC',
      ly_do_tai_ngay: 'Không có thông tin văn bản trong sổ đăng ký.',
      van_ban_thay_the_tai_ngay: [],
    };
  }

  const ng = doc.quan_he_nguoc || {};
  const thayThe = [];
  for (const qh of ['bi_thay_the_boi', 'bi_bai_bo_boi']) {
    for (const e of ng[qh] || []) {
      const repK = khoa(e?.tu);
      const repList = repK && store?.byKhoa instanceof Map ? store.byKhoa.get(repK) : null;
      const repDoc = Array.isArray(repList) ? repList[0] : repList;
      const repTuNgay = ngayHieuLucCanh(e, store);
      if (!repTuNgay || repTuNgay <= taiNgay) {
        thayThe.push({
          so_hieu: repDoc?.so_hieu || e.tu,
          quan_he: qh,
          tu_ngay: repTuNgay,
          pham_vi: e.pham_vi || null,
        });
      }
    }
  }

  if (doc.hieu_luc_tu && taiNgay < doc.hieu_luc_tu) {
    return {
      tinh_trang_tai_ngay: 'CHUA_CO_HIEU_LUC',
      do_chinh_xac_ngay: 'DAY_DU',
      ly_do_tai_ngay: `Tại ngày ${taiNgay}, văn bản chưa đến ngày có hiệu lực (${doc.hieu_luc_tu}).`,
      van_ban_thay_the_tai_ngay: [],
    };
  }

  if (doc.het_hieu_luc_tu && taiNgay >= doc.het_hieu_luc_tu) {
    return {
      tinh_trang_tai_ngay: 'HET_HIEU_LUC',
      do_chinh_xac_ngay: 'DAY_DU',
      ly_do_tai_ngay: `Văn bản đã hết hiệu lực từ ${doc.het_hieu_luc_tu} (≤ ${taiNgay}).`,
      van_ban_thay_the_tai_ngay: thayThe,
    };
  }

  if (doc.tinh_trang === 'HET_HIEU_LUC' && !doc.het_hieu_luc_tu) {
    return {
      tinh_trang_tai_ngay: 'HET_HIEU_LUC',
      do_chinh_xac_ngay: 'THIEU_NGAY_HIEU_LUC',
      ly_do_tai_ngay: 'Văn bản hiện ở trạng thái HET_HIEU_LUC nhưng thiếu het_hieu_luc_tu để xác định mốc quá khứ.',
      van_ban_thay_the_tai_ngay: thayThe,
    };
  }

  if (!doc.hieu_luc_tu) {
    return {
      tinh_trang_tai_ngay: doc.tinh_trang || 'CHUA_XAC_MINH',
      do_chinh_xac_ngay: 'THIEU_NGAY_HIEU_LUC',
      ly_do_tai_ngay: 'Văn bản thiếu hieu_luc_tu trong sổ đăng ký — giữ nguyên tình trạng hiện có.',
      van_ban_thay_the_tai_ngay: thayThe,
    };
  }

  if (doc.tinh_trang === 'TAM_NGUNG_HIEU_LUC') {
    const tamNgungList = ng.bi_tam_ngung_boi || [];
    const dated = tamNgungList.map((e) => ngayHieuLucCanh(e, store)).filter(Boolean);
    if (dated.length > 0 && dated.every((d) => d > taiNgay)) {
      return {
        tinh_trang_tai_ngay: 'CON_HIEU_LUC',
        do_chinh_xac_ngay: 'DAY_DU',
        ly_do_tai_ngay: `Tại ngày ${taiNgay}, văn bản chưa bị tạm ngưng (hiệu lực tạm ngưng từ ${dated.sort()[0]}).`,
        van_ban_thay_the_tai_ngay: [],
      };
    }
    return {
      tinh_trang_tai_ngay: 'TAM_NGUNG_HIEU_LUC',
      do_chinh_xac_ngay: dated.length > 0 ? 'DAY_DU' : 'THIEU_NGAY_HIEU_LUC',
      ly_do_tai_ngay: `Tại ngày ${taiNgay}, văn bản đang bị tạm ngưng hiệu lực.`,
      van_ban_thay_the_tai_ngay: thayThe,
    };
  }

  // Kiểm tra các bãi bỏ một phần theo mốc thời gian
  const partialRepeals = ng.bi_bai_bo_boi || [];
  if (partialRepeals.length > 0 || doc.tinh_trang === 'HET_HIEU_LUC_MOT_PHAN') {
    const dates = partialRepeals.map((e) => ngayHieuLucCanh(e, store));
    const hasActivePartial = dates.some((d) => d !== null && d <= taiNgay);
    const allKnown = dates.length > 0 && dates.every((d) => d !== null);
    if (hasActivePartial) {
      return {
        tinh_trang_tai_ngay: 'HET_HIEU_LUC_MOT_PHAN',
        do_chinh_xac_ngay: 'DAY_DU',
        ly_do_tai_ngay: `Tại ngày ${taiNgay}, văn bản đã bị bãi bỏ một phần.`,
        van_ban_thay_the_tai_ngay: thayThe,
      };
    }
    if (allKnown && dates.every((d) => d > taiNgay)) {
      return {
        tinh_trang_tai_ngay: 'CON_HIEU_LUC',
        do_chinh_xac_ngay: 'DAY_DU',
        ly_do_tai_ngay: `Tại ngày ${taiNgay}, các phần bị bãi bỏ sau này (${dates.sort()[0]}) chưa phát sinh hiệu lực.`,
        van_ban_thay_the_tai_ngay: [],
      };
    }
    if (doc.tinh_trang === 'HET_HIEU_LUC_MOT_PHAN') {
      return {
        tinh_trang_tai_ngay: 'HET_HIEU_LUC_MOT_PHAN',
        do_chinh_xac_ngay: 'THIEU_NGAY_HIEU_LUC',
        ly_do_tai_ngay: 'Văn bản bị bãi bỏ một phần nhưng thiếu ngày hiệu lực chi tiết cho phần bãi bỏ.',
        van_ban_thay_the_tai_ngay: thayThe,
      };
    }
  }

  return {
    tinh_trang_tai_ngay: 'CON_HIEU_LUC',
    do_chinh_xac_ngay: 'DAY_DU',
    ly_do_tai_ngay: `Văn bản còn hiệu lực tại ngày ${taiNgay} (hieu_luc_tu ${doc.hieu_luc_tu}${doc.het_hieu_luc_tu ? `, het_hieu_luc_tu ${doc.het_hieu_luc_tu}` : ''}).`,
    van_ban_thay_the_tai_ngay: [],
  };
}

/**
 * Lọc `lich_su_tac_dong` của một Điều khoản theo `taiNgay` (`tu_ngay <= taiNgay`)
 * và tính lại `trang_thai_dieu` tại đúng ngày đó.
 */
export function locLichSuDieuTaiNgay(lichSu, taiNgay) {
  const raw = Array.isArray(lichSu) ? lichSu.filter(Boolean) : [];
  if (!taiNgay) {
    return {
      lich_su_tac_dong: raw,
      trang_thai_dieu: tinhTrangThaiDieu(raw),
      co_moc_thieu_ngay: raw.some((e) => !e.tu_ngay),
    };
  }
  const filtered = raw.filter((e) => !e.tu_ngay || String(e.tu_ngay) <= taiNgay);
  return {
    lich_su_tac_dong: filtered,
    trang_thai_dieu: tinhTrangThaiDieu(filtered, { taiNgay }),
    co_moc_thieu_ngay: filtered.some((e) => !e.tu_ngay),
  };
}

export function laCanhCoTuNgayHopLe(raw) {
  const c = chuanCanh(raw);
  return Boolean(c?.tu_ngay && RE_NGAY_ISO.test(String(c.tu_ngay)));
}

function chonDieuNguonTuDanhSach(dsDieu, dieuNguon, khoanNguon) {
  if (!Array.isArray(dsDieu) || dsDieu.length === 0) return null;
  const exact = dsDieu.find(
    (x) => String(x?.dieu) === String(dieuNguon) && String(x?.khoan ?? '') === String(khoanNguon ?? ''),
  );
  if (exact) return exact;
  if (khoanNguon !== null && khoanNguon !== undefined) {
    const capDieu = dsDieu.find(
      (x) => String(x?.dieu) === String(dieuNguon) && (x?.khoan === null || x?.khoan === undefined),
    );
    if (capDieu) return capDieu;
  }
  return null;
}

function giaiQuyetDieuNguon(e, timDieuNguon, store) {
  if (typeof timDieuNguon === 'function') {
    const first = timDieuNguon(e.van_ban_nguon, e.dieu_nguon, e.khoan_nguon ?? null, e);
    if (Array.isArray(first)) {
      return chonDieuNguonTuDanhSach(first, e.dieu_nguon, e.khoan_nguon);
    }
    if (first && typeof first === 'object') return first;
    // Khi .dieu.jsonl lưu nguyên Điều (khoan == null) mà cạnh ghi khoan_nguon != null → gọi lại ở cấp Điều
    if (e.khoan_nguon !== null && e.khoan_nguon !== undefined) {
      const fallbackDieu = timDieuNguon(e.van_ban_nguon, e.dieu_nguon, null, e);
      if (Array.isArray(fallbackDieu)) {
        return chonDieuNguonTuDanhSach(fallbackDieu, e.dieu_nguon, e.khoan_nguon);
      }
      if (fallbackDieu && typeof fallbackDieu === 'object') return fallbackDieu;
    }
    // Hỗ trợ caller truyền hàm 1 tham số nhận trực tiếp object cạnh `timDieuNguon(edge)`
    if (timDieuNguon.length <= 1) {
      const byEdge = timDieuNguon(e);
      if (Array.isArray(byEdge)) {
        return chonDieuNguonTuDanhSach(byEdge, e.dieu_nguon, e.khoan_nguon);
      }
      if (byEdge && typeof byEdge === 'object') return byEdge;
    }
  }

  if (store?.dkNguonAByKhoa instanceof Map && e.van_ban_nguon) {
    const vbSrc = store.dkNguonAByKhoa.get(khoa(e.van_ban_nguon));
    if (vbSrc?.dieu_khoan) {
      return chonDieuNguonTuDanhSach(vbSrc.dieu_khoan, e.dieu_nguon, e.khoan_nguon);
    }
  }
  return null;
}

function giaiQuyetVanBanNguon(e, timVanBanNguon, store) {
  if (typeof timVanBanNguon === 'function') {
    const v = timVanBanNguon(e.van_ban_nguon, e);
    if (v && typeof v === 'object') return v;
  }
  if (store?.byKhoa instanceof Map && e.van_ban_nguon) {
    const ds = store.byKhoa.get(khoa(e.van_ban_nguon));
    return Array.isArray(ds) ? (ds[0] || null) : (ds || null);
  }
  return null;
}

/**
 * Cỗ Máy Thời Gian Điều Khoản phục vụ Kiểm tra sau thông quan (`KTSTQ` 5 năm — `hop-nhat-tai-ngay@1`).
 * Tái tạo minh bạch trạng thái, lời trích dẫn hợp nhất (nếu có) và lịch sử trước/sau mốc `taiNgay`,
 * đồng thời loại trừ các văn bản sửa đổi đang `TAM_NGUNG_HIEU_LUC` hoặc `CHUA_CO_HIEU_LUC`.
 */
export function taiTaoDieuKhoanTaiNgay({
  dieuGoc,
  vbDich = null,
  lichSuTacDong = null,
  timVanBanNguon = null,
  timDieuNguon = null,
  taiNgay = null,
  tai_ngay = undefined,
  store = null,
} = {}) {
  const rawNgay = taiNgay !== null && taiNgay !== undefined ? taiNgay : tai_ngay;
  const chuan = chuanHoaTaiNgay(rawNgay);
  if (!chuan.hopLe) {
    throw new Error(chuan.loi);
  }
  const mocNgay = chuan.giaTri;

  const soHieu = vbDich?.so_hieu || dieuGoc?.so_hieu || null;
  const dieu = dieuGoc?.dieu ?? null;
  const slugDich = vbDich?.slug || vbDich?._slug || dieuGoc?.slug || (soHieu ? slugTuSoHieu(soHieu) : null);
  const idDieu = dieuGoc?.id || (slugDich && dieu != null ? idDieuKhoan(slugDich, dieu, dieuGoc?.khoan, dieuGoc?.diem) : null);
  const noiDungGoc = dieuGoc?.noi_dung ?? null;

  const ttVbDichObj = mocNgay
    ? tinhTinhTrangTaiNgay(vbDich, mocNgay, store)
    : { tinh_trang_tai_ngay: vbDich?.tinh_trang || null };
  const tinhTrangVanBanTaiNgay = ttVbDichObj.tinh_trang_tai_ngay;

  const rawList = Array.isArray(lichSuTacDong)
    ? lichSuTacDong.filter(Boolean)
    : (Array.isArray(dieuGoc?.lich_su_tac_dong) ? dieuGoc.lich_su_tac_dong.filter(Boolean) : []);
  const sorted = [...rawList].sort(soSanhTacDong);

  const cacTacDongHieuLuc = [];
  const tacDongSauNgayTraCuu = [];
  const tacDongBiTamNgungHoacChuaHl = [];

  for (const e of sorted) {
    const vbNguon = giaiQuyetVanBanNguon(e, timVanBanNguon, store);
    let ttNguon;
    if (mocNgay) {
      if (vbNguon) {
        ttNguon = tinhTinhTrangTaiNgay(vbNguon, mocNgay, store).tinh_trang_tai_ngay;
      } else {
        ttNguon = (e.tu_ngay && String(e.tu_ngay) > mocNgay) ? 'CHUA_CO_HIEU_LUC' : 'CON_HIEU_LUC';
      }
    } else {
      ttNguon = vbNguon?.tinh_trang || 'CON_HIEU_LUC';
    }

    const recNguon = giaiQuyetDieuNguon(e, timDieuNguon, store);
    const laCapDieuGop = Boolean(
      recNguon
      && (recNguon.khoan === null || recNguon.khoan === undefined)
      && e.khoan_nguon !== null
      && e.khoan_nguon !== undefined,
    );
    const tieuMuc = recNguon
      ? (laCapDieuGop
        ? timTieuMucKhoanNguon(recNguon.noi_dung || '', e.khoan_nguon)
        : { timThayKhoan: true, noi_dung_khoan: recNguon.noi_dung || '', vi_tri: [0, String(recNguon.noi_dung || '').length] })
      : null;

    let trichDanThayThe = e.trich_dan_thay_the ?? null;
    let viTriTrichDan = Array.isArray(e.vi_tri_trich_dan) ? e.vi_tri_trich_dan : null;
    if (
      trichDanThayThe === null
      && recNguon?.noi_dung
      && (e.loai === 'SUA_DOI' || e.loai === 'BO_SUNG')
    ) {
      const q = rutTrichDanThayThe(recNguon.noi_dung, laCapDieuGop ? e.khoan_nguon : null);
      if (q) {
        trichDanThayThe = q.trich_dan_thay_the;
        viTriTrichDan = q.vi_tri_trich_dan;
      }
    }

    const slugNguon = e.slug_nguon || vbNguon?.slug || vbNguon?._slug || (e.van_ban_nguon ? slugTuSoHieu(e.van_ban_nguon) : null);
    const idDieuNguon = e.id_dieu_nguon
      || recNguon?.id
      || (slugNguon
        ? idDieuKhoan(slugNguon, recNguon ? recNguon.dieu : e.dieu_nguon, recNguon ? recNguon.khoan : e.khoan_nguon)
        : null);

    const enrichedItem = {
      ...e,
      id_dieu_nguon: idDieuNguon,
      tinh_trang_van_ban_nguon: ttNguon,
      van_dieu_nguon: e.van_dieu_nguon || (recNguon?.noi_dung ? tinhVanTay(recNguon.noi_dung) : null),
      noi_dung_dieu_nguon: tieuMuc ? tieuMuc.noi_dung_khoan : null,
      vi_tri_khoan_nguon: tieuMuc ? tieuMuc.vi_tri : null,
      trich_dan_thay_the: trichDanThayThe,
      vi_tri_trich_dan: viTriTrichDan,
    };

    // 1) Văn bản sửa đổi đang TAM_NGUNG_HIEU_LUC tại mốc tra cứu → chặn tuyệt đối
    if (ttNguon === 'TAM_NGUNG_HIEU_LUC') {
      tacDongBiTamNgungHoacChuaHl.push({
        ...enrichedItem,
        ly_do_khong_ap_dung: 'TAM_NGUNG_HIEU_LUC',
      });
      continue;
    }

    // 2) Văn bản sửa đổi CHUA_CO_HIEU_LUC (khi không truyền taiNgay, hoặc văn bản tương lai chưa đến ngày HL, hoặc cạnh không có tu_ngay nhưng VB nguồn chưa HL tại taiNgay)
    if (!mocNgay && ttNguon === 'CHUA_CO_HIEU_LUC') {
      tacDongBiTamNgungHoacChuaHl.push({
        ...enrichedItem,
        ly_do_khong_ap_dung: 'CHUA_CO_HIEU_LUC',
      });
      continue;
    }
    if (
      mocNgay
      && ttNguon === 'CHUA_CO_HIEU_LUC'
      && (vbNguon?.tinh_trang === 'CHUA_CO_HIEU_LUC' || !e.tu_ngay || String(e.tu_ngay) <= mocNgay)
    ) {
      tacDongBiTamNgungHoacChuaHl.push({
        ...enrichedItem,
        ly_do_khong_ap_dung: 'CHUA_CO_HIEU_LUC',
      });
      continue;
    }

    // 3) Tác động phát sinh sau ngày tra cứu (tu_ngay > taiNgay) → tách riêng cảnh báo KTSTQ
    if (mocNgay && e.tu_ngay && String(e.tu_ngay) > mocNgay) {
      tacDongSauNgayTraCuu.push(enrichedItem);
      continue;
    }

    // 4) Tác động hợp lệ đã phát sinh hiệu lực tính đến taiNgay
    cacTacDongHieuLuc.push(enrichedItem);
  }

  const trangThaiDieuTaiNgay = tinhTrangThaiDieu(cacTacDongHieuLuc, mocNgay ? { taiNgay: mocNgay } : {});

  let mucDoTaiTao;
  let noiDungHopNhatTrichDan = null;

  if (tinhTrangVanBanTaiNgay === 'CHUA_CO_HIEU_LUC') {
    mucDoTaiTao = 'VAN_BAN_CHUA_CO_HIEU_LUC';
  } else if (tinhTrangVanBanTaiNgay === 'HET_HIEU_LUC') {
    mucDoTaiTao = 'VAN_BAN_HET_HIEU_LUC';
  } else if (trangThaiDieuTaiNgay === 'DA_BAI_BO') {
    mucDoTaiTao = 'DA_BAI_BO_TOAN_DIEU';
  } else if (cacTacDongHieuLuc.length === 0) {
    mucDoTaiTao = 'NGUYEN_BAN_GOC';
  } else {
    let lastFullReplaceIdx = -1;
    cacTacDongHieuLuc.forEach((x, idx) => {
      if (x.loai === 'SUA_DOI' && (x.khoan_dich === null || x.khoan_dich === undefined || String(x.khoan_dich).trim() === '')) {
        lastFullReplaceIdx = idx;
      }
    });
    const activeChain = lastFullReplaceIdx >= 0
      ? cacTacDongHieuLuc.slice(lastFullReplaceIdx)
      : cacTacDongHieuLuc;
    if (activeChain.length > 0 && activeChain.every((x) => Boolean(x.trich_dan_thay_the))) {
      mucDoTaiTao = 'DA_HOP_NHAT_TRICH_DAN';
      noiDungHopNhatTrichDan = activeChain.map((x) => x.trich_dan_thay_the).join('\n');
    } else {
      mucDoTaiTao = 'DA_SUA_DOI_CAN_DOI_CHIEU_KHOAN';
    }
  }

  const canhBaoParts = [];
  if (mucDoTaiTao === 'VAN_BAN_CHUA_CO_HIEU_LUC') {
    canhBaoParts.push(`Tại ngày ${mocNgay || 'tra cứu'}, văn bản ${soHieu || ''} chưa phát sinh hiệu lực.`);
  } else if (mucDoTaiTao === 'VAN_BAN_HET_HIEU_LUC') {
    canhBaoParts.push(`Tại ngày ${mocNgay || 'tra cứu'}, văn bản ${soHieu || ''} đã hết hiệu lực.`);
  } else if (mucDoTaiTao === 'DA_BAI_BO_TOAN_DIEU') {
    const bb = cacTacDongHieuLuc.filter((x) => x.loai === 'BAI_BO').pop();
    canhBaoParts.push(`Điều ${dieu ?? ''} đã bị bãi bỏ toàn bộ${bb ? ` bởi ${bb.can_cu || bb.van_ban_nguon} (từ ${bb.tu_ngay || 'không rõ'})` : ''}.`);
  } else if (cacTacDongHieuLuc.length > 0) {
    canhBaoParts.push(
      `Tính đến ${mocNgay || 'hiện tại'}, Điều ${dieu ?? ''} đã có ${cacTacDongHieuLuc.length} tác động hiệu lực (${cacTacDongHieuLuc.map((x) => `${x.van_ban_nguon}${x.tu_ngay ? ` từ ${x.tu_ngay}` : ''}`).join(', ')}).`,
    );
  }
  if (tacDongSauNgayTraCuu.length > 0) {
    canhBaoParts.push(
      `Lưu ý KTSTQ: sau ngày ${mocNgay}, Điều này tiếp tục bị thay đổi bởi ${tacDongSauNgayTraCuu.map((x) => `${x.loai} tại ${x.van_ban_nguon} (từ ${x.tu_ngay})`).join('; ')} — KHÔNG áp hồi tố cho tờ khai mở ngày ${mocNgay}.`,
    );
  }
  if (tacDongBiTamNgungHoacChuaHl.length > 0) {
    canhBaoParts.push(
      `Đã loại trừ ${tacDongBiTamNgungHoacChuaHl.length} tác động chưa có hiệu lực hoặc đang bị tạm ngưng (${tacDongBiTamNgungHoacChuaHl.map((x) => `${x.van_ban_nguon}: ${x.ly_do_khong_ap_dung}`).join(', ')}).`,
    );
  }

  return {
    chuan_tai_tao: CHUAN_HOP_NHAT_TAI_NGAY,
    id_dieu: idDieu,
    so_hieu: soHieu,
    dieu,
    tai_ngay: mocNgay,
    tinh_trang_van_ban_tai_ngay: tinhTrangVanBanTaiNgay,
    trang_thai_dieu_tai_ngay: trangThaiDieuTaiNgay,
    muc_do_tai_tao: mucDoTaiTao,
    noi_dung_goc: noiDungGoc,
    noi_dung_hop_nhat_trich_dan: noiDungHopNhatTrichDan,
    cac_tac_dong_hieu_luc: cacTacDongHieuLuc,
    lich_su_da_ap_dung: cacTacDongHieuLuc,
    tac_dong_sau_ngay_tra_cuu: tacDongSauNgayTraCuu,
    tac_dong_bi_tam_ngung_hoac_chua_hl: tacDongBiTamNgungHoacChuaHl,
    canh_bao_ktstq: canhBaoParts.length > 0 ? canhBaoParts.join(' ') : null,
  };
}
