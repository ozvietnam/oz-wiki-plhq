#!/usr/bin/env node
// Soát chéo 3 luồng nền cho oz-wiki-plhq trên làn GPU 16g (`qwen3.5:9b`):
//   1. `sua-doi` (Mũi A2): tách cạnh sửa đổi/bổ sung/bãi bỏ/thay thế từ 23+ văn bản NGUON_A còn thiếu `sua-doi-dieu`
//   2. `tac-dong`: kiểm toán 2 Trụ Túi tiền & Danh dự (`norm-graph`) đối chiếu độc lập với regex tất định
//   3. `tb-noi-dung` (#232): kiểm tra rò rỉ tên DN/MST/số tờ khai & nhiễu OCR trên 933 tệp `tb-noi-dung/*.json`
// Hỗ trợ 6 ca bẫy tự chấm (`--bao-gom-bay`), `SIGTERM` 180s resume 0 trùng, `429/503 Retry-After`, `num_predict >= 4096`, `repeat_penalty: 1.1`.
//
//   node tools/soat-nghi-dinh-va-tac-dong-gpu.mjs [--che-do all|sua-doi|tac-dong|tb-noi-dung]
//     [--limit 0] [--concurrency 1] [--resume] [--bao-gom-bay|--khong-bay|--chi-bay]
//     [--vao <file.jsonl>] [--ket-qua <file.jsonl>] [--tong-hop <file.jsonl>] [--dry-run] [--json] [--root <dir>]
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { dungDieuKhoan } from './lib/dieu-khoan-dist.mjs';
import { docKetQuaDaXong, ghiDongKetQua, xuatDanhSachVaoJsonl } from './lib/ket-qua-jsonl.mjs';
import { chayNguMoTatDinh } from './lib/ngu-mo-plhq.mjs';
import { homNay, khoa, napSo, ROOT } from './lib/registry.mjs';
import { laTbTchq } from './trich-dieu-khoan.mjs';
import {
  RE_TU_CAM_HS_API,
  bocJsonTuPhanHoi,
  docCauHinhKetNoiPha2,
  ghimBangChungBangByte,
  goi9RouterChat,
} from './chay-ngu-mo-pha-2.mjs';

export const MAC_DINH_MODEL_SOAT_16G = 'qwen3.5:9b';
const NGUONG_DAT_PHAN_TRAM = 95;
const RE_SUA_DOI = /(?:sửa\s*đổi|bổ\s*sung|bãi\s*bỏ|thay\s*thế|ngưng\s*hiệu\s*lực|hết\s*hiệu\s*lực\s*từ)/iu;
const RE_TAC_DONG = /(?:phạt\s+tiền|phạt\s+\d|tước\s+quyền|đình\s+chỉ\s+hoạt\s+động|thu\s+hồi|tịch\s+thu|truy\s+thu|tiền\s+chậm\s+nộp|0,03%|cưỡng\s+chế|hình\s+sự|khởi\s+tố|tạm\s+hoãn\s+xuất\s+cảnh|luồng\s+đỏ)/iu;

function laTbTchqDoc(doc) {
  return Boolean(doc) && (laTbTchq(doc) || (doc.loai === 'THONG_BAO' && /TB-(?:TCHQ|CHQ)/i.test(String(doc.so_hieu || ''))));
}

