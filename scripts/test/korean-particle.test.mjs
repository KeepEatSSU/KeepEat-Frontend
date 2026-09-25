import test from "node:test";
import assert from "node:assert/strict";
import { hasBatchim, withParticle } from "@/utils/koreanParticle";

test("받침이 없는 이름에는 '를/가/는/와' 를 붙인다", () => {
  assert.equal(withParticle("감자", "을/를"), "감자를");
  assert.equal(withParticle("우유", "이/가"), "우유가");
  assert.equal(withParticle("두부", "은/는"), "두부는");
  assert.equal(withParticle("배추", "과/와"), "배추와");
});

test("받침이 있는 이름에는 '을/이/은/과' 를 붙인다", () => {
  assert.equal(withParticle("달걀", "을/를"), "달걀을");
  assert.equal(withParticle("삼겹살", "이/가"), "삼겹살이");
  assert.equal(withParticle("대파", "은/는"), "대파는");
  assert.equal(withParticle("소고기 안심", "과/와"), "소고기 안심과");
});

test("한글로 끝나지 않으면 판단하지 않고 병기형을 유지한다", () => {
  assert.equal(withParticle("새우깡99g", "을/를"), "새우깡99g을(를)");
  assert.equal(withParticle("Milk", "이/가"), "Milk이(가)");
  assert.equal(withParticle("", "을/를"), "을(를)");
  assert.equal(hasBatchim("감자 "), false);
  assert.equal(hasBatchim("123"), null);
});
