import { bracketPlacings, bracketSize, deferFixture, groupDraw, shuffle, qualificationCounts, canMarkInPerson, groupsCanBeRedrawn, countdownLabel, entryCapacity, fixtureSchedule, groupPoints, laterRoundLegs, matchSettings, maxBoards, maxDummyEntrants, playModes, simulateTournamentResults, structures, tournamentStartTime, tournamentView } from "./tournament-engine.mjs?v=20261204-tournament-checkouts";
import { canDeleteTournament, canEditInPersonRoster, canManage, firstKnockoutRoundFinished, editableLegFields, entryName, rosterNameKey, scorerUrl, tournamentActivityTimeout, tournamentError, tournamentStore, tournamentUrl } from "./tournament-store.mjs?v=20261204-tournament-checkouts";

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const id = params.get("id");
const testMode = Boolean(id) && params.get("test") === "1";
const lobbyUrl = tournamentUrl();
const back = $("tournamentBack");
if (id) {
  back.href = lobbyUrl;
  back.setAttribute("aria-label", "Back to lobby");
  back.title = "Back to lobby";
}
const rulesButton = $("tournamentEditRules");
const infoButton = $("tournamentInfo");
const playerCount = $("tournamentPlayerCount");
const winnerPanel = $("tournamentWinners");
const form = $("tournamentForm");
const fields = form.elements;
const setupButton = $("tournamentSetupButton");
const accessMessage = $("tournamentAccessMessage");
const createLabel = "Create a tournament";
const content = $("tournamentContent");
const dialog = $("tournamentDialog");
const seedInputs = new Map();
const statusLabels = {
  open: "Open for entries",
  live: "In progress",
  complete: "Past tournaments",
  completedTests: "Completed tests"
};
const explanations = {
  knockout: "Every loss eliminates a player.",
  groups: "Play everyone in your group and compete for the top spot.",
  combined: "Play everyone in your group, then qualify for the knockout rounds."
};

let store;
let testStore;
let testLobby = [];
let user;
let current;
let lobby = [];
let loaded = false;
let busy = false;
let simulatedResults = null;
let selectedBracket = "main";

function escape(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function message(value, loading = false) {
  const status = $("tournamentMessage");
  status.querySelector("[aria-hidden]").hidden = !loading;
  $("tournamentMessageText").textContent = value;
  status.hidden = !value;
}

let settingsToastTimeout;
function showSettingsToast() {
  const toast = $("tournamentSettingsToast");
  clearTimeout(settingsToastTimeout);
  toast.textContent = "✓ Tournament settings updated";
  settingsToastTimeout = setTimeout(() => { toast.textContent = ""; }, 4000);
}

function setCreateForm(open, label = createLabel, status = "") {
  form.hidden = !open;
  setupButton.hidden = open;
  setupButton.textContent = label;
  setupButton.setAttribute("aria-expanded", String(open));
  accessMessage.textContent = status;
}

function showCreateError(error) {
  const status = error.code === "permission-denied"
    ? "Firebase denied tournament creation access. If you are signed in as an owner or admin, check that the latest Tournament Firestore rules are deployed."
    : "Could not check tournament access with Firebase. Try again.";
  setCreateForm(false, "Retry tournament access", status);
}

$("cancelTournamentCreate").addEventListener("click", () => {
  setCreateForm(false);
  setupButton.focus();
});

setupButton.addEventListener("click", async () => {
  if (!canManage(user)) return;
  if (!form.hidden) {
    setCreateForm(false);
    return;
  }
  const account = user;
  setupButton.disabled = true;
  setCreateForm(false, "Checking tournament access…");
  try {
    await store.checkCreateAccess();
    if (user !== account) return;
    setCreateForm(true);
    form.querySelector("[name=playMode]:checked, [name=playMode]")?.focus();
  } catch (error) {
    if (user === account) showCreateError(error);
  } finally {
    if (user === account) setupButton.disabled = false;
  }
});

function toggleField(id, visible) {
  const field = $(id);
  field.hidden = !visible;
  const input = field.querySelector("input, select");
  if (input) input.disabled = !visible;
}

function selectedStructure() {
  const format = fields.structure.value;
  if (format === "league") return { structure: "groups", singleGroup: true };
  if (format === "leagueFinal") return { structure: "combined", singleGroup: true };
  return { structure: format, singleGroup: false };
}

function updateFields() {
  const playMode = fields.playMode.value;
  const settings = $("tournamentSettings");
  settings.hidden = settings.disabled = !Object.hasOwn(playModes, playMode);
  $("tournamentFormatHint").textContent = playMode === "inPerson"
    ? "Play at the same board. One device scores both players."
    : "Play remotely. Fixtures and results are listed in Matches.";
  const { structure, singleGroup } = selectedStructure();
  const knockout = structure === "knockout";
  const combined = structure === "combined";
  const inPerson = playMode === "inPerson";
  const capacity = inPerson ? null : Number(knockout ? fields.bracket.value : fields.capacity.value);
  toggleField("bracketField", knockout && !inPerson);
  toggleField("capacityField", !knockout && !inPerson);
  toggleField("groupField", !knockout && !singleGroup);
  toggleField("bonus180Field", singleGroup);
  toggleField("bonusBullField", singleGroup);
  toggleField("qualifierField", combined && !singleGroup);
  toggleField("plateField", combined);
  toggleField("thirdPlaceField", structure !== "groups");
  toggleField("customField", fields.startScore.value === "custom");
  toggleField("dummyField", fields.testTournament.checked);
  $("tournamentSetupHint").textContent = fields.testTournament.checked
    ? "Dummy entrants are added on creation. Leave a spot for your own account to test joining and Matches."
    : "All matches finish on a double. Entries open as soon as you create the tournament.";
  toggleField("boardField", playMode === "inPerson");
  toggleField("startDelayField", playMode === "online");
  const plate = combined && fields.plate.checked;
  const qualifiers = singleGroup ? 4 : Number(fields.qualifiers.value);
  const fixedPlate = plate && fields.plateMode.value === "fixed";
  toggleField("plateModeField", plate);
  toggleField("platePlacesField", fixedPlate);
  fields.platePlaces.max = capacity === null ? 512 : Math.min(512, capacity - qualifiers);
  const platePlaces = plate ? (fixedPlate ? Number(fields.platePlaces.value) : 2) : 0;
  fields.dummyCount.min = (combined && !singleGroup ? Number(fields.qualifiers.value) : 4) + platePlaces - 1;
  fields.dummyCount.max = capacity ?? maxDummyEntrants;
  const bestOf = fields.gameType.value === "bestOf";
  fields.legsCount.step = bestOf && structure !== "groups" ? "2" : "1";
  toggleField("groupLegsField", combined);
  $("groupLegsHint").hidden = knockout || !bestOf;
  $("laterLegsHint").hidden = structure === "groups";
  for (const field of Object.values(laterRoundLegs)) {
    toggleField(`${field}Field`, structure !== "groups");
    fields[field].step = bestOf ? "2" : "1";
  }
  fields.customScore.min = fields.inMode.value === "double" ? "4" : "2";
  fields.qualifiers.max = capacity === null ? "" : capacity - platePlaces;
  $("structureHint").textContent = singleGroup
    ? (combined ? "Everyone plays everyone once. The top four advance to the semi-finals." :
      "Everyone plays everyone once. The player at the top of the table wins.")
    : explanations[structure];
  const size = bracketSize(qualifiers);
  $("bracketHint").hidden = !combined || qualifiers < 4 || !size || (capacity !== null && qualifiers + platePlaces > capacity);
  $("bracketHint").textContent = size ? `${size}-player knockout grid · ${size - qualifiers} opening byes` : "";
}

function plateDescription(settings) {
  if (!settings.plate) return "";
  return settings.platePlaces
    ? ` The next ${settings.platePlaces} players qualify for the Plate.`
    : " Everyone who misses the main bracket qualifies for the Plate.";
}

function settingsLabel(settings) {
  const format = settings.gameType === "bestOf" ? "Best of" : "First to";
  const opening = settings.inMode === "double" ? "Double in" : "Straight in";
  return [playModes[settings.playMode ?? "inPerson"], (settings.singleGroup ? (settings.structure === "combined" ? "Round-robin league + knockout" : "Round-robin league") : structures[settings.structure]), Number(settings.startScore),
    `${format} ${Number(settings.legsCount)}`, opening].join(" · ");
}

function entrantCount(tournament) {
  const count = Object.keys(tournament.entries).length;
  const capacity = entryCapacity(tournament.settings);
  return capacity === null ? String(count) : `${count}/${capacity}`;
}

function myEntrantId(tournament) {
  if (user?.status !== "Active") return null;
  if (Object.hasOwn(tournament.entries, user.uid)) return user.uid;
  const name = user.linkedPlayerName;
  const key = name && `profile:${encodeURIComponent(rosterNameKey(name))}`;
  return key && Object.hasOwn(tournament.entries, key) ? key : null;
}

function hasJoined(tournament) {
  return Boolean(myEntrantId(tournament));
}

function entryControls(tournament) {
  const joined = hasJoined(tournament);
  const capacity = entryCapacity(tournament.settings);
  const full = capacity !== null && Object.keys(tournament.entries).length >= capacity;
  const url = tournamentUrl(tournament.id ?? id, tournament.isTest ?? testMode);
  const status = joined ? "Joined" : "Not joined";
  const entriesOpen = tournament.status === "open";
  const marking = user && (tournament.markers?.[user.uid] || Object.hasOwn(tournament.markerNames ?? {}, `profile:${encodeURIComponent(rosterNameKey(user.linkedPlayerName || ""))}`));
  const profileStatus = marking ? "Marker" : entriesOpen ? status : tournament.status === "live" ? "Playing" : "Played";
  const entrantName = !id && user ? (joined ? tournament.entries[myEntrantId(tournament)] : entryName(user)) : "";
  let action = "";
  if (id && tournament.settings.playMode !== "online" && !user && tournament.status !== "complete") {
    action = `<a class="tournamentEntryButton tournamentEntryView" href="auth.html?redirect=${encodeURIComponent(url)}">Sign in to mark</a>`;
  } else if (entriesOpen && !marking && (!joined || id) && (tournament.settings.playMode === "online" || myEntrantId(tournament) === user?.uid && joined)) {
    if (user?.status === "Active") {
      action = `<button type="button" class="tournamentEntryButton ${joined ? "tournamentEntryLeave" : "tournamentEntryJoin"}" data-action="${joined ? "leave" : "join"}"
        ${busy || (full && !joined) ? "disabled" : ""}>${joined ? "Leave tournament" : full ? "Tournament full" : "Join tournament"}</button>`;
    } else if (!user) {
      action = `<a class="tournamentEntryButton tournamentEntryJoin" href="auth.html?redirect=${encodeURIComponent(url)}">Sign in to join</a>`;
    } else {
      action = '<span class="tournamentHint">An active site account is required to enter.</span>';
    }
  }
  return `<div class="tournamentEntryFooter">
    ${id ? `<dl class="tournamentEntryStatus">
      <div class="tournamentEntryMetric"><dt>Players</dt><dd>${entrantCount(tournament)}</dd></div>
      <div class="tournamentEntryMetric"><dt>My entry</dt><dd class="${joined ? "tournamentJoined" : ""}">${status}</dd></div>
    </dl>` : entrantName && (entriesOpen || joined || (marking && tournament.status === "live")) ? `<div class="tournamentEntryProfile">
        ${avatar(user.uid, entrantName)}
        <div><strong>${escape(entrantName)}</strong>
          <span class="tournamentEntryProfileStatus${joined || marking ? " tournamentJoined" : ""}">${profileStatus}</span>
        </div>
    </div>` : ""}
    <div class="tournamentEntryLinks">
      ${action}
      ${tournament.id && !id ? `<a class="tournamentEntryButton tournamentEntryView tournamentLobbyView" href="${url}" aria-label="View ${escape(tournament.title)}">View <span aria-hidden="true">→</span></a>` : ""}
    </div>
  </div>`;
}

function winnerMarkup(tournament, view, showHighlights = false) {
  if (!view) return "";
  const names = players => players.map(uid => escape(tournament.entries[uid])).join(" · ");
  const label = view.winners.length > 1 ? "Group winners" : "Tournament winner";
  const champion = view.plateWinner;
  if (!showHighlights) {
    return `${view.winners.length ? `<span><strong>${label}</strong> ${names(view.winners)}</span>` : ""}
      ${champion ? `<span><strong>Plate winner</strong> ${names([champion])}</span>` : ""}`.trim();
  }
  function winnerCard(title, players, plate = false) {
    if (!players.length) return "";
    return `<div class="tournamentHonourCard${plate ? " tournamentPlateHonour" : ""}">
      <span class="tournamentHonourIcon" aria-hidden="true">${plate ? "✦" : "🏆"}</span>
      <div class="tournamentHonourCopy"><span class="tournamentHonourLabel">${title}</span>
        ${players.map(uid => `<div class="tournamentHonourPlayer">${avatar(uid, tournament.entries[uid])}<b>${names([uid])}</b></div>`).join("")}
      </div>
    </div>`;
  }
  function statCard(title, rows, key, suffix = "") {
    return rows.length ? `<div class="tournamentHighlightCard">
      <span class="tournamentHonourLabel">${title}</span>
      <ul>${rows.map(row => `<li><span>${names([row.id])}</span><b>${row[key]}${suffix}</b></li>`).join("")}</ul>
    </div>` : "";
  }
  const fastest = Math.min(Infinity, ...view.players.map(row => row.fastestLeg ?? Infinity));
  const highlights = statCard("Fastest leg", view.players.filter(row => row.fastestLeg === fastest), "fastestLeg", " darts") + [
    ["Highest checkouts", "highestOut"], ["Bull-outs", "bullOuts"], ["180s", "oneEightys"]
  ].map(([title, key]) => {
    const rows = view.players.filter(row => row[key] > 0)
      .sort((a, b) => b[key] - a[key] || tournament.entries[a.id].localeCompare(tournament.entries[b.id]));
    const picks = key === "highestOut" ? rows.filter((row, index) => index < 3 || row[key] === rows[2]?.[key]) : rows;
    return statCard(title, picks, key);
  }).join("");
  const winners = winnerCard(label, view.winners) + winnerCard("Plate winner", champion ? [champion] : [], true);
  return `${winners ? `<div class="tournamentHonours">${winners}</div>` : ""}
    ${highlights ? `<div class="tournamentHighlights">${highlights}</div>` : ""}`.trim();
}

function renderLobby() {
  const allTournaments = canManage(user)
    ? [...lobby, ...testLobby].sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0))
    : lobby;
  if (!allTournaments.length) {
    content.innerHTML = '<p class="tournamentLobbyEmpty">No tournaments yet.</p>';
    return;
  }
  content.innerHTML = Object.entries(statusLabels).map(([section, label]) => {
    const status = section === "completedTests" ? "complete" : section;
    const tournaments = allTournaments.filter(item => item.status === status &&
      (status !== "complete" || Boolean(item.isTest) === (section === "completedTests")));
    if (!tournaments.length) return "";
    const badge = { open: "Entries open", live: "Live", complete: "Finished" }[status];
    return `<section class="tournamentLobbySection"><h2>${label}</h2>
      <div class="tournamentList">${tournaments.map(tournament => {
        const winners = status === "open" ? "" : winnerMarkup(tournament, tournamentView(tournament));
        const count = Object.keys(tournament.entries).length;
        const entryLabel = count === 1 ? "entry" : "entries";
        return `
        <article class="tournamentLobbyCard" data-tournament="${escape(tournament.id)}" data-test="${Boolean(tournament.isTest)}" data-status="${status}">
          <header class="tournamentLobbyHeading">
            <div>
              <h3>${escape(tournament.title)} ${tournament.isTest ? '<span class="tournamentTestBadge">Test</span>' : ""}</h3>
              <ul class="tournamentLobbyDetails" aria-label="Match settings">${settingsLabel(tournament.settings).split(" · ")
                .map(value => `<li>${escape(value)}</li>`).join("")}</ul>
            </div>
            <div class="tournamentLobbyHeaderMeta">
              <span class="tournamentLobbyBadge">${badge}</span>
              <button type="button" class="tournamentPlayerCount tournamentEntryButton tournamentLobbyEntryCount" data-players
                aria-label="View ${count} ${entryLabel}" aria-haspopup="dialog">${entrantCount(tournament)} ${entryLabel}</button>
            </div>
          </header>
          ${winners ? `<div class="tournamentWinners">${winners}</div>` : ""}
          ${entryControls(tournament)}
        </article>`;
      }).join("")}</div>
    </section>`;
  }).join("");
}

