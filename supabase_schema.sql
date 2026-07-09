-- 어텐션캣 데이터 저장 테이블 — Supabase SQL Editor에서 1회 실행
-- (컬럼명은 개발팀용 명세 4-1 / CSV 헤더와 동일한 snake_case)

-- 1) 시행 단위 로그 (사용자 입력값 — 게임 1개당 ~100행)
create table if not exists public.attention_cat_trials (
    id bigint generated always as identity primary key,
    participant_id text not null,
    session_id text not null,
    game_id text not null,                 -- selective | inhibition | interference
    block_id text,                         -- pre | train_1 | train_2 | train_3 | post
    block_position text,                   -- early | middle | late
    difficulty_level int,
    trial_index int,
    stimulus_id text,
    target_status text,
    congruency text,
    expected_movement_type text,
    movement_type text,
    response_type text,                    -- correct | miss | false_alarm | ...
    response_count int,
    stimulus_onset_ms double precision,
    response_timestamp_ms double precision,
    reaction_time_ms double precision,
    tracking_lost boolean default false,
    input_mode text default 'gesture',     -- gesture(동작인식) | zone(구역판정)
    created_at timestamptz not null default now()
);
create index if not exists idx_trials_session on public.attention_cat_trials (session_id, game_id);
-- 이미 이 테이블을 만든 적이 있다면(input_mode 컬럼 추가 전) 아래 줄로 마이그레이션한다
alter table public.attention_cat_trials add column if not exists input_mode text default 'gesture';

-- 2) 게임 1개 단위 결과 (점수/원지표)
create table if not exists public.attention_cat_game_results (
    session_id text not null,
    participant_id text not null,
    nickname text,
    game_id text not null,
    score numeric,
    highest_level_reached int,
    pre_score numeric,
    training_score numeric,
    post_score numeric,
    change_score numeric,
    raw_metrics jsonb,
    early_late jsonb,
    created_at timestamptz not null default now(),
    primary key (session_id, game_id)
);
-- 이미 이 테이블을 만든 적이 있다면(nickname/input_mode 컬럼 추가 전) 아래 줄로 마이그레이션한다
alter table public.attention_cat_game_results add column if not exists nickname text;
alter table public.attention_cat_game_results add column if not exists input_mode text; -- gesture | zone | mixed

-- 3) 3게임 완주 후 최종 유형 리포트 (전체 JSON)
create table if not exists public.attention_cat_final_reports (
    session_id text primary key,
    participant_id text,
    report jsonb not null,
    created_at timestamptz not null default now()
);

-- 4) 닉네임+PIN 로그인 계정 — 로컬(data/users.json)이 로그인 판정의 진실 원천이고,
--    이 테이블은 로그인 성공 후 클라이언트가 시도하는 연구용 백업 미러링일 뿐이다
--    (AuthService.ts 참고, 실패해도 로그인 흐름에 영향 없음).
create table if not exists public.attention_cat_users (
    nickname text primary key,
    pin text not null,
    participant_id text not null,
    created_at timestamptz not null default now(),
    last_login_at timestamptz not null default now()
);

-- RLS: anon 키로는 "쓰기만" 허용 (부스 키오스크가 결과를 올리기만 하고 읽지는 못하게)
alter table public.attention_cat_trials enable row level security;
alter table public.attention_cat_game_results enable row level security;
alter table public.attention_cat_final_reports enable row level security;
alter table public.attention_cat_users enable row level security;

create policy "anon insert trials" on public.attention_cat_trials
    for insert to anon with check (true);
create policy "anon insert game_results" on public.attention_cat_game_results
    for insert to anon with check (true);
create policy "anon update game_results" on public.attention_cat_game_results
    for update to anon using (true) with check (true);
create policy "anon insert final_reports" on public.attention_cat_final_reports
    for insert to anon with check (true);
create policy "anon update final_reports" on public.attention_cat_final_reports
    for update to anon using (true) with check (true);
create policy "anon insert users" on public.attention_cat_users
    for insert to anon with check (true);
create policy "anon update users" on public.attention_cat_users
    for update to anon using (true) with check (true);
