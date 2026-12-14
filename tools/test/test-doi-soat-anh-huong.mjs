// Bộ kiểm thử cho Q2-2: phat-su-kien-thay-doi.mjs (HMAC-SHA256 + CloudEvents + retry) & doi-soat-anh-huong.mjs (0-PII, ERP, hs-code-api).
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT } from '../lib/registry.mjs';
import {
  doiSoatDanhSachLoHang,
  kiemTraKhongChuaDuLieuKhach,
  trichTapDongBoHsCodeApi,
} from '../lib/doi-soat-anh-huong.mjs';
import {
  CHUAN_SU_KIEN,
  kyHmacSha256,
  phatSuKienThayDoi,
  taoGoiSuKienThayDoi,
  xacThucChuKyWebhook,
} from '../phat-su-kien-thay-doi.mjs';

let pass = 0;
let fail = 0;
const t = (name, cond, extra = '') => {
  if (cond) { pass += 1; console.log(`PASS ${name}`); }
  else { fail += 1; console.log(`FAIL ${name} ${extra}`); }
};

const tmpDirs = [];
const makeTmp = (p) => {
  const d = mkdtempSync(join(tmpdir(), p));
  tmpDirs.push(d);
  return d;
};

const sampleBtd = {
  luoc_do_phien_ban: '1.10.0',
  chuan_thay_doi: 'bang-thay-doi@1',
  tu_phien_ban: '2027-05-01',
  den_phien_ban: '2027-05-02',
  co_thay_doi: true,
  thong_ke: { van_ban_moi: 1, doi_tinh_trang: 1, ma_hs_anh_huong: 2 },
  van_ban_moi: [{ so_hieu: '63/2026/TT-BKHCN' }],
  doi_tinh_trang: [{ so_hieu: '11/2018/TT-BTTTT', trang_thai_moi: 'HET_HIEU_LUC' }],
  dieu_khoan_bi_sua: [{ id: 'vb:37-2026-nd-cp:d:40', so_hieu: '37/2026/NĐ-CP' }],
  ma_hs_anh_huong: [
    {
      ma_hs: '851762',
      nut_bieu: 'bieu:851762',
      ly_do: ['DOI_TINH_TRANG', 'DANH_MUC_HS_DOI'],
      van_ban: ['11/2018/TT-BTTTT', '63/2026/TT-BKHCN'],
      thu_tuc_ids: ['tt:btttt-cam-cntt-cu'],
      pvtm_ids: [],
    },
    {
      ma_hs: '76041010',
      nut_bieu: 'bieu:76041010',
      ly_do: ['PVTM_DOI'],
      van_ban: ['1942/QĐ-BCT'],
      thu_tuc_ids: [],
      pvtm_ids: ['pvtm:er01.ad05'],
    },
  ],
};

