---
name: name-check-tools
description: Which tools work for domain, store, trademark and handle checks on this machine (Vercel domain connector returns 403)
metadata:
  type: reference
---

Checked 1 Dec 2026 during the naming workshop ([[naming-shortlist]]):
- Vercel connector domain availability and price calls return HTTP 403 on this account. Use RDAP over curl instead (Verisign .com, rdap.nixiregistry.in for .in, pubapi.registry.google for .app; 404 = unregistered) and Porkbun's public price list (POST https://api.porkbun.com/api/json/v3/pricing/get) for normal prices. Premium status can't be read.
- Stores: iTunes Search API (country=in) and the Play search page (gl=IN) both work with curl; Play titles are in `span.DdYX5`.
- Trademark screen: quickcompany.in/trademarks?q=NAME works with curl (preliminary only). IP India's own search needs a CAPTCHA: Sayandip runs it.
- Company register: zaubacorp.com/companies-NAME works with curl.
- Handles: x.com returns 200 for existing and 404 for missing handles; Instagram and LinkedIn (999) can't be checked automatically.
- Python with `-I` ignores PYTHONIOENCODING; call sys.stdout.reconfigure(encoding="utf-8") for non-Latin app titles.
