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

  function findTip(before, after, mask, width) {
    const changed = [];
    for (const i of mask) {
      if (Math.abs(after[i] - before[i]) >= 28) changed.push([i % width, Math.floor(i / width)]);
    }
    // Reject most shadows, hands and large changes in camera position.
    if (changed.length < 22 || changed.length > mask.length * .045) return null;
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
    const low = location(.02), high = location(.98), length = high - low;
    if (length < 8) return null;
    const left = projected.filter(point => point.axis <= low + length * .3);
    const right = projected.filter(point => point.axis >= high - length * .3);
    if (left.length < 4 || right.length < 4) return null;
    const widthOf = end => {
      const spread = end.map(point => point.across).sort((a, b) => a - b);
      return spread[Math.floor(spread.length * .9)] - spread[Math.floor(spread.length * .1)];
    };
    const leftWidth = widthOf(left), rightWidth = widthOf(right);
    // The wider end contains the flights. Leave ambiguous throws for manual review.
    if (Math.abs(leftWidth - rightWidth) < 1.4 ||
        Math.max(leftWidth, rightWidth) < 1.4 * Math.min(leftWidth, rightWidth)) return null;
    const tipAtRight = leftWidth > rightWidth;
    const tipGroup = tipAtRight ? right : left;
    const lateral = tipGroup.reduce((sum, point) => sum + point.across, 0) / tipGroup.length;
    const offset = tipAtRight ? high : low;
    return [mx + dx * offset - dy * lateral, my + dy * offset + dx * lateral];
  }

  if (typeof module === "object" && module.exports) {
    module.exports = { analyseBoard, calibrate, scorePoint, findTip };
    return;
  }

  const scorer = window.ONMMonsterScorer;
  if (!scorer || new URLSearchParams(location.search).get("casual") !== "1") return;
  const $ = id => document.getElementById(id);
  const panel = $("botCameraPanel"), video = $("botCameraVideo"), canvas = $("botCameraCanvas");
  const context = canvas.getContext("2d", { willReadFrequently: true });
  const status = $("botCameraStatus"), total = $("botCameraTotal");
  const setup = $("botCameraSetup"), manual = $("botCameraManual"), miss = $("botCameraMiss");
  const settings = panel.querySelector("details");
  const marks = ["double 20 at the top", "double 6 at the right", "double 3 at the bottom", "double 11 at the left"];
  let active = false, stream, timer, request = 0, transform, mask, emptyBoard, baseline, candidate, previousFrame;
  let points = [], hits = [], stableFrames = 0, awaitingClear = false, submissionFailed = false;
  let manualAlignment = false, unclearDart = false;

  function setStatus(message) {
    if (status.textContent !== message) status.textContent = message;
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
    for (let y = 0; y < canvas.height; y++) {
      for (let x = 0; x < canvas.width; x++) {
        if (Math.hypot(...transform(x, y)) <= 1.06) mask.push(y * canvas.width + x);
      }
    }
    stableFrames = 0;
    setStatus("Reading the empty board…");
  }

  function readFrame() {
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const data = context.getImageData(0, 0, canvas.width, canvas.height).data;
    const grey = new Uint8Array(data.length / 4);
    for (let i = 0; i < grey.length; i++) {
      grey[i] = (3 * data[4 * i] + 6 * data[4 * i + 1] + data[4 * i + 2]) / 10;
    }
    return grey;
  }

  function changedPixels(before, after) {
    let count = 0;
    for (const pixel of mask) if (Math.abs(after[pixel] - before[pixel]) >= 22) count++;
    return count;
  }

  function registerDart(hit, frame) {
    unclearDart = false;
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
        setStatus("Ready. Throw your first dart.");
      } else if (!awaitingClear && hits.length === 3 && scorer.voiceReady()) {
        submitVisit();
      } else if (!awaitingClear && emptyBoard && scorer.voiceReady()) {
        if (!baseline && stableFrames >= 3 &&
            changedPixels(emptyBoard, current) < Math.max(14, mask.length * .0015)) {
          baseline = current;
          renderHits();
          setStatus("Ready. Throw your first dart.");
        }
        if (baseline && hits.length < 3 && stableFrames >= 3) {
          const tip = findTip(baseline, current, mask, canvas.width);
          if (tip && candidate && Math.hypot(tip[0] - candidate[0], tip[1] - candidate[1]) < 5) {
            const hit = scorePoint(...transform(...tip));
            if (hit.value) registerDart({ ...hit, tip }, current);
            candidate = null;
          } else {
            candidate = tip;
            unclearDart = !tip && changedPixels(baseline, current) >= 22;
            if (unclearDart) {
              setStatus("Dart unclear. Tap its tip in the preview or use Miss.");
            }
          }
        } else { candidate = null; unclearDart = false; }
      }
    }
    previousFrame = current;
    context.fillStyle = "#ffe069";
    for (const [x, y] of [...points, ...hits.flatMap(hit => hit.tip ? [hit.tip] : [])]) {
      context.beginPath();
      context.arc(x, y, 3, 0, Math.PI * 2);
      context.fill();
    }
  }

  function stopStream() {
    request++;
    clearInterval(timer);
    stream?.getTracks().forEach(track => track.stop());
    stream = null;
    video.srcObject = null;
    setup.disabled = manual.disabled = true;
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
      const captureStream = await navigator.mediaDevices.getUserMedia({
        audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } }
      });
      if (id !== request) { captureStream.getTracks().forEach(track => track.stop()); return; }
      stream = captureStream;
      video.srcObject = stream;
      await video.play();
      if (id !== request) return;
      const width = 480, height = Math.round(width * video.videoHeight / video.videoWidth);
      if (!height) throw new Error("No camera frames");
      if (canvas.width !== width || canvas.height !== height) {
        points = [];
        transform = emptyBoard = null;
        canvas.width = width;
        canvas.height = height;
      }
      setup.disabled = manual.disabled = false;
      setStatus(transform ? "Waiting for the board to clear…" : "Frame the whole empty board with 20 at the top, then tap Analyse dartboard.");
      capture();
      timer = setInterval(capture, 150);
    } catch {
      if (id !== request) return;
      stopStream();
      setStatus("Couldn’t open the camera. Check the site’s camera permission or switch to keypad.");
    }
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
      panel.hidden = false;
      document.body.classList.add("botCameraActive");
      renderHits();
      startCamera();
    },
    disable() {
      active = false;
      stopStream();
      panel.hidden = true;
      document.body.classList.remove("botCameraActive");
    }
  };

  if (window.ONMMonsterCamera.available() && window.ONMMonsterVoice?.isActive()) {
    $("botVoiceToggle").setAttribute("aria-label", "Use camera scoring");
    $("botVoiceToggle").title = "Voice scoring · switch to camera";
  }

  function resetAlignment() {
    points = [];
    transform = emptyBoard = baseline = candidate = null;
    stableFrames = 0;
    awaitingClear = submissionFailed = unclearDart = false;
    hits = [];
    renderHits();
  }
  setup.addEventListener("click", () => {
    if (!stream || video.readyState < 2) return;
    resetAlignment();
    manualAlignment = false;
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const image = context.getImageData(0, 0, canvas.width, canvas.height);
    const outline = analyseBoard(image.data, canvas.width, canvas.height);
    if (!outline) {
      settings.open = true;
      setStatus("Couldn’t find the board. Fill the frame and try again, or choose Align manually.");
      return;
    }
    points = outline;
    calibrateBoard();
    settings.open = false;
  });
  manual.addEventListener("click", () => {
    if (!stream) return;
    resetAlignment();
    manualAlignment = true;
    setStatus("With the board empty, tap the centre of double 20 on its outer wire.");
  });
  canvas.addEventListener("click", event => {
    if (!stream) return;
    const rect = canvas.getBoundingClientRect();
    const point = [(event.clientX - rect.left) * canvas.width / rect.width, (event.clientY - rect.top) * canvas.height / rect.height];
    if (transform) {
      if (!unclearDart || !baseline || awaitingClear || submissionFailed || hits.length >= 3 || !scorer.voiceReady()) return;
      const hit = scorePoint(...transform(...point));
      if (hit.value) registerDart({ ...hit, tip: point }, readFrame());
      return;
    }
    if (!manualAlignment) return;
    points.push(point);
    if (points.length === 4) {
      calibrateBoard();
      if (transform) { settings.open = false; manualAlignment = false; }
    } else setStatus("Tap the centre of " + marks[points.length] + " on its outer wire.");
  });
  miss.addEventListener("click", () => {
    if (!miss.disabled) registerDart({ value: 0, label: "Miss" });
  });
  document.addEventListener("visibilitychange", () => {
    if (!active) return;
    if (document.hidden) stopStream();
    else startCamera();
  });
  window.addEventListener("pagehide", stopStream);
})();
