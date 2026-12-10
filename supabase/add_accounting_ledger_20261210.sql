-- ============================================================================
--  KPPGF(연맹) · KRONOS(크로노스) — 수입·지출 웹 장부 (2차 비밀번호 잠금)
--  파일: documents/kronos-homepage/supabase/add_accounting_ledger_20261210.sql
--        documents/kppgf-homepage/supabase/add_accounting_ledger_20261210.sql  (같은 내용)
--  Supabase 대시보드 → SQL Editor → New query → 아래 전체를 붙여넣고 RUN
--  프로젝트: https://pcfthkmrmffhkmfoebep.supabase.co
--
--  · 이 파일 하나로 끝납니다. 여러 번 실행해도 안전합니다(데이터는 건드리지 않습니다).
--  · 두 사이트가 같은 DB 를 쓰므로 site 컬럼('kppgf' | 'kronos')으로 장부·설정·감사로그를
--    완전히 나눕니다. 연맹 장부는 크로노스 화면에서 보이지 않고, 그 반대도 같습니다.
--
--  만드는 것
--    1) accounting_config       — 사이트별 2차 비밀번호 4개(마스터/사무국장/총무/열람전용) + 실패·잠금 상태
--    2) accounting_entries      — 장부 한 줄(수입/지출) · 영수증 사진(압축 JPEG Data URL) · 논리삭제
--                                 · is_draft = 사진만 먼저 올린 임시저장(금액 0원 · 목록에 [임시] 표시)
--    3) accounting_audit_logs   — 입력/수정/삭제마다 자동 기록(변경 전 → 후, 사유)
--    4) accounting_sessions     — 장부 전용 14일 토큰(2차 비밀번호로 발급)
--    + RPC: accounting_login / accounting_session / accounting_set_passwords /
--           accounting_list / accounting_upsert / accounting_delete /
--           accounting_receipt / accounting_audit_list
--
--  안전장치
--    · 2차 비밀번호는 bcrypt(개별 솔트)로만 저장합니다. 코드·SQL 에 기본 비밀번호를 두지 않습니다.
--      → 아직 설정 전(master_hash = null)에는 **사이트 관리자 마스터로 로그인한 상태**에서만
--        1회 통과해 첫 비밀번호를 정할 수 있습니다(accounting_login 의 needs_setup 경로).
--    · 2차 비밀번호도 5회 연속 실패하면 15분 잠깁니다(장부 전용 카운터 · 사이트 관리자 로그인과 분리).
--    · 세 표(설정·장부·감사로그, 세션표 포함) 모두 RLS 활성 + anon/authenticated 권한 회수 →
--      SECURITY DEFINER RPC 로만 접근할 수 있습니다. 허용 정책은 하나도 만들지 않습니다.
--    · 삭제는 논리삭제(is_deleted=true)만 — 원본과 감사로그가 남습니다.
--    · 삭제·변경이력 조회·2차 비밀번호 설정은 마스터 전용입니다.
--
--  실행 후 확인
--    select site, (master_hash is not null) as master_ready from public.accounting_config order by site;
--    select routine_name from information_schema.routines
--     where routine_schema = 'public' and routine_name like 'accounting\_%' order by 1;
-- ============================================================================

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- 1) 2차 비밀번호 해시·대조 (bcrypt)
-- ---------------------------------------------------------------------------
create or replace function public.accounting_pw_hash(p_password text)
returns text
language sql
security definer
set search_path = public, extensions, pg_temp
as $$
  select crypt(left(coalesce(p_password, ''), 72), gen_salt('bf', 10));
$$;

create or replace function public.accounting_pw_match(p_stored text, p_secret text)
returns boolean
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_stored text := coalesce(p_stored, '');
  v_secret text := btrim(coalesce(p_secret, ''));
begin
  if v_stored = '' or v_secret = '' then
    return false;
  end if;
  if v_stored !~ '^\$2' then
    return false;
  end if;
  begin
    return crypt(left(v_secret, 72), v_stored) = v_stored;
  exception when others then
    return false;
  end;
end;
$$;

revoke all on function public.accounting_pw_hash(text)  from public, anon, authenticated;
revoke all on function public.accounting_pw_match(text, text) from public, anon, authenticated;

-- 장부 역할 → 화면에 보여 줄 이름
create or replace function public.accounting_role_label(p_role text)
returns text
language sql
immutable
as $$
  select case coalesce(p_role, '')
           when 'master'    then '대표자 마스터'
           when 'secretary' then '사무국장'
           when 'treasurer' then '총무'
           when 'viewer'    then '열람전용'
           else ''
         end;
$$;

revoke all on function public.accounting_role_label(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2) 표 — 설정 / 장부 / 감사로그 / 세션
-- ---------------------------------------------------------------------------
create table if not exists public.accounting_config (
  site           text primary key,
  master_hash    text,
  secretary_hash text,
  treasurer_hash text,
  viewer_hash    text,
  fail_count     integer not null default 0,
  last_fail_at   timestamptz,
  locked_until   timestamptz,
  updated_at     timestamptz not null default now(),
  constraint accounting_config_site_chk check (site in ('kppgf', 'kronos'))
);

