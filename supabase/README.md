# 크로노스 홈페이지 · Supabase 연결 안내

홈페이지(`index.html`)는 아래 Supabase 프로젝트와 직접 연결되어 있습니다.

- 프로젝트 주소: `https://pcfthkmrmffhkmfoebep.supabase.co`
- 공개(publishable) 키: `sb_publishable_az1xgCI-…` (홈페이지 소스에 들어 있는 공개용 키)
- 테이블: `kronos_site_content`(홈페이지 문구), `kronos_members`(회원), `kronos_admin_config`(관리자 비밀번호 — 대표자 마스터·직원용 실무 두 개), `kronos_records`(명예의 전당·라운드 기록)

---

## 1. 설치 (한 번만)

1. Supabase 대시보드 → 왼쪽 **SQL Editor** → **New query**
2. 이 폴더의 **`setup.sql`** 전체를 복사해 붙여넣고 **RUN**
3. 성공하면 아래가 만들어진 상태입니다.
   - 네 테이블 **RLS(행 수준 보안) 켜짐** — 공개 키로는 회원 정보를 직접 읽거나 쓸 수 없음
   - 함수 9개: `kronos_member_signup`, `kronos_member_login`,
     `kronos_member_update_address`, `kronos_member_update_profile`,
     `kronos_admin_check`, `kronos_site_content_save`,
     `kronos_record_add`, `kronos_records_public`, `kronos_records_mine`
   - 관리자 초기 비밀번호: **없음(설치 시 무작위 값)** — 아래 4번 [관리자 비밀번호 설정]을 먼저 실행하세요

> 이미 `setup.sql`을 실행한 적이 있다면, 새 함수와 기록 테이블만 담은
> **`add_records_and_profile.sql`**을 한 번 더 실행하면 됩니다
> (회원정보 수정 함수 + 명예의 전당 기록 테이블·함수 추가, 기존 데이터는 그대로).
>
> 관리자 회원 명단·대회 접수 기능은 **`add_admin_and_tournament.sql`** 실행이 필요합니다.
> (접수 테이블 `kronos_championship_entries` + 함수 6개 추가, 기존 데이터는 그대로)
> 무통장 입금 확인·취소·환불 기능은 **`add_tournament_payment.sql`** 을 한 번 더 실행합니다.
> (입금자명·입금/환불 상태·대회일·자동취소 컬럼 + 함수 7개, 기존 접수 데이터는 그대로 유지)
> 회원 **프로필 사진**은 **`add_member_avatar.sql`** 을 한 번 더 실행합니다.
> (`avatar_url` 컬럼 + 사진 저장 함수 `kronos_member_avatar_set`, 기존 회원 데이터는 그대로)
> 대회 **일차별 정원(750명 선착순 마감)** 은 **`add_tournament_capacity.sql`** 을 한 번 더 실행합니다.
> (`play_date` 컬럼 + 일차·정원 테이블 `kronos_tournament_days` + 잔여석 조회·정원 검사 함수, 기존 접수 데이터는 그대로)
> **고객 문의 · 관리자 답변** 기능은 **`add_inquiries.sql`** 을 한 번 더 실행합니다.
> (문의 테이블 `kronos_inquiries` + 함수 4개 — 문의 등록 / 내 문의 조회 / 관리자 문의 목록 / 관리자 답변)
> **대표자 마스터 · 직원용 실무 권한 분리**는 **`add_admin_roles.sql`** 을 한 번 더 실행합니다.
> (`staff_pw_hash` 컬럼 + `kronos_admin_role` + 역할 검사를 넣은 관리자 함수 11개. 마스터 비밀번호·기존 예약 감시는 그대로 동작)
> 이 파일은 KPPGF 홈페이지와 **같은 `kronos_admin_config` 표**를 쓰므로, `staff_pw_hash`·`staff_updated_at` 컬럼을 양쪽이 같은 이름으로 맞춥니다(기본 비밀번호는 두지 않습니다). 어느 SQL을 먼저 실행해도 결과가 같습니다.
> **전국대회 조편성 · 결선 교차 편성 · 양 사이트 동시 공지**는 **`add_tournament_grouping.sql`** 을 한 번 더 실행합니다.
> (조편성 표 `kronos_tournament_grouping` + 시간 고정 표 `kronos_tournament_grouping_pins` + 함수 6개 — 조회 / 시간표·회비 저장 / 시간 고정 저장 / 조편성 저장 / 동시 공지 게시·내리기, 기존 접수 데이터는 그대로)
> 같은 파일에 **스코어카드 QR 입력 · 실시간 순위표** 와 **⚖️ 홀 전담 심판**(대회키·홀 PIN·심판 조회·홀 병합 저장, 함수 5개 — 13번 항목)이 함께 들어 있습니다.
>
> **클럽·월례회 스마트 조편성 · 스코어카드**는 **`add_club_monthly.sql`** 을 한 번 더 실행합니다.
> (모임 표 `kronos_club_meets` + 참가자 표 `kronos_club_players` + 이용기록 `kronos_club_events` +
> 승인 코드 `kronos_club_codes` + 함수 12개 — 40명 초과 승인 코드·조장 QR 입력·관리자 이용기록, 기존 데이터는 그대로)
> 기존 설치(60명 기준)도 **40명 기준으로 자동 변경**됩니다(제약·기본값 재설정).
>
> **관리자 안내 문자 발송 이력(회원·대회 접수자 그룹/선택 SMS)** 은 **`add_admin_sms_logs.sql`** 을 한 번 더 실행합니다.
> (`admin_sms_logs` 표 + `admin_sms_log_create` · `admin_sms_log_list` 함수 — 연맹(kppgf.org)과 같은 표를 `site` 값으로 나눠 씁니다. 2026-12-06 운영 DB에 적용 완료, 다시 실행해도 결과가 같습니다)
>
> **거주 지역(회원가입·대회 접수 필수) 저장** 은 **`add_region_20261205.sql`** 을 한 번 더 실행합니다.
> (`kronos_championship_entries.member_region` 컬럼 + `kronos_entry_submit` p_region 인자 + 접수 명단/내 접수 내역의 지역 값.
> 2026-12-05 운영 DB에 이미 적용 완료 — 다시 실행해도 결과가 같습니다. 조편성의 '같은 지역 회피'가 이 값을 씁니다)
>
> **명예의 전당 참여 순위(비공개 회원 포함 전체 집계)** 는 **`add_participation_ranking.sql`** 을 한 번 더 실행합니다.
> (함수 1개 `kronos_participation_ranking` 추가 — 16번 항목, 기존 데이터는 그대로)
>
> **🧬 파크골프 DNA 테스트 결과 저장(마이페이지 연동)** 은 **`add_dna_results_20261207.sql`** 을 한 번 더 실행합니다.
> (결과 표 `kronos_dna_results` — 회원별 최신 1건 + 본인 인증 RPC `kronos_dna_save` · `kronos_dna_get`
> + 회원 탈퇴 시 자동 삭제 트리거. 테이블은 RLS·anon 직접 접근 차단, 세션 토큰(kms_)으로 본인만 조회·저장.
> 2026-12-07 운영 DB에 이미 적용 완료 — 다시 실행해도 결과가 같습니다)
>
> 설치 순서: `setup.sql` → `add_admin_and_tournament.sql` → `add_tournament_payment.sql` →
> `add_member_avatar.sql` → `add_tournament_capacity.sql` → `add_inquiries.sql` → **`add_admin_roles.sql`** → **`add_tournament_grouping.sql`** → **`add_club_monthly.sql`**
> (일차별 정원은 문의보다 먼저, 권한 분리는 **항상 맨 마지막** — 앞 파일들을 다시 실행하면 권한 검사가 빠진
> 함수로 되돌아가므로, 그 뒤에 `add_admin_roles.sql`만 한 번 더 실행하면 됩니다. 조편성 파일은 권한 분리 뒤에 두면
> `kronos_admin_role`(마스터+직원) 규칙을 그대로 씁니다)
> 실행하지 않아도 사이트는 동작하지만, 회원 명단·접수 명단은 이 브라우저에 저장된
> 자료만 보이고 대회 접수·문의는 이 브라우저에만 저장됩니다.

> 왜 함수를 쓰나요? 홈페이지 소스의 공개 키는 누구나 볼 수 있습니다.
> 테이블을 직접 열어 두면 회원 이름·전화번호·주소·비밀번호 해시를 아무나 내려받고
> 홈페이지 문구도 마음대로 바꿀 수 있습니다. 그래서 읽기(문구)만 공개하고,
> 쓰기와 회원 조회는 **비밀번호를 확인하는 함수**를 통해서만 되게 만들었습니다.
> 설치 후에는 홈페이지가 자동으로 함수를 사용합니다(코드 수정 불필요).

## 2. 관리자 모드 (권한 분리 · 메뉴 분리 · 편집 잠금)