let previewOrder = [];
function previewGroups(tournament) {
  const ids = Object.keys(tournament.entries);
  if (previewOrder.length !== ids.length || previewOrder.some(uid => !Object.hasOwn(tournament.entries, uid))) {
    previewOrder = shuffle(ids);
  }
  const order = [...previewOrder];
  if (tournament.settings.drawMode === "ability") {
    const seed = uid => Number(seedInputs.get(uid) || (testMode && /^dummy-\d+$/.test(uid) ? uid.slice(6) : Infinity));
    order.sort((a, b) => seed(a) - seed(b));
  }
  return Object.values(groupDraw(order, tournament.settings.singleGroup ? order.length : tournament.settings.groupSize).groups);
}

function groupPreviewPlayers(group, tournament) {
  return group.map(uid => {
    const name = tournament.entries[uid];
    return `<li>${avatar(uid, name)}<span>${escape(name)}</span></li>`;
  }).join("");
}

function renderRoster(tournament) {
  const entries = Object.entries(tournament.entries).sort(([, a], [, b]) => a.localeCompare(b));
  const manage = canManage(user);
  const joined = hasJoined(tournament);
  const seed = manage && tournament.settings.drawMode === "ability";
  const combined = tournament.settings.structure === "combined";
  const qualifiers = combined ? tournament.settings.qualifiers : 4;
  const inPerson = tournament.settings.playMode !== "online";
  const groups = tournament.settings.structure !== "knockout" && entries.length && manage
    ? previewGroups(tournament) : [];
  const counts = combined ? qualificationCounts(tournament.settings, entries.length) : null;
  const minimum = tournament.settings.singleGroup && !combined ? 2 : inPerson && !tournament.settings.singleGroup
    ? 4 : qualifiers + (tournament.settings.plate ? tournament.settings.platePlaces ?? 2 : 0);
  return `${inPerson ? "" : `<section class="tournamentPanel">
    <h2>Entries</h2>
    <p>${settingsLabel(tournament.settings)}</p>
    ${tournament.settings.playMode === "online" ? "" : `<p>Boards available · ${Number(tournament.settings.boardCount ?? 1)}</p>`}
    <p>${tournament.settings.playMode === "online" ? "Each player joins using their own site account." : "Players can enter by name. Sign in to mark matches in the app."}</p>
    ${combined ? `<p>${qualifiers} qualify for a ${bracketSize(qualifiers)}-player main bracket.
      ${plateDescription(tournament.settings)}</p>` : ""}
    ${entryControls(tournament)}
    ${joined ? '<p class="tournamentHint">The Matches tab will appear once the draw starts.</p>' : ""}
  </section>`}
  ${manage ? `<section class="tournamentPanel tournamentAdmin">
    <div class="tournamentCreateHeading"><h2>Start tournament</h2>
      <button type="button" class="tournamentEntryButton" data-edit-draw>Settings</button></div>
    <dl class="tournamentStartSummary">
      <div><dt>Players joined</dt><dd>${entries.length}</dd></div>
      ${counts ? `<div><dt>Main bracket</dt><dd>${counts.mainCount}</dd></div>
        <div><dt>Plate</dt><dd>${counts.plateCount}</dd></div>` : ""}
    </dl>
    ${groups.length ? `<div class="tournamentCreateHeading"><h3>Group preview</h3>
      ${groups.length > 1 && !seed ? '<button type="button" class="tournamentEntryButton" data-randomise-groups>Randomise groups</button>' : ""}</div>
      <div class="tournamentGroupPreview">${groups.map((group, index) => `<section><header><strong>Group ${index + 1}</strong><span>${group.length} players</span></header>
        <ul>${groupPreviewPlayers(group, tournament)}</ul></section>`).join("")}</div>` : ""}
    ${seed ? `<p class="tournamentHint">Assign ability seeds before starting. Seed 1 is strongest.
      ${tournament.settings.structure === "knockout" ? "Top seeds are spread through the bracket." : "Players of similar ability are grouped together."}
      Equal seeds are drawn randomly.</p>` : ""}
    <form id="tournamentDrawForm">
      ${seed ? `<ul class="tournamentRoster">${entries.map(([uid, name]) => `<li>
        <label>${escape(name)}<input name="${escape(uid)}" type="number" min="1" required
            value="${escape(seedInputs.get(uid) ?? (testMode && /^dummy-\d+$/.test(uid) ? Number(uid.slice(6)) : ""))}"></label>
      </li>`).join("")}</ul>` : ""}
      <p class="tournamentHint">${entries.length < minimum ? `Wait for ${minimum - entries.length} more ${minimum - entries.length === 1 ? "player" : "players"}.` :
        seed ? "Set the ability seeds above, then start the tournament when everyone is ready." : "Start the tournament when everyone is ready."}</p>
      <button class="tournamentEntryButton tournamentEntryView" type="submit" ${busy || entries.length < minimum ? "disabled" : ""}>Start tournament</button>
    </form>
  </section>` : ""}`;
}

function table(label, headers, rows, compact = false, rowClasses = []) {
  const ranked = headers[0] === "Place";
  return `<div class="tournamentTableWrap${ranked ? " tournamentRankedStats" : ""}${compact ? " tournamentStandings" : " tournamentStatsTable"}" ${compact ? "" : 'tabindex="0" role="region"'} aria-label="${label}">
    <table><thead><tr>${headers.map(heading => `<th scope="col">${heading}</th>`).join("")}</tr></thead>
    <tbody>${rows.map(([name, ...values], index) => `<tr${rowClasses[index] ? ` class="${rowClasses[index]}"` : ""}>${ranked ? `<td>${escape(name)}</td>` : `<th scope="row">${name}</th>`}${values.map((value, column) => ranked && column === 0 ? `<th scope="row">${value}</th>` : `<td>${escape(value)}</td>`).join("")}</tr>`).join("")}</tbody>
    </table></div>`;
}

function average(points, darts) {
  return darts ? (3 * points / darts).toFixed(2) : "—";
}

function statValues(stats) {
  return [
    average(stats.totalScored, stats.dartsThrown), average(stats.firstNineScored, stats.firstNineDarts),
    `${stats.checkoutHits}/${stats.checkoutAttempts}`,
    stats.checkoutAttempts ? `${(100 * stats.checkoutHits / stats.checkoutAttempts).toFixed(1)}%` : "—",
    stats.fastestLeg ? `${stats.fastestLeg} darts` : "—", stats.highestOut || "—", stats.oneEightys, stats.bullOuts
  ];
}

const statHeaders = ["3-dart avg.", "First 9 avg.", "Checkouts", "Checkout %", "Fastest leg", "Highest out", "180s", "Bull-outs"];

const tabLabels = { bracket: "Bracket", groups: "Groups", fixtures: "Matches", stats: "Stats" };
const tabIcons = {
  bracket: '<path d="M8 3h8v5a4 4 0 0 1-8 0Zm4 9v7m-4 2h8M8 5H4v3a4 4 0 0 0 4 4m8-7h4v3a4 4 0 0 1-4 4"/>',
  groups: '<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2m2-15a3 3 0 0 1 0 6m1 3a4 4 0 0 1 3 4v2"/>',
  fixtures: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 3v4m8-4v4M4 10h16m-12 4h2m4 0h2"/>',
  stats: '<path d="M4 20h16M7 16v-4m5 4V8m5 8V4"/>'
};
let selectedTab = params.get("tab") === "mine" ? "fixtures" : params.get("tab");
let selectedMatches = "fixtures";
let photos = {};
let photoRequest;
let openRosterId;
let rosterNames = [];
let rosterAliases = new Map();
let rosterIdentities = new Map();
let rosterProfiles;
let rosterDraft;
let rosterSaving = false;
let rosterFeedback = "";
let tournamentSection = params.get("tab") === "players" ? "players" : "tournament";

function resetRosterDraft() {
  const original = { ...current.entries };
  const originalMarkers = { ...current.markerNames };
  const rows = [
    ...Object.entries(original).map(([entrantId, name]) => ({ entrantId, name: fullRosterName(current, entrantId, name) })),
    ...Object.entries(originalMarkers).map(([entrantId, name]) => ({ entrantId, name: fullRosterName(current, entrantId, name), markerOnly: true }))
  ];
  const minimum = current.status === "open" ? 6 : rows.length;
  while (rows.length < minimum) rows.push({ name: "" });
  rosterDraft = { original, originalMarkers, rows, dirty: false };
}