create table if not exists public.accounting_entries (
  id               uuid primary key default gen_random_uuid(),
  site             text not null,
  entry_date       date not null,
  tx_type          text not null,
  category         text not null default '',
  sub_item         text not null default '',
  description      text not null default '',
  amount           bigint not null,
  is_draft         boolean not null default false,
  payment_method   text not null default '',
  spender_name     text not null default '',
  created_by_role  text not null default '',
  created_by_name  text not null default '',
  receipt_data     text,
  receipt_filename text,
  is_deleted       boolean not null default false,
  deleted_at       timestamptz,
  deleted_by       text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint accounting_entries_site_chk check (site in ('kppgf', 'kronos')),
  constraint accounting_entries_tx_chk   check (tx_type in ('income', 'expense')),
  constraint accounting_entries_amount_chk check (amount >= 0),
  constraint accounting_entries_draft_chk  check (is_draft = true or amount > 0),
  constraint accounting_entries_receipt_chk check (
    receipt_data is null
    or (left(receipt_data, 5) = 'data:' and octet_length(receipt_data) <= 615000)
  )
);

create index if not exists accounting_entries_site_date_idx
  on public.accounting_entries (site, entry_date desc, created_at desc);
create index if not exists accounting_entries_site_spender_idx
  on public.accounting_entries (site, spender_name);
create index if not exists accounting_entries_live_idx
  on public.accounting_entries (site, is_deleted);

create table if not exists public.accounting_audit_logs (
  id          bigserial primary key,
  site        text not null,
  entry_id    uuid,
  action      text not null,
  actor_role  text not null default '',
  actor_name  text not null default '',
  reason      text not null default '',
  before_data jsonb,
  after_data  jsonb,
  created_at  timestamptz not null default now(),
  constraint accounting_audit_site_chk   check (site in ('kppgf', 'kronos')),
  constraint accounting_audit_action_chk check (action in ('INSERT', 'UPDATE', 'DELETE'))
);

create index if not exists accounting_audit_site_time_idx
  on public.accounting_audit_logs (site, created_at desc);
create index if not exists accounting_audit_entry_idx
  on public.accounting_audit_logs (entry_id);

create table if not exists public.accounting_sessions (
  token      text primary key,
  site       text not null,
  role       text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  constraint accounting_sessions_site_chk check (site in ('kppgf', 'kronos')),
  constraint accounting_sessions_role_chk check (role in ('master', 'secretary', 'treasurer', 'viewer'))
);

create index if not exists accounting_sessions_site_idx
  on public.accounting_sessions (site, expires_at desc);

-- RLS 켜고 anon·authenticated 직접 접근 100% 차단 (허용 정책 없음 → RPC 만 통합니다)
alter table public.accounting_config      enable row level security;
alter table public.accounting_entries     enable row level security;
alter table public.accounting_audit_logs  enable row level security;
alter table public.accounting_sessions    enable row level security;

revoke all on public.accounting_config     from anon, authenticated;
revoke all on public.accounting_entries    from anon, authenticated;
revoke all on public.accounting_audit_logs from anon, authenticated;
revoke all on public.accounting_sessions   from anon, authenticated;
revoke all on public.accounting_config     from public;
revoke all on public.accounting_entries    from public;
revoke all on public.accounting_audit_logs from public;
revoke all on public.accounting_sessions   from public;

-- 사이트 행을 미리 만들어 둡니다(비밀번호는 비어 있음 = 아직 설정 전)
insert into public.accounting_config (site) values ('kppgf'), ('kronos')
on conflict (site) do nothing;

-- ---------------------------------------------------------------------------
-- 3) 내부 함수 — 사이트 관리자 판정 / 장부 토큰 판정 / 실패·잠금
-- ---------------------------------------------------------------------------

-- 3-1) 사이트 관리자(마스터·직원) 판정.
--      보안 패치(security_hardening_20261202.sql)가 설치돼 있으면 kronos_admin_role 로 위임하고,
--      없으면 kronos_admin_config 를 직접 대조합니다(bcrypt·예전 SHA-256 둘 다).
create or replace function public.accounting_admin_role(p_secret text)
returns text
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_secret text := btrim(coalesce(p_secret, ''));
  v_master text;
  v_staff  text;
  v_exists boolean;
  v_role   text;
begin
  if v_secret = '' or length(v_secret) > 200 then
    return null;
  end if;

  if to_regprocedure('public.kronos_admin_role(text)') is not null then
    begin
      return public.kronos_admin_role(v_secret);
    exception when others then
      null;  -- 아래 직접 대조로 이어갑니다
    end;
  end if;

  select exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'kronos_admin_config'
                    and column_name = 'password_hash')
    into v_exists;
  if not v_exists then
    return null;
  end if;

  select password_hash, staff_pw_hash into v_master, v_staff
    from public.kronos_admin_config where id = 1;

  if public.accounting_pw_match(v_master, v_secret)
     or lower(v_secret) = lower(coalesce(v_master, '#')) then
    v_role := 'master';
  elsif coalesce(v_staff, '') <> ''
        and (public.accounting_pw_match(v_staff, v_secret)
             or lower(v_secret) = lower(v_staff)) then
    v_role := 'staff';
  end if;

  return v_role;
end;
$$;

revoke all on function public.accounting_admin_role(text) from public, anon, authenticated;

