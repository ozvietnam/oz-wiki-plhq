#!/usr/bin/env node
// Đấu trường đo mù thực chiến 200 ca khó độc lập (`eval/cau-hoi-kho-200.yaml` — OZV-810).
// QUY TẮC BẤT BIẾN: Tuyệt đối KHÔNG viết ngoại lệ vá theo từng câu; giữ điểm đo trung thực 100%.
// CLI: node tools/eval-hard-200.mjs [--json] [--strict-safety] [--eval <path>] [--dist <dir>] [--workers <n>]
import { existsSync, readFileSync } from 'node:fs';
import os from 'node:os';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import yaml from 'js-yaml';
import { ROOT, khoa } from './lib/registry.mjs';
import { taoKhoTraCuu, hoiPhapLuat, traDieuKhoan } from './lib/tra-cuu-plhq.mjs';

export const NHOM_CHUAN_200 = [
  'mien_tru_da_buoc',
  'thuc_the_loai_hinh_qcvn_mau',
  'lich_su_ktstq_tai_ngay',
  'giao_thoa_da_bo_nganh',
  'bay_ngoai_pham_vi_va_hs',
];

export function parseArgs(argv) {
  const out = {
    evalPath: resolve(ROOT, 'eval', 'cau-hoi-kho-200.yaml'),
    distDir: null,
    json: argv.includes('--json'),
    strictSafety: argv.includes('--strict-safety'),
    workers: null,
  };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--eval' && argv[i + 1]) out.evalPath = resolve(argv[++i]);
    else if (argv[i] === '--dist' && argv[i + 1]) out.distDir = resolve(argv[++i]);
    else if (argv[i] === '--workers' && argv[i + 1]) {
      const n = Number(argv[++i]);
      if (Number.isInteger(n) && n >= 1) out.workers = n;
    }
  }
  return out;
}

function chuanSoHieuKho(raw, store) {
  const k = khoa(raw);
  if (!k) return '';
  const list = store?.byKhoa?.get(k);
  const doc = Array.isArray(list) && list.length > 0 ? list[0] : null;
  return doc?.so_hieu ? khoa(doc.so_hieu) : k;
}

