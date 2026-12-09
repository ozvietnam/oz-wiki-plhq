// Test nâng cấp diem-mu.mjs: tách tầng TB-TCHQ (D2/D3/D14), D16 WIKI_DAN_VB_HET_HIEU_LUC, D17 WIKI_CHUA_CO_VB_NEN_TANG,
// HS_AHTN_CU_DA_ANH_XA, DOC_HIEU_DIEU_RAC và DOC_HIEU_THIEU_NGHIA_VU.
import { mkdtempSync, mkdirSync, writeFileSync, cpSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { napSo, ROOT } from '../lib/registry.mjs';
import { timDiemMu, veMarkdown, laTbTchq } from '../diem-mu.mjs';

let pass = 0;
let fail = 0;
const t = (name, cond, extra = '') => {
  if (cond) { pass += 1; console.log(`PASS ${name}`); }
  else { fail += 1; console.log(`FAIL ${name} ${extra}`); }
};

function soGia(vanBan, { wiki = {}, docHieu = {}, danhMuc = {}, extra = {} } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'kb-dm-'));
  mkdirSync(join(root, 'registry', 'van-ban'), { recursive: true });
  for (const f of ['cay-xnk.yaml', 'co-quan.yaml', 'nguon-uy-tin.yaml']) {
    cpSync(join(ROOT, 'registry', f), join(root, 'registry', f));
  }
  for (const [file, body] of Object.entries(vanBan)) {
    writeFileSync(join(root, 'registry', 'van-ban', file), body);
  }
  for (const [relPath, body] of Object.entries(wiki)) {
    const fp = join(root, 'wiki', relPath);
    mkdirSync(join(fp, '..'), { recursive: true });
    writeFileSync(fp, body);
  }
  for (const [file, body] of Object.entries(docHieu)) {
    mkdirSync(join(root, 'data', 'doc-hieu'), { recursive: true });
    writeFileSync(join(root, 'data', 'doc-hieu', file), body);
  }
  for (const [file, body] of Object.entries(danhMuc)) {
    mkdirSync(join(root, 'danh-muc'), { recursive: true });
    writeFileSync(join(root, 'danh-muc', file), body);
  }
  for (const [relPath, body] of Object.entries(extra)) {
    const fp = join(root, relPath);
    mkdirSync(join(fp, '..'), { recursive: true });
    writeFileSync(fp, body);
  }
  return root;
}

const XM_CHUA = 'xac_minh: {muc: CHUA_XAC_MINH, hieu_luc_da_doi_chieu: false, ngay: "2026-10-01"}';
const XM_A = 'nguon: [{url: "https://customs.gov.vn/tb-1", truy_cap: "2026-10-01"}]\nxac_minh: {muc: NGUON_A, hieu_luc_da_doi_chieu: true, ngay: "2026-10-01"}';

// 1. Helper laTbTchq + Tách tầng D2 / D3 / D14
const rTang = soGia({
  '503-tb-tchq-2018.yaml': `so_hieu: 503/TB-TCHQ/2018\nloai: THONG_BAO\nten: Thông báo KQPL mẫu 1\nco_quan: TCHQ\ntinh_trang: CON_HIEU_LUC\ntrich_dan_trong_bieu_thue: 150\nnhanh: [phan-loai-hs/thong-bao-phan-loai]\n${XM_CHUA}\n`,
  '07-tb-chq-2026.yaml': `so_hieu: 07/TB-CHQ/2026\nloai: THONG_BAO\nten: Thông báo KQPL Cục Hải quan\nco_quan: CHQ\ntinh_trang: CON_HIEU_LUC\nnhanh: [phan-loai-hs/thong-bao-phan-loai]\n${XM_CHUA}\n`,
  '999-tb-tchq-2024.yaml': `so_hieu: 999/TB-TCHQ/2024\nloai: THONG_BAO\nten: TB đã có nguồn A và đối chiếu\nco_quan: TCHQ\ntinh_trang: CON_HIEU_LUC\nnhanh: [phan-loai-hs/thong-bao-phan-loai]\n${XM_A}\n`,
  '12-tb-bct.yaml': `so_hieu: 12/TB-BCT\nloai: THONG_BAO\nten: Thông báo BCT không phải TB-TCHQ\nco_quan: BCT\ntinh_trang: CON_HIEU_LUC\ntrich_dan_trong_bieu_thue: 120\nnhanh: [quan-ly-ngoai-thuong/giay-phep]\n${XM_CHUA}\n`,
  '1921-qd-tchq-2018.yaml': `so_hieu: 1921/QĐ-TCHQ\nloai: QUYET_DINH\nten: Quy trình phân loại cũ của TCHQ\nco_quan: TCHQ\ntinh_trang: CON_HIEU_LUC\ntrich_dan_trong_bieu_thue: 120\nnhanh: [phan-loai-hs/quy-trinh-phan-loai]\n${XM_CHUA}\n`,
});

