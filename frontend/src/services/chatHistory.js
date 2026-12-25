export const CHAT_HISTORY_KEY = "cinebook.customerChat.v1";
export const CHAT_LIMIT = 6;

export function cleanMovieCards(cards) {
  if (!Array.isArray(cards)) return [];
  return cards.filter(c => c && /^\d+$/.test(String(c.movieId)) && typeof c.title === "string")
    .slice(0, 6).map(c => ({
      movieId: String(c.movieId), title: c.title.slice(0, 200),
      posterUrl: typeof c.posterUrl === "string" && /^https?:\/\//i.test(c.posterUrl) ? c.posterUrl.slice(0, 2048) : null,
      duration: Number.isFinite(c.duration) ? c.duration : 0,
      showtimes: (Array.isArray(c.showtimes) ? c.showtimes : [])
        .filter(s => s && /^\d+$/.test(String(s.id)) && Number.isFinite(Date.parse(s.startTime)) && Number.isFinite(s.price))
        .slice(0, 3).map(s => ({
          id: String(s.id), startTime: s.startTime, price: s.price, theater: String(s.theater || "").slice(0, 120),
        })),
    }));
}

export function cleanChatHistory(messages) {
  if (!Array.isArray(messages)) return [];
  return messages.filter(m => m && (m.from === "user" || m.from === "bot") &&
    typeof m.text === "string" && m.text.trim())
    .slice(-CHAT_LIMIT)
    .map(m => ({
      from: m.from, text: m.text.trim().slice(0, m.from === "user" ? 500 : 2000),
      ...(m.from === "bot" && Array.isArray(m.cards) ? { cards: cleanMovieCards(m.cards) } : {}),
    }));
}

export function readChatHistory(userId) {
  if (!userId) return [];
  try {
    const saved = JSON.parse(sessionStorage.getItem(CHAT_HISTORY_KEY) || "null");
    return saved?.userId === String(userId) ? cleanChatHistory(saved.messages) : [];
  } catch { return []; }
}

export function writeChatHistory(userId, messages) {
  if (!userId) return;
  try {
    sessionStorage.setItem(CHAT_HISTORY_KEY, JSON.stringify({
      userId: String(userId), messages: cleanChatHistory(messages),
    }));
  } catch { /* Storage may be unavailable in private browser settings. */ }
}

export function clearChatHistory() {
  try { sessionStorage.removeItem(CHAT_HISTORY_KEY); } catch { /* Storage unavailable. */ }
}
