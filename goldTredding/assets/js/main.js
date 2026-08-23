/* ============================================================
   Site behaviour. Reads everything from window.SITE (config.js).
   ============================================================ */
(function () {
  "use strict";

  var S = window.SITE;
  var $  = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  /* ---------- read a dotted path off the config ---------- */
  function get(path) {
    return path.split(".").reduce(function (o, k) {
      return o == null ? undefined : o[k];
    }, S);
  }

  /* ---------- map links ---------- */
  var B = S.branch;

  function hasCoords() {
    return typeof B.lat === "number" && typeof B.lng === "number";
  }

  /* Use exact coordinates when they are set, otherwise let the maps app
     resolve the written address. Never guess a pin. */
  function directionsUrl() {
    if (B.googleMapsUrl) return B.googleMapsUrl;
    var dest = hasCoords() ? B.lat + "," + B.lng : B.mapsQuery;
    return "https://www.google.com/maps/dir/?api=1&destination=" +
           encodeURIComponent(dest);
  }

  function appleMapsUrl() {
    if (hasCoords()) {
      return "https://maps.apple.com/?daddr=" + B.lat + "," + B.lng +
             "&q=" + encodeURIComponent(B.name);
    }
    return "https://maps.apple.com/?daddr=" + encodeURIComponent(B.mapsQuery);
  }

  /* ---------- fill config-driven text and links ---------- */
  function hydrate() {
    var fullAddress = B.addressLines.join(", ");

    var values = {
      "brand.name":      S.brand.name,
      "brand.legalName": S.brand.legalName,
      "brand.tagline":   S.brand.tagline,
      "brand.gstin":     S.brand.gstin,
      "brand.trustLine": S.brand.trustLine,
      "brand.phone":     S.brand.phone,
      "brand.email":     S.brand.email,
      "brand.initial":   S.brand.name.trim().charAt(0).toUpperCase(),
      "branch.name":     B.name,
      "branch.city":     B.city,
      "branch.state":    B.state,
      "branch.landmark": B.landmark,
      "branch.address":  fullAddress,
      "branch.coords":   hasCoords()
                           ? Number(B.lat).toFixed(4) + ", " + Number(B.lng).toFixed(4)
                           : B.city + ", " + B.state,
      "policy.fee":      S.policy.transactionFeePct + "%",
      "year":            new Date().getFullYear(),
    };

    $$("[data-bind]").forEach(function (el) {
      var v = values[el.dataset.bind];
      if (v !== undefined) el.textContent = v;
    });

    $$("[data-href]").forEach(function (el) {
      var kind = el.dataset.href;
      if (kind === "tel")       el.href = "tel:" + S.brand.phoneHref;
      if (kind === "whatsapp")  el.href = "https://wa.me/" + S.brand.whatsapp;
      if (kind === "email")     el.href = "mailto:" + S.brand.email;
      if (kind === "directions") { el.href = directionsUrl(); el.target = "_blank";
                                   el.rel = "noopener noreferrer"; }
      if (kind === "applemaps")  { el.href = appleMapsUrl(); el.target = "_blank";
                                   el.rel = "noopener noreferrer"; }
    });

    /* multi-line address blocks */
    $$("[data-address-lines]").forEach(function (el) {
      el.innerHTML = B.addressLines.map(function (l) {
        return l.replace(/[<>&]/g, "");
      }).join("<br>");
    });

    /* opening hours */
    $$("[data-hours]").forEach(function (el) {
      el.innerHTML = "";
      B.hours.forEach(function (h) {
        var row = document.createElement("div");
        row.className = "branch-meta-row";
        row.innerHTML =
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" ' +
          'stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>' +
          '<span class="k"></span><span class="v"></span>';
        row.querySelector(".k").textContent = h.days;
        row.querySelector(".v").textContent = h.time;
        el.appendChild(row);
      });
    });
  }

  /* ---------- header ---------- */
  function header() {
    var head = $(".header");
    if (!head) return;

    var onScroll = function () {
      head.classList.toggle("scrolled", window.scrollY > 20);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });

    var burger = $(".burger");
    var mnav = $(".mobile-nav");
    if (burger && mnav) {
      burger.addEventListener("click", function () {
        var open = mnav.classList.toggle("open");
        burger.classList.toggle("open", open);
        burger.setAttribute("aria-expanded", String(open));
      });
      $$("a", mnav).forEach(function (a) {
        a.addEventListener("click", function () {
          mnav.classList.remove("open");
          burger.classList.remove("open");
          burger.setAttribute("aria-expanded", "false");
        });
      });
    }
  }

  /* ---------- live gold rates ---------- */
  var CURRENCY_SYMBOL = {
    NPR: "Rs.", INR: "₹", AED: "AED ", USD: "$", GBP: "£", EUR: "€", LKR: "Rs.",
  };

  /* Purity ratios, matching the ones the API itself uses. Gold ratios are
     relative to the gold spot price, silver ratios to the silver spot. */
  var TROY_OZ_G = 31.1034768;
  var METAL_SPEC = {
    GOLD_24K:   { spot: "goldUsdOz",      ratio: 1 },
    GOLD_22K:   { spot: "goldUsdOz",      ratio: 22 / 24 },
    GOLD_18K:   { spot: "goldUsdOz",      ratio: 18 / 24 },
    GOLD_14K:   { spot: "goldUsdOz",      ratio: 14 / 24 },
    GOLD_10K:   { spot: "goldUsdOz",      ratio: 10 / 24 },
    SILVER_999: { spot: "silverUsdOz",    ratio: 0.999 },
    SILVER_925: { spot: "silverUsdOz",    ratio: 0.925 },
    PLATINUM_PT950: { spot: "platinumUsdOz", ratio: 0.95 },
    PLATINUM_PT900: { spot: "platinumUsdOz", ratio: 0.90 },
  };

  /* The API's ?region= parameter applies a regional tax multiplier but does
     not convert the currency, so its non-default regions are unusable. We
     rebuild the local price from the spot price and FX rate that the default
     response already carries. Returns null if those fields are missing, in
     which case the caller keeps the API's own numbers. */
  function localise(data) {
    var cfg = S.rates.localise;
    if (!cfg || !cfg.enabled) return null;

    var spot = data.debug && data.debug.spotUsed;
    var fxRow = data.fxSnapshot && data.fxSnapshot["USD_" + cfg.currency];
    var fx = fxRow && fxRow.rate;
    if (!spot || !fx) return null;

    var mult = typeof cfg.multiplier === "number" ? cfg.multiplier : 1;
    var metals = {};

    S.rates.show.forEach(function (item) {
      var spec = METAL_SPEC[item.key];
      var usdOz = spec && spot[spec.spot];
      if (!usdOz) return;
      metals[item.key] = (usdOz / TROY_OZ_G) * fx * mult * spec.ratio;
    });

    if (!Object.keys(metals).length) return null;

    return {
      currency: cfg.currency,
      unit: data.unit || "per_gram",
      updatedAt: data.updatedAt,
      changePercent: data.changePercent,
      metals: metals,
    };
  }

  function money(value, currency) {
    var sym = CURRENCY_SYMBOL[currency] || (currency + " ");
    var n = Math.round(Number(value)).toLocaleString("en-IN");
    return sym + n;
  }

  function buildRateCards() {
    var grid = $("#rate-grid");
    if (!grid) return;

    grid.innerHTML = "";
    S.rates.show.forEach(function (item) {
      var card = document.createElement("div");
      card.className = "rate-card is-loading" + (item.featured ? " featured" : "");
      card.dataset.metal = item.key;
      card.innerHTML =
        '<div class="rate-label"></div>' +
        '<div class="rate-note"></div>' +
        '<div class="rate-value">0000</div>' +
        '<div class="rate-unit">per gram</div>';
      card.querySelector(".rate-label").textContent = item.label;
      card.querySelector(".rate-note").textContent = item.note || "";
      grid.appendChild(card);
    });
  }

  function renderRates(data) {
    var currency = data.currency || "NPR";
    var unit = (data.unit || "per_gram") === "per_gram" ? "per gram" : data.unit;

    S.rates.show.forEach(function (item) {
      var card = $('.rate-card[data-metal="' + item.key + '"]');
      if (!card) return;
      var price = data.metals && data.metals[item.key];
      if (price == null) {
        card.querySelector(".rate-value").textContent = "—";
        card.querySelector(".rate-unit").textContent = "unavailable";
      } else {
        card.querySelector(".rate-value").textContent = money(price, currency);
        card.querySelector(".rate-unit").textContent = unit;
      }
      card.classList.remove("is-loading");
    });

    /* change pill */
    var pill = $("#rate-change");
    if (pill) {
      var chg = data.changePercent;
      if (typeof chg === "number") {
        var up = chg >= 0;
        pill.className = "change-pill " + (up ? "up" : "down");
        pill.textContent = (up ? "▲ +" : "▼ ") + chg.toFixed(2) + "%";
        pill.hidden = false;
      } else {
        pill.hidden = true;
      }
    }

    /* timestamp */
    var stamp = $("#rate-updated");
    if (stamp) {
      var when = data.updatedAt ? new Date(data.updatedAt) : new Date();
      stamp.textContent = "Updated " + when.toLocaleString(undefined, {
        day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
      });
    }
  }

  function ratesError() {
    var fb = S.rates.fallback;

    /* Fall back to the last known rates so the section is never blank. */
    if (fb && fb.metals) {
      renderRates(fb);
      var stamp = $("#rate-updated");
      if (stamp) stamp.textContent = "Indicative rate — call to confirm today's price.";
      var pill = $("#rate-change");
      if (pill) pill.hidden = true;
      return;
    }

    $$(".rate-card").forEach(function (card) {
      card.classList.remove("is-loading");
      card.querySelector(".rate-value").textContent = "—";
      card.querySelector(".rate-unit").textContent = "call for today's rate";
    });
    var stamp2 = $("#rate-updated");
    if (stamp2) stamp2.textContent = "Rate feed unavailable — please call us.";
    var pill2 = $("#rate-change");
    if (pill2) pill2.hidden = true;
  }

  function loadRates() {
    if (!$("#rate-grid")) return;
    var url = S.rates.endpoint +
      (S.rates.region ? "?region=" + encodeURIComponent(S.rates.region) : "");

    fetch(url, { headers: { Accept: "application/json" } })
      .then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      })
      .then(function (data) {
        renderRates(localise(data) || data);
      })
      .catch(function (err) {
        console.warn("[rates]", err);
        ratesError();
      });
  }

  /* ---------- lead form ---------- */
  function form() {
    var f = $("#lead-form");
    if (!f) return;

    var status = $("#form-status");
    var btn = f.querySelector('button[type="submit"]');

    function say(msg, kind) {
      if (!status) return;
      status.textContent = msg;
      status.className = "form-status show " + kind;
    }

    f.addEventListener("submit", function (e) {
      e.preventDefault();
      if (!f.reportValidity()) return;

      var d = new FormData(f);
      var name = (d.get("name") || "").toString().trim();
      var phone = (d.get("phone") || "").toString().trim();
      var grams = (d.get("grams") || "").toString().trim();

      var original = btn.textContent;
      btn.disabled = true;
      btn.textContent = "Sending…";

      var done = function (ok) {
        btn.disabled = false;
        btn.textContent = original;
        if (ok) {
          say("Thank you, " + name + ". We will call you shortly.", "ok");
          f.reset();
        } else {
          say("Could not send. Please call us on " + S.brand.phone + ".", "err");
        }
      };

      /* No backend configured → hand off to WhatsApp. */
      if (!S.form.endpoint) {
        var text = "Hi " + S.brand.name + ", I would like to sell gold.\n" +
                   "Name: " + name + "\nMobile: " + phone +
                   (grams ? "\nQuantity: " + grams + " g" : "");
        window.open("https://wa.me/" + S.brand.whatsapp +
                    "?text=" + encodeURIComponent(text), "_blank", "noopener");
        done(true);
        return;
      }

      fetch(S.form.endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ name: name, phone: phone, grams: grams,
                               source: location.pathname }),
      })
        .then(function (r) { done(r.ok); })
        .catch(function () { done(false); });
    });
  }

  /* ---------- reveal on scroll ---------- */
  function reveal() {
    var els = $$(".reveal");
    if (!els.length) return;
    if (!("IntersectionObserver" in window)) {
      els.forEach(function (el) { el.classList.add("in"); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          en.target.classList.add("in");
          io.unobserve(en.target);
        }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -40px" });
    els.forEach(function (el, i) {
      el.style.transitionDelay = Math.min(i % 4, 3) * 70 + "ms";
      io.observe(el);
    });
  }

  /* ---------- go ---------- */
  function init() {
    hydrate();
    header();
    buildRateCards();
    loadRates();
    form();
    reveal();

    var mins = Number(S.rates.refreshMinutes) || 0;
    if (mins > 0 && $("#rate-grid")) {
      setInterval(loadRates, mins * 60 * 1000);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
