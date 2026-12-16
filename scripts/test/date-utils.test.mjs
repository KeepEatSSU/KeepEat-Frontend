// 날짜 유틸(utils/dateUtils.ts) 하네스 — D-day 계산, ISO 날짜 왕복, 상대 시각.
//
// 배경: D-day는 "로컬 달력 날짜" 기준이어야 하는데, 'YYYY-MM-DD'를
// new Date()에 그대로 넘기면 UTC 자정으로 파싱돼 UTC보다 서쪽 시간대에서
// 하루 앞당겨진다(오늘 날짜가 D+1 만료로 표기). 현재 앱 호출부는
// services/userIngredients.ts parseExpiryDate가 만든 로컬 자정 Date만 넘기지만
// 시그니처가 string을 허용하므로 문자열 경로도 여기서 고정한다.
//
// 시간대는 process.env.TZ를 테스트 안에서 바꿔 고정하고(node --test는 파일마다
// 별도 프로세스라 다른 테스트에 새지 않는다), "오늘"은 mock.timers의 Date로
// 고정한다. dateUtils는 constants/theme.ts를 import하므로 react-native stub의
// Platform.select가 있어야 로드된다.

import test, { mock } from "node:test";
import assert from "node:assert/strict";
import { Colors } from "@/constants/theme";
import {
  formatDDay,
  formatDaysApprox,
  formatKoreanShortDate,
  formatRelativeTime,
  fromISODate,
  getDDayBadgeColor,
  getDDayInfo,
  toISODate,
} from "@/utils/dateUtils";

const KST = "Asia/Seoul";
const LA = "America/Los_Angeles";
const UTC = "UTC";

/**
 * 시간대와 "지금"을 고정하고 fn을 실행한다. now는 그 시간대의 로컬 벽시계
 * [년, 월(1-12), 일, 시, 분, 초, 밀리초].
 */
function withClock(tz, now, fn) {
  const prevTz = process.env.TZ;
  process.env.TZ = tz;
  const [y, mo, d, h = 0, mi = 0, s = 0, ms = 0] = now;
  mock.timers.enable({
    apis: ["Date"],
    now: new Date(y, mo - 1, d, h, mi, s, ms).getTime(),
  });
  try {
    return fn();
  } finally {
    mock.timers.reset();
    if (prevTz === undefined) delete process.env.TZ;
    else process.env.TZ = prevTz;
  }
}

/** "지금"만 UTC 순간으로 고정(상대 시각 테스트용). */
function withNowUtc(tz, isoInstant, fn) {
  const prevTz = process.env.TZ;
  process.env.TZ = tz;
  mock.timers.enable({ apis: ["Date"], now: Date.parse(isoInstant) });
  try {
    return fn();
  } finally {
    mock.timers.reset();
    if (prevTz === undefined) delete process.env.TZ;
    else process.env.TZ = prevTz;
  }
}

const local = (y, mo, d, h = 0, mi = 0, s = 0, ms = 0) =>
  new Date(y, mo - 1, d, h, mi, s, ms);

// ─── toISODate / fromISODate ─────────────────────────────────────────────────

test("toISODate는 UTC가 아니라 로컬 날짜를 0 채움 YYYY-MM-DD로 돌려준다", () => {
  withClock(KST, [2026, 9, 21], () => {
    // 2026-09-20T15:30Z = KST 09-21 00:30. toISOString().slice(0, 10)이면 09-20.
    assert.equal(toISODate(new Date("2026-09-20T15:30:00Z")), "2026-09-21");
    assert.equal(toISODate(local(2026, 1, 5)), "2026-01-05");
    assert.equal(toISODate(local(2026, 12, 31, 23, 59, 59, 999)), "2026-12-31");
  });
  withClock(LA, [2026, 9, 21], () => {
    // 2026-09-21T03:00Z = LA 09-20 20:00.
    assert.equal(toISODate(new Date("2026-09-21T03:00:00Z")), "2026-09-20");
  });
});

