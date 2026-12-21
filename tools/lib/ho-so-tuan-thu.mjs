// Bộ lập hồ sơ tuân thủ trọn gói theo lô hàng (`ho-so-tuan-thu@1`) cho Quý 3/2027 (Q3-Đ2, Q3-Đ4).
// Tổng hợp tất định 7 phần từ dữ liệu chuẩn của oz-wiki-plhq; 0% PII khách hàng; 0% phân loại HS hay tính thuế suất (thuộc hs-code-api).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LUOC_DO_PHIEN_BAN, homNay, napSo } from './registry.mjs';
import { LOP_DU_LIEU, tinhVanTay } from './van-tay.mjs';
import { chuanHoaTaiNgay } from './hieu-luc-theo-ngay.mjs';
import { kiemTraKhongChuaDuLieuKhach } from './doi-soat-anh-huong.mjs';
import { MUC_DICH_NHAP_KHAU, dungThuTucChuyenNganh, locThuTucTheoSoHieuVaNgay, phanTichCongDungMienAttp } from './thu-tuc-chuyen-nganh.mjs';
import { chuanHoaNuocXuatXu, dungXuatXuFta, taoXuatXuFtaTheoNuoc, traPsrTheoMaHs } from './xuat-xu-fta.mjs';
import { dungPhongVeThuongMai, locPvtmTheoHsVaNgay } from './phong-ve-thuong-mai.mjs';
import { dungBienGioiVanChuyen, traBienGioiTheoHsVaPhuongThuc, PHUONG_THUC_CHUAN } from './bien-gioi-van-chuyen.mjs';
import { dungShttBienGioi, traQuyDinhShttVaNhan } from './shtt-bien-gioi.mjs';
import { dungKtstqAeo, traQuyDinhKtstqVaAeo } from './ktstq-aeo.mjs';
import { docBanChupDist, dungBangThayDoi, locBangThayDoi } from './bang-thay-doi.mjs';
import {
  GHI_NGUON_CC_BY,
  MIEN_TRU_PHAP_LY,
  RANH_GIOI_HS_DA_BIET,
  traChinhSachTheoMaHs,
  traHoaChatCas,
  traHieuLuc,
  lietKeSapHetHieuLuc,
} from './tra-cuu-plhq.mjs';

export const CHUAN_HO_SO_TUAN_THU = 'ho-so-tuan-thu@1';
const PHUONG_THUC_VAN_TAI = Object.freeze([...PHUONG_THUC_CHUAN, 'TAI_CHO']);
const MA_LOAI_HINH_CHUNG = new Set(['A11', 'A12', 'H11']);
const RE_KHOA_CAM_RANH_GIOI = /^(?:thue_suat|muc_thue|mfn_rate|acfta_rate|vat_rate|phan_loai_gir|tinh_thue|tien_thue|chi_tiet_ap_ma|ap_ma_hs)$/i;
const RE_EMAIL_TRONG_CHUOI = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i;

const CUM_DONG_NGHIA_MUC_DICH = [
  ['GIA_CONG_SXXK', 'GIA_CONG_SXXK_XUAT_KHAU'],
  ['NGHIEN_CUU_THU_NGHIEM_MAU', 'MAU_THU_NGHIEM_NGHIEN_CUU'],
  ['BAO_HANH_SUA_CHUA_THAY_THE', 'BAO_HANH_SUA_CHUA'],
  ['HOI_CHO_TRIEN_LAM_TNTX', 'TAM_NHAP_TAI_XUAT_HOI_CHO'],
  ['QUA_BIEU_QUA_TANG_TAI_SAN_DI_CHUYEN', 'HANH_LY_CA_NHAN', 'HANH_LY_QUA_BIEU_CA_NHAN'],
  ['VIEN_TRO_NHAN_DAO_Y_TE_CA_NHAN', 'VIEN_TRO_NHAN_DAO'],
  ['KHO_NGOAI_QUAN_QUA_CANH', 'QUA_CANH', 'TRUNG_CHUYEN'],
];

const MAP_MUC_DICH_SANG_BIEN_GIOI = {
  GIA_CONG_SXXK: 'GIA_CONG_SXXK_XUAT_KHAU',
  NGHIEN_CUU_THU_NGHIEM_MAU: 'MAU_THU_NGHIEM_NGHIEN_CUU',
  BAO_HANH_SUA_CHUA_THAY_THE: 'BAO_HANH_SUA_CHUA',
  HOI_CHO_TRIEN_LAM_TNTX: 'TAM_NHAP_TAI_XUAT_HOI_CHO',
  QUA_BIEU_QUA_TANG_TAI_SAN_DI_CHUYEN: 'HANH_LY_QUA_BIEU_CA_NHAN',
  HANH_LY_CA_NHAN: 'HANH_LY_QUA_BIEU_CA_NHAN',
  VIEN_TRO_NHAN_DAO_Y_TE_CA_NHAN: 'VIEN_TRO_NHAN_DAO',
};

function moRongCumMucDich(mucDich) {
  if (!mucDich) return new Set();
  const res = new Set([mucDich]);
  for (const cum of CUM_DONG_NGHIA_MUC_DICH) {
    if (cum.includes(mucDich)) {
      for (const item of cum) res.add(item);
    }
  }
  return res;
}

function kiemTraRanhGioiVaPii(node, path = 'input') {
  kiemTraKhongChuaDuLieuKhach(node, path);
  if (typeof node === 'string') {
    if (RE_EMAIL_TRONG_CHUOI.test(node)) {
      const err = new Error(`VI_PHAM_BAO_MAT_DU_LIEU_KHACH: Phát hiện địa chỉ thư điện tử trong giá trị tại ${path}.`);
      err.code = 'VI_PHAM_BAO_MAT_DU_LIEU_KHACH';
      throw err;
    }
    return;
  }
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i += 1) kiemTraRanhGioiVaPii(node[i], `${path}[${i}]`);
    return;
  }
  for (const [k, v] of Object.entries(node)) {
    if (RE_KHOA_CAM_RANH_GIOI.test(k)) {
      const err = new Error(
        `VI_PHAM_RANH_GIOI_HS_CODE_API: Trường "${k}" tại ${path} thuộc phạm vi thuế suất/GIR của hs-code-api, oz-wiki-plhq không xử lý.`,
      );
      err.code = 'VI_PHAM_RANH_GIOI_HS_CODE_API';
      throw err;
    }
    kiemTraRanhGioiVaPii(v, `${path}.${k}`);
  }
}

function docJsonNeuCo(filePath) {
  if (!filePath || !existsSync(filePath)) return null;
  return JSON.parse(readFileSync(filePath, 'utf8'));
}

