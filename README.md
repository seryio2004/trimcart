# TrimCart

**Open-source shopping cart optimizer for Europe: Chrome MV3 Extension + MCP Server powered by a deterministic economic engine (`@cp/core`).**

TrimCart reads your live **AliExpress Spain** cart (EUR item prices, per-line shipping costs, sellers, variants, quantities, selection state, and non-EU import-duty notices), compares alternatives across sellers and stores (**AliExpress, eBay.es, Amazon.es, PcComponentes, and manual offers**), and computes the cheapest valid combination while strictly preserving your variants, pack sizes, and shipping rules.

> **Transparency & current scope**
> - **Live AliExpress Spain cart capture (`es.aliexpress.com/p/shoppingcart/index.html`):** works directly in the extension on explicit user action (`activeTab`), excludes recommended items outside the cart, and only parses EUR prices (missing or non-EUR amounts remain unknown, never `0`).
> - **Deterministic optimizer (`@cp/core`):** integer-cent arithmetic running locally in the browser (zero-server mode), in the MCP server, and in the optional local API.
> - **Optional live marketplace providers:** supports **AliExpress Open Platform** (`api-sg.aliexpress.com/sync`, HMAC-SHA256) and **eBay Browse API** (`EBAY_ES`) via local/backend proxy (`apps/api/.env`). Without API keys, the built-in demo uses an explicitly labeled **`SINTÉTICO` (synthetic)** catalog alongside manual offers.
> - **Customs / fiscal level: C** — 2026 EU/AEAT rules are versioned in `@cp/core`, but automated duty calculation remains disabled until empirically verified at checkout.

---

## Architecture

```mermaid
flowchart LR
  subgraph Core["@cp/core (Pure TypeScript · integer cents)"]
    P[Pricing]
    M[Strict matching]
    O[Exact + beam optimizer]
    D[EU/AEAT 2026 duties]
    T[Transaction planner]
  end

  Core --> API["apps/api (127.0.0.1:8787)<br/>AliExpress Open Platform · eBay Browse API · Synthetic Demo"]
  API --> EXT["apps/extension (Chrome MV3)<br/>React Side Panel + AliExpress ES cart reader (activeTab)"]
  Core --> EXT
  Core --> MCP["apps/mcp (stdio MCP)<br/>Claude Desktop · Cursor · Claude Code"]
```

---

## Why TrimCart (and not an LLM wrapper)

- **Exact integer-cent math:** zero floating-point drift and zero LLM arithmetic. Missing prices or shipping costs are never coerced to `0 €`, and VAT is never double-counted.
- **Strict product & variant matching:** rejects false equivalents that fool simple price checkers (`ESP32` ≠ `ESP8266`, `3.3 V` ≠ `5 V`, 2-pack ≠ single unit) and never assumes memberships like Amazon Prime unless explicitly declared.
- **Full-cart optimization:** evaluates splitting or consolidating orders across sellers and stores while accounting for real shipping fees, free-shipping thresholds, stock limits, and locked lines (exact enumeration for small carts, bounded beam search for large carts).
- **Privacy & minimal MV3 permissions:** only `activeTab`, `scripting`, `storage`, and `sidePanel` — no `<all_urls>`, no `cookies`, no `eval`, no mass scraping, and never clicks buy/checkout or reads addresses/payment info.
- **One engine for humans and AI agents:** 1-click Chrome Side Panel + `stdio` MCP server for Claude Desktop, Cursor, and Claude Code.

---

## Quick Start (60 seconds)

Requires **Node.js 22+**.

```bash
git clone https://github.com/seryio2004/trimcart.git
cd trimcart
npm ci
npm run build
npm run package
```

