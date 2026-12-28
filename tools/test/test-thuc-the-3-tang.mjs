// Kiểm thử toàn diện: Sổ 40 mã loại hình VNACCS, Trích xuất Thực thể Pháp lý ghim byte (thuc-the-plhq@1),
// kênh mở rộng BM25 (accUnigrams, numCodes) và Bộ Tìm kiếm Thực thể 3 Tầng không chập dấu tiếng Việt.
import assert from 'node:assert/strict';
import { ROOT, napSo, LUOC_DO_PHIEN_BAN } from '../lib/registry.mjs';
import { LOP_DU_LIEU, tinhVanTay } from '../lib/van-tay.mjs';
import { dungDieuKhoan } from '../lib/dieu-khoan-dist.mjs';
import { tachTokenBm25 } from '../lib/bm25-vi.mjs';
import {
  CHUAN_THUC_THE_PLHQ,
  NHOM_THUC_THE_PLHQ,
  MA_LOAI_HINH_XUAT_KHAU,
  MA_LOAI_HINH_NHAP_KHAU,
  docLoaiHinhHaiQuan,
  kiemTraLoaiHinhHaiQuan,
  dungThucThePlhq,
  kiemTraThucThePlhq,
} from '../lib/thuc-the-plhq.mjs';
import {
  TANG_TIM_KIEM,
  taoChiMucThucThe3Tang,
  timThucThe3Tang,
} from '../lib/tim-kiem-3-tang.mjs';

let pass = 0;
let fail = 0;
function check(name, cond, detail = '') {
  if (cond) {
    pass += 1;
    console.log(`PASS ${name}`);
  } else {
    fail += 1;
    console.log(`FAIL ${name} ${detail}`);
  }
}

const so = napSo(ROOT);
const lhDoc = docLoaiHinhHaiQuan(ROOT);
const dieuKhoanDist = dungDieuKhoan(so, ROOT);
const thucTheDist = dungThucThePlhq(so, ROOT, undefined, { dieuKhoanDist });
const chiMuc3Tang = taoChiMucThucThe3Tang(thucTheDist);

const byId = new Map(thucTheDist.thuc_the.map((e) => [e.id, e]));

// ============================================================================
// PHẦN 1: SỔ 40 MÃ LOẠI HÌNH HẢI QUAN VNACCS (1357/QĐ-TCHQ)
// ============================================================================

// Ca 1
check(
  '(01) registry/loai-hinh-hai-quan.yaml đọc thành công và có đúng 40 mã loại hình (16 XK + 24 NK)',
  Boolean(lhDoc)
  && Array.isArray(lhDoc.loai_hinh)
  && lhDoc.loai_hinh.length === 40
  && lhDoc.loai_hinh.filter((x) => x.chieu === 'XUAT_KHAU').length === 16
  && lhDoc.loai_hinh.filter((x) => x.chieu === 'NHAP_KHAU').length === 24,
  JSON.stringify({ total: lhDoc?.loai_hinh?.length }),
);

// Ca 2
const lhErrors = kiemTraLoaiHinhHaiQuan(so, ROOT);
check(
  '(02) kiemTraLoaiHinhHaiQuan(so, ROOT) đạt 0 lỗi — 100% số hiệu văn bản căn cứ khớp napSo(ROOT)',
  lhErrors.length === 0,
  JSON.stringify(lhErrors),
);

// Ca 3
const maSet = new Set((lhDoc?.loai_hinh || []).map((x) => x.ma));
check(
  '(03) Khớp 100% danh sách 16 mã XK và 24 mã NK theo bảng mã PDF gốc 1357/QĐ-TCHQ',
  MA_LOAI_HINH_XUAT_KHAU.every((m) => maSet.has(m))
  && MA_LOAI_HINH_NHAP_KHAU.every((m) => maSet.has(m)),
);

// Ca 4
const fakeBadLh = {
  ...lhDoc,
  loai_hinh: [
    { ...lhDoc.loai_hinh[0], van_ban_can_cu: ['9999/QĐ-FAKE'], thue_suat: 10 },
  ],
};
const badLhErrors = kiemTraLoaiHinhHaiQuan(fakeBadLh, so, ROOT);
check(
  '(04) kiemTraLoaiHinhHaiQuan bắt đúng lỗi thiếu đủ 40 mã, số hiệu giả và trường cấm hs-code-api',
  badLhErrors.some((e) => e.includes('40 mã'))
  && badLhErrors.some((e) => e.includes('9999/QĐ-FAKE'))
  && badLhErrors.some((e) => e.includes('thue_suat')),
  JSON.stringify(badLhErrors),
);

// ============================================================================
// PHẦN 2: GÓI THỰC THỂ PHÁP LÝ `thuc-the-plhq@1` & BẤT BIẾN GHIM BYTE `luatdo`
// ============================================================================

// Ca 5
check(
  '(05) Header gói chuẩn thuc-the-plhq@1, lop_du_lieu=RUT_TU_LUAT, luoc_do_phien_ban khớp registry',
  thucTheDist.chuan_thuc_the === CHUAN_THUC_THE_PLHQ
  && thucTheDist.lop_du_lieu === LOP_DU_LIEU.RUT_TU_LUAT
  && thucTheDist.luoc_do_phien_ban === LUOC_DO_PHIEN_BAN
  && thucTheDist.thong_ke.so_dieu_khoan_nguon_a_da_quet >= 12900,
  JSON.stringify(thucTheDist.thong_ke),
);

