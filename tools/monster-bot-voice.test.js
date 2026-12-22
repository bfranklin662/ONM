const test = require("node:test");
const assert = require("node:assert/strict");
const { parseScore } = require("../scripts/monster-bot-voice");

test("voice input accepts spoken darts totals and correction commands", () => {
  for (const [speech, score, correction] of [
    ["45", 45, false], ["forty", 40, false], ["fourty", 40, false], ["forty-five", 45, false], ["Correction, forty six.", 46, true],
    ["correction 46", 46, true], ["one hundred and eighty", 180, false],
    ["one hundred forty", 140, false], ["nought", 0, false],
    ["No score.", 0, false], ["No points", 0, false], ["No scored", 0, false], ["Zero score", 0, false], ["Bust", 0, false], ["No scores", 0, false], ["Bussed", 0, false], ["Correction: fifty-seven", 57, true]
  ]) assert.deepEqual(parseScore(speech), { score, correction });
  assert.deepEqual(parseScore("Correction"), { awaitingScore: true, correction: true });
  for (const call of ["Game shot", "Game shots", "Game shop", "Game shut", "Checkout", "Check out"]) {
    assert.deepEqual(parseScore(call), { gameShot: true, correction: false });
  }
  for (const speech of ["say 45", "45 or 46", "181", "one hundred and ninety"]) {
    assert.equal(parseScore(speech), null);
  }
});

