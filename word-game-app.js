// Unified, data-driven word-game engine. One rendering/interaction implementation
// shared by every world — a world is just an id + vocabulary list. No puzzle code
// here should know whether it's running Crypto or Credit content.
//
// Scope note: this pass unifies the puzzle mechanic (crossword, wheel, puzzle
// generation, rewards) and the new visual design. Crypto's existing per-word
// lesson modal + SM-2 mastery review (app.js's showLearn/learning.review flow) is
// NOT wired into this engine yet — that is a richer per-world content type the
// Credit vocabulary doesn't have authored yet, and bolting it on partially here
// would be riskier than leaving it as a clearly separate follow-up.

const WG_WORLDS = {
  crypto: {
    key: "wg-crypto",
    icon: "🪙",
    name: "CRYPTO FOUNDATIONS",
    bankSize: 15,
    requiredPuzzles: 5,
    vocabulary: () => WORLD.terms.map(t => ({ word: t.word, definition: t.definition, termId: t.id })),
  },
  credit: {
    key: "wg-credit",
    icon: "🏦",
    name: "CREDIT FOUNDATIONS",
    bankSize: 15,
    requiredPuzzles: 5,
    vocabulary: () => window.CREDIT_GAME_TERMS.map(t => ({ word: t.word, definition: t.definition, termId: window.FINLIT_CREDIT_TERM_IDENTITIES.idForWord(t.word) })),
  },
  moneybasics: {
    key: "wg-moneybasics",
    icon: "💵",
    name: "MONEY BASICS",
    bankSize: 15,
    requiredPuzzles: 5,
    staticBank: () => window.MONEY_BASICS_PUZZLES,
    vocabulary: () => window.MONEY_BASICS_TERMS.map(t => ({ word: t.word, definition: t.definition, termId: t.id })),
  },
  banking: {
    key: "wg-banking",
    icon: "🏛️",
    name: "BANKING BASICS",
    bankSize: 15,
    requiredPuzzles: 5,
    staticBank: () => window.BANKING_BASICS_PUZZLES,
    vocabulary: () => window.BANKING_BASICS_TERMS.map(t => ({ word: t.word, definition: t.definition, termId: t.id })),
  },
  investing: {
    key: "wg-investing",
    icon: "📈",
    name: "INVESTING BASICS",
    bankSize: 15,
    requiredPuzzles: 5,
    staticBank: () => window.INVESTING_BASICS_PUZZLES,
    vocabulary: () => window.INVESTING_BASICS_TERMS.map(t => ({ word: t.word, definition: t.definition, termId: t.id })),
  },
  coins: {
    key: "wg-coins", icon: "🪙", name: "COINS & CURRENCY", bankSize: 15, requiredPuzzles: 5,
    approvedV3Bank: () => window.FINLIT_2027_NEW_WORLD_PUZZLE_BANKS.banks.coins,
    vocabulary: () => wgNewWorldVocabulary("coins"),
  },
  ai_technology: {
    key: "wg-ai-technology", icon: "🤖", name: "AI & TECHNOLOGY", bankSize: 15, requiredPuzzles: 5,
    approvedV3Bank: () => window.FINLIT_2027_NEW_WORLD_PUZZLE_BANKS.banks.ai_technology,
    vocabulary: () => wgNewWorldVocabulary("ai_technology"),
  },
  real_estate: {
    key: "wg-real-estate", icon: "🏠", name: "REAL ESTATE", bankSize: 15, requiredPuzzles: 5,
    approvedV3Bank: () => window.FINLIT_2027_NEW_WORLD_PUZZLE_BANKS.banks.real_estate,
    vocabulary: () => wgNewWorldVocabulary("real_estate"),
  },
  taxes: {
    key: "wg-taxes", icon: "🧾", name: "TAXES", bankSize: 15, requiredPuzzles: 5,
    approvedV3Bank: () => window.FINLIT_2027_NEW_WORLD_PUZZLE_BANKS.banks.taxes,
    vocabulary: () => wgNewWorldVocabulary("taxes"),
  },
  insurance: {
    key: "wg-insurance", icon: "🛡️", name: "INSURANCE & PROTECTION", bankSize: 15, requiredPuzzles: 5,
    approvedV3Bank: () => window.FINLIT_2027_NEW_WORLD_PUZZLE_BANKS.banks.insurance,
    vocabulary: () => wgNewWorldVocabulary("insurance"),
  },
  business: {
    key: "wg-business", icon: "💼", name: "BUSINESS & ENTREPRENEURSHIP", bankSize: 15, requiredPuzzles: 5,
    approvedV3Bank: () => window.FINLIT_2027_NEW_WORLD_PUZZLE_BANKS.banks.business,
    vocabulary: () => wgNewWorldVocabulary("business"),
  },
  social_media: {
    key: "wg-social-media", icon: "📱", name: "SOCIAL MEDIA & DIGITAL INCOME", bankSize: 15, requiredPuzzles: 5,
    approvedV3Bank: () => window.FINLIT_2027_NEW_WORLD_PUZZLE_BANKS.banks.social_media,
    vocabulary: () => wgNewWorldVocabulary("social_media"),
  },
  retirement: {
    key: "wg-retirement", icon: "🌅", name: "RETIREMENT & WEALTH PLANNING", bankSize: 15, requiredPuzzles: 5,
    approvedV3Bank: () => window.FINLIT_2027_NEW_WORLD_PUZZLE_BANKS.banks.retirement,
    vocabulary: () => wgNewWorldVocabulary("retirement"),
  },
};
// Fallback only — every world above defines its own requiredPuzzles. The engine
// never assumes 5; this is just what's used if a world config omits the field.
const WG_DEFAULT_REQUIRED_PUZZLES = 5;
const WG_GAMES_PER_LEVEL = 5;
const WG_LEVEL_COUNT = 3;
const WG_DEFAULT_BANK_SIZE = 10;
const WG_DAILY_PUZZLE_GOAL = WG_DEFAULT_REQUIRED_PUZZLES;
const WG_RUNTIME_VERSION = "schema-v4-three-levels-2026-10-19.2";
// The owner-approved 3-5 answer banks are the normal game. The anchor-only V2
// adapter remains available solely for migration/debugging with ?puzzles=legacy;
// it is never selected by an ordinary app or website launch.
const WG_LEGACY_DIAGNOSTIC_ENABLED = new URLSearchParams(window.location.search).get("puzzles") === "legacy";
const WG_V3_ENABLED = !WG_LEGACY_DIAGNOSTIC_ENABLED;
const wgV3Banks = new Map();
let wgCanonicalLibrary = null;
document.documentElement.dataset.finlitPuzzleMode = WG_V3_ENABLED ? "v3" : "legacy";

const wgState = { worldId: "crypto", unified: false, levelNumber: null, playthrough: [], playthroughIndex: 0, puzzle: null, puzzleModel: null, placements: [], words: [], byWord: {}, found: new Set(), hints: new Set(), revealed: new Set(), selected: [], wheelTiles: [], tries: {} };
// Gameplay audio (src/game-audio.js): synthesized, one sound preference shared with the victory celebration, silent until the player's first gesture.
const wgAudio = FinLitAudio.create({
  window,
  isEnabled: () => FinLitVictory.loadSoundEnabled(localStorage),
  getVolume: () => FinLitVictory.loadSoundVolume(localStorage) / 100,
  getMusicVolume: () => FinLitVictory.loadMusicEnabled(localStorage) ? FinLitVictory.loadMusicVolume(localStorage) / 100 : 0,
  musicUrl: window.FINLIT_AUDIO_CONFIG?.musicTrackUrl || "",
});
["pointerdown", "keydown", "touchend"].forEach(type => document.addEventListener(type, () => wgAudio.unlock(), { capture: true, passive: true }));
const WG_LETTER_HINT_COST = 100;
// Sourced from learning-engine.js's economy config, not a separate literal —
// this is also what a new player's starting coin balance is derived from
// (playerDefaults()'s coins = DEFAULT_ECONOMY_CONFIG.startingCoins), so the
// two values can never drift apart.
const WG_FULL_REVEAL_COST = FinLitLearning.DEFAULT_ECONOMY_CONFIG.fullRevealCost;
let wgPointerDown = false, wgPointerId = null, wgRetapLast = false, wgGestureLetters = 0, wgPointerPoint = null, wgFeedbackTimer = null, wgTileSequence = 0, wgTapTimer = null;

function wgGovernedHintCost(isTutorialLevel, governedCost) {
  return typeof FinLitPuzzleBank.hintCost === "function"
    ? FinLitPuzzleBank.hintCost(isTutorialLevel, governedCost)
    : isTutorialLevel ? 0 : governedCost;
}
function wgCanAffordHint(balance, cost) {
  return typeof FinLitPuzzleBank.canAffordHint === "function"
    ? FinLitPuzzleBank.canAffordHint(balance, cost)
    : cost === 0 || (Number.isFinite(balance) && balance >= cost);
}

function wgWorld() { return WG_WORLDS[wgState.worldId]; }
function wgApplyWorldBackground(worldId) {
  const screen = $("#worldGameScreen");
  const background = window.FINLIT_WORLD_BACKGROUNDS?.[worldId];
  screen.dataset.worldTheme = worldId;
  screen.dataset.worldAtmosphere = background?.atmosphere || "sapphire";
  screen.dataset.worldArtStatus = background?.assetStatus || (background?.imageUrl ? "loading" : "unavailable");
  screen.classList.remove("is-world-art-loaded");
  screen.style.setProperty("--wg-world-image", background?.imageUrl ? `url("${background.imageUrl}")` : "none");
  screen.style.setProperty("--wg-world-position", background?.position || "center center");
  screen.style.setProperty("--wg-world-position-mobile", background?.mobilePosition || background?.position || "center center");
  screen.style.setProperty("--wg-world-accent", background?.accent || "#2ee6c8");
  screen.setAttribute("aria-description", background?.theme ? `${background.theme} world` : "Financial learning world");
  if (!background?.imageUrl) return;

  const image = new Image();
  image.decoding = "async";
  image.onload = () => {
    if (wgState.worldId !== worldId) return;
    screen.dataset.worldArtStatus = "ready";
    screen.classList.add("is-world-art-loaded");
  };
  image.onerror = () => {
    if (wgState.worldId !== worldId) return;
    screen.dataset.worldArtStatus = "load-error";
  };
  image.src = background.imageUrl;
}
function wgIsFinancialCategory(category) { return FinLitPuzzleBank.isFinancialCategory ? FinLitPuzzleBank.isFinancialCategory(category) : category === "financial"; }
function wgNewWorldVocabulary(worldId) {
  return (window.FINLIT_2027_NEW_WORLD_TERMS?.terms || []).filter(term => term.worldId === worldId).map(term => ({word:term.word,definition:term.definition,termId:term.id}));
}
function wgAuthoritativeTermRegistry() {
  const vocabularies = Object.fromEntries(Object.entries(WG_WORLDS).map(([worldId, world]) => [worldId, world.vocabulary()]));
  const governed = window.FinLitV3Supplement ? FinLitV3Supplement.merge(vocabularies) : vocabularies;
  const registry = new Map();
  Object.entries(governed).forEach(([worldId, terms]) => terms.forEach(term => {
    const termId = term.termId || term.id;
    if (!termId) return;
    const existing = registry.get(termId);
    if (existing && (existing.word !== term.word || existing.definition !== term.definition)) throw new Error(`Conflicting governed term record: ${termId}`);
    registry.set(termId, { termId, word: term.word, definition: term.definition, worldId });
  }));
  (window.FINLIT_2027_NEW_WORLD_TERMS?.terms || []).forEach(term => {
    const existing=registry.get(term.id);
    if(existing&&(existing.word!==term.word||existing.definition!==term.definition))throw new Error(`Conflicting governed term record: ${term.id}`);
    registry.set(term.id,{termId:term.id,word:term.word,definition:term.definition,worldId:term.worldId});
  });
  return registry;
}
function wgWorldDisplayName(worldId) {
  return WG_WORLDS[worldId]?.name.replace(/\s+FOUNDATIONS$|\s+BASICS$/i, "") || worldId;
}
function wgProgress() {
  const key = wgWorld().key;
  if (!learning.save.worlds[key]) learning.save.worlds[key] = { solvedWords: [] };
  if (!learning.save.worlds[key].solvedWords) learning.save.worlds[key].solvedWords = [];
  if (!learning.save.worlds[key].rewardedSupportWords) learning.save.worlds[key].rewardedSupportWords = [];
  if (!learning.save.worlds[key].rewardedOrdinaryWords) learning.save.worlds[key].rewardedOrdinaryWords = [];
  if (!learning.save.worlds[key].rewardedFinancialTermIds) learning.save.worlds[key].rewardedFinancialTermIds = [];
  return learning.save.worlds[key];
}

// First-discovery rewards for financial terms are global: a term owned by another world
// can appear in this world's puzzle, so what the other worlds already paid counts too.
function wgRewardHistory(progress) {
  const worldProgress = Object.entries(learning.save.worlds || {}).filter(([key]) => key.startsWith("wg-")).map(([, value]) => value);
  return FinLitPuzzleBank.globalRewardHistory(progress, worldProgress);
}

