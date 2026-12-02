// Kiểm thử toàn diện Đồ thị Pháp lý Lưỡng Thời Gian (do-thi-plhq@1) & Cỗ Máy Thời Gian KTSTQ (hop-nhat-tai-ngay@1).
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { dungDoThi, homNay, khoa, napSo, ROOT } from '../lib/registry.mjs';
import { dungChiMuc, dungChiMucTheoMa } from '../lib/danh-muc.mjs';
import { docDieuKhoanDayDu, dungDieuKhoan } from '../lib/dieu-khoan-dist.mjs';
import {
  BAC_CHUNG_CU,
  CHUAN_DO_THI,
  dungDoThiPlhq,
  kiemTraDoThiPlhq,
  LOAI_CANH_DO_THI,
  LOAI_DINH_DO_THI,
  locCanhHieuLucTaiNgay,
  timLangGiengDoThi,
  trichDanChieuDieuTuNoiDung,
} from '../lib/do-thi-plhq.mjs';
import {
  CHUAN_HOP_NHAT_TAI_NGAY,
  chuanHoaTaiNgay,
  locLichSuDieuTaiNgay,
  MUC_DO_TAI_TAO_DIEU,
  taiTaoDieuKhoanTaiNgay,
  tinhTinhTrangTaiNgay,
} from '../lib/hieu-luc-theo-ngay.mjs';
import { dungPhongVeThuongMai } from '../lib/phong-ve-thuong-mai.mjs';
import {
  kiemTraSuaDoiDieu,
  napSuaDoiDieu,
  rutTrichDanThayThe,
  timTieuMucKhoanNguon,
} from '../lib/sua-doi-dieu.mjs';
import { dungThuTucChuyenNganh } from '../lib/thu-tuc-chuyen-nganh.mjs';
import { idDieuKhoan, LOP_DU_LIEU, tinhVanTay } from '../lib/van-tay.mjs';
import { dungWikiDist } from '../lib/wiki-dist.mjs';
import { dungXuatXuFta } from '../lib/xuat-xu-fta.mjs';
import { chayTrichAnhXaSuaDoi } from '../trich-anh-xa-sua-doi.mjs';

let pass = 0;
let fail = 0;
function check(name, cond, detail = '') {
  if (cond) {
    pass += 1;
    console.log(`PASS [${pass + fail}] ${name}`);
  } else {
    fail += 1;
    console.log(`FAIL [${pass + fail}] ${name} ${detail}`);
  }
}

const today = homNay();
const so = napSo(ROOT);
const { nguoc } = dungDoThi(so);
const vbRichByKhoa = new Map();
for (const d of so.vanBan) {
  vbRichByKhoa.set(khoa(d.so_hieu), {
    ...d,
    quan_he_nguoc: nguoc.get(khoa(d.so_hieu)) || {},
  });
}

const { fullBySlug } = docDieuKhoanDayDu(ROOT);
const jsonlClauseById = new Map();
for (const [slug, items] of fullBySlug.entries()) {
  for (const c of items) {
    jsonlClauseById.set(idDieuKhoan(slug, c.dieu, c.khoan, c.diem), c);
  }
}

// ============================================================================
// NHÓM A — ÁNH XẠ SỬA ĐỔI ĐIỀU (data/sua-doi-dieu/*.json) & GHIM TRÍCH ĐOẠN
// ============================================================================
const napSd = napSuaDoiDieu(ROOT);
const ktSd = kiemTraSuaDoiDieu(so, ROOT);

// 1
check(
  'napSuaDoiDieu & kiemTraSuaDoiDieu: 0 lỗi, mở rộng >= 95 tệp và >= 1.800 cạnh tác động chuẩn hóa',
  ktSd.loi.length === 0 && napSd.tep >= 95 && ktSd.soTacDong >= 1800,
  JSON.stringify({ loi: ktSd.loi.slice(0, 3), tep: napSd.tep, soTacDong: ktSd.soTacDong }),
);

// 2
let allCanonicalKeysOk = true;
let badCanonicalDetail = '';
for (const rec of napSd.banGhi) {
  for (const t of rec.tac_dong) {
    const hasSlugDich = typeof t.slug_dich === 'string' && t.slug_dich.length > 0;
    const hasIdNguon = typeof t.id_dieu_nguon === 'string' && t.id_dieu_nguon.startsWith(`vb:${rec.slug_nguon}:d:`);
    const okIdDich = t.dieu_dich == null
      ? t.id_dieu_dich === null
      : (typeof t.id_dieu_dich === 'string' && t.id_dieu_dich.startsWith(`vb:${t.slug_dich}:d:`));
    if (!hasSlugDich || !hasIdNguon || !okIdDich) {
      allCanonicalKeysOk = false;
      badCanonicalDetail = JSON.stringify({ file: rec._file, t });
      break;
    }
  }
  if (!allCanonicalKeysOk) break;
}
check(
  '100% bản ghi tac_dong trong data/sua-doi-dieu/*.json có đủ slug_dich, id_dieu_nguon và id_dieu_dich chuẩn',
  allCanonicalKeysOk,
  badCanonicalDetail,
);

