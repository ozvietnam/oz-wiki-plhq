#!/usr/bin/env node
// Bộ phát sự kiện mỏng (CloudEvents 1.0 + HMAC-SHA256) sau mỗi lần phát hành bảng thay đổi `bang-thay-doi@1`.
// Hỗ trợ dispatch tới hs-code-api (`plhq-updated`) và webhook cho ozplugin / erp-xnk / website nội dung (Q2-2).
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { LUOC_DO_PHIEN_BAN, homNay } from './lib/registry.mjs';

export const CHUAN_SU_KIEN = 'plhq-thay-doi@1';
export const LOAI_SU_KIEN = 'oz.plhq.bang-thay-doi.published';
const RE_URL_HTTP = /^https?:\/\/.+/i;

/** Ký HMAC-SHA256 chuỗi payload JSON thô theo chuẩn header `X-OZ-Signature-256: sha256=<hex>`. */
export function kyHmacSha256(rawBody, secret) {
  if (!secret || typeof secret !== 'string') {
    throw new Error('Thiếu bí mật HMAC để ký webhook.');
  }
  const bodyStr = typeof rawBody === 'string' ? rawBody : JSON.stringify(rawBody ?? {});
  const digest = createHmac('sha256', secret).update(bodyStr, 'utf8').digest('hex');
  return `sha256=${digest}`;
}

