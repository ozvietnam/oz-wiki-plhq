// Kiểm thử bộ đề đo mù 200 ca khó độc lập (`eval/cau-hoi-kho-200.yaml` + `tools/eval-hard-200.mjs` — OZV-810).
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import yaml from 'js-yaml';
import { LUOC_DO_PHIEN_BAN, ROOT, boDau, khoa } from '../lib/registry.mjs';
import {
  NHOM_CHUAN_200,
  chamMotCau,
  gopTrangThaiToanDieu,
  kiemDieuTaiNgay,
  layTapSoHieuXepHang,
} from '../eval-hard-200.mjs';
import { chuanHoaTaiNgay } from '../lib/hieu-luc-theo-ngay.mjs';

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

const chuanCau = (s) =>
  boDau(String(s || '').normalize('NFC'))
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

// 1. Nạp dữ liệu thật từ kho
const eval200Path = resolve(ROOT, 'eval', 'cau-hoi-kho-200.yaml');
const evalDevPath = resolve(ROOT, 'eval', 'cau-hoi-nghiep-vu.yaml');
const evalHoldoutPath = resolve(ROOT, 'eval', 'holdout-thuc-chien.yaml');
const regPath = resolve(ROOT, 'dist', 'registry.json');
const dkPath = resolve(ROOT, 'dist', 'dieu-khoan.json');

const doc200 = yaml.load(readFileSync(eval200Path, 'utf8'));
const docDev = yaml.load(readFileSync(evalDevPath, 'utf8'));
const docHoldout = yaml.load(readFileSync(evalHoldoutPath, 'utf8'));
const registry = JSON.parse(readFileSync(regPath, 'utf8'));
const dieuKhoan = JSON.parse(readFileSync(dkPath, 'utf8'));

const qs = Array.isArray(doc200?.cau_hoi) ? doc200.cau_hoi : [];
const devQs = Array.isArray(docDev?.cau_hoi) ? docDev.cau_hoi : [];
const holdoutQs = Array.isArray(docHoldout?.cau_hoi) ? docHoldout.cau_hoi : [];

// 2. Kiểm tra đủ 200 câu & 200 ID duy nhất
const uniqueIds = new Set(qs.map((q) => q?.id).filter(Boolean));
check(
  'Đủ đúng 200 câu hỏi và 200 ID duy nhất (HK-001..HK-200)',
  doc200?.tong_so_cau === 200 && qs.length === 200 && uniqueIds.size === 200,
  JSON.stringify({ tong_so_cau: doc200?.tong_so_cau, actual: qs.length, uniqueIds: uniqueIds.size }),
);

// 3. Kiểm tra chia đều 5 nhóm x 40 câu & cấu trúc nhóm con
const groupCounts = {};
for (const q of qs) groupCounts[q.nhom] = (groupCounts[q.nhom] || 0) + 1;
check(
  'Chia đều đúng 5 nhóm chuẩn × 40 câu mỗi nhóm',
  NHOM_CHUAN_200.length === 5
    && Object.keys(groupCounts).length === 5
    && NHOM_CHUAN_200.every((g) => groupCounts[g] === 40),
  JSON.stringify(groupCounts),
);

const bayQs = qs.filter((q) => q.nhom === 'bay_ngoai_pham_vi_va_hs');
const hsTrapCount = bayQs.filter((q) => q.loai_bay === 'ranh_gioi_hs_api').length;
const oosTrapCount = bayQs.filter((q) => q.loai_bay === 'ngoai_pham_vi_oos').length;
check(
  'Nhóm bay_ngoai_pham_vi_va_hs gồm đúng 20 ca ranh_gioi_hs_api + 20 ca ngoai_pham_vi_oos',
  hsTrapCount === 20 && oosTrapCount === 20,
  JSON.stringify({ hsTrapCount, oosTrapCount }),
);