// Ca 6
const theoNhom = thucTheDist.thong_ke.theo_nhom;
check(
  '(06) Đủ cả 8 nhóm thực thể pháp lý không rỗng trong thuc-the-plhq@1',
  NHOM_THUC_THE_PLHQ.length === 8
  && NHOM_THUC_THE_PLHQ.every((n) => Number.isInteger(theoNhom[n]) && theoNhom[n] > 0)
  && theoNhom.LOAI_HINH_HAI_QUAN === 40
  && theoNhom.THU_TUC_CHUYEN_NGANH >= 25
  && theoNhom.CO_QUAN_THAM_QUYEN >= 25
  && theoNhom.BIEN_PHAP_PVTM >= 20
  && theoNhom.HOA_CHAT_CAS >= 1200,
  JSON.stringify(theoNhom),
);

// Ca 7
const distErrors = kiemTraThucThePlhq(so, ROOT, thucTheDist);
check(
  '(07) kiemTraThucThePlhq(so, ROOT, thucTheDist) đạt 0 lỗi trên toàn bộ kho thật',
  distErrors.length === 0,
  JSON.stringify(distErrors.slice(0, 5)),
);

// Ca 8: Kiểm chứng độc lập 100% điểm neo `noi_dung.slice(start, end) === khop_nguyen_van`
const clauseTextsById = new Map();
for (const vb of dieuKhoanDist.nguyen_van_nguon_a) {
  for (const c of vb.dieu_khoan) {
    if (!clauseTextsById.has(c.id)) clauseTextsById.set(c.id, []);
    clauseTextsById.get(c.id).push(c.noi_dung);
  }
}
let checkedAnchors = 0;
let anchorMismatch = null;
for (const ent of thucTheDist.thuc_the) {
  for (const neo of ent.diem_neo_dieu_khoan) {
    checkedAnchors += 1;
    const texts = clauseTextsById.get(neo.id_dieu) || [];
    const [s, e] = neo.vi_tri;
    if (
      texts.length === 0
      || !texts.every((txt) => txt.slice(s, e) === neo.khop_nguyen_van)
      || tinhVanTay(neo.khop_nguyen_van) !== neo.van_tay
    ) {
      anchorMismatch = { entId: ent.id, neo };
      break;
    }
  }
  if (anchorMismatch) break;
}
check(
  '(08) Bất biến luatdo: 100% điểm neo điều khoản khớp từng ký tự slice(start, end) === khop_nguyen_van & SHA-256',
  checkedAnchors >= 3000 && anchorMismatch === null,
  JSON.stringify({ checkedAnchors, anchorMismatch }),
);

// Ca 9: Phép thử âm tính lệch đúng 1 ký tự phải bị kiemTraThucThePlhq bắt lỗi ngay
const entCoNeo = thucTheDist.thuc_the.find((e) => e.diem_neo_dieu_khoan.length > 0);
const neoGoc = entCoNeo.diem_neo_dieu_khoan[0];
const mutatedDist = {
  ...thucTheDist,
  thuc_the: [
    {
      ...entCoNeo,
      diem_neo_dieu_khoan: [
        {
          ...neoGoc,
          vi_tri: [neoGoc.vi_tri[0] + 1, neoGoc.vi_tri[1]],
        },
      ],
    },
    ...thucTheDist.thuc_the.filter((e) => e.id !== entCoNeo.id),
  ],
};
const mutatedErrors = kiemTraThucThePlhq(so, ROOT, mutatedDist);
check(
  '(09) kiemTraThucThePlhq phát hiện tức thì khi vi_tri điểm neo bị lệch 1 ký tự',
  mutatedErrors.some((msg) => msg.includes('luatdo')),
  JSON.stringify(mutatedErrors),
);

// Ca 10: Kiểm chi tiết đại diện từng nhóm trong 8 nhóm thực thể
check(
  '(10) Nhóm 1 LOAI_HINH_HAI_QUAN: lh:e31, lh:a11, lh:a41, lh:b11, lh:g61, lh:g51 có lop_du_lieu=LUAT',
  ['lh:e31', 'lh:a11', 'lh:a41', 'lh:b11', 'lh:g61', 'lh:g51'].every(
    (id) => byId.get(id)?.nhom === 'LOAI_HINH_HAI_QUAN' && byId.get(id)?.lop_du_lieu === LOP_DU_LIEU.LUAT,
  ),
);

// Ca 11
check(
  '(11) Nhóm 2 QUY_CHUAN_TIEU_CHUAN: rút được cả QCVN (qc:qcvn-16-2023-bxd) và TCVN (tc:tcvn-...) kèm điểm neo',
  byId.get('qc:qcvn-16-2023-bxd')?.diem_neo_dieu_khoan?.length > 0
  && thucTheDist.thuc_the.some((e) => e.nhom === 'QUY_CHUAN_TIEU_CHUAN' && e.id.startsWith('tc:tcvn-')),
);

// Ca 12
const requiredCertIds = [
  'ct:cfs', 'ct:cpp', 'ct:gmp', 'ct:iso-13485',
  'ct:co-form-d', 'ct:co-form-e', 'ct:co-form-ak', 'ct:co-form-aj',
  'ct:co-form-ai', 'ct:co-form-aanz', 'ct:co-form-vk-kv', 'ct:co-form-cptpp',
  'ct:co-form-rcep', 'ct:eur-1', 'ct:rex', 'ct:co-cap-sau',
  'ct:kiem-dich-thuc-vat', 'ct:kiem-dich-dong-vat', 'ct:health-certificate', 'ct:giay-phep-nk-tu-dong',
];
check(
  '(12) Nhóm 3 CHUNG_TU_BIEU_MAU: đủ 20 chứng từ pháp lý chuẩn + hàng trăm biểu mẫu Mẫu số XX gắn văn bản',
  requiredCertIds.every((id) => byId.get(id)?.nhom === 'CHUNG_TU_BIEU_MAU')
  && byId.get('ct:cfs')?.diem_neo_dieu_khoan?.length > 0
  && byId.get('ct:iso-13485')?.diem_neo_dieu_khoan?.length > 0
  && byId.get('ct:eur-1')?.diem_neo_dieu_khoan?.length > 0
  && byId.get('ct:rex')?.diem_neo_dieu_khoan?.length > 0
  && thucTheDist.thuc_the.filter((e) => e.id.startsWith('ct:mau-so:')).length >= 500,
);

