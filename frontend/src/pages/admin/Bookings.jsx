import { useEffect, useRef, useState } from "react";
import AdminLayout from "../../components/layout/AdminLayout";
import { ColumnPicker, PageSize, Pager, useAdminShortcuts } from "../../components/admin/TableFeatures";
import adminApi from "../../services/modules/admin.api";

const STATUS_COLOR = {
  CONFIRMED: { bg: "#eafaf1", color: "#16804a" },
  PENDING: { bg: "#fef9e7", color: "#a65c00" },
  CANCELLED: { bg: "#fdecea", color: "#b42318" },
};
const columns = [
  { key: "id", label: "Mã đơn" }, { key: "customer", label: "Khách hàng" }, { key: "movie", label: "Phim" },
  { key: "theater", label: "Rạp" }, { key: "seats", label: "Ghế" }, { key: "totalPrice", label: "Tổng tiền" },
  { key: "status", label: "Trạng thái" }, { key: "createdAt", label: "Thời gian đặt" },
];
const cell = { padding: "12px 14px", borderBottom: "1px solid #edf0f4", textAlign: "left" };

export default function AdminBookings() {
  const [bookings, setBookings] = useState([]), [total, setTotal] = useState(0);
  const [page, setPage] = useState(1), [pageSize, setPageSize] = useState(10), [totalPages, setTotalPages] = useState(1);
  const [status, setStatus] = useState(""), [search, setSearch] = useState(""), [loading, setLoading] = useState(true), [detail, setDetail] = useState(null);
  const [visible, setVisible] = useState(columns.map(column => column.key));
  const searchRef = useRef(null);
  useAdminShortcuts({ searchRef });
  useEffect(() => {
    setLoading(true);
    adminApi.getBookings({ page, limit: pageSize, search, status: status || undefined })
      .then(data => { setBookings(data.data); setTotal(data.total); setTotalPages(data.totalPages); })
      .finally(() => setLoading(false));
  }, [page, pageSize, status, search]);

  return <AdminLayout><div className="admin-crud-page">
    <header className="admin-crud-heading"><div><h1>Quản lý đặt vé</h1><p>{total} đơn đặt vé</p></div></header>
    <div className="admin-crud-toolbar">
      <input ref={searchRef} className="admin-search" placeholder="Tìm mã đơn, khách, phim hoặc rạp... (Ctrl+Alt+F)" value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} />
      <PageSize value={pageSize} onChange={value => { setPageSize(value); setPage(1); }} />
      <ColumnPicker storageKey="admin.bookings.columns" columns={columns} visible={visible} onChange={setVisible} />
    </div>
    <div className="admin-booking-filters">{[["", "Tất cả"], ["CONFIRMED", "Đã xác nhận"], ["PENDING", "Đang chờ"], ["CANCELLED", "Đã hủy"]].map(([value, label]) => <button key={value} className={status === value ? "active" : ""} onClick={() => { setStatus(value); setPage(1); }}>{label}</button>)}</div>
    <div className="admin-table-wrap"><table className="admin-data-table"><thead><tr>{columns.filter(column => visible.includes(column.key)).map(column => <th style={cell} key={column.key}>{column.label}</th>)}<th style={cell}>Thao tác</th></tr></thead><tbody>
      {loading ? <tr><td className="admin-empty" colSpan={columns.length + 1}>Đang tải...</td></tr> : bookings.length === 0 ? <tr><td className="admin-empty" colSpan={columns.length + 1}>Không có đơn phù hợp.</td></tr> : bookings.map(booking => <tr key={booking.id}>
        {visible.includes("id") && <td style={cell}>#{booking.id}</td>}
        {visible.includes("customer") && <td style={cell}>{booking.user.name || booking.user.email}</td>}
        {visible.includes("movie") && <td style={cell}>{booking.movie}</td>}
        {visible.includes("theater") && <td style={cell}>{booking.theater}</td>}
        {visible.includes("seats") && <td style={cell}>{booking.seats.join(", ") || "—"}</td>}
        {visible.includes("totalPrice") && <td style={cell}>{Number(booking.totalPrice).toLocaleString("vi-VN")}đ</td>}
        {visible.includes("status") && <td style={cell}><span className="admin-status-pill" style={{ background: STATUS_COLOR[booking.status]?.bg, color: STATUS_COLOR[booking.status]?.color }}>{STATUS_COLOR[booking.status]?.label || booking.status}</span></td>}
        {visible.includes("createdAt") && <td style={cell}>{new Date(booking.createdAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}</td>}
        <td style={cell}><button className="admin-detail-button" onClick={() => setDetail(booking)}>Chi tiết</button></td>
      </tr>)}
    </tbody></table></div>
    <Pager page={page} totalPages={totalPages} total={total} pageSize={pageSize} onPageChange={setPage} />
    {detail && <div className="admin-modal-backdrop" onClick={() => setDetail(null)}><section className="admin-modal" onClick={event => event.stopPropagation()}><h2>Chi tiết đơn đặt vé</h2><dl className="admin-detail-list"><dt>Mã đơn</dt><dd>#{detail.id}</dd><dt>Khách hàng</dt><dd>{detail.user.name || "Chưa có tên"}</dd><dt>Email</dt><dd>{detail.user.email}</dd><dt>Phim</dt><dd>{detail.movie}</dd><dt>Rạp / phòng</dt><dd>{detail.theater} / {detail.room}</dd><dt>Suất chiếu</dt><dd>{new Date(detail.startTime).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}</dd><dt>Ghế</dt><dd>{detail.seats.join(", ") || "—"}</dd><dt>Tổng tiền</dt><dd>{Number(detail.totalPrice).toLocaleString("vi-VN")}đ</dd><dt>Trạng thái</dt><dd>{STATUS_COLOR[detail.status]?.label || detail.status}</dd><dt>Ngày đặt</dt><dd>{new Date(detail.createdAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}</dd></dl><footer><button onClick={() => setDetail(null)}>Đóng</button></footer></section></div>}
  </div></AdminLayout>;
}