1. 홈페이지 맨 아래 **관리자** 클릭 → **대표자 마스터 또는 직원용 비밀번호** 입력
   - 입력한 비밀번호로 권한이 자동으로 갈립니다. 상단 바에 **👑 대표자 마스터** / **🧑‍💼 직원용 실무** 배지가 붙습니다.
2. **👑 대표자 마스터**(내가 정한 비밀번호) — 모든 메뉴
   - **✏️ 문구 편집 (OFF/ON)** — 여기를 **켜야만** 점선 문구를 클릭해 수정할 수 있습니다. 다시 누르면 잠깁니다.
   - **👥 회원 명단 · 엑셀** / **🏆 대회 접수 명단**(일차별 정원 설정 포함) / **💬 문의 관리**
   - **🔑 비밀번호 변경** — 안에서 **① 대표자 마스터**와 **② 직원용 실무** 중 바꿀 비밀번호를 고릅니다.
3. **🧑‍💼 직원용 실무**(마스터가 정한 비밀번호) — 실무 메뉴만
   - **👥 회원 명단 · 엑셀**, **🏆 대회 접수 명단**(입금확인·환불완료·은행 자동매칭·48시간 미입금 자동취소·**일차별 정원 설정**), **💬 문의 관리**(답변 등록·수정·삭제)
   - **[✏️ 문구 편집]** 과 **[🔑 비밀번호 변경]** 버튼은 아예 보이지 않습니다(이 두 가지만 마스터 전용).
   - **💬 문의 관리**에서는 답변 등록·수정과 **답변 삭제**(답변을 비우면 '답변대기'로 복귀)까지 그대로 쓸 수 있습니다.
   - DB 함수도 직원 해시를 받으면 **홈페이지 문구 저장**과 **비밀번호 변경**만 **403 FORBIDDEN** 으로 거절합니다(화면만 숨긴 게 아닙니다).
4. 문구 편집 **ON** → 점선 문구를 클릭해 수정 → **[모두 저장]** → DB에 저장되어 모든 방문자에게 똑같이 보입니다.
   - **[원래대로]** 는 저장하지 않은 변경만 되돌립니다.
5. **[로그아웃]** 을 누르면 관리자 모드에서 완전히 나갑니다(저장 안 한 변경은 되돌려집니다).

> 로그인 직후에는 편집이 **잠김(OFF)** 입니다. 회원 명단·대회 접수 명단 확인이나
> 비밀번호 변경만 할 때는 홈페이지 내용은 절대 바뀌지 않습니다.

> **직원이 그만뒀을 때** — 마스터로 로그인 → [🔑 비밀번호 변경] → **② 직원용 실무** →
> 새 비밀번호를 바로 입력하면 기존 직원 비밀번호는 그 즉시 무효가 됩니다(현재 직원 비밀번호를 몰라도 됨).

## 3. 명예의 전당 · 내 기록관

- 홈페이지 상단 **명예의 전당** 메뉴 → 라운드 기록 등록 · 명예의 전당 보드 · 디지털 인증서
- 기록은 로그인한 회원만 등록할 수 있고, 저장 위치는 자동으로 정해집니다.
  - `add_records_and_profile.sql`(또는 새 `setup.sql`)을 실행한 뒤: **크로노스 서버(DB)**
  - 아직 실행하지 않은 상태: **이 브라우저(localStorage)** — 모든 기능이 그대로 동작
- 공개에 동의(`is_public`)한 기록만 보드에 올라가고, 연락처·주소는 저장·공개되지 않습니다.
- 인증서 PNG는 홈페이지에서 바로 만들어지므로 서버 저장 공간을 쓰지 않습니다.

```sql
-- 명예의 전당에 올라간 공개 기록
select played_on, name, club, course, rounds, strokes, holeinone, eagle, best
  from public.kronos_records where is_public order by played_on desc;

-- 전체 기록 수 / 최저타
select count(*) from public.kronos_records;
select name, min(strokes) from public.kronos_records where rounds = 18 group by name order by 2;
```

## 4. 관리자 비밀번호 설정 · 변경

2026-12-02 보안 패치부터 비밀번호는 **bcrypt(개별 솔트)** 로만 저장하고, **기본 비밀번호를 두지 않습니다.**
새로 설치했다면 아래를 한 번 실행해 마스터 비밀번호를 직접 정하세요.

```sql
-- (pgcrypto 가 없으면 먼저) create extension if not exists pgcrypto;

update public.kronos_admin_config
   set password_hash = crypt('새비밀번호', gen_salt('bf', 10)), updated_at = now()
 where id = 1;                          -- 대표자 마스터

-- 직원용 실무 비밀번호(권한 분리 설치 후)
update public.kronos_admin_config
   set staff_pw_hash = crypt('직원비밀번호', gen_salt('bf', 10)), updated_at = now()
 where id = 1;
```

- 관리자 화면 **[🔑 비밀번호 변경]** 으로도 바꿀 수 있습니다(이제 평문을 HTTPS 로 보내고 서버에서 bcrypt 로 저장).
- 예전 SHA-256 해시는 **다음 로그인 때 자동으로 bcrypt 로 바뀝니다**(로그인이 막히지 않습니다).
- 로그인 5회 연속 실패하면 15분 잠깁니다. 관리자 비밀번호를 잊었다면 위 SQL로 다시 정하면 됩니다.

## 5. 자주 쓰는 확인 쿼리

```sql
-- 가입한 회원 수 / 최근 가입
select count(*) from public.kronos_members;
select name, phone, created_at from public.kronos_members order by created_at desc limit 20;

-- 관리자가 고친 문구
select key, value, updated_at from public.kronos_site_content order by updated_at desc;

-- 테스트 회원 지우기
delete from public.kronos_members where phone = '01000000000';
```

## 6. 관리자 운영 도구 (회원 명단 · 대회 접수 명단 · 비밀번호 변경)

관리자 모드(내가 정한 비밀번호)로 들어오면 화면 아래 관리자 바에
아래 버튼이 보입니다. **문구 편집을 켜지 않아도** 그대로 쓸 수 있습니다.

| 버튼 | 하는 일 |
| --- | --- |
| **✏️ 문구 편집 (OFF/ON)** | 홈페이지 문구·가격 수정 모드를 켜고 끕니다 (기본 OFF = 잠김) |
| **👥 회원 명단 · 엑셀** | 가입 회원 전체 표(이름·연락처·성별·생년월일·주소·이메일·소속·지역·등급·마케팅 동의·가입일) + 검색 + **엑셀(CSV) 다운로드** |
| **대회 접수 명단** | 전국대회 접수자 전체 표 + 대회 필터 + **입금확인·은행 자동매칭·취소/환불 상태** + **엑셀(CSV) 다운로드** |
| **💬 문의 관리** | 고객이 문의하기 폼으로 남긴 문의 전체 + 답변 대기/완료 필터 + **바로 답변 입력·저장** + **엑셀(CSV) 다운로드** |
| **비밀번호 변경** | **① 대표자 마스터**(현재 마스터 비번 확인 후 변경) / **② 직원용 실무**(마스터 권한으로 바로 새로 정함, 퇴사 차단) — `kronos_admin_change_password` |

- 내려받는 파일은 **UTF-8 BOM을 포함한 CSV**라서 엑셀에서 열어도 한글이 깨지지 않습니다.
  파일명은 `크로노스_회원명단_YYYYMMDD.csv`, `크로노스_대회접수명단_YYYYMMDD.csv` 입니다.
- 회원 명단·접수 명단은 **마스터 또는 직원 해시**가 일치할 때만 함수가 돌려줍니다.
  비밀번호는 DB의 `kronos_admin_config` 한 곳에만 있고(bcrypt), 화면에는 해시도 평문도 저장하지 않습니다.
- 권한 구분: 홈페이지 문구 저장·비밀번호 변경만 **마스터 전용**(직원이 부르면 `403 FORBIDDEN`),
  회원/접수/일차별 정원/문의 조회·입금확인·환불·답변·삭제는 **마스터 + 직원 공용**입니다.
- 비밀번호를 바꾸면 DB에 즉시 저장되고, 지금 열려 있는 관리자 세션도 새 해시로 바뀝니다(마스터 변경 시).

## 7. 전국대회 참가 접수

- 홈페이지 상단 **전국대회 접수** 메뉴(또는 `#scoring` 아래 대회 카드)에서 접수합니다.
- **비회원이 [접수하기]를 누르면** "전국대회 접수는 회원가입 및 로그인 후 신청하실 수 있습니다"
  안내와 함께 로그인·회원가입 창이 열리고, 로그인이 끝나면 **같은 대회 접수 창으로 자동 연결**됩니다.
- 로그인 상태에서는 이름·연락처·소속이 자동으로 채워지고, 참가 부문(일반부/시니어부/프로부)과
  종목(개인전/혼성전), 메모를 골라 접수합니다.
