import assert from "node:assert/strict";
import { test } from "node:test";

const { INITIAL_TAB_BAR_SCROLL_STATE, nextTabBarScrollState } = await import(
  "../../utils/tabBarScroll.ts"
);

const LONG = { contentHeight: 2000, viewportHeight: 800 };

function run(offsets, metrics = LONG, start = INITIAL_TAB_BAR_SCROLL_STATE) {
  return offsets.reduce(
    (state, offsetY) => nextTabBarScrollState(state, { offsetY, ...metrics }),
    start,
  );
}

test("아래로 스크롤하면 숨기고 위로 스크롤하면 다시 보인다", () => {
  const down = run([10, 30, 60]);
  assert.equal(down.hidden, true);
  assert.equal(run([55, 45], LONG, down).hidden, false);
});

test("임계값보다 짧은 역방향 이동은 상태를 바꾸지 않는다", () => {
  const down = run([10, 40, 80]);
  assert.equal(run([75, 82, 76], LONG, down).hidden, true);
  assert.equal(run([9, 11, 9, 11]).hidden, false);
});

test("맨 위와 당겨서 새로고침 구간에서는 항상 보인다", () => {
  const down = run([10, 40, 80]);
  assert.equal(run([0], LONG, down).hidden, false);
  assert.equal(run([-60, -120, -30, 0]).hidden, false);
});

test("바닥 바운스는 위로 스크롤로 읽지 않는다", () => {
  const bottom = run([600, 1200]);
  assert.equal(bottom.hidden, true);
  assert.equal(run([1260, 1290, 1240, 1200], LONG, bottom).hidden, true);
});

test("스크롤할 거리가 없거나 짧은 목록에서는 숨기지 않는다", () => {
  assert.equal(
    run([10, 30, 40], { contentHeight: 840, viewportHeight: 800 }).hidden,
    false,
  );
  assert.equal(
    run([20, 60], { contentHeight: 400, viewportHeight: 800 }).hidden,
    false,
  );
});

test("숨긴 상태에서 목록이 짧아지면 다시 보인다", () => {
  const down = run([10, 40, 300]);
  assert.equal(
    run([20], { contentHeight: 820, viewportHeight: 800 }, down).hidden,
    false,
  );
});
