// shapes of the data the api sends back (matches server/src/routes/tickets.ts)

export const CATEGORIES = ["hardware", "software", "network", "account", "other"] as const;
export const PRIORITIES = ["low", "medium", "high", "urgent"] as const;
export const STATUSES = ["open", "in_progress", "resolved", "closed"] as const;

export type Category = (typeof CATEGORIES)[number];
export type Priority = (typeof PRIORITIES)[number];
export type Status = (typeof STATUSES)[number];

export interface User {
  id: number;
  name: string;
  email: string;
  role: "employee" | "admin";
}

export interface Ticket {
  id: number;
  title: string;
  description: string;
  category: Category;
  priority: Priority;
  status: Status;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
  requesterName: string;
  assigneeId: number | null;
  assigneeName: string | null;
  // the device it's about, if any
  assetId: number | null;
  assetName: string | null;
}

// what the "report an issue" form sends to the api
export interface NewTicket {
  title: string;
  description: string;
  category: Category;
  priority: Priority;
  // the device it's about, if any (must be one you have)
  assetId?: number | null;
}

export interface Comment {
  id: number;
  body: string;
  createdAt: string;
  authorName: string;
  authorRole: "employee" | "admin";
}

// someone on the IT team a ticket can be assigned to
export interface Technician {
  id: number;
  name: string;
}

// company devices (matches server/src/routes/assets.ts)
export const ASSET_KINDS = ["laptop", "desktop", "monitor", "phone", "tablet", "accessory", "software"] as const;
export const ASSET_CONDITIONS = ["new", "good", "fair", "broken", "retired"] as const;

export type AssetKind = (typeof ASSET_KINDS)[number];
export type AssetCondition = (typeof ASSET_CONDITIONS)[number];

export interface Asset {
  id: number;
  name: string;
  kind: AssetKind;
  serialNumber: string | null;
  condition: AssetCondition;
  notes: string;
  // who has it right now (null = in storage)
  holderId: number | null;
  holderName: string | null;
  createdAt: string;
  updatedAt: string;
}

// a device on someone's own list, with when they got it
export interface MyAsset extends Asset {
  since: string | null;
}

// one line in a device's history: who had it, from when, until when (null = still has it)
export interface AssetAssignment {
  id: number;
  userId: number;
  userName: string;
  assignedAt: string;
  returnedAt: string | null;
}

// a ticket reported about a device, as listed on the device's page
export interface AssetTicket {
  id: number;
  title: string;
  status: Status;
  priority: Priority;
  createdAt: string;
  requesterName: string;
}

export interface AssetWithHistory extends Asset {
  history: AssetAssignment[];
  tickets: AssetTicket[];
}

// what the "add a device" form sends
export interface NewAsset {
  name: string;
  kind: AssetKind;
  serialNumber: string;
  condition: AssetCondition;
  notes: string;
}

// one account on the team page (matches server/src/routes/users.ts)
export interface TeamMember {
  id: number;
  name: string;
  email: string;
  role: "employee" | "admin";
  createdAt: string;
  // tickets they've reported
  reported: number;
  // unfinished tickets assigned to them
  active: number;
}

// the numbers behind the dashboard (matches server/src/routes/stats.ts)
export interface Stats {
  open: number;
  inProgress: number;
  urgent: number;
  unassigned: number;
  // null until something has been resolved in the last 30 days
  avgFixHours: number | null;
  resolvedPerDay: { day: string; count: number }[];
  byCategory: { category: Category; count: number }[];
  workload: { id: number; name: string; active: number }[];
}

export interface TicketWithComments extends Ticket {
  comments: Comment[];
}

// "in_progress" -> "In progress"
export function label(value: string) {
  const text = value.replace(/_/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}
