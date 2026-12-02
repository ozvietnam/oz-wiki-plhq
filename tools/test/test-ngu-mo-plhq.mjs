// Kiểm thử đơn vị & tích hợp cho Chặng 4 — Quy trình "Dream Data" Ngủ mơ an toàn (`ngu-mo-plhq@1`).
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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

console.log(`\nKết quả test-ngu-mo-plhq: PASS=${pass}, FAIL=${fail}`);
if (fail > 0) process.exit(1);
