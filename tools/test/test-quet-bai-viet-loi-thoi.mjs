// Bộ kiểm thử Q2-3 / Q2-Đ4: quét bài viết SEO / HTML / JSON dẫn văn bản hết hiệu lực quá 7 ngày.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT, napSo } from '../lib/registry.mjs';
import {
  CHUAN_QUET_BAI_VIET,
  dinhDangMarkdownQuetBaiViet,
  docBaiVietTuJson,
  docBaiVietTuThuMuc,
  quetBaiVietLoiThoi,
} from '../lib/quet-bai-viet-loi-thoi.mjs';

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

const mockReg = {
  van_ban: [
    {
      so_hieu: '128/2020/NĐ-CP',
      loai: 'NGHI_DINH',
      tinh_trang: 'HET_HIEU_LUC',
      het_hieu_luc_tu: '2026-07-01',
      quan_he_nguoc: { bi_thay_the_boi: [{ tu: '169/2026/NĐ-CP' }] },
    },
    {
      so_hieu: '11/2018/TT-BTTTT',
      loai: 'THONG_TU',
      tinh_trang: 'HET_HIEU_LUC',
      het_hieu_luc_tu: '2027-01-01',
      quan_he_nguoc: { bi_thay_the_boi: [{ tu: '63/2026/TT-BKHCN' }] },
    },
    {
      so_hieu: '169/2026/NĐ-CP',
      loai: 'NGHI_DINH',
      tinh_trang: 'CON_HIEU_LUC',
      hieu_luc_tu: '2026-07-01',
    },
    {
      so_hieu: '2488/TB-TCHQ',
      loai: 'THONG_BAO',
      tinh_trang: 'HET_HIEU_LUC',
      het_hieu_luc_tu: '2025-01-01',
    },
  ],
};

try {
  // 1. JSON WordPress / content-factory: 1 bài vi phạm SLA > 7 ngày, 1 bài trong hạn 3 ngày, 1 bài đã nhắc 169/2026, 1 bài ngữ cảnh lịch sử
  const posts = docBaiVietTuJson([
    {
      id: 101,
      title: 'Hướng dẫn mức phạt khai sai mã HS hiện nay',
      url: 'https://thutucxuatnhapkhau.com/xu-phat-hai-quan',
      content: '<p>Theo Nghị định 128/2020/NĐ-CP mức phạt khai sai là 10% đến 20%.</p>',
    },
    {
      id: 102,
      title: 'Thủ tục nhập máy chủ cũ 2027',
      url: 'https://thutucxuatnhapkhau.com/may-chu-cu',
      content: '<p>Hiện hành áp dụng Thông tư 11/2018/TT-BTTTT để đối chiếu máy đã qua sử dụng.</p>',
    },
    {
      id: 103,
      title: 'Cập nhật xử phạt hải quan theo Nghị định 169/2026/NĐ-CP',
      url: 'https://thutucxuatnhapkhau.com/169-2026',
      content: '<p>Từ 01/07/2026, 169/2026/NĐ-CP thay thế 128/2020/NĐ-CP về xử phạt vi phạm hành chính.</p>',
    },
    {
      id: 104,
      title: 'Tóm tắt lịch sử xử phạt',
      url: 'https://thutucxuatnhapkhau.com/lich-su',
      content: '<p>Nghị định 128/2020/NĐ-CP đã hết hiệu lực và bị bãi bỏ toàn bộ, kèm tiền lệ 2488/TB-TCHQ.</p>',
    },
  ]);

  const kq1 = quetBaiVietLoiThoi({ baiViet: posts, registryJson: mockReg, homNayNgay: '2027-01-04', hanNgay: 7 });
  const bai101 = kq1.ket_qua.find((x) => x.id === '101');
  const bai102 = kq1.ket_qua.find((x) => x.id === '102');

  t('1. Bắt bài SEO lỗi thời quá hạn > 7 ngày (CHUA_CAP_NHAT_LUAT + VI_PHAM_SLA_7_NGAY) và bài trong hạn 3 ngày (CAN_CAP_NHAT_TRONG_HAN)',
    kq1.chuan_quet === CHUAN_QUET_BAI_VIET
    && kq1.tong_bai_quet === 4
    && kq1.tong_bai_can_cap_nhat === 2
    && kq1.tong_bai_vi_pham_sla === 1
    && kq1.dat_sla_7_ngay === false
    && bai101?.vi_pham_sla_7_ngay === true
    && bai101?.van_ban_loi_thoi[0]?.goi_y_thay_the.includes('169/2026/NĐ-CP')
    && bai102?.vi_pham_sla_7_ngay === false
    && bai102?.muc_canh_bao === 'CAN_CAP_NHAT_TRONG_HAN');

  // 2. Quét thư mục Markdown & HTML bằng CLI --strict-sla
  const tmpDir = makeTmp('q2-bai-viet-');
  writeFileSync(join(tmpDir, 'bai-sach.md'), '---\ntitle: Bài sạch\n---\nÁp dụng 169/2026/NĐ-CP (thay thế 128/2020/NĐ-CP).\n');
  writeFileSync(join(tmpDir, 'bai-loi.html'), '<html><title>Bài HTML lỗi</title><body><p>Áp dụng 11/2018/TT-BTTTT.</p></body></html>');
  const fromDir = docBaiVietTuThuMuc(tmpDir);
  const kqDir = quetBaiVietLoiThoi({ baiViet: fromDir, registryJson: mockReg, homNayNgay: '2027-01-15', hanNgay: 7 });
  t('2. docBaiVietTuThuMuc đọc chuẩn .md + .html, quét phát hiện đúng bài vi phạm SLA',
    fromDir.length === 2
    && kqDir.tong_bai_vi_pham_sla === 1
    && kqDir.ket_qua[0].duong_dan === 'bai-loi.html'
    && dinhDangMarkdownQuetBaiViet(kqDir).includes('CHUA_CAP_NHAT_LUAT'));

  // 3. Quét thật thư mục `wiki/summary` & `wiki/concepts` trên kho tại ngày hôm nay 2026-12-13
  const so = napSo(ROOT);
  const wikiBai = [
    ...docBaiVietTuThuMuc(join(ROOT, 'wiki', 'summary')),
    ...docBaiVietTuThuMuc(join(ROOT, 'wiki', 'concepts')),
  ];
  const kqKho = quetBaiVietLoiThoi({
    baiViet: wikiBai,
    registryJson: { van_ban: so.vanBan },
    homNayNgay: '2026-12-13',
    hanNgay: 7,
  });
  const cliReal = JSON.parse(
    execFileSync('node', [join(ROOT, 'tools', 'quet-bai-viet-loi-thoi.mjs'), '--thu-muc', join(ROOT, 'wiki', 'summary'), '--hom-nay', '2026-12-13', '--strict-sla', '--json'], { cwd: ROOT, encoding: 'utf8' }),
  );
  t('3. Quét thật wiki/summary + wiki/concepts (2026-12-13): 0 bài vi phạm SLA 7 ngày (dat_sla_7_ngay=true)',
    kqKho.tong_bai_quet >= 10 && kqKho.dat_sla_7_ngay === true && cliReal.dat_sla_7_ngay === true);
} finally {
  for (const d of tmpDirs) {
    try { rmSync(d, { recursive: true, force: true }); } catch {}
  }
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
