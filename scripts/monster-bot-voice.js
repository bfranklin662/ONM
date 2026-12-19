(function () {
  "use strict";

  const smallNumbers = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine",
    "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
  const tens = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
  const spokenScores = new Map([["nil", 0], ["nought", 0]]);
  for (let score = 0; score < 100; score++) {
    const name = smallNumbers[score] || tens[Math.floor(score / 10)] + (score % 10 ? " " + smallNumbers[score % 10] : "");
    spokenScores.set(name, score);
    if (score && score <= 80) {
      spokenScores.set("one hundred " + name, 100 + score);
      spokenScores.set("one hundred and " + name, 100 + score);
      spokenScores.set("a hundred " + name, 100 + score);
      spokenScores.set("a hundred and " + name, 100 + score);
    }
  }
  spokenScores.set("one hundred", 100);
  spokenScores.set("a hundred", 100);
  spokenScores.set("hundred", 100);
  spokenScores.set("ton", 100);

  function parseScore(transcript) {
    const text = transcript.toLowerCase().replace(/[.,!?]/g, " ").replace(/-/g, " ").trim().replace(/\s+/g, " ");
    const correction = /^correction(?: |$)/.test(text);
    const entry = text.replace(/^correction\s*/, "");
    const score = /^\d{1,3}$/.test(entry) ? Number(entry) : spokenScores.get(entry);
    return Number.isInteger(score) && score >= 0 && score <= 180 ? { score, correction } : null;
  }

  if (typeof module === "object" && module.exports) {
    module.exports = { parseScore };
    return;
  }
  const scorer = window.ONMMonsterScorer;
  if (!scorer) return;

  const toggle = document.getElementById("botVoiceToggle");
  const panel = document.getElementById("botVoicePanel");
  const status = document.getElementById("botVoiceStatus");
  const meter = document.getElementById("botVoiceMeter");
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  let listening = null, checkTimer, meterAudio, enabled = false, blocked = false;

  function releaseMeter(session) {
    cancelAnimationFrame(session.frame);
    session.stream?.getTracks().forEach(track => track.stop());
    session.source?.disconnect();
    meter.style.setProperty("--voice-level", "0");
  }

  function stop(session = listening) {
    if (!session || session !== listening) return;
    listening = null;
    clearTimeout(session.timeout);
    session.recognition.abort();
    releaseMeter(session);
  }

  async function startMeter(session) {
    if (!navigator.mediaDevices?.getUserMedia || !meterAudio) return;
    try {
      const audio = meterAudio;
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (session !== listening) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      session.stream = stream;
      const analyser = audio.createAnalyser();
      analyser.fftSize = 512;
      session.source = audio.createMediaStreamSource(stream);
      session.source.connect(analyser);
      const samples = new Uint8Array(analyser.fftSize);
      const draw = () => {
        analyser.getByteTimeDomainData(samples);
        const rms = Math.sqrt(samples.reduce((sum, value) => sum + ((value - 128) / 128) ** 2, 0) / samples.length);
        meter.style.setProperty("--voice-level", String(Math.min(1, rms * 5)));
        session.frame = requestAnimationFrame(draw);
      };
      draw();
    } catch {
      if (session === listening) releaseMeter(session);
    }
  }

  function queueCheck(delay = 200) {
    clearTimeout(checkTimer);
    if (enabled && !blocked && !document.hidden) checkTimer = setTimeout(checkTurn, delay);
  }

  function checkTurn() {
    if (!enabled || blocked || document.hidden) return;
    if (!scorer.voiceReady()) {
      stop();
      status.textContent = "Waiting for your turn…";
      queueCheck();
      return;
    }
    if (listening) {
      queueCheck();
      return;
    }

    const recognition = new Recognition();
    const session = { recognition };
    listening = session;
    recognition.lang = "en-GB";
    recognition.interimResults = false;
    recognition.onstart = () => {
      if (session === listening) status.textContent = "Listening for your score…";
    };
    recognition.onresult = event => {
      if (session !== listening) return;
      const entry = parseScore(event.results[event.resultIndex][0].transcript);
      stop(session);
      const error = entry ? scorer.voiceScore(entry.score, entry.correction) : "Score unclear. Try again.";
      status.textContent = error || (entry.correction ? `Correction: ${entry.score}` : `Heard ${entry.score}`);
      queueCheck(error ? 1200 : 200);
    };
    recognition.onerror = event => {
      if (session !== listening) return;
      stop(session);
      if (event.error === "no-speech" || event.error === "aborted") {
        queueCheck(300);
        return;
      }
      blocked = true;
      status.textContent = "Voice input is unavailable. Switch to the keypad, or toggle voice to retry.";
    };
    recognition.onend = () => {
      if (session !== listening) return;
      stop(session);
      queueCheck(300);
    };

    try {
      recognition.start();
      status.textContent = "Starting microphone…";
      startMeter(session);
      queueCheck();
    } catch {
      stop(session);
      blocked = true;
      status.textContent = "Voice input couldn’t start. Switch to the keypad, or toggle voice to retry.";
    }
  }

  toggle.hidden = false;
  toggle.closest(".scoreEntry").classList.add("botVoiceAvailable");
  toggle.addEventListener("click", () => {
    enabled = !enabled;
    blocked = !Recognition;
    panel.hidden = !enabled;
    document.body.classList.toggle("botVoiceActive", enabled);
    toggle.setAttribute("aria-label", enabled ? "Use keypad" : "Use voice scoring");
    toggle.setAttribute("title", enabled ? "Use keypad" : "Use voice scoring");
    toggle.setAttribute("aria-pressed", String(enabled));
    clearTimeout(checkTimer);
    if (!enabled) {
      stop();
      meterAudio?.suspend().catch(() => {});
    } else if (blocked) status.textContent = "Speech recognition is unavailable in this browser. Use the keypad.";
    else {
      if (window.AudioContext) {
        try {
          meterAudio ||= new window.AudioContext();
          meterAudio.resume().catch(() => {});
        } catch { /* Speech recognition works without the visual meter. */ }
      }
      checkTurn();
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop();
    queueCheck();
  });
  window.addEventListener("pagehide", () => {
    clearTimeout(checkTimer);
    stop();
    meterAudio?.suspend().catch(() => {});
  });
  window.addEventListener("pageshow", () => {
    if (enabled) meterAudio?.resume().catch(() => {});
    queueCheck();
  });
})();
