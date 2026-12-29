const test = require("node:test");
const assert = require("node:assert/strict");
const { analyseBoard, calibrate, scorePoint, findDart, isImpact } = require("../scripts/monster-bot-camera");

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

test("board analysis locates the coloured double ring and rejects an empty frame", () => {
  const width = 360, height = 270, image = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const nx = (x - 175) / 123, ny = (y - 135) / 100;
    const radius = Math.hypot(nx, ny);
    const sector = (Math.round(Math.atan2(nx, -ny) / (Math.PI / 10)) + 20) % 20;
    if (sector % 2 && ((radius >= .947 && radius <= 1) || (radius >= .58 && radius <= .63))) {
      image[(y * width + x) * 4 + 1] = 120;
    }
  }
  const outline = analyseBoard(image, width, height);
  assert.ok(outline);
  assert.ok(Math.abs(outline[0][1] - 35) < 5);
  assert.ok(Math.abs(outline[1][0] - 298) < 5);
  assert.equal(analyseBoard(new Uint8ClampedArray(image.length), width, height), null);
});

test("frame comparison infers which end is the tip and rejects ambiguous or broad motion", () => {
  const width = 100, before = new Uint8Array(width * width);
  const mask = Array.from(before.keys());
  const sample = flightSide => {
    const after = before.slice();
    for (let x = 20; x < 65; x++) {
      const isFlight = flightSide === "left" && x < 30 || flightSide === "right" && x > 55;
      const radius = isFlight ? 5 : 1;
      for (let y = 48 - radius; y <= 48 + radius; y++) after[y * width + x] = 180;
    }
    return after;
  };
  assert.ok(findDart(before, sample("left"), mask, width).tip[0] > 60);
  assert.ok(findDart(before, sample("right"), mask, width).tip[0] < 24);
  assert.equal(findDart(before, sample("unclear"), mask, width).tip, null);
  assert.equal(findDart(before, before, mask, width), null);
  assert.equal(findDart(before, sample("left").fill(180), mask, width), null);
  const dark = before.slice().fill(64);
  const lowContrast = sample("left").map(value => value ? 95 : 78);
  for (const noise of [72, 107, 403, 887, 1051, 5001, 8400, 9991]) lowContrast[noise] = 220;
  assert.ok(findDart(dark, lowContrast, mask, width).tip[0] > 60);
  const faint = sample("left").map(value => value ? 90 : 78);
  assert.equal(findDart(dark, faint, mask, width), null);
  assert.ok(findDart(dark, faint, mask, width, faint, true).tip[0] > 60);
  assert.equal(findDart(dark, faint, mask, width, dark, true), null);
});

test("impact detection responds to a transient above the background", () => {
  assert.equal(isImpact(.16, .02, .003), true);
  assert.equal(isImpact(.025, .006, .003), false);
  assert.equal(isImpact(.16, .09, .003), false);
  assert.equal(isImpact(.16, .02, .04), false);
});

