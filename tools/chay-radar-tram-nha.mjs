#!/usr/bin/env node
// Công cụ chạy trạm radar từ máy có IP Việt Nam cho 2 trạm nhạy IP nước ngoài:
//   1. Cổng Hải quan (`customs.gov.vn`) qua Chromium headless tuần tự (dừng ngay nếu gặp CAPTCHA/Turnstile).
//   2. Cục Phòng vệ thương mại (`pvtm.gov.vn`).
//
// Quy tắc an toàn:
//   - Kiểm tra sẵn Chrome/Chromium/Playwright cục bộ; nếu thiếu Playwright thì in hướng dẫn sạch mã `THIEU_PLAYWRIGHT`.
//   - TUYỆT ĐỐI KHÔNG vượt/giải CAPTCHA hay Turnstile.
//   - Khi truyền `--cap-nhat-issue`, gọi `tools/suc-khoe.mjs --loai tram-hai-quan --cap-nhat-issue` để cập nhật Issue #1125.
//
// Cách dùng:
//   node tools/chay-radar-tram-nha.mjs [--bo-qua-json <file>] [--da-bao-json <file>]
//                                      [--cap-nhat-issue] [--repo <owner/repo>] [--tieu-de <title>]
//                                      [--json] [--markdown <file|->] [--khong-chan-mang] [--root <dir>]
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, napSo } from './lib/registry.mjs';
import {
  NGUON_PVTM,
  TIMEOUT_MS,
  USER_AGENT,
  docTrangPvtm,
  phanTichMucRadar,
} from './radar-luat-moi.mjs';
import {
  MIN_DELAY_GIUA_TRANG_MS,
  NGUON_HAI_QUAN_VB_MOI,
  chayTramHaiQuanHeadless,
  phatHienChanCaptcha,
} from './tram-hai-quan-headless.mjs';

const DUONG_DAN_TRINH_DUYET_MAC_DINH = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
];

export function timTrinhDuyetCucBo(candidates = DUONG_DAN_TRINH_DUYET_MAC_DINH) {
  for (const p of candidates) {
    if (p && existsSync(p)) return p;
  }
  return null;
}

export function taoHuongDanThieuPlaywright({ browserPath = null } = {}) {
  const lines = [
    '[THIEU_PLAYWRIGHT] Máy hiện thiếu gói Node `playwright` hoặc trình duyệt Chromium của Playwright để chạy quét Cổng Hải quan (`customs.gov.vn`).',
    'Hướng dẫn cài đặt an toàn (không sửa `package.json` của kho):',
    '  npm install --no-save playwright && npx playwright install chromium',
  ];
  if (browserPath) {
    lines.push(`Ghi nhận trình duyệt cục bộ sẵn có tại: ${browserPath}`);
  }
  return lines.join('\n');
}

async function quetPvtmCucBo({ root, daBao, boQuaData, fetchFn }) {
  try {
    const res = await fetchFn(NGUON_PVTM, {
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'vi-VN,vi;q=0.9,en;q=0.8',
      },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res || !res.ok) {
      return {
        tram: 'pvtm',
        trang_thai: 'LOI_TRAM',
        loi: `HTTP ${res?.status || 'UNKNOWN'} ${res?.statusText || ''}`.trim(),
        moi: [],
        tong_muc_tho: 0,
      };
    }
    const html = await res.text();
    const ktCaptcha = phatHienChanCaptcha({ html, url: NGUON_PVTM, status: res.status });
    if (ktCaptcha.biChan) {
      return {
        tram: 'pvtm',
        trang_thai: 'BI_CHAN_CAPTCHA',
        loi: `BI_CHAN_CAPTCHA: ${ktCaptcha.chiTiet}`,
        moi: [],
        tong_muc_tho: 0,
      };
    }
    const rawItems = docTrangPvtm(html, NGUON_PVTM);
    const kq = phanTichMucRadar(rawItems, { so: napSo(root), daBao, boQua: boQuaData });
    return {
      tram: 'pvtm',
      trang_thai: 'OK',
      loi: null,
      tong_muc_tho: rawItems.length,
      ...kq,
    };
  } catch (err) {
    return {
      tram: 'pvtm',
      trang_thai: 'LOI_TRAM',
      loi: err?.message || String(err),
      moi: [],
      tong_muc_tho: 0,
    };
  }
}