// 3
let checkedVanCount = 0;
let vanMismatch = null;
for (const rec of napSd.banGhi) {
  for (const t of rec.tac_dong) {
    if (t.van_dieu_nguon != null) {
      const src = jsonlClauseById.get(t.id_dieu_nguon);
      checkedVanCount += 1;
      if (!src || tinhVanTay(src.noi_dung) !== t.van_dieu_nguon) {
        vanMismatch = { file: rec._file, id: t.id_dieu_nguon };
        break;
      }
    }
  }
  if (vanMismatch) break;
}
check(
  '100% van_dieu_nguon khớp tuyệt đối SHA-256 nội dung điều nguồn trong .dieu.jsonl (> 1.500 cạnh)',
  vanMismatch === null && checkedVanCount >= 1500,
  JSON.stringify({ checkedVanCount, vanMismatch }),
);

// 4
let quoteCount = 0;
let quoteMismatch = null;
for (const rec of napSd.banGhi) {
  for (const t of rec.tac_dong) {
    if (t.trich_dan_thay_the !== null) {
      quoteCount += 1;
      const src = jsonlClauseById.get(t.id_dieu_nguon);
      const [s, e] = t.vi_tri_trich_dan || [-1, -1];
      if (!src || t.trich_dan_thay_the.length < 15 || src.noi_dung.slice(s, e) !== t.trich_dan_thay_the) {
        quoteMismatch = { file: rec._file, id: t.id_dieu_nguon, span: t.vi_tri_trich_dan };
        break;
      }
    }
  }
  if (quoteMismatch) break;
}
check(
  '100% trich_dan_thay_the (>= 600 đoạn) khớp từng ký tự rec.noi_dung.slice(start, end) === trich_dan_thay_the',
  quoteMismatch === null && quoteCount >= 600,
  JSON.stringify({ quoteCount, quoteMismatch }),
);

// 5
const nestedSample = '1. Khoản 3 Điều 3 sửa đổi như sau: “3. “Sợi thuốc lá” là nguyên liệu được chế biến từ lá thuốc lá.”';
const unclosedSample = '2. Điều 3 được sửa đổi như sau: “Điều 3. Quy định về nộp hồ sơ hải quan bị cắt cụt OCR không có ngoặc đóng';
const qNested = rutTrichDanThayThe(nestedSample);
const qUnclosed = rutTrichDanThayThe(unclosedSample);
check(
  'rutTrichDanThayThe bắt chuẩn ngoặc kép lồng nhau và trả null khi thiếu ngoặc đóng (không đoán mò)',
  qNested !== null
  && nestedSample.slice(qNested.vi_tri_trich_dan[0], qNested.vi_tri_trich_dan[1]) === qNested.trich_dan_thay_the
  && qNested.trich_dan_thay_the.endsWith('lá thuốc lá.')
  && qUnclosed === null,
  JSON.stringify({ qNested, qUnclosed }),
);

// 6
const sampleMergedArticle = 'Điều 3. Sửa đổi Luật X 1. Sửa đổi Điều 4 như sau: “Điều 4. Phạm vi 1. Khoản con một. 2. Khoản con hai trong ngoặc kép.”. 2. Bãi bỏ Điều 9.';
const subK1 = timTieuMucKhoanNguon(sampleMergedArticle, 1);
const subK2 = timTieuMucKhoanNguon(sampleMergedArticle, 2);
check(
  'timTieuMucKhoanNguon tách đúng khoản ngoài mà không bị đánh lừa bởi "2. " nằm bên trong ngoặc kép “...”',
  subK1.timThayKhoan
  && subK1.noi_dung_khoan.includes('2. Khoản con hai trong ngoặc kép.')
  && !subK1.noi_dung_khoan.includes('Bãi bỏ Điều 9')
  && subK2.timThayKhoan
  && subK2.noi_dung_khoan === '2. Bãi bỏ Điều 9.',
  JSON.stringify({ subK1, subK2 }),
);

// 7
const dryRes = chayTrichAnhXaSuaDoi(ROOT, { dryRun: true });
check(
  'chayTrichAnhXaSuaDoi lũy đẳng 100% giữa chế độ dryRun và dữ liệu hiện hành trên đĩa',
  dryRes.soTepDaGhi === napSd.tep && dryRes.soTacDong === ktSd.soTacDong,
  JSON.stringify({ dryRes: { tep: dryRes.soTepDaGhi, td: dryRes.soTacDong }, disk: { tep: napSd.tep, td: ktSd.soTacDong } }),
);

// ============================================================================
// NHÓM B — CỖ MÁY THỜI GIAN ĐIỀU KHOẢN KTSTQ (taiTaoDieuKhoanTaiNgay)
// ============================================================================
const dieuKhoanDist = dungDieuKhoan(so, ROOT, today);
const dkByKhoa = new Map(dieuKhoanDist.nguyen_van_nguon_a.map((v) => [khoa(v.so_hieu), v]));
const mockStore = { byKhoa: so.theoKhoa, dkNguonAByKhoa: dkByKhoa };

const timVanBanNguon = (sh) => vbRichByKhoa.get(khoa(sh)) || null;
const timDieuNguon = (sh, dieu, khoan) => {
  const slug = vbRichByKhoa.get(khoa(sh))?._slug;
  const list = (slug && fullBySlug.get(slug)) || dkByKhoa.get(khoa(sh))?.dieu_khoan || [];
  return list.find(
    (x) => String(x.dieu) === String(dieu) && String(x.khoan ?? '') === String(khoan ?? ''),
  ) || null;
};

