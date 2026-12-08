// Trích xuất Thực thể Pháp lý & Tuân thủ XNK tất định ghim tọa độ ký tự (chuan_thuc_the: thuc-the-plhq@1).
// Ranh giới 0% chồng lấn với hs-code-api: CẤM trích xuất thực thể tên hàng hóa để phân loại mã HS,
// CẤM giải thích GIR 1-6, CẤM tính thuế suất MFN/FTA/VAT.
// Mọi điểm neo điều khoản nguồn bậc A bắt buộc thỏa bất biến luatdo:
//   noi_dung.slice(vi_tri[0], vi_tri[1]) === khop_nguyen_van && van_tay === tinhVanTay(khop_nguyen_van)
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import yaml from 'js-yaml';
import { ROOT, khoa, boDau, homNay, LUOC_DO_PHIEN_BAN } from './registry.mjs';
import { LOP_DU_LIEU, tinhVanTay } from './van-tay.mjs';
import { dungDieuKhoan, dungCasIndex } from './dieu-khoan-dist.mjs';
import { dungThuTucChuyenNganh } from './thu-tuc-chuyen-nganh.mjs';
import { dungPhongVeThuongMai } from './phong-ve-thuong-mai.mjs';
import { docXuatXuFta } from './xuat-xu-fta.mjs';

export const CHUAN_LOAI_HINH_HAI_QUAN = 'loai-hinh-hai-quan@1';
export const CHUAN_THUC_THE_PLHQ = 'thuc-the-plhq@1';
export const GIAY_PHEP = 'CC BY 4.0 — https://creativecommons.org/licenses/by/4.0/';
export const MIEN_TRU = 'Tham khảo, không phải tư vấn pháp lý. Xem và đối chiếu văn bản gốc nguồn bậc A trước khi áp dụng.';

export const NHOM_THUC_THE_PLHQ = Object.freeze([
  'LOAI_HINH_HAI_QUAN',
  'QUY_CHUAN_TIEU_CHUAN',
  'CHUNG_TU_BIEU_MAU',
  'THU_TUC_CHUYEN_NGANH',
  'THOI_HAN_LUAT_DINH',
  'CO_QUAN_THAM_QUYEN',
  'BIEN_PHAP_PVTM',
  'HOA_CHAT_CAS',
]);

/**
 * 8 chủ thể tuân thủ pháp luật XNK (OASIS Akoma Ntoso TLCOrganization/TLCRole/TLCPerson + LegalRuleML Bearer),
 * ánh xạ sang mặt nạ 8-bit (`actor_mask`) và kết nối cạnh `AP_DUNG_CHO` trong `do-thi-plhq`.
 */
export const CHU_THE_TUAN_THU_PLHQ = Object.freeze([
  {
    id: 'ct_dn:doanh-nghiep-xnk-thuong-mai',
    ma: 'DN_XNK_THUONG_MAI',
    nhom_chu_the: 'DOANH_NGHIEP',
    bit: 0x01,
    ten: 'Doanh nghiệp xuất nhập khẩu thương mại',
    van_ban_mac_dinh: ['54/2014/QH13', '169/2026/NĐ-CP', '108/2025/QH15'],
    neo_mau: { slug: '169-2026-nd-cp', phrase: 'tổ chức, cá nhân' },
  },
  {
    id: 'ct_dn:doanh-nghiep-gia-cong-sxxk-dncx',
    ma: 'DN_GIA_CONG_SXXK_DNCX',
    nhom_chu_the: 'DOANH_NGHIEP',
    bit: 0x02,
    ten: 'Doanh nghiệp gia công, sản xuất xuất khẩu, chế xuất (DNCX)',
    van_ban_mac_dinh: ['169/2026/NĐ-CP', '38/2015/TT-BTC'],
    neo_mau: { slug: '169-2026-nd-cp', phrase: 'gia công, sản xuất xuất khẩu, chế xuất' },
  },
  {
    id: 'ct_dn:doanh-nghiep-uu-tien-aeo',
    ma: 'DN_UU_TIEN_AEO',
    nhom_chu_the: 'DOANH_NGHIEP',
    bit: 0x04,
    ten: 'Doanh nghiệp ưu tiên hải quan (AEO)',
    van_ban_mac_dinh: ['81/2019/TT-BTC', '54/2014/QH13'],
    neo_mau: { slug: '81-2019-tt-btc', phrase: 'Doanh nghiệp ưu tiên' },
  },
  {
    id: 'ct_dn:dai-ly-hai-quan',
    ma: 'DAI_LY_HAI_QUAN',
    nhom_chu_the: 'DOANH_NGHIEP',
    bit: 0x08,
    ten: 'Đại lý làm thủ tục hải quan',
    van_ban_mac_dinh: ['81/2019/TT-BTC', '54/2014/QH13'],
    neo_mau: { slug: '81-2019-tt-btc', phrase: 'đại lý làm thủ tục hải quan' },
  },
  {
    id: 'ct_dn:doanh-nghiep-kho-bai-cang-van-tai',
    ma: 'DN_KHO_BAI_CANG_VAN_TAI',
    nhom_chu_the: 'DOANH_NGHIEP',
    bit: 0x10,
    ten: 'Doanh nghiệp kinh doanh kho, bãi, cảng, vận tải quốc tế',
    van_ban_mac_dinh: ['169/2026/NĐ-CP', '54/2014/QH13'],
    neo_mau: { slug: '169-2026-nd-cp', phrase: 'kho ngoại quan' },
  },
  {
    id: 'ct_hkd:ho-kinh-doanh',
    ma: 'HO_KINH_DOANH',
    nhom_chu_the: 'HO_KINH_DOANH',
    bit: 0x20,
    ten: 'Hộ kinh doanh, hộ gia đình',
    van_ban_mac_dinh: ['169/2026/NĐ-CP'],
    neo_mau: { slug: '169-2026-nd-cp', phrase: 'Hộ kinh doanh, hộ gia đình' },
  },
  {
    id: 'ct_cn:ca-nhan',
    ma: 'CA_NHAN',
    nhom_chu_the: 'CA_NHAN',
    bit: 0x40,
    ten: 'Cá nhân, hành khách xuất nhập cảnh',
    van_ban_mac_dinh: ['169/2026/NĐ-CP'],
    neo_mau: { slug: '169-2026-nd-cp', phrase: 'người xuất cảnh, nhập cảnh' },
  },
  {
    id: 'ct_pn:phap-nhan-thuong-mai-hinh-su',
    ma: 'PHAP_NHAN_THUONG_MAI_HS',
    nhom_chu_the: 'DOANH_NGHIEP',
    bit: 0x80,
    ten: 'Pháp nhân thương mại (trách nhiệm hình sự)',
    van_ban_mac_dinh: ['100/2015/QH13'],
    neo_mau: { slug: '100-2015-qh13', phrase: 'Pháp nhân thương mại' },
  },
]);

export const CHIEU_LOAI_HINH = Object.freeze(['XUAT_KHAU', 'NHAP_KHAU']);
export const NHOM_NGHIEP_VU_LOAI_HINH = Object.freeze([
  'KINH_DOANH',
  'CHUYEN_MUC_DICH_SU_DUNG',
  'CHE_XUAT_DNCX',
  'GIA_CONG',
  'SAN_XUAT_XUAT_KHAU',
  'TAM_NHAP_TAI_XUAT',
  'KHO_NGOAI_QUAN_PHI_THUE_QUAN',
  'LOAI_HINH_KHAC',
]);

// 40 mã loại hình XNK chính thức trên VNACCS theo Quyết định 1357/QĐ-TCHQ (16 XK + 24 NK).
export const MA_LOAI_HINH_XUAT_KHAU = Object.freeze([
  'B11', 'B12', 'B13',
  'E42', 'E52', 'E54', 'E62', 'E82',
  'G21', 'G22', 'G23', 'G24', 'G61',
  'C12', 'C22',
  'H21',
]);

export const MA_LOAI_HINH_NHAP_KHAU = Object.freeze([
  'A11', 'A12', 'A21', 'A31', 'A41', 'A42', 'A43', 'A44',
  'E11', 'E13', 'E15', 'E21', 'E23', 'E31', 'E33', 'E41',
  'G11', 'G12', 'G13', 'G14', 'G51',
  'C11', 'C21',
  'H11',
]);

const TRUONG_CAM_HS_API = new Set([
  'thue_suat',
  'muc_thue',
  'bieu_thue_chi_tiet',
  'thue_mfn',
  'thue_fta',
  'phan_loai_gir',
  'gir_1_6',
  'bang_thue_cong_ty',
  'ma_hs_thue',
]);

const CHIEU_SET = new Set(CHIEU_LOAI_HINH);
const NHOM_NV_SET = new Set(NHOM_NGHIEP_VU_LOAI_HINH);
const MA_XK_SET = new Set(MA_LOAI_HINH_XUAT_KHAU);
const MA_NK_SET = new Set(MA_LOAI_HINH_NHAP_KHAU);
const RE_MA_LOAI_HINH = /^[ABCEGH]\d{2}$/;

