#!/usr/bin/env node
// Unit & CLI tests (100% offline) cho Hợp đồng sức khoẻ vận hành (V2/V3).
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  BAN_GHI_MAC_DINH,
  CAP_NHAT_SUC_KHOE_TU_DU_LIEU,
  DANH_SACH_VIEC_SUC_KHOE,
  banGhiTuNguMo,
  banGhiTuRadar,
  banGhiTuTramHaiQuan,
  banGhiTuTuTai,
  capNhatBangSucKhoe,
  docTrangThaiTuMarkdown,
  taoNoiDungTheSucKhoe,
  tinhTrangThaiSucKhoe,
} from '../lib/suc-khoe.mjs';
import { ROOT } from '../lib/registry.mjs';

let pass = 0;
let fail = 0;
function check(label, cond, detail = '') {
  if (cond) {
    pass += 1;
    console.log(`PASS [suc-khoe] ${label}`);
  } else {
    fail += 1;
    console.error(`FAIL [suc-khoe] ${label}${detail ? ` — ${detail}` : ''}`);
  }
}

export async function chayTestSucKhoe() {
  // 1. Nguồn lỗi -> CANH_BAO, không bao giờ OK
  {
    const r = tinhTrangThaiSucKhoe({ loiNguon: true, conViec: 0, daXuLy: 0, lyDo: ['LOI_TRAM: fetch failed'], soLanCanhBaoTruoc: 0 });
    check(
      '1. Nguồn lỗi -> CANH_BAO và đếm liên tiếp = 1',
      r.trang_thai === 'CANH_BAO' && r.so_lan_canh_bao_lien_tiep === 1 && r.ly_do.includes('LOI_TRAM: fetch failed'),
      JSON.stringify(r),
    );
  }

  // 2. Còn việc mà xử lý 0 -> CANH_BAO
  {
    const r = tinhTrangThaiSucKhoe({ loiNguon: false, conViec: 93, daXuLy: 0, lyDo: [], soLanCanhBaoTruoc: 0 });
    check(
      '2. Còn 93 việc mà da_xu_ly = 0 -> CANH_BAO',
      r.trang_thai === 'CANH_BAO' && r.so_lan_canh_bao_lien_tiep === 1 && r.ly_do.some((x) => x.includes('93')),
      JSON.stringify(r),
    );
  }

  // 3. Cảnh báo 3 lần liên tiếp -> LOI; sau đó 1 lần OK -> reset về 0
  {
    const r1 = tinhTrangThaiSucKhoe({ loiNguon: true, lyDo: ['HTTP 502'], soLanCanhBaoTruoc: 0 });
    const r2 = tinhTrangThaiSucKhoe({ loiNguon: true, lyDo: ['HTTP 502'], soLanCanhBaoTruoc: r1.so_lan_canh_bao_lien_tiep });
    const r3 = tinhTrangThaiSucKhoe({ loiNguon: true, lyDo: ['HTTP 502'], soLanCanhBaoTruoc: r2.so_lan_canh_bao_lien_tiep });
    const r4 = tinhTrangThaiSucKhoe({ loiNguon: false, conViec: 5, daXuLy: 5, lyDo: [], soLanCanhBaoTruoc: r3.so_lan_canh_bao_lien_tiep });
    check(
      '3. 3 lần cảnh báo liên tiếp -> LOI, 1 lần OK thì đếm về 0',
      r1.trang_thai === 'CANH_BAO'
      && r2.trang_thai === 'CANH_BAO'
      && r3.trang_thai === 'LOI'
      && r3.so_lan_canh_bao_lien_tiep === 3
      && r4.trang_thai === 'OK'
      && r4.so_lan_canh_bao_lien_tiep === 0,
      JSON.stringify({ r1, r2, r3, r4 }),
    );
  }

  // 4. Radar có loi_tram hoặc canh_bao_tram -> CANH_BAO ghi rõ tên trạm
  {
    const rec = banGhiTuRadar({
      thoi_gian: '2026-12-13T00:00:00Z',
      tram_thanh_cong: ['congbao', 'vanban_chinhphu', 'moit_vbpl', 'pvtm'],
      loi_tram: [{ tram: 'customs', loi: 'fetch failed' }],
      canh_bao_tram: [],
      thong_ke: { moi: 0 },
    }, { luc: '2026-12-13T00:00:00Z', soLanCanhBaoTruoc: 0 });
    check(
      '4. Radar lỗi trạm customs -> CANH_BAO kèm lý do customs: fetch failed',
      rec.viec === 'radar-va-hieu-luc' && rec.trang_thai === 'CANH_BAO' && rec.ly_do.some((x) => x.includes('customs: fetch failed')),
      JSON.stringify(rec),
    );
  }

  // 5. Trạm Hải quan LOI_TRAM hoặc KHONG_CO_DU_LIEU -> CANH_BAO
  {
    const rLoi = banGhiTuTramHaiQuan({
      trang_thai: 'LOI_TRAM',
      loi_tram: [{ tram: 'customs_headless', loi: 'Timeout 30000ms' }],
      canh_bao_tram: [],
      thong_ke: { moi: 0, tong_sau_trung: 0 },
    });
    const rEmpty = banGhiTuTramHaiQuan({
      trang_thai: 'KHONG_CO_DU_LIEU',
      loi_tram: [],
      canh_bao_tram: [{ tram: 'customs_headless', loi: '0 mục từ XHR JSON/DOM' }],
      thong_ke: { moi: 0, tong_sau_trung: 0 },
    });
    check(
      '5. Trạm Hải quan LOI_TRAM / KHONG_CO_DU_LIEU đều ra CANH_BAO (không xanh giả)',
      rLoi.trang_thai === 'CANH_BAO' && rEmpty.trang_thai === 'CANH_BAO' && rLoi.ly_do.length > 0 && rEmpty.ly_do.length > 0,
      JSON.stringify({ rLoi, rEmpty }),
    );
  }

  // 6. Tự tải toàn văn còn 93 việc nhưng da_xu_ly = 0 và không ghi mã chặn -> CANH_BAO
  {
    const rStuck = banGhiTuTuTai({
      thong_ke: {
        ung_vien_tai_toan_van: 93,
        ung_vien_trich_dieu_khoan: 51,
        da_xu_ly: 0,
        da_ghi_chan: 0,
      },
      bo_qua_can_thu_cong: [{ slug: '05-2018-tt-byt', ly_do: 'HTTP_404' }],
      that_bai: [],
    });
    const rProgress = banGhiTuTuTai({
      thong_ke: {
        ung_vien_tai_toan_van: 88,
        ung_vien_trich_dieu_khoan: 51,
        da_xu_ly: 2,
        da_ghi_chan: 3,
      },
      bo_qua_can_thu_cong: [],
      that_bai: [],
    });
    check(
      '6. Tự tải kẹt (da_xu_ly=0, da_ghi_chan=0) -> CANH_BAO; ghi được mã chặn / tải xong -> OK',
      rStuck.trang_thai === 'CANH_BAO' && rStuck.con_viec === 144 && rStuck.da_xu_ly === 0 && rProgress.trang_thai === 'OK' && rProgress.da_xu_ly === 5,
      JSON.stringify({ rStuck, rProgress }),
    );
  }

  // 7. Ngủ mơ & bảng 5 dòng giữ nguyên trạng thái các việc khác khi cập nhật 1 việc
  {
    const nmOk = banGhiTuNguMo({
      tat_dinh: {
        phien_ban: '2026-12-13',
        kiem_van_tay: { tong_diem_kiem: 500, so_lech_van_tay: 0 },
        kiem_dep_units_wiki: { so_trang_dirty: 0 },
        thieu_sua_doi_dieu: { tong: 2 },
      },
      kho_dream_de_xuat: { soTep: 0, loi: [], hopLe: true },
    });
    const bang1 = capNhatBangSucKhoe(null, nmOk);
    const md1 = taoNoiDungTheSucKhoe(bang1);
    const parsed = docTrangThaiTuMarkdown(md1);
    const bang2 = capNhatBangSucKhoe(parsed, banGhiTuRadar({ tram_thanh_cong: ['congbao'], loi_tram: [], canh_bao_tram: [], thong_ke: { moi: 1 } }));
    const md2 = taoNoiDungTheSucKhoe(bang2);
    check(
      '7. Bảng sức khoẻ 5 dòng lưu vòng trạng thái JSON, cập nhật 1 việc giữ nguyên việc khác',
      DANH_SACH_VIEC_SUC_KHOE.length === 5
      && BAN_GHI_MAC_DINH.viec === 'radar-va-hieu-luc'
      && CAP_NHAT_SUC_KHOE_TU_DU_LIEU.ngu_mo !== undefined
      && nmOk.trang_thai === 'OK'
      && parsed['ngu-mo']?.trang_thai === 'OK'
      && bang2['ngu-mo']?.trang_thai === 'OK'
      && bang2['radar-va-hieu-luc']?.trang_thai === 'OK'
      && md2.includes('| `radar-va-hieu-luc` |')
      && md2.includes('| `bao-cao-tuan` |'),
      md2.slice(0, 300),
    );
  }

  // 8. CLI test end-to-end (0 gọi mạng): 3 lần lỗi liên tiếp thoát mã 1 với --exit-on-loi và phát ::error::
  {
    const tmp = mkdtempSync(join(tmpdir(), 'suc-khoe-cli-'));
    try {
      const jsonPath = join(tmp, 'tram.json');
      const mdPath = join(tmp, 'the.md');
      writeFileSync(jsonPath, JSON.stringify({
        thoi_gian: '2026-12-13T04:00:00Z',
        trang_thai: 'LOI_TRAM',
        loi_tram: [{ tram: 'customs_headless', loi: 'fetch failed' }],
        canh_bao_tram: [],
        thong_ke: { moi: 0, tong_sau_trung: 0 },
      }), 'utf8');

      for (let lan = 1; lan <= 2; lan += 1) {
        const res = spawnSync(
          'node',
          [
            join(ROOT, 'tools', 'suc-khoe.mjs'),
            '--loai', 'tram-hai-quan',
            '--tu-json', jsonPath,
            ...(existsSync(mdPath) ? ['--body-cu', mdPath] : []),
            '--ghi-markdown', mdPath,
            '--in-actions',
            '--exit-on-loi',
          ],
          { encoding: 'utf8' },
        );
        if (res.status !== 0 || !res.stdout.includes('::warning::')) {
          throw new Error(`Lần ${lan} không ra CANH_BAO/exit 0: status=${res.status} out=${res.stdout}`);
        }
      }

      const res3 = spawnSync(
        'node',
        [
          join(ROOT, 'tools', 'suc-khoe.mjs'),
          '--loai', 'tram-hai-quan',
          '--tu-json', jsonPath,
          '--body-cu', mdPath,
          '--ghi-markdown', mdPath,
          '--in-actions',
          '--exit-on-loi',
        ],
        { encoding: 'utf8' },
      );
      const mdSau3 = readFileSync(mdPath, 'utf8');
      check(
        '8. CLI lần 1-2 thoát 0 (::warning::), lần 3 thoát 1 (::error::) & ghi bảng vào file markdown',
        res3.status === 1 && res3.stdout.includes('::error::') && mdSau3.includes('LOI') && mdSau3.includes('3 lần'),
        `status=${res3.status} out=${res3.stdout}`,
      );

      // 9. Tệp --tu-json rỗng 0 byte (script nguồn crash) -> vẫn ra CANH_BAO an toàn, không văng SyntaxError
      const emptyJsonPath = join(tmp, 'empty.json');
      writeFileSync(emptyJsonPath, '', 'utf8');
      const resEmpty = spawnSync(
        'node',
        [
          join(ROOT, 'tools', 'suc-khoe.mjs'),
          '--loai', 'radar-va-hieu-luc',
          '--tu-json', emptyJsonPath,
          '--in-actions',
          '--json',
        ],
        { encoding: 'utf8' },
      );
      const parsedEmpty = JSON.parse(resEmpty.stdout.split('\n').filter((l) => !l.startsWith('::')).join('\n'));
      check(
        '9. Tệp JSON rỗng 0 byte không crash SyntaxError mà ghi CANH_BAO rõ lý do',
        resEmpty.status === 0 && parsedEmpty.ban_ghi?.trang_thai === 'CANH_BAO' && parsedEmpty.ban_ghi?.ly_do?.some((x) => /rỗng/i.test(x)),
        resEmpty.stderr || resEmpty.stdout,
      );
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  }

  return { pass, fail };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const { pass: p, fail: f } = await chayTestSucKhoe();
  console.log(`TONG (suc-khoe): ${p} PASS, ${f} FAIL`);
  process.exit(f > 0 ? 1 : 0);
}
