// Kiểm thử tích hợp Issue #1160 (Thuế BVMT túi ni lông) & Issue #1161 (4 nâng cấp lõi):
// - Kho giả lập thiếu BVMT: hoiPhapLuat không trả CAO, ngoai_pham_vi=false, can_mo_the_bo_sung_so=true + chu_de_thieu;
//   timDiemMu bắt NUT_CAY_TRONG mức Cao (lọc bỏ TB-TCHQ & HET_HIEU_LUC) cho thue-bvmt và CHU_DE_KHACH_HOI_CHUA_CO, tự tắt khi đã phủ.
// - Kho thật sau nạp #1160: câu hỏi #1161 trả cụm 159/2012/TT-BTC, 152/2011/TT-BTC, 579/2018/UBTVQH14 trước văn bản xăng dầu 109/2025/UBTVQH15;
//   MCP plhq_hoi_phap_luat chế độ mặc định 'gon' < 20.000 ký tự, còn 'day_du' trả đủ khối mở rộng.
import { cpSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { napSo, ROOT } from '../lib/registry.mjs';
import { rutGonChuDeThieu } from '../nhu-cau.mjs';
import { timDiemMu } from '../diem-mu.mjs';
import { hoiPhapLuat, taoKhoTraCuu } from '../lib/tra-cuu-plhq.mjs';
import { taoMayChuMcp } from '../mcp-server.mjs';

let pass = 0;
let fail = 0;
const t = (name, cond, extra = '') => {
  if (cond) {
    pass += 1;
    console.log(`PASS ${name}`);
  } else {
    fail += 1;
    console.log(`FAIL ${name} ${extra}`);
  }
};

const CAU_HOI_1161 =
  'Thuế bảo vệ môi trường đối với túi ni lông đa lớp (màng PE 70%, PA 20%, EVOH 10%) và điều kiện miễn/không chịu thuế cho bao bì đóng gói sẵn năm 2026 áp dụng theo văn bản nào?';

const tmpDirs = [];
function makeTmp(prefix) {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tmpDirs.push(dir);
  return dir;
}

try {
  // -------------------------------------------------------------------------
  // 1. Kho giả lập chưa có văn bản BVMT (nhưng đủ >= 55 tài liệu để bật cổng BM25/OOS)
  // -------------------------------------------------------------------------
  const mockDir = makeTmp('plhq-1161-no-bvmt-');
  mkdirSync(join(mockDir, 'registry', 'van-ban'), { recursive: true });
  mkdirSync(join(mockDir, 'wiki', 'concepts'), { recursive: true });
  mkdirSync(join(mockDir, 'wiki', 'sources'), { recursive: true });
  for (const f of ['cay-xnk.yaml', 'co-quan.yaml', 'nguon-uy-tin.yaml']) {
    cpSync(join(ROOT, 'registry', f), join(mockDir, 'registry', f));
  }

  // Hai nhánh lá GTGT và TTĐB có văn bản CON_HIEU_LUC; nhánh lá thue-bvmt chỉ có 1 VB hết hiệu lực + 1 TB-TCHQ để thử lọc chặt
  writeFileSync(
    join(mockDir, 'registry', 'van-ban', '149-2025-qh15.yaml'),
    `so_hieu: 149/2025/QH15\nloai: LUAT\nten: Luật Thuế giá trị gia tăng sửa đổi\nco_quan: QH\nban_hanh: "2025-12-11"\nhieu_luc_tu: "2026-01-01"\ntinh_trang: CON_HIEU_LUC\nnhanh: [thue/thue-noi-dia-khau-nk/thue-gtgt]\nnguon:\n  - url: https://vanban.chinhphu.vn/?pageid=27160&docid=1\n    truy_cap: "2026-10-01"\nxac_minh:\n  muc: NGUON_A\n  hieu_luc_da_doi_chieu: true\n  ngay: "2026-10-01"\n`,
  );
  writeFileSync(
    join(mockDir, 'registry', 'van-ban', '66-2025-qh15.yaml'),
    `so_hieu: 66/2025/QH15\nloai: LUAT\nten: Luật Thuế tiêu thụ đặc biệt\nco_quan: QH\nban_hanh: "2025-06-14"\nhieu_luc_tu: "2026-01-01"\ntinh_trang: CON_HIEU_LUC\nnhanh: [thue/thue-noi-dia-khau-nk/thue-ttdb]\nnguon:\n  - url: https://vanban.chinhphu.vn/?pageid=27160&docid=2\n    truy_cap: "2026-10-01"\nxac_minh:\n  muc: NGUON_A\n  hieu_luc_da_doi_chieu: true\n  ngay: "2026-10-01"\n`,
  );
  writeFileSync(
    join(mockDir, 'registry', 'van-ban', '999-tb-tchq-2024.yaml'),
    `so_hieu: 999/TB-TCHQ/2024\nloai: THONG_BAO\nten: Thông báo KQPL giả lập gắn nhầm nhánh BVMT\nco_quan: TCHQ\ntinh_trang: CON_HIEU_LUC\nnhanh: [thue/thue-noi-dia-khau-nk/thue-bvmt]\nnguon:\n  - url: https://customs.gov.vn/tb\n    truy_cap: "2026-10-01"\nxac_minh:\n  muc: NGUON_A\n  hieu_luc_da_doi_chieu: true\n  ngay: "2026-10-01"\n`,
  );
  writeFileSync(
    join(mockDir, 'registry', 'van-ban', '998-2000-tt-btc.yaml'),
    `so_hieu: 998/2000/TT-BTC\nloai: THONG_TU\nten: Văn bản cũ giả lập đã hết hiệu lực\nco_quan: BTC\ntinh_trang: HET_HIEU_LUC\nhet_hieu_luc_tu: "2010-01-01"\nnhanh: [thue/thue-noi-dia-khau-nk/thue-bvmt]\nnguon:\n  - url: https://vanban.chinhphu.vn/?docid=3\n    truy_cap: "2026-10-01"\nxac_minh:\n  muc: NGUON_A\n  hieu_luc_da_doi_chieu: true\n  ngay: "2026-10-01"\n`,
  );
  // Tạo >= 55 văn bản + wiki nền về thủ tục hải quan & thuế GTGT (không hề có BVMT / túi ni lông)
  for (let i = 1; i <= 56; i += 1) {
    const so = `${100 + i}/2024/TT-BTC`;
    const slug = `${100 + i}-2024-tt-btc`;
    writeFileSync(
      join(mockDir, 'registry', 'van-ban', `${slug}.yaml`),
      `so_hieu: ${so}\nloai: THONG_TU\nten: Quy định thủ tục hải quan và thuế nhập khẩu mẫu ${i}\nco_quan: BTC\nban_hanh: "2024-03-01"\nhieu_luc_tu: "2024-05-01"\ntinh_trang: CON_HIEU_LUC\nnhanh: [thu-tuc-hai-quan/thong-quan]\nnguon:\n  - url: https://vanban.chinhphu.vn/?docid=${1000 + i}\n    truy_cap: "2026-10-01"\nxac_minh:\n  muc: NGUON_A\n  hieu_luc_da_doi_chieu: true\n  ngay: "2026-10-01"\n`,
    );
    writeFileSync(
      join(mockDir, 'wiki', 'sources', `${slug}.md`),
      `---\ntitle: "${so} — Thủ tục hải quan mẫu ${i}"\ntype: source\nslug: ${slug}\n---\n\n# ${so}\n\nQuy định về thủ tục hải quan, khai tờ khai, trị giá hải quan và thuế giá trị gia tăng khâu nhập khẩu lô ${i}.\n`,
    );
  }

  const mockStore = await taoKhoTraCuu({ root: mockDir, distDir: join(mockDir, '__no_dist__') });
  const rMock = hoiPhapLuat(mockStore, CAU_HOI_1161, { limit: 8 });
  t(
    '1. Kho thiếu BVMT: câu hỏi #1161 không trả CAO, giữ ngoai_pham_vi=false & bật goi_y_du_phong.can_mo_the_bo_sung_so',
    rMock.do_tin_cay_tra_loi !== 'CAO'
      && rMock.ngoai_pham_vi === false
      && rMock.goi_y_du_phong?.can_mo_the_bo_sung_so === true
      && Boolean(rMock.goi_y_du_phong?.chu_de_thieu),
    JSON.stringify({
      trust: rMock.do_tin_cay_tra_loi,
      oos: rMock.ngoai_pham_vi,
      goi_y: rMock.goi_y_du_phong,
    }),
  );

  // Kiểm timDiemMu trên mock: bắt NUT_CAY_TRONG mức Cao cho thue/thue-noi-dia-khau-nk/thue-bvmt & CHU_DE_KHACH_HOI_CHUA_CO
  const chuDeThieuMock = rutGonChuDeThieu(
    {
      ngay: '2026-12-16',
      chuDe: [
        {
          chu_de: 'Thuế BVMT túi ni lông đa lớp',
          tu_khoa: ['túi ni lông', 'thuế bảo vệ môi trường', 'màng nhựa đơn', 'HDPE', 'EVOH'],
          cau_hoi_mau: CAU_HOI_1161,
          so_luot: 12,
        },
      ],
    },
    'test-1161',
  );
  const soMock = napSo(mockDir);
  const dmMock = timDiemMu(soMock, { today: '2026-12-16', root: mockDir, chuDeThieu: chuDeThieuMock });
  const nutTrongBvmt = dmMock.find((d) => d.ma === 'NUT_CAY_TRONG' && d.muc_tieu === 'thue/thue-noi-dia-khau-nk/thue-bvmt');
  const nutTrongGtgt = dmMock.find((d) => d.ma === 'NUT_CAY_TRONG' && d.muc_tieu === 'thue/thue-noi-dia-khau-nk/thue-gtgt');
  const cdThieuItem = dmMock.find((d) => d.ma === 'CHU_DE_KHACH_HOI_CHUA_CO');
  t(
    '2. timDiemMu kho thiếu BVMT: bắt NUT_CAY_TRONG mức Cao (do-tham) cho thue-bvmt dù có TB-TCHQ/HET_HIEU_LUC; không báo oan thue-gtgt',
    nutTrongBvmt?.muc === 'Cao'
      && nutTrongBvmt?.luong === 'do-tham'
      && !nutTrongGtgt,
    JSON.stringify({ nutTrongBvmt, nutTrongGtgt }),
  );
  t(
    '3. timDiemMu + rutGonChuDeThieu: phát CHU_DE_KHACH_HOI_CHUA_CO mức Cao (do-tham) kèm trọng số so_luot khi kho chưa phủ từ khóa',
    cdThieuItem?.muc === 'Cao'
      && cdThieuItem?.luong === 'do-tham'
      && cdThieuItem?.trongSo === 12,
    JSON.stringify(cdThieuItem),
  );

  // Bổ sung văn bản + wiki phủ đủ từ khóa BVMT -> CHU_DE_KHACH_HOI_CHUA_CO và NUT_CAY_TRONG tự động tắt
  writeFileSync(
    join(mockDir, 'registry', 'van-ban', '159-2012-tt-btc.yaml'),
    `so_hieu: 159/2012/TT-BTC\nloai: THONG_TU\nten: Sửa đổi bổ sung Thông tư 152/2011/TT-BTC hướng dẫn thuế bảo vệ môi trường đối với túi ni lông đa lớp màng nhựa đơn HDPE\nco_quan: BTC\nban_hanh: "2012-09-28"\nhieu_luc_tu: "2012-11-15"\ntinh_trang: CON_HIEU_LUC\nnhanh: [thue/thue-noi-dia-khau-nk/thue-bvmt]\nnguon:\n  - url: https://congbao.chinhphu.vn/van-ban/thong-tu-159-2012\n    truy_cap: "2026-10-01"\nxac_minh:\n  muc: NGUON_A\n  hieu_luc_da_doi_chieu: true\n  ngay: "2026-10-01"\n`,
  );
  writeFileSync(
    join(mockDir, 'wiki', 'concepts', 'thue-bao-ve-moi-truong-hang-nhap-khau.md'),
    `---\ntitle: "Thuế bảo vệ môi trường đối với hàng hóa nhập khẩu"\ntype: concept\n---\n\nÁp dụng cho túi ni lông, thuế bảo vệ môi trường, màng nhựa đơn HDPE, LDPE, LLDPE ghép PA/EVOH.\n`,
  );
  const dmMockAfter = timDiemMu(napSo(mockDir), { today: '2026-12-16', root: mockDir, chuDeThieu: chuDeThieuMock });
  t(
    '4. Sau khi nạp VB hiện hành + wiki phủ chủ đề: NUT_CAY_TRONG (thue-bvmt) & CHU_DE_KHACH_HOI_CHUA_CO tự động tắt',
    !dmMockAfter.some((d) => d.ma === 'NUT_CAY_TRONG' && d.muc_tieu === 'thue/thue-noi-dia-khau-nk/thue-bvmt')
      && !dmMockAfter.some((d) => d.ma === 'CHU_DE_KHACH_HOI_CHUA_CO'),
    JSON.stringify(dmMockAfter.filter((d) => d.ma === 'NUT_CAY_TRONG' || d.ma === 'CHU_DE_KHACH_HOI_CHUA_CO')),
  );

  // -------------------------------------------------------------------------
  // 2. Kho thật sau khi nạp #1160 & chia 3 nhánh con GTGT/TTĐB/BVMT
  // -------------------------------------------------------------------------
  const realSo = napSo(ROOT);
  const dmReal = timDiemMu(realSo, { today: '2026-12-16', root: ROOT });
  const nutTrongCon = dmReal.filter(
    (d) => d.ma === 'NUT_CAY_TRONG' && String(d.muc_tieu || '').startsWith('thue/thue-noi-dia-khau-nk/'),
  );
  t(
    '5. Kho thật: 3 nhánh con thue-gtgt, thue-ttdb, thue-bvmt không bị rỗng (0 NUT_CAY_TRONG)',
    nutTrongCon.length === 0,
    JSON.stringify(nutTrongCon),
  );

  const realStore = await taoKhoTraCuu({ root: ROOT, distDir: join(ROOT, '__no_dist__') });
  const rReal = hoiPhapLuat(realStore, CAU_HOI_1161, { limit: 10 });
  const vbList = rReal.van_ban_lien_quan.map((v) => v.so_hieu);
  const idx159 = vbList.indexOf('159/2012/TT-BTC');
  const idx152 = vbList.indexOf('152/2011/TT-BTC');
  const idx579 = vbList.indexOf('579/2018/UBTVQH14');
  const idx109 = vbList.indexOf('109/2025/UBTVQH15');
  t(
    '6. Kho thật sau #1160: câu hỏi #1161 đạt CAO và trả cụm 159/2012/TT-BTC, 152/2011/TT-BTC, 579/2018/UBTVQH14 trước 109/2025/UBTVQH15',
    rReal.ngoai_pham_vi === false
      && rReal.do_tin_cay_tra_loi === 'CAO'
      && idx159 !== -1
      && idx152 !== -1
      && idx579 !== -1
      && (idx109 === -1 || (idx159 < idx109 && idx152 < idx109 && idx579 < idx109)),
    JSON.stringify({ trust: rReal.do_tin_cay_tra_loi, vbList }),
  );

  // -------------------------------------------------------------------------
  // 3. Kiểm MCP plhq_hoi_phap_luat chế độ 'gon' (< 20.000 ký tự) vs 'day_du'
  // -------------------------------------------------------------------------
  const srv = taoMayChuMcp({ root: ROOT, taiKho: async () => realStore });
  const q169 = 'Nghị định 169/2026/NĐ-CP xử phạt vi phạm hành chính hải quan và kiểm tra sau thông quan tự khai bổ sung 60 ngày';
  const rMcpDefault = await srv.xuLyYeuCau({
    jsonrpc: '2.0',
    id: 11,
    method: 'tools/call',
    params: { name: 'plhq_hoi_phap_luat', arguments: { cau_hoi: CAU_HOI_1161 } },
  });
  const rMcpGon169 = await srv.xuLyYeuCau({
    jsonrpc: '2.0',
    id: 12,
    method: 'tools/call',
    params: { name: 'plhq_hoi_phap_luat', arguments: { cau_hoi: q169, che_do: 'gon' } },
  });
  const rMcpFull = await srv.xuLyYeuCau({
    jsonrpc: '2.0',
    id: 13,
    method: 'tools/call',
    params: { name: 'plhq_hoi_phap_luat', arguments: { cau_hoi: CAU_HOI_1161, che_do: 'day_du' } },
  });

  const bytesDef = JSON.stringify(rMcpDefault).length;
  const bytes169 = JSON.stringify(rMcpGon169).length;
  const scDef = rMcpDefault.result?.structuredContent || {};
  const scFull = rMcpFull.result?.structuredContent || {};

  t(
    '7. MCP plhq_hoi_phap_luat mặc định ("gon") có JSON.stringify < 20.000 ký tự cho cả câu #1161 và câu 169/2026 nặng nhất',
    bytesDef < 20000
      && bytes169 < 20000
      && scDef.che_do === 'gon'
      && scDef.co_du_lieu_day_du === true
      && !('pha_he_lich_su' in scDef)
      && !('thuc_the_phap_ly' in scDef)
      && !('trang_wiki_lien_quan' in scDef),
    JSON.stringify({ bytesDef, bytes169, keys: Object.keys(scDef) }),
  );
  t(
    '8. MCP plhq_hoi_phap_luat che_do="day_du" trả đầy đủ khối đồ thị/lịch sử/wiki mở rộng',
    scFull.che_do === 'day_du'
      && 'pha_he_lich_su' in scFull
      && 'trang_wiki_lien_quan' in scFull
      && 'kiem_cheo_hai_huong' in scFull
      && 'goi_bang_chung_gon' in scFull
      && 'sap_co_hieu_luc' in scFull,
    JSON.stringify({ mode: scFull.che_do, hasPhaHe: 'pha_he_lich_su' in scFull }),
  );
} finally {
  for (const d of tmpDirs) {
    try { rmSync(d, { recursive: true, force: true }); } catch {}
  }
}

console.log(`\nKết quả test-thue-bvmt-va-1161: ${pass} passed, ${fail} failed`);
process.exit(fail > 0 ? 1 : 0);