/** Chuẩn hóa khóa NFC chữ thường (giữ nguyên dấu tiếng Việt). */
export function chuanKhoaNfc(s) {
  return String(s || '')
    .normalize('NFC')
    .replace(/\u00a0/g, ' ')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Chuẩn hóa khóa ASCII không dấu chữ thường. */
export function chuanKhoaKhongDau(s) {
  return boDau(chuanKhoaNfc(s))
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function slugDonGian(s) {
  return boDau(String(s || ''))
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function quetTruongCam(obj, prefix, loi) {
  if (!obj || typeof obj !== 'object') return;
  if (Array.isArray(obj)) {
    obj.forEach((item, i) => quetTruongCam(item, `${prefix}[${i}]`, loi));
    return;
  }
  for (const [k, val] of Object.entries(obj)) {
    if (TRUONG_CAM_HS_API.has(k)) {
      loi.push(`${prefix} vi phạm ranh giới hs-code-api: không được chứa trường "${k}"`);
    }
    if (val && typeof val === 'object') {
      quetTruongCam(val, `${prefix}.${k}`, loi);
    }
  }
}

/** Đọc sổ `registry/loai-hinh-hai-quan.yaml`; trả `null` nếu tệp chưa tồn tại. */
export function docLoaiHinhHaiQuan(root = ROOT) {
  const tep = join(root, 'registry', 'loai-hinh-hai-quan.yaml');
  if (!existsSync(tep)) return null;
  const parsed = yaml.load(readFileSync(tep, 'utf8'), { schema: yaml.CORE_SCHEMA });
  return parsed ?? null;
}

/**
 * Kiểm chuẩn `registry/loai-hinh-hai-quan.yaml` đối với sổ đăng ký `so`.
 * Tương thích cả 2 kiểu gọi: `kiemTraLoaiHinhHaiQuan(so, root)` và `kiemTraLoaiHinhHaiQuan(lhDoc, so, root)`.
 * Trả mảng chuỗi lỗi (`[]` nếu hợp lệ 100%).
 */
export function kiemTraLoaiHinhHaiQuan(soOrDoc, rootOrSo = ROOT, maybeRoot = ROOT) {
  let doc;
  let so;
  let root;
  if (
    soOrDoc
    && typeof soOrDoc === 'object'
    && (soOrDoc.theoKhoa instanceof Map || Array.isArray(soOrDoc.vanBan))
  ) {
    so = soOrDoc;
    root = typeof rootOrSo === 'string' ? rootOrSo : ROOT;
    doc = docLoaiHinhHaiQuan(root);
  } else {
    doc = soOrDoc;
    so = rootOrSo;
    root = typeof maybeRoot === 'string' ? maybeRoot : ROOT;
  }

  const loi = [];
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) {
    return ['registry/loai-hinh-hai-quan.yaml phải là object hợp lệ'];
  }
  quetTruongCam(doc, 'loai-hinh-hai-quan.yaml', loi);

  if (doc.chuan_loai_hinh !== CHUAN_LOAI_HINH_HAI_QUAN) {
    loi.push(`chuan_loai_hinh phải là "${CHUAN_LOAI_HINH_HAI_QUAN}" (nhận "${doc.chuan_loai_hinh}")`);
  }

  if (Array.isArray(doc.van_ban_khung)) {
    for (const sh of doc.van_ban_khung) {
      if (typeof sh !== 'string' || !sh.trim()) {
        loi.push('van_ban_khung chứa số hiệu rỗng');
      } else if (!so?.theoKhoa?.get(khoa(sh))?.length) {
        loi.push(`van_ban_khung "${sh}" không tồn tại trong so.theoKhoa`);
      }
    }
  }

  if (!Array.isArray(doc.loai_hinh) || doc.loai_hinh.length === 0) {
    loi.push('thiếu loai_hinh[] (phải khai báo đủ 40 mã loại hình VNACCS)');
    return loi;
  }

  if (doc.loai_hinh.length !== 40) {
    loi.push(`loai_hinh[] phải có đúng 40 mã loại hình VNACCS theo QĐ 1357/QĐ-TCHQ (hiện có ${doc.loai_hinh.length})`);
  }

  const seenMa = new Set();
  let demXk = 0;
  let demNk = 0;

  doc.loai_hinh.forEach((item, idx) => {
    const rawMa = typeof item?.ma === 'string' ? item.ma.trim() : '';
    const at = rawMa ? `loai_hinh[${idx}] (${rawMa})` : `loai_hinh[${idx}]`;
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      loi.push(`${at} phải là object`);
      return;
    }
    if (!RE_MA_LOAI_HINH.test(rawMa)) {
      loi.push(`${at} ma "${rawMa}" không đúng định dạng mã loại hình VNACCS ([ABCEGH]\\d{2})`);
    } else if (seenMa.has(rawMa)) {
      loi.push(`${at} trùng mã loại hình "${rawMa}"`);
    } else {
      seenMa.add(rawMa);
    }

    if (typeof item.ten !== 'string' || !item.ten.trim()) {
      loi.push(`${at} thiếu ten`);
    }
    if (!CHIEU_SET.has(item.chieu)) {
      loi.push(`${at} chieu "${item.chieu}" phải là XUAT_KHAU hoặc NHAP_KHAU`);
    } else if (item.chieu === 'XUAT_KHAU') {
      demXk += 1;
      if (rawMa && !MA_XK_SET.has(rawMa)) {
        loi.push(`${at} mã "${rawMa}" không thuộc 16 mã xuất khẩu chuẩn của QĐ 1357/QĐ-TCHQ`);
      }
    } else {
      demNk += 1;
      if (rawMa && !MA_NK_SET.has(rawMa)) {
        loi.push(`${at} mã "${rawMa}" không thuộc 24 mã nhập khẩu chuẩn của QĐ 1357/QĐ-TCHQ`);
      }
    }

    if (!NHOM_NV_SET.has(item.nhom_nghiep_vu)) {
      loi.push(`${at} nhom_nghiep_vu "${item.nhom_nghiep_vu}" không hợp lệ`);
    }

    if (!Array.isArray(item.van_ban_can_cu) || item.van_ban_can_cu.length === 0) {
      loi.push(`${at} van_ban_can_cu phải là mảng số hiệu không rỗng`);
    } else {
      let co1357 = false;
      for (const sh of item.van_ban_can_cu) {
        if (typeof sh !== 'string' || !sh.trim()) {
          loi.push(`${at} van_ban_can_cu chứa phần tử không hợp lệ`);
        } else {
          if (khoa(sh) === khoa('1357/QĐ-TCHQ')) co1357 = true;
          if (!so?.theoKhoa?.get(khoa(sh))?.length) {
            loi.push(`${at} van_ban_can_cu "${sh}" không tồn tại trong so.theoKhoa`);
          }
        }
      }
      if (!co1357) {
        loi.push(`${at} van_ban_can_cu bắt buộc tham chiếu 1357/QĐ-TCHQ`);
      }
    }

    if (!Array.isArray(item.tu_khoa_dong_nghia) || item.tu_khoa_dong_nghia.length === 0) {
      loi.push(`${at} tu_khoa_dong_nghia phải là mảng không rỗng`);
    } else {
      for (const kw of item.tu_khoa_dong_nghia) {
        if (typeof kw !== 'string' || !kw.trim()) {
          loi.push(`${at} tu_khoa_dong_nghia chứa chuỗi rỗng`);
        }
      }
    }

    if (typeof item.ghi_chu_chinh_sach !== 'string' || !item.ghi_chu_chinh_sach.trim()) {
      loi.push(`${at} thiếu ghi_chu_chinh_sach`);
    }
  });

  if (demXk !== 16) {
    loi.push(`tổng mã XUAT_KHAU phải là 16 (nhận ${demXk})`);
  }
  if (demNk !== 24) {
    loi.push(`tổng mã NHAP_KHAU phải là 24 (nhận ${demNk})`);
  }
  for (const m of MA_LOAI_HINH_XUAT_KHAU) {
    if (!seenMa.has(m)) loi.push(`thiếu mã xuất khẩu chuẩn "${m}"`);
  }
  for (const m of MA_LOAI_HINH_NHAP_KHAU) {
    if (!seenMa.has(m)) loi.push(`thiếu mã nhập khẩu chuẩn "${m}"`);
  }

  return loi;
}

/**
 * Tạo điểm neo điều khoản chuẩn `luatdo` Invariant từ `noi_dung` gốc.
 */
function taoDiemNeo(idDieu, soHieu, noiDungGoc, start, end) {
  const khopNguyenVan = noiDungGoc.slice(start, end);
  return {
    id_dieu: idDieu,
    so_hieu: soHieu,
    vi_tri: [start, end],
    khop_nguyen_van: khopNguyenVan,
    van_tay: tinhVanTay(khopNguyenVan),
  };
}

/**
 * Xây dựng tập điều khoản nguồn A không mơ hồ ID (mỗi `id_dieu` ánh xạ duy nhất 1 chuỗi `noi_dung`
 * trên toàn bộ `dungDieuKhoan(so, root).nguyen_van_nguon_a`).
 */
export function taoTapDieuKhoanNguonAKhongMoHo(so, root = ROOT, dieuKhoanDist = null) {
  const dk = dieuKhoanDist || dungDieuKhoan(so, root);
  const byIdTexts = new Map();
  const rawEntries = [];
  let tongDieuKhoan = 0;

  for (const vb of dk.nguyen_van_nguon_a || []) {
    for (const c of vb.dieu_khoan || []) {
      tongDieuKhoan += 1;
      if (typeof c?.id !== 'string' || typeof c?.noi_dung !== 'string' || !c.noi_dung) continue;
      let bucket = byIdTexts.get(c.id);
      if (!bucket) {
        bucket = new Set();
        byIdTexts.set(c.id, bucket);
      }
      bucket.add(c.noi_dung);
      rawEntries.push({
        id: c.id,
        so_hieu: vb.so_hieu,
        slug: vb.slug,
        dieu: c.dieu,
        khoan: c.khoan ?? null,
        diem: c.diem ?? null,
        noi_dung: c.noi_dung,
      });
    }
  }

  const clauseById = new Map();
  const allTextsById = byIdTexts;
  for (const entry of rawEntries) {
    const texts = byIdTexts.get(entry.id);
    if (texts && texts.size === 1 && !clauseById.has(entry.id)) {
      clauseById.set(entry.id, entry);
    }
  }

  return {
    clauseById,
    clauses: [...clauseById.values()],
    allTextsById,
    tongDieuKhoanNguonA: tongDieuKhoan,
  };
}

function chuanSoHieuSo(soHieu, so) {
  if (!soHieu) return null;
  const d = so?.theoKhoa?.get(khoa(soHieu))?.[0];
  return d?.so_hieu || null;
}

function gopKhoaTimKiem({ id, ma, ten, tuKhoaDongNghia, vanBanCanCu }) {
  const nfcSet = new Set();
  const asciiSet = new Set();

  const pushKey = (raw) => {
    const kNfc = chuanKhoaNfc(raw);
    if (!kNfc) return;
    nfcSet.add(kNfc);
    const kAscii = chuanKhoaKhongDau(kNfc);
    if (kAscii) asciiSet.add(kAscii);
  };

  pushKey(id);
  const shortId = String(id || '').includes(':') ? String(id).split(':').slice(1).join(':') : '';
  if (shortId && shortId.length >= 2) pushKey(shortId);
  if (ma) pushKey(ma);
  if (ten) pushKey(ten);
  for (const kw of tuKhoaDongNghia || []) pushKey(kw);
  for (const sh of vanBanCanCu || []) pushKey(sh);

  return {
    khoa_chinh_xac_nfc: [...nfcSet].sort(),
    khoa_khong_dau: [...asciiSet].sort(),
  };
}

function dongGoiThucThe({
  id,
  nhom,
  lop_du_lieu,
  ma = null,
  ten,
  tu_khoa_dong_nghia = [],
  van_ban_can_cu = [],
  diem_neo_dieu_khoan = [],
  thuoc_tinh = {},
}) {
  const cleanSyn = [...new Set(
    (tu_khoa_dong_nghia || [])
      .map((x) => String(x || '').normalize('NFC').replace(/\s+/g, ' ').trim())
      .filter(Boolean),
  )];
  const cleanVb = [...new Set((van_ban_can_cu || []).filter(Boolean))];
  const { khoa_chinh_xac_nfc, khoa_khong_dau } = gopKhoaTimKiem({
    id,
    ma,
    ten,
    tuKhoaDongNghia: cleanSyn,
    vanBanCanCu: cleanVb,
  });

  const core = {
    id,
    nhom,
    lop_du_lieu,
    ma,
    ten: String(ten || '').normalize('NFC').trim(),
    tu_khoa_dong_nghia: cleanSyn,
    khoa_chinh_xac_nfc,
    khoa_khong_dau,
    van_ban_can_cu: cleanVb,
    diem_neo_dieu_khoan,
    thuoc_tinh,
  };

  return {
    ...core,
    van: tinhVanTay(core),
  };
}

// Danh mục chứng từ pháp lý & biểu mẫu chuẩn XNK (nhóm 3: CHUNG_TU_BIEU_MAU).
const DANH_MUC_CHUNG_TU_CHUAN = [
  {
    id: 'ct:cfs',
    ma: 'CFS',
    ten: 'Giấy chứng nhận lưu hành tự do (CFS)',
    loai_chung_tu: 'CHUNG_NHAN_LUU_HANH',
    tu_khoa: ['CFS', 'Certificate of Free Sale', 'Giấy chứng nhận lưu hành tự do', 'chứng nhận lưu hành tự do'],
    van_ban_mac_dinh: ['69/2018/NĐ-CP', '06/2011/TT-BYT', '98/2021/NĐ-CP'],
    regex: /Giấy\s+chứng\s+nhận\s+lưu\s+hành\s+tự\s+do(?:\s*\(\s*CFS\s*\))?|(?<![\p{L}\p{N}])CFS(?![\p{L}\p{N}])/gu,
  },
  {
    id: 'ct:cpp',
    ma: 'CPP',
    ten: 'Giấy chứng nhận sản phẩm dược phẩm (CPP)',
    loai_chung_tu: 'CHUNG_NHAN_DUOC',
    tu_khoa: ['CPP', 'Certificate of Pharmaceutical Product', 'Giấy chứng nhận sản phẩm dược', 'Giấy chứng nhận sản phẩm dược phẩm'],
    van_ban_mac_dinh: ['105/2016/QH13', '54/2017/NĐ-CP'],
    regex: /Giấy\s+chứng\s+nhận\s+sản\s+phẩm\s+dược(?:\s+phẩm)?(?:\s*\(\s*CPP\s*\))?|(?<![\p{L}\p{N}])CPP(?![\p{L}\p{N}])/gu,
  },
  {
    id: 'ct:gmp',
    ma: 'GMP',
    ten: 'Giấy chứng nhận Thực hành tốt sản xuất (GMP)',
    loai_chung_tu: 'HE_THONG_CHAT_LUONG',
    tu_khoa: ['GMP', 'Good Manufacturing Practice', 'Thực hành tốt sản xuất', 'EU-GMP', 'WHO-GMP', 'CGMP-ASEAN'],
    van_ban_mac_dinh: ['105/2016/QH13', '15/2018/NĐ-CP'],
    regex: /[Tt]hực\s+hành\s+tốt\s+sản\s+xuất(?:\s+thuốc|\s+mỹ\s+phẩm|\s+thực\s+phẩm\s+bảo\s+vệ\s+sức\s+khỏe)?(?:\s*\(\s*GMP\s*\))?|(?<![\p{L}\p{N}])GMP(?![\p{L}\p{N}])/gu,
  },
  {
    id: 'ct:iso-13485',
    ma: 'ISO 13485',
    ten: 'Giấy chứng nhận quản lý chất lượng trang thiết bị y tế ISO 13485',
    loai_chung_tu: 'HE_THONG_CHAT_LUONG',
    tu_khoa: ['ISO 13485', 'ISO 13485:2016', 'chứng nhận ISO 13485', 'quản lý chất lượng trang thiết bị y tế'],
    van_ban_mac_dinh: ['98/2021/NĐ-CP'],
    regex: /(?<![\p{L}\p{N}])ISO\s*13485(?:\s*:\s*\d{4})?(?![\p{L}\p{N}])/gu,
  },
  {
    id: 'ct:co',
    ma: 'C/O',
    ten: 'Giấy chứng nhận xuất xứ hàng hóa (C/O)',
    loai_chung_tu: 'CHUNG_NHAN_XUAT_XU',
    tu_khoa: ['C/O', 'CO', 'Certificate of Origin', 'Giấy chứng nhận xuất xứ hàng hóa', 'chứng từ chứng nhận xuất xứ hàng hóa'],
    van_ban_mac_dinh: ['31/2018/NĐ-CP', '33/2023/TT-BTC', '38/2015/TT-BTC'],
    regex: /Giấy\s+chứng\s+nhận\s+xuất\s+xứ\s+hàng\s+hóa(?:\s*\(\s*C\/O\s*\))?|(?<![\p{L}\p{N}/])C\/O(?![\p{L}\p{N}/])/gu,
  },
  {
    id: 'ct:co-form-d',
    ma: 'C/O Form D',
    ten: 'Giấy chứng nhận xuất xứ hàng hóa C/O mẫu D (ATIGA)',
    loai_chung_tu: 'CHUNG_NHAN_XUAT_XU',
    ma_fta: 'ATIGA',
    tu_khoa: ['C/O Form D', 'C/O mẫu D', 'Form D', 'mẫu D', 'e-Form D', 'Giấy chứng nhận xuất xứ mẫu D'],
    van_ban_mac_dinh: ['10/2022/TT-BCT', '33/2023/TT-BTC'],
    regex: /(?:C\/O|Giấy\s+chứng\s+nhận\s+xuất\s+xứ(?:\s+hàng\s+hóa)?)\s+(?:mẫu|Form)\s+D(?![\p{L}\p{N}])|(?<![\p{L}\p{N}])e-Form\s+D(?![\p{L}\p{N}])/giu,
  },
  {
    id: 'ct:co-form-e',
    ma: 'C/O Form E',
    ten: 'Giấy chứng nhận xuất xứ hàng hóa C/O mẫu E (ACFTA)',
    loai_chung_tu: 'CHUNG_NHAN_XUAT_XU',
    ma_fta: 'ACFTA',
    tu_khoa: ['C/O Form E', 'C/O mẫu E', 'Form E', 'mẫu E', 'Giấy chứng nhận xuất xứ mẫu E'],
    van_ban_mac_dinh: ['12/2019/TT-BCT', '33/2023/TT-BTC'],
    regex: /(?:C\/O|Giấy\s+chứng\s+nhận\s+xuất\s+xứ(?:\s+hàng\s+hóa)?)\s+(?:mẫu|Form)\s+E(?![\p{L}\p{N}])/giu,
  },
  {
    id: 'ct:co-form-ak',
    ma: 'C/O Form AK',
    ten: 'Giấy chứng nhận xuất xứ hàng hóa C/O mẫu AK (AKFTA)',
    loai_chung_tu: 'CHUNG_NHAN_XUAT_XU',
    ma_fta: 'AKFTA',
    tu_khoa: ['C/O Form AK', 'C/O mẫu AK', 'Form AK', 'mẫu AK'],
    van_ban_mac_dinh: ['20/2014/TT-BCT', '33/2023/TT-BTC'],
    regex: /(?:C\/O|Giấy\s+chứng\s+nhận\s+xuất\s+xứ(?:\s+hàng\s+hóa)?)\s+(?:mẫu|Form)\s+AK(?![\p{L}\p{N}])/giu,
  },
  {
    id: 'ct:co-form-aj',
    ma: 'C/O Form AJ',
    ten: 'Giấy chứng nhận xuất xứ hàng hóa C/O mẫu AJ (AJCEP)',
    loai_chung_tu: 'CHUNG_NHAN_XUAT_XU',
    ma_fta: 'AJCEP',
    tu_khoa: ['C/O Form AJ', 'C/O mẫu AJ', 'Form AJ', 'mẫu AJ'],
    van_ban_mac_dinh: ['37/2022/TT-BCT', '33/2023/TT-BTC'],
    regex: /(?:C\/O|Giấy\s+chứng\s+nhận\s+xuất\s+xứ(?:\s+hàng\s+hóa)?)\s+(?:mẫu|Form)\s+AJ(?![\p{L}\p{N}])/giu,
  },
  {
    id: 'ct:co-form-ai',
    ma: 'C/O Form AI',
    ten: 'Giấy chứng nhận xuất xứ hàng hóa C/O mẫu AI (AIFTA)',
    loai_chung_tu: 'CHUNG_NHAN_XUAT_XU',
    ma_fta: 'AIFTA',
    tu_khoa: ['C/O Form AI', 'C/O mẫu AI', 'Form AI', 'mẫu AI'],
    van_ban_mac_dinh: ['15/2010/TT-BCT', '33/2023/TT-BTC'],
    regex: /(?:C\/O|Giấy\s+chứng\s+nhận\s+xuất\s+xứ(?:\s+hàng\s+hóa)?)\s+(?:mẫu|Form)\s+AI(?![\p{L}\p{N}])/giu,
  },
  {
    id: 'ct:co-form-aanz',
    ma: 'C/O Form AANZ',
    ten: 'Giấy chứng nhận xuất xứ hàng hóa C/O mẫu AANZ (AANZFTA)',
    loai_chung_tu: 'CHUNG_NHAN_XUAT_XU',
    ma_fta: 'AANZFTA',
    tu_khoa: ['C/O Form AANZ', 'C/O mẫu AANZ', 'Form AANZ', 'mẫu AANZ'],
    van_ban_mac_dinh: ['31/2015/TT-BCT', '33/2023/TT-BTC'],
    regex: /(?:C\/O|Giấy\s+chứng\s+nhận\s+xuất\s+xứ(?:\s+hàng\s+hóa)?)\s+(?:mẫu|Form)\s+AANZ(?![\p{L}\p{N}])/giu,
  },
  {
    id: 'ct:co-form-vk-kv',
    ma: 'C/O Form VK/KV',
    ten: 'Giấy chứng nhận xuất xứ hàng hóa C/O mẫu VK / KV (VKFTA)',
    loai_chung_tu: 'CHUNG_NHAN_XUAT_XU',
    ma_fta: 'VKFTA',
    tu_khoa: ['C/O Form VK', 'C/O Form KV', 'C/O Form VK/KV', 'C/O mẫu VK', 'C/O mẫu KV', 'Form VK', 'Form KV', 'mẫu VK', 'mẫu KV'],
    van_ban_mac_dinh: ['40/2015/TT-BCT', '33/2023/TT-BTC'],
    regex: /(?:C\/O|Giấy\s+chứng\s+nhận\s+xuất\s+xứ(?:\s+hàng\s+hóa)?)\s+(?:mẫu|Form)\s+(?:VK|KV)(?![\p{L}\p{N}])/giu,
  },
  {
    id: 'ct:co-form-cptpp',
    ma: 'C/O Form CPTPP',
    ten: 'Giấy chứng nhận xuất xứ hàng hóa C/O mẫu CPTPP',
    loai_chung_tu: 'CHUNG_NHAN_XUAT_XU',
    ma_fta: 'CPTPP',
    tu_khoa: ['C/O Form CPTPP', 'C/O mẫu CPTPP', 'Form CPTPP', 'mẫu CPTPP'],
    van_ban_mac_dinh: ['03/2019/TT-BCT', '33/2023/TT-BTC'],
    regex: /(?:C\/O|Giấy\s+chứng\s+nhận\s+xuất\s+xứ(?:\s+hàng\s+hóa)?)\s+(?:mẫu|Form)\s+CPTPP(?![\p{L}\p{N}])/giu,
  },
  {
    id: 'ct:co-form-rcep',
    ma: 'C/O Form RCEP',
    ten: 'Giấy chứng nhận xuất xứ hàng hóa C/O mẫu RCEP',
    loai_chung_tu: 'CHUNG_NHAN_XUAT_XU',
    ma_fta: 'RCEP',
    tu_khoa: ['C/O Form RCEP', 'C/O mẫu RCEP', 'Form RCEP', 'mẫu RCEP'],
    van_ban_mac_dinh: ['05/2022/TT-BCT', '33/2023/TT-BTC'],
    regex: /(?:C\/O|Giấy\s+chứng\s+nhận\s+xuất\s+xứ(?:\s+hàng\s+hóa)?)\s+(?:mẫu|Form)\s+RCEP(?![\p{L}\p{N}])/giu,
  },
  {
    id: 'ct:eur-1',
    ma: 'EUR.1',
    ten: 'Giấy chứng nhận xuất xứ hàng hóa C/O mẫu EUR.1 (EVFTA / UKVFTA)',
    loai_chung_tu: 'CHUNG_NHAN_XUAT_XU',
    ma_fta: 'EVFTA',
    tu_khoa: ['EUR.1', 'C/O EUR.1', 'C/O mẫu EUR.1', 'Form EUR.1', 'Form EUR.1 UK'],
    van_ban_mac_dinh: ['11/2020/TT-BCT', '02/2021/TT-BCT', '33/2023/TT-BTC'],
    regex: /(?<![\p{L}\p{N}])EUR\.1(?:\s+UK)?(?![\p{L}\p{N}])/gu,
  },
  {
    id: 'ct:rex',
    ma: 'REX',
    ten: 'Chứng từ tự chứng nhận xuất xứ theo hệ thống REX (Registered Exporter)',
    loai_chung_tu: 'TU_CHUNG_NHAN_XUAT_XU',
    ma_fta: 'EVFTA',
    tu_khoa: ['REX', 'mã số REX', 'hệ thống REX', 'Registered Exporter', 'tự chứng nhận xuất xứ REX'],
    van_ban_mac_dinh: ['11/2020/TT-BCT', '33/2023/TT-BTC'],
    regex: /(?<![\p{L}\p{N}])REX(?![\p{L}\p{N}])/gu,
  },
  {
    id: 'ct:co-cap-sau',
    ma: 'ISSUED RETROACTIVELY',
    ten: 'Giấy chứng nhận xuất xứ hàng hóa cấp sau (C/O cấp sau)',
    loai_chung_tu: 'CHUNG_NHAN_XUAT_XU',
    tu_khoa: ['C/O cấp sau', 'cấp sau', 'Giấy chứng nhận xuất xứ hàng hóa cấp sau', 'ISSUED RETROACTIVELY', 'ISSUED RETROSPECTIVELY'],
    van_ban_mac_dinh: ['31/2018/NĐ-CP', '12/2019/TT-BCT', '33/2023/TT-BTC'],
    regex: /(?:C\/O|Giấy\s+chứng\s+nhận\s+xuất\s+xứ(?:\s+hàng\s+hóa)?)\s+(?:mẫu\s+[A-Z0-9-]+\s+)?(?:được\s+(?:phép\s+)?)?cấp\s+sau|ISSUED\s+RETRO(?:ACTIVELY|SPECTIVELY)/giu,
  },
  {
    id: 'ct:kiem-dich-thuc-vat',
    ma: 'PHYTOSANITARY',
    ten: 'Giấy chứng nhận kiểm dịch thực vật (Phytosanitary Certificate)',
    loai_chung_tu: 'CHUNG_NHAN_KIEM_DICH',
    tu_khoa: ['Giấy chứng nhận kiểm dịch thực vật', 'Phytosanitary', 'Phytosanitary Certificate', 'kiểm dịch thực vật', 'kiểm dịch'],
    van_ban_mac_dinh: ['33/2014/TT-BNNPTNT', '38/2015/TT-BTC'],
    regex: /Giấy\s+chứng\s+nhận\s+kiểm\s+dịch\s+thực\s+vật|Phytosanitary(?:\s+Certificate)?/giu,
  },
  {
    id: 'ct:kiem-dich-dong-vat',
    ma: 'VET_CERT',
    ten: 'Giấy chứng nhận kiểm dịch động vật, sản phẩm động vật',
    loai_chung_tu: 'CHUNG_NHAN_KIEM_DICH',
    tu_khoa: ['Giấy chứng nhận kiểm dịch động vật', 'kiểm dịch động vật', 'kiểm dịch sản phẩm động vật', 'kiểm dịch'],
    van_ban_mac_dinh: ['25/2016/TT-BNNPTNT', '01/2026/TT-BNNMT'],
    regex: /Giấy\s+chứng\s+nhận\s+kiểm\s+dịch\s+động\s+vật/giu,
  },
  {
    id: 'ct:health-certificate',
    ma: 'HC',
    ten: 'Giấy chứng nhận y tế (Health Certificate)',
    loai_chung_tu: 'CHUNG_NHAN_ATTP_Y_TE',
    tu_khoa: ['Health Certificate', 'Giấy chứng nhận y tế', 'chứng nhận y tế đối với thực phẩm'],
    van_ban_mac_dinh: ['15/2018/NĐ-CP', '46/2026/NĐ-CP'],
    regex: /[Gg]iấy\s+chứng\s+nhận\s+y\s+tế|Health\s+Certificate/gu,
  },
  {
    id: 'ct:giay-phep-nk-tu-dong',
    ma: 'GPNK_TU_DONG',
    ten: 'Giấy phép nhập khẩu tự động',
    loai_chung_tu: 'GIAY_PHEP_XNK',
    tu_khoa: ['Giấy phép nhập khẩu tự động', 'cấp phép nhập khẩu tự động'],
    van_ban_mac_dinh: ['69/2018/NĐ-CP', '292/2026/NĐ-CP'],
    regex: /[Gg]iấy\s+phép\s+nhập\s+khẩu\s+tự\s+động/gu,
  },
];

// Biểu thức chính quy cho QCVN & TCVN (nhóm 2: QUY_CHUAN_TIEU_CHUAN).
const RE_QCVN = /(?<![\p{L}\p{N}])QCVN\s*:?\s*\d+(?:[-.]\d+)*[\s_]*(?::\s*\d{4}(?:\s*\/\s*(?:BKHCN|BYT|BCT|BXD|BNNPTNT|BNNMT|BTNMT|BGTVT|BTTTT|BLĐTBXH|BLDTBXH|BCA|BQP|BVHTTDL|NHNN))?|\s*\/\s*\d{4}\s*\/\s*(?:BKHCN|BYT|BCT|BXD|BNNPTNT|BNNMT|BTNMT|BGTVT|BTTTT|BLĐTBXH|BLDTBXH|BCA|BQP|BVHTTDL|NHNN))(?![\p{L}])/giu;
const RE_TCVN = /(?<![\p{L}\p{N}])TCVN\s+(?:ISO(?:\/IEC)?\s+\d{3,6}(?:[-.]\d+)*(?:\s*:\s*\d{4})?|\d{3,6}(?:[-.]\d+)+|\d{3,6}\s*:\s*\d{4})(?![\p{L}\p{N}])/giu;

// Biểu thức chính quy cho Mẫu số XX (nhóm 3: CHUNG_TU_BIEU_MAU).
const RE_MAU_SO = /(?<![\p{L}\p{N}])(?:Mẫu|mẫu)\s+số\s+([0-9]{1,3}[a-zA-ZđĐ]?(?:[-/.][0-9A-ZĐ]{1,15})*)(?![\p{L}\p{N}])/gu;

// Biểu thức chính quy cho Thời hạn luật định hành chính (nhóm 5: THOI_HAN_LUAT_DINH):
// Chặn bắt nhầm "ngày tuổi", "ngày sử dụng", "ngày dùng", "ngày sinh", "giờ/ngày", "lần/tuần"...
// Mở rộng đuôi "kể từ ngày ..." tới 220 ký tự và gọt đúng ranh giới từ để không bao giờ cắt ngang âm tiết.
const RE_THOI_HAN = /(?<![\p{L}\p{N}])(?:[Tt]rong\s+thời\s+hạn|[Tt]rong\s+vòng|[Cc]hậm\s+nhất(?:\s+là)?|[Kk]hông\s+quá)\s+(\d{1,3})\s+(ngày\s+làm\s+việc|ngày(?!\s+làm\s+việc(?![\p{L}\p{N}]))|giờ\s+làm\s+việc|giờ(?!\s+làm\s+việc(?![\p{L}\p{N}])))(?![\p{L}\p{N}])(?!\s+(?:tuổi|sử\s+dụng|dùng|sinh)(?![\p{L}\p{N}])|\s*\/\s*(?:ngày|tuần|tháng|năm|lần)(?![\p{L}\p{N}]))(?:\s+kể\s+từ\s+ngày\s+[^\n,.;:()]{4,220})?/gu;

// Tên nguyên tố / hóa chất đơn âm hoặc trùng từ thông dụng tiếng Việt — chỉ nạp khóa có tiền tố ngữ cảnh vào Tầng 1/2.
const TEN_HOA_CHAT_CAN_TIEN_TO = new Set([
  'clo', 'flo', 'đồng', 'chì', 'sắt', 'bạc', 'vàng', 'kẽm', 'niken', 'thiếc', 'nhôm',
  'lưu huỳnh', 'thủy ngân', 'bột nhôm', 'tro kẽm', 'iot', 'iốt', 'brom', 'bo',
  'bari', 'canxi', 'kali', 'natri', 'magie', 'silic', 'titan', 'gali', 'heli',
  'liti', 'neon', 'tali', 'xeri', 'oxy', 'nitơ', 'hydro', 'argon', 'krypton',
  'cadimi', 'coban', 'crom', 'mangan', 'asen', 'photpho', 'selen', 'beryli', 'zirconi',
]);

function chuanSoChiSoHoaHoc(s) {
  return String(s || '').replace(/[₀-₉]/g, (ch) => String(ch.charCodeAt(0) - 0x2080));
}

function laTenHoaChatCanTienTo(rawTen) {
  const clean = chuanKhoaNfc(String(rawTen || '').replace(/\s*\([^)]*\)/g, ''));
  if (!clean) return true;
  if (TEN_HOA_CHAT_CAN_TIEN_TO.has(clean)) return true;
  const words = clean.split(/\s+/u);
  if (words.length === 1 && !/[\d-]/.test(clean) && clean.length <= 5) return true;
  return false;
}

