const test = require("node:test");
const assert = require("node:assert/strict");
const { parseScore } = require("../scripts/monster-bot-voice");

test("voice input accepts spoken darts totals and correction commands", () => {
  for (const [speech, score, correction] of [
    ["45", 45, false], ["forty-five", 45, false], ["Correction, forty six.", 46, true],
    ["correction 46", 46, true], ["one hundred and eighty", 180, false],
    ["one hundred forty", 140, false], ["nought", 0, false]
  ]) assert.deepEqual(parseScore(speech), { score, correction });
  for (const speech of ["correction", "say 45", "45 or 46", "181", "one hundred and ninety"]) {
    assert.equal(parseScore(speech), null);
  }
});
