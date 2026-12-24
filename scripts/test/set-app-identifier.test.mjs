// 앱 식별자 일괄 변경 도구 하네스 — scripts/set-app-identifier.mjs.
//
// 식별자는 Play 에 한 번 올리면 영구라, 치환 도구가 틀리면 되돌릴 수 없는 값이 커밋된다. 여기서 고정하는 계약:
//   - 검증: Android applicationId 규칙, Java·Kotlin 예약어, 예약 네임스페이스(com.example 등), .demo 접미사,
//     길이(<pkg>.demo 기준)
//   - 치환 경계: 옛 값 전체만 바꾸고 `<옛 값>.demo` 는 `<새 값>.demo` 가 된다. 다른 글자와 붙은 값은 건드리지 않는다
//   - 분류: 기록 문서(결정·감사·날짜 붙은 docs·백엔드 패치)와 google-services.json, 생성물 android/ 는 바꾸지 않고,
//     옛 placeholder 를 가리키는 문장이 섞인 문서는 줄만 보여 준다
//   - 기본은 미리 보기라 파일을 바꾸지 않는다. --write 는 google-services.json 에 <pkg>, <pkg>.demo client 가
//     모두 있을 때만 쓰고, 아니면 종료 코드 2 로 아무것도 바꾸지 않는다. API 키 값은 출력하지 않는다
//   - scheme 과 (--ios 없을 때) iOS 식별자는 그대로다
//   - app.json 을 마지막에 써서, 중간에 실패한 --write 도 다시 실행할 수 있다
//   - `node <경로>` 로 직접 실행하면(심볼릭 링크 경로 포함) main() 이 돈다
// 실제 저장소에는 --write 를 돌리지 않는다. 저장소에는 계획 계산(planIdentifierChange, 파일을 쓰지 않음)과
// --help·인자 오류 실행만 한다. 쓰기는 임시 폴더의 합성 저장소로만 확인한다.

import test from "node:test";
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { execFileSync, spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  MAX_PACKAGE_LENGTH,
  checkGoogleServices,
  createReplacer,
  main,
  parseArgs,
  planIdentifierChange,
  validateAndroidPackage,
  validateIosBundleId,
} from "../set-app-identifier.mjs";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const SCRIPT = path.join(REPO, "scripts", "set-app-identifier.mjs");
// 체크리스트 10.1 의 placeholder `git grep` 검사에 이 파일이 걸리지 않도록 이어 붙인다.
const EXPO_PLACEHOLDER = ["com", "anonymous"].join(".");
const FAKE_API_KEY = "FAKE-API-KEY-MUST-NOT-BE-PRINTED";
const TARGET = "org.keepeat.fixture";

// 합성 fixture 의 옛 값. 실제 저장소 값과 무관하다.
const OLD_ANDROID = "com.oldco.sample_app";
const OLD_IOS = "com.oldco.sampleapp";