const vb38 = vbRichByKhoa.get(khoa('38/2015/TT-BTC'));
const dk38List = dkByKhoa.get(khoa('38/2015/TT-BTC')).dieu_khoan;
const d10_38 = dk38List.find((c) => Number(c.dieu) === 10 && c.khoan == null);
const d22_38 = dk38List.find((c) => Number(c.dieu) === 22 && c.khoan == null);
const d104_38 = dk38List.find((c) => Number(c.dieu) === 104 && c.khoan == null);

// 8: 38/2015/TT-BTC Điều 10 (có trích đoạn thay thế đóng ngoặc kép tại 39/2018/TT-BTC Điều 1 khoản 4)
const tt38D10_2017 = taiTaoDieuKhoanTaiNgay({
  dieuGoc: d10_38,
  vbDich: vb38,
  timVanBanNguon,
  timDieuNguon,
  taiNgay: '2017-01-01',
  store: mockStore,
});
const tt38D10_2020 = taiTaoDieuKhoanTaiNgay({
  dieuGoc: d10_38,
  vbDich: vb38,
  timVanBanNguon,
  timDieuNguon,
  taiNgay: '2020-01-01',
  store: mockStore,
});
check(
  'taiTaoDieuKhoanTaiNgay: 38/2015/TT-BTC Điều 10 là NGUYEN_BAN_GOC tại 2017-01-01 và DA_HOP_NHAT_TRICH_DAN tại 2020-01-01',
  tt38D10_2017.chuan_tai_tao === CHUAN_HOP_NHAT_TAI_NGAY
  && tt38D10_2017.muc_do_tai_tao === 'NGUYEN_BAN_GOC'
  && tt38D10_2017.cac_tac_dong_hieu_luc.length === 0
  && tt38D10_2017.tac_dong_sau_ngay_tra_cuu.some((x) => x.van_ban_nguon === '39/2018/TT-BTC')
  && tt38D10_2020.muc_do_tai_tao === 'DA_HOP_NHAT_TRICH_DAN'
  && typeof tt38D10_2020.noi_dung_hop_nhat_trich_dan === 'string'
  && tt38D10_2020.noi_dung_hop_nhat_trich_dan.startsWith('Điều 10.'),
  JSON.stringify({ m2017: tt38D10_2017.muc_do_tai_tao, m2020: tt38D10_2020.muc_do_tai_tao }),
);

// 9: 38/2015/TT-BTC Điều 22 qua 3 mốc KTSTQ (2017-01-01, 2020-01-01, 2026-06-01)
const tt38D22_2017 = taiTaoDieuKhoanTaiNgay({
  dieuGoc: d22_38,
  vbDich: vb38,
  timVanBanNguon,
  timDieuNguon,
  taiNgay: '2017-01-01',
  store: mockStore,
});
const tt38D22_2020 = taiTaoDieuKhoanTaiNgay({
  dieuGoc: d22_38,
  vbDich: vb38,
  timVanBanNguon,
  timDieuNguon,
  taiNgay: '2020-01-01',
  store: mockStore,
});
const tt38D22_2026 = taiTaoDieuKhoanTaiNgay({
  dieuGoc: d22_38,
  vbDich: vb38,
  timVanBanNguon,
  timDieuNguon,
  taiNgay: '2026-06-01',
  store: mockStore,
});
check(
  'taiTaoDieuKhoanTaiNgay: 38/2015/TT-BTC Điều 22 phân tách đúng 39/2018 & 121/2025 tại 2017-01-01 vs 2020-01-01 vs 2026-06-01',
  tt38D22_2017.muc_do_tai_tao === 'NGUYEN_BAN_GOC'
  && tt38D22_2020.muc_do_tai_tao === 'DA_SUA_DOI_CAN_DOI_CHIEU_KHOAN'
  && tt38D22_2020.cac_tac_dong_hieu_luc.length === 1
  && tt38D22_2020.cac_tac_dong_hieu_luc[0].van_ban_nguon === '39/2018/TT-BTC'
  && tt38D22_2020.tac_dong_sau_ngay_tra_cuu.some((x) => x.van_ban_nguon === '121/2025/TT-BTC')
  && tt38D22_2020.canh_bao_ktstq.includes('KHÔNG áp hồi tố')
  && tt38D22_2026.cac_tac_dong_hieu_luc.some((x) => x.van_ban_nguon === '121/2025/TT-BTC'),
  JSON.stringify({
    m2017: tt38D22_2017.muc_do_tai_tao,
    m2020: tt38D22_2020.muc_do_tai_tao,
    hl2020: tt38D22_2020.cac_tac_dong_hieu_luc.map((x) => x.van_ban_nguon),
    sau2020: tt38D22_2020.tac_dong_sau_ngay_tra_cuu.map((x) => x.van_ban_nguon),
  }),
);

