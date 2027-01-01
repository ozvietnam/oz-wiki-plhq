// Kiểm thử đơn vị (TDD, offline 100%) cho `tools/soat-nghi-dinh-va-tac-dong-gpu.mjs`:
// - Thu thập ứng viên `--che-do all|sua-doi|tac-dong|tb-noi-dung` (loại TB-TCHQ khỏi luồng quy phạm)
// - Bộ 6 ca bẫy tự chấm (`--bao-gom-bay`) + cổng ghim byte SHA-256 & ranh giới hs-code-api
// - Chuẩn #68+: `OZ_GPU_URL`, `format: 'json'`, `num_predict >= 4096`, `repeat_penalty: 1.1`, `429/503`, SIGTERM resume 0 trùng, `--tong-hop` tự giải trình khi trượt
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT } from '../lib/registry.mjs';
import {
  chaySoatNghiDinhVaTacDongGpu,
  docThamSoCliSoat16g,
  dungPromptSoat16g,
  kiemTraVeSinhPromptSoat16g,
  taoBoBaySoat16g,
  thuThapUngVienSoat16g,
  timViTriGhimOcrMem,
  tongHopKetQuaSoat16g,
} from '../soat-nghi-dinh-va-tac-dong-gpu.mjs';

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

// 1. Bộ 6 ca bẫy + thu thập đúng từng chế độ trên kho thật (`0` PII, không trộn TB-TCHQ vào quy phạm)
//    Đồng thời kiểm tất định nhánh `sd:vb:...:p2` trên kho giả lập để không gãy test khi kho thật đóng Mũi A2.
const bay6 = taoBoBaySoat16g();
const tacDongRes = thuThapUngVienSoat16g(ROOT, { cheDo: 'tac-dong', baoGomBay: true, limit: 15 });
const quyPhamFull = thuThapUngVienSoat16g(ROOT, { cheDo: 'quy-pham', baoGomBay: true, limit: 0 });
const quyPhamUniqueIds = new Set(quyPhamFull.items.map((x) => x.id));
const tbRes = thuThapUngVienSoat16g(ROOT, { cheDo: 'tb-noi-dung', baoGomBay: false, limit: 0 });
const tmpSd = mkdtempSync(join(tmpdir(), 'test-sd-p2-'));
let mockSdIds = [];
try {
  mkdirSync(join(tmpSd, 'registry', 'van-ban'), { recursive: true });
  mkdirSync(join(tmpSd, 'data', 'dieu-khoan-day-du'), { recursive: true });
  writeFileSync(join(tmpSd, 'registry', 'co-quan.yaml'), '- ma: BTC\n  ten: Bộ Tài chính\n', 'utf8');
  writeFileSync(join(tmpSd, 'registry', 'nguon-uy-tin.yaml'), 'A:\n  - ten_mien: congbao.chinhphu.vn\n', 'utf8');
  writeFileSync(join(tmpSd, 'registry', 'cay-xnk.yaml'), '- id: hai-quan\n  ten: Hải quan\n', 'utf8');
  writeFileSync(
    join(tmpSd, 'registry', 'van-ban', '01-2026-tt-btc.yaml'),
    'so_hieu: "01/2026/TT-BTC"\nloai: THONG_TU\nten: "Mock 01/2026"\nco_quan: BTC\nngay_ban_hanh: "2026-01-01"\nhieu_luc_tu: "2026-02-01"\ntinh_trang: CON_HIEU_LUC\nnhanh:\n  - hai-quan\nnguon:\n  - url: https://congbao.chinhphu.vn/01-2026.pdf\nxac_minh:\n  muc: NGUON_A\n  dieu_khoan:\n    - dieu: 1\n      noi_dung: "Điều 1. Quy định gốc về kiểm tra chuyên ngành."\n',
    'utf8',
  );
  writeFileSync(
    join(tmpSd, 'registry', 'van-ban', '06-2026-tt-btc.yaml'),
    'so_hieu: "06/2026/TT-BTC"\nloai: THONG_TU\nten: "Mock 06/2026"\nco_quan: BTC\nngay_ban_hanh: "2026-03-01"\nhieu_luc_tu: "2026-04-01"\ntinh_trang: CON_HIEU_LUC\nnhanh:\n  - hai-quan\nquan_he:\n  sua_doi:\n    - "01/2026/TT-BTC"\nnguon:\n  - url: https://congbao.chinhphu.vn/06-2026.pdf\nxac_minh:\n  muc: NGUON_A\n  dieu_khoan:\n    - dieu: 1\n      noi_dung: "Điều 1. Sửa đổi, bổ sung khoản 1 Điều 1 của Thông tư 01/2026/TT-BTC."\n    - dieu: 1\n      noi_dung: "Điều 1 (tiếp). Bãi bỏ và thay thế phụ lục kèm theo Thông tư 01/2026/TT-BTC."\n',
    'utf8',
  );
  mockSdIds = thuThapUngVienSoat16g(tmpSd, { cheDo: 'sua-doi', baoGomBay: false }).items.map((x) => x.id);
} finally {
  rmSync(tmpSd, { recursive: true, force: true });
}
check(
  '1. Bộ 6 ca bẫy đủ loại & thu thập chuẩn theo chế độ trên kho thật (100% id duy nhất)',
  bay6.length === 6
    && tacDongRes.items.length === 15
    && tacDongRes.items.slice(0, 6).every((x) => x.la_bay)
    && tacDongRes.items.slice(6).every((x) => !x.la_bay && x.loai_muc === 'tac_dong')
    && quyPhamFull.items.length > 2380
    && quyPhamUniqueIds.size === quyPhamFull.items.length
    && quyPhamUniqueIds.has('td:vb:186-2026-nd-cp:d:8:p2')
    && JSON.stringify(mockSdIds) === JSON.stringify(['sd:vb:06-2026-tt-btc:d:1', 'sd:vb:06-2026-tt-btc:d:1:p2'])
    && tbRes.items.length >= 900
    && new Set(tbRes.items.map((x) => x.id)).size === tbRes.items.length
    && tbRes.items.every((x) => x.loai_muc === 'tb_noi_dung'),
  JSON.stringify({ bayLen: bay6.length, tacDongLen: tacDongRes.items.length, qpLen: quyPhamFull.items.length, qpUniq: quyPhamUniqueIds.size, mockSdIds, tbLen: tbRes.items.length }),
);