// Ca 13
check(
  '(13) Nhóm 4-8 (THU_TUC, THOI_HAN, CO_QUAN, PVTM, CAS): nối chuẩn id tt:, th:, cq:, pvtm:, cas:',
  byId.get('tt:byt-cong-bo-my-pham')?.nhom === 'THU_TUC_CHUYEN_NGANH'
  && thucTheDist.thuc_the.some((e) => e.nhom === 'THOI_HAN_LUAT_DINH' && e.id.startsWith('th:vb:') && e.diem_neo_dieu_khoan.length === 1)
  && byId.get('cq:tchq')?.nhom === 'CO_QUAN_THAM_QUYEN'
  && byId.get('cq:chq')?.nhom === 'CO_QUAN_THAM_QUYEN'
  && byId.get('pvtm:er01.ad04')?.nhom === 'BIEN_PHAP_PVTM'
  && thucTheDist.thuc_the.some((e) => e.nhom === 'HOA_CHAT_CAS' && e.id.startsWith('cas:')),
);

// ============================================================================
// PHẦN 3: KÊNH MỞ RỘNG BM25 (`accUnigrams` & `numCodes`)
// ============================================================================

// Ca 14
const tokExt = tachTokenBm25('Mẫu tờ khai E31 A11 G12 vụ AD25 theo QCVN tại Điều 15 năm 2026 về giá tính thuế hàng cấm tạm nhập');
check(
  '(14) tachTokenBm25 bổ sung accUnigrams ("mẫu", "giá", "thuế", "cấm", "tạm") và numCodes (e31, a11, g12, ad25, qcvn, code:dieu_15) mà không lọt năm 2026',
  ['mẫu', 'giá', 'thuế', 'cấm', 'tạm'].every((w) => tokExt.accUnigrams.includes(w))
  && ['e31', 'a11', 'g12', 'ad25', 'qcvn', 'code:dieu_15'].every((c) => tokExt.numCodes.includes(c))
  && !tokExt.numCodes.includes('2026')
  && !tokExt.unigrams.includes('2026'),
  JSON.stringify({ accUnigrams: tokExt.accUnigrams, numCodes: tokExt.numCodes }),
);

// ============================================================================
// PHẦN 4: BỘ TÌM KIẾM 3 TẦNG KHÔNG CHẬP DẤU TIẾNG VIỆT (`tim-kiem-3-tang.mjs`)
// ============================================================================

// Ca 15: Tầng 1 khớp mã loại hình E31
const qE31 = timThucThe3Tang(chiMuc3Tang, 'e31');
check(
  '(15) Tầng 1 (KHOP_CHINH_XAC_NFC): truy vấn "e31" khớp chính xác lh:e31',
  qE31.tang_khop === TANG_TIM_KIEM.KHOP_CHINH_XAC_NFC
  && qE31.ung_vien.length === 1
  && qE31.ung_vien[0].id === 'lh:e31'
  && qE31.da_nghia === false,
  JSON.stringify(qE31),
);

// Ca 16: Tầng 1 khớp số hiệu văn bản căn cứ "1357/qđ-tchq"
const q1357 = timThucThe3Tang(chiMuc3Tang, '1357/qđ-tchq');
check(
  '(16) Tầng 1 (KHOP_CHINH_XAC_NFC): truy vấn "1357/qđ-tchq" trả đủ 40 thực thể loại hình hải quan',
  q1357.tang_khop === TANG_TIM_KIEM.KHOP_CHINH_XAC_NFC
  && q1357.ung_vien.length === 40
  && q1357.da_nghia === true,
  JSON.stringify({ tang: q1357.tang_khop, len: q1357.ung_vien.length }),
);

// Ca 17: Tầng 1 chuẩn hóa NFD -> NFC
const nfdMauE = 'mẫu E'.normalize('NFD');
const qMauENfd = timThucThe3Tang(chiMuc3Tang, nfdMauE);
check(
  '(17) Tầng 1 chuẩn hóa chuỗi NFD sang NFC ("mẫu E") khớp đúng ct:co-form-e',
  qMauENfd.tang_khop === TANG_TIM_KIEM.KHOP_CHINH_XAC_NFC
  && qMauENfd.ung_vien[0]?.id === 'ct:co-form-e',
  JSON.stringify(qMauENfd),
);

// Ca 18: Phân biệt "Form E" / "mẫu E" vs "màu E" (không chập dấu tiếng Việt!)
const qFormE = timThucThe3Tang(chiMuc3Tang, 'Form E');
const qMauE = timThucThe3Tang(chiMuc3Tang, 'mẫu E');
const qMauSacE = timThucThe3Tang(chiMuc3Tang, 'màu E');
check(
  '(18) Chống chập dấu: "Form E" và "mẫu E" khớp ct:co-form-e ở Tầng 1, còn "màu E" KHÔNG khớp nhầm ct:co-form-e ở bất kỳ tầng nào',
  qFormE.tang_khop === TANG_TIM_KIEM.KHOP_CHINH_XAC_NFC
  && qFormE.ung_vien[0]?.id === 'ct:co-form-e'
  && qMauE.tang_khop === TANG_TIM_KIEM.KHOP_CHINH_XAC_NFC
  && qMauE.ung_vien[0]?.id === 'ct:co-form-e'
  && qMauSacE.tang_khop !== TANG_TIM_KIEM.KHOP_CHINH_XAC_NFC
  && qMauSacE.tang_khop !== TANG_TIM_KIEM.KHOP_KHONG_DAU_DA_UNG_VIEN
  && !qMauSacE.ung_vien.some((u) => u.id === 'ct:co-form-e'),
  JSON.stringify({ qMauSacE }),
);

