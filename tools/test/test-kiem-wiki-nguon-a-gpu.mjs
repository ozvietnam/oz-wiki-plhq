// Kiểm thử đơn vị & tích hợp cho `tools/kiem-wiki-nguon-a-gpu.mjs`
// (bộ bẫy hiệu chuẩn, kiểm tất định 0-token, ghim bằng chứng byte, chạy tiếp không trùng `id`, chế độ sparse-checkout).
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
  xuLyMotTrangWiki,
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

// 3b. Kiểm tất định trên toàn kho 726 trang thật = 0 dương tính giả + bộ bẫy không tự khai đáp án
const realOnly = realCands.items.filter((x) => !x.la_bay);
const realDetHits = realOnly.map((x) => ({ path: x.path, loi: kiemTraTatDinhWiki(x) })).filter((x) => x.loi.length > 0);
const trapLeak = realCands.items
  .filter((x) => x.la_bay)
  .some((t) => /nội dung bịa lệch|thực tế quy định không hề|lệch hoàn toàn so với ngày|không có trong Điều/i.test(t.wikiBody));
check(
  '3b. Toàn kho 726 trang thật đạt 0 dương tính giả tất định và 6 ca bẫy không tự lộ đáp án',
  realDetHits.length === 0 && !trapLeak,
  `realDetHits=${JSON.stringify(realDetHits)} trapLeak=${trapLeak}`,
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
    && saiLechRow?.bang_chung?.[0]?.so_hieu === '89/2026/TT-BXD'
    && cliOpts.chiBay === true && cliOpts.loai === 'sources' && cliOpts.limit === 10,
    JSON.stringify({ run1: run1.thong_ke, run2: run2.thong_ke, summary }),
  );

  // 5. Concept đa nguồn giữ đúng số hiệu văn bản thứ 2, không fallback bừa khi trích bịa, giữ lỗi tất định khi LLM hỏng JSON
  const docA = { _slug: '01-2026-nd-cp', so_hieu: '01/2026/NĐ-CP', tinh_trang: 'CON_HIEU_LUC' };
  const docB = { _slug: '02-2026-tt-btc', so_hieu: '02/2026/TT-BTC', tinh_trang: 'CON_HIEU_LUC' };
  const clA = 'Điều 1. Quy định chung về thủ tục hành chính liên quan đến hàng hóa xuất nhập khẩu tại cửa khẩu.';
  const clB = 'Điều 5. Doanh nghiệp nộp hồ sơ hoàn thuế trong thời hạn ba mươi ngày kể từ ngày thông quan hàng hóa.';
  const multiConceptItem = {
    id: 'wiki:concepts/da-nguon-test',
    slug: 'da-nguon-test',
    path: 'wiki/concepts/da-nguon-test.md',
    loai_trang: 'concept',
    la_bay: false,
    sourceDocs: [docA, docB],
    allClauses: [
      { id: 'vb:01-2026-nd-cp:d:1', dieu: 1, noi_dung: clA, so_hieu: docA.so_hieu, slug: docA._slug },
      { id: 'vb:02-2026-tt-btc:d:5', dieu: 5, noi_dung: clB, so_hieu: docB.so_hieu, slug: docB._slug },
    ],
    selectedClauses: [
      { id: 'vb:01-2026-nd-cp:d:1', dieu: 1, noi_dung: clA, so_hieu: docA.so_hieu, slug: docA._slug },
      { id: 'vb:02-2026-tt-btc:d:5', dieu: 5, noi_dung: clB, so_hieu: docB.so_hieu, slug: docB._slug },
    ],
    wikiBody: 'Thời hạn nộp hồ sơ hoàn thuế là 90 ngày.',
  };
  const cfgMock = { proto: 'ollama', baseUrl: 'http://127.0.0.1:11437', apiKey: '' };
  const resMulti = await xuLyMotTrangWiki(multiConceptItem, {
    cfg: cfgMock,
    model: 'qwen3.5:9b',
    sleepImpl: async () => {},
    fetchImpl: async () => new Response(JSON.stringify({
      model: 'qwen3.5:9b',
      message: {
        content: JSON.stringify({
          ket_luan: 'SAI_LECH',
          loi_phat_hien: [{
            loai: 'SAI_SO_LIEU',
            mo_ta: 'Ghi sai thời hạn 30 ngày thành 90 ngày.',
            id_dieu: 'vb:02-2026-tt-btc:d:5',
            trich_nguyen_van: clB,
          }],
        }),
      },
    }), { status: 200 }),
  });
  const resNoQuote = await xuLyMotTrangWiki(multiConceptItem, {
    cfg: cfgMock,
    model: 'qwen3.5:9b',
    sleepImpl: async () => {},
    fetchImpl: async () => new Response(JSON.stringify({
      model: 'qwen3.5:9b',
      message: {
        content: JSON.stringify({
          ket_luan: 'SAI_LECH',
          loi_phat_hien: [{
            loai: 'SAI_SO_LIEU',
            mo_ta: 'Trích dẫn không tồn tại.',
            id_dieu: 'vb:02-2026-tt-btc:d:5',
            trich_nguyen_van: 'Đoạn văn bản bịa không hề xuất hiện trong điều khoản gốc nào hết',
          }],
        }),
      },
    }), { status: 200 }),
  });
  const resBadJsonDet = await xuLyMotTrangWiki({
    ...multiConceptItem,
    id: 'wiki:sources/hs-bad-json',
    loai_trang: 'source',
    sourceDocs: [docA],
    wikiBody: 'Hướng dẫn áp mã HS cho mặt hàng này theo quy tắc GIR 1.',
  }, {
    cfg: cfgMock,
    model: 'qwen3.5:9b',
    sleepImpl: async () => {},
    fetchImpl: async () => new Response(JSON.stringify({
      model: 'qwen3.5:9b',
      message: { content: 'NOT JSON' },
    }), { status: 200 }),
  });
  check(
    '5. Concept đa nguồn giữ đúng số hiệu văn bản thứ 2, tắt fallback bịa & bảo toàn lỗi tất định khi LLM trả JSON hỏng',
    resMulti.status === 'xong'
    && resMulti.record.bang_chung?.[0]?.so_hieu === '02/2026/TT-BTC'
    && resMulti.record.bang_chung?.[0]?.id_dieu === 'vb:02-2026-tt-btc:d:5'
    && resNoQuote.status === 'xong'
    && resNoQuote.record.bang_chung.length === 0
    && resNoQuote.record.co_bang_chung_khop_byte === false
    && resBadJsonDet.status === 'xong'
    && resBadJsonDet.record.ket_luan === 'SAI_LECH'
    && resBadJsonDet.record.llm_json_loi === true
    && resBadJsonDet.record.loi_tat_dinh?.some((l) => l.loai === 'XAM_PHAM_HS_API'),
    JSON.stringify({ resMulti: resMulti.record, resNoQuote: resNoQuote.record, resBadJsonDet: resBadJsonDet.record }),
  );

  // 6. Kiểm tra âm tính --tong-hop (rớt 1/6 bẫy, 0 bẫy, trùng id) + CLI --flag=val, --resume & từ chối tham số lạ
  const kq5Of6 = join(tmp, 'ket-qua-5of6.jsonl');
  const kq0Trap = join(tmp, 'ket-qua-0trap.jsonl');
  const kqDup = join(tmp, 'ket-qua-dup.jsonl');
  const trapLines = rows.filter((r) => r.la_bay).map((r, i) => ({ ...r, bat_bay_dung: i !== 0 }));
  writeFileSync(kq5Of6, `${trapLines.map((x) => JSON.stringify(x)).join('\n')}\n`, 'utf8');
  writeFileSync(kq0Trap, `${JSON.stringify({ id: 'wiki:sources/89-2026-tt-bxd', la_bay: false, ket_luan: 'KHOP' })}\n`, 'utf8');
  writeFileSync(kqDup, `${rows.filter((r) => r.la_bay).concat([rows[0]]).map((x) => JSON.stringify(x)).join('\n')}\n`, 'utf8');

  const s5 = tongHopKetQuaKiemWiki(kq5Of6);
  const s0 = tongHopKetQuaKiemWiki(kq0Trap);
  const sDup = tongHopKetQuaKiemWiki(kqDup);
  let exit5 = 0;
  try {
    execFileSync(process.execPath, [join(ROOT, 'tools', 'kiem-wiki-nguon-a-gpu.mjs'), '--tong-hop', kq5Of6], { stdio: 'pipe' });
  } catch (e) {
    exit5 = e.status;
  }
  const cliEq = docThamSoCliKiemWiki(['--url=http://127.0.0.1:11437', '--limit=15', '--resume']);
  let badFlagThrew = false;
  try {
    docThamSoCliKiemWiki(['--luong-khong-ton-tai']);
  } catch {
    badFlagThrew = true;
  }
  check(
    '6. --tong-hop chấm chặt 6/6 bẫy (5/6 & 0 bẫy trả dat=false + exit 1), bắt trùng id và hỗ trợ --flag=val/--resume',
    s5.bay.dung === 5 && s5.bay.dat === false && exit5 === 1
    && s0.bay.tong === 0 && s0.bay.dat === false
    && sDup.trung_lap === 1
    && cliEq.url === 'http://127.0.0.1:11437' && cliEq.limit === 15 && cliEq.resume === true
    && badFlagThrew === true,
    JSON.stringify({ s5: s5.bay, s0: s0.bay, sDup: sDup.trung_lap, exit5, cliEq, badFlagThrew }),
  );

  // 7. --loc-theo-vao chỉ chạy đúng danh sách ID trong vao.jsonl + retry 1 lần khi JSON hỏng + --tong-hop kiểm đủ bao phủ --vao
  const subVao = join(tmp, 'sub-vao.jsonl');
  const subKq = join(tmp, 'sub-kq.jsonl');
  const keptTrapIds = rows.filter((r) => r.la_bay).map((r) => r.id);
  const subIds = ['wiki:sources/89-2026-tt-bxd', ...keptTrapIds];
  writeFileSync(subVao, `${subIds.map((id) => JSON.stringify({ id })).join('\n')}\n`, 'utf8');
  let badSourceCalls = 0;
  const subRes = await chayKiemWikiNguonAGpu({
    root: tmp,
    url: 'http://127.0.0.1:11437',
    model: 'qwen3.5:9b',
    ketQuaPath: subKq,
    xuatVaoPath: subVao,
    locTheoVao: true,
    sleepImpl: async () => {},
    fetchImpl: async (_u, init) => {
      const msg = String(JSON.parse(init.body).messages.find((m) => m.role === 'user')?.content || '');
      if (msg.includes('89-2026-tt-bxd.md')) {
        badSourceCalls += 1;
        if (badSourceCalls === 1) {
          return new Response(JSON.stringify({ model: 'qwen3.5:9b', message: { content: 'BROKEN' } }), { status: 200 });
        }
      }
      if (msg.includes('Thông tin chính xác từ nguồn A')) {
        return new Response(JSON.stringify({ model: 'qwen3.5:9b', message: { content: JSON.stringify({ ket_luan: 'KHOP', loi_phat_hien: [] }) } }), { status: 200 });
      }
      return new Response(JSON.stringify({
        model: 'qwen3.5:9b',
        message: { content: JSON.stringify({ ket_luan: 'SAI_LECH', loi_phat_hien: [{ loai: 'MAU_THUAN_DIEU', mo_ta: 'Lệch.', id_dieu: 'vb:89-2026-tt-bxd:d:1', trich_nguyen_van: cl1 }] }) },
      }), { status: 200 });
    },
  });
  const subSum = tongHopKetQuaKiemWiki(subKq, { vaoPath: subVao });
  const subVaoPlus = join(tmp, 'sub-vao-plus.jsonl');
  writeFileSync(subVaoPlus, `${[...subIds, 'wiki:concepts/vlxd-test'].map((id) => JSON.stringify({ id })).join('\n')}\n`, 'utf8');
  const subSumMissing = tongHopKetQuaKiemWiki(subKq, { vaoPath: subVaoPlus });
  let missingVaoThrew = false;
  try {
    tongHopKetQuaKiemWiki(subKq, { vaoPath: join(tmp, 'khong-ton-tai.jsonl') });
  } catch {
    missingVaoThrew = true;
  }
  let locMissingThrew = false;
  try {
    await chayKiemWikiNguonAGpu({
      root: tmp,
      xuatVaoPath: join(tmp, 'khong-ton-tai.jsonl'),
      locTheoVao: true,
      dryRun: true,
    });
  } catch {
    locMissingThrew = true;
  }
  const locLimitRes = await chayKiemWikiNguonAGpu({
    root: tmp,
    xuatVaoPath: subVao,
    locTheoVao: true,
    limit: 2,
    dryRun: true,
  });
  check(
    '7. --loc-theo-vao lọc đúng 7/8 mục, retry JSON lỗi, khóa --vao thiếu & áp --limit sau lọc',
    subRes.thong_ke.ung_vien === 7
    && subRes.thong_ke.da_xong === 7
    && badSourceCalls === 2
    && subSum.bay.dat === true && subSum.thieu_so_voi_vao === 0
    && subSumMissing.thieu_so_voi_vao === 1 && subSumMissing.bay.dat === false
    && missingVaoThrew && locMissingThrew
    && locLimitRes.tong_ung_vien === 2,
    JSON.stringify({ tk: subRes.thong_ke, badSourceCalls, subSum: subSum.bay, miss: subSumMissing.thieu_so_voi_vao, missingVaoThrew, locMissingThrew, locLimitRes }),
  );

  // 8. Chống #143 tái diễn: 3 lượt retry + retryHint + think=false + maxTokens>=8192 + 400 fallback + chi_tiet + sourceDocs rỗng + stderr [LOI_TONG_HOP]
  const retryVao = join(tmp, 'retry-vao.jsonl');
  const retryKq = join(tmp, 'retry-kq.jsonl');
  const retryKqFail = join(tmp, 'retry-kq-fail.jsonl');
  const retryKq400 = join(tmp, 'retry-kq-400.jsonl');
  writeFileSync(retryVao, `${JSON.stringify({ id: 'wiki:sources/89-2026-tt-bxd' })}\n`, 'utf8');
  let retryCalls = 0;
  let maxPredictSeen = 0;
  let sawRetryHint = false;
  let attempt0Think = 'unset';
  let retryThinkFalse = false;
  const retryRes = await chayKiemWikiNguonAGpu({
    root: tmp,
    url: 'http://127.0.0.1:11437',
    model: 'qwen3.5:9b',
    ketQuaPath: retryKq,
    xuatVaoPath: retryVao,
    locTheoVao: true,
    sleepImpl: async () => {},
    fetchImpl: async (_u, init) => {
      retryCalls += 1;
      const body = JSON.parse(init.body);
      if (retryCalls === 1) attempt0Think = body.think;
      if (retryCalls >= 2 && body.think === false) retryThinkFalse = true;
      const predict = body?.options?.num_predict ?? body?.max_tokens ?? 0;
      if (predict > maxPredictSeen) maxPredictSeen = predict;
      const userMsg = String(body.messages.find((m) => m.role === 'user')?.content || '');
      if (userMsg.includes('LƯU Ý THỬ LẠI:')) sawRetryHint = true;
      if (retryCalls === 2) {
        return new Response(JSON.stringify({ error: '"qwen3.5:9b" does not support thinking' }), { status: 400 });
      }
      if (retryCalls < 4) {
        return new Response(JSON.stringify({ model: 'qwen3.5:9b', message: { content: `BROKEN_${retryCalls}` } }), { status: 200 });
      }
      return new Response(JSON.stringify({ model: 'qwen3.5:9b', message: { content: JSON.stringify({ ket_luan: 'KHOP', loi_phat_hien: [] }) } }), { status: 200 });
    },
  });
  let sawCliKhongNghi = false;
  await chayKiemWikiNguonAGpu({
    root: tmp,
    url: 'http://127.0.0.1:11437',
    model: 'gemma4:31b',
    think: false,
    ketQuaPath: retryKq400,
    xuatVaoPath: retryVao,
    locTheoVao: true,
    sleepImpl: async () => {},
    fetchImpl: async (_u, init) => {
      const body = JSON.parse(init.body);
      if (body.think === false) sawCliKhongNghi = true;
      return new Response(JSON.stringify({ model: 'gemma4:31b', message: { content: JSON.stringify({ ket_luan: 'KHOP', loi_phat_hien: [] }) } }), { status: 200 });
    },
  });
  const cliKhongNghiOpts = docThamSoCliKiemWiki(['--khong-nghi']);
  const failAllRes = await chayKiemWikiNguonAGpu({
    root: tmp,
    url: 'http://127.0.0.1:11437',
    model: 'qwen3.5:9b',
    ketQuaPath: retryKqFail,
    xuatVaoPath: retryVao,
    locTheoVao: true,
    sleepImpl: async () => {},
    fetchImpl: async () => new Response(JSON.stringify({ model: 'qwen3.5:9b', message: { content: 'NOT_JSON_TAIL_SAMPLE' } }), { status: 200 }),
  });
  const emptyDocRes = await xuLyMotTrangWiki({
    id: 'wiki:concepts/empty-doc',
    slug: 'empty-doc',
    path: 'concepts/empty-doc.md',
    loai_trang: 'concept',
    la_bay: false,
    sourceDocs: [],
    selectedClauses: [{ id: 'vb:89-2026-tt-bxd:d:1', so_hieu: '89/2026/TT-BXD', dieu: '1', noi_dung: cl1 }],
    allClauses: [{ id: 'vb:89-2026-tt-bxd:d:1', so_hieu: '89/2026/TT-BXD', dieu: '1', noi_dung: cl1 }],
    wikiBody: 'Nội dung khái niệm thử nghiệm không có nguồn chính.',
  }, {
    cfg: { baseUrl: 'http://127.0.0.1:11437', proto: 'ollama' },
    model: 'qwen3.5:9b',
    sleepImpl: async () => {},
    fetchImpl: async () => new Response(JSON.stringify({
      model: 'qwen3.5:9b',
      message: { content: JSON.stringify({ ket_luan: 'SAI_LECH', loi_phat_hien: [{ loai: 'SAI_SO_LIEU', mo_ta: 'Lệch.', id_dieu: 'vb:89-2026-tt-bxd:d:1', trich_nguyen_van: cl1 }] }) },
    }), { status: 200 }),
  });
  const tongHopCli = spawnSync(
    process.execPath,
    [join(ROOT, 'tools/kiem-wiki-nguon-a-gpu.mjs'), '--root', tmp, '--tong-hop', subKq, '--vao', subVaoPlus],
    { encoding: 'utf8' },
  );
  check(
    '8. Retry 3 lượt với retryHint, think=false/400 fallback, maxTokens>=8192, chi_tiet lỗi, guard sourceDocs rỗng & stderr [LOI_TONG_HOP]',
    retryRes.thong_ke.da_xong === 1 && retryRes.thong_ke.that_bai === 0
    && attempt0Think === undefined && retryThinkFalse
    && sawCliKhongNghi && cliKhongNghiOpts.khongNghi === true
    && retryCalls === 4 && sawRetryHint && maxPredictSeen >= 8192
    && failAllRes.thong_ke.that_bai === 1
    && failAllRes.that_bai[0]?.ly_do === 'LLM_KHONG_TRA_JSON_HOP_LE'
    && String(failAllRes.that_bai[0]?.chi_tiet || '').includes('mau=NOT_JSON_TAIL_SAMPLE')
    && emptyDocRes.status === 'xong' && emptyDocRes.record.ket_luan === 'SAI_LECH'
    && tongHopCli.status === 1 && tongHopCli.stderr.includes('[LOI_TONG_HOP]') && tongHopCli.stderr.includes('thieu_so_voi_vao=1'),
    JSON.stringify({ retryCalls, attempt0Think, retryThinkFalse, sawCliKhongNghi, sawRetryHint, maxPredictSeen, failChiTiet: failAllRes.that_bai[0], emptyDocStatus: emptyDocRes.status, cliStatus: tongHopCli.status, cliStderr: tongHopCli.stderr }),
  );

  // 9. Phân đoạn --phan i/n cắt trang thật (giữ nguyên toàn bộ 6 bẫy ở mọi phần), lọc doneIds sau khi cắt & hỗ trợ --pham-vi / --chi-dem
  const srcFull = thuThapUngVienKiemWiki(so, ROOT, { loai: 'sources', dieuKhoanDist: dk, baoGomBay: true });
  const srcP1 = thuThapUngVienKiemWiki(so, ROOT, { loai: 'sources', dieuKhoanDist: dk, baoGomBay: true, phan: '1/2' });
  const srcP2 = thuThapUngVienKiemWiki(so, ROOT, { loai: 'sources', dieuKhoanDist: dk, baoGomBay: true, phan: '2/2' });
  const srcRealFull = srcFull.items.filter((x) => !x.la_bay).map((x) => x.id);
  const srcRealP1 = srcP1.items.filter((x) => !x.la_bay).map((x) => x.id);
  const srcRealP2 = srcP2.items.filter((x) => !x.la_bay).map((x) => x.id);
  const srcRealShards = [...srcRealP1, ...srcRealP2];
  const srcP1AfterResume = thuThapUngVienKiemWiki(so, ROOT, {
    loai: 'sources',
    dieuKhoanDist: dk,
    baoGomBay: true,
    phan: '1/2',
    doneIds: new Set([srcP1.items[0].id, srcRealP1[0]]),
  });
  const cliPhanOpts = docThamSoCliKiemWiki(['--pham-vi', 'sources', '--phan', '2/2', '--chi-dem']);
  let badPhanThrew = false;
  try {
    thuThapUngVienKiemWiki(so, ROOT, { loai: 'sources', dieuKhoanDist: dk, phan: '3/2' });
  } catch {
    badPhanThrew = true;
  }
  check(
    '9. --phan i/n giữ đủ 6 bẫy ở mỗi phần, chia đều trang thật 0 sót 0 trùng, lọc doneIds sau cắt & nhận --pham-vi/--chi-dem',
    [srcP1.items, srcP2.items].every((arr) => arr.slice(0, 6).every((x) => x.la_bay) && arr.filter((x) => x.la_bay).length === 6)
    && Math.abs(srcRealP1.length - srcRealP2.length) <= 1
    && srcRealShards.length === srcRealFull.length
    && new Set(srcRealShards).size === srcRealFull.length
    && srcP1AfterResume.items.length === srcP1.items.length - 2
    && srcP1AfterResume.items.filter((x) => !x.la_bay).length === srcRealP1.length - 1
    && cliPhanOpts.loai === 'sources' && cliPhanOpts.phan === '2/2' && cliPhanOpts.dryRun === true
    && badPhanThrew === true,
    JSON.stringify({ full: srcRealFull.length, p1: srcRealP1.length, p2: srcRealP2.length, resumeLen: srcP1AfterResume.items.length, cliPhanOpts, badPhanThrew }),
  );

  // 10. ADR-0046: xuLyMotTrangWiki ghi trường boolean dat (trang thật JSON hợp lệ -> true, json lỗi -> false, ca bẫy -> bat_bay_dung)
  const item10 = srcP1.items.find((x) => !x.la_bay);
  const bay10 = srcP1.items.find((x) => x.la_bay && x.expected === 'KHOP');
  const mkRes = (content) => ({
    ok: true,
    status: 200,
    text: async () => JSON.stringify({ choices: [{ message: { content } }] }),
  });
  const ok10 = await xuLyMotTrangWiki(item10, {
    cfg: { baseUrl: 'http://127.0.0.1:9999', apiKey: 'k' },
    model: 'qwen3.5:9b',
    sleepImpl: async () => {},
    fetchImpl: async () => mkRes('{"ket_luan":"KHOP","loi_phat_hien":[]}'),
  });
  const badTrap10 = await xuLyMotTrangWiki(bay10, {
    cfg: { baseUrl: 'http://127.0.0.1:9999', apiKey: 'k' },
    model: 'qwen3.5:9b',
    sleepImpl: async () => {},
    fetchImpl: async () => mkRes('{"ket_luan":"SAI_LECH","loi_phat_hien":[]}'),
  });
  const badJson10 = await xuLyMotTrangWiki(item10, {
    cfg: { baseUrl: 'http://127.0.0.1:9999', apiKey: 'k' },
    model: 'qwen3.5:9b',
    sleepImpl: async () => {},
    fetchImpl: async () => mkRes('INVALID_JSON'),
  });
  check(
    '10. ADR-0046: xuLyMotTrangWiki ghi dat boolean đúng (trang hợp lệ->true, bẫy sai->false, json lỗi->false)',
    ok10.record?.dat === true && badTrap10.record?.dat === false && badJson10.record?.dat === false,
    JSON.stringify({ okDat: ok10.record?.dat, badTrapDat: badTrap10.record?.dat, badJsonDat: badJson10.record?.dat }),
  );

  // 11. Hồi quy #1497: --phan + --vao không trượt ID khi kho thêm trang mới giữa lúc xuất vao.jsonl và lúc chạy
  const tmp1497 = mkdtempSync(join(tmpdir(), 'kiem-wiki-1497-'));
  try {
    mkdirSync(join(tmp1497, 'registry', 'van-ban'), { recursive: true });
    mkdirSync(join(tmp1497, 'data', 'dieu-khoan-day-du'), { recursive: true });
    mkdirSync(join(tmp1497, 'wiki', 'sources'), { recursive: true });
    writeFileSync(join(tmp1497, 'registry', 'co-quan.yaml'), '- ma: BXD\n  ten: Bộ Xây dựng\n', 'utf8');
    writeFileSync(join(tmp1497, 'registry', 'nguon-uy-tin.yaml'), 'A:\n  - ten_mien: datafiles.chinhphu.vn\n', 'utf8');
    writeFileSync(join(tmp1497, 'registry', 'cay-xnk.yaml'), '- id: ktcn\n  ten: KTCN\n', 'utf8');
    const addSrc = (slug, soHieu) => {
      writeFileSync(
        join(tmp1497, 'registry', 'van-ban', `${slug}.yaml`),
        `so_hieu: "${soHieu}"\nloai: THONG_TU\nten: "Quy định ${soHieu}"\nco_quan: BXD\nngay_ban_hanh: "2026-12-14"\nhieu_luc_tu: "2027-07-01"\ntinh_trang: CON_HIEU_LUC\nnhanh:\n  - ktcn\nnguon:\n  - url: https://datafiles.chinhphu.vn/${slug}.pdf\nxac_minh:\n  muc: NGUON_A\n`,
        'utf8',
      );
      writeFileSync(
        join(tmp1497, 'data', 'dieu-khoan-day-du', `${slug}.dieu.jsonl`),
        `${JSON.stringify({ dieu: 1, noi_dung: `Điều 1. Quy định áp dụng chuẩn cho ${soHieu} và hồ sơ kỹ thuật kèm theo.` })}\n`,
        'utf8',
      );
      writeFileSync(
        join(tmp1497, 'wiki', 'sources', `${slug}.md`),
        `---\nid: ${slug}\ntitle: "${soHieu}"\n---\n\n## Tóm tắt\nÁp dụng ${soHieu}.`,
        'utf8',
      );
    };
    addSrc('10-2026-tt-bxd', '10/2026/TT-BXD');
    addSrc('89-2026-tt-bxd', '89/2026/TT-BXD');
    const vao1497 = join(tmp1497, 'vao.jsonl');
    await chayKiemWikiNguonAGpu({
      root: tmp1497,
      loai: 'sources',
      phan: '2/2',
      xuatVaoPath: vao1497,
      dryRun: true,
    });
    // Thêm 2 trang mới đứng sau 89-2026-tt-bxd ([10, 89, 90, 99] -> nếu cắt lại --phan 2/2 sẽ chỉ còn [90, 99], làm rơi 89-2026-tt-bxd sang 1/2)
    addSrc('90-2026-tt-bxd', '90/2026/TT-BXD');
    addSrc('99-2026-tt-bxd', '99/2026/TT-BXD');
    let invalidPhanWithVaoThrew = false;
    try {
      await chayKiemWikiNguonAGpu({
        root: tmp1497,
        loai: 'sources',
        phan: '3/2',
        xuatVaoPath: vao1497,
        dryRun: true,
      });
    } catch {
      invalidPhanWithVaoThrew = true;
    }
    const kqNoFlag = join(tmp1497, 'kq-no-flag.jsonl');
    const kqWithFlag = join(tmp1497, 'kq-with-flag.jsonl');
    const mockFn1497 = async (_u, init) => {
      const msg = String(JSON.parse(init.body).messages.find((m) => m.role === 'user')?.content || '');
      const isKhop = msg.includes('Thông tin chính xác từ nguồn A') || msg.includes('Áp dụng 10/2026/TT-BXD') || msg.includes('Áp dụng 89/2026/TT-BXD');
      return new Response(JSON.stringify({
        model: 'qwen3.5:9b',
        message: { content: JSON.stringify({ ket_luan: isKhop ? 'KHOP' : 'SAI_LECH', loi_phat_hien: isKhop ? [] : [{ loai: 'SAI_SO_LIEU', mo_ta: 'Lệch.' }] }) },
      }), { status: 200 });
    };
    const rNoFlag = await chayKiemWikiNguonAGpu({
      root: tmp1497,
      loai: 'sources',
      phan: '2/2',
      xuatVaoPath: vao1497,
      ketQuaPath: kqNoFlag,
      url: 'http://127.0.0.1:11437',
      fetchImpl: mockFn1497,
      sleepImpl: async () => {},
    });
    const rWithFlag = await chayKiemWikiNguonAGpu({
      root: tmp1497,
      loai: 'sources',
      phan: '2/2',
      locTheoVao: true,
      xuatVaoPath: vao1497,
      ketQuaPath: kqWithFlag,
      url: 'http://127.0.0.1:11437',
      fetchImpl: mockFn1497,
      sleepImpl: async () => {},
    });
    const sumNoFlag = tongHopKetQuaKiemWiki(kqNoFlag, { vaoPath: vao1497 });
    const sumWithFlag = tongHopKetQuaKiemWiki(kqWithFlag, { vaoPath: vao1497 });
    check(
      '11. Hồi quy #1497: --phan + --vao sẵn có giữ nguyên đủ ID trong vao.jsonl dù kho thêm trang mới & vẫn chặn --phan sai cú pháp',
      rNoFlag.thong_ke.ung_vien === 7 && sumNoFlag.thieu_so_voi_vao === 0 && sumNoFlag.bay.dat === true
      && rWithFlag.thong_ke.ung_vien === 7 && sumWithFlag.thieu_so_voi_vao === 0 && sumWithFlag.bay.dat === true
      && invalidPhanWithVaoThrew === true,
      JSON.stringify({ rNoFlag: rNoFlag.thong_ke, sumNoFlag: sumNoFlag.thieu_so_voi_vao, rWithFlag: rWithFlag.thong_ke, sumWithFlag: sumWithFlag.thieu_so_voi_vao, invalidPhanWithVaoThrew }),
    );
  } finally {
    rmSync(tmp1497, { recursive: true, force: true });
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

console.log(`\nKết quả test-kiem-wiki-nguon-a-gpu: PASS=${pass}, FAIL=${fail}`);
if (fail > 0) process.exit(1);
