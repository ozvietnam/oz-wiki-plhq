// Dựng và kiểm chuẩn gói dist/ktstq-aeo.json (chuan_ktstq_aeo: ktstq-aeo@1, lop_du_lieu: LUAT).
// Phục vụ Quý 4/2027 (Q4-Đ2, Q4-Đ3): Kiểm tra sau thông quan 5 năm, lưu giữ hồ sơ hải quan, mốc tự khai bổ sung & chế độ Doanh nghiệp ưu tiên (AEO).
// 0% dữ liệu khách hàng PII; 0% phân loại mã HS hay tính thuế suất (thuộc hs-code-api).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import yaml from 'js-yaml';
import { ROOT, khoa, bacNguon, homNay, LUOC_DO_PHIEN_BAN } from './registry.mjs';
import { LOP_DU_LIEU, tinhVanTay, idDieuKhoan } from './van-tay.mjs';
import { docDieuKhoanDayDu } from './dieu-khoan-dist.mjs';
import { chuanHoaTaiNgay } from './hieu-luc-theo-ngay.mjs';

export const CHUAN_KTSTQ_AEO = 'ktstq-aeo@1';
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

/** Đọc tệp registry/ktstq-aeo.yaml; trả null nếu không tồn tại. */
export function docKtstqAeo(root = ROOT) {
  const tep = join(root, 'registry', 'ktstq-aeo.yaml');
  if (!existsSync(tep)) return null;
  const parsed = yaml.load(readFileSync(tep, 'utf8'), { schema: yaml.CORE_SCHEMA });
  return parsed ?? null;
}