-- 3-2) 장부 토큰 → 역할 (만료·폐기된 토큰은 null)
create or replace function public.accounting_token_role(p_site text, p_token text)
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select s.role
    from public.accounting_sessions s
   where s.token   = coalesce(p_token, '')
     and s.site    = coalesce(p_site, '')
     and s.revoked_at is null
     and s.expires_at > now();
$$;

revoke all on function public.accounting_token_role(text, text) from public, anon, authenticated;

-- 3-3) 새 장부 토큰 발급(14일)
create or replace function public.accounting_issue_token(p_site text, p_role text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_token text;
  v_exp   timestamptz;
begin
  v_token := 'alg_' || encode(gen_random_bytes(24), 'hex');
  v_exp   := now() + interval '14 days';
  insert into public.accounting_sessions (token, site, role, expires_at)
  values (v_token, p_site, p_role, v_exp);
  -- 만료된 토큰은 정리합니다(표가 무한히 커지지 않게).
  delete from public.accounting_sessions
   where site = p_site and expires_at < now() - interval '30 days';
  return jsonb_build_object('token', v_token, 'expires_at', v_exp);
end;
$$;

revoke all on function public.accounting_issue_token(text, text) from public, anon, authenticated;

-- 3-4) 입력/수정/삭제 권한 확인 — 실패하면 jsonb 오류를 돌려줍니다.
create or replace function public.accounting_require_role(
  p_site  text,
  p_token text,
  p_roles text[]
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_role text := public.accounting_token_role(p_site, p_token);
begin
  if coalesce(p_site, '') not in ('kppgf', 'kronos') then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'BAD_SITE');
  end if;
  if v_role is null then
    return jsonb_build_object('ok', false, 'status', 401, 'error', 'TOKEN', 'message', '장부 잠금이 풀렸습니다 — 2차 비밀번호를 다시 입력해 주세요.');
  end if;
  if not (v_role = any (p_roles)) then
    return jsonb_build_object('ok', false, 'status', 403, 'error', 'FORBIDDEN', 'role', v_role,
                              'message', '이 작업은 마스터만 할 수 있습니다 — ' || public.accounting_role_label(v_role) || ' 권한으로는 불가합니다.');
  end if;
  return jsonb_build_object('ok', true, 'role', v_role);
end;
$$;

revoke all on function public.accounting_require_role(text, text, text[]) from public, anon, authenticated;

-- 3-5) 감사 로그에 남길 형태(영수증 Data URL 은 빼고 용량·파일명만)
create or replace function public.accounting_log_row(p_row public.accounting_entries)
returns jsonb
language sql
stable
as $$
  select jsonb_build_object(
           'id',               p_row.id,
           'entry_date',       p_row.entry_date,
           'tx_type',          p_row.tx_type,
           'category',         p_row.category,
           'sub_item',         p_row.sub_item,
           'description',      p_row.description,
           'amount',           p_row.amount,
           'is_draft',         p_row.is_draft,
           'payment_method',   p_row.payment_method,
           'spender_name',     p_row.spender_name,
           'receipt_filename', p_row.receipt_filename,
           'has_receipt',      (p_row.receipt_data is not null),
           'is_deleted',       p_row.is_deleted
         );
$$;

revoke all on function public.accounting_log_row(public.accounting_entries) from public, anon, authenticated;

-- 3-6) 감사 로그 기록기(내부용) — 아래 함수들이 부릅니다
create or replace function public.accounting_audit_log(
  p_site       text,
  p_entry_id   uuid,
  p_action     text,
  p_actor_role text,
  p_actor_name text,
  p_reason     text,
  p_before     jsonb,
  p_after      jsonb
)
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  insert into public.accounting_audit_logs
    (site, entry_id, action, actor_role, actor_name, reason, before_data, after_data)
  values
    (p_site, p_entry_id, p_action, coalesce(p_actor_role, ''), coalesce(p_actor_name, ''),
     left(coalesce(p_reason, ''), 400), p_before, p_after);
$$;

