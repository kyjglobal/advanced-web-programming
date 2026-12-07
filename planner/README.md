# 계획해요

할 일, 실행일과 마감일, 시간 배정, 목표, 일기, 프로젝트를 한곳에서 관리하는 개인 플래너입니다. 큰 과제는 체크리스트로 나눌 수 있고, 선택한 프로젝트의 진행 상황을 다른 계정에 공유할 수 있습니다.

## 실행하기

Node.js 22.18에서 확인했습니다. 저장소의 `planner/` 폴더에서 다음 명령을 실행합니다.

```powershell
npm ci
npm start
```

`npm start`가 React 화면을 빌드하고 Express 서버를 시작합니다. 터미널에 표시된 `http://127.0.0.1:3001`을 열면 됩니다. SQLite 데이터베이스 `server/.local/planner.sqlite`와 테이블은 처음 실행할 때 생성됩니다. 기본 실행에는 MySQL 설치나 `.env`, DB 비밀번호가 필요 없습니다. 각 PC에서 먼저 회원가입하면 해당 PC의 플래너에 계정과 계획이 저장됩니다.

## 주요 기능과 사용 흐름

- **계획** — 일간·주간·월간 계획과 캘린더, 24시간 타임라인, 할 일과 체크리스트, 목표와 카테고리를 관리합니다.
- **기록** — 일기와 프로젝트 회고를 기록하고, 오늘 하기·내일로 미루기·반복 루틴·마감 알림과 통계를 사용할 수 있습니다.
- **프로젝트** — 할 일과 체크리스트를 묶어 관리하고 프로젝트를 복제합니다. 같은 서버에 접속하는 다른 계정에는 가입 이메일로 보기 권한을 부여하거나 해제합니다.
- **파일 공유** — 프로젝트를 JSON으로 내보내 상대에게 전달할 수 있습니다. 상대 PC에서는 내용을 미리 본 뒤 자기 플래너에 사본을 추가합니다.

## 요청과 데이터 구조

```mermaid
flowchart LR
    UI[React 화면] -->|인증·저장·공유 API| API[Express 서버]
    API -->|기본 로컬 실행| SQLite[(SQLite 파일)]
    API -. MySQL 모드 설정 .-> MySQL[(MySQL 서버)]
    UI -->|비로그인 계획| Local[(브라우저 저장소)]
```

화면은 `src/app/`, 기능별 컴포넌트는 `src/features/`, Express API는 `server/routes/`, DB 코드와 스키마는 `server/db/`에 있습니다. 할 일 타입과 일부 데이터 함수에는 TypeScript를 사용합니다.

| 테이블 | 저장 내용 |
| --- | --- |
| `users` | 사용자 ID, 고유 이메일, 이름, 비밀번호 해시 |
| `auth_sessions` | 세션 토큰 해시, 사용자 ID, 만료 시각 |
| `user_plans` | 사용자별 플래너 JSON과 저장 버전 `revision` |
| `project_members` | 소유자 ID·프로젝트 ID·멤버 ID로 구성한 보기 권한 |

로그인하면 Express가 세션 쿠키로 계정을 확인하고, 해당 계정의 계획을 불러옵니다. 변경 사항은 현재 저장 버전과 함께 API로 전송합니다. 다른 탭에서 먼저 저장하면 버전이 맞지 않는 요청을 거절합니다. 공유 프로젝트는 소유자의 계획에서 지정된 프로젝트의 할 일과 체크리스트를 읽어 응답합니다.

## 개발과 검증

개발 중에는 터미널 두 개에서 `npm run dev:api`와 `npm run dev`를 실행할 수 있습니다. Vite가 `/api` 요청을 Express로 전달합니다.

```powershell
npm run typecheck
npm run build
npm run test:integration
```

기존 MySQL 데이터를 SQLite로 옮기거나 나중에 MySQL 모드를 설정하는 방법은 [서버 설정 안내](server/README.md)를 참고하세요.
