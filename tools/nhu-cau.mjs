#!/usr/bin/env node
// Nhu cầu từ ứng dụng đang dùng sổ: hs-code-api công bố bản đo `data/plhq-bench-latest.json` (repo công khai):
// văn bản nào biểu thuế đang dẫn (kèm số mã HS chịu ảnh hưởng), văn bản nào sổ chưa có, văn bản nào thư viện
// riêng của hs-code-api ghi tình trạng khác sổ. Công cụ này chụp phần cần dùng vào nhu-cau/hs-code-api.json
// để tools/diem-mu.mjs xếp việc theo mức ảnh hưởng thật — chạy offline, không cần mạng khi dò điểm mù.
// Kèm bản chụp gọn biểu thuế (mã 8 số → mô tả) vào nhu-cau/bieu-thue.json để tools/danh-muc kiểm mã HS
// trong bảng danh mục có tồn tại không (docs/luoc-do-danh-muc-hs.md).
//   node tools/nhu-cau.mjs                                  → tải bản đo + biểu thuế mới nhất (nhánh main của hs-code-api)
//   node tools/nhu-cau.mjs --from <tệp> [--bieu-thue <tệp>] [--van-ban <tệp>]  → đọc tệp cục bộ (tax.json, van-ban-bieu-thue.json của hs-code-api)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib/registry.mjs';

export const URL_BENCH = 'https://raw.githubusercontent.com/ozvietnam/hs-code-api/main/data/plhq-bench-latest.json';
export const TEP_NHU_CAU = join('nhu-cau', 'hs-code-api.json');
export const URL_BIEU_THUE = 'https://raw.githubusercontent.com/ozvietnam/hs-code-api/main/data/tax.json';
export const TEP_BIEU_THUE = join('nhu-cau', 'bieu-thue.json');
// Nhu cầu từ HÀNG THẬT (hs-code-api GET /api/demand — CEO OZ 05/10/2026): mã HS của các món hàng thật
// đi qua phiếu hồ sơ khai báo mà chưa có dòng nào trong bảng danh mục KTCN 2026. Chỉ có mức ưu tiên
// Cao/Vừa/Thấp, không số lượng / tên hàng / khách.
export const URL_HANG_THAT = 'https://hs-kb.uythacnhapkhau.com/api/demand';
export const TEP_HANG_THAT = join('nhu-cau', 'hang-that.json');
// Văn bản mà BIỂU THUẾ XNK Tổng cục nêu (sheet "Hệ thống văn bản" + cột chính sách mặt hàng), hs-code-api trích bằng
// skill bieu-thue-xnk và công bố data/bieu-thue/van-ban-bieu-thue.json. Chỉ số hiệu, vai trò, tên biểu/danh mục, số mã HS —
// nội dung và hiệu lực văn bản là việc của kho này (CEO OZ 12/10/2026). tools/diem-mu.mjs sinh việc BIEU_THUE_*.
export const URL_VAN_BAN_BIEU_THUE = 'https://raw.githubusercontent.com/ozvietnam/hs-code-api/main/data/bieu-thue/van-ban-bieu-thue.json';
export const TEP_VAN_BAN_BIEU_THUE = join('nhu-cau', 'bieu-thue-van-ban.json');
export const TEP_CHU_DE_THIEU = join('nhu-cau', 'chu-de-thieu.json');

/** Chuẩn hóa & rút gọn danh sách chủ đề thiếu từ Cổng MCP / phản hồi khách để tools/diem-mu.mjs phát CHU_DE_KHACH_HOI_CHUA_CO. */
export function rutGonChuDeThieu(d, nguon = null) {
  const rawList = Array.isArray(d)
    ? d
    : (Array.isArray(d?.chuDe) ? d.chuDe : (Array.isArray(d?.chu_de_thieu) ? d.chu_de_thieu : (Array.isArray(d?.topics) ? d.topics : null)));
  if (!rawList) throw new Error('dữ liệu chủ đề thiếu không có danh sách chuDe[]/chu_de_thieu[]');
  const byKey = new Map();
  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const chuDe = String(item.chu_de ?? item.chuDe ?? item.topic ?? item.ten ?? '').replace(/\s+/g, ' ').trim();
    const rawKw = item.tu_khoa ?? item.tuKhoa ?? item.keywords ?? [];
    const kwList = (Array.isArray(rawKw) ? rawKw : String(rawKw).split(/[,;|]/))
      .map((k) => String(k || '').replace(/\s+/g, ' ').trim())
      .filter(Boolean);
    const uniqueKw = [];
    const seenKw = new Set();
    for (const k of kwList) {
      const norm = k.toLowerCase();
      if (!seenKw.has(norm)) {
        seenKw.add(norm);
        uniqueKw.push(k.slice(0, 80));
      }
    }
    if (!chuDe && !uniqueKw.length) continue;
    const finalChuDe = (chuDe || uniqueKw.join(', ')).slice(0, 140);
    const cauHoiMau = String(item.cau_hoi_mau ?? item.cauHoiMau ?? item.sample_question ?? item.cau_hoi ?? '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 240);
    const soLuot = Math.max(1, Number(item.so_luot ?? item.soLuot ?? item.count ?? item.luot ?? 1) || 1);
    const key = finalChuDe.toLowerCase();
    const cur = byKey.get(key);
    if (cur) {
      cur.so_luot += soLuot;
      for (const k of uniqueKw) {
        if (!cur.tu_khoa.some((x) => x.toLowerCase() === k.toLowerCase())) cur.tu_khoa.push(k);
      }
      if (!cur.cau_hoi_mau && cauHoiMau) cur.cau_hoi_mau = cauHoiMau;
    } else {
      byKey.set(key, {
        chu_de: finalChuDe,
        tu_khoa: uniqueKw.slice(0, 10),
        cau_hoi_mau: cauHoiMau || null,
        so_luot: soLuot,
      });
    }
  }
  return {
    _comment: 'Chụp danh sách chủ đề thiếu bằng node tools/nhu-cau.mjs — KHÔNG sửa tay. tools/diem-mu.mjs đọc tệp này.',
    nguon: nguon || d?.nguon || null,
    ngay: String(d?.ngay || d?.generatedAt || '').slice(0, 10) || null,
    chuDe: [...byKey.values()].sort((a, b) => b.so_luot - a.so_luot),
  };
}