- 접수 내역과 취소는 **마이페이지 → 내 대회 접수 내역**에서 처리합니다(취소는 두 번 눌러 확인).
- 대회 카드의 대회명·일시·장소·접수 마감·참가비 문구는 관리자 모드 **[✏️ 문구 편집]** 에서 그대로 고칠 수 있고,
  접수 명단에는 **접수할 때의 대회명**이 저장됩니다.
- 저장 위치: `kronos_championship_entries`. 회원명·성별·생년월일·소속클럽은 DB 회원 정보에서 자동 복사됩니다.

## 8. 무통장 입금 확인 · 취소 · 환불

카드 결제는 쓰지 않고 **무통장(현금) 계좌이체만** 받습니다. 접수 화면에 그대로 안내됩니다.

### 회원 쪽

- 접수할 때 **입금자명**이 `이름+휴대폰 뒷 4자리`(예: `이승민1110`)로 자동 채워지고, 그대로 입금하도록 안내합니다.
- 접수 모달에서 **참가비**와 **환불 규정 3항목**을 보여 주고, `[필수] 위 대회 참가비 환불 규정을 확인하였으며 이에 동의합니다` 에 체크해야 접수가 됩니다.
- 마이페이지 **내 대회 접수 내역**과 **전국대회 카드**에서 상태 배지를 봅니다.
  - `입금대기` · `입금완료` · `환불대기` · `환불완료` · `미입금 자동취소`
- **접수 후 48시간(이틀) 안에 입금이 확인되지 않으면 자동 취소**됩니다. (자동취소 건은 다시 신청 가능)
- 취소는 **전국대회 카드의 [접수 취소]** 또는 **마이페이지의 [접수 취소]** 로 본인이 직접 합니다(두 번 눌러 확인).
  - 입금대기: 언제든 바로 취소
  - 입금완료 + **대회일 7일 전까지**: 취소되고 `환불대기` 로 접수 → “100% 환불 대상, 운영팀 확인 후 입금 계좌로 환불”
  - 입금완료 + **대회일 6일 전~당일**: 환불 불가 기간이라 온라인 취소가 막힙니다(대회 본부로 문의).

### 관리자 쪽 (대회 접수 명단)

- 행마다 **입금자명 · 참가비 · 입금/환불 배지 · 입금확인일시**가 보이고, 오른쪽에 원클릭 버튼이 있습니다.
  - `[입금확인]` (입금대기 → 입금완료) · `[대기전환]` (되돌리기) · `[환불완료]` (환불대기 → 환불완료)
- **은행 입출금 내역 자동 매칭**: 은행에서 받은 **CSV/TSV/TXT** 파일을 끌어다 놓으면
  EUC-KR/UTF-8 을 자동 인식해 입금자명·이름이 맞는 **입금대기 건**을 찾아 미리보기로 보여 줍니다.
  금액이 참가비와 다르면 `금액 확인`, 동명이인이면 `동명이인 의심` 으로 표시합니다.
  확인 후 `[일괄 입금완료 처리]` 한 번으로 끝납니다. (엑셀 .xlsx 는 “CSV로 저장” 안내)
- **`[48시간 미입금 자동취소 실행]`**: 접수 후 48시간이 지나도록 입금이 확인되지 않은 건을
  `미입금 자동취소` 로 정리하고, 취소된 명단(이름·연락처·대회·입금자명)을 알려 줍니다.
  매일 자동 점검은 SQL 주석의 pg_cron 예시를 참고하세요.
- **취소·환불 알림 받을 연락처**: `admin.notify_phone` 키로 `kronos_site_content` 에 저장됩니다.
  (기본값 `010-3803-1110`) 취소·환불대기 발생 시 플루토가 알림을 보낼 담당자 번호입니다.
- 엑셀(CSV) 내려받기 열: 접수번호·대회명·대회일·부문·종목·참가 일차·이름·연락처·소속클럽·**메모**·**입금자명·참가비·입금·환불상태·입금확인일시·환불규정동의**·접수상태·접수일·**취소일**
- **메모(고객이 접수할 때 적은 요청사항)** 는 명단 표의 `소속클럽` 옆 열에 3줄까지 보이고,
  긴 메모는 **[더보기]** 로 전체를 봅니다(클릭하면 접히고, 마우스를 올리면 전체 내용이 뜨기도 합니다).

### 입금·환불 상태 값

| 값 | 화면 | 뜻 |
| --- | --- | --- |
| `pending` | 입금대기 | 접수만 됨 (48시간 지나면 자동취소) |
| `paid` | 입금완료 | 관리자가 입금을 확인함 |
| `refund_pending` | 환불대기 | 취소했고 환불해 줄 사람 (관리자 [환불완료]로 정리) |
| `refunded` | 환불완료 | 환불 처리 끝 |
| `auto_cancelled` | 미입금 자동취소 | 48시간 안에 입금 없어 자동 취소 (다시 신청 가능) |

## 9. 대회 일차별 정원 · 선착순 마감 · 동시접수 락

전국대회를 **7~10일간 일자별로** 열 때, 하루 정원(기본 **750명**)이 차면 그 일차는 자동으로 마감되고,
취소나 48시간 미입금 자동취소로 빈자리가 나면 **다시 열립니다**.

### 설치

`add_tournament_capacity.sql` 을 SQL Editor 에서 한 번 실행합니다(기존 접수·회원 데이터는 그대로).

### 회원 쪽 (접수 모달)

- 접수 모달에 **참가 일차** 선택이 생깁니다. 일차마다 `1일차 · 잔여 750 / 750명` 처럼 잔여석이 보입니다.
- 잔여가 0명이거나 관리자가 닫은 일차는 **[마감]** 배지가 붙고 **고를 수 없습니다**.
- 아직 일차를 등록하지 않은 대회는 **기본 7일 틀(1일차~7일차 · 각 750명)** 로 안내합니다.
  (이 상태에서도 접수는 되고, 그 일차는 기본 정원 750명으로 검사됩니다)
- 접수하면 고른 일차가 `kronos_championship_entries.play_date` 에 저장되고,
  마이페이지 내 대회 접수 내역에 **참가 일차**가 표시됩니다.

### 관리자 쪽 — 📅 일차별 정원 현황 · 설정

**🏆 대회 접수 명단** 모달 맨 위의 **📅 일차별 정원 현황 · 설정** 을 펼치면,

- 대회를 고르고
- 일차마다 **일차 이름 / 날짜명 / 정원 / 접수중 여부**를 고칩니다. (예: `1일차`, `2027-04-17`, `750`, 접수중)
- **[＋ 일차 추가]** 로 7일·10일 등 원하는 만큼 늘리고, **[일차 · 정원 저장]** 으로 저장합니다.
- 행마다 `현재 / 정원`(예: `128 / 750명`)이 보여 지금 몇 명이 찼는지 바로 알 수 있습니다.

날짜명은 `2027-04-17` 처럼 날짜로 넣어도 되고 `1일차 (일정 추후 공지)` 처럼 미정으로 두어도 됩니다.
나중에 날짜를 정하면 그 일차를 고른 접수 건은 그대로 그 일차에 남습니다.

### 자동 마감 · 자리가 다시 열리는 규칙

- 한 일차의 **유효 접수(`status <> '취소'`) 수가 정원에 도달**하면 새 접수는 `CAPACITY_FULL` 로 막힙니다.
- **본인 취소 · 관리자 취소 · 48시간 미입금 자동취소**로 `취소`가 되면 그 건은 유효 접수에서 빠지므로
  **빈자리가 바로 다시 열립니다.**
- 같은 일차에 여러 명이 동시에 접수해도 **초과 접수가 되지 않도록** DB 트랜잭션 안에서
  `pg_advisory_xact_lock` 으로 그 일차 접수만 줄을 세웁니다(다른 일차·다른 대회는 기다리지 않음).
- 중복 접수 규칙(같은 대회·같은 부문·같은 종목은 1번)은 그대로입니다. 한 대회에서 개인전과 혼성전은
  각각 접수할 수 있지만, 같은 종목을 다른 일차로 두 번 접수하는 것은 막힙니다.

### 확인 쿼리

```sql
select tournament_name, sort_order, day_label, play_date, capacity, is_open
  from public.kronos_tournament_days order by 1, 2;

select tournament_name, play_date,
       count(*) filter (where status <> '취소') as 접수,
       count(*) filter (where status = '취소')     as 취소
  from public.kronos_championship_entries
 group by 1, 2 order by 1, 2;
```

## 10. 회원 프로필 사진

- **마이페이지** 상단에서 **사진 등록/변경** · **삭제** 를 합니다. 사진이 없으면 이름 첫 글자(이니셜) 원형이 보입니다.
- 고른 사진은 브라우저에서 **200×200 정사각 중앙 크롭 → JPEG(품질 .82)** 로 줄여 저장합니다(보통 5~20KB).
  큰 원본 사진을 그대로 올리지 않으므로 서버 저장 공간을 거의 쓰지 않습니다.