test("fromISODate는 로컬 자정을 만들고 toISODate와 왕복한다 (월말·연말·윤일, 시간대 무관)", () => {
  const isos = [
    "2026-01-31",
    "2026-02-28",
    "2024-02-29",
    "2026-03-01",
    "2026-12-31",
    "2027-01-01",
    // LA 서머타임 전환일(자정은 존재하므로 어긋나면 안 된다).
    "2026-03-08",
    "2026-11-01",
  ];
  for (const tz of [KST, LA, UTC]) {
    withClock(tz, [2026, 9, 21], () => {
      for (const iso of isos) {
        const date = fromISODate(iso);
        assert.equal(toISODate(date), iso, `${tz} ${iso} 왕복`);
        assert.deepEqual(
          [
            date.getHours(),
            date.getMinutes(),
            date.getSeconds(),
            date.getMilliseconds(),
          ],
          [0, 0, 0, 0],
          `${tz} ${iso} 로컬 자정`,
        );
      }
    });
  }
});

test("fromISODate는 'YYYY-MM-DD' 전용이다 — 시간이 붙거나 빈 문자열이면 Invalid Date", () => {
  // getDDayInfo 문자열 분기를 fromISODate로 단순 교체하면 안 되는 이유.
  assert.ok(Number.isNaN(fromISODate("2026-09-21T10:00:00").getTime()));
  assert.ok(Number.isNaN(fromISODate("").getTime()));
  assert.ok(Number.isNaN(fromISODate("날짜아님").getTime()));
});

// ─── formatDDay ──────────────────────────────────────────────────────────────

test("formatDDay 표기·상태 경계: 만료(<0) / 임박(0~3) / 주의(4~7) / 안전(8+)", () => {
  const cases = [
    [-15, "D+15", "expired"],
    [-1, "D+1", "expired"],
    [0, "D-Day", "urgent"],
    [1, "D-1", "urgent"],
    [3, "D-3", "urgent"],
    [4, "D-4", "caution"],
    [7, "D-7", "caution"],
    [8, "D-8", "safe"],
    [365, "D-365", "safe"],
  ];
  for (const [daysLeft, text, status] of cases) {
    assert.deepEqual(formatDDay(daysLeft), { text, status }, `daysLeft=${daysLeft}`);
  }
});

test("formatDDay는 -0을 D-Day로, 유한하지 않은 값을 ∞/safe로 처리한다", () => {
  // Math.round(-0.04) === -0 — "D+0"이나 expired가 되면 안 된다.
  assert.deepEqual(formatDDay(-0), { text: "D-Day", status: "urgent" });
  for (const value of [Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.NaN]) {
    assert.deepEqual(formatDDay(value), { text: "∞", status: "safe" }, String(value));
  }
});

test("getDDayBadgeColor: 만료·임박은 error, 주의는 주황, 그 밖(알 수 없는 값 포함)은 primary", () => {
  assert.equal(getDDayBadgeColor("expired"), Colors.error);
  assert.equal(getDDayBadgeColor("urgent"), Colors.error);
  assert.equal(getDDayBadgeColor("caution"), "#F9A825");
  assert.equal(getDDayBadgeColor("safe"), Colors.primary);
  assert.equal(getDDayBadgeColor("처음 보는 상태"), Colors.primary);
});

// ─── getDDayInfo: Date 입력 (현재 앱의 실사용 경로) ─────────────────────────────

test("getDDayInfo(null)은 소비기한 없음 — ∞/safe", () => {
  assert.deepEqual(getDDayInfo(null), {
    daysLeft: Number.POSITIVE_INFINITY,
    text: "∞",
    status: "safe",
  });
});

test("getDDayInfo는 로컬 달력 날짜 차이로 계산한다 (오늘/내일/어제)", () => {
  withClock(KST, [2026, 9, 21, 14, 30], () => {
    assert.deepEqual(getDDayInfo(local(2026, 9, 21)), {
      daysLeft: 0,
      text: "D-Day",
      status: "urgent",
    });
    assert.deepEqual(getDDayInfo(local(2026, 9, 22)), {
      daysLeft: 1,
      text: "D-1",
      status: "urgent",
    });
    assert.deepEqual(getDDayInfo(local(2026, 9, 20)), {
      daysLeft: -1,
      text: "D+1",
      status: "expired",
    });
    assert.deepEqual(getDDayInfo(local(2026, 9, 29)), {
      daysLeft: 8,
      text: "D-8",
      status: "safe",
    });
  });
});