function makeTempDir(t) {
  const dir = mkdtempSync(path.join(os.tmpdir(), "set-app-identifier-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function put(root, rel, content) {
  const absolute = path.join(root, rel);
  mkdirSync(path.dirname(absolute), { recursive: true });
  writeFileSync(absolute, content);
}

function googleServices(packages) {
  return `${JSON.stringify(
    {
      project_info: { project_number: "000000000000", project_id: "fixture-project" },
      client: packages.map((pkg) => ({
        client_info: { mobilesdk_app_id: "1:0:android:0", android_client_info: { package_name: pkg } },
        oauth_client: [],
        api_key: [{ current_key: FAKE_API_KEY }],
        services: {},
      })),
    },
    null,
    2,
  )}\n`;
}

function appJson(android = OLD_ANDROID, ios = OLD_IOS, googleServicesFile = "./google-services.json") {
  return `${JSON.stringify(
    {
      expo: {
        name: "KeepEat",
        slug: "keepeat_front",
        scheme: "keepeat",
        ios: { bundleIdentifier: ios },
        android: { package: android, googleServicesFile },
      },
    },
    null,
    2,
  )}\n`;
}

/** 합성 저장소. 분류 규칙마다 옛 값을 담은 파일을 하나씩 둔다. */
function buildFixture(root, { googlePackages = [OLD_ANDROID, `${OLD_ANDROID}.demo`] } = {}) {
  put(root, "app.json", appJson());
  put(root, "google-services.json", googleServices(googlePackages));
  put(root, ".env.example", `# Firebase config registered for ${OLD_ANDROID}.demo.\nGOOGLE_SERVICES_JSON=\n`);
  put(root, "README.md", `production 앱은 기존 식별자(\`${OLD_IOS}\`,\n\`${OLD_ANDROID}\`)를 유지합니다.\n`);
  put(root, "e2e/maestro/flows/01-login.yaml", `# login\nappId: ${OLD_ANDROID}.demo\n---\n- launchApp\n`);
  put(root, "e2e/maestro/common/ensure.yaml", `appId: ${OLD_ANDROID}.demo\n---\n- runFlow: x.yaml\n`);
  put(
    root,
    "e2e/maestro/README.md",
    `adb shell pm grant ${OLD_ANDROID}.demo android.permission.POST_NOTIFICATIONS\n  git grep -n "${OLD_ANDROID}"   # 남은 곳 확인\n`,
  );
  put(root, "docs/quality/android-launch-runbook.md", `- prod package \`${OLD_ANDROID}\` 로 앱을 만들지 않는다\n`);
  put(
    root,
    "docs/frontend/environment-configuration.md",
    [
      "| `APP_ENV` | iOS bundle identifier | Android package |",
      `| \`demo\` | \`${OLD_IOS}.demo\` | \`${OLD_ANDROID}.demo\` |`,
      `| \`prod\` | \`${OLD_IOS}\` | \`${OLD_ANDROID}\` |`,
      "",
      "production 이름과 식별자, scheme은 변경하지 않는다.",
      `경계: ${OLD_ANDROID}_legacy 와 x${OLD_ANDROID} 와 a.${OLD_ANDROID} 는 다른 값이다.`,
      "",
    ].join("\n"),
  );
  put(root, "docs/legal/store-privacy-answers.md", `양식은 패키지(\`${OLD_ANDROID}\`)당 하나다.\n`);
  put(root, "docs/store/play-store-listing.md", `https://play.google.com/store/apps/details?id=${OLD_ANDROID}\n`);
  put(root, "store-assets/play/README.md", `- 앱 식별자(\`${OLD_ANDROID}\`)와 무관한 산출물이다.\n`);
  put(root, "docs/decisions/2026-09-21-sign-in-with-apple.md", `prod \`${OLD_IOS}\`, android \`${OLD_ANDROID}\`\n`);
  put(root, "docs/decisions/README.md", `| 식별자 | \`${OLD_ANDROID}\` |\n`);
  put(root, "docs/quality/prelaunch-audit-2026-09.md", `app.json:33 \`${OLD_ANDROID}\`\n`);
  put(root, "docs/quality/prelaunch-audit-2026-09.findings.json", `{"evidence": "${OLD_ANDROID}"}\n`);
  put(root, "docs/quality/backend-code-facts-2026-10-24.md", `package \`${OLD_ANDROID}\`\n`);
  put(root, "docs/quality/backend-contract-probe-2026-09-24.md", `package \`${OLD_ANDROID}\`\n`);
  put(root, "docs/quality/backend-patches/2026-10-24-recipe-report-api/README.md", `${OLD_ANDROID}\n`);
  put(root, "docs/quality/frontend-audit.md", `${OLD_ANDROID}\n`);
  put(
    root,
    "docs/quality/store-submission-checklist.md",
    `| 1 | **새 앱 식별자 값이 아직 없음** | \`app.json\` 의 \`${OLD_ANDROID}\`(Android)는 Expo 기본값입니다 |\n`,
  );
  put(root, "docs/quality/prelaunch-qa-checklist.md", `- 2026-10-24 빌드: applicationId \`${OLD_ANDROID}\`\n`);
  put(root, "android/app/build.gradle", `namespace '${OLD_ANDROID}.demo'\n`);
  put(root, "assets/images/icon.png", Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x00]));
}