- 등록한 사진은 **상단 로그인 배지(이승민 님 옆)** 와 모바일 메뉴에도 함께 보입니다.
- 저장 위치
  - `add_member_avatar.sql` 실행 전: **이 브라우저(localStorage)** — 이 기기에서 바로 보이고 유지됩니다.
  - 실행 후: **크로노스 서버(DB `kronos_members.avatar_url`)** — 다른 기기에서 로그인해도 같은 사진.
- DB 함수: `kronos_member_avatar_set(p_phone, p_hash, p_avatar_url, p_clear)`
  - `p_avatar_url = 'data:image/jpeg;base64,…'` 저장 · `''` 또는 `p_clear = true` 삭제 · `null` 은 기존 값 유지
  - 휴대폰 번호 + 비밀번호 해시가 모두 맞을 때만 바뀝니다.

## 11. 고객 문의 · 관리자 답변

### 설치

`add_inquiries.sql` 을 SQL Editor 에서 한 번 실행합니다(기존 회원·접수 데이터는 그대로).
문의 테이블은 **RLS 로 직접 접근이 막혀 있고**, 아래 함수로만 읽고 씁니다.

### 회원·비회원 — 홈페이지 [고객지원 · 문의] `문의하기` 폼

- 이름·연락처·이메일(선택)·문의 유형·제목(선택)·문의 내용을 적고 **[문의 접수하기]** 를 누릅니다.
- **로그인 상태**면 이름·연락처·이메일이 자동으로 채워지고, 접수되면
  *"답변은 마이페이지 · 내 문의 내역에서 확인하실 수 있습니다"* 안내가 뜹니다.
- **비회원**도 접수할 수 있고, 이때는 남겨 주신 연락처로 답변합니다.
- 같은 사람이 같은 내용을 1분 안에 두 번 보내면 **한 건으로 처리**합니다(두 번 클릭·새로고침 대비).
- `add_inquiries.sql` 을 아직 실행하지 않았거나 연결이 안 되면 **이 브라우저에 저장**하고 그 사실을 알려 줍니다.

### 회원 — 마이페이지 `내 문의 내역`

- 내가 남긴 문의와 **답변 대기 / 답변 완료** 배지, 관리자 답변 전문이 함께 보입니다.
- 문의 내용의 줄바꿈은 그대로 유지됩니다.

### 관리자 — 💬 문의 관리

- 관리자 모드 툴바의 **[💬 문의 관리]** (또는 명단 모달의 `문의 관리` 탭)을 엽니다.
- 위쪽에 **답변 대기 N건** 안내와 상태 필터(`전체 문의` / `답변 대기` / `답변 완료`), 검색(이름·연락처·제목·내용)이 있습니다.
- 문의 카드마다 **답변 입력창 + [답변 저장]** 이 있어 바로 답변을 남깁니다. 저장하면
  접수자의 마이페이지 · 내 문의 내역에 **즉시** 표시됩니다.
- **[답변 삭제]** (두 번 눌러 확인) 를 누르면 그 문의는 다시 `답변 대기` 로 돌아갑니다.
- **[엑셀 파일 다운로드]** → `크로노스_문의_YYYYMMDD.csv` (번호·접수일시·이름·연락처·이메일·유형·제목·문의내용·상태·답변·답변일시)

### DB 함수

| 함수 | 하는 일 |
| --- | --- |
| `kronos_inquiry_submit(p_name, p_phone, p_email, p_category, p_title, p_content, p_member_phone, p_pw_hash)` | 문의 등록 — 회원이면 휴대폰+비밀번호 해시로 확인해 `is_member=true`, `member_phone` 저장 (비회원은 null) |
| `kronos_my_inquiries(p_phone, p_hash)` | 로그인 회원 본인 문의 + 답변 (`pending_count`·`answered_count` 포함) |
| `kronos_admin_list_inquiries(p_password)` | 관리자 전체 문의 + 답변대기/완료 건수 |
| `kronos_admin_reply_inquiry(p_password, p_id, p_answer)` | 답변 등록·수정 (`status='answered'`, `answered_at` 기록) · 답변을 비우면 `pending` 으로 복귀 |

### 확인 쿼리

```sql
-- 답변 안 한 문의만 보기
select id, created_at, author_name, author_phone, category, title, left(content, 80)
  from public.kronos_inquiries where status <> 'answered' order by created_at;

-- 전체 문의 · 답변
select id, created_at, author_name, author_phone, title, status, answer, answered_at
  from public.kronos_inquiries order by created_at desc;
```

## 12. 전국대회 조편성 — 예선 무작위 · 결선 교차 편성 · 양 사이트 동시 공지

### 설치

`add_tournament_grouping.sql` 을 SQL Editor 에서 한 번 실행합니다.
(`add_admin_roles.sql` 을 먼저 실행해 두면 마스터·직원 규칙을 그대로 쓰고, 아직이면 같은 규칙의 역할 함수를 함께 만듭니다)

### 대회 운영 방식

- **예선 6일 / 결선 3일**. 회원은 접수할 때 **참가 일차만** 고르고 **시간대는 고르지 않습니다.**
- 하루 **4타임**: 오전 `08:00` · `10:00` / 오후 `13:00` · `15:00` (관리자 화면에서 언제든 수정)
- 코스는 **A·B(18홀) / C·D(18홀)**, **조당 최대 4인**.
- 부문은 **남자부(개인전·남) · 여자부(개인전·여) · 혼성부(혼성전)** 3구분.

### 관리자 — 🎲 조편성 관리 탭

관리자 모드 툴바의 **[🎲 조편성 관리]** 또는 명단 모달의 `🎲 조편성 관리` 탭.
**대표자 마스터와 직원용 실무 모두** 사용할 수 있습니다.

1. **대회 · 단계(예선/결선) · 일차**를 고르고, 대상은 **입금완료 / 전체(입금대기 포함)** 중에서 정합니다.
2. **⏱️ 특정 선수 시간 고정(Pin)** — 연맹 임원·소속 선수 등 특정 선수의 시간대를 `08:00`·`10:00`·`13:00`·`15:00`
   중에서 미리 정해 둘 수 있습니다(자동 = 무작위). 고정한 선수는 그 시간·부문 코스에 **먼저** 배치되고,
   **나머지 선수만 Fisher-Yates 무작위**로 빈 자리를 채웁니다.
3. **[🎲 무작위 조편성 실행]** — 부문별로 남/여/혼성을 나눠 4타임 · A·B/C·D · 4인 1조로 자동 배정하고 DB에 저장합니다.
   **[🔁 재추첨]** 으로 다시 섞을 수 있습니다.
4. **타수 입력** — 각 선수 칸의 `타수`에 총타를 넣습니다. **결선 진출** 체크로 수동 보정도 됩니다.
5. **[✅ 상위 50% 자동 선발]** — **일차·부문별로 총타가 낮은 순서**로 절반(올림)을 선발합니다.
   동타는 **입력 순서(백카운트 기준)** 를 유지합니다. 결과는 DB에 저장됩니다.
6. **[📋 통과자 문자 문구 복사]** — *결선 회비 50,000원 입금 안내*와 계좌 안내가 포함된 문자 문구를 만들고,
   아래 칸에서 복사할 수 있습니다. **[⬇ 엑셀(CSV)]** 은 조편성표, **[📇 통과자 명단 CSV]** 는 문자 발송용 연락처 명단입니다.
7. **[🎯 결선 3일 교차 조편성]** — 예선 **오전(am) → 결선 오후(pm)**, **오후 → 오전**,
   예선 **A·B → 결선 C·D**, **C·D → A·B** 로 교차해 결선 1·2·3일차에 나눠 4인 1조로 다시 셔플합니다.
   결선에서도 **시간 고정·수동 이동**이 가능하고, 교차 규칙을 벗어난 건수는 화면에 `교차 규칙 예외 N건`으로 표시됩니다.
8. **수정 · 이동** — 같은 단계·일차·부문 안에서 **선수 이름을 눌러 다른 선수를 누르면 1:1로 자리를 맞바꾸고**,
   **[이동/교체 ▾]** 에서 시간대를 고르면 **빈 자리 또는 새 조로 옮겨** 즉시 저장됩니다.
9. **[📢 크로노스 + 연맹 동시 공지]** — 확정한 조편성표를
   크로노스 홈페이지(공개 `#grouping` 조편성 공지)와 **연맹 홈페이지 알림마당(대회공지)** 에
   **한 번에** 올립니다. 두 행은 한 트랜잭션으로 저장되고, 키·JSON 구조는 알림마당이 읽는 형식 그대로입니다.
   - 연맹 키: `kppgf.notice.<id>` — `{id, cat:'contest', title, body, date, link, pinned, created, updated}`
   - 크로노스 키: `kronos.grouping.notice.<id>` — 같은 내용 + `rows`(조편성 표)
   - **[내리기]** 를 누르면 두 사이트에서 함께 사라집니다.
