(function () {
  function botProgress(data) {
    const wins = new Set((data.monsterBotWins || []).filter(key => /^(?:[1-9]|1\d|2[0-8])-(?:1|3|5|7|9)$/.test(key)));
    const flawless = new Set([...wins].filter(key => {
      const mode = Number(key.split("-")[1]), score = data.monsterBotBestScores?.[key];
      return score?.won === (mode === 9 ? 1 : (mode + 1) / 2) && score.lost === 0;
    }));
    let trophies = 0;
    for (let bot = 1; bot <= 28; bot++) if ([1,3,5,7,9].every(mode => flawless.has(`${bot}-${mode}`))) trophies++;
    return { challenges: wins.size, flawless: flawless.size, trophies };
  }
  function communityProgress(rows, name) {
    const matches = rows.filter(row => row.name === name);
    if (matches.length !== 1) return null;
    const { completed, flawless, trophies } = matches[0];
    return { challenges: completed, flawless, trophies };
  }

  function championAwards(tournaments, uids, viewTournament) {
    const eligible = new Set(uids);
    return tournaments.flatMap(tournament => {
      if (tournament.testMode || tournament.test || tournament.status !== "complete") return [];
      try {
        const view = viewTournament(tournament);
        if (!view?.complete || view.winners.length !== 1 || !eligible.has(view.winners[0])) return [];
        return [{ id: tournament.id, title: tournament.title || "Tournament", mode: tournament.settings.playMode === "online" ? "Online" : "In person" }];
      } catch (_) { return []; }
    });
  }
  if (typeof module !== "undefined" && module.exports) { module.exports = { botProgress, communityProgress, championAwards }; return; }
  const communityUrl = new URL("monster-bot-data.js?v=20261027-trophy-backfill", document.currentScript.src).href;
  const engineUrl = new URL("tournament-engine.mjs", document.currentScript.src).href;
  const section = document.getElementById("profileGameProgress");
  if (!section || !window.ONMFirebase) return;
  const escape = value => String(value || "").replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
  let started = false, revision = 0, stopBot = () => {}, stopTournaments = () => {};
  let progress = null, awards = [];
  function render() {
    section.hidden = !progress && !awards.length;
    const player = window.ONMProfilePlayer;
    const ladder = progress ? `
      <div class="profile-bot-card">
        <h3><a href="monster-bot.html">Monster Bot Ladder</a></h3>
        <div class="profile-bot-identity">
          <img src="${escape(player.photo || "images/default.jpg")}" alt="" loading="lazy">
          <div>
            <strong class="profile-bot-name">${escape(player.name)}</strong>
            <div class="profile-bot-badges">
              <span class="profile-bot-wins"><span aria-hidden="true">✓</span> Wins ${progress.challenges}/100</span>
              <span class="profile-bot-flawless"><span aria-hidden="true">★</span> Flawless ${progress.flawless}</span>
              <span class="profile-bot-trophies"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3h8v5a4 4 0 0 1-8 0V3Zm0 2H4v2a4 4 0 0 0 4 4m8-6h4v2a4 4 0 0 1-4 4m-4 1v5m-4 4h8m-7 0v-4h6v4"/></svg> Trophies ${progress.trophies}</span>
            </div>
          </div>
        </div>
      </div>` : "";
    const tournaments = awards.length ? `
      <h3 class="profile-tournament-heading">Tournament accolades</h3>
      <div class="profile-tournament-awards">${awards.map(award =>
        `<a href="tournament.html?id=${encodeURIComponent(award.id)}" title="${escape(award.mode)} tournament winner">🏆 ${escape(award.title)} · ${escape(award.mode)} winner</a>`
      ).join("")}</div>` : "";
    section.innerHTML = ladder + tournaments;
  }
  function start() {
    const player = window.ONMProfilePlayer;
    if (started || !player?.playerKey) return;
    started = true;
    window.ONMFirebase.ready.then(({auth,authSdk,db,firestoreSdk:sdk}) => {
      authSdk.onAuthStateChanged(auth, async user => {
        const current = ++revision;
        stopBot(); stopTournaments(); progress = null; awards = []; render();
        const loadPublicProgress = () => import(communityUrl).then(() => window.ONMBotData.fetchCommunity({
          projectId: window.ONMFirebase.config.projectId
        })).then(({ leaderboard }) => {
          if (current !== revision) return;
          progress = communityProgress(leaderboard, player.name);
          render();
        }).catch(() => {});
        if (!user) {
          loadPublicProgress();
          return;
        }
        const account = await window.ONMFirebase.loadOwnUser().catch(()=>null);
        if (current !== revision) return;
        if (account?.status !== "Active") {
          loadPublicProgress();
          return;
        }
        if (account.linkedPlayerKey === player.playerKey) {
          stopBot = sdk.onSnapshot(sdk.doc(db,"users",user.uid), snapshot => {
            if (current !== revision) return;
            progress = botProgress(snapshot.data() || {}); render();
          }, () => { if (current === revision) { progress = null; render(); } });
        } else {
          loadPublicProgress();
        }
        try {
          const linked = await sdk.getDocs(sdk.collection(db,"linkedPlayers"));
          const uids = linked.docs.filter(doc => (doc.data().linkedPlayerKey || doc.data().playerKey) === player.playerKey).map(doc => doc.id);
          if (account.linkedPlayerKey === player.playerKey && !uids.includes(user.uid)) uids.push(user.uid);
          if (current !== revision || !uids.length) return;
          const {tournamentView} = await import(engineUrl);
          if (current !== revision) return;
          stopTournaments = sdk.onSnapshot(sdk.collection(db,"tournaments"), snapshot => {
            if (current !== revision) return;
            awards = championAwards(snapshot.docs.map(doc => ({...doc.data(), id:doc.id})),uids,tournamentView); render();
          }, () => { if (current === revision) { awards=[];render(); } });
        } catch (error) { console.warn("Tournament accolades unavailable",error.message); }
      });
    }).catch(()=>{});
  }
  document.addEventListener("onm-profile-ready",start);
  start();
})();
