# TrimCart

**English** · [Español](README.es.md)

![TrimCart — Your AliExpress cart, for less](docs/trimcart-hero-en.png)

*Illustration: the figures come from a manual checkout comparison on 26 Dec 2026, not from an automatic search in the extension.*

**TrimCart is designed as a combination of AI agent + Chrome extension + MCP server**, sharing one deterministic engine that compares in cents. The extension reads an AliExpress Spain basket, or a single product, in euros when you ask it to. It shows candidates, pending costs and a shopping list for each store. MCP lets an assistant query the results and compare references and offers it supplies. An agent with authorised access to a browser **can help you find and check visible product pages and quotes**, even when the catalogue doesn't return enough data. You authorise and review any action in the store. The extension and MCP don't modify your basket and don't start orders or payments.

**Current status:** the combined flow is assisted. MCP doesn't browse on its own, and the extension doesn't automatically verify every variant, availability, shipping cost or checkout total. The bridge now keeps where each line's candidates came from and lets you check data supplied by an agent. Automating and validating the full quote cycle is still pending.

**The extension is all you need to get started.** The API and the MCP server are optional. The default mode is **Browser only**, including when you upgrade from a version that only stored the server address.

> **Language:** the panel follows Chrome's language: Spanish for Spanish or Catalan Chrome, English otherwise. TrimCart works with AliExpress Spain and prices in euros.

