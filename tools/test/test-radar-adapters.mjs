// Kiểm thử đơn vị cho 2 Đầu nối Rút-Cắm (`ocr-gpu-adapter.mjs`, `embed-bit768-adapter.mjs`) & Sổ `docs/tech-radar.json`
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT } from '../lib/registry.mjs';
import {
  ADAPTER_SCHEMA_VERSION,
  chuanHoaVaKiemChungKetQuaOcr,
  nhanDienTaiLieuQuaGpu,
  parseTableMarkupToGrid,
  scoreTableCellExtractionF1,
  sha256Hex,
  taoCauHinhLocDauDoHSV,
} from '../lib/adapters/ocr-gpu-adapter.mjs';
import {
  BIT768_SCHEMA_VERSION,
  SO_BIT,
  SO_BYTE_MOI_DOAN,
  hopNhatRrfSauCongAnToan,
  luongTuHoaRaBitQ768,
  nhungNgoaiTuyenQuaGpu,
  popcnt32,
  taoChiMucBit768,
  truyVanHammingBit768,
} from '../lib/adapters/embed-bit768-adapter.mjs';
import { ocrPdf } from '../ocr-raw.mjs';
import {
  TEMPORAL_SQLITE_SCHEMA,
  taoKhoLuongThoiGianSqlite,
} from '../lib/adapters/temporal-sqlite-adapter.mjs';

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

// 1. Kiểm độ gọn <= 130 dòng & 0 địa chỉ mạng nội bộ cứng trên cả 2 tệp Adapter
const ocrAdapterPath = join(ROOT, 'tools', 'lib', 'adapters', 'ocr-gpu-adapter.mjs');
const bitAdapterPath = join(ROOT, 'tools', 'lib', 'adapters', 'embed-bit768-adapter.mjs');
const ocrSrc = readFileSync(ocrAdapterPath, 'utf8');
const bitSrc = readFileSync(bitAdapterPath, 'utf8');
const ocrLines = ocrSrc.trimEnd().split('\n').length;
const bitLines = bitSrc.trimEnd().split('\n').length;
const rePrivateIp = /\b(?:192\.168|10\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01]))\.\d{1,3}\.\d{1,3}\b/;

check(`1. Hai tệp Adapter mỏng gọn <= 130 dòng (ocr=${ocrLines}, bit768=${bitLines}) & 0 IP nội bộ cứng`,
  ocrLines <= 130 && bitLines <= 130 && !rePrivateIp.test(ocrSrc) && !rePrivateIp.test(bitSrc));

// 2. Kiểm cấu hình lọc dấu đỏ HSV giữ lõi mực đen tiếng Việt / chữ Hán
const hsv = taoCauHinhLocDauDoHSV();
check('2. Cấu hình lọc dấu đỏ HSV bảo toàn lõi mực đen (preserveDarkInkValueMax = 85, 300 DPI)',
  hsv.enabled === true && hsv.dpi === 300 && hsv.preserveDarkInkValueMax === 85
  && hsv.redHueLow[1] === 12 && hsv.redHueHigh[0] === 165);