function wgBuildCanonicalLibrary() {
  if (wgCanonicalLibrary) return wgCanonicalLibrary;
  const allVocabularies = Object.fromEntries(Object.keys(WG_WORLDS).map(id => [id, WG_WORLDS[id].vocabulary()]));
  const original = FinLitV3PuzzleSlate.createSlate(allVocabularies, FinLitGameEngine);
  const newer = Object.values(window.FINLIT_2027_NEW_WORLD_PUZZLE_BANKS?.banks || {}).flat();
  const puzzles = [...original, ...newer], library = new Map();
  puzzles.forEach(puzzle => {
    if (library.has(puzzle.id)) throw new Error(`Duplicate canonical puzzle id: ${puzzle.id}`);
    library.set(puzzle.id, puzzle);
  });
  const manifest = window.FINLIT_SHARED_PUZZLE_LIBRARY_2027;
  if (!manifest || manifest.uniquePuzzleCount !== library.size) throw new Error(`Shared puzzle manifest mismatch: expected ${manifest?.uniquePuzzleCount}, built ${library.size}`);
  const keyToWorld = Object.fromEntries(Object.entries(WG_WORLDS).map(([id, world]) => [world.key, id]));
  learning.save.canonicalPuzzleProgress = FinLitPuzzleBank.migrateCanonicalPuzzleProgress(learning.save.canonicalPuzzleProgress, puzzles, learning.save.worlds, keyToWorld);
  learning.registerTerms(FinLitV3PuzzleSlate.financialLearningTerms(puzzles));
  learning.persist();
  wgCanonicalLibrary = library;
  return library;
}

// Development-only unified levels: answers already rewarded in a replaced puzzle never pay again. Identity when the dev UI is not loaded.
function wgRewardRecord(record) {
  return window.FinLitUnifiedUI?.rewardRecord ? FinLitUnifiedUI.rewardRecord(record, wgState.puzzle && wgState.puzzle.id) : record;
}

function wgCanonicalRecord(puzzle = wgState.puzzle) {
  if (!puzzle) return FinLitPuzzleBank.canonicalPuzzleRecord();
  const records = learning.save.canonicalPuzzleProgress || (learning.save.canonicalPuzzleProgress = {});
  records[puzzle.id] = FinLitPuzzleBank.canonicalPuzzleRecord(records[puzzle.id]);
  return records[puzzle.id];
}

// In-progress board (tester BUG-002, owner-approved 2026-12-03). The board of an unfinished puzzle is saved as the player goes and put
// back when the puzzle reopens. Restoring only sets the board: no reward, coin charge or refund, mastery or Daily Review entry happens.
function wgBoards() { return learning.save.puzzleBoards || (learning.save.puzzleBoards = {}); }
function wgSaveBoard() { if (wgState.puzzle) wgBoards()[wgState.puzzle.id] = FinLitPuzzleBank.snapshotBoard(wgState); }
function wgClearBoard(id = wgState.puzzle && wgState.puzzle.id) { if (id) delete wgBoards()[id]; }
function wgRestoreBoard() {
  const id = wgState.puzzle && wgState.puzzle.id, saved = id ? wgBoards()[id] : null;
  if (!saved) return false;
  const isBonus = word => FinLitWheelInteraction.classifyWord(word, wgState.words, new Set(), wgWordOptions()).status === "bonus";
  const board = FinLitPuzzleBank.restorableBoard(saved, wgState.words, isBonus);
  if (!board) { wgClearBoard(id); return false; }
  wgState.found = board.found; wgState.foundBonus = board.foundBonus; wgState.hints = board.hints; wgState.revealed = board.revealed;
  wgState.puzzleCoins = board.coins; wgState.puzzleXp = board.xp;
  return true;
}

function wgV3Bank(worldId) {
  if (!WG_V3_ENABLED || !window.FinLitV3PuzzleSlate) return null;
  if (!wgV3Banks.has(worldId)) {
    const manifest = window.FINLIT_SHARED_PUZZLE_LIBRARY_2027, library = wgBuildCanonicalLibrary();
    const references = manifest.worldPlacements[worldId] || [];
    const bank = references.map(reference => {
      const puzzle = library.get(reference.puzzleId);
      if (!puzzle) throw new Error(`Missing canonical puzzle definition: ${reference.puzzleId}`);
      return puzzle;
    });
    if (bank.length !== new Set(bank.map(puzzle => puzzle.id)).size) throw new Error(`Duplicate puzzle reference in ${worldId}`);
    wgV3Banks.set(worldId, wgPlayerPuzzleOrder(worldId, bank));
  }
  return wgV3Banks.get(worldId);
}

// Owner request 2026-11-13: a world must not open on the same key term for every
// player. The approved puzzles and which level each one belongs to are unchanged;
// only the order of the games INSIDE each level is mixed, once per player and world,
// and then remembered so that player's level grid stays stable. A player who already
// has progress in a world keeps the original order. The order is presentation state
// (its own localStorage key); it is never written into the learning save.
const WG_PUZZLE_ORDER_KEY = "finlitQuest.puzzleOrder.v1";
function wgReadPuzzleOrders() {
  try { const stored = JSON.parse(localStorage.getItem(WG_PUZZLE_ORDER_KEY) || "{}"); return stored && typeof stored === "object" && !Array.isArray(stored) ? stored : {}; } catch (_) { return {}; }
}
function wgMixLevelOrder(ids, random = Math.random) {
  const mixed = [];
  for (let start = 0; start < ids.length; start += WG_GAMES_PER_LEVEL) {
    const level = ids.slice(start, start + WG_GAMES_PER_LEVEL), first = level[0];
    for (let i = level.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [level[i], level[j]] = [level[j], level[i]]; }
    // never open a level on its original first game
    if (level.length > 1 && level[0] === first) { const swap = 1 + Math.floor(random() * (level.length - 1)); [level[0], level[swap]] = [level[swap], level[0]]; }
    mixed.push(...level);
  }
  return mixed;
}
function wgPlayerPuzzleOrder(worldId, bank) {
  const ids = bank.map(puzzle => puzzle.id), orders = wgReadPuzzleOrders(), stored = orders[worldId];
  const valid = Array.isArray(stored) && stored.length === ids.length && new Set(stored).size === ids.length && stored.every(id => ids.includes(id))
    && stored.every((id, index) => Math.floor(ids.indexOf(id) / WG_GAMES_PER_LEVEL) === Math.floor(index / WG_GAMES_PER_LEVEL));
  let order = valid ? stored : null;
  if (!order) {
    const saved = learning.save.worlds[WG_WORLDS[worldId].key] || {};
    const started = Object.values(saved.puzzleHistory || {}).some(record => record && record.timesPlayed > 0) || (Array.isArray(saved.solvedWords) && saved.solvedWords.length > 0);
    order = started ? ids : wgMixLevelOrder(ids);
    orders[worldId] = order;
    try { localStorage.setItem(WG_PUZZLE_ORDER_KEY, JSON.stringify(orders)); } catch (_) {}
  }
  const byId = new Map(bank.map(puzzle => [puzzle.id, puzzle]));
  return order.map(id => byId.get(id));
}

// Puzzle Bank: each world keeps a persisted bank of candidate puzzles (word
// combinations + wheel), sized per-world (WG_WORLDS[x].bankSize — not hardcoded
// to any one number). Each playthrough draws WG_WORLDS[x].requiredPuzzles unique
// puzzles from that bank using anti-repetition rules (src/puzzle-bank-engine.js),
// instead of generating one fully-random puzzle every time. Both numbers are
// per-world config — the engine never assumes any fixed bank size or playthrough
// length (10/5, 20/8, 50/10, 150/15 all work with zero code changes).
function wgBankState() {
  const state = wgProgress();
  if (!state.puzzleBank) state.puzzleBank = [];
  if (!state.puzzleHistory) state.puzzleHistory = {};
  if (!state.lastPlaythrough) state.lastPlaythrough = [];
  return state;
}
function wgCloneBankPuzzle(puzzle) {
  if (FinLitPuzzleBank.isV3Puzzle?.(puzzle)) return {
    ...puzzle,wheelLetters:[...puzzle.wheelLetters],requiredWords:[...puzzle.requiredWords],bonusWords:[...puzzle.bonusWords],
    answers:puzzle.answers.map(answer=>({...answer})),layout:puzzle.layout.map(item=>({...item})),rewardPolicy:{financial:{...puzzle.rewardPolicy.financial},ordinary:{...puzzle.rewardPolicy.ordinary},bonus:{...puzzle.rewardPolicy.bonus}},
  };
  if (!FinLitPuzzleBank.isExpandedPuzzle(puzzle)) return {...puzzle, words:[...puzzle.words], letters:[...puzzle.letters]};
  return {
    ...puzzle,
    supportWords:[...puzzle.supportWords], bonusWords:[...(puzzle.bonusWords || [])], wheelLetters:[...puzzle.wheelLetters],
    wordCategories:{...(puzzle.wordCategories || {})},
    rewardPolicy:puzzle.rewardPolicy ? {financial:puzzle.rewardPolicy.financial, support:{...puzzle.rewardPolicy.support}, bonus:{...puzzle.rewardPolicy.bonus}} : puzzle.rewardPolicy,
  };
}
function wgPlayableBank(rawBank, worldId = wgState.worldId) {
  const v3 = wgV3Bank(worldId);
  if (v3) return v3.map(wgCloneBankPuzzle);
  const world = WG_WORLDS[worldId];
  return FinLitPuzzleBank.toAnchorPuzzles(rawBank, world.vocabulary(), worldId);
}
function wgEffectiveHistory(bank, worldId = wgState.worldId) {
  const saved = learning.save.worlds[WG_WORLDS[worldId].key] || {};
  return FinLitPuzzleBank.effectivePuzzleHistory(bank, saved.puzzleHistory, saved.solvedWords);
}
function wgEnsureBank() {
  const v3 = wgV3Bank(wgState.worldId);
  if (v3) return v3.map(wgCloneBankPuzzle);
  const bankState = wgBankState();
  const governedBank = wgWorld().staticBank && wgWorld().staticBank();
  if (governedBank && governedBank.length) {
    const governedIds = new Set(governedBank.map(p => p.id));
    if (bankState.puzzleBank.length !== governedBank.length || bankState.puzzleBank.some(p => !governedIds.has(p.id))) {
      bankState.puzzleBank = governedBank.map(wgCloneBankPuzzle);
      learning.persist();
    }
    return wgPlayableBank(bankState.puzzleBank);
  }
  const size = wgWorld().bankSize || WG_DEFAULT_BANK_SIZE;
  if (bankState.puzzleBank.length < size) {
    const words = wgWorld().vocabulary().map(t => t.word);
    bankState.puzzleBank = FinLitPuzzleBank.buildBank(words, size, shuffled, FinLitGameEngine.wheelFor, bankState.puzzleBank);
    learning.persist();
  }
  return wgPlayableBank(bankState.puzzleBank);
}

// Read-only per-world progress summary for the world-map screen. Unlike
// wgBankState/wgEnsureBank, this never mutates save state or depends on
// wgState.worldId — it needs to report on all five worlds at once, including
// ones the player has never opened. Governed-content worlds (static or approved V3 banks)
// always report a real, exact total. Dynamic-bank worlds (crypto/credit)
// only get a real total once they've actually been opened and their bank
// persisted — buildBank's word-coverage guarantee can legitimately grow the
// real bank well past its configured bankSize (confirmed live: Credit's
// bankSize is 10, its real built bank came out to 31), so reporting
// bankSize as a puzzle count before that bank exists would be a number this
// function can't stand behind — confirmed:false tells the caller not to
// display it as a real total.
function wgWorldProgress(worldId) {
  const world = WG_WORLDS[worldId];
  const saved = learning.save.worlds[world.key];
  const governedBank = world.staticBank && world.staticBank();
  const rawBank = governedBank && governedBank.length ? governedBank : (saved && saved.puzzleBank) || [];
  const bank = wgPlayableBank(rawBank, worldId);
  const confirmed = bank.length > 0;
  const total = bank.length || world.bankSize || WG_DEFAULT_BANK_SIZE;
  const history = FinLitPuzzleBank.effectivePuzzleHistory(bank, saved && saved.puzzleHistory, saved && saved.solvedWords);
  const completed = bank.length ? FinLitPuzzleBank.puzzleProgress(bank, history).completed : 0;
  return { completed, total, confirmed };
}

function wgOpenWorld(worldId) {
  $("#app").classList.remove("journey-mode");
  wgState.unified = false;
  wgState.worldId = worldId;
  const world = wgWorld();
  wgApplyWorldBackground(worldId);
  hideAllScreens();
  $("#worldGameScreen").classList.remove("hidden");
  $("#wgWorldIcon").textContent = world.icon;
  $("#wgWorldName").textContent = world.name;
  window.scrollTo(0, 0);
  wgShowLevelSelect();
  wgUpdateHeader();
  wgAudio.startMusic();
}

function wgShowLevelSelect() {
  wgSkipVictory?.();
  // Unified levels have no level-selection page: Back, Levels and Exit all return to the main hub.
  if (wgState.unified && window.FinLitUnifiedUI?.isMounted?.()) { wgReturnToWorldSelect(); return; }
  $("#wgCompletePanel").classList.add("hidden");
  $("#wgDefinitionsPanel").classList.add("hidden");
  $("#wgPuzzleExperience").classList.add("hidden");
  $("#wgLevelSelect").classList.remove("hidden");
  $("#wgPuzzleTitle").textContent = "Choose a Level";
  wgState.levelNumber = null;
  wgUpdateProgress();
  if (wgState.unified && window.FinLitUnifiedUI) { FinLitUnifiedUI.renderMap(); FinLitUnifiedUI.decorateHeader(); }
  else { window.FinLitUnifiedUI?.restore(); wgRenderLevelSelect(); }
  window.scrollTo(0, 0);
}