function napCacNguonPhuTro(store, taiNgay, overrides = {}) {
  const distDir = overrides.distDir ?? store?.dist_dir ?? null;
  let so = store?.so || null;
  const root = store?.root || null;
  const refDay = taiNgay || homNay();
  const getSo = () => {
    if (!so && root) so = napSo(root);
    return so;
  };

  const layNguon = (key, fileName, buildFn) => {
    if (overrides[key]) return overrides[key];
    const tuDist = distDir ? docJsonNeuCo(join(distDir, fileName)) : null;
    if (tuDist) return tuDist;
    const s = getSo();
    return s && root ? buildFn(s, root, refDay) : null;
  };

  const thuTuc = layNguon('thuTuc', 'thu-tuc.json', dungThuTucChuyenNganh);
  const pvtm = layNguon('pvtm', 'pvtm.json', dungPhongVeThuongMai);
  const xuatXuFta = layNguon('xuatXuFta', 'xuat-xu-fta.json', dungXuatXuFta);
  const bienGioi = layNguon('bienGioi', 'bien-gioi-van-chuyen.json', dungBienGioiVanChuyen);
  const shtt = layNguon('shtt', 'shtt-bien-gioi.json', dungShttBienGioi);
  const ktstqAeo = overrides.cheDoHauKiem ? layNguon('ktstqAeo', 'ktstq-aeo.json', dungKtstqAeo) : null;

  let bangThayDoi = overrides.bangThayDoi || (distDir ? docJsonNeuCo(join(distDir, 'bang-thay-doi.json')) : null);
  if (!bangThayDoi && distDir) {
    const curSnap = docBanChupDist(distDir);
    if (curSnap) {
      bangThayDoi = dungBangThayDoi({ prevSnapshot: null, curSnapshot: curSnap, today: refDay });
    }
  }
  if (!bangThayDoi) {
    bangThayDoi = { chuan_thay_doi: 'bang-thay-doi@1', bien_dong: [], canh_bao_het_hieu_luc: [] };
  }

  return { thuTuc, pvtm, xuatXuFta, bienGioi, shtt, ktstqAeo, bangThayDoi };
}

function chuanHoaMaHsDauVao(raw) {
  if (raw === undefined || raw === null) return { trangThai: 'THIEU', maHs: null, goc: null };
  const goc = String(raw).trim();
  if (!goc) return { trangThai: 'THIEU', maHs: null, goc: '' };
  const cleaned = goc.replace(/[.\s-]/g, '');
  if (/^\d{8}00$/.test(cleaned)) {
    return { trangThai: 'HOP_LE', maHs: cleaned.slice(0, 8), goc };
  }
  if (/^\d{4,8}$/.test(cleaned)) {
    return { trangThai: 'HOP_LE', maHs: cleaned, goc };
  }
  return { trangThai: 'SAI_DINH_DANG', maHs: cleaned, goc };
}

function taoPhanHoiChuyenHuongHs(lyDo, taiNgay, maGoc) {
  return {
    chuan_ho_so: CHUAN_HO_SO_TUAN_THU,
    phien_ban_luoc_do: LUOC_DO_PHIEN_BAN,
    lop_du_lieu: LOP_DU_LIEU.LUAT,
    trang_thai: 'CHUYEN_HUONG_HS_CODE_API',
    ...(taiNgay ? { tai_ngay: taiNgay } : {}),
    ...(maGoc !== undefined ? { ma_hs_dau_vao: maGoc } : {}),
    ranh_gioi: RANH_GIOI_HS_DA_BIET,
    loi: lyDo,
    chuyen_huong: {
      he_thong: 'hs-code-api',
      giao_thuc: 'ho-so-ma@1',
      ly_do: lyDo,
    },
    ghi_nguon: GHI_NGUON_CC_BY,
    mien_tru: MIEN_TRU_PHAP_LY,
  };
}

function chuanHoaDanhSachCas(raw) {
  if (raw === undefined || raw === null || raw === '') return [];
  const items = Array.isArray(raw) ? raw : String(raw).split(/[,;\n]+/);
  return items.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 20);
}

