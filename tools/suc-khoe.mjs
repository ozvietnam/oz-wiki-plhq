#!/usr/bin/env node
// CLI cập nhật bảng Sức khoẻ vận hành (V2/V3) từ JSON đầu ra của 5 việc theo lịch.
//   node tools/suc-khoe.mjs --loai <radar-va-hieu-luc|tram-hai-quan|tu-tai-toan-van|ngu-mo|bao-cao-tuan>
//                           [--tu-json <file>] [--nap-json <file>] [--body-cu <file>] [--ghi-markdown <file>]
//                           [--cap-nhat-issue] [--repo <owner/repo>] [--tieu-de <title>]
//                           [--in-actions] [--exit-on-loi] [--json]
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  CAP_NHAT_SUC_KHOE_TU_DU_LIEU,
  capNhatBangSucKhoe,
  docTrangThaiTuMarkdown,
  taoNoiDungTheSucKhoe,
  tinhTrangThaiSucKhoe,
} from './lib/suc-khoe.mjs';

export const TIEU_DE_MAC_DINH = 'Sức khoẻ vận hành (tự động)';

function chuanTenViec(loai) {
  const s = String(loai || '').trim();
  if (s === 'radar') return 'radar-va-hieu-luc';
  if (s === 'tram_hai_quan') return 'tram-hai-quan';
  if (s === 'tu_tai') return 'tu-tai-toan-van';
  if (s === 'ngu_mo') return 'ngu-mo';
  if (s === 'bao_cao_tuan') return 'bao-cao-tuan';
  return s;
}

export function docThamSoCli(argv) {
  const opts = {
    loai: null,
    tuJson: null,
    napJson: null,
    bodyCu: null,
    ghiMarkdown: null,
    capNhatIssue: false,
    repo: process.env.GITHUB_REPOSITORY || 'ozvietnam/oz-wiki-plhq',
    tieuDe: TIEU_DE_MAC_DINH,
    inActions: false,
    exitOnLoi: false,
    json: false,
    loiNhuCau: null,
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--loai' && argv[i + 1]) opts.loai = argv[++i];
    else if (a.startsWith('--loai=')) opts.loai = a.slice('--loai='.length);
    else if (a === '--tu-json' && argv[i + 1]) opts.tuJson = argv[++i];
    else if (a.startsWith('--tu-json=')) opts.tuJson = a.slice('--tu-json='.length);
    else if (a === '--nap-json' && argv[i + 1]) opts.napJson = argv[++i];
    else if (a.startsWith('--nap-json=')) opts.napJson = a.slice('--nap-json='.length);
    else if (a === '--body-cu' && argv[i + 1]) opts.bodyCu = argv[++i];
    else if (a.startsWith('--body-cu=')) opts.bodyCu = a.slice('--body-cu='.length);
    else if (a === '--ghi-markdown' && argv[i + 1]) opts.ghiMarkdown = argv[++i];
    else if (a.startsWith('--ghi-markdown=')) opts.ghiMarkdown = a.slice('--ghi-markdown='.length);
    else if (a === '--cap-nhat-issue') opts.capNhatIssue = true;
    else if (a === '--repo' && argv[i + 1]) opts.repo = argv[++i];
    else if (a.startsWith('--repo=')) opts.repo = a.slice('--repo='.length);
    else if (a === '--tieu-de' && argv[i + 1]) opts.tieuDe = argv[++i];
    else if (a.startsWith('--tieu-de=')) opts.tieuDe = a.slice('--tieu-de='.length);
    else if (a === '--in-actions') opts.inActions = true;
    else if (a === '--exit-on-loi') opts.exitOnLoi = true;
    else if (a === '--json') opts.json = true;
    else if (a === '--loi-nhu-cau' && argv[i + 1]) opts.loiNhuCau = argv[++i];
    else if (a.startsWith('--loi-nhu-cau=')) opts.loiNhuCau = a.slice('--loi-nhu-cau='.length);
    else if (a === '-h' || a === '--help') opts.help = true;
  }
  return opts;
}

function timHoacDocIssueHienTai({ repo, tieuDe }) {
  try {
    const out = execFileSync(
      'gh',
      [
        'issue', 'list',
        '--repo', repo,
        '--state', 'open',
        '--label', 'luong:do-tham',
        '--search', `in:title "${tieuDe}"`,
        '--limit', '10',
        '--json', 'number,title,body',
      ],
      { encoding: 'utf8', timeout: 15000 },
    );
    const ds = JSON.parse(out || '[]');
    return ds.find((it) => it.title === tieuDe) || null;
  } catch (err) {
    console.warn(`::warning::Không đọc được thẻ sức khoẻ trên GitHub (${err.message})`);
    return null;
  }
}

