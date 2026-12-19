const test = require("node:test");
const assert = require("node:assert/strict");
const { parseScore, canFinishEarly } = require("../scripts/monster-bot-voice");

test("voice input accepts spoken darts totals and correction commands", () => {
  for (const [speech, score, correction] of [
    ["45", 45, false], ["forty-five", 45, false], ["Correction, forty six.", 46, true],
    ["correction 46", 46, true], ["one hundred and eighty", 180, false],
    ["one hundred forty", 140, false], ["nought", 0, false],
    ["No score.", 0, false], ["Bust", 0, false], ["No scores", 0, false], ["Bussed", 0, false], ["Correction: fifty-seven", 57, true]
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
  let ready = true, nextId = 0;
  const classList = { add() {}, toggle() {} };
  const element = id => {
    if (!elements.has(id)) elements.set(id, {
      hidden: true, classList: { add() {}, remove() {}, toggle() {} }, querySelector: () => ({ setAttribute() {}, removeAttribute() {} }), style: { setProperty() {} }, setAttribute() {}, closest: () => ({ classList }),
      addEventListener(_event, handler) { this.click = handler; }
    });
    return elements.get(id);
  };
  const window = {
    addEventListener() {},
    SpeechRecognition: class {
      start() { sessions.push(this); this.onstart(); this.onaudiostart(); }
      abort() { this.aborted = true; }
      stop() { this.stopped = true; }
    },
    ONMMonsterScorer: {
      voiceReady: () => ready,
      voiceVisit: () => ({ score: visits.at(-1)?.[0], remaining: 40, editable: ready && visits.length > 0 }),
      voiceScore(score, correction, gameShot) { visits.push(gameShot ? [score, correction, gameShot] : [score, correction]); ready = false; }
    }
  };
  vm.runInNewContext(fs.readFileSync(require.resolve("../scripts/monster-bot-voice"), "utf8"), {
    window, navigator: {}, document: { body: { classList }, getElementById: element, addEventListener() {} },
    cancelAnimationFrame() {},
    setTimeout(fn) { timers.set(++nextId, fn); return nextId; },
    clearTimeout(id) { timers.delete(id); }
  });
  const next = () => {
    const [id, fn] = timers.entries().next().value;
    timers.delete(id);
    fn();
  };

  element("botVoiceToggle").click();
  assert.equal(sessions.length, 1);
  sessions[0].onerror({ error: "audio-capture" });
  assert.equal(sessions[0].aborted, true);
  next();
  assert.equal(sessions.length, 2);
  const interim = [{ transcript: "40" }];
  sessions[1].onresult({ resultIndex: 0, results: [interim] });
  assert.equal(element("botVoiceSpoken").value, "40");
  assert.equal(visits.length, 0);
  sessions[1].onspeechend();
  assert.equal(sessions[1].stopped, true);
  const final = Object.assign([{ transcript: "45" }], { isFinal: true });
  sessions[1].onresult({ resultIndex: 0, results: [final] });
  assert.equal(element("botVoiceSpoken").value, "45");
  assert.deepEqual(visits, [[45, false]]);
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
});

test("a stable recognised command can finish after a short quiet gap", () => {
  const gap = { candidateAt: 1000, lastLoudAt: 1050 };
  assert.equal(canFinishEarly(parseScore("45"), gap, 1349), false);
  assert.equal(canFinishEarly(parseScore("45"), gap, 1350), true);
  assert.equal(canFinishEarly(parseScore("game shot"), gap, 1350), true);
  assert.equal(canFinishEarly(parseScore("forty"), gap, 1350), false);
  assert.equal(canFinishEarly(parseScore("forty"), gap, 1530), true);
  assert.equal(canFinishEarly(parseScore("correction"), gap, 2000), false);
  assert.equal(canFinishEarly(parseScore("45"), { candidateAt: 1000 }, 2000), false);
});
