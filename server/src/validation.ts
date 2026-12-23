export const CATEGORIES = ["hardware", "software", "network", "account", "other"] as const;
export const PRIORITIES = ["low", "medium", "high", "urgent"] as const;
export const STATUSES = ["open", "in_progress", "resolved", "closed"] as const;

export type Category = (typeof CATEGORIES)[number];
export type Priority = (typeof PRIORITIES)[number];
export type Status = (typeof STATUSES)[number];

export interface NewTicket {
  title: string;
  description: string;
  category: Category;
  priority: Priority;
  // the device it's about, if any
  assetId: number | null;
}

// either the cleaned-up value, or a message for each field that needs fixing
export type Validation<T> = { ok: true; value: T } | { ok: false; errors: Record<string, string> };

function isOneOf<T extends string>(value: unknown, allowed: readonly T[]): value is T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value);
}

function cleanText(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

export function validateNewTicket(body: unknown): Validation<NewTicket> {
  const input = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const errors: Record<string, string> = {};

  const title = cleanText(input.title);
  if (!title) errors.title = "Add a short title";
  else if (title.length > 200) errors.title = "Keep the title under 200 characters";

  const description = cleanText(input.description);
  if (!description) errors.description = "Describe what's going on";
  else if (description.length > 5000) errors.description = "Keep the details under 5000 characters";

  const category = input.category;
  if (!isOneOf(category, CATEGORIES)) errors.category = `Pick one of: ${CATEGORIES.join(", ")}`;

  const priority = input.priority ?? "medium";
  if (!isOneOf(priority, PRIORITIES)) errors.priority = `Pick one of: ${PRIORITIES.join(", ")}`;

  // optional: which device it's about (missing or null = none)
  const assetId = input.assetId ?? null;
  if (assetId !== null && (typeof assetId !== "number" || !Number.isSafeInteger(assetId) || assetId <= 0)) {
    errors.assetId = "Pick one of your devices, or none";
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: {
      title,
      description,
      category: category as Category,
      priority: priority as Priority,
      assetId: assetId as number | null,
    },
  };
}

export interface TicketFilters {
  status: Status | null;
  priority: Priority | null;
}

// reads ?status= and ?priority= from the url. leaving one out means "any".
export function parseTicketFilters(query: Record<string, unknown>): Validation<TicketFilters> {
  const errors: Record<string, string> = {};
  const status = query.status ?? null;
  const priority = query.priority ?? null;

  if (status !== null && !isOneOf(status, STATUSES)) {
    errors.status = `Pick one of: ${STATUSES.join(", ")}`;
  }
  if (priority !== null && !isOneOf(priority, PRIORITIES)) {
    errors.priority = `Pick one of: ${PRIORITIES.join(", ")}`;
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, value: { status: status as Status | null, priority: priority as Priority | null } };
}

// ids in urls arrive as text, so check it's a real positive whole number
export function parseId(value: unknown): number | null {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

// an update or reply posted on a ticket
export function validateNewComment(body: unknown): Validation<{ body: string }> {
  const input = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const text = cleanText(input.body);
  if (!text) return { ok: false, errors: { body: "Write something first" } };
  if (text.length > 5000) return { ok: false, errors: { body: "Keep it under 5000 characters" } };
  return { ok: true, value: { body: text } };
}

// what IT can change on a ticket: its status (open -> in_progress -> resolved -> closed, or back)
// and/or its priority. at least one of the two has to be there.
export function validateTicketUpdate(
  body: unknown,
): Validation<{ status: Status | null; priority: Priority | null }> {
  const input = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const errors: Record<string, string> = {};

  if (input.status === undefined && input.priority === undefined) {
    errors.status = "Send a new status, a new priority, or both";
  }
  if (input.status !== undefined && !isOneOf(input.status, STATUSES)) {
    errors.status = `Pick one of: ${STATUSES.join(", ")}`;
  }
  if (input.priority !== undefined && !isOneOf(input.priority, PRIORITIES)) {
    errors.priority = `Pick one of: ${PRIORITIES.join(", ")}`;
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors };

  return {
    ok: true,
    value: {
      status: (input.status as Status | undefined) ?? null,
      priority: (input.priority as Priority | undefined) ?? null,
    },
  };
}

// { assigneeId: 12 } to assign a ticket, { assigneeId: null } to unassign it
export function validateAssignment(body: unknown): Validation<{ assigneeId: number | null }> {
  const input = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const id = input.assigneeId;
  if (id === null) return { ok: true, value: { assigneeId: null } };
  if (typeof id !== "number" || !Number.isSafeInteger(id) || id <= 0) {
    return { ok: false, errors: { assigneeId: "Pick someone from the IT team, or null to unassign" } };
  }
  return { ok: true, value: { assigneeId: id } };
}

// { role: "admin" } or { role: "employee" }
export function validateRoleChange(body: unknown): Validation<{ role: "admin" | "employee" }> {
  const input = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  if (input.role !== "admin" && input.role !== "employee") {
    return { ok: false, errors: { role: "Pick admin or employee" } };
  }
  return { ok: true, value: { role: input.role } };
}

export interface NewAccount {
  name: string;
  email: string;
  password: string;
}

// a simple shape check: something@something.something, no spaces
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateSignup(body: unknown): Validation<NewAccount> {
  const input = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const errors: Record<string, string> = {};

  const name = cleanText(input.name);
  if (!name) errors.name = "Add your name";
  else if (name.length > 100) errors.name = "Keep your name under 100 characters";

  const email = cleanText(input.email).toLowerCase();
  if (!email) errors.email = "Add your work email";
  else if (!EMAIL_PATTERN.test(email) || email.length > 254) errors.email = "That doesn't look like an email";

  // passwords are not trimmed: spaces can be part of a passphrase
  const password = typeof input.password === "string" ? input.password : "";
  if (password.length < 8) errors.password = "Use at least 8 characters";
  else if (password.length > 200) errors.password = "Keep it under 200 characters";

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, value: { name, email, password } };
}

export function validateLogin(body: unknown): Validation<{ email: string; password: string }> {
  const input = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const errors: Record<string, string> = {};

  const email = cleanText(input.email).toLowerCase();
  if (!email) errors.email = "Add your email";

  const password = typeof input.password === "string" ? input.password : "";
  if (!password) errors.password = "Add your password";

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, value: { email, password } };
}