function snapshot(root) {
  const files = new Map();
  const walk = (dir) => {
    for (const entry of readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const rel = dir ? `${dir}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (entry.name !== ".git") walk(rel);
      } else {
        files.set(rel, readFileSync(path.join(root, rel), "utf8"));
      }
    }
  };
  walk("");
  return files;
}

function run(argv) {
  const stdout = [];
  const stderr = [];
  const code = main(argv, { stdout: (s) => stdout.push(s), stderr: (s) => stderr.push(s) });
  return { code, stdout: stdout.join("\n"), stderr: stderr.join("\n") };
}

// ---------------------------------------------------------------------------
// 검증 규칙

test("후보 식별자 두 개는 통과한다", () => {
  assert.deepEqual(validateAndroidPackage("com.keepeat.app"), { errors: [], warnings: [] });
  const github = validateAndroidPackage("io.github.keepeatssu.keepeat");
  assert.deepEqual(github.errors, []);
  assert.equal(github.warnings.length, 1);
  assert.match(github.warnings[0], /keepeatssu/);
});

test("밑줄은 Android 에서 허용하되 iOS 와 맞출 수 없다고 경고한다", () => {
  const result = validateAndroidPackage("com.keep_eat.app");
  assert.deepEqual(result.errors, []);
  assert.match(result.warnings.join("\n"), /iOS/);
});

test("Android 규칙 위반을 거부한다", () => {
  const cases = [
    ["", /비어 있다/],
    ["keepeat", /2개 이상/],
    ["com..keepeat", /비어 있다/],
    [".com.keepeat", /비어 있다/],
    ["com.keepeat.", /비어 있다/],
    ["com.1keepeat", /영문자로 시작/],
    ["com._keepeat", /영문자로 시작/],
    ["com.keep-eat.app", /영문자·숫자·밑줄/],
    ["com.keepeat app", /공백/],
    ["Com.Keepeat.App", /대문자/],
    ["com.keepeat.new", /Java 예약어/],
    ["com.keepeat.int", /Java 예약어/],
    ["com.keepeat.fun", /Kotlin 예약어/],
    ["com.keepeat.is", /Kotlin 예약어/],
    ["com.keepeat.app.demo", /demo/],
    ["com.keepeat.app.dev", /개발용 앱/],
    ["com.example", /com\.example/],
    ["com.example.keepeat", /com\.example/],
    [`${EXPO_PLACEHOLDER}.keepeat`, /placeholder/],
    ["android.keepeat", /android\.\*/],
    ["androidx.keepeat", /androidx/],
    ["java.keepeat.app", /java\.\*/],
    ["javax.keepeat", /javax/],
    ["kotlin.keepeat", /kotlin/],
    ["com.android.keepeat", /com\.android/],
    ["com.google.keepeat", /com\.google/],
  ];
  for (const [value, pattern] of cases) {
    const { errors } = validateAndroidPackage(value);
    assert.ok(errors.length > 0, `${JSON.stringify(value)} 는 거부돼야 한다`);
    assert.match(errors.join("\n"), pattern, JSON.stringify(value));
  }
});

test("예약어·예약 접두사와 비슷하지만 다른 값은 막지 않는다", () => {
  for (const value of ["com.javakeepeat.app", "com.androidkeepeat.app", "com.examples.keepeat", "com.keepeat.newapp", "com.keepeat.demoapp", "com.keepeat.devapp"]) {
    assert.deepEqual(validateAndroidPackage(value).errors, [], value);
  }
});

test("길이는 <pkg>.demo 기준으로 제한한다", () => {
  const atLimit = `com.${"a".repeat(MAX_PACKAGE_LENGTH - ".demo".length - "com.".length)}`;
  assert.equal(`${atLimit}.demo`.length, MAX_PACKAGE_LENGTH);
  assert.deepEqual(validateAndroidPackage(atLimit).errors, []);
  assert.match(validateAndroidPackage(`${atLimit}a`).errors.join("\n"), /너무 길다/);
});

test("iOS bundle identifier 는 하이픈을 허용하고 밑줄을 거부한다", () => {
  assert.deepEqual(validateIosBundleId("com.keepeat.app").errors, []);
  assert.deepEqual(validateIosBundleId("com.keep-eat.app").errors, []);
  assert.match(validateIosBundleId("com.keep_eat.app").errors.join("\n"), /하이픈/);
  assert.match(validateIosBundleId("keepeat").errors.join("\n"), /2개 이상/);
  assert.match(validateIosBundleId("com.keepeat.app.demo").errors.join("\n"), /demo/);
  assert.match(validateIosBundleId("com.keepeat.app.dev").errors.join("\n"), /개발용 번들/);
  assert.match(validateIosBundleId("com.example.keepeat").errors.join("\n"), /com\.example/);
});

// ---------------------------------------------------------------------------
// 치환 경계

test("옛 값 전체만 바꾸고 .demo, .dev 접미사는 따라간다", () => {
  const replacer = createReplacer([{ from: OLD_ANDROID, to: "com.keepeat.app" }]);
  const cases = [
    [`appId: ${OLD_ANDROID}.demo`, "appId: com.keepeat.app.demo"],
    [`adb install ${OLD_ANDROID}.dev`, "adb install com.keepeat.app.dev"],
    [`(\`${OLD_ANDROID}\`)를`, "(`com.keepeat.app`)를"],
    [`details?id=${OLD_ANDROID}&hl=ko`, "details?id=com.keepeat.app&hl=ko"],
    [`"package": "${OLD_ANDROID}",`, '"package": "com.keepeat.app",'],
    [`${OLD_ANDROID}.`, "com.keepeat.app."],
    [`${OLD_ANDROID}_legacy`, `${OLD_ANDROID}_legacy`],
    [`${OLD_ANDROID}-x`, `${OLD_ANDROID}-x`],
    [`x${OLD_ANDROID}`, `x${OLD_ANDROID}`],
    [`a.${OLD_ANDROID}`, `a.${OLD_ANDROID}`],
  ];
  for (const [input, expected] of cases) {
    assert.equal(replacer.replace(input), expected, input);
  }
});