// Ca 19: Phân biệt "gia công" vs "giá công"
const qGiaCong = timThucThe3Tang(chiMuc3Tang, 'gia công');
const qGiaCongSaiDau = timThucThe3Tang(chiMuc3Tang, 'giá công');
check(
  '(19) Chống chập dấu: "gia công" khớp thực thể gia công (lh:e21, lh:e52) ở Tầng 1, còn "giá công" KHÔNG khớp nhầm thực thể gia công',
  qGiaCong.tang_khop === TANG_TIM_KIEM.KHOP_CHINH_XAC_NFC
  && qGiaCong.ung_vien.some((u) => u.id === 'lh:e21')
  && qGiaCong.ung_vien.some((u) => u.id === 'lh:e52')
  && !qGiaCongSaiDau.ung_vien.some((u) => u.nhom === 'LOAI_HINH_HAI_QUAN' && u.thuoc_tinh?.nhom_nghiep_vu === 'GIA_CONG'),
  JSON.stringify({ giaCongLen: qGiaCong.ung_vien.length, saiDau: qGiaCongSaiDau.ung_vien.map((x) => x.id) }),
);

// Ca 20: Phân biệt "cấp sau" vs "cập sau"
const qCapSau = timThucThe3Tang(chiMuc3Tang, 'cấp sau');
const qCapSauSaiDau = timThucThe3Tang(chiMuc3Tang, 'cập sau');
check(
  '(20) Chống chập dấu: "cấp sau" khớp ct:co-cap-sau ở Tầng 1, còn "cập sau" KHÔNG khớp nhầm ct:co-cap-sau',
  qCapSau.tang_khop === TANG_TIM_KIEM.KHOP_CHINH_XAC_NFC
  && qCapSau.ung_vien[0]?.id === 'ct:co-cap-sau'
  && !qCapSauSaiDau.ung_vien.some((u) => u.id === 'ct:co-cap-sau'),
  JSON.stringify({ qCapSauSaiDau }),
);

// Ca 21: Tầng 2 không dấu đơn ứng viên ("mau e", "cap sau")
const qMauEKhongDau = timThucThe3Tang(chiMuc3Tang, 'mau e');
const qCapSauKhongDau = timThucThe3Tang(chiMuc3Tang, 'cap sau');
check(
  '(21) Tầng 2 (KHOP_KHONG_DAU_DA_UNG_VIEN): truy vấn gõ không dấu "mau e" và "cap sau" tìm đúng thực thể qua khóa không dấu',
  qMauEKhongDau.tang_khop === TANG_TIM_KIEM.KHOP_KHONG_DAU_DA_UNG_VIEN
  && qMauEKhongDau.ung_vien.some((u) => u.id === 'ct:co-form-e')
  && qCapSauKhongDau.tang_khop === TANG_TIM_KIEM.KHOP_KHONG_DAU_DA_UNG_VIEN
  && qCapSauKhongDau.ung_vien.some((u) => u.id === 'ct:co-cap-sau'),
);

// Ca 22: Tầng 2 trùng khóa không dấu trên kho thật ("kho ngoai quan", "kiem dich", "gia cong") trả ĐẦY ĐỦ MỌI ứng viên (kể cả khi truyền limit: 1)
const qKhoNgoaiQuan = timThucThe3Tang(chiMuc3Tang, 'kho ngoai quan', { limit: 1 });
const qKiemDich = timThucThe3Tang(chiMuc3Tang, 'kiem dich', { limit: 1 });
const qGiaCongKhongDau = timThucThe3Tang(chiMuc3Tang, 'gia cong', { limit: 1 });
check(
  '(22) Tầng 2 trùng khóa không dấu trên kho thật: trả ĐẦY ĐỦ MỌI ứng viên (C11+C12, kiểm dịch TV+ĐV, E21+E52) và bật da_nghia=true bất chấp limit=1',
  qKhoNgoaiQuan.tang_khop === TANG_TIM_KIEM.KHOP_KHONG_DAU_DA_UNG_VIEN
  && qKhoNgoaiQuan.da_nghia === true
  && qKhoNgoaiQuan.ung_vien.some((u) => u.id === 'lh:c11')
  && qKhoNgoaiQuan.ung_vien.some((u) => u.id === 'lh:c12')
  && qKiemDich.tang_khop === TANG_TIM_KIEM.KHOP_KHONG_DAU_DA_UNG_VIEN
  && qKiemDich.da_nghia === true
  && qKiemDich.ung_vien.some((u) => u.id === 'ct:kiem-dich-thuc-vat')
  && qKiemDich.ung_vien.some((u) => u.id === 'ct:kiem-dich-dong-vat')
  && qGiaCongKhongDau.tang_khop === TANG_TIM_KIEM.KHOP_KHONG_DAU_DA_UNG_VIEN
  && qGiaCongKhongDau.da_nghia === true
  && qGiaCongKhongDau.ung_vien.length >= 2,
  JSON.stringify({
    knq: qKhoNgoaiQuan.ung_vien.map((x) => x.id),
    kd: qKiemDich.ung_vien.map((x) => x.id),
    gc: qGiaCongKhongDau.ung_vien.map((x) => x.id),
  }),
);

