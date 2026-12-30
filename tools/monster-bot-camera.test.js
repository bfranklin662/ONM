const test = require("node:test");
const assert = require("node:assert/strict");
const { analyseBoard, calibrate, scorePoint, isImpact, cameraFrame, findFlightDart, flightRemoved, scoreCameraTip, boardCrop, repeatsDart, resolveCameraVisit, wireOptions, visibleMiss, cameraTipNeedsReview, boardFitsPreview } = require("../scripts/monster-bot-camera");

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

test("the board preview uses a circle and keeps room around the number ring", () => {
  const crop = boardCrop([[140, 30], [250, 130], [140, 230], [30, 130]], 280, 260);
  assert.equal(crop.width, crop.height);
  assert.equal(crop.left + crop.width / 2, 140);
  assert.equal(crop.top + crop.height / 2, 130);
  assert.ok(crop.width > 280);
});
test("the preview accepts small tripod shifts while the number ring remains inside", () => {
  const anchors = [[250, 70], [380, 200], [250, 330], [120, 200]];
  const preview = boardCrop(anchors, 640, 480);
  assert.equal(boardFitsPreview(anchors.map(([x, y]) => [x + 11, y]), preview, 640, 480), true);
  assert.equal(boardFitsPreview(anchors.map(([x, y]) => [x + 28, y]), preview, 640, 480), false);
});

