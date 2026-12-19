#!/usr/bin/env node
// Thu hoạch & chuẩn hóa kết quả soát chéo 16g (`tools/soat-nghi-dinh-va-tac-dong-gpu.mjs`, vd. lô #141):
// - Lọc các dòng thật đã xong (`!la_bay && status === 'xong' && co_bang_chung_khop_byte === true`)
// - Chuẩn hóa các chuỗi enum cũ bị ghép `|` (`loai_tac_dong`, `chu_the_ap_dung`) về đúng 1 giá trị đơn
// - Tách cạnh `sua_doi` / `bai_bo` / `thay_the` liên văn bản và đối chiếu lỗ hổng `norm-graph`
//
//   node tools/thu-hoach-soat-16g.mjs --ket-qua <ket-qua.jsonl> [--out <bao-cao.json>] [--json] [--chi-sua-doi]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { dungDieuKhoan } from './lib/dieu-khoan-dist.mjs';
import { napSo, khoa, ROOT } from './lib/registry.mjs';
import { taoBoChiMucDoThiQuyPham } from './lib/adapters/norm-graph-sqlite-adapter.mjs';

const LOAI_HOP_LE = new Set([
  'TAC_DONG',
  'KHONG_PHAT',
  'KHONG_HOP_LE',
  'SUA_DOI',
  'BO_SUNG',
  'BAI_BO',
  'THAY_THE',
  'KIEM_TB',
]);

const CHU_THE_HOP_LE = new Set([
  'DOANH_NGHIEP',
  'CA_NHAN',
  'HO_KINH_DOANH',
  'CO_QUAN_HAI_QUAN',
  'KHONG_XAC_DINH',
]);

/**
 * Chuẩn hóa `loai_tac_dong` về đúng 1 nhãn đơn sạch, loại bỏ mọi chuỗi ghép `|` từ bản prompt cũ.
 */
export function chuanHoaLoaiTacDong16g(rawLoai, kq = {}, loaiMuc = 'tac_dong', trichNguyenVan = '') {
  const raw = String(rawLoai || '').trim().toUpperCase();
  if (raw && !raw.includes('|') && LOAI_HOP_LE.has(raw)) return raw;

  const text = String(trichNguyenVan || '').toLowerCase();
  if (loaiMuc === 'tb_noi_dung') return 'KIEM_TB';
  if (kq.vi_pham_hs_api) return 'KHONG_HOP_LE';

  if (loaiMuc === 'sua_doi') {
    if (/bãi\s*bỏ|hết\s*hiệu\s*lực/u.test(text)) return 'BAI_BO';
    if (/thay\s*thế/u.test(text)) return 'THAY_THE';
    if (/sửa\s*đổi/u.test(text)) return 'SUA_DOI';
    if (/bổ\s*sung/u.test(text)) return 'BO_SUNG';
    if (raw.includes('SUA_DOI')) return 'SUA_DOI';
    if (raw.includes('BO_SUNG')) return 'BO_SUNG';
    if (raw.includes('THAY_THE')) return 'THAY_THE';
    if (raw.includes('BAI_BO')) return 'BAI_BO';
    return 'KHONG_PHAT';
  }

  const coTacDongThat = Boolean(
    kq.co_tui_tien
      || kq.co_danh_du
      || (Array.isArray(kq.khung_tien_vnd) && kq.khung_tien_vnd.length > 0 && !kq.co_sai_lech_so)
      || (Array.isArray(kq.ty_le_phan_tram) && kq.ty_le_phan_tram.length > 0 && !kq.co_sai_lech_so),
  );
  return coTacDongThat ? 'TAC_DONG' : 'KHONG_PHAT';
}

/**
 * Chuẩn hóa `chu_the_ap_dung` về đúng 1 chủ thể chính từ danh sách hợp lệ, xử lý cả chuỗi `|` của `#141`.
 */
export function chuanHoaChuThe16g(rawChuThe, trichNguyenVan = '') {
  const raw = String(rawChuThe || '').trim().toUpperCase();
  if (raw && !raw.includes('|') && CHU_THE_HOP_LE.has(raw)) return raw;

  const tokens = raw.split('|').map((x) => x.trim()).filter(Boolean);
  const text = String(trichNguyenVan || '').toLowerCase();

  if (/(doanh nghiệp|tổ chức|pháp nhân|thương nhân|chủ hàng|người khai hải quan)/u.test(text)) {
    if (tokens.length === 0 || tokens.includes('DOANH_NGHIEP')) return 'DOANH_NGHIEP';
  }
  if (/(hộ kinh doanh|hộ gia đình)/u.test(text) && (tokens.length === 0 || tokens.includes('HO_KINH_DOANH'))) {
    return 'HO_KINH_DOANH';
  }
  if (/(cá nhân|người xuất cảnh|người nhập cảnh|công dân)/u.test(text) && (tokens.length === 0 || tokens.includes('CA_NHAN'))) {
    return 'CA_NHAN';
  }
  if (/(cơ quan hải quan|cục hải quan|chi cục hải quan|cơ quan nhà nước)/u.test(text) && (tokens.length === 0 || tokens.includes('CO_QUAN_HAI_QUAN'))) {
    return 'CO_QUAN_HAI_QUAN';
  }

  for (const cand of ['DOANH_NGHIEP', 'HO_KINH_DOANH', 'CA_NHAN', 'CO_QUAN_HAI_QUAN', 'KHONG_XAC_DINH']) {
    if (tokens.includes(cand)) return cand;
  }
  return 'KHONG_XAC_DINH';
}

