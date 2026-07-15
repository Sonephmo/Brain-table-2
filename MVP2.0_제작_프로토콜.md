# MVP 2.0 제작 프로토콜 (브레인테이블 v2 / 어텐션캣)

## 1. 실행 방법

**요구사항:** Node.js + npm

```bash
npm install
```

**개발 서버 실행 (부스 현장에서 실제로 쓰는 방식):**
```bash
npm run dev       # vite/config.dev.mjs, http://localhost:8080
```

**프로덕션 빌드 + 미리보기:**
```bash
npm run build      # vite/config.prod.mjs → dist/
npm run preview    # 빌드 결과물을 로컬 서버로 구동 (역시 8080)
```

⚠️ **중요:** `dist/`를 Nginx/정적 호스팅 등 일반 웹서버에 올리면 안 된다. 로그인, 결과 저장, AI Tip이 전부 `vite/*.mjs` 미들웨어(POST `/api/...`)로 동작하므로, 반드시 `npm run dev` 또는 `npm run preview`로 Node 서버를 띄운 채로 운영해야 한다. 이 프로젝트는 로컬 우선(local-first) 키오스크 앱이며 인터넷 연결 없이도 전체 흐름이 동작해야 한다.

**환경변수 (선택사항):** `.env.local.example`을 `.env.local`로 복사 후 채움
- `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` — 없으면 로컬 저장만 동작 (게임 진행에는 영향 없음)
- `ANTHROPIC_API_KEY` — 없으면 "AI의 Tip" 문구가 유형 설명 마지막 문장으로 자동 대체됨

**브라우저:** `localhost:8080` 접속 → 웹캠 권한 허용 → 풀스크린(F11) 권장. 웹캠이 없거나 인식이 안 돼도 키보드로 전체 진행 가능(`KeyboardFallback`, Space 키로 각 단계 강제 통과 등).

---

## 2. 폴더/파일 구조

```
src/
  scenes/          # Boot→Preload→Login→Intro→GameSelect→CameraCheck(튜토리얼)→CognitiveGame→SessionEnding→(GameSelect|Result)
  config/          # game1/2/3Config(자극 풀·난이도표), gameRegistry, sessionConfig(블록/시행 상수), scoring 설정
  systems/
    trial/         # TrialRunner, TrialLogger, ResponseWindow — 시행 단위 로그 엔진
    session/       # SessionRunner, AdaptiveDifficultyController — 블록 진행 + 난이도 사다리
    report/        # scoring.ts, typing.ts, ReportBuilder, DataExporter(저장), aiTip.ts, csv.ts
    renderers/     # 게임별 자극 렌더러 (GameARenderer/GameBRenderer/FlankerRenderer/SimpleStimulusRenderer)
    auth/          # AuthService (로그인)
  input/           # CameraService, MediaPipeService, GestureService, HandLandmarkerService, PlayerMapper, KeyboardFallback
  ui/              # HandCursor, WalkingCat, CatShadow, LoadingOverlay
  game/            # constants(SCENES/GAME_WIDTH·HEIGHT/LAYER_DEPTH), SessionStore, eventBus, MusicService
vite/
  config.dev.mjs / config.prod.mjs   # 미들웨어 3개 등록
  save-data-plugin.mjs               # POST /api/save-data → data/ 폴더에 CSV/JSON 저장
  user-store-plugin.mjs              # POST /api/login, /api/record-play → data/users.json
  ai-tip-plugin.mjs                  # POST /api/ai-tip → Anthropic 호출 (서버 전용 키)
assets/                # Figma 원본 에셋 + Code.md(좌표/스펙 명세) — 게임별 하위 폴더(1_0 Main title, 2 Main select, Game A/B/C, report)
public/assets/         # 위 assets가 실제 로드되는 경로로 복사된 것 (PreloadScene이 여기서 로드)
data/                  # gitignore됨. 로컬 저장 결과 — 참가자별 폴더 + users.json
supabase_schema.sql    # Supabase 연동 시 필요한 테이블 스키마 (선택)
Braintablev2.md, *.docx  # 기존 기획/개발 지침 원본 문서
```

