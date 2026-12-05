import type { User } from "./types";

// the logged-in user and their token, saved in the browser so a refresh doesn't log you out.
// (localStorage is fine for this project. a bank would keep the token in an httpOnly cookie.)

export interface Session {
  token: string;
  user: User;
}

const KEY = "tsh.session";
export const LOGOUT_EVENT = "tsh:logout";

export function loadSession(): Session | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}

export function saveSession(session: Session) {
  try {
    localStorage.setItem(KEY, JSON.stringify(session));
  } catch {
    // private browsing can block storage. you'll just need to log in again next visit.
  }
}

// forget the session and tell the rest of the app (the header, pages) about it
export function clearSession() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // nothing to remove
  }
  window.dispatchEvent(new Event(LOGOUT_EVENT));
}