function renderRosterEditor() {
  const live = current.status === "live";
  const entriesClosed = current.status === "complete" || firstKnockoutRoundFinished(current);
  if (!rosterDraft?.dirty && !rosterSaving) resetRosterDraft();
  const editable = current.status !== "complete" && !rosterSaving;
  return `<section class="tournamentPanel tournamentRosterEditor">
    <form id="tournamentRosterForm">
      <h2>Enter players</h2>
      <div class="tournamentRosterGrid">${rosterDraft.rows.map((row, index) => {
        const locked = !editable || live && Object.hasOwn(rosterDraft.original, row.entrantId ?? "");
        const newPlayer = isNewRosterName(row.name);
        return `<div class="tournamentRosterRow${newPlayer ? " is-new-player" : ""}">
          <div class="tournamentRosterInput">
            <input id="tournament-entrant-${index}" data-roster-index="${index}" aria-expanded="false" aria-controls="tournament-name-options-${index}"
              aria-label="Player ${index + 1} name" value="${escape(row.name)}" placeholder="Player ${index + 1} name"
              maxlength="100" autocomplete="off" ${locked ? "readonly" : ""}>
            <div id="tournament-name-options-${index}" class="tournamentNameSuggestions" role="group" aria-label="Matching Monsters" hidden></div>
            <span class="tournamentNewPlayer" ${newPlayer ? "" : "hidden"}>New player</span>
          </div>
          <label class="tournamentMarkerToggle"><input type="checkbox" data-marker-index="${index}"
            ${row.markerOnly || entriesClosed && !locked ? "checked" : ""} ${locked || entriesClosed ? "disabled" : ""}>
            <span>Non player</span></label>
          ${!locked ? `<button type="button" class="tournamentEntryButton" data-roster-remove="${index}" aria-label="Remove ${escape(row.name.trim() || `player row ${index + 1}`)}">×</button>` : ""}
          ${live && row.entrantId && Object.hasOwn(rosterDraft.original, row.entrantId) ? (
            Object.hasOwn(current.withdrawn ?? {}, row.entrantId) ? '<span class="tournamentHint">Withdrawn</span>' :
              `<button type="button" class="tournamentEntryButton" data-withdraw="${escape(row.entrantId)}" aria-label="Withdraw ${escape(row.name)}">×</button>`
          ) : ""}
        </div>`;
      }).join("")}</div>
      ${editable ? `<button type="button" class="tournamentEntryButton tournamentRosterAdd" data-roster-add>
        <span aria-hidden="true">+</span> ${entriesClosed ? "Add marker" : "Add player"}</button>` : ""}
      ${entriesClosed ? '<p class="tournamentHint">Player entries are closed.</p>' : ""}
      ${current.status === "complete" ? "" : `
        <button type="submit" class="btn btnPrimary tournamentRosterSubmit" ${rosterSaving ? "disabled" : ""}>${rosterSaving ? "Saving players…" : "Save players"}</button>
        ${rosterDraft.dirty && !rosterSaving ? '<button type="button" class="tournamentEntryButton" data-roster-reset>Discard edits</button>' : ""}
        <p class="tournamentHint">Start typing a Monster’s name to find their profile. Use Non player for anyone who won’t play.</p>`}
      <p id="tournamentRosterFeedback" role="status">${escape(rosterFeedback)}</p>
    </form>
  </section>`;
}


function fullRosterName(tournament, uid, name) {
  return rosterIdentities.get(rosterNameKey(name))?.fullName || tournament.rosterFullNames?.[uid] || name;
}

function showRosterSuggestions(input) {
  const list = input.parentElement.querySelector(".tournamentNameSuggestions");
  const query = rosterNameKey(input.value);
  const currentRow = Number(input.dataset.rosterIndex);
  const selected = new Set(rosterDraft.rows.flatMap((row, index) => {
    if (index === currentRow || !row.name.trim()) return [];
    const key = rosterNameKey(row.name);
    return [rosterNameKey(rosterAliases.get(key) ?? key)];
  }));
  const names = query && !input.readOnly ? rosterNames.filter(name => {
    const key = rosterNameKey(name);
    const publicKey = rosterNameKey(rosterAliases.get(key) ?? key);
    return key !== query && !selected.has(publicKey) &&
      (key.includes(query) || publicKey.includes(query));
  }).slice(0, 8) : [];
  list.innerHTML = names.length ? names.map(name =>
    `<button type="button" data-roster-option="${escape(name)}">${escape(name)}</button>`).join("") : "";
  list.hidden = !names.length;
  input.setAttribute("aria-expanded", String(Boolean(names.length)));
}

function isNewRosterName(name) {
  return Boolean(name.trim() && rosterNames.length && !rosterAliases.has(rosterNameKey(name)));
}

function loadRosterProfiles() {
  rosterProfiles ??= Promise.allSettled([
    window.PlayerData.fetchPublicPlayerProfiles(),
    fetch("data/player-profile.json").then(response => response.json()),
    window.ONMFirebase.currentFirebaseUser().then(account => account && window.ONMFirebase.post({
      action: "getMatchPlayerDirectory", userId: account.userId, email: account.email
    }))
  ]).then(([profiles, local, directory]) => {
    const names = new Map();
    const publicNames = new Set([...Object.keys(profiles.value ?? {}), ...Object.keys(local.value ?? {})]);
    rosterIdentities = new Map(Object.entries({ ...local.value, ...profiles.value }).map(([name, profile]) =>
      [rosterNameKey(name), { nickname: profile.nickname || "", playerKey: profile.playerKey }]));
    rosterAliases = new Map([...publicNames].map(name => [rosterNameKey(name), name]));
    for (const player of directory.value?.players ?? []) {
      if (!player.fullName || !player.publicName) continue;
      const surname = player.fullName.trim().split(/\s+/).at(-1);
      if (!/\s/.test(player.fullName.trim()) || (surname.match(/\p{L}/gu)?.length ?? 0) < 2) continue;
      names.set(player.playerKey || rosterNameKey(player.publicName), player.fullName);
      for (const alias of player.aliases ?? []) rosterAliases.set(rosterNameKey(alias), player.publicName);
      rosterAliases.set(rosterNameKey(player.fullName), player.publicName);
      rosterAliases.set(rosterNameKey(player.publicName), player.publicName);
      const key = rosterNameKey(player.publicName);
      rosterIdentities.set(key, { ...rosterIdentities.get(key), fullName: player.fullName, playerKey: player.playerKey || rosterIdentities.get(key)?.playerKey });
    }
    rosterNames = [...names.values()].sort((a, b) => a.localeCompare(b));
    const focused = document.activeElement;
    if (focused?.matches("[data-roster-index]")) showRosterSuggestions(focused);
    if (rosterDraft && !rosterDraft.dirty && tournamentSection === "players" && !rosterSaving) render();
    if (openRosterId) renderPlayerList(findTournament(openRosterId.id, openRosterId.isTest));
  });
}

function updateRosterNameBadge(input) {
  const row = input.closest(".tournamentRosterRow");
  const isNew = isNewRosterName(input.value);
  row.classList.toggle("is-new-player", isNew);
  row.querySelector(".tournamentNewPlayer").hidden = !isNew;
}

function loadPhotos() {
  const playerData = window.PlayerData;
  if (!playerData || photoRequest) return;
  photoRequest = Promise.allSettled([playerData.fetchPlayerPhotosFromDrive(), playerData.fetchPublicPlayerProfiles()])
    .then(([drive, profiles]) => {
      photos = {
        ...drive.value,
        ...Object.fromEntries(Object.entries(profiles.value ?? {})
          .filter(([, profile]) => profile.photo)
          .map(([name, profile]) => [playerData.photoKey(name), profile.photo]))
      };
      if (openRosterId) renderPlayerList(findTournament(openRosterId.id, openRosterId.isTest));
      if (!id || (current && (current.status !== "open" || tournamentSection === "tournament"))) render();
    });
}

function avatar(uid, name) {
  const photo = (uid && uid === user?.uid ? user.photoUrl : "") ||
    (name && !/^dummy-\d+$/.test(uid) && photos[window.PlayerData?.photoKey(name)]);
  const initials = name?.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase();
  return `<span class="tournamentAvatar" aria-hidden="true">${escape(initials || "—")}
    ${photo ? `<img src="${escape(photo)}" alt="" loading="lazy">` : ""}
  </span>`;
}

function findTournament(tournamentId, isTest) {
  return id ? current : (isTest ? testLobby : lobby).find(tournament => tournament.id === tournamentId);
}

function remainingPlayers(view, total) {
  if (!view) return { main: total };
  const survivors = (rounds, entrants) => entrants - rounds.flat().filter(match => match.result).length;
  if (!view.groups.length) return { main: survivors(view.rounds, total) };
  if (!view.rounds.length) {
    const remaining = view.groups.reduce((sum, group) =>
      sum + (group.matches.every(match => match.result) ? 1 : group.rows.length), 0);
    return { main: remaining };
  }
  if (!view.groupsDone) return { main: total };
  const main = survivors(view.rounds, view.qualified.length);
  const plateTotal = view.plateCount;
  const plate = view.plateRounds.length ? survivors(view.plateRounds, plateTotal) : null;
  return { main, plate };
}

function rosterStatuses(view) {
  const statuses = new Map();
  const set = (uid, label, tone = "active") => statuses.set(uid, { label, tone });
  if (!view) return statuses;
  const qualified = new Set(view.qualified);

  for (const group of view.groups) {
    const done = group.matches.every(match => match.result);
    group.rows.forEach(({ id: uid }, index) => {
      if (!done) return;
      if (!view.rounds.length) {
        if (index === 0) set(uid, "Group winner", "winner");
        else if (index === 1) set(uid, "Group runner-up", "finished");
        else set(uid, `Group ${group.name} · Place ${index + 1}`, "finished");
      } else if (!view.groupsDone) set(uid, "Awaiting group results");
      else if (qualified.has(uid)) set(uid, "Qualified for main bracket");
      else if (view.plateQualified.includes(uid)) set(uid, "Qualified for Plate");
      else set(uid, "Out in group stage", "finished");
    });
  }

  for (const [rounds, plate] of [[view.rounds, false], [view.plateRounds, true]]) {
    const prefix = plate ? "Plate " : "";
    for (const match of rounds.flat()) {
      const stage = { 2: "final", 4: "semi-finals", 8: "quarter-finals" }[match.roundSize] ?? `round of ${match.roundSize}`;
      for (const uid of [match.a, match.b].filter(Boolean)) {
        if (match.roundSize === 2 && match.winner === uid) set(uid, plate ? "Plate winner" : "Winner", "winner");
        else if (match.result && match.winner !== uid) {
          const label = match.roundSize === 2 ? (plate ? "Plate runner-up" : "Runner-up") : `Out in ${prefix}${stage}`;
          set(uid, label, "finished");
        } else set(uid, plate ? `Plate · ${stage}` : stage[0].toUpperCase() + stage.slice(1));
      }
    }
  }
  return statuses;
}

function renderPlayerList(tournament) {
  if (!tournament) {
    dialog.close();
    return;
  }
  const entries = Object.entries(tournament.entries).sort(([, a], [, b]) => a.localeCompare(b));
  const preview = id && simulatedResults
    ? { ...tournament, results: { ...tournament.results, ...simulatedResults } }
    : tournament;
  const view = tournament.status === "open" ? null : tournamentView(preview);
  const statuses = rosterStatuses(view);
  const groups = new Map((view?.groups ?? []).flatMap(group => group.rows.map(row => [row.id, group.name])));
  const ownEntry = myEntrantId(tournament);
  dialog.classList.remove("tournamentNoticeDialog");
  $("tournamentDialogTitle").textContent = `Players joined (${entries.length})`;
  $("tournamentDialogBody").innerHTML = `<p class="tournamentHint">${escape(tournament.title)}</p>
    ${entries.length ? `<ul class="tournamentPlayerList">${entries.map(([uid, name]) => {
      const status = Object.hasOwn(tournament.withdrawn ?? {}, uid) ? { label: "Withdrawn", tone: "out" } : statuses.get(uid);
      const first = fullRosterName(tournament, uid, name).split(/\s+/)[0];
      const identity = rosterIdentities.get(rosterNameKey(name));
      const nickname = identity?.nickname;
      const group = groups.get(uid);
      const hasProfile = uid.startsWith("profile:") || rosterAliases.has(rosterNameKey(name));
      const profileUrl = `player-profile.html?name=${encodeURIComponent(name)}`;
      const returnParams = { tournament: tournament.id || openRosterId.id };
      if (tournament.isTest ?? testMode) returnParams.test = "1";
      if (id && selectedTab) returnParams.tab = selectedTab;
      let editUrl = "";
      if (hasProfile && canManage(user)) {
        const target = identity?.playerKey ? { id: identity.playerKey } : { name };
        editUrl = `admin.html?${new URLSearchParams({ edit: "player", ...target, ...returnParams })}`;
      } else if (hasProfile && ownEntry === uid) {
        editUrl = `account.html?${new URLSearchParams(returnParams)}`;
      }
      return `<li>${avatar(uid, name)}<div class="tournamentRosterIdentity">
        <div class="tournamentRosterNameLine">
          <strong>${hasProfile ? `<a href="${profileUrl}">${escape(first)}</a>` : escape(first)}</strong>
        </div>
        ${nickname || group ? `<div class="tournamentRosterNicknameLine">
          ${nickname ? `<span class="tournamentRosterNickname">"${escape(nickname.replace(/^["“]|["”]$/g, ""))}"</span>` : ""}
          ${group ? `<span class="tournamentRosterGroup">Group ${escape(group)}</span>` : ""}
        </div>` : ""}
        ${status ? `<span class="tournamentRosterStatus" data-tone="${status.tone}">${escape(status.label)}</span>` : ""}
      </div>
      ${editUrl ? `<a class="tournamentEntryButton tournamentRosterEdit" href="${escape(editUrl)}" aria-label="Edit ${escape(first)}">
        ${rulesButton.querySelector("svg").outerHTML}</a>` : ""}</li>`;
    }).join("")}</ul>` : "<p>No players have joined yet.</p>"}
    ${Object.keys(tournament.markerNames ?? {}).length ? `<h3>Markers</h3><ul class="tournamentPlayerList">${Object.entries(tournament.markerNames).map(([uid, name]) =>
      `<li>${avatar(uid, name)}<strong>${escape(name)}</strong></li>`).join("")}</ul>` : ""}`;
}