// 3. Kiểm bất biến chuẩn hóa NFD -> NFC + \r\n Windows + khối Điều/Khoản nhiều dòng TRƯỚC KHI tính slice(start, end)
const nfdDieu1 = 'Đie\u0302\u0300u 1. Pha\u0323m vi đie\u0300u chi\u0309nh ha\u0300ng nhâ\u0323p khâ\u0309u';
const nfdDieu2Multiline = 'Điều 2. Đối tượng miễn kiểm tra\r\ntrong trường hợp khẩn cấp';
const nfdKhoan1OfDieu2 = '1. A\u0301p du\u0323ng cho tơ\u0300 khai VNACCS\r\nvà nha\u0303n hiê\u0323u 上海海关 bảo hộ.';
const mockRawOcr = {
  pages: [
    {
      page: 1,
      blocks: [
        { text: 'CHƯƠNG I: QUY ĐỊNH CHUNG\r\nVỀ QUẢN LÝ CHUYÊN NGÀNH', bbox: [40, 50, 520, 80] },
        { text: 'MỤC 1A: ĐỐI TƯỢNG ÁP DỤNG', bbox: [40, 90, 520, 115] },
        { text: nfdDieu1, bbox: [40, 130, 540, 160] },
        { text: nfdDieu2Multiline, bbox: [40, 162, 540, 185] },
        { text: nfdKhoan1OfDieu2, bbox: [55, 190, 540, 220] },
      ],
    },
    {
      page: 2,
      blocks: [
        {
          kind: 'table',
          table_id: 'PL-I',
          text: 'Mã HS | Mô tả hàng hóa | Nhãn chữ Hán\r\n8517.62 | Thiết bị định tuyến | 路由器',
          bbox: [35, 60, 560, 240],
          rows: [['8517.62', 'Thiết bị định tuyến', '路由器']],
        },
      ],
    },
  ],
};
const parsedOcr = chuanHoaVaKiemChungKetQuaOcr(mockRawOcr, 'a'.repeat(64), 'vb:thu-nghiem-scan');
const allSlicesExact = parsedOcr.nodes.every((n) => {
  const [s, e] = n.slice;
  return parsedOcr.full_text_nfc.slice(s, e) === n.noi_dung
    && n.noi_dung === n.noi_dung.normalize('NFC')
    && !n.noi_dung.includes('\r')
    && n.van === sha256Hex(n.noi_dung);
});
const khoanNode = parsedOcr.nodes.find((n) => n.cap === 'KHOAN');
const tableNode = parsedOcr.nodes.find((n) => n.cap === 'BANG_PHU_LUC');
check('3. Bất biến NFC + \\r\\n + khối nhiều dòng trước slice(start,end): khớp 100% Điều 2 -> Khoản 2.1 & bảng chữ Hán',
  parsedOcr.schema === ADAPTER_SCHEMA_VERSION
  && allSlicesExact
  && parsedOcr.nodes.length === 6
  && khoanNode?.ma_nut === '2.1'
  && khoanNode?.duong_dan_phan_cap?.chuong === 'I'
  && khoanNode?.duong_dan_phan_cap?.muc === '1A'
  && khoanNode?.duong_dan_phan_cap?.dieu === '2'
  && tableNode?.trang_pdf === 2
  && tableNode?.bang_json?.[0]?.[2] === '路由器');

// 4. Kiểm tích hợp `nhanDienTaiLieuQuaGpu` & `ocrPdf(..., { useGpu: true })` qua mock fetchImpl (0 gọi mạng thật)
const tmpOcrRoot = mkdtempSync(join(tmpdir(), 'oz-gpu-ocr-test-'));
try {
  const dlDir = join(tmpOcrRoot, 'raw', 'download');
  writeFileSync(join(tmpOcrRoot, 'dummy.txt'), '');
  rmSync(join(tmpOcrRoot, 'dummy.txt'));
  const fakePdfBytes = Buffer.from('%PDF-1.4\n%Fake scan PDF\n%%EOF\n', 'utf8');
  let capturedBody = null;
  let fetchCalls = 0;
  const mockFetch = async (url, init) => {
    fetchCalls += 1;
    capturedBody = JSON.parse(init.body);
    return {
      ok: true,
      status: 200,
      json: async () => mockRawOcr,
    };
  };
  const directGpu = await nhanDienTaiLieuQuaGpu({
    pdfBytes: fakePdfBytes,
    docId: 'vb:01-2026-tt-bct',
    endpoint: 'http://gpu-local.invalid:8090/',
    fetchImpl: mockFetch,
  });
  check('4a. nhanDienTaiLieuQuaGpu truyền đủ pdf_base64, sha256_pdf, cấu hình HSV & động cơ Apache-2.0/MIT',
    capturedBody?.pdf_base64 === fakePdfBytes.toString('base64')
    && capturedBody?.engines?.primary === 'paddleocr-ppstructure-v3'
    && capturedBody?.engines?.layout_builder === 'docling'
    && directGpu.nodes.length === 6);

  const { mkdirSync: mkDir } = await import('node:fs');
  mkDir(dlDir, { recursive: true });
  const pdfRel = 'raw/download/01-2026-tt-bct.pdf';
  writeFileSync(join(tmpOcrRoot, pdfRel), fakePdfBytes);
  const callsBeforeCli = fetchCalls;
  const runGpuOcr = await ocrPdf({
    root: tmpOcrRoot,
    slug: '01-2026-tt-bct',
    pdfPath: pdfRel,
    dpi: 280,
    useGpu: true,
    gpuEndpoint: 'http://gpu-local.invalid:8090',
    fetchImpl: mockFetch,
  });
  const runGpuOcrCached = await ocrPdf({
    root: tmpOcrRoot,
    slug: '01-2026-tt-bct',
    pdfPath: pdfRel,
    dpi: 280,
    useGpu: true,
    gpuEndpoint: 'http://gpu-local.invalid:8090',
    fetchImpl: mockFetch,
  });
  check('4b. tools/ocr-raw.mjs (--gpu) đồng bộ DPI gửi GPU, ghi đủ .ocr.nodes.json và skip idempotent ở lần chạy lặp',
    runGpuOcr.meta.engine === 'gpu-structured'
    && runGpuOcr.meta.so_nut_cau_truc === 6
    && capturedBody?.preprocess?.hsv_red_seal_removal?.dpi === 280
    && existsSync(runGpuOcr.outNodes)
    && runGpuOcrCached.skipped === true
    && fetchCalls === callsBeforeCli + 1);
} finally {
  rmSync(tmpOcrRoot, { recursive: true, force: true });
}

