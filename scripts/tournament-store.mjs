import { bracketSize, deferFixture, entryCapacity, fixtureSchedule, groupDraw, groupsCanBeRedrawn, makeDraw, makeResult, matchSettings, maxDummyEntrants, tournamentStartTime, tournamentView, validateSettings } from "./tournament-engine.mjs?v=20261204-tournament-checkouts";

export const editableLegFields = ["groupLegs", "quarterFinalLegs", "semiFinalLegs", "finalLegs"];
export const tournamentActivityTimeout = 90_000;

export function canManage(user) {
  return user?.status === "Active" && ["owner", "admin"].includes(user.role);
}

export function canDeleteTournament(tournament, user) {
  return Boolean(tournament && user?.uid && canManage(user) && tournament.createdBy === user.uid);
}

export function entryName(user) {
  return user.linkedPlayerName || user.firstName;
}

export function rosterNameKey(name) {
  return name.trim().replace(/\s+/g, " ").normalize("NFKC").toLocaleLowerCase("en-GB");
}

export function canEditInPersonRoster(tournament, user) {
  return Boolean(tournament && tournament.settings.playMode !== "online" && canManage(user) &&
    tournament.createdBy === user.uid);
}

export function firstKnockoutRoundFinished(tournament) {
  if (!tournament.draw) return false;
  const view = tournamentView(tournament);
  const opening = view.rounds[0] ?? view.plateRounds[0] ?? [];
  return opening.length > 0 && opening.every(match => match.bye || match.result);
}

export function addInPersonEntrant(tournament, entrantId, name) {
  if (tournament.settings.playMode === "online" || !["open", "live"].includes(tournament.status)) {
    throw new Error("Players can only be added to an open or live in-person tournament.");
  }
  name = name.trim().replace(/\s+/g, " ");
  if (!name || name.length > 100) throw new Error("Enter a player name up to 100 characters.");
  if (Object.hasOwn(tournament.entries, entrantId) ||
      Object.values(tournament.entries).some(entry => rosterNameKey(entry) === rosterNameKey(name))) {
    throw new Error("This player is already in the tournament.");
  }
  const entries = { ...tournament.entries, [entrantId]: name };
  if (tournament.status === "open") return { entries };

  if (firstKnockoutRoundFinished(tournament)) throw new Error("Late entries closed when the first knockout round finished.");

  const { draw, settings, results = {}, activeMatches = {}, matchSessions = {} } = tournament;
  const protectedIds = new Set([...Object.keys(results), ...Object.keys(activeMatches), ...Object.keys(matchSessions)]);
  const nextDraw = { ...draw, order: [...draw.order, entrantId] };
  if (settings.structure === "knockout") {
    if (draw.order.length >= draw.bracketSize) {
      if (protectedIds.size) throw new Error("There is no spare knockout slot. The bracket cannot grow once scoring has started.");
      nextDraw.bracketSize = bracketSize(nextDraw.order.length);
    }
  } else {
    if ([...protectedIds].some(id => !id.startsWith("g"))) {
      throw new Error("Adding this player would reopen the groups and change a knockout match that has already started.");
    }
    const [[group, players]] = Object.entries(draw.groups).sort((a, b) => a[1].length - b[1].length);
    nextDraw.groups = { ...draw.groups, [group]: [...players, entrantId] };
  }
  if (settings.structure === "knockout" && protectedIds.size) {
    const before = tournamentView(tournament);
    const after = tournamentView({ ...tournament, entries, draw: nextDraw });
    const nextMatches = new Map(after.matches.map(match => [match.id, match]));
    for (const match of before.matches) {
      if (!protectedIds.has(match.id)) continue;
      const next = nextMatches.get(match.id);
      if (!next || next.a !== match.a || next.b !== match.b) {
        throw new Error("The spare slot would change a match that has already started.");
      }
    }
  }
  return { entries, draw: nextDraw };
}

export function tournamentUrl(id, testMode = false, tab) {
  const params = new URLSearchParams();
  if (id) params.set("id", id);
  if (testMode) params.set("test", "1");
  if (tab) params.set("tab", tab);
  return params.size ? `tournament.html?${params}` : "tournament.html";
}