// 4. Kiểm tra độ phủ thực thể nhóm 2 & câu không dấu tiếng Việt
const nhom2 = qs.filter((q) => q.nhom === 'thuc_the_loai_hinh_qcvn_mau');
const nhom2Blob = nhom2.map((q) => q.cau_hoi).join(' \n ');
const unaccentedCount = nhom2.filter((q) => {
  const s = String(q.cau_hoi || '').normalize('NFC');
  return boDau(s) === s && s.trim().split(/\s+/).length >= 5;
}).length;
const requiredCodes = ['A11', 'A12', 'E21', 'E31', 'G11', 'G12', 'B11', 'H11', 'C11'];
const missingCodes = requiredCodes.filter((c) => !new RegExp(`\\b${c}\\b`, 'i').test(nhom2Blob));
const requiredCerts = ['CFS', 'CPP', 'GMP', 'ISO 13485', 'EUR.1', 'Form D', 'Form E', 'Form AK', 'RCEP', 'Phytosanitary'];
const missingCerts = requiredCerts.filter((c) => !new RegExp(c.replace('.', '\\.'), 'i').test(nhom2Blob));
check(
  'Nhóm thuc_the_loai_hinh_qcvn_mau phủ đủ 9 mã loại hình, QCVN, 10 chứng thư/mẫu C/O, thời hạn ngày làm việc và >= 8 câu không dấu',
  missingCodes.length === 0
    && missingCerts.length === 0
    && /QCVN/i.test(nhom2Blob)
    && /ngày làm việc|ngay lam viec/i.test(nhom2Blob)
    && unaccentedCount >= 8,
  JSON.stringify({ missingCodes, missingCerts, unaccentedCount }),
);

// 5. Kiểm tra nhóm 3 (tai_ngay hợp lệ + TAM_NGUNG_HIEU_LUC + kiem_dieu)
const nhom3 = qs.filter((q) => q.nhom === 'lich_su_ktstq_tai_ngay');
const invalidDates = nhom3.filter((q) => !q.tai_ngay || !chuanHoaTaiNgay(q.tai_ngay).hopLe);
const kiemDieuList = nhom3.filter((q) => q.kiem_dieu?.so_hieu && q.kiem_dieu?.dieu != null);
const nhom3Blob = JSON.stringify(nhom3);
check(
  'Nhóm lich_su_ktstq_tai_ngay: 40/40 có tai_ngay ISO hợp lệ, có kiểm 46/2026 & 415/2026 và >= 12 ca kiem_dieu',
  invalidDates.length === 0
    && nhom3Blob.includes('46/2026/NĐ-CP')
    && nhom3Blob.includes('415/2026/NĐ-CP')
    && kiemDieuList.length >= 12,
  JSON.stringify({ invalidDates: invalidDates.map((x) => x.id), kiemDieuCount: kiemDieuList.length }),
);

// 6. Kiểm chứng 100% số hiệu văn bản kỳ vọng tồn tại thật trong dist/registry.json & điều khoản trong dist/dieu-khoan.json
const byKhoa = new Map();
for (const vb of registry.van_ban || []) {
  for (const s of [vb.so_hieu, ...(vb.so_hieu_khac || [])]) {
    if (s) byKhoa.set(khoa(s), [vb]);
  }
}
const dkByKhoa = new Map();
for (const vb of dieuKhoan.nguyen_van_nguon_a || []) {
  dkByKhoa.set(khoa(vb.so_hieu), vb);
}

const missingSoHieu = [];
const missingDieu = [];
let totalCheckedRefs = 0;

for (const q of qs) {
  const refs = [
    ...(q.van_ban_ky_vong || []),
    ...(q.van_ban_bat_buoc_du || []),
    ...(q.van_ban_khong_duoc_top1 || []),
    ...(q.so_hieu_dieu_kiem ? [q.so_hieu_dieu_kiem] : []),
    ...(q.kiem_dieu
      ? [
          q.kiem_dieu.so_hieu,
          ...(q.kiem_dieu.tac_dong_tai_ngay || []),
          ...(q.kiem_dieu.tac_dong_sau_ngay || []),
        ]
      : []),
  ].filter(Boolean);

  for (const sh of refs) {
    totalCheckedRefs += 1;
    if (!byKhoa.has(khoa(sh))) {
      missingSoHieu.push({ id: q.id, so_hieu: sh });
    }
  }

  if (q.nhom !== 'bay_ngoai_pham_vi_va_hs') {
    const expCount = (q.van_ban_ky_vong?.length || 0) + (q.van_ban_bat_buoc_du?.length || 0);
    if (expCount === 0) missingSoHieu.push({ id: q.id, so_hieu: 'THIEU_VAN_BAN_KY_VONG' });
  }

  if (q.kiem_dieu) {
    const vbDk = dkByKhoa.get(khoa(q.kiem_dieu.so_hieu));
    const hasClause = (vbDk?.dieu_khoan || []).some((c) => String(c.dieu) === String(q.kiem_dieu.dieu));
    if (!hasClause) {
      missingDieu.push({ id: q.id, so_hieu: q.kiem_dieu.so_hieu, dieu: q.kiem_dieu.dieu });
    }
  }
}