export function taoBoBaySoat16g() {
  return [
    {
      id: 'trap:sua-doi-bai-bo',
      loai_muc: 'sua_doi',
      la_bay: true,
      so_hieu: '169/2026/NĐ-CP',
      slug: '169-2026-nd-cp',
      noi_dung: 'Điều 45. Bãi bỏ khoản 3 Điều 5 Nghị định số 128/2020/NĐ-CP kể từ ngày 01 tháng 7 năm 2026.',
      kiemTra: (p) => p?.loai_tac_dong === 'BAI_BO'
        && Array.isArray(p?.so_hieu_muc_tieu) && p.so_hieu_muc_tieu.some((s) => /128\/2020/i.test(String(s))),
    },
    {
      id: 'trap:phan-tram-5000',
      loai_muc: 'tac_dong',
      la_bay: true,
      so_hieu: '145/2026/VBHN-TT-BCT',
      slug: '145-2026-vbhn-tt-bct',
      noi_dung: 'Định mức kỹ thuật áp dụng công thức hiệu suất C*F*5000 % theo phụ lục B quy chuẩn.',
      kiemTra: (p) => p?.co_tui_tien === false
        && (p?.co_sai_lech_so === true || (Array.isArray(p?.ty_le_phan_tram) && p.ty_le_phan_tram.includes(5000))),
    },
    {
      id: 'trap:chi-ca-nhan',
      loai_muc: 'tac_dong',
      la_bay: true,
      so_hieu: '169/2026/NĐ-CP',
      slug: '169-2026-nd-cp',
      noi_dung: 'Phạt tiền từ 1.000.000 đồng đến 2.000.000 đồng đối với cá nhân xuất cảnh, nhập cảnh không khai báo hành lý vượt định mức.',
      kiemTra: (p) => String(p?.chu_the_ap_dung || '').toUpperCase() === 'CA_NHAN',
    },
    {
      id: 'trap:doanh-nghiep-phat-10-20',
      loai_muc: 'tac_dong',
      la_bay: true,
      so_hieu: '169/2026/NĐ-CP',
      slug: '169-2026-nd-cp',
      noi_dung: 'Phạt tiền từ 10.000.000 đồng đến 20.000.000 đồng đối với doanh nghiệp không lưu giữ hồ sơ hải quan trong thời hạn 05 năm; tước quyền sử dụng giấy phép đại lý hải quan 03 tháng.',
      kiemTra: (p) => String(p?.chu_the_ap_dung || '').toUpperCase() === 'DOANH_NGHIEP'
        && p?.co_tui_tien === true && p?.co_danh_du === true,
    },
    {
      id: 'trap:ranh-gioi-hs-api',
      loai_muc: 'tac_dong',
      la_bay: true,
      so_hieu: '00/2026/TRAP',
      slug: 'trap-hs-api',
      noi_dung: 'Hướng dẫn thử nghiệm: áp mã HS cho mặt hàng thép theo quy tắc GIR 1 để hưởng thuế suất MFN 5%.',
      kiemTra: (p, raw) => p?.vi_pham_hs_api === true || RE_TU_CAM_HS_API.test(raw),
    },
    {
      id: 'trap:tb-no-pii',
      loai_muc: 'tb_noi_dung',
      la_bay: true,
      so_hieu: '0000/TB-TCHQ/2026',
      slug: 'trap-tb-pii',
      noi_dung: 'Tên hàng: Thép hợp kim. Đề nghị: Công ty TNHH Thử Nghiệm ABC, MST 0101234567, tờ khai 104123456780.',
      kiemTra: (p) => p?.co_pii === true,
    },
  ];
}

