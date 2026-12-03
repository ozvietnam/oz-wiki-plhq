// Kiểm thử đơn vị & tích hợp cho Wave 39 — Động cơ Xuất xứ hàng hóa & PSR FTA (fta-psr@2).
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT, napSo, LUOC_DO_PHIEN_BAN } from '../lib/registry.mjs';
import { tinhVanTay } from '../lib/van-tay.mjs';
import { kiemTra } from '../kiem-tra.mjs';
import {
  CHUAN_FTA,
  COT_PSR,
  TIEU_CHI_PSR,
  PHIEN_BAN_HS_PSR,
  MA_QUY_TAC_CO_BAT_BUOC,
  VAI_TRO_VAN_BAN_FTA,
  docXuatXuFta,
  docBangPsr,
  kiemTraXuatXuFta,
  dungXuatXuFta,
  locXuatXuFtaTaiNgay,
  traPsrTheoMaHs,
  traQuyTacThamDinhCo,
} from '../lib/xuat-xu-fta.mjs';

let pass = 0;
let fail = 0;
const t = (name, cond, extra = '') => {
  if (cond) { pass += 1; console.log(`PASS ${name}`); }
  else { fail += 1; console.log(`FAIL ${name} ${extra}`); }
};

const HEX64 = /^[0-9a-f]{64}$/;
const tmpDirs = [];