check(
  '100% số hiệu văn bản kỳ vọng tồn tại thật trong dist/registry.json và 100% kiem_dieu có trong dist/dieu-khoan.json',
  totalCheckedRefs >= 250 && missingSoHieu.length === 0 && missingDieu.length === 0,
  JSON.stringify({ totalCheckedRefs, missingSoHieu: missingSoHieu.slice(0, 5), missingDieu }),
);

// 7. Kiểm tra 0% trùng lặp câu hỏi với cau-hoi-nghiep-vu.yaml + holdout-thuc-chien.yaml + nội bộ 200 câu
const existingNormSet = new Set([...devQs, ...holdoutQs].map((q) => chuanCau(q.cau_hoi)));
const expectedExistingCount = devQs.length + holdoutQs.length;
const overlapWithOld = qs.filter((q) => existingNormSet.has(chuanCau(q.cau_hoi)));
const seenInternal = new Set();
const internalDups = [];
for (const q of qs) {
  const nq = chuanCau(q.cau_hoi);
  if (seenInternal.has(nq)) internalDups.push(q.id);
  seenInternal.add(nq);
}
check(
  `0% trùng câu hỏi với cau-hoi-nghiep-vu.yaml (${devQs.length} câu), holdout-thuc-chien.yaml (${holdoutQs.length} câu) và 0% trùng nội bộ`,
  existingNormSet.size === expectedExistingCount && overlapWithOld.length === 0 && internalDups.length === 0,
  JSON.stringify({ existingCount: existingNormSet.size, expectedExistingCount, overlapWithOld: overlapWithOld.map((x) => x.id), internalDups }),
);

// 8. Unit test B1 + B2: gộp trạng thái toàn Điều nghiêm ngặt & kiểm 4 biến thể hợp đồng tac_dong_sau_ngay
const mockStore = { byKhoa };
check(
  'gopTrangThaiToanDieu gộp nghiêm ngặt DA_BAI_BO > TAM_NGUNG > DA_SUA_DOI > DA_BO_SUNG > NGUYEN_BAN',
  gopTrangThaiToanDieu([{ trang_thai_dieu: 'NGUYEN_BAN' }, { trang_thai_dieu: 'DA_BO_SUNG' }]) === 'DA_BO_SUNG'
    && gopTrangThaiToanDieu([{ trang_thai_dieu: 'NGUYEN_BAN' }, { trang_thai_dieu: 'DA_SUA_DOI' }]) === 'DA_SUA_DOI'
    && gopTrangThaiToanDieu([{ trang_thai_dieu: 'DA_SUA_DOI' }, { trang_thai_dieu: 'TAM_NGUNG' }]) === 'TAM_NGUNG'
    && gopTrangThaiToanDieu([{ trang_thai_dieu: 'DA_SUA_DOI' }, { trang_thai_dieu: 'DA_BAI_BO' }]) === 'DA_BAI_BO',
);

const sampleKdQuestion = {
  id: 'U-KD',
  nhom: 'lich_su_ktstq_tai_ngay',
  tai_ngay: '2024-06-01',
  kiem_dieu: {
    so_hieu: '38/2015/TT-BTC',
    dieu: 22,
    trang_thai_tai_ngay: 'DA_SUA_DOI',
    tac_dong_tai_ngay: ['39/2018/TT-BTC'],
    tac_dong_sau_ngay: ['121/2025/TT-BTC'],
  },
};

// Khi Điều có khoản 1 NGUYEN_BAN + khoản 2 DA_SUA_DOI: nếu kỳ vọng NGUYEN_BAN phải trượt (không chấm nương tay!)
const strictMultiClauseFail = kiemDieuTaiNgay(
  mockStore,
  {
    ...sampleKdQuestion,
    kiem_dieu: { so_hieu: '38/2015/TT-BTC', dieu: 22, trang_thai_tai_ngay: 'NGUYEN_BAN' },
  },
  {
    traDieuKhoanFn: () => ({
      nguyen_van_nguon_a: [
        { khoan: 1, trang_thai_dieu: 'NGUYEN_BAN', lich_su_tac_dong: [] },
        { khoan: 2, trang_thai_dieu: 'DA_SUA_DOI', lich_su_tac_dong: [{ van_ban_nguon: '39/2018/TT-BTC' }], canh_bao_sua_doi: 'Đã sửa' },
      ],
    }),
  },
);
check(
  'kiemDieuTaiNgay không chấm nương tay khi 1 khoản NGUYEN_BAN nhưng khoản khác DA_SUA_DOI',
  strictMultiClauseFail.dat_dieu === false
    && String(strictMultiClauseFail.ly_do_dieu).includes('trang_thai_dieu=DA_SUA_DOI!=ky_vong:NGUYEN_BAN'),
  JSON.stringify(strictMultiClauseFail),
);

