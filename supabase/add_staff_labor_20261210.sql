-- ============================================================================
--  KPPGF(연맹) · KRONOS(크로노스) — 스태프 전자근로계약 · 출퇴근 스캔 · 정산 · 증빙 보관
--  파일: documents/kppgf-homepage/supabase/add_staff_labor_20261210.sql
--        documents/kronos-homepage/supabase/add_staff_labor_20261210.sql  (같은 내용)
--  Supabase 대시보드 → SQL Editor → New query → 아래 전체를 붙여넣고 RUN
--  프로젝트: https://pcfthkmrmffhkmfoebep.supabase.co
--
--  · 이 파일 하나로 끝납니다. 여러 번 실행해도 안전합니다(기존 데이터는 건드리지 않습니다).
--  · 두 사이트가 같은 DB 를 쓰므로 site 컬럼('kppgf' | 'kronos')으로 완전히 나눕니다.
--    연맹 행사는 크로노스 화면에 보이지 않고, 그 반대도 같습니다.
--  · 먼저 supabase/add_admin_sms_logs.sql 이 설치돼 있어야 합니다(급여명세서 문자 이력 연결).
--    없으면 이 파일이 admin_sms_logs 를 직접 만들지 않고, 문자 이력 연동만 건너뜁니다.
--
--  만드는 것
--    1) staff_events           — 대회·행사 1건(사업주/지급처 갑 · 근무기간 · 기본 직군·시급/일당)
--    2) staff_contracts        — 1일 일용직 전자근로계약서(손가락 서명 · 계좌 · 고용보험 동의)
--                                unique(event_id, worker_phone) → 같은 사람이 다시 쓰면 갱신
--    3) staff_attendance       — 계약자 1명 × 근무일 1행(출근/퇴근 시각 · 관리자 보정 사유·보정자)
--    4) staff_pay_sms_logs     — 급여명세서 문자 발송 증빙(발송 일시·수신자·전문·방식·역할)
--    + admin_sms_logs 확장      — sms_payload(수신자별 개인화 문구) · ref_id(행사 id)
--                                → 사업자등록 후 유료 문자 API(알리고/솔라피) 일괄 발송 대비
--    + RPC
--        공개 QR(익명 허용) : staff_event_public · staff_contract_submit · staff_checkin_scan
--        관리자(마스터·직원): staff_event_list · staff_event_upsert · staff_event_delete ·
--                             staff_contract_list · staff_contract_get · staff_attendance_list ·
--                             staff_attendance_adjust · staff_payroll_sms_log ·
--                             staff_payroll_sms_list · staff_log_pay_sms · staff_evidence_search
--
--  안전장치
--    · 네 표 모두 RLS 활성 + revoke all from anon, authenticated → 허용 정책 없음.
--      SECURITY DEFINER RPC 로만 접근합니다.
--    · 공개 QR RPC 세 개는 해당 event_id 범위만 다루고, 다른 스태프의 개인정보(주민번호·계좌)를
--      돌려주지 않습니다. 계약서 제출·출퇴근은 휴대폰 번호로 본인 계약만 찾습니다.
--    · 행사 삭제는 논리삭제(status='deleted')만 — 근로 증빙(계약·출퇴근·문자 이력)은 지우지 않습니다.
--      (노동청 감사 대비: 삭제해도 서명 계약서·출퇴근·급여명세서 발송 기록이 남습니다)
--    · 관리자 판정은 기존 kronos_admin_role / kppgf_admin_role 에 위임합니다(새 비밀번호 없음).
--
--  실행 후 확인
--    select site, count(*) from public.staff_events group by site;
--    select routine_name from information_schema.routines
--     where routine_schema = 'public' and routine_name like 'staff\_%' order by 1;
-- ============================================================================

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- 0) 관리자 판정 — 기존 사이트 관리자 역할 함수에 위임 ('master' | 'staff' | null)
--    p_admin_token 에는 화면이 보내는 현재 관리자 세션 해시가 들어옵니다.
-- ---------------------------------------------------------------------------
create or replace function public.staff_admin_role(p_admin_token text)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_token text := btrim(coalesce(p_admin_token, ''));
  v_role  text;
begin
  if v_token = '' or length(v_token) > 200 then
    return null;
  end if;

  if to_regprocedure('public.kronos_admin_role(text)') is not null then
    begin
      v_role := public.kronos_admin_role(v_token);
      if v_role is not null then
        return v_role;
      end if;
    exception when others then
      null;
    end;
  end if;

  if to_regprocedure('public.kppgf_admin_role(text)') is not null then
    begin
      return public.kppgf_admin_role(v_token);
    exception when others then
      null;
    end;
  end if;

  return null;
end;
$$;

revoke all on function public.staff_admin_role(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 1) 행사(대회) — 사업주/지급처(갑) · 근무기간 · 기본 직군·근무시간·일당
-- ---------------------------------------------------------------------------
create table if not exists public.staff_events (
  id               uuid primary key default gen_random_uuid(),
  site             text not null check (site in ('kppgf','kronos')),
  title            text not null default '',
  host_name        text not null default '',
  host_rep         text not null default '',
  work_start_date  date,
  work_end_date    date,
  default_role     text not null default '',
  default_hours    text not null default '',
  default_wage     bigint not null default 0 check (default_wage >= 0),
  status           text not null default 'open' check (status in ('open','closed','deleted')),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create index if not exists staff_events_site_time_idx
  on public.staff_events (site, created_at desc);

alter table public.staff_events enable row level security;
revoke all on public.staff_events from anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2) 전자근로계약서 — 1일 일용직(스태프 1명 × 행사 1건)
--    · signature_data = 손가락 서명 캔버스 PNG(Data URL)
--    · 같은 행사에 같은 휴대폰 번호로 다시 제출하면 새 행을 만들지 않고 갱신합니다.
-- ---------------------------------------------------------------------------
create table if not exists public.staff_contracts (
  id              uuid primary key default gen_random_uuid(),
  site            text not null check (site in ('kppgf','kronos')),
  event_id        uuid not null references public.staff_events(id) on delete cascade,
  contract_no     text not null default '',
  worker_name     text not null default '',
  worker_phone    text not null default '',
  worker_id_no    text not null default '',
  bank_name       text not null default '',
  account_number  text not null default '',
  role_type       text not null default '',
  agreed_wage     bigint not null default 0 check (agreed_wage >= 0),
  work_hours      text not null default '',
  signature_data  text not null default '',
  agree_payroll_sms boolean not null default true,
  signed_at       timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint staff_contracts_phone_uq unique (event_id, worker_phone)
);

create index if not exists staff_contracts_event_idx
  on public.staff_contracts (event_id, worker_name);
create index if not exists staff_contracts_phone_idx
  on public.staff_contracts (site, worker_phone);