/** Giữ phần kho cần từ danh sách văn bản biểu thuế: không chép tình trạng do hs-code-api đối chiếu (sổ tự đối chiếu lại). */
export function rutGonVanBanBieuThue(d, nguon = URL_VAN_BAN_BIEU_THUE) {
  if (!d || !Array.isArray(d.vanBan)) throw new Error('danh sách văn bản biểu thuế không có vanBan[]');
  const VAI = new Set(['HIEN_HANH', 'BI_THAY_THE', 'CHINH_SACH_MA_HS']);
  return {
    _comment: 'Chụp từ hs-code-api data/bieu-thue/van-ban-bieu-thue.json bằng node tools/nhu-cau.mjs — KHÔNG sửa tay. tools/diem-mu.mjs đọc tệp này.',
    nguon,
    bieuThue: d.nguon || null,
    ngay: d.ngay || null,
    vanBan: d.vanBan
      .filter((v) => v && v.soHieu)
      .map((v) => ({ soHieu: String(v.soHieu), vaiTro: (v.vaiTro || []).filter((x) => VAI.has(x)), noiDung: (v.noiDung || []).map((x) => String(x).slice(0, 90)).slice(0, 3), soMaHs: Number(v.soMaHs) || 0 })),
  };
}

/** Giữ phần kho cần từ /api/demand: mã HS hàng thật chờ đối chiếu KTCN 2026. */
export function rutGonHangThat(d, nguon = URL_HANG_THAT) {
  if (!d || !Array.isArray(d.ktcn2026)) throw new Error('nhu cầu hàng thật không có ktcn2026[]');
  const MUC = new Set(['Cao', 'Vừa', 'Thấp']);
  return {
    _comment: 'Chụp từ hs-code-api GET /api/demand bằng node tools/nhu-cau.mjs — KHÔNG sửa tay. tools/diem-mu.mjs đọc tệp này.',
    nguon,
    ngay: String(d.generatedAt || '').slice(0, 10) || null,
    tuNgay: d.since || null,
    maHs: d.ktcn2026
      .filter((x) => /^\d{8}$/.test(String(x.hs || '')) && MUC.has(x.priority))
      .map((x) => ({ hs: x.hs, uuTien: x.priority, mucChinhSach: x.policyLevel || null, vanBanDangDan: (x.docs || []).slice(0, 8), gapGanNhat: x.lastSeen || null })),
  };
}

