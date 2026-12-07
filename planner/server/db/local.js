import { spawn } from "node:child_process";
import { access } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const localDirectory = fileURLToPath(new URL("../.local/", import.meta.url));
const basedir = process.env.MYSQL_HOME || join(localDirectory, "mysql");
const datadir = join(localDirectory, "data");
const executable = join(basedir, "bin", "mysqld.exe");
try {
  await access(executable);
  await access(join(datadir, "mysql"));
} catch {
  console.error("포터블 MySQL 실행 파일 또는 초기화된 데이터 폴더가 필요해요. server/README.md를 확인해 주세요.");
  process.exit(1);
}

const mysql = spawn(executable, ["--no-defaults", "--console", "--no-monitor", "--mysqlx=OFF",
  "--bind-address=127.0.0.1", `--port=${process.env.DB_PORT || 3306}`, `--basedir=${basedir}`, `--datadir=${datadir}`,
], {stdio: "inherit", windowsHide: true});
mysql.once("error", () => {
  console.error("MySQL을 시작할 수 없어요.");
  process.exitCode = 1;
});
mysql.once("exit", (code) => { process.exitCode = code ?? 1; });