alter table public.staff_contracts enable row level security;
revoke all on public.staff_contracts from anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3) 출퇴근 — 계약자 1명 × 근무일 1행
--    status: present(정상) · adjusted(관리자 보정) · absent(결근/불참)
--    adjusted_by / adjust_reason: 누가 어떤 사유로 고쳤는지 그대로 남깁니다.
-- ---------------------------------------------------------------------------
create table if not exists public.staff_attendance (
  id            uuid primary key default gen_random_uuid(),
  site          text not null check (site in ('kppgf','kronos')),
  event_id      uuid not null references public.staff_events(id) on delete cascade,
  contract_id   uuid not null references public.staff_contracts(id) on delete cascade,
  work_date     date not null,
  check_in_at   timestamptz,
  check_out_at  timestamptz,
  status        text not null default 'present' check (status in ('present','adjusted','absent')),
  adjusted_by   text not null default '',
  adjust_reason text not null default '',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint staff_attendance_day_uq unique (contract_id, work_date)
);

create index if not exists staff_attendance_event_day_idx
  on public.staff_attendance (event_id, work_date);

alter table public.staff_attendance enable row level security;
revoke all on public.staff_attendance from anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4) 급여명세서 문자 발송 증빙 — 수신자 1명 × 발송 1건
-- ---------------------------------------------------------------------------
create table if not exists public.staff_pay_sms_logs (
  id           uuid primary key default gen_random_uuid(),
  site         text not null check (site in ('kppgf','kronos')),
  event_id     uuid references public.staff_events(id) on delete cascade,
  contract_id  uuid references public.staff_contracts(id) on delete cascade,
  worker_name  text not null default '',
  worker_phone text not null default '',
  sent_at      timestamptz not null default now(),
  send_method  text not null default 'device_sms'
               check (send_method in ('device_sms','manual_copy','api_sent','api_pending')),
  message_body text not null default '',
  actor_role   text not null default '',
  created_at   timestamptz not null default now()
);

create index if not exists staff_pay_sms_logs_site_time_idx
  on public.staff_pay_sms_logs (site, sent_at desc);
create index if not exists staff_pay_sms_logs_contract_idx
  on public.staff_pay_sms_logs (contract_id, sent_at desc);
create index if not exists staff_pay_sms_logs_phone_idx
  on public.staff_pay_sms_logs (site, worker_phone);

alter table public.staff_pay_sms_logs enable row level security;
revoke all on public.staff_pay_sms_logs from anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5) 기존 문자 이력 표 확장 — 사업자등록 후 유료 API 일괄 발송 대비
--    sms_payload: [{name, phone, message, wage, days, net, event_id, contract_id}] (수신자별 전문)
--    ref_id     : 스태프 행사 id (급여명세서 이력만 골라 보기)
-- ---------------------------------------------------------------------------
do $$
begin
  if to_regclass('public.admin_sms_logs') is not null then
    alter table public.admin_sms_logs add column if not exists sms_payload jsonb not null default '[]'::jsonb;
    alter table public.admin_sms_logs add column if not exists ref_id text not null default '';
    execute 'create index if not exists admin_sms_logs_ref_idx on public.admin_sms_logs (ref_id)';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6) 공통 헬퍼
-- ---------------------------------------------------------------------------

-- 6-1) 휴대폰 번호 정리(숫자만) · 검사
create or replace function public.staff_phone(p text)
returns text
language sql
immutable
as $$
  select regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g');
$$;

-- 6-2) 행사 한 줄 → JSON (공개용: 사업주·기간·기본값만, 계약자 정보 없음)
create or replace function public.staff_event_public_json(e public.staff_events)
returns jsonb
language sql
stable
as $$
  select jsonb_build_object(
    'id', e.id,
    'site', e.site,
    'title', e.title,
    'host_name', e.host_name,
    'host_rep', e.host_rep,
    'work_start_date', e.work_start_date,
    'work_end_date', e.work_end_date,
    'default_role', e.default_role,
    'default_hours', e.default_hours,
    'default_wage', e.default_wage,
    'status', e.status
  );
$$;

-- 6-3) 계약서 한 줄 → JSON (서명 원본은 빼고, 있는지 여부만)
create or replace function public.staff_contract_json(c public.staff_contracts)
returns jsonb
language sql
stable
as $$
  select jsonb_build_object(
    'id', c.id,
    'site', c.site,
    'event_id', c.event_id,
    'contract_no', c.contract_no,
    'worker_name', c.worker_name,
    'worker_phone', c.worker_phone,
    'worker_id_no', c.worker_id_no,
    'bank_name', c.bank_name,
    'account_number', c.account_number,
    'role_type', c.role_type,
    'agreed_wage', c.agreed_wage,
    'work_hours', c.work_hours,
    'has_signature', (coalesce(c.signature_data, '') <> ''),
    'agree_payroll_sms', c.agree_payroll_sms,
    'signed_at', c.signed_at,
    'created_at', c.created_at,
    'updated_at', c.updated_at
  );
$$;

-- 6-4) 발송 이력 한 줄 → JSON
create or replace function public.staff_pay_sms_json(l public.staff_pay_sms_logs)
returns jsonb
language sql
stable
as $$
  select jsonb_build_object(
    'id', l.id,
    'site', l.site,
    'event_id', l.event_id,
    'contract_id', l.contract_id,
    'worker_name', l.worker_name,
    'worker_phone', l.worker_phone,
    'sent_at', l.sent_at,
    'send_method', l.send_method,
    'message_body', l.message_body,
    'actor_role', l.actor_role
  );
$$;

-- 6-5) 감사로그 — 보안 패치가 설치돼 있을 때만 남깁니다(없으면 조용히 건너뜀)
create or replace function public.staff_audit(p_role text, p_action text, p_target text, p_detail jsonb)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if to_regprocedure('public.kronos_audit(text,text,text,jsonb,boolean)') is not null then
    begin
      perform public.kronos_audit(p_role, p_action, p_target, p_detail, true);
    exception when others then
      null;
    end;
  end if;
end;
$$;

revoke all on function public.staff_phone(text)                             from public, anon, authenticated;
revoke all on function public.staff_event_public_json(public.staff_events) from public, anon, authenticated;
revoke all on function public.staff_contract_json(public.staff_contracts)  from public, anon, authenticated;
revoke all on function public.staff_pay_sms_json(public.staff_pay_sms_logs) from public, anon, authenticated;
revoke all on function public.staff_audit(text, text, text, jsonb)         from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 7) 공개 QR RPC — 스태프 휴대폰(익명)이 직접 호출합니다
-- ---------------------------------------------------------------------------

