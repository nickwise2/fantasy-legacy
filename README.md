# FantasyLocker website

[Explore a sample Locker](https://fantasylockerapp.com/locker/?sample=1) or [open My Locker](https://fantasylockerapp.com/locker/) in your browser. [Download FantasyLocker on the App Store](https://apps.apple.com/app/fantasylocker/id6810377052) for iPhone with iOS 17 or later. It’s free to download. Apple shows local prices for optional purchases.

The public release checked December 14, 2026 is version 1.1. Sleeper supports available football and basketball history after ownership verification. New Fantrax and Fleaflicker lookups are public previews only. Existing saved history remains accessible. See [connection help](docs/imports/index.html).

GitHub Pages serves [fantasylockerapp.com](https://fantasylockerapp.com/) from main, /docs. Preview locally with `python3 -m http.server 8766 --directory docs`. Preserve CNAME, .nojekyll and the transactional email image at docs/assets/fantasylocker-email.png. Leave Porkbun DNS, support forwarding, MX, SPF and Resend records untouched.

Before release, check provider limits, plan gates, pricing language and screenshots against the live App Store version and its production services. TestFlight is for internal testing. Keep test-only features and invitations off the public site. Test all local links, page titles, narrow layouts and the App Store destination. After merge, compare the live pages with the published commit and revert that commit through review if needed.

## Organic launch

The homepage and read-only demo use the same illustrative career across football and basketball. Public links with a recognized via parameter, for example [football](https://fantasylockerapp.com/?via=sleeper-football), [basketball](https://fantasylockerapp.com/?via=sleeper-basketball) and [Reddit](https://fantasylockerapp.com/?via=reddit-sleeper), decorate internal links and outbound Apple links. Untagged schedule comparisons keep the original SleeperScheduleDec26 Apple campaign. Other untagged pages retain their ordinary App Store link. No web analytics, browser storage, referral claim, user matching or activation event is added. Only Apple can report qualifying store activity. These links cannot measure browser usage, signups or older posts.

Generate the private HTML and CSV link sheets with `QA_OUT=/path/outside/checkout node qa/channel_links.mjs`. Each placement has a fixed Apple ct token and one shared provider token. A channel follows explicit site navigation only. Never add account, league or personal identifiers. Check the [Apple campaign report](https://developer.apple.com/help/app-store-connect-analytics/acquisition/campaign-links) after its threshold is met.

The share button passes only public text and the canonical page URL. The interest page only prepares a mail draft. It has no list service or analytics. Keep the fallback visible. Self-hosted font licenses live beside the fonts.

To test, install Beautiful Soup, Playwright with Chromium and WebKit, and axe-core in a separate environment. Set AXE_JS to the absolute path to axe.min.js and QA_OUT to a scratch directory outside this checkout. Use CHROME_BIN to select installed Chrome if needed. Run `python3 qa/site_test.py` and check the generated evidence before merging. Test keyboard, VoiceOver, mail draft handling and live destinations separately. Do not publish any private development reports or mobile source.

## Browser Locker

[My Locker](https://fantasylockerapp.com/locker/) uses the existing FantasyLocker email sign-in. It reads the current profile, private career-honors Trophy Room and matching season points against. The browser can register a new account, resend confirmation, verify Sleeper with a temporary username, confirm restoration and request a scoped sync of a verified connection. Each connection writes through the existing authenticated import-sleeper-v2 service. A pending import is distinct from a failed verification. Purchase, entitlement changes and manual history edits remain outside the browser. Career filters include year, league and sport. Sharing renders a personal PNG locally. Username and league result are separate opt-ins for images and invitation messages. No image, roster or contact list is uploaded. The sample and its filters run without account access or network requests to providers. Refresh within the page for new data. Reloading clears the in-memory session. Web sign-out is local to this session.

Invite links are routing hints. They hold a randomized league-season match in a fragment and a public campaign label. Never use them as identity, commissioner proof, or authority. The authenticated invitation action checks live roster ownership for sender and recipient, and checks the commissioner's role again at league-link creation. No invite log, spectator grant or access to other people's histories is created. Deploy the invitation handler before the site update.

Before enabling browser registration, allow the exact HTTPS redirect `https://fantasylockerapp.com/locker/` in the Supabase authentication settings. Keep the existing iPhone callback and site URL. Confirmation opens the sign-in form. The browser does not trust incoming URL tokens as a session. Test a real email link from a controlled account separately from the mocked tests.

Playoffs uses playoff-race and the existing career-honors record book. League Intel uses my-locker-v2, league-wrapped and locker-league. Deploy the authenticated locker-league service before the browser assets. Membership display is informational. Each service enforces its own account ownership and membership rules. Season Wrap preview can archive a personal recap. The 2027 baseball check leaves career totals untouched.

Use only the publishable key in the browser. Never put credentials, session tokens, personal history or test screenshots in this repository. Production sign-in is limited to the canonical host. For local UI tests, use synthetic accounts with the network interception in `python3 qa/locker_test.py` and the same environment as the site tests. Run `node --test qa/*_test.mjs` with Node 24 for the record checks.

To rebuild the pinned browser auth dependency, run `deno bundle --platform browser --format esm --minify --lock=qa/auth/deno.lock -o docs/locker/auth.js qa/auth/browser.js`. Review the lockfile and license notices when updating versions.
