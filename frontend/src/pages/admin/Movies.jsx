import { useEffect, useRef, useState } from "react";
import AdminLayout from "../../components/layout/AdminLayout";
import { exportExcel, exportJson, fetchAllPages, field, ImportPreview, normalizedHeader, readImportFile } from "../../components/admin/DataTransfer";
import { ColumnPicker, PageSize, Pager, useAdminShortcuts, useRowSelection } from "../../components/admin/TableFeatures";
import movieApi from "../../services/modules/movie.api";
import { youtubeEmbedUrl } from "../../utils/trailer";

const emptyForm = { title: "", description: "", duration: "", releaseDate: "", posterUrl: "", trailerUrl: "" };
const columns = [
  { key: "poster", label: "Poster" }, { key: "title", label: "Tên phim" },
  { key: "description", label: "Mô tả" }, { key: "duration", label: "Thời lượng" },
  { key: "releaseDate", label: "Ngày khởi chiếu" },
  { key: "trailerUrl", label: "Trailer" },
];
const cell = { padding: "12px 14px", borderBottom: "1px solid #edf0f4", textAlign: "left" };

export default function AdminMovies() {
  const [movies, setMovies] = useState([]), [total, setTotal] = useState(0);
  const [page, setPage] = useState(1), [pageSize, setPageSize] = useState(10), [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState(""), [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false), [editMovie, setEditMovie] = useState(null);
  const [detail, setDetail] = useState(null), [form, setForm] = useState(emptyForm), [saving, setSaving] = useState(false);
  const [visible, setVisible] = useState(columns.map(column => column.key));
  const [importRows, setImportRows] = useState(null), [importing, setImporting] = useState(false);
  const fileInput = useRef(null);
  const searchRef = useRef(null);
  const selection = useRowSelection(movies);

  const fetchMovies = () => {
    setLoading(true);
    movieApi.getAll({ page, limit: pageSize, search })
      .then(data => { setMovies(data.data); setTotal(data.total); setTotalPages(data.totalPages); })
      .finally(() => setLoading(false));
  };
  useEffect(() => { fetchMovies(); }, [page, pageSize, search]);

  const openCreate = () => { setEditMovie(null); setForm(emptyForm); setShowForm(true); };
  useAdminShortcuts({ onCreate: openCreate, searchRef });
  const openEdit = movie => {
    setEditMovie(movie);
    setForm({ title: movie.title, description: movie.description ?? "", duration: movie.duration,
      releaseDate: new Date(movie.releaseDate).toISOString().slice(0, 10), posterUrl: movie.posterUrl ?? "", trailerUrl: movie.trailerUrl ?? "" });
    setShowForm(true);
  };
  const save = async () => {
    if (form.trailerUrl.trim() && !youtubeEmbedUrl(form.trailerUrl)) return alert("Vui lòng nhập liên kết trailer YouTube hợp lệ.");
    setSaving(true);
    try {
      const payload = { ...form, duration: Number(form.duration) };
      if (editMovie) await movieApi.update(editMovie.id, payload); else await movieApi.create(payload);
      setShowForm(false); fetchMovies();
    } catch (error) { alert(error.response?.data?.message || "Không lưu được phim."); }
    finally { setSaving(false); }
  };
  const removeMany = async ids => {
    if (!confirm(`Xóa ${ids.length} phim đã chọn? Phim đang có suất chiếu hoặc đánh giá có thể bị database từ chối.`)) return;
    const results = await Promise.allSettled(ids.map(id => movieApi.remove(id)));
    const failed = results.filter(result => result.status === "rejected").length;
    selection.clear(); fetchMovies();
    if (failed) alert(`Đã xóa ${ids.length - failed} phim. ${failed} phim không xóa được vì còn dữ liệu liên quan.`);
  };
  const copyMovies = async ids => {
    if (ids.length > 1 && !confirm(`Tạo ${ids.length} bản sao phim? Bản sao sẽ không kèm suất chiếu và đánh giá.`)) return;
    try {
      const allMovies = await fetchAllPages(movieApi.getAll);
      const byId = new Map(allMovies.map(movie => [String(movie.id), movie]));
      const names = new Set(allMovies.map(movie => normalizedHeader(movie.title)));
      let copied = 0;
      const failed = [];
      for (const id of ids) {
        const movie = byId.get(String(id));
        if (!movie) { failed.push(String(id)); continue; }
        const base = `${movie.title} (bản sao)`;
        let title = base, suffix = 2;
        while (names.has(normalizedHeader(title))) title = `${base} ${suffix++}`;
        try {
          await movieApi.create({ title, description: movie.description ?? "", duration: movie.duration,
            releaseDate: new Date(movie.releaseDate).toISOString().slice(0, 10), posterUrl: movie.posterUrl ?? "", trailerUrl: movie.trailerUrl ?? "" });
          names.add(normalizedHeader(title)); copied += 1;
        } catch { failed.push(movie.title); }
      }
      selection.clear(); fetchMovies();
      alert(`Đã tạo ${copied}/${ids.length} bản sao phim.${failed.length ? `\nKhông sao chép được: ${failed.join(", ")}` : ""}`);
    } catch { alert("Không tải được danh sách phim để sao chép."); }
  };
  const exportRows = async type => {
    try {
      const rows = await fetchAllPages(movieApi.getAll, search ? { search } : {});
      const output = rows.map(movie => ({ id: movie.id, title: movie.title, description: movie.description ?? "", duration: movie.duration, releaseDate: String(movie.releaseDate).slice(0, 10), posterUrl: movie.posterUrl ?? "", trailerUrl: movie.trailerUrl ?? "" }));
      if (type === "excel") exportExcel("cinebook-phim", "Phim", output); else exportJson("cinebook-phim", output);
    } catch { alert("Không xuất được dữ liệu phim."); }
  };
  const previewImport = async file => {
    if (!file) return;
    try {
      const input = await readImportFile(file);
      const existing = await fetchAllPages(movieApi.getAll);
      const knownTitles = new Set(existing.map(movie => normalizedHeader(movie.title)));
      const fileTitles = new Set();
      const preview = input.map((row, index) => {
        const title = String(field(row, ["title", "ten phim", "ten"])).trim();
        const description = String(field(row, ["description", "mo ta"])).trim();
        const duration = Number(field(row, ["duration", "thoi luong"]));
        const rawDate = field(row, ["releaseDate", "ngay khoi chieu", "ngay chieu"]);
        const releaseDate = rawDate instanceof Date ? rawDate.toISOString().slice(0, 10) : String(rawDate ?? "").trim().slice(0, 10);
        const posterUrl = String(field(row, ["posterUrl", "poster url", "poster", "url poster"])).trim();
        const trailerUrl = String(field(row, ["trailerUrl", "trailer url", "trailer", "url trailer"])).trim();
        let error = "";
        if (!row || typeof row !== "object" || Array.isArray(row)) error = "Dữ liệu dòng không hợp lệ";
        else if (!title) error = "Thiếu tên phim";
        else if (!Number.isInteger(duration) || duration < 1) error = "Thời lượng phải là số phút lớn hơn 0";
        else if (!/^\d{4}-\d{2}-\d{2}$/.test(releaseDate) || Number.isNaN(Date.parse(releaseDate))) error = "Ngày khởi chiếu cần theo dạng YYYY-MM-DD";
        else if (trailerUrl && !youtubeEmbedUrl(trailerUrl)) error = "Liên kết trailer cần là URL YouTube hợp lệ";
        const key = normalizedHeader(title);
        const duplicate = !error && (knownTitles.has(key) || fileTitles.has(key));
        if (key) fileTitles.add(key);
        return { rowNumber: index + 2, label: title || "(chưa có tên)", error, duplicate,
          data: { title, description, duration, releaseDate, posterUrl, trailerUrl } };
      });
      setImportRows(preview);
    } catch (error) { alert(error.message || "Không đọc được file."); }
    finally { if (fileInput.current) fileInput.current.value = ""; }
  };
  const importValidRows = async rows => {
    setImporting(true);
    let success = 0;
    const failures = [];
    for (const row of rows) {
      try { await movieApi.create(row.data); success += 1; }
      catch (error) { failures.push(`Dòng ${row.rowNumber}: ${error.response?.data?.message || "lỗi ghi dữ liệu"}`); }
    }
    setImporting(false); setImportRows(null); fetchMovies();
    alert(`Đã nhập ${success}/${rows.length} phim.${failures.length ? `\n\nKhông nhập được:\n${failures.slice(0, 8).join("\n")}` : ""}`);
  };

  return <AdminLayout><div className="admin-crud-page">
    <header className="admin-crud-heading"><div><h1>Quản lý phim</h1><p>{total} phim</p></div><div className="admin-data-actions"><button className="admin-secondary" onClick={() => exportExcel("mau-import-phim", "Phim", [{ title: "Tên phim", description: "Mô tả", duration: 120, releaseDate: "2027-01-30", posterUrl: "https://...", trailerUrl: "https://www.youtube.com/watch?v=..." }])}>Tải mẫu</button><button className="admin-secondary" onClick={() => fileInput.current?.click()}>Nhập Excel / JSON</button><input ref={fileInput} hidden type="file" accept=".xlsx,.xls,.csv,.json,application/json" onChange={event => previewImport(event.target.files?.[0])} /><button className="admin-secondary" onClick={() => exportRows("excel")}>Xuất Excel</button><button className="admin-secondary" onClick={() => exportRows("json")}>Xuất JSON</button><button className="admin-primary" title="Phím tắt Ctrl+Alt+N" onClick={openCreate}>+ Thêm phim</button></div></header>
    <div className="admin-crud-toolbar">
      <input ref={searchRef} className="admin-search" placeholder="Tìm theo tên, mô tả hoặc mã phim... (Ctrl+Alt+F)" value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} />
      <PageSize value={pageSize} onChange={value => { setPageSize(value); setPage(1); }} />
      <ColumnPicker storageKey="admin.movies.columns" columns={columns} visible={visible} onChange={setVisible} />
      {selection.selected.length > 0 && <button className="admin-secondary" onClick={() => copyMovies(selection.selected)}>Sao chép {selection.selected.length} phim</button>}
      {selection.selected.length > 0 && <button className="admin-danger" onClick={() => removeMany(selection.selected)}>Xóa {selection.selected.length} phim đã chọn</button>}
    </div>
    <div className="admin-table-wrap"><table className="admin-data-table"><thead><tr>
      <th style={cell}><input aria-label="Chọn tất cả trang" type="checkbox" checked={selection.pageSelected} onChange={selection.togglePage} /></th>
      {columns.filter(column => visible.includes(column.key)).map(column => <th style={cell} key={column.key}>{column.label}</th>)}<th style={cell}>Thao tác</th>
    </tr></thead><tbody>
      {loading ? <tr><td colSpan={columns.length + 2} className="admin-empty">Đang tải...</td></tr> : movies.length === 0 ? <tr><td colSpan={columns.length + 2} className="admin-empty">Không có phim phù hợp.</td></tr> : movies.map(movie => <tr key={movie.id}>
        <td style={cell}><input aria-label={`Chọn ${movie.title}`} type="checkbox" checked={selection.isSelected(movie.id)} onChange={() => selection.toggle(movie.id)} /></td>
        {visible.includes("poster") && <td style={cell}>{movie.posterUrl ? <img className="admin-movie-thumb" src={movie.posterUrl} alt={movie.title} /> : "—"}</td>}
        {visible.includes("title") && <td style={cell}><strong>{movie.title}</strong><small className="admin-id">#{movie.id}</small></td>}
        {visible.includes("description") && <td style={cell} className="admin-truncate">{movie.description || "—"}</td>}
        {visible.includes("duration") && <td style={cell}>{movie.duration} phút</td>}
        {visible.includes("releaseDate") && <td style={cell}>{new Date(movie.releaseDate).toLocaleDateString("vi-VN")}</td>}
        {visible.includes("trailerUrl") && <td style={cell}>{movie.trailerUrl ? "Có trailer" : "—"}</td>}
        <td style={cell}><div className="admin-row-actions"><button onClick={async () => setDetail(await movieApi.getOne(movie.id))}>Chi tiết</button><button onClick={() => openEdit(movie)}>Sửa</button><button onClick={() => copyMovies([movie.id])}>Sao chép</button><button className="admin-danger" onClick={() => removeMany([movie.id])}>Xóa</button></div></td>
      </tr>)}
    </tbody></table></div>
    <Pager page={page} totalPages={totalPages} total={total} pageSize={pageSize} onPageChange={setPage} />

    {showForm && <div className="admin-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setShowForm(false); }}><section className="admin-modal"><h2>{editMovie ? "Cập nhật phim" : "Thêm phim"}</h2>
      <label>Tên phim<input value={form.title} onChange={event => setForm({ ...form, title: event.target.value })} /></label>
      <label>Mô tả<textarea rows={4} value={form.description} onChange={event => setForm({ ...form, description: event.target.value })} /></label>
      <label>Thời lượng (phút)<input type="number" min="1" value={form.duration} onChange={event => setForm({ ...form, duration: event.target.value })} /></label>
      <label>Ngày khởi chiếu<input type="date" value={form.releaseDate} onChange={event => setForm({ ...form, releaseDate: event.target.value })} /></label>
      <label>Poster URL<input value={form.posterUrl} onChange={event => setForm({ ...form, posterUrl: event.target.value })} /></label>
      <label>Trailer YouTube URL<input type="url" placeholder="https://www.youtube.com/watch?v=..." value={form.trailerUrl} onChange={event => setForm({ ...form, trailerUrl: event.target.value })} /></label>
      <footer><button onClick={() => setShowForm(false)}>Hủy</button><button className="admin-primary" disabled={saving} onClick={save}>{saving ? "Đang lưu..." : "Lưu"}</button></footer>
    </section></div>}
    {detail && <div className="admin-modal-backdrop" onClick={() => setDetail(null)}><section className="admin-modal" onClick={event => event.stopPropagation()}><h2>Chi tiết phim</h2>{detail.posterUrl && <img className="admin-detail-poster" src={detail.posterUrl} alt={detail.title} />}<dl className="admin-detail-list"><dt>Mã</dt><dd>{detail.id}</dd><dt>Tên</dt><dd>{detail.title}</dd><dt>Mô tả</dt><dd>{detail.description || "Chưa có mô tả"}</dd><dt>Thời lượng</dt><dd>{detail.duration} phút</dd><dt>Khởi chiếu</dt><dd>{new Date(detail.releaseDate).toLocaleDateString("vi-VN")}</dd><dt>Trailer</dt><dd>{detail.trailerUrl ? <a href={detail.trailerUrl} target="_blank" rel="noreferrer">Mở trailer YouTube</a> : "Chưa có trailer"}</dd><dt>Số suất chiếu</dt><dd>{detail.showtimes?.length ?? 0}</dd></dl><footer><button onClick={() => setDetail(null)}>Đóng</button></footer></section></div>}
    {importRows && <ImportPreview title="Xem trước dữ liệu phim" rows={importRows} busy={importing} onClose={() => setImportRows(null)} onImport={importValidRows} />}
  </div></AdminLayout>;
}
