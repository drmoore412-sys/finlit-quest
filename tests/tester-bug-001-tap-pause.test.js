// Tester BUG-001 (owner-approved Option A, 2026-12-03): a tapped selection must reveal nothing about whether a longer answer exists.
// These tests run the REAL wgScheduleTapEvaluation / wgCancelTapEvaluation / wgUpdateSelection from word-game-app.js in a sandbox with
// a fake clock and a fake readout, for every required answer of all 61 released puzzles.
const test=require("node:test");
const assert=require("node:assert/strict");
const vm=require("node:vm");
const X=require("./universal-acceptance-helpers.js");
const {Wheel,session,activePuzzles,grabFunction,appSource}=X;
const puzzles=activePuzzles();

function fakeElement(){const el={textContent:"",className:"",disabled:false,attrs:{},classList:{toggle(){},add(){},remove(){}},setAttribute(k,v){el.attrs[k]=v}};return el}
// A sandboxed wheel for one puzzle: the real selection/readout/pause functions, a manual clock, and a log of submitted words.
function wheel(puzzle){
  const s=session(puzzle),clock={now:0,timers:new Map(),next:1},submitted=[],els={};
  const ctx={
    FinLitWheelInteraction:Wheel,wgState:{selected:[],words:s.state.words,found:s.state.found,foundBonus:s.state.foundBonus,wheelTiles:[]},
    wgPointerDown:false,wgGeo:null,wgPointerPoint:null,wgFeedbackTimer:null,
    $:sel=>els[sel]||(els[sel]=fakeElement()),$$:()=>[],wgMeasureWheel:()=>({svgRect:{left:0,top:0,width:1,height:1},targets:[]}),
    setTimeout:(fn,ms)=>{const id=clock.next++;clock.timers.set(id,{at:clock.now+ms,fn,ms});return id},clearTimeout:id=>clock.timers.delete(id),
  };
  ctx.wgSelectedWord=()=>Wheel.wordFor(ctx.wgState.selected,ctx.wgState.wheelTiles);
  ctx.wgSubmitWord=()=>{submitted.push({word:ctx.wgSelectedWord(),at:clock.now});ctx.wgState.selected=[]};
  vm.createContext(ctx);
  vm.runInContext("var wgTapTimer=null;\n"+["wgCancelTapEvaluation","wgScheduleTapEvaluation","wgUpdateSelection"].map(n=>grabFunction(appSource,n)).join("\n"),ctx);
  const api={
    // tap a word letter by letter, `gap` ms apart, exactly as the click/pointer paths do (update the readout, then restart the pause)
    tap(word,gap=200,{startAt=clock.now}={}){
      clock.now=startAt;const readouts=[];
      [...word].forEach((letter,i)=>{
        if(i)api.advance(gap);
        const id=`t${ctx.wgState.selected.length}`;ctx.wgState.wheelTiles.push({id,letter});ctx.wgState.selected.push(id);
        ctx.wgUpdateSelection();ctx.wgScheduleTapEvaluation();
        readouts.push({text:els["#wgWordReadout"].textContent,className:els["#wgWordReadout"].className});
      });
      return readouts;
    },
    advance(ms){const until=clock.now+ms;for(;;){const due=[...clock.timers.entries()].filter(([,t])=>t.at<=until).sort((a,b)=>a[1].at-b[1].at)[0];if(!due)break;clock.timers.delete(due[0]);clock.now=due[1].at;due[1].fn()}clock.now=until},
    pending:()=>[...clock.timers.values()].map(t=>t.ms),submitted,reset(){ctx.wgState.selected=[];ctx.wgState.wheelTiles=[];submitted.length=0;clock.timers.clear()},ctx,clock,
  };
  return api;
}

test("the readout and the pause are identical for every tapped answer, with or without a longer answer (all 61 puzzles)",()=>{
  const delay=Wheel.TAP_EVALUATION_DELAY_MS;let prefixWordsSeen=0;
  puzzles.forEach(p=>{
    const w=wheel(p),words=w.ctx.wgState.words;
    words.forEach(word=>{
      prefixWordsSeen+=words.filter(other=>other!==word&&other.startsWith(word)).length;
      w.reset();const readouts=w.tap(word,150,{startAt:0});
      readouts.forEach((r,i)=>{assert.equal(r.text,word.slice(0,i+1),`${p.anchorWord}/${word}: the readout shows only the letters`);assert.equal(r.className,"wg-word-readout building")});
      assert.deepEqual(w.pending(),[delay],`${p.anchorWord}/${word}: one pending check of exactly ${delay} ms`);
      const lastTap=w.clock.now;w.advance(delay-1);assert.equal(w.submitted.length,0,"nothing happens before the pause ends");
      w.advance(1);assert.deepEqual(w.submitted,[{word,at:lastTap+delay}],`${p.anchorWord}/${word}: checked exactly ${delay} ms after the last tap`);
    });
  });
  assert.equal(prefixWordsSeen,19,"the 19 prefix pairs reported in Step 0 were all exercised");
});