function wgRenderLevelSelect() {
  const bank = wgEnsureBank();
  const history = wgEffectiveHistory(bank);
  const levels = FinLitPuzzleBank.puzzleLevels(bank, WG_GAMES_PER_LEVEL), list = $("#wgLevelList");
  list.innerHTML = "";
  levels.slice(0, WG_LEVEL_COUNT).forEach((puzzles, levelIndex) => {
    const levelNumber = levelIndex + 1, completed = puzzles.filter(puzzle => history[puzzle.id]?.timesPlayed > 0).length;
    const card = document.createElement("article");
    card.className = "wg-level-card";
    card.innerHTML = `<div class="wg-level-card-header"><span class="wg-level-badge">${levelNumber}</span><div class="wg-level-card-copy"><h3>Level ${levelNumber}</h3><p>${levelNumber === 1 ? "Tutorial · unlimited free hints" : levelNumber === 2 ? "Build confidence · normal hint pricing" : "Apply your knowledge · normal hint pricing"}</p></div><span class="wg-level-card-status">${completed} / ${puzzles.length}</span></div>`;
    const games = document.createElement("div");
    games.className = "wg-game-list";
    games.setAttribute("aria-label", `Level ${levelNumber} games`);
    puzzles.forEach((puzzle, gameIndex) => {
      const done = Boolean(history[puzzle.id]?.timesPlayed), button = document.createElement("button");
      button.type = "button";
      button.className = `wg-game-button${done ? " is-complete" : ""}${!done && gameIndex === puzzles.findIndex(item => !history[item.id]?.timesPlayed) ? " is-current" : ""}`;
      button.setAttribute("aria-label", `Level ${levelNumber}, Game ${gameIndex + 1}${done ? ", completed" : ""}`);
      button.innerHTML = `<span>${done ? "✓" : gameIndex + 1}</span><small>GAME ${gameIndex + 1}</small>`;
      button.onclick = () => wgStartLevel(levelNumber, gameIndex);
      games.append(button);
    });
    card.append(games);
    list.append(card);
  });
}

function wgStartLevel(levelNumber, gameIndex = 0) {
  const bank = wgEnsureBank(), levels = FinLitPuzzleBank.puzzleLevels(bank, WG_GAMES_PER_LEVEL), level = levels[levelNumber - 1];
  if (!level || !level[gameIndex]) return toast("That puzzle is not available");
  wgState.levelNumber = levelNumber;
  wgState.playthrough = level;
  wgState.playthroughIndex = gameIndex;
  $("#wgLevelSelect").classList.add("hidden");
  $("#wgPuzzleExperience").classList.remove("hidden");
  wgRenderPuzzle();
  window.scrollTo(0, 0);
}

// Compatibility entry point retained for callers that still request the old
// five-game session. It now opens a deterministic visible level, never a
// random subset of the 15-puzzle bank.
function wgStartPlaythrough(levelNumber = 1, gameIndex = 0) {
  return wgStartLevel(levelNumber, gameIndex);
}

function wgBackFromWorldGame() {
  if (!$("#wgPuzzleExperience").classList.contains("hidden")) {
    wgShowLevelSelect();
  } else {
    wgReturnToWorldSelect();
  }
}

// Logo and Exit. Unified mode keeps players in the level path: a puzzle returns to the level map, the map returns to the hub.
// Everything else (and every non-unified session) goes exactly where it always did.
function wgHome() {
  if (wgState.unified && !$("#wgPuzzleExperience").classList.contains("hidden")) return wgShowLevelSelect();
  wgReturnToWorldSelect();
}

function wgReturnToWorldSelect() {
  showWorldSelect();
}

function wgIsTutorialLevel() {
  return wgState.levelNumber === 1;
}

function wgRenderPuzzle() {
  const puzzle = wgState.playthrough[wgState.playthroughIndex];
  if (!puzzle) { toast("Couldn't build a puzzle — try again"); return; }
  const model = FinLitPuzzleBank.puzzleModel(puzzle);
  const isV3 = Boolean(FinLitPuzzleBank.isV3Puzzle?.(puzzle));
  const strictLayout = model.expanded ? FinLitGameEngine.solveCrossword(model.words) : null;
  if (model.expanded && !strictLayout.ok) {
    console.error("Expanded crossword rejected", puzzle.id, strictLayout.reason);
    toast("This crossword could not be laid out safely");
    return;
  }
  const selectedLayout = isV3 ? puzzle.layout?.map(item=>({...item})) : model.expanded ? strictLayout.placements : FinLitGameEngine.layoutWords(model.words);
  const renderedWords = new Set((selectedLayout || []).map(item=>item.word));
  const storedLayoutValidation = isV3 ? FinLitGameEngine.validateCrosswordLayout(model.words, selectedLayout || []) : {valid:true,errors:[]};
  if (isV3 && (model.words.length < 1 || model.words.length > (window.FinLitV3PuzzleSlate?.MAX_REQUIRED_ANSWERS || 20) || renderedWords.size !== model.words.length || model.words.some(word=>!renderedWords.has(word)) || !storedLayoutValidation.valid)) {
    console.error("V3 crossword rejected before rendering", puzzle.id, storedLayoutValidation.errors);
    toast("This V3 crossword is incomplete and cannot be displayed");
    return;
  }
  const composition = isV3 && window.FinLitV3PuzzleSlate?.validateComposition ? FinLitV3PuzzleSlate.validateComposition(puzzle, FinLitGameEngine) : null;
  document.documentElement.dataset.finlitComposition = composition ? (composition.valid ? "compliant" : "pending-approval") : "legacy";
  if (composition && !composition.valid) console.warn("V3 puzzle does not yet meet the approved composition rules (pending owner approval)", puzzle.id, composition.errors);
  wgState.composition = composition;
  wgState.puzzle = puzzle;
  wgState.puzzleModel = model;
  wgState.words = model.words;
  wgState.wordContext = wgBuildWordContext(puzzle, model);
  wgState.placements = selectedLayout;
  wgState.currencyPlacement = wgCurrencyPlacement(puzzle, model, wgState.wordContext.currency);
  // Owner decision 2026-11-19: the currency code is a REQUIRED answer of its puzzle (counts toward completion, the "left"
  // counter, rewards and confetti). It is added here at runtime; the stored puzzle records and their fingerprints are unchanged.
  if (wgState.currencyPlacement) wgState.words = [...model.words, wgState.currencyPlacement.word];
  wgState.byWord = Object.fromEntries(wgWorld().vocabulary().map(t => [t.word, t]));
  (model.answers || []).forEach(answer => { wgState.byWord[answer.word] = {...wgState.byWord[answer.word], ...answer}; });
  wgState.found = new Set();
  wgState.foundBonus = new Set();
  wgState.hints = new Set();
  wgState.revealed = new Set();
  wgState.selected = [];
  wgState.tries = {};
  wgState.puzzleCoins = 0;
  wgState.puzzleXp = 0;
  // Canonical replay detection follows the permanent puzzle id across worlds.
  // World-specific puzzleHistory still controls curriculum progress, but cannot
  // turn the same puzzle into a second first-completion celebration or payout.
  wgState.completedBefore = wgCanonicalRecord(puzzle).timesCompleted > 0;
  wgState.completionSoundKind = "crossword";
  wgState.victoryShown = false;
  wgState.lastFoundWord = null;
  wgState.boardRestored = wgRestoreBoard();   // BUG-002: an unfinished puzzle reopens as the player left it
  $("#wgPuzzleTitle").textContent = wgState.unified ? `Level ${wgState.levelNumber}` : `Level ${wgState.levelNumber} · Game ${wgState.playthroughIndex + 1}`;
  wgRenderGrid();
  wgRenderWheel(shuffled(model.letters));
  wgUpdateProgress();
  wgUpdateMission();
  wgUpdateAssistUi();
  wgClearSelection();
  document.documentElement.dataset.finlitRuntime = WG_RUNTIME_VERSION;
  document.documentElement.dataset.finlitPuzzleMode = WG_V3_ENABLED ? "v3" : "legacy";
  console.info("FinLit Quest puzzle loaded", wgPuzzleDiagnostic());
  window.FinLitOnboarding?.puzzleShown?.(wgState.levelNumber, Boolean(wgState.unified));   // first-time tutorial on Level 1 (new players only)
}

function wgPuzzleDiagnostic() {
  const model = wgState.puzzleModel, puzzle = wgState.puzzle;
  const boundaryCheck = model ? FinLitGameEngine.validateCrosswordLayout(model.words, wgState.placements) : null;
  return {
    runtimeVersion:WG_RUNTIME_VERSION,puzzleMode:WG_V3_ENABLED?"v3":"legacy",
    scriptUrl:document.querySelector('script[src*="word-game-app.js"]')?.src || null,
    worldId:wgState.worldId,puzzleId:puzzle?.id || null,sourcePuzzleIds:puzzle?.sourcePuzzleIds || [],
    anchor:model?.anchorWord || null,requiredAnswers:model?.words || [],wheelLetters:model?.letters || [],
    contentRevision:puzzle?.contentRevision||null,answerCategories:model?.answers?.map(answer=>({word:answer.word,category:answer.category,termId:answer.termId}))||[],
    contentReviewRequired:Boolean(puzzle?.contentReviewRequired),contentStatus:puzzle?.contentStatus || "approved",
    composition:wgState.composition?{valid:wgState.composition.valid,errors:wgState.composition.errors,counts:wgState.composition.counts}:null,
    renderedAnswerCount:new Set((wgState.placements||[]).map(item=>item.word)).size,
    renderedAnswers:[...new Set((wgState.placements||[]).map(item=>item.word))],
    boundaryValid:boundaryCheck?.valid ?? null,boundaryErrors:boundaryCheck?.errors || [],
  };
}
function wgPuzzleBankDiagnostic(worldId = wgState.worldId) {
  const world = WG_WORLDS[worldId], saved = learning.save.worlds[world.key];
  const governedBank = world.staticBank && world.staticBank();
  const rawBank = governedBank && governedBank.length ? governedBank : (saved?.puzzleBank || []);
  return wgPlayableBank(rawBank, worldId).map(puzzle => {
    const model = FinLitPuzzleBank.puzzleModel(puzzle), layout = FinLitGameEngine.solveCrossword(model.words);
    return {
      puzzleId:puzzle.id,sourcePuzzleIds:puzzle.sourcePuzzleIds || [],anchor:model.anchorWord,
      requiredAnswers:model.words,wheelLetters:model.letters,
      boundaryValid:layout.ok && FinLitGameEngine.validateCrosswordLayout(model.words, layout.placements).valid,
      contentRevision:puzzle.contentRevision||null,answerCategories:model.answers?.map(answer=>({word:answer.word,category:answer.category,termId:answer.termId}))||[],
      contentReviewRequired:Boolean(puzzle.contentReviewRequired),contentStatus:puzzle.contentStatus || "approved",
    };
  });
}
window.finLitPuzzleDiagnostic = wgPuzzleDiagnostic;
window.finLitPuzzleBankDiagnostic = wgPuzzleBankDiagnostic;

function wgLayout() { return wgState.placements || []; }

function wgHintPattern(word) { return [...word].map((letter, i) => wgIsLetterVisible(word, i) ? letter : "_").join(" "); }
function wgIsLetterVisible(word, index) {
  if (wgState.hints.has(`${word}:${index}`)) return true;
  const placements = wgLayout(), target = placements.find(item => item.word === word) || (wgState.currencyPlacement?.word === word ? wgState.currencyPlacement : null);
  if (!target) return false;
  const row = target.r + (target.dir === "v" ? index : 0), column = target.c + (target.dir === "h" ? index : 0);
  const currency = wgState.currencyPlacement && wgState.found.has(wgState.currencyPlacement.word) ? [wgState.currencyPlacement] : [];
  return [...placements.filter(item => wgState.found.has(item.word)), ...currency].some(item => [...item.word].some((_, i) => item.r + (item.dir === "v" ? i : 0) === row && item.c + (item.dir === "h" ? i : 0) === column));
}