test("a confirmed tip can score zero in the board surround", () => {
  assert.equal(visibleMiss([0, 1.15], (x, y) => [x, y]), true);
  assert.equal(visibleMiss([0, .99], (x, y) => [x, y]), false);
  assert.equal(visibleMiss([0, 2], (x, y) => [x, y]), false);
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

test("a visit waits for a near-wire score or missing tip to be confirmed", () => {
  const point = [.098, -.627];
  const score = { value: 20, label: "20" };
  assert.equal(cameraTipNeedsReview(score, point), true);
  assert.deepEqual(wireOptions(score, point).map(option => option.label), ["T20", "T1"]);
  const darts = [{ value: null, label: "?" }, score, { value: null, label: "?" }];
  assert.equal(resolveCameraVisit(darts, 501), null);
  darts[0] = { value: 60, label: "T20" };
  assert.equal(resolveCameraVisit(darts, 501), null);
  darts[2] = score;
  assert.equal(resolveCameraVisit(darts, 501).visitScore, 100);
});

test("automatic alignment fits a tilted board around its bull and scoring wires", () => {
  const width = 360, height = 300;
  const image = new Uint8ClampedArray(width * height * 4);
  const anchors = [[191, 51], [301, 163], [166, 251], [64, 140]];
  const reference = calibrate(anchors);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const [u, v] = reference(x, y);
    const radius = Math.hypot(u, v);
    const sector = (Math.round(Math.atan2(u, -v) / (Math.PI / 10)) + 20) % 20;
    if (radius < .037 || (radius >= .947 && radius <= 1) || (radius >= .582 && radius <= .629)) {
      const channel = radius >= .037 && sector % 2 ? 1 : 0;
      image[(y * width + x) * 4 + channel] = 165;
    }
  }
  const fit = analyseBoard(image, width, height);
  assert.ok(fit);
  for (const [i, [x, y]] of anchors.entries()) {
    assert.ok(Math.hypot(fit[i][0] - x, fit[i][1] - y) < 6);
  }
});

test("a high-visibility flight leads to the narrow shaft tip despite unrelated noise", () => {
  const width = 150, height = 120;
  const before = new Uint8ClampedArray(width * height * 4).fill(130);
  const after = before.slice();
  for (let x = 20; x <= 68; x++) {
    const radius = x <= 38 ? 8 : 2;
    for (let y = 65 - radius; y <= 65 + radius; y++) after.set([240, 245, 12, 255], (y * width + x) * 4);
  }
  for (let x = 69; x <= 110; x++) {
    for (let y = 64; y <= 66; y++) after.set([55, 55, 55, 255], (y * width + x) * 4);
  }
  after.fill(205, 280, 520);
  const baseline = cameraFrame(before), next = cameraFrame(after);
  const hit = findFlightDart(baseline, next, Array.from(baseline.keys()), width);
  assert.ok(hit.tip[0] >= 106 && hit.tip[0] <= 111);
  assert.ok(Math.abs(hit.tip[1] - 65) < 2);
});

test("ring colour can resolve the number and multiplier on either side of a wire", () => {
  const width = 20;
  const empty = { ringColour: new Int8Array(width * width) };
  const angle = .18;
  const mapped = radius => () => [Math.sin(angle) * radius, -Math.cos(angle) * radius];
  for (let y = 9; y <= 11; y++) for (let x = 9; x <= 11; x++) empty.ringColour[y * width + x] = 1;
  assert.equal(scoreCameraTip([10, 10], mapped(.61), empty, width).label, "T20");
  assert.equal(scoreCameraTip([10, 10], mapped(.98), empty, width).label, "D20");
  for (let y = 9; y <= 11; y++) for (let x = 9; x <= 11; x++) empty.ringColour[y * width + x] = -1;
  assert.equal(scoreCameraTip([10, 10], mapped(.61), empty, width).label, "T1");
});

test("a solid red treble 20 clears the wire warning only when geometry agrees", () => {
  const width = 20;
  const empty = { ringColour: new Int8Array(width * width) };
  const angle = .40 * Math.PI / 10;
  const boardPoint = [Math.sin(angle) * .61, -Math.cos(angle) * .61];
  for (let y = 9; y <= 11; y++) for (let x = 9; x <= 11; x++) empty.ringColour[y * width + x] = 1;
  const hit = scoreCameraTip([10, 10], () => boardPoint, empty, width);
  assert.equal(hit.label, "T20");
  assert.equal(cameraTipNeedsReview(hit, boardPoint), false);
  empty.ringColour[9 * width + 9] = empty.ringColour[9 * width + 10] = 0;
  const marginal = scoreCameraTip([10, 10], () => boardPoint, empty, width);
  assert.equal(cameraTipNeedsReview(marginal, boardPoint), true);
});

test("the empty-board colour resolves a tip on the treble wire", () => {
  const width = 20;
  const empty = { ringColour: new Int8Array(width * width) };
  const angle = -Math.PI / 10;
  const transform = () => [Math.sin(angle) * .575, -Math.cos(angle) * .575];
  assert.equal(scoreCameraTip([10, 10], transform, empty, width).label, "5");
  for (const [x, y] of [[9, 9], [10, 9], [9, 10], [10, 10]]) {
    empty.ringColour[y * width + x] = -1;
  }
  assert.equal(scoreCameraTip([10, 10], transform, empty, width).label, "T5");
  assert.equal(scoreCameraTip([11, 10], transform, empty, width).label, "5");
});

test("a strong light-dark edge can correct a single near a sector wire", () => {
  const width = 80;
  const empty = new Uint8Array(width * width).fill(130);
  empty.ringColour = new Int8Array(empty.length);
  const point = [40, 30];
  const angle = .18;
  const transform = () => [Math.sin(angle) * .48, -Math.cos(angle) * .48];
  const project = x => [x > .05 ? 48 : 38, 30];
  function setBed(x, value) {
    for (const [dx, dy] of [[0, 0], [0, -1], [0, 1], [-1, 0], [1, 0]]) empty[(30 + dy) * width + x + dx] = value;
  }
  setBed(48, 220);
  setBed(38, 45);
  setBed(40, 48);
  assert.equal(scoreCameraTip(point, transform, empty, width, project).label, "20");
  setBed(40, 220);
  assert.equal(scoreCameraTip(point, transform, empty, width, project).label, "1");
});

test("a shifted image of the same dart is rejected, while a distinct flight can score nearby", () => {
  const flightPoints = Array.from({ length: 120 }, (_, i) => [60 + i % 12, 70 + Math.floor(i / 12)]);
  const original = { tip: [125, 145], flightPoints };
  const moved = flightPoints.map(([x, y]) => [x + 3, y - 2]);
  assert.equal(repeatsDart({ tip: [130, 142], flightPoints: moved }, original), true);
  const newFlight = flightPoints.map(([x, y]) => [x + 28, y]);
  assert.equal(repeatsDart({ tip: [130, 142], flightPoints: newFlight }, original), false);
  assert.equal(repeatsDart({ tip: [160, 150], flightPoints: moved }, original), false);
});

test("board clearance checks the recorded flight even after it shifts slightly", () => {
  const width = 80;
  const frame = new Uint8Array(width * 80);
  frame.flight = new Uint8Array(frame.length);
  const reference = [];
  for (let y = 15; y < 25; y++) for (let x = 22; x < 32; x++) {
    reference.push([x, y]);
    frame.flight[y * width + x + 3] = 190;
  }
  assert.equal(flightRemoved(reference, frame, width), false);
  const empty = { flight: frame.flight.slice() };
  assert.equal(flightRemoved(reference, frame, width, empty), true);
  frame.flight.fill(0);
  frame.flight.fill(200, 3000, 3100);
  assert.equal(flightRemoved(reference, frame, width), true);
});

test("impact detection responds to a transient above the background", () => {
  assert.equal(isImpact(.16, .02, .003), true);
  assert.equal(isImpact(.025, .006, .003), false);
  assert.equal(isImpact(.16, .09, .003), false);
  assert.equal(isImpact(.16, .02, .04), false);
});

test("camera visits preserve dart order and require a double to check out", () => {
  const dart = (value, label) => ({ value, label });
  assert.equal(resolveCameraVisit([dart(20, "20"), dart(null, "?"), dart(5, "5")], 501), null);
  assert.equal(resolveCameraVisit([dart(20, "20"), dart(12, "12"), dart(5, "5")], 501).visitScore, 37);
  const out = resolveCameraVisit([dart(20, "20"), dart(20, "D10")], 40);
  assert.equal(out.legWon, true);
  assert.equal(out.dartsUsed, 2);
  assert.equal(out.doublesAttempted, 2);
  assert.equal(resolveCameraVisit([dart(20, "20"), dart(20, "20")], 40).bust, true);
  assert.equal(resolveCameraVisit([dart(50, "Bull")], 50).bullOut, true);
});

test("a treble at the 20 and 1 wire offers the two numbered beds", () => {
  assert.deepEqual(wireOptions({ value: 60, label: "T20" }, [.093, -.59]).map(option => option.label), ["T20", "T1"]);
});

test("camera mode is Casual-only and submits a three-dart visit exactly once", async () => {
  const fs = require("node:fs");
  const vm = require("node:vm");
  const source = fs.readFileSync(require.resolve("../scripts/monster-bot-camera"), "utf8");
  const submitted = [], audioRequests = [];
  const elements = new Map();
  let tick, audioFrame, now = 100, ready = true, allowMic = false;
  let remaining = 501, duringBotCallout = false;
  const shares = [];
  const timerDelays = [];
  const track = { stop() {} };
  const downloads = [];
  let recorder;
  const pixels = new Uint8ClampedArray(640 * 400 * 4);
  const ctx = {
    window: {
      MediaRecorder: class {
        constructor(stream) {
          this.stream = stream;
          this.mimeType = "video/mp4";
          recorder = this;
        }
        addEventListener(name, handler) { this[name === "stop" ? "stopEvent" : name] = handler; }
        start() { this.state = "recording"; }
        stop() {
          this.state = "inactive";
          this.dataavailable({ data: new Blob(["test clip"], { type: this.mimeType }) });
          this["stopEvent"]?.();
        }
      },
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
      ONMMonsterScorer: {
        voiceReady: () => ready, canPlay: () => ready || duringBotCallout, voiceCheckoutPending: () => false, voiceVisit: () => ({ remaining }),
        cameraScore(visit) { submitted.push(visit.visitScore); ready = false; return ""; }
      },
      addEventListener() {}
    },
    navigator: { canShare: () => true, async share(data) { shares.push(data); }, mediaDevices: { async getUserMedia({ audio }) {
      audioRequests.push(audio);
      if (audio && !allowMic) throw new Error("Microphone denied");
      if (audio) return { getTracks: () => [track], getAudioTracks: () => [track] };
      return { getTracks: () => [track], getAudioTracks: () => [], getVideoTracks: () => [track] };
    } } },
    location: { search: "?mode=bot" },
    URLSearchParams,
    MediaStream: class {
      constructor(tracks) { this.tracks = tracks; }
      getTracks() { return this.tracks; }
      getAudioTracks() { return this.tracks; }
    },
    Blob, File,
    URL: { createObjectURL(blob) { downloads.push(blob); return "blob:test-" + downloads.length; }, revokeObjectURL() {} },
    setTimeout(_fn, delay) { timerDelays.push(delay); return 1; },
    clearTimeout() {},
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
          focus() {}, setAttribute() {}, style: { setProperty() {} },
          showModal() { this.open = true; }, close() { this.open = false; },
          closest: () => ({ classList: { add() {} } }),
          getBoundingClientRect: () => ({ left: 0, top: 0, width: 640, height: 400 }),
          getContext: () => ({
            clearRect() {}, drawImage() {}, getImageData: () => ({ data: pixels }),
            beginPath() {}, arc() {}, fill() {}, moveTo() {}, lineTo() {}, closePath() {}, stroke() {}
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
  assert.equal(elements.get("botCameraCalibration").hidden, false);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(audioRequests, [true, false]);
  assert.match(elements.get("botCameraImpactStatus").textContent, /Automatic scoring needs microphone access/);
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
  const calibrationMessage = elements.get("botCameraCalibrationMessage");
  for (let y = 105; y < 120; y++) for (let x = 205; x < 220; x++) {
    const i = (y * 640 + x) * 4;
    pixels[i] = pixels[i + 1] = 240;
  }
  for (let i = 0; i < 19; i++) { now += 150; tick(); }
  assert.match(calibrationMessage.textContent, /Remove darts/);
  pixels.set(empty);
  for (let i = 0; i < 22 && calibrationMessage.textContent !== "Board calibrated"; i++) {
    now += 150;
    tick();
  }
  assert.equal(calibrationMessage.textContent, "Board calibrated");
  for (let x = 185; x <= 240; x++) {
    const radius = x < 196 ? 5 : 1;
    for (let y = 110 - radius; y <= 110 + radius; y++) {
      const i = (y * 640 + x) * 4;
      pixels[i] = pixels[i + 1] = pixels[i + 2] = x < 196 ? 27 : 8;
    }
  }
  for (let i = 0; i < 3; i++) { now += 150; tick(); }
  assert.equal(elements.get("botCameraCalibration").hidden, false);
  assert.equal(elements.get("botCameraTotal").textContent, 0);
  assert.deepEqual(submitted, []);
  pixels.set(empty);
  for (let i = 0; i < 6; i++) { now += 150; tick(); }
  assert.equal(elements.get("botCameraCalibration").hidden, true);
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
  assert.match(detection.textContent, /Sound heard. No dart seen/);
  assert.doesNotMatch(elements.get("botCameraHits").innerHTML, />\?<\/button>/);
  now += 400;
  audioFrame(now);
  for (let y = 90; y < 105; y++) for (let x = 200; x < 215; x++) {
    const i = (y * 640 + x) * 4;
    pixels[i] = pixels[i + 1] = 240;
  }
  now += 100;
  tick();
  pixels.set(empty);
  for (let i = 0; i < 3; i++) { now += 80; tick(); }
  now += 800;
  tick();
  assert.match(detection.textContent, /Possible bounce-out/);
  assert.equal(elements.get("botCameraTotal").textContent, 0);
  assert.deepEqual(submitted, []);
  elements.get("botCameraSetup").event_click();
  for (let i = 0; i < 26; i++) { now += 150; tick(); }
  const miss = elements.get("botCameraMiss");
  assert.equal(miss.disabled, false);
  function paintVisibleDart(line = 110) {
    for (let x = 148; x <= 196; x++) {
      const radius = x <= 166 ? 8 : 2;
      for (let y = line - radius; y <= line + radius; y++) pixels.set([240, 245, 12, 255], (y * 640 + x) * 4);
    }
    for (let x = 197; x <= 238; x++) {
      for (let y = line - 1; y <= line + 1; y++) pixels.set([65, 65, 65, 255], (y * 640 + x) * 4);
    }
  }
  paintVisibleDart();
  for (let i = 0; i < 4; i++) { now += 150; tick(); }
  assert.equal(elements.get("botCameraTotal").textContent, 0);
  // A TV sound after the dart was already visible cannot score it.
  audioFrame(now);
  for (let i = 0; i < 5; i++) { now += 240; tick(); }
  assert.equal(elements.get("botCameraTotal").textContent, 0);
  pixels.set(empty);
  for (let i = 0; i < 4; i++) { now += 150; tick(); }
  duringBotCallout = true;
  ready = false;
  audioFrame(now);
  paintVisibleDart();
  for (let i = 0; i < 6; i++) { now += 70; tick(); }
  assert.equal(elements.get("botCameraTotal").textContent, 12);
  assert.match(detection.textContent, /Dart 1 · Sound cue. Camera: 12/);
  duringBotCallout = false;
  ready = true;
  elements.get("botCameraHits").event_click({
    target: { closest: () => ({ dataset: { cameraDart: "0" } }) }
  });
  assert.equal(elements.get("botCameraEditValue").value, "12");
  elements.get("botCameraEditValue").value = "16";
  elements.get("botCameraEditForm").event_submit({ preventDefault() {} });
  assert.equal(elements.get("botCameraTotal").textContent, 16);
  now += 450;
  audioFrame(now);
  now += 1100;
  tick();
  assert.match(elements.get("botCameraHits").innerHTML, /data-camera-dart="1"[^>]+>\?<\/button>/);
  assert.equal(elements.get("botCameraEditor").open, false);
  elements.get("botCameraHits").event_click({
    target: { closest: () => ({ dataset: { cameraDart: "1" } }) }
  });
  assert.equal(elements.get("botCameraEditor").open, false);
  assert.deepEqual(submitted, []);
  now += 450;
  audioFrame(now);
  paintVisibleDart(140);
  for (let i = 0; i < 6; i++) { now += 70; tick(); }
  assert.match(elements.get("botCameraHits").innerHTML, /data-camera-dart="2"[^>]+>\d+<\/button>/);
  assert.equal(elements.get("botCameraEditor").open, true);
  assert.equal(elements.get("botCameraEditTitle").textContent, "Dart 2 score");
  const totalWithUnknown = elements.get("botCameraTotal").textContent;
  assert.ok(totalWithUnknown > 16);
  assert.deepEqual(submitted, []);
  miss.event_click();
  now += 1650;
  tick();
  assert.deepEqual(submitted, [totalWithUnknown]);
  assert.equal(miss.disabled, true);
  for (let i = 0; i < 4; i++) tick();
  assert.deepEqual(submitted, [totalWithUnknown]);
  pixels.set(empty);
  for (let i = 0; i < 5; i++) {
    for (let y = 0; y < 400; y++) for (let x = 0; x < 120; x++) {
      const offset = (y * 640 + x) * 4;
      pixels.fill(i % 2 ? 48 : 0, offset, offset + 3);
    }
    now += 150;
    tick();
  }
  assert.equal(elements.get("botCameraTotal").textContent, 0);
  assert.match(elements.get("botCameraStatus").textContent, /Board clear. Waiting for your turn/);
  assert.equal(miss.disabled, true);
  ready = true;
  tick();
  assert.match(elements.get("botCameraStatus").textContent, /^Ready/);
  assert.equal(miss.disabled, false);
  const record = elements.get("botCameraRecordTest");
  record.event_click();
  assert.equal(recorder.state, "recording");
  assert.deepEqual(timerDelays, []);
  assert.equal(recorder.stream.getTracks().length, 2);
  record.event_click();
  assert.equal(recorder.state, "inactive");
  assert.equal(elements.get("botCameraTestVideo").download, "casual-camera-test.mp4");
  assert.equal(elements.get("botCameraTestLog").hidden, false);
  assert.equal(elements.get("botCameraDownloads").open, true);
  elements.get("botCameraDownloadsDone").event_click();
  assert.equal(elements.get("botCameraDownloads").open, false);
  elements.get("botCameraOpenDownloads").event_click();
  assert.equal(elements.get("botCameraDownloads").open, true);
  elements.get("botCameraDownloadsDone").event_click();
  const log = JSON.parse(await downloads[1].text());
  assert.equal(log.microphone, true);
  assert.equal(log.events[0].event, "start");
  await elements.get("botCameraShareVideo").event_click();
  assert.equal(shares[0].files[0].name, "casual-camera-test.mp4");
  remaining = 40;
  const cameraCheckout = elements.get("botCameraCheckout");
  elements.get("botCameraHits").event_click({
    target: { closest: () => ({ dataset: { cameraDart: "0" } }) }
  });
  elements.get("botCameraEditValue").value = "40";
  elements.get("botCameraEditForm").event_submit({ preventDefault() {} });
  assert.equal(cameraCheckout.open, true);
  assert.deepEqual(submitted, [totalWithUnknown]);
  elements.get("botCameraCheckoutNo").event_click();
  assert.equal(cameraCheckout.open, false);
  assert.equal(elements.get("botCameraTotal").textContent, 0);
  elements.get("botCameraHits").event_click({
    target: { closest: () => ({ dataset: { cameraDart: "1" } }) }
  });
  elements.get("botCameraEditValue").value = "40";
  elements.get("botCameraEditForm").event_submit({ preventDefault() {} });
  assert.equal(cameraCheckout.open, true);
  elements.get("botCameraCheckoutYes").event_click();
  assert.deepEqual(submitted, [totalWithUnknown, 40]);
});