function showPlayerList(tournament, tournamentId) {
  rosterFeedback = "";
  openRosterId = { id: tournamentId, isTest: tournament.isTest ?? testMode };
  renderPlayerList(tournament);
  if (!dialog.open) dialog.showModal();
  loadPhotos();
  void loadRosterProfiles();
}

playerCount.addEventListener("click", () => {
  if (current && id) showPlayerList(current, id);
});

function showJoinConfirmation(tournament, tournamentId) {
  openRosterId = null;
  dialog.classList.add("tournamentNoticeDialog");
  $("tournamentDialogTitle").textContent = "You’re entered";
  $("tournamentDialogBody").innerHTML = `<p class="tournamentNoticeName"><span aria-hidden="true">✓</span>${escape(tournament.title)}</p>
    <p class="tournamentNoticeInstructions">Once the draw starts, open <strong>Matches</strong> to see who you play.</p>
    ${id ? "" : `<div class="tournamentNoticeActions"><a class="tournamentEntryButton tournamentEntryView"
      href="${tournamentUrl(tournamentId, tournament.isTest ?? testMode)}">View tournament <span aria-hidden="true">→</span></a></div>`}`;
  if (!dialog.open) dialog.showModal();
}

dialog.addEventListener("close", () => { openRosterId = null; });
let pointerStartedOnBackdrop = false;
dialog.addEventListener("pointerdown", event => { pointerStartedOnBackdrop = event.target === dialog; });
dialog.addEventListener("click", event => {
  if (event.target === dialog && pointerStartedOnBackdrop) dialog.close();
  pointerStartedOnBackdrop = false;
});


let currentView;
let simulationRun = 0;
const shownOutcomes = new Set();

function showTournamentOutcome() {
  if (!current || !currentView || !hasJoined(current) || document.querySelector("dialog[open]")) return;
  const uid = myEntrantId(current);
  const view = currentView;
  const outcomes = [];
  if (view.groups.length && view.groupsDone) {
    if (view.rounds.length && view.qualified.includes(uid)) outcomes.push(["groups", "Group stage complete", "You’ve qualified for the main competition."]);
    else if (view.plateQualified.includes(uid)) outcomes.push(["groups", "Group stage complete", "You’ve qualified for the Plate."]);
    else if (!view.winners.includes(uid)) outcomes.push(["groups", "Group stage complete", "You’re out of the tournament."]);
  }
  if (view.plateWinner === uid) outcomes.push(["winner", "You won the Plate!", "Congratulations on winning the Plate."]);
  else if (view.winners.includes(uid)) outcomes.push(["winner", view.rounds.length ? "You won the tournament!" : "You won your group!", "Congratulations on your win."]);
  else if (view.matches.some(match => match.roundSize && match.result &&
    (match.a === uid || match.b === uid) && match.winner !== uid)) {
    outcomes.push(["knockout", "You’ve been knocked out", "Your tournament run has ended."]);
  }
  for (const [type, title, detail] of outcomes) {
    const key = `onm-tournament-outcome:${JSON.stringify([testMode, id, uid, type, simulatedResults ? simulationRun : 0])}`;
    if (shownOutcomes.has(key)) continue;
    if (!simulatedResults) {
      try {
        if (sessionStorage.getItem(key)) continue;
        sessionStorage.setItem(key, "1");
      } catch {
        // The in-memory set still prevents repeated notices.
      }
    }
    shownOutcomes.add(key);
    openRosterId = null;
    dialog.classList.add("tournamentNoticeDialog");
    $("tournamentDialogTitle").textContent = title;
    $("tournamentDialogBody").innerHTML = `<p class="tournamentNoticeName">${escape(current.title)}</p>
      <p class="tournamentNoticeInstructions">${simulatedResults ? "Simulation preview · " : ""}${escape(detail)}</p>`;
    dialog.showModal();
    break;
  }
}

document.addEventListener("close", () => queueMicrotask(showTournamentOutcome), true);

infoButton.addEventListener("click", () => {
  if (!current) return;
  openRosterId = null;
  dialog.classList.add("tournamentNoticeDialog");
  const { settings } = current;
  const firstThrow = { bull: "Bull off", coin: "Coin toss", random: "Random" }[settings.firstThrow] ?? "Bull off";
  const rounds = [
    ["Group stage", settings.groupLegs], ["Quarter-finals", settings.quarterFinalLegs],
    ["Semi-finals", settings.semiFinalLegs], ["Final", settings.finalLegs]
  ].filter(([, legs]) => legs != null);
  const format = settings.gameType === "bestOf" ? "Best of" : "First to";
  const rows = [
    ["Format", settingsLabel(settings)],
    ["First throw", firstThrow],
    ...(settings.playMode === "online" ? [] : [["Boards", settings.boardCount ?? 1]]),
    ...rounds.map(([label, legs]) => [label, `${format} ${legs}`])
  ];
  $("tournamentDialogTitle").textContent = "Tournament information";
  $("tournamentDialogBody").innerHTML = `<dl class="tournamentInfoList">${rows.map(([label, value]) =>
    `<div><dt>${escape(label)}</dt><dd>${escape(value)}</dd></div>`).join("")}</dl>
    <p class="tournamentNoticeInstructions">All legs finish on a double.</p>
    ${settings.structure !== "knockout" ? '<p class="tournamentNoticeInstructions">Group standings are ranked by points, leg difference, then three-dart average. Wins earn 3 points and draws earn 1.</p>' : ""}
    ${settings.structure === "combined" ? `<p class="tournamentNoticeInstructions">${Number(settings.qualifiers)} players progress to the main knockout.${plateDescription(settings)}</p>` : ""}`;
  dialog.showModal();
});

rulesButton.addEventListener("click", () => {
  if (!canManage(user) || !current) return;
  openRosterId = null;
  dialog.classList.add("tournamentNoticeDialog");
  const { settings } = current;
  const canSetBonus = [current.results, current.activeMatches, current.matchSessions, current.withdrawn]
    .every(map => !Object.keys(map ?? {}).length);
  const deleteAction = canDeleteTournament(current, user)
    ? '<button type="button" class="tournamentEntryButton tournamentDelete" data-delete-tournament>Delete tournament</button>' : "";
  const labels = ["Group-stage legs", "Quarter-final legs", "Semi-final legs", "Final legs"];
  $("tournamentDialogTitle").textContent = "Tournament settings";
  $("tournamentDialogBody").innerHTML = current.status === "complete" ? deleteAction : `<p class="tournamentNoticeInstructions">Format changes apply to future matches. Matches already in the scorer keep their format. Changing boards reassigns fixtures.</p>
    <form id="tournamentRuleForm">
      <div class="tournamentFields tournamentRuleFields">
        ${settings.playMode !== "online" ? `<label>Number of boards
          <input name="boardCount" type="number" min="1" max="${maxBoards}" value="${Number(settings.boardCount ?? 1)}" required></label>` : ""}
        ${current.status === "open" ? `<label>Structure<select name="structureChoice">
          ${Object.entries({ league: "Round-robin league", leagueFinal: "Round-robin league + knockout", ...structures })
            .map(([value, label]) => `<option value="${value}" ${value === (settings.singleGroup
              ? settings.structure === "combined" ? "leagueFinal" : "league" : settings.structure) ? "selected" : ""}>${label}</option>`).join("")}
        </select></label>
          <label data-rule-field="group">Maximum players per group
            <input name="groupSize" type="number" min="3" max="8" value="${settings.groupSize ?? 4}" required></label>
          <label data-rule-field="bracket">Main bracket places<input name="qualifiers" type="number" min="4" value="${settings.qualifiers ?? 4}" required></label>
          <label data-rule-field="plate" class="tournamentCheck"><input name="plate" type="checkbox" ${settings.plate ? "checked" : ""}> Run a Plate</label>
          <label data-rule-field="platePlaces">Plate places<input name="platePlaces" type="number" min="2" max="512"
            value="${settings.platePlaces ?? ""}" placeholder="Everyone else"></label>`
          : groupsCanBeRedrawn(current) ? `<label>Maximum players per group
            <input name="groupSize" type="number" min="3" max="8" value="${settings.groupSize}" required></label>` : ""}
        ${canSetBonus && (current.status === "open" || settings.singleGroup) ? `
          <div class="tournamentBonusOptions wide" role="group" aria-labelledby="ruleAdditionalPointsLabel"><span id="ruleAdditionalPointsLabel" class="tournamentBonusHeading">Additional points</span><label data-rule-field="bonus" class="tournamentCheck tournamentBonusOption"><input type="checkbox" name="bonus180" ${settings.bonus180 ? "checked" : ""}> +1 per 180</label>
          <label data-rule-field="bonus" class="tournamentCheck tournamentBonusOption"><input type="checkbox" name="bonusBull" ${settings.bonusBull ? "checked" : ""}> +1 per bullseye checkout</label></div>` : ""}
        ${current.status === "open" || settings.structure !== "groups" ? `<label data-rule-field="thirdPlace" class="tournamentCheck">
          <input type="checkbox" name="thirdPlacePlayoff" ${settings.thirdPlacePlayoff ? "checked" : ""}
            ${current.results["third-place"] || current.matchSessions?.["third-place"] ? "disabled" : ""}> Play a third-place playoff
        </label>` : ""}
        <label>Match format<select name="gameType">
          <option value="bestOf"${settings.gameType === "bestOf" ? " selected" : ""}>Best of</option>
          <option value="firstTo"${settings.gameType === "firstTo" ? " selected" : ""}>First to</option>
        </select></label>
        <label>Default number of legs<input name="legsCount" type="number" min="1" max="19" value="${Number(settings.legsCount)}" required></label>
        <label>Who throws first?<select name="firstThrow">
          <option value="bull"${(settings.firstThrow ?? "bull") === "bull" ? " selected" : ""}>Bull off</option>
          <option value="coin"${settings.firstThrow === "coin" ? " selected" : ""}>Coin toss</option>
          <option value="random"${settings.firstThrow === "random" ? " selected" : ""}>Random</option>
        </select></label>
        ${editableLegFields.map((field, index) => {
          if (index === 0 ? settings.structure !== "combined" : settings.structure === "groups") return "";
          return `<label>${labels[index]}<input name="${field}" type="number" min="1" max="19"
            placeholder="Use default" value="${settings[field] == null ? "" : Number(settings[field])}"></label>`;
        }).join("")}
      </div>
      <p id="tournamentRuleMessage" class="tournamentMessage" role="status"></p>
      <div class="tournamentNoticeActions"><button class="tournamentEntryButton tournamentEntryJoin" type="submit">Save rules</button>${deleteAction}</div>
    </form>`;
  dialog.showModal();
  if ($("tournamentRuleForm")) updateStructureRuleFields($("tournamentRuleForm"));
});

function updateStructureRuleFields(form) {
  const choice = form.elements.structureChoice?.value;
  if (!choice) return;
  const combined = choice === "combined" || choice === "leagueFinal";
  const visibility = {
    group: choice === "groups" || choice === "combined",
    bonus: choice === "league" || choice === "leagueFinal",
    bracket: choice === "combined",
    thirdPlace: combined || choice === "knockout",
    plate: combined,
    platePlaces: combined && form.elements.plate.checked
  };
  for (const field of form.querySelectorAll("[data-rule-field]")) {
    const visible = visibility[field.dataset.ruleField];
    field.hidden = field.querySelector("input").disabled = !visible;
  }
}
dialog.addEventListener("change", event => {
  if (["structureChoice", "plate"].includes(event.target.name)) updateStructureRuleFields(event.target.form);
});

dialog.addEventListener("submit", async event => {
  if (event.target.id !== "tournamentRuleForm") return;
  event.preventDefault();
  if (busy || !canManage(user)) return;
  const changes = Object.fromEntries([...new FormData(event.target)].filter(([key]) => key !== "structureChoice").map(([key, value]) =>
    [key, ["gameType", "firstThrow"].includes(key) ? value : value === "" ? null : Number(value)]));
  for (const key of ["bonus180", "bonusBull", "thirdPlacePlayoff"]) {
    const checkbox = event.target.elements[key];
    if (checkbox && !checkbox.disabled) changes[key] = checkbox.checked;
  }
  const choice = event.target.elements.structureChoice?.value;
  if (choice) {
    changes.singleGroup = choice === "league" || choice === "leagueFinal";
    changes.structure = choice === "league" ? "groups" : choice === "leagueFinal" ? "combined" : choice;
    changes.plate = changes.structure === "combined" && event.target.elements.plate.checked;
    if (changes.singleGroup && changes.structure === "combined") changes.qualifiers = 4;
    if (changes.singleGroup || choice === "knockout") changes.groupSize = null;
  }
  busy = true;
  event.submitter.disabled = true;
  try {
    await store.editRules(id, user, changes);
    simulatedResults = null;
    if (dialog.open) dialog.close();
    showSettingsToast();
  } catch (error) {
    const status = $("tournamentRuleMessage");
    if (status) status.textContent = error.code === "permission-denied"
      ? "Firebase denied the settings update. Check that the latest Tournament rules are deployed and your account is an active owner or admin."
      : tournamentError(error);
  } finally {
    busy = false;
    event.submitter.disabled = false;
    render();
  }
});

