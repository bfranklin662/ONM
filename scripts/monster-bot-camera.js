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

  function boardCrop(anchors, width, height) {
    const project = fitPerspective(boardAnchors, anchors);
    if (!project) return null;
    // Include the number ring outside the scoring doubles.
    const outline = Array.from({ length: 64 }, (_, i) => {
      const angle = i * Math.PI / 32;
      return project(1.37 * Math.cos(angle), 1.37 * Math.sin(angle));
    });
    if (outline.some(point => !point.every(Number.isFinite))) return null;
    const left = Math.max(0, Math.floor(Math.min(...outline.map(([x]) => x))));
    const top = Math.max(0, Math.floor(Math.min(...outline.map(([, y]) => y))));
    const right = Math.min(width, Math.ceil(Math.max(...outline.map(([x]) => x))));
    const bottom = Math.min(height, Math.ceil(Math.max(...outline.map(([, y]) => y))));
    if (right <= left || bottom <= top) return null;
    return { left, top, width: right - left, height: bottom - top, outline };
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
    if (g >= 38 && g > Math.max(r * 1.18, b * 1.12)) return -1;
    return 0;
  }

  function scoreCameraTip(point, transform, empty, width, project) {
    const [boardX, boardY] = transform(...point);
    const score = scorePoint(boardX, boardY);
    const radius = Math.hypot(boardX, boardY) * 170;
    const nearTreble = radius >= 94 && radius <= 112;
    const nearDouble = radius >= 157 && radius <= 175;
    if (!nearTreble && !nearDouble && radius > 22 && radius < 156 && project && empty?.ringColour) {
      const angle = Math.atan2(boardX, -boardY);
      const step = Math.PI / 10, centre = Math.round(angle / step) * step;
      const fromCentre = angle - centre;
      if (Math.abs(fromCentre) >= step * .24) {
        const neighbour = centre + Math.sign(fromCentre) * step;
        const lightAt = ([x, y]) => empty[Math.round(y) * width + Math.round(x)];
        const sample = a => lightAt(project(Math.sin(a) * radius / 170, -Math.cos(a) * radius / 170));
        const here = lightAt(point), first = sample(centre), second = sample(neighbour);
        if (Math.abs(first - second) >= 55 && Math.abs(here - second) < 32 &&
            Math.abs(here - first) > 50 && !empty.ringColour[Math.round(point[1]) * width + Math.round(point[0])]) {
          return scorePoint(Math.sin(neighbour) * radius / 170, -Math.cos(neighbour) * radius / 170);
        }
      }
    }
    if ((!nearTreble && !nearDouble) || !empty?.ringColour) return score;
    const angle = Math.atan2(boardX, -boardY);
    const wedge = (Math.round(angle / (Math.PI / 10)) + 20) % 20;
    const colour = wedge % 2 ? -1 : 1;
    const [x, y] = point.map(Math.round);
    let matches = 0;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (x + dx >= 0 && x + dx < width && y + dy >= 0 &&
            empty.ringColour[(y + dy) * width + x + dx] === colour) matches++;
      }
    }
    const centreMatches = empty.ringColour[y * width + x] === colour;
    if (matches < 6 && !(centreMatches && matches >= 4)) return score;
    const multiplier = nearTreble ? 3 : 2;
    return { value: wedges[wedge] * multiplier, label: (nearTreble ? "T" : "D") + wedges[wedge] };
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
      for (const [x, y, colour, inside] of probes) {
        const depth = 1 + px * x + py * y;
        const ix = Math.round(x0 + (ax * x + bx * y) / depth);
        const iy = Math.round(y0 + (ay * x + by * y) / depth);
        if (ix < 0 || ix >= width || iy < 0 || iy >= height) continue;
        const found = colours[iy * width + ix];
        if (inside) score += found === colour ? 3 : found ? -3 : 0;
        else if (found) score -= 1;
      }
      return score;
    }
    let model, best = -Infinity;
    const steps = [rx * .026, ry * .026, rx * .038, ry * .06, rx * .06, ry * .038, .042, .042];
    // Several perspective seeds keep the fit from locking on to one ring
    // quadrant when the opposite edge is foreshortened.
    for (const [pitch, roll] of [[0, 0], [-.08, .09], [.08, -.09], [-.08, -.09], [.08, .09]]) {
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
    return boardAnchors.map(([x, y]) => {
      const depth = 1 + px * x + py * y;
      return [x0 + (ax * x + bx * y) / depth, y0 + (ay * x + by * y) / depth];
    });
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
    grey.colour = new Uint8Array(grey.length);
    grey.flight = new Uint8Array(grey.length);
    grey.ringColour = new Int8Array(grey.length);
    for (let i = 0; i < grey.length; i++) {
      const r = data[4 * i], g = data[4 * i + 1], b = data[4 * i + 2];
      grey[i] = (3 * r + 6 * g + b) / 10;
      grey.colour[i] = Math.max(r, g, b) - Math.min(r, g, b);
      grey.flight[i] = Math.max(0, Math.min(r, g) - b);
      grey.ringColour[i] = boardColour(r, g, b);
    }
    return grey;
  }

  function newFlight(before, after, width) {
    if (!before.flight || !after.flight) return null;
    const bright = new Set();
    for (let i = 0; i < after.length; i++) {
      // High-visibility yellow flights stand out from the scoring rings.
      if (after.flight[i] > 48 && after.flight[i] - before.flight[i] > 30) bright.add(i);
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
    let last = 0, supported = 0, lastEvidence = 0, obscured = false, exposedRows = 0;
    for (let along = 2; along <= (high - low) * .9; along += 2) {
      const x = sx + along * vx, y = sy + along * vy;
      let votes = 0, occlusionVotes = 0;
      for (let across = -3; across <= 3; across++) {
        const px = Math.round(x - vy * across), py = Math.round(y + vx * across);
        if (px < 0 || px >= width || py < 0 || py * width >= after.length) continue;
        const i = py * width + px;
        if (before.flight[i] > 48 && after.flight[i] > 48) occlusionVotes++;
        const change = after[i] - before[i] - offset, earlier = previous[i] - before[i] - earlierOffset;
        if (change * earlier > 0 && Math.min(Math.abs(change), Math.abs(earlier)) >= 15) votes++;
      }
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
    const visibleTip = obscured ? exposedRows >= 3 : supported >= 8;
    return visibleTip && last >= 22 ? [sx + vx * last, sy + vy * last] : null;
  }

  function findFlightDart(before, after, mask, width, previous = after) {
    const points = newFlight(before, after, width);
    if (!points) return null;
    const [x, y] = axisOf(points);
    return { centre: [x, y], size: points.length, flightPoints: points, tip: traceFlightTip(points, before, after, width, previous, mask) };
  }

  function flightRemoved(reference, current, width, empty) {
    let visible = 0;
    for (const [x, y] of reference) {
      let found = false;
      for (let dy = -4; dy <= 4 && !found; dy += 2) {
        for (let dx = -4; dx <= 4; dx += 2) {
          const px = x + dx, py = y + dy;
          const pixel = py * width + px;
          if (px >= 0 && px < width && py >= 0 && current.flight[pixel] > 48 &&
              current.flight[pixel] - (empty?.flight[pixel] || 0) > 26) {
            found = true;
            break;
          }
        }
      }
      if (found) visible++;
    }
    return visible < reference.length * .2;
  }

  function repeatsDart(dart, previous) {
    if (!dart.tip || !previous.tip ||
        Math.hypot(dart.tip[0] - previous.tip[0], dart.tip[1] - previous.tip[1]) > 22) return false;
    if (!dart.flightPoints || !previous.flightPoints) {
      return Math.hypot(dart.tip[0] - previous.tip[0], dart.tip[1] - previous.tip[1]) <= 8;
    }

    let overlap = 0, samples = 0;
    for (let i = 0; i < dart.flightPoints.length; i += 10) {
      const [x, y] = dart.flightPoints[i];
      samples++;
      if (previous.flightPoints.some(([px, py]) => Math.abs(px - x) <= 8 && Math.abs(py - y) <= 8)) overlap++;
    }
    return samples > 0 && overlap >= samples * .72;
  }

  function inspectImpact(scan, baseline, current, previous, mask, width, now) {
    const dart = findFlightDart(baseline, current, mask, width, previous);
    const size = dart?.size || 0;
    scan.largestFlight = Math.max(scan.largestFlight || 0, size);
    // A small change can remain where a seated dart wobbled on impact.
    // Count the transient flight as gone once its visible area collapses.
    scan.clearFrames = size < scan.largestFlight * .25 ? scan.clearFrames + 1 : 0;
    const prior = scan.candidate;
    scan.candidate = dart;
    if (now >= scan.started + 1050) {
      return { possibleBounce: scan.largestFlight >= Math.max(90, current.length * .00012) && scan.clearFrames >= 3, nearbyFlight: dart?.centre };
    }
    if (now >= scan.started + 230 && dart?.tip && prior?.tip &&
        Math.hypot(dart.tip[0] - prior.tip[0], dart.tip[1] - prior.tip[1]) < 5) {
      return { tip: dart.tip, flightPoints: dart.flightPoints };
    }
    return null;
  }

  function findDart(before, after, mask, width, previous = after, afterImpact = false) {
    const flight = findFlightDart(before, after, mask, width, previous);
    if (flight) return flight;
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
    module.exports = { analyseBoard, calibrate, scorePoint, findDart, isImpact, cameraFrame, findFlightDart, inspectImpact, flightRemoved, scoreCameraTip, boardCrop, repeatsDart };
    return;
  }

  const scorer = window.ONMMonsterScorer;
  if (!scorer || new URLSearchParams(location.search).get("casual") !== "1") return;
  const $ = id => document.getElementById(id);
  const panel = $("botCameraPanel"), video = $("botCameraVideo"), canvas = $("botCameraCanvas");
  const context = canvas.getContext("2d", { willReadFrequently: true });
  const status = $("botCameraStatus"), total = $("botCameraTotal");
  const setup = $("botCameraSetup"), miss = $("botCameraMiss");
  const hitList = $("botCameraHits"), editor = $("botCameraEditor"), editInput = $("botCameraEditValue");
  const cameraToggle = $("botCameraToggle");
  const impactButton = $("botCameraImpact");
  const settings = $("botCameraSettings"), settingsToggle = $("botCameraSettingsToggle");
  const calibration = $("botCameraCalibration"), calibrationMessage = $("botCameraCalibrationMessage");
  const preview = $("botCameraPreview"), readout = $("botCameraReadout");
  let active = false, stream, timer, request = 0, transform, mask, dartMask, emptyBoard, baseline, candidate, previousFrame;
  let points = [], hits = [], stableFrames = 0, awaitingClear = false, submissionFailed = false;
  let unclearDart = null, waitingForTurn = false, lastVideoTime, clearFrames = 0;
  let editIndex = -1, suggestedHit, pendingCorrection = null, submitAt = Infinity, lastAnalysis = -Infinity, moved = false, movementSuspected = false, alignmentFailures = 0, nextAlignmentCheck = 0;
  let calibrationOpen = false, calibrationEnds = Infinity, nextEmptyRefresh = 0;
  let calibrationOutline = [], lastOccupied, alignmentFrame, project, shiftedOutline;

  const Audio = window.AudioContext || window.webkitAudioContext;
  const detection = $("botCameraDetection");
  const impactStatus = $("botCameraImpactStatus");
  let impactPreferred = true, impactHeard = false, impactReadyAt = Infinity;
  let impactStream, impactContext, impactLoop, impactRequest = 0, impactScan, lastCameraFrame = 0;
  let lastImpact = -Infinity, queuedImpact = null, unresolvedImpact = false;

  function stopImpact() {
    impactRequest++;
    if (impactLoop != null) cancelAnimationFrame(impactLoop);
    impactLoop = null;
    impactStream?.getTracks().forEach(track => track.stop());
    impactContext?.close().catch(() => {});
    impactStream = impactContext = null;
    impactScan = queuedImpact = null;
    impactHeard = false;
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
        const solidImpact = peak >= Math.max(.075, 8 * background) &&
          rms >= Math.max(.012, 3 * background) && peak >= 1.85 * rms;
        const impact = now >= warmup && (isImpact(peak, rms, background) || solidImpact);
        if (!impact) background += .04 * (rms - background);
        if (impact && !calibrationOpen && now >= impactReadyAt && now - lastImpact >= 380 &&
            baseline && !awaitingClear && !submissionFailed && pendingCorrection === null &&
            hits.length < 3 && scorer.voiceReady() && !moved && editIndex < 0) {
          lastImpact = now;
          if (impactScan) queuedImpact ??= now;
          else beginImpact(now);
        }
        if (impactScan && now - lastCameraFrame >= 55) capture();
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

  function beginImpact(now) {
    impactScan = { started: now, clearFrames: 0 };
    impactHeard = true;
    showDetection(`Dart ${hits.length + 1} · Sharp sound detected. Checking for a dart…`);
  }

  function readyForImpact() {
    impactHeard = false;
    lastImpact = -Infinity;
    queuedImpact = null;
    unresolvedImpact = false;
    impactReadyAt = performance.now() + 700;
    showDetection(impactStream ? "Listening for a possible dart impact…" : "");
  }

  function renderHits() {
    hitList.innerHTML = Array.from({ length: 3 }, (_, i) => {
      const hit = hits[i];
      const canRecord = baseline && !calibrationOpen && !awaitingClear && !waitingForTurn && i <= hits.length;
      const canCorrect = hit && awaitingClear && !scorer.voiceCheckoutPending();
      const editable = Boolean(stream && !submissionFailed && !moved && (canRecord || canCorrect));
      const label = hit ? (hit.estimated ? "~" : "") + hit.label : unresolvedImpact && i === hits.length ? "?" : "–";
      return `<button type="button" data-camera-dart="${i}" aria-label="${hit ? "Edit" : "Enter"} dart ${i + 1}: ${label}" ${editable ? "" : "disabled"}>${label}</button>`;
    }).join("");
    total.textContent = hits.reduce((sum, hit) => sum + hit.value, 0);
    miss.disabled = calibrationOpen || !baseline || awaitingClear || submissionFailed || hits.length >= 3 || waitingForTurn || moved;
  }

  function showCalibration(open) {
    calibrationOpen = open;
    calibrationEnds = Infinity;
    calibration.hidden = !open;
    preview.setAttribute("data-calibrating", String(open));
    panel.setAttribute("data-calibrating", String(open));
    calibration.setAttribute("data-success", "false");
    calibrationMessage.textContent = "Calibrating your camera and board";
  }

  function cropPreview() {
    const crop = boardCrop(points, canvas.width, canvas.height);
    if (!crop) return;
    calibrationOutline = crop.outline;
    const polygon = crop.outline.map(([x, y]) => `${100 * (x - crop.left) / crop.width}% ${100 * (y - crop.top) / crop.height}%`).join(",");
    preview.style.setProperty("--camera-board-clip", `polygon(${polygon})`);
    preview.style.setProperty("--camera-board-ratio", String(crop.width / crop.height));
    preview.style.setProperty("--camera-source-width", `${100 * canvas.width / crop.width}%`);
    preview.style.setProperty("--camera-source-height", `${100 * canvas.height / crop.height}%`);
    preview.style.setProperty("--camera-source-left", `${-100 * crop.left / crop.width}%`);
    preview.style.setProperty("--camera-source-top", `${-100 * crop.top / crop.height}%`);
    preview.setAttribute("data-board-crop", "true");
  }

  function calibrateBoard() {
    transform = calibrate(points);
    if (!transform) {
      points = [];
      setStatus("Couldn’t align the board. Keep the full scoring ring in view and analyse it again.");
      return;
    }
    project = fitPerspective(boardAnchors, points);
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
    cropPreview();
    setStatus("Reading the empty board…");
  }

  function readFrame() {
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const data = context.getImageData(0, 0, canvas.width, canvas.height).data;
    return cameraFrame(data);
  }

  function changedPixels(before, after) {
    let count = 0;
    const offset = exposureShift(before, after, mask);
    for (const pixel of mask) if (Math.abs(after[pixel] - before[pixel] - offset) >= 22) count++;
    return count;
  }

  function registerDart(hit, frame, source = "Camera") {
    if (source === "Camera" && hits.some(previous => repeatsDart(hit, previous))) {
      if (frame && queuedImpact === null) baseline = frame;
      impactScan = queuedImpact = candidate = null;
      impactHeard = false;
      showDetection("That dart is already counted. Watching for the next dart.");
      return;
    }
    const heard = impactHeard ? "Sound cue. " : "";
    showDetection(`Dart ${hits.length + 1} · ${heard}${source}: ${hit.label}.`);
    impactHeard = false;
    impactScan = null;
    impactReadyAt = performance.now();
    unresolvedImpact = false;
    unclearDart = null;
    if (hit.flightPoints && !hit.estimated) hit.flightPoints = hit.flightPoints.filter((_, i) => i % 10 === 0);
    suggestedHit = null;
    hits.push(hit);
    if (frame) lastOccupied = baseline = frame;
    renderHits();
    if (hits.length < 3) {
      setStatus("Watching for the next dart…");
      if (queuedImpact !== null && performance.now() - queuedImpact < 900) beginImpact(performance.now());
      queuedImpact = null;
      return;
    }
    candidate = null;
    queuedImpact = null;
    submitAt = performance.now() + 1600;
    setStatus("Visit ready. Tap a dart score to correct it.");
  }

  function submitVisit() {
    // Stop collecting before calling the scorer, so a frame cannot submit twice.
    awaitingClear = true;
    clearFrames = stableFrames = 0;
    baseline = null;
    renderHits();
    const error = scorer.voiceScore(hits.reduce((sum, hit) => sum + hit.value, 0), false);
    if (error && !scorer.voiceCheckoutPending()) {
      submissionFailed = true;
      renderHits();
      setStatus(`${error} Switch to keypad to enter the visit.`);
    } else {
      setStatus(scorer.voiceCheckoutPending() ? "Confirm the checkout details." : "Score submitted. Remove your darts.");
    }
  }

  function ringAgreement(reference, current) {
    let matched = 0, samples = 0;
    for (let i = 0; i < mask.length; i += 37) {
      const pixel = mask[i], ring = reference.ringColour[pixel];
      if (ring) {
        samples++;
        if (current.ringColour[pixel] === ring) matched++;
      }
    }
    return samples >= 20 ? matched / samples : 0;
  }

  function boardCleared(current) {
    const change = changedPixels(emptyBoard, current);
    const scored = hits.filter(hit => hit.value);
    const tracked = scored.filter(hit => hit.flightPoints);
    const boardVisible = ringAgreement(emptyBoard, current) >= .72;
    if (!tracked.length) {
      if (change < Math.max(14, mask.length * .0025)) return true;
      return boardVisible && lastOccupied && change < mask.length * .06 &&
        changedPixels(lastOccupied, current) > change * 1.25 &&
        !newFlight(emptyBoard, current, canvas.width);
    }
    // A visible board and the disappearance of the tracked flights are
    // stronger evidence than matching the old exposure pixel for pixel.
    return (boardVisible && change < mask.length * .30 || change < mask.length * .13) &&
      tracked.every(hit => flightRemoved(hit.flightPoints, current, canvas.width, emptyBoard)) &&
      (tracked.length === scored.length || !newFlight(emptyBoard, current, canvas.width));
  }

  function armClearedBoard(frame) {
    awaitingClear = false;
    clearFrames = 0;
    submitAt = Infinity;
    suggestedHit = queuedImpact = null;
    unresolvedImpact = false;
    hits = [];
    lastOccupied = null;
    emptyBoard = baseline = frame;
    candidate = null;
    waitingForTurn = pendingCorrection !== null || !scorer.voiceReady();
    renderHits();
    if (waitingForTurn) {
      setStatus("Board clear. Waiting for your turn…");
      showDetection("");
    } else {
      setStatus("Ready. Throw a dart.");
      readyForImpact();
    }
  }

  function frameStill(before, current) {
    let changes = 0, samples = 0;
    for (let i = 0; i < current.length; i += 157) {
      if (Math.abs(before[i] - current[i]) > 24) changes++;
      samples++;
    }
    return changes < samples * .025;
  }

  function readOutline() {
    return analyseBoard(context.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
  }

  function bullLocation(frame) {
    const width = canvas.width;
    const cx = Math.round(points.reduce((sum, point) => sum + point[0], 0) / 4);
    const cy = Math.round(points.reduce((sum, point) => sum + point[1], 0) / 4);
    const radius = Math.max(8, Math.round(Math.hypot(points[1][0] - points[3][0], points[1][1] - points[3][1]) * .075));
    let sx = 0, sy = 0, count = 0;
    for (let y = cy - radius; y <= cy + radius; y += 2) {
      for (let x = cx - radius; x <= cx + radius; x += 2) {
        if (x >= 0 && x < width && y >= 0 && frame.ringColour[y * width + x] === 1) {
          sx += x;
          sy += y;
          count++;
        }
      }
    }
    return count >= 5 ? [sx / count, sy / count] : null;
  }

  function checkAlignment(current, now) {
    if (moved || impactScan || now < nextAlignmentCheck || now - lastAnalysis < 900 ||
        !previousFrame || !frameStill(previousFrame, current)) return;
    nextAlignmentCheck = now + 650;
    let bullShift = Infinity;
    if (transform) {
      if (!emptyBoard) return;
      const expected = bullLocation(alignmentFrame || emptyBoard), observed = bullLocation(current);
      if (expected && observed) bullShift = Math.hypot(expected[0] - observed[0], expected[1] - observed[1]);
      if (!movementSuspected && (!Number.isFinite(bullShift) || bullShift < canvas.width * .015) &&
          changedPixels(emptyBoard, current) < mask.length * .19) return;
    }
    // Flights and exposure can fool a new outline fit. Matching the
    // original bull and ring pixels is stronger evidence of a fixed phone.
    if (alignmentFrame && bullShift < canvas.width * .01 &&
        ringAgreement(alignmentFrame, current) >= .60) {
      movementSuspected = false;
      shiftedOutline = null;
      alignmentFailures = 0;
      return;
    }
    lastAnalysis = now;
    const outline = readOutline();
    if (!transform) {
      if (outline) {
        points = outline;
        calibrateBoard();
      }
      return;
    }
    if (outline) {
      alignmentFailures = 0;
      const movedPoints = outline.filter(([x, y], i) => Math.hypot(x - points[i][0], y - points[i][1]) > canvas.width * .028).length;
      if (movedPoints < 3) {
        movementSuspected = false;
        shiftedOutline = null;
        return;
      }
      // Confirm a displaced fit twice so a wobbling flight or autofocus
      // change cannot pause scoring after just one poor alignment fit.
      if (!shiftedOutline || outline.filter(([x, y], i) =>
          Math.hypot(x - shiftedOutline[i][0], y - shiftedOutline[i][1]) <= canvas.width * .016).length < 3) {
        shiftedOutline = outline;
        movementSuspected = true;
        return;
      }
    } else if (++alignmentFailures < 2) return;
    moved = true;
    impactScan = null;
    setup.textContent = "Recalibrate";
    renderHits();
    showDetection("Board position changed. Remove your darts and tap Recalibrate.");
  }

  function closeEditor() {
    if (editIndex < 0) return;
    editIndex = -1;
    if (editor.open) editor.close();
    if (hits.length === 3 && !awaitingClear) submitAt = performance.now() + 1600;
  }

  const legalDartScores = new Set([0, 25, 50, ...Array.from({ length: 20 }, (_, i) =>
    [i + 1, 2 * (i + 1), 3 * (i + 1)]).flat()]);

  hitList.addEventListener("click", event => {
    const button = event.target.closest("button[data-camera-dart]");
    if (!button || button.disabled || (!awaitingClear && !scorer.voiceReady())) return;
    editIndex = Number(button.dataset.cameraDart);
    $("botCameraEditTitle").textContent = `Dart ${editIndex + 1} score`;
    $("botCameraEditContext").textContent = unresolvedImpact
      ? `Dart ${hits.length + 1} was heard but still needs a score.`
      : "";
    editInput.value = String(hits[editIndex]?.value ?? suggestedHit?.value ?? "");
    $("botCameraEditError").textContent = "";
    editor.showModal();
  });
  $("botCameraEditCancel").addEventListener("click", closeEditor);
  editor.addEventListener("close", closeEditor);
  $("botCameraEditForm").addEventListener("submit", event => {
    event.preventDefault();
    if (editIndex < 0) return;
    const value = Number(editInput.value);
    if (editInput.value === "" || !legalDartScores.has(value)) {
      $("botCameraEditError").textContent = "Enter a valid score for one dart.";
      return;
    }
    const index = editIndex;
    closeEditor();
    const hit = { value, label: value ? String(value) : "Miss" };
    if (index === hits.length) registerDart(hit, readFrame(), "Entered");
    else {
      hits[index] = { ...hits[index], ...hit, estimated: false };
      if (awaitingClear) {
        pendingCorrection = hits.reduce((sum, dart) => sum + dart.value, 0);
        showDetection("Correction queued until the bot finishes its turn.");
      } else showDetection(unresolvedImpact
        ? `Dart ${index + 1} corrected to ${hit.label}. Tap ? to enter dart ${hits.length + 1}.`
        : `Dart ${index + 1} · Corrected to ${hit.label}.`);
      renderHits();
    }
  });

  function capture() {
    if (!stream || video.readyState < 2) return;
    if (Number.isFinite(video.currentTime) && video.currentTime === lastVideoTime) return;
    lastVideoTime = video.currentTime;
    const now = performance.now();
    lastCameraFrame = now;
    const current = readFrame();
    if (calibrationOpen && now >= calibrationEnds) {
      // Discard every candidate and comparison frame from setup.
      emptyBoard = baseline = previousFrame = current;
      candidate = impactScan = null;
      hits = [];
      waitingForTurn = !scorer.voiceReady();
      showCalibration(false);
      renderHits();
      if (waitingForTurn) setStatus("Board aligned. Waiting for your turn…");
      else setStatus("Ready. Throw a dart.");
      readyForImpact();
      impactReadyAt = now + 300;
    }
    checkAlignment(current, now);
    if (editIndex < 0 && pendingCorrection !== null && scorer.voiceReady()) {
      const error = scorer.voiceVisit?.().editable ? scorer.voiceScore(pendingCorrection, true) :
        "The previous visit can no longer be edited.";
      if (error && !scorer.voiceCheckoutPending()) {
        showDetection(error);
      } else {
        showDetection("Visit score corrected.");
      }
      pendingCorrection = null;
    }
    if (transform && !submissionFailed && !moved && editIndex < 0) {
      const visibleChange = previousFrame ? changedPixels(previousFrame, current) : mask.length;
      stableFrames = visibleChange <= Math.max(8, mask.length * .002) ? stableFrames + 1 : 0;
      if (!emptyBoard && stableFrames >= 3) {
        alignmentFrame = emptyBoard = current;
        if (calibrationOpen) {
          calibration.setAttribute("data-success", "true");
          calibrationMessage.textContent = "Board calibrated";
          calibrationEnds = now + 650;
        }
      }
      if (emptyBoard && visibleChange > mask.length * .14) movementSuspected = true;
      if (calibrationOpen) {
        candidate = impactScan = null;
      } else if (awaitingClear && emptyBoard) {
        // Live video varies more between frames than a recording. Require
        // repeated evidence of removal and tolerate low-level camera noise.
        const quiet = previousFrame && frameStill(previousFrame, current);
        clearFrames = quiet && boardCleared(current) ? clearFrames + 1 : 0;
        if (clearFrames >= 2) armClearedBoard(current);
      } else if (hits.length === 3) {
        if (now >= submitAt && scorer.voiceReady()) submitVisit();
      } else if (!awaitingClear && emptyBoard && pendingCorrection === null && scorer.voiceReady()) {
        const partialClear = hits.length > 0 && hits.some(hit => hit.flightPoints) &&
          previousFrame && frameStill(previousFrame, current) && boardCleared(current);
        clearFrames = partialClear ? clearFrames + 1 : 0;
        if (clearFrames >= 2) {
          armClearedBoard(current);
          showDetection("Board clear. Enter the unfinished visit with the keypad if needed.");
          previousFrame = current;
          return;
        }
        if (waitingForTurn) {
          waitingForTurn = false;
          renderHits();
          setStatus("Ready. Throw a dart.");
          readyForImpact();
        }
        if (!baseline && stableFrames >= 3 &&
            changedPixels(emptyBoard, current) < Math.max(14, mask.length * .0015)) {
          baseline = current;
          renderHits();
          setStatus("Ready. Throw a dart.");
          readyForImpact();
        }
        // Let exposure settle after retrieval, but freeze the reference
        // as soon as the microphone or a visible new flight marks a throw.
        if (impactStream && baseline && !hits.length && !impactScan && now >= nextEmptyRefresh &&
            previousFrame && frameStill(previousFrame, current)) {
          nextEmptyRefresh = now + 300;
          if (changedPixels(emptyBoard, current) < mask.length * .13 &&
              !newFlight(emptyBoard, current, canvas.width)) {
            emptyBoard = baseline = current;
          }
        }
        if (baseline && previousFrame && impactScan) {
          const result = inspectImpact(impactScan, baseline, current, previousFrame, dartMask, canvas.width, now);
          if (result?.tip) {
            const hit = scoreCameraTip(result.tip, transform, emptyBoard, canvas.width, project);
            if (hit.value) registerDart({ ...hit, tip: result.tip, flightPoints: result.flightPoints }, current);
          } else if (result) {
            impactScan = null;
            const overlap = result.nearbyFlight && hits.find(hit => hit.flightPoints?.some(([x, y]) =>
              Math.hypot(x - result.nearbyFlight[0], y - result.nearbyFlight[1]) < 14));
            queuedImpact = null;
            suggestedHit = result.possibleBounce ? null : overlap || hits.at(-1);
            unresolvedImpact = true;
            renderHits();
            showDetection(result.possibleBounce
              ? `Dart ${hits.length + 1} · Possible bounce-out. Use Miss to confirm zero.`
              : `Dart ${hits.length + 1} · Impact heard but no score found. Tap ? to enter this dart.`);
          }
        } else if (baseline && hits.length < 3 && previousFrame && !impactStream && now >= impactReadyAt) {
          const dart = findDart(baseline, current, dartMask, canvas.width, previousFrame);
          const sameDart = dart && candidate &&
            Math.hypot(dart.centre[0] - candidate.centre[0], dart.centre[1] - candidate.centre[1]) < 5;
          if (sameDart && dart.tip && candidate.tip &&
              Math.hypot(dart.tip[0] - candidate.tip[0], dart.tip[1] - candidate.tip[1]) < 5) {
            const hit = scoreCameraTip(dart.tip, transform, emptyBoard, canvas.width, project);
            if (hit.value) registerDart({ ...hit, tip: dart.tip, flightPoints: dart.flightPoints }, current);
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
    if (calibrationOpen) {
      if (calibrationOutline.length) {
        context.strokeStyle = calibrationEnds === Infinity ? "#ffe069" : "#79edb0";
        context.lineWidth = Math.max(3, canvas.width / 150);
        context.beginPath();
        context.moveTo(...calibrationOutline[0]);
        for (const point of calibrationOutline.slice(1)) context.lineTo(...point);
        context.closePath();
        context.stroke();
      }
      return;
    }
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
    closeEditor();
    showCalibration(false);
    stopImpact();
    clearInterval(timer);
    stream?.getTracks().forEach(track => track.stop());
    stream = null;
    video.srcObject = null;
    setup.disabled = true;
    baseline = candidate = previousFrame = null;
    lastVideoTime = undefined;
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
    if (!transform) showCalibration(true);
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
        transform = alignmentFrame = emptyBoard = null;
        preview.setAttribute("data-board-crop", "false");
        canvas.width = width;
        canvas.height = height;
      }
      setup.disabled = false;
      if (!transform) showCalibration(true);
      renderHits();
      setStatus(transform ? "Waiting for the board to clear…" : "Keep the whole empty board in view, with 20 at the top. Analysing automatically…");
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
      submissionFailed = waitingForTurn = false;
      submitAt = Infinity;
      suggestedHit = null;
      pendingCorrection = null;
      awaitingClear = Boolean(emptyBoard);
      hits = [];
      lastOccupied = null;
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
    closeEditor();
    moved = movementSuspected = false;
    shiftedOutline = null;
    alignmentFailures = 0;
    setup.textContent = "Analyse dartboard";
    suggestedHit = null;
    submitAt = Infinity;
    impactReadyAt = Infinity;
    impactHeard = false;
    showDetection("");
    impactScan = null;
    points = calibrationOutline = [];
    queuedImpact = project = null;
    unresolvedImpact = false;
    lastOccupied = null;
    transform = alignmentFrame = emptyBoard = baseline = candidate = null;
    stableFrames = 0;
    clearFrames = 0;
    awaitingClear = submissionFailed = waitingForTurn = false;
    unclearDart = null;
    hits = [];
    renderHits();
  }
  settingsToggle.addEventListener("click", () => showSettings(settings.hidden));
  impactButton.addEventListener("click", toggleImpact);
  setup.addEventListener("click", () => {
    if (!stream || video.readyState < 2) return;
    resetAlignment();
    showSettings(false);
    showCalibration(true);
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const outline = readOutline();
    if (!outline) {
      setStatus("Couldn’t find the board. Keep the entire double ring in view, with 20 at the top, and try again.");
      return;
    }
    points = outline;
    calibrateBoard();
  });
  canvas.addEventListener("click", event => {
    if (!stream || calibrationOpen || !transform || !baseline || awaitingClear || submissionFailed ||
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
