begin;
alter table public.tasks add column if not exists focus_blocks jsonb not null default '[]'::jsonb;
alter table public.notes add column if not exists title text not null default '';
commit;
