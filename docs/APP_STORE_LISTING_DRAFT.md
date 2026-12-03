# FinLit Quest — App Store Connect listing draft (for owner review)

Status: **DRAFT, not submitted.** Every field below needs owner approval before it is typed into App Store Connect.
Facts were checked against the code on `main` @ `0b87de1` (2026-12-03). Character limits are Apple's.

## 1. App information

| Field | Draft | Limit |
|---|---|---|
| Name | FinLit Quest | 30 |
| Subtitle | Word Puzzles for Money Skills | 30 |
| Primary category | Education | — |
| Secondary category | Games › Word | — |
| Bundle ID | com.finlitquest.app | — |
| SKU | finlitquest-ios-001 (any unique text; never shown) | — |
| Price | Free | — |
| Privacy Policy URL | https://finlitquest.com/privacy.html (live, 200) | — |
| Support URL | https://finlitquest.com/support.html (live, 200) | — |
| Marketing URL (optional) | https://finlitquest.com | — |
| Copyright | 2026 FinLit Quest — **owner: confirm legal name / company** | — |

## 2. Promotional text (can be changed any time without review, 170 max)

Learn real money skills one word at a time. 61 levels across 13 worlds, from budgeting and credit to investing, taxes and currency codes. Free, no ads, no accounts.

## 3. Description (4,000 max)

FinLit Quest turns financial literacy into a word-puzzle adventure.

Swipe or tap letters on the wheel to fill a crossword. Every answer is a real money term, and every clue is a plain-English definition, so you learn the vocabulary while you play.

JOURNEY THROUGH 13 WORLDS
Money Basics • Credit Foundations • Crypto Foundations • Banking Basics • Investing Basics • Coins & Currency • AI & Technology • Real Estate • Taxes • Insurance & Protection • Business & Entrepreneurship • Social Media & Digital Income • Retirement & Wealth Planning

LEARN BY PLAYING
• 61 hand-built crossword levels, each focused on real financial terms
• Clear definitions for every answer
• Bonus words for players who dig deeper
• Hints and reveals when you get stuck, earned with in-game coins
• Currency Rush: learn the world's three-letter currency codes in study, recall and memory rounds
• Daily review that brings back the terms you need to practise

MADE FOR LEARNERS
• A short first-time tutorial and a Help menu any time
• Your progress is saved on your device, even mid-puzzle
• Works offline once installed

PRIVATE BY DESIGN
No ads. No accounts. No tracking. No in-app purchases. FinLit Quest stores your progress only on your own device and never sends it anywhere.

Great for students, families, classrooms and anyone who wants to feel more confident about money.

> Owner check: "Daily review" and "Works offline" are both in the code; confirm you are happy to advertise them. Remove the "classrooms" line if you don't want to invite teacher enquiries.

## 4. Keywords (100 max, comma-separated, no spaces needed)

financial literacy,money,budget,credit,investing,crossword,word game,taxes,currency,personal finance

> Apple already indexes the name and subtitle, so words in them are not repeated here.

## 5. Age rating questionnaire (suggested answers)

All content categories: **None** (no violence, profanity, sexual content, gambling, horror, drugs, contests).
Unrestricted web access: **No**. User-generated content / chat: **No**. Expected result: **4+**.

**Owner decision — Kids Category:** do **not** opt into the Kids Category unless you mean to market to under-13s.
Kids Category adds stricter rules (for example a parental gate before the Welcome-screen links to privacy/terms/support).
Listing as Education, 4+, outside the Kids Category, is the simpler path.

## 6. App Privacy ("nutrition label")

Answer: **Data Not Collected.** Evidence: no analytics, ads, crash reporting, accounts or third-party SDKs
(`privacy.html`; code search on `main`); progress lives only in on-device local storage; the only `fetch` calls in
`word-game-app.js` (lines ~1509/1533) are behind the dev-only prototype flag and are not in the shipped bundle's path.
The Capacitor framework ships Apple privacy manifests; Xcode archive validation will confirm (audit P1 item).

## 7. Export compliance

The app makes no network calls of its own and uses no encryption beyond what iOS provides.
Suggested answer: "Uses non-exempt encryption: **No**." To stop Xcode asking on every upload, a later approved change can add
`ITSAppUsesNonExemptEncryption = NO` to `ios/App/App/Info.plist` (not done; needs your approval).

## 8. App Review notes (for the reviewer, not shown publicly)

FinLit Quest is a self-contained educational word-puzzle game. All 61 levels, artwork, audio and data are bundled in the app
and play fully offline; nothing is loaded from a website at runtime. There is no login, no account, no purchase and no data
collection. To try it: tap "Enter the Quest", follow the short tutorial, then swipe or tap letters on the wheel to fill the
crossword. "Play Challenges" opens Currency Rush, a timed currency-code quiz. Help (?) is in the top bar of each game.

> Why this matters: Apple guideline 4.2 (Minimum Functionality) rejects apps that are only a website in a wrapper. These notes
> point out that the game is bundled and offline. Confirm offline play on your iPhone (airplane mode) before submitting.

## 9. Screenshots needed

- **iPhone 6.9"** (1320 × 2868 portrait) — required. 3–10 images. Suggested set:
  1. Welcome screen
  2. A crossword mid-solve with the letter wheel
  3. A definition/mission card
  4. World map / Explore Worlds
  5. Currency Rush round
  6. Victory screen with coins
- **iPad 13"** (2064 × 2752) — required **only if iPad stays enabled** (`TARGETED_DEVICE_FAMILY = "1,2"` today).
  Owner decision: keep iPad (needs iPad testing + screenshots) or make it iPhone-only before the first archive.

## 10. Before the first upload (open items)

1. Signed build running on your iPhone; play-test, including airplane mode.
2. Raise `CURRENT_PROJECT_VERSION` above 1 for each upload (approval needed).
3. Decide iPad support (section 9) and the legacy `armv7` line in `Info.plist` (audit P1).
4. Archive → validate → upload to TestFlight; test that exact build.
5. Fill in this listing, then Submit for Review.
