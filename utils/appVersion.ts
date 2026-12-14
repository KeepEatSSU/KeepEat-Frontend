// 마이페이지 "앱 버전" 행에 쓰는 표시 문자열.
//
// Production 앱은 사용자에게 스토어 버전만 보여 준다. Demo 앱(local/demo)은 "어떤
// 바이너리에 어떤 OTA 가 올라와 있는가"를 확인할 수 있게 두 항목을 덧붙인다:
//   - 빌드    : runtimeVersion(네이티브 해시, Expo fingerprint) 앞 7자. 같으면 같은 네이티브다
//   - 업데이트: 적용된 OTA update 가 만들어진 시각(기기 현지 시각, MM.DD HH:mm).
//               바이너리에 내장된 번들로 실행 중이면 없다
// Production 에서 OTA 적용 여부는 EAS 대시보드에서 본다.

export type AppVersionParts = {
  version: string | null | undefined;
  /** Demo 앱에서만 true. false 면 version 만 돌려준다. */
  detailed: boolean;
  runtimeVersion: string | null | undefined;
  updateCreatedAt: Date | null | undefined;
  isEmbeddedLaunch: boolean;
};

const SHORT_LENGTH = 7;

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function formatUpdateTime(date: Date | null | undefined): string | null {
  if (!date || Number.isNaN(date.getTime())) return null;
  return (
    `${pad(date.getMonth() + 1)}.${pad(date.getDate())} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}`
  );
}

export function formatAppVersion(parts: AppVersionParts): string {
  const version = parts.version?.trim() || "-";
  if (!parts.detailed) return version;

  const segments = [version];

  const build = parts.runtimeVersion?.trim().slice(0, SHORT_LENGTH);
  if (build) segments.push(`빌드 ${build}`);

  const updatedAt = parts.isEmbeddedLaunch
    ? null
    : formatUpdateTime(parts.updateCreatedAt);
  if (updatedAt) segments.push(`${updatedAt} 업데이트`);

  return segments.join(" · ");
}
