// Hợp đồng sức khoẻ vận hành dùng chung cho 5 việc chạy theo lịch (`V2` / `V3`).
// Quy tắc tính trạng thái:
//   - Nguồn lỗi, bị chặn, hoặc không có dữ liệu -> tối thiểu CANH_BAO.
//   - `con_viec > 0` mà `da_xu_ly === 0` -> CANH_BAO.
//   - `CANH_BAO` 3 lần liên tiếp cùng một việc -> LOI (để workflow chạy đỏ & báo).
//   - Một lần `OK` thì đếm cảnh báo liên tiếp về 0.

export const DANH_SACH_VIEC_SUC_KHOE = Object.freeze([
  'radar-va-hieu-luc',
  'tram-hai-quan',
  'tu-tai-toan-van',
  'ngu-mo',
  'bao-cao-tuan',
]);

export const BAN_GHI_MAC_DINH = Object.freeze({
  viec: 'radar-va-hieu-luc',
  luc: null,
  trang_thai: 'CHUA_CHAY',
  con_viec: 0,
  da_xu_ly: 0,
  moi: 0,
  ly_do: [],
  so_lan_canh_bao_lien_tiep: 0,
});

const NHAN_VIEC = {
  'radar-va-hieu-luc': 'Radar 5 trạm & hiệu lực (06:30 VN)',
  'tram-hai-quan': 'Trạm Cổng Hải quan headless (T4/T7)',
  'tu-tai-toan-van': 'Tự tải toàn văn & trích điều (07:00 VN)',
  'ngu-mo': 'Ngủ mơ Pha 1 (hằng đêm)',
  'bao-cao-tuan': 'Báo cáo tuần & nhu-cau (T2)',
};

const STATE_OPEN = '<!-- SUC_KHOE_STATE_JSON:';
const STATE_CLOSE = ':SUC_KHOE_STATE_JSON -->';

function chuanSo(val) {
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? Math.trunc(n) : 0;
}

function chuanLyDo(lyDo) {
  if (!Array.isArray(lyDo)) return [];
  const seen = new Set();
  const out = [];
  for (const item of lyDo) {
    const s = String(item || '').replace(/\s+/g, ' ').trim();
    if (!s || seen.has(s)) continue;
    seen.add(s);
    out.push(s.slice(0, 220));
  }
  return out;
}

export const TRAM_PHU_THUOC_IP_VN = Object.freeze(['pvtm', 'customs']);

const LY_DO_BO_QUA_DA_XU_LY = new Set([
  'DA_CO_TRONG_SO',
  'DA_CO_TEP_SLUG',
  'SO_HIEU_CHI_VIEN_DAN',
  'DA_BO_QUA_SO_LOAI_TRU',
  'THIEU_HOAC_SAI_SO_HIEU',
  'THIEU_NGAY_BAN_HANH',
  'NGUON_KHONG_PHAI_BAC_A_VN',
]);

export function laTramPhuThuocIpVn(tram) {
  return TRAM_PHU_THUOC_IP_VN.includes(String(tram || '').trim().toLowerCase());
}

/**
 * Tính số lượng văn bản radar đã được xử lý thực tế từ đầu ra của `tools/nap-stub-radar.mjs`.
 */
export function tinhDaXuLyTuNap(napData = null) {
  if (!napData || typeof napData !== 'object') return 0;
  if (Array.isArray(napData.da_tao) || Array.isArray(napData.bo_qua)) {
    const daTao = (napData.da_tao || []).filter((x) => x?.nguon_ung_vien !== 'nhu_cau').length;
    const boQuaHopLe = (napData.bo_qua || []).filter(
      (x) => x?.nguon_ung_vien !== 'nhu_cau' && LY_DO_BO_QUA_DA_XU_LY.has(String(x?.ly_do || '')),
    ).length;
    return daTao + boQuaHopLe;
  }
  return chuanSo(napData?.thong_ke?.da_tao ?? 0);
}

/**
 * Hàm chuẩn duy nhất tính trạng thái sức khoẻ vận hành (`OK` | `CANH_BAO` | `LOI`).
 */
