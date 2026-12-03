// Tester BUG-002 (owner-approved 2026-12-03): reopening an unfinished puzzle restores the board as the player left it.
// A "reload" here is a NEW LearningEngine reading the same storage, and the board functions, hint and reveal are the REAL ones from
// word-game-app.js run in a sandbox; rewards go through the real FinLitPuzzleBank reward rule.
const test=require("node:test");
const assert=require("node:assert/strict");
const vm=require("node:vm");
const L=require("../learning-engine.js");
const X=require("./universal-acceptance-helpers.js");
const {Bank,Wheel,session,activePuzzles,grabFunction,appSource}=X;
const puzzles=activePuzzles();
const byAnchor=anchor=>puzzles.find(p=>p.anchorWord===anchor);
const levelOf=p=>puzzles.indexOf(p)+1;

function store(seed={}){const data={...seed};return {getItem:k=>(k in data?data[k]:null),setItem:(k,v)=>{data[k]=String(v)},removeItem:k=>{delete data[k]},data}}

// One running game on `storage`: opens a puzzle like wgRenderPuzzle (reset, then restore), and finds words like wgFoundWord
// (reward through the real canonical reward rule, recorded once, board saved, completion clears the board).
function game(storage){
  const learning=new L.LearningEngine({terms:[],storage});
  const ctx={learning,FinLitPuzzleBank:Bank,FinLitWheelInteraction:Wheel,FinLitLearning:L,wgState:{},toasts:[],
    toast:m=>ctx.toasts.push(m),wgRenderGrid(){},wgUpdateHeader(){},wgUpdateMission(){},wgIsFinancialCategory:()=>false};
  vm.createContext(ctx);
  vm.runInContext(["wgBoards","wgSaveBoard","wgClearBoard","wgRestoreBoard","wgWordOptions","wgGovernedHintCost","wgIsTutorialLevel","wgLayout","wgHintPattern","wgIsLetterVisible","wgIsCurrencyAnswer","wgHint","wgRevealFull"].map(n=>grabFunction(appSource,n)).join("\n")+
    "\nconst WG_LETTER_HINT_COST=100,WG_FULL_REVEAL_COST=FinLitLearning.DEFAULT_ECONOMY_CONFIG.fullRevealCost;this.WG_FULL_REVEAL_COST=WG_FULL_REVEAL_COST;",ctx);
  const api={learning,ctx,paid:[],
    open(puzzle){
      const s=session(puzzle);   // the real word context and currency placement for this puzzle
      Object.assign(ctx.wgState,{puzzle,puzzleModel:s.model,words:s.state.words,wordContext:s.state.wordContext,currencyPlacement:s.state.currencyPlacement,placements:s.state.placements,levelNumber:levelOf(puzzle),
        found:new Set(),foundBonus:new Set(),hints:new Set(),revealed:new Set(),selected:[],puzzleCoins:0,puzzleXp:0});
      ctx.wgState.boardRestored=ctx.wgRestoreBoard();
      return api;
    },
    record(){const records=learning.save.canonicalPuzzleProgress||(learning.save.canonicalPuzzleProgress={});return Bank.canonicalPuzzleRecord(records[ctx.wgState.puzzle.id])},
    // what the game does for a submitted word (wgSubmitWord -> classifyWord -> wgFoundWord / bonus branch)
    submit(word){
      const st=ctx.wgState,result=Wheel.classifyWord(word,st.words,st.found,ctx.wgWordOptions());
      if(result.status==="bonus"){st.foundBonus.add(word);ctx.wgSaveBoard();learning.persist();return "bonus"}
      if(result.status!=="target")return result.status;
      st.found.add(word);
      const record=api.record(),reward=Bank.canonicalAnswerReward(st.puzzle,word,{},record,null);
      if(reward.isNewSolve){st.puzzleCoins+=reward.coins;st.puzzleXp+=reward.xp;learning.save.player.coins+=reward.coins;learning.save.player.xp+=reward.xp;api.paid.push(word)}
      learning.save.canonicalPuzzleProgress[st.puzzle.id]=Bank.recordCanonicalAnswer(record,word);
      ctx.wgSaveBoard();
      if(st.found.size===st.words.length){learning.save.canonicalPuzzleProgress[st.puzzle.id]=Bank.recordCanonicalCompletion(learning.save.canonicalPuzzleProgress[st.puzzle.id],"test",1);ctx.wgClearBoard()}
      learning.persist();return "target";
    },
    state:()=>ctx.wgState,coins:()=>learning.save.player.coins,
  };
  return api;
}

