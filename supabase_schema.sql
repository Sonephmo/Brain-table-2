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
    created_at timestamptz not null default now()
);
create index if not exists idx_trials_session on public.attention_cat_trials (session_id, game_id);

-- 2) 게임 1개 단위 결과 (점수/원지표)
create table if not exists public.attention_cat_game_results (
    session_id text not null,
    participant_id text not null,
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

-- 3) 3게임 완주 후 최종 유형 리포트 (전체 JSON)
create table if not exists public.attention_cat_final_reports (
    session_id text primary key,
    participant_id text,
    report jsonb not null,
    created_at timestamptz not null default now()
);

-- RLS: anon 키로는 "쓰기만" 허용 (부스 키오스크가 결과를 올리기만 하고 읽지는 못하게)
alter table public.attention_cat_trials enable row level security;
alter table public.attention_cat_game_results enable row level security;
alter table public.attention_cat_final_reports enable row level security;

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