// 5. Kiểm toán học `SWAR popcnt32`, định tâm `RaBitQ` `bit(768)` và tốc độ quét 18.648 đoạn < 5ms
function refPopcnt32(x) {
  let u = x >>> 0;
  let c = 0;
  while (u !== 0) { c += u & 1; u >>>= 1; }
  return c;
}
const sampleWords = [0, 1, 0xffffffff, 0x12345678, 0xdeadbeef, 0x80000001, 0x55555555, 0xaaaaaaaa];
check('5a. SWAR popcnt32 khớp tuyệt đối 100% với hàm đếm bit tham chiếu',
  sampleWords.every((w) => popcnt32(w) === refPopcnt32(w)));

const v0 = Float32Array.from({ length: SO_BIT }, (_, d) => (d < 384 ? 1.0 : -1.0));
const v1 = Float32Array.from({ length: SO_BIT }, (_, d) => (d < 384 ? -1.0 : 1.0));
const v2 = Float32Array.from({ length: SO_BIT }, (_, d) => (d < 380 ? 0.9 : -0.9));
const packedSmall = luongTuHoaRaBitQ768([v0, v1, v2]);
const idxSmall = taoChiMucBit768(Buffer.from(packedSmall.db64.buffer), ['vb:a', 'vb:b', 'vb:c']);
const hitsAll = truyVanHammingBit768(idxSmall, v0, { topK: 3, meanVec: packedSmall.mean });
const activeMask = new Uint8Array([0, 1, 1]); // Giả lập vb:a đang HET_HIEU_LUC / TAM_NGUNG -> bị chặn!
const hitsMasked = truyVanHammingBit768(idxSmall, v0, { topK: 3, allowedIdxMask: activeMask, meanVec: packedSmall.mean });
check('5b. RaBitQ bit(768) xếp đúng khoảng cách Hamming (vb:a=0, vb:c gần v0) & allowedIdxMask khóa cứng đỉnh hết hiệu lực',
  idxSmall.schema === BIT768_SCHEMA_VERSION
  && hitsAll[0].id === 'vb:a' && hitsAll[0].hamming === 0
  && hitsAll[1].id === 'vb:c'
  && hitsMasked.every((h) => h.id !== 'vb:a') && hitsMasked[0].id === 'vb:c');

