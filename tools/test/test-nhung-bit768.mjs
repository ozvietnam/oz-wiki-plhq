// Cổng kiểm offline (CI-safe) cho kho vector nhị phân bit(768) (`data/embed-bit768/plhq-bit768.{bin,meta.json}`),
// tốc độ Hamming SWAR < 15ms, bao phủ 100% điểm neo SHA-256, nhúng gia tăng `--gia-tang`, và hằng rào sau 3 cổng an toàn.
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { napSo, ROOT } from '../lib/registry.mjs';
import { dungDieuKhoan, docDieuKhoanDayDu } from '../lib/dieu-khoan-dist.mjs';
import { dungThuTucChuyenNganh } from '../lib/thu-tuc-chuyen-nganh.mjs';
import { dungXuatXuFta } from '../lib/xuat-xu-fta.mjs';
import { dungPhongVeThuongMai } from '../lib/phong-ve-thuong-mai.mjs';
import { napSuaDoiDieu } from '../lib/sua-doi-dieu.mjs';
import { quetLechVanTayDieuKhoan } from '../lib/ngu-mo-plhq.mjs';
import { idDieuKhoan, tinhVanTay } from '../lib/van-tay.mjs';
import {
  BIT768_SCHEMA_VERSION,
  SO_BIT,
  SO_BYTE_MOI_DOAN,
  hopNhatRrfSauCongAnToan,
  napChiMucBit768TuKho,
  nhungNgoaiTuyenQuaGpu,
  truyVanHammingBit768,
} from '../lib/adapters/embed-bit768-adapter.mjs';
import { chayNhungBit768, chuanHoaTenMoHinhMeta, docCauHinh9Router, kiemTraRecallBit768, nhungTheoLoAnToan, taoVectorMock768, thuThapMucNhungBit768, tongHopKetQuaNhung } from '../nhung-bit768.mjs';

let pass = 0;
let fail = 0;
function check(label, cond, detail = '') {
  if (cond) {
    console.log(`PASS ${label}`);
    pass += 1;
  } else {
    console.error(`FAIL ${label}${detail ? ` — ${detail}` : ''}`);
    fail += 1;
  }
}

// 1. Tồn tại tệp plhq-bit768.bin & plhq-bit768.meta.json, đúng kích thước N * 96, N >= 9500, không trùng ID
const embedDir = join(ROOT, 'data', 'embed-bit768');
const binPath = join(embedDir, 'plhq-bit768.bin');
const metaPath = join(embedDir, 'plhq-bit768.meta.json');
check('1a. Tồn tại plhq-bit768.bin & plhq-bit768.meta.json', existsSync(binPath) && existsSync(metaPath));

const index = napChiMucBit768TuKho(ROOT);
const uniqIds = new Set(index.ids);
const noRawFloatsInItems = index.items.every((it) => it && !('embedding' in it) && !('vector' in it));
check(
  `1b. Kho bit768 hợp lệ: N=${index.N} (>=9500), byteLength=${index.byteLength} (=${index.N}*96), 0 trùng ID, mean=768, không lưu float thô`,
  index.schema === BIT768_SCHEMA_VERSION
    && index.N >= 9500
    && index.byteLength === index.N * SO_BYTE_MOI_DOAN
    && uniqIds.size === index.N
    && index.mean instanceof Float64Array
    && index.mean.length === SO_BIT
    && noRawFloatsInItems,
  JSON.stringify({ N: index.N, bytes: index.byteLength, uniq: uniqIds.size }),
);

// 2. Bao phủ 100% điểm neo điều khoản trong quetLechVanTayDieuKhoan và khớp SHA-256
const so = napSo(ROOT);
const dk = dungDieuKhoan(so, ROOT);
const tt = dungThuTucChuyenNganh(so, ROOT);
const fta = dungXuatXuFta(so, ROOT);
const pvtm = dungPhongVeThuongMai(so, ROOT);
const sdd = napSuaDoiDieu(ROOT);
const quetRes = quetLechVanTayDieuKhoan(so, ROOT, undefined, { dieuKhoan: dk, thuTuc: tt, xuatXuFta: fta, pvtm, suaDoiDieu: sdd });