export function tinhTrangThaiSucKhoe({
  loiNguon = false,
  conViec = 0,
  daXuLy = 0,
  lyDo = [],
  soLanCanhBaoTruoc = 0,
  epLoiNgay = false,
  khongTichLuyLoi = false,
} = {}) {
  const cv = chuanSo(conViec);
  const dxl = chuanSo(daXuLy);
  const reasons = chuanLyDo(lyDo);
  const khongLamKhiConViec = cv > 0 && dxl === 0;

  if (khongLamKhiConViec && !reasons.some((r) => /xử lý 0|da_xu_ly/i.test(r))) {
    reasons.push(`Còn ${cv} việc chờ nhưng xử lý 0`);
  }

  if (epLoiNgay) {
    return {
      trang_thai: 'LOI',
      so_lan_canh_bao_lien_tiep: chuanSo(soLanCanhBaoTruoc) + 1,
      ly_do: reasons.length ? reasons : ['Phát hiện lỗi nghiêm trọng khi chạy'],
    };
  }

  const coVanDe = Boolean(loiNguon) || khongLamKhiConViec || reasons.length > 0;
  if (!coVanDe) {
    return {
      trang_thai: 'OK',
      so_lan_canh_bao_lien_tiep: 0,
      ly_do: [],
    };
  }

  if (khongTichLuyLoi) {
    return {
      trang_thai: 'CANH_BAO',
      so_lan_canh_bao_lien_tiep: 1,
      ly_do: reasons.length ? reasons : ['Cảnh báo trạm phụ thuộc IP Việt Nam'],
    };
  }

  const lienTiep = chuanSo(soLanCanhBaoTruoc) + 1;
  return {
    trang_thai: lienTiep >= 3 ? 'LOI' : 'CANH_BAO',
    so_lan_canh_bao_lien_tiep: lienTiep,
    ly_do: reasons.length ? reasons : ['Phát hiện bất thường khi chạy'],
  };
}

function taoBanGhi({
  viec,
  luc,
  loiNguon = false,
  conViec = 0,
  daXuLy = 0,
  moi = 0,
  lyDo = [],
  soLanCanhBaoTruoc = 0,
  epLoiNgay = false,
  khongTichLuyLoi = false,
}) {
  const kq = tinhTrangThaiSucKhoe({
    loiNguon,
    conViec,
    daXuLy,
    lyDo,
    soLanCanhBaoTruoc,
    epLoiNgay,
    khongTichLuyLoi,
  });
  return {
    viec,
    luc: luc || new Date().toISOString(),
    trang_thai: kq.trang_thai,
    con_viec: chuanSo(conViec),
    da_xu_ly: chuanSo(daXuLy),
    moi: chuanSo(moi),
    ly_do: kq.ly_do,
    so_lan_canh_bao_lien_tiep: kq.so_lan_canh_bao_lien_tiep,
  };
}

export function banGhiTuRadar(raw = {}, { luc = null, soLanCanhBaoTruoc = 0, napData = null } = {}) {
  const loiTram = Array.isArray(raw?.loi_tram) ? raw.loi_tram : [];
  const canhBaoTram = Array.isArray(raw?.canh_bao_tram) ? raw.canh_bao_tram : [];
  const tramThanhCong = Array.isArray(raw?.tram_thanh_cong) ? raw.tram_thanh_cong : [];
  const isOffline = Boolean(raw?.che_do?.startsWith('offline'));
  const tatCaTramChet = !isOffline && Array.isArray(raw?.tram_thanh_cong) && tramThanhCong.length === 0;

  const lyDo = [];
  for (const e of loiTram) {
    lyDo.push(`${e?.tram || 'tram'}: ${e?.loi || 'lỗi trạm'}`);
  }
  for (const c of canhBaoTram) {
    lyDo.push(`${c?.tram || 'tram'}: ${c?.loi || 'cảnh báo trạm'}`);
  }
  if (tatCaTramChet) {
    lyDo.push('Không có trạm radar nào kết nối thành công');
  }

  const moi = chuanSo(raw?.thong_ke?.moi ?? raw?.moi?.length ?? 0);
  let daXuLy = 0;
  if (raw?.da_xu_ly_thuc_te != null) {
    daXuLy = chuanSo(raw.da_xu_ly_thuc_te);
  } else if (napData && typeof napData === 'object') {
    const tuNap = tinhDaXuLyTuNap(napData);
    const tuIssue = raw?.so_issue_da_mo != null ? chuanSo(raw.so_issue_da_mo) : 0;
    daXuLy = Math.max(tuNap, tuIssue);
  } else if (raw?.da_xu_ly != null) {
    daXuLy = chuanSo(raw.da_xu_ly);
  } else {
    daXuLy = lyDo.length === 0 ? moi : 0;
  }

  if (moi > 0 && daXuLy > 0 && daXuLy < moi) {
    lyDo.push(`Chỉ xử lý ${daXuLy}/${moi} văn bản mới`);
  }

  const chuaXuLyKhiCoMoi = moi > 0 && daXuLy === 0;
  const epLoiNgay = tatCaTramChet || chuaXuLyKhiCoMoi;
  const cacTramCoVanDe = [...loiTram, ...canhBaoTram];
  const chiLoiTramIpVn =
    cacTramCoVanDe.length > 0 && cacTramCoVanDe.every((x) => laTramPhuThuocIpVn(x?.tram));
  const khongTichLuyLoi =
    !epLoiNgay &&
    !isOffline &&
    tramThanhCong.length >= 3 &&
    chiLoiTramIpVn &&
    (moi === 0 || daXuLy >= moi);

  return taoBanGhi({
    viec: 'radar-va-hieu-luc',
    luc: luc || raw?.thoi_gian,
    loiNguon: lyDo.length > 0,
    conViec: moi,
    daXuLy,
    moi,
    lyDo,
    soLanCanhBaoTruoc,
    epLoiNgay,
    khongTichLuyLoi,
  });
}