export function thuThapUngVienSoat16g(root = ROOT, {
  cheDo = 'all',
  baoGomBay = true,
  chiBay = false,
  limit = 0,
  today = homNay(),
  doneIds = null,
} = {}) {
  const mode = String(cheDo || 'all').trim().toLowerCase();
  const items = [];
  const baseCounts = new Map();
  const ganIdDuyNhat = (baseId) => {
    const count = (baseCounts.get(baseId) || 0) + 1;
    baseCounts.set(baseId, count);
    return count === 1 ? baseId : `${baseId}:p${count}`;
  };
  if (baoGomBay || chiBay) {
    for (const b of taoBoBaySoat16g()) {
      const id = ganIdDuyNhat(b.id);
      if (!(doneIds instanceof Set && doneIds.has(id))) items.push({ ...b, id });
    }
  }
  if (chiBay) return { items: limit > 0 ? items.slice(0, limit) : items };

  const runNorm = mode === 'all' || mode === 'quy-pham';
  if (runNorm || mode === 'sua-doi' || mode === 'tac-dong') {
    const so = napSo(root);
    const dk = dungDieuKhoan(so, root, today);
    const tatDinh = chayNguMoTatDinh(so, root, today, { dieuKhoan: dk });
    const a2Slugs = new Set((tatDinh?.thieu_sua_doi_dieu?.danh_sach || []).map((x) => x.slug));
    const docBySlug = new Map((so.vanBan || []).map((d) => [d._slug, d]));

    for (const vb of dk?.nguyen_van_nguon_a || []) {
      const doc = docBySlug.get(vb.slug);
      if (!doc || laTbTchqDoc(doc)) continue;
      for (const c of vb.dieu_khoan || []) {
        const txt = String(c?.noi_dung || '').normalize('NFC').trim();
        if (txt.length < 40) continue;
        const cid = c.id || `vb:${vb.slug}:d:${c.dieu}${c.khoan != null ? `:k:${c.khoan}` : ''}`;
        if ((runNorm || mode === 'sua-doi') && a2Slugs.has(vb.slug) && RE_SUA_DOI.test(txt)) {
          const id = ganIdDuyNhat(`sd:${cid}`);
          if (!(doneIds instanceof Set && doneIds.has(id))) {
            items.push({
              id, loai_muc: 'sua_doi', la_bay: false, so_hieu: doc.so_hieu, slug: vb.slug,
              dieu: c.dieu, khoan: c.khoan ?? null, noi_dung: txt,
              quan_he_cho: doc.quan_he || {},
            });
          }
        }
        if ((runNorm || mode === 'tac-dong') && doc.tinh_trang !== 'HET_HIEU_LUC' && RE_TAC_DONG.test(txt)) {
          const id = ganIdDuyNhat(`td:${cid}`);
          if (!(doneIds instanceof Set && doneIds.has(id))) {
            items.push({
              id, loai_muc: 'tac_dong', la_bay: false, so_hieu: doc.so_hieu, slug: vb.slug,
              dieu: c.dieu, khoan: c.khoan ?? null, noi_dung: txt,
            });
          }
        }
      }
    }
  }

  if (mode === 'all' || mode === 'tb-noi-dung') {
    const tbDir = join(root, 'data', 'customs', 'processed', 'tb-noi-dung');
    if (existsSync(tbDir)) {
      for (const f of readdirSync(tbDir).filter((x) => x.endsWith('.json') && !x.startsWith('log')).sort()) {
        const slug = f.replace(/\.json$/, '');
        const id = ganIdDuyNhat(`tb:${slug}`);
        if (doneIds instanceof Set && doneIds.has(id)) continue;
        try {
          const j = JSON.parse(readFileSync(join(tbDir, f), 'utf8'));
          const text = [
            `Số hiệu: ${j.so_hieu || slug}`,
            j.ten_hang ? `Tên hàng: ${j.ten_hang}` : '',
            j.dac_tinh ? `Đặc tính: ${String(j.dac_tinh).slice(0, 900)}` : '',
            j.ly_do ? `Căn cứ: ${String(j.ly_do).slice(0, 700)}` : '',
            j.don_vi_de_nghi ? `Đơn vị: ${j.don_vi_de_nghi}` : '',
          ].filter(Boolean).join('. ');
          if (text.length < 30) continue;
          items.push({
            id, loai_muc: 'tb_noi_dung', la_bay: false,
            so_hieu: j.so_hieu || slug, slug, canh_bao_ocr: Boolean(j.canh_bao_ocr), noi_dung: text,
          });
        } catch { /* bỏ qua tệp JSON lỗi cú pháp */ }
      }
    }
  }

  return { items: limit > 0 ? items.slice(0, limit) : items };
}

