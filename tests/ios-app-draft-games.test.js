// Owner decision (2026-12-03): the iOS App Store build shows only finished games. The three educational-draft Bonus
// Arcade games stay on the website, are hidden in the app, and are not bundled into it.
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const ROOT=path.join(__dirname,"..");
const read=f=>fs.readFileSync(path.join(ROOT,f),"utf8");
const DRAFTS=["journeyFinancialCityLink","journeyCityMapLink","journeyDefiTowerLink"];

// Run the real src/mobile-polish.js against a minimal fake page and report whether it marked the page as the app.
function marksAsApp({capacitor,protocol}){
  const classes=new Set();
  const doc={documentElement:{classList:{add:c=>classes.add(c)}},querySelector:()=>null,querySelectorAll:()=>[],addEventListener(){},readyState:"loading"};
  const root={document:doc,location:{protocol},matchMedia:()=>({matches:false}),addEventListener(){},setTimeout,clearTimeout};
  if(capacitor)root.Capacitor={};
  root.window=root;
  try{vm.runInNewContext(read("src/mobile-polish.js"),Object.assign(root,{globalThis:root,self:root}))}catch(_){/* later DOM wiring may need more of a page; the flag is set first */}
  return classes.has("fq-native-app");
}

test("the page is marked as the app only inside the iOS app",()=>{
  assert.equal(marksAsApp({capacitor:true,protocol:"capacitor:"}),true,"iOS app");
  assert.equal(marksAsApp({capacitor:false,protocol:"capacitor:"}),true,"capacitor scheme alone");
  assert.equal(marksAsApp({capacitor:false,protocol:"https:"}),false,"website");
  assert.equal(marksAsApp({capacitor:false,protocol:"http:"}),false,"local preview");
});

test("only the three draft cards are hidden, and only in the app",()=>{
  const css=read("mobile-polish.css");
  const rule=css.match(/([^\n{}]*\.fq-native-app[^{]*)\{display:none!important\}/);
  assert.ok(rule,"hide rule present");
  assert.deepEqual(rule[1].split(",").map(s=>s.trim()),DRAFTS.map(id=>`.fq-native-app #${id}`));
  assert.ok(!/(^|[^-])#journeyCurrencyRush\b[^{]*\{display:none/.test(css),"Currency Rush stays visible");
});

test("the website still offers all four Bonus Arcade games",()=>{
  const html=read("index.html");
  ["journeyCurrencyRush",...DRAFTS].forEach(id=>assert.ok(html.includes(`id="${id}"`),id));
  ["financial-city.html","defi-tower.js","defi-tower.css"].forEach(f=>assert.ok(fs.existsSync(path.join(ROOT,f)),f));
});

test("the iOS bundle has the change and none of the draft files",()=>{
  ["src/mobile-polish.js","mobile-polish.css","index.html"].forEach(f=>assert.equal(read(`ios/App/App/public/${f}`),read(f),`${f} synced`));
  ["financial-city.html","defi-tower.js","defi-tower.css","assets/financial-city","assets/defi-tower"].forEach(f=>
    assert.ok(!fs.existsSync(path.join(ROOT,"ios/App/App/public",f)),`${f} not bundled`));
});
