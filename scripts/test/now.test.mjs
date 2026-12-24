// 기준 날짜 오버라이드(utils/now.ts) 하네스.
//
// 확인 대상: 오버라이드가 없으면 new Date() 와 같다(기존 동작 불변), 있으면 날짜만
// 바뀌고 시각은 실제 현재 시각을 유지한다, 잘못된 날짜는 거절한다, 구독자에게
// 변경을 알린다, getDDayInfo 가 오버라이드를 "오늘"로 쓴다.

import test, { mock } from "node:test";
import assert from "node:assert/strict";
import {
  getNow,
  getNowOverride,
  setNowOverride,
  subscribeNowOverride,
} from "@/utils/now";
import { getDDayInfo } from "@/utils/dateUtils";

process.env.TZ = "Asia/Seoul";

function withFixedClock(fn) {
  // 2026-12-21 15:30:45.123 KST
  mock.timers.enable({
    apis: ["Date"],
    now: new Date(2026, 11, 21, 15, 30, 45, 123).getTime(),
  });
  try {
    fn();
  } finally {
    mock.timers.reset();
    setNowOverride(null);
  }
}

test("now: 오버라이드 없음 → new Date() 와 같음", () => {
  withFixedClock(() => {
    assert.equal(getNowOverride(), null);
    assert.equal(getNow().getTime(), new Date().getTime());
  });
});

test("now: 오버라이드 → 날짜만 변경, 시각 유지", () => {
  withFixedClock(() => {
    assert.equal(setNowOverride("2027-01-05"), true);
    const now = getNow();
    assert.equal(now.getFullYear(), 2027);
    assert.equal(now.getMonth(), 0);
    assert.equal(now.getDate(), 5);
    assert.equal(now.getHours(), 15);
    assert.equal(now.getMinutes(), 30);
    assert.equal(now.getSeconds(), 45);
    assert.equal(now.getMilliseconds(), 123);
    assert.equal(getNowOverride(), "2027-01-05");
  });
});

test("now: 월말 오버라이드도 정확한 날짜", () => {
  withFixedClock(() => {
    // 실제 날짜가 31일이어도 2월 28일로 넘어가지 않아야 한다(setFullYear 순서).
    mock.timers.setTime(new Date(2026, 0, 31, 9, 0).getTime());
    assert.equal(setNowOverride("2026-02-28"), true);
    const now = getNow();
    assert.equal(now.getMonth(), 1);
    assert.equal(now.getDate(), 28);
  });
});

test("now: 잘못된 날짜 거절, 상태 유지", () => {
  withFixedClock(() => {
    assert.equal(setNowOverride("2026-12-25"), true);
    for (const bad of ["2026-02-30", "2026-13-01", "20261225", "", "abc"]) {
      assert.equal(setNowOverride(bad), false, bad);
    }
    assert.equal(getNowOverride(), "2026-12-25");
  });
});

test("now: 해제 → 실제 날짜 복귀", () => {
  withFixedClock(() => {
    setNowOverride("2030-06-01");
    setNowOverride(null);
    assert.equal(getNowOverride(), null);
    assert.equal(getNow().getDate(), 21);
  });
});

test("now: 구독자 알림, 해제 후 미호출", () => {
  withFixedClock(() => {
    let calls = 0;
    const unsubscribe = subscribeNowOverride(() => {
      calls += 1;
    });
    setNowOverride("2026-12-30");
    setNowOverride("bad");
    setNowOverride(null);
    setNowOverride(null); // 이미 해제 상태 — 알림 없음
    assert.equal(calls, 2);
    unsubscribe();
    setNowOverride("2026-12-31");
    assert.equal(calls, 2);
  });
});

test("now: getDDayInfo 가 기준 날짜를 오늘로 사용", () => {
  withFixedClock(() => {
    const expiry = new Date(2026, 11, 25);
    assert.equal(getDDayInfo(expiry).text, "D-4");
    setNowOverride("2026-12-25");
    assert.equal(getDDayInfo(expiry).text, "D-Day");
    setNowOverride("2026-12-27");
    const info = getDDayInfo(expiry);
    assert.equal(info.text, "D+2");
    assert.equal(info.status, "expired");
    // "MM.DD" 형식의 연도 추정도 기준 날짜의 연도를 쓴다.
    setNowOverride("2027-03-01");
    assert.equal(getDDayInfo("03.02").text, "D-1");
  });
});