// Biểu thức chính quy cho mã CAS trong điều khoản (nhóm 8: HOA_CHAT_CAS).
const RE_CAS_CLAUSE = /(?<![\p{L}\p{N}-])(\d{2,7}-\d{2}-\d)(?![\p{L}\p{N}-])/gu;

// Biểu thức chính quy cho mã loại hình hải quan khi có nhãn rõ trong điều khoản (nhóm 1: LOAI_HINH_HAI_QUAN).
const RE_LOAI_HINH_CLAUSE = /(?<![\p{L}\p{N}])(?:mã\s+loại\s+hình|loại\s+hình(?:\s+xuất\s+khẩu|\s+nhập\s+khẩu|\s+kinh\s+doanh|\s+tương\s+ứng)?|theo\s+mã)\s+([ABCEGH]\d{2})(?![\p{L}\p{N}])/giu;

function chuanMaQuyChuanTieuChuan(rawMatch) {
  let s = String(rawMatch || '')
    .normalize('NFC')
    .replace(/_/g, ' ')
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim();
  // Chuẩn hóa khoảng trắng sau QCVN/TCVN và quanh dấu ':' / '/'
  s = s.replace(/^(QCVN|TCVN)\s*:?\s*/, '$1 ');
  s = s.replace(/\s*:\s*/g, ':').replace(/\s*\/\s*/g, '/');
  return s;
}