test("a non-word gets the same pause, and a 1-2 letter selection is never checked automatically",()=>{
  const w=wheel(puzzles[0]);
  w.tap("QZX",100,{startAt:0});w.advance(Wheel.TAP_EVALUATION_DELAY_MS);assert.deepEqual(w.submitted.map(s=>s.word),["QZX"]);
  w.reset();w.tap("FR",100,{startAt:0});assert.deepEqual(w.pending(),[]);w.advance(10000);assert.equal(w.submitted.length,0);
});

test("PAY can still be extended to PAYMENT within the pause (Level 7): each letter restarts it, and only PAYMENT is checked",()=>{
  const p=puzzles.find(x=>x.anchorWord==="PAYMENT"),w=wheel(p);
  w.tap("PAY",200,{startAt:0});w.advance(Wheel.TAP_EVALUATION_DELAY_MS-50);assert.equal(w.submitted.length,0);
  ["M","E","N","T"].forEach(letter=>{const id=`t${w.ctx.wgState.selected.length}`;w.ctx.wgState.wheelTiles.push({id,letter});w.ctx.wgState.selected.push(id);w.ctx.wgUpdateSelection();w.ctx.wgScheduleTapEvaluation();w.advance(300)});
  assert.equal(w.submitted.length,0,"still building");w.advance(Wheel.TAP_EVALUATION_DELAY_MS);
  assert.deepEqual(w.submitted.map(s=>s.word),["PAYMENT"]);
});

test("manual submit still works straight away: Submit button, Enter, Space or a retap of the last letter",()=>{
  assert.match(appSource,/\$\("#wgSubmitSelection"\)\.onclick = \(\) => \{ if \(wgState\.selected\.length\) wgSubmitWord\(\); \};/);
  assert.match(appSource,/if \(event\.key === "Enter" && wgState\.selected\.length\) \{ event\.preventDefault\(\); wgSubmitWord\(\); return; \}/);
  assert.match(appSource,/event\.key === " " && wgState\.selected\.at\(-1\) === button\.dataset\.tileId && FinLitWheelInteraction\.shouldEvaluateTap\(wgSelectedWord\(\)\)\) \{ event\.preventDefault\(\); wgSubmitWord\(\);/);
  assert.match(appSource,/else if \(retappedLast && !touchedLetters && FinLitWheelInteraction\.shouldEvaluateTap\(wgSelectedWord\(\)\)\) wgSubmitWord\(\);/);
  // the swipe path is unchanged: a drag of two or more letters submits on release
  assert.match(appSource,/const shouldSubmit = wgState\.selected\.length > 1 && wgGestureLetters > 1/);
  // a new press cancels the pending check; clearing or submitting the selection cancels it too
  assert.match(appSource,/function wgBeginPointer\(e\) \{\n[^\n]*\n\s*wgCancelTapEvaluation\(\);/);
  assert.match(appSource,/function wgClearSelection\(\{preserveReadout = false\} = \{\}\) \{\n\s*wgCancelTapEvaluation\(\);/);
});

test("nothing in the tap or readout code consults the puzzle's answers, and the old hint and its style are gone",()=>{
  ["wgScheduleTapEvaluation","wgUpdateSelection"].forEach(name=>{const fn=grabFunction(appSource,name);["wgState.words","wgState.found","wgWordOptions","isDeferredTarget","canSubmitTapWord","shouldSubmitOnRetap"].forEach(t=>assert.ok(!fn.includes(t),`${name} uses ${t}`))});
  assert.ok(!appSource.includes("tap the last letter again"));
  assert.ok(!require("node:fs").readFileSync(require("node:path").join(X.ROOT,"word-game.css"),"utf8").includes(".wg-word-readout.pending"));
});
