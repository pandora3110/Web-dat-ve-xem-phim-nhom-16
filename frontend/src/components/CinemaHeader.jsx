import { Link, NavLink } from "react-router-dom";
import useAuthStore from "../store/auth.store";

export function CinemaMark() {
  return <svg viewBox="0 0 40 40" fill="none" aria-hidden="true">
    <rect x="3" y="5" width="34" height="30" rx="8" stroke="currentColor" strokeWidth="2.5"/>
    <path d="M12 6v28M28 6v28M4 13h8M4 20h8M4 27h8M28 13h8M28 20h8M28 27h8" stroke="currentColor" strokeWidth="2"/>
    <path d="m17 14 8 6-8 6V14Z" fill="currentColor"/>
  </svg>;
}

export default function CinemaHeader() {
  const { user, token, logout } = useAuthStore();
  return <header className="cinema-header">
    <div className="cinema-header-inner cinema-container">
      <Link to="/" className="cinema-brand" aria-label="CineBook trang chủ">
        <span className="cinema-mark"><CinemaMark /></span>
        <span>Cine<span className="brand-accent">Book</span></span>
      </Link>
      <nav className="cinema-nav" aria-label="Điều hướng chính">
        <NavLink to="/" end>Khám phá</NavLink>
        {token && <NavLink to="/history">Lịch sử vé</NavLink>}
        {user?.role === "ADMIN" && <NavLink to="/admin">Quản trị</NavLink>}
      </nav>
      <div className="cinema-account">
        {token ? <>
          <span className="account-name">{user?.name || "Tài khoản"}</span>
          <button className="cinema-button cinema-button-quiet" onClick={logout}>Đăng xuất</button>
        </> : <Link className="cinema-button cinema-button-gold" to="/login">Đăng nhập</Link>}
      </div>
    </div>
  </header>;
}
