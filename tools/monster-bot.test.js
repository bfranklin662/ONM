const test = require("node:test");
const assert = require("node:assert/strict");
const E = require("../scripts/monster-bot-engine.js");
const fs = require("node:fs");
const vm = require("node:vm");
test("every fixed ladder element used by the script exists in the actual page",()=>{
  const script=fs.readFileSync(require.resolve("../scripts/monster-bot.js"),"utf8"),html=fs.readFileSync(require.resolve("../monster-bot.html"),"utf8");
  const ids=[...new Set([...script.matchAll(/\$\("([^"\n]+)"\)/g)].map(match=>match[1]))];
  for(const id of ids)assert.ok(html.includes(`id="${id}"`),`Missing page element: ${id}`);
});
function seeded(seed) { return () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; }; }
test("only possible scores and double-out finishes are accepted", () => {
  assert.equal(E.validateVisit(501, 180), "");
  assert.notEqual(E.validateVisit(501, 179), "");
  assert.notEqual(E.validateVisit(20, 19), "");
  assert.notEqual(E.validateVisit(20, 21), "");
  assert.equal(E.validateVisit(170, 170, 3), "");
  assert.notEqual(E.validateVisit(169, 169, 3), "");
  assert.equal(E.validateVisit(50, 50, 1), "");
  assert.notEqual(E.validateVisit(60, 60, 1), "");
});

async function gameHarness(stored = new Map(), account = { uid: "test-member" }, communityFetch = async()=>{throw new Error("Offline test");}) {
  const elements = new Map(), writes = []; let callback, authCallback;
  function element(id) {
    if (!elements.has(id)) elements.set(id, {
      value: "", hidden: false, disabled: false, textContent: "", innerHTML: "", listeners: {},
      scrollIntoView(options) { this.scrolledIntoView = options; }, setAttribute(name,value) { this[name] = value; }, showModal() { this.open = true; }, close() { this.open = false; }, classList: { toggle() {} }, focus() {}, querySelectorAll() { return []; },
      addEventListener(event, fn) { this.listeners[event] = fn; }
    });
    return elements.get(id);
  }
  element("bestOf").value = "1"; element("firstThrow").value = "player"; element("checkoutDarts").value = "3";
  if (account?.decodeAvatar) element("ladderUnlockedAvatar").decode = account.decodeAvatar;
  const context = {
    window: { PlayerData: account?.playerData, ONMBotData:{withTimeout:(promise,ms)=>require("../scripts/monster-bot-data").withTimeout(promise,account?.authPending?5:ms),fetchCommunity:communityFetch},MonsterBotEngine: { ...E, botVisit: (remaining) => ({ remaining, score: 0, darts: 3, attempts: 0, hits: [0, 0, 0] }) }, ONMFirebase: {
      getPublicPlayerProfiles: async () => ({profiles:account?.profiles||[]}),
      config:{projectId:"oche-ness-monsters"},
      currentFirebaseUser: async () => { if (account?.authError) throw new Error("Auth unavailable"); if(account?.authPending)return new Promise(()=>{});return account?.authPromise || account; },
      loadOwnUser: async () => { throw new Error("Profile could not be loaded"); },
      ready: Promise.resolve({ auth: {}, authSdk: { onAuthStateChanged: (_auth, fn) => { authCallback = fn; } }, db: {}, firestoreSdk: {
        doc: (_db, collection, uid) => `${collection}/${uid}`,
        getDoc: async () => account?.docPromise ? await account.docPromise : ({ data: () => ({ monsterBotWins: account?.seedWins || [], monsterBotBestScores: account?.seedScores || {},...account?.profile }) }),
        arrayUnion: (...values) => values,
        runTransaction: async (_db, fn) => fn({ get: async () => ({ data: () => ({ monsterBotBestScores: {} }) }), update: (path, data) => writes.push({ path, data }) }),
        updateDoc: async (path, data) => writes.push({ path, data })
      } })
    }, location: {href:"",origin:"https://ochenessmonsters.com",pathname:"/monster-bot.html",search:account?.initialSearch||"",hash:account?.initialHash||""}, history:{replaceState(_state,_title,url){if(typeof url==="string")context.window.location.hash=url;else Object.assign(context.window.location,{href:url.href,search:url.search,hash:url.hash});}}, addEventListener() {} },
    document: { getElementById: element },
    sessionStorage: { getItem:k=>stored.get(k), setItem:(k,v)=>stored.set(k,v), removeItem:k=>stored.delete(k) },
    localStorage: { getItem: k => stored.get(k) || null, setItem: (k, v) => stored.set(k, v) },
    requestAnimationFrame: fn => fn(), setTimeout: fn => { callback = fn; return 1; }, clearTimeout: () => { callback = null; }, confirm: () => true, Math, URL, URLSearchParams
  };
  // Retain coverage of the original scoring/progress implementation while
  // separately checking that real ladder clicks route to the shared scorer.
  if(account?.launcher)context.window.ONMBotLaunch=account.launcher;
  context.window.ONMBotAttempts=require("../scripts/monster-bot-attempts")(context.localStorage,()=>"test-device-123");
  vm.runInNewContext(fs.readFileSync(require.resolve("../scripts/monster-bot.js"), "utf8").replace("  loadProgress().then", "  window.testBegin = begin;\n  loadProgress().then"), context);
  await new Promise(resolve => setImmediate(resolve));
  const click = id => element(id).listeners.click();
  const start = (level = 1, mode = 1) => {
    element(`bot-mode-${level}`).value = String(mode);
    context.window.testBegin(level,mode);
  };
  const bot = () => { const fn = callback; callback = null; if (fn) fn(); };
  const score = n => { element("visitScore").value = String(n); element("scoreForm").listeners.submit({ preventDefault() {} }); };
  const signOut = async () => { account = null; authCallback(null); await new Promise(resolve => setImmediate(resolve)); };
  const playButton = (level=1,mode=1) => {element(`bot-mode-${level}`).value=String(mode);element("botLevels").listeners.click({target:{closest:selector=>selector==="[data-play-level]"?{dataset:{playLevel:String(level)}}:null}});return context.window.location.href;};
  return { element, click, bot, score, stored, writes, start, signOut, playButton, location:context.window.location, returnToLadder:context.window.ONMMonsterLadder.returnToLadder };
}
test("Tier 2 preview opens after two trophies and stays locked until requirements are met",async()=>{
  const wins=E.LEVELS.slice(0,4).flatMap(p=>E.MODES.map(m=>`${p.level}-${m}`)),scores=Object.fromEntries(wins.map(key=>[key,{won:E.legsNeeded(Number(key.split("-")[1])),lost:0}]));
  const locked=await gameHarness(new Map(),{uid:"member",seedWins:wins.filter(key=>key.startsWith("1-")),seedScores:scores});
  assert.equal(locked.element("ladderTierTabs").hidden,false);assert.equal(locked.element("ladderTierTwo").hidden,true);locked.click("ladderTierTwo");assert.doesNotMatch(locked.element("botLevels").innerHTML,/data-play-level="11"/);
  for(const mode of [1,3,5,7]){const key=`5-${mode}`;wins.push(key);scores[key]={won:E.legsNeeded(mode),lost:0};}
  const preview = await gameHarness(new Map(), {uid:"member", seedWins:wins.slice(0,10), seedScores:scores});
  assert.equal(preview.element("ladderTierTwo").hidden, false);
  preview.click("ladderTierTwo");
  assert.match(preview.element("botLevels").innerHTML, /Earn 3 mastery trophies \(2\/3\)/);
  assert.doesNotMatch(preview.element("botLevels").innerHTML, /Collect.*gold stars/);
  assert.match(preview.element("botLevels").innerHTML, /Tier 2 is locked/);
  assert.match(preview.element("botLevels").innerHTML, /\+2\.5 average vs Tier 1/);
  assert.match(preview.element("ladderCardsTitle").innerHTML, /\+2\.5 average/);
  assert.doesNotMatch(preview.element("botLevels").innerHTML, /George Bot|bot-level-11|data-play-level/);
  const unlocked=await gameHarness(new Map(),{uid:"member",seedWins:wins.slice(0,15),seedScores:scores,initialSearch:"?tier=2"});assert.equal(unlocked.element("ladderTierTabs").hidden,false);assert.equal(unlocked.element("ladderTierTwo")["aria-selected"],"true");
  assert.match(unlocked.element("botLevels").innerHTML,/data-play-level="11"/);
  await unlocked.returnToLadder(false);
  assert.equal(unlocked.element("ladderTierTwo")["aria-selected"],"true");
  assert.match(unlocked.element("botLevels").innerHTML,/data-play-level="11"/);
});
test("player summary switches between separate Tier 1 and Tier 2 progress",async()=>{
  const wins=[1,2,3,4,5,11].flatMap(level=>E.MODES.map(mode=>`${level}-${mode}`)),scores=Object.fromEntries(wins.map(key=>[key,{won:E.legsNeeded(Number(key.split("-")[1])),lost:0}]));
  const g=await gameHarness(new Map(),{uid:"member",seedWins:wins,seedScores:scores});
  assert.ok(g.element("playerSummaryBeaten").innerHTML.includes(">25/40<"));assert.match(g.element("playerSummaryTrophies").innerHTML,/>5\/8</);assertTierCompletion(g);
  g.click("ladderTierTwo");assert.ok(g.element("playerSummaryBeaten").innerHTML.includes(">5/40<"));assert.ok(g.element("playerSummaryFlawless").innerHTML.includes(">5/40<"));assert.match(g.element("playerSummaryTrophies").innerHTML,/>1\/8</);assertTierCompletion(g);assert.equal(g.element("ladderTierTwo")["aria-selected"],"true");
  g.click("ladderTierOne");assert.ok(g.element("playerSummaryBeaten").innerHTML.includes(">25/40<"));
});
test("leaderboard shows trophy totals and raw challenge counts without a fixed denominator",async()=>{
  const g=await gameHarness(new Map(),{uid:"member"},async()=>({completions:{},leaderboard:[{name:"Alex",level:11,unlocked:8,completed:22,flawless:20,trophies:4}]}));
  const html=g.element("leaderboardRows").innerHTML;assert.match(html,/leaderboardWinTick" aria-hidden="true">✓<\/span> 22/);assert.match(html,/trophiesTotal">.*platinumTrophy.*<span>4</);assert.match(html,/leaderboardUnlocked">.*summaryBotIcon.*<span>8<\/span>/);assert.match(g.element("leaderboardUnlockedHeading").innerHTML,/summaryBotIcon.*<span>Unlocked<\/span>/);assert.doesNotMatch(html,/\/ 50/);
});
test("switching tabs updates the URL so reload restores the last viewed tab",async()=>{
  const g=await gameHarness(new Map(),{uid:"member",initialHash:"#leaderboard"});
  assert.equal(g.element("botPageTitle").textContent,"Leaderboard · Ladder");
  g.click("ladderTab");assert.equal(g.location.hash,"#game");
  const reloaded=await gameHarness(new Map(),{uid:"member",initialHash:g.location.hash});
  assert.equal(reloaded.element("botPageTitle").textContent,"Monster Bot Ladder");
  reloaded.click("leaderboardTab");assert.equal(reloaded.location.hash,"#leaderboard");
  const board=await gameHarness(new Map(),{uid:"member",initialHash:reloaded.location.hash});
  assert.equal(board.element("botPageTitle").textContent,"Leaderboard · Ladder");
});
test("Casual starts with Billy immediately and Survival trophies unlock no extra opponents",async()=>{
  const g=await gameHarness(new Map(),{uid:"member",profile:{monsterSurvivalBest:10,monsterSurvivalCompleted:true}});
  assert.equal(g.element("casualTab").hidden,false);g.click("casualTab");
  assert.match(g.element("casualBots").innerHTML,/Billy Bot/);assert.doesNotMatch(g.element("casualBots").innerHTML,/Croft Bot|Filip Bot/);
  assert.equal(g.element("casualBot").value,"1");assert.equal(g.element("casualForm").hidden,false);
  assert.equal(g.element("casualBotCount").textContent,"Bots unlocked: 1");assert.notEqual(g.element("casualUnlockDialog").open,true);
});
test("returning to ladder announces new bots without an obsolete Casual milestone",async()=>{
  const wins=[...E.MODES.map(m=>`1-${m}`),"2-1","2-3"];
  const scores=Object.fromEntries(wins.map(k=>[k,{won:E.legsNeeded(Number(k.split("-")[1])),lost:0}]));
  const stored=new Map([["onm-monster-bot-member-unlocks","[3]"]]);
  const g=await gameHarness(stored,{uid:"member",seedWins:wins,seedScores:scores});
  assert.equal(g.element("ladderUnlockedDialog").open,true);
  assert.equal(g.element("ladderUnlockedTitle").textContent,"New game mode unlocked");
  assert.equal(stored.get("onm-intro-survival-v1-member"),"1");
  assert.match(g.element("ladderUnlockedDetail").textContent,/Reach Level 3/);g.click("closeLadderUnlocked");
  assert.equal(g.element("ladderUnlockedTitle").textContent,"New Monsters. New Tiers!");
  assert.match(g.element("ladderUnlockedDetail").textContent,/3 mastery trophies to unlock Tier 2/);g.click("closeLadderUnlocked");
  assert.equal(g.element("ladderUnlockedTitle").textContent,"You've unlocked Venton Bot!");
  assert.notEqual(g.element("casualUnlockDialog").open,true);
  g.click("closeLadderUnlocked");
  assert.equal(g.element("ladderUnlockedDialog").open,false);
  assert.notEqual(g.element("casualUnlockDialog").open,true);
  assert.deepEqual(JSON.parse(stored.get("onm-monster-bot-member-unlocks")),[]);
});
test("leaderboard refresh icon fetches fresh results and resets its loading state",async()=>{
  const requests=[];
  const g=await gameHarness(new Map(),{uid:"member"},async options=>{requests.push(options);return{completions:{},leaderboard:[]};});
  g.click("leaderboardTab");await new Promise(done=>setImmediate(done));
  const before=requests.length;
  g.click("refreshLeaderboard");assert.equal(g.element("refreshLeaderboard").disabled,true);
  await new Promise(done=>setImmediate(done));
  assert.equal(requests.length,before+1);assert.equal(requests.at(-1).refresh,true);
  assert.equal(g.element("refreshLeaderboard").disabled,false);
});
test("leaderboard displays photo, player name and nationality flag in order",async()=>{
  const g=await gameHarness(new Map(),{uid:"member"},async()=>({completions:{},leaderboard:[{name:"Nick",photoUrl:"https://example.test/nick.jpg",nationality:"Australia",flag:"🇦🇺",level:2,completed:4,flawless:3}]}));
  const html=g.element("leaderboardRows").innerHTML;
  assert.match(html,/src="https:\/\/example.test\/nick.jpg"/);
  assert.ok(html.indexOf("botLeaderboardPhoto")<html.indexOf("<span>Nick</span>"));
  assert.ok(html.indexOf("<span>Nick</span>")<html.indexOf("🇦🇺"));
  assert.match(html,/aria-label="Australia"/);
});
test("completion modal shows photo, name, flag and right-aligned award without others' scores",async()=>{
  const g=await gameHarness(new Map(),{uid:"member",seedWins:["1-3"],seedScores:{"1-3":{won:2,lost:0}}},async()=>({completions:{"1-3":[{name:"Nick",photoUrl:"https://example.test/nick.jpg",flag:"🇦🇺",nationality:"Australia",results:[{mode:3,won:2,lost:0,flawless:true}]},{name:"Alex",results:[{mode:3,won:2,lost:1,flawless:false}]}]},leaderboard:[]}));
  g.element("botLevels").listeners.click({target:{closest:selector=>selector==="[data-community-key]"?{dataset:{communityKey:"1-3"}}:null}});
  const html=g.element("completionNames").innerHTML;
  assert.ok(html.indexOf("nick.jpg")<html.indexOf("<strong>Nick</strong>"));assert.ok(html.indexOf("<strong>Nick</strong>")<html.indexOf("🇦🇺"));
  assert.match(html,/completionAward gold/);assert.match(html,/completionAward won/);assert.doesNotMatch(html,/2–0|2–1|Score not recorded/);
});
test("completion modal displays private attempts after a flawless win, but guests cannot open it",async()=>{
  const stored=new Map([["onm-bot-attempt-device",JSON.stringify("test-device-123")],["onm-bot-attempts-member",JSON.stringify({"1-9":4})]]);
  const g=await gameHarness(stored,{uid:"member",seedWins:["1-9"],seedScores:{"1-9":{won:1,lost:0}}});
  g.element("botLevels").listeners.click({target:{closest:s=>s==="[data-community-key]"?{dataset:{communityKey:"1-9"}}:null}});
  assert.equal(g.element("completionYourAttempts").hidden,false);assert.equal(g.element("completionYourAttempts").textContent,"Your attempts: 4");
  const visitor=await gameHarness(stored,null);
  visitor.element("botLevels").listeners.click({target:{closest:s=>s==="[data-community-key]"?{dataset:{communityKey:"1-9"}}:null}});
  assert.equal(visitor.element("completionYourAttempts").hidden,true);
});
function assertTierCompletion(g) {
  const counts = ["Bots", "Beaten", "Flawless", "Trophies"].map(stat =>
    Number(g.element("playerSummary" + stat).innerHTML.match(/>(\d+)\/\d+</)[1])
  );
  const total = counts.reduce((sum, count) => sum + count, 0);
  assert.equal(g.element("playerSummaryBar").value, total);
  assert.equal(g.element("playerSummaryBar").max, 96);
  assert.equal(g.element("playerSummaryPercent").textContent, `${Math.round(total / 96 * 100)}% complete`);
}
test("player summary shows identity, beaten and flawless totals and completion percentage",async()=>{
  const wins=["1-1","1-3","1-5","1-7","1-9","2-1","2-3"];
  const scores=Object.fromEntries(wins.slice(0,3).map(key=>[key,{won:E.legsNeeded(Number(key.split("-")[1])),lost:0}]));
  const g=await gameHarness(new Map(),{uid:"member",seedWins:wins,seedScores:scores,profile:{firstName:"Nick",photoUrl:"https://example.test/nick.jpg"}});
  assert.equal(g.element("ladderPlayerIdentity").hidden,false);
  assert.equal(g.element("playerSummaryName").textContent,"Nick");
  assert.equal(g.element("playerSummaryPhoto").src,"https://example.test/nick.jpg");
  assert.match(g.element("playerSummaryBots").innerHTML, />[2-8]\/8</);
  assert.ok(g.element("playerSummaryBeaten").innerHTML.includes(">7/40<"));
  assert.ok(g.element("playerSummaryFlawless").innerHTML.includes(">3/40<"));
  assert.match(g.element("playerSummaryTrophies").innerHTML,/>0\/8</);
  assertTierCompletion(g);
  assert.equal(g.element("playerSummaryBar").max,96);
  const guest=await gameHarness(new Map(),null);assert.equal(guest.element("ladderPlayerIdentity").hidden,true);
});
test("real play buttons open the league scorer in bot mode and respect locks",async()=>{
  const g=await gameHarness();assert.equal(g.playButton(2),"");
  assert.equal(g.playButton(1,7),"");
  assert.equal(g.playButton(1,1),"dart-scorer.html?mode=bot&level=1&format=1");
  const visitor=await gameHarness(new Map(),null);assert.equal(visitor.playButton(),"dart-scorer.html?mode=bot&level=1&format=1&guest=1");
});
test("casual menu only launches ladder-unlocked opponents",async()=>{
  const wins=E.LEVELS.slice(0,2).flatMap(p=>E.MODES.map(mode=>`${p.level}-${mode}`));
  const scores=Object.fromEntries(wins.map(key=>[key,{won:E.legsNeeded(Number(key.split("-")[1])),lost:0}]));
  const g=await gameHarness(new Map(),{uid:"member",seedWins:wins,seedScores:scores});
  assert.equal(g.element("casualTab").hidden,false);g.click("casualTab");
  assert.equal(g.element("botPageTitle").textContent,"Casual Bot Game");
  assert.match(g.element("casualBots").innerHTML,/Venton Bot/);assert.doesNotMatch(g.element("casualBots").innerHTML,/Istan Bot/);
  assert.equal(g.element("casualBotCount").textContent,"Bots unlocked: 3");
  g.element("casualBots").listeners.click({target:{closest:()=>({dataset:{casualBot:"2"}})}});
  assert.equal(g.element("casualSelectedName").textContent,"Croft Bot · 40–45 average");
  g.element("casualLegs").value="7";g.click("casualLegsUp");assert.equal(g.element("casualLegs").value,"9");g.click("casualLegsDown");assert.equal(g.element("casualLegs").value,"7");
  g.element("casualBot").value="4";g.element("casualLegs").value="11";g.element("casualForm").listeners.submit({preventDefault(){}});assert.equal(g.location.href,"");
  g.element("casualBot").value="2";g.element("casualForm").listeners.submit({preventDefault(){}});
  assert.equal(g.location.href,"dart-scorer.html?mode=bot&casual=1&level=2&format=1&legs=11&start=501");
  const fresh=await gameHarness();assert.equal(fresh.element("casualTab").hidden,false);assert.equal(fresh.element("casualBotCount").textContent,"Bots unlocked: 1");
});
test("Play uses the gesture-bound launch audio before navigating to the scorer",async()=>{
  let finish;
  const g=await gameHarness(new Map(),{uid:"member",launcher:{start:done=>{finish=done;}}});
  assert.equal(g.playButton(1,3),"");assert.equal(g.element("botLaunchSplash").hidden,false);
  finish(true);assert.equal(g.location.href,"dart-scorer.html?mode=bot&level=1&format=3&intro=played");
});
test("Play keeps gesture-authorised audio alive until the embedded scorer is ready",async()=>{
  const opened=[];
  const g=await gameHarness(new Map(),{uid:"member",launcher:{open:url=>opened.push(url),start:()=>assert.fail("Audio must not announce before loading")}});
  g.playButton(1,3);
  assert.deepEqual(opened,["dart-scorer.html?mode=bot&level=1&format=3"]);
  assert.equal(g.location.href,"");assert.equal(g.element("botLaunchSplash").hidden,false);
});
test("leaderboard stays locked while account verification is pending and timeout offers Retry",async()=>{
  const g=await gameHarness(new Map(),{authPending:true},async()=>({completions:{},leaderboard:[{name:"Public player",level:2,completed:2,flawless:1}]}));
  g.click("leaderboardTab");
  assert.equal(g.element("leaderboardRows").innerHTML,"");
  assert.equal(g.playButton(),"");
  await new Promise(resolve=>setTimeout(resolve,10));
  assert.equal(g.element("retryAccount").hidden,false);
  assert.equal(g.element("leaderboardRows").innerHTML,"");
});
test("a failed leaderboard request can be retried successfully",async()=>{
  let calls=0;
  const g=await gameHarness(new Map(),{uid:"member"},async()=>{calls++;if(calls===1)throw Error("Service unavailable");return{completions:{},leaderboard:[{name:"Recovered player",level:1,completed:1,flawless:1}]};});
  assert.equal(g.element("retryLeaderboard").hidden,false);
  g.click("retryLeaderboard");await new Promise(resolve=>setImmediate(resolve));
  assert.match(g.element("leaderboardRows").innerHTML,/Recovered player/);
  assert.equal(g.element("retryLeaderboard").hidden,true);
});
test("ladder uses inline loading, waits for Firebase progress then focuses the highest unlocked bot",async()=>{
  let resolve;
  const docPromise = new Promise(done=>{resolve=done;});
  const g = await gameHarness(new Map(),{uid:"test-member",docPromise});
  assert.equal(g.element("botLevels").hidden,true);
  assert.equal(g.element("botLevels").innerHTML,"");
  assert.equal(g.element("accountLoading").hidden,false);
  assert.equal(g.element("botLaunchSplash").hidden,true);
  assert.equal(g.element("botLaunchText").textContent,"Loading your Monster Bot ladder…");
  resolve({data:()=>({monsterBotWins:["1-1","1-3"]})});
  await new Promise(done=>setImmediate(done));
  assert.equal(g.element("accountLoading").hidden,true);
  assert.equal(g.element("botLaunchSplash").hidden,true);
  assert.equal(g.element("botLevels").hidden,false);
  assert.equal(g.element("bot-level-2").scrolledIntoView.block,"start");
  assert.match(g.element("botLevels").innerHTML,/Level 3 · Mystery Bot/);
  assert.doesNotMatch(g.element("botLevels").innerHTML,/Venton Bot|Beat Billy Bot in 2 modes/);
});
test("failed Firebase progress keeps bots hidden and offers retry",async()=>{
  const docPromise = Promise.reject(new Error("Unavailable"));
  const g = await gameHarness(new Map(),{uid:"test-member",docPromise});
  assert.equal(g.element("botLevels").hidden,true);
  assert.equal(g.element("retryAccount").hidden,false);
  assert.equal(g.element("accountSpinner").hidden,true);
  assert.equal(g.element("botLaunchSplash").hidden,true);
  assert.equal(g.playButton(),"");
});
test("completed requirements remain ticked on locked bots and disappear after unlock",async()=>{
  const wins=[...E.MODES.map(mode=>`1-${mode}`),"2-1"];
  const scores=Object.fromEntries(wins.map(key=>[key,{won:E.legsNeeded(Number(key.split("-")[1])),lost:0}]));
  const stored=new Map([["onm-monster-bot-test-member",JSON.stringify(wins)],["onm-monster-bot-test-member-scores",JSON.stringify(scores)]]);
  const locked=await gameHarness(stored);
  assert.match(locked.element("botLevels").innerHTML,/<li class="met"><span aria-label="Met">✓<\/span> Collect 5 gold stars \(6\/5\)/);
  assert.match(locked.element("botLevels").innerHTML,/Beat Billy Bot in BO1, BO3, BO5 and BO7/);
  wins.push("2-3");stored.set("onm-monster-bot-test-member",JSON.stringify(wins));
  const unlocked=await gameHarness(stored);
  const card=unlocked.element("botLevels").innerHTML.split('id="bot-level-3"')[1].split("</article>")[0];
  assert.match(card,/Venton Bot/);assert.doesNotMatch(card,/Requirements to play/);
});
test("completion modal is read-only; playing and Bull confirmation stay on the ladder",async()=>{
  const g=await gameHarness();
  const open=key=>g.element("botLevels").listeners.click({target:{closest:s=>s==="[data-community-key]"?{dataset:{communityKey:key}}:null}});
  const play=(level,format)=>g.element("completionDialog").listeners.click({target:{closest:()=>({dataset:{completionLevel:String(level),completionFormat:String(format)}})}});
  open("1-9");assert.equal(g.element("completionActions").innerHTML,"");
  assert.notEqual(g.element("bullStartDialog").open,true);
  assert.equal(g.element("completionPlayHint").textContent,"");
  play(1,9);assert.equal(g.playButton(1,9),"");
  open("2-1");assert.equal(g.element("completionActions").innerHTML,"");
  play(2,1);assert.equal(g.playButton(2,1),"");
  open("1-3");assert.doesNotMatch(g.element("completionActions").innerHTML,/disabled/);
  assert.notEqual(g.element("bullStartDialog").open,true);
  play(1,3);assert.equal(g.location.href,"");assert.equal(g.playButton(1,3),"dart-scorer.html?mode=bot&level=1&format=3");
  const page=fs.readFileSync(require.resolve("../monster-bot.html"),"utf8");assert.doesNotMatch(page,/id="completionActions"|id="completionPlayHint"|data-completion-format/);
  const unlocked=await gameHarness(new Map(),{uid:"test-member",seedWins:E.STANDARD_MODES.map(m=>`1-${m}`)});
  assert.equal(unlocked.playButton(1,9),"");
  assert.equal(unlocked.element("bullStartDialog").open,true);
  assert.equal(unlocked.element("bullStartOpponent").textContent,"Billy Bot · 301 · One leg");
  unlocked.click("cancelBullStart");assert.equal(unlocked.location.href,"");
  unlocked.playButton(1,9);unlocked.click("confirmBullStart");
  assert.equal(unlocked.location.href,"dart-scorer.html?mode=bot&level=1&format=9");
  assert.equal(unlocked.element("bullStartDialog").open,false);
});
test("Bull or Bust card has three concise rules and no outer yellow confirm outline",()=>{
  const html=fs.readFileSync(require.resolve("../monster-bot.html"),"utf8"),css=fs.readFileSync(require.resolve("../styles/monster-bot-bull-card.css"),"utf8");
  assert.match(html,/ONE-SHOT CHALLENGE/);assert.match(html,/bullChallengeTarget/);assert.equal((html.match(/class="bullRuleNumber"/g)||[]).length,3);
  assert.match(css,/#confirmBullStart:focus-visible\{outline:none;box-shadow:inset/);
});
test("any two distinct formats unlock Croft and cards show completed counts",async()=>{
  for(const first of E.MODES) for(const second of E.MODES) {
    assert.equal(E.isUnlocked(2,new Set([`1-${first}`,`1-${second}`])),first!==second);
  }
  for(const count of [1,5]) {
    const wins=E.MODES.slice(0,count).map(mode=>`1-${mode}`);
    const g=await gameHarness(new Map([["onm-monster-bot-test-member",JSON.stringify(wins)]]));
    assert.match(g.element("botLevels").innerHTML,new RegExp(`✓ Wins ${count}/5`));
    assert.match(g.element("botLevels").innerHTML,new RegExp(`class="won beatenCount">✓ Wins ${count}/5`));
  }
});
test("bot cards display five-point average ranges for all eight Ladder levels",async()=>{
  const wins=E.LEVELS.flatMap(p=>E.MODES.map(mode=>`${p.level}-${mode}`));
  const scores=Object.fromEntries(E.LEVELS.flatMap(p=>E.MODES.map(mode=>[`${p.level}-${mode}`,{won:E.legsNeeded(mode),lost:0}])));
  const g=await gameHarness(new Map([["onm-monster-bot-test-member",JSON.stringify(wins)],["onm-monster-bot-test-member-scores",JSON.stringify(scores)]]));
  for(const p of E.LADDER_LEVELS.filter(bot=>E.tierOf(bot.level)===1)) assert.match(g.element("botLevels").innerHTML,new RegExp(`${p.average}–${p.average+5} average`));
});
test("cards show flawless format counts beside wins, excluding missing and invalid scores",async()=>{
  const wins=["1-1","1-3","1-5","1-7"];
  const scores={"1-1":{won:1,lost:0},"1-3":{won:2,lost:0},"1-5":{won:3,lost:1},"1-7":{won:99,lost:0},"1-9":{won:1,lost:0}};
  const stored=new Map([["onm-monster-bot-test-member",JSON.stringify(wins)],["onm-monster-bot-test-member-scores",JSON.stringify(scores)]]);
  const g=await gameHarness(stored);
  assert.match(g.element("botLevels").innerHTML,/✓ Wins 4\/5<\/span><span class="gold flawlessCount">★ Flawless 2\/5/);
  assert.match(g.element("botLevels").innerHTML,/<div class="completionMedals">/);
  assert.doesNotMatch(g.element("botLevels").innerHTML,/Players who beat this bot|botCompletionTotal/);
  const noScores=await gameHarness(new Map([["onm-monster-bot-test-member",JSON.stringify(["1-3"])]]));
  assert.match(noScores.element("botLevels").innerHTML,/✓ Wins 1\/5<\/span><span class="gold flawlessCount">★ Flawless 0\/5/);
});
test("only flawless modes expose the completion modal, independently of community loading",async()=>{
  for(const lost of [0,1]){
    const stored=new Map([["onm-monster-bot-test-member",JSON.stringify(["1-3"])],["onm-monster-bot-test-member-scores",JSON.stringify({"1-3":{won:2,lost}})]]);
    const g=await gameHarness(stored);
    const open=key=>g.element("botLevels").listeners.click({target:{closest:s=>s==="[data-community-key]"?{dataset:{communityKey:key}}:null}});
    open("1-3");if(lost!==0){assert.notEqual(g.element("completionDialog").open,true);continue;}assert.equal(g.element("completionYourResult").hidden,false);
    assert.match(g.element("completionYourResult").textContent,lost===0 ? /Flawless win · 2–0/ : /You've beaten this challenge · 2–1/);
    assert.match(g.element("completionYourResult").className,lost===0 ? /gold/ : /won/);
    g.element("completionDialog").open=false;open("1-5");assert.notEqual(g.element("completionDialog").open,true);
    assert.equal(g.element("saveStatus").hidden,true);
  }
});
test("mode pills select the next unbeaten format and have no completion counts or dropdown",async()=>{
  for (let count=0;count<=E.MODES.length;count++) {
    const wins=E.MODES.slice(0,count).map(mode=>`1-${mode}`);
    const g=await gameHarness(new Map([["onm-monster-bot-test-member",JSON.stringify(wins)]]));
    const html=g.element("botLevels").innerHTML;
    const picker=html.split('id="bot-level-1"')[1].match(/<div class="modeMarks"[^>]*>(.*?)<\/div>/)[1];
    const next=E.MODES[count]||E.MODES[0];
    assert.match(html,new RegExp(`id="bot-mode-1" type="hidden" value="${next}"`));
    assert.match(picker,new RegExp(`data-choose-mode="${next}" aria-pressed="true"`));
    assert.doesNotMatch(picker,/<b>|data-community-key|<details|<select/);
    assert.doesNotMatch(html,/Match length|class="modePicker"/);
    assert.doesNotMatch(g.element("botLevels").innerHTML,/bot-mode-rules/);
    assert.equal((picker.match(/class="modePill won"/g)||[]).length,count);
  }
});
test("mode completion ticks distinguish wins from flawless wins, never selection",async()=>{
  const stored=new Map([["onm-monster-bot-test-member",JSON.stringify(["1-1","1-3"])],["onm-monster-bot-test-member-scores",JSON.stringify({"1-1":{won:1,lost:0},"1-3":{won:2,lost:1}})]]);
  const g=await gameHarness(stored);
  const picker=g.element("botLevels").innerHTML.split('id="bot-level-1"')[1].match(/<div class="modeMarks"[^>]*>(.*?)<\/div>/)[1];
  assert.match(picker,/class="modePill gold"[^>]*data-choose-mode="1"[^>]*>BO1 ★<\/button>/);
  assert.match(picker,/class="modePill won"[^>]*data-choose-mode="3"[^>]*>BO3 ✓<\/button>/);
  assert.match(picker,/data-choose-mode="5" aria-pressed="true"[^>]*>BO5 ○<\/button>/);
  assert.doesNotMatch(picker,/<span|<div/);
  g.element("botLevels").listeners.click({target:{closest:s=>s==="[data-choose-mode]"?{dataset:{chooseLevel:"1",chooseMode:"3"}}:null}});
  assert.match(g.element("botLevels").innerHTML,/id="bot-mode-1" type="hidden" value="3"/);
  assert.match(g.element("botLevels").innerHTML,/class="primary"[^>]*>Replay Billy Bot · BO3<\/button>/);
  assert.notEqual(g.element("completionDialog").open,true);
  g.element("botLevels").listeners.click({target:{closest:s=>s==="[data-choose-mode]"?{dataset:{chooseLevel:"1",chooseMode:"1"}}:null}});
  assert.equal(g.element("completionDialog").open,true);assert.match(g.element("botLevels").innerHTML,/id="bot-mode-1" type="hidden" value="3"/);
  assert.equal(g.playButton(1,1),"");
});
test("all five flawless formats award a mastery trophy and remove the play button",async()=>{
  const wins=E.MODES.map(mode=>`1-${mode}`),scores=Object.fromEntries(wins.map(key=>[key,{won:E.legsNeeded(Number(key.split("-")[1])),lost:0}]));
  const g=await gameHarness(new Map([["onm-monster-bot-test-member",JSON.stringify(wins)],["onm-monster-bot-test-member-scores",JSON.stringify(scores)]]));
  const card=g.element("botLevels").innerHTML.split('id="bot-level-1"')[1].split("</article>")[0];
  assert.match(card, /<h3[^>]*>Billy Bot <span class="monsterMasterTrophy"/);
  assert.doesNotMatch(card, /Trophy 1/);assert.doesNotMatch(card,/data-play-level|data-casual-level|aria-pressed="true"/);
  const set=new Set(wins);set.add("1-1");scores["1-1"]=E.bestScore(scores["1-1"],{won:1,lost:0});
  assert.equal(set.size,5);assert.equal(E.goldStars(set,scores),5);
});
test("bot cards stay neutral until all modes are beaten and gold requires all flawless",async()=>{
  for(const count of [0,2,5]) {
    const wins=E.MODES.slice(0,count).map(mode=>`1-${mode}`);
    for(const flawless of [false,true]) {
      const scores=Object.fromEntries(wins.map(key=>[key,{won:E.legsNeeded(Number(key.split("-")[1])),lost:flawless||["1-1","1-9"].includes(key)?0:1}]));
      const g=await gameHarness(new Map([["onm-monster-bot-test-member",JSON.stringify(wins)],["onm-monster-bot-test-member-scores",JSON.stringify(scores)]]));
      const classes=g.element("botLevels").innerHTML.match(/<article class="([^"]*)" id="bot-level-1"/)[1];
      assert.equal(classes.includes("flawlessComplete"),count===5&&flawless);
      const card=g.element("botLevels").innerHTML.split('id="bot-level-1"')[1].split("</article>")[0];
      assert.equal(card.includes("monsterMasterTrophy"),count===5&&flawless);
      assert.equal(classes.includes("beatenComplete"),count===5&&!flawless);
    }
  }
});
test("selecting an unfinished pill updates Play without completion counts or links",async()=>{
  const g=await gameHarness(new Map(),{uid:"test-member"},async()=>({completions:{"1-1":[{},{},{},{}],"1-3":[{}]},leaderboard:[]}));
  const choose=mode=>g.element("botLevels").listeners.click({target:{closest:s=>s==="[data-choose-mode]"?{dataset:{chooseLevel:"1",chooseMode:String(mode)}}:null}});
  assert.match(g.element("botLevels").innerHTML,/Play Billy Bot · Best of 1/);
  assert.doesNotMatch(g.element("botLevels").innerHTML,/players have beaten|selectedModeResults|modeResultsLink/);
  choose(3);
  assert.match(g.element("botLevels").innerHTML,/Play Billy Bot · Best of 3/);
  assert.doesNotMatch(g.element("botLevels").innerHTML,/player has beaten|data-community-key/);
  choose(9);
  assert.match(g.element("botLevels").innerHTML,/disabled>Play Billy Bot · Bull or Bust/);
  assert.doesNotMatch(g.element("botLevels").innerHTML,/bot-mode-rules/);
  choose(1);
  assert.doesNotMatch(g.element("botLevels").innerHTML,/bot-mode-rules/);
  assert.doesNotMatch(g.element("botLevels").innerHTML,/class="lockedHint"/);
});

test("visitors can see the first two levels and their formats", async () => {
  const stored = new Map([["onm-monster-bot-guest",JSON.stringify(["1-1","1-3"])]]);
  const g = await gameHarness(stored,null);
  const html = g.element("botLevels").innerHTML;
  assert.equal((html.match(/Sign up to play/g)||[]).length,0);
  assert.equal(g.element("guestPlayerIdentity").hidden,false);
  assert.equal(g.element("ladderTierTabs").hidden,false);
  assert.equal(g.element("botLevels").hidden,false);
  assert.equal((html.match(/Requirements to play/g)||[]).length,1);
  assert.doesNotMatch(html,/Filip Bot/); assert.match(html,/Bull or Bust/);
  assert.match(g.element("progressSummary").textContent,/0 formats won/);
  g.start(); g.score(180); g.bot();
  assert.equal(g.element("matchTitle").textContent,"");
  assert.equal(g.writes.length,0);
});
test("Bull or Bust explanation is only repeated on level one",async()=>{
  const g=await gameHarness(new Map(),{uid:"test-member",seedWins:E.MODES.map(mode=>`1-${mode}`)});
  g.element("botLevels").listeners.click({target:{closest:s=>s==="[data-choose-mode]"?{dataset:{chooseLevel:"2",chooseMode:"9"}}:null}});
  const html=g.element("botLevels").innerHTML;
  assert.doesNotMatch(html,/bot-mode-rules/);
  g.element("botLevels").listeners.click({target:{closest:s=>s==="[data-community-key]"?{dataset:{communityKey:"2-9"}}:null}});
  assert.notEqual(g.element("bullStartDialog").open,true);
});

test("outstanding requirements stay visible and signing out stops play", async () => {
  const g = await gameHarness();
  assert.equal((g.element("botLevels").innerHTML.match(/Requirements to play/g)||[]).length,1);
  assert.doesNotMatch(g.element("botLevels").innerHTML,/Sign in with a registered account/);
  assert.match(g.element("botLevels").innerHTML,/Beat Billy Bot in 2 modes/);
  g.start(); g.score(180);
  await g.signOut(); g.bot(); g.score(180); g.start();
  assert.equal(g.element("matchPanel").hidden,true);
  assert.equal(g.element("challengeSetup").hidden,false);
  assert.equal((g.element("botLevels").innerHTML.match(/Sign up to play/g)||[]).length,0);
  assert.equal(g.writes.filter(w => w.data.monsterBotWins).length,0);
});

test("unlocking the next bot reveals exactly one more locked preview", async () => {
  const g = await gameHarness();
  assert.doesNotMatch(g.element("botLevels").innerHTML,/Venton Bot/);
  g.start(1,1); g.score(180); g.bot(); g.score(180); g.bot(); g.score(141);
  await new Promise(resolve => setImmediate(resolve));
  g.click("backToLevels"); g.start(1,3);
  for (let leg=0;leg<2;leg++) {
    if (leg) {g.click("nextLeg");g.bot();}
    g.score(180);g.bot();g.score(180);g.bot();g.score(141);
  }
  await new Promise(resolve => setImmediate(resolve));
  g.click("backToLevels");
  const html=g.element("botLevels").innerHTML;
  assert.match(html,/Level 3 · Mystery Bot/); assert.doesNotMatch(html,/Venton Bot/);
  assert.equal((html.match(/Requirements to play/g)||[]).length,1);
  assert.doesNotMatch(html,/Beat Billy Bot in 2 modes/);
  g.click("leaderboardTab");
  assert.equal(g.element("botPageTitle").textContent,"Leaderboard · Ladder");
  assert.equal(g.element("ladderPanel").hidden,true);
  assert.equal(g.element("leaderboardPanel").hidden,false);
  assert.equal(g.element("leaderboardTab")["aria-selected"],"true");
  g.click("ladderTab");assert.equal(g.element("ladderPanel").hidden,false);
  assert.equal(g.element("botPageTitle").textContent,"Monster Bot Ladder");
});

test("available avatars appear in the ladder and scorer without leaking into other levels", async () => {
  const wins = E.LEVELS.flatMap(p => E.MODES.map(mode => `${p.level}-${mode}`));
  const scores = Object.fromEntries(E.LEVELS.flatMap(p => E.MODES.map(mode => [`${p.level}-${mode}`, {won:E.legsNeeded(mode),lost:0}])));
  const g = await gameHarness(new Map([["onm-monster-bot-test-member", JSON.stringify(wins)], ["onm-monster-bot-test-member-scores", JSON.stringify(scores)]]));
  assert.match(g.element("botLevels").innerHTML, /venton-bot.png/);
  for (const [level, name] of [[1,"billy"],[2,"croft"],[3,"venton"],[4,"istan"],[5,"nick"],[6,"ricky"],[7,"aussie"],[8,"andre"]]) {
    const playableScores={...scores};delete playableScores[`${level}-1`];
    const game=await gameHarness(new Map([["onm-monster-bot-test-member",JSON.stringify(wins)],["onm-monster-bot-test-member-scores",JSON.stringify(playableScores)]]));
    game.start(level);
    assert.equal(game.element("scorerBotAvatar").src, `graphics/bots/${name}-bot.png?v=20261027-russ-fixed`);
    assert.equal(game.element("scorerBotAvatar").hidden, false);
  }
  assert.doesNotMatch(g.element("botLevels").innerHTML,/bailey-bot.png|filip-bot.png/);
});

test("match lengths, alternating starters, wins and gold progress survive reload", async () => {
  const g = await gameHarness();
  for (const mode of E.STANDARD_MODES) {
    g.start(1, mode);
    for (let leg = 0; leg < (mode + 1) / 2; leg++) {
      if (leg) {
        g.click("nextLeg");
        assert.match(g.element("turnStatus").textContent,leg%2 ? /Monster is throwing/ : /Your throw/);
        if(leg%2) g.bot();
      }
      g.score(180); g.bot(); g.score(180); g.bot(); g.score(141);
    }
    await new Promise(resolve => setImmediate(resolve));
    assert.match(g.element("turnStatus").textContent, /You win/);
    g.click("backToLevels");
  }
  assert.deepEqual(JSON.parse(g.stored.get("onm-monster-bot-test-member")).sort(), ["1-1", "1-3", "1-5", "1-7"]);
  assert.doesNotMatch(g.element("botLevels").innerHTML, /☑ Complete/);
  assert.match(g.element("progressSummary").textContent, /4 formats won · ★ 4 gold stars/);
  const reloaded = await gameHarness(g.stored);
  assert.match(reloaded.element("progressSummary").textContent, /4 formats won · ★ 4 gold stars/);
});
test("a profile loading failure does not hide a verified signed-in account", async () => {
  const g=await gameHarness();
  assert.doesNotMatch(g.element("botLevels").innerHTML,/Sign up to play/);
  g.start(); assert.equal(g.element("matchTitle").textContent,"You vs Billy Bot");
});
test("auth failures offer retry, never an incorrect sign-up prompt", async () => {
  const g=await gameHarness(new Map(),{uid:"test-member",authError:true});
  assert.doesNotMatch(g.element("botLevels").innerHTML,/Sign up to play/);
  assert.equal(g.element("retryAccount").hidden,false);
  assert.match(g.element("saveStatus").textContent,/could not be checked/);
  g.start(); assert.equal(g.element("matchTitle").textContent,"");
});
test("help links to a separate rules page and obsolete introductory controls are removed", async () => {
  const html=fs.readFileSync(require.resolve("../monster-bot.html"),"utf8");
  assert.match(html,/Monster Bot Ladder/);assert.match(html,/Bull or Bust/);
  const card=fs.readFileSync(require.resolve("../games.html"),"utf8");
  assert.match(card,/<h2>Monster Bot Game<\/h2>/);
  assert.doesNotMatch(card,/Monster Bot Ladder/);
  assert.doesNotMatch(html,/id="openRules"/);
  assert.match(html,/<h2 class="srOnly">Leaderboard<\/h2>/);
  assert.doesNotMatch(html,/id="rulesDialog"|Monster leaderboard/);
  const help=fs.readFileSync(require.resolve("../monster-bot-help.html"),"utf8");
  assert.match(help,/<h1>Game Rules<\/h1>/);assert.match(help,/must finish on the Bullseye/);
  assert.match(help,/class="challengeIconMenu"/);assert.match(help,/href="monster-bot.html#leaderboard"/);
  assert.match(help,/aria-current="page"/);
  assert.match(help,/From Level 2: beat the previous bot in any two modes/);
  assert.match(help,/href="monster-bot.html"/);
  assert.doesNotMatch(html,/id="firstThrow"|10 monsters\. 5 match formats|Alternate first throw/);
});

test("signed-in progress loads and saves only on that user's account", async () => {
  const g = await gameHarness(new Map(), { uid: "test-member", seedWins: ["2-3"] });
  assert.match(g.element("progressSummary").textContent, /1 formats won/);
  g.start(); g.score(180); g.bot(); g.score(180); g.bot(); g.score(141);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(g.writes.at(-1).path, "users/test-member");
  assert.ok(Array.from(g.writes.at(-1).data.monsterBotWins).includes("1-1"));
  assert.equal(g.writes.at(-1).data.monsterBotBestScores["1-1"].lost, 0);
  assert.ok(g.stored.has("onm-monster-bot-test-member"));
  assert.equal(g.stored.has("onm-monster-bot-guest"), false);
});

test("invalid scores, busts, undo and abandoned matches never grant victories", async () => {
  const g = await gameHarness(); g.start();
  g.score(179); assert.match(g.element("scoreError").textContent, /possible/); assert.equal(g.element("playerRemaining").textContent, 501);
  g.click("bustVisit"); g.bot(); assert.equal(g.element("playerRemaining").textContent, 501);
  g.score(180); g.bot(); assert.equal(g.element("playerRemaining").textContent, 321);
  g.click("undoVisit"); assert.equal(g.element("playerRemaining").textContent, 501);
  g.click("leaveMatch"); assert.equal([...g.stored.keys()].filter(key=>!key.startsWith("onm-intro-")).length, 0);
});

test("ladder requires any two previous-bot modes and all four formats two levels below", async () => {
  assert.equal(E.LEVELS[0].name, "Billy Bot"); assert.equal(E.LEVELS[9].name, "Filip Bot");
  for (const mode of E.STANDARD_MODES) {
    const wins = new Set([`1-${mode}`]);
    assert.equal(E.isUnlocked(2, wins), false);
    assert.equal(E.isUnlocked(3, wins), false);
  }
  const g = await gameHarness();
  const html = g.element("botLevels").innerHTML;
  assert.ok(html.indexOf("Level 2 · Mystery Bot") < html.indexOf("Billy Bot"));
  assert.doesNotMatch(html,/Croft Bot/);
  assert.equal(html.includes("First 9"), false); assert.equal(html.includes("Checkout:"), false);
  g.start(2);
  assert.equal(g.element("matchTitle").textContent, "");
  g.start(); g.score(180); g.bot(); g.score(180); g.bot(); g.score(141);
  await new Promise(resolve => setImmediate(resolve));
  g.click("backToLevels"); g.start(1, 3);
  for (let leg = 0; leg < 2; leg++) {
    if (leg) { g.click("nextLeg"); g.bot(); }
    g.score(180); g.bot(); g.score(180); g.bot(); g.score(141);
  }
  await new Promise(resolve => setImmediate(resolve));
  g.click("backToLevels"); g.start(2, 3);
  assert.equal(g.element("matchTitle").textContent, "You vs Croft Bot");
  assert.match(g.element("matchFormat").textContent, /Best of 3/);
  for (let level = 3; level <= 10; level++) {
    const wins = new Set([`${level-1}-1`, `${level-1}-3`]);
    assert.equal(E.isUnlocked(level,wins), false);
    for (const mode of E.STANDARD_MODES) wins.add(`${level-2}-${mode}`);
    if (level >= 4) {
      for (const mode of E.STANDARD_MODES) wins.add(`${level-3}-${mode}`);
      assert.equal(E.isUnlocked(level,wins), false);
      wins.add(`${level-3}-${E.BULL_MODE}`);
    }
    const scores = {};
    if (level >= 5) {
      for (const mode of E.MODES) {
        const key = `${level-4}-${mode}`;
        wins.add(key); scores[key] = {won:E.legsNeeded(mode),lost:0};
      }
      assert.equal(E.isUnlocked(level,wins), false);
    }
    if (level >= 3) {
      for (let bot=1;bot<level-1;bot++) for (const mode of E.MODES) wins.add(`${bot}-${mode}`);
      for (const key of [...wins]) scores[key] = {won:E.legsNeeded(Number(key.split("-")[1])),lost:0};
    }
    assert.equal(E.isUnlocked(level,wins,scores), true);
    wins.delete(`${level-1}-3`); assert.equal(E.isUnlocked(level,wins,scores), false);
  }
});
test("levels 5–10 require valid flawless scores in all five formats four levels below", async () => {
  const wins = new Set(E.LEVELS.flatMap(p => E.MODES.map(mode => `${p.level}-${mode}`)));
  for (let level=5;level<=10;level++) {
    const scores = Object.fromEntries(E.MODES.map(mode => [`${level-4}-${mode}`,{won:E.legsNeeded(mode),lost:0}]));
    for (const key of [...wins].slice(0,10+(level-4)*4)) scores[key] = {won:E.legsNeeded(Number(key.split("-")[1])),lost:0};
    assert.equal(E.isUnlocked(level,wins,scores),true);
    for (const mode of E.MODES) {
      const key = `${level-4}-${mode}`, saved = scores[key];
      delete scores[key]; assert.equal(E.isUnlocked(level,wins,scores),false);
      scores[key] = {won:99,lost:0}; assert.equal(E.isUnlocked(level,wins,scores),false);
      scores[key] = {...saved,lost:1}; assert.equal(E.isUnlocked(level,wins,scores),false);
      scores[key] = saved;
      wins.delete(key); assert.equal(E.isUnlocked(level,wins,scores),false); wins.add(key);
    }
  }
  const stored = new Map([["onm-monster-bot-test-member",JSON.stringify([...wins])]]);
  const g = await gameHarness(stored); g.start(5);
  assert.equal(g.element("matchTitle").textContent,"");
  assert.match(g.element("botLevels").innerHTML,/Collect 5 gold stars \(0\/5\)/);
  const scores = Object.fromEntries(E.MODES.map(mode => [`1-${mode}`,{won:E.legsNeeded(mode),lost:0}]));
  for (const key of [...wins].slice(0,14)) scores[key] = {won:E.legsNeeded(Number(key.split("-")[1])),lost:0};
  stored.set("onm-monster-bot-test-member-scores",JSON.stringify(scores));
  const reloaded = await gameHarness(stored); reloaded.start(5);
  assert.equal(reloaded.element("matchTitle").textContent,"You vs Nick Bot");
});
test("Nick Bot requires 13 unique flawless challenges as well as existing requirements", () => {
  const keys = E.LEVELS.slice(0,4).flatMap(p => E.MODES.map(mode => `${p.level}-${mode}`));
  const wins = new Set(keys), scores = {};
  for (const key of keys.slice(0,12)) scores[key] = {won:E.legsNeeded(Number(key.split("-")[1])),lost:0};
  assert.equal(E.goldStars(wins,scores),12);
  assert.equal(E.isUnlocked(5,wins,scores),false);
  scores[keys[12]] = {won:E.legsNeeded(Number(keys[12].split("-")[1])),lost:0};
  assert.equal(E.goldStars(wins,scores),13);
  assert.equal(E.isUnlocked(5,wins,scores),true);
  scores["99-1"] = {won:1,lost:0};
  assert.equal(E.goldStars(wins,scores),13);
  wins.delete("1-9");
  assert.equal(E.isUnlocked(5,wins,scores),false);
});
test("levels three to ten enforce their gold-star threshold on game and leaderboard", () => {
  const {buildLeaderboard} = require("../functions/bot-completions");
  const keys = E.LEVELS.flatMap(p => E.MODES.map(mode => `${p.level}-${mode}`)), wins = new Set(keys);
  for (let level=3;level<=10;level++) {
    const required = 5+(level-3)*4;
    const scores = Object.fromEntries(keys.slice(0,required-1).map(key => [key,{won:E.legsNeeded(Number(key.split("-")[1])),lost:0}]));
    const account = {id:"stars",monsterBotWins:keys,monsterBotBestScores:scores};
    assert.equal(E.isUnlocked(level,wins,scores),false);
    assert.equal(buildLeaderboard([account],new Map())[0].level,E.highestUnlocked(wins,scores,2)||level-1);
    const key = keys[required-1]; scores[key] = {won:E.legsNeeded(Number(key.split("-")[1])),lost:0};
    assert.equal(E.isUnlocked(level,wins,scores),true);
    assert.equal(buildLeaderboard([account],new Map())[0].level,E.highestUnlocked(wins,scores,2)||level);
  }
});
test("Bull or Bust requires a possible Bull finish and explicit confirmation", async () => {
  const g = await gameHarness(new Map(),{uid:"test-member",seedWins:E.STANDARD_MODES.map(m=>`1-${m}`)}); g.start(1, E.BULL_MODE);
  assert.match(g.element("matchFormat").textContent, /Bull or Bust/);
  g.score(180); g.bot(); g.score(71); g.bot();
  assert.equal(g.element("playerRemaining").textContent, 50);
  g.element("checkoutDarts").value = "1";
  g.score(50);
  assert.equal(g.element("bullCheckoutDialog").open, true);
  assert.equal(g.stored.has("onm-monster-bot-guest"), false);
  g.click("confirmBullCheckout");
  await new Promise(resolve => setImmediate(resolve));
  assert.match(g.element("turnStatus").textContent, /You win 1–0/);
  assert.ok(JSON.parse(g.stored.get("onm-monster-bot-test-member")).includes("1-9"));
  assert.equal(E.validWinningScore("1-9", {won:1,lost:0}), true);
  assert.equal(E.bullCheckoutPossible(100,1), false);
  assert.equal(E.bullCheckoutPossible(170,3), true);
  assert.equal(E.bullCheckoutPossible(180,3), false);
});

test("Bull or Bust below 50, bust and non-Bull checkouts lose without saving", async () => {
  for (const action of ["below", "other", "bust", "impossible", "cancel"]) {
    const g = await gameHarness(new Map(),{uid:"test-member",seedWins:E.STANDARD_MODES.map(m=>`1-${m}`)}); g.start(1, E.BULL_MODE);
    g.score(180); g.bot();
    if (action === "below") g.score(100);
    else if (action === "bust") g.click("bustVisit");
    else {
      g.element("checkoutDarts").value = action === "impossible" ? "1" : "3";
      g.score(121);
      if (action === "cancel") g.element("bullCheckoutDialog").listeners.cancel({preventDefault(){}});
      else g.click(action === "other" ? "otherCheckout" : "confirmBullCheckout");
    }
    assert.match(g.element("turnStatus").textContent, /wins 1–0/);
    assert.equal([...g.stored.keys()].filter(key=>!key.startsWith("onm-intro-")).length, 0);
    assert.equal(g.element("undoVisit").disabled, true);
  }
});

test("best scores retain flawless gold and reject impossible results", () => {
  assert.equal(E.validWinningScore("1-7", {won:4,lost:0}), true);
  assert.equal(E.validWinningScore("1-7", {won:4,lost:1}), true);
  assert.equal(E.validWinningScore("1-7", {won:4,lost:4}), false);
  assert.equal(E.validWinningScore("1-3", {won:4,lost:0}), false);
  assert.deepEqual(E.bestScore({won:4,lost:0},{won:4,lost:1}), {won:4,lost:0});
  assert.deepEqual(E.bestScore({won:4,lost:1},{won:4,lost:0}), {won:4,lost:0});
});
test("common totals are favoured without making big scores common for weak bots", () => {
  const distribution=E.scoringDistribution(42.5,1), probability=score=>distribution.find(row=>row.score===score)?.probability || 0;
  for(const [common,uncommon] of [[60,59],[45,44],[37,36],[26,27],[15,14],[11,10],[7,8]]) assert.ok(probability(common)>probability(uncommon)*5,`${common} should be favoured over ${uncommon}`);
  for(const score of E.BOT_EXCLUDED_SCORES) assert.equal(probability(score),0);
  for(const row of distribution) assert.ok(row.probability>0 && E.possibleScore(row.score));
  const random=seeded(391);let common=0,high=0;
  for(let i=0;i<100000;i++) {
    const visit=E.botVisit(501,0,E.LEVELS[0],random);
    common+=E.COMMON_SCORES.includes(visit.score);high+=visit.score>=140;
    assert.equal(visit.hits.reduce((sum,hit)=>sum+hit,0),visit.score);
    assert.equal(E.BOT_EXCLUDED_SCORES.includes(visit.score),false);
  }
  assert.ok(common>50000);assert.ok(high<100,"Billy must very rarely score 140+");
  const averages=Array.from({length:40},()=>E.simulate(E.LEVELS[0],1,random).average);
  assert.ok(Math.max(...averages)-Math.min(...averages)>10,"individual legs must vary rather than being forced to exactly 35");
});
test("bogey checkouts stay valid as human scoring totals when physically possible",()=>{
  for(const score of [159,162,165,168]) {
    assert.equal(E.possibleScore(score),true);
    assert.equal(E.checkoutPossible(score,3),false);
  }
  for(const score of [163,166,169,172,173,175,176,178,179]) assert.equal(E.possibleScore(score),false);
});
test("each bot finishes legal legs with the requested long-run profile", () => {
  for (const profile of E.LEVELS) {
    assert.equal(profile.targetAverage,profile.average+2.5);
    const stats = E.simulate(profile, 6000, seeded(200 + profile.level));
    assert.ok(Math.abs(stats.average - profile.targetAverage) < 1, `Level ${profile.level}: average ${stats.average}`);
    assert.ok(stats.firstNine >= profile.firstNine[0] && stats.firstNine <= profile.firstNine[1], `First nine ${stats.firstNine}`);
    assert.ok(stats.checkout >= profile.checkout[0] && stats.checkout <= profile.checkout[1]+3, `Checkout ${stats.checkout}`);
    const random = seeded(profile.level);
    for (let leg = 0; leg < 60; leg++) {
      let remaining = 501, thrown = 0;
      while (remaining && thrown < 600) {
        const visit = E.botVisit(remaining, thrown, profile, random);
        assert.equal(E.BOT_EXCLUDED_SCORES.includes(visit.score),false);
        assert.ok(visit.darts >= 1 && visit.darts <= 3);
        if (visit.bust) assert.equal(visit.remaining, remaining);
        else { assert.equal(E.validateVisit(remaining, visit.score, visit.darts), ""); assert.equal(remaining - visit.score, visit.remaining); }
        remaining = visit.remaining; thrown += visit.darts;
      }
      assert.equal(remaining, 0);
    }
  }
});
test("weak bots rarely hit ton checkouts or Bull finishes; strong bots are more capable",()=>{
  const rates=[];
  for(const level of [2,10]){
    const random=seeded(5100+level),profile=E.LEVELS[level-1];let tons=0,bulls=0;
    for(let i=0;i<30000;i++){
      const ton=E.botVisit(100,18,profile,random),bull=E.botVisit(50,18,profile,random);
      tons+=ton.remaining===0;bulls+=bull.remaining===0&&bull.hits.at(-1)===50;
      if(!ton.bust)assert.equal(E.validateVisit(100,ton.score,ton.darts),"");
      if(!bull.bust)assert.equal(E.validateVisit(50,bull.score,bull.darts),"");
    }
    rates.push({tons:tons/30000,bulls:bulls/30000});
  }
  assert.ok(rates[0].tons<0.07);assert.ok(rates[0].bulls<0.06);
  assert.ok(rates[1].tons>rates[0].tons*3);assert.ok(rates[1].bulls>rates[0].bulls*1.5);
});
test("Croft's whole-leg ton-plus and Bull finishes remain rare",()=>{
  const random=seeded(20261023);let tons=0,bulls=0;
  for(let i=0;i<12000;i++){
    let left=501,darts=0;
    while(left&&darts<600){const visit=E.botVisit(left,darts,E.LEVELS[1],random);left=visit.remaining;darts+=visit.darts;if(!left){tons+=visit.score>=100;bulls+=visit.hits.at(-1)===50;}}
    assert.equal(left,0);
  }
  assert.ok(tons/12000>0.001&&tons/12000<0.02);assert.ok(bulls/12000>0.001&&bulls/12000<0.02);
});
test("Venton's typical leg matches its label and 60-average legs are exceptional",()=>{
  const random=seeded(93281),averages=[];let totalDarts=0;
  for(let leg=0;leg<20000;leg++){
    let remaining=501,darts=0;
    while(remaining&&darts<600){const visit=E.botVisit(remaining,darts,E.LEVELS[2],random);remaining=visit.remaining;darts+=visit.darts;}
    totalDarts+=darts;averages.push(1503/darts);
  }
  averages.sort((a,b)=>a-b);
  assert.ok(averages[10000]>=44&&averages[10000]<=50,`Median ${averages[10000]}`);
  assert.ok(20000*1503/totalDarts>=44&&20000*1503/totalDarts<=48);
  assert.ok(averages.filter(value=>value>=60).length/20000<.07);
  assert.ok(averages.filter(value=>value>=55).length/20000<.15);
  assert.ok(averages.some(value=>value>55),"Strong legs remain possible, not hard-capped");
});
test("soft finish pacing uses the actual starting score, including 301",()=>{
  const counts=[];
  for(const start of [301,501]){const random=seeded(31415);let wins=0;for(let n=0;n<10000;n++)wins+=E.botVisit(40,18,E.LEVELS[2],random,start).remaining===0;counts.push(wins);}
  assert.ok(counts[0]>counts[1]*2,`${counts}`);
});

test("Ladder test results unlock one format at a time and stay separate from account progress", async () => {
  const previews = [];
  const g = await gameHarness(new Map(), {
    uid: "test-member", email: "nickhorne552@gmail.com", seedWins: ["1-1"],
    launcher: { open: url => previews.push(url) }
  });
  const result = (mode, outcome) => g.element("botLevels").listeners.click({
    target: { closest: selector => selector === "[data-test-result]" ?
      { dataset: { testLevel: "1", testMode: String(mode), testResult: outcome } } : null }
  });
  assert.equal(g.element("ladderTestControls").hidden, false);
  result(3, "win");
  assert.equal(previews.length, 0);
  result(1, "win");
  assert.match(previews[0], /format=1&ladderPreview=win/);
  assert.deepEqual(JSON.parse(g.stored.get("onm-monster-bot-test-member-test")), ["1-1"]);
  result(3, "close-win");
  assert.match(previews[1], /format=3&ladderPreview=close-win/);
  result(3, "loss");
  assert.deepEqual(JSON.parse(g.stored.get("onm-monster-bot-test-member-test")), ["1-1"]);
  g.click("undoLadderTestResult");
  assert.deepEqual(JSON.parse(g.stored.get("onm-monster-bot-test-member-test")), ["1-1", "1-3"]);
  assert.equal(g.stored.has("onm-monster-bot-test-member"), false);
  assert.deepEqual(g.writes, []);
});

test("first-time Ladder players see a welcome once and returning players skip it", async () => {
  const stored = new Map();
  const fresh = await gameHarness(stored, { uid: "new-player", email: "player@example.com" });
  assert.equal(fresh.element("ladderWelcomeDialog").open, true);
  assert.equal(fresh.element("ladderTestControls").hidden, true);
  fresh.click("closeLadderWelcome");
  fresh.element("ladderWelcomeDialog").listeners.close();
  const returning = await gameHarness(stored, { uid: "new-player" });
  assert.notEqual(returning.element("ladderWelcomeDialog").open, true);
  const experienced = await gameHarness(new Map(), { uid: "experienced", seedWins: ["1-1"] });
  assert.notEqual(experienced.element("ladderWelcomeDialog").open, true);
});

test("Tier Three previews after two Tier Two trophies and opens with Lloyd", async () => {
  const wins = [1,2,3,4,11,12,13,14].flatMap(id => E.MODES.map(mode => `${id}-${mode}`));
  const scores = Object.fromEntries(wins.map(key => [key, { won:E.legsNeeded(Number(key.split("-")[1])), lost:0 }]));
  const locked = await gameHarness(new Map(), { uid:"member", seedWins:wins.slice(0,25), seedScores:scores });
  locked.click("ladderTierThree");
  assert.equal(locked.element("ladderTierThree").hidden, true);
  assert.equal(locked.element("ladderTierTwo").hidden, false);
  const preview = await gameHarness(new Map(), {uid:"member", seedWins:wins.slice(0,30), seedScores:scores, initialSearch:"?tier=3"});
  assert.equal(preview.element("ladderTierThree").hidden, false);
  assert.match(preview.element("botLevels").innerHTML, /Earn 7 mastery trophies \(6\/7\)/);
  assert.match(preview.element("botLevels").innerHTML, /Tier 3 is locked/);
  assert.match(preview.element("botLevels").innerHTML, /\+2\.5 average vs Tier 2/);
  assert.match(preview.element("ladderCardsTitle").innerHTML, /\+5 average/);
  assert.doesNotMatch(preview.element("botLevels").innerHTML, /Lloyd Bot|bot-level-21|data-play-level/);
  const unlocked = await gameHarness(new Map(), { uid:"member", seedWins:wins.slice(0,35), seedScores:scores, initialSearch:"?tier=3" });
  assert.equal(unlocked.element("ladderTierThree")["aria-selected"], "true");
  assert.match(unlocked.element("botLevels").innerHTML,/lloyd-bot-cartoon\.webp/);
  assert.match(unlocked.element("botLevels").innerHTML,/40–45 average/);
  assert.deepEqual([1,2,3].map(tier=>E.LADDER_LEVELS.filter(bot=>E.tierOf(bot.level)===tier).length),[8,8,8]);
  assert.deepEqual(E.TIER3_LEVELS.map(bot => bot.name), ["Lloyd Bot", "Alex Bot", "Leo Bot", "Brad Bot", "Gary Bot", "Cod Bot", "Bailey Bot", "Filip Bot"]);
  assert.deepEqual(E.TIER3_LEVELS.map(bot=>bot.average),[40,45,50,55,60,65,70,75]);
  assert.deepEqual(E.TIER3_LEVELS.map(bot=>bot.targetAverage),[42.5,47.5,52.5,57.5,62.5,67.5,72.5,77.5]);
});

test("the tier summary shows eight strips with five individually coloured formats each", async () => {
  const wins = [1,2].flatMap(id => E.MODES.map(mode => `${id}-${mode}`));
  const scores = Object.fromEntries(wins.map(key => [key, {won:E.legsNeeded(Number(key.split("-")[1])),lost:key==="2-3"?1:0}]));
  const g = await gameHarness(new Map(), {uid:"member",seedWins:wins,seedScores:scores});
  const strips = g.element("ladderBotStrips").innerHTML;
  assert.equal((strips.match(/<li /g)||[]).length, 8);
  assert.equal((strips.match(/class="ladderFormatSegment /g)||[]).length, 40);
  assert.equal((strips.match(/class="ladderStripLock"/g)||[]).length, 5);
  assert.equal((strips.match(/class="ladderStripTrophy"/g)||[]).length, 1);
  assert.match(g.element("botLevels").innerHTML, /mysteryPreview[^>]*><img[^>]*><span>\?<\/span>/);
  assert.match(g.element("botLevels").innerHTML, /Mystery Bot <span class="mysteryTitleLock">/);
  for (const state of ["locked","unlocked","beaten","flawless"]) assert.match(strips, new RegExp(`class="ladderFormatSegment ${state}"`));
});

test("the personal leaderboard summary combines all tiers", async () => {
  const wins = [1, 11, 21].flatMap(id => E.MODES.map(mode => `${id}-${mode}`));
  const scores = Object.fromEntries(wins.map(key => [key, {won:E.legsNeeded(Number(key.split("-")[1])), lost:0}]));
  const g = await gameHarness(new Map(), {uid:"member", seedWins:wins, seedScores:scores});
  g.click("leaderboardTab");
  assert.equal(g.element("ladderTierTabs").hidden, true);
  assert.equal(g.element("playerSummaryBots").hidden, false);
  assert.match(g.element("playerSummaryBots").innerHTML, /summaryBotIcon.*aria-hidden="true">\d+\/24<\/span>/);
  assert.equal(g.element("ladderPlayerIdentity").hidden, false);
  assert.equal(g.element("playerSummaryCompletion").hidden, false);
  assert.equal(g.element("playerSummaryBar").max, 120);
  assert.equal(g.element("playerSummaryBar").value, 15);
  assert.equal(g.element("playerSummaryPercent").textContent, "13% all time");
  assert.match(g.element("playerSummaryBeaten").innerHTML, /✓<\/span><span aria-hidden="true">15\/120<\/span>/);
  assert.match(g.element("playerSummaryFlawless").innerHTML, /★<\/span><span aria-hidden="true">15<\/span>/);
  assert.match(g.element("playerSummaryTrophies").innerHTML, /platinumTrophy.*aria-hidden="true">3<\/span>/);
  g.click("ladderTab");
  assert.ok(g.element("playerSummaryBeaten").innerHTML.includes(">5/40<"));
});

test("a new trophy is celebrated once before other queued unlocks", async () => {
  const wins = E.MODES.map(mode => "1-" + mode);
  const scores = Object.fromEntries(wins.map(key => [key, { won:E.legsNeeded(Number(key.split("-")[1])), lost:0 }]));
  const storage = new Map([
    ["onm-monster-bot-member-unlocks", '["trophy:1",2]'],
    ["onm-intro-survival-v1-member","1"],
    ["onm-intro-tiers-v1-member","1"]
  ]);
  const g = await gameHarness(storage, {uid:"member", seedWins:wins, seedScores:scores});
  assert.equal(g.element("ladderUnlockedTitle").textContent, "Billy Bot trophy earned!");
  assert.match(g.element("ladderUnlockedKicker").innerHTML, /ladderTrophyHero/);
  g.click("closeLadderUnlocked");
  assert.equal(storage.get("onm-monster-bot-member-unlocks"), "[2]");
  assert.equal(g.element("ladderUnlockedTitle").textContent, "You've unlocked Croft Bot!");
});

test("a guest winner can claim the Billy trial once on the account return", async () => {
  const pending = "onm-monster-bot-billy-trial";
  const storage = new Map([[pending, "won"], [E.guestScoreKey, '{"1-3":{"won":2,"lost":1}}']]);
  const g = await gameHarness(storage, {uid:"member"});
  assert.equal(g.element("billyTrialWalkthrough").open, true);
  g.element("billyTrialLeaderboard").listeners.click({preventDefault(){}});
  assert.equal(g.element("billyTrialWalkthrough").open, false);
  assert.equal(g.location.hash, "#leaderboard");
  assert.match(g.element("playerSummaryBeaten").innerHTML, />2\/120<\/span>/);
  assert.equal(g.writes.length, 1);
  assert.equal(g.writes[0].path, "users/member");
  assert.equal(g.writes[0].data.monsterBotBestScores["1-1"].lost, 0);
  assert.equal(storage.has(pending), false);
});

test("first-time guests see the Ladder welcome and can play Billy from it", async () => {
  const storage = new Map();
  const g = await gameHarness(storage, null);
  assert.equal(g.element("ladderWelcomeDialog").open, true);
  assert.equal(g.element("closeLadderWelcome").textContent, "Play Billy Bot · BO1");
  g.click("closeLadderWelcome");
  assert.equal(g.location.href, "dart-scorer.html?mode=bot&level=1&format=1&guest=1");
  g.element("ladderWelcomeDialog").listeners.close();
  const retried = await gameHarness(storage, null);
  assert.notEqual(retried.element("ladderWelcomeDialog").open, true);
});

test("guest session progress unlocks BO3 while leaderboard data stays locked", async () => {
  const storage = new Map([[E.guestScoreKey, '{"1-1":{"won":1,"lost":0}}']]);
  const g = await gameHarness(storage, null, async () => assert.fail("Guests must not load rankings"));
  assert.match(g.element("botLevels").innerHTML, /Play Billy Bot · Best of 3/);
  assert.match(g.playButton(1,3), /format=3&guest=1/);
  g.click("leaderboardTab");
  assert.equal(g.element("lockedBotLeaderboard").hidden, false);
  assert.equal(g.element("botLeaderboardContent").hidden, true);
});

test("welcome uses the live nickname and the edited bot bio", async () => {
  const g = await gameHarness(new Map(), {uid:"member", profiles:[{publicName:"Billy",aliases:["Billiams"],nickname:"New nickname",bio:"Current bio"}]});
  assert.equal(g.element("welcomeBillyNickname").textContent, "“New nickname”");
  assert.match(g.element("welcomeBillyBio").textContent, /he was found in his bed/);
});

test("Monster info combines historical club totals and shows the first recorded appearance", async () => {
  const playerData = {
    KEYS: {played:["P"], checkouts:["CO"], one80s:["180"], bulls:["B"], tonPlus:["T"]},
    STAT_LEAGUES: [{sheetKey:"banks", seasons:["old","new"]}],
    SHEETS: {banks:{old:"old",new:"new"}, appearances:{old:"matches"}},
    fetchCSV: async source => ({
      old:[{Player:"Billiams",P:3,CO:4,"180":1,B:0,T:1}],
      new:[{Player:"Billy",P:2,CO:3,"180":0,B:1,T:0}],
      matches:[{Date:"2024-09-01",Player1:"Billiams"}]
    })[source],
    getStatFromRow: (row, [key]) => row[key],
    playerAppearsInRow: (row,name) => row.Player1===name,
    safeParseDate: value => new Date(value)
  };
  const g = await gameHarness(new Map(), {uid:"member",playerData,profiles:[{publicName:"Billy",aliases:["Billiams"],nickname:"Billie Arrows"}]});
  const markup = g.element("botLevels").innerHTML;
  assert.match(markup, /data-monster-info="1"/);
  assert.doesNotMatch(markup, /data-monster-info="2"/);
  g.element("botLevels").listeners.click({target:{closest:selector=>selector==="[data-monster-info]"?{dataset:{monsterInfo:"1"}}:null}});
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(g.element("monsterInfoDialog").open, true);
  assert.equal(g.element("monsterInfoAppearances").textContent, "5");
  assert.equal(g.element("monsterInfoCheckouts").textContent, "7");
  assert.equal(g.element("monsterInfoBulls").textContent, "1");
  assert.equal(g.element("monsterInfoRatio").textContent, "1.40");
  assert.equal(g.element("monsterInfoNickname").textContent, "“Billie Arrows”");
  assert.equal(g.element("monsterInfoJoined").textContent, "Joined September 2024");
});

test("guest ladder shows the Venton sign-in gate but counts only Billy and Croft", async () => {
  const wins = [...E.MODES.map(mode => `1-${mode}`), "2-1", "2-3"];
  const scores = Object.fromEntries(wins.map(key => [key, { won: E.legsNeeded(Number(key.split("-")[1])), lost: 0 }]));
  const guest = await gameHarness(new Map([[E.guestScoreKey, JSON.stringify(scores)]]), null);
  assert.match(guest.element("botLevels").innerHTML, /Venton Bot[\s\S]*Sign in to continue/);
  assert.doesNotMatch(guest.element("botLevels").innerHTML, /id="play-bot-3"/);
  assert.ok(guest.element("playerSummaryBots").innerHTML.includes(">2/8<"));
});

test("opening the leaderboard while sign-in restores never shows the guest prompt", async () => {
  let restore;
  const authPromise = new Promise(resolve => { restore = resolve; });
  const g = await gameHarness(new Map(), { initialHash: "#leaderboard", authPromise });
  assert.equal(g.element("lockedBotLeaderboard").hidden, true);
  assert.equal(g.element("leaderboardAccountCheck").hidden, false);
  assert.equal(g.element("botLeaderboardContent").hidden, true);
  restore({ uid: "member" });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(g.element("lockedBotLeaderboard").hidden, true);
  assert.equal(g.element("leaderboardAccountCheck").hidden, true);
  assert.equal(g.element("botLeaderboardContent").hidden, false);
  assert.equal(g.location.href, "");
});

test("a new tier celebrates the whole tier without an individual bot bio", async () => {
  const wins = [1,2,3].flatMap(level => E.MODES.map(mode => `${level}-${mode}`));
  const scores = Object.fromEntries(wins.map(key => [key, { won: E.legsNeeded(Number(key.split("-")[1])), lost: 0 }]));
  const storage = new Map([["onm-intro-survival-v1-member", "1"], ["onm-intro-tiers-v1-member", "1"]]);
  let finishDecode;
  const decodeAvatar = () => new Promise(resolve => { finishDecode = resolve; });
  const g = await gameHarness(storage, {uid:"member", seedWins:wins, seedScores:scores, decodeAvatar});
  assert.equal(g.element("ladderUnlockedTitle").textContent, "You've unlocked Tier 2 Ladder!");
  assert.match(g.element("ladderTierUnlockBadge").innerHTML, /8 new Monsters/);
  assert.match(g.element("ladderUnlockedDetail").textContent, /40 formats.*\+2\.5 average/);
  assert.equal(g.element("ladderUnlockedAvatar").hidden, true);
  assert.equal(g.element("unlockMonsterNickname").hidden, true);
  assert.equal(g.element("unlockMonsterBio").hidden, true);
  g.click("closeLadderUnlocked");
  assert.equal(g.element("ladderTierTwo")["aria-selected"], "true");
  assert.equal(g.element("ladderUnlockedDialog").open, true);
  assert.equal(g.element("ladderUnlockedTitle").textContent, "You've unlocked George Bot!");
  assert.equal(g.element("ladderUnlockedAvatar").hidden, true);
  assert.match(g.element("ladderUnlockedAvatar").src, /george-bot/);
  finishDecode();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(g.element("ladderUnlockedAvatar").hidden, false);
  assert.match(g.element("unlockMonsterNickname").textContent, /^Nickname:/);
  assert.match(g.element("unlockMonsterBio").textContent, /^Bio:/);
  assert.equal(storage.get("onm-tier2-announced-member"), "1");
  g.click("closeLadderUnlocked");
  assert.equal(g.element("ladderUnlockedDialog").open, false);
});
