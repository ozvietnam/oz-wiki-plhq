#!/usr/bin/env node
// Thông báo phân loại / xác định trước mã số (TB-TCHQ, TB-CHQ) ĐÃ vào sổ đăng ký nhưng CHƯA có trong kho
// tiền lệ của hs-code-api (data/precedents.json). Khớp theo SỐ + CƠ QUAN + NĂM — số thông báo đánh lại
// theo từng năm nên khớp riêng số sẽ nhầm văn bản khác năm.
//
//   node tools/doi-chieu-so-voi-kho-tien-le.mjs --kho <hs-code-api>/data/precedents.json [--ra <file.json>]
//
// Đầu ra (mặc định data/customs/lo/thieu-so-voi-kho-tien-le.json) là danh sách đầu vào cho
//   node tools/dong-goi-lo-tb-tchq.mjs --vao-noi-dung … --danh-sach <file.json>
// Chỉ ĐỌC kho của hs-code-api; không tải gì, không ghi gì ngoài tệp --ra.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import yaml from 'js-yaml';
import { docArg } from './lib/tb-tchq.mjs';
import { khoaThongBao, khoaTrongKhoTienLe, maTrongSo, urlPdfTrongSo } from './lib/lo-noi-dung-tb.mjs';

const ROOT = resolve(dirname(new URL(import.meta.url).pathname), '..');

/** Dựng danh sách thiếu. Mọi đường dẫn truyền vào để test chạy trên thư mục tạm. */
export function danhSachThieu({ thuMucSo, kho, goc = ROOT, thuMucNoiDung = join(goc, 'data/customs/processed/tb-noi-dung') }) {
  const co = khoaTrongKhoTienLe(kho);
  // cùng số + cơ quan nhưng khác năm trong kho — để người soát biết đây là văn bản KHÁC, không phải trùng
  const namTheoSo = new Map();
  for (const k of co) { const [so, cq, nam] = k.split('|'); const kk = `${so}|${cq}`; namTheoSo.set(kk, [...(namTheoSo.get(kk) || []), nam]); }
  const thieu = [];
  let tong = 0;
  for (const f of readdirSync(thuMucSo).filter((x) => /-tb-t?chq-\d{4}\.yaml$/.test(x)).sort()) {
    let vb;
    try { vb = yaml.load(readFileSync(join(thuMucSo, f), 'utf8'), { schema: yaml.CORE_SCHEMA }); } catch { continue; }
    if (!vb || vb.loai !== 'THONG_BAO') continue;
    const k = khoaThongBao(vb.so_hieu, vb.ngay_ban_hanh);
    if (!k || !k.nam) continue;
    tong += 1;
    if (co.has(k.khoa)) continue;
    const slug = f.replace(/\.yaml$/, '');
    const toanVan = typeof vb.toan_van === 'string' ? vb.toan_van : null;
    thieu.push({
      slug,
      so_hieu: vb.so_hieu,
      ngay_ban_hanh: vb.ngay_ban_hanh || null,
      loai_phan_loai: vb.loai_phan_loai || null,
      muc_xac_minh: vb.xac_minh?.muc || null,
      ma_trong_so: maTrongSo(vb),
      pdf: toanVan && /\.pdf$/i.test(toanVan) && existsSync(join(goc, toanVan)) ? toanVan : null,
      url_pdf: urlPdfTrongSo(vb),
      co_noi_dung: existsSync(join(thuMucNoiDung, `${slug}.json`)),
      nam_khac_trong_kho: (namTheoSo.get(`${k.so}|${k.cq}`) || []).sort(),
    });
  }
  return { tong_thong_bao_trong_so: tong, thieu };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { gia } = docArg(process.argv.slice(2));
  if (!gia.kho || gia.kho === true) {
    console.error('Cách dùng: node tools/doi-chieu-so-voi-kho-tien-le.mjs --kho <hs-code-api>/data/precedents.json [--ra <file.json>]');
    process.exit(2);
  }
  const kho = JSON.parse(readFileSync(resolve(gia.kho), 'utf8'));
  const kq = danhSachThieu({ thuMucSo: join(ROOT, 'registry/van-ban'), kho });
  const ra = resolve(gia.ra && gia.ra !== true ? gia.ra : join(ROOT, 'data/customs/lo/thieu-so-voi-kho-tien-le.json'));
  mkdirSync(dirname(ra), { recursive: true });
  const dem = (f) => kq.thieu.filter(f).length;
  const tep = {
    kind: 'so-dang-ky.tb-tchq.thieu-so-voi-kho-tien-le',
    ngay: new Date().toISOString().slice(0, 10),
    cach_khop: 'số + cơ quan (TCHQ|CHQ) + năm',
    tong_thong_bao_trong_so: kq.tong_thong_bao_trong_so,
    thieu: kq.thieu.length,
    co_pdf_trong_kho: dem((x) => x.pdf),
    so_ghi_ma_ket_luan: dem((x) => x.ma_trong_so.length),
    da_co_noi_dung: dem((x) => x.co_noi_dung),
    danh_sach: kq.thieu,
  };
  writeFileSync(ra, `${JSON.stringify(tep, null, 1)}\n`);
  console.log(`Sổ: ${tep.tong_thong_bao_trong_so} thông báo TB-TCHQ/TB-CHQ · thiếu trong kho tiền lệ: ${tep.thieu} (có PDF: ${tep.co_pdf_trong_kho}, sổ ghi mã: ${tep.so_ghi_ma_ket_luan}, đã có tb-noi-dung: ${tep.da_co_noi_dung}) → ${ra}`);
}