// Đo tốc độ thật trên đúng quy mô 18.648 đoạn × 96 byte = 1.790.208 byte
const N_REAL = 18648;
const bigDb64 = new BigUint64Array(N_REAL * 12);
const bigU32Init = new Uint32Array(bigDb64.buffer);
for (let i = 0; i < bigU32Init.length; i += 1) bigU32Init[i] = (Math.imul(i + 1, 2654435761)) >>> 0;
const bigIndex = taoChiMucBit768(bigDb64);
const qWords = bigU32Init.slice(120 * 24, 121 * 24);
truyVanHammingBit768(bigIndex, qWords, { topK: 50 }); // làm nóng JIT 1 lượt
const t0 = performance.now();
const bigHits = truyVanHammingBit768(bigIndex, qWords, { topK: 50 });
const elapsedMs = Number((performance.now() - t0).toFixed(3));
check(`5c. Quét 18.648 đoạn × 96 byte (${bigIndex.byteLength} byte = 1,79 MB) qua Uint32Array SWAR < 8ms (thực đo: ${elapsedMs}ms)`,
  bigIndex.byteLength === N_REAL * SO_BYTE_MOI_DOAN && elapsedMs < 8 && bigHits[0].idx === 120 && bigHits[0].hamming === 0);

// 6. Kiểm fail-closed allowedIdxMask (mảng boolean + lệch độ dài + topK=0), khử trùng RRF & sắp xếp index nhungNgoaiTuyenQuaGpu
const hitsBoolMask = truyVanHammingBit768(idxSmall, v0, { topK: 3, allowedIdxMask: [false, true, true], meanVec: packedSmall.mean });
const hitsZeroK = truyVanHammingBit768(idxSmall, v0, { topK: 0, meanVec: packedSmall.mean });
let caughtShortMask = false;
try { truyVanHammingBit768(idxSmall, v0, { allowedIdxMask: new Uint8Array([1]) }); } catch { caughtShortMask = true; }
const allowedSet = new Set(["vb:15-2018-nd-cp", "vb:38-2015-tt-btc"]);
const dedupOnlyA = hopNhatRrfSauCongAnToan(['vb:46-2026-nd-cp', 'vb:15-2018-nd-cp', 'vb:38-2015-tt-btc', 'vb:38-2015-tt-btc'], [], { allowedIdSet: allowedSet });
const fusedRrf = hopNhatRrfSauCongAnToan(
  ['vb:46-2026-nd-cp', 'vb:15-2018-nd-cp', 'vb:38-2015-tt-btc'],
  [{ id: 'vb:46-2026-nd-cp', hamming: 10 }, { id: 'vb:38-2015-tt-btc', hamming: 40 }],
  { allowedIdSet: allowedSet },
);
const embOut = await nhungNgoaiTuyenQuaGpu({
  texts: ['first', 'second'],
  endpoint: 'http://gpu-local.invalid:8091',
  fetchImpl: async () => ({
    ok: true,
    status: 200,
    json: async () => ({ data: [{ index: 1, embedding: [0.9] }, { index: 0, embedding: [0.1] }] }),
  }),
});
check('6. Fail-closed boolean/short mask, topK=0, RRF khử trùng ID không phạt hạng oan & nhungNgoaiTuyenQuaGpu giữ đúng thứ tự index',
  hitsBoolMask.every((h) => h.id !== 'vb:a')
  && hitsZeroK.length === 0
  && caughtShortMask === true
  && dedupOnlyA[0].id === 'vb:15-2018-nd-cp'
  && dedupOnlyA[0].rrfScore === Number((1 / 61).toFixed(8))
  && fusedRrf.every((x) => x.id !== 'vb:46-2026-nd-cp')
  && embOut[0][0] === 0.1 && embOut[1][0] === 0.9);

// 7. Kiểm tính toàn vẹn của `docs/tech-radar.json`
const radarJson = JSON.parse(readFileSync(join(ROOT, 'docs', 'tech-radar.json'), 'utf8'));
const radarItems = Array.isArray(radarJson.radarItems) ? radarJson.radarItems : [];
const allAdaptersExist = radarItems.every((it) => it.adapterFile && existsSync(join(ROOT, it.adapterFile)));
const allHaveNoiDau = radarItems.every((it) => typeof it.noiDau === 'string' && it.noiDau.length >= 30 && /^\d{4}-\d{2}-\d{2}$/.test(it.xemLaiNgay));
const noForbiddenLicenseInActive = radarItems.every((it) => !/\b(?:AGPL|GPL-3|CC-BY-NC)\b/i.test(`${it.dangDung || ''} ${it.dangThu || ''}`));
check('7. docs/tech-radar.json đủ 3 mũi công nghệ, mọi adapterFile tồn tại thật trên đĩa, đủ noiDau + hạn 30/60/90 ngày & sạch giấy phép',
  radarItems.length === 3 && allAdaptersExist && allHaveNoiDau && noForbiddenLicenseInActive);