test("getDDayInfo 자정 경계: 23:59:59.999에는 D-1, 00:00:00.000이 되는 순간 D-Day", () => {
  const target = () => local(2026, 9, 22);
  withClock(KST, [2026, 9, 21, 23, 59, 59, 999], () => {
    assert.equal(getDDayInfo(target()).text, "D-1");
  });
  withClock(KST, [2026, 9, 22, 0, 0, 0, 0], () => {
    assert.equal(getDDayInfo(target()).text, "D-Day");
  });
  withClock(KST, [2026, 9, 22, 23, 59, 59, 999], () => {
    assert.equal(getDDayInfo(target()).text, "D-Day");
  });
  withClock(KST, [2026, 9, 23, 0, 0, 0, 0], () => {
    assert.equal(getDDayInfo(target()).text, "D+1");
  });
});

test("getDDayInfo는 대상 Date의 시각 성분을 무시한다", () => {
  withClock(KST, [2026, 9, 21, 0, 0, 1], () => {
    assert.equal(getDDayInfo(local(2026, 9, 21, 23, 59, 59, 999)).daysLeft, 0);
    assert.equal(getDDayInfo(local(2026, 9, 22, 0, 0, 0, 1)).daysLeft, 1);
  });
  withClock(KST, [2026, 9, 21, 23, 59], () => {
    assert.equal(getDDayInfo(local(2026, 9, 22, 0, 1)).daysLeft, 1);
  });
});

test("getDDayInfo 월말·연말·윤년", () => {
  withClock(KST, [2026, 1, 31, 12], () => {
    assert.equal(getDDayInfo(local(2026, 2, 1)).daysLeft, 1);
    assert.equal(getDDayInfo(local(2026, 3, 1)).daysLeft, 29); // 평년 2월 = 28일
  });
  withClock(KST, [2024, 2, 28, 12], () => {
    assert.equal(getDDayInfo(local(2024, 2, 29)).daysLeft, 1); // 윤일
    assert.equal(getDDayInfo(local(2024, 3, 1)).daysLeft, 2);
  });
  withClock(KST, [2025, 2, 28, 12], () => {
    assert.equal(getDDayInfo(local(2025, 3, 1)).daysLeft, 1);
  });
  withClock(KST, [2026, 12, 31, 23, 59], () => {
    assert.equal(getDDayInfo(local(2027, 1, 1)).daysLeft, 1);
    assert.equal(getDDayInfo(local(2027, 12, 31)).daysLeft, 365);
  });
  withClock(KST, [2027, 1, 1, 0, 0], () => {
    assert.equal(getDDayInfo(local(2026, 12, 31)).daysLeft, -1);
  });
});

test("getDDayInfo는 서머타임 전환(23시간/25시간짜리 날)을 끼고도 날짜 수가 맞다", () => {
  // 2026-03-08 02:00 LA 서머타임 시작 → 03-07~03-09 자정 간격은 47시간.
  withClock(LA, [2026, 3, 7, 12], () => {
    assert.equal(getDDayInfo(local(2026, 3, 8)).daysLeft, 1);
    assert.equal(getDDayInfo(local(2026, 3, 9)).daysLeft, 2);
  });
  // 2026-11-01 02:00 LA 서머타임 종료 → 10-31~11-02 자정 간격은 49시간.
  withClock(LA, [2026, 10, 31, 12], () => {
    assert.equal(getDDayInfo(local(2026, 11, 1)).daysLeft, 1);
    assert.equal(getDDayInfo(local(2026, 11, 2)).daysLeft, 2);
  });
  withClock(LA, [2026, 11, 2, 12], () => {
    assert.equal(getDDayInfo(local(2026, 10, 31)).daysLeft, -2);
  });
});

test("getDDayInfo는 넘겨받은 Date 객체를 변형하지 않는다", () => {
  // 냉장고 탭은 state에 든 item.expirationDate를 렌더·정렬 중에 그대로 넘긴다.
  withClock(KST, [2026, 9, 21, 9], () => {
    const target = local(2026, 9, 25, 18, 30, 15, 250);
    const before = target.getTime();
    assert.equal(getDDayInfo(target).daysLeft, 4);
    assert.equal(target.getTime(), before);
  });
});

// ─── getDDayInfo: 문자열 입력 ──────────────────────────────────────────────────

