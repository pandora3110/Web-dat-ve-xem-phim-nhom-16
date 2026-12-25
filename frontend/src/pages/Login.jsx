import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CinemaMark } from "../components/CinemaHeader";
import authApi from "../services/modules/auth.api";
import useAuthStore from "../store/auth.store";

export default function Login() {
  const navigate = useNavigate();
  const { setAuth } = useAuthStore();
  const [register, setRegister] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const change = e => setForm(f => ({ ...f, [e.target.name]: e.target.value }));
  const submit = async e => {
    e.preventDefault();
    setLoading(true); setError("");
    try {
      const data = register ? await authApi.register(form) : await authApi.login({ email: form.email, password: form.password });
      setAuth(data.user, data.token);
      navigate(data.user.role === "ADMIN" ? "/admin" : "/");
    } catch (err) {
      const message = err.response?.data?.message;
      setError(Array.isArray(message) ? message.join(". ") : message || "Có lỗi xảy ra, vui lòng thử lại.");
    } finally { setLoading(false); }
  };
  return <main className="auth-screen">
    <Link to="/" className="cinema-brand"><span className="cinema-mark"><CinemaMark /></span>Cine<span className="brand-accent">Book</span></Link>
    <section className="auth-panel">
      <div className="cinema-eyebrow"><span className="eyebrow-line" /> TÀI KHOẢN</div>
      <h1>{register ? "Tạo tài khoản" : "Chào mừng trở lại"}</h1>
      <p>{register ? "Đăng ký để bắt đầu đặt vé xem phim." : "Đăng nhập để đặt vé và xem lịch sử của bạn."}</p>
      <div className="auth-switch">
        <button aria-pressed={!register} onClick={() => { setRegister(false); setError(""); }}>Đăng nhập</button>
        <button aria-pressed={register} onClick={() => { setRegister(true); setError(""); }}>Đăng ký</button>
      </div>
      <form className="auth-form" onSubmit={submit}>
        {register && <label>Họ tên<input name="name" autoComplete="name" value={form.name} onChange={change} required /></label>}
        <label>Email<input name="email" type="email" autoComplete="email" value={form.email} onChange={change} required /></label>
        <label>Mật khẩu
          <span className="password-field">
            <input name="password" type={show ? "text" : "password"} autoComplete={register ? "new-password" : "current-password"} value={form.password} onChange={change} required />
            <button type="button" onClick={() => setShow(v => !v)}>{show ? "Ẩn" : "Hiện"}</button>
          </span>
        </label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="cinema-button cinema-button-gold" disabled={loading}>{loading ? "Đang xử lý..." : register ? "Tạo tài khoản" : "Đăng nhập"}</button>
      </form>
      <div className="auth-divider">hoặc</div>
      <button className="cinema-button cinema-button-quiet google-button" onClick={() => authApi.loginWithGoogle()}>Tiếp tục với Google</button>
    </section>
    <Link to="/" className="detail-back">← Về trang chủ</Link>
  </main>;
}