-- 7-1) 행사 기본 정보(계약서·출퇴근 화면 첫 화면)
create or replace function public.staff_event_public(
  p_site     text,
  p_event_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_site  text := lower(btrim(coalesce(p_site, '')));
  v_event public.staff_events;
begin
  if v_site not in ('kppgf','kronos') then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'INVALID_SITE');
  end if;
  if p_event_id is null then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'NO_EVENT');
  end if;

  select * into v_event
    from public.staff_events
   where id = p_event_id and site = v_site;

  if not found then
    return jsonb_build_object('ok', false, 'status', 404, 'error', 'NO_EVENT',
                              'message', '이 QR 은 만료되었거나 주소가 잘못되었습니다. 본부석에 알려 주세요.');
  end if;
  if v_event.status = 'deleted' then
    return jsonb_build_object('ok', false, 'status', 404, 'error', 'NO_EVENT',
                              'message', '이 QR 은 만료되었거나 주소가 잘못되었습니다. 본부석에 알려 주세요.');
  end if;

  return jsonb_build_object('ok', true, 'event', public.staff_event_public_json(v_event));
end;
$$;

-- 7-2) 전자근로계약서 제출(손가락 서명 포함)
create or replace function public.staff_contract_submit(
  p_site       text,
  p_event_id   uuid,
  p_name       text,
  p_phone      text,
  p_id_no      text,
  p_bank       text,
  p_account    text,
  p_role       text,
  p_wage       bigint,
  p_hours      text,
  p_signature  text,
  p_agree      boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_site  text := lower(btrim(coalesce(p_site, '')));
  v_name  text := left(btrim(coalesce(p_name, '')), 40);
  v_phone text := public.staff_phone(p_phone);
  v_id_no text := left(btrim(coalesce(p_id_no, '')), 20);
  v_bank  text := left(btrim(coalesce(p_bank, '')), 40);
  v_acct  text := left(regexp_replace(coalesce(p_account, ''), '[^0-9-]', '', 'g'), 30);
  v_role  text := left(btrim(coalesce(p_role, '')), 60);
  v_hours text := left(btrim(coalesce(p_hours, '')), 120);
  v_sig   text := coalesce(p_signature, '');
  v_event public.staff_events;
  v_id    uuid;
  v_no    text;
  v_signed timestamptz := now();
  v_count int;
  v_old   public.staff_contracts;
  v_action text := 'INSERT';
begin
  if v_site not in ('kppgf','kronos') then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'INVALID_SITE');
  end if;
  select * into v_event from public.staff_events where id = p_event_id and site = v_site;
  if not found or v_event.status <> 'open' then
    return jsonb_build_object('ok', false, 'status', 404, 'error', 'NO_EVENT',
                              'message', '지금은 계약서를 작성할 수 없는 행사입니다. 본부석에 알려 주세요.');
  end if;

  if v_name = '' or length(v_name) < 1 then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'NO_NAME',
                              'message', '성명을 입력해 주세요.');
  end if;
  if v_phone !~ '^01[016789][0-9]{7,8}$' then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'BAD_PHONE',
                              'message', '휴대폰 번호를 정확히 입력해 주세요 (예: 010-1234-5678).');
  end if;
  if length(v_sig) < 200 then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'NO_SIGNATURE',
                              'message', '아래 서명 칸에 손가락으로 서명해 주세요.');
  end if;
  if length(v_sig) > 500000 then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'SIGNATURE_TOO_BIG',
                              'message', '서명 이미지가 너무 큽니다 — 다시 서명해 주세요.');
  end if;
  if coalesce(p_wage, 0) < 0 or coalesce(p_wage, 0) > 2000000 then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'BAD_WAGE',
                              'message', '일당을 확인해 주세요.');
  end if;

  select count(*) into v_count from public.staff_contracts where event_id = v_event.id;
  if v_count >= 500 then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'TOO_MANY',
                              'message', '이 행사의 계약서가 너무 많습니다 — 본부석에 알려 주세요.');
  end if;

  select * into v_old from public.staff_contracts
   where event_id = v_event.id and worker_phone = v_phone;

  if found then
    v_action := 'UPDATE';
    update public.staff_contracts
       set worker_name = v_name,
           worker_id_no = v_id_no,
           bank_name = v_bank,
           account_number = v_acct,
           role_type = case when v_role = '' then role_type else v_role end,
           agreed_wage = coalesce(nullif(coalesce(p_wage, 0), 0), agreed_wage),
           work_hours = case when v_hours = '' then work_hours else v_hours end,
           signature_data = v_sig,
           agree_payroll_sms = coalesce(p_agree, true),
           signed_at = v_signed,
           updated_at = now()
     where id = v_old.id
     returning id, contract_no into v_id, v_no;
    if coalesce(v_no, '') = '' then
      v_no := v_event.site || '-' || to_char(v_event.work_start_date, 'YYYYMMDD') || '-' ||
              upper(substr(replace(v_id::text, '-', ''), 1, 6));
      update public.staff_contracts set contract_no = v_no where id = v_id;
    end if;
  else
    insert into public.staff_contracts
      (site, event_id, worker_name, worker_phone, worker_id_no, bank_name, account_number,
       role_type, agreed_wage, work_hours, signature_data, agree_payroll_sms, signed_at)
    values
      (v_site, v_event.id, v_name, v_phone, v_id_no, v_bank, v_acct,
       v_role, coalesce(p_wage, 0), v_hours, v_sig, coalesce(p_agree, true), v_signed)
    returning id into v_id;

    v_no := v_event.site || '-' || to_char(v_event.work_start_date, 'YYYYMMDD') || '-' ||
            upper(substr(replace(v_id::text, '-', ''), 1, 6));
    update public.staff_contracts set contract_no = v_no where id = v_id;
  end if;

  perform public.staff_audit('anon', 'staff.contract.' || lower(v_action), v_event.site || ':' || v_event.id::text,
    jsonb_build_object('contract_id', v_id, 'name', v_name, 'phone_tail', right(v_phone, 4), 'role', v_role));

  return jsonb_build_object(
    'ok', true,
    'action', v_action,
    'contract_id', v_id,
    'contract_no', v_no,
    'signed_at', v_signed,
    'worker_name', v_name,
    'role_type', v_role,
    'agreed_wage', coalesce(p_wage, 0),
    'work_hours', v_hours,
    'event', public.staff_event_public_json(v_event)
  );
end;
$$;

