// src/pages/admin/Showtimes.jsx
import { useEffect, useRef, useState } from "react";
import AdminLayout from "../../components/layout/AdminLayout";
import showtimeApi from "../../services/modules/showtime.api";
import movieApi from "../../services/modules/movie.api";
import theaterApi from "../../services/modules/theater.api";
import { ColumnPicker, PageSize, Pager, useAdminShortcuts, useRowSelection } from "../../components/admin/TableFeatures";
import { exportExcel, exportJson, fetchAllPages, field, ImportPreview, localDateTime, normalizedHeader, readImportFile } from "../../components/admin/DataTransfer";

const emptyForm = { movieId: "", roomId: "", startTime: "", price: "" };
const localDate = value => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(value));
const nextDate = value => new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value
  ? new Date(Date.parse(`${value}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10) : "";
const localClock = value => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(value));

export default function AdminShowtimes() {
  const [showtimes, setShowtimes] = useState([]);
  const [movies, setMovies] = useState([]);
  const [theaters, setTheaters] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editShowtime, setEditShowtime] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [filterMovieId, setFilterMovieId] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [detail, setDetail] = useState(null);
  const [importRows, setImportRows] = useState(null);
  const [importing, setImporting] = useState(false);
  const fileInput = useRef(null);
  const searchRef = useRef(null);
  const [copyItems, setCopyItems] = useState([]);
  const [copyDate, setCopyDate] = useState("");
  const [copying, setCopying] = useState(false);
  const columns = [
    { key: "movie", label: "Phim" }, { key: "theater", label: "Rạp" },
    { key: "room", label: "Phòng" }, { key: "startTime", label: "Giờ chiếu" }, { key: "price", label: "Giá vé" },
  ];
  const [visible, setVisible] = useState(columns.map(column => column.key));
  const selection = useRowSelection(showtimes);

  const fetchShowtimes = () => {
    setLoading(true);
    showtimeApi.getAll({ page, limit: pageSize, search, ...(filterMovieId ? { movieId: filterMovieId } : {}) })
      .then(data => { setShowtimes(data.data); setTotal(data.total); setTotalPages(data.totalPages); })
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchShowtimes(); }, [filterMovieId, page, pageSize, search]);

  useEffect(() => {
    // Load movies và theaters cho form
    movieApi.getAll({ limit: 100 }).then((data) => setMovies(data.data));
    theaterApi.getAll().then(setTheaters);
  }, []);

  // Load rooms khi chọn theater
  const handleTheaterChange = async (theaterId) => {
    if (!theaterId) { setRooms([]); return; }
    const data = await theaterApi.getRooms(theaterId);
    setRooms(data);
    setForm((f) => ({ ...f, roomId: "" }));
  };

  const openCreate = () => {
    setEditShowtime(null);
    setForm(emptyForm);
    setRooms([]);
    setShowForm(true);
  };
  useAdminShortcuts({ onCreate: openCreate, searchRef });

  const openEdit = (s) => {
    setEditShowtime(s);
    setForm({
      movieId: s.movieId,
      roomId: s.roomId,
      startTime: new Date(s.startTime).toISOString().slice(0, 16),
      price: s.price,
    });
    setShowForm(true);
  };

  const handleSave = async () => {
    if (!form.movieId || !form.roomId || !form.startTime || !form.price) {
      alert("Vui lòng điền đầy đủ thông tin!");
      return;
    }
    setSaving(true);
    try {
      if (editShowtime) {
        await showtimeApi.update(editShowtime.id, {
          startTime: form.startTime,
          price: Number(form.price),
        });
      } else {
        await showtimeApi.create({
          movieId: Number(form.movieId),
          roomId: Number(form.roomId),
          startTime: form.startTime,
          price: Number(form.price),
        });
      }
      setShowForm(false);
      fetchShowtimes();
    } catch (err) {
      alert(err.response?.data?.message || "Có lỗi xảy ra");
    } finally {
      setSaving(false);
    }
  };

  const removeMany = async ids => {
    if (!confirm(`Xóa ${ids.length} suất chiếu đã chọn? Suất chiếu đang có đơn đặt vé có thể bị database từ chối.`)) return;
    const results = await Promise.allSettled(ids.map(id => showtimeApi.remove(id)));
    const failed = results.filter(result => result.status === "rejected").length;
    selection.clear(); fetchShowtimes();
    if (failed) alert(`Đã xóa ${ids.length - failed} suất. ${failed} suất còn đơn đặt vé nên không xóa được.`);
  };
  const openCopy = async ids => {
    try {
      const all = await fetchAllPages(showtimeApi.getAll);
      const selectedItems = all.filter(item => ids.map(String).includes(String(item.id)));
      if (!selectedItems.length) { alert("Không tìm thấy suất chiếu cần sao chép."); return; }
      const latest = selectedItems.map(item => localDate(item.startTime)).sort().at(-1);
      setCopyItems(selectedItems);
      setCopyDate(nextDate(latest));
    } catch { alert("Không tải được suất chiếu để sao chép."); }
  };
  const copySelected = async () => {
    if (!copyDate) { alert("Hãy chọn ngày chiếu mới."); return; }
    if (!confirm(`Tạo ${copyItems.length} suất chiếu vào ngày ${copyDate}? Phim, phòng, giờ và giá sẽ được giữ nguyên.`)) return;
    setCopying(true);
    let copied = 0;
    const failed = [];
    for (const item of copyItems) {
      try {
        const [hour, minute] = localClock(item.startTime).split(":");
        const startTime = new Date(`${copyDate}T${hour}:${minute}:00+07:00`).toISOString();
        await showtimeApi.create({ movieId: Number(item.movieId), roomId: Number(item.roomId), startTime, price: Number(item.price) });
        copied += 1;
      } catch (error) { failed.push(`${item.movie?.title || `Suất ${item.id}`}: ${error.response?.data?.message || "không tạo được"}`); }
    }
    setCopying(false); setCopyItems([]); setCopyDate(""); selection.clear(); fetchShowtimes();
    alert(`Đã tạo ${copied}/${copyItems.length} bản sao suất chiếu.${failed.length ? `\n\nKhông tạo được:\n${failed.slice(0, 8).join("\n")}` : ""}`);
  };

  const exportRows = async type => {
    try {
      const filters = { ...(search ? { search } : {}), ...(filterMovieId ? { movieId: filterMovieId } : {}) };
      const rows = await fetchAllPages(showtimeApi.getAll, filters);
      const output = rows.map(showtime => ({
        id: showtime.id,
        movieId: showtime.movieId,
        movieTitle: showtime.movie?.title ?? "",
        theaterId: showtime.room?.theater?.id ?? "",
        theaterName: showtime.room?.theater?.name ?? "",
        roomId: showtime.roomId,
        roomName: showtime.room?.name ?? "",
        startTime: new Date(showtime.startTime).toISOString(),
        price: showtime.price,
      }));
      if (type === "excel") exportExcel("cinebook-suat-chieu", "Suat chieu", output);
      else exportJson("cinebook-suat-chieu", output);
    } catch { alert("Không xuất được dữ liệu suất chiếu."); }
  };

  const previewImport = async file => {
    if (!file) return;
    try {
      const [input, allMovies, allTheaters, existingShowtimes] = await Promise.all([
        readImportFile(file), fetchAllPages(movieApi.getAll), theaterApi.getAll(), fetchAllPages(showtimeApi.getAll),
      ]);
      const knownTimes = new Set(existingShowtimes.map(showtime => `${showtime.roomId}|${localDateTime(showtime.startTime)}`));
      const fileTimes = new Set();
      const previews = input.map((row, index) => {
        const movieIdInput = String(field(row, ["movieId", "ma phim id"])).trim();
        const movieTitle = String(field(row, ["movieTitle", "movie", "ten phim", "phim"])).trim();
        const movie = movieIdInput ? allMovies.find(item => item.id === movieIdInput) : allMovies.find(item => normalizedHeader(item.title) === normalizedHeader(movieTitle));
        const theaterIdInput = String(field(row, ["theaterId", "ma rap id"])).trim();
        const theaterName = String(field(row, ["theaterName", "theater", "ten rap", "rap"])).trim();
        const roomIdInput = String(field(row, ["roomId", "ma phong id"])).trim();
        const roomName = String(field(row, ["roomName", "room", "ten phong", "phong"])).trim();
        const theater = theaterIdInput ? allTheaters.find(item => item.id === theaterIdInput) : allTheaters.find(item => normalizedHeader(item.name) === normalizedHeader(theaterName));
        const room = roomIdInput
          ? allTheaters.flatMap(item => item.rooms.map(value => ({ ...value, theater: item }))).find(value => value.id === roomIdInput)
          : theater?.rooms.find(value => normalizedHeader(value.name) === normalizedHeader(roomName));
        const startTime = localDateTime(field(row, ["startTime", "datetime", "gio chieu", "ngay gio chieu"]));
        const price = Number(field(row, ["price", "gia ve", "gia"]));
        let error = "";
        if (!row || typeof row !== "object" || Array.isArray(row)) error = "Dữ liệu dòng không hợp lệ";
        else if (!movie) error = movieIdInput
          ? "Không tìm thấy movieId này trong database"
          : "Phim chưa có trong database. Hãy nhập phim trước hoặc kiểm tra movieTitle";
        else if (!room) error = "Không tìm thấy phòng theo roomId hoặc tên rạp/phòng";
        else if (!startTime || Number.isNaN(new Date(`${startTime}:00+07:00`).getTime())) error = "Giờ chiếu không hợp lệ";
        else if (!Number.isFinite(price) || price <= 0) error = "Giá vé phải lớn hơn 0";
        const key = room && startTime ? `${room.id}|${startTime}` : "";
        const duplicate = !error && (knownTimes.has(key) || fileTimes.has(key));
        if (key) fileTimes.add(key);
        return {
          rowNumber: index + 2,
          label: `${movie?.title || movieTitle || "(thiếu phim)"} · ${theater?.name || room?.theater?.name || theaterName || "(thiếu rạp)"} · ${startTime || "(thiếu giờ)"}`,
          error, duplicate,
          data: { movieId: movie?.id, roomId: room?.id, startTime: startTime ? new Date(`${startTime}:00+07:00`).toISOString() : "", price },
        };
      });
      setImportRows(previews);
    } catch (error) { alert(error.message || "Không đọc được file."); }
    finally { if (fileInput.current) fileInput.current.value = ""; }
  };

  const importValidRows = async rows => {
    setImporting(true);
    let success = 0;
    const failures = [];
    for (const row of rows) {
      try { await showtimeApi.create(row.data); success += 1; }
      catch (error) { failures.push(`Dòng ${row.rowNumber}: ${error.response?.data?.message || "lỗi ghi dữ liệu"}`); }
    }
    setImporting(false); setImportRows(null); fetchShowtimes();
    alert(`Đã nhập ${success}/${rows.length} suất chiếu.${failures.length ? `\n\nKhông nhập được:\n${failures.slice(0, 8).join("\n")}` : ""}`);
  };

  return (
    <AdminLayout>
      <div style={{ padding: 32 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
          <h1 style={{ margin: 0, fontSize: 24 }}>🕐 Quản lý suất chiếu</h1>
          <div className="admin-data-actions"><button className="admin-secondary" onClick={() => exportExcel("mau-import-suat-chieu", "Suat chieu", [{ movieId: "", movieTitle: "Tên phim", theaterId: "", theaterName: "Tên rạp", roomId: "", roomName: "Phòng 1", startTime: "2027-01-30T09:00", price: 85000 }])}>Tải mẫu</button><button className="admin-secondary" onClick={() => fileInput.current?.click()}>Nhập Excel / JSON</button><input ref={fileInput} hidden type="file" accept=".xlsx,.xls,.csv,.json,application/json" onChange={event => previewImport(event.target.files?.[0])} /><button className="admin-secondary" onClick={() => exportRows("excel")}>Xuất Excel</button><button className="admin-secondary" onClick={() => exportRows("json")}>Xuất JSON</button><button className="admin-primary" title="Phím tắt Ctrl+Alt+N" onClick={openCreate}>+ Thêm suất chiếu</button></div>
        </div>

        {/* Filter theo phim */}
        <div className="admin-crud-toolbar">
          <input ref={searchRef} className="admin-search" placeholder="Tìm theo mã, phim, rạp hoặc phòng... (Ctrl+Alt+F)" value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} />
          <PageSize value={pageSize} onChange={value => { setPageSize(value); setPage(1); }} />
          <ColumnPicker storageKey="admin.showtimes.columns" columns={columns} visible={visible} onChange={setVisible} />
          {selection.selected.length > 0 && <button className="admin-secondary" onClick={() => openCopy(selection.selected)}>Sao chép {selection.selected.length} suất</button>}
          {selection.selected.length > 0 && <button className="admin-danger" onClick={() => removeMany(selection.selected)}>Xóa {selection.selected.length} suất</button>}
        </div>
        <div style={{ marginBottom: 20 }}>
          <select
            value={filterMovieId}
            onChange={(e) => { setFilterMovieId(e.target.value); setPage(1); }}
            style={{ padding: "8px 16px", borderRadius: 8, border: "1px solid #ddd", fontSize: 14, minWidth: 240 }}
          >
            <option value="">Tất cả phim</option>
            {movies.map((m) => (
              <option key={m.id} value={m.id}>{m.title}</option>
            ))}
          </select>
        </div>

        {/* Table */}
        <div style={{ background: "#fff", borderRadius: 12, boxShadow: "0 2px 8px rgba(0,0,0,0.08)", overflow: "hidden" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
            <thead style={{ background: "#f8f9fa" }}>
              <tr><th><input aria-label="Chọn tất cả trang" type="checkbox" checked={selection.pageSelected} onChange={selection.togglePage} /></th>
                {columns.filter(column => visible.includes(column.key)).map(column => <th key={column.key} style={{ padding: "12px 16px", textAlign: "left", color: "#555", fontWeight: 600, borderBottom: "1px solid #eee" }}>{column.label}</th>)}
                <th style={{ padding: "12px 16px" }}>Thao tác</th></tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={columns.length + 2} style={{ padding: 40, textAlign: "center", color: "#888" }}>Đang tải...</td></tr>
              ) : showtimes.length === 0 ? (
                <tr><td colSpan={columns.length + 2} style={{ padding: 40, textAlign: "center", color: "#888" }}>Chưa có suất chiếu nào</td></tr>
              ) : showtimes.map((s) => (
                <tr key={s.id} style={{ borderBottom: "1px solid #f5f5f5" }}>
                  <td><input aria-label={`Chọn suất ${s.id}`} type="checkbox" checked={selection.isSelected(s.id)} onChange={() => selection.toggle(s.id)} /></td>
                  {visible.includes("movie") && <td style={{ padding: "12px 16px", fontWeight: 500 }}>{s.movie?.title}</td>}
                  {visible.includes("theater") && <td style={{ padding: "12px 16px", color: "#555" }}>{s.room?.theater?.name}</td>}
                  {visible.includes("room") && <td style={{ padding: "12px 16px", color: "#555" }}>{s.room?.name}</td>}
                  {visible.includes("startTime") && <td style={{ padding: "12px 16px" }}>
                    {new Date(s.startTime).toLocaleString("vi-VN", {
                      day: "2-digit", month: "2-digit", year: "numeric",
                      hour: "2-digit", minute: "2-digit",
                    })}
                  </td>}
                  {visible.includes("price") && <td style={{ padding: "12px 16px", color: "#e50914", fontWeight: 600 }}>
                    {Number(s.price).toLocaleString()}đ
                  </td>}
                  <td style={{ padding: "12px 16px" }}>
                    <div style={{ display: "flex", gap: 6 }}>
                      <button onClick={async () => setDetail(await showtimeApi.getOne(s.id))} style={{ padding: "4px 10px", borderRadius: 6, border: "1px solid #6550c8", background: "#fff", color: "#5843b0", cursor: "pointer", fontSize: 12 }}>Chi tiết</button>
                      <button
                        onClick={() => openEdit(s)}
                        style={{ padding: "4px 12px", borderRadius: 6, border: "1px solid #3498db", background: "#fff", color: "#3498db", cursor: "pointer", fontSize: 12 }}
                      >
                        Sửa
                      </button>
                      <button onClick={() => openCopy([s.id])} style={{ padding: "4px 10px", borderRadius: 6, border: "1px solid #6550c8", background: "#fff", color: "#5843b0", cursor: "pointer", fontSize: 12 }}>Sao chép</button>
                      <button
                        onClick={() => removeMany([s.id])}
                        style={{ padding: "4px 12px", borderRadius: 6, border: "1px solid #e50914", background: "#fff", color: "#e50914", cursor: "pointer", fontSize: 12 }}
                      >
                        Xóa
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager page={page} totalPages={totalPages} total={total} pageSize={pageSize} onPageChange={setPage} />
      </div>

      {/* Modal Form */}
      {showForm && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000 }}>
          <div style={{ background: "#fff", borderRadius: 16, padding: 32, width: 440 }}>
            <h2 style={{ margin: "0 0 20px" }}>{editShowtime ? "Sửa suất chiếu" : "Thêm suất chiếu"}</h2>

            {/* Chọn phim */}
            {!editShowtime && (
              <div style={{ marginBottom: 16 }}>
                <label style={labelStyle}>Phim *</label>
                <select
                  value={form.movieId}
                  onChange={(e) => setForm({ ...form, movieId: e.target.value })}
                  style={selectStyle}
                >
                  <option value="">-- Chọn phim --</option>
                  {movies.map((m) => (
                    <option key={m.id} value={m.id}>{m.title}</option>
                  ))}
                </select>
              </div>
            )}

            {/* Chọn rạp */}
            {!editShowtime && (
              <div style={{ marginBottom: 16 }}>
                <label style={labelStyle}>Rạp *</label>
                <select
                  onChange={(e) => handleTheaterChange(e.target.value)}
                  style={selectStyle}
                >
                  <option value="">-- Chọn rạp --</option>
                  {theaters.map((t) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </div>
            )}

            {/* Chọn phòng */}
            {!editShowtime && (
              <div style={{ marginBottom: 16 }}>
                <label style={labelStyle}>Phòng *</label>
                <select
                  value={form.roomId}
                  onChange={(e) => setForm({ ...form, roomId: e.target.value })}
                  style={selectStyle}
                  disabled={rooms.length === 0}
                >
                  <option value="">-- Chọn phòng --</option>
                  {rooms.map((r) => (
                    <option key={r.id} value={r.id}>{r.name}</option>
                  ))}
                </select>
              </div>
            )}

            {/* Giờ chiếu */}
            <div style={{ marginBottom: 16 }}>
              <label style={labelStyle}>Giờ chiếu *</label>
              <input
                type="datetime-local"
                value={form.startTime}
                onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                style={inputStyle}
              />
            </div>

            {/* Giá vé */}
            <div style={{ marginBottom: 20 }}>
              <label style={labelStyle}>Giá vé (đ) *</label>
              <input
                type="number"
                value={form.price}
                onChange={(e) => setForm({ ...form, price: e.target.value })}
                placeholder="VD: 100000"
                style={inputStyle}
              />
            </div>

            <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
              <button onClick={() => setShowForm(false)} style={{ padding: "8px 20px", borderRadius: 8, border: "1px solid #ddd", background: "#fff", cursor: "pointer" }}>
                Hủy
              </button>
              <button onClick={handleSave} disabled={saving} style={{ padding: "8px 20px", borderRadius: 8, border: "none", background: "#e50914", color: "#fff", cursor: "pointer", fontWeight: 600 }}>
                {saving ? "Đang lưu..." : "Lưu"}
              </button>
            </div>
          </div>
        </div>
      )}
      {detail && <div className="admin-modal-backdrop" onClick={() => setDetail(null)}><section className="admin-modal" onClick={event => event.stopPropagation()}><h2>Chi tiết suất chiếu</h2><dl className="admin-detail-list"><dt>Mã suất</dt><dd>{detail.id}</dd><dt>Phim</dt><dd>{detail.movie?.title}</dd><dt>Rạp</dt><dd>{detail.room?.theater?.name}</dd><dt>Địa chỉ</dt><dd>{detail.room?.theater?.location}</dd><dt>Phòng</dt><dd>{detail.room?.name}</dd><dt>Giờ chiếu</dt><dd>{new Date(detail.startTime).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}</dd><dt>Giá vé</dt><dd>{Number(detail.price).toLocaleString("vi-VN")}đ</dd><dt>Số ghế</dt><dd>{detail.seats?.length ?? 0}</dd><dt>Đã đặt</dt><dd>{detail.seats?.filter(seat => seat.status === "booked").length ?? 0}</dd></dl><footer><button onClick={() => setDetail(null)}>Đóng</button></footer></section></div>}
      {importRows && <ImportPreview title="Xem trước suất chiếu" rows={importRows} busy={importing} onClose={() => setImportRows(null)} onImport={importValidRows} />}
      {copyItems.length > 0 && <div className="admin-modal-backdrop" onClick={event => { if (event.target === event.currentTarget && !copying) setCopyItems([]); }}><section className="admin-modal"><h2>Sao chép suất chiếu</h2><p className="admin-import-summary">Sẽ sao chép {copyItems.length} suất, giữ phim, phòng, giờ trong ngày và giá vé.</p><label>Ngày chiếu mới<input type="date" value={copyDate} onChange={event => setCopyDate(event.target.value)} /></label><div className="admin-copy-list">{copyItems.slice(0, 12).map(item => <span key={item.id}>{item.movie?.title} · {item.room?.theater?.name} / {item.room?.name} · {localClock(item.startTime)}</span>)}</div><footer><button disabled={copying} onClick={() => setCopyItems([])}>Hủy</button><button className="admin-primary" disabled={copying || !copyDate} onClick={copySelected}>{copying ? "Đang sao chép..." : `Tạo ${copyItems.length} bản sao`}</button></footer></section></div>}
    </AdminLayout>
  );
}

const labelStyle = { display: "block", marginBottom: 6, fontSize: 13, fontWeight: 600, color: "#555" };
const inputStyle = { width: "100%", padding: "8px 12px", borderRadius: 8, border: "1px solid #ddd", fontSize: 14, boxSizing: "border-box" };
const selectStyle = { width: "100%", padding: "8px 12px", borderRadius: 8, border: "1px solid #ddd", fontSize: 14, boxSizing: "border-box", background: "#fff" };
