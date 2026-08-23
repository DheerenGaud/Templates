# Goldon Values — Landing Page

Static two-page site for **Goldon Values Private Limited**, gold buyers in
Jhunjhunu, Rajasthan. Structure follows whitegold.money: **Find our branch**,
**Live gold rate**, **Sell gold**, **Release gold**.

No build step, no dependencies. Serve the folder (`python3 -m http.server`) or
drop it on Netlify / Vercel / GitHub Pages / nginx.

## Files

| File | What it is |
|---|---|
| `index.html` | Landing page — hero + lead form, live rates, 7-step flow, release gold, branch, FAQ |
| `branch.html` | "Find a branch near you" — address, hours, directions |
| `assets/js/config.js` | **The only file you edit.** Brand, phone, branch, rate feed, policy |
| `assets/js/main.js` | Config injection, rate fetch + INR conversion, form, menu, reveals |
| `assets/css/styles.css` | All styles |

## Business details already filled in

Taken from the GST registration certificate (`AA080826061664T_RC17082026.pdf`):

- Legal name: **Goldon Values Private Limited**
- GSTIN: **08AANCG3229R1ZV** (shown in the footer)
- Address: Plot No. 1, Road No. 1, in front of Nagar Parishad, Jhunjhunu,
  Rajasthan 333001
- Annexure A confirms **0 additional places of business** — the single-branch
  design matches your registration
- Phone `+91 81144 00977`, email `goldonvalues@gmail.com`

The certificate spells it "Nagar Prisad"; the site uses the correct
**Nagar Parishad**.

## ⚠ Three things that still need your decision

### 1. No experience claim on the site

The company was registered **17 August 2026**. The template this was modelled on
advertises "8 years of turning your gold into money" — that claim has been
removed, not adapted. The hero now reads `brand.trustLine` ("GST registered ·
Jhunjhunu, Rajasthan"). Do not put a years-in-business figure there until it is
true.

### 2. Set the exact map pin

`branch.lat` / `branch.lng` are `null`, so the directions buttons currently send
the **written address** to Google/Apple Maps rather than a guessed coordinate.
That works, but a pin is better. Open Google Maps, right-click your shop, click
the coordinates at the top of the menu, and paste them into `lat` and `lng` —
the buttons and the coordinate readout switch over automatically.

### 3. Confirm the transaction fee

`policy.transactionFeePct` is set to `3`, matching White Gold's service charge.
It appears in the rates disclaimer, the FAQ, and — as a deduction — in the Quick
Quotation calculator. Set it to your real figure.

## Quick quotation calculator

Sits under the rate cards on the landing page. The customer enters a weight and
picks a purity; it shows basic rate, the service-charge deduction, and the final
quotation, recalculating whenever fresh rates arrive. Same layout as White
Gold's. Configure which purities appear with `quote.purities` /
`quote.defaultPurity`.

## Live gold rate — and a bug in your API

Rates come from `https://api.orivraa.com/api/market-rates`.

### Do not use `?region=IN`

The region parameter applies the regional tax multiplier **without converting
the currency**. `?region=IN` returns `24928` still labelled `"currency":"NPR"` —
that is the NPR-converted price times India's multiplier, roughly **1.6× too
high** to show as rupees. Displaying it would badly misquote customers.

So `rates.region` is left `""` and the site derives the INR price itself from
the `debug.spotUsed` spot price and `fxSnapshot.USD_INR` rate that the default
response already carries, using the same purity ratios the API uses (24K = 1.0,
22K = 22/24, 18K = 0.75, 14K = 14/24, silver 999 = 0.999). This reproduces the
API's own arithmetic exactly — verified against its NPR output.

Controlled by `rates.localise`:

```js
localise: { enabled: true, currency: "INR", multiplier: 1.10, purity: {...} }
```

### How the multiplier was calibrated

Checked against White Gold's published rate on 23 Aug 2026:

| | White Gold | This site | Difference |
|---|---|---|---|
| 24K | ₹15,547.42/g | ₹15,580/g | +0.21% |
| 22K | ₹14,241.44/g | ₹14,271/g | +0.21% |

The raw market rate that day was ₹14,163.50/g, so White Gold's 24K works out to
**1.0977×** — the Indian landed cost (customs + GST). The API's own Indian
multiplier is 1.10, which is what `multiplier` is set to. The residual 0.2% is
spot/FX timing.

### 22K uses the 916 hallmark ratio, not 22/24

White Gold's 22K of ₹14,241.44 is **exactly** 0.916 × their 24K, not the
mathematical 22/24 (0.91667, which would give ₹14,251.80). `localise.purity`
therefore sets `GOLD_22K: 0.916`. The API itself uses 0.91667, so this is a
deliberate divergence to match Indian hallmark convention.

Fixing the region parameter server-side would let you delete this whole block.

### CORS is not enabled

The endpoint sends **no `Access-Control-Allow-Origin` header**, so browsers block
the request and the page falls back to the static rates in `rates.fallback`
(currently seeded with correct INR values). Check with:

```sh
curl -sD - -o /dev/null -H "Origin: https://yoursite.com" \
  https://api.orivraa.com/api/market-rates | grep -i access-control
```

Nothing printed means it is still missing. In Express:

```js
app.use("/api/market-rates", (req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  next();
});
```

Once that header exists the live rates appear on their own — no change here.

## Lead form

`form.endpoint` is `""`, so submitting opens WhatsApp to `918114400977` with the
name, number and quantity pre-filled — no backend needed. To collect leads
properly, paste a Formspree / Apps Script / your own POST URL; it receives JSON
`{ name, phone, grams, source }`.

## Before going live

- [ ] Set `branch.lat` / `branch.lng` and test directions on a phone
- [ ] Confirm `policy.transactionFeePct` and the opening hours
- [ ] Enable CORS on the rates API, then confirm live rates load
- [ ] Decide `rates.localise.multiplier` (buying rate vs retail rate)
- [ ] Review the KYC and payment wording against your actual process
- [ ] Add a favicon and an OG share image
- [ ] Move `AA080826061664T_RC17082026.pdf` out of the web root — it is a
      registration document and should not be publicly served