10. **[🖨 인쇄 미리보기]** · 공개 화면의 **[인쇄 · PDF로 저장]** · **[엑셀(CSV) 다운로드]** 를 지원합니다.

### DB 함수

| 함수 | 하는 일 |
| --- | --- |
| `kronos_grouping_load(p_password, p_tournament_name)` | 조편성 전체 + 4타임/회비/계좌 설정 + 시간 고정 목록 (마스터·직원) |
| `kronos_grouping_settings_save(p_password, p_tournament_name, p_settings)` | 4타임 시간(HH:MM)·결선 회비·계좌 저장 |
| `kronos_grouping_pins_save(p_password, p_tournament_name, p_stage, p_day_label, p_pins)` | 시간 고정 목록을 그 범위 기준으로 통째로 교체 |
| `kronos_grouping_save(p_password, p_tournament_name, p_stage, p_round_no, p_day_label, p_rows)` | 한 범위(대회·단계·회차·일차)의 조편성을 통째로 저장(재추첨·이동 반영) |
| `kronos_grouping_publish(p_password, p_notice)` | 크로노스 + 연맹 동시 공지 (두 행을 한 insert 로) |
| `kronos_grouping_unpublish(p_password, p_id)` | 동시 공지 내리기(두 사이트 함께) |
| `kronos_site_setting_save(p_password, p_items)` | 구장별 PAR(`kronos.tournament.course_pars`)·클럽 대행 전화번호(`kronos.club.agency_phone`) 저장 — **마스터·직원 공용** (허용 키만) |

조편성 표·시간 고정 표는 **RLS 로 anon 직접 접근이 막혀** 있고, 위 함수(비밀번호 해시 검사)로만 읽고 씁니다.

### 확인 쿼리

```sql
select stage, round_no, day_label, division, tee, start_time, course, group_no, slot, member_name, qualified
  from public.kronos_tournament_grouping
 where tournament_name = '제1회 KPPGF × KRONOS 전국 파크골프 선수권대회'
 order by stage, round_no, day_label, division, tee, start_time, group_no, slot;

-- 결선 교차 규칙 위반은 0건이어야 정상 (수동 고정/이동분은 예외로 남습니다)
select * from public.kronos_tournament_grouping
 where stage = 'final' and src_tee is not null and (src_tee = tee or src_course = course);

-- 양 사이트 동시 공지 — 같은 id 로 두 키가 보이면 정상
select key, left(value, 80) from public.kronos_site_content
 where key like 'kppgf.notice.g%' or key like 'kronos.grouping.notice.%'
 order by updated_at desc limit 10;
```

### ⛳ 구장별 PAR 설정 — A·B / C·D 18홀을 직접

[🎲 조편성 관리] → **[⛳ 구장별 PAR 설정]**

- **A·B 구장**(A코스 1~9 · B코스 10~18)과 **C·D 구장**(C코스 1~9 · D코스 10~18)을 탭으로 나누어,
  홀마다 **3 · 4 · 5** 버튼으로 파를 고릅니다. 전반·후반·총 PAR이 실시간으로 계산됩니다.
- 기본값은 기존과 같은 **66타** — `[3,4,3,4,5,3,4,3,4 / 4,3,4,3,5,4,3,4,3]`. 저장 전에는 언제나 기본값이 쓰입니다.
- **[저장]** 은 **대표자 마스터·직원 모두** 가능하며, `kronos_site_content` 의
  `kronos.tournament.course_pars`(`{"AB":[18개],"CD":[18개]}`, 각 값 3|4|5)에 저장됩니다.
  비로그인 화면도 같은 키를 읽으므로 **모든 방문자에게 동일하게** 적용됩니다.
- 저장하면 아래 화면이 한꺼번에 바뀝니다.
  - **A4 스코어카드 인쇄** — 시안 A(1장 1조)·시안 B(1장 2조) 모두 그 조의 구장 PAR 행과
    `PAR 68 (35 + 33)` 같은 총계·OUT/IN 소계가 자동 계산됩니다.
  - **조별 QR 입력** — 홀별 PAR 표기·헤더의 총 PAR, 18홀 완료 시 **파 대비(±파)**
  - **⚖️ 홀 심판 입력** — 그 홀의 **PAR n** 표기와 안내문
  - **실시간 순위표·관리자 순위표** — 구장별 PAR 기준 **±파**(언더/이븐/오버) 열
- 설치: `add_tournament_grouping.sql` **최신본**을 한 번 더 실행합니다(저장 함수 `kronos_site_setting_save` 추가 · 재실행 안전).
  SQL 을 아직 실행하지 않았으면 PAR·전화번호는 그 브라우저에만 저장되고 화면에 안내가 나옵니다.

## 12-1. 🔢 전국대회 1~48그룹 · 📊 실시간 스코어보드 · 🎲 조편성 3버튼

### 그룹 번호 (예선 1~48 · 결선 1~24)

하루 4타임(08:00·10:00·13:00·15:00) × 2코스(A·B / C·D) = **하루 8그룹**입니다.
예선 6일 = **1~48그룹**, 결선 3일 = **결선 1~24그룹**.

```
그룹 = (일차 - 1) × 8 + 타임 × 2 + (C·D ? 2 : 1)
      (타임: 08:00=0, 10:00=1, 13:00=2, 15:00=3)
```

- **A·B 구장이 언제나 앞 번호, C·D 구장이 뒤 번호**입니다(남자부·여자부·혼성부 순서와 무관).
- 예) 1일차 08:00 A·B = `1그룹`, C·D = `2그룹` / 10:00 A·B = `3그룹` … 2일차 08:00 A·B = `9그룹` …
  6일차 15:00 C·D = `48그룹`.
- DB 함수 **`kronos_group_no_of(stage, round_no, day_label, start_time, course, 시간4개)`** 가 같은 식으로 계산하며,
  앱은 `window.KronosGroup.labelOf(...)` 로 같은 값을 씁니다.
- 표시 위치: **조편성표·CSV·조편성 공지·스코어카드 인쇄 헤더·조별 QR 입력·홀 심판 화면·실시간 순위표**
  전부 `9그룹 · A·B 구장` 형태로 나옵니다.

### 공개 실시간 스코어보드 (로그인 없이)

`kronos_grouping_public_leaderboard` 가 필터 7개를 받습니다.

```sql
select public.kronos_grouping_public_leaderboard(
  p_tournament_name => null,   -- null = 공개 ON 인 가장 최근 대회
  p_stage           => '',     -- '' | 'prelim' | 'final'
  p_day             => '',     -- '' | '1일차' … | '결선 1일차' …
  p_group           => 0,      -- 0 = 전체, 1~48(예선) / 1~24(결선)
  p_division        => '',     -- '' | '남자부' | '여자부' | '혼성부'
  p_name            => '',     -- 이름 검색
  p_with_holes      => true    -- false = 목록을 가볍게(홀 타수는 상세에서)
);
```

돌려주는 값에는 `hole_scores`(1~18홀 JSON), `score_src`(referee|qr|csv|admin), `group_no`(조),
`group_label`(`9그룹`), `group_label_no`, `course_label`, `holes_done`, `bc`, `days`(일차 목록)이 들어 있습니다.
연락처·PIN 은 절대 돌려주지 않습니다.

선수 한 명의 **1~18홀 상세**는 `kronos_grouping_public_holes(...)` 로 한 번 더 조회합니다
(대회·단계·회차·일차·부문·오전/오후·코스·타임·조·순번). 공개 ON 인 대회만 응답합니다.

> 화면: 크로노스 [📊 실시간 대회 스코어·순위표] 버튼 → 필터(단계·일차·그룹·부문·이름) →
> **선수 이름을 누르면** 그 자리에서 홀별 타수·PAR·전반/후반 소계·총타·±파·백카운트·입력 출처가 펼쳐집니다.
> 연맹 홈페이지 알림마당 [📊 전국대회 실시간 스코어 · 순위표] 도 **같은 함수**를 읽어 같은 화면을 보여 줍니다(추가 SQL 불필요).

### 🎲 조편성 3버튼

| 버튼 | 동작 |
| --- | --- |
| **🎲 전체 랜덤** | 그 일차·부문 대상자 전체를 **시간 고정 없이** 무작위 3~4명 조편성 |
| **📌 지정 + 랜덤** | [특정 선수 시간 고정]에서 정한 선수만 그 타임에 먼저 배치하고 나머지를 무작위 편성 |
| **✍️ 수동(수기)** | 관리자가 원하는 타임·코스·조에 선수를 직접 배정해 그대로 확정(빈 상태에서도 가능) |

### ⚖️ 동타 · 백카운트 (규정집 제20조)