let bracketScroll = { left: 0, top: 0 };

function bracketDiagram(rounds, entrantTotal, matchCard, player) {
  const final = rounds.at(-1)[0];
  const sides = rounds.slice(0, -1).map(matches => [matches.slice(0, matches.length / 2), matches.slice(matches.length / 2)]);
  const finalists = [final.a, final.b].map((uid, index) => ({
    label: "R2", detail: "Finalist", cards: [player(uid, index ? final.result?.right.legs : final.result?.left.legs, final.winner === uid && Boolean(uid))]
  }));
  const half = side => sides.map(pair => ({
    label: `R${pair[side].length * 4}`,
    detail: ({ 1: "Semi-finals", 2: "Quarter-finals" })[pair[side].length] || "Knockout",
    cards: pair[side].map(matchCard)
  }));
  const split = entrantTotal >= 32;
  const champion = { label: "R1", detail: "Winner", cards: [`<div class="tournamentFinalCard">
      <span class="tournamentKicker">Champion</span>${player(final.winner)}
    </div>`] };
  const columns = split ? [...half(0), finalists[0], champion, finalists[1], ...half(1).reverse()]
    : [...rounds.map(matches => ({
      label: `R${matches.length * 2}`,
      detail: ({ 1: "Final", 2: "Semi-finals", 4: "Quarter-finals" })[matches.length] || "Knockout",
      cards: matches.map(matchCard)
    })), champion];
  const cardWidth = 192;
  const columnStep = 226;
  const rowStep = 126;
  const header = 46;
  const middle = columns.indexOf(champion);
  const height = header + columns[0].cards.length * rowStep;
  const width = (columns.length - 1) * columnStep + cardWidth;
  const centerY = (column, index) => header + (index + 0.5) * (height - header) / column.cards.length;
  const paths = columns.flatMap((column, columnIndex) => {
    if (columnIndex === middle) return [];
    const left = columnIndex < middle;
    const targetIndex = columnIndex + (left ? 1 : -1);
    const target = columns[targetIndex];
    const startX = columnIndex * columnStep + (left ? cardWidth : 0);
    const endX = targetIndex * columnStep + (left ? 0 : cardWidth);
    const elbow = (startX + endX) / 2;
    return column.cards.map((_, index) => {
      const y = centerY(column, index);
      const endY = centerY(target, Math.floor(index * target.cards.length / column.cards.length));
      return `M${startX} ${y}H${elbow}V${endY}H${endX}`;
    });
  }).join(" ");
  return `<div class="tournamentBracket" tabindex="0" role="region" aria-label="Scrollable knockout bracket">
    <div class="tournamentDiagram" style="width:${width}px;height:${height}px">
      <svg aria-hidden="true" width="${width}" height="${height}"><path d="${paths}"/></svg>
      ${columns.map((column, columnIndex) => `<div class="tournamentRound" style="left:${columnIndex * columnStep}px;width:${cardWidth}px">
        <h3><strong>${column.label}</strong><span>${column.detail}</span></h3>
        ${column.cards.map((card, index) => `<div class="tournamentBracketNode" style="top:${centerY(column, index)}px">${card}</div>`).join("")}
      </div>`).join("")}
    </div>
  </div>`;
}

