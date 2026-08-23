/* ============================================================
   SITE CONFIG — edit everything here, nothing else.
   Values marked  // ←EDIT  still need your confirmation.
   ============================================================ */

window.SITE = {

  /* ---------- Brand ---------- */
  brand: {
    name: "GOLDON",
    legalName: "Goldon Values Private Limited",
    tagline: "Gold Buyers",
    gstin: "08AANCG3229R1ZV",
    // Short trust line under the hero. The company was registered on
    // 17 Aug 2026, so do NOT claim years of experience here.
    trustLine: "GST registered · Jhunjhunu, Rajasthan",
    phone: "+91 81144 00977",
    phoneHref: "+918114400977",
    whatsapp: "918114400977",
    email: "goldonvalues@gmail.com",
  },

  /* ---------- The one branch ----------
     Source: GST REG-06, principal place of business.
     Annexure A confirms 0 additional places of business.              */
  branch: {
    name: "Main Branch",
    city: "Jhunjhunu",
    state: "Rajasthan",
    addressLines: [
      "Plot No. 1, Road No. 1",
      "Jhunjhunu, Rajasthan 333001",
    ],
    landmark: "In front of Nagar Parishad",

    /* Directions are built from `mapsQuery` (the address) so nothing is
       guessed. Once you have the exact pin, fill lat/lng below and it
       switches to precise coordinates automatically.                  */
    mapsQuery: "Plot No. 1, Road No. 1, In front of Nagar Parishad, Jhunjhunu, Rajasthan 333001",
    lat: null,                                               // ←EDIT (recommended)
    lng: null,                                               // ←EDIT (recommended)
    googleMapsUrl: "",                                       // ←EDIT (optional share link)

    hours: [                                                 // ←EDIT — confirm
      { days: "Monday – Saturday", time: "10:00 AM – 7:00 PM" },
      { days: "Sunday", time: "Closed" },
    ],
  },

  /* ---------- Live rate feed ----------
     IMPORTANT: do NOT use the API's ?region=IN parameter. It applies the
     Indian tax multiplier on top of the NPR-converted price without
     converting the currency, so it returns a number roughly 1.6x too
     high. Instead we read the default response and derive the INR price
     ourselves from the spot price and USD_INR rate it already carries. */
  rates: {
    endpoint: "https://api.orivraa.com/api/market-rates",
    region: "",
    refreshMinutes: 10,

    localise: {
      enabled: true,
      currency: "INR",
      /* Landed-cost multiplier (customs + GST) applied to the raw market
         rate. Calibrated against White Gold's published rate on
         23 Aug 2026: their 24K was Rs.15,547.42/g against a raw market
         rate of Rs.14,163.50/g, a factor of 1.0977. The API's own Indian
         multiplier is 1.10. At 1.10 we land within 0.21% of them.      */
      multiplier: 1.10,                                      // ←EDIT — confirm

      /* Purity ratios against the 24K rate. Note 22K uses the 916
         hallmark figure (0.916), NOT the mathematical 22/24 (0.91667).
         White Gold's 22K of Rs.14,241.44 is exactly 0.916 x their 24K.  */
      purity: {
        GOLD_24K: 1,
        GOLD_22K: 0.916,
        GOLD_18K: 0.75,
        GOLD_14K: 14 / 24,
        GOLD_10K: 10 / 24,
        SILVER_999: 0.999,
        SILVER_925: 0.925,
      },
    },

    /* Shown if the live fetch fails (the API has not enabled CORS yet).
       Refresh these occasionally so the page is never blank.           */
    fallback: {
      currency: "INR",
      unit: "per_gram",
      metals: {
        GOLD_24K: 15580, GOLD_22K: 14271, GOLD_18K: 11685,
        GOLD_14K: 9088,  SILVER_999: 234,
      },
    },

    show: [
      { key: "GOLD_24K",  label: "24K Gold",  note: "999 purity", featured: true },
      { key: "GOLD_22K",  label: "22K Hallmark", note: "916 purity", featured: true },
      { key: "GOLD_18K",  label: "18K Gold",  note: "750 purity" },
      { key: "GOLD_14K",  label: "14K Gold",  note: "585 purity" },
      { key: "SILVER_999", label: "Silver",   note: "999 purity" },
    ],
  },

  /* ---------- Your policy ---------- */
  policy: {
    /* Deducted from the basic rate in the Quick Quotation calculator.
       White Gold charges 3%.                                          */
    transactionFeePct: 3,                                    // ←EDIT — confirm
  },

  /* ---------- Quick quotation calculator ----------
     Which purities the customer can pick from, in order. Keys must
     appear in rates.show.                                             */
  quote: {
    purities: ["GOLD_24K", "GOLD_22K", "GOLD_18K"],
    defaultPurity: "GOLD_22K",
  },

  /* ---------- Lead form ----------
     Empty endpoint = the form opens WhatsApp with the details filled in.
     Paste a Formspree / Apps Script / your own POST URL to collect leads. */
  form: {
    endpoint: "",                                            // ←EDIT (optional)
  },
};