// 10: 38/2015/TT-BTC Điều 104 bị bãi bỏ bởi 86/2026/TT-BTC từ 2026-07-01
const tt38D104_before = taiTaoDieuKhoanTaiNgay({
  dieuGoc: d104_38,
  vbDich: vb38,
  timVanBanNguon,
  timDieuNguon,
  taiNgay: '2026-06-01',
  store: mockStore,
});
const tt38D104_after = taiTaoDieuKhoanTaiNgay({
  dieuGoc: d104_38,
  vbDich: vb38,
  timVanBanNguon,
  timDieuNguon,
  taiNgay: '2026-08-01',
  store: mockStore,
});
check(
  'taiTaoDieuKhoanTaiNgay: 38/2015/TT-BTC Điều 104 chuyển sang DA_BAI_BO_TOAN_DIEU sau mốc 2026-07-01',
  tt38D104_before.trang_thai_dieu_tai_ngay !== 'DA_BAI_BO'
  && tt38D104_before.tac_dong_sau_ngay_tra_cuu.some((x) => x.van_ban_nguon === '86/2026/TT-BTC')
  && tt38D104_after.muc_do_tai_tao === 'DA_BAI_BO_TOAN_DIEU'
  && tt38D104_after.trang_thai_dieu_tai_ngay === 'DA_BAI_BO',
);

// 11: Văn bản sửa đổi bị TAM_NGUNG_HIEU_LUC (46/2026/NĐ-CP thật từ sổ đăng ký)
const vb15_2018 = vbRichByKhoa.get(khoa('15/2018/NĐ-CP'));
const d4_15 = dkByKhoa.get(khoa('15/2018/NĐ-CP')).dieu_khoan[0];
const ttTamNgung = taiTaoDieuKhoanTaiNgay({
  dieuGoc: d4_15,
  vbDich: vb15_2018,
  lichSuTacDong: [
    {
      loai: 'BAI_BO',
      van_ban_nguon: '46/2026/NĐ-CP',
      slug_nguon: '46-2026-nd-cp',
      dieu_nguon: 55,
      khoan_nguon: null,
      khoan_dich: null,
      tu_ngay: '2026-01-26',
      can_cu: 'Điều 55 46/2026/NĐ-CP',
    },
  ],
  timVanBanNguon,
  timDieuNguon,
  taiNgay: '2026-06-01',
  store: mockStore,
});
check(
  'taiTaoDieuKhoanTaiNgay chặn tác động từ văn bản đang TAM_NGUNG_HIEU_LUC (46/2026/NĐ-CP), giữ nguyên NGUYEN_BAN_GOC',
  ttTamNgung.muc_do_tai_tao === 'NGUYEN_BAN_GOC'
  && ttTamNgung.trang_thai_dieu_tai_ngay === 'NGUYEN_BAN'
  && ttTamNgung.cac_tac_dong_hieu_luc.length === 0
  && ttTamNgung.tac_dong_bi_tam_ngung_hoac_chua_hl.length === 1
  && ttTamNgung.tac_dong_bi_tam_ngung_hoac_chua_hl[0].ly_do_khong_ap_dung === 'TAM_NGUNG_HIEU_LUC',
  JSON.stringify(ttTamNgung),
);

// 12: Văn bản sửa đổi CHUA_CO_HIEU_LUC (ca thật 70/2026/TT-BNNMT bãi bỏ Điều 6 01/2022/TT-BNNPTNT từ 2027-01-15 & 415/2026/NĐ-CP)
const vb01_2022 = vbRichByKhoa.get(khoa('01/2022/TT-BNNPTNT'));
const d6_01_2022 = dkByKhoa.get(khoa('01/2022/TT-BNNPTNT')).dieu_khoan.find((c) => Number(c.dieu) === 6);
const ttChuaHlNow = taiTaoDieuKhoanTaiNgay({
  dieuGoc: d6_01_2022,
  vbDich: vb01_2022,
  timVanBanNguon,
  timDieuNguon,
  taiNgay: '2026-12-01',
  store: mockStore,
});
const ttChuaHl2027 = taiTaoDieuKhoanTaiNgay({
  dieuGoc: d6_01_2022,
  vbDich: vb01_2022,
  timVanBanNguon,
  timDieuNguon,
  taiNgay: '2027-02-01',
  store: mockStore,
});
check(
  'taiTaoDieuKhoanTaiNgay chặn văn bản sửa đổi CHUA_CO_HIEU_LUC (70/2026/TT-BNNMT) tại 2026-12-01 và kích hoạt từ 2027-02-01',
  ttChuaHlNow.muc_do_tai_tao === 'NGUYEN_BAN_GOC'
  && ttChuaHlNow.tac_dong_bi_tam_ngung_hoac_chua_hl.some(
    (x) => x.van_ban_nguon === '70/2026/TT-BNNMT' && x.ly_do_khong_ap_dung === 'CHUA_CO_HIEU_LUC',
  )
  && ttChuaHl2027.muc_do_tai_tao === 'DA_BAI_BO_TOAN_DIEU',
  JSON.stringify({ now: ttChuaHlNow.muc_do_tai_tao, y2027: ttChuaHl2027.muc_do_tai_tao }),
);

