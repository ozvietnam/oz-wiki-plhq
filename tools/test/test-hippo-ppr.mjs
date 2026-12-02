// Kiểm thử đơn vị & tích hợp cho Chặng 3 — Truy hồi Hải mã Personalized PageRank 2 hướng (`hippo-ppr@1`).
import {
  CHUAN_HIPPO_PPR,
  TRAN_BYTE_GOI_BANG_CHUNG,
  taoBoTruyHoiHippoPpr,
  chayHippoPprHaiHuong,
} from '../lib/hippo-ppr-plhq.mjs';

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

// 1. Đồ thị mẫu đa bước (Thực thể -> Thủ tục -> Miễn trừ -> Điều khoản sửa đổi + Văn bản tạm ngưng + Wiki BAC_3)
const sampleGraph = {
  phien_ban: '2026-12-02',
  chuan_do_thi: 'do-thi-plhq@1',
  dinh: [
    { id: 'vb:15-2018-nd-cp', loai_dinh: 'VAN_BAN', so_hieu: '15/2018/NĐ-CP', tinh_trang: 'CON_HIEU_LUC', hieu_luc_tu: '2018-02-02', het_hieu_luc_tu: null },
    { id: 'vb:15-2018-nd-cp:d:13', loai_dinh: 'DIEU_KHOAN', id_van_ban: 'vb:15-2018-nd-cp', so_hieu: '15/2018/NĐ-CP', tinh_trang: 'CON_HIEU_LUC', hieu_luc_tu: '2018-02-02' },
    { id: 'vb:46-2026-nd-cp', loai_dinh: 'VAN_BAN', so_hieu: '46/2026/NĐ-CP', tinh_trang: 'TAM_NGUNG_HIEU_LUC', ngay_ban_hanh: '2026-01-26', tam_ngung_tu: ['2026-02-01'] },
    { id: 'vb:38-2015-tt-btc', loai_dinh: 'VAN_BAN', so_hieu: '38/2015/TT-BTC', tinh_trang: 'CON_HIEU_LUC', hieu_luc_tu: '2015-04-01' },
    { id: 'vb:38-2015-tt-btc:d:16', loai_dinh: 'DIEU_KHOAN', id_van_ban: 'vb:38-2015-tt-btc', so_hieu: '38/2015/TT-BTC', tinh_trang: 'CON_HIEU_LUC', hieu_luc_tu: '2015-04-01' },
    { id: 'vb:39-2018-tt-btc', loai_dinh: 'VAN_BAN', so_hieu: '39/2018/TT-BTC', tinh_trang: 'CON_HIEU_LUC', hieu_luc_tu: '2018-06-05' },
    { id: 'vb:39-2018-tt-btc:d:1', loai_dinh: 'DIEU_KHOAN', id_van_ban: 'vb:39-2018-tt-btc', so_hieu: '39/2018/TT-BTC', tinh_trang: 'CON_HIEU_LUC', hieu_luc_tu: '2018-06-05' },
    { id: 'tt:attp-kiem-tra-nk', loai_dinh: 'THU_TUC', ten: 'Kiểm tra nhà nước về ATTP nhập khẩu' },
    { id: 'wiki:attp-tong-quan', loai_dinh: 'TRANG_WIKI', tieu_de: 'Tổng quan ATTP' },
  ],
  canh: [
    { tu: 'tt:attp-kiem-tra-nk', den: 'vb:15-2018-nd-cp:d:13', loai_canh: 'MIEN_TRU_THU_TUC', bac_chung_cu: 'BAC_1_CONG_BO', hieu_luc_tu: '2018-02-02', het_hieu_luc_tu: null },
    { tu: 'vb:46-2026-nd-cp', den: 'vb:15-2018-nd-cp', loai_canh: 'THAY_THE', bac_chung_cu: 'BAC_1_CONG_BO', hieu_luc_tu: '2026-04-15', het_hieu_luc_tu: null },
    { tu: 'vb:39-2018-tt-btc:d:1', den: 'vb:38-2015-tt-btc:d:16', loai_canh: 'SUA_DOI_DIEU', bac_chung_cu: 'BAC_1_CONG_BO', hieu_luc_tu: '2018-06-05', het_hieu_luc_tu: null },
    { tu: 'vb:15-2018-nd-cp:d:13', den: 'vb:38-2015-tt-btc:d:16', loai_canh: 'DAN_CHIEU_DIEU', bac_chung_cu: 'BAC_2_TAT_DINH', hieu_luc_tu: '2018-02-02', het_hieu_luc_tu: null },
    { tu: 'wiki:attp-tong-quan', den: 'vb:15-2018-nd-cp', loai_canh: 'WIKI_DAN_NGUON', bac_chung_cu: 'BAC_3_BO_TRO', hieu_luc_tu: '2018-02-02', het_hieu_luc_tu: null },
  ],
};

