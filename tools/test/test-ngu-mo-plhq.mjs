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
  chonUngVienNguMoPha2,
  docCauHinh9Router,
  docCauHinhKetNoiPha2,
  docThamSoCli,
  ghimBangChungBangByte,
  goi9RouterChat,
  suyRaKieuEndpoint,
  timToaDoTrongNoiDung,
  tongHopKetQuaPha2,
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

    const openaiReqBodies = [];
    const mockFetchOk = async (_url, init) => {
      const body = JSON.parse(init.body);
      openaiReqBodies.push(body);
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
      const ollamaReqBodies = [];
      const mockOllamaFetch = async (url, init) => {
        ollamaCalls += 1;
        const body = JSON.parse(init.body);
        ollamaReqBodies.push({ url, body });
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
              thinking: 'Suy luận chọn điều khoản và dựng JSON.',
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

      check('14b. Request Ollama /api/chat (gemma4:31b & qwen3.5:9b) bắt buộc truyền format: json và options.num_predict >= 4096 (không ảnh hưởng OpenAI)',
        ollamaReqBodies.length >= 2
        && ollamaReqBodies.every((req) => req.url.endsWith('/api/chat') && req.body.format === 'json' && req.body.options?.num_predict >= 4096)
        && openaiReqBodies.length >= 2
        && openaiReqBodies.every((b) => b.format === undefined && b.options === undefined)
        && openaiReqBodies.some((b) => b.model === 'oz-lon' && b.max_tokens === 2048),
        JSON.stringify({ ollamaReqBodies: ollamaReqBodies.map((r) => ({ url: r.url, format: r.body.format, options: r.body.options })), openaiReqBodies: openaiReqBodies.map((b) => ({ model: b.model, max_tokens: b.max_tokens, format: b.format })) }));
    } finally {
      rmSync(tmpOl, { recursive: true, force: true });
    }

    // 15. Kiểm chứng Retry-After rỗng/null dùng backoff 20_000ms, /v1 endpoint, OZ_GPU_* env, loại TB-TCHQ & ngắt stopSignal giữa lô
    const tmpSig = mkdtempSync(join(tmpdir(), 'ngu-mo-sig-'));
    const savedEnv = {
      OZ_GPU_URL: process.env.OZ_GPU_URL,
      OZ_GPU_MODEL: process.env.OZ_GPU_MODEL,
      OZ_GPU_LUONG: process.env.OZ_GPU_LUONG,
      OZ_GPU_KET_QUA: process.env.OZ_GPU_KET_QUA,
      OZ_GPU_SOAT_URL: process.env.OZ_GPU_SOAT_URL,
    };
    try {
      const cfgOlRoot = docCauHinhKetNoiPha2({
        env: { OZ_GPU_URL: 'http://127.0.0.1:11434', OZ_GPU_SOAT_URL: 'http://127.0.0.1:11435' },
        envPath: join(tmpSig, 'no.env'),
      });
      const cfgV1NoKey = docCauHinhKetNoiPha2({
        env: { OZ_GPU_URL: 'http://127.0.0.1:11434/v1' },
        envPath: join(tmpSig, 'no.env'),
      });
      process.env.OZ_GPU_MODEL = 'gemma4:31b';
      process.env.OZ_GPU_LUONG = '2';
      process.env.OZ_GPU_KET_QUA = 'ket-qua.jsonl';
      const cliEnvOpts = docThamSoCli([]);

      mkdirSync(join(tmpSig, 'registry', 'van-ban'), { recursive: true });
      mkdirSync(join(tmpSig, 'data', 'dieu-khoan-day-du'), { recursive: true });
      mkdirSync(join(tmpSig, 'wiki', 'concepts'), { recursive: true });
      mkdirSync(join(tmpSig, 'wiki', 'sources'), { recursive: true });
      writeFileSync(join(tmpSig, 'registry', 'co-quan.yaml'), '- ma: BTC\n  ten: Bộ Tài chính\n- ma: TCHQ\n  ten: Tổng cục Hải quan\n', 'utf8');
      writeFileSync(join(tmpSig, 'registry', 'nguon-uy-tin.yaml'), 'A:\n  - ten_mien: congbao.chinhphu.vn\n', 'utf8');
      writeFileSync(join(tmpSig, 'registry', 'cay-xnk.yaml'), '- id: hai-quan\n  ten: Hải quan\n  con:\n    - id: thu-tuc\n      ten: Thủ tục\n', 'utf8');
      const clSig1 = 'Điều 1. Doanh nghiệp xuất nhập khẩu nộp hồ sơ khai báo trước khi hàng đến cửa khẩu.';
      const clSig2 = 'Điều 1. Người khai hải quan lưu giữ chứng từ điện tử trong thời hạn năm năm theo quy định.';
      const clTb = 'Điều 1. Thông báo kết quả phân loại áp dụng riêng cho một mẫu hàng kiểm tra.';
      writeFileSync(
        join(tmpSig, 'registry', 'van-ban', '89-2026-tt-btc.yaml'),
        'so_hieu: "89/2026/TT-BTC"\nloai: THONG_TU\nten: "Quy trình một"\nco_quan: BTC\nngay_ban_hanh: "2026-08-01"\ntinh_trang: CON_HIEU_LUC\nnhanh:\n  - hai-quan/thu-tuc\nnguon:\n  - url: https://congbao.chinhphu.vn/89-2026.pdf\nxac_minh:\n  muc: NGUON_A\n',
        'utf8',
      );
      writeFileSync(
        join(tmpSig, 'registry', 'van-ban', '90-2026-tt-btc.yaml'),
        'so_hieu: "90/2026/TT-BTC"\nloai: THONG_TU\nten: "Quy trình hai"\nco_quan: BTC\nngay_ban_hanh: "2026-08-02"\ntinh_trang: CON_HIEU_LUC\nnhanh:\n  - hai-quan/thu-tuc\nnguon:\n  - url: https://congbao.chinhphu.vn/90-2026.pdf\nxac_minh:\n  muc: NGUON_A\n',
        'utf8',
      );
      writeFileSync(
        join(tmpSig, 'registry', 'van-ban', '1234-tb-tchq.yaml'),
        'so_hieu: "1234/TB-TCHQ"\nloai: THONG_BAO\nten: "Thông báo kết quả phân loại"\nco_quan: TCHQ\nngay_ban_hanh: "2026-08-03"\ntinh_trang: CON_HIEU_LUC\nnhanh:\n  - hai-quan/thu-tuc\nnguon:\n  - url: https://congbao.chinhphu.vn/1234-tb.pdf\nxac_minh:\n  muc: NGUON_A\n',
        'utf8',
      );
      writeFileSync(join(tmpSig, 'data', 'dieu-khoan-day-du', '89-2026-tt-btc.dieu.jsonl'), `${JSON.stringify({ dieu: 1, khoan: null, diem: null, noi_dung: clSig1 })}\n`, 'utf8');
      writeFileSync(join(tmpSig, 'data', 'dieu-khoan-day-du', '90-2026-tt-btc.dieu.jsonl'), `${JSON.stringify({ dieu: 1, khoan: null, diem: null, noi_dung: clSig2 })}\n`, 'utf8');
      writeFileSync(join(tmpSig, 'data', 'dieu-khoan-day-du', '1234-tb-tchq.dieu.jsonl'), `${JSON.stringify({ dieu: 1, khoan: null, diem: null, noi_dung: clTb })}\n`, 'utf8');

      const candsSig = chonUngVienNguMoPha2(napSo(tmpSig), tmpSig, { limit: 0, resume: true, today: '2026-12-16' });
      const waitsObserved = [];
      let noHeader429Count = 0;
      const stopCtrl = new AbortController();
      const kqSigPath = join(tmpSig, 'sig-kq.jsonl');
      const vaoSigPath = join(tmpSig, 'sig-vao.jsonl');

      const rSig1 = await chayNguMoPha2({
        root: tmpSig,
        limit: 0,
        concurrency: 1,
        vietUrl: 'http://127.0.0.1:11439',
        soatUrl: 'http://127.0.0.1:11435',
        modelViet: 'gemma4:31b',
        modelSoat: 'qwen3.5:9b',
        ketQuaPath: kqSigPath,
        xuatVaoPath: vaoSigPath,
        today: '2026-12-16',
        stopSignal: stopCtrl.signal,
        sleepImpl: async (ms) => { waitsObserved.push(ms); },
        fetchImpl: async (url, init) => {
          const body = JSON.parse(init.body);
          if (url.includes(':11439/') && noHeader429Count === 0) {
            noHeader429Count += 1;
            return new Response(JSON.stringify({ error: 'busy' }), { status: 429 });
          }
          if (url.includes(':11439/')) {
            const isDoc89 = body.messages.some((m) => m.content.includes('89/2026/TT-BTC'));
            return new Response(JSON.stringify({
              model: 'gemma4:31b',
              message: {
                content: JSON.stringify({
                  loai_de_xuat: 'HO_SO_WIKI_MOI',
                  tom_tat_de_xuat: isDoc89
                    ? 'Doanh nghiệp xuất nhập khẩu nộp hồ sơ khai báo trước khi hàng đến cửa khẩu.'
                    : 'Người khai hải quan lưu giữ chứng từ điện tử trong thời hạn năm năm.',
                  trich_dan: [{
                    id_dieu: isDoc89 ? 'vb:89-2026-tt-btc:d:1' : 'vb:90-2026-tt-btc:d:1',
                    trich_nguyen_van: isDoc89 ? clSig1 : clSig2,
                  }],
                }),
              },
            }), { status: 200 });
          }
          stopCtrl.abort();
          return new Response(JSON.stringify({
            model: 'qwen3.5:9b',
            message: { content: JSON.stringify({ ket_qua_soat_cheo: 'DAT', nhan_xet_soat_cheo: 'Đạt.' }) },
          }), { status: 200 });
        },
      });

      const firstDoneSlug = rSig1.da_luu[0]?.slug;
      const expectedSecondSlug = firstDoneSlug === '89-2026-tt-btc' ? '90-2026-tt-btc' : '89-2026-tt-btc';
      const rSig2 = await chayNguMoPha2({
        root: tmpSig,
        limit: 0,
        concurrency: 1,
        vietUrl: 'http://127.0.0.1:11439',
        soatUrl: 'http://127.0.0.1:11435',
        modelViet: 'gemma4:31b',
        modelSoat: 'qwen3.5:9b',
        ketQuaPath: kqSigPath,
        xuatVaoPath: vaoSigPath,
        today: '2026-12-16',
        fetchImpl: async (url, init) => {
          const body = JSON.parse(init.body);
          const firstSoHieu = firstDoneSlug === '89-2026-tt-btc' ? '89/2026/TT-BTC' : '90/2026/TT-BTC';
          if (body.messages.some((m) => m.content.includes(firstSoHieu))) {
            throw new Error(`Không được gọi lại văn bản ${firstSoHieu} sau khi đã lưu ket-qua.jsonl`);
          }
          if (url.includes(':11439/')) {
            const isDoc89 = expectedSecondSlug === '89-2026-tt-btc';
            return new Response(JSON.stringify({
              model: 'gemma4:31b',
              message: {
                content: JSON.stringify({
                  loai_de_xuat: 'HO_SO_WIKI_MOI',
                  tom_tat_de_xuat: isDoc89
                    ? 'Doanh nghiệp xuất nhập khẩu nộp hồ sơ khai báo trước khi hàng đến cửa khẩu.'
                    : 'Người khai hải quan lưu giữ chứng từ điện tử trong thời hạn năm năm.',
                  trich_dan: [{
                    id_dieu: isDoc89 ? 'vb:89-2026-tt-btc:d:1' : 'vb:90-2026-tt-btc:d:1',
                    trich_nguyen_van: isDoc89 ? clSig1 : clSig2,
                  }],
                }),
              },
            }), { status: 200 });
          }
          return new Response(JSON.stringify({
            model: 'qwen3.5:9b',
            message: { content: JSON.stringify({ ket_qua_soat_cheo: 'DAT', nhan_xet_soat_cheo: 'Đạt.' }) },
          }), { status: 200 });
        },
      });

      const sigIds = readFileSync(kqSigPath, 'utf8').trim().split('\n').map((l) => JSON.parse(l).id);
      check('15. 429 thiếu Retry-After chờ 20s, /v1 là openai, OZ_GPU_* CLI, bỏ TB-TCHQ & stopSignal resume 0 trùng',
        waitsObserved.length === 1 && waitsObserved[0] === 20_000
        && cfgOlRoot.viet.proto === 'ollama' && cfgOlRoot.soat.proto === 'ollama'
        && cfgV1NoKey.viet.proto === 'openai' && suyRaKieuEndpoint('http://127.0.0.1:11434/v1', '') === 'openai'
        && cliEnvOpts.modelViet === 'gemma4:31b' && cliEnvOpts.concurrency === 2 && cliEnvOpts.ketQuaPath === 'ket-qua.jsonl'
        && candsSig.ungVien.length === 2 && !candsSig.ungVien.some((u) => u.doc._slug === '1234-tb-tchq')
        && rSig1.thong_ke.da_ngat_an_toan === true && rSig1.da_luu.length === 1
        && rSig2.da_luu.length === 1 && rSig2.da_luu[0].slug === expectedSecondSlug
        && sigIds.length === 2 && new Set(sigIds).size === 2,
        JSON.stringify({ waitsObserved, cfgOlRoot, cfgV1NoKey, cliEnvOpts, sigIds, rSig1: rSig1.thong_ke, rSig2: rSig2.thong_ke }));

      // 16. --mo-rong-wiki mở khoá HET_HIEU_LUC_MOT_PHAN + CHUA_CO_HIEU_LUC & gắn cho_phep_lich_su
      writeFileSync(
        join(tmpSig, 'registry', 'van-ban', '91-2026-tt-btc.yaml'),
        'so_hieu: "91/2026/TT-BTC"\nloai: THONG_TU\nten: "Thông tư sắp có hiệu lực"\nco_quan: BTC\nngay_ban_hanh: "2026-12-01"\nhieu_luc_tu: "2027-07-01"\ntinh_trang: CHUA_CO_HIEU_LUC\nnhanh:\n  - hai-quan/thu-tuc\nnguon:\n  - url: https://congbao.chinhphu.vn/91.pdf\nxac_minh:\n  muc: NGUON_A\n',
        'utf8',
      );
      const cl91 = 'Điều 1. Thông tư này có hiệu lực thi hành từ ngày 01 tháng 7 năm 2027 theo lộ trình áp dụng mới.';
      writeFileSync(
        join(tmpSig, 'data', 'dieu-khoan-day-du', '91-2026-tt-btc.dieu.jsonl'),
        `${JSON.stringify({ dieu: 1, noi_dung: cl91 })}\n`,
        'utf8',
      );
      const cliMoRong = docThamSoCli(['--mo-rong-wiki']);
      const rMoRong = await chayNguMoPha2({
        root: tmpSig,
        limit: 0,
        moRongWiki: true,
        slug: '91-2026-tt-btc',
        vietUrl: 'http://127.0.0.1:11439',
        soatUrl: 'http://127.0.0.1:11435',
        modelViet: 'gemma4:31b',
        modelSoat: 'qwen3.5:9b',
        today: '2026-12-17',
        fetchImpl: async (url) => {
          if (url.includes(':11439/')) {
            return new Response(JSON.stringify({
              model: 'gemma4:31b',
              message: {
                content: JSON.stringify({
                  loai_de_xuat: 'HO_SO_WIKI_MOI',
                  tom_tat_de_xuat: 'Thông tư 91/2026/TT-BTC quy định lộ trình hiệu lực thi hành từ ngày 01/07/2027.',
                  trich_dan: [{ id_dieu: 'vb:91-2026-tt-btc:d:1', trich_nguyen_van: cl91 }],
                }),
              },
            }), { status: 200 });
          }
          return new Response(JSON.stringify({
            model: 'qwen3.5:9b',
            message: { content: JSON.stringify({ ket_qua_soat_cheo: 'DAT', nhan_xet_soat_cheo: 'Đạt.' }) },
          }), { status: 200 });
        },
      });
      const saved91 = JSON.parse(readFileSync(join(tmpSig, 'data', 'dream-de-xuat', '91-2026-tt-btc.dream.json'), 'utf8'));
      check('16. --mo-rong-wiki chấp nhận văn bản sắp có hiệu lực với cờ cho_phep_lich_su qua trọn Cổng kép',
        cliMoRong.moRongWiki === true
        && rMoRong.da_luu.length === 1
        && saved91.bang_chung?.[0]?.cho_phep_lich_su === true,
        JSON.stringify({ cliMoRong, rMoRong: rMoRong.thong_ke, saved91: saved91?.bang_chung }));

      // 17. Ollama qwen gửi repeat_penalty: 1.1, gemma giữ num_predict >= 4096, --vao/--tong-hop hoạt động đúng
      let seenQwenOpts = null;
      let seenGemmaOpts = null;
      await goi9RouterChat({
        config: { proto: 'ollama', baseUrl: 'http://127.0.0.1:11437', apiKey: '' },
        model: 'qwen3.5:9b',
        prompt: 'test',
        sleepImpl: async () => {},
        fetchImpl: async (_u, init) => {
          seenQwenOpts = JSON.parse(init.body).options;
          return new Response(JSON.stringify({ model: 'qwen3.5:9b', message: { content: '{}' } }), { status: 200 });
        },
      });
      await goi9RouterChat({
        config: { proto: 'ollama', baseUrl: 'http://127.0.0.1:11439', apiKey: '' },
        model: 'gemma4:31b',
        prompt: 'test',
        sleepImpl: async () => {},
        fetchImpl: async (_u, init) => {
          seenGemmaOpts = JSON.parse(init.body).options;
          return new Response(JSON.stringify({ model: 'gemma4:31b', message: { content: '{}' } }), { status: 200 });
        },
      });
      const cliVao = docThamSoCli(['--vao=vao.jsonl', '--tong-hop=ket-qua.jsonl']);
      const kq17 = join(tmpSig, 'ket-qua-p2-17.jsonl');
      writeFileSync(kq17, `${JSON.stringify({ id: 'a', status: 'da_luu' })}\n`, 'utf8');
      const sum17 = tongHopKetQuaPha2(kq17);
      check('17. Ollama qwen nhận repeat_penalty: 1.1, gemma >= 4096 token & CLI hỗ trợ --vao / --tong-hop',
        seenQwenOpts?.repeat_penalty === 1.1
        && seenQwenOpts?.num_predict >= 4096
        && seenGemmaOpts?.repeat_penalty === undefined
        && seenGemmaOpts?.num_predict >= 4096
        && cliVao.xuatVaoPath === 'vao.jsonl'
        && cliVao.tongHopPath === 'ket-qua.jsonl'
        && sum17.dat === true && sum17.da_luu === 1,
        JSON.stringify({ seenQwenOpts, seenGemmaOpts, cliVao, sum17 }));

      // 18. Khi OZ_GPU_URL=:11439 (làn 72g), soat ưu tiên cổng cục bộ (không rò 9Router) & tự đổi chéo họ (gemma <-> alibaba-qwen)
      const r9LeakPath = join(tmpSig, 'r9-leak.env');
      writeFileSync(r9LeakPath, 'OZ_9ROUTER_BASE_URL=http://mock-9router.invalid/v1\nOZ_9ROUTER_API_KEY=k-test\n', 'utf8');
      const cfgGpuLocal = docCauHinhKetNoiPha2({
        env: { OZ_GPU_URL: 'http://127.0.0.1:11439' },
        envPath: r9LeakPath,
      });
      const seenModels72g = [];
      const seenModelsQwenViet = [];
      const taoMock72g = (vietModel, seenArr) => async (_u, init) => {
        const body = JSON.parse(init.body);
        seenArr.push(body.model);
        if (body.model === vietModel) {
          const isDoc89 = body.messages.some((m) => m.content.includes('89/2026/TT-BTC'));
          return new Response(JSON.stringify({
            model: vietModel,
            message: {
              content: JSON.stringify({
                loai_de_xuat: 'HO_SO_WIKI_MOI',
                tom_tat_de_xuat: isDoc89
                  ? 'Doanh nghiệp xuất nhập khẩu nộp hồ sơ khai báo trước khi hàng đến cửa khẩu.'
                  : 'Người khai hải quan lưu giữ chứng từ điện tử trong thời hạn năm năm.',
                trich_dan: [{
                  id_dieu: isDoc89 ? 'vb:89-2026-tt-btc:d:1' : 'vb:90-2026-tt-btc:d:1',
                  trich_nguyen_van: isDoc89 ? clSig1 : clSig2,
                }],
              }),
            },
          }), { status: 200 });
        }
        return new Response(JSON.stringify({
          model: body.model,
          message: { content: JSON.stringify({ ket_qua_soat_cheo: 'DAT', nhan_xet_soat_cheo: 'Đạt đối chứng 72g.' }) },
        }), { status: 200 });
      };
      rmSync(join(tmpSig, 'data', 'dream-de-xuat'), { recursive: true, force: true });
      const r72Soat = await chayNguMoPha2({
        root: tmpSig,
        limit: 1,
        concurrency: 1,
        vietUrl: 'http://127.0.0.1:11439',
        soatUrl: 'http://127.0.0.1:11439',
        modelViet: 'gemma4:31b',
        modelSoat: 'oz-nhe',
        ketQuaPath: join(tmpSig, 'kq-72g.jsonl'),
        today: '2026-12-16',
        sleepImpl: async () => {},
        fetchImpl: taoMock72g('gemma4:31b', seenModels72g),
      });
      rmSync(join(tmpSig, 'data', 'dream-de-xuat'), { recursive: true, force: true });
      const r72QwenViet = await chayNguMoPha2({
        root: tmpSig,
        limit: 1,
        concurrency: 1,
        vietUrl: 'http://127.0.0.1:11439',
        soatUrl: 'http://127.0.0.1:11439',
        modelViet: 'qwen4:35b-a3b',
        modelSoat: 'oz-nhe',
        ketQuaPath: join(tmpSig, 'kq-72g-qwen.jsonl'),
        today: '2026-12-16',
        sleepImpl: async () => {},
        fetchImpl: taoMock72g('qwen4:35b-a3b', seenModelsQwenViet),
      });
      check('18. Làn 72g (:11439) giữ soat cục bộ khi có OZ_GPU_URL & tự đổi chéo gemma<->qwen (tránh 403 & TRUNG_HO)',
        cfgGpuLocal.soat.baseUrl === 'http://127.0.0.1:11439'
        && seenModels72g.includes('qwen4:35b-a3b')
        && !seenModels72g.includes('qwen3.5:9b')
        && r72Soat.da_luu.length === 1
        && seenModelsQwenViet.includes('gemma4:31b')
        && r72QwenViet.da_luu.length === 1,
        JSON.stringify({ cfgGpuLocalSoat: cfgGpuLocal.soat, seenModels72g, seenModelsQwenViet, r72Soat: r72Soat.da_luu.length, r72QwenViet: r72QwenViet.da_luu.length }));
    } finally {
      for (const [k, v] of Object.entries(savedEnv)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
      rmSync(tmpSig, { recursive: true, force: true });
    }
  } finally {
    rmSync(tmpP2, { recursive: true, force: true });
  }
}

console.log(`\nKết quả test-ngu-mo-plhq: PASS=${pass}, FAIL=${fail}`);
if (fail > 0) process.exit(1);