-- 7-3) 출퇴근 스캔 — 휴대폰 번호로 본인 계약서를 찾아 출근/퇴근 시각을 기록
--      p_mode: 'in' | 'out' (비우면 자동: 출근 기록이 없으면 출근, 있으면 퇴근)
create or replace function public.staff_checkin_scan(
  p_site     text,
  p_event_id uuid,
  p_phone    text,
  p_name     text,
  p_mode     text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_site   text := lower(btrim(coalesce(p_site, '')));
  v_phone  text := public.staff_phone(p_phone);
  v_name   text := btrim(coalesce(p_name, ''));
  v_mode   text := lower(btrim(coalesce(p_mode, '')));
  v_event  public.staff_events;
  v_ct     public.staff_contracts;
  v_row    public.staff_attendance;
  v_day    date := (now() at time zone 'Asia/Seoul')::date;
  v_now    timestamptz := now();
  v_count  int;
  v_mask   text;
  v_had_in boolean := false;
begin
  if v_site not in ('kppgf','kronos') then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'INVALID_SITE');
  end if;
  select * into v_event from public.staff_events where id = p_event_id and site = v_site;
  if not found or v_event.status = 'deleted' then
    return jsonb_build_object('ok', false, 'status', 404, 'error', 'NO_EVENT',
                              'message', '이 QR 은 만료되었거나 주소가 잘못되었습니다. 본부석에 알려 주세요.');
  end if;
  if v_phone !~ '^01[016789][0-9]{7,8}$' then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'BAD_PHONE',
                              'message', '휴대폰 번호를 정확히 입력해 주세요 (예: 010-1234-5678).');
  end if;

  select * into v_ct from public.staff_contracts
   where event_id = v_event.id and worker_phone = v_phone;
  if not found then
    return jsonb_build_object('ok', false, 'status', 404, 'error', 'NO_CONTRACT',
                              'message', '먼저 전자근로계약서를 작성해 주세요. (같은 QR 의 계약서 화면)');
  end if;

  if v_name <> '' and v_name <> v_ct.worker_name then
    v_mask := case when length(v_ct.worker_name) <= 1 then v_ct.worker_name
                   else left(v_ct.worker_name, 1) || repeat('*', greatest(1, length(v_ct.worker_name) - 1))
              end;
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'NAME_MISMATCH',
                              'message', '계약서의 성명(' || v_mask || ')과 입력한 이름이 다릅니다. 계약서와 똑같이 적어 주세요.');
  end if;

  if v_mode not in ('in','out') then
    select * into v_row from public.staff_attendance
     where contract_id = v_ct.id and work_date = v_day;
    v_had_in := found and v_row.check_in_at is not null;
    if not v_had_in then
      v_mode := 'in';
    else
      v_mode := 'out';
    end if;
  else
    select * into v_row from public.staff_attendance
     where contract_id = v_ct.id and work_date = v_day;
    v_had_in := found and v_row.check_in_at is not null;
  end if;

  if v_mode = 'in' then
    insert into public.staff_attendance as a (site, event_id, contract_id, work_date, check_in_at, status)
    values (v_site, v_event.id, v_ct.id, v_day, v_now, 'present')
    on conflict (contract_id, work_date) do update
      set check_in_at = coalesce(a.check_in_at, excluded.check_in_at),
          updated_at  = now()
    returning * into v_row;

    select count(*) into v_count from public.staff_attendance
     where event_id = v_event.id and work_date = v_day and check_in_at is not null;

    return jsonb_build_object(
      'ok', true, 'mode', 'in', 'already', v_had_in,
      'work_date', v_day, 'check_in_at', v_row.check_in_at, 'check_out_at', v_row.check_out_at,
      'status', v_row.status, 'worker_name', v_ct.worker_name, 'checked_today', v_count,
      'message', '출근 ' || to_char(v_row.check_in_at at time zone 'Asia/Seoul', 'HH24:MI') || ' 기록했습니다. 오늘도 안전하게!'
    );
  end if;

  insert into public.staff_attendance as a (site, event_id, contract_id, work_date, check_out_at, status)
  values (v_site, v_event.id, v_ct.id, v_day, v_now, 'present')
  on conflict (contract_id, work_date) do update
    set check_out_at = excluded.check_out_at,
        updated_at   = now()
  returning * into v_row;

  return jsonb_build_object(
    'ok', true, 'mode', 'out', 'already', false,
    'work_date', v_day, 'check_in_at', v_row.check_in_at, 'check_out_at', v_row.check_out_at,
    'status', v_row.status, 'worker_name', v_ct.worker_name,
    'minutes', case when v_row.check_in_at is null then null
                    else greatest(0, floor(extract(epoch from (v_row.check_out_at - v_row.check_in_at)) / 60))::int
               end,
    'message', '퇴근 ' || to_char(v_row.check_out_at at time zone 'Asia/Seoul', 'HH24:MI') || ' 기록했습니다. 수고하셨습니다.'
  );
end;
$$;

-- 7-4) 내 오늘 기록 보기 — 출퇴근 화면을 열었을 때 이미 찍은 시각을 보여 줍니다(기록은 하지 않음)
create or replace function public.staff_checkin_status(
  p_site     text,
  p_event_id uuid,
  p_phone    text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_site  text := lower(btrim(coalesce(p_site, '')));
  v_phone text := public.staff_phone(p_phone);
  v_ct    public.staff_contracts;
  v_row   public.staff_attendance;
  v_day   date := (now() at time zone 'Asia/Seoul')::date;
begin
  if v_site not in ('kppgf','kronos') then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'INVALID_SITE');
  end if;
  if v_phone !~ '^01[016789][0-9]{7,8}$' or p_event_id is null then
    return jsonb_build_object('ok', true, 'record', null);
  end if;

  select * into v_ct from public.staff_contracts
   where site = v_site and event_id = p_event_id and worker_phone = v_phone;
  if not found then
    return jsonb_build_object('ok', true, 'record', null);
  end if;

  select * into v_row from public.staff_attendance
   where contract_id = v_ct.id and work_date = v_day;

  return jsonb_build_object('ok', true,
    'record', case when v_row.id is null then null else jsonb_build_object(
      'worker_name', v_ct.worker_name,
      'work_date', v_day,
      'check_in_at', v_row.check_in_at,
      'check_out_at', v_row.check_out_at,
      'status', v_row.status
    ) end);
end;
$$;

-- ---------------------------------------------------------------------------
-- 8) 관리자 RPC — p_admin_token(현재 관리자 세션)으로 'master' | 'staff' 확인
-- ---------------------------------------------------------------------------

-- 8-1) 행사 목록 (+ 계약 인원·근무일수 요약)
create or replace function public.staff_event_list(
  p_admin_token text,
  p_site        text,
  p_include_closed boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_role  text := public.staff_admin_role(p_admin_token);
  v_site  text := lower(btrim(coalesce(p_site, '')));
begin
  if v_role is null then
    return jsonb_build_object('ok', false, 'status', 401, 'error', 'DENIED');
  end if;
  if v_site not in ('kppgf','kronos') then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'INVALID_SITE');
  end if;

  return jsonb_build_object(
    'ok', true,
    'role', v_role,
    'events', coalesce((
      select jsonb_agg(x order by x->>'work_start_date' desc nulls last, x->>'created_at' desc)
        from (
          select jsonb_build_object(
                   'id', e.id, 'site', e.site, 'title', e.title,
                   'host_name', e.host_name, 'host_rep', e.host_rep,
                   'work_start_date', e.work_start_date, 'work_end_date', e.work_end_date,
                   'default_role', e.default_role, 'default_hours', e.default_hours,
                   'default_wage', e.default_wage, 'status', e.status,
                   'created_at', e.created_at, 'updated_at', e.updated_at,
                   'contract_count', (select count(*) from public.staff_contracts c where c.event_id = e.id),
                   'present_count',  (select count(*) from public.staff_attendance a
                                       where a.event_id = e.id and a.status in ('present','adjusted')
                                         and a.check_in_at is not null),
                   'pay_total', coalesce((select sum(c.agreed_wage) from public.staff_contracts c
                                           where c.event_id = e.id), 0)
                 ) as x
            from public.staff_events e
           where e.site = v_site
             and e.status <> 'deleted'
             and (coalesce(p_include_closed, true) or e.status = 'open')
        ) t
    ), '[]'::jsonb)
  );
