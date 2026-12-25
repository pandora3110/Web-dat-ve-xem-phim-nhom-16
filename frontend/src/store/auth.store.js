
import { create } from "zustand";
import { clearChatHistory } from "../services/chatHistory";

const useAuthStore = create((set) => ({
  user: JSON.parse(localStorage.getItem("user") || "null"),
  token: localStorage.getItem("token") || null,

  setAuth: (user, token) => {
    const previous = JSON.parse(localStorage.getItem("user") || "null");
    if (String(previous?.id ?? "") !== String(user?.id ?? "")) clearChatHistory();
    localStorage.setItem("user", JSON.stringify(user));
    localStorage.setItem("token", token);
    set({ user, token });
  },

  logout: () => {
    clearChatHistory();
    localStorage.removeItem("user");
    localStorage.removeItem("token");
    localStorage.removeItem("userId");
    set({ user: null, token: null });
  },
}));

// Keep open tabs in sync when the shared login changes.
window.addEventListener("storage", event => {
  if (event.storageArea !== localStorage || ![null, "user", "token"].includes(event.key)) return;
  let user = null;
  try { user = JSON.parse(localStorage.getItem("user") || "null"); } catch { /* Invalid session. */ }
  const token = localStorage.getItem("token") || null;
  if (String(useAuthStore.getState().user?.id ?? "") !== String(user?.id ?? "") || !token) {
    clearChatHistory();
  }
  useAuthStore.setState({ user, token });
});

export default useAuthStore;