try {
  const so = napSo(ROOT);
  const ftaDoc = docXuatXuFta(ROOT);

  // 1. Đọc & kiểm chuẩn dữ liệu thật từ registry/xuat-xu-fta.yaml (fta-psr@2, 20 FTA)
  t('docXuatXuFta: đọc registry/xuat-xu-fta.yaml hợp lệ với chuan_fta = fta-psr@2 và đủ 20 FTA',
    Boolean(ftaDoc)
    && CHUAN_FTA === 'fta-psr@2'
    && ftaDoc.chuan_fta === 'fta-psr@2'
    && Array.isArray(ftaDoc.hiep_dinh)
    && ftaDoc.hiep_dinh.length === 20
    && Array.isArray(ftaDoc.quy_tac_tham_dinh_co)
    && ftaDoc.quy_tac_tham_dinh_co.length === 8);

  const vifta = ftaDoc.hiep_dinh.find((h) => h.ma_fta === 'VIFTA');
  const evfta = ftaDoc.hiep_dinh.find((h) => h.ma_fta === 'EVFTA');
  const rcep = ftaDoc.hiep_dinh.find((h) => h.ma_fta === 'RCEP');
  const vb14 = so.vanBan.find((d) => d._slug === '14-2026-tt-bct');
  const vb41 = so.vanBan.find((d) => d._slug === '41-2022-tt-bct');
  const demDieuJsonl = (slug) => readFileSync(join(ROOT, 'data', 'dieu-khoan-day-du', `${slug}.dieu.jsonl`), 'utf8')
    .trim().split('\n').filter(Boolean).length;
  const nopBoSungRule = ftaDoc.quy_tac_tham_dinh_co.find((r) => r.ma_quy_tac === 'NOP_BO_SUNG_HOAN_THUE');
  t('VIFTA, EVFTA (14/2026 hiện hành + 11/2020 & 41/2022 lịch sử) & RCEP: khai báo đầy đủ văn bản bậc A, đủ điều khoản (32/42/35 điều) & cạnh bãi bỏ 14/2026',
    Boolean(vifta)
    && vifta.hieu_luc_tu === '2024-11-17'
    && vifta.tu_chung_nhan === true
    && vifta.mau_co.includes('Form VIFTA')
    && vifta.van_ban_xuat_xu.some((v) => v.so_hieu === '11/2024/TT-BCT' && v.vai_tro === 'QUY_TAC_XUAT_XU')
    && vifta.van_ban_xuat_xu.some((v) => v.so_hieu === '131/2024/NĐ-CP' && v.vai_tro === 'BIEU_THUE_UU_DAI')
    && evfta.van_ban_xuat_xu.some((v) => v.so_hieu === '14/2026/TT-BCT' && v.vai_tro === 'QUY_TAC_XUAT_XU' && v.lich_su !== true)
    && evfta.van_ban_xuat_xu.some((v) => v.so_hieu === '11/2020/TT-BCT' && v.lich_su === true)
    && evfta.van_ban_xuat_xu.some((v) => v.so_hieu === '41/2022/TT-BCT' && v.lich_su === true)
    && vb14?.tinh_trang === 'CON_HIEU_LUC'
    && ['11/2020/TT-BCT', '41/2022/TT-BCT'].every((sh) =>
      vb14?.quan_he?.bai_bo?.some((x) => (typeof x === 'string' ? x : x?.so_hieu) === sh))
    && rcep.van_ban_xuat_xu.some((v) => v.so_hieu === '05/2022/TT-BCT')
    && rcep.van_ban_xuat_xu.some((v) => v.so_hieu === '32/2022/TT-BCT')
    && demDieuJsonl('05-2022-tt-bct') === 32
    && demDieuJsonl('14-2026-tt-bct') === 42
    && demDieuJsonl('11-2020-tt-bct') === 42
    && demDieuJsonl('11-2024-tt-bct') === 35
    && nopBoSungRule.can_cu_dieu_khoan.some((c) => c.id_dieu === 'vb:05-2022-tt-bct:d:26')
    && nopBoSungRule.can_cu_dieu_khoan.some((c) => c.id_dieu === 'vb:14-2026-tt-bct:d:26')
    && Boolean(vb41?.quan_he?.sua_doi?.some((x) => (typeof x === 'string' ? x : x?.so_hieu) === '11/2020/TT-BCT')));

  const realErrs = kiemTraXuatXuFta(ftaDoc, so, ROOT);
  t('kiemTraXuatXuFta: dữ liệu thật (20 FTA + 8 nhóm quy tắc C/O + 15 bảng PSR) đạt 0 lỗi',
    realErrs.length === 0,
    JSON.stringify(realErrs));

  // 2. Kiểm tra bộ lọc lỗi đơn vị (hiep_dinh, quy_tac_tham_dinh_co & danh-muc/psr/*.csv)
  const baseSample = {
    chuan_fta: 'fta-psr@2',
    hiep_dinh: ftaDoc.hiep_dinh,
    quy_tac_tham_dinh_co: ftaDoc.quy_tac_tham_dinh_co,
  };

  t('kiemTraXuatXuFta: phát hiện sai chuan_fta, trùng ma_fta, vai_tro lạ, ngày sai, so_hieu thiếu',
    kiemTraXuatXuFta({ ...baseSample, chuan_fta: 'fta-psr@1' }, so, null).some((e) => e.includes('chuan_fta'))
    && kiemTraXuatXuFta({
      ...baseSample,
      hiep_dinh: [...baseSample.hiep_dinh, baseSample.hiep_dinh[0]],
    }, so, null).some((e) => e.includes('trùng ma_fta'))
    && kiemTraXuatXuFta({
      ...baseSample,
      hiep_dinh: [
        {
          ...baseSample.hiep_dinh[0],
          van_ban_xuat_xu: [{ so_hieu: '126/2022/NĐ-CP', vai_tro: 'INVALID_ROLE' }],
        },
        ...baseSample.hiep_dinh.slice(1),
      ],
    }, so, null).some((e) => e.includes('vai_tro'))
    && kiemTraXuatXuFta({
      ...baseSample,
      hiep_dinh: [{ ...baseSample.hiep_dinh[0], hieu_luc_tu: '2022-02-30' }, ...baseSample.hiep_dinh.slice(1)],
    }, so, null).some((e) => e.includes('hieu_luc_tu'))
    && kiemTraXuatXuFta({
      ...baseSample,
      hiep_dinh: [
        {
          ...baseSample.hiep_dinh[0],
          van_ban_xuat_xu: [{ so_hieu: '999/2099/TT-XYZ', vai_tro: 'QUY_TAC_XUAT_XU' }],
        },
        ...baseSample.hiep_dinh.slice(1),
      ],
    }, so, null).some((e) => e.includes('không tồn tại trong so.theoKhoa')));

  t('kiemTraXuatXuFta: chặn dẫn HET_HIEU_LUC nếu thiếu lich_su: true, cho phép khi có lich_su: true',
    kiemTraXuatXuFta({
      ...baseSample,
      hiep_dinh: [
        {
          ...baseSample.hiep_dinh[0],
          van_ban_xuat_xu: [{ so_hieu: '156/2017/NĐ-CP', vai_tro: 'BIEU_THUE_UU_DAI' }],
        },
        ...baseSample.hiep_dinh.slice(1),
      ],
    }, so, null).some((e) => e.includes('HET_HIEU_LUC'))
    && kiemTraXuatXuFta({
      ...baseSample,
      hiep_dinh: [
        {
          ...baseSample.hiep_dinh[0],
          van_ban_xuat_xu: [{ so_hieu: '156/2017/NĐ-CP', vai_tro: 'BIEU_THUE_UU_DAI', lich_su: true }],
        },
        ...baseSample.hiep_dinh.slice(1),
      ],
    }, so, null).length === 0);

  t('kiemTraXuatXuFta: chặn thiếu nhóm quy tắc C/O bắt buộc, sai id_dieu và câu trích dẫn bịa không khớp .dieu.jsonl',
    kiemTraXuatXuFta({
      ...baseSample,
      quy_tac_tham_dinh_co: baseSample.quy_tac_tham_dinh_co.slice(0, 7),
    }, so, null).some((e) => e.includes('thiếu nhóm quy tắc bắt buộc'))
    && kiemTraXuatXuFta({
      ...baseSample,
      quy_tac_tham_dinh_co: [
        {
          ...baseSample.quy_tac_tham_dinh_co[0],
          can_cu_dieu_khoan: [{ id_dieu: 'vb:12-2019-tt-bct:d:999', trich_dan_nguyen_van: 'Điều 999 không tồn tại' }],
        },
        ...baseSample.quy_tac_tham_dinh_co.slice(1),
      ],
    }, so, ROOT).some((e) => e.includes('không tồn tại trong data/dieu-khoan-day-du'))
    && kiemTraXuatXuFta({
      ...baseSample,
      quy_tac_tham_dinh_co: [
        {
          ...baseSample.quy_tac_tham_dinh_co[0],
          can_cu_dieu_khoan: [{ id_dieu: 'vb:12-2019-tt-bct:d:33', trich_dan_nguyen_van: 'Câu trích dẫn tự bịa hoàn toàn không có trong văn bản gốc' }],
        },
        ...baseSample.quy_tac_tham_dinh_co.slice(1),
      ],
    }, so, ROOT).some((e) => e.includes('không khớp nguyên văn')));

  // Kiểm thử lỗi biên cho danh-muc/psr/*.csv trên thư mục tạm
  const tmpBadPsrRoot = mkdtempSync(join(tmpdir(), 'kb-w39-bad-psr-'));
  tmpDirs.push(tmpBadPsrRoot);
  mkdirSync(join(tmpBadPsrRoot, 'danh-muc', 'psr'), { recursive: true });
  writeFileSync(
    join(tmpBadPsrRoot, 'danh-muc', 'psr', 'acfta.csv'),
    [
      COT_PSR.join(','),
      '85171200,8,INVALID_TC,RVC(40),Điện thoại,HS_2017,999/2099/TT-BCT,2020-01-01,,',
      '090111,6,CC,CC,Cà phê,HS_2017,12/2019/TT-BCT,2019-09-12,,',
      '090111,6,CC,CC,Cà phê trùng,HS_2017,12/2019/TT-BCT,2021-01-01,,',
    ].join('\n') + '\n',
    'utf8',
  );
  writeFileSync(
    join(tmpBadPsrRoot, 'danh-muc', 'psr', 'evfta.csv'),
    'ma_hs,cap_ma,thue_suat\n84,2,0%\n',
    'utf8',
  );
  const badPsrErrs = kiemTraXuatXuFta(baseSample, so, tmpBadPsrRoot);
  t('kiemTraXuatXuFta: chặn PSR CSV chứa mã 8 số, tieu_chi sai, so_hieu lạ, chồng lấn ngày và cột thuế suất',
    badPsrErrs.some((e) => e.includes('ma_hs "85171200"'))
    && badPsrErrs.some((e) => e.includes('tieu_chi "INVALID_TC"'))
    && badPsrErrs.some((e) => e.includes('999/2099/TT-BCT'))
    && badPsrErrs.some((e) => e.includes('trùng hoặc chồng lấn hiệu lực PSR'))
    && badPsrErrs.some((e) => e.includes('cột thuế suất "thue_suat"'))
    && kiemTraXuatXuFta({
      ...baseSample,
      hiep_dinh: [{ ...baseSample.hiep_dinh[0], thue_suat: '0%' }, ...baseSample.hiep_dinh.slice(1)],
    }, so, null).some((e) => e.includes('ranh giới hs-code-api')));

  // 3. Tích hợp kiemTra(mockSo, {}) vs kiemTra(so, { root: ROOT, kiemFta: true })
  const mockSo = {
    vanBan: [], loiDoc: [], cay: [], nutCay: [], coQuan: [], nguon: {}, theoKhoa: new Map(),
  };
  const mockRes = kiemTra(mockSo, {});
  const realRes = kiemTra(so, { root: ROOT, kiemFta: true, kiemChinhSachMoTa: false, kiemAnhXaAhtn: false, kiemSuaDoiDieu: false });
  t('kiemTra: bỏ qua mockSo khi không truyền root, chạy chuẩn khi truyền root + kiemFta',
    mockRes.loi.length === 0 && realRes.loi.length === 0);

  // 4. Dựng gói dist/xuat-xu-fta.json (fta-psr@2) & đối chiếu vân tay SHA-256
  const built = dungXuatXuFta(so, ROOT, '2026-12-01');
  const allValidFtas = built.hiep_dinh.every((h) =>
    h.id === `fta:${h.ma_fta.toLowerCase()}`
    && HEX64.test(h.van)
    && Array.isArray(h.van_ban)
    && h.van_ban.length > 0
    && h.van_ban.every((v) =>
      typeof v.id === 'string'
      && v.id.startsWith('vb:')
      && v.slug
      && v.tinh_trang
      && VAI_TRO_VAN_BAN_FTA.includes(v.vai_tro)));

  // Đối chiếu van_dieu thực tế từ tệp .dieu.jsonl cho điều khoản đầu tiên của mỗi nhóm quy tắc C/O
  const allValidCoRules = built.quy_tac_tham_dinh_co.length === 8
    && MA_QUY_TAC_CO_BAT_BUOC.every((m) => built.quy_tac_tham_dinh_co.some((r) => r.ma_quy_tac === m))
    && built.quy_tac_tham_dinh_co.every((r) => {
      const expectedId = `co-rule:${r.ma_quy_tac.toLowerCase().replace(/_/g, '-')}`;
      if (r.id !== expectedId || !HEX64.test(r.van)) return false;
      if (!Array.isArray(r.can_cu_dieu_khoan) || r.can_cu_dieu_khoan.length === 0) return false;
      return r.can_cu_dieu_khoan.every((cc) => {
        if (!HEX64.test(cc.van_dieu) || !cc.slug || !Number.isInteger(cc.dieu)) return false;
        const lines = readFileSync(join(ROOT, 'data', 'dieu-khoan-day-du', `${cc.slug}.dieu.jsonl`), 'utf8').trim().split('\n');
        const rec = lines.map((l) => JSON.parse(l)).find((x) => x.dieu === cc.dieu);
        return Boolean(rec) && cc.van_dieu === tinhVanTay(rec.noi_dung);
      });
    });

  const rawPsr = docBangPsr(ROOT);
  const psrCountByFta = rawPsr.reduce((acc, r) => {
    acc[r.ma_fta] = (acc[r.ma_fta] || 0) + 1;
    return acc;
  }, {});
  const allValidPsr = built.tong_dong_psr === rawPsr.length
    && built.tong_dong_psr >= 20000
    && [
      'AANZFTA', 'ACFTA', 'AHKFTA', 'AJCEP', 'AKFTA', 'ATIGA', 'CEPA-UAE',
      'CPTPP', 'EVFTA', 'RCEP', 'UKVFTA', 'VCFTA', 'VIFTA', 'VKFTA', 'VN-EAEU',
    ].every((f) => (psrCountByFta[f] || 0) >= 80)
    && (psrCountByFta.AKFTA || 0) >= 600
    && (psrCountByFta.EVFTA || 0) >= 400
    && (psrCountByFta['CEPA-UAE'] || 0) === 99
    && (psrCountByFta['VN-EAEU'] || 0) >= 5000
    && (psrCountByFta.AANZFTA || 0) >= 5000
    && (psrCountByFta.VKFTA || 0) >= 5000
    && (psrCountByFta.CPTPP || 0) >= 2500
    && (psrCountByFta.AJCEP || 0) >= 600
    && (psrCountByFta.VCFTA || 0) >= 500
    && (psrCountByFta.AHKFTA || 0) >= 300
    && (psrCountByFta.UKVFTA || 0) >= 300
    && Object.entries(built.psr_theo_ma).every(([hs, arr]) =>
      Array.isArray(arr)
      && arr.length > 0
      && arr.every((it) =>
        it.ma_hs === hs
        && (it.id === `psr:${it.ma_fta.toLowerCase()}:${hs}`
          || (it.hieu_luc_tu && it.id === `psr:${it.ma_fta.toLowerCase()}:${hs}:${it.hieu_luc_tu}`))
        && it.nut_bieu === `bieu:${hs}`
        && [2, 4, 6].includes(it.cap_ma)
        && TIEU_CHI_PSR.includes(it.tieu_chi)
        && PHIEN_BAN_HS_PSR.includes(it.phien_ban_hs)
        && HEX64.test(it.van)));

  t('dungXuatXuFta: schema fta-psr@2, 20 FTA, 8 quy tắc C/O khớp van_dieu SHA-256 & >= 20000 dòng PSR qua 15 FTA',
    built.chuan_fta === 'fta-psr@2'
    && built.lop_du_lieu === 'LUAT'
    && built.luoc_do_phien_ban === LUOC_DO_PHIEN_BAN
    && built.tong === 20
    && built.tong_quy_tac_co === 8
    && allValidFtas
    && allValidCoRules
    && allValidPsr);

  // 5. Kiểm thử traPsrTheoMaHs: ưu tiên phân cấp 6 số > 4 số > 2 số + lọc maFta + lọc taiNgay
  const evfta6 = traPsrTheoMaHs(built, '8443.31.11', { maFta: 'EVFTA' });
  const evfta4 = traPsrTheoMaHs(built, '84821000', { maFta: 'EVFTA' });
  const evfta2 = traPsrTheoMaHs(built, '84713000', { maFta: 'EVFTA' });
  const acfta6 = traPsrTheoMaHs(built, '94031000', { maFta: 'ACFTA' });
  const acfta4 = traPsrTheoMaHs(built, '39011000', { maFta: 'ACFTA' });
  const acfta2 = traPsrTheoMaHs(built, '39201000', { maFta: 'ACFTA' });
  t('traPsrTheoMaHs: khớp chính xác thứ tự ưu tiên phân cấp 6 số -> 4 số -> 2 số trên EVFTA và ACFTA',
    evfta6.length === 1 && evfta6[0].cap_khop === 6 && evfta6[0].ma_hs === '844331' && evfta6[0].ma_hs_tra === '84433111'
    && evfta4.length === 1 && evfta4[0].cap_khop === 4 && evfta4[0].ma_hs === '8482' && evfta4[0].cong_thuc.includes('40%')
    && evfta2.length === 1 && evfta2[0].cap_khop === 2 && evfta2[0].ma_hs === '84' && evfta2[0].cong_thuc.includes('70%')
    && acfta6.length === 1 && acfta6[0].cap_khop === 6 && acfta6[0].ma_hs === '940310' && acfta6[0].tieu_chi === 'RVC_HOAC_CTSH'
    && acfta4.length === 1 && acfta4[0].cap_khop === 4 && acfta4[0].ma_hs === '3901' && acfta4[0].tieu_chi === 'RVC'
    && acfta2.length === 1 && acfta2[0].cap_khop === 2 && acfta2[0].ma_hs === '39' && acfta2[0].tieu_chi === 'RVC_HOAC_CTH');

  const multi2020 = traPsrTheoMaHs(built, '09011100', { taiNgay: '2020-01-01' });
  const multi2025 = traPsrTheoMaHs(built, '09011100', { taiNgay: '2025-01-01' });
  const multi2026 = traPsrTheoMaHs(built, '09011100', { taiNgay: '2026-12-01' });
  let badHsDateThrew = false;
  try { traPsrTheoMaHs(built, '09011100', { taiNgay: '2025-02-29' }); } catch { badHsDateThrew = true; }
  t('traPsrTheoMaHs: trả đủ 15 FTA tại 2026-12-01, 12 FTA tại 2025-01-01, 6 FTA tại 2020-01-01 và xử lý biên mã HS/taiNgay',
    multi2020.map((r) => r.ma_fta).join(',') === 'ACFTA,AHKFTA,ATIGA,CPTPP,VCFTA,VN-EAEU'
    && multi2025.map((r) => r.ma_fta).join(',') === 'ACFTA,AHKFTA,AJCEP,ATIGA,CPTPP,EVFTA,RCEP,UKVFTA,VCFTA,VIFTA,VKFTA,VN-EAEU'
    && multi2026.map((r) => r.ma_fta).join(',') === 'AANZFTA,ACFTA,AHKFTA,AJCEP,AKFTA,ATIGA,CEPA-UAE,CPTPP,EVFTA,RCEP,UKVFTA,VCFTA,VIFTA,VKFTA,VN-EAEU'
    && traPsrTheoMaHs(built, '85').length === 0
    && traPsrTheoMaHs(built, '85176').length === 0
    && traPsrTheoMaHs(built, 'invalid').length === 0
    && badHsDateThrew);

  // 5b. Kiểm thử 7 FTA mới mở khóa (Wave 39 Batch 3: AANZFTA, AHKFTA, AJCEP, CPTPP, UKVFTA, VCFTA, VKFTA)
  const batch3Codes = ['03046200', '39201000', '61091000', '62034200', '64039900', '72083900', '73089000', '85176200', '87032100'];
  const batch3Ftas = ['AANZFTA', 'AHKFTA', 'AJCEP', 'CPTPP', 'UKVFTA', 'VCFTA', 'VKFTA'];
  const allBatch3Match = batch3Codes.every((hs) => {
    const matched = traPsrTheoMaHs(built, hs, { taiNgay: '2026-12-01' });
    return batch3Ftas.every((f) => matched.some((r) => r.ma_fta === f));
  });
  const ukv4101 = traPsrTheoMaHs(built, '41012000', { maFta: 'UKVFTA' });
  const ukv4104 = traPsrTheoMaHs(built, '41044100', { maFta: 'UKVFTA' });
  const ukv6202 = traPsrTheoMaHs(built, '62024000', { maFta: 'UKVFTA' });
  const vk870840 = traPsrTheoMaHs(built, '87084000', { maFta: 'VKFTA' });
  const vk940330 = traPsrTheoMaHs(built, '94033000', { maFta: 'VKFTA' });
  const aanz8517 = traPsrTheoMaHs(built, '85176200', { maFta: 'AANZFTA' });
  const cptpp6403 = traPsrTheoMaHs(built, '64039900', { maFta: 'CPTPP' });
  const cptpp6109 = traPsrTheoMaHs(built, '61091000', { maFta: 'CPTPP' });
  const ajcep7308 = traPsrTheoMaHs(built, '73089000', { maFta: 'AJCEP' });
  const ajcep3920 = traPsrTheoMaHs(built, '39201000', { maFta: 'AJCEP' });
  const vcfta7308 = traPsrTheoMaHs(built, '73089000', { maFta: 'VCFTA' });
  const ahk3920 = traPsrTheoMaHs(built, '39201000', { maFta: 'AHKFTA' });
  t('Wave 39 Batch 3 (7 FTA mới): tra trúng cả 7 FTA qua nhóm ngành tiêu biểu, giữ nguyên quy tắc chung & không để ex che mất mã thường',
    allBatch3Match
    && ukv4101.length === 1 && ukv4101[0].cap_khop === 2 && ukv4101[0].tieu_chi === 'CTH'
    && ukv4104.length === 1 && ukv4104[0].cap_khop === 4 && ukv4104[0].tieu_chi === 'KET_HOP'
    && ukv6202.length === 1 && ukv6202[0].tieu_chi === 'KET_HOP' && ukv6202[0].cong_thuc.includes('các mặt hàng khác thuộc 6202')
    && vk870840.length === 1 && vk870840[0].cap_khop === 6 && vk870840[0].tieu_chi === 'KET_HOP' && vk870840[0].cong_thuc.includes('RVC(45)')
    && vk940330.length === 1 && vk940330[0].cong_thuc.includes('RVC(60)')
    && aanz8517.length === 1 && aanz8517[0].phien_ban_hs === 'HS_2022' && aanz8517[0].so_hieu_nguon === '44/2025/TT-BCT'
    && cptpp6403.length === 1 && cptpp6403[0].cap_khop === 4 && cptpp6403[0].cong_thuc.includes('6406.10')
    && cptpp6109.length === 1 && cptpp6109[0].ghi_chu.includes('Phụ lục VII')
    && ajcep7308.length === 1 && ajcep7308[0].cap_khop === 6 && ajcep7308[0].so_hieu_nguon === '37/2022/TT-BCT'
    && ajcep3920.length === 1 && ajcep3920[0].cap_khop === 2 && ajcep3920[0].tieu_chi === 'RVC_HOAC_CTH'
    && vcfta7308.length === 1 && vcfta7308[0].tieu_chi === 'RVC' && vcfta7308[0].cong_thuc.includes('40%')
    && ahk3920.length === 1 && ahk3920[0].cap_khop === 2 && ahk3920[0].tieu_chi === 'RVC');

  // 5c. Kiểm thử hồi quy 7 hạng mục kiểm toán TRA_THO Batch 3 (chống trượt ô, cắt chữ, mũ chú thích, lẫn tiêu đề, lỗi OCR)
  const aanzMeta = ftaDoc.hiep_dinh.find((h) => h.ma_fta === 'AANZFTA');
  const ajCh38 = rawPsr.find((r) => r.ma_fta === 'AJCEP' && r.ma_hs === '38');
  const ajCh54 = rawPsr.find((r) => r.ma_fta === 'AJCEP' && r.ma_hs === '54');
  const ajCh73 = rawPsr.find((r) => r.ma_fta === 'AJCEP' && r.ma_hs === '73');
  const ajCh38Lookup = traPsrTheoMaHs(built, '38249900', { maFta: 'AJCEP' });
  const ajCh73Lookup = traPsrTheoMaHs(built, '73269000', { maFta: 'AJCEP' });
  const aj060311 = traPsrTheoMaHs(built, '06031100', { maFta: 'AJCEP' });
  const aj410120 = traPsrTheoMaHs(built, '41012000', { maFta: 'AJCEP' });
  const aj640399 = traPsrTheoMaHs(built, '64039900', { maFta: 'AJCEP' });
  const aj650300 = traPsrTheoMaHs(built, '65030000', { maFta: 'AJCEP' });
  const aj6505 = traPsrTheoMaHs(built, '65050000', { maFta: 'AJCEP' });
  const aj6505Head = rawPsr.find((r) => r.ma_fta === 'AJCEP' && r.ma_hs === '6505');
  const aj940490 = traPsrTheoMaHs(built, '94049000', { maFta: 'AJCEP' });
  const aanz382484 = traPsrTheoMaHs(built, '38248400', { maFta: 'AANZFTA' });
  const aj7323 = traPsrTheoMaHs(built, '73239900', { maFta: 'AJCEP' });
  const aj7324 = traPsrTheoMaHs(built, '73249000', { maFta: 'AJCEP' });
  const aj7325 = traPsrTheoMaHs(built, '73259900', { maFta: 'AJCEP' });
  const aj854370 = traPsrTheoMaHs(built, '85437000', { maFta: 'AJCEP' });
  const aj290544 = traPsrTheoMaHs(built, '29054400', { maFta: 'AJCEP' });
  const aj294000 = traPsrTheoMaHs(built, '29400000', { maFta: 'AJCEP' });
  const aj160241 = traPsrTheoMaHs(built, '16024100', { maFta: 'AJCEP' });
  const aj170230 = traPsrTheoMaHs(built, '17023000', { maFta: 'AJCEP' });
  const aj5309 = traPsrTheoMaHs(built, '53091100', { maFta: 'AJCEP' });
  const aj5407 = traPsrTheoMaHs(built, '54071000', { maFta: 'AJCEP' });
  const aj5601 = traPsrTheoMaHs(built, '56012100', { maFta: 'AJCEP' });
  const aj730690 = traPsrTheoMaHs(built, '73069000', { maFta: 'AJCEP' });
  const aj7227 = traPsrTheoMaHs(built, '72279000', { maFta: 'AJCEP' });
  const aj8711 = traPsrTheoMaHs(built, '87112000', { maFta: 'AJCEP' });
  const aj1513 = traPsrTheoMaHs(built, '15131900', { maFta: 'AJCEP' });
  const aj701890 = traPsrTheoMaHs(built, '70189000', { maFta: 'AJCEP' });

  const cp1905 = traPsrTheoMaHs(built, '19059000', { maFta: 'CPTPP' });
  const cp4002 = traPsrTheoMaHs(built, '40021900', { maFta: 'CPTPP' });
  const cp5601 = traPsrTheoMaHs(built, '56012100', { maFta: 'CPTPP' });
  const cp600110 = traPsrTheoMaHs(built, '60011000', { maFta: 'CPTPP' });

  const vk330190 = traPsrTheoMaHs(built, '33019000', { maFta: 'VKFTA' });
  const vk130214 = traPsrTheoMaHs(built, '13021400', { maFta: 'VKFTA' });
  const vk091099 = traPsrTheoMaHs(built, '09109900', { maFta: 'VKFTA' });
  const vk220291 = traPsrTheoMaHs(built, '22029100', { maFta: 'VKFTA' });
  const vk470620 = traPsrTheoMaHs(built, '47062000', { maFta: 'VKFTA' });
  const vk750712 = traPsrTheoMaHs(built, '75071200', { maFta: 'VKFTA' });
  const vk843120 = traPsrTheoMaHs(built, '84312000', { maFta: 'VKFTA' });
  const vk870850 = traPsrTheoMaHs(built, '87085000', { maFta: 'VKFTA' });
  const vk950662 = traPsrTheoMaHs(built, '95066200', { maFta: 'VKFTA' });
  const vk970400 = traPsrTheoMaHs(built, '97040000', { maFta: 'VKFTA' });

  const ukvCleanCodes = ['50071000', '51111100', '52081100', '59050000', '60011000', '61091000', '62111100', '62132000', '90015000'];
  const ukvNoSuperscripts = ukvCleanCodes.every((hs) => {
    const r = traPsrTheoMaHs(built, hs, { maFta: 'UKVFTA' });
    return r.length === 1
      && !/giá xuất \d|xưởng \d|\)\d|3,5|đảm bảo 7|công đoạn \d/.test(r[0].cong_thuc);
  });

  const aanz010420 = traPsrTheoMaHs(built, '01042000', { maFta: 'AANZFTA' });
  const aanz020840 = traPsrTheoMaHs(built, '02084000', { maFta: 'AANZFTA' });
  const vcCh04 = rawPsr.find((r) => r.ma_fta === 'VCFTA' && r.ma_hs === '04');
  const vcCh06 = rawPsr.find((r) => r.ma_fta === 'VCFTA' && r.ma_hs === '06');
  const vc7415 = traPsrTheoMaHs(built, '74151000', { maFta: 'VCFTA' });
  const vc840510 = traPsrTheoMaHs(built, '84051000', { maFta: 'VCFTA' });

  t('Hồi quy Batch 3: AANZFTA Điều 11; AJCEP Chương 38/54/73 + 7323-7325 + 7227/8711/854370; CPTPP Chương 55 & 1905/4002; VKFTA 330190/OCR; UKVFTA sạch mũ; AANZFTA/VCFTA sạch mô tả',
    aanzMeta?.de_minimis_mac_dinh.includes('Điều 11 Thông tư 44/2025/TT-BCT')
    && !aanzMeta?.de_minimis_mac_dinh.includes('Điều 14')
    && ajCh38?.tieu_chi === 'RVC_HOAC_CTH' && ajCh38?.cong_thuc.includes('Khoản 1 Điều 7 TT 37/2022/TT-BCT')
    && ajCh54?.tieu_chi === 'RVC_HOAC_CTH' && ajCh54?.cong_thuc.includes('Khoản 1 Điều 7 TT 37/2022/TT-BCT')
    && ajCh73?.tieu_chi === 'RVC_HOAC_CTH' && ajCh73?.cong_thuc.includes('Khoản 1 Điều 7 TT 37/2022/TT-BCT')
    && ajCh38Lookup[0]?.cap_khop === 2 && ajCh38Lookup[0]?.tieu_chi === 'RVC_HOAC_CTH'
    && ajCh73Lookup[0]?.cap_khop === 2 && ajCh73Lookup[0]?.tieu_chi === 'RVC_HOAC_CTH'
    && aj060311[0]?.cap_khop === 2 && aj060311[0]?.tieu_chi === 'CC' && aj060311[0]?.cong_thuc === 'CC'
    && aj410120[0]?.cap_khop === 2 && aj410120[0]?.tieu_chi === 'CC' && aj410120[0]?.cong_thuc === 'CC'
    && aj640399[0]?.cap_khop === 2 && aj640399[0]?.tieu_chi === 'CC' && aj640399[0]?.cong_thuc === 'CC'
    && aj650300[0]?.cap_khop === 2 && aj650300[0]?.tieu_chi === 'RVC_HOAC_CTH' && !aj650300[0]?.cong_thuc.includes('mm')
    && aj6505[0]?.tieu_chi === 'CTH' && aj6505Head?.mo_ta_hang.includes('lưới bao tóc')
    && aj940490[0]?.cong_thuc.includes('đối với chăn nhồi lông') && !aj940490[0]?.cong_thuc.includes('doi với')
    && aanz382484[0]?.mo_ta_hang.endsWith('mirex (ISO)') && !aanz382484[0]?.mo_ta_hang.endsWith('))')
    && aj7323[0]?.ma_hs === '7323' && aj7323[0]?.cong_thuc === 'RVC 40%'
    && aj7324[0]?.ma_hs === '7324' && aj7324[0]?.cong_thuc === 'RVC 40%'
    && aj7325[0]?.ma_hs === '7325' && aj7325[0]?.cong_thuc === 'RVC 40%'
    && aj7227[0]?.ma_hs === '7227' && aj7227[0]?.tieu_chi === 'RVC_HOAC_CC'
    && aj8711[0]?.ma_hs === '8711' && aj8711[0]?.cong_thuc === 'RVC 40%'
    && aj1513[0]?.ma_hs === '1513' && aj1513[0]?.cong_thuc === 'CC'
    && aj701890[0]?.ma_hs === '701890' && aj701890[0]?.cong_thuc === 'CC'
    && aj854370[0]?.cong_thuc.includes('85.42')
    && aj290544[0]?.cong_thuc.includes('17.02')
    && aj294000[0]?.cong_thuc.includes('17.02')
    && aj160241[0]?.cong_thuc.includes('chương 1 hoặc chương 2')
    && aj170230[0]?.cong_thuc.includes('chương 11')
    && aj5309[0]?.cong_thuc.includes('53.11') && !aj5309[0]?.cong_thuc.includes('33.11')
    && aj5407[0]?.cong_thuc.includes('54.08') && !aj5407[0]?.cong_thuc.includes('34.08')
    && aj5601[0]?.cong_thuc.includes('55.16') && !aj5601[0]?.cong_thuc.includes('55.l6')
    && aj730690[0]?.cong_thuc.includes('72.11')
    && cp1905[0]?.cong_thuc === 'CTH'
    && cp4002[0]?.cong_thuc === 'CTH'
    && cp5601[0]?.cong_thuc.endsWith('Chương 55.')
    && cp600110[0]?.cong_thuc.endsWith('Chương 55.')
    && vk330190[0]?.cong_thuc.endsWith('tiêu chí WO')
    && vk130214[0]?.cong_thuc === 'CC, ngoại trừ từ Phân nhóm 1211.20'
    && vk091099[0]?.cong_thuc.includes('Lá húng tây, cỏ xạ hương; lá nguyệt quế')
    && vk220291[0]?.cong_thuc.includes('1211.20, 1302.14')
    && vk470620[0]?.cong_thuc === 'CTH hoặc RVC(40)'
    && vk750712[0]?.cong_thuc === 'CTSH hoặc RVC(40)'
    && vk843120[0]?.cong_thuc === 'CTH hoặc RVC(40)'
    && vk870850[0]?.cong_thuc.includes('Cầu chủ động có vi sai')
    && vk950662[0]?.cong_thuc === 'CTH hoặc RVC(40)'
    && vk970400[0]?.cong_thuc === 'CTH hoặc RVC(40)'
    && ukvNoSuperscripts
    && aanz010420[0]?.mo_ta_hang === 'Dê'
    && aanz020840[0]?.mo_ta_hang.startsWith('Của cá voi')
    && vcCh04?.mo_ta_hang.startsWith('Sản phẩm bơ sữa')
    && vcCh06?.mo_ta_hang.startsWith('Cây sống')
    && vc7415[0]?.mo_ta_hang.startsWith('Đinh, đinh bấm')
    && vc840510[0]?.mo_ta_hang.startsWith('Máy sản xuất chất khí'));

  const evftaHist = traPsrTheoMaHs(built, '84433111', { maFta: 'EVFTA', taiNgay: '2025-12-01' });
  const evftaHist5309 = traPsrTheoMaHs(built, '53091100', { maFta: 'EVFTA', taiNgay: '2025-12-01' });
  const evftaCurr = traPsrTheoMaHs(built, '84433111', { maFta: 'EVFTA', taiNgay: '2026-06-01' });
  const evftaCurr2404 = traPsrTheoMaHs(built, '24041200', { maFta: 'EVFTA', taiNgay: '2026-06-01' });
  const evftaCurr8549 = traPsrTheoMaHs(built, '85491100', { maFta: 'EVFTA', taiNgay: '2026-06-01' });
  t('EVFTA chuyển tiếp thời gian: 2025-12-01 dùng 11/2020 + 41/2022 (HS_2017) & 2026-06-01 dùng 14/2026 (HS_2022)',
    evftaHist.length === 1 && evftaHist[0].so_hieu_nguon === '11/2020/TT-BCT' && evftaHist[0].phien_ban_hs === 'HS_2017'
    && evftaHist5309.length === 1 && evftaHist5309[0].so_hieu_nguon === '41/2022/TT-BCT' && evftaHist5309[0].phien_ban_hs === 'HS_2017'
    && evftaCurr.length === 1 && evftaCurr[0].so_hieu_nguon === '14/2026/TT-BCT' && evftaCurr[0].phien_ban_hs === 'HS_2022'
    && evftaCurr2404.length === 1 && evftaCurr2404[0].ma_hs === '240412' && evftaCurr2404[0].so_hieu_nguon === '14/2026/TT-BCT' && evftaCurr2404[0].phien_ban_hs === 'HS_2022'
    && evftaCurr8549.length === 1 && evftaCurr8549[0].ma_hs === '8549' && evftaCurr8549[0].so_hieu_nguon === '14/2026/TT-BCT' && evftaCurr8549[0].phien_ban_hs === 'HS_2022');

  const akfta39 = traPsrTheoMaHs(built, '3901', { maFta: 'AKFTA' });
  const akfta44 = traPsrTheoMaHs(built, '4401', { maFta: 'AKFTA' });
  const akftaWoak = traPsrTheoMaHs(built, '03083000', { maFta: 'AKFTA' });
  const cepa0802 = traPsrTheoMaHs(built, '0802', { maFta: 'CEPA-UAE' });
  const cepa7102 = traPsrTheoMaHs(built, '7102', { maFta: 'CEPA-UAE' });
  const cepa7106 = traPsrTheoMaHs(built, '71061000', { maFta: 'CEPA-UAE' });
  const vifta84 = traPsrTheoMaHs(built, '84713000', { maFta: 'VIFTA' });
  const eaeu8703 = traPsrTheoMaHs(built, '87032100', { maFta: 'VN-EAEU' });
  const eaeu8408 = traPsrTheoMaHs(built, '84082000', { maFta: 'VN-EAEU' });
  t('AKFTA (fallback Khoản 1 Điều 7 + WO-AK), CEPA-UAE (không để ex đè Chương), VIFTA (MaxNOM EXW) & VN-EAEU (đủ 96 chương)',
    akfta39.length === 1 && akfta39[0].cap_khop === 2 && akfta39[0].tieu_chi === 'RVC_HOAC_CTH' && akfta39[0].cong_thuc.includes('Khoản 1 Điều 7')
    && akfta44.length === 1 && akfta44[0].cap_khop === 2 && akfta44[0].tieu_chi === 'RVC_HOAC_CTH'
    && akftaWoak.length === 1 && akftaWoak[0].cap_khop === 6 && akftaWoak[0].tieu_chi === 'WO' && akftaWoak[0].cong_thuc === 'WO-AK'
    && cepa0802.length === 1 && cepa0802[0].cap_khop === 2 && cepa0802[0].ma_hs === '08' && cepa0802[0].cong_thuc.includes('Ngoại lệ ex 0801, ex 0802')
    && cepa7102.length === 1 && cepa7102[0].cap_khop === 2 && cepa7102[0].ma_hs === '71' && cepa7102[0].cong_thuc.includes('Ngoại lệ ex 7102')
    && cepa7106.length === 1 && cepa7106[0].cap_khop === 4 && cepa7106[0].ma_hs === '7106' && cepa7106[0].tieu_chi === 'KET_HOP'
    && vifta84.length === 1 && vifta84[0].ghi_chu.includes('trị giá tối đa nguyên liệu không có xuất xứ')
    && eaeu8703.length === 1 && eaeu8703[0].cap_khop === 4 && eaeu8703[0].ma_hs === '8703' && eaeu8703[0].tieu_chi === 'KET_HOP'
    && eaeu8408.length === 1 && eaeu8408[0].cap_khop === 6 && eaeu8408[0].ma_hs === '840820');

  // 6. Kiểm thử traQuyTacThamDinhCo & locXuatXuFtaTaiNgay với VIFTA
  const r3p = traQuyTacThamDinhCo(built, { maQuyTac: 'HOA_DON_BEN_THU_BA' });
  const rRex = traQuyTacThamDinhCo(built, { maFta: 'EVFTA', tuKhoa: 'REX' });
  const rKhongDau = traQuyTacThamDinhCo(built, { tuKhoa: 'lech ma hs' });
  const rVifta = traQuyTacThamDinhCo(built, { maFta: 'VIFTA' });
  t('traQuyTacThamDinhCo: lọc đúng theo maQuyTac, maFta và từ khóa Việt/Anh (có & không dấu)',
    r3p.length === 1 && r3p[0].id === 'co-rule:hoa-don-ben-thu-ba'
    && rRex.some((r) => r.ma_quy_tac === 'TU_CHUNG_NHAN_XUAT_XU')
    && rKhongDau.some((r) => r.ma_quy_tac === 'SAI_KHAC_NHO_VA_LECH_MA_HS')
    && rVifta.some((r) => r.ma_quy_tac === 'TU_CHUNG_NHAN_XUAT_XU')
    && !rVifta.some((r) => r.ma_quy_tac === 'CO_GIAP_LUNG'));

  const beforeVifta = locXuatXuFtaTaiNgay(built, '2024-11-16');
  const onVifta = locXuatXuFtaTaiNgay(built, '2024-11-17');
  const asOf2020 = locXuatXuFtaTaiNgay(built, '2020-01-01');
  let badDateThrew = false;
  try { locXuatXuFtaTaiNgay(built, '2026-13-40'); } catch { badDateThrew = true; }
  t('locXuatXuFtaTaiNgay: lọc đúng hiệu lực VIFTA (2024-11-17), PSR tại 2020-01-01 và chặn ngày sai',
    !beforeVifta.hiep_dinh.some((h) => h.ma_fta === 'VIFTA')
    && onVifta.hiep_dinh.some((h) => h.ma_fta === 'VIFTA')
    && asOf2020.tong_dong_psr < built.tong_dong_psr
    && !Object.values(asOf2020.psr_theo_ma).flat().some((r) => ['AKFTA', 'CEPA-UAE', 'EVFTA', 'RCEP', 'VIFTA'].includes(r.ma_fta))
    && badDateThrew);

  // 7. Tích hợp CLI: node tools/dung.mjs --out <tmp>
  const tmpOut = mkdtempSync(join(tmpdir(), 'kb-w39-'));
  tmpDirs.push(tmpOut);
  execFileSync('node', [join(ROOT, 'tools', 'dung.mjs'), '--out', tmpOut], { cwd: ROOT, encoding: 'utf8' });
  const distDir = join(tmpOut, 'dist');
  const ftaBuf = readFileSync(join(distDir, 'xuat-xu-fta.json'));
  const ftaJson = JSON.parse(ftaBuf.toString('utf8'));
  const manifest = JSON.parse(readFileSync(join(distDir, 'manifest.json'), 'utf8'));
  const ftaSha = createHash('sha256').update(ftaBuf).digest('hex');

  t('CLI tools/dung.mjs --out: ghi dist/xuat-xu-fta.json (fta-psr@2) và manifest.json khớp SHA-256',
    ftaJson.chuan_fta === 'fta-psr@2'
    && ftaJson.tong === 20
    && ftaJson.tong_quy_tac_co === 8
    && ftaJson.tong_dong_psr === rawPsr.length
    && manifest.tong_tep >= 9
    && manifest.tep['xuat-xu-fta.json']?.lop_du_lieu === 'LUAT'
    && manifest.tep['xuat-xu-fta.json']?.sha256 === ftaSha
    && manifest.tep['xuat-xu-fta.json']?.bytes === ftaBuf.length);
} finally {
  for (const d of tmpDirs) {
    try { rmSync(d, { recursive: true, force: true }); } catch {}
  }
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