export function banGhiTuTramHaiQuan(raw = {}, { luc = null, soLanCanhBaoTruoc = 0 } = {}) {
  const tt = String(raw?.trang_thai || 'KHONG_RO').trim();
  const lyDo = [];
  for (const e of raw?.loi_tram || []) {
    lyDo.push(`${e?.ma || tt}: ${e?.loi || 'lỗi trạm Hải quan'}`);
  }
  for (const c of raw?.canh_bao_tram || []) {
    lyDo.push(`${c?.ma || tt}: ${c?.loi || 'cảnh báo trạm Hải quan'}`);
  }
  const loiNguon = tt !== 'OK' || lyDo.length > 0;
  if (tt !== 'OK' && lyDo.length === 0) {
    lyDo.push(`Trạng thái trạm Hải quan: ${tt}`);
  }
  const conViec = chuanSo(raw?.thong_ke?.tong_sau_trung ?? raw?.tong_muc_tho ?? 0);
  const moi = chuanSo(raw?.thong_ke?.moi ?? raw?.moi?.length ?? 0);
  return taoBanGhi({
    viec: 'tram-hai-quan',
    luc: luc || raw?.thoi_gian,
    loiNguon,
    conViec,
    daXuLy: loiNguon ? 0 : conViec,
    moi,
    lyDo,
    soLanCanhBaoTruoc,
  });
}

export function banGhiTuTuTai(raw = {}, { luc = null, soLanCanhBaoTruoc = 0 } = {}) {
  const tk = raw?.thong_ke || {};
  const boQuaList = Array.isArray(raw?.bo_qua_can_thu_cong) ? raw.bo_qua_can_thu_cong : [];
  const khongCauTrucDieu = chuanSo(
    tk.khong_cau_truc_dieu
    ?? boQuaList.filter((b) => b?.ly_do === 'KHONG_CO_CAU_TRUC_DIEU').length,
  );
  const conViec = Math.max(
    0,
    chuanSo(tk.ung_vien_tai_toan_van) + chuanSo(tk.ung_vien_trich_dieu_khoan) - khongCauTrucDieu,
  );
  const daXuLyThanhCong = chuanSo(tk.da_xu_ly ?? raw?.da_xu_ly?.length ?? 0);
  const daGhiChan = chuanSo(tk.da_ghi_chan ?? raw?.da_ghi_chan?.length ?? 0);
  const daXuLy = daXuLyThanhCong + daGhiChan;
  const lyDo = [];

  for (const f of raw?.that_bai || []) {
    lyDo.push(`${f?.slug || 'van-ban'}: ${f?.ly_do || 'THAT_BAI'}`);
  }
  if (conViec > 0 && daXuLy === 0) {
    const actionableBoQua = boQuaList.filter(
      (b) => b?.ly_do !== 'TAM_HOAN_PDF_HET_HIEU_LUC_CHO_C1' && b?.ly_do !== 'KHONG_CO_CAU_TRUC_DIEU',
    );
    for (const b of actionableBoQua.slice(0, 5)) {
      lyDo.push(`${b?.slug || 'van-ban'}: ${b?.ly_do || 'BO_QUA'}`);
    }
  }

  return taoBanGhi({
    viec: 'tu-tai-toan-van',
    luc: luc || raw?.thoi_gian,
    loiNguon: (raw?.that_bai || []).length > 0,
    conViec,
    daXuLy,
    moi: daXuLyThanhCong,
    lyDo,
    soLanCanhBaoTruoc,
  });
}

