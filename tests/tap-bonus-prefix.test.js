// Tap input with approved bonus words. Since tester BUG-001 (owner-approved Option A, 2026-12-03) every tapped word is checked after
// the same fixed pause, so a short answer that starts a longer word (COIN/COINS, PAY/PAYOUT, NET/NETPAY) behaves exactly like any
// other word; the longer word can still be built by tapping on before the pause ends. Drives the real runtime for all 61 puzzles.
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const X=require("./universal-acceptance-helpers.js");
const {Wheel,session,activePuzzles,ROOT}=X;
const puzzles=activePuzzles();

const conflictsOf=s=>{const req=s.model.words,open=Wheel.openBonusWords(s.options());const out=[];
  req.forEach(r=>open.forEach(b=>{if(b!==r&&b.startsWith(r)&&!req.includes(b))out.push([r,b])}));return out};

test("audit of all 61 puzzles: exactly the four reported required-answer / bonus-word prefix pairs exist",()=>{
  const found=[];
  puzzles.forEach(p=>conflictsOf(session(p)).forEach(([r,b])=>found.push(`${p.anchorWord}:${r}->${b}`)));
  assert.equal(puzzles.length,61);
  assert.deepEqual(found.sort(),["AUTOPAY:PAY->PAYOUT","EXCLUSION:COIN->COINS","PAYMENT:NET->NETPAY","REPAYMENT:NET->NETPAY"]);
});

test("each pair (BUG-001 rule): a tapped short answer is checked after the same pause as any word, pays normally, and the long bonus word can still be tapped",()=>{
  puzzles.forEach(p=>{
    const probe=session(p);
    conflictsOf(probe).forEach(([short,long])=>{
      // order 1: short answer first
      let s=session(p);
      assert.equal(s.canTap(short),true,`${p.anchorWord}: ${short} is checked after the pause like every other tapped word`);
      assert.equal(s.canTap(long),s.canTap("ZZZZ".slice(0,long.length)),"the decision depends only on length, never on the puzzle");
      assert.equal(s.submit(short).outcome,"required");assert.deepEqual(s.log.found,[short],"normal required-answer reward path");
      assert.equal(s.submit(long).outcome,"bonus");assert.deepEqual(s.log.found,[short],"the bonus word pays nothing");
      assert.equal(s.submit(long).outcome,"duplicate","recognised once");
      // order 2: long bonus word first
      s=session(p);
      assert.equal(s.submit(long).outcome,"bonus");assert.equal(s.submit(short).outcome,"required");
    });
  });
});

test("the tap rule is identical for every word in every puzzle: it never depends on answers, bonus words or what was found",()=>{
  puzzles.forEach(p=>{
    const s=session(p);
    [...s.model.words,"QQQ","XY","Z"].forEach(w=>assert.equal(s.canTap(w),w.length>=Wheel.TAP_EVALUATION_MIN_LETTERS,`${p.anchorWord}: ${w}`));
  });
  assert.equal(Wheel.shouldEvaluateTap.length,1,"the rule takes the selected word only");
});

test("currency codes can be tapped and swiped",()=>{
  puzzles.forEach(p=>{const s=session(p),c=s.options().currency;if(!c)return;
    assert.equal(s.canTap(c.code),true,`${p.anchorWord} ${c.code}`);
    assert.equal(s.submit(c.code).outcome,"required","the code is a required answer (owner decision 2026-11-19)");});
  // swipe release submits whatever was traced through wgSubmitWord, without the tap rule
  const app=fs.readFileSync(path.join(ROOT,"word-game-app.js"),"utf8");
  assert.match(app,/const shouldSubmit = wgState\.selected\.length > 1 && wgGestureLetters > 1[^\n]*\n\s*wgResetPointer\(\);\n\s*if \(shouldSubmit\) wgSubmitWord\(\);/);
});