function renderDraw(tournament, view) {
  const remaining = tournamentStartTime(tournament) - Date.now();
  const waitingForStart = remaining > 0;
  const fixtures = fixtureSchedule(view, tournament.settings);
  const byMatch = new Map(fixtures.map(fixture => [fixture.match.id, fixture]));
  const qualified = new Set(view.qualified);
  const projected = new Set(view.projectedQualified);
  const name = uid => escape(tournament.entries[uid]);
  const manage = canManage(user);
  const inPerson = tournament.settings.playMode !== "online";
  const slot = uid => uid === null ? "Bye" : uid === undefined ? "TBD" : name(uid);
  const entrant = hasJoined(tournament);
  const myPlayer = myEntrantId(tournament);
  const isYou = uid => entrant && myPlayer === uid;
  const standingsName = uid => isYou(uid) ? `<strong class="tournamentOwnStanding">${name(uid)}</strong>` : name(uid);
  const myFixtures = entrant ? fixtures.filter(({ match }) => match.a === myPlayer || match.b === myPlayer) : [];
  const fixturePriority = { "in-play": 0, ready: 1, invited: 2, queued: 3 };
  const byReadiness = (a, b) => fixturePriority[fixtureStatus(a)] - fixturePriority[fixtureStatus(b)] ||
    (a.queueRank ?? Infinity) - (b.queueRank ?? Infinity);
  const myUpcoming = myFixtures.filter(({ match }) => !match.result).sort(byReadiness);
  const mainPlaces = bracketPlacings(view.rounds, view.thirdPlaceMatch);
  const platePlaces = bracketPlacings(view.plateRounds);
  const finished = tournament.status === "complete" || view.complete;
  const outcome = (uid, placing) => {
    const plate = platePlaces.has(uid) ? "Plate " : "";
    if (placing?.place === 1 || view.winners.includes(uid)) return plate ? "Plate winner" : "Winner";
    if (placing?.place === 2) return plate ? "Plate runner-up" : "Runner-up";
    if (placing?.stage) return plate ? plate + placing.stage.toLowerCase() : placing.stage;
    if (placing?.place) return placing.place === 3 ? "Third place" : "Fourth place";
    return view.groups.length ? "Group stage" : "Withdrawn";
  };
  const won = entrant && (view.winners.includes(myPlayer) || view.plateWinner === myPlayer);
  const out = entrant && !won && (Object.hasOwn(tournament.withdrawn ?? {}, myPlayer) || view.complete ||
    (qualified.size > 0 && !qualified.has(myPlayer) && !view.plateQualified.includes(myPlayer)) ||
    myFixtures.some(({ match }) => match.roundSize && match.result && match.winner !== myPlayer));

  function fixtureStatus({ match, available }) {
    if (match.result) return "complete";
    const session = tournament.matchSessions?.[match.id];
    if (session?.status === "playing") return "in-play";
    if (session?.status === "invited") return "invited";
    const activity = !simulatedResults && tournament.activeMatches?.[match.id];
    if (activity?.parked || Date.now() - (activity?.updatedAt?.toMillis?.() ?? 0) < tournamentActivityTimeout) return "in-play";
    return available && !waitingForStart ? "ready" : "queued";
  }

  function statusPill(status, board) {
    const label = { complete: "Complete", "in-play": "In play", ready: "Ready", invited: "Awaiting acceptance", queued: "In queue" }[status];
    return `<strong class="tournamentStatusPill" data-status="${status}">${status === "complete" ? "" : board ? `Board ${board} · ` : "Online · "}${label}</strong>`;
  }

  const queuePositions = new Map();
  if (entrant) {
    const boardQueues = new Map();
    for (const fixture of fixtures) {
      if (!fixture.board || fixtureStatus(fixture) !== "queued") continue;
      const position = (boardQueues.get(fixture.board) ?? 0) + 1;
      boardQueues.set(fixture.board, position);
      queuePositions.set(fixture.match.id, position);
    }
  }

  function player(uid, legs, winner, source = "") {
    const label = uid === undefined && source ? escape(source) : slot(uid);
    return `<div class="tournamentPlayer ${winner ? "tournamentWinner" : ""}${isYou(uid) ? " tournamentYou" : ""}">
      ${avatar(uid, tournament.entries[uid])}<div class="tournamentPlayerIdentity">
      <span class="tournamentPlayerName" title="${label}">${label}</span></div>
      ${legs == null ? "" : `<b>${escape(legs)}</b>`}
    </div>`;
  }

  function scoreLinks(match) {
    if (user?.status !== "Active" || waitingForStart || simulatedResults || match.result) return "";
    const session = tournament.matchSessions?.[match.id];
    const participant = [match.a, match.b].includes(inPerson ? myPlayer : user.uid);
    const link = (mode, label) => `<a class="tournamentScore" href="${scorerUrl(id, match.id, testMode, mode)}">${label}</a>`;
    if (session) {
      if (inPerson) return session.owner === user.uid ? link("chalk", "Resume scoring") :
        session.status === "released" && canMarkInPerson(tournament, user, user.uid) ? link("chalk", "Take over scoring") : "";
      if (session.mode === "shared" && participant) {
        return link("shared", session.status === "invited"
          ? session.owner === user.uid ? "View invite" : "Accept match"
          : "Open match");
      }
      if (session.mode === "chalk" && session.owner === user.uid) return link("chalk", "Resume scoring");
      return "";
    }
    if (!byMatch.get(match.id)?.available) return "";
    const shared = !inPerson && participant && ![match.a, match.b].some(uid => /^(dummy-\d+$|profile:|guest:)/.test(uid));
    const chalk = canMarkInPerson(tournament, user, user.uid);
    return [
      shared ? link("shared", "Invite opponent") : "",
      chalk ? link("chalk", participant ? "Play match" : "Mark match") : ""
    ].filter(Boolean).join("");
  }

  function matchCard(match, bracket = false) {
    const { a, b, result, bye, winner } = match;
    if (bye && !winner) return '<div class="tournamentMatch tournamentEmpty">Empty pairing</div>';
    return `<div class="tournamentMatch">
      ${player(a, result?.left.legs, winner === a && Boolean(a), bracket ? match.openingLabels?.[0] : "")}
      ${player(b, result?.right.legs, winner === b && Boolean(b), bracket ? match.openingLabels?.[1] : "")}
      ${bye ? '<div class="tournamentMatchMeta">Advances by bye</div>' : bracket && result?.forfeit ? '<div class="tournamentMatchMeta">Forfeit</div>' : ""}
    </div>`;
  }

  function fixtureCard(fixture) {
    const { match, stage, board } = fixture;
    const { a, b, result } = match;
    const status = fixtureStatus(fixture);
    const format = result ? result.format : matchSettings(tournament.settings, match);
    const formatLabel = format ? `${format.gameType === "bestOf" ? "Best of" : "First to"} ${Number(format.legsCount)}` : "";
    const actions = scoreLinks(match);
    const canSkip = manage && inPerson && !waitingForStart && !simulatedResults && ["ready", "queued"].includes(status) &&
      ["previous match", null].includes(fixture.waitingFor) && !tournament.activeMatches?.[match.id] &&
      deferFixture(view, tournament.settings, match.id);
    const skip = canSkip ? `<button type="button" class="tournamentEntryButton" data-skip-fixture="${escape(match.id)}">Skip</button>` : "";
    const canManageMatch = manage && !waitingForStart && !simulatedResults && match.ready && !result &&
      !(fixture.phase > 0 && !view.groupsDone);
    const session = tournament.matchSessions?.[match.id];
    const promote = canManageMatch && inPerson && !session && !tournament.activeMatches?.[match.id] && status === "queued"
      ? `<button type="button" class="tournamentEntryButton" data-prioritise-fixture="${escape(match.id)}">Move up</button>` : "";
    const manual = canManageMatch
      ? `<button type="button" class="tournamentEntryButton" data-manual-fixture="${escape(match.id)}">Enter result</button>` : "";
    const release = canManageMatch && inPerson && session?.mode === "chalk" && session.status === "playing"
      ? `<button type="button" class="tournamentEntryButton" data-release-fixture="${escape(match.id)}">Release scorer</button>` : "";
    const clearStats = manage && !simulatedResults && result?.submissionId && !result.manual && !result.forfeit
      ? `<button type="button" class="tournamentEntryButton" data-clear-fixture-stats="${escape(match.id)}">Remove match stats</button>` : "";
    const details = [formatLabel, result?.manual ? "Result entered manually" : "", result?.forfeit ? "Forfeit" : result?.winnerIndex === -1 ? "Draw" : ""].filter(Boolean).join(" · ");
    return `<article class="tournamentFixture" data-fixture-status="${status}">
      <div class="tournamentFixtureMeta"><div class="tournamentFixtureStage"><strong>${escape(stage)}</strong>
        ${details ? `<span>${details}</span>` : ""}</div>
        ${statusPill(status, board)}
      </div>
      ${matchCard(match)}
      ${actions || skip || promote || manual || release ? `<div class="tournamentScoringLinks">${actions}${skip}${promote}${manual}${release}</div>` : ""}
      ${result && !result.forfeit && !result.manual ? `<div class="tournamentMatchStatsRow"><details data-section="${match.id}"><summary>Match stats</summary>
        ${table("Match statistics", ["Player", ...statHeaders], [[name(a), ...statValues(result.left)], [name(b), ...statValues(result.right)]])}
      </details>${clearStats}</div>` : ""}
    </article>`;
  }

  const tabs = [
    "fixtures",
    ...(view.groups.length ? ["groups"] : []),
    ...(view.rounds.length ? ["bracket"] : []),
    "stats"
  ];
  if (!tabs.includes(selectedTab)) selectedTab = tabs[0];
  const tab = selectedTab;
  let panel;
  if (tab === "bracket") {
    const plate = selectedBracket === "plate" && view.plateRounds.length > 0;
    const rounds = plate ? view.plateRounds : view.rounds;
    const mainEntrants = view.mainCount;
    const entrantTotal = plate ? view.plateCount : mainEntrants;
    panel = `${view.plateRounds.length ? `<div class="tournamentTabs tournamentBracketSwitch" role="group" aria-label="Select bracket">
        <button type="button" data-bracket="main" aria-pressed="${!plate}"><svg viewBox="0 0 24 24" aria-hidden="true">${tabIcons.bracket}</svg><span>Main tournament</span></button>
        <button type="button" data-bracket="plate" aria-pressed="${plate}"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/></svg><span>Plate</span></button>
      </div>` : ""}
      <p class="tournamentHint">Scroll sideways to follow the draw.</p>
      ${bracketDiagram(rounds, entrantTotal, match => matchCard(match, true), player)}`;
  } else if (tab === "groups" && tournament.settings.singleGroup) {
    const { bonus180, bonusBull } = tournament.settings;
    const rows = view.groups[0].rows;
    panel = `<article class="tournamentGroup tournamentLeagueTable">
      <h3>Leaderboard</h3>
      ${table("Round-robin leaderboard", ["Player", "P", "W", "D", "L", "±",
        ...(bonus180 ? ["180 +"] : []), ...(bonusBull ? ["Bull +"] : []), "Pts"],
        rows.map(row => [standingsName(row.id), row.played, row.wins, row.draws, row.played - row.wins - row.draws,
          row.legsFor - row.legsAgainst, ...(bonus180 ? [row.bonus180 ?? 0] : []),
          ...(bonusBull ? [row.bonusBull ?? 0] : []), groupPoints(row)]), true,
        rows.map(row => (qualified.has(row.id) || projected.has(row.id)) ? "tournamentMainRow" : ""))}
      <p class="tournamentHint">Win 3 · Draw 1 · Loss 0${bonus180 ? " · +1 per 180" : ""}${bonusBull ? " · +1 per bullseye checkout" : ""}</p>
    </article>`;
  } else if (tab === "groups") {
    const advancing = qualified.size ? qualified : projected;
    const plateAdvancing = new Set(qualified.size ? view.plateQualified : view.projectedPlateQualified);
    const showPlate = plateAdvancing.size > 0;
    const mainPlaces = view.mainCount;
    const path = uid => advancing.has(uid) ? "Main" : plateAdvancing.has(uid) ? "Plate" : "";
    panel = `<div class="tournamentSectionHeading">
      ${view.rounds.length ? `<p class="tournamentQualificationCounts"><span class="tournamentProgressMain">${Number(mainPlaces)} to Main</span>
        <span class="tournamentProgressPlate">${view.plateCount} to Plate</span></p>` : ""}
      <button type="button" class="tournamentEntryButton tournamentInfo" data-group-info aria-haspopup="dialog" aria-label="Group qualification rules">i</button></div>
      ${projected.size ? `<p class="tournamentHint">${showPlate ? "Main and Plate positions are" : "Main tournament positions are"} provisional until the group stage finishes.</p>` : ""}
      <div class="tournamentGroups">${view.groups.map(group => {
        const draws = matchSettings(tournament.settings, group.matches[0] ?? { id: "g" }).allowDraw ||
          group.rows.some(row => row.draws);
        const groupMain = group.rows.filter(row => advancing.has(row.id)).length;
        return `<article class="tournamentGroup">
        <h3>Group ${escape(group.name)}</h3>
        ${advancing.size ? `<p class="tournamentQualificationCounts"><span class="tournamentProgressMain">${groupMain} Main</span>
          <span class="tournamentProgressPlate">${group.rows.filter(row => plateAdvancing.has(row.id)).length} Plate</span></p>` : ""}
        ${table(`Group ${escape(group.name)} standings`, ["Player", "P", "W", ...(draws ? ["D"] : []), "L", "+/-", "Avg", "Pts"],
          group.rows.map(row => [standingsName(row.id) + (path(row.id) ? ` <span class="tournamentProgress tournamentProgress${path(row.id)}">${path(row.id)}</span>` : ""),
            row.played, row.wins, ...(draws ? [row.draws] : []), row.played - row.wins - row.draws,
            (row.legsFor > row.legsAgainst ? "+" : "") + (row.legsFor - row.legsAgainst),
            average(row.totalScored, row.dartsThrown), groupPoints(row)]), true,
          group.rows.map((row, index) => [
            path(row.id) === "Main" ? "tournamentMainRow" : "",
            path(row.id) === "Plate" && index > 0 && path(group.rows[index - 1].id) === "Main" ? "tournamentPlateCut" : ""
          ].filter(Boolean).join(" ")))}
      </article>`;
      }).join("")}</div>`;
  } else if (tab === "fixtures") {
    const showResults = finished || selectedMatches === "results";
    const visibleFixtures = fixtures.filter(fixture => Boolean(fixture.match.result) === showResults);
    if (!showResults) visibleFixtures.sort(byReadiness);
    panel = `${finished ? "" : `<div class="tournamentMatchFilters">
      <div class="tournamentTabs tournamentBracketSwitch" role="group" aria-label="Match view">
        <button type="button" data-matches="fixtures" aria-pressed="${!showResults}"><svg viewBox="0 0 24 24" aria-hidden="true">${tabIcons.fixtures}</svg><span>Fixtures</span></button>
        <button type="button" data-matches="results" aria-pressed="${showResults}"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="4" width="14" height="16" rx="2"/><path d="m8 12 2 2 5-5"/></svg><span>Results</span></button>
      </div>
      </div>`}
      ${visibleFixtures.length ? `<div class="tournamentFixtures">${visibleFixtures.map(fixtureCard).join("")}</div>`
        : `<p>${showResults ? "No results yet." : "No upcoming fixtures."}</p>`}`;
  } else {
    const byName = (a, b) => tournament.entries[a.id].localeCompare(tournament.entries[b.id]);
    const legDifference = row => row.legsFor - row.legsAgainst;
    const average = row => row.dartsThrown ? row.totalScored / row.dartsThrown : 0;
    const placing = row => mainPlaces.get(row.id) ?? platePlaces.get(row.id);
    const tier = row => mainPlaces.has(row.id) ? 0 : platePlaces.has(row.id) ? 1 : 2;
    const ranked = finished && (mainPlaces.size > 0 || platePlaces.size > 0);
    const rows = [...view.players].sort((a, b) => (ranked ? tier(a) - tier(b) ||
      (placing(a)?.place ?? Infinity) - (placing(b)?.place ?? Infinity) ||
      legDifference(b) - legDifference(a) || average(b) - average(a) : 0) || byName(a, b));
    panel = table("Tournament statistics", [...(ranked ? ["Place"] : []), "Player", "Played", "W",
      ...(finished ? ["Finish"] : []), ...statHeaders],
      rows.map((row, index) => [...(ranked ? [index + 1] : []), name(row.id), row.played, row.wins,
        ...(finished ? [outcome(row.id, placing(row))] : []), ...statValues(row)]));
  }

  function personalFixture(fixture, index) {
    const { match, board, stage } = fixture;
    const opponent = match.a === myPlayer ? match.b : match.a;
    const status = fixtureStatus(fixture);
    const position = queuePositions.get(match.id);
    const actions = scoreLinks(match);
    return `<li class="${index === 0 ? "tournamentNextFixture" : ""}">
      <div class="tournamentPersonalOpponent">${avatar(opponent, tournament.entries[opponent])}
        <div>${index === 0 ? `<span class="tournamentPersonalLabel">${status === "ready" ? "You’re up" : status === "in-play" ? "Current match" : "Next match"}</span>` : ""}
        <strong>${opponent ? `vs ${name(opponent)}` : "Opponent TBD"}</strong>
        <p>${escape(stage)}</p></div></div>
      <div class="tournamentPersonalPosition">${statusPill(status, board)}
        ${position ? `<span>Queue position ${position}</span>` : ""}</div>
      ${actions ? `<div class="tournamentScoringLinks">${actions}</div>` : ""}
    </li>`;
  }

  return `
    ${waitingForStart ? `<section class="tournamentPanel tournamentCallup"><div>
      <p class="tournamentKicker">Online tournament</p><strong>Starts in <span data-start-countdown>${Number.isFinite(remaining) ? countdownLabel(remaining) : "…"}</span></strong>
    </div></section>` : ""}
    ${entrant ? `<section class="tournamentPlayerSummary" aria-label="Your tournament status">
      <div class="tournamentPlayerSummaryHeading">${avatar(myPlayer, tournament.entries[myPlayer])}<strong>${name(myPlayer)}</strong>
        <span class="tournamentPlayerState${out && !finished ? " tournamentPlayerOut" : ""}">${finished ? "Played" : won ? "Winner" : out ? "Out" : "Alive"}</span></div>
      ${finished ? `<p>${view.players.find(row => row.id === myPlayer)?.played ?? 0} matches played · ${escape(outcome(myPlayer, mainPlaces.get(myPlayer) ?? platePlaces.get(myPlayer)))}</p>` : myUpcoming.length ? `<h2>My upcoming matches</h2>
        <ol class="tournamentPersonalFixtures">${myUpcoming.slice(0, 3).map(personalFixture).join("")}</ol>
        ${myUpcoming.length > 3 ? `<details class="tournamentMoreFixtures" data-section="personal-upcoming">
          <summary>Show more</summary>
          <ol class="tournamentPersonalFixtures" start="4">${myUpcoming.slice(3).map(fixture => personalFixture(fixture, -1)).join("")}</ol>
          <button type="button" class="tournamentShowLess">Show less <span aria-hidden="true">⌃</span></button>
        </details>` : ""}`
        : `<p>${won || out ? "No remaining matches" : "Awaiting your next fixture"}</p>`}
    </section>` : ""}
    ${testMode && manage && (!view.complete || simulatedResults) ? `<div class="tournamentPanel tournamentSimulation">
      ${!view.complete ? '<button type="button" class="tournamentEntryButton tournamentEntryView" data-simulation="next">Simulate next match</button><button type="button" class="tournamentEntryButton" data-simulation="run">Simulate remaining matches</button>' : ""}
      ${simulatedResults ? '<button type="button" class="tournamentEntryButton" data-simulation="undo">Clear last result</button><button type="button" class="tournamentEntryButton" data-simulation="clear">Clear simulated results</button>' : ""}
      <p class="tournamentHint">${simulatedResults ? `${Object.keys(simulatedResults).length} simulated in this preview.` : "Preview results for every entrant, including yourself. Nothing is saved."}</p>
    </div>` : ""}
    ${inPerson && !user && !view.complete ? `<a class="tournamentEntryButton tournamentEntryView tournamentMarkerAction"
      href="auth.html?redirect=${encodeURIComponent(tournamentUrl(id, testMode))}">Sign in to mark</a>` : ""}
    <div class="tournamentTabs" role="tablist" aria-label="Tournament views">
      ${tabs.map(key => `<button id="tournament-tab-${key}" type="button" role="tab" data-tab="${key}"
        aria-selected="${tab === key}" aria-controls="tournamentView" tabindex="${tab === key ? 0 : -1}">
        <svg viewBox="0 0 24 24" aria-hidden="true">${tabIcons[key]}</svg><span>${key === "fixtures" && finished ? "Results" : key === "groups" && tournament.settings.singleGroup ? "Leaderboard" : tabLabels[key]}</span></button>`).join("")}
    </div>
    <section id="tournamentView" class="tournamentPanel" role="tabpanel" aria-labelledby="tournament-tab-${tab}" tabindex="0">${panel}</section>`;
}

let activityExpiry;

