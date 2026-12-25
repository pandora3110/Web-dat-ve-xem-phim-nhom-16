import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import CinemaHeader from "../components/CinemaHeader";
import useAuthStore from "../store/auth.store";
import axiosClient from "../services/axiosClient";
import paymentApi from "../services/modules/payment.api";

const statusLabels = { CONFIRMED: "Đã thanh toán", PENDING: "Chờ thanh toán", CANCELLED: "Đã hủy" };

export default function History() {
  const { user } = useAuthStore();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [payingId, setPayingId] = useState(null);
  const payAgain = async bookingId => {
    setPayingId(bookingId);
    try {
      const data = await paymentApi.createVnpayUrl(bookingId);
      window.location.assign(data.paymentUrl);
    } catch (err) {
      setError(err.response?.data?.message || "Không tạo được liên kết thanh toán.");
      setPayingId(null);
    }
  };
  useEffect(() => {
    let active = true;
    if (!user?.id) { setLoading(false); setError("Vui lòng đăng nhập lại."); return; }
    axiosClient.get(`/bookings/user/${user.id}`).then(data => {
      if (active) setBookings(Array.isArray(data) ? data : []);
    }).catch(() => { if (active) setError("Không tải được lịch sử vé."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [user?.id]);
  return <div className="cinema-app">
    <CinemaHeader />
    <main className="cinema-container catalog">
      <div className="catalog-heading"><div>
        <div className="cinema-eyebrow"><span className="eyebrow-line" /> TÀI KHOẢN</div>
        <h1>Lịch sử vé</h1><p>Xem lại thông tin các vé bạn đã đặt.</p>
      </div></div>
      {loading ? <p role="status">Đang tải vé...</p> : error ? <p role="alert">{error}</p>
        : !bookings.length ? <div className="catalog-status">Bạn chưa có vé nào. <Link to="/">Khám phá phim</Link></div>
        : <div className="history-list">{bookings.map(b => <article className="history-card" key={b.id}>
          <span className="history-status">{statusLabels[b.status] || b.status}</span>
          <h3>{b.showtime?.movie?.title || "Phim"}</h3>
          <p>Mã vé #{b.id}</p>
          {b.showtime?.startTime && <p>Suất chiếu {new Date(b.showtime.startTime).toLocaleString("vi-VN")}</p>}
          <p>{b.showtime?.room?.theater?.name} · {b.showtime?.room?.name}</p>
          <p>Ghế {b.seats?.map(s => s.seatNumber).join(", ")}</p>
          <p>Tổng tiền {Number(b.totalPrice).toLocaleString("vi-VN")}đ</p>
          {b.payment && <p>Thanh toán: {b.payment.method} · {b.payment.status === "SUCCESS" ? "Thành công" : b.payment.status === "FAILED" ? "Thất bại" : "Đang chờ"}</p>}
          {b.status === "PENDING" && <button className="cinema-button cinema-button-gold" disabled={payingId === b.id} onClick={() => payAgain(b.id)}>{payingId === b.id ? "Đang chuyển..." : "Thanh toán VNPay"}</button>}
        </article>)}</div>}
    </main>
  </div>;
}
