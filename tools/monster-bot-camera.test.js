const test = require("node:test");
const assert = require("node:assert/strict");
const { calibrate, scorePoint, findTip } = require("../scripts/monster-bot-camera");

test("board calibration maps an angled board to its four reference points", () => {
  const points = [[145, 18], [270, 100], [162, 204], [53, 120]];
  const project = calibrate(points);
  for (const [i, expected] of [[0, [0, -1]], [1, [1, 0]], [2, [0, 1]], [3, [-1, 0]]]) {
    const actual = project(...points[i]);
    assert.ok(actual.every((value, axis) => Math.abs(value - expected[axis]) < 1e-8));
  }
  assert.equal(calibrate([[0, 0], [0, 1], [0, 2], [0, 3]]), null);
  assert.equal(calibrate(points.toReversed()), null);
});

test("board coordinates score the bull, trebles, doubles, singles and misses", () => {
  const hits = [
    [[0, 0], 50, "Bull"], [[.07, 0], 25, "25"], [[0, -.6], 60, "T20"],
    [[0, .6], 9, "T3"], [[.98, 0], 12, "D6"], [[-.8, 0], 11, "11"], [[1.1, 0], 0, "Miss"]
  ];
  for (const [position, value, label] of hits) assert.deepEqual(scorePoint(...position), { value, label });
});

test("frame comparison picks the end opposite the flights and ignores broad motion", () => {
  const width = 100, before = new Uint8Array(width * width), after = before.slice();
  const mask = Array.from(before.keys());
  for (let x = 20; x < 65; x++) for (let y = 47; y < 50; y++) after[y * width + x] = 180;
  assert.ok(findTip(before, after, mask, width, "left")[0] > 60);
  assert.ok(findTip(before, after, mask, width, "right")[0] < 24);
  assert.equal(findTip(before, before, mask, width, "left"), null);
  assert.equal(findTip(before, after.fill(180), mask, width, "left"), null);
});

test("the camera is Casual-only and sending a score uses the existing scorer", () => {
  const fs = require("node:fs");
  const vm = require("node:vm");
  const source = fs.readFileSync(require.resolve("../scripts/monster-bot-camera"), "utf8");
  const active = [];
  const elements = new Map();
  const ctx = {
    window: { ONMMonsterScorer: { voiceScore(value) { active.push(value); return ""; } }, addEventListener() {} },
    location: { search: "?mode=bot" },
    URLSearchParams,
    clearInterval,
    document: {
      addEventListener() {},
      getElementById(id) {
        if (!elements.has(id)) elements.set(id, {
          hidden: true, value: "", getContext: () => ({}), close() { this.closed = true; },
          addEventListener(name, handler) { this["event_" + name] = handler; }
        });
        return elements.get(id);
      }
    }
  };
  vm.runInNewContext(source, ctx);
  assert.equal(elements.size, 0);
  ctx.location.search = "?mode=bot&casual=1";
  vm.runInNewContext(source, ctx);
  assert.equal(elements.get("botCameraOpen").hidden, false);
  elements.get("botCameraTotal").value = "85";
  elements.get("botCameraSubmit").event_click();
  assert.deepEqual(active, [85]);
  assert.equal(elements.get("botCameraDialog").closed, true);
});
