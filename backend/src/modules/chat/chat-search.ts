import { Prisma } from '@prisma/client';

export type SearchIntent = {
  movieTitle?: string | undefined;
  theaterName?: string | undefined;
  date?: string | undefined;
  period?: 'all' | 'morning' | 'afternoon' | 'evening' | undefined;
  maxPrice?: number | undefined;
  showCards?: boolean;
};
// kiem tra xem có yêu cầu thời gian cụ thể trong câu hỏi không, trả về giờ phút theo giờ Việt Nam
export function parseIntent(value: unknown): SearchIntent {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const v = value as Record<string, unknown>;
  const clean = (x: unknown) => typeof x === 'string' ? x.trim().slice(0, 120) : '';
  const date = clean(v.date);
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    !Number.isNaN(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date;
  return {
    movieTitle: clean(v.movieTitle) || undefined,
    theaterName: clean(v.theaterName) || undefined,
    date: validDate ? date : undefined,
    period: ['morning', 'afternoon', 'evening'].includes(String(v.period))
      ? v.period as SearchIntent['period'] : 'all',
    maxPrice: typeof v.maxPrice === 'number' && Number.isFinite(v.maxPrice) && v.maxPrice >= 0
      ? v.maxPrice : undefined,
    showCards: v.showCards === true,
  };
}

export function vietnamDate(now: Date): string {
  return new Date(now.getTime() + 7 * 3600000).toISOString().slice(0, 10);
}
// tạo điều kiện tìm kiếm theo SearchIntent, trả về Prisma.ShowtimeWhereInput
export function searchWhere(intent: SearchIntent, now: Date): Prisma.ShowtimeWhereInput {
  const time: Prisma.DateTimeFilter = { gte: now };
  const hours = intent.period === 'morning' ? [6, 12]
    : intent.period === 'afternoon' ? [12, 18]
    : intent.period === 'evening' ? [18, 24] : null;
  // For a time-of-day without a date, search the next occurrence in Vietnam.
  const date = intent.date || (hours ? vietnamDate(now) : undefined);
  if (date) {
    const midnight = new Date(date + 'T00:00:00+07:00').getTime();
    let start = midnight + (hours?.[0] ?? 0) * 3600000;
    let end = midnight + (hours?.[1] ?? 24) * 3600000;
    if (!intent.date && end <= now.getTime()) { start += 86400000; end += 86400000; }
    time.gte = new Date(Math.max(now.getTime(), start));
    time.lt = new Date(end);
  }
  return {
    startTime: time,
    ...(intent.maxPrice !== undefined ? { price: { lte: intent.maxPrice } } : {}),
    ...(intent.movieTitle ? { movie: { title: { contains: intent.movieTitle } } } : {}),
    ...(intent.theaterName ? { room: { theater: { name: { contains: intent.theaterName } } } } : {}),
  };
}