function xacDinhCheTaiVaPhatNguoi(store, taiNgay, { coYeuToCam, coPvtm, thuTucKhop, shttRes, bienGioiRes }) {
  const dungLuatHqSau2026 = !taiNgay || taiNgay >= '2026-07-01';
  const vbVphcHaiQuan = dungLuatHqSau2026 ? '169/2026/NĐ-CP' : '128/2020/NĐ-CP';
  const dsCanTra = [
    {
      so_hieu: vbVphcHaiQuan,
      la_vphc_hq: true,
      pham_vi: dungLuatHqSau2026
        ? 'Xử phạt VPHC trong lĩnh vực hải quan (thay thế NĐ 128/2020 từ 01/7/2026: khai sai C/O, không nộp chứng từ KTCN/giấy phép, chuyển cửa khẩu sai quy định)'
        : 'Xử phạt VPHC trong lĩnh vực hải quan (khai sai C/O, không nộp chứng từ KTCN/giấy phép, chuyển cửa khẩu sai quy định)',
      tac_dong_tui_tien_danh_du: 'Phạt tiền theo mức vi phạm; buộc nộp đủ hồ sơ hoặc buộc tái xuất/tiêu hủy tang vật; ghi nhận lịch sử vi phạm phục vụ phân luồng kiểm tra.',
    },
    ...(dungLuatHqSau2026
      ? []
      : [
          {
            so_hieu: '102/2021/NĐ-CP',
            pham_vi: 'Sửa đổi, bổ sung một số điều của các Nghị định về xử phạt VPHC trong lĩnh vực thuế, hải quan (NĐ 128/2020/NĐ-CP)',
            tac_dong_tui_tien_danh_du: 'Cập nhật khung phạt tiền, thẩm quyền xử phạt và thời hiệu xử phạt VPHC hải quan cho giai đoạn trước 01/7/2026.',
          },
        ]),
    {
      so_hieu: '99/2013/NĐ-CP',
      pham_vi: 'Xử phạt VPHC trong lĩnh vực sở hữu công nghiệp (hàng giả mạo nhãn hiệu, xâm phạm SHTT tại biên giới)',
      tac_dong_tui_tien_danh_du: 'Phạt tiền theo giá trị hàng hóa vi phạm, đình chỉ lưu thông, buộc loại bỏ yếu tố vi phạm hoặc tiêu hủy; ảnh hưởng trực tiếp uy tín doanh nghiệp.',
    },
    {
      so_hieu: '100/2015/QH13',
      pham_vi: 'Bộ luật Hình sự (Điều 188 Tội buôn lậu, Điều 189 Vận chuyển trái phép qua biên giới, Điều 226 Xâm phạm quyền SHTT)',
      tac_dong_tui_tien_danh_du: 'Truy cứu trách nhiệm hình sự (gồm pháp nhân thương mại) khi đủ định lượng hoặc hàng cấm/hàng giả/SHTT vượt ngưỡng.',
    },
  ];
  if (bienGioiRes?.che_do_van_chuyen_goi_y?.ma_che_do && bienGioiRes.che_do_van_chuyen_goi_y.ma_che_do !== 'VAN_CHUYEN_CHIU_GIAM_SAT_HAI_QUAN') {
    dsCanTra.push({
      so_hieu: '90/2025/QH15',
      pham_vi: 'Luật sửa đổi Luật Hải quan (siết giám sát hàng quá cảnh, trung chuyển, XNK tại chỗ, SHTT biên giới)',
      tac_dong_tui_tien_danh_du: 'Áp dụng cưỡng chế hải quan, hủy tờ khai hoặc xử lý vi phạm nếu sai tuyến/quá thời hạn giám sát hải quan.',
    });
  }
  if (thuTucKhop.some((t) => ['KTCL_NHOM_2', 'HOP_QUY', 'ATTP'].includes(t.loai_nghia_vu)) || shttRes?.bat_buoc_nhan_phu_tieng_viet_luu_thong) {
    dsCanTra.push({
      so_hieu: '37/2026/NĐ-CP',
      pham_vi: 'Quản lý chất lượng sản phẩm hàng hóa & ghi nhãn hàng hóa nhập khẩu trước lưu thông',
      tac_dong_tui_tien_danh_du: 'Không có nhãn phụ tiếng Việt/hợp quy trước lưu thông bị đình chỉ lưu hành, buộc thu hồi và xử phạt chất lượng sản phẩm.',
    });
  }
  if (coYeuToCam) {
    const dung292 = !taiNgay || taiNgay >= '2026-09-05';
    dsCanTra.unshift({
      so_hieu: dung292 ? '292/2026/NĐ-CP' : '69/2018/NĐ-CP',
      pham_vi: 'Danh mục hàng hóa cấm xuất khẩu, cấm nhập khẩu & hậu quả buộc tái xuất/tiêu hủy',
      tac_dong_tui_tien_danh_du: 'Không được thông quan hàng hóa; buộc tái xuất hoặc tiêu hủy toàn bộ lô hàng, mất toàn bộ chi phí logistics và đối mặt xử phạt/hình sự.',
    });
  }

  return dsCanTra.map((item) => {
    const hl = store?.byKhoa ? traHieuLuc(store, item.so_hieu, taiNgay ? { tai_ngay: taiNgay } : {}) : null;
    const timThay = Boolean(hl && hl.tim_thay);
    return {
      so_hieu: hl?.so_hieu || item.so_hieu,
      tinh_trang_tai_ngay: timThay ? (hl.tinh_trang_tai_ngay || hl.tinh_trang || 'CHUA_XAC_MINH') : 'THAM_CHIEU',
      hieu_luc_tu: timThay ? (hl.hieu_luc_tu || null) : null,
      pham_vi_ap_dung: item.pham_vi,
      tac_dong_tui_tien_danh_du: item.tac_dong_tui_tien_danh_du,
      ...(coPvtm && item.la_vphc_hq ? { luu_y_pvtm: `Kê khai sai xuất xứ để né thuế CBPG/CTC/TV bị ấn định truy thu và xử phạt theo ${vbVphcHaiQuan}.` } : {}),
    };
  });
}

/**
 * Lập bộ hồ sơ tuân thủ trọn gói theo lô hàng (`ho-so-tuan-thu@1`), 0% PII & 0% chồng lấn hs-code-api.
 */