const sampleEntities = {
  chuan_thuc_the: 'thuc-the-plhq@1',
  thuc_the: [
    {
      id: 'lh:e31',
      nhom: 'LOAI_HINH_HAI_QUAN',
      ma: 'E31',
      ten: 'Nhập nguyên liệu sản xuất xuất khẩu',
      tu_khoa_dong_nghia: ['sản xuất xuất khẩu', 'sxxk'],
      van_ban_can_cu: ['38/2015/TT-BTC'],
      diem_neo_dieu_khoan: [{ id_dieu: 'vb:15-2018-nd-cp:d:13:k:7', so_hieu: '15/2018/NĐ-CP' }],
    },
  ],
};

const bo = taoBoTruyHoiHippoPpr(sampleGraph, sampleEntities);
check('1. Khởi tạo bộ CSR nén chuẩn hippo-ppr@1', bo.chuan === CHUAN_HIPPO_PPR && bo.N === 9 && bo.totalArcs === 10);

// 2. Hội tụ 2 hướng A & B và lan truyền đa bước qua cạnh MIEN_TRU_THU_TUC + cắt hậu tố :k:7
const r1 = chayHippoPprHaiHuong(bo, {
  cauHoi: 'Nhập nguyên liệu E31 có được miễn kiểm tra ATTP không?',
  taiNgay: '2026-12-02',
  hatGiongHuongB: ['tt:attp-kiem-tra-nk'],
});
check('2. Kiểm chéo 2 hướng A & B hội tụ CAO tại vb:15-2018-nd-cp',
  r1.hoi_tu_hai_huong === true && r1.muc_hoi_tu === 'CAO' && r1.van_ban_hoi_tu.includes('vb:15-2018-nd-cp'));
check('3. Ánh xạ cấp khoản :k:7 về đỉnh cấp Điều vb:15-2018-nd-cp:d:13 và lan truyền sang vb:38-2015-tt-btc:d:16',
  r1.ket_qua_dinh.some((x) => x.id === 'vb:15-2018-nd-cp:d:13')
  && r1.ket_qua_dinh.some((x) => x.id === 'vb:38-2015-tt-btc:d:16'));

// 3. Khóa cứng văn bản TAM_NGUNG_HIEU_LUC (46/2026/NĐ-CP) và sinh cảnh báo minh bạch
const rBlocked = chayHippoPprHaiHuong(bo, {
  cauHoi: 'Nghị định 46/2026',
  taiNgay: '2026-12-02',
  hatGiongHuongA: ['vb:46-2026-nd-cp', 'vb:15-2018-nd-cp'],
});
check('4. Đỉnh TAM_NGUNG_HIEU_LUC (46/2026/NĐ-CP) không lọt vào kết quả và phát cảnh báo bị chặn',
  !rBlocked.ket_qua_dinh.some((x) => x.id === 'vb:46-2026-nd-cp')
  && rBlocked.canh_bao_bi_chan.some((c) => c.id === 'vb:46-2026-nd-cp' && c.ly_do === 'TAM_NGUNG_HIEU_LUC'));

// 4. Kiểm tra mốc thời gian quá khứ KTSTQ (`taiNgay = 2017-01-01`: 39/2018/TT-BTC chưa ban hành!)
const rPast = chayHippoPprHaiHuong(bo, {
  taiNgay: '2017-01-01',
  hatGiongHuongA: ['vb:38-2015-tt-btc:d:16'],
});
check('5. Lọc thời gian KTSTQ 2017-01-01 chặn sạch văn bản tương lai 39/2018/TT-BTC',
  rPast.ket_qua_dinh.some((x) => x.id === 'vb:38-2015-tt-btc:d:16')
  && !rPast.ket_qua_dinh.some((x) => x.id.startsWith('vb:39-2018-tt-btc')));

const rAfter2018 = chayHippoPprHaiHuong(bo, {
  taiNgay: '2019-01-01',
  hatGiongHuongA: ['vb:38-2015-tt-btc:d:16'],
});
check('6. Tại 2019-01-01 cạnh SUA_DOI_DIEU từ 39/2018/TT-BTC đã kích hoạt lan truyền ngược',
  rAfter2018.ket_qua_dinh.some((x) => x.id === 'vb:39-2018-tt-btc:d:1'));