test("getDDayInfo 'YYYY-MM-DD'는 어느 시간대에서든 로컬 날짜로 읽는다 (UTC 파싱 하루 밀림 방지)", () => {
  for (const tz of [KST, LA, UTC, "Pacific/Kiritimati", "Pacific/Pago_Pago"]) {
    for (const hour of [0, 12, 23]) {
      withClock(tz, [2026, 9, 21, hour, 30], () => {
        assert.deepEqual(
          getDDayInfo("2026-09-21"),
          { daysLeft: 0, text: "D-Day", status: "urgent" },
          `${tz} ${hour}시 — 오늘`,
        );
        assert.equal(getDDayInfo("2026-09-22").daysLeft, 1, `${tz} ${hour}시 — 내일`);
        assert.equal(getDDayInfo("2026-09-20").daysLeft, -1, `${tz} ${hour}시 — 어제`);
      });
    }
  }
});

test("getDDayInfo 'YYYY.MM.DD'도 'YYYY-MM-DD'와 같은 로컬 날짜로 읽는다", () => {
  for (const tz of [KST, LA]) {
    withClock(tz, [2026, 12, 30, 22], () => {
      assert.equal(getDDayInfo("2026.12.30").daysLeft, 0, tz);
      assert.equal(getDDayInfo("2026.12.31").daysLeft, 1, tz);
      assert.equal(getDDayInfo("2027.01.01").daysLeft, 2, tz);
    });
  }
});

test("getDDayInfo 시각이 붙은 ISO 문자열은 그 순간의 로컬 날짜로 계산한다 (기존 동작 고정)", () => {
  withClock(KST, [2026, 9, 21, 10], () => {
    // 오프셋 없는 date-time은 ECMAScript상 로컬 시각.
    assert.equal(getDDayInfo("2026-09-22T00:00:00").daysLeft, 1);
    assert.equal(getDDayInfo("2026-09-21T23:59:59").daysLeft, 0);
    // Z가 붙으면 UTC 순간 → KST로는 09-22 00:30.
    assert.equal(getDDayInfo("2026-09-21T15:30:00Z").daysLeft, 1);
    assert.equal(getDDayInfo("2026-09-21T14:59:59Z").daysLeft, 0);
    // 소수 초가 붙은 ISO(toISOString() 출력 형태) — "YYYY.MM.DD"용 '.'→'-' 치환이
    // 여기까지 적용되면 Invalid Date(∞/safe)가 된다.
    assert.equal(getDDayInfo("2026-09-21T15:30:00.000Z").daysLeft, 1);
    assert.equal(getDDayInfo(new Date(2026, 8, 24, 18).toISOString()).text, "D-3");
  });
});

test("getDDayInfo 'MM.DD'는 올해로 간주한다", () => {
  withClock(KST, [2026, 12, 30, 9], () => {
    assert.equal(getDDayInfo("12.31").daysLeft, 1);
    assert.equal(getDDayInfo("12.30").daysLeft, 0);
    // 해를 넘기지 않는다 — 01.01은 "올해 1월 1일"(이미 지남)이다.
    assert.equal(getDDayInfo("01.01").daysLeft, -363);
  });
  withClock(LA, [2026, 3, 7, 23], () => {
    assert.equal(getDDayInfo("03.08").daysLeft, 1);
  });
});

test("getDDayInfo 해석 불가 입력은 throw 없이 ∞/safe (daysLeft는 NaN)", () => {
  withClock(KST, [2026, 9, 21, 9], () => {
    for (const input of ["", "abc", "not-a-date", "2026-13-45", new Date(Number.NaN)]) {
      const info = getDDayInfo(input);
      assert.ok(Number.isNaN(info.daysLeft), `daysLeft(${String(input)})`);
      assert.equal(info.text, "∞", `text(${String(input)})`);
      assert.equal(info.status, "safe", `status(${String(input)})`);
    }
  });
});

// ─── formatKoreanShortDate / formatDaysApprox ────────────────────────────────

test("formatKoreanShortDate: 'YYYY-MM-DD…' → 'M월 D일', 형태가 다르면 원문, 없으면 빈 문자열", () => {
  assert.equal(formatKoreanShortDate("2026-09-05"), "9월 5일");
  assert.equal(formatKoreanShortDate("2026-12-31"), "12월 31일");
  // 문자열만 자르므로 시간대와 무관 — 시각이 붙어도 날짜 부분만 쓴다.
  assert.equal(formatKoreanShortDate("2026-01-01T23:59:59Z"), "1월 1일");
  assert.equal(formatKoreanShortDate("09/05"), "09/05");
  assert.equal(formatKoreanShortDate("2026.09.05"), "2026.09.05");
  assert.equal(formatKoreanShortDate(""), "");
  assert.equal(formatKoreanShortDate(undefined), "");
});