export function lapHoSoTuanThu(input = {}, opts = {}) {
  kiemTraRanhGioiVaPii(input, 'input');

  const tn = chuanHoaTaiNgay(input?.tai_ngay);
  if (!tn.hopLe) {
    return {
      chuan_ho_so: CHUAN_HO_SO_TUAN_THU,
      phien_ban_luoc_do: LUOC_DO_PHIEN_BAN,
      lop_du_lieu: LOP_DU_LIEU.LUAT,
      trang_thai: 'LOI_THAM_SO',
      loi: tn.loi,
      ghi_nguon: GHI_NGUON_CC_BY,
      mien_tru: MIEN_TRU_PHAP_LY,
    };
  }
  const taiNgay = tn.giaTri || null;

  const hsCheck = chuanHoaMaHsDauVao(input?.ma_hs);
  if (hsCheck.trangThai === 'THIEU') {
    return taoPhanHoiChuyenHuongHs(
      'Thiếu mã HS đã biết (4–8 chữ số). oz-wiki-plhq không phân loại hay đoán mã HS từ tên hàng — vui lòng gọi hs-code-api (ho-so-ma@1) trước rồi quay lại lập hồ sơ tuân thủ.',
      taiNgay,
      hsCheck.goc,
    );
  }
  if (hsCheck.trangThai === 'SAI_DINH_DANG') {
    return taoPhanHoiChuyenHuongHs(
      `Mã HS "${hsCheck.goc}" không đúng định dạng 4–8 chữ số (hoặc 10 chữ số kết thúc bằng 00). Nếu chưa biết mã HS chính xác, vui lòng tra trên hs-code-api (ho-so-ma@1).`,
      taiNgay,
      hsCheck.goc,
    );
  }
  const maHs = hsCheck.maHs;

  const nx = chuanHoaNuocXuatXu(input?.nuoc_xuat_xu);
  if (!nx.hopLe) {
    return {
      chuan_ho_so: CHUAN_HO_SO_TUAN_THU,
      phien_ban_luoc_do: LUOC_DO_PHIEN_BAN,
      lop_du_lieu: LOP_DU_LIEU.LUAT,
      trang_thai: 'LOI_THAM_SO',
      loi: nx.loi,
      ghi_nguon: GHI_NGUON_CC_BY,
      mien_tru: MIEN_TRU_PHAP_LY,
    };
  }

  const congDungRaw = input?.cong_dung ?? input?.congDung ?? null;
  if (congDungRaw !== null && congDungRaw !== undefined && typeof congDungRaw !== 'string') {
    return {
      chuan_ho_so: CHUAN_HO_SO_TUAN_THU,
      phien_ban_luoc_do: LUOC_DO_PHIEN_BAN,
      lop_du_lieu: LOP_DU_LIEU.LUAT,
      trang_thai: 'LOI_THAM_SO',
      loi: 'Tham số "cong_dung" phải là chuỗi mô tả công dụng (không chứa PII khách hàng).',
      ghi_nguon: GHI_NGUON_CC_BY,
      mien_tru: MIEN_TRU_PHAP_LY,
    };
  }
  const attpCongDung = phanTichCongDungMienAttp(congDungRaw);

  const mucDichInput = input?.muc_dich_nhap ? String(input.muc_dich_nhap).trim().toUpperCase() : null;
  if (mucDichInput && !MUC_DICH_NHAP_KHAU.includes(mucDichInput)) {
    return {
      chuan_ho_so: CHUAN_HO_SO_TUAN_THU,
      phien_ban_luoc_do: LUOC_DO_PHIEN_BAN,
      lop_du_lieu: LOP_DU_LIEU.LUAT,
      trang_thai: 'LOI_THAM_SO',
      loi: `Tham số "muc_dich_nhap" không hợp lệ: "${input.muc_dich_nhap}". Hỗ trợ: ${MUC_DICH_NHAP_KHAU.slice(0, 10).join(', ')}...`,
      ghi_nguon: GHI_NGUON_CC_BY,
      mien_tru: MIEN_TRU_PHAP_LY,
    };
  }
  const mucDichSuyLuanTuCongDung = !mucDichInput && attpCongDung.muc_dich_suy_luan ? attpCongDung.muc_dich_suy_luan : null;
  const mucDichRaw = mucDichInput || mucDichSuyLuanTuCongDung;

  const loaiHinh = input?.loai_hinh_to_khai ? String(input.loai_hinh_to_khai).trim().toUpperCase() : null;
  if (loaiHinh && !/^[A-Z][0-9]{2}$/.test(loaiHinh)) {
    return {
      chuan_ho_so: CHUAN_HO_SO_TUAN_THU,
      phien_ban_luoc_do: LUOC_DO_PHIEN_BAN,
      lop_du_lieu: LOP_DU_LIEU.LUAT,
      trang_thai: 'LOI_THAM_SO',
      loi: `Tham số "loai_hinh_to_khai" phải có 3 ký tự VNACCS (ví dụ A11, E21, E31, G11, C21, H11), nhận được "${input.loai_hinh_to_khai}".`,
      ghi_nguon: GHI_NGUON_CC_BY,
      mien_tru: MIEN_TRU_PHAP_LY,
    };
  }

  const phuongThuc = input?.phuong_thuc_van_tai ? String(input.phuong_thuc_van_tai).trim().toUpperCase() : null;
  if (phuongThuc && !PHUONG_THUC_VAN_TAI.includes(phuongThuc)) {
    return {
      chuan_ho_so: CHUAN_HO_SO_TUAN_THU,
      phien_ban_luoc_do: LUOC_DO_PHIEN_BAN,
      lop_du_lieu: LOP_DU_LIEU.LUAT,
      trang_thai: 'LOI_THAM_SO',
      loi: `Tham số "phuong_thuc_van_tai" không hợp lệ: "${input.phuong_thuc_van_tai}". Hỗ trợ: ${PHUONG_THUC_VAN_TAI.join(', ')}.`,
      ghi_nguon: GHI_NGUON_CC_BY,
      mien_tru: MIEN_TRU_PHAP_LY,
    };
  }

  if (input?.che_do_hau_kiem !== undefined && typeof input.che_do_hau_kiem !== 'boolean') {
    return {
      chuan_ho_so: CHUAN_HO_SO_TUAN_THU,
      phien_ban_luoc_do: LUOC_DO_PHIEN_BAN,
      lop_du_lieu: LOP_DU_LIEU.LUAT,
      trang_thai: 'LOI_THAM_SO',
      loi: 'Tham số "che_do_hau_kiem" phải là boolean.',
      ghi_nguon: GHI_NGUON_CC_BY,
      mien_tru: MIEN_TRU_PHAP_LY,
    };
  }
  if (input?.la_doanh_nghiep_aeo !== undefined && typeof input.la_doanh_nghiep_aeo !== 'boolean') {
    return {
      chuan_ho_so: CHUAN_HO_SO_TUAN_THU,
      phien_ban_luoc_do: LUOC_DO_PHIEN_BAN,
      lop_du_lieu: LOP_DU_LIEU.LUAT,
      trang_thai: 'LOI_THAM_SO',
      loi: 'Tham số "la_doanh_nghiep_aeo" phải là boolean.',
      ghi_nguon: GHI_NGUON_CC_BY,
      mien_tru: MIEN_TRU_PHAP_LY,
    };
  }
  let ngayKiemTra = null;
  if (input?.ngay_kiem_tra !== undefined && input?.ngay_kiem_tra !== null && input?.ngay_kiem_tra !== '') {
    const nkt = chuanHoaTaiNgay(input.ngay_kiem_tra);
    if (!nkt.hopLe) {
      return {
        chuan_ho_so: CHUAN_HO_SO_TUAN_THU,
        phien_ban_luoc_do: LUOC_DO_PHIEN_BAN,
        lop_du_lieu: LOP_DU_LIEU.LUAT,
        trang_thai: 'LOI_THAM_SO',
        loi: `Tham số "ngay_kiem_tra" không hợp lệ: ${nkt.loi}`,
        ghi_nguon: GHI_NGUON_CC_BY,
        mien_tru: MIEN_TRU_PHAP_LY,
      };
    }
    ngayKiemTra = nkt.giaTri;
  }
  const cheDoHauKiem = input?.che_do_hau_kiem === true;
  const laDoanhNghiepAeo = input?.la_doanh_nghiep_aeo === true;

  const store = opts.store;
  const { thuTuc, pvtm, xuatXuFta, bienGioi, shtt, ktstqAeo, bangThayDoi } = napCacNguonPhuTro(store, taiNgay, {
    ...opts,
    cheDoHauKiem: cheDoHauKiem,
  });

  // Phần 2: Kiểm tra chuyên ngành + Hóa chất CAS
  const limitCs = Number.isFinite(Number(input?.limit)) && Number(input.limit) > 0 ? Number(input.limit) : 50;
  const csRes = store
    ? traChinhSachTheoMaHs(store, maHs, {
        ...(taiNgay ? { tai_ngay: taiNgay } : {}),
        ...(congDungRaw ? { cong_dung: congDungRaw } : {}),
        limit: limitCs,
      })
    : { ket_qua: [], nhom_theo_trang_thai: { dang_ap_dung: [], cat_giam: [], het_hieu_luc_hoac_sap_co_hieu_luc: [] } };

  let dangApDung = csRes?.nhom_theo_trang_thai?.dang_ap_dung || [];
  if (store && typeof csRes?.tong_truoc_gioi_han === 'number' && csRes.tong_truoc_gioi_han > (csRes.ket_qua?.length || 0)) {
    const csFull = traChinhSachTheoMaHs(store, maHs, {
      ...(taiNgay ? { tai_ngay: taiNgay } : {}),
      ...(congDungRaw ? { cong_dung: congDungRaw } : {}),
      limit: 1000,
    });
    dangApDung = csFull?.nhom_theo_trang_thai?.dang_ap_dung || dangApDung;
  }

  const vanBanCam = dangApDung.filter((x) => x.loai_tac_dong === 'CAM_NHAP_KHAU');
  const coYeuToCam = vanBanCam.length > 0;

  const dsCas = chuanHoaDanhSachCas(input?.ma_cas_hoac_thanh_phan);
  const casKiemTra = store
    ? dsCas.map((q) => {
        const kqCas = traHoaChatCas(store, q, { limit: 10 });
        return {
          truy_van: q,
          tong: kqCas.tong || 0,
          ket_qua: (kqCas.ket_qua || []).slice(0, 5),
        };
      })
    : [];

  const coCasKhop24 = casKiemTra.some((c) => c.tong > 0);
  const dangApDungKemCas = coCasKhop24 && !dangApDung.some((x) => x.so_hieu === '24/2026/NĐ-CP')
    ? [...dangApDung, { so_hieu: '24/2026/NĐ-CP', tinh_trang: 'CON_HIEU_LUC', loai_tac_dong: 'KHAI_BAO' }]
    : dangApDung;
  const thuTucKhop = thuTuc
    ? locThuTucTheoSoHieuVaNgay(thuTuc, dangApDungKemCas, { taiNgay, maHs })
    : [];

  // Phần 3: Trường hợp miễn / giảm & bước chứng minh (khớp mục đích + guard MA_LOAI_HINH_CHUNG)
  const cumMucDich = moRongCumMucDich(mucDichRaw);
  const mienGiamKhop = [];
  const mienGiamThamKhaoKhac = [];
  const dieuMienNoiBatSet = new Set(attpCongDung.dieu_khoan_mien_ids || []);
  for (const tt of thuTucKhop) {
    for (const m of tt.truong_hop_mien_giam || []) {
      let khop = false;
      if (mucDichRaw) {
        khop = Array.isArray(m.muc_dich_ap_dung) && m.muc_dich_ap_dung.some((md) => cumMucDich.has(md));
      } else if (loaiHinh && !MA_LOAI_HINH_CHUNG.has(loaiHinh)) {
        khop = Array.isArray(m.loai_hinh_goi_y) && m.loai_hinh_goi_y.includes(loaiHinh);
      }
      const noiBatCongDung = Boolean(
        khop
        && attpCongDung.co_dau_hieu_mien
        && m.so_hieu === '15/2018/NĐ-CP'
        && dieuMienNoiBatSet.has(m.id_dieu),
      );
      const banGhi = {
        ma_thu_tuc: tt.ma_thu_tuc,
        bo_quan_ly: tt.bo_quan_ly,
        ten_thu_tuc: tt.ten_thu_tuc,
        loai_mien: m.loai_mien,
        dieu_kien: m.dieu_kien,
        id_dieu: m.id_dieu,
        so_hieu: m.so_hieu,
        dieu: m.dieu,
        muc_dich_ap_dung: m.muc_dich_ap_dung || [],
        loai_hinh_goi_y: m.loai_hinh_goi_y || [],
        chung_tu_chung_minh: m.chung_tu_chung_minh || [],
        ...(noiBatCongDung ? { noi_bat_theo_cong_dung: true, ly_do_noi_bat: attpCongDung.thong_diep_noi_bat } : {}),
      };
      if (khop) mienGiamKhop.push(banGhi);
      else mienGiamThamKhaoKhac.push(banGhi);
    }
  }
  if (attpCongDung.co_dau_hieu_mien) {
    mienGiamKhop.sort((a, b) => (b.noi_bat_theo_cong_dung ? 1 : 0) - (a.noi_bat_theo_cong_dung ? 1 : 0));
  }
  const khaNangMienGiam = thuTucKhop.length === 0
    ? 'KHONG_CO_THU_TUC_CHUYEN_NGANH'
    : (mienGiamKhop.length > 0 ? 'CO_CAN_CU_MIEN_GIAM' : 'KHONG_CO_MIEN_GIAM_PHU_HOP');

  // Phần 4: Xuất xứ FTA / PSR & Phòng vệ thương mại
  let pvtmKhop = pvtm ? locPvtmTheoHsVaNgay(pvtm, maHs, taiNgay) : [];
  let pvtmKhacNuoc = [];
  if (nx.giaTri && pvtmKhop.length > 0) {
    const iso2 = nx.giaTri.ma_iso2;
    pvtmKhacNuoc = pvtmKhop.filter((v) => Array.isArray(v.xuat_xu_bi_ap) && v.xuat_xu_bi_ap.length > 0 && !v.xuat_xu_bi_ap.includes(iso2));
    pvtmKhop = pvtmKhop.filter((v) => !Array.isArray(v.xuat_xu_bi_ap) || v.xuat_xu_bi_ap.length === 0 || v.xuat_xu_bi_ap.includes(iso2));
  }
  const xuatXuFtaRes = xuatXuFta
    ? (nx.giaTri
        ? taoXuatXuFtaTheoNuoc(xuatXuFta, nx.giaTri, maHs, taiNgay, store)
        : {
            chuan_fta: 'fta-psr@2',
            nuoc_xuat_xu: null,
            tong_hiep_dinh: 0,
            hiep_dinh: [],
            psr_tham_khao_chung: traPsrTheoMaHs(xuatXuFta, maHs, taiNgay ? { taiNgay } : {}).slice(0, 12),
          })
    : null;

  // Phần 5: Cửa khẩu nhập bắt buộc (QĐ 31/2026) & Cửa khẩu phụ (TT 33/2025) & Chế độ OLA/quá cảnh
  const mucDichChoBg = mucDichRaw
    ? (['TRUNG_CHUYEN', 'QUA_CANH', 'KHO_NGOAI_QUAN_QUA_CANH', 'KHO_XANG_DAU_DU_DIEU_KIEN', 'DONG_CHUNG_CFS', 'CUA_HANG_MIEN_THUE', 'AN_NINH_QUOC_PHONG'].includes(mucDichRaw)
        ? mucDichRaw
        : (MAP_MUC_DICH_SANG_BIEN_GIOI[mucDichRaw] || mucDichRaw))
    : null;
  const bienGioiRes = bienGioi
    ? traBienGioiTheoHsVaPhuongThuc(bienGioi, {
        ma_hs: maHs,
        phuong_thuc_van_tai: phuongThuc,
        loai_hinh_to_khai: loaiHinh,
        muc_dich_nhap: mucDichChoBg,
      })
    : null;

  // Phần 6: SHTT tại biên giới & Ghi nhãn gốc / nhãn phụ tiếng Việt
  const mucDichChoShtt = mucDichRaw
    ? (MAP_MUC_DICH_SANG_BIEN_GIOI[mucDichRaw] || mucDichRaw)
    : (input?.can_nhac_tmdt ? 'BUU_CHINH_TMDT' : null);
  const shttRes = shtt
    ? traQuyDinhShttVaNhan(shtt, {
        ma_hs: maHs,
        muc_dich_nhap: mucDichChoShtt,
        loai_hinh_to_khai: loaiHinh,
        phuong_thuc_van_tai: input?.can_nhac_tmdt ? 'BUU_CHINH_CHUYEN_PHAT_NHANH' : phuongThuc,
      })
    : null;

  // Phần 7: Chế tài túi tiền - danh dự & Biến động pháp luật <= 30 ngày
  const sapHet30Ngay = store
    ? lietKeSapHetHieuLuc(store, { trong_so_ngay: 30, ...(taiNgay ? { hom_nay: taiNgay } : {}) })
    : { ket_qua: [] };
  const soHieuLienQuanSet = new Set([
    ...dangApDung.map((x) => x.so_hieu),
    ...thuTucKhop.flatMap((t) => (t.van_ban_chu_dao || []).map((v) => v.so_hieu)),
    ...pvtmKhop.map((p) => p.so_hieu),
  ].filter(Boolean));
  const sapHetLienQuan = (sapHet30Ngay?.ket_qua || []).filter((it) => soHieuLienQuanSet.has(it.so_hieu));
  const thayDoiHs = bangThayDoi ? locBangThayDoi(bangThayDoi, { ma_hs: maHs, limit: 15 }) : { ket_qua: [] };
  const cheTaiThamChieu = xacDinhCheTaiVaPhatNguoi(store, taiNgay, {
    coYeuToCam,
    coPvtm: pvtmKhop.length > 0,
    thuTucKhop,
    shttRes,
    bienGioiRes,
  });

  // Phần 1: Tóm tắt quyết định
  const thuTucCoMienHet = thuTucKhop.length > 0 && thuTucKhop.every((tt) => mienGiamKhop.some((mg) => mg.ma_thu_tuc === tt.ma_thu_tuc));
  let trangThaiThongQuan = 'THONG_QUAN_THONG_THUONG_VA_GHI_NHAN';
  if (coYeuToCam) {
    trangThaiThongQuan = 'CAM_NHAP_KHAU';
  } else if (thuTucKhop.length > 0 && thuTucCoMienHet) {
    trangThaiThongQuan = 'DU_DIEU_KIEN_XEM_XET_MIEN_GIAM';
  } else if (thuTucKhop.some((t) => t.thoi_diem_kiem_tra === 'TRUOC_THONG_QUAN' || t.thoi_diem_kiem_tra === 'TRUOC_KHI_NK')) {
    trangThaiThongQuan = 'CO_GIAY_PHEP_HOAC_KIEM_TRA_TRUOC_THONG_QUAN';
  } else if (thuTucKhop.length > 0) {
    trangThaiThongQuan = 'CO_NGHIA_VU_CHUYEN_NGANH_SAU_HOAC_LUU_THONG';
  }

  const hanhDongUuTien = [];
  if (!coYeuToCam && attpCongDung.co_dau_hieu_mien && mienGiamKhop.some((m) => m.noi_bat_theo_cong_dung)) {
    hanhDongUuTien.push(attpCongDung.thong_diep_noi_bat);
  }
  if (coYeuToCam) {
    hanhDongUuTien.push(`DỪNG NHẬP KHẨU ngay: mã HS ${maHs} vướng văn bản CẤM NHẬP KHẨU (${vanBanCam.map((x) => x.so_hieu).join(', ')}).`);
  }
  if (bienGioiRes?.canh_bao_cua_khau_phu) {
    hanhDongUuTien.push(`Cửa khẩu bắt buộc: ${bienGioiRes.canh_bao_cua_khau_phu}`);
  }
  if (thuTucKhop.length > 0) {
    for (const tt of thuTucKhop) {
      const mgCuaTt = mienGiamKhop.filter((m) => m.ma_thu_tuc === tt.ma_thu_tuc);
      if (mgCuaTt.length > 0) {
        hanhDongUuTien.push(
          `[${tt.bo_quan_ly}] ${tt.ma_thu_tuc}: có căn cứ miễn/giảm "${mgCuaTt[0].loai_mien}" (${mgCuaTt[0].so_hieu} Đ.${mgCuaTt[0].dieu}) — chuẩn bị chứng từ chứng minh mục đích.`,
        );
      } else {
        hanhDongUuTien.push(
          `[${tt.bo_quan_ly}] Thực hiện ${tt.ma_thu_tuc} (${tt.loai_nghia_vu}, ${tt.thoi_diem_kiem_tra}) tại ${tt.co_quan_thuc_hien}.`,
        );
      }
    }
  }
  if (csRes?.can_kiem_cas || dsCas.length > 0) {
    hanhDongUuTien.push(
      dsCas.length > 0
        ? `Kiểm hóa chất CAS: đã đối chiếu ${dsCas.length} chất đầu vào (${casKiemTra.reduce((s, c) => s + c.tong, 0)} dòng khớp trong Phụ lục NĐ 24/2026 & NĐ 26/2026).`
        : `Lưu ý hóa chất CAS: ${csRes.ly_do_kiem_cas}`,
    );
  }
  if (pvtmKhop.length > 0) {
    hanhDongUuTien.push(
      `Phòng vệ thương mại: có ${pvtmKhop.length} vụ việc PVTM hiệu lực liên quan (${pvtmKhop.map((v) => `${v.loai_bien_phap}:${v.so_hieu}`).join(', ')}) — siết chứng minh xuất xứ không lẩn tránh.`,
    );
  }
  if (nx.giaTri && xuatXuFtaRes?.hiep_dinh?.length > 0) {
    hanhDongUuTien.push(
      `Xuất xứ ưu đãi (${nx.giaTri.ten_nuoc}): đối chiếu ${xuatXuFtaRes.hiep_dinh.map((h) => `${h.ma_fta} (C/O ${h.mau_co})`).join(', ')} và quy tắc PSR tương ứng.`,
    );
  }
  if (shttRes?.bat_buoc_nhan_phu_tieng_viet_luu_thong) {
    hanhDongUuTien.push(
      `Ghi nhãn & SHTT: kiểm tra nhãn gốc khi thông quan và BẮT BUỘC bổ sung nhãn phụ tiếng Việt trước khi đưa ra lưu thông (${shttRes.can_cu_nhan_phu}).`,
    );
  } else if (shttRes && !shttRes.bat_buoc_nhan_phu_tieng_viet_luu_thong) {
    hanhDongUuTien.push(
      `Nhãn phụ tiếng Việt: thuộc diện xem xét miễn/không áp dụng theo ${shttRes.mien_nhan_phu_khop.map((x) => `${x.ma_mien} (${x.so_hieu || x.id_dieu || shttRes.van_ban_nhan || '37/2026/NĐ-CP'})`).join(', ')}.`,
    );
  }

  let hauKiemRes = null;
  if (cheDoHauKiem) {
    const ngayKtMoc = ngayKiemTra || homNay();
    const qdKtstq = traQuyDinhKtstqVaAeo(
      {
        tai_ngay: taiNgay || ngayKtMoc,
        ngay_kiem_tra: ngayKtMoc,
        muc_dich_nhap: mucDichRaw,
        loai_hinh_to_khai: loaiHinh,
        co_thu_tuc_chuyen_nganh: thuTucKhop.length > 0,
        co_fta: (xuatXuFtaRes?.tong_hiep_dinh || 0) > 0,
        co_pvtm: pvtmKhop.length > 0,
        co_mien_giam: mienGiamKhop.length > 0,
        la_doanh_nghiep_aeo: laDoanhNghiepAeo,
      },
      ktstqAeo || {},
    );
    const vanBanDoiTrangThaiSauToKhai = [];
    if (store?.byKhoa) {
      const seenVb = new Set();
      for (const sh of soHieuLienQuanSet) {
        if (seenVb.has(sh)) continue;
        seenVb.add(sh);
        const hlTaiNgay = taiNgay ? traHieuLuc(store, sh, { tai_ngay: taiNgay }) : null;
        const hlKiem = traHieuLuc(store, sh, { tai_ngay: ngayKtMoc });
        if (!hlKiem?.tim_thay) continue;
        const ttLucMo = hlTaiNgay?.tim_thay ? hlTaiNgay.tinh_trang_tai_ngay : null;
        const ttLucKiem = hlKiem.tinh_trang_tai_ngay || hlKiem.tinh_trang;
        const thayBoi = hlKiem.chuoi_quan_he?.thay_the_boi_chuoi?.map((s) => s.van_ban_moi).filter(Boolean) || [];
        if ((ttLucMo && ttLucMo !== ttLucKiem) || ttLucKiem === 'HET_HIEU_LUC') {
          vanBanDoiTrangThaiSauToKhai.push({
            so_hieu: hlKiem.so_hieu || sh,
            tinh_trang_luc_to_khai: ttLucMo,
            tinh_trang_luc_hau_kiem: ttLucKiem,
            het_hieu_luc_tu: hlKiem.het_hieu_luc_tu || null,
            bi_thay_the_boi: thayBoi,
          });
        }
      }
    }
    hauKiemRes = {
      ...qdKtstq,
      ngay_to_khai: taiNgay || ngayKtMoc,
      ngay_kiem_tra: ngayKtMoc,
      van_ban_chinh_sach_doi_trang_thai_sau_to_khai: vanBanDoiTrangThaiSauToKhai,
    };
    hanhDongUuTien.push(
      `Hậu kiểm KTSTQ (5 năm): ${qdKtstq.trang_thai_thoi_hieu}${laDoanhNghiepAeo ? ' Doanh nghiệp ưu tiên AEO được miễn KTSTQ tại trụ sở cơ quan hải quan (trừ dấu hiệu vi phạm).' : ' Rà soát tự khai bổ sung trong 60 ngày kể từ ngày thông quan để được miễn phạt.'}`,
    );
  }

  const payloadKhongVan = {
    chuan_ho_so: CHUAN_HO_SO_TUAN_THU,
    phien_ban_luoc_do: LUOC_DO_PHIEN_BAN,
    lop_du_lieu: LOP_DU_LIEU.LUAT,
    trang_thai: 'HOAN_THANH',
    ngay_lap: taiNgay || homNay(),
    ...(taiNgay ? { tai_ngay: taiNgay } : {}),
    thong_tin_lo_hang: {
      ma_hs: maHs,
      nuoc_xuat_xu: nx.giaTri ? { ma_iso2: nx.giaTri.ma_iso2, ten_nuoc: nx.giaTri.ten_nuoc } : null,
      muc_dich_nhap: mucDichRaw,
      loai_hinh_to_khai: loaiHinh,
      phuong_thuc_van_tai: phuongThuc,
      ma_cas_da_kiem: dsCas,
      ten_hang_chuan_da_phan_loai: input?.ten_hang_chuan_da_phan_loai ? String(input.ten_hang_chuan_da_phan_loai).trim() : null,
      ...(attpCongDung.cong_dung_goc ? { cong_dung: attpCongDung.cong_dung_goc, muc_dich_suy_luan_tu_cong_dung: Boolean(mucDichSuyLuanTuCongDung) } : {}),
      ...(cheDoHauKiem ? { che_do_hau_kiem: true, la_doanh_nghiep_aeo: laDoanhNghiepAeo } : {}),
    },
    ranh_gioi: RANH_GIOI_HS_DA_BIET,
    bo_ho_so: {
      tom_tat_quyet_dinh: {
        trang_thai_thong_quan: trangThaiThongQuan,
        co_yeu_to_cam: coYeuToCam,
        so_thu_tuc_chuyen_nganh: thuTucKhop.length,
        so_diem_mien_giam_khop: mienGiamKhop.length,
        co_canh_bao_cua_khau_phu: Boolean(bienGioiRes?.canh_bao_cua_khau_phu),
        co_rui_ro_pvtm: pvtmKhop.length > 0,
        so_hiep_dinh_fta: xuatXuFtaRes?.tong_hiep_dinh || 0,
        bat_buoc_nhan_phu_tieng_viet: Boolean(shttRes?.bat_buoc_nhan_phu_tieng_viet_luu_thong),
        so_bien_dong_gan_day: thayDoiHs?.ket_qua?.length || 0,
        ...(hauKiemRes ? {
          con_trong_thoi_hieu_ktstq_5_nam: hauKiemRes.con_trong_thoi_hieu_ktstq_5_nam,
          het_han_luu_ho_so_5_nam: hauKiemRes.het_han_luu_ho_so_5_nam,
        } : {}),
        hanh_dong_uu_tien: hanhDongUuTien,
      },
      kiem_tra_chuyen_nganh_va_hoa_chat: {
        can_kiem_cas: Boolean(csRes?.can_kiem_cas || dsCas.length > 0),
        ly_do_kiem_cas: csRes?.ly_do_kiem_cas || null,
        van_ban_cam: vanBanCam,
        tong_van_ban_chinh_sach_hieu_luc: dangApDung.length,
        van_ban_cat_giam: csRes?.nhom_theo_trang_thai?.cat_giam || [],
        thu_tuc_chuyen_nganh: thuTucKhop,
        cas_kiem_tra: casKiemTra,
      },
      mien_giam_va_buoc_lam: {
        kha_nang_mien_giam: khaNangMienGiam,
        canh_bao_ma_loai_hinh_chung:
          Boolean(!mucDichRaw && loaiHinh && MA_LOAI_HINH_CHUNG.has(loaiHinh))
            ? `Mã loại hình chung "${loaiHinh}" KHÔNG tự động kích hoạt miễn giảm KTCN/cửa khẩu/nhãn phụ; hãy truyền rõ "muc_dich_nhap" nếu thuộc trường hợp đặc thù.`
            : null,
        danh_sach_mien_giam_khop: mienGiamKhop,
        mien_giam_tham_khao_khac: mienGiamThamKhaoKhac.slice(0, 8),
        ...(csRes?.mien_tru_theo_cong_dung
          ? { mien_tru_theo_cong_dung: csRes.mien_tru_theo_cong_dung }
          : (attpCongDung.cong_dung_goc && thuTucKhop.some((t) => t.loai_nghia_vu === 'ATTP')
              ? { mien_tru_theo_cong_dung: attpCongDung }
              : {})),
      },
      xuat_xu_fta_va_phong_ve_thuong_mai: {
        xuat_xu_fta: xuatXuFtaRes,
        phong_ve_thuong_mai: pvtmKhop,
        vu_viec_pvtm_nuoc_khac_de_tham_chieu: pvtmKhacNuoc.length,
      },
      cua_khau_va_van_chuyen_hai_quan: bienGioiRes,
      so_huu_tri_tue_va_ghi_nhan_tieng_viet: shttRes,
      che_tai_va_thay_doi_gan_day: {
        che_tai_tham_chieu: cheTaiThamChieu,
        sap_het_hieu_luc_30_ngay: sapHetLienQuan,
        bien_dong_tu_bang_thay_doi: thayDoiHs?.ket_qua || [],
      },
      ...(hauKiemRes ? { hau_kiem_sau_thong_quan_va_luu_ho_so: hauKiemRes } : {}),
    },
    ghi_nguon: GHI_NGUON_CC_BY,
    mien_tru: MIEN_TRU_PHAP_LY,
  };

  kiemTraRanhGioiVaPii(payloadKhongVan, 'ho_so_tuan_thu');

  return {
    ...payloadKhongVan,
    van: tinhVanTay(payloadKhongVan),
  };
}