// 13: Ca thật .dieu.jsonl lưu cấp Điều (khoan == null) nhưng cạnh sửa đổi ghi khoan_nguon != null:
// (a) Luật Hải quan 54/2014/QH13 Điều 22 tại 2020-01-01: lùi về vb:35-2018-qh14:d:24 rút khoản 1 + tách đồng thời 07/2022/QH15 (sau mốc) & 11/2026/QH16 (CHUA_CO_HIEU_LUC)
// (b) 40/2025/TT-BCT Điều 4 tại 2026-11-25: lùi về vb:26-2026-tt-bct:d:19 rút khoản 1 và hợp nhất DA_HOP_NHAT_TRICH_DAN
const vb54 = vbRichByKhoa.get(khoa('54/2014/QH13'));
const d22_54 = dkByKhoa.get(khoa('54/2014/QH13')).dieu_khoan.find((c) => Number(c.dieu) === 22);
const tt54D22 = taiTaoDieuKhoanTaiNgay({
  dieuGoc: d22_54,
  vbDich: vb54,
  timVanBanNguon,
  timDieuNguon,
  taiNgay: '2020-01-01',
  store: mockStore,
});
const vb40 = vbRichByKhoa.get(khoa('40/2025/TT-BCT'));
const d4_40 = dkByKhoa.get(khoa('40/2025/TT-BCT')).dieu_khoan.find((c) => Number(c.dieu) === 4);
const ttKhoanFallback = taiTaoDieuKhoanTaiNgay({
  dieuGoc: d4_40,
  vbDich: vb40,
  timVanBanNguon,
  timDieuNguon,
  taiNgay: '2026-11-25',
  store: mockStore,
});
check(
  'taiTaoDieuKhoanTaiNgay lùi về bản ghi cấp Điều (khoan == null), rút đúng tiểu mục khoản và phân 3 rổ trên Luật Hải quan 54/2014 Điều 22 & 40/2025/TT-BCT Điều 4',
  tt54D22.cac_tac_dong_hieu_luc.some((x) => x.id_dieu_nguon === 'vb:35-2018-qh14:d:24' && x.noi_dung_dieu_nguon?.startsWith('1. ') && Boolean(x.trich_dan_thay_the))
  && tt54D22.tac_dong_sau_ngay_tra_cuu.some((x) => x.van_ban_nguon === '07/2022/QH15')
  && tt54D22.tac_dong_bi_tam_ngung_hoac_chua_hl.some((x) => x.van_ban_nguon === '11/2026/QH16' && x.ly_do_khong_ap_dung === 'CHUA_CO_HIEU_LUC')
  && ttKhoanFallback.muc_do_tai_tao === 'DA_HOP_NHAT_TRICH_DAN'
  && ttKhoanFallback.cac_tac_dong_hieu_luc[0]?.id_dieu_nguon === 'vb:26-2026-tt-bct:d:19'
  && ttKhoanFallback.cac_tac_dong_hieu_luc[0]?.noi_dung_dieu_nguon?.startsWith('1. '),
  JSON.stringify({ tt54D22_muc: tt54D22.muc_do_tai_tao, tt40_muc: ttKhoanFallback.muc_do_tai_tao }),
);

// 14: Văn bản đích CHUA_CO_HIEU_LUC và HET_HIEU_LUC
const vb85 = vbRichByKhoa.get(khoa('85/2026/TT-BTC'));
const d1_85 = dkByKhoa.get(khoa('85/2026/TT-BTC')).dieu_khoan[0];
const vb14 = vbRichByKhoa.get(khoa('14/2015/TT-BTC'));
const d1_14 = { id: 'vb:14-2015-tt-btc:d:1', dieu: 1, noi_dung: 'Điều 1.' };
const ttVbChuaHl = taiTaoDieuKhoanTaiNgay({ dieuGoc: d1_85, vbDich: vb85, taiNgay: '2024-06-01', store: mockStore });
const ttVbHetHl = taiTaoDieuKhoanTaiNgay({ dieuGoc: d1_14, vbDich: vb14, taiNgay: '2026-11-25', store: mockStore });
check(
  'taiTaoDieuKhoanTaiNgay trả đúng VAN_BAN_CHUA_CO_HIEU_LUC và VAN_BAN_HET_HIEU_LUC trên tập MUC_DO_TAI_TAO_DIEU',
  MUC_DO_TAI_TAO_DIEU.length === 6
  && ttVbChuaHl.muc_do_tai_tao === 'VAN_BAN_CHUA_CO_HIEU_LUC'
  && ttVbHetHl.muc_do_tai_tao === 'VAN_BAN_HET_HIEU_LUC',
);

// 15: Từ chối ngày lịch không hợp lệ
let threwInvalidDate = false;
try {
  taiTaoDieuKhoanTaiNgay({ dieuGoc: d10_38, vbDich: vb38, taiNgay: '2026-02-30' });
} catch {
  threwInvalidDate = true;
}
check('taiTaoDieuKhoanTaiNgay ném lỗi rõ ràng khi taiNgay không tồn tại trên lịch', threwInvalidDate);

// 16: Hỗ trợ timDieuNguon trả mảng điều khoản
const ttArrayFinder = taiTaoDieuKhoanTaiNgay({
  dieuGoc: d4_40,
  vbDich: vb40,
  timVanBanNguon,
  timDieuNguon: (sh) => fullBySlug.get(vbRichByKhoa.get(khoa(sh))?._slug) || [],
  taiNgay: '2026-11-25',
});
check(
  'taiTaoDieuKhoanTaiNgay tương thích khi timDieuNguon trả về danh sách điều khoản của văn bản nguồn',
  ttArrayFinder.muc_do_tai_tao === 'DA_HOP_NHAT_TRICH_DAN'
  && ttArrayFinder.cac_tac_dong_hieu_luc[0]?.noi_dung_dieu_nguon?.startsWith('1. '),
);