test("Android 와 iOS 를 함께 바꿔도 서로 섞이지 않는다", () => {
  const replacer = createReplacer([
    { from: OLD_ANDROID, to: "com.keepeat.app" },
    { from: OLD_IOS, to: "com.keepeat.ios" },
  ]);
  assert.equal(
    replacer.replace(`${OLD_IOS}.demo | ${OLD_ANDROID}.demo | ${OLD_IOS}`),
    "com.keepeat.ios.demo | com.keepeat.app.demo | com.keepeat.ios",
  );
});

// ---------------------------------------------------------------------------
// google-services.json 가드

test("google-services.json 가드는 두 client 가 모두 있어야 통과한다", (t) => {
  const root = makeTempDir(t);
  assert.equal(checkGoogleServices(root, TARGET).ok, false);
  assert.equal(checkGoogleServices(root, TARGET).error, "파일이 없다");

  put(root, "google-services.json", "{ not json");
  assert.equal(checkGoogleServices(root, TARGET).error, "JSON 으로 읽을 수 없다");

  put(root, "google-services.json", googleServices([OLD_ANDROID, TARGET]));
  const onlyProd = checkGoogleServices(root, TARGET);
  assert.equal(onlyProd.ok, false);
  assert.deepEqual(onlyProd.missing, [`${TARGET}.demo`]);
  assert.equal(onlyProd.projectId, "fixture-project");
  assert.ok(!JSON.stringify(onlyProd).includes(FAKE_API_KEY), "결과에 API 키가 담기면 안 된다");

  put(root, "google-services.json", googleServices([TARGET, `${TARGET}.demo`]));
  const both = checkGoogleServices(root, TARGET);
  assert.equal(both.ok, true);
  assert.deepEqual(both.missing, []);
  assert.deepEqual(both.warnings, []);
});

// ---------------------------------------------------------------------------
// 합성 저장소: 분류와 미리 보기 / 쓰기

test("분류: 현재 상태 문서만 바꾸고 기록·생성물·google-services.json 은 건드리지 않는다", (t) => {
  const root = makeTempDir(t);
  buildFixture(root);
  const plan = planIdentifierChange({ root, android: TARGET });
  assert.deepEqual(plan.errors, []);
  assert.deepEqual(plan.problems, []);
  assert.equal(plan.fileSource, "walk");

  assert.deepEqual(
    plan.changes.map((c) => c.file).sort(),
    [
      ".env.example",
      "README.md",
      "app.json",
      "docs/frontend/environment-configuration.md",
      "docs/legal/store-privacy-answers.md",
      "docs/store/play-store-listing.md",
      "e2e/maestro/README.md",
      "e2e/maestro/common/ensure.yaml",
      "e2e/maestro/flows/01-login.yaml",
      "store-assets/play/README.md",
    ],
  );
  assert.deepEqual(
    plan.skipped.map((s) => s.file).sort(),
    [
      "docs/decisions/2026-09-21-sign-in-with-apple.md",
      "docs/decisions/README.md",
      "docs/quality/backend-code-facts-2026-10-24.md",
      "docs/quality/backend-contract-probe-2026-09-24.md",
      "docs/quality/backend-patches/2026-10-24-recipe-report-api/README.md",
      "docs/quality/frontend-audit.md",
      "docs/quality/prelaunch-audit-2026-09.findings.json",
      "docs/quality/prelaunch-audit-2026-09.md",
      "google-services.json",
    ],
  );
  assert.deepEqual(
    plan.review.map((r) => r.file).sort(),
    [
      "docs/quality/android-launch-runbook.md",
      "docs/quality/prelaunch-qa-checklist.md",
      "docs/quality/store-submission-checklist.md",
      "e2e/maestro/README.md",
    ],
  );
  // 옛 값을 찾는 검색 명령 줄은 옛 값 그대로 두고, 같은 파일의 다른 줄은 바꾼다.
  const maestroReadme = plan.changes.find((c) => c.file === "e2e/maestro/README.md");
  assert.match(maestroReadme.content, new RegExp(`pm grant ${TARGET}\\.demo `));
  assert.match(maestroReadme.content, new RegExp(`git grep -n "${OLD_ANDROID}"`));
  assert.deepEqual(plan.review.find((r) => r.file === "e2e/maestro/README.md").hits.map((h) => h.line), [2]);
  assert.ok(!plan.warnings.some((w) => w.includes("e2e/maestro/README.md")), "남겨 둔 검색 줄은 경고하지 않는다");
  assert.deepEqual(
    plan.manualNotes.map((n) => n.file).sort(),
    ["README.md", "docs/frontend/environment-configuration.md", "docs/quality/store-submission-checklist.md"],
  );

  // iOS 는 --ios 가 없으면 문서에서도 그대로다.
  const envDoc = plan.changes.find((c) => c.file === "docs/frontend/environment-configuration.md");
  assert.match(envDoc.content, new RegExp(`\`${OLD_IOS}\\.demo\` \\| \`${TARGET}\\.demo\``));
  assert.match(envDoc.content, new RegExp(`${OLD_ANDROID}_legacy`));
  assert.ok(plan.warnings.some((w) => w.includes("environment-configuration.md:6")), "붙은 값은 경고로 알린다");
});

