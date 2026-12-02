(function (root) {
  "use strict";

  const dailyStart = Date.parse("2026-12-02T00:00:00Z");
  const cooldown = 24 * 60 * 60 * 1000;
  const monthFormat = new Intl.DateTimeFormat("en-CA", {
    year: "numeric", month: "2-digit", timeZone: "Europe/London"
  });
  const pools = {
    Easy: [
      ["win1", "Win an online match", "wins", 1],
      ["invite4", "Challenge 4 different players", "invites", 4],
      ["out60", "Hit a 60+ checkout", "checkout", 60],
      ["score100", "Score 100+", "score", 100]
    ],
    Medium: [
      ["streak2", "Win 2 online matches in a row", "streak", 2],
      ["win3", "Win 3 online matches", "wins", 3],
      ["out80", "Hit an 80+ checkout", "checkout", 80]
    ],
    Hard: [
      ["streak3", "Win 3 online matches in a row", "streak", 3],
      ["out100", "Hit a ton+ checkout", "checkout", 100],
      ["bull", "Hit a bull-out", "bull", 1],
      ["score180", "Hit a 180", "score", 180],
      ["win5", "Win 5 online matches", "wins", 5]
    ]
  };

  function monthKey(time) {
    const parts = monthFormat.formatToParts(time);
    return parts.find(part => part.type === "year").value + "-" + parts.find(part => part.type === "month").value;
  }

  function hash(value) {
    let number = 2166136261;
    for (const char of value) number = Math.imul(number ^ char.charCodeAt(0), 16777619);
    return (number ^ (number >>> 16)) >>> 0;
  }

  function matchTime(match) {
    for (const value of [match.dateTime, match.completedAt, match.createdAt]) {
      const timestamp = value?.toMillis?.() ?? value;
      const time = typeof timestamp === "number" ? timestamp : Date.parse(timestamp || "");
      if (Number.isFinite(time) && time > 0) return time;
    }
    return NaN;
  }

  function eventsFor(playerKey, matches, invites, now) {
    const events = [];
    for (const match of matches) {
      if (match.matchMode !== "online" || match.mode === "bot" || match.botMode || match.casual || match.forfeitByKey) continue;
      const first = match.playerOneId === playerKey;
      if (!first && match.playerTwoId !== playerKey) continue;
      const time = matchTime(match);
      const won = String(match.playerOneWon).toLowerCase() === "true";
      const otherWon = String(match.playerTwoWon).toLowerCase() === "true";
      if (!Number.isFinite(time) || time > now || won === otherWon || match.playerOneId === match.playerTwoId) continue;
      const prefix = first ? "playerOne" : "playerTwo";
      events.push({ time, matchId: match.matchId, won: first ? won : otherWon, checkout: Number(match[prefix + "HighestOut"]) || 0,
        score: Number(match[prefix + "HighScore"]) || 0, bull: Number(match[prefix + "BullOuts"]) || 0 });
    }
    for (const invite of invites) {
      const time = Number(invite.createdAt);
      if (invite.fromPlayerKey === playerKey && invite.toPlayerKey && invite.toPlayerKey !== playerKey &&
          Number.isFinite(time) && time > 0 && time <= now) events.push({ time, opponent: invite.toPlayerKey });
    }
    // A reload can return the same records in a different order.
    events.sort((a, b) => a.time - b.time
      || String(a.matchId || "").localeCompare(String(b.matchId || ""))
      || String(a.opponent || "").localeCompare(String(b.opponent || ""))
      || Number(a.won) - Number(b.won)
      || a.checkout - b.checkout || a.score - b.score || a.bull - b.bull);
    const matchesSeen = new Set();
    return events.filter(event => {
      if (!event.matchId) return true;
      if (matchesSeen.has(event.matchId)) return false;
      matchesSeen.add(event.matchId);
      return true;
    });
  }

  function tierState(difficulty, challenges, events, now, repeat = false, startAt = 0) {
    let index = 0;
    let availableAt = startAt;
    const completions = [];
    let value = 0;
    const opponents = new Set();
    for (const event of events) {
      const challenge = challenges[repeat ? index % challenges.length : index];
      if (!challenge) break;
      if (event.time < availableAt) continue;
      const [, , metric, target] = challenge;
      if (metric === "invites") {
        if (event.opponent) opponents.add(event.opponent);
        value = opponents.size;
      } else if (!event.opponent) {
        if (metric === "wins") value += Number(event.won);
        else if (metric === "streak") value = event.won ? value + 1 : 0;
        else value = Math.max(value, event[metric]);
      }
      if (value >= target) {
        index++;
        completions.push(event.time);
        availableAt = event.time + cooldown;
        value = 0;
        opponents.clear();
      }
    }
    const active = now >= availableAt ? challenges[repeat ? index % challenges.length : index] : null;
    return {
      difficulty, completed: index, completions,
      availableAt: (repeat || index < challenges.length) && !active ? availableAt : 0,
      active: active ? { label: active[1], target: active[3], value } : null
    };
  }

  function challengesFor(playerKey, matches = [], invites = [], now = Date.now()) {
    const currentMonth = monthKey(now);
    const grouped = new Map([[currentMonth, []]]);
    const daily = [];
    for (const event of eventsFor(playerKey, matches, invites, now)) {
      const month = monthKey(event.time);
      if (month < "2026-11") continue;
      if (event.time >= dailyStart) {
        daily.push(event);
        continue;
      }
      if (!grouped.has(month)) grouped.set(month, []);
      grouped.get(month).push(event);
    }

    const byMonth = {};
    const lastCompletion = new Map();
    let tiers = [];
    function rotation(difficulty, pool, period) {
      const seed = playerKey + "/" + period + "/" + difficulty;
      return [...pool].sort((a, b) => hash(a[0] + "/" + seed) - hash(b[0] + "/" + seed));
    }
    function count(states) {
      for (const state of states) {
        for (const time of state.completions) {
          const month = monthKey(time);
          byMonth[month] = (byMonth[month] || 0) + 1;
          lastCompletion.set(state.difficulty, time);
        }
      }
    }
    for (const [month, events] of [...grouped].sort(([a], [b]) => a.localeCompare(b))) {
      const states = Object.entries(pools).map(([difficulty, pool]) =>
        tierState(difficulty, rotation(difficulty, pool, month).slice(0, 3), events, now));
      count(states);
      if (month === currentMonth) tiers = states;
    }
    if (now >= dailyStart) {
      tiers = Object.entries(pools).map(([difficulty, pool]) => tierState(
        difficulty, rotation(difficulty, pool, "daily"), daily, now, true,
        Math.max(dailyStart, (lastCompletion.get(difficulty) || 0) + cooldown)
      ));
      count(tiers);
    }
    return { tiers, byMonth, completed: byMonth[currentMonth] || 0,
      totalCompleted: Object.values(byMonth).reduce((total, value) => total + value, 0) };
  }

  if (typeof module !== "undefined" && module.exports) module.exports = { challengesFor, monthKey };
  else root.ONMVersusChallenges = { challengesFor, monthKey };
})(typeof window !== "undefined" ? window : globalThis);