1. **총타 오름차순**
2. **마지막 코스 합산이 적은 선수가 위** — 36홀 D→C→B, 27홀 C→B, 18홀 후반 9홀(10~18) 합산
3. 그래도 같으면 **마지막 코스의 9번 홀부터 역순**(18홀은 18번 홀부터 1번 홀까지 역순)

### 설치

`add_tournament_grouping.sql` **최신본**을 SQL Editor 에서 **한 번 더** 실행합니다(재실행 안전).
새로 추가되는 것: `kronos_group_no_of` · `kronos_grouping_public_holes` ·
`kronos_grouping_public_leaderboard` 확장(필터 7개 · hole_scores · group_label),
`kronos_referee_day`·`kronos_grouping_score_load` 의 `group_label` 반환.

## 13. ⚖️ 홀 전담 심판 — 18개 홀이 동시에 점수를 채우는 방식

### 개념

예선·결선에서 **A·B 구장 7번 홀 심판**은 하루 종일 자기 **7번 홀 화면만** 켜 두고, 7번 홀을 지나가는
모든 조(1조·2조·3조…)를 순서대로 눌러 **그 조 4명의 7번 홀 타수만** 저장합니다.
1~18번 홀 심판이 각자 자기 홀만 입력하면, 선수가 18홀을 다 돌고 나올 때 **전원 점수와 실시간 순위표가 자동으로 완성**됩니다.
조별 QR 스코어카드 입력과 **같은 표·같은 열(`hole_scores`)** 을 쓰므로 두 방식이 서로 덮어쓰지 않고 합쳐집니다.

### 설치

`add_tournament_grouping.sql` **최신본**을 SQL Editor 에서 한 번 더 실행합니다(재실행 안전).
같은 파일에 심판 함수 5개가 함께 들어 있습니다.

### 링크 만들기 (관리자 — 대표자 마스터 · 직원 모두)

[🎲 조편성 관리] → **[⚖️ 홀 전담 심판 링크/PIN]**

- **구장**(A·B / C·D)과 **홀**(1~18 또는 *1~18홀 전체 · 링크표*)을 고릅니다. 일차는 화면에서 고른 일차 그대로입니다.
- 심판 전용 URL: `https://kronosparkgolf.com/?referee=1&comp=<대회키>&day=<일차>&course=<AB|CD>&hole=<1..18>`
  - **대회키**는 대회 이름에서 계산되는 8자리(예: `4QB0CHUR`)입니다. 같은 대회는 언제나 같은 키가 나옵니다.
- **홀 심판 PIN 4자리**는 대회키·일차·구장·홀에서 계산됩니다(예: 1일차 A·B 7번 홀 → `2279`). 홀마다 다릅니다.
- **[링크+PIN 복사]** — 한 홀 또는 18홀 전체를 문자·카톡으로 바로 보낼 수 있게 복사합니다.
- **[🖨 심판용 홀별 링크표 A4 인쇄]** — A4 한 장에 18개 홀의 **QR · 링크 · PIN** 을 표로 인쇄합니다.
  홀 심판에게 자기 줄을 오려서 주면 됩니다(현장에서 QR을 찍으면 그 홀 화면이 바로 열립니다).

### 현장 사용 (심판 휴대폰)

1. 링크를 열면 **「A·B 구장 7번 홀 심판 전용」** 화면이 뜨고 사이트는 가려집니다.
2. **PIN 4자리**(또는 대회 본부 관리자 비밀번호)를 넣으면 그 일차·그 구장의 **모든 타임·모든 조**가 순서대로 뜹니다.
   - 배지: `미입력` / `3/4 입력` / `입력완료` — 조를 마칠 때마다 자동으로 바뀝니다.
3. 조를 누르면 **그 조 4명의 이름과 그 홀 타수 칸만** 크게 뜹니다. 야외에서 장갑을 낀 채 누를 수 있도록
   `−` / `＋` 버튼(66px)과 숫자 직접 입력을 함께 두었습니다(엔터로 다음 선수).
4. **[7번 홀 저장 & 다음 조]** — 그 조 4명의 `hole_scores["7"]` 만 DB에 **원자적 병합**되고,
   **총타 · 진행 홀수 · 백카운트(18→1)** 가 즉시 다시 계산되어 **실시간 순위표**와 **본부 조편성표**에 바로 반영됩니다.
   저장하면 다음 조가 자동으로 열립니다. 잘못 넣었을 때는 칸을 비우고 저장하면 **그 홀만** 지워집니다.

### 🔒 전송 후 잠금 (심판 PIN 은 1회만)

- 심판이 **한 번 전송한 홀은 그 조·그 홀에 점수가 남고, 같은 심판 PIN 으로는 다시 고칠 수 없습니다.**
  다시 보내면 `ALREADY_LOCKED` 로 거절되고 기존 점수는 그대로 유지됩니다(`kronos_referee_hole_submit`).
- 심판 화면에서도 **이미 전송한 조는 입력칸이 잠기고** `🔒 본부 전송 완료 · 수정은 대회 본부(마스터/직원)에게 요청하세요`
  안내가 뜹니다(일부만 입력된 조는 전송된 선수만 잠기고 빈 선수만 입력할 수 있습니다).
- 수정은 **대표자 마스터·직원용 실무**만 합니다 — 관리자 [🎲 조편성 관리] 표에서 선수의 **[🕳 1~18홀]** 을 눌러
  홀별 타수를 조회·수정·저장하면 총타와 백카운트가 다시 계산됩니다(`kronos_admin_update_hole_score`, `score_src='admin'`).

### 절대 지켜지는 것

- **조별 QR 입력과도 합쳐집니다.** QR 화면은 불러온 뒤 그대로 비어 있는 홀을 보내지 않고,
  사용자가 지운 홀만 `null` 로 보내므로, QR 스코어카드로 18홀을 넣어도 홀 심판이 먼저 넣은 그 홀 점수는 남습니다.
- 7번 홀 심판과 8번 홀 심판이 **동시에** 저장해도 서로의 점수를 지우지 않습니다.
  저장 함수는 `SELECT … FOR UPDATE` 로 그 선수 행을 잠그고, `jsonb_set(hole_scores, '{7}', …)` 로
  **해당 홀 키 하나만** 병합합니다(다른 홀 1~6·8~18은 그대로).
- 심판은 **자기 홀**만 쓸 수 있습니다(PIN 이 대회·일차·구장·홀에 묶여 있음). 선수 이름은 PIN 을 넣어야 보입니다.
- DB에는 `score_src = 'referee'` 로 기록되어 조편성표에 `홀심판` 배지와 진행 홀수가 표시됩니다.

### DB 함수

| 함수 | 하는 일 |
| --- | --- |
| `kronos_referee_comp_key(p_name)` | 대회 이름 → 8자리 대회키 (URL 의 `comp=` 값) |
| `kronos_referee_pin(p_comp, p_day, p_course, p_hole)` | 대회키·일차·구장·홀 → 4자리 심판 PIN (앱과 같은 식) |
| `kronos_referee_hole_load(p_comp, p_day, p_course, p_hole, p_pin, p_password)` | 그 일차·구장의 모든 조 + 그 홀 입력 상태 (PIN 검사) |
| `kronos_referee_hole_submit(p_comp, p_day, p_course, p_hole, p_pin, p_password, p_rows)` | 그 조 4명의 그 홀 타수만 원자적 병합 + 총타·백카운트 재계산 |

`kronos_referee_comp_key` · `kronos_referee_pin` · `kronos_referee_day`(내부용)는 anon 실행이 막혀 있고,
심판 조회·저장 함수만 anon 에게 열려 있습니다(PIN 검사는 함수 안에서).

### 확인 쿼리

```sql
-- 심판 링크 만들 때 쓰는 대회키 / 1일차 A·B 7번 홀 PIN
select public.kronos_referee_comp_key(tournament_name) as comp,
       public.kronos_referee_pin(public.kronos_referee_comp_key(tournament_name), '1일차', 'AB', 7) as hole7_pin
  from (select distinct tournament_name from public.kronos_tournament_grouping) t;

-- 홀 심판 입력 현황 (7번 홀): 조별로 4명이 다 들어왔는지
select day_label, course, start_time, group_no, division,
       count(*) filter (where hole_scores ? '7') as hole7_done
  from public.kronos_tournament_grouping
 where tournament_name = '제1회 KPPGF × KRONOS 전국 파크골프 선수권대회' and day_label = '1일차'
 group by 1,2,3,4,5 order by 3,4;
```

## 14. ⛳ 클럽 · 월례회 스마트 조편성 & 스코어카드 (4번째 고객 가치)

홈페이지 상단 **[클럽 조편성]** 메뉴 또는 `#club` 섹션에서 씁니다. **크로노스 회원 로그인 후 무료**이고,
참가 **40명(10조)까지** 그대로 쓸 수 있습니다. 화면 상단에는 **KPPGF 공식 대행업체 KRONOS** 원스톱 대행
안내 배너와 **상담 전화번호**(기본 `010-3803-1110`, 관리자 수정 가능)가 표시됩니다.

