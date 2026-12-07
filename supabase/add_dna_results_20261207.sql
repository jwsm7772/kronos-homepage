-- ============================================================================
--  2026-12-07 · 파크골프 DNA 테스트 결과 저장 (회원별 최신 1건) · 마이페이지 연동
--  ★ 2026-12-07 운영 DB(프로젝트 pcfthkmrmffhkmfoebep · main)에 적용했습니다.
-- ----------------------------------------------------------------------------
--  실행 위치 : Supabase 대시보드 → SQL Editor → New query → 전체 붙여넣기 → RUN
--  실행 순서 : security_hardening_20261202.sql 까지 실행한 뒤 한 번 실행
--  데이터    : 새 테이블 1개만 만들고 기존 회원·접수 데이터는 건드리지 않습니다.
--              다시 실행해도 결과가 같습니다(if not exists · create or replace).
--
--  무엇을 저장하나
--    · 로그인한 회원이 18문항 DNA 테스트를 마치면 결과를 회원 휴대폰 번호 기준
--      최신 1건으로 저장합니다. 다시 테스트하면 새 결과로 덮어씁니다.
--    · 저장 항목: MBTI 4글자, 대표 역할(top_code), 보조 역할(second_code),
--      역할별 점수(ranked), 4축 비율(gauges), 18문항 응답(answers), 검사 시각(tested_at)
--
--  보안 (기존 회원 인증 방식 그대로)
--    · 테이블은 RLS 를 켜고 anon/authenticated 의 직접 접근 권한을 회수합니다.
--    · 읽기·쓰기는 아래 두 RPC 로만 가능하며, 두 함수 모두
--      kronos_member_by_secret() 으로 본인(세션 토큰 kms_… 또는 비밀번호)을 확인한
--      뒤에만 그 회원의 행을 다룹니다. → 남의 결과를 조회·덮어쓰기 불가
--    · 회원 탈퇴(개인정보 파기) 시 DNA 결과도 함께 삭제하는 트리거를 답니다.
--
--  프론트 연결 (documents/kronos-homepage/index.html)
--    · 테스트 완료 → kronos_dna_save 자동 저장
--    · 마이페이지 '🧬 나의 파크골프 DNA' 카드 → kronos_dna_get
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) 결과 테이블
-- ---------------------------------------------------------------------------
create table if not exists public.kronos_dna_results (
  member_phone text primary key,                       -- kronos_members.phone (숫자만)
  mbti         text not null default '',               -- 예: ENTJ
  top_code     text not null default '',               -- PRO / INS / REF / DIR / PAR / GAL
  second_code  text not null default '',               -- 보조 역할
  ranked       jsonb not null default '[]'::jsonb,     -- [{"code":"PRO","score":26}, …6개]
  gauges       jsonb not null default '[]'::jsonb,     -- [{"key":"EI","letter":"E","lPct":61}, …4개]
  answers      jsonb not null default '[]'::jsonb,     -- [0,2,1,…] 18개 (문항별 고른 번호)
  result_ver   integer not null default 1,             -- 계산 규칙 버전 (나중에 문항이 바뀌면 올림)
  tested_at    timestamptz not null default now(),     -- 회원이 검사를 마친 시각
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

comment on table public.kronos_dna_results is
  '크로노스 파크골프 DNA 테스트 — 회원별 최신 결과 1건 (RPC 로만 접근)';
comment on column public.kronos_dna_results.tested_at is
  '검사 완료 시각 (상장 발급일과 마이페이지 검사일 표시에 사용)';

-- 회원 탈퇴 시 삭제를 빠르게 하기 위한 보조 인덱스 (PK 로 충분하지만 명시)
create index if not exists kronos_dna_results_tested_idx
  on public.kronos_dna_results (tested_at desc);

alter table public.kronos_dna_results enable row level security;
revoke all on public.kronos_dna_results from anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2) 저장 RPC — 본인 확인 후 최신 결과 1건 upsert
-- ---------------------------------------------------------------------------
create or replace function public.kronos_dna_save(
  p_phone text, p_secret text, p_result jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_phone    text := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  v_member   public.kronos_members;
  v_mbti     text := upper(btrim(coalesce(p_result->>'mbti', '')));
  v_top      text := upper(btrim(coalesce(p_result->>'topCode', '')));
  v_second   text := upper(btrim(coalesce(p_result->>'secondCode', '')));
  v_ranked   jsonb := coalesce(p_result->'ranked', '[]'::jsonb);
  v_gauges   jsonb := coalesce(p_result->'gauges', '[]'::jsonb);
  v_answers  jsonb := coalesce(p_result->'answers', '[]'::jsonb);
  v_tested   timestamptz;
begin
  -- (1) 로그인한 본인인지 확인 (세션 토큰 kms_… 또는 비밀번호)
  if v_phone = '' or coalesce(p_secret, '') = '' then
    return jsonb_build_object('ok', false, 'error', 'AUTH');
  end if;
  v_member := public.kronos_member_by_secret(v_phone, p_secret);
  if v_member.phone is null or coalesce(v_member.withdrawn_at, null) is not null then
    return jsonb_build_object('ok', false, 'error', 'AUTH');
  end if;

  -- (2) 들어온 결과 검사 — 화면이 보낸 값을 그대로 믿지 않습니다
  if p_result is null or jsonb_typeof(p_result) <> 'object'
     or length(p_result::text) > 8000 then
    return jsonb_build_object('ok', false, 'error', 'INVALID');
  end if;

  if v_mbti !~ '^[EI][SN][TF][JP]$' then
    return jsonb_build_object('ok', false, 'error', 'INVALID');
  end if;

  if v_top not in ('PRO', 'INS', 'REF', 'DIR', 'PAR', 'GAL') then
    return jsonb_build_object('ok', false, 'error', 'INVALID');
  end if;

  if jsonb_typeof(v_ranked) <> 'array' or jsonb_array_length(v_ranked) <> 6 then
    return jsonb_build_object('ok', false, 'error', 'INVALID');
  end if;
  if exists (
    select 1 from jsonb_array_elements(v_ranked) e
     where coalesce(e->>'code', '') not in ('PRO', 'INS', 'REF', 'DIR', 'PAR', 'GAL')
        or jsonb_typeof(e->'score') <> 'number'
        or (e->>'score')::numeric < 0
        or (e->>'score')::numeric > 200
  ) then
    return jsonb_build_object('ok', false, 'error', 'INVALID');
  end if;
  if (select count(distinct e->>'code') from jsonb_array_elements(v_ranked) e) <> 6 then
    return jsonb_build_object('ok', false, 'error', 'INVALID');
  end if;
  -- 대표·보조 역할은 순위표 1·2위와 같아야 합니다
  if v_top <> (v_ranked->0->>'code')
     or v_second <> coalesce(v_ranked->1->>'code', '') then
    return jsonb_build_object('ok', false, 'error', 'INVALID');
  end if;

  if jsonb_typeof(v_gauges) <> 'array' or jsonb_array_length(v_gauges) <> 4 then
    return jsonb_build_object('ok', false, 'error', 'INVALID');
  end if;
  if exists (
    select 1 from jsonb_array_elements(v_gauges) e
     where coalesce(e->>'key', '') not in ('EI', 'SN', 'TF', 'JP')
        or coalesce(e->>'letter', '') not in ('E', 'I', 'S', 'N', 'T', 'F', 'J', 'P')
        or jsonb_typeof(e->'lPct') <> 'number'
        or (e->>'lPct')::numeric < 0
        or (e->>'lPct')::numeric > 100
  ) then
    return jsonb_build_object('ok', false, 'error', 'INVALID');
  end if;
  if (select count(distinct e->>'key') from jsonb_array_elements(v_gauges) e) <> 4 then
    return jsonb_build_object('ok', false, 'error', 'INVALID');
  end if;

  if jsonb_typeof(v_answers) <> 'array' or jsonb_array_length(v_answers) <> 18 then
    return jsonb_build_object('ok', false, 'error', 'INVALID');
  end if;
  if exists (
    select 1 from jsonb_array_elements(v_answers) e
     where jsonb_typeof(e) <> 'number'
        or (e#>>'{}')::numeric < 0
        or (e#>>'{}')::numeric > 3
        or (e#>>'{}')::numeric <> trunc((e#>>'{}')::numeric)
  ) then
    return jsonb_build_object('ok', false, 'error', 'INVALID');
  end if;

  -- (3) 검사 시각 — 보낸 값이 정상 범위면 쓰고, 아니면 지금 시각
  begin
    v_tested := nullif(btrim(coalesce(p_result->>'testedAt', '')), '')::timestamptz;
  exception when others then
    v_tested := null;
  end;
  if v_tested is null
     or v_tested > now() + interval '1 day'
     or v_tested < now() - interval '10 years' then
    v_tested := now();
  end if;

  -- (4) 저장 (회원별 최신 1건)
  insert into public.kronos_dna_results
    (member_phone, mbti, top_code, second_code, ranked, gauges, answers,
     result_ver, tested_at, created_at, updated_at)
  values
    (v_phone, v_mbti, v_top, v_second, v_ranked, v_gauges, v_answers,
     1, v_tested, now(), now())
  on conflict (member_phone) do update
    set mbti        = excluded.mbti,
        top_code    = excluded.top_code,
        second_code = excluded.second_code,
        ranked      = excluded.ranked,
        gauges      = excluded.gauges,
        answers     = excluded.answers,
        result_ver  = excluded.result_ver,
        tested_at   = excluded.tested_at,
        updated_at  = now();

  return jsonb_build_object(
    'ok', true,
    'mbti', v_mbti,
    'top_code', v_top,
    'tested_at', v_tested
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 3) 조회 RPC — 본인 결과만 돌려줍니다(없으면 result = null)
-- ---------------------------------------------------------------------------
create or replace function public.kronos_dna_get(p_phone text, p_secret text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_phone  text := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  v_member public.kronos_members;
  v_row    public.kronos_dna_results;
begin
  if v_phone = '' or coalesce(p_secret, '') = '' then
    return jsonb_build_object('ok', false, 'error', 'AUTH');
  end if;
  v_member := public.kronos_member_by_secret(v_phone, p_secret);
  if v_member.phone is null or coalesce(v_member.withdrawn_at, null) is not null then
    return jsonb_build_object('ok', false, 'error', 'AUTH');
  end if;

  select * into v_row from public.kronos_dna_results where member_phone = v_phone;
  if v_row.member_phone is null then
    return jsonb_build_object('ok', true, 'result', null);
  end if;

  return jsonb_build_object(
    'ok', true,
    'result', jsonb_build_object(
      'v', v_row.result_ver,
      'mbti', v_row.mbti,
      'topCode', v_row.top_code,
      'secondCode', v_row.second_code,
      'ranked', v_row.ranked,
      'gauges', v_row.gauges,
      'answers', v_row.answers,
      'testedAt', v_row.tested_at
    )
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 4) 권한 — 화면(anon 키)은 RPC 두 개만 실행할 수 있습니다
-- ---------------------------------------------------------------------------
grant execute on function public.kronos_dna_save(text, text, jsonb) to anon, authenticated;
grant execute on function public.kronos_dna_get(text, text)         to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5) 회원 탈퇴 시 DNA 결과도 삭제 (개인정보 파기)
--    · kronos_member_withdraw 는 휴대폰 번호를 'W…' 로 바꾸고 withdrawn_at 을 남깁니다.
--      번호가 바뀌거나 탈퇴 표시가 생기면 그 회원의 DNA 행을 지웁니다.
--    · 기존 탈퇴 함수 본문은 건드리지 않습니다.
-- ---------------------------------------------------------------------------
create or replace function public.kronos_dna_forget_member()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.withdrawn_at is not null
     or new.phone is distinct from old.phone then
    delete from public.kronos_dna_results
     where member_phone in (old.phone, new.phone);
  end if;
  return new;
end;
$$;

drop trigger if exists kronos_dna_forget_member_trg on public.kronos_members;
create trigger kronos_dna_forget_member_trg
  after update of phone, withdrawn_at on public.kronos_members
  for each row execute function public.kronos_dna_forget_member();

-- ---------------------------------------------------------------------------
-- 6) PostgREST 스키마 캐시 새로고침 (새 함수가 바로 REST 로 노출되게)
-- ---------------------------------------------------------------------------
notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------------
-- 7) 확인용 (실행 후 눈으로 확인)
-- ---------------------------------------------------------------------------
-- select count(*) as dna_rows from public.kronos_dna_results;
-- select p.proname, pg_get_function_arguments(p.oid) as args
--   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--  where n.nspname = 'public' and p.proname like 'kronos_dna_%';
