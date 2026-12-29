(function () {
  "use strict";

  const preferenceKey = "onm-monster-bot-voice";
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
    const entry = text.replace(prefix, "").replace(/\bfourty\b/g, "forty");
    if (correction && !entry) return { awaitingScore: true, correction };
    if (/^(?:game ?shots?|game (?:shop|shut)|check ?out)$/.test(entry)) return { gameShot: true, correction };
    if (/^(?:no score[sd]?|no points?|zero scores?|bust(?:ed|s)?|bus|bussed)$/.test(entry)) return { score: 0, correction };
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
  const signal = meter.querySelector(".botVoiceSignal");
  const preview = document.getElementById("botVoicePreview");
  const spoken = document.getElementById("botVoiceSpoken");
  const lastScore = document.getElementById("botVoiceLastScore");
  const edit = document.getElementById("botVoiceEdit");
  const launch = window.parent?.ONMBotLaunch;
  const voiceHost = launch?.voiceHost?.(window) || window;
  const Recognition = voiceHost.SpeechRecognition || voiceHost.webkitSpeechRecognition;
  const settleDelay = 1100;
  const appleMobile = /iPhone|iPad|iPod/.test(navigator.userAgent || "") ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const language = "en-GB";
  let preferLocal = false, correctionPending = false;
  if (typeof Recognition?.available === "function") {
    Promise.resolve().then(() => Recognition.available({ langs: [language], processLocally: true, quality: "command" }))
      .then(result => { preferLocal = result === "available"; }).catch(() => {});
  }
  let listening = null, checkTimer, meterAudio, enabled = false, blocked = false, startupRetries = 0;

  let pendingDisplay, sharedMeterAudio, editingWithKeypad = false;
  let micRelease = null, originalAudioSessionType;
  let pagePaused = false, lastTurnCheck = 0, recovering = false;
  function showPreview(score) {
    preview.hidden = !Number.isInteger(score);
    preview.textContent = preview.hidden ? "" : String(score);
    meter.hidden = !preview.hidden;
  }

  window.ONMMonsterVoice = {
    preferred: () => Boolean(Recognition) && prefersVoice(),
    isActive: () => enabled && !blocked,
    keypadVisitSubmitted() {
      if (editingWithKeypad) setEnabled(true);
    },
    resetVisit() {
      if (editingWithKeypad) setEnabled(true);
      stop();
      pendingDisplay = null;
      correctionPending = false;
      spoken.value = "";
      showPreview();
      queueCheck(0);
    },
    deferCallout(callback) {
      if (!micRelease || Date.now() >= micRelease.readyAt) {
        if (enabled || originalAudioSessionType !== undefined) setAudioSession("playback");
        return false;
      }
      micRelease.callback = callback;
      micRelease.schedule();
      return true;
    },
    calloutCallback() {
      const visit = pendingDisplay;
      if (!visit) return null;
      visit.queued = true;
      return () => {
        if (pendingDisplay !== visit) return;
        spoken.value = String(visit.score);
        pendingDisplay = null;
        showPreview();
      };
    }
  };

  function prefersVoice() {
    try { return window.localStorage.getItem(preferenceKey) === "1"; }
    catch { return false; }
  }

  function releaseMeter(session) {
    session.meterReleased = true;
    cancelAnimationFrame(session.frame);
    session.stream?.getTracks().forEach(track => track.stop());
    session.source?.disconnect();
    session.stream = session.source = null;
    signal.removeAttribute("d");
    meter.classList.remove("speechDetected", "hasSignal");
  }

  function setAudioSession(type) {
    if (!appleMobile) return;
    if (launch?.setVoiceAudioSession?.(window, type)) return;
    try {
      const session = navigator.audioSession;
      if (!session) return;
      originalAudioSessionType ??= session.type;
      if (session.type !== type) session.type = type;
    } catch { /* Keep the existing playback path if Safari refuses the change. */ }
  }

  function waitForMicRelease(session) {
    const release = { readyAt: Date.now() + (session.audioEnded ? 100 : 300) };
    micRelease = release;
    const finish = () => {
      if (micRelease !== release) return;
      micRelease = null;
      setAudioSession("playback");
      release.callback?.();
    };
    // Give iOS time to switch from recognition capture back to media playback.
    release.schedule = () => {
      if (!release.callback) return;
      clearTimeout(release.timer);
      release.timer = setTimeout(finish, Math.max(0, release.readyAt - Date.now()));
    };
    if (!session.audioEnded) {
      const audioEnded = () => {
        session.recognition.onaudioend = session.recognition.onend = null;
        release.readyAt = Math.min(release.readyAt, Date.now() + 100);
        release.schedule();
      };
      session.recognition.onaudioend = session.recognition.onend = audioEnded;
    }
  }

  function stop(session = listening) {
    if (!session || session !== listening) return;
    listening = null;
    meter.classList.remove("micListening");
    clearTimeout(session.timeout);
    clearTimeout(session.finalTimer);
    clearTimeout(session.audioEndTimer);
    try { session.recognition.abort(); } catch { /* The recogniser may have already closed. */ }
    releaseMeter(session);
  }

  async function startMeter(session) {
    // On iOS, a second capture session can compete with speech recognition.
    if (appleMobile) return;
    const media = voiceHost.navigator?.mediaDevices || navigator.mediaDevices;
    if (!media?.getUserMedia || !meterAudio || session.meterReleased) return;
    try {
      const audio = meterAudio;
      const stream = await media.getUserMedia({ audio: { echoCancellation: true } });
      if (session !== listening || session.meterReleased) {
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
    if (enabled && !blocked && !pagePaused && !document.hidden) checkTimer = setTimeout(checkTurn, delay);
  }

  function updateLastVisit() {
    const visit = scorer.voiceVisit();
    lastScore.textContent = visit.score ?? "—";
    edit.disabled = !visit.editable;
  }

  function retryStartup(session) {
    stop(session);
    showPreview();
    if (startupRetries++ < 2) {
      status.textContent = "Connecting to the microphone…";
      queueCheck(500);
      return;
    }
    blocked = true;
    status.textContent = recovering ? "Tap the screen to reconnect the microphone." :
      "Microphone couldn’t start. Toggle voice to retry or use the keypad.";
  }

  function checkTurn() {
    if (!enabled || blocked || pagePaused || document.hidden) return;
    const now = Date.now();
    if (listening && now - lastTurnCheck > 2500) {
      // Safari can suspend the timer without delivering a visibility event.
      recovering = true;
      stop();
      showPreview();
    }
    lastTurnCheck = now;
    updateLastVisit();
    if (!scorer.voiceReady()) {
      stop();
      status.textContent = "Mic paused · waiting for your turn…";
      queueCheck();
      return;
    }
    if (listening) {
      queueCheck();
      return;
    }

    if (pendingDisplay && !pendingDisplay.queued) {
      pendingDisplay = null;
      showPreview();
    }
    const primed = launch?.takeVoice?.(window);
    const recognition = primed?.recognition || new Recognition();
    const session = { recognition };
    listening = session;
    recognition.lang = language;
    if (!primed && preferLocal && "processLocally" in recognition) recognition.processLocally = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 3;
    recognition.onstart = () => {
      if (session === listening) status.textContent = correctionPending ? "Correction. Say the replacement score." : "Listening for your score…";
    };
    recognition.onaudiostart = () => {
      if (session !== listening) return;
      clearTimeout(session.timeout);
      meter.classList.add("micListening");
      startupRetries = 0;
      startMeter(session);
    };
    recognition.onaudioend = () => {
      if (session !== listening) return;
      session.audioEnded = true;
      meter.classList.remove("micListening");
      clearTimeout(session.audioEndTimer);
      session.audioEndTimer = setTimeout(() => submitRecognition(session.interim || session.zeroCandidate), 1000);
    };
    recognition.onspeechstart = () => {
      if (session !== listening) return;
      meter.classList.add("speechDetected");
      clearTimeout(session.finalTimer);
      session.interim = null;
      session.zeroCandidate = null;
      showPreview();
    };
    recognition.onspeechend = () => {
      if (session !== listening) return;
      releaseMeter(session);
      if (session.interim) settleInterim(350);
    };
    function settleInterim(delay) {
      clearTimeout(session.finalTimer);
      if (session.interim) session.finalTimer = setTimeout(() => submitRecognition(session.interim), delay);
    }
    function submitRecognition(entry) {
      if (session !== listening) return;
      const correction = correctionPending || Boolean(entry?.correction);
      const score = entry?.gameShot ? scorer.voiceVisit(correction).remaining : entry?.score;
      if (appleMobile && Number.isInteger(score)) waitForMicRelease(session);
      stop(session);
      if (entry?.awaitingScore) {
        correctionPending = true;
        showPreview();
        status.textContent = "Correction. Say the replacement score.";
        queueCheck(0);
        return;
      }
      showPreview(score);
      pendingDisplay = Number.isInteger(score) ? { score } : null;
      const error = entry ? scorer.voiceScore(score, correction, Boolean(entry.gameShot)) : "Score unclear. Try again.";
      if (pendingDisplay && !pendingDisplay.queued && !scorer.voiceCheckoutPending?.()) {
        if (!error) spoken.value = String(score);
        pendingDisplay = null;
        showPreview();
      } else if (!pendingDisplay) showPreview();
      if (entry) correctionPending = false;
      status.textContent = error || (correction ? `Correction: ${score}` : `Heard ${score}`);
      updateLastVisit();
      queueCheck(error ? 850 : 100);
    }
    recognition.onresult = event => {
      if (session !== listening) return;
      const result = event.results[event.resultIndex];
      const entry = parseScore(result[0].transcript) ||
        Array.from(result).slice(1).map(item => parseScore(item.transcript))
          .find(command => command && !command.awaitingScore && (result.isFinal || command.score === 0));
      const correction = correctionPending || Boolean(entry?.correction);
      const score = entry?.gameShot ? scorer.voiceVisit(correction).remaining : entry?.score;
      if (result.isFinal) {
        submitRecognition(entry || session.zeroCandidate);
        return;
      }
      if (entry) session.zeroCandidate = entry.score === 0 ? entry : null;
      session.interim = Number.isInteger(score) && !entry.gameShot ? entry : null;
      settleInterim(settleDelay);
      showPreview(score);
      if (session.preloadedScore !== score && Number.isInteger(score)) {
        session.preloadedScore = score;
        scorer.preloadVoiceScore?.(score, Boolean(entry.gameShot));
      }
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
      showPreview();
      if (event.error === "no-speech" || event.error === "aborted") {
        queueCheck(300);
        return;
      }
      blocked = true;
      status.textContent = recovering ? "Tap the screen to reconnect the microphone." :
        "Voice input is unavailable. Switch to the keypad, or toggle voice to retry.";
    };
    recognition.onend = () => {
      if (session !== listening) return;
      if (session.interim) {
        submitRecognition(session.interim);
        return;
      }
      stop(session);
      showPreview();
      queueCheck(300);
    };

    try {
      status.textContent = "Starting microphone…";
      session.timeout = setTimeout(() => retryStartup(session), 5000);
      if (primed) {
        if (primed.started) recognition.onstart();
        if (primed.capturing) recognition.onaudiostart();
      } else {
        setAudioSession("play-and-record");
        recognition.start();
      }
      queueCheck();
    } catch {
      retryStartup(session);
    }
  }

  toggle.hidden = false;
  toggle.closest(".scoreEntry").classList.add("botVoiceAvailable");
  edit.addEventListener("click", () => {
    if (!scorer.voiceVisit().editable) return;
    setEnabled(false);
    editingWithKeypad = true;
    scorer.undo();
    document.getElementById("scoreInput").focus({ preventScroll: true });
  });
  function setEnabled(value) {
    editingWithKeypad = false;
    enabled = value;
    pendingDisplay = null;
    showPreview();
    correctionPending = false;
    blocked = !Recognition;
    startupRetries = 0;
    recovering = false;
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
      setAudioSession("playback");
      if (!sharedMeterAudio) meterAudio?.suspend().catch(() => {});
    } else if (blocked) status.textContent = "Speech recognition is unavailable in this browser. Use the keypad.";
    else {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      try {
        sharedMeterAudio = launch?.voiceContext?.(window);
        meterAudio ||= sharedMeterAudio || (AudioContext ? new AudioContext() : null);
        meterAudio?.resume().catch(() => {});
      } catch { /* Speech recognition works without the visual meter. */ }
      checkTurn();
    }
  }
  toggle.addEventListener("click", () => {
    const camera = window.ONMMonsterCamera;
    if (camera?.isActive()) {
      camera.disable();
      setEnabled(false);
    } else if (enabled && camera?.available()) {
      setEnabled(false);
      camera.enable();
      toggle.setAttribute("aria-label", "Use keypad");
      toggle.setAttribute("title", "Camera scoring · switch to keypad");
      toggle.setAttribute("aria-pressed", "true");
    } else {
      setEnabled(!enabled);
      if (enabled && camera?.available()) {
        toggle.setAttribute("aria-label", "Use camera scoring");
        toggle.setAttribute("title", "Voice scoring · switch to camera");
      }
    }
    try { window.localStorage.setItem(preferenceKey, enabled ? "1" : "0"); } catch {}
  });
  if (window.ONMMonsterVoice.preferred()) setEnabled(true);
  window.addEventListener("pointerdown", () => {
    if (!enabled) return;
    meterAudio?.resume().catch(() => {});
    if (recovering && blocked && Recognition) {
      blocked = false;
      startupRetries = 0;
      recovering = false;
      checkTurn();
    }
  });

  function pauseVoice() {
    pagePaused = true;
    clearTimeout(checkTimer);
    stop();
    if (!pendingDisplay) showPreview();
    if (enabled) status.textContent = "Mic paused";
  }

  function resumeVoice() {
    if (!pagePaused || document.hidden) return;
    pagePaused = false;
    if (!enabled || !Recognition) return;
    recovering = true;
    blocked = false;
    startupRetries = 0;
    status.textContent = "Reconnecting the microphone…";
    meterAudio?.resume().catch(() => {});
    queueCheck(150);
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pauseVoice();
    else resumeVoice();
  });
  window.addEventListener("pagehide", () => {
    pauseVoice();
    if (originalAudioSessionType !== undefined) {
      setAudioSession(originalAudioSessionType);
      originalAudioSessionType = undefined;
    }
    if (!sharedMeterAudio) meterAudio?.suspend().catch(() => {});
  });
  window.addEventListener("pageshow", resumeVoice);
})();
