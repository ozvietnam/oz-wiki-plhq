// Kiểm thử tích hợp (D1..D5) — Cây quy phạm xuyên trang, Đồ thị mệnh đề `do-thi-plhq@2`, Tường lửa miền, và Gói MCP <= 8 KB.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { napSo, ROOT } from '../lib/registry.mjs';
import { dungDieuKhoan } from '../lib/dieu-khoan-dist.mjs';
import { CHUAN_THUC_THE_PLHQ, CHU_THE_TUAN_THU_PLHQ, dungThucThePlhq, kiemTraThucThePlhq } from '../lib/thuc-the-plhq.mjs';
import { dungDoThiPlhq, kiemTraDoThiPlhq } from '../lib/do-thi-plhq.mjs';
import { tinhVanTay } from '../lib/van-tay.mjs';
import {
  ACTOR_MASK,
  IMPACT_FLAGS,
  kiemChungTrichXuatTacDong,
  quetQuyTacHeSoChuTheVanBan,
  taoBoChiMucDoThiQuyPham,
  tinhMucPhatTheoChuThe,
  xacDinhPhamViApDungVanBan,
  PHAM_VI_AP_DUNG,
} from '../lib/adapters/norm-graph-sqlite-adapter.mjs';
import { dongGoiBangChungQuyetDinhMcp, taoKhoTraCuu, hoiPhapLuat } from '../lib/tra-cuu-plhq.mjs';
import { CHUAN_NGU_MO_V2, kiemTraTrangConceptDirty } from '../lib/ngu-mo-plhq.mjs';
import { chayKiemTacDongDoanhNghiep } from '../kiem-tac-dong-doanh-nghiep.mjs';