// The puzzle's currency code as its own crossword entry (owner correction 2026-11-18): the stored placement from
// content/currency-bonus-v1.js, used only if it is this puzzle's code and the layout plus the code passes the crossword rules.
// It is kept apart from wgState.placements, so required answers, completion and layout checks are unchanged.
function wgCurrencyPlacement(puzzle, model, currency) {
  const placement = currency && window.FinLitCurrencyBonus?.placementFor ? FinLitCurrencyBonus.placementFor(puzzle && puzzle.id) : null;
  if (!placement || placement.word !== currency.code) return null;
  const check = FinLitGameEngine.validateCrosswordLayout([...model.words, placement.word], [...(wgState.placements || []), placement]);
  return check.valid ? placement : null;
}
// True when `word` is this puzzle's required currency-code answer.
function wgIsCurrencyAnswer(word) { return Boolean(wgState.currencyPlacement && wgState.currencyPlacement.word === word && wgState.words.includes(word)); }
// Reward for the currency-code answer: the same value as a comparable financial term (FinLitPuzzleBank.wordReward), paid once per
// puzzle via the puzzle's reward record (a repeat pays nothing). Kept out of the world's financial-term history and learning records.
function wgCurrencyAnswerReward(word, record) {
  const rewarded = Boolean(record && Array.isArray(record.rewardedAnswers) && record.rewardedAnswers.includes(word));
  const value = rewarded ? { coins: 0, xp: 0, isNewSolve: false } : FinLitPuzzleBank.wordReward(word, []);
  return { ...value, category: "currency", historyKey: null, termId: null };
}
// Cell model of the crossword: every required answer plus the currency entry (filled once its code is found).
function wgGridCells() {
  const entries = wgLayout().map(p => ({ p, found: wgState.found.has(p.word), currency: false }));
  if (wgState.currencyPlacement) entries.push({ p: wgState.currencyPlacement, found: wgState.found.has(wgState.currencyPlacement.word), currency: true });
  let minRow = 0, minColumn = 0;
  entries.forEach(({ p }) => { minRow = Math.min(minRow, p.r); minColumn = Math.min(minColumn, p.c); });
  const cells = new Map();
  entries.forEach(({ p, found, currency }) => p.word.split("").forEach((letter, i) => {
    const r = p.r + (p.dir === "v" ? i : 0) - minRow, c = p.c + (p.dir === "h" ? i : 0) - minColumn, key = `${r}-${c}`;
    const cell = cells.get(key) || { key, r, c, letter, words: [], filled: false, hinted: false, justFound: false, delay: 0, currency: false };
    cell.words.push(p.word);
    if (currency) cell.currency = true;
    if (found) { cell.filled = true; if (wgState.lastFoundWord === p.word) { cell.justFound = true; cell.delay = i * 38; } }
    else if (wgState.hints.has(`${p.word}:${i}`)) cell.hinted = true;
    cells.set(key, cell);
  }));
  return [...cells.values()];
}

function wgRenderGrid() {
  const grid = $("#wgCrossword");
  grid.innerHTML = "";
  let maxRow = 0, maxColumn = 0;
  wgGridCells().forEach(model => {
    maxRow = Math.max(maxRow, model.r); maxColumn = Math.max(maxColumn, model.c);
    const cell = document.createElement("div");
    cell.className = "cell"; cell.setAttribute("role", "gridcell"); cell.dataset.key = model.key;
    cell.style.gridRow = model.r + 1; cell.style.gridColumn = model.c + 1;
    cell.dataset.words = model.words.map(word => ` ${word}`).join("");
    cell.dataset.letter = model.letter;
    if (model.currency) cell.dataset.currency = "true";
    if (model.filled) {
      cell.textContent = model.letter; cell.classList.add("found"); cell.setAttribute("aria-label", model.letter);
      if (model.justFound) { cell.classList.add("just-found"); cell.style.animationDelay = `${model.delay}ms`; }
    }
    if (model.hinted) { cell.textContent = model.letter; cell.classList.add("hinted"); }
    grid.append(cell);
  });
  grid.style.setProperty("--wg-grid-cols", maxColumn + 1);
  grid.style.setProperty("--wg-grid-rows", maxRow + 1);
  grid.style.setProperty("--wg-grid-max-width", `${(maxColumn + 1) * 42 + maxColumn * 4}px`);
  grid.setAttribute("aria-colcount", maxColumn + 1); grid.setAttribute("aria-rowcount", maxRow + 1);
  wgState.lastFoundWord = null;
  wgRenderDefinitionsList();
}

// The puzzle's currency entry as a definition: its code and country (src/currency-bonus.js COUNTRIES), or null.
function wgCurrencyDefinition() {
  const placement = wgState.currencyPlacement, definition = placement && window.FinLitCurrencyBonus?.definitionFor ? FinLitCurrencyBonus.definitionFor(placement.word) : null;
  return definition ? { word: placement.word, definition, found: wgState.found.has(placement.word) } : null;
}
function wgRenderDefinitionsList() {
  const list = $("#wgDefinitionsList");
  list.innerHTML = "";
  wgState.words.forEach((word, i) => {
    const item = document.createElement("div");
    if (wgIsCurrencyAnswer(word)) {   // the currency-code answer: its country definition, same clue format
      const currency = wgCurrencyDefinition();
      item.className = `clue ${wgState.found.has(word) ? "found" : ""}`;
      item.dataset.currency = "true";
      item.innerHTML = `<span class="clue-number">${wgState.found.has(word) ? "✓" : i + 1}</span><span>${currency ? currency.definition : ""}<span class="clue-answer">${wgState.found.has(word) ? word : wgHintPattern(word)}</span></span>`;
      list.append(item);
      return;
    }
    item.className = `clue ${wgState.found.has(word) ? "found" : ""}`;
    const answer = wgState.puzzleModel.answers?.find(item=>item.word===word),financial=answer?wgIsFinancialCategory(answer.category):(!wgState.puzzleModel.expanded||word===wgState.puzzleModel.anchorWord),presentation=FinLitPuzzleBank.answerPresentation?.(answer||(!financial?{word,category:"support"}:null));
    const label = financial
      ? (answer?.definition || wgState.byWord[word]?.definition || wgState.puzzleModel.definition)
      : `<strong class="wg-non-financial-heading">${presentation.heading}</strong><span class="wg-non-financial-instruction">${presentation.instruction}</span><span class="wg-non-financial-reward">${presentation.reward}</span>`;
    item.innerHTML = `<span class="clue-number">${wgState.found.has(word) ? "✓" : i + 1}</span><span>${label}<span class="clue-answer">${wgState.found.has(word) ? word : wgHintPattern(word)}</span></span>`;
    if(presentation)item.setAttribute("aria-label",`${wgState.found.has(word)?"Found. ":""}${presentation.accessibilityLabel}`);
    list.append(item);
  });
}

function wgRenderWheel(letters) {
  const wheel = $("#wgWheel");
  wheel.innerHTML = "";
  const totals = letters.reduce((counts, letter) => ({...counts, [letter]:(counts[letter] || 0) + 1}), {});
  const seen = {};
  wgState.wheelTiles = letters.map(letter => ({id:`wg-tile-${++wgTileSequence}`, letter}));
  wgState.wheelTiles.forEach(tile => {
    seen[tile.letter] = (seen[tile.letter] || 0) + 1;
    const b = document.createElement("button");
    b.type = "button"; b.draggable = false; b.className = "letter"; b.textContent = tile.letter; b.dataset.tileId = tile.id;
    b.setAttribute("aria-pressed", "false");
    b.setAttribute("aria-label", totals[tile.letter] > 1 ? `${tile.letter}, ${seen[tile.letter]} of ${totals[tile.letter]}` : tile.letter);
    wheel.append(b);
  });
  wgPositionWheelTiles(false);
  wgClearSelection();
}

function wgPositionWheelTiles(animate = true) {
  const positions = FinLitWheelInteraction.positionsFor(wgState.wheelTiles.length);
  wgState.wheelTiles.forEach((tile, i) => {
    const button = document.querySelector(`#wgWheel .letter[data-tile-id="${tile.id}"]`);
    if (!button) return;
    button.style.left = `${positions[i].x * 100}%`;
    button.style.top = `${positions[i].y * 100}%`;
    button.style.setProperty("--wg-shuffle-delay", `${i * 18}ms`);
    button.classList.toggle("repositioning", animate);
  });
  if (animate) setTimeout(() => $$("#wgWheel .letter").forEach(button => button.classList.remove("repositioning")), 520);
  requestAnimationFrame(() => wgUpdateSelection());
}

function wgTileForButton(button) { return wgState.wheelTiles.find(tile => tile.id === button?.dataset.tileId); }
function wgSelectedWord() { return FinLitWheelInteraction.wordFor(wgState.selected, wgState.wheelTiles); }
// Shared word-validation context: the current wheel (for global bonus words such as DUE) and the bonus words already found.
function wgWordOptions() {
  const context = wgState.wordContext || { wheelLetters: wgState.puzzleModel ? wgState.puzzleModel.letters : [] };
  return Object.assign({}, context, { foundBonus: wgState.foundBonus });
}
// Universal word acceptance + currency bonus context for the current puzzle (built once per puzzle, never saved).
// Every vocabulary word the wheel can spell is an optional bonus word in every world (src/universal-vocabulary.js), and the puzzle may designate
// one three-letter currency code (src/currency-bonus.js). Required answers, rewards and progression are untouched: classifyWord checks required answers first.
function wgBuildWordContext(puzzle, model) {
  const letters = model.letters || [];
  const vocabulary = window.FinLitUniversalVocabulary && FinLitUniversalVocabulary.shared();
  if (!vocabulary || !vocabulary.size) return { wheelLetters: letters };   // vocabulary unavailable: fall back to the original behaviour
  const currency = window.FinLitCurrencyBonus ? FinLitCurrencyBonus.forPuzzle({ id: puzzle && puzzle.id, letters, requiredWords: model.words }) : null;
  return { wheelLetters: letters, vocabulary, minLength: FinLitUniversalVocabulary.MIN_LENGTH, currency };
}
// Tapped words (tester BUG-001, owner-approved Option A, 2026-12-03): every tapped selection of 3+ letters is checked after the same
// fixed pause after its last letter, whatever it spells, so the wheel never reveals whether a longer answer exists. Each new letter
// restarts the pause (PAY can still become PAYMENT). Retapping the last letter, Submit and Enter still submit straight away.
function wgCancelTapEvaluation() { clearTimeout(wgTapTimer); wgTapTimer = null; }
function wgScheduleTapEvaluation() {
  wgCancelTapEvaluation();
  if (!FinLitWheelInteraction.shouldEvaluateTap(wgSelectedWord())) return;
  const selection = wgState.selected.join("|");
  wgTapTimer = setTimeout(() => {
    wgTapTimer = null;
    if (!wgPointerDown && wgState.selected.join("|") === selection) wgSubmitWord();
  }, FinLitWheelInteraction.TAP_EVALUATION_DELAY_MS);
}
// ---- Letter-wheel input (shared engine: src/wheel-interaction.js createGesture) ----
// Tile geometry is measured ONCE when a gesture starts and reused for every pointer sample, so tracing
// never forces layout. Centres come from the wheel's own percentage layout (not the animated transform),
// so a swipe that starts during a shuffle still lands on the tiles' final positions.
let wgGesture = null, wgGeo = null, wgPaintQueued = false;
function wgMeasureWheel() {
  const wheel = $("#wgWheel"), wheelRect = wheel.getBoundingClientRect(), svgRect = $("#wgTrace").getBoundingClientRect();
  const targets = $$("#wgWheel .letter").map(button => {
    const left = parseFloat(button.style.left), top = parseFloat(button.style.top);
    const x = Number.isFinite(left) ? wheelRect.left + wheelRect.width * left / 100 : button.getBoundingClientRect().left + button.offsetWidth / 2;
    const y = Number.isFinite(top) ? wheelRect.top + wheelRect.height * top / 100 : button.getBoundingClientRect().top + button.offsetHeight / 2;
    return { id: button.dataset.tileId, button, x, y, radius: Math.max(button.offsetWidth, button.offsetHeight) / 2 };
  });
  return { svgRect, targets };
}
function wgSyncGesture(events) {
  if (!events.length) return;
  wgState.selected = wgGesture.selected;
  wgGestureLetters = wgGesture.added;
  // Audio is scheduled after state is updated and never gates selection.
  events.forEach(event => { if (event.type === "add") { try { wgAudio.letter(wgState.selected.indexOf(event.id) + 1 || wgState.selected.length); } catch (_) {} } });
}
function wgProcessPointerPosition(event) {
  const samples = typeof event.getCoalescedEvents === "function" ? event.getCoalescedEvents() : [];
  const points = [...samples, event].map(sample => ({ x: sample.clientX, y: sample.clientY })).filter(point => Number.isFinite(point.x) && Number.isFinite(point.y));
  points.forEach(point => { wgSyncGesture(wgGesture.advance(point)); wgPointerPoint = point; });
}
function wgRequestPaint() {
  if (wgPaintQueued) return;
  wgPaintQueued = true;
  requestAnimationFrame(() => { wgPaintQueued = false; if (wgPointerDown) wgUpdateSelection(); });
}