end;
$$;

-- 8-2) 행사 등록·수정
create or replace function public.staff_event_upsert(
  p_admin_token text,
  p_site        text,
  p_id          uuid,
  p_title       text,
  p_host_name   text,
  p_host_rep    text,
  p_start       date,
  p_end         date,
  p_role        text,
  p_hours       text,
  p_wage        bigint,
  p_status      text default 'open'
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_role   text := public.staff_admin_role(p_admin_token);
  v_site   text := lower(btrim(coalesce(p_site, '')));
  v_title  text := left(btrim(coalesce(p_title, '')), 120);
  v_host   text := left(btrim(coalesce(p_host_name, '')), 80);
  v_rep    text := left(btrim(coalesce(p_host_rep, '')), 40);
  v_role_t text := left(btrim(coalesce(p_role, '')), 60);
  v_hours  text := left(btrim(coalesce(p_hours, '')), 120);
  v_status text := lower(btrim(coalesce(p_status, 'open')));
  v_id     uuid;
  v_action text;
  v_row    public.staff_events;
begin
  if v_role is null then
    return jsonb_build_object('ok', false, 'status', 401, 'error', 'DENIED');
  end if;
  if v_site not in ('kppgf','kronos') then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'INVALID_SITE');
  end if;
  if v_title = '' then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'NO_TITLE',
                              'message', '대회·행사 이름을 입력해 주세요.');
  end if;
  if v_status not in ('open','closed','deleted') then
    v_status := 'open';
  end if;
  if coalesce(p_wage, 0) < 0 or coalesce(p_wage, 0) > 5000000 then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'BAD_WAGE',
                              'message', '일당을 확인해 주세요.');
  end if;
  if p_start is not null and p_end is not null and p_end < p_start then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'BAD_DATES',
                              'message', '근무 종료일이 시작일보다 빠릅니다.');
  end if;

  if p_id is not null and exists (select 1 from public.staff_events where id = p_id and site = v_site) then
    v_action := 'UPDATE';
    update public.staff_events
       set title = v_title,
           host_name = v_host,
           host_rep = v_rep,
           work_start_date = p_start,
           work_end_date = p_end,
           default_role = v_role_t,
           default_hours = v_hours,
           default_wage = coalesce(p_wage, 0),
           status = v_status,
           updated_at = now()
     where id = p_id and site = v_site
     returning * into v_row;
    v_id := p_id;
  else
    v_action := 'INSERT';
    insert into public.staff_events
      (site, title, host_name, host_rep, work_start_date, work_end_date,
       default_role, default_hours, default_wage, status)
    values
      (v_site, v_title, v_host, v_rep, p_start, p_end, v_role_t, v_hours, coalesce(p_wage, 0), v_status)
    returning * into v_row;
    v_id := v_row.id;
  end if;

  perform public.staff_audit(v_role, 'staff.event.' || lower(v_action), v_site || ':' || v_id::text,
    jsonb_build_object('title', v_title, 'host', v_host, 'wage', coalesce(p_wage, 0), 'status', v_status));

  return jsonb_build_object('ok', true, 'role', v_role, 'action', v_action,
                            'id', v_id, 'event', public.staff_event_public_json(v_row));
end;
$$;

-- 8-3) 행사 삭제(논리삭제) — 마스터만, 사유 필수. 근로 증빙은 남깁니다.
create or replace function public.staff_event_delete(
  p_admin_token text,
  p_site        text,
  p_id          uuid,
  p_reason      text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_role   text := public.staff_admin_role(p_admin_token);
  v_site   text := lower(btrim(coalesce(p_site, '')));
  v_reason text := left(btrim(coalesce(p_reason, '')), 200);
begin
  if v_role is null then
    return jsonb_build_object('ok', false, 'status', 401, 'error', 'DENIED');
  end if;
  if v_role <> 'master' then
    return jsonb_build_object('ok', false, 'status', 403, 'error', 'FORBIDDEN',
                              'message', '행사 삭제는 대표자 마스터만 할 수 있습니다.');
  end if;
  if v_site not in ('kppgf','kronos') then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'INVALID_SITE');
  end if;
  if length(v_reason) < 2 then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'NO_REASON',
                              'message', '삭제 사유를 적어 주세요.');
  end if;
  if not exists (select 1 from public.staff_events where id = p_id and site = v_site) then
    return jsonb_build_object('ok', false, 'status', 404, 'error', 'NO_EVENT');
  end if;

  update public.staff_events
     set status = 'deleted', updated_at = now()
   where id = p_id and site = v_site;

  perform public.staff_audit(v_role, 'staff.event.delete', v_site || ':' || p_id::text,
    jsonb_build_object('reason', v_reason));

  return jsonb_build_object('ok', true, 'role', v_role, 'id', p_id,
    'message', '행사를 목록에서 감췄습니다. 계약서·출퇴근·문자 발송 기록은 증빙으로 남아 있습니다.');
end;
$$;

-- 8-4) 계약서 명단
create or replace function public.staff_contract_list(
  p_admin_token text,
  p_site        text,
  p_event_id    uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_role text := public.staff_admin_role(p_admin_token);
  v_site text := lower(btrim(coalesce(p_site, '')));
begin
  if v_role is null then
    return jsonb_build_object('ok', false, 'status', 401, 'error', 'DENIED');
  end if;
  if v_site not in ('kppgf','kronos') then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'INVALID_SITE');
  end if;

  return jsonb_build_object(
    'ok', true, 'role', v_role,
    'contracts', coalesce((
      select jsonb_agg(public.staff_contract_json(c) order by c.worker_name, c.created_at)
        from public.staff_contracts c
       where c.site = v_site and (p_event_id is null or c.event_id = p_event_id)
    ), '[]'::jsonb)
  );
end;
$$;

