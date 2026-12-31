-- Better Sports game chat. Separate from the fantasy league tables.
create table if not exists public.chat_msgs(id bigint generated always as identity primary key,game text not null,name text not null,body text not null,at timestamptz not null default now());
create index if not exists chat_msgs_game on public.chat_msgs(game,id desc);
create table if not exists public.chat_from(msg bigint primary key references public.chat_msgs(id) on delete cascade,dev text not null,at timestamptz not null default now());
create index if not exists chat_from_dev on public.chat_from(dev,at desc);
create table if not exists public.chat_names(name text primary key,dev text not null,at timestamptz not null default now());
create table if not exists public.chat_owner(only_one boolean primary key default true check(only_one),dev text not null);
alter table public.chat_msgs enable row level security;
alter table public.chat_from enable row level security;
alter table public.chat_names enable row level security;
alter table public.chat_owner enable row level security;
revoke all on public.chat_msgs,public.chat_from,public.chat_names,public.chat_owner from anon,authenticated;
grant select on public.chat_msgs to anon,authenticated;
drop policy if exists chat_read on public.chat_msgs;
create policy chat_read on public.chat_msgs for select to anon,authenticated using(true);

create or replace function public.chat_post(p_game text,p_name text,p_body text,p_dev uuid) returns json language plpgsql security definer set search_path='' as $f$
declare d text:=encode(sha256(convert_to(p_dev::text,'UTF8')),'hex');n text:=btrim(regexp_replace(coalesce(p_name,''),'\s+',' ','g'));b text:=btrim(regexp_replace(coalesce(p_body,''),'\s+',' ','g'));o text;r public.chat_msgs;
begin
 if p_dev is null or coalesce(p_game,'')!~'^[a-z0-9]{2,8}/[0-9]{1,12}$' then return json_build_object('error','bad');end if;
 if length(n) not between 1 and 20 then return json_build_object('error','name');end if;
 if length(b) not between 1 and 280 then return json_build_object('error','length');end if;
 if exists(select 1 from public.chat_from where dev=d and at>now()-interval '2 seconds') or (select count(*) from public.chat_from where dev=d and at>now()-interval '1 minute')>=10 or (select count(*) from public.chat_from where at>now()-interval '1 minute')>=120 then return json_build_object('error','slow');end if;
 insert into public.chat_names as c(name,dev) values(lower(n),d) on conflict(name) do update set dev=d,at=now() where c.dev=d or c.at<now()-interval '14 days' returning c.dev into o;
 if o is null then return json_build_object('error','taken');end if;
 insert into public.chat_msgs(game,name,body) values(p_game,n,b) returning * into r;
 insert into public.chat_from(msg,dev) values(r.id,d);
 if random()<.02 then delete from public.chat_msgs where at<now()-interval '30 days';end if;
 return json_build_object('ok',true,'msg',row_to_json(r));
end $f$;

create or replace function public.chat_delete(p_id bigint,p_dev uuid) returns boolean language plpgsql security definer set search_path='' as $f$
declare d text:=encode(sha256(convert_to(p_dev::text,'UTF8')),'hex');
begin
 delete from public.chat_msgs m where m.id=p_id and (exists(select 1 from public.chat_from f where f.msg=m.id and f.dev=d) or exists(select 1 from public.chat_owner w where w.dev=d));
 return found;
end $f$;

-- The first phone to ask becomes the owner and can delete anyone's message. After that it's locked.
create or replace function public.chat_own(p_dev uuid) returns boolean language plpgsql security definer set search_path='' as $f$
declare d text:=encode(sha256(convert_to(p_dev::text,'UTF8')),'hex');
begin
 if p_dev is null then return false;end if;
 insert into public.chat_owner(dev) values(d) on conflict do nothing;
 return exists(select 1 from public.chat_owner where dev=d);
end $f$;
revoke all on function public.chat_post(text,text,text,uuid),public.chat_delete(bigint,uuid),public.chat_own(uuid) from public;
grant execute on function public.chat_post(text,text,text,uuid),public.chat_delete(bigint,uuid),public.chat_own(uuid) to anon,authenticated;
select 'chat ready' as done;