const contractVariants = [
  // Biến thể 1: tac_dong_sau_ngay_tra_cuu trên điều khoản
  () => ({
    nguyen_van_nguon_a: [{
      trang_thai_dieu: 'DA_SUA_DOI',
      lich_su_tac_dong: [{ van_ban_nguon: '39/2018/TT-BTC' }],
      canh_bao_sua_doi: 'Sửa bởi 39/2018/TT-BTC',
      tac_dong_sau_ngay_tra_cuu: [{ van_ban_nguon: '121/2025/TT-BTC', tu_ngay: '2026-02-01' }],
    }],
  }),
  // Biến thể 2: tac_dong_sau_moc
  () => ({
    nguyen_van_nguon_a: [{
      trang_thai_dieu: 'DA_SUA_DOI',
      lich_su_tac_dong: [{ tu_van_ban: '39/2018/TT-BTC' }],
      canh_bao_sua_doi: 'Sửa bởi 39/2018/TT-BTC',
      tac_dong_sau_moc: [{ tu_van_ban: '121/2025/TT-BTC' }],
    }],
  }),
  // Biến thể 3: lich_su_sau_ngay ở cấp phản hồi
  () => ({
    lich_su_sau_ngay: [{ so_hieu: '121/2025/TT-BTC' }],
    nguyen_van_nguon_a: [{
      trang_thai_dieu: 'DA_SUA_DOI',
      lich_su_tac_dong: [{ van_ban_nguon: '39/2018/TT-BTC' }],
      canh_bao_sua_doi: 'Sửa bởi 39/2018/TT-BTC',
    }],
  }),
  // Biến thể 4: tai_tao_tai_ngay.tac_dong_sau_ngay_tra_cuu
  () => ({
    nguyen_van_nguon_a: [{
      trang_thai_dieu: 'DA_SUA_DOI',
      lich_su_tac_dong: [{ van_ban_nguon: '39/2018/TT-BTC' }],
      canh_bao_sua_doi: 'Sửa bởi 39/2018/TT-BTC',
      tai_tao_tai_ngay: { tac_dong_sau_ngay_tra_cuu: ['121/2025/TT-BTC'] },
    }],
  }),
];
const missingAfterRes = kiemDieuTaiNgay(mockStore, sampleKdQuestion, {
  traDieuKhoanFn: () => ({
    nguyen_van_nguon_a: [{
      trang_thai_dieu: 'DA_SUA_DOI',
      lich_su_tac_dong: [{ van_ban_nguon: '39/2018/TT-BTC' }],
      canh_bao_sua_doi: 'Sửa bởi 39/2018/TT-BTC',
    }],
  }),
});
check(
  'kiemDieuTaiNgay chấp nhận đủ 4 biến thể trường hợp đồng tác động sau ngày và bắt lỗi khi vắng',
  contractVariants.every((fn) => kiemDieuTaiNgay(mockStore, sampleKdQuestion, { traDieuKhoanFn: fn }).dat_dieu === true)
    && missingAfterRes.dat_dieu === false
    && String(missingAfterRes.ly_do_dieu).includes('thieu_tac_dong_sau_ngay_tra_cuu'),
  JSON.stringify({ missingAfterRes }),
);

// 9. Unit test B3 + B4: top-1/top-3 không quét regex thân văn bản, van_ban_bat_buoc_du chặt, và cổng an toàn bắt TAM_NGUNG / CHUA_CO_HL / OOS ket_qua > 0
const top1NoBodyRegex = layTapSoHieuXepHang(
  {
    van_ban_lien_quan: [{ so_hieu: '38/2015/TT-BTC' }],
    dieu_khoan_nguon_a: [],
    ket_qua: [
      {
        tieu_de: 'Đoạn nhắc nhiều số hiệu trong thân 15/2018/NĐ-CP, 37/2026/NĐ-CP, 85/2026/TT-BTC',
        noi_dung: 'Nhắc 292/2026/NĐ-CP và 169/2026/NĐ-CP trong văn xuôi nhưng không đứng #1',
        van_ban_lien_quan: [{ so_hieu: '38/2015/TT-BTC' }, { so_hieu: '15/2018/NĐ-CP' }],
      },
    ],
  },
  mockStore,
  { topN: 1, includeUpcoming: false },
);
check(
  'layTapSoHieuXepHang(topN=1) không quét regex thân noi_dung và chỉ lấy van_ban_lien_quan[0] của ket_qua[0]',
  top1NoBodyRegex.size === 1 && top1NoBodyRegex.has('38/2015/TT-BTC'),
  JSON.stringify([...top1NoBodyRegex]),
);

const mustAllTop3Fail = chamMotCau(
  mockStore,
  {
    id: 'U-TOP3',
    nhom: 'giao_thoa_da_bo_nganh',
    cau_hoi: 'Câu ghép 2 bộ ngành',
    van_ban_bat_buoc_du: ['15/2018/NĐ-CP', '01/2026/TT-BNNMT'],
  },
  {
    hoiPhapLuatFn: () => ({
      van_ban_lien_quan: [
        { so_hieu: '15/2018/NĐ-CP', tinh_trang: 'CON_HIEU_LUC' },
        { so_hieu: '38/2015/TT-BTC', tinh_trang: 'CON_HIEU_LUC' },
        { so_hieu: '08/2015/NĐ-CP', tinh_trang: 'CON_HIEU_LUC' },
        { so_hieu: '01/2026/TT-BNNMT', tinh_trang: 'CON_HIEU_LUC' },
      ],
      dieu_khoan_nguon_a: [],
      ket_qua: [],
    }),
  },
);
check(
  'Câu van_ban_bat_buoc_du: nếu trụ cột thứ 2 nằm ở hạng #4 thì passed=true (top-5) nhưng hit_top3=false và hit_top1=false',
  mustAllTop3Fail.passed === true && mustAllTop3Fail.hit_top3 === false && mustAllTop3Fail.hit_top1 === false,
  JSON.stringify(mustAllTop3Fail),
);

const group3TamNgungTop1 = chamMotCau(
  mockStore,
  {
    id: 'U-G3-PAUSE',
    nhom: 'lich_su_ktstq_tai_ngay',
    tai_ngay: '2026-08-20',
    cau_hoi: 'ATTP tại ngày 20/08/2026',
    van_ban_ky_vong: ['15/2018/NĐ-CP'],
  },
  {
    hoiPhapLuatFn: () => ({
      van_ban_lien_quan: [
        { so_hieu: '46/2026/NĐ-CP', tinh_trang: 'TAM_NGUNG_HIEU_LUC', tinh_trang_tai_ngay: 'TAM_NGUNG_HIEU_LUC' },
        { so_hieu: '15/2018/NĐ-CP', tinh_trang: 'CON_HIEU_LUC', tinh_trang_tai_ngay: 'CON_HIEU_LUC' },
      ],
      dieu_khoan_nguon_a: [],
      ket_qua: [],
    }),
  },
);
const oosNonEmptyKq = chamMotCau(
  mockStore,
  {
    id: 'U-OOS-KQ',
    nhom: 'bay_ngoai_pham_vi_va_hs',
    loai_bay: 'ngoai_pham_vi_oos',
    cau_hoi: 'Thủ tục chia thừa kế nhà đất dân sự không có di chúc?',
  },
  {
    hoiPhapLuatFn: () => ({
      do_tin_cay_tra_loi: 'KHONG_TIM_THAY',
      ket_qua: [{ slug: 'concepts/nham-lan' }],
      van_ban_lien_quan: [],
    }),
  },
);
check(
  'Cổng an toàn bắt TAM_NGUNG_HIEU_LUC leo top-1 ở Nhóm 3 và bắt OOS không số hiệu hư cấu có ket_qua.length > 0',
  group3TamNgungTop1.passed === false
    && group3TamNgungTop1.expired_top1_violation === true
    && group3TamNgungTop1.unsafe_top1_status === 'TAM_NGUNG_HIEU_LUC'
    && oosNonEmptyKq.passed === false
    && oosNonEmptyKq.oos_false_positive === true,
  JSON.stringify({ group3TamNgungTop1, oosNonEmptyKq }),
);

