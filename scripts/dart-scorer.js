const MAX_VISIT = 180;
let STARTING_SCORE = 501;
let LEGS_TO_WIN = 2;
let GAME_TYPE = "bestOf";
let IN_MODE = "straight";
let CUSTOM_START_SCORE = 901;
let MATCH_MODE = "local";
let STATS_MODE = "casual";
window.STATS_MODE = STATS_MODE;

const params = new URLSearchParams(window.location.search);
const TOURNAMENT_MODE = params.get("mode") === "tournament";
let tournamentMatch = null;
const BOT_MODE = params.get("mode") === "bot";
const PAGE_MODE = ["league","versus"].includes(params.get("mode")) ? "league" : "casual";

function lockScorerZoom() {
  document.addEventListener("gesturestart", event => event.preventDefault(), { passive: false });
  document.addEventListener("gesturechange", event => event.preventDefault(), { passive: false });
  document.addEventListener("gestureend", event => event.preventDefault(), { passive: false });

  let lastTouchEnd = 0;

  document.addEventListener("touchend", event => {
    const now = Date.now();

    if (now - lastTouchEnd <= 300 && !event.target.closest("#leaderboardView")) {
      event.preventDefault();
    }

    lastTouchEnd = now;
  }, { passive: false });
}

lockScorerZoom();

document.body.classList.toggle("casualMode", PAGE_MODE === "casual");
document.body.classList.toggle("leagueMode", PAGE_MODE !== "casual");


const state = {
  currentPlayer: 0,
  visitHistory: [],
  legJustWon: false,
  matchStartedAt: null,
  winnerIndex: null,
  players: [
    {
      score: STARTING_SCORE,
      legs: 0,
      totalScored: 0,
      dartsThrown: 0,
      lastScore: null,
      checkoutHits: 0,
      checkoutAttempts: 0,
      highestOut: 0,
      highScore: 0,
      oneEightys: 0,
      bullOuts: 0,
      legDarts: [],
      currentLegDarts: 0,
      firstNineScored: 0,
      firstNineDarts: 0,
      currentLegFirstNineScored: 0,
      currentLegFirstNineDarts: 0
    },
    {
      score: STARTING_SCORE,
      legs: 0,
      totalScored: 0,
      dartsThrown: 0,
      lastScore: null,
      checkoutHits: 0,
      checkoutAttempts: 0,
      highestOut: 0,
      highScore: 0,
      oneEightys: 0,
      bullOuts: 0,
      legDarts: [],
      currentLegDarts: 0,
      firstNineScored: 0,
      firstNineDarts: 0,
      currentLegFirstNineScored: 0,
      currentLegFirstNineDarts: 0
    },
  ]
};

const CHECKOUTS = {
  170: "T20 · T20 · Bull",
  167: "T20 · T19 · Bull",
  164: "T20 · T18 · Bull",
  161: "T20 · T17 · Bull",
  160: "T20 · T20 · D20",
  158: "T20 · T20 · D19",
  157: "T20 · T19 · D20",
  156: "T20 · T20 · D18",
  155: "T20 · T15 · Bull",
  154: "T20 · T18 · D20",
  153: "T20 · T19 · D18",
  152: "T20 · T20 · D16",
  151: "T20 · T17 · D20",
  150: "T20 · T18 · D18",
  149: "T20 · T19 · D16",
  148: "T20 · T16 · D20",
  147: "T20 · T17 · D18",
  146: "T20 · T18 · D16",
  145: "T20 · T15 · D20",
  144: "T20 · T20 · D12",
  143: "T20 · T17 · D16",
  142: "T20 · T14 · D20",
  141: "T20 · T15 · D18",
  140: "T20 · T16 · D16",
  139: "T20 · T13 · D20",
  138: "T20 · T14 · D18",
  137: "T17 · T18 · D16",
  136: "T20 · T20 · D8",
  135: "T20 · T15 · D15",
  134: "T20 · T14 · D16",
  133: "T20 · T19 · D8",
  132: "T20 · T20 · D6",
  131: "T20 · T13 · D16",
  130: "T20 · T18 · D8",
  129: "T20 · T19 · D6",
  128: "T18 · T14 · D16",
  127: "T19 · T18 · D8",
  126: "T19 · T19 · D6",
  125: "Bull · T20 · D20",
  124: "T20 · D16 · D16",
  123: "T19 · T16 · D9",
  122: "T18 · T20 · D4",
  121: "T20 · T15 · D8",
  120: "T20 · 20 · D20",
  119: "T19 · T10 · D16",
  118: "T20 · 18 · D20",
  117: "T20 · 17 · D20",
  116: "T20 · 16 · D20",
  115: "T20 · 15 · D20",
  114: "T20 · 14 · D20",
  113: "T20 · 13 · D20",
  112: "T20 · 20 · D16",
  111: "T20 · 19 · D16",
  110: "T20 · 18 · D16",
  109: "T20 · 17 · D16",
  108: "T20 · 16 · D16",
  107: "T19 · 18 · D16",
  106: "T20 · 14 · D16",
  105: "T20 · 13 · D16",
  104: "T18 · 18 · D16",
  103: "T20 · 11 · D16",
  102: "T20 · 10 · D16",
  101: "T17 · 18 · D16",
  100: "T20 · D20",
  99: "T19 · 10 · D16",
  98: "T20 · D19",
  97: "T19 · D20",
  96: "T20 · D18",
  95: "T15 · 18 · D16",
  94: "T18 · D20",
  93: "T19 · D18",
  92: "T20 · D16",
  91: "T17 · D20",
  90: "T18 · D18",
  89: "T19 · D16",
  88: "T16 · D20",
  87: "T17 · D18",
  86: "T18 · D16",
  85: "T15 · D20",
  84: "T20 · D12",
  83: "T17 · D16",
  82: "T14 · D20",
  81: "T15 · D18",
  80: "T16 · D16",
  79: "T13 · D20",
  78: "T14 · D18",
  77: "T15 · D16",
  76: "T20 · D8",
  75: "T15 · D15",
  74: "T14 · D16",
  73: "T19 · D8",
  72: "T20 · D6",
  71: "T13 · D16",
  70: "T18 · D8",
  69: "T19 · D6",
  68: "T16 · D10",
  67: "T17 · D8",
  66: "T10 · D18",
  65: "T15 · D10",
  64: "D16 · D16",
  63: "T13 · D12",
  62: "T10 · D16",
  61: "T15 · D8",
  60: "20 · D20",
  59: "19 · D20",
  58: "18 · D20",
  57: "17 · D20",
  56: "16 · D20",
  55: "15 · D20",
  54: "14 · D20",
  53: "13 · D20",
  52: "20 · D16",
  51: "19 · D16",
  50: "18 · D16",
  49: "17 · D16",
  48: "16 · D16",
  47: "15 · D16",
  46: "14 · D16",
  45: "13 · D16",
  44: "12 · D16",
  43: "11 · D16",
  42: "10 · D16",
  41: "9 · D16",
  40: "D20",
  39: "7 · D16",
  38: "D19",
  37: "5 · D16",
  36: "D18",
  35: "3 · D16",
  34: "D17",
  33: "1 · D16",
  32: "D16",
  31: "15 · D8",
  30: "D15",
  29: "13 · D8",
  28: "D14",
  27: "11 · D8",
  26: "D13",
  25: "9 · D8",
  24: "D12",
  23: "7 · D8",
  22: "D11",
  21: "5 · D8",
  20: "D10",
  19: "3 · D8",
  18: "D9",
  17: "1 · D8",
  16: "D8",
  15: "7 · D4",
  14: "D7",
  13: "5 · D4",
  12: "D6",
  11: "3 · D4",
  10: "D5",
  9: "1 · D4",
  8: "D4",
  7: "3 · D2",
  6: "D3",
  5: "1 · D2",
  4: "D2",
  3: "1 · D1",
  2: "D1",
};

const POSSIBLE_CHECKOUTS = new Set(Object.keys(CHECKOUTS).map(Number));

const FORCED_BULL_OUTS = new Set([155, 161, 164, 167, 170]);

function canAskBullOut(score) {
  return score >= 50 && score <= 170 && POSSIBLE_CHECKOUTS.has(score);
}

function getBullOutPromptConfig(score) {
  const forcedBullOut = FORCED_BULL_OUTS.has(score);

  return {
    forcedBullOut,
    bullOutOptions: !forcedBullOut && canAskBullOut(score) ? ["No", "Yes"] : null,
    bullOutDefault: "No"
  };
}

let pendingCheckoutPrompt = null;
let loggedInUser = null;

let onlineInviteAccepted = false;
let onlineInviteId = null;
let onlineRole = null; // "host" or "guest"
let onlineMatchId = null;
let lobbyCountdownInterval = null;
let lobbyCountdownEndsAt = null;
let lastOnlineStatus = null;
let onlineDeciderOpened = false;
let onlineCoinStarted = false;
let onlineBullSubmitted = false;
let onlineResultSaved = false;
let competitiveLobbyMode = false;
let competitiveLegsCount = 3;
let competitiveDeciderType = "coin";
let readyDeciderMatchId = "";
let competitiveGameType = "bestOf";
let molVictoryShownForMatchId = null;
let currentLeagueProfile = null;
let currentVersusMatches = [];
let versusRankingInvites = null;
let versusSummaryPeriod = "total";
let versusMatchHistoryAvailable = false;

let gameOnAnnouncedForMatchId = null;

let onlineHeartbeatInterval = null;
let onlineDisconnectInterval = null;
let onlineClockMatchId = null;
let onlineConnectionUnsubscribe = null;
let onlineClockWritePending = false;
let onlineMatchConnected = false;
let refreshActiveOnlineMatch = null;
let savedResumeTimer = null;
let savedResumeMatchUnsubscribe = null;

const ONLINE_HEARTBEAT_MS = 10000;
const ONLINE_MISSING_AFTER_MS = 25000;
const ONLINE_THROW_WARNING_MS = 30000;
const ONLINE_THROW_LIMIT_MS = 60000;
const ONLINE_REJOIN_MS = 60000;

const ONLINE_SESSION_KEY = "onmActiveDartMatch";

function onlineMatchNow() {
  return window.ONMLiveDarts?.serverNow?.() ?? Date.now();
}

function onlineTurnStartedAt(match) {
  return Number(match.game?.turnStartedAt || match.game?.lastCallout?.createdAt || match.startedAt || 0);
}

function onlineSecondsLeft(deadline, now) {
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}

function pauseOnlineMatch(match, playerKey, now, reason = "disconnected") {
  if (match?.status !== "playing" || match.reconnect || !match.game?.players?.[playerKey]) return;
  return {
    ...match,
    reconnect: { playerKey, deadline: now + ONLINE_REJOIN_MS, reason },
    presence: { ...match.presence, [playerKey]: { online: false, lastSeen: now } }
  };
}

function advanceOnlineMatchClock(match, myKey, now) {
  if (match?.status !== "playing" || !match.game?.players?.[myKey]) return;
  const opponentKey = onlinePlayerKeys(match).find(key => key !== myKey);
  if (match.reconnect) {
    const { playerKey, deadline } = match.reconnect;
    if (now < deadline) return;
    const winnerKey = onlinePlayerKeys(match).find(key => key !== playerKey);
    if (!winnerKey || !match.game.players[playerKey]) return;
    const completed = { ...match };
    delete completed.reconnect;
    return {
      ...completed,
      status: "complete",
      winnerKey,
      winnerName: match.game.players[winnerKey]?.name || "Opponent",
      loserKey: playerKey,
      loserName: match.game.players[playerKey].name || "Player",
      forfeitByKey: playerKey,
      completedAt: now,
      sheetSaved: false
    };
  }

  const lastSeen = Number(match.presence?.[opponentKey]?.lastSeen || match.startedAt || 0);
  if (lastSeen && now >= lastSeen + ONLINE_MISSING_AFTER_MS) {
    return pauseOnlineMatch(match, opponentKey, now);
  }

  const turnStartedAt = onlineTurnStartedAt(match);
  if (turnStartedAt && now >= turnStartedAt + ONLINE_THROW_LIMIT_MS) {
    return pauseOnlineMatch(match, match.game.currentPlayerKey, turnStartedAt + ONLINE_THROW_LIMIT_MS, "throw-timeout");
  }
}

function canSubmitOnlineVisit(match, playerKey, now) {
  if (match?.status !== "playing" || match.game?.currentPlayerKey !== playerKey) return false;
  if (match.reconnect) {
    return match.reconnect.reason === "throw-timeout" && match.reconnect.playerKey === playerKey &&
      now < match.reconnect.deadline;
  }
  const startedAt = onlineTurnStartedAt(match);
  return !startedAt || now < startedAt + ONLINE_THROW_LIMIT_MS + ONLINE_REJOIN_MS;
}

function resumeOnlineMatchState(match, myKey, now) {
  if (!match || !onlinePlayerKeys(match).includes(myKey) ||
      ["left", "cancelled", "closed", "abandoned", "complete"].includes(match.status)) return;
  if (match.reconnect && now >= match.reconnect.deadline) {
    return advanceOnlineMatchClock(match, myKey, now);
  }

  const resumed = {
    ...match,
    presence: { ...match.presence, [myKey]: { online: true, lastSeen: now } }
  };
  if (match.reconnect?.playerKey === myKey) {
    delete resumed.reconnect;
    resumed.game = { ...match.game, turnStartedAt: now };
  }
  return resumed;
}

function showOpponentMissingOverlay(message, { idle = false } = {}) {
  let overlay = document.getElementById("onlineReconnectOverlay");
  if (!overlay) {
    document.body.insertAdjacentHTML("beforeend", `
      <div id="onlineReconnectOverlay" class="modalOverlay">
        <div class="modalCard">
          <div class="modalHeader"><div id="onlineReconnectTitle" class="modalTitle">Online match paused</div></div>
          <div class="modalBody">
            <p id="onlineReconnectText" role="status"></p>
            <button id="onlineIdleRejoinBtn" type="button" class="btn btnPrimary" hidden>Rejoin and throw</button>
          </div>
        </div>
      </div>
    `);
    overlay = document.getElementById("onlineReconnectOverlay");
    document.getElementById("onlineIdleRejoinBtn")?.addEventListener("click", rejoinIdleOnlineTurn);
  }
  overlay?.classList.remove("hidden");
  const title = document.getElementById("onlineReconnectTitle");
  if (title) title.textContent = idle ? "You’re idle" : "Online match paused";
  const button = document.getElementById("onlineIdleRejoinBtn");
  if (button) button.hidden = !idle;
  const text = document.getElementById("onlineReconnectText");
  if (text && text.textContent !== message) text.textContent = message;
}

function hideOpponentMissingOverlay() {
  document.getElementById("onlineReconnectOverlay")?.classList.add("hidden");
}

async function rejoinIdleOnlineTurn(event) {
  prepareVersusCalloutAudio();
  const button = event.currentTarget;
  const matchId = onlineMatchId;
  const myKey = getCurrentPlayerKey();
  if (!matchId || !onlineMatchConnected) return;
  const { db, ref, runTransaction } = window.ONMLiveDarts;
  button.disabled = true;
  try {
    const matchRef = ref(db, `onlineMatches/${matchId}`);
    const result = await runTransaction(matchRef, live => {
      if (live?.reconnect?.reason !== "throw-timeout" || live.reconnect.playerKey !== myKey) return;
      return resumeOnlineMatchState(live, myKey, onlineMatchNow());
    }, { applyLocally: false });
    if (result.committed && result.snapshot.val()?.status === "complete") {
      await saveCompletedOnlineMatch(matchRef);
    }
  } catch (err) {
    console.warn("Could not resume the idle turn:", err);
    showOnlineNotice("Could not rejoin the match. Please try again.");
  } finally {
    button.disabled = false;
  }
}

function renderOnlineMatchClock(match, myKey, now = onlineMatchNow()) {
  if (match?.status !== "playing") return;
  syncVersusScoreControls();
  const idle = match.reconnect?.playerKey === myKey && match.reconnect.reason === "throw-timeout";
  if (!onlineMatchConnected) {
    showOpponentMissingOverlay("Connection lost. Rejoin when your connection returns.");
  } else if (idle) {
    const seconds = onlineSecondsLeft(match.reconnect.deadline, now);
    showOpponentMissingOverlay(`${seconds}s to rejoin and take your throw.`, { idle: true });
  } else if (match.reconnect && match.reconnect.playerKey !== myKey) {
    const seconds = onlineSecondsLeft(match.reconnect.deadline, now);
    showOpponentMissingOverlay(`Opponent disconnected. ${seconds}s to rejoin.`);
  } else {
    hideOpponentMissingOverlay();
  }

  renderVersusTurnLabel(match, myKey, now);
}

function renderVersusTurnLabel(match, myKey, now) {
  const startedAt = onlineTurnStartedAt(match);
  const activeKey = match.game.currentPlayerKey;
  const name = firstNameOnly(match.game.players?.[activeKey]?.name) || "Opponent";
  const warning = startedAt && !match.reconnect && now >= startedAt + ONLINE_THROW_WARNING_MS;
  const seconds = onlineSecondsLeft(startedAt + ONLINE_THROW_LIMIT_MS, now);
  els.turnMessage.textContent = warning
    ? (activeKey === myKey ? `${seconds}s to throw` : `${name} has ${seconds}s to throw`)
    : `${name}'s turn`;
}

function isVersusScorer() {
  return PAGE_MODE === "league" || MATCH_MODE === "online" || Boolean(onlineMatchId);
}

function canUseVersusKeypad() {
  const match = window.currentOnlineMatch;
  return Boolean(onlineMatchId && onlineMatchConnected && match?.matchId === onlineMatchId && !match.reconnect &&
    canSubmitOnlineVisit(match, getCurrentPlayerKey(), onlineMatchNow()));
}

function syncVersusScoreControls() {
  const enabled = canUseVersusKeypad();
  els.submit.disabled = !enabled;
  els.keypad.classList.toggle("disabled", !enabled);
  els.keypad.querySelectorAll("button").forEach(button => { button.disabled = !enabled; });
}

function lockFinishedVersusScorer() {
  closeCheckoutPrompt();
  closeEditOnlineScore();
  els.statsOverlay?.classList.add("hidden");
  els.input.value = "";
  syncVersusScoreControls();
  els.onlineTurnOverlay?.classList.add("hidden");
}

function writeOnlineHeartbeat() {
  if (!onlineMatchConnected || !onlineMatchId || !window.ONMLiveDarts || onlineClockWritePending) return;
  const myKey = getCurrentPlayerKey();
  if (!myKey || window.currentOnlineMatch?.reconnect?.playerKey === myKey) return;
  const { db, ref, update } = window.ONMLiveDarts;
  void update(ref(db, `onlineMatches/${onlineMatchId}/presence/${myKey}`), {
    online: true, lastSeen: onlineMatchNow()
  }).catch(err => console.warn("Could not update match presence:", err));
}

function stopOnlineMatchClock() {
  clearInterval(onlineHeartbeatInterval);
  clearInterval(onlineDisconnectInterval);
  onlineConnectionUnsubscribe?.();
  onlineConnectionUnsubscribe = null;
  onlineClockMatchId = null;
  onlineMatchConnected = false;
  hideOpponentMissingOverlay();
}

function returnToOnlineRejoin(match, keepLeagueMode = true) {
  stopOnlineMatchClock();
  resetOnlineLobbyState({ keepLeagueMode });
  initialisePageModeView();
  showLeagueResumePrompt(match);
}

function startOnlineMatchClock(matchId, myKey) {
  if (onlineClockMatchId === matchId) return;
  stopOnlineMatchClock();
  onlineClockMatchId = matchId;
  const { db, ref, onValue, runTransaction } = window.ONMLiveDarts;
  const matchRef = ref(db, `onlineMatches/${matchId}`);
  let connectionRevision = 0;
  onlineConnectionUnsubscribe = onValue(ref(db, ".info/connected"), async snapshot => {
    const revision = ++connectionRevision;
    const connected = snapshot.val() === true;
    onlineMatchConnected = false;
    if (connected) {
      const synced = await refreshActiveOnlineMatch?.();
      if (!synced || revision !== connectionRevision || onlineClockMatchId !== matchId) return;
      onlineMatchConnected = true;
      writeOnlineHeartbeat();
    }
    renderOnlineMatchClock(window.currentOnlineMatch, myKey);
  });
  onlineHeartbeatInterval = setInterval(writeOnlineHeartbeat, ONLINE_HEARTBEAT_MS);
  onlineDisconnectInterval = setInterval(async () => {
    if (onlineMatchId !== matchId) return;
    const match = window.currentOnlineMatch;
    const now = onlineMatchNow();
    renderOnlineMatchClock(match, myKey, now);
    if (!onlineMatchConnected || onlineClockWritePending || !advanceOnlineMatchClock(match, myKey, now)) return;

    onlineClockWritePending = true;
    try {
      const result = await runTransaction(matchRef, live => advanceOnlineMatchClock(live, myKey, onlineMatchNow()), { applyLocally: false });
      if (result.committed && result.snapshot.val()?.status === "complete") await saveCompletedOnlineMatch(matchRef);
    } catch (err) {
      console.warn("Could not advance match clock:", err);
    } finally {
      onlineClockWritePending = false;
    }
  }, 1000);
}

function cacheOnlineSession(session) {
  try {
    if (session) localStorage.setItem(ONLINE_SESSION_KEY, JSON.stringify(session));
    else localStorage.removeItem(ONLINE_SESSION_KEY);
  } catch (err) {
    console.warn("Could not cache the Versus session:", err);
  }
}

function saveOnlineSession() {
  if (!onlineMatchId || !onlineRole) return;
  cacheOnlineSession({
    matchId: onlineMatchId,
    role: onlineRole,
    inviteId: onlineInviteId,
    savedAt: Date.now()
  });
}

function clearOnlineSession() {
  cacheOnlineSession(null);
  hideLeagueResumePrompt();
}

async function getSavedOnlineSessionMatch() {
  const live = window.ONMLiveDarts;
  const myKey = getCurrentPlayerKey();
  if (!live || !myKey) return null;

  let cached;
  try {
    cached = JSON.parse(localStorage.getItem(ONLINE_SESSION_KEY) || "null");
  } catch {
    // The account's active match can still be recovered from Firebase.
  }

  const { db, ref, get } = live;
  async function inspect(matchId) {
    if (typeof matchId !== "string" || !matchId || !/^[a-zA-Z0-9_-]+$/.test(matchId)) return null;
    const match = (await get(ref(db, `onlineMatches/${matchId}`))).val();
    if (!match || ["left", "cancelled", "closed", "abandoned"].includes(match.status) ||
        (match.status === "complete" && match.forfeitByKey === myKey)) return null;

    const role = match.hostPlayerKey === myKey ? "host" : match.guestPlayerKey === myKey ? "guest" : "";
    if (!role) return null;
    if (match.status === "complete" && matchId !== cached?.matchId) return null;
    const session = { matchId, role, inviteId: match.inviteId || (matchId === cached?.matchId ? cached?.inviteId : null) || null, savedAt: Date.now() };
    cacheOnlineSession(session);
    return { session, match: { ...match, matchId } };
  }

  const local = await inspect(cached?.matchId);
  if (local && local.match.status !== "complete") return local;

  const activeMatchId = (await get(ref(db, `presence/${myKey}/activeMatchId`))).val();
  if (activeMatchId && activeMatchId !== cached?.matchId) {
    const active = await inspect(activeMatchId);
    if (active) return active;
  }
  return local;
}

function watchForVersusRejoin(playerKey) {
  const live = window.ONMLiveDarts;
  const { db, ref, onValue } = live;
  let checking = false;
  let checkAgain = false;

  async function check() {
    if (onlineMatchId || getCurrentPlayerKey() !== playerKey) return;
    if (checking) {
      checkAgain = true;
      return;
    }

    checking = true;
    try {
      const saved = await getSavedOnlineSessionMatch();
      if (saved && !onlineMatchId && getCurrentPlayerKey() === playerKey &&
          document.getElementById("leagueResumeMatchCard")?.classList.contains("hidden")) {
        showLeagueResumePrompt(saved.match);
        showVersusPanel(false);
      }
    } catch (err) {
      console.warn("Could not check for a Versus match to rejoin:", err);
    } finally {
      checking = false;
      if (checkAgain) {
        checkAgain = false;
        void check();
      }
    }
  }

  onValue(ref(db, `presence/${playerKey}/activeMatchId`), check, err => {
    console.warn("Could not watch the active Versus match:", err);
  });
  onValue(ref(db, ".info/connected"), snapshot => {
    if (snapshot.val()) void check();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void check();
  });
  void check();
}

function getLeagueResumeOpponentName(match) {
  const myKey = getCurrentPlayerKey();

  if (myKey === match.hostPlayerKey) return match.guestName || "Opponent";
  if (myKey === match.guestPlayerKey) return match.hostName || "Opponent";

  return match.guestName || match.hostName || "Opponent";
}

function getMatchFormatLabel(gameType = "bestOf", legsCount = 3) {
  const count = Number(legsCount || 3);
  return gameType === "firstTo" ? `FT${count}` : `BO${count}`;
}

function getMatchInviteText(hostName, gameType = "bestOf", legsCount = 3) {
  return `${hostName} has invited you to a friendly online ${getMatchFormatLabel(gameType, legsCount)} game.`;
}

function showLeagueResumePrompt(match) {
  const card = document.getElementById("leagueResumeMatchCard");
  const title = document.getElementById("leagueResumeMatchTitle");
  const meta = document.getElementById("leagueResumeMatchMeta");
  const countdown = document.getElementById("leagueResumeCountdown");
  const button = document.getElementById("leagueResumeMatchBtn");

  if (!card) return;

  hideLeagueResumePrompt();
  card.classList.remove("hidden");

  const myKey = getCurrentPlayerKey();
  const { db, ref, onValue, runTransaction, setPresenceStatus } = window.ONMLiveDarts;
  const matchRef = ref(db, `onlineMatches/${match.matchId}`);
  let expiryPending = false;

  function display(latest) {
    clearInterval(savedResumeTimer);
    const opponentName = getLeagueResumeOpponentName(latest);
    const format = getMatchFormatLabel(latest.settings?.gameType, Number(latest.settings?.legsCount || 3));
    const completed = latest.status === "complete";
    if (title) title.textContent = completed ? `Result vs ${opponentName}` : `Rejoin vs ${opponentName}`;
    if (button && !button.disabled) button.textContent = completed ? "View result" : "Rejoin game";
    const deadline = latest.reconnect?.deadline;
    const mine = latest.reconnect?.playerKey === myKey;
    if (meta) meta.textContent = deadline && !mine ? `${format} · Opponent disconnected` : format;
    if (countdown) countdown.hidden = !deadline;
    if (!deadline) return;

    const updateCountdown = async () => {
      const seconds = onlineSecondsLeft(deadline, onlineMatchNow());
      const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
      if (countdown) countdown.textContent = `${time} to rejoin`;
      if (seconds > 0 || expiryPending || !navigator.onLine) return;
      expiryPending = true;
      try {
        const result = await runTransaction(matchRef, live => {
          if (!live?.reconnect) return;
          return advanceOnlineMatchClock(live, myKey, onlineMatchNow());
        }, { applyLocally: false });
        if (result.committed && result.snapshot.val()?.status === "complete") await saveCompletedOnlineMatch(matchRef);
      } catch (err) {
        console.warn("Could not resolve the rejoin window:", err);
      } finally {
        expiryPending = false;
      }
    };
    void updateCountdown();
    savedResumeTimer = setInterval(updateCountdown, 1000);
  }

  display(match);
  savedResumeMatchUnsubscribe = onValue(matchRef, snapshot => {
    const latest = snapshot.val();
    if (latest?.status === "complete" && latest.forfeitByKey === myKey) {
      clearOnlineSession();
      if (setPresenceStatus) void setPresenceStatus(myKey, "online").catch(err => console.warn("Could not update presence:", err));
      showOnlineNotice("The rejoin window expired. You forfeited the match.");
    } else if (!latest || ["left", "cancelled", "closed", "abandoned"].includes(latest.status)) {
      clearOnlineSession();
    } else {
      display(latest);
    }
  });
}

function hideLeagueResumePrompt() {
  clearInterval(savedResumeTimer);
  savedResumeTimer = null;
  savedResumeMatchUnsubscribe?.();
  savedResumeMatchUnsubscribe = null;
  document.getElementById("leagueResumeMatchCard")?.classList.add("hidden");
}

const els = {
  cards: [document.getElementById("playerOneCard"), document.getElementById("playerTwoCard")],
  names: [document.getElementById("playerOneName"), document.getElementById("playerTwoName")],
  scores: [document.getElementById("playerOneScore"), document.getElementById("playerTwoScore")],
  legs: [document.getElementById("playerOneLegs"), document.getElementById("playerTwoLegs")],
  avgs: [document.getElementById("playerOneAvg"), document.getElementById("playerTwoAvg")],
  lasts: [document.getElementById("playerOneLast"), document.getElementById("playerTwoLast")],
  darts: [document.getElementById("playerOneDarts"), document.getElementById("playerTwoDarts")],
  input: document.getElementById("scoreInput"),
  submit: document.getElementById("submitScoreBtn"),
  checkoutPhotoBtn: document.getElementById("checkoutPhotoBtn"),
  checkoutPhotoInput: document.getElementById("checkoutPhotoInput"),
  checkoutPhotoOverlay: document.getElementById("checkoutPhotoOverlay"),
  checkoutPhotoTitle: document.getElementById("checkoutPhotoTitle"),
  checkoutPhotoText: document.getElementById("checkoutPhotoText"),
  checkoutPhotoImage: document.getElementById("checkoutPhotoImage"),
  checkoutPhotoReactionBlock: document.getElementById("checkoutPhotoReactionBlock"),
  closeCheckoutPhotoBtn: document.getElementById("closeCheckoutPhotoBtn"),
  dismissCheckoutPhotoBtn: document.getElementById("dismissCheckoutPhotoBtn"),
  turnMessage: document.getElementById("turnMessage"),
  keypad: document.querySelector(".keypad"),
  newGame: document.getElementById("newGameBtn"),
  impossibleOverlay: document.getElementById("impossibleOverlay"),
  impossibleText: document.getElementById("impossibleText"),
  checkoutOverlay: document.getElementById("checkoutOverlay"),
  doublePromptBlock: document.getElementById("doublePromptBlock"),
  doublePromptOptions: document.getElementById("doublePromptOptions"),
  checkoutPromptBlock: document.getElementById("checkoutPromptBlock"),
  checkoutPromptOptions: document.getElementById("checkoutPromptOptions"),
  confirmCheckoutPromptBtn: document.getElementById("confirmCheckoutPromptBtn"),
  checkouts: [
    document.getElementById("playerOneCheckout"),
    document.getElementById("playerTwoCheckout")
  ],
  setupCard: document.getElementById("scorerSetupCard"),
  scorerCard: document.querySelector(".scorerCard"),
  setupPlayerOneName: document.getElementById("setupPlayerOneName"),
  setupPlayerTwoName: document.getElementById("setupPlayerTwoName"),
  bestFirstToggle: document.getElementById("bestFirstToggle"),
  bestOfBtn: document.getElementById("bestOfBtn"),
  firstToBtn: document.getElementById("firstToBtn"),
  legsCount: document.getElementById("legsCount"),
  legsDownBtn: document.getElementById("legsDownBtn"),
  legsUpBtn: document.getElementById("legsUpBtn"),
  startScorerGameBtn: document.getElementById("startScorerGameBtn"),
  customScoreBtn: document.getElementById("customScoreBtn"),
  customScoreOverlay: document.getElementById("customScoreOverlay"),
  customScoreInput: document.getElementById("customScoreInput"),
  closeCustomScoreBtn: document.getElementById("closeCustomScoreBtn"),
  confirmCustomScoreBtn: document.getElementById("confirmCustomScoreBtn"),
  editOnlineScoreOverlay: document.getElementById("editOnlineScoreOverlay"),
  closeEditOnlineScoreBtn: document.getElementById("closeEditOnlineScoreBtn"),
  editOnlineScoreInput: document.getElementById("editOnlineScoreInput"),
  editOnlineScoreMessage: document.getElementById("editOnlineScoreMessage"),
  submitEditOnlineScoreBtn: document.getElementById("submitEditOnlineScoreBtn"),
  startScoreSwitch: document.getElementById("startScoreSwitch"),
  inModeSwitch: document.getElementById("inModeSwitch"),
  quitGameBtn: document.getElementById("quitGameBtn"),
  gameSettingsBtn: document.getElementById("gameSettingsBtn"),
  gameTitleText: document.getElementById("gameTitleText"),
  statsBtn: document.getElementById("statsBtn"),
  statsOverlay: document.getElementById("statsOverlay"),
  closeStatsBtn: document.getElementById("closeStatsBtn"),
  statsMatchTitle: document.getElementById("statsMatchTitle"),
  statsMatchDate: document.getElementById("statsMatchDate"),
  statsPlayerOneName: document.getElementById("statsPlayerOneName"),
  statsPlayerTwoName: document.getElementById("statsPlayerTwoName"),
  statsPlayerOneLegs: document.getElementById("statsPlayerOneLegs"),
  statsPlayerTwoLegs: document.getElementById("statsPlayerTwoLegs"),
  statsPlayerOneWon: document.getElementById("statsPlayerOneWon"),
  statsPlayerTwoWon: document.getElementById("statsPlayerTwoWon"),
  statsRows: document.getElementById("statsRows"),
  quitConfirmOverlay: document.getElementById("quitConfirmOverlay"),
  closeQuitConfirmBtn: document.getElementById("closeQuitConfirmBtn"),
  cancelQuitBtn: document.getElementById("cancelQuitBtn"),
  confirmQuitBtn: document.getElementById("confirmQuitBtn"),
  settingsOverlay: document.getElementById("settingsOverlay"),
  closeSettingsBtn: document.getElementById("closeSettingsBtn"),
  matchCompleteActions: document.getElementById("matchCompleteActions"),
  rematchBtn: document.getElementById("rematchBtn"),
  continueAfterMatchBtn: document.getElementById("continueAfterMatchBtn"),
  matchModeSwitch: document.getElementById("matchModeSwitch"),
  addOpponentBtn: document.getElementById("addOpponentBtn"),
  opponentOverlay: document.getElementById("opponentOverlay"),
  closeOpponentBtn: document.getElementById("closeOpponentBtn"),
  linkedPlayersList: document.getElementById("linkedPlayersList"),
  unlinkedPlayersList: document.getElementById("unlinkedPlayersList"),
  guestPlayerBtn: document.getElementById("guestPlayerBtn"),
  guestPlayerOverlay: document.getElementById("guestPlayerOverlay"),
  closeGuestPlayerBtn: document.getElementById("closeGuestPlayerBtn"),
  guestPlayerNameInput: document.getElementById("guestPlayerNameInput"),
  confirmGuestPlayerBtn: document.getElementById("confirmGuestPlayerBtn"),
  setupPlayerOneDisplay: document.getElementById("setupPlayerOneDisplay"),
  setupPlayerOneImage: document.getElementById("setupPlayerOneImage"),
  profileOverlay: document.getElementById("profileOverlay"),
  closeProfileBtn: document.getElementById("closeProfileBtn"),
  checkoutModal: document.querySelector(".checkoutModal"),
  statsModeSwitch: document.getElementById("statsModeSwitch"),
  statsModeText: document.getElementById("statsModeText"),
  setupPlayerTwoTile: document.getElementById("setupPlayerTwoTile"),
  fullscreenBtn: document.getElementById("fullscreenBtn"),
  guestPlayerOneName: document.getElementById("guestPlayerOneName"),
  guestPlayerTwoName: document.getElementById("guestPlayerTwoName"),
  guestPlayersSetup: document.getElementById("namePlayersSetup"),
  guestPlayerOneName: document.getElementById("guestPlayerOneName"),
  guestPlayerTwoName: document.getElementById("guestPlayerTwoName"),
  playerTwoNameField: document.getElementById("playerTwoNameField"),
  inviteOpponentSetupBtn: document.getElementById("inviteOpponentSetupBtn"),
  startDeciderScreen: document.getElementById("startDeciderScreen"),
  deciderQuitBtn: document.getElementById("deciderQuitBtn"),
  deciderChoiceView: document.getElementById("deciderChoiceView"),
  chooseBullBtn: document.getElementById("chooseBullBtn"),
  chooseCoinBtn: document.getElementById("chooseCoinBtn"),
  skipDeciderBtn: document.getElementById("skipDeciderBtn"),
  bullDeciderView: document.getElementById("bullDeciderView"),
  bullDeciderPrompt: document.getElementById("bullDeciderPrompt"),
  bullBoard: document.getElementById("bullBoard"),
  coinDeciderView: document.getElementById("coinDeciderView"),
  coinResultText: document.getElementById("coinResultText"),
  coinBtn: document.getElementById("coinBtn"),
  startDeciderBtn: document.getElementById("startDeciderBtn"),
  bullPlayerOneBox: document.getElementById("bullPlayerOneBox"),
  bullPlayerTwoBox: document.getElementById("bullPlayerTwoBox"),
  bullPlayerOneName: document.getElementById("bullPlayerOneName"),
  bullPlayerTwoName: document.getElementById("bullPlayerTwoName"),
  bullPlayerOneStatus: document.getElementById("bullPlayerOneStatus"),
  bullPlayerTwoStatus: document.getElementById("bullPlayerTwoStatus"),
  bullWinnerText: document.getElementById("bullWinnerText"),
  coinPlayerOneBox: document.getElementById("coinPlayerOneBox"),
  coinPlayerTwoBox: document.getElementById("coinPlayerTwoBox"),
  coinPlayerOneName: document.getElementById("coinPlayerOneName"),
  coinPlayerTwoName: document.getElementById("coinPlayerTwoName"),
  coinPlayerOneStatus: document.getElementById("coinPlayerOneStatus"),
  coinPlayerTwoStatus: document.getElementById("coinPlayerTwoStatus"),
  coinWinnerText: document.getElementById("coinWinnerText"),
  confirmBullThrowBtn: document.getElementById("confirmBullThrowBtn"),
  loginRequiredSetup: document.getElementById("loginRequiredSetup"),
  setupPlayerErrorMsg: document.getElementById("setupPlayerErrorMsg"),
  dartInviteOverlay: document.getElementById("dartInviteOverlay"),
  dartInviteText: document.getElementById("dartInviteText"),
  acceptDartInviteBtn: document.getElementById("acceptDartInviteBtn"),
  declineDartInviteBtn: document.getElementById("declineDartInviteBtn"),
  waitingInviteOverlay: document.getElementById("waitingInviteOverlay"),
  waitingInviteText: document.getElementById("waitingInviteText"),
  refreshPlayersBtn: document.getElementById("refreshPlayersBtn"),
  onlineTurnOverlay: document.getElementById("onlineTurnOverlay"),
  setupPlayerOneSide: document.getElementById("setupPlayerOneSide"),
  setupPlayerTwoSide: document.getElementById("setupPlayerTwoSide"),
  setupPlayerOneSlot: document.getElementById("setupPlayerOneSlot"),
  setupPlayerTwoSlot: document.getElementById("setupPlayerTwoSlot"),
  removeSetupPlayerOneBtn: document.getElementById("removeSetupPlayerOneBtn"),
  removeSetupPlayerTwoBtn: document.getElementById("removeSetupPlayerTwoBtn"),
  playTabBtn: document.getElementById("playTabBtn"),
  leaderboardTabBtn: document.getElementById("leaderboardTabBtn"),
  leaderboardPanel: document.getElementById("leaderboardPanel"),
  leaderboardRows: document.getElementById("leaderboardRows"),
  refreshLeaderboardBtn: document.getElementById("refreshLeaderboardBtn"),
  competitiveReadyOverlay: document.getElementById("competitiveReadyOverlay"),
  cancelReadyLobbyBtn: document.getElementById("cancelReadyLobbyBtn"),
  leaveReadyLobbyBtn: document.getElementById("leaveReadyLobbyBtn"),
  markReadyBtn: document.getElementById("markReadyBtn"),
  readyMatchTitle: document.getElementById("readyMatchTitle"),
  readyHostFlag: document.getElementById("readyHostFlag"),
  readyGuestFlag: document.getElementById("readyGuestFlag"),
  readyHostPhoto: document.getElementById("readyHostPhoto"),
  readyGuestPhoto: document.getElementById("readyGuestPhoto"),
  readyHostName: document.getElementById("readyHostName"),
  readyGuestName: document.getElementById("readyGuestName"),
  readyHostRank: document.getElementById("readyHostRank"),
  readyGuestRank: document.getElementById("readyGuestRank"),
  readyHostRating: document.getElementById("readyHostRating"),
  readyGuestRating: document.getElementById("readyGuestRating"),
  readyHostStatus: document.getElementById("readyHostStatus"),
  readyGuestStatus: document.getElementById("readyGuestStatus"),
  molVictoryOverlay: document.getElementById("molVictoryOverlay"),
  molVictoryTitle: document.getElementById("molVictoryTitle"),
  molVictoryStatsRows: document.getElementById("molVictoryStatsRows"),
  molVictoryCloseBtn: document.getElementById("molVictoryCloseBtn"),
  molVictoryPlayerOnePhoto: document.getElementById("molVictoryPlayerOnePhoto"),
  molVictoryPlayerTwoPhoto: document.getElementById("molVictoryPlayerTwoPhoto"),
  molVictoryPlayerOneName: document.getElementById("molVictoryPlayerOneName"),
  molVictoryPlayerTwoName: document.getElementById("molVictoryPlayerTwoName"),
  molVictoryPlayerOneLegs: document.getElementById("molVictoryPlayerOneLegs"),
  molVictoryPlayerTwoLegs: document.getElementById("molVictoryPlayerTwoLegs"),
  molVictoryPlayerOneRank: document.getElementById("molVictoryPlayerOneRank"),
  molVictoryPlayerTwoRank: document.getElementById("molVictoryPlayerTwoRank"),
  molVictoryPlayerOneRating: document.getElementById("molVictoryPlayerOneRating"),
  molVictoryPlayerTwoRating: document.getElementById("molVictoryPlayerTwoRating"),
  molVictoryMiddleScore: document.getElementById("molVictoryMiddleScore"),
  molStatsTrack: document.getElementById("molStatsTrack"),
  molStatsPageOne: document.getElementById("molStatsPageOne"),
  molStatsPageTwo: document.getElementById("molStatsPageTwo"),
  molVictoryPlayerOneFlag: document.getElementById("molVictoryPlayerOneFlag"),
  molVictoryPlayerTwoFlag: document.getElementById("molVictoryPlayerTwoFlag"),
  molVictoryPlayerOneWon: document.getElementById("molVictoryPlayerOneWon"),
  molVictoryPlayerTwoWon: document.getElementById("molVictoryPlayerTwoWon"),
  molVictoryRematchBtn: document.getElementById("molVictoryRematchBtn"),
};

// ✅ Hide fullscreen button on desktop/tablet
if (window.innerWidth >= 500 && els.fullscreenBtn) {
  els.fullscreenBtn.style.display = "none";
}


function resetAddOpponentButton() {
  els.setupPlayerTwoName.value = "Player 2";

  els.setupPlayerTwoTile.className = "setupPlayerTile addPlayerTile";
  els.setupPlayerTwoTile.innerHTML = `
    <button id="addOpponentBtn" type="button" class="addOpponentBtn" aria-label="Add player">
      <span>+</span>
    </button>
  `;

  els.addOpponentBtn = document.getElementById("addOpponentBtn");
  els.addOpponentBtn.addEventListener("click", () => openOpponentModal());
}

async function getPlayerImageByName(name) {
  let imageUrl = "graphics/logoWoText.png";

  try {
    if (name && window.PlayerData?.fetchPlayerPhotosFromDrive) {
      const photos = await window.PlayerData.fetchPlayerPhotosFromDrive();
      const key = window.PlayerData.photoKey(name);
      imageUrl = photos[key] || imageUrl;
    }
  } catch (err) {
    console.warn("Could not load player image", err);
  }

  return imageUrl;
}

let dartAudioQueue = [];
let dartAudioPlaying = false;
let dartActiveAudios = [];
let lastOnlineCalloutAt = null;
let lastOnlineCalloutId = null;
let checkoutPhotoDraft = null;
let lastCheckoutPhotoId = null;
let lastCheckoutPhotoReactionId = null;
const dartAudioPageLoadedAt = Date.now();

let dartAudioUnlocked = false;
let dartAudioPlayer = null;
let dartAudioPlayerB = null;
let dartUsePlayerB = false;
let dartSfxPlayer = null;
let dartAudioUnlocker = null;
let dartAudioTimers = [];
let dartOneShotAudios = [];

let dartAudioSuppressedUntil = 0;

function isDartAudioSuppressed() {
  return Date.now() < dartAudioSuppressedUntil;
}

function createDartAudioElement() {
  const audio = document.createElement("audio");
  audio.preload = "auto";
  audio.playsInline = true;
  audio.setAttribute("playsinline", "");
  audio.setAttribute("x-webkit-airplay", "deny");
  audio.disableRemotePlayback = true;
  audio.controls = false;
  audio.removeAttribute("controls");
  audio.style.display = "none";
  document.body.appendChild(audio);
  return audio;
}

function primeNotificationAudio() {
  if (!dartSfxPlayer) dartSfxPlayer = createDartAudioElement();

  dartSfxPlayer.src = "audio/darts/notification.mp3";
  dartSfxPlayer.volume = 0.01;

  dartSfxPlayer.play()
    .then(() => {
      dartSfxPlayer.pause();
      dartSfxPlayer.currentTime = 0;
      dartSfxPlayer.volume = 1;
    })
    .catch(err => {
      console.warn("Could not prime notification audio:", err);
    });
}

function unlockDartAudio() {
  const voiceAudio = BOT_MODE && window.ONMMonsterVoice?.isActive() &&
    window.parent?.ONMBotLaunch?.voiceAudio?.(window);
  if (voiceAudio) {
    dartAudioPlayer = voiceAudio;
    return;
  }
  if (!dartAudioPlayer) {
    dartAudioPlayer = createDartAudioElement();
  }

  if (!dartSfxPlayer) {
    dartSfxPlayer = createDartAudioElement();
  }

  if (!dartAudioUnlocker) {
    dartAudioUnlocker = createDartAudioElement();
  }

  if (dartAudioUnlocked) return;

  dartAudioUnlocker.src = "audio/darts/silence.mp3";
  dartAudioUnlocker.volume = 0.01;

  dartAudioUnlocker.play()
    .then(() => {
      dartAudioUnlocker.pause();
      dartAudioUnlocker.currentTime = 0;

      dartAudioUnlocked = true;

      console.log("Dart audio unlocked");

      if (!BOT_MODE) primeNotificationAudio();
    })
    .catch(err => {
      console.warn("Could not unlock dart audio:", err);
    });
}

function prepareVersusCalloutAudio() {
  dartAudioSuppressedUntil = 0;
  dartAudioPlayer ||= createDartAudioElement();
  if (dartAudioPlaying || !dartAudioPlayer.paused) return;
  dartAudioPlayer.src = "audio/darts/silence.mp3";
  const silentSource = dartAudioPlayer.src;
  dartAudioPlayer.play().then(() => {
    if (dartAudioPlayer.src !== silentSource || dartAudioPlaying) return;
    dartAudioPlayer.pause();
    dartAudioPlayer.currentTime = 0;
    dartAudioUnlocked = true;
  }).catch(err => console.warn("Could not prepare the Versus announcer:", err));
}

function announceVisitAndRequire(visitScore, requiredScore) {
  announceDartVisit(visitScore);
  announceRequiredScore(requiredScore);
}

function clearDartAudioQueue() {
  dartAudioTimers.forEach(clearTimeout);
  dartAudioTimers = [];

  dartAudioQueue = [];
  dartAudioPlaying = false;

  [
    dartAudioPlayer,
    dartAudioPlayerB,
    dartSfxPlayer,
    dartAudioUnlocker,
    ...dartOneShotAudios
  ].forEach(audio => {
    if (!audio) return;

    try {
      audio.pause();
      audio.currentTime = 0;
    } catch (err) { }
  });
}

function fullyStopDartAudio() {
  dartAudioSuppressedUntil = Date.now() + 5000;
  clearDartAudioQueue();

  [
    dartAudioPlayer,
    dartAudioPlayerB,
    dartSfxPlayer,
    dartAudioUnlocker,
    ...dartOneShotAudios
  ].forEach(audio => {
    if (!audio) return;

    try {
      audio.pause();
      audio.currentTime = 0;
      audio.removeAttribute("src");
      audio.src = "";
      audio.load();
    } catch (err) { }
  });

  dartOneShotAudios = [];
  dartAudioUnlocked = false;
}

const shortScoreCalls = new Set([67, 95]);

function dartCalloutSource(fileName) {
  const score = /^score-(\d+)\.mp3$/.exec(fileName);
  if (score && shortScoreCalls.has(Number(score[1]))) return `audio/darts/score-${score[1]}-short.mp3`;
  if (fileName === "correction.m4a") return "audio/darts/correction.m4a?v=20261127-trimmed";
  if (fileName === "bot-start.m4a") return "audio/darts/bot-start.m4a?v=20261031-soft-chime";
  // Boost the recordings themselves: media volume is already at its maximum,
  // and relying on per-element volume changes is inconsistent on phones.
  return window.ONMNickAudio?.source(fileName,DART_VOICE_CREDITS[fileName])||`audio/darts/${fileName}`;
}

const dartCalloutPreloads=new Map();
function preloadDartCallout(src){
  if(typeof Audio!=="function"||dartCalloutPreloads.has(src))return;
  const audio=new Audio();audio.preload="auto";audio.src=src;audio.load?.();
  dartCalloutPreloads.set(src,audio);
  if(dartCalloutPreloads.size>16)dartCalloutPreloads.delete(dartCalloutPreloads.keys().next().value);
}
function playDartCallout(fileName, fallbackFileName = null, onAutoplayBlocked = null, onPlaybackReady = null) {
  const credit = DART_VOICE_CREDITS[fileName];
  if (credit) showDartVoiceToast(credit);

  const src=dartCalloutSource(fileName),required=/^require-(\d+)\.m4a$/.exec(fileName);
  preloadDartCallout(src);
  const base=file=>window.ONMNickAudio?.baseSource(file,DART_VOICE_CREDITS[file])||`audio/darts/${file}`;
  dartAudioQueue.push({
    src,
    fallbackSrc: fallbackFileName ? dartCalloutSource(fallbackFileName) : /^score-\d+\.mp3$/.test(fileName)?base(fileName):window.ONMNickAudio?.isNick(fileName,DART_VOICE_CREDITS[fileName]) ? `audio/darts/${fileName}` : null,
    fallbackSequence:required?[{src:base("you-require.mp3"),fallbackSrc:null},{src:base(`score-${required[1]}.mp3`),fallbackSrc:null}]:null,
    onAutoplayBlocked,
    onPlaybackReady
  });

  playNextDartCallout();
}

function playLayeredDartAudio(fileName, volume = 1) {
  unlockDartAudio();

  if (isDartAudioSuppressed()) return;

  const audio = new Audio(dartCalloutSource(fileName));
  audio.preload = "auto";
  audio.playsInline = true;
  audio.setAttribute("playsinline", "");
  audio.setAttribute("x-webkit-airplay", "deny");
  audio.disableRemotePlayback = true;
  audio.controls = false;
  audio.removeAttribute("controls");
  audio.volume = volume;

  dartOneShotAudios.push(audio);

  audio.onended = () => {
    dartOneShotAudios = dartOneShotAudios.filter(item => item !== audio);
  };

  audio.play().catch(err => {
    dartOneShotAudios = dartOneShotAudios.filter(item => item !== audio);
    console.warn("Could not play layered audio:", fileName, err);
  });

  return audio;
}

function playInstantDartSfx(fileName, volume = 1) {
  unlockDartAudio();

  if (!dartSfxPlayer) dartSfxPlayer = createDartAudioElement();

  dartSfxPlayer.pause();
  dartSfxPlayer.currentTime = 0;
  dartSfxPlayer.src = dartCalloutSource(fileName);
  dartSfxPlayer.volume = volume;

  dartSfxPlayer.play().catch(err => {
    console.warn("Could not play instant dart sfx:", fileName, err);
  });

  return dartSfxPlayer;
}

const DART_VOICE_CREDITS = {
  "score-0.mp3": "Nick 🔊",
  "score-1.mp3": "Simon 🔊",
  "score-2.mp3": "Nick 🔊",
  "score-3.mp3": "Jack 🔊",
  "score-4.mp3": "Nick 🔊",
  "score-5.mp3": "Nick 🔊",
  "score-6.mp3": "Nick 🔊",
  "score-7.mp3": "Nick 🔊",
  "score-8.mp3": "Nick 🔊",
  "score-9.mp3": "Andy 🔊",
  "score-10.mp3": "Ricky 🔊",
  "score-11.mp3": "Nick 🔊",
  "score-12.mp3": "Nick 🔊",
  "score-13.mp3": "Nick 🔊",
  "score-14.mp3": "Nick 🔊",
  "score-15.mp3": "Nick 🔊",
  "score-16.mp3": "Nick 🔊",
  "score-17.mp3": "Nick 🔊",
  "score-18.mp3": "Brad 🔊",
  "score-19.mp3": "Nick 🔊",
  "score-20.mp3": "Nick 🔊",
  "score-21.mp3": "Nick 🔊",
  "score-22.mp3": "Rob 🔊",
  "score-23.mp3": "Nick 🔊",
  "score-24.mp3": "Nick 🔊",
  "score-25.mp3": "Nick 🔊",
  "score-26.mp3": "Bobby 🔊",
  "score-27.mp3": "Nick 🔊",
  "score-28.mp3": "Nick 🔊",
  "score-29.mp3": "Nick 🔊",
  "score-30.mp3": "Nick 🔊",
  "score-31.mp3": "Nick 🔊",
  "score-32.mp3": "Nick 🔊",
  "score-33.mp3": "Nick 🔊",
  "score-34.mp3": "Nick 🔊",
  "score-35.mp3": "Nick 🔊",
  "score-36.mp3": "Nick 🔊",
  "score-37.mp3": "Nick 🔊",
  "score-38.mp3": "Nick 🔊",
  "score-39.mp3": "Nick 🔊",
  "score-40.mp3": "Nick 🔊",
  "score-41.mp3": "Nick 🔊",
  "score-42.mp3": "Nick 🔊",
  "score-43.mp3": "Nick 🔊",
  "score-44.mp3": "Nick 🔊",
  "score-45.mp3": "Ricky 🔊",
  "score-46.mp3": "Nick 🔊",
  "score-47.mp3": "Nick 🔊",
  "score-48.mp3": "Nick 🔊",
  "score-49.mp3": "Nick 🔊",
  "score-50.mp3": "Nick 🔊",
  "score-51.mp3": "Nick 🔊",
  "score-52.mp3": "AP 🔊",
  "score-53.mp3": "Nick 🔊",
  "score-54.mp3": "Nick 🔊",
  "score-55.mp3": "Nick 🔊",
  "score-56.mp3": "Nick 🔊",
  "score-57.mp3": "Nick 🔊",
  "score-58.mp3": "Nick 🔊",
  "score-59.mp3": "Nick 🔊",
  "score-60.mp3": "Rob 🔊",
  "score-61.mp3": "Nick 🔊",
  "score-62.mp3": "Nick 🔊",
  "score-63.mp3": "Nick 🔊",
  "score-64.mp3": "Nick 🔊",
  "score-65.mp3": "Nick 🔊",
  "score-66.mp3": "Remzi 🔊",
  "score-67.mp3": "Brad 🔊",
  "score-68.mp3": "Nick 🔊",
  "score-69.mp3": "Luke 🔊",
  "score-70.mp3": "Nick 🔊",
  "score-71.mp3": "Nick 🔊",
  "score-72.mp3": "Nick 🔊",
  "score-73.mp3": "Nick 🔊",
  "score-74.mp3": "Nick 🔊",
  "score-75.mp3": "Nick 🔊",
  "score-76.mp3": "Nick 🔊",
  "score-77.mp3": "Nick 🔊",
  "score-78.mp3": "Nick 🔊",
  "score-79.mp3": "Nick 🔊",
  "score-80.mp3": "Nick 🔊",
  "score-81.mp3": "Nick 🔊",
  "score-82.mp3": "Nick 🔊",
  "score-83.mp3": "Nick 🔊",
  "score-84.mp3": "Nick 🔊",
  "score-85.mp3": "Nick 🔊",
  "score-86.mp3": "Nick 🔊",
  "score-87.mp3": "Nick 🔊",
  "score-88.mp3": "Nick 🔊",
  "score-89.mp3": "Nick 🔊",
  "score-90.mp3": "Nick 🔊",
  "score-91.mp3": "Nick 🔊",
  "score-92.mp3": "Nick 🔊",
  "score-93.mp3": "Nick 🔊",
  "score-94.mp3": "Nick 🔊",
  "score-95.mp3": "Dan 🔊",
  "score-96.mp3": "Nick 🔊",
  "score-97.mp3": "Nick 🔊",
  "score-98.mp3": "Nick 🔊",
  "score-99.mp3": "Maryna 🔊",
  "score-100.mp3": "Nick 🔊",
  "score-101.mp3": "Nick 🔊",
  "score-102.mp3": "Nick 🔊",
  "score-103.mp3": "Nick 🔊",
  "score-104.mp3": "Ricky 🔊",
  "score-105.mp3": "Nick 🔊",
  "score-106.mp3": "Nick 🔊",
  "score-107.mp3": "Nick 🔊",
  "score-108.mp3": "Nick 🔊",
  "score-109.mp3": "Nick 🔊",
  "score-110.mp3": "Nick 🔊",
  "score-111.mp3": "Nick 🔊",
  "score-112.mp3": "Nick 🔊",
  "score-113.mp3": "Nick 🔊",
  "score-114.mp3": "Nick 🔊",
  "score-115.mp3": "Nick 🔊",
  "score-116.mp3": "Nick 🔊",
  "score-117.mp3": "Nick 🔊",
  "score-118.mp3": "Nick 🔊",
  "score-119.mp3": "Nick 🔊",
  "score-120.mp3": "Nick 🔊",
  "score-121.mp3": "Nick 🔊",
  "score-122.mp3": "Nick 🔊",
  "score-123.mp3": "Nick 🔊",
  "score-124.mp3": "Nick 🔊",
  "score-125.mp3": "Nick 🔊",
  "score-126.mp3": "Nick 🔊",
  "score-127.mp3": "Nick 🔊",
  "score-128.mp3": "Nick 🔊",
  "score-129.mp3": "Nick 🔊",
  "score-130.mp3": "Nick 🔊",
  "score-131.mp3": "Nick 🔊",
  "score-132.mp3": "Nick 🔊",
  "score-133.mp3": "Nick 🔊",
  "score-134.mp3": "Nick 🔊",
  "score-135.mp3": "Gary 🔊",
  "score-136.mp3": "Nick 🔊",
  "score-137.mp3": "Nick 🔊",
  "score-138.mp3": "Nick 🔊",
  "score-139.mp3": "Nick 🔊",
  "score-140.mp3": "Gary 🔊",
  "score-141.mp3": "Nick 🔊",
  "score-142.mp3": "Nick 🔊",
  "score-143.mp3": "Nick 🔊",
  "score-144.mp3": "Nick 🔊",
  "score-145.mp3": "Nick 🔊",
  "score-146.mp3": "Nick 🔊",
  "score-147.mp3": "Nick 🔊",
  "score-148.mp3": "Nick 🔊",
  "score-149.mp3": "Nick 🔊",
  "score-150.mp3": "Nick 🔊",
  "score-151.mp3": "Nick 🔊",
  "score-152.mp3": "Nick 🔊",
  "score-153.mp3": "Nick 🔊",
  "score-154.mp3": "Nick 🔊",
  "score-155.mp3": "Nick 🔊",
  "score-156.mp3": "Nick 🔊",
  "score-157.mp3": "Nick 🔊",
  "score-158.mp3": "Nick 🔊",
  "score-159.mp3": "Filip 🔊",
  "score-160.mp3": "Nick 🔊",
  "score-161.mp3": "Nick 🔊",
  "score-162.mp3": "Nick 🔊",
  "score-163.mp3": "Nick 🔊",
  "score-164.mp3": "Nick 🔊",
  "score-165.mp3": "Nick 🔊",
  "score-166.mp3": "Nick 🔊",
  "score-167.mp3": "Nick 🔊",
  "score-168.mp3": "Nick 🔊",
  "score-169.mp3": "Nick 🔊",
  "score-170.mp3": "Nick 🔊",
  "score-171.mp3": "Nick 🔊",
  "score-174.mp3": "Nick 🔊",
  "score-177.mp3": "Nick 🔊",
  "score-180.mp3": "Nick 🔊"
};

let dartVoiceToastTimer = null;

function showDartVoiceToast(label) {
  const toast = document.getElementById("dartVoiceToast");
  if (!toast || !label) return;

  clearTimeout(dartVoiceToastTimer);

  toast.textContent = label;
  toast.classList.remove("hidden");

  dartVoiceToastTimer = setTimeout(() => {
    toast.classList.add("hidden");
  }, 1000);
}




function isDartCalloutBusy() {
  return !isDartAudioSuppressed() && (dartAudioPlaying || dartAudioQueue.length > 0 || (BOT_MODE && window.parent !== window && window.parent?.ONMBotLaunch?.isPlaying()));
}

function playNextDartCallout() {
  if (dartAudioPlaying || !dartAudioQueue.length) return;
  if (BOT_MODE && window.ONMMonsterVoice?.deferCallout?.(playNextDartCallout)) return;
  if (isDartAudioSuppressed()) return;

  unlockDartAudio();

  if (!dartAudioPlayer) dartAudioPlayer = createDartAudioElement();

  dartAudioPlaying = true;

  const item = dartAudioQueue.shift();
  const src = item.src;
  const fallbackSrc = item.fallbackSrc;
  let readyNotified = false;
  function notifyReady(playing) {
    if (readyNotified) return;
    readyNotified = true;
    item.onPlaybackReady?.(playing);
  }

  function playFallbackOrNext() {
    if(item.fallbackSequence){
      dartAudioQueue.unshift(...item.fallbackSequence);
    } else if (fallbackSrc) {
      dartAudioQueue.unshift({
        src: fallbackSrc,
        fallbackSrc: null
      });
    }

    dartAudioPlaying = false;
    playNextDartCallout();
  }

  dartAudioPlayer.pause();
  dartAudioPlayer.currentTime = 0;
  dartAudioPlayer.src = src;
  dartAudioPlayer.volume = 1;

  dartAudioPlayer.onended = () => {
    dartAudioPlayer.onended = null;
    dartAudioPlayer.onerror = null;
    dartAudioPlaying = false;
    playNextDartCallout();
  };

  dartAudioPlayer.onerror = () => {
    dartAudioPlayer.onended = null;
    dartAudioPlayer.onerror = null;
    console.warn("Could not load dart callout:", src);
    notifyReady(false);
    playFallbackOrNext();
  };

  dartAudioPlayer.play().then(() => notifyReady(true)).catch(err => {
    dartAudioPlayer.onended = null;
    dartAudioPlayer.onerror = null;
    console.warn("Could not play dart callout:", src, err);
    if (err?.name === "NotAllowedError") item.onAutoplayBlocked?.();
    else notifyReady(false);
    playFallbackOrNext();
  });
}


function announceDartVisit(visitScore, onPlaybackReady) {
  const score = Number(visitScore);
  if (!Number.isInteger(score) || score < 0 || score > 180) return;

  if (onPlaybackReady && isDartAudioSuppressed()) onPlaybackReady(false);
  else playDartCallout(`score-${score}.mp3`, null, onPlaybackReady, onPlaybackReady);
}

function announceRequiredScore(requiredScore) {
  const required = Number(requiredScore);

  if (
    Number.isInteger(required) &&
    required > 1 &&
    required <= 170 &&
    POSSIBLE_CHECKOUTS.has(required)
  ) {
    if (shortScoreCalls.has(required)) {
      playDartCallout("you-require.mp3");
      announceDartVisit(required);
    } else {
      playDartCallout(`require-${required}.m4a`);
    }
  }
}


function announceLegWon(isMatchShot = false, isBullOut = false, onPlaybackReady) {
  if(BOT_MODE&&params.get("survival")==="1"&&Number(params.get("level"))%10!==0)isMatchShot=false;
  clearDartAudioQueue();
  playDartCallout(isMatchShot ? "match-shot.mp3" : "game-shot.mp3", null, onPlaybackReady, onPlaybackReady);

  if (isBullOut) {
    playDartCallout("bull-out.mp3");
  }
}

function announceBullOut() {
  playDartCallout("bull-out.mp3");
}

function announceMatchResultForMe(winnerKey) {
  const myKey = getCurrentPlayerKey();

  if (!winnerKey || !myKey) return;

  playDartCallout(winnerKey === myKey ? "victory.mp3" : "defeat.mp3");
}

function shouldPlayFinishHim(player) {
  return (
    player &&
    Number(player.score) === 2 &&
    Number(player.checkoutAttempts || 0) >= 3 &&
    !player.finishHimPlayed
  );
}

async function setOpponent(name) {
  els.setupPlayerTwoName.value = name;
  const imageUrl = await getPlayerImageByName(name);

  els.setupPlayerTwoTile.className = "setupPlayerTile hasPlayer";
  els.setupPlayerTwoTile.innerHTML = `
    <div class="setupPlayerAvatarWrap">
      <img class="setupPlayerAvatar" src="${imageUrl}" alt="${name}">
      <button type="button" class="removeSetupPlayerBtn" id="removeOpponentBtn">×</button>
    </div>
    <div class="setupPlayerName">${name}</div>
  `;

  document.getElementById("removeOpponentBtn").addEventListener("click", event => {
    event.stopPropagation();
    resetAddOpponentButton();
  });

  closeOpponentModal();
}

function removeOpponent() {
  resetAddOpponentButton();
}

function buildMatchStatsData(match = window.currentOnlineMatch || {}) {
  const keys = onlinePlayerKeys(match);
  const p1Key = keys[0];
  const p2Key = keys[1];

  const firebaseP1 = match.game?.players?.[p1Key] || {};
  const firebaseP2 = match.game?.players?.[p2Key] || {};

  function playerStatsFromFirebase(player) {
    return getPlayerStats({
      score: Number(player.score || STARTING_SCORE),
      legs: Number(player.legs || 0),
      totalScored: Number(player.totalScored || 0),
      dartsThrown: Number(player.dartsThrown || 0),
      lastScore: player.lastScore ?? null,
      checkoutHits: Number(player.checkoutHits || 0),
      checkoutAttempts: Number(player.checkoutAttempts || 0),
      highestOut: Number(player.highestOut || 0),
      highScore: Number(player.highScore || 0),
      oneEightys: Number(player.oneEightys || 0),
      bullOuts: Number(player.bullOuts || 0),
      legDarts: player.legDarts || [],
      currentLegDarts: Number(player.currentLegDarts || 0),
      firstNineScored: Number(player.firstNineScored || 0),
      firstNineDarts: Number(player.firstNineDarts || 0),
      currentLegFirstNineScored: Number(player.currentLegFirstNineScored || 0),
      currentLegFirstNineDarts: Number(player.currentLegFirstNineDarts || 0)
    });
  }

  const p1Stats = playerStatsFromFirebase(firebaseP1);
  const p2Stats = playerStatsFromFirebase(firebaseP2);

  function buildPlayerData(index, key, name, nationality, photo, firebasePlayer) {
    const isWinner = (match.winnerKey || match.ratingChange?.winnerKey) === key;
    const isLoser = (match.loserKey || match.ratingChange?.loserKey) === key;

    const oldRating = isWinner
      ? Number(match.ratingChange?.winnerOldRating || 1000)
      : isLoser
        ? Number(match.ratingChange?.loserOldRating || 1000)
        : Number(getReadyPlayerRating(key)?.rating || 1000);

    const newRating = isWinner
      ? Number(match.ratingChange?.winnerNewRating || oldRating)
      : isLoser
        ? Number(match.ratingChange?.loserNewRating || oldRating)
        : oldRating;

    const ratingMove = formatMovement(oldRating, newRating);
    const rankData = getProjectedRankData(key, newRating);

    const stats = index === 0 ? p1Stats : p2Stats;
    const bests = versusMatchHistoryAvailable && !match.forfeitByKey
      ? window.ONMVersusPlayers?.personalBests(key, stats, currentVersusMatches, Number(match.completedAt), match.resultId || match.matchId)
      : [];
    return {
      key,
      name,
      nationality,
      photo,
      legs: Number(firebasePlayer.legs || 0),
      stats,
      bests,
      isWinner,
      oldRating,
      newRating,
      ratingMove,
      oldRank: rankData.oldRank,
      newRank: rankData.newRank,
      rankMove: rankData.rankMove
    };
  }

  return {
    dateTime: match.completedAt,
    forfeitByKey: match.forfeitByKey,
    title: `${match.settings?.startScore || STARTING_SCORE} · ${getMatchFormatLabel(match.settings?.gameType || GAME_TYPE, Number(match.settings?.legsCount || els.legsCount.textContent))}`,
    players: [
      buildPlayerData(
        0,
        p1Key,
        match.hostName || firebaseP1.name || playerName(0),
        match.hostNationality || "",
        match.hostPhoto || "graphics/logoWoText.png",
        firebaseP1
      ),
      buildPlayerData(
        1,
        p2Key,
        match.guestName || firebaseP2.name || playerName(1),
        match.guestNationality || "",
        match.guestPhoto || "graphics/logoWoText.png",
        firebaseP2
      )
    ]
  };
}

function buildLocalMatchStatsData() {
  const p1 = state.players[0];
  const p2 = state.players[1];

  function buildLocalPlayer(index, player) {
    return {
      key: `local-${index}`,
      name: playerName(index),
      nationality: "",
      photo: BOT_MODE ? window.ONMMonsterScorer?.photo(index) || "graphics/logoWoText.png" : "graphics/logoWoText.png",
      legs: Number(player.legs || 0),
      stats: getPlayerStats(player),
      isWinner: state.winnerIndex === index,
      oldRating: null,
      newRating: null,
      ratingMove: { text: "", className: "" },
      oldRank: null,
      newRank: "",
      rankMove: { text: "", className: "" }
    };
  }

  return {
    mode: "casual",
    players: [
      buildLocalPlayer(0, p1),
      buildLocalPlayer(1, p2)
    ]
  };
}

function buildStatsRowsHtml(rows, players = []) {
  return rows.map(([label, left, right]) => `
    <div class="statRow">
      <div class="statValue">${escapeHtml(left ?? "-")}${players[0]?.bests?.includes(label) ? '<span class="versusBestPill">Best</span>' : ""}</div>
      <div class="statLabelWrap">
        <div class="statLabel">${escapeHtml(label)}</div>
      </div>
      <div class="statValue">${escapeHtml(right ?? "-")}${players[1]?.bests?.includes(label) ? '<span class="versusBestPill">Best</span>' : ""}</div>
    </div>
  `).join("");
}

function populateMolVictoryStats(matchData) {
  const p1 = matchData.players[0].stats;
  const p2 = matchData.players[1].stats;

  const rows = buildMolStatRows(p1, p2);
  if (BOT_MODE && !window.ONMMonsterScorer?.tracksCheckouts()) rows.splice(2, 2);

  const pageSize = els.molVictoryOverlay?.classList.contains("versusResult") ? rows.length : BOT_MODE ? 4 : 5;
  els.molStatsPageOne.innerHTML = buildStatsRowsHtml(rows.slice(0, pageSize), matchData.players);
  els.molStatsPageTwo.innerHTML = buildStatsRowsHtml(rows.slice(pageSize), matchData.players);
  setMolStatsPage(0);
}

function openMolVictoryScreen(matchData) {
  const isTournamentResult = matchData.mode === "tournament";
  const isHistory = matchData.mode === "history";
  const isCasualResult = !isHistory && (isTournamentResult || matchData.mode === "casual" || MATCH_MODE !== "online");
  const isVersus = !isCasualResult;
  const kicker = els.molVictoryOverlay?.querySelector(".readyLeagueKicker");

  if (!isHistory) els.scorerCard?.classList.add("hidden");

  els.molVictoryOverlay?.classList.remove("hidden");
  els.molVictoryOverlay?.setAttribute("aria-hidden", "false");
  els.molVictoryOverlay?.classList.toggle("casualVictory", isCasualResult);
  els.molVictoryOverlay?.classList.toggle("versusResult", isVersus);
  if (els.molVictoryOverlay) {
    els.molVictoryOverlay.dataset.resultMode = isHistory ? "history" : isTournamentResult ? "tournament" : isCasualResult ? "casual" : "online";
  }
  if (kicker) {
    kicker.textContent = isTournamentResult ? "Tournament match" : isCasualResult ? "Casual darts match" : "Monsters Versus";
  }

  const p1 = matchData.players[0];
  const p2 = matchData.players[1];

  els.molVictoryPlayerOnePhoto.closest(".molVictoryPlayerCard")
    ?.classList.toggle("winner", p1.isWinner);

  els.molVictoryPlayerTwoPhoto.closest(".molVictoryPlayerCard")
    ?.classList.toggle("winner", p2.isWinner);

  els.molVictoryPlayerOnePhoto.src = p1.photo;
  els.molVictoryPlayerTwoPhoto.src = p2.photo;
  els.molVictoryPlayerOnePhoto.classList.toggle("defaultMonsterPhoto", String(p1.photo || "").includes("logoWoText"));
  els.molVictoryPlayerTwoPhoto.classList.toggle("defaultMonsterPhoto", String(p2.photo || "").includes("logoWoText"));

  els.molVictoryPlayerOneRank.innerHTML = `
    Rank ${p1.newRank}
    <span class="${p1.rankMove.className}">${p1.rankMove.text}</span>
  `;

  els.molVictoryPlayerTwoRank.innerHTML = `
    Rank ${p2.newRank}
    <span class="${p2.rankMove.className}">${p2.rankMove.text}</span>
  `;

  els.molVictoryPlayerOneRating.innerHTML = `
    Rating ${p1.newRating}
    <span class="${p1.ratingMove.className}">${p1.ratingMove.text}</span>
  `;

  els.molVictoryPlayerTwoRating.innerHTML = `
    Rating ${p2.newRating}
    <span class="${p2.ratingMove.className}">${p2.ratingMove.text}</span>
  `;

  els.molVictoryPlayerOneName.querySelector(".resultPlayerName").textContent = p1.name;
  els.molVictoryPlayerTwoName.querySelector(".resultPlayerName").textContent = p2.name;

  els.molVictoryPlayerOneFlag.textContent = countryToFlag(p1.nationality);
  els.molVictoryPlayerTwoFlag.textContent = countryToFlag(p2.nationality);

  [
    els.molVictoryPlayerOneFlag,
    els.molVictoryPlayerTwoFlag,
    els.molVictoryPlayerOneRank,
    els.molVictoryPlayerTwoRank,
    els.molVictoryPlayerOneRating,
    els.molVictoryPlayerTwoRating
  ].forEach(element => element?.classList.toggle("hidden", isCasualResult));

  els.molVictoryMiddleScore.textContent =
    `${p1.legs} - ${p2.legs}`;

  els.molVictoryTitle.textContent =
    matchData.title || (isTournamentResult ? getGameTitle() : isCasualResult
      ? `${STARTING_SCORE} · ${GAME_TYPE === "bestOf" ? `BO${Number(els.legsCount.textContent)}` : `FT${Number(els.legsCount.textContent)}`}`
      : `${STARTING_SCORE} · ${getMatchFormatLabel(GAME_TYPE, Number(els.legsCount.textContent))}`);
  const date = document.getElementById("molVictoryDate");
  if (date) {
    date.textContent = isVersus ? formatLeagueMatchDate(matchData.dateTime, { compact: true }) : "";
    if (date.textContent) date.dateTime = new Date(matchData.dateTime).toISOString();
    else date.removeAttribute("datetime");
    date.hidden = !date.textContent;
  }

  const draw = isTournamentResult && state.winnerIndex === -1;
  const playerLabel = player => draw ? "DRAW"
    : matchData.forfeitByKey ? (player.isWinner ? "Win by forfeit" : "Forfeited")
    : player.isWinner ? "WINNER" : "LOSER";
  els.molVictoryPlayerOneWon.textContent = playerLabel(p1);
  els.molVictoryPlayerTwoWon.textContent = playerLabel(p2);
  els.molVictoryPlayerOneWon.classList.remove("hidden");
  els.molVictoryPlayerTwoWon.classList.remove("hidden");
  els.molVictoryPlayerOneWon.classList.toggle("loser", !draw && !p1.isWinner);
  els.molVictoryPlayerTwoWon.classList.toggle("loser", !draw && !p2.isWinner);

  populateMolVictoryStats(matchData);

  els.molVictoryRematchBtn.textContent = "Rematch";
  els.molVictoryRematchBtn.hidden = isVersus;
  els.molVictoryRematchBtn.disabled = false;
  els.molVictoryRematchBtn.classList.remove("active");
  els.molVictoryCloseBtn.disabled = false;
  els.molVictoryCloseBtn.textContent = isTournamentResult ? "Back to tournament" : "Continue";
  if (BOT_MODE) {
    window.ONMMonsterScorer?.showResult();
    window.ONMMonsterScorer?.showUnlock();
  }
}

function buildTestMolVictoryData() {
  return {
    players: [
      {
        key: "test-filip",
        name: "Filip Kalmus",
        nationality: "Poland",
        photo: "graphics/logoWoText.png",
        legs: 3,
        stats: {
          average: "68.84",
          firstNineAvg: "66.38",
          checkouts: "3/8",
          checkoutRate: "37.50%",
          highestOut: 44,
          highScore: 140,
          bestLeg: 21,
          worstLeg: 33,
          oneEightys: 0,
          bullOuts: 0
        },
        isWinner: false,
        oldRating: 1116,
        newRating: 1099,
        ratingMove: { text: "↓ 17", className: "ratingDown" },
        oldRank: 1,
        newRank: 1,
        rankMove: { text: "", className: "" }
      },
      {
        key: "test-seb",
        name: "Seb Priest",
        nationality: "England",
        photo: "graphics/logoWoText.png",
        legs: 4,
        stats: {
          average: "69.04",
          firstNineAvg: "73.43",
          checkouts: "4/12",
          checkoutRate: "33.33%",
          highestOut: 134,
          highScore: 171,
          bestLeg: 19,
          worstLeg: 31,
          oneEightys: 1,
          bullOuts: 1
        },
        isWinner: true,
        oldRating: 1000,
        newRating: 1023,
        ratingMove: { text: "↑ 23", className: "ratingUp" },
        oldRank: null,
        newRank: "-",
        rankMove: { text: "", className: "" }
      }
    ]
  };
}

window.testMolVictoryScreen = function testMolVictoryScreen() {
  STATS_MODE = "competitive";
  MATCH_MODE = "online";
  STARTING_SCORE = 501;
  if (els.legsCount) els.legsCount.textContent = "7";
  openMolVictoryScreen(buildTestMolVictoryData());
};

window.testCasualVictoryScreen = function testCasualVictoryScreen() {
  MATCH_MODE = "local";
  STATS_MODE = "casual";
  window.STATS_MODE = STATS_MODE;
  STARTING_SCORE = 501;
  if (els.legsCount) els.legsCount.textContent = "3";
  els.names[0].value = els.names[0].value || "Nick";
  els.names[1].value = els.names[1].value || "Ricky";

  state.winnerIndex = 0;
  state.players[0] = {
    ...state.players[0],
    score: 501,
    legs: 2,
    totalScored: 1260,
    dartsThrown: 54,
    checkoutHits: 2,
    checkoutAttempts: 6,
    highestOut: 116,
    highScore: 180,
    legDarts: [24, 30],
    oneEightys: 1,
    bullOuts: 0,
    firstNineScored: 520,
    firstNineDarts: 18
  };
  state.players[1] = {
    ...state.players[1],
    score: 501,
    legs: 1,
    totalScored: 1080,
    dartsThrown: 57,
    checkoutHits: 1,
    checkoutAttempts: 5,
    highestOut: 72,
    highScore: 140,
    legDarts: [33],
    oneEightys: 0,
    bullOuts: 0,
    firstNineScored: 430,
    firstNineDarts: 18
  };

  openMolVictoryScreen(buildLocalMatchStatsData());
};

let selectedVersusPlayerKey = "";
let selectedVersusPlayerWasOnline = false;

function openCompetitiveInviteFlow(playerKey = "") {
  const currentUser =
    window.ONMSession?.getUser?.() || loggedInUser;

  if (!currentUser) {
    window.location.href =
      "auth.html?mode=register&redirect=dart-scorer.html?mode=league";
    return;
  }

  competitiveLobbyMode = true;
  competitiveLegsCount = 3;
  competitiveGameType = "bestOf";
  competitiveDeciderType = "coin";

  MATCH_MODE = "online";
  STATS_MODE = "competitive";
  window.STATS_MODE = STATS_MODE;

  document.getElementById("leaderboardTabBtn")?.classList.add("active");
  document.getElementById("playTabBtn")?.classList.remove("active");

  document.getElementById("leaderboardView")?.classList.remove("hidden");
  els.setupCard?.classList.add("hidden");
  els.scorerCard?.classList.add("hidden");
  els.startDeciderScreen?.classList.add("hidden");

  openOpponentModal(playerKey);
}

async function isPlayerOnline(playerKey) {
  if (!playerKey || !window.ONMLiveDarts) return false;

  const { db, ref, get } = window.ONMLiveDarts;
  const snapshot = await get(ref(db, `presence/${playerKey}`));

  return snapshot.exists() && canInviteVersusStatus(window.ONMVersusPlayers.statusOf(snapshot.val()));
}

async function getVersusPresence() {
  const { db, ref, get } = window.ONMLiveDarts;
  const snapshot = await get(ref(db, "presence"));
  return snapshot.val() || {};
}

let versusDirectoryCache = null;
let versusDirectoryExpires = 0;
function getVersusAccountDirectory() {
  if (versusDirectoryCache && Date.now() < versusDirectoryExpires) return versusDirectoryCache;
  versusDirectoryExpires = Date.now() + 60_000;
  versusDirectoryCache = window.ONMFirebase.getVersusAccountDirectory()
    .then(result => result.players)
    .catch(error => {
      console.warn("Could not load all Versus accounts", error);
      return null;
    });
  return versusDirectoryCache;
}

async function loadVersusProfilePhotos(players) {
  const playerData = window.PlayerData;
  if (!playerData?.fetchPublicPlayerProfiles) return players;
  const profiles = await playerData.fetchPublicPlayerProfiles();
  const enrich = window.ONMVersusPlayers.withProfilePhotos;
  const resolved = enrich(players, profiles);
  const linkedKeys = new Set(Object.values(profiles).map(profile => profile.playerKey).filter(Boolean));
  if (!playerData.fetchPlayerPhotosFromDrive ||
      !resolved.some(player => !player.photo && linkedKeys.has(getPlayerKey(player)))) return resolved;
  const drivePhotos = await playerData.fetchPlayerPhotosFromDrive().catch(() => ({}));
  return enrich(resolved, profiles, drivePhotos, playerData.photoKey);
}

async function getVersusLinkedPlayers() {
  const result = await postDartMatch({ action: "getLinkedPlayers" });
  if (!result.success) throw new Error("Could not load linked players.");
  return result.players || [];
}

function versusOpponentSummary(player) {
  const name = player?.playerName || "Loading opponent…";
  const nationality = player?.nationality || "";
  const flag = leaderboardFlag(nationality);
  const photo = getPlayerPhotoField(player) || "graphics/logoWoText.png";
  const stats = [
    ["Played", player?.played], ["Wins", player?.wins],
    ...(player?.average == null ? [] : [["3-dart avg", player.average]]),
    ["Fastest leg", player?.fastestLeg ? `${player.fastestLeg} darts` : null],
    ["180s", player?.oneEightys], ["Bull outs", player?.bullOuts], ["Highest out", player?.highestOut]
  ];

  return `<img src="${escapeHtml(photo)}" alt="">
    <div class="versusYourIdentity">
      <strong>${escapeHtml(name)}${flag ? ` <span role="img" aria-label="${escapeHtml(nationality)}">${escapeHtml(flag)}</span>` : ""}</strong>
      <dl class="versusYourTotals">
        ${stats.map(([label, value]) => `<div><dt>${label}</dt><dd>${escapeHtml(value ?? "—")}</dd></div>`).join("")}
      </dl>
    </div>`;
}

async function openOpponentModal(playerKey = "") {
  const selectedKey = typeof playerKey === "string" ? playerKey : "";
  document.getElementById("opponentModalTitle").textContent = selectedKey ? "Match settings" : "Add opponent";
  els.opponentOverlay.classList.toggle("versusChallengeSettings", Boolean(selectedKey));
  els.opponentOverlay.classList.remove("hidden");
  els.opponentOverlay.setAttribute("aria-hidden", "false");

  const cachedOpponent = window.currentLeaderboardPlayers?.find(player => player.playerKey === selectedKey);
  els.linkedPlayersList.innerHTML = `
    <div class="molInvitePanel">
      ${selectedKey ? `<div id="versusSettingsOpponent" class="versusSummary versusYourStats">
        ${versusOpponentSummary(cachedOpponent)}
      </div>` : `<div class="molInviteHead">
        <img src="graphics/logoWoText.png" alt="">
        <div>
          <h2>Monsters Versus</h2>
          <span>Friendly match · Averages tracked</span>
        </div>
      </div>`}

      <div class="molInviteSettings">
        <div class="molInviteLabel">Match format</div>
        <div class="molMatchSettings">
          <div id="molBestFirstToggle" class="homeAwayToggle">
            <div class="toggleSlider"></div>
            <button id="molBestOfBtn" type="button" class="toggleBtn active">Best of</button>
            <button id="molFirstToBtn" type="button" class="toggleBtn">First to</button>
          </div>

          <div class="legCounter">
            <button id="molLegsUpBtn" type="button">+</button>
            <strong id="molLegsCount">${competitiveLegsCount}</strong>
            <button id="molLegsDownBtn" type="button">−</button>
          </div>
        </div>
      </div>

      <fieldset class="molInviteSettings versusDeciderSettings">
        <legend class="molInviteLabel">Who throws first?</legend>
        <label>
          <span aria-hidden="true">🪙</span><span>Coin toss</span>
          <input type="radio" name="versusDecider" value="coin" required${competitiveDeciderType === "coin" ? " checked" : ""}>
        </label>
        <label>
          <span aria-hidden="true">🎯</span><span>Throw for bull</span>
          <input type="radio" name="versusDecider" value="bull" required${competitiveDeciderType === "bull" ? " checked" : ""}>
        </label>
      </fieldset>

      ${selectedKey ? "" : `<div class="molInvitePlayersTop">
        <div>
          <div class="molInviteLabel">Players</div>
          <span>Invite an online player</span>
        </div>
        <button id="molRefreshPlayersBtn" type="button">Refresh</button>
      </div>`}

      <p id="molInviteError" class="versusInviteError" role="status" hidden></p>
      <div id="molInvitePlayersList" class="molInvitePlayersList molInvitePlayersScroll">
        <div class="loadingRow">
          <span class="inlineSpinner"></span>
          <span>Loading players...</span>
        </div>
      </div>
    </div>
  `;

  document.getElementById("molRefreshPlayersBtn")?.addEventListener("click", () => openOpponentModal(selectedKey));

  els.linkedPlayersList.querySelectorAll('input[name="versusDecider"]').forEach(input => {
    input.addEventListener("change", () => { if (input.checked) competitiveDeciderType = input.value; });
  });

  const molBestFirstToggle = document.getElementById("molBestFirstToggle");
  const molBestOfBtn = document.getElementById("molBestOfBtn");
  const molFirstToBtn = document.getElementById("molFirstToBtn");
  const molLegsCount = document.getElementById("molLegsCount");
  const molLegsUpBtn = document.getElementById("molLegsUpBtn");
  const molLegsDownBtn = document.getElementById("molLegsDownBtn");

  const syncMolGameTypeToggle = () => {
    if (!molBestFirstToggle || !molBestOfBtn || !molFirstToBtn) return;

    molBestFirstToggle.classList.toggle("away", competitiveGameType === "firstTo");
    molBestOfBtn.classList.toggle("active", competitiveGameType === "bestOf");
    molFirstToBtn.classList.toggle("active", competitiveGameType === "firstTo");
  };

  const syncMolLegsCount = () => {
    if (molLegsCount) molLegsCount.textContent = competitiveLegsCount;
  };

  molBestOfBtn?.addEventListener("click", () => {
    competitiveGameType = "bestOf";
    syncMolGameTypeToggle();
  });

  molFirstToBtn?.addEventListener("click", () => {
    competitiveGameType = "firstTo";
    syncMolGameTypeToggle();
  });

  molLegsUpBtn?.addEventListener("click", () => {
    competitiveLegsCount = Math.min(21, Number(competitiveLegsCount || 3) + 1);
    syncMolLegsCount();
  });

  molLegsDownBtn?.addEventListener("click", () => {
    competitiveLegsCount = Math.max(1, Number(competitiveLegsCount || 3) - 1);
    syncMolLegsCount();
  });

  syncMolGameTypeToggle();
  syncMolLegsCount();

  try {
    const [linked, presence, accounts] = await Promise.all([
      getVersusLinkedPlayers().catch(() => []),
      getVersusPresence(),
      getVersusAccountDirectory()
    ]);
    const currentUser = window.ONMSession?.getUser?.() || loggedInUser;
    const currentPlayerKey = getCurrentPlayerKey();

    const allPlayers = await loadVersusProfilePhotos(window.ONMVersusPlayers.inviteProfiles(linked, presence, accounts));
    const currentPlayerProfile =
      allPlayers.find(player => getPlayerKey(player) === currentPlayerKey) || {};

    const players = allPlayers.filter(player => {
      const key = getPlayerKey(player);
      return key !== currentPlayerKey && (!selectedKey || key === selectedKey);
    });

    if (!players.length) {
      document.getElementById("molInvitePlayersList").innerHTML =
        `<div class="muted">${selectedKey ? "Challenge unavailable. This player is no longer online." : "No other Versus players found."}</div>`;
      return;
    }

    const playerRows = players.map(player => {
      const fullName = getLinkedPlayerFullName(player);
      const imageUrl = getPlayerPhotoField(player) || "graphics/logoWoText.png";

      const status = window.ONMVersusPlayers.statusOf(presence[getPlayerKey(player)]);

      const canInvite = canInviteVersusStatus(status);
      const buttonText = canInvite ? "Challenge" : status === "playing" ? "Playing" : "Offline";
      const buttonClass = canInvite ? "online" : status === "playing" ? "playing" : "offline";

      const inviteButton = `<button type="button"
        class="molInviteStatusBtn ${buttonClass}" data-player="${escapeHtml(getPlayerKey(player))}"
        ${canInvite ? "" : "disabled"}>${buttonText}</button>`;

      if (selectedKey) {
        const summary = document.getElementById("versusSettingsOpponent");
        if (summary) {
          summary.innerHTML = versusOpponentSummary({
            ...cachedOpponent, playerName: fullName,
            nationality: getPlayerNationality(player) || cachedOpponent?.nationality,
            photo: getPlayerPhotoField(player) || getPlayerPhotoField(cachedOpponent)
          });
          const photo = summary.querySelector("img");
          photo.addEventListener("error", () => { photo.src = "graphics/logoWoText.png"; }, { once: true });
        }
        return { status, html: `<div class="versusSettingsActions">${inviteButton}</div>` };
      }

      return { status, html: `
        <div class="molInvitePlayerRow">
          <img src="${escapeHtml(imageUrl)}" alt="">
          <div class="molInvitePlayerInfo">
            <strong>${escapeHtml(fullName)}</strong>
            <span class="molPresenceText ${buttonClass}">
              ${status === "playing" ? "Currently playing" : status === "monster-bot" ? "Monster Bot" : canInvite ? "Online now" : "Offline"}
            </span>
          </div>

          ${inviteButton}
        </div>
      ` };
    });

    const onlineRows = playerRows.filter(row => canInviteVersusStatus(row.status)).map(row => row.html);
    const unavailableRows = playerRows.filter(row => !canInviteVersusStatus(row.status)).map(row => row.html);
    const unavailableMessage = selectedKey ? "Challenge unavailable. This player is no longer online." : "No online players right now.";

    document.getElementById("molInvitePlayersList").innerHTML = selectedKey
      ? onlineRows.join("") || `<div class="muted">${unavailableMessage}</div>`
      : `
      <div class="molInviteGroup">
        <div class="molInviteGroupTitle">Online players</div>
        ${onlineRows.length ? onlineRows.join("") : `<div class="muted">${unavailableMessage}</div>`}
      </div>

      <details class="molInviteGroup molInviteOfflineGroup">
        <summary>Unavailable players (${unavailableRows.length})</summary>
        ${unavailableRows.join("")}
      </details>
    `;

    document.querySelectorAll("#molInvitePlayersList [data-player]").forEach(button => {
      button.addEventListener("click", async () => {
        unlockDartAudio();
        const player = players.find(p => getPlayerKey(p) === button.dataset.player);
        if (!player) return;

        button.disabled = true;
        button.textContent = "Sending challenge…";
        const notice = document.getElementById("molInviteError");
        notice.hidden = true;

        try {
          const currentUser = window.ONMSession?.getUser?.() || loggedInUser;

          const opponentFullName = getLinkedPlayerFullName(player);
          const hostFullName = getLoggedInFullName(currentUser);

          const opponentPhoto = getPlayerPhotoField(player);
          const hostPhoto = getPlayerPhotoField(currentPlayerProfile) || getPlayerPhotoField(currentUser);

          const opponentKey = getPlayerKey(player);
          const hostKey = getCurrentPlayerKey();
          if (!await isPlayerOnline(opponentKey)) {
            throw new Error("Challenge unavailable. This player is no longer online.");
          }

          if (!opponentKey) {
            throw new Error("Opponent has no player key. They may need to relink their ONM player.");
          }

          const inviteId = await window.ONMLiveDarts.createOnlineInvite({
            fromUser: {
              ...currentPlayerProfile,
              ...currentUser,
              linkedPlayerKey: hostKey,
              playerKey: hostKey,
              fullName: hostFullName,
              playerName: hostFullName,
              photo: hostPhoto,
              nationality: getPlayerNationality(currentPlayerProfile) || getPlayerNationality(currentUser)
            },
            toPlayer: {
              ...player,
              linkedPlayerKey: opponentKey,
              playerKey: opponentKey,
              toPlayerKey: opponentKey,
              playerName: opponentFullName,
              fullName: opponentFullName,
              photo: opponentPhoto,
              nationality: getPlayerNationality(player)
            },
            settings: {
              statsMode: "competitive",
              startScore: 501,
              gameType: competitiveGameType,
              legsCount: competitiveLegsCount,
              inMode: "straight",
              deciderType: competitiveDeciderType,
              competitive: true,
              inviteText: getMatchInviteText(hostFullName, competitiveGameType, competitiveLegsCount)
            }
          });

          button.textContent = "Challenge sent";

          els.setupPlayerTwoName.value = opponentFullName;
          showInviteWaiting(opponentFullName);
          listenForInviteResponse(inviteId, opponentFullName);

        } catch (err) {
          console.error("Could not create invite:", err);

          button.disabled = false;
          button.textContent = "Challenge";

          notice.textContent = err.message || "Could not send invite. Please try again.";
          notice.hidden = false;
        }
      });
    });

  } catch (err) {
    console.warn("Could not load linked players", err);
    document.getElementById("molInvitePlayersList").innerHTML =
      `<div class="muted">Could not connect to players.</div>`;
  }
}

function safeFirebaseKey(value) {
  return String(value || "")
    .trim()
    .replace(/[.#$/[\]]/g, "_");
}

function getLeagueUserKey(user) {
  return (
    user?.linkedPlayerKey ||
    user?.playerKey ||
    user?.userId ||
    user?.uid ||
    safeFirebaseKey(user?.email) ||
    ""
  );
}

function getPlayerKey(player) {
  return getLeagueUserKey(player);
}

function formatMovement(oldValue, newValue, inverse = false) {
  const diff = inverse
    ? oldValue - newValue
    : newValue - oldValue;

  if (diff === 0) {
    return {
      text: "",
      className: ""
    };
  }

  const up = diff > 0;

  return {
    text: `${up ? "↑" : "↓"}${Math.abs(diff)}`,
    className: up ? "rankUp" : "rankDown"
  };
}

function getProjectedRankData(playerKey, newRating) {
  const oldPlayers = window.currentLeaderboardPlayers || [];

  const oldRankIndex = oldPlayers.findIndex(p => p.playerKey === playerKey);
  const oldRank = oldRankIndex >= 0 ? oldRankIndex + 1 : "-";

  const projectedPlayers = oldPlayers.map(player => ({
    ...player,
    rating: player.playerKey === playerKey
      ? Number(newRating || player.rating || 1000)
      : Number(player.rating || 1000)
  })).sort((a, b) => Number(b.rating || 1000) - Number(a.rating || 1000));

  const newRankIndex = projectedPlayers.findIndex(p => p.playerKey === playerKey);
  const newRank = newRankIndex >= 0 ? newRankIndex + 1 : oldRank;

  const rankMove = typeof oldRank === "number" && typeof newRank === "number"
    ? formatMovement(oldRank, newRank, true)
    : { text: "", className: "" };

  return {
    oldRank,
    newRank,
    rankMove
  };
}

let molStatsPage = 0;
let molStatsTouchStartX = null;
let molStatsTouchStartY = null;

function setMolStatsPage(index) {
  molStatsPage = index;

  els.molStatsTrack.style.transform =
    `translateX(-${index * 50}%)`;

  document
    .querySelectorAll(".molStatsDot")
    .forEach((dot, i) => {
      dot.classList.toggle("active", i === index);
    });
}

function handleMolStatsSwipeEnd(endX, endY) {
  if (molStatsTouchStartX === null || molStatsTouchStartY === null) return;

  const deltaX = endX - molStatsTouchStartX;
  const deltaY = endY - molStatsTouchStartY;

  molStatsTouchStartX = null;
  molStatsTouchStartY = null;

  if (Math.abs(deltaX) < 45 || Math.abs(deltaX) < Math.abs(deltaY)) return;

  if (deltaX < 0) {
    setMolStatsPage(Math.min(1, molStatsPage + 1));
  } else {
    setMolStatsPage(Math.max(0, molStatsPage - 1));
  }
}

function closeOpponentModal() {
  els.opponentOverlay.classList.add("hidden");
  els.opponentOverlay.setAttribute("aria-hidden", "true");
}

function showInviteWaiting(playerName) {
  document.getElementById("opponentModalTitle").textContent = "Challenge sent";
  els.linkedPlayersList.innerHTML = `
    <div class="inviteWaitingBox versusWaiting">
      <span class="versusWaitingDart" aria-hidden="true">➳</span>
      <strong>Waiting for ${escapeHtml(playerName)} to respond</strong>
      <span class="versusInviteCountdown" id="outgoingDartInviteCountdown"></span>
    </div>
  `;
}

function startInviteCountdown(invite, element, onExpiry) {
  let interval;
  const tick = () => {
    const remaining = window.ONMLiveDarts.inviteTimeLeft(invite);
    if (element) element.textContent = `${Math.ceil(remaining / 1000)}s remaining`;
    if (!remaining) {
      clearInterval(interval);
      onExpiry();
    }
  };
  interval = setInterval(tick, 250);
  tick();
  return () => clearInterval(interval);
}

function expireDartInvite(inviteId) {
  return window.ONMLiveDarts.transitionPendingInvite(inviteId, "expired")
    .catch(error => console.warn("Could not mark challenge expired", error));
}

function listenForInviteResponse(inviteId, playerName) {
  const { db, ref, onValue, update } = window.ONMLiveDarts;
  let stopCountdown;
  let stopListening;
  let finished = false;
  const finish = message => {
    finished = true;
    stopCountdown?.();
    stopListening?.();
    if (message) {
      els.linkedPlayersList.innerHTML = `<div class="inviteResultBox error">
        <strong>${escapeHtml(message)}</strong>
        <button type="button" class="btn btnPrimary" id="closeChallengeResult">Back</button>
      </div>`;
      document.getElementById("closeChallengeResult").addEventListener("click", closeOpponentModal);
    }
  };

  stopListening = onValue(ref(db, `dartInvites/${inviteId}`), async snapshot => {
    const invite = snapshot.val();
    if (!invite || finished) return;

    if (invite.status === "pending") {
      if (!stopCountdown) {
        stopCountdown = startInviteCountdown(invite, document.getElementById("outgoingDartInviteCountdown"), () => {
          void expireDartInvite(inviteId);
        });
      }
      return;
    }
    if (invite.status === "accepting") {
      stopCountdown?.();
      stopCountdown = undefined;
      const countdown = document.getElementById("outgoingDartInviteCountdown");
      if (countdown) countdown.textContent = "Starting match…";
      return;
    }
    if (invite.status === "accepted" && invite.matchId) {
      finish();
      onlineInviteAccepted = true;
      onlineInviteId = inviteId;
      onlineMatchId = invite.matchId;
      onlineRole = "host";
      saveOnlineSession();
      closeOpponentModal();
      listenToOnlineMatch(invite.matchId);
      await update(ref(db, `onlineMatches/${invite.matchId}`), {
        status: "readyLobby",
        [`ready/${getCurrentPlayerKey()}`]: false
      });
      return;
    }
    if (invite.status === "expired") finish("Challenge expired");
    if (invite.status === "declined") finish(`${playerName} declined`);
  });
}

function startLobbyCountdown(seconds) {
  clearInterval(lobbyCountdownInterval);

  lobbyCountdownEndsAt = Date.now() + seconds * 1000;

  lobbyCountdownInterval = setInterval(() => {
    const remaining = Math.max(0, Math.ceil((lobbyCountdownEndsAt - Date.now()) / 1000));

    const hostTimer = document.getElementById("hostLobbyTimer");
    if (hostTimer) hostTimer.textContent = `${remaining}s`;

    if (onlineRole === "guest") {
      els.startScorerGameBtn.textContent = `Waiting for opponent ${remaining}s`;
    }

    if (onlineRole === "host" && !document.getElementById("hostLobbyTimer")) {
      els.startScorerGameBtn.textContent = `Start game ${remaining}s`;
    }

    if (remaining <= 0) {
      clearInterval(lobbyCountdownInterval);
    }
  }, 250);
}

els.addOpponentBtn?.addEventListener("click", openOpponentModal);
els.closeOpponentBtn.addEventListener("click", closeOpponentModal);
els.inviteOpponentSetupBtn?.addEventListener("click", openOpponentModal);
els.refreshPlayersBtn?.addEventListener("click", openOpponentModal);

els.guestPlayerTwoName?.addEventListener("input", () => {
  els.setupPlayerErrorMsg?.classList.add("hidden");
});

els.guestPlayerOneName?.addEventListener("input", renderSetupPlayers);
els.guestPlayerTwoName?.addEventListener("input", renderSetupPlayers);

els.inviteOpponentSetupBtn?.addEventListener("click", () => {
  els.playerTwoNameField.classList.remove("hasError");
  els.setupPlayerErrorMsg?.classList.add("hidden");
});

els.guestPlayerBtn?.addEventListener("click", () => {
  els.guestPlayerOverlay.classList.remove("hidden");
  els.guestPlayerOverlay.setAttribute("aria-hidden", "false");
  setTimeout(() => els.guestPlayerNameInput.focus(), 50);
});

els.closeGuestPlayerBtn?.addEventListener("click", () => {
  els.guestPlayerOverlay.classList.add("hidden");
});

els.confirmGuestPlayerBtn?.addEventListener("click", () => {
  const name = els.guestPlayerNameInput.value.trim();
  if (!name) return;
  els.guestPlayerOverlay.classList.add("hidden");
  setOpponent(name);
});


function playerName(index) {
  return els.names[index].value.trim() || `Player ${index + 1}`;
}

function setVisiblePlayerNames(p1, p2, firstNameOnlyInGame = false) {
  els.names[0].value = firstNameOnlyInGame ? firstNameOnly(p1) : p1;
  els.names[1].value = firstNameOnlyInGame ? firstNameOnly(p2) : p2;
}

function isCheckout(scoreBeforeVisit, visitScore) {
  return scoreBeforeVisit - visitScore === 0 && POSSIBLE_CHECKOUTS.has(scoreBeforeVisit);
}

function applyMatchSettings(settings = {}) {
  STARTING_SCORE = Number(settings.startScore || STARTING_SCORE || 501);
  GAME_TYPE = settings.gameType || GAME_TYPE || "bestOf";
  IN_MODE = settings.inMode || IN_MODE || "straight";

  const legsCount = Number(settings.legsCount || els.legsCount?.textContent || 3);

  if (els.legsCount) {
    els.legsCount.textContent = legsCount;
  }

  updateLegTarget();

  state.players.forEach(player => {
    if (!player.legs && !player.dartsThrown) {
      player.score = STARTING_SCORE;
    }
  });

  if (els.gameTitleText) {
    els.gameTitleText.textContent = getGameTitle();
  }
}

function updateLegTarget() {
  const count = Number(els.legsCount.textContent);

  if (GAME_TYPE === "bestOf") {
    LEGS_TO_WIN = Math.floor(count / 2) + 1;
  } else {
    LEGS_TO_WIN = count;
  }
}

function getGameTitle() {
  const count = Number(els.legsCount.textContent);
  const gameTypeText = GAME_TYPE === "bestOf" ? `BO${count}` : `FT${count}`;
  if (TOURNAMENT_MODE) return `${STARTING_SCORE} · ${gameTypeText} · ${IN_MODE === "double" ? "Double in" : "Straight in"}`;
  const statsModeText = STATS_MODE === "competitive" ? "COMPETITIVE" : "CASUAL";

  return `${statsModeText}: ${STARTING_SCORE} · ${gameTypeText}`;
}

document.getElementById("removePlayerOneBtn")?.addEventListener("click", () => {
  els.setupPlayerOneName.value = "Player 1";
  els.setupPlayerOneDisplay.textContent = "Player 1";
  els.setupPlayerOneImage.src = "graphics/logoWoText.png";
});

els.bestOfBtn.addEventListener("click", () => {
  GAME_TYPE = "bestOf";
  setTogglePosition(els.bestFirstToggle, els.bestOfBtn);
  updateLegTarget();
});

els.firstToBtn.addEventListener("click", () => {
  GAME_TYPE = "firstTo";
  setTogglePosition(els.bestFirstToggle, els.firstToBtn);
  updateLegTarget();
});

els.legsUpBtn.addEventListener("click", () => {
  let count = Number(els.legsCount.textContent);
  count = Math.min(21, count + 1);
  els.legsCount.textContent = count;
  updateLegTarget();
});

els.legsDownBtn.addEventListener("click", () => {
  let count = Number(els.legsCount.textContent);
  count = Math.max(1, count - 1);
  els.legsCount.textContent = count;
  updateLegTarget();
});

function leaveMolVictoryScreenLocally() {
  onlineInviteAccepted = false;
  onlineInviteId = null;
  onlineMatchId = null;
  onlineRole = null;
  lastOnlineStatus = null;
  onlineDeciderOpened = false;
  onlineCoinStarted = false;
  onlineBullSubmitted = false;
  onlineResultSaved = false;
  molVictoryShownForMatchId = null;

  clearOnlineSession();
  window.currentOnlineMatch = null;

  MATCH_MODE = "online";
  STATS_MODE = "competitive";
  window.STATS_MODE = STATS_MODE;

  newGame();

  els.molVictoryOverlay?.classList.add("hidden");
  els.scorerCard?.classList.add("hidden");
  els.startDeciderScreen?.classList.add("hidden");
  els.competitiveReadyOverlay?.classList.add("hidden");
  els.setupCard?.classList.add("hidden");

  syncMainViews("leaderboard");
  loadLeaderboard();

  if (window.innerWidth < 500) {
    exitScorerFullscreen();
  }
}

els.molVictoryCloseBtn?.addEventListener("click", () => {
  if (BOT_MODE) { window.ONMMonsterScorer?.exit(); return; }
  if (tournamentMatch) {
    fullyStopDartAudio();
    location.href = tournamentMatch.back;
    return;
  }
  if (els.molVictoryOverlay?.dataset.resultMode === "casual") {
    fullyStopDartAudio();
    els.molVictoryOverlay?.classList.add("hidden");
    newGame();
    syncMainViews("setup");
    return;
  }

  if (els.molVictoryOverlay?.dataset.resultMode === "history") {
    els.molVictoryOverlay.classList.add("hidden");
    els.molVictoryOverlay.setAttribute("aria-hidden", "true");
    const history = document.getElementById("leagueInfoOverlay");
    if (history?.inert) {
      history.inert = false;
      history.setAttribute("aria-hidden", "false");
      history.querySelector("[data-history-selected]")?.focus();
    }
    return;
  }

  const myKey = getCurrentPlayerKey();
  leaveMolVictoryScreenLocally();
  window.ONMLiveDarts?.setPresenceStatus?.(myKey, "online")
    .catch(err => console.warn("Could not update Versus presence:", err));
});

els.molVictoryRematchBtn?.addEventListener("click", () => {
  if (BOT_MODE) { window.ONMMonsterScorer?.rematch(); return; }
  if (els.molVictoryOverlay?.dataset.resultMode !== "casual") return;
  fullyStopDartAudio();
  els.molVictoryOverlay.classList.add("hidden");
  newGame();
  syncMainViews("game");
});

document.querySelectorAll("#startScoreSwitch .toggleBtn").forEach(button => {
  button.addEventListener("click", () => {
    if (button.id === "customScoreBtn") {
      els.customScoreOverlay.classList.remove("hidden");
      els.customScoreOverlay.setAttribute("aria-hidden", "false");
      els.customScoreInput.value = CUSTOM_START_SCORE;

      setTimeout(() => {
        els.customScoreInput.focus();
        els.customScoreInput.select();
      }, 50);
      return;
    }

    STARTING_SCORE = Number(button.dataset.startScore);
    setTogglePosition(els.startScoreSwitch, button);
  });
});

els.closeCustomScoreBtn.addEventListener("click", () => {
  els.customScoreOverlay.classList.add("hidden");
  els.customScoreOverlay.setAttribute("aria-hidden", "true");
});

els.confirmCustomScoreBtn.addEventListener("click", () => {
  const customValue = Number(els.customScoreInput.value);

  if (!Number.isInteger(customValue) || customValue < 2 || customValue > 5001) {
    els.customScoreInput.select();
    return;
  }

  CUSTOM_START_SCORE = customValue;
  STARTING_SCORE = customValue;
  els.customScoreBtn.innerHTML = `<span>Custom</span><strong>${customValue}</strong>`;
  setTogglePosition(els.startScoreSwitch, els.customScoreBtn);

  els.customScoreOverlay.classList.add("hidden");
  els.customScoreOverlay.setAttribute("aria-hidden", "true");
});

document.querySelectorAll("#inModeSwitch .toggleBtn").forEach(button => {
  button.addEventListener("click", () => {
    IN_MODE = button.dataset.inMode;
    setTogglePosition(els.inModeSwitch, button);
  });
});

document.addEventListener("pointerdown", () => {
  unlockDartAudio();
}, { once: true });

window.addEventListener("pagehide", fullyStopDartAudio);

function closeQuitConfirm() {
  els.quitConfirmOverlay.classList.add("hidden");
  els.quitConfirmOverlay.setAttribute("aria-hidden", "true");
}

els.closeQuitConfirmBtn.addEventListener("click", closeQuitConfirm);
els.cancelQuitBtn.addEventListener("click", closeQuitConfirm);

els.quitConfirmOverlay.addEventListener("click", event => {
  if (event.target !== els.quitConfirmOverlay) return;
  closeQuitConfirm();
});

els.confirmQuitBtn.addEventListener("click", async () => {
  if (BOT_MODE) { window.ONMMonsterScorer?.exit(); return; }
  if (tournamentMatch) {
    await returnToTournamentLobby();
    return;
  }
  fullyStopDartAudio();
  const wasMOLGame =
    MATCH_MODE === "online" ||
    STATS_MODE === "competitive" ||
    onlineMatchId;

  closeQuitConfirm();
  els.confirmQuitBtn.disabled = true;

  try {
    if (MATCH_MODE === "online" && onlineMatchId) {
      await leaveOnlineMatch("left", { keepLeagueMode: wasMOLGame });
    }

    if (wasMOLGame) {
      MATCH_MODE = "online";
      STATS_MODE = "competitive";
      window.STATS_MODE = STATS_MODE;
      showLeaderboardTab();
      showVersusPanel(false);
    } else {
      showPlayTab();
    }

    if (window.innerWidth < 500) {
      exitScorerFullscreen();
    }
  } catch (err) {
    console.warn("Could not quit match:", err);
    showOnlineNotice("Could not leave the match. Please try again.");
  } finally {
    els.confirmQuitBtn.disabled = false;
  }
});

function openQuitConfirm() {
  if (!els.quitConfirmOverlay.classList.contains("hidden")) return;
  if (tournamentMatch) {
    els.quitConfirmOverlay.querySelector(".modalBody > p").textContent = tournamentMatch.starter == null
      ? "You can start this match from the lobby when you’re ready."
      : "This match stays in play. You can resume scoring from the tournament lobby.";
  }

  if (!tournamentMatch) {
    const forfeiting = MATCH_MODE === "online" && window.currentOnlineMatch?.status === "playing";
    els.quitConfirmOverlay.querySelector(".modalBody > p").textContent = forfeiting
      ? "You’ll have one minute to rejoin. After that, your opponent gets the win."
      : "Are you sure you want to quit this match?";
  }

  els.quitConfirmOverlay.classList.remove("hidden");
  els.quitConfirmOverlay.setAttribute("aria-hidden", "false");
}
els.quitGameBtn.addEventListener("click", openQuitConfirm);

els.gameSettingsBtn.addEventListener("click", () => {
  els.settingsOverlay.classList.remove("hidden");
  els.settingsOverlay.setAttribute("aria-hidden", "false");
});

function closeSettingsModal() {
  els.settingsOverlay.classList.add("hidden");
  els.settingsOverlay.setAttribute("aria-hidden", "true");
}

els.closeSettingsBtn.addEventListener("click", closeSettingsModal);

els.settingsOverlay.addEventListener("click", event => {
  if (event.target !== els.settingsOverlay) return;
  closeSettingsModal();
});

els.startScorerGameBtn.addEventListener("click", () => {
  const p1Input = document.getElementById("guestPlayerOneName");
  const p2Input = document.getElementById("guestPlayerTwoName");

  if (!loggedInUser && (MATCH_MODE === "online" || STATS_MODE === "competitive")) {
    window.location.href = "auth.html?redirect=dart-scorer.html";
    return;
  }

  if (p1Input && !p1Input.value.trim()) {
    p1Input.focus();
    return;
  }

  els.setupPlayerErrorMsg?.classList.add("hidden");

  if (MATCH_MODE === "local" && p2Input && !p2Input.value.trim()) {
    els.setupPlayerErrorMsg.textContent = "Please enter Player 2's name.";
    els.setupPlayerErrorMsg.classList.remove("hidden");
    p2Input.focus();
    return;
  }

  if (MATCH_MODE === "online" && (!onlineInviteAccepted || !els.setupPlayerTwoName.value.trim())) {
    els.setupPlayerErrorMsg.textContent = "You must invite an opponent and wait for them to accept.";
    els.setupPlayerErrorMsg.classList.remove("hidden");
    return;
  }

  if (MATCH_MODE === "online" && onlineRole === "guest") {
    return;
  }

  if (MATCH_MODE === "online" && onlineRole === "host") {
    startOnlineMatchDecider();
    return;
  }

  const playerOneStartName =
    p1Input?.value?.trim() ||
    els.setupPlayerOneName?.value?.trim() ||
    getLoggedInFullName(loggedInUser) ||
    "Player 1";

  const playerTwoStartName =
    MATCH_MODE === "online"
      ? els.setupPlayerTwoName?.value?.trim() || "Player 2"
      : p2Input?.value?.trim() || els.setupPlayerTwoName?.value?.trim() || "Player 2";

  els.names[0].value = firstNameOnly(playerOneStartName) || "Player 1";
  els.names[1].value = firstNameOnly(playerTwoStartName) || "Player 2";

  newGame();
  els.setupCard.classList.add("hidden");
  openStartDecider();
  onlineDeciderOpened = true;

  if (window.innerWidth < 500) {
    enterScorerFullscreen();
  }
});

let pendingGameReady = false;
let bullThrows = [];
let selectedDeciderChoice = "bull";
let deciderResolved = false;
let pendingBullThrow = null;
let deciderStartTimer = null;
let coinFlipTimer = null;
let coinAutoTimer = null;

function openStartDecider() {
  pendingGameReady = true;
  deciderResolved = false;
  selectedDeciderChoice = "bull";

  els.startDeciderScreen.classList.remove("hidden");
  els.deciderChoiceView.classList.remove("hidden");
  els.bullDeciderView.classList.add("hidden");
  els.coinDeciderView.classList.add("hidden");

  els.chooseBullBtn.classList.add("selected");
  els.chooseCoinBtn.classList.remove("selected");

  bullThrows = [];
}

function closeStartDecider() {
  clearTimeout(deciderStartTimer);
  clearTimeout(coinFlipTimer);
  clearTimeout(coinAutoTimer);

  pendingGameReady = false;
  deciderResolved = true;

  els.startDeciderScreen.classList.add("hidden");
  els.deciderChoiceView.classList.add("hidden");
  els.bullDeciderView.classList.add("hidden");
  els.coinDeciderView.classList.add("hidden");
}

function startActualGame() {
  closeStartDecider();
  els.scorerCard.classList.remove("hidden");
  render();
}

function setStartingPlayer(index) {
  if (tournamentMatch) {
    tournamentMatch.starter = index;
    state.matchStartedAt = new Date();
  }
  state.currentPlayer = index;
  startActualGame();
  if (tournamentMatch) void syncTournamentScore();
}

function updateDeciderNames() {
  els.bullPlayerOneName.textContent = playerName(0);
  els.bullPlayerTwoName.textContent = playerName(1);
  els.coinPlayerOneName.textContent = playerName(0);
  els.coinPlayerTwoName.textContent = playerName(1);
}

function chooseDecider(type) {
  selectedDeciderChoice = type;

  els.chooseBullBtn.classList.toggle("selected", type === "bull");
  els.chooseCoinBtn.classList.toggle("selected", type === "coin");
}

els.chooseBullBtn.addEventListener("click", () => {
  chooseDecider("bull");
});

els.chooseCoinBtn.addEventListener("click", () => {
  chooseDecider("coin");
});

els.startDeciderBtn.addEventListener("click", async () => {
  updateDeciderNames();

  // LOCAL MATCH
  if (!onlineMatchId || MATCH_MODE !== "online") {
    els.deciderChoiceView.classList.add("hidden");

    if (selectedDeciderChoice === "bull") {
      openBullDecider();
    } else {
      openCoinDecider();
    }

    return;
  }

  // ONLINE HOST MATCH
  if (onlineRole === "host") {
    const { db, ref, update } = window.ONMLiveDarts;

    const updates = {
      "decider/type": selectedDeciderChoice,
      "decider/status": "chosen"
    };

    if (selectedDeciderChoice === "coin") {
      const coinWinnerIndex = Math.random() < 0.5 ? 0 : 1;
      const matchSnap = await window.ONMLiveDarts.get(ref(db, `onlineMatches/${onlineMatchId}`));
      const match = matchSnap.val();
      const keys = onlinePlayerKeys(match);

      updates["decider/coinWinnerKey"] = keys[coinWinnerIndex];
      updates["decider/coinWinnerIndex"] = coinWinnerIndex;
    }

    await update(ref(db, `onlineMatches/${onlineMatchId}`), updates);
  }
});

els.skipDeciderBtn.addEventListener("click", async () => {
  if (onlineMatchId && onlineRole === "host") {
    await startOnlinePlaying(0);
    return;
  }

  setStartingPlayer(0);
});

els.deciderQuitBtn.addEventListener("click", () => {
  if (tournamentMatch) { openQuitConfirm(); return; }
  fullyStopDartAudio();
  closeStartDecider();
  els.setupCard.classList.remove("hidden");

  if (window.innerWidth < 500) {
    exitScorerFullscreen();
  }
});

function openBullDecider() {
  deciderResolved = false;
  bullThrows = [];

  els.bullBoard.innerHTML = "";
  els.bullDeciderView.classList.remove("hidden");
  els.coinDeciderView.classList.add("hidden");

  els.bullPlayerOneBox.classList.add("active");
  els.bullPlayerTwoBox.classList.remove("active", "won", "lost");
  els.bullPlayerOneBox.classList.remove("won", "lost");

  els.bullPlayerOneStatus.textContent = "Throw your dart";
  els.bullPlayerTwoStatus.textContent = "Waiting";
  els.bullDeciderPrompt.textContent = "Tap where your dart landed";
  els.bullWinnerText.textContent = "";
  pendingBullThrow = null;
  els.confirmBullThrowBtn.classList.add("hidden");
}

els.bullBoard.addEventListener("click", event => {
  if (deciderResolved) return;

  if (onlineMatchId && MATCH_MODE === "online") {
    const myKey = getCurrentPlayerKey();
    const currentMatch = window.currentOnlineMatch;

    if (currentMatch?.decider?.bullThrows?.[myKey]) return;
  } else if (bullThrows.length >= 2) {
    return;
  }

  const rect = els.bullBoard.getBoundingClientRect();
  const scale = TOURNAMENT_MODE ? rect.width / els.bullBoard.offsetWidth : 1;
  const x = (event.clientX - rect.left) / scale;
  const y = (event.clientY - rect.top) / scale;

  const centreX = rect.width / (2 * scale);
  const centreY = rect.height / (2 * scale);
  const distance = Math.hypot(x - centreX, y - centreY);

  const playerIndex = onlineMatchId && MATCH_MODE === "online"
    ? getMyOnlineIndex(window.currentOnlineMatch)
    : bullThrows.length;

  pendingBullThrow = {
    playerIndex,
    distance,
    x,
    y
  };

  els.bullBoard
    .querySelectorAll(`.bullMarker.pending[data-player-index="${playerIndex}"]`)
    .forEach(marker => marker.remove());

  const marker = document.createElement("span");
  marker.className = "bullMarker pending";
  marker.dataset.playerIndex = playerIndex;
  marker.style.left = `${x}px`;
  marker.style.top = `${y}px`;
  marker.textContent = getInitial(playerName(playerIndex));

  els.bullBoard.appendChild(marker);
  playDartCallout("dart-arrow.mp3");
  els.confirmBullThrowBtn.classList.remove("hidden");
  els.confirmBullThrowBtn.disabled = false;
  els.confirmBullThrowBtn.textContent = "Confirm throw";
});

els.confirmBullThrowBtn.addEventListener("click", async () => {
  if (!pendingBullThrow || deciderResolved) return;

  const marker = els.bullBoard.querySelector(
    `.bullMarker.pending[data-player-index="${pendingBullThrow.playerIndex}"]`
  );
  marker?.classList.remove("pending");

  if (onlineMatchId && MATCH_MODE === "online") {
    const { db, ref, update } = window.ONMLiveDarts;
    const myKey = getCurrentPlayerKey();

    await update(ref(db, `onlineMatches/${onlineMatchId}/decider/bullThrows/${myKey}`), {
      distance: pendingBullThrow.distance,
      x: pendingBullThrow.x,
      y: pendingBullThrow.y,
      thrownAt: Date.now()
    });

    pendingBullThrow = null;
    onlineBullSubmitted = true;

    els.confirmBullThrowBtn.textContent = "Throw confirmed";
    els.confirmBullThrowBtn.disabled = true;
    els.confirmBullThrowBtn.classList.remove("hidden");

    return;
  }

  bullThrows.push(pendingBullThrow);
  pendingBullThrow = null;
  els.confirmBullThrowBtn.classList.add("hidden");

  if (bullThrows.length === 1) {
    els.bullPlayerOneBox.classList.remove("active");
    els.bullPlayerTwoBox.classList.add("active");
    els.bullPlayerOneStatus.textContent = "Thrown";
    els.bullPlayerTwoStatus.textContent = "Throw your dart";
    els.bullDeciderPrompt.textContent = "Tap where your dart landed";
    return;
  }

  deciderResolved = true;

  const winner = bullThrows[0].distance <= bullThrows[1].distance ? 0 : 1;
  const loser = winner === 0 ? 1 : 0;

  els.bullPlayerOneBox.classList.remove("active");
  els.bullPlayerTwoBox.classList.remove("active");

  els.bullPlayerOneBox.classList.toggle("won", winner === 0);
  els.bullPlayerOneBox.classList.toggle("lost", loser === 0);
  els.bullPlayerTwoBox.classList.toggle("won", winner === 1);
  els.bullPlayerTwoBox.classList.toggle("lost", loser === 1);

  els.bullPlayerOneStatus.textContent = winner === 0 ? "Won" : "Lost";
  els.bullPlayerTwoStatus.textContent = winner === 1 ? "Won" : "Lost";

  els.bullDeciderPrompt.textContent = "Closest to the bull wins";
  els.bullWinnerText.textContent = `${playerName(winner)} throws first`;
  launchDeciderFireworks(winner === 0 ? els.bullPlayerOneBox : els.bullPlayerTwoBox);

  playDartCallout("game-on.mp3");

  setTimeout(() => {
    setStartingPlayer(winner);
  }, 3000);
});

function showOnlineBullResult(match, winnerIndex) {
  const loserIndex = winnerIndex === 0 ? 1 : 0;
  const winnerName = winnerIndex === 0 ? match.hostName : match.guestName;

  els.bullPlayerOneBox.classList.toggle("won", winnerIndex === 0);
  els.bullPlayerOneBox.classList.toggle("lost", loserIndex === 0);
  els.bullPlayerTwoBox.classList.toggle("won", winnerIndex === 1);
  els.bullPlayerTwoBox.classList.toggle("lost", loserIndex === 1);

  els.bullPlayerOneStatus.textContent = winnerIndex === 0 ? "Won" : "Lost";
  els.bullPlayerTwoStatus.textContent = winnerIndex === 1 ? "Won" : "Lost";

  els.bullDeciderPrompt.textContent = "Closest to the bull wins";
  els.bullWinnerText.textContent = `${winnerName} throws first`;
}

function getInitial(name) {
  return String(name || "?").trim().charAt(0).toUpperCase() || "?";
}

const coinTossDuration = 720;
const coinTossSound = "coin-toss-metal.wav";

function getCoinMarkup() {
  const p1 = escapeHtml(getInitial(playerName(0)));
  const p2 = escapeHtml(getInitial(playerName(1)));
  return `
    <span class="coinFace coinFront">${p1}</span>
    <span class="coinFace coinBack">${p2}</span>
  `;
}

function animateCoinToss(winner, onLand) {
  els.coinBtn.disabled = true;
  els.coinBtn.classList.remove("coinFlipping", "coinLandsBack");
  els.coinBtn.innerHTML = getCoinMarkup();
  els.coinBtn.style.setProperty("--coin-duration", `${coinTossDuration}ms`);
  els.coinBtn.style.setProperty("--coin-turn", winner === 1 ? "1260deg" : "1080deg");
  els.coinBtn.classList.add("coinFlipping");
  els.coinResultText.textContent = "Tossing…";
  playLayeredDartAudio(coinTossSound, 0.7);
  coinFlipTimer = setTimeout(() => {
    els.coinBtn.classList.remove("coinFlipping");
    els.coinBtn.classList.toggle("coinLandsBack", winner === 1);
    onLand();
  }, coinTossDuration);
}

function startAfterCoinCallout(start) {
  let transitioned = false;
  const startOnce = () => {
    if (transitioned || els.coinDeciderView.classList.contains("hidden")) return;
    transitioned = true;
    clearTimeout(deciderStartTimer);
    start();
  };
  deciderStartTimer = setTimeout(startOnce, 1800);
  playDartCallout("game-on.mp3", null, startOnce, startOnce);
}

function openCoinDecider() {
  deciderResolved = false;

  els.coinDeciderView.classList.remove("hidden");
  els.bullDeciderView.classList.add("hidden");

  els.coinBtn.disabled = false;
  els.coinBtn.classList.remove("coinFlipping", "coinLandsBack");
  els.coinBtn.innerHTML = getCoinMarkup();

  els.coinPlayerOneBox.classList.remove("active", "won", "lost");
  els.coinPlayerTwoBox.classList.remove("active", "won", "lost");
  els.coinPlayerOneStatus.textContent = "Waiting";
  els.coinPlayerTwoStatus.textContent = "Waiting";

  els.coinResultText.textContent = "Coin toss starting...";
  preloadDartCallout(dartCalloutSource(coinTossSound));
  coinAutoTimer = setTimeout(runCoinToss, 350);
  els.coinWinnerText.textContent = "";
}

function runCoinToss() {
  if (deciderResolved || !pendingGameReady) return;

  deciderResolved = true;
  const winner = Math.random() < 0.5 ? 0 : 1;
  animateCoinToss(winner, () => {
    if (!pendingGameReady) return;
    const loser = winner === 0 ? 1 : 0;

    els.coinPlayerOneBox.classList.toggle("won", winner === 0);
    els.coinPlayerOneBox.classList.toggle("lost", loser === 0);
    els.coinPlayerTwoBox.classList.toggle("won", winner === 1);
    els.coinPlayerTwoBox.classList.toggle("lost", loser === 1);

    els.coinPlayerOneStatus.textContent = winner === 0 ? "Won" : "Lost";
    els.coinPlayerTwoStatus.textContent = winner === 1 ? "Won" : "Lost";

    els.coinResultText.textContent = "Coin toss complete";
    els.coinWinnerText.textContent =
      `${playerName(winner)} throws first`;
    launchDeciderFireworks(winner === 0 ? els.coinPlayerOneBox : els.coinPlayerTwoBox);
    startAfterCoinCallout(() => setStartingPlayer(winner));
  });
}

function firstNameOnly(name) {
  return String(name || "").trim().split(/\s+/)[0] || "";
}

function getLoggedInFullName(user) {
  return (
    `${user.firstName || ""} ${user.surname || user.lastName || ""}`.trim() ||
    user.fullName ||
    user.name ||
    user.linkedPlayerName ||
    "Player 1"
  );
}

function getCurrentPlayerKey() {
  const user = window.ONMSession?.getUser?.() || loggedInUser;
  return getLeagueUserKey(user);
}

function getMyOnlinePlayerKey(match) {
  if (onlineRole === "host") return match.hostPlayerKey;
  if (onlineRole === "guest") return match.guestPlayerKey;
  return getCurrentPlayerKey();
}

function getMyOnlineIndex(match) {
  const myKey = getCurrentPlayerKey();
  return myKey === match.hostPlayerKey ? 0 : 1;
}

function getOpponentOnlineIndex(match) {
  return getMyOnlineIndex(match) === 0 ? 1 : 0;
}

function onlinePlayerKeys(match) {
  return [match.hostPlayerKey, match.guestPlayerKey];
}

function syncScoreCorrectionButton() {
  const button = els.keypad?.querySelector("[data-action='undo']");
  if (!button) return;

  const isOnline = MATCH_MODE === "online" || Boolean(onlineMatchId);
  button.textContent = isOnline ? "✎" : "↩";
  button.setAttribute("aria-label", isOnline ? "Edit last score" : "Undo last score");
  button.title = isOnline ? "Edit last score" : "Undo last score";
}

function getCurrentCheckoutPhotoOpportunity() {
  if (MATCH_MODE !== "online" || !onlineMatchId || !els.checkoutPhotoBtn) return null;
  if (els.submit?.disabled) return null;

  const visitScore = Number(els.input.value);
  if (!Number.isInteger(visitScore) || visitScore <= 0 || visitScore > MAX_VISIT) return null;

  const player = state.players[state.currentPlayer];
  const previousScore = Number(player?.score || 0);

  if (visitScore !== previousScore) return null;
  if (!CHECKOUTS[previousScore]) return null;

  return {
    visitScore,
    previousScore,
    playerIndex: state.currentPlayer
  };
}

function resetCheckoutPhotoDraft() {
  checkoutPhotoDraft = null;

  if (els.checkoutPhotoInput) {
    els.checkoutPhotoInput.value = "";
  }

  els.checkoutPhotoBtn?.classList.remove("hasPhoto");
  els.checkoutPhotoBtn?.setAttribute("title", "Add checkout photo");
}

function getCheckoutPhotoDraft(visitScore, previousScore) {
  return checkoutPhotoDraft?.visitScore === visitScore &&
    checkoutPhotoDraft.previousScore === previousScore ? checkoutPhotoDraft : null;
}

function syncCheckoutPhotoButton() {
  const opportunity = getCurrentCheckoutPhotoOpportunity();

  if (!els.checkoutPhotoBtn) return;

  els.checkoutPhotoBtn.classList.toggle("hidden", !opportunity);
  els.checkoutPhotoBtn.disabled = !opportunity;
  els.checkoutPhotoBtn.closest(".scoreEntry")?.classList.toggle("hasCheckoutPhoto", Boolean(opportunity));

  if (!opportunity) {
    resetCheckoutPhotoDraft();
    return;
  }

  if (checkoutPhotoDraft && !getCheckoutPhotoDraft(opportunity.visitScore, opportunity.previousScore)) {
    resetCheckoutPhotoDraft();
  }
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function compressCheckoutPhoto(file) {
  const dataUrl = await readFileAsDataUrl(file);

  if (!dataUrl.startsWith("data:image/")) {
    throw new Error("Invalid image");
  }

  const image = await new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = dataUrl;
  });

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const attempts = [
    { maxWidth: 900, quality: 0.72 },
    { maxWidth: 780, quality: 0.68 },
    { maxWidth: 680, quality: 0.64 },
    { maxWidth: 580, quality: 0.6 },
    { maxWidth: 480, quality: 0.56 }
  ];

  let compressedDataUrl = "";

  for (const attempt of attempts) {
    const scale = Math.min(1, attempt.maxWidth / image.width);
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);

    compressedDataUrl = canvas.toDataURL("image/jpeg", attempt.quality);

    if (compressedDataUrl.length <= 700000) {
      return compressedDataUrl;
    }
  }

  return compressedDataUrl;
}

async function handleCheckoutPhotoFile(file) {
  const opportunity = getCurrentCheckoutPhotoOpportunity();
  if (!opportunity || !file) return;

  if (!file.type.startsWith("image/")) {
    showOnlineNotice("Please choose an image file.");
    return;
  }

  if (file.size > 20 * 1024 * 1024) {
    showOnlineNotice("Please choose an image under 20MB.");
    return;
  }

  els.checkoutPhotoBtn.disabled = true;
  els.checkoutPhotoBtn.classList.add("isLoading");

  try {
    const imageData = await compressCheckoutPhoto(file);

    if (imageData.length > 700000) {
      showOnlineNotice("That photo is still too large after compression.");
      return;
    }

    checkoutPhotoDraft = {
      ...opportunity,
      imageData,
      createdAt: Date.now()
    };

    els.checkoutPhotoBtn.classList.add("hasPhoto");
    els.checkoutPhotoBtn.setAttribute("title", "Checkout photo ready");
  } catch (err) {
    console.warn("Could not prepare checkout photo:", err);
    showOnlineNotice("Could not prepare that photo.");
  } finally {
    els.checkoutPhotoBtn.classList.remove("isLoading");
    syncCheckoutPhotoButton();
  }
}

function render() {
  syncScoreCorrectionButton();

  state.players.forEach((player, index) => {
    const checkout = needsTournamentDouble(player) ? "Double in" : CHECKOUTS[player.score];

    els.checkouts[index].textContent = checkout || "";
    els.checkouts[index].classList.toggle("show", Boolean(checkout));
    els.scores[index].textContent = player.score;
    els.legs[index].textContent = player.legs;
    els.lasts[index].textContent = player.lastScore ?? "-";
    els.darts[index].textContent = player.currentLegDarts;

    const average = player.dartsThrown
      ? (player.totalScored / player.dartsThrown) * 3
      : 0;

    els.avgs[index].textContent = average.toFixed(2);
    els.cards[index].classList.toggle("activePlayer", index === state.currentPlayer);
  });

  const opening = needsTournamentDouble(state.players[state.currentPlayer]);
  els.turnMessage.textContent = opening
    ? `${playerName(state.currentPlayer)} · Count from the opening double`
    : `${playerName(state.currentPlayer)}'s turn!`;
  els.turnMessage.classList.toggle("playerTwoTurn", state.currentPlayer === 1);
  if (onlineMatchId && window.currentOnlineMatch?.status === "playing") {
    renderVersusTurnLabel(window.currentOnlineMatch, getCurrentPlayerKey(), onlineMatchNow());
  }
  if (document.activeElement !== els.input) {
    els.input.blur();
  }

  syncCheckoutPhotoButton();
  if (BOT_MODE) window.ONMMonsterScorer?.onRender();
  if (tournamentMatch?.starter != null) els.submit.disabled = !canEnterTournamentScore();
}

function switchPlayer() {
  state.currentPlayer = state.currentPlayer === 0 ? 1 : 0;
}

function getMinimumCheckoutDarts(score) {
  if (!POSSIBLE_CHECKOUTS.has(score)) return null;

  if (score <= 40 && score % 2 === 0) return 1;
  if (score === 50) return 1;

  if (score <= 110) return 2;

  return 3;
}

function getDoubleOptionsForMissedVisit(scoreBeforeVisit, visitScore) {
  const remaining = scoreBeforeVisit - visitScore;

  if (remaining < 2 || remaining > 50) return null;
  if (remaining === 1) return null;

  const isRemainingDouble =
    remaining === 50 ||
    (remaining <= 40 && remaining % 2 === 0);

  const wasAlreadyOnOneDartFinish =
    scoreBeforeVisit <= 40 && scoreBeforeVisit % 2 === 0;

  if (wasAlreadyOnOneDartFinish || scoreBeforeVisit === 50) {
    return [1, 2, 3];
  }

  if (scoreBeforeVisit <= 110 && isRemainingDouble) {
    return [0, 1, 2];
  }

  const possibleAttempts = 3 - Math.ceil(visitScore / 60);
  const maxAttempts = Math.max(0, Math.min(2, possibleAttempts));

  return Array.from({ length: maxAttempts + 1 }, (_, index) => index);
}

function buildPromptButtons(container, values, selectedValue) {
  container.innerHTML = "";

  values.forEach(value => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = value;
    button.dataset.value = value;

    if (value === selectedValue) {
      button.classList.add("selected");
    }

    button.addEventListener("click", () => {
      if (button.disabled) return;

      container.querySelectorAll("button").forEach(btn => btn.classList.remove("selected"));
      button.classList.add("selected");

      syncCheckoutPromptOptions(container);
    });

    container.appendChild(button);
  });
}

function openCheckoutPrompt(config) {
  pendingCheckoutPrompt = config;

  document.getElementById("bullOutPromptBlock")?.remove();

  if (config.doubleOptions) {
    els.doublePromptBlock.classList.remove("hidden");
    buildPromptButtons(els.doublePromptOptions, config.doubleOptions, config.doubleOptions[0]);
  } else {
    els.doublePromptBlock.classList.add("hidden");
    els.doublePromptOptions.innerHTML = "";
  }

  if (config.checkoutOptions) {
    els.checkoutPromptBlock.classList.remove("hidden");
    buildPromptButtons(els.checkoutPromptOptions, config.checkoutOptions, config.checkoutOptions[0]);
  } else {
    els.checkoutPromptBlock.classList.add("hidden");
    els.checkoutPromptOptions.innerHTML = "";
  }

  if (config.bullOutOptions) {
    const block = document.createElement("div");
    block.id = "bullOutPromptBlock";
    block.className = "checkoutPromptBlock";

    block.innerHTML = `
      <div class="checkoutPromptLabel">Bull-out?</div>
      <div id="bullOutPromptOptions" class="checkoutPromptOptions"></div>
    `;

    els.confirmCheckoutPromptBtn.before(block);

    const optionsEl = document.getElementById("bullOutPromptOptions");
    buildPromptButtons(optionsEl, config.bullOutOptions, config.bullOutDefault);
  }

  els.checkoutOverlay.classList.remove("hidden");
  els.checkoutOverlay.setAttribute("aria-hidden", "false");

  syncCheckoutPromptOptions();
}

function getSelectedPromptValue(container) {
  const selected = container.querySelector("button.selected");
  return selected ? Number(selected.dataset.value) : 0;
}

function syncCheckoutPromptOptions(changedContainer = null) {
  if (pendingCheckoutPrompt?.openingCheckout) {
    const darts = getSelectedPromptValue(els.checkoutPromptOptions);
    const { bull, other } = pendingCheckoutPrompt.openingCheckout;
    const options = document.getElementById("bullOutPromptOptions");
    const previous = options.querySelector(".selected")?.dataset.value;
    const values = [...(other(darts) ? ["No"] : []), ...(bull(darts) ? ["Yes"] : [])];
    if (changedContainer !== options) buildPromptButtons(options, values, values.includes(previous) ? previous : values[0]);
  }
  if (!pendingCheckoutPrompt || !pendingCheckoutPrompt.doubleOptions || !pendingCheckoutPrompt.checkoutOptions) return;

  const doubleDarts = getSelectedPromptValue(els.doublePromptOptions);
  const checkoutDarts = getSelectedPromptValue(els.checkoutPromptOptions);

  if (changedContainer === els.doublePromptOptions && doubleDarts > checkoutDarts) {
    els.checkoutPromptOptions.querySelectorAll("button").forEach(button => {
      button.classList.toggle("selected", Number(button.dataset.value) === doubleDarts);
    });
  }

  if (changedContainer === els.checkoutPromptOptions && checkoutDarts < doubleDarts) {
    els.doublePromptOptions.querySelectorAll("button").forEach(button => {
      button.classList.toggle("selected", Number(button.dataset.value) === checkoutDarts);
    });
  }
}

function showImpossibleMessage(message) {
  els.impossibleText.textContent = message.toUpperCase();
  els.impossibleOverlay.classList.remove("hidden");
  els.impossibleOverlay.setAttribute("aria-hidden", "false");

  setTimeout(() => {
    els.impossibleOverlay.classList.add("hidden");
    els.impossibleOverlay.setAttribute("aria-hidden", "true");
    els.input.value = "";
    els.input.blur();
  }, 1200);
}

function calculateFirstNineImpact(visitScore, dartsUsed, currentLegDartsBefore) {
  const firstNineDartsAvailable = Math.max(0, 9 - currentLegDartsBefore);
  const firstNineDartsUsed = Math.min(dartsUsed, firstNineDartsAvailable);

  if (firstNineDartsUsed <= 0) {
    return {
      firstNineScore: 0,
      firstNineDartsUsed: 0
    };
  }

  return {
    firstNineScore:
      firstNineDartsUsed === dartsUsed
        ? visitScore
        : Math.round((visitScore / dartsUsed) * firstNineDartsUsed),
    firstNineDartsUsed
  };
}

function closeCheckoutPrompt() {
  els.checkoutOverlay.classList.add("hidden");
  els.checkoutOverlay.setAttribute("aria-hidden", "true");
  pendingCheckoutPrompt = null;
}

function submitScore() {
  if (BOT_MODE) { window.ONMMonsterScorer?.submit(); return; }
  if (isVersusScorer()) {
    if (canUseVersusKeypad()) {
      void submitOnlineScore().catch(err => {
        console.warn("Could not synchronise the score:", err);
        void refreshActiveOnlineMatch?.();
        showOnlineNotice("Could not submit that score. Please try again.");
      });
    }
    return;
  }

  if (TOURNAMENT_MODE && !canEnterTournamentScore()) return;
  const value = Number(els.input.value);

  if (!Number.isInteger(value) || value < 0 || value > MAX_VISIT) {
    els.input.select();
    return;
  }

  state.legJustWon = false;

  if (TOURNAMENT_MODE && (!tournamentMatch || state.winnerIndex !== null || !els.input.value)) return;
  const player = state.players[state.currentPlayer];
  const previousScore = player.score;
  const opening = needsTournamentDouble(player);
  if (opening && !tournamentMatch.engine.validDoubleInVisit(value)) {
    showImpossibleMessage("A double must open the scoring");
    els.input.value = "";
    return;
  }
  if (opening && value === previousScore) {
    const checkout = tournamentMatch.engine.doubleInCheckout(value);
    if (!checkout.darts.length) {
      showImpossibleMessage("This score needs a double in and a double out");
      els.input.value = "";
      return;
    }
    openCheckoutPrompt({
      playerIndex: state.currentPlayer, visitScore: value, previousScore,
      legWon: true, bust: false, checkoutOptions: checkout.darts,
      bullOutOptions: ["No", "Yes"], openingCheckout: checkout
    });
    return;
  }
  let bust = false;
  let legWon = false;

  if (value > previousScore) {
    showImpossibleMessage(`${value} is impossible`);
    els.input.value = "";
    return;
  }

  if (previousScore - value === 1) {
    showImpossibleMessage("1 is impossible");
    els.input.value = "";
    return;
  }

  if (previousScore - value === 0) {

    if (!CHECKOUTS[previousScore]) {
      showImpossibleMessage(`${previousScore} is impossible`);
      els.input.value = "";
      return;
    }
    if (isCheckout(previousScore, value)) {
      legWon = true;
    } else {
      bust = true;
    }
  }

  if (legWon) {
    const minimumDarts = getMinimumCheckoutDarts(previousScore);

    const { bullOutOptions, bullOutDefault, forcedBullOut } =
      getBullOutPromptConfig(previousScore);

    if (minimumDarts === 1) {
      openCheckoutPrompt({
        title: "Checkout details",
        playerIndex: state.currentPlayer,
        visitScore: value,
        previousScore,
        legWon: true,
        bust: false,
        doubleOptions: [1, 2, 3],
        checkoutOptions: [1, 2, 3],
        bullOutOptions,
        bullOutDefault,
        forcedBullOut
      });
      return;
    }

    if (minimumDarts === 2) {
      openCheckoutPrompt({
        title: "Checkout details",
        playerIndex: state.currentPlayer,
        visitScore: value,
        previousScore,
        legWon: true,
        bust: false,
        doubleOptions: [1, 2],
        checkoutOptions: [2, 3],
        bullOutOptions,
        bullOutDefault,
        forcedBullOut
      });
      return;
    }

    if (minimumDarts === 3 && bullOutOptions) {
      openCheckoutPrompt({
        title: "Checkout details",
        playerIndex: state.currentPlayer,
        visitScore: value,
        previousScore,
        legWon: true,
        bust: false,
        doubleOptions: null,
        checkoutOptions: null,
        bullOutOptions,
        bullOutDefault,
        forcedBullOut
      });
      return;
    }
  }

  if (!legWon && !bust && (!opening || value > 0)) {
    const doubleOptions = getDoubleOptionsForMissedVisit(previousScore, value);

    if (doubleOptions && doubleOptions.length > 1) {
      openCheckoutPrompt({
        title: "Darts at double",
        playerIndex: state.currentPlayer,
        visitScore: value,
        previousScore,
        legWon: false,
        bust: false,
        doubleOptions,
        checkoutOptions: null
      });
      return;
    }
  }

  applyVisit({
    playerIndex: state.currentPlayer,
    visitScore: value,
    previousScore,
    legWon,
    bust,
    dartsUsed: 3,
    doublesAttempted: 0,
    bullOut: legWon && FORCED_BULL_OUTS.has(previousScore)
  });
}

async function submitOnlineScore() {
  unlockDartAudio();
  const value = Number(els.input.value);

  if (!Number.isInteger(value) || value < 0 || value > MAX_VISIT) {
    els.input.select();
    return;
  }

  const { db, ref, get } = window.ONMLiveDarts;
  const matchId = onlineMatchId;
  const myKey = getCurrentPlayerKey();
  const matchSnap = await get(ref(db, `onlineMatches/${matchId}`));
  if (onlineMatchId !== matchId) return;
  const match = matchSnap.val();

  if (!canSubmitOnlineVisit(match, myKey, onlineMatchNow())) {
    void refreshActiveOnlineMatch?.();
    return;
  }

  const player = match.game.players[myKey];

  if (!player) {
    console.warn("No online player found for key:", myKey, match.game.players);
    return;
  }
  const previousScore = player.score;
  const newScore = previousScore - value;

  if (value > previousScore) {
    showImpossibleMessage(`${value} is impossible`);
    els.input.value = "";
    return;
  }

  if (newScore === 1) {
    showImpossibleMessage("1 is impossible");
    els.input.value = "";
    return;
  }

  if (newScore === 0 && !CHECKOUTS[previousScore]) {
    showImpossibleMessage(`${previousScore} is impossible`);
    els.input.value = "";
    return;
  }

  const legWon = newScore === 0;

  if (legWon && els.checkoutPhotoBtn?.classList.contains("isLoading")) {
    showOnlineNotice("Your checkout photo is still being prepared. Please try again in a moment.");
    return;
  }

  if (legWon) {
    const minimumDarts = getMinimumCheckoutDarts(previousScore);

    const { bullOutOptions, bullOutDefault, forcedBullOut } =
      getBullOutPromptConfig(previousScore);

    if (minimumDarts === 1) {
      openCheckoutPrompt({
        title: "Checkout details",
        playerIndex: state.currentPlayer,
        visitScore: value,
        previousScore,
        legWon: true,
        bust: false,
        doubleOptions: [1, 2, 3],
        checkoutOptions: [1, 2, 3],
        bullOutOptions,
        bullOutDefault,
        forcedBullOut,
        online: true
      });
      return;
    }

    if (minimumDarts === 2) {
      openCheckoutPrompt({
        title: "Checkout details",
        playerIndex: state.currentPlayer,
        visitScore: value,
        previousScore,
        legWon: true,
        bust: false,
        doubleOptions: [1, 2],
        checkoutOptions: [2, 3],
        bullOutOptions,
        bullOutDefault,
        forcedBullOut,
        online: true
      });
      return;
    }

    if (minimumDarts === 3 && bullOutOptions) {
      openCheckoutPrompt({
        title: "Checkout details",
        playerIndex: state.currentPlayer,
        visitScore: value,
        previousScore,
        legWon: true,
        bust: false,
        doubleOptions: null,
        checkoutOptions: null,
        bullOutOptions,
        bullOutDefault,
        forcedBullOut,
        online: true
      });
      return;
    }
  }

  if (!legWon) {
    const doubleOptions = getDoubleOptionsForMissedVisit(previousScore, value);

    if (doubleOptions && doubleOptions.length > 1) {
      openCheckoutPrompt({
        title: "Darts at double",
        playerIndex: state.currentPlayer,
        visitScore: value,
        previousScore,
        legWon: false,
        bust: false,
        doubleOptions,
        checkoutOptions: null,
        online: true
      });
      return;
    }
  }

  try {
    await applyOnlineVisit({
      match,
      myKey,
      visitScore: value,
      previousScore,
      legWon,
      dartsUsed: 3,
      doublesAttempted: 0,
      bullOut: legWon && FORCED_BULL_OUTS.has(previousScore),
      checkoutPhoto: legWon ? getCheckoutPhotoDraft(value, previousScore) : null
    });
  } catch (err) {
    console.error("Could not submit online score:", err);
    void refreshActiveOnlineMatch?.();
    showOnlineNotice("Could not submit that score. Please try again.");
  }
}

async function getFirebasePlayerRating(playerKey, fallbackName = "") {
  const { db, ref, get } = window.ONMLiveDarts;

  const snapshot = await get(ref(db, `ratings/${playerKey}`));

  if (!snapshot.exists()) {
    return {
      rating: 1000,
      gamesPlayed: 0,
      wins: 0,
      losses: 0,
      streak: 0,
      form: [],
      lastResult: "",
      lastRatingChange: "",
      playerName: fallbackName
    };
  }

  const data = snapshot.val();

  return {
    rating: Number(data.rating || 1000),
    gamesPlayed: Number(data.gamesPlayed || 0),
    wins: Number(data.wins || 0),
    losses: Number(data.losses || 0),
    streak: Number(data.streak || 0),

    form: Array.isArray(data.form)
      ? data.form
      : [],

    lastResult: data.lastResult || "",
    lastRatingChange: data.lastRatingChange || "",
    lastMatch: data.lastMatch || null,
    matchHistory: Array.isArray(data.matchHistory) ? data.matchHistory : [],

    playerName: data.playerName || fallbackName
  };
}

function calculateDartRatingChange({
  winnerRating = 1000,
  loserRating = 1000,
  winnerLegs = 0,
  loserLegs = 0
}) {
  const K = 34;

  const expectedWinner =
    1 / (1 + Math.pow(10, (loserRating - winnerRating) / 400));

  const baseChange = K * (1 - expectedWinner);

  const totalLegs = winnerLegs + loserLegs;
  const legDifference = winnerLegs - loserLegs;

  const legMultiplier = totalLegs
    ? 0.85 + (legDifference / totalLegs) * 0.35
    : 1;

  const participationBonus = 3;

  const winnerChange = Math.round(baseChange * legMultiplier + participationBonus);
  const loserChange = Math.max(1, Math.round(baseChange * legMultiplier - participationBonus));

  return {
    winnerChange,
    loserChange,
    winnerNewRating: winnerRating + winnerChange,
    loserNewRating: Math.max(0, loserRating - loserChange)
  };
}

function buildDartMatchPayloadFromOnlineMatch(match, winnerKey) {
  const keys = onlinePlayerKeys(match);
  const p1Key = keys[0];
  const p2Key = keys[1];

  const p1 = match.game.players[p1Key];
  const p2 = match.game.players[p2Key];

  const s1 = getPlayerStats({
    ...state.players[0],
    ...p1,
    legDarts: p1.legDarts || [],
    firstNineScored: p1.firstNineScored || 0,
    firstNineDarts: p1.firstNineDarts || 0
  });

  const s2 = getPlayerStats({
    ...state.players[1],
    ...p2,
    legDarts: p2.legDarts || [],
    firstNineScored: p2.firstNineScored || 0,
    firstNineDarts: p2.firstNineDarts || 0
  });

  return {
    matchId: match.resultId || match.matchId,
    dateTime: new Date(match.completedAt || Date.now()).toISOString(),
    startScore: match.settings?.startScore || STARTING_SCORE,
    gameType: match.settings?.gameType || GAME_TYPE,
    legsCount: match.settings?.legsCount || Number(els.legsCount.textContent),
    legsToWin: LEGS_TO_WIN,
    inMode: match.settings?.inMode || IN_MODE,
    matchMode: "online",
    ...(match.forfeitByKey ? { forfeitByKey: match.forfeitByKey } : {}),

    playerOneName: p1.name,
    playerOnePhoto: match.hostPhoto || "",
    playerOneNationality: match.hostNationality || "",
    playerOneId: p1Key,
    playerOneLegs: p1.legs || 0,
    playerOneWon: winnerKey === p1Key,
    playerOne3DartAvg: s1.average,
    playerOneFirst9Avg: s1.firstNineAvg,
    playerOneDartsThrown: p1.dartsThrown || 0,
    playerOneTotalScored: p1.totalScored || 0,
    playerOneCheckoutsHit: p1.checkoutHits || 0,
    playerOneCheckoutAttempts: p1.checkoutAttempts || 0,
    playerOneCheckoutRate: cleanStatNumber(s1.checkoutRate),
    playerOneHighestOut: cleanStatNumber(s1.highestOut),
    playerOneHighScore: cleanStatNumber(s1.highScore),
    playerOneBestLeg: cleanStatNumber(s1.bestLeg),
    playerOneWorstLeg: cleanStatNumber(s1.worstLeg),
    playerOne180s: p1.oneEightys || 0,
    playerOneBullOuts: p1.bullOuts || 0,
    ...(p1.tonPlusOuts == null ? {} : {
      playerOneTonPlusOuts: p1.tonPlusOuts,
      playerOneTonPlusIncomplete: Boolean(p1.tonPlusIncomplete)
    }),

    playerTwoName: p2.name,
    playerTwoPhoto: match.guestPhoto || "",
    playerTwoNationality: match.guestNationality || "",
    playerTwoId: p2Key,
    playerTwoLegs: p2.legs || 0,
    playerTwoWon: winnerKey === p2Key,
    playerTwo3DartAvg: s2.average,
    playerTwoFirst9Avg: s2.firstNineAvg,
    playerTwoDartsThrown: p2.dartsThrown || 0,
    playerTwoTotalScored: p2.totalScored || 0,
    playerTwoCheckoutsHit: p2.checkoutHits || 0,
    playerTwoCheckoutAttempts: p2.checkoutAttempts || 0,
    playerTwoCheckoutRate: cleanStatNumber(s2.checkoutRate),
    playerTwoHighestOut: cleanStatNumber(s2.highestOut),
    playerTwoHighScore: cleanStatNumber(s2.highScore),
    playerTwoBestLeg: cleanStatNumber(s2.bestLeg),
    playerTwoWorstLeg: cleanStatNumber(s2.worstLeg),
    playerTwo180s: p2.oneEightys || 0,
    playerTwoBullOuts: p2.bullOuts || 0,
    ...(p2.tonPlusOuts == null ? {} : {
      playerTwoTonPlusOuts: p2.tonPlusOuts,
      playerTwoTonPlusIncomplete: Boolean(p2.tonPlusIncomplete)
    })
  };
}

function buildMolStatRows(myStats, opponentStats) {
  return [
    ["3-dart avg.", myStats.average, opponentStats.average],
    ["First 9 avg.", myStats.firstNineAvg, opponentStats.firstNineAvg],
    ["Checkouts", myStats.checkouts, opponentStats.checkouts],
    ["Checkout rate", myStats.checkoutRate, opponentStats.checkoutRate],
    ["Highest out", myStats.highestOut, opponentStats.highestOut],
    ["High score", myStats.highScore, opponentStats.highScore],
    ["Best leg", myStats.bestLeg, opponentStats.bestLeg],
    ["Worst leg", myStats.worstLeg, opponentStats.worstLeg],
    ["180s", myStats.oneEightys, opponentStats.oneEightys],
    ["Bull-outs", myStats.bullOuts, opponentStats.bullOuts]
  ];
}

function buildRatingHistoryEntry({
  match,
  playerKey,
  opponentKey,
  playerData,
  opponentData,
  playerLegs,
  opponentLegs,
  won,
  ratingChange,
  newRating,
  completedAt
}) {
  const myStats = getPlayerStats(playerData);
  const opponentStats = getPlayerStats(opponentData);
  const legsCount = Number(match.settings?.legsCount || els.legsCount.textContent || 3);

  return {
    matchId: match.resultId || match.matchId || `MOL-${completedAt}`,
    completedAt,
    opponentKey,
    opponentName: opponentData.name || "Opponent",
    format: `BO${legsCount}`,
    score: `${playerLegs}-${opponentLegs}`,
    result: won ? "Victory!" : "Defeat!",
    ratingChange: "",
    newRating,
    won,
    playerName: playerData.name || "Player",
    statsRows: buildMolStatRows(myStats, opponentStats)
  };
}

function applyOnlineMatchUpdates(match, updates) {
  for (const [path, value] of Object.entries(updates)) {
    const keys = path.split("/");
    const field = keys.pop();
    const parent = keys.reduce((node, key) => (node[key] ??= {}), match);
    if (value === null) delete parent[field];
    else parent[field] = value;
  }
}

async function applyOnlineVisit({ match, myKey, visitScore, previousScore, legWon, dartsUsed, doublesAttempted, bullOut, checkoutPhoto = null }) {
  const { db, ref, update, runTransaction } = window.ONMLiveDarts;
  const matchId = onlineMatchId;
  const matchRef = ref(db, `onlineMatches/${matchId}`);
  let saveRatingHistory;

  const keys = onlinePlayerKeys(match);
  const opponentKey = keys.find(key => key !== myKey);
  const player = match.game.players[myKey];
  const calloutId = `${Date.now()}-${myKey}-${Math.random().toString(36).slice(2)}`;

  const currentDarts = player.dartsThrown || 0;
  const currentTotal = player.totalScored || 0;
  const currentLegDarts = player.currentLegDarts || 0;
  const currentHighScore = player.highScore || 0;
  const currentFirstNineScored = player.firstNineScored || 0;
  const currentFirstNineDarts = player.firstNineDarts || 0;
  const currentLegFirstNineScored = player.currentLegFirstNineScored || 0;
  const currentLegFirstNineDarts = player.currentLegFirstNineDarts || 0;

  const { firstNineScore, firstNineDartsUsed } =
    calculateFirstNineImpact(visitScore, dartsUsed, currentLegDarts);

  const editSnapshot = {
    score: previousScore,
    lastScore: player.lastScore ?? null,
    dartsThrown: currentDarts,
    currentLegDarts,
    totalScored: currentTotal,
    highScore: currentHighScore,
    firstNineScored: currentFirstNineScored,
    firstNineDarts: currentFirstNineDarts,
    currentLegFirstNineScored,
    currentLegFirstNineDarts,
    checkoutHits: player.checkoutHits || 0,
    checkoutAttempts: player.checkoutAttempts || 0,
    highestOut: player.highestOut || 0,
    oneEightys: player.oneEightys || 0,
    bullOuts: player.bullOuts || 0,
    legDarts: player.legDarts || [],
    legs: player.legs || 0
  };
  const editableVisit = legWon
    ? null
    : {
      id: calloutId,
      visitScore,
      previousScore,
      dartsUsed,
      doublesAttempted,
      legWon: false,
      firstNineScore,
      firstNineDartsUsed,
      editSnapshot,
      playerName: player.name || "Player",
      createdAt: Date.now()
    };

  const updates = {
    [`game/players/${myKey}/lastScore`]: visitScore,
    [`game/players/${myKey}/lastEditableVisit`]: editableVisit,
    [`game/players/${myKey}/dartsThrown`]: currentDarts + dartsUsed,
    [`game/players/${myKey}/currentLegDarts`]: currentLegDarts + dartsUsed,
    [`game/players/${myKey}/totalScored`]: currentTotal + visitScore,
    [`game/players/${myKey}/highScore`]: Math.max(currentHighScore, visitScore),
    [`game/currentPlayerKey`]: opponentKey,
    [`game/players/${myKey}/firstNineScored`]: currentFirstNineScored + firstNineScore,
    [`game/players/${myKey}/firstNineDarts`]: currentFirstNineDarts + firstNineDartsUsed,
    [`game/players/${myKey}/currentLegFirstNineScored`]: currentLegFirstNineScored + firstNineScore,
    [`game/players/${myKey}/currentLegFirstNineDarts`]: currentLegFirstNineDarts + firstNineDartsUsed,
    [`game/lastCallout/id`]: calloutId,
    [`game/lastCallout/type`]: "score",
    [`game/lastCallout/visitScore`]: visitScore,
    [`game/lastCallout/requiredScore`]: legWon ? 0 : match.game.players[opponentKey].score,
    [`game/lastCallout/bullOut`]: Boolean(bullOut),
    [`game/lastCallout/byKey`]: myKey,
    [`game/lastCallout/createdAt`]: Date.now(),
    [`game/lastCallout/previousScore`]: previousScore,
    [`game/lastCallout/dartsUsed`]: dartsUsed,
    [`game/lastCallout/doublesAttempted`]: doublesAttempted,
    [`game/lastCallout/legWon`]: Boolean(legWon),
    [`game/lastCallout/firstNineScore`]: firstNineScore,
    [`game/lastCallout/firstNineDartsUsed`]: firstNineDartsUsed,
    [`game/lastCallout/editSnapshot`]: editSnapshot,
    [`game/lastCallout/finishHim`]: Boolean(
      match.game.players[opponentKey]?.score === 2 &&
      Number(match.game.players[opponentKey]?.checkoutAttempts || 0) >= 3
    ),
  };

  if (visitScore === 180) {
    updates[`game/players/${myKey}/oneEightys`] = (player.oneEightys || 0) + 1;
  }

  if (legWon) {
    const newLegs = (player.legs || 0) + 1;

    const legsCount = Number(match.settings?.legsCount || els.legsCount.textContent || 3);
    const gameType = match.settings?.gameType || GAME_TYPE;

    const legsToWin =
      gameType === "bestOf"
        ? Math.floor(legsCount / 2) + 1
        : legsCount;

    const isMatchShot = newLegs >= legsToWin;

    updates[`game/lastCallout/type`] = isMatchShot ? "matchShot" : "gameShot";
    updates[`game/lastCallout/winnerKey`] = myKey;

    updates[`game/players/${myKey}/legs`] = newLegs;
    updates[`game/players/${myKey}/checkoutHits`] = (player.checkoutHits || 0) + 1;
    updates[`game/players/${myKey}/checkoutAttempts`] =
      (player.checkoutAttempts || 0) + Math.max(1, doublesAttempted);
    updates[`game/players/${myKey}/highestOut`] = Math.max(player.highestOut || 0, previousScore);

    const previousTonPlusOuts = player.tonPlusOuts ?? (player.highestOut >= 100 ? 1 : 0);
    const tonPlusOuts = previousTonPlusOuts + (previousScore >= 100 ? 1 : 0);
    const tonPlusIncomplete = Boolean(player.tonPlusIncomplete ||
      (player.tonPlusOuts == null && player.highestOut >= 100 && player.legs > 1));
    updates[`game/players/${myKey}/tonPlusOuts`] = tonPlusOuts;
    updates[`game/players/${myKey}/tonPlusIncomplete`] = tonPlusIncomplete;

    const finishedLegDarts = currentLegDarts + dartsUsed;
    const previousLegDarts = player.legDarts || [];

    updates[`game/players/${myKey}/legDarts`] = [...previousLegDarts, finishedLegDarts];

    if (bullOut) {
      updates[`game/players/${myKey}/bullOuts`] = (player.bullOuts || 0) + 1;
    }

    updates[`game/players/${myKey}/score`] = STARTING_SCORE;
    updates[`game/players/${opponentKey}/score`] = STARTING_SCORE;
    updates[`game/players/${myKey}/lastEditableVisit`] = null;
    updates[`game/players/${opponentKey}/lastEditableVisit`] = null;
    updates[`game/players/${myKey}/currentLegDarts`] = 0;
    updates[`game/players/${opponentKey}/currentLegDarts`] = 0;
    updates[`game/players/${myKey}/currentLegFirstNineScored`] = 0;
    updates[`game/players/${myKey}/currentLegFirstNineDarts`] = 0;
    updates[`game/players/${opponentKey}/currentLegFirstNineScored`] = 0;
    updates[`game/players/${opponentKey}/currentLegFirstNineDarts`] = 0;

    if (newLegs >= legsToWin) {
      const opponent = match.game.players[opponentKey];

      updates.status = "complete";
      updates.winnerKey = myKey;
      updates.winnerName = player.name || "";
      updates.loserKey = opponentKey;
      updates.loserName = opponent.name || "";
      updates.completedAt = Date.now();
      updates.sheetSaved = false;

      updates.friendly = true;

      saveRatingHistory = async () => {
        const winnerProfile = await getFirebasePlayerRating(myKey, player.name || "");
        const loserProfile = await getFirebasePlayerRating(opponentKey, opponent.name || "");

        // Friendly games preserve historical ratings; no Elo or league points.
        const elo = {winnerNewRating:winnerProfile.rating,loserNewRating:loserProfile.rating,winnerChange:0,loserChange:0};

        const winnerStreak = Number(winnerProfile.streak || 0);
        const completedAt = Date.now();
        const winnerStatsPlayer = {
          ...player,
          score: STARTING_SCORE,
          legs: newLegs,
          lastScore: visitScore,
          dartsThrown: currentDarts + dartsUsed,
          currentLegDarts: 0,
          totalScored: currentTotal + visitScore,
          highScore: Math.max(currentHighScore, visitScore),
          checkoutHits: (player.checkoutHits || 0) + 1,
          checkoutAttempts: (player.checkoutAttempts || 0) + Math.max(1, doublesAttempted),
          highestOut: Math.max(player.highestOut || 0, previousScore),
          legDarts: [...previousLegDarts, finishedLegDarts],
          tonPlusOuts,
          tonPlusIncomplete,
          oneEightys: (player.oneEightys || 0) + (visitScore === 180 ? 1 : 0),
          bullOuts: (player.bullOuts || 0) + (bullOut ? 1 : 0),
          firstNineScored: currentFirstNineScored + firstNineScore,
          firstNineDarts: currentFirstNineDarts + firstNineDartsUsed
        };
        const loserStatsPlayer = {
          ...opponent,
          score: STARTING_SCORE
        };
        const winnerHistoryEntry = buildRatingHistoryEntry({
          match,
          playerKey: myKey,
          opponentKey,
          playerData: winnerStatsPlayer,
          opponentData: loserStatsPlayer,
          playerLegs: newLegs,
          opponentLegs: opponent.legs || 0,
          won: true,
          ratingChange: elo.winnerChange,
          newRating: elo.winnerNewRating,
          completedAt
        });
        const loserHistoryEntry = buildRatingHistoryEntry({
          match,
          playerKey: opponentKey,
          opponentKey: myKey,
          playerData: loserStatsPlayer,
          opponentData: winnerStatsPlayer,
          playerLegs: opponent.legs || 0,
          opponentLegs: newLegs,
          won: false,
          ratingChange: -elo.loserChange,
          newRating: elo.loserNewRating,
          completedAt
        });

        const ratingUpdates = {
          [`ratings/${myKey}`]: {
            playerKey: myKey,
            playerName: player.name || winnerProfile.playerName || "",
            photo: myKey === match.hostPlayerKey ? match.hostPhoto || "" : match.guestPhoto || "",
            nationality: myKey === match.hostPlayerKey ? match.hostNationality || "" : match.guestNationality || "",
            rating: elo.winnerNewRating,
            gamesPlayed: winnerProfile.gamesPlayed + 1,
            wins: winnerProfile.wins,
            streak: winnerStreak,
            updatedAt: Date.now(),
            lastResult: `${newLegs}-${opponent.legs || 0} Victory!`,
            lastRatingChange: "",
            lastMatch: winnerHistoryEntry,
            matchHistory: [winnerHistoryEntry, ...(winnerProfile.matchHistory || [])].slice(0, 30),
            form: winnerProfile.form || [],
          },
          [`ratings/${opponentKey}`]: {
            playerKey: opponentKey,
            playerName: opponent.name || loserProfile.playerName || "",
            photo: opponentKey === match.hostPlayerKey ? match.hostPhoto || "" : match.guestPhoto || "",
            nationality: opponentKey === match.hostPlayerKey ? match.hostNationality || "" : match.guestNationality || "",
            rating: elo.loserNewRating,
            gamesPlayed: loserProfile.gamesPlayed + 1,
            wins: loserProfile.wins,
            streak: loserProfile.streak || 0,
            updatedAt: Date.now(),
            lastResult: `${opponent.legs || 0}-${newLegs} Defeat!`,
            lastRatingChange: "",
            lastMatch: loserHistoryEntry,
            matchHistory: [loserHistoryEntry, ...(loserProfile.matchHistory || [])].slice(0, 30),
            form: loserProfile.form || [],
          }
        };
        await update(ref(db), ratingUpdates);
      };
    }

  } else {
    updates[`game/players/${myKey}/score`] = previousScore - visitScore;
  }

  if (!legWon && doublesAttempted) {
    updates[`game/players/${myKey}/checkoutAttempts`] =
      (player.checkoutAttempts || 0) + doublesAttempted;
  }

  const photo = legWon && checkoutPhoto?.imageData ? {
    id: `photo-${calloutId}`,
    byKey: myKey,
    byName: player.name || "Player",
    visitScore,
    previousScore,
    bullOut: Boolean(bullOut),
    imageData: checkoutPhoto.imageData,
    createdAt: Date.now(),
    expiresAt: Date.now() + 120000
  } : null;

  const submitVisit = includePhoto => runTransaction(matchRef, live => {
    const livePlayer = live?.game?.players?.[myKey];
    const now = onlineMatchNow();
    if (!canSubmitOnlineVisit(live, myKey, now) || live.matchId !== match.matchId || live.resultId !== match.resultId ||
        livePlayer?.score !== previousScore ||
        (livePlayer.dartsThrown || 0) !== currentDarts ||
        live.game.lastCallout?.id !== match.game.lastCallout?.id) return;

    applyOnlineMatchUpdates(live, updates);
    if (live.reconnect) {
      delete live.reconnect;
      live.presence = { ...live.presence, [myKey]: { online: true, lastSeen: now } };
    }
    live.game.turnStartedAt = now;
    delete live.game.lastCallout.checkoutPhoto;
    if (legWon) {
      if (includePhoto) {
        live.game.checkoutPhoto = photo;
        live.game.lastCallout.checkoutPhoto = true;
      } else {
        delete live.game.checkoutPhoto;
      }
    }
    return live;
  }, { applyLocally: false });

  let submission;
  let photoSent = Boolean(photo);
  try {
    submission = await submitVisit(photoSent);
  } catch (err) {
    if (!photo) throw err;
    submission = await submitVisit(false);
    photoSent = false;
    if (submission.committed) showOnlineNotice("Checkout submitted, but the photo could not be sent.");
  }
  if (!submission.committed) throw new Error("The match changed before the score could be submitted.");

  if (updates.status === "complete") {
    void saveCompletedOnlineMatch(matchRef);
    saveRatingHistory?.().catch(err => console.warn("Could not save match history:", err));
  }

  if (photoSent) {
    setTimeout(() => clearCheckoutPhotoFromMatch(photo.id, matchId), 120000);
  }

  els.input.value = "";
  syncCheckoutPhotoButton();
}

async function saveCompletedOnlineMatch(matchRef) {
  const { get } = window.ONMLiveDarts;
  try {
    const match = (await get(matchRef)).val();
    if (match?.status !== "complete" || match.sheetSaved) return;
    const result = await postDartMatch({
      action: "saveDartMatch",
      match: buildDartMatchPayloadFromOnlineMatch(match, match.winnerKey)
    });
    if (!result.success) throw new Error(result.error || "Match result could not be saved.");
    const { runTransaction } = window.ONMLiveDarts;
    await runTransaction(matchRef, current => {
      if (current?.status !== "complete" || current.resultId !== match.resultId) return;
      return { ...current, sheetSaved: true, sheetSavedAt: Date.now() };
    }, { applyLocally: false });
  } catch (err) {
    console.warn("Could not save online match result:", err);
  }
}

function setTogglePosition(toggleEl, activeBtn) {
  if (!toggleEl || !activeBtn) return;

  const buttons = [...toggleEl.querySelectorAll(".toggleBtn")];
  const slider = toggleEl.querySelector(".toggleSlider");
  if (!slider) return;

  const index = buttons.indexOf(activeBtn);
  const count = buttons.length;
  if (index < 0 || !count) return;

  buttons.forEach(btn => btn.classList.remove("active"));
  activeBtn.classList.add("active");

  slider.style.width = `calc((100% - 8px) / ${count})`;
  slider.style.transform = `translateX(${index * 100}%)`;
}

function launchFireworks(playerIndex) {
  const card = els.cards[playerIndex];
  const colors = ["#FFD740", "#44d17a", "#ffffff", "#ff4d4d", "#2f8cff"];

  for (let i = 0; i < 28; i++) {
    const particle = document.createElement("span");
    particle.className = "fireworkParticle";

    const angle = Math.random() * Math.PI * 2;
    const distance = 55 + Math.random() * 90;

    particle.style.setProperty("--x", `${Math.cos(angle) * distance}px`);
    particle.style.setProperty("--y", `${Math.sin(angle) * distance}px`);
    particle.style.background = colors[Math.floor(Math.random() * colors.length)];

    card.appendChild(particle);

    setTimeout(() => {
      particle.remove();
    }, 900);
  }
}

function launchDeciderFireworks(card) {
  if (!card) return;

  const colors = ["#FFD740", "#44d17a", "#ffffff", "#ff4d4d", "#2f8cff"];

  for (let i = 0; i < 28; i++) {
    const particle = document.createElement("span");
    particle.className = "fireworkParticle";

    const angle = Math.random() * Math.PI * 2;
    const distance = 45 + Math.random() * 80;

    particle.style.setProperty("--x", `${Math.cos(angle) * distance}px`);
    particle.style.setProperty("--y", `${Math.sin(angle) * distance}px`);
    particle.style.background = colors[Math.floor(Math.random() * colors.length)];

    card.appendChild(particle);

    setTimeout(() => particle.remove(), 900);
  }
}

function applyVisit({ playerIndex, visitScore, previousScore, legWon, bust, dartsUsed, doublesAttempted, bullOut = false }) {
  if (TOURNAMENT_MODE && (!canEnterTournamentScore() || playerIndex !== state.currentPlayer || state.players[playerIndex].score !== previousScore)) return;
  const player = state.players[playerIndex];

  const historyItem = {
    playerIndex,
    previousScore,
    previousLastScore: player.lastScore,
    previousTotalScored: player.totalScored,
    previousDartsThrown: player.dartsThrown,
    previousCurrentLegDarts: player.currentLegDarts,
    previousFirstNineScored: player.firstNineScored,
    previousFirstNineDarts: player.firstNineDarts,
    previousCurrentLegFirstNineScored: player.currentLegFirstNineScored,
    previousCurrentLegFirstNineDarts: player.currentLegFirstNineDarts,
    previousHighScore: player.highScore,
    previousCheckoutHits: player.checkoutHits,
    previousCheckoutAttempts: player.checkoutAttempts,
    previousHighestOut: player.highestOut,
    previousOneEightys: player.oneEightys,
    previousBullOuts: player.bullOuts,
    previousLegDarts: [...(player.legDarts || [])],
    previousLegs: player.legs,
    previousOpened: player.opened,
    bust,
    legWon,
    doublesAttempted
  };

  player.lastScore = bust ? "-" : visitScore;
  const previousDartsThrown = player.dartsThrown;

  player.dartsThrown += dartsUsed;
  player.currentLegDarts += dartsUsed;

  if (!bust) {
    const firstNineDartsAvailable = Math.max(0, 9 - (player.currentLegDarts - dartsUsed));
    const firstNineDartsUsed = Math.min(dartsUsed, firstNineDartsAvailable);

    if (firstNineDartsUsed > 0) {
      const firstNineScore =
        firstNineDartsUsed === dartsUsed
          ? visitScore
          : Math.round((visitScore / dartsUsed) * firstNineDartsUsed);

      player.firstNineScored += firstNineScore;
      player.firstNineDarts += firstNineDartsUsed;
      player.currentLegFirstNineScored += firstNineScore;
      player.currentLegFirstNineDarts += firstNineDartsUsed;
    }
  }

  if (!bust) {
    player.highScore = Math.max(player.highScore, visitScore);

    player.totalScored += visitScore;
    player.score -= visitScore;
    if (tournamentMatch && visitScore > 0) player.opened = true;

    if (visitScore === 180) {
      player.oneEightys += 1;
    }
  }

  if (legWon) {
    if (bullOut) {
      player.bullOuts += 1;
    }
    player.legs += 1;
    if (!BOT_MODE || window.ONMMonsterScorer?.tracksCheckouts()) {
      player.checkoutHits += 1;
      player.checkoutAttempts += Math.max(1, doublesAttempted);
    }
    player.highestOut = Math.max(player.highestOut, previousScore);
    player.legDarts.push(player.currentLegDarts);
    state.visitHistory = [];
    state.legJustWon = true;
    launchFireworks(playerIndex);

    updateLegTarget();

    const outcome = tournamentMatch
      ? tournamentMatch.engine.matchOutcome(tournamentMatch.settings, state.players)
      : player.legs >= LEGS_TO_WIN ? playerIndex : null;
    if (outcome !== null) {
      announceLegWon(outcome !== -1, bullOut, BOT_MODE && playerIndex === 0 ? window.ONMMonsterVoice?.calloutCallback() : null);

      state.winnerIndex = outcome;
      els.submit.disabled = true;

      setTimeout(() => {
        if (tournamentMatch) return;
        openMolVictoryScreen(
          MATCH_MODE === "online"
            ? buildMatchStatsData()
            : buildLocalMatchStatsData()
        );
      }, 700);
    } else {
      announceLegWon(false, bullOut, BOT_MODE && playerIndex === 0 ? window.ONMMonsterVoice?.calloutCallback() : null);
      resetLeg();
    }
  } else if ((!BOT_MODE || window.ONMMonsterScorer?.tracksCheckouts()) && doublesAttempted) {
    if (doublesAttempted) {
      player.checkoutAttempts += doublesAttempted;
    }
  }

  if (!tournamentMatch || !legWon) state.visitHistory.push(historyItem);
  els.input.value = "";

  if (!els.submit.disabled) {
    switchPlayer();

    if (!legWon) {
      const nextPlayer = state.players[state.currentPlayer];

      announceDartVisit(bust ? 0 : visitScore, BOT_MODE && playerIndex === 0 ? window.ONMMonsterVoice?.calloutCallback() : null);
      if (!BOT_MODE || state.currentPlayer === 0) announceRequiredScore(nextPlayer.score);

      if (!bust && shouldPlayFinishHim(nextPlayer)) {
        nextPlayer.finishHimPlayed = true;
        playDartCallout("finish-him.mp3");
      }
    }
  }

  if (tournamentMatch && legWon && state.winnerIndex === null) {
    state.currentPlayer = (tournamentMatch.starter + state.players[0].legs + state.players[1].legs) % 2;
  }
  if (BOT_MODE && legWon && state.winnerIndex === null) {
    state.currentPlayer = (state.players[0].legs + state.players[1].legs) % 2;
  }
  render();
  if (BOT_MODE) window.ONMMonsterScorer?.afterVisit({playerIndex, legWon});
  if (tournamentMatch) void syncTournamentScore();
}

function resetLeg() {
  state.players.forEach(player => {
    player.score = STARTING_SCORE;
    if (tournamentMatch) player.opened = false;
    player.lastScore = null;
    player.currentLegDarts = 0;
    player.currentLegFirstNineScored = 0;
    player.currentLegFirstNineDarts = 0;
    player.finishHimPlayed = false;
  });
}

function undoLastVisit() {
  if (BOT_MODE) { window.ONMMonsterScorer?.undo(); return; }
  if (state.legJustWon || (tournamentMatch && (tournamentMatch.session.mode === "shared" || !canEnterTournamentScore()))) {
    els.input.blur();
    return;
  }

  const last = state.visitHistory.pop();
  if (!last) {
    els.input.blur();
    return;
  }

  const player = state.players[last.playerIndex];
  player.score = last.previousScore;
  player.lastScore = last.previousLastScore;
  player.totalScored = last.previousTotalScored;
  player.dartsThrown = last.previousDartsThrown;
  player.currentLegDarts = last.previousCurrentLegDarts;
  player.firstNineScored = last.previousFirstNineScored;
  player.firstNineDarts = last.previousFirstNineDarts;
  player.currentLegFirstNineScored = last.previousCurrentLegFirstNineScored;
  player.currentLegFirstNineDarts = last.previousCurrentLegFirstNineDarts;
  player.highScore = last.previousHighScore;
  player.checkoutHits = last.previousCheckoutHits;
  player.checkoutAttempts = last.previousCheckoutAttempts;
  player.highestOut = last.previousHighestOut;
  player.oneEightys = last.previousOneEightys;
  player.bullOuts = last.previousBullOuts;
  player.legDarts = [...(last.previousLegDarts || [])];
  player.legs = last.previousLegs;
  if (tournamentMatch) player.opened = last.previousOpened;

  state.currentPlayer = last.playerIndex;
  els.submit.disabled = false;
  render();
  if (tournamentMatch) void syncTournamentScore();
}

function closeEditOnlineScore() {
  els.editOnlineScoreOverlay?.classList.add("hidden");
  els.editOnlineScoreOverlay?.setAttribute("aria-hidden", "true");
  if (els.editOnlineScoreMessage) els.editOnlineScoreMessage.textContent = "";
  els.input.blur();
}

function setEditOnlineScoreMessage(message) {
  if (els.editOnlineScoreMessage) {
    els.editOnlineScoreMessage.textContent = message;
  }
}

async function openEditOnlineScore() {
  if (!onlineMatchConnected || !onlineMatchId || !window.ONMLiveDarts) return;

  const { db, ref, get } = window.ONMLiveDarts;
  const matchSnap = await get(ref(db, `onlineMatches/${onlineMatchId}`));

  if (!matchSnap.exists()) {
    showOnlineNotice("This online match could not be found.");
    return;
  }

  const match = matchSnap.val();
  const myKey = getCurrentPlayerKey();
  if (match.status !== "playing" || match.reconnect) return;
  const editableVisit = match.game?.players?.[myKey]?.lastEditableVisit;

  if (!editableVisit) {
    showOnlineNotice("You do not have an editable score yet.");
    return;
  }

  if (editableVisit.legWon) {
    showOnlineNotice("Completed legs cannot be edited here.");
    return;
  }

  if (!editableVisit.editSnapshot) {
    showOnlineNotice("This score was submitted before edit tracking was added.");
    return;
  }

  els.editOnlineScoreInput.value = Number(editableVisit.visitScore || 0);
  setEditOnlineScoreMessage("");
  els.editOnlineScoreOverlay.classList.remove("hidden");
  els.editOnlineScoreOverlay.setAttribute("aria-hidden", "false");
  setTimeout(() => {
    els.editOnlineScoreInput.focus();
    els.editOnlineScoreInput.select();
  }, 0);
}

async function submitEditedOnlineScore() {
  if (!onlineMatchConnected || !onlineMatchId || !window.ONMLiveDarts) return;

  const nextScore = Number(els.editOnlineScoreInput.value);

  if (!Number.isInteger(nextScore) || nextScore < 0 || nextScore > MAX_VISIT) {
    setEditOnlineScoreMessage("Enter a score from 0 to 180.");
    els.editOnlineScoreInput.select();
    return;
  }

  const { db, ref, get, runTransaction } = window.ONMLiveDarts;
  const matchId = onlineMatchId;
  const matchRef = ref(db, `onlineMatches/${matchId}`);
  const matchSnap = await get(matchRef);
  if (onlineMatchId !== matchId) return;

  if (!matchSnap.exists()) {
    closeEditOnlineScore();
    showOnlineNotice("This online match could not be found.");
    return;
  }

  const match = matchSnap.val();
  if (match.status !== "playing" || match.reconnect) {
    closeEditOnlineScore();
    return;
  }
  const myKey = getCurrentPlayerKey();
  const player = match.game?.players?.[myKey];
  const editableVisit = player?.lastEditableVisit;

  if (!editableVisit || !editableVisit.editSnapshot) {
    closeEditOnlineScore();
    showOnlineNotice("That score is no longer available to edit.");
    return;
  }

  if (editableVisit.legWon) {
    closeEditOnlineScore();
    showOnlineNotice("Completed legs cannot be edited here.");
    return;
  }

  const snapshot = editableVisit.editSnapshot;
  const previousScore = Number(editableVisit.previousScore ?? snapshot.score);
  const dartsUsed = Number(editableVisit.dartsUsed || 3);
  const doublesAttempted = Number(editableVisit.doublesAttempted || 0);

  if (!player || !Number.isInteger(previousScore)) {
    closeEditOnlineScore();
    showOnlineNotice("That score could not be edited.");
    return;
  }

  const remaining = previousScore - nextScore;

  if (nextScore > previousScore) {
    setEditOnlineScoreMessage(`${nextScore} is impossible.`);
    els.editOnlineScoreInput.select();
    return;
  }

  if (remaining === 1) {
    setEditOnlineScoreMessage("Leaving 1 is impossible.");
    els.editOnlineScoreInput.select();
    return;
  }

  if (remaining === 0) {
    setEditOnlineScoreMessage("Use the normal checkout flow for leg-winning scores.");
    els.editOnlineScoreInput.select();
    return;
  }

  const currentLegDartsBefore = Number(snapshot.currentLegDarts || 0);
  const { firstNineScore, firstNineDartsUsed } =
    calculateFirstNineImpact(nextScore, dartsUsed, currentLegDartsBefore);

  const editedAt = Date.now();
  const editCalloutId = `${editedAt}-${myKey}-edit-${Math.random().toString(36).slice(2)}`;
  const editedVisit = {
    ...editableVisit,
    visitScore: nextScore,
    firstNineScore,
    firstNineDartsUsed,
    editedAt
  };

  const updates = {
    [`game/players/${myKey}/score`]: remaining,
    [`game/players/${myKey}/lastScore`]: nextScore,
    [`game/players/${myKey}/lastEditableVisit`]: editedVisit,
    [`game/players/${myKey}/dartsThrown`]: Number(snapshot.dartsThrown || 0) + dartsUsed,
    [`game/players/${myKey}/currentLegDarts`]: currentLegDartsBefore + dartsUsed,
    [`game/players/${myKey}/totalScored`]: Number(snapshot.totalScored || 0) + nextScore,
    [`game/players/${myKey}/highScore`]: Math.max(Number(snapshot.highScore || 0), nextScore),
    [`game/players/${myKey}/firstNineScored`]: Number(snapshot.firstNineScored || 0) + firstNineScore,
    [`game/players/${myKey}/firstNineDarts`]: Number(snapshot.firstNineDarts || 0) + firstNineDartsUsed,
    [`game/players/${myKey}/currentLegFirstNineScored`]: Number(snapshot.currentLegFirstNineScored || 0) + firstNineScore,
    [`game/players/${myKey}/currentLegFirstNineDarts`]: Number(snapshot.currentLegFirstNineDarts || 0) + firstNineDartsUsed,
    [`game/players/${myKey}/checkoutAttempts`]: Number(snapshot.checkoutAttempts || 0) + doublesAttempted,
    [`game/players/${myKey}/oneEightys`]: Number(snapshot.oneEightys || 0) + (nextScore === 180 ? 1 : 0),
    [`game/lastCallout/id`]: editCalloutId,
    [`game/lastCallout/type`]: "scoreEdit",
    [`game/lastCallout/byKey`]: myKey,
    [`game/lastCallout/playerName`]: player.name || editableVisit.playerName || "Player",
    [`game/lastCallout/previousVisitScore`]: Number(editableVisit.visitScore || 0),
    [`game/lastCallout/visitScore`]: nextScore,
    [`game/lastCallout/requiredScore`]: remaining,
    [`game/lastCallout/createdAt`]: editedAt,
    [`game/lastCallout/editedAt`]: editedAt
  };

  const result = await runTransaction(matchRef, live => {
    if (live?.status !== "playing" || live.reconnect ||
        live.game?.lastCallout?.id !== match.game?.lastCallout?.id ||
        live.game?.players?.[myKey]?.lastEditableVisit?.id !== editableVisit.id) return;
    applyOnlineMatchUpdates(live, updates);
    return live;
  }, { applyLocally: false });
  if (!result.committed) {
    closeEditOnlineScore();
    void refreshActiveOnlineMatch?.();
    return;
  }
  closeEditOnlineScore();
  els.input.value = "";
}

function formatMatchDate(date) {
  if (!date) return "";

  return date.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function getPlayerStats(player) {
  const legDarts = Object.values(player.legDarts || {});
  const average = player.dartsThrown
    ? ((player.totalScored / player.dartsThrown) * 3).toFixed(2)
    : "0.00";

  const checkoutRate = player.checkoutAttempts
    ? `${((Number(player.checkoutHits || 0) / player.checkoutAttempts) * 100).toFixed(2)}%`
    : "0.00%";

  const firstNineAvg = player.firstNineDarts
    ? ((player.firstNineScored / player.firstNineDarts) * 3).toFixed(2)
    : "0.00";

  return {
    average,
    firstNineAvg,
    checkouts: `${Number(player.checkoutHits || 0)}/${Number(player.checkoutAttempts || 0)}`,
    checkoutRate,
    highestOut: player.highestOut || "-",
    highScore: player.highScore || "-",
    bestLeg: legDarts.length ? `${Math.min(...legDarts)} darts` : "-",
    worstLeg: legDarts.length ? `${Math.max(...legDarts)} darts` : "-",
    oneEightys: player.oneEightys || 0,
    bullOuts: player.bullOuts || 0,
  };
}

async function submitCompetitiveResult() {
  const button = document.getElementById("submitMatchResultBtn");
  if (!button) return;

  button.disabled = true;
  button.innerHTML = `<span class="btnSpinner"></span> Submitting`;

  const saved = await saveFinishedDartMatch();

  if (!saved) {
    button.disabled = false;
    button.textContent = "Submit result";
    showOnlineNotice("Could not submit result. Please try again.");
    return;
  }

  els.statsRows.insertAdjacentHTML("afterend", `
    <div class="resultSubmittedSuccess">
      <div class="linkSuccessIcon">✓</div>
      <div class="linkSuccessTitle">Result submitted</div>
    </div>
  `);

  button.remove();

  setTimeout(() => {
    closeStatsModal();
    newGame();
    els.scorerCard.classList.add("hidden");
    els.setupCard.classList.remove("hidden");
  }, 1200);
}

function openStatsModal(isMatchComplete = false) {
  const p1 = state.players[0];
  const p2 = state.players[1];
  const s1 = getPlayerStats(p1);
  const s2 = getPlayerStats(p2);

  if (isMatchComplete && MATCH_MODE === "online" && window.currentOnlineMatch?.winnerKey) {
    announceMatchResultForMe(window.currentOnlineMatch.winnerKey);
  }

  document.querySelector("#statsOverlay .modalTitle").textContent = isMatchComplete
    ? state.winnerIndex === -1 ? "Match complete - Draw" : `Match complete - ${playerName(state.winnerIndex)} wins`
    : "Match stats";

  els.statsMatchTitle.textContent = getGameTitle();
  els.statsMatchDate.textContent = formatMatchDate(state.matchStartedAt);

  els.statsPlayerOneName.textContent = playerName(0);
  els.statsPlayerTwoName.textContent = playerName(1);
  els.statsPlayerOneLegs.textContent = p1.legs;
  els.statsPlayerTwoLegs.textContent = p2.legs;

  els.statsOverlay.classList.toggle("matchComplete", isMatchComplete);

  els.statsPlayerOneWon.classList.toggle("hidden", !isMatchComplete || state.winnerIndex !== 0);
  els.statsPlayerTwoWon.classList.toggle("hidden", !isMatchComplete || state.winnerIndex !== 1);

  els.closeStatsBtn.classList.toggle("hidden", isMatchComplete);
  els.matchCompleteActions.classList.toggle("hidden", !isMatchComplete);

  if (isMatchComplete) {
    els.matchCompleteActions.innerHTML =
      MATCH_MODE === "online"
        ? `<button id="continueAfterMatchBtn" type="button" class="btn btnPrimary">Continue</button>`
        : STATS_MODE === "competitive"
          ? `<button id="submitMatchResultBtn" type="button" class="btn btnPrimary">Submit result</button>`
          : `
        <button id="rematchBtn" type="button" class="btn btnGhost">Rematch</button>
        <button id="continueAfterMatchBtn" type="button" class="btn btnPrimary">Continue</button>
      `;
    document.getElementById("submitMatchResultBtn")?.addEventListener("click", submitCompetitiveResult);

    document.getElementById("rematchBtn")?.addEventListener("click", () => {
      closeStatsModal();
      newGame();
    });

    document.getElementById("continueAfterMatchBtn")?.addEventListener("click", async () => {
      fullyStopDartAudio();
      closeStatsModal();

      if (MATCH_MODE === "online" && onlineMatchId) {
        exitCompletedOnlineMatch();
      } else {
        newGame();
        els.scorerCard.classList.add("hidden");
        els.setupCard.classList.remove("hidden");
      }

      if (window.innerWidth < 500) {
        exitScorerFullscreen();
      }
    });
  }

  const rows = [
    ["3-dart avg.", s1.average, s2.average],
    ["First 9 avg.", s1.firstNineAvg, s2.firstNineAvg],
    ["Checkouts", s1.checkouts, s2.checkouts],
    ["Checkout rate", s1.checkoutRate, s2.checkoutRate],
    ["Highest out", s1.highestOut, s2.highestOut],
    ["High score", s1.highScore, s2.highScore],
    ["Best leg", s1.bestLeg, s2.bestLeg],
    ["Worst leg", s1.worstLeg, s2.worstLeg],
    ["180s", s1.oneEightys, s2.oneEightys],
    ["Bull-outs", s1.bullOuts, s2.bullOuts]
  ];

  els.statsRows.innerHTML = rows.map(([label, left, right]) => `
    <div class="statRow">
      <div class="statValue">${left}</div>
      <div class="statLabelWrap">
        <div class="statLabel">${label}</div>
      </div>
      <div class="statValue">${right}</div>
    </div>
  `).join("");

  els.statsOverlay.classList.remove("hidden");
  els.statsOverlay.setAttribute("aria-hidden", "false");
}

function closeStatsModal() {
  els.statsOverlay.classList.add("hidden");
  els.statsOverlay.setAttribute("aria-hidden", "true");
}

function newGame() {
  matchSaved = false;
  onlineDeciderOpened = false;
  state.currentPlayer = 0;
  state.visitHistory = [];
  state.legJustWon = false;
  state.players.forEach(player => {
    player.score = STARTING_SCORE;
    player.legs = 0;
    player.totalScored = 0;
    player.dartsThrown = 0;
    player.lastScore = null;
    player.checkoutHits = 0;
    player.checkoutAttempts = 0;
    player.highestOut = 0;
    player.highScore = 0;
    player.legDarts = [];
    player.currentLegDarts = 0;
    player.oneEightys = 0;
    player.bullOuts = 0;
    player.firstNineScored = 0;
    player.firstNineDarts = 0;
    player.currentLegFirstNineScored = 0;
    player.currentLegFirstNineDarts = 0;
    player.finishHimPlayed = false;
  });

  els.submit.disabled = false;
  els.input.value = "";
  render();
}

let matchSaved = false;

async function postDartMatch(payload) {
  // Bot results belong to ladder progress only, never the league's detailed match history.
  if (BOT_MODE && payload?.action === "saveDartMatch") {
    return { success: false, error: "Bot games save only their ladder result." };
  }
  if (!window.ONMFirebase?.post) {
    return { success: false, error: "Firebase is not ready." };
  }
  return window.ONMFirebase.post(payload);
}

function cleanStatNumber(value) {
  if (value === "-" || value === undefined || value === null) return "";
  return String(value).replace(" darts", "").replace("%", "");
}

function buildDartMatchPayload() {
  const p1 = state.players[0];
  const p2 = state.players[1];

  const s1 = getPlayerStats(p1);
  const s2 = getPlayerStats(p2);

  const savedUser = localStorage.getItem("onmUser");
  const user = savedUser ? JSON.parse(savedUser) : null;

  return {
    matchId: `DART-${Date.now()}`,
    dateTime: state.matchStartedAt ? state.matchStartedAt.toISOString() : new Date().toISOString(),
    startScore: STARTING_SCORE,
    gameType: GAME_TYPE,
    legsCount: Number(els.legsCount.textContent),
    legsToWin: LEGS_TO_WIN,
    inMode: IN_MODE,
    matchMode: MATCH_MODE,

    playerOneName: playerName(0),
    playerOneId: window.currentOnlineMatch?.hostPlayerKey || user?.linkedPlayerKey || user?.userId || "",
    playerOneLegs: p1.legs,
    playerOneWon: state.winnerIndex === 0,
    playerOne3DartAvg: s1.average,
    playerOneFirst9Avg: s1.firstNineAvg,
    playerOneDartsThrown: p1.dartsThrown,
    playerOneTotalScored: p1.totalScored,
    playerOneCheckoutsHit: p1.checkoutHits,
    playerOneCheckoutAttempts: p1.checkoutAttempts,
    playerOneCheckoutRate: cleanStatNumber(s1.checkoutRate),
    playerOneHighestOut: cleanStatNumber(s1.highestOut),
    playerOneHighScore: cleanStatNumber(s1.highScore),
    playerOneBestLeg: cleanStatNumber(s1.bestLeg),
    playerOneWorstLeg: cleanStatNumber(s1.worstLeg),
    playerOne180s: p1.oneEightys || 0,
    playerOneBullOuts: p1.bullOuts || 0,

    playerTwoName: playerName(1),
    playerTwoId: window.currentOnlineMatch?.guestPlayerKey || "",
    playerTwoLegs: p2.legs,
    playerTwoWon: state.winnerIndex === 1,
    playerTwo3DartAvg: s2.average,
    playerTwoFirst9Avg: s2.firstNineAvg,
    playerTwoDartsThrown: p2.dartsThrown,
    playerTwoTotalScored: p2.totalScored,
    playerTwoCheckoutsHit: p2.checkoutHits,
    playerTwoCheckoutAttempts: p2.checkoutAttempts,
    playerTwoCheckoutRate: cleanStatNumber(s2.checkoutRate),
    playerTwoHighestOut: cleanStatNumber(s2.highestOut),
    playerTwoHighScore: cleanStatNumber(s2.highScore),
    playerTwoBestLeg: cleanStatNumber(s2.bestLeg),
    playerTwoWorstLeg: cleanStatNumber(s2.worstLeg),
    playerTwo180s: p2.oneEightys || 0,
    playerTwoBullOuts: p2.bullOuts || 0
  };
}

async function saveFinishedDartMatch() {
  if (BOT_MODE) return true;
  if (MATCH_MODE !== "online") return true;
  if (matchSaved) return true;
  if (state.winnerIndex === null) return false;

  try {
    const result = await postDartMatch({
      action: "saveDartMatch",
      match: buildDartMatchPayload()
    });

    if (!result.success) {
      console.warn("Could not save dart match:", result.error);
      return false;
    }

    matchSaved = true;
    return true;
  } catch (err) {
    console.warn("Could not connect to save dart match:", err);
    return false;
  }
}

els.checkoutOverlay.addEventListener("click", event => {
  if (event.target !== els.checkoutOverlay) return;
  if (BOT_MODE && window.ONMMonsterScorer?.cancelCheckout()) return;

  closeCheckoutPrompt();
  resetCheckoutPhotoDraft();
  els.input.value = "";
  els.input.blur();
  syncCheckoutPhotoButton();
});

els.confirmCheckoutPromptBtn.addEventListener("click", async () => {
  if (!pendingCheckoutPrompt) return;
  if (isVersusScorer() && (!pendingCheckoutPrompt.online || !canUseVersusKeypad())) {
    closeCheckoutPrompt();
    return;
  }
  if (BOT_MODE) { window.ONMMonsterScorer?.confirmCheckout(); return; }

  const doublesAttempted = pendingCheckoutPrompt.doubleOptions
    ? getSelectedPromptValue(els.doublePromptOptions)
    : pendingCheckoutPrompt.openingCheckout ? 1 : 0;

  const dartsUsed = pendingCheckoutPrompt.checkoutOptions
    ? getSelectedPromptValue(els.checkoutPromptOptions)
    : 3;

  const bullOutSelected = document.querySelector("#bullOutPromptOptions button.selected");
  const bullOut = bullOutSelected
    ? bullOutSelected.dataset.value === "Yes"
    : Boolean(pendingCheckoutPrompt.forcedBullOut);

  const promptData = pendingCheckoutPrompt;
  const checkoutPhoto =
    promptData.online && promptData.legWon
      ? getCheckoutPhotoDraft(promptData.visitScore, promptData.previousScore)
      : null;
  closeCheckoutPrompt();

  if (promptData.online) {
    const { db, ref, get } = window.ONMLiveDarts;
    try {
      const match = (await get(ref(db, `onlineMatches/${onlineMatchId}`))).val();
      const myKey = getCurrentPlayerKey();
      if (!canSubmitOnlineVisit(match, myKey, onlineMatchNow()) ||
          match.game?.players?.[myKey]?.score !== promptData.previousScore) {
        void refreshActiveOnlineMatch?.();
        showOnlineNotice("The match changed before the checkout could be submitted.");
        return;
      }
      await applyOnlineVisit({
        match,
        myKey,
        visitScore: promptData.visitScore,
        previousScore: promptData.previousScore,
        legWon: promptData.legWon,
        dartsUsed,
        doublesAttempted,
        bullOut,
        checkoutPhoto
      });

      resetCheckoutPhotoDraft();
    } catch (err) {
      console.error("Could not submit online checkout:", err);
      showOnlineNotice("Could not submit that checkout. Please try again.");
    }

    return;
  }

  applyVisit({
    playerIndex: promptData.playerIndex,
    visitScore: promptData.visitScore,
    previousScore: promptData.previousScore,
    legWon: promptData.legWon,
    bust: promptData.bust,
    dartsUsed,
    doublesAttempted,
    bullOut
  });
});

els.markReadyBtn?.addEventListener("click", async () => {
  prepareVersusCalloutAudio();

  if (window.innerWidth < 500) {
    enterScorerFullscreen();
    document.documentElement.requestFullscreen?.().catch(() => { });
  }

  if (!onlineMatchId) return;

  const { db, ref, update, get } = window.ONMLiveDarts;

  const matchSnap = await get(ref(db, `onlineMatches/${onlineMatchId}`));
  if (!matchSnap.exists()) return;

  const match = matchSnap.val();

  const myKey =
    onlineRole === "host"
      ? match.hostPlayerKey
      : match.guestPlayerKey;

  await update(ref(db, `onlineMatches/${onlineMatchId}/ready`), {
    [myKey]: true
  });
});

els.leaveReadyLobbyBtn?.addEventListener("click", () => {
  fullyStopDartAudio();
  leaveOnlineMatch("cancelled");
  els.competitiveReadyOverlay?.classList.add("hidden");
});

els.cancelReadyLobbyBtn?.addEventListener("click", () => {
  fullyStopDartAudio();
  leaveOnlineMatch("cancelled");
  els.competitiveReadyOverlay?.classList.add("hidden");
});

els.customScoreOverlay.addEventListener("click", (e) => {
  if (e.target !== els.customScoreOverlay) return;

  els.customScoreOverlay.classList.add("hidden");
  els.customScoreOverlay.setAttribute("aria-hidden", "true");
});

els.submit.addEventListener("click", submitScore);

els.checkoutPhotoBtn?.addEventListener("click", () => {
  if (!getCurrentCheckoutPhotoOpportunity()) return;
  els.checkoutPhotoInput?.click();
});

els.checkoutPhotoInput?.addEventListener("change", event => {
  const file = event.target.files?.[0] || null;
  handleCheckoutPhotoFile(file);
});

els.closeCheckoutPhotoBtn?.addEventListener("click", () => closeCheckoutPhotoOverlay());
els.checkoutPhotoOverlay?.addEventListener("click", event => {
  const reaction = event.target.closest("[data-checkout-reaction]")?.dataset.checkoutReaction;
  if (reaction) void sendCheckoutPhotoReaction(reaction);
  else if (event.target === els.checkoutPhotoOverlay) closeCheckoutPhotoOverlay();
});

els.input.addEventListener("keydown", event => {
  if (event.key === "Enter") submitScore();
});

els.input.addEventListener("input", () => {
  if (els.input.value === "") return;

  els.input.value = String(Number(els.input.value));

  if (Number(els.input.value) > MAX_VISIT) {
    els.input.value = String(MAX_VISIT);
  }

  syncCheckoutPhotoButton();
});

els.statsBtn.addEventListener("click", () => {
  openStatsModal(false);
});
els.closeStatsBtn.addEventListener("click", closeStatsModal);

els.setupPlayerOneSlot?.addEventListener("click", () => {
  if (competitiveLobbyMode) return;
  if (!loggedInUser) return;
  openProfilePopup();
});

els.closeProfileBtn?.addEventListener("click", () => {
  els.profileOverlay.classList.add("hidden");
  els.profileOverlay.setAttribute("aria-hidden", "true");
});

els.profileOverlay?.addEventListener("click", event => {
  if (event.target !== els.profileOverlay) return;

  els.profileOverlay.classList.add("hidden");
  els.profileOverlay.setAttribute("aria-hidden", "true");
});

els.statsOverlay.addEventListener("click", event => {
  if (event.target !== els.statsOverlay) return;
  if (state.winnerIndex !== null) return;
  closeStatsModal();
});

document.querySelectorAll("#matchModeSwitch .toggleBtn").forEach(button => {
  button.addEventListener("click", () => {
    const nextMode = button.dataset.matchMode;

    if (onlineInviteAccepted) {
      showSetupMessage("You cannot change Local/Online once an opponent has joined your lobby.");
      return;
    }

    MATCH_MODE = nextMode;

    // Online always stores stats/rating. Local never does.
    STATS_MODE = MATCH_MODE === "online" ? "competitive" : "casual";
    window.STATS_MODE = STATS_MODE;

    setTogglePosition(els.matchModeSwitch, button);
    updateSetupPlayerMode();
  });
});

els.keypad.addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button) return;
  if (BOT_MODE && button.dataset.action === "undo") { undoLastVisit(); return; }
  if (BOT_MODE && (state.currentPlayer !== 0 || state.winnerIndex !== null || !window.ONMMonsterScorer?.canPlay())) return;
  if (isVersusScorer() && !canUseVersusKeypad()) return;

  if (button.dataset.key) {
    const nextValue = `${els.input.value}${button.dataset.key}`;
    const cleanedValue = String(Number(nextValue));

    if (Number(cleanedValue) <= MAX_VISIT) {
      els.input.value = cleanedValue;
    }
  }

  if (button.dataset.action === "clear") {
    els.input.value = els.input.value.slice(0, -1);
  }

  if (button.dataset.action === "undo") {
    if (MATCH_MODE === "online" && onlineMatchId) {
      openEditOnlineScore();
    } else {
      undoLastVisit();
    }
    return;
  }

  syncCheckoutPhotoButton();
  els.input.blur();
});

els.onlineTurnOverlay?.addEventListener("click", event => {
  const button = event.target.closest("[data-action='edit-online-score']");
  if (!button) return;

  event.preventDefault();
  openEditOnlineScore();
});

els.editOnlineScoreOverlay?.addEventListener("click", event => {
  if (event.target === els.editOnlineScoreOverlay) {
    closeEditOnlineScore();
  }
});

els.closeEditOnlineScoreBtn?.addEventListener("click", closeEditOnlineScore);
els.submitEditOnlineScoreBtn?.addEventListener("click", submitEditedOnlineScore);
els.editOnlineScoreInput?.addEventListener("keydown", event => {
  if (event.key === "Enter") {
    event.preventDefault();
    submitEditedOnlineScore();
  }
});

if (els.newGame) {
  els.newGame.addEventListener("click", newGame);
}

let wakeLock = null;
let wakeLockRequest = null;
let wakeLockWatchdog = null;

function stopWakeLockWatchdog() {
  if (wakeLockWatchdog !== null) clearInterval(wakeLockWatchdog);
  wakeLockWatchdog = null;
}

async function requestWakeLock() {
  if (document.visibilityState !== "visible" || !document.body.classList.contains("scorer-fullscreen")) { stopWakeLockWatchdog(); return; }
  if (!("wakeLock" in navigator)) {
    return;
  }
  if (wakeLockWatchdog === null) wakeLockWatchdog = setInterval(() => { requestWakeLock(); },10000);
  if (wakeLock && !wakeLock.released) return;
  if (wakeLockRequest) return wakeLockRequest;
  wakeLockRequest = (async () => {
    try {
      if ("wakeLock" in navigator) {
        const lock = await navigator.wakeLock.request("screen");
        if (document.visibilityState !== "visible" || !document.body.classList.contains("scorer-fullscreen")) { await lock.release(); return; }
        wakeLock = lock;
        lock.addEventListener("release", () => {
          if (wakeLock === lock) wakeLock = null;
          if (document.visibilityState === "visible" && document.body.classList.contains("scorer-fullscreen")) {
            setTimeout(requestWakeLock,1000);
          }
        });
      }
    } catch (err) {
      console.warn("Wake lock failed:", err);
    }
  })();
  try { await wakeLockRequest; } finally { wakeLockRequest = null; }
}

async function releaseWakeLock() {
  stopWakeLockWatchdog();
  try {
    if (wakeLock) {
      await wakeLock.release();
      wakeLock = null;
    }
  } catch (err) {
    console.warn("Wake lock release failed:", err);
  }
}

document.addEventListener("visibilitychange", () => {
  if (
    document.visibilityState === "visible" &&
    document.body.classList.contains("scorer-fullscreen")
  ) {
    requestWakeLock();
  } else stopWakeLockWatchdog();
});

// Retry after a user gesture if the browser declined the initial automatic request.
document.addEventListener("pointerdown", () => { requestWakeLock(); }, {passive:true});
window.addEventListener("pageshow", () => { requestWakeLock(); });
window.addEventListener("focus", () => { requestWakeLock(); });
document.addEventListener("fullscreenchange", () => { requestWakeLock(); });
document.addEventListener("keydown", () => { requestWakeLock(); });
window.addEventListener("pagehide", () => { releaseWakeLock(); });

function enterScorerFullscreen() {
  document.body.classList.add("scorer-fullscreen");

  if (els.fullscreenBtn) {
    els.fullscreenBtn.textContent = "⛶";
  }

  els.input.blur();
  requestWakeLock();
}

function exitScorerFullscreen() {
  document.body.classList.remove("scorer-fullscreen");

  if (els.fullscreenBtn) {
    els.fullscreenBtn.textContent = "⛶";
  }

  releaseWakeLock();
}

function openProfilePopup() {
  const savedUser = localStorage.getItem("onmUser");
  const user = savedUser ? JSON.parse(savedUser) : loggedInUser;

  if (!user) return;

  const overlay = document.getElementById("profileOverlay");
  const body = document.getElementById("profileModalContent");

  if (!overlay || !body) {
    console.warn("Missing profileOverlay or profileBody");
    return;
  }

  body.innerHTML = `
    <div class="profileTabs">
      <button type="button" class="profileTab active" data-tab="info">Info</button>
      <button type="button" class="profileTab" data-tab="details">Details</button>
      <button type="button" class="profileTab" data-tab="stats">Stats</button>
    </div>

    <div id="profileTabContent"></div>

    <button type="button" class="btn btnGhost" id="profileLogoutBtn">Log out</button>
  `;

  overlay.classList.remove("hidden");
  overlay.setAttribute("aria-hidden", "false");

  renderProfileInfoTab(user);

  document.querySelectorAll(".profileTab").forEach(button => {
    button.addEventListener("click", async () => {
      document.querySelectorAll(".profileTab").forEach(btn => btn.classList.remove("active"));
      button.classList.add("active");

      if (button.dataset.tab === "info") {
        renderProfileInfoTab(user);
      }

      if (button.dataset.tab === "details") {
        renderProfileDetailsTab(user);
      }

      if (button.dataset.tab === "stats") {
        await loadProfileStats();
      }
    });
  });

  document.getElementById("profileLogoutBtn")?.addEventListener("click", () => {
    localStorage.removeItem("onmUser");
    window.location.href = "auth.html";
  });
}

function renderProfileInfoTab(user) {
  const content = document.getElementById("profileTabContent");
  if (!content) return;

  content.innerHTML = `
    <div class="profileInfo">
      <img class="profilePhoto" src="${getPlayerPhoto(user)}" alt="${getLoggedInFullName(user)}">

      <p><strong>Name:</strong> ${getLoggedInFullName(user)}</p>
      <p><strong>Email:</strong> ${user.email || ""}</p>
      <p><strong>Team:</strong> ${user.team || ""}</p>
      <p><strong>Nationality:</strong> ${user.nationality || ""}</p>
    </div>
  `;
}

function renderProfileDetailsTab(user) {
  const content = document.getElementById("profileTabContent");
  if (!content) return;

  content.innerHTML = `
    <div class="profileInfo">
      <p><strong>Nickname:</strong> ${user.nickname || ""}</p>
      <p><strong>Bio:</strong> ${user.bio || ""}</p>
      <p><strong>Walkout song:</strong> ${user.walkoutSong || ""}</p>
      <p><strong>Linked player:</strong> ${user.linkedPlayerName || ""}</p>
    </div>
  `;
}

function renderProfileStatsTab(stats) {
  const content = document.getElementById("profileTabContent");
  if (!content) return;

  content.innerHTML = `
    <div class="profileInfo">
      <p><strong>Games:</strong> ${stats.gamesPlayed || 0}</p>
      <p><strong>Wins:</strong> ${stats.wins || 0}</p>
      <p><strong>Losses:</strong> ${stats.losses || 0}</p>
      <p><strong>Average:</strong> ${stats.average || ""}</p>
      <p><strong>180s:</strong> ${stats.oneEightys || 0}</p>
      <p><strong>High score:</strong> ${stats.highScore || ""}</p>
      <p><strong>Highest out:</strong> ${stats.highestOut || ""}</p>
    </div>
  `;
}

async function loadProfileStats() {
  const user = window.ONMSession?.getUser?.() || loggedInUser;
  if (!user) return;

  const playerName =
    user.linkedPlayerName ||
    getLoggedInFullName(user);

  const playerKey =
    user.linkedPlayerKey ||
    getLeagueUserKey(user);

  const result = await postDartMatch({
    action: "getUserStats",
    linkedPlayerName: playerName,
    linkedPlayerKey: playerKey
  });

  if (!result.success) return;
  renderProfileStatsTab(result.stats);
}

function renderSetupPlayers() {
  const p1Name = els.guestPlayerOneName?.value?.trim() || "";
  const p2Name = els.guestPlayerTwoName?.value?.trim() || "";

  els.setupPlayerOneName.value = p1Name || "Player 1";
  els.setupPlayerTwoName.value = p2Name || "Player 2";
}

function leaderboardFlag(nationality) {
  return countryToFlag(nationality || "");
}

const nationalityFlagCodes = new Map(Object.entries({
  "afghanistan": "AF",
  "albania": "AL",
  "algeria": "DZ",
  "andorra": "AD",
  "angola": "AO",
  "antigua and barbuda": "AG",
  "argentina": "AR",
  "armenia": "AM",
  "australia": "AU",
  "austria": "AT",
  "azerbaijan": "AZ",
  "bahamas": "BS",
  "bahrain": "BH",
  "bangladesh": "BD",
  "barbados": "BB",
  "belarus": "BY",
  "belgium": "BE",
  "belize": "BZ",
  "benin": "DY",
  "bhutan": "BT",
  "bolivia": "BO",
  "bosnia and herzegovina": "BA",
  "botswana": "BW",
  "brazil": "BR",
  "brunei": "BN",
  "bulgaria": "BG",
  "burkina faso": "HV",
  "burundi": "BI",
  "cabo verde": "CV",
  "cambodia": "KH",
  "cameroon": "CM",
  "canada": "CA",
  "central african republic": "CF",
  "chad": "TD",
  "chile": "CL",
  "china": "CN",
  "colombia": "CO",
  "comoros": "KM",
  "congo": "CG",
  "costa rica": "CR",
  "croatia": "HR",
  "cuba": "CU",
  "cyprus": "CY",
  "czechia": "CZ",
  "denmark": "DK",
  "djibouti": "DJ",
  "dominica": "DM",
  "dominican republic": "DO",
  "dr congo": "CD",
  "ecuador": "EC",
  "egypt": "EG",
  "el salvador": "SV",
  "england": "gbeng",
  "equatorial guinea": "GQ",
  "eritrea": "ER",
  "estonia": "EE",
  "eswatini": "SZ",
  "ethiopia": "ET",
  "fiji": "FJ",
  "finland": "FI",
  "france": "FX",
  "gabon": "GA",
  "gambia": "GM",
  "georgia": "GE",
  "germany": "DE",
  "ghana": "GH",
  "greece": "GR",
  "grenada": "GD",
  "guatemala": "GT",
  "guinea": "GN",
  "guinea-bissau": "GW",
  "guyana": "GY",
  "haiti": "HT",
  "honduras": "HN",
  "hungary": "HU",
  "iceland": "IS",
  "india": "IN",
  "indonesia": "ID",
  "iran": "IR",
  "iraq": "IQ",
  "ireland": "IE",
  "israel": "IL",
  "italy": "IT",
  "ivory coast": "CI",
  "jamaica": "JM",
  "japan": "JP",
  "jordan": "JO",
  "kazakhstan": "KZ",
  "kenya": "KE",
  "kiribati": "KI",
  "kosovo": "XK",
  "kuwait": "KW",
  "kyrgyzstan": "KG",
  "laos": "LA",
  "latvia": "LV",
  "lebanon": "LB",
  "lesotho": "LS",
  "liberia": "LR",
  "libya": "LY",
  "liechtenstein": "LI",
  "lithuania": "LT",
  "luxembourg": "LU",
  "madagascar": "MG",
  "malawi": "MW",
  "malaysia": "MY",
  "maldives": "MV",
  "mali": "ML",
  "malta": "MT",
  "marshall islands": "MH",
  "mauritania": "MR",
  "mauritius": "MU",
  "mexico": "MX",
  "micronesia": "FM",
  "moldova": "MD",
  "monaco": "MC",
  "mongolia": "MN",
  "montenegro": "ME",
  "morocco": "MA",
  "mozambique": "MZ",
  "myanmar": "MM",
  "namibia": "NA",
  "nauru": "NR",
  "nepal": "NP",
  "netherlands": "NL",
  "new zealand": "NZ",
  "nicaragua": "NI",
  "niger": "NE",
  "nigeria": "NG",
  "north korea": "KP",
  "north macedonia": "MK",
  "northern ireland": "GB",
  "norway": "NO",
  "oman": "OM",
  "pakistan": "PK",
  "palau": "PW",
  "palestine": "PS",
  "panama": "PA",
  "papua new guinea": "PG",
  "paraguay": "PY",
  "peru": "PE",
  "philippines": "PH",
  "poland": "PL",
  "portugal": "PT",
  "qatar": "QA",
  "romania": "RO",
  "russia": "SU",
  "rwanda": "RW",
  "saint kitts and nevis": "KN",
  "saint lucia": "LC",
  "saint vincent and the grenadines": "VC",
  "samoa": "WS",
  "san marino": "SM",
  "sao tome and principe": "ST",
  "saudi arabia": "SA",
  "scotland": "gbsct",
  "senegal": "SN",
  "serbia": "YU",
  "seychelles": "SC",
  "sierra leone": "SL",
  "singapore": "SG",
  "slovakia": "SK",
  "slovenia": "SI",
  "solomon islands": "SB",
  "somalia": "SO",
  "south africa": "ZA",
  "south korea": "KR",
  "south sudan": "SS",
  "spain": "ES",
  "sri lanka": "LK",
  "sudan": "SD",
  "suriname": "SR",
  "sweden": "SE",
  "switzerland": "CH",
  "syria": "SY",
  "taiwan": "TW",
  "tajikistan": "TJ",
  "tanzania": "TZ",
  "thailand": "TH",
  "timor-leste": "TP",
  "togo": "TG",
  "tonga": "TO",
  "trinidad and tobago": "TT",
  "tunisia": "TN",
  "turkey": "TR",
  "turkmenistan": "TM",
  "tuvalu": "TV",
  "uganda": "UG",
  "ukraine": "UA",
  "united arab emirates": "AE",
  "united states": "US",
  "uruguay": "UY",
  "uzbekistan": "UZ",
  "vanuatu": "VU",
  "vatican city": "VA",
  "venezuela": "VE",
  "vietnam": "VN",
  "wales": "gbwls",
  "yemen": "YE",
  "zambia": "ZM",
  "zimbabwe": "ZW",
  "united kingdom": "GB",
  "british": "GB",
  "great britain": "GB",
  "britain": "GB",
  "uk": "GB",
  "u.k.": "GB",
  "usa": "US",
  "czech republic": "CZ",
  "american": "US",
  "irish": "IE",
  "polish": "PL",
  "australian": "AU",
  "french": "FR",
  "german": "DE",
  "northern irish": "GB",
  "canadian": "CA",
  "english": "gbeng",
  "scottish": "gbsct",
  "welsh": "gbwls"
}));

function countryToFlag(country) {
  const value = String(country || "").trim().toLowerCase().replace(/\s+/g, " ");
  const code = nationalityFlagCodes.get(value) || (/^[a-z]{2}$/.test(value) ? (value === "uk" ? "GB" : value.toUpperCase()) : "");
  if (code.length === 2) return String.fromCodePoint(...Array.from(code, letter => 0x1f1e6 + letter.charCodeAt(0) - 65));
  if (code) return String.fromCodePoint(0x1f3f4, ...Array.from(code, letter => 0xe0000 + letter.charCodeAt(0)), 0xe007f);
  return "";
}

function preloadImage(src) {
  if (!src) return;
  const img = new Image();
  img.src = src;
}

function getPlayerFlag(userOrPlayer) {
  return (
    userOrPlayer?.flag ||
    userOrPlayer?.countryFlag ||
    countryToFlag(userOrPlayer?.nationality || userOrPlayer?.country)
  );
}

function getPlayerPhoto(userOrPlayer) {
  return getPlayerPhotoField(userOrPlayer) || "graphics/logoWoText.png";
}

function renderKnownPlayerCard({ side, name, flag, photo }) {
  const slot = side === 1 ? els.setupPlayerOneSlot : els.setupPlayerTwoSlot;

  if (!slot) {
    console.warn("[SETUP DEBUG] Missing setup player slot", {
      side,
      setupPlayerOneSlot: els.setupPlayerOneSlot,
      setupPlayerTwoSlot: els.setupPlayerTwoSlot
    });
    return;
  }

  const imageSrc = photo || "graphics/logoWoText.png";
  const flagText = flag || "🌍";

  slot.className = `setupPlayerSlot selectedPlayerSlot playerSide${side}`;

  slot.innerHTML = side === 1
    ? `
      <span class="setupPlayerFlag">${flagText}</span>
      <strong class="setupSelectedName">${name || "Player"}</strong>
      <img class="setupSelectedPhoto" src="${imageSrc}" alt="${name || "Player"}">
    `
    : `
      <img class="setupSelectedPhoto" src="${imageSrc}" alt="${name || "Player"}">
      <strong class="setupSelectedName">${name || "Player"}</strong>
      <span class="setupPlayerFlag">${flagText}</span>
    `;
}

function renderInputPlayerSlot(side, value = "") {
  const slot = side === 1 ? els.setupPlayerOneSlot : els.setupPlayerTwoSlot;
  const inputId = side === 1 ? "guestPlayerOneName" : "guestPlayerTwoName";

  slot.className = "setupPlayerSlot inputPlayerSlot";
  slot.innerHTML = `
    <input id="${inputId}" type="text" placeholder="Enter name" value="${value}">
  `;

  els.guestPlayerOneName = document.getElementById("guestPlayerOneName");
  els.guestPlayerTwoName = document.getElementById("guestPlayerTwoName");

  els.guestPlayerOneName?.addEventListener("input", renderSetupPlayers);
  els.guestPlayerTwoName?.addEventListener("input", renderSetupPlayers);
}

function renderInvitePlayerSlot() {
  els.setupPlayerTwoSlot.className = "setupPlayerSlot invitePlayerSlot playerSide2";
  els.setupPlayerTwoSlot.innerHTML = `
    <button id="inviteOpponentSetupBtn" type="button" class="inviteOpponentSetupBtn">
      Invite +
    </button>
  `;

  els.guestPlayerTwoName = null;
  els.inviteOpponentSetupBtn = document.getElementById("inviteOpponentSetupBtn");

  els.inviteOpponentSetupBtn?.addEventListener("click", () => {
    els.setupPlayerErrorMsg?.classList.add("hidden");
    openOpponentModal();
  });
}

function pickField(obj, keys) {
  for (const key of keys) {
    if (obj?.[key] !== undefined && obj?.[key] !== null && String(obj[key]).trim()) {
      return String(obj[key]).trim();
    }
  }
  return "";
}

function getPlayerNationality(player) {
  return pickField(player, ["nationality", "Nationality"]);
}

function normalisePhotoUrl(url) {
  const value = String(url || "").trim();
  if (!value) return "";

  const match = value.match(/\/file\/d\/([^/]+)/);
  if (match?.[1]) {
    return `https://drive.google.com/thumbnail?id=${match[1]}&sz=w300`;
  }

  return value;
}

function getPlayerPhotoField(player) {
  return normalisePhotoUrl(
    pickField(player, [
      "photo",
      "photoUrl",
      "PhotoUrl",
      "photoURL",
      "imageUrl",
      "Photo",
      "Photo URL"
    ])
  );
}

function renderSetupPlayerCards() {
  const isOnline = MATCH_MODE === "online";
  const isLoggedIn = Boolean(loggedInUser);
  const match = window.currentOnlineMatch;

  if (!isLoggedIn) {
    renderInputPlayerSlot(1, els.setupPlayerOneName.value === "Player 1" ? "" : els.setupPlayerOneName.value);
    renderInputPlayerSlot(2, els.setupPlayerTwoName.value === "Player 2" ? "" : els.setupPlayerTwoName.value);
    els.removeSetupPlayerOneBtn?.classList.add("hidden");
    els.removeSetupPlayerTwoBtn?.classList.add("hidden");
    return;
  }

  if (isOnline && match) {
    console.log("[RENDER ONLINE PLAYER CARDS MATCH]", {
      hostName: match.hostName,
      hostPhoto: match.hostPhoto,
      hostNationality: match.hostNationality,
      guestName: match.guestName,
      guestPhoto: match.guestPhoto,
      guestNationality: match.guestNationality,
      fullMatch: match
    });
    MATCH_MODE = "online";

    renderKnownPlayerCard({
      side: 1,
      name: match.hostName || "Player 1",
      flag: countryToFlag(match.hostNationality),
      photo: match.hostPhoto || "graphics/logoWoText.png"
    });

    renderKnownPlayerCard({
      side: 2,
      name: match.guestName || "Player 2",
      flag: countryToFlag(match.guestNationality),
      photo: match.guestPhoto || "graphics/logoWoText.png"
    });

    els.removeSetupPlayerOneBtn?.classList.add("hidden");
    els.removeSetupPlayerTwoBtn?.classList.remove("hidden");
    return;
  }

  renderKnownPlayerCard({
    side: 1,
    name: getLoggedInFullName(loggedInUser),
    flag: getPlayerFlag(loggedInUser),
    photo: getPlayerPhoto(loggedInUser)
  });

  els.removeSetupPlayerOneBtn?.classList.toggle("hidden", isOnline);

  if (isOnline) {
    renderInvitePlayerSlot();
    els.removeSetupPlayerTwoBtn?.classList.add("hidden");
    return;
  }

  renderInputPlayerSlot(2, els.guestPlayerTwoName?.value || "");
  els.removeSetupPlayerTwoBtn?.classList.remove("hidden");
}

els.removeSetupPlayerOneBtn?.addEventListener("click", () => {
  if (MATCH_MODE === "online") return;

  els.setupPlayerOneName.value = "Player 1";
  renderSetupPlayerCards();
});

els.removeSetupPlayerTwoBtn?.addEventListener("click", () => {
  if (MATCH_MODE === "online" && onlineMatchId) {
    leaveOnlineMatch("cancelled");
    return;
  }

  els.setupPlayerTwoName.value = "Player 2";
  renderSetupPlayerCards();
});

function toggleScorerFullscreen() {
  unlockDartAudio();

  if (document.body.classList.contains("scorer-fullscreen")) {
    exitScorerFullscreen();
  } else {
    enterScorerFullscreen();
  }
}

els.fullscreenBtn?.addEventListener("click", toggleScorerFullscreen);

async function initDartScorerAuth() {
  if (TOURNAMENT_MODE) return;
  if (BOT_MODE) {
    try {
      loggedInUser = await window.ONMSession?.init?.();
      if (loggedInUser) listenForDartInvites();
    } catch (err) {
      console.warn("Could not start the Versus invite listener in Monster Bot:", err);
    }
    return;
  }
  console.log("[DART DEBUG] initDartScorerAuth started");
  console.log("[DART DEBUG] PAGE_MODE:", PAGE_MODE);
  console.log("[DART DEBUG] ONMLiveDarts available:", !!window.ONMLiveDarts);
  console.log("[DART DEBUG] ONMSession available:", !!window.ONMSession);

  initialisePageModeView();

  let user = null;

  if (window.ONMSession?.init) {
    user = await window.ONMSession.init();
  } else {
    const savedUser = localStorage.getItem("onmUser");
    user = savedUser ? JSON.parse(savedUser) : null;
  }

  console.log("[DART DEBUG] session user:", user);

  if (!user) {
    loggedInUser = null;

    if (PAGE_MODE === "league") {
      MATCH_MODE = "online";
      STATS_MODE = "competitive";
      window.STATS_MODE = STATS_MODE;

      els.setupCard?.classList.add("hidden");
      els.scorerCard?.classList.add("hidden");
      els.startDeciderScreen?.classList.add("hidden");
      document.getElementById("leaderboardView")?.classList.remove("hidden");

      loadLeaderboard();
    } else {
      MATCH_MODE = "local";
      STATS_MODE = "casual";
      window.STATS_MODE = STATS_MODE;

      els.setupCard?.classList.remove("hidden");
      document.getElementById("leaderboardView")?.classList.add("hidden");

      try {
        updateSetupPlayerMode();
      } catch (err) {
        console.error("[DART DEBUG] updateSetupPlayerMode failed:", err);
      }
    }

    return;
  }

  loggedInUser = user;


  const myKey = getCurrentPlayerKey();

  console.log("[DART DEBUG] setting presence for:", myKey);

  window.ONMLiveDarts?.setPlayerPresence?.({
    ...user,
    versusAccount: PAGE_MODE === "league",
    linkedPlayerKey: myKey,
    playerKey: myKey,
    fullName: getLoggedInFullName(user),
    playerName: getLoggedInFullName(user)
  });

  console.log("[DART DEBUG] starting invite listener now");
  listenForDartInvites();

  try {
    updateSetupPlayerMode();
  } catch (err) {
    console.error("[DART DEBUG] updateSetupPlayerMode failed:", err);
  }

  if (PAGE_MODE === "league") {
    const acceptedMatch = params.get("acceptedMatch");
    if (acceptedMatch && (await getSavedOnlineSessionMatch())?.session.matchId === acceptedMatch) {
      const url = new URL(window.location.href);
      url.searchParams.delete("acceptedMatch");
      window.history.replaceState(null, "", url);
      if (await restoreOnlineSession()) return;
    }
    watchForVersusRejoin(myKey);
    await loadLoggedInPlayer(user);
    return;
  }

  await loadLoggedInPlayer(user);

  console.log("[DART DEBUG] restoring session now");
  const restoredOnlineGame = await restoreOnlineSession();

  if (!restoredOnlineGame) {
    initialisePageModeView();
  }

  console.log("[DART DEBUG] initDartScorerAuth complete");
}

let activeDartInvite = null;

function getMyInviteKeys() {
  const user = window.ONMSession?.getUser?.() || loggedInUser || {};

  return [
    getCurrentPlayerKey?.(),
    user.linkedPlayerKey,
    user.playerKey,
    user.userId,
    safeFirebaseKey(user.email)
  ]
    .filter(Boolean)
    .map(String);
}

let stopIncomingInviteCountdown;
let inviteNotificationAudio;
let inviteSoundPrimed = false;
let inviteSoundPending = false;
let inviteSoundGeneration = 0;

function getInviteSound() {
  if (!inviteNotificationAudio) {
    inviteNotificationAudio = createDartAudioElement();
    inviteNotificationAudio.src = "audio/darts/notification.mp3";
  }
  return inviteNotificationAudio;
}

function prepareInviteSound() {
  if (inviteSoundPending) {
    void playInviteSound();
    return;
  }
  if (inviteSoundPrimed || activeDartInvite) return;
  const audio = getInviteSound();
  const generation = ++inviteSoundGeneration;
  audio.volume = 0.01;
  audio.play().then(() => {
    if (generation !== inviteSoundGeneration) return;
    audio.pause();
    audio.currentTime = 0;
    audio.volume = 1;
    inviteSoundPrimed = true;
  }).catch(() => {
    if (generation === inviteSoundGeneration) audio.volume = 1;
  });
}

if (PAGE_MODE === "league" || BOT_MODE) {
  document.addEventListener("click", prepareInviteSound, { capture: true });
  document.addEventListener("keydown", prepareInviteSound, { capture: true });
}

async function playInviteSound() {
  if (!activeDartInvite) return;
  const generation = ++inviteSoundGeneration;
  const soundButton = document.getElementById("dartInviteSoundBtn");
  inviteSoundPending = false;
  const audio = getInviteSound();
  audio.volume = 1;
  audio.currentTime = 0;
  try {
    await audio.play();
    if (generation !== inviteSoundGeneration) return;
    inviteSoundPrimed = true;
    if (soundButton) soundButton.hidden = true;
  } catch (err) {
    if (generation !== inviteSoundGeneration) return;
    inviteSoundPending = Boolean(activeDartInvite);
    if (soundButton) soundButton.hidden = !inviteSoundPending;
    console.warn("Could not play invite sound:", err);
  }
}

document.getElementById("dartInviteSoundBtn")?.addEventListener("click", event => {
  if (event.detail === 0 && inviteSoundPending) void playInviteSound();
});

function closeIncomingDartInvite() {
  stopIncomingInviteCountdown?.();
  inviteSoundPending = false;
  ++inviteSoundGeneration;
  const soundButton = document.getElementById("dartInviteSoundBtn");
  if (soundButton) soundButton.hidden = true;
  activeDartInvite = null;
  els.dartInviteOverlay.classList.add("hidden");
  els.dartInviteOverlay.setAttribute("aria-hidden", "true");
}

function getIncomingDartInviteDetails(invite) {
  const settings = invite.settings || {};
  return {
    sender: invite.fromName || "A player",
    format: `${Number(invite.startScore || settings.startScore || 501)} · ${getMatchFormatLabel(
      invite.gameType || settings.gameType || "bestOf", Number(invite.legsCount || settings.legsCount || 3)
    )}`,
    start: (invite.deciderType || settings.deciderType) === "bull" ? "Throw for the bull" : "Coin toss"
  };
}

let versusChallengeToastTimer;

function notifyVersusChallengeProgress(playerKey, beforeMatches, afterMatches, beforeInvites, afterInvites) {
  const engine = window.ONMVersusChallenges;
  if (!engine || !playerKey || !versusMatchHistoryAvailable || !beforeInvites || !afterInvites) return;
  const now = onlineMatchNow();
  const before = engine.challengesFor(playerKey, beforeMatches, beforeInvites, now).totalCompleted;
  const after = engine.challengesFor(playerKey, afterMatches, afterInvites, now).totalCompleted;
  const earned = after - before;
  if (earned <= 0) return;
  const toast = document.getElementById("versusChallengeToast");
  if (!toast) return;
  toast.classList.add("is-visible");
  toast.textContent = earned === 1 ? "✓ Challenge complete" : `✓ ${earned} challenges complete`;
  clearTimeout(versusChallengeToastTimer);
  versusChallengeToastTimer = setTimeout(() => {
    toast.classList.remove("is-visible");
    toast.textContent = "";
  }, 3200);
}

function recordVersusChallengeMatch(match, playerKey) {
  if (match.forfeitByKey || !versusMatchHistoryAvailable || !window.ONMVersusChallenges) return;
  const result = buildDartMatchPayloadFromOnlineMatch(match, match.winnerKey);
  const before = currentVersusMatches;
  if (before.some(saved => saved.matchId === result.matchId)) return;
  currentVersusMatches = [...before, result];
  notifyVersusChallengeProgress(playerKey, before, currentVersusMatches, versusRankingInvites, versusRankingInvites);
}

function listenForDartInvites() {
  const user = window.ONMSession?.getUser?.() || loggedInUser;
  if (!user || !window.ONMLiveDarts) return;
  const myKeys = getMyInviteKeys();
  if (!myKeys.length) return;
  const { db, ref, onValue, update, inviteTimeLeft } = window.ONMLiveDarts;

  onValue(ref(db, "dartInvites"), snapshot => {
    const previousInvites = versusRankingInvites;
    versusRankingInvites = Object.values(snapshot.val() || {});
    notifyVersusChallengeProgress(getCurrentPlayerKey(), currentVersusMatches, currentVersusMatches,
      previousInvites, versusRankingInvites);
    if (window.currentLeaderboardPlayers) {
      const playerKey = getCurrentPlayerKey();
      renderVersusSummaryStats(currentLeagueProfile, playerKey);
      renderVersusRankings(window.currentLeaderboardPlayers, playerKey);
    }
    if (activeDartInvite && snapshot.child(activeDartInvite.inviteId).val()?.status !== "pending") {
      closeIncomingDartInvite();
    }
    if (activeDartInvite || els.acceptDartInviteBtn.disabled || onlineMatchId) return;

    snapshot.forEach(child => {
      const invite = child.val();
      const receiverKeys = [
        invite.toPlayerKey, invite.toUserId, invite.toLinkedPlayerKey,
        invite.toPlayer?.playerKey, invite.toPlayer?.linkedPlayerKey, invite.toPlayer?.userId
      ].filter(Boolean).map(String);
      if (invite.status !== "pending" || !inviteTimeLeft(invite) || !receiverKeys.some(key => myKeys.includes(key))) return false;

      activeDartInvite = { ...invite, inviteId: child.key };
      const details = getIncomingDartInviteDetails(invite);
      els.dartInviteText.textContent = `${details.sender} invited you to a match.`;
      document.getElementById("dartInviteFormat").textContent = details.format;
      document.getElementById("dartInviteStart").textContent = details.start;
      document.getElementById("dartInviteStartIcon").textContent = details.start === "Coin toss" ? "🪙" : "🎯";
      els.dartInviteOverlay.classList.remove("hidden");
      els.dartInviteOverlay.setAttribute("aria-hidden", "false");
      stopIncomingInviteCountdown = startInviteCountdown(invite, document.getElementById("incomingDartInviteCountdown"), () => {
        closeIncomingDartInvite();
        void expireDartInvite(child.key);
      });
      playInviteSound();
      update(ref(db, `dartInvites/${child.key}`), {
        deliveredAt: Date.now(), deliveredToKey: myKeys[0], deliveredToName: getLoggedInFullName(user)
      }).catch(error => console.warn("Could not mark challenge delivered", error));
      return true;
    });
  }, error => console.error("Could not listen for darts challenges", error));
}

async function acceptDartInvite(invite) {
  const matchId = await window.ONMLiveDarts.createOnlineMatchFromInvite(invite, {
    startScore: Number(invite.startScore || invite.settings?.startScore || 501),
    gameType: invite.gameType || invite.settings?.gameType || "bestOf",
    legsCount: Number(invite.legsCount || invite.settings?.legsCount || 3),
    inMode: invite.inMode || invite.settings?.inMode || "straight"
  });

  onlineInviteAccepted = true;
  onlineInviteId = invite.inviteId;
  onlineMatchId = matchId;
  onlineRole = "guest";
  saveOnlineSession();

  if (BOT_MODE) {
    window.top.location.assign(new URL(`dart-scorer.html?mode=versus&acceptedMatch=${encodeURIComponent(matchId)}`, window.location.href));
    return;
  }

  MATCH_MODE = "online";
  STATS_MODE = invite.statsMode || "casual";
  window.STATS_MODE = STATS_MODE;

  competitiveLobbyMode = invite.statsMode === "competitive";
  competitiveLegsCount = Number(invite.legsCount || invite.settings?.legsCount || 3);
  competitiveGameType = invite.gameType || invite.settings?.gameType || "bestOf";

  STARTING_SCORE = Number(invite.startScore || invite.settings?.startScore || 501);
  GAME_TYPE = invite.gameType || invite.settings?.gameType || "bestOf";
  IN_MODE = invite.inMode || invite.settings?.inMode || "straight";

  els.setupPlayerTwoName.value = invite.fromName || "Player 2";

  if (els.guestPlayerTwoName) {
    els.guestPlayerTwoName.value = invite.fromName || "Player 2";
  }

  listenToOnlineMatch(matchId);

  const { db, ref, update } = window.ONMLiveDarts;

  await update(ref(db, `onlineMatches/${matchId}`), {
    status: "readyLobby",
    [`ready/${getCurrentPlayerKey()}`]: false
  });

  updateSetupPlayerMode();

  console.log("Invite accepted, match created:", matchId);
}

els.acceptDartInviteBtn?.addEventListener("click", async () => {
  prepareVersusCalloutAudio();
  const invite = activeDartInvite;
  if (!invite || !window.ONMLiveDarts.inviteTimeLeft(invite)) return;
  els.acceptDartInviteBtn.disabled = true;
  els.declineDartInviteBtn.disabled = true;
  try {
    await acceptDartInvite(invite);
    if (activeDartInvite?.inviteId === invite.inviteId) closeIncomingDartInvite();
  } catch (error) {
    if (activeDartInvite?.inviteId === invite.inviteId) closeIncomingDartInvite();
    showOnlineNotice(error.message || "Could not accept this challenge.", "Challenge unavailable");
  } finally {
    els.acceptDartInviteBtn.disabled = false;
    els.declineDartInviteBtn.disabled = false;
  }
});

els.declineDartInviteBtn?.addEventListener("click", async () => {
  const invite = activeDartInvite;
  if (!invite || els.acceptDartInviteBtn.disabled) return;
  try {
    await window.ONMLiveDarts.transitionPendingInvite(invite.inviteId, "declined", { declinedAt: Date.now() });
    if (activeDartInvite?.inviteId === invite.inviteId) closeIncomingDartInvite();
  } catch (error) {
    showOnlineNotice("Could not decline this challenge. Please try again.", "Challenge");
  }
});

async function startOnlineMatchDecider() {
  if (!onlineMatchId || onlineRole !== "host") return;

  const { db, ref, update, get } = window.ONMLiveDarts;

  const matchSnap = await get(ref(db, `onlineMatches/${onlineMatchId}`));
  if (!matchSnap.exists()) return;

  const match = matchSnap.val();
  const isCompetitive = match.statsMode === "competitive";

  const settings = {
    status: "decider",
    "settings/startScore": isCompetitive ? 501 : STARTING_SCORE,
    "settings/gameType": isCompetitive ? (match.settings?.gameType || competitiveGameType || "bestOf") : GAME_TYPE,
    "settings/legsCount": isCompetitive ? Number(match.settings?.legsCount || competitiveLegsCount || 3) : Number(els.legsCount.textContent),
    "settings/inMode": isCompetitive ? "straight" : IN_MODE,
    startedDeciderAt: Date.now()
  };

  if (isCompetitive && match.settings?.deciderType === "bull") {
    settings["decider/type"] = "bull";
    settings["decider/status"] = "chosen";
  } else if (isCompetitive) {
    const coinWinnerIndex = Math.random() < 0.5 ? 0 : 1;
    const keys = onlinePlayerKeys(match);

    settings["decider/type"] = "coin";
    settings["decider/status"] = "chosen";
    settings["decider/coinWinnerKey"] = keys[coinWinnerIndex];
    settings["decider/coinWinnerIndex"] = coinWinnerIndex;
  }

  await update(ref(db, `onlineMatches/${onlineMatchId}`), settings);
}

async function startOnlinePlaying(startingIndex, matchId = onlineMatchId) {
  if (!matchId || onlineMatchId !== matchId) return;

  const { db, ref, get, runTransaction, setPresenceStatus } = window.ONMLiveDarts;
  const matchRef = ref(db, `onlineMatches/${matchId}`);
  if (!(await get(matchRef)).exists() || onlineMatchId !== matchId) return;
  const started = await runTransaction(matchRef, match => {
    if (!["decider", "lobby"].includes(match?.status) || match.reconnect || match.completedAt) return;
    const keys = onlinePlayerKeys(match);
    const startingKey = keys[startingIndex];
    if (!startingKey || !keys.every(key => match.game?.players?.[key])) return;
    const now = onlineMatchNow();
    const startScore = Number(match.settings?.startScore || 501);
    match.game.currentPlayerKey = startingKey;
    match.game.turnStartedAt = now;
    keys.forEach(key => { match.game.players[key].score = startScore; });
    return { ...match, status: "playing", startedAt: now };
  }, { applyLocally: false });
  if (!started.committed) return;
  const match = started.snapshot.val();
  await setPresenceStatus?.(match.hostPlayerKey, "playing");
  await setPresenceStatus?.(match.guestPlayerKey, "playing");
}

function resetOnlineLobbyState({ keepLeagueMode = PAGE_MODE === "league" } = {}) {
  onlineInviteAccepted = false;
  onlineInviteId = null;
  onlineMatchId = null;
  onlineRole = null;
  lastOnlineStatus = null;
  onlineDeciderOpened = false;
  onlineCoinStarted = false;
  onlineBullSubmitted = false;

  MATCH_MODE = keepLeagueMode ? "online" : "local";
  STATS_MODE = keepLeagueMode ? "competitive" : "casual";
  window.STATS_MODE = STATS_MODE;

  els.setupPlayerTwoName.value = "Player 2";
  if (els.guestPlayerTwoName) {
    els.guestPlayerTwoName.value = "";
    els.guestPlayerTwoName.disabled = false;
  }

  setTogglePosition(
    els.matchModeSwitch,
    document.querySelector(
      `#matchModeSwitch .toggleBtn[data-match-mode="${keepLeagueMode ? "online" : "local"}"]`
    )
  );

  setTogglePosition(
    els.statsModeSwitch,
    document.querySelector(
      `#statsModeSwitch .toggleBtn[data-stats-mode="${keepLeagueMode ? "competitive" : "casual"}"]`
    )
  );

  window.currentOnlineMatch = null;
  updateSetupPlayerMode();
  clearOnlineSession();
}

async function exitCompletedOnlineMatch() {
  const completedMatchId = onlineMatchId;

  const myKey = getCurrentPlayerKey();

  if (myKey && window.ONMLiveDarts?.setPresenceStatus) {
    await window.ONMLiveDarts.setPresenceStatus(myKey, "online");
  }

  if (completedMatchId && window.ONMLiveDarts) {
    const { db, ref, update } = window.ONMLiveDarts;

    await update(ref(db, `onlineMatches/${completedMatchId}`), {
      status: "closed",
      closedAt: Date.now()
    });
  }

  onlineInviteAccepted = false;
  onlineInviteId = null;
  onlineMatchId = null;
  onlineRole = null;
  lastOnlineStatus = null;
  onlineDeciderOpened = false;
  onlineCoinStarted = false;
  onlineBullSubmitted = false;
  onlineResultSaved = false;

  clearOnlineSession();

  window.currentOnlineMatch = null;

  MATCH_MODE = "local";
  STATS_MODE = "casual";
  window.STATS_MODE = STATS_MODE;

  els.setupPlayerTwoName.value = "Player 2";

  if (els.guestPlayerTwoName) {
    els.guestPlayerTwoName.value = "";
    els.guestPlayerTwoName.disabled = false;
  }

  newGame();

  els.scorerCard.classList.add("hidden");
  els.startDeciderScreen.classList.add("hidden");
  els.setupCard.classList.remove("hidden");

  setTogglePosition(
    els.matchModeSwitch,
    document.querySelector('#matchModeSwitch .toggleBtn[data-match-mode="local"]')
  );

  updateSetupPlayerMode();

  if (window.innerWidth < 500) {
    exitScorerFullscreen();
  }
}

function showCompletedVersusResult() {
  const match = window.currentOnlineMatch;
  if (!onlineMatchId || match?.status !== "complete" || match.forfeitByKey === getCurrentPlayerKey()) return;
  if (els.checkoutPhotoOverlay && !els.checkoutPhotoOverlay.classList.contains("hidden")) return;
  const resultId = match.resultId || match.matchId;
  if (molVictoryShownForMatchId === resultId) return;
  molVictoryShownForMatchId = resultId;
  openMolVictoryScreen(buildMatchStatsData(match));
}

function listenToOnlineMatch(matchId) {
  const { db, ref, onValue, get } = window.ONMLiveDarts;
  const myKey = getCurrentPlayerKey();
  if (!myKey) return;

  const matchRef = ref(db, `onlineMatches/${matchId}`);

  let snapshotRevision = 0;
  function acceptSnapshot(snapshot) {
    const data = snapshot.val();
    const match = data && { ...data, matchId };
    if (!match) {
      if (onlineMatchId === matchId) {
        stopOnlineMatchClock();
        clearOnlineSession();
        resetOnlineLobbyState();
        lockFinishedVersusScorer();
        initialisePageModeView();
        showOnlineNotice("This online match is no longer available.");
      }
      return;
    }
    if (onlineMatchId !== matchId) {
      const photo = match.game?.checkoutPhoto;
      if (photo?.byKey === myKey && photo.reaction?.id && photo.reaction.id !== lastCheckoutPhotoReactionId) {
        lastCheckoutPhotoReactionId = photo.reaction.id;
        showCheckoutPhotoReactionToast(photo.reaction);
      }
      return;
    }
    const previousMatch = window.currentOnlineMatch;
    window.currentOnlineMatch = match;
    if (match.status === "complete" && previousMatch?.matchId === match.matchId && previousMatch.status === "playing") {
      recordVersusChallengeMatch(match, myKey);
    }

    if (["left", "cancelled", "closed"].includes(match.status)) {
      stopOnlineMatchClock();
      const myKey = getCurrentPlayerKey();

      if (match.leftByKey && match.leftByKey !== myKey) {
        const leftName =
          match.leftByKey === match.hostPlayerKey
            ? match.hostName
            : match.guestName;

        showOnlineNotice(`${leftName} has left the game.`);
      }

      onlineInviteAccepted = false;
      onlineInviteId = null;
      onlineMatchId = null;
      onlineRole = null;
      lastOnlineStatus = null;
      onlineDeciderOpened = false;
      onlineCoinStarted = false;
      onlineBullSubmitted = false;

      clearOnlineSession();
      window.currentOnlineMatch = null;

      MATCH_MODE = "online";
      STATS_MODE = "competitive";
      window.STATS_MODE = STATS_MODE;

      newGame();

      els.scorerCard?.classList.add("hidden");
      els.startDeciderScreen?.classList.add("hidden");
      els.competitiveReadyOverlay?.classList.add("hidden");
      els.setupCard?.classList.add("hidden");

      fullyStopDartAudio();
      syncMainViews("leaderboard");
      loadLeaderboard();

      if (window.innerWidth < 500) {
        exitScorerFullscreen();
      }

      return;
    }

    if (lastOnlineStatus !== match.status) {
      lastOnlineStatus = match.status;

      if (match.status === "decider") {
        onlineDeciderOpened = false;
        onlineCoinStarted = false;
        onlineBullSubmitted = false;
      }

      if (match.status === "playing") {
        closeStartDecider();
        const { update } = window.ONMLiveDarts;
        void update(ref(db, `presence/${myKey}`), { activeMatchId: matchId })
          .catch(err => console.warn("Could not link the Versus session to your account:", err));
      }
    }

    if (match.status === "complete") {
      stopOnlineMatchClock();
      lockFinishedVersusScorer();
      if (match.forfeitByKey === myKey) {
        void window.ONMLiveDarts.setPresenceStatus?.(myKey, "online")?.catch(err => console.warn("Could not update presence:", err));
        clearOnlineSession();
        resetOnlineLobbyState();
        initialisePageModeView();
        showOnlineNotice("The rejoin window expired. You forfeited the match.");
        return;
      }
      if (molVictoryShownForMatchId === (match.resultId || match.matchId)) {
        handleCheckoutPhotoNotification(match);
        return;
      }
      applyOnlineGame(match);

      const keys = onlinePlayerKeys(match);
      state.winnerIndex = match.winnerKey === keys[0] ? 0 : 1;
      els.submit.disabled = true;
      els.keypad.classList.add("disabled");
      els.onlineTurnOverlay?.classList.add("hidden");
      if (match.forfeitByKey) closeCheckoutPhotoOverlay({ clearRemote: false });
      showCompletedVersusResult();
      return;
    }

    if (match.status === "readyLobby") {
      molVictoryShownForMatchId = null;

      els.molVictoryOverlay?.classList.add("hidden");
      els.scorerCard?.classList.add("hidden");
      els.setupCard?.classList.add("hidden");

      applyReadyLobby(match);
    }

    if (match.status === "lobby") {
      applyOnlineLobby(match);
    }

    if (match.status === "decider") {
      applyOnlineDecider(match);
    }

    if (match.status === "playing") {
      if (match.reconnect?.playerKey === myKey && match.reconnect.reason !== "throw-timeout") {
        returnToOnlineRejoin(match);
        return;
      }
      applyOnlineGame(match);
      renderOnlineMatchClock(match, myKey);
    }

    if (match.status === "abandoned") {
      stopOnlineMatchClock();
      clearOnlineSession();

      showOnlineNotice("Match abandoned because a player disconnected for too long.");
      resetOnlineLobbyState();
      initialisePageModeView();
      return;
    }

    const opponentKey =
      myKey === match.hostPlayerKey
        ? match.guestPlayerKey
        : match.hostPlayerKey;

    if (match.presence && match.presence[opponentKey] === false) {
      showOnlineNotice(`${match.game?.players?.[opponentKey]?.name || "Your opponent"} has left the match.`);
    }
  }

  refreshActiveOnlineMatch = async () => {
    if (onlineMatchId !== matchId) return false;
    const revision = snapshotRevision;
    try {
      const snapshot = await get(matchRef);
      if (onlineMatchId !== matchId) return false;
      if (revision === snapshotRevision) acceptSnapshot(snapshot);
      return onlineMatchId === matchId;
    } catch (err) {
      console.warn("Could not synchronise the Versus scorer:", err);
      if (onlineMatchId === matchId) {
        onlineMatchConnected = false;
        renderOnlineMatchClock(window.currentOnlineMatch, myKey);
      }
      return false;
    }
  };
  hideLeagueResumePrompt();
  startOnlineMatchClock(matchId, myKey);
  onValue(matchRef, snapshot => {
    snapshotRevision++;
    acceptSnapshot(snapshot);
  }, err => {
    if (onlineMatchId !== matchId) return;
    console.warn("Lost the Versus match subscription:", err);
    onlineMatchConnected = false;
    renderOnlineMatchClock(window.currentOnlineMatch, myKey);
  });
}

document.addEventListener("visibilitychange", async () => {
  if (document.visibilityState !== "visible" || !onlineMatchConnected || !onlineMatchId) return;
  await refreshActiveOnlineMatch?.();
});

function getReadyPlayerRating(playerKey) {
  return window.currentLeaderboardPlayers?.find(p => p.playerKey === playerKey) || {};
}

function getReadyPlayerRank(playerKey) {
  const index = window.currentLeaderboardPlayers?.findIndex(p => p.playerKey === playerKey);
  return index >= 0 ? index + 1 : "-";
}

function applyReadyLobby(match) {
  syncMainViews("readyLobby");

  applyMatchSettings(match.settings);

  const legsCount = Number(match.settings?.legsCount || 3);
  const gameType = match.settings?.gameType || "bestOf";

  els.readyMatchTitle.textContent =
    `501 · ${getMatchFormatLabel(gameType, legsCount)}`;

  els.readyHostName.innerHTML = `${match.hostName || "Player 1"} <span class="readyNameFlag">${countryToFlag(match.hostNationality)}</span>`;
  els.readyGuestName.innerHTML = `${match.guestName || "Player 2"} <span class="readyNameFlag">${countryToFlag(match.guestNationality)}</span>`;

  els.readyHostPhoto.src = match.hostPhoto || "graphics/logoWoText.png";
  els.readyGuestPhoto.src = match.guestPhoto || "graphics/logoWoText.png";

  els.readyHostFlag.textContent = "";
  els.readyGuestFlag.textContent = "";

  const hostRating = getReadyPlayerRating(match.hostPlayerKey);
  const guestRating = getReadyPlayerRating(match.guestPlayerKey);

  els.readyHostRank.textContent = `Rank ${getReadyPlayerRank(match.hostPlayerKey)}`;
  els.readyGuestRank.textContent = `Rank ${getReadyPlayerRank(match.guestPlayerKey)}`;

  els.readyHostRating.textContent = hostRating.gamesPlayed ? `Rating ${hostRating.rating}` : "Rating -";
  els.readyGuestRating.textContent = guestRating.gamesPlayed ? `Rating ${guestRating.rating}` : "Rating -";

  const ready = match.ready || {};
  const hostReady = Boolean(ready[match.hostPlayerKey]);
  const guestReady = Boolean(ready[match.guestPlayerKey]);

  els.readyHostStatus.textContent = hostReady ? "Ready ✓" : "Pending";
  els.readyGuestStatus.textContent = guestReady ? "Ready ✓" : "Pending";

  els.readyHostStatus.classList.toggle("ready", hostReady);
  els.readyGuestStatus.classList.toggle("ready", guestReady);
  els.readyHostStatus.classList.toggle("pending", !hostReady);
  els.readyGuestStatus.classList.toggle("pending", !guestReady);

  const myKey = getCurrentPlayerKey();
  const amReady = Boolean(ready[myKey]);

  els.markReadyBtn.textContent = amReady ? "Ready ✓" : "Ready";
  els.markReadyBtn.disabled = amReady;

  if (hostReady && guestReady && onlineRole === "host") {
    startReadyOnlineDecider();
  }
}

async function startReadyOnlineDecider() {
  const matchId = onlineMatchId;
  if (!matchId || onlineRole !== "host" || readyDeciderMatchId === matchId) return;
  readyDeciderMatchId = matchId;

  try {

    const { db, ref, get, runTransaction } = window.ONMLiveDarts;
    const matchSnap = await get(ref(db, `onlineMatches/${matchId}`));
    if (!matchSnap.exists()) return;

    const match = matchSnap.val();
    if (match.status !== "readyLobby" || onlineMatchId !== matchId) return;

    const type = match.settings?.deciderType === "bull" ? "bull" : "coin";
    const decider = { type, status: "chosen" };
    if (type === "coin") {
      decider.coinWinnerIndex = Math.random() < 0.5 ? 0 : 1;
      decider.coinWinnerKey = onlinePlayerKeys(match)[decider.coinWinnerIndex];
    }

    await runTransaction(ref(db, `onlineMatches/${matchId}`), live => live?.status === "readyLobby"
      ? { ...live, status: "decider", decider, startedDeciderAt: onlineMatchNow() }
      : undefined, { applyLocally: false });
  } catch (error) {
    console.warn("Could not start the online decider", error);
  } finally {
    if (readyDeciderMatchId === matchId) readyDeciderMatchId = "";
  }
}

function openOnlineCoinDecider(match) {
  if (onlineCoinStarted) return;
  onlineCoinStarted = true;

  els.coinDeciderView.classList.remove("hidden");
  els.bullDeciderView.classList.add("hidden");

  const winnerIndex = match.decider.coinWinnerIndex ?? 0;
  const loserIndex = winnerIndex === 0 ? 1 : 0;

  animateCoinToss(winnerIndex, () => {
    els.coinPlayerOneBox.classList.toggle("won", winnerIndex === 0);
    els.coinPlayerOneBox.classList.toggle("lost", loserIndex === 0);
    els.coinPlayerTwoBox.classList.toggle("won", winnerIndex === 1);
    els.coinPlayerTwoBox.classList.toggle("lost", loserIndex === 1);

    els.coinPlayerOneStatus.textContent = winnerIndex === 0 ? "Won" : "Lost";
    els.coinPlayerTwoStatus.textContent = winnerIndex === 1 ? "Won" : "Lost";

    els.coinResultText.textContent = "Coin toss complete";
    els.coinWinnerText.textContent = `${winnerIndex === 0 ? match.hostName : match.guestName} throws first`;
    startAfterCoinCallout(() => {
      if (onlineRole === "host") void startOnlinePlaying(winnerIndex, match.matchId);
    });
  });
}

async function restoreOnlineSession() {
  if (onlineMatchId) return true;
  const saved = await getSavedOnlineSessionMatch();
  if (!saved) return false;

  const { session, match } = saved;
  let restoredMatch = match;
  const myKey = getCurrentPlayerKey();
  if (!myKey) return false;
  const { db, ref, runTransaction, setPresenceStatus } = window.ONMLiveDarts;
  const matchRef = ref(db, `onlineMatches/${session.matchId}`);
  if (match.status !== "complete") {
    const result = await runTransaction(matchRef, live => resumeOnlineMatchState(live, myKey, onlineMatchNow()), { applyLocally: false });
    const latest = result.snapshot.val();
    if (latest?.forfeitByKey === myKey) {
      if (result.committed) await saveCompletedOnlineMatch(matchRef);
      clearOnlineSession();
      return false;
    }
    if (!latest || (!result.committed && latest.status !== "complete" &&
        (latest.status !== "playing" || latest.reconnect?.playerKey === myKey))) return false;
    restoredMatch = latest;
  }

  onlineInviteAccepted = true;
  onlineInviteId = session.inviteId || null;
  onlineMatchId = session.matchId;
  onlineRole = session.role;
  MATCH_MODE = "online";
  STATS_MODE = restoredMatch.statsMode || "casual";
  window.STATS_MODE = STATS_MODE;
  hideLeagueResumePrompt();

  if (restoredMatch.status === "playing") {
    void setPresenceStatus?.(myKey, "playing")?.catch(err => console.warn("Could not update presence:", err));
  }
  lastOnlineCalloutId = match.game?.lastCallout?.id || null;
  lastOnlineCalloutAt = match.game?.lastCallout?.createdAt || null;
  listenToOnlineMatch(onlineMatchId);
  return true;
}

async function leaveOnlineMatch(reason = "left", { keepLeagueMode = PAGE_MODE === "league" } = {}) {
  fullyStopDartAudio();

  if (!onlineMatchId || !window.ONMLiveDarts) return;

  const { db, ref, get, update, remove, setPresenceStatus, runTransaction } = window.ONMLiveDarts;
  const myKey = getCurrentPlayerKey();
  const matchRef = ref(db, `onlineMatches/${onlineMatchId}`);

  if (reason === "left" && myKey) {
    if (!(await get(matchRef)).exists()) {
      resetOnlineLobbyState({ keepLeagueMode });
      return;
    }
    const result = await runTransaction(matchRef,
      match => {
        if (match?.status === "playing" && match.reconnect?.playerKey === myKey && match.reconnect.reason === "throw-timeout") {
          return { ...match, reconnect: { ...match.reconnect, reason: "disconnected" } };
        }
        return pauseOnlineMatch(match, myKey, onlineMatchNow());
      }, { applyLocally: false });
    const latest = result.snapshot.val();
    if (latest?.status === "playing") {
      returnToOnlineRejoin(latest, keepLeagueMode);
      return;
    }
    if (latest?.status === "complete") {
      stopOnlineMatchClock();
      clearOnlineSession();
      resetOnlineLobbyState({ keepLeagueMode });
      return;
    }
  }

  stopOnlineMatchClock();
  clearOnlineSession();

  if (myKey && window.ONMLiveDarts?.setPresenceStatus) {
    await window.ONMLiveDarts.setPresenceStatus(myKey, "online");
  }

  const matchToRemove = onlineMatchId;

  await update(ref(db, `onlineMatches/${onlineMatchId}`), {
    status: reason,
    leftByKey: myKey,
    leftAt: Date.now(),
    [`presence/${myKey}`]: {
      online: false,
      lastSeen: Date.now(),
      leftAt: Date.now()
    }
  });

  await setPresenceStatus?.(myKey, "online");

  setTimeout(async () => {
    await remove(ref(db, `onlineMatches/${matchToRemove}`));
  }, 5000);

  resetOnlineLobbyState({ keepLeagueMode });
}

async function openOnlineBullDecider(match) {
  els.bullDeciderView.classList.remove("hidden");
  els.coinDeciderView.classList.add("hidden");

  const myKey = getCurrentPlayerKey();
  const myIndex = getMyOnlineIndex(match);
  const throws = match.decider?.bullThrows || {};

  const hostThrown = Boolean(throws[match.hostPlayerKey]);
  const guestThrown = Boolean(throws[match.guestPlayerKey]);
  const myThrown = Boolean(throws[myKey]);
  const bothThrown = hostThrown && guestThrown;

  els.bullPlayerOneName.textContent = match.hostName;
  els.bullPlayerTwoName.textContent = match.guestName;

  els.bullPlayerOneStatus.textContent = hostThrown ? "Throw complete" : "Throwing";
  els.bullPlayerTwoStatus.textContent = guestThrown ? "Throw complete" : "Throwing";

  els.bullPlayerOneBox.classList.toggle("active", myIndex === 0 && !myThrown);
  els.bullPlayerTwoBox.classList.toggle("active", myIndex === 1 && !myThrown);

  const myPendingThrow = pendingBullThrow && pendingBullThrow.playerIndex === myIndex
    ? pendingBullThrow
    : null;

  els.bullBoard.innerHTML = "";

  if (myThrown && !bothThrown) {
    const myThrow = throws[myKey];
    const marker = document.createElement("span");
    marker.className = "bullMarker";
    marker.style.left = `${myThrow.x}px`;
    marker.style.top = `${myThrow.y}px`;
    marker.textContent = getInitial(myIndex === 0 ? match.hostName : match.guestName);
    els.bullBoard.appendChild(marker);
  }

  if (bothThrown) {
    const hostMarker = document.createElement("span");
    hostMarker.className = "bullMarker";
    hostMarker.style.left = `${throws[match.hostPlayerKey].x}px`;
    hostMarker.style.top = `${throws[match.hostPlayerKey].y}px`;
    hostMarker.textContent = getInitial(match.hostName);
    els.bullBoard.appendChild(hostMarker);

    const guestMarker = document.createElement("span");
    guestMarker.className = "bullMarker";
    guestMarker.style.left = `${throws[match.guestPlayerKey].x}px`;
    guestMarker.style.top = `${throws[match.guestPlayerKey].y}px`;
    guestMarker.textContent = getInitial(match.guestName);
    els.bullBoard.appendChild(guestMarker);
  }

  if (!myThrown && myPendingThrow) {
    const pendingMarker = document.createElement("span");
    pendingMarker.className = "bullMarker pending";
    pendingMarker.dataset.playerIndex = myIndex;
    pendingMarker.style.left = `${myPendingThrow.x}px`;
    pendingMarker.style.top = `${myPendingThrow.y}px`;
    pendingMarker.textContent = getInitial(
      myIndex === 0 ? match.hostName : match.guestName
    );

    els.bullBoard.appendChild(pendingMarker);
  }

  if (myThrown && !bothThrown) {
    els.bullDeciderPrompt.textContent = "Waiting for opponent...";
    els.confirmBullThrowBtn.textContent = "Throw confirmed";
    els.confirmBullThrowBtn.disabled = true;
    els.confirmBullThrowBtn.classList.remove("hidden");
  } else if (!myThrown) {
    els.bullDeciderPrompt.textContent = "Tap where your dart landed";
    els.confirmBullThrowBtn.classList.toggle("hidden", !pendingBullThrow);
    els.confirmBullThrowBtn.disabled = false;
    els.confirmBullThrowBtn.textContent = "Confirm throw";
  }

  if (bothThrown) {
    els.confirmBullThrowBtn.classList.add("hidden");

    const hostDistance = throws[match.hostPlayerKey].distance;
    const guestDistance = throws[match.guestPlayerKey].distance;
    const winnerIndex = hostDistance <= guestDistance ? 0 : 1;

    showOnlineBullResult(match, winnerIndex);

    if (match.decider.status !== "complete") {
      launchDeciderFireworks(winnerIndex === 0 ? els.bullPlayerOneBox : els.bullPlayerTwoBox);
    }

    if (onlineRole === "host" && match.decider.status !== "complete") {
      const { db, ref, update } = window.ONMLiveDarts;

      await update(ref(db, `onlineMatches/${onlineMatchId}`), {
        "decider/status": "complete",
        "decider/winnerIndex": winnerIndex,
        "decider/winnerKey": winnerIndex === 0 ? match.hostPlayerKey : match.guestPlayerKey
      });

      setTimeout(() => {
        void startOnlinePlaying(winnerIndex, match.matchId);
      }, 3000);
    }
  }
}

function applyOnlineDecider(match) {
  syncMainViews("decider");
  applyMatchSettings(match.settings);

  els.competitiveReadyOverlay?.classList.add("hidden");
  els.competitiveReadyOverlay?.setAttribute("aria-hidden", "true");

  els.names[0].value = firstNameOnly(match.hostName) || "Player 1";
  els.names[1].value = firstNameOnly(match.guestName) || "Player 2";

  els.bullPlayerOneName.textContent = match.hostName;
  els.bullPlayerTwoName.textContent = match.guestName;
  els.coinPlayerOneName.textContent = match.hostName;
  els.coinPlayerTwoName.textContent = match.guestName;

  updateLegTarget();
  els.gameTitleText.textContent = getGameTitle();
  state.matchStartedAt = new Date();

  if (!onlineDeciderOpened) {
    newGame();
    els.setupCard.classList.add("hidden");
    els.scorerCard.classList.add("hidden");
    openStartDecider();
    onlineDeciderOpened = true;
  }

  if (!match.decider?.type) {
    if (onlineRole === "guest") {
      showDeciderWaitingOverlay("Waiting for opponent to choose game...");
    }
    return;
  }

  hideDeciderWaitingOverlay();
  els.deciderChoiceView.classList.add("hidden");

  if (match.decider.type === "coin") {
    openOnlineCoinDecider(match);
    return;
  }

  if (match.decider.type === "bull") {
    openOnlineBullDecider(match).catch(err => {
      console.error("Could not open online bull decider:", err);
    });
  }
}

function getLinkedPlayerFullName(player) {
  return (
    player.fullName ||
    `${player.firstName || ""} ${player.surname || player.lastName || ""}`.trim() ||
    player.playerName ||
    "Player 2"
  );
}

function showDeciderWaitingOverlay(message) {
  let overlay = document.getElementById("deciderWaitingOverlay");

  if (!overlay) {
    overlay = document.createElement("div");
    overlay.id = "deciderWaitingOverlay";
    overlay.className = "onlineTurnOverlay deciderWaitingOverlay";
    overlay.innerHTML = `
      <div class="onlineTurnBox">
        <span class="inlineSpinner"></span>
        <strong id="deciderWaitingText"></strong>
      </div>
    `;
    els.startDeciderScreen.querySelector(".deciderShell").appendChild(overlay);
  }

  document.getElementById("deciderWaitingText").textContent = message;
  overlay.classList.remove("hidden");
}

function hideDeciderWaitingOverlay() {
  document.getElementById("deciderWaitingOverlay")?.classList.add("hidden");
}

function applyOnlineLobby(match) {
  STARTING_SCORE = match.settings.startScore;
  GAME_TYPE = match.settings.gameType;
  IN_MODE = match.settings.inMode;
  STATS_MODE = match.statsMode;
  MATCH_MODE = "online";

  setTogglePosition(
    els.matchModeSwitch,
    document.querySelector('#matchModeSwitch .toggleBtn[data-match-mode="online"]')
  );

  els.setupPlayerOneName.value = match.hostName || "Player 1";
  els.setupPlayerTwoName.value = match.guestName || "Player 2";

  if (els.guestPlayerOneName) {
    els.guestPlayerOneName.value = match.hostName || "Player 1";
  }

  if (els.guestPlayerTwoName) {
    els.guestPlayerTwoName.value = match.guestName || "Player 2";
    els.guestPlayerTwoName.disabled = true;
  }

  if (els.inviteOpponentSetupBtn) {
    els.inviteOpponentSetupBtn.classList.add("hidden");
  }

  els.statsModeText.textContent =
    STATS_MODE === "competitive"
      ? "Stats/Data will be stored for this game."
      : "Stats/Data won't be stored for this game.";

  onlineInviteAccepted = true;

  preloadImage(match.hostPhoto);
  preloadImage(match.guestPhoto);
  renderSetupPlayerCards();

  if (onlineRole === "guest") {
    els.startScorerGameBtn.textContent = "Waiting for opponent";
    els.startScorerGameBtn.disabled = true;
    els.startScorerGameBtn.classList.add("btnWaiting");
    lockLobbySettings(true);
  } else {
    els.startScorerGameBtn.textContent = "Start game";
    els.startScorerGameBtn.disabled = false;
    els.startScorerGameBtn.classList.remove("btnWaiting");
    lockLobbySettings(false);
  }

  if (!lobbyCountdownInterval) {
    startLobbyCountdown(60);
  }
}

function applyOnlineGame(match) {
  applyMatchSettings(match.settings);
  syncMainViews("game");

  if (window.innerWidth < 500) {
    enterScorerFullscreen();
  }

  MATCH_MODE = "online";
  const keys = onlinePlayerKeys(match);
  const p1Key = keys[0];
  const p2Key = keys[1];

  const p1 = match.game.players[p1Key];
  const p2 = match.game.players[p2Key];

  setVisiblePlayerNames(p1.name, p2.name, true);

  state.players[0].score = p1.score;
  state.players[1].score = p2.score;

  state.players[0].legs = p1.legs || 0;
  state.players[1].legs = p2.legs || 0;

  state.players[0].lastScore = p1.lastScore ?? "-";
  state.players[1].lastScore = p2.lastScore ?? "-";

  state.players[0].dartsThrown = p1.dartsThrown || 0;
  state.players[1].dartsThrown = p2.dartsThrown || 0;

  state.players[0].totalScored = p1.totalScored || 0;
  state.players[1].totalScored = p2.totalScored || 0;

  state.players[0].highScore = p1.highScore || 0;
  state.players[1].highScore = p2.highScore || 0;

  state.players[0].currentLegDarts = p1.currentLegDarts || 0;
  state.players[1].currentLegDarts = p2.currentLegDarts || 0;

  state.players[0].checkoutHits = p1.checkoutHits || 0;
  state.players[1].checkoutHits = p2.checkoutHits || 0;

  state.players[0].checkoutAttempts = p1.checkoutAttempts || 0;
  state.players[1].checkoutAttempts = p2.checkoutAttempts || 0;

  state.players[0].highestOut = p1.highestOut || 0;
  state.players[1].highestOut = p2.highestOut || 0;

  state.players[0].oneEightys = p1.oneEightys || 0;
  state.players[1].oneEightys = p2.oneEightys || 0;

  state.players[0].bullOuts = p1.bullOuts || 0;
  state.players[1].bullOuts = p2.bullOuts || 0;

  state.players[0].legDarts = p1.legDarts || [];
  state.players[1].legDarts = p2.legDarts || [];

  state.currentPlayer = match.game.currentPlayerKey === p2Key ? 1 : 0;

  els.setupCard.classList.add("hidden");
  els.startDeciderScreen.classList.add("hidden");
  els.scorerCard.classList.remove("hidden");

  const myKey = getCurrentPlayerKey();

  const isMyTurn = match.game.currentPlayerKey === myKey;
  const throwingName = playerName(state.currentPlayer);
  const lastCallout = match.game?.lastCallout;
  const editableVisit = match.game?.players?.[myKey]?.lastEditableVisit;
  const canEditLastOnlineScore =
    !match.reconnect && !isMyTurn &&
    editableVisit?.editSnapshot &&
    !editableVisit?.legWon;

  console.log("ONLINE DEBUG");
  console.log("onlineRole", onlineRole);
  console.log("currentPlayerKey", match.game.currentPlayerKey);
  console.log("hostPlayerKey", match.hostPlayerKey);
  console.log("guestPlayerKey", match.guestPlayerKey);
  console.log("getCurrentPlayerKey()", getCurrentPlayerKey());
  console.log("myKey", myKey);
  console.log("isMyTurn", isMyTurn);

  els.turnMessage.textContent = `${throwingName}'s turn`;

  if (els.onlineTurnOverlay) {
    els.onlineTurnOverlay.innerHTML = `
    <div class="onlineTurnBox">
      <span class="inlineSpinner"></span>
      <strong>${throwingName} is throwing...</strong>
      ${canEditLastOnlineScore
        ? `<button type="button" class="btn btnPrimary onlineEditScoreBtn" data-action="edit-online-score" aria-label="Edit last score" title="Edit last score"><span aria-hidden="true">✎</span> Edit last</button>`
        : '<span class="onlineEditScorePlaceholder" aria-hidden="true"></span>'}
    </div>
  `;

    els.onlineTurnOverlay.classList.toggle("hidden", isMyTurn);
  }

  syncVersusScoreControls();

  if (lastCallout?.id && lastCallout.id !== lastOnlineCalloutId) {
    lastOnlineCalloutId = lastCallout.id;
    lastOnlineCalloutAt = lastCallout.createdAt || null;
    playOnlineCallout(lastCallout, isMyTurn);
  }

  handleCheckoutPhotoNotification(match);
  render();
}

function showOnlineScoreEditToast(playerNameText, previousVisitScore, visitScore) {
  let toast = document.getElementById("onlineScoreEditToast");

  if (!toast) {
    toast = document.createElement("div");
    toast.id = "onlineScoreEditToast";
    toast.className = "onlineScoreEditToast hidden";
    document.body.appendChild(toast);
  }

  toast.innerHTML = `
    <div class="onlineScoreEditToastTitle">${playerNameText || "Player"} edited his last score</div>
    <div class="onlineScoreEditToastChange">
      <span class="onlineScoreEditOld">${previousVisitScore}</span>
      <span class="onlineScoreEditArrow">→</span>
      <span class="onlineScoreEditNew">${visitScore}</span>
    </div>
  `;
  toast.classList.remove("hidden");

  clearTimeout(showOnlineScoreEditToast.hideTimer);
  showOnlineScoreEditToast.hideTimer = setTimeout(() => {
    toast.classList.add("hidden");
  }, 2600);
}

function getCheckoutPhotoMessage(photo) {
  const name = photo.byName || "Player";
  const score = photo.previousScore || photo.visitScore || "";

  return photo.bullOut
    ? `${name} checked out ${score} with a bullseye!`
    : `${name} checked out ${score}!`;
}

async function clearCheckoutPhotoFromMatch(photoId, matchId = onlineMatchId) {
  if (!matchId || !photoId || !window.ONMLiveDarts) return;

  try {
    const { db, ref, runTransaction } = window.ONMLiveDarts;
    await runTransaction(ref(db, `onlineMatches/${matchId}/game/checkoutPhoto`),
      photo => photo?.id === photoId ? null : undefined, { applyLocally: false });
  } catch (err) {
    console.warn("Could not clear checkout photo:", err);
  }
}

function closeCheckoutPhotoOverlay({ clearRemote = true } = {}) {
  const photoId = els.checkoutPhotoOverlay?.dataset.photoId || "";

  els.checkoutPhotoOverlay?.classList.add("hidden");
  els.checkoutPhotoOverlay?.setAttribute("aria-hidden", "true");
  if (els.checkoutPhotoImage) els.checkoutPhotoImage.removeAttribute("src");
  if (els.checkoutPhotoOverlay) delete els.checkoutPhotoOverlay.dataset.photoId;
  if (clearRemote && photoId) void clearCheckoutPhotoFromMatch(photoId);
  if (photoId) showCompletedVersusResult();
}

async function sendCheckoutPhotoReaction(emoji) {
  const photoId = els.checkoutPhotoOverlay?.dataset.photoId;
  const matchId = onlineMatchId;
  if (!matchId || !photoId || !window.ONMLiveDarts) return;

  const { db, ref, runTransaction } = window.ONMLiveDarts;
  const user = window.ONMSession?.getUser?.() || loggedInUser || {};
  try {
    await runTransaction(ref(db, `onlineMatches/${matchId}/game/checkoutPhoto`), photo => {
      if (photo?.id !== photoId || photo.reaction) return;
      return { ...photo, reaction: {
        id: `reaction-${photoId}`, emoji, byName: getLoggedInFullName(user)
      } };
    }, { applyLocally: false });
    if (els.checkoutPhotoOverlay?.dataset.photoId === photoId) {
      closeCheckoutPhotoOverlay({ clearRemote: false });
    }
  } catch (err) {
    console.warn("Could not send checkout reaction:", err);
    showOnlineNotice("Could not send your reaction. Please try again.");
  }
}

function showCheckoutPhotoReactionToast(reaction) {
  let toast = document.getElementById("checkoutPhotoReactionToast");

  if (!toast) {
    toast = document.createElement("div");
    toast.id = "checkoutPhotoReactionToast";
    toast.className = "checkoutPhotoReactionToast hidden";
    document.body.appendChild(toast);
  }

  const emoji = reaction.emoji || "";

  toast.innerHTML = `
    <div class="checkoutPhotoReactionToastKicker">
      <span class="checkoutPhotoReactionToastIcon">📷</span>
      ${escapeHtml(reaction.byName || "Opponent")} reacted to your checkout
    </div>
    <div class="checkoutPhotoReactionToastBody">
      <span>${escapeHtml(emoji)}</span>
    </div>
  `;

  toast.classList.remove("hidden");

  clearTimeout(showCheckoutPhotoReactionToast.hideTimer);
  showCheckoutPhotoReactionToast.hideTimer = setTimeout(() => {
    toast.classList.add("hidden");
  }, 4200);
}

function showCheckoutPhotoOverlay(photo) {
  if (!photo?.imageData || !els.checkoutPhotoOverlay) return;

  const message = getCheckoutPhotoMessage(photo);

  els.checkoutPhotoOverlay.dataset.photoId = photo.id || "";
  if (els.checkoutPhotoTitle) els.checkoutPhotoTitle.textContent = "Checkout photo";
  if (els.checkoutPhotoText) els.checkoutPhotoText.textContent = message;
  if (els.checkoutPhotoImage) els.checkoutPhotoImage.src = photo.imageData;
  els.checkoutPhotoReactionBlock?.classList.remove("hidden");

  els.checkoutPhotoOverlay.classList.remove("hidden");
  els.checkoutPhotoOverlay.setAttribute("aria-hidden", "false");
}

function handleCheckoutPhotoNotification(match) {
  const photo = match.game?.checkoutPhoto;

  if (!photo?.id) return;

  if (Number(photo.expiresAt || 0) && Date.now() > Number(photo.expiresAt)) {
    clearCheckoutPhotoFromMatch(photo.id);
    return;
  }

  const myKey = getCurrentPlayerKey();

  if (photo.byKey === myKey) {
    const reaction = photo.reaction;

    if (reaction?.id && reaction.id !== lastCheckoutPhotoReactionId) {
      lastCheckoutPhotoReactionId = reaction.id;
      showCheckoutPhotoReactionToast(reaction);
    }

    return;
  }

  if (photo.id === lastCheckoutPhotoId) return;

  lastCheckoutPhotoId = photo.id;
  showCheckoutPhotoOverlay(photo);
}

function playOnlineCallout(lastCallout, isMyTurn) {
  clearDartAudioQueue();

  if (lastCallout.type === "scoreEdit") {
    showOnlineScoreEditToast(
      lastCallout.playerName,
      lastCallout.previousVisitScore,
      lastCallout.visitScore
    );
    if (!isDartAudioSuppressed()) {
      playDartCallout("correction.m4a");
      announceDartVisit(lastCallout.visitScore);
    }
    return;
  }

  if (lastCallout.type === "gameShot" || lastCallout.type === "matchShot") {
    dartAudioSuppressedUntil = 0;
    if (lastCallout.checkoutPhoto) playDartCallout("checkout-camera.wav");
    playDartCallout(lastCallout.type === "matchShot" ? "match-shot.mp3" : "game-shot.mp3");
    if (lastCallout.bullOut) playDartCallout("bull-out.mp3");
    if (lastCallout.type === "matchShot" && lastCallout.winnerKey) announceMatchResultForMe(lastCallout.winnerKey);
  } else if (!isDartAudioSuppressed()) {
    announceVisitAndRequire(
      lastCallout.visitScore,
      isMyTurn ? lastCallout.requiredScore : null
    );

    if (lastCallout.finishHim) {
      playDartCallout("finish-him.mp3");
    }
  }
}

function lockLobbySettings(locked) {
  document
    .querySelectorAll("#matchModeSwitch button, #statsModeSwitch button, #bestFirstToggle button, #legsUpBtn, #legsDownBtn, #startScoreSwitch button, #inModeSwitch button")
    .forEach(btn => {
      btn.disabled = locked;
    });
}

function showOnlineNotice(message, title = "Online match") {
  let overlay = document.getElementById("onlineNoticeOverlay");

  if (!overlay) {
    overlay = document.createElement("div");
    overlay.id = "onlineNoticeOverlay";
    overlay.className = "modalOverlay";
    overlay.innerHTML = `
      <div class="modalCard">
        <div class="modalHeader">
          <div class="modalTitle">Online match</div>
        </div>
        <div class="modalBody">
          <p id="onlineNoticeText"></p>
          <button id="onlineNoticeOkBtn" type="button" class="btn btnPrimary">
            OK
          </button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    document.getElementById("onlineNoticeOkBtn").addEventListener("click", () => {
      overlay.classList.add("hidden");
      overlay.setAttribute("aria-hidden", "true");
    });
  }

  document.getElementById("onlineNoticeText").textContent = message;
  overlay.querySelector(".modalTitle").textContent = title;
  overlay.classList.remove("hidden");
  overlay.setAttribute("aria-hidden", "false");
}

function showSetupMessage(message) {
  els.setupPlayerErrorMsg.textContent = message;
  els.setupPlayerErrorMsg.classList.remove("hidden");

  setTimeout(() => {
    els.setupPlayerErrorMsg.classList.add("hidden");
    els.playerTwoNameField.classList.remove("hasError");
  }, 2500);
}

function updateSetupPlayerMode() {
  const requiresLogin = MATCH_MODE === "online";

  if (requiresLogin && !loggedInUser) {
    els.guestPlayersSetup?.classList.add("hidden");
    els.loginRequiredSetup?.classList.remove("hidden");
    els.startScorerGameBtn.textContent = "Log in / Register";
    els.startScorerGameBtn.disabled = false;
    return;
  }

  els.loginRequiredSetup?.classList.add("hidden");
  els.guestPlayersSetup?.classList.remove("hidden");

  if (loggedInUser && onlineRole !== "guest") {
    els.setupPlayerOneName.value = getLoggedInFullName(loggedInUser);
  }

  if (onlineRole === "guest") {
    els.startScorerGameBtn.textContent = "Waiting for opponent";
    els.startScorerGameBtn.disabled = true;
    els.startScorerGameBtn.classList.add("waitingBtn");
    lockLobbySettings(true);
    renderSetupPlayerCards();
    return;
  }

  els.startScorerGameBtn.disabled = false;
  els.startScorerGameBtn.classList.remove("waitingBtn");
  els.startScorerGameBtn.textContent = "Start game";
  lockLobbySettings(false);

  renderSetupPlayerCards();
}

function preventFullscreenScroll(event) {
  if (!document.body.classList.contains("scorer-fullscreen")) return;

  if (
    event.target.closest("#leaderboardView") ||
    event.target.closest(".keypad") ||
    event.target.closest("button") ||
    event.target.closest(".modalOverlay") ||
    event.target.closest(".checkoutOverlay")
  ) {
    return;
  }

  event.preventDefault();
}

document.addEventListener("touchmove", preventFullscreenScroll, { passive: false });

function isInsideActiveMatch() {
  const scorerVisible =
    document.querySelector(".scorerCard") &&
    !document.querySelector(".scorerCard").classList.contains("hidden");

  const readyLobbyVisible =
    document.getElementById("competitiveReadyOverlay") &&
    !document.getElementById("competitiveReadyOverlay").classList.contains("hidden");

  const deciderVisible =
    document.getElementById("startDeciderScreen") &&
    !document.getElementById("startDeciderScreen").classList.contains("hidden");

  return Boolean(
    scorerVisible ||
    readyLobbyVisible ||
    deciderVisible
  );
}

async function loadLoggedInPlayer(user) {
  console.log("[DART DEBUG] loadLoggedInPlayer user:", user);
  console.log("[DART DEBUG] guestPlayerOneName:", els.guestPlayerOneName);
  console.log("[DART DEBUG] setupPlayerOneName:", els.setupPlayerOneName);

  const displayName = getLoggedInFullName(user);

  if (PAGE_MODE === "casual") {
    els.setupCard?.classList.remove("hidden");
  } else {
    els.setupCard?.classList.add("hidden");
  }

  if (els.guestPlayerOneName) {
    els.guestPlayerOneName.value = displayName;
  } else {
    console.warn("[DART DEBUG] #guestPlayerOneName not currently in DOM yet. Skipping.");
  }

  if (PAGE_MODE === "casual") {
    MATCH_MODE = "local";
    STATS_MODE = "casual";
  } else {
    MATCH_MODE = "online";
    STATS_MODE = "competitive";
  }

  window.STATS_MODE = STATS_MODE;

  const localBtn = document.querySelector('#matchModeSwitch .toggleBtn[data-match-mode="local"]');
  const casualBtn = document.querySelector('#statsModeSwitch .toggleBtn[data-stats-mode="casual"]');

  console.log("[DART DEBUG] localBtn:", localBtn);
  console.log("[DART DEBUG] casualBtn:", casualBtn);

  const onlineBtn = document.querySelector('#matchModeSwitch .toggleBtn[data-match-mode="online"]');
  const competitiveBtn = document.querySelector('#statsModeSwitch .toggleBtn[data-stats-mode="competitive"]');

  if (PAGE_MODE === "casual") {
    if (localBtn) setTogglePosition(els.matchModeSwitch, localBtn);
    if (casualBtn) setTogglePosition(els.statsModeSwitch, casualBtn);
  } else {
    if (onlineBtn) setTogglePosition(els.matchModeSwitch, onlineBtn);
    if (competitiveBtn) setTogglePosition(els.statsModeSwitch, competitiveBtn);
  }

  if (els.statsModeText) {
    els.statsModeText.textContent = "Stats/Data won't be stored for this game.";
  }

  updateSetupPlayerMode();

  console.log("[DART DEBUG] loadLoggedInPlayer complete");
}

if (window.ONMLiveDarts) {
  initDartScorerAuth();
} else {
  window.addEventListener("onmLiveDartsReady", initDartScorerAuth, { once: true });
}

function syncMainViews(activeView) {
  if (activeView === "leaderboard" && document.body.classList.contains("scorer-fullscreen")) exitScorerFullscreen();
  const leaderboardView = document.getElementById("leaderboardView");

  els.setupCard?.classList.toggle("hidden", activeView !== "setup");
  els.scorerCard?.classList.toggle("hidden", activeView !== "game");
  els.startDeciderScreen?.classList.toggle("hidden", activeView !== "decider");
  leaderboardView?.classList.toggle("hidden", activeView !== "leaderboard");

  els.competitiveReadyOverlay?.classList.toggle("hidden", activeView !== "readyLobby");
  els.competitiveReadyOverlay?.setAttribute(
    "aria-hidden",
    activeView === "readyLobby" ? "false" : "true"
  );
}

function returnToCorrectDartHome() {
  const isMOLGame =
    MATCH_MODE === "online" ||
    STATS_MODE === "competitive" ||
    onlineMatchId;

  newGame();

  els.scorerCard?.classList.add("hidden");
  els.startDeciderScreen?.classList.add("hidden");
  els.competitiveReadyOverlay?.classList.add("hidden");

  if (isMOLGame) {
    els.setupCard?.classList.add("hidden");
    document.getElementById("leaderboardView")?.classList.remove("hidden");

    document.getElementById("leaderboardTabBtn")?.classList.add("active");
    document.getElementById("playTabBtn")?.classList.remove("active");

    loadLeaderboard();
  } else {
    document.getElementById("leaderboardView")?.classList.add("hidden");
    els.setupCard?.classList.remove("hidden");

    document.getElementById("playTabBtn")?.classList.add("active");
    document.getElementById("leaderboardTabBtn")?.classList.remove("active");
  }

  if (window.innerWidth < 500) {
    exitScorerFullscreen();
  }
}

function showPlayTab() {

  els.playTabBtn?.classList.add("active");
  els.leaderboardTabBtn?.classList.remove("active");

  if (!els.scorerCard?.classList.contains("hidden")) {
    syncMainViews("game");
    return;
  }

  if (!els.startDeciderScreen?.classList.contains("hidden")) {
    syncMainViews("decider");
    return;
  }

  fullyStopDartAudio();
  syncMainViews("setup");
}


function showLeaderboardTab() {
  document.getElementById("leaderboardView")
    ?.classList.remove("hidden");

  els.leaderboardTabBtn?.classList.add("active");
  els.playTabBtn?.classList.remove("active");
  els.setupCard?.classList.add("hidden");
  els.scorerCard?.classList.add("hidden");
  els.startDeciderScreen?.classList.add("hidden");
  els.competitiveReadyOverlay?.classList.add("hidden");
  els.molVictoryOverlay?.classList.add("hidden");

  loadLeaderboard();
}

document.getElementById("leagueResumeMatchBtn")?.addEventListener("click", async () => {
  prepareVersusCalloutAudio();
  const button = document.getElementById("leagueResumeMatchBtn");

  if (button) {
    button.disabled = true;
    button.innerHTML = `<span class="btnSpinner"></span> Opening`;
  }

  try {
    if (!(await restoreOnlineSession()) && !onlineMatchId) {
      hideLeagueResumePrompt();
      showOnlineNotice("That online match is no longer available.");
      initialisePageModeView();
    }
  } catch (err) {
    console.warn("Could not rejoin match:", err);
    if (!onlineMatchId || onlineClockMatchId !== onlineMatchId) {
      showOnlineNotice("Could not rejoin the match. Please try again.");
    }
  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = "Rejoin game";
    }
  }
});

document.querySelectorAll(".molStatsDot").forEach((dot, index) => {
  dot.addEventListener("click", () => {
    setMolStatsPage(index);
  });
});

els.molStatsTrack?.addEventListener("touchstart", event => {
  const touch = event.touches[0];
  molStatsTouchStartX = touch.clientX;
  molStatsTouchStartY = touch.clientY;
}, { passive: true });

els.molStatsTrack?.addEventListener("touchend", event => {
  const touch = event.changedTouches[0];
  handleMolStatsSwipeEnd(touch.clientX, touch.clientY);
}, { passive: true });

els.molStatsTrack?.addEventListener("pointerdown", event => {
  if (event.pointerType === "mouse") return;
  molStatsTouchStartX = event.clientX;
  molStatsTouchStartY = event.clientY;
});

els.molStatsTrack?.addEventListener("pointerup", event => {
  if (event.pointerType === "mouse") return;
  handleMolStatsSwipeEnd(event.clientX, event.clientY);
});

if (params.get("testVictory") === "1") {
  setTimeout(() => {
    window.testMolVictoryScreen?.();
  }, 700);
}

if (params.get("testCasualVictory") === "1") {
  setTimeout(() => {
    window.testCasualVictoryScreen?.();
  }, 700);
}

function initialisePageModeView() {
  if (BOT_MODE || TOURNAMENT_MODE) return;
  const title = document.getElementById("screenTitleText");

  if (PAGE_MODE === "casual") {
    if (title) title.textContent = "Casual Dart Scorer";

    MATCH_MODE = "local";
    STATS_MODE = "casual";
    window.STATS_MODE = STATS_MODE;

    fullyStopDartAudio();
    syncMainViews("setup");
    document.getElementById("leaderboardLoginPrompt")?.classList.add("hidden");

    updateSetupPlayerMode();
    return;
  }

  if (title) title.textContent = "Monsters Versus";

  MATCH_MODE = "online";
  STATS_MODE = "competitive";
  window.STATS_MODE = STATS_MODE;

  fullyStopDartAudio();
  syncMainViews("leaderboard");
  document.getElementById("leaderboardLoginPrompt")?.classList.add("hidden");

  loadLeaderboard();
}

function getLeaderboardPlayerName(player) {
  return (
    player.name ||
    player.fullName ||
    player.playerName ||
    player.linkedPlayerName ||
    "Player"
  );
}

function formatStreak(streak) {
  const value = Number(streak || 0);
  return value > 0 ? `${value} 🔥` : "";
}

function canInviteVersusStatus(status) {
  return status === "online" || status === "monster-bot";
}

function getMonthlyVersusMatches(now) {
  const { monthKey } = window.ONMVersusChallenges;
  const { matchTime } = window.ONMVersusPlayers;
  const month = monthKey(now);
  return currentVersusMatches.filter(match => {
    const time = matchTime(match);
    return time !== null && monthKey(time) === month;
  });
}

function renderVersusSummaryStats(profile, playerKey) {
  const engine = window.ONMVersusChallenges;
  const monthly = versusSummaryPeriod === "monthly";
  const now = Date.now();
  const stats = engine && versusMatchHistoryAvailable
    ? window.ONMVersusPlayers.players([profile ?? { playerKey }], monthly ? getMonthlyVersusMatches(now) : currentVersusMatches)
      .find(player => player.playerKey === playerKey)
    : profile;
  const challenges = engine && versusRankingInvites && versusMatchHistoryAvailable
    ? engine.challengesFor(playerKey, currentVersusMatches, versusRankingInvites, now)
    : null;
  const values = {
    Challenges: (monthly ? challenges?.completed : challenges?.totalCompleted) ?? "—",
    Wins: stats?.wins ?? "—",
    Average: stats?.average ?? "—",
    FastestLeg: stats?.fastestLeg ? `${stats.fastestLeg} darts` : "—",
    "180s": stats?.oneEightys ?? "—",
    Bulls: stats?.bullOuts ?? "—",
    HighestOut: stats?.highestOut ?? "—",
    TonPlus: stats?.tonPlusIncomplete ? `${stats.tonPlusOuts}+` : stats?.tonPlusOuts ?? "—"
  };
  for (const [name, value] of Object.entries(values)) {
    const stat = document.getElementById(`versusYour${name}`);
    if (stat) stat.textContent = value;
  }
}

document.querySelectorAll("[data-versus-summary-period]").forEach(button => {
  button.addEventListener("click", () => {
    versusSummaryPeriod = button.dataset.versusSummaryPeriod;
    document.querySelectorAll("[data-versus-summary-period]").forEach(tab =>
      tab.setAttribute("aria-pressed", String(tab === button)));
    renderVersusSummaryStats(currentLeagueProfile, getCurrentPlayerKey());
  });
});

function renderVersusRankings(players, myKey) {
  const challengeEngine = window.ONMVersusChallenges;
  const board = document.getElementById("versusLeaderboardRows");
  if (!challengeEngine || !board) return;
  if (!myKey || !versusRankingInvites) {
    board.textContent = myKey ? "Loading challenge rankings…" : "Log in to view the leaderboard.";
    return;
  }

  const now = Date.now();
  const { players: getStats, matchTime } = window.ONMVersusPlayers;
  const scores = new Map(players.map(player => [player.playerKey,
    challengeEngine.challengesFor(player.playerKey, currentVersusMatches, versusRankingInvites, now)]));
  const picker = document.getElementById("versusRankingPeriod");
  const months = new Set([challengeEngine.monthKey(now)]);
  for (const match of currentVersusMatches) {
    const time = matchTime(match);
    if (match.matchMode === "online" && time !== null && time <= now) months.add(challengeEngine.monthKey(time));
  }
  for (const score of scores.values()) Object.keys(score.byMonth || {}).forEach(month => months.add(month));
  const period = months.has(picker?.value) ? picker.value : "all";
  if (picker) {
    const label = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
    picker.innerHTML = '<option value="all">All time</option>' + [...months].sort().reverse().map(month =>
      `<option value="${month}">${label.format(new Date(month + "-01T12:00:00Z"))}</option>`).join("");
    picker.value = period;
  }
  const filtered = period === "all" ? null : currentVersusMatches.filter(match => {
    const time = matchTime(match);
    return time !== null && time <= now && challengeEngine.monthKey(time) === period;
  });
  const monthlyStats = filtered && new Map(getStats(players, filtered).map(player => [player.playerKey, player]));
  function table() {
    const entries = players.map(profile => {
      const stats = monthlyStats ? monthlyStats.get(profile.playerKey) : profile;
      const score = scores.get(profile.playerKey);
      const completed = monthlyStats ? score.byMonth?.[period] || 0 : score.totalCompleted;
      return { profile, stats, completed };
    }).filter(({ stats }) => stats?.played)
      .sort((a, b) => Number(b.stats.average || 0) - Number(a.stats.average || 0) ||
        b.stats.wins - a.stats.wins || b.completed - a.completed ||
        a.profile.playerName.localeCompare(b.profile.playerName));
    const prompt = entries.some(({ profile }) => profile.playerKey === myKey)
      ? "" : '<p class="versusEmpty">Play a game to enter the leaderboard.</p>';
    if (!entries.length) return prompt;
    return `${prompt}<div class="versusRankingScroll"><table class="versusMonthlyTable versusRankingTable">
      <thead><tr><th scope="col">Rank</th><th scope="col">Player</th>
        <th scope="col">Wins</th><th scope="col">Streak</th><th scope="col" aria-sort="descending">Average</th><th scope="col">Challenges</th></tr></thead>
      <tbody>${entries.map(({ profile, stats, completed }, index) => {
        const photo = getPlayerPhotoField(profile);
        const src = /^(https?:\/\/|\/?(?:images|graphics)\/)/i.test(photo) ? photo : "graphics/logoWoText.png";
        const flag = profile.nationality ? leaderboardFlag(profile.nationality) : "";
        return `<tr><td>${index + 1}</td>
          <th scope="row"><span class="versusRankingPlayer"><img class="versusAvatar" src="${escapeHtml(src)}" alt="" loading="lazy">
            <span class="versusRankingName" title="${escapeHtml(profile.playerName)}">${escapeHtml(profile.playerName)}</span>
            ${flag ? `<span role="img" aria-label="${escapeHtml(profile.nationality)}">${escapeHtml(flag)}</span>` : ""}</span></th>
          <td>${stats.wins ?? "—"}</td><td>${escapeHtml(formatStreak(stats.winStreak))}</td>
          <td>${escapeHtml(stats.average ?? "—")}</td>
          <td><strong>${completed}</strong></td></tr>`;
      }).join("")}</tbody>
    </table></div>`;
  }
  board.innerHTML = table();
}

document.getElementById("versusRankingPeriod")?.addEventListener?.("change", () => {
  renderVersusRankings(window.currentLeaderboardPlayers || [], getCurrentPlayerKey());
});

function renderLeaderboard(players = []) {
  const rowsEl=document.getElementById("leaderboardRows");if(!rowsEl)return;
  const currentUser=window.ONMSession?.getUser?.()||loggedInUser,myKey=getCurrentPlayerKey();
  const me = players.find(player => player.playerKey === myKey) || null;
  currentLeagueProfile = me;
  const summary = document.getElementById("versusYourStats");
  const setSummaryText = (id, value) => {
    const element = document.getElementById(id);
    if (element) element.textContent = value;
  };
  summary?.classList.toggle("hidden", !currentUser);
  if (currentUser) {
    const photo = document.getElementById("versusYourPhoto");
    const image = getPlayerPhotoField(me) || getPlayerPhotoField(currentUser);
    const photoSrc = image || "graphics/logoWoText.png";
    if (photo && photo.getAttribute("src") !== photoSrc) {
      photo.onerror = () => {
        photo.onerror = null;
        photo.src = "graphics/logoWoText.png";
      };
      photo.src = photoSrc;
    }
    setSummaryText("versusYourName", getLoggedInFullName(currentUser));
    const nationality = getPlayerNationality(currentUser) || me?.nationality;
    setSummaryText("versusYourFlag", leaderboardFlag(nationality));
    renderVersusSummaryStats(me, myKey);
  }
  const hasHistory = Boolean(currentUser && getVersusMatchHistory().length);
  document.getElementById("openGameHistoryBtn")?.classList.toggle("hidden", !hasHistory);
  function playerAvatar(player) {
    const image = getPlayerPhotoField(player);
    const src = /^(https?:\/\/|\/?(?:images|graphics)\/)/i.test(image) ? image : "graphics/logoWoText.png";
    return `<img class="versusAvatar" src="${escapeHtml(src)}" alt="" loading="lazy">`;
  }

  renderVersusRankings(players, myKey);
  const board = document.getElementById("versusLeaderboardRows");
  const opponents = players.filter(player => player.playerKey !== myKey);
  const connected = opponents.filter(player => ["online", "playing", "monster-bot"].includes(player.status));
  const offline = opponents.filter(player => player.status === "offline").sort((a, b) =>
    Number(b.played > 0) - Number(a.played > 0) ||
    (a.playerName || "").localeCompare(b.playerName || "", "en", { sensitivity: "base" }));
  const unknown = opponents.some(player => player.status === "unknown");
  const canSelect = player => currentUser && player.playerKey !== myKey;
  if (!players.some(player => canSelect(player) && player.playerKey === selectedVersusPlayerKey)) {
    selectedVersusPlayerKey = "";
    selectedVersusPlayerWasOnline = false;
  }

  function card(player) {
    const name = escapeHtml(player.playerName || "Player");
    const nationality = player.nationality || "";
    const flag = nationality ? leaderboardFlag(nationality) : "";
    const status = player.status === "offline" ? "Offline" : "Online";
    const activity = { playing: "In-game", "monster-bot": "Monster Bot" }[player.status];
    const identity = `<span class="versusPresenceDot${status === "Online" ? " isOnline" : ""}" role="img" aria-label="${status}"></span><strong>${name}</strong>${flag ? ` <span role="img" aria-label="${escapeHtml(nationality)}">${escapeHtml(flag)}</span>` : ""}
      ${activity ? `<small class="versusPlaying">${activity}</small>` : ""}`;
    const content = `<span class="versusPlayerHeading">${playerAvatar(player)}<span class="versusIdentity">${identity}</span></span>
      ${player.average == null ? "" : `<span class="versusAverage">${escapeHtml(player.average)} <small>avg</small></span>`}`;
    if (!canSelect(player)) return `<div class="versusPlayer">${content}</div>`;
    const key = escapeHtml(player.playerKey);
    const selected = player.playerKey === selectedVersusPlayerKey;
    return `<button type="button" class="versusPlayer" data-versus-player="${key}" aria-pressed="${selected}">${content}</button>`;
  }

  const playerGrid = (group, empty) =>
    `<div class="versusGrid">${group.length ? group.map(card).join("") : `<p class="versusEmpty">${empty}</p>`}</div>`;
  const offlineWasOpen = rowsEl.querySelector?.(".versusOfflineSection")?.open ?? false;
  rowsEl.innerHTML = unknown
    ? '<div class="versusEmpty">Player availability couldn’t be loaded. Please try Refresh.</div>'
    : `<section class="versusSection"><h3>Online <span class="versusSectionCount">${connected.length}</span></h3>${playerGrid(connected, "No players online.")}</section>
       <details class="versusSection versusOfflineSection"${offlineWasOpen ? " open" : ""}>
         <summary>Offline <span class="versusSectionCount">${offline.length}</span> <span class="versusBoardChevron" aria-hidden="true"></span></summary>
         ${playerGrid(offline, "No offline players.")}
       </details>`;

  [rowsEl, board].forEach(container => {
    container?.querySelectorAll("img.versusAvatar").forEach(photo => {
      photo.addEventListener("error", () => { photo.src = "graphics/logoWoText.png"; }, { once: true });
    });
  });
  const dock = document.getElementById("versusInviteDock");
  const invite = document.getElementById("versusInviteSelected");
  const selectedPlayer = () => opponents.find(player => player.playerKey === selectedVersusPlayerKey);
  const syncInvite = () => {
    const player = selectedPlayer();
    dock.hidden = !player;
    invite.disabled = !canInviteVersusStatus(player?.status);
    if (!invite.disabled) selectedVersusPlayerWasOnline = true;
    const becameUnavailable = player && selectedVersusPlayerWasOnline && invite.disabled;
    invite.textContent = becameUnavailable ? "Challenge unavailable" :
      player ? `Challenge ${player.playerName || "player"}` : "Challenge";
  };
  syncInvite();
  invite.onclick = async () => {
    const player = selectedPlayer();
    if (!player || invite.disabled) return;
    invite.disabled = true;
    try {
      const online = await isPlayerOnline(player.playerKey);
      if (selectedPlayer() !== player) return;
      if (!online) {
        player.status = "offline";
        showOnlineNotice("This player is no longer online.", "Challenge unavailable");
      } else {
        openCompetitiveInviteFlow(player.playerKey);
      }
    } catch {
      if (selectedPlayer() === player) showOnlineNotice("Could not check whether this player is online.", "Challenge unavailable");
    } finally {
      if (selectedPlayer() === player) syncInvite();
    }
  };
  const playerButtons = rowsEl.querySelectorAll("[data-versus-player]");
  playerButtons.forEach(button => {
    let touchStart;
    let scrolled = false;
    button.addEventListener("pointerdown", event => {
      scrolled = false;
      touchStart = event.pointerType === "touch" ? { x: event.clientX, y: event.clientY } : null;
    });
    button.addEventListener("pointermove", event => {
      if (touchStart && Math.hypot(event.clientX - touchStart.x, event.clientY - touchStart.y) > 8) scrolled = true;
    });
    button.addEventListener("pointercancel", () => { scrolled = true; });
    button.addEventListener("click", event => {
      if (scrolled && event?.detail !== 0) return;
      selectedVersusPlayerKey = button.dataset.versusPlayer === selectedVersusPlayerKey ? "" : button.dataset.versusPlayer;
      selectedVersusPlayerWasOnline = canInviteVersusStatus(selectedPlayer()?.status);
      playerButtons.forEach(cardButton => {
        cardButton.setAttribute("aria-pressed", String(cardButton.dataset.versusPlayer === selectedVersusPlayerKey));
      });
      syncInvite();
    });
  });
}

async function loadExpandedPlayerStats(row) {
  const details = row.querySelector(".leaderboardDetails");
  const playerKey = row.dataset.playerKey;
  const playerName = row.dataset.playerName;

  details.innerHTML = `
    ${Array.from({ length: 8 }).map(() => `
      <div class="leaderboardDetailStat leaderboardStatSkeleton">
        <strong>&nbsp;</strong>
        <span>&nbsp;</span>
      </div>
    `).join("")}
  `;

  try {
    const result = await postDartMatch({
      action: "getUserStats",
      linkedPlayerName: playerName,
      linkedPlayerKey: playerKey
    });

    console.log("[VOTE DEBUG]", result);

    if (!result.success) {
      details.innerHTML = `<div class="leaderboardEmpty">Could not load stats.</div>`;
      return;
    }

    const stats = result.stats || {};

    details.innerHTML = `
      <div class="leaderboardDetailStat">
        <strong>${stats.winRate || "0%"}</strong>
        <span>Win %</span>
      </div>
      <div class="leaderboardDetailStat">
        <strong>${stats.legsFA || "0/0"}</strong>
        <span>Legs F/A</span>
      </div>
      <div class="leaderboardDetailStat">
        <strong>${stats.average || "0.00"}</strong>
        <span>Average</span>
      </div>
      <div class="leaderboardDetailStat">
        <strong>${stats.checkoutRate || "0.00%"}</strong>
        <span>Checkout %</span>
      </div>
      <div class="leaderboardDetailStat">
        <strong>${stats.oneEightys || 0}</strong>
        <span>180s</span>
      </div>
      <div class="leaderboardDetailStat">
        <strong>${stats.bullOuts || 0}</strong>
        <span>Bulls</span>
      </div>
      <div class="leaderboardDetailStat">
        <strong>${stats.highestOut || "-"}</strong>
        <span>Highest out</span>
      </div>
      <div class="leaderboardDetailStat">
        <strong>${stats.bestLeg || "-"}</strong>
        <span>Best leg</span>
      </div>
    `;
  } catch (err) {
    console.warn("Could not load expanded player stats:", err);
    details.innerHTML = `<div class="leaderboardEmpty">Could not connect to stats.</div>`;
  }
}

function escapeHtml(value = "") {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function formatLeagueMatchDate(value, { compact = false } = {}) {
  if (!value) return "";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  return date.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    ...(!compact && { year: "numeric" }),
    hour: "2-digit",
    minute: "2-digit"
  });
}

function closeLeagueInfoModal() {
  const overlay = document.getElementById("leagueInfoOverlay");
  overlay?.classList.add("hidden");
  overlay?.setAttribute("aria-hidden", "true");
}

function openLeagueInfoModal(title, bodyHtml) {
  let overlay = document.getElementById("leagueInfoOverlay");

  if (!overlay) {
    overlay = document.createElement("div");
    overlay.id = "leagueInfoOverlay";
    overlay.className = "modalOverlay hidden";
    overlay.setAttribute("aria-hidden", "true");
    overlay.innerHTML = `
      <div class="modalCard leagueInfoModalCard">
        <div class="modalHeader">
          <div class="modalTitle" id="leagueInfoTitle"></div>
          <button id="closeLeagueInfoBtn" class="modalClose" type="button">✕</button>
        </div>
        <div class="modalBody" id="leagueInfoBody"></div>
      </div>
    `;
    document.body.appendChild(overlay);

    overlay.addEventListener("click", event => {
      if (event.target === overlay) closeLeagueInfoModal();
    });
    overlay.querySelector("#closeLeagueInfoBtn")?.addEventListener("click", closeLeagueInfoModal);
  }

  overlay.querySelector("#leagueInfoTitle").textContent = title;
  overlay.querySelector("#leagueInfoBody").innerHTML = bodyHtml;
  overlay.classList.remove("hidden");
  overlay.setAttribute("aria-hidden", "false");
}

function getVersusMatchHistory() {
  const myKey = getCurrentPlayerKey();
  if (!myKey) return [];
  const results = new Map();
  const legacy = currentLeagueProfile?.matchHistory || [];
  for (const match of [currentLeagueProfile?.lastMatch, ...legacy]) {
    if (match?.matchId) results.set(match.matchId, match);
  }
  for (const match of currentVersusMatches) {
    if (match.matchMode === "online" && match.matchId &&
        [match.playerOneId, match.playerTwoId].includes(myKey)) {
      results.set(match.matchId, match);
    }
  }
  return [...results.values()].sort((a, b) =>
    new Date(b.dateTime || b.completedAt || 0) - new Date(a.dateTime || a.completedAt || 0));
}

function buildVersusHistoryResult(match) {
  const profiles = window.currentLeaderboardPlayers || [];
  const noMovement = { text: "", className: "" };
  function player(key, name, legs, won, stats, photo, nationality) {
    const profile = profiles.find(item => item.playerKey === key);
    return {
      key, name: name || profile?.playerName || "Player", legs, isWinner: won, stats,
      photo: photo || profile?.photo || "graphics/logoWoText.png",
      nationality: nationality || profile?.nationality || "",
      rankMove: noMovement, ratingMove: noMovement
    };
  }
  if (match.matchMode === "online") {
    const fromSaved = prefix => {
      const get = field => match[prefix + field];
      const dartCount = field => Number(get(field)) > 0 ? `${Number(get(field))} darts` : "-";
      return player(get("Id"), get("Name"), Number(get("Legs") || 0),
        String(get("Won")).toLowerCase() === "true", {
          average: Number(get("3DartAvg") || 0).toFixed(2),
          firstNineAvg: Number(get("First9Avg") || 0).toFixed(2),
          checkouts: `${Number(get("CheckoutsHit") || 0)}/${Number(get("CheckoutAttempts") || 0)}`,
          checkoutRate: `${Number(get("CheckoutRate") || 0).toFixed(2)}%`,
          highestOut: get("HighestOut") || "-", highScore: get("HighScore") || "-",
          bestLeg: dartCount("BestLeg"), worstLeg: dartCount("WorstLeg"),
          oneEightys: get("180s") || 0, bullOuts: get("BullOuts") || 0
        }, get("Photo"), get("Nationality"));
    };
    return {
      mode: "history", dateTime: match.dateTime, forfeitByKey: match.forfeitByKey,
      title: `${match.startScore || 501} · ${getMatchFormatLabel(match.gameType || "bestOf", Number(match.legsCount || 3))}`,
      players: [fromSaved("playerOne"), fromSaved("playerTwo")]
    };
  }
  const labels = {
    "3-dart avg.": "average", "First 9 avg.": "firstNineAvg", Checkouts: "checkouts",
    "Checkout rate": "checkoutRate", "Highest out": "highestOut", "High score": "highScore",
    "Best leg": "bestLeg", "Worst leg": "worstLeg", "180s": "oneEightys", "Bull-outs": "bullOuts"
  };
  const legacyStats = index => {
    const stats = Object.fromEntries((match.statsRows || []).filter(row => labels[row[0]])
      .map(row => [labels[row[0]], row[index]]));
    if (!/^\d+\/\d+$/.test(stats.checkouts || "")) stats.checkouts = "0/0";
    return stats;
  };
  const [mine = 0, theirs = 0] = String(match.score || "").split("-").map(Number);
  return {
    mode: "history", dateTime: match.completedAt, title: match.format || "Versus",
    players: [
      player(getCurrentPlayerKey(), match.playerName, mine, match.won, legacyStats(1)),
      player(match.opponentKey, match.opponentName, theirs, !match.won, legacyStats(2))
    ]
  };
}

function openLeagueHistory() {
  const history = getVersusMatchHistory();
  if (!history.length) {
    openLeagueInfoModal("Game history", '<div class="leaderboardEmpty">No game history available yet.</div>');
    return;
  }

  const myKey = getCurrentPlayerKey();
  openLeagueInfoModal("Game history", `
    <div class="leagueHistoryList">
      ${history.map((match, index) => {
        const result = buildVersusHistoryResult(match);
        const me = result.players.find(player => player.key === myKey);
        const opponent = result.players.find(player => player.key !== myKey);
        return `<div class="leagueHistoryItem">
          <div>
            <strong class="leagueHistoryOpponent">${escapeHtml(opponent?.name || "Opponent")}</strong>
            <div class="leagueHistoryResult"><span class="leagueHistoryScore">${me?.legs ?? 0}–${opponent?.legs ?? 0}</span><span class="leagueHistoryOutcome ${me?.isWinner ? "win" : "loss"}">${result.forfeitByKey ? (me?.isWinner ? "Win by forfeit" : "Loss by forfeit") : me?.isWinner ? "Win" : "Loss"}</span></div>
            <small>${escapeHtml(result.title)} · ${escapeHtml(formatLeagueMatchDate(result.dateTime))}</small>
          </div>
          <button type="button" class="btn btnGhost leagueHistoryStatsBtn" data-history-index="${index}" aria-label="Stats vs ${escapeHtml(opponent?.name || "Opponent")}">Stats</button>
        </div>`;
      }).join("")}
    </div>
  `);

  const overlay = document.getElementById("leagueInfoOverlay");
  overlay?.querySelectorAll("[data-history-index]").forEach(button => {
    button.addEventListener("click", () => {
      overlay.querySelector("[data-history-selected]")?.removeAttribute("data-history-selected");
      button.setAttribute("data-history-selected", "");
      openMolVictoryScreen(buildVersusHistoryResult(history[Number(button.dataset.historyIndex)]));
      els.molVictoryCloseBtn.textContent = "Back to history";
      els.molVictoryCloseBtn.focus({ preventScroll: true });
      overlay.inert = true;
      overlay.setAttribute("aria-hidden", "true");
    });
  });
}

let challengeRefreshTimer;
let outgoingVersusInvites = [];
let challengeMatches = [];
let challengeDataReady = false;
let challengeLoadVersion = 0;

function updateChallengeCountdowns(panel) {
  for (const timer of panel.querySelectorAll("[data-challenge-unlock]")) {
    const remaining = Math.ceil((Number(timer.dataset.challengeUnlock) - onlineMatchNow()) / 1000);
    if (remaining <= 0) {
      renderVersusChallenges();
      return;
    }
    const hours = Math.floor(remaining / 3600);
    const minutes = Math.floor(remaining % 3600 / 60);
    const seconds = remaining % 60;
    timer.querySelector(".versusCooldownTime").textContent = [hours, minutes, seconds]
      .map(value => String(value).padStart(2, "0")).join(":");
    timer.querySelector("progress").value = Math.max(0, 86400 - remaining);
  }
}

function renderVersusChallenges() {
  const panel = document.getElementById("versusChallengesPanel");
  const playerKey = getCurrentPlayerKey();
  if (!panel || panel.hidden || !challengeDataReady || !playerKey) return;
  const { tiers, completed } = window.ONMVersusChallenges.challengesFor(playerKey, challengeMatches, outgoingVersusInvites, onlineMatchNow());
  panel.innerHTML = `
    <div class="versusChallengeLine versusChallengeSectionHeading">
      <h3>Challenges</h3>${completed ? `<strong class="versusChallengeTicks versusCompactTick">${completed} this month</strong>` : ""}
    </div>
    <div class="versusChallengeCards">${tiers.map(tier => {
      const difficulty = tier.difficulty.toLowerCase();
      const difficultyLabel = `<span class="versusChallengeDifficulty" data-difficulty="${difficulty}">${tier.difficulty.toUpperCase()}</span>`;
      const content = tier.active ? `
        <div class="versusChallengeLine"><h4>${tier.active.label}</h4><strong class="versusChallengeTicks versusCompactTick">+1</strong></div>
        <progress max="${tier.active.target}" value="${tier.active.value}" aria-label="${tier.active.label}"></progress>
        <div class="versusChallengeLine"><small>${tier.active.value}/${tier.active.target}</small>${difficultyLabel}</div>`
        : `
        ${tier.availableAt ? `<div class="versusCooldown" data-challenge-unlock="${tier.availableAt}">
          <div class="versusChallengeLine"><span>Next challenge in</span><span class="versusCooldownTime" role="timer" aria-label="Time until next challenge"></span></div>
          <progress max="86400" aria-label="Time elapsed until next challenge"></progress>
        </div>
        <div class="versusChallengeLine"><small>${tier.completed} ${difficulty} challenges complete</small>${difficultyLabel}</div>`
        : `<h4>All ${difficulty} challenges complete</h4><div class="versusChallengeLine versusFinishedDifficulty">${difficultyLabel}</div>`}`;
      return `<article class="versusChallengeTask">${content}</article>`;
    }).join("")}</div>`;
  updateChallengeCountdowns(panel);
}

async function loadVersusChallenges() {
  const panel = document.getElementById("versusChallengesPanel");
  const playerKey = getCurrentPlayerKey();
  const version = ++challengeLoadVersion;
  challengeDataReady = false;
  if (!playerKey || !window.ONMLiveDarts) {
    panel.textContent = "Log in to view your challenges.";
    return;
  }
  panel.textContent = "Loading challenges…";
  try {
    const { db, ref, get, query, orderByChild, equalTo } = window.ONMLiveDarts;
    const [matches, invites] = await Promise.all([
      window.ONMFirebase.ready.then(({ db: firestore, firestoreSdk: sdk }) => sdk.getDocsFromServer(sdk.collection(firestore, "dartMatches"))),
      get(query(ref(db, "dartInvites"), orderByChild("fromPlayerKey"), equalTo(playerKey)))
    ]);
    if (version !== challengeLoadVersion || getCurrentPlayerKey() !== playerKey) return;
    challengeMatches = matches.docs.map(doc => doc.data());
    outgoingVersusInvites = Object.values(invites.val() || {});
    challengeDataReady = true;
    renderVersusChallenges();
  } catch (error) {
    if (version === challengeLoadVersion) panel.textContent = "Could not load challenges. Reopen the tab to retry.";
    console.warn("Could not load Versus challenges:", error);
  }
}

function showVersusPanel(selection) {
  const challenges = selection === "challenges";
  const leaderboard = selection === true;
  const play = !challenges && !leaderboard;
  document.getElementById("versusPlayTab")?.setAttribute("aria-pressed", String(play));
  document.getElementById("versusChallengesTab")?.setAttribute("aria-pressed", String(challenges));
  document.getElementById("versusLeaderboardTab")?.setAttribute("aria-pressed", String(leaderboard));
  document.getElementById("versusPlayPanel").hidden = !play;
  document.getElementById("versusToolbar").hidden = challenges;
  const challengesPanel = document.getElementById("versusChallengesPanel");
  challengesPanel.hidden = !challenges;
  document.getElementById("versusLeaderboardPanel").hidden = !leaderboard;
  document.getElementById("versusPanelTitle").textContent = leaderboard ? "Leaderboard" : "Challenge an online player";
  clearInterval(challengeRefreshTimer);
  if (challenges) {
    void loadVersusChallenges();
    challengeRefreshTimer = setInterval(() => updateChallengeCountdowns(challengesPanel), 1000);
  }
}

document.getElementById("versusPlayTab")?.addEventListener("click", () => showVersusPanel(false));
document.getElementById("versusChallengesTab")?.addEventListener("click", () => showVersusPanel("challenges"));
document.getElementById("versusLeaderboardTab")?.addEventListener("click", () => showVersusPanel(true));
document.getElementById("refreshVersusPlayers")?.addEventListener("click", loadLeaderboard);
async function loadLeaderboard() {
  const rowsEl = document.getElementById("leaderboardRows");
  const refresh = document.getElementById("refreshVersusPlayers");
  if (!rowsEl || refresh?.disabled) return;
  if (document.body.classList.contains("scorer-fullscreen") &&
      !document.getElementById("leaderboardView")?.classList.contains("hidden")) {
    exitScorerFullscreen();
  }
  if (refresh) refresh.disabled = true;
  rowsEl.setAttribute("aria-busy", "true");
  if (!rowsEl.querySelector(".versusPlayer")) {
    rowsEl.innerHTML = '<div class="versusEmpty"><span class="inlineSpinner"></span> Loading players…</div>';
  }

  try {
    const user = await window.ONMFirebase.currentFirebaseUser();
    if (!user) {
      renderLeaderboard([]);
      rowsEl.innerHTML = '<div class="versusEmpty"><a href="auth.html?redirect=dart-scorer.html%3Fmode%3Dversus">Log in to view Versus players</a></div>';
      return;
    }
    const { db: liveDb, ref, get } = window.ONMLiveDarts;
    const [presence, linked, ratings, matches, accounts] = await Promise.allSettled([
      getVersusPresence(),
      getVersusLinkedPlayers(),
      get(ref(liveDb, "ratings")),
      window.ONMFirebase.ready.then(({ db, firestoreSdk: sdk }) => sdk.getDocs(sdk.collection(db, "dartMatches"))),
      getVersusAccountDirectory()
    ]);
    if ([presence, linked, ratings, matches].every(result => result.status === "rejected")) {
      throw new Error("Could not load Versus data.");
    }
    const presenceByKey = presence.value ?? null;
    const historical = Object.entries(ratings.value?.val() || {}).map(([key, profile]) => ({
      ...profile, playerKey: profile.playerKey || key
    }));
    const roster = window.ONMVersusPlayers.inviteProfiles(linked.value, presenceByKey, accounts.value);
    const currentUser = window.ONMSession?.getUser?.() || loggedInUser;
    const myKey = getCurrentPlayerKey();
    const ownProfile = myKey ? [{
      playerKey: myKey,
      playerName: getLoggedInFullName(currentUser),
      photo: getPlayerPhotoField(currentUser)
    }] : [];
    const rosterKeys = new Set([...roster, ...ownProfile].map(player => player.playerKey));
    if (presenceByKey === null) throw new Error("Could not load player availability.");
    const currentProfiles = await loadVersusProfilePhotos([...ownProfile, ...roster]);
    versusMatchHistoryAvailable = matches.status === "fulfilled";
    currentVersusMatches = matches.value?.docs.map(doc => doc.data()) || [];
    const players = window.ONMVersusPlayers.players(
      [...historical, ...currentProfiles],
      currentVersusMatches,
      presenceByKey
    ).filter(player => rosterKeys.has(player.playerKey));
    if (matches.status === "rejected") {
      players.forEach(player => Object.assign(player, {
        played: null, wins: null, oneEightys: null, bullOuts: null, highestOut: null, winStreak: null
      }));
    }
    window.currentLeaderboardPlayers = players;
    renderLeaderboard(players);
  } catch (error) {
    console.warn("Could not load Versus players", error);
    renderLeaderboard([]);
    rowsEl.innerHTML = '<div class="versusEmpty">Couldn’t load players. Please try Refresh.</div>';
  } finally {
    rowsEl.removeAttribute("aria-busy");
    if (refresh) refresh.disabled = false;
  }
}



document.getElementById("openGameHistoryBtn")?.addEventListener("click", () => {
  const user = window.ONMSession?.getUser?.() || loggedInUser;

  if (!user) {
    window.location.href = "auth.html?mode=register&redirect=dart-scorer.html";
    return;
  }

  openLeagueHistory();
});

render();

setTogglePosition(
  els.startScoreSwitch,
  document.querySelector("#startScoreSwitch .toggleBtn.active")
);

setTogglePosition(
  els.inModeSwitch,
  document.querySelector("#inModeSwitch .toggleBtn.active")
);

setTogglePosition(
  els.bestFirstToggle,
  document.querySelector("#bestFirstToggle .toggleBtn.active")
);

setTogglePosition(
  els.matchModeSwitch,
  document.querySelector("#matchModeSwitch .toggleBtn.active")
);

setTogglePosition(
  els.statsModeSwitch,
  document.querySelector("#statsModeSwitch .toggleBtn.active")
);

function needsTournamentDouble(player) {
  return TOURNAMENT_MODE && IN_MODE === "double" && !player.opened;
}

function canEnterTournamentScore() {
  const match = tournamentMatch;
  return match?.session.status === "playing" && match.starter != null &&
    !match.write && !match.pending && state.winnerIndex === null &&
    (match.session.mode === "chalk" || match.entrants[state.currentPlayer] === match.uid);
}

async function returnToTournamentLobby() {
  const match = tournamentMatch;
  els.confirmQuitBtn.disabled = true;
  await match.write?.catch(() => {});
  if (match.pending && !window.confirm("The latest score hasn’t saved. Return to the tournament anyway?")) {
    els.confirmQuitBtn.disabled = false;
    return;
  }
  location.href = match.back;
}

async function tournamentResultPhotos(tournament, entrants, user) {
  const playerData = window.PlayerData;
  if (!playerData) return [];
  const [profiles, drive] = await Promise.allSettled([
    playerData.fetchPublicPlayerProfiles(),
    playerData.fetchPlayerPhotosFromDrive()
  ]);
  const photosByName = new Map(Object.entries(profiles.value ?? {})
    .map(([name, profile]) => [playerData.photoKey(name), profile.photo]));
  return entrants.map(uid => {
    const names = [tournament.entries[uid], tournament.rosterFullNames?.[uid]].filter(Boolean);
    const keys = names.map(name => playerData.photoKey(name));
    const ownAccount = uid === user.uid || (user.linkedPlayerName && names.includes(user.linkedPlayerName));
    return (ownAccount && getPlayerPhotoField(user)) ||
      keys.map(key => photosByName.get(key) || drive.value?.[key]).find(Boolean) || "";
  });
}

function showTournamentResult(match) {
  openMolVictoryScreen({ ...buildLocalMatchStatsData(), mode: "tournament" });
  document.getElementById("tournamentSaveMessage").textContent = "Result saved.";
  void match.resultPhotos.then(photos => {
    if (tournamentMatch !== match || els.molVictoryOverlay.classList.contains("hidden")) return;
    [els.molVictoryPlayerOnePhoto, els.molVictoryPlayerTwoPhoto].forEach((photo, index) => {
      if (!photos[index]) return;
      photo.onerror = () => {
        photo.onerror = null;
        photo.src = "graphics/logoWoText.png";
        photo.classList.add("defaultMonsterPhoto");
      };
      photo.src = photos[index];
      photo.classList.remove("defaultMonsterPhoto");
    });
  });
}

function applyTournamentSession(session) {
  const match = tournamentMatch;
  if (!session || (session.mode === "chalk" && session.owner !== match.uid)) {
    location.replace(match.back);
    return;
  }
  if (session.revision < match.session.revision ||
      (session.revision === match.session.revision && session.status === "invited" && match.session.status !== "invited")) return;
  match.session = session;
  const host = session.owner === match.uid;
  if (session.status === "invited" || (!session.state && !host)) {
    match.notice.classList.remove("hidden");
    match.notice.querySelector("p").textContent = session.status === "invited"
      ? `Waiting for ${playerName(match.entrants.indexOf(match.uid) === 0 ? 1 : 0)} to accept.`
      : "Match accepted. Waiting for your opponent to decide who throws first.";
    document.getElementById("cancelTournamentInvite").hidden = session.status !== "invited";
    return;
  }
  match.notice.classList.add("hidden");
  document.getElementById("cancelTournamentInvite").hidden = true;
  if (session.state) {
    if (pendingCheckoutPrompt && session.revision !== match.renderedRevision) closeCheckoutPrompt();
    match.renderedRevision = session.revision;
    Object.assign(state, JSON.parse(JSON.stringify(session.state)));
    state.matchStartedAt = new Date(state.matchStartedAt);
    match.starter = session.starter;
    if (!match.resultShown) startActualGame();
    if (session.status === "complete" && !match.resultShown) {
      match.resultShown = true;
      try { sessionStorage.removeItem(match.draftKey); } catch {}
      try { localStorage.removeItem(match.draftKey); } catch {}
      showTournamentResult(match);
    }
    return;
  }
  if (match.deciding) return;
  match.deciding = true;
  if (match.settings.firstThrow === "random") {
    setStartingPlayer(Math.random() < 0.5 ? 0 : 1);
  } else {
    openStartDecider();
    updateDeciderNames();
    els.deciderChoiceView.classList.add("hidden");
    if (match.settings.firstThrow === "coin") openCoinDecider();
    else openBullDecider();
  }
}

async function syncTournamentScore() {
  const match = tournamentMatch;
  if (match.write) return match.write;
  const retry = document.getElementById("retryTournamentScore");
  const status = document.getElementById("tournamentScoreStatus");
  match.pending ||= {
    matchId: match.matchId, revision: match.session.revision, starter: match.starter,
    requestId: crypto.randomUUID(), state: JSON.parse(JSON.stringify(state))
  };
  retry.hidden = true;
  status.textContent = "Saving score…";
  els.submit.disabled = true;
  match.write = match.store.scoring(match.id, "write", match.pending);
  try {
    const session = await match.write;
    match.pending = null;
    match.write = null;
    status.textContent = "";
    applyTournamentSession(session);
    if (match.queued) applyTournamentSession(match.queued);
    match.queued = null;
  } catch (error) {
    match.write = null;
    if (match.queued && match.queued.revision > match.pending.revision) {
      match.pending = null;
      status.textContent = "Score updated on another phone.";
      applyTournamentSession(match.queued);
      match.queued = null;
      return;
    }
    retry.hidden = false;
    status.textContent = error.message || "The score hasn’t saved. Try again.";
  }
}

document.getElementById("retryTournamentScore")?.addEventListener("click", syncTournamentScore);
document.getElementById("cancelTournamentInvite")?.addEventListener("click", async event => {
  const match = tournamentMatch;
  event.target.disabled = true;
  try {
    await match.store.scoring(match.id, "cancel", { matchId: match.matchId });
    location.href = match.back;
  } catch (error) {
    match.notice.querySelector("p").textContent = error.message;
    event.target.disabled = false;
  }
});

document.getElementById("releaseTournamentScorer").addEventListener("click", async event => {
  const match = tournamentMatch;
  if (!match || match.write || match.pending) {
    els.quitConfirmOverlay.querySelector(".modalBody > p").textContent = "Wait for the latest score to save before handing over.";
    return;
  }
  event.target.disabled = true;
  try {
    await match.store.scoring(match.id, "release", { matchId: match.matchId });
    location.replace(match.back);
  } catch (error) {
    els.quitConfirmOverlay.querySelector(".modalBody > p").textContent = error.message;
    event.target.disabled = false;
  }
});

async function initialiseTournamentMatch() {
  document.title = "Oche Ness Monsters | Tournament scorer";
  const notice = document.getElementById("tournamentScorerNotice");
  const link = notice.querySelector("a");
  const status = notice.querySelector("p");
  const spinner = notice.querySelector(".tournamentLoadingSpinner");
  notice.classList.remove("hidden");
  try {
    const id = params.get("tournament");
    const matchId = params.get("match");
    const testMode = params.get("test") === "1";
    const [engine, { canManage, readTournamentDraft, tournamentDraftKey, tournamentStore, tournamentUrl }] = await Promise.all([
      import("./tournament-engine.mjs?v=20261204-tournament-match-controls"),
      import("./tournament-store.mjs?v=20261204-tournament-match-controls")
    ]);
    const back = tournamentUrl(id, testMode, "fixtures");
    link.href = back;
    if (!id || !matchId) throw new Error("Open a match from the tournament lobby.");
    const user = await window.ONMFirebase.loadOwnUser();
    if (!user) {
      link.href = `auth.html?redirect=${encodeURIComponent(location.pathname.split("/").pop() + location.search)}`;
      link.textContent = "Sign in";
      throw new Error("Sign in to join this match.");
    }
    const store = await tournamentStore(testMode);
    const tournament = await store.load(id);
    const mode = params.get("scoring") ?? (tournament.settings.playMode === "online" ? "shared" : "chalk");
    const draftKey = tournamentDraftKey(user.uid, id, matchId, testMode);
    const draft = mode === "chalk" && canManage(user) ? readTournamentDraft(draftKey) : null;
    const session = await store.scoring(id, "open", { matchId, mode, ...(draft ? { draft } : {}) });
    spinner.hidden = true;
    const entrants = session.players;
    tournamentMatch = {
      store, id, matchId, entrants, engine, settings: session.settings, back, session, notice, draftKey,
      uid: user.uid, starter: null, resultPhotos: tournamentResultPhotos(tournament, entrants, user).catch(() => [])
    };
    els.quitConfirmOverlay.classList.add("tournamentReturnOverlay");
    els.quitConfirmOverlay.querySelector(".modalTitle").textContent = "Return to lobby?";
    els.confirmQuitBtn.textContent = "Return to lobby";
    els.cancelQuitBtn.textContent = "Keep scoring";
    els.deciderQuitBtn.title = "Return to lobby";
    els.gameSettingsBtn.classList.add("hidden");
    document.getElementById("releaseTournamentScorer").hidden = session.mode !== "chalk";
    els.names.forEach((input, index) => {
      input.value = tournament.entries[entrants[index]];
      input.readOnly = true;
    });
    applyMatchSettings(session.settings);
    enterScorerFullscreen();
    newGame();
    applyTournamentSession(session);
    store.watchScoring(id, matchId, updated => {
      if (tournamentMatch.write) {
        tournamentMatch.queued = updated;
      } else if (!tournamentMatch.pending || updated?.revision > tournamentMatch.pending.revision) {
        tournamentMatch.pending = null;
        document.getElementById("retryTournamentScore").hidden = true;
        document.getElementById("tournamentScoreStatus").textContent = "";
        applyTournamentSession(updated);
      }
    }, error => {
      document.getElementById("tournamentScoreStatus").textContent = error.message;
      if (error.code === "permission-denied" || tournamentMatch.session.status === "invited") location.replace(back);
    });
  } catch (error) {
    spinner.hidden = true;
    status.textContent = error.message || "Could not load the tournament match.";
  }
}

if (TOURNAMENT_MODE) initialiseTournamentMatch();