// Ca 23: Tình huống đối chứng cặp tối thiểu khác nghĩa trùng khóa không dấu ("hàng mẫu" vs "hàng màu", "kho hàng" vs "khổ hàng")
const capDoiChungChiMuc = taoChiMucThucThe3Tang([
  {
    id: 'ct:test-hang-mau',
    nhom: 'CHUNG_TU_BIEU_MAU',
    lop_du_lieu: LOP_DU_LIEU.RUT_TU_LUAT,
    ma: 'HANG_MAU',
    ten: 'Hàng mẫu phi mậu dịch',
    tu_khoa_dong_nghia: ['hàng mẫu', 'kho hàng'],
    van_ban_can_cu: [],
    diem_neo_dieu_khoan: [],
    thuoc_tinh: {},
  },
  {
    id: 'ct:test-hang-mau-sac',
    nhom: 'CHUNG_TU_BIEU_MAU',
    lop_du_lieu: LOP_DU_LIEU.RUT_TU_LUAT,
    ma: 'HANG_MAU_SAC',
    ten: 'Hàng màu nhuộm công nghiệp',
    tu_khoa_dong_nghia: ['hàng màu', 'khổ hàng'],
    van_ban_can_cu: [],
    diem_neo_dieu_khoan: [],
    thuoc_tinh: {},
  },
]);
const rCoDau1 = timThucThe3Tang(capDoiChungChiMuc, 'hàng mẫu');
const rCoDau2 = timThucThe3Tang(capDoiChungChiMuc, 'hàng màu');
const rKhongDau = timThucThe3Tang(capDoiChungChiMuc, 'hang mau', { limit: 1 });
const rThanhNgangVsCoDau = timThucThe3Tang(capDoiChungChiMuc, 'kho hang', { limit: 1 });
check(
  '(23) Đối chứng cặp tối thiểu trùng khóa không dấu: có dấu tách riêng ở Tầng 1, không dấu ("hang mau" & "kho hang") trả đủ cả 2 thực thể ở Tầng 2',
  rCoDau1.tang_khop === TANG_TIM_KIEM.KHOP_CHINH_XAC_NFC
  && rCoDau1.ung_vien.length === 1
  && rCoDau1.ung_vien[0].id === 'ct:test-hang-mau'
  && rCoDau2.tang_khop === TANG_TIM_KIEM.KHOP_CHINH_XAC_NFC
  && rCoDau2.ung_vien.length === 1
  && rCoDau2.ung_vien[0].id === 'ct:test-hang-mau-sac'
  && rKhongDau.tang_khop === TANG_TIM_KIEM.KHOP_KHONG_DAU_DA_UNG_VIEN
  && rKhongDau.da_nghia === true
  && rKhongDau.ung_vien.length === 2
  && rThanhNgangVsCoDau.tang_khop === TANG_TIM_KIEM.KHOP_KHONG_DAU_DA_UNG_VIEN
  && rThanhNgangVsCoDau.da_nghia === true
  && rThanhNgangVsCoDau.ung_vien.length === 2,
);

// Ca 24: Cụm từ không dấu nằm trong câu truy vấn dài ở Tầng 2
const qCumKhongDau = timThucThe3Tang(chiMuc3Tang, 'ho so can nop cho kiem dich nhap khau');
check(
  '(24) Tầng 2 bắt cụm từ không dấu đa ứng viên ("kiem dich") bên trong câu truy vấn không dấu dài',
  qCumKhongDau.tang_khop === TANG_TIM_KIEM.KHOP_KHONG_DAU_DA_UNG_VIEN
  && qCumKhongDau.ung_vien.some((u) => u.id === 'ct:kiem-dich-thuc-vat')
  && qCumKhongDau.ung_vien.some((u) => u.id === 'ct:kiem-dich-dong-vat'),
);

// Ca 25: Tầng 3 (BM25_HAI_KENH) cho truy vấn mô tả tự do dài về thủ tục chuyên ngành
const qBm25MyPham = timThucThe3Tang(
  chiMuc3Tang,
  'Thủ tục tiếp nhận số phiếu công bố đối với sản phẩm mỹ phẩm nhập khẩu qua một cửa quốc gia',
);
check(
  '(25) Tầng 3 (BM25_HAI_KENH): mô tả tự do dài truy hồi đúng thủ tục BYT-CONG-BO-MY-PHAM lên đầu',
  qBm25MyPham.tang_khop === TANG_TIM_KIEM.BM25_HAI_KENH
  && qBm25MyPham.ung_vien[0]?.id === 'tt:byt-cong-bo-my-pham',
  JSON.stringify({ tang: qBm25MyPham.tang_khop, top3: qBm25MyPham.ung_vien.slice(0, 3).map((x) => x.id) }),
);

// Ca 26: Tầng 3 (BM25_HAI_KENH) cho truy vấn mô tả tự do dài về biện pháp phòng vệ thương mại
const qBm25Pvtm = timThucThe3Tang(
  chiMuc3Tang,
  'Áp dụng thuế chống bán phá giá đối với thép phủ màu tôn màu xuất xứ Hàn Quốc và Trung Quốc',
);
check(
  '(26) Tầng 3 (BM25_HAI_KENH): mô tả tự do dài về thép phủ màu / tôn màu truy hồi đúng vụ việc pvtm:er01.ad04',
  qBm25Pvtm.tang_khop === TANG_TIM_KIEM.BM25_HAI_KENH
  && qBm25Pvtm.ung_vien[0]?.id === 'pvtm:er01.ad04',
  JSON.stringify({ tang: qBm25Pvtm.tang_khop, top3: qBm25Pvtm.ung_vien.slice(0, 3).map((x) => x.id) }),
);

