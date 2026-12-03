import { tournamentView } from "./tournament-engine.mjs?v=20261203-knockout-queues";
import { rosterNameKey } from "./tournament-store.mjs?v=20261203-knockout-queues";

export function competitionAccolades(tournaments, playerName) {
  const nameKey = rosterNameKey(playerName);
  if (!nameKey) return [];
  const profileId = `profile:${encodeURIComponent(nameKey)}`;

  return tournaments.flatMap(tournament => {
    if (tournament.status !== "complete" || tournament.isTest || !tournament.title) return [];
    const view = tournamentView(tournament);
    if (!view.complete) return [];
    const won = view.winners.some(id => {
      if (/^(guest:|dummy-\d+$)/.test(id)) return false;
      return id === profileId || rosterNameKey(tournament.entries[id] ?? "") === nameKey;
    });
    if (!won) return [];
    const league = tournament.settings.singleGroup === true;
    return [{
      icon: league ? "🏅" : "🏆",
      title: `${tournament.title} ${view.winners.length > 1 ? "Group Winner" : "Winner"}`
    }];
  });
}

export async function fetchCompetitionAccolades(playerName) {
  const { db, firestoreSdk: sdk } = await window.ONMFirebase.ready;
  const query = sdk.query(sdk.collection(db, "tournaments"), sdk.where("status", "==", "complete"));
  const snapshot = await sdk.getDocs(query);
  return competitionAccolades(snapshot.docs.map(doc => doc.data()), playerName);
}