function wgBeginPointer(e) {
  if (e.button !== undefined && e.button !== 0) return;
  wgCancelTapEvaluation();                // a finger on the wheel means the word is still being built
  if (wgPointerDown) wgResetPointer();   // a lost pointerup must never leave the wheel stuck
  wgGeo = wgMeasureWheel();
  const pressed = e.target.closest?.(".letter");
  let point = { x: e.clientX, y: e.clientY };
  let startTile = FinLitWheelInteraction.tileAtPoint(point, wgGeo.targets);
  // The browser says a tile itself was pressed even if its centre-based zone missed (odd sizes/zoom): trust it.
  if (!startTile && pressed) { startTile = wgGeo.targets.find(target => target.button === pressed) || null; if (startTile) point = { x: startTile.x, y: startTile.y }; }
  // A press in the gap beside a letter is still a swipe: the gesture is armed and picks up the first tile the
  // finger slides across, instead of silently ignoring the attempt.
  const lastId = wgState.selected.at(-1);
  wgGesture = FinLitWheelInteraction.createGesture();
  const events = wgGesture.begin(point, wgGeo.targets, wgState.selected);
  e.preventDefault();
  wgPointerDown = true; wgPointerId = e.pointerId; wgGestureLetters = 0; wgPointerPoint = point;
  // Pressing the tile that is already the last selection is a "confirm" tap: it submits the tapped word straight away.
  wgRetapLast = Boolean(startTile) && Boolean(lastId) && startTile.id === lastId;
  try { $("#wgWheel").setPointerCapture?.(e.pointerId); } catch (_) {}
  wgSyncGesture(events);
  wgUpdateSelection();
}
function wgMovePointer(e) {
  if (!wgPointerDown || e.pointerId !== wgPointerId) return;
  e.preventDefault();
  wgProcessPointerPosition(e);
  wgRequestPaint();
}
function wgEndPointer(e) {
  if (!wgPointerDown || e.pointerId !== wgPointerId) return;
  // Some browsers omit the last pointermove. Process pointerup itself before
  // deciding which word was traced.
  wgProcessPointerPosition(e);
  if (wgGesture) wgSyncGesture(wgGesture.end({ x: e.clientX, y: e.clientY }));
  wgFinishPointerSelection();
}
function wgFinishPointerSelection() {
  const shouldSubmit = wgState.selected.length > 1 && wgGestureLetters > 1, retappedLast = wgRetapLast, touchedLetters = wgGestureLetters > 0;
  wgResetPointer();
  if (shouldSubmit) wgSubmitWord();
  else if (retappedLast && !touchedLetters && FinLitWheelInteraction.shouldEvaluateTap(wgSelectedWord())) wgSubmitWord();   // confirm tap: submit now
  else { wgUpdateSelection(); wgScheduleTapEvaluation(); }   // a tapped word (or a press that missed every letter) waits the same fixed pause
}
function wgRecoverPointer() {
  if (!wgPointerDown) return;
  // Mobile browsers can cancel or drop capture during a perfectly valid wheel
  // gesture. Keep tapped letters and submit a multi-letter swipe instead of
  // erasing the attempt and forcing the player to spell it again.
  wgFinishPointerSelection();
}
function wgCancelPointer() {
  if (!wgPointerDown) return;
  const hadSelection = wgState.selected.length > 0;
  wgResetPointer();
  wgClearSelection();
  if (hadSelection) wgAudio.cancel();
  wgShowWordFeedback("Selection cancelled", "cancelled");
}
function wgResetPointer() {
  const pointerId = wgPointerId;
  wgPointerDown = false; wgPointerId = null; wgRetapLast = false; wgGestureLetters = 0; wgPointerPoint = null;
  if (wgGesture) wgGesture.reset();
  wgGesture = null; wgGeo = null;
  if (pointerId !== null) { try { $("#wgWheel").releasePointerCapture?.(pointerId); } catch (_) {} }
  wgUpdateSelection();
}

function wgAddLetter(btn) {
  const tile = wgTileForButton(btn);
  if (!tile) return;
  const transition = FinLitWheelInteraction.transitionSelection(wgState.selected, tile.id);
  if (transition.action === "ignored") return;
  wgState.selected = transition.selected;
  if (transition.action === "added") { wgGestureLetters++; wgAudio.letter(wgState.selected.length); }
  wgUpdateSelection();
}
function wgUpdateSelection() {
  const buttons = $$("#wgWheel .letter"), selected = new Set(wgState.selected);
  buttons.forEach(button => { const active = selected.has(button.dataset.tileId); button.classList.toggle("selected", active); button.setAttribute("aria-pressed", String(active)); });
  const word = wgSelectedWord();
  if (word) {
    clearTimeout(wgFeedbackTimer);
    // The readout shows only the letters: never anything that depends on the puzzle's answers (BUG-001).
    $("#wgWordReadout").textContent = word;
    $("#wgWordReadout").className = "wg-word-readout building";
  }
  $("#wgClearSelection").classList.toggle("is-visible", !!word);
  const submit = $("#wgSubmitSelection");
  submit.disabled = !word;
  submit.setAttribute("aria-label", word ? `Submit ${word}` : "Submit selected word");
  const svg = $("#wgTrace"), geo = wgPointerDown && wgGeo ? wgGeo : wgMeasureWheel(), svgRect = geo.svgRect;
  svg.setAttribute("viewBox", `0 0 ${svgRect.width || 1} ${svgRect.height || 1}`);
  const points = wgState.selected.map(id => {
    const target = geo.targets.find(item => item.id === id);
    return target ? `${target.x - svgRect.left},${target.y - svgRect.top}` : "";
  }).filter(Boolean);
  if (wgPointerDown && wgPointerPoint) points.push(`${wgPointerPoint.x - svgRect.left},${wgPointerPoint.y - svgRect.top}`);
  const value = points.join(" ");
  $("#wgTraceLine").setAttribute("points", value); $("#wgTraceShadow").setAttribute("points", value);
}
function wgClearSelection({preserveReadout = false} = {}) {
  wgCancelTapEvaluation();
  wgState.selected = [];
  $$("#wgWheel .letter").forEach(b => { b.classList.remove("selected"); b.setAttribute("aria-pressed", "false"); });
  $("#wgTraceLine").setAttribute("points", ""); $("#wgTraceShadow").setAttribute("points", "");
  $("#wgClearSelection").classList.remove("is-visible");
  $("#wgSubmitSelection").disabled = true;
  $("#wgSubmitSelection").setAttribute("aria-label", "Submit selected word");
  if (!preserveReadout) { $("#wgWordReadout").textContent = "Swipe to make a word"; $("#wgWordReadout").className = "wg-word-readout"; }
}
function wgShowWordFeedback(message, status) {
  clearTimeout(wgFeedbackTimer);
  const readout = $("#wgWordReadout");
  readout.textContent = message; readout.className = `wg-word-readout ${status}`;
  wgFeedbackTimer = setTimeout(() => { if (!wgState.selected.length) { readout.textContent = "Swipe to make a word"; readout.className = "wg-word-readout"; } }, 950);
}
function wgSubmitWord() {
  const word = wgSelectedWord(), result = FinLitWheelInteraction.classifyWord(word, wgState.words, wgState.found, wgWordOptions());
  wgClearSelection({preserveReadout:true});
  if (result.status === "empty") return wgClearSelection();
  wgState.tries[word] = (wgState.tries[word] || 0) + 1;
  if (result.status === "duplicate") { wgShowWordFeedback(word, "duplicate"); wgAudio.duplicate(); return toast("Already found"); }
  if (result.status === "target") { const currency = wgIsCurrencyAnswer(word) ? wgCurrencyDefinition() : null; wgShowWordFeedback(currency ? `${word} — ${FinLitCurrencyBonus.NAMES[word] || currency.definition}` : word, "correct"); return wgFoundWord(word); }
  if (result.status === "bonus") {
    // Optional bonus word (e.g. DUE): zero coins, zero XP, not saved, not part of completion (wgState.found is untouched).
    wgState.foundBonus.add(word);
    wgSaveBoard(); learning.persist();
    // The designated currency code is shown with its full currency name; it is recognised once, pays nothing extra and is never required.
    const isCurrency = result.kind === "currency";
    // Its own crossword squares fill, using the normal solved-word rendering (no reward path is touched).
    if (isCurrency && wgState.currencyPlacement?.word === word) { wgState.lastFoundWord = word; wgRenderGrid(); }
    wgShowWordFeedback(isCurrency ? `${result.code} — ${result.currency}` : word, "duplicate");
    wgAudio.duplicate();
    return toast(isCurrency ? `Currency bonus: ${result.code} · ${result.currency}` : "Bonus word — no coins or XP");
  }
  wgShowWordFeedback(word, "invalid");
  wgAudio.wrong();
  toast("Not in this puzzle");
}

function wgFoundWord(word) {
  wgState.found.add(word);
  wgState.lastFoundWord = word;
  const progress = wgProgress();
  const canonical = wgCanonicalRecord();
  const isCurrency = wgIsCurrencyAnswer(word);
  const reward = isCurrency ? wgCurrencyAnswerReward(word, wgRewardRecord(canonical)) : FinLitPuzzleBank.canonicalAnswerReward(wgState.puzzle, word, wgRewardHistory(progress), wgRewardRecord(canonical));
  if (reward.isNewSolve) {
    wgState.puzzleCoins += reward.coins;
    wgState.puzzleXp += reward.xp;
    learning.save.player.coins = (learning.save.player.coins || 0) + reward.coins;
    learning.save.player.xp += reward.xp;
    learning.save.player.level = FinLitLearning.levelForXp(learning.save.player.xp);
    if (reward.historyKey) progress[reward.historyKey].push(word);
    if (reward.termId && !progress.rewardedFinancialTermIds.includes(reward.termId)) progress.rewardedFinancialTermIds.push(reward.termId);
  }
  learning.save.canonicalPuzzleProgress[wgState.puzzle.id] = FinLitPuzzleBank.recordCanonicalAnswer(canonical, word);
  wgSaveBoard();
  window.FinLitOnboarding?.wordFound?.(word);
  if (reward.isNewSolve && (reward.coins > 0 || reward.xp > 0)) window.FinLitOnboarding?.rewardGranted?.();   // one-time coins & XP tip
  const newAchievements = learning.touchActivity();
  learning.persist();
  newAchievements.forEach(a => toast(`${a.title} unlocked: +${a.xp} XP`));
  const term = wgState.byWord[word],termId=reward.termId||term?.termId||term?.id;
  if (wgIsFinancialCategory(reward.category) && termId && (FinLitPuzzleBank.isV3Puzzle?.(wgState.puzzle) || wgState.worldId === "crypto")) learning.recordPuzzleSolved(termId, { solveTimeMs: 0 });
  wgRenderGrid();
  wgUpdateProgress();
  wgUpdateHeader();
  wgUpdateMission();
  wgPlayFoundSound(word, reward);
  wgCelebrateFinancialTerm(reward);
  // Owner request 2026-11-13: coin confetti whenever the key term is found. Visual only; it reads the reward already granted above.
  // Owner decision 2026-11-19: the currency-code answer triggers the same coin confetti.
  if (word === wgState.puzzleModel.anchorWord || isCurrency) window.FinLitCoinConfetti?.burst({ coins: reward.isNewSolve ? reward.coins : 0, from: $("#wgCrossword") });
  if (wgState.found.size < wgState.words.length) celebrate();
  if (wgState.found.size === wgState.words.length) {
    const bankState = wgBankState();
    const currentPuzzleId = wgState.playthrough[wgState.playthroughIndex].id;
    const completedAt = Date.now();
    bankState.puzzleHistory = FinLitPuzzleBank.recordPlaythrough(bankState.puzzleHistory, [currentPuzzleId], completedAt);
    learning.save.canonicalPuzzleProgress[currentPuzzleId] = FinLitPuzzleBank.recordCanonicalCompletion(learning.save.canonicalPuzzleProgress[currentPuzzleId], wgState.worldId, completedAt);
    wgClearBoard(); wgClearBoard(currentPuzzleId);   // a completed puzzle reopens as a fresh replay, as before
    learning.persist();
    window.FinLitUnifiedUI?.afterCompletion();
    wgState.completionSoundKind = wgCompletionSoundKind();
    wgUpdateHeader();
    wgUpdateProgress();
    wgUpdateAssistUi();
    wgShowPuzzleComplete();
  }
}

// Sound tier for a correct word (presentation only; it never changes a reward). A jackpot only plays in a puzzle that is not a replay:
//   last word of a new completion -> the grand jackpot, started once by wgStartVictory (so the key term as the last word never plays a mini first)
//   key financial term            -> mini jackpot
//   other financial word          -> financial chime;  ordinary word -> confirmation
function wgPlayFoundSound(word, reward) {
  const complete = wgState.found.size === wgState.words.length, fresh = !wgState.completedBefore;
  if (complete && fresh) return;
  if (fresh && word === wgState.puzzleModel.anchorWord) {
    wgAudio.miniJackpot();
    toast(`Key term found: ${word}${reward.coins ? ` · +${reward.coins} coins` : ""}`);
    return;
  }
  wgAudio.correct(wgIsFinancialCategory(reward.category) || reward.category === "currency" ? "financial" : "ordinary");
  if (reward.isNewSolve && reward.coins > 0) wgAudio.coinReward({ coins: reward.coins, delay: .2 });
}

// The completion tier is derived only after the current puzzle has been
// recorded. It changes presentation, never unlocks content or grants rewards.
function wgCompletionSoundKind() {
  if (wgState.unified) return "crossword";
  const bank = wgEnsureBank(), history = wgEffectiveHistory(bank);
  const completed = puzzle => Boolean(history[puzzle.id]?.timesPlayed > 0);
  if (bank.length && bank.every(completed)) return "world";
  const level = FinLitPuzzleBank.puzzleLevels(bank, WG_GAMES_PER_LEVEL)[wgState.levelNumber - 1] || [];
  return level.length && level.every(completed) ? "level" : "crossword";
}

// A small coin flight marks a newly rewarded financial concept. The final word
// is excluded because the full puzzle jackpot immediately supplies the larger
// coin celebration. This function only reads the reward already granted above.
function wgCelebrateFinancialTerm(reward) {
  const completesPuzzle = wgState.found.size === wgState.words.length;
  if (completesPuzzle || !reward.isNewSolve || !(wgIsFinancialCategory(reward.category) || reward.category === "currency") || reward.coins <= 0) return;
  wgTermVictory.start({
    kind: "term", newlySolved: true, coins: reward.coins,
    from: $("#wgCrossword"), to: document.querySelector(".wg-currency"),
  });
}