revoke all on function public.accounting_audit_log(text, uuid, text, text, text, text, jsonb, jsonb)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4) accounting_login — 2차 비밀번호 확인 → 역할 + 14일 토큰
--    · 아직 설정 전(master_hash is null): 사이트 관리자 마스터로 들어온 상태에서만 통과,
--      needs_setup = true 로 돌려주고 첫 비밀번호를 정하게 합니다(1차 master 토큰 필수).
--    · 이미 설정된 뒤에는 2차 비밀번호만으로 통과합니다 — p_admin_token 은 필요 없습니다.
--      (2026-12-10 · ?ledger=1 열람 전용 주소: 1차 관리자 로그인 없이 2차 비밀번호로만 들어옵니다)
--    · 5회 연속 실패 → 15분 잠금.
-- ---------------------------------------------------------------------------
create or replace function public.accounting_login(
  p_site        text,
  p_password    text,
  p_admin_token text default null   /* 2026-12-10 — ?ledger=1 열람 전용 주소는 1차 관리자 없이 부릅니다 */
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_site   text := lower(btrim(coalesce(p_site, '')));
  v_conf   public.accounting_config%rowtype;
  v_role   text;
  v_lock   integer;
  v_iss    jsonb;
  v_admin  text;
  v_remain integer;
begin
  if v_site not in ('kppgf', 'kronos') then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'BAD_SITE');
  end if;

  insert into public.accounting_config (site) values (v_site) on conflict (site) do nothing;
  select * into v_conf from public.accounting_config where site = v_site;

  -- 잠금 상태
  if v_conf.locked_until is not null and v_conf.locked_until > now() then
    v_lock := greatest(1, ceil(extract(epoch from (v_conf.locked_until - now())))::int);
    return jsonb_build_object('ok', false, 'status', 423, 'error', 'LOCKED', 'retry_after', v_lock,
                              'message', '2차 비밀번호를 ' || ceil(v_lock / 60.0)::int || '분 동안 입력할 수 없습니다(5회 연속 실패).');
  end if;

  -- 아직 설정 전 — 사이트 마스터 로그인으로 1회 통과
  if coalesce(v_conf.master_hash, '') = '' then
    v_admin := public.accounting_admin_role(p_admin_token);
    if v_admin = 'master' then
      v_iss := public.accounting_issue_token(v_site, 'master');
      perform public.accounting_audit_log(v_site, null, 'UPDATE',
                'master', '대표자 마스터', '첫 2차 비밀번호 설정 전 진입',
                null, jsonb_build_object('stage', 'setup'));
      return jsonb_build_object('ok', true, 'role', 'master', 'needs_setup', true,
                                'configured', false, 'token', v_iss->>'token',
                                'expires_at', v_iss->>'expires_at',
                                'message', '아직 2차 비밀번호가 없습니다 — 마스터·사무국장·총무·열람전용 비밀번호를 먼저 정해 주세요.');
    end if;
    if v_admin = 'staff' then
      return jsonb_build_object('ok', false, 'status', 409, 'error', 'NOT_CONFIGURED',
                                'message', '아직 대표자(마스터)가 장부 2차 비밀번호를 설정하지 않았습니다. 대표자 마스터로 로그인한 뒤 2차 비밀번호를 먼저 설정해 주세요.');
    end if;
    return jsonb_build_object('ok', false, 'status', 409, 'error', 'NOT_CONFIGURED',
                              'message', '아직 대표자(마스터)가 장부 2차 비밀번호를 설정하지 않았습니다. 대표자 마스터로 로그인한 뒤 2차 비밀번호를 먼저 설정해 주세요.');
  end if;

  -- 비밀번호 대조 (마스터 → 사무국장 → 총무 → 열람전용 순)
  if public.accounting_pw_match(v_conf.master_hash, p_password) then
    v_role := 'master';
  elsif public.accounting_pw_match(v_conf.secretary_hash, p_password) then
    v_role := 'secretary';
  elsif public.accounting_pw_match(v_conf.treasurer_hash, p_password) then
    v_role := 'treasurer';
  elsif public.accounting_pw_match(v_conf.viewer_hash, p_password) then
    v_role := 'viewer';
  end if;

  if v_role is null then
    v_remain := greatest(0, 5 - (v_conf.fail_count + 1));
    update public.accounting_config
       set fail_count   = case when v_conf.fail_count + 1 >= 5 then 0 else v_conf.fail_count + 1 end,
           last_fail_at = now(),
           locked_until = case when v_conf.fail_count + 1 >= 5 then now() + interval '15 minutes' else null end,
           updated_at   = now()
     where site = v_site;
    if v_conf.fail_count + 1 >= 5 then
      return jsonb_build_object('ok', false, 'status', 423, 'error', 'LOCKED', 'retry_after', 900,
                                'message', '2차 비밀번호를 5회 연속 틀렸습니다 — 15분 뒤 다시 시도해 주세요.');
    end if;
    return jsonb_build_object('ok', false, 'status', 401, 'error', 'DENIED', 'remaining', v_remain,
                              'message', '2차 비밀번호가 올바르지 않습니다 — ' || v_remain || '회 더 틀리면 15분 잠깁니다.');
  end if;

  update public.accounting_config
     set fail_count = 0, locked_until = null, updated_at = now()
   where site = v_site;

  v_iss := public.accounting_issue_token(v_site, v_role);
  return jsonb_build_object('ok', true, 'role', v_role, 'needs_setup', false, 'configured', true,
                            'token', v_iss->>'token', 'expires_at', v_iss->>'expires_at');
end;
$$;

-- ---------------------------------------------------------------------------
-- 5) accounting_session — 저장해 둔 토큰이 아직 살아 있는지(앱을 다시 열었을 때)
-- ---------------------------------------------------------------------------
create or replace function public.accounting_session(p_site text, p_ledger_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_site text := lower(btrim(coalesce(p_site, '')));
  v_role text;
  v_conf public.accounting_config%rowtype;
begin
  if v_site not in ('kppgf', 'kronos') then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'BAD_SITE');
  end if;
  v_role := public.accounting_token_role(v_site, p_ledger_token);
  if v_role is null then
    return jsonb_build_object('ok', false, 'status', 401, 'error', 'TOKEN');
  end if;
  select * into v_conf from public.accounting_config where site = v_site;
  return jsonb_build_object('ok', true, 'role', v_role,
                            'configured', coalesce(v_conf.master_hash, '') <> '');
end;
$$;

