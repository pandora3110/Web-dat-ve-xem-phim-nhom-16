import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import CinemaHeader, { CinemaMark } from "../components/CinemaHeader";
import movieApi from "../services/modules/movie.api";

function Arrow({ direction = "right" }) {
  return <svg viewBox="0 0 24 24" width="20" height="20" fill="none" aria-hidden="true"
    style={direction === "left" ? { transform: "rotate(180deg)" } : undefined}>
    <path d="M4 12h15m-6-6 6 6-6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>;
}

function Poster({ movie, className = "" }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [movie.posterUrl]);
  return <div className={`cinema-poster ${className}`}>
    {movie.posterUrl && !failed
      ? <img src={movie.posterUrl} alt="" loading="lazy" onError={() => setFailed(true)} />
      : <div className="poster-fallback"><CinemaMark /><span>{movie.title}</span></div>}
  </div>;
}

export default function Home() {
  const [movies, setMovies] = useState([]);
  const [featured, setFeatured] = useState([]);
  const [index, setIndex] = useState(0);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    movieApi.getAll({ page: 1, limit: 5 }).then(result => {
      if (active) setFeatured(result.data || []);
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    movieApi.getAll({ page, limit: 10, search: query }).then(result => {
      if (!active) return;
      setMovies(result.data || []);
      setPages(Math.max(1, result.totalPages || 1));
    }).catch(() => {
      if (active) { setMovies([]); setError("Không tải được danh sách phim. Vui lòng thử lại."); }
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [page, query]);

  const hero = featured[index];
  const move = step => setIndex(i => (i + step + featured.length) % featured.length);
  return <div className="cinema-app">
    <CinemaHeader />
    <main>
      {hero && <section className="cinema-hero" aria-label="Phim nổi bật">
        <div className="hero-backdrop" style={hero.posterUrl ? { backgroundImage: `url("${hero.posterUrl}")` } : undefined} />
        <div className="hero-shade" />
        <div className="cinema-container hero-content">
          <div className="hero-copy" key={hero.id}>
            <div className="cinema-eyebrow"><span className="eyebrow-line" /> PHIM NỔI BẬT</div>
            <h1>{hero.title}</h1>
            <div className="hero-meta"><span>{hero.duration} phút</span><span className="meta-dot" />
              <span>{new Date(hero.releaseDate).getFullYear()}</span><span className="meta-dot" /><span>Chiếu tại rạp</span></div>
            <p>{hero.description || "Khám phá thông tin phim và chọn suất chiếu phù hợp với bạn."}</p>
            <Link className="cinema-button cinema-button-gold hero-action" to={`/movies/${hero.id}`}>Xem suất chiếu <Arrow /></Link>
          </div>
          <Poster movie={hero} className="hero-poster" />
        </div>
        {featured.length > 1 && <div className="cinema-container hero-controls">
          <span className="hero-count">{String(index + 1).padStart(2, "0")} <span>/ {String(featured.length).padStart(2, "0")}</span></span>
          <div className="hero-arrows">
            <button onClick={() => move(-1)} aria-label="Phim nổi bật trước"><Arrow direction="left" /></button>
            <button onClick={() => move(1)} aria-label="Phim nổi bật tiếp theo"><Arrow /></button>
          </div>
        </div>}
      </section>}
      <section className="cinema-container catalog" aria-labelledby="catalog-title">
        <div className="catalog-heading">
          <div>
            <div className="cinema-eyebrow"><span className="eyebrow-line" /> RẠP PHIM CINEBOOK</div>
            <h2 id="catalog-title">Khám phá phim</h2>
            <p>Chọn phim, xem lịch chiếu và đặt chỗ của bạn.</p>
          </div>
          <form className="catalog-search" onSubmit={e => { e.preventDefault(); setPage(1); setQuery(search.trim()); }}>
            <label className="sr-only" htmlFor="movie-search">Tìm theo tên phim</label>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" stroke="currentColor" strokeWidth="1.8"/><path d="m16 16 5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/></svg>
            <input id="movie-search" value={search} onChange={e => { setSearch(e.target.value); if (!e.target.value) { setPage(1); setQuery(""); } }} placeholder="Tìm tên phim..." />
            <button type="submit">Tìm</button>
          </form>
        </div>
        {loading ? <p className="catalog-status" role="status">Đang tải phim...</p>
          : error ? <p className="catalog-status" role="alert">{error}</p>
          : movies.length === 0 ? <p className="catalog-status">Không tìm thấy phim phù hợp.</p>
          : <div className="movie-grid">
            {movies.map(movie => <Link className="movie-card" key={movie.id} to={`/movies/${movie.id}`}>
              <Poster movie={movie} />
              <div className="movie-card-info">
                <h3>{movie.title}</h3>
                <div className="card-meta"><span>{movie.duration} phút</span><span>{new Date(movie.releaseDate).getFullYear()}</span></div>
              </div>
            </Link>)}
          </div>}
        {pages > 1 && <div className="catalog-pagination">
          <button disabled={page <= 1} onClick={() => setPage(p => p - 1)}><Arrow direction="left" /> Trước</button>
          <span>Trang {page} / {pages}</span>
          <button disabled={page >= pages} onClick={() => setPage(p => p + 1)}>Tiếp <Arrow /></button>
        </div>}
      </section>
    </main>
    <footer className="cinema-footer"><div className="cinema-container">CineBook <span>· Đặt vé xem phim</span></div></footer>
  </div>;
}