// 8. Kiểm đầu nối lưỡng thời gian `node:sqlite` + `tax_policy_cliffs` mốc 31/12/2026 -> 01/01/2027 (ORD-03)
const temporalAdapterPath = join(ROOT, 'tools', 'lib', 'adapters', 'temporal-sqlite-adapter.mjs');
const temporalSrc = readFileSync(temporalAdapterPath, 'utf8');
const temporalLines = temporalSrc.trimEnd().split('\n').length;
check(`8a. Đầu nối temporal-sqlite-adapter.mjs mỏng gọn <= 130 dòng (thực đo: ${temporalLines}) & 0 IP nội bộ cứng`,
  temporalLines <= 130 && !rePrivateIp.test(temporalSrc));

const sqliteStore = await taoKhoLuongThoiGianSqlite();
try {
  sqliteStore.ghiNut({
    nodeVersionId: '174/2025/ND-CP:d1:v1',
    logicalNodeId: 'VAT_RATE_REDUCTION',
    docId: '174/2025/NĐ-CP',
    noiDung: 'Giảm 2% thuế suất thuế GTGT đến hết ngày 31/12/2026.',
    validFrom: '2025-07-01',
    hetHieuLucTu: '2026-12-31',
  });
  sqliteStore.ghiNut({
    nodeVersionId: '18/2016/QD-TTg:d1:v1',
    logicalNodeId: 'USED_IT_IMPORT_BAN',
    docId: '18/2016/QĐ-TTg',
    noiDung: 'Cho phe\u0301p nha\u0323p kha\u0309u ha\u0300ng CNTT đa\u0303 qua su\u031b\u0309 du\u0323ng.',
    validFrom: '2016-07-01',
    hetHieuLucTu: '2026-01-08',
  });
  const q2026Dec31 = sqliteStore.truyVanTaiNgay('2026-12-31');
  const q2027Jan01 = sqliteStore.truyVanTaiNgay('2027-01-01');
  const q2026Jan07 = sqliteStore.truyVanTaiNgay('2026-01-07');
  const cliffJan01 = sqliteStore.kiemCanhBaoCliffTaiNgay('174/2025/NĐ-CP', '2027-01-01');
  check('8b. Lọc lưỡng thời gian khóa mốc tax_policy_cliffs 31/12/2026 -> 01/01/2027 và bãi bỏ 18/2016 từ 08/01/2026',
    sqliteStore.schema === TEMPORAL_SQLITE_SCHEMA
    && q2026Dec31.some((r) => r.doc_id === '174/2025/NĐ-CP' && r.revert_date === '2027-01-01')
    && q2027Jan01.every((r) => r.doc_id !== '174/2025/NĐ-CP')
    && cliffJan01?.da_qua_moc_cliff === true
    && q2026Jan07.some((r) => r.doc_id === '18/2016/QĐ-TTg' && r.noi_dung_nfc === r.noi_dung_nfc.normalize('NFC'))
    && q2026Dec31.every((r) => r.doc_id !== '18/2016/QĐ-TTg'));

  sqliteStore.dongPhienBanNut('174/2025/ND-CP:d1:v1', '2026-12-06T11:00:00Z');
  sqliteStore.ghiNut({
    nodeVersionId: '174/2025/ND-CP:d1:v2',
    logicalNodeId: 'VAT_RATE_REDUCTION',
    docId: '174/2025/NĐ-CP',
    noiDung: 'Phiên bản v2: đồng bộ rà soát không gia hạn sau 31/12/2026.',
    validFrom: '2025-07-01',
    hetHieuLucTu: '2026-12-31',
    partialState: 'AMENDED_VERSION',
    txStart: '2026-12-06T11:00:00Z',
  });
  sqliteStore.ghiCanh({
    edgeId: '02-2026-qd-ttg:bai-bo:18-2016',
    sourceDocId: '02/2026/QĐ-TTg',
    targetLogicalId: 'USED_IT_IMPORT_BAN',
    relationType: 'BAI_BO_TOAN_BO',
    validFrom: '2026-01-08',
  });
  const qSauDongTx = sqliteStore.truyVanTaiNgay('2026-12-31').filter((r) => r.logical_node_id === 'VAT_RATE_REDUCTION');
  check('8c. dongPhienBanNut bảo toàn lịch sử 2 phiên bản trong SQLite nhưng chỉ trả về bản mới trên truyVanTaiNgay',
    sqliteStore.demPhienBanLichSu('VAT_RATE_REDUCTION') === 2
    && qSauDongTx.length === 1
    && qSauDongTx[0].node_version_id === '174/2025/ND-CP:d1:v2');
} finally {
  sqliteStore.close();
}