const byId = new Map();
const byCapDieu = new Map();
for (const vb of dk.nguyen_van_nguon_a || []) {
  for (const c of vb.dieu_khoan || []) {
    const id = c.id || idDieuKhoan(vb.slug, c.dieu, c.khoan, c.diem, c.phan);
    const rec = { ...c, id };
    byId.set(id, rec);
    const cap = idDieuKhoan(vb.slug, c.dieu, null, null, c.phan);
    if (!byCapDieu.has(cap)) byCapDieu.set(cap, []);
    byCapDieu.get(cap).push(rec);
  }
}
const { fullBySlug } = docDieuKhoanDayDu(ROOT);
for (const [slug, clauses] of fullBySlug.entries()) {
  for (const c of clauses || []) {
    const id = idDieuKhoan(slug, c.dieu, c.khoan ?? null, c.diem ?? null, c.phan ?? null);
    byId.set(id, { ...c, id, van: tinhVanTay(c.noi_dung || '') });
  }
}

const refIds = [];
for (const t of tt?.thu_tuc || []) {
  for (const hs of t.ho_so_bat_buoc || []) if (hs.id_dieu) refIds.push(hs.id_dieu);
  if (t.thoi_han_giai_quyet?.id_dieu) refIds.push(t.thoi_han_giai_quyet.id_dieu);
  for (const mg of t.truong_hop_mien_giam || []) if (mg.id_dieu) refIds.push(mg.id_dieu);
}
for (const qt of fta?.quy_tac_tham_dinh_co || []) {
  for (const cc of qt.can_cu_dieu_khoan || []) if (cc.id_dieu) refIds.push(cc.id_dieu);
}
for (const vv of pvtm?.vu_viec || []) {
  for (const qd of vv.quyet_dinh_hien_hanh || []) if (qd.id_dieu) refIds.push(qd.id_dieu);
}
for (const rec of sdd?.banGhi || []) {
  for (const td of rec.tac_dong || []) if (td.id_dieu_nguon && td.van_dieu_nguon) refIds.push(td.id_dieu_nguon);
}

const metaById = new Map(index.items.map((it) => [it.id, it]));
let missingAnchor = 0;
let shaMismatch = 0;
for (const idDieu of new Set(refIds)) {
  const metaIt = metaById.get(idDieu);
  if (!metaIt) { missingAnchor += 1; continue; }
  const hit = byId.get(idDieu) || (byCapDieu.get(idDieu)?.[0] ?? null);
  if (hit) {
    const actualSha = hit.van || tinhVanTay(hit.noi_dung || '');
    if (metaIt.sha256 !== actualSha) shaMismatch += 1;
  }
}
check(
  `2. Bao phủ 100% điểm neo quetLechVanTayDieuKhoan (${refIds.length} lượt / ${new Set(refIds).size} id_dieu) & 0 lệch SHA-256`,
  quetRes.tong_diem_kiem >= 2656 && quetRes.so_lech_van_tay === 0 && missingAnchor === 0 && shaMismatch === 0,
  JSON.stringify({ tongDiemKiem: quetRes.tong_diem_kiem, lech: quetRes.so_lech_van_tay, missingAnchor, shaMismatch }),
);

// 3. Tốc độ truyVanHammingBit768 quét toàn kho N mục < 15 ms
const qVec = taoVectorMock768('khai sai hàng hóa nhập khẩu bị phạt bao nhiêu tiền');
truyVanHammingBit768(index, qVec, { topK: 20, meanVec: index.mean }); // làm nóng JIT
const t0 = performance.now();
const hits = truyVanHammingBit768(index, qVec, { topK: 20, meanVec: index.mean });
const scanMs = Number((performance.now() - t0).toFixed(3));
check(
  `3. truyVanHammingBit768 quét toàn kho ${index.N} mục < 15ms (thực đo: ${scanMs}ms)`,
  scanMs < 15 && hits.length === 20 && hits[0].hamming <= hits[19].hamming,
  JSON.stringify({ scanMs, top1: hits[0] }),
);