try {
  t('helper laTbTchq: nhận đúng TB-TCHQ và TB-CHQ (THONG_BAO), loại trừ TB-BCT và QĐ-TCHQ',
    laTbTchq({ loai: 'THONG_BAO', so_hieu: '503/TB-TCHQ/2018' })
    && laTbTchq({ loai: 'THONG_BAO', so_hieu: '07/TB-CHQ/2026' })
    && !laTbTchq({ loai: 'THONG_BAO', so_hieu: '12/TB-BCT' })
    && !laTbTchq({ loai: 'QUYET_DINH', so_hieu: '1921/QĐ-TCHQ' })
    && !laTbTchq({ loai: 'CONG_VAN', so_hieu: '123/TB-TCHQ' }));

  const dmTang = timDiemMu(napSo(rTang), { today: '2026-11-21', root: rTang });
  const findM = (ma, mt) => dmTang.find((d) => d.ma === ma && d.muc_tieu === mt);

  t('D2 tách tầng: TB-TCHQ chưa nguồn A → TB_TCHQ_KHONG_NGUON_A (Thấp, tb-tchq), không phát KHONG_NGUON_A',
    findM('TB_TCHQ_KHONG_NGUON_A', '503/TB-TCHQ/2018')?.muc === 'Thấp'
    && findM('TB_TCHQ_KHONG_NGUON_A', '503/TB-TCHQ/2018')?.luong === 'tb-tchq'
    && !findM('KHONG_NGUON_A', '503/TB-TCHQ/2018'));

  t('D2 tách tầng: TB-CHQ chưa nguồn A → TB_TCHQ_KHONG_NGUON_A (Thấp, tb-tchq)',
    findM('TB_TCHQ_KHONG_NGUON_A', '07/TB-CHQ/2026')?.muc === 'Thấp'
    && findM('TB_TCHQ_KHONG_NGUON_A', '07/TB-CHQ/2026')?.luong === 'tb-tchq');

  t('D3 tách tầng: TB-TCHQ/TB-CHQ chưa đối chiếu → TB_TCHQ_CHUA_DOI_CHIEU (Thấp, tb-tchq), không phát HIEU_LUC_CHUA_DOI_CHIEU',
    findM('TB_TCHQ_CHUA_DOI_CHIEU', '503/TB-TCHQ/2018')?.muc === 'Thấp'
    && findM('TB_TCHQ_CHUA_DOI_CHIEU', '503/TB-TCHQ/2018')?.luong === 'tb-tchq'
    && !findM('HIEU_LUC_CHUA_DOI_CHIEU', '503/TB-TCHQ/2018')
    && findM('TB_TCHQ_CHUA_DOI_CHIEU', '07/TB-CHQ/2026')?.luong === 'tb-tchq');

  t('D2/D3 tách tầng: TB-TCHQ đã có nguồn A + hieu_luc_da_doi_chieu: true → không phát TB_TCHQ_*',
    !findM('TB_TCHQ_KHONG_NGUON_A', '999/TB-TCHQ/2024')
    && !findM('TB_TCHQ_CHUA_DOI_CHIEU', '999/TB-TCHQ/2024'));

  t('D14 tách tầng: TB-TCHQ của TCHQ (đã sáp nhập vào CHQ) → bỏ qua CO_QUAN_DA_SAP_NHAP',
    !findM('CO_QUAN_DA_SAP_NHAP', '503/TB-TCHQ/2018')
    && !findM('CO_QUAN_DA_SAP_NHAP', '999/TB-TCHQ/2024'));

  t('VBQPPL giữ nguyên: THONG_BAO khác (12/TB-BCT) và QĐ-TCHQ (1921/QĐ-TCHQ) vẫn phát KHONG_NGUON_A, HIEU_LUC_CHUA_DOI_CHIEU, CO_QUAN_DA_SAP_NHAP',
    findM('KHONG_NGUON_A', '12/TB-BCT')?.muc === 'Vừa'
    && findM('HIEU_LUC_CHUA_DOI_CHIEU', '12/TB-BCT')?.muc === 'Vừa'
    && findM('KHONG_NGUON_A', '1921/QĐ-TCHQ')?.luong === 'truy-vet-nguon'
    && findM('HIEU_LUC_CHUA_DOI_CHIEU', '1921/QĐ-TCHQ')?.luong === 'hieu-luc'
    && Boolean(findM('CO_QUAN_DA_SAP_NHAP', '1921/QĐ-TCHQ')));
} finally {
  rmSync(rTang, { recursive: true, force: true });
}

// 2. D16 — WIKI_DAN_VB_HET_HIEU_LUC
const rD16 = soGia({
  '14-2015-tt-btc.yaml': `so_hieu: 14/2015/TT-BTC\nloai: THONG_TU\nten: Phân loại hàng hóa cũ\nco_quan: BTC\ntinh_trang: HET_HIEU_LUC\nhet_hieu_luc_tu: "2026-09-15"\nnhanh: [phan-loai-hs/quy-trinh-phan-loai]\n${XM_CHUA}\n`,
  '85-2026-tt-btc.yaml': `so_hieu: 85/2026/TT-BTC\nloai: THONG_TU\nten: Phân loại hàng hóa mới\nco_quan: BTC\ntinh_trang: CON_HIEU_LUC\nhieu_luc_tu: "2026-09-15"\nnhanh: [phan-loai-hs/quy-trinh-phan-loai]\nquan_he:\n  thay_the:\n    - 14/2015/TT-BTC\n${XM_CHUA}\n`,
  '43-2017-nd-cp.yaml': `so_hieu: 43/2017/NĐ-CP\nloai: NGHI_DINH\nten: Nhãn hàng hóa cũ\nco_quan: CP\ntinh_trang: HET_HIEU_LUC\nhet_hieu_luc_tu: "2026-01-23"\nnhanh: [kiem-tra-chuyen-nganh/nhan-hang-hoa]\n${XM_CHUA}\n`,
  '37-2026-nd-cp.yaml': `so_hieu: 37/2026/NĐ-CP\nloai: NGHI_DINH\nten: Khung KTCN mới\nco_quan: CP\ntinh_trang: CON_HIEU_LUC\nhieu_luc_tu: "2026-07-01"\nnhanh: [kiem-tra-chuyen-nganh/khung-chat-luong]\nquan_he:\n  bai_bo:\n    - 43/2017/NĐ-CP\n${XM_CHUA}\n`,
  '21-2017-tt-bnnptnt.yaml': `so_hieu: 21/2017/TT-BNNPTNT\nloai: THONG_TU\nten: Văn bản hết hiệu lực chưa ghi văn bản thay\nco_quan: BNNPTNT\ntinh_trang: HET_HIEU_LUC\nhet_hieu_luc_tu: "2021-01-01"\nnhanh: [kiem-tra-chuyen-nganh/bnnmt]\n${XM_CHUA}\n`,
  '100-tb-tchq-2018.yaml': `so_hieu: 100/TB-TCHQ/2018\nloai: THONG_BAO\nten: TB hết hiệu lực\nco_quan: TCHQ\ntinh_trang: HET_HIEU_LUC\nnhanh: [phan-loai-hs/thong-bao-phan-loai]\n${XM_CHUA}\n`,
}, {
  wiki: {
    // Dương tính trong summary + kiểm tra dedupe nhiều dòng + bỏ qua frontmatter
    'summary/sum-hit.md': [
      '---',
      'id: sum-hit',
      'title: "Tổng hợp (chỉ có 85/2026/TT-BTC trong frontmatter — không tính vào body)"',
      '---',
      '',
      '## Quy định',
      '- Phân loại theo 14/2015/TT-BTC khi mở tờ khai.',
      '- Dòng lặp 14/2015/TT-BTC để kiểm dedupe.',
      '- Nhãn theo 43/2017/NĐ-CP.',
      '- Quy định thêm tại 21/2017/TT-BNNPTNT.',
    ].join('\n'),
    // Dương tính trong concepts: dòng 1 có ngữ cảnh lịch sử, dòng 2 dẫn trực tiếp không ngữ cảnh → vẫn phải báo
    'concepts/con-hit.md': [
      '---',
      'id: con-hit',
      '---',
      '',
      '- Trước đây dùng 14/2015/TT-BTC.',
      '- Nay vẫn ghi nhầm áp dụng 14/2015/TT-BTC.',
    ].join('\n'),
    // Âm tính 1: đã nêu văn bản thay thế (bi_thay_the_boi) trên cùng trang
    'summary/sum-co-thay.md': '---\nid: sum-co-thay\n---\n\nÁp dụng 85/2026/TT-BTC (trước là 14/2015/TT-BTC).\n',
    // Âm tính 2: đã nêu văn bản bãi bỏ (bi_bai_bo_boi) trên cùng trang
    'concepts/con-co-bai.md': '---\nid: con-co-bai\n---\n\nXem 43/2017/NĐ-CP và 37/2026/NĐ-CP.\n',
    // Âm tính 3: cùng dòng có từ khóa ngữ cảnh lịch sử/hết hiệu lực
    'concepts/con-lich-su.md': [
      '---',
      'id: con-lich-su',
      '---',
      '',
      '- Văn bản 14/2015/TT-BTC đã hết hiệu lực.',
      '- Văn bản 43/2017/NĐ-CP bị bãi bỏ từ 2026.',
      '- Văn bản 21/2017/TT-BNNPTNT không còn áp dụng.',
    ].join('\n'),
    // Âm tính 4: chỉ nhắc trong YAML frontmatter, body không nhắc
    'summary/sum-frontmatter-only.md': '---\nid: fm-only\ncovers: [14/2015/TT-BTC]\n---\n\nTrang không nhắc văn bản nào.\n',
    // Âm tính 5: nằm ngoài summary/concepts (sources, readings, index.md, log.md)
    'sources/14-2015-tt-btc.md': '---\nid: s14\n---\n\nNguồn gốc 14/2015/TT-BTC.\n',
    'readings/note.md': '---\nid: r1\n---\n\nGhi chú đọc 14/2015/TT-BTC.\n',
    'index.md': '# Index\n- 14/2015/TT-BTC\n',
    'log.md': '# Log\n- 2026-10-01: 14/2015/TT-BTC\n',
  },
});