test("voice scoring listens on entry and reopens only after the bot and callouts finish", () => {
  const vm = require("node:vm");
  const fs = require("node:fs");
  const elements = new Map();
  const sessions = [];
  const timers = new Map();
  const visits = [];
  let ready = true, nextId = 0, playbackReady;
  const saved = new Map();
  let meterRequests = 0;
  const audioSession = { type: "auto" };
  const classList = { add() {}, toggle() {} };
  const meterClasses = new Set();
  const element = id => {
    if (!elements.has(id)) elements.set(id, {
      hidden: true, value: "", classList: { add: name => meterClasses.add(name), remove: (...names) => names.forEach(name => meterClasses.delete(name)), toggle() {} }, querySelector: () => ({ setAttribute() {}, removeAttribute() {} }), style: { setProperty() {} }, setAttribute() {}, closest: () => ({ classList }),
      focus() { this.focused = true; },
      addEventListener(_event, handler) { this.click = handler; }
    });
    return elements.get(id);
  };
  const window = {
    addEventListener() {},
    AudioContext: class { resume() { return Promise.resolve(); } suspend() { return Promise.resolve(); } },
    localStorage: { getItem: key => saved.get(key), setItem: (key, value) => saved.set(key, value) },
    SpeechRecognition: class {
      start() { sessions.push(this); this.onstart(); this.onaudiostart(); }
      abort() { this.aborted = true; }
      stop() { this.stopped = true; }
    },
    ONMMonsterScorer: {
      undo() { this.undone = true; },
      voiceReady: () => ready,
      voiceVisit: () => ({ score: visits.at(-1)?.[0], remaining: 40, editable: ready && visits.length > 0 }),
      voiceScore(score, correction, gameShot) { visits.push(gameShot ? [score, correction, gameShot] : [score, correction]); playbackReady = window.ONMMonsterVoice.calloutCallback(); ready = false; }
    }
  };
  const documentEvents = new Map();
  const document = { body: { classList }, getElementById: element,
    addEventListener: (name, handler) => documentEvents.set(name, handler) };
  const loadScorer = () => vm.runInNewContext(fs.readFileSync(require.resolve("../scripts/monster-bot-voice"), "utf8"), {
    window, navigator: {
      userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)",
      audioSession,
      mediaDevices: { getUserMedia() { meterRequests++; } }
    }, document,
    Date: { now: () => 10_000 },
    performance: { now: () => 1 },
    cancelAnimationFrame() {},
    setTimeout(fn, delay) { timers.set(++nextId, { fn, delay }); return nextId; },
    clearTimeout(id) { timers.delete(id); }
  });
  const next = () => {
    const [id, { fn }] = [...timers].sort(([, a], [, b]) => a.delay - b.delay)[0];
    timers.delete(id);
    fn();
  };

  loadScorer();
  element("botVoiceToggle").click();
  assert.equal(sessions.length, 1);
  sessions[0].onerror({ error: "audio-capture" });
  assert.equal(sessions[0].aborted, true);
  next();
  assert.equal(sessions.length, 2);
  assert.equal(meterClasses.has("micListening"), true);
  const interim = [{ transcript: "40" }];
  sessions[1].onresult({ resultIndex: 0, results: [interim] });
  assert.equal(element("botVoicePreview").textContent, "40");
  assert.equal(element("botVoiceSpoken").value, "");
  assert.equal(visits.length, 0);
  sessions[1].onspeechend();
  assert.equal(sessions[1].stopped, undefined);
  const final = Object.assign([{ transcript: "45" }], { isFinal: true });
  sessions[1].onresult({ resultIndex: 0, results: [final] });
  assert.equal(element("botVoicePreview").textContent, "45");
  assert.equal(element("botVoiceSpoken").value, "");
  playbackReady();
  assert.equal(element("botVoiceSpoken").value, "45");
  assert.equal(element("botVoicePreview").hidden, true);
  assert.equal(window.ONMMonsterVoice.preferred(), true);
  assert.deepEqual(visits, [[45, false]]);
  assert.equal(meterClasses.has("micListening"), false);
  assert.equal(sessions[1].aborted, true);
  assert.equal(element("botVoiceLastScore").textContent, 45);
  next();
  assert.equal(sessions.length, 2);

  ready = true;
  next();
  assert.equal(sessions.length, 3);
  const command = transcript => ({ resultIndex: 0, results: [Object.assign([{ transcript }], { isFinal: true })] });
  sessions[2].onresult(command("Correction"));
  next();
  sessions[3].onresult(command("fifty-seven"));
  assert.deepEqual(visits, [[45, false], [57, true]]);
  ready = true;
  next();
  sessions[4].onresult({ resultIndex: 0, results: [Object.assign([{ transcript: "game show" }, { transcript: "game shot" }], { isFinal: true })] });
  assert.deepEqual(visits.at(-1), [40, false, true]);
  ready = true;
  next();
  element("botVoiceToggle").click();
  assert.equal(sessions[5].aborted, true);
  assert.equal(timers.size, 0);
  assert.equal(window.ONMMonsterVoice.preferred(), false);
  saved.set("onm-monster-bot-voice", "1");
  elements.clear();
  const previousSessions = sessions.length;
  loadScorer();
  assert.equal(sessions.length, previousSessions + 1);
  assert.equal(element("botVoicePanel").hidden, false);

  const restored = sessions.at(-1);
  const previousVisits = visits.length;
  restored.onresult({ resultIndex: 0, results: [[{ transcript: "forty" }]] });
  const settle = [...timers].find(([, task]) => task.delay === 1100);
  assert.ok(settle, "a recognised number has a fallback even without speech-end events");
  timers.delete(settle[0]);
  settle[1].fn();
  restored.onend();
  playbackReady();
  assert.equal(element("botVoiceSpoken").value, "40");
  restored.onresult(command("forty"));
  assert.equal(visits.length, previousVisits + 1);

  ready = true;
  next();
  element("botVoiceEdit").click();
  assert.equal(window.ONMMonsterScorer.undone, true);
  assert.equal(element("botVoicePanel").hidden, true);
  assert.equal(element("scoreInput").focused, true);
  assert.equal(window.ONMMonsterVoice.preferred(), true);
  ready = false;
  window.ONMMonsterVoice.keypadVisitSubmitted();
  assert.equal(element("botVoicePanel").hidden, false);
  assert.equal(meterRequests, 0, "iPhone voice scoring never opens a second microphone stream");

  ready = true;
  next();
  const zeroSession = sessions.at(-1);
  zeroSession.onresult({ resultIndex: 0, results: [[{ transcript: "unknown" }, { transcript: "no score" }]] });
  assert.equal(element("botVoicePreview").textContent, "0");
  zeroSession.onresult(command("unclear"));
  assert.deepEqual(visits.at(-1), [0, false]);
  playbackReady();
  assert.equal(element("botVoiceSpoken").value, "0");

  ready = true;
  next();
  const suspended = sessions.at(-1);
  document.hidden = true;
  documentEvents.get("visibilitychange")();
  assert.equal(suspended.aborted, true);
  assert.equal(meterClasses.has("micListening"), false);
  suspended.onaudiostart();
  assert.equal(meterClasses.has("micListening"), false);
  document.hidden = false;
  documentEvents.get("visibilitychange")();
  next();
  assert.notEqual(sessions.at(-1), suspended);
  assert.equal(meterClasses.has("micListening"), true);

  const speaking = sessions.at(-1);
  speaking.onresult(command("45"));
  let calloutStarted = false;
  assert.equal(window.ONMMonsterVoice.deferCallout(() => { calloutStarted = true; }), true);
  assert.equal(calloutStarted, false);
  assert.equal(audioSession.type, "play-and-record");
  speaking.onaudioend();
  const handoff = [...timers].find(([, task]) => task.delay === 100);
  assert.ok(handoff);
  for (const [id, task] of [...timers]) {
    if (task.delay === 100) { timers.delete(id); task.fn(); }
  }
  assert.equal(calloutStarted, true);
  assert.equal(audioSession.type, "playback");
});