### 하는 일

1. **총무 1명만 로그인** — 모임 이름 · 홀수(18/27/36) · 9홀 단위 코스 조합(A·B·D, A·B·A·B …) ·
   명단(한 줄에 `이름` 또는 `이름, 소속`)을 넣고 **조편성 방식 3가지** 중 하나를 고릅니다.
   **🎲 전체 랜덤**(누르면 바로 실행) · **📌 지정 + 랜덤**(원하는 선수를 1조·2조… 원하는 자리에 고정 → 나머지만 무작위) ·
   **✍️ 수동(지정) 조편성**(총무가 모든 선수를 직접 배정한 뒤 **[✅ 수동 조편성 확정]**).
   파크골프 규정상 **1~2명 조는 만들지 않습니다**(6명부터, 3명·4명 조만 — 수동 확정 시에도 1~2명 조면 경고하고 확정하지 않음).
   1조=A1, 2조=A2 … **샷건 출발 홀** 자동 배정.
2. **스코어카드 인쇄 — A4 4면 반접기 한 가지**(1장 = 1조 · 9홀×4면). A4 세로 한 장을 십자로 반 접어 쓰며,
   18홀은 1·2면, 27홀은 1·2·3면, 36홀은 4면을 모두 씁니다(남는 면은 공란 표). **여분(빈 칸) 예비 카드 1~2조**도 같은 양식.
   카드에는 KRONOS 엠블럼·워드마크, **조별 QR 1개 + PIN 4자리**, 출발 홀 강조, 위 `正` 보조 + 아래 숫자 칸,
   **PAR 공란(수기)**, 선수 이름만 1줄(번호·소속 없음), 4면 표 영역 안의 십자 접기 점선,
   하단 서명칸 4개(조편성된 선수 이름 + 본인 서명), `공식 협력 (사)대한프로파크골프연맹 | KRONOS`.
   (예전 큰 판 A4·반절 A5·포켓 A6 인쇄 선택은 없어졌고, 지난 이용기록의 `a4/a5/a6` 값만 표시용으로 남습니다.)
3. **경기 후 집계** — 조장이 카드 QR(`?club_score=1&c=모임코드-조번호`)을 찍어 **로그인 없이 PIN 4자리로 우리 조만**
   홀별 또는 총타만 입력 / 총무는 화면에서 총타만 입력(홀별 입력도 가능, 동타 백카운트용) /
   **대타 이름 수정** / **[+ 당일 추가 선수/조 등록]**.
4. **순위 자동 계산** — 총타 오름차순, 동타는 **마지막 코스의 마지막 홀 → 첫 홀(백카운트)**.
   타수 미입력·0타·불참은 **`불참 · 순위 외`** 로 맨 아래. **[🏆 순위표·시상표 A4 인쇄]**, **[📋 카톡 공유용 복사]**, **[📊 엑셀(CSV)]**.
5. **관리자 [⛳ 클럽 월례회 이용기록]** — 대표자 마스터·직원 모두. 이용 회원명·연락처·모임명·인원·홀수·코스·일시·
   인쇄 방식(**반접기A4**)·실행 종류(조편성/인쇄/집계)를 조회하고 **CSV**로 내려받습니다.
6. **40명 초과 승인 코드** — 40명을 넘겨 입력하면 승인 코드 입력칸이 뜨고, 관리자가
   **[🔓 40명 초과 승인 코드 발급]**(회원 지정 또는 공용 · 최대 인원 기본 120명 · 사용 횟수)으로 코드를 만들어 줍니다.
   코드는 `kronos_club_codes` 에 남고 **[해제]** 로 즉시 막을 수 있습니다.
7. **KPPGF 공식 대행 KRONOS 홍보** — `#club` 상단 배너와 40명 초과 안내 박스에
   **사단법인 대한프로파크골프연맹(KPPGF) 공식 대행업체 KRONOS** 안내와 상담 전화번호가 나옵니다.
   전화번호는 **[⛳ 클럽 월례회 이용기록]** 탭의 **📞 KPPGF 공식 대행 상담 전화번호**에서
   대표자 마스터·직원 누구나 바꿀 수 있고, `kronos_site_content` 의 `kronos.club.agency_phone` 에 저장되어
   모든 방문자 화면에 바로 반영됩니다(`tel:` 링크 포함).

### DB 함수

| 함수 | 하는 일 |
| --- | --- |
| `kronos_club_meet_save(p_phone, p_hash, p_meet, p_approval_code)` | 모임·조·참가자 저장(모임코드 6자리 발급). 40명 초과 시 승인 코드 필요 |
| `kronos_club_meet_load(p_meet_code, p_phone, p_hash)` | 총무가 자기 모임·타수를 다시 불러오기 |
| `kronos_club_meet_scores_save(p_meet_code, p_phone, p_hash, p_rows, p_approval_code)` | 총무 간편 입력(총타/홀별·대타 이름·당일 추가) |
| `kronos_club_group_load(p_code, p_pin)` | 조장 QR — PIN 맞으면 그 조만 조회(로그인 불필요) |
| `kronos_club_group_submit(p_code, p_pin, p_rows)` | 조장 저장 — 자기 조 이름(대타)/총타/홀별만 |
| `kronos_club_usage_log(...)` | 이용기록 1줄 저장(회원 로그인 필요) |
| `kronos_club_code_check(p_code)` | 승인 코드가 살아 있는지 확인(anon 허용 · 인원은 바꾸지 않음) |
| `kronos_club_admin_list(p_password)` | 관리자 이용기록·발급 코드 목록(마스터+직원) |
| `kronos_club_admin_code_issue(p_password, p_member_phone, p_label, p_max_players, p_max_uses)` | 승인 코드 발급 |
| `kronos_club_admin_code_revoke(p_password, p_code)` | 승인 코드 해제 |
| `kronos_club_group_pin(p_meet_code, p_group_no)` | 모임코드+조 → 4자리 PIN (내부용 · anon 차단) |

네 표(`kronos_club_events` · `kronos_club_meets` · `kronos_club_players` · `kronos_club_codes`)는 **RLS 로 anon 직접 접근이 막혀**
있고 위 함수로만 읽고 씁니다. 조장 PIN 으로는 **자기 조**만 바뀌고 다른 조·다른 모임은 건드릴 수 없습니다.

### 확인 쿼리

```sql
-- 최근 이용기록
select created_at, member_name, member_phone, meet_name, player_count, hole_count, course_combo, layout, action
  from public.kronos_club_events order by created_at desc limit 20;

-- 모임별 인원·조
select m.meet_code, m.meet_name, m.hole_count, m.courses, m.group_count, m.player_count
  from public.kronos_club_meets m order by m.created_at desc limit 20;

-- 승인 코드
select code, member_phone, max_players, max_uses, used_count, active from public.kronos_club_codes;

-- 조장 PIN (모임코드 KR26A7 의 3조)
select public.kronos_club_group_pin('KR26A7', 3);
```

## 15. 동작 방식 (참고)

- 페이지를 열면 `GET /rest/v1/kronos_site_content?select=key,value`로 저장된 문구를 불러와
  `data-edit-key`가 붙은 요소를 치환합니다. 저장된 값이 없으면 HTML 원래 문구가 그대로 보입니다.
- **🎄 시즌 스페셜 테마**는 같은 테이블의 `kronos.season.theme` 키(`xmas` | `normal`)로 켜고 끕니다.
  관리자 바의 **[🎄 시즌 테마]** 스위치(대표자 마스터 전용)를 누르면 `kronos_site_content_save` 로 저장되어
  모든 방문자 화면에 바로 적용되고, 키가 없으면 크리스마스 테마가 켜진 상태(시험 운영)로 보입니다.
  끄면 상단 로고 산타모자·시즌 배지·눈송이가 모두 사라지고 딥네이비·골드 원래 화면으로 돌아갑니다.
- 첫 화면 히어로 바로 아래 **동그란 바로가기(QUICK LINK)** 6개는 별도 저장 값 없이 HTML·CSS로만 동작하며
  (검색창 없음), 누르면 해당 섹션으로 부드럽게 이동합니다. 룰·벌타 / 맞춤진단은 `#value-tools` 탭까지 함께 엽니다.
- 회원가입·로그인·주소 변경·회원정보 수정·프로필 사진은 함수(`/rest/v1/rpc/…`) 호출로 처리하고,
  비밀번호는 HTTPS 로 그대로 보낸 뒤 **서버(DB)에서 bcrypt** 로 저장합니다. 브라우저에는
  비밀번호 대신 **만료되는 세션 토큰(14일)** 만 둡니다(로그아웃 시 서버에서 즉시 폐기).