try {
  const dmD16 = timDiemMu(napSo(rD16), { today: '2026-11-21', root: rD16 })
    .filter((d) => d.ma === 'WIKI_DAN_VB_HET_HIEU_LUC');

  const hitSum14 = dmD16.filter((d) => /wiki\/summary\/sum-hit\.md/.test(d.tieuDe) && d.muc_tieu === '14/2015/TT-BTC');
  const hitSum43 = dmD16.filter((d) => /wiki\/summary\/sum-hit\.md/.test(d.tieuDe) && d.muc_tieu === '43/2017/NĐ-CP');
  const hitSum21 = dmD16.filter((d) => /wiki\/summary\/sum-hit\.md/.test(d.tieuDe) && d.muc_tieu === '21/2017/TT-BNNPTNT');
  const hitCon14 = dmD16.filter((d) => /wiki\/concepts\/con-hit\.md/.test(d.tieuDe) && d.muc_tieu === '14/2015/TT-BTC');

  t('D16 dương tính + dedupe: summary/sum-hit.md phát đúng 1 lần cho 14/2015/TT-BTC (Vừa, doc-hieu) kèm 85/2026/TT-BTC',
    hitSum14.length === 1 && hitSum14[0].muc === 'Vừa' && hitSum14[0].luong === 'doc-hieu'
    && /85\/2026\/TT-BTC/.test(hitSum14[0].tieuDe + hitSum14[0].viec),
    JSON.stringify(hitSum14));

  t('D16 dương tính: summary/sum-hit.md phát 43/2017/NĐ-CP (kèm 37/2026/NĐ-CP) và 21/2017/TT-BNNPTNT (không VB thay)',
    hitSum43.length === 1 && /37\/2026\/NĐ-CP/.test(hitSum43[0].tieuDe + hitSum43[0].viec)
    && hitSum21.length === 1,
    JSON.stringify({ hitSum43, hitSum21 }));

  t('D16 dương tính trong concepts: dòng 1 có "Trước đây" bỏ qua, dòng 2 không ngữ cảnh vẫn phát',
    hitCon14.length === 1 && /dòng 2/i.test(hitCon14[0].viec),
    JSON.stringify(hitCon14));

  t('D16 âm tính: bỏ qua khi trang đã có văn bản thay/bãi, ngữ cảnh lịch sử, chỉ trong frontmatter, hoặc ngoài summary/concepts',
    dmD16.length === 4
    && !dmD16.some((d) => /sum-co-thay|con-co-bai|con-lich-su|sum-frontmatter-only|sources\/|readings\/|index\.md|log\.md/.test(d.tieuDe + d.viec)),
    JSON.stringify(dmD16));
} finally {
  rmSync(rD16, { recursive: true, force: true });
}

// 3. D17 — WIKI_CHUA_CO_VB_NEN_TANG
const rD17 = soGia({
  '54-2014-qh13.yaml': `so_hieu: 54/2014/QH13\nloai: LUAT\nten: Luật Hải quan\nco_quan: QH\ntinh_trang: CON_HIEU_LUC\nnhanh: [hai-quan/luat-khung]\ntoan_van: raw/54.pdf\n${XM_A}\n`,
  '08-2015-nd-cp.yaml': `so_hieu: 08/2015/NĐ-CP\nloai: NGHI_DINH\nten: Nghị định đã có wiki/sources\nco_quan: CP\ntinh_trang: CON_HIEU_LUC\nnhanh: [hai-quan/luat-khung]\ntoan_van: raw/08.pdf\n${XM_A}\n`,
  '128-2020-nd-cp.yaml': `so_hieu: 128/2020/NĐ-CP\nloai: NGHI_DINH\nten: Xử phạt hành chính hải quan\nco_quan: CP\ntinh_trang: CON_HIEU_LUC\nnhanh: [xu-phat]\ntoan_van: raw/128.pdf\n${XM_A}\n`,
  '38-2015-tt-btc.yaml': `so_hieu: 38/2015/TT-BTC\nloai: THONG_TU\nten: Thông tư dẫn >=100 mã HS\nco_quan: BTC\ntinh_trang: CON_HIEU_LUC\ntrich_dan_trong_bieu_thue: 100\nnhanh: [hai-quan/thu-tuc]\ntoan_van: raw/38.pdf\n${XM_A}\n`,
  '39-2018-tt-btc.yaml': `so_hieu: 39/2018/TT-BTC\nloai: THONG_TU\nten: Thông tư dẫn 99 mã HS (dưới ngưỡng)\nco_quan: BTC\ntinh_trang: CON_HIEU_LUC\ntrich_dan_trong_bieu_thue: 99\nnhanh: [hai-quan/thu-tuc]\ntoan_van: raw/39.pdf\n${XM_A}\n`,
  '10-2020-nd-cp.yaml': `so_hieu: 10/2020/NĐ-CP\nloai: NGHI_DINH\nten: Nghị định thuộc nhánh không cốt lõi\nco_quan: CP\ntinh_trang: CON_HIEU_LUC\nnhanh: [bo-may]\ntoan_van: raw/10.pdf\n${XM_A}\n`,
  '11-2020-nd-cp.yaml': `so_hieu: 11/2020/NĐ-CP\nloai: NGHI_DINH\nten: Nghị định chưa có toàn văn\nco_quan: CP\ntinh_trang: CON_HIEU_LUC\nnhanh: [thue/luat-thue]\n${XM_A}\n`,
  '12-2016-nd-cp.yaml': `so_hieu: 12/2016/NĐ-CP\nloai: NGHI_DINH\nten: Nghị định đã hết hiệu lực\nco_quan: CP\ntinh_trang: HET_HIEU_LUC\nnhanh: [thue/luat-thue]\ntoan_van: raw/12.pdf\n${XM_A}\n`,
}, {
  wiki: {
    'sources/08-2015-nd-cp.md': '---\nid: 08-2015-nd-cp\n---\n\nĐã có trang nguồn.\n',
  },
});