-- ---------------------------------------------------------------------------
-- 6) accounting_set_passwords — 대표자(마스터) 전용, 역할별 2차 비밀번호 설정·변경
--    2026-12-10 보안 패치
--      · 1차 관리자 역할이 'master'(대표자)일 때만 허용합니다. 사무국장·직원(staff)
--        로그인이나 해시 없이는 'DENIED' 를 돌려주고 아무것도 바꾸지 않습니다.
--      · 장부 2차 잠금(마스터 토큰)만으로는 부족합니다 — 1차 관리자 해시(p_admin_token)를
--        함께 받아 public.accounting_admin_role 로 다시 확인합니다.
--      · 4인자 예전 함수는 아래에서 먼저 지우므로, SQL 을 다시 실행하면 그대로 교체됩니다.
-- ---------------------------------------------------------------------------
drop function if exists public.accounting_set_passwords(text, text, text, text);

create or replace function public.accounting_set_passwords(
  p_site          text,
  p_ledger_token  text,
  p_role_target   text,
  p_new_password  text,
  p_admin_token   text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_site   text := lower(btrim(coalesce(p_site, '')));
  v_chk    jsonb;
  v_target text := lower(btrim(coalesce(p_role_target, '')));
  v_pw     text := coalesce(p_new_password, '');
  v_conf   public.accounting_config%rowtype;
  v_actor  text;
  v_admin  text;
begin
  v_chk := public.accounting_require_role(v_site, p_ledger_token, array['master']);
  if not (v_chk->>'ok')::boolean then
    return v_chk;
  end if;
  v_actor := v_chk->>'role';

  -- 2026-12-10 — 1차 관리자 역할이 대표자(마스터)일 때만 2차 비밀번호를 정하게 합니다.
  v_admin := public.accounting_admin_role(p_admin_token);
  if coalesce(v_admin, '') <> 'master' then
    return jsonb_build_object('ok', false, 'status', 403, 'error', 'DENIED',
                              'message', '장부 2차 비밀번호 설정·변경은 대표자(마스터)만 가능합니다.');
  end if;

  if v_target not in ('master', 'secretary', 'treasurer', 'viewer') then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'BAD_ROLE');
  end if;
  if length(v_pw) < 8 then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'TOO_SHORT', 'message', '2차 비밀번호는 8자 이상으로 정해 주세요.');
  end if;
  if length(v_pw) > 72 then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'TOO_LONG', 'message', '2차 비밀번호는 72자 이내로 정해 주세요.');
  end if;
  if v_pw like 'alg\_%' then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'RESERVED', 'message', 'alg_ 로 시작하는 비밀번호는 쓸 수 없습니다.');
  end if;

  select * into v_conf from public.accounting_config where site = v_site;

  -- 다른 역할과 같은 비밀번호는 허용하지 않습니다(권한 구분이 사라지므로).
  if v_target <> 'master' and public.accounting_pw_match(v_conf.master_hash, v_pw) then
    return jsonb_build_object('ok', false, 'status', 409, 'error', 'DUPLICATE', 'message', '마스터 비밀번호와 다른 값으로 정해 주세요.');
  end if;
  if v_target <> 'secretary' and public.accounting_pw_match(v_conf.secretary_hash, v_pw) then
    return jsonb_build_object('ok', false, 'status', 409, 'error', 'DUPLICATE', 'message', '이미 사무국장 비밀번호로 쓰는 값입니다 — 다른 값으로 정해 주세요.');
  end if;
  if v_target <> 'treasurer' and public.accounting_pw_match(v_conf.treasurer_hash, v_pw) then
    return jsonb_build_object('ok', false, 'status', 409, 'error', 'DUPLICATE', 'message', '이미 총무 비밀번호로 쓰는 값입니다 — 다른 값으로 정해 주세요.');
  end if;
  if v_target <> 'viewer' and public.accounting_pw_match(v_conf.viewer_hash, v_pw) then
    return jsonb_build_object('ok', false, 'status', 409, 'error', 'DUPLICATE', 'message', '이미 열람전용 비밀번호로 쓰는 값입니다 — 다른 값으로 정해 주세요.');
  end if;

  if v_target = 'master' then
    update public.accounting_config
       set master_hash = public.accounting_pw_hash(v_pw), updated_at = now()
     where site = v_site;
  elsif v_target = 'secretary' then
    update public.accounting_config
       set secretary_hash = public.accounting_pw_hash(v_pw), updated_at = now()
     where site = v_site;
  elsif v_target = 'treasurer' then
    update public.accounting_config
       set treasurer_hash = public.accounting_pw_hash(v_pw), updated_at = now()
     where site = v_site;
  else
    update public.accounting_config
       set viewer_hash = public.accounting_pw_hash(v_pw), updated_at = now()
     where site = v_site;
  end if;

  -- 비밀번호가 바뀌면 그 역할의 예전 토큰은 모두 폐기합니다(지금 쓰는 토큰은 유지).
  update public.accounting_sessions
     set revoked_at = now()
   where site = v_site and role = v_target and revoked_at is null
     and token <> coalesce(p_ledger_token, '');

  perform public.accounting_audit_log(v_site, null, 'UPDATE', v_actor,
            public.accounting_role_label(v_actor),
            '2차 비밀번호 설정·변경: ' || public.accounting_role_label(v_target),
            null, jsonb_build_object('target', v_target, 'changed', true));

  return jsonb_build_object('ok', true, 'role', v_actor, 'target', v_target,
                            'message', public.accounting_role_label(v_target) || ' 2차 비밀번호를 저장했습니다.');
