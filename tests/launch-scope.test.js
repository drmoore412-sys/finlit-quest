// Launch scope (owner decision 2026-12-03): the first release offers the main word game and Currency Rush only, on the
// website and in the iOS app. Learning Academy, My Progress and the Learning Quests tab are hidden and unreachable; their
// code, content and saves stay in place behind FQ_LEARNING_OPEN in app.js.
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const ROOT=path.join(__dirname,"..");
const read=f=>fs.readFileSync(path.join(ROOT,f),"utf8");
const app=read("app.js");
const HIDDEN=["#welcomeLearningAcademy","#welcomeMyProgress","#journeyTabLearning"];

test("the switch is off for launch and declared before anything can use it",()=>{
  const decl=app.indexOf("const FQ_LEARNING_OPEN=false;");
  assert.ok(decl>0,"FQ_LEARNING_OPEN=false");
  assert.ok(decl<app.indexOf("function showJourneySection"),"declared before the navigation functions");
  assert.equal((app.match(/const FQ_LEARNING_OPEN=/g)||[]).length,1);
});

// Run the real showJourneySection / showDashboard with stubbed screens and record where they lead.
function route(open){
  const calls=[];
  const ctx={FQ_LEARNING_OPEN:open,showWelcome:()=>calls.push("welcome"),hideAllScreens:()=>calls.push("hide"),renderWorldJourneyMap:m=>calls.push("map:"+m),
    renderDailyReward(){},updateDashboard:()=>calls.push("dashboard"),fqSession:{set(){}},window:{scrollTo(){},FinLitMusic:null},
    $:()=>({classList:{add(){},remove(){}}})};
  vm.createContext(ctx);
  const grab=name=>{const m=app.match(new RegExp(`function ${name}\\([^)]*\\)\\{.*\\}`));assert.ok(m,name);return m[0]};
  vm.runInContext(grab("showJourneySection")+"\n"+grab("showDashboard"),ctx);
  const out={};
  for(const [key,fn] of [["learning",()=>ctx.showJourneySection("learning")],["games",()=>ctx.showJourneySection("games")],["quest",()=>ctx.showJourneySection("quest")],["progress",()=>ctx.showDashboard()]]){calls.length=0;fn();out[key]=[...calls]}
  return out;
}

test("Learning Quests and My Progress lead to the welcome page; Bonus Games and Word Quests still open",()=>{
  const r=route(false);
  assert.deepEqual(r.learning,["welcome"]);
  assert.deepEqual(r.progress,["welcome"]);
  assert.deepEqual(r.games,["hide","map:games"]);
  assert.deepEqual(r.quest,["hide","map:quest"]);
});

test("turning the switch back on restores both screens unchanged",()=>{
  const r=route(true);
  assert.deepEqual(r.learning,["hide","map:learning"]);
  assert.deepEqual(r.progress,["hide","dashboard"]);
});

test("the two welcome cards and the Learning Quests tab are hidden, and CSS cannot override it",()=>{
  assert.ok(app.includes(`[${HIDDEN.map(s=>JSON.stringify(s)).join(",")}].forEach(selector=>{const el=$(selector);if(el)el.hidden=!FQ_LEARNING_OPEN});`));
  const css=read("mobile-polish.css");
  assert.ok(css.includes(HIDDEN.map(s=>s+"[hidden]").join(",")+"{display:none!important}"));
  const html=read("index.html");
  ["welcomeStartButton","welcomeExploreWorlds","welcomePlayChallenges","journeyTabQuest","journeyTabGames","journeyCurrencyRush"].forEach(id=>assert.ok(html.includes(`id="${id}"`),`${id} still offered`));
  ["app.js","mobile-polish.css","index.html"].forEach(f=>assert.equal(read(`ios/App/App/public/${f}`),read(f),`${f} synced to iOS`));
});
