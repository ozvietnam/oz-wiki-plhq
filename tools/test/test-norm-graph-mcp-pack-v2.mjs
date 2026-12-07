// Kiểm thử tích hợp (D1..D5) — Cây quy phạm xuyên trang, Đồ thị mệnh đề `do-thi-plhq@2`, Tường lửa miền, và Gói MCP <= 8 KB.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { napSo, ROOT } from '../lib/registry.mjs';
import { dungDieuKhoan } from '../lib/dieu-khoan-dist.mjs';
import { tinhVanTay } from '../lib/van-tay.mjs';
import {
  taoBoChiMucDoThiQuyPham,
  xacDinhPhamViApDungVanBan,
  PHAM_VI_AP_DUNG,
} from '../lib/adapters/norm-graph-sqlite-adapter.mjs';
import { taoKhoTraCuu, hoiPhapLuat } from '../lib/tra-cuu-plhq.mjs';
import { CHUAN_NGU_MO_V2, kiemTraTrangConceptDirty } from '../lib/ngu-mo-plhq.mjs';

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

console.log(`\nHoàn tất test-norm-graph-mcp-pack-v2: PASS=${pass}, FAIL=${fail}`);
if (fail > 0) process.exit(1);