### 1. Load the Chrome Extension
1. Open `chrome://extensions` and enable **Developer mode**.
2. Click **Load unpacked** and select `apps/extension/dist/` (or unzip `comparador-precios-extension.zip`).
3. Open your cart at `https://es.aliexpress.com/p/shoppingcart/index.html` and click the **TrimCart** toolbar icon.
   - Works **without any backend server**: captures your real cart (prices, per-item shipping, variants, and import-duty notices), provides quick search links per item, supports manual offers, and includes a built-in synthetic demo cart.

### 2. Enable the Local API Proxy (Optional — Live Provider Search)
```bash
cp apps/api/.env.example apps/api/.env
# Add your eBay Browse API and/or AliExpress Open Platform credentials (git-ignored)
npm run demo
```

- **eBay Browse API (`EBAY_ES`):** setup guide in [docs/ebay-credenciales.md](./docs/ebay-credenciales.md), verify with `npm run ebay:check -w apps/api`.
- **AliExpress Open Platform (`https://api-sg.aliexpress.com/sync`, HMAC-SHA256):** set `ALIEXPRESS_GATEWAY=open-platform`, `ALIEXPRESS_APP_KEY`, and `ALIEXPRESS_APP_SECRET` in `apps/api/.env`.

### 3. Connect the MCP Server (Claude Desktop / Cursor / Claude Code)
```json
{
  "mcpServers": {
    "trimcart": {
      "command": "node",
      "args": ["/absolute/path/to/trimcart/apps/mcp/cli.js", "--extension"]
    }
  }
}
```

With `--extension`, the process also serves the local API on `127.0.0.1` and shares the latest extension optimization with your AI agent via `get_optimized_cart`. Without `--extension`, it runs as a standalone `stdio` MCP server.

#### Available MCP Tools (Read-Only)
- `get_optimized_cart` — returns winning links, total cost, and savings from the latest extension run.
- `analyze_cart` — optimizes a list of cart lines with user constraints (`euOnly`, `allowCompatible`, `demo`).
- `compare_product` — compares a single product against available or manual offers.
- `optimize_with_custom_offers` — offline optimization using only user-supplied offers.
- `assist_aliexpress` / `open_aliexpress_review` / `get_aliexpress_review` — assisted shopping-list workflow (e.g., electronics BOMs) and A/B/A EUR total comparison.
- `get_status` — reports configured providers, fiscal evidence level, and loaded rules.

---

## Monorepo Layout

| Path | Contents |
| --- | --- |
| `packages/core/` | Shared deterministic engine (`pricing`, `matching`, `optimizer`, `duties`, `transactions`, `domain/types.ts`). |
| `apps/extension/` | Chrome MV3 extension (minimal manifest, service worker, `activeTab` AliExpress ES cart capture, React + Vite Side Panel). |
| `apps/api/` | Local proxy (`127.0.0.1:8787`) with `/api/analyze`, `/api/compare-product`, **AliExpress Open Platform**, **eBay Browse API**, and synthetic demo catalog. |
| `apps/mcp/` | `stdio` MCP server + examples (including a 27-part ESP32-S3 hardware BOM). |
| `tests/` | Sanitized synthetic fixtures and Playwright E2E suite (including unpacked MV3 extension loading in Chromium). |
| `docs/` | Specification, architecture decision records (ADRs), marketplace/tax discovery, and privacy documentation. |

---

## Development & Verification Scripts

```bash
npm run typecheck   # Strict TypeScript check across all workspaces
npm run lint        # Workspace lint checks
npm test            # Vitest suite (core + extension + api + mcp)
npm run build       # Builds extension & MCP and checks API
npm run package     # Packages the installable Chrome extension ZIP
npm run test:e2e    # Playwright E2E tests in Chromium
```

## Privacy & Safety

- TrimCart **never** reads cookies, passwords, shipping addresses, or payment details.
- **Never** clicks buy/checkout or modifies your cart without explicit confirmation.
- **Never** bypasses CAPTCHAs or performs mass scraping.
- See [docs/privacy.md](./docs/privacy.md) and [docs/ESPECIFICACION.md](./docs/ESPECIFICACION.md) for full details.