// Ca 27: Tra cứu chính xác QCVN và mã CAS ở Tầng 1
const sampleCas = thucTheDist.thuc_the.find((e) => e.nhom === 'HOA_CHAT_CAS');
const qQcvn = timThucThe3Tang(chiMuc3Tang, 'QCVN 16:2023/BXD');
const qCas = timThucThe3Tang(chiMuc3Tang, sampleCas.ma);
check(
  '(27) Tầng 1 khớp chính xác mã quy chuẩn QCVN 16:2023/BXD và mã hóa chất CAS',
  qQcvn.tang_khop === TANG_TIM_KIEM.KHOP_CHINH_XAC_NFC
  && qQcvn.ung_vien[0]?.id === 'qc:qcvn-16-2023-bxd'
  && qCas.tang_khop === TANG_TIM_KIEM.KHOP_CHINH_XAC_NFC
  && qCas.ung_vien[0]?.id === sampleCas.id,
);

// Ca 28: Lọc theo nhóm thực thể (`opts.nhom`) và xử lý truy vấn rỗng / ngoài phạm vi
const qFilterNhom = timThucThe3Tang(chiMuc3Tang, 'gia cong', { nhom: 'LOAI_HINH_HAI_QUAN' });
const qRong = timThucThe3Tang(chiMuc3Tang, '   ');
const qNgoaiPhamVi = timThucThe3Tang(chiMuc3Tang, 'ly hôn đơn phương chia tài sản vợ chồng');
check(
  '(28) Bộ lọc opts.nhom giới hạn đúng nhóm thực thể; truy vấn rỗng và ngoài phạm vi trả KHONG_TIM_THAY',
  qFilterNhom.ung_vien.length >= 2
  && qFilterNhom.ung_vien.every((u) => u.nhom === 'LOAI_HINH_HAI_QUAN')
  && qRong.tang_khop === TANG_TIM_KIEM.KHONG_TIM_THAY
  && qRong.ung_vien.length === 0
  && qNgoaiPhamVi.tang_khop === TANG_TIM_KIEM.KHONG_TIM_THAY
  && qNgoaiPhamVi.ung_vien.length === 0,
  JSON.stringify({ oos: qNgoaiPhamVi }),
);

// Ca 29: Câu truy vấn kết hợp thực thể ghim Tầng 1 + bổ sung BM25 Tầng 3
const qKetHop = timThucThe3Tang(chiMuc3Tang, 'Mở tờ khai E31 có phải nộp C/O Form E bản gốc không?');
check(
  '(29) Truy vấn câu tự nhiên chứa mã thực thể bắt đồng thời lh:e31 và ct:co-form-e',
  qKetHop.ung_vien.some((u) => u.id === 'lh:e31')
  && qKetHop.ung_vien.some((u) => u.id === 'ct:co-form-e'),
  JSON.stringify(qKetHop.ung_vien.map((u) => u.id)),
);

// Ca 30: Đo tốc độ truy vấn 3 tầng trung bình và cực đại (< 5ms trên toàn bộ 3.300+ thực thể thật)
const tapTruyVanDoTocDo = [
  'e31',
  'A11',
  '1357/QĐ-TCHQ',
  'Form E',
  'mẫu E',
  'màu E',
  'gia công',
  'giá công',
  'cấp sau',
  'cập sau',
  'kho ngoai quan',
  'kiem dich',
  'QCVN 16:2023/BXD',
  sampleCas.ma,
  'Thủ tục tiếp nhận phiếu công bố sản phẩm mỹ phẩm nhập khẩu qua một cửa quốc gia',
  'Áp dụng thuế chống bán phá giá đối với thép phủ màu tôn màu từ Hàn Quốc và Trung Quốc',
  'Doanh nghiệp có vốn đầu tư nước ngoài thực hiện quyền nhập khẩu hàng hóa để bán trực tiếp',
  'thu tuc tam nhap may moc thiet bi thi cong du an co thoi han',
];
// Làm nóng JIT & ổn định bộ nhớ trước khi đo
for (let w = 0; w < 3; w += 1) {
  for (const q of tapTruyVanDoTocDo) timThucThe3Tang(chiMuc3Tang, q);
}

const latencies = [];
for (let round = 0; round < 5; round += 1) {
  for (const q of tapTruyVanDoTocDo) {
    const tStart = performance.now();
    timThucThe3Tang(chiMuc3Tang, q);
    latencies.push(performance.now() - tStart);
  }
}
const sortedLat = [...latencies].sort((a, b) => a - b);
const avgMs = latencies.reduce((a, b) => a + b, 0) / latencies.length;
const p95Ms = sortedLat[Math.floor(sortedLat.length * 0.95)];
const maxMs = sortedLat[sortedLat.length - 1];
check(
  `(30) Tốc độ truy vấn 3 tầng đạt SLA < 5ms (avg=${avgMs.toFixed(3)}ms, p95=${p95Ms.toFixed(3)}ms, max=${maxMs.toFixed(3)}ms trên ${thucTheDist.thong_ke.tong_thuc_the} thực thể)`,
  avgMs < 5 && p95Ms < 5,
  JSON.stringify({ avgMs, p95Ms, maxMs }),
);

// ============================================================================
// PHẦN 5: HỒI QUY VÒNG KIỂM TOÁN (CHỐNG NHIỄM CAS NGẮN, BIÊN TỪ THỜI HẠN, DẤU CÂU CUỐI)
// ============================================================================