test("Play keeps the screen awake and announces Game on before starting the saved microphone session", async () => {
  const fs = require("node:fs");
  const vm = require("node:vm");
  const child = {};
  const calls = [];
  let frame, recognition, timer;
  const wakeRequests = [];
  const lock = { addEventListener() {}, async release() { this.released = true; } };
  const context = { resume() { calls.push("meter context"); return Promise.resolve(); } };
  const window = {
    navigator: { audioSession: { type: "auto" }, wakeLock: { async request(type) { wakeRequests.push(type); return lock; } } },
    AudioContext: function () { return context; },
    location: { href: "https://example.test/monster-bot.html", origin: "https://example.test" },
    ONMNickAudio: { source: () => "audio/darts/nick-boosted/game-on.m4a" },
    localStorage: { getItem: () => "1" },
    SpeechRecognition: class {
      constructor() { recognition = this; }
      start() { calls.push("mic"); this.onstart(); this.onaudiostart(); }
      abort() { calls.push("abort"); }
    }
  };
  class Audio {
    pause() {}
    play() { calls.push(this.src); return Promise.resolve(); }
  }
  const document = {
    body: { style: {}, appendChild: element => { frame = element; calls.push("mount"); } },
    createElement: () => ({ style: {}, contentWindow: child, remove() {} }),
    getElementById: () => null
  };
  vm.runInNewContext(fs.readFileSync(require.resolve("../scripts/monster-bot-launch"), "utf8"), { window, document, URL, Audio, setTimeout: fn => { timer = fn; return 1; }, clearTimeout() {} });
  const launch = window.ONMBotLaunch;
  launch.open("/dart-scorer.html?mode=bot");
  assert.equal(calls[0], "meter context");
  assert.deepEqual(calls.slice(1), ["audio/darts/nick-boosted/game-on.m4a", "mount"]);
  assert.match(frame.allow, /microphone/);
  assert.equal(launch.ready(child, true), true);
  const audio = launch.voiceAudio(child);
  assert.ok(audio);
  assert.equal(launch.voiceContext(child), context);
  assert.equal(launch.isPlaying(), true);
  assert.equal(launch.takeVoice(child), null);
  audio.onended();
  assert.equal(launch.isPlaying(), true);
  assert.equal(recognition, undefined);
  timer();
  assert.equal(launch.isPlaying(), false);
  assert.equal(calls.at(-1), "mic");
  assert.equal(window.navigator.audioSession.type, "play-and-record");
  assert.equal(launch.takeVoice(child).recognition, recognition);
  assert.equal(launch.takeVoice(child), null);
  assert.equal(calls.length, 4);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(wakeRequests, ["screen"]);
  launch.close();
  assert.equal(lock.released, true);
  assert.equal(window.navigator.audioSession.type, "auto");
});
