# 플래너 인증 API

React 화면은 `src/`, Express API는 `server/`, MySQL 연결과 스키마는 `server/db/`에 있습니다.

## 로컬 실행

1. MySQL Server를 실행하고, 관리자 계정으로 아래 SQL을 실행합니다. `CHANGE_ME`는 로컬 DB 계정에 사용할 비밀번호로 바꿉니다.

   ```sql
   CREATE DATABASE IF NOT EXISTS planner CHARACTER SET utf8mb4;
   CREATE USER 'planner_app'@'127.0.0.1' IDENTIFIED BY 'CHANGE_ME';
   GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, REFERENCES ON planner.* TO 'planner_app'@'127.0.0.1';
   ```

2. 프로젝트 루트에 `.env.example`을 `.env`로 복사합니다. `DB_PASSWORD`에 같은 비밀번호를 입력하고, MySQL 포트나 계정이 다르면 해당 설정도 맞춥니다.

   ```powershell
   Copy-Item .env.example .env
   npm install
   npm run db:init
   ```

3. 프로젝트 루트에서 터미널 두 개를 열고 각각 `npm run dev:api`, `npm run dev`를 실행합니다. 브라우저에서는 Vite가 표시한 주소를 열어 회원가입과 로그인을 합니다.

Express는 기본적으로 `127.0.0.1:3001`에서 실행됩니다. Vite가 `/api` 요청을 전달합니다. 회원가입과 인증 세션은 MySQL에 저장되며 계획과 일기는 현재 브라우저 저장소를 계속 사용합니다.

## Windows 포터블 MySQL

Windows 서비스 대신 포터블 MySQL을 사용하는 경우, 프로젝트의 `server/.local/mysql`에 실행 파일을 두거나 `.env`에서 `MYSQL_HOME`에 MySQL 디렉터리를 지정할 수 있습니다. `server/.local/data`는 MySQL의 초기화된 데이터 디렉터리입니다. 처음 구성할 때는 MySQL의 `--initialize` 명령으로 이 경로를 초기화하고, 첫 실행 후 관리자 비밀번호를 바꾼 뒤 위의 SQL로 플래너 계정을 만드세요.

초기화한 포터블 인스턴스는 `npm run db:local`로 시작합니다. MySQL은 내 PC에서만 접속할 수 있도록 `127.0.0.1`에 연결되며 실행 파일, DB 데이터, `.env`는 Git에서 제외됩니다.
