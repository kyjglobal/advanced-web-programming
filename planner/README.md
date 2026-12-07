# 계획해요

계획해요는 과제나 프로젝트의 **마감일과 실제 작업할 날짜를 함께 관리**할 수 있는 개인 플래너입니다. 예를 들어 발표 준비를 자료 조사, 슬라이드 작성, 리허설로 나누고 각 작업을 다른 날짜에 배정할 수 있습니다. 공동 작업이 필요하면 선택한 프로젝트의 진행 상황을 다른 계정에 공유할 수 있습니다.

![오늘의 계획 화면의 할 일 목록과 24시간 타임라인](docs/screenshots/daily-planner.png)

*오늘의 할 일과 시간 배정을 한 화면에서 확인할 수 있습니다.*

## 실행하기

Node.js 22.18에서 확인했습니다. 저장소의 `planner/` 폴더에서 다음 명령을 실행합니다.

```powershell
npm ci
npm start
```

`npm start`가 React 화면을 빌드하고 Express 서버를 시작합니다. 터미널에 표시된 `http://127.0.0.1:3001`을 열면 됩니다. SQLite 데이터베이스 `server/.local/planner.sqlite`와 테이블은 처음 실행할 때 생성됩니다. 기본 실행에는 MySQL 설치나 `.env`, DB 비밀번호가 필요 없습니다. 각 PC에서 먼저 회원가입하면 해당 PC의 플래너에 계정과 계획이 저장됩니다.

로그인 없이 열면 브라우저에 저장되는 샘플 계획을 둘러볼 수 있습니다. 새 계정으로 로그인하면 그 계정의 빈 플래너에서 시작합니다.

## 주요 기능과 사용 흐름

- **계획** — 일간·주간·월간 계획과 캘린더, 24시간 타임라인, 할 일과 체크리스트, 목표와 카테고리를 관리합니다.
- **기록** — 일기와 프로젝트 회고를 기록하고, 오늘 하기·내일로 미루기·반복 루틴·마감 알림과 통계를 사용할 수 있습니다.
- **프로젝트** — 할 일과 체크리스트를 묶어 관리하고 프로젝트를 복제합니다. 같은 서버에 접속하는 다른 계정에는 가입 이메일로 보기 권한을 부여하거나 해제합니다.
- **파일 공유** — 프로젝트를 JSON으로 내보내 상대에게 전달할 수 있습니다. 상대 PC에서는 내용을 미리 본 뒤 자기 플래너에 사본을 추가합니다.

![프로젝트 상세 화면의 할 일, 체크리스트, 완료율](docs/screenshots/project-workspace.png)

*프로젝트에 연결된 할 일과 체크리스트를 관리하고 완료 현황을 확인할 수 있습니다.*

## 기술과 디렉터리

화면은 React와 Vite로 구성하고, 할 일 타입과 일부 데이터 로직에는 TypeScript를 사용합니다. Node.js와 Express가 API를 제공하며, 기본 실행에서는 SQLite 파일에 데이터를 저장합니다.

```text
planner/
├─ src/
│  ├─ main.jsx          앱 진입점과 로그인·회원가입 화면 분기
│  ├─ app/              플래너 화면 연결, 편집 창, 계정별 저장과 화면 복원
│  ├─ features/         계획, 할 일, 프로젝트, 일기, 루틴 등 기능별 코드
│  └─ shared/           공통 UI와 날짜 계산
├─ server/
│  ├─ auth/             비밀번호 해시와 세션 확인
│  ├─ db/               SQLite·MySQL 스키마와 저장 코드
│  ├─ routes/           인증, 개인 계획, 프로젝트 공유 API
│  └─ tests/            인증·저장·권한 통합 테스트
└─ .env.example         선택 실행 설정 예시
```

## 요청과 저장 흐름

```mermaid
flowchart LR
    UI[React 화면] -->|인증·저장·공유 API| API[Express 서버]
    API -->|기본 로컬 실행| SQLite[(SQLite 파일)]
    API -. MySQL 모드 설정 .-> MySQL[(MySQL 서버)]
    UI -->|비로그인 계획과 테마| Local[(localStorage)]
    UI -->|탭의 화면 위치| Session[(sessionStorage)]
```

1. **인증** — Express가 비밀번호 해시를 검증하고 `HttpOnly` 세션 쿠키를 발급합니다. 서버는 세션 토큰의 해시와 만료 시각을 저장합니다.
2. **계획 저장** — React가 현재 계정의 계획을 조회하고, 변경 사항을 저장 버전 `revision`과 함께 전송합니다. 서버는 세션의 사용자 ID로 저장 대상을 정합니다. 다른 탭에서 저장 버전이 먼저 바뀌면 `409`를 반환합니다.
3. **계정 간 공유** — 서버는 프로젝트 소유자와 초대받은 계정의 보기 권한을 확인합니다. 공유받은 상대에게는 프로젝트 설명, 할 일과 체크리스트가 표시됩니다. 일기와 비공개 회고는 소유자 계정에 보관됩니다.
4. **파일 공유** — 프로젝트를 버전과 파일 ID가 포함된 JSON으로 내보냅니다. 받는 쪽에서는 실행일·마감일과 완료 상태를 미리 본 뒤 프로젝트 사본을 추가합니다. 이미 가져온 파일 ID는 중복 추가를 막는 데 사용합니다.