function wgShowPuzzleComplete() {
  const registry = wgAuthoritativeTermRegistry();
  const learningSummary = FinLitPuzzleBank.completionLearningSummary(wgState.puzzle, termId => registry.get(termId));
  const list = $("#wgCompleteTerms"), issueList = $("#wgCompleteReferenceIssues");
  list.innerHTML = "";
  issueList.innerHTML = "";
  learningSummary.terms.forEach(term => {
    const item = document.createElement("div");
    item.className = "wg-complete-term";
    const heading = document.createElement("h4"), definition = document.createElement("p"), origin = document.createElement("small");
    heading.textContent = term.word;
    definition.textContent = term.definition;
    if (term.worldId && term.worldId !== wgState.worldId) {
      origin.textContent = `From ${wgWorldDisplayName(term.worldId)}`;
      item.append(heading, origin, definition);
    } else item.append(heading, definition);
    list.append(item);
  });
  // The currency entry with its country, in the same format (a currency code, not a curriculum term).
  const currency = wgCurrencyDefinition();
  if (currency) {
    const item = document.createElement("div"), heading = document.createElement("h4"), origin = document.createElement("small"), definition = document.createElement("p");
    item.className = "wg-complete-term"; item.dataset.currency = "true";
    heading.textContent = currency.word; origin.textContent = "Currency code"; definition.textContent = currency.definition;
    item.append(heading, origin, definition);
    list.append(item);
  }
  learningSummary.unresolved.forEach(reference => {
    const item = document.createElement("li");
    item.textContent = `${reference.word || "Unknown term"} (${reference.termId || "no permanent ID"}): ${reference.reason}`;
    issueList.append(item);
  });
  $("#wgCompleteReferenceWarning").classList.toggle("hidden", learningSummary.unresolved.length === 0);
  if (learningSummary.unresolved.length) console.error("Completion review has unresolved curriculum references", learningSummary.unresolved);
  $("#wgCompleteCoins").textContent = `+${wgState.puzzleCoins}`;
  $("#wgCompleteXp").textContent = `+${wgState.puzzleXp}`;
  $("#wgCompletePanel").classList.remove("hidden");
  requestAnimationFrame(() => $("#wgCompleteContinue").focus());
  wgStartVictory();
  window.FinLitOnboarding?.levelCompleted?.(wgState.levelNumber, Boolean(wgState.unified));   // one-time worlds & levels tip
}

// Victory celebration (presentation only): it is handed the coins/XP already granted by
// wgFoundWord and never touches the save. It fires once per puzzle render, and only for a
// puzzle that was not completed before; a replay keeps the ordinary per-word feedback.
const wgVictory = FinLitVictory.createController({
  document, window, storage: localStorage,
  audio: {
    play: ({ pings, soundKind = "crossword" } = {}) => ({
      world: wgAudio.worldComplete,
      level: wgAudio.levelComplete,
      crossword: wgAudio.grandJackpot,
    }[soundKind] || wgAudio.grandJackpot)({ coins: pings }),
    stop: () => wgAudio.stopJackpots(), reset: () => {},
  },
});
const wgTermVictory = FinLitVictory.createController({
  document, window, storage: localStorage,
  audio: { play: () => false, stop: () => {}, reset: () => {} },
});
let wgVictoryPulseTimer = null;
function wgSyncSoundToggle() {
  const on = FinLitVictory.loadSoundEnabled(localStorage), button = $("#wgSoundToggle"), header = $("#wgSoundButton");
  const volume = FinLitVictory.loadSoundVolume(localStorage), musicVolume = FinLitVictory.loadMusicVolume(localStorage);
  button.setAttribute("aria-pressed", String(on));
  button.textContent = on ? "🔊 Sound on" : "🔇 Sound off";
  header.setAttribute("aria-pressed", String(on));
  header.setAttribute("aria-label", on ? `Sound on, volume ${volume}%` : "Sound off");
  header.textContent = on ? "🔊" : "🔇";
  [$("#wgVolumeSlider"), $("#wgCompleteVolumeSlider")].forEach(slider => { slider.value = String(volume); slider.disabled = !on; });
  [$("#wgVolumeValue"), $("#wgCompleteVolumeValue")].forEach(value => { value.textContent = `${volume}%`; });
  [$("#wgMusicVolumeSlider"), $("#wgCompleteMusicVolumeSlider")].forEach(slider => { slider.value = String(musicVolume); slider.disabled = !on; });
  [$("#wgMusicVolumeValue"), $("#wgCompleteMusicVolumeValue")].forEach(value => { value.textContent = `${musicVolume}%`; });
  wgSyncMusicToggle();
}
function wgSyncMusicToggle() {
  const on = FinLitVictory.loadMusicEnabled(localStorage);
  [$("#worldMapMusicToggle"), $("#wgMusicToggle")].forEach(button => {
    if (!button) return;
    button.setAttribute("aria-pressed", String(!on));
    button.setAttribute("aria-label", on ? "Mute background music" : "Unmute background music");
    button.title = on ? "Mute background music" : "Unmute background music";
    button.textContent = on ? "🔊" : "🔇";
    button.classList.toggle("is-muted", !on);
  });
}
function wgToggleMusic() {
  const next = !FinLitVictory.loadMusicEnabled(localStorage);
  FinLitVictory.saveMusicEnabled(localStorage, next);
  if (next) {
    wgAudio.unlock();
    wgAudio.setMusicVolume(FinLitVictory.loadMusicVolume(localStorage) / 100);
    wgAudio.startMusic();
  } else wgAudio.setMusicVolume(0);
  wgSyncMusicToggle();
}
function wgToggleSound() {
  const next = !FinLitVictory.loadSoundEnabled(localStorage);
  FinLitVictory.saveSoundEnabled(localStorage, next);
  if (!next) { wgVictory.stopSound(); wgAudio.stop(); } else { wgAudio.unlock(); wgAudio.startMusic(); wgAudio.correct("ordinary"); }
  wgSyncSoundToggle();
}
function wgSetSoundVolume(event) {
  const volume = FinLitVictory.clampVolume(event.currentTarget.value);
  FinLitVictory.saveSoundVolume(localStorage, volume);
  wgAudio.setVolume(volume / 100);
  wgSyncSoundToggle();
}
function wgSetMusicVolume(event) {
  const volume = FinLitVictory.clampVolume(event.currentTarget.value);
  FinLitVictory.saveMusicVolume(localStorage, volume);
  wgAudio.setMusicVolume(FinLitVictory.loadMusicEnabled(localStorage) ? volume / 100 : 0);
  wgSyncSoundToggle();
}
function wgEndVictoryUi() {
  $("#wgCelebrateSkip").hidden = true;
  clearTimeout(wgVictoryPulseTimer);
  document.querySelector(".wg-currency")?.classList.remove("vc-pulse");
}
function wgSkipVictory() { wgVictory.skip(); wgEndVictoryUi(); }
function wgStartVictory() {
  if (wgState.victoryShown) return;
  wgState.victoryShown = true;
  const newlyCompleted = !wgState.completedBefore;
  wgSyncSoundToggle();
  const result = wgVictory.start({
    coins: wgState.puzzleCoins, xp: wgState.puzzleXp, newlyCompleted, soundKind: wgState.completionSoundKind,
    from: $("#wgCompleteCoins"), to: document.querySelector(".wg-currency"),
    onDone: wgEndVictoryUi,
  });
  const note = $("#wgCompleteAnnouncement");
  note.textContent = "";
  setTimeout(() => { note.textContent = result.announcement; }, 60);
  if (!newlyCompleted) celebrate();
  if (result.running) {
    $("#wgCelebrateSkip").hidden = false;
    wgVictoryPulseTimer = setTimeout(() => {
      const currency = document.querySelector(".wg-currency");
      if (wgVictory.isRunning() && currency) { currency.classList.add("vc-pulse"); setTimeout(() => currency.classList.remove("vc-pulse"), 700); }
    }, 1300);
  }
}
function wgContinueAfterComplete() {
  wgSkipVictory();
  $("#wgCompletePanel").classList.add("hidden");
  if (wgState.unified) { wgOpenUnifiedMap(); return; }
  wgState.playthroughIndex++;
  if (wgState.playthroughIndex < wgState.playthrough.length) {
    wgRenderPuzzle();
  } else {
    const bankState = wgBankState();
    bankState.lastPlaythrough = wgState.playthrough.map(p => p.id);
    learning.persist();
    wgShowLevelSelect();
  }
}

function wgUpdateProgress() {
  const bank = wgEnsureBank();
  const history = wgEffectiveHistory(bank);
  const progress = typeof FinLitPuzzleBank.puzzleProgress === "function"
    ? FinLitPuzzleBank.puzzleProgress(bank, history)
    : { completed: bank.filter(puzzle => history[puzzle.id] && history[puzzle.id].timesPlayed > 0).length, total: bank.length };
  const total = progress.total;
  const solved = progress.completed;
  $("#wgWordsSolved").textContent = solved;
  $("#wgWordsTotal").textContent = total;
  $("#wgWordsBar").style.width = `${Math.min(100, (solved / total) * 100)}%`;
  if (wgState.unified) window.FinLitUnifiedUI?.decorateHeader();
}

function wgUpdateMission() {
  const anchor = wgState.puzzleModel.anchorWord;
  const nextWord = !wgState.found.has(anchor) ? anchor : wgState.words.find(w => !wgState.found.has(w));
  if (!nextWord) return;
  const term = wgState.byWord[nextWord];
  if (wgIsCurrencyAnswer(nextWord)) return wgUpdateCurrencyMission(nextWord);
  const reward = FinLitPuzzleBank.canonicalAnswerReward(wgState.puzzle, nextWord, wgRewardHistory(wgProgress()), wgRewardRecord(wgCanonicalRecord()));
  const revealed = wgState.revealed.has(nextWord);
  const answer = wgState.puzzleModel.answers?.find(item=>item.word===nextWord),isAnchor=nextWord===anchor,isFinancial=answer?wgIsFinancialCategory(answer.category):(!wgState.puzzleModel.expanded||isAnchor),presentation=FinLitPuzzleBank.answerPresentation?.(answer||(!isFinancial?{word:nextWord,category:"support"}:null));
  $("#wgMissionWord").textContent = presentation?.heading || (revealed ? (nextWord.charAt(0) + nextWord.slice(1).toLowerCase()) : wgHintPattern(nextWord));
  $("#wgMissionDefinition").textContent = presentation?.instruction || (isAnchor
    ? (revealed ? (answer?.definition || term?.definition || wgState.puzzleModel.definition) : "Solve the financial term on the wheel, or tap Hint below to reveal it and its definition.")
    : isFinancial
      ? (revealed ? (answer?.definition || term?.definition || "Financial term") : "Solve this secondary financial term to reveal its definition.")
      : "Solve this word to help complete the crossword.");
  const missionCard=$("#wgMissionCard"),missionReward=$("#wgMissionReward");
  missionCard.classList.toggle("non-financial",Boolean(presentation));
  missionReward.classList.toggle("non-financial",Boolean(presentation));
  $("#wgMissionRewardLabel").textContent=presentation?.reward||"REWARD";
  if(presentation)missionCard.setAttribute("aria-label",presentation.accessibilityLabel);else missionCard.removeAttribute("aria-label");
  $("#wgMissionCoins").textContent = `+${reward.coins}`;
  $("#wgMissionXp").textContent = `+${reward.xp}`;
  const remaining = wgState.words.length - wgState.found.size;
  $("#wgMissionCount").textContent = `${remaining} left`;
}

// Mission for the currency-code answer (same mission card, financial styling): pattern, country once revealed, reward, count.
function wgUpdateCurrencyMission(word) {
  const reward = wgCurrencyAnswerReward(word, wgRewardRecord(wgCanonicalRecord())), currency = wgCurrencyDefinition(), revealed = wgState.revealed.has(word);
  $("#wgMissionWord").textContent = revealed ? word : wgHintPattern(word);
  $("#wgMissionDefinition").textContent = revealed && currency ? currency.definition : "Solve this currency code to reveal its country.";
  const missionCard = $("#wgMissionCard"), missionReward = $("#wgMissionReward");
  missionCard.classList.remove("non-financial"); missionReward.classList.remove("non-financial");
  $("#wgMissionRewardLabel").textContent = "REWARD"; missionCard.removeAttribute("aria-label");
  $("#wgMissionCoins").textContent = `+${reward.coins}`;
  $("#wgMissionXp").textContent = `+${reward.xp}`;
  $("#wgMissionCount").textContent = `${wgState.words.length - wgState.found.size} left`;
}