end;
$$;

-- ---------------------------------------------------------------------------
-- 7) accounting_list — 장부 조회 (삭제분 제외)
--    p_year / p_month 가 null 이면 전체. p_spender·p_tx_type 은 '' 또는 null 이면 전체.
-- ---------------------------------------------------------------------------
create or replace function public.accounting_list(
  p_site         text,
  p_ledger_token text,
  p_year         integer default null,
  p_month        integer default null,
  p_spender      text    default null,
  p_tx_type      text    default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_site    text := lower(btrim(coalesce(p_site, '')));
  v_role    text := public.accounting_token_role(lower(btrim(coalesce(p_site, ''))), p_ledger_token);
  v_spender text := nullif(btrim(coalesce(p_spender, '')), '');
  v_tx      text := nullif(btrim(coalesce(p_tx_type, '')), '');
  v_rows    jsonb;
  v_spenders jsonb;
  v_years   jsonb;
  v_from    date;
  v_to      date;
begin
  if v_site not in ('kppgf', 'kronos') then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'BAD_SITE');
  end if;
  if v_role is null then
    return jsonb_build_object('ok', false, 'status', 401, 'error', 'TOKEN',
                              'message', '장부 잠금이 풀렸습니다 — 2차 비밀번호를 다시 입력해 주세요.');
  end if;
  if v_tx is not null and v_tx not in ('income', 'expense') then
    v_tx := null;
  end if;

  if p_year is not null and p_year between 1900 and 2200 then
    if p_month is not null and p_month between 1 and 12 then
      v_from := make_date(p_year, p_month, 1);
      v_to   := (make_date(p_year, p_month, 1) + interval '1 month - 1 day')::date;
    else
      v_from := make_date(p_year, 1, 1);
      v_to   := make_date(p_year, 12, 31);
    end if;
  end if;

  select coalesce(jsonb_agg(row_to_json(t) order by t.entry_date desc, t.created_at desc), '[]'::jsonb)
    into v_rows
    from (
      select e.id,
             e.entry_date,
             e.tx_type,
             e.category,
             e.sub_item,
             e.description,
             e.amount,
             e.is_draft,
             e.payment_method,
             e.spender_name,
             e.created_by_role,
             e.created_by_name,
             e.receipt_filename,
             (e.receipt_data is not null) as has_receipt,
             e.created_at,
             e.updated_at
        from public.accounting_entries e
       where e.site = v_site
         and e.is_deleted = false
         and (v_from is null or (e.entry_date >= v_from and e.entry_date <= v_to))
         and (v_spender is null or e.spender_name = v_spender)
         and (v_tx is null or e.tx_type = v_tx)
    ) t;

  select coalesce(jsonb_agg(s.name order by s.name), '[]'::jsonb)
    into v_spenders
    from (select distinct x.spender_name as name
            from public.accounting_entries x
           where x.site = v_site and x.is_deleted = false and coalesce(x.spender_name, '') <> '') s;

  select coalesce(jsonb_agg(y.yr order by y.yr desc), '[]'::jsonb)
    into v_years
    from (select distinct extract(year from z.entry_date)::int as yr
            from public.accounting_entries z
           where z.site = v_site and z.is_deleted = false) y;

  return jsonb_build_object('ok', true, 'role', v_role, 'entries', v_rows,
                            'spenders', v_spenders, 'years', v_years);
end;
$$;