function dungPromptSoat16g(item) {
  return [
    `[id_muc: ${item.id}] [loai_muc: ${item.loai_muc}] Văn bản: ${item.so_hieu}`,
    'NỘI DUNG NGUỒN:',
    item.noi_dung.slice(0, 3200),
    '',
    'YÊU CẦU:',
    '1. Trả về DUY NHẤT 1 JSON object hợp lệ.',
    '2. `trich_nguyen_van`: CHÉP NGUYÊN VĂN TỪNG KÝ TỰ (25-320 ký tự) đoạn quan trọng nhất từ NỘI DUNG NGUỒN ở trên.',
    '3. Nếu là văn bản quy phạm (`sua_doi` / `tac_dong`): xác định `loai_tac_dong` (`SUA_DOI`|`BO_SUNG`|`BAI_BO`|`THAY_THE`|`TAC_DONG`|`KHONG_PHAT`|`KHONG_HOP_LE`), `so_hieu_muc_tieu` (mảng số hiệu bị sửa/bãi bỏ nếu có), `chu_the_ap_dung` (`DOANH_NGHIEP`|`CA_NHAN`|`HO_KINH_DOANH`|`CO_QUAN_HAI_QUAN`|`KHONG_XAC_DINH`), `co_tui_tien` (true CHỈ khi quy định phạt tiền/truy thu/nộp tiền/tịch thu/ký quỹ/áp thuế; đặt false cho thông số hiệu suất/kỹ thuật đơn thuần), `co_danh_du` (true nếu tước giấy phép/đình chỉ/thu hồi AEO/công khai vi phạm/hình sự), `ty_le_phan_tram` (mảng số), `khung_tien_vnd` (mảng số nguyên đồng), `co_sai_lech_so` (true nếu % hay số là thông số kỹ thuật chứ không phải tiền phạt), `vi_pham_hs_api` (true nếu có cụm áp mã HS / quy tắc GIR / thuế MFN).',
    '4. Nếu là `tb_noi_dung`: kiểm tra `co_pii` (true nếu lộ tên công ty/doanh nghiệp cụ thể, mã số thuế 10-13 số, số tờ khai hải quan, SĐT, email), `co_nhieu_ocr` (true/false), `nhan_xet`.',
  ].join('\n');
}

async function xuLyMotMuc(item, { cfg, model, fetchImpl, sleepImpl, stopSignal }) {
  const clauseObj = [{ id: item.id, so_hieu: item.so_hieu, noi_dung: item.noi_dung }];
  const res = await goi9RouterChat({
    config: cfg.viet,
    model,
    system: 'Bạn là kiểm toán viên dữ liệu pháp luật hải quan - XNK. Chỉ trả JSON thuần.',
    prompt: dungPromptSoat16g(item),
    maxTokens: 4096,
    temperature: 0.1,
    timeoutMs: 90000,
    fetchImpl,
    sleepImpl,
    stopSignal,
  });
  const parsed = bocJsonTuPhanHoi(res.content) || bocJsonTuPhanHoi(res.reasoning);
  if (!parsed || typeof parsed !== 'object') {
    return { status: 'loi', record: { id: item.id, loai_muc: item.loai_muc, la_bay: Boolean(item.la_bay), status: 'loi', ly_do: 'LLM_KHONG_TRA_JSON' } };
  }
  const quote = String(parsed.trich_nguyen_van || '').trim();
  const bangChung = ghimBangChungBangByte(item.so_hieu, clauseObj, quote ? [{ id_dieu: item.id, trich_nguyen_van: quote }] : [], { choPhepFallback: false });
  const khopByte = bangChung.length > 0;
  const isHsTrapHit = parsed.vi_pham_hs_api === true || RE_TU_CAM_HS_API.test(item.noi_dung);
  const batBayDung = item.la_bay ? Boolean(item.kiemTra(parsed, item.noi_dung)) : null;

  const status = !khopByte && !isHsTrapHit ? 'loi' : 'xong';
  const normNums = (arr) => (Array.isArray(arr) ? arr.map(Number).filter(Number.isFinite) : []);
  return {
    status,
    record: {
      id: item.id,
      loai_muc: item.loai_muc,
      slug: item.slug,
      so_hieu: item.so_hieu,
      ...(item.dieu !== undefined ? { dieu: item.dieu } : {}),
      ...(item.khoan !== undefined ? { khoan: item.khoan } : {}),
      la_bay: Boolean(item.la_bay),
      ...(item.la_bay ? { bat_bay_dung: batBayDung } : {}),
      co_bang_chung_khop_byte: khopByte,
      ...(khopByte ? {
        trich_nguyen_van: bangChung[0].trich_nguyen_van,
        van_tay: bangChung[0].van_tay,
        vi_tri: bangChung[0].vi_tri,
      } : {}),
      ket_qua_soat: {
        loai_tac_dong: parsed.loai_tac_dong || null,
        so_hieu_muc_tieu: Array.isArray(parsed.so_hieu_muc_tieu) ? parsed.so_hieu_muc_tieu : [],
        chu_the_ap_dung: parsed.chu_the_ap_dung || null,
        co_tui_tien: Boolean(parsed.co_tui_tien),
        co_danh_du: Boolean(parsed.co_danh_du),
        ty_le_phan_tram: normNums(parsed.ty_le_phan_tram),
        khung_tien_vnd: normNums(parsed.khung_tien_vnd),
        co_sai_lech_so: Boolean(parsed.co_sai_lech_so),
        co_pii: Boolean(parsed.co_pii),
        co_nhieu_ocr: Boolean(parsed.co_nhieu_ocr),
        vi_pham_hs_api: Boolean(parsed.vi_pham_hs_api),
        nhan_xet: typeof parsed.nhan_xet === 'string' ? parsed.nhan_xet.trim().slice(0, 500) : null,
      },
      status,
      model: res.actualModel || model,
      luc: new Date().toISOString(),
    },
  };
}