export function banGhiTuNguMo(raw = {}, { luc = null, soLanCanhBaoTruoc = 0 } = {}) {
  const td = raw?.tat_dinh || raw || {};
  const kd = raw?.kho_dream_de_xuat || null;
  const lechVanTay = chuanSo(td?.kiem_van_tay?.so_lech_van_tay);
  const trangDirty = chuanSo(td?.kiem_dep_units_wiki?.so_trang_dirty);
  const dreamLoi = kd && kd.hopLe === false ? (kd.loi || ['Kho đề xuất Dream không hợp lệ']) : [];
  const lyDo = [];

  if (lechVanTay > 0) lyDo.push(`Lệch vân tay SHA-256: ${lechVanTay}`);
  if (trangDirty > 0) lyDo.push(`Trang concept trôi điểm neo: ${trangDirty}`);
  lyDo.push(...dreamLoi);

  const tongDiemKiem = chuanSo(td?.kiem_van_tay?.tong_diem_kiem);
  const canXuLy = chuanSo(td?.thieu_sua_doi_dieu?.tong);
  const loiNguon = lechVanTay > 0 || dreamLoi.length > 0;

  return taoBanGhi({
    viec: 'ngu-mo',
    luc: luc || (td?.phien_ban ? `${td.phien_ban}T00:00:00Z` : null),
    loiNguon,
    conViec: tongDiemKiem,
    daXuLy: loiNguon ? 0 : tongDiemKiem,
    moi: canXuLy,
    lyDo,
    soLanCanhBaoTruoc,
  });
}

export function banGhiTuBaoCaoTuan(raw = {}, { luc = null, soLanCanhBaoTruoc = 0 } = {}) {
  const lyDo = [...(Array.isArray(raw?.loi_khac) ? raw.loi_khac : [])];
  if (raw?.nhu_cau_ok === false) {
    lyDo.push(raw?.nhu_cau_loi || 'Không tải được dữ liệu nhu-cau từ hs-code-api');
  }
  const loiNguon = raw?.nhu_cau_ok === false || lyDo.length > 0;
  const tongDiemMu = chuanSo(raw?.tong_diem_mu);
  const cao = chuanSo(raw?.cao);

  return taoBanGhi({
    viec: 'bao-cao-tuan',
    luc: luc || raw?.thoi_gian,
    loiNguon,
    conViec: tongDiemMu,
    daXuLy: loiNguon ? 0 : tongDiemMu,
    moi: cao,
    lyDo,
    soLanCanhBaoTruoc,
  });
}

export const CAP_NHAT_SUC_KHOE_TU_DU_LIEU = Object.freeze({
  radar: banGhiTuRadar,
  'radar-va-hieu-luc': banGhiTuRadar,
  tram_hai_quan: banGhiTuTramHaiQuan,
  'tram-hai-quan': banGhiTuTramHaiQuan,
  tu_tai: banGhiTuTuTai,
  'tu-tai-toan-van': banGhiTuTuTai,
  ngu_mo: banGhiTuNguMo,
  'ngu-mo': banGhiTuNguMo,
  bao_cao_tuan: banGhiTuBaoCaoTuan,
  'bao-cao-tuan': banGhiTuBaoCaoTuan,
});

export function khoiTaoBangSucKhoe() {
  const bang = {};
  for (const viec of DANH_SACH_VIEC_SUC_KHOE) {
    bang[viec] = { ...BAN_GHI_MAC_DINH, viec };
  }
  return bang;
}