## 데이터베이스 스키마

```mermaid
erDiagram
    USERS ||..o{ AUTH_SESSIONS : "로그인 세션"
    USERS ||--o| USER_PLANS : "개인 계획"
    USERS ||--o{ PROJECT_MEMBERS : "소유자"
    USERS ||--o{ PROJECT_MEMBERS : "공유받은 계정"

    USERS {
        TEXT id PK
        TEXT display_name
        TEXT email UK
        TEXT password_hash
        TEXT created_at
    }
    AUTH_SESSIONS {
        BLOB token_hash PK
        TEXT user_id FK
        INTEGER expires_at
    }
    USER_PLANS {
        TEXT user_id PK, FK
        TEXT plan "플래너 JSON"
        INTEGER revision
    }
    PROJECT_MEMBERS {
        TEXT owner_id PK, FK
        TEXT project_id PK "소유자의 계획 JSON 안의 프로젝트 ID"
        TEXT member_id PK, FK
    }
```

| 테이블 | 키와 관계 | 저장 내용 |
| --- | --- | --- |
| `users` | `id` 기본 키, `email` 고유 키 | 이름, 이메일 아이디, 비밀번호 해시, 가입 시각 |
| `auth_sessions` | `token_hash` 기본 키, `user_id`가 `users.id` 참조 | 세션 토큰 해시와 만료 시각 |
| `user_plans` | `user_id`가 기본 키이자 `users.id` 참조 | 계정별 계획 JSON과 저장 버전 `revision` |
| `project_members` | `(owner_id, project_id, member_id)` 복합 기본 키, 소유자와 멤버가 각각 `users.id` 참조 | 프로젝트별 보기 권한 |

할 일, 목표, 시간 블록, 카테고리, 루틴, 프로젝트와 일기는 계정마다 하나의 계획 JSON에 담습니다. 이 구조에서는 프로젝트와 할 일을 같은 버전으로 저장할 수 있습니다. `project_members.project_id`는 소유자의 계획 JSON 안에 있는 프로젝트 ID를 가리키며, 서버가 프로젝트의 존재 여부를 확인합니다. 프로젝트를 삭제하면 관련 보기 권한도 정리됩니다.

DDL은 [SQLite 스키마](server/db/sqlite-schema.sql)와 [MySQL 스키마](server/db/schema.sql)에서 확인할 수 있습니다.

### 주요 API

| 경로 | 역할 |
| --- | --- |
| `/api/auth/register`, `/api/auth/login`, `/api/auth/logout`, `/api/auth/me` | 계정 생성, 세션 시작·종료, 로그인 계정 확인 |
| `GET /api/plan`, `PUT /api/plan` | 로그인 계정의 계획 조회·저장 |
| `/api/projects/shared`, `/api/projects/shared/:ownerId/:projectId` | 받은 프로젝트 목록과 상세 조회 |
| `GET /api/projects/:projectId/members`, `POST /api/projects/:projectId/members`, `DELETE /api/projects/:projectId/members/:memberId` | 프로젝트 소유자의 공유 대상 조회·추가·해제 |

## 개발과 검증

개발 중에는 터미널 두 개에서 `npm run dev:api`와 `npm run dev`를 실행할 수 있습니다. Vite가 `/api` 요청을 Express로 전달합니다.

```powershell
npm run typecheck
npm run build
npm run test:integration
```

기본 통합 테스트는 메모리 SQLite에서 실행합니다. 실제 사용 흐름은 아래 순서로 시연할 수 있습니다.

1. 브라우저 프로필 두 개에서 A·B 계정을 각각 가입시키고 로그인합니다.
2. A에서 프로젝트와 할 일을 만든 뒤 새로고침해 저장을 확인합니다. **공유**에서 B의 이메일에 보기 권한을 부여합니다.
3. B의 **프로젝트 → 받은 프로젝트**에서 A가 공유한 내용을 확인합니다. A가 보기 권한을 회수하면 B의 목록을 다시 조회해 결과를 확인합니다.
4. 파일 공유를 시연하려면 A의 프로젝트를 JSON으로 내보내고 B의 **프로젝트 → 파일 가져오기**로 사본을 추가합니다.

기존 MySQL 데이터를 SQLite로 옮기거나 나중에 MySQL 모드를 설정하는 방법은 [서버 설정 안내](server/README.md)를 참고하세요.