- DB에 연결할 수 없을 때는 예전처럼 `localStorage`로 동작하며(오프라인 모드),
  연결되면 DB가 우선입니다.

## 16. 🏆 명예의 전당 참여 순위 — 비공개 회원 포함 전체 회원 서버 집계

### 설치

`add_participation_ranking.sql` 을 SQL Editor 에서 실행합니다(재실행 안전 · 테이블·데이터는 그대로).
2026-12-04 운영 DB에 적용 완료되어 있습니다.

### 함수

`public.kronos_participation_ranking(p_period text default 'year')` → `jsonb` (SECURITY DEFINER)

```bash
curl -s -X POST "https://pcfthkmrmffhkmfoebep.supabase.co/rest/v1/rpc/kronos_participation_ranking" \
  -H "apikey: sb_publishable_az1xgCI-…" -H "Content-Type: application/json" \
  -d '{"p_period":"year"}'
```

브라우저(사이트 코드)에서는 이렇게 부릅니다.

```js
const r = await fetch(SUPABASE_URL + '/rest/v1/rpc/kronos_participation_ranking', {
  method: 'POST',
  headers: { apikey: PUB_KEY, 'Content-Type': 'application/json' },
  body: JSON.stringify({ p_period: mode })   // 'year' | 'month' | 'all'
});
const data = await r.json();                  // { ok, period, rows:[{rank,name,club,entries,records,total}], ... }
```

### 집계 기준

| 항목 | 기준 |
| --- | --- |
| 대회 참가 확정 | `kronos_championship_entries` 에서 `status <> '취소'` **그리고** `payment_status = 'paid'`(입금완료) |
| 라운드 기록 | `kronos_records` 의 **모든 행** — 공개 동의(`is_public`) 여부와 무관(비공개 회원 포함) |
| 합산 | 참가 확정 횟수 + 라운드 기록 횟수 |
| 동점 | 라운드 기록이 많은 회원이 위 → 이름 가나다순 |
| 제외 | 탈퇴회원(`withdrawn_at` 있음 / 이름 `탈퇴회원`), 합산 0인 회원 |
| 기간 `year` | 한국시간 1월 1일 ~ 12월 31일 |
| 기간 `month` | 한국시간 1일 ~ 말일 |
| 기간 `all` | 전체 |
| 기간 판정 날짜 | 대회 → `coalesce(tournament_date, 입금확인일(paid_at), 접수일(created_at))` · 기록 → `played_on` |
| 그 밖의 값/빈 값 | `year` 로 처리 |

### 돌려주는 값 (개인정보 없음)

`rank`, `name`, `club`, `entries`, `records`, `total` + 요약(`member_count`, `totals`).
**전화번호·이메일·생년월일·주소·비밀번호 해시·회원키는 반환하지 않습니다.** 최대 500명까지.

### 확인 쿼리

```sql
select public.kronos_participation_ranking('year');   -- 올해
select public.kronos_participation_ranking('month');  -- 이번 달
select public.kronos_participation_ranking('all');    -- 전체 기간
```

> 대회 접수 0건 · 라운드 기록 0건이면 `rows: []` 가 정상입니다(집계할 실적이 없음).

---

## 👷 스태프·노무 — `add_staff_labor_20261210.sql`

전국대회·행사의 **1일 일용직 스태프**를 QR로 받는 시스템입니다.
`kppgf.org`·`kronosparkgolf.com` 두 사이트 관리자 툴바 **[👷 스태프·노무]** 에서 열고, 같은 파일을 두 사이트에서 함께 씁니다(`site` 컬럼으로 분리).

### 설치

1. `supabase/add_admin_sms_logs.sql` 이 먼저 설치되어 있어야 합니다(급여명세서 문자 이력 연결).
2. Supabase → SQL Editor → `supabase/add_staff_labor_20261210.sql` 전체를 붙여넣고 RUN (여러 번 실행해도 안전)
3. 관리자 로그인 → **[👷 스태프·노무]** → 새 대회·행사 등록 → **📱 QR 만들기**

### 만드는 것

| 종류 | 이름 | 설명 |
|---|---|---|
| 표 | `staff_events` | 대회·행사 1건 — 사업주/지급처(갑)·대표자·근무기간·기본 직군·근무시간·일당 |
| 표 | `staff_contracts` | 1일 일용직 전자근로계약서 — 손가락 서명(PNG Data URL)·계좌·주민번호(선택)·고용보험 0.9% 동의 |
| 표 | `staff_attendance` | 계약자 1명 × 근무일 1행 — 출근/퇴근 시각, 관리자 보정 사유·보정자 |
| 표 | `staff_pay_sms_logs` | 급여명세서 문자 발송 증빙 — 발송 일시·수신자·전문·방식·역할 |
| 확장 | `admin_sms_logs` | `sms_payload`(수신자별 개인화 문구)·`ref_id`(행사 id) 추가 — 유료 문자 API 일괄 발송 대비 |
| RPC | `staff_event_public` · `staff_contract_submit` · `staff_checkin_scan` · `staff_checkin_status` | QR(익명) 전용 — 해당 event_id 범위만 |
| RPC | `staff_event_list` · `staff_event_upsert` · `staff_event_delete` · `staff_contract_list` · `staff_contract_get` · `staff_attendance_list` · `staff_attendance_adjust` | 관리자 — `p_admin_token` 을 기존 `kronos_admin_role` / `kppgf_admin_role` 로 검증 |
| RPC | `staff_log_pay_sms` · `staff_payroll_sms_log` · `staff_payroll_sms_list` · `staff_evidence_search` | 문자 발송 증빙·일괄 발송 준비·증빙 보관함 검색 |

### 안전장치

- 네 표 모두 **RLS 활성 + `revoke all from anon, authenticated`**, 허용 정책 없음 → `SECURITY DEFINER` RPC로만 접근합니다.
- 공개 QR RPC는 **해당 행사 정보와 본인 계약만** 다룹니다. 다른 스태프의 주민번호·계좌는 돌려주지 않습니다.
- 행사 삭제는 **논리삭제(`status='deleted'`)** 만 — 서명 계약서·출퇴근·문자 발송 기록은 증빙으로 남습니다(노동청 감사 대비).
- 관리자 비밀번호를 새로 만들지 않고 기존 사이트 관리자 역할 함수에 위임합니다.

### 확인 쿼리

```sql
select site, title, host_name, work_start_date, status from public.staff_events order by created_at desc limit 10;
select count(*) as contracts from public.staff_contracts;
select count(*) as attendance from public.staff_attendance;
select count(*) as pay_sms from public.staff_pay_sms_logs;
```

---

## 🔐 장부 2차 비밀번호 — 대표자(마스터)만 설정·변경 (2026-12-10 패치)

수입·지출 웹 장부의 **2차 비밀번호 최초 설정·변경**은 이제 **1차 관리자가 대표자(마스터)일 때만** 됩니다.
사무국장·직원(staff) 로그인으로는 설정 화면이 열리지 않고 안내만 보이며, DB 함수도 같은 규칙으로 막습니다.

- 이미 `add_accounting_ledger_20261210.sql` 을 실행한 곳: **`patch_accounting_master_only_20261210.sql`** 을 한 번 실행하면 함수가 교체됩니다(멱등).
- 새로 설치하는 곳: `add_accounting_ledger_20261210.sql` 안에 이미 반영되어 있어 패치 파일은 필요 없습니다.
- 확인: `select pg_get_function_arguments(p.oid) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='accounting_set_passwords';` → `p_admin_token` 이 보이면 정상

### 🔗 열람 전용 주소 `?ledger=1`

회장님·감사님께 **장부만** 보여 드리는 주소입니다(홈페이지·관리자 툴바 숨김 · `noindex, nofollow`).

- `https://kppgf.org/?ledger=1` · `https://kronosparkgolf.com/?ledger=1`
- 1차 관리자 로그인 없이 **장부 2차 비밀번호**로 들어옵니다. 그 비밀번호의 역할(마스터·사무국장·총무·열람전용)만큼만 보입니다.
- 이 주소에서는 **2차 비밀번호 설정·변경 화면을 열지 않습니다** — 미설정이면 '대표자 마스터가 먼저 설정해야 합니다' 안내만 나옵니다.
- 관리자 장부 화면의 **[🔗 열람 전용 링크]** 버튼으로 주소를 복사해 보내면 됩니다.
- 장부 2차 세션은 **sessionStorage** 에만 보관합니다 — 브라우저/탭을 닫으면 자동 잠금되고, 1차 관리자 로그인이 바뀌거나(마스터↔직원) 로그아웃되면 즉시 다시 잠깁니다. 장부 상단 **[🔒 장부 잠금]** 으로 원할 때 바로 잠글 수 있습니다.
- 위 `accounting_login` 패치(`p_admin_token` 선택 인자)가 함께 적용되어야 이 주소가 동작합니다.
