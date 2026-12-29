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

  function findTip(before, after, mask, width, shaftSide) {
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
    if (dx < .25) return null;
    const projected = changed.map(([x, y]) => (x - mx) * dx + (y - my) * dy).sort((a, b) => a - b);
    if (projected.at(-1) - projected[0] < 8) return null;
    // The tip is at the end opposite the flights. Trim isolated edge pixels.
    const end = shaftSide === "left" ? .98 : .02;
    const offset = projected[Math.round((projected.length - 1) * end)];
    return [mx + dx * offset, my + dy * offset];
  }

  if (typeof module === "object" && module.exports) {
    module.exports = { calibrate, scorePoint, findTip };
    return;
  }

  const scorer = window.ONMMonsterScorer;
  if (!scorer || new URLSearchParams(location.search).get("casual") !== "1") return;
  const $ = id => document.getElementById(id);
  const open = $("botCameraOpen"), dialog = $("botCameraDialog");
  const video = $("botCameraVideo"), canvas = $("botCameraCanvas");
  const context = canvas.getContext("2d", { willReadFrequently: true });
  const status = $("botCameraStatus"), total = $("botCameraTotal");
  const setup = $("botCameraSetup"), direction = $("botCameraDirection");
  const start = $("botCameraStartVisit"), submit = $("botCameraSubmit");
  const miss = $("botCameraMiss"), undo = $("botCameraUndo");
  const marks = ["double 20 at the top", "double 6 at the right", "double 3 at the bottom", "double 11 at the left"];
  let stream, timer, request = 0, transform, mask, baseline, candidate, previousFrame, stableFrames = 0;
  let points = [], hits = [];
  open.hidden = false;

  function renderHits() {
    $("botCameraHits").textContent = hits.length ? hits.map(hit => hit.label).join(" · ") : "Waiting for darts";
    if (hits.length) total.value = hits.reduce((sum, hit) => sum + hit.value, 0);
    else total.value = "";
    miss.disabled = !baseline || hits.length >= 3;
    undo.disabled = !hits.length;
  }

  function calibrateBoard() {
    transform = calibrate(points);
    if (!transform) {
      points = [];
      status.textContent = "Couldn’t align the board. Tap the outer wire at the centre of double 20 to try again.";
      return;
    }
    mask = [];
    for (let y = 0; y < canvas.height; y++) {
      for (let x = 0; x < canvas.width; x++) {
        if (Math.hypot(...transform(x, y)) <= 1.06) mask.push(y * canvas.width + x);
      }
    }
    status.textContent = "Board aligned. Clear the board and select Start visit.";
    start.disabled = false;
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

  function capture() {
    if (!stream || video.readyState < 2) return;
    const current = readFrame();
    if (baseline && hits.length < 3) {
      let motion = 0;
      if (previousFrame) {
        for (const pixel of mask) if (Math.abs(current[pixel] - previousFrame[pixel]) >= 22) motion++;
      }
      stableFrames = motion > Math.max(8, mask.length * .002) ? 0 : stableFrames + 1;
      if (stableFrames >= 3) {
        const tip = findTip(baseline, current, mask, canvas.width, direction.value);
        if (tip && candidate && Math.hypot(tip[0] - candidate[0], tip[1] - candidate[1]) < 5) {
          const hit = scorePoint(...transform(...tip));
          if (hit.value) {
            hits.push({ ...hit, tip });
            baseline = current;
            renderHits();
            status.textContent = hits.length === 3 ? "Review the total, then submit." : "Dart detected. Throw your next dart.";
          }
          candidate = null;
        } else candidate = tip;
      } else candidate = null;
    }
    previousFrame = current;
    context.fillStyle = "#ffe069";
    for (const [x, y] of [...points, ...hits.flatMap(hit => hit.tip ? [hit.tip] : [])]) {
      context.beginPath();
      context.arc(x, y, 3, 0, Math.PI * 2);
      context.fill();
    }
  }

  function stopCamera(resumeVoice = true) {
    request++;
    clearInterval(timer);
    stream?.getTracks().forEach(track => track.stop());
    stream = null;
    video.srcObject = null;
    baseline = candidate = previousFrame = null;
    stableFrames = 0;
    hits = [];
    renderHits();
    if (resumeVoice) window.ONMMonsterVoice?.resumeAfterCamera?.();
  }

  open.addEventListener("click", async () => {
    if (!scorer.voiceReady()) return;
    window.ONMMonsterVoice?.pauseForCamera?.();
    if (!navigator.mediaDevices?.getUserMedia || !context) {
      dialog.showModal();
      status.textContent = "Camera access is unavailable in this browser. Use the keypad to keep playing.";
      return;
    }
    dialog.showModal();
    status.textContent = "Opening the rear camera…";
    start.disabled = setup.disabled = true;
    const id = ++request;
    try {
      const captureStream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } }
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
        transform = null;
        canvas.width = width;
        canvas.height = height;
      }
      setup.disabled = false;
      start.disabled = !transform;
      status.textContent = transform
        ? "Clear the board and select Start visit. Recalibrate if you moved the phone."
        : "Tap the outer wire at the centre of double 20.";
      capture();
      timer = setInterval(capture, 150);
    } catch {
      if (id !== request) return;
      stopCamera(false);
      status.textContent = "Couldn’t open the camera. Check this site’s camera permission or return to the keypad.";
    }
  });

  setup.addEventListener("click", () => {
    points = [];
    transform = baseline = candidate = null;
    stableFrames = 0;
    hits = [];
    start.disabled = true;
    renderHits();
    status.textContent = "Tap the outer wire at the centre of double 20.";
  });
  canvas.addEventListener("click", event => {
    if (!stream || transform) return;
    const rect = canvas.getBoundingClientRect();
    points.push([(event.clientX - rect.left) * canvas.width / rect.width, (event.clientY - rect.top) * canvas.height / rect.height]);
    if (points.length === 4) calibrateBoard();
    else status.textContent = "Tap the outer wire at the centre of " + marks[points.length] + ".";
  });
  start.addEventListener("click", () => {
    if (!stream || !transform) return;
    baseline = readFrame();
    candidate = previousFrame = null;
    stableFrames = 0;
    hits = [];
    renderHits();
    status.textContent = "Throw your first dart. Use Miss for a bounce-out or a dart off the board.";
  });
  direction.addEventListener("change", () => { candidate = null; stableFrames = 0; });
  miss.addEventListener("click", () => {
    if (!baseline || hits.length >= 3) return;
    hits.push({ value: 0, label: "Miss" });
    renderHits();
    if (hits.length === 3) status.textContent = "Review the total, then submit.";
  });
  undo.addEventListener("click", () => {
    if (!hits.length) return;
    hits.pop();
    // Pause tracking until the player confirms the correction or starts a clean visit.
    baseline = null;
    candidate = null;
    renderHits();
    status.textContent = "Enter the corrected total, or clear the board and start the visit again.";
  });
  total.addEventListener("input", () => {
    baseline = candidate = null;
    miss.disabled = true;
  });
  submit.addEventListener("click", () => {
    if (!/^\d{1,3}$/.test(total.value.trim())) { status.textContent = "Enter or detect a visit total first."; return; }
    const error = scorer.voiceScore(Number(total.value), false);
    if (error && !scorer.voiceCheckoutPending()) { status.textContent = error; return; }
    dialog.close();
  });
  $("botCameraClose").addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => stopCamera());
  document.addEventListener("visibilitychange", () => { if (document.hidden && dialog.open) dialog.close(); });
  window.addEventListener("pagehide", () => stopCamera(false));
})();
