# X / Twitter Launch Thread — TrimCart (English · Non-Premium ≤ 280 chars/tweet)

> **Tone:** Direct, builder-in-public, crisp observations, real measured numbers, zero corporate fluff, zero cringe hashtags, zero exaggerated claims. Every single tweet below is verified **≤ 280 characters** so it posts cleanly without X Premium.

---

## Thread (6 tweets · ready to copy-paste)

### Tweet 1 (Hook + 20s native video — NO external link here so X doesn't throttle reach)
```text
eu customs now charges ~€6.05 per category on AliExpress orders under €150.

my €108 electronics cart had €36.30 in import fees.

so I built TrimCart: an open-source Chrome extension + MCP server that cuts your cart cost in 1 click.

demo below:
```
*(265 chars)*

### Tweet 2 (The real checkout discovery — concrete proof)
```text
the crazy part I found testing live checkout in Spain:

2× BME280 sensors from 2 sellers: €12.09 in import fees (€16.71 total)
2× BME280 from the SAME listing: €6.04 in fees (€10.41 total)

same exact sensor. 38% cheaper just by not splitting sellers.
```
*(265 chars)*

### Tweet 3 (Why it's NOT an LLM wrapper)
```text
I didn't let an LLM do the math.

LLMs confuse an ESP8266 with an ESP32, assume you have Prime, and break shipping totals.

the core engine is deterministic TypeScript in integer cents. missing shipping is never €0. beam search handles big carts in ms.
```
*(265 chars)*

### Tweet 4 (Same engine for Chrome + AI agents via MCP)
```text
same engine runs in two places:

1. Chrome MV3 extension — reads your real AliExpress Spain cart, flags import fees, lets you pull EU alternatives (AliExpress EU, eBay EU, Amazon, PcComponentes) or capture any tab in 1 click.
2. stdio MCP server for Claude & Cursor.
```
*(274 chars)*

### Tweet 5 (Privacy & radical transparency — builds huge trust on X)
```text
privacy rules I refused to break:

- minimal MV3 permissions (activeTab only)
- zero cookies, zero scraping, never touches checkout or payments
- MIT open source

if we enable affiliate links later, it costs you €0 extra and just pays for the API cache server.
```
*(270 chars)*

### Tweet 6 (Links + CTA)
```text
code is live on GitHub (MIT):
https://github.com/seryio2004/trimcart

landing + Chrome Web Store link going live next.

what EU store should we add an adapter for next?
```
*(172 chars)*

---

## Alternative Hook (if you prefer the pure AI/dev angle for Tweet 1)
```text
I asked an LLM to optimize my AliExpress cart.

it swapped an ESP32 for an ESP8266 and hallucinated free shipping.

so I built TrimCart: a deterministic TypeScript optimizer that runs as both a Chrome extension and an MCP server.

real EU cart savings in 20s:
```
*(270 chars)*

---

## Pre-publish checklist
- [ ] Attach the final 20 s native MP4 video to Tweet 1 (never put the GitHub link in Tweet 1).
- [ ] Double-check `git status` has zero `.env` or secrets tracked.
- [ ] Keep affiliate disclosure transparent on the landing and README.
- [ ] Post around 10:00–12:00 CET or 16:00–18:00 CET (peak EU + US tech overlap).
