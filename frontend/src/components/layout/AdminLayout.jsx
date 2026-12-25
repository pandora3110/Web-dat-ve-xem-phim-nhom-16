import { useState } from "react";
import { NavLink, Link } from "react-router-dom";
import useAuthStore from "../../store/auth.store";
import { CinemaMark } from "../CinemaHeader";

const links = [
  ["/admin", "Tổng quan", "⌂"], ["/admin/movies", "Phim", "▣"],
  ["/admin/showtimes", "Suất chiếu", "◷"], ["/admin/users", "Người dùng", "♙"],
  ["/admin/bookings", "Đặt vé", "▤"],
];

export default function AdminLayout({ children }) {
  const { user, logout } = useAuthStore();
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem("cinebook.admin.sidebarCollapsed") === "true"; }
    catch { return false; }
  });
  const toggleSidebar = () => setCollapsed(value => {
    const next = !value;
    try { localStorage.setItem("cinebook.admin.sidebarCollapsed", String(next)); } catch { /* Storage may be unavailable. */ }
    return next;
  });
  return <div className={`admin-shell ${collapsed ? "admin-shell-collapsed" : ""}`}>
    <aside className={`admin-sidebar ${collapsed ? "is-collapsed" : ""}`}>
      <div className="admin-sidebar-top">
        <Link to="/admin" className="cinema-brand" aria-label="CineBook trang quản trị" title="Về tổng quan quản trị"><span className="cinema-mark"><CinemaMark /></span><span className="admin-brand-name">Cine<span className="brand-accent">Book</span></span></Link>
        <button className="admin-sidebar-toggle" onClick={toggleSidebar} aria-label={collapsed ? "Mở menu quản trị" : "Ẩn menu quản trị"} aria-expanded={!collapsed} title={collapsed ? "Mở menu" : "Ẩn menu"}>{collapsed ? "»" : "«"}</button>
      </div>
      <div className="admin-caption">QUẢN TRỊ</div>
      <nav aria-label="Điều hướng quản trị">
        {links.map(([path, label, icon]) => <NavLink key={path} to={path} end={path === "/admin"} title={label}><span className="admin-nav-icon" aria-hidden="true">{icon}</span><span className="admin-nav-label">{label}</span></NavLink>)}
      </nav>
      <div className="admin-account">
        <span className="admin-account-name">{user?.name || user?.email || "Quản trị viên"}</span>
        <button className="cinema-button cinema-button-quiet" onClick={logout} title="Đăng xuất"><span aria-hidden="true">↪ </span><span className="admin-nav-label">Đăng xuất</span></button>
      </div>
    </aside>
    <main className="admin-main">{children}</main>
  </div>;
}
