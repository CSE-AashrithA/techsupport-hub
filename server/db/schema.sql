-- techsupport hub database schema
-- safe to run more than once (it skips anything that already exists)

-- people who use the app: employees report issues, admins fix them
create table if not exists users (
  id            bigint generated always as identity primary key,
  name          text        not null check (char_length(name) between 1 and 100),
  email         text        not null check (position('@' in email) > 1),
  -- filled in once login is added
  password_hash text,
  role          text        not null default 'employee'
                            check (role in ('employee', 'admin')),
  created_at    timestamptz not null default now()
);

-- one account per email, no matter how it's capitalized
create unique index if not exists users_email_lower_key on users (lower(email));

create table if not exists tickets (
  id           bigint generated always as identity primary key,
  title        text        not null check (char_length(title) between 1 and 200),
  description  text        not null check (char_length(description) between 1 and 5000),
  category     text        not null
               check (category in ('hardware', 'software', 'network', 'account', 'other')),
  priority     text        not null default 'medium'
               check (priority in ('low', 'medium', 'high', 'urgent')),
  status       text        not null default 'open'
               check (status in ('open', 'in_progress', 'resolved', 'closed')),
  requester_id bigint      not null references users (id) on delete restrict,
  assignee_id  bigint      references users (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  resolved_at  timestamptz,
  -- a ticket is marked resolved exactly when it's resolved or closed
  check ((status in ('resolved', 'closed')) = (resolved_at is not null))
);

-- postgres doesn't index foreign keys on its own, so we do it here
create index if not exists tickets_requester_id_idx on tickets (requester_id);
create index if not exists tickets_assignee_id_idx  on tickets (assignee_id);
-- the dashboard lists tickets by status, newest first
create index if not exists tickets_status_created_idx on tickets (status, created_at desc);

-- updates and replies on a ticket
create table if not exists ticket_comments (
  id         bigint generated always as identity primary key,
  ticket_id  bigint      not null references tickets (id) on delete cascade,
  author_id  bigint      not null references users (id) on delete restrict,
  body       text        not null check (char_length(body) between 1 and 5000),
  created_at timestamptz not null default now()
);

create index if not exists ticket_comments_ticket_id_idx on ticket_comments (ticket_id, created_at);
create index if not exists ticket_comments_author_id_idx on ticket_comments (author_id);

-- keep tickets.updated_at current automatically on every change
create or replace function set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists tickets_set_updated_at on tickets;
create trigger tickets_set_updated_at
  before update on tickets
  for each row execute function set_updated_at();

-- company equipment: laptops, monitors, phones, software licenses...
create table if not exists assets (
  id            bigint generated always as identity primary key,
  name          text        not null check (char_length(name) between 1 and 120),
  kind          text        not null
                check (kind in ('laptop', 'desktop', 'monitor', 'phone', 'tablet', 'accessory', 'software')),
  serial_number text        check (char_length(serial_number) between 1 and 100),
  condition     text        not null default 'good'
                check (condition in ('new', 'good', 'fair', 'broken', 'retired')),
  -- who has it right now (null = in storage). the full story is in asset_assignments
  holder_id     bigint      references users (id) on delete set null,
  notes         text        not null default '' check (char_length(notes) <= 2000),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- no two devices with the same serial number, however it's capitalized
create unique index if not exists assets_serial_number_lower_key
  on assets (lower(serial_number)) where serial_number is not null;
create index if not exists assets_holder_id_idx on assets (holder_id);

drop trigger if exists assets_set_updated_at on assets;
create trigger assets_set_updated_at
  before update on assets
  for each row execute function set_updated_at();

-- who had each device, and when (returned_at is null while they still have it)
create table if not exists asset_assignments (
  id          bigint generated always as identity primary key,
  asset_id    bigint      not null references assets (id) on delete cascade,
  user_id     bigint      not null references users (id) on delete cascade,
  assigned_at timestamptz not null default now(),
  returned_at timestamptz,
  check (returned_at is null or returned_at >= assigned_at)
);

create index if not exists asset_assignments_asset_id_idx on asset_assignments (asset_id, assigned_at desc);
create index if not exists asset_assignments_user_id_idx  on asset_assignments (user_id);
-- a device can only be out with one person at a time
create unique index if not exists asset_assignments_one_open_key
  on asset_assignments (asset_id) where returned_at is null;

-- a ticket can be about one device ("my laptop won't turn on"). added after the assets table
-- exists. if a device is ever deleted, the ticket stays and just loses the link
alter table tickets add column if not exists asset_id bigint references assets (id) on delete set null;
create index if not exists tickets_asset_id_idx on tickets (asset_id);