test("formatDaysApprox 단위 경계: 7일 미만은 정확한 일수, 그 뒤는 '약' + 주/개월/년", () => {
  const cases = [
    [1, "1일"],
    [6, "6일"],
    [7, "약 1주"],
    [10, "약 1주"],
    [11, "약 2주"],
    [29, "약 4주"],
    [30, "약 1개월"],
    [45, "약 2개월"],
    [364, "약 12개월"],
    [365, "약 1년"],
    [730, "약 2년"],
  ];
  for (const [days, expected] of cases) {
    assert.equal(formatDaysApprox(days), expected, `${days}일`);
  }
});

// ─── formatRelativeTime ──────────────────────────────────────────────────────

const NOW = "2026-09-21T03:00:00.000Z"; // KST 12:00

test("formatRelativeTime 단위 경계 (방금 전 / 분 / 시간 / 일 / 날짜)", () => {
  withNowUtc(KST, NOW, () => {
    const cases = [
      ["2026-09-21T03:00:00.000Z", "방금 전"],
      ["2026-09-21T02:59:00.001Z", "방금 전"], // 59.999초
      ["2026-09-21T02:59:00.000Z", "1분 전"],
      ["2026-09-21T02:00:00.001Z", "59분 전"],
      ["2026-09-21T02:00:00.000Z", "1시간 전"],
      ["2026-09-20T03:00:00.001Z", "23시간 전"],
      ["2026-09-20T03:00:00.000Z", "1일 전"],
      ["2026-09-14T03:00:00.001Z", "6일 전"],
      ["2026-09-14T03:00:00.000Z", "09월 14일"],
    ];
    for (const [iso, expected] of cases) {
      assert.equal(formatRelativeTime(iso), expected, iso);
    }
  });
});

test("formatRelativeTime 미래 시각(시계 오차)은 '방금 전'으로 접는다", () => {
  withNowUtc(KST, NOW, () => {
    assert.equal(formatRelativeTime("2026-09-21T03:00:30Z"), "방금 전");
    assert.equal(formatRelativeTime("2027-01-01T00:00:00Z"), "방금 전");
  });
});

test("formatRelativeTime Z 없는 (마이크로초) 시각은 UTC로 읽는다 — KST에서 9시간 밀림 방지", () => {
  withNowUtc(KST, NOW, () => {
    assert.equal(formatRelativeTime("2026-09-21T02:50:00.316701"), "9분 전");
    assert.equal(formatRelativeTime("2026-09-21T02:50:00"), "10분 전");
  });
});

test("formatRelativeTime 시간대 표기가 이미 있으면 이중 보정하지 않는다", () => {
  withNowUtc(KST, NOW, () => {
    assert.equal(formatRelativeTime("2026-09-21T02:50:00Z"), "10분 전");
    assert.equal(formatRelativeTime("2026-09-21T11:50:00+09:00"), "10분 전");
    assert.equal(formatRelativeTime("2026-09-20T19:50:00-07:00"), "10분 전");
  });
});

test("formatRelativeTime 7일 이상은 로컬 날짜의 'MM월 DD일'", () => {
  // 2026-09-10T16:00Z = KST 09-11 01:00 / LA 09-10 09:00.
  withNowUtc(KST, NOW, () => {
    assert.equal(formatRelativeTime("2026-09-10T16:00:00Z"), "09월 11일");
    assert.equal(formatRelativeTime("2025-12-31T15:00:00"), "01월 01일");
  });
  withNowUtc(LA, NOW, () => {
    assert.equal(formatRelativeTime("2026-09-10T16:00:00Z"), "09월 10일");
  });
});

test("formatRelativeTime 해석 불가 입력은 'NaN월 NaN일' 대신 빈 문자열", () => {
  withNowUtc(KST, NOW, () => {
    for (const input of ["", "어제", "2026-13-45T00:00:00Z", undefined, null]) {
      assert.equal(formatRelativeTime(input), "", String(input));
    }
  });
});