test("미리 보기가 기본이며 파일을 하나도 바꾸지 않는다", (t) => {
  const root = makeTempDir(t);
  buildFixture(root);
  const before = snapshot(root);

  const result = run(["--android", TARGET, "--root", root]);
  assert.equal(result.code, 0, result.stderr);
  assert.deepEqual(snapshot(root), before);
  assert.match(result.stdout, /미리 보기/);
  assert.match(result.stdout, /app\.json — 1곳 \(android\.package\)/);
  assert.match(result.stdout, /--write 는 거부된다/);
  assert.match(result.stdout, new RegExp(`없는 client: ${TARGET}, ${TARGET}\\.demo`));
  assert.match(result.stdout, /Firebase 에서 할 일/);
  assert.match(result.stdout, /APP_ENV=prod npx expo config --json/);
  assert.ok(!result.stdout.includes(FAKE_API_KEY));

  const explicit = run(["--android", TARGET, "--root", root, "--dry-run"]);
  assert.equal(explicit.code, 0);
  assert.equal(explicit.stdout, result.stdout);
});

test("--write 는 google-services.json 에 demo client 가 없으면 거부하고 아무것도 바꾸지 않는다", (t) => {
  const root = makeTempDir(t);
  buildFixture(root, { googlePackages: [OLD_ANDROID, `${OLD_ANDROID}.demo`, TARGET] });
  const before = snapshot(root);

  const result = run(["--android", TARGET, "--root", root, "--write"]);
  assert.equal(result.code, 2);
  assert.deepEqual(snapshot(root), before);
  assert.match(result.stderr, new RegExp(`없는 client: ${TARGET}\\.demo`));
  assert.match(result.stderr, /거부: google-services\.json/);
  assert.ok(!result.stderr.includes(FAKE_API_KEY));
});

test("--write 는 현재 상태 문서만 고치고 scheme·iOS·기록 문서는 그대로 둔다", (t) => {
  const root = makeTempDir(t);
  buildFixture(root, { googlePackages: [TARGET, `${TARGET}.demo`] });
  const before = snapshot(root);

  const result = run(["--android", TARGET, "--root", root, "--write"]);
  assert.equal(result.code, 0, result.stderr);
  assert.match(result.stdout, /쓰기 후 할 일/);
  assert.match(result.stdout, /prebuild --clean/);
  assert.match(result.stdout, /eas credentials --platform android/);
  // BE-PUSH-7 은 닫혔다(backend-code-facts-2026-10-24.md 7.1): 백엔드에 식별자 변경을 요청하라고 안내하지 않는다.
  assert.match(result.stdout, /백엔드에서 바꿀 값은 없다/);
  assert.match(result.stdout, /OAUTH2_REDIRECT_URI 도 그대로다/);
  assert.doesNotMatch(result.stdout, /백엔드에 새 식별자를 알린다/);

  const after = snapshot(root);
  const expo = JSON.parse(after.get("app.json")).expo;
  assert.equal(expo.android.package, TARGET);
  assert.equal(expo.ios.bundleIdentifier, OLD_IOS);
  assert.equal(expo.scheme, "keepeat");
  assert.equal(expo.slug, "keepeat_front");

  for (const file of ["e2e/maestro/flows/01-login.yaml", "e2e/maestro/common/ensure.yaml"]) {
    assert.match(after.get(file), new RegExp(`^appId: ${TARGET.replaceAll(".", "\\.")}\\.demo$`, "m"), file);
  }
  assert.equal(after.get(".env.example"), `# Firebase config registered for ${TARGET}.demo.\nGOOGLE_SERVICES_JSON=\n`);

  const untouched = [
    "google-services.json",
    "android/app/build.gradle",
    "docs/decisions/2026-09-21-sign-in-with-apple.md",
    "docs/quality/prelaunch-audit-2026-09.md",
    "docs/quality/backend-code-facts-2026-10-24.md",
    "docs/quality/backend-patches/2026-10-24-recipe-report-api/README.md",
    "docs/quality/store-submission-checklist.md",
    "docs/quality/prelaunch-qa-checklist.md",
    "docs/quality/android-launch-runbook.md",
  ];
  for (const file of untouched) assert.equal(after.get(file), before.get(file), file);
  assert.match(after.get("e2e/maestro/README.md"), new RegExp(`git grep -n "${OLD_ANDROID}"`));

  // 다시 돌리면 바꿀 것이 없다(멱등).
  const again = run(["--android", TARGET, "--root", root, "--write"]);
  assert.equal(again.code, 0);
  assert.match(again.stdout, /바꿀 것이 없다/);
  assert.deepEqual(snapshot(root), after);
});

