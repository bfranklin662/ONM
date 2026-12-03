async function loadBotPlayerCount() {
  const count = document.getElementById("botGamePlayers");
  try {
    const { leaderboard } = await window.ONMBotData.fetchCommunity({
      projectId: window.ONMFirebase.config.projectId
    });
    count.querySelector("strong").textContent = `${leaderboard.length.toLocaleString("en-GB")} ${leaderboard.length === 1 ? "player" : "players"}`;
    count.hidden = false;
  } catch {
    // The game card remains usable when the leaderboard is unavailable.
  }
}
void loadBotPlayerCount();

async function initGamesPageLeagueStats(){
  const playersEl=document.getElementById("molGamePlayers");if(!playersEl)return;
  try{const {db,ref,get}=window.ONMLiveDarts,snapshot=await get(ref(db,"ratings"));playersEl.textContent=snapshot.exists()?Object.values(snapshot.val()).filter(p=>Number(p.gamesPlayed)>0).length:"0";}
  catch{playersEl.textContent="—";}
}
async function initGamesPage(){if(window.ONMSession?.init)await window.ONMSession.init();initGamesPageLeagueStats();}
if(window.ONMLiveDarts)initGamesPage();else window.addEventListener("onmLiveDartsReady",initGamesPage,{once:true});

async function showLiveTournament() {
  const banner = document.querySelector("[data-live-tournament]");
  if (!banner || !window.ONMFirebase) return;
  const title = banner.querySelector("[data-live-tournament-title]");
  try {
    const { tournamentStore, tournamentUrl } = await import("./tournament-store.mjs?v=20261203-board-queues");
    const store = await tournamentStore();
    store.watchLive(tournaments => {
      if (!tournaments.length) {
        banner.hidden = true;
        return;
      }
      const name = tournaments.length === 1
        ? tournaments[0].title || "Tournament in progress"
        : `${tournaments.length} tournaments in progress`;
      banner.href = tournamentUrl(tournaments.length === 1 ? tournaments[0].id : undefined);
      if (title.textContent !== name) title.textContent = name;
      banner.hidden = false;
    }, () => { banner.hidden = true; });
  } catch {
    banner.hidden = true;
  }
}
void showLiveTournament();