// 5. Trần chứng cứ: TRANG_WIKI (BAC_3_BO_TRO) không bao giờ vượt bất kỳ đỉnh LUAT nào (kể cả #2/#3) & bảo toàn BAC_2_TAT_DINH
const rWikiCap = chayHippoPprHaiHuong(bo, {
  taiNgay: '2026-12-02',
  hatGiongHuongA: [
    { id: 'wiki:attp-tong-quan', trong_so: 10.0 },
    { id: 'vb:15-2018-nd-cp', trong_so: 0.5 },
    { id: 'vb:38-2015-tt-btc:d:16', trong_so: 0.05 },
  ],
});
const top1Cap = rWikiCap.ket_qua_dinh[0];
const wikiIdxPos = rWikiCap.ket_qua_dinh.findIndex((x) => x.id === 'wiki:attp-tong-quan');
const lastStatPos = rWikiCap.ket_qua_dinh.reduce((acc, x, idx) => (x.loai_dinh !== 'TRANG_WIKI' ? idx : acc), -1);
check('7. Trần chứng cứ ADR-0002: TRANG_WIKI (BAC_3_BO_TRO) luôn xếp sau toàn bộ đỉnh pháp lý (#1, #2, #3...) dù trọng số mồi cao gấp 200 lần',
  top1Cap && top1Cap.loai_dinh !== 'TRANG_WIKI' && (wikiIdxPos === -1 || wikiIdxPos > lastStatPos));

// 6. Ràng buộc ngân sách byte `<= 8192` byte và tốc độ `< 25ms` trên đồ thị 20.000 đỉnh
const bigTextMap = new Map();
for (const d of sampleGraph.dinh) bigTextMap.set(d.id, 'Điều khoản nguyên văn '.repeat(100));
const rBudget = chayHippoPprHaiHuong(bo, {
  hatGiongHuongA: ['vb:15-2018-nd-cp:d:13', 'vb:38-2015-tt-btc:d:16'],
  hatGiongHuongB: ['tt:attp-kiem-tra-nk'],
  dieuNoiDungMap: bigTextMap,
  maxBytes: 1200,
});
check('8. Gói bằng chứng nguyên văn tôn trọng chặt ngân sách byte tối đa',
  rBudget.goi_bang_chung_gon.kich_thuoc_byte <= 1200 && TRAN_BYTE_GOI_BANG_CHUNG === 8192);

const N_BIG = 20000;
const bigDinh = Array.from({ length: N_BIG }, (_, i) => ({
  id: `vb:doc-${i}`,
  loai_dinh: i % 2 === 0 ? 'VAN_BAN' : 'DIEU_KHOAN',
  so_hieu: `${i + 1}/2025/TT-BTC`,
  tinh_trang: 'CON_HIEU_LUC',
  hieu_luc_tu: '2025-01-01',
}));
const bigCanh = Array.from({ length: 30000 }, (_, i) => ({
  tu: `vb:doc-${i % N_BIG}`,
  den: `vb:doc-${(i * 7 + 3) % N_BIG}`,
  loai_canh: 'DAN_CHIEU_DIEU',
  bac_chung_cu: 'BAC_2_TAT_DINH',
  hieu_luc_tu: '2025-01-01',
}));
const boBig = taoBoTruyHoiHippoPpr({ phien_ban: '2026-12-02', dinh: bigDinh, canh: bigCanh });
// Làm nóng V8 JIT 1 lần với ngày khác để đo đúng tốc độ thuật toán (kể cả tạo mặt nạ lạnh cho ngày mới)
chayHippoPprHaiHuong(boBig, {
  taiNgay: '2026-11-01',
  hatGiongHuongA: ['vb:doc-0'],
});
const rBig = chayHippoPprHaiHuong(boBig, {
  taiNgay: '2026-12-02',
  hatGiongHuongA: ['vb:doc-0', 'vb:doc-1'],
  hatGiongHuongB: ['vb:doc-3'],
});
const hasBac2Node = rBig.ket_qua_dinh.some((x) => x.bac_chung_cu_cao_nhat === 'BAC_2_TAT_DINH');
check(`9. Hiệu năng CSR Float64Array trên 20.000 đỉnh / 60.000 cung < 25ms (thực đo: ${rBig.thong_ke_chay.thoi_gian_ms}ms) & bảo toàn BAC_2_TAT_DINH`,
  rBig.thong_ke_chay.thoi_gian_ms < 25 && rBig.ket_qua_dinh.length > 0 && hasBac2Node);

// 7. Báo lỗi rõ ràng khi `taiNgay` sai định dạng
let caughtBadDate = false;
try {
  chayHippoPprHaiHuong(bo, { taiNgay: '2026-02-30', hatGiongHuongA: ['vb:15-2018-nd-cp'] });
} catch {
  caughtBadDate = true;
}
check('10. Từ chối ngày lịch không hợp lệ (2026-02-30)', caughtBadDate);

console.log(`\nKết quả test-hippo-ppr: PASS=${pass}, FAIL=${fail}`);
if (fail > 0) process.exit(1);