function maDonViThoiHan(rawDonVi) {
  const s = chuanKhoaKhongDau(rawDonVi);
  if (s === 'ngay lam viec') return 'NGAY_LAM_VIEC';
  if (s.startsWith('gio')) return 'GIO';
  return 'NGAY';
}

function nhanDieuKhoanNgan(c) {
  return `Điều ${c.dieu}${c.khoan != null ? ` khoản ${c.khoan}` : ''}${c.diem != null ? ` điểm ${c.diem}` : ''}`;
}

/**
 * Dựng toàn bộ gói Thực thể Pháp lý & Tuân thủ XNK (`chuan_thuc_the: 'thuc-the-plhq@1'`).
 */
export function dungThucThePlhq(so, root = ROOT, today = homNay(), opts = {}) {
  const lhDoc = opts.loaiHinhDoc || docLoaiHinhHaiQuan(root) || { loai_hinh: [] };
  const dieuKhoanDist = opts.dieuKhoanDist || dungDieuKhoan(so, root, today);
  const casDist = opts.casDist || dungCasIndex(so, root, today);
  const thuTucDist = opts.thuTucDist || dungThuTucChuyenNganh(so, root, today);
  const pvtmDist = opts.pvtmDist || dungPhongVeThuongMai(so, root, today);
  const ftaDoc = opts.ftaDoc || docXuatXuFta(root);

  const { clauses, clauseById, tongDieuKhoanNguonA } = taoTapDieuKhoanNguonAKhongMoHo(so, root, dieuKhoanDist);

  // Bộ tích lũy điểm neo theo nhóm thực thể qua 1 lượt quét tất định trên các điều khoản nguồn A
  const lhAnchors = new Map();
  const qcMap = new Map();
  const certAnchors = new Map(DANH_MUC_CHUNG_TU_CHUAN.map((c) => [c.id, []]));
  const certVbSet = new Map(DANH_MUC_CHUNG_TU_CHUAN.map((c) => [c.id, new Set()]));
  const mauSoMap = new Map();
  const thoiHanList = [];
  const casAnchors = new Map();
  const knownCasSet = new Set(Object.keys(casDist.theo_cas || {}));

  // 1) Khởi tạo QCVN/TCVN từ sổ văn bản (registry/van-ban/*.yaml)
  const ensureQcEntry = (rawStr, soHieuVb = null, tenGoiY = null) => {
    const maChuan = chuanMaQuyChuanTieuChuan(rawStr);
    const laQcvn = maChuan.startsWith('QCVN');
    const prefix = laQcvn ? 'qc' : 'tc';
    const id = `${prefix}:${slugDonGian(maChuan)}`;
    let item = qcMap.get(id);
    if (!item) {
      item = {
        id,
        ma: maChuan,
        laQcvn,
        ten: tenGoiY || (laQcvn ? `Quy chuẩn kỹ thuật quốc gia ${maChuan}` : `Tiêu chuẩn quốc gia ${maChuan}`),
        rawVariants: new Set([rawStr.trim(), maChuan]),
        vbSet: new Set(),
        anchors: [],
      };
      qcMap.set(id, item);
    } else {
      item.rawVariants.add(rawStr.trim());
      if (tenGoiY && item.ten.startsWith('Quy chuẩn kỹ thuật quốc gia QCVN') && tenGoiY.length > item.ten.length) {
        item.ten = tenGoiY;
      }
    }
    if (soHieuVb) {
      const shChuan = chuanSoHieuSo(soHieuVb, so);
      if (shChuan) item.vbSet.add(shChuan);
    }
    return item;
  };

  for (const vb of so?.vanBan || []) {
    const textVb = `${vb.so_hieu || ''} — ${vb.ten || ''}`;
    for (const re of [RE_QCVN, RE_TCVN]) {
      re.lastIndex = 0;
      for (const m of textVb.matchAll(re)) {
        const tenVb = vb.loai === 'TIEU_CHUAN' || /quy chuẩn|tiêu chuẩn/iu.test(vb.ten || '')
          ? `${chuanMaQuyChuanTieuChuan(m[0])} — ${vb.ten}`
          : null;
        ensureQcEntry(m[0], vb.so_hieu, tenVb);
      }
    }
  }

  // Bổ sung liên kết văn bản FTA từ xuat-xu-fta.yaml cho các mẫu C/O
  const ftaByCode = new Map(
    (Array.isArray(ftaDoc?.hiep_dinh) ? ftaDoc.hiep_dinh : []).map((h) => [h.ma_fta, h]),
  );
  for (const ct of DANH_MUC_CHUNG_TU_CHUAN) {
    const vbBucket = certVbSet.get(ct.id);
    for (const sh of ct.van_ban_mac_dinh || []) {
      const resolved = chuanSoHieuSo(sh, so);
      if (resolved) vbBucket.add(resolved);
    }
    if (ct.ma_fta && ftaByCode.has(ct.ma_fta)) {
      const hd = ftaByCode.get(ct.ma_fta);
      for (const v of hd.van_ban_xuat_xu || []) {
        const resolved = chuanSoHieuSo(v?.so_hieu, so);
        if (resolved) vbBucket.add(resolved);
      }
    }
  }

  // 2) Quét tất định trên tập điều khoản nguồn A để ghim tọa độ ký tự [start, end]
  for (const cl of clauses) {
    const text = cl.noi_dung;
    const shChuan = chuanSoHieuSo(cl.so_hieu, so) || cl.so_hieu;

    // 2a. Loại hình hải quan (khi có cụm "mã loại hình / loại hình <mã>")
    RE_LOAI_HINH_CLAUSE.lastIndex = 0;
    for (const m of text.matchAll(RE_LOAI_HINH_CLAUSE)) {
      const code = m[1].toUpperCase();
      if (!MA_XK_SET.has(code) && !MA_NK_SET.has(code)) continue;
      const start = m.index;
      const end = start + m[0].length;
      let list = lhAnchors.get(code);
      if (!list) {
        list = [];
        lhAnchors.set(code, list);
      }
      list.push(taoDiemNeo(cl.id, shChuan, text, start, end));
    }

    // 2b. Quy chuẩn QCVN & Tiêu chuẩn TCVN
    for (const re of [RE_QCVN, RE_TCVN]) {
      re.lastIndex = 0;
      for (const m of text.matchAll(re)) {
        const start = m.index;
        const end = start + m[0].length;
        const qcItem = ensureQcEntry(m[0], shChuan, null);
        qcItem.anchors.push(taoDiemNeo(cl.id, shChuan, text, start, end));
      }
    }

    // 2c. Chứng từ pháp lý chuẩn
    for (const ct of DANH_MUC_CHUNG_TU_CHUAN) {
      ct.regex.lastIndex = 0;
      for (const m of text.matchAll(ct.regex)) {
        const start = m.index;
        const end = start + m[0].length;
        certAnchors.get(ct.id).push(taoDiemNeo(cl.id, shChuan, text, start, end));
        if (shChuan && so?.theoKhoa?.get(khoa(shChuan))?.length) {
          certVbSet.get(ct.id).add(shChuan);
        }
      }
    }

    // 2d. Biểu mẫu hành chính "Mẫu số XX" gắn kèm số hiệu văn bản
    RE_MAU_SO.lastIndex = 0;
    for (const m of text.matchAll(RE_MAU_SO)) {
      const start = m.index;
      const end = start + m[0].length;
      const formCode = m[1];
      const formSlug = slugDonGian(formCode);
      if (!formSlug) continue;
      const id = `ct:mau-so:${cl.slug}:${formSlug}`;
      let ms = mauSoMap.get(id);
      if (!ms) {
        ms = {
          id,
          ma: `Mẫu số ${formCode}`,
          formCode,
          so_hieu: shChuan,
          slug: cl.slug,
          anchors: [],
        };
        mauSoMap.set(id, ms);
      }
      ms.anchors.push(taoDiemNeo(cl.id, shChuan, text, start, end));
    }

    // 2e. Thời hạn luật định hành chính (cắt tỉa tại ranh giới từ để không bao giờ cắt đôi âm tiết)
    RE_THOI_HAN.lastIndex = 0;
    for (const m of text.matchAll(RE_THOI_HAN)) {
      let rawMatched = m[0];
      const start = m.index;
      let end = start + rawMatched.length;
      if (end < text.length && /[\p{L}\p{N}]/u.test(text[end])) {
        const lastSpace = rawMatched.search(/\s+\S*$/u);
        if (lastSpace > 0) {
          rawMatched = rawMatched.slice(0, lastSpace);
        }
      }
      rawMatched = rawMatched.replace(/[\s,.;:()/-]+$/u, '');
      end = start + rawMatched.length;
      if (end <= start) continue;
      if (end < text.length && /[\p{L}\p{N}]/u.test(text[end])) continue;

      const giaTri = Number(m[1]);
      if (!Number.isFinite(giaTri) || giaTri <= 0) continue;
      const donVi = maDonViThoiHan(m[2]);
      const neo = taoDiemNeo(cl.id, shChuan, text, start, end);
      thoiHanList.push(dongGoiThucThe({
        id: `th:${cl.id}:${start}`,
        nhom: 'THOI_HAN_LUAT_DINH',
        lop_du_lieu: LOP_DU_LIEU.RUT_TU_LUAT,
        ma: `${String(giaTri).padStart(2, '0')}_${donVi}`,
        ten: `${neo.khop_nguyen_van} (${shChuan}, ${nhanDieuKhoanNgan(cl)})`,
        tu_khoa_dong_nghia: [
          neo.khop_nguyen_van,
          `${giaTri} ${m[2].toLowerCase()}`,
        ],
        van_ban_can_cu: so?.theoKhoa?.get(khoa(shChuan))?.length ? [shChuan] : [],
        diem_neo_dieu_khoan: [neo],
        thuoc_tinh: {
          so_luong: giaTri,
          don_vi: donVi,
          id_dieu: cl.id,
          dieu: String(cl.dieu),
        },
      }));
    }

    // 2f. Mã hóa chất CAS xuất hiện trực tiếp trong điều khoản nguồn A
    if (knownCasSet.size > 0 && text.includes('-')) {
      RE_CAS_CLAUSE.lastIndex = 0;
      for (const m of text.matchAll(RE_CAS_CLAUSE)) {
        const casCode = m[1];
        if (!knownCasSet.has(casCode)) continue;
        const start = m.index;
        const end = start + m[0].length;
        let list = casAnchors.get(casCode);
        if (!list) {
          list = [];
          casAnchors.set(casCode, list);
        }
        list.push(taoDiemNeo(cl.id, shChuan, text, start, end));
      }
    }
  }

  // ========================================================================
  // Dựng 8 nhóm thực thể chuẩn `thuc-the-plhq@1`
  // ========================================================================

  // Nhóm 1: LOAI_HINH_HAI_QUAN (id: "lh:<ma_lower>", lop_du_lieu: "LUAT")
  const nhomLoaiHinh = (Array.isArray(lhDoc.loai_hinh) ? lhDoc.loai_hinh : []).map((lh) => {
    const ma = String(lh.ma || '').trim().toUpperCase();
    const vbCanCu = (lh.van_ban_can_cu || [])
      .map((sh) => chuanSoHieuSo(sh, so))
      .filter(Boolean);
    return dongGoiThucThe({
      id: `lh:${ma.toLowerCase()}`,
      nhom: 'LOAI_HINH_HAI_QUAN',
      lop_du_lieu: LOP_DU_LIEU.LUAT,
      ma,
      ten: `${ma} — ${lh.ten}`,
      tu_khoa_dong_nghia: [
        lh.ten,
        ...(lh.tu_khoa_dong_nghia || []),
      ],
      van_ban_can_cu: vbCanCu,
      diem_neo_dieu_khoan: lhAnchors.get(ma) || [],
      thuoc_tinh: {
        chieu: lh.chieu,
        khai_ket_hop: Boolean(lh.khai_ket_hop),
        nhom_nghiep_vu: lh.nhom_nghiep_vu,
        ghi_chu_chinh_sach: lh.ghi_chu_chinh_sach,
      },
    });
  }).sort((a, b) => a.id.localeCompare(b.id));

  // Nhóm 2: QUY_CHUAN_TIEU_CHUAN (id: "qc:qcvn-..." / "tc:tcvn-...")
  const nhomQuyChuan = [...qcMap.values()].map((qc) => dongGoiThucThe({
    id: qc.id,
    nhom: 'QUY_CHUAN_TIEU_CHUAN',
    lop_du_lieu: LOP_DU_LIEU.RUT_TU_LUAT,
    ma: qc.ma,
    ten: qc.ten,
    tu_khoa_dong_nghia: [...qc.rawVariants],
    van_ban_can_cu: [...qc.vbSet].sort(),
    diem_neo_dieu_khoan: qc.anchors,
    thuoc_tinh: {
      phan_loai: qc.laQcvn ? 'QCVN' : 'TCVN',
      so_lan_xuat_hien_dieu_khoan: qc.anchors.length,
    },
  })).sort((a, b) => a.id.localeCompare(b.id));

  // Nhóm 3: CHUNG_TU_BIEU_MAU (id: "ct:...")
  const nhomChungTuChuan = DANH_MUC_CHUNG_TU_CHUAN.map((ct) => dongGoiThucThe({
    id: ct.id,
    nhom: 'CHUNG_TU_BIEU_MAU',
    lop_du_lieu: LOP_DU_LIEU.RUT_TU_LUAT,
    ma: ct.ma,
    ten: ct.ten,
    tu_khoa_dong_nghia: ct.tu_khoa,
    van_ban_can_cu: [...certVbSet.get(ct.id)].sort(),
    diem_neo_dieu_khoan: certAnchors.get(ct.id) || [],
    thuoc_tinh: {
      loai_chung_tu: ct.loai_chung_tu,
      ...(ct.ma_fta ? { ma_fta: ct.ma_fta } : {}),
    },
  }));

  const nhomMauSo = [...mauSoMap.values()].map((ms) => dongGoiThucThe({
    id: ms.id,
    nhom: 'CHUNG_TU_BIEU_MAU',
    lop_du_lieu: LOP_DU_LIEU.RUT_TU_LUAT,
    ma: ms.ma,
    ten: `${ms.ma} (${ms.so_hieu})`,
    tu_khoa_dong_nghia: [
      ms.ma,
      `${ms.ma} ${ms.so_hieu}`,
    ],
    van_ban_can_cu: so?.theoKhoa?.get(khoa(ms.so_hieu))?.length ? [ms.so_hieu] : [],
    diem_neo_dieu_khoan: ms.anchors,
    thuoc_tinh: {
      loai_chung_tu: 'BIEU_MAU_HANH_CHINH',
      ky_hieu_mau: ms.formCode,
      so_hieu_van_ban: ms.so_hieu,
    },
  }));

  const nhomChungTu = [...nhomChungTuChuan, ...nhomMauSo].sort((a, b) => a.id.localeCompare(b.id));

  // Nhóm 4: THU_TUC_CHUYEN_NGANH (id: "tt:<ma>")
  const nhomThuTuc = (thuTucDist.thu_tuc || []).map((tt) => {
    const vbCanCu = [
      ...(tt.van_ban_chu_dao || []).map((v) => chuanSoHieuSo(v?.so_hieu, so)),
      ...(tt.so_hieu_danh_muc || []).map((sh) => chuanSoHieuSo(sh, so)),
    ].filter(Boolean);

    // Ghim điểm neo điều khoản đầu dòng cho các id_dieu trong ho_so_bat_buoc có trong tập không mơ hồ
    const ttAnchors = [];
    const seenAnchorKey = new Set();
    const refIds = [
      ...(tt.ho_so_bat_buoc || []).map((h) => h?.id_dieu),
      tt.thoi_han_giai_quyet?.id_dieu,
    ].filter(Boolean);
    for (const refId of refIds) {
      const cl = clauseById.get(refId);
      if (!cl || seenAnchorKey.has(refId)) continue;
      seenAnchorKey.add(refId);
      const mHead = cl.noi_dung.match(/^[^\n.;:]{1,120}/u);
      if (mHead && mHead[0].length > 0) {
        ttAnchors.push(taoDiemNeo(cl.id, chuanSoHieuSo(cl.so_hieu, so) || cl.so_hieu, cl.noi_dung, 0, mHead[0].length));
      }
    }

    return dongGoiThucThe({
      id: tt.id || `tt:${String(tt.ma_thu_tuc || '').toLowerCase()}`,
      nhom: 'THU_TUC_CHUYEN_NGANH',
      lop_du_lieu: LOP_DU_LIEU.LUAT,
      ma: tt.ma_thu_tuc,
      ten: tt.ten_thu_tuc,
      tu_khoa_dong_nghia: [
        tt.ma_thu_tuc,
        tt.co_quan_thuc_hien,
        `${tt.bo_quan_ly} ${tt.ten_thu_tuc}`,
      ],
      van_ban_can_cu: vbCanCu,
      diem_neo_dieu_khoan: ttAnchors,
      thuoc_tinh: {
        bo_quan_ly: tt.bo_quan_ly,
        co_quan_thuc_hien: tt.co_quan_thuc_hien,
        loai_nghia_vu: tt.loai_nghia_vu,
        thoi_diem_kiem_tra: tt.thoi_diem_kiem_tra,
        co_tren_nsw: Boolean(tt.cong_nsw?.co_tren_nsw),
        hieu_luc_tu: tt.hieu_luc_tu,
        het_hieu_luc_tu: tt.het_hieu_luc_tu,
      },
    });
  }).sort((a, b) => a.id.localeCompare(b.id));

  // Nhóm 5: THOI_HAN_LUAT_DINH (id: "th:<id_dieu>:<start>")
  const nhomThoiHan = thoiHanList.sort((a, b) => a.id.localeCompare(b.id));

  // Nhóm 6: CO_QUAN_THAM_QUYEN (id: "cq:<ky_hieu_lower>")
  const nhomCoQuan = (so?.coQuan || []).map((cq) => {
    const kyHieu = String(cq.ky_hieu || '').trim();
    const tenSach = String(cq.ten || '').replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
    return dongGoiThucThe({
      id: `cq:${kyHieu.toLowerCase()}`,
      nhom: 'CO_QUAN_THAM_QUYEN',
      lop_du_lieu: LOP_DU_LIEU.LUAT,
      ma: kyHieu,
      ten: cq.ten,
      tu_khoa_dong_nghia: [
        kyHieu,
        cq.ten,
        ...(tenSach && tenSach !== cq.ten ? [tenSach] : []),
      ],
      van_ban_can_cu: [],
      diem_neo_dieu_khoan: [],
      thuoc_tinh: {
        tinh_trang: cq.tinh_trang || null,
        sap_nhap_vao: cq.sap_nhap_vao || null,
        website: cq.website || null,
      },
    });
  }).sort((a, b) => a.id.localeCompare(b.id));

  // Nhóm 7: BIEN_PHAP_PVTM (id: "pvtm:<ma>")
  const TEN_BIEN_PHAP_PVTM = {
    CHONG_BAN_PHA_GIA: 'biện pháp chống bán phá giá',
    CHONG_TRO_CAP: 'biện pháp chống trợ cấp',
    TU_VE: 'biện pháp tự vệ thương mại',
    CHONG_LAN_TRANH: 'biện pháp chống lẩn tránh phòng vệ thương mại',
  };
  const nhomPvtm = (pvtmDist.vu_viec || []).map((vv) => {
    const vbCanCu = (vv.chuoi_quyet_dinh || [])
      .map((q) => chuanSoHieuSo(q?.so_hieu, so))
      .filter(Boolean);
    const maNgan = String(vv.ma_vu_viec || '').includes('.')
      ? String(vv.ma_vu_viec).split('.').pop()
      : null;
    const nhanBp = TEN_BIEN_PHAP_PVTM[vv.loai_bien_phap] || '';
    return dongGoiThucThe({
      id: vv.id || `pvtm:${String(vv.ma_vu_viec || '').toLowerCase()}`,
      nhom: 'BIEN_PHAP_PVTM',
      lop_du_lieu: LOP_DU_LIEU.LUAT,
      ma: vv.ma_vu_viec,
      ten: `${vv.ma_vu_viec} — ${vv.ten_mat_hang}`,
      tu_khoa_dong_nghia: [
        vv.ma_vu_viec,
        vv.ten_mat_hang,
        ...(maNgan ? [maNgan] : []),
        ...(nhanBp ? [`${nhanBp} ${vv.ten_mat_hang}`] : []),
      ],
      van_ban_can_cu: vbCanCu,
      diem_neo_dieu_khoan: [],
      thuoc_tinh: {
        loai_bien_phap: vv.loai_bien_phap,
        trang_thai: vv.trang_thai,
        xuat_xu_bi_ap: vv.xuat_xu_bi_ap || [],
        nut_bieu: vv.nut_bieu || [],
        hieu_luc_tu: vv.hieu_luc_tu || null,
        het_hieu_luc_tu: vv.het_hieu_luc_tu || null,
        mien_tru_co_ban: Boolean(vv.mien_tru_co_ban),
        ghi_chu_phap_ly: vv.ghi_chu_phap_ly || '',
      },
    });
  }).sort((a, b) => a.id.localeCompare(b.id));

  // Nhóm 8: HOA_CHAT_CAS (id: "cas:<ma_cas>")
  // Chặn nhiễm công thức thuần chữ (BaO -> "bao", CO -> "co", Ba -> "ba", Na -> "na"...)
  // và tên nguyên tố đơn âm tiết dễ trùng từ thường (Clo, Flo, Đồng, Sắt...) vào khóa trần Tầng 1/2.
  const nhomCas = Object.entries(casDist.theo_cas || {}).map(([maCas, rows]) => {
    const tenChinh = rows.find((r) => r.ten_chat)?.ten_chat || maCas;
    const tenKhac = [...new Set(rows.map((r) => r.ten_chat).filter(Boolean))];
    const congThucList = [...new Set(rows.map((r) => r.cong_thuc).filter(Boolean))];
    const phanLoaiList = [...new Set(rows.map((r) => r.phan_loai).filter(Boolean))];
    const phuLucList = [...new Set(rows.map((r) => r.phu_luc).filter(Boolean))];
    const nutBieuList = [...new Set(rows.map((r) => r.nut_bieu).filter(Boolean))];
    const vbCanCu = [...new Set(rows.map((r) => chuanSoHieuSo(r.so_hieu, so)).filter(Boolean))];

    const tuKhoaCasAnToan = [maCas, `CAS ${maCas}`];
    for (const tc of tenKhac) {
      if (laTenHoaChatCanTienTo(tc)) {
        tuKhoaCasAnToan.push(`hóa chất ${tc}`);
      } else {
        tuKhoaCasAnToan.push(tc);
        tuKhoaCasAnToan.push(`hóa chất ${tc}`);
      }
    }
    for (const ct of congThucList) {
      const ctAsciiNum = chuanSoChiSoHoaHoc(ct);
      if (/\d/.test(ctAsciiNum)) {
        tuKhoaCasAnToan.push(ct);
        if (ctAsciiNum !== ct) tuKhoaCasAnToan.push(ctAsciiNum);
        tuKhoaCasAnToan.push(`công thức ${ct}`);
      } else {
        // Công thức thuần chữ (CO, BaO, Ba, Ca, Na, K, P, S, Al, Ar, HF...) chỉ nạp kèm tiền tố ngữ cảnh
        tuKhoaCasAnToan.push(`công thức ${ct}`);
      }
    }

    return dongGoiThucThe({
      id: `cas:${maCas.toLowerCase()}`,
      nhom: 'HOA_CHAT_CAS',
      lop_du_lieu: LOP_DU_LIEU.LUAT,
      ma: maCas,
      ten: `${maCas} — ${tenChinh}`,
      tu_khoa_dong_nghia: tuKhoaCasAnToan,
      van_ban_can_cu: vbCanCu,
      diem_neo_dieu_khoan: casAnchors.get(maCas) || [],
      thuoc_tinh: {
        cas: maCas,
        ten_chat: tenChinh,
        cong_thuc: congThucList[0] || null,
        phan_loai: phanLoaiList,
        phu_luc: phuLucList,
        nut_bieu: nutBieuList,
        so_dong_danh_muc: rows.length,
      },
    });
  }).sort((a, b) => a.id.localeCompare(b.id));

  const thucThe = [
    ...nhomLoaiHinh,
    ...nhomQuyChuan,
    ...nhomChungTu,
    ...nhomThuTuc,
    ...nhomThoiHan,
    ...nhomCoQuan,
    ...nhomPvtm,
    ...nhomCas,
  ];

  const theoNhom = {
    LOAI_HINH_HAI_QUAN: nhomLoaiHinh.length,
    QUY_CHUAN_TIEU_CHUAN: nhomQuyChuan.length,
    CHUNG_TU_BIEU_MAU: nhomChungTu.length,
    THU_TUC_CHUYEN_NGANH: nhomThuTuc.length,
    THOI_HAN_LUAT_DINH: nhomThoiHan.length,
    CO_QUAN_THAM_QUYEN: nhomCoQuan.length,
    BIEN_PHAP_PVTM: nhomPvtm.length,
    HOA_CHAT_CAS: nhomCas.length,
  };

  const tongDiemNeo = thucThe.reduce((sum, e) => sum + (e.diem_neo_dieu_khoan?.length || 0), 0);

  // 8 chủ thể tuân thủ (DOANH_NGHIEP + HO_KINH_DOANH + CA_NHAN + PHAP_NHAN_THUONG_MAI_HS), neo luatdo 100% không làm thay đổi NHOM_THUC_THE_PLHQ (8 nhóm)
  const chuTheTuanThu = CHU_THE_TUAN_THU_PLHQ.map((actor) => {
    const anchors = [];
    const target = clauses.find(
      (c) => c.slug === actor.neo_mau.slug && c.noi_dung.includes(actor.neo_mau.phrase),
    );
    if (target) {
      const start = target.noi_dung.indexOf(actor.neo_mau.phrase);
      anchors.push(
        taoDiemNeo(
          target.id,
          chuanSoHieuSo(target.so_hieu, so) || target.so_hieu,
          target.noi_dung,
          start,
          start + actor.neo_mau.phrase.length,
        ),
      );
    }
    const vbCanCu = [...new Set(actor.van_ban_mac_dinh.map((sh) => chuanSoHieuSo(sh, so)).filter(Boolean))];
    return {
      id: actor.id,
      ma: actor.ma,
      nhom_chu_the: actor.nhom_chu_the,
      actor_bit: actor.bit,
      lop_du_lieu: LOP_DU_LIEU.LUAT,
      ten: actor.ten,
      van_ban_can_cu: vbCanCu,
      diem_neo_dieu_khoan: anchors,
    };
  });

  return {
    phien_ban: today,
    luoc_do_phien_ban: LUOC_DO_PHIEN_BAN,
    chuan_thuc_the: CHUAN_THUC_THE_PLHQ,
    lop_du_lieu: LOP_DU_LIEU.RUT_TU_LUAT,
    giay_phep: GIAY_PHEP,
    ghi_nguon_chuan: `Nguồn: oz-wiki-plhq — https://github.com/ozvietnam/oz-wiki-plhq (CC BY 4.0, bản ${today}).`,
    mien_tru: MIEN_TRU,
    thong_ke: {
      tong_thuc_the: thucThe.length,
      so_chu_the_tuan_thu: chuTheTuanThu.length,
      tong_diem_neo_dieu_khoan: tongDiemNeo,
      so_dieu_khoan_nguon_a_da_quet: tongDieuKhoanNguonA,
      theo_nhom: theoNhom,
    },
    thuc_the: thucThe,
    chu_the_tuan_thu: chuTheTuanThu,
  };
}