export function docTrangThaiTuMarkdown(markdown = '') {
  const bang = khoiTaoBangSucKhoe();
  const s = String(markdown || '');
  const idxStart = s.indexOf(STATE_OPEN);
  const idxEnd = idxStart >= 0 ? s.indexOf(STATE_CLOSE, idxStart + STATE_OPEN.length) : -1;
  if (idxStart < 0 || idxEnd < 0) return bang;

  const rawJson = s.slice(idxStart + STATE_OPEN.length, idxEnd).trim();
  try {
    const parsed = JSON.parse(rawJson);
    for (const viec of DANH_SACH_VIEC_SUC_KHOE) {
      if (parsed?.[viec] && typeof parsed[viec] === 'object') {
        bang[viec] = {
          ...BAN_GHI_MAC_DINH,
          ...parsed[viec],
          viec,
          ly_do: chuanLyDo(parsed[viec].ly_do),
          so_lan_canh_bao_lien_tiep: chuanSo(parsed[viec].so_lan_canh_bao_lien_tiep),
        };
      }
    }
  } catch {
    return khoiTaoBangSucKhoe();
  }
  return bang;
}

export function capNhatBangSucKhoe(bangHienTai, banGhiMoi) {
  const next = { ...khoiTaoBangSucKhoe(), ...(bangHienTai || {}) };
  if (banGhiMoi?.viec && DANH_SACH_VIEC_SUC_KHOE.includes(banGhiMoi.viec)) {
    next[banGhiMoi.viec] = {
      ...BAN_GHI_MAC_DINH,
      ...banGhiMoi,
      ly_do: chuanLyDo(banGhiMoi.ly_do),
      so_lan_canh_bao_lien_tiep: chuanSo(banGhiMoi.so_lan_canh_bao_lien_tiep),
    };
  }
  return next;
}

function bieuTuongTrangThai(tt) {
  if (tt === 'OK') return 'OK';
  if (tt === 'CANH_BAO') return 'CANH_BAO';
  if (tt === 'LOI') return 'LOI';
  return 'CHUA_CHAY';
}

export function taoNoiDungTheSucKhoe(bang, { luc = new Date().toISOString() } = {}) {
  const safe = { ...khoiTaoBangSucKhoe(), ...(bang || {}) };
  const coLoi = DANH_SACH_VIEC_SUC_KHOE.filter((v) => safe[v].trang_thai === 'LOI');
  const coCanhBao = DANH_SACH_VIEC_SUC_KHOE.filter((v) => safe[v].trang_thai === 'CANH_BAO');
  const tongQuan = coLoi.length > 0
    ? `LOI (${coLoi.join(', ')})`
    : coCanhBao.length > 0
      ? `CANH_BAO (${coCanhBao.join(', ')})`
      : 'OK';

  const lines = [
    '# Sức khoẻ vận hành tự động (5 việc theo lịch)',
    '',
    `- **Cập nhật gần nhất**: \`${luc}\``,
    `- **Tổng quan**: \`${tongQuan}\``,
    '',
    '> Quy tắc chống xanh giả: lỗi nguồn hoặc còn việc chờ mà `da_xu_ly = 0` → `CANH_BAO`; `CANH_BAO` **3 lần liên tiếp** → `LOI` (báo đỏ). Một lần `OK` → đếm cảnh báo liên tiếp về `0`.',
    '',
    '| Việc | Mô tả | Trạng thái | Còn việc / Đã xử lý / Mới | Cảnh báo liên tiếp | Lần chạy gần nhất | Lý do |',
    '|---|---|---|---|---:|---|---|',
  ];

  for (const viec of DANH_SACH_VIEC_SUC_KHOE) {
    const r = safe[viec];
    const lyDoStr = r.ly_do?.length ? r.ly_do.join('; ').replace(/\|/g, '\\|') : '—';
    const countStr = r.so_lan_canh_bao_lien_tiep > 0 ? `${r.so_lan_canh_bao_lien_tiep} lần` : '0';
    lines.push(
      `| \`${viec}\` | ${NHAN_VIEC[viec] || viec} | \`${bieuTuongTrangThai(r.trang_thai)}\` | ${r.con_viec} / ${r.da_xu_ly} / ${r.moi} | ${countStr} | ${r.luc ? `\`${r.luc}\`` : '—'} | ${lyDoStr} |`,
    );
  }

  lines.push('');
  lines.push(`${STATE_OPEN}`);
  lines.push(JSON.stringify(safe, null, 2));
  lines.push(`${STATE_CLOSE}`);
  lines.push('');

  return lines.join('\n');
}