try {
  const dmD17 = timDiemMu(napSo(rD17), { today: '2026-11-21', root: rD17 })
    .filter((d) => d.ma === 'WIKI_CHUA_CO_VB_NEN_TANG');

  t('D17 dương tính: phát cho LUAT/NGHI_DINH nhánh cốt lõi (54/2014/QH13, 128/2020/NĐ-CP) và THONG_TU >= 100 mã HS (38/2015/TT-BTC)',
    dmD17.some((d) => d.muc_tieu === '54/2014/QH13' && d.muc === 'Vừa' && d.luong === 'doc-hieu')
    && dmD17.some((d) => d.muc_tieu === '128/2020/NĐ-CP')
    && dmD17.some((d) => d.muc_tieu === '38/2015/TT-BTC'),
    JSON.stringify(dmD17));

  t('D17 âm tính: bỏ qua khi đã có wiki/sources, thiếu toan_van, hết hiệu lực, <100 mã HS (TT), hoặc nhánh không cốt lõi',
    dmD17.length === 3
    && !dmD17.some((d) => ['08/2015/NĐ-CP', '39/2018/TT-BTC', '10/2020/NĐ-CP', '11/2020/NĐ-CP', '12/2016/NĐ-CP'].includes(d.muc_tieu)),
    JSON.stringify(dmD17));
} finally {
  rmSync(rD17, { recursive: true, force: true });
}

// 4. HS_AHTN_CU_DA_ANH_XA (dương tính & âm tính)
const HEAD_DM = 'ma_hs,mo_ta,nhom,phu_luc,loai_tac_dong,muc_rui_ro,dieu_kien,dan_chieu,trang\n';
const rAhtn = soGia({
  '50-2026-tt-bct.yaml': `so_hieu: 50/2026/TT-BCT\nloai: THONG_TU\nten: Danh mục kiểm tra thử\nco_quan: BCT\ntinh_trang: CON_HIEU_LUC\nnhanh: [kiem-tra-chuyen-nganh/bct]\ndanh_muc_hs: {tep: danh-muc/dm.csv, nguon: "https://congbao.chinhphu.vn/x", ngay: "2026-10-04"}\n${XM_A}\n`,
}, {
  danhMuc: {
    'dm.csv': HEAD_DM
      + '22030091,Bia hợp lệ có trong biểu thuế,1,PL1,KIEM_TRA_ATTP,,,,1\n'
      + '30349099,Thuốc lỗi đánh máy AHTN cũ đã ánh xạ,2,PL1,GIAY_PHEP,,,,2\n'
      + '62011100,Áo khoác nam ánh xạ về nhóm 4 số,3,PL1,KIEM_TRA_CHAT_LUONG,,,,3\n'
      + '22029999,Đồ uống chưa có trong mapping,4,PL1,KIEM_TRA_ATTP,,,,4\n'
      + '88887777,Mã có mapping nhưng đích không tồn tại biểu thuế,5,PL1,GIAY_PHEP,,,,5\n',
  },
  extra: {
    'nhu-cau/bieu-thue.json': JSON.stringify({
      nguon: 'test',
      phien_ban: '2026-11-22',
      tong: 3,
      ma: { '22030091': 'Bia', '30049099': 'Thuốc khác', '62012000': 'Áo khoác nam' },
    }),
    'registry/phien-ban-bieu-thue-mapping.yaml': [
      'thong_tin:',
      '  phien_ban_cu: "AHTN 2017"',
      '  phien_ban_moi: "EN2022"',
      'mapping:',
      '  "30349099":',
      '    hs_moi: "30049099"',
      '    loai: "loi_danh_may_3034"',
      '  "62011100":',
      '    hs_moi: "6201"',
      '    loai: "gom_6201"',
      '  "88887777":',
      '    hs_moi: "99998888"',
      '    loai: "don_le"',
    ].join('\n') + '\n',
  },
});

try {
  const dmAhtn = timDiemMu(napSo(rAhtn), { today: '2026-11-22', root: rAhtn, nhuCau: null, hangThat: null, vanBanBieuThue: null });
  const daAnhXa = dmAhtn.filter((d) => d.ma === 'HS_AHTN_CU_DA_ANH_XA');
  const khongTonTai = dmAhtn.filter((d) => d.ma === 'HS_KHONG_TON_TAI');

  t('HS_AHTN_CU_DA_ANH_XA dương tính: mã AHTN cũ đã ánh xạ sang mã/tiền tố hợp lệ → mức Thấp, không trùng HS_KHONG_TON_TAI',
    daAnhXa.length === 2
    && daAnhXa.every((d) => d.muc === 'Thấp' && d.luong === 'danh-muc-hs' && d.muc_tieu === '50/2026/TT-BCT')
    && daAnhXa.some((d) => d.tieuDe.includes('30349099') && d.tieuDe.includes('30049099') && d.tieuDe.includes('loi_danh_may_3034'))
    && daAnhXa.some((d) => d.tieuDe.includes('62011100') && d.tieuDe.includes('6201') && d.tieuDe.includes('gom_6201'))
    && !khongTonTai.some((d) => /30349099|62011100/.test(d.tieuDe)),
    JSON.stringify({ daAnhXa, khongTonTai }));

  t('HS_AHTN_CU_DA_ANH_XA âm tính: mã hợp lệ không báo; mã chưa mapping hoặc đích vắng biểu thuế vẫn báo HS_KHONG_TON_TAI (Vừa)',
    khongTonTai.length === 2
    && khongTonTai.every((d) => d.muc === 'Vừa')
    && khongTonTai.some((d) => d.tieuDe.includes('22029999'))
    && khongTonTai.some((d) => d.tieuDe.includes('88887777'))
    && !dmAhtn.some((d) => ['HS_AHTN_CU_DA_ANH_XA', 'HS_KHONG_TON_TAI'].includes(d.ma) && d.tieuDe.includes('22030091')),
    JSON.stringify({ daAnhXa, khongTonTai }));
} finally {
  rmSync(rAhtn, { recursive: true, force: true });
}