/** Kiểm chuẩn dữ liệu KTSTQ & AEO đối với sổ đăng ký và kho điều khoản. */
export function kiemTraKtstqAeo(doc, so, root = ROOT) {
  const loi = [];
  if (!doc || typeof doc !== 'object') {
    loi.push('registry/ktstq-aeo.yaml phải là object hợp lệ');
    return loi;
  }
  if (doc.chuan_ktstq_aeo !== CHUAN_KTSTQ_AEO) {
    loi.push(`chuan_ktstq_aeo phải là "${CHUAN_KTSTQ_AEO}"`);
  }
  const clauseIds = taoTapIdDieuKhoan(root);
  const theoKhoa = so?.theoKhoa || so?.byKhoa;
  const checkVb = (soHieu, ctx) => {
    if (soHieu && !theoKhoa?.has(khoa(soHieu))) {
      loi.push(`${ctx}: so_hieu "${soHieu}" không tồn tại trong registry/van-ban/`);
    }
  };
  const checkId = (idDieu, ctx) => {
    if (idDieu && !clauseIds.has(idDieu)) {
      loi.push(`${ctx}: id_dieu "${idDieu}" không tồn tại trong data/dieu-khoan-day-du/`);
    }
  };

  const ktstq = doc.kiem_tra_sau_thong_quan_va_luu_ho_so;
  if (!ktstq || typeof ktstq !== 'object') {
    loi.push('thiếu kiem_tra_sau_thong_quan_va_luu_ho_so');
  } else {
    for (const [i, v] of (ktstq.van_ban_khung || []).entries()) {
      checkVb(v?.so_hieu, `ktstq.van_ban_khung[${i}]`);
      checkId(v?.id_dieu, `ktstq.van_ban_khung[${i}]`);
    }
    if (!Array.isArray(ktstq.nhom_chung_tu_luu_5_nam) || ktstq.nhom_chung_tu_luu_5_nam.length < 4) {
      loi.push('ktstq.nhom_chung_tu_luu_5_nam phải có >= 4 nhóm chứng từ');
    }
    for (const [i, n] of (ktstq.nhom_chung_tu_luu_5_nam || []).entries()) {
      checkId(n?.id_dieu_hien_hanh, `nhom_chung_tu_luu_5_nam[${i}].id_dieu_hien_hanh`);
      checkId(n?.can_cu_bo_sung, `nhom_chung_tu_luu_5_nam[${i}].can_cu_bo_sung`);
    }
    for (const reqQt of ['KTSTQ_TAI_TRU_SO_CO_QUAN_HAI_QUAN', 'KTSTQ_TAI_TRU_SO_NGUOI_KHAI_HAI_QUAN']) {
      if (!(ktstq.quy_trinh_ktstq || []).some((p) => p?.ma_quy_trinh === reqQt)) {
        loi.push(`ktstq.quy_trinh_ktstq thiếu quy trình ${reqQt}`);
      }
    }
    for (const [i, p] of (ktstq.quy_trinh_ktstq || []).entries()) {
      for (const f of [
        'id_dieu_luat', 'can_cu_quyen_nghia_vu_dn', 'id_dieu_nd_tu_2025_08_15',
        'id_dieu_nd_truoc_2025_08_15', 'id_dieu_tt_tu_2026_02_01', 'id_dieu_tt_truoc_2026_02_01',
        'id_dieu_ket_luan_nd',
      ]) {
        checkId(p?.[f], `quy_trinh_ktstq[${i}].${f}`);
      }
    }
    const moc = ktstq.moc_tu_khai_bo_sung_va_che_tai || {};
    for (const k of ['id_dieu_tt_tu_2026_02_01', 'id_dieu_tt_truoc_2026_02_01', 'id_dieu_khong_xu_phat_tu_2026_07_01']) {
      checkId(moc.khai_bo_sung_truoc_ktstq?.[k], `moc_tu_khai_bo_sung.khai_bo_sung.${k}`);
    }
    checkVb(moc.an_dinh_thue_tai_ngay?.van_ban_tu_2026_07_01, 'an_dinh_thue_tai_ngay.van_ban_tu_2026_07_01');
    checkVb(moc.an_dinh_thue_tai_ngay?.van_ban_truoc_2026_07_01, 'an_dinh_thue_tai_ngay.van_ban_truoc_2026_07_01');
    checkId(moc.an_dinh_thue_tai_ngay?.id_dieu_tu_2026_07_01, 'an_dinh_thue_tai_ngay.id_dieu_tu_2026_07_01');
    checkId(moc.an_dinh_thue_tai_ngay?.id_dieu_tt_goc, 'an_dieu_tt_goc');
    const xpSau = moc.thang_xu_phat_tu_2026_07_01 || {};
    checkVb(xpSau.van_ban, 'thang_xu_phat_tu_2026_07_01.van_ban');
    for (const f of Object.keys(xpSau)) {
      if (f.endsWith('_id')) checkId(xpSau[f], `thang_xu_phat_tu_2026_07_01.${f}`);
    }
    checkVb(moc.thang_xu_phat_truoc_2026_07_01?.van_ban, 'thang_xu_phat_truoc_2026_07_01.van_ban');
    checkVb(moc.thang_xu_phat_truoc_2026_07_01?.van_ban_sua_doi, 'thang_xu_phat_truoc_2026_07_01.van_ban_sua_doi');
  }

  const aeo = doc.doanh_nghiep_uu_tien_aeo;
  if (!aeo || typeof aeo !== 'object') {
    loi.push('thiếu doanh_nghiep_uu_tien_aeo');
  } else {
    for (const [i, v] of (aeo.van_ban_khung || []).entries()) {
      checkVb(v?.so_hieu, `aeo.van_ban_khung[${i}]`);
      checkId(v?.id_dieu, `aeo.van_ban_khung[${i}]`);
    }
  }

  const qd = doc.quy_trinh_nghiep_vu_tham_khao;
  if (qd && typeof qd === 'object') {
    checkVb(qd.so_hieu, 'quy_trinh_nghiep_vu_tham_khao');
    for (const [i, dId] of (qd.dieu_khoan_tham_khao || []).entries()) {
      checkId(dId, `quy_trinh_nghiep_vu_tham_khao.dieu_khoan_tham_khao[${i}]`);
    }
  }
  return loi;
}