-- 8-5) 계약서 1건(서명 원본 포함) — 증빙 확인·인쇄용
create or replace function public.staff_contract_get(
  p_admin_token text,
  p_site        text,
  p_contract_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_role text := public.staff_admin_role(p_admin_token);
  v_site text := lower(btrim(coalesce(p_site, '')));
  v_row  public.staff_contracts;
  v_event public.staff_events;
begin
  if v_role is null then
    return jsonb_build_object('ok', false, 'status', 401, 'error', 'DENIED');
  end if;
  select * into v_row from public.staff_contracts
   where id = p_contract_id and site = v_site;
  if not found then
    return jsonb_build_object('ok', false, 'status', 404, 'error', 'NO_CONTRACT');
  end if;
  select * into v_event from public.staff_events where id = v_row.event_id;

  return jsonb_build_object(
    'ok', true, 'role', v_role,
    'contract', public.staff_contract_json(v_row) || jsonb_build_object('signature_data', v_row.signature_data),
    'event', public.staff_event_public_json(v_event)
  );
end;
$$;

-- 8-6) 출퇴근 현황
create or replace function public.staff_attendance_list(
  p_admin_token text,
  p_site        text,
  p_event_id    uuid,
  p_from        date default null,
  p_to          date default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_role text := public.staff_admin_role(p_admin_token);
  v_site text := lower(btrim(coalesce(p_site, '')));
begin
  if v_role is null then
    return jsonb_build_object('ok', false, 'status', 401, 'error', 'DENIED');
  end if;
  if v_site not in ('kppgf','kronos') then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'INVALID_SITE');
  end if;

  return jsonb_build_object(
    'ok', true, 'role', v_role,
    'attendance', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', a.id, 'event_id', a.event_id, 'contract_id', a.contract_id,
               'work_date', a.work_date, 'check_in_at', a.check_in_at, 'check_out_at', a.check_out_at,
               'status', a.status, 'adjusted_by', a.adjusted_by, 'adjust_reason', a.adjust_reason,
               'updated_at', a.updated_at,
               'worker_name', c.worker_name, 'worker_phone', c.worker_phone,
               'role_type', c.role_type, 'agreed_wage', c.agreed_wage
             ) order by a.work_date, c.worker_name)
        from public.staff_attendance a
        join public.staff_contracts c on c.id = a.contract_id
       where a.site = v_site
         and (p_event_id is null or a.event_id = p_event_id)
         and (p_from is null or a.work_date >= p_from)
         and (p_to   is null or a.work_date <= p_to)
    ), '[]'::jsonb)
  );
end;
$$;

-- 8-7) 출퇴근 보정 — 시각 수정 · 미스캔 '정상 퇴근 인정' · 결근 처리
create or replace function public.staff_attendance_adjust(
  p_admin_token text,
  p_site        text,
  p_event_id    uuid,
  p_contract_id uuid,
  p_work_date   date,
  p_check_in    text,
  p_check_out   text,
  p_status      text,
  p_reason      text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_role   text := public.staff_admin_role(p_admin_token);
  v_site   text := lower(btrim(coalesce(p_site, '')));
  v_status text := lower(btrim(coalesce(p_status, 'adjusted')));
  v_reason text := left(btrim(coalesce(p_reason, '')), 300);
  v_in     timestamptz;
  v_out    timestamptz;
  v_ct     public.staff_contracts;
  v_row    public.staff_attendance;
begin
  if v_role is null then
    return jsonb_build_object('ok', false, 'status', 401, 'error', 'DENIED');
  end if;
  if v_site not in ('kppgf','kronos') then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'INVALID_SITE');
  end if;
  if v_status not in ('present','adjusted','absent') then
    v_status := 'adjusted';
  end if;
  if length(v_reason) < 2 then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'NO_REASON',
                              'message', '보정 사유를 적어 주세요 (예: 사유 확인 후 정상 퇴근 처리).');
  end if;

  select * into v_ct from public.staff_contracts
   where id = p_contract_id and site = v_site and event_id = p_event_id;
  if not found then
    return jsonb_build_object('ok', false, 'status', 404, 'error', 'NO_CONTRACT');
  end if;
  if p_work_date is null then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'NO_DATE',
                              'message', '근무일을 골라 주세요.');
  end if;

  begin
    v_in  := case when btrim(coalesce(p_check_in, ''))  = '' then null
                  else (btrim(p_check_in)  || case when btrim(p_check_in)  ~ '[+-][0-9]{2}$' then '' else ' Asia/Seoul' end)::timestamptz end;
    v_out := case when btrim(coalesce(p_check_out, '')) = '' then null
                  else (btrim(p_check_out) || case when btrim(p_check_out) ~ '[+-][0-9]{2}$' then '' else ' Asia/Seoul' end)::timestamptz end;
  exception when others then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'BAD_TIME',
                              'message', '출근·퇴근 시각 형식을 확인해 주세요.');
  end;

  if v_in is not null and v_out is not null and v_out < v_in then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'BAD_TIME',
                              'message', '퇴근 시각이 출근 시각보다 빠릅니다.');
  end if;

  insert into public.staff_attendance as a
    (site, event_id, contract_id, work_date, check_in_at, check_out_at, status, adjusted_by, adjust_reason)
  values
    (v_site, p_event_id, p_contract_id, p_work_date, v_in, v_out, v_status, v_role, v_reason)
  on conflict (contract_id, work_date) do update
    set check_in_at   = case when btrim(coalesce(p_check_in, ''))  = '' then a.check_in_at  else excluded.check_in_at  end,
        check_out_at  = case when btrim(coalesce(p_check_out, '')) = '' then a.check_out_at else excluded.check_out_at end,
        status        = excluded.status,
        adjusted_by   = excluded.adjusted_by,
        adjust_reason = excluded.adjust_reason,
        updated_at    = now()
  returning * into v_row;

  perform public.staff_audit(v_role, 'staff.attendance.adjust', v_site || ':' || p_event_id::text,
    jsonb_build_object('contract_id', p_contract_id, 'work_date', p_work_date,
                       'status', v_status, 'in', v_in, 'out', v_out, 'reason', v_reason));

  return jsonb_build_object(
    'ok', true, 'role', v_role, 'id', v_row.id,
    'work_date', v_row.work_date, 'check_in_at', v_row.check_in_at, 'check_out_at', v_row.check_out_at,
    'status', v_row.status, 'adjusted_by', v_row.adjusted_by, 'adjust_reason', v_row.adjust_reason,
    'message', '출퇴근을 보정했습니다.'
  );
end;
$$;