// 5. DOC_HIEU_DIEU_RAC & DOC_HIEU_THIEU_NGHIA_VU (dương tính, âm tính & ngưỡng ≥50%)
const rDh = soGia({
  '07-2023-tt-nhnn.yaml': `so_hieu: 07/2023/TT-NHNN\nloai: THONG_TU\nten: Thông tư NHNN\nco_quan: NHNN\ntinh_trang: CON_HIEU_LUC\nnhanh: [hai-quan/thu-tuc]\n${XM_A}\n`,
  '10-2024-tt-btc.yaml': `so_hieu: 10/2024/TT-BTC\nloai: THONG_TU\nten: Thông tư 1 dòng trống nghĩa vụ\nco_quan: BTC\ntinh_trang: CON_HIEU_LUC\nnhanh: [hai-quan/thu-tuc]\n${XM_A}\n`,
  '11-2024-tt-btc.yaml': `so_hieu: 11/2024/TT-BTC\nloai: THONG_TU\nten: Thông tư dưới ngưỡng 50%\nco_quan: BTC\ntinh_trang: CON_HIEU_LUC\nnhanh: [hai-quan/thu-tuc]\n${XM_A}\n`,
  '12-2024-tt-btc.yaml': `so_hieu: 12/2024/TT-BTC\nloai: THONG_TU\nten: Thông tư chỉ có dòng rác\nco_quan: BTC\ntinh_trang: CON_HIEU_LUC\nnhanh: [hai-quan/thu-tuc]\n${XM_A}\n`,
  '31-2022-tt-btc.yaml': `so_hieu: 31/2022/TT-BTC\nloai: THONG_TU\nten: Danh mục HS\nco_quan: BTC\ntinh_trang: CON_HIEU_LUC\nnhanh: [phan-loai-hs]\n${XM_A}\n`,
}, {
  docHieu: {
    // 2 rác (-, N/A), 1 JSON hỏng, 2 hợp lệ (1 có NV, 1 trống → 1/2 = 50% đạt ngưỡng)
    '07-2023-tt-nhnn-body-ocr.dieu.jsonl': [
      JSON.stringify({ dieu: '-', ten: 'Rác 1', nghia_vu_xnk: [] }),
      '{json hong',
      JSON.stringify({ dieu: 'N/A', ten: 'Rác 2', nghia_vu_xnk: [] }),
      JSON.stringify({ dieu: 'Điều 1', ten: 'Phạm vi', nghia_vu_xnk: ['Khai báo hải quan'] }),
      JSON.stringify({ dieu: 'Điều 2', ten: 'Hiệu lực', nghia_vu_xnk: [] }),
    ].join('\n') + '\n',
    // 1 dòng hợp lệ nhưng nghia_vu_xnk chỉ chứa khoảng trắng → 1/1 = 100%, không rác
    '10-2024-tt-btc.dieu.jsonl': JSON.stringify({ dieu: 'Điều 1', ten: 'Chỉ 1 điều', nghia_vu_xnk: ['   '] }) + '\n',
    // 3 dòng hợp lệ, 1 trống (1/3 = 33% < 50%), 0 rác → không phát cả 2 mã
    '11-2024-tt-btc.dieu.jsonl': [
      JSON.stringify({ dieu: 'Điều 1', ten: 'Đ1', nghia_vu_xnk: ['NV 1'] }),
      JSON.stringify({ dieu: 'Điều 2', ten: 'Đ2', nghia_vu_xnk: ['NV 2'] }),
      JSON.stringify({ dieu: 'Điều 3', ten: 'Đ3', nghia_vu_xnk: [] }),
    ].join('\n') + '\n',
    // 2 rác (rỗng, "—"), 0 hợp lệ → chỉ phát DOC_HIEU_DIEU_RAC, không phát DOC_HIEU_THIEU_NGHIA_VU
    '12-2024-tt-btc.dieu.jsonl': [
      JSON.stringify({ dieu: '', ten: 'Trống', nghia_vu_xnk: [] }),
      JSON.stringify({ dieu: '—', ten: 'Gạch dài', nghia_vu_xnk: [] }),
    ].join('\n') + '\n',
    // Các dòng nhóm/phân nhóm HS (84.53, 8453.10 - ...) trong biểu thuế không tính vào mẫu số DOC_HIEU_THIEU_NGHIA_VU
    'tt-31-2022-cb-549-550.dieu.jsonl': [
      JSON.stringify({ dieu: '84.53', ten: 'Máy thuộc da', nghia_vu_xnk: [] }),
      JSON.stringify({ dieu: '8453.10 - Máy dùng để sơ chế', ten: 'Chi tiết', nghia_vu_xnk: [] }),
    ].join('\n') + '\n',
  },
});

try {
  const dmDh = timDiemMu(napSo(rDh), { today: '2026-11-22', root: rDh, nhuCau: null, hangThat: null, vanBanBieuThue: null });
  const dhRac = dmDh.filter((d) => d.ma === 'DOC_HIEU_DIEU_RAC');
  const dhThieu = dmDh.filter((d) => d.ma === 'DOC_HIEU_THIEU_NGHIA_VU');

  t('DOC_HIEU_DIEU_RAC dương & âm tính: phát đúng cho 07/2023 (2 dòng rác) và 12/2024, bỏ qua tệp sạch 10/2024 và 11/2024',
    dhRac.length === 2
    && dhRac.every((d) => d.muc === 'Thấp' && d.luong === 'doc-hieu')
    && dhRac.some((d) => d.muc_tieu === '07/2023/TT-NHNN' && /có 2 dòng điều rác/.test(d.tieuDe))
    && dhRac.some((d) => d.muc_tieu === '12/2024/TT-BTC' && /có 2 dòng điều rác/.test(d.tieuDe))
    && !dhRac.some((d) => ['10/2024/TT-BTC', '11/2024/TT-BTC'].includes(d.muc_tieu)),
    JSON.stringify(dhRac));

  t('DOC_HIEU_THIEU_NGHIA_VU ngưỡng ≥50% & 1–2 dòng: phát cho 1/2 (50%) và 1/1 (100%), bỏ qua 1/3 (33%), 0/0 và dòng mã HS',
    dhThieu.length === 2
    && dhThieu.every((d) => d.muc === 'Thấp' && d.luong === 'doc-hieu')
    && dhThieu.some((d) => d.muc_tieu === '07/2023/TT-NHNN' && /1\/2 \(50%\)/.test(d.tieuDe))
    && dhThieu.some((d) => d.muc_tieu === '10/2024/TT-BTC' && /1\/1 \(100%\)/.test(d.tieuDe))
    && !dhThieu.some((d) => ['11/2024/TT-BTC', '12/2024/TT-BTC', '31/2022/TT-BTC'].includes(d.muc_tieu)),
    JSON.stringify(dhThieu));
} finally {
  rmSync(rDh, { recursive: true, force: true });
}

