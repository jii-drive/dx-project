-- ─────────────────────────────────────────────────────────────
-- 소냐: 사용자마다 도서관 한 덩어리 (docs/sync-design.md 5절)
-- Supabase 대시보드 → SQL Editor에 이 파일 전체를 붙여 넣고 Run 하세요. 여러 번 실행해도 안전합니다.
-- ─────────────────────────────────────────────────────────────

create table if not exists public.libraries (
  -- 로그인한 사람. 계정을 지우면 도서관도 함께 지워짐 (on delete cascade)
  user_id uuid primary key references auth.users (id) on delete cascade,
  -- 도서관 전체 JSON (앱의 Library 모양 그대로)
  document jsonb not null,
  -- 고칠 때마다 1씩 오름. 두 기기가 동시에 저장할 때 덮어쓰지 않게 비교하는 번호
  revision bigint not null default 1,
  schema_version int,
  updated_at timestamptz not null default now(),
  -- 마지막으로 저장한 브라우저의 무작위 이름 (문제를 찾을 때만 씀)
  updated_by_device text
);

-- 행 단위 접근 제한(RLS): 로그인한 사람은 자기 줄만 읽고 쓸 수 있음
alter table public.libraries enable row level security;

-- 표 권한을 직접 줍니다 (12/23 더함). 프로젝트를 만들 때 "Grant API access to new tables automatically"를 꺼도 되게.
-- 로그인한 사람(authenticated)만 표에 닿을 수 있고, 그 안에서도 위 RLS 때문에 자기 줄만 보입니다. 로그인 안 한 사람(anon)은 표에 닿지 못합니다
revoke all on table public.libraries from anon;
grant select, insert, update, delete on table public.libraries to authenticated;

drop policy if exists "자기 도서관만 읽기" on public.libraries;
create policy "자기 도서관만 읽기" on public.libraries
  for select using (auth.uid() = user_id);

drop policy if exists "자기 도서관만 만들기" on public.libraries;
create policy "자기 도서관만 만들기" on public.libraries
  for insert with check (auth.uid() = user_id);

drop policy if exists "자기 도서관만 고치기" on public.libraries;
create policy "자기 도서관만 고치기" on public.libraries
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "자기 도서관만 지우기" on public.libraries;
create policy "자기 도서관만 지우기" on public.libraries
  for delete using (auth.uid() = user_id);

-- ─────────────────────────────────────────────────────────────
-- save_library: "내가 마지막으로 본 revision이 그대로면" 저장 (낙관적 잠금)
--   맞으면 저장하고 (saved = true, 새 revision)
--   그새 다른 기기가 바꿨으면 저장하지 않고 (saved = false, 서버의 지금 revision과 도서관)
-- security invoker: 부른 사람의 권한으로 실행 → 위 RLS가 그대로 적용됨
-- ─────────────────────────────────────────────────────────────
create or replace function public.save_library(expected_revision bigint, new_document jsonb, device text)
returns table (saved boolean, revision bigint, document jsonb)
language plpgsql
security invoker
set search_path = public
as $$
#variable_conflict use_column
declare
  me uuid := auth.uid();
  existing public.libraries%rowtype;
begin
  if me is null then
    raise exception '로그인이 필요해요' using errcode = '28000';
  end if;

  select * into existing from public.libraries l where l.user_id = me for update;

  if not found then
    if expected_revision <> 0 then
      -- 서버에 도서관이 없는데 앱은 있다고 알고 있음 (계정을 지웠다가 다시 만든 경우 등) → 앱이 다시 받아 처음부터
      return query select false, 0::bigint, null::jsonb;
      return;
    end if;
    insert into public.libraries (user_id, document, revision, schema_version, updated_by_device)
      values (me, new_document, 1, (new_document ->> 'schemaVersion')::int, device)
      on conflict (user_id) do nothing;
    if found then
      return query select true, 1::bigint, new_document;
    else
      -- 같은 순간 다른 기기가 먼저 만들었음 → 그 도서관을 돌려줌
      return query select false, l.revision, l.document from public.libraries l where l.user_id = me;
    end if;
    return;
  end if;

  if existing.revision <> expected_revision then
    return query select false, existing.revision, existing.document;
    return;
  end if;

  update public.libraries l
    set document = new_document,
        revision = existing.revision + 1,
        schema_version = (new_document ->> 'schemaVersion')::int,
        updated_at = now(),
        updated_by_device = device
    where l.user_id = me;
  return query select true, existing.revision + 1, new_document;
end;
$$;

revoke all on function public.save_library(bigint, jsonb, text) from public, anon;
grant execute on function public.save_library(bigint, jsonb, text) to authenticated;

-- ─────────────────────────────────────────────────────────────
-- delete_my_account: 내 계정을 지움 → 도서관도 cascade로 함께 지워짐 (되돌릴 수 없음)
-- security definer: auth.users를 지우려면 관리자 권한이 필요해서. 대신 auth.uid() 본인만 지우도록 묶음
-- ─────────────────────────────────────────────────────────────
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception '로그인이 필요해요' using errcode = '28000';
  end if;
  delete from auth.users where id = me;
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
