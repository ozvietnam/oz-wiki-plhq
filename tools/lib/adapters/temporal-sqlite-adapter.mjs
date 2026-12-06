// Đầu nối Rút-Cắm Đồ thị Lưỡng Thời Gian `node:sqlite` + Mốc Thời Hạn Chính Sách Thuế (`tax_policy_cliffs`) — ORD-03
// Thuần Node.js 22+ (`node:sqlite`), 0 thư viện ngoài, 0 IP nội bộ, 0 tính thuế thay hs-code-api.
export const TEMPORAL_SQLITE_SCHEMA = 'temporal-sqlite-plhq@1.0.0';
const RE_NGAY = /^\d{4}-\d{2}-\d{2}$/;
const cliffRow = (cliff_id, doc_id, effective_from, inclusive_end_date, revert_date, post_expiry_rule) => ({
  cliff_id, doc_id, policy_type: 'VAT_REDUCTION_SUNSET', effective_from, inclusive_end_date, revert_date,
  post_expiry_rule, hs_api_sync_field: 'vatReductionPolicyBasis',
});

export const MAC_DINH_TAX_POLICY_CLIFFS = Object.freeze([
  cliffRow('VAT_8PCT_2026_ND174', '174/2025/NĐ-CP', '2025-07-01', '2026-12-31', '2027-01-01',
    'Hết thời hạn giảm thuế GTGT theo NĐ 174/2025/NĐ-CP từ 2027-01-01 trừ khi có Nghị quyết Quốc hội gia hạn.'),
  cliffRow('VAT_8PCT_2026_NQ204', '204/2025/QH15', '2025-07-01', '2026-12-31', '2027-01-01',
    'Hết thời hạn giảm thuế GTGT theo NQ 204/2025/QH15 từ 2027-01-01 trừ khi có Nghị quyết Quốc hội mới.'),
  cliffRow('VAT_8PCT_2025_H1', '180/2024/NĐ-CP', '2025-01-01', '2025-06-30', '2025-07-01',
    'Hết hạn giảm thuế GTGT H1/2025 từ 2025-07-01 (chuyển tiếp sang NĐ 174/2025/NĐ-CP).'),
  cliffRow('VAT_8PCT_2024_H2', '72/2024/NĐ-CP', '2024-07-01', '2024-12-31', '2025-01-01',
    'Hết hạn giảm thuế GTGT H2/2024 từ 2025-01-01 (chuyển tiếp sang NĐ 180/2024/NĐ-CP).'),
]);

function kiemNgay(ngay, ten = 'tai_ngay') {
  if (typeof ngay !== 'string' || !RE_NGAY.test(ngay)) throw new RangeError(`${ten} phải theo định dạng YYYY-MM-DD`);
  return ngay;
}