// 6. DAN_CHIEU_VB_HET_HIEU_LUC (dương tính & âm tính)
const rDanHet = soGia({
  '69-2018-nd-cp.yaml': `so_hieu: 69/2018/NĐ-CP\nloai: NGHI_DINH\nten: Nghị định đã hết hiệu lực\nco_quan: CP\ntinh_trang: HET_HIEU_LUC\nnhanh: [quan-ly-ngoai-thuong/luat-khung]\n${XM_A}\n`,
  '292-2026-nd-cp.yaml': `so_hieu: 292/2026/NĐ-CP\nloai: NGHI_DINH\nten: Nghị định thay thế 69/2018\nco_quan: CP\ntinh_trang: CON_HIEU_LUC\nnhanh: [quan-ly-ngoai-thuong/luat-khung]\nquan_he:\n  thay_the:\n    - 69/2018/NĐ-CP\n${XM_A}\n`,
  '31-2022-tt-btc.yaml': `so_hieu: 31/2022/TT-BTC\nloai: THONG_TU\nten: Danh mục hàng hóa XNK\nco_quan: BTC\ntinh_trang: CON_HIEU_LUC\nnhanh: [phan-loai-hs]\n${XM_A}\n`,
  '14-2017-qh14.yaml': `so_hieu: 14/2017/QH14\nloai: LUAT\nten: Luật cũ chưa ghi VB thay\nco_quan: QH\ntinh_trang: HET_HIEU_LUC\nnhanh: [kiem-tra-chuyen-nganh/bct]\n${XM_A}\n`,
  '18-2024-tt-bct.yaml': `so_hieu: 18/2024/TT-BCT\nloai: THONG_TU\nten: Thông tư hướng dẫn NĐ đã hết mà chưa nối NĐ mới\nco_quan: BCT\ntinh_trang: CON_HIEU_LUC\nnhanh: [kiem-tra-chuyen-nganh/bct]\nquan_he:\n  huong_dan:\n    - 69/2018/NĐ-CP\n    - 31/2022/TT-BTC\n${XM_A}\n`,
  '20-2022-tt-bct.yaml': `so_hieu: 20/2022/TT-BCT\nloai: THONG_TU\nten: Thông tư dẫn luật hết hiệu lực (chưa có VB thay)\nco_quan: BCT\ntinh_trang: CON_HIEU_LUC\nnhanh: [kiem-tra-chuyen-nganh/bct]\nquan_he:\n  huong_dan:\n    - 14/2017/QH14\n    - 31/2022/TT-BTC\n${XM_A}\n`,
  '21-2024-tt-bct.yaml': `so_hieu: 21/2024/TT-BCT\nloai: THONG_TU\nten: Thông tư đã nối căn cứ mới 292/2026 trong huong_dan\nco_quan: BCT\ntinh_trang: CON_HIEU_LUC\nnhanh: [kiem-tra-chuyen-nganh/bct]\nquan_he:\n  huong_dan:\n    - 69/2018/NĐ-CP\n    - 292/2026/NĐ-CP\n${XM_A}\n`,
  '22-2024-tt-bct.yaml': `so_hieu: 22/2024/TT-BCT\nloai: THONG_TU\nten: Thông tư đã xác nhận chuyển tiếp\nco_quan: BCT\ntinh_trang: CON_HIEU_LUC\nnhanh: [kiem-tra-chuyen-nganh/bct]\nquan_he:\n  huong_dan:\n    - 69/2018/NĐ-CP\n    - 31/2022/TT-BTC\nghi_chu: Tiếp tục áp dụng chuyển tiếp theo Điều 64 Nghị định 292/2026/NĐ-CP.\n${XM_A}\n`,
  '23-2024-tt-bct.yaml': `so_hieu: 23/2024/TT-BCT\nloai: THONG_TU\nten: Thông tư đã gắn chan\nco_quan: BCT\ntinh_trang: CON_HIEU_LUC\nnhanh: [kiem-tra-chuyen-nganh/bct]\nquan_he:\n  huong_dan:\n    - 69/2018/NĐ-CP\n    - 31/2022/TT-BTC\nxac_minh: {muc: NGUON_A, hieu_luc_da_doi_chieu: false, ngay: "2026-10-01", chan: {ma: THIEU_DIEU_THI_HANH_A, ngay: "2026-10-01", viec_tiep: "Chờ kiểm"}}\nnguon: [{url: "https://vanban.chinhphu.vn/x", truy_cap: "2026-10-01"}]\n`,
  '24-2024-tt-bct.yaml': `so_hieu: 24/2024/TT-BCT\nloai: THONG_TU\nten: Thông tư đã hết hiệu lực\nco_quan: BCT\ntinh_trang: HET_HIEU_LUC\nnhanh: [kiem-tra-chuyen-nganh/bct]\nquan_he:\n  huong_dan:\n    - 69/2018/NĐ-CP\n    - 31/2022/TT-BTC\n${XM_A}\n`,
  '25-2024-tt-bct.yaml': `so_hieu: 25/2024/TT-BCT\nloai: THONG_TU\nten: Thông tư mất toàn bộ gốc (HUONG_DAN_MO_COI)\nco_quan: BCT\ntinh_trang: CON_HIEU_LUC\nnhanh: [kiem-tra-chuyen-nganh/bct]\nquan_he:\n  huong_dan:\n    - 69/2018/NĐ-CP\n${XM_A}\n`,
  '99-tb-tchq-2024.yaml': `so_hieu: 99/TB-TCHQ/2024\nloai: THONG_BAO\nten: TB-TCHQ bỏ qua\nco_quan: TCHQ\ntinh_trang: CON_HIEU_LUC\nnhanh: [phan-loai-hs/thong-bao-phan-loai]\nquan_he:\n  huong_dan:\n    - 69/2018/NĐ-CP\n    - 31/2022/TT-BTC\n${XM_A}\n`,
});

try {
  const dmDanHet = timDiemMu(napSo(rDanHet), { today: '2026-11-22', root: rDanHet, nhuCau: null, hangThat: null, vanBanBieuThue: null });
  const danHet = dmDanHet.filter((d) => d.ma === 'DAN_CHIEU_VB_HET_HIEU_LUC');

  t('DAN_CHIEU_VB_HET_HIEU_LUC dương tính: phát mức Vừa (hieu-luc) cho 18/2024 (kèm 292/2026) và 20/2022',
    danHet.length === 2
    && danHet.every((d) => d.muc === 'Vừa' && d.luong === 'hieu-luc')
    && danHet.some((d) => d.muc_tieu === '18/2024/TT-BCT' && d.tieuDe.includes('69/2018/NĐ-CP') && d.viec.includes('292/2026/NĐ-CP'))
    && danHet.some((d) => d.muc_tieu === '20/2022/TT-BCT' && d.tieuDe.includes('14/2017/QH14')),
    JSON.stringify(danHet));

  t('DAN_CHIEU_VB_HET_HIEU_LUC âm tính: bỏ qua khi đã nối VB mới, có ghi chú chuyển tiếp, có chan, HET_HIEU_LUC, TB-TCHQ, hoặc đã báo HUONG_DAN_MO_COI',
    !danHet.some((d) => ['21/2024/TT-BCT', '22/2024/TT-BCT', '23/2024/TT-BCT', '24/2024/TT-BCT', '25/2024/TT-BCT', '99/TB-TCHQ/2024'].includes(d.muc_tieu))
    && dmDanHet.some((d) => d.ma === 'HUONG_DAN_MO_COI' && d.muc_tieu === '25/2024/TT-BCT'),
    JSON.stringify(danHet));
} finally {
  rmSync(rDanHet, { recursive: true, force: true });
}