function wgUpdateHeader() {
  const player = learning.save.player;
  $("#wgCoins").textContent = player.coins || 0;
  $("#wgXp").textContent = player.xp;
  $("#wgGems").textContent = player.gems || 0;
  $("#wgLevelLabel").textContent = `PLAYER LEVEL ${FinLitLearning.levelForXp(player.xp)}`;
  const xpIntoLevel = FinLitLearning.xpIntoLevel(player.xp);
  $("#wgLevelBar").style.width = `${(xpIntoLevel / FinLitLearning.XP_PER_LEVEL) * 100}%`;
  $("#wgLevelXpText").textContent = `${xpIntoLevel} / ${FinLitLearning.XP_PER_LEVEL} XP`;
  $("#wgStreak").textContent = player.streak;
  // Daily progress = puzzles COMPLETED today (player's local day), counted from the
  // completion history the game already records. The goal is one full playthrough
  // (the 5 puzzles every world draws per playthrough), not a made-up unit count.
  const todayCount = learning.dailyPuzzleProgress().count;
  const dailyGoal = WG_DAILY_PUZZLE_GOAL;
  $("#wgDailyProgress").textContent = `${Math.min(todayCount, dailyGoal)} / ${dailyGoal}`;
  const dots = $("#wgDailyDots");
  dots.innerHTML = "";
  for (let i = 0; i < dailyGoal; i++) { const dot = document.createElement("span"); dot.className = i < todayCount ? "done" : ""; dots.append(dot); }
  wgUpdateAssistUi();
}

function wgShuffle() {
  const focusedTileId = document.activeElement?.dataset?.tileId;
  wgResetPointer();
  wgClearSelection();
  wgState.wheelTiles = FinLitWheelInteraction.shuffledOrder(wgState.wheelTiles, shuffled);
  $("#wgWheel").classList.add("is-shuffling");
  wgPositionWheelTiles(true);
  setTimeout(() => $("#wgWheel").classList.remove("is-shuffling"), 520);
  if (focusedTileId) document.querySelector(`#wgWheel .letter[data-tile-id="${focusedTileId}"]`)?.focus({preventScroll:true});
}

function wgUpdateAssistUi() {
  const freePractice = wgIsTutorialLevel();
  const hintCost = wgGovernedHintCost(freePractice, WG_LETTER_HINT_COST);
  const revealCost = wgGovernedHintCost(freePractice, WG_FULL_REVEAL_COST);
  $("#wgHintCost").textContent = freePractice ? "∞ HINTS" : hintCost;
  $("#wgRevealCost").textContent = freePractice ? "FREE" : revealCost;
  $("#wgHintButton").disabled = !wgCanAffordHint(learning.save.player.coins, hintCost);
  $("#wgNavHint").disabled = !wgCanAffordHint(learning.save.player.coins, revealCost);
  const notice = $("#wgPracticeNotice");
  if (notice) notice.classList.toggle("hidden", !freePractice);
}

function wgHint() {
  const freePractice = wgIsTutorialLevel();
  const cost = wgGovernedHintCost(freePractice, WG_LETTER_HINT_COST);
  const unfinished = wgState.words.filter(word => !wgState.found.has(word) && wgHintPattern(word).replace(/\s/g, "").includes("_"));
  if (!unfinished.length) return toast("Every available letter is already revealed");
  const word = unfinished[0];
  const index = [...word].findIndex((_, i) => !wgIsLetterVisible(word, i));
  if (index < 0) return toast("Every available letter is already revealed");
  if (cost && !learning.spendCoins(cost)) return toast("Not enough coins for a hint");
  wgState.hints.add(`${word}:${index}`);
  wgSaveBoard(); learning.persist();
  wgRenderGrid();
  wgUpdateHeader();
  wgUpdateMission();
  const answer=wgState.puzzleModel.answers?.find(item=>item.word===word),presentation=FinLitPuzzleBank.answerPresentation?.(answer||{word,category:word===wgState.puzzleModel.anchorWord?"financial":"support"});
  toast(`${presentation?presentation.hintPrefix:"Hint"}: ${word[index]} is letter ${index + 1} of a ${word.length}-letter word`);
}

function wgRevealFull() {
  const freePractice = wgIsTutorialLevel();
  const cost = wgGovernedHintCost(freePractice, WG_FULL_REVEAL_COST);
  const nextWord = wgState.words.find(w => !wgState.found.has(w));
  if (!nextWord) return;
  if (wgState.revealed.has(nextWord)) return toast("Already revealed");
  if (cost && !learning.spendCoins(cost)) return toast(`Not enough coins — full reveal costs ${cost}`);
  wgState.revealed.add(nextWord);
  wgSaveBoard(); learning.persist();
  wgUpdateHeader();
  wgUpdateMission();
  const answer = wgState.puzzleModel.answers?.find(item=>item.word===nextWord),presentation=FinLitPuzzleBank.answerPresentation?.(answer||{word:nextWord,category:nextWord===wgState.puzzleModel.anchorWord?"financial":"support"});
  toast(wgIsCurrencyAnswer(nextWord) ? "Currency code and country revealed" : (answer&&wgIsFinancialCategory(answer.category))||nextWord===wgState.puzzleModel.anchorWord ? "Financial term and definition revealed" : presentation?.revealMessage||"Word revealed");
}

function wgShowDefinitions() { wgRenderDefinitionsList(); $("#wgDefinitionsPanel").classList.remove("hidden"); }
function wgHideDefinitions() { $("#wgDefinitionsPanel").classList.add("hidden"); }