/** Dựng gói JSON chuẩn ktstq-aeo@1 (dist/ktstq-aeo.json hoặc in-memory). */
export function dungKtstqAeo(so, root = ROOT, today = homNay()) {
  const raw = docKtstqAeo(root) || {};
  const ktstqRaw = raw.kiem_tra_sau_thong_quan_va_luu_ho_so || {};
  const aeoRaw = raw.doanh_nghiep_uu_tien_aeo || {};
  const boTroRaw = raw.quy_trinh_nghiep_vu_tham_khao || null;

  const ktstq = {
    ...ktstqRaw,
    van_ban_khung: (ktstqRaw.van_ban_khung || []).map((v) => {
      const tb = tomTatVb(v.so_hieu, so);
      return {
        ...tb,
        hieu_luc_tu: v.hieu_luc_tu ?? tb.hieu_luc_tu,
        het_hieu_luc_tu: v.het_hieu_luc_tu ?? tb.het_hieu_luc_tu,
        id_dieu: v.id_dieu || null,
        vai_tro: v.vai_tro || null,
      };
    }),
  };

  const aeo = {
    ...aeoRaw,
    van_ban_khung: (aeoRaw.van_ban_khung || []).map((v) => {
      const tb = tomTatVb(v.so_hieu, so);
      return {
        ...tb,
        hieu_luc_tu: v.hieu_luc_tu ?? tb.hieu_luc_tu,
        het_hieu_luc_tu: v.het_hieu_luc_tu ?? tb.het_hieu_luc_tu,
        id_dieu: v.id_dieu || null,
        vai_tro: v.vai_tro || null,
      };
    }),
  };

  const quyTrinhBoTro = boTroRaw
    ? {
        ...boTroRaw,
        ...tomTatVb(boTroRaw.so_hieu, so),
        lop_du_lieu: LOP_DU_LIEU.BO_TRO,
      }
    : null;

  const payloadKhongVan = {
    luoc_do_phien_ban: LUOC_DO_PHIEN_BAN,
    chuan_ktstq_aeo: CHUAN_KTSTQ_AEO,
    ngay_dung: today,
    lop_du_lieu: LOP_DU_LIEU.LUAT,
    lop_du_lieu_khoi: {
      kiem_tra_sau_thong_quan_va_luu_ho_so: LOP_DU_LIEU.LUAT,
      doanh_nghiep_uu_tien_aeo: LOP_DU_LIEU.LUAT,
      ...(quyTrinhBoTro ? { quy_trinh_nghiep_vu_tham_khao: LOP_DU_LIEU.BO_TRO } : {}),
    },
    doi_tac_tieu_thu: ['erp-xnk', 'ozplugin', 'oz-wiki-plhq'],
    ghi_nguon: GIAY_PHEP,
    mien_tru: MIEN_TRU,
    thong_ke: {
      so_van_ban_ktstq: ktstq.van_ban_khung.length,
      so_nhom_chung_tu_5_nam: (ktstq.nhom_chung_tu_luu_ho_so || ktstq.nhom_chung_tu_luu_5_nam || []).length,
      so_van_ban_aeo: aeo.van_ban_khung.length,
    },
    kiem_tra_sau_thong_quan_va_luu_ho_so: ktstq,
    doanh_nghiep_uu_tien_aeo: aeo,
    ...(quyTrinhBoTro ? { quy_trinh_nghiep_vu_tham_khao: quyTrinhBoTro } : {}),
  };

  return {
    ...payloadKhongVan,
    van: tinhVanTay(payloadKhongVan),
  };
}