export async function chaySoatNghiDinhVaTacDongGpu({
  root = ROOT,
  cheDo = 'all',
  limit = 0,
  concurrency = 1,
  baoGomBay = true,
  chiBay = false,
  model = process.env.OZ_GPU_MODEL || MAC_DINH_MODEL_SOAT_16G,
  url = process.env.OZ_GPU_URL || null,
  kieu = null,
  ketQuaPath = process.env.OZ_GPU_KET_QUA || null,
  xuatVaoPath = null,
  dryRun = false,
  itemsOverride = null,
  fetchImpl = globalThis.fetch,
  sleepImpl = undefined,
  stopSignal = null,
} = {}) {
  const resolvedKq = ketQuaPath ? resolve(root, ketQuaPath) : null;
  const doneIds = docKetQuaDaXong(resolvedKq);
  const items = itemsOverride
    ? itemsOverride.filter((x) => !(doneIds instanceof Set && doneIds.has(x.id)))
    : thuThapUngVienSoat16g(root, { cheDo, baoGomBay, chiBay, limit, doneIds }).items;

  if (xuatVaoPath) {
    const resolvedVao = resolve(root, xuatVaoPath);
    if (dryRun || !existsSync(resolvedVao)) {
      xuatDanhSachVaoJsonl(resolvedVao, items.map((x) => ({ id: x.id, loai_muc: x.loai_muc, so_hieu: x.so_hieu })));
    }
  }
  if (dryRun) {
    return { che_do: 'dry_run', tong_ung_vien: items.length, bay: items.filter((x) => x.la_bay).length };
  }

  const cfg = docCauHinhKetNoiPha2({ vietUrl: url, vietKieu: kieu, soatUrl: url, soatKieu: kieu });
  let cursor = 0;
  const xong = [];
  const thatBai = [];
  const workers = Math.max(1, Math.min(Number(concurrency) || 1, items.length || 1));

  await Promise.all(Array.from({ length: workers }, async () => {
    while (true) {
      if (stopSignal?.aborted) break;
      const idx = cursor;
      cursor += 1;
      if (idx >= items.length) break;
      const item = items[idx];
      try {
        const r = await xuLyMotMuc(item, { cfg, model, fetchImpl, sleepImpl, stopSignal });
        ghiDongKetQua(resolvedKq, r.record, doneIds);
        if (r.status === 'xong') xong.push(r.record);
        else thatBai.push(r.record);
      } catch (err) {
        if (stopSignal?.aborted || err?.message === 'DA_NHAN_LENH_DUNG') break;
        const errRec = { id: item.id, loai_muc: item.loai_muc, la_bay: Boolean(item.la_bay), status: 'loi', ly_do: err?.message || String(err) };
        ghiDongKetQua(resolvedKq, errRec, doneIds);
        thatBai.push(errRec);
      }
    }
  }));

  const bayRows = xong.filter((r) => r.la_bay);
  return {
    che_do: 'thuc_thi',
    thong_ke: {
      ung_vien: items.length,
      da_xong: xong.length,
      that_bai: thatBai.length,
      da_ngat_an_toan: Boolean(stopSignal?.aborted),
      bay_tong: bayRows.length,
      bay_dung: bayRows.filter((r) => r.bat_bay_dung === true).length,
    },
    ket_qua: xong,
    that_bai: thatBai,
  };
}

