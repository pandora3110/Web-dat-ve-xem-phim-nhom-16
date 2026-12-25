type GeminiTurn = { role: 'user' | 'model'; parts: { text: string }[] };

// nhận tối da 6 turn chat history và câu hỏi mới, trả về GeminiTurn[] để gửi cho gemini
export function buildChatContents(history: unknown, message: string): GeminiTurn[] {
  const contents: GeminiTurn[] = [];
  const append = (role: 'user' | 'model', text: string) => {
    const last = contents[contents.length - 1];
    if (last?.role === role) last.parts.push({ text: '\n' + text });
    else contents.push({ role, parts: [{ text }] });
  };
  if (Array.isArray(history)) {
    for (const item of history.slice(-6)) {
      if (!item || (item.from !== 'user' && item.from !== 'bot') || typeof item.text !== 'string') continue;
      const text = item.text.trim().slice(0, item.from === 'user' ? 500 : 2000);
      if (!text || (!contents.length && item.from === 'bot')) continue;
      append(item.from === 'user' ? 'user' : 'model', text);
    }
  }
  append('user', message);
  return contents;
}