// 7. CAU_HOI_NGHIEP_VU_CHUA_DAT_A (dương tính & âm tính)
const rQa = soGia({
  '54-2014-qh13.yaml': `so_hieu: 54/2014/QH13\nloai: LUAT\nten: Luật Hải quan\nco_quan: QH\ntinh_trang: CON_HIEU_LUC\nnhanh: [hai-quan/luat-khung]\nnguon: [{url: "https://vanban.chinhphu.vn/54", truy_cap: "2026-10-01"}]\nxac_minh:\n  muc: NGUON_A\n  hieu_luc_da_doi_chieu: true\n  ngay: "2026-10-01"\n  dieu_khoan:\n    - {dieu: 1, noi_dung: "Phạm vi điều chỉnh"}\n`,
  '08-2015-nd-cp.yaml': `so_hieu: 08/2015/NĐ-CP\nloai: NGHI_DINH\nten: Nghị định chưa có điều khoản\nco_quan: CP\ntinh_trang: CON_HIEU_LUC\nnhanh: [hai-quan/thu-tuc]\n${XM_A}\n`,
  '38-2015-tt-btc.yaml': `so_hieu: 38/2015/TT-BTC\nloai: THONG_TU\nten: Thông tư có doc-hieu\nco_quan: BTC\ntinh_trang: CON_HIEU_LUC\nnhanh: [hai-quan/thu-tuc]\n${XM_A}\n`,
  '117-qd-chq.yaml': `so_hieu: 117/QĐ-CHQ\nloai: QUYET_DINH\nten: Quy trình phân loại nguồn B\nco_quan: CHQ\ntinh_trang: CON_HIEU_LUC\nnhanh: [phan-loai-hs/quy-trinh-phan-loai]\nnguon: [{url: "https://luatvietnam.vn/117", truy_cap: "2026-10-01"}]\nxac_minh:\n  muc: NGUON_B\n  hieu_luc_da_doi_chieu: false\n  ngay: "2026-10-01"\n  dieu_khoan:\n    - {dieu: 1, noi_dung: "Quy trình"}\n`,
  '14-2015-tt-btc.yaml': `so_hieu: 14/2015/TT-BTC\nloai: THONG_TU\nten: Thông tư đã hết hiệu lực\nco_quan: BTC\ntinh_trang: HET_HIEU_LUC\nnhanh: [phan-loai-hs/quy-trinh-phan-loai]\n${XM_A}\n`,
}, {
  wiki: {
    'concepts/ok.md': '---\nid: ok\n---\n\nTheo 54/2014/QH13 và 38/2015/TT-BTC.\n',
    'concepts/loi-thoi.md': '---\nid: loi-thoi\n---\n\nÁp dụng 14/2015/TT-BTC khi phân loại.\n',
  },
  docHieu: {
    '38-2015-tt-btc.dieu.jsonl': JSON.stringify({ dieu: 'Điều 1', ten: 'Phạm vi', nghia_vu_xnk: ['Khai hải quan'] }) + '\n',
  },
  extra: {
    'eval/cau-hoi-nghiep-vu.yaml': [
      'phien_ban: "2026-11-22"',
      'tong_so_cau: 6',
      'cau_hoi:',
      '  - id: CH-OK',
      '    nhanh: hai-quan/luat-khung',
      '    cau_hoi: Câu đạt đủ 3 tiêu chí qua dieu_khoan',
      '    van_ban_bat_buoc: [54/2014/QH13]',
      '    trang_wiki: [concepts/ok]',
      '  - id: CH-OK-DH',
      '    nhanh: hai-quan/thu-tuc',
      '    cau_hoi: Câu đạt đủ 3 tiêu chí qua doc-hieu',
      '    van_ban_bat_buoc: [38/2015/TT-BTC]',
      '    trang_wiki: [concepts/ok]',
      '  - id: CH-FAIL-A',
      '    nhanh: phan-loai-hs/quy-trinh-phan-loai',
      '    cau_hoi: Câu thiếu NGUON_A cho 117/QĐ-CHQ',
      '    van_ban_bat_buoc: [54/2014/QH13, 117/QĐ-CHQ]',
      '    trang_wiki: [concepts/ok]',
      '  - id: CH-FAIL-B',
      '    nhanh: hai-quan/luat-khung',
      '    cau_hoi: Câu thiếu trang wiki',
      '    van_ban_bat_buoc: [54/2014/QH13]',
      '    trang_wiki: [concepts/chua-co]',
      '  - id: CH-FAIL-B-OLD',
      '    nhanh: phan-loai-hs/quy-trinh-phan-loai',
      '    cau_hoi: Câu dẫn trang wiki lỗi thời',
      '    van_ban_bat_buoc: [54/2014/QH13]',
      '    van_ban_het_hieu_luc_can_tranh: [14/2015/TT-BTC]',
      '    trang_wiki: [concepts/loi-thoi]',
      '  - id: CH-FAIL-C',
      '    nhanh: hai-quan/thu-tuc',
      '    cau_hoi: Câu thiếu điều khoản và doc-hieu',
      '    van_ban_bat_buoc: [08/2015/NĐ-CP]',
      '    trang_wiki: [concepts/ok]',
    ].join('\n') + '\n',
  },
});

