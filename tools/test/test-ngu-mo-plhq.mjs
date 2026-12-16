// Kiểm thử đơn vị & tích hợp cho Chặng 4 — Quy trình "Dream Data" Ngủ mơ an toàn (`ngu-mo-plhq@1`).
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import yaml from 'js-yaml';
import { napSo, ROOT } from '../lib/registry.mjs';
import { dungDieuKhoan } from '../lib/dieu-khoan-dist.mjs';
import { tinhVanTay } from '../lib/van-tay.mjs';
import {
  CHUAN_NGU_MO,
  chayNguMoTatDinh,
  kiemTraDeXuatDream,
  luuDeXuatDream,
  kiemTraKhoDreamDeXuat,
} from '../lib/ngu-mo-plhq.mjs';
import {
  chayNguMoPha2,
  docCauHinh9Router,
  ghimBangChungBangByte,
  timToaDoTrongNoiDung,
} from '../chay-ngu-mo-pha-2.mjs';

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

const so = napSo(ROOT);
const dk = dungDieuKhoan(so, ROOT, '2026-12-02');

// 1. Pha ngủ mơ tất định trên kho thật (`3.326` văn bản): `0` lệch vân tay SHA-256!
const kqTatDinh = chayNguMoTatDinh(so, ROOT, '2026-12-02', { dieuKhoan: dk });
check('1. Pha ngủ mơ tất định chạy thành công trên kho thật với 0 lệch vân tay SHA-256',
  kqTatDinh.chuan === CHUAN_NGU_MO
  && kqTatDinh.kiem_van_tay.tong_diem_kiem >= 100
  && kqTatDinh.kiem_van_tay.so_lech_van_tay === 0);

check('2. Gom cụm văn bản mồ côi ưu tiên có nguồn A theo nhánh cay-xnk',
  kqTatDinh.van_ban_mo_coi.tong_con_hieu_luc_chua_co_wiki > 0
  && kqTatDinh.van_ban_mo_coi.goi_viec_tong_hop.length > 0);

// Lấy 1 điều khoản thật còn hiệu lực làm mẫu kiểm tra cổng `luatdo`
const sampleVb = dk.nguyen_van_nguon_a.find((v) => v.tinh_trang === 'CON_HIEU_LUC' && (v.dieu_khoan || []).length > 0);
const sampleClause = sampleVb.dieu_khoan[0];
const quote = sampleClause.noi_dung.slice(0, Math.min(80, sampleClause.noi_dung.length));

const validProposal = {
  chuan_dream: CHUAN_NGU_MO,
  id: 'dream:ho-so-mau-kiem-dinh',
  trang_thai: 'DE_XUAT',
  loai_de_xuat: 'HO_SO_WIKI_MOI',
  tom_tat_de_xuat: 'Tổng hợp quy định thủ tục nhập khẩu từ điều khoản nguồn bậc A đã ghim tọa độ ký tự.',
  prov: {
    sinh_boi: 'ngu-mo-plhq-test',
    dong_mo_hinh_viet: 'gemini-family',
    thoi_diem_tao: '2026-12-02T00:30:00Z',
  },
  bang_chung: [
    {
      so_hieu: sampleVb.so_hieu,
      id_dieu: sampleClause.id,
      vi_tri: [0, quote.length],
      trich_nguyen_van: quote,
      van_tay: tinhVanTay(quote),
    },
  ],
};

// 2. Cổng 1 chấp nhận bản nháp khớp từng ký tự
const resOk = kiemTraDeXuatDream(so, ROOT, validProposal, { dieuKhoanDist: dk });
check('3. Cổng 1 (luatdo + PROV-O) chấp nhận đề xuất Dream khớp 100% từng ký tự',
  resOk.hopLe === true, JSON.stringify(resOk.loi));

// 3. Lệch ĐÚNG 1 KÝ TỰ trong trích dẫn -> BẮT BUỘC BỊ TỪ CHỐI NGAY!
const mutatedQuote = `${quote.slice(0, -1)}X`;
const badByteProposal = {
  ...validProposal,
  bang_chung: [
    {
      ...validProposal.bang_chung[0],
      trich_nguyen_van: mutatedQuote,
      van_tay: tinhVanTay(mutatedQuote),
    },
  ],
};
const resBadByte = kiemTraDeXuatDream(so, ROOT, badByteProposal, { dieuKhoanDist: dk });
check('4. Cổng luatdo chặn đứng đề xuất bịa/lệch dù chỉ 1 ký tự so với điều khoản gốc',
  resBadByte.hopLe === false && resBadByte.loi.some((m) => m.includes('lệch trích dẫn từng ký tự')));