// 4. Kiểm tra nhúng gia tăng (--gia-tang): chỉ gọi API lại cho mục đổi sha256
const tmpDir = mkdtempSync(join(tmpdir(), 'oz-bit768-inc-'));
try {
  const sampleItems = [
    { id: 'vb:a:d:1', loai: 'dieu_khoan', so_hieu: '1/2026/NĐ-CP', nguon: 'a', sha256: tinhVanTay('Điều 1'), text: 'search_document: Điều 1' },
    { id: 'vb:b:d:2', loai: 'dieu_khoan', so_hieu: '2/2026/NĐ-CP', nguon: 'b', sha256: tinhVanTay('Điều 2'), text: 'search_document: Điều 2' },
    { id: 'chunk#1', loai: 'wiki_chunk', so_hieu: '3/2026/NĐ-CP', nguon: 'wiki/a.md', sha256: tinhVanTay('Đoạn 3'), text: 'search_document: Đoạn 3' },
  ];
  let embedCallTexts = [];
  const spyEmbed = async (batch) => {
    embedCallTexts.push(...batch);
    return batch.map((t) => taoVectorMock768(t));
  };
  const r1 = await chayNhungBit768({ outDir: tmpDir, itemsOverride: sampleItems, embedFn: spyEmbed, quiet: true });
  const r2 = await chayNhungBit768({ outDir: tmpDir, itemsOverride: sampleItems, giaTang: true, embedFn: spyEmbed, quiet: true });
  embedCallTexts = [];
  const updatedItems = [
    sampleItems[0],
    { ...sampleItems[1], sha256: tinhVanTay('Điều 2 đã sửa đổi'), text: 'search_document: Điều 2 đã sửa đổi' },
    sampleItems[2],
  ];
  const r3 = await chayNhungBit768({ outDir: tmpDir, itemsOverride: updatedItems, giaTang: true, embedFn: spyEmbed, quiet: true });
  check(
    '4. Nhúng gia tăng (--gia-tang): skip 0-call khi không đổi và chỉ gọi API đúng 1 mục khi đổi sha256',
    r1.api_calls_items === 3
      && r2.skipped === true && r2.api_calls_items === 0
      && r3.skipped === false && r3.api_calls_items === 1
      && embedCallTexts.length === 1 && embedCallTexts[0].includes('Điều 2 đã sửa đổi'),
    JSON.stringify({ r1: r1.api_calls_items, r2: r2.skipped, r3: r3.api_calls_items, embedCallTexts }),
  );
} finally {
  rmSync(tmpDir, { recursive: true, force: true });
}

// 5. Hằng rào hopNhatRrfSauCongAnToan không bao giờ để lọt ID ngoài allowedIdSet (expiredTop1=0, hsBoundaryLeak=0)
const allowedIdSet = new Set(['vb:169-2026-nd-cp:d:10:k:2', 'xu-phat-khai-sai-va-khai-bo-sung-hai-quan#1']);
const bitHitsDirty = [
  { id: 'vb:128-2020-nd-cp:d:8', hamming: 12 }, // HET_HIEU_LUC
  { id: 'hs-boundary-gir-1-apply', hamming: 18 }, // HS boundary
  { id: 'vb:169-2026-nd-cp:d:10:k:2', hamming: 42 },
];
const fused = hopNhatRrfSauCongAnToan(['xu-phat-khai-sai-va-khai-bo-sung-hai-quan#1', 'vb:128-2020-nd-cp:d:8'], bitHitsDirty, { allowedIdSet });
const leakedCount = fused.filter((x) => !allowedIdSet.has(x.id)).length;
check(
  '5. Hằng rào hopNhatRrfSauCongAnToan chặn 100% ID ngoài allowedIdSet (expiredTop1=0, hsBoundaryLeak=0)',
  leakedCount === 0 && fused.length === 2 && fused.every((x) => allowedIdSet.has(x.id)),
  JSON.stringify(fused),
);

// 6. Kiểm an ninh: 0 IP nội bộ / đường dẫn cá nhân cứng trong script, adapter, meta
const toolSrc = readFileSync(join(ROOT, 'tools', 'nhung-bit768.mjs'), 'utf8');
const adapterSrc = readFileSync(join(ROOT, 'tools', 'lib', 'adapters', 'embed-bit768-adapter.mjs'), 'utf8');
const metaRaw = readFileSync(metaPath, 'utf8');
const reLeak = /\b192\.168\.\d{1,3}\.\d{1,3}\b|OZ_9ROUTER_API_KEY\s*=\s*['"][^'"]+['"]|\/Users\/ozvietnamdesktop/u;
const metaJson = JSON.parse(metaRaw);
check(
  '6. An ninh: 0 IP 192.168.*, 0 khóa API cứng, 0 đường dẫn /Users/ozvietnamdesktop & 0 tiền tố gpu-5060/ trong meta',
  !reLeak.test(toolSrc)
    && !reLeak.test(adapterSrc)
    && !reLeak.test(metaRaw)
    && !String(metaJson?.model || '').startsWith('gpu-5060/'),
);