// Ca 31: Chặn nhiễm công thức hóa học / nguyên tố ngắn thuần chữ (BaO -> "bao", CO -> "co", Clo, Ba, Ca, Na)
const qBaoLau = timThucThe3Tang(chiMuc3Tang, 'Thời hạn nộp tờ khai hải quan là bao lâu?');
const qBaoBi = timThucThe3Tang(chiMuc3Tang, 'Nhập khẩu bao bì nhựa để đóng gói hàng xuất khẩu');
const qCo = timThucThe3Tang(chiMuc3Tang, 'CO');
const qCloTran = timThucThe3Tang(chiMuc3Tang, 'clo');
const qHoaChatClo = timThucThe3Tang(chiMuc3Tang, 'hóa chất clo');
const qCongThucBaO = timThucThe3Tang(chiMuc3Tang, 'công thức BaO');
const qH2so4 = timThucThe3Tang(chiMuc3Tang, 'H2SO4');
check(
  '(31) Chặn nhiễm CAS ngắn: "bao lâu"/"bao bì" không dính BaO (cas:1304-28-5); "CO" ra ct:co (không ra Cacbon monoxit); "hóa chất clo", "công thức BaO", "H2SO4" vẫn khớp chuẩn',
  !qBaoLau.ung_vien.some((u) => u.id === 'cas:1304-28-5' || u.nhom === 'HOA_CHAT_CAS')
  && !qBaoBi.ung_vien.some((u) => u.id === 'cas:1304-28-5' || u.nhom === 'HOA_CHAT_CAS')
  && qCo.tang_khop === TANG_TIM_KIEM.KHOP_CHINH_XAC_NFC
  && qCo.ung_vien[0]?.id === 'ct:co'
  && !qCo.ung_vien.some((u) => u.id === 'cas:630-08-0')
  && !qCloTran.ung_vien.some((u) => u.id === 'cas:7782-50-5')
  && qHoaChatClo.tang_khop === TANG_TIM_KIEM.KHOP_CHINH_XAC_NFC
  && qHoaChatClo.ung_vien[0]?.id === 'cas:7782-50-5'
  && qCongThucBaO.tang_khop === TANG_TIM_KIEM.KHOP_CHINH_XAC_NFC
  && qCongThucBaO.ung_vien[0]?.id === 'cas:1304-28-5'
  && qH2so4.tang_khop === TANG_TIM_KIEM.KHOP_CHINH_XAC_NFC
  && qH2so4.ung_vien.some((u) => u.id === 'cas:7664-93-9'),
  JSON.stringify({
    baoLau: qBaoLau.ung_vien.map((x) => x.id),
    co: qCo.ung_vien.map((x) => x.id),
    cloTran: qCloTran.ung_vien.map((x) => x.id),
  }),
);

// Ca 32: Không cắt xuyên qua dấu nối tên miền / mã lô ("cfs.gov.vn", "LOT-E31-99") và không ghim g===1 chữ thuần vào HOA_CHAT_CAS
const qDomainCfs = timThucThe3Tang(chiMuc3Tang, 'Tra cứu hồ sơ tại cổng cfs.gov.vn.');
const qLotE31 = timThucThe3Tang(chiMuc3Tang, 'Kiểm tra lô hàng ký hiệu LOT-E31-99 tại kho.');
const fakeCasWordIdx = taoChiMucThucThe3Tang([
  {
    id: 'cas:9999-99-9',
    nhom: 'HOA_CHAT_CAS',
    lop_du_lieu: LOP_DU_LIEU.LUAT,
    ma: '9999-99-9',
    ten: '9999-99-9 — Chất thử nghiệm',
    khoa_chinh_xac_nfc: ['argon'],
    khoa_khong_dau: ['argon'],
    tu_khoa_dong_nghia: [],
    van_ban_can_cu: [],
    diem_neo_dieu_khoan: [],
    thuoc_tinh: {},
  },
]);
const qNoCasPin = timThucThe3Tang(fakeCasWordIdx, 'Bình khí argon công nghiệp nhập khẩu');
check(
  '(32) Không khớp xuyên qua tên miền "cfs.gov.vn" sang ct:cfs, mã lô "LOT-E31-99" sang lh:e31, và không ghim g===1 chữ thuần vào HOA_CHAT_CAS',
  !qDomainCfs.ung_vien.some((u) => u.id === 'ct:cfs')
  && !qLotE31.ung_vien.some((u) => u.id === 'lh:e31')
  && qNoCasPin.tang_khop !== TANG_TIM_KIEM.KHOP_CHINH_XAC_NFC,
  JSON.stringify({
    domain: qDomainCfs.ung_vien.map((x) => x.id),
    lot: qLotE31.ung_vien.map((x) => x.id),
    noCasPin: qNoCasPin.tang_khop,
  }),
);

// Ca 33: Kiểm chứng 100% THOI_HAN_LUAT_DINH không cắt đôi âm tiết (gồm Điều 20 khoản 1b 38/2015/TT-BTC)
let midWordCut = null;
for (const ent of thucTheDist.thuc_the) {
  if (ent.nhom !== 'THOI_HAN_LUAT_DINH') continue;
  for (const neo of ent.diem_neo_dieu_khoan) {
    const texts = clauseTextsById.get(neo.id_dieu) || [];
    const [s, e] = neo.vi_tri;
    for (const txt of texts) {
      if ((s > 0 && /[\p{L}\p{N}]/u.test(txt[s - 1])) || (e < txt.length && /[\p{L}\p{N}]/u.test(txt[e]))) {
        midWordCut = { id: ent.id, neo };
        break;
      }
    }
    if (midWordCut) break;
  }
  if (midWordCut) break;
}
const thD20 = thucTheDist.thuc_the.find(
  (e) => e.nhom === 'THOI_HAN_LUAT_DINH' && e.thuoc_tinh?.id_dieu === 'vb:38-2015-tt-btc:d:20:k:1:dm:b',
);
check(
  '(33) 100% điểm neo THOI_HAN_LUAT_DINH trên kho thật cắt đúng ranh giới từ; Điều 20 khoản 1b 38/2015/TT-BTC giữ trọn chữ "kiểm tra sau thông quan"',
  midWordCut === null
  && Boolean(thD20)
  && thD20.diem_neo_dieu_khoan[0]?.khop_nguyen_van.endsWith('kiểm tra sau thông quan'),
  JSON.stringify({ midWordCut, d20: thD20?.diem_neo_dieu_khoan?.[0]?.khop_nguyen_van }),
);