export async function taoKhoLuongThoiGianSqlite({ dbPath = ':memory:', cliffs = MAC_DINH_TAX_POLICY_CLIFFS } = {}) {
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(dbPath);
  db.exec(`
    CREATE TABLE IF NOT EXISTS legal_nodes (
      node_version_id TEXT PRIMARY KEY, logical_node_id TEXT NOT NULL, doc_id TEXT NOT NULL,
      noi_dung_nfc TEXT NOT NULL, valid_from TEXT NOT NULL, valid_to TEXT NOT NULL DEFAULT '9999-12-31',
      tx_start TEXT NOT NULL DEFAULT '1970-01-01T00:00:00Z', tx_end TEXT NOT NULL DEFAULT '9999-12-31T23:59:59Z',
      partial_state TEXT NOT NULL DEFAULT 'ACTIVE'
    );
    CREATE TABLE IF NOT EXISTS legal_edges (
      edge_id TEXT PRIMARY KEY, source_doc_id TEXT NOT NULL, target_logical_id TEXT NOT NULL,
      relation_type TEXT NOT NULL, affected_subscope TEXT, valid_from TEXT NOT NULL,
      valid_to TEXT NOT NULL DEFAULT '9999-12-31', tx_end TEXT NOT NULL DEFAULT '9999-12-31T23:59:59Z'
    );
    CREATE TABLE IF NOT EXISTS tax_policy_cliffs (
      cliff_id TEXT PRIMARY KEY, doc_id TEXT NOT NULL, policy_type TEXT NOT NULL, effective_from TEXT NOT NULL,
      inclusive_end_date TEXT NOT NULL, revert_date TEXT NOT NULL, post_expiry_rule TEXT NOT NULL, hs_api_sync_field TEXT NOT NULL
    );
  `);

  const cliffTheoDoc = new Map();
  const insCliff = db.prepare('INSERT OR REPLACE INTO tax_policy_cliffs VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  for (const c of cliffs) {
    insCliff.run(c.cliff_id, c.doc_id, c.policy_type, c.effective_from, c.inclusive_end_date, c.revert_date, c.post_expiry_rule, c.hs_api_sync_field);
    cliffTheoDoc.set(c.doc_id, c);
  }
  const insNode = db.prepare('INSERT OR REPLACE INTO legal_nodes VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
  const updDongTx = db.prepare('UPDATE legal_nodes SET tx_end = ? WHERE node_version_id = ?');
  const insEdge = db.prepare('INSERT OR REPLACE INTO legal_edges VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  const qTaiNgay = db.prepare(`
    SELECT n.node_version_id, n.logical_node_id, n.doc_id, n.noi_dung_nfc, n.valid_from, n.valid_to, n.partial_state,
           c.cliff_id, c.inclusive_end_date, c.revert_date, c.post_expiry_rule, c.hs_api_sync_field
    FROM legal_nodes n LEFT JOIN tax_policy_cliffs c ON c.doc_id = n.doc_id
    WHERE n.valid_from <= ? AND ? < n.valid_to AND n.tx_end = '9999-12-31T23:59:59Z'
      AND n.partial_state IN ('ACTIVE', 'AMENDED_VERSION', 'PARTIALLY_REPEALED')
    ORDER BY n.valid_from DESC, n.node_version_id ASC
  `);
  const qDemLichSu = db.prepare('SELECT COUNT(*) AS tong FROM legal_nodes WHERE logical_node_id = ?');

  return {
    schema: TEMPORAL_SQLITE_SCHEMA,
    ghiNut({ nodeVersionId, logicalNodeId, docId, noiDung, validFrom, hetHieuLucTu = null, partialState = 'ACTIVE', txStart = '1970-01-01T00:00:00Z', txEnd = '9999-12-31T23:59:59Z' }) {
      const cliff = cliffTheoDoc.get(docId);
      const validTo = !hetHieuLucTu ? '9999-12-31' : (cliff && hetHieuLucTu === cliff.inclusive_end_date ? cliff.revert_date : hetHieuLucTu);
      insNode.run(nodeVersionId, logicalNodeId, docId, String(noiDung || '').normalize('NFC'), kiemNgay(validFrom, 'validFrom'), validTo === '9999-12-31' ? validTo : kiemNgay(validTo, 'validTo'), txStart, txEnd, partialState);
    },
    dongPhienBanNut(nodeVersionId, txEndIso) {
      if (!txEndIso || typeof txEndIso !== 'string') throw new TypeError('txEndIso bắt buộc');
      updDongTx.run(txEndIso, nodeVersionId);
    },
    ghiCanh({ edgeId, sourceDocId, targetLogicalId, relationType, affectedSubscope = null, validFrom, validTo = '9999-12-31', txEnd = '9999-12-31T23:59:59Z' }) {
      insEdge.run(edgeId, sourceDocId, targetLogicalId, relationType, affectedSubscope, kiemNgay(validFrom, 'validFrom'), validTo === '9999-12-31' ? validTo : kiemNgay(validTo, 'validTo'), txEnd);
    },
    truyVanTaiNgay(taiNgay) {
      const ngay = kiemNgay(taiNgay);
      return qTaiNgay.all(ngay, ngay);
    },
    demPhienBanLichSu(logicalNodeId) {
      return Number(qDemLichSu.get(logicalNodeId)?.tong || 0);
    },
    kiemCanhBaoCliffTaiNgay(docId, taiNgay) {
      const ngay = kiemNgay(taiNgay);
      const c = cliffTheoDoc.get(docId);
      return c ? { ...c, da_qua_moc_cliff: ngay >= c.revert_date, sap_cham_cliff: ngay >= c.effective_from && ngay <= c.inclusive_end_date } : null;
    },
    close() { db.close(); },
  };
}
