// `npm run update:demo` / `npm run update:prod` 의 실체.
//
// OTA update 는 설치된 앱에 바로 나가므로, 정해진 브랜치의 코드를 GitHub Actions
// (.github/workflows/ota-update.yml)에서만 내보낸다. 개발자 컴퓨터에서 실행하면 거부한다.
//
//   demo → dev 브랜치,  prod → main 브랜치
//
// 실수 방지용이다. 이 파일을 고치거나 `eas update`를 직접 실행하면 우회된다. 그것까지
// 막으려면 EAS 쪽 권한(토큰을 Actions 에만 둔다)이 필요하다 —
// docs/frontend/environment-configuration.md "OTA update 실행 위치".

import { spawn } from "node:child_process";
import { realpathSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

// 실행할 때마다 최신 eas-cli 를 받지 않도록 고정한다. .github/workflows/ota-update.yml 의
// EAS_CLI 와 같은 값으로 둔다.
export const EAS_CLI_VERSION = "28.3.1";

export const OTA_TARGETS = {
  demo: {
    appEnv: "demo",
    channel: "demo",
    environment: "preview",
    branch: "dev",
  },
  prod: {
    appEnv: "prod",
    channel: "production",
    environment: "production",
    branch: "main",
  },
};

/**
 * @param {string | undefined} target
 * @param {Record<string, string | undefined>} env
 * @returns {{ ok: true, config: (typeof OTA_TARGETS)["demo"] } | { ok: false, reason: string }}
 */
export function checkOtaUpdateAllowed(target, env) {
  const config = Object.hasOwn(OTA_TARGETS, target ?? "")
    ? OTA_TARGETS[target]
    : undefined;
  if (!config) {
    return {
      ok: false,
      reason: "Usage: node scripts/ota-update.mjs <demo|prod> [eas update 인자]",
    };
  }

  if (env.GITHUB_ACTIONS !== "true") {
    return {
      ok: false,
      reason:
        `update:${target} 는 GitHub Actions 에서만 실행한다. ` +
        `${config.branch} 브랜치에 병합하거나 Actions 의 "ota-update" 워크플로를 ` +
        `${config.branch} 브랜치로 수동 실행한다.`,
    };
  }

  if (env.GITHUB_REF_TYPE !== "branch" || env.GITHUB_REF_NAME !== config.branch) {
    return {
      ok: false,
      reason:
        `update:${target} 는 ${config.branch} 브랜치에서만 실행한다 ` +
        `(현재 ref: ${env.GITHUB_REF_TYPE ?? "?"} ${env.GITHUB_REF_NAME ?? "?"}).`,
    };
  }

  return { ok: true, config };
}

/** @param {(typeof OTA_TARGETS)["demo"]} config @param {string[]} extraArgs */
export function buildEasUpdateArgs(config, extraArgs) {
  return [
    "--yes",
    `eas-cli@${EAS_CLI_VERSION}`,
    "update",
    "--channel",
    config.channel,
    "--environment",
    config.environment,
    ...extraArgs,
  ];
}

function main() {
  const target = process.argv[2];
  const result = checkOtaUpdateAllowed(target, process.env);
  if (!result.ok) {
    console.error(`[ota-update] ${result.reason}`);
    process.exit(1);
  }

  const projectRoot = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "..",
  );
  const child = spawn(
    process.platform === "win32" ? "npx.cmd" : "npx",
    buildEasUpdateArgs(result.config, process.argv.slice(3)),
    {
      cwd: projectRoot,
      env: { ...process.env, APP_ENV: result.config.appEnv },
      stdio: "inherit",
    },
  );

  child.on("error", (error) => {
    console.error("[ota-update] eas-cli 실행 실패:", error);
    process.exit(1);
  });
  child.on("exit", (code, signal) => {
    if (signal) {
      process.kill(process.pid, signal);
      return;
    }
    process.exit(code ?? 1);
  });
}

// 테스트가 import 할 때는 실행하지 않는다. process.argv[1] 은 심볼릭 링크를 그대로 두므로
// 양쪽을 realpath 로 맞춰 비교한다.
function isEntryPoint() {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return (
      realpathSync(path.resolve(entry)) ===
      realpathSync(fileURLToPath(import.meta.url))
    );
  } catch {
    return false;
  }
}

if (isEntryPoint()) main();
