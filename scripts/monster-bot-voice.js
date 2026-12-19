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
  const speak = document.getElementById("botVoiceListen");
  const status = document.getElementById("botVoiceStatus");
  const meter = document.getElementById("botVoiceMeter");
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const hint = "Say a score, or say “correction 46” to change your last visit.";
  let listening = null;

  function releaseMeter(session) {
    cancelAnimationFrame(session.frame);
    session.stream?.getTracks().forEach(track => track.stop());
    if (session.audio) session.audio.close().catch(() => {});
    meter.style.setProperty("--voice-level", "0");
  }

  function stop(session = listening) {
    if (!session || session !== listening) return;
    listening = null;
    clearTimeout(session.timeout);
    session.recognition.abort();
    releaseMeter(session);
    speak.textContent = "🎙 Speak score";
    speak.setAttribute("aria-pressed", "false");
  }

  async function startMeter(session) {
    if (!navigator.mediaDevices?.getUserMedia || !window.AudioContext) return;
    try {
      const audio = session.audio = new window.AudioContext();
      audio.resume().catch(() => {});
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (session !== listening) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      session.stream = stream;
      const analyser = audio.createAnalyser();
      analyser.fftSize = 512;
      audio.createMediaStreamSource(stream).connect(analyser);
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

  toggle.hidden = false;
  toggle.addEventListener("click", () => {
    const enabled = panel.hidden;
    stop();
    panel.hidden = !enabled;
    document.body.classList.toggle("botVoiceActive", enabled);
    toggle.textContent = enabled ? "Use keypad" : "Voice";
    toggle.setAttribute("aria-pressed", String(enabled));
    status.textContent = Recognition ? hint : "Speech recognition is unavailable in this browser. Switch back to the keypad.";
    speak.disabled = !Recognition;
    if (enabled && Recognition) speak.focus();
  });

  speak.addEventListener("click", () => {
    if (listening) {
      stop();
      status.textContent = hint;
      return;
    }
    if (!scorer.voiceReady()) {
      status.textContent = "Wait until it’s your turn and the score callout has finished.";
      return;
    }
    const recognition = new Recognition();
    const session = { recognition };
    listening = session;
    recognition.lang = "en-GB";
    recognition.interimResults = false;
    recognition.onresult = event => {
      if (session !== listening) return;
      const entry = parseScore(event.results[event.resultIndex][0].transcript);
      stop(session);
      status.textContent = !entry ? "I didn’t catch a score. Try again or use the keypad."
        : scorer.voiceScore(entry.score, entry.correction) || (entry.correction ? `Correction: ${entry.score}` : `Heard ${entry.score}`);
    };
    recognition.onerror = event => {
      if (session !== listening) return;
      stop(session);
      status.textContent = ["not-allowed", "service-not-allowed"].includes(event.error)
        ? "Microphone access is unavailable. You can still use the keypad."
        : "I couldn’t hear a score. Try again or use the keypad.";
    };
    recognition.onend = () => {
      if (session !== listening) return;
      stop(session);
      status.textContent = "No score heard. Tap to try again.";
    };
    try {
      recognition.start();
      speak.textContent = "Stop listening";
      speak.setAttribute("aria-pressed", "true");
      status.textContent = "Listening…";
      session.timeout = setTimeout(() => {
        stop(session);
        status.textContent = "No score heard. Tap to try again.";
      }, 8000);
      startMeter(session);
    } catch {
      stop(session);
      status.textContent = "Voice input couldn’t start. Try again or use the keypad.";
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop();
  });
  window.addEventListener("pagehide", () => stop());
})();
