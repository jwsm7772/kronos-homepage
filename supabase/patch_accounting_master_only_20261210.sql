-- ============================================================================
--  장부 2차 비밀번호 — 대표자(마스터) 전용 잠금 패치  (2026-12-10)
--  파일: documents/kppgf-homepage/supabase/patch_accounting_master_only_20261210.sql
--        documents/kronos-homepage/supabase/patch_accounting_master_only_20261210.sql  (같은 내용)
--
--  무엇을 고치나
--    ① accounting_set_passwords — 2차 비밀번호 '최초 설정·변경'을 1차 관리자 역할이
--       'master'(대표자)일 때만 되도록 교체합니다.
--       사무국장·직원(staff) 1차 로그인이나 관리자 해시 없이 부르면 'DENIED' 를 돌려주고
--       아무것도 바꾸지 않습니다.
--         → '장부 2차 비밀번호 설정·변경은 대표자(마스터)만 가능합니다.'
--       장부 2차 잠금이 '마스터'여도 1차 관리자 해시(p_admin_token)를 다시 확인하므로,
--       공용 기기에 남은 마스터 장부 토큰만으로는 설정·변경을 할 수 없습니다.
--    ② accounting_login — p_admin_token 을 '선택' 인자로 바꿉니다(default null).
--       이미 2차 비밀번호가 설정된 뒤에는 2차 비밀번호만으로 들어오는
--       ?ledger=1 열람 전용 주소(1차 관리자 로그인 없음)가 그대로 동작합니다.
--       최초 설정(needs_setup)은 예전과 똑같이 1차 'master' 토큰이 있어야만 됩니다.
--       미설정 상태의 안내도 'NOT_CONFIGURED' 하나로 모읍니다.
--
--  실행
--    Supabase 대시보드(pcfthkmrmffhkmfoebep) → SQL Editor → New query →
--    이 파일 전체를 붙여넣고 RUN. 여러 번 실행해도 안전합니다(멱등).
--    ※ add_accounting_ledger_20261210.sql 이 이미 설치된 곳에서 '한 번'만 돌리면 됩니다.
--
--  설치 후 확인
--    select p.proname, pg_get_function_arguments(p.oid) as args
--      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--     where n.nspname = 'public'
--       and p.proname in ('accounting_set_passwords', 'accounting_login') order by 1;
--    → accounting_set_passwords 인자에 p_admin_token, accounting_login 인자에
--      p_admin_token ... DEFAULT NULL 이 보이면 정상입니다.
-- ============================================================================

-- 0) 사전 확인 — 장부 SQL 이 먼저 설치되어 있어야 합니다.
do $$
begin
  if to_regprocedure('public.accounting_admin_role(text)') is null
     or to_regprocedure('public.accounting_require_role(text, text, text[])') is null
     or to_regprocedure('public.accounting_pw_hash(text)') is null then
    raise exception '수입·지출 장부 SQL(add_accounting_ledger_20261210.sql)이 먼저 설치되어 있어야 합니다.';
  end if;
end
$$;

-- ===========================================================================
-- 1) accounting_login — p_admin_token 선택 인자(default null) + 미설정 안내 통일
-- ===========================================================================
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

-- ===========================================================================
-- 2) accounting_set_passwords — 대표자(마스터) 전용
--    예전 4인자 함수를 지우고 같은 이름의 5인자(기본값) 함수로 교체합니다.
-- ===========================================================================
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

-- ===========================================================================
-- 3) 실행 권한 — 화면(anon)이 부를 수 있게 다시 부여합니다(함수를 새로 만들면 권한이 초기화됩니다).
-- ===========================================================================
grant execute on function public.accounting_login(text, text, text)                      to anon, authenticated;
grant execute on function public.accounting_set_passwords(text, text, text, text, text)    to anon, authenticated;