test("camera mode is Casual-only and submits a three-dart visit exactly once", async () => {
  const fs = require("node:fs");
  const vm = require("node:vm");
  const source = fs.readFileSync(require.resolve("../scripts/monster-bot-camera"), "utf8");
  const submitted = [], audioRequests = [];
  const elements = new Map();
  let tick, audioFrame, now = 100, ready = true, allowMic = false;
  const track = { stop() {} };
  const pixels = new Uint8ClampedArray(640 * 400 * 4);
  const ctx = {
    window: {
      AudioContext: class {
        async resume() {}
        async close() {}
        createMediaStreamSource() { return { connect() {} }; }
        createAnalyser() {
          return { getFloatTimeDomainData(samples) {
            samples.fill(.01);
            samples[0] = .2;
          } };
        }
      },
      ONMMonsterScorer: { voiceReady: () => ready, voiceCheckoutPending: () => false, voiceScore(value) { submitted.push(value); ready = false; return ""; } },
      addEventListener() {}
    },
    navigator: { mediaDevices: { async getUserMedia({ audio }) {
      audioRequests.push(audio);
      if (audio && !allowMic) throw new Error("Microphone denied");
      if (audio) return { getTracks: () => [track], getAudioTracks: () => [track] };
      return { getTracks: () => [], getAudioTracks: () => [] };
    } } },
    location: { search: "?mode=bot" },
    URLSearchParams,
    MediaStream: class { getTracks() { return [track]; } },
    performance: { now: () => now },
    requestAnimationFrame(fn) { audioFrame = fn; return 1; },
    cancelAnimationFrame() {},
    setInterval(fn) { tick = fn; return 1; },
    clearInterval() {},
    document: {
      body: { classList: { add() {}, remove() {} } },
      addEventListener() {},
      getElementById(id) {
        if (!elements.has(id)) elements.set(id, {
          hidden: true, readyState: 4, videoWidth: 640, videoHeight: 400,
          play: async () => {},
          focus() {}, setAttribute() {},
          closest: () => ({ classList: { add() {} } }),
          getBoundingClientRect: () => ({ left: 0, top: 0, width: 640, height: 400 }),
          getContext: () => ({
            clearRect() {}, drawImage() {}, getImageData: () => ({ data: pixels }),
            beginPath() {}, arc() {}, fill() {}
          }),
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
  const cameraToggle = elements.get("botCameraToggle");
  assert.equal(cameraToggle.hidden, false);
  cameraToggle.event_click();
  assert.equal(ctx.window.ONMMonsterCamera.isActive(), true);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(audioRequests, [true, false]);
  assert.match(elements.get("botCameraImpactStatus").textContent, /Microphone access is unavailable/);
  const settingsToggle = elements.get("botCameraSettingsToggle");
  const settings = elements.get("botCameraSettings");
  const preview = elements.get("botCameraPreview");
  const readout = elements.get("botCameraReadout");
  settingsToggle.event_click();
  assert.deepEqual([settings.hidden, preview.hidden, readout.hidden], [false, true, true]);
  settingsToggle.event_click();
  assert.deepEqual([settings.hidden, preview.hidden, readout.hidden], [true, false, false]);
  for (let y = 40; y <= 360; y++) for (let x = 160; x <= 480; x++) {
    const nx = (x - 320) / 160, ny = (y - 200) / 160;
    const radius = Math.hypot(nx, ny);
    const sector = (Math.round(Math.atan2(nx, -ny) / (Math.PI / 10)) + 20) % 20;
    if (sector % 2 && ((radius >= .947 && radius <= 1) || (radius >= .58 && radius <= .63))) pixels[(y * 640 + x) * 4 + 1] = 120;
  }
  const empty = pixels.slice();
  elements.get("botCameraSetup").event_click();
  for (let i = 0; i < 4; i++) tick();
  assert.match(elements.get("botCameraStatus").textContent, /^Ready/);
  for (let i = 0; i < 30; i++) pixels[(1000 + i * 409) * 4 + 1] = 65;
  for (let i = 0; i < 5; i++) tick();
  assert.match(elements.get("botCameraStatus").textContent, /^Ready/);
  allowMic = true;
  await elements.get("botCameraImpact").event_click();
  now += 650;
  audioFrame(now);
  const detection = elements.get("botCameraDetection");
  assert.match(detection.textContent, /Listening/);
  now += 100;
  audioFrame(now);
  assert.match(detection.textContent, /Dart 1 · Sharp sound detected/);
  assert.deepEqual(submitted, []);
  now += 1100;
  tick();
  assert.match(detection.textContent, /no dart tip was located/);
  pixels.set(empty);
  const miss = elements.get("botCameraMiss");
  assert.equal(miss.disabled, false);
  for (let x = 185; x <= 240; x++) {
    const radius = x < 196 ? 5 : 1;
    for (let y = 110 - radius; y <= 110 + radius; y++) {
      const i = (y * 640 + x) * 4;
      pixels[i] = pixels[i + 1] = pixels[i + 2] = x < 196 ? 27 : 8;
    }
  }
  for (let i = 0; i < 6; i++) tick();
  assert.equal(elements.get("botCameraTotal").textContent, 12);
  assert.match(detection.textContent, /Dart 1 · Sound cue. Camera: 12/);
  miss.event_click();
  assert.deepEqual(submitted, []);
  miss.event_click();
  assert.deepEqual(submitted, [12]);
  assert.equal(miss.disabled, true);
  for (let i = 0; i < 4; i++) tick();
  assert.deepEqual(submitted, [12]);
  ready = true;
  pixels.set(empty);
  for (let i = 0; i < 4; i++) tick();
  assert.equal(miss.disabled, false);
  assert.deepEqual(submitted, [12]);
});