function render() {
  clearTimeout(activityExpiry);
  currentView = null;
  winnerPanel.hidden = true;
  $("tournamentPlayerTotals").hidden = true;
  const manage = canManage(user);
  rulesButton.hidden = !id || !manage || !current || (current.status === "complete" && !canDeleteTournament(current, user));
  infoButton.hidden = playerCount.hidden = !id || !current || (testMode && !manage);
  $("tournamentLiveBadge").hidden = infoButton.hidden || current?.status !== "live";
  $("tournamentSetup").hidden = Boolean(id) || !manage;
  $("tournamentTestBadge").hidden = !testMode || !current || !manage;
  if (testMode && !manage) {
    content.replaceChildren();
    $("tournamentTitle").textContent = "Test tournaments";
    $("tournamentIntro").textContent = "Private tournaments for site administrators.";
    document.title = "Oche Ness Monsters | Test tournaments";
    return;
  }
  if (!loaded) return;
  if (openRosterId) renderPlayerList(findTournament(openRosterId.id, openRosterId.isTest));
  if (!id) {
    renderLobby();
    return;
  }
  if (!current) {
    content.replaceChildren();
    message("Tournament not found.");
    return;
  }
  const expanded = new Set([...content.querySelectorAll("details[open]")].map(detail => detail.dataset.section));
  const bracket = content.querySelector(".tournamentBracket");
  if (bracket) bracketScroll = { left: bracket.scrollLeft, top: bracket.scrollTop };
  const focusedTab = document.activeElement?.dataset.tab;
  document.title = `Oche Ness Monsters | ${current.title}`;
  $("tournamentTitle").textContent = current.title;
  const count = Object.keys(current.entries).length;
  playerCount.setAttribute("aria-label", `View ${count} ${count === 1 ? "player" : "players"}`);
  const status = simulatedResults ? "Simulation preview" : current.status === "complete" ? "Completed" : statusLabels[current.status];
  $("tournamentIntro").textContent = `${testMode ? "Private test · " : ""}${status} · ${settingsLabel(current.settings)}`;
  const tournament = simulatedResults
    ? { ...current, results: { ...current.results, ...simulatedResults } }
    : current;
  const resultsWithLegs = Object.fromEntries(Object.entries(tournament.results ?? {}).map(([matchId, result]) => {
    const legs = historicalLegs[matchId];
    if (!legs || result.manual || result.forfeit) return [matchId, result];
    const withLeg = (side, darts) => side?.legs > 0 && !side.fastestLeg &&
      Number.isSafeInteger(darts) && darts > 0 && darts <= side.dartsThrown ? { ...side, fastestLeg: darts } : side;
    return [matchId, { ...result, left: withLeg(result.left, legs[0]), right: withLeg(result.right, legs[1]) }];
  }));
  currentView = current.status === "open" ? null : tournamentView({ ...tournament, results: resultsWithLegs });
  const totals = $("tournamentPlayerTotals");
  const { main, plate } = remainingPlayers(currentView, count);
  const finished = current.status === "complete" || currentView?.complete;
  totals.innerHTML = finished ? `<span>Entries <strong>${count}</strong></span>` : `<span>Players <strong>${main}</strong></span>${plate !== null && plate !== undefined ? `<span>Plate players <strong>${plate}</strong></span>` : ""}`;
  totals.hidden = false;
  if (current.status === "live" && !simulatedResults) {
    const now = Date.now();
    const expiry = Math.min(...Object.entries(current.activeMatches ?? {})
      .filter(([matchId]) => !current.results[matchId])
      .map(([, activity]) => (activity?.updatedAt?.toMillis?.() ?? 0) + tournamentActivityTimeout)
      .filter(time => time > now));
    if (Number.isFinite(expiry)) activityExpiry = setTimeout(render, expiry - now);
  }
  winnerPanel.innerHTML = winnerMarkup(tournament, currentView, finished);
  winnerPanel.querySelectorAll("img").forEach(img => img.addEventListener("error", () => { img.hidden = true; }, { once: true }));
  winnerPanel.hidden = !winnerPanel.innerHTML;
  const rosterAccess = !finished && canEditInPersonRoster(current, user);
  const editingRoster = rosterAccess && tournamentSection === "players";
  const activeRosterField = document.activeElement?.dataset.rosterIndex;
  const selection = activeRosterField === undefined ? null :
    [document.activeElement.selectionStart, document.activeElement.selectionEnd];
  if (editingRoster) void loadRosterProfiles();
  content.innerHTML = (rosterAccess ? `<div class="tournamentTabs tournamentSectionTabs" role="group" aria-label="Tournament sections">
    <button type="button" data-section-tab="players" aria-pressed="${editingRoster}"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2m0-15a3 3 0 0 1 0 6m2 2a5 5 0 0 1 4 5v2"/></svg>Players</button>
    <button type="button" data-section-tab="tournament" aria-pressed="${!editingRoster}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4h10v5a5 5 0 0 1-10 0Zm0 2H4v2a4 4 0 0 0 4 4m9-6h3v2a4 4 0 0 1-4 4m-4 2v6m-4 0h8"/></svg>Tournament</button>
  </div>` : "") + (editingRoster ? renderRosterEditor() : currentView ? renderDraw(tournament, currentView) : renderRoster(current));
  if (selection) {
    const input = $(`tournament-entrant-${activeRosterField}`);
    input?.focus({ preventScroll: true });
    input?.setSelectionRange(...selection);
  }
  content.querySelectorAll("details[data-section]").forEach(detail => { detail.open = expanded.has(detail.dataset.section); });
  const nextBracket = content.querySelector(".tournamentBracket");
  if (nextBracket) nextBracket.scrollTo(bracketScroll);
  if (focusedTab) $(`tournament-tab-${selectedTab}`)?.focus({ preventScroll: true });
  if (!editingRoster) showTournamentOutcome();
  const countdown = content.querySelector("[data-start-countdown]");
  if (countdown && Number.isFinite(tournamentStartTime(current))) {
    const tick = () => {
      if (!countdown.isConnected) return;
      const remaining = tournamentStartTime(current) - Date.now();
      if (remaining <= 0) render();
      else {
        countdown.textContent = countdownLabel(remaining);
        setTimeout(tick, Math.min(1000, remaining));
      }
    };
    setTimeout(tick, 1000);
  }
}

async function action(button, work) {
  if (busy) return;
  busy = true;
  if (button) button.disabled = true;
  message("");
  try {
    await work();
  } catch (error) {
    message(tournamentError(error));
    $("tournamentMessage").scrollIntoView({ block: "nearest" });
  } finally {
    busy = false;
    if (button) button.disabled = false;
    if (loaded) render();
  }
}

dialog.addEventListener("click", event => {
  const deleteButton = event.target.closest("[data-delete-tournament]");
  if (!deleteButton) return;
  if (!id || !canDeleteTournament(current, user)) return;
  if (!window.confirm(`Delete “${current.title}” permanently? Entries and results will be removed.`)) return;
  const account = user;
  action(deleteButton, async () => {
    await store.deleteTournament(id, account);
    location.replace(lobbyUrl);
  });
});

form.addEventListener("input", updateFields);
form.addEventListener("submit", async event => {
  event.preventDefault();
  if (form.hidden || !canManage(user)) return;
  const { structure, singleGroup } = selectedStructure();
  const roundLengths = Object.fromEntries(["groupLegs", ...Object.values(laterRoundLegs)]
    .filter(field => !fields[field].disabled && fields[field].value !== "")
    .map(field => [field, fields[field].valueAsNumber]));
  const settings = {
    ...roundLengths,
    playMode: fields.playMode.value,
    ...(fields.playMode.value === "online" ? { startDelayMinutes: fields.startDelayMinutes.valueAsNumber } : {}),
    ...(fields.playMode.value === "inPerson" ? { boardCount: fields.boardCount.valueAsNumber } : {}),
    structure,
    ...(structure !== "groups" && fields.thirdPlacePlayoff.checked ? { thirdPlacePlayoff: true } : {}),
    ...(singleGroup ? { singleGroup: true, bonus180: fields.bonus180.checked, bonusBull: fields.bonusBull.checked } : {}),
    capacity: fields.playMode.value === "inPerson" ? null : Number(structure === "knockout" ? fields.bracket.value : fields.capacity.value),
    ...(structure === "combined" ? { plate: fields.plate.checked } : {}),
    ...(structure === "combined" && fields.plate.checked && fields.plateMode.value === "fixed"
      ? { platePlaces: fields.platePlaces.valueAsNumber } : {}),
    groupSize: structure === "knockout" || singleGroup ? null : Number(fields.groupSize.value),
    qualifiers: structure === "combined" ? singleGroup ? 4 : Number(fields.qualifiers.value) : null,
    gameType: fields.gameType.value,
    legsCount: Number(fields.legsCount.value),
    startScore: Number(fields.startScore.value === "custom" ? fields.customScore.value : fields.startScore.value),
    inMode: fields.inMode.value,
    firstThrow: fields.firstThrow.value,
    drawMode: fields.drawMode.value
  };
  if (busy) return;
  const button = $("tournamentCreate");
  const label = button.querySelector("[data-create-label]");
  const spinner = button.querySelector(".tournamentLoadingSpinner");
  const cancel = $("cancelTournamentCreate");
  busy = button.disabled = cancel.disabled = true;
  spinner.hidden = false;
  label.textContent = "Creating tournament…";
  button.setAttribute("aria-busy", "true");
  message("");
  try {
    const isTest = fields.testTournament.checked;
    const dummyCount = isTest ? fields.dummyCount.valueAsNumber : 0;
    const creationStore = isTest ? testStore : store;
    const created = await creationStore.create(fields.title.value.trim(), settings, user, dummyCount);
    location.assign(tournamentUrl(created, isTest, settings.playMode === "inPerson" ? "players" : undefined));
  } catch (error) {
    busy = button.disabled = cancel.disabled = false;
    spinner.hidden = true;
    label.textContent = "Create tournament";
    button.removeAttribute("aria-busy");
    if (error.code === "permission-denied") {
      showCreateError(error);
      setupButton.focus();
    } else {
      message(tournamentError(error));
    }
  }
});

content.addEventListener("pointerdown", event => {
  if (event.target.closest("[data-roster-option]")) event.preventDefault();
});
content.addEventListener("click", event => {
  const showLess = event.target.closest(".tournamentShowLess");
  if (showLess) {
    const more = showLess.closest("details");
    more.open = false;
    more.querySelector("summary").focus();
    return;
  }
  const clearStats = event.target.closest("[data-clear-fixture-stats]");
  if (clearStats && current && canManage(user)) {
    const matchId = clearStats.dataset.clearFixtureStats;
    const result = current.results[matchId];
    if (result?.submissionId && confirm("Remove this match’s dart stats and keep its final leg score?")) {
      action(clearStats, () => store.scoring(id, "clearResultStats", { matchId, submissionId: result.submissionId }));
    }
    return;
  }
  const promote = event.target.closest("[data-prioritise-fixture]");
  if (promote && current && canManage(user)) {
    action(promote, () => store.prioritiseFixture(id, user, promote.dataset.prioritiseFixture));
    return;
  }
  const release = event.target.closest("[data-release-fixture]");
  if (release && current && canManage(user)) {
    if (confirm("Release this match so another device can pick up scoring? Saved visits will be kept.")) {
      action(release, () => store.scoring(id, "release", { matchId: release.dataset.releaseFixture }));
    }
    return;
  }
  const manual = event.target.closest("[data-manual-fixture]");
  if (manual && current && canManage(user)) {
    const match = currentView?.matches.find(match => match.id === manual.dataset.manualFixture);
    if (!match?.ready || match.result) return;
    $("tournamentDialogTitle").textContent = "Enter match result";
    $("tournamentDialogBody").innerHTML = `<form id="tournamentManualResult">
      <p>Enter the legs won by each player. Saving ends any active scoring session for this match.</p>
      <div class="tournamentFields tournamentRuleFields">
        ${[match.a, match.b].map(entrant => `<label>${escape(current.entries[entrant])}<input name="legs" type="number" inputmode="numeric" min="0" max="19" required></label>`).join("")}
      </div><p id="tournamentManualError" role="alert"></p>
      <button class="tournamentEntryButton tournamentEntryJoin" type="submit">Save result</button>
    </form>`;
    const form = $("tournamentManualResult");
    form.addEventListener("submit", async event => {
      event.preventDefault();
      event.submitter.disabled = true;
      try {
        await store.scoring(id, "manualResult", { matchId: match.id, legs: new FormData(form).getAll("legs").map(Number) });
        dialog.close();
      } catch (error) {
        if (form.isConnected) form.querySelector("[role=alert]").textContent = tournamentError(error);
        event.submitter.disabled = false;
      }
    });
    dialog.showModal();
    return;
  }
  const skip = event.target.closest("[data-skip-fixture]");
  if (skip && current && canManage(user)) {
    action(skip, () => store.skipFixture(id, user, skip.dataset.skipFixture));
    return;
  }
  if (event.target.closest("[data-edit-draw]")) {
    rulesButton.click();
    return;
  }
  if (event.target.closest("[data-randomise-groups]") && canManage(user) && current?.status === "open") {
    const groups = previewGroups(current);
    const order = shuffle(previewOrder);
    previewOrder = order;
    const next = previewGroups(current);
    if (groups.every((group, index) => group.every(uid => next[index].includes(uid)))) {
      const left = next[0].length - 1;
      [previewOrder[left], previewOrder[left + 1]] = [previewOrder[left + 1], previewOrder[left]];
    }
    render();
    content.querySelector("[data-randomise-groups]")?.focus({ preventScroll: true });
    return;
  }
  const choice = event.target.closest("[data-roster-option]");
  if (choice) {
    const input = choice.closest(".tournamentRosterInput").querySelector("input");
    input.value = choice.dataset.rosterOption;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.focus();
    input.parentElement.querySelector(".tournamentNameSuggestions").hidden = true;
    input.setAttribute("aria-expanded", "false");
    return;
  }
  const withdrawal = event.target.closest("[data-withdraw]");
  if (withdrawal && canEditInPersonRoster(current, user)) {
    const player = withdrawal.dataset.withdraw;
    if (window.confirm(`Are you sure you want to pull ${current.entries[player]} out of the competition? Their remaining games will be forfeited.`)) {
      action(withdrawal, () => store.withdrawPlayer(id, user, player));
    }
    return;
  }

  if (canEditInPersonRoster(current, user)) {
    const section = event.target.closest("[data-section-tab]")?.dataset.sectionTab;
    if (section) {
      if (section === "players" && !rosterDraft?.dirty) resetRosterDraft();
      tournamentSection = section;
      render();
      content.querySelector(`[data-section-tab="${section}"]`)?.focus({ preventScroll: true });
      return;
    }
    if (tournamentSection === "players" && !rosterSaving) {
      if (event.target.closest("[data-roster-reset]")) {
        resetRosterDraft();
        rosterFeedback = "";
        render();
        return;
      }
      const add = event.target.closest("[data-roster-add]");
      const remove = event.target.closest("[data-roster-remove]");
      if (add || remove) {
        const rows = rosterDraft.rows;
        if (add) rows.push({ name: "" });
        else rows.splice(Number(remove.dataset.rosterRemove), 1);
        rosterDraft.dirty = true;
        render();
        if (add) $(`tournament-entrant-${rows.length - 1}`)?.focus();
        return;
      }
    }
  }
  if (event.target.closest("button[data-group-info]") && current) {
    openRosterId = null;
    dialog.classList.add("tournamentNoticeDialog");
    const { settings } = current;
    $("tournamentDialogTitle").textContent = "Group qualification";
    $("tournamentDialogBody").innerHTML = `<p>Players are ranked within each group by points, then leg difference, then three-dart average.</p>
      ${settings.structure === "combined" ? `<p>The main tournament takes ${Number(currentView?.mainCount ?? settings.qualifiers)} players. Higher group positions are taken first.
        If there are more players at the cutoff position than spaces, those spaces go to the players with the best points per match, then leg difference per match, then average.
        Depending on the draw, some third-place finishers can qualify.</p>
        <p>Lighter green rows mark main-tournament places.${settings.plate ? " The dotted line separates those places from the Plate." : ""} Positions shown during play are provisional.</p>`
      : "<p>Final group standings determine the group winners.</p>"}`;
    dialog.showModal();
    return;
  }
  const matches = event.target.closest("button[data-matches]");
  if (matches) {
    selectedMatches = matches.dataset.matches;
    render();
    content.querySelector('button[data-matches][aria-pressed="true"]')?.focus({ preventScroll: true });
    return;
  }
  const simulation = event.target.closest("button[data-simulation]");
  if (simulation && testMode && canManage(user) && current?.status === "live") {
    const mode = simulation.dataset.simulation;
    message("");
    if (mode === "clear") {
      simulatedResults = null;
    } else if (mode === "undo") {
      const resultIds = Object.keys(simulatedResults ?? {});
      if (resultIds.length) delete simulatedResults[resultIds.at(-1)];
      if (resultIds.length <= 1) simulatedResults = null;
    } else {
      const results = { ...current.results, ...simulatedResults };
      const additions = simulateTournamentResults({ ...current, results }, Math.random, mode === "next" ? 1 : Infinity);
      if (Object.keys(additions).length) {
        if (!simulatedResults) simulationRun++;
        simulatedResults = { ...simulatedResults, ...additions };
      } else {
        message("There are no matches ready to simulate.");
      }
    }
    render();
    if (!dialog.open) (content.querySelector(`button[data-simulation="${mode}"]`) ??
      content.querySelector("button[data-simulation]"))?.focus({ preventScroll: true });
    return;
  }
  const bracket = event.target.closest("button[data-bracket]");
  if (bracket) {
    selectedBracket = bracket.dataset.bracket;
    content.querySelector(".tournamentBracket")?.scrollTo(0, 0);
    render();
    content.querySelector('button[data-bracket][aria-pressed="true"]')?.focus();
    return;
  }
  const tab = event.target.closest("button[data-tab]");
  if (tab) {
    selectedTab = tab.dataset.tab;
    render();
    $(`tournament-tab-${selectedTab}`)?.focus({ preventScroll: true });
    return;
  }
  const playersButton = event.target.closest("button[data-players]");
  const button = event.target.closest("button[data-action]");
  if (!playersButton && !button) return;
  const card = event.target.closest("[data-tournament]");
  const tournamentId = id ?? card?.dataset.tournament;
  const isTest = id ? testMode : card?.dataset.test === "true";
  if (isTest && !canManage(user)) return;
  const tournament = findTournament(tournamentId, isTest);
  if (!tournament) return;
  if (playersButton) {
    showPlayerList(tournament, tournamentId);
    return;
  }
  if (!button || user?.status !== "Active") return;
  const join = button.dataset.action === "join";
  const account = user;
  const tournamentApi = isTest && !id ? testStore : store;
  if (["marker", "leave-marker"].includes(button.dataset.action)) {
    action(button, () => tournamentApi.scoring(tournamentId, "marker", { leave: button.dataset.action === "leave-marker" }));
    return;
  }
  action(button, async () => {
    await tournamentApi.joinOrLeave(tournamentId, account, join);
    if (join && user?.uid === account.uid) showJoinConfirmation(tournament, tournamentId);
  });
});

