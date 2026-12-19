// Bộ công cụ bảng biểu pháp quy chuẩn hóa sau OCR (`OTSL` / `HTML` / nối xuyên trang / kiểm ô `CAS mod-10` & mã HS).
// Thuần Node.js 22+ (0 thư viện ngoài) tích hợp từ Kit `oz-deep-research` PR #115 cho `oz-wiki-plhq`.

export const BANG_BIEU_SCHEMA = 'bang-bieu-ocr@1.0.0';
export const MAX_SPAN_PER_CELL = 64;

const HTML_ENTITY_MAP = Object.freeze({
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
});

/** Chuẩn hóa văn bản ô bảng sang Unicode NFC, giữ xuống dòng `<br>` và giải mã thực thể HTML cơ bản. */
export function cleanCellText(raw) {
  return String(raw ?? '')
    .normalize('NFC')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, g) => {
      if (g[0] === '#') {
        const code = g[1].toLowerCase() === 'x' ? parseInt(g.slice(2), 16) : parseInt(g.slice(1), 10);
        return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : m;
      }
      return HTML_ENTITY_MAP[g.toLowerCase()] ?? m;
    })
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function clampSpan(val) {
  const n = Number.parseInt(String(val || '1'), 10);
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(n, MAX_SPAN_PER_CELL);
}

/** Kiểm tra chữ số kiểm tra mod-10 chuẩn CAS Registry (`7429-90-5` -> true, lỗi in Công báo `10037-74-3` -> false). */
export function isValidCasMod10(cas) {
  const m = /^(\d{2,7})-(\d{2})-(\d)$/.exec(String(cas || '').trim());
  if (!m) return false;
  const digits = `${m[1]}${m[2]}`;
  let sum = 0;
  for (let i = 0; i < digits.length; i += 1) {
    sum += Number(digits[digits.length - 1 - i]) * (i + 1);
  }
  return sum % 10 === Number(m[3]);
}

