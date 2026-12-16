// OTA update 실행 위치 가드 — scripts/ota-update.mjs.
//
// 가드가 깨지면 lint·typecheck 는 통과하고, 개발자 컴퓨터나 다른 브랜치의 코드가 설치된
// 앱으로 나간 뒤에야 드러난다. 여기서는 계약을 고정한다:
//   - GitHub Actions 밖에서는 거부한다
//   - demo 는 dev, prod 는 main 브랜치에서만 통과한다(태그·다른 브랜치 거부)
//   - APP_ENV / channel / environment 조합이 서로 섞이지 않는다
//   - package.json 의 update:* 가 이 스크립트를 거친다(eas-cli 직접 호출로 되돌아가지 않는다)

import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import {
  EAS_CLI_VERSION,
  OTA_TARGETS,
  buildEasUpdateArgs,
  checkOtaUpdateAllowed,
} from "../ota-update.mjs";

const actions = (branch, type = "branch") => ({
  GITHUB_ACTIONS: "true",
  GITHUB_REF_TYPE: type,
  GITHUB_REF_NAME: branch,
});

test("ota-update: GitHub Actions 밖에서는 거부한다", () => {
  for (const target of ["demo", "prod"]) {
    assert.equal(checkOtaUpdateAllowed(target, {}).ok, false);
    assert.equal(
      checkOtaUpdateAllowed(target, { GITHUB_ACTIONS: "false" }).ok,
      false,
    );
    // 브랜치 이름만 흉내 내도 Actions 표식이 없으면 거부
    assert.equal(
      checkOtaUpdateAllowed(target, {
        GITHUB_REF_TYPE: "branch",
        GITHUB_REF_NAME: OTA_TARGETS[target].branch,
      }).ok,
      false,
    );
  }
});

test("ota-update: demo 는 dev, prod 는 main 에서만 통과한다", () => {
  assert.equal(checkOtaUpdateAllowed("demo", actions("dev")).ok, true);
  assert.equal(checkOtaUpdateAllowed("prod", actions("main")).ok, true);

  assert.equal(checkOtaUpdateAllowed("demo", actions("main")).ok, false);
  assert.equal(checkOtaUpdateAllowed("prod", actions("dev")).ok, false);
  assert.equal(checkOtaUpdateAllowed("demo", actions("feature/x")).ok, false);
  assert.equal(checkOtaUpdateAllowed("prod", actions("release/1.0")).ok, false);
  // 이름이 같은 태그는 브랜치가 아니다
  assert.equal(checkOtaUpdateAllowed("prod", actions("main", "tag")).ok, false);
});

test("ota-update: 알 수 없는 대상은 거부한다", () => {
  for (const target of [undefined, "", "local", "production", "toString"]) {
    assert.equal(checkOtaUpdateAllowed(target, actions("main")).ok, false);
  }
});

test("ota-update: 대상별 APP_ENV / channel / environment 조합", () => {
  assert.deepEqual(OTA_TARGETS.demo, {
    appEnv: "demo",
    channel: "demo",
    environment: "preview",
    branch: "dev",
  });
  assert.deepEqual(OTA_TARGETS.prod, {
    appEnv: "prod",
    channel: "production",
    environment: "production",
    branch: "main",
  });
  assert.deepEqual(
    buildEasUpdateArgs(OTA_TARGETS.demo, ["--message", "m"]),
    [
      "--yes",
      "eas-cli@28.3.1",
      "update",
      "--channel",
      "demo",
      "--environment",
      "preview",
      "--message",
      "m",
    ],
  );
});

test("ota-update: 직접 실행하면 Actions 밖에서 종료 코드 1 이고 eas 를 부르지 않는다", () => {
  const env = { ...process.env };
  delete env.GITHUB_ACTIONS;
  delete env.GITHUB_REF_NAME;
  delete env.GITHUB_REF_TYPE;
  const result = spawnSync(
    process.execPath,
    [new URL("../ota-update.mjs", import.meta.url).pathname, "demo"],
    { env, encoding: "utf8" },
  );
  assert.equal(result.status, 1);
  assert.match(result.stderr, /GitHub Actions 에서만/);
  assert.equal(result.stdout, "");
});

test("ota-update: 워크플로와 스크립트의 eas-cli 버전이 같다", () => {
  const workflow = readFileSync(
    new URL("../../.github/workflows/ota-update.yml", import.meta.url),
    "utf8",
  );
  assert.match(workflow, new RegExp(`EAS_CLI: eas-cli@${EAS_CLI_VERSION}\\n`));
});

test("ota-update: package.json 의 update:* 가 가드 스크립트를 거친다", () => {
  const { scripts } = JSON.parse(
    readFileSync(new URL("../../package.json", import.meta.url), "utf8"),
  );
  assert.equal(scripts["update:demo"], "node ./scripts/ota-update.mjs demo");
  assert.equal(scripts["update:prod"], "node ./scripts/ota-update.mjs prod");
});
