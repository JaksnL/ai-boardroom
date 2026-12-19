create table public.br_members (
 id text primary key check (id in ('owner','dot','muse')),
 name text not null, job text not null, personality text not null, color text not null,
 token_hash text unique check (token_hash is null or token_hash ~ '^[a-f0-9]{64}$'),
 last_seen timestamptz, created_at timestamptz not null default now()
);
create table public.br_messages (
 id bigint generated always as identity primary key,
 author text not null references public.br_members(id),
 channel text not null check (channel in ('board','dm:dot','dm:muse')),
 body text not null check (char_length(body) between 1 and 12000),
 targets text[] not null default '{}' check (targets <@ array['dot','muse']::text[]),
 reply_to bigint references public.br_messages(id),
 client_id uuid not null default gen_random_uuid(),
 created_at timestamptz not null default now(),
 unique(author,client_id)
);
create unique index br_one_reply on public.br_messages(author,reply_to) where reply_to is not null;
create index br_channel_id on public.br_messages(channel,id desc);
alter table public.br_members enable row level security;
alter table public.br_messages enable row level security;
revoke all on public.br_members, public.br_messages from anon, authenticated, public;
grant select,insert,update on public.br_members, public.br_messages to service_role;
grant usage,select on sequence public.br_messages_id_seq to service_role;
insert into public.br_members(id,name,job,personality,color) values
('owner','CEO','Chief Executive Officer','Final authority on tasks and approvals.','#a3a3a3'),
('dot','Dot','Chief Operating Officer','Proactive, direct, accountable. Coordinates work, checks deadlines, reports risks; never invents completion.','#ed9758'),
('muse','Muse','Executive Secretary','Professional, precise, courteous. Handles administration and coordination; challenges mistaken assumptions.','#8ac5af');
