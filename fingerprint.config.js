// Expo fingerprint(= runtimeVersion, app.config.ts) 계산에서 네이티브와 무관한 입력을 뺀다.
// 빼지 않으면 npm 스크립트 한 줄이나 .gitignore 만 고쳐도 해시가 바뀌어 새 빌드가 필요해진다.
//
//   PackageJsonScriptsAll  : package.json scripts 전체
//   GitIgnore              : .gitignore
//   ExpoConfigExtraSection : app config 의 extra(appEnvironment 등). local 과 demo 의 해시가 같아진다
//
// eas.json, .easignore, 의존성, app config 의 나머지, plugin 은 그대로 해시에 들어간다.
// 값을 바꾸면 모든 빌드의 runtimeVersion 이 바뀐다 — 이미 배포한 빌드는 OTA 를 받지 못하게 된다.

/** @type {import('@expo/fingerprint').Config} */
module.exports = {
  sourceSkips: ["PackageJsonScriptsAll", "GitIgnore", "ExpoConfigExtraSection"],
};
