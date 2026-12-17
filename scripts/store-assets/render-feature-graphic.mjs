#!/usr/bin/env node
// feature-graphic.html 을 Play 그래픽 이미지 규격(1024x500, 24-bit PNG)으로 렌더링한다.
// 사용법(저장소 루트): node scripts/store-assets/render-feature-graphic.mjs [출력 경로]
// Chrome 위치가 다르면 CHROME_PATH 로 지정한다.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(process.argv[2] ?? join(here, "../../store-assets/play/feature-graphic-1024x500.png"));
const chrome = process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const tmp = mkdtempSync(join(tmpdir(), "keepeat-fg-"));
const shot = join(tmp, "2x.png");
try {
  // 2배로 찍어 줄인다. 작은 글자와 기울어진 카드 테두리가 더 매끄럽다.
  execFileSync(chrome, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--allow-file-access-from-files",
    `--user-data-dir=${join(tmp, "profile")}`, "--force-device-scale-factor=2", "--window-size=1024,500",
    "--virtual-time-budget=4000", `--screenshot=${shot}`, pathToFileURL(join(here, "feature-graphic.html")).href], { stdio: "ignore" });
  execFileSync("python3", ["-c",
    "import sys;from PIL import Image;Image.open(sys.argv[1]).convert('RGB').resize((1024,500),Image.LANCZOS).save(sys.argv[2],optimize=True)", shot, out]);
  console.log(out);
} finally {
  rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