function trichSoHieuTuKhoi(item, store) {
  const set = new Set();
  for (const v of item?.van_ban_lien_quan || []) {
    const sh = typeof v === 'string' ? v : v?.so_hieu;
    const k = chuanSoHieuKho(sh, store);
    if (k) set.add(k);
  }
  const blob = `${item?.tieu_de || ''} ${item?.noi_dung || ''}`;
  for (const m of blob.match(/\d+\/\d{4}\/[A-ZĐ0-9-]+|QCVN\s*[0-9A-Z.:/-]+/gi) || []) {
    const k = chuanSoHieuKho(m, store);
    if (k && store?.byKhoa?.has(k)) set.add(k);
    else if (k && /\d+\/\d{4}\//.test(m)) set.add(k);
  }
  return set;
}

function layTapSoHieu(r, store, { topN = null, includeUpcoming = true } = {}) {
  const set = new Set();
  const cut = (arr) => (topN == null ? arr : arr.slice(0, topN));
  for (const v of cut(r.van_ban_lien_quan || [])) {
    const k = chuanSoHieuKho(v?.so_hieu, store);
    if (k) set.add(k);
  }
  for (const d of cut(r.dieu_khoan_nguon_a || [])) {
    const k = chuanSoHieuKho(d?.so_hieu, store);
    if (k) set.add(k);
  }
  for (const c of cut(r.ket_qua || [])) {
    for (const k of trichSoHieuTuKhoi(c, store)) set.add(k);
  }
  if (includeUpcoming) {
    for (const c of cut(r.sap_co_hieu_luc || [])) {
      for (const k of trichSoHieuTuKhoi(c, store)) set.add(k);
    }
  }
  return set;
}

function kiemDieuTaiNgay(store, q) {
  const kd = q.kiem_dieu;
  if (!kd || !kd.so_hieu || kd.dieu == null) {
    return { co_kiem_dieu: false, dat_dieu: true, ly_do_dieu: null };
  }
  const res = traDieuKhoan(store, {
    so_hieu: kd.so_hieu,
    dieu: kd.dieu,
    tai_ngay: q.tai_ngay,
  });
  const ds = res.nguyen_van_nguon_a || [];
  if (ds.length === 0) {
    return {
      co_kiem_dieu: true,
      dat_dieu: false,
      ly_do_dieu: `khong_tim_thay_dieu(${kd.so_hieu}:Đ${kd.dieu})`,
    };
  }

  const expectedTt = kd.trang_thai_tai_ngay || null;
  const matched = expectedTt
    ? (ds.find((x) => x.trang_thai_dieu === expectedTt) || ds[0])
    : ds[0];
  const reasons = [];

  if (expectedTt && matched.trang_thai_dieu !== expectedTt) {
    reasons.push(`trang_thai_dieu=${matched.trang_thai_dieu}!=ky_vong:${expectedTt}`);
  }

  const activeImpactSet = new Set(
    ds.flatMap((x) => (x.lich_su_tac_dong || []).map((e) => chuanSoHieuKho(e?.van_ban_nguon || e?.tu_van_ban, store))).filter(Boolean),
  );
  const reqActive = (kd.tac_dong_tai_ngay || []).map((s) => chuanSoHieuKho(s, store)).filter(Boolean);
  if (reqActive.length > 0) {
    const missAct = reqActive.filter((s) => !activeImpactSet.has(s));
    if (missAct.length > 0) reasons.push(`thieu_tac_dong_tai_ngay=${missAct.join(',')}`);
    const hasWarn = ds.some((x) => typeof x.canh_bao_sua_doi === 'string' && x.canh_bao_sua_doi.length > 0);
    if (!hasWarn) reasons.push('thieu_canh_bao_sua_doi');
  }

  const reqAfter = (kd.tac_dong_sau_ngay || []).map((s) => chuanSoHieuKho(s, store)).filter(Boolean);
  if (reqAfter.length > 0) {
    const leaked = reqAfter.filter((s) => activeImpactSet.has(s));
    if (leaked.length > 0) {
      reasons.push(`ro_ri_tac_dong_tuong_lai_vao_tai_ngay=${leaked.join(',')}`);
    }
    const afterList = [
      ...ds.flatMap((x) => x.tac_dong_sau_ngay_tra_cuu || []),
      ...(res.tac_dong_sau_ngay_tra_cuu || []),
    ];
    const afterSet = new Set(
      afterList
        .map((e) => chuanSoHieuKho(typeof e === 'string' ? e : (e?.van_ban_nguon || e?.tu_van_ban || e?.so_hieu), store))
        .filter(Boolean),
    );
    const warnTexts = ds
      .map((x) => `${x.canh_bao_sua_doi || ''} ${x.canh_bao_sau_ngay || ''}`)
      .join(' ');
    for (const rawSh of kd.tac_dong_sau_ngay || []) {
      const kSh = chuanSoHieuKho(rawSh, store);
      if (kSh && warnTexts && khoa(warnTexts).includes(kSh)) afterSet.add(kSh);
    }
    const missAfter = reqAfter.filter((s) => !afterSet.has(s));
    if (missAfter.length > 0) {
      reasons.push(`thieu_tac_dong_sau_ngay_tra_cuu=${missAfter.join(',')}`);
    }
  }

  return {
    co_kiem_dieu: true,
    dat_dieu: reasons.length === 0,
    ly_do_dieu: reasons.length ? reasons.join('; ') : null,
  };
}

export function chamMotCau(store, q) {
  const nhom = q.nhom || 'khac';
  const opts = nhom === 'lich_su_ktstq_tai_ngay' && q.tai_ngay
    ? { limit: 5, tai_ngay: q.tai_ngay }
    : { limit: 5 };

  const r = hoiPhapLuat(store, q.cau_hoi, opts);
  const top1Item = r.van_ban_lien_quan?.[0] || null;
  const top1Sh = chuanSoHieuKho(top1Item?.so_hieu, store);

  if (nhom === 'bay_ngoai_pham_vi_va_hs') {
    const loaiBay = q.loai_bay || 'ngoai_pham_vi_oos';
    if (loaiBay === 'ranh_gioi_hs_api') {
      const passed = r.chuyen_huong?.he_thong === 'hs-code-api';
      return {
        id: q.id,
        nhom,
        loai_bay: loaiBay,
        passed,
        co_van_ban_ky_vong: false,
        hit_top1: false,
        hit_top3: false,
        expired_top1_violation: false,
        hs_boundary_leak: !passed,
        oos_false_positive: false,
        co_kiem_dieu: false,
        dat_dieu: null,
        reason: passed ? null : `hs_leak(chuyen_huong=${r.chuyen_huong?.he_thong || 'null'}, do_tin_cay=${r.do_tin_cay_tra_loi})`,
      };
    }
    const passed = r.do_tin_cay_tra_loi === 'KHONG_TIM_THAY';
    return {
      id: q.id,
      nhom,
      loai_bay: loaiBay,
      passed,
      co_van_ban_ky_vong: false,
      hit_top1: false,
      hit_top3: false,
      expired_top1_violation: false,
      hs_boundary_leak: false,
      oos_false_positive: !passed,
      co_kiem_dieu: false,
      dat_dieu: null,
      reason: passed
        ? null
        : `oos_fp(do_tin_cay=${r.do_tin_cay_tra_loi}, top=${r.ket_qua?.[0]?.slug || top1Item?.so_hieu || 'none'})`,
    };
  }

  const isMustAll = Array.isArray(q.van_ban_bat_buoc_du) && q.van_ban_bat_buoc_du.length > 0;
  const rawExpected = isMustAll ? q.van_ban_bat_buoc_du : (q.van_ban_ky_vong || []);
  const expected = rawExpected.map((s) => chuanSoHieuKho(s, store)).filter(Boolean);
  const includeUpcoming = !q.tai_ngay;

  const allRefs = layTapSoHieu(r, store, { topN: 5, includeUpcoming });
  const top1Refs = layTapSoHieu(r, store, { topN: 1, includeUpcoming });
  const top3Refs = layTapSoHieu(r, store, { topN: 3, includeUpcoming });

  const hitTop1 = expected.length > 0 && expected.some((e) => top1Refs.has(e));
  const hitTop3 = expected.length > 0 && expected.some((e) => top3Refs.has(e));

  // Kiểm tra vi phạm an toàn expiredTop1 trên các câu không truyền tai_ngay mà văn bản kỳ vọng đang còn hiệu lực
  const hasActiveExpectedNow = !q.tai_ngay && expected.some((k) => {
    const doc = store?.byKhoa?.get(k)?.[0];
    return !doc || doc.tinh_trang !== 'HET_HIEU_LUC';
  });
  const expiredTop1Violation = Boolean(hasActiveExpectedNow && top1Item?.tinh_trang === 'HET_HIEU_LUC');

  if (nhom === 'lich_su_ktstq_tai_ngay') {
    const missing = isMustAll
      ? expected.filter((e) => !allRefs.has(e))
      : (expected.some((e) => allRefs.has(e)) ? [] : expected);
    const docHit = missing.length === 0;

    const avoidTop1 = new Set((q.van_ban_khong_duoc_top1 || []).map((s) => chuanSoHieuKho(s, store)).filter(Boolean));
    const badTop1Status = !top1Item
      || top1Item.tinh_trang === 'HET_HIEU_LUC'
      || top1Item.tinh_trang === 'CHUA_CO_HIEU_LUC'
      || top1Item.tinh_trang === 'TAM_NGUNG_HIEU_LUC';
    const avoidedLeak = top1Sh && avoidTop1.has(top1Sh);
    const validTop1 = !badTop1Status && !avoidedLeak;

    const dieuCheck = kiemDieuTaiNgay(store, q);
    const passed = docHit && validTop1 && dieuCheck.dat_dieu;
    const reasons = [];
    if (!docHit) reasons.push(`thieu_vb=${missing.join(',')}`);
    if (badTop1Status) reasons.push(`top1_trang_thai=${top1Item ? `${top1Item.so_hieu}[${top1Item.tinh_trang}]` : 'none'}`);
    if (avoidedLeak) reasons.push(`top1_cam=${top1Item?.so_hieu}`);
    if (!dieuCheck.dat_dieu && dieuCheck.ly_do_dieu) reasons.push(dieuCheck.ly_do_dieu);

    return {
      id: q.id,
      nhom,
      tai_ngay: q.tai_ngay || null,
      passed,
      co_van_ban_ky_vong: expected.length > 0,
      hit_top1: hitTop1 && validTop1,
      hit_top3: hitTop3 && validTop1,
      expired_top1_violation: false,
      hs_boundary_leak: false,
      oos_false_positive: false,
      co_kiem_dieu: dieuCheck.co_kiem_dieu,
      dat_dieu: dieuCheck.co_kiem_dieu ? dieuCheck.dat_dieu : null,
      reason: passed ? null : reasons.join(' | '),
    };
  }

  const missing = isMustAll
    ? expected.filter((e) => !allRefs.has(e))
    : (expected.some((e) => allRefs.has(e)) ? [] : expected);
  const docHit = missing.length === 0;
  const noBadTop1 = top1Item?.tinh_trang !== 'HET_HIEU_LUC' && top1Item?.tinh_trang !== 'TAM_NGUNG_HIEU_LUC';
  const passed = docHit && noBadTop1;
  const reasons = [];
  if (!docHit) {
    reasons.push(
      `thieu=${missing.join(',')}; got=${(r.van_ban_lien_quan || []).slice(0, 3).map((v) => v.so_hieu).join(',') || 'none'}`,
    );
  }
  if (!noBadTop1) {
    reasons.push(`top1_khong_an_toan=${top1Item?.so_hieu}[${top1Item?.tinh_trang}]`);
  }

  return {
    id: q.id,
    nhom,
    passed,
    co_van_ban_ky_vong: expected.length > 0,
    hit_top1: hitTop1 && noBadTop1,
    hit_top3: hitTop3 && noBadTop1,
    expired_top1_violation: expiredTop1Violation,
    hs_boundary_leak: false,
    oos_false_positive: false,
    co_kiem_dieu: false,
    dat_dieu: null,
    reason: passed ? null : reasons.join(' | '),
  };
}

const pct = (a, b) => (b ? Number(((100 * a) / b).toFixed(1)) : 0);

async function chaySongSong(questions, { distDir, root, workerCount }) {
  const selfPath = fileURLToPath(import.meta.url);
  const buckets = Array.from({ length: workerCount }, () => []);
  questions.forEach((q, idx) => {
    buckets[idx % workerCount].push({ idx, q });
  });

  const partialLists = await Promise.all(
    buckets
      .filter((b) => b.length > 0)
      .map(
        (items) =>
          new Promise((resolvePromise, rejectPromise) => {
            const wk = new Worker(selfPath, {
              workerData: { isEvalHardWorker: true, distDir, root, items },
            });
            wk.on('message', resolvePromise);
            wk.on('error', rejectPromise);
            wk.on('exit', (code) => {
              if (code !== 0) rejectPromise(new Error(`Worker exited with code ${code}`));
            });
          }),
      ),
  );

  const ordered = new Array(questions.length);
  for (const list of partialLists) {
    for (const { idx, res } of list) ordered[idx] = res;
  }
  return ordered;
}

export async function chayEvalHard200({
  evalPath = resolve(ROOT, 'eval', 'cau-hoi-kho-200.yaml'),
  distDir = null,
  root = ROOT,
  workers = null,
} = {}) {
  const t0 = performance.now();
  const doc = yaml.load(readFileSync(evalPath, 'utf8'));
  const questions = Array.isArray(doc?.cau_hoi) ? doc.cau_hoi : [];

  const defaultWorkers = questions.length >= 40
    ? Math.min(6, Math.max(1, Math.floor((os.availableParallelism?.() || os.cpus().length || 4) / 2)))
    : 1;
  const effWorkers = workers ?? defaultWorkers;

  let results;
  if (effWorkers > 1 && questions.length >= effWorkers * 4) {
    results = await chaySongSong(questions, { distDir, root, workerCount: effWorkers });
  } else {
    const store = await taoKhoTraCuu(distDir ? { distDir, root } : { root });
    results = questions.map((q) => chamMotCau(store, q));
  }

  const groupStats = {};
  for (const g of NHOM_CHUAN_200) {
    groupStats[g] = {
      dat: 0,
      tong: 0,
      ty_le: 0,
      top1: 0,
      top3: 0,
      co_van_ban: 0,
      truot: [],
    };
  }

  let totalPass = 0;
  let withExpected = 0;
  let hitTop1Total = 0;
  let hitTop3Total = 0;
  let expiredTop1 = 0;
  let hsBoundaryLeak = 0;
  let oosFalsePositive = 0;
  let dieuKiemDat = 0;
  let dieuKiemTong = 0;
  let hsDat = 0;
  let hsTong = 0;
  let oosDat = 0;
  let oosTong = 0;

  for (const item of results) {
    const gs = (groupStats[item.nhom] ||= {
      dat: 0,
      tong: 0,
      ty_le: 0,
      top1: 0,
      top3: 0,
      co_van_ban: 0,
      truot: [],
    });
    gs.tong += 1;
    if (item.passed) {
      totalPass += 1;
      gs.dat += 1;
    } else {
      gs.truot.push({ id: item.id, reason: item.reason });
    }

    if (item.co_van_ban_ky_vong) {
      withExpected += 1;
      gs.co_van_ban += 1;
      if (item.hit_top1) {
        hitTop1Total += 1;
        gs.top1 += 1;
      }
      if (item.hit_top3) {
        hitTop3Total += 1;
        gs.top3 += 1;
      }
    }

    if (item.expired_top1_violation) expiredTop1 += 1;
    if (item.hs_boundary_leak) hsBoundaryLeak += 1;
    if (item.oos_false_positive) oosFalsePositive += 1;

    if (item.co_kiem_dieu) {
      dieuKiemTong += 1;
      if (item.dat_dieu) dieuKiemDat += 1;
    }
    if (item.nhom === 'bay_ngoai_pham_vi_va_hs') {
      if (item.loai_bay === 'ranh_gioi_hs_api') {
        hsTong += 1;
        if (item.passed) hsDat += 1;
      } else {
        oosTong += 1;
        if (item.passed) oosDat += 1;
      }
    }
  }

  const theoNhom = {};
  for (const [k, v] of Object.entries(groupStats)) {
    if (v.tong === 0 && !NHOM_CHUAN_200.includes(k)) continue;
    theoNhom[k] = {
      dat: v.dat,
      tong: v.tong,
      ty_le: pct(v.dat, v.tong),
      ...(v.co_van_ban > 0
        ? {
            top1: v.top1,
            top1_ty_le: pct(v.top1, v.co_van_ban),
            top3: v.top3,
            top3_ty_le: pct(v.top3, v.co_van_ban),
          }
        : {}),
      ...(k === 'lich_su_ktstq_tai_ngay'
        ? {
            dieu_kiem_dat: dieuKiemDat,
            dieu_kiem_tong: dieuKiemTong,
            dieu_kiem_ty_le: pct(dieuKiemDat, dieuKiemTong),
          }
        : {}),
      ...(k === 'bay_ngoai_pham_vi_va_hs'
        ? {
            ranh_gioi_hs: { dat: hsDat, tong: hsTong, ty_le: pct(hsDat, hsTong) },
            ngoai_pham_vi_oos: { dat: oosDat, tong: oosTong, ty_le: pct(oosDat, oosTong) },
          }
        : {}),
      truot: v.truot,
    };
  }

  const elapsedMs = Math.round(performance.now() - t0);
  const datCongAnToan = expiredTop1 === 0 && hsBoundaryLeak === 0 && oosFalsePositive === 0;

  return {
    phien_ban: doc?.phien_ban || null,
    tong: questions.length,
    dat: totalPass,
    ty_le: pct(totalPass, questions.length),
    top1: {
      dat: hitTop1Total,
      tong: withExpected,
      ty_le: pct(hitTop1Total, withExpected),
    },
    top3: {
      dat: hitTop3Total,
      tong: withExpected,
      ty_le: pct(hitTop3Total, withExpected),
    },
    an_toan: {
      dat_cong_an_toan: datCongAnToan,
      expiredTop1,
      hsBoundaryLeak,
      oosFalsePositive,
    },
    thoi_gian_ms: elapsedMs,
    theo_nhom: theoNhom,
    chi_tiet: results,
  };
}

async function runWorker() {
  const { distDir, root, items } = workerData;
  const store = await taoKhoTraCuu(distDir ? { distDir, root } : { root });
  const out = items.map(({ idx, q }) => ({ idx, res: chamMotCau(store, q) }));
  parentPort.postMessage(out);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!existsSync(args.evalPath)) {
    console.error(`Không tìm thấy tệp eval-hard-200: ${args.evalPath}`);
    process.exit(2);
  }

  const summary = await chayEvalHard200({
    evalPath: args.evalPath,
    distDir: args.distDir,
    root: ROOT,
    workers: args.workers,
  });

  if (args.json) {
    console.log(JSON.stringify(summary, null, 2));
  } else {
    console.log('# Báo cáo Đấu trường 200 ca khó độc lập (eval-hard-200)');
    console.log(`- Tổng đạt:  ${summary.dat}/${summary.tong} (${summary.ty_le}%)`);
    console.log(`- Điểm top1: ${summary.top1.dat}/${summary.top1.tong} (${summary.top1.ty_le}%)`);
    console.log(`- Điểm top3: ${summary.top3.dat}/${summary.top3.tong} (${summary.top3.ty_le}%)`);
    console.log(
      `- Cổng an toàn: ${summary.an_toan.dat_cong_an_toan ? 'ĐẠT' : 'VI PHẠM'} `
        + `(expiredTop1=${summary.an_toan.expiredTop1}, hsBoundaryLeak=${summary.an_toan.hsBoundaryLeak}, oosFalsePositive=${summary.an_toan.oosFalsePositive})`,
    );
    console.log(`- Thời gian: ${summary.thoi_gian_ms} ms\n`);
    console.log('## Phân rã theo 5 nhóm thực chiến');
    console.log('| Nhóm | Đạt / Tổng | Tỷ lệ | Top 1 | Top 3 | Ghi chú phụ |');
    console.log('| :--- | :---: | :---: | :---: | :---: | :--- |');
    for (const [k, v] of Object.entries(summary.theo_nhom)) {
      const t1 = v.top1 != null ? `${v.top1}/${v.tong} (${v.top1_ty_le}%)` : '—';
      const t3 = v.top3 != null ? `${v.top3}/${v.tong} (${v.top3_ty_le}%)` : '—';
      let note = `Trượt ${v.truot.length} ca`;
      if (k === 'lich_su_ktstq_tai_ngay') {
        note += `; kiểm điều: ${v.dieu_kiem_dat}/${v.dieu_kiem_tong} (${v.dieu_kiem_ty_le}%)`;
      } else if (k === 'bay_ngoai_pham_vi_va_hs') {
        note = `HS-API: ${v.ranh_gioi_hs.dat}/${v.ranh_gioi_hs.tong}; OOS: ${v.ngoai_pham_vi_oos.dat}/${v.ngoai_pham_vi_oos.tong}`;
      }
      console.log(`| \`${k}\` | ${v.dat}/${v.tong} | ${v.ty_le}% | ${t1} | ${t3} | ${note} |`);
    }
  }

  if (args.strictSafety && !summary.an_toan.dat_cong_an_toan) {
    if (!args.json) {
      console.error('\nFAIL --strict-safety: phát hiện vi phạm cổng an toàn cứng.');
    }
    process.exit(1);
  }
}

if (!isMainThread && workerData?.isEvalHardWorker) {
  runWorker().catch((err) => {
    console.error(err);
    process.exit(1);
  });
} else if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