// 4. Chặn vi phạm ranh giới hs-code-api
const badHsProposal = {
  ...validProposal,
  tom_tat_de_xuat: 'Đề xuất áp mã HS cho mặt hàng này theo quy tắc GIR 3b.',
};
const resBadHs = kiemTraDeXuatDream(so, ROOT, badHsProposal, { dieuKhoanDist: dk });
check('5. Chặn đứng đề xuất vi phạm ranh giới 0% chồng lấn hs-code-api (GIR / áp mã)',
  resBadHs.hopLe === false && resBadHs.loi.some((m) => m.includes('hs-code-api')));

// 5. Cổng 2 (Phản biện chéo khác dòng mô hình): trùng họ mô hình -> TỪ CHỐI; khác họ mô hình + DAT -> ĐẠT!
const sameFamilyApproved = {
  ...validProposal,
  trang_thai: 'DA_DUYET',
  prov: {
    ...validProposal.prov,
    dong_mo_hinh_soat_cheo: 'gemini-family',
    ket_qua_soat_cheo: 'DAT',
  },
};
const resSameFam = kiemTraDeXuatDream(so, ROOT, sameFamilyApproved, { dieuKhoanDist: dk });
check('6. Cổng 2 chặn đề xuất DA_DUYET có người chấm cùng họ mô hình với người viết',
  resSameFam.hopLe === false && resSameFam.loi.some((m) => m.includes('Người viết ≠ Người chấm')));

const crossFamilyApproved = {
  ...validProposal,
  trang_thai: 'DA_DUYET',
  prov: {
    ...validProposal.prov,
    dong_mo_hinh_soat_cheo: 'claude-family',
    ket_qua_soat_cheo: 'DAT',
  },
};
const resCrossFam = kiemTraDeXuatDream(so, ROOT, crossFamilyApproved, { dieuKhoanDist: dk });
check('7. Cổng 2 duyệt đề xuất đã qua phản biện chéo khác họ mô hình + khớp 100% byte',
  resCrossFam.hopLe === true, JSON.stringify(resCrossFam.loi));

// 5b. Chặn đánh tráo so_hieu (CON_HIEU_LUC) nhưng id_dieu trỏ sang văn bản khác & chặn biến thể cùng họ mô hình (gemini-2.5-pro vs gemini-2.5-flash)
const spoofedDocVb = dk.nguyen_van_nguon_a.find((v) => v.slug !== validProposal.bang_chung[0].id_dieu.split(':')[1] && v.dieu_khoan?.length > 0);
if (spoofedDocVb) {
  const otherClause = spoofedDocVb.dieu_khoan[0];
  const otherText = String(otherClause.noi_dung || '');
  const sub = otherText.slice(0, Math.min(40, otherText.length));
  const spoofProposal = {
    ...validProposal,
    bang_chung: [
      {
        so_hieu: validProposal.bang_chung[0].so_hieu, // văn bản A đang sống
        id_dieu: otherClause.id, // nhưng id_dieu của văn bản B!
        vi_tri: [0, sub.length],
        trich_nguyen_van: sub,
        van_tay: tinhVanTay(sub),
      },
    ],
  };
  const resSpoof = kiemTraDeXuatDream(so, ROOT, spoofProposal, { dieuKhoanDist: dk });
  check('7b. Cổng 1 chặn đứng đánh tráo so_hieu sống gắn với id_dieu của văn bản khác',
    resSpoof.hopLe === false && resSpoof.loi.some((m) => m.includes('không thuộc văn bản')));
}

const variantSameFamily = {
  ...validProposal,
  trang_thai: 'DA_SOAT_CHEO',
  prov: {
    ...validProposal.prov,
    dong_mo_hinh_viet: 'gemini-2.5-pro',
    dong_mo_hinh_soat_cheo: 'gemini-2.5-flash',
    ket_qua_soat_cheo: 'DAT',
  },
};
const resVarSame = kiemTraDeXuatDream(so, ROOT, variantSameFamily, { dieuKhoanDist: dk });
check('7c. Cổng 2 nhận diện và chặn biến thể cùng họ mô hình (gemini-2.5-pro vs gemini-2.5-flash)',
  resVarSame.hopLe === false && resVarSame.loi.some((m) => m.includes('trùng họ')));