**핵심 원칙:** 파일시스템 쓰기·비밀키 사용·외부 API 호출이 필요한 기능은 항상 새 `vite/*.mjs` 미들웨어로 만들고 `config.dev.mjs`/`config.prod.mjs` 양쪽에 등록한다. 브라우저(클라이언트 코드)에서 직접 이런 작업을 시도하지 않는다.

---

## 3. 콘텐츠 3종 구성

| game_id | 게임명 | 참고 주의기능 | 핵심 행동 |
|---|---|---|---|
| `selective` | 장난치기: 인간과 놀기 | 단순선택주의 | 목표 장난감(파란 깃털 낚싯대)에만 만세 반응 |
| `inhibition` | 햇살 명당 탐험 | 억제지속주의 | Go 자극은 밟기 반응, No-Go 자극(웅덩이 등)은 정지 |
| `interference` | 사냥하기 | 간섭선택주의 | 주변 쥐 무시하고 가운데 쥐 방향만 보고 좌/우/상/하 반응 |

각 게임은 동일하게 **5블록 구조**로 진행된다 (`sessionConfig.ts`):

`PRE_MEASURE(40s, 고정조건) → TRAIN_1(40s) → TRAIN_2(40s) → TRAIN_3(40s) → POST_MEASURE(40s, 고정조건)`

- 자극 간격 2초 고정 → 블록당 정확히 20 trial, 게임당 100 trial
- 본 훈련 1~3단계만 적응형 난이도(level 1~3), 사전/사후 측정은 항상 level 0 고정
- 본 게임 진입 전 인터랙티브 그림 튜토리얼(`CameraCheckScene`)을 반드시 통과해야 함 — 얼굴 위치→기본자세→(게임별) 목표반응/억제연습 또는 좌우상하 연습

---

## 4. 데이터 저장 방식

**두 경로로 동시 저장** (`DataExporter.ts`), 어느 한쪽이 실패해도 게임 진행은 막지 않는다(fire-and-forget):

1. **로컬 (`data/` 폴더, 유일한 진실 원천)** — `/api/save-data` 미들웨어를 통해:
   - `data/<닉네임_participantId>/<session_id>/<game_id>.csv` — trial-level 로그
   - `data/<닉네임_participantId>/<session_id>/<game_id>_result.json` — 게임별 점수/raw metric
   - `data/<닉네임_participantId>/<session_id>/final_report.json` — 3게임 완료 후 최종 리포트
   - `data/users.json` — `{ 닉네임: { pin, participantId, createdAt, lastLoginAt, lastPlayedGame, lastPlayedAt } }`
2. **Supabase (선택, 백그라운드 미러링)** — `.env.local`에 키가 설정된 경우만 `attention_cat_trials` / `attention_cat_game_results` / `attention_cat_final_reports` 테이블에 upsert. 설정 없으면 조용히 건너뜀. 절대 로컬 저장이나 게임 진행을 블로킹하지 않음.
3. **localStorage 백업** — 최종 리포트는 탭이 닫혀도 유실되지 않도록 `attention_cat_report_<session_id>` 키로도 저장.

Trial-level 로그 필드: `participant_id, session_id, game_id, block_id, trial_id, difficulty_level, stimulus_id, target_status, congruency, stimulus_onset_time, response_time_stamp, reaction_time_ms, movement_type, response_type, block_position` 등 (개발팀용 명세 4-1 기준).

---

## 5. 장비 세팅

- **웹캠 필수** (해상도 무관, `CameraService`가 object-fit:cover로 보정)
- **MediaPipe 모델 로컬 vendoring** — `public/assets/mediapipe/`에 WASM 런타임 + Pose/Hand 모델 파일을 직접 배치(CDN 의존 제거, 부스 와이파이 불안정에도 인식 끊김 없음). 패키지 업그레이드 시 재동기화 필요:
  ```bash
  cp node_modules/@mediapipe/tasks-vision/wasm/*.js node_modules/@mediapipe/tasks-vision/wasm/*.wasm public/assets/mediapipe/wasm/
  ```
