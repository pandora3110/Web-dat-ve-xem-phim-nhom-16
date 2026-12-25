import { useEffect, useState } from "react";

export function useRowSelection(rows) {
  const [selected, setSelected] = useState([]);
  const toggle = id => setSelected(current => current.includes(String(id))
    ? current.filter(value => value !== String(id))
    : [...current, String(id)]);
  const togglePage = () => {
    const ids = rows.map(row => String(row.id));
    const allSelected = ids.length > 0 && ids.every(id => selected.includes(id));
    setSelected(current => allSelected
      ? current.filter(id => !ids.includes(id))
      : [...new Set([...current, ...ids])]);
  };
  const clear = () => setSelected([]);
  return { selected, toggle, togglePage, clear, isSelected: id => selected.includes(String(id)), pageSelected: rows.length > 0 && rows.every(row => selected.includes(String(row.id))) };
}

export function PageSize({ value, onChange }) {
  return <label className="admin-table-size">Số dòng
    <select value={value} onChange={event => onChange(Number(event.target.value))}>
      <option value={10}>10</option><option value={15}>15</option>
    </select>
    / trang
  </label>;
}

export function ColumnPicker({ storageKey, columns, visible, onChange }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || "null");
      if (Array.isArray(saved)) onChange(saved.filter(key => columns.some(column => column.key === key)));
    } catch { /* Ignore invalid saved preferences. */ }
  }, [storageKey]);
  const update = key => {
    const next = visible.includes(key) ? visible.filter(item => item !== key) : [...visible, key];
    if (next.length === 0) return;
    onChange(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* Storage may be unavailable. */ }
  };
  return <div className="admin-column-picker">
    <button type="button" onClick={() => setOpen(value => !value)}>Cột hiển thị ▾</button>
    {open && <div className="admin-column-menu">
      {columns.map(column => <label key={column.key}>
        <input type="checkbox" checked={visible.includes(column.key)} onChange={() => update(column.key)} />
        {column.label}
      </label>)}
    </div>}
  </div>;
}

export function Pager({ page, totalPages, total, pageSize, onPageChange }) {
  return <div className="admin-table-footer">
    <span>{total ? `Hiển thị ${Math.min((page - 1) * pageSize + 1, total)}–${Math.min(page * pageSize, total)} / ${total}` : "Không có bản ghi"}</span>
    <div className="admin-pager">
      <button disabled={page <= 1} onClick={() => onPageChange(page - 1)}>← Trước</button>
      <span>Trang {page} / {Math.max(1, totalPages)}</span>
      <button disabled={page >= totalPages} onClick={() => onPageChange(page + 1)}>Tiếp →</button>
    </div>
  </div>;
}

export function ColumnVisibility({ columns, visible, children }) {
  return children(key => visible.includes(key));
}

export function useAdminShortcuts({ onCreate, searchRef }) {
  useEffect(() => {
    const handleKeyDown = event => {
      if (!event.ctrlKey || !event.altKey || event.metaKey || event.shiftKey) return;
      if (document.querySelector(".admin-modal-backdrop")) return;
      const key = event.key.toLowerCase();
      if (key !== "n" && key !== "f") return;
      event.preventDefault();
      if (key === "n") onCreate?.();
      if (key === "f") searchRef?.current?.focus();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onCreate, searchRef]);
}
