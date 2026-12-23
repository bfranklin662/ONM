(function () {
  "use strict";
  const E = window.MonsterBotEngine, $ = id => document.getElementById(id);
  const botIcon='<svg class="summaryBotIcon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="7" width="16" height="13" rx="3"/><path d="M12 7V3m-9 9H2m20 0h-1M9 12h.01M15 12h.01M10 16h4"/></svg>';
  const trophyIcon='<svg class="platinumTrophy" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3h8v5a4 4 0 0 1-8 0V3Zm0 2H4v2a4 4 0 0 0 4 4m8-6h4v2a4 4 0 0 1-4 4m-4 1v5m-4 4h8m-7 0v-4h6v4"/></svg>';
  const tierAverageStep = 2.5;
  const lockIcon='<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3.5" y="7" width="9" height="7" rx="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/></svg>';
  let match = null, undo = null, timer = null, user = null, progress = new Set(), storageKey = "", busy = false, ready = false;
  const allBots=E.ALL_LEVELS;
  const ladderBots=E.LADDER_LEVELS;
  const tierTabs=["ladderTierOne","ladderTierTwo","ladderTierThree"];
  const tierVisible = tier => tier === 1 || (ready && user && (E.tierEntryUnlocked(tier, progress, bestScores) ||
    (E.tierEntryUnlocked(tier - 1, progress, bestScores) && E.trophies(progress, bestScores, tier - 1) >= 2)));
  const tierEntryLevels=[11,21];
  let testMode = false;
  let lastTestResult = null;
  let realProgress = new Set(), realScores = {};
  const isCasualBotUnlocked = level => E.isUnlocked(level, testMode ? realProgress : progress, testMode ? realScores : bestScores, survivalBest());
  const welcomeKey = () => storageKey + "-welcome-v1";
  function showWelcome() {
    const dialog = $("ladderWelcomeDialog");
    $("closeLadderWelcome").textContent = user ? "Start the Ladder" : progress.size ? "Continue the Ladder" : "Play Billy Bot · BO1";
    if (!dialog.open) {
      dialog.showModal();
      showMonsterBio(1, "welcomeBillyNickname", "welcomeBillyBio", () => dialog.open);
    }
  }
  function welcomeNewPlayer() {
    if (!ready || $("ladderPanel").hidden || progress.size || (!testMode && playerProfile.monsterBotStarted)) return;
    try { if (!(user ? localStorage : sessionStorage).getItem(welcomeKey())) showWelcome(); } catch {}
  }
  const requestedTier=Number(new URLSearchParams(window.location.search).get("tier"));
  let selectedTier = [2,3].includes(requestedTier) ? requestedTier : 1;
  function selectTier(tier) {
    selectedTier = tier;
    const url = new URL(window.location.pathname + window.location.search + window.location.hash, window.location.origin);
    if (tier > 1) url.searchParams.set("tier", String(tier));
    else url.searchParams.delete("tier");
    window.history?.replaceState(null, "", url);
    renderLevels();
    $("botLevels").scrollTop = 0;
  }
  const survivalBest=()=>{let deviceBest=0;try{deviceBest=Number(user&&localStorage.getItem(`onm-survival-best-${user.uid}`))||0;}catch{}return Math.max(playerProfile.monsterSurvivalCompleted?10:Number(playerProfile.monsterSurvivalBest)||0,deviceBest);};
  const validKeys = new Set(allBots.flatMap(p => E.MODES.map(mode => `${p.level}-${mode}`)));
  const modes = new Map();
  let pendingBullGame=null;
  const authUrl = mode => `auth.html?mode=${mode}&redirect=monster-bot.html`;
  const isFlawless = (level,format) => {const key=`${level}-${format}`;return progress.has(key)&&E.validWinningScore(key,bestScores[key])&&bestScores[key].lost===0;};
  const requiresAccount = level => !user && level > E.GUEST_BOT_LIMIT;
  const canPlay = (level,format) => ready && !testMode && !requiresAccount(level) && E.isLadderLevel(level) && E.isUnlocked(level,progress,bestScores,survivalBest()) && E.isFormatUnlocked(level,format,progress) && !isFlawless(level,format);
  const casualUnlocked = () => ready && Boolean(user);
  function renderCasual() {
    $("casualTab").hidden=!casualUnlocked();
    const bots=casualUnlocked()?allBots.filter(p=>isCasualBotUnlocked(p.level)):[];
    const selected=bots.find(p=>p.level===Number($("casualBot").value))||bots[0];
    if(selected)$("casualBot").value=String(selected.level);
    $("casualBotCount").textContent=`Bots unlocked: ${bots.length}`;
    $("casualBots").innerHTML=bots.map(p=>`<button type="button" class="casualBotChoice" data-casual-bot="${p.level}" aria-pressed="${selected?.level===p.level}"><img src="${botAvatar(p.level)}" alt="" width="100" height="110"><span>${p.name}</span></button>`).join("");
    $("casualSelectedName").textContent=selected?`${selected.name} · ${selected.average}–${selected.average+5} average`:"";
    $("casualLocked").hidden=Boolean(casualUnlocked());$("casualForm").hidden=!selected;
  }
  const botProfileNames = {1:"Billiams",2:"Andy",3:"Luke",4:"Remzi",5:"Nick",6:"Ricky",7:"Jack",8:"Andre",9:"James B",10:"Filip",11:"George T",12:"Paddy",13:"Phil L",14:"Fraser",15:"Bobby",16:"James R",17:"Rob",18:"Seb",19:"Gary",20:"Codon",21:"Lloyd"};
  // Public nicknames provide an immediate fallback while the live profiles load.
  const botNicknameFallback = {"1": "Billie Arrows", "2": "Tomb Raider", "3": "The Ventilator", "4": "Istan-Bullseye", "5": "The Monster", "6": "Mr Plows", "7": "Jackzilla", "8": "Round-The-Board Royalty", "9": "Bailout", "10": "Average Merchant", "11": "Tap-In", "12": "Baby Guinness Bandit", "13": "Philthy", "14": "The Translator Required", "15": "Smeagol With Delts", "16": "Russell Sprout", "17": "Piesse Out", "18": "Sabotage", "19": "Voice Note Menace", "20": "Cod Red", "21": "Just One More"};
  const botBios = {
    1: "An original Monster with endless stories and a love of late nights. Famously vanished for three days in 2023. The authorities were contacted, and he was found in his bed.",
    2: "Takes his time over the first dart, but leave him a finish and he’ll make you wish you’d taken yours.",
    3: "The budget Luke Littler, a young gun and Exeter City fan who loves a Paddy Power board.",
    4: "Our Turkish representative, a Millwall fan and a loose cannon with a knack for pulling off wins when they look out of reach.",
    5: "Co-founder and captain. Game designer and bookkeeper of the Monsters. Shows some promise at the oche occasionally too.",
    6: "Co-founder and captain. Argyle fan who loves the armband. Quit the team in November 2026 and rejoined in December 2026. Don’t mention the bike.",
    7: "Scouted from the Alex Beckett League. A darting machine from down under, a premium signing usually found in the smoking area.",
    8: "Alex Beckett round-the-board record holder and the first Monster to nail a ton-plus bull finish. Calm and quietly deadly.",
    18: "Seb Bot starts quietly, then finds a rhythm in the middle of the leg. Keep scoring and don’t leave him an easy double.",
    21: "An original Monster now living in New Zealand. Still easily talked into ‘just one beer’. Claimed he hit six 180s in 2026, but evidence was never shown."
  };
  let botProfiles;
  function loadBotProfiles() {
    return botProfiles ||= Promise.resolve().then(() => {
      if (!window.ONMFirebase?.getPublicPlayerProfiles) return { profiles: [] };
      return window.ONMBotData.withTimeout(window.ONMFirebase.getPublicPlayerProfiles(), 5000);
    }).then(result => result.profiles || []).catch(() => {
      botProfiles = null;
      return [];
    });
  }
  const monsterProfile = (level, profiles) => profiles.find(profile =>
    botProfileNames[level] && (profile.publicName === botProfileNames[level] || profile.aliases?.includes(botProfileNames[level])));
  const monsterBio = (level, profile) => botBios[level] || profile?.bio ||
    "This Monster makes you earn every leg. Keep the pressure on and be ready when your double comes up.";

  function showMonsterBio(level, nicknameId, bioId, isCurrent) {
    const nickname = $(nicknameId), bio = $(bioId);
    const isUnlock = nicknameId === "unlockMonsterNickname";
    const nicknameLabel = isUnlock ? "Nickname: " : "";
    const bioLabel = isUnlock ? "Bio: " : "";
    const fallback = botNicknameFallback[level];
    nickname.textContent = nicknameLabel + (fallback ? `“${fallback}”` : "—");
    nickname.hidden = !fallback && !isUnlock && nicknameId !== "monsterInfoNickname";
    bio.textContent = bioLabel + monsterBio(level);
    bio.hidden = false;
    loadBotProfiles().then(profiles => {
      if (!isCurrent()) return;
      const entry = monsterProfile(level, profiles);
      const displayNickname = entry?.nickname?.trim() || fallback;
      nickname.textContent = nicknameLabel + (displayNickname ? `“${displayNickname}”` : "—");
      bio.textContent = bioLabel + monsterBio(level, entry);
      nickname.hidden = !displayNickname && !isUnlock && nicknameId !== "monsterInfoNickname";
      bio.hidden = !bio.textContent;
    });
  }
  let clubStatSources, infoRequest = 0;
  async function showMonsterInfo(level) {
    if (!ready || requiresAccount(level) || !E.isLadderLevel(level) || !E.isUnlocked(level, progress, bestScores, survivalBest())) return;
    const request = ++infoRequest;
    const dialog = $("monsterInfoDialog");
    const isCurrent = () => request === infoRequest && dialog.open;
    $("monsterInfoTitle").textContent = botName(level);
    $("monsterInfoAvatar").src = botAvatar(level);
    $("monsterInfoStats").hidden = true;
    $("monsterInfoJoined").hidden = true;
    $("monsterInfoStatus").textContent = botProfileNames[level] ? "Loading club stats…" : "Club stats are unavailable for this bot.";
    if (!dialog.open) dialog.showModal();
    showMonsterBio(level, "monsterInfoNickname", "monsterInfoBio", isCurrent);
    const legacyName = botProfileNames[level];
    if (!legacyName) return;

    try {
      const data = window.PlayerData;
      const statKeys = [data.KEYS.played, data.KEYS.checkouts, data.KEYS.one80s, data.KEYS.bulls, data.KEYS.tonPlus];
      const [profiles, [tables, appearances]] = await Promise.all([
        loadBotProfiles(),
        clubStatSources ||= Promise.all([
          Promise.all(data.STAT_LEAGUES.flatMap(league => league.seasons.map(season =>
            data.fetchCSV(data.SHEETS[league.sheetKey][season])))),
          Promise.all(Object.values(data.SHEETS.appearances).map(data.fetchCSV))
        ])
      ]);
      if (!isCurrent()) return;
      const profile = monsterProfile(level, profiles);
      const names = [...new Set([profile?.publicName, legacyName, ...(profile?.aliases || [])].filter(Boolean))];
      const totals = [0, 0, 0, 0, 0];
      let found = false;
      for (const rows of tables) {
        const summary = names.map(name => rows.find(row =>
          String(row.Player || row.Name || "").trim().toLowerCase() === name.toLowerCase())).find(Boolean);
        if (!summary) continue;
        found = true;
        statKeys.forEach((keys, index) => { totals[index] += data.getStatFromRow(summary, keys); });
      }
      const dates = appearances.flat().filter(row => names.some(name => data.playerAppearsInRow(row, name)))
        .map(row => data.safeParseDate(row["Date Played"] || row["Match Date"] || row.Date))
        .filter(date => date && Number.isFinite(Number(date))).sort((a, b) => a - b);
      if (dates.length) {
        $("monsterInfoJoined").textContent = "Joined " + dates[0].toLocaleDateString("en-GB", { month: "long", year: "numeric" });
        $("monsterInfoJoined").hidden = false;
      }
      const ids = ["monsterInfoAppearances", "monsterInfoCheckouts", "monsterInfo180s", "monsterInfoBulls", "monsterInfoTon"];
      ids.forEach((id, index) => {
        const count = $(id);
        count.textContent = totals[index].toLocaleString("en-GB");
        if (index >= 2) count.setAttribute("data-zero", String(totals[index] === 0));
      });
      $("monsterInfoRatio").textContent = totals[0] ? (totals[1] / totals[0]).toFixed(2) : "—";
      $("monsterInfoStats").hidden = !found;
      $("monsterInfoStatus").textContent = found ? "" : "No recorded club totals available.";
      if (!tables.some(rows => rows.length)) clubStatSources = null;
    } catch {
      clubStatSources = null;
      if (isCurrent()) $("monsterInfoStatus").textContent = "Couldn’t load club stats. Close and reopen to retry.";
    }
  }
  $("closeMonsterInfo").addEventListener("click", () => $("monsterInfoDialog").close());
  let unlockNoticeLevel=null, unlockNoticeTier=0;
  const earnedTrophy = level => E.isLadderLevel(level) && E.MODES.every(mode => isFlawless(level, mode));
  const unlockQueueKey=()=>storageKey+"-unlocks";
  const noticeStorage = () => user ? localStorage : sessionStorage;
  const tierAnnouncementKey=(tier=2)=>!user || testMode ? storageKey+`-tier${tier}-announced` : `onm-tier${tier}-announced-${user.uid}`;
  let unlockPortraitRequest = 0;
  function showUnlockPortrait(level) {
    const avatar = $("ladderUnlockedAvatar");
    const request = ++unlockPortraitRequest;
    avatar.hidden = true;
    avatar.src = botAvatar(level);
    if (!avatar.decode) { avatar.hidden = false; return; }
    avatar.decode().then(() => {
      if (request === unlockPortraitRequest) avatar.hidden = false;
    }).catch(() => {});
  }
  function showChallengerUnlock(level) {
    const bot = allBots[level - 1];
    unlockNoticeLevel = level;
    const dialog = $("ladderUnlockedDialog");
    dialog.classList.toggle("ladderUnlockCelebration", true);
    dialog.classList.toggle("ladderTierCelebration", false);
    $("ladderUnlockedKicker").textContent = "NEW CHALLENGER UNLOCKED";
    $("closeLadderUnlocked").textContent = "Back to the Ladder";
    $("ladderTierUnlockBadge").hidden = true;
    showUnlockPortrait(level);
    $("ladderUnlockedTitle").textContent = `You've unlocked ${bot.name}!`;
    showMonsterBio(level, "unlockMonsterNickname", "unlockMonsterBio", () => unlockNoticeLevel === level && dialog.open);
    $("ladderUnlockedDetail").textContent = `You can now challenge ${bot.name} in BO1. ${bot.average}–${bot.average+5} average.`;
    dialog.showModal();
    window.ONMBotLaunch?.celebrate?.(dialog);
  }
  function showUnlockNotices(){
    if(!ready||$("ladderWelcomeDialog").open||$("ladderUnlockedDialog").open||$("billyTrialWalkthrough").open)return;
    $("ladderUnlockedDialog").classList.toggle("ladderTrophyCelebration", false);
    $("ladderUnlockedDialog").classList.toggle("ladderUnlockCelebration", false);
    $("ladderUnlockedDialog").classList.toggle("ladderTierCelebration", false);
    $("closeLadderUnlocked").textContent = "Continue";
    $("ladderUnlockedKicker").textContent = "LADDER GUIDE";
    $("unlockMonsterNickname").hidden = true;
    $("unlockMonsterBio").hidden = true;
    unlockPortraitRequest++;
    $("ladderUnlockedAvatar").hidden = true;
    $("ladderTierUnlockBadge").hidden = true;
    try{
      for(const intro of !user || testMode ? [] : ["survival","tiers"]){
        if(localStorage.getItem(`onm-intro-${intro}-v1-${user.uid}`))continue;
        unlockNoticeLevel=intro;
        $("ladderUnlockedTitle").textContent=intro==="survival"?"New game mode unlocked":"New Monsters. New Tiers!";
        showUnlockPortrait(intro==="survival"?1:11);
        $("ladderUnlockedDetail").textContent=intro==="survival"?"One 501 leg against each of ten Monsters. Lose once and start again! Reach Level 3 on the Tier 1 Ladder to unlock Survival. Each tier has a separate best run and leaderboard.":"Earn 3 mastery trophies to unlock Tier 2, then 7 to unlock Tier 3. Earn a trophy by completing all five modes flawlessly against one Monster. Tier 2 brings eight new opponents and its own Survival tab—reach Level 3 on Tier 2 Ladder to play that Survival run.";
        $("ladderUnlockedDialog").showModal();localStorage.setItem(`onm-intro-${intro}-v1-${user.uid}`,"1");return;
      }
    }catch{}
    let queue = [];
    const unannouncedTierEntries = new Set();
    try {
      queue = JSON.parse(noticeStorage().getItem(unlockQueueKey()) || "[]");
      if (!Array.isArray(queue)) queue = [];
      for (const level of tierEntryLevels) {
        if (!E.isUnlocked(level,progress,bestScores) || noticeStorage().getItem(tierAnnouncementKey(E.tierOf(level)))) continue;
        unannouncedTierEntries.add(level);
        if (!queue.includes(level)) queue.push(level);
      }
    } catch {}
    const mastery = Array.isArray(queue) && queue.find(item =>
      typeof item === "string" && item.startsWith("trophy:") && earnedTrophy(Number(item.slice(7))));
    if (mastery) {
      const level = Number(mastery.slice(7));
      unlockNoticeLevel = mastery;
      $("ladderUnlockedDialog").classList.toggle("ladderTrophyCelebration", true);
      $("ladderUnlockedKicker").innerHTML = '<span class="ladderTrophyHero">' + trophyIcon + '</span> MASTERY TROPHY';
      $("ladderUnlockedTitle").textContent = botName(level) + " trophy earned!";
      showUnlockPortrait(level);
      $("ladderUnlockedDetail").textContent = "You won all five formats without dropping a leg.";
      $("ladderUnlockedDialog").showModal();
      window.ONMBotLaunch?.celebrate?.($("ladderUnlockedDialog"));
      return;
    }
    const next=Array.isArray(queue)?queue.find(level=>Number.isInteger(level)&&level>1&&!requiresAccount(level)&&E.isLadderLevel(level)&&E.isUnlocked(level,progress,bestScores,survivalBest())):null;
    if(next){
      if (!unannouncedTierEntries.has(next)) { showChallengerUnlock(next); return; }
      unlockNoticeLevel = next;
      const tier = E.tierOf(next);
      unlockNoticeTier = tier;
      $("ladderUnlockedDialog").classList.toggle("ladderUnlockCelebration", true);
      $("ladderUnlockedDialog").classList.toggle("ladderTierCelebration", true);
      $("ladderUnlockedKicker").textContent = "NEW TIER UNLOCKED";
      $("closeLadderUnlocked").textContent = `Explore Tier ${tier}`;
      $("ladderUnlockedAvatar").hidden = true;
      $("ladderTierUnlockBadge").hidden = false;
      $("ladderTierUnlockBadge").innerHTML = `${botIcon}<strong>${E.BOTS_PER_TIER} new Monsters</strong>`;
      $("ladderUnlockedTitle").textContent = `You've unlocked Tier ${tier} Ladder!`;
      $("ladderUnlockedDetail").textContent = `${E.BOTS_PER_TIER * E.MODES.length} formats to win · +${tierAverageStep} average vs Tier ${tier - 1}`;
      $("ladderUnlockedDialog").showModal();window.ONMBotLaunch?.celebrate?.($("ladderUnlockedDialog"));return;
    }
  }
  function openCasual() {
    $("ladderPanel").hidden=true;$("leaderboardPanel").hidden=true;$("casualPanel").hidden=false;
    document.title="Casual Bot Game | Oche Ness Monsters";
    $("ladderTab").setAttribute("aria-selected","true");$("ladderTab").setAttribute("aria-label","Play casual");$("leaderboardTab").setAttribute("aria-selected","false");$("casualTab").setAttribute("aria-selected","true");
    window.history?.replaceState(null,"","#casual");renderPlayerSummary();renderCasual();window.dispatchEvent?.(new Event("onm-mode-change"));
  }
  function launch(url,label) {
    if(!window.ONMBotLaunch){window.location.href=url;return;}
    $("completionDialog").close();$("botLaunchText").textContent=label;$("botLaunchSplash").hidden=false;
    if(window.ONMBotLaunch.open)window.ONMBotLaunch.open(url);
    else window.ONMBotLaunch.start(played=>{window.location.href=url+(played?"&intro=played":"");});
  }
  function playGame(level,format,confirmed=false) {
    if (!canPlay(level,format)) return;
    if(format===E.BULL_MODE&&!confirmed){
      pendingBullGame={level,format};$("completionDialog").close();
      $("bullStartOpponent").textContent=`${botName(level)} · ${E.startScore(level,E.BULL_MODE)} · One leg`;
      $("bullStartDialog").showModal();return;
    }
    launch(`dart-scorer.html?mode=bot&level=${level}&format=${format}${user ? "" : "&guest=1"}`,`Loading ${botName(level)} · ${E.modeLabel(format)}`);
  }
  let bestScores = {};
  let playerProfile = {};
  function renderPlayerSummary() {
    const mode = window.location.hash;
    const onLeaderboard = mode === "#leaderboard";
    const onLadder = !onLeaderboard && mode !== "#casual";
    $("botPageTitle").textContent = mode === "#casual" ? "Casual Bot Game"
      : onLeaderboard ? "Leaderboard · Ladder" : "Monster Bot Ladder";
    $("botPageTitle").classList.toggle("srOnly", onLadder || onLeaderboard);
    $("ladderPlayerIdentity").hidden = !ready || !user || (!onLadder && !onLeaderboard);
    $("guestPlayerIdentity").hidden = !ready || Boolean(user) || !onLadder;
    $("playerSummaryProgress").hidden = !ready || mode === "#casual" || (onLeaderboard && !user);
    $("ladderTierTabs").hidden = !ready || !onLadder;
    $("playerSummaryCompletion").hidden = !onLadder && !onLeaderboard;
    $("ladderTierProgress").hidden = !ready || !onLadder;
    if (!ready) return;
    const firstName = playerProfile.firstName || user?.displayName?.split(" ")[0] || "Player";
    $("playerSummaryName").textContent = firstName;
    const tierCapacity=E.BOTS_PER_TIER*E.MODES.length;
    const tierProgress=new Set([...progress].filter(key=>{
      const id=Number(key.split("-")[0]);
      return E.isLadderLevel(id)&&E.tierOf(id)===selectedTier;
    }));
    $("playerSummaryPhoto").src = leaderboardPhoto({photoUrl:playerProfile.photoUrl,name:playerProfile.linkedPlayerName || firstName});
    const tierBots = ladderBots.filter(bot => E.tierOf(bot.level) === selectedTier).map(bot => ({
      ...bot, unlocked: !requiresAccount(bot.level) && E.isUnlocked(bot.level, progress, bestScores, survivalBest())
    }));
    const summaryProgress = onLeaderboard
      ? new Set([...progress].filter(key => E.isLadderLevel(Number(key.split("-")[0]))))
      : tierProgress;
    const bots = tierBots.filter(bot => bot.unlocked).length;
    const wins = summaryProgress.size;
    const stars = E.goldStars(summaryProgress,bestScores);
    const trophies = E.trophies(progress,bestScores,onLeaderboard ? 0 : selectedTier);
    const botCapacity = E.BOTS_PER_TIER;
    $("playerSummaryBots").hidden = !onLadder && !onLeaderboard;
    if (onLadder) {
      const counters = [
        ["playerSummaryBots", botIcon, "Bots unlocked", bots, botCapacity],
        ["playerSummaryBeaten", '<span aria-hidden="true">✓</span>', "Wins", wins, tierCapacity],
        ["playerSummaryFlawless", '<span aria-hidden="true">★</span>', "Flawless wins", stars, tierCapacity],
        ["playerSummaryTrophies", trophyIcon, "Trophies", trophies, botCapacity]
      ];
      for (const [id, icon, label, count, total] of counters) {
        $(id).innerHTML = `${icon}<span aria-hidden="true">${count}/${total}</span><span class="srOnly">${label}: ${count} of ${total}</span>`;
        $(id).title = `${label}: ${count}/${total}`;
      }
      const completion = bots + wins + stars + trophies;
      const capacity = (tierCapacity + botCapacity) * 2;
      $("playerSummaryPercent").textContent = `${Math.round(completion / capacity * 100)}% complete`;
      $("playerSummaryBar").max = capacity;
      $("playerSummaryBar").value = completion;
      $("playerSummaryBar").setAttribute("aria-label", "Tier completion");
      $("playerSummaryBar").setAttribute("aria-valuetext", `${completion} of ${capacity}`);
    } else {
      for (const id of ["playerSummaryBots", "playerSummaryBeaten", "playerSummaryFlawless", "playerSummaryTrophies"]) $(id).title = "";
      const unlocked = ladderBots.filter(bot => E.isUnlocked(bot.level, progress, bestScores, survivalBest())).length;
      const totalBots = ladderBots.length;
      const totalFormats = totalBots * E.MODES.length;
      $("playerSummaryBots").innerHTML = `${botIcon}<span>Unlocked ${unlocked}/${totalBots}</span>`;
      $("playerSummaryBeaten").textContent = `✓ Wins ${wins}/${totalFormats}`;
      $("playerSummaryBar").max = totalFormats;
      $("playerSummaryBar").value = wins;
      $("playerSummaryBar").setAttribute("aria-label", "All-time formats won");
      $("playerSummaryBar").setAttribute("aria-valuetext", `${wins} of ${totalFormats}`);
      $("playerSummaryPercent").textContent = `${Math.round(wins / totalFormats * 100)}% all time`;
      $("playerSummaryFlawless").textContent = `★ Flawless ${stars}`;
      $("playerSummaryTrophies").innerHTML = `${trophyIcon}<span>Trophy ${trophies}</span>`;
    }
    $("ladderBotStrips").innerHTML = tierBots.map(bot => {
      const { unlocked } = bot;
      const label = `Level ${E.localLevel(bot.level)}${unlocked ? ` · ${bot.name}` : " · Locked"}`;
      const segments = E.MODES.map(mode => {
        const state = !unlocked ? "locked" : isFlawless(bot.level, mode) ? "flawless"
          : progress.has(`${bot.level}-${mode}`) ? "beaten"
          : E.isFormatUnlocked(bot.level, mode, progress) ? "unlocked" : "locked";
        const result = `${E.modeLabel(mode)} · ${state}`;
        return `<span class="ladderFormatSegment ${state}" title="${escape(result)}"><span class="srOnly">${escape(result)}</span></span>`;
      }).join("");
      const trophy = unlocked && E.MODES.every(mode => isFlawless(bot.level, mode));
      const award = !unlocked ? `<span class="ladderStripLock">${lockIcon}</span>`
        : trophy ? `<span class="ladderStripTrophy" role="img" aria-label="Mastery trophy">${trophyIcon}</span>` : "";
      return `<li title="${escape(label)}"><span class="srOnly">${escape(label)}</span>${segments}${award}</li>`;
    }).join("");
  }
  const botName = level => allBots[level - 1].name;
  const avatarNames = { 1: "billy", 2: "croft", 3: "venton", 4: "istan", 5: "nick", 6: "ricky", 7: "aussie", 8: "andre", 9: "bailey", 10: "filip", 11: "george", 12: "paddy", 13: "phil", 14: "scottsman", 15: "bobby", 16: "russ", 17: "piesse", 18: "seb", 19: "gary", 20: "cod" };
  const botAvatar = level => {
    const portrait = E.TIER3_LEVELS[level - 21]?.avatar;
    return portrait ? `graphics/bots/${portrait}` : avatarNames[level] ? `graphics/bots/${avatarNames[level]}-bot.png?v=20261027-russ-fixed` : "graphics/logoWoText.png";
  };
  function requirements(level) {
    const rows = [];
    if(tierEntryLevels.includes(level)&&!E.isUnlocked(level,progress,bestScores,survivalBest())){
      const required = E.TIER_MASTERY_TROPHIES[E.tierOf(level)];
      const trophies = E.trophies(progress,bestScores);
      return `<div class="unlockRequirements"><h4>Unlock requirements</h4><ul><li>○ Earn ${required} mastery trophies (${trophies}/${required})</li></ul></div>`;
    }
    const local=E.localLevel(level),tier=E.tierOf(level),stars=E.tierStars(progress,bestScores,tier);
    if (local >= 3) {
      const required = 5 + (local - 3) * 4;
      rows.push({ label: `Collect ${required} gold stars (${stars}/${required})`, met: stars >= required });
    }
    const won = (bot, modes) => modes.every(mode => progress.has(`${bot}-${mode}`));
    if (local >= 2) rows.push({ label: `Beat ${botName(level - 1)} in 2 modes`, met: E.MODES.filter(mode => progress.has(`${level - 1}-${mode}`)).length >= 2 });
    if (local >= 3) rows.push({ label: `Beat ${botName(level - 2)} in BO1, BO3, BO5 and BO7`, met: won(level - 2, E.STANDARD_MODES) });
    if (local >= 4) rows.push({ label: local===4 ? `Beat ${botName(level-3)} in Bull or Bust format` : `Beat ${botName(level - 3)} in all five formats, including Bull or Bust`, met: won(level - 3, E.MODES) });
    if (local >= 5) rows.push({ label: `Earn flawless wins in all five ${botName(level - 4)} formats (gold ticks)`, met: E.MODES.every(mode => {
      const key = `${level - 4}-${mode}`;
      return progress.has(key) && E.validWinningScore(key, bestScores[key]) && bestScores[key].lost === 0;
    }) });
    if (E.isUnlocked(level,progress,bestScores,survivalBest())) return "";
    return rows.length ? `<div class="unlockRequirements"><h4>Requirements to play</h4><ul>${rows.map(row => `<li class="${row.met ? "met" : ""}"><span aria-label="${row.met ? "Met" : "Not met"}">${row.met ? "✓" : "○"}</span> ${row.label}</li>`).join("")}</ul></div>` : "";
  }
  function modeChip(level, mode, selectedMode) {
    const key = `${level}-${mode}`, won = progress.has(key), score = bestScores[key];
    const flawless = won && E.validWinningScore(key,score) && score.lost === 0;
    const locked = !E.isFormatUnlocked(level, mode, progress);
    return `<button type="button" class="modePill ${flawless ? "gold" : won ? "won" : locked ? "lockedFormat" : "availableFormat"}" data-choose-level="${level}" data-choose-mode="${mode}" aria-pressed="${!flawless&&mode===selectedMode}" ${flawless?'aria-haspopup="dialog" ':""}aria-label="${E.modeLabel(mode)}, ${flawless ? "flawless win. View completions" : won ? "beaten" : locked ? "locked. View requirement" : "not beaten"}">${E.modeLabel(mode)} ${flawless ? "★" : won ? "✓" : locked ? "🔒" : "○"}</button>`;
  }
  function readScores(key) {
    try { return Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem(key) || "{}")).filter(([k,v]) => E.validWinningScore(k,v))); } catch { return {}; }
  }
  async function syncAccount() {
    if (testMode) return;
    const { db, firestoreSdk: sdk } = await window.ONMFirebase.ready;
    let syncedScores = bestScores;
    await sdk.runTransaction(db, async tx => {
      const ref = sdk.doc(db, "users", user.uid), snap = await tx.get(ref);
      const saved = snap.data()?.monsterBotBestScores || {}, merged = { ...saved };
      for (const [key, score] of Object.entries(bestScores)) merged[key] = E.bestScore(E.validWinningScore(key, saved[key]) ? saved[key] : null, score);
      tx.update(ref, { monsterBotWins: sdk.arrayUnion(...progress), monsterBotBestScores: merged });
      syncedScores = merged;
    });
    bestScores = Object.fromEntries(Object.entries(syncedScores).filter(([key,score]) => E.validWinningScore(key,score)));
  }
  let community = null, leaderboard = null, communityError = false, completionKey = null, communityLoading = null;
  let leaderboardPhotos = {}, leaderboardAuth = "pending";
  const photoKey = value => String(value||"").toLowerCase().replace(/\.[^/.]+$/,"").replace(/[^a-z0-9]/g,"");
  function leaderboardPhoto(row) {
    const stored = row.photoUrl || "";
    if (stored && !/^\/?images\/players\//i.test(stored)) return stored;
    return leaderboardPhotos[photoKey(stored.split("/").pop())] || leaderboardPhotos[photoKey(row.name)] || "graphics/logoWoText.png";
  }
  function renderLeaderboard() {
    $("lockedBotLeaderboard").hidden = leaderboardAuth !== "signed-out";
    $("leaderboardAccountCheck").hidden = leaderboardAuth !== "pending" && leaderboardAuth !== "error";
    $("leaderboardAccountStatus").textContent = leaderboardAuth === "error"
      ? "Couldn’t check your sign-in. Please retry." : "Checking your sign-in…";
    $("retryLeaderboardAccount").hidden = leaderboardAuth !== "error";
    $("botLeaderboardContent").hidden = !user;
    $("boardNavigation").hidden = !user;
    if (!user) {
      $("leaderboardRows").innerHTML = "";
      return;
    }
    $("leaderboardStatus").setAttribute("aria-busy",String(Boolean(communityLoading)));
    $("leaderboardStatus").textContent = leaderboard ? (leaderboard.length ? `${leaderboard.length} players · Ranked by modes won, then Monsters unlocked.` : "No players yet. Start your first match to join the leaderboard.") : communityError ? "Leaderboard could not be loaded. Please retry." : "Loading leaderboard…";
    $("leaderboardRows").innerHTML = (leaderboard || []).map((row,i) => `<tr><td>${i+1}</td><th scope="row"><span class="botLeaderboardIdentity"><img class="botLeaderboardPhoto" src="${escape(leaderboardPhoto(row))}" alt="" loading="lazy" referrerpolicy="no-referrer"><span>${escape(row.name)}</span>${row.flag ? `<span class="botLeaderboardFlag" role="img" aria-label="${escape(row.nationality || "Nationality")}" title="${escape(row.nationality || "Nationality")}">${escape(row.flag)}</span>` : ""}</span></th><td class="leaderboardUnlocked">${botIcon}<span>${row.unlocked??row.level}</span></td><td class="challengesTotal"><span class="leaderboardWinTick" aria-hidden="true">✓</span> ${row.completed}</td><td class="flawlessTotal">★ ${row.flawless ?? 0}</td><td class="trophiesTotal">${trophyIcon}<span>${row.trophies??0}</span></td></tr>`).join("");
    $("retryLeaderboard").hidden = !communityError;
    $("refreshLeaderboard").disabled = Boolean(communityLoading);
    $("refreshLeaderboard").setAttribute("aria-busy",String(Boolean(communityLoading)));
  }
  function showTab(board) {
    $("ladderTab").setAttribute("aria-label","Play ladder");
    $("casualPanel").hidden=true;$("casualTab").setAttribute("aria-selected","false");
    const hash = board ? "#leaderboard" : "#game";
    if (window.location.hash !== hash) window.history?.replaceState(null,"",hash);
    renderPlayerSummary();
    document.title = `${board ? "Leaderboard" : "Monster Bot Ladder"} | Oche Ness Monsters`;
    $("ladderPanel").hidden = board; $("leaderboardPanel").hidden = !board;
    $("ladderTab").setAttribute("aria-selected", String(!board));
    window.dispatchEvent?.(new Event("onm-mode-change"));
    $("leaderboardTab").setAttribute("aria-selected", String(board));
    if (board) { renderLeaderboard(); loadCommunity(Boolean(user)); }
    else { welcomeNewPlayer(); showUnlockNotices(); }
  }
  function showCompletionList() {
    if (!completionKey) return;
    const parts = completionKey.split("-");
    const level = parts[0] === "level" ? Number(parts[1]) : Number(parts[0]);
    $("completionTitle").textContent = `${botName(level)} · ${parts[0] === "level" ? "All formats" : E.modeLabel(Number(parts[1]))}`;
    const ownScore = bestScores[completionKey], beaten = Boolean(user && progress.has(completionKey));
    const flawless = beaten && E.validWinningScore(completionKey,ownScore) && ownScore.lost === 0;
    $("completionYourResult").hidden = !beaten;
    $("completionYourResult").className = `completionYourResult ${flawless ? "gold" : "won"}`;
    $("completionYourResult").textContent = beaten ? `${flawless ? "★ Flawless win" : "✓ You've beaten this challenge"}${E.validWinningScore(completionKey,ownScore) ? ` · ${ownScore.won}–${ownScore.lost}` : ""}` : "";
    $("completionYourAttempts").hidden=!user||!ready;
    if(user&&ready){
      const counts=window.ONMBotAttempts?.counts(user.uid)||{};
      const attempts=parts[0]==="level"?E.MODES.reduce((sum,mode)=>sum+(counts[`${level}-${mode}`]||0),0):counts[completionKey]||0;
      $("completionYourAttempts").textContent=`Your attempts: ${attempts}`;
    }
    const names = community?.[completionKey] || [];
    $("completionStatus").textContent = community ? `${names.length} ${names.length === 1 ? "player has" : "players have"} won${names.length ? ":" : " this challenge yet."}` : communityError ? "Completion counts could not be loaded. Please retry." : "Loading completions…";
    $("completionNames").innerHTML = names.map(value=>{
      const row=typeof value==="string"?{name:value,results:[]}:value;
      const results=row.results||[],gold=parts[0]==="level"?E.MODES.every(mode=>results.some(result=>result.mode===mode&&result.flawless)):results.some(result=>result.flawless);
      return `<li class="completionPlayerRow"><span class="botLeaderboardIdentity"><img class="botLeaderboardPhoto" src="${escape(leaderboardPhoto(row))}" alt="" loading="lazy" referrerpolicy="no-referrer"><strong>${escape(row.name)}</strong>${row.flag?`<span class="botLeaderboardFlag" role="img" aria-label="${escape(row.nationality||"Nationality")}">${escape(row.flag)}</span>`:""}</span><span class="completionAward ${gold?"gold":"won"}" aria-label="${gold?"Flawless win":"Wins"}">${gold?"★":"✓"}</span></li>`;
    }).join("");
    $("retryCompletions").hidden = !communityError;
  }
  async function loadCommunity(refresh = false) {
    if (!user) { renderLeaderboard(); return; }
    if (communityLoading) return communityLoading;
    communityError = false;
    renderLeaderboard(); showCompletionList();
    $("refreshLeaderboard").disabled = true;
    $("refreshLeaderboard").setAttribute("aria-busy","true");
    $("leaderboardStatus").setAttribute("aria-busy","true");
    communityLoading = Promise.resolve().then(async () => {
      try {
        const response = await window.ONMBotData.fetchCommunity({projectId:window.ONMFirebase.config.projectId,refresh,getToken:user?.getIdToken ? ()=>user.getIdToken() : null});
        community = response.completions;
        leaderboard = response.leaderboard;
      } catch { communityError = true; }
      finally { communityLoading = null; renderLevels(); showCompletionList(); renderLeaderboard(); }
    });
    return communityLoading;
  }
  const safeLoad = key => { try { return JSON.parse(localStorage.getItem(key) || "[]").filter(value => validKeys.has(value)); } catch { return []; } };
  const escape = value => String(value).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function renderLevels() {
    $("botProfileLink").href=user?"account.html":authUrl("register");
    $("botProfileLink").setAttribute("aria-label",user?"My account":"Sign up or sign in");
    if(!ready||!user){$("completionYourAttempts").hidden=true;$("completionYourResult").hidden=true;}
    renderCasual();
    $("ladderTestControls").hidden = !ready || !testMode;
    $("undoLadderTestResult").disabled = !lastTestResult;
    if(ready&&!tierVisible(selectedTier)) selectedTier=1;
    renderPlayerSummary();
    tierTabs.forEach((id,index)=>{
      $(id).hidden=!tierVisible(index+1);
      $(id).setAttribute("aria-selected",String(selectedTier===index+1));
    });
    $("accountLoading").hidden = ready;
    $("ladderCardsTitle").innerHTML = `Tier ${selectedTier} Ladder${selectedTier > 1 ? ` <span class="tierAverageLabel">+${(selectedTier - 1) * tierAverageStep} average</span>` : ""}`;
    $("botLevels").hidden = !ready;
    $("progressSummary").hidden = !ready;
    if (!ready) { $("botLevels").innerHTML = ""; return; }
    let complete = 0;
    const scrollTop = $("botLevels").scrollTop;
    const unlockedLevel = E.highestUnlocked(progress,bestScores,selectedTier,survivalBest());
    const highest = user ? unlockedLevel : Math.min(unlockedLevel, E.GUEST_BOT_LIMIT);
    $("progressSummary").textContent = `${progress.size} formats won · ★ ${E.goldStars(progress,bestScores)} gold stars · ${E.trophies(progress,bestScores)} trophies`;
    if (!highest && selectedTier > 1) {
      $("botLevels").innerHTML = `<section class="ladderTierLockScreen" aria-labelledby="tierLockTitle">
        <span class="ladderTierLockIcon">${lockIcon}</span>
        <h3 id="tierLockTitle">Tier ${selectedTier} is locked</h3>
        <p class="tierAverageLabel">+${tierAverageStep} average vs Tier ${selectedTier - 1}</p>
        <p>Keep climbing Tier ${selectedTier - 1} to unlock these Monsters.</p>
        ${requirements(E.firstLevel(selectedTier))}
      </section>`;
      $("botLevels").scrollTop = 0;
      return;
    }
    const visibleThrough = highest + 1;
    $("botLevels").innerHTML = ladderBots.filter(p => E.tierOf(p.level)===selectedTier&&p.level <= visibleThrough).reverse().map(p => {
      const wins = E.MODES.filter(mode => progress.has(`${p.level}-${mode}`));
      const flawless = wins.filter(mode => {
        const key = `${p.level}-${mode}`;
        return E.validWinningScore(key,bestScores[key]) && bestScores[key].lost === 0;
      }).length;
      const previous=modes.get(p.level);
      const selectedMode = (previous&&(testMode||!isFlawless(p.level,previous)))?previous:E.MODES.find(mode=>!progress.has(`${p.level}-${mode}`))||E.MODES.find(mode=>!isFlawless(p.level,mode))||(testMode?1:null);
      const missingWin = selectedMode !== null && !E.isFormatUnlocked(p.level, selectedMode, progress)
        ? E.missingFormatWin(p.level, selectedMode, progress) : undefined;
      const replay = progress.has(`${p.level}-${selectedMode}`);
      const beaten = wins.length === E.MODES.length;
      const gold = flawless === E.MODES.length;
      if (requiresAccount(p.level)) return `<article class="botLevel locked" id="bot-level-${p.level}" aria-labelledby="bot-title-${p.level}"><div><h3 id="bot-title-${p.level}">${escape(p.name)} ${lockIcon}</h3><p>Sign in to join the ladder and unlock more bots. Your guest progress carries over.</p><a class="primary" href="${authUrl("login")}">Sign in to continue</a></div></article>`;
      const unlocked = E.isUnlocked(p.level, progress, bestScores,survivalBest());
      if (!unlocked) return `<article class="botLevel locked mysteryBot" id="bot-level-${p.level}" aria-labelledby="bot-title-${p.level}"><div class="mysteryPreview" aria-hidden="true"><img src="${botAvatar(p.level)}" alt=""><span>?</span></div><div class="mysteryLock"><h3 id="bot-title-${p.level}">Level ${E.localLevel(p.level)} · ${tierEntryLevels.includes(p.level)?p.name:"Mystery Bot"} <span class="mysteryTitleLock">${lockIcon}</span></h3><p>${tierEntryLevels.includes(p.level)?`${p.average}–${p.average+5} average`:"Unlock this level to reveal your opponent."}</p></div>${requirements(p.level)}</article>`;
      if (gold) complete++;
      const avatar = botAvatar(p.level) ? `<img class="botAvatar" src="${botAvatar(p.level)}" alt="${p.name} ${p.level>20?"avatar coming soon":"cartoon avatar"}">` : "";
      return `<article class="botLevel ${gold ? "complete flawlessComplete" : beaten ? "beatenComplete" : ""} ${unlocked ? "unlocked" : "locked"}" id="bot-level-${p.level}" aria-labelledby="bot-title-${p.level}">
        <button type="button" class="monsterInfoButton" data-monster-info="${p.level}" aria-label="About ${escape(p.name)}" aria-haspopup="dialog">i</button>
        <div class="botCardHeading">${avatar}<div><span class="levelNumber">Level ${E.localLevel(p.level)}</span><div class="levelTitle"><h3 id="bot-title-${p.level}">${p.name} ${gold?`<span class="monsterMasterTrophy" role="img" aria-label="${p.name} mastery trophy: all five modes flawless" title="Monster Mastery · All five modes flawless">${trophyIcon}</span>`:""}</h3><div class="completionMedals"><span class="${wins.length ? "won beatenCount" : ""}">${wins.length ? `✓ Wins ${wins.length}/${E.MODES.length}` : unlocked ? "" : "🔒 Locked"}</span>${wins.length ? `<span class="gold flawlessCount">★ Flawless ${flawless}/${E.MODES.length}</span>` : ""}</div></div><span class="levelStats">${p.average}–${p.average + 5} average</span></div></div>
        <div class="modeMarks" role="group" aria-label="Match formats for ${p.name}">${E.MODES.map(mode => modeChip(p.level, mode, selectedMode)).join("")}</div>
        ${testMode && selectedMode!==null && missingWin===undefined ? `<div class="matchActions botCardControls">
          <button type="button" class="primary" data-test-level="${p.level}" data-test-mode="${selectedMode}" data-test-result="win">Mark as won</button>
          ${E.legsNeeded(selectedMode)>1 ? `<button type="button" class="secondary" data-test-level="${p.level}" data-test-mode="${selectedMode}" data-test-result="close-win">Win with a leg lost</button>` : ""}
          <button type="button" class="secondary" data-test-level="${p.level}" data-test-mode="${selectedMode}" data-test-result="loss">Mark as lost</button>
        </div>` : selectedMode!==null && missingWin===undefined?`<div class="botCardControls pillPlayControls"><input id="bot-mode-${p.level}" type="hidden" value="${selectedMode}"><button id="play-bot-${p.level}" type="button" class="primary" data-play-level="${p.level}" ${canPlay(p.level,selectedMode) ? "" : "disabled"}>${replay ? `Replay ${p.name} · ${E.modeLabel(selectedMode)}` : `Play ${p.name} · ${selectedMode===E.BULL_MODE ? "Bull or Bust" : `Best of ${selectedMode}`}`}</button></div>`:""}
        ${missingWin!==undefined ? `<p class="lockedHint" role="status">🔒 Beat ${p.name} ${E.modeLabel(missingWin)} to unlock ${E.modeLabel(selectedMode)}.</p>` : ""}
        ${requirements(p.level)}</article>`;
    }).join("");
    complete = E.LEVELS.filter(p => E.MODES.every(mode => progress.has(`${p.level}-${mode}`))).length;
    $("botLevels").scrollTop = scrollTop;
  }
  async function claimBillyTrial() {
    if (testMode) return;
    const pendingKey = "onm-monster-bot-billy-trial";
    let owner;
    try { owner = sessionStorage.getItem(pendingKey); } catch { return; }
    if (owner && owner !== "won" && owner !== user.uid) return;
    const scores = E.guestScores(sessionStorage);
    if (!Object.keys(scores).length) return;
    sessionStorage.setItem(E.guestScoreKey, JSON.stringify(scores));
    sessionStorage.setItem(pendingKey, user.uid);
    for (const [key, score] of Object.entries(scores)) {
      progress.add(key);
      bestScores[key] = E.bestScore(bestScores[key], score);
    }
    await window.ONMBotData.withTimeout(syncAccount());
    sessionStorage.removeItem(pendingKey);
    sessionStorage.removeItem(E.guestScoreKey);
    sessionStorage.removeItem("onm-monster-bot-guest-unlocks");
    try {
      for (const intro of ["survival", "tiers"]) localStorage.setItem(`onm-intro-${intro}-v1-${user.uid}`, "1");
    } catch {}
    $("saveStatus").textContent = "Your Ladder progress is saved to your account.";
    $("saveStatus").hidden = false;
    loadCommunity(true);
    return true;
  }
  async function loadProgress() {
    ready = false;
    leaderboardAuth = "pending";
    renderLeaderboard();
    $("botLaunchText").textContent="Loading your Monster Bot ladder…";
    $("botLaunchSplash").hidden=true;
    $("accountLoadingText").textContent = "Loading your Monster Bot progress…";
    $("accountSpinner").hidden = false;
    $("saveStatus").hidden = true;
    $("retryAccount").hidden = true;
    renderLevels();
    try { user = await window.ONMBotData.withTimeout(window.ONMFirebase.currentFirebaseUser()); }
    catch {
      user = null;
      leaderboardAuth = "error";
      $("saveStatus").textContent = "Your sign-in could not be checked. Please retry; you do not need to create another account.";
      $("saveStatus").hidden = false;
      $("retryAccount").hidden = false;
      $("accountLoadingText").textContent = "We couldn't check your account. Please retry above.";
      $("accountSpinner").hidden = true;
      renderLevels(); $("botLaunchSplash").hidden=true; loadCommunity(); return;
    }
    leaderboardAuth = user ? "signed-in" : "signed-out";
    renderLeaderboard();
    testMode = E.isLadderTestAccount(user);
    storageKey = user ? `onm-monster-bot-${user.uid}${testMode ? "-test" : ""}` : "onm-monster-bot-guest";
    playerProfile={};try{const cached=JSON.parse(localStorage.getItem("onmUser")||"null");if(user&&cached?.uid===user.uid)playerProfile=cached;}catch{}
    bestScores = user ? readScores(storageKey + "-scores") : E.guestScores(typeof sessionStorage === "undefined" ? null : sessionStorage);
    progress = new Set(user ? safeLoad(storageKey) : Object.keys(bestScores));
    const realKey = `onm-monster-bot-${user?.uid}`;
    realProgress = testMode ? new Set(safeLoad(realKey)) : progress;
    realScores = testMode ? readScores(realKey + "-scores") : bestScores;
    let trialClaimed = false;
    if (user) {
      try {
        const { db, firestoreSdk: sdk } = await window.ONMBotData.withTimeout(window.ONMFirebase.ready);
        const snap = await window.ONMBotData.withTimeout(sdk.getDoc(sdk.doc(db, "users", user.uid)));
        playerProfile = snap.data() || {};
        window.ONMBotAttempts?.load(user.uid,playerProfile);
        if(!testMode&&window.ONMBotAttempts&&Object.keys(window.ONMBotAttempts.counts(user.uid)).length){
          window.ONMBotAttempts.sync(user.uid,db,sdk).then(()=>showCompletionList()).catch(()=>{});
        }
        (playerProfile.monsterBotWins || []).filter(k => validKeys.has(k)).forEach(k => realProgress.add(k));
        for (const [key, score] of Object.entries(snap.data()?.monsterBotBestScores || {})) if (E.validWinningScore(key, score)) realScores[key] = E.bestScore(realScores[key], score);
        trialClaimed = await claimBillyTrial();
        // Retry wins that were saved on this device while offline.
        if (!trialClaimed && !testMode && progress.size) window.ONMBotData.withTimeout(syncAccount(),5000).catch(()=>{
          $("saveStatus").textContent = "Your saved progress is loaded. Account sync is unavailable; retry when connected.";
          $("saveStatus").hidden = false;
        });
        if ($("saveStatus").hidden) $("saveStatus").textContent = testMode ? "Signed in. Ladder test mode is active." : "Signed in. Progress synced to your account.";
      } catch {
        if (!testMode) {
          $("saveStatus").textContent = "Your account progress could not be loaded. Please retry.";
          $("saveStatus").hidden = false; $("retryAccount").hidden = false;
          $("accountLoadingText").textContent = "Waiting for your saved progress. Please retry above.";
          $("accountSpinner").hidden = true;
          renderLevels(); $("botLaunchSplash").hidden=true; return;
        }
      }
    }
    ready = true;
    renderLevels();
    $("botLaunchSplash").hidden=true;
    if (trialClaimed && !$("billyTrialWalkthrough").open) $("billyTrialWalkthrough").showModal();
    else welcomeNewPlayer();
    showUnlockNotices();
    loadCommunity(Boolean(user));
  }
  function saveTestProgress() {
    try {
      localStorage.setItem(storageKey, JSON.stringify([...progress]));
      localStorage.setItem(storageKey + "-scores", JSON.stringify(bestScores));
    } catch {
      $("saveStatus").textContent = "Test progress cannot be saved in this browser.";
      $("saveStatus").hidden = false;
    }
  }
  function setTestResult(level, format, result) {
    if (!testMode || !ready || !E.isLadderTestAccount(user) || !E.isLadderLevel(level) ||
        !E.isUnlocked(level, progress, bestScores, survivalBest()) ||
        !E.isFormatUnlocked(level, format, progress) ||
        !["win", "close-win", "loss"].includes(result) ||
        (result === "close-win" && E.legsNeeded(format) < 2)) return;
    let queue = [];
    try { queue = JSON.parse(noticeStorage().getItem(unlockQueueKey()) || "[]"); } catch {}
    if (!Array.isArray(queue)) queue = [];
    let announced = [];
    try { announced = tierEntryLevels.map(id=>localStorage.getItem(tierAnnouncementKey(E.tierOf(id)))); } catch {}
    lastTestResult = { progress: [...progress], bestScores: { ...bestScores }, queue: [...queue], announced, selectedTier };
    const unlocked = () => ladderBots.filter(bot => E.isUnlocked(bot.level, progress, bestScores, survivalBest())).map(bot => bot.level);
    const before = new Set(unlocked());
    const hadTrophy = earnedTrophy(level);
    const key = `${level}-${format}`;
    if (result === "loss") {
      progress.delete(key);
      delete bestScores[key];
    } else {
      progress.add(key);
      bestScores[key] = { won: E.legsNeeded(format), lost: result === "close-win" ? 1 : 0 };
      modes.delete(level);
    }
    const after = unlocked();
    if (!hadTrophy && earnedTrophy(level)) queue.push("trophy:" + level);
    queue = [...new Set([...queue.filter(item => typeof item === "number" ? after.includes(item) : typeof item === "string" && earnedTrophy(Number(item.slice(7)))), ...after.filter(level => !before.has(level))])];
    try {
      noticeStorage().setItem(unlockQueueKey(), JSON.stringify(queue));
      for(const id of tierEntryLevels)if(!after.includes(id))localStorage.removeItem(tierAnnouncementKey(E.tierOf(id)));
    } catch {}
    saveTestProgress();
    renderLevels();
    launch(`dart-scorer.html?mode=bot&level=${level}&format=${format}&ladderPreview=${result}`, `Previewing ${botName(level)} · ${E.modeLabel(format)}`);
  }
  $("undoLadderTestResult").addEventListener("click", () => {
    if (!testMode || !lastTestResult) return;
    const previous = lastTestResult;
    lastTestResult = null;
    progress = new Set(previous.progress);
    bestScores = previous.bestScores;
    try {
      noticeStorage().setItem(unlockQueueKey(), JSON.stringify(previous.queue));
      tierEntryLevels.forEach((id,index)=>{
        const key=tierAnnouncementKey(E.tierOf(id));
        if(previous.announced[index]) localStorage.setItem(key,previous.announced[index]);
        else localStorage.removeItem(key);
      });
    } catch {}
    saveTestProgress();
    selectTier(previous.selectedTier);
  });
  $("previewLadderWelcome").addEventListener("click", () => { if (testMode) showWelcome(); });
  function launchBillyTrial() {
    if (ready && !user && !progress.size) playGame(1, 1);
  }
  $("closeLadderWelcome").addEventListener("click", () => {
    $("ladderWelcomeDialog").close();
    launchBillyTrial();
  });
  $("ladderWelcomeDialog").addEventListener("close", () => {
    if (!ready) return;
    try { (user ? localStorage : sessionStorage).setItem(welcomeKey(), "1"); } catch {}
    showUnlockNotices();
  });
  async function saveWin(game) {
    if (!user) return;
    const key = `${game.level}-${game.bestOf}`;
    progress.add(key);
    bestScores[key] = E.bestScore(bestScores[key], { won: game.player.legs, lost: game.bot.legs });
    try { localStorage.setItem(storageKey, JSON.stringify([...progress])); localStorage.setItem(storageKey + "-scores", JSON.stringify(bestScores)); }
    catch { $("saveStatus").textContent = "Browser storage unavailable; keep this page open until account sync completes."; }
    if (user) {
      try {
        await syncAccount();
        $("saveStatus").textContent = "Victory saved to your account.";
        loadCommunity(true);
      } catch { $("saveStatus").textContent = "Victory saved on this device; account sync will retry next time you open this game."; }
    }
    renderLevels();
  }
  function newPlayer(start = 501) { return { remaining: start, legs: 0, points: 0, darts: 0, legDarts: 0 }; }
  function begin(level, bestOf) {
    if (!user || !canPlay(level,bestOf)) return;
    clearTimeout(timer);
    const startingScore = E.startScore(level,bestOf);
    match = { level, bestOf, leg: 1, starter: "player", player: newPlayer(startingScore), bot: newPlayer(startingScore), history: [], ended: false, legEnded: false };
    match.turn = match.starter;
    const playingUid = user.uid;
    window.ONMFirebase.ready.then(({db,firestoreSdk:sdk}) => sdk.updateDoc(sdk.doc(db,"users",playingUid),{monsterBotStarted:true})).then(() => loadCommunity(true)).catch(() => {});
    undo = null; busy = false;
    $("challengeSetup").hidden = true; $("matchPanel").hidden = false;
    $("matchFormat").textContent = match.bestOf === E.BULL_MODE ? `${startingScore} · Bull or Bust · BO1 · Bull out only` : `501 · Best of ${match.bestOf} · First to ${E.legsNeeded(match.bestOf)} ${match.bestOf === 1 ? "leg" : "legs"}`;
    $("bullRules").hidden = match.bestOf !== E.BULL_MODE;
    $("matchTitle").textContent = `You vs ${botName(match.level)}`;
    $("botName").textContent = botName(match.level);
    const avatar = $("scorerBotAvatar"), avatarPath = botAvatar(match.level);
    avatar.hidden = !avatarPath;
    avatar.src = avatarPath;
    avatar.alt = `${botName(match.level)} cartoon avatar`;
    renderMatch(); scheduleBot();
  }
  function renderMatch() {
    for (const side of ["player", "bot"]) {
      const p = match[side];
      $(`${side}Remaining`).textContent = p.remaining;
      $(`${side}Legs`).textContent = `${p.legs} ${p.legs === 1 ? "leg" : "legs"}`;
      $(`${side}Average`).textContent = `Average ${p.darts ? (p.points * 3 / p.darts).toFixed(1) : "—"}`;
      $(`${side}Board`).classList.toggle("active", !match.legEnded && match.turn === side);
    }
    const playing = !match.ended && !match.legEnded && match.turn === "player" && !busy;
    $("scoreForm").querySelectorAll("input,select,button").forEach(el => { el.disabled = !playing; });
    $("undoVisit").disabled = !undo || busy || match.ended;
    $("nextLeg").hidden = !match.legEnded || match.ended;
    $("backToLevels").hidden = !match.ended;
    if (match.ended) $("turnStatus").textContent = match.player.legs > match.bot.legs ? `You win ${match.player.legs}–${match.bot.legs}! ${match.bot.legs === 0 ? "★ Flawless victory · Gold star!" : "✓ Format beaten."}${E.MODES.every(mode => progress.has(`${match.level}-${mode}`)) ? " ☑ Level complete!" : ""}${match.level < 10 && E.isUnlocked(match.level + 1, progress, bestScores) ? ` ${botName(match.level + 1)} unlocked!` : ""}` : `${botName(match.level)} wins ${match.bot.legs}–${match.player.legs}. Try again!`;
    else if (match.legEnded) $("turnStatus").textContent = `${match.player.remaining === 0 ? "You win" : botName(match.level) + " wins"} leg ${match.leg}.`;
    else $("turnStatus").textContent = `Leg ${match.leg} · ${match.turn === "player" ? "Your throw" : "Monster is throwing…"}`;
    $("visitHistory").innerHTML = [...match.history].reverse().map(v => `<li><span>${v.side === "player" ? "You" : botName(match.level)} · ${v.bust ? "Bust" : v.score}${v.remaining === 0 ? " · Checkout!" : ""}</span><small>${v.remaining} left · ${v.darts} darts${v.hits ? " · " + escape(v.hits.join(" / ")) : ""}</small></li>`).join("");
  }
  function apply(side, visit) {
    const p = match[side];
    p.remaining = visit.remaining; p.points += visit.score; p.darts += visit.darts; p.legDarts += visit.darts;
    match.history.push({ side, ...visit });
    if (p.remaining === 0) {
      p.legs++; match.legEnded = true;
      if (p.legs >= E.legsNeeded(match.bestOf)) {
        match.ended = true; undo = null;
        if (side === "player") { const game = match; saveWin(game).then(() => { if (match === game) renderMatch(); }); }
      }
    } else match.turn = side === "player" ? "bot" : "player";
  }
  function scheduleBot() {
    if (!match || match.legEnded || match.turn !== "bot") return;
    busy = true; renderMatch();
    timer = setTimeout(() => {
      apply("bot", E.botVisit(match.bot.remaining, match.bot.legDarts, allBots[match.level - 1]));
      busy = false; renderMatch();
      if (!match.legEnded) $("visitScore").focus();
    }, 1100);
  }
  function humanVisit(bust = false) {
    if (!match || busy || pendingCheckout || match.turn !== "player" || match.legEnded) return;
    const score = bust ? 0 : Number($("visitScore").value);
    if (!bust && $("visitScore").value.trim() === "") return;
    const darts = score === match.player.remaining ? Number($("checkoutDarts").value) : 3;
    if (match.bestOf === E.BULL_MODE) {
      if (bust) { loseBull("Bust — Bull or Bust lost."); return; }
      if (!E.possibleScore(score)) { $("scoreError").textContent = "Enter a possible three-dart score from 0 to 180."; return; }
      if (score === 0 && E.checkoutPossible(match.player.remaining,3)) { loseBull("You lose — one-shot Bull or Bust: a zero visit on a finish ends the game. Better luck next time!"); return; }
      const remaining = match.player.remaining - score;
      if (remaining === 0) {
        pendingCheckout = { score, remaining, darts, bust: false };
        $("bullCheckoutDialog").showModal();
        return;
      }
      if (remaining < 50) {
        match.player.remaining = remaining; match.player.points += score; match.player.darts += darts;
        match.history.push({ side: "player", score, remaining, darts, bust: false });
        loseBull("Below 50 — Bull or Bust lost."); return;
      }
    }
    const error = bust ? "" : E.validateVisit(match.player.remaining, score, darts);
    $("scoreError").textContent = error;
    if (error) return;
    undo = JSON.parse(JSON.stringify(match));
    apply("player", { score, remaining: bust ? match.player.remaining : match.player.remaining - score, darts, bust });
    $("visitScore").value = ""; $("checkoutDarts").value = "3";
    renderMatch(); scheduleBot();
  }
  let pendingCheckout = null;
  function loseBull(reason) {
    pendingCheckout = null; undo = null; clearTimeout(timer); busy = false;
    match.bot.legs = 1; match.ended = true; match.legEnded = true;
    renderMatch(); $("turnStatus").textContent = `${reason} ${botName(match.level)} wins 1–0.`;
  }
  function confirmBull(isBull) {
    if (!pendingCheckout || !match || match.ended) return;
    const visit = pendingCheckout; pendingCheckout = null;
    $("bullCheckoutDialog").close();
    if (!isBull) { loseBull("Checkout was not on Bull — challenge lost."); return; }
    if (!E.bullCheckoutPossible(visit.score, visit.darts)) { loseBull("That Bull checkout is not possible with those darts — challenge lost."); return; }
    apply("player", visit); renderMatch();
  }
  $("confirmBullCheckout").addEventListener("click", () => confirmBull(true));
  $("otherCheckout").addEventListener("click", () => confirmBull(false));
  $("bullCheckoutDialog").addEventListener("cancel", event => { event.preventDefault(); confirmBull(false); });
  function levels() {
    if (match && !match.ended && !confirm("Leave this match? Unfinished matches do not earn completion ticks.")) return;
    clearTimeout(timer); pendingCheckout = null; $("bullCheckoutDialog").close(); match = null; undo = null; busy = false;
    $("challengeSetup").hidden = false; $("matchPanel").hidden = true; renderLevels();
  }
  $("botLevels").addEventListener("click", event => {
    const info = event.target.closest("[data-monster-info]");
    if (info) {
      showMonsterInfo(Number(info.dataset.monsterInfo));
      return;
    }
    const choice = event.target.closest("[data-choose-mode]");
    if (choice) {
      const level = Number(choice.dataset.chooseLevel), mode = Number(choice.dataset.chooseMode);
      if (!E.MODES.includes(mode)) return;
      if(user&&!testMode&&isFlawless(level,mode)){completionKey=`${level}-${mode}`;showCompletionList();$("completionDialog").showModal();return;}
      modes.set(level,mode); renderLevels();
      $("bot-level-"+level)?.querySelector?.(`[data-choose-mode="${mode}"]`)?.focus({preventScroll:true});
      return;
    }
    const completion = event.target.closest("[data-community-key]");
    if (completion) { const key=completion.dataset.communityKey,[level,mode]=key.split("-").map(Number);if(!user||!isFlawless(level,mode))return;completionKey=key;showCompletionList();$("completionDialog").showModal();return; }
    const preview = event.target.closest("[data-test-result]");
    if (preview) {
      setTestResult(Number(preview.dataset.testLevel), Number(preview.dataset.testMode), preview.dataset.testResult);
      return;
    }
    const button = event.target.closest("[data-play-level]");
    if (button) {
      const level = Number(button.dataset.playLevel), format = Number($("bot-mode-" + level).value);
      playGame(level,format);
    }
  });
  $("botLevels").addEventListener("keydown",event=>{
    if (event.key !== "Escape") return;
    const picker = event.target.closest(".modePicker");
    if (picker) { picker.open=false;picker.querySelector("summary").focus({preventScroll:true}); }
  });
  $("closeCompletions").addEventListener("click", () => $("completionDialog").close());
  $("confirmBullStart").addEventListener("click",()=>{
    const game=pendingBullGame;pendingBullGame=null;$("bullStartDialog").close();
    if(game)playGame(game.level,game.format,true);
  });
  $("cancelBullStart").addEventListener("click",()=>{pendingBullGame=null;$("bullStartDialog").close();});
  $("bullStartDialog").addEventListener("cancel",()=>{pendingBullGame=null;});
  $("closeLadderUnlocked").addEventListener("click",()=>{
    if(["survival","tiers"].includes(unlockNoticeLevel))try{localStorage.setItem(`onm-intro-${unlockNoticeLevel}-v1-${user.uid}`,"1");}catch{}
    const level = unlockNoticeLevel, tier = unlockNoticeTier;
    if (tier && $("ladderPanel").hidden) showTab(false);
    $("ladderUnlockedDialog").close();
    unlockNoticeLevel = null;
    unlockNoticeTier = 0;
    try {
      const storage = noticeStorage();
      const savedQueue = JSON.parse(storage.getItem(unlockQueueKey()) || "[]");
      const queue = Array.isArray(savedQueue) ? savedQueue.filter(item => item !== level) : [];
      // Keep the entry bot queued until its own notice is acknowledged.
      storage.setItem(unlockQueueKey(), JSON.stringify(tier ? [level, ...queue] : queue));
      if (tier) storage.setItem(tierAnnouncementKey(tier), "1");
    } catch {}
    if (tier) {
      selectTier(tier);
      showChallengerUnlock(level);
      return;
    }
    showUnlockNotices();
  });
  $("ladderUnlockedDialog").addEventListener("cancel",event=>{event.preventDefault();$("closeLadderUnlocked").click();});
  $("completionDialog").addEventListener("click", event => {
    if (event.target === $("completionDialog")) { $("completionDialog").close(); return; }
  });
  $("retryCompletions").addEventListener("click", () => { $("completionStatus").textContent = "Loading completions…"; loadCommunity(Boolean(user)); });
  $("scoreForm").addEventListener("submit", event => { event.preventDefault(); humanVisit(); });
  $("bustVisit").addEventListener("click", () => humanVisit(true));
  $("undoVisit").addEventListener("click", () => { if (!undo || busy || match.ended) return; match = undo; undo = null; $("scoreError").textContent = ""; renderMatch(); $("visitScore").focus(); });
  $("nextLeg").addEventListener("click", () => {
    if (!match?.legEnded || match.ended) return;
    match.leg++; match.starter = match.leg % 2 === 1 ? "player" : "bot";
    match.turn = match.starter; match.legEnded = false; undo = null;
    for (const side of ["player", "bot"]) { match[side].remaining = E.startScore(match.level,match.bestOf); match[side].legDarts = 0; }
    renderMatch(); scheduleBot();
  });
  $("leaveMatch").addEventListener("click", levels); $("backToLevels").addEventListener("click", levels);
  $("closeBillyTrialWalkthrough").addEventListener("click", () => $("billyTrialWalkthrough").close());
  $("billyTrialLeaderboard").addEventListener("click", event => {
    event.preventDefault();
    $("billyTrialWalkthrough").close();
    showTab(true);
  });
  $("ladderTab").addEventListener("click", () => window.location.hash==="#casual"?openCasual():showTab(false));
  $("leaderboardTab").addEventListener("click", () => showTab(true));
  $("casualTab").addEventListener("click",openCasual);
  $("ladderTierOne").addEventListener("click",()=>selectTier(1));
  $("ladderTierTwo").addEventListener("click",()=>{if(tierVisible(2))selectTier(2);});
  $("ladderTierThree").addEventListener("click",()=>{if(tierVisible(3))selectTier(3);});
  $("casualBots").addEventListener("click",event=>{
    const button=event.target.closest("[data-casual-bot]");if(!button)return;
    $("casualBot").value=button.dataset.casualBot;renderCasual();
  });
  const adjustLegs=change=>{const value=Number($("casualLegs").value)||1;$("casualLegs").value=String(Math.max(1,value+change));};
  $("casualLegsDown").addEventListener("click",()=>adjustLegs(-2));
  $("casualLegsUp").addEventListener("click",()=>adjustLegs(2));
  $("casualForm").addEventListener("submit",event=>{
    event.preventDefault();const level=Number($("casualBot").value),legs=Number($("casualLegs").value),start=Number($("casualStart").value)||501;
    if(!casualUnlocked()||!Number.isSafeInteger(legs)||legs<1||legs%2!==1||![301,501,701].includes(start)||!allBots.some(p=>p.level===level&&isCasualBotUnlocked(level))){$("casualError").textContent="Choose an unlocked bot and an odd best-of length: 1, 3, 5, 7…";return;}
    launch(`dart-scorer.html?mode=bot&casual=1&level=${level}&format=1&legs=${legs}&start=${start}`,`Loading casual ${botName(level)} · BO${legs}`);
  });
  window.ONMMonsterLadder={showWelcome,returnToLadder:async(casual)=>{
    window.ONMBotLaunch?.close?.();if(casual)openCasual();else showTab(false);
    if (testMode && !casual) { renderLevels(); return; }
    await loadProgress();
  }};
  $("leaderboardUnlockedHeading").innerHTML = `${botIcon}<span>Unlocked</span>`;
  $("retryLeaderboard").addEventListener("click", () => loadCommunity(Boolean(user)));
  $("refreshLeaderboard").addEventListener("click", () => loadCommunity(true));
  $("playerSummaryPhoto").addEventListener("error",()=>{
    if($("playerSummaryPhoto").getAttribute("src")!=="graphics/logoWoText.png") $("playerSummaryPhoto").src="graphics/logoWoText.png";
  });
  [$("leaderboardRows"),$("completionNames")].forEach(container=>container.addEventListener("error",event=>{
    if(event.target.classList?.contains("botLeaderboardPhoto") && event.target.getAttribute("src")!=="graphics/logoWoText.png") event.target.src="graphics/logoWoText.png";
  },true));
  $("retryAccount").addEventListener("click", () => loadProgress());
  $("retryLeaderboardAccount").addEventListener("click", () => loadProgress());
  window.addEventListener("beforeunload", event => { if (match && !match.ended) { event.preventDefault(); event.returnValue = ""; } });
  loadCommunity();
  if(typeof fetch==="function") fetch("data/player-photo-map.json").then(response=>response.ok?response.json():{}).then(photos=>{leaderboardPhotos=photos||{};renderLeaderboard();renderPlayerSummary();showCompletionList();}).catch(()=>{});
  if(window.location.hash==="#casual")openCasual();else showTab(window.location.hash === "#leaderboard");
  window.addEventListener("hashchange",()=>window.location.hash==="#casual"?openCasual():showTab(window.location.hash === "#leaderboard"));
  loadProgress().then(async () => {
    try {
      const {auth, authSdk} = await window.ONMFirebase.ready;
      if (!authSdk?.onAuthStateChanged) return;
      let authRevision=0;
      authSdk.onAuthStateChanged(auth, async current => {
        const revision=++authRevision;
        if ((current?.uid || null) === (user?.uid || null)) return;
        if(!current&&user){
          try{current=await window.ONMFirebase.currentFirebaseUser();}catch{return;}
          if(revision!==authRevision||(current?.uid||null)===(user?.uid||null))return;
        }
        clearTimeout(timer); match = null; undo = null; busy = false; pendingCheckout = null;
        $("bullCheckoutDialog").close(); $("matchPanel").hidden = true; $("challengeSetup").hidden = false;
        user = null; testMode = false; lastTestResult = null; progress = new Set(); bestScores = {}; ready = false;
        $("ladderWelcomeDialog").close(); $("ladderUnlockedDialog").close(); $("billyTrialWalkthrough").close();
        loadProgress();
      });
    } catch { /* A failed auth connection never enables guest play. */ }
  });
})();