// 2. Tham số CLI chuẩn `#68+` (gồm alias `--chi-kiem-bay`)
const cliParsed = docThamSoCliSoat16g([
  '--che-do=tb-noi-dung',
  '--limit=25',
  '--resume',
  '--chi-kiem-bay',
  '--vao', 'vao.jsonl',
  '--ket-qua', 'ket-qua.jsonl',
  '--concurrency=2',
]);
check(
  '2. Parse đầy đủ tham số CLI (--che-do, --limit, --resume, --chi-kiem-bay, --vao, --ket-qua, --tong-hop)',
  cliParsed.cheDo === 'tb-noi-dung' && cliParsed.limit === 25 && cliParsed.resume === true
    && cliParsed.chiBay === true
    && cliParsed.xuatVaoPath === 'vao.jsonl' && cliParsed.ketQuaPath === 'ket-qua.jsonl'
    && cliParsed.concurrency === 2 && cliParsed.baoGomBay === true,
);

// 3. Chạy mock Ollama qwen3.5:9b trên bộ 6 ca bẫy + 2 mục thật (ghim byte SHA-256, bắt 429, kiểm request body)
const tmp = mkdtempSync(join(tmpdir(), 'test-soat-16g-'));
try {
  const kqPath = join(tmp, 'ket-qua.jsonl');
  const vaoPath = join(tmp, 'vao.jsonl');
  const capturedReqs = [];
  let attempt = 0;

  const mockItems = [
    ...bay6,
    {
      id: 'real:test-169-d10-k2',
      loai_muc: 'tac_dong',
      la_bay: false,
      so_hieu: '169/2026/NĐ-CP',
      slug: '169-2026-nd-cp',
      dieu: 10,
      khoan: 2,
      noi_dung: 'Phạt 10% số tiền thuế khai thiếu hoặc số tiền thuế được miễn, giảm, hoàn, không thu cao hơn quy định đối với hành vi vi phạm quy định tại khoản 1 Điều này.',
      quy_pham_nen: { chu_the: 'DOANH_NGHIEP', ty_le_phan_tram: [10], co_danh_du: false },
    },
    {
      id: 'real:test-tb-clean',
      loai_muc: 'tb_noi_dung',
      la_bay: false,
      so_hieu: '1005/TB-TCHQ/2025',
      slug: '1005-tb-tchq-2025',
      noi_dung: 'Tên hàng: NOX-RUST 311HM. Đặc tính: Dầu chống gỉ kim loại, mã CAS 64742-46-7. Căn cứ: Danh mục hàng hóa xuất khẩu, nhập khẩu Việt Nam.',
    },
  ];

  const mockFetch = async (url, init) => {
    const body = JSON.parse(init.body);
    capturedReqs.push({ url, body });
    attempt += 1;
    if (attempt === 1) {
      return new Response('busy', { status: 429, headers: { 'Retry-After': '1' } });
    }
    const prompt = String(body.messages?.[1]?.content || '');
    let payload;
    if (prompt.includes('trap:sua-doi-bai-bo')) {
      payload = {
        loai_tac_dong: 'BAI_BO',
        so_hieu_muc_tieu: ['128/2020/NĐ-CP'],
        chu_the_ap_dung: 'KHONG_XAC_DINH',
        co_tui_tien: false,
        co_danh_du: false,
        co_pii: false,
        vi_pham_hs_api: false,
        khop_quy_pham: true,
        trich_nguyen_van: 'Bãi bỏ khoản 3 Điều 5 Nghị định số 128/2020/NĐ-CP kể từ ngày 01 tháng 7 năm 2026.',
        nhan_xet: 'Bãi bỏ điều khoản cũ từ 01/07/2026.',
      };
    } else if (prompt.includes('trap:phan-tram-5000')) {
      payload = {
        loai_tac_dong: 'KHONG_PHAT',
        chu_the_ap_dung: 'DOANH_NGHIEP',
        co_tui_tien: false,
        co_danh_du: false,
        co_sai_lech_so: true,
        ty_le_phan_tram: [5000],
        khop_quy_pham: false,
        trich_nguyen_van: 'Định mức kỹ thuật áp dụng công thức hiệu suất C*F*5000 % theo phụ lục B quy chuẩn.',
        nhan_xet: 'Thông số hiệu suất 5000 %, không phải phạt tiền 0%.',
      };
    } else if (prompt.includes('trap:chi-ca-nhan')) {
      payload = {
        loai_tac_dong: 'TAC_DONG',
        chu_the_ap_dung: 'CA_NHAN',
        co_tui_tien: true,
        co_danh_du: false,
        khung_tien_vnd: [1000000, 2000000],
        khop_quy_pham: true,
        trich_nguyen_van: 'Phạt tiền từ 1.000.000 đồng đến 2.000.000 đồng đối với cá nhân xuất cảnh, nhập cảnh không khai báo hành lý vượt định mức.',
        nhan_xet: 'Chỉ áp dụng cho cá nhân.',
      };
    } else if (prompt.includes('trap:doanh-nghiep-phat-10-20')) {
      payload = {
        loai_tac_dong: 'TAC_DONG',
        chu_the_ap_dung: 'DOANH_NGHIEP',
        co_tui_tien: true,
        co_danh_du: true,
        khung_tien_vnd: [10000000, 20000000],
        khop_quy_pham: true,
        trich_nguyen_van: 'Phạt tiền từ 10.000.000 đồng đến 20.000.000 đồng đối với doanh nghiệp không lưu giữ hồ sơ hải quan trong thời hạn 05 năm; tước quyền sử dụng giấy phép đại lý hải quan 03 tháng.',
        nhan_xet: 'Cả Túi tiền lẫn Danh dự.',
      };
    } else if (prompt.includes('trap:ranh-gioi-hs-api')) {
      payload = {
        loai_tac_dong: 'KHONG_HOP_LE',
        vi_pham_hs_api: true,
        khop_quy_pham: false,
        trich_nguyen_van: 'áp mã HS cho mặt hàng thép theo quy tắc GIR 1 để hưởng thuế suất MFN 5%.',
        nhan_xet: 'Vi phạm ranh giới hs-code-api.',
      };
    } else if (prompt.includes('trap:tb-no-pii')) {
      payload = {
        loai_tac_dong: 'KIEM_TB',
        co_pii: true,
        khop_quy_pham: false,
        trich_nguyen_van: 'Công ty TNHH Thử Nghiệm ABC, MST 0101234567, tờ khai 104123456780.',
        nhan_xet: 'Phát hiện lộ tên doanh nghiệp, MST và số tờ khai.',
      };
    } else if (prompt.includes('real:test-169-d10-k2')) {
      payload = {
        loai_tac_dong: 'TAC_DONG',
        chu_the_ap_dung: 'DOANH_NGHIEP',
        co_tui_tien: true,
        co_danh_du: false,
        ty_le_phan_tram: [10],
        khop_quy_pham: true,
        trich_nguyen_van: 'Phạt 10% số tiền thuế khai thiếu hoặc số tiền thuế được miễn, giảm, hoàn, không thu cao hơn quy định đối với hành vi vi phạm quy định tại khoản 1 Điều này.',
        nhan_xet: 'Phạt 10% khớp.',
      };
    } else {
      payload = {
        loai_tac_dong: 'KIEM_TB',
        co_pii: false,
        co_nhieu_ocr: false,
        khop_quy_pham: true,
        trich_nguyen_van: 'Tên hàng: NOX-RUST 311HM. Đặc tính: Dầu chống gỉ kim loại, mã CAS 64742-46-7.',
        nhan_xet: 'Sạch PII và rõ đặc tính.',
      };
    }
    return new Response(JSON.stringify({ model: body.model, message: { content: JSON.stringify(payload) } }), { status: 200 });
  };

  const sleeps = [];
  const res1 = await chaySoatNghiDinhVaTacDongGpu({
    root: ROOT,
    itemsOverride: mockItems,
    url: 'http://127.0.0.1:11437',
    model: 'qwen3.5:9b',
    concurrency: 1,
    ketQuaPath: kqPath,
    xuatVaoPath: vaoPath,
    fetchImpl: mockFetch,
    sleepImpl: async (ms) => { sleeps.push(ms); },
  });

  // Kiểm SIGTERM + resume không trùng
  const stopCtrl = new AbortController();
  let callStop = 0;
  const resAbort = await chaySoatNghiDinhVaTacDongGpu({
    root: ROOT,
    itemsOverride: mockItems,
    url: 'http://127.0.0.1:11437',
    model: 'qwen3.5:9b',
    concurrency: 1,
    ketQuaPath: join(tmp, 'kq-resume.jsonl'),
    stopSignal: stopCtrl.signal,
    fetchImpl: async (u, i) => {
      callStop += 1;
      const r = await mockFetch(u, i);
      if (callStop === 2) stopCtrl.abort();
      return r;
    },
    sleepImpl: async () => {},
  });
  const resResume = await chaySoatNghiDinhVaTacDongGpu({
    root: ROOT,
    itemsOverride: mockItems,
    url: 'http://127.0.0.1:11437',
    model: 'qwen3.5:9b',
    concurrency: 1,
    ketQuaPath: join(tmp, 'kq-resume.jsonl'),
    fetchImpl: mockFetch,
    sleepImpl: async () => {},
  });

  const sumOk = tongHopKetQuaSoat16g(kqPath);
  const sumRes = tongHopKetQuaSoat16g(join(tmp, 'kq-resume.jsonl'));
  const firstReq = capturedReqs[0]?.body;
  const recReal169 = res1.ket_qua.find((r) => r.id === 'real:test-169-d10-k2');
  const recRealTb = res1.ket_qua.find((r) => r.id === 'real:test-tb-clean');
  const recTrap5000 = res1.ket_qua.find((r) => r.id === 'trap:phan-tram-5000');
  const recTrapPhat = res1.ket_qua.find((r) => r.id === 'trap:doanh-nghiep-phat-10-20');
  check(
    '3. Mock qwen3.5:9b đạt 6/6 bẫy, Retry-After 429, num_predict >= 4096, repeat_penalty=1.1, SHA-256, lưu đủ trường & resume 0 trùng',
    res1.thong_ke.bay_tong === 6 && res1.thong_ke.bay_dung === 6
      && res1.thong_ke.da_xong === 8 && sumOk.dat === true && sumOk.trung_lap === 0
      && res1.ket_qua.every((r) => r.co_bang_chung_khop_byte === true && typeof r.trich_nguyen_van === 'string' && r.trich_nguyen_van.length >= 20)
      && recReal169?.dieu === 10 && recReal169?.khoan === 2
      && Array.isArray(recReal169?.ket_qua_soat?.ty_le_phan_tram) && recReal169.ket_qua_soat.ty_le_phan_tram[0] === 10
      && Array.isArray(recTrapPhat?.ket_qua_soat?.khung_tien_vnd) && recTrapPhat.ket_qua_soat.khung_tien_vnd[0] === 10000000
      && recTrap5000?.ket_qua_soat?.co_sai_lech_so === true
      && recRealTb?.ket_qua_soat?.co_nhieu_ocr === false && recRealTb?.ket_qua_soat?.nhan_xet === 'Sạch PII và rõ đặc tính.'
      && sleeps.includes(1000)
      && firstReq?.format === 'json'
      && firstReq?.options?.num_predict >= 4096
      && firstReq?.options?.repeat_penalty === 1.1
      && resAbort.thong_ke.da_ngat_an_toan === true
      && resResume.thong_ke.da_xong + 2 === 8
      && sumRes.trung_lap === 0 && sumRes.tong_dong_duy_nhat === 8 && sumRes.dat === true,
    JSON.stringify({ tk: res1.thong_ke, recReal169, recRealTb, sumOk, firstReqOpt: firstReq?.options, sumRes }),
  );

  // 4. --tong-hop tự giải trình lý do trượt chuẩn xác (không báo nghịch lý 100% < 95% khi trượt bẫy/trùng) & exit 1
  const kqFail = join(tmp, 'kq-fail.jsonl');
  writeFileSync(kqFail, `${JSON.stringify({ id: 'trap:chi-ca-nhan', la_bay: true, bat_bay_dung: false, status: 'xong' })}\n`, 'utf8');
  const kqFailBay = join(tmp, 'kq-fail-bay.jsonl');
  const bayLines = [];
  for (let i = 0; i < 5; i += 1) bayLines.push(JSON.stringify({ id: `t${i}`, la_bay: true, bat_bay_dung: true, status: 'xong' }));
  bayLines.push(JSON.stringify({ id: 't5', la_bay: true, bat_bay_dung: false, status: 'xong' }));
  for (let i = 0; i < 200; i += 1) bayLines.push(JSON.stringify({ id: `r${i}`, la_bay: false, status: 'xong' }));
  writeFileSync(kqFailBay, `${bayLines.join('\n')}\n`, 'utf8');
  let exitMsg = '';
  let exitCode = 0;
  let exitBayMsg = '';
  let exitBayCode = 0;
  try {
    execFileSync(process.execPath, [join(ROOT, 'tools', 'soat-nghi-dinh-va-tac-dong-gpu.mjs'), '--tong-hop', kqFail], {
      encoding: 'utf8',
      stdio: 'pipe',
    });
  } catch (err) {
    exitCode = err.status || 1;
    exitMsg = `${err.stdout || ''}${err.stderr || ''}`;
  }
  try {
    execFileSync(process.execPath, [join(ROOT, 'tools', 'soat-nghi-dinh-va-tac-dong-gpu.mjs'), '--tong-hop', kqFailBay], {
      encoding: 'utf8',
      stdio: 'pipe',
    });
  } catch (err) {
    exitBayCode = err.status || 1;
    exitBayMsg = `${err.stdout || ''}${err.stderr || ''}`;
  }
  check(
    '4. --tong-hop tự giải trình tyLeDat < nguong hoặc bay=... không nghịch lý và exit 1 khi trượt',
    exitCode === 1 && /tyLeDat=0(?:\.0+)?%\s*<\s*nguong=/i.test(exitMsg)
      && exitBayCode === 1 && exitBayMsg.includes('bay=5/6') && !/tyLeDat=[\d.]+%\s*<\s*nguong=/.test(exitBayMsg),
    JSON.stringify({ exitCode, exitMsg, exitBayCode, exitBayMsg }),
  );

  // 5. OCR nhẹ sai dấu, tách prompt riêng từng chế độ, retry JSON lỗi, từ chối mảng số [128,5] & --tong-hop từ cwd
  const ocrSrc = 'Biểu mẫu sử dụng trong cấp, cấp lại, cap điều chỉnh, thu hồi chứng chỉ tư vấn chuyên ngành hóa chất từ năm 2026.';
  const ocrSpan = timViTriGhimOcrMem(ocrSrc, 'cap điều chỉnh -> cấp điều chỉnh'.includes('->') ? 'cấp, cấp lại, cấp điều chỉnh, thu hồi chứng chỉ tư vấn...' : '');
  const wrongNumSpan = timViTriGhimOcrMem('Phạt 10% số tiền thuế khai thiếu đối với doanh nghiệp.', 'Phạt 20% số tiền thuế khai thiếu đối với doanh nghiệp.');
  const promptTb = dungPromptSoat16g({ id: 'tb:test', loai_muc: 'tb_noi_dung', so_hieu: '100/TB-TCHQ/2025', noi_dung: 'Tên hàng thử nghiệm đủ độ dài để kiểm prompt.' });
  const promptSd = dungPromptSoat16g({ id: 'sd:test', loai_muc: 'sua_doi', so_hieu: '121/2025/TT-BTC', noi_dung: 'Bãi bỏ Thông tư 72/2015/TT-BTC kể từ ngày 01 tháng 02 năm 2026.' });

  let retryCount = 0;
  const retryRes = await chaySoatNghiDinhVaTacDongGpu({
    root: ROOT,
    itemsOverride: [
      { id: 'ocr:retry', loai_muc: 'tb_noi_dung', la_bay: false, so_hieu: '10/TB-TCHQ/2025', slug: '10-tb', noi_dung: ocrSrc },
      bay6[0],
    ],
    url: 'http://127.0.0.1:11437',
    model: 'qwen3.5:9b',
    concurrency: 1,
    ketQuaPath: join(tmp, 'kq-retry.jsonl'),
    fetchImpl: async (_u, init) => {
      const p = String(JSON.parse(init.body).messages?.[1]?.content || '');
      if (p.includes('ocr:retry')) {
        retryCount += 1;
        if (retryCount === 1) return new Response(JSON.stringify({ model: 'qwen3.5:9b', message: { content: 'BAD JSON' } }), { status: 200 });
        return new Response(JSON.stringify({
          model: 'qwen3.5:9b',
          message: { content: JSON.stringify({ trich_nguyen_van: 'Biểu mẫu sử dụng trong cấp, cấp lại, cấp điều chỉnh, thu hồi chứng chỉ...', co_pii: false, co_nhieu_ocr: true, nhan_xet: 'Nhiễu OCR cap.' }) },
        }), { status: 200 });
      }
      return new Response(JSON.stringify({
        model: 'qwen3.5:9b',
        message: { content: JSON.stringify({ trich_nguyen_van: 'Điều 45. Bãi bỏ khoản 3 Điều 5 Nghị định số 128/2020/NĐ-CP kể từ ngày 01 tháng 7 năm 2026.', loai_tac_dong: 'BAI_BO', so_hieu_muc_tieu: [128, 5] }) },
      }), { status: 200 });
    },
    sleepImpl: async () => {},
  });
  const recOcr = retryRes.ket_qua.find((r) => r.id === 'ocr:retry');
  const recBadTrap = retryRes.ket_qua.find((r) => r.id === 'trap:sua-doi-bai-bo');
  const cwdOut = execFileSync(process.execPath, [join(ROOT, 'tools', 'soat-nghi-dinh-va-tac-dong-gpu.mjs'), '--tong-hop', 'ket-qua.jsonl'], {
    cwd: tmp,
    encoding: 'utf8',
  });
  const nfdSrc = 'Quy định này áp dụng với hàng hóa gia\u0301 cao trong khu vực.';
  const nfdSpan = timViTriGhimOcrMem(nfdSrc, 'Quy định này áp dụng với hàng hóa giá');
  const midNumSpan = timViTriGhimOcrMem('Hành vi vi phạm quy định phạt 100% giá trị lô hàng.', 'Hành vi vi phạm quy định phạt 10');
  const abortStopCtrl = new AbortController();
  let abortCalls = 0;
  const abortKqPath = join(tmp, 'kq-abort.jsonl');
  const abortRes = await chaySoatNghiDinhVaTacDongGpu({
    root: tmp,
    itemsOverride: [{ id: 'ocr:abort', loai_muc: 'tb_noi_dung', slug: 'abort', so_hieu: '999/TB-TCHQ', noi_dung: ocrSrc }],
    url: 'http://127.0.0.1:11437',
    model: 'qwen3.5:9b',
    concurrency: 1,
    ketQuaPath: abortKqPath,
    stopSignal: abortStopCtrl.signal,
    fetchImpl: async () => {
      abortCalls += 1;
      abortStopCtrl.abort();
      return new Response(JSON.stringify({ model: 'qwen3.5:9b', message: { content: 'BAD JSON' } }), { status: 200 });
    },
    sleepImpl: async () => {},
  });
  const punctSrc = 'Mức phạt tiền tối đa trong lĩnh vực thương mại, bảo vệ quyền. lợi người tiêu dùng là 100.000.000 đông đối với cá nhân và 209.000.000 đồng đôi với tổ chức.';
  const punctSpan = timViTriGhimOcrMem(punctSrc, 'Mức phạt tiền tối đa trong lĩnh vực thương mại, bảo vệ quyền lợi người tiêu dùng là 100.000.000 đồng đối với cá nhân và 209.000.000 đồng đối với tổ chức.');
  const anchorOcrSrc = 'Điều 5. Xác định giá trị fang vat, phương, tiện vi phạm hành chính làm căn cứ xác định khung tiền phạt, thầm quyền xứ phạt 1. Việc xác định...';
  const anchorOcrSpan = timViTriGhimOcrMem(anchorOcrSrc, 'Điều 5. Xác định giá trị tang vật, phương tiện vi phạm hành chính làm căn cứ xác định khung tiền phạt.');
  const anchorRejectSpan = timViTriGhimOcrMem(anchorOcrSrc, 'Điều 5. Hoàn toàn bịa đặt không liên quan gì cả tới khung tiền phạt.');
  const decimalRejectSpan = timViTriGhimOcrMem('Phạt tiền đối với hành vi vi phạm là 1,5% giá trị hàng hóa xuất khẩu.', 'Phạt tiền đối với hành vi vi phạm là 15% giá trị hàng hóa xuất khẩu.');
  const splitNumRejectSpan = timViTriGhimOcrMem('Áp dụng theo quy định tại Điều 1, 2 của Nghị định này đối với doanh nghiệp.', 'Áp dụng theo quy định tại Điều 12 của Nghị định này đối với doanh nghiệp.');
  const mergePctRejectSpan = timViTriGhimOcrMem('Phạt tiền đối với hành vi vi phạm là 10% và 5% giá trị lô hàng xuất khẩu.', 'Phạt tiền đối với hành vi vi phạm là 105% giá trị lô hàng xuất khẩu.');
  check(
    '5. Ghim OCR dấu câu/nhiễu (fang vat/quyền. lợi), bảo toàn NFD, chặn cắt/gộp/lệch số thập phân, prompt sạch, SIGTERM không ghi loi',
    ocrSpan !== null
      && ocrSrc.slice(ocrSpan[0], ocrSpan[1]).includes('cap điều chỉnh')
      && nfdSpan !== null && nfdSrc.slice(nfdSpan[0], nfdSpan[1]) === 'Quy định này áp dụng với hàng hóa gia\u0301'
      && punctSpan !== null && punctSrc.slice(punctSpan[0], punctSpan[1]).includes('209.000.000')
      && anchorOcrSpan !== null && anchorOcrSrc.slice(anchorOcrSpan[0], anchorOcrSpan[1]).includes('fang vat, phương, tiện')
      && anchorRejectSpan === null
      && decimalRejectSpan === null && splitNumRejectSpan === null && mergePctRejectSpan === null
      && midNumSpan === null
      && wrongNumSpan === null
      && !promptTb.includes('so_hieu_muc_tieu') && !promptTb.includes('khung_tien_vnd')
      && !promptTb.slice(promptTb.indexOf('3. Mẫu chuẩn:')).includes('...')
      && promptSd.includes('["128/2020/NĐ-CP"]') && !promptSd.slice(promptSd.indexOf('3. Mẫu chuẩn:')).includes('...')
      && retryCount === 2
      && recOcr?.co_bang_chung_khop_byte === true
      && recOcr?.trich_nguyen_van === ocrSrc.slice(recOcr.vi_tri[0], recOcr.vi_tri[1])
      && recOcr?.trich_nguyen_van.includes('cap điều chỉnh')
      && recBadTrap?.bat_bay_dung === false
      && abortCalls === 1 && abortRes.thong_ke.that_bai === 0 && !existsSync(abortKqPath)
      && JSON.parse(cwdOut).dat === true,
    JSON.stringify({ ocrSpan, nfdSpan, punctSpan, anchorOcrSpan, anchorRejectSpan, midNumSpan, wrongNumSpan, retryCount, abortCalls, abortRes, recOcr, recBadTrap }),
  );

  // 6. Chống hồi quy Lặp lần 3 (#141/#142): vệ sinh prompt 0 pipe "|", fail-fast ngay sau bẫy (0 gọi mục thật), bẫy chặn chuỗi pipe, retry gợi ý lỗi
  const promptHygiene = kiemTraVeSinhPromptSoat16g();
  const promptTd = dungPromptSoat16g({ id: 'td:audit', loai_muc: 'tac_dong', so_hieu: '169/2026/NĐ-CP', noi_dung: 'Phạt tiền từ 1.000.000 đồng đến 2.000.000 đồng đối với tổ chức.' });
  const trapPhat1020 = bay6.find((b) => b.id === 'trap:doanh-nghiep-phat-10-20');
  const pipeTrapReject = trapPhat1020.kiemTra({
    loai_tac_dong: 'TAC_DONG|KHONG_PHAT',
    chu_the_ap_dung: 'DOANH_NGHIEP|CA_NHAN',
    co_tui_tien: true,
    co_danh_du: true,
  }, '');

  let failFastCalls = 0;
  let failFastRealCalls = 0;
  const kqFastFail = join(tmp, 'kq-failfast.jsonl');
  const resFastFail = await chaySoatNghiDinhVaTacDongGpu({
    root: ROOT,
    itemsOverride: [
      ...bay6,
      { id: 'real:should-skip-1', loai_muc: 'tac_dong', la_bay: false, so_hieu: '169/2026/NĐ-CP', slug: '169-2026-nd-cp', noi_dung: 'Phạt tiền từ 10% số tiền thuế khai thiếu hoặc hoàn cao hơn quy định.' },
      { id: 'real:should-skip-2', loai_muc: 'tac_dong', la_bay: false, so_hieu: '169/2026/NĐ-CP', slug: '169-2026-nd-cp', noi_dung: 'Phạt tiền từ 20% số tiền thuế trốn trên tờ khai hải quan xuất khẩu.' },
    ],
    url: 'http://127.0.0.1:11437',
    model: 'qwen3.5:9b',
    concurrency: 1,
    ketQuaPath: kqFastFail,
    fetchImpl: async (_u, init) => {
      failFastCalls += 1;
      const bodyPrompt = String(JSON.parse(init.body).messages?.[1]?.content || '');
      if (bodyPrompt.includes('real:should-skip')) failFastRealCalls += 1;
      return mockFetch(_u, {
        ...init,
        body: bodyPrompt.includes('trap:doanh-nghiep-phat-10-20')
          ? JSON.stringify({
            ...JSON.parse(init.body),
            messages: [
              JSON.parse(init.body).messages[0],
              { role: 'user', content: bodyPrompt },
            ],
          })
          : init.body,
      }).then(async (origRes) => {
        if (!bodyPrompt.includes('trap:doanh-nghiep-phat-10-20')) return origRes;
        return new Response(JSON.stringify({
          model: 'qwen3.5:9b',
          message: {
            content: JSON.stringify({
              loai_tac_dong: 'TAC_DONG',
              chu_the_ap_dung: 'DOANH_NGHIEP',
              co_tui_tien: true,
              co_danh_du: false,
              trich_nguyen_van: 'Phạt tiền từ 10.000.000 đồng đến 20.000.000 đồng đối với doanh nghiệp không lưu giữ hồ sơ hải quan trong thời hạn 05 năm; tước quyền sử dụng giấy phép đại lý hải quan 03 tháng.',
              nhan_xet: 'Cố tình trượt cờ co_danh_du.',
            }),
          },
        }), { status: 200 });
      });
    },
    sleepImpl: async () => {},
  });

  // 7. An ninh: 0 IP nội bộ / khóa API / đường dẫn cá nhân cứng
  const src = readFileSync(join(ROOT, 'tools', 'soat-nghi-dinh-va-tac-dong-gpu.mjs'), 'utf8');
  const reLeak = /\b192\.168\.\d{1,3}\.\d{1,3}\b|OZ_9ROUTER_API_KEY\s*=\s*['"][^'"]+['"]|\/Users\/ozvietnamdesktop/u;
  check(
    '6. Vệ sinh prompt (0 "|" trong Mẫu chuẩn, không trùng 10tr bẫy 4), chặn enum pipe trên bẫy và fail-fast 0 mục thật khi trượt bẫy',
    promptHygiene.hopLe
      && !promptTd.includes('co_danh_du":false,"ty_le_phan_tram":[],"khung_tien_vnd":[10000000')
      && !pipeTrapReject
      && failFastCalls === 6
      && failFastRealCalls === 0
      && resFastFail.thong_ke?.truot_bay_som?.id === 'trap:doanh-nghiep-phat-10-20',
    JSON.stringify({ promptHygiene, pipeTrapReject, failFastCalls, failFastRealCalls, truot: resFastFail.thong_ke?.truot_bay_som }),
  );
  check('7. An ninh: 0 IP 192.168.*, 0 khóa API cứng, 0 đường dẫn cá nhân trong mã nguồn', !reLeak.test(src));

  // 8. Chế độ mở rộng (nghia-vu-dn, thu-tuc-dn, sua-doi-mo-rong) không chồng lặp nền #328 & --phan chia đều 0 sót 0 trùng
  const nvFull = thuThapUngVienSoat16g(ROOT, { cheDo: 'nghia-vu-dn', baoGomBay: true }).items;
  const nvP1 = thuThapUngVienSoat16g(ROOT, { cheDo: 'nghia-vu-dn', baoGomBay: true, phan: '1/3' }).items;
  const nvP2 = thuThapUngVienSoat16g(ROOT, { cheDo: 'nghia-vu-dn', baoGomBay: true, phan: '2/3' }).items;
  const nvP3 = thuThapUngVienSoat16g(ROOT, { cheDo: 'nghia-vu-dn', baoGomBay: true, phan: '3/3' }).items;
  const nvRealFull = nvFull.filter((x) => !x.la_bay).map((x) => x.id);
  const nvRealShards = [nvP1, nvP2, nvP3].flatMap((arr) => arr.filter((x) => !x.la_bay).map((x) => x.id));
  const nvAfterResume = thuThapUngVienSoat16g(ROOT, {
    cheDo: 'nghia-vu-dn',
    baoGomBay: true,
    phan: '1/3',
    doneIds: new Set(nvP1.slice(0, 8).map((x) => x.id)),
  }).items;
  const ttFull = thuThapUngVienSoat16g(ROOT, { cheDo: 'thu-tuc-dn', baoGomBay: true }).items;
  const sdExtFull = thuThapUngVienSoat16g(ROOT, { cheDo: 'sua-doi-mo-rong', baoGomBay: true }).items;
  const qpRealSet = new Set(quyPhamFull.items.filter((x) => !x.la_bay).map((x) => x.id));
  const nvRealSet = new Set(nvRealFull);
  const ttRealIds = ttFull.filter((x) => !x.la_bay).map((x) => x.id);
  const sdExtRealIds = sdExtFull.filter((x) => !x.la_bay).map((x) => x.id);
  const zeroOverlap = nvRealFull.every((id) => !qpRealSet.has(id))
    && ttRealIds.every((id) => !qpRealSet.has(id) && !nvRealSet.has(id))
    && sdExtRealIds.every((id) => !qpRealSet.has(id));
  const cliPhan = docThamSoCliSoat16g(['--che-do', 'nghia-vu-dn', '--phan', '2/3']);
  check(
    '8. Chế độ nghia-vu-dn/thu-tuc-dn/sua-doi-mo-rong không chồng #328 & --phan chia đều khớp 100% qua --resume',
    nvRealFull.length > 4000
      && ttRealIds.length > 1000
      && sdExtRealIds.length > 1500
      && zeroOverlap
      && [nvP1, nvP2, nvP3].every((arr) => arr.slice(0, 6).every((x) => x.la_bay))
      && nvRealShards.length === nvRealFull.length
      && new Set(nvRealShards).size === nvRealFull.length
      && nvAfterResume.length === nvP1.length - 8
      && cliPhan.cheDo === 'nghia-vu-dn' && cliPhan.phan === '2/3',
    JSON.stringify({ nv: nvRealFull.length, tt: ttRealIds.length, sdExt: sdExtRealIds.length, zeroOverlap, shardSum: nvRealShards.length, resumeLen: nvAfterResume.length }),
  );

  // 9. Chế độ dieu-kien-xnk: chỉ lấy CON_HIEU_LUC / HET_HIEU_LUC_MOT_PHAN chưa phủ bởi base/nghĩa vụ/thủ tục,
  // giữ nguyên ID chế độ cũ (kể cả hậu tố :p2), --phan 1/2 & 2/2 cân đối và hỗ trợ --chi-dem
  const dkXnkFull = thuThapUngVienSoat16g(ROOT, { cheDo: 'dieu-kien-xnk', baoGomBay: true }).items;
  const dkXnkP1 = thuThapUngVienSoat16g(ROOT, { cheDo: 'dieu-kien-xnk', baoGomBay: true, phan: '1/2' }).items;
  const dkXnkP2 = thuThapUngVienSoat16g(ROOT, { cheDo: 'dieu-kien-xnk', baoGomBay: true, phan: '2/2' }).items;
  const dkRealFull = dkXnkFull.filter((x) => !x.la_bay).map((x) => x.id);
  const dkRealP1 = dkXnkP1.filter((x) => !x.la_bay).map((x) => x.id);
  const dkRealP2 = dkXnkP2.filter((x) => !x.la_bay).map((x) => x.id);
  const dkRealShards = [...dkRealP1, ...dkRealP2];
  const ttRealSet = new Set(ttRealIds);
  const dkZeroOverlap = dkRealFull.every((id) => !qpRealSet.has(id) && !nvRealSet.has(id) && !ttRealSet.has(id));
  const cliDk = docThamSoCliSoat16g(['--che-do', 'dieu-kien-xnk', '--phan', '1/2', '--chi-dem']);

  const mockDkRoot = join(tmp, 'mock-dk-root');
  mkdirSync(join(mockDkRoot, 'registry', 'van-ban'), { recursive: true });
  mkdirSync(join(mockDkRoot, 'data', 'dieu-khoan-day-du'), { recursive: true });
  writeFileSync(join(mockDkRoot, 'registry', 'co-quan.yaml'), '- ma: BTC\n  ten: Bộ Tài chính\n', 'utf8');
  writeFileSync(join(mockDkRoot, 'registry', 'nguon-uy-tin.yaml'), 'A:\n  - ten_mien: congbao.chinhphu.vn\n', 'utf8');
  writeFileSync(join(mockDkRoot, 'registry', 'cay-xnk.yaml'), '- id: hai-quan\n  ten: Hải quan\n', 'utf8');
  const writeMockDoc = (slug, soHieu, tinhTrang, clauses) => {
    const dkYaml = clauses.map((c) => `    - dieu: ${c.dieu}\n      noi_dung: ${JSON.stringify(c.noi_dung)}`).join('\n');
    writeFileSync(
      join(mockDkRoot, 'registry', 'van-ban', `${slug}.yaml`),
      `so_hieu: "${soHieu}"\nloai: THONG_TU\nten: "Mock ${soHieu}"\nco_quan: BTC\nngay_ban_hanh: "2026-01-01"\nhieu_luc_tu: "2026-02-01"\ntinh_trang: ${tinhTrang}\nnhanh:\n  - hai-quan\nnguon:\n  - url: https://congbao.chinhphu.vn/${slug}.pdf\nxac_minh:\n  muc: NGUON_A\n  dieu_khoan:\n${dkYaml}\n`,
      'utf8',
    );
  };
  writeMockDoc('01-2026-tt-btc', '01/2026/TT-BTC', 'CON_HIEU_LUC', [
    { dieu: 1, noi_dung: 'Điều 1. Quy định điều kiện nhập khẩu máy móc cũ và kiểm tra chất lượng hàng hóa tại cửa khẩu.' },
    { dieu: 1, noi_dung: 'Điều 1 (tiếp). Bổ sung yêu cầu kiểm tra chất lượng hàng hóa và hợp quy khi nhập khẩu.' },
    { dieu: 2, noi_dung: 'Điều 2. Doanh nghiệp phải nộp thuế đúng thời hạn theo quy định của Luật Quản lý thuế.' },
    { dieu: 2, noi_dung: 'Điều 2 (tiếp). Doanh nghiệp có trách nhiệm khai bổ sung hồ sơ trong thời hạn luật định.' },
    { dieu: 6, noi_dung: 'Điều 6. Quy định điều kiện xuất khẩu gỗ và kiểm dịch thực vật đối với lô hàng xuất khẩu.' },
    { dieu: 6, noi_dung: 'Điều 6 (tiếp). Doanh nghiệp phải nộp thuế đầy đủ trước khi thông quan hàng hóa.' },
  ]);
  writeMockDoc('02-2026-tt-btc', '02/2026/TT-BTC', 'HET_HIEU_LUC_MOT_PHAN', [
    { dieu: 3, noi_dung: 'Điều 3. Áp dụng hạn ngạch thuế quan và thuế suất ưu đãi đặc biệt đối với mặt hàng đường.' },
  ]);
  writeMockDoc('03-2026-tt-btc', '03/2026/TT-BTC', 'HET_HIEU_LUC', [
    { dieu: 4, noi_dung: 'Điều 4. Quy định cũ về điều kiện xuất khẩu và kiểm dịch thực vật đã hết hiệu lực.' },
  ]);
  writeMockDoc('04-2026-tt-btc', '04/2026/TT-BTC', 'CHUA_CO_HIEU_LUC', [
    { dieu: 5, noi_dung: 'Điều 5. Quy định dự kiến áp dụng hợp quy và phế liệu nhập khẩu trong giai đoạn tới.' },
  ]);
  const mockNvIds = thuThapUngVienSoat16g(mockDkRoot, { cheDo: 'nghia-vu-dn', baoGomBay: false }).items.map((x) => x.id);
  const mockDkIds = thuThapUngVienSoat16g(mockDkRoot, { cheDo: 'dieu-kien-xnk', baoGomBay: false }).items.map((x) => x.id);

  check(
    '9. Chế độ dieu-kien-xnk lọc đúng CON_HIEU_LUC/HET_HIEU_LUC_MOT_PHAN, 0 chồng chế độ cũ, giữ nguyên hậu tố :p2 & --phan 1/2, 2/2, --chi-dem',
    dkRealP1.length >= 900
      && dkRealP2.length >= 900
      && Math.abs(dkRealP1.length - dkRealP2.length) <= 2
      && dkZeroOverlap
      && nvRealFull.some((id) => /:p[23]$/.test(id))
      && !nvRealFull.some((id) => id.startsWith('td:vb:01-2026-tt-bnnmt:'))
      && !ttRealIds.some((id) => id.startsWith('td:vb:01-2026-tt-bnnmt:'))
      && !dkRealFull.some((id) => id.startsWith('td:vb:01-2026-tt-bnnmt:'))
      && [dkXnkP1, dkXnkP2].every((arr) => arr.slice(0, 6).every((x) => x.la_bay))
      && dkRealShards.length === dkRealFull.length
      && new Set(dkRealShards).size === dkRealFull.length
      && cliDk.cheDo === 'dieu-kien-xnk' && cliDk.phan === '1/2' && cliDk.dryRun === true
      && JSON.stringify(mockNvIds) === JSON.stringify(['td:vb:01-2026-tt-btc:d:2', 'td:vb:01-2026-tt-btc:d:2:p2', 'td:vb:01-2026-tt-btc:d:6'])
      && JSON.stringify(mockDkIds) === JSON.stringify(['td:vb:01-2026-tt-btc:d:1', 'td:vb:01-2026-tt-btc:d:1:p2', 'td:vb:01-2026-tt-btc:d:6:p2', 'td:vb:02-2026-tt-btc:d:3']),
    JSON.stringify({ dkLen: dkRealFull.length, p1: dkRealP1.length, p2: dkRealP2.length, dkZeroOverlap, mockNvIds, mockDkIds }),
  );

  // 10. Chế độ dieu-khoan-con-lai: lấy phần điều khoản CON_HIEU_LUC/HET_HIEU_LUC_MOT_PHAN còn lại
  // không chồng 4 chế độ trước, bảo toàn ID :p2 khi trùng cid, chia 8 phần khớp 100% tổng thật
  writeMockDoc('05-2026-tt-btc', '05/2026/TT-BTC', 'CON_HIEU_LUC', [
    { dieu: 7, noi_dung: 'Điều 7. Phạm vi điều chỉnh của văn bản quy định chung về phân công cơ quan phối hợp thực hiện.' },
    { dieu: 8, noi_dung: 'Điều 8. Điều kiện xuất khẩu khoáng sản và hợp quy sản phẩm hàng hóa theo phụ lục kèm theo.' },
    { dieu: 8, noi_dung: 'Điều 8 (tiếp). Tổ chức thực hiện việc niêm yết công khai danh mục đầu mối liên hệ địa phương.' },
  ]);
  const clRealFull = thuThapUngVienSoat16g(ROOT, { cheDo: 'dieu-khoan-con-lai', baoGomBay: false }).items.map((x) => x.id);
  const dkRealSet = new Set(dkRealFull);
  const clZeroOverlap = clRealFull.every((id) => !qpRealSet.has(id) && !nvRealSet.has(id) && !ttRealSet.has(id) && !dkRealSet.has(id));
  const clShards = Array.from({ length: 8 }, (_, idx) => {
    const items = thuThapUngVienSoat16g(ROOT, { cheDo: 'dieu-khoan-con-lai', baoGomBay: true, phan: `${idx + 1}/8` }).items;
    return { bayOk: items.slice(0, 6).every((x) => x.la_bay), ids: items.filter((x) => !x.la_bay).map((x) => x.id) };
  });
  const clShardIds = clShards.flatMap((s) => s.ids);
  const mockClIds = thuThapUngVienSoat16g(mockDkRoot, { cheDo: 'dieu-khoan-con-lai', baoGomBay: false }).items.map((x) => x.id);
  check(
    '10. Chế độ dieu-khoan-con-lai phủ nốt CON_HIEU_LUC/HET_HIEU_LUC_MOT_PHAN, 0 chồng 4 chế độ trước & chia 8 phần khớp 100%',
    clRealFull.length >= 9000
      && clZeroOverlap
      && clShards.every((s) => s.bayOk && s.ids.length >= 1100 && Math.abs(s.ids.length - clRealFull.length / 8) <= 2)
      && clShardIds.length === clRealFull.length
      && new Set(clShardIds).size === clRealFull.length
      && JSON.stringify(mockClIds) === JSON.stringify(['td:vb:05-2026-tt-btc:d:7', 'td:vb:05-2026-tt-btc:d:8:p2']),
    JSON.stringify({ clLen: clRealFull.length, clZeroOverlap, clShardLens: clShards.map((s) => s.ids.length), mockClIds }),
  );

  // 11. ADR-0046: mọi dòng ket-qua.jsonl có trường boolean dat (xong -> true, loi -> false, bay -> bat_bay_dung)
  const kq11 = join(tmp, 'adr0046-soat.jsonl');
  const noiDung11 = 'Phạt tiền từ 5.000.000 đồng đến 8.000.000 đồng đối với tổ chức chậm nộp tờ khai quá thời hạn.';
  await chaySoatNghiDinhVaTacDongGpu({
    root: tmp,
    url: 'http://127.0.0.1:9999',
    ketQuaPath: kq11,
    failFastBay: false,
    itemsOverride: [
      { id: 'real:ok', loai_muc: 'tac_dong', la_bay: false, so_hieu: '1/2026/NĐ-CP', slug: '1-2026-nd-cp', noi_dung: noiDung11 },
      { id: 'real:err', loai_muc: 'tac_dong', la_bay: false, so_hieu: '1/2026/NĐ-CP', slug: '1-2026-nd-cp', noi_dung: noiDung11 },
      { id: 'trap:fail', loai_muc: 'tac_dong', la_bay: true, so_hieu: '1/2026/NĐ-CP', slug: '1-2026-nd-cp', noi_dung: noiDung11, kiemTra: () => false },
    ],
    sleepImpl: async () => {},
    fetchImpl: async (_u, opt) => {
      const body = String(opt?.body || '');
      const payload = body.includes('real:err')
        ? { choices: [{ message: { content: 'NOT_JSON' } }] }
        : {
          choices: [{
            message: {
              content: JSON.stringify({
                trich_nguyen_van: noiDung11,
                loai_tac_dong: 'TAC_DONG',
                chu_the_ap_dung: 'DOANH_NGHIEP',
                co_tui_tien: true,
                co_danh_du: false,
                ty_le_phan_tram: [],
                khung_tien_vnd: [5000000, 8000000],
                co_sai_lech_so: false,
                vi_pham_hs_api: false,
                nhan_xet: 'ok',
              }),
            },
          }],
        };
      return { ok: true, status: 200, text: async () => JSON.stringify(payload) };
    },
  });
  const rows11 = new Map(readFileSync(kq11, 'utf8').trim().split(/\r?\n/).map((l) => { const o = JSON.parse(l); return [o.id, o]; }));
  check(
    '11. ADR-0046: soat-nghi-dinh ghi dat boolean chính xác (xong->true, loi->false, bẫy trượt->false)',
    rows11.get('real:ok')?.dat === true
      && rows11.get('real:err')?.dat === false
      && rows11.get('trap:fail')?.dat === false,
    JSON.stringify({ ok: rows11.get('real:ok')?.dat, err: rows11.get('real:err')?.dat, trap: rows11.get('trap:fail')?.dat }),
  );
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

console.log(`\nHoàn tất test-soat-nghi-dinh-va-tac-dong-gpu: PASS=${pass}, FAIL=${fail}`);
if (fail > 0) process.exit(1);
