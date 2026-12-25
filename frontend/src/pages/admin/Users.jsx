import { useEffect, useRef, useState } from "react";
import AdminLayout from "../../components/layout/AdminLayout";
import { ColumnPicker, PageSize, Pager, useAdminShortcuts, useRowSelection } from "../../components/admin/TableFeatures";
import adminApi from "../../services/modules/admin.api";

const columns = [
  { key: "id", label: "Mã" }, { key: "name", label: "Tên" }, { key: "email", label: "Email" },
  { key: "role", label: "Vai trò" }, { key: "bookingCount", label: "Số đơn" }, { key: "createdAt", label: "Ngày tạo" },
];
const cell = { padding: "12px 14px", borderBottom: "1px solid #edf0f4", textAlign: "left" };

export default function AdminUsers() {
  const [users, setUsers] = useState([]), [total, setTotal] = useState(0);
  const [page, setPage] = useState(1), [pageSize, setPageSize] = useState(10), [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState(""), [loading, setLoading] = useState(true), [detail, setDetail] = useState(null);
  const [visible, setVisible] = useState(columns.map(column => column.key));
  const searchRef = useRef(null);
  useAdminShortcuts({ searchRef });
  const selection = useRowSelection(users);

  const fetchUsers = () => {
    setLoading(true);
    adminApi.getUsers({ page, limit: pageSize, search })
      .then(data => { setUsers(data.data); setTotal(data.total); setTotalPages(data.totalPages); })
      .finally(() => setLoading(false));
  };
  useEffect(() => { fetchUsers(); }, [page, pageSize, search]);
  const updateRole = async (user, role) => {
    if (!confirm(`Đổi vai trò của ${user.name || user.email} thành ${role}?`)) return;
    try { await adminApi.updateUserRole(user.id, role); fetchUsers(); }
    catch (error) { alert(error.response?.data?.message || "Không cập nhật được vai trò."); }
  };
  const removeMany = async ids => {
    if (!confirm(`Xóa ${ids.length} tài khoản đã chọn? Tài khoản có đơn đặt vé có thể bị database từ chối.`)) return;
    const results = await Promise.allSettled(ids.map(id => adminApi.deleteUser(id)));
    const failed = results.filter(result => result.status === "rejected").length;
    selection.clear(); fetchUsers();
    if (failed) alert(`Đã xóa ${ids.length - failed} tài khoản. ${failed} tài khoản còn dữ liệu liên quan nên không xóa được.`);
  };

  return <AdminLayout><div className="admin-crud-page">
    <header className="admin-crud-heading"><div><h1>Quản lý người dùng</h1><p>{total} tài khoản</p></div></header>
    <div className="admin-crud-toolbar">
      <input ref={searchRef} className="admin-search" placeholder="Tìm theo mã, tên hoặc email... (Ctrl+Alt+F)" value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} />
      <PageSize value={pageSize} onChange={value => { setPageSize(value); setPage(1); }} />
      <ColumnPicker storageKey="admin.users.columns" columns={columns} visible={visible} onChange={setVisible} />
      {selection.selected.length > 0 && <button className="admin-danger" onClick={() => removeMany(selection.selected)}>Xóa {selection.selected.length} tài khoản</button>}
    </div>
    <div className="admin-table-wrap"><table className="admin-data-table"><thead><tr>
      <th style={cell}><input aria-label="Chọn tất cả trang" type="checkbox" checked={selection.pageSelected} onChange={selection.togglePage} /></th>
      {columns.filter(column => visible.includes(column.key)).map(column => <th key={column.key} style={cell}>{column.label}</th>)}<th style={cell}>Thao tác</th>
    </tr></thead><tbody>
      {loading ? <tr><td className="admin-empty" colSpan={columns.length + 2}>Đang tải...</td></tr> : users.length === 0 ? <tr><td className="admin-empty" colSpan={columns.length + 2}>Không có tài khoản phù hợp.</td></tr> : users.map(user => <tr key={user.id}>
        <td style={cell}><input aria-label={`Chọn ${user.email}`} type="checkbox" checked={selection.isSelected(user.id)} onChange={() => selection.toggle(user.id)} /></td>
        {visible.includes("id") && <td style={cell}>#{user.id}</td>}
        {visible.includes("name") && <td style={cell}>{user.name || "—"}</td>}
        {visible.includes("email") && <td style={cell}>{user.email}</td>}
        {visible.includes("role") && <td style={cell}><span className="admin-role-pill">{user.role}</span></td>}
        {visible.includes("bookingCount") && <td style={cell}>{user.bookingCount}</td>}
        {visible.includes("createdAt") && <td style={cell}>{new Date(user.createdAt).toLocaleDateString("vi-VN")}</td>}
        <td style={cell}><div className="admin-row-actions"><button onClick={() => setDetail(user)}>Chi tiết</button><button onClick={() => updateRole(user, user.role === "ADMIN" ? "USER" : "ADMIN")}>{user.role === "ADMIN" ? "→ USER" : "→ ADMIN"}</button><button className="admin-danger" onClick={() => removeMany([user.id])}>Xóa</button></div></td>
      </tr>)}
    </tbody></table></div>
    <Pager page={page} totalPages={totalPages} total={total} pageSize={pageSize} onPageChange={setPage} />
    {detail && <div className="admin-modal-backdrop" onClick={() => setDetail(null)}><section className="admin-modal" onClick={event => event.stopPropagation()}><h2>Chi tiết tài khoản</h2><dl className="admin-detail-list"><dt>Mã</dt><dd>{detail.id}</dd><dt>Tên</dt><dd>{detail.name || "—"}</dd><dt>Email</dt><dd>{detail.email}</dd><dt>Vai trò</dt><dd>{detail.role}</dd><dt>Số đơn đặt vé</dt><dd>{detail.bookingCount}</dd><dt>Ngày tạo</dt><dd>{new Date(detail.createdAt).toLocaleString("vi-VN")}</dd></dl><footer><button onClick={() => setDetail(null)}>Đóng</button></footer></section></div>}
  </div></AdminLayout>;
}