export async function chayRadarTramNha({
  root = ROOT,
  urls = [NGUON_HAI_QUAN_VB_MOI],
  daBaoJson = null,
  boQua = undefined,
  boQuaJson = undefined,
  delayMs = MIN_DELAY_GIUA_TRANG_MS,
  thuThapTrangFn = null,
  playwrightLoader = () => import('playwright'),
  fetchFn = fetch,
  browserCandidates = DUONG_DAN_TRINH_DUYET_MAC_DINH,
} = {}) {
  const browserPath = timTrinhDuyetCucBo(browserCandidates);

  let daBao = null;
  if (daBaoJson && existsSync(daBaoJson)) {
    daBao = JSON.parse(readFileSync(daBaoJson, 'utf8'));
  }

  let boQuaData = null;
  if (boQua !== undefined) {
    boQuaData = boQua;
  } else if (typeof boQuaJson === 'string' && boQuaJson && existsSync(boQuaJson)) {
    boQuaData = JSON.parse(readFileSync(boQuaJson, 'utf8'));
  } else {
    const macDinhBoQua = resolve(root, 'data/radar-bo-qua.json');
    if (existsSync(macDinhBoQua)) {
      boQuaData = JSON.parse(readFileSync(macDinhBoQua, 'utf8'));
    }
  }

  const kqCustoms = await chayTramHaiQuanHeadless({
    urls,
    root,
    daBaoJson,
    boQua: boQuaData,
    delayMs,
    thuThapTrangFn,
    playwrightLoader,
  });

  const kqPvtm = await quetPvtmCucBo({ root, daBao, boQuaData, fetchFn });

  const tramThanhCong = [...(kqCustoms.tram_thanh_cong || [])];
  const loiTram = [...(kqCustoms.loi_tram || [])];
  const canhBaoTram = [...(kqCustoms.canh_bao_tram || [])];

  if (kqPvtm.trang_thai === 'OK') {
    tramThanhCong.push('pvtm');
  } else if (kqPvtm.trang_thai === 'BI_CHAN_CAPTCHA') {
    loiTram.push({ tram: 'pvtm', url: NGUON_PVTM, ma: 'BI_CHAN_CAPTCHA', loi: kqPvtm.loi });
  } else {
    loiTram.push({ tram: 'pvtm', url: NGUON_PVTM, ma: 'LOI_TRAM', loi: kqPvtm.loi });
  }

  const moi = [...(kqCustoms.moi || []), ...(kqPvtm.moi || [])];
  const tongMucTho = (kqCustoms.tong_muc_tho || 0) + (kqPvtm.tong_muc_tho || 0);
  const tongSauTrung =
    (kqCustoms.thong_ke?.tong_sau_trung || 0) +
    ((kqPvtm.moi?.length || 0) +
      (kqPvtm.bo_qua_da_co?.length || 0) +
      (kqPvtm.bo_qua_da_bao?.length || 0) +
      (kqPvtm.bo_qua_loai_tru?.length || 0) +
      (kqPvtm.ngoai_pham_vi?.length || 0));

  const thieuPlaywright = kqCustoms.trang_thai === 'THIEU_PLAYWRIGHT';
  const trangThai = thieuPlaywright
    ? 'THIEU_PLAYWRIGHT'
    : kqCustoms.trang_thai === 'BI_CHAN_CAPTCHA' || kqPvtm.trang_thai === 'BI_CHAN_CAPTCHA'
      ? 'BI_CHAN_CAPTCHA'
      : tramThanhCong.length > 0
        ? 'OK'
        : 'LOI_TRAM';

  return {
    thoi_gian: new Date().toISOString(),
    trang_thai: trangThai,
    trinh_duyet_cuc_bo: browserPath,
    huong_dan_playwright: thieuPlaywright ? taoHuongDanThieuPlaywright({ browserPath }) : null,
    tram_thanh_cong: tramThanhCong,
    loi_tram: loiTram,
    canh_bao_tram: canhBaoTram,
    tong_muc_tho: tongMucTho,
    thong_ke: {
      tong_sau_trung: tongSauTrung,
      moi: moi.length,
      customs_moi: kqCustoms.moi?.length || 0,
      pvtm_moi: kqPvtm.moi?.length || 0,
    },
    customs: kqCustoms,
    pvtm: kqPvtm,
    moi,
  };
}

export function dinhDangMarkdownTramNha(kq) {
  const lines = [
    `## Radar Trạm Nhà IP Việt Nam (${(kq?.thoi_gian || new Date().toISOString()).slice(0, 10)})`,
    '',
    `- **Trạng thái tổng**: \`${kq?.trang_thai || 'UNKNOWN'}\``,
    `- **Trình duyệt cục bộ phát hiện**: ${kq?.trinh_duyet_cuc_bo ? `\`${kq.trinh_duyet_cuc_bo}\`` : '_chưa phát hiện_'}`,
    `- **Trạm thành công**: ${kq?.tram_thanh_cong?.length ? kq.tram_thanh_cong.map((t) => `\`${t}\``).join(', ') : '_không có_'}`,
    `- **Tổng mục thô**: ${kq?.tong_muc_tho ?? 0} · **Mới thuộc phạm vi**: ${kq?.thong_ke?.moi ?? 0} (Hải quan: ${kq?.thong_ke?.customs_moi ?? 0}, PVTM: ${kq?.thong_ke?.pvtm_moi ?? 0})`,
  ];

  if (kq?.huong_dan_playwright) {
    lines.push('');
    lines.push('### Hướng dẫn Playwright (`THIEU_PLAYWRIGHT`)');
    lines.push('```text');
    lines.push(kq.huong_dan_playwright);
    lines.push('```');
  }

  const canhBao = [...(kq?.loi_tram || []), ...(kq?.canh_bao_tram || [])];
  if (canhBao.length) {
    lines.push('');
    lines.push('### Cảnh báo / Lỗi trạm');
    for (const c of canhBao) {
      lines.push(`- \`${c.ma || c.tram}\` (${c.url || ''}): ${c.loi || ''}`);
    }
  }

  lines.push('');
  lines.push(`### Văn bản mới (${kq?.moi?.length || 0})`);
  if (!kq?.moi?.length) {
    lines.push('_Không phát hiện văn bản mới nào thuộc phạm vi chưa có trong sổ._');
  } else {
    for (const v of kq.moi) {
      lines.push(`- [ ] **${v.soHieu || '(không rõ số)'}** — ${v.moTa} ([nguồn](${v.url}))`);
    }
  }
  return `${lines.join('\n')}\n`;
}