-- ---------------------------------------------------------------------------
-- 8) accounting_upsert — 입력·수정 (master · secretary · treasurer)
-- ---------------------------------------------------------------------------
create or replace function public.accounting_upsert(
  p_site            text,
  p_ledger_token    text,
  p_id              uuid    default null,
  p_entry_date      date    default null,
  p_tx_type         text    default null,
  p_category        text    default null,
  p_sub_item        text    default null,
  p_description     text    default null,
  p_amount          bigint  default null,
  p_payment_method  text    default null,
  p_spender         text    default null,
  p_reason          text    default null,
  p_receipt_data    text    default null,
  p_receipt_filename text   default null,
  p_remove_receipt  boolean default false,
  p_actor_name      text    default null,
  p_is_draft        boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_site   text := lower(btrim(coalesce(p_site, '')));
  v_chk    jsonb;
  v_role   text;
  v_name   text;
  v_actor  text;
  v_tx     text := lower(btrim(coalesce(p_tx_type, '')));
  v_amt    bigint := coalesce(p_amount, 0);
  v_reason text := btrim(coalesce(p_reason, ''));
  v_before public.accounting_entries%rowtype;
  v_after  public.accounting_entries%rowtype;
  v_id     uuid;
begin
  v_chk := public.accounting_require_role(v_site, p_ledger_token, array['master', 'secretary', 'treasurer']);
  if not (v_chk->>'ok')::boolean then
    return v_chk;
  end if;
  v_role  := v_chk->>'role';
  v_name  := public.accounting_role_label(v_role);
  v_actor := coalesce(nullif(btrim(coalesce(p_actor_name, '')), ''), v_name);

  if p_entry_date is null then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'BAD_DATE', 'message', '거래 일자를 골라 주세요.');
  end if;
  if p_entry_date < date '2000-01-01' or p_entry_date > date '2100-12-31' then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'BAD_DATE', 'message', '거래 일자를 다시 확인해 주세요.');
  end if;
  if v_tx not in ('income', 'expense') then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'BAD_TYPE', 'message', '수입 / 지출을 골라 주세요.');
  end if;
  if v_amt < 0 then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'BAD_AMOUNT', 'message', '금액을 다시 확인해 주세요.');
  end if;
  if v_amt = 0 and not coalesce(p_is_draft, false) then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'BAD_AMOUNT',
                              'message', '금액을 적어 주세요 — 사진만 먼저 올리려면 [📷 사진만 먼저 임시저장]을 눌러 주세요.');
  end if;
  if v_amt > 1000000000000 then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'BAD_AMOUNT', 'message', '금액이 너무 큽니다 — 다시 확인해 주세요.');
  end if;
  if btrim(coalesce(p_category, '')) = '' and not coalesce(p_is_draft, false) then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'BAD_CATEGORY', 'message', '대분류를 골라 주세요.');
  end if;
  if coalesce(p_receipt_data, '') <> '' then
    if left(p_receipt_data, 5) <> 'data:' then
      return jsonb_build_object('ok', false, 'status', 400, 'error', 'BAD_RECEIPT', 'message', '영수증 사진 형식을 확인해 주세요.');
    end if;
    if octet_length(p_receipt_data) > 615000 then
      return jsonb_build_object('ok', false, 'status', 413, 'error', 'RECEIPT_TOO_LARGE',
                                'message', '영수증 사진이 너무 큽니다 — 1200px 이하로 줄여 다시 올려 주세요.');
    end if;
  end if;

  if p_id is null then
    insert into public.accounting_entries
      (site, entry_date, tx_type, category, sub_item, description, amount, is_draft,
       payment_method, spender_name, created_by_role, created_by_name,
       receipt_data, receipt_filename)
    values
      (v_site, p_entry_date, v_tx, left(btrim(coalesce(p_category, '')), 80),
       left(btrim(coalesce(p_sub_item, '')), 80),
       coalesce(nullif(btrim(coalesce(p_description, '')), ''),
                case when coalesce(p_is_draft, false) then '임시저장(추후 입력)' else '' end),
       v_amt, coalesce(p_is_draft, false), left(btrim(coalesce(p_payment_method, '')), 40),
       left(btrim(coalesce(p_spender, '')), 60), v_role, v_actor,
       nullif(p_receipt_data, ''), nullif(left(btrim(coalesce(p_receipt_filename, '')), 120), ''))
    returning * into v_after;

    perform public.accounting_audit_log(v_site, v_after.id, 'INSERT', v_role, v_actor,
              v_reason, null, public.accounting_log_row(v_after));

    return jsonb_build_object('ok', true, 'role', v_role, 'id', v_after.id, 'action', 'INSERT',
                              'is_draft', v_after.is_draft,
                              'message', case when v_after.is_draft then '사진만 먼저 임시저장했습니다 — 나중에 금액·적요를 채워 주세요.'
                                              else '장부에 저장했습니다.' end);
  end if;

  select * into v_before from public.accounting_entries
   where id = p_id and site = v_site and is_deleted = false;
  if v_before.id is null then
    return jsonb_build_object('ok', false, 'status', 404, 'error', 'NOT_FOUND', 'message', '그 장부 줄을 찾지 못했습니다 — 새로고침 후 다시 시도해 주세요.');
  end if;

  update public.accounting_entries
     set entry_date       = p_entry_date,
         tx_type          = v_tx,
         category         = left(btrim(coalesce(p_category, '')), 80),
         sub_item         = left(btrim(coalesce(p_sub_item, '')), 80),
         description      = case when coalesce(p_is_draft, false) and btrim(coalesce(p_description, '')) = ''
                                 then '임시저장(추후 입력)'
                                 else left(btrim(coalesce(p_description, '')), 400) end,
         amount           = v_amt,
         is_draft         = coalesce(p_is_draft, false),
         payment_method   = left(btrim(coalesce(p_payment_method, '')), 40),
         spender_name     = left(btrim(coalesce(p_spender, '')), 60),
         receipt_data     = case when coalesce(p_receipt_data, '') <> '' then p_receipt_data
                                 when p_remove_receipt then null
                                 else receipt_data end,
         receipt_filename = case when coalesce(p_receipt_data, '') <> '' then nullif(left(btrim(coalesce(p_receipt_filename, '')), 120), '')
                                 when p_remove_receipt then null
                                 else receipt_filename end,
         updated_at       = now()
   where id = p_id and site = v_site
  returning * into v_after;

  perform public.accounting_audit_log(v_site, v_after.id, 'UPDATE', v_role, v_actor,
            coalesce(nullif(v_reason, ''), '사유 미기재'),
            public.accounting_log_row(v_before), public.accounting_log_row(v_after));

  return jsonb_build_object('ok', true, 'role', v_role, 'id', v_after.id, 'action', 'UPDATE',
                            'is_draft', v_after.is_draft,
                            'message', case when v_after.is_draft then '임시저장으로 고쳤습니다 — 금액을 채우면 정식 반영됩니다.'
                                            else '수정했습니다.' end);
