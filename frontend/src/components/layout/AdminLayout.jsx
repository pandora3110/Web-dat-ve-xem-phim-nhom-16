import { NavLink, Link } from "react-router-dom";
import useAuthStore from "../../store/auth.store";
import { CinemaMark } from "../CinemaHeader";

const links = [
  ["/admin", "Tổng quan"], ["/admin/movies", "Phim"],
  ["/admin/showtimes", "Suất chiếu"], ["/admin/users", "Người dùng"],
  ["/admin/bookings", "Đặt vé"],
];

export default function AdminLayout({ children }) {
  const { user, logout } = useAuthStore();
  return <div className="admin-shell">
    <aside className="admin-sidebar">
      <Link to="/" className="cinema-brand"><span className="cinema-mark"><CinemaMark /></span><span>Cine<span className="brand-accent">Book</span></span></Link>
      <div className="admin-caption">QUẢN TRỊ</div>
      <nav aria-label="Điều hướng quản trị">
        {links.map(([path, label]) => <NavLink key={path} to={path} end={path === "/admin"}>{label}</NavLink>)}
      </nav>
      <div className="admin-account">
        <span>{user?.name || user?.email || "Quản trị viên"}</span>
        <button className="cinema-button cinema-button-quiet" onClick={logout}>Đăng xuất</button>
      </div>
    </aside>
    <main className="admin-main">{children}</main>
  </div>;
}