-- 8-8) 급여명세서 문자 발송 증빙 — 수신자별 1행(일시·전문·방식·역할)
create or replace function public.staff_log_pay_sms(
  p_admin_token text,
  p_site        text,
  p_event_id    uuid,
  p_entries     jsonb,
  p_send_method text default 'device_sms'
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_role   text := public.staff_admin_role(p_admin_token);
  v_site   text := lower(btrim(coalesce(p_site, '')));
  v_method text := lower(btrim(coalesce(p_send_method, 'device_sms')));
  v_count  int  := 0;
  v_ids    jsonb := '[]'::jsonb;
  v_id     uuid;
  e        jsonb;
begin
  if v_role is null then
    return jsonb_build_object('ok', false, 'status', 401, 'error', 'DENIED');
  end if;
  if v_site not in ('kppgf','kronos') then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'INVALID_SITE');
  end if;
  if v_method not in ('device_sms','manual_copy','api_sent','api_pending') then
    v_method := 'device_sms';
  end if;
  if coalesce(jsonb_typeof(p_entries), 'null') <> 'array' then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'NO_ENTRIES');
  end if;

  for e in select * from jsonb_array_elements(p_entries) limit 200 loop
    insert into public.staff_pay_sms_logs
      (site, event_id, contract_id, worker_name, worker_phone, send_method, message_body, actor_role)
    values
      (v_site,
       p_event_id,
       case when (e->>'contract_id') ~* '^[0-9a-f-]{36}$' then (e->>'contract_id')::uuid else null end,
       left(coalesce(e->>'name', ''), 40),
       public.staff_phone(e->>'phone'),
       v_method,
       left(coalesce(e->>'message', ''), 2000),
       v_role)
    returning id into v_id;

    v_count := v_count + 1;
    v_ids := v_ids || to_jsonb(v_id);

    perform public.staff_audit(v_role, 'staff.pay_sms.log', v_site || ':' || coalesce(p_event_id::text, ''),
      jsonb_build_object('contract_id', e->>'contract_id', 'phone_tail', right(public.staff_phone(e->>'phone'), 4),
                         'method', v_method));
  end loop;

  return jsonb_build_object('ok', true, 'role', v_role, 'count', v_count, 'ids', v_ids,
                            'sent_at', now(), 'method', v_method);
end;
$$;

-- 8-9) 급여명세서 문자 일괄 발송 이력 — admin_sms_logs 에 수신자별 개인화 문구(sms_payload)까지 남김
--      → 사업자등록 후 유료 API(알리고/솔라피) 연결 시 이 payload 를 그대로 순차 발송합니다.
create or replace function public.staff_payroll_sms_log(
  p_admin_token text,
  p_site        text,
  p_event_id    uuid,
  p_template_key text,
  p_message     text,
  p_payload     jsonb,
  p_mode        text default 'api_pending',
  p_status      text default 'pending_key'
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_role   text := public.staff_admin_role(p_admin_token);
  v_site   text := lower(btrim(coalesce(p_site, '')));
  v_mode   text := lower(btrim(coalesce(p_mode, 'api_pending')));
  v_status text := lower(btrim(coalesce(p_status, 'pending_key')));
  v_title  text := '';
  v_people jsonb;
  v_count  int;
  v_id     bigint;
begin
  if v_role is null then
    return jsonb_build_object('ok', false, 'status', 401, 'error', 'DENIED');
  end if;
  if v_site not in ('kppgf','kronos') then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'INVALID_SITE');
  end if;
  if to_regclass('public.admin_sms_logs') is null then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'NO_SMS_LOG',
                              'message', '먼저 supabase/add_admin_sms_logs.sql 을 실행해 주세요.');
  end if;
  if v_mode not in ('manual_copy','device_sms','api_pending','api_sent') then
    v_mode := 'api_pending';
  end if;
  if v_status not in ('logged','copied','device_opened','pending_key','sent','failed') then
    v_status := 'pending_key';
  end if;
  if coalesce(jsonb_typeof(p_payload), 'null') <> 'array' then
    p_payload := '[]'::jsonb;
  end if;

  v_people := coalesce((
    select jsonb_agg(jsonb_build_object('name', t.nm, 'phone', t.ph,
                                        'label', left(coalesce(t.days, 0)::text || '일 · ' || coalesce(t.net, 0)::text || '원', 60)))
      from (
        select nullif(btrim(e->>'name'), '')                              as nm,
               public.staff_phone(e->>'phone')                            as ph,
               nullif(e->>'days', '')::numeric                            as days,
               nullif(e->>'net', '')::numeric                             as net
          from jsonb_array_elements(p_payload) e
         where public.staff_phone(e->>'phone') ~ '^01[016789][0-9]{7,8}$'
      ) t), '[]'::jsonb);
  v_count := jsonb_array_length(v_people);

  if v_count = 0 then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'NO_RECIPIENTS',
                              'message', '보낼 수 있는 휴대폰 번호가 없습니다.');
  end if;

  select coalesce(title, '') into v_title from public.staff_events where id = p_event_id and site = v_site;

  execute 'insert into public.admin_sms_logs
             (site, group_label, template_key, message, recipient_count, recipients_json,
              mode, status, created_by, sms_payload, ref_id)
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
           returning id'
    into v_id
    using v_site,
          left('급여명세서 · ' || coalesce(v_title, ''), 80),
          left(coalesce(p_template_key, 'staff_payroll'), 40),
          left(coalesce(p_message, ''), 2000),
          v_count, v_people, v_mode, v_status, v_role, p_payload,
          coalesce(p_event_id::text, '');

  perform public.staff_audit(v_role, 'staff.payroll_sms.log', v_site || ':' || coalesce(p_event_id::text, ''),
    jsonb_build_object('count', v_count, 'mode', v_mode, 'log_id', v_id));

  return jsonb_build_object('ok', true, 'role', v_role, 'id', v_id, 'count', v_count,
                            'mode', v_mode, 'status', v_status,
                            'message', '급여명세서 발송 이력(#' || v_id || ')을 저장했습니다.');
end;
$$;

-- 8-10) 급여명세서 발송 이력 목록(해당 행사)
create or replace function public.staff_payroll_sms_list(
  p_admin_token text,
  p_site        text,
  p_event_id    uuid,
  p_limit       int default 20
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_role  text := public.staff_admin_role(p_admin_token);
  v_site  text := lower(btrim(coalesce(p_site, '')));
  v_limit int  := greatest(1, least(coalesce(p_limit, 20), 100));
begin
  if v_role is null then
    return jsonb_build_object('ok', false, 'status', 401, 'error', 'DENIED');
  end if;
  if to_regclass('public.admin_sms_logs') is null then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'NO_SMS_LOG');
  end if;

  return jsonb_build_object('ok', true, 'role', v_role, 'logs', coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', l.id, 'group_label', l.group_label, 'template_key', l.template_key,
             'message', l.message, 'recipient_count', l.recipient_count,
             'recipients', l.recipients_json, 'sms_payload', l.sms_payload,
             'mode', l.mode, 'status', l.status, 'created_by', l.created_by, 'created_at', l.created_at
           ) order by l.created_at desc, l.id desc)
      from (
        select * from public.admin_sms_logs
         where site = v_site
           and coalesce(ref_id, '') = coalesce(p_event_id::text, '')
           and template_key = 'staff_payroll'
         order by created_at desc, id desc
         limit v_limit
      ) l
  ), '[]'::jsonb));
end;
$$;