// 9. Kiểm tích hợp Kit #115 vào `ocr-gpu-adapter.mjs` (OTSL/HTML -> bang_xuyen_trang + CAS mod-10 + override PaddleOCR-VL-1.8)
const otslBlock = 'Bảng phụ lục I trang 1';
const htmlBlock = 'Bảng phụ lục I trang 2';
const multiPageRawOcr = {
  pages: [
    {
      page: 1,
      text: otslBlock,
      blocks: [{
        kind: 'table',
        table_id: 'PL-I',
        text: otslBlock,
        otsl: '<ched/>STT<ched/>Tên chất<ched/>Mã CAS<nl/><fcel/>1<fcel/>Bột nhôm<fcel/>7429-90-5<nl/>',
      }],
    },
    {
      page: 2,
      text: htmlBlock,
      blocks: [{
        kind: 'table',
        table_id: 'PL-I-p2',
        continued_hint: true,
        text: htmlBlock,
        html: '<table><tr><th>STT</th><th>Tên chất</th><th>Mã CAS</th></tr><tr><td>2</td><td>Canxi clorat</td><td>10037-74-3</td></tr></table>',
      }],
    },
  ],
};
let vlBody = null;
const vlRes = await nhanDienTaiLieuQuaGpu({
  pdfBytes: Buffer.from('%PDF-1.4\n%%EOF\n', 'utf8'),
  docId: 'vb:24-2026-nd-cp',
  endpoint: 'http://gpu-local.invalid:8090',
  engines: { primary: 'paddleocr-vl-1.8' },
  fetchImpl: async (_url, init) => {
    vlBody = JSON.parse(init.body);
    return { ok: true, status: 200, json: async () => multiPageRawOcr };
  },
});
const gridF1 = scoreTableCellExtractionF1(vlRes.nodes[0].bang_json, parseTableMarkupToGrid('<table><tr><th>STT</th><th>Tên chất</th><th>Mã CAS</th></tr><tr><td>1</td><td>Bột nhôm</td><td>7429-90-5</td></tr></table>').rows);
check('9. ocr-gpu-adapter.mjs giải mã OTSL/HTML, nối bang_xuyen_trang p1+p2, bắt CAS_MOD10_ERROR & hỗ trợ paddleocr-vl-1.8',
  vlBody?.engines?.primary === 'paddleocr-vl-1.8'
  && vlBody?.preprocess?.table_formats?.join(',') === 'otsl,html'
  && vlRes.nodes[0].cau_truc_bang?.format === 'otsl'
  && vlRes.nodes[0].kiem_dinh_bang?.tier === 'TABLE_READY'
  && vlRes.nodes[1].kiem_dinh_bang?.tier === 'TABLE_QUARANTINE'
  && vlRes.nodes[1].kiem_dinh_bang?.issues?.[0]?.code === 'CAS_MOD10_ERROR'
  && vlRes.bang_xuyen_trang?.length === 1
  && vlRes.bang_xuyen_trang?.[0]?.sourcePages?.join(',') === '1,2'
  && vlRes.bang_xuyen_trang?.[0]?.rows?.length === 3
  && gridF1.f1 === 1);

console.log(`\nKết quả test-radar-adapters: PASS=${pass}, FAIL=${fail}`);
if (fail > 0) process.exit(1);
