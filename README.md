# FantasyLocker website

Public landing page, privacy policy, support, terms and import guide.

- Production: https://fantasylockerapp.com/
- GitHub Pages source: `main:/docs`
- Preview: `python3 -m http.server 8766 --directory docs`
- Current install destination: https://apps.apple.com/us/app/fantasylocker/id6810377052

No analytics scripts, external fonts, cookies or build dependencies are added by this site. Preserve `assets/fantasylocker-email.png`: transactional emails reference it.

Domain DNS is managed in Porkbun. Web routing must not alter the support-forwarding MX/SPF or Resend DKIM, `send` and `rsend` records.

## Platform coverage

Checked against the [US App Store listing](https://apps.apple.com/us/app/fantasylocker/id6810377052) for version 1.1 on December 14, 2026. New Sleeper imports require ownership verification. Fantrax and Fleaflicker offer public previews for new connections, and previously saved history remains available. Verify current capabilities before changing the homepage, import guide or support page.