test("--write 가 중간에 실패해도 app.json 은 옛 값이라 다시 실행하면 남은 파일을 고친다", (t) => {
  if (process.getuid?.() === 0) {
    t.skip("root 는 읽기 전용 파일에도 쓸 수 있어 쓰기 실패를 만들 수 없다");
    return;
  }
  const root = makeTempDir(t);
  buildFixture(root, { googlePackages: [TARGET, `${TARGET}.demo`] });
  // 정렬 순서로 app.json 보다 뒤에 오는 파일을 읽기 전용으로 만들어 쓰기를 실패시킨다.
  const blocked = path.join(root, "e2e/maestro/flows/01-login.yaml");
  chmodSync(blocked, 0o444);

  assert.throws(() => run(["--android", TARGET, "--root", root, "--write"]), { code: "EACCES" });
  const appAfterFailure = JSON.parse(readFileSync(path.join(root, "app.json"), "utf8")).expo;
  assert.equal(appAfterFailure.android.package, OLD_ANDROID, "app.json 은 마지막에 쓰므로 옛 값 그대로다");
  assert.ok(readFileSync(blocked, "utf8").includes(`appId: ${OLD_ANDROID}.demo\n`));
  assert.ok(readFileSync(path.join(root, ".env.example"), "utf8").includes(`${TARGET}.demo`), "앞쪽 파일은 이미 바뀌었다");

  chmodSync(blocked, 0o644);
  const retry = run(["--android", TARGET, "--root", root, "--write"]);
  assert.equal(retry.code, 0, retry.stderr);
  assert.doesNotMatch(retry.stdout, /바꿀 것이 없다/);
  assert.equal(JSON.parse(readFileSync(path.join(root, "app.json"), "utf8")).expo.android.package, TARGET);
  for (const file of ["e2e/maestro/flows/01-login.yaml", "e2e/maestro/common/ensure.yaml"]) {
    assert.ok(readFileSync(path.join(root, file), "utf8").includes(`appId: ${TARGET}.demo\n`), file);
  }
});

test("googleServicesFile 이 루트가 아닌 경로를 가리켜도 그 Firebase 파일은 고치지 않는다", (t) => {
  const root = makeTempDir(t);
  buildFixture(root);
  rmSync(path.join(root, "google-services.json"));
  put(root, "app.json", appJson(OLD_ANDROID, OLD_IOS, "./config/google-services.json"));
  // Firebase 에서 다시 내려받은 파일에는 옛 client 와 새 client 가 함께 들어 있을 수 있다.
  const firebase = googleServices([OLD_ANDROID, `${OLD_ANDROID}.demo`, TARGET, `${TARGET}.demo`]);
  put(root, "config/google-services.json", firebase);

  const plan = planIdentifierChange({ root, android: TARGET });
  assert.deepEqual(plan.problems, []);
  assert.equal(plan.googleServices.file, "config/google-services.json");
  assert.equal(plan.googleServices.ok, true);
  assert.ok(!plan.changes.some((c) => c.file === "config/google-services.json"), "치환 대상이면 안 된다");
  assert.ok(plan.skipped.some((s) => s.file === "config/google-services.json"));

  const result = run(["--android", TARGET, "--root", root, "--write"]);
  assert.equal(result.code, 0, result.stderr);
  assert.equal(readFileSync(path.join(root, "config/google-services.json"), "utf8"), firebase);
  assert.equal(JSON.parse(readFileSync(path.join(root, "app.json"), "utf8")).expo.android.package, TARGET);
  assert.ok(!result.stdout.includes(FAKE_API_KEY));
});

test("--ios 를 주면 iOS 값과 문서의 iOS 열도 바꾼다", (t) => {
  const root = makeTempDir(t);
  buildFixture(root, { googlePackages: [TARGET, `${TARGET}.demo`] });
  const result = run(["--android", TARGET, "--ios", "org.keepeat.fixtureios", "--root", root, "--write"]);
  assert.equal(result.code, 0, result.stderr);
  const after = snapshot(root);
  const expo = JSON.parse(after.get("app.json")).expo;
  assert.equal(expo.ios.bundleIdentifier, "org.keepeat.fixtureios");
  assert.equal(expo.android.package, TARGET);
  assert.match(
    after.get("docs/frontend/environment-configuration.md"),
    /`org\.keepeat\.fixtureios\.demo` \| `org\.keepeat\.fixture\.demo`/,
  );
});