/** Xác thực chữ ký `X-OZ-Signature-256` an toàn thời gian (`timingSafeEqual`). */
export function xacThucChuKyWebhook(rawBody, signatureHeader, secret) {
  if (!secret || typeof signatureHeader !== 'string' || !signatureHeader.startsWith('sha256=')) {
    return false;
  }
  const expected = kyHmacSha256(rawBody, secret);
  const a = Buffer.from(signatureHeader, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/** Tạo gói sự kiện mỏng CloudEvents 1.0 (`0` dữ liệu cá nhân, chỉ mang URL & thống kê biến động). */
export function taoGoiSuKienThayDoi({
  bangThayDoi = null,
  sha = process.env.GITHUB_SHA || null,
  releaseTag = process.env.RELEASE_TAG || null,
  manifestUrl = process.env.MANIFEST_URL || null,
  bangThayDoiUrl = process.env.BANG_THAY_DOI_URL || null,
  bangThayDoiSha256 = process.env.BANG_THAY_DOI_SHA256 || null,
  repo = process.env.GITHUB_REPOSITORY || 'ozvietnam/oz-wiki-plhq',
  time = new Date().toISOString(),
  eventId = randomUUID(),
} = {}) {
  const maHsTop = (bangThayDoi?.ma_hs_anh_huong || []).slice(0, 50).map((x) => x.ma_hs).filter(Boolean);
  const vbSet = new Set();
  for (const x of bangThayDoi?.doi_tinh_trang || []) {
    if (x?.so_hieu) vbSet.add(x.so_hieu);
  }
  for (const x of bangThayDoi?.van_ban_moi || []) {
    if (x?.so_hieu) vbSet.add(x.so_hieu);
  }
  for (const x of bangThayDoi?.dieu_khoan_bi_sua || []) {
    if (x?.so_hieu) vbSet.add(x.so_hieu);
  }

  return {
    specversion: '1.0',
    id: eventId,
    source: `https://github.com/${repo}`,
    type: LOAI_SU_KIEN,
    time,
    datacontenttype: 'application/json',
    chuan_su_kien: CHUAN_SU_KIEN,
    data: {
      sha,
      release_tag: releaseTag,
      luoc_do_phien_ban: bangThayDoi?.luoc_do_phien_ban || LUOC_DO_PHIEN_BAN,
      tu_phien_ban: bangThayDoi?.tu_phien_ban || null,
      den_phien_ban: bangThayDoi?.den_phien_ban || bangThayDoi?.phien_ban || homNay(),
      co_thay_doi: Boolean(bangThayDoi?.co_thay_doi),
      thong_ke: bangThayDoi?.thong_ke || {},
      manifest_url: manifestUrl,
      bang_thay_doi_url: bangThayDoiUrl,
      bang_thay_doi_sha256: bangThayDoiSha256,
      ma_hs_anh_huong_top: maHsTop,
      van_ban_thay_doi_top: [...vbSet].slice(0, 25),
    },
  };
}

async function guiHttpCoRetry(url, init, { fetchFn = fetch, maxRetry = 2, backoffMs = 400 } = {}) {
  let lastErr = null;
  for (let lan = 0; lan <= maxRetry; lan += 1) {
    try {
      const res = await fetchFn(url, init);
      if (res.ok) return { ok: true, status: res.status, lan_thu: lan + 1 };
      lastErr = new Error(`HTTP ${res.status}`);
    } catch (err) {
      lastErr = err;
    }
    if (lan < maxRetry) {
      await new Promise((r) => setTimeout(r, backoffMs * (lan + 1)));
    }
  }
  return { ok: false, loi: lastErr?.message || 'Loi gui HTTP' };
}

function docDanhSachWebhookTuEnv() {
  const ds = {
    ozplugin: process.env.OZPLUGIN_WEBHOOK_URL || '',
    erp_xnk: process.env.ERP_XNK_WEBHOOK_URL || '',
    content: process.env.CONTENT_WEBHOOK_URL || '',
  };
  const extraRaw = String(process.env.PLHQ_WEBHOOK_URLS || '').trim();
  if (!extraRaw) return ds;
  try {
    const parsed = JSON.parse(extraRaw);
    if (Array.isArray(parsed)) {
      parsed.forEach((u, i) => {
        if (u) ds[`plhq_webhook_${i + 1}`] = String(u);
      });
      return ds;
    }
    if (parsed && typeof parsed === 'object') {
      for (const [k, v] of Object.entries(parsed)) {
        if (v) ds[k] = String(v);
      }
      return ds;
    }
  } catch { /* đọc dạng danh sách phân tách bằng dấu phẩy hoặc khoảng trắng */ }
  extraRaw
    .split(/[,\s]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .forEach((u, i) => {
      ds[`plhq_webhook_${i + 1}`] = u;
    });
  return ds;
}

/** Phát sự kiện tới các hệ thống tiêu thụ đã cấu hình URL/Token; bỏ qua êm nếu chưa cấu hình. */
export async function phatSuKienThayDoi({
  bangThayDoi = null,
  sha = process.env.GITHUB_SHA || null,
  releaseTag = process.env.RELEASE_TAG || null,
  manifestUrl = process.env.MANIFEST_URL || null,
  bangThayDoiUrl = process.env.BANG_THAY_DOI_URL || null,
  bangThayDoiSha256 = process.env.BANG_THAY_DOI_SHA256 || null,
  hsCodeApiToken = process.env.HS_CODE_API_DISPATCH_TOKEN || '',
  hsCodeApiRepo = process.env.HS_CODE_API_REPO || 'ozvietnam/hs-code-api',
  webhooks = docDanhSachWebhookTuEnv(),
  hmacSecret = process.env.PLHQ_WEBHOOK_SECRET || process.env.OZ_WEBHOOK_HMAC_SECRET || '',
  dryRun = false,
  fetchFn = fetch,
} = {}) {
  const suKien = taoGoiSuKienThayDoi({
    bangThayDoi,
    sha,
    releaseTag,
    manifestUrl,
    bangThayDoiUrl,
    bangThayDoiSha256,
  });
  const ketQua = [];

  if (hsCodeApiToken) {
    const dispatchBody = JSON.stringify({
      event_type: 'plhq-updated',
      client_payload: {
        sha,
        release_tag: releaseTag,
        manifest_url: manifestUrl,
        bang_thay_doi_url: bangThayDoiUrl,
        bang_thay_doi_sha256: bangThayDoiSha256,
      },
    });
    if (dryRun) {
      ketQua.push({ dich: 'hs-code-api', che_do: 'dry_run', ok: true });
    } else {
      const kq = await guiHttpCoRetry(
        `https://api.github.com/repos/${hsCodeApiRepo}/dispatches`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${hsCodeApiToken}`,
            Accept: 'application/vnd.github+json',
            'Content-Type': 'application/json',
          },
          body: dispatchBody,
        },
        { fetchFn },
      );
      ketQua.push({ dich: 'hs-code-api', ...kq });
    }
  } else {
    ketQua.push({ dich: 'hs-code-api', trang_thai: 'BO_QUA_THIEU_TOKEN' });
  }

  const rawWebhookBody = JSON.stringify(suKien);
  for (const [tenDich, url] of Object.entries(webhooks || {})) {
    const u = String(url || '').trim();
    if (!u) {
      ketQua.push({ dich: tenDich, trang_thai: 'BO_QUA_CHUA_CAU_HINH' });
      continue;
    }
    if (!RE_URL_HTTP.test(u)) {
      ketQua.push({ dich: tenDich, ok: false, loi: `URL webhook không hợp lệ: ${u}` });
      continue;
    }
    if (dryRun) {
      ketQua.push({
        dich: tenDich,
        che_do: 'dry_run',
        ok: true,
        da_ky_hmac: Boolean(hmacSecret),
      });
      continue;
    }
    const headers = {
      'Content-Type': 'application/cloudevents+json; charset=utf-8',
      'X-OZ-Event': LOAI_SU_KIEN,
      ...(hmacSecret ? { 'X-OZ-Signature-256': kyHmacSha256(rawWebhookBody, hmacSecret) } : {}),
    };
    const kq = await guiHttpCoRetry(u, { method: 'POST', headers, body: rawWebhookBody }, { fetchFn });
    ketQua.push({ dich: tenDich, da_ky_hmac: Boolean(hmacSecret), ...kq });
  }

  return { su_kien: suKien, ket_qua: ketQua };
}

export function docThamSoCli(argv) {
  const opts = {
    bangThayDoi: null,
    dryRun: false,
    json: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--bang-thay-doi' && argv[i + 1]) opts.bangThayDoi = resolve(argv[++i]);
    else if (a === '--dry-run') opts.dryRun = true;
    else if (a === '--json') opts.json = true;
    else if (a === '-h' || a === '--help') opts.help = true;
  }
  return opts;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const opts = docThamSoCli(process.argv.slice(2));
  if (opts.help) {
    console.log('Cách dùng: node tools/phat-su-kien-thay-doi.mjs [--bang-thay-doi dist/bang-thay-doi.json] [--dry-run] [--json]');
    process.exit(0);
  }
  const btdPath = opts.bangThayDoi || resolve('dist', 'bang-thay-doi.json');
  const btd = existsSync(btdPath) ? JSON.parse(readFileSync(btdPath, 'utf8')) : null;
  const res = await phatSuKienThayDoi({ bangThayDoi: btd, dryRun: opts.dryRun });
  if (opts.json) {
    process.stdout.write(JSON.stringify(res, null, 2) + '\n');
  } else {
    for (const r of res.ket_qua) {
      const st = r.ok ? `OK (HTTP ${r.status || 'dry-run'})` : (r.trang_thai || `LOI: ${r.loi}`);
      console.log(`[phat-su-kien] ${r.dich}: ${st}`);
    }
  }
}
