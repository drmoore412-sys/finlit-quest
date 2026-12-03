#!/bin/sh
# Assembles the minimal runtime bundle Capacitor packages into the native app
# (www/). This is NOT a build step in the "compile/transpile" sense — the app
# has none — it's just copying exactly the files index.html/manifest actually
# reference, so the shipped app doesn't also carry tests/, docs/, scripts/,
# the git history, or the multi-MB raw brand source PNGs. The web deployment
# (GitHub Pages) keeps serving the full repo as it already does; this bundle
# is native-app-specific.
set -eu
ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
WWW="$ROOT/www"

rm -rf "$WWW"
mkdir -p "$WWW"

copy() {
  mkdir -p "$WWW/$(dirname "$1")"
  cp "$ROOT/$1" "$WWW/$1"
}

# Entry point + manifest
copy index.html
copy manifest.webmanifest

# Standalone legal/support pages, linked from the Welcome screen footer
copy privacy.html
copy terms.html
copy support.html

# Standalone bonus games (financial-city.html, defi-tower.*, assets/financial-city, assets/defi-tower) are
# deliberately NOT bundled: they are educational drafts, and the owner approved (2026-12-03) shipping the iOS app
# without them. Their Bonus Arcade cards are hidden in the app by src/mobile-polish.js + mobile-polish.css.
# The website still serves them from the repo.

# Stylesheets
for f in design-tokens.css styles.css hints.css premium.css learning-engine.css micro-lessons.css journey.css workbook-engine.css word-game.css currency-rush.css mobile-polish.css onboarding.css unified-levels-dev.css; do
  copy "$f"
done

# Scripts (page-level)
for f in app.js learning-engine.js word-game-app.js workbook-app.js; do
  copy "$f"
done

# Scripts (src/ pure modules actually referenced by index.html)
for f in src/onboarding.js src/content-validator.js src/game-engine.js src/wheel-interaction.js src/universal-vocabulary.js src/currency-bonus.js src/puzzle-bank-engine.js src/v3-puzzle-slate.js src/game-audio.js src/victory-celebration.js src/currency-rush.js src/mobile-polish.js src/dense-grid-zoom.js src/unified-progress.js src/unified-sequence.js src/composition-rules.js src/sha256.js src/unified-release.js src/unified-prototype-loader.js src/unified-levels-ui.js src/workbook-engine.js src/world-loader.js; do
  copy "$f"
done

# Content + world + curriculum runtime data
for f in content/world-definitions-2027.js content/2027-new-world-terms.js content/2027-new-world-puzzle-banks.js content/shared-puzzle-library-2027.js content/answer-expansion-v1.js content/universal-vocabulary-v1.js content/currency-bonus-v1.js content/audio-config.js content/world-backgrounds.js content/currency-rush-data.js content/crypto-terms.js content/credit-game-terms.js content/credit-term-identities.js content/money-basics-terms.js content/money-basics-puzzle-bank.js content/banking-basics-terms.js content/banking-basics-puzzle-bank.js content/investing-basics-terms.js content/investing-basics-puzzle-bank.js content/v3-supplemental-terms.js content/unified-levels-v2.js worlds/crypto.js worlds/credit-foundations.js curriculum/credit/approved/runtime/credit-foundations.js; do
  copy "$f"
done

# Optimized world artwork (all thirteen worlds, including the three owner-approved images).
for f in "$ROOT"/assets/worlds/*.jpg; do
  copy "${f#$ROOT/}"
done

# Owner-approved World Quest Journey artwork (kept byte-identical to the supplied PNG).
copy assets/images/golden-castle-journey.png
copy assets/images/golden-castle-journey.webp
copy assets/images/bonus-games-portal.webp

# Owner-approved Bonus Games portal artwork (kept byte-identical to the supplied PNG).
copy assets/images/bonus-games-portal.png

# Brand assets actually referenced at runtime (favicon, apple-touch-icon, in-app header logo, PWA icons)
for f in assets/brand/favicon/favicon.ico assets/brand/favicon/favicon-16.png assets/brand/favicon/favicon-32.png assets/brand/favicon/favicon-48.png assets/brand/favicon/favicon-96.png \
         assets/brand/icons/apple-touch-icon-180.png assets/brand/icons/icon-192.png assets/brand/icons/icon-512.png assets/brand/icons/icon-512-maskable.png \
         assets/brand/web/wg-logo-192.png; do
  copy "$f"
done

# Welcome-screen skyline and the Currency Wheel command-center background (referenced from word-game.css / currency-rush.css)
for f in assets/welcome/defi-city-night.webp assets/currency/command-center.webp; do
  copy "$f"
done

echo "Built $WWW ($(find "$WWW" -type f | wc -l | tr -d ' ') files, $(du -sh "$WWW" | cut -f1))"
