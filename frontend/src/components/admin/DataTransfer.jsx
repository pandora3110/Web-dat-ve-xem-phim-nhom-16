export async function readImportFile(file) {
  if (file.size > 10 * 1024 * 1024) throw new Error("File nhập tối đa 10 MB.");
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".json")) {
    const parsed = JSON.parse(await file.text());
    const rows = Array.isArray(parsed) ? parsed : parsed?.data;
    if (!Array.isArray(rows)) throw new Error("JSON cần là một mảng bản ghi hoặc có thuộc tính data là mảng.");
    if (rows.length > 1000) throw new Error("Mỗi lần nhập tối đa 1.000 dòng.");
    return rows;
  }
  if (!/\.(xlsx|xls|csv)$/.test(lower)) throw new Error("Chỉ hỗ trợ Excel (.xlsx, .xls, .csv) hoặc JSON (.json).");
  const XLSX = await import("xlsx");
  const workbook = XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: true });
  const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!firstSheet) throw new Error("File Excel không có trang tính.");
  const rows = XLSX.utils.sheet_to_json(firstSheet, { defval: "", raw: true });
  if (rows.length > 1000) throw new Error("Mỗi lần nhập tối đa 1.000 dòng.");
  return rows;
}

export async function exportExcel(filename, sheetName, rows) {
  const XLSX = await import("xlsx");
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(rows), sheetName);
  XLSX.writeFile(workbook, `${filename}.xlsx`);
}

export function exportJson(filename, rows) {
  const blob = new Blob([JSON.stringify(rows, null, 2)], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${filename}.json`;
  anchor.click();
  URL.revokeObjectURL(url);
}

export async function fetchAllPages(fetchPage, filters = {}) {
  const first = await fetchPage({ ...filters, page: 1, limit: 100 });
  if (Array.isArray(first)) return first;
  const results = [...(first.data ?? [])];
  for (let page = 2; page <= (first.totalPages ?? 1); page += 1) {
    const next = await fetchPage({ ...filters, page, limit: 100 });
    results.push(...(next.data ?? []));
  }
  return results;
}

export function normalizedHeader(value) {
  return String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d").toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function field(row, aliases) {
  const pairs = Object.entries(row ?? {}).map(([key, value]) => [normalizedHeader(key), value]);
  for (const alias of aliases) {
    const key = normalizedHeader(alias);
    const pair = pairs.find(([candidate]) => candidate === key);
    if (pair) return pair[1];
  }
  return "";
}

export function localDateTime(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const parts = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(value);
    const get = type => parts.find(part => part.type === type)?.value ?? "00";
    return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
  }
  const text = String(value ?? "").trim();
  if (!text) return "";
  if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}.*(?:Z|[+-]\d{2}:?\d{2})$/i.test(text)) {
    const parsed = new Date(text);
    return Number.isNaN(parsed.getTime()) ? "" : localDateTime(parsed);
  }
  if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(text)) return text.replace(" ", "T").slice(0, 16);
  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? "" : localDateTime(parsed);
}

export function ImportPreview({ title, rows, busy, onClose, onImport }) {
  const valid = rows.filter(row => !row.error && !row.duplicate).length;
  const duplicates = rows.filter(row => row.duplicate).length;
  const errors = rows.filter(row => row.error).length;
  return <div className="admin-modal-backdrop" onClick={event => { if (event.target === event.currentTarget && !busy) onClose(); }}>
    <section className="admin-modal admin-import-modal">
      <h2>{title}</h2>
      <p className="admin-import-summary">{rows.length} dòng · {valid} hợp lệ · {duplicates} trùng · {errors} lỗi</p>
      <div className="admin-import-table-wrap"><table className="admin-data-table"><thead><tr><th>Dòng</th><th>Bản ghi</th><th>Kết quả kiểm tra</th></tr></thead>
        <tbody>{rows.map(row => <tr key={row.rowNumber}><td>{row.rowNumber}</td><td>{row.label}</td><td className={row.error || row.duplicate ? "admin-import-bad" : "admin-import-good"}>{row.error || (row.duplicate ? "Trùng dữ liệu, sẽ bỏ qua" : "Sẵn sàng nhập")}</td></tr>)}</tbody>
      </table></div>
      <footer><button disabled={busy} onClick={onClose}>Hủy</button><button className="admin-primary" disabled={busy || valid === 0} onClick={() => onImport(rows.filter(row => !row.error && !row.duplicate))}>{busy ? "Đang nhập..." : `Nhập ${valid} bản ghi`}</button></footer>
    </section>
  </div>;
}