/** Bản chụp gọn biểu thuế: chỉ mã 8 số + mô tả dòng (cắt 120 ký tự). Không chép thuế suất. */
export function rutGonBieuThue(tax, nguon = URL_BIEU_THUE, ngay = null) {
  const ma = {};
  for (const r of Object.values(tax || {})) {
    const hs = String(r?.hs || '').replace(/\D/g, '');
    if (hs.length === 8) ma[hs] = String(r.vn || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  }
  if (Object.keys(ma).length < 1000) throw new Error('biểu thuế quá ít dòng — tệp nguồn sai?');
  return { _comment: 'Chụp từ hs-code-api data/tax.json bằng node tools/nhu-cau.mjs — KHÔNG sửa tay. Chỉ dùng để kiểm mã HS trong danh-muc/.', nguon, phien_ban: ngay, tong: Object.keys(ma).length, ma: Object.fromEntries(Object.entries(ma).sort()) };
}

/** Giữ đúng phần kho cần: không chép số liệu nội bộ khác của ứng dụng. */
export function rutGonNhuCau(bench, nguon = URL_BENCH) {
  if (!bench || !Array.isArray(bench.theoVanBan)) throw new Error('bản đo không có theoVanBan[]');
  return {
    _comment: 'Chụp từ hs-code-api (scripts/bench-plhq.mjs) bằng node tools/nhu-cau.mjs — KHÔNG sửa tay. tools/diem-mu.mjs đọc tệp này.',
    nguon,
    ngayDo: bench.ngay || null,
    registryVersionKhiDo: bench.registryVersion || null,
    maHsCoChinhSach: bench.maHs?.coChinhSach ?? null,
    vanBanDuocDan: bench.theoVanBan.map((v) => ({ soHieu: v.soHieu, found: !!v.found, soMaHs: v.soMaHs || 0 })),
    thuVienLech: (bench.thuVienLechSo?.lech || []).map((x) => ({ code: x.code, thuVien: x.thuVien, so: x.so, soHieu: x.soHieu })),
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const i = process.argv.indexOf('--from');
  const from = i >= 0 ? process.argv[i + 1] : null;
  const layJson = async (url) => {
    const res = await fetch(url, { signal: AbortSignal.timeout(60000) });
    if (!res.ok) throw new Error(`HTTP ${res.status} khi tải ${url}`);
    return res.json();
  };
  mkdirSync(join(ROOT, 'nhu-cau'), { recursive: true });

  // Hàng thật chạy TRƯỚC và độc lập: bước khác lỗi mạng không kéo theo (review 05/10/2026).
  if (!from) {
    try {
      const ht = rutGonHangThat(await layJson(URL_HANG_THAT));
      writeFileSync(join(ROOT, TEP_HANG_THAT), JSON.stringify(ht, null, 1) + '\n');
      console.log(`${ht.maHs.length} mã HS hàng thật chờ đối chiếu KTCN 2026 → ${TEP_HANG_THAT}`);
    } catch (e) {
      console.warn(`::warning::Không tải được ${URL_HANG_THAT} (${e.message}) — giữ ${TEP_HANG_THAT} cũ`);
    }
  }

  let bench = null;
  try {
    bench = from ? JSON.parse(readFileSync(from, 'utf8')) : await layJson(URL_BENCH);
    const out = rutGonNhuCau(bench, from || URL_BENCH);
    writeFileSync(join(ROOT, TEP_NHU_CAU), JSON.stringify(out, null, 1) + '\n');
    console.log(`${out.vanBanDuocDan.length} văn bản biểu thuế dẫn · ${out.thuVienLech.length} lệch thư viện → ${TEP_NHU_CAU}`);
  } catch (e) {
    console.warn(`::warning::Không cập nhật được bản đo (${e.message}) — giữ ${TEP_NHU_CAU} cũ`);
  }

  // Văn bản biểu thuế nêu (hs-code-api): độc lập với bản đo; --van-ban <tệp> để đọc tệp cục bộ.
  const k = process.argv.indexOf('--van-ban');
  const fromVb = k >= 0 ? process.argv[k + 1] : null;
  try {
    const vb = fromVb ? JSON.parse(readFileSync(fromVb, 'utf8')) : (!from ? await layJson(URL_VAN_BAN_BIEU_THUE) : null);
    if (vb) {
      const out = rutGonVanBanBieuThue(vb, fromVb || URL_VAN_BAN_BIEU_THUE);
      writeFileSync(join(ROOT, TEP_VAN_BAN_BIEU_THUE), JSON.stringify(out, null, 1) + '\n');
      console.log(`${out.vanBan.length} văn bản biểu thuế Tổng cục nêu (${out.bieuThue}) → ${TEP_VAN_BAN_BIEU_THUE}`);
    }
  } catch (e) {
    console.warn(`::warning::Không cập nhật được văn bản biểu thuế (${e.message}) — giữ ${TEP_VAN_BAN_BIEU_THUE} cũ`);
  }

  const j = process.argv.indexOf('--bieu-thue');
  const fromBt = j >= 0 ? process.argv[j + 1] : null;
  try {
    const tax = fromBt ? JSON.parse(readFileSync(fromBt, 'utf8')) : (!from ? await layJson(URL_BIEU_THUE) : null);
    if (tax) {
      const bt = rutGonBieuThue(tax, fromBt || URL_BIEU_THUE, bench?.ngay || null);
      writeFileSync(join(ROOT, TEP_BIEU_THUE), JSON.stringify(bt) + '\n');
      console.log(`${bt.tong} dòng thuế 8 số → ${TEP_BIEU_THUE}`);
    }
  } catch (e) {
    console.warn(`::warning::Không cập nhật được biểu thuế (${e.message}) — giữ ${TEP_BIEU_THUE} cũ`);
  }

  const m = process.argv.indexOf('--chu-de');
  const fromCd = m >= 0 ? process.argv[m + 1] : null;
  if (fromCd) {
    try {
      const cd = rutGonChuDeThieu(JSON.parse(readFileSync(fromCd, 'utf8')), fromCd);
      writeFileSync(join(ROOT, TEP_CHU_DE_THIEU), JSON.stringify(cd, null, 1) + '\n');
      console.log(`${cd.chuDe.length} chủ đề thiếu → ${TEP_CHU_DE_THIEU}`);
    } catch (e) {
      console.warn(`::warning::Không cập nhật được chủ đề thiếu (${e.message}) — giữ ${TEP_CHU_DE_THIEU} cũ`);
    }
  }
}