/** Định dạng Markdown ngắn gọn cho kết quả `lapHoSoTuanThu`. */
export function dinhDangHoSoTuanThuMarkdown(res) {
  if (!res) return '';
  if (res.trang_thai === 'CHUYEN_HUONG_HS_CODE_API') {
    return [
      `## Chuyển hướng sang hs-code-api (0% trùng lặp)`,
      `- **Lý do:** ${res.loi}`,
      `- **Hệ thống đích:** \`${res.chuyen_huong?.he_thong}\` (\`${res.chuyen_huong?.giao_thuc}\`)`,
      `---\n${res.ghi_nguon}\n${res.mien_tru}`,
    ].join('\n');
  }
  if (res.loi) {
    return `## Lỗi lập hồ sơ tuân thủ\n- ${res.loi}\n---\n${res.ghi_nguon}\n${res.mien_tru}`;
  }
  const hs = res.thong_tin_lo_hang?.ma_hs;
  const tt = res.bo_ho_so?.tom_tat_quyet_dinh || {};
  const kt = res.bo_ho_so?.kiem_tra_chuyen_nganh_va_hoa_chat || {};
  const mg = res.bo_ho_so?.mien_giam_va_buoc_lam || {};
  const bg = res.bo_ho_so?.cua_khau_va_van_chuyen_hai_quan || {};
  const shtt = res.bo_ho_so?.so_huu_tri_tue_va_ghi_nhan_tieng_viet || {};
  const fta = res.bo_ho_so?.xuat_xu_fta_va_phong_ve_thuong_mai || {};

  const lines = [
    `## Bộ hồ sơ tuân thủ lô hàng — HS \`${hs}\`${res.tai_ngay ? ` (tại ngày ${res.tai_ngay})` : ''}`,
    `- **Trạng thái thông quan:** \`${tt.trang_thai_thong_quan}\``,
    `- **Xuất xứ / Mục đích / Loại hình / Vận tải:** ${res.thong_tin_lo_hang?.nuoc_xuat_xu?.ten_nuoc || 'Không rõ'} · ${res.thong_tin_lo_hang?.muc_dich_nhap || '—'} · ${res.thong_tin_lo_hang?.loai_hinh_to_khai || '—'} · ${res.thong_tin_lo_hang?.phuong_thuc_van_tai || '—'}`,
    '',
    '### 1. Hành động ưu tiên',
    ...(tt.hanh_dong_uu_tien || []).map((h, i) => `${i + 1}. ${h}`),
    '',
    `### 2. Kiểm tra chuyên ngành (${(kt.thu_tuc_chuyen_nganh || []).length} thủ tục) & Miễn giảm (${(mg.danh_sach_mien_giam_khop || []).length} điểm khớp)`,
  ];
  for (const p of kt.thu_tuc_chuyen_nganh || []) {
    lines.push(`- \`${p.ma_thu_tuc}\` (${p.bo_quan_ly} · ${p.loai_nghia_vu}): ${p.ten_thu_tuc}`);
  }
  if (mg.canh_bao_ma_loai_hinh_chung) {
    lines.push(`- **Lưu ý:** ${mg.canh_bao_ma_loai_hinh_chung}`);
  }
  lines.push('', `### 3. Xuất xứ FTA (${fta.xuat_xu_fta?.tong_hiep_dinh || 0} FTA) & PVTM (${(fta.phong_ve_thuong_mai || []).length} vụ)`);
  if (bg) {
    lines.push(
      `### 4. Cửa khẩu & Vận chuyển`,
      `- Thuộc Phụ lục 31/2026: ${bg.thuoc_phu_luc_31_2026 ? 'Có' : 'Không'} · Miễn cửa khẩu bắt buộc: ${bg.duoc_mien_cua_khau_bat_buoc ? 'Có' : 'Không'} · Chế độ gợi ý: \`${bg.che_do_van_chuyen_goi_y?.ma_che_do || '—'}\``,
    );
    if (bg.canh_bao_cua_khau_phu) lines.push(`- **Cảnh báo cửa khẩu:** ${bg.canh_bao_cua_khau_phu}`);
  }
  if (shtt) {
    lines.push(
      `### 5. SHTT & Ghi nhãn tiếng Việt`,
      `- Nhãn gốc thông quan: ${shtt.bat_buoc_nhan_goc_thong_quan ? 'Bắt buộc' : 'Được miễn'} · Nhãn phụ tiếng Việt: ${shtt.bat_buoc_nhan_phu_tieng_viet_luu_thong ? 'Bắt buộc trước lưu thông' : 'Thuộc diện miễn'}`,
    );
  }
  const hk = res.bo_ho_so?.hau_kiem_sau_thong_quan_va_luu_ho_so;
  if (hk) {
    lines.push(
      `### 6. Hậu kiểm sau thông quan (KTSTQ 5 năm) & AEO`,
      `- Thời hiệu: ${hk.trang_thai_thoi_hieu} · Doanh nghiệp ưu tiên AEO: ${hk.che_do_doanh_nghiep_uu_tien_aeo?.la_doanh_nghiep_aeo ? 'Có' : 'Không'}`,
      `- Nhóm chứng từ lưu 5 năm (${(hk.checklist_chung_tu_luu_5_nam || []).length} nhóm): ${(hk.checklist_chung_tu_luu_5_nam || []).map((n) => n.ma_nhom).join(', ')}`,
    );
  }
  lines.push(`- **Vân tay SHA-256:** \`${res.van}\``, `---\n${res.ghi_nguon}\n${res.mien_tru}`);
  return lines.join('\n');
}
