// Kiểm thử đơn vị & toàn vẹn (offline 100%) cho `tools/xuat-wiki-tu-dream.mjs`:
// - Chặn xuất Dream nhắc văn bản chưa đăng ký, ranh giới hs-code-api hoặc lệch dấu vân tay SHA-256
// - Kết xuất chuẩn frontmatter Lumina (`sources`), trích dẫn `SHA-256` khớp byte và liên kết hợp lệ
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { tinhVanTay } from '../lib/van-tay.mjs';
import { xuatCacTrangWikiTuKhoDream } from '../xuat-wiki-tu-dream.mjs';

let pass = 0;
let fail = 0;
function check(name, cond, detail = '') {
  if (cond) {
    pass += 1;
    console.log(`PASS ${name}`);
  } else {
    fail += 1;
    console.error(`FAIL ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

const tmp = mkdtempSync(join(tmpdir(), 'test-xuat-dream-'));
try {
  mkdirSync(join(tmp, 'registry', 'van-ban'), { recursive: true });
  mkdirSync(join(tmp, 'data', 'dieu-khoan-day-du'), { recursive: true });
  mkdirSync(join(tmp, 'data', 'dream-de-xuat'), { recursive: true });
  mkdirSync(join(tmp, 'wiki', 'sources'), { recursive: true });
  mkdirSync(join(tmp, 'wiki', 'concepts'), { recursive: true });
  mkdirSync(join(tmp, 'wiki', 'summary'), { recursive: true });

  writeFileSync(join(tmp, 'registry', 'cay-xnk.yaml'), '- id: hai-quan\n  ten: Hải quan\n  con:\n    - id: thu-tuc\n      ten: Thủ tục\n');
  writeFileSync(join(tmp, 'registry', 'co-quan.yaml'), '[]\n');
  writeFileSync(join(tmp, 'registry', 'nguon-uy-tin.yaml'), 'A: []\nB: []\n');
  writeFileSync(join(tmp, 'wiki', 'summary', 'khung-thu-tuc-hai-quan.md'), '---\nid: khung-thu-tuc-hai-quan\ntitle: "Khung"\ntype: summary\ncreated: 2026-12-01\nupdated: 2026-12-01\ncovers: []\n---\n');
  writeFileSync(join(tmp, 'wiki', 'concepts', 'thu-tuc-hai-quan-xnk.md'), '---\nid: thu-tuc-hai-quan-xnk\ntitle: "Thủ tục"\ntype: concept\ncreated: 2026-12-01\nupdated: 2026-12-01\nkey_sources: []\nrelated_concepts: []\n---\n');

  const d1Text = 'Điều 1. Quy định về thủ tục khai báo điện tử hàng hóa xuất nhập khẩu.';
  const d1Sha = tinhVanTay(d1Text);

  writeFileSync(join(tmp, 'registry', 'van-ban', '01-2026-tt-btc.yaml'), [
    'so_hieu: 01/2026/TT-BTC',
    'loai: THONG_TU',
    'ten: Thông tư hướng dẫn thủ tục hải quan điện tử',
    'co_quan: BTC',
    'ngay_ban_hanh: "2026-06-01"',
    'hieu_luc_tu: "2026-07-15"',
    'tinh_trang: CON_HIEU_LUC',
    'nhanh:',
    '  - hai-quan/thu-tuc',
    'nguon:',
    '  - url: https://congbao.chinhphu.vn/test-01-2026.htm',
    'xac_minh:',
    '  muc: NGUON_A',
    '  hieu_luc_da_doi_chieu: true',
  ].join('\n'));
  writeFileSync(join(tmp, 'data', 'dieu-khoan-day-du', '01-2026-tt-btc.dieu.jsonl'), `${JSON.stringify({ dieu: 1, noi_dung: d1Text, trang_pdf: 2 })}\n`);
  writeFileSync(join(tmp, 'data', 'dream-de-xuat', '01-2026-tt-btc.dream.json'), JSON.stringify({
    chuan_dream: 'ngu-mo-plhq@1',
    id: 'dream:01-2026-tt-btc',
    trang_thai: 'DA_DUYET',
    loai_de_xuat: 'HO_SO_WIKI_MOI',
    so_hieu: '01/2026/TT-BTC',
    tom_tat_de_xuat: 'Thông tư hướng dẫn quy trình khai báo thủ tục hải quan điện tử.',
    prov: { dong_mo_hinh_viet: 'gemma4:31b', dong_mo_hinh_soat_cheo: 'qwen4:35b-a3b', ket_qua_soat_cheo: 'DAT' },
    bang_chung: [{ so_hieu: '01/2026/TT-BTC', id_dieu: 'vb:01-2026-tt-btc:d:1', vi_tri: [0, d1Text.length], trich_nguyen_van: d1Text, van_tay: d1Sha }],
  }));

  // Dream 2: nhắc văn bản chưa đăng ký -> phải bị chặn
  writeFileSync(join(tmp, 'registry', 'van-ban', '02-2026-tt-bct.yaml'), [
    'so_hieu: 02/2026/TT-BCT',
    'loai: THONG_TU',
    'ten: Thông tư test chặn WIKI_NHAC_CHUA_DANG_KY',
    'co_quan: BCT',
    'ngay_ban_hanh: "2026-06-01"',
    'tinh_trang: CON_HIEU_LUC',
    'nhanh:',
    '  - hai-quan/thu-tuc',
    'xac_minh:',
    '  muc: NGUON_A',
  ].join('\n'));
  writeFileSync(join(tmp, 'data', 'dieu-khoan-day-du', '02-2026-tt-bct.dieu.jsonl'), `${JSON.stringify({ dieu: 1, noi_dung: d1Text, trang_pdf: 1 })}\n`);
  writeFileSync(join(tmp, 'data', 'dream-de-xuat', '02-2026-tt-bct.dream.json'), JSON.stringify({
    trang_thai: 'DA_DUYET',
    so_hieu: '02/2026/TT-BCT',
    tom_tat_de_xuat: 'Thay thế Thông tư 99/2014/TT-BTC chưa có trong sổ.',
    prov: { ket_qua_soat_cheo: 'DAT' },
    bang_chung: [{ id_dieu: 'vb:02-2026-tt-bct:d:1', vi_tri: [0, d1Text.length], trich_nguyen_van: d1Text, van_tay: d1Sha }],
  }));

  // Dream 3: sai SHA-256 -> phải bị chặn
  writeFileSync(join(tmp, 'registry', 'van-ban', '03-2026-tt-btc.yaml'), readFileSync(join(tmp, 'registry', 'van-ban', '02-2026-tt-bct.yaml'), 'utf8').replace('02/2026/TT-BCT', '03/2026/TT-BTC'));
  writeFileSync(join(tmp, 'data', 'dieu-khoan-day-du', '03-2026-tt-btc.dieu.jsonl'), `${JSON.stringify({ dieu: 1, noi_dung: d1Text, trang_pdf: 1 })}\n`);
  writeFileSync(join(tmp, 'data', 'dream-de-xuat', '03-2026-tt-btc.dream.json'), JSON.stringify({
    trang_thai: 'DA_DUYET',
    so_hieu: '03/2026/TT-BTC',
    tom_tat_de_xuat: 'Tóm tắt hợp lệ.',
    prov: { ket_qua_soat_cheo: 'DAT' },
    bang_chung: [{ id_dieu: 'vb:03-2026-tt-btc:d:1', vi_tri: [0, d1Text.length], trich_nguyen_van: d1Text, van_tay: '0'.repeat(64) }],
  }));

  // Dream 4: tên văn bản nhắc số hiệu chưa đăng ký -> phải bị chặn
  writeFileSync(join(tmp, 'registry', 'van-ban', '04-2026-tt-btc.yaml'), [
    'so_hieu: 04/2026/TT-BTC',
    'loai: THONG_TU',
    'ten: Hướng dẫn thực hiện Nghị định 254/2026/NĐ-CP chưa đăng ký',
    'co_quan: BTC',
    'ngay_ban_hanh: "2026-06-01"',
    'tinh_trang: CON_HIEU_LUC',
    'nhanh:',
    '  - hai-quan/thu-tuc',
    'xac_minh:',
    '  muc: NGUON_A',
  ].join('\n'));
  writeFileSync(join(tmp, 'data', 'dieu-khoan-day-du', '04-2026-tt-btc.dieu.jsonl'), `${JSON.stringify({ dieu: 1, noi_dung: d1Text, trang_pdf: 1 })}\n`);
  writeFileSync(join(tmp, 'data', 'dream-de-xuat', '04-2026-tt-btc.dream.json'), JSON.stringify({
    trang_thai: 'DA_DUYET',
    so_hieu: '04/2026/TT-BTC',
    tom_tat_de_xuat: 'Tóm tắt hợp lệ.',
    prov: { ket_qua_soat_cheo: 'DAT' },
    bang_chung: [{ id_dieu: 'vb:04-2026-tt-btc:d:1', vi_tri: [0, d1Text.length], trich_nguyen_van: d1Text, van_tay: d1Sha }],
  }));

  const dry = xuatCacTrangWikiTuKhoDream({ root: tmp, write: false, today: '2026-12-19' });
  check(
    '1. Chặn đúng Dream nhắc VB chưa đăng ký (tóm tắt & tiêu đề) + lệch SHA-256 và chỉ duyệt Dream hợp lệ',
    dry.so_trang_xuat === 1
      && dry.da_xuat[0].slug === '01-2026-tt-btc'
      && !existsSync(join(tmp, 'wiki', 'sources', '01-2026-tt-btc.md'))
      && dry.bo_qua.some((b) => b.slug === '02-2026-tt-bct' && b.ly_do === 'NHAC_SO_HIEU_CHUA_DANG_KY')
      && dry.bo_qua.some((b) => b.slug === '03-2026-tt-btc' && b.ly_do === 'LECH_VAN_TAY_NGUYEN_VAN')
      && dry.bo_qua.some((b) => b.slug === '04-2026-tt-btc' && b.ly_do === 'TEN_NHAC_SO_HIEU_CHUA_DANG_KY'),
    JSON.stringify(dry),
  );

  const written = xuatCacTrangWikiTuKhoDream({ root: tmp, write: true, today: '2026-12-19' });
  const md = readFileSync(join(tmp, 'wiki', 'sources', '01-2026-tt-btc.md'), 'utf8');
  check(
    '2. Xuất wiki/sources/01-2026-tt-btc.md đủ frontmatter Lumina, trích dẫn SHA-256 & wikilink',
    written.so_trang_xuat === 1
      && md.includes('id: 01-2026-tt-btc')
      && md.includes('provenance: replayable')
      && md.includes('ingest_status: verified')
      && md.includes(d1Sha.slice(0, 16))
      && md.includes('[[concepts/thu-tuc-hai-quan-xnk]]'),
  );
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

console.log(`\nHoàn tất test-xuat-wiki-tu-dream: PASS=${pass}, FAIL=${fail}`);
if (fail > 0) process.exit(1);