test("검증에 실패하면 종료 코드 1 이고 파일을 바꾸지 않는다", (t) => {
  const root = makeTempDir(t);
  buildFixture(root, { googlePackages: ["com.example.keepeat", "com.example.keepeat.demo"] });
  const before = snapshot(root);
  const result = run(["--android", "com.example.keepeat", "--root", root, "--write"]);
  assert.equal(result.code, 1);
  assert.match(result.stderr, /검증 실패/);
  assert.deepEqual(snapshot(root), before);
});

test("인자 해석", () => {
  assert.deepEqual(parseArgs(["--android", "com.keepeat.app"]), {
    android: "com.keepeat.app",
    ios: null,
    write: false,
    dryRun: false,
    root: null,
    help: false,
  });
  assert.equal(parseArgs(["--android=com.keepeat.app", "--write"]).write, true);
  assert.equal(parseArgs(["--android", "a.b", "--ios=c.d"]).ios, "c.d");
  assert.throws(() => parseArgs([]), /필수/);
  assert.throws(() => parseArgs(["--android"]), /값이 필요/);
  assert.throws(() => parseArgs(["--android", "--write"]), /값이 필요/);
  assert.throws(() => parseArgs(["--android", "a.b", "--force"]), /알 수 없는 인자/);
  assert.throws(() => parseArgs(["--android", "a.b", "--write", "--dry-run"]), /함께 쓸 수 없다/);
  assert.equal(run(["--help"]).code, 0);
  assert.equal(run([]).code, 1);
});

test("Git 저장소에서는 git ls-files 로 찾고 무시된 폴더는 보지 않는다", (t) => {
  try {
    execFileSync("git", ["--version"], { stdio: "ignore" });
  } catch {
    t.skip("git 없음");
    return;
  }
  const root = makeTempDir(t);
  buildFixture(root);
  put(root, ".gitignore", "/android\n/ignored-notes.md\n");
  put(root, "ignored-notes.md", `${OLD_ANDROID}\n`);
  execFileSync("git", ["init", "-q"], { cwd: root });
  execFileSync("git", ["add", "app.json"], { cwd: root });

  const plan = planIdentifierChange({ root, android: TARGET });
  assert.equal(plan.fileSource, "git");
  const seen = [...plan.changes, ...plan.skipped, ...plan.review].map((x) => x.file);
  assert.ok(seen.includes("app.json"), "추적 파일");
  assert.ok(seen.includes("README.md"), "추적 안 된 비무시 파일");
  assert.ok(!seen.includes("ignored-notes.md"));
  assert.ok(!seen.some((f) => f.startsWith("android/")));
});

// ---------------------------------------------------------------------------
// 실제 저장소(계획만 계산한다 — planIdentifierChange 는 파일을 쓰지 않는다)

// 자동 치환하면 안 되는 파일의 기대 규칙. 스크립트의 분류 표를 가져다 쓰면 검사가 저절로 참이 되므로
// 테스트 쪽에 따로 적는다. 스크립트의 HISTORICAL_RULES·NEVER_REWRITE·REVIEW_ONLY 를 바꾸면 여기도 맞춘다.
const EXPECTED_NOT_REWRITTEN = [
  (f) => f.startsWith("docs/decisions/"),
  (f) => f.startsWith("docs/quality/backend-patches/"),
  (f) => f.startsWith("docs/quality/") && /audit/i.test(path.posix.basename(f)),
  (f) => f.startsWith("docs/") && /\d{4}-\d{2}/.test(path.posix.basename(f)),
  (f) =>
    [
      "google-services.json",
      "scripts/set-app-identifier.mjs",
      "scripts/test/set-app-identifier.test.mjs",
      "docs/quality/store-submission-checklist.md",
      "docs/quality/prelaunch-open-items.md",
      "docs/quality/prelaunch-qa-checklist.md",
      "docs/quality/android-launch-runbook.md",
    ].includes(f),
];

