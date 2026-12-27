#!/usr/bin/env node
// 앱 식별자(Android package, 선택으로 iOS bundle identifier) 일괄 변경 도구.
//
// 사용법 (저장소 루트에서)
//   node scripts/set-app-identifier.mjs --android com.keepeat.app            # 미리 보기(기본값, 파일을 바꾸지 않음)
//   node scripts/set-app-identifier.mjs --android com.keepeat.app --write    # 실제로 고침
//   node scripts/set-app-identifier.mjs --android <pkg> --ios <bundleId> [--write]
//
// 옵션
//   --android <pkg>   필수. production package. demo 는 app.config.ts 가 <pkg>.demo, 개발용 앱은 <pkg>.dev 로 만든다.
//   --ios <bundleId>  선택. 주지 않으면 iOS 식별자와 문서의 iOS 값은 그대로 둔다(1.0 은 Android 단독, iOS 보류).
//   --dry-run         기본값. 바뀔 파일과 줄, 바꾸지 않는 파일과 이유를 출력만 한다.
//   --write           실제로 쓴다. google-services.json 에 <pkg> 와 <pkg>.demo client 가 모두 있어야 한다.
//   --root <dir>      저장소 루트(기본: 이 파일의 상위 폴더). 테스트에서 임시 사본을 가리킬 때 쓴다.
//
// 하는 일
//   - 값 검증: Android applicationId 규칙(세그먼트 2개 이상, 영문자로 시작, [a-z0-9_]), Java·Kotlin 예약어,
//     예약 네임스페이스(com.example, android, java 등), Play 길이 제한(<pkg>.demo 기준).
//   - 옛 값은 app.json 에서 읽는다(expo.android.package, expo.ios.bundleIdentifier). 하드코딩하지 않는다.
//   - `git ls-files`(추적 + 추적 안 된 비무시 파일)로 찾은 텍스트 파일에서 옛 값을 정확히 일치하는 경우만
//     새 값으로 바꾼다. `<옛 값>.demo` 는 `<새 값>.demo`, `<옛 값>.dev` 는 `<새 값>.dev` 가 된다. app.json, e2e/maestro 의 appId,
//     README, .env.example, 현재 상태를 설명하는 docs 가 여기에 해당한다.
//   - 쓰기 후 app.json 의 android.package·scheme, Maestro appId(= <pkg>.demo)를 다시 확인한다.
//   - app.json 은 마지막에 쓴다. 중간에 쓰기가 실패해도 app.json 에 옛 값이 남아 있어 다시 실행하면 남은 파일을 고친다.
//
// 하지 않는 일
//   - scheme(keepeat / keepeat-demo)은 바꾸지 않는다. Google 로그인 redirect 와 묶여 있다.
//   - google-services.json(루트 파일과 app.json expo.android.googleServicesFile 이 가리키는 파일)은 고치지 않는다.
//     Firebase 에서 다시 내려받아 교체하는 파일이다.
//   - 기록 문서(docs/decisions, 감사 기록, 이름에 날짜가 붙은 docs, 백엔드 패치 보존본)는 고치지 않는다.
//   - 옛 placeholder 를 일부러 가리키는 문장이 섞인 문서(제출 체크리스트, 출시 런북 등)와, 어느 파일이든
//     옛 값이 남았는지 찾는 검색 명령 줄(`git grep -n "<옛 값>"`)은 줄만 보여 주고 사람이 고친다.
//   - 로컬 android/·ios/(Git 제외 생성물), EAS credentials, Firebase·Play 콘솔은 건드리지 않는다.
//     쓰기 후 출력되는 "쓰기 후 할 일"을 사람이 직접 한다.
//
// 종료 코드: 0 성공(미리 보기 포함), 1 인자·검증 오류, 2 --write 거부(google-services.json 미준비 등).
// 테스트: scripts/test/set-app-identifier.test.mjs