| What you want to do | What you need | What to turn on |
| --- | --- | --- |
| Read your basket, compare manual offers or try the example | [Extension](#install-the-extension) | Nothing |
| Search the AliExpress or eBay catalogues without an assistant | [Local API](#local-api-without-mcp) and store [credentials](#optional-providers) | Connection in the panel |
| Ask an assistant about the panel's latest basket | [MCP with the Chrome bridge](#mcp-with-the-chrome-bridge) | `--extension` and connection in the panel |
| Check candidates with an agent's help | [Agent + extension flow](#agent--extension-flow) | Optional MCP and authorised access to the visible product pages |
| Compare products you give the assistant, without opening Chrome | [Standalone MCP](#standalone-mcp) | An MCP client over stdio |

> **Do I need API keys today?** In **Browser only** you need no keys and no server to read your AliExpress basket, capture supported product pages in one click or compare manual offers. **For now**, automatic search from the extension in the AliExpress (and eBay) catalogues **does require** applying for your own API keys and running the local API.
>
> **★ 100-star goal** · At that point I’ll explore hosting the optional API.

![TrimCart panel · SYNTHETIC](docs/store/en/preview.gif)

[Screenshots](docs/store/en/) · [Changelog](CHANGELOG.md) · [Support](https://github.com/seryio2004/trimcart/issues)

## Install the extension

You need **desktop Chrome 116 or later**. Choose **one** route:

- **You already have the extension ZIP:** extract `trimcart.zip` or `comparador-precios-extension.zip` into a permanent folder. You don't need Node, a server or keys. Use the extracted folder in the Chrome step.
- **You're starting from the code (Windows/PowerShell too):** install Git, Node.js **22 or later** and npm. In a terminal, run:

```bash
git clone https://github.com/seryio2004/trimcart.git
cd trimcart
npm ci
npm run build -w apps/extension
```

If you already have the repository, open the terminal in its root (where `package-lock.json` is) and run only the two npm commands. The result must include **`apps/extension/dist/manifest.json`**. The build doesn't leave a server running.

**Load it and check it in Chrome:**

1. Type `chrome://extensions` in the address bar and turn on **Developer mode**.
2. Click **Load unpacked** and select **`apps/extension/dist/`** (on Windows, `apps\extension\dist`), or the folder extracted from the ZIP that directly contains `manifest.json`. Don't select the ZIP, the repo root or `apps/extension/src/`.
3. In Chrome's extensions menu, pin **TrimCart**. Open a normal web tab, not `chrome://extensions`, and click the icon. The side panel opens in **Browser only**.
4. **Try it without an account or a store:** click **Use example cart**. The panel should show **SYNTHETIC**, a total in euros and proposals. That checks that it runs locally, not a real AliExpress quote. For your own basket, follow [Compare a basket](#compare-a-basket).

**During development:** `npm run dev:ext` rebuilds on save (it isn't a web server). After each change, click **Reload** on the extension card and reopen the panel. To create your own ZIP, run `npm run package` from the root: it produces `comparador-precios-extension.zip` next to `package.json`, without the API or MCP. To build MCP too, use `npm run build`.

## What was measured on AliExpress

On 26 Dec 2026, in mainland Spain, we compared two ways of ordering two modules advertised as BME280 3.3 V, unsoldered. **BB** takes both units from listing B. **AB** splits them between two listings from different sellers.

| Checkout quote | Subtotal | Shipping | Estimated import charges | Total |
| --- | ---: | ---: | ---: | ---: |
| BB: two units from B | €34.58 | Free | €6.05 | €40.63 |
| AB: one from A and one from B | €34.58 | Free | €12.10 | €46.68 |

**€6.05 less in the real import quote**, with the same subtotal and the same shipping. It was a manual comparison before payment, independent of the extension. Nothing was bought. No HS/CN/TARIC codes were observed, and the effect of the seller, the listing or the shipment wasn't isolated. **Tax level C:** TrimCart compares available costs. It doesn't calculate duties or guarantee this saving in another basket. [Seven readings, variants and limits (in Spanish)](docs/ENSAYO-REAL-ALIEXPRESS-2026-12-26.md).

**Real automatic search, a separate test:** TrimCart queried the official API with 18 references from public listings. One query returned three candidates, none of which could be confirmed as equivalent in variant, pack, condition and final cost. The second attempt got an error, and the other 16 lines weren't queried because of the planned pause. In a signed-in basket of 10 lines, three more candidates turned up: the lowest advertised prices were for DHT11, not the original DHT22, and the agent's review ruled out DHT22 boards of a different variant. End-to-end automatic savings therefore remain unproven. [Reproducible search report and limits (in Spanish)](docs/ENSAYO-CATALOGO-REAL-18-LINEAS-2026-12-26.md).

An earlier test (14 Dec) showed a total difference of €6.30 between two units from one listing and one from each seller: €6.05 in import charges and €0.25 in goods. It doesn't prove the physical identity of the modules or that the savings were detected automatically. [Historical table T2/T3 (in Spanish)](docs/discovery.md#81-resultados-medidos-eur).

![Manual quotes from 26 Dec 2026: €46.68 from two sellers and €40.63 from one listing, with the same subtotal and free shipping; Tax level C](docs/trimcart-customs-en.png)

## Browser only

In this mode the panel runs the engine inside Chrome without contacting the API or MCP. Visiting stores and opening links still needs an internet connection.

### Compare a basket

1. Open [the AliExpress Spain cart](https://es.aliexpress.com/p/shoppingcart/index.html), select the products and scroll to the end so they all load. Click the TrimCart icon on that tab to grant one-time access and start reading.
2. In **Products**, review selection, quantity, variant, seller and shipping. Lock the lines you want to keep. In **Preferences** you can adjust stores, Prime, EU warehouses, rating, deadline and minimum savings.
3. On each selected item, click **Complete product details**. Check the unit price and fill in the GTIN, or brand and MPN, plus units per pack and condition. The captured variant is kept. You can add attributes such as `color=blue; size=M`. **Restore captured data** undoes that edit.
4. Open **Add manual offer**. Paste the HTTPS URL or, on a product page in the same window, click the icon and choose **Capture offer from this tab**. With active providers, **Review catalogue offer** lets you start from a listing. Check the details in the store, including the variant, using the same keys as the original (for example `sku=blue`). Click **Save and recalculate**.
5. In **Proposals**, review the combination, the stores searched and the links. If you change the basket in the store, go back to its tab and click **Optimise again**. The new capture replaces previous edits, offers, totals and locks.

#### Confirm costs in an AliExpress basket

- **Separate order**. Enter the total shipping for the quantity shown only when unit price times quantity plus that shipping covers the full cost. Confirm free shipping with `0`. Per-line shipping read from the page is for information only.
- **Shared shipping, coupons or import charges**. After completing the original items, open **Confirm basket total** below the audit. Enter the final total in euros for the selection, with every discount and charge included. If any charge is still unknown, leave the total pending. Any change to the original's details invalidates this reference.
- **Alternative with a different final price**. In the offer form, leave shipping empty, enter the unit price and open **Any coupons or surcharges on this offer?**. Enter the final total for the whole quantity. Only use conditions available to that separate order. Avoid applying the same single-use coupon to several offers.

Manual totals expire after 15 minutes. The engine uses each total once, without splitting it across different combinations. Savings are still an estimate. The panel doesn't calculate customs duties automatically or fetch private coupons.

**SYNTHETIC example**. If the original costs €10 and an identical offer costs €7, both with confirmed free shipping, you save €3. If the original total with a coupon is €8.25, savings drop to €1.25. With a confirmed alternative total of €6.50, they become €1.75.

### Compare a product

In **Single product**, enter the name, model, GTIN or a public HTTPS URL. If you paste a URL, add the name or model. Pasting the link alone doesn't read the product page.

- **Reproducible SYNTHETIC test**. Type `BME280`, leave the other fields empty, tick **SYNTHETIC catalogue** and click **Find cheapest option**. In Browser-only mode you'll see **€3.80**. Untick the catalogue to compare real products.
- **Real offer**. In **Identification, variant and starting price**, enter the GTIN, or brand and MPN, plus units per pack, condition and variant (for example `color=red; size=M`). Fill in the same details for the alternative. Enter the unit price and total shipping in euros. Type `0` only if you've confirmed that shipping is free. Leave it empty if you don't know the final cost.

Amazon.es and PcComponentes are compared with your help. If a product page has no usable data, fill in the fields by hand. An advertised price or a link doesn't prove that the model, variant or costs match.

## Local API without MCP

After installing the dependencies, run this in a terminal and leave it open while you use it.

```bash
npm run dev:api
```

`npm run demo` starts the same server. Open [the health check](http://127.0.0.1:8787/health) and verify that it returns `"ok":true`. There is also a [SYNTHETIC test cart](http://127.0.0.1:8787/demo/carrito-aliexpress). Without credentials you can try the connection, the demo and manual offers.

### Connect the panel

1. Open **Preferences and local server** at the bottom of the panel, or **Preferences** if you already have a basket.
2. In **Connection**, check that the address is `http://127.0.0.1:8787`, with no path and no `/health`. To edit it, turn the connection off first.
3. Tick **Use local API or MCP bridge**. The panel remembers your choice and **sends the open basket whenever it recalculates**, even if you're in Single product. It also sends filters, manual offers and searches to the chosen server. Enabled providers may receive product queries.
4. Check for **Connected** and review **Offer sources** and the coverage. A connection only proves that the server responds. Untick the box to return to **Browser only**.

If the environment blocks the local `tsx watch` channel with `listen EPERM`, you can start the same API without automatic reload: `node --import tsx apps/api/src/server.ts` from the root. Stop it with Ctrl+C.

If the port is taken, use for example `PORT=8788 npm run dev:api` in Bash and change the panel address to `http://127.0.0.1:8788`. In PowerShell, run `$env:PORT = "8788"` before starting the API.

The API and the MCP bridge listen on your own computer. Run the server on the computer where you use Chrome. The panel only accepts HTTP addresses on `127.0.0.1` or `localhost`.

### Optional providers

Create `apps/api/.env` by copying [the template](apps/api/.env.example) **only if it doesn't exist yet**. Configure only the authorised providers you're going to use. Uncomment the variables you choose and restart the API or MCP process after editing the file. Never put keys in the panel, the ZIP or Git.

| Provider | Settings in `apps/api/.env` | Test against the provider |
| --- | --- | --- |
| AliExpress Open Platform | `ALIEXPRESS_GATEWAY=open-platform`, plus `ALIEXPRESS_APP_KEY` and `ALIEXPRESS_APP_SECRET` from an authorised app | `npm run aliexpress:check -w apps/api` |
| [eBay Browse](docs/ebay-credenciales.md) (in Spanish) | `EBAY_CLIENT_ID`, `EBAY_CLIENT_SECRET`, `EBAY_MARKETPLACE_ID=EBAY_ES` and `EBAY_ENV=sandbox` for testing, or `production` with production keys | `npm run ebay:check -w apps/api` |

To search AliExpress, use a real query with the synthetic catalogue unticked. Search is limited to mainland Spain. TrimCart makes up to five AliExpress queries per analysis. If it hits the limit, go to **Products** and click **Search first** on a skipped line to prioritise it in a new analysis. The basket order is kept. If the provider returns an error, wait at least a minute before using **Search first after the pause**. Skipped lines aren't shown as searches without results. The business response 405 “The result is empty” seen in the API is still treated as an error, not as proof that there are no offers. The query budget and the internal pause stay in place even if you search again.

**Large baskets with the API connected:** after the first search you'll see how many lines were searched, how many had errors and how many are pending. Click **Search next batch** to continue, with up to five new requests each time. The extension explicitly reads the same cart page again and checks that every product line matches before continuing. If any detail or preference changes, reading fails or the server disconnects, you need to optimise again. The API keeps only the public results of earlier queries (including errors, and never treating skipped lines as having no offers), linked to the same basket and origin, for at most five minutes. It doesn't retry automatically or raise the quota. In a SYNTHETIC test with 17 lines, the batches were 5 + 5 + 5 + 2, without repeating earlier queries. If there's a pause, the button waits. To retry a specific error, use **Retry search (restarts the batch)**. The result depends on coverage and verifiable costs. AliExpress batches are available when the AliExpress API is configured and live eBay Browse isn't enabled for that selection, to avoid querying another provider unnecessarily.

Search prefers the GTIN, or brand and MPN. Failing that, it uses the selected commercial SKU when it contains a model that appears literally in the title, plus up to three recognised terms (for example, `DHT22 Module Black`). It doesn't add free text from customisations or unknown descriptors. In other cases it falls back to the title. The panel's search links use the same terms. No query proves the price of the selected variant on its own.

eBay may receive queries even during the demo if it's configured and enabled. For a fully local test, use **Browser only**.

AliExpress affiliate links are optional. They need an authorised `ALIEXPRESS_TRACKING_ID` and `ALIEXPRESS_AFFILIATE_LINKS=enabled`. The panel labels affiliate links and offers a direct alternative.

## MCP with the Chrome bridge

The MCP process can also serve the API. **Stop the standalone API** with Ctrl+C if it uses the same port. You need the repository built with `npm run build` and a client that supports MCP servers over stdio.

1. Add this entry to your client's server configuration, keeping any others. Replace the path with the absolute path to `apps/mcp/cli.js`. If the client can't find `node`, use the path printed by `node -p "process.execPath"`. On Windows you can use `/` slashes in the JSON path.
2. Restart the client or reload its MCP servers. The client starts the process and must keep it running.
3. Follow the steps to [connect the panel](#connect-the-panel). Optimise a basket from the extension. Look for the notice **Result available in MCP for 5 min.**
4. Ask the assistant: “Use `get_cart_evidence` to see the selected lines, candidates and coverage, then `get_optimized_cart` for the winning links and pending costs”. Only that process's latest **Cart** result is shared. **Single product** doesn't update it.

```json
{
  "mcpServers": {
    "trimcart": {
      "command": "node",
      "args": ["/absolute/path/trimcart/apps/mcp/cli.js", "--extension"]
    }
  }
}
```

The bridge listens on `127.0.0.1:8787`. To choose another port, add `"env": {"ALICART_PORT": "8788"}` as a property of `trimcart`, next to `args`, and adjust the panel address. The result and the product evidence for the selected lines stay in memory for up to five minutes, until another basket replaces them or until the process ends. Data the assistant has already received is governed by your client's settings.

## Agent + extension flow

1. **Capture:** select the AliExpress lines in Chrome and click TrimCart. Check identity, variant and quantities. Turn on the MCP bridge, or an API with your own credentials, only if you want to share the capture with the local server.
2. **Discovery:** the engine queries the configured catalogues. The assistant can use `analyze_cart` with the verified product lines to get candidates and coverage, or `get_cart_evidence` for each line's candidates from the panel's last analysis (without querying the catalogues again). `get_optimized_cart` still gives the summary of winners. If a catalogue doesn't help, the agent can help you search publicly visible listings. Those are candidates found by the agent, not by TrimCart's catalogue.
3. **Verification:** with explicitly authorised access to a browser, you or the agent can check that references and variants, pack, condition, quantity, availability, price and shipping match. In the extension, use **Review catalogue offer** or **Add manual offer**, or give the checked data to MCP. A candidate without evidence stays uncertain. With `review_catalog_candidate` you can submit what you saw on the product pages, linked to the temporary review, the line and the candidate: model/GTIN or brand and MPN, variant, pack, condition, quantity, price of the selected variant, date and availability. The tool checks that the data supplied is consistent. It doesn't authenticate the page or the stock, replace products or calculate savings. MCP has no browser of its own.
4. **Linked quote:** if `review_catalog_candidate` returns `ready-for-quote`, and with the operator's permission, collect three quotes on the order review screen, without buying: original A, alternative B with **only one line replaced**, and original A again. Use `compare_checkout_evidence` with the review and the three readings (EUR, mainland Spain, time, final total and lines with line/listing ID, URL, variant, pack, condition and quantity). Declare `scope: "selected-cart"` only if every selected line is in each reading. Use `"single-line"` if you're comparing just that line. Itemised charges and shipping are supplied only if you see them. The operator must confirm that the amounts are comparable final totals and that the context is the same. No addresses or payment details are requested. If A changed, the candidate isn't exact, the review has expired or lines or confirmations are missing, no difference is given. The result marks the quotes as **AGENTE/USUARIO · APORTADA** (supplied by agent/user), or **SINTÉTICO** (synthetic) in tests. The difference doesn't prove HS codes or guarantee any other saving. **Tax level C.** The earlier tools `assist_aliexpress`, `open_aliexpress_review` and `get_aliexpress_review` are still available for a manual comparison that isn't linked to the candidate.

5. **Amazon.es, PcComponentes and eBay:** enable each store in **Preferences → Stores**. Existing preferences are migrated once to enable PcComponentes, which was not previously selectable; disabling it afterwards is respected and saved offers in a disabled store are marked excluded. The Products tab and `get_cart_evidence` (`externalSearch`) suggest public search links for selected, unlocked lines. Search by GTIN, brand/MPN, selected SKU or concise public product-title keywords; no personalisation, contact details or URLs. A search link is not a catalogue query. eBay's price-sort, fixed-price and EU-location filters are retained, but do not prove shipping origin. If no safe search term exists, use the storefront manually. Amazon and PcComponentes have no integrated buyer catalogue API; only open permitted public pages when authorised, and stop if blocked.
   - `review_external_candidate` checks supplied observations against the current cart revision: `marketplaceId` (`amazon-es`, `pccomponentes`, `ebay-es`), `currency: "EUR"`, `market: "ES-peninsula"`, `revisionId`, `lineId`, `original`, `candidate` (including `title`, commercial `sellerId`, and reported `availableQuantity` for the selected packs), `operatorConfirmsConditions: true`. For a catalogue listing, include `candidateId` and its product ID; otherwise omit `candidateId` and use the public ASIN, eBay listing number or PcComponentes listing slug as `candidate.productId`. These listing keys do not establish GTIN or authenticity. Agent/user-discovered listings retain **AGENTE/USUARIO · BÚSQUEDA PÚBLICA** provenance, not fictitious API provenance. Prices and stock are supplied, not authenticated by MCP; no total or saving is computed here.
   - `compare_multistore_checkout` receives the same review, `scope`, `operatorConfirmsSameContext`, `original`, `alternativeOrders` and `originalAgain`. B must contain a complete new total for AliExpress's remaining lines and a complete new total for the substituted external line, one `marketplaceId` per order (one order for single-line scope). Each order needs the same commercial line evidence, currency, destination, timestamps and confirmed inclusive final total. B sums complete order totals, not listing prices or an old shipping charge. It rejects different sellers, variants or missing lines, and returns no difference if A changes. Quotes are supplied by the agent/user, not independently authenticated; no cart edits or checkout writes. Tax level C.
   - eBay Browse's authorised `getItem` can provide a concrete listing variation's references and attributes, when present. Up to one detail request per uncached search within the shared five-call budget including OAuth. Estimated stock, lot size and shipping cannot establish physical pack, confirmed stock or final order total. Tested with **synthetic** responses only; live production and real multistore checkout totals remain unvalidated.

For at most five minutes (or until the batch expires, if you're accumulating batches) the bridge shares the latest result and minimal product references for the selected lines and their candidates (source, product ID, clean URL, advertised price, query result and match). Observations from product pages are marked **AGENTE/USUARIO · APORTADA** (supplied by agent/user). `ready-for-quote` means that the data supplied is consistent, with an exact match and enough stock. It never means a winner or a saving. Linked quotes are compared in MCP without authenticating what was observed. Product pages aren't checked automatically yet, and quotes don't reach the panel end to end. Comparing one line doesn't prove savings for the whole basket. [Real test and next steps (in Spanish)](docs/ENSAYO-CATALOGO-REAL-18-LINEAS-2026-12-26.md).

## Standalone MCP

Use the configuration above, removing `"--extension"` from `args` and the comma before it. This lets you work without Chrome and without an HTTP server for the extension. MCP loads the same optional providers file. To skip that file, add `"env": {"TRIMCART_SKIP_LOCAL_ENV": "1"}`. Environment variables you provide directly remain available.

- `get_status` reports providers and tax level without querying stores.
- `compare_product` and `analyze_cart` compare a product or a basket. For an example, ask “Use `compare_product` with `{"product":{"title":"BME280"},"demo":true}`”. Input amounts in `*Cents` fields are whole cents.
- `optimize_with_custom_offers` calculates using only the offers you provide, without querying catalogues.
- `assist_aliexpress`, `open_aliexpress_review` and `get_aliexpress_review` let you prepare lists and review totals manually.

## Troubleshooting and limits

| Symptom | What to check |
| --- | --- |
| Chrome can't find the manifest | Select the folder that contains `manifest.json`. Unzip the ZIP first. |
| A blank page opens when you double-click `sidepanel.html` | The panel doesn't start as a local HTML file. Load the extension in Chrome and click its icon on a web tab. |
| Permission missing, empty basket or the page changed | Click the icon on the loaded cart and check the selection. If reading fails, use Single product and manual offers. |
| **No server** appears | The connection is enabled but failed. Check the process, the port and `/health`. When the connection fails, the panel calculates locally and retries on the next search. |
| MCP returns `cart: null` or `evidence: null` | Check `bridge` in `get_optimized_cart`. `disabled` means `--extension` is missing, `unavailable` means a port problem. With `connected`, check that the port matches and optimise again from Chrome. |
| No savings shown, or costs are pending | Check model, pack, condition, variant, enabled stores, shipping and filters. Shipping shown per line may be shared. The engine avoids adding it up as if the lines were separate orders. |

The [`@cp/core`](packages/core/) engine calculates in cents and keeps unknown costs as pending. For large baskets it limits how many combinations it evaluates. The best proposal depends on the available coverage. **Tax level C** means that automatic customs calculation is turned off. Check final amounts, discounts and taxes in each store before deciding.

## Privacy and development

The extension uses `activeTab`, `scripting`, `storage` and `sidePanel`. It reads the tab when you ask it to. It doesn't read cookies, passwords, addresses or payment details. It stores preferences locally. **Clear panel data** deletes the preferences and reloads the panel to discard the basket and forms. Results already sent to MCP expire separately.

See the [privacy policy](docs/privacy.en.md), the [specification](docs/ESPECIFICACION.md) and the [project status](docs/ESTADO.md). The last two are in Spanish.

```bash
npm run typecheck
npm test
npm run lint
npm run build
npx playwright install chromium
npm run test:e2e
npm run package
```

The E2E tests use Chromium and SYNTHETIC data. They don't need an AliExpress session.

## License

[MIT](LICENSE)

Private support and privacy · Continuous Disintegration · [srm.labs@proton.me](mailto:srm.labs@proton.me)
