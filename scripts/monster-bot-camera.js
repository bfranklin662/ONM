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
    // Use the same projected number ring for the guide and the crop.
    const guide = Array.from({ length: 64 }, (_, i) => {
      const angle = i * Math.PI / 32;
      return project(1.30 * Math.cos(angle), 1.30 * Math.sin(angle));
    });
    if (guide.some(point => !point.every(Number.isFinite))) return null;
    const xs = guide.map(([x]) => x), ys = guide.map(([, y]) => y);
    const x = (Math.min(...xs) + Math.max(...xs)) / 2;
    const y = (Math.min(...ys) + Math.max(...ys)) / 2;
    const radius = Math.ceil(1.08 * Math.max(...guide.map(([px, py]) => Math.hypot(px - x, py - y))));
    if (!radius || x < 0 || x > width || y < 0 || y > height) return null;
    return { left: x - radius, top: y - radius, width: radius * 2, height: radius * 2, guide };
  }

  function boardFitsPreview(anchors, preview, width, height) {
    const crop = boardCrop(anchors, width, height);
    if (!crop || !preview) return false;
    const radius = preview.width / 2;
    const x = preview.left + radius, y = preview.top + radius;
    return crop.guide.every(([px, py]) => Math.hypot(px - x, py - y) <= radius);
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

  function visibleMiss(tip, transform) {
    const radius = Math.hypot(...transform(...tip));
    // Score a visible miss in the board surround, not an arbitrary change
    // elsewhere in the room. Sound and new-dart evidence are checked first.
    return radius > 1 && radius <= 1.52;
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

  function refineCameraContact(tip, flightPoints, before, after, previous, board, firstDart) {
    const { transform, empty, width, project } = board;
    if (!flightPoints?.length || !project) return tip;
    const fitted = scoreCameraTip(tip, transform, empty, width, project);
    const radius = Math.hypot(...transform(...tip));
    const double = fitted.label.startsWith("D");
    const inner = firstDart && radius < .21 && /^\d+$/.test(fitted.label) && fitted.label !== "25";
    if (!double && !inner) return tip;

    const [cx, cy] = axisOf(flightPoints);
    const distance = Math.hypot(tip[0] - cx, tip[1] - cy);
    if (distance < 20) return tip;
    const vx = (tip[0] - cx) / distance, vy = (tip[1] - cy) / distance;
    const direction = Math.atan2(vy, vx);
    const mean = values => values.reduce((total, value) => total + value, 0) / values.length;
    function change(x, y) {
      const column = Math.round(x), row = Math.round(y);
      if (column < 0 || column >= width || row < 0 || row * width >= after.length) return 0;
      const i = row * width + column;
      const initial = before[i], current = after[i] - initial, prior = previous[i] - initial;
      if (!(current * prior > 0)) return 0;
      const range = current > 0 ? 255 - initial : initial;
      return Math.min(1, Math.min(Math.abs(current), Math.abs(prior)) / Math.max(26, range * .37));
    }
    let original, alternative;
    for (const angle of [direction - .08, direction, direction + .08]) {
      const dx = Math.cos(angle), dy = Math.sin(angle);
      for (const along of double ? [-36, -30, -24, -18, -12, -6, 0, 6, 12, 18, 24, 30, 36] : [-12, -8, -4, 0, 4, 8, 12]) {
        for (const across of [-8, -4, 0, 4, 8]) {
          const point = [tip[0] + dx * along - dy * across, tip[1] + dy * along + dx * across];
          const mapped = transform(...point);
          const hit = scoreCameraTip(point, transform, empty, width, project);
          const geometry = scorePoint(...mapped);
          if (hit.uncertain || hit.label !== geometry.label) continue;
          if (hit.label !== fitted.label) {
            if (double) {
              const i = Math.round(point[1]) * width + Math.round(point[0]);
              if (hit.label !== fitted.label.slice(1) || Math.hypot(...mapped) > .943 || empty[i] < 128) continue;
            } else {
              const a = wedges.indexOf(fitted.value), b = wedges.indexOf(hit.value);
              if (b < 0 || ![1, 19].includes(Math.abs(a - b)) || Math.hypot(...mapped) <= .102) continue;
              const light = empty[Math.round(point[1]) * width + Math.round(point[0])];
              if ((b % 2 === 0 && light > 75) || (b % 2 === 1 && light < 140)) continue;
            }
          }
          const sample = (offset, lateral) => change(point[0] + dx * offset - dy * lateral, point[1] + dy * offset + dx * lateral);
          const middle = offset => Math.max(sample(offset, -1), sample(offset, 0), sample(offset, 1));
          const contact = mean([-4, -2, 0].map(middle));
          const trailing = mean([-14, -11, -8, -6].map(middle));
          const ahead = mean([3, 5, 7, 9].map(middle));
          const flank = mean([-4, -2, 0].flatMap(offset => [sample(offset, -4), sample(offset, 4)]));
          const strength = contact + .40 * trailing - .75 * ahead - .55 * flank;
          const candidate = { point, contact, ahead, strength };
          if (hit.label === fitted.label) {
            if (!original || strength > original.strength) original = candidate;
          } else if (contact > .49 && trailing > .43 && ahead < .31 && (!alternative || strength > alternative.strength)) {
            alternative = candidate;
          }
        }
      }
    }
    if (!original || !alternative) return tip;
    const gain = alternative.strength - original.strength;
    return gain > (double ? .18 : .14) ||
      (inner && gain > .02 && alternative.contact > original.contact + .07) ? alternative.point : tip;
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
    let shaftRun = 0, shaftEnd = 0;
    for (let along = 2; along <= (high - low) * .9; along += 2) {
      const x = sx + along * vx, y = sy + along * vy;
      let votes = 0, occlusionVotes = 0, shaftVotes = 0, centreVotes = 0;
      for (let across = -3; across <= 3; across++) {
        const px = Math.round(x - vy * across), py = Math.round(y + vx * across);
        if (px < 0 || px >= width || py < 0 || py * width >= after.length) continue;
        const i = py * width + px;
        if (before.flight[i] > 48 && after.flight[i] > 48) occlusionVotes++;
        const change = after[i] - before[i] - offset, earlier = previous[i] - before[i] - earlierOffset;
        if (change * earlier > 0 && Math.min(Math.abs(change), Math.abs(earlier)) >= 15) {
          votes++;
          if (Math.abs(across) <= 1) centreVotes++;
        }
        if (change < -75 && earlier < -75) shaftVotes++;
      }
      if (centreVotes >= 2 && occlusionVotes < 3) {
        shaftRun++;
        if (shaftRun >= 4) shaftEnd = along;
      } else shaftRun = 0;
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
    if (obscured && exposedRows >= 3 && shaftEnd >= 22 && last - shaftEnd >= 4 && last - shaftEnd <= 10) {
      last = shaftEnd;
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

  function calibrationHasDart(frame, width, region) {
    const flight = newFlight(null, frame, width, region);
    return Boolean(flight && flight.length >= Math.max(80, frame.length * .00012));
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
    if (dart && scan.reference && (!scan.hasFreshFlight || dart.tip)) {
      const fresh = newFlight(scan.reference, current, width);
      if (fresh && fresh.length >= dart.size * .65) {
        const [x, y] = axisOf(fresh);
        scan.currentFlightIsFresh = Math.hypot(x - dart.centre[0], y - dart.centre[1]) <= 20;
        scan.hasFreshFlight ||= scan.currentFlightIsFresh;
      } else scan.currentFlightIsFresh = false;
    }
    if (now >= scan.started + 1050) {
      return {
        possibleBounce: scan.hasFreshFlight && scan.largestFlight >= Math.max(90, current.length * .00012) && scan.clearFrames >= 3,
        nearbyFlight: scan.hasFreshFlight ? dart?.centre : null
      };
    }
    if (now >= scan.started + 230 && dart?.tip && prior?.tip && scan.currentFlightIsFresh &&
        Math.hypot(dart.tip[0] - prior.tip[0], dart.tip[1] - prior.tip[1]) < 5) {
      return { tip: dart.tip, flightPoints: dart.flightPoints };
    }
    return null;
  }

  function isImpact(peak, rms, background) {
    return peak >= Math.max(.035, 5 * background) &&
      rms >= Math.max(.004, 2 * background) && peak >= 2.5 * rms;
  }

  function cameraTipNeedsReview(hit, [x, y]) {
    const radius = Math.hypot(x, y);
    const sector = Math.atan2(x, -y) / (Math.PI / 10);
    const nearTreble = radius >= .55 && radius <= .67;
    const nearDouble = radius >= .91 && radius <= 1;
    return Boolean(hit.uncertain || !hit.clearRing && hit.value && (nearTreble || nearDouble) &&
      Math.abs(sector - Math.round(sector)) >= .32);
  }

  function wireOptions(hit, [x, y]) {
    const angle = Math.atan2(x, -y) / (Math.PI / 10);
    const fitted = Math.round(angle);
    const near = fitted + (angle < fitted ? -1 : 1);
    const radius = Math.hypot(x, y);
    const multiplier = hit.label.startsWith("T") || radius >= .58 && radius <= .64 ? 3 :
      hit.label.startsWith("D") ? 2 : 1;
    const adjacent = [fitted, near].map(index => {
      const segment = wedges[(index + 20) % 20];
      return { value: segment * multiplier, label: (multiplier === 3 ? "T" : multiplier === 2 ? "D" : "") + segment };
    });
    const options = multiplier === 3 && !hit.label.startsWith("T") ? adjacent : [hit, ...adjacent];
    return options.filter((option, index) => options.findIndex(other => other.label === option.label) === index).slice(0, 2);
  }

  function resolveCameraVisit(darts, previousScore) {
    if (darts.some(dart => !Number.isInteger(dart.value) || dart.label === "?")) return null;
    let remaining = previousScore, doublesAttempted = 0;
    for (let index = 0; index < darts.length; index++) {
      const dart = darts[index];
      const onDouble = remaining === 50 || remaining >= 2 && remaining <= 40 && remaining % 2 === 0;
      if (onDouble) doublesAttempted++;
      remaining -= dart.value;
      const double = dart.label === "Bull" || /^D(?:[1-9]|1[0-9]|20)$/.test(dart.label);
      const legWon = remaining === 0 && (double || dart.manual && onDouble);
      const bust = remaining < 2 && !legWon;
      if (legWon || bust || index === 2) {
        return { previousScore, visitScore: bust ? 0 : previousScore - remaining,
          dartsUsed: index + 1, doublesAttempted, legWon, bust,
          bullOut: legWon && dart.value === 50 };
      }
    }
    return null;
  }

  if (typeof module === "object" && module.exports) {
    module.exports = { analyseBoard, calibrate, scorePoint, isImpact, cameraFrame, findFlightDart, inspectImpact, flightRemoved, scoreCameraTip, boardCrop, repeatsDart, calibrationHasDart, resolveCameraVisit, wireOptions, visibleMiss, cameraTipNeedsReview, boardFitsPreview };
    return;
  }

  const scorer = window.ONMMonsterScorer;
  if (!scorer || new URLSearchParams(location.search).get("casual") !== "1") return;
  const $ = id => document.getElementById(id);
  const panel = $("botCameraPanel"), video = $("botCameraVideo"), canvas = $("botCameraCanvas");
  const context = canvas.getContext("2d", { willReadFrequently: true });
  const status = $("botCameraStatus"), total = $("botCameraTotal");
  const setup = $("botCameraSetup"), miss = $("botCameraMiss");
  const review = $("botCameraReview"), reviewChoices = $("botCameraReviewChoices");
  let reviewIndex = -1;
  const checkoutDialog = $("botCameraCheckout");
  let pendingCheckout = null;
  const hitList = $("botCameraHits"), editor = $("botCameraEditor"), editInput = $("botCameraEditValue");
  const cameraToggle = $("botCameraToggle");
  const impactButton = $("botCameraImpact");
  const settings = $("botCameraSettings"), settingsToggle = $("botCameraSettingsToggle");
  const calibration = $("botCameraCalibration"), calibrationMessage = $("botCameraCalibrationMessage");
  const preview = $("botCameraPreview"), readout = $("botCameraReadout");
  let active = false, stream, timer, request = 0, transform, mask, dartMask, emptyBoard, baseline, previousFrame;
  let points = [], hits = [], stableFrames = 0, awaitingClear = false, submissionFailed = false;
  let waitingForTurn = false, lastVideoTime, clearFrames = 0;
  let editIndex = -1, pendingCorrection = null, submitAt = Infinity, lastAnalysis = -Infinity, moved = false, movementSuspected = false, alignmentFailures = 0, nextAlignmentCheck = 0;
  let calibrationOpen = false, calibrationEnds = Infinity, nextEmptyRefresh = 0, stillSince = null;
  let calibrationCircle, calibrationMask, lastOccupied, alignmentFrame, project, shiftedOutline;
  const recentFrames = [];

  const Audio = window.AudioContext || window.webkitAudioContext;
  const detection = $("botCameraDetection");
  const impactStatus = $("botCameraImpactStatus");
  let impactPreferred = true, impactHeard = false, impactReadyAt = Infinity;
  let impactStream, impactContext, impactLoop, impactRequest = 0, impactScan, lastCameraFrame = 0;
  let lastImpact = -Infinity, queuedImpact = null;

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
      impactStatus.textContent = "Automatic scoring needs microphone access. Check Safari’s permission or enter each dart manually.";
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
            hits.length < 3 && submitAt === Infinity && cameraCanCollect() && !moved && editIndex < 0) {
          lastImpact = now;
          const reference = recentFrames.findLast(frame => frame.time <= now - 85)?.image;
          if (impactScan) queuedImpact ??= { time: now, reference };
          else beginImpact(now, reference);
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

  const recordButton = $("botCameraRecordTest");
  const testDownloads = $("botCameraDownloads");
  const openDownloads = $("botCameraOpenDownloads");
  const recordingStatus = $("botCameraRecordingStatus");
  const videoDownload = $("botCameraTestVideo");
  const logDownload = $("botCameraTestLog");
  const shareVideo = $("botCameraShareVideo");
  let recording, videoURL, logURL, shareFile;

  function showDownloads() {
    if (active && videoURL && !testDownloads.open && !editor.open && !review.open && !checkoutDialog.open) {
      testDownloads.showModal();
    }
  }
  openDownloads.addEventListener("click", showDownloads);
  $("botCameraDownloadsDone").addEventListener("click", () => testDownloads.close());
  shareVideo.addEventListener("click", async () => {
    if (!shareFile) return;
    try { await navigator.share({ files: [shareFile] }); }
    catch (error) {
      if (error.name !== "AbortError") recordingStatus.textContent = "Use Download video and open it from Files.";
    }
  });

  function traceCamera(event, fields) {
    if (!recording) return;
    recording.events.push({ ms: Math.round(performance.now() - recording.started), event, ...fields });
  }

  function stopCameraTest() {
    if (!recording || recording.stopping) return;
    recording.stopping = true;
    recordButton.disabled = true;
    if (recording.recorder.state !== "inactive") recording.recorder.stop();
  }

  function startCameraTest() {
    if (recording) {
      stopCameraTest();
      return;
    }
    if (!stream || !window.MediaRecorder) return;
    try {
      const cameraTracks = stream.getVideoTracks();
      if (!cameraTracks.length) return;
      const microphoneTracks = impactStream?.getAudioTracks() || [];
      const options = { videoBitsPerSecond: 2500000 };
      if (window.MediaRecorder.isTypeSupported?.("video/mp4")) options.mimeType = "video/mp4";
      const recorder = new window.MediaRecorder(new MediaStream([...cameraTracks, ...microphoneTracks]), options);
      const session = { recorder, started: performance.now(), events: [], chunks: [], lastClearLog: -Infinity };
      recorder.addEventListener("dataavailable", event => {
        if (event.data.size) session.chunks.push(event.data);
      });
      recorder.addEventListener("error", () => {
        session.failed = true;
        recordingStatus.textContent = "Camera recording failed.";
      });
      recorder.addEventListener("stop", () => {
        if (recording === session) recording = null;
        recordButton.disabled = !stream;
        recordButton.textContent = "Record camera test";
        if (!readout.hidden) settingsToggle.textContent = "Camera setup";
        if (!session.chunks.length) {
          recordingStatus.textContent = "No recording was available to save.";
          return;
        }
        if (videoURL) URL.revokeObjectURL(videoURL);
        if (logURL) URL.revokeObjectURL(logURL);
        const type = recorder.mimeType || session.chunks[0].type || "video/mp4";
        const videoBlob = new Blob(session.chunks, { type });
        videoURL = URL.createObjectURL(videoBlob);
        logURL = URL.createObjectURL(new Blob([JSON.stringify({
          dimensions: session.dimensions, microphone: session.microphone, events: session.events
        }, null, 2)], { type: "application/json" }));
        videoDownload.href = videoURL;
        videoDownload.download = type.includes("webm") ? "casual-camera-test.webm" : "casual-camera-test.mp4";
        shareFile = typeof File === "function" && navigator.canShare && navigator.share
          ? new File([videoBlob], videoDownload.download, { type }) : null;
        shareVideo.hidden = !shareFile || !navigator.canShare({ files: [shareFile] });
        logDownload.href = logURL;
        videoDownload.hidden = logDownload.hidden = false;
        recordingStatus.textContent = session.failed ? "Partial test ready to save." : "Test ready to save.";
        openDownloads.hidden = false;
        showDownloads();
      });
      recorder.start();
      session.started = performance.now();
      session.dimensions = [canvas.width, canvas.height];
      session.microphone = microphoneTracks.length > 0;
      recording = session;
      traceCamera("start", {
        aligned: Boolean(transform), awaitingClear, scores: hits.map(hit => hit.label),
        anchors: points, detectorSize: session.dimensions
      });
      videoDownload.hidden = logDownload.hidden = shareVideo.hidden = openDownloads.hidden = true;
      recordButton.textContent = "Stop recording";
      recordingStatus.textContent = microphoneTracks.length
        ? "Recording camera and microphone until you stop."
        : "Recording camera only. The scorer microphone is off.";
      showSettings(false);
    } catch {
      recordingStatus.textContent = "This browser couldn’t start the test recording.";
    }
  }

  recordButton.hidden = !window.MediaRecorder;
  recordButton.disabled = true;
  recordButton.addEventListener("click", startCameraTest);

  function showSettings(open) {
    settings.hidden = !open;
    preview.hidden = readout.hidden = open;
    settingsToggle.textContent = open ? "Back to camera" : recording ? "Camera setup · REC" : "Camera setup";
    settingsToggle.setAttribute("aria-expanded", String(open));
  }

  function setStatus(message) {
    if (status.textContent !== message) {
      status.textContent = message;
      traceCamera("status", { message });
    }
  }

  function showDetection(message) {
    if (detection.textContent !== message) {
      detection.textContent = message;
      traceCamera("detection", { message });
    }
    detection.hidden = !message;
  }

  function cameraCanCollect() {
    // A bot callout can still be playing after the turn has changed.
    return scorer.canPlay?.() ?? scorer.voiceReady();
  }

  const sharedDetector = window.ONMCameraDetector;
  let sharedBoard, earlierSharedBoard, sharedVisit, sharedTimer, sharedVideoTime;
  const detectorFrames = [];

  function captureDetectorFrame() {
    if (!stream || !sharedDetector || video.readyState < 2 || sharedVideoTime === video.currentTime) return;
    sharedVideoTime = video.currentTime;
    const time = performance.now();
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const rgba = context.getImageData(0, 0, canvas.width, canvas.height).data;
    detectorFrames.push({ time, image: sharedDetector.cameraFrame(rgba) });
    while (detectorFrames.length && time - detectorFrames[0].time > 1700) detectorFrames.shift();
  }

  function resetDetectorVisit() {
    if (!sharedDetector) return;
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const rgba = context.getImageData(0, 0, canvas.width, canvas.height).data;
    const freshBoard = sharedDetector.calibrateFrame(rgba, canvas.width, canvas.height);
    if (freshBoard) {
      earlierSharedBoard = sharedBoard || freshBoard;
      sharedBoard = freshBoard;
    }
    sharedVisit = sharedDetector.createVisit();
  }

  function readSharedImpact(scan) {
    if (!sharedBoard || !sharedVisit) return null;
    const frameAt = offset => {
      const target = scan.started + offset;
      const match = detectorFrames.reduce((nearest, frame) =>
        !nearest || Math.abs(frame.time - target) < Math.abs(nearest.time - target) ? frame : nearest, null);
      return match && Math.abs(match.time - target) <= 55 ? match.image : null;
    };
    const result = sharedDetector.detect({
      width: canvas.width, height: canvas.height, active: sharedBoard,
      fitA: earlierSharedBoard, fitB: sharedBoard, frameAt, visit: sharedVisit
    });
    if (result?.label === "Possible bounce-out") {
      return { value: null, label: "?", options: [{ value: 0, label: "Miss" }], possibleBounce: true };
    }
    if (!result?.tip || !result.flightPoints?.length || !/^([TD]?\d+|Bull|Miss)$/.test(result.label)) return null;
    const score = result.label.match(/^([TD]?)(\d+)$/);
    const value = score ? Number(score[2]) * ({ T: 3, D: 2 }[score[1]] || 1) : result.label === "Bull" ? 50 : 0;
    return { ...result, value };
  }

  function beginImpact(now, reference) {
    impactScan = { started: now, reference, clearFrames: 0 };
    impactHeard = true;
    showDetection(`Dart ${hits.length + 1} · Sharp sound detected. Checking for a dart…`);
  }

  function readyForImpact() {
    impactHeard = false;
    lastImpact = -Infinity;
    queuedImpact = null;
    impactReadyAt = performance.now() + 700;
    showDetection(impactStream ? "Listening for a possible dart impact…" : "Automatic scoring needs the microphone. Enable it in Camera setup or enter each dart.");
  }

  function renderHits() {
    const hasUnknown = hits.some(hit => hit.value === null);
    hitList.innerHTML = Array.from({ length: 3 }, (_, i) => {
      const hit = hits[i];
      const canRecord = baseline && !calibrationOpen && !awaitingClear && !waitingForTurn && i <= hits.length;
      const canCorrect = hit && awaitingClear && !scorer.voiceCheckoutPending();
      const editable = Boolean(stream && !submissionFailed && !moved && (canRecord || canCorrect));
      const label = hit?.label ?? "–";
      return `<button type="button" data-camera-dart="${i}" aria-label="${hit ? "Edit" : "Enter"} dart ${i + 1}: ${label}" ${editable ? "" : "disabled"}>${label}</button>`;
    }).join("");
    total.textContent = hits.reduce((sum, hit) => sum + hit.value, 0);
    miss.disabled = calibrationOpen || !baseline || awaitingClear || submissionFailed ||
      hits.length >= 3 && !hasUnknown || waitingForTurn || moved || Boolean(pendingCheckout);
  }

  function showCalibration(open) {
    calibrationOpen = open;
    stillSince = null;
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
    calibrationCircle = crop;
    preview.style.setProperty("--camera-board-clip", "circle(50%)");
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
    calibrationMask = [];
    for (let y = 0; y < canvas.height; y++) {
      for (let x = 0; x < canvas.width; x++) {
        const radius = Math.hypot(...transform(x, y));
        if (radius <= 1.06) mask.push(y * canvas.width + x);
        if (radius <= 1.22) dartMask.push(y * canvas.width + x);
        if (radius <= 1.52) calibrationMask.push(y * canvas.width + x);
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

  function cameraVisit(correction = false) {
    const remaining = scorer.voiceVisit(correction).remaining;
    return resolveCameraVisit(hits, remaining);
  }

  function updateVisit() {
    const visit = cameraVisit();
    if (visit?.legWon && !pendingCheckout) {
      submitAt = Infinity;
      pendingCheckout = { visit, index: visit.dartsUsed - 1 };
      $("botCameraCheckoutScore").textContent = hits[pendingCheckout.index].label;
      checkoutDialog.showModal();
      return;
    }
    renderHits();
    if (visit) {
      submitAt = performance.now() + 1600;
      setStatus(visit.bust ? "Bust detected." : "Visit ready. Tap a dart score to correct it.");
    } else if (hits.length === 3) {
      submitAt = Infinity;
      setStatus("Confirm the uncertain dart to complete the visit.");
      if (editIndex < 0 && reviewIndex < 0) openReview(hits.findIndex(hit => hit.value === null));
    } else {
      submitAt = Infinity;
      setStatus(hits.some(hit => hit.value === null) ? "Keep throwing. Tap ? after your visit." : "Watching for the next dart…");
    }
  }

  function registerDart(hit, frame, source = "Camera") {
    if (source === "Camera" && hits.some(previous => repeatsDart(hit, previous))) {
      if (frame && queuedImpact === null) baseline = frame;
      impactScan = queuedImpact = null;
      impactHeard = false;
      showDetection("That dart is already counted. Watching for the next dart.");
      return;
    }
    const heard = impactHeard ? "Sound cue. " : "";
    if (hit.value !== null) showDetection(`Dart ${hits.length + 1} · ${heard}${source}: ${hit.label}.`);
    impactHeard = false;
    impactScan = null;
    impactReadyAt = performance.now();
    if (hit.flightPoints) hit.flightPoints = hit.flightPoints.filter((_, i) => i % 10 === 0);
    if (pendingCheckout && source === "Camera" && hit.value !== null) {
      const { index } = pendingCheckout;
      pendingCheckout = null;
      checkoutDialog.close();
      hits[index] = { ...hits[index], value: null, label: "?", suggestion: 0 };
    }
    hits.push(hit);
    if (frame) lastOccupied = baseline = frame;
    updateVisit();
    const next = queuedImpact;
    queuedImpact = null;
    if (hits.length < 3 && submitAt === Infinity && !pendingCheckout && next &&
        performance.now() - next.time < 1050) {
      if (hit.value === null && next.reference) baseline = next.reference;
      beginImpact(performance.now(), next.reference);
    }
  }

  function submitVisit(visit) {
    awaitingClear = true;
    clearFrames = stableFrames = 0;
    baseline = null;
    renderHits();
    const error = scorer.cameraScore(visit);
    if (error) {
      submissionFailed = true;
      renderHits();
      setStatus(`${error} Switch to keypad to enter the visit.`);
    } else setStatus("Score submitted. Remove your darts.");
  }

  $("botCameraCheckoutYes").addEventListener("click", () => {
    if (!pendingCheckout) return;
    const { visit } = pendingCheckout;
    pendingCheckout = null;
    checkoutDialog.close();
    submitVisit(visit);
  });

  $("botCameraCheckoutNo").addEventListener("click", () => {
    if (!pendingCheckout) return;
    const { index } = pendingCheckout;
    pendingCheckout = null;
    checkoutDialog.close();
    hits[index] = { ...hits[index], value: 0, label: "Miss" };
    updateVisit();
  });
  checkoutDialog.addEventListener("cancel", event => event.preventDefault());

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
    const scored = hits.filter(hit => hit.value || hit.flightPoints);
    const tracked = scored.filter(hit => hit.flightPoints);
    const boardVisible = ringAgreement(alignmentFrame || emptyBoard, current) >= .65;
    const emptyOfFlights = !calibrationHasDart(current, canvas.width, calibrationMask);
    if (boardVisible && emptyOfFlights && change < mask.length * .19 &&
        tracked.every(hit => flightRemoved(hit.flightPoints, current, canvas.width, emptyBoard))) return true;
    if (!tracked.length) {
      if (change < Math.max(14, mask.length * .0025)) return true;
      return boardVisible && lastOccupied && change < mask.length * .06 &&
        changedPixels(lastOccupied, current) > change * 1.25 &&
        !newFlight(emptyBoard, current, canvas.width);
    }
    if (tracked.length === scored.length && boardVisible && change < mask.length * .10 &&
        !calibrationHasDart(current, canvas.width, calibrationMask)) return true;
    // A visible board and the disappearance of the tracked flights are
    // stronger evidence than matching the old exposure pixel for pixel.
    return (boardVisible && change < mask.length * .30 || change < mask.length * .13) &&
      tracked.every(hit => flightRemoved(hit.flightPoints, current, canvas.width, emptyBoard)) &&
      (tracked.length === scored.length || !newFlight(emptyBoard, current, canvas.width));
  }

  function armClearedBoard(frame) {
    awaitingClear = false;
    resetDetectorVisit();
    clearFrames = 0;
    submitAt = Infinity;
    impactScan = queuedImpact = null;
    recentFrames.length = 0;
    hits = [];
    lastOccupied = null;
    emptyBoard = baseline = frame;
    waitingForTurn = pendingCorrection !== null || !cameraCanCollect();
    renderHits();
    if (waitingForTurn) {
      setStatus("Board clear. Waiting for your turn…");
      showDetection("");
    } else {
      setStatus("Ready. Throw a dart.");
      readyForImpact();
      impactReadyAt = performance.now();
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
    if (moved || impactScan || calibrationOpen && (stillSince === null || now - stillSince < 1400) || now < nextAlignmentCheck || now - lastAnalysis < 900 ||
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
      } else if (calibrationOpen) {
        calibrationMessage.textContent = "Keep the whole empty board in view";
      }
      return;
    }
    if (outline) {
      alignmentFailures = 0;
      const movedPoints = outline.filter(([x, y], i) => Math.hypot(x - points[i][0], y - points[i][1]) > canvas.width * .016).length;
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
        if (awaitingClear) setStatus("Recalibrating board…");
        return;
      }
      if (awaitingClear || !hits.length) {
        const next = calibrate(outline);
        const nextMask = next && calibrationMask.filter(pixel =>
          Math.hypot(...next(pixel % canvas.width, Math.floor(pixel / canvas.width))) <= 1.52);
        if (!nextMask || calibrationHasDart(current, canvas.width, nextMask)) return;
        if (boardFitsPreview(outline, calibrationCircle, canvas.width, canvas.height)) {
          points = outline;
          calibrateBoard();
          movementSuspected = false;
          shiftedOutline = null;
          alignmentFrame = current;
          armClearedBoard(current);
          showDetection("Board recalibrated.");
          return;
        }
      } else {
        showDetection("Board moved. Recalibrating after this visit.");
        return;
      }
    } else {
      if (++alignmentFailures < 2 || hits.length && !awaitingClear) return;
      if (calibrationHasDart(current, canvas.width, calibrationMask)) return;
    }
    moved = true;
    impactScan = null;
    if ((!hits.length || awaitingClear) && !pendingCheckout && pendingCorrection === null) {
      resetAlignment();
      showSettings(false);
      showCalibration(true);
      setStatus("Board moved. Recalibrating when the board is empty and steady…");
      return;
    }
    renderHits();
    showDetection("Board moved during this visit. Tap Recalibrate board once it is empty.");
  }

  function closeEditor() {
    if (editIndex < 0) return;
    editIndex = -1;
    if (editor.open) editor.close();
    if (hits.length === 3 && !awaitingClear) submitAt = performance.now() + 1600;
  }

  const legalDartScores = new Set([0, 25, 50, ...Array.from({ length: 20 }, (_, i) =>
    [i + 1, 2 * (i + 1), 3 * (i + 1)]).flat()]);

  function openEditor(index, clearValue = false) {
    editIndex = index;
    $("botCameraEditTitle").textContent = `Dart ${editIndex + 1} score`;
    $("botCameraEditContext").textContent = hits[editIndex]?.value === null ? "Enter this dart’s score." : "";
    editInput.value = clearValue ? "" : String(hits[editIndex]?.value ?? "");
    $("botCameraEditError").textContent = "";
    editor.showModal();
  }

  function openReview(index) {
    if (index < 0) return;
    const options = hits[index]?.options || [];
    if (!options.length) {
      openEditor(index, true);
      return;
    }
    reviewIndex = index;
    $("botCameraReviewTitle").textContent = `Dart ${index + 1}`;
    reviewChoices.innerHTML = options.map((option, i) =>
      `<button type="button" class="btn btnGhost" data-review-option="${i}">${option.label}</button>`).join("");
    review.showModal();
  }

  function closeReview() {
    const index = reviewIndex;
    reviewIndex = -1;
    if (review.open) review.close();
    return index;
  }

  review.addEventListener("close", () => { if (!review.open) reviewIndex = -1; });
  reviewChoices.addEventListener("click", event => {
    const button = event.target.closest("button[data-review-option]");
    if (!button || reviewIndex < 0) return;
    const option = hits[reviewIndex].options[Number(button.dataset.reviewOption)];
    if (!option) return;
    const index = closeReview();
    hits[index] = { ...hits[index], value: option.value, label: option.label };
    updateVisit();
  });
  $("botCameraReviewNeither").addEventListener("click", () => {
    const index = closeReview();
    if (index >= 0) openEditor(index, true);
  });
  $("botCameraReviewLater").addEventListener("click", closeReview);
  hitList.addEventListener("click", event => {
    const button = event.target.closest("button[data-camera-dart]");
    if (!button || button.disabled || pendingCheckout || (!awaitingClear && !scorer.voiceReady())) return;
    const index = Number(button.dataset.cameraDart);
    if (hits[index]?.value === null) {
      if (hits.length === 3) openReview(index);
      return;
    }
    openEditor(index);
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
    const hit = { value, label: value ? String(value) : "Miss", manual: true };
    if (index === hits.length) registerDart(hit, readFrame(), "Entered");
    else {
      hits[index] = { ...hits[index], ...hit, estimated: false };
      if (awaitingClear) {
        pendingCorrection = hits.map(dart => ({ ...dart }));
        showDetection("Correction queued until the bot finishes its turn.");
      } else {
        showDetection(`Dart ${index + 1} · Corrected to ${hit.label}.`);
        updateVisit();
      }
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
    recentFrames.push({ time: now, image: current });
    if (recentFrames.length > 5) recentFrames.shift();
    if (calibrationOpen) {
      if (!previousFrame || !frameStill(previousFrame, current)) {
        stillSince = now;
        if (transform) {
          points = [];
          transform = alignmentFrame = emptyBoard = baseline = null;
          calibrationCircle = null;
          calibrationEnds = Infinity;
          calibration.setAttribute("data-success", "false");
          calibrationMessage.textContent = "Hold the phone steady to calibrate";
        }
      } else stillSince ??= now;
    }
    const occupiedWhileCalibrating = calibrationOpen && transform && calibrationHasDart(current, canvas.width, calibrationMask);
    if (occupiedWhileCalibrating) {
      emptyBoard = alignmentFrame = null;
      calibrationEnds = Infinity;
      calibration.setAttribute("data-success", "false");
      calibrationMessage.textContent = "Remove darts from the board to calibrate";
    }
    if (calibrationOpen && now >= calibrationEnds) {
      const confirmed = readOutline();
      if (!confirmed || confirmed.some(([x, y], index) =>
          Math.hypot(x - points[index][0], y - points[index][1]) > canvas.width * .012)) {
        resetAlignment();
        calibrationMessage.textContent = "Hold the whole empty board steady";
        return;
      }
      // Discard every candidate and comparison frame from setup.
      emptyBoard = baseline = previousFrame = current;
      resetDetectorVisit();
      impactScan = null;
      hits = [];
        waitingForTurn = !cameraCanCollect();
      showCalibration(false);
      renderHits();
      if (waitingForTurn) setStatus("Board aligned. Waiting for your turn…");
      else setStatus("Ready. Throw a dart.");
      readyForImpact();
      impactReadyAt = now;
    }
    checkAlignment(current, now);
    if (editIndex < 0 && pendingCorrection !== null && scorer.voiceReady()) {
      const prior = scorer.voiceVisit(true);
      const corrected = prior.editable && resolveCameraVisit(pendingCorrection, prior.remaining);
      const error = corrected ? scorer.cameraScore(corrected, true) : "The previous visit can no longer be edited.";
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
      if (!occupiedWhileCalibrating && !emptyBoard && stableFrames >= 3) {
        alignmentFrame = emptyBoard = current;
        if (calibrationOpen) {
          calibration.setAttribute("data-success", "true");
          calibrationMessage.textContent = "Board calibrated";
          calibrationEnds = now + 650;
        }
      }
      if (emptyBoard && visibleChange > mask.length * .14) movementSuspected = true;
      if (calibrationOpen) {
        impactScan = null;
      } else if (awaitingClear && emptyBoard) {
        // Live video varies more between frames than a recording. Require
        // repeated evidence of removal and tolerate low-level camera noise.
        const quiet = previousFrame && frameStill(previousFrame, current);
        const cleared = boardCleared(current);
        if (recording && now - recording.lastClearLog >= 400) {
          recording.lastClearLog = now;
          traceCamera("clear check", {
            quiet, cleared, changedPortion: changedPixels(emptyBoard, current) / mask.length,
            ringAgreement: ringAgreement(emptyBoard, current),
            flights: hits.map(hit => hit.flightPoints
              ? flightRemoved(hit.flightPoints, current, canvas.width, emptyBoard) : null)
          });
        }
        clearFrames = cleared ? clearFrames + 1 : 0;
        if (clearFrames >= 2 && !shiftedOutline) armClearedBoard(current);
        else if (quiet && shiftedOutline) setStatus("Recalibrating board…");
      } else if (submitAt < Infinity && now >= submitAt && scorer.voiceReady()) {
        const visit = cameraVisit();
        if (visit && !visit.legWon) submitVisit(visit);
      } else if (!awaitingClear && emptyBoard && pendingCorrection === null && cameraCanCollect()) {
        const partialClear = !pendingCheckout && hits.length > 0 && hits.length < 3 && !hits.some(hit => hit.value === null) && hits.some(hit => hit.flightPoints) &&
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
          impactReadyAt = now;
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
          if (sharedDetector && now - impactScan.started < 1255) {
            previousFrame = current;
            return;
          }
          if (sharedDetector && !impactScan.sharedChecked) {
            impactScan.sharedChecked = true;
            const shared = readSharedImpact(impactScan);
            if (shared && !shiftedOutline && !(shared.possibleBounce && pendingCheckout)) {
              if (shared.possibleBounce) {
                queuedImpact = null;
                showDetection(`Dart ${hits.length + 1} · Possible bounce-out. Use Miss to confirm zero.`);
              }
              registerDart(shared, current);
              previousFrame = current;
              return;
            }
          }
          const result = inspectImpact(impactScan, baseline, current, previousFrame, dartMask, canvas.width, now);
          if (result?.tip) {
            result.tip = refineCameraContact(result.tip, result.flightPoints, baseline, current, previousFrame,
              { transform, empty: emptyBoard, width: canvas.width, project }, !hits.length);
            const hit = scoreCameraTip(result.tip, transform, emptyBoard, canvas.width, project);
            const boardPoint = transform(...result.tip);
            hit.uncertain = Boolean(shiftedOutline) || cameraTipNeedsReview(hit, boardPoint);
            traceCamera("tip", {
              point: result.tip, boardPoint, label: hit.label, uncertain: Boolean(hit.uncertain)
            });
            if (hit.uncertain && pendingCheckout) {
              impactScan = queuedImpact = null;
            } else if (hit.uncertain) {
              showDetection(`Dart ${hits.length + 1} · Near a wire. Tap ? after your visit.`);
              registerDart({ ...hit, value: null, label: "?",
                options: wireOptions(hit, boardPoint), tip: result.tip, flightPoints: result.flightPoints }, current);
            } else if (hit.value || visibleMiss(result.tip, transform)) {
              registerDart({ ...hit, tip: result.tip, flightPoints: result.flightPoints }, current);
            }
          } else if (result && pendingCheckout) {
            impactScan = queuedImpact = null;
          } else if (result) {
            impactScan = null;
            const overlap = result.nearbyFlight && hits.find(hit => hit.flightPoints?.some(([x, y]) =>
              Math.hypot(x - result.nearbyFlight[0], y - result.nearbyFlight[1]) < 14));
            if (result.possibleBounce) queuedImpact = null;

            showDetection(result.possibleBounce
              ? `Dart ${hits.length + 1} · Possible bounce-out. Use Miss to confirm zero.`
              : `Dart ${hits.length + 1} · Impact heard but no score found. Tap ? after your visit.`);
            if (!hits.length && !result.possibleBounce && !result.nearbyFlight) {
              showDetection("Sound heard. No dart seen.");
            } else registerDart({ value: null, label: "?",
              options: result.possibleBounce ? [{ value: 0, label: "Miss" }] : overlap ? [{ value: overlap.value, label: overlap.label }] : [] }, current);
          }
        }
      }
    }
    if (transform && !baseline && !awaitingClear && !submissionFailed && !hits.length) {
      if (!cameraCanCollect()) setStatus("Board aligned. Waiting for your turn…");
      else if (stableFrames < 3) setStatus("Hold the phone and empty board still…");
    }
    previousFrame = current;
    if (calibrationOpen) {
      if (calibrationCircle) {
        context.strokeStyle = calibrationEnds === Infinity ? "#ffe069" : "#79edb0";
        context.lineWidth = Math.max(3, canvas.width / 150);
        context.beginPath();
        context.moveTo(...calibrationCircle.guide[0]);
        for (const point of calibrationCircle.guide.slice(1)) context.lineTo(...point);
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

  }

  function stopStream() {
    request++;
    stopCameraTest();
    closeReview();
    recordButton.disabled = true;
    closeEditor();
    pendingCheckout = null;
    if (checkoutDialog.open) checkoutDialog.close();
    showCalibration(false);
    stopImpact();
    clearInterval(timer);
    stream?.getTracks().forEach(track => track.stop());
    stream = null;
    video.srcObject = null;
    setup.disabled = true;
    baseline = previousFrame = null;
    recentFrames.length = 0;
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
      recordButton.disabled = false;
      if (!transform) showCalibration(true);
      renderHits();
      setStatus(transform ? "Waiting for the board to clear…" : "Keep the whole empty board in view, with 20 at the top. Analysing automatically…");
      capture();
      timer = setInterval(capture, 150);
      if (sharedDetector) sharedTimer = setInterval(captureDetectorFrame, 33);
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
    setup.textContent = "Recalibrate board";
    submitAt = Infinity;
    impactReadyAt = Infinity;
    impactHeard = false;
    showDetection("");
    impactScan = null;
    points = [];
    calibrationCircle = null;
    recentFrames.length = 0;
    queuedImpact = project = null;
    clearInterval(sharedTimer);
    sharedTimer = sharedBoard = earlierSharedBoard = sharedVisit = sharedVideoTime = undefined;
    detectorFrames.length = 0;
    lastOccupied = null;
    transform = alignmentFrame = emptyBoard = baseline = null;
    stableFrames = 0;
    clearFrames = 0;
    awaitingClear = submissionFailed = waitingForTurn = false;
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
    calibrationMessage.textContent = "Hold the phone steady to calibrate";
  });
  miss.addEventListener("click", () => {
    if (miss.disabled) return;
    closeReview();
    closeEditor();
    const unknown = hits.findIndex(hit => hit.value === null);
    if (unknown >= 0 && hits.length === 3) {
      hits[unknown] = { ...hits[unknown], value: 0, label: "Miss" };
      updateVisit();
    } else registerDart({ value: 0, label: "Miss" }, null, "Marked");
  });
  document.addEventListener("visibilitychange", () => {
    if (!active) return;
    if (document.hidden) stopStream();
    else startCamera();
  });
  window.addEventListener("pagehide", stopStream);
})();