// 17: Tương thích ngược các hàm hiện hữu trong hieu-luc-theo-ngay.mjs
check(
  'hieu-luc-theo-ngay.mjs giữ nguyên tương thích ngược chuanHoaTaiNgay, tinhTinhTrangTaiNgay, locLichSuDieuTaiNgay',
  chuanHoaTaiNgay('2025-05-01').giaTri === '2025-05-01'
  && tinhTinhTrangTaiNgay(vb85, '2024-06-01').tinh_trang_tai_ngay === 'CHUA_CO_HIEU_LUC'
  && locLichSuDieuTaiNgay([{ loai: 'SUA_DOI', tu_ngay: '2020-01-01' }], '2019-01-01').trang_thai_dieu === 'NGUYEN_BAN',
);

// ============================================================================
// NHÓM C — ĐỒ THỊ THUỘC TÍNH LƯỠNG THỜI GIAN (do-thi-plhq@1)
// ============================================================================
const tStartBuild = performance.now();
const doThi = dungDoThiPlhq(so, ROOT, today);
const buildMs = performance.now() - tStartBuild;
const jsonSerialized = JSON.stringify(doThi, null, 1);
const jsonSizeMb = Buffer.byteLength(jsonSerialized, 'utf8') / (1024 * 1024);

// 18
check(
  `dungDoThiPlhq dựng xong < 5 giây (${Math.round(buildMs)} ms), < 50.000 cạnh (${doThi.thong_ke.tong_canh}) và JSON < 25 MB (${jsonSizeMb.toFixed(2)} MB)`,
  buildMs < 5000 && doThi.thong_ke.tong_canh < 50_000 && jsonSizeMb < 25,
  JSON.stringify({ buildMs: Math.round(buildMs), tong_canh: doThi.thong_ke.tong_canh, jsonSizeMb: jsonSizeMb.toFixed(2) }),
);

// 19
const ktGraph = kiemTraDoThiPlhq(so, doThi);
check(
  'kiemTraDoThiPlhq đạt 0 lỗi toàn vẹn trên đồ thị thật, đúng chuẩn do-thi-plhq@1 & RUT_TU_LUAT',
  ktGraph.hopLe
  && ktGraph.loi.length === 0
  && [...ktGraph].length === 0
  && doThi.chuan_do_thi === CHUAN_DO_THI
  && doThi.lop_du_lieu === LOP_DU_LIEU.RUT_TU_LUAT,
  JSON.stringify(ktGraph.loi.slice(0, 5)),
);

// 20
const allNodeTypesPresent = LOAI_DINH_DO_THI.every((k) => (doThi.thong_ke.dinh_theo_loai[k] || 0) > 0);
const allHs4Digits = doThi.dinh.filter((v) => v.loai_dinh === 'NHOM_HS').every((v) => /^bieu:\d{4}$/.test(v.id));
check(
  'Đồ thị có đủ 8 loại đỉnh chuẩn và gom 100% đỉnh NHOM_HS ở cấp 4 chữ số bieu:<nhom4so>',
  allNodeTypesPresent && allHs4Digits,
  JSON.stringify(doThi.thong_ke.dinh_theo_loai),
);

// 21
const allTiersPresent = Object.values(BAC_CHUNG_CU).every((b) => (doThi.thong_ke.canh_theo_bac[b] || 0) > 0);
const allEdgeTypesPresent = LOAI_CANH_DO_THI.every((c) => (doThi.thong_ke.canh_theo_loai[c] || 0) > 0);
check(
  'Đồ thị có đủ 3 bậc bằng chứng ADR-0002 (BAC_1_CONG_BO, BAC_2_TAT_DINH, BAC_3_BO_TRO) và đủ 19 loại cạnh pháp lý',
  allTiersPresent && allEdgeTypesPresent,
  JSON.stringify({ bac: doThi.thong_ke.canh_theo_bac, loai: doThi.thong_ke.canh_theo_loai }),
);

// 22: Kiểm 100% cạnh DAN_CHIEU_DIEU khớp từng ký tự noi_dung.slice(start, end) === trich_dan & van_tay_nguon SHA-256
const dkClauseById = new Map();
for (const vb of dieuKhoanDist.nguyen_van_nguon_a) {
  for (const c of vb.dieu_khoan) {
    const prev = dkClauseById.get(c.id);
    if (!prev || String(c.noi_dung || '').length > String(prev.noi_dung || '').length) {
      dkClauseById.set(c.id, c);
    }
  }
}
const danChieuEdges = doThi.canh.filter((e) => e.loai_canh === 'DAN_CHIEU_DIEU');
let danChieuMismatch = null;
for (const e of danChieuEdges) {
  const src = dkClauseById.get(e.tu);
  const [s, end] = e.vi_tri_byte || [-1, -1];
  if (
    !src
    || src.noi_dung.slice(s, end) !== e.trich_dan
    || tinhVanTay(src.noi_dung) !== e.van_tay_nguon
  ) {
    danChieuMismatch = { edge: e, found: Boolean(src) };
    break;
  }
}
check(
  `100% cạnh DAN_CHIEU_DIEU (${danChieuEdges.length} cạnh) khớp tuyệt đối noi_dung.slice(start, end) === trich_dan và van_tay_nguon SHA-256`,
  danChieuEdges.length >= 1000 && danChieuMismatch === null,
  JSON.stringify(danChieuMismatch),
);