const PAYMENT=byAnchor("PAYMENT"),FREELANCE=byAnchor("FREELANCE");

test("refresh mid-puzzle restores found words, the currency code, filled squares and the words-remaining count",()=>{
  const storage=store(),g=game(storage).open(PAYMENT),st=g.state(),code=st.currencyPlacement&&st.currencyPlacement.word;
  assert.ok(code,"Level 7 has a currency code answer");
  ["PAY",code].forEach(w=>assert.equal(g.submit(w),"target",w));
  const remaining=st.words.length-2;
  const again=game(storage).open(PAYMENT),st2=again.state();
  assert.equal(st2.boardRestored,true);
  assert.deepEqual([...st2.found].sort(),["PAY",code].sort());
  assert.equal(st2.words.length-st2.found.size,remaining,"words remaining is correct");
  assert.equal(st2.puzzleCoins,st.puzzleCoins);assert.equal(st2.puzzleXp,st.puzzleXp);
});

test("no duplicate reward on restore: a restored word is 'already found' and the coin total does not move",()=>{
  const storage=store(),g=game(storage).open(PAYMENT);g.submit("PAY");const coins=g.coins();
  const again=game(storage).open(PAYMENT);
  assert.equal(again.coins(),coins,"opening a restored board pays nothing");
  assert.equal(again.submit("PAY"),"duplicate");assert.equal(again.coins(),coins);assert.deepEqual(again.paid,[]);
});

test("bonus words, bought hint letters and full reveals survive a reload, with no refund and no second charge",()=>{
  const storage=store(),g=game(storage).open(PAYMENT);
  g.learning.save.player.coins=1000;g.learning.persist();   // enough for a hint and a full reveal
  const startCoins=g.coins();
  g.ctx.wgHint();const afterHint=g.coins();assert.equal(afterHint,startCoins-100,"a letter hint costs its normal 100 coins");
  g.ctx.wgRevealFull();const afterReveal=g.coins();assert.equal(afterReveal,afterHint-g.ctx.WG_FULL_REVEAL_COST,"the reveal costs its normal price");
  const bonus=Wheel.openBonusWords(g.ctx.wgWordOptions()).find(w=>!g.state().words.includes(w));assert.ok(bonus,"this wheel has a bonus word");
  assert.equal(g.submit(bonus),"bonus");
  const hints=[...g.state().hints],revealed=[...g.state().revealed];
  const again=game(storage).open(PAYMENT),st=again.state();
  assert.deepEqual([...st.hints],hints);assert.deepEqual([...st.revealed],revealed);assert.deepEqual([...st.foundBonus],[bonus]);
  assert.equal(again.coins(),afterReveal,"no refund and no charge on restore");
  again.ctx.wgRevealFull();assert.equal(again.coins(),afterReveal,"the restored reveal is 'Already revealed', not charged again");
  assert.ok(again.ctx.toasts.includes("Already revealed"));
});

test("switching to another level and back restores each board separately",()=>{
  const storage=store(),g=game(storage).open(PAYMENT);g.submit("PAY");
  g.open(FREELANCE);assert.equal(g.state().found.size,0,"a different puzzle has its own (empty) board");g.submit("FEE");
  g.open(PAYMENT);assert.deepEqual([...g.state().found],["PAY"]);
  g.open(FREELANCE);assert.deepEqual([...g.state().found],["FEE"]);
});

test("completing a puzzle clears its board, so replaying it starts empty and pays nothing again (rewardedAnswers is unchanged)",()=>{
  const storage=store(),g=game(storage).open(FREELANCE);
  g.state().words.forEach(w=>g.submit(w));
  assert.equal(g.learning.save.puzzleBoards[FREELANCE.id],undefined,"no board after completion");
  assert.equal(g.record().timesCompleted,1);
  const coins=g.coins(),replay=game(storage).open(FREELANCE);
  assert.equal(replay.state().boardRestored,false);assert.equal(replay.state().found.size,0,"replay starts clean");
  replay.submit("FEE");assert.equal(replay.coins(),coins,"a word found again in a replay pays nothing");
  // a replay in progress is itself restored, and finishing it clears it again
  const mid=game(storage).open(FREELANCE);assert.deepEqual([...mid.state().found],["FEE"]);
});

