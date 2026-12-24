// 연속 탭 판정(utils/tapSequence.ts) — 마이페이지 "앱 버전" 7회 연속 탭 진입.

import test from "node:test";
import assert from "node:assert/strict";
import { INITIAL_TAP_SEQUENCE, registerTap } from "@/utils/tapSequence";

const OPTIONS = { required: 7, maxIntervalMs: 1000 };

function tapAt(times) {
  let state = INITIAL_TAP_SEQUENCE;
  const triggers = [];
  for (const time of times) {
    const result = registerTap(state, time, OPTIONS);
    state = result.state;
    triggers.push(result.triggered);
  }
  return { state, triggers };
}

test("tapSequence: 간격 이내 7회 → 7번째에서만 진입", () => {
  const { triggers, state } = tapAt([0, 300, 600, 900, 1200, 1500, 1800]);
  assert.deepEqual(triggers, [false, false, false, false, false, false, true]);
  assert.deepEqual(state, INITIAL_TAP_SEQUENCE);
});

test("tapSequence: 6회는 진입 없음", () => {
  const { triggers, state } = tapAt([0, 100, 200, 300, 400, 500]);
  assert.ok(triggers.every((t) => !t));
  assert.equal(state.count, 6);
});

test("tapSequence: 간격 초과 → 처음부터 다시", () => {
  const { triggers, state } = tapAt([0, 100, 200, 300, 400, 500, 1501]);
  assert.ok(triggers.every((t) => !t));
  assert.equal(state.count, 1);
});

test("tapSequence: 간격 경계값(=maxIntervalMs)은 연속", () => {
  const times = [0, 1000, 2000, 3000, 4000, 5000, 6000];
  assert.equal(tapAt(times).triggers.at(-1), true);
});

test("tapSequence: 진입 후 다시 7회 필요", () => {
  const first = [0, 100, 200, 300, 400, 500, 600];
  const again = [700, 800, 900, 1000, 1100, 1200];
  const { triggers } = tapAt([...first, ...again]);
  assert.equal(triggers.filter(Boolean).length, 1);
});

test("tapSequence: 시계 역행은 연속으로 보지 않음", () => {
  const { state } = tapAt([5000, 4000]);
  assert.equal(state.count, 1);
});