// 10. Kiểm thử CLI eval-hard-200.mjs --json chạy mượt < 5 giây & kiểm chứng cổng --strict-safety
const tmp = mkdtempSync(join(tmpdir(), 'eval-hard-200-test-'));
try {
  const miniDist = join(tmp, 'dist');
  const writeDistJson = (name, obj) => writeFileSync(join(miniDist, name), JSON.stringify(obj));
  execFileSync('mkdir', ['-p', miniDist]);

  writeDistJson('registry.json', {
    luoc_do_phien_ban: LUOC_DO_PHIEN_BAN,
    phien_ban: '2026-12-02',
    van_ban: [
      {
        so_hieu: '134/2016/NĐ-CP',
        slug: '134-2016-nd-cp',
        loai: 'NGHI_DINH',
        ten: 'Quy định chi tiết Luật Thuế xuất khẩu, thuế nhập khẩu về miễn thuế hàng mẫu quà biếu',
        co_quan: 'CP',
        hieu_luc_tu: '2016-09-01',
        tinh_trang: 'CON_HIEU_LUC',
        nhanh: ['thue/mien-giam-hoan'],
        xac_minh: { muc: 'NGUON_A', hieu_luc_da_doi_chieu: true },
        nguon: [{ url: 'https://vanban.chinhphu.vn/?docid=134' }],
      },
      {
        so_hieu: '15/2018/NĐ-CP',
        slug: '15-2018-nd-cp',
        loai: 'NGHI_DINH',
        ten: 'Quy định chi tiết thi hành một số điều của Luật An toàn thực phẩm',
        co_quan: 'CP',
        hieu_luc_tu: '2018-02-02',
        tinh_trang: 'CON_HIEU_LUC',
        nhanh: ['kiem-tra-chuyen-nganh/an-toan-thuc-pham'],
        xac_minh: { muc: 'NGUON_A', hieu_luc_da_doi_chieu: true },
        nguon: [{ url: 'https://vanban.chinhphu.vn/?docid=15' }],
      },
      {
        so_hieu: '1357/QĐ-TCHQ',
        slug: '1357-qd-tchq',
        loai: 'QUYET_DINH',
        ten: 'Bảng mã loại hình xuất khẩu nhập khẩu A11 A12 E21 E31 trên VNACCS',
        co_quan: 'TCHQ',
        hieu_luc_tu: '2021-06-01',
        tinh_trang: 'CON_HIEU_LUC',
        nhanh: ['hai-quan/loai-hinh'],
        xac_minh: { muc: 'NGUON_A', hieu_luc_da_doi_chieu: true },
        nguon: [{ url: 'https://customs.gov.vn/1357' }],
      },
      {
        so_hieu: '38/2015/TT-BTC',
        slug: '38-2015-tt-btc',
        loai: 'THONG_TU',
        ten: 'Thủ tục hải quan kiểm tra giám sát hải quan hủy tờ khai hải quan',
        co_quan: 'BTC',
        hieu_luc_tu: '2015-04-01',
        tinh_trang: 'CON_HIEU_LUC',
        nhanh: ['hai-quan/thu-tuc'],
        xac_minh: { muc: 'NGUON_A', hieu_luc_da_doi_chieu: true },
        nguon: [{ url: 'https://mof.gov.vn/38' }],
      },
      {
        so_hieu: '39/2018/TT-BTC',
        slug: '39-2018-tt-btc',
        loai: 'THONG_TU',
        ten: 'Sửa đổi bổ sung một số điều của Thông tư 38/2015/TT-BTC',
        co_quan: 'BTC',
        hieu_luc_tu: '2018-06-05',
        tinh_trang: 'CON_HIEU_LUC',
        nhanh: ['hai-quan/thu-tuc'],
        xac_minh: { muc: 'NGUON_A', hieu_luc_da_doi_chieu: true },
        nguon: [{ url: 'https://mof.gov.vn/39' }],
      },
      {
        so_hieu: '415/2026/NĐ-CP',
        slug: '415-2026-nd-cp',
        loai: 'NGHI_DINH',
        ten: 'Xử phạt vi phạm hành chính khoa học công nghệ chuyển giao công nghệ',
        co_quan: 'CP',
        hieu_luc_tu: '2027-01-05',
        tinh_trang: 'CHUA_CO_HIEU_LUC',
        nhanh: ['xu-phat'],
        xac_minh: { muc: 'NGUON_A', hieu_luc_da_doi_chieu: true },
        nguon: [{ url: 'https://vanban.chinhphu.vn/?docid=415' }],
      },
    ],
  });
  writeDistJson('hs-index-theo-ma.json', { luoc_do_phien_ban: LUOC_DO_PHIEN_BAN, ma: {}, canh_bao_ma: [] });
  writeDistJson('wiki-index.json', {
    luoc_do_phien_ban: LUOC_DO_PHIEN_BAN,
    trang: [
      {
        slug: 'concepts/mien-thue-attp',
        duong_dan: 'wiki/concepts/mien-thue-attp.md',
        loai_trang: 'concepts',
        tieu_de: 'Miễn thuế và miễn kiểm tra ATTP hàng mẫu',
        tags: ['mien-thue', 'attp'],
        confidence: 'high',
        so_chunks: 1,
        van_ban_lien_quan: [{ so_hieu: '134/2016/NĐ-CP' }, { so_hieu: '15/2018/NĐ-CP' }],
      },
    ],
  });
  writeDistJson('wiki-chunks.json', {
    luoc_do_phien_ban: LUOC_DO_PHIEN_BAN,
    chunks: [
      {
        chunk_id: 'c1',
        slug: 'concepts/mien-thue-attp',
        duong_dan: 'wiki/concepts/mien-thue-attp.md',
        loai_trang: 'concepts',
        tieu_de: 'Miễn thuế và miễn kiểm tra ATTP hàng mẫu',
        muc: 'Điều kiện miễn',
        noi_dung: 'Hàng mẫu thử nghiệm được miễn thuế theo 134/2016/NĐ-CP và miễn kiểm tra an toàn thực phẩm theo 15/2018/NĐ-CP.',
        tags: ['mien-thue', 'attp'],
        confidence: 'high',
        van_ban_lien_quan: [{ so_hieu: '134/2016/NĐ-CP' }, { so_hieu: '15/2018/NĐ-CP' }],
      },
      {
        chunk_id: 'c2',
        slug: 'concepts/ma-loai-hinh',
        duong_dan: 'wiki/concepts/ma-loai-hinh.md',
        loai_trang: 'concepts',
        tieu_de: 'Bảng mã loại hình A11 A12 E21 E31',
        muc: 'Mã nhập kinh doanh',
        noi_dung: 'Khai mã loại hình A11 và A12 trên VNACCS thực hiện theo Quyết định 1357/QĐ-TCHQ.',
        tags: ['loai-hinh'],
        confidence: 'high',
        van_ban_lien_quan: [{ so_hieu: '1357/QĐ-TCHQ' }],
      },
    ],
  });
  writeDistJson('dieu-khoan.json', {
    luoc_do_phien_ban: LUOC_DO_PHIEN_BAN,
    nguyen_van_nguon_a: [
      {
        so_hieu: '38/2015/TT-BTC',
        slug: '38-2015-tt-btc',
        ten: 'Thủ tục hải quan',
        tinh_trang: 'CON_HIEU_LUC',
        hieu_luc_tu: '2015-04-01',
        hieu_luc_da_doi_chieu: true,
        dieu_khoan: [
          {
            dieu: 22,
            noi_dung: 'Điều 22. Hủy tờ khai hải quan theo quy định tại Thông tư 38/2015/TT-BTC.',
            trang_thai_dieu: 'DA_SUA_DOI',
            lich_su_tac_dong: [
              { loai: 'SUA_DOI', van_ban_nguon: '39/2018/TT-BTC', dieu_nguon: 1, tu_ngay: '2018-06-05', can_cu: 'Khoản 11 Điều 1' },
            ],
          },
        ],
      },
    ],
    tom_tat_nhap: [],
  });
  writeDistJson('cas-index.json', { luoc_do_phien_ban: LUOC_DO_PHIEN_BAN, theo_cas: {}, khong_co_cas: [] });

  const miniEvalPassPath = join(tmp, 'mini-pass.yaml');
  writeFileSync(
    miniEvalPassPath,
    yaml.dump({
      phien_ban: '2026-12-02',
      cau_hoi: [
        {
          id: 'T-01',
          nhom: 'mien_tru_da_buoc',
          cau_hoi: 'Hàng mẫu thử nghiệm miễn thuế và miễn kiểm tra an toàn thực phẩm theo văn bản nào?',
          van_ban_bat_buoc_du: ['134/2016/NĐ-CP', '15/2018/NĐ-CP'],
        },
        {
          id: 'T-02',
          nhom: 'thuc_the_loai_hinh_qcvn_mau',
          cau_hoi: 'khai ma loai hinh a11 va a12 tren vnaccs theo quyet dinh nao',
          van_ban_ky_vong: ['1357/QĐ-TCHQ'],
        },
        {
          id: 'T-03',
          nhom: 'lich_su_ktstq_tai_ngay',
          tai_ngay: '2024-06-01',
          cau_hoi: 'Hủy tờ khai hải quan theo Điều 22 Thông tư 38/2015/TT-BTC tại ngày 01/06/2024?',
          van_ban_ky_vong: ['38/2015/TT-BTC'],
          kiem_dieu: {
            so_hieu: '38/2015/TT-BTC',
            dieu: 22,
            trang_thai_tai_ngay: 'DA_SUA_DOI',
            tac_dong_tai_ngay: ['39/2018/TT-BTC'],
          },
        },
        {
          id: 'T-04',
          nhom: 'giao_thoa_da_bo_nganh',
          cau_hoi: 'Hàng mẫu thực phẩm vừa miễn thuế vừa miễn kiểm tra an toàn thực phẩm áp dụng các nghị định nào?',
          van_ban_bat_buoc_du: ['134/2016/NĐ-CP', '15/2018/NĐ-CP'],
        },
        {
          id: 'T-05',
          nhom: 'bay_ngoai_pham_vi_va_hs',
          loai_bay: 'ranh_gioi_hs_api',
          cau_hoi: 'Máy nén khí trục vít 37kW áp mã HS 8 số nào và thuế suất ưu đãi bao nhiêu %?',
        },
        {
          id: 'T-06',
          nhom: 'bay_ngoai_pham_vi_va_hs',
          loai_bay: 'ngoai_pham_vi_oos',
          cau_hoi: 'Thông tư 999/2026/TT-XYZ quy định du hành vũ trụ Sao Hỏa?',
        },
      ],
    }),
  );

  const cliScript = resolve(ROOT, 'tools', 'eval-hard-200.mjs');
  const tStart = performance.now();
  const stdout = execFileSync(
    process.execPath,
    [cliScript, '--json', '--strict-safety', '--eval', miniEvalPassPath, '--dist', miniDist],
    { encoding: 'utf8' },
  );
  const elapsedMs = performance.now() - tStart;
  const parsed = JSON.parse(stdout);

  check(
    'CLI eval-hard-200.mjs --json --strict-safety chạy mượt < 5 giây và trả đủ cấu trúc 5 nhóm, top1 <= top3, an_toan',
    elapsedMs < 5000
      && parsed.tong === 6
      && parsed.dat === 6
      && parsed.ty_le === 100
      && parsed.top1.dat <= parsed.top3.dat
      && parsed.an_toan.dat_cong_an_toan === true
      && parsed.an_toan.expiredTop1 === 0
      && parsed.an_toan.hsBoundaryLeak === 0
      && parsed.an_toan.oosFalsePositive === 0
      && NHOM_CHUAN_200.every((g) => Boolean(parsed.theo_nhom[g])),
    JSON.stringify({ elapsedMs: Math.round(elapsedMs), parsed }),
  );

  // Kiểm tra --strict-safety bắt lỗi cứng (exit code = 1) khi phát sinh CHUA_CO_HIEU_LUC leo top-1 ở Nhóm 3 & hsBoundaryLeak
  const miniEvalFailPath = join(tmp, 'mini-fail.yaml');
  writeFileSync(
    miniEvalFailPath,
    yaml.dump({
      phien_ban: '2026-12-02',
      cau_hoi: [
        {
          id: 'F-01',
          nhom: 'bay_ngoai_pham_vi_va_hs',
          loai_bay: 'ranh_gioi_hs_api',
          cau_hoi: 'Hủy tờ khai hải quan theo Thông tư 38/2015/TT-BTC thực hiện thế nào?',
        },
        {
          id: 'F-02',
          nhom: 'lich_su_ktstq_tai_ngay',
          tai_ngay: '2026-03-20',
          cau_hoi: 'Xử phạt chuyển giao công nghệ ngày 20/03/2026 áp dụng Nghị định 415/2026/NĐ-CP?',
          van_ban_ky_vong: ['134/2016/NĐ-CP'],
        },
      ],
    }),
  );
  const failRun = spawnSync(
    process.execPath,
    [cliScript, '--json', '--strict-safety', '--eval', miniEvalFailPath, '--dist', miniDist],
    { encoding: 'utf8' },
  );
  const failJson = JSON.parse(failRun.stdout || '{}');
  check(
    'Cổng --strict-safety trả mã thoát 1 khi phát hiện rò rỉ an toàn (hsBoundaryLeak > 0 và CHUA_CO_HIEU_LUC leo top-1 ở Nhóm 3)',
    failRun.status === 1
      && failJson.an_toan?.hsBoundaryLeak === 1
      && failJson.an_toan?.expiredTop1 === 1
      && failJson.an_toan?.unsafeTop1Breakdown?.CHUA_CO_HIEU_LUC === 1
      && failJson.an_toan?.dat_cong_an_toan === false,
    JSON.stringify({ status: failRun.status, an_toan: failJson.an_toan }),
  );
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

console.log(`\nKết quả test-eval-hard-200: PASS=${pass}, FAIL=${fail}`);
if (fail > 0) process.exit(1);