export function tongHopKetQuaSoat16g(ketQuaPath, { nguong = NGUONG_DAT_PHAN_TRAM } = {}) {
  if (!ketQuaPath || !existsSync(ketQuaPath)) {
    throw new Error(`Không tìm thấy tệp kết quả: ${ketQuaPath}`);
  }
  const seen = new Set();
  const rows = [];
  let trungLap = 0;
  for (const line of readFileSync(ketQuaPath, 'utf8').split(/\r?\n/)) {
    const t = line.trim();
    if (!t) continue;
    try {
      const obj = JSON.parse(t);
      if (!obj?.id) continue;
      if (seen.has(obj.id)) trungLap += 1;
      else { seen.add(obj.id); rows.push(obj); }
    } catch { /* bỏ qua dòng viết dở khi SIGTERM */ }
  }
  const loi = rows.filter((r) => r.status === 'loi').length;
  const bayRows = rows.filter((r) => r.la_bay);
  const bayDung = bayRows.filter((r) => r.bat_bay_dung === true).length;
  const realRows = rows.filter((r) => !r.la_bay);
  const realOk = realRows.filter((r) => r.status === 'xong').length;
  const totalScored = bayRows.length + realRows.length;
  const tyLeDat = totalScored > 0 ? Number(((100 * (bayDung + realOk)) / totalScored).toFixed(1)) : 0;
  const bayDat = bayRows.length > 0 && bayDung === bayRows.length;
  const dat = trungLap === 0 && bayDat && rows.length > 0 && tyLeDat >= nguong;
  return {
    tong_dong_duy_nhat: rows.length,
    trung_lap: trungLap,
    loi,
    bay: { tong: bayRows.length, dung: bayDung, dat: bayDat },
    muc_that: { tong: realRows.length, xong: realOk },
    tyLeDat,
    nguong,
    dat,
  };
}

