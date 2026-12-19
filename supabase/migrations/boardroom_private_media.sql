alter table public.br_messages add column if not exists attachments jsonb not null default '[]'::jsonb check (jsonb_typeof(attachments)='array' and jsonb_array_length(attachments)<=4);
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('boardroom-media','boardroom-media',false,20971520,array['image/jpeg','image/png','image/webp','image/gif','image/heic','image/heif','video/mp4','video/webm','video/quicktime'])
on conflict (id) do nothing;
create or replace function public.br_media_usage() returns bigint language sql stable security invoker set search_path = ''
as $$ select coalesce(sum(case when (metadata->>'size') ~ '^[0-9]+$' then (metadata->>'size')::bigint else 0 end),0)::bigint from storage.objects where bucket_id='boardroom-media' $$;
revoke all on function public.br_media_usage() from public,anon,authenticated;
grant execute on function public.br_media_usage() to service_role;