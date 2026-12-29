(() => {
  "use strict";

  const wedges = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
  const boardAnchors = [[0, -1], [1, 0], [0, 1], [-1, 0]];

  function calibrate(points) {
    if (points.length !== 4) return null;
    const winding = points.map(([x, y], i) => {
      const [nextX, nextY] = points[(i + 1) % 4];
      const [lastX, lastY] = points[(i + 2) % 4];
      return (nextX - x) * (lastY - nextY) - (nextY - y) * (lastX - nextX);
    });
    if (winding.some(area => area < 100)) return null;

    // Solve the image-to-board perspective transform from the four outer doubles.
    const matrix = points.flatMap(([x, y], i) => {
      const [u, v] = boardAnchors[i];
      return [[x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]];
    });
    for (let column = 0; column < 8; column++) {
      let pivot = column;
      for (let row = column + 1; row < 8; row++) {
        if (Math.abs(matrix[row][column]) > Math.abs(matrix[pivot][column])) pivot = row;
      }
      if (Math.abs(matrix[pivot][column]) < 1e-8) return null;
      [matrix[column], matrix[pivot]] = [matrix[pivot], matrix[column]];
      const scale = matrix[column][column];
      matrix[column] = matrix[column].map(value => value / scale);
      for (let row = 0; row < 8; row++) {
        if (row === column) continue;
        const factor = matrix[row][column];
        matrix[row] = matrix[row].map((value, k) => value - factor * matrix[column][k]);
      }
    }
    const [a, b, c, d, e, f, g, h] = matrix.map(row => row[8]);
    return (x, y) => {
      const denominator = g * x + h * y + 1;
      return [(a * x + b * y + c) / denominator, (d * x + e * y + f) / denominator];
    };
  }

  function scorePoint(x, y) {
    const radius = Math.hypot(x, y) * 170;
    if (!Number.isFinite(radius) || radius > 170) return { value: 0, label: "Miss" };
    if (radius <= 6.35) return { value: 50, label: "Bull" };
    if (radius <= 15.9) return { value: 25, label: "25" };
    const angle = Math.atan2(x, -y);
    const segment = wedges[(Math.round(angle / (Math.PI / 10)) + 20) % 20];
    const multiplier = radius >= 162 ? 2 : radius >= 99 && radius <= 107 ? 3 : 1;
    return { value: segment * multiplier, label: (multiplier === 2 ? "D" : multiplier === 3 ? "T" : "") + segment };
  }

  function analyseBoard(data, width, height) {
    const green = [];
    for (let y = 3; y < height - 3; y++) {
      for (let x = 3; x < width - 3; x++) {
        const i = (y * width + x) * 4, r = data[i], g = data[i + 1], b = data[i + 2];
        if (g >= 38 && g > Math.max(r * 1.18, b * 1.12)) green.push([x, y]);
      }
    }
    if (green.length < width * height * .002) return null;
    const bound = axis => {
      const values = green.map(point => point[axis]).sort((a, b) => a - b);
      return [values[Math.floor(values.length * .002)], values[Math.floor(values.length * .998)]];
    };
    const [left, right] = bound(0), [top, bottom] = bound(1);
    const cx = (left + right) / 2, cy = (top + bottom) / 2;
    const rx = (right - left) * .505, ry = (bottom - top) * .505;
    if (Math.min(rx, ry) < Math.min(width, height) * .16 || rx / ry < .5 || rx / ry > 2 ||
        cx - rx < 4 || cx + rx > width - 4 || cy - ry < 4 || cy + ry > height - 4) return null;
    const sectors = new Set();
    let inner = 0, outer = 0;
    for (const [x, y] of green) {
      const nx = (x - cx) / rx, ny = (y - cy) / ry, radius = Math.hypot(nx, ny);
      if (radius > .9 && radius < 1.075) {
        sectors.add(Math.floor(Math.atan2(ny, nx) * 10 / Math.PI));
        outer++;
      }
      if (radius > .53 && radius < .69) inner++;
    }
    if (sectors.size < 8 || outer < green.length * .2 || inner < outer * .17) return null;
    return [[cx, cy - ry], [cx + rx, cy], [cx, cy + ry], [cx - rx, cy]];
  }

  function exposureShift(before, after, mask) {
    const samples = [];
    for (let i = 0; i < mask.length; i += 53) {
      const pixel = mask[i];
      samples.push(after[pixel] - before[pixel]);
    }
    samples.sort((a, b) => a - b);
    return samples[Math.floor(samples.length / 2)] || 0;
  }

  function findDart(before, after, mask, width, previous = after, afterImpact = false) {
    const offset = exposureShift(before, after, mask);
    const previousOffset = exposureShift(before, previous, mask);
    const changed = new Set(), strong = new Set();
    for (const i of mask) {
      const light = Math.min(Math.abs(after[i] - before[i] - offset),
        Math.abs(previous[i] - before[i] - previousOffset));
      const colour = before.colour && after.colour && previous.colour
        ? Math.min(Math.abs(after.colour[i] - before.colour[i]), Math.abs(previous.colour[i] - before.colour[i]))
        : 0;
      if (light >= 6 || colour >= 6) changed.add(i);
      if (light >= (afterImpact ? 11 : 17) || colour >= (afterImpact ? 10 : 15)) strong.add(i);
    }
    if (strong.size < 8 || strong.size > mask.length * .045) return null;

    // Grow strong changes into the fainter shaft and tip, without joining isolated noise.
    const groups = [], maxGroup = Math.max(100, mask.length * .024);
    while (strong.size) {
      const first = strong.values().next().value;
      const group = [first];
      changed.delete(first);
      strong.delete(first);
      for (let index = 0; index < group.length; index++) {
        const pixel = group[index], x = pixel % width;
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            if (x + dx < 0 || x + dx >= width) continue;
            const neighbour = pixel + dy * width + dx;
            if (changed.delete(neighbour)) {
              strong.delete(neighbour);
              group.push(neighbour);
            }
          }
        }
      }
      if (group.length >= 14 && group.length <= maxGroup) groups.push(group);
    }
    groups.sort((a, b) => b.length - a.length);
    for (const group of groups.slice(0, 4)) {
      const dart = describeDart(group.map(pixel => [pixel % width, Math.floor(pixel / width)]));
      if (dart) return dart;
    }
    return null;
  }

  function isImpact(peak, rms, background) {
    return peak >= Math.max(.035, 5 * background) &&
      rms >= Math.max(.004, 2 * background) && peak >= 2.5 * rms;
  }

  function describeDart(changed) {
    const [sumX, sumY] = changed.reduce(([x, y], point) => [x + point[0], y + point[1]], [0, 0]);
    const mx = sumX / changed.length, my = sumY / changed.length;
    let xx = 0, yy = 0, xy = 0;
    for (const [x, y] of changed) {
      xx += (x - mx) ** 2;
      yy += (y - my) ** 2;
      xy += (x - mx) * (y - my);
    }
    const spread = Math.hypot(xx - yy, 2 * xy);
    if (spread < .65 * (xx + yy)) return null;
    const angle = Math.atan2(2 * xy, xx - yy) / 2;
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const projected = changed.map(([x, y]) => ({
      axis: (x - mx) * dx + (y - my) * dy,
      across: (y - my) * dx - (x - mx) * dy
    })).sort((a, b) => a.axis - b.axis);
    const location = fraction => projected[Math.round((projected.length - 1) * fraction)].axis;
    const low = location(.004), high = location(.996), length = high - low;
    if (length < 8) return null;
    const left = projected.filter(point => point.axis <= low + length * .3);
    const right = projected.filter(point => point.axis >= high - length * .3);
    if (left.length < 4 || right.length < 4) return { centre: [mx, my], tip: null };
    const widthOf = end => {
      const spread = end.map(point => point.across).sort((a, b) => a - b);
      return spread[Math.floor(spread.length * .9)] - spread[Math.floor(spread.length * .1)];
    };
    const leftWidth = widthOf(left), rightWidth = widthOf(right);
    // The wider end contains the flights. Leave ambiguous throws for manual review.
    if (Math.abs(leftWidth - rightWidth) < 1.4 ||
        Math.max(leftWidth, rightWidth) < 1.4 * Math.min(leftWidth, rightWidth)) return { centre: [mx, my], tip: null };
    const tipAtRight = leftWidth > rightWidth;
    const tipGroup = tipAtRight ? right : left;
    const lateral = tipGroup.reduce((sum, point) => sum + point.across, 0) / tipGroup.length;
    const offset = tipAtRight ? high : low;
    return { centre: [mx, my], tip: [mx + dx * offset - dy * lateral, my + dy * offset + dx * lateral] };
  }

  if (typeof module === "object" && module.exports) {
    module.exports = { analyseBoard, calibrate, scorePoint, findDart, isImpact };
    return;
  }

  const scorer = window.ONMMonsterScorer;
  if (!scorer || new URLSearchParams(location.search).get("casual") !== "1") return;
  const $ = id => document.getElementById(id);
  const panel = $("botCameraPanel"), video = $("botCameraVideo"), canvas = $("botCameraCanvas");
  const context = canvas.getContext("2d", { willReadFrequently: true });
  const status = $("botCameraStatus"), total = $("botCameraTotal");
  const setup = $("botCameraSetup"), miss = $("botCameraMiss");
  const cameraToggle = $("botCameraToggle");
  const impactButton = $("botCameraImpact");
  const settings = $("botCameraSettings"), settingsToggle = $("botCameraSettingsToggle");
  const preview = $("botCameraPreview"), readout = $("botCameraReadout");
  let active = false, stream, timer, request = 0, transform, mask, dartMask, emptyBoard, baseline, candidate, previousFrame;
  let points = [], hits = [], stableFrames = 0, awaitingClear = false, submissionFailed = false;
  let unclearDart = null;

  const Audio = window.AudioContext || window.webkitAudioContext;
  const detection = $("botCameraDetection");
  const impactStatus = $("botCameraImpactStatus");
  let impactPreferred = true, impactHeard = false, impactReadyAt = Infinity;
  let impactStream, impactContext, impactLoop, impactRequest = 0, impactUntil = 0;

  function stopImpact() {
    impactRequest++;
    if (impactLoop != null) cancelAnimationFrame(impactLoop);
    impactLoop = null;
    impactStream?.getTracks().forEach(track => track.stop());
    impactContext?.close().catch(() => {});
    impactStream = impactContext = null;
    impactUntil = 0;
    impactStatus.textContent = "";
    impactButton.disabled = false;
    impactButton.textContent = "Enable impact detection";
    impactButton.setAttribute("aria-pressed", "false");
  }

  function prepareAudio() {
    if (!Audio) return;
    impactContext = new Audio();
    impactContext.resume().catch(() => {});
  }

  function startImpact(tracks) {
    if (!tracks.length || !impactContext) {
      stopImpact();
      impactStatus.textContent = "Microphone access is unavailable. Check Safari’s microphone permission for this site, then try again.";
      return;
    }
    try {
      impactStream = new MediaStream(tracks);
      const audio = impactContext;
      const analyser = audio.createAnalyser();
      analyser.fftSize = 2048;
      audio.createMediaStreamSource(impactStream).connect(analyser);
      const samples = new Float32Array(analyser.fftSize);
      let background = .003, warmup = performance.now() + 600;
      impactButton.textContent = "Disable impact detection";
      impactStatus.textContent = "Microphone on. Listening for dart impacts on your turn.";
      if (baseline && !hits.length) readyForImpact();
      impactButton.setAttribute("aria-pressed", "true");
      impactButton.disabled = false;
      function listen(now) {
        analyser.getFloatTimeDomainData(samples);
        let peak = 0, energy = 0;
        for (const sample of samples) {
          peak = Math.max(peak, Math.abs(sample));
          energy += sample * sample;
        }
        const rms = Math.sqrt(energy / samples.length);
        const impact = now >= warmup && isImpact(peak, rms, background);
        if (!impact) background += .04 * (rms - background);
        if (impact && now >= impactReadyAt && baseline && !awaitingClear && !submissionFailed &&
            hits.length < 3 && scorer.voiceReady() && now > impactUntil) {
          impactUntil = now + 1050;
          impactHeard = true;
          showDetection(`Dart ${hits.length + 1} · Sharp sound detected. Checking for a dart…`);
        }
        impactLoop = requestAnimationFrame(listen);
      }
      impactLoop = requestAnimationFrame(listen);
    } catch {
      tracks.forEach(track => track.stop());
      stopImpact();
      impactStatus.textContent = "Couldn’t start impact detection. Try enabling it again.";
    }
  }

  async function toggleImpact() {
    if (impactStream) {
      impactPreferred = false;
      stopImpact();
      return;
    }
    if (!stream || !Audio) return;
    impactPreferred = true;
    const id = ++impactRequest;
    impactButton.disabled = true;
    try {
      prepareAudio();
      const microphone = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (id !== impactRequest) {
        microphone.getTracks().forEach(track => track.stop());
        return;
      }
      impactStatus.textContent = "";
      startImpact(microphone.getAudioTracks());
    } catch {
      if (id === impactRequest) startImpact([]);
    }
  }

  function showSettings(open) {
    settings.hidden = !open;
    preview.hidden = readout.hidden = open;
    settingsToggle.textContent = open ? "Back to camera" : "Camera setup";
    settingsToggle.setAttribute("aria-expanded", String(open));
  }

  function setStatus(message) {
    if (status.textContent !== message) status.textContent = message;
  }

  function showDetection(message) {
    if (detection.textContent !== message) detection.textContent = message;
    detection.hidden = !message;
  }

  function readyForImpact() {
    impactHeard = false;
    impactReadyAt = performance.now() + 700;
    showDetection(impactStream ? "Listening for a possible dart impact…" : "");
  }

  function renderHits() {
    $("botCameraHits").innerHTML = Array.from({ length: 3 }, (_, i) => `<span>${hits[i]?.label ?? "–"}</span>`).join("");
    total.textContent = hits.reduce((sum, hit) => sum + hit.value, 0);
    miss.disabled = !baseline || awaitingClear || submissionFailed || hits.length >= 3;
  }

  function calibrateBoard() {
    transform = calibrate(points);
    if (!transform) {
      points = [];
      setStatus("Couldn’t align the board. Tap the centre of double 20 on its outer wire.");
      return;
    }
    mask = [];
    dartMask = [];
    for (let y = 0; y < canvas.height; y++) {
      for (let x = 0; x < canvas.width; x++) {
        const radius = Math.hypot(...transform(x, y));
        if (radius <= 1.06) mask.push(y * canvas.width + x);
        if (radius <= 1.22) dartMask.push(y * canvas.width + x);
      }
    }
    stableFrames = 0;
    setStatus("Reading the empty board…");
  }

  function readFrame() {
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const data = context.getImageData(0, 0, canvas.width, canvas.height).data;
    const grey = new Uint8Array(data.length / 4);
    grey.colour = new Uint8Array(grey.length);
    for (let i = 0; i < grey.length; i++) {
      const r = data[4 * i], g = data[4 * i + 1], b = data[4 * i + 2];
      grey[i] = (3 * r + 6 * g + b) / 10;
      grey.colour[i] = Math.max(r, g, b) - Math.min(r, g, b);
    }
    return grey;
  }

  function changedPixels(before, after) {
    let count = 0;
    const offset = exposureShift(before, after, mask);
    for (const pixel of mask) if (Math.abs(after[pixel] - before[pixel] - offset) >= 22) count++;
    return count;
  }

  function registerDart(hit, frame, source = "Camera") {
    const heard = impactHeard ? "Sound cue. " : "";
    showDetection(`Dart ${hits.length + 1} · ${heard}${source}: ${hit.label}.`);
    impactHeard = false;
    impactUntil = 0;
    unclearDart = null;
    hits.push(hit);
    if (frame) baseline = frame;
    renderHits();
    if (hits.length < 3) {
      setStatus("Watching for the next dart…");
      return;
    }
    candidate = null;
    if (!scorer.voiceReady()) {
      setStatus("Waiting for your turn to submit…");
      return;
    }
    submitVisit();
  }

  function submitVisit() {
    // Stop collecting before calling the scorer, so a frame cannot submit twice.
    awaitingClear = true;
    stableFrames = 0;
    baseline = null;
    renderHits();
    const error = scorer.voiceScore(hits.reduce((sum, hit) => sum + hit.value, 0), false);
    if (error && !scorer.voiceCheckoutPending()) {
      submissionFailed = true;
      setStatus(`${error} Switch to keypad to enter the visit.`);
    } else {
      setStatus(scorer.voiceCheckoutPending() ? "Confirm the checkout details." : "Score submitted. Remove your darts.");
    }
  }

  function capture() {
    if (!stream || video.readyState < 2) return;
    const current = readFrame();
    if (transform && !submissionFailed) {
      const visibleChange = previousFrame ? changedPixels(previousFrame, current) : mask.length;
      stableFrames = visibleChange <= Math.max(8, mask.length * .002) ? stableFrames + 1 : 0;
      if (!emptyBoard && stableFrames >= 3) emptyBoard = current;
      if (awaitingClear && scorer.voiceReady() && emptyBoard && stableFrames >= 3 &&
          changedPixels(emptyBoard, current) < Math.max(14, mask.length * .0015)) {
        awaitingClear = false;
        hits = [];
        baseline = current;
        candidate = null;
        renderHits();
        setStatus("Ready. Throw a dart.");
        readyForImpact();
      } else if (!awaitingClear && hits.length === 3 && scorer.voiceReady()) {
        submitVisit();
      } else if (!awaitingClear && emptyBoard && scorer.voiceReady()) {
        if (!baseline && stableFrames >= 3 &&
            changedPixels(emptyBoard, current) < Math.max(14, mask.length * .0015)) {
          baseline = current;
          renderHits();
          setStatus("Ready. Throw a dart.");
          readyForImpact();
        }
        if (baseline && hits.length < 3 && previousFrame) {
          const afterImpact = impactUntil > 0 && performance.now() <= impactUntil;
          if (impactUntil && !afterImpact) {
            impactUntil = 0;
            showDetection(`Dart ${hits.length + 1} · Sharp sound detected, but no dart tip was located. Use Miss for a bounce-out or switch to keypad to score the visit.`);
          }
          const dart = findDart(baseline, current, dartMask, canvas.width, previousFrame, afterImpact);
          const sameDart = dart && candidate &&
            Math.hypot(dart.centre[0] - candidate.centre[0], dart.centre[1] - candidate.centre[1]) < 5;
          if (sameDart && dart.tip && candidate.tip &&
              Math.hypot(dart.tip[0] - candidate.tip[0], dart.tip[1] - candidate.tip[1]) < 5) {
            const hit = scorePoint(...transform(...dart.tip));
            if (hit.value) registerDart({ ...hit, tip: dart.tip }, current);
            candidate = null;
          } else {
            candidate = dart;
            unclearDart = sameDart && !dart.tip ? dart.centre : null;
            if (unclearDart) {
              const heard = impactHeard ? "Sound cue. " : "";
              showDetection(`Dart ${hits.length + 1} · ${heard}Camera saw a change but couldn’t locate the tip. Switch to keypad to score the visit.`);
            }
          }
        } else { candidate = null; unclearDart = null; }
      }
    }
    if (transform && !baseline && !awaitingClear && !submissionFailed && !hits.length) {
      if (!scorer.voiceReady()) setStatus("Board aligned. Waiting for your turn…");
      else if (stableFrames < 3) setStatus("Hold the phone and empty board still…");
    }
    previousFrame = current;
    context.fillStyle = "#ffe069";
    for (const [x, y] of [...points, ...hits.flatMap(hit => hit.tip ? [hit.tip] : [])]) {
      context.beginPath();
      context.arc(x, y, 3, 0, Math.PI * 2);
      context.fill();
    }
    if (unclearDart) {
      context.strokeStyle = "#ffae55";
      context.lineWidth = 2;
      context.beginPath();
      context.arc(...unclearDart, 7, 0, Math.PI * 2);
      context.stroke();
    }
  }

  function stopStream() {
    request++;
    stopImpact();
    clearInterval(timer);
    stream?.getTracks().forEach(track => track.stop());
    stream = null;
    video.srcObject = null;
    setup.disabled = true;
    baseline = candidate = previousFrame = null;
    stableFrames = 0;
    miss.disabled = true;
    context?.clearRect(0, 0, canvas.width, canvas.height);
  }

  async function startCamera() {
    if (!navigator.mediaDevices?.getUserMedia || !context) {
      setStatus("Camera access is unavailable in this browser.");
      return;
    }
    setStatus("Opening the rear camera…");
    const id = ++request;
    try {
      const videoConstraints = { facingMode: { ideal: "environment" }, width: { ideal: 1280 } };
      const useImpact = impactPreferred && Boolean(Audio);
      let captureStream;
      if (useImpact) {
        impactButton.disabled = true;
        try {
          prepareAudio();
          captureStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: videoConstraints });
        } catch {
          if (id !== request) return;
        }
      }
      captureStream ??= await navigator.mediaDevices.getUserMedia({ audio: false, video: videoConstraints });
      if (id !== request) { captureStream.getTracks().forEach(track => track.stop()); return; }
      stream = captureStream;
      video.srcObject = stream;
      await video.play();
      if (id !== request) return;
      const width = 640, height = Math.round(width * video.videoHeight / video.videoWidth);
      if (!height) throw new Error("No camera frames");
      if (canvas.width !== width || canvas.height !== height) {
        points = [];
        transform = emptyBoard = null;
        canvas.width = width;
        canvas.height = height;
      }
      setup.disabled = false;
      setStatus(transform ? "Waiting for the board to clear…" : "Frame the whole empty board with 20 at the top, then tap Analyse dartboard.");
      capture();
      timer = setInterval(capture, 150);
      if (useImpact) startImpact(captureStream.getAudioTracks());
    } catch {
      if (id !== request) return;
      stopStream();
      setStatus("Couldn’t open the camera. Check the site’s camera permission or switch to keypad.");
    }
  }

  function renderCameraToggle() {
    const label = active ? "Use keypad" : "Use camera scoring";
    cameraToggle.setAttribute("aria-label", label);
    cameraToggle.setAttribute("aria-pressed", String(active));
    cameraToggle.title = label;
  }

  window.ONMMonsterCamera = {
    available: () => Boolean(context && navigator.mediaDevices?.getUserMedia),
    isActive: () => active,
    enable() {
      if (active) return;
      active = true;
      submissionFailed = false;
      awaitingClear = Boolean(emptyBoard);
      hits = [];
      showSettings(false);
      showDetection("");
      panel.hidden = false;
      document.body.classList.add("botCameraActive");
      renderHits();
      renderCameraToggle();
      const release = window.ONMMonsterVoice?.releaseForCamera();
      const id = request;
      if (release) {
        release.then(() => { if (active && id === request) startCamera(); });
      } else startCamera();
    },
    disable() {
      active = false;
      renderCameraToggle();
      stopStream();
      panel.hidden = true;
      document.body.classList.remove("botCameraActive");
    }
  };

  if (window.ONMMonsterCamera.available()) {
    cameraToggle.hidden = false;
    cameraToggle.closest(".scoreEntry").classList.add("botCameraAvailable");
    cameraToggle.addEventListener("click", () => {
      if (active) window.ONMMonsterCamera.disable();
      else window.ONMMonsterCamera.enable();
    });
  }

  function resetAlignment() {
    impactReadyAt = Infinity;
    impactHeard = false;
    showDetection("");
    impactUntil = 0;
    points = [];
    transform = emptyBoard = baseline = candidate = null;
    stableFrames = 0;
    awaitingClear = submissionFailed = false;
    unclearDart = null;
    hits = [];
    renderHits();
  }
  settingsToggle.addEventListener("click", () => showSettings(settings.hidden));
  impactButton.addEventListener("click", toggleImpact);
  setup.addEventListener("click", () => {
    if (!stream || video.readyState < 2) return;
    resetAlignment();
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const image = context.getImageData(0, 0, canvas.width, canvas.height);
    const outline = analyseBoard(image.data, canvas.width, canvas.height);
    if (!outline) {
      setStatus("Couldn’t find the board. Keep the entire double ring in view, with 20 at the top, and try again.");
      return;
    }
    points = outline;
    calibrateBoard();
  });
  canvas.addEventListener("click", event => {
    if (!stream || !transform || !baseline || awaitingClear || submissionFailed ||
        hits.length >= 3 || !scorer.voiceReady()) return;
    const rect = canvas.getBoundingClientRect();
    const point = [(event.clientX - rect.left) * canvas.width / rect.width, (event.clientY - rect.top) * canvas.height / rect.height];
    const hit = scorePoint(...transform(...point));
    if (hit.value) registerDart({ ...hit, tip: point }, readFrame(), "Confirmed by tap");
  });
  miss.addEventListener("click", () => {
    if (!miss.disabled) registerDart({ value: 0, label: "Miss" }, null, "Marked");
  });
  document.addEventListener("visibilitychange", () => {
    if (!active) return;
    if (document.hidden) stopStream();
    else startCamera();
  });
  window.addEventListener("pagehide", stopStream);
})();
