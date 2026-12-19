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
    const text = transcript.toLowerCase().replace(/[.,!?:;]/g, " ").replace(/-/g, " ").trim().replace(/\s+/g, " ");
    const prefix = /^(?:correction|correct)(?: to)?(?: |$)/;
    const correction = prefix.test(text);
    const entry = text.replace(prefix, "");
    if (correction && !entry) return { awaitingScore: true, correction };
    if (/^(?:game ?shots?|game (?:shop|shut)|check ?out)$/.test(entry)) return { gameShot: true, correction };
    if (/^(?:no scores?|bust(?:ed|s)?|bus|bussed)$/.test(entry)) return { score: 0, correction };
    const score = /^\d{1,3}$/.test(entry) ? Number(entry) : spokenScores.get(entry);
    return Number.isInteger(score) && score >= 0 && score <= 180 ? { score, correction } : null;
  }

  function canFinishEarly(entry, { candidateAt, lastLoudAt }, now) {
    if (!entry || entry.awaitingScore || lastLoudAt === undefined) return false;
    // A single digit or round number may still be the start of a longer score.
    const canContinue = !entry.gameShot && entry.score > 0 && (entry.score < 10 || entry.score % 10 === 0);
    return now - Math.max(candidateAt, lastLoudAt) >= (canContinue ? 480 : 300);
  }

  if (typeof module === "object" && module.exports) {
    module.exports = { parseScore, canFinishEarly };
    return;
  }
  const scorer = window.ONMMonsterScorer;
  if (!scorer) return;

  const toggle = document.getElementById("botVoiceToggle");
  const panel = document.getElementById("botVoicePanel");
  const status = document.getElementById("botVoiceStatus");
  const meter = document.getElementById("botVoiceMeter");
  const signal = meter.querySelector(".botVoiceSignal");
  const spoken = document.getElementById("botVoiceSpoken");
  const lastScore = document.getElementById("botVoiceLastScore");
  const edit = document.getElementById("botVoiceEdit");
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const language = "en-GB";
  let preferLocal = false, correctionPending = false;
  if (typeof Recognition?.available === "function") {
    Promise.resolve().then(() => Recognition.available({ langs: [language], processLocally: true, quality: "command" }))
      .then(result => { preferLocal = result === "available"; }).catch(() => {});
  }
  let listening = null, checkTimer, meterAudio, enabled = false, blocked = false, startupRetries = 0;

  function releaseMeter(session) {
    cancelAnimationFrame(session.frame);
    session.stream?.getTracks().forEach(track => track.stop());
    session.source?.disconnect();
    signal.removeAttribute("d");
    meter.classList.remove("speechDetected", "hasSignal");
  }

  function stop(session = listening) {
    if (!session || session !== listening) return;
    listening = null;
    clearTimeout(session.timeout);
    session.recognition.abort();
    releaseMeter(session);
  }

  function requestFinal(session) {
    if (session !== listening || session.finalRequested) return;
    session.finalRequested = true;
    try { session.recognition.stop(); } catch { /* Recognition may already be finishing. */ }
  }

  async function startMeter(session) {
    if (!navigator.mediaDevices?.getUserMedia || !meterAudio) return;
    try {
      const audio = meterAudio;
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true } });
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
        const now = Date.now();
        const energy = samples.reduce((sum, value) => sum + ((value - 128) / 128) ** 2, 0) / samples.length;
        if (energy >= .018 ** 2) session.lastLoudAt = now;
        else if (canFinishEarly(session.candidate, session, now)) requestFinal(session);
        if (session !== listening) return;
        const barCount = 51;
        const peaks = Array.from({ length: barCount }, (_, i) => {
          const start = Math.floor(i * samples.length / barCount);
          const end = Math.floor((i + 1) * samples.length / barCount);
          const peak = samples.subarray(start, end).reduce((max, value) => Math.max(max, Math.abs(value - 128)), 0);
          return Math.min(37, peak * 1.8) * (.48 + .52 * Math.sin(i / (barCount - 1) * Math.PI));
        });
        const bars = peaks.map((peak, i) => {
          const height = Math.max(1, peak);
          return `M${(2 + i * 356 / (barCount - 1)).toFixed(1)} ${(40 - height).toFixed(1)}v${(2 * height).toFixed(1)}`;
        });
        signal.setAttribute("d", bars.join(""));
        meter.classList.toggle("hasSignal", peaks.some(peak => peak > 2));
        session.frame = requestAnimationFrame(draw);
      };
      draw();
    } catch {
      if (session === listening) {
        session.stream?.getTracks().forEach(track => track.stop());
        session.source?.disconnect();
      }
    }
  }

  function queueCheck(delay = 200) {
    clearTimeout(checkTimer);
    if (enabled && !blocked && !document.hidden) checkTimer = setTimeout(checkTurn, delay);
  }

  function updateLastVisit() {
    const visit = scorer.voiceVisit();
    lastScore.textContent = visit.score ?? "—";
    edit.disabled = !visit.editable;
  }

  function retryStartup(session) {
    stop(session);
    if (startupRetries++ < 2) {
      status.textContent = "Connecting to the microphone…";
      queueCheck(500);
      return;
    }
    blocked = true;
    status.textContent = "Microphone couldn’t start. Toggle voice to retry or use the keypad.";
  }

  function checkTurn() {
    if (!enabled || blocked || document.hidden) return;
    updateLastVisit();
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
    recognition.lang = language;
    if (preferLocal && "processLocally" in recognition) recognition.processLocally = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 3;
    recognition.onstart = () => {
      if (session === listening) status.textContent = correctionPending ? "Correction. Say the replacement score." : "Listening for your score…";
    };
    recognition.onaudiostart = () => {
      if (session !== listening) return;
      clearTimeout(session.timeout);
      startupRetries = 0;
      startMeter(session);
    };
    recognition.onsoundstart = () => {
      if (session === listening) meter.classList.add("speechDetected");
    };
    recognition.onsoundend = () => {
      if (session === listening) meter.classList.remove("speechDetected");
    };
    recognition.onspeechend = () => requestFinal(session);
    recognition.onresult = event => {
      if (session !== listening) return;
      const result = event.results[event.resultIndex];
      const entry = parseScore(result[0].transcript) ||
        (result.isFinal ? Array.from(result).slice(1).map(item => parseScore(item.transcript))
          .find(command => command && !command.correction && (command.gameShot || command.score === 0)) : null);
      const correction = correctionPending || Boolean(entry?.correction);
      const score = entry?.gameShot ? scorer.voiceVisit(correction).remaining : entry?.score;
      if (!result.isFinal) {
        const transcript = result[0].transcript.trim();
        if (session.transcript !== transcript) {
          session.transcript = transcript;
          session.candidate = entry;
          session.candidateAt = Date.now();
        }
        if (Number.isInteger(score)) spoken.value = String(score);
        return;
      }
      stop(session);
      if (entry?.awaitingScore) {
        correctionPending = true;
        status.textContent = "Correction. Say the replacement score.";
        queueCheck(0);
        return;
      }
      const error = entry ? scorer.voiceScore(score, correction, Boolean(entry.gameShot)) : "Score unclear. Try again.";
      if (entry) correctionPending = false;
      status.textContent = error || (correction ? `Correction: ${score}` : `Heard ${score}`);
      spoken.value = entry && !error ? String(score) : String(scorer.voiceVisit().score ?? "");
      updateLastVisit();
      queueCheck(error ? 850 : 100);
    };
    recognition.onerror = event => {
      if (session !== listening) return;
      if (recognition.processLocally && ["language-not-supported", "service-not-allowed"].includes(event.error)) {
        preferLocal = false;
        stop(session);
        queueCheck(0);
        return;
      }
      if (event.error === "audio-capture" || event.error === "network") {
        retryStartup(session);
        return;
      }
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
      spoken.value = String(scorer.voiceVisit().score ?? "");
      queueCheck(300);
    };

    try {
      status.textContent = "Starting microphone…";
      session.timeout = setTimeout(() => retryStartup(session), 5000);
      recognition.start();
      queueCheck();
    } catch {
      retryStartup(session);
    }
  }

  toggle.hidden = false;
  toggle.closest(".scoreEntry").classList.add("botVoiceAvailable");
  edit.addEventListener("click", () => {
    if (!scorer.voiceVisit().editable) return;
    toggle.click();
    scorer.undo();
    document.getElementById("scoreInput").focus();
  });
  toggle.addEventListener("click", () => {
    enabled = !enabled;
    correctionPending = false;
    blocked = !Recognition;
    startupRetries = 0;
    panel.hidden = !enabled;
    spoken.hidden = !enabled;
    edit.hidden = !enabled;
    if (enabled) spoken.value = String(scorer.voiceVisit().score ?? "");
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
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) {
        try {
          meterAudio ||= new AudioContext();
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
