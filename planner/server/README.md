# 플래너 서버와 데이터베이스

React 화면은 `src/`, Express API는 `server/`, MySQL 연결과 스키마는 `server/db/`에 있습니다.

## 기본 SQLite 모드

프로젝트 루트에서 `npm ci` 후 `npm start`를 실행합니다. Express가 React 빌드와 API를 제공하며 기본 DB 파일은 `server/.local/planner.sqlite`입니다. 다른 경로가 필요하면 `SQLITE_PATH`에 지정합니다. SQLite 파일과 `.env`는 Git에서 제외됩니다.

## 선택 MySQL 모드

1. MySQL Server를 실행하고, 관리자 계정으로 아래 SQL을 실행합니다. `CHANGE_ME`는 로컬 DB 계정에 사용할 비밀번호로 바꿉니다.

   ```sql
   CREATE DATABASE IF NOT EXISTS planner CHARACTER SET utf8mb4;
   CREATE USER 'planner_app'@'127.0.0.1' IDENTIFIED BY 'CHANGE_ME';
   GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, REFERENCES ON planner.* TO 'planner_app'@'127.0.0.1';
   ```

2. 프로젝트 루트에 `.env.example`을 `.env`로 복사합니다. `DB_DRIVER=mysql`로 바꾸고 MySQL 설정 행의 주석을 해제한 뒤 `DB_PASSWORD`에 같은 비밀번호를 입력합니다. DB 호스트, 포트, 계정에 맞게 나머지 항목도 조정합니다.

   ```powershell
   Copy-Item .env.example .env
   npm install
   npm run db:init
   ```

3. 프로젝트 루트에서 터미널 두 개를 열고 각각 `npm run dev:api`, `npm run dev`를 실행합니다. 브라우저에서는 Vite가 표시한 주소를 열어 회원가입과 로그인을 합니다.

Express는 기본적으로 `127.0.0.1:3001`에서 실행됩니다. Vite가 `/api` 요청을 전달합니다. 로그인한 사용자의 계획·일기는 계정에 저장됩니다. 로그인 없이 작성한 계획은 브라우저에 저장됩니다.

프로젝트 상세의 **공유**에서 가입한 이메일 주소에 보기 권한을 추가하거나 해제할 수 있습니다. 권한을 받은 사용자는 **프로젝트 → 받은 프로젝트**에서 할 일과 체크리스트를 볼 수 있습니다. 프로젝트 회고, 일기, 개인 플래너는 계정에 그대로 보관됩니다.

## Windows 포터블 MySQL

Windows 서비스 대신 포터블 MySQL을 사용하는 경우, 프로젝트의 `server/.local/mysql`에 실행 파일을 두거나 `.env`에서 `MYSQL_HOME`에 MySQL 디렉터리를 지정할 수 있습니다. `server/.local/data`는 MySQL의 초기화된 데이터 디렉터리입니다. 처음 구성할 때는 MySQL의 `--initialize` 명령으로 이 경로를 초기화하고, 첫 실행 후 관리자 비밀번호를 바꾼 뒤 위의 SQL로 플래너 계정을 만드세요.

초기화한 포터블 인스턴스는 `npm run db:local`로 시작합니다. MySQL은 내 PC에서만 접속할 수 있도록 `127.0.0.1`에 연결되며 실행 파일, DB 데이터, `.env`는 Git에서 제외됩니다.

## 기존 MySQL에서 SQLite로 옮기기

MySQL 서버를 실행한 상태에서 현재 DB 접속 정보로 `npm run db:migrate:sqlite`를 실행합니다. 계정, 비밀번호 해시, 플래너 데이터와 프로젝트 공유 권한을 새 SQLite 파일에 복사합니다. 대상 SQLite에 계정이 이미 있으면 파일을 따로 지정해야 합니다. 옮긴 뒤 `DB_DRIVER=sqlite`로 실행하고 다시 로그인합니다.

## 통합 검증

`npm run test:integration`은 메모리 SQLite에서 실행합니다. MySQL 모드를 검증하려면 스키마가 준비된 MySQL에 연결하고 PowerShell에서 `$env:PLANNER_TEST_MYSQL = '1'`을 지정한 뒤 같은 명령을 실행합니다. MySQL 테스트가 만든 임시 계정은 종료할 때 정리합니다.

브라우저에서는 아래 순서로 확인할 수 있습니다.

1. 로그인 없이 할 일을 작성합니다. A 계정에 로그인한 뒤 로그아웃하면 브라우저에 작성한 할 일이 다시 보이는지 확인합니다.
2. A 계정에서 일기와 프로젝트를 저장합니다. 같은 브라우저에서 B 계정으로 로그인하고 A의 개인 기록이 표시되지 않는지 확인합니다.
3. A 계정에서 B에게 프로젝트 보기 권한을 추가합니다. B의 받은 프로젝트에 할 일과 체크리스트가 표시되는지 확인합니다.
4. A가 보기 권한을 해제합니다. B의 받은 프로젝트에서 해당 프로젝트가 사라졌는지 확인합니다.