- **Pose 모델 버전:** 현재 `pose_landmarker_full`(2026-07-07 전환, `mediapipeConfig.ts`). 좌/우 손들기 인식 정확도 문제로 lite→full 전환했음. 저사양 키오스크에서 프레임 저하가 보이면 `POSE_MODEL_VARIANT`를 `'lite'`로 되돌릴 것.
- **완전 오프라인 동작 보장** — 인터넷 없이도 로그인/게임/저장 전부 동작. Supabase/AI Tip만 선택적으로 온라인 필요(실패해도 무해).
- **키보드 폴백 상시 활성화** (`KeyboardFallback`, BootScene에서 전역 등록) — 웹캠 인식이 불안정해도 현장 운영자가 키보드로 진행시킬 수 있음.
- **폰트:** `NeoDunggeunmo` 단일 폰트 (`index.html` `@font-face`, `/assets/font/neodgm.ttf`). `PreloadScene`이 폰트 로딩 완료 후 씬을 시작하므로 폰트 파일 누락 시 첫 화면이 멈춘 것처럼 보일 수 있음.

---

## 6. 현장 설치 체크리스트

- [ ] `npm install` 완료, `npm run dev`(또는 `build`+`preview`)로 정상 기동 확인
- [ ] `.env.local` 설정 여부 확인 (Supabase/AI Tip을 쓸 계획이면), 없어도 핵심 기능엔 지장 없음을 인지
- [ ] 웹캠 연결 및 브라우저 카메라 권한 허용
- [ ] 카메라 위치/조명 확인 — 얼굴이 화면 중앙 원(가이드 zone) 안에 잘 들어오는지, 역광이 심하지 않은지
- [ ] 브라우저 풀스크린(F11) + 해상도 1920x1080 기준 UI 확인 (`GAME_WIDTH/HEIGHT`)
- [ ] `data/` 폴더 쓰기 권한 확인 (부스 PC 계정 권한)
- [ ] 첫 실행 시 폰트/에셋 로딩이 끝까지 완료되는지 확인 (느린 PC에서 로딩 오버레이가 오래 걸릴 수 있음)
- [ ] 키보드(스페이스/ESC 등) 폴백이 실제로 동작하는지 사전 테스트
- [ ] 한 명 분량 전체 플로우(로그인→인트로→게임선택→튜토리얼→3게임→결과 리포트)를 처음부터 끝까지 리허설
- [ ] 리허설 후 `data/` 안에 테스트 계정 폴더가 남으므로, 실제 운영 전 정리할지 결정

---

## 7. 오류/해결법

| 증상 | 원인/해결 |
|---|---|
| 로그인/결과 저장이 전혀 안 됨 | `npm run dev`/`preview`가 아닌 정적 호스팅으로 띄웠을 가능성 — `/api/*` 미들웨어가 없으면 저장 전부 실패(단, 콘솔 경고만 뜨고 게임 자체는 계속 진행됨) |
| 웹캠 손/자세 인식이 불안정함 | 1) 조명/거리 확인 2) `mediapipeConfig.ts`의 `POSE_MODEL_VARIANT`를 `'lite'`↔`'full'` 전환해보기 3) 최악의 경우 키보드 폴백으로 진행 |
| 손 커서가 심하게 떨림 | 과거 이력: 양손 평균 대신 한 손만 추적 + 전용 스무딩으로 해결됨(`a5bd5c4`). 재발 시 `PlayerMapper`/`GestureService`의 스무딩 로직 확인 |
| 제스처가 잘못 판정되거나 튜토리얼 base_pose에서 안 넘어감 | `base_pose` 통과 시 `gestureService.calibrateFromCurrent()`로 재보정됨 — 사용자가 화면 가이드 위치에서 벗어나 있으면 재보정 자체가 어긋날 수 있으니 가이드 zone 좌표(`CameraCheckScene`의 `FACE_ZONE`/`HAND_ZONE_L/R`) 확인 |
| "AI의 Tip" 문구가 안 나옴/이상함 | `ANTHROPIC_API_KEY` 미설정 시 정상적으로 로컬 폴백 문구 사용됨(오류 아님). 키가 있는데도 안 되면 `vite/ai-tip-plugin.mjs` 콘솔 로그와 `/api/ai-tip` 응답 확인 |
| 결과 화면 신뢰도가 낮게 나옴 | `tracking_fail_rate >= 20%`이면 `result_quality: "low"`로 표시되고 안내 문구가 뜸(정상 동작) — 웹캠 인식 문제가 근본 원인 |
| 리포트 카드가 안 뒤집힘 | `ResultScene`의 `HandCursor` 900ms 홀드 판정 또는 카드 위 클릭 히트영역(`cardHitRect`) 확인. 현재 캐릭터 이미지엔 둥근 모서리 마스크가 의도적으로 빠져있음(플립 애니메이션과 지오메트리 마스크 충돌 회피) |
| 제스처/씬 전환 관련 잡버그 | 과거 대규모 수정 이력 있음(`f0bbef5 제스처 판정 및 씬 전환 버그 다수 수정`) — 유사 증상 재발 시 해당 커밋 diff 참고 |

