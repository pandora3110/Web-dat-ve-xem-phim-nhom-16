import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import paymentApi from '../services/modules/payment.api';

export default function PaymentReturn() {
  const [searchParams] = useSearchParams();
  const [result, setResult] = useState(null);
  const localHomeUrl = import.meta.env.VITE_LOCAL_HOME_URL || '/';

  useEffect(() => {
    let active = true;
    let attempts = 0;
    const query = searchParams.toString();
    const check = async () => {
      try {
        const data = await paymentApi.verifyReturn(query);
        if (!active) return;
        setResult(data);
        if (data.pending && attempts++ < 8) setTimeout(check, 1500);
      } catch (error) {
        if (active) setResult({ success: false, message: error.response?.data?.message || 'Không xác minh được kết quả thanh toán.' });
      }
    };
    check();
    return () => { active = false; };
  }, [searchParams]);

  return <main className="payment-result">
    {!result ? <><h1>Đang xác minh thanh toán</h1><p>Vui lòng chờ VNPay gửi xác nhận giao dịch.</p></>
      : result.success ? <><h1 className="payment-success">Thanh toán thành công</h1><p>Đơn vé #{result.bookingId} đã được xác nhận.</p></>
        : result.pending ? <><h1>Đang chờ VNPay</h1><p>Chưa nhận được xác nhận cuối cùng. Bạn có thể kiểm tra lại trong lịch sử vé.</p></>
          : <><h1 className="payment-failed">Thanh toán chưa hoàn tất</h1><p>{result.message}</p>{result.cancelled && result.bookingId && <p>Đơn #{result.bookingId} đã được hủy, ghế đã được nhả.</p>}</>}
    <Link className="cinema-button cinema-button-gold" to="/history">Lịch sử vé</Link>
    <a className="cinema-button cinema-button-quiet" href={localHomeUrl}>Về trang chủ</a>
  </main>;
}