// 6. Ghi & kiểm khu cách ly trên thư mục tạm (không làm bẩn kho thật)
const tmpRoot = mkdtempSync(join(tmpdir(), 'dream-plhq-'));
try {
  const saved = luuDeXuatDream(so, tmpRoot, crossFamilyApproved, { dieuKhoanDist: dk });
  const checkDir = kiemTraKhoDreamDeXuat(so, tmpRoot, { dieuKhoanDist: dk });
  check('8. Lưu và kiểm định khu cách ly data/dream-de-xuat/*.dream.json thành công',
    saved.endsWith('ho-so-mau-kiem-dinh.dream.json') && checkDir.soTep === 1 && checkDir.hopLe === true);
} finally {
  rmSync(tmpRoot, { recursive: true, force: true });
}

// 7. Unit tests 100% offline cho tools/chay-ngu-mo-pha-2.mjs (mock fetchImpl + env tạm)
{
  const srcText = 'Điều 1. Phạm vi điều chỉnh.\nThông tư   này quy định\tchi tiết kiểm dịch động vật nhập khẩu vào Việt Nam.';
  const span = timToaDoTrongNoiDung(srcText, 'Thông tư này quy định chi tiết kiểm dịch động vật nhập khẩu vào Việt Nam.');
  const bc = ghimBangChungBangByte('99/2026/TT-BNNMT', [{ id: 'vb:99-2026-tt-bnnmt:d:1', noi_dung: srcText }], [
    { id_dieu: 'vb:99-2026-tt-bnnmt:d:1', trich_nguyen_van: 'Thông tư này quy định chi tiết kiểm dịch động vật nhập khẩu vào Việt Nam.' },
  ]);
  check('9. ghimBangChungBangByte chuẩn hóa khoảng trắng để tìm nhưng chỉ lưu lát cắt nguyên văn khớp SHA-256',
    Array.isArray(span)
    && bc.length === 1
    && srcText.slice(bc[0].vi_tri[0], bc[0].vi_tri[1]) === bc[0].trich_nguyen_van
    && bc[0].trich_nguyen_van.includes('Thông tư   này')
    && bc[0].van_tay === tinhVanTay(bc[0].trich_nguyen_van));

  const tmpP2 = mkdtempSync(join(tmpdir(), 'dream-pha2-'));
  try {
    const envTmp = join(tmpP2, '9router.env');
    writeFileSync(envTmp, 'OZ_9ROUTER_BASE_URL=http://mock-router.local/v1\nOZ_9ROUTER_API_KEY=mock-key-only\n', 'utf8');
    const cfgLoaded = docCauHinh9Router({ env: {}, envPath: envTmp });
    check('10. docCauHinh9Router đọc được cấu hình từ tệp env thuần Node.js',
      cfgLoaded.baseUrl === 'http://mock-router.local/v1' && cfgLoaded.apiKey === 'mock-key-only');

    mkdirSync(join(tmpP2, 'registry', 'van-ban'), { recursive: true });
    mkdirSync(join(tmpP2, 'data', 'dieu-khoan-day-du'), { recursive: true });
    writeFileSync(join(tmpP2, 'registry', 'cay-xnk.yaml'), '- id: kiem-tra-chuyen-nganh\n  ten: KTCN\n', 'utf8');
    writeFileSync(join(tmpP2, 'registry', 'co-quan.yaml'), '- ky_hieu: BTC\n  ten: Bộ Tài chính\n  tinh_trang: HOAT_DONG\n', 'utf8');
    writeFileSync(join(tmpP2, 'registry', 'nguon-uy-tin.yaml'), 'A:\n  - ten_mien: chinhphu.vn\n', 'utf8');
    writeFileSync(join(tmpP2, 'registry', 'van-ban', '99-2026-tt-btc.yaml'), yaml.dump({
      so_hieu: '99/2026/TT-BTC',
      loai: 'THONG_TU',
      ten: 'Thông tư quy định hồ sơ kiểm tra hải quan mẫu',
      co_quan: 'BTC',
      ngay_ban_hanh: '2026-05-01',
      hieu_luc_tu: '2026-06-01',
      tinh_trang: 'CON_HIEU_LUC',
      nhanh: ['kiem-tra-chuyen-nganh'],
      xac_minh: { muc: 'NGUON_A', hieu_luc_da_doi_chieu: true, ngay: '2026-06-01' },
    }), 'utf8');
    const clause1 = 'Điều 1. Phạm vi điều chỉnh. Thông tư này quy định thủ tục nộp hồ sơ kiểm tra chuyên ngành qua Cổng thông tin một cửa quốc gia.';
    writeFileSync(join(tmpP2, 'data', 'dieu-khoan-day-du', '99-2026-tt-btc.dieu.jsonl'),
      `${JSON.stringify({ dieu: 1, khoan: null, noi_dung: clause1, sha256_pdf: 'a'.repeat(64) })}\n`, 'utf8');

    const mockFetchOk = async (_url, init) => {
      const body = JSON.parse(init.body);
      if (body.model === 'oz-lon') {
        return new Response(JSON.stringify({
          model: 'gemini/gemini-3.6-flash',
          choices: [{
            message: {
              content: JSON.stringify({
                loai_de_xuat: 'HO_SO_WIKI_MOI',
                tom_tat_de_xuat: 'Thông tư 99/2026/TT-BTC quy định nộp hồ sơ kiểm tra chuyên ngành qua Cổng thông tin một cửa quốc gia.',
                trich_dan: [{
                  id_dieu: 'vb:99-2026-tt-btc:d:1',
                  trich_nguyen_van: 'Thông tư này quy định thủ tục nộp hồ sơ kiểm tra chuyên ngành qua Cổng thông tin một cửa quốc gia.',
                }],
              }),
            },
          }],
        }), { status: 200 });
      }
      return new Response(JSON.stringify({
        model: 'gpu-5060/qwen3.5:9b',
        choices: [{
          message: {
            content: JSON.stringify({
              ket_qua_soat_cheo: 'DAT',
              nhan_xet_soat_cheo: 'Khớp nội dung nguyên văn và đúng ranh giới chính sách quản lý.',
            }),
          },
        }],
      }), { status: 200 });
    };

    const resP2 = await chayNguMoPha2({
      root: tmpP2,
      limit: 5,
      today: '2026-12-16',
      config9Router: cfgLoaded,
      fetchImpl: mockFetchOk,
    });
    const soTmp = napSo(tmpP2);
    const ktKho = kiemTraKhoDreamDeXuat(soTmp, tmpP2, { yeuCauDuyetCheo: true });
    const savedObj = JSON.parse(readFileSync(join(tmpP2, 'data', 'dream-de-xuat', '99-2026-tt-btc.dream.json'), 'utf8'));
    check('11. chayNguMoPha2 chạy offline qua mock fetchImpl, lưu .dream.json vượt Cổng 1 + Cổng 2',
      resP2.da_luu.length === 1
      && resP2.that_bai.length === 0
      && ktKho.soTep === 1
      && ktKho.hopLe === true
      && savedObj.trang_thai === 'DA_DUYET'
      && savedObj.prov.ket_qua_soat_cheo === 'DAT',
      JSON.stringify({ resP2, ktKho }));

    const resResume = await chayNguMoPha2({
      root: tmpP2,
      limit: 5,
      resume: true,
      today: '2026-12-16',
      config9Router: cfgLoaded,
      fetchImpl: async () => { throw new Error('Không được gọi lại khi --resume'); },
    });
    check('12. chayNguMoPha2 --resume bỏ qua văn bản đã có tệp dream hợp lệ',
      resResume.thong_ke.ung_vien === 0 && resResume.da_luu.length === 0);

    // Kiểm tra chặn trùng họ mô hình & chặn từ cấm hs-code-api
    const resSameFam = await chayNguMoPha2({
      root: tmpP2,
      slug: '99-2026-tt-btc',
      today: '2026-12-16',
      config9Router: cfgLoaded,
      fetchImpl: async (_url, init) => {
        const body = JSON.parse(init.body);
        if (body.model === 'oz-lon') {
          return new Response(JSON.stringify({
            model: 'qwen3:8b',
            choices: [{
              message: {
                content: JSON.stringify({
                  loai_de_xuat: 'HO_SO_WIKI_MOI',
                  tom_tat_de_xuat: 'Tóm tắt hợp lệ.',
                  trich_dan: [{ id_dieu: 'vb:99-2026-tt-btc:d:1', trich_nguyen_van: clause1 }],
                }),
              },
            }],
          }), { status: 200 });
        }
        return new Response(JSON.stringify({ model: 'qwen3.5:9b', choices: [{ message: { content: '{}' } }] }), { status: 200 });
      },
    });
    const resHsForbidden = await chayNguMoPha2({
      root: tmpP2,
      slug: '99-2026-tt-btc',
      today: '2026-12-16',
      config9Router: cfgLoaded,
      fetchImpl: async () => new Response(JSON.stringify({
        model: 'gemini/gemini-3.6-flash',
        choices: [{
          message: {
            content: JSON.stringify({
              loai_de_xuat: 'HO_SO_WIKI_MOI',
              tom_tat_de_xuat: 'Đề xuất áp mã HS cho mặt hàng này theo quy tắc GIR 1.',
              trich_dan: [{ id_dieu: 'vb:99-2026-tt-btc:d:1', trich_nguyen_van: clause1 }],
            }),
          },
        }],
      }), { status: 200 }),
    });
    check('13. chayNguMoPha2 chặn trùng họ mô hình và chặn vi phạm ranh giới hs-code-api',
      resSameFam.that_bai.some((x) => x.ly_do.startsWith('TRUNG_HO_MO_HINH'))
      && resHsForbidden.tu_choi.some((x) => x.ly_do === 'VI_PHAM_RANH_GIOI_HS_CODE_API'),
      JSON.stringify({ resSameFam: resSameFam.that_bai, resHsForbidden: resHsForbidden.tu_choi }));

    // 14. Chế độ Ollama native (--viet-url / --soat-url không cần API key), 429 retry, --ket-qua & --xuat-vao (0 trùng id)
    const tmpOl = mkdtempSync(join(tmpdir(), 'ngu-mo-ollama-'));
    try {
      mkdirSync(join(tmpOl, 'registry', 'van-ban'), { recursive: true });
      mkdirSync(join(tmpOl, 'data', 'dieu-khoan-day-du'), { recursive: true });
      mkdirSync(join(tmpOl, 'wiki', 'concepts'), { recursive: true });
      mkdirSync(join(tmpOl, 'wiki', 'sources'), { recursive: true });
      writeFileSync(join(tmpOl, 'registry', 'co-quan.yaml'), '- ma: BTC\n  ten: Bộ Tài chính\n', 'utf8');
      writeFileSync(join(tmpOl, 'registry', 'nguon-uy-tin.yaml'), 'A:\n  - ten_mien: congbao.chinhphu.vn\n', 'utf8');
      writeFileSync(join(tmpOl, 'registry', 'cay-xnk.yaml'), '- id: hai-quan\n  ten: Hải quan\n  con:\n    - id: thu-tuc\n      ten: Thủ tục\n', 'utf8');
      writeFileSync(
        join(tmpOl, 'registry', 'van-ban', '88-2026-tt-btc.yaml'),
        'so_hieu: "88/2026/TT-BTC"\nloai: THONG_TU\nten: "Quy trình khai điện tử"\nco_quan: BTC\nngay_ban_hanh: "2026-08-01"\ntinh_trang: CON_HIEU_LUC\nnhanh:\n  - hai-quan/thu-tuc\nnguon:\n  - url: https://congbao.chinhphu.vn/88-2026.pdf\nxac_minh:\n  muc: NGUON_A\n',
        'utf8',
      );
      const cl88 = 'Điều 1. Người khai hải quan thực hiện khai điện tử trước khi hàng hóa đến cửa khẩu nhập theo quy định hiện hành.';
      writeFileSync(
        join(tmpOl, 'data', 'dieu-khoan-day-du', '88-2026-tt-btc.dieu.jsonl'),
        `${JSON.stringify({ dieu: 1, khoan: null, diem: null, noi_dung: cl88 })}\n`,
        'utf8',
      );
      const kqOlPath = join(tmpOl, 'batch-kq.jsonl');
      const vaoOlPath = join(tmpOl, 'batch-vao.jsonl');
      writeFileSync(kqOlPath, '{"id":"dream:da-xong-truoc"}\n{"id":"half-line', 'utf8');

      let ollamaCalls = 0;
      let saw429 = false;
      const mockOllamaFetch = async (url, init) => {
        ollamaCalls += 1;
        const body = JSON.parse(init.body);
        if (url.startsWith('http://127.0.0.1:11439/api/chat')) {
          if (!saw429) {
            saw429 = true;
            return new Response(JSON.stringify({ error: 'busy' }), {
              status: 429,
              headers: { 'Retry-After': '0' },
            });
          }
          return new Response(JSON.stringify({
            model: 'gemma4:31b',
            message: {
              content: JSON.stringify({
                loai_de_xuat: 'HO_SO_WIKI_MOI',
                tom_tat_de_xuat: 'Quy định người khai hải quan thực hiện khai điện tử trước khi hàng đến cửa khẩu nhập.',
                trich_dan: [{ id_dieu: 'vb:88-2026-tt-btc:d:1', trich_nguyen_van: cl88 }],
              }),
            },
          }), { status: 200 });
        }
        if (url.startsWith('http://127.0.0.1:11435/api/chat') && body.model === 'qwen3.5:9b') {
          return new Response(JSON.stringify({
            model: 'qwen3.5:9b',
            message: { content: JSON.stringify({ ket_qua_soat_cheo: 'DAT', nhan_xet_soat_cheo: 'Đạt.' }) },
          }), { status: 200 });
        }
        throw new Error(`Unexpected endpoint: ${url}`);
      };

      const rOl1 = await chayNguMoPha2({
        root: tmpOl,
        limit: 0,
        vietUrl: 'http://127.0.0.1:11439',
        soatUrl: 'http://127.0.0.1:11435',
        modelViet: 'gemma4:31b',
        modelSoat: 'qwen3.5:9b',
        ketQuaPath: kqOlPath,
        xuatVaoPath: vaoOlPath,
        today: '2026-12-16',
        fetchImpl: mockOllamaFetch,
      });
      const rOl2 = await chayNguMoPha2({
        root: tmpOl,
        limit: 0,
        vietUrl: 'http://127.0.0.1:11439',
        soatUrl: 'http://127.0.0.1:11435',
        modelViet: 'gemma4:31b',
        modelSoat: 'qwen3.5:9b',
        ketQuaPath: kqOlPath,
        xuatVaoPath: vaoOlPath,
        today: '2026-12-16',
        fetchImpl: async () => { throw new Error('Không được gọi lại khi id đã nằm trong ket-qua.jsonl'); },
      });
      const kqLines = readFileSync(kqOlPath, 'utf8').trim().split('\n');
      const validIds = [];
      for (const line of kqLines) {
        try { const o = JSON.parse(line); if (o?.id) validIds.push(o.id); } catch {}
      }
      const tdOl = chayNguMoTatDinh(napSo(tmpOl), tmpOl, '2026-12-16');
      check('14. chayNguMoPha2 chạy Ollama native (gemma4:31b -> qwen3.5:9b), 429 Retry-After, --ket-qua & --xuat-vao 0 trùng',
        saw429
        && rOl1.da_luu.length === 1
        && rOl1.da_luu[0].model_viet === 'gemma4:31b'
        && rOl1.da_luu[0].model_soat === 'qwen3.5:9b'
        && existsSync(vaoOlPath)
        && validIds.includes('dream:88-2026-tt-btc')
        && new Set(validIds).size === validIds.length
        && rOl2.thong_ke.ung_vien === 0
        && tdOl.van_ban_mo_coi.tong_quy_pham_chua_co_wiki === 1
        && tdOl.van_ban_mo_coi.da_co_dream_pha_2 === 1
        && tdOl.van_ban_mo_coi.con_lai_pha_2 === 0,
        JSON.stringify({ rOl1, rOl2, validIds, tdOl: tdOl.van_ban_mo_coi }));
    } finally {
      rmSync(tmpOl, { recursive: true, force: true });
    }
  } finally {
    rmSync(tmpP2, { recursive: true, force: true });
  }
}

console.log(`\nKết quả test-ngu-mo-plhq: PASS=${pass}, FAIL=${fail}`);
if (fail > 0) process.exit(1);