let pass = 0;
let fail = 0;
function check(name, cond, detail = '') {
  if (cond) {
    pass += 1;
    console.log(`PASS ${name}`);
  } else {
    fail += 1;
    console.error(`FAIL ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

// 1. (D1) 169-2026-nd-cp.dieu.jsonl xuyên trang: đủ 8/8 Khoản của Điều 10, có trang_dau, trang_cuoi, parent_eid
const raw169 = readFileSync(join(ROOT, 'data/dieu-khoan-day-du/169-2026-nd-cp.dieu.jsonl'), 'utf8')
  .trim()
  .split('\n')
  .map((l) => JSON.parse(l));
const d10 = raw169.filter((x) => x.dieu === 10);
const d10KhoanSet = new Set(d10.map((x) => x.khoan));
const d10K2 = d10.find((x) => x.khoan === 2);
const d10K3 = d10.find((x) => x.khoan === 3);
const d10K6 = d10.find((x) => x.khoan === 6);
check(
  '(D1) 169-2026-nd-cp.dieu.jsonl có đủ 8/8 Khoản Điều 10, xuyên trang & đủ 10% / 20% / 500.000 / 2.000.000',
  d10.length === 8
    && [1, 2, 3, 4, 5, 6, 7, 8].every((k) => d10KhoanSet.has(k))
    && Number.isInteger(d10K2?.trang_dau)
    && Number.isInteger(d10K2?.trang_cuoi)
    && typeof d10K2?.parent_eid === 'string'
    && /Phạt 10%/u.test(d10K2?.noi_dung || '')
    && /Phạt 20%/u.test(d10K3?.noi_dung || '')
    && /500\.000\s*đồng/u.test(d10K6?.noi_dung || '')
    && /2\.000\.000\s*đồng/u.test(d10K6?.noi_dung || ''),
  JSON.stringify({ len: d10.length, khoans: [...d10KhoanSet] }),
);

// 2. (D2) node:sqlite 4 bảng + CSR TypedArray (0 BigInt) + phân định miền 125/2020 vs 108/2025 vs 169/2026 + 0 JSON mới trong dist
const so = napSo(ROOT);
const dk = dungDieuKhoan(so, ROOT, '2026-12-08');
const ng = taoBoChiMucDoThiQuyPham();
ng.napTuKho({ so, dieuKhoanDist: dk });
const stats = ng.thongKe();
const csr = ng.bienDichCsrQuyPham();
const manifestFiles = Object.keys(JSON.parse(readFileSync(join(ROOT, 'dist/manifest.json'), 'utf8')).tep || {});
const doc125 = so.theoKhoa.get('125/2020/ND-CP')?.[0];
const doc108 = so.theoKhoa.get('108/2025/QH15')?.[0];
const doc169 = so.theoKhoa.get('169/2026/ND-CP')?.[0];

check(
  '(D2) do-thi-plhq@2 SQLite + CSR TypedArray (0 BigInt), phân định miền chính xác và 0 JSON mới trong dist/',
  stats.so_units > 1000
    && stats.so_norms > 50
    && stats.so_edges > 50
    && csr.rowPtr instanceof Int32Array
    && csr.colIdx instanceof Int32Array
    && csr.weights instanceof Float64Array
    && csr.domainMask instanceof Uint8Array
    && csr.edgeTypes instanceof Uint8Array
    && xacDinhPhamViApDungVanBan(doc125) === PHAM_VI_AP_DUNG.THUE_NOI_DIA_HOA_DON
    && xacDinhPhamViApDungVanBan(doc108) !== PHAM_VI_AP_DUNG.THUE_NOI_DIA_HOA_DON
    && xacDinhPhamViApDungVanBan(doc169) === PHAM_VI_AP_DUNG.HAI_QUAN_XNK
    && !manifestFiles.some((f) => f.includes('norm-graph')),
  JSON.stringify(stats),
);
ng.close();

// 3. (D3 + D4) Nạp kho in-memory mới nhất (bao gồm concept page mới + 169-2026 Điều 10) & đo câu hỏi CEO
const store = await taoKhoTraCuu({ root: ROOT, distDir: join(tmpdir(), `plhq-nonexistent-${Date.now()}`) });
const qCeo = 'khai sai hàng hóa khi khai báo hải quan hàng nhập khẩu bị phạt bao nhiêu tiền? liệt kê theo các năm trong vòng 20 năm gần đây';

const resNow = hoiPhapLuat(store, qCeo);
const packNow = resNow.goi_bang_chung_quyet_dinh;
const jsonNow = JSON.stringify(packNow);
const bytesNow = Buffer.byteLength(jsonNow, 'utf8');

check(
  '(D3a) Câu hỏi CEO hiện hành: 169/2026/NĐ-CP chủ đạo, 0 chunk 128/2020 trong ket_qua, 0 rò rỉ 125/2020, đủ phả hệ 128/2020',
  resNow.van_ban_lien_quan[0]?.so_hieu === '169/2026/NĐ-CP'
    && ['xu-phat-khai-sai-va-khai-bo-sung-hai-quan', '169-2026-nd-cp'].includes(resNow.ket_qua[0]?.slug)
    && resNow.ket_qua.every((k) => k.slug !== '128-2020-nd-cp')
    && !resNow.van_ban_lien_quan.some((v) => v.so_hieu === '125/2020/NĐ-CP')
    && !resNow.dieu_khoan_nguon_a.some((d) => d.so_hieu === '125/2020/NĐ-CP')
    && (resNow.mien_bi_chan || []).includes('125/2020/NĐ-CP')
    && (resNow.pha_he_lich_su || []).some((p) => p.so_hieu === '128/2020/NĐ-CP'),
  JSON.stringify({
    top_vb: resNow.van_ban_lien_quan.slice(0, 3).map((v) => v.so_hieu),
    top_wiki: resNow.ket_qua.slice(0, 2).map((k) => k.slug),
    pha_he: resNow.pha_he_lich_su,
  }),
);

const resHist = hoiPhapLuat(store, qCeo, { tai_ngay: '2025-05-01' });
check(
  '(D3b) Truy vấn ngược thời gian tai_ngay=2025-05-01 trả 128/2020/NĐ-CP đang CON_HIEU_LUC',
  resHist.van_ban_lien_quan.some((v) => v.so_hieu === '128/2020/NĐ-CP' && v.tinh_trang_tai_ngay === 'CON_HIEU_LUC')
    && !resHist.van_ban_lien_quan.some((v) => v.so_hieu === '169/2026/NĐ-CP' && v.tinh_trang_tai_ngay === 'CON_HIEU_LUC'),
  JSON.stringify(resHist.van_ban_lien_quan.slice(0, 5).map((v) => `${v.so_hieu}:${v.tinh_trang_tai_ngay}`)),
);

const ngan2Text = (packNow?.ngan_2_bang_chung_nguyen_van_nguon_a || []).map((x) => x.noi_dung).join('\n');
const ngan3Ids = (packNow?.ngan_3_ngoai_le_va_cua_khac_phuc || []).map((x) => x.unit_eid || x.norm_id);
check(
  '(D4) goi_bang_chung_quyet_dinh đủ 4 ngăn, Ngăn 2 có 10% & 20%, Ngăn 3 có 500k/2tr (Đ10 K6) + khai bổ sung (Đ9 K6), UTF-8 <= 8192 bytes',
  packNow?.schema === 'mcp-decision-pack-v2'
    && packNow?.ngan_sach_byte_toi_da === 8192
    && packNow?.so_byte_utf8 === bytesNow
    && bytesNow <= 8192
    && /10%/u.test(ngan2Text)
    && /20%/u.test(ngan2Text)
    && ngan3Ids.some((id) => String(id).includes(':d:10:k:6'))
    && ngan3Ids.some((id) => String(id).includes(':d:9:k:6')),
  JSON.stringify({ bytesNow, ngan3Ids, has10: /10%/.test(ngan2Text), has20: /20%/.test(ngan2Text) }),
);

// 4. (D5) dep_units SHA-256 dirty-check trên wiki/concepts
const dirtyClean = kiemTraTrangConceptDirty(ROOT, dk, so);
const tmpDirtyRoot = join(tmpdir(), `plhq-dirty-test-${Date.now()}`);
mkdirSync(join(tmpDirtyRoot, 'wiki', 'concepts'), { recursive: true });
const flippedSha = d10K2.sha256_pdf === '0'.repeat(64) ? '1'.repeat(64) : '0'.repeat(64);
writeFileSync(
  join(tmpDirtyRoot, 'wiki', 'concepts', 'mau-dirty.md'),
  `---\nid: mau-dirty\ntitle: Test Dirty\ntype: concept\ndep_units:\n  - unit_eid: vb:169-2026-nd-cp:d:10:k:2\n    sha256: ${flippedSha}\n---\n`,
  'utf8',
);
let dirtyFlipped;
try {
  dirtyFlipped = kiemTraTrangConceptDirty(tmpDirtyRoot, dk, so);
} finally {
  rmSync(tmpDirtyRoot, { recursive: true, force: true });
}
check(
  '(D5) kiemTraTrangConceptDirty = 0 trên kho thật và bật dirty = 1 khi SHA-256 dep_unit lệch',
  dirtyClean.chuan === CHUAN_NGU_MO_V2
    && dirtyClean.tong_trang_co_dep_units >= 1
    && dirtyClean.tong_diem_neo_dep_units >= 10
    && dirtyClean.so_trang_dirty === 0
    && dirtyFlipped.so_trang_dirty === 1
    && dirtyFlipped.trang_dirty[0]?.chi_tiet[0]?.ly_do === 'LECH_SHA256_DEP_UNIT',
  JSON.stringify({ dirtyClean, dirtyFlipped }),
);

// 5. (D6) V2.1 — Thực thể DOANH_NGHIEP (CHU_THE_TUAN_THU) trong thuc-the.json & AP_DUNG_CHO + NGUONG_HINH_SU_CUA trong do-thi-plhq.json
const thucTheFull = dungThucThePlhq(so, ROOT, '2026-12-08', { dieuKhoanDist: dk });
const ktThucTheFull = kiemTraThucThePlhq(so, ROOT, thucTheFull);
const doThiFull = dungDoThiPlhq(so, ROOT, '2026-12-08', { dieuKhoan: dk });
const ktDoThiFull = kiemTraDoThiPlhq(so, doThiFull);
const coD11ApDungDn = doThiFull.canh.some(
  (e) => e.loai_canh === 'AP_DUNG_CHO' && e.tu.startsWith('vb:169-2026-nd-cp:d:11') && e.den.startsWith('ct_dn:'),
);
check(
  '(D6) 8 chủ thể tuân thủ DOANH_NGHIEP/HKD/CN/PNTM đạt 0 lỗi luatdo, nối AP_DUNG_CHO & NGUONG_HINH_SU_CUA (chặn Điều 11 khỏi DN)',
  CHU_THE_TUAN_THU_PLHQ.length === 8
    && thucTheFull.chu_the_tuan_thu?.length === 8
    && ktThucTheFull.length === 0
    && ktDoThiFull.hopLe
    && doThiFull.thong_ke.dinh_theo_loai.CHU_THE_TUAN_THU === 8
    && (doThiFull.thong_ke.canh_theo_loai.AP_DUNG_CHO || 0) >= 100
    && (doThiFull.thong_ke.canh_theo_loai.NGUONG_HINH_SU_CUA || 0) >= 3
    && !coD11ApDungDn,
  JSON.stringify({
    chuan: CHUAN_THUC_THE_PLHQ,
    chuTheLen: thucTheFull.chu_the_tuan_thu?.length,
    ktThucTheLen: ktThucTheFull.length,
    apDungCho: doThiFull.thong_ke.canh_theo_loai.AP_DUNG_CHO,
    hinhSu: doThiFull.thong_ke.canh_theo_loai.NGUONG_HINH_SU_CUA,
    coD11ApDungDn,
  }),
);

// 6. (D7) V2.1 — Kiểm chứng 3 bẫy hệ số phạt (169/2026, 119/2017, 45/2022, 98/2020) & khóa cụt 1.800 ký tự
const ngV21 = taoBoChiMucDoThiQuyPham();
ngV21.napTuKho({ so, dieuKhoanDist: dk });
const csrV21 = ngV21.bienDichCsrQuyPham();
const r169 = ngV21.layQuyTacHeSoVanBan('169-2026-nd-cp');
const r119 = ngV21.layQuyTacHeSoVanBan('119-2017-nd-cp');
const r45 = ngV21.layQuyTacHeSoVanBan('45-2022-nd-cp');
const r98 = ngV21.layQuyTacHeSoVanBan('98-2020-nd-cp');
const r02Vbhn = ngV21.layQuyTacHeSoVanBan('02-vbhn-bnnptnt-2022');
const r158 = ngV21.layQuyTacHeSoVanBan('158-2013-nd-cp');
const prof98Dn = ngV21.layHoSoTacDongDoanhNghiepTheoVanBan('98-2020-nd-cp', { chuThe: 'DOANH_NGHIEP', limit: 20, preferDieus: [10, 68, 70] });
const d68_98 = prof98Dn.tru_tui_tien.find((x) => x.dieu === 68);
const d70_98 = prof98Dn.tru_tui_tien.find((x) => x.dieu === 70);
const d10_98 = prof98Dn.tru_tui_tien.find((x) => x.dieu === 10);
const prof02Dn = ngV21.layHoSoTacDongDoanhNghiepTheoVanBan('02-vbhn-bnnptnt-2022', { chuThe: 'DOANH_NGHIEP', limit: 20, preferDieus: [22, 24, 33] });
const d22_02 = prof02Dn.tru_tui_tien.find((x) => x.dieu === 22);
const d33_02 = prof02Dn.tru_tui_tien.find((x) => x.dieu === 33);
const prof169Cn = ngV21.layHoSoTacDongDoanhNghiepTheoVanBan('169-2026-nd-cp', { chuThe: 'CA_NHAN', limit: 10, preferDieus: [10] });
const d10K2_Cn = prof169Cn.tru_tui_tien.find((x) => x.dieu === 10 && x.khoan === 2);

const calc45Org = tinhMucPhatTheoChuThe({
  actor_mask: ACTOR_MASK.ALL_DOANH_NGHIEP | ACTOR_MASK.CA_NHAN,
  tui_tien_json: JSON.stringify({ min_raw: 1000000, max_raw: 2000000 }),
  hanh_vi_dieu_kien_json: JSON.stringify({ dieu: 10 }),
}, r45, 'DOANH_NGHIEP');
const calc169D11 = tinhMucPhatTheoChuThe({
  actor_mask: ACTOR_MASK.CA_NHAN,
  tui_tien_json: JSON.stringify({ min_raw: 2000000, max_raw: 5000000 }),
  hanh_vi_dieu_kien_json: JSON.stringify({ dieu: 11 }),
}, r169, 'DOANH_NGHIEP');
const truncRule = quetQuyTacHeSoChuTheVanBan('mock-trunc', [{
  dieu: 4,
  noi_dung: `${'Điều 4. Quy định mức phạt tiền '.padEnd(1550, 'x')} 4. Mức phạt tiền:`,
}]);
const lockTrunc = tinhMucPhatTheoChuThe({
  actor_mask: ACTOR_MASK.ALL_DOANH_NGHIEP,
  tui_tien_json: JSON.stringify({ min_raw: 1000000, max_raw: 2000000 }),
  hanh_vi_dieu_kien_json: JSON.stringify({ dieu: 6 }),
}, truncRule, 'DOANH_NGHIEP');

check(
  '(D7) CSR có actorMask (Uint8Array) + impactFlags (Uint16Array), đúng hệ số & ngoại lệ 169/2026, 119/2017, 45/2022, 98/2020 (Đ68/Đ70=1x, Đ10 đa khung), 02-VBHN (Đ22/Đ33=1x), 158/2013 & khóa cụt 1.800',
  csrV21.actorMask instanceof Uint8Array
    && csrV21.impactFlags instanceof Uint16Array
    && r169?.org_multiplier === 1 && r169?.ho_kd_multiplier === 0.5
    && r119?.org_multiplier === 1 && r119?.indiv_multiplier === 0.5
    && r45?.org_multiplier === 2
    && r98?.org_multiplier === 2
    && (r98?.exceptions?.shared_dieu || []).includes(68)
    && (r98?.exceptions?.shared_dieu || []).includes(70)
    && d68_98?.muc_phat_quy_doi?.he_so_ap_dung === 1 && d68_98?.muc_phat_quy_doi?.min_vnd === 10000000
    && d70_98?.muc_phat_quy_doi?.he_so_ap_dung === 1 && d70_98?.muc_phat_quy_doi?.min_vnd === 10000000
    && (d10_98?.muc_phat_quy_doi?.max_vnd || 0) >= 60000000
    && (r02Vbhn?.exceptions?.shared_dieu || []).includes(22)
    && (r02Vbhn?.exceptions?.shared_dieu || []).includes(33)
    && (r02Vbhn?.exceptions?.shared_clauses || []).includes('24:3')
    && d22_02?.muc_phat_quy_doi?.he_so_ap_dung === 1
    && d33_02?.muc_phat_quy_doi?.he_so_ap_dung === 1
    && (r158?.exceptions?.shared_dieu || []).includes(57)
    && (r158?.exceptions?.shared_dieu || []).includes(58)
    && d10K2_Cn?.muc_phat_quy_doi?.he_so_ap_dung === 1
    && calc45Org.min_vnd === 2000000 && calc45Org.max_vnd === 4000000 && calc45Org.mac_dinh_khong_tinh_tiet_vnd === 3000000
    && calc169D11.apDung === false
    && truncRule?.status === 'UNVERIFIED_TRUNCATED_1800'
    && lockTrunc.trang_thai === 'UNVERIFIED_TRUNCATED_1800' && lockTrunc.min_vnd === undefined,
  JSON.stringify({ r98, d68: d68_98?.muc_phat_quy_doi, d70: d70_98?.muc_phat_quy_doi, d10: d10_98?.muc_phat_quy_doi, r02: r02Vbhn?.exceptions, r158: r158?.exceptions }),
);

// 7. (D8) V2.1 — Kiểm 2 trụ Túi tiền (TT_01..06) & Danh dự (DD_01..05) toàn kho + chống ảo giác
const repoImpact = ngV21.thongKeTacDongToanKho();
const prof169 = ngV21.layHoSoTacDongDoanhNghiepTheoVanBan('169-2026-nd-cp', { chuThe: 'DOANH_NGHIEP', limit: 20 });
const prof81 = ngV21.layHoSoTacDongDoanhNghiepTheoVanBan('81-2019-tt-btc', { chuThe: 'DOANH_NGHIEP', limit: 10 });
const prof108 = ngV21.layHoSoTacDongDoanhNghiepTheoVanBan('108-2025-qh15', { chuThe: 'DOANH_NGHIEP', limit: 10 });
const prof100 = ngV21.layHoSoTacDongDoanhNghiepTheoVanBan('100-2015-qh13', { chuThe: 'DOANH_NGHIEP', limit: 10 });
const unitSample = ngV21.db.prepare('SELECT unit_eid, verbatim_nfc, van_sha256 FROM legal_units WHERE unit_eid = ?').get('vb:169-2026-nd-cp:d:10:k:2');
const gateOk = kiemChungTrichXuatTacDong({ exact_quote: 'Phạt 10% tính trên số tiền thuế khai thiếu', claimed_numbers: [10] }, unitSample, r169);
const gateBadQuote = kiemChungTrichXuatTacDong({ exact_quote: 'Phạt 15% tự bịa', claimed_numbers: [15] }, unitSample, r169);
const gateBadNum = kiemChungTrichXuatTacDong({ exact_quote: 'Phạt 10% tính trên số tiền thuế khai thiếu', claimed_numbers: [30] }, unitSample, r169);
const readTui = (nid) => {
  const row = ngV21.db.prepare('SELECT tui_tien_json FROM legal_norms WHERE norm_id = ?').get(nid);
  return row ? JSON.parse(row.tui_tien_json || '{}') : null;
};
const tt145D5K4 = readTui('norm:145-2026-vbhn-tt-bct:d5:k4');
const tt169D10K2 = readTui('norm:169-2026-nd-cp:d10:k2');
const tt169D10K3 = readTui('norm:169-2026-nd-cp:d10:k3');
const tt169D10K6 = readTui('norm:169-2026-nd-cp:d10:k6');
const tt169D15K2 = readTui('norm:169-2026-nd-cp:d15:k2');
const hasChamNop003 = Boolean(ngV21.db.prepare("SELECT norm_id FROM legal_norms WHERE tui_tien_json LIKE '%0.03%' LIMIT 1").get());
ngV21.close();

const all11FlagsHit = Object.keys(IMPACT_FLAGS).every((k) => (repoImpact.theo_co[k] || 0) > 0);
check(
  '(D8) Phủ đủ 11 cờ Túi tiền/Danh dự trên kho thật (>200 văn bản DN), bắt đúng 81/2019, 108/2025, 100/2015 & chặn 100% bịa số/trích sai',
  all11FlagsHit
    && repoImpact.so_van_ban_co_tac_dong_doanh_nghiep >= 180
    && repoImpact.tong_menh_de_ap_dung_doanh_nghiep >= 1500
    && prof169.tru_tui_tien.length >= 3
    && prof81.tru_danh_du_sinh_mang.length >= 1
    && prof108.tru_danh_du_sinh_mang.length >= 1
    && prof100.tru_danh_du_sinh_mang.some((x) => x.ma_tac_dong.includes('DD_05_KHOI_TO_HINH_SU_PHAP_NHAN'))
    && gateOk.ok === true
    && gateBadQuote.maLoi === 'QUOTE_MISMATCH_WITH_VERBATIM_NFC'
    && gateBadNum.maLoi === 'HALLUCINATED_NUMBER_30',
  JSON.stringify({ repoImpact, p169: prof169.tru_tui_tien.length, p81: prof81.tru_danh_du_sinh_mang.length, gateBadQuote, gateBadNum }),
);

// 8. (D9) V2.1 — Gói MCP <= 8.192 byte chứa chu_the_ap_dung + tac_dong_doanh_nghiep (Túi tiền & Danh dự) không lọt Điều 1 rỗng hay Điều 11 cho DN, CA_NHAN sạch nhãn Pháp nhân & chặn chu_the rác
const ngan1Now = packNow?.ngan_1_ket_luan_hanh_dong;
const firstTui = ngan1Now?.tac_dong_doanh_nghiep?.tru_tui_tien?.[0];
const coDieu11TrongPackDn = (packNow?.ngan_2_bang_chung_nguyen_van_nguon_a || []).some((x) => x.so_hieu === '169/2026/NĐ-CP' && x.dieu === 11);
const resCn11 = hoiPhapLuat(store, 'Nghị định 169/2026/NĐ-CP Điều 11 người xuất cảnh nhập cảnh mang ngoại tệ bị phạt bao nhiêu', { chu_the: 'CA_NHAN' });
const ddCn11 = resCn11?.goi_bang_chung_quyet_dinh?.ngan_1_ket_luan_hanh_dong?.tac_dong_doanh_nghiep?.tru_danh_du_sinh_mang || [];
const coNhanPhapNhanChoCaNhan = ddCn11.some((x) => (x.nhan || []).some((lbl) => /pháp nhân thương mại/iu.test(lbl)));
const res98D70 = hoiPhapLuat(store, 'Điều 70 Nghị định 98/2020/NĐ-CP doanh nghiệp FDI vi phạm bị phạt bao nhiêu', { chu_the: 'DOANH_NGHIEP' });
const tt98D70 = res98D70?.goi_bang_chung_quyet_dinh?.ngan_1_ket_luan_hanh_dong?.tac_dong_doanh_nghiep?.tru_tui_tien || [];
const resInvalidCt = hoiPhapLuat(store, 'khai sai hàng hóa', { chu_the: 'INVALID_SUBJECT' });

check(
  '(D9) Gói MCP v2.1 chứa chu_the_ap_dung + 2 trụ chuẩn định lượng (không dính Điều 1 rỗng), ưu tiên điều trọng tâm, CA_NHAN không gắn Pháp nhân & chặn chu_the không hợp lệ',
  packNow?.phien_ban_goi === '2.1'
    && ngan1Now?.chu_the_ap_dung?.chu_the === 'DOANH_NGHIEP'
    && ngan1Now?.chu_the_ap_dung?.quy_tac_he_so_phat?.he_so_doanh_nghiep === 1
    && (ngan1Now?.tac_dong_doanh_nghiep?.tru_tui_tien?.length || 0) >= 1
    && firstTui?.dieu !== 1
    && ((firstTui?.phat_vnd?.length || 0) === 2 || (firstTui?.phat_phan_tram?.length || 0) > 0)
    && (ngan1Now?.tac_dong_doanh_nghiep?.tru_danh_du_sinh_mang?.length || 0) >= 1
    && !coDieu11TrongPackDn
    && !coNhanPhapNhanChoCaNhan
    && tt98D70.some((x) => x.dieu === 70 && x.he_so === 1)
    && Boolean(resInvalidCt?.loi)
    && bytesNow <= 8192,
  JSON.stringify({ bytesNow, firstTui, coNhanPhapNhanChoCaNhan, tt98D70Top: tt98D70[0], invalidErr: resInvalidCt?.loi }),
);

// 9. (D10) V2.1 — CLI kiem-tac-dong-doanh-nghiep chạy sạch 0 lỗi ảo giác trên toàn kho + kiểm ranh giới số %, đồng, lần trên bản ghi thật
const cliOut = chayKiemTacDongDoanhNghiep({ root: ROOT, slug: '169-2026-nd-cp', chuThe: 'DOANH_NGHIEP' });
const tt145Pct = tt145D5K4?.ty_le_phan_tram || [];
check(
  '(D10) chayKiemTacDongDoanhNghiep chạy toàn kho đạt 0 lỗi ảo giác, khóa chặt ranh giới %/đồng/lần và trích đủ hồ sơ 169-2026-nd-cp',
  cliOut.kiem_chung_nguyen_van.da_kiem >= 1500
    && cliOut.kiem_chung_nguyen_van.loi_ao_giac === 0
    && tt145Pct.length === 2
    && tt145Pct.includes(50) && tt145Pct.includes(100) && !tt145Pct.includes(0)
    && (tt169D10K2?.ty_le_phan_tram || []).includes(10)
    && (tt169D10K3?.ty_le_phan_tram || []).includes(20)
    && (tt169D10K6?.khung_tien_vnd || []).includes(500000)
    && (tt169D10K6?.khung_tien_vnd || []).includes(2000000)
    && (tt169D15K2?.so_lan_thue || []).includes(1)
    && (tt169D15K2?.so_lan_thue || []).includes(3)
    && !(tt169D15K2?.so_lan_thue || []).includes(2)
    && hasChamNop003
    && cliOut.ho_so_van_ban?.doc_slug === '169-2026-nd-cp'
    && (cliOut.ho_so_van_ban?.tru_tui_tien?.length || 0) >= 3
    && (cliOut.ho_so_van_ban?.tru_tui_tien?.[0]?.muc_phat_quy_doi?.ty_le_phan_tram || []).length > 0,
  JSON.stringify({ kcnv: cliOut.kiem_chung_nguyen_van, tt145D5K4, tt169D10K2, tt169D15K2, hasChamNop003 }),
);

// 10. (D11) Hồi quy từ kết quả soát 16g #141: bắt phạt 02 lần (169/2026 Đ19.5), OCR "1. 000. 000 đồng" (03/VBHN Đ9) và khóa không gán nhầm TT_01 / min=0 cho điều thẩm quyền (169/2026 Đ29..32, 102/2021 Đ4.11)
const ngFix = taoBoChiMucDoThiQuyPham();
ngFix.napTuKho({ so, dieuKhoanDist: dk });
const n169D19K5 = ngFix.db.prepare("SELECT impact_flags, tui_tien_json FROM legal_norms WHERE norm_id = 'norm:169-2026-nd-cp:d19:k5'").get();
const n169D30K2 = ngFix.db.prepare("SELECT impact_flags, tui_tien_json FROM legal_norms WHERE norm_id = 'norm:169-2026-nd-cp:d30:k2'").get();
const n169D29 = ngFix.db.prepare("SELECT impact_flags, tui_tien_json FROM legal_norms WHERE norm_id = 'norm:169-2026-nd-cp:d29'").get();
const tt169D29 = n169D29 ? JSON.parse(n169D29.tui_tien_json) : null;
const n102D4K11 = ngFix.db.prepare("SELECT impact_flags, tui_tien_json FROM legal_norms WHERE norm_id = 'norm:102-2021-nd-cp:d4:k11'").get();
const n03D9 = ngFix.db.prepare("SELECT impact_flags, tui_tien_json FROM legal_norms WHERE norm_id = 'norm:03-vbhn-bct-2025:d9'").get();
const tt03 = n03D9 ? JSON.parse(n03D9.tui_tien_json) : null;
const n419D35 = ngFix.db.prepare("SELECT impact_flags, loai_menh_de, tui_tien_json FROM legal_norms WHERE norm_id = 'norm:419-2026-nd-cp:d35'").get();
const tt419D35 = n419D35 ? JSON.parse(n419D35.tui_tien_json) : null;
const n419D45 = ngFix.db.prepare("SELECT impact_flags, loai_menh_de, tui_tien_json FROM legal_norms WHERE norm_id = 'norm:419-2026-nd-cp:d45'").get();
const tt419D45 = n419D45 ? JSON.parse(n419D45.tui_tien_json) : null;
const n90D81 = ngFix.db.prepare("SELECT impact_flags, loai_menh_de, tui_tien_json FROM legal_norms WHERE norm_id = 'norm:90-2026-nd-cp:d81'").get();
const tt90D81 = n90D81 ? JSON.parse(n90D81.tui_tien_json) : null;
const n90D84 = ngFix.db.prepare("SELECT impact_flags, loai_menh_de, tui_tien_json FROM legal_norms WHERE norm_id = 'norm:90-2026-nd-cp:d84'").get();
const tt90D84 = n90D84 ? JSON.parse(n90D84.tui_tien_json) : null;
const ocrMoneyVer = kiemChungTrichXuatTacDong({
  exact_quote: 'Phat tiền từ 1. 000. 000 đồng đến 3.000.000 đồng',
  claimed_numbers: [1000000, 3000000],
}, {
  verbatim_nfc: 'a) Phat tiền từ 1. 000. 000 đồng đến 3.000.000 đồng trong trường hợp hàng giả...',
  van_sha256: tinhVanTay('a) Phat tiền từ 1. 000. 000 đồng đến 3.000.000 đồng trong trường hợp hàng giả...'),
  unit_eid: 'vb:03-vbhn-bct-2025:d9',
}, null);
ngFix.close();
check(
  '(D11) Bắt đúng phạt 02 lần (169/2026 Đ19.5), OCR 1. 000. 000 đồng (03/VBHN Đ9) và khóa điều thẩm quyền 169/2026 Đ29..30, 102/2021 Đ4.11',
  Boolean((n169D19K5?.impact_flags || 0) & IMPACT_FLAGS.TT_01_PHAT_TIEN_TO_CHUC)
    && ((n169D30K2?.impact_flags || 0) & IMPACT_FLAGS.TT_01_PHAT_TIEN_TO_CHUC) === 0
    && tt169D29?.min_raw === 50000000
    && ((n102D4K11?.impact_flags || 0) & IMPACT_FLAGS.TT_01_PHAT_TIEN_TO_CHUC) === 0
    && (tt03?.khung_tien_vnd || []).includes(1000000)
    && ocrMoneyVer.ok === true,
  JSON.stringify({ n169D19K5, n169D30K2, tt169D29, n102D4K11, tt03Khung: tt03?.khung_tien_vnd?.slice(0, 4), ocrMoneyVer }),
);
check(
  '(D12) Thu hoạch #162: bắt đủ phạt tiền liệt kê "cụ thể như sau / theo một trong các mức sau đây: a) Từ X đến Y" (419/2026 Đ35/45, 90/2026 Đ81/84) và giữ CHE_TAI dù có "cơ quan có thẩm quyền" hay "60 ngày"',
  Boolean((n419D35?.impact_flags || 0) & IMPACT_FLAGS.TT_01_PHAT_TIEN_TO_CHUC)
    && tt419D35?.min_raw === 120000000 && tt419D35?.max_raw === 200000000
    && Boolean((n419D45?.impact_flags || 0) & IMPACT_FLAGS.TT_01_PHAT_TIEN_TO_CHUC)
    && tt419D45?.min_raw === 10000000 && tt419D45?.max_raw === 60000000
    && Boolean((n90D81?.impact_flags || 0) & IMPACT_FLAGS.TT_01_PHAT_TIEN_TO_CHUC)
    && n90D81?.loai_menh_de === 'CHE_TAI'
    && tt90D81?.min_raw === 1000000 && tt90D81?.max_raw === 15000000
    && Boolean((n90D84?.impact_flags || 0) & IMPACT_FLAGS.TT_01_PHAT_TIEN_TO_CHUC)
    && tt90D84?.min_raw === 1000000 && tt90D84?.max_raw === 5000000,
  JSON.stringify({ n419D35, tt419D35, n419D45, tt419D45, n90D81, tt90D81, n90D84, tt90D84 }),
);

// 11. (D13) Thu hoạch #256: bắt chậm nộp phạt 0,05% (Luật XLVPHC Đ78), phân loại QUYEN_MIEN cho 108/2025 Đ36 (giữ KHAC_PHUC Đ16), bảo toàn giảm 10% phạt (102/2021) & không bắn nhầm 0,05% phi phạt hay thuế suất 15%/17%
const ng256 = taoBoChiMucDoThiQuyPham();
ng256.napTuKho({ so, dieuKhoanDist: dk });
const n15D78 = ng256.db.prepare("SELECT impact_flags, tui_tien_json FROM legal_norms WHERE norm_id = 'norm:15-2012-qh13:d78'").get();
const n108D36 = ng256.db.prepare("SELECT loai_menh_de, impact_flags FROM legal_norms WHERE norm_id = 'norm:108-2025-qh15:d36'").get();
const n108D16 = ng256.db.prepare("SELECT loai_menh_de, impact_flags FROM legal_norms WHERE norm_id = 'norm:108-2025-qh15:d16'").get();
const n102D2K3 = ng256.db.prepare("SELECT tui_tien_json FROM legal_norms WHERE norm_id = 'norm:102-2021-nd-cp:d2:k3'").get();
const n63D13K3 = ng256.db.prepare("SELECT impact_flags FROM legal_norms WHERE norm_id = 'norm:63-2026-tt-bnnmt:d13:k3'").get();
const n17D14 = ng256.db.prepare("SELECT impact_flags FROM legal_norms WHERE norm_id = 'norm:17-2020-nd-cp:d14'").get();
const n320D11K4 = ng256.db.prepare("SELECT tui_tien_json FROM legal_norms WHERE norm_id = 'norm:320-2025-nd-cp:d11:k4'").get();
const tt320D11K4 = n320D11K4 ? JSON.parse(n320D11K4.tui_tien_json) : null;
const n46D27 = ng256.db.prepare("SELECT tui_tien_json FROM legal_norms WHERE norm_id = 'norm:46-2020-nd-cp:d27'").get();
const tt46D27 = n46D27 ? JSON.parse(n46D27.tui_tien_json) : null;
ng256.close();
check(
  '(D13) Thu hoạch #256: bắt TT_02 chậm nộp phạt 0,05% (15/2012 Đ78), 108/2025 Đ36=QUYEN_MIEN (Đ16=KHAC_PHUC), giữ giảm 10% (102/2021), 0 dương tính giả 0,05% & lọc thuế suất 15%/17% / giảm còn 50%',
  Boolean((n15D78?.impact_flags || 0) & IMPACT_FLAGS.TT_02_TRUY_THU_CHAM_NOP_AN_DINH)
    && n108D36?.loai_menh_de === 'QUYEN_MIEN'
    && (n108D36?.impact_flags || 0) === 0
    && n108D16?.loai_menh_de === 'KHAC_PHUC'
    && (JSON.parse(n102D2K3?.tui_tien_json || '{}')?.ty_le_phan_tram || []).length >= 2
    && !n63D13K3
    && !n17D14
    && (tt320D11K4?.ty_le_phan_tram?.length || 0) === 0
    && !tt46D27?.ty_le_phan_tram?.includes(50),
  JSON.stringify({ n15D78, n108D36, n108D16, n102D2K3, n63D13K3, n17D14, tt320D11K4, tt46D27 }),
);

// 12. (D14) Thu hoạch #368 (nghia-vu-dn p1): không đánh đồng "tạm dừng làm thủ tục hải quan" (SHTT TT_06) với cưỡng chế DD_04, bỏ điều khai báo chung 107/2016 Đ1, bỏ "không bị coi là vi phạm" 16/2023 Đ8 và cắt tiêu đề Mục 7 ở 108/2025 Đ23
const ng368 = taoBoChiMucDoThiQuyPham();
ng368.napTuKho({ so, dieuKhoanDist: dk });
const n13D2 = ng368.db.prepare("SELECT impact_flags FROM legal_norms WHERE norm_id = 'norm:13-2020-tt-btc:d2'").get();
const n54D73 = ng368.db.prepare("SELECT impact_flags FROM legal_norms WHERE norm_id = 'norm:54-2014-qh13:d73'").get();
const n06D1K4 = ng368.db.prepare("SELECT impact_flags FROM legal_norms WHERE norm_id = 'norm:06-2026-tt-btc:d1:k4'").get();
const n108D49 = ng368.db.prepare("SELECT impact_flags FROM legal_norms WHERE norm_id = 'norm:108-2025-qh15:d49'").get();
const n155D31 = ng368.db.prepare("SELECT impact_flags FROM legal_norms WHERE norm_id = 'norm:155-2016-tt-btc:d31'").get();
const n107D1 = ng368.db.prepare("SELECT impact_flags FROM legal_norms WHERE norm_id = 'norm:107-2016-qh13:d1'").get();
const n16D8 = ng368.db.prepare("SELECT impact_flags FROM legal_norms WHERE norm_id = 'norm:16-2023-qh15:d8'").get();
const n108D23 = ng368.db.prepare("SELECT impact_flags FROM legal_norms WHERE norm_id = 'norm:108-2025-qh15:d23'").get();
ng368.close();
check(
  '(D14) Thu hoạch #368: tách SHTT tạm dừng (TT_06) khỏi cưỡng chế thuế DD_04, giữ DD_04 cho 108/2025 Đ49 & 155/2016 Đ31, sạch 107/2016 Đ1, 16/2023 Đ8 & 108/2025 Đ23',
  ((n13D2?.impact_flags || 0) & IMPACT_FLAGS.DD_04_CUONG_CHE_DUNG_THU_TUC_HOA_DON_XUAT_CANH) === 0
    && ((n54D73?.impact_flags || 0) & IMPACT_FLAGS.DD_04_CUONG_CHE_DUNG_THU_TUC_HOA_DON_XUAT_CANH) === 0
    && Boolean((n54D73?.impact_flags || 0) & IMPACT_FLAGS.TT_06_KET_THONG_QUAN_LUU_KHO_KY_QUY)
    && ((n06D1K4?.impact_flags || 0) & IMPACT_FLAGS.DD_04_CUONG_CHE_DUNG_THU_TUC_HOA_DON_XUAT_CANH) === 0
    && Boolean((n06D1K4?.impact_flags || 0) & IMPACT_FLAGS.TT_06_KET_THONG_QUAN_LUU_KHO_KY_QUY)
    && Boolean((n108D49?.impact_flags || 0) & IMPACT_FLAGS.DD_04_CUONG_CHE_DUNG_THU_TUC_HOA_DON_XUAT_CANH)
    && Boolean((n155D31?.impact_flags || 0) & IMPACT_FLAGS.DD_04_CUONG_CHE_DUNG_THU_TUC_HOA_DON_XUAT_CANH)
    && !n107D1
    && !n16D8
    && (n108D23?.impact_flags || 0) === 0,
  JSON.stringify({ n13D2, n54D73, n06D1K4, n108D49, n155D31, n107D1, n16D8, n108D23 }),
);

// 13. (D15) Thu hoạch #370 & #371: lọc phủ định bác C/O (TT_04), câu thống kê/báo cáo Thủ tướng (TT_03), và ký quỹ/lưu kho bãi ngoài hải quan (TT_06)
const ng370 = taoBoChiMucDoThiQuyPham();
ng370.napTuKho({ so, dieuKhoanDist: dk });
const getFlags = (normId) => ng370.db.prepare('SELECT impact_flags FROM legal_norms WHERE norm_id = ?').get(normId)?.impact_flags || 0;
const f08D29 = getFlags('norm:08-2020-tt-bct:d29');
const f03D23 = getFlags('norm:03-2019-tt-bct:d23');
const f24D30 = getFlags('norm:24-2026-tt-bct:d30');
const f24D31 = getFlags('norm:24-2026-tt-bct:d31');
const f44D26 = getFlags('norm:44-2025-tt-bct:d26');
const f18D12 = getFlags('norm:18-2019-qd-ttg:d12');
const f14D12 = getFlags('norm:14-2026-vbhn-qd-bkhcn:d12');
const f91D12K2 = getFlags('norm:91-2026-tt-btc:d12:k2');
const f47D4 = getFlags('norm:47-2026-tt-bct:d4');
const f34D15 = getFlags('norm:34-2024-nd-cp:d15');
const f12D7 = getFlags('norm:12-2018-tt-bct:d7');
const f72D71 = getFlags('norm:72-2020-qh14:d71');
ng370.close();

check(
  '(D15) Thu hoạch #370/#371: sạch dương tính giả TT_04 phủ định (03/2019 Đ23, 24/2026 Đ30-31, 44/2025 Đ26), TT_03 thống kê (18/2019 & 14/2026 Đ12), TT_06 phi hải quan (91/2026 Đ12.2, 47/2026 Đ4, 34/2024 Đ15) & giữ dương tính thật (08/2020 Đ29, ký quỹ TNTX/phế liệu)',
  IMPACT_FLAGS.TT_03_TANG_VAT_TICH_THU_TIEU_HUY_TAI_XUAT === 4
    && IMPACT_FLAGS.TT_04_BAC_CO_MAT_UU_DAI_FTA === 8
    && IMPACT_FLAGS.TT_06_KET_THONG_QUAN_LUU_KHO_KY_QUY === 32
    && Boolean(f08D29 & IMPACT_FLAGS.TT_04_BAC_CO_MAT_UU_DAI_FTA)
    && (f03D23 & IMPACT_FLAGS.TT_04_BAC_CO_MAT_UU_DAI_FTA) === 0
    && (f24D30 & IMPACT_FLAGS.TT_04_BAC_CO_MAT_UU_DAI_FTA) === 0
    && (f24D31 & IMPACT_FLAGS.TT_04_BAC_CO_MAT_UU_DAI_FTA) === 0
    && (f44D26 & IMPACT_FLAGS.TT_04_BAC_CO_MAT_UU_DAI_FTA) === 0
    && (f18D12 & IMPACT_FLAGS.TT_03_TANG_VAT_TICH_THU_TIEU_HUY_TAI_XUAT) === 0
    && (f14D12 & IMPACT_FLAGS.TT_03_TANG_VAT_TICH_THU_TIEU_HUY_TAI_XUAT) === 0
    && (f91D12K2 & IMPACT_FLAGS.TT_06_KET_THONG_QUAN_LUU_KHO_KY_QUY) === 0
    && (f47D4 & IMPACT_FLAGS.TT_06_KET_THONG_QUAN_LUU_KHO_KY_QUY) === 0
    && (f34D15 & IMPACT_FLAGS.TT_06_KET_THONG_QUAN_LUU_KHO_KY_QUY) === 0
    && Boolean(f12D7 & IMPACT_FLAGS.TT_06_KET_THONG_QUAN_LUU_KHO_KY_QUY)
    && Boolean(f72D71 & IMPACT_FLAGS.TT_06_KET_THONG_QUAN_LUU_KHO_KY_QUY),
  JSON.stringify({ f08D29, f03D23, f24D30, f24D31, f44D26, f18D12, f14D12, f91D12K2, f47D4, f34D15, f12D7, f72D71 }),
);

// 14. (D16) Hồi quy đóng gói <= 8192 bytes: bảo vệ Ngăn 2 (>= 2 điều khoản nguồn A) và ưu tiên phả hệ chủ đạo dù pha_he_thay_the có 6 văn bản tên dài
const longName = (idx) => `Quy định chi tiết thi hành một số điều luật chuyên ngành hải quan, thuế, kiểm tra chuyên ngành và xử phạt vi phạm hành chính mở rộng đợt ${idx} `.padEnd(280, 'x');
const ngPack = taoBoChiMucDoThiQuyPham();
ngPack.napTuKho({ so, dieuKhoanDist: dk });
const d169K2 = raw169.find((x) => x.dieu === 10 && x.khoan === 2);
const d169K3 = raw169.find((x) => x.dieu === 10 && x.khoan === 3);
const d169K4 = raw169.find((x) => x.dieu === 10 && x.khoan === 4);
const packStress = dongGoiBangChungQuyetDinhMcp({
  store,
  normGraph: ngPack,
  chuThe: 'DOANH_NGHIEP',
  doTinCay: 'CAO',
  wikiKetQua: [{ tieu_de: 'Xử phạt khai sai và khai bổ sung hải quan' }],
  topDieuKhoan: [
    { ...d169K2, slug: '169-2026-nd-cp', so_hieu: '169/2026/NĐ-CP', tinh_trang: 'CON_HIEU_LUC' },
    { ...d169K3, slug: '169-2026-nd-cp', so_hieu: '169/2026/NĐ-CP', tinh_trang: 'CON_HIEU_LUC' },
    { ...d169K4, slug: '169-2026-nd-cp', so_hieu: '169/2026/NĐ-CP', tinh_trang: 'CON_HIEU_LUC' },
  ],
  vanBanLienQuan: [
    { so_hieu: '169/2026/NĐ-CP', slug: '169-2026-nd-cp', tinh_trang: 'CON_HIEU_LUC', hieu_luc_tu: '2026-07-01' },
    { so_hieu: '121/2025/TT-BTC', slug: '121-2025-tt-btc', tinh_trang: 'CON_HIEU_LUC' },
  ],
  phaHeLichSu: [
    { so_hieu: '07/2019/TT-BTC', ten: longName(1), tinh_trang: 'HET_HIEU_LUC', bi_thay_the_boi: ['121/2025/TT-BTC'] },
    { so_hieu: '11/2020/TT-BCT', ten: longName(2), tinh_trang: 'HET_HIEU_LUC', bi_thay_the_boi: ['14/2026/TT-BCT'] },
    { so_hieu: '128/2020/NĐ-CP', ten: 'Quy định xử phạt vi phạm hành chính trong lĩnh vực hải quan', tinh_trang: 'HET_HIEU_LUC', bi_thay_the_boi: ['169/2026/NĐ-CP'] },
    { so_hieu: '22/2019/TT-BTC', ten: longName(4), tinh_trang: 'HET_HIEU_LUC', bi_thay_the_boi: ['83/2026/TT-BTC'] },
    { so_hieu: '31/2020/TT-BCT', ten: longName(5), tinh_trang: 'HET_HIEU_LUC', bi_thay_the_boi: ['23/2024/TT-BCT'] },
    { so_hieu: '49/2010/TT-BTC', ten: longName(6), tinh_trang: 'HET_HIEU_LUC', bi_thay_the_boi: ['85/2026/TT-BTC', '121/2025/TT-BTC'] },
  ],
  mienBiChan: ['123/2020/NĐ-CP', '125/2020/NĐ-CP'],
  canhBaoList: ['Lưu ý 1: văn bản lịch sử', 'Lưu ý 2: cần đối chiếu thêm'],
});
ngPack.close();
const stressText = (packStress.ngan_2_bang_chung_nguyen_van_nguon_a || []).map((x) => x.noi_dung).join('\n');
check(
  '(D16) Gói MCP <= 8192 bytes ưu tiên phả hệ chủ đạo (128/2020 lên đầu) và giữ đủ >= 2 điều khoản Ngăn 2 (10% & 20%) dù pha_he_thay_the tên dài',
  packStress.so_byte_utf8 <= 8192
    && Buffer.byteLength(JSON.stringify(packStress), 'utf8') === packStress.so_byte_utf8
    && (packStress.ngan_2_bang_chung_nguyen_van_nguon_a || []).length >= 2
    && /10%/u.test(stressText)
    && /20%/u.test(stressText)
    && packStress.ngan_4_pha_he_va_canh_bao?.pha_he_thay_the?.[0]?.so_hieu === '128/2020/NĐ-CP',
  JSON.stringify({
    bytes: packStress.so_byte_utf8,
    n2Len: packStress.ngan_2_bang_chung_nguyen_van_nguon_a?.length,
    phaHe: packStress.ngan_4_pha_he_va_canh_bao?.pha_he_thay_the?.map((x) => [x.so_hieu, (x.ten || '').length]),
  }),
);

// (D17) Đồng bộ dk.phan ('quy-trinh') qua napTuKho không cần dk.id và truy vấn ngan_2 trả unit_eid có :p:quy-trinh
const dkNoId117 = {
  ...dk,
  nguyen_van_nguon_a: (dk.nguyen_van_nguon_a || []).map((vb) => (vb.slug !== '117-qd-chq-2026'
    ? vb
    : { ...vb, dieu_khoan: (vb.dieu_khoan || []).map(({ id: _drop, ...rest }) => rest) })),
};
const ng17 = taoBoChiMucDoThiQuyPham();
ng17.napTuKho({ so, dieuKhoanDist: dkNoId117 });
const count117 = ng17.db.prepare("SELECT COUNT(*) AS c FROM legal_units WHERE doc_slug = '117-qd-chq-2026'").get()?.c || 0;
ng17.close();
const store17 = await taoKhoTraCuu({ root: ROOT, distDir: join(tmpdir(), `plhq-d17-${Date.now()}`) });
const res117 = hoiPhapLuat(store17, 'Điều 1 Quy trình 117/QĐ-CHQ phạm vi điều chỉnh', {});
const top117 = res117?.goi_bang_chung_quyet_dinh?.ngan_2_bang_chung_nguyen_van_nguon_a?.[0];
check(
  '(D17) 117-qd-chq-2026 giữ đủ 41 điều trong legal_units khi khuyết dk.id và hoiPhapLuat trả :p:quy-trinh',
  count117 === 41
    && top117?.unit_eid === 'vb:117-qd-chq-2026:d:1:p:quy-trinh'
    && top117?.phan === 'quy-trinh',
  JSON.stringify({ count117, top117 }),
);

// (D18) Thu hoạch 16g #257: điều sửa đổi nhiều điều (28/2017 Đ2) không lây nhãn thẩm quyền sang khoản phạt tiền (28/2017 Đ2.42 vẫn bắt TT_01 & tui_tien)
const ng18 = taoBoChiMucDoThiQuyPham();
ng18.napTuKho({ so, dieuKhoanDist: dk });
const n28D2K42 = ng18.db.prepare("SELECT impact_flags, tui_tien_json FROM legal_norms WHERE norm_id = 'norm:28-2017-nd-cp:d2:k42'").get();
const tt28D2K42 = n28D2K42 ? JSON.parse(n28D2K42.tui_tien_json) : null;
ng18.close();
check(
  '(D18) Điều sửa đổi nhiều điều (28/2017 Đ2) không làm rơi túi tiền khoản sửa mức phạt (Đ2.42 giữ TT_01 1tr–10tr)',
  Boolean((n28D2K42?.impact_flags || 0) & IMPACT_FLAGS.TT_01_PHAT_TIEN_TO_CHUC)
    && tt28D2K42?.min_raw === 1000000
    && tt28D2K42?.max_raw === 10000000,
  JSON.stringify({ n28D2K42, tt28D2K42 }),
);

console.log(`\nHoàn tất test-norm-graph-mcp-pack-v2: PASS=${pass}, FAIL=${fail}`);
if (fail > 0) process.exit(1);