try {
  const soQa = napSo(rQa);
  const dmQa = timDiemMu(soQa, { today: '2026-11-22', root: rQa, nhuCau: null, hangThat: null, vanBanBieuThue: null });
  const qaHits = dmQa.filter((d) => d.ma === 'CAU_HOI_NGHIEP_VU_CHUA_DAT_A');

  t('CAU_HOI_NGHIEP_VU_CHUA_DAT_A dương tính: bắt đủ thiếu (a) 117/QĐ-CHQ, thiếu (b) wiki vắng/lỗi thời, thiếu (c) điều khoản',
    qaHits.length === 4
    && qaHits.every((d) => d.muc === 'Vừa' && d.luong === 'truy-vet-nguon')
    && qaHits.some((d) => d.muc_tieu === 'CH-FAIL-A' && /tiêu chí \(a\)/.test(d.tieuDe) && d.tieuDe.includes('117/QĐ-CHQ'))
    && qaHits.some((d) => d.muc_tieu === 'CH-FAIL-B' && /tiêu chí \(b\)/.test(d.tieuDe) && d.tieuDe.includes('concepts/chua-co'))
    && qaHits.some((d) => d.muc_tieu === 'CH-FAIL-B-OLD' && /tiêu chí \(b\)/.test(d.tieuDe))
    && qaHits.some((d) => d.muc_tieu === 'CH-FAIL-C' && /tiêu chí \(c\)/.test(d.tieuDe)),
    JSON.stringify(qaHits));

  t('CAU_HOI_NGHIEP_VU_CHUA_DAT_A âm tính: bỏ qua câu đạt đủ 3 tiêu chí (dieu_khoan & doc-hieu)',
    !qaHits.some((d) => ['CH-OK', 'CH-OK-DH'].includes(d.muc_tieu)),
    JSON.stringify(qaHits));

  const dmQaSkip = timDiemMu(soQa, { today: '2026-11-22', root: rQa, nhuCau: null, hangThat: null, vanBanBieuThue: null, boQuaEvalQa: true });
  t('CAU_HOI_NGHIEP_VU_CHUA_DAT_A tôn trọng opts.boQuaEvalQa = true',
    !dmQaSkip.some((d) => d.ma === 'CAU_HOI_NGHIEP_VU_CHUA_DAT_A'));
} finally {
  rmSync(rQa, { recursive: true, force: true });
}

// 8. Chạy timDiemMu(napSo()) trên kho thật (chỉ trong RAM, không ghi dist/ hay bao-cao/)
const soThat = napSo();
const dmThat = timDiemMu(soThat);
const mdThat = veMarkdown(dmThat);

const demTheoMa = new Map();
for (const d of dmThat) {
  const cur = demTheoMa.get(d.ma) || { ma: d.ma, muc: d.muc, luong: d.luong, n: 0 };
  cur.n += 1;
  demTheoMa.set(d.ma, cur);
}

const tbSet = new Set(soThat.vanBan.filter(laTbTchq).map((d) => d.so_hieu));
t('kho thật: CO_QUAN_DA_SAP_NHAP, KHONG_NGUON_A, HIEU_LUC_CHUA_DOI_CHIEU không còn lẫn TB-TCHQ',
  !dmThat.some((d) => ['CO_QUAN_DA_SAP_NHAP', 'KHONG_NGUON_A', 'HIEU_LUC_CHUA_DOI_CHIEU'].includes(d.ma) && tbSet.has(d.muc_tieu)));

const nKhongTonTaiThat = demTheoMa.get('HS_KHONG_TON_TAI')?.n || 0;
const nAnhXaThat = demTheoMa.get('HS_AHTN_CU_DA_ANH_XA')?.n || 0;
const nDocHieuRacThat = demTheoMa.get('DOC_HIEU_DIEU_RAC')?.n || 0;
const nDocHieuThieuThat = demTheoMa.get('DOC_HIEU_THIEU_NGHIA_VU')?.n || 0;

t('kho thật: HS_KHONG_TON_TAI < 100 (≥ 0) và HS_AHTN_CU_DA_ANH_XA > 100 (mức Thấp)',
  nKhongTonTaiThat >= 0 && nKhongTonTaiThat < 100
  && nAnhXaThat > 100
  && dmThat.filter((d) => d.ma === 'HS_AHTN_CU_DA_ANH_XA').every((d) => d.muc === 'Thấp' && d.luong === 'danh-muc-hs'),
  JSON.stringify({ HS_KHONG_TON_TAI: nKhongTonTaiThat, HS_AHTN_CU_DA_ANH_XA: nAnhXaThat }));

t('kho thật: kiểm tra DOC_HIEU_DIEU_RAC (= 0) và DOC_HIEU_THIEU_NGHIA_VU (= 0) trên data/doc-hieu/',
  nDocHieuRacThat === 0 && nDocHieuThieuThat === 0,
  JSON.stringify({ DOC_HIEU_DIEU_RAC: nDocHieuRacThat, DOC_HIEU_THIEU_NGHIA_VU: nDocHieuThieuThat }));

t('kho thật: TEN_MA dịch đủ 9 mã mới (4 mã Wave trước + 3 mã Wave 8 + 2 mã Issue #7) sang tiếng Việt trong veMarkdown()',
  [
    'TB_TCHQ_KHONG_NGUON_A', 'TB_TCHQ_CHUA_DOI_CHIEU', 'WIKI_DAN_VB_HET_HIEU_LUC', 'WIKI_CHUA_CO_VB_NEN_TANG',
    'HS_AHTN_CU_DA_ANH_XA', 'DOC_HIEU_DIEU_RAC', 'DOC_HIEU_THIEU_NGHIA_VU',
    'DAN_CHIEU_VB_HET_HIEU_LUC', 'CAU_HOI_NGHIEP_VU_CHUA_DAT_A',
  ].every((ma) => !mdThat.includes(`| ${ma} |`) && !mdThat.includes(`## ${ma} (`)));

const qaThat = dmThat.filter((d) => d.ma === 'CAU_HOI_NGHIEP_VU_CHUA_DAT_A');
const danHetThat = dmThat.filter((d) => d.ma === 'DAN_CHIEU_VB_HET_HIEU_LUC');
t('kho thật: CAU_HOI_NGHIEP_VU_CHUA_DAT_A khớp CH-08 (117/QĐ-CHQ) và CH-21 (2123/QĐ-CHQ)',
  qaThat.some((d) => d.muc_tieu === 'CH-08' && d.tieuDe.includes('117/QĐ-CHQ') && d.muc === 'Vừa' && d.luong === 'truy-vet-nguon')
  && qaThat.some((d) => d.muc_tieu === 'CH-21' && d.tieuDe.includes('2123/QĐ-CHQ') && d.muc === 'Vừa' && d.luong === 'truy-vet-nguon'),
  JSON.stringify(qaThat));

t('kho thật: DAN_CHIEU_VB_HET_HIEU_LUC mọi mục đều mức Vừa và luồng hieu-luc',
  danHetThat.length >= 0 && danHetThat.every((d) => d.muc === 'Vừa' && d.luong === 'hieu-luc'),
  JSON.stringify(danHetThat));

console.log('\n--- Tóm tắt điểm mù trên kho thật ---');
for (const r of [...demTheoMa.values()].sort((a, b) => b.n - a.n)) {
  console.log(`  ${r.ma.padEnd(32)} | ${r.muc.padEnd(4)} | ${String(r.n).padStart(5)} | ${r.luong}`);
}
const d16That = dmThat.filter((d) => d.ma === 'WIKI_DAN_VB_HET_HIEU_LUC');
console.log(`\n--- Chi tiết WIKI_DAN_VB_HET_HIEU_LUC trên kho thật (${d16That.length}) ---`);
for (const d of d16That) {
  console.log(`  - ${d.tieuDe}`);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