export function scorerUrl(id, matchId, testMode = false, scoring) {
  const params = new URLSearchParams({ mode: "tournament", tournament: id, match: matchId });
  if (testMode) params.set("test", "1");
  if (scoring) params.set("scoring", scoring);
  return `dart-scorer.html?${params}`;
}

export function tournamentDraftKey(uid, id, matchId, testMode = false) {
  return `${testMode ? "onmTestTournament" : "onmTournament"}:${uid}:${id}:${matchId}`;
}

export function readTournamentDraft(key) {
  try {
    const draft = sessionStorage.getItem(key);
    if (draft) return JSON.parse(draft);
  } catch {}
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}

export function tournamentError(error) {
  return error.code === "permission-denied"
    ? "You don't have permission for this action, or the tournament is no longer open for entries."
    : error.message || "The tournament could not be updated. Please try again.";
}

let scoringDeviceId;
function tournamentScoringDevice() {
  if (scoringDeviceId) return scoringDeviceId;
  const key = "onm-tournament-scoring-device";
  try {
    scoringDeviceId = localStorage.getItem(key) || crypto.randomUUID();
    localStorage.setItem(key, scoringDeviceId);
  } catch {
    scoringDeviceId ||= crypto.randomUUID();
  }
  return scoringDeviceId;
}