// 23: Chống nhảy qua số hiệu lạ ở giữa khi rút DAN_CHIEU_DIEU
const trapText = 'Thực hiện theo Điều 5 Thông tư số 999/1999/TT-XYZ và Nghị định số 08/2015/NĐ-CP của Chính phủ.';
const trapRefs = trichDanChieuDieuTuNoiDung(trapText, 'TEST/SELF', so);
check(
  'trichDanChieuDieuTuNoiDung không gán nhầm Điều 5 của văn bản ngoài sổ sang Nghị định 08/2015/NĐ-CP đứng sau',
  trapRefs.length === 0,
  JSON.stringify(trapRefs),
);

// 24: Kiểm lọc nửa mở [hieu_luc_tu, het_hieu_luc_tu) tại đúng biên ngày chuyển giao 2026-09-15 (14/2015/TT-BTC vs 85/2026/TT-BTC)
const edges14 = doThi.canh.filter((e) => e.tu === 'vb:14-2015-tt-btc');
const edges85 = doThi.canh.filter((e) => e.tu === 'vb:85-2026-tt-btc');
const activeBefore = locCanhHieuLucTaiNgay(doThi, '2026-09-14');
const activeExactBoundary = locCanhHieuLucTaiNgay(doThi, '2026-09-15');
check(
  'locCanhHieuLucTaiNgay tuân thủ nửa mở [hieu_luc_tu, het_hieu_luc_tu) tại biên chuyển giao 2026-09-15 (14/2015 vs 85/2026)',
  edges14.length >= 1
  && edges85.length >= 1
  && activeBefore.some((e) => e.tu === 'vb:14-2015-tt-btc')
  && !activeBefore.some((e) => e.tu === 'vb:85-2026-tt-btc')
  && !activeExactBoundary.some((e) => e.tu === 'vb:14-2015-tt-btc')
  && activeExactBoundary.some((e) => e.tu === 'vb:85-2026-tt-btc'),
);

// 25: locCanhHieuLucTaiNgay loại trừ đỉnh nguồn TAM_NGUNG_HIEU_LUC (46/2026/NĐ-CP & điều khoản con)
const rawEdgesFrom46 = doThi.canh.filter((e) => e.tu === 'vb:46-2026-nd-cp' || e.tu.startsWith('vb:46-2026-nd-cp:d:'));
const activeAt2026Jun = locCanhHieuLucTaiNgay(doThi, '2026-06-01');
const activeFrom46 = activeAt2026Jun.filter((e) => e.tu === 'vb:46-2026-nd-cp' || e.tu.startsWith('vb:46-2026-nd-cp:d:'));
check(
  'locCanhHieuLucTaiNgay chặn 100% cạnh xuất phát từ văn bản và điều khoản đang TAM_NGUNG_HIEU_LUC (46/2026/NĐ-CP)',
  rawEdgesFrom46.length >= 1 && activeFrom46.length === 0,
  JSON.stringify({ raw: rawEdgesFrom46.length, active: activeFrom46.length }),
);

// 26: timLangGiengDoThi theo taiNgay, chieu, loaiCanh trên Điều 22 TT 38/2015/TT-BTC
const nb2017 = timLangGiengDoThi(doThi, 'vb:38-2015-tt-btc:d:22', { taiNgay: '2017-01-01', chieu: 'DEN', loaiCanh: 'SUA_DOI_DIEU' });
const nb2020 = timLangGiengDoThi(doThi, 'vb:38-2015-tt-btc:d:22', { taiNgay: '2020-01-01', chieu: 'DEN', loaiCanh: 'SUA_DOI_DIEU' });
const nb2026 = timLangGiengDoThi(doThi, 'vb:38-2015-tt-btc:d:22', { taiNgay: '2026-12-01', chieu: 'DEN', loaiCanh: 'SUA_DOI_DIEU' });
check(
  'timLangGiengDoThi truy vấn đúng lịch sử cạnh SUA_DOI_DIEU vào vb:38-2015-tt-btc:d:22 tại 2017 (0) → 2020 (1) → 2026 (2)',
  nb2017.tong_canh === 0
  && nb2020.tong_canh === 1
  && nb2020.lang_gieng[0].id_dinh.startsWith('vb:39-2018-tt-btc:d:1')
  && nb2026.tong_canh === 2,
  JSON.stringify({ c2017: nb2017.tong_canh, c2020: nb2020.tong_canh, c2026: nb2026.tong_canh }),
);