// Ca 34: Chặn bắt nhầm "ngày tuổi", "ngày sử dụng", "giờ/ngày" và bắt lỗi cắt ngang từ trong kiemTraThucThePlhq
const fakeDkTrap = {
  nguyen_van_nguon_a: [
    {
      so_hieu: '38/2015/TT-BTC',
      slug: '38-2015-tt-btc',
      dieu_khoan: [
        {
          id: 'vb:38-2015-tt-btc:d:999',
          dieu: 999,
          noi_dung: 'Gà giống nhập khẩu không quá 03 ngày tuổi, sử dụng trong vòng 07 ngày sử dụng và vận hành không quá 08 giờ/ngày.',
        },
      ],
    },
  ],
};
const trapDist = dungThucThePlhq(so, ROOT, undefined, { dieuKhoanDist: fakeDkTrap });
const trapThCount = trapDist.thuc_the.filter((e) => e.nhom === 'THOI_HAN_LUAT_DINH').length;
const neoThThat = thD20.diem_neo_dieu_khoan[0];
const txtD20 = clauseTextsById.get(neoThThat.id_dieu)[0];
const cutEnd = neoThThat.vi_tri[1] - 2; // cắt cụt chữ "quan" -> "qu"
const cutSlice = txtD20.slice(neoThThat.vi_tri[0], cutEnd);
const cutThDist = {
  ...thucTheDist,
  thuc_the: [
    {
      ...thD20,
      diem_neo_dieu_khoan: [
        {
          ...neoThThat,
          vi_tri: [neoThThat.vi_tri[0], cutEnd],
          khop_nguyen_van: cutSlice,
          van_tay: tinhVanTay(cutSlice),
        },
      ],
    },
    ...thucTheDist.thuc_the.filter((e) => e.id !== thD20.id),
  ],
};
const cutThErrs = kiemTraThucThePlhq(so, ROOT, cutThDist);
check(
  '(34) RE_THOI_HAN không bắt nhầm "ngày tuổi"/"ngày sử dụng"/"giờ/ngày" (0 hit giả) và kiemTraThucThePlhq báo lỗi khi cắt đôi âm tiết',
  trapThCount === 0 && cutThErrs.some((msg) => msg.includes('cắt ngang âm tiết')),
  JSON.stringify({ trapThCount, cutThErrs }),
);

// Ca 35: Dấu chấm / hai chấm cuối câu tự nhiên vẫn bắt chuẩn Tầng 1 mà không hỏng EUR.1 hay QCVN 16:2023/BXD
const qCauE31Cham = timThucThe3Tang(chiMuc3Tang, 'Mở tờ khai E31.');
const qCauCfsCham = timThucThe3Tang(chiMuc3Tang, 'Phải nộp CFS.');
const qCauEur1Cham = timThucThe3Tang(chiMuc3Tang, 'Nộp chứng từ EUR.1.');
const qCauQcvnHaiCham = timThucThe3Tang(chiMuc3Tang, 'Áp dụng QCVN 16:2023/BXD:');
check(
  '(35) Gọt dấu chấm / hai chấm rìa câu tự nhiên: "Mở tờ khai E31.", "Phải nộp CFS.", "EUR.1.", "QCVN 16:2023/BXD:" đều khớp chuẩn Tầng 1',
  qCauE31Cham.tang_khop === TANG_TIM_KIEM.KHOP_CHINH_XAC_NFC
  && qCauE31Cham.ung_vien.some((u) => u.id === 'lh:e31')
  && qCauCfsCham.tang_khop === TANG_TIM_KIEM.KHOP_CHINH_XAC_NFC
  && qCauCfsCham.ung_vien.some((u) => u.id === 'ct:cfs')
  && qCauEur1Cham.tang_khop === TANG_TIM_KIEM.KHOP_CHINH_XAC_NFC
  && qCauEur1Cham.ung_vien.some((u) => u.id === 'ct:eur-1')
  && qCauQcvnHaiCham.tang_khop === TANG_TIM_KIEM.KHOP_CHINH_XAC_NFC
  && qCauQcvnHaiCham.ung_vien[0]?.id === 'qc:qcvn-16-2023-bxd',
);

const qQcvn01 = timThucThe3Tang(chiMuc3Tang, 'QCVN 1:2023/BKHCN');
check(
  '(36) Ưu tiên thực thể khớp đúng ma/id (QCVN 16:2023/BXD, QCVN 1:2023/BKHCN) lên trước thực thể chỉ dẫn chiếu van_ban_can_cu',
  qQcvn.ung_vien[0]?.id === 'qc:qcvn-16-2023-bxd'
  && (!byId.has('qc:qcvn-1-2023-bkhcn') || qQcvn01.ung_vien[0]?.id === 'qc:qcvn-1-2023-bkhcn'),
  JSON.stringify({ qcvn16Top: qQcvn.ung_vien[0]?.id, qcvn01Top: qQcvn01.ung_vien[0]?.id }),
);

assert.equal(fail, 0, `Có ${fail} ca kiểm thử thất bại`);
console.log(`\nHoàn tất test-thuc-the-3-tang: ${pass} đạt, ${fail} lỗi (tổng thực thể=${thucTheDist.thong_ke.tong_thuc_the}, điểm neo=${checkedAnchors}, avg=${avgMs.toFixed(3)}ms, max=${maxMs.toFixed(3)}ms).`);