export async function tournamentStore(testMode = false) {
  const { db, firestoreSdk: sdk } = await window.ONMFirebase.ready;
  const collection = sdk.collection(db, testMode ? "testTournaments" : "tournaments");
  const reference = id => sdk.doc(collection, id);
  const update = (id, change) => sdk.runTransaction(db, async transaction => {
    const ref = reference(id);
    const snap = await transaction.get(ref);
    if (!snap.exists()) throw new Error("Tournament not found.");
    const patch = change(snap.data());
    if (patch) transaction.update(ref, patch);
  });

  return {
    scoring(tournamentId, action, details = {}) {
      return window.ONMFirebase.tournamentScoring({ ...details, tournamentId, action, testMode, ...(action === "marker" ? {} : { deviceId: tournamentScoringDevice() }) });
    },
    watchScoring(id, matchId, next, error) {
      return sdk.onSnapshot(sdk.doc(reference(id), "scoring", matchId), snapshot =>
        next(snapshot.exists() ? snapshot.data() : null), error);
    },
    async checkCreateAccess() {
      // A server read checks the deployed rules even when the probe document is absent.
      await sdk.getDocFromServer(sdk.doc(db, "tournamentAccess", "create-v1"));
    },
    watchLobby(next, error) {
      return sdk.onSnapshot(sdk.query(collection, sdk.orderBy("createdAt", "desc")), snapshot =>
        next(snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }))), error);
    },
    watchLive(next, error) {
      return sdk.onSnapshot(sdk.query(collection, sdk.where("status", "==", "live")), snapshot =>
        next(snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }))), error);
    },
    watchTournament(id, next, error) {
      return sdk.onSnapshot(reference(id), snapshot => next(snapshot.exists() ? snapshot.data() : null), error);
    },
    async loadHistoricalLegs(id) {
      const matches = sdk.collection(db, "dartMatches");
      const snapshot = await sdk.getDocs(sdk.query(matches, sdk.where("tournamentId", "==", id)));
      const prefix = `TOURNAMENT-${id}-`;
      return Object.fromEntries(snapshot.docs.filter(doc => doc.id.startsWith(prefix)).map(doc => {
        const { playerOneBestLeg, playerTwoBestLeg } = doc.data();
        return [doc.id.slice(prefix.length), [playerOneBestLeg, playerTwoBestLeg]];
      }));
    },
    async load(id) {
      const snapshot = await sdk.getDocFromServer(reference(id));
      if (!snapshot.exists()) throw new Error("Tournament not found.");
      return snapshot.data();
    },
    deleteTournament(id, user) {
      return sdk.runTransaction(db, async transaction => {
        const ref = reference(id);
        const snapshot = await transaction.get(ref);
        if (!snapshot.exists()) throw new Error("Tournament not found.");
        if (!canDeleteTournament(snapshot.data(), user)) throw new Error("Only the creator can delete this tournament.");
        transaction.delete(ref);
      });
    },
    async create(title, settings, user, dummyCount = 0) {
      if (!canManage(user)) throw new Error("A site administrator creates tournaments.");
      if (settings.playMode === undefined) throw new Error("Choose Online or In person.");
      validateSettings(settings);
      if (!title || title.length > 100) throw new Error("Enter a tournament name of up to 100 characters.");
      let entries = {};
      if (testMode) {
        const minimum = (settings.qualifiers ?? 4) + (settings.plate ? settings.platePlaces ?? 2 : 0) - 1;
        const maximum = entryCapacity(settings) ?? maxDummyEntrants;
        if (!Number.isInteger(dummyCount) || dummyCount < minimum || dummyCount > maximum) {
          throw new Error(`Choose between ${minimum} and ${maximum} dummy entrants.`);
        }
        entries = Object.fromEntries(Array.from({ length: dummyCount }, (_, index) => {
          const number = String(index + 1).padStart(3, "0");
          return [`dummy-${number}`, `Dummy Player ${number}`];
        }));
      } else if (dummyCount !== 0) {
        throw new Error("Dummy entrants are available in test tournaments only.");
      }
      const doc = await sdk.addDoc(collection, {
        title, settings, createdBy: user.uid, createdAt: sdk.serverTimestamp(),
        status: "open", entries, seeds: {}, results: {}
      });
      return doc.id;
    },
    joinOrLeave(id, user, join) {
      return update(id, tournament => {
        if (user?.status !== "Active" || !user.uid) throw new Error("Sign in with an active site account to enter.");
        if (testMode && !canManage(user)) throw new Error("Only site administrators can join private tests.");
        if (tournament.status !== "open") throw new Error("Entries are closed.");
        const entries = { ...tournament.entries };
        if (join) {
          if (Object.hasOwn(entries, user.uid)) return;
          if (tournament.markers?.[user.uid]) throw new Error("Leave your marker role before joining as a player.");
          const capacity = entryCapacity(tournament.settings);
          if (capacity !== null && Object.keys(entries).length >= capacity) throw new Error("This tournament is full.");
          const name = entryName(user);
          if (!name || name.length > 100) throw new Error("Add a player name to your site account first.");
          entries[user.uid] = name;
        } else {
          if (!Object.hasOwn(entries, user.uid)) return;
          delete entries[user.uid];
        }
        return { entries };
      });
    },
    saveInPersonRoster(id, user, original, originalMarkers, rows) {
      const prepared = rows.map(row => ({
        ...row,
        entrantId: row.entrantId || (row.linked
          ? `profile:${encodeURIComponent(rosterNameKey(row.name))}` : `guest:${crypto.randomUUID()}`)
      }));
      return update(id, tournament => {
        if (!canEditInPersonRoster(tournament, user)) throw new Error("Only the tournament creator can edit players.");
        if (Object.keys(original).length !== Object.keys(tournament.entries).length ||
            Object.entries(original).some(([key, value]) => tournament.entries[key] !== value)) {
          throw new Error("The roster changed. Reopen Players to load the latest list.");
        }
        const savedMarkers = tournament.markerNames ?? {};
        if (Object.keys(originalMarkers).length !== Object.keys(savedMarkers).length ||
            Object.entries(originalMarkers).some(([key, value]) => savedMarkers[key] !== value)) {
          throw new Error("The marker list changed. Reload the roster before saving again.");
        }
        const markerNames = {};
        const rosterFullNames = {};
        const seen = new Set();
        for (const row of prepared) {
          const key = rosterNameKey(row.name);
          if (!key || row.name.trim().length > 100) throw new Error("Enter a name up to 100 characters.");
          if (seen.has(key)) throw new Error("Each name can only appear once.");
          seen.add(key);
          if (row.fullName) rosterFullNames[row.entrantId] = row.fullName;
          if (row.markerOnly) markerNames[row.entrantId] = row.name.trim();
        }
        const players = prepared.filter(row => !row.markerOnly);
        if (tournament.status === "open") {
          const next = players.reduce((entries, row) => addInPersonEntrant(
            { ...tournament, entries }, row.entrantId, row.name).entries, {});
          return { entries: next, markerNames, rosterFullNames };
        }
        if (tournament.status !== "live") throw new Error("This tournament has finished.");
        let next = tournament;
        for (const row of players) {
          if (!Object.hasOwn(next.entries, row.entrantId)) {
            next = { ...next, ...addInPersonEntrant(next, row.entrantId, row.name) };
          }
        }
        return { entries: next.entries, draw: next.draw, markerNames, rosterFullNames };
      });
    },
    withdrawPlayer(id, user, entrantId) {
      return update(id, tournament => {
        if (!canManage(user) || tournament.createdBy !== user.uid || tournament.status !== "live") {
          throw new Error("Only the creator can withdraw a player from a live tournament.");
        }
        if (!Object.hasOwn(tournament.entries, entrantId) || Object.hasOwn(tournament.withdrawn ?? {}, entrantId)) return;
        const sequence = Object.keys(tournament.withdrawn ?? {}).length;
        const withdrawn = { ...tournament.withdrawn, [entrantId]: { settings: tournament.settings, sequence } };
        const complete = tournamentView({ ...tournament, withdrawn }).complete;
        return { withdrawn, ...(complete ? { status: "complete", completedAt: sdk.serverTimestamp() } : {}) };
      });
    },
    start(id, seeds, previewOrder) {
      return update(id, tournament => {
        if (tournament.status !== "open") throw new Error("This tournament has already started.");
        if (tournament.settings.drawMode === "ability" &&
            Object.keys(tournament.entries).some(uid => !Number.isSafeInteger(seeds[uid]) || seeds[uid] < 1)) {
          throw new Error("Set an ability seed for every entrant before starting.");
        }
        const currentSeeds = tournament.settings.drawMode === "ability"
          ? Object.fromEntries(Object.keys(tournament.entries).map(uid => [uid, seeds[uid]]))
          : {};
        const draw = makeDraw({ ...tournament, seeds: currentSeeds }, Math.random, previewOrder);
        return { draw, seeds: currentSeeds, status: "live", startedAt: sdk.serverTimestamp() };
      });
    },
    editRules(id, user, changes) {
      if (!canManage(user)) throw new Error("Only an administrator can edit tournament rules.");
      return update(id, tournament => {
        if (!["open", "live"].includes(tournament.status)) throw new Error("This tournament has finished.");
        const settings = { ...tournament.settings };
        if (["structure", "singleGroup"].some(key => Object.hasOwn(changes, key)) && tournament.status !== "open") {
          throw new Error("The tournament structure is locked once the tournament starts.");
        }
        for (const key of ["boardCount", "gameType", "legsCount", "firstThrow", "structure", "singleGroup", "bonus180", "bonusBull", "groupSize", "qualifiers", "plate", "platePlaces", "thirdPlacePlayoff", ...editableLegFields]) {
          if (!Object.hasOwn(changes, key)) continue;
          if (changes[key] === null && [...editableLegFields, "platePlaces"].includes(key)) delete settings[key];
          else settings[key] = changes[key];
        }
        if (tournament.status !== "open" && ["qualifiers", "plate", "platePlaces"].some(key =>
          settings[key] !== tournament.settings[key])) throw new Error("Bracket settings are locked after the draw.");
        if (!settings.singleGroup) {
          delete settings.bonus180;
          delete settings.bonusBull;
        }
        if (tournament.status !== "open" &&
            ["bonus180", "bonusBull"].some(key => settings[key] !== tournament.settings[key])) {
          const hasPlay = [tournament.results, tournament.matchSessions, tournament.activeMatches, tournament.withdrawn]
            .some(map => Object.keys(map ?? {}).length);
          if (hasPlay) throw new Error("Bonus points are locked once scoring starts.");
        }
        if (settings.structure !== "combined") {
          settings.qualifiers = null;
          delete settings.plate;
          delete settings.platePlaces;
        }
        if (settings.structure === "groups") {
          for (const field of editableLegFields.slice(1)) delete settings[field];
        }
        if (settings.structure === "knockout") delete settings.groupLegs;
        if (!settings.plate) delete settings.platePlaces;
        if (settings.structure === "groups") delete settings.thirdPlacePlayoff;
        if ((tournament.results["third-place"] || tournament.matchSessions?.["third-place"]) &&
            settings.thirdPlacePlayoff !== tournament.settings.thirdPlacePlayoff) {
          throw new Error("The third-place playoff is already in play.");
        }
        validateSettings(settings);
        if (tournament.status === "live" && settings.groupSize !== tournament.settings.groupSize) {
          if (!groupsCanBeRedrawn(tournament)) throw new Error("Group size is locked once scoring starts.");
          if (tournament.draw) return { settings, draw: groupDraw(tournament.draw.order, settings.groupSize) };
        }
        return { settings };
      });
    },
    prioritiseFixture(id, user, matchId) {
      if (!canManage(user)) throw new Error("Only an administrator can prioritise a fixture.");
      return update(id, tournament => {
        const view = tournamentView(tournament);
        const fixture = view && fixtureSchedule(view, tournament.settings).find(item => item.match.id === matchId);
        if (tournament.status !== "live" || tournament.settings.playMode === "online" ||
            !fixture?.match.ready || fixture.match.result || fixture.waitingFor === "group stage" ||
            tournament.matchSessions?.[matchId] || tournament.activeMatches?.[matchId]) {
          throw new Error("This fixture cannot be moved up right now.");
        }
        const deferredMatches = { ...view.deferredMatches };
        const order = Math.min(0, ...Object.values(deferredMatches).map(entry => entry?.order ?? entry)) - 1;
        deferredMatches[matchId] = { order };
        return { deferredMatches };
      });
    },
    skipFixture(id, user, matchId) {
      if (!canManage(user)) throw new Error("Only an administrator can skip a fixture.");
      return update(id, tournament => {
        if (tournament.status !== "live" || tournament.activeMatches?.[matchId]) {
          throw new Error("A fixture already being scored cannot be moved.");
        }
        const deferredMatches = deferFixture(tournamentView(tournament), tournament.settings, matchId);
        if (!deferredMatches) throw new Error("There is no eligible fixture to move up on this board.");
        return { deferredMatches };
      });
    },
    markMatchInPlay(id, matchId, submissionId, inPlay, parked = false) {
      return update(id, tournament => {
        if (tournament.status !== "live" || tournament.settings.playMode === "online" || tournament.results[matchId]) return;
        const activeMatches = { ...tournament.activeMatches };
        const current = activeMatches[matchId];
        if (inPlay) {
          if (current && current.submissionId !== submissionId &&
            Date.now() - (current.updatedAt?.toMillis?.() ?? 0) < tournamentActivityTimeout) return;
          activeMatches[matchId] = { submissionId, updatedAt: sdk.serverTimestamp(), parked };
        }
        else if (current?.submissionId === submissionId) delete activeMatches[matchId];
        else return;
        return { activeMatches };
      });
    },
    saveResult(id, matchId, entrants, winnerIndex, players, submissionId, playedFormat) {
      return update(id, tournament => {
        const existing = tournament.results[matchId];
        if (existing?.submissionId === submissionId) return;
        if (existing) throw new Error("A result has already been saved for this match.");
        if (tournamentStartTime(tournament) > Date.now()) throw new Error("The start countdown is still running.");
        const view = tournamentView(tournament);
        const match = view?.matches.find(item => item.id === matchId);
        if (tournament.status !== "live" || !match?.ready ||
            match.a !== entrants[0] || match.b !== entrants[1]) {
          throw new Error("This match is no longer available.");
        }
        if (!fixtureSchedule(view, tournament.settings).find(fixture => fixture.match.id === matchId)?.available) {
          throw new Error("This fixture is still waiting for its board or a previous match.");
        }
        const format = matchSettings(tournament.settings, match, playedFormat);
        const result = {
          ...makeResult(format, winnerIndex, players, submissionId),
          format: { gameType: format.gameType, legsCount: format.legsCount }
        };
        const results = { ...tournament.results, [matchId]: result };
        const complete = tournamentView({ ...tournament, results }).complete;
        return complete ? { results, status: "complete", completedAt: sdk.serverTimestamp() } : { results };
      });
    }
  };
}