---

## 8. 다음 개발자가 이어받을 때 필요한 정보

- **아키텍처 원칙:** 로컬 우선(local-first) 키오스크. 파일시스템 쓰기/비밀키/외부 API가 필요하면 항상 새 `vite/*.mjs` 미들웨어를 만들 것. Supabase/AI Tip 같은 외부 연동은 항상 "실패해도 무해한 best-effort"로 설계.
- **폰트 규칙:** 모든 새 Text 오브젝트는 `fontFamily: 'NeoDunggeunmo'`를 반드시 지정. Figma Code.md가 다른 폰트를 지정해도 이 프로젝트는 전부 NeoDunggeunmo로 통일하는 것이 확정 방침.
- **손 커서 재사용 패턴:** 웹캠 제스처를 게임 화면이 아닌 일반 UI(메뉴/리포트 등)에 쓸 때는 `src/ui/HandCursor.ts`를 그대로 재사용(`GameSelectScene`/`IntroScene`/`ResultScene` 참고). 카메라/포즈 서비스는 BootScene에서 한 번 시작된 이후 앱 전역에서 절대 stop되지 않으므로 별도 초기화 불필요.
- **리포트 카피 주의:** `assets/report/report.md`에는 두 세대 카피가 섞여 있음 — Part1(줄 1-57, 새 캐릭터명+본문)이 실제 표시용 정답이고, Part2(줄 59-93, 옛 이름 "반응속도 미쳤냥" 등)는 A-G↔TypeCode 매핑을 역산하기 위한 참고자료일 뿐이니 절대 Part2 텍스트를 화면에 다시 쓰지 말 것. `src/systems/report/typing.ts`의 `TYPE_PHRASES`가 현재 정답.
- **가중치/기준값은 config로:** `scoring.ts`의 `scoringConfig`(balancedRangeThreshold, rtCvMin/Max, rtCostMax, errorCostMax 등)는 실제 부스 데이터가 쌓이면 조정해야 할 초기값. 하드코딩하지 말고 이 config를 통해 조정할 것.
- **미커밋 작업 상태(작성 시점 기준):** `CognitiveGameScene.ts`, `PreloadScene.ts`, `ResultScene.ts`, `SimpleStimulusRenderer.ts`에 미커밋 변경 있음 — `ResultScene`은 리포트 카드를 Front(캐릭터+유형명+점수막대)/Back(설명+AI Tip) 두 면으로 나누고 클릭/주먹쥐기로 플립하는 기능 작업 중. 새 리포트용 이미지 자산(`Cat_간섭선택.png` 등, `C Game Ending.png`)도 미추가 상태.
- **에셋/스펙은 항상 재검증:** Figma에서 파생된 `Code.md`의 좌표·폰트·색상과 실제 `assets/` 폴더 내용은 게임마다 다르므로, 다른 게임에서 쓰인 값을 그냥 복붙하지 말고 매번 해당 게임의 `Code.md`와 실제 파일 목록을 재확인할 것. 에셋이 없으면 사용자에게 알리거나 색상 placeholder로 명시적으로 대체.
- **원본 기획/개발 지침 문서:** 최상위 `.docx` 3종(개발 지침 / 개발팀용 계산 알고리즘 / 결과유형포함 기획안)이 현재 코드의 점수식·유형 매핑·로그 구조의 1차 근거 문서다. 계산식이나 유형 로직을 바꿀 일이 있으면 반드시 이 문서들부터 재확인.
