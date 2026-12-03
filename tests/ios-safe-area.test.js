// iOS app layout (2026-12-03): without viewport-fit=cover, WKWebView reports env(safe-area-inset-*) as 0 and every top bar
// is drawn under the clock, Dynamic Island and battery. Seen in the iPhone 17 Pro Simulator before the fix; these tests pin it.
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const ROOT=path.join(__dirname,"..");
const read=f=>fs.readFileSync(path.join(ROOT,f),"utf8");

test("the viewport opts into the full screen so iOS reports the safe-area insets",()=>{
  ["index.html","ios/App/App/public/index.html"].forEach(f=>{
    const tag=read(f).match(/<meta name="viewport" content="([^"]+)">/);
    assert.ok(tag,`${f} has a viewport tag`);
    assert.match(tag[1],/(^|,\s*)viewport-fit=cover(\s*,|$)/,`${f}: viewport-fit=cover`);
  });
});

test("every screen's top bar clears the status bar",()=>{
  const css=["word-game.css","mobile-polish.css"].map(read).join("\n");
  assert.ok(css.includes(".journey-topbar,.wb-topbar{margin-top:env(safe-area-inset-top)}"),"hub, journey and workbook bars");
  assert.match(css,/#worldGameScreen\.wg-playing\{[^}]*padding:calc\(8px \+ env\(safe-area-inset-top\)\)/,"puzzle screen");
  assert.match(css,/\.cr-topbar\{padding:max\(8px,env\(safe-area-inset-top\)\)/,"Currency Rush");
  assert.match(css,/\.welcome-reward-open\{[^}]*top:calc\(14px \+ env\(safe-area-inset-top\)\)/,"welcome gift button");
  assert.ok(read("mobile-polish.css")===read("ios/App/App/public/mobile-polish.css"),"iOS copy matches");
});