-- 8-11) 증빙 보관함 — 성명·휴대폰·대회명·기간으로 ① 계약서 ② 출퇴근 ③ 급여명세서 발송 이력
--       (행사를 목록에서 삭제해도 증빙은 계속 검색됩니다 — 노동청 감사 대비)
create or replace function public.staff_evidence_search(
  p_admin_token text,
  p_site        text,
  p_name        text default '',
  p_phone       text default '',
  p_event       text default '',
  p_from        date default null,
  p_to          date default null,
  p_limit       int default 40
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_role  text := public.staff_admin_role(p_admin_token);
  v_site  text := lower(btrim(coalesce(p_site, '')));
  v_name  text := btrim(coalesce(p_name, ''));
  v_phone text := public.staff_phone(p_phone);
  v_event text := btrim(coalesce(p_event, ''));
  v_limit int  := greatest(1, least(coalesce(p_limit, 40), 100));
begin
  if v_role is null then
    return jsonb_build_object('ok', false, 'status', 401, 'error', 'DENIED');
  end if;
  if v_site not in ('kppgf','kronos') then
    return jsonb_build_object('ok', false, 'status', 400, 'error', 'INVALID_SITE');
  end if;

  return jsonb_build_object(
    'ok', true,
    'role', v_role,
    'workers', coalesce((
      select jsonb_agg(jsonb_build_object(
               'contract', public.staff_contract_json(c),
               'event', public.staff_event_public_json(ev),
               'attendance', coalesce((
                 select jsonb_agg(jsonb_build_object(
                          'work_date', a.work_date, 'check_in_at', a.check_in_at,
                          'check_out_at', a.check_out_at, 'status', a.status,
                          'adjusted_by', a.adjusted_by, 'adjust_reason', a.adjust_reason
                        ) order by a.work_date)
                   from public.staff_attendance a
                  where a.contract_id = c.id
                    and (p_from is null or a.work_date >= p_from)
                    and (p_to   is null or a.work_date <= p_to)
               ), '[]'::jsonb),
               'pay_sms', coalesce((
                 select jsonb_agg(public.staff_pay_sms_json(l) order by l.sent_at desc)
                   from public.staff_pay_sms_logs l
                  where l.contract_id = c.id
                    and (p_from is null or (l.sent_at at time zone 'Asia/Seoul')::date >= p_from)
                    and (p_to   is null or (l.sent_at at time zone 'Asia/Seoul')::date <= p_to)
               ), '[]'::jsonb)
             ) order by c.created_at desc)
        from (
          select c2.id
            from public.staff_contracts c2
            join public.staff_events ev2 on ev2.id = c2.event_id
           where c2.site = v_site
             and (v_name  = '' or c2.worker_name ilike '%' || v_name || '%')
             and (v_phone = '' or c2.worker_phone like '%' || v_phone || '%')
             and (v_event = '' or ev2.title ilike '%' || v_event || '%')
             and (p_from is null or (c2.signed_at at time zone 'Asia/Seoul')::date >= p_from
                               or exists (select 1 from public.staff_attendance a2
                                           where a2.contract_id = c2.id and a2.work_date >= p_from))
             and (p_to is null or (c2.signed_at at time zone 'Asia/Seoul')::date <= p_to
                             or exists (select 1 from public.staff_attendance a3
                                         where a3.contract_id = c2.id and a3.work_date <= p_to))
             and (p_from is not null or p_to is not null or v_name <> '' or v_phone <> '' or v_event <> ''
                  or c2.created_at > now() - interval '30 days')
           order by c2.created_at desc
           limit v_limit
        ) ids
        join public.staff_contracts c on c.id = ids.id
        join public.staff_events ev on ev.id = c.event_id
    ), '[]'::jsonb)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 9) 권한 — 함수만 anon(홈페이지)에서 호출 가능, 안에서 관리자 토큰을 확인합니다.
-- ---------------------------------------------------------------------------
revoke all on function public.staff_event_public(text, uuid)                      from public;
revoke all on function public.staff_contract_submit(text, uuid, text, text, text, text, text, text, bigint, text, text, boolean) from public;
revoke all on function public.staff_checkin_scan(text, uuid, text, text, text)    from public;
revoke all on function public.staff_checkin_status(text, uuid, text)              from public;
revoke all on function public.staff_event_list(text, text, boolean)               from public;
revoke all on function public.staff_event_upsert(text, text, uuid, text, text, text, date, date, text, text, bigint, text) from public;
revoke all on function public.staff_event_delete(text, text, uuid, text)          from public;
revoke all on function public.staff_contract_list(text, text, uuid)               from public;
revoke all on function public.staff_contract_get(text, text, uuid)                from public;
revoke all on function public.staff_attendance_list(text, text, uuid, date, date) from public;
revoke all on function public.staff_attendance_adjust(text, text, uuid, uuid, date, text, text, text, text) from public;
revoke all on function public.staff_log_pay_sms(text, text, uuid, jsonb, text)    from public;
revoke all on function public.staff_payroll_sms_log(text, text, uuid, text, text, jsonb, text, text) from public;
revoke all on function public.staff_payroll_sms_list(text, text, uuid, integer)   from public;
revoke all on function public.staff_evidence_search(text, text, text, text, text, date, date, integer) from public;

grant execute on function public.staff_event_public(text, uuid)                   to anon, authenticated;
grant execute on function public.staff_contract_submit(text, uuid, text, text, text, text, text, text, bigint, text, text, boolean) to anon, authenticated;
grant execute on function public.staff_checkin_scan(text, uuid, text, text, text) to anon, authenticated;
grant execute on function public.staff_checkin_status(text, uuid, text)           to anon, authenticated;
grant execute on function public.staff_event_list(text, text, boolean)            to anon, authenticated;
grant execute on function public.staff_event_upsert(text, text, uuid, text, text, text, date, date, text, text, bigint, text) to anon, authenticated;
grant execute on function public.staff_event_delete(text, text, uuid, text)       to anon, authenticated;
grant execute on function public.staff_contract_list(text, text, uuid)            to anon, authenticated;
grant execute on function public.staff_contract_get(text, text, uuid)             to anon, authenticated;
grant execute on function public.staff_attendance_list(text, text, uuid, date, date) to anon, authenticated;
grant execute on function public.staff_attendance_adjust(text, text, uuid, uuid, date, text, text, text, text) to anon, authenticated;
grant execute on function public.staff_log_pay_sms(text, text, uuid, jsonb, text) to anon, authenticated;
grant execute on function public.staff_payroll_sms_log(text, text, uuid, text, text, jsonb, text, text) to anon, authenticated;
grant execute on function public.staff_payroll_sms_list(text, text, uuid, integer) to anon, authenticated;
grant execute on function public.staff_evidence_search(text, text, text, text, text, date, date, integer) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 10) 확인용 (선택) — 주석을 풀고 실행하면 상태를 볼 수 있습니다.
-- ---------------------------------------------------------------------------
-- select site, title, host_name, work_start_date, status from public.staff_events order by created_at desc limit 10;
-- select count(*) as contracts from public.staff_contracts;
-- select count(*) as attendance from public.staff_attendance;
-- select count(*) as pay_sms from public.staff_pay_sms_logs;