// ----- assets (company equipment) -----

export const ASSET_KINDS = ["laptop", "desktop", "monitor", "phone", "tablet", "accessory", "software"] as const;
export const ASSET_CONDITIONS = ["new", "good", "fair", "broken", "retired"] as const;

export type AssetKind = (typeof ASSET_KINDS)[number];
export type AssetCondition = (typeof ASSET_CONDITIONS)[number];

export interface NewAsset {
  name: string;
  kind: AssetKind;
  serialNumber: string | null;
  condition: AssetCondition;
  notes: string;
}

export function validateNewAsset(body: unknown): Validation<NewAsset> {
  const input = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const errors: Record<string, string> = {};

  const name = cleanText(input.name);
  if (!name) errors.name = "Give the device a name, like \"MacBook Pro 14\"";
  else if (name.length > 120) errors.name = "Keep the name under 120 characters";

  if (!isOneOf(input.kind, ASSET_KINDS)) errors.kind = `Pick one of: ${ASSET_KINDS.join(", ")}`;

  // optional: a blank serial number is saved as "none"
  const serialNumber = cleanText(input.serialNumber) || null;
  if (serialNumber && serialNumber.length > 100) errors.serialNumber = "Keep the serial number under 100 characters";

  const condition = input.condition ?? "good";
  if (!isOneOf(condition, ASSET_CONDITIONS)) errors.condition = `Pick one of: ${ASSET_CONDITIONS.join(", ")}`;

  const notes = cleanText(input.notes);
  if (notes.length > 2000) errors.notes = "Keep the notes under 2000 characters";

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: { name, kind: input.kind as AssetKind, serialNumber, condition: condition as AssetCondition, notes },
  };
}

export interface AssetFilters {
  kind: AssetKind | null;
  condition: AssetCondition | null;
  search: string | null;
}

// /api/assets?kind=laptop&condition=broken&q=macbook (all optional)
export function parseAssetFilters(query: Record<string, unknown>): Validation<AssetFilters> {
  const errors: Record<string, string> = {};
  const kind = typeof query.kind === "string" && query.kind ? query.kind : null;
  const condition = typeof query.condition === "string" && query.condition ? query.condition : null;
  const search = cleanText(query.q).slice(0, 100) || null;

  if (kind !== null && !isOneOf(kind, ASSET_KINDS)) errors.kind = `Pick one of: ${ASSET_KINDS.join(", ")}`;
  if (condition !== null && !isOneOf(condition, ASSET_CONDITIONS)) {
    errors.condition = `Pick one of: ${ASSET_CONDITIONS.join(", ")}`;
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, value: { kind: kind as AssetKind | null, condition: condition as AssetCondition | null, search } };
}

// PATCH /api/assets/:id: any of name, serialNumber, condition, notes (at least one)
export function validateAssetUpdate(body: unknown): Validation<Partial<Omit<NewAsset, "kind">>> {
  const input = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const errors: Record<string, string> = {};
  const value: Partial<Omit<NewAsset, "kind">> = {};

  if (input.name !== undefined) {
    const name = cleanText(input.name);
    if (!name) errors.name = "Give the device a name";
    else if (name.length > 120) errors.name = "Keep the name under 120 characters";
    else value.name = name;
  }
  if (input.serialNumber !== undefined) {
    const serialNumber = cleanText(input.serialNumber) || null;
    if (serialNumber && serialNumber.length > 100) errors.serialNumber = "Keep the serial number under 100 characters";
    else value.serialNumber = serialNumber;
  }
  if (input.condition !== undefined) {
    if (!isOneOf(input.condition, ASSET_CONDITIONS)) errors.condition = `Pick one of: ${ASSET_CONDITIONS.join(", ")}`;
    else value.condition = input.condition;
  }
  if (input.notes !== undefined) {
    const notes = cleanText(input.notes);
    if (notes.length > 2000) errors.notes = "Keep the notes under 2000 characters";
    else value.notes = notes;
  }

  if (Object.keys(errors).length === 0 && Object.keys(value).length === 0) {
    errors.name = "Send at least one of: name, serialNumber, condition, notes";
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, value };
}

// POST /api/assets/:id/assign  { userId }
export function validateHandover(body: unknown): Validation<{ userId: number }> {
  const input = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const id = input.userId;
  if (typeof id !== "number" || !Number.isSafeInteger(id) || id <= 0) {
    return { ok: false, errors: { userId: "Pick who gets the device" } };
  }
  return { ok: true, value: { userId: id } };
}