function parseHtmlTableGrid(html) {
  const trMatches = [...String(html || '').matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)];
  const matrix = [];
  const occupied = new Map();
  let headerRowCount = 0;
  let maxCols = 0;
  let inHeaderPrefix = true;

  for (let r = 0; r < trMatches.length; r += 1) {
    const rowHtml = trMatches[r][1];
    const row = [];
    let c = 0;
    const cellMatches = [...rowHtml.matchAll(/<(th|td)\b([^>]*)>([\s\S]*?)<\/\1>/gi)];
    let rowHasTh = false;
    let rowHasTd = false;

    const fillOccupied = () => {
      while (occupied.has(`${r}:${c}`)) {
        row[c] = occupied.get(`${r}:${c}`);
        c += 1;
      }
    };

    for (const cm of cellMatches) {
      fillOccupied();
      const tag = cm[1].toLowerCase();
      const attrs = cm[2] || '';
      const text = cleanCellText(cm[3]);
      if (tag === 'th') rowHasTh = true;
      else rowHasTd = true;

      const colspan = clampSpan(/colspan\s*=\s*["']?(\d+)/i.exec(attrs)?.[1]);
      const rowspan = clampSpan(/rowspan\s*=\s*["']?(\d+)/i.exec(attrs)?.[1]);

      for (let dc = 0; dc < colspan; dc += 1) row[c + dc] = text;
      if (rowspan > 1) {
        for (let dr = 1; dr < rowspan; dr += 1) {
          for (let dc = 0; dc < colspan; dc += 1) {
            occupied.set(`${r + dr}:${c + dc}`, text);
          }
        }
      }
      c += colspan;
    }
    fillOccupied();
    if (inHeaderPrefix && rowHasTh && !rowHasTd) headerRowCount += 1;
    else inHeaderPrefix = false;

    maxCols = Math.max(maxCols, row.length);
    matrix.push(row);
  }

  for (const r of matrix) {
    while (r.length < maxCols) r.push('');
  }
  return { format: 'html', columnCount: maxCols, headerRowCount, rows: matrix };
}

function parseOtslTableGrid(otsl) {
  const cleaned = String(otsl || '')
    .replace(/<\/?otsl\b[^>]*>/gi, '')
    .trim();
  if (!cleaned) return { format: 'otsl', columnCount: 0, headerRowCount: 0, rows: [] };

  const tokenRe = /<(ched|fcel|ecel|lcel|ucel|xcel|rhed|srow|nl)\s*\/?>/gi;
  const rawRows = [];
  let currentRow = [];
  let lastIndex = 0;
  let currentCellTag = null;
  let m;

  const pushCurrentCell = (endIdx) => {
    if (!currentCellTag) return;
    currentRow.push({ tag: currentCellTag, text: cleanCellText(cleaned.slice(lastIndex, endIdx)) });
    currentCellTag = null;
  };

  while ((m = tokenRe.exec(cleaned)) !== null) {
    const tag = m[1].toLowerCase();
    pushCurrentCell(m.index);
    if (tag === 'nl') {
      if (currentRow.length > 0) rawRows.push(currentRow);
      currentRow = [];
    } else {
      currentCellTag = tag;
    }
    lastIndex = m.index + m[0].length;
  }
  pushCurrentCell(cleaned.length);
  if (currentRow.length > 0) rawRows.push(currentRow);

  let maxCols = 0;
  let headerRowCount = 0;
  let inHeaderPrefix = true;
  const matrix = [];

  for (let r = 0; r < rawRows.length; r += 1) {
    const tokens = rawRows[r];
    const row = [];
    const isHeaderRow = tokens.some((t) => t.tag === 'ched');
    for (let c = 0; c < tokens.length; c += 1) {
      const { tag, text } = tokens[c];
      if (tag === 'lcel') row[c] = c > 0 ? row[c - 1] ?? '' : '';
      else if (tag === 'ucel') row[c] = r > 0 ? matrix[r - 1]?.[c] ?? '' : '';
      else if (tag === 'xcel') row[c] = r > 0 ? matrix[r - 1]?.[c] ?? (c > 0 ? row[c - 1] ?? '' : '') : c > 0 ? row[c - 1] ?? '' : '';
      else if (tag === 'ecel') row[c] = '';
      else row[c] = text;
    }
    if (inHeaderPrefix && isHeaderRow) headerRowCount += 1;
    else inHeaderPrefix = false;

    maxCols = Math.max(maxCols, row.length);
    matrix.push(row);
  }

  for (const r of matrix) {
    while (r.length < maxCols) r.push('');
  }
  return { format: 'otsl', columnCount: maxCols, headerRowCount, rows: matrix };
}

/**
 * Giải mã bảng từ `OTSL` (`Granite Docling V2 / DocLang`) hoặc `HTML <table>` (`PaddleOCR-VL / PP-StructureV3`)
 * thành lưới 2D đồng nhất đã bung `colspan`/`rowspan` và chuẩn hóa Unicode NFC.
 */
export function parseTableMarkupToGrid(input, { format = 'auto' } = {}) {
  const raw = String(input || '').trim();
  if (!raw) return { format: 'empty', columnCount: 0, headerRowCount: 0, rows: [] };
  const chosen = format === 'auto'
    ? /<(ched|fcel|lcel|ucel|xcel|ecel)\b/i.test(raw)
      ? 'otsl'
      : 'html'
    : String(format).toLowerCase();
  if (chosen === 'otsl') return parseOtslTableGrid(raw);
  if (chosen === 'html') return parseHtmlTableGrid(raw);
  throw new Error(`UNSUPPORTED_TABLE_FORMAT: ${chosen}`);
}

function normalizeHeaderRowKey(row) {
  return (Array.isArray(row) ? row : []).map((c) => cleanCellText(c).toLowerCase()).join('|');
}

function parseLeadingStt(row) {
  const cell = String(row?.[0] || '').trim();
  return /^\d{1,5}$/.test(cell) ? Number(cell) : null;
}

/**
 * Nối bảng bị ngắt ngang qua nhiều trang PDF (`MPDocBench` / `restructure_pages` cho TT/NĐ & TB-TCHQ).
 * Tự động bỏ dòng tiêu đề lặp ở trang kế tiếp và giữ danh sách trang nguồn `sourcePages`.
 */
export function mergeContinuedTablesAcrossPages(pageTables, { allowHeaderlessContinuation = true } = {}) {
  if (!Array.isArray(pageTables) || pageTables.length === 0) return [];
  const sorted = [...pageTables]
    .filter((t) => t && Array.isArray(t.rows) && t.rows.length > 0)
    .sort((a, b) => Number(a.page || 1) - Number(b.page || 1));
  if (sorted.length === 0) return [];

  const merged = [];
  for (const tbl of sorted) {
    const pageNum = Number(tbl.page || 1);
    const cols = Number(tbl.columnCount || tbl.rows[0]?.length || 0);
    const headerCount = Math.max(0, Number(tbl.headerRowCount || 0));
    const lastGroup = merged[merged.length - 1];

    let canContinue = false;
    let stripHeaderRows = 0;

    if (lastGroup && lastGroup.columnCount === cols && cols > 0 && pageNum >= lastGroup.lastPage) {
      const prevHeaderKey = lastGroup.headerRowCount > 0 ? normalizeHeaderRowKey(lastGroup.rows[0]) : '';
      const nextHeaderKey = headerCount > 0 ? normalizeHeaderRowKey(tbl.rows[0]) : '';
      const repeatedHeaderMatches = Boolean(prevHeaderKey && nextHeaderKey && prevHeaderKey === nextHeaderKey);

      const prevLastStt = parseLeadingStt(lastGroup.rows[lastGroup.rows.length - 1]);
      const firstDataRow = tbl.rows[repeatedHeaderMatches ? headerCount : 0];
      const nextFirstStt = parseLeadingStt(firstDataRow);
      const sequentialStt = prevLastStt !== null && nextFirstStt !== null && nextFirstStt === prevLastStt + 1;

      if (tbl.continuedHint === true || repeatedHeaderMatches || sequentialStt || (allowHeaderlessContinuation && headerCount === 0)) {
        canContinue = true;
        if (repeatedHeaderMatches) stripHeaderRows = Math.min(headerCount, tbl.rows.length);
      }
    }

    if (canContinue) {
      lastGroup.rows.push(...tbl.rows.slice(stripHeaderRows));
      if (!lastGroup.sourcePages.includes(pageNum)) lastGroup.sourcePages.push(pageNum);
      lastGroup.lastPage = pageNum;
    } else {
      merged.push({
        tableId: tbl.tableId || `tbl-p${pageNum}-${merged.length + 1}`,
        columnCount: cols,
        headerRowCount: headerCount,
        firstPage: pageNum,
        lastPage: pageNum,
        sourcePages: [pageNum],
        rows: tbl.rows.map((r) => [...r]),
      });
    }
  }
  return merged;
}

/**
 * Kiểm chứng bất biến dữ liệu trên từng ô bảng phụ lục pháp quy / TB-TCHQ:
 * Hỗ trợ nhiều mã HS trong 1 ô (`2620.99.90; 2621.90.90`), kiểm Chương 01..98, bắt lỗi mã CAS mod-10 & hàng gãy cột.
 */
export function auditLegalTableCells(tableGrid) {
  const rows = Array.isArray(tableGrid?.rows) ? tableGrid.rows : [];
  if (rows.length === 0) {
    return {
      ok: false,
      tier: 'TABLE_QUARANTINE',
      issues: [{ code: 'EMPTY_TABLE', message: 'Bảng rỗng.' }],
      stats: { totalRows: 0, dataRows: 0, validHsTokens: 0, invalidHsTokens: 0, validCasTokens: 0, invalidCasTokens: 0 },
    };
  }

  const headerRows = Math.max(0, Number(tableGrid.headerRowCount || 0));
  const expectedCols = Number(tableGrid.columnCount || rows[0].length || 0);
  const issues = [];
  const stats = { totalRows: rows.length, dataRows: Math.max(0, rows.length - headerRows), validHsTokens: 0, invalidHsTokens: 0, validCasTokens: 0, invalidCasTokens: 0 };

  for (let r = 0; r < rows.length; r += 1) {
    const row = rows[r];
    if (!Array.isArray(row) || row.length !== expectedCols) {
      issues.push({ code: 'COLUMN_COUNT_MISMATCH', row: r, expectedCols, actualCols: Array.isArray(row) ? row.length : 0 });
      continue;
    }
    if (r < headerRows) continue;

    for (let c = 0; c < row.length; c += 1) {
      const cell = String(row[c] ?? '').normalize('NFC').trim();
      for (const cm of cell.matchAll(/\b\d{2,7}-\d{2}-\d\b/g)) {
        if (isValidCasMod10(cm[0])) stats.validCasTokens += 1;
        else {
          stats.invalidCasTokens += 1;
          issues.push({ code: 'CAS_MOD10_ERROR', row: r, col: c, value: cm[0] });
        }
      }
      for (const hm of cell.matchAll(/\b(\d{4}(?:\.\d{2}){1,2})\b/g)) {
        const ch = Number(hm[1].slice(0, 2));
        if (ch >= 1 && ch <= 98) stats.validHsTokens += 1;
        else {
          stats.invalidHsTokens += 1;
          issues.push({ code: 'OUT_OF_RANGE_HS_CHAPTER', row: r, col: c, value: hm[1] });
        }
      }
    }
  }

  const blocking = issues.some((x) => x.code === 'COLUMN_COUNT_MISMATCH' || x.code === 'OUT_OF_RANGE_HS_CHAPTER');
  return {
    ok: !blocking && stats.invalidCasTokens === 0,
    tier: blocking || stats.invalidCasTokens > 0 ? 'TABLE_QUARANTINE' : 'TABLE_READY',
    issues,
    stats,
  };
}

/** Chấm độ khớp ô bảng (`Cell Precision / Recall / F1`) giữa bản OCR dự đoán và bản chuẩn đối chứng. */
export function scoreTableCellExtractionF1(predRows, goldRows) {
  const norm = (v) => cleanCellText(v).replace(/\s+/g, ' ').toLowerCase();
  const pRows = Array.isArray(predRows) ? predRows : [];
  const gRows = Array.isArray(goldRows) ? goldRows : [];
  const pMap = new Map();
  const gMap = new Map();

  for (let r = 0; r < pRows.length; r += 1) {
    for (let c = 0; c < (pRows[r] || []).length; c += 1) pMap.set(`${r}:${c}`, norm(pRows[r][c]));
  }
  for (let r = 0; r < gRows.length; r += 1) {
    for (let c = 0; c < (gRows[r] || []).length; c += 1) gMap.set(`${r}:${c}`, norm(gRows[r][c]));
  }

  let matched = 0;
  for (const [k, gv] of gMap.entries()) {
    if (pMap.get(k) === gv) matched += 1;
  }
  const precision = pMap.size > 0 ? matched / pMap.size : 0;
  const recall = gMap.size > 0 ? matched / gMap.size : 0;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
  return {
    precision: Math.round(precision * 10000) / 10000,
    recall: Math.round(recall * 10000) / 10000,
    f1: Math.round(f1 * 10000) / 10000,
    matchedCells: matched,
    predictedCells: pMap.size,
    goldCells: gMap.size,
    shapeMatch: pRows.length === gRows.length && (pRows[0]?.length || 0) === (gRows[0]?.length || 0),
  };
}
