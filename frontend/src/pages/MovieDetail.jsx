import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import CinemaHeader from "../components/CinemaHeader";
import movieApi from "../services/modules/movie.api";
import showtimeApi from "../services/modules/showtime.api";
import { youtubeEmbedUrl } from "../utils/trailer";

const dayKey = value => new Date(value).toLocaleDateString("en-CA");
const timeLabel = value => new Date(value).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });

export default function MovieDetail() {
  const { id } = useParams();
  const [movie, setMovie] = useState(null);
  const [times, setTimes] = useState([]);
  const [date, setDate] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true); setError(""); setMovie(null); setTimes([]); setDate("");
    Promise.all([movieApi.getOne(id), showtimeApi.getByMovie(id)]).then(([m, list]) => {
      if (!active) return;
      const upcoming = (Array.isArray(list) ? list : []).filter(s => new Date(s.startTime) >= new Date());
      setMovie(m); setTimes(upcoming);
      if (upcoming.length) setDate(dayKey(upcoming[0].startTime));
    }).catch(() => { if (active) setError("Không tải được thông tin phim hoặc lịch chiếu."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);

  const dates = [...new Set(times.map(s => dayKey(s.startTime)))];
  const trailerEmbedUrl = youtubeEmbedUrl(movie?.trailerUrl);
  const theaters = times.filter(s => dayKey(s.startTime) === date).reduce((groups, s) => {
    const name = s.room?.theater?.name || "Rạp";
    (groups[name] ||= []).push(s);
    return groups;
  }, {});

  return <div className="cinema-app">
    <CinemaHeader />
    <main>
      {loading ? <p className="cinema-container catalog-status" role="status">Đang tải phim...</p>
        : error || !movie ? <div className="cinema-container catalog"><p role="alert">{error || "Không tìm thấy phim."}</p><Link to="/">Về trang chủ</Link></div>
        : <>
          <section className="detail-hero">
            <div className="hero-backdrop" style={movie.posterUrl ? { backgroundImage: `url("${movie.posterUrl}")` } : undefined} />
            <div className="hero-shade" />
            <div className="cinema-container detail-hero-inner">
              {movie.posterUrl && <img className="detail-poster" src={movie.posterUrl} alt={`Poster phim ${movie.title}`} />}
              <div className="detail-copy">
                <Link to="/" className="detail-back">← Khám phá phim</Link>
                <div className="cinema-eyebrow"><span className="eyebrow-line" /> THÔNG TIN PHIM</div>
                <h1>{movie.title}</h1>
                <div className="hero-meta"><span>{movie.duration} phút</span><span className="meta-dot" /><span>{new Date(movie.releaseDate).getFullYear()}</span></div>
                <p>{movie.description || "Chưa có mô tả cho phim này."}</p>
                <a href="#lich-chieu" className="cinema-button cinema-button-gold">Chọn suất chiếu ↓</a>
              </div>
            </div>
          </section>
          {trailerEmbedUrl && <section className="cinema-container movie-trailer-section" aria-label={`Trailer phim ${movie.title}`}>
            <div className="catalog-heading"><div><div className="cinema-eyebrow"><span className="eyebrow-line" /> TRAILER</div><h2>Xem trailer</h2></div></div>
            <div className="movie-trailer-frame"><iframe src={trailerEmbedUrl} title={`Trailer ${movie.title}`} allow="autoplay; encrypted-media; picture-in-picture; web-share" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen /></div>
          </section>}
          <section className="cinema-container catalog" id="lich-chieu">
            <div className="catalog-heading"><div>
              <div className="cinema-eyebrow"><span className="eyebrow-line" /> ĐẶT VÉ</div>
              <h2>Lịch chiếu</h2><p>Chọn ngày và rạp để xem giờ chiếu.</p>
            </div></div>
            {dates.length === 0 ? <p className="catalog-status">Chưa có suất chiếu sắp tới.</p> : <>
              <div className="date-picker" aria-label="Ngày chiếu">
                {dates.map(d => <button key={d} aria-pressed={date === d} onClick={() => setDate(d)}>{d}</button>)}
              </div>
              {Object.entries(theaters).map(([name, list]) => <article className="theater-panel" key={name}>
                <h3>{name}</h3><p>{list[0].room?.theater?.location}</p>
                <div className="showtime-list">
                  {list.map(s => <Link key={s.id} to={`/booking/${s.id}`} className="showtime-link">
                    <strong>{timeLabel(s.startTime)}</strong><span>{s.room?.name} · {Number(s.price).toLocaleString("vi-VN")}đ</span>
                  </Link>)}
                </div>
              </article>)}
            </>}
          </section>
        </>}
    </main>
  </div>;
}