// 7. Hỗ trợ OZ_GPU_URL, 429/503 Retry-After, tương thích tiền tố gpu-5060/ & ghi --vao/--ket-qua/--tong-hop
const tmp7 = mkdtempSync(join(tmpdir(), 'test-bit768-7-'));
try {
  const cfgGpu = docCauHinh9Router({ env: { OZ_GPU_URL: 'http://127.0.0.1:11437' }, envFilePath: join(tmp7, 'missing.env') });
  let embedAttempt = 0;
  const sleeps7 = [];
  const vecs7 = await nhungTheoLoAnToan(['text a'], {
    model: 'nomic-embed-text-v2-moe:latest',
    endpoint: 'http://127.0.0.1:11437',
    minIntervalMs: 0,
    sleepImpl: async (ms) => { sleeps7.push(ms); },
    embedFn: async () => {
      embedAttempt += 1;
      if (embedAttempt === 1) {
        await nhungNgoaiTuyenQuaGpu({
          texts: ['text a'],
          model: 'nomic-embed-text-v2-moe:latest',
          endpoint: 'http://127.0.0.1:11437',
          fetchImpl: async () => new Response('busy', { status: 429, headers: { 'Retry-After': '3' } }),
        });
      }
      return [taoVectorMock768('text a')];
    },
  });
  const vao7 = join(tmp7, 'vao.jsonl');
  const kq7 = join(tmp7, 'ket-qua.jsonl');
  const it7 = [{ id: 'x:1', loai: 'dieu_khoan', sha256: tinhVanTay('x:1'), text: 'x:1' }];
  await chayNhungBit768({ outDir: tmp7, model: 'gpu-5060/nomic-embed-text-v2-moe:latest', itemsOverride: it7, embedFn: async (b) => b.map(taoVectorMock768), quiet: true });
  const rAlias = await chayNhungBit768({
    outDir: tmp7,
    model: 'nomic-embed-text-v2-moe:latest',
    giaTang: true,
    itemsOverride: it7,
    ketQuaPath: kq7,
    xuatVaoPath: vao7,
    embedFn: async () => { throw new Error('Không được gọi lại khi sha256 không đổi'); },
    quiet: true,
  });
  const sum7 = tongHopKetQuaNhung(kq7);
  const modelClean7 = chuanHoaTenMoHinhMeta('gpu-5060/nomic-embed-text-v2-moe:latest');
  check(
    '7. OZ_GPU_URL + 429 Retry-After + tương thích tên mô hình & --vao/--ket-qua/--tong-hop',
    cfgGpu.baseUrl === 'http://127.0.0.1:11437'
      && vecs7.length === 1 && sleeps7[0] === 3000
      && rAlias.skipped === true && sum7.dat === true && sum7.skip === 1
      && modelClean7 === 'nomic-embed-text-v2-moe:latest',
    JSON.stringify({ cfgGpu, sleeps7, rAlias, sum7, modelClean7 }),
  );

  // 8. 429 thiếu/rỗng Retry-After chờ 20s (tối đa 30p > 12 lần) & SIGTERM ngắt giữa chừng -> resume 0 trùng + nguyên tử .bin/.meta
  let attempt8 = 0;
  const sleeps8 = [];
  const vecs8 = await nhungTheoLoAnToan(['text b'], {
    model: 'nomic-embed-text-v2-moe:latest',
    endpoint: 'http://127.0.0.1:11437',
    minIntervalMs: 0,
    maxRetries: 2,
    sleepImpl: async (ms) => { sleeps8.push(ms); },
    embedFn: async () => {
      attempt8 += 1;
      if (attempt8 <= 14) {
        await nhungNgoaiTuyenQuaGpu({
          texts: ['text b'],
          model: 'nomic-embed-text-v2-moe:latest',
          endpoint: 'http://127.0.0.1:11437',
          fetchImpl: async () => new Response('busy', {
            status: attempt8 % 2 === 1 ? 429 : 503,
            headers: attempt8 % 2 === 1 ? {} : { 'Retry-After': '' },
          }),
        });
      }
      return [taoVectorMock768('text b')];
    },
  });

  const tmp8 = join(tmp7, 'resume-sub');
  const kq8 = join(tmp8, 'ket-qua.jsonl');
  const vao8 = join(tmp8, 'vao.jsonl');
  const it8 = [
    { id: 'r:1', loai: 'dieu_khoan', sha256: tinhVanTay('r:1'), text: 'r:1' },
    { id: 'r:2', loai: 'dieu_khoan', sha256: tinhVanTay('r:2'), text: 'r:2' },
    { id: 'r:3', loai: 'dieu_khoan', sha256: tinhVanTay('r:3'), text: 'r:3' },
  ];
  const stop8 = new AbortController();
  const seenCallsRun1 = [];
  const seenCallsRun2 = [];
  const r8a = await chayNhungBit768({
    outDir: tmp8,
    itemsOverride: it8,
    batchSize: 1,
    minIntervalMs: 0,
    ketQuaPath: kq8,
    xuatVaoPath: vao8,
    stopSignal: stop8.signal,
    sleepImpl: async () => {},
    embedFn: async (batch) => {
      seenCallsRun1.push(...batch);
      if (seenCallsRun1.length === 1) stop8.abort();
      return batch.map(taoVectorMock768);
    },
    quiet: true,
  });
  const binExistsMid = existsSync(join(tmp8, 'plhq-bit768.bin'));
  const r8b = await chayNhungBit768({
    outDir: tmp8,
    itemsOverride: it8,
    batchSize: 1,
    minIntervalMs: 0,
    ketQuaPath: kq8,
    xuatVaoPath: vao8,
    sleepImpl: async () => {},
    embedFn: async (batch) => {
      seenCallsRun2.push(...batch);
      return batch.map(taoVectorMock768);
    },
    quiet: true,
  });
  const sum8 = tongHopKetQuaNhung(kq8);
  const idx8 = napChiMucBit768TuKho(tmp7, {
    binPath: join(tmp8, 'plhq-bit768.bin'),
    metaPath: join(tmp8, 'plhq-bit768.meta.json'),
  });
  check(
    '8. 429/503 thiếu Retry-After chờ >= 20s (> 12 lần) & SIGTERM ngắt giữa chừng -> resume 0 trùng, nguyên tử .bin/.meta',
    vecs8.length === 1
      && sleeps8.length === 14 && sleeps8.every((ms) => ms === 20_000)
      && r8a.da_ngat_an_toan === true && !binExistsMid
      && r8b.da_ngat_an_toan === false
      && seenCallsRun1.length === 1 && seenCallsRun2.length === 2
      && !seenCallsRun2.includes('r:1')
      && sum8.trung_lap === 0 && sum8.tong_dong_duy_nhat === 3 && sum8.dat === true
      && idx8.N === 3,
    JSON.stringify({ sleeps8Len: sleeps8.length, s0: sleeps8[0], r8a, r8b, seenCallsRun1, seenCallsRun2, sum8 }),
  );

  // 9. --dry-run / dryRun: xuất vao.jsonl không cần OZ_GPU_URL hay gọi embed API
  const vao9 = join(tmp8, 'vao-dry.jsonl');
  const savedGpuUrl = process.env.OZ_GPU_URL;
  delete process.env.OZ_GPU_URL;
  let r9;
  try {
    r9 = await chayNhungBit768({
      outDir: tmp8,
      itemsOverride: it8,
      xuatVaoPath: vao9,
      dryRun: true,
      sleepImpl: async () => {},
      embedFn: async () => { throw new Error('Không được gọi embed khi dryRun'); },
      quiet: true,
    });
  } finally {
    if (savedGpuUrl !== undefined) process.env.OZ_GPU_URL = savedGpuUrl;
  }
  const vao9Raw = readFileSync(vao9, 'utf8');
  const vao9Lines = vao9Raw.trim().split(/\r?\n/).filter(Boolean);
  check(
    '9. dryRun xuất vao.jsonl đầy đủ không cần endpoint/GPU & sạch không sinh chuỗi giả 10/12 số',
    r9.che_do === 'dry_run' && r9.tong_muc === 3 && vao9Lines.length === 3
      && !/(?<!\d)(?:\+?84|0)(?:3|5|7|8|9)\d{8}(?!\d)|(?<!\d)0\d{11}(?!\d)/.test(vao9Raw),
    JSON.stringify({ r9, vao9LinesLen: vao9Lines.length }),
  );

  // 10. --khong-tien-to (bge-m3 / qwen3-embedding) bỏ tiền tố search_document: & kiemTraRecallBit768 hỗ trợ outDir/khongTienTo
  const itemsPrefix = thuThapMucNhungBit768(ROOT, undefined, { khongTienTo: false });
  const itemsNoPrefix = thuThapMucNhungBit768(ROOT, undefined, { khongTienTo: true });
  const seenRecallQueries = [];
  const recallOut10 = await kiemTraRecallBit768({
    root: ROOT,
    outDir: embedDir,
    limitQueries: 2,
    model: 'bge-m3:latest',
    khongTienTo: true,
    embedFn: async (batch) => {
      seenRecallQueries.push(...batch);
      return batch.map(taoVectorMock768);
    },
  });
  check(
    '10. khongTienTo bỏ search_document:/search_query: & kiemTraRecallBit768 hỗ trợ outDir/embedFn',
    itemsPrefix[0]?.text.startsWith('search_document: ')
      && itemsNoPrefix.length === itemsPrefix.length
      && !itemsNoPrefix[0]?.text.startsWith('search_document: ')
      && seenRecallQueries.length === 2
      && seenRecallQueries.every((q) => !q.startsWith('search_query: '))
      && recallOut10.tong_cau === 2,
    JSON.stringify({ p0: itemsPrefix[0]?.text.slice(0, 30), np0: itemsNoPrefix[0]?.text.slice(0, 30), seenRecallQueries, recallOut10 }),
  );

  // 11. kiemTraRecallBit768 nhận endpoint trực tiếp hoặc chế độ mock mà không cần 9router.env
  const recallOut11 = await kiemTraRecallBit768({
    root: ROOT,
    outDir: embedDir,
    limitQueries: 3,
    model: 'bge-m3:latest',
    khongTienTo: true,
    endpoint: 'http://127.0.0.1:11437',
    mock: true,
  });
  check('11. kiemTraRecallBit768 hỗ trợ endpoint & mock không phụ thuộc 9router.env', recallOut11.tong_cau === 3 && recallOut11.tong_muc === index.N);

  // 12. ADR-0046: mọi dòng ghi vào ket-qua.jsonl đều có trường boolean dat: true (xong và skip)
  const kq12 = join(tmp7, 'adr0046-kq.jsonl');
  const out12 = join(tmp7, 'adr0046-out');
  const mockItems12 = [
    { id: 'vb:test:d:1', loai: 'dieu_khoan', so_hieu: '1/2026/NĐ-CP', sha256: 'a'.repeat(64), text: 'Điều 1 test A' },
    { id: 'vb:test:d:2', loai: 'dieu_khoan', so_hieu: '1/2026/NĐ-CP', sha256: 'b'.repeat(64), text: 'Điều 2 test B' },
  ];
  await chayNhungBit768({ root: tmp7, outDir: out12, mock: true, itemsOverride: mockItems12, ketQuaPath: kq12, quiet: true });
  const kq12Skip = join(tmp7, 'adr0046-skip.jsonl');
  await chayNhungBit768({ root: tmp7, outDir: out12, mock: true, giaTang: true, itemsOverride: mockItems12, ketQuaPath: kq12Skip, quiet: true });
  const rows12 = readFileSync(kq12, 'utf8').trim().split(/\r?\n/).map((l) => JSON.parse(l));
  const rows12Skip = readFileSync(kq12Skip, 'utf8').trim().split(/\r?\n/).map((l) => JSON.parse(l));
  check(
    '12. ADR-0046: ket-qua.jsonl của nhung-bit768 ghi dat: true cho cả status xong lẫn skip',
    rows12.length === 2 && rows12.every((r) => r.status === 'xong' && r.dat === true)
      && rows12Skip.length === 2 && rows12Skip.every((r) => r.status === 'skip' && r.dat === true),
    JSON.stringify({ rows12, rows12Skip }),
  );
} finally {
  rmSync(tmp7, { recursive: true, force: true });
}

console.log(`\nHoàn tất test-nhung-bit768: PASS=${pass}, FAIL=${fail}`);
if (fail > 0) process.exit(1);