export function docThamSoCli(argv) {
  const opts = {
    boQuaJson: undefined,
    daBaoJson: null,
    capNhatIssue: false,
    repo: process.env.GITHUB_REPOSITORY || 'ozvietnam/oz-wiki-plhq',
    tieuDe: 'Sức khoẻ vận hành (tự động)',
    json: false,
    markdown: null,
    khongChanMang: false,
    root: ROOT,
    help: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--json') opts.json = true;
    else if (a === '--cap-nhat-issue') opts.capNhatIssue = true;
    else if (a === '--khong-chan-mang') opts.khongChanMang = true;
    else if (a === '--help' || a === '-h') opts.help = true;
    else if (a === '--bo-qua-json' && argv[i + 1]) opts.boQuaJson = argv[++i];
    else if (a.startsWith('--bo-qua-json=')) opts.boQuaJson = a.slice('--bo-qua-json='.length);
    else if (a === '--da-bao-json' && argv[i + 1]) opts.daBaoJson = argv[++i];
    else if (a.startsWith('--da-bao-json=')) opts.daBaoJson = a.slice('--da-bao-json='.length);
    else if (a === '--repo' && argv[i + 1]) opts.repo = argv[++i];
    else if (a.startsWith('--repo=')) opts.repo = a.slice('--repo='.length);
    else if (a === '--tieu-de' && argv[i + 1]) opts.tieuDe = argv[++i];
    else if (a.startsWith('--tieu-de=')) opts.tieuDe = a.slice('--tieu-de='.length);
    else if (a === '--markdown') opts.markdown = argv[++i] ?? '-';
    else if (a.startsWith('--markdown=')) opts.markdown = a.slice('--markdown='.length);
    else if (a === '--root' && argv[i + 1]) opts.root = resolve(argv[++i]);
    else if (a.startsWith('--root=')) opts.root = resolve(a.slice('--root='.length));
  }
  return opts;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const opts = docThamSoCli(process.argv.slice(2));
  if (opts.help) {
    console.log(
      'Cách dùng: node tools/chay-radar-tram-nha.mjs [--bo-qua-json <file>] [--da-bao-json <file>] [--cap-nhat-issue] [--repo <owner/repo>] [--tieu-de <title>] [--json] [--markdown <file|->] [--khong-chan-mang] [--root <dir>]',
    );
    process.exit(0);
  }

  try {
    const kq = await chayRadarTramNha({
      root: opts.root,
      boQuaJson: opts.boQuaJson,
      daBaoJson: opts.daBaoJson,
    });

    if (kq.huong_dan_playwright) {
      console.error(kq.huong_dan_playwright);
    }

    if (opts.capNhatIssue) {
      const tmp = mkdtempSync(join(tmpdir(), 'tram-nha-'));
      try {
        const outJson = join(tmp, 'tram-hai-quan.json');
        writeFileSync(outJson, JSON.stringify(kq.customs, null, 2), 'utf8');
        execFileSync(
          process.execPath,
          [
            join(ROOT, 'tools', 'suc-khoe.mjs'),
            '--loai',
            'tram-hai-quan',
            '--tu-json',
            outJson,
            '--cap-nhat-issue',
            '--repo',
            opts.repo,
            '--tieu-de',
            opts.tieuDe,
          ],
          { encoding: 'utf8', stdio: 'inherit' },
        );
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    }

    if (opts.markdown) {
      const md = dinhDangMarkdownTramNha(kq);
      if (opts.markdown === '-') {
        if (!opts.json) process.stdout.write(md);
      } else {
        mkdirSync(dirname(opts.markdown), { recursive: true });
        writeFileSync(opts.markdown, md, 'utf8');
      }
    }

    if (opts.json) {
      console.log(JSON.stringify(kq, null, 2));
    } else if (opts.markdown !== '-') {
      console.log(
        `Radar trạm nhà (${kq.trang_thai}): trạm OK=[${kq.tram_thanh_cong.join(', ') || 'không có'}] · tổng thô=${kq.tong_muc_tho} · mới=${kq.thong_ke.moi}`,
      );
    }

    if (kq.trang_thai === 'LOI_TRAM' && !opts.khongChanMang) {
      process.exit(1);
    }
  } catch (err) {
    console.error(`LỖI: ${err.message}`);
    process.exit(1);
  }
}