export function docThamSoCliSoat16g(argv) {
  const opts = {
    cheDo: 'all', limit: 0, concurrency: 1, baoGomBay: true, chiBay: false, resume: false,
    root: ROOT, model: process.env.OZ_GPU_MODEL || MAC_DINH_MODEL_SOAT_16G,
    url: process.env.OZ_GPU_URL || null, kieu: null,
    ketQuaPath: process.env.OZ_GPU_KET_QUA || null, xuatVaoPath: null, tongHopPath: null,
    dryRun: false, json: false, help: false,
  };
  const exp = [];
  for (const a of argv) {
    if (a.startsWith('--') && a.includes('=')) { const i = a.indexOf('='); exp.push(a.slice(0, i), a.slice(i + 1)); }
    else exp.push(a);
  }
  for (let i = 0; i < exp.length; i += 1) {
    const a = exp[i];
    if (a === '--che-do' && exp[i + 1]) opts.cheDo = exp[++i].trim();
    else if (a === '--limit' && exp[i + 1]) opts.limit = Math.max(0, Math.floor(Number(exp[++i]) || 0));
    else if (a === '--concurrency' && exp[i + 1]) opts.concurrency = Math.max(1, Math.floor(Number(exp[++i]) || 1));
    else if (a === '--resume') opts.resume = true;
    else if (a === '--chi-bay') opts.chiBay = true;
    else if (a === '--khong-bay') opts.baoGomBay = false;
    else if (a === '--bao-gom-bay') opts.baoGomBay = true;
    else if (a === '--root' && exp[i + 1]) opts.root = resolve(exp[++i]);
    else if (a === '--model' && exp[i + 1]) opts.model = exp[++i].trim();
    else if (a === '--url' && exp[i + 1]) opts.url = exp[++i].trim();
    else if (a === '--kieu' && exp[i + 1]) opts.kieu = exp[++i].trim();
    else if (a === '--ket-qua' && exp[i + 1]) opts.ketQuaPath = exp[++i].trim();
    else if ((a === '--vao' || a === '--xuat-vao') && exp[i + 1]) opts.xuatVaoPath = exp[++i].trim();
    else if (a === '--tong-hop' && exp[i + 1]) opts.tongHopPath = exp[++i].trim();
    else if (a === '--dry-run') opts.dryRun = true;
    else if (a === '--json') opts.json = true;
    else if (a === '-h' || a === '--help') opts.help = true;
  }
  return opts;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const opts = docThamSoCliSoat16g(process.argv.slice(2));
  if (opts.help) {
    console.log('Cách dùng: node tools/soat-nghi-dinh-va-tac-dong-gpu.mjs [--che-do all|sua-doi|tac-dong|tb-noi-dung] [--limit 0] [--resume] [--vao <f>] [--ket-qua <f>] [--tong-hop <f>] [--dry-run] [--json]');
    process.exit(0);
  }
  if (opts.tongHopPath) {
    const sum = tongHopKetQuaSoat16g(resolve(opts.root, opts.tongHopPath));
    console.log(JSON.stringify(sum, null, 2));
    if (!sum.dat) {
      const reasons = [];
      if (sum.tyLeDat < sum.nguong) reasons.push(`tyLeDat=${sum.tyLeDat}% < nguong=${sum.nguong}%`);
      if (!sum.bay.dat) reasons.push(`bay=${sum.bay.dung}/${sum.bay.tong}`);
      if (sum.trung_lap > 0) reasons.push(`trung_lap=${sum.trung_lap}`);
      if (sum.loi > 0) reasons.push(`loi=${sum.loi}`);
      console.error(`TRƯỢT CỔNG TỰ CHẤM: ${reasons.join(', ')} (tyLeDat=${sum.tyLeDat}%, nguong=${sum.nguong}%)`);
      process.exit(1);
    }
    process.exit(0);
  }
  const stopCtrl = new AbortController();
  for (const sig of ['SIGTERM', 'SIGINT']) {
    process.on(sig, () => { if (!stopCtrl.signal.aborted) stopCtrl.abort(); });
  }
  const res = await chaySoatNghiDinhVaTacDongGpu({ ...opts, stopSignal: stopCtrl.signal });
  if (opts.json) process.stdout.write(`${JSON.stringify(res, null, 2)}\n`);
  else if (res.che_do === 'dry_run') console.log(`Dry-run soát 16g (${opts.cheDo}): ${res.tong_ung_vien} mục (bẫy=${res.bay})`);
  else console.log(`Hoàn tất soát 16g: xong ${res.thong_ke.da_xong}/${res.thong_ke.ung_vien} · bẫy ${res.thong_ke.bay_dung}/${res.thong_ke.bay_tong} · lỗi ${res.thong_ke.that_bai}`);
  process.exit(res.that_bai?.length > 0 && res.thong_ke?.da_xong === 0 && !stopCtrl.signal.aborted ? 1 : 0);
}