const wgWheelElement = $("#wgWheel");
// Prevent the browser's translucent native drag image / text selection from
// following the pointer instead of the game's own trace line.
wgWheelElement.addEventListener("dragstart", event => event.preventDefault());
wgWheelElement.addEventListener("selectstart", event => event.preventDefault());
wgWheelElement.addEventListener("contextmenu", event => event.preventDefault());
wgWheelElement.addEventListener("pointerdown", wgBeginPointer);
wgWheelElement.addEventListener("pointermove", wgMovePointer);
wgWheelElement.addEventListener("pointerup", wgEndPointer);
wgWheelElement.addEventListener("pointercancel", wgRecoverPointer);
wgWheelElement.addEventListener("lostpointercapture", wgRecoverPointer);
wgWheelElement.addEventListener("click", event => {
  const button = event.target.closest(".letter");
  if (!button || event.detail !== 0) return;
  wgAddLetter(button);
  wgScheduleTapEvaluation();
});
wgWheelElement.addEventListener("keydown", event => {
  const button = event.target.closest(".letter"), buttons = $$("#wgWheel .letter");
  if (event.key === "Escape") { event.preventDefault(); const hadSelection = wgState.selected.length > 0; wgClearSelection(); if (hadSelection) wgAudio.cancel(); return; }
  if (event.key === "Backspace" && wgState.selected.length) { event.preventDefault(); wgState.selected.pop(); wgUpdateSelection(); wgScheduleTapEvaluation(); return; }
  if (event.key === "Enter" && wgState.selected.length) { event.preventDefault(); wgSubmitWord(); return; }
  if (button && event.key === " " && wgState.selected.at(-1) === button.dataset.tileId && FinLitWheelInteraction.shouldEvaluateTap(wgSelectedWord())) { event.preventDefault(); wgSubmitWord(); return; }
  if (!button || !["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(event.key)) return;
  event.preventDefault();
  const current = wgState.wheelTiles.findIndex(tile => tile.id === button.dataset.tileId);
  const delta = event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 1;
  const nextTile = wgState.wheelTiles[(current + delta + wgState.wheelTiles.length) % wgState.wheelTiles.length];
  buttons.find(item => item.dataset.tileId === nextTile.id)?.focus();
});
window.addEventListener("blur", wgCancelPointer);
if (typeof ResizeObserver === "function") new ResizeObserver(() => wgUpdateSelection()).observe($("#wgWheel"));
else window.addEventListener("resize", wgUpdateSelection);

$("#wgBack").onclick = wgBackFromWorldGame;
$("#wgBrandLogo").onclick = wgHome;
$("#wgSettingsButton").onclick = toggleTheme;
$("#wgNavShuffle").onclick = wgShuffle;
$("#wgHintButton").onclick = wgHint;
$("#wgNavHint").onclick = wgRevealFull;
$("#wgDefinitionsButton").onclick = wgShowDefinitions;
$("#wgClearSelection").onclick = () => { const hadSelection = wgState.selected.length > 0; wgClearSelection(); if (hadSelection) wgAudio.cancel(); };
$("#wgSubmitSelection").onclick = () => { if (wgState.selected.length) wgSubmitWord(); };
$("#wgDefinitionsClose").onclick = wgHideDefinitions;
$("#wgCompleteContinue").onclick = wgContinueAfterComplete;
$("#wgCompleteCurrencyRush").onclick = () => window.openCurrencyRush?.({ source: "crossword-bonus", stage: 1 });
$("#wgCelebrateSkip").onclick = wgSkipVictory;
$("#wgSoundToggle").onclick = wgToggleSound;
$("#wgSoundButton").onclick = wgToggleSound;
$("#worldMapMusicToggle").onclick = wgToggleMusic;
$("#wgMusicToggle").onclick = wgToggleMusic;
$("#wgVolumeSlider").oninput = wgSetSoundVolume;
$("#wgCompleteVolumeSlider").oninput = wgSetSoundVolume;
$("#wgMusicVolumeSlider").oninput = wgSetMusicVolume;
$("#wgCompleteMusicVolumeSlider").oninput = wgSetMusicVolume;
document.addEventListener("keydown", event => { if (event.key === "Escape" && wgVictory.isRunning()) { event.preventDefault(); wgSkipVictory(); } });
wgSyncSoundToggle();
window.FinLitMusic = {
  enterJourney() {
    wgSyncMusicToggle();
    wgAudio.startMusic();
  },
  sync: wgSyncMusicToggle,
};
// Presentation-only bridge for isolated bonus games. It reuses the single
// AudioContext and the player's existing effects/music preferences, while
// exposing no learning save, coin, XP, achievement, or progression methods.
window.FinLitBonusAudio = {
  unlock: () => wgAudio.unlock(),
  startMusic: () => wgAudio.startMusic(),
  letter: position => wgAudio.letter(position),
  correct: () => wgAudio.correct("financial"),
  wrong: () => wgAudio.wrong(),
  duplicate: () => wgAudio.duplicate(),
  cancel: () => wgAudio.cancel(),
  coin: () => wgAudio.coinReward({ coins: 100 }),
  complete: () => wgAudio.levelComplete({ coins: 0 }),
  isMusicEnabled: () => FinLitVictory.loadMusicEnabled(localStorage),
  toggleMusic: () => { wgToggleMusic(); return FinLitVictory.loadMusicEnabled(localStorage); },
};
$("#wgNavJourney").onclick = wgShowLevelSelect;
$("#wgNavPause").onclick = wgHome;

$("#wgHintCost").textContent = WG_LETTER_HINT_COST;
$("#wgRevealCost").textContent = WG_FULL_REVEAL_COST;

// ---- Development-only unified levels (Phase 3A). Off by default; never active in production or native builds. ----
// The flag only exists on a local development host, and the unified modules are loaded on demand and are not part of
// index.html, scripts/build-www.sh or the iOS bundle, so a production build cannot turn this on even if the flag is set.
// It is unrelated to Premium or any purchase state.
function fqUnifiedDevEnabled() {
  try {
    const host = location.hostname, local = host === "localhost" || host === "127.0.0.1" || host === "[::1]" || host.endsWith(".localhost");
    if (!local || window.Capacitor || location.protocol === "capacitor:") return false;
    const key = "finlit.dev.unifiedLevels", query = new URLSearchParams(location.search).get("unifiedLevels");
    if (query === "dev") { try { sessionStorage.setItem(key, "1"); } catch (e) {} return true; }
    if (query === "off") { try { sessionStorage.removeItem(key); } catch (e) {} return false; }
    try { return sessionStorage.getItem(key) === "1"; } catch (e) { return false; }
  } catch (e) { return false; }
}
// Gated candidate (dev only, off by default): main-levels sequenceVersion 2 with the nine approved development puzzles.
// Requires the unified dev flag AND ?unifiedGated=v2 (or its session flag). The production release gate stays closed (v2-only).
let wgGatedLibrary = null;
function fqUnifiedGatedEnabled() {
  try {
    if (!fqUnifiedDevEnabled()) return false;
    const key = "finlit.dev.unifiedGated", query = new URLSearchParams(location.search).get("unifiedGated");
    if (query === "v2") { try { sessionStorage.setItem(key, "1"); } catch (e) {} return true; }
    if (query === "off") { try { sessionStorage.removeItem(key); } catch (e) {} return false; }
    try { return sessionStorage.getItem(key) === "1"; } catch (e) { return false; }
  } catch (e) { return false; }
}
// Opens the next unfinished level directly (no map or selection page). When every level is complete the player stays on the hub.
function wgOpenUnifiedMap() {
  const next = window.FinLitUnifiedUI?.nextLevel?.();
  if (!next) { toast("You have completed every level"); wgReturnToWorldSelect(); return; }
  $("#app").classList.remove("journey-mode");
  wgBuildCanonicalLibrary();
  wgOpenUnifiedPuzzle(next.puzzleId, next.level);
  wgAudio.startMusic();
}
function wgOpenUnifiedPuzzle(puzzleId, levelNumber) {
  const puzzle = wgBuildCanonicalLibrary().get(puzzleId) || (wgGatedLibrary && wgGatedLibrary.get(puzzleId));
  if (!puzzle || !window.FinLitUnifiedUI?.canLaunch(puzzleId)) return toast("That level is not available yet");
  wgState.unified = true;
  wgState.worldId = puzzle.worldId;
  wgApplyWorldBackground(puzzle.worldId);
  wgState.levelNumber = levelNumber;
  wgState.playthrough = [wgCloneBankPuzzle(puzzle)];
  wgState.playthroughIndex = 0;
  hideAllScreens();
  $("#worldGameScreen").classList.remove("hidden");
  $("#wgLevelSelect").classList.add("hidden");
  $("#wgPuzzleExperience").classList.remove("hidden");
  wgRenderPuzzle();
  FinLitUnifiedUI.decorateHeader();
  wgUpdateHeader();
  fqSession.set({ screen: "play", puzzleId, level: levelNumber });
  window.scrollTo(0, 0);
}
// ---- Development-only prototype-12 (Checkpoint 10). Two puzzles, explicit ?prototype=12 flag, local development host only. ----
// Prototype progress lives in a throwaway save kept in sessionStorage under its own key. The real save in localStorage is
// never read for prototype progress and never written by prototype play. Not loaded by index.html, the build or the iOS bundle.
function fqPrototype12Enabled() {
  try {
    const host = location.hostname, local = host === "localhost" || host === "127.0.0.1" || host === "[::1]" || host.endsWith(".localhost");
    if (!local || window.Capacitor || location.protocol === "capacitor:") return false;
    const key = "finlit.dev.prototype12", query = new URLSearchParams(location.search).get("prototype");
    if (query === "12") { try { sessionStorage.setItem(key, "1"); } catch (e) {} return true; }
    if (query === "off") { try { sessionStorage.removeItem(key); } catch (e) {} return false; }
    try { return sessionStorage.getItem(key) === "1"; } catch (e) { return false; }
  } catch (e) { return false; }
}
const FQ_PROTOTYPE_SAVE_KEY = "finlit.prototype12.save";
let wgPrototypeLibrary = null;
function fqPrototypeIsolateSave() {
  const real = JSON.stringify(learning.save.canonicalPuzzleProgress || {}), hasRealProgress = Object.keys(learning.save.canonicalPuzzleProgress || {}).length > 0 || (learning.save.player && learning.save.player.xp > 0);
  const store = { getItem: key => sessionStorage.getItem(key), setItem: (key, value) => sessionStorage.setItem(key, value), removeItem: key => sessionStorage.removeItem(key) };
  // a separate engine over a namespaced sessionStorage key supplies a fresh save; the real engine only has its storage and save swapped
  const namespaced = { getItem: () => store.getItem(FQ_PROTOTYPE_SAVE_KEY), setItem: (key, value) => store.setItem(FQ_PROTOTYPE_SAVE_KEY, value), removeItem: () => store.removeItem(FQ_PROTOTYPE_SAVE_KEY) };
  const fresh = new FinLitLearning.LearningEngine({ terms: [], storage: namespaced });
  learning.storage = namespaced;
  learning.save = fresh.save;
  learning.save.prototypeThrowaway = true;
  learning.persist();
  return { hadRealProgress: hasRealProgress, realBytes: real.length };
}
function wgOpenPrototypePuzzle(puzzleId, levelNumber) {
  const puzzle = wgPrototypeLibrary && wgPrototypeLibrary.get(puzzleId);
  if (!puzzle || !window.FinLitUnifiedUI?.canLaunch(puzzleId)) return toast("That level is not available yet");
  wgBuildCanonicalLibrary();
  wgState.unified = true;
  wgState.worldId = puzzle.worldId;
  wgApplyWorldBackground(puzzle.worldId);
  wgState.levelNumber = levelNumber;
  wgState.playthrough = [wgCloneBankPuzzle(puzzle)];
  wgState.playthroughIndex = 0;
  hideAllScreens();
  $("#worldGameScreen").classList.remove("hidden");
  $("#wgLevelSelect").classList.add("hidden");
  $("#wgPuzzleExperience").classList.remove("hidden");
  wgRenderPuzzle();
  FinLitUnifiedUI.decorateHeader();
  wgUpdateHeader();
  window.scrollTo(0, 0);
}
if (fqPrototype12Enabled()) {
  const base = location.pathname.replace(/[^/]*$/, "");
  const load = src => new Promise((resolve, reject) => { const el = document.createElement("script"); el.src = base + src; el.onload = resolve; el.onerror = () => reject(new Error(src)); document.head.append(el); });
  const css = document.createElement("link"); css.rel = "stylesheet"; css.href = base + "unified-levels-dev.css"; document.head.append(css);
  const json = path => fetch(base + path).then(response => { if (!response.ok) throw new Error(path); return response.json(); });
  fqPrototypeIsolateSave();
  Promise.all(["src/unified-progress.js", "src/unified-sequence.js", "src/composition-rules.js", "src/unified-prototype-loader.js", "src/unified-levels-ui.js"].map(src => load(src)))
    .then(() => Promise.all([json("content/unified-prototype-12-dev.json"), json("content/unified-prototype-12-puzzles-dev.json"), json("content/unified-prototype-12-whitelist-dev.json")]))
    .then(([manifest, puzzleFile, whitelist]) => {
      const canonicalIds = new Set(window.FINLIT_SHARED_PUZZLE_LIBRARY_2027.canonicalPuzzleIndex.map(item => item.id));
      const canForm = (word, letters) => { const pool = [...letters]; return [...word].every(ch => { const i = pool.indexOf(ch); if (i < 0) return false; pool.splice(i, 1); return true; }); };
      const result = FinLitUnifiedPrototypeLoader.load({ manifest, puzzleFile, whitelist, canonicalIds }, { Sequence: FinLitUnifiedSequence, Rules: FinLitCompositionRules, canFormFn: canForm, validateCrosswordLayoutFn: FinLitGameEngine.validateCrosswordLayout });
      if (!result.ok) throw new Error("prototype-12 validation failed: " + result.errors.join("; "));
      wgPrototypeLibrary = result.library;
      // prototype key terms that no canonical puzzle uses still need an in-memory term record so mastery works; this touches only the throwaway engine
      learning.registerTerms(FinLitV3PuzzleSlate.financialLearningTerms([...wgPrototypeLibrary.values()]));
      FinLitUnifiedUI.mount({
        document, progress: FinLitUnifiedProgress, manifest,
        bridge: { save: () => { if (!FinLitUnifiedPrototypeLoader.isThrowaway(learning.save)) throw new Error("prototype-12 requires the throwaway save"); return learning.save; }, persist: () => learning.persist(), now: () => new Date().toISOString(), open: wgOpenPrototypePuzzle, openMap: wgOpenUnifiedMap },
      });
      window.__finlitPrototype12 = { ready: true, puzzles: [...wgPrototypeLibrary.keys()] };
    })
    .catch(error => { console.warn("Prototype-12 unavailable", error.message); window.__finlitPrototype12 = { ready: false, error: error.message }; });
} else if (fqUnifiedDevEnabled()) {
  const base = location.pathname.replace(/[^/]*$/, "");
  const load = src => new Promise((resolve, reject) => { const el = document.createElement("script"); el.src = base + src; el.onload = resolve; el.onerror = () => reject(new Error(src)); document.head.append(el); });
  const css = document.createElement("link"); css.rel = "stylesheet"; css.href = base + "unified-levels-dev.css"; document.head.append(css);
  const gated = fqUnifiedGatedEnabled();
  const json = path => fetch(base + path).then(response => { if (!response.ok) throw new Error(path); return response.json(); });
  ["src/unified-progress.js", "src/unified-sequence.js", "content/unified-sequence-dev.js", ...(gated ? ["src/composition-rules.js", "src/unified-prototype-loader.js", "content/unified-sequence-v2-gated-dev.js"] : []), "src/unified-levels-ui.js"].reduce((chain, src) => chain.then(() => load(src)), Promise.resolve())
    .then(() => {
      if (!gated) return FinLitUnifiedSequenceDev;
      // any validation failure falls back to the unchanged 58-level sequence; the gated levels simply do not appear
      return Promise.all([json("content/unified-prototype-12-puzzles-dev.json"), json("content/unified-prototype-12-whitelist-dev.json")]).then(([puzzleFile, whitelist]) => {
        const canonicalIds = new Set(window.FINLIT_SHARED_PUZZLE_LIBRARY_2027.canonicalPuzzleIndex.map(item => item.id));
        const canForm = (word, letters) => { const pool = [...letters]; return [...word].every(ch => { const i = pool.indexOf(ch); if (i < 0) return false; pool.splice(i, 1); return true; }); };
        const result = FinLitUnifiedPrototypeLoader.loadGated({ manifest: FinLitUnifiedSequenceGatedDev, previousManifest: FinLitUnifiedSequenceDev, puzzleFile, whitelist, canonicalIds }, { Sequence: FinLitUnifiedSequence, Rules: FinLitCompositionRules, canFormFn: canForm, validateCrosswordLayoutFn: FinLitGameEngine.validateCrosswordLayout });
        if (!result.ok) throw new Error("gated validation failed: " + result.errors.join("; "));
        wgGatedLibrary = result.library;
        wgBuildCanonicalLibrary();
        learning.registerTerms(FinLitV3PuzzleSlate.financialLearningTerms([...wgGatedLibrary.values()]));
        window.__finlitGatedLevels = { ready: true, puzzles: [...wgGatedLibrary.keys()] };
        return FinLitUnifiedSequenceGatedDev;
      }).catch(error => { console.warn("Gated levels unavailable; using the 58-level sequence:", error.message); window.__finlitGatedLevels = { ready: false, error: error.message }; return FinLitUnifiedSequenceDev; });
    })
    .then(manifest => FinLitUnifiedUI.mount({
      document, progress: FinLitUnifiedProgress, manifest,
      bridge: { save: () => learning.save, persist: () => learning.persist(), now: () => new Date().toISOString(), open: wgOpenUnifiedPuzzle, openMap: wgOpenUnifiedMap },
    }))
    .catch(error => console.warn("Unified levels unavailable", error.message));
} else if (window.FinLitUnifiedLevelsV2 && window.FinLitUnifiedUI && window.FinLitUnifiedProgress && window.FinLitUnifiedSequence && window.FinLitUnifiedPrototypeLoader && window.FinLitUnifiedRelease && window.FinLitCompositionRules && window.FinLitSha256) {
  // Production: main-levels sequenceVersion 2 (61 levels). The release validation runs at startup (nine upgraded puzzles under v2/v3
  // release rules, 52 legacy puzzles against the frozen baseline by ID, anchor and content hash). Any failure leaves the existing
  // level flow exactly as it was. Saves stay version 4; progress is the additive unifiedProgress block.
  try {
    const canonical = wgBuildCanonicalLibrary();
    const canForm = (word, letters) => { const pool = [...letters]; return [...word].every(ch => { const i = pool.indexOf(ch); if (i < 0) return false; pool.splice(i, 1); return true; }); };
    const result = FinLitUnifiedPrototypeLoader.loadRelease({ levels: FinLitUnifiedLevelsV2, canonicalPuzzles: canonical, canonicalIds: new Set(canonical.keys()), sha256: FinLitSha256.hex }, { Sequence: FinLitUnifiedSequence, Rules: FinLitCompositionRules, Release: FinLitUnifiedRelease, canFormFn: canForm, validateCrosswordLayoutFn: FinLitGameEngine.validateCrosswordLayout });
    if (!result.ok) throw new Error("release validation failed: " + result.errors.slice(0, 3).join("; "));
    wgGatedLibrary = result.library;
    learning.registerTerms(FinLitV3PuzzleSlate.financialLearningTerms([...wgGatedLibrary.values()]));
    window.__finlitUnifiedLevels = { ready: true, levels: FinLitUnifiedLevelsV2.manifest.entries.length, summary: result.summary };
    FinLitUnifiedUI.mount({
      document, progress: FinLitUnifiedProgress, manifest: FinLitUnifiedLevelsV2.manifest,
      bridge: { save: () => learning.save, persist: () => learning.persist(), now: () => new Date().toISOString(), open: wgOpenUnifiedPuzzle, openMap: wgOpenUnifiedMap },
    });
  } catch (error) { console.warn("Unified levels unavailable; using the existing level flow:", error.message); window.__finlitUnifiedLevels = { ready: false, error: error.message }; }
}

// First-time tutorial, one-time tips and Help (src/onboarding.js): reads and writes only save.onboarding.
window.FinLitOnboarding?.mount?.({ getSave: () => learning.save, persist: () => learning.persist() });

// Initial screen. With unified levels the welcome page is the single hub: a new browser session always starts there, and a refresh
// restores the current screen (gameplay, Bonus Games, Learning Quests or My Progress) from sessionStorage. Without unified levels the
// original behavior is unchanged: first-time players see Welcome once, everyone else lands on World Selection.
if (fqUnifiedHub()) {
  const saved = fqSession.get() || {};
  if (window.location.hash === "#bonus-games" || saved.screen === "games") showJourneySection("games");
  else if (saved.screen === "learning") showJourneySection("learning");
  else if (saved.screen === "progress") showDashboard();
  else if (saved.screen === "play" && saved.puzzleId && FinLitUnifiedUI.canLaunch(saved.puzzleId)) {
    $("#app").classList.remove("journey-mode");
    wgBuildCanonicalLibrary();
    wgOpenUnifiedPuzzle(saved.puzzleId, saved.level);
  } else showWelcome();
} else if (!localStorage.getItem("finlitQuest.onboarded")) {
  showWelcome();
} else {
  showWorldSelect();
  // Return links from Financial City / DeFi Tower land on the Bonus Games tab.
  if (window.location.hash === "#bonus-games") renderWorldJourneyMap("games");
}
