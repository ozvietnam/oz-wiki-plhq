// Phần đọc/ghi tệp của `node tools/dong-goi-lo-tb-tchq.mjs --vao-noi-dung …` (luật xét từng thông báo nằm ở
// ./lo-noi-dung-tb.mjs để test được bằng dữ liệu dựng tay).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import yaml from 'js-yaml';
import { coDauHieuCaNhan, lamSachQuyenRiengTu } from './tb-tchq.mjs';
import {
  LY_DO_GIU, dongGoiTuNoiDung, khoaThongBao, khoaTrongKhoTienLe, napDanhMuc, thuMucBieuThueMoiNhat,
} from './lo-noi-dung-tb.mjs';

const ROOT = resolve(dirname(new URL(import.meta.url).pathname), '..', '..');
const CHI_TIET_LA_TIEU_DE = new Set(['khong_phai_tb_phan_loai', 'chua_co_pdf', 'chua_trich', 'so_chua_ghi_ma', 'loai_tb_khong_ro']);
const docJson = (tep) => JSON.parse(readFileSync(tep, 'utf8'));

export function chayDongGoiNoiDung(gia) {
  const can = (ten) => { if (!gia[ten] || gia[ten] === true) throw new Error(`thiếu --${ten}`); return String(gia[ten]); };
  const thuMucNoiDung = resolve(gia['vao-noi-dung'] === true ? join(ROOT, 'data/customs/processed/tb-noi-dung') : gia['vao-noi-dung']);
  const tepDanhSach = resolve(can('danh-sach'));
  const hsApi = resolve(can('hs-code-api'));
  const RA = resolve(can('ra'));
  const BAO_CAO = resolve(can('bao-cao'));
  const thuMucSo = join(ROOT, 'registry/van-ban');

  const thuMucBT = thuMucBieuThueMoiNhat(hsApi);
  if (!thuMucBT) throw new Error(`không thấy data/bieu-thue/<phiên bản>/ trong ${hsApi}`);
  const danhMuc = napDanhMuc(thuMucBT);
  const maBieuThue = new Set(Object.keys(docJson(join(hsApi, 'data/tax.json'))));
  const khoaKho = khoaTrongKhoTienLe(docJson(join(hsApi, 'data/precedents.json')));

  // Bộ lọc riêng tư của bên nhận: dùng đúng tệp của họ để luật không lệch theo thời gian.
  const tepLoc = join(hsApi, 'lib/privacy-filter.js');
  if (!existsSync(tepLoc)) throw new Error(`không thấy ${tepLoc}`);
  const { scanObject } = createRequire(import.meta.url)(tepLoc);
  const boLocBenNhan = (banGhi) => scanObject({ records: [banGhi] }).filter((h) => h.hard)
    .map((h) => ({ ...h, path: h.path.replace(/^records\[0\]\./, '') }));

  const ds = docJson(tepDanhSach);
  const muc = (Array.isArray(ds) ? ds : ds.danh_sach).map((x) => (typeof x === 'string' ? { slug: x } : x));
  const danhSach = [];
  for (const m of muc) {
    const tepSo = join(thuMucSo, `${m.slug}.yaml`);
    if (!existsSync(tepSo)) continue;
    const vb = yaml.load(readFileSync(tepSo, 'utf8'), { schema: yaml.CORE_SCHEMA });
    const tepNd = join(thuMucNoiDung, `${m.slug}.json`);
    const toanVan = typeof vb.toan_van === 'string' && /\.pdf$/i.test(vb.toan_van) && existsSync(join(ROOT, vb.toan_van));
    danhSach.push({ slug: m.slug, vb, noiDung: existsSync(tepNd) ? docJson(tepNd) : null, coPdf: !!toanVan });
  }
  // thứ tự ổn định: năm rồi số
  const thuTu = (x) => { const k = khoaThongBao(x.vb.so_hieu, x.vb.ngay_ban_hanh); return [Number(k?.nam || 0), Number(k?.so || 0)]; };
  danhSach.sort((a, b) => { const [na, sa] = thuTu(a); const [nb, sb] = thuTu(b); return na - nb || sa - sb || a.slug.localeCompare(b.slug); });

  const ngayNop = gia.ngay && gia.ngay !== true ? String(gia.ngay) : new Date().toISOString().slice(0, 10);
  const { lo, xuTay, vao } = dongGoiTuNoiDung({
    danhSach, danhMuc, maBieuThue, khoaKho, coDauHieuCaNhan, boLocBenNhan,
    contributor: { name: 'oz-wiki-customs-gov', github: 'ozvietnam' },
    ngayNop,
    ghiChu: (n, tong) => `Lô customs.gov.vn — ${n}/${tong} thông báo phân loại / xác định trước mã số đã vào sổ đăng ký oz-wiki-plhq mà kho tiền lệ chưa có (khớp số + năm). `
      + 'Nguồn: PDF gốc trên files.customs.gov.vn (source.url); phần lớn là ảnh scan nên chữ đọc bằng OCR. Mỗi bản ghi chỉ vào lô khi hai lần đọc độc lập khớp nhau: '
      + '(1) sổ đăng ký (đã đối chiếu PDF bậc A, có SHA-256 tệp) và (2) máy đọc PDF — cùng một mã 8 số. '
      + `description lấy từ tên hàng trong sổ đăng ký (đã bỏ nhà sản xuất), có kiểm phải nằm trong chữ đọc từ PDF. reasonVi/evidence.ketLuan là chuỗi “thuộc nhóm … phân nhóm … mã số …” của thông báo: từng đoạn đọc từ PDF được đối chiếu với Danh mục hàng hóa XNK (biểu thuế ${danhMuc.phienBan} của hs-code-api) và ghi theo chữ của Danh mục — đoạn nào không khớp thì cả bản ghi bị giữ lại, không sửa tay. `
      + 'issuedDate theo sổ đăng ký. Không suy girRule/confusedWith. Đóng gói bằng tools/dong-goi-lo-tb-tchq.mjs --vao-noi-dung (oz-wiki-plhq).',
  });
  if (lo.note.length > 2000) throw new Error('note dài hơn 2000 ký tự');
  if (lo.records.length > 500) throw new Error(`lô ${lo.records.length} bản ghi > 500 (bên nhận giới hạn) — chia --danh-sach thành nhiều gói`);

  mkdirSync(dirname(RA), { recursive: true });
  mkdirSync(dirname(BAO_CAO), { recursive: true });
  if (lo.records.length) writeFileSync(RA, `${JSON.stringify(lo, null, 1)}\n`);

  const theoLyDo = new Map();
  for (const x of xuTay) theoLyDo.set(x.giu, [...(theoLyDo.get(x.giu) || []), x]);
  const thuTuLyDo = Object.keys(LY_DO_GIU).filter((k) => theoLyDo.has(k));
  const tuongDoi = (p) => (p.startsWith(`${ROOT}/`) ? p.slice(ROOT.length + 1) : p);
  const sach = (s) => lamSachQuyenRiengTu(String(s || '')).replace(/##[A-Z]+##/g, '…').replace(/\s+/g, ' ').trim();
  const bc = [
    '# Báo cáo đóng gói lô TB-TCHQ / TB-CHQ từ PDF gốc customs.gov.vn → hs-code-api',
    '',
    `- Danh sách vào: \`${tuongDoi(tepDanhSach)}\` — ${danhSach.length} thông báo có trong sổ đăng ký, kho tiền lệ chưa có (khớp số + năm)`,
    `- Nội dung đã trích: \`${tuongDoi(thuMucNoiDung)}/<slug>.json\` (tools/trich-noi-dung-tb.mjs)`,
    `- Danh mục đối chiếu: biểu thuế \`${danhMuc.phienBan}\` của hs-code-api`,
    `- Ra: \`${tuongDoi(RA)}\` — **${lo.records.length} bản ghi vào lô**`,
    `- Cần xử tay: **${xuTay.length}**`,
    '',
    '## Giữ lại theo lý do',
    '',
    '| Số | Lý do |',
    '|---:|---|',
    ...thuTuLyDo.map((k) => `| ${theoLyDo.get(k).length} | ${LY_DO_GIU[k]} |`),
    '',
    '## Vào lô',
    '',
    ...vao.map((x, i) => `- ${x.so_hieu} → ${x.hsCode} — ${lo.records[i].description.slice(0, 80)}${lo.records[i].description.length > 80 ? '…' : ''} (chuỗi kết luận giống Danh mục ${x.doGiong})`),
    '',
    '## Cần xử tay',
    '',
    'Mỗi mục: mở PDF gốc, đọc toàn văn, sửa ở NGUỒN (sổ đăng ký / tải lại PDF / sửa tool) rồi chạy lại — không sửa tay tệp lô.',
    ...thuTuLyDo.flatMap((k) => [
      '',
      `### ${LY_DO_GIU[k]} (${theoLyDo.get(k).length})`,
      '',
      // tiêu đề trong sổ đôi khi có "của Công ty …" → lọc; các lý do khác là chữ do tool sinh, giữ nguyên
      ...theoLyDo.get(k).map((x) => `- ${x.so_hieu}${x.chiTiet ? ` — ${CHI_TIET_LA_TIEU_DE.has(k) ? sach(x.chiTiet) : x.chiTiet}` : ''}`),
    ]),
    '',
    '## Bước tiếp',
    '',
    '1. Chép tệp lô vào `data/community/tb-tchq/` của hs-code-api → `node scripts/validate-community.mjs` (0 lỗi).',
    '2. `node scripts/merge-community.mjs` → `node scripts/sync-doc-counts.mjs` → `node scripts/test-merge-community.mjs`.',
    '3. Xử dần danh sách trên theo docs/luong-tb-tchq.md.',
    '',
  ].join('\n');
  writeFileSync(BAO_CAO, bc);

  console.log(`Lô: ${lo.records.length}/${danhSach.length} vào → ${lo.records.length ? RA : '(không ghi tệp lô rỗng)'}`);
  console.log(`Cần xử tay: ${xuTay.length} → ${BAO_CAO}`);
  for (const k of thuTuLyDo) console.log(`  ${theoLyDo.get(k).length}× ${LY_DO_GIU[k]}`);
  return { lo, xuTay, vao };
}
