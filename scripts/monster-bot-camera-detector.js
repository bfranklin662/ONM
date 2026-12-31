(function () {
"use strict";
// Frozen weights from the offline detector. Labels are used only by the replay evaluator.
const axis = [55.8782122905028,84.83766909469307];
const frozen = [1.827593648461061,-1.120526459224372,-0.612528342588385,0.08964357346079874,0.22632757869849818,0.11520217087239842,-0.13328955509667084,0.20505890863631965,0.21208384549222853,0.07138128003068137,-0.2080760935735714,0.08518551519265181,0.15238889264810124,0.17601953891111788,0.35367582093829064,0.2857026338224257,-0.42768886986025584];
const shaftWeights = [-1.0306381395193576,2.3218885868241537,1.716043333962813,-0.9824099775018095,0.6058452528613398,-0.0034066834543717986,0.01588739599244307,0.3304517623883764];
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

    return fitPerspective(points, boardAnchors);
  }

  function fitPerspective(from, to) {
    const matrix = from.flatMap(([x, y], i) => {
      const [u, v] = to[i];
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

  function boardColour(r, g, b) {
    if (r >= 45 && r > 1.23 * g && r > 1.14 * b) return 1;
    if (g >= 38 && g > Math.max(r * 1.18, b * 1.12) && Math.min(r, g) - b < 48) return -1;
    return 0;
  }

  function scoreCameraTip(point, transform, empty, width, project) {
    const [x, y] = transform(...point);
    const score = scorePoint(x, y);
    const normalizedRadius = Math.hypot(x, y), radius = normalizedRadius * 170;
    if (!empty?.ringColour || radius < 22 || radius > 175) return score;

    const step = Math.PI / 10, angle = Math.atan2(x, -y), angleIndex = angle / step;
    const fitted = Math.round(angleIndex);
    const wedge = index => ((index % 20) + 20) % 20;
    const expectedRing = index => wedge(index) % 2 ? -1 : 1;
    const [px, py] = point.map(Math.round);
    const at = (column, row) => row >= 0 && column >= 0 && column < width ? row * width + column : -1;
    const centre = at(px, py);
    let red = 0, green = 0;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const colour = empty.ringColour[at(px + dx, py + dy)];
        if (colour === 1) red++;
        if (colour === -1) green++;
      }
    }
    const ring = red >= 6 || red >= 4 && empty.ringColour[centre] === 1 ? 1 :
      green >= 6 || green >= 4 && empty.ringColour[centre] === -1 ? -1 : 0;
    const nearTreble = radius >= 93 && radius <= 114;
    const nearDouble = radius >= 155 && radius <= 175;
    const closestMatching = colour => {
      if (expectedRing(fitted) === colour) return fitted;
      const neighbour = angleIndex >= fitted ? fitted + 1 : fitted - 1;
      // Colour distinguishes adjacent sectors. Geometry still resolves
      // sectors of the same colour, so don't jump across a whole segment.
      return Math.abs(angleIndex - neighbour) <= .78 ? neighbour : null;
    };
    const classified = (index, multiplier) => ({
      value: wedges[wedge(index)] * multiplier,
      label: (multiplier === 2 ? "D" : multiplier === 3 ? "T" : "") + wedges[wedge(index)]
    });

    if (ring && (nearTreble || nearDouble)) {
      const index = closestMatching(ring);
      if (index !== null) {
        const hit = classified(index, nearTreble ? 3 : 2);
        // A solid patch of ring colour can resolve a conservative wire flag
        // when the centre pixel and fitted segment agree.
        if (index === fitted && (ring === 1 ? red : green) >= 8 &&
            empty.ringColour[centre] === ring && Math.abs(angleIndex - fitted) <= .45) {
          hit.clearRing = true;
        }
        return hit;
      }
      return { ...score, uncertain: true };
    }

    if (!score.value || !project || ring) return score;
    // Compare the local sisal to the expected black and white beds at a
    // nearby radius. Sampling both colours adapts to lighting and exposure.
    const sampleRadius = radius >= 94 && radius <= 111 ? (radius < 103 ? .53 : .68) :
      radius >= 157 ? .88 : normalizedRadius;
    const luma = ([sx, sy]) => {
      const column = Math.round(sx), row = Math.round(sy);
      const samples = [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]
        .map(([dx, dy]) => empty[at(column + dx, row + dy)]).filter(Number.isFinite)
        .sort((first, second) => first - second);
      return samples.length ? samples[Math.floor(samples.length / 2)] : NaN;
    };
    const sample = index => {
      const samples = [sampleRadius - .025, sampleRadius, sampleRadius + .025].map(distance =>
        luma(project(Math.sin(index * step) * distance, -Math.cos(index * step) * distance)));
      return samples.sort((a, b) => a - b)[1];
    };
    const neighbour = angleIndex >= fitted ? fitted + 1 : fitted - 1;
    const fittedLight = sample(fitted), nearbyLight = sample(neighbour);
    const black = expectedRing(fitted) === 1 ? fittedLight : nearbyLight;
    const white = expectedRing(fitted) === -1 ? fittedLight : nearbyLight;
    if (white - black < 48 || !Number.isFinite(white - black)) return score;
    const tipLight = luma(point), contrast = white - black;
    const colour = tipLight <= black + contrast * .35 ? 1 :
      tipLight >= white - contrast * .35 ? -1 : 0;
    if (!colour) {
      return Math.abs(angleIndex - fitted) > .43 ? { ...score, uncertain: true } : score;
    }
    const index = closestMatching(colour);
    if (index === null) return { ...score, uncertain: true };
    if (index !== fitted || Math.max(red, green) <= 1 && /^[DT]/.test(score.label)) {
      return classified(index, 1);
    }
    return score;
  }

  function analyseBoard(data, width, height) {
    const green = [];
    for (let y = 3; y < height - 3; y++) {
      for (let x = 3; x < width - 3; x++) {
        const i = (y * width + x) * 4, r = data[i], g = data[i + 1], b = data[i + 2];
        if (boardColour(r, g, b) === -1 && g > b * 1.42) green.push([x, y]);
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
    // Fit both rings and their alternating colours around the bull. The fit
    // includes board rotation and perspective instead of treating it as an upright ellipse.
    const colours = new Int8Array(width * height);
    let bullX = 0, bullY = 0, bullPixels = 0;
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) {
      for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
        const k = (y * width + x) * 4, r = data[k], g = data[k + 1], b = data[k + 2];
        const colour = boardColour(r, g, b);
        colours[y * width + x] = colour;
        if (colour === 1 && Math.hypot((x - cx) / rx, (y - cy) / ry) < .19) {
          bullX += x;
          bullY += y;
          bullPixels++;
        }
      }
    }
    const centre = [bullPixels >= 9 ? bullX / bullPixels : cx,
      bullPixels >= 9 ? bullY / bullPixels : cy];
    const probes = [];
    for (let sector = 0; sector < 20; sector++) {
      for (const fraction of [-.43, -.22, 0, .22, .43]) {
        const angle = (sector + fraction) * Math.PI / 10;
        for (const radius of [.578, .596, .612, .631, .945, .962, .984, 1.003]) {
          const inside = radius > .582 && radius < .627 || radius > .953 && radius < 1;
          probes.push([Math.sin(angle) * radius, -Math.cos(angle) * radius, sector % 2 ? -1 : 1, inside]);
        }
      }
    }
    function evidence(params) {
      const [x0, y0, ax, ay, bx, by, px, py] = params;
      let score = 0;
      const support = [0, 0, 0, 0];
      for (const [x, y, colour, inside] of probes) {
        const depth = 1 + px * x + py * y;
        const ix = Math.round(x0 + (ax * x + bx * y) / depth);
        const iy = Math.round(y0 + (ay * x + by * y) / depth);
        if (ix < 0 || ix >= width || iy < 0 || iy >= height) continue;
        const found = colours[iy * width + ix];
        if (inside) {
          score += found === colour ? 3 : found ? -3 : 0;
          if (found === colour) support[(x >= 0 ? 1 : 0) + (y >= 0 ? 2 : 0)]++;
        }
        else if (found) score -= 1;
      }
      return score + 8 * Math.min(...support);
    }
    let model, best = -Infinity;
    const steps = [rx * .026, ry * .026, rx * .038, ry * .06, rx * .06, ry * .038, .042, .042];
    // Several perspective seeds keep the fit from locking on to one ring
    // quadrant when the opposite edge is foreshortened.
    for (const [pitch, roll] of [[0, 0], [-.08, .09], [.08, -.09], [-.08, -.09], [.08, .09], [-.12, 0], [.12, 0]]) {
      const trial = [...centre, rx, ry * roll, -rx * roll, ry, 0, pitch];
      let fit = evidence(trial);
      for (const scale of [1, .6, .3, .15, .075]) {
        for (let pass = 0; pass < 4; pass++) {
          for (let i = 0; i < trial.length; i++) {
            const value = trial[i], step = steps[i] * scale;
            let winner = value;
            for (const direction of [-1, 1]) {
              trial[i] = value + direction * step;
              const score = evidence(trial);
              if (score > fit) { fit = score; winner = trial[i]; }
            }
            trial[i] = winner;
          }
        }
      }
      if (fit > best) { best = fit; model = trial; }
    }
    const [x0, y0, ax, ay, bx, by, px, py] = model;
    const quadrants = Array.from({ length: 8 }, () => ({ hits: 0, total: 0 }));
    for (const [x, y, colour, inside] of probes) {
      if (!inside || colour !== -1) continue;
      const quadrant = (x >= 0 ? 1 : 0) + (y >= 0 ? 2 : 0);
      const band = quadrants[quadrant + (Math.hypot(x, y) > .8 ? 4 : 0)];
      const depth = 1 + px * x + py * y;
      const ix = Math.round(x0 + (ax * x + bx * y) / depth);
      const iy = Math.round(y0 + (ay * x + by * y) / depth);
      band.total++;
      if (ix >= 0 && ix < width && iy >= 0 && iy < height && colours[iy * width + ix] === colour) band.hits++;
    }
    // Require evidence from both rings around the board before accepting the fit.
    if (quadrants.some(({ hits, total }) => hits < total * .40)) return null;
    const project = (x, y) => {
      const depth = 1 + px * x + py * y;
      return [x0 + (ax * x + bx * y) / depth, y0 + (ay * x + by * y) / depth];
    };
    const rim = Array.from({ length: 80 }, (_, i) => {
      const angle = i * Math.PI / 40;
      return project(Math.sin(angle), -Math.cos(angle));
    });
    const columns = rim.map(([x]) => x), rows = rim.map(([, y]) => y);
    // Compare the projected rim with independently observed ring bounds.
    if (Math.abs(Math.min(...columns) - left) > rx * .09 ||
        Math.abs(Math.max(...columns) - right) > rx * .09 ||
        Math.abs(Math.min(...rows) - top) > ry * .09 ||
        Math.abs(Math.max(...rows) - bottom) > ry * .09) return null;
    return boardAnchors.map(([x, y]) => project(x, y));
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

  function cameraFrame(data) {
    const grey = new Uint8Array(data.length / 4);
    grey.flight = new Uint8Array(grey.length);
    grey.ringColour = new Int8Array(grey.length);
    for (let i = 0; i < grey.length; i++) {
      const r = data[4 * i], g = data[4 * i + 1], b = data[4 * i + 2];
      grey[i] = (3 * r + 6 * g + b) / 10;
      grey.flight[i] = Math.max(0, Math.min(r, g) - b);
      grey.ringColour[i] = boardColour(r, g, b);
    }
    return grey;
  }

  function newFlight(before, after, width, region) {
    if (!after.flight) return null;
    const bright = new Set();
    const length = region?.length ?? after.length;
    for (let index = 0; index < length; index++) {
      const i = region ? region[index] : index;
      // High-visibility yellow flights stand out from the scoring rings.
      const prior = before?.flight?.[i] || 0;
      if (after.flight[i] > (before ? 48 : 65) && after.flight[i] - prior > 30) bright.add(i);
    }
    if (bright.size < 36 || bright.size > after.length * .035) return null;

    let largest = [];
    while (bright.size) {
      const seed = bright.values().next().value;
      const group = [seed];
      bright.delete(seed);
      for (let i = 0; i < group.length; i++) {
        const p = group[i], x = p % width;
        for (const next of [p - width, p + width, x ? p - 1 : -1, x < width - 1 ? p + 1 : -1]) {
          if (bright.delete(next)) group.push(next);
        }
      }
      if (group.length > largest.length) largest = group;
    }
    if (largest.length < 36) return null;
    return largest.map(i => [i % width, Math.floor(i / width)]);
  }

  function axisOf(points) {
    let sx = 0, sy = 0;
    for (const [x, y] of points) { sx += x; sy += y; }
    const mx = sx / points.length, my = sy / points.length;
    let xx = 0, yy = 0, xy = 0;
    for (const [x, y] of points) {
      xx += (x - mx) ** 2;
      yy += (y - my) ** 2;
      xy += (x - mx) * (y - my);
    }
    const angle = Math.atan2(2 * xy, xx - yy) / 2;
    return [mx, my, Math.cos(angle), Math.sin(angle)];
  }

  function traceFlightTip(points, before, after, width, previous, mask) {
    let [mx, my, dx, dy] = axisOf(points);
    const projections = points.map(([x, y]) => (x - mx) * dx + (y - my) * dy);
    let high = -Infinity, low = Infinity;
    for (const t of projections) { high = Math.max(high, t); low = Math.min(low, t); }
    if (-low > high) {
      dx = -dx;
      dy = -dy;
      [high, low] = [-low, -high];
    }
    if (high < 15 || high < -low * 1.22) return null;
    const stem = points.filter(([x, y]) => (x - mx) * dx + (y - my) * dy >= high - Math.max(14, (high - low) * .29));
    if (stem.length < 12) return null;
    let [sx, sy, vx, vy] = axisOf(stem);
    if (vx * dx + vy * dy < 0) { vx = -vx; vy = -vy; }
    if (vx * dx + vy * dy < .78) return null;
    let end = 0;
    for (const [x, y] of stem) end = Math.max(end, (x - sx) * vx + (y - sy) * vy);
    sx += end * vx;
    sy += end * vy;

    const offset = exposureShift(before, after, mask), earlierOffset = exposureShift(before, previous, mask);
    let darkRun = 0, darkEnd = 0;
    let last = 0, supported = 0, lastEvidence = 0, obscured = false, exposedRows = 0;
    for (let along = 2; along <= (high - low) * .9; along += 2) {
      const x = sx + along * vx, y = sy + along * vy;
      let votes = 0, occlusionVotes = 0, shaftVotes = 0;
      for (let across = -3; across <= 3; across++) {
        const px = Math.round(x - vy * across), py = Math.round(y + vx * across);
        if (px < 0 || px >= width || py < 0 || py * width >= after.length) continue;
        const i = py * width + px;
        if (before.flight[i] > 48 && after.flight[i] > 48) occlusionVotes++;
        const change = after[i] - before[i] - offset, earlier = previous[i] - before[i] - earlierOffset;
        if (change * earlier > 0 && Math.min(Math.abs(change), Math.abs(earlier)) >= 15) votes++;
        if (change < -75 && earlier < -75) shaftVotes++;
      }
      if (shaftVotes >= 4) {
        darkRun++;
        if (darkRun >= 7) darkEnd = along;
      } else darkRun = 0;
      if (occlusionVotes >= 3) {
        // Another dart can hide the middle of the shaft. Follow its axis
        // through that gap and require visible evidence on the far side.
        obscured = true;
        exposedRows = 0;
        lastEvidence = along;
      } else if (votes >= 3) {
        last = lastEvidence = along;
        supported++;
        exposedRows++;
      } else if (along - lastEvidence >= 12) break;
    }
    if (darkEnd && !obscured && last - darkEnd >= 18) {
      const end = darkEnd + 3;
      const pixel = Math.round(sy + vy * end) * width + Math.round(sx + vx * end);
      if (before.ringColour?.[pixel] && !before.ringColour[Math.round(sy + vy * last) * width + Math.round(sx + vx * last)]) last = end;
    }
    const visibleTip = obscured ? exposedRows >= 3 : supported >= 8;
    return visibleTip && last >= 22 ? [sx + vx * last, sy + vy * last] : null;
  }

  function findFlightDart(before, after, mask, width, previous = after) {
    const points = newFlight(before, after, width);
    if (!points) return null;
    const [x, y] = axisOf(points);
    return { centre: [x, y], size: points.length, flightPoints: points, tip: traceFlightTip(points, before, after, width, previous, mask) };
  }

  function cameraTipNeedsReview(hit, [x, y]) {
    const radius = Math.hypot(x, y);
    const sector = Math.atan2(x, -y) / (Math.PI / 10);
    const nearTreble = radius >= .55 && radius <= .67;
    const nearDouble = radius >= .91 && radius <= 1;
    return Boolean(hit.uncertain || !hit.clearRing && hit.value && (nearTreble || nearDouble) &&
      Math.abs(sector - Math.round(sector)) >= .32);
  }

const camera = { cameraFrame, scoreCameraTip, scorePoint, findFlightDart, cameraTipNeedsReview };
  function boardPoseDistance(first, second) {
    return Math.sqrt(first.reduce((sum, [x, y], index) =>
      sum + (x - second[index][0]) ** 2 + (y - second[index][1]) ** 2, 0) / first.length);
  }

function calibrateFrame(rgba, width, height) {
  const anchors = analyseBoard(rgba, width, height);
  if (!anchors) return null;
  const transform = calibrate(anchors);
  const project = fitPerspective(boardAnchors, anchors);
  const empty = cameraFrame(rgba);
  const mask = [];
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    if(Math.hypot(...transform(x,y))<1.45)mask.push(y*width+x);
  }
  function score(point) {
    const hit = scoreCameraTip(point, transform, empty, width, project);
    return cameraTipNeedsReview(hit, transform(...point)) ? "?" : hit.label;
  }
  return { anchors, transform, project, empty, mask, score };
}
function createVisit() {
  return { seen: [], resident: [], priorContacts: [], previousDartFrame: null, darts: 0, entryPoints: [] };
}
// Fitted on manually marked point coordinates from earlier recordings.
const entryWeights = [1.321241840193289, -1.3189606078957867, -1.8074039060895886, 0.031712622772908095, 0.10873968045387143, 0.19406713058920677, -0.3288221496626475, 0.06205416181452104, 0.09787402691309348, 0.02170456484606112, -0.05579332990002751, -0.30583478910247675, 0.035927060977061887, -0.1329337308150572, 0.4132069071575011, -0.20981411504947012, -0.48348489442504977, -0.25300108491228457, -0.18104668742476432, -0.04486684290978803, 0.0774032772885684, 0.07366819062362727, -0.004266188028772271];
function poseTipFeatures(item, option, board, width) {
  const [x,y] = option.point, [dx,dy] = option.direction;
  const [u,v] = board.transform(x,y);
  const [ux,uy] = board.transform(x+dx*8,y+dy*8);
  const [lx,ly] = board.transform(x-dy*8,y+dx*8);
  const alongScale = Math.hypot(ux-u,uy-v), lateralScale = Math.hypot(lx-u,ly-v);
  if (!(alongScale > 0 && lateralScale > 0)) return null;
  const radius = Math.hypot(u,v);
  const angle = Math.atan2(u,-v), wedge = Math.round(angle/(Math.PI/10));
  const background = (a,r) => {
    const [px,py] = board.project(Math.sin(a)*r,-Math.cos(a)*r).map(Math.round);
    return board.empty[py*width+px];
  };
  const sampleRadius = radius<.50?Math.max(.20,radius):radius<.69?.70:radius>.90?.88:radius;
  const bedding = background(wedge*Math.PI/10,sampleRadius);
  const bedContrast = Number.isFinite(bedding) ? (bedding-128)/128 : 0;
  const scale = Math.min(1.45,Math.max(.65,.035/alongScale));
  function contrast(along,across){
    const px=Math.round(x+dx*along*scale-dy*across),py=Math.round(y+dy*along*scale+dx*across);
    if(px<0||px>=width||py<0||py*width>=item.before.length)return 0;
    const index=py*width+px, old=item.before[index];
    if(item.before.flight[index]>48)return 0;
    const a=item.after[index]-old,b=item.prior[index]-old;
    if(!(a*b>0))return 0;
    const headroom=a<0?old:255-old;
    return Math.min(1,Math.max(0,Math.min(Math.abs(a),Math.abs(b))-7)/Math.max(26,headroom*.35));
  }
  const mean=values=>values.reduce((a,b)=>a+b,0)/values.length;
  const centre=along=>Math.max(contrast(along,0),contrast(along,-1),contrast(along,1));
  const tip=mean([-4,-2,0].map(centre)), shaft=mean([-18,-14,-10,-6].map(centre));
  const ahead=mean([3,5,8].map(centre));
  const sides=mean([-4,-2,0].flatMap(offset=>[contrast(offset,-4),contrast(offset,4)]));
  return [...option.features,tip,shaft,tip-ahead,tip-sides,tip*bedContrast,
    Math.min(1,Math.abs(alongScale-lateralScale)/Math.max(alongScale,lateralScale))];
}

function detect({ width, height, active, fitA, fitB, frameAt, visit }) {
  if (!active || !visit) return null;
  const offsets = [-270, -55, 12, 45, 78, 200, 420, 620];
  const frames = new Map(offsets.map(offset => [offset, frameAt(offset)]));
  if ([...frames.values()].some(frame => !frame)) return null;
  const sampleAt = frameAt;
  frameAt = offset => frames.get(offset) || sampleAt(offset);
  const before = frameAt(-270), after = frameAt(620), prior = frameAt(420);
  const d=visit.darts, { seen, resident, priorContacts, previousDartFrame }=visit;
  const holdout=active;
  const item={ before, after, prior, dart:findFlightDart(before,after,active.mask,width,prior) };
  let out;
function inspect(before, after, x, y) {
  const i = Math.round(y)*width+Math.round(x);
  return Math.min(1, Math.abs(after[i]-before[i])/70);
}
function anchors(item) {
  const {dart,before,after}=item;
  if (dart) return [dart.centre];
  // The original component finder rejects small or split flights. Recover
  // persistent yellow changes at a lower threshold, retaining several seeds.
  const bins=new Map();
  for(let y=0;y<height;y+=2) for(let x=0;x<width;x+=2){
    const i=y*width+x;
    if(after.flight[i]<43 || after.flight[i]-before.flight[i]<23)continue;
    const key=Math.floor(x/20)+':'+Math.floor(y/20);
    const cell=bins.get(key)||[0,0,0];cell[0]+=x;cell[1]+=y;cell[2]++;bins.set(key,cell);
  }
  return [...bins.values()].filter(c=>c[2]>=4).sort((a,b)=>b[2]-a[2]).slice(0,4).map(([x,y,n])=>[x/n,y/n]);
}
function shaftFeatures(before,after,x,y,vx,vy) {
  const change=(along,across)=>inspect(before,after,x+vx*along-vy*across,y+vy*along+vx*across);
  const line=[-36,-30,-24,-18,-12,-6,0].map(along=>Math.max(change(along,0),change(along,-1),change(along,1)));
  const flank=[-28,-18,-8].map(along=>Math.max(change(along,-5),change(along,5)));
  const beyond=[3,7,11].map(along=>Math.max(change(along,0),change(along,-1),change(along,1)));
  const mean=xs=>xs.reduce((sum,v)=>sum+v,0)/xs.length;
  return [line.filter(x=>x>.24).length/line.length,mean(line)-mean(flank),mean(line.slice(-3))-mean(beyond)];
}
function endpointEvidence(before, after, prior, x, y, vx, vy) {
  const readChange = (along, across) => {
    const x1 = Math.round(x + vx * along - vy * across);
    const y1 = Math.round(y + vy * along + vx * across);
    const i = y1 * width + x1;
    const a = after[i] - before[i], b = prior[i] - before[i];
    if (!Number.isFinite(a + b) || a * b <= 0) return 0;
    return Math.min(1, Math.min(Math.abs(a), Math.abs(b)) / 62);
  };
  const shaft = [];
  let narrow = 0;
  for(let along=-52; along<=1; along+=4) {
    const mid=Math.max(readChange(along,-2),readChange(along,0),readChange(along,2));
    const sides=Math.max(readChange(along,-6),readChange(along,6));
    shaft.push(mid);
    narrow+=Math.max(0,mid-sides);
  }
  const past=[3,7,11,15].map(along=>Math.max(readChange(along,0),readChange(along,2),readChange(along,-2)));
  const mean=xs=>xs.reduce((sum,x)=>sum+x,0)/xs.length;
  return [mean(shaft),narrow/shaft.length,mean(shaft.slice(-4))-mean(past),mean(past)];
}
function tipDetail(before,after,prior,x,y,vx,vy){
  function change(s,k){
    const ix=Math.round(x+s*vx-k*vy),iy=Math.round(y+s*vy+k*vx);
    if(ix<0||iy<0||ix>=width||iy*width>=after.length)return 0;
    const i=iy*width+ix,a=after[i]-before[i],b=prior[i]-before[i];
    return a*b>0?Math.min(1,Math.min(Math.abs(a),Math.abs(b))/48):0;
  }
  const middle=s=>Math.max(change(s,-1),change(s,0),change(s,1));
  const flank=s=>Math.max(change(s,-4),change(s,4));
  const tip=[-10,-7,-4,-1], ahead=[2,5,8,11], mean=a=>a.reduce((sum,v)=>sum+v,0)/a.length;
  const narrow=mean(tip.map(s=>middle(s)-flank(s)));
  const stop=mean(tip.map(middle))-mean(ahead.map(middle));
  const contact=mean([-3,-2,-1,0].map(middle));
  return {narrow,stop,contact};
}
function search(item, mode = "base") {
  const options = [];
  const {before,after,dart,prior}=item;
  const seeds = anchors(item);
  if((mode==="overlap"||mode==="occluded") && (!dart || !dart.tip)){
    const alternatives = anchors({...item,dart:null});
    for(const q of alternatives){
      if(seeds.some(p=>Math.hypot(p[0]-q[0],p[1]-q[1])<17))continue;
      seeds.push(q);
      if(seeds.length>=3)break;
    }
  }
  for(const [sx,sy] of seeds){
    const edgeSpan=mode==="outerRecovery"?88:mode==="edgeWide"?68:mode==="occluded"?48:32;
    const nominal=dart?.tip || [sx+axis[0],sy+axis[1]];
    for(let dy=-edgeSpan;dy<=edgeSpan;dy+=4)for(let dx=-edgeSpan;dx<=edgeSpan;dx+=4){
      const x=nominal[0]+dx,y=nominal[1]+dy;
      if(x<4||x>width-4||y<4||y>height-4)continue;
      const length=Math.hypot(x-sx,y-sy);
      const vx=(x-sx)/length,vy=(y-sy)/length;
      const trace=at=>Math.max(...[-2,0,2].map(cross=>inspect(before,after,x+vx*at-vy*cross,y+vy*at+vx*cross)));
      const trailing=[-22,-15,-8,-3].reduce((sum,at)=>sum+trace(at),0)/4;
      const beyond=[4,9,15,21].reduce((sum,at)=>sum+trace(at),0)/4;
      const colour = camera.scoreCameraTip([x,y],holdout.transform,holdout.empty,width,holdout.project);
      const radial=Math.hypot(...holdout.transform(x,y));
      if(radial>1.62) continue;
      const shadow = [-14,-7,0,7,14].map(at=>inspect(before,after,x-vy*at,y+vx*at));
      const widthPenalty = (shadow[0]+shadow[1]+shadow[3]+shadow[4])/4;
      const priorMatches = Number(dart?.tip && camera.scorePoint(...holdout.transform(...dart.tip)).label === colour.label) || 0;
      const features=[trailing,beyond,Math.hypot(dx,dy)/22,Math.hypot(x-sx-axis[0],y-sy-axis[1])/30,
        trace(0),colour.clearRing?1:0,widthPenalty,priorMatches,colour.label==='Miss'?1:0,
        ...shaftFeatures(before,after,x,y,vx,vy), Math.abs(radial-1)<.055?1:0, ...endpointEvidence(before,after,prior,x,y,vx,vy)];
      const detail = tipDetail(before,after,prior,x,y,vx,vy);
      options.push({label:colour.label,features,detail,direction:[vx,vy],point:[x,y]});
    }
  }
  return options;
}

function best(options,weights,truth) {
  let pick=null, high=-Infinity;
  for(const option of options){
    if(truth&&option.label!==truth)continue;
    const score=predict(weights,option.features);
    if(score>high){high=score;pick=option;}
  }
  return pick;
}

function predict(weights,input) {
  return weights.reduce((sum, w, i) => sum + w * input[i], 0);
}

function shaftPixel(item,x,y,vx,vy,along,across){
  const read=(a,k)=>Math.round(y+vy*a+vx*k)*width+Math.round(x+vx*a-vy*k);
  const i=read(along,across), l=read(along,across-4), r=read(along,across+4);
  const {before,after,prior}=item;
  if([i,l,r].some(p=>p<0||p>=after.length))return null;
  const diff=p=>{
    const a=after[p]-before[p],b=prior[p]-before[p];
    return a*b>0?Math.min(1,Math.min(Math.abs(a),Math.abs(b))/58):0;
  };
  const edge=Math.min(1,Math.abs(before[l]-before[r])/70);
  const middle=diff(i),flank=(diff(l)+diff(r))/2;
  return [1,middle,middle-flank,edge*(1-middle),flank,Math.min(1,before.flight[i]/80),
     Math.min(1,Math.abs(after[i]-prior[i])/45),Math.max(-1,Math.min(1,(before[i]-after[i])/70))];
}

const logistic=x=>1/(1+Math.exp(-x));
function shaftEvidence(item,o,weights){
  const [x,y]=o.point,[vx,vy]=o.direction;
  const at=d=>Math.max(...[-2,0,2].map(k=>{
    const f=shaftPixel(item,x,y,vx,vy,d,k);
    return f?logistic(predict(weights,f)):0;
  }));
  const mean=values=>values.reduce((a,b)=>a+b,0)/values.length;
  const tail=mean([-34,-27,-20,-13,-7,-3].map(at));
  const exit=mean([3,6,10,14].map(at));
  const last=mean([-8,-5,-2,0].map(at));
  return {tail,exit,last,score:.4*tail+.6*last-.7*exit};
}

   const first=item.dart?.tip?holdout.score(item.dart.tip):'undetected';
   const options=search(item), proposal=best(options,frozen), earlier=best(options,frozen,first);
   const gain=earlier&&proposal?predict(frozen,proposal.features)-predict(frozen,earlier.features):0;
   const answer=first!=='undetected'&&first!=='?'&&gain<.25?first:proposal?.label||'undetected';
   const both=fitA&&fitB&&boardPoseDistance(fitA.anchors,fitB.anchors)<=width*.018;
   const resolve=(o,fallback)=>{
     if(!o)return fallback;
     if(both){
       const a=fitA.score(o.point),b=fitB.score(o.point);
       if(a===b&&a!=='?'&&a!=='Miss'&&o.label!=='Miss')return a;
     }
     return o.label;
   };
   const initialPoint=answer===first&&item.dart?.tip?item.dart.tip:proposal?.point;
   let previous=answer;
   if(both&&initialPoint&&answer!=='Miss'){
     const a=fitA.score(initialPoint),b=fitB.score(initialPoint);
     if(a===b&&a!=='?'&&a!=='Miss')previous=a;
   }
   const ranked=options.map(o=>{
     const score=resolve(o,previous),shaft=shaftEvidence(item,o,shaftWeights);
     return {o,score,shaft,rank:predict(frozen,o.features)+1.3*shaft.score};
   }).sort((a,b)=>b.rank-a.rank);
   const existing=ranked.find(p=>p.score===previous), leading=ranked[0];
   if(!leading||leading.score===previous||
      existing&&(leading.rank-existing.rank<.08||leading.shaft.score-existing.shaft.score<.06))out=previous;
   else out=leading.score;
   const selected=out===previous?initialPoint:leading?.o.point;
   function rawRing(candidate, f){
     if(!candidate||!f)return null;
     const p=candidate.point,[x,y]=p.map(Math.round),[u,v]=f.transform(...p);
     const r=Math.hypot(u,v), bed=r>=.55&&r<=.655?'T':r>=.93&&r<=1.025?'D':null;
     if(!bed)return null;
     let green=0,red=0;
     for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
       const z=f.empty.ringColour[(y+dy)*width+x+dx];
       if(z===1)red++;if(z===-1)green++;
     }
     const idx=Math.round(Math.atan2(u,-v)/(Math.PI/10));
     const expected=idx%2?green:red;
     if(expected<6)return null;
     const score=camera.scorePoint(u*.8/r,v*.8/r);
     return {label:bed+score.label,confidence:expected};
   }
   function ringVote(o){
     const a=rawRing(o,fitA), b=rawRing(o,fitB);
     return a&&b&&a.label===b.label?{label:a.label,confidence:Math.min(a.confidence,b.confidence)}:null;
   }
   const keep=/^[TD]/.test(first)&&first.slice(1)===out&&item.dart?.tip&&
     (rawRing({point:item.dart.tip},active)?.label===first||
     ranked.some(p=>p.score===first&&p.shaft.score>=.32&&ringVote(p.o)?.label===first))
      ?first:out;
   function ringNear(strict){
     if(keep!==out||!selected||!/^[0-9]{1,2}$/.test(out)||out==='25')return keep;
     const current=ranked.find(x=>x.score===out);
     for(const p of ranked){
      const vote=ringVote(p.o);
      if(!vote||vote.label.slice(1)!==out||vote.confidence<(strict?8:6))continue;
      const distance=Math.hypot(p.o.point[0]-selected[0],p.o.point[1]-selected[1]);
      if(distance>(strict?10:15)||p.shaft.score<(strict?.46:.36)||
         current&&p.rank<current.rank-(strict?.15:.30))continue;
      return vote.label;
     }
     return out;
   }
   function hasFreshEnd(p){
     const [x,y]=p.o.point,[vx,vy]=p.o.direction;
     const samples=[];
     for(let step=-12;step<=1;step+=3){
       let hit=0;
       for(let across=-2;across<=2;across++){
         const i=Math.round(y+vy*step+vx*across)*width+Math.round(x+vx*step-vy*across);
         const a=item.after[i]-item.before[i],b=item.prior[i]-item.before[i];
         if(a*b>0)hit=Math.max(hit,Math.min(Math.abs(a),Math.abs(b)));
       }
       samples.push(hit);
     }
     return samples.filter(x=>x>=13).length;
   }
   const edge=item.dart?.centre[0]<width*.09||item.dart?.centre[0]>width*.91;
   const repeated=p=>seen.some(o=>Math.hypot(o[0]-p.o.point[0],o[1]-p.o.point[1])<13);
   const next=ranked.find(p=>hasFreshEnd(p)>=3&&(!repeated(p)||hasFreshEnd(p)>=5));
   const trace=edge?ranked.find(p=>hasFreshEnd(p)>=4&&!repeated(p)):null;
   const stale=ranked.find(p=>p.score===out);
   const freshShaft=stale&&repeated(stale)&&hasFreshEnd(stale)<5&&next&&next.rank>=stale.rank-.35?next.score:out;

   let treblePatch=keep;
   if(keep===out&&selected&&/^\d+$/.test(out)&&out!=='25'&&out!=='0'){
     const r=Math.hypot(...active.transform(...selected));
     if(r>=.525&&r<=.575){
       const found=ranked.find(p=>{
         const vote=ringVote(p.o);
         return vote?.label==='T'+out&&vote.confidence>=7&&p.shaft.score>=.39&&
           Math.hypot(p.o.point[0]-selected[0],p.o.point[1]-selected[1])<=19&&
           (!stale||p.rank>=stale.rank-.60);
       });
       if(found)treblePatch='T'+out;
     }
   }

   function edgeRank(mode){
     if(!edge||!ranked.length)return out;
     let chosen,high=-Infinity;
     for(const p of ranked){
       if(repeated(p)&&hasFreshEnd(p)<5)continue;
       const line=hasFreshEnd(p)/5;
       const vote=ringVote(p.o);
       const oldTip=p.o.point;
       const [x,y]=oldTip.map(Math.round), freshPixel=(step,dx)=>{
         const [vx,vy]=p.o.direction;
         const i=Math.round(y+vy*step+vx*dx)*width+Math.round(x+vx*step-vy*dx);
         const a=item.after[i]-item.before[i], b=item.prior[i]-item.before[i];
         return a*b>0?Math.min(1,Math.min(Math.abs(a),Math.abs(b))/58):0;
       };
       const mean=arr=>arr.reduce((a,b)=>a+b,0)/arr.length;
       const narrow=mean([-18,-14,-10,-6,-2].map(step=>
         Math.max(freshPixel(step,-1),freshPixel(step,0),freshPixel(step,1))-
         Math.max(freshPixel(step,-5),freshPixel(step,5))));
       const stop=mean([-8,-5,-2].map(step=>freshPixel(step,0)))-
         mean([4,8,12].map(step=>freshPixel(step,0)));
       const rank=p.rank+(mode===1?.9*stop+.45*narrow:.45*stop+.9*narrow)+.13*line+
          (vote?.label===p.score ? .16 : 0);
       if(rank>high){high=rank;chosen=p;}
     }
     return chosen?.score||out;
   }
   const edgeLocal=edgeRank(1),edgeTwoFrames=edgeRank(2);
   let wideEdge=out,wideConfirmed=out,edgeFallback=out,fallbackLoose=out;
   if(edge){
     const candidates=search(item,"edgeWide").map(o=>{
       const shaft=shaftEvidence(item,o,shaftWeights), score=resolve(o,previous);
       const raw=predict(frozen,o.features);
       const radial=Math.hypot(...active.transform(...o.point));
       const vote=ringVote(o);
       const fresh=hasFreshEnd({o});
       return {o,score,shaft,fresh,rank:raw+1.7*shaft.score+.38*o.features[2]+
          (vote?.label===score ? .10 : 0)+.075*fresh,
         multiplier:vote?.label===score, radial};
     }).sort((a,b)=>b.rank-a.rank);
     if(candidates[0]){
       wideEdge=candidates[0].score;
       const best=candidates[0];
       const changeAcrossRing=(out==='Miss'&&/^[TD]/.test(best.score))||
                             (/^[TD]/.test(out)&&best.score==='Miss');
       const noTip=first==='undetected'||first==='?';
       if(noTip&&best.fresh>=4&&changeAcrossRing)fallbackLoose=best.score;
       if(noTip&&best.fresh===5&&changeAcrossRing&&
          (best.multiplier||best.score==='Miss'&&best.radial>=1.04))edgeFallback=best.score;
       const chosen=candidates[0], original=candidates.find(p=>p.score===out);
       if(chosen.fresh>=4&&chosen.shaft.score>=.48&&
          (!original||chosen.rank-original.rank>=.16))
         wideConfirmed=chosen.score;
     }

   }
   let residentScore=out;
   if(edge&&stale&&resident.length){
     const nearOld=p=>resident.some(o=>Math.hypot(o[0]-p.o.point[0],o[1]-p.o.point[1])<11);
     const freed=ranked.find(p=>!nearOld(p)&&hasFreshEnd(p)>=4&&p.shaft.score>=.40);
     if(nearOld(stale)&&freed&&freed.rank>=stale.rank-.70)residentScore=freed.score;
   }
   if(stale&&ranked.length){
     const occupied=ranked.filter(p=>p.rank>=stale.rank-.62&&p.shaft.score>=.42&&hasFreshEnd(p)>=4);
     for(const e of occupied.slice(0,12))resident.push(e.o.point);
   }
   // Compare the settled new image with both pre-impact views. A mark
   // already present in either reference is weak evidence for a new shaft.
   const lastDart=d?previousDartFrame:null;
   const settled=lastDart||item.before;
   function newShaftPath(candidate){
     const [x,y]=candidate.o.point,[vx,vy]=candidate.o.direction;
     const field=(step,side)=>{
       const xx=Math.round(x+vx*step-vy*side),yy=Math.round(y+vy*step+vx*side);
       if(xx<1||yy<1||xx>=width-1||yy*width>=item.after.length-width)return 0;
       const i=yy*width+xx;
       const post=item.after[i], prior=item.prior[i], pre=item.before[i], prev=settled[i];
       if(Math.abs(post-prior)>52)return 0;
       let change=Math.min(Math.abs(post-pre),Math.abs(post-prev),Math.abs(prior-pre));
       if((post-pre)*(post-prev)<=0)return 0;
       // A small translation of a dark existing edge should not create a shaft.
       const close=[i-1,i+1,i-width,i+width].filter(q=>
          Math.abs(item.before[q]-post)<9&&Math.abs(settled[q]-post)<12).length;
       if(close>=2)change*=.45;
       return Math.min(1,change/52);
     };
     const avg=xs=>xs.reduce((sum,x)=>sum+x,0)/xs.length;
     const sample=(d,span)=>Math.max(...span.map(side=>field(d,side)));
     const shaft=[-26,-22,-18,-14,-10,-6,-2].map(d=>sample(d,[-2,0,2]));
     const sides=[-22,-14,-6].map(d=>sample(d,[-6,6]));
     const beyond=[3,7,11].map(d=>sample(d,[-2,0,2]));
     const start=avg(shaft.slice(0,4)), contact=avg(shaft.slice(-3));
     return {fresh:avg(shaft),contact,stop:contact-avg(beyond),
       score:.50*start+.55*contact-.30*avg(sides)-.55*avg(beyond)};
   }
   const previousOutput=edgeFallback!==out?edgeFallback:freshShaft!==out?freshShaft:ringNear(true);

   let wide=ranked;
   if(edge&&d>0)wide=search(item,"edgeWide").map(o=>{
      const shaft=shaftEvidence(item,o,shaftWeights);
      const score=resolve(o,previous),rank=predict(frozen,o.features)+1.3*shaft.score;
      return {o,shaft,score,rank};
   });

   

   let localWire=previousOutput;
   // Confirm an upgrade from single to double only when the visible bed
   // colour agrees and there is new shaft change reaching the endpoint.
   const observed=ranked.find(p=>{
     const r=ringVote(p.o);
     if(!r||r.label.slice(1)!==previousOutput||r.confidence<7||!selected)return false;
     const path=newShaftPath(p);
     return Math.hypot(...p.o.point.map((x,i)=>x-selected[i]))<=18&&
       path.contact>=.25&&path.stop>=.13&&p.rank>=(stale?.rank??p.rank)-.36;
   });
   if(observed)localWire=ringVote(observed.o).label;

   function actualRingOffsets(point, f){
     if(!point||!f)return null;
     const [u,v]=f.transform(...point),radius=Math.hypot(u,v);
     if(radius<.48||radius>1.12)return null;
     const ring=radius<.8?'T':'D';
     const range=ring==='T'?[.53,.68]:[.91,1.045];
     const angle=Math.atan2(u,-v);
     const index=Math.round(angle/(Math.PI/10));
     if(Math.abs(index-angle/(Math.PI/10))>.43)return null;
     const colour=index%2?-1:1;
     const matching=[];
     for(let r=range[0];r<range[1];r+=.004){
       const offsets=[-.012,0,.012];
       const agrees=offsets.filter(step=>{
         const [x,y]=f.project(Math.sin(angle+step)*r,-Math.cos(angle+step)*r).map(Math.round);
         return f.empty.ringColour[y*width+x]===colour;
       }).length;
       if(agrees>=2)matching.push(r);
     }
     if(matching.length<5)return null;
     const lo=matching[0],hi=matching.at(-1),distance=Math.min(Math.abs(radius-lo),Math.abs(radius-hi));
     if(hi-lo>.085)return null;
     const single=camera.scorePoint(u*.8/radius,v*.8/radius).label;
     if(radius>=lo&&radius<=hi)return {score:ring+single,radius,distance};
     return {score:ring==='D'&&radius>hi?'Miss':single,radius,distance};
   }
   function boundaryEvidence(p){
     const a=actualRingOffsets(p.o.point,fitA),b=actualRingOffsets(p.o.point,fitB);
     if(!a||!b||a.score!==b.score||Math.min(a.distance,b.distance)<.004)return null;
     return {score:a.score,distance:Math.min(a.distance,b.distance)};
   }
   let localBoundary=previousOutput;
   if(edge&&d>0){
     const candidates=wide.map(p=>({p,finish:newShaftPath(p),boundary:boundaryEvidence(p)})).filter(x=>x.boundary);
     const score=c=>c.p.rank+1.35*c.finish.score+.08*Number(c.boundary.score===c.p.score);
     candidates.sort((a,b)=>score(b)-score(a));
     const top=candidates[0],keep=candidates.find(x=>x.boundary.score===previousOutput);
     if(top&&top.finish.contact>=.18&&(!keep||score(top)-score(keep)>.11))
       localBoundary=top.boundary.score;
   }

   const earlyImage=frameAt(200);
   const earlyFlight=camera.findFlightDart(item.before,earlyImage,active.mask,width);
   const fastItem={...item,prior:earlyImage,dart:earlyFlight||item.dart};
   let impactCandidate=previousOutput,impactGuard=previousOutput,earlierTip=previousOutput;
   if(d>0&&earlyFlight&&edge){
     const sameFlight=item.dart&&Math.hypot(earlyFlight.centre[0]-item.dart.centre[0],
       earlyFlight.centre[1]-item.dart.centre[1])<24;
     if(sameFlight){
       const pool=search(fastItem,"edgeWide");
       const tracked=pool.map(o=>{
         const fast=shaftEvidence(fastItem,o,shaftWeights), settled=shaftEvidence(item,o,shaftWeights);
         const mapped=resolve(o,previousOutput);
         const wire=boundaryEvidence(o?{o}:null);
         return {o,score:mapped,fast,settled,rank:predict(frozen,o.features)+1.8*Math.min(fast.score,settled.score)+
           .12*Number(wire?.score===mapped)};
       }).sort((a,b)=>b.rank-a.rank);
       const top=tracked[0],prior=tracked.find(x=>x.score===previousOutput);
       if(top){
         impactCandidate=top.score;
         if(top.fast.last>=.60&&top.settled.last>=.60&&(!prior||top.rank-prior.rank>.12))
           impactGuard=top.score;
       }
       if(earlyFlight.tip){
         const a=fitA?.score(earlyFlight.tip),b=fitB?.score(earlyFlight.tip);
         const sameTip=item.dart?.tip&&Math.hypot(item.dart.tip[0]-earlyFlight.tip[0],item.dart.tip[1]-earlyFlight.tip[1])<15;
         if(a===b&&a&&a!=='?'&&a!=='Miss'&&(!sameTip||a===previousOutput))earlierTip=a;
       }
     }
   }

   const moments=[];
   for(const offset of [.012,.045,.078]){
     const image=frameAt(Math.round(offset * 1000));
     const d0=camera.findFlightDart(item.before,image,active.mask,width);
     if(!d0?.tip||!item.dart||
        Math.hypot(d0.centre[0]-item.dart.centre[0],d0.centre[1]-item.dart.centre[1])>28)continue;
     const [left,right]=[fitA?.score(d0.tip),fitB?.score(d0.tip)];
     const label=left===right&&left!=='?'&&left?left:active.score(d0.tip);
     moments.push({label,point:d0.tip,agree:left===right&&left===label,offset});
   }
   const candidates=moments.filter(m=>m.label!=='?'&&m.label!=='undetected');
   const earliest=candidates[0];
   const arrivalFirst=earliest?.label||previousOutput;
   const oldPoint=selected;
   const displacement=earliest&&oldPoint?Math.hypot(...earliest.point.map((x,i)=>x-oldPoint[i])):Infinity;

   // A first tip can correct a multiplier at the edge when it follows the
   // same new flight and both board fits support the result.

   

   

   function changeWeightedRing(){
     if(!selected||!/^[0-9]{1,2}$/.test(previousOutput)||previousOutput==='25')return previousOutput;
     const geo=active.transform(...selected),r=Math.hypot(...geo);
     const multiplier=r>=.54&&r<=.66?'T':r>=.915&&r<=1.04?'D':null;
     if(!multiplier)return previousOutput;
     const angle=Math.atan2(geo[0],-geo[1])/(Math.PI/10),sector=Math.round(angle);
     if(Math.abs(angle-sector)>.35)return previousOutput;
     const ring=sector%2?-1:1;
     const [px,py]=selected.map(Math.round);
     let ringChange=0,total=0,ringSamples=0;
     for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++){
       if(dx*dx+dy*dy>18)continue;
       const i=(py+dy)*width+px+dx, a=item.before[i]-item.after[i],b=item.before[i]-item.prior[i];
       const dark=Math.max(0,Math.min(a,b)-9);
       if(!dark)continue;
       total+=dark;
       if(active.empty.ringColour[i]===ring){ringChange+=dark;ringSamples++;}
     }
     if(ringSamples<6||ringChange<180||ringChange/Math.max(1,total)<.78)return previousOutput;
     return multiplier+previousOutput;
   }
   const weightedRing=changeWeightedRing();
   const preframe=frameAt(-55);
   const impactFrame=frameAt(12);
   const firstMotion=camera.findFlightDart(item.before,impactFrame,active.mask,width,preframe);
   let immediate=previousOutput;
   if(edge && d>0 && firstMotion?.tip && item.dart && selected &&
      Math.hypot(...firstMotion.centre.map((x,i)=>x-item.dart.centre[i]))<=18){
     const a=fitA?.score(firstMotion.tip),b=fitB?.score(firstMotion.tip);
     const displacement=Math.hypot(...selected.map((x,i)=>x-firstMotion.tip[i]));
     if(a&&a===b&&a!=='?'&&a!=='Miss'&&a.replace(/^[TD]/,'')===previousOutput.replace(/^[TD]/,'')&&
       displacement>=8&&displacement<=30)immediate=a;
   }
   const immediateAndRing=immediate!==previousOutput?immediate:weightedRing;

   function contact(p) {
     const [x,y]=p.o.point,[vx,vy]=p.o.direction;
     const get=(along,side)=>{
       const xi=Math.round(x+vx*along-vy*side),yi=Math.round(y+vy*along+vx*side);
       if(xi<0||xi>=width||yi<0||yi>=height)return 0;
       const i=yi*width+xi, old=item.before[i], post=item.after[i], settled=item.prior[i];
       return Math.min(1,Math.max(0,Math.min(old-post,old-settled)-8)/54);
     };
     const mean=a=>a.reduce((sum,x)=>sum+x,0)/a.length;
     const center=mean([-6,-3,0].map(s=>Math.max(get(s,-1),get(s,0),get(s,1))));
     const tip=Math.max(get(0,-1),get(0,0),get(0,1));
     const sides=mean([-4,-1,0].flatMap(s=>[get(s,-4),get(s,4)]));
     const forward=mean([3,5,8].map(s=>Math.max(get(s,-1),get(s,0),get(s,1))));
     return {tip,center,sides,forward,weight:.48*tip+.40*center-.38*sides-.58*forward};
   }
   const nearbyPoint=selected||ranked[0]?.o.point;
   const contacts=ranked.filter(p=>nearbyPoint&&Math.hypot(p.o.point[0]-nearbyPoint[0],p.o.point[1]-nearbyPoint[1])<=23).map(p=>{
     const ink=contact(p);
     const colour=ringVote(p.o);
     const visible=colour?.label===p.score;
     const rank=p.rank+2.1*ink.weight+(visible?.12:0);
     return {p,ink,rank,visible};
   }).sort((a,b)=>b.rank-a.rank);
   const contactWinner=contacts[0],same=contacts.find(p=>p.p.score===immediateAndRing);
   let contactLocal=immediateAndRing,contactGuard=immediateAndRing,contactBed=immediateAndRing,visibleVeto=immediateAndRing;
   if(contactWinner&&immediateAndRing===previousOutput&&previousOutput!=='Miss'){
     const {p,ink,rank,visible}=contactWinner;
     const diff=rank-(same?.rank??p.rank);
     const advantage=ink.weight-(same?.ink.weight??0);
     if(ink.tip>=.26&&diff>.035)contactLocal=p.score;
     if(ink.tip>=.40&&advantage>.14&&diff>.09&&ink.forward<.27)contactGuard=p.score;
     if(visible&&ink.tip>=.35&&advantage>.09&&diff>.06)contactBed=p.score;
     if(same&&same.ink.tip<.12&&ink.tip>=.40&&diff>.09)visibleVeto=p.score;
   }
   let occlusion=immediateAndRing;
   if(d>0&&!item.dart?.tip&&immediateAndRing===previousOutput&&previousOutput!=='Miss'){
     const candidates=search(item,"occluded").map(o=>{
       const shaft=shaftEvidence(item,o,shaftWeights);
       const p={o,shaft,score:resolve(o,previous),rank:predict(frozen,o.features)+1.3*shaft.score};
       const ink=contact(p);
       const continuity=newShaftPath(p);
       return {p,ink,rank:p.rank+1.7*ink.weight+.55*continuity.score};
     }).sort((a,b)=>b.rank-a.rank);
     const top=candidates[0], old=candidates.find(x=>x.p.score===immediateAndRing);
     if(top&&top.p.score!=='Miss'&&top.ink.tip>=.42&&top.ink.forward<.34&&
       (!old||(top.rank-old.rank>=.12&&top.ink.weight-old.ink.weight>=.13)))occlusion=top.p.score;
   }

   let ringContact=immediateAndRing,impactContact=immediateAndRing;
   if(contactWinner&&same&&immediateAndRing===previousOutput&&/^\d+$/.test(immediateAndRing)&&
      contactWinner.p.score==='T'+immediateAndRing){
     const c=contactWinner.ink;
     const ring=ringVote(contactWinner.p.o);
     if(ring?.label===contactWinner.p.score&&ring.confidence>=7&&c.tip>=.20&&c.center>=.20&&
       c.forward<=.075&&c.weight-same.ink.weight>=.065&&contactWinner.rank-same.rank>=.015){
       ringContact=contactWinner.p.score;
     }
   }
   if(firstMotion?.tip&&item.dart&&immediateAndRing===previousOutput){
     const a=fitA?.score(firstMotion.tip),b=fitB?.score(firstMotion.tip);
     const closeFlight=Math.hypot(...firstMotion.centre.map((x,i)=>x-item.dart.centre[i]))<18;
     const edgePoint=selected&&Math.hypot(...selected.map((x,i)=>x-firstMotion.tip[i]));
     if(closeFlight&&a&&a===b&&a!=='?'&&a!=='Miss'&&edgePoint>=5&&edgePoint<=24){
       const entry=contacts.find(x=>x.p.score===a);
       if(entry&&same&&entry.ink.weight-same.ink.weight>.08&&entry.ink.tip>=.22&&entry.rank>same.rank-.08)
         impactContact=a;
     }
   }

   

   function voteAtContact(candidate,far=3){
     if(!candidate||!fitA||!fitB)return null;
     const o=candidate.o,[x,y]=o.point,[vx,vy]=o.direction;
     const tally=new Map();
     let change=0;
     for(let along=-2;along<=far;along++)for(let across=-2;across<=2;across++){
       const px=Math.round(x+vx*along-vy*across),py=Math.round(y+vy*along+vx*across);
       if(px<0||py<0||px>=width||py>=height)continue;
       const i=py*width+px,a=item.before[i]-item.after[i],b=item.before[i]-item.prior[i];
       const dark=Math.max(0,Math.min(a,b)-10);
       if(!dark)continue;
       const p=[px,py];
       const first=camera.scorePoint(...fitA.transform(...p)).label;
       const second=camera.scorePoint(...fitB.transform(...p)).label;
       if(first!==second)continue;
       const previous=tally.get(first)||{weight:0,n:0};
       previous.weight+=dark;previous.n++;tally.set(first,previous);change+=dark;
     }
     const top=[...tally].sort((a,b)=>b[1].weight-a[1].weight)[0];
     if(!top)return null;
     return {label:top[0],n:top[1].n,weight:top[1].weight,total:change,ratio:top[1].weight/Math.max(1,change)};
   }

   
   const checked=contacts.find(x=>x.p.score===impactContact);
   const settledContact=contacts.find(x=>x.p.score===immediateAndRing);
   const vote=voteAtContact(checked?.p);

   
   let confirmedRing=immediateAndRing;
   if(immediateAndRing!=='25'&&!/^[TD]/.test(immediateAndRing)){
     const lookup=ranked.find(p=>{
       const ring=ringVote(p.o),pixel=voteAtContact(p);
       if(!ring||!pixel||! /^[TD]/.test(ring.label)||ring.label!==pixel.label)return false;
       if(ring.confidence<6||pixel.ratio<.72||pixel.n<5||pixel.weight<110)return false;
       if(occlusion!==immediateAndRing&&ring.label!==occlusion)return false;
       if(immediateAndRing!=='Miss'&&occlusion===immediateAndRing&&
          ring.label.slice(1)!==immediateAndRing)return false;
       return p.shaft.score>=.42&&p.rank>=(stale?.rank??p.rank)-.60;
     });
     if(lookup)confirmedRing=ringVote(lookup.o).label;
   }
   let tipPatch=immediateAndRing;
   if(immediateAndRing!=='Miss'&&immediateAndRing!=='25'&&settledContact){
     const options=contacts.map(entry=>({entry,pixel:voteAtContact(entry.p)}));
     const maybe=options.find(k=>k.pixel&&k.pixel.ratio>=.78&&k.pixel.n>=4&&k.pixel.weight>=90&&
       k.pixel.label===k.entry.p.score&&k.entry.p.score!==immediateAndRing&&
       !/^[TD]/.test(k.entry.p.score)&&k.entry.p.score!=='Miss'&&
       k.entry.rank>=settledContact.rank-.15&&k.entry.ink.weight>settledContact.ink.weight+.12);
     if(maybe)tipPatch=maybe.entry.p.score;
   }

   let ringContactLoose=immediateAndRing;
   const fallbackUncertain=first==='undetected'||first==='?';
   if(fallbackUncertain&&selected&&
      (immediateAndRing==='Miss'||/^[0-9]{1,2}$/.test(immediateAndRing)&&immediateAndRing!=='25')){
     const seedContact=contacts.find(c=>c.p.score===immediateAndRing)?.ink;
     const viable=ranked.filter(p=>{
       const ring=ringVote(p.o);
       const score=ring?.label;
       if(!score||!/^[TD]/.test(score)||ring.confidence<7)return false;
       if(occlusion!==immediateAndRing&&score!==occlusion&&immediateAndRing!=='Miss')return false;
       const patch=contact(p);
       const dist=Math.hypot(p.o.point[0]-selected[0],p.o.point[1]-selected[1]);
       return dist<=36&&patch.tip>=.25&&patch.forward<=.30&&
          patch.weight>=(seedContact?.weight??0)-.04&&p.shaft.score>=.40;
     });
     if(viable[0])ringContactLoose=ringVote(viable[0].o).label;
   }

   
   let promoteObserved=immediateAndRing;
   if((first==='undetected'||first==='?')&&/^[TD]/.test(occlusion)&&occultedPriority(immediateAndRing,occlusion)){
     const more=search(item,"occluded").map(o=>({o,score:resolve(o,previous),shaft:shaftEvidence(item,o,shaftWeights)}));
     const bestNew=more.filter(p=>p.score===occlusion).map(p=>{
       const vote=voteAtContact(p), bed=ringVote(p.o), ink=contact(p);
       return {p,vote,bed,ink,rank:predict(frozen,p.o.features)+1.3*p.shaft.score};
     }).sort((a,b)=>b.rank-a.rank);
     const proved=bestNew.find(q=>q.bed?.label===occlusion&&q.bed.confidence>=6&&
       q.vote?.label===occlusion&&q.vote.ratio>=.65&&q.vote.weight>=88&&
       q.ink.forward<.33&&q.p.shaft.score>=.38);
     if(proved)promoteObserved=occlusion;

   }
   function occultedPriority(current,hypothesis){
     return current!=='25'&&!/^[TD]/.test(current)&&hypothesis!==current;
   }

   
   const heldSingle = impactContact!==immediateAndRing&&/^\d+$/.test(impactContact)&&
     /^\d+$/.test(immediateAndRing)&&impactContact!=='25'&&immediateAndRing!=='25';
   const reference79=promoteObserved!==immediateAndRing?promoteObserved:
       heldSingle?immediateAndRing:impactContact!==immediateAndRing?impactContact:
       /^\d+$/.test(immediateAndRing)&&/^[TD]/.test(occlusion)?immediateAndRing:occlusion;
   const basePoint=reference79===first&&item.dart?.tip?item.dart.tip:selected;
   function bedSide(point, f, outer=.37){
     if(!point||!f)return null;
     const [u,v]=f.transform(...point),r=Math.hypot(u,v);
     if(r<.102||r>outer)return null;
     const step=Math.PI/10, q=Math.atan2(u,-v)/step;
     const near=Math.floor(q), wire=near+.5;
     if(Math.abs(q-wire)>.32)return null;
     function lum(p){
       const [x,y]=p.map(Math.round);
       const values=[f.empty[y*width+x],f.empty[(y-1)*width+x],f.empty[(y+1)*width+x],
         f.empty[y*width+x-1],f.empty[y*width+x+1]].filter(Number.isFinite).sort((a,b)=>a-b);
       return values[values.length>>1];
     }
     const level=(sector,radius)=>lum(f.project(Math.sin(sector*step)*radius,-Math.cos(sector*step)*radius));
     const sample=sector=>[r-.009,r,r+.009].map(a=>level(sector,a)).sort((a,b)=>a-b)[1];
     const left=sample(near),right=sample(near+1),contrast=Math.abs(left-right);
     if(contrast<52)return null;
     const dark=Math.min(left,right),light=Math.max(left,right),threshold=(dark+light)/2;
     const sign=left<right?1:-1;
     let crossing=null;
     for(let v=wire-.26;v<=wire+.26;v+=.025){
       const before=level(v-.04,r),after=level(v+.04,r);
       if((before-threshold)*sign<0&&(after-threshold)*sign>0) {
         crossing=v;break;
       }
     }
     if(crossing===null)return null;
     const shade=lum(point), gap=Math.abs(shade-threshold)/contrast;
     const side=q<crossing?near:near+1;
     if(Math.abs(q-crossing)<.035||gap<.20||(shade<threshold)!==(side%2===0))return null;
     return {label:camera.scorePoint(Math.sin(side*step)*.8,-Math.cos(side*step)*.8).label,gap};
   }
   function agreedWire(point,limit){
     const one=bedSide(point,fitA,limit),two=bedSide(point,fitB,limit);
     return one&&two&&one.label===two.label?one.label:null;
   }
   let visibleWire=reference79,wireRegion=reference79;
   if(/^\d+$/.test(reference79)&&reference79!=='25'&&basePoint){
     const hidden=agreedWire(basePoint,.39);
     if(hidden)visibleWire=hidden;
     const nearby=contacts.filter(x=>Math.hypot(x.p.o.point[0]-basePoint[0],x.p.o.point[1]-basePoint[1])<=12);
     const pick=nearby.find(x=>{
       const mapped=agreedWire(x.p.o.point,.40);
       return mapped&&mapped!==reference79&&x.ink.tip>=.32&&x.ink.forward<=.25&&
         (x.p.score===mapped||camera.scorePoint(...active.transform(...x.p.o.point)).label===mapped);
     });
     const old=nearby.find(x=>x.p.score===reference79);
     if(pick&&(!old||pick.rank>=old.rank-.16&&pick.ink.weight>old.ink.weight+.07))
       wireRegion=agreedWire(pick.p.o.point,.40)||visibleWire;
     else wireRegion=visibleWire;
   }
   let rimEntry=reference79, rimPoint;
   if(reference79==='Miss'&&basePoint){
     const l=Math.hypot(...active.transform(...basePoint));
     if(l>=1 && l<=1.19){
       const edgeChoices=search(item,"edgeWide").map(o=>{
         const shaft=shaftEvidence(item,o,shaftWeights),p={o,score:resolve(o,previous),shaft,rank:predict(frozen,o.features)+1.3*shaft.score};
         const ring=ringVote(o), ink=contact(p), vote=voteAtContact(p,2);
         return {p,ring,ink,vote};
       }).filter(p=>p.ring?.label===p.p.score&&/^D/.test(p.p.score)&&p.ring.confidence>=7&&
          p.vote?.label===p.p.score&&p.vote.ratio>=.66&&p.vote.weight>=100&&
          p.ink.tip>=.24&&p.ink.forward<.33&&p.p.shaft.score>=.38)
        .sort((a,b)=>b.p.rank-a.p.rank);
       if(edgeChoices.length){rimEntry=edgeChoices[0].p.score;rimPoint=edgeChoices[0].p.o.point;}
     }
   }

   
   let clusteredRim=reference79;
   const nearExisting=rimPoint&&priorContacts.find(r=>r.label===rimEntry&&r.point&&
     Math.hypot(r.point[0]-rimPoint[0],r.point[1]-rimPoint[1])<=34);
   if(nearExisting&&rimEntry!==reference79)clusteredRim=rimEntry;
   let earlyVisible=reference79;
   const earlyWirePoint=firstMotion?.tip;
   if(d===0&&earlyWirePoint&&basePoint&&item.dart&&/^\d+$/.test(reference79)&&reference79!=='25'){
     const early=agreedWire(earlyWirePoint,.40);
     const a=fitA?.score(earlyWirePoint),b=fitB?.score(earlyWirePoint);
     const distance=Math.hypot(...basePoint.map((n,i)=>n-earlyWirePoint[i]));
     if(early&&early===a&&early===b&&early!==reference79&&distance>=5&&distance<=15&&
        Math.hypot(...item.dart.centre.map((n,i)=>n-firstMotion.centre[i]))<=13)earlyVisible=early;
   }
   const physicalGuard=clusteredRim!==reference79?clusteredRim:earlyVisible!==reference79?earlyVisible:wireRegion;
   priorContacts.push({label:physicalGuard,point:clusteredRim!==reference79?rimPoint:earlyVisible!==reference79?earlyWirePoint:basePoint});

   function appearanceEntry(candidate){
    const [x,y]=candidate.o.point,[vx,vy]=candidate.o.direction;
    function value(step,side,mode){
      const px=Math.round(x+vx*step-vy*side),py=Math.round(y+vy*step+vx*side);
      if(px<0||px>=width||py<0||py>=height)return 0;
      const i=py*width+px, before=item.before[i],a=item.after[i]-before,b=item.prior[i]-before;
      if(a*b<=0)return 0;
      const left=Math.min(Math.abs(a),Math.abs(b));
      if(mode==='metal'&&(a<=0||active.empty[i]>125))return 0;
      return Math.max(0,Math.min(1,(left-5)/47));
    }
    const avg=values=>values.reduce((a,b)=>a+b,0)/values.length;
    const central=(s,mode)=>Math.max(...[-1,0,1].map(d=>value(s,d,mode)));
    const compact=avg([-2,0,2].map(s=>central(s,'metal'))) -
       avg([-2,0,2].flatMap(s=>[-4,4].map(d=>value(s,d,'metal'))));
    const terminal=avg([-9,-6,-3,0].map(s=>central(s))) - avg([3,6,9,12].map(s=>central(s)));
    const center=avg([-8,-4,0].map(s=>central(s)));
    const side=avg([-8,-4,0].flatMap(s=>[-5,5].map(d=>value(s,d))));
    const after=avg([3,6,9].map(s=>central(s)));
    return {compact,terminal,center,side,after};
   }
   let metalContact=physicalGuard,terminalWire=physicalGuard,contactBothSides=physicalGuard,strictContact=physicalGuard;
   if(/^\d+$/.test(physicalGuard)&&physicalGuard!=='25'&&basePoint){
     const r=Math.hypot(...active.transform(...basePoint));
     const max=(r>.65&&r<.87)?.88:.40;
     const pool=ranked.filter(p=>Math.hypot(p.o.point[0]-basePoint[0],p.o.point[1]-basePoint[1])<=17);
     const original=pool.find(p=>p.score===physicalGuard);
     const entries=pool.map(p=>({p,bed:agreedWire(p.o.point,max),entry:appearanceEntry(p)}));
     const same=entries.find(p=>p.p.score===physicalGuard);
     const challenger=entries.filter(p=>p.bed&&p.bed!==physicalGuard&&p.p.score===p.bed)
        .sort((a,b)=>b.p.rank+1.3*b.entry.terminal+.9*b.entry.compact-
                    (a.p.rank+1.3*a.entry.terminal+.9*a.entry.compact))[0];
     if(d===0&&same&&agreedWire(basePoint,.40)===physicalGuard){
       const [vx,vy]=same.p.o.direction;
       const probes=[4,6,8,10].map(distance=>{
         const point=[basePoint[0]-vx*distance,basePoint[1]-vy*distance];
         return {point,bed:agreedWire(point,.40),
           path:newShaftPath({o:{point,direction:[vx,vy]}})};
       });
       const pick=probes.find(p=>p.bed&&p.bed!==physicalGuard&&p.path.contact>.6&&p.path.stop>.12&&
         probes.filter(q=>q.bed===p.bed&&q.path.contact>.45).length>=2);
       if(pick)strictContact=pick.bed;

     }
     if(challenger&&same&&original){
       const x=challenger.entry,y=same.entry;
       const fresh=newShaftPath(challenger.p), current=newShaftPath(same.p);
       if(d>0&&fresh.fresh>current.fresh+.12&&fresh.stop>.25&&fresh.contact>.8)strictContact=challenger.bed;

       const plausible=challenger.p.rank>=original.rank-.60&&x.center>=.24&&x.after<.38;
       if(plausible&&x.compact>y.compact+.17&&x.terminal>y.terminal-.04)metalContact=challenger.bed;
       if(plausible&&x.terminal>y.terminal+.18&&x.side<=y.side+.08)terminalWire=challenger.bed;
       if(plausible&&x.terminal+x.compact>=y.terminal+y.compact+.17)contactBothSides=challenger.bed;
       if(metalContact===terminalWire&&metalContact!==physicalGuard)strictContact=metalContact;

     }
   }
   const addsRing=/^\d+$/.test(immediateAndRing)&&/^[TD]/.test(occlusion);
   const replayBase=impactContact!==immediateAndRing?impactContact:addsRing?immediateAndRing:occlusion;
   let entryWire=replayBase,entryShaft=replayBase,entryConsensus=replayBase;
   const seed=ranked.find(p=>p.score===replayBase)||ranked[0];
   if(seed&&both){
     const pool=d>0&&(!item.dart||item.dart.size<850)?search(item,"occluded"):options;
     const entries=pool.filter(o=>Math.hypot(o.point[0]-seed.o.point[0],o.point[1]-seed.o.point[1])<=35).map(o=>{
       const a=fitA.transform(...o.point),b=fitB.transform(...o.point);
       const la=camera.scorePoint(...a).label,lb=camera.scorePoint(...b).label;
       if(la!==lb)return null;
       const ra=Math.hypot(...a),rb=Math.hypot(...b);
       const wedge=agreedWire(o.point,.46);
       const patch=appearanceEntry({o});
       const close=newShaftPath({o});
       const shaft=shaftEvidence(item,o,shaftWeights);
       const radial=la==='Miss'?Math.min(ra,rb)-1:
         la==='25'?Math.min(15.9/170-Math.max(ra,rb),Math.min(ra,rb)-6.35/170):0;
       const geometric=la==='Miss'||la==='25'?radial>.004:
         /^\d+$/.test(la)&&la!=='25'?wedge===la||o.label===la:o.label===la;
       const trace=patch.terminal*.8+close.contact*.4+close.fresh*.5-patch.side*.25;
       const shaftRank=predict(frozen,o.features)+1.3*shaft.score+trace;
       return {o,la,wedge,patch,close,shaft,radial,geometric,shaftRank};
     }).filter(Boolean).sort((a,b)=>b.shaftRank-a.shaftRank);
     const current=entries.find(p=>p.la===replayBase);
     const physical=entries.find(p=>p.geometric&&p.la!==replayBase&&p.patch.terminal>.18&&p.close.contact>.45&&
       (p.wedge===p.la||p.radial>.004||
          (/^[TD]/.test(replayBase)&&replayBase.slice(1)===p.la&&p.o.label===p.la)));
     const strong=entries.find(p=>p.geometric&&p.la!==replayBase&&p.close.fresh>.60&&p.shaft.score>.35&&p.close.stop>.14);
     if(physical&&(!current||physical.shaftRank>current.shaftRank+.06))entryWire=physical.la;
     if(strong&&(!current||strong.shaftRank>current.shaftRank+.13))entryShaft=strong.la;
     if(entryWire===entryShaft)entryConsensus=entryWire;
     if(entryConsensus===replayBase&&replayBase!=='Miss'&&physical?.la==='Miss'&&physical.radial>.012&&
       physical.shaftRank>=(current?.shaftRank??-Infinity)-.05)entryConsensus='Miss';

   }
   const sectors=['20','1','18','4','13','6','10','15','2','17','3','19','7','16','8','11','14','9','12','5'];
   const sectorDistance=(a,b)=>{const x=sectors.indexOf(a),y=sectors.indexOf(b);return x<0||y<0?99:Math.min(Math.abs(x-y),20-Math.abs(x-y));};
   const localBase=sectorDistance(replayBase,entryConsensus)===1&&arrivalFirst===entryConsensus?entryConsensus:replayBase;
   let whiteBed=localBase,innerWire=localBase,hiddenShaft=localBase;
   const origin=ranked.find(p=>p.score===localBase)||ranked[0];
   if(origin&&both){
     const point=origin.o.point, [vx,vy]=origin.o.direction;
     const radius=Math.hypot(...fitA.transform(...point));
     function localProbe(p,direction){
       const o={point:p,direction};
       const path=newShaftPath({o}), patch=appearanceEntry({o});
       const onA=fitA.transform(...p),onB=fitB.transform(...p);
       const label=camera.scorePoint(...onA).label;
       if(label!==camera.scorePoint(...onB).label)return null;
       return {label,p,path,patch,side:agreedWire(p,.56),
         radius:Math.hypot(...onA),
         rank:.8*path.fresh+.8*path.contact+.7*path.stop+.8*patch.terminal-.4*patch.side};
     }
     if(/^D/.test(localBase)&&entryConsensus===localBase.slice(1)){
       const label=localBase.slice(1), sector=sectors.indexOf(label);
       const candidates=ranked.filter(p=>p.score===label&&Math.hypot(p.o.point[0]-point[0],p.o.point[1]-point[1])<=35)
          .map(p=>localProbe(p.o.point,p.o.direction)).filter(p=>p?.label===label&&p.radius<.937)
          .sort((a,b)=>b.rank-a.rank);
       const candidate=candidates[0];
       if(sector%2===1&&candidate&&candidate.path.contact>.50&&candidate.patch.terminal>.23&&candidate.patch.side<.50){
          const i=Math.round(candidate.p[1])*width+Math.round(candidate.p[0]);
          if(fitA.empty[i]>145&&fitB.empty[i]>145)whiteBed=label;
       }
     }
     if(radius<.50&&/^\d+$/.test(localBase)&&localBase!=='25'){
       const probes=[];
       for(const along of [-12,-8,-4,0,4,8,12])
         for(const lateral of [-5,-2,0,2,5]){
           const p=[point[0]+vx*along-vy*lateral,point[1]+vy*along+vx*lateral];
           const probe=localProbe(p,[vx,vy]);
           if(probe)probes.push(probe);
         }
       const before=probes.filter(p=>p.label===localBase).sort((a,b)=>b.rank-a.rank)[0];
       const alternatives=probes.filter(p=>p.side===p.label&&sectorDistance(localBase,p.label)===1&&
         p.path.contact>.5&&p.patch.terminal>.18).sort((a,b)=>b.rank-a.rank);
       const tip=alternatives[0];
       if(tip&&(!before||tip.rank>before.rank+.13)&&alternatives.filter(p=>p.label===tip.label).length>=2)innerWire=tip.label;
     }
     if(d>0&&(first==='undetected'||first==='?'||!item.dart)&&/^\d+$/.test(localBase)){
       const previous=lastDart||item.before;
       function fresh(x,y){
         const ix=Math.round(x),iy=Math.round(y);
         if(ix<1||ix>=width-1||iy<1||iy>=height-1)return 0;
         const i=iy*width+ix, n=item.after[i], prior=item.prior[i], old=item.before[i];
         if((n-old)*(prior-old)<=0||(n-previous[i])*(n-old)<=0)return 0;
         return Math.min(1,Math.min(Math.abs(n-old),Math.abs(prior-old),Math.abs(n-previous[i]))/48);
       }
       const hypotheses=[];
       for(const o of ranked.slice(0,35)){
         const [x,y]=o.o.point, [dx,dy]=o.o.direction;
         for(const turn of [-.22,-.11,0,.11,.22]){
           const a=dx*Math.cos(turn)-dy*Math.sin(turn), b=dx*Math.sin(turn)+dy*Math.cos(turn);
           for(const extra of [-12,0,12,24]){
             const p=[x+a*extra,y+b*extra], probe=localProbe(p,[a,b]);
             if(!probe||!/^\d+$/.test(probe.label)||probe.label==='25')continue;
             const signal=(s,k)=>fresh(p[0]+a*s-b*k,p[1]+b*s+a*k);
             const line=[-58,-50,-42,-34,-26,-18].map(s=>Math.max(signal(s,0),signal(s,-1),signal(s,1))-
               .5*Math.max(signal(s,-5),signal(s,5)));
             const trace=line.reduce((u,v)=>u+v,0)/line.length;
             if(trace<.30)continue;
             const quality=trace*2.5+probe.rank*.48-Math.abs(extra)*.006-Math.abs(turn)*.12;
             hypotheses.push({...probe,quality});
           }
         }
       }
       hypotheses.sort((a,b)=>b.quality-a.quality);
       const tip=hypotheses[0], current=hypotheses.find(p=>p.label===localBase);
       if(tip&&tip.quality>(current?.quality??0)+.16)hiddenShaft=tip.label;
     }
   }

   

   let contactPoint=hiddenShaft, bullWire=hiddenShaft, bullWireStrict=hiddenShaft;
   const slot=sectors.indexOf(hiddenShaft.replace(/^D/,''));
   const initialTip=(item.dart?.tip&&hiddenShaft===first)?item.dart.tip:
      ranked.find(x=>x.score===hiddenShaft)?.o.point;
   if(both&&slot>=0&&initialTip){
     const r0=Math.hypot(...fitA.transform(...initialTip));
     const isDouble=hiddenShaft.startsWith('D');
     const inner=!isDouble&&r0<.34;
     const single=hiddenShaft.slice(1);
     const candidates=[];
     if(isDouble||inner){
       for(const base of ranked.slice(0,32)){
         if(Math.hypot(base.o.point[0]-initialTip[0],base.o.point[1]-initialTip[1])>32)continue;
         const [vx,vy]=base.o.direction;
         for(const advance of [-8,-4,0,4,8])for(const lateral of [-3,0,3]){
           const [x,y]=base.o.point;
           const point=[x+advance*vx-lateral*vy,y+advance*vy+lateral*vx];
           const pa=fitA.transform(...point),pb=fitB.transform(...point);
           const score=camera.scorePoint(...pa).label;
           if(score!==camera.scorePoint(...pb).label)continue;
           if(score!==hiddenShaft&&(isDouble?score!==single:sectorDistance(hiddenShaft,score)!==1))continue;
           const r=Math.hypot(...pa), rB=Math.hypot(...pb);
           const wedge=agreedWire(point,.40);
           if(inner&&score!==hiddenShaft&&wedge!==score)continue;
           if(isDouble&&score===single&&(Math.max(r,rB)>.943||Math.min(r,rB)<.68))continue;
           const p={o:{point,direction:[vx,vy]}};
           const ink=contact(p), shaft=newShaftPath(p), shape=appearanceEntry(p);
           const i=Math.round(point[1])*width+Math.round(point[0]);
           const bed=Math.min(fitA.empty[i],fitB.empty[i]);
           const strength=.9*ink.weight+.65*shape.terminal+.6*shaft.contact+.36*shaft.stop-.38*shape.side;
           candidates.push({score,point,r,bed,wedge,ink,shaft,shape,strength});
         }
       }
     }
     candidates.sort((a,b)=>b.strength-a.strength);
     const keep=candidates.find(p=>p.score===hiddenShaft);
     const alternative=candidates.find(p=>p.score!==hiddenShaft&&p.ink.tip>.33&&p.shape.terminal>.18&&p.shaft.contact>.49&&
       (!isDouble||(slot%2===1&&p.bed>128&&p.ink.forward<.32)));
     if(alternative&&keep&&alternative.strength>keep.strength+.13)contactPoint=alternative.score;
     // At the bull-side end of a wedge, relative brightness matters:
     // a metal tip can brighten black sisal as well as darken white sisal.
     if(!isDouble&&r0<.21&&d===0){
       function localChange(x,y){
         const px=Math.round(x),py=Math.round(y),i=py*width+px;
         const before=item.before[i], a=item.after[i]-before,b=item.prior[i]-before;
         if(!(a*b>0))return 0;
         const headroom=a>0?255-before:before;
         return Math.min(1,Math.min(Math.abs(a),Math.abs(b))/Math.max(26,headroom*.37));
       }
       const inner=[];
       for(const base of ranked.slice(0,22)){
         if(Math.hypot(base.o.point[0]-initialTip[0],base.o.point[1]-initialTip[1])>17)continue;
         const [vx,vy]=base.o.direction;
         for(const along of [-8,-6,-4,-2,0,2,4,6])for(const across of [-3,-1,0,1,3]){
           const [x,y]=base.o.point;
           const p=[x+vx*along-vy*across,y+vy*along+vx*across];
           const side=agreedWire(p,.21);
           if(!side||(side!==hiddenShaft&&sectorDistance(side,hiddenShaft)!==1))continue;
           const q=(a,b)=>localChange(p[0]+vx*a-vy*b,p[1]+vy*a+vx*b);
           const mean=xs=>xs.reduce((n,v)=>n+v,0)/xs.length;
           const contact=mean([-4,-2,0].map(a=>Math.max(q(a,0),q(a,-1),q(a,1))));
           const trailing=mean([-14,-11,-8,-6].map(a=>Math.max(q(a,0),q(a,-1),q(a,1))));
           const ahead=mean([3,5,7,9].map(a=>Math.max(q(a,0),q(a,-1),q(a,1))));
           const flank=mean([-4,-2,0].flatMap(a=>[q(a,-4),q(a,4)]));
           const score=contact+.40*trailing-.75*ahead-.55*flank;
           const path=newShaftPath({o:{point:p,direction:[vx,vy]}});
           inner.push({side,p,score,contact,trailing,ahead,flank,path});
         }
       }
       inner.sort((a,b)=>b.score-a.score);
       const original=inner.find(c=>c.side===hiddenShaft);
       const other=inner.find(c=>c.side!==hiddenShaft&&c.contact>.49&&c.trailing>.43&&c.path.fresh>.65);
       if(other&&(!original||other.score>original.score+.055))bullWire=other.side;
       if(other&&other.ahead<.31&&(!original||other.score>original.score+.14||
          (other.score>original.score+.02&&other.contact>original.contact+.07)))bullWireStrict=other.side;

     }

   }
   const keepDouble=/^D/.test(hiddenShaft)&&contactPoint===hiddenShaft.slice(1);
   if(keepDouble){bullWire=contactPoint;bullWireStrict=contactPoint;}

  function contactByBed(point, direction, surface) {
    const [x, y] = point, [vx, vy] = direction;
    function signal(along, across) {
      const column = Math.round(x + vx * along - vy * across);
      const row = Math.round(y + vy * along + vx * across);
      if (column < 0 || column >= width || row < 0 || row >= height) return 0;
      const i = row * width + column;
      if (before.flight[i] > 48) return 0;
      const current = after[i] - before[i], settled = prior[i] - before[i];
      if (current * settled <= 0 || (surface === "light" && current > 0)) return 0;
      const reference = current < 0 ? before[i] : 255 - before[i];
      return Math.min(1, Math.max(0, Math.min(Math.abs(current), Math.abs(settled)) - 7) /
        Math.max(23, reference * .36));
    }
    const middle = along => Math.max(signal(along, -1), signal(along, 0), signal(along, 1));
    const average = values => values.reduce((a, b) => a + b, 0) / values.length;
    const contact = average([-4, -2, 0].map(middle));
    const shaft = average([-15, -12, -9, -6].map(middle));
    const ahead = average([3, 5, 7, 9].map(middle));
    const flank = average([-4, -2, 0].flatMap(along => [signal(along, -4), signal(along, 4)]));
    return { contact, shaft, ahead, flank, evidence: contact + .32 * shaft - .78 * ahead - .50 * flank };
  }

  function localSurface(point, board) {
    const [x,y] = board.transform(...point);
    const angle = Math.atan2(x,-y), step = Math.PI / 10;
    const wedge = Math.round(angle / step);
    const neighbour = wedge + (angle >= wedge * step ? 1 : -1);
    const r = Math.hypot(x,y);
    const sampleRadius = r < .50 ? Math.max(.20,r) : r > .90 ? .87 : r > .54 && r < .67 ? .71 : r;
    const sample = (angle, radius) => {
      const [px,py] = board.project(Math.sin(angle) * radius,-Math.cos(angle) * radius).map(Math.round);
      return board.empty[py * width + px];
    };
    const levels = index => [-.018,0,.018].map(delta => sample(index * step,sampleRadius + delta)).sort((a,b)=>a-b)[1];
    const own = levels(wedge), adjacent = levels(neighbour);
    if (!Number.isFinite(own+adjacent) || Math.abs(own-adjacent) < 45) return null;
    return own > adjacent ? "light" : "dark";
  }

  let lightScore = bullWireStrict, lightTip;
  if (both && ranked.length && bullWireStrict !== "Miss" && bullWireStrict !== "25" && bullWireStrict !== "Bull") {
    const start = ranked.find(candidate => candidate.score === bullWireStrict) || ranked[0];
    const currentBed = bullWireStrict.replace(/^[TD]/,"");
    const options = [];
    for (const source of ranked.slice(0, 38)) {
      if (Math.hypot(source.o.point[0]-start.o.point[0],source.o.point[1]-start.o.point[1]) > 24) continue;
      const direction = source.o.direction;
      const [vx,vy] = direction;
      for (const along of [-6,-3,0,3,6]) for (const across of [-2,0,2]) {
        const point = [source.o.point[0]+vx*along-vy*across,source.o.point[1]+vy*along+vx*across];
        const a = actualRingOffsets(point,fitA), b = actualRingOffsets(point,fitB);
        const hasRing = a && b && a.score === b.score && Math.min(a.distance,b.distance) >= .003;
        const ga = camera.scorePoint(...fitA.transform(...point)).label;
        const gb = camera.scorePoint(...fitB.transform(...point)).label;
        const side = agreedWire(point,.88);
        const label = hasRing ? a.score : ga === gb && !/^[TD]/.test(ga) ? ga : null;
        if (!label || label === "Miss" || label === "25" || label === "Bull") continue;
        if (label !== bullWireStrict) {
          const sector = label.replace(/^[TD]/,"");
          if (sector !== currentBed && (sectorDistance(sector,currentBed) !== 1 ||
              (!hasRing && side !== label))) continue;
          if ((/^[TD]/.test(label) || /^[TD]/.test(bullWireStrict)) && !hasRing) continue;
        }
        const surface = /^[TD]/.test(label) ? "ring" : localSurface(point,fitA);
        if (!surface || (surface !== "ring" && localSurface(point,fitB) !== surface)) continue;
        const cue = contactByBed(point,direction,surface);
        const track = newShaftPath({o:{point,direction}});
        if (cue.shaft < .34 || track.contact < .40 || cue.ahead > .43) continue;
        const rank = cue.evidence + .32 * track.fresh + .30 * track.stop +
          (surface === "light" && cue.contact >= .55 ? .07 : 0);
        options.push({label,point,surface,cue,track,rank,hasRing});
      }
    }
    options.sort((a,b)=>b.rank-a.rank);
    const keep = options.find(option=>option.label===bullWireStrict);
    const other = options.find(option=>option.label!==bullWireStrict && option.cue.contact >= .42 &&
      option.track.stop >= .18 && (option.surface !== "dark" || option.track.fresh >= .70));
    if (other && keep) {
      const changedSector=other.label.replace(/^[TD]/,"")!==currentBed;
      const margin = changedSector ? .20 : .16;
      const single = /^\d+$/.test(other.label) && other.label !== "25";
      const canCorrect = single && (/^\d+$/.test(bullWireStrict) || bullWireStrict === "D" + other.label);
      if (canCorrect && other.rank > keep.rank + margin + .08 && other.cue.ahead < .28) {
        lightScore = other.label;
        lightTip = other.point;
      }
    }
  }

  let wireScore = lightScore, wireTip = lightTip;
  if (both && /^T\d+$/.test(lightScore)) {
    const single = lightScore.slice(1);
    const trebleAnchor = ranked.find(candidate => candidate.score === lightScore);
    const contacts = [];
    if (trebleAnchor) for (const candidate of ranked.slice(0, 70)) {
      const [x,y] = candidate.o.point, [vx,vy] = candidate.o.direction;
      if (Math.hypot(x-trebleAnchor.o.point[0],y-trebleAnchor.o.point[1]) > 38) continue;
      for (const along of [-8,-4,0,4,8,12]) for (const side of [-2,0,2]) {
        const point = [x+vx*along-vy*side,y+vy*along+vx*side];
        const first = actualRingOffsets(point,fitA);
        const second = actualRingOffsets(point,fitB);
        if (!first || !second || first.score !== second.score ||
            ![lightScore,single].includes(first.score) ||
            Math.min(first.distance,second.distance) < .006) continue;
        const surface = first.score === lightScore ? "ring" : localSurface(point,fitA);
        if (!surface || (surface !== "ring" && localSurface(point,fitB) !== surface)) continue;
        const endpoint = contactByBed(point,candidate.o.direction,surface);
        const shape = appearanceEntry({o:{point,direction:candidate.o.direction}});
        const shaft = newShaftPath({o:{point,direction:candidate.o.direction}});
        const ink = contact({o:{point,direction:candidate.o.direction}});
        if (endpoint.shaft < .33 || shaft.fresh < .40 || endpoint.ahead > .45) continue;
        const quality = endpoint.evidence + .42*shaft.stop + .34*shaft.fresh + .30*ink.weight;
        contacts.push({point,label:first.score,surface,quality,endpoint,shape,shaft,ink,
          distance:Math.min(first.distance,second.distance),radius:first.radius});
      }
    }
    contacts.sort((a,b)=>b.quality-a.quality);
    const ring = contacts.find(candidate=>candidate.label===lightScore);
    const bed = contacts.find(candidate=>candidate.label===single && candidate.endpoint.contact>=.48 &&
      candidate.shaft.stop>=.20 && candidate.endpoint.ahead<.29);
    if (bed && ring) {
      if (ring.endpoint.contact < .48 && bed.quality > ring.quality + .20 &&
          bed.endpoint.contact > ring.endpoint.contact + .06) {
        wireScore=single;
        wireTip=bed.point;
      }
    }
  }

  function flightFellAway() {
    const moments = [12,45,78,150,200,300,420,450,600,620,750,900,1050,1200]
      .map(time=>({time,frame:frameAt(time)})).filter(moment=>moment.frame);
    let peak=0, departed=0, largeFlight, falling=false;
    for(const {time,frame} of moments){
      const pixels = newFlight(before,frame,width);
      const size = pixels?.length || 0;
      if(size>peak)peak=size;
      if(size>=Math.max(90,before.length*.00012)&&size>=peak*.4){
        const [x,y]=axisOf(pixels);
        if(largeFlight && time-largeFlight.time<=240 && y-largeFlight.y>=12 &&
          Math.hypot(x-largeFlight.x,y-largeFlight.y)>=17)falling=true;
        largeFlight={x,y,time};
      }
      if(time>=450 && size<peak*.25)departed++;
      else if(time>=450)departed=0;
    }
    return {possible:falling && peak>=Math.max(90,before.length*.00012) && departed>=3,falling,peak,departed};
  }
  const bounce = flightFellAway();

  let trainedLabel = wireScore, trainedTip = wireTip;
  if (both && !bounce.possible && ranked.length) {
    const original = ranked.find(candidate=>candidate.score===wireScore) || ranked[0];
    const nearby = options.filter(option=>Math.hypot(option.point[0]-original.o.point[0],
      option.point[1]-original.o.point[1])<=34);
    const candidates = nearby.map(option=>{
      const inputs = poseTipFeatures(item,option,active,width);
      if(!inputs?.every(Number.isFinite))return null;
      const first=actualRingOffsets(option.point,fitA), second=actualRingOffsets(option.point,fitB);
      const strongRing=first&&second&&first.score===second.score&&Math.min(first.distance,second.distance)>=.006;
      const a=camera.scorePoint(...fitA.transform(...option.point)).label;
      const b=camera.scorePoint(...fitB.transform(...option.point)).label;
      if(!strongRing&&a!==b)return null;
      const label=strongRing?first.score:a;
      const surface=/^[TD]/.test(label)?"ring":localSurface(option.point,fitA);
      const cue=contactByBed(option.point,option.direction,surface);
      const shaft=newShaftPath({o:option});
      if(cue.contact<.28 || cue.shaft<.30 || shaft.stop<.10)return null;
      return {label,point:option.point,rank:predict(entryWeights,inputs),cue,shaft,strongRing:Boolean(strongRing),surface};
    }).filter(Boolean).sort((a,b)=>b.rank-a.rank);
    const winner=candidates[0], existing=candidates.find(candidate=>candidate.label===wireScore);
    if(winner && existing && winner.label!==wireScore){
      // Restrict this ranker to a well-supported tip outside the treble
      // wires in the same sector. A competing sector needs independent evidence.
      if (wireScore === "T" + winner.label && winner.strongRing &&
          winner.rank > existing.rank + .9 && winner.cue.ahead < .18) {
        trainedLabel=winner.label;
        trainedTip=winner.point;
      }
    }
  }

  let scoredTip = trainedTip || ranked.find(candidate=>candidate.score===bullWireStrict)?.o.point || selected;
  let geometryLabel = trainedLabel;
  if (both && scoredTip && /^D\d+$/.test(trainedLabel)) {
    const single = trainedLabel.slice(1);
    const a=fitA.transform(...scoredTip), b=fitB.transform(...scoredTip);
    const inside = Math.max(Math.hypot(...a),Math.hypot(...b)) < 160/170;
    const matching = camera.scorePoint(...a).label===single && camera.scorePoint(...b).label===single &&
      camera.scorePoint(...active.transform(...scoredTip)).label===single;
    if (inside && matching) geometryLabel = single;
  }

  // A coarse tip can lie beyond the scoring face while the fresh shaft
  // ends at a double. Search back along that shaft before accepting a miss.
  if (both && !bounce.possible && geometryLabel === "Miss" && scoredTip) {
    const pool=search(item,"outerRecovery");
    const endpoints=[];
    for(const option of pool){
      const first=actualRingOffsets(option.point,fitA);
      const second=actualRingOffsets(option.point,fitB);
      if(!first||!second||first.score!==second.score||!/^D/.test(first.score)||
          Math.min(first.distance,second.distance)<.006)continue;
      const label=first.score;
      const inputs=poseTipFeatures(item,option,active,width);
      if(!inputs?.every(Number.isFinite))continue;
      const cue=contactByBed(option.point,option.direction,"ring");
      const shaft=newShaftPath({o:option});
      const score=predict(entryWeights,inputs)+1.6*cue.evidence+.55*shaft.fresh+.55*shaft.stop;
      endpoints.push({label,point:option.point,cue,shaft,score});
    }
    endpoints.sort((a,b)=>b.score-a.score);
    const qualified=endpoints.filter(endpoint=>endpoint.cue.contact >= .57 && endpoint.cue.shaft >= .41 &&
      endpoint.cue.ahead < .13 && endpoint.shaft.stop > .36 && endpoint.shaft.fresh > .64);
    const best=qualified[0];
    const competing=qualified.find(endpoint=>endpoint.label!==best?.label);
    if (best && (!competing || best.score>competing.score+.24)) {
      geometryLabel=best.label;
      scoredTip=best.point;
    }
  }

  if (both && !bounce.possible && scoredTip && /^(T)?(?:[1-9]|1[0-9]|20)$/.test(geometryLabel)) {
    const single=geometryLabel.replace(/^T/,""), treble="T"+single;
    const candidates=[];
    function freshPixel(x,y){
      const col=Math.round(x), row=Math.round(y);
      if(col<1||col>=width-1||row<1||row>=height-1)return 0;
      const i=row*width+col, old=before[i], next=after[i];
      const a=next-old,b=prior[i]-old,previous=next-settled[i];
      if(a*b<=0||a*previous<=0||before.flight[i]>45)return 0;
      return Math.min(1,Math.max(0,Math.min(Math.abs(a),Math.abs(b),Math.abs(previous))-8)/
        Math.max(25,(a>0?255-old:old)*.34));
    }
    const mean=items=>items.reduce((sum,value)=>sum+value,0)/items.length;
    for(const option of options){
      const [x,y]=option.point,[vx,vy]=option.direction;
      const along=(x-scoredTip[0])*vx+(y-scoredTip[1])*vy;
      const across=Math.abs((y-scoredTip[1])*vx-(x-scoredTip[0])*vy);
      if(Math.hypot(x-scoredTip[0],y-scoredTip[1])>27)continue;
      const first=actualRingOffsets(option.point,fitA),second=actualRingOffsets(option.point,fitB);
      if(!first||!second||first.score!==second.score||![single,treble].includes(first.score)||
        Math.min(first.distance,second.distance)<.004)continue;
      let strongest;
      for(const angle of [-.16,-.08,0,.08,.16]){
        const a=vx*Math.cos(angle)-vy*Math.sin(angle),b=vx*Math.sin(angle)+vy*Math.cos(angle);
        const sample=(step,side)=>freshPixel(x+a*step-b*side,y+b*step+a*side);
        const row=step=>Math.max(sample(step,-1),sample(step,0),sample(step,1));
        const ending=mean([-4,-2,0].map(row));
        const support=[-26,-22,-18,-14,-10,-6].map(row);
        const continuity=support.filter(v=>v>.28).length/support.length;
        const beyond=mean([2,4,6,9].map(row));
        const sides=mean([-14,-9,-4,0].flatMap(step=>[sample(step,-5),sample(step,5)]));
        const rank=1.15*ending+.50*mean(support)+.45*continuity-1.35*beyond-.65*sides;
        if(!strongest||rank>strongest.rank)strongest={rank,ending,continuity,beyond,sides};
      }
      candidates.push({point:option.point,label:first.score,...strongest,along,across,radius:first.radius,distance:first.distance});
    }
    candidates.sort((a,b)=>b.rank-a.rank);
    const keep=candidates.find(candidate=>candidate.label===geometryLabel);
    const other=candidates.find(candidate=>candidate.label!==geometryLabel && candidate.along>=4 &&
      candidate.across<=10 && candidate.ending>.55 && candidate.continuity>=.66 && candidate.beyond<.23);
    if(keep&&other){
      const endsSooner = other.rank > keep.rank - .06 && other.beyond < keep.beyond - .12;
      const narrowerTreble = other.label === treble && other.beyond < .06 &&
        keep.sides - other.sides > .13 && other.rank > keep.rank - .16 && other.ending > .65;
      if (endsSooner || narrowerTreble) {
        geometryLabel=other.label;
        scoredTip=other.point;
      }
    }
  }

  if(both && !bounce.possible && scoredTip && geometryLabel!=="Bull" && geometryLabel!=="25"){
    const originalBed=geometryLabel.replace(/^[TD]/,"");
    const pool=[];
    for(const option of options){
      const point=option.point, [vx,vy]=option.direction;
      if(Math.hypot(point[0]-scoredTip[0],point[1]-scoredTip[1])>29)continue;
      const first=actualRingOffsets(point,fitA),second=actualRingOffsets(point,fitB);
      const room=first&&second&&first.score===second.score&&Math.min(first.distance,second.distance)>.005;
      const a=camera.scorePoint(...fitA.transform(...point)).label;
      const b=camera.scorePoint(...fitB.transform(...point)).label;
      if(!room&&a!==b)continue;
      const label=room?first.score:a,bed=label.replace(/^[TD]/,"");
      if(label!==geometryLabel&&bed!==originalBed&&sectorDistance(bed,originalBed)!==1&&label!=="Miss")continue;
      const surface=/^[TD]/.test(label)?"ring":localSurface(point,fitA);
      const cameFromSamePoint=visit.entryPoints.some(entry=>Math.hypot(entry[0]-point[0],entry[1]-point[1])<8);
      const appearance=contactByBed(point,option.direction,surface);
      function darkening(along,across){
        const x=Math.round(point[0]+vx*along-vy*across),y=Math.round(point[1]+vy*along+vx*across);
        if(x<0||x>=width||y<0||y>=height)return 0;
        const i=y*width+x, old=before[i];
        if(old<36 || before.flight[i]>45)return 0;
        return Math.min(1,Math.max(0,Math.min(old-after[i],old-prior[i])-8)/Math.max(24,old*.37));
      }
      const middle=offset=>Math.max(darkening(offset,-1),darkening(offset,0),darkening(offset,1));
      const mean=values=>values.reduce((a,b)=>a+b,0)/values.length;
      const dark=mean([-2,0,1].map(middle));
      const ahead=mean([3,5,8].map(middle));
      const flank=mean([-2,0,1].flatMap(offset=>[darkening(offset,-3),darkening(offset,3)]));
      const path=newShaftPath({o:option});
      const rank=appearance.evidence + .7*path.fresh + .56*path.stop + .46*(dark-ahead-flank) -
        (cameFromSamePoint?.55:0);
      pool.push({label,point,surface,rank,dark,ahead,flank,path,appearance,old:cameFromSamePoint,room:Boolean(room)});
    }
    pool.sort((a,b)=>b.rank-a.rank);
    const keep=pool.find(x=>x.label===geometryLabel);
    const alternative=pool.find(x=>x.label!==geometryLabel&&!x.old&&x.path.fresh>.55&&x.path.stop>.20&&
      x.appearance.ahead<.30&&x.appearance.contact>.43);
    if(keep&&alternative){
      const oldTip=visit.entryPoints.some(point=>Math.hypot(point[0]-scoredTip[0],point[1]-scoredTip[1])<10);
      const distinctSingle=oldTip && /^T/.test(keep.label) && /^\d+$/.test(alternative.label) &&
        alternative.dark>keep.dark+.22 && alternative.rank>keep.rank+.15;
      const outsideDouble=alternative.label==="Miss" && /^D/.test(keep.label) && alternative.room &&
        keep.dark<.12 && alternative.dark>.44 && alternative.rank>keep.rank-.22;
      if(distinctSingle || outsideDouble){
        geometryLabel=alternative.label;
        scoredTip=alternative.point;
      }
    }
  }
  if(!bounce.possible && scoredTip && geometryLabel!=="Miss")visit.entryPoints.push(scoredTip);

  if(selected)seen.push(selected);
  visit.previousDartFrame=after;
  visit.darts++;
  return { label:bounce.possible ? "Possible bounce-out" : geometryLabel, tip:scoredTip,
    flightPoints:item.dart?.flightPoints };
}
const api={ createVisit, detect, calibrateFrame, cameraFrame };
if(typeof module==="object"&&module.exports)module.exports=api;
else window.ONMCameraDetector=api;
})();