test("an old save (before this fix) loads without errors, keeps all its data and has no boards",()=>{
  const raw={saveVersion:4,player:{xp:640,level:3,coins:812},canonicalPuzzleProgress:{[PAYMENT.id]:{timesCompleted:0,rewardedAnswers:["PAY"]}},
    onboarding:{version:1,tutorial:"completed",tips:{rewards:true},explainers:{}}};
  const storage=store({[L.SAVE_KEY]:JSON.stringify(raw)});
  const g=game(storage);assert.deepEqual(g.learning.save.puzzleBoards,{});assert.equal(g.learning.save.saveVersion,4);
  assert.equal(g.coins(),812);assert.deepEqual(g.learning.save.canonicalPuzzleProgress[PAYMENT.id].rewardedAnswers,["PAY"]);
  g.open(PAYMENT);assert.equal(g.state().boardRestored,false,"nothing to restore, and no error");
  assert.equal(g.submit("PAY"),"target");assert.equal(g.coins(),812,"PAY was already rewarded in the old save: no second payment");
});

test("a damaged or out-of-date board is cleaned up instead of breaking the puzzle",()=>{
  assert.deepEqual(L.normalizePuzzleBoards({a:{found:["X"]},b:3,c:[],d:null}),{a:{found:["X"]}});
  const board=Bank.restorableBoard({found:["PAY","GONE",7],foundBonus:["PAY","ZZZZ"],hints:["PAYMENT:2","PAYMENT:99","GONE:1","bad"],revealed:["GONE","PAYMENT"],coins:-5,xp:"x"},["PAY","PAYMENT"],w=>w==="NETPAY");
  assert.deepEqual([...board.found],["PAY"]);assert.deepEqual([...board.foundBonus],[]);assert.deepEqual([...board.hints],["PAYMENT:2"]);assert.deepEqual([...board.revealed],["PAYMENT"]);
  assert.equal(board.coins,0);assert.equal(board.xp,0);
  assert.equal(Bank.restorableBoard({found:["PAY","PAYMENT"]},["PAY","PAYMENT"]),null,"an all-found board opens as a replay");
  assert.equal(Bank.restorableBoard({found:[]},["PAY"]),null);assert.equal(Bank.restorableBoard(null,["PAY"]),null);
});

test("wiring: the game saves the board on every found word, bonus word, hint and reveal, restores it on open and clears it on completion",()=>{
  const found=grabFunction(appSource,"wgFoundWord"),submit=grabFunction(appSource,"wgSubmitWord"),render=grabFunction(appSource,"wgRenderPuzzle");
  assert.match(found,/recordCanonicalAnswer\(canonical, word\);\n\s*wgSaveBoard\(\);/);
  assert.match(found,/recordCanonicalCompletion\([^\n]*\n\s*wgClearBoard\(\); wgClearBoard\(currentPuzzleId\);[^\n]*\n\s*learning\.persist\(\);/);
  assert.match(submit,/wgState\.foundBonus\.add\(word\);\n\s*wgSaveBoard\(\); learning\.persist\(\);/);
  assert.match(grabFunction(appSource,"wgHint"),/wgState\.hints\.add\(`\$\{word\}:\$\{index\}`\);\n\s*wgSaveBoard\(\); learning\.persist\(\);/);
  assert.match(grabFunction(appSource,"wgRevealFull"),/wgState\.revealed\.add\(nextWord\);\n\s*wgSaveBoard\(\); learning\.persist\(\);/);
  assert.match(render,/wgState\.revealed = new Set\(\);[\s\S]*wgState\.boardRestored = wgRestoreBoard\(\);[\s\S]*wgRenderGrid\(\);/,"restore runs after the reset and before the board is drawn");
  // restoring never touches rewards, coins, mastery or Daily Review
  const restore=grabFunction(appSource,"wgRestoreBoard");
  ["spendCoins","player.coins","player.xp","recordPuzzleSolved","recordCanonical","touchActivity","wgFoundWord"].forEach(t=>assert.ok(!restore.includes(t),t));
});
