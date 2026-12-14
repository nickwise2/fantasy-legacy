# FantasyLocker website

[Download FantasyLocker on the App Store](https://apps.apple.com/app/fantasylocker/id6810377052) for iPhone with iOS 17 or later. It’s free to download. Apple shows local prices for optional purchases.

The public release checked December 14, 2026 is version 1.1. Sleeper supports available football and basketball history after ownership verification. New Fantrax and Fleaflicker lookups are public previews only. Existing saved history remains accessible. See [connection help](docs/imports/index.html).

GitHub Pages serves [fantasylockerapp.com](https://fantasylockerapp.com/) from main, /docs. Preview locally with `python3 -m http.server 8766 --directory docs`. Preserve CNAME, .nojekyll and the transactional email image at docs/assets/fantasylocker-email.png. Leave Porkbun DNS, support forwarding, MX, SPF and Resend records untouched.

Before release, check provider limits, plan gates, pricing language and screenshots against the live App Store version and its production services. TestFlight is for internal testing. Keep test-only features and invitations off the public site. Test all local links, page titles, narrow layouts and the App Store destination. After merge, compare the live pages with the published commit and revert that commit through review if needed.