function isGitWorkTree(dir) {
  try {
    execFileSync("git", ["-C", dir, "rev-parse", "--show-toplevel"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

test("실제 저장소: git ls-files 로 찾고, 기록·절차 문서는 자동 치환하지 않으며, Maestro appId 는 모두 바꾼다", (t) => {
  if (!isGitWorkTree(REPO)) {
    t.skip("Git 작업 트리가 아니다(git 없음 또는 압축본)");
    return;
  }
  const appJsonBefore = readFileSync(path.join(REPO, "app.json"), "utf8");
  const current = JSON.parse(appJsonBefore).expo;

  const plan = planIdentifierChange({ root: REPO, android: TARGET });
  assert.deepEqual(plan.errors, []);
  assert.deepEqual(plan.problems, [], plan.problems.join("\n"));
  assert.equal(plan.fileSource, "git");
  assert.equal(plan.current.android, current.android.package);

  const changed = plan.changes.map((c) => c.file);
  assert.ok(changed.includes("app.json"));
  for (const file of changed) {
    assert.ok(!EXPECTED_NOT_REWRITTEN.some((rule) => rule(file)), `${file} 는 기록·절차 문서라 자동 치환하면 안 된다`);
    // docs/quality 는 기록과 절차가 섞인 폴더다. 새 파일에 옛 값이 생기면 스크립트의 HISTORICAL_RULES 나
    // REVIEW_ONLY 에 넣어 사람이 고치게 한다.
    assert.ok(!file.startsWith("docs/quality/"), `${file}: docs/quality 파일은 분류 규칙에 넣는다`);
  }

  const reviewed = plan.review.map((r) => r.file);
  for (const file of ["docs/quality/prelaunch-qa-checklist.md", "docs/quality/store-submission-checklist.md"]) {
    // 식별자를 바꾼 뒤에는 이 문서에 현재 값이 없을 수 있다(옛 값만 기록으로 남음). 그때는 고칠 줄이 없다.
    if (!readFileSync(path.join(REPO, file), "utf8").includes(current.android.package)) continue;
    assert.ok(reviewed.includes(file), `${file} 는 사람이 읽고 고칠 파일이어야 한다`);
  }

  const trackedYamlWithAppId = execFileSync("git", ["-C", REPO, "ls-files", "-z", "--", "e2e/maestro"], {
    encoding: "utf8",
  })
    .split("\0")
    .filter((f) => /\.ya?ml$/.test(f) && existsSync(path.join(REPO, f)))
    .filter((f) => /^\s*appId\s*:/m.test(readFileSync(path.join(REPO, f), "utf8")));
  assert.ok(trackedYamlWithAppId.length > 0);
  const appIdLine = new RegExp(`^appId: ${TARGET.replaceAll(".", "\\.")}\\.demo$`, "m");
  for (const file of trackedYamlWithAppId) {
    const change = plan.changes.find((c) => c.file === file);
    assert.ok(change, `${file} appId 가 바뀌어야 한다`);
    assert.match(change.content, appIdLine, file);
  }

  const expo = JSON.parse(plan.changes.find((c) => c.file === "app.json").content).expo;
  assert.equal(expo.android.package, TARGET);
  assert.equal(expo.ios.bundleIdentifier, current.ios.bundleIdentifier);
  assert.equal(expo.scheme, current.scheme);
  assert.equal(readFileSync(path.join(REPO, "app.json"), "utf8"), appJsonBefore, "계획 계산은 파일을 쓰지 않는다");
});

// ---------------------------------------------------------------------------
// CLI 진입점(`node <경로>`). 다른 테스트는 main() 을 직접 부르므로 진입 조건 검사는 여기서만 걸린다.

function runCli(entry, args) {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  return spawnSync(process.execPath, [entry, ...args], { encoding: "utf8", env });
}

test("node 로 직접 실행하면 main() 이 돈다 — 심볼릭 링크 경로로 실행해도 조용히 0 으로 끝나지 않는다", (t) => {
  const direct = runCli(SCRIPT, ["--help"]);
  assert.equal(direct.status, 0, direct.stderr);
  assert.match(direct.stdout, /사용법: node scripts\/set-app-identifier\.mjs/);

  // macOS 의 임시 폴더(/var → /private/var)처럼 링크를 거친 경로. Node 는 진입 모듈을 실제 경로로 바꾼다.
  const dir = makeTempDir(t);
  const linkedScripts = path.join(dir, "scripts-link");
  try {
    symlinkSync(path.join(REPO, "scripts"), linkedScripts, "dir");
  } catch (error) {
    t.skip(`심볼릭 링크를 만들 수 없다: ${error.code}`);
    return;
  }
  const linkedEntry = path.join(linkedScripts, "set-app-identifier.mjs");
  const viaLink = runCli(linkedEntry, ["--help"]);
  assert.equal(viaLink.status, 0, viaLink.stderr);
  assert.match(viaLink.stdout, /사용법: node scripts\/set-app-identifier\.mjs/);

  const badArgs = runCli(linkedEntry, []);
  assert.equal(badArgs.status, 1, "인자 오류는 종료 코드 1 이어야 한다");
  assert.match(badArgs.stderr, /--android <pkg> 는 필수다/);
});

test("이 도구와 테스트에는 Expo placeholder 문자열이 그대로 들어 있지 않다(체크리스트 10.1 git grep)", () => {
  const pattern = new RegExp(["com", "anonymous"].join("."));
  for (const rel of ["scripts/set-app-identifier.mjs", "scripts/test/set-app-identifier.test.mjs"]) {
    assert.ok(!pattern.test(readFileSync(path.join(REPO, rel), "utf8")), rel);
  }
});