function congThemNamNgay(isoDate, soNam = 5) {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const [y, m, d] = isoDate.split('-').map(Number);
  const namMoi = y + soNam;
  // Xử lý ngày 29/02 năm nhuận -> 28/02 nếu năm đích không nhuận
  if (m === 2 && d === 29) {
    const laNhuan = (namMoi % 4 === 0 && namMoi % 100 !== 0) || namMoi % 400 === 0;
    if (!laNhuan) return `${String(namMoi).padStart(4, '0')}-02-28`;
  }
  return `${String(namMoi).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function conHieuLucTaiNgay(vb, taiNgay, ngayKiemTra) {
  if (!taiNgay) {
    return (vb.tinh_trang === 'CON_HIEU_LUC' || vb.tinh_trang === 'HET_HIEU_LUC_MOT_PHAN')
      && (!vb.het_hieu_luc_tu || vb.het_hieu_luc_tu > ngayKiemTra);
  }
  if (vb.hieu_luc_tu && vb.hieu_luc_tu > taiNgay) return false;
  if (vb.het_hieu_luc_tu && vb.het_hieu_luc_tu <= taiNgay) return false;
  return true;
}

/**
 * Tra cứu checklist hồ sơ lưu 5 năm, khung KTSTQ, mốc khai bổ sung & chế độ ưu tiên AEO tại đúng `tai_ngay`.
 */
export function traQuyDinhKtstqVaAeo(opts = {}, ktstqDist = null) {
  const doc = ktstqDist || {};
  const ktstq = doc.kiem_tra_sau_thong_quan_va_luu_ho_so || {};
  const aeo = doc.doanh_nghiep_uu_tien_aeo || {};
  const boTro = doc.quy_trinh_nghiep_vu_tham_khao || null;

  const tnCheck = chuanHoaTaiNgay(opts.tai_ngay);
  const taiNgay = tnCheck.hopLe ? tnCheck.giaTri : null;
  const ngayKiemTra = (opts.ngay_kiem_tra && /^\d{4}-\d{2}-\d{2}$/.test(String(opts.ngay_kiem_tra)))
    ? String(opts.ngay_kiem_tra)
    : homNay();

  const mucDich = opts.muc_dich_nhap ? String(opts.muc_dich_nhap).trim().toUpperCase() : null;
  const loaiHinh = opts.loai_hinh_to_khai ? String(opts.loai_hinh_to_khai).trim().toUpperCase() : null;
  const laGiaCongSxxk = Boolean(
    mucDich === 'GIA_CONG_SXXK'
    || (loaiHinh && /^E(?:21|31|41|52|62)/.test(loaiHinh)),
  );
  const coFtaHoacPvtm = Boolean(opts.co_fta || opts.co_pvtm);
  const coKtcN = Boolean(opts.co_thu_tuc_chuyen_nganh);
  const coMienGiam = Boolean(opts.co_mien_giam);
  const laKinhDoanh = !mucDich || ['KINH_DOANH_TIEU_THU', 'BUU_CHINH_TMDT', 'SAN_XUAT_NOI_BO'].includes(mucDich);
  const laAeo = Boolean(opts.la_doanh_nghiep_aeo);

  const namLuu = ktstq.thoi_hieu_ktstq_va_luu_ho_so_nam || 5;
  const ngayToKhai = taiNgay || ngayKiemTra;
  const hetHanLuuHoSo = congThemNamNgay(ngayToKhai, namLuu);
  const conTrongThoiHieu = Boolean(hetHanLuuHoSo && ngayKiemTra <= hetHanLuuHoSo);

  const vbKtstqTaiNgay = (ktstq.van_ban_khung || []).filter((v) => conHieuLucTaiNgay(v, taiNgay, ngayKiemTra));
  const vbAeoTaiNgay = (aeo.van_ban_khung || []).filter((v) => conHieuLucTaiNgay(v, taiNgay, ngayKiemTra));

  const sau2026_02_01 = !taiNgay || taiNgay >= '2026-02-01';
  const sau2026_07_01 = !taiNgay || taiNgay >= '2026-07-01';
  const sau2025_08_15 = !taiNgay || taiNgay >= '2025-08-15';
  const sau2025_07_01 = !taiNgay || taiNgay >= '2025-07-01';

  const danhSachChungTu = (ktstq.nhom_chung_tu_luu_5_nam || []).filter((nhom) => {
    if (nhom.bat_buoc_mac_dinh) return true;
    if (nhom.bat_buoc_khi === 'co_thu_tuc_chuyen_nganh') return coKtcN;
    if (nhom.bat_buoc_khi === 'co_fta_hoac_pvtm') return coFtaHoacPvtm;
    if (nhom.bat_buoc_khi === 'gia_cong_sxxk') return laGiaCongSxxk;
    if (nhom.bat_buoc_khi === 'co_mien_giam') return coMienGiam;
    if (nhom.bat_buoc_khi === 'nhap_khau_kinh_doanh') return laKinhDoanh;
    return false;
  }).map((nhom) => ({
    ma_nhom: nhom.ma_nhom,
    ten: nhom.ten,
    can_cu_tai_ngay: sau2026_02_01
      ? (nhom.id_dieu_hien_hanh || 'vb:121-2025-tt-btc:d:1:k:5')
      : '38/2015/TT-BTC Đ.16a (sửa đổi bởi 39/2018/TT-BTC)',
    ...(nhom.can_cu_bo_sung ? { can_cu_bo_sung: nhom.can_cu_bo_sung } : {}),
  }));

  const moc = ktstq.moc_tu_khai_bo_sung_va_che_tai || {};
  const thangXuPhat = sau2026_07_01
    ? (moc.thang_xu_phat_tu_2026_07_01 || { van_ban: '169/2026/NĐ-CP' })
    : (moc.thang_xu_phat_truoc_2026_07_01 || { van_ban: '128/2020/NĐ-CP', van_ban_sua_doi: '102/2021/NĐ-CP' });

  const quyTrinhKtstq = (ktstq.quy_trinh_ktstq || []).map((q) => ({
    ma_quy_trinh: q.ma_quy_trinh,
    ten: q.ten,
    thoi_han_toi_da_ngay_lam_viec: q.thoi_han_kiem_tra_toi_da_ngay_lam_viec,
    ...(q.gia_han_toi_da_ngay_lam_viec ? { gia_han_toi_da_ngay_lam_viec: q.gia_han_toi_da_ngay_lam_viec } : {}),
    can_cu_luat: q.id_dieu_luat,
    can_cu_nghi_dinh: sau2025_08_15 ? q.id_dieu_nd_tu_2025_08_15 : q.id_dieu_nd_truoc_2025_08_15,
    can_cu_thong_tu: sau2026_02_01 ? q.id_dieu_tt_tu_2026_02_01 : q.id_dieu_tt_truoc_2026_02_01,
  }));

  const includeBoTro = Boolean(boTro && (!taiNgay || taiNgay >= (boTro.hieu_luc_tu || '2026-02-01')));

  return {
    chuan_ktstq_aeo: doc.chuan_ktstq_aeo || CHUAN_KTSTQ_AEO,
    tai_ngay: taiNgay || ngayKiemTra,
    ngay_kiem_tra: ngayKiemTra,
    thoi_hieu_luu_ho_so_nam: namLuu,
    het_han_luu_ho_so_5_nam: hetHanLuuHoSo,
    con_trong_thoi_hieu_ktstq_5_nam: conTrongThoiHieu,
    trang_thai_thoi_hieu: conTrongThoiHieu
      ? `CÒN TRONG THỜI HIỆU KTSTQ 5 NĂM (lưu hồ sơ tối thiểu đến hết ${hetHanLuuHoSo}).`
      : `ĐÃ QUA MỐC 5 NĂM kể từ ngày mở tờ khai (${ngayToKhai} → ${hetHanLuuHoSo}; lưu ý thời hiệu xử phạt hành vi trốn thuế chưa tới mức hình sự vẫn là 5 năm).`,
    can_cu_phap_ly_tai_ngay: {
      van_ban_ktstq: vbKtstqTaiNgay.map((v) => ({ so_hieu: v.so_hieu, vai_tro: v.vai_tro, id_dieu: v.id_dieu || null })),
      van_ban_aeo: vbAeoTaiNgay.map((v) => ({ so_hieu: v.so_hieu, vai_tro: v.vai_tro, id_dieu: v.id_dieu || null })),
    },
    checklist_chung_tu_luu_5_nam: danhSachChungTu,
    quy_trinh_ktstq: quyTrinhKtstq,
    tu_khai_bo_sung_va_an_dinh_thue: {
      cua_so_khai_bo_sung_khong_phat_ngay: moc.khai_bo_sung_truoc_ktstq?.cua_so_khong_bi_xu_phat_ngay_ke_tu_thong_quan || 60,
      can_cu_khai_bo_sung: sau2026_02_01
        ? (moc.khai_bo_sung_truoc_ktstq?.id_dieu_tt_tu_2026_02_01 || 'vb:121-2025-tt-btc:d:1:k:8')
        : (moc.khai_bo_sung_truoc_ktstq?.id_dieu_tt_truoc_2026_02_01 || 'vb:38-2015-tt-btc:d:20'),
      can_cu_an_dinh_thue: sau2026_07_01
        ? (moc.an_dinh_thue_tai_ngay?.van_ban_tu_2026_07_01 || '108/2025/QH15')
        : (moc.an_dinh_thue_tai_ngay?.van_ban_truoc_2026_07_01 || '38/2019/QH14'),
      thang_che_tai_tai_ngay: thangXuPhat,
    },
    che_do_doanh_nghiep_uu_tien_aeo: {
      la_doanh_nghiep_aeo: laAeo,
      thoi_han_cong_nhan_nam: aeo.thoi_han_cong_nhan_nam || 3,
      co_uu_tien_ban_dan_ai_tu_90_2025: sau2025_07_01,
      dac_quyen: laAeo
        ? (aeo.dac_quyen_noi_bat || []).filter((item) => sau2025_07_01 || !/90\/2025\/QH15/.test(item))
        : [
            'Doanh nghiệp chưa phải AEO chịu kiểm tra tuân thủ và đánh giá rủi ro thông thường; lưu giữ đủ bộ hồ sơ 5 năm để duy trì lịch sử tuân thủ hướng tới xét công nhận AEO (thời hạn 03 năm, gia hạn 03 năm).',
          ],
    },
    ...(includeBoTro ? { quy_trinh_tham_khao_bo_tro: { so_hieu: boTro.so_hieu, pham_vi: boTro.pham_vi, lop_du_lieu: LOP_DU_LIEU.BO_TRO } } : {}),
  };
}