import { execFileSync } from "node:child_process";
import {
  existsSync,
  readFileSync,
  readdirSync,
  realpathSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const DEFAULT_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const DEMO_SUFFIX = ".demo";

// Play 업로드 검사가 "150 characters or fewer" 를 요구한다는 보고 기준이다(커뮤니티 인용, 공식 문서에서는
// 확인하지 못함 — 확인 필요). demo 는 Play 에 올리지 않지만 같은 규칙을 <pkg>.demo 에 적용해 여유를 둔다.
export const MAX_PACKAGE_LENGTH = 150;

// 체크리스트 10.1 의 placeholder `git grep` 검사(결과가 감사 기록뿐이어야 함)에 이 파일이 걸리지 않도록
// 이어 붙여 만든다.
const EXPO_PLACEHOLDER_PREFIX = ["com", "anonymous"].join(".");

// Expo CLI 54.0.27 `build/src/utils/validateApplicationId.js` 의 RESERVED_ANDROID_PACKAGE_NAME_SEGMENTS
// (Java 키워드 + 리터럴). prebuild 가 package 를 Java/Kotlin 패키지 이름(namespace)으로도 쓴다.
const JAVA_RESERVED = new Set([
  "_", "abstract", "assert", "boolean", "break", "byte", "case", "catch", "char", "class",
  "const", "continue", "default", "do", "double", "else", "enum", "extends", "final",
  "finally", "float", "for", "goto", "if", "implements", "import", "instanceof", "int",
  "interface", "long", "native", "new", "package", "private", "protected", "public",
  "return", "short", "static", "super", "switch", "synchronized", "this", "throw",
  "throws", "transient", "try", "void", "volatile", "while", "true", "false", "null",
  "strictfp",
]);

// Kotlin hard keyword. prebuild 가 MainActivity.kt 첫 줄에 `package <pkg>` 를 백틱 없이 쓰므로
// (로컬 android/app/src/main/java/.../MainActivity.kt) 세그먼트가 키워드면 컴파일이 깨진다.
const KOTLIN_HARD_KEYWORDS = new Set([
  "as", "break", "class", "continue", "do", "else", "false", "for", "fun", "if", "in",
  "interface", "is", "null", "object", "package", "return", "super", "this", "throw",
  "true", "try", "typealias", "typeof", "val", "var", "when", "while",
]);

const RESERVED_ANDROID_PREFIXES = [
  {
    prefix: "com.example",
    reason:
      'Play Console 이 "com.example" 은 제한된 이름이라며 업로드를 거부한다(업로드 오류 문구 보고 기준, 확인 필요)',
  },
  { prefix: EXPO_PLACEHOLDER_PREFIX, reason: "Expo 기본 placeholder — 바꾸려는 대상 자체다" },
  { prefix: "android", reason: "Android 플랫폼 네임스페이스" },
  { prefix: "androidx", reason: "AndroidX 라이브러리 네임스페이스" },
  { prefix: "java", reason: "JDK 네임스페이스" },
  { prefix: "javax", reason: "JDK 네임스페이스" },
  { prefix: "kotlin", reason: "Kotlin 표준 라이브러리 네임스페이스" },
  { prefix: "kotlinx", reason: "Kotlin 라이브러리 네임스페이스" },
  { prefix: "dalvik", reason: "Android 런타임 네임스페이스" },
  { prefix: "com.android", reason: "Android 플랫폼 앱 네임스페이스" },
  {
    prefix: "com.google",
    reason: "Google 소유 네임스페이스(Play 거부 여부는 확인 필요, 쓸 이유가 없어 막는다)",
  },
];

const RESERVED_IOS_PREFIXES = [
  { prefix: "com.example", reason: "예시용 네임스페이스" },
  { prefix: EXPO_PLACEHOLDER_PREFIX, reason: "Expo 기본 placeholder — 바꾸려는 대상 자체다" },
  { prefix: "com.apple", reason: "Apple 소유 네임스페이스" },
];

// 당시 사실의 기록이라 절대 고치지 않는 문서. 판단 근거: 2026-10-24 `git grep -n` 결과를 한 줄씩 읽음.
const HISTORICAL_RULES = [
  {
    test: (p) => p.startsWith("docs/decisions/"),
    reason: "결정 기록(docs/decisions) — 당시 결정의 근거",
  },
  {
    test: (p) => p.startsWith("docs/quality/backend-patches/"),
    reason: "백엔드 참고 구현 패치 보존본",
  },
  {
    test: (p) => p.startsWith("docs/quality/") && /audit/i.test(path.posix.basename(p)),
    reason: "감사 기록",
  },
  {
    test: (p) => p.startsWith("docs/") && /\d{4}-\d{2}/.test(path.posix.basename(p)),
    reason: "이름에 날짜가 붙은 기록 문서(사실 확인·실측·요청·감사)",
  },
];

const GOOGLE_SERVICES_REASON =
  "Firebase 에서 다시 내려받아 교체하는 파일 — 글자만 바꾸면 Firebase 등록과 어긋난다";

// app.json 의 googleServicesFile 이 다른 경로를 가리키면 planIdentifierChange 가 그 경로도 더한다.
const NEVER_REWRITE = new Map([
  ["google-services.json", GOOGLE_SERVICES_REASON],
  ["scripts/set-app-identifier.mjs", "이 도구"],
  ["scripts/test/set-app-identifier.test.mjs", "이 도구의 테스트"],
]);

// 현재 상태 문서지만 옛 placeholder 를 일부러 가리키는 문장이 섞여 있어 자동 치환하면 뜻이 틀어진다.
// 예: 제출 체크리스트 0절 1번 "app.json 의 <옛 값>(Android)는 Expo 기본값입니다".
const REVIEW_ONLY = new Map([
  [
    "docs/quality/store-submission-checklist.md",
    "식별자 변경 절차 문서 — 옛 placeholder 를 가리키는 문장(0절 1번, 2.1, 2.5, 10.1)이 섞여 있다",
  ],
  [
    "docs/quality/prelaunch-open-items.md",
    "결정·질문 이력 문서 — 옛 값을 가리키는 문장인지 읽고 고친다",
  ],
  [
    "docs/quality/prelaunch-qa-checklist.md",
    "날짜별 실기 검증 기록이 섞여 있다 — 절차 문장만 고친다",
  ],
  [
    "docs/quality/android-launch-runbook.md",
    "출시 절차 문서 — 옛 값이 남았는지 찾는 명령처럼 옛 placeholder 를 일부러 가리키는 줄이 섞여 있다",
  ],
]);

// 옛 값이 남았는지 찾는 검색 명령 줄(`git grep -n "<옛 값>"` 등). 바꾸면 검사 자체가 틀어지므로 어느 파일에서든
// 옛 값 그대로 두고 "사람이 읽고 고칠 파일"에 줄을 보여 준다.
const SEARCH_COMMAND_LINE = /\b(?:git\s+grep|grep|rg|ag)\s/;

// 식별자를 바꾼 뒤 사실이 아니게 되는 문장. 글자 치환으로는 고칠 수 없어 위치만 알려 준다.
// 패턴이 파일에 남아 있을 때만 출력되므로 문장을 고치면 저절로 사라진다.
const MANUAL_NOTES = [
  {
    file: "README.md",
    pattern: /기존 식별자\(/,
    note: "production 앱이 '기존 식별자를 유지한다'는 문장 — 식별자를 바꾼 뒤에는 사실이 아니다",
  },
  {
    file: "docs/frontend/environment-configuration.md",
    pattern: /production 이름과 식별자, scheme은 변경하지 않는다/,
    note: "체크리스트 2.5 가 고치라고 한 문장 — 새 식별자로 바꾼 날짜와 이후 변경 금지로 고쳐 쓴다",
  },
  {
    file: "docs/quality/store-submission-checklist.md",
    pattern: /새 앱 식별자 값이 아직 없음/,
    note: "0절 1번 행과 2.1·2.5·10.1 체크 항목을 완료 상태로 갱신한다",
  },
  {
    file: "docs/quality/prelaunch-open-items.md",
    pattern: /^\| C-0 \|/,
    note: "C-0(새 앱 식별자 값) 행을 확정 값으로 갱신한다",
  },
];

const BINARY_EXTENSIONS = new Set([
  ".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".icns", ".bmp", ".ttf", ".otf",
  ".woff", ".woff2", ".mp3", ".mp4", ".mov", ".webm", ".zip", ".gz", ".tgz", ".jar",
  ".aab", ".apk", ".keystore", ".jks", ".p12", ".pdf", ".swp",
]);
const MAX_TEXT_FILE_BYTES = 5 * 1024 * 1024;
const WALK_SKIP_DIRS = new Set([
  ".git", "node_modules", "android", "ios", ".expo", "dist", "web-build",
]);

export class UsageError extends Error {}

// ---------------------------------------------------------------------------
// 검증

function matchesPrefix(value, prefix) {
  return value === prefix || value.startsWith(`${prefix}.`);
}

/** Android package(applicationId) 검증. errors 가 비어 있으면 쓸 수 있는 값이다. */
export function validateAndroidPackage(value) {
  const errors = [];
  const warnings = [];
  if (typeof value !== "string" || value.length === 0) {
    errors.push("--android 값이 비어 있다");
    return { errors, warnings };
  }
  if (/\s/.test(value)) errors.push("공백이 들어 있다");

  const segments = value.split(".");
  if (segments.length < 2) {
    errors.push("세그먼트가 2개 이상이어야 한다(점 1개 이상). 예: com.keepeat.app");
  }
  segments.forEach((segment, index) => {
    if (segment.length === 0) {
      errors.push(`${index + 1}번째 세그먼트가 비어 있다(점이 연속되거나 맨 앞·맨 뒤에 있음)`);
      return;
    }
    if (!/^[A-Za-z]/.test(segment)) {
      errors.push(`"${segment}": 세그먼트는 영문자로 시작해야 한다`);
    }
    if (/[^A-Za-z0-9_]/.test(segment)) {
      errors.push(`"${segment}": 영문자·숫자·밑줄(_)만 쓸 수 있다`);
    }
    if (/[A-Z]/.test(segment)) {
      errors.push(
        `"${segment}": 대문자 — Android 는 허용하지만 관례와 콘솔 입력 실수 방지를 위해 이 도구는 소문자만 받는다`,
      );
    }
    if (JAVA_RESERVED.has(segment)) {
      errors.push(`"${segment}": Java 예약어라 패키지 세그먼트로 쓸 수 없다`);
    } else if (KOTLIN_HARD_KEYWORDS.has(segment)) {
      errors.push(
        `"${segment}": Kotlin 예약어 — prebuild 가 만드는 MainActivity.kt 의 package 선언이 컴파일되지 않는다`,
      );
    }
  });

  if (segments.at(-1) === "demo") {
    errors.push(
      "마지막 세그먼트가 demo — demo 앱은 app.config.ts 가 <pkg>.demo 로 만든다. production 값을 넣는다",
    );
  }
  if (segments.at(-1) === "dev") {
    errors.push(
      "마지막 세그먼트가 dev — 개발용 앱은 app.config.ts 가 <pkg>.dev 로 만든다. production 값을 넣는다",
    );
  }
  for (const { prefix, reason } of RESERVED_ANDROID_PREFIXES) {
    if (matchesPrefix(value, prefix)) errors.push(`${prefix}.* 는 쓸 수 없다 — ${reason}`);
  }
  const demoLength = value.length + DEMO_SUFFIX.length;
  if (demoLength > MAX_PACKAGE_LENGTH) {
    errors.push(
      `너무 길다 — demo 값(<pkg>.demo)이 ${demoLength}자. ${MAX_PACKAGE_LENGTH}자 이하여야 한다(Play 길이 제한 보고 기준, 확인 필요)`,
    );
  }

  if (errors.length === 0 && value.includes("_")) {
    warnings.push(
      "밑줄(_)은 iOS 번들 ID 에 쓸 수 없다. 나중에 iOS 를 같은 값으로 맞추려면 밑줄 없는 값을 고른다",
    );
  }
  if (errors.length === 0 && matchesPrefix(value, "io.github") && segments[2]) {
    warnings.push(
      `io.github.${segments[2]} 형식은 GitHub 계정·조직 "${segments[2]}" 소유자를 뜻하는 관례다. 팀이 그 계정을 소유하는지 확인한다(Play 가 소유를 검증하는지는 확인 필요)`,
    );
  }
  return { errors, warnings };
}

/** iOS bundle identifier 검증. iOS 는 1.0 에서 보류라 최소 규칙만 본다. */
export function validateIosBundleId(value) {
  const errors = [];
  const warnings = [];
  if (typeof value !== "string" || value.length === 0) {
    errors.push("--ios 값이 비어 있다");
    return { errors, warnings };
  }
  if (/\s/.test(value)) errors.push("공백이 들어 있다");
  const segments = value.split(".");
  if (segments.length < 2) errors.push("세그먼트가 2개 이상이어야 한다(역도메인 형식)");
  segments.forEach((segment, index) => {
    if (segment.length === 0) {
      errors.push(`${index + 1}번째 세그먼트가 비어 있다`);
      return;
    }
    if (/[^A-Za-z0-9-]/.test(segment)) {
      errors.push(`"${segment}": 영문자·숫자·하이픈(-)만 쓸 수 있다(Apple 규칙, 밑줄 불가)`);
    }
  });
  if (segments.at(-1) === "demo") {
    errors.push("마지막 세그먼트가 demo — demo 번들은 app.config.ts 가 <bundleId>.demo 로 만든다");
  }
  if (segments.at(-1) === "dev") {
    errors.push("마지막 세그먼트가 dev — 개발용 번들은 app.config.ts 가 <bundleId>.dev 로 만든다");
  }
  for (const { prefix, reason } of RESERVED_IOS_PREFIXES) {
    if (matchesPrefix(value, prefix)) errors.push(`${prefix}.* 는 쓸 수 없다 — ${reason}`);
  }
  if (errors.length === 0 && /[A-Z]/.test(value)) {
    warnings.push("대문자가 있다. Apple 은 허용하지만 Android 값과 맞추려면 소문자를 권한다");
  }
  return { errors, warnings };
}

// ---------------------------------------------------------------------------
// google-services.json 확인

function clientPackage(client) {
  const name = client?.client_info?.android_client_info?.package_name;
  return typeof name === "string" ? name : null;
}

/**
 * google-services.json 에 <pkg> 와 <pkg>.demo client 가 모두 있는지 본다.
 * API 키 등 값은 읽기만 하고 결과에 담지 않는다.
 */
export function checkGoogleServices(root, androidPackage, relativeFile = "google-services.json") {
  const required = [androidPackage, `${androidPackage}${DEMO_SUFFIX}`];
  const absolute = path.resolve(root, relativeFile);
  const file = toPosix(path.relative(root, absolute));
  const base = { file, required, present: [], missing: required, projectId: null, warnings: [] };
  if (!existsSync(absolute)) {
    return { ...base, ok: false, error: "파일이 없다" };
  }
  let json;
  try {
    json = JSON.parse(readFileSync(absolute, "utf8"));
  } catch {
    return { ...base, ok: false, error: "JSON 으로 읽을 수 없다" };
  }
  const clients = Array.isArray(json?.client) ? json.client : [];
  const present = clients.map(clientPackage).filter(Boolean);
  const missing = required.filter((pkg) => !present.includes(pkg));
  const warnings = required
    .filter((pkg) => present.includes(pkg))
    .filter((pkg) => {
      const client = clients.find((c) => clientPackage(c) === pkg);
      return !Array.isArray(client?.api_key) || client.api_key.length === 0;
    })
    .map((pkg) => `${pkg} client 에 api_key 항목이 없다 — 푸시 초기화가 실패할 수 있다(확인 필요)`);
  const projectId =
    typeof json?.project_info?.project_id === "string" ? json.project_info.project_id : null;
  return { ...base, ok: missing.length === 0, present, missing, projectId, warnings };
}

function formatFirebaseSteps(guard) {
  const project = guard.projectId ? `프로젝트 \`${guard.projectId}\`` : "KeepEat 프로젝트";
  return [
    "Firebase 에서 할 일(콘솔 메뉴 이름은 바뀔 수 있다):",
    `  1. Firebase 콘솔 → ${project} → 프로젝트 설정 → 일반 → 내 앱 → 앱 추가 → Android.`,
    `  2. 패키지 이름에 ${guard.missing.join(", ")} 를 하나씩 등록한다. 서명 인증서 SHA-1 은 푸시(FCM)만 쓰면 필수가 아니다(확인 필요).`,
    `  3. 프로젝트 설정에서 google-services.json 을 다시 내려받아 두 client(${guard.required.join(", ")})가 모두 있는지 보고 저장소의 ${guard.file} 파일을 교체한다.`,
    "  4. (조건부) Google Cloud Console 에서 API 키에 Android 앱 제한을 걸어 두었다면 새 package 와 서명 인증서 지문을 추가한다(확인 필요).",
    "  5. 이 스크립트를 다시 실행한다.",
  ];
}

// ---------------------------------------------------------------------------
// 파일 찾기와 치환

function toPosix(p) {
  return p.split(path.sep).join("/");
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * 옛 값이 식별자 전체로 나올 때만 바꾸는 치환기. 앞에는 식별자 문자나 점이 오면 안 되고,
 * 뒤에는 식별자 문자나 하이픈이 오면 안 된다. 뒤의 점은 허용해 `<옛 값>.demo` → `<새 값>.demo`,
 * `<옛 값>.dev` → `<새 값>.dev`.
 */
export function createReplacer(pairs) {
  const sorted = [...pairs].sort((a, b) => b.from.length - a.from.length);
  const map = new Map(sorted.map(({ from, to }) => [from, to]));
  const source = `(?<![A-Za-z0-9_.\\-])(?:${sorted.map(({ from }) => escapeRegExp(from)).join("|")})(?![A-Za-z0-9_\\-])`;
  return {
    test(text) {
      return new RegExp(source).test(text);
    },
    replace(text) {
      return text.replace(new RegExp(source, "g"), (match) => map.get(match));
    },
  };
}

function listCandidateFiles(root) {
  try {
    const top = execFileSync("git", ["-C", root, "rev-parse", "--show-toplevel"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    if (realpathSync(top) === realpathSync(root)) {
      const out = execFileSync(
        "git",
        ["-C", root, "ls-files", "-z", "--cached", "--others", "--exclude-standard"],
        { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 64 * 1024 * 1024 },
      );
      const files = [...new Set(out.split("\0").filter(Boolean))];
      return { source: "git", files: files.filter((f) => existsSync(path.join(root, f))).sort() };
    }
  } catch {
    // Git 저장소가 아니면(테스트용 임시 사본) 아래 폴더 순회로 대신한다.
  }
  const files = [];
  const walk = (dir) => {
    for (const entry of readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const rel = dir ? `${dir}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (!WALK_SKIP_DIRS.has(entry.name)) walk(rel);
      } else if (entry.isFile()) {
        files.push(rel);
      }
    }
  };
  walk("");
  return { source: "walk", files: files.sort() };
}

function readTextFile(absolute) {
  if (BINARY_EXTENSIONS.has(path.extname(absolute).toLowerCase())) return null;
  const stat = statSync(absolute);
  if (!stat.isFile() || stat.size > MAX_TEXT_FILE_BYTES) return null;
  const buffer = readFileSync(absolute);
  if (buffer.subarray(0, 8192).includes(0)) return null;
  return buffer.toString("utf8");
}

function classify(file, neverRewrite = NEVER_REWRITE) {
  if (neverRewrite.has(file)) return { kind: "never", reason: neverRewrite.get(file) };
  for (const rule of HISTORICAL_RULES) {
    if (rule.test(file)) return { kind: "historical", reason: rule.reason };
  }
  if (REVIEW_ONLY.has(file)) return { kind: "review", reason: REVIEW_ONLY.get(file) };
  return { kind: "rewrite" };
}

function labelFor(file, line) {
  if (file === "app.json") {
    const key = /"([A-Za-z]+)"\s*:/.exec(line)?.[1];
    if (key === "package") return "android.package";
    if (key === "bundleIdentifier") return "ios.bundleIdentifier";
    return key ?? "본문";
  }
  if (/\.ya?ml$/.test(file) && /^\s*appId\s*:/.test(line)) return "appId";
  return "본문";
}

function readAppConfig(root) {
  const appJsonPath = path.join(root, "app.json");
  if (!existsSync(appJsonPath)) throw new UsageError(`app.json 이 없다: ${appJsonPath}`);
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(appJsonPath, "utf8"));
  } catch {
    throw new UsageError("app.json 을 JSON 으로 읽을 수 없다");
  }
  const expo = parsed?.expo ?? {};
  const android = expo.android?.package;
  if (typeof android !== "string" || !android) {
    throw new UsageError("app.json 에 expo.android.package 가 없다");
  }
  return {
    android,
    ios: typeof expo.ios?.bundleIdentifier === "string" ? expo.ios.bundleIdentifier : null,
    scheme: expo.scheme,
    googleServicesFile:
      typeof expo.android?.googleServicesFile === "string"
        ? expo.android.googleServicesFile
        : "./google-services.json",
  };
}

/**
 * 무엇을 바꿀지 계산한다. 파일은 쓰지 않는다.
 * @param {{ root: string, android: string, ios?: string | null }} options
 */
export function planIdentifierChange({ root, android, ios = null }) {
  const current = readAppConfig(root);
  const androidCheck = validateAndroidPackage(android);
  const iosCheck = ios ? validateIosBundleId(ios) : { errors: [], warnings: [] };
  const errors = [
    ...androidCheck.errors.map((e) => `Android: ${e}`),
    ...iosCheck.errors.map((e) => `iOS: ${e}`),
  ];
  const warnings = [
    ...androidCheck.warnings.map((w) => `Android: ${w}`),
    ...iosCheck.warnings.map((w) => `iOS: ${w}`),
  ];
  if (ios && !current.ios) errors.push("iOS: app.json 에 expo.ios.bundleIdentifier 가 없다");

  const plan = {
    root,
    current,
    target: { android, ios: ios ?? null },
    errors,
    warnings,
    problems: [],
    pairs: [],
    googleServices: null,
    fileSource: null,
    changes: [],
    skipped: [],
    review: [],
    manualNotes: [],
  };
  if (errors.length > 0) return plan;

  if (android !== current.android) plan.pairs.push({ platform: "Android", from: current.android, to: android });
  if (ios && ios !== current.ios) plan.pairs.push({ platform: "iOS", from: current.ios, to: ios });
  plan.googleServices = checkGoogleServices(root, android, current.googleServicesFile);
  if (plan.pairs.length === 0) return plan;

  const neverRewrite = new Map(NEVER_REWRITE);
  if (!neverRewrite.has(plan.googleServices.file)) {
    neverRewrite.set(plan.googleServices.file, `${GOOGLE_SERVICES_REASON} (app.json googleServicesFile)`);
  }

  const replacer = createReplacer(plan.pairs);
  const { source, files } = listCandidateFiles(root);
  plan.fileSource = source;

  for (const file of files) {
    const absolute = path.join(root, file);
    const text = readTextFile(absolute);
    if (text === null) continue;

    for (const { file: noteFile, pattern, note } of MANUAL_NOTES) {
      if (noteFile !== file) continue;
      text.split("\n").forEach((line, index) => {
        if (pattern.test(line)) plan.manualNotes.push({ file, line: index + 1, note });
      });
    }

    if (!replacer.test(text)) continue;
    const lines = text.split("\n");
    const { kind, reason } = classify(file, neverRewrite);
    const hits = [];
    const kept = [];
    const output = lines.map((line, index) => {
      const after = replacer.replace(line);
      if (after === line) return line;
      const hit = { line: index + 1, label: labelFor(file, line), before: line, after };
      if (kind === "rewrite" && SEARCH_COMMAND_LINE.test(line)) {
        kept.push(hit);
        return line;
      }
      hits.push(hit);
      return after;
    });
    if (kind === "rewrite") {
      if (hits.length > 0) {
        plan.changes.push({
          file,
          hits,
          keptLines: new Set(kept.map((h) => h.line)),
          content: output.join("\n"),
        });
      }
      if (kept.length > 0) {
        plan.review.push({
          file,
          reason: "옛 값이 남았는지 찾는 검색 명령 줄 — 옛 값 그대로 둔다",
          hits: kept,
        });
      }
    } else if (kind === "review") {
      plan.review.push({ file, reason, hits });
    } else {
      plan.skipped.push({ file, reason, count: hits.length });
    }
  }

  verifyPlannedContent(plan);
  return plan;
}

function verifyPlannedContent(plan) {
  const { current, target } = plan;
  const appJson = plan.changes.find((c) => c.file === "app.json");
  const androidChanges = plan.pairs.some((p) => p.platform === "Android");
  if (androidChanges && !appJson) {
    plan.problems.push("app.json 에서 옛 Android 값을 찾지 못했다");
  }
  if (appJson) {
    let expo;
    try {
      expo = JSON.parse(appJson.content).expo;
    } catch {
      plan.problems.push("치환 후 app.json 이 올바른 JSON 이 아니다");
    }
    if (expo) {
      if (expo.android?.package !== target.android) {
        plan.problems.push(`치환 후 app.json android.package 가 ${target.android} 가 아니다`);
      }
      const expectedIos = target.ios ?? current.ios;
      if ((expo.ios?.bundleIdentifier ?? null) !== expectedIos) {
        plan.problems.push(`치환 후 app.json ios.bundleIdentifier 가 ${expectedIos} 가 아니다`);
      }
      if (JSON.stringify(expo.scheme) !== JSON.stringify(current.scheme)) {
        plan.problems.push("치환 후 app.json scheme 이 바뀌었다 — scheme 은 바꾸지 않는다");
      }
    }
  }

  const expectedAppId = `${target.android}${DEMO_SUFFIX}`;
  for (const change of plan.changes) {
    if (!change.file.startsWith("e2e/maestro/") || !/\.ya?ml$/.test(change.file)) continue;
    change.content.split("\n").forEach((line, index) => {
      const appId = /^\s*appId\s*:\s*["']?([^"'\s#]+)/.exec(line)?.[1];
      if (appId && appId !== expectedAppId) {
        plan.warnings.push(
          `${change.file}:${index + 1} appId 가 ${appId} — Maestro suite 는 demo 패키지(${expectedAppId}) 전용이다`,
        );
      }
    });
  }

  // 경계 규칙 때문에 남은 부분 문자열(예: <옛 값>_x, <옛 값>-x)은 사람이 본다.
  for (const change of plan.changes) {
    change.content.split("\n").forEach((line, index) => {
      if (change.keptLines?.has(index + 1)) return;
      for (const { from } of plan.pairs) {
        if (line.includes(from)) {
          plan.warnings.push(
            `${change.file}:${index + 1} 옛 값이 다른 글자와 붙어 있어 바꾸지 않았다(확인 필요): ${excerpt(line, from)}`,
          );
        }
      }
    });
  }
}

/**
 * planIdentifierChange 결과를 디스크에 쓴다. 검증·google-services 확인은 호출 쪽 책임.
 * 옛 값은 app.json 에서만 읽으므로 app.json 을 마지막에 쓴다. 중간에 실패해도(권한 오류, 디스크 부족, Ctrl-C)
 * app.json 이 옛 값 그대로라 다시 실행하면 남은 파일을 찾는다.
 */
export function applyPlan(plan) {
  const ordered = [
    ...plan.changes.filter((c) => c.file !== "app.json"),
    ...plan.changes.filter((c) => c.file === "app.json"),
  ];
  for (const change of ordered) {
    writeFileSync(path.join(plan.root, change.file), change.content);
  }
  return ordered.map((c) => c.file);
}

// ---------------------------------------------------------------------------
// 출력

function excerpt(line, needle, width = 150) {
  const trimmed = line.replace(/\s+$/, "");
  if (trimmed.length <= width) return trimmed.trim();
  const at = Math.max(0, trimmed.indexOf(needle));
  const start = Math.max(0, at - 40);
  const body = trimmed.slice(start, start + width);
  return `${start > 0 ? "…" : ""}${body.trim()}${start + width < trimmed.length ? "…" : ""}`;
}

function shortChange(hit, pairs) {
  const needle = pairs.find(({ from }) => hit.before.includes(from))?.from ?? "";
  const toNeedle = pairs.find(({ from }) => from === needle)?.to ?? "";
  return { before: excerpt(hit.before, needle), after: excerpt(hit.after, toNeedle) };
}

export function formatPlan(plan, { mode }) {
  const out = [];
  const { current, target } = plan;
  const header =
    mode === "write"
      ? "KeepEat 앱 식별자 변경 (--write)"
      : "KeepEat 앱 식별자 변경 — 미리 보기(--dry-run, 파일을 바꾸지 않음)";
  out.push(header);
  out.push(
    `  Android: ${current.android} → ${target.android}  (demo: ${current.android}${DEMO_SUFFIX} → ${target.android}${DEMO_SUFFIX})`,
  );
  out.push(
    target.ios
      ? `  iOS:     ${current.ios} → ${target.ios}  (demo: ${target.ios}${DEMO_SUFFIX})`
      : `  iOS:     ${current.ios ?? "(없음)"} — 바꾸지 않음(iOS 보류. 바꾸려면 --ios)`,
  );
  const scheme = typeof current.scheme === "string" ? current.scheme : JSON.stringify(current.scheme);
  out.push(`  scheme:  ${scheme} / ${scheme}-demo — 바꾸지 않음`);
  out.push("");

  if (plan.errors.length > 0) {
    out.push("검증 실패:");
    for (const e of plan.errors) out.push(`  - ${e}`);
    return out.join("\n");
  }
  out.push("검증: 통과");
  for (const w of plan.warnings) out.push(`  경고: ${w}`);
  out.push("");

  const guard = plan.googleServices;
  if (guard) {
    if (guard.ok) {
      out.push(`${guard.file}: 준비됨 — ${guard.required.join(", ")} client 가 모두 있다`);
    } else {
      const why = guard.error ? guard.error : `없는 client: ${guard.missing.join(", ")}`;
      out.push(`${guard.file}: 준비 안 됨 — ${why}. --write 는 거부된다.`);
      if (guard.present.length > 0) out.push(`  지금 들어 있는 client: ${guard.present.join(", ")}`);
      for (const line of formatFirebaseSteps(guard)) out.push(`  ${line}`);
    }
    for (const w of guard.warnings) out.push(`  경고: ${w}`);
    out.push("");
  }

  if (plan.pairs.length === 0) {
    out.push("바꿀 것이 없다 — app.json 의 값이 이미 지정한 값과 같다.");
    return out.join("\n");
  }

  const total = plan.changes.reduce((sum, c) => sum + c.hits.length, 0);
  out.push(
    `${mode === "write" ? "바꾼" : "바꿀"} 파일: ${plan.changes.length}개, ${total}곳 (파일 목록: ${plan.fileSource === "git" ? "git ls-files" : "폴더 순회"})`,
  );
  for (const change of plan.changes) {
    const labels = [...new Set(change.hits.map((h) => h.label))].join(", ");
    out.push(`  ${change.file} — ${change.hits.length}곳 (${labels})`);
    for (const hit of change.hits) {
      const { before, after } = shortChange(hit, plan.pairs);
      out.push(`    ${hit.line}: ${before}`);
      out.push(`    ${" ".repeat(String(hit.line).length)}→ ${after}`);
    }
  }
  out.push("");

  if (plan.skipped.length > 0) {
    out.push("바꾸지 않는 파일(기록·외부 산출물):");
    for (const s of plan.skipped) out.push(`  ${s.file} — ${s.count}곳 · ${s.reason}`);
    out.push("");
  }
  if (plan.review.length > 0) {
    out.push("사람이 읽고 고칠 파일(자동 치환 안 함):");
    for (const r of plan.review) {
      out.push(`  ${r.file} — ${r.reason}`);
      for (const hit of r.hits) out.push(`    ${hit.line}: ${shortChange(hit, plan.pairs).before}`);
    }
    out.push("");
  }
  if (plan.manualNotes.length > 0) {
    out.push("식별자를 바꾼 뒤 사실이 아니게 되는 문장(직접 고쳐 쓴다):");
    for (const n of plan.manualNotes) out.push(`  ${n.file}:${n.line} — ${n.note}`);
    out.push("");
  }
  if (plan.problems.length > 0) {
    out.push("중단 사유:");
    for (const p of plan.problems) out.push(`  - ${p}`);
    out.push("");
  }
  return out.join("\n").replace(/\n+$/, "");
}

export function formatNextSteps(plan, { mode }) {
  const pkg = plan.target.android;
  const demo = `${pkg}${DEMO_SUFFIX}`;
  const scheme = typeof plan.current.scheme === "string" ? plan.current.scheme : "keepeat";
  const oldAndroid = plan.current.android;
  const print = `node -e 'const c=JSON.parse(require("fs").readFileSync(0,"utf8"));console.log(c.android.package,c.scheme)'`;
  const out = [
    mode === "write"
      ? "쓰기 후 할 일(이 스크립트는 실행하지 않는다. 사람이 직접 한다):"
      : "--write 뒤에 할 일(미리 보기):",
    "  1. 두 환경의 식별자를 확인한다. 출력이 오른쪽과 같아야 한다.",
    `       APP_ENV=prod npx expo config --json | ${print}   → ${pkg} ${scheme}`,
    `       APP_ENV=demo npx expo config --json | ${print}   → ${demo} ${scheme}-demo`,
    `       APP_VARIANT=dev APP_ENV=demo npx expo config --json | ${print}   → ${pkg}.dev ${scheme}-demo,${scheme}-dev`,
    "  2. 로컬 android/ 는 옛 식별자로 생성돼 있다(namespace, applicationId, java/ 아래 MainActivity.kt 경로).",
    "     지우고 다시 만든다: APP_ENV=demo npx expo prebuild --clean --platform android",
    "     (--clean 이 android/ 를 지우고 새로 만든다. 지금 필요 없으면 rm -rf android 만 해도 된다. ios/ 가 있으면 같은 이유로 지운다.)",
    "  3. EAS credentials 를 새 식별자로 다시 등록한다: eas credentials --platform android",
    `     - keystore 는 application id 단위라 ${pkg}, ${demo} 각각 새로 만들어진다.`,
    "     - production: Google Service Account 키를 '...for Play Store Submissions' 와",
    "       '...for Push Notifications (FCM V1)' 두 자리에 다시 연결한다(docs/frontend/environment-configuration.md",
    "       \"Android 스토어 산출물과 제출 프로필\"). demo 의 FCM V1 키도 다시 연결해야 demo 푸시가 온다(확인 필요).",
    "  4. EAS preview Environment 에 파일 변수 GOOGLE_SERVICES_JSON 을 등록해 두었다면 새 google-services.json 으로",
    "     바꾼다. demo 빌드는 그 파일을 우선 쓴다(app.config.ts). 등록 여부는 확인 필요.",
    `     개발용 앱(${pkg}.dev)은 google-services.json 에 그 client 가 있을 때만 그 파일을 쓴다. 없으면 원격 푸시만 안 된다.`,
    `  5. 새 demo 앱은 기기의 옛 demo 앱(${oldAndroid}${DEMO_SUFFIX})과 다른 앱이다. 새 APK 를 설치하고`,
    `     adb shell pm grant ${demo} android.permission.POST_NOTIFICATIONS 를 다시 한 뒤 Maestro 를 돌린다.`,
    "  6. 백엔드에서 바꿀 값은 없다(docs/quality/backend-code-facts-2026-10-24.md 7.1, BE-PUSH-7 닫힘).",
    `     scheme(${scheme} / ${scheme}-demo)을 바꾸지 않으므로 OAUTH2_REDIRECT_URI 도 그대로다.`,
    `  7. 위 "직접 고쳐 쓴다" 문장과 체크리스트를 고치고, git grep -n "${oldAndroid}" 결과가 기록 문서뿐인지 본 뒤 npm run verify.`,
    "  8. Play Console 에서 앱을 만드는 것은 이 변경이 커밋된 뒤에 한다(패키지 이름은 영구).",
  ];
  return out.join("\n");
}

// ---------------------------------------------------------------------------
// CLI

const USAGE = [
  "사용법: node scripts/set-app-identifier.mjs --android <pkg> [--ios <bundleId>] [--dry-run | --write]",
  "  --android <pkg>   필수. production Android package (demo = <pkg>.demo)",
  "  --ios <bundleId>  선택. 없으면 iOS 식별자는 그대로 둔다",
  "  --dry-run         기본값. 바뀔 내용만 출력한다",
  "  --write           실제로 쓴다(google-services.json 에 <pkg>, <pkg>.demo client 필요)",
  "  --root <dir>      저장소 루트(기본: 이 스크립트의 상위 폴더)",
].join("\n");

export function parseArgs(argv) {
  const options = { android: null, ios: null, write: false, dryRun: false, root: null, help: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const eq = arg.startsWith("--") ? arg.indexOf("=") : -1;
    const key = eq > 0 ? arg.slice(0, eq) : arg;
    const inline = eq > 0 ? arg.slice(eq + 1) : undefined;
    const takeValue = () => {
      if (inline !== undefined) return inline;
      const value = argv[i + 1];
      if (value === undefined || value.startsWith("--")) {
        throw new UsageError(`${key} 뒤에 값이 필요하다`);
      }
      i += 1;
      return value;
    };
    switch (key) {
      case "--android":
        options.android = takeValue();
        break;
      case "--ios":
        options.ios = takeValue();
        break;
      case "--write":
        options.write = true;
        break;
      case "--dry-run":
        options.dryRun = true;
        break;
      case "--root":
        options.root = takeValue();
        break;
      case "-h":
      case "--help":
        options.help = true;
        break;
      default:
        throw new UsageError(`알 수 없는 인자: ${arg}`);
    }
  }
  if (options.write && options.dryRun) {
    throw new UsageError("--write 와 --dry-run 은 함께 쓸 수 없다");
  }
  if (!options.help && options.android === null) {
    throw new UsageError("--android <pkg> 는 필수다");
  }
  return options;
}

/** @returns {number} 종료 코드 */
export function main(argv, io = {}) {
  const stdout = io.stdout ?? ((s) => process.stdout.write(`${s}\n`));
  const stderr = io.stderr ?? ((s) => process.stderr.write(`${s}\n`));
  let options;
  try {
    options = parseArgs(argv);
  } catch (error) {
    if (!(error instanceof UsageError)) throw error;
    stderr(`오류: ${error.message}\n\n${USAGE}`);
    return 1;
  }
  if (options.help) {
    stdout(USAGE);
    return 0;
  }
  const mode = options.write ? "write" : "dry-run";
  const root = path.resolve(options.root ?? io.defaultRoot ?? DEFAULT_ROOT);

  let plan;
  try {
    plan = planIdentifierChange({ root, android: options.android, ios: options.ios });
  } catch (error) {
    if (!(error instanceof UsageError)) throw error;
    stderr(`오류: ${error.message}`);
    return 1;
  }

  if (plan.errors.length > 0) {
    stderr(formatPlan(plan, { mode }));
    return 1;
  }
  if (plan.pairs.length === 0) {
    stdout(formatPlan(plan, { mode }));
    return 0;
  }
  if (plan.problems.length > 0) {
    stderr(formatPlan(plan, { mode }));
    return 1;
  }
  if (mode === "dry-run") {
    stdout(formatPlan(plan, { mode }));
    stdout("");
    stdout(formatNextSteps(plan, { mode }));
    return 0;
  }
  if (!plan.googleServices?.ok) {
    stderr(formatPlan(plan, { mode: "dry-run" }));
    stderr("");
    stderr(`거부: ${plan.googleServices?.file ?? "google-services.json"} 이 준비되지 않아 아무 파일도 바꾸지 않았다.`);
    return 2;
  }
  applyPlan(plan);
  stdout(formatPlan(plan, { mode }));
  stdout("");
  stdout(formatNextSteps(plan, { mode }));
  return 0;
}

// Node 는 진입 모듈의 import.meta.url 을 실제 경로(realpath)로 만들지만 process.argv[1] 은 심볼릭 링크를 그대로 둔다
// (macOS 의 /tmp → /private/tmp 포함). 실제 경로끼리 비교하지 않으면 링크 경로로 실행했을 때 main() 이 돌지 않고
// 아무 출력 없이 종료 코드 0 으로 끝난다.
function isInvokedDirectly() {
  const entry = process.argv[1];
  if (!entry) return false;
  const self = fileURLToPath(import.meta.url);
  try {
    return realpathSync(path.resolve(entry)) === realpathSync(self);
  } catch {
    return path.resolve(entry) === self;
  }
}

if (isInvokedDirectly()) {
  process.exitCode = main(process.argv.slice(2));
}