try {
  // 1. Ký & xác thực HMAC-SHA256 webhook
  const secret = 'oz-test-hmac-secret';
  const evt = taoGoiSuKienThayDoi({
    bangThayDoi: sampleBtd,
    sha: 'abc1234',
    releaseTag: 'dist-2027-05-02',
    bangThayDoiUrl: 'https://github.com/ozvietnam/oz-wiki-plhq/releases/download/dist-2027-05-02/bang-thay-doi.json',
  });
  const raw = JSON.stringify(evt);
  const sig = kyHmacSha256(raw, secret);
  t('1. CloudEvents + kyHmacSha256 + xacThucChuKyWebhook chuẩn timingSafeEqual',
    evt.chuan_su_kien === CHUAN_SU_KIEN
    && evt.data.ma_hs_anh_huong_top.includes('851762')
    && xacThucChuKyWebhook(raw, sig, secret) === true
    && xacThucChuKyWebhook(raw, 'sha256=' + '0'.repeat(64), secret) === false);

  // 2. Phát sự kiện với mock fetch retry & dry-run
  let calls = 0;
  const mockFetch = async (url, init) => {
    calls += 1;
    if (url.includes('erp') && calls === 2) return { ok: false, status: 503 };
    return { ok: true, status: 202, headers: init?.headers };
  };
  const emitRes = await phatSuKienThayDoi({
    bangThayDoi: sampleBtd,
    sha: 'abc1234',
    releaseTag: 'dist-2027-05-02',
    hsCodeApiToken: 'tok-test',
    webhooks: { ozplugin: 'https://example.invalid/ozplugin', erp_xnk: 'https://example.invalid/erp', content: '' },
    hmacSecret: secret,
    fetchFn: mockFetch,
  });
  const hsOk = emitRes.ket_qua.find((x) => x.dich === 'hs-code-api');
  const erpOk = emitRes.ket_qua.find((x) => x.dich === 'erp_xnk');
  const cntSkip = emitRes.ket_qua.find((x) => x.dich === 'content');
  t('2. phatSuKienThayDoi: gửi dispatch + retry webhook thành công & bỏ qua êm kênh chưa cấu hình',
    hsOk?.ok === true && erpOk?.ok === true && erpOk?.da_ky_hmac === true && cntSkip?.trang_thai === 'BO_QUA_CHUA_CAU_HINH');

  // 3. Đối soát đơn hàng một chiều 0-PII (ERP-XNK)
  const dsLo = [
    { ref_id: 'PO-001', ma_hs: '85176299', ngay_du_kien: '2027-05-10' },
    { ref_id: 'PO-002', ma_hs: '71131190', so_hieu_tham_chieu: ['37/2026/NĐ-CP'] },
    { ref_id: 'PO-003', ma_hs: '01022100' },
  ];
  const dsKq = doiSoatDanhSachLoHang(sampleBtd, dsLo, { today: '2027-05-02' });
  t('3. doiSoatDanhSachLoHang: bắt khớp tiền tố HS (85176299) & văn bản tham chiếu (37/2026), bỏ qua lô sạch PO-003',
    dsKq.an_toan_khong_pii === true
    && dsKq.tong_lo_kiem === 3
    && dsKq.tong_lo_anh_huong === 2
    && dsKq.lo_anh_huong.some((x) => x.ref_id === 'PO-001' && x.co_canh_bao === 'CAN_RA_SOAT_PHAP_LY' && x.thu_tuc_ids.includes('tt:btttt-cam-cntt-cu'))
    && dsKq.lo_anh_huong.some((x) => x.ref_id === 'PO-002' && x.ly_do.includes('VAN_BAN_THAM_CHIEU_SUA_DIEU'))
    && dsKq.tan_suat_ma_hs_gop['85176299'] === 1);

  // 4. Tường lửa chặn PII khách hàng (Q2-Đ5)
  let piiErr = null;
  try {
    kiemTraKhongChuaDuLieuKhach([{ ref_id: 'PO-9', ma_hs: '851762', mst: '0101234567' }]);
  } catch (e) {
    piiErr = e;
  }
  let piiErr2 = null;
  try {
    doiSoatDanhSachLoHang(sampleBtd, [{ ref_id: 'PO-10', ma_hs: '851762', ten_khach_hang: 'Cong ty ABC' }]);
  } catch (e) {
    piiErr2 = e;
  }
  let piiErr3 = null;
  try {
    doiSoatDanhSachLoHang(sampleBtd, [{ ref_id: 'PO-11', ma_hs: '851762', nested: [{ partnerEntityId: 'C-01' }] }]);
  } catch (e) {
    piiErr3 = e;
  }
  t('4. Q2-Đ5 Tường lửa 0-PII: ném lỗi VI_PHAM_BAO_MAT_DU_LIEU_KHACH khi có mst / ten_khach_hang / lồng sâu',
    piiErr?.code === 'VI_PHAM_BAO_MAT_DU_LIEU_KHACH'
    && piiErr2?.code === 'VI_PHAM_BAO_MAT_DU_LIEU_KHACH'
    && piiErr3?.code === 'VI_PHAM_BAO_MAT_DU_LIEU_KHACH');

  // 4b. Tương thích biến môi trường workflow PLHQ_WEBHOOK_URLS + PLHQ_WEBHOOK_SECRET + HS_CODE_API_REPO
  const savedEnv = {
    PLHQ_WEBHOOK_URLS: process.env.PLHQ_WEBHOOK_URLS,
    PLHQ_WEBHOOK_SECRET: process.env.PLHQ_WEBHOOK_SECRET,
    HS_CODE_API_REPO: process.env.HS_CODE_API_REPO,
    HS_CODE_API_DISPATCH_TOKEN: process.env.HS_CODE_API_DISPATCH_TOKEN,
  };
  process.env.PLHQ_WEBHOOK_URLS = 'https://example.invalid/w1,https://example.invalid/w2';
  process.env.PLHQ_WEBHOOK_SECRET = 'wf-secret';
  process.env.HS_CODE_API_REPO = 'ozvietnam/hs-code-api';
  process.env.HS_CODE_API_DISPATCH_TOKEN = 'wf-token';
  let envEmitRes;
  try {
    envEmitRes = await phatSuKienThayDoi({ bangThayDoi: sampleBtd, fetchFn: mockFetch });
  } finally {
    for (const [k, v] of Object.entries(savedEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
  t('4b. Đọc đúng biến env workflow PLHQ_WEBHOOK_URLS + PLHQ_WEBHOOK_SECRET + HS_CODE_API_REPO',
    envEmitRes.ket_qua.some((x) => x.dich === 'plhq_webhook_1' && x.ok === true && x.da_ky_hmac === true)
    && envEmitRes.ket_qua.some((x) => x.dich === 'plhq_webhook_2' && x.ok === true && x.da_ky_hmac === true)
    && envEmitRes.ket_qua.some((x) => x.dich === 'hs-code-api' && x.ok === true));

  // 5. Trích tập đồng bộ cho hs-code-api + CLI thật
  const hsSync = trichTapDongBoHsCodeApi(sampleBtd);
  const tmpDir = makeTmp('dsah-');
  writeFileSync(join(tmpDir, 'btd.json'), JSON.stringify(sampleBtd));
  writeFileSync(join(tmpDir, 'lo.json'), JSON.stringify(dsLo));
  const cliErp = JSON.parse(execFileSync('node', [join(ROOT, 'tools', 'doi-soat-anh-huong.mjs'), '--bang-thay-doi', join(tmpDir, 'btd.json'), '--lo-hang', join(tmpDir, 'lo.json'), '--json'], { cwd: ROOT, encoding: 'utf8' }));
  const cliHs = JSON.parse(execFileSync('node', [join(ROOT, 'tools', 'doi-soat-anh-huong.mjs'), '--bang-thay-doi', join(tmpDir, 'btd.json'), '--che-do', 'hs-code-api', '--json'], { cwd: ROOT, encoding: 'utf8' }));
  t('5. trichTapDongBoHsCodeApi & CLI doi-soat-anh-huong.mjs chạy chính xác cả 2 chế độ',
    hsSync.tong_ma_hs_can_dung_lai === 2
    && hsSync.ma_hs_can_dung_lai.includes('851762')
    && cliErp.tong_lo_anh_huong === 2
    && cliHs.tong_ma_hs_can_dung_lai === 2);
} finally {
  for (const d of tmpDirs) {
    try { rmSync(d, { recursive: true, force: true }); } catch {}
  }
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
