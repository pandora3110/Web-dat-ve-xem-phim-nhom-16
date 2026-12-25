import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import axiosClient from "../services/axiosClient";
import { cleanChatHistory, cleanMovieCards, readChatHistory, writeChatHistory, clearChatHistory } from "../services/chatHistory";
import useAuthStore from "../store/auth.store";

function ChatIcon() {
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M20 11a8 8 0 0 1-8 8H8l-4 3v-7a8 8 0 1 1 16-4Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round"/>
    <path d="M8 11h8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/>
  </svg>;
}

function MovieCards({ cards, onNavigate }) {
  return <div className="chat-movie-list">
    {cards.map(card => <article className="chat-movie-card" key={card.movieId}>
      <div className="chat-movie-top">
        {card.posterUrl ? <img src={card.posterUrl} alt="" loading="lazy" /> : <div className="chat-poster-placeholder">CB</div>}
        <div><strong>{card.title}</strong><span>{card.duration} phút</span></div>
      </div>
      <div className="chat-showtimes">
        {card.showtimes.map(s => <div key={s.id}>
          <span>{new Date(s.startTime).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })} · {s.theater}</span>
          <b>{s.price.toLocaleString("vi-VN")}đ</b>
        </div>)}
      </div>
      <Link to={`/movies/${card.movieId}`} onClick={onNavigate}>Xem suất chiếu →</Link>
    </article>)}
  </div>;
}

export default function ChatBox() {
  const { user } = useAuthStore();
  const userId = user?.id;
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [msgs, setMsgs] = useState(() => readChatHistory(userId));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const end = useRef(null);
  const trigger = useRef(null);
  const request = useRef(null);
  useEffect(() => {
    writeChatHistory(userId, msgs);
  }, [userId, msgs]);
  useEffect(() => () => { request.current?.abort(); request.current = null; }, []);
  useEffect(() => { if (open) end.current?.scrollIntoView({ block: "nearest" }); }, [msgs, loading, open]);
  useEffect(() => {
    if (!open) return;
    const key = e => { if (e.key === "Escape") { setOpen(false); trigger.current?.focus(); } };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open]);

  const send = async e => {
    e.preventDefault();
    const message = text.trim();
    if (!message || loading) return;
    const history = cleanChatHistory(msgs).map(({ from, text }) => ({ from, text }));
    const controller = new AbortController();
    request.current = controller;
    setText("");
    setError("");
    setMsgs(m => cleanChatHistory([...m, { from: "user", text: message }]));
    setLoading(true);
    try {
      const { reply, cards } = await axiosClient.post("/chat", { message, history }, { signal: controller.signal });
      if (!controller.signal.aborted)
        setMsgs(m => cleanChatHistory([...m, { from: "bot", text: reply || "Đây là các suất phù hợp.", cards: cleanMovieCards(cards) }]));
    } catch (err) {
      if (!controller.signal.aborted)
        setError(err.response?.status === 401 ? "Bạn hãy đăng nhập trước nhé." : "Trợ lý đang bận, vui lòng thử lại sau.");
    } finally {
      if (request.current === controller) { request.current = null; setLoading(false); }
    }
  };
  const clear = () => {
    request.current?.abort();
    request.current = null;
    clearChatHistory();
    setMsgs([]); setText(""); setError(""); setLoading(false);
  };
  return <div className="chat-widget">
    {open && <section className="chat-panel" aria-label="Trợ lý CineBook">
      <div className="chat-heading"><div><strong>Trợ lý CineBook</strong><span>Hỗ trợ lịch chiếu và đặt vé</span></div>
        <div className="chat-heading-actions">
          <button className="chat-clear" onClick={clear} disabled={!msgs.length && !loading}>Xóa lịch sử</button>
          <button onClick={() => { setOpen(false); trigger.current?.focus(); }} aria-label="Đóng chat">×</button>
        </div></div>
      <div className="chat-messages" role="log" aria-live="polite">
        <p className="chat-bubble bot">Xin chào! Bạn muốn tìm lịch chiếu phim nào?</p>
        {msgs.map((m, i) => <div className={`chat-message ${m.from}`} key={i}>
          <p className={`chat-bubble ${m.from}`}>{m.text}</p>
          {m.cards?.length > 0 && <MovieCards cards={m.cards} onNavigate={() => setOpen(false)} />}
        </div>)}
        {loading && <p className="chat-bubble bot">Đang trả lời...</p>}
        {error && <p className="chat-error" role="alert">{error}</p>}
        <div ref={end} />
      </div>
      <form className="chat-form" onSubmit={send}>
        <input aria-label="Tin nhắn" placeholder="Nhập câu hỏi..." value={text} maxLength={500} onChange={e => setText(e.target.value)} />
        <button disabled={loading || !text.trim()}>Gửi</button>
      </form>
    </section>}
    <button ref={trigger} className="chat-trigger" aria-expanded={open} onClick={() => setOpen(v => !v)}><ChatIcon /> <span>Hỏi AI</span></button>
  </div>;
}
