import { existsSync, copyFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
if (!existsSync(".env")) {
  copyFileSync(".env.example", ".env");
  console.log("Configuración local creada en .env.");
}
const npm = process.platform === "win32" ? "npm.cmd" : "npm";
function run(command, args) {
  const result = spawnSync(
    command === npm ? process.execPath : command,
    command === npm ? [process.env.npm_execpath, ...args] : args,
    {
      stdio: "inherit",
      shell: false,
    },
  );
  if (result.error) {
    console.error(result.error.message);
    process.exit(1);
  }
  if (result.status !== 0) process.exit(result.status || 1);
}
run("docker", ["compose", "up", "-d", "--wait", "db"]);
run(npm, ["run", "db:generate"]);
run(npm, ["run", "db:migrate"]);
run(npm, ["run", "db:seed"]);
console.log("Listo. Ejecuta npm run dev y abre http://localhost:3000");