/**
 * Thu hoạch, khử trùng, chuẩn hóa chuỗi enum `|` và đối chiếu đồ thị quy phạm từ tệp `ket-qua.jsonl`.
 */
export function thuHoachKetQuaSoat16g({
  ketQuaPath,
  root = ROOT,
  chiSuaDoi = false,
} = {}) {
  if (!ketQuaPath || !existsSync(ketQuaPath)) {
    throw new Error(`Không tìm thấy tệp kết quả 16g: ${ketQuaPath}`);
  }

  const seen = new Set();
  const hopLe = [];
  let tongDong = 0;
  let boQuaBay = 0;
  let boQuaLoi = 0;
  let soChuanHoaLoai = 0;
  let soChuanHoaChuThe = 0;

  for (const line of readFileSync(ketQuaPath, 'utf8').split(/\r?\n/)) {
    const t = line.trim();
    if (!t) continue;
    let obj;
    try {
      obj = JSON.parse(t);
    } catch {
      continue;
    }
    if (!obj?.id || seen.has(obj.id)) continue;
    seen.add(obj.id);
    tongDong += 1;

    if (obj.la_bay) {
      boQuaBay += 1;
      continue;
    }
    if (obj.status !== 'xong' || obj.co_bang_chung_khop_byte !== true) {
      boQuaLoi += 1;
      continue;
    }

    const kq = obj.ket_qua_soat || {};
    const rawLoai = kq.loai_tac_dong;
    const rawChuThe = kq.chu_the_ap_dung;
    const cleanLoai = chuanHoaLoaiTacDong16g(rawLoai, kq, obj.loai_muc, obj.trich_nguyen_van);
    const cleanChuThe = obj.loai_muc === 'tac_dong'
      ? chuanHoaChuThe16g(rawChuThe, obj.trich_nguyen_van)
      : (rawChuThe ? chuanHoaChuThe16g(rawChuThe, obj.trich_nguyen_van) : null);

    if (String(rawLoai || '') !== cleanLoai) soChuanHoaLoai += 1;
    if (obj.loai_muc === 'tac_dong' && String(rawChuThe || '') !== String(cleanChuThe || '')) soChuanHoaChuThe += 1;

    hopLe.push({
      id: obj.id,
      loai_muc: obj.loai_muc,
      slug: obj.slug,
      so_hieu: obj.so_hieu,
      dieu: obj.dieu ?? null,
      khoan: obj.khoan ?? null,
      van_tay: obj.van_tay || null,
      vi_tri: obj.vi_tri || null,
      trich_nguyen_van: obj.trich_nguyen_van,
      ket_qua_chuan: {
        ...kq,
        loai_tac_dong: cleanLoai,
        chu_the_ap_dung: cleanChuThe,
      },
    });
  }

  const so = napSo(root);
  const byKhoa = so.theoKhoa || new Map();

  const canhSuaDoi = [];
  for (const r of hopLe) {
    if (r.loai_muc !== 'sua_doi') continue;
    const srcKhoa = khoa(r.so_hieu);
    const tgs = (r.ket_qua_chuan.so_hieu_muc_tieu || [])
      .map((s) => String(s || '').trim())
      .filter((s) => s && khoa(s) !== srcKhoa);
    if (tgs.length === 0) continue;

    const mucTieu = tgs.map((s) => ({
      so_hieu: s,
      da_dang_ky: Boolean(byKhoa.get(khoa(s))?.length),
      slug: byKhoa.get(khoa(s))?.[0]?._slug || null,
    }));
    canhSuaDoi.push({
      id: r.id,
      slug_nguon: r.slug,
      van_ban_nguon: r.so_hieu,
      dieu: r.dieu,
      khoan: r.khoan,
      loai: r.ket_qua_chuan.loai_tac_dong,
      van_tay: r.van_tay,
      trich_nguyen_van: r.trich_nguyen_van,
      muc_tieu: mucTieu,
    });
  }

  const lechNormGraph = [];
  if (!chiSuaDoi) {
    const dk = dungDieuKhoan(so, root);
    const ng = taoBoChiMucDoThiQuyPham();
    try {
      ng.napTuKho({ so, dieuKhoanDist: dk });
      const flagsByUnit = new Map();
      for (const row of ng.db.prepare('SELECT a.unit_eid, MAX(n.impact_flags) AS flags FROM legal_norms n JOIN norm_unit_anchors a ON a.norm_id = n.norm_id GROUP BY a.unit_eid').all()) {
        flagsByUnit.set(row.unit_eid, Number(row.flags || 0));
      }
      for (const r of hopLe) {
        if (r.loai_muc !== 'tac_dong') continue;
        const unitId = r.id.replace(/^td:/, '').replace(/:p\d+$/, '');
        const flags = flagsByUnit.get(unitId) || 0;
        const ngHasMoney = Boolean(flags & 0b111111);
        const kq = r.ket_qua_chuan;
        const hasNumbers = (kq.khung_tien_vnd?.length || 0) > 0 || (kq.ty_le_phan_tram?.length || 0) > 0;
        if (kq.co_tui_tien && !ngHasMoney && hasNumbers) {
          lechNormGraph.push({
            id: r.id,
            unit_eid: unitId,
            loai: 'NG_BO_SOT_TUI_TIEN',
            khung_tien_vnd: kq.khung_tien_vnd || [],
            ty_le_phan_tram: kq.ty_le_phan_tram || [],
            trich_nguyen_van: r.trich_nguyen_van,
          });
        } else if (kq.co_sai_lech_so && !kq.co_tui_tien && ngHasMoney) {
          lechNormGraph.push({
            id: r.id,
            unit_eid: unitId,
            loai: 'NG_CO_THE_BAT_NHAM_SO',
            ty_le_phan_tram: kq.ty_le_phan_tram || [],
            trich_nguyen_van: r.trich_nguyen_van,
          });
        }
      }
    } finally {
      ng.close();
    }
  }

  return {
    thong_ke: {
      tong_dong_duy_nhat: tongDong,
      bo_qua_bay: boQuaBay,
      bo_qua_loi: boQuaLoi,
      hop_le_thu_hoach: hopLe.length,
      sua_doi_hop_le: hopLe.filter((x) => x.loai_muc === 'sua_doi').length,
      tac_dong_hop_le: hopLe.filter((x) => x.loai_muc === 'tac_dong').length,
      tb_hop_le: hopLe.filter((x) => x.loai_muc === 'tb_noi_dung').length,
      da_chuan_hoa_loai: soChuanHoaLoai,
      da_chuan_hoa_chu_the: soChuanHoaChuThe,
      canh_sua_doi_lien_vb: canhSuaDoi.length,
      lech_norm_graph: lechNormGraph.length,
    },
    canh_sua_doi: canhSuaDoi,
    lech_norm_graph: lechNormGraph,
    ban_ghi_chuan: hopLe,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  let ketQuaPath = null;
  let outPath = null;
  const chiSuaDoi = args.includes('--chi-sua-doi');
  const asJson = args.includes('--json');
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === '--ket-qua' && args[i + 1]) ketQuaPath = resolve(process.cwd(), args[++i]);
    else if (args[i] === '--out' && args[i + 1]) outPath = resolve(process.cwd(), args[++i]);
  }
  if (!ketQuaPath) {
    console.error('Cách dùng: node tools/thu-hoach-soat-16g.mjs --ket-qua <ket-qua.jsonl> [--out <bao-cao.json>] [--chi-sua-doi] [--json]');
    process.exit(1);
  }
  const res = thuHoachKetQuaSoat16g({ ketQuaPath, root: ROOT, chiSuaDoi });
  if (outPath) {
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, `${JSON.stringify({ thong_ke: res.thong_ke, canh_sua_doi: res.canh_sua_doi, lech_norm_graph: res.lech_norm_graph }, null, 2)}\n`);
  }
  if (asJson) {
    console.log(JSON.stringify({ thong_ke: res.thong_ke, canh_sua_doi: res.canh_sua_doi, lech_norm_graph: res.lech_norm_graph }, null, 2));
  } else {
    console.log(`Thu hoạch soát 16g: ${res.thong_ke.hop_le_thu_hoach} mục thật hợp lệ (sửa=${res.thong_ke.sua_doi_hop_le}, tác động=${res.thong_ke.tac_dong_hop_le}, chuẩn hóa loại=${res.thong_ke.da_chuan_hoa_loai}, chủ thể=${res.thong_ke.da_chuan_hoa_chu_the}, cạnh liên VB=${res.thong_ke.canh_sua_doi_lien_vb}, lệch norm-graph=${res.thong_ke.lech_norm_graph})`);
  }
}
