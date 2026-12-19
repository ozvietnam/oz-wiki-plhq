#!/usr/bin/env node
// Unit & CLI tests (100% offline) cho Hợp đồng sức khoẻ vận hành (V2/V3).
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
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
import { chayNapStubRadar } from '../nap-stub-radar.mjs';
import { chayRadarTramNha } from '../chay-radar-tram-nha.mjs';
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
    const rNoStructOnly = banGhiTuTuTai({
      thong_ke: {
        ung_vien_tai_toan_van: 0,
        ung_vien_trich_dieu_khoan: 44,
        khong_cau_truc_dieu: 44,
        tam_hoan_het_hieu_luc: 77,
        da_xu_ly: 0,
        da_ghi_chan: 0,
      },
      bo_qua_can_thu_cong: [
        { slug: '01-2009-tt-bkhcn', ly_do: 'TAM_HOAN_PDF_HET_HIEU_LUC_CHO_C1' },
        { slug: '19-2019-tt-btc', ly_do: 'KHONG_CO_CAU_TRUC_DIEU' },
      ],
      that_bai: [],
    }, { soLanCanhBaoTruoc: 2 });
    const rMixedReason = banGhiTuTuTai({
      thong_ke: {
        ung_vien_tai_toan_van: 2,
        ung_vien_trich_dieu_khoan: 0,
        da_xu_ly: 0,
        da_ghi_chan: 0,
      },
      bo_qua_can_thu_cong: [
        { slug: '01-2009-tt-bkhcn', ly_do: 'TAM_HOAN_PDF_HET_HIEU_LUC_CHO_C1' },
        { slug: '99-2026-tt-btc', ly_do: 'HTTP_403' },
      ],
      that_bai: [],
    });
    check(
      '6b. #1125: toàn bộ ứng viên còn lại KHONG_CO_CAU_TRUC_DIEU -> con_viec=0 OK (không đỏ giả); khi còn việc thật ưu tiên lý do lỗi thật',
      rNoStructOnly.trang_thai === 'OK'
        && rNoStructOnly.con_viec === 0
        && rNoStructOnly.so_lan_canh_bao_lien_tiep === 0
        && rMixedReason.trang_thai === 'CANH_BAO'
        && rMixedReason.ly_do.some((x) => x.includes('99-2026-tt-btc: HTTP_403'))
        && !rMixedReason.ly_do.some((x) => x.includes('TAM_HOAN_PDF_HET_HIEU_LUC_CHO_C1')),
      JSON.stringify({ rNoStructOnly, rMixedReason }),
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

  // 10. C3: Radar lỗi trạm phụ thuộc IP VN (pvtm/customs) nhưng >= 3 trạm chính OK và da_xu_ly >= moi -> CANH_BAO nhẹ (không tích lũy LOI)
  {
    const rec = banGhiTuRadar({
      thoi_gian: '2026-12-16T00:00:00Z',
      tram_thanh_cong: ['congbao', 'vanban_chinhphu', 'moit_vbpl'],
      loi_tram: [
        { tram: 'pvtm', loi: 'HTTP 503 Service Unavailable' },
        { tram: 'customs', loi: 'fetch failed' },
      ],
      canh_bao_tram: [],
      thong_ke: { moi: 3 },
      da_xu_ly_thuc_te: 3,
    }, { luc: '2026-12-16T00:00:00Z', soLanCanhBaoTruoc: 4 });
    check(
      '10. C3: >=3 trạm chính OK, lỗi pvtm/customs & da_xu_ly=3/3 -> CANH_BAO nhẹ (không tích lũy LOI)',
      rec.trang_thai === 'CANH_BAO' && rec.so_lan_canh_bao_lien_tiep === 1 && rec.da_xu_ly === 3 && rec.con_viec === 3,
      JSON.stringify(rec),
    );
  }

  // 11. C3: Chống xanh giả — tất cả trạm chính chết HOẶC moi > 0 mà da_xu_ly = 0 -> báo LOI ngay
  {
    const recDead = banGhiTuRadar({
      tram_thanh_cong: [],
      loi_tram: [{ tram: 'congbao', loi: 'timeout' }],
      thong_ke: { moi: 0 },
    }, { soLanCanhBaoTruoc: 0 });
    const recZeroDone = banGhiTuRadar({
      tram_thanh_cong: ['congbao', 'vanban_chinhphu', 'moit_vbpl'],
      loi_tram: [{ tram: 'pvtm', loi: 'HTTP 503' }],
      thong_ke: { moi: 3 },
      da_xu_ly_thuc_te: 0,
    }, { soLanCanhBaoTruoc: 0 });
    const recCoreFail3 = banGhiTuRadar({
      tram_thanh_cong: ['vanban_chinhphu', 'moit_vbpl', 'pvtm'],
      loi_tram: [{ tram: 'congbao', loi: 'HTTP 500' }],
      thong_ke: { moi: 0 },
    }, { soLanCanhBaoTruoc: 2 });
    check(
      '11. C3 chống xanh giả: tram_thanh_cong=[] -> LOI ngay; moi>0 & da_xu_ly=0 -> LOI ngay; lỗi trạm chính lần 3 -> LOI',
      recDead.trang_thai === 'LOI' && recZeroDone.trang_thai === 'LOI' && recZeroDone.ly_do.some((x) => x.includes('xử lý 0')) && recCoreFail3.trang_thai === 'LOI',
      JSON.stringify({ recDead, recZeroDone, recCoreFail3 }),
    );
  }

  // 12. C3 CLI --nap-json: truyền /tmp/nap-radar.json cứu thẻ đang LOI 4 lần về CANH_BAO nhẹ & exit 0
  {
    const tmp = mkdtempSync(join(tmpdir(), 'suc-khoe-nap-'));
    try {
      const radarPath = join(tmp, 'radar.json');
      const napPath = join(tmp, 'nap-radar.json');
      const oldMdPath = join(tmp, 'body-cu.md');
      writeFileSync(radarPath, JSON.stringify({
        thoi_gian: '2026-12-16T00:00:00Z',
        tram_thanh_cong: ['congbao', 'vanban_chinhphu', 'moit_vbpl'],
        loi_tram: [{ tram: 'pvtm', loi: 'HTTP 503' }, { tram: 'customs', loi: 'fetch failed' }],
        canh_bao_tram: [],
        thong_ke: { moi: 3 },
      }), 'utf8');
      writeFileSync(napPath, JSON.stringify({
        da_tao: [
          { so_hieu: '10/2026/TT-BTC', nguon_ung_vien: 'radar' },
          { so_hieu: '11/2026/TT-BTC', nguon_ung_vien: 'radar' },
        ],
        bo_qua: [
          { so_hieu: '12/2026/TT-BTC', nguon_ung_vien: 'radar', ly_do: 'SO_HIEU_CHI_VIEN_DAN' },
        ],
      }), 'utf8');
      const oldBang = capNhatBangSucKhoe(null, {
        viec: 'radar-va-hieu-luc',
        luc: '2026-12-15T23:37:32.554Z',
        trang_thai: 'LOI',
        con_viec: 3,
        da_xu_ly: 0,
        moi: 3,
        ly_do: ['pvtm: HTTP 503', 'Còn 3 việc chờ nhưng xử lý 0'],
        so_lan_canh_bao_lien_tiep: 4,
      });
      writeFileSync(oldMdPath, taoNoiDungTheSucKhoe(oldBang), 'utf8');

      const res = spawnSync(
        'node',
        [
          join(ROOT, 'tools', 'suc-khoe.mjs'),
          '--loai', 'radar-va-hieu-luc',
          '--tu-json', radarPath,
          '--nap-json', napPath,
          '--body-cu', oldMdPath,
          '--exit-on-loi',
          '--json',
        ],
        { encoding: 'utf8' },
      );
      const outJson = JSON.parse(res.stdout);
      check(
        '12. C3 CLI --nap-json phản ánh da_xu_ly=3, hạ từ LOI (4 lần) về CANH_BAO (1 lần) và exit 0',
        res.status === 0 && outJson.ban_ghi?.trang_thai === 'CANH_BAO' && outJson.ban_ghi?.da_xu_ly === 3 && outJson.ban_ghi?.so_lan_canh_bao_lien_tiep === 1,
        res.stderr || res.stdout,
      );
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  }

  // 13. C3: data/radar-bo-qua.json chặn lặp thẻ [miss] (thiếu nguồn A / ngoài phạm vi #1146,#1151,#1153,#1187,#1188,#1189) trong nap-stub-radar.mjs
  {
    const boQuaFile = JSON.parse(readFileSync(join(ROOT, 'data', 'radar-bo-qua.json'), 'utf8'));
    const hasMissBoQua = ['1751/TB-TCHQ', '624/TCHQ-TXNK', '821/TB-TCHQ', '9381/CHQ-NVTHQ'].every((sh) =>
      (boQuaFile.muc || []).some((m) => m.so_hieu === sh && String(m.ly_do || '').includes('chua_co_nguon_a_cong_khai')),
    ) && ['14/2017/QĐ-TTg', '46/2022/QH15'].every((sh) =>
      (boQuaFile.muc || []).some((m) => m.so_hieu === sh && String(m.ly_do || '').includes('ngoài phạm vi PLHQ')),
    );
    let fetchCalled = false;
    const kqSkip = await chayNapStubRadar({
      items: [],
      issuesNhuCau: [
        { number: 1146, title: '[miss] 1751/TB-TCHQ — khách tra 1 lần, sổ chưa có', body: 'found: false' },
        { number: 1151, title: '[miss] 624/TCHQ-TXNK — khách tra 1 lần, sổ chưa có', body: 'found: false' },
        { number: 1153, title: '[miss] 821/TB-TCHQ — khách tra 1 lần, sổ chưa có', body: 'found: false' },
        { number: 1187, title: '[miss] 14/2017/QĐ-TTg — khách tra 1 lần, sổ chưa có', body: 'found: false' },
        { number: 1188, title: '[miss] 46/2022/QH15 — khách tra 1 lần, sổ chưa có', body: 'found: false' },
        { number: 1189, title: '[miss] 9381/CHQ-NVTHQ — khách tra 1 lần, sổ chưa có', body: 'found: false' },
      ],
      root: ROOT,
      dryRun: true,
      fetchFn: async () => {
        fetchCalled = true;
        throw new Error('Không được gọi mạng cho mục đã nằm trong radar-bo-qua.json');
      },
    });
    check(
      '13. C3: data/radar-bo-qua.json chặn lặp 6 thẻ [miss] (#1146,#1151,#1153,#1187,#1188,#1189) mà 0 gọi mạng',
      hasMissBoQua && !fetchCalled && kqSkip.da_tao.length === 0 && kqSkip.bo_qua.length === 6 && kqSkip.bo_qua.every((b) => b.ly_do === 'DA_BO_QUA_SO_LOAI_TRU'),
      JSON.stringify({ hasMissBoQua, fetchCalled, kqSkip }),
    );
  }

  // 14. C3: tools/chay-radar-tram-nha.mjs kiểm tra THIEU_PLAYWRIGHT, CAPTCHA và chạy offline customs + pvtm
  {
    const errPw = new Error("Cannot find package 'playwright'");
    errPw.code = 'ERR_MODULE_NOT_FOUND';
    const rMissing = await chayRadarTramNha({
      root: ROOT,
      playwrightLoader: async () => { throw errPw; },
      fetchFn: async () => ({ ok: true, status: 200, text: async () => '<html></html>' }),
      browserCandidates: [],
    });
    const rOk = await chayRadarTramNha({
      root: ROOT,
      boQua: null,
      thuThapTrangFn: async () => ({
        status: 200,
        html: '<html><body><table><tr><td>24500/CHQ-NVTHQ</td><td>Hướng dẫn thủ tục hải quan nhập khẩu</td><td>15/12/2026</td><td><a href="/index.jsp?pageId=3&id=108001&cid=1294">Chi tiết</a></td></tr></table></body></html>',
      }),
      fetchFn: async () => ({
        ok: true,
        status: 200,
        text: async () => '<div class="news__body"><h3 class="news__title"><a href="https://pvtm.gov.vn/default.aspx?page=news-detail&do=detail&id=test-1">Bộ Công Thương ban hành Quyết định số 3200/QĐ-BCT áp dụng thuế chống bán phá giá thép</a></h3></div>',
      }),
    });
    const rCaptcha = await chayRadarTramNha({
      root: ROOT,
      thuThapTrangFn: async () => ({
        status: 403,
        title: 'Just a moment...',
        html: '<div class="cf-turnstile"></div>',
      }),
      fetchFn: async () => ({ ok: true, status: 200, text: async () => '<html></html>' }),
    });
    check(
      '14. C3: chay-radar-tram-nha.mjs xử lý đúng THIEU_PLAYWRIGHT, chế độ OK (customs+pvtm) và dừng ngay khi BI_CHAN_CAPTCHA',
      rMissing.trang_thai === 'THIEU_PLAYWRIGHT'
      && String(rMissing.huong_dan_playwright || '').includes('THIEU_PLAYWRIGHT')
      && rOk.trang_thai === 'OK'
      && rOk.tram_thanh_cong.includes('customs_headless')
      && rOk.tram_thanh_cong.includes('pvtm')
      && rOk.thong_ke.moi >= 2
      && rCaptcha.trang_thai === 'BI_CHAN_CAPTCHA',
      JSON.stringify({ rMissing: rMissing.trang_thai, rOk: rOk.thong_ke, rCaptcha: rCaptcha.trang_thai }),
    );
  }

  // 15. C5: 0 liên kết Markdown nội bộ bị gãy giữa README.md, AGENTS.md, GEMINI.md, docs/**/*.md & kiểm kích thước AGENTS.md <= 6 KB
  {
    const walkMd = (dir) => {
      const out = [];
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, entry.name);
        if (entry.isDirectory()) out.push(...walkMd(p));
        else if (entry.name.endsWith('.md')) out.push(p);
      }
      return out;
    };
    const mdFiles = [
      join(ROOT, 'README.md'),
      join(ROOT, 'AGENTS.md'),
      join(ROOT, 'GEMINI.md'),
      ...walkMd(join(ROOT, 'docs')),
    ];
    const brokenLinks = [];
    for (const f of mdFiles) {
      const txt = readFileSync(f, 'utf8').replace(/```[\s\S]*?```/g, '');
      for (const m of txt.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
        let target = m[1].trim().split('#')[0];
        if (!target || /^(?:https?:|mailto:)/i.test(target)) continue;
        if (target.startsWith('<') && target.endsWith('>')) target = target.slice(1, -1);
        const resolved = resolve(dirname(f), target);
        if (!existsSync(resolved)) {
          brokenLinks.push(`${f} -> ${m[1]}`);
        }
      }
    }
    const agentsBytes = statSync(join(ROOT, 'AGENTS.md')).size;
    const hasLoTrinh = existsSync(join(ROOT, 'docs', 'LO-TRINH-HIEN-HANH.md'));
    const hasArchiveIdx = existsSync(join(ROOT, 'docs', 'luu-tru', 'README.md'));
    check(
      '15. C5: 0 liên kết Markdown nội bộ bị gãy (README, AGENTS, GEMINI, docs/**), AGENTS.md <= 6 KB, có LO-TRINH-HIEN-HANH.md & luu-tru/README.md',
      brokenLinks.length === 0 && agentsBytes <= 6144 && hasLoTrinh && hasArchiveIdx,
      `broken=${JSON.stringify(brokenLinks)} agentsBytes=${agentsBytes} hasLoTrinh=${hasLoTrinh} hasArchiveIdx=${hasArchiveIdx}`,
    );
  }

  return { pass, fail };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const { pass: p, fail: f } = await chayTestSucKhoe();
  console.log(`TONG (suc-khoe): ${p} PASS, ${f} FAIL`);
  process.exit(f > 0 ? 1 : 0);
}
