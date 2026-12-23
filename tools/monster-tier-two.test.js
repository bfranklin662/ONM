const test=require("node:test"),assert=require("node:assert/strict"),E=require("../scripts/monster-bot-engine"),{buildLeaderboard,buildCompletions}=require("../functions/bot-completions");
test("tier and trophy summary controls are present in the real page markup",()=>{
  const fs=require("node:fs"),html=fs.readFileSync(require.resolve("../monster-bot.html"),"utf8");
  for(const id of ["ladderTierTabs","ladderTierOne","ladderTierTwo","playerSummaryTrophies","playerSummaryBar"])assert.equal((html.match(new RegExp(`id="${id}"`,"g"))||[]).length,1);
  assert.match(html,/<progress id="playerSummaryBar" max="96"/);
  const survival=fs.readFileSync(require.resolve("../monster-survival.html"),"utf8");assert.doesNotMatch(survival,/🏆|Claim trophy|Trophy earned/);assert.match(survival,/Survival complete!/);
});
function seed(levels){const wins=new Set(),scores={};for(const level of levels)for(const mode of E.MODES){const key=`${level}-${mode}`;wins.add(key);scores[key]={won:E.legsNeeded(mode),lost:0};}return{wins,scores};}
test("Tier 2 has ten distinct opponents, preserved Tier 1 IDs and requested averages",()=>{
  assert.equal(E.LEVELS.length,10);assert.equal(E.ALL_LEVELS.length,28);
  assert.deepEqual(E.TIER2_LEVELS.map(p=>p.name),["George Bot","Paddy Bot","Phil Bot","Scottsman Bot","Bobby Bot","Russ Bot","Piesse Bot","Seb Bot","Gary Bot","Cod Bot"]);
  assert.deepEqual(E.TIER2_LEVELS.map(p=>p.average),[37.5,42.5,47.5,52.5,57.5,62.5,67.5,72.5,77.5,82.5]);
  assert.equal(E.validWinningScore("11-1",{won:1,lost:0}),true);assert.equal(E.validWinningScore("21-1",{won:1,lost:0}),true);
});
test("Tier entry and leaderboard unlocks use only mastery trophy totals", () => {
  for (const [levels, expectedTier] of [
    [[1,2],1],
    [[1,2,3],2],
    [[1,2,3,4,5,11],2],
    [[1,2,3,4,5,11,12],3],
    [[1,2,3,4,5,6,7],3]
  ]) {
    const {wins,scores}=seed(levels);
    assert.equal(E.tier2EntryUnlocked(wins,scores), expectedTier >= 2);
    assert.equal(E.tierEntryUnlocked(3,wins,scores), expectedTier === 3);
    const [row]=buildLeaderboard([{id:"member",monsterBotWins:[...wins],monsterBotBestScores:scores}],new Map());
    assert.equal(row.level,E.highestUnlocked(wins,scores,expectedTier));
  }
});
test("Tier 2 repeats the original progression pattern using only its own modes and stars",()=>{
  const {wins,scores}=seed([1,2,3,4,5]);
  for(const mode of [1,3]){wins.add(`11-${mode}`);scores[`11-${mode}`]={won:E.legsNeeded(mode),lost:0};}
  assert.equal(E.isUnlocked(12,wins,scores,7),true);assert.equal(E.isUnlocked(13,wins,scores,7),false);
  for(const mode of E.MODES){wins.add(`11-${mode}`);scores[`11-${mode}`]={won:E.legsNeeded(mode),lost:0};}
  for(const mode of [1,3]){wins.add(`12-${mode}`);scores[`12-${mode}`]={won:E.legsNeeded(mode),lost:1};}
  assert.equal(E.isUnlocked(13,wins,scores,7),true);assert.equal(E.isUnlocked(14,wins,scores,7),false);
  const weak={...scores,"11-3":{won:2,lost:1}};assert.equal(E.isUnlocked(13,wins,weak,7),false);
  assert.equal(E.trophies(wins,scores),6);assert.equal(E.trophies(wins,scores,1),5);assert.equal(E.trophies(wins,scores,2),1);
});
test("public rankings and client progression agree across both tiers, including trophies",()=>{
  for(let through=0;through<=20;through++){
    const {wins,scores}=seed(Array.from({length:through},(_,i)=>i+1));
    for(const survivalBest of [0,6,7,10]){
      const [row]=buildLeaderboard([{id:"member",firstName:"Alex",monsterBotStarted:true,monsterBotWins:[...wins],monsterBotBestScores:scores,monsterSurvivalBest:survivalBest}],new Map());
      const tier=[3,2,1].find(tier=>E.tierEntryUnlocked(tier,wins,scores));
      assert.equal(row.level,E.highestUnlocked(wins,scores,tier,survivalBest));assert.equal(row.trophies,E.trophies(wins,scores));assert.equal(row.completed,wins.size);
    }
  }
  const groups=buildCompletions([{id:"member",firstName:"Alex",monsterBotWins:["11-1"],monsterBotBestScores:{"11-1":{won:1,lost:0}}}],new Map());assert.equal(groups["11-1"].length,1);assert.equal(groups["1-1"].length,0);
});
test("Tier 2 bot scoring stays close to each advertised midpoint over many legs",()=>{
  for(const profile of E.TIER2_LEVELS){let value=123;const random=()=>((value=Math.imul(value,1664525)+1013904223>>>0)/4294967296);const result=E.simulate(profile,1500,random);assert.ok(Math.abs(result.average-profile.targetAverage)<2,`${profile.name}: ${result.average}`);}
});