end;
$$;

-- ---------------------------------------------------------------------------
-- 9) accounting_delete — 논리삭제 (마스터 전용)
-- ---------------------------------------------------------------------------
create or replace function public.accounting_delete(
  p_site         text,
  p_ledger_token text,
  p_id           uuid,
  p_reason       text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_site  text := lower(btrim(coalesce(p_site, '')));
  v_chk   jsonb;
  v_role  text;
  v_before public.accounting_entries%rowtype;
  v_after  public.accounting_entries%rowtype;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  v_chk := public.accounting_require_role(v_site, p_ledger_token, array['master']);
  if not (v_chk->>'ok')::boolean then
    return v_chk;
  end if;
  v_role := v_chk->>'role';

  if v_reason = '' then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'REASON_REQUIRED', 'message', '삭제 사유를 적어 주세요 — 이력에 남습니다.');
  end if;

  select * into v_before from public.accounting_entries
   where id = p_id and site = v_site and is_deleted = false;
  if v_before.id is null then
    return jsonb_build_object('ok', false, 'status', 404, 'error', 'NOT_FOUND', 'message', '이미 삭제됐거나 없는 장부 줄입니다.');
  end if;

  update public.accounting_entries
     set is_deleted = true, deleted_at = now(), deleted_by = v_role, updated_at = now()
   where id = p_id and site = v_site
  returning * into v_after;

  perform public.accounting_audit_log(v_site, v_after.id, 'DELETE', v_role,
            public.accounting_role_label(v_role), v_reason,
            public.accounting_log_row(v_before), public.accounting_log_row(v_after));

  return jsonb_build_object('ok', true, 'role', v_role,
                            'message', '삭제했습니다(원본과 이력은 남습니다).');
end;
$$;

-- ---------------------------------------------------------------------------
-- 10) accounting_receipt — 영수증 사진 한 장 (필요할 때만 불러옵니다)
-- ---------------------------------------------------------------------------
create or replace function public.accounting_receipt(
  p_site         text,
  p_ledger_token text,
  p_id           uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_site text := lower(btrim(coalesce(p_site, '')));
  v_role text := public.accounting_token_role(lower(btrim(coalesce(p_site, ''))), p_ledger_token);
  v_row  public.accounting_entries%rowtype;
begin
  if v_role is null then
    return jsonb_build_object('ok', false, 'status', 401, 'error', 'TOKEN');
  end if;
  select * into v_row from public.accounting_entries
   where id = p_id and site = v_site and is_deleted = false;
  if v_row.id is null then
    return jsonb_build_object('ok', false, 'status', 404, 'error', 'NOT_FOUND');
  end if;
  return jsonb_build_object('ok', true, 'data', v_row.receipt_data, 'filename', v_row.receipt_filename);
end;
$$;

-- ---------------------------------------------------------------------------
-- 11) accounting_audit_list — 변경 이력 타임라인 (마스터 전용)
-- ---------------------------------------------------------------------------
create or replace function public.accounting_audit_list(
  p_site         text,
  p_ledger_token text,
  p_limit        integer default 200
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_site text := lower(btrim(coalesce(p_site, '')));
  v_chk  jsonb;
  v_lim  integer := greatest(1, least(coalesce(p_limit, 200), 500));
  v_rows jsonb;
begin
  v_chk := public.accounting_require_role(v_site, p_ledger_token, array['master']);
  if not (v_chk->>'ok')::boolean then
    return v_chk;
  end if;

  select coalesce(jsonb_agg(row_to_json(t) order by t.created_at desc), '[]'::jsonb)
    into v_rows
    from (
      select l.id, l.entry_id, l.action, l.actor_role, l.actor_name, l.reason,
             l.before_data, l.after_data, l.created_at
        from public.accounting_audit_logs l
       where l.site = v_site
       order by l.created_at desc
       limit v_lim
    ) t;

  return jsonb_build_object('ok', true, 'role', v_chk->>'role', 'logs', v_rows);
end;
$$;

-- ---------------------------------------------------------------------------
-- 12) 실행 권한 — 화면(anon)은 아래 RPC 만 부를 수 있습니다
-- ---------------------------------------------------------------------------
grant execute on function public.accounting_login(text, text, text)                       to anon, authenticated;
grant execute on function public.accounting_session(text, text)                            to anon, authenticated;
grant execute on function public.accounting_set_passwords(text, text, text, text, text)    to anon, authenticated;
grant execute on function public.accounting_list(text, text, integer, integer, text, text) to anon, authenticated;
grant execute on function public.accounting_upsert(text, text, uuid, date, text, text, text, text, bigint, text, text, text, text, text, boolean, text, boolean) to anon, authenticated;
grant execute on function public.accounting_delete(text, text, uuid, text)                 to anon, authenticated;
grant execute on function public.accounting_receipt(text, text, uuid)                      to anon, authenticated;
grant execute on function public.accounting_audit_list(text, text, integer)                to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 13) 확인용
-- ---------------------------------------------------------------------------
-- select site, (master_hash is not null) as master_ready, fail_count, locked_until from public.accounting_config order by site;
-- select count(*) as entries from public.accounting_entries;
-- select count(*) as audit_logs from public.accounting_audit_logs;