// 27: timLangGiengDoThi trên nút biểu nhóm HS 4 số (CHINH_SACH_NHOM_HS & AP_BIEN_PHAP_PVTM)
const samplePvtmEdge = doThi.canh.find((e) => e.loai_canh === 'AP_BIEN_PHAP_PVTM' && e.den.startsWith('bieu:'));
const nbHs = timLangGiengDoThi(doThi, samplePvtmEdge.den, {
  chieu: 'DEN',
  loaiCanh: ['CHINH_SACH_NHOM_HS', 'AP_BIEN_PHAP_PVTM'],
});
check(
  'timLangGiengDoThi nối nút biểu 4 số bieu:<nhom4so> với cả văn bản chính sách và vụ việc PVTM',
  nbHs.tong_canh >= 1 && nbHs.lang_gieng.some((x) => x.loai_canh === 'AP_BIEN_PHAP_PVTM'),
);

// 28: timLangGiengDoThi trên đỉnh THU_TUC và FTA
const sampleThuTuc = doThi.dinh.find((v) => v.loai_dinh === 'THU_TUC');
const nbTt = timLangGiengDoThi(doThi, sampleThuTuc.id, { chieu: 'DEN' });
const nbAcfta = timLangGiengDoThi(doThi, 'fta:acfta', { chieu: 'DEN' });
check(
  'timLangGiengDoThi nối đúng đỉnh THU_TUC (QUY_DINH_THU_TUC) và fta:acfta (VAN_BAN_FTA & QUY_TAC_THAM_DINH_CO)',
  nbTt.lang_gieng.some((x) => x.loai_canh === 'QUY_DINH_THU_TUC')
  && nbAcfta.lang_gieng.some((x) => x.loai_canh === 'VAN_BAN_FTA')
  && nbAcfta.lang_gieng.some((x) => x.loai_canh === 'QUY_TAC_THAM_DINH_CO'),
);

// 29: Tái sử dụng bundles dựng sẵn đồng nhất 100% với chạy độc lập
const cm = dungChiMuc(so, ROOT, today);
const cmMa = dungChiMucTheoMa(cm);
const wiki = dungWikiDist(so, ROOT, today);
const fta = dungXuatXuFta(so, ROOT, today);
const pvtm = dungPhongVeThuongMai(so, ROOT, today);
const thuTuc = dungThuTucChuyenNganh(so, ROOT, today);
const doThiFromBundles = dungDoThiPlhq(so, ROOT, today, {
  suaDoiDieu: napSd,
  chiMucTheoMa: cmMa,
  wikiIndex: wiki.index,
  dieuKhoan: dieuKhoanDist,
  xuatXuFta: fta,
  pvtm,
  thuTuc,
});
check(
  'dungDoThiPlhq nhận bundles dựng sẵn xuất kết quả đồng nhất 100% (số đỉnh, số cạnh, thống kê) với chạy độc lập',
  JSON.stringify(doThiFromBundles.thong_ke) === JSON.stringify(doThi.thong_ke)
  && doThiFromBundles.dinh.length === doThi.dinh.length
  && doThiFromBundles.canh.length === doThi.canh.length,
);

// 30: kiemTraDoThiPlhq phát hiện đầy đủ các vi phạm lược đồ giả lập
const brokenGraph = {
  phien_ban: today,
  luoc_do_phien_ban: doThi.luoc_do_phien_ban,
  chuan_do_thi: CHUAN_DO_THI,
  lop_du_lieu: LOP_DU_LIEU.RUT_TU_LUAT,
  dinh: [
    { id: 'vb:fake-1', loai_dinh: 'DIEU_KHOAN', hieu_luc_tu: '2025-01-01', het_hieu_luc_tu: null },
    { id: 'bieu:85171300', loai_dinh: 'NHOM_HS', hieu_luc_tu: null, het_hieu_luc_tu: null },
  ],
  canh: [
    {
      id: 'e:1',
      tu: 'vb:fake-1',
      den: 'vb:khong-ton-tai',
      loai_canh: 'DAN_CHIEU_DIEU',
      bac_chung_cu: BAC_CHUNG_CU.BAC_2_TAT_DINH,
      lop_du_lieu: LOP_DU_LIEU.RUT_TU_LUAT,
      vi_tri_byte: [10, 5],
      trich_dan: 'sai',
      van_tay_nguon: 'bad-hash',
      hieu_luc_tu: '2026-05-01',
      het_hieu_luc_tu: '2025-01-01',
      phien_ban_ghi_nhan: today,
    },
  ],
};
const ktBroken = kiemTraDoThiPlhq(so, brokenGraph);
check(
  'kiemTraDoThiPlhq bắt chính xác lỗi đỉnh đích mồ côi, NHOM_HS 8 số, ngược khoảng hiệu lực và sai vi_tri_byte/SHA-256',
  !ktBroken.hopLe
  && ktBroken.loi.some((m) => m.includes('không tồn tại trong dinh[]'))
  && ktBroken.loi.some((m) => m.includes('gom ở cấp 4 chữ số'))
  && ktBroken.loi.some((m) => m.includes('trước hieu_luc_tu'))
  && ktBroken.loi.some((m) => m.includes('vi_tri_byte'))
  && ktBroken.loi.some((m) => m.includes('van_tay_nguon')),
  JSON.stringify(ktBroken.loi),
);

assert.equal(fail, 0, `Có ${fail} ca kiểm thử thất bại`);
console.log(`\nHoàn tất test-do-thi-thoi-gian: ${pass} đạt, ${fail} lỗi.`);
