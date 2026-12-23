import { clearSession, loadSession, type Session } from "./session";
import type {
  Asset,
  AssetWithHistory,
  Comment,
  MyAsset,
  NewAsset,
  NewTicket,
  Priority,
  Stats,
  Status,
  TeamMember,
  Technician,
  Ticket,
  TicketWithComments,
  User,
} from "./types";

// empty while developing (vite forwards /api to the server). set VITE_API_URL when deployed.
const BASE_URL = import.meta.env.VITE_API_URL ?? "";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly fields: Record<string, string> = {},
  ) {
    super(message);
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  // send the login token (if we have one) so the api knows who's asking
  const session = loadSession();
  let res: Response;
  try {
    res = await fetch(`${BASE_URL}/api${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(session ? { Authorization: `Bearer ${session.token}` } : {}),
        ...options.headers,
      },
    });
  } catch {
    throw new ApiError("Can't reach the IT desk right now. Is the server running?", 0);
  }

  if (!res.ok) {
    const data = await res.json().catch(() => null);
    // our token was rejected (expired or invalid): forget it so the app shows "log in" again
    if (res.status === 401 && session) clearSession();
    // a 5xx with no json usually means the dev proxy couldn't reach the api at all
    if (!data && res.status >= 500) {
      throw new ApiError("Can't reach the IT desk right now. Is the server running?", res.status);
    }
    throw new ApiError(data?.error ?? `Request failed (${res.status})`, res.status, data?.fields);
  }
  return res.json() as Promise<T>;
}

export const api = {
  login(email: string, password: string) {
    return request<Session>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
  },

  signup(name: string, email: string, password: string) {
    return request<User>("/auth/signup", {
      method: "POST",
      body: JSON.stringify({ name, email, password }),
    });
  },

  listTickets(filters: { status?: Status; priority?: Priority } = {}) {
    const params = new URLSearchParams();
    if (filters.status) params.set("status", filters.status);
    if (filters.priority) params.set("priority", filters.priority);
    const query = params.toString();
    return request<Ticket[]>(`/tickets${query ? `?${query}` : ""}`);
  },

  getTicket(id: number) {
    return request<TicketWithComments>(`/tickets/${id}`);
  },

  createTicket(ticket: NewTicket) {
    return request<Ticket>("/tickets", { method: "POST", body: JSON.stringify(ticket) });
  },

  updateStatus(ticketId: number, status: Status) {
    return request<Ticket>(`/tickets/${ticketId}`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
  },

  updatePriority(ticketId: number, priority: Priority) {
    return request<Ticket>(`/tickets/${ticketId}`, {
      method: "PATCH",
      body: JSON.stringify({ priority }),
    });
  },

  // someone on the IT team's id, or null to unassign
  assign(ticketId: number, assigneeId: number | null) {
    return request<Ticket>(`/tickets/${ticketId}/assignee`, {
      method: "PATCH",
      body: JSON.stringify({ assigneeId }),
    });
  },

  // numbers for the dashboard (admins only)
  getStats() {
    return request<Stats>("/stats");
  },

  // every company device, retired ones last (admins only)
  listAssets() {
    return request<Asset[]>("/assets");
  },

  createAsset(asset: NewAsset) {
    return request<Asset>("/assets", { method: "POST", body: JSON.stringify(asset) });
  },

  // the devices you have right now (anyone logged in)
  myAssets() {
    return request<MyAsset[]>("/assets/mine");
  },

  // one device with everyone who has had it
  getAsset(id: number) {
    return request<AssetWithHistory>(`/assets/${id}`);
  },

  // any of name, serialNumber, condition, notes
  updateAsset(id: number, changes: Partial<NewAsset>) {
    return request<AssetWithHistory>(`/assets/${id}`, { method: "PATCH", body: JSON.stringify(changes) });
  },

  assignAsset(id: number, userId: number) {
    return request<AssetWithHistory>(`/assets/${id}/assign`, { method: "POST", body: JSON.stringify({ userId }) });
  },

  returnAsset(id: number) {
    return request<AssetWithHistory>(`/assets/${id}/return`, { method: "POST" });
  },

  // every account, for the team page (admins only)
  listUsers() {
    return request<TeamMember[]>("/users");
  },

  // make someone an IT admin or an employee (admins only, never yourself).
  // releasedTickets: how many of their unfinished tickets went back to the queue
  setRole(userId: number, role: TeamMember["role"]) {
    return request<TeamMember & { releasedTickets: number }>(`/users/${userId}/role`, {
      method: "PATCH",
      body: JSON.stringify({ role }),
    });
  },

  // everyone on the IT team (admins only)
  listTechnicians() {
    return request<Technician[]>("/users/technicians");
  },

  addComment(ticketId: number, body: string) {
    return request<Comment>(`/tickets/${ticketId}/comments`, {
      method: "POST",
      body: JSON.stringify({ body }),
    });
  },
};