content.addEventListener("keydown", event => {
  const tab = event.target.closest('button[role="tab"]');
  if (!tab) return;
  const tabs = [...tab.parentElement.querySelectorAll("button[data-tab]")];
  const index = tabs.indexOf(tab);
  const next = { Home: 0, End: tabs.length - 1,
    ArrowLeft: (index + tabs.length - 1) % tabs.length, ArrowRight: (index + 1) % tabs.length }[event.key];
  if (next === undefined) return;
  event.preventDefault();
  tabs[next].click();
});

for (const root of [content, dialog]) {
  root.addEventListener("error", event => {
    if (event.target.matches(".tournamentAvatar img")) event.target.hidden = true;
  }, true);
}

content.addEventListener("focusin", event => {
  const input = event.target.closest("[data-roster-index]");
  if (input) showRosterSuggestions(input);
});
content.addEventListener("focusout", event => {
  const wrap = event.target.closest(".tournamentRosterInput");
  if (!wrap || wrap.contains(event.relatedTarget)) return;
  wrap.querySelector(".tournamentNameSuggestions").hidden = true;
  const input = wrap.querySelector("input");
  input.setAttribute("aria-expanded", "false");
  const publicName = rosterAliases.get(rosterNameKey(input.value));
  const fullName = publicName && rosterIdentities.get(rosterNameKey(publicName))?.fullName;
  if (!input.readOnly && fullName && input.value !== fullName) {
    input.value = fullName;
    rosterDraft.rows[Number(input.dataset.rosterIndex)].name = fullName;
    updateRosterNameBadge(input);
  }
});
content.addEventListener("keydown", event => {
  const wrap = event.target.closest(".tournamentRosterInput");
  const list = wrap?.querySelector(".tournamentNameSuggestions");
  if (!list || list.hidden) return;
  const options = [...list.querySelectorAll("button")];
  const input = wrap.querySelector("input");
  if (event.key === "Escape") {
    event.preventDefault();
    input.focus();
    list.hidden = true;
    input.setAttribute("aria-expanded", "false");
  } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    const index = options.indexOf(document.activeElement);
    const next = index < 0 ? (event.key === "ArrowDown" ? 0 : options.length - 1) :
      (index + (event.key === "ArrowDown" ? 1 : -1) + options.length) % options.length;
    options[next]?.focus();
  }
});

content.addEventListener("change", event => {
  if (event.target.form?.id !== "tournamentDrawForm" || !content.querySelector(".tournamentGroupPreview")) return;
  const groups = previewGroups(current);
  content.querySelectorAll(".tournamentGroupPreview ul").forEach((list, index) => {
    list.innerHTML = groupPreviewPlayers(groups[index], current);
  });
});

content.addEventListener("input", event => {
  if (event.target.dataset.rosterIndex !== undefined) {
    rosterDraft.rows[Number(event.target.dataset.rosterIndex)].name = event.target.value;
    updateRosterNameBadge(event.target);
    showRosterSuggestions(event.target);
    rosterDraft.dirty = true;
  }
  if (event.target.dataset.markerIndex !== undefined) {
    rosterDraft.rows[Number(event.target.dataset.markerIndex)].markerOnly = event.target.checked;
    rosterDraft.dirty = true;
  }
  if (event.target.form?.id === "tournamentDrawForm") seedInputs.set(event.target.name, event.target.value);
});

content.addEventListener("submit", async event => {
  if (event.target.id === "tournamentRosterForm") {
    event.preventDefault();
    if (rosterSaving || !canEditInPersonRoster(current, user)) return;
    const draft = rosterDraft;
    const live = current.status === "live";
    const entriesClosed = firstKnockoutRoundFinished(current);
    const additions = draft.rows.filter(row => !Object.hasOwn(draft.original, row.entrantId ?? "") && !row.markerOnly && !entriesClosed && row.name.trim()).length;
    if (live && additions && !window.confirm(`Add ${additions} late ${additions === 1 ? "player" : "players"} and update the tournament fixtures?`)) return;
    rosterSaving = true;
    rosterFeedback = "";
    render();
    try {
      await loadRosterProfiles();
      const rows = draft.rows.filter(row => row.name.trim()).map(row => {
        if (row.entrantId && draft.original[row.entrantId] &&
            (live || fullRosterName(current, row.entrantId, draft.original[row.entrantId]) === row.name)) {
          return { ...row, name: draft.original[row.entrantId],
            fullName: fullRosterName(current, row.entrantId, draft.original[row.entrantId]) };
        }
        const profile = rosterAliases.get(rosterNameKey(row.name));
        const name = profile || row.name;
        const oldName = draft.original[row.entrantId] ?? draft.originalMarkers[row.entrantId];
        return { name, fullName: rosterIdentities.get(rosterNameKey(name))?.fullName || row.name, entrantId: oldName === name ? row.entrantId : undefined,
          linked: Boolean(profile), markerOnly: row.markerOnly || entriesClosed };
      });
      await store.saveInPersonRoster(id, user, draft.original, draft.originalMarkers, rows);
      rosterDraft.dirty = false;
      rosterFeedback = "Players saved.";
    } catch (error) {
      rosterFeedback = tournamentError(error);
    } finally {
      rosterSaving = false;
      render();
    }
    return;
  }
  if (event.target.id !== "tournamentDrawForm") return;
  event.preventDefault();
  if (!canManage(user)) return;
  if (canEditInPersonRoster(current, user) && rosterDraft?.dirty) {
    message("Save or discard your player edits before starting the tournament.");
    return;
  }
  const seeds = Object.fromEntries([...new FormData(event.target)].map(([uid, seed]) => [uid, Number(seed)]));
  const delay = current.settings.playMode === "online" ? current.settings.startDelayMinutes : 0;
  if (!window.confirm(delay ? `Close entries and start the ${delay}-minute countdown?` : current.settings.playMode === "online" ? "Start the tournament and close entries?" : "Start the tournament and generate the draw?")) return;
  action(event.submitter, () => store.start(id, seeds, current.settings.structure === "knockout" ? undefined : previewOrder));
});

let historicalLegs = {};
let historicalLegsRequested = false;

function loadHistoricalLegs() {
  if (!id || testMode || user?.status !== "Active" || historicalLegsRequested ||
      !Object.values(current?.results ?? {}).some(result => !result.manual && !result.forfeit &&
        [result.left, result.right].some(side => side?.legs > 0 && !side.fastestLeg))) return;
  historicalLegsRequested = true;
  const account = user;
  store.loadHistoricalLegs(id).then(legs => {
    if (user !== account) return;
    historicalLegs = legs;
    render();
  }).catch(error => console.warn("Could not load historical tournament legs", error));
}

async function initialise() {
  fields.boardCount.max = maxBoards;
  updateFields();
  if (id && !testMode) loadPhotos();
  store = await tournamentStore(testMode);
  if (!id) testStore = await tournamentStore(true);
  setCreateForm(false);
  const onError = error => message(tournamentError(error));
  const watch = () => id
    ? store.watchTournament(id, tournament => {
      if (simulatedResults && Object.keys(current.results).length !== Object.keys(tournament?.results ?? {}).length) {
        simulatedResults = null;
      }
      current = tournament;
      loadHistoricalLegs();
      if (!loaded) message("");
      loaded = true;
      render();
    }, onError)
    : store.watchLobby(tournaments => {
      lobby = tournaments;
      if (!loaded) message("");
      loaded = true;
      render();
    }, onError);
  let stopWatching;
  const { auth, authSdk } = await window.ONMFirebase.authReady;
  authSdk.onAuthStateChanged(auth, async account => {
    if (dialog.open) dialog.close();
    openRosterId = null;
    user = null;
    historicalLegs = {};
    historicalLegsRequested = false;
    setupButton.disabled = false;
    setCreateForm(false);
    render();
    stopWatching?.();
    stopWatching = undefined;
    testLobby = [];
    if (testMode) {
      current = null;
      simulatedResults = null;
      lobby = [];
      loaded = false;
      render();
      message("Loading test tournaments…", true);
    }
    try {
      const profile = account ? await window.ONMFirebase.loadOwnUser() : null;
      if ((account?.uid ?? null) !== (auth.currentUser?.uid ?? null)) return;
      user = profile;
      loadHistoricalLegs();
      if (!id && user && !user.photoUrl) loadPhotos();
      render();
      if (testMode) {
        if (canManage(user)) stopWatching = watch();
        else message("Sign in as a site administrator to view test tournaments.");
      } else if (!id && canManage(user)) {
        stopWatching = testStore.watchLobby(tournaments => {
          if (!canManage(user)) return;
          testLobby = tournaments.map(tournament => ({ ...tournament, isTest: true }));
          render();
        }, onError);
      }
    } catch (error) {
      message(tournamentError(error));
    }
  });
  if (!testMode) watch();
}

initialise().catch(error => message(tournamentError(error)));
