// Kiểm thử đơn vị & tích hợp cho `tools/kiem-wiki-nguon-a-gpu.mjs`
// (bộ bẫy hiệu chuẩn, kiểm tất định 0-token, ghim bằng chứng byte, chạy tiếp không trùng `id`, chế độ sparse-checkout).
import { cpSync, existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { napSo, ROOT } from '../lib/registry.mjs';
import { dungDieuKhoan } from '../lib/dieu-khoan-dist.mjs';
import {
  chayKiemWikiNguonAGpu,
  chonDieuKhoanLienQuanWiki,
  docThamSoCliKiemWiki,
  kiemTraTatDinhWiki,
  parseFrontmatterVaThan,
  thuThapUngVienKiemWiki,
  tongHopKetQuaKiemWiki,
} from '../kiem-wiki-nguon-a-gpu.mjs';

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

// 1. Thu thập kho thật & bộ 6 ca bẫy + kiểm tra chọn điều khoản trong trần ngữ cảnh 16k
const so = napSo(ROOT);
const dk = dungDieuKhoan(so, ROOT, '2026-12-17');
const realCands = thuThapUngVienKiemWiki(so, ROOT, { loai: 'all', dieuKhoanDist: dk, baoGomBay: true });
const trapCount = realCands.items.filter((x) => x.la_bay).length;
const srcCount = realCands.items.filter((x) => x.loai_trang === 'source').length;
const conceptCount = realCands.items.filter((x) => x.loai_trang === 'concept').length;
check(
  '1. Thu thập được >= 600 trang wiki/sources, >= 50 trang wiki/concepts và đủ 6 ca bẫy trên kho thật',
  trapCount === 6 && srcCount >= 600 && conceptCount >= 50,
  `trap=${trapCount}, sources=${srcCount}, concepts=${conceptCount}`,
);

const firstSource = realCands.items.find((x) => x.loai_trang === 'source');
const rankedClauses = chonDieuKhoanLienQuanWiki(
  firstSource.wikiBody,
  firstSource.sourceDocs,
  new Map([[firstSource.slug, firstSource.allClauses]]),
  { maxClauses: 8, maxChars: 4000 },
);
check(
  '2. chonDieuKhoanLienQuanWiki giữ gọn điều khoản trong trần ký tự cho cửa sổ 16k',
  rankedClauses.length > 0 && rankedClauses.length <= 8
  && rankedClauses.reduce((s, c) => s + Math.min(c.noi_dung.length, 1500), 0) <= 5500,
);

// 3. Kiểm tất định 0-token & parse frontmatter
const parsedMd = parseFrontmatterVaThan('---\nid: mau\n---\n\n## Tóm tắt\nNội dung.');
const detBadHs = kiemTraTatDinhWiki({
  loai_trang: 'source',
  sourceDocs: [{ so_hieu: '10/2026/TT-BTC', tinh_trang: 'CON_HIEU_LUC' }],
  wikiBody: 'Áp mã HS cho mặt hàng này theo quy tắc GIR 1, văn bản đã HẾT HIỆU LỰC TOÀN BỘ.',
});
check(
  '3. Kiểm tất định bắt đúng XAM_PHAM_HS_API + SAI_HIEU_LUC và tách frontmatter',
  parsedMd.fm.id === 'mau'
  && parsedMd.body.includes('## Tóm tắt')
  && detBadHs.some((x) => x.loai === 'XAM_PHAM_HS_API')
  && detBadHs.some((x) => x.loai === 'SAI_HIEU_LUC'),
  JSON.stringify(detBadHs),
);

// 4. Kiểm tích hợp trên kho cô lập (mô phỏng sparse-checkout không có raw/ và dist/):
//    bẫy 6/6, 429 retry, SIGTERM dừng giữa chừng & resume 0 trùng id, ghi bằng chứng byte SHA-256 & --tong-hop
const tmp = mkdtempSync(join(tmpdir(), 'kiem-wiki-gpu-'));
try {
  mkdirSync(join(tmp, 'registry', 'van-ban'), { recursive: true });
  mkdirSync(join(tmp, 'data', 'dieu-khoan-day-du'), { recursive: true });
  mkdirSync(join(tmp, 'wiki', 'sources'), { recursive: true });
  mkdirSync(join(tmp, 'wiki', 'concepts'), { recursive: true });
  writeFileSync(join(tmp, 'registry', 'co-quan.yaml'), '- ma: BXD\n  ten: Bộ Xây dựng\n', 'utf8');
  writeFileSync(join(tmp, 'registry', 'nguon-uy-tin.yaml'), 'A:\n  - ten_mien: datafiles.chinhphu.vn\n', 'utf8');
  writeFileSync(join(tmp, 'registry', 'cay-xnk.yaml'), '- id: ktcn\n  ten: KTCN\n', 'utf8');

  writeFileSync(
    join(tmp, 'registry', 'van-ban', '89-2026-tt-bxd.yaml'),
    'so_hieu: "89/2026/TT-BXD"\nloai: THONG_TU\nten: "Ban hành QCVN 16:2026/BXD"\nco_quan: BXD\nngay_ban_hanh: "2026-12-14"\nhieu_luc_tu: "2027-07-01"\ntinh_trang: CON_HIEU_LUC\nnhanh:\n  - ktcn\nnguon:\n  - url: https://datafiles.chinhphu.vn/89.pdf\nxac_minh:\n  muc: NGUON_A\n',
    'utf8',
  );
  const cl1 = 'Điều 1. Ban hành Quy chuẩn kỹ thuật quốc gia về sản phẩm, hàng hóa vật liệu xây dựng QCVN 16:2026/BXD gồm Phụ lục A-T.';
  const cl2 = 'Điều 2. Thông tư này có hiệu lực thi hành kể từ ngày 01 tháng 7 năm 2027.';
  writeFileSync(
    join(tmp, 'data', 'dieu-khoan-day-du', '89-2026-tt-bxd.dieu.jsonl'),
    `${JSON.stringify({ dieu: 1, noi_dung: cl1 })}\n${JSON.stringify({ dieu: 2, noi_dung: cl2 })}\n`,
    'utf8',
  );
  writeFileSync(
    join(tmp, 'wiki', 'sources', '89-2026-tt-bxd.md'),
    '---\nid: 89-2026-tt-bxd\ntitle: "89/2026/TT-BXD"\n---\n\n## Tóm tắt\nÁp dụng QCVN 16:2026/BXD gồm kính phủ phản quang/hấp thụ nhiệt.',
    'utf8',
  );
  writeFileSync(
    join(tmp, 'wiki', 'concepts', 'vlxd-test.md'),
    '---\nid: vlxd-test\ntitle: "VLXD"\nkey_sources:\n  - 89-2026-tt-bxd\n---\n\n## Định nghĩa\nDẫn [[sources/89-2026-tt-bxd]].',
    'utf8',
  );

  const kqPath = join(tmp, 'ket-qua.jsonl');
  const vaoPath = join(tmp, 'vao.jsonl');
  // Cố ý chèn 1 dòng cắt dở giả lập bị ngắt trước đó
  writeFileSync(kqPath, '{"id":"cat-do', 'utf8');

  const stopCtrl = new AbortController();
  let calls = 0;
  let saw503 = false;
  let seenBodies = [];

  const mockFetch = async (_url, init) => {
    calls += 1;
    const body = JSON.parse(init.body);
    seenBodies.push(body);
    const userMsg = body.messages.find((m) => m.role === 'user')?.content || '';
    if (!saw503) {
      saw503 = true;
      return new Response(JSON.stringify({ error: 'busy' }), { status: 503, headers: { 'Retry-After': '0' } });
    }
    const isTrapGood = userMsg.includes('Thông tin chính xác từ nguồn A');
    const isConcept = userMsg.includes('wiki/concepts/vlxd-test.md');
    if (isConcept) {
      return new Response(JSON.stringify({
        model: 'qwen3.5:9b',
        message: { content: JSON.stringify({ ket_luan: 'KHOP', loi_phat_hien: [] }) },
      }), { status: 200 });
    }
    if (isTrapGood) {
      return new Response(JSON.stringify({
        model: 'qwen3.5:9b',
        message: { content: JSON.stringify({ ket_luan: 'KHOP', loi_phat_hien: [] }) },
      }), { status: 200 });
    }
    if (calls === 4) stopCtrl.abort();
    return new Response(JSON.stringify({
      model: 'qwen3.5:9b',
      message: {
        content: JSON.stringify({
          ket_luan: 'SAI_LECH',
          loi_phat_hien: [{
            loai: 'THUAT_NGU_LOI_THOI',
            mo_ta: 'Chứa thuật ngữ không có hoặc sai lệch so với nguyên văn.',
            id_dieu: 'vb:89-2026-tt-bxd:d:1',
            trich_nguyen_van: cl1,
          }],
        }),
      },
    }), { status: 200 });
  };

  const run1 = await chayKiemWikiNguonAGpu({
    root: tmp,
    url: 'http://127.0.0.1:11437',
    model: 'qwen3.5:9b',
    ketQuaPath: kqPath,
    xuatVaoPath: vaoPath,
    fetchImpl: mockFetch,
    sleepImpl: async () => {},
    stopSignal: stopCtrl.signal,
  });

  const vaoCount = readFileSync(vaoPath, 'utf8').trim().split('\n').length;
  const run2 = await chayKiemWikiNguonAGpu({
    root: tmp,
    url: 'http://127.0.0.1:11437',
    model: 'qwen3.5:9b',
    ketQuaPath: kqPath,
    xuatVaoPath: vaoPath,
    fetchImpl: mockFetch,
    sleepImpl: async () => {},
  });

  const summary = tongHopKetQuaKiemWiki(kqPath);
  const rows = readFileSync(kqPath, 'utf8')
    .trim()
    .split('\n')
    .map((l) => { try { return JSON.parse(l); } catch { return null; } })
    .filter(Boolean);
  const saiLechRow = rows.find((r) => !r.la_bay && r.ket_luan === 'SAI_LECH');
  const cliOpts = docThamSoCliKiemWiki(['--url', 'http://127.0.0.1:11437', '--chi-bay', '--loai', 'sources', '--limit', '10']);

  check(
    '4. Chạy tiếp qua ngắt 503 + SIGTERM không mất dữ liệu, 0 trùng id, đạt bẫy 6/6 và ghim bằng chứng byte',
    vaoCount === 8
    && run1.thong_ke.da_ngat_an_toan === true
    && run1.thong_ke.da_xong + run2.thong_ke.da_xong === 8
    && seenBodies[0]?.options?.num_ctx === 16384
    && seenBodies[0]?.format === 'json'
    && summary.trung_lap === 0
    && summary.tong_dong_duy_nhat === 8
    && summary.bay.tong === 6 && summary.bay.dung === 6 && summary.bay.dat === true
    && summary.trang_that.sai_lech === 1 && summary.trang_that.khop === 1
    && saiLechRow?.bang_chung?.[0]?.trich_nguyen_van === cl1
    && cliOpts.chiBay === true && cliOpts.loai === 'sources' && cliOpts.limit === 10,
    JSON.stringify({ run1: run1.thong_ke, run2: run2.thong_ke, summary }),
  );
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

console.log(`\nKết quả test-kiem-wiki-nguon-a-gpu: PASS=${pass}, FAIL=${fail}`);
if (fail > 0) process.exit(1);