function capNhatLenGithubIssue({ repo, tieuDe, issueHienTai, markdownPath }) {
  try {
    if (issueHienTai?.number) {
      execFileSync(
        'gh',
        ['issue', 'edit', String(issueHienTai.number), '--repo', repo, '--body-file', markdownPath],
        { encoding: 'utf8', timeout: 15000 },
      );
      return issueHienTai.number;
    }
    const created = execFileSync(
      'gh',
      [
        'issue', 'create',
        '--repo', repo,
        '--title', tieuDe,
        '--label', 'luong:do-tham',
        '--body-file', markdownPath,
      ],
      { encoding: 'utf8', timeout: 15000 },
    );
    return created.trim();
  } catch (err) {
    console.warn(`::warning::Không cập nhật được thẻ sức khoẻ trên GitHub (${err.message})`);
    return null;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const opts = docThamSoCli(process.argv.slice(2));
  if (opts.help || !opts.loai) {
    console.log('Cách dùng: node tools/suc-khoe.mjs --loai <viec> [--tu-json <file>] [--nap-json <file>] [--body-cu <file>] [--ghi-markdown <file>] [--cap-nhat-issue] [--in-actions] [--exit-on-loi] [--json]');
    process.exit(opts.help ? 0 : 2);
  }

  const converter = CAP_NHAT_SUC_KHOE_TU_DU_LIEU[opts.loai];
  if (!converter) {
    console.error(`--loai không hợp lệ: ${opts.loai}`);
    process.exit(2);
  }

  const viecKey = chuanTenViec(opts.loai);
  let rawInput = {};
  let jsonReadError = null;
  if (opts.tuJson) {
    if (!existsSync(opts.tuJson)) {
      jsonReadError = `Không tìm thấy tệp JSON đầu ra (${opts.tuJson})`;
    } else {
      const txt = readFileSync(opts.tuJson, 'utf8').trim();
      if (!txt) {
        jsonReadError = `Tệp JSON đầu ra rỗng (${opts.tuJson})`;
      } else {
        try {
          rawInput = JSON.parse(txt);
        } catch (err) {
          jsonReadError = `Tệp JSON đầu ra không hợp lệ (${err.message})`;
        }
      }
    }
  }
  if (opts.loiNhuCau) {
    rawInput = { ...rawInput, nhu_cau_ok: false, nhu_cau_loi: opts.loiNhuCau };
  }

  let napData = null;
  if (opts.napJson && existsSync(opts.napJson)) {
    const napTxt = readFileSync(opts.napJson, 'utf8').trim();
    if (napTxt) {
      try {
        napData = JSON.parse(napTxt);
      } catch (err) {
        console.warn(`::warning::Không đọc được --nap-json (${opts.napJson}): ${err.message}`);
      }
    }
  }

  let bodyCu = '';
  let issueHienTai = null;
  if (opts.bodyCu && existsSync(opts.bodyCu)) {
    bodyCu = readFileSync(opts.bodyCu, 'utf8');
  } else if (opts.capNhatIssue) {
    issueHienTai = timHoacDocIssueHienTai({ repo: opts.repo, tieuDe: opts.tieuDe });
    bodyCu = issueHienTai?.body || '';
  }

  const bangCu = docTrangThaiTuMarkdown(bodyCu);
  const soLanTruoc = bangCu[viecKey]?.so_lan_canh_bao_lien_tiep || 0;
  const luc = new Date().toISOString();
  const banGhiMoi = jsonReadError
    ? {
        viec: viecKey,
        luc,
        con_viec: 0,
        da_xu_ly: 0,
        moi: 0,
        ...tinhTrangThaiSucKhoe({
          loiNguon: true,
          conViec: 0,
          daXuLy: 0,
          lyDo: [jsonReadError],
          soLanCanhBaoTruoc: soLanTruoc,
        }),
      }
    : converter(rawInput, { soLanCanhBaoTruoc: soLanTruoc, napData });
  const bangMoi = capNhatBangSucKhoe(bangCu, banGhiMoi);
  const markdown = taoNoiDungTheSucKhoe(bangMoi, { luc });

  const outMdPath = opts.ghiMarkdown ? resolve(opts.ghiMarkdown) : resolve('/tmp', `suc-khoe-${viecKey}.md`);
  if (opts.ghiMarkdown || opts.capNhatIssue) {
    mkdirSync(dirname(outMdPath), { recursive: true });
    writeFileSync(outMdPath, markdown, 'utf8');
  }

  let issueUpdated = null;
  if (opts.capNhatIssue) {
    issueUpdated = capNhatLenGithubIssue({
      repo: opts.repo,
      tieuDe: opts.tieuDe,
      issueHienTai,
      markdownPath: outMdPath,
    });
  }

  if (opts.inActions) {
    const tomTatLyDo = banGhiMoi.ly_do?.length ? banGhiMoi.ly_do.join('; ') : 'khong ro ly do';
    if (banGhiMoi.trang_thai === 'CANH_BAO') {
      console.log(`::warning::[suc-khoe:${viecKey}] CANH_BAO (${banGhiMoi.so_lan_canh_bao_lien_tiep}/3): ${tomTatLyDo}`);
    } else if (banGhiMoi.trang_thai === 'LOI') {
      console.log(`::error::[suc-khoe:${viecKey}] LOI (${banGhiMoi.so_lan_canh_bao_lien_tiep} lần cảnh báo liên tiếp): ${tomTatLyDo}`);
    }
  }

  if (opts.json) {
    console.log(JSON.stringify({ ban_ghi: banGhiMoi, bang: bangMoi, issue: issueUpdated }, null, 2));
  } else {
    console.log(
      `[suc-khoe] ${viecKey}: ${banGhiMoi.trang_thai} (con_viec=${banGhiMoi.con_viec}, da_xu_ly=${banGhiMoi.da_xu_ly}, moi=${banGhiMoi.moi}, lien_tiep=${banGhiMoi.so_lan_canh_bao_lien_tiep})`,
    );
  }

  if (opts.exitOnLoi && banGhiMoi.trang_thai === 'LOI') {
    process.exit(1);
  }
}