/**
 * Kiểm chứng toàn vẹn gói `thuc-the-plhq@1`, đặc biệt kiểm chứng 100% bất biến `luatdo`:
 * `noi_dung.slice(start, end) === khop_nguyen_van` và `van_tay === tinhVanTay(khop_nguyen_van)`
 * trên mọi điểm neo điều khoản. Lệch 1 ký tự là báo lỗi ngay.
 */
export function kiemTraThucThePlhq(so, root = ROOT, thucTheDist = null) {
  let actualRoot = root;
  let dist = thucTheDist;
  if (root && typeof root === 'object' && !Array.isArray(root) && root.chuan_thuc_the) {
    dist = root;
    actualRoot = ROOT;
  }
  if (!dist) {
    dist = dungThucThePlhq(so, actualRoot);
  }

  const loi = [];
  if (!dist || typeof dist !== 'object' || Array.isArray(dist)) {
    return ['gói thuc-the-plhq@1 phải là object hợp lệ'];
  }

  quetTruongCam(dist, 'thuc-the-plhq@1', loi);

  if (dist.chuan_thuc_the !== CHUAN_THUC_THE_PLHQ) {
    loi.push(`chuan_thuc_the phải là "${CHUAN_THUC_THE_PLHQ}" (nhận "${dist.chuan_thuc_the}")`);
  }
  if (dist.lop_du_lieu !== LOP_DU_LIEU.RUT_TU_LUAT) {
    loi.push(`lop_du_lieu gốc phải là "${LOP_DU_LIEU.RUT_TU_LUAT}" (nhận "${dist.lop_du_lieu}")`);
  }
  if (dist.luoc_do_phien_ban !== LUOC_DO_PHIEN_BAN) {
    loi.push(`luoc_do_phien_ban phải là "${LUOC_DO_PHIEN_BAN}" (nhận "${dist.luoc_do_phien_ban}")`);
  }
  if (!Array.isArray(dist.thuc_the) || dist.thuc_the.length === 0) {
    loi.push('thuc_the[] phải là mảng không rỗng');
    return loi;
  }

  // Kiểm tra sổ loại hình hải quan gốc
  for (const errLh of kiemTraLoaiHinhHaiQuan(so, actualRoot)) {
    loi.push(`loai-hinh-hai-quan.yaml: ${errLh}`);
  }

  const { allTextsById } = taoTapDieuKhoanNguonAKhongMoHo(so, actualRoot);
  const nhomSet = new Set(NHOM_THUC_THE_PLHQ);
  const demTheoNhom = Object.fromEntries(NHOM_THUC_THE_PLHQ.map((n) => [n, 0]));
  const seenId = new Set();

  const PREFIX_THEO_NHOM = {
    LOAI_HINH_HAI_QUAN: ['lh:'],
    QUY_CHUAN_TIEU_CHUAN: ['qc:qcvn-', 'tc:tcvn-'],
    CHUNG_TU_BIEU_MAU: ['ct:'],
    THU_TUC_CHUYEN_NGANH: ['tt:'],
    THOI_HAN_LUAT_DINH: ['th:'],
    CO_QUAN_THAM_QUYEN: ['cq:'],
    BIEN_PHAP_PVTM: ['pvtm:'],
    HOA_CHAT_CAS: ['cas:'],
  };

  dist.thuc_the.forEach((ent, idx) => {
    const at = ent?.id ? `thuc_the[${idx}] (${ent.id})` : `thuc_the[${idx}]`;
    if (!ent || typeof ent !== 'object' || Array.isArray(ent)) {
      loi.push(`${at} phải là object`);
      return;
    }
    if (typeof ent.id !== 'string' || !ent.id.trim()) {
      loi.push(`${at} thiếu id`);
    } else if (seenId.has(ent.id)) {
      loi.push(`${at} trùng id "${ent.id}"`);
    } else {
      seenId.add(ent.id);
    }

    if (!nhomSet.has(ent.nhom)) {
      loi.push(`${at} nhom "${ent.nhom}" không thuộc 8 nhóm chuẩn`);
    } else {
      demTheoNhom[ent.nhom] += 1;
      const prefixes = PREFIX_THEO_NHOM[ent.nhom] || [];
      if (ent.id && !prefixes.some((p) => ent.id.startsWith(p))) {
        loi.push(`${at} id "${ent.id}" không khớp tiền tố chuẩn (${prefixes.join(' | ')}) của nhóm ${ent.nhom}`);
      }
    }

    if (ent.nhom === 'LOAI_HINH_HAI_QUAN' && ent.lop_du_lieu !== LOP_DU_LIEU.LUAT) {
      loi.push(`${at} LOAI_HINH_HAI_QUAN bắt buộc có lop_du_lieu = "LUAT"`);
    }

    if (typeof ent.ten !== 'string' || !ent.ten.trim()) {
      loi.push(`${at} thiếu ten`);
    }

    for (const sh of ent.van_ban_can_cu || []) {
      if (!so?.theoKhoa?.get(khoa(sh))?.length) {
        loi.push(`${at} van_ban_can_cu "${sh}" không tồn tại trong so.theoKhoa`);
      }
    }

    if (!Array.isArray(ent.diem_neo_dieu_khoan)) {
      loi.push(`${at} diem_neo_dieu_khoan phải là mảng`);
      return;
    }

    ent.diem_neo_dieu_khoan.forEach((neo, j) => {
      const pNeo = `${at}.diem_neo_dieu_khoan[${j}]`;
      if (!neo || typeof neo !== 'object' || Array.isArray(neo)) {
        loi.push(`${pNeo} phải là object`);
        return;
      }
      if (typeof neo.id_dieu !== 'string' || !neo.id_dieu.trim()) {
        loi.push(`${pNeo} thiếu id_dieu`);
        return;
      }
      if (typeof neo.so_hieu !== 'string' || !neo.so_hieu.trim()) {
        loi.push(`${pNeo} thiếu so_hieu`);
      }
      if (
        !Array.isArray(neo.vi_tri)
        || neo.vi_tri.length !== 2
        || !Number.isInteger(neo.vi_tri[0])
        || !Number.isInteger(neo.vi_tri[1])
        || neo.vi_tri[0] < 0
        || neo.vi_tri[1] <= neo.vi_tri[0]
      ) {
        loi.push(`${pNeo} vi_tri phải là [start, end] số nguyên 0 <= start < end`);
        return;
      }
      if (typeof neo.khop_nguyen_van !== 'string' || neo.khop_nguyen_van.length === 0) {
        loi.push(`${pNeo} thiếu khop_nguyen_van`);
        return;
      }

      const [start, end] = neo.vi_tri;
      const candidateTexts = allTextsById.get(neo.id_dieu);
      if (!candidateTexts || candidateTexts.size === 0) {
        loi.push(`${pNeo} id_dieu "${neo.id_dieu}" không tồn tại trong điều khoản nguồn bậc A`);
        return;
      }

      for (const noiDung of candidateTexts) {
        if (end > noiDung.length) {
          loi.push(`${pNeo} vi_tri [${start}, ${end}] vượt quá độ dài điều khoản ${neo.id_dieu} (${noiDung.length})`);
          return;
        }
        const trichThucTe = noiDung.slice(start, end);
        if (trichThucTe !== neo.khop_nguyen_van) {
          loi.push(
            `${pNeo} vi phạm bất biến luatdo tại ${neo.id_dieu} [${start}, ${end}]: slice="${trichThucTe}" !== khop_nguyen_van="${neo.khop_nguyen_van}"`,
          );
          return;
        }
        if (ent.nhom === 'THOI_HAN_LUAT_DINH') {
          const catDauTu = start > 0 && /[\p{L}\p{N}]/u.test(noiDung[start - 1]);
          const catCuoiTu = end < noiDung.length && /[\p{L}\p{N}]/u.test(noiDung[end]);
          if (catDauTu || catCuoiTu) {
            loi.push(
              `${pNeo} THOI_HAN_LUAT_DINH cắt ngang âm tiết tại ${neo.id_dieu} [${start}, ${end}]: "${trichThucTe}"`,
            );
            return;
          }
        }
      }

      const vanDung = tinhVanTay(neo.khop_nguyen_van);
      if (neo.van_tay !== vanDung) {
        loi.push(`${pNeo} van_tay "${neo.van_tay}" lệch SHA-256 thực tế "${vanDung}"`);
      }
    });
  });

  for (const nhom of NHOM_THUC_THE_PLHQ) {
    if (demTheoNhom[nhom] <= 0) {
      loi.push(`nhóm thực thể "${nhom}" trống (0 thực thể)`);
    }
  }
  if (demTheoNhom.LOAI_HINH_HAI_QUAN !== 40) {
    loi.push(`nhóm LOAI_HINH_HAI_QUAN phải có đúng 40 thực thể (nhận ${demTheoNhom.LOAI_HINH_HAI_QUAN})`);
  }

  if (Array.isArray(dist.chu_the_tuan_thu)) {
    const seenActor = new Set();
    for (let i = 0; i < dist.chu_the_tuan_thu.length; i += 1) {
      const act = dist.chu_the_tuan_thu[i];
      const at = act?.id ? `chu_the_tuan_thu[${i}] (${act.id})` : `chu_the_tuan_thu[${i}]`;
      if (!act?.id || seenActor.has(act.id)) {
        loi.push(`${at} id rỗng hoặc trùng lặp`);
        continue;
      }
      seenActor.add(act.id);
      for (const sh of act.van_ban_can_cu || []) {
        if (!so?.theoKhoa?.get(khoa(sh))?.length) {
          loi.push(`${at} van_ban_can_cu "${sh}" không tồn tại trong so.theoKhoa`);
        }
      }
      for (const [j, neo] of (act.diem_neo_dieu_khoan || []).entries()) {
        const pNeo = `${at}.diem_neo_dieu_khoan[${j}]`;
        const texts = allTextsById.get(neo?.id_dieu);
        const [s, e] = neo?.vi_tri || [-1, -1];
        if (!texts || texts.size === 0 || s < 0 || e <= s) {
          loi.push(`${pNeo} không hợp lệ hoặc thiếu id_dieu "${neo?.id_dieu}"`);
          continue;
        }
        for (const txt of texts) {
          if (e > txt.length || txt.slice(s, e) !== neo.khop_nguyen_van) {
            loi.push(`${pNeo} vi phạm bất biến luatdo tại ${neo.id_dieu} [${s}, ${e}]`);
            break;
          }
        }
        if (neo.van_tay !== tinhVanTay(neo.khop_nguyen_van)) {
          loi.push(`${pNeo} van_tay lệch SHA-256 thực tế`);
        }
      }
    }
  }

  return loi;
}
