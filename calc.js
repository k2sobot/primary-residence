"use strict";
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.HomeCgt = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  /* 2027 year of assessment, 1 March 2026 to 28 February 2027.
     Brackets and rebates: SARS rates for individuals.
     Primary residence exclusion R3 000 000 and annual exclusion R50 000:
     SARS Budget 2026 FAQ, exclusions from the 2027 year.
     Inclusion rate 40% (unchanged; maximum effective rate 18%).
     Apportionment: the exclusion is set against the untainted portion only
     and is not itself scaled. Comprehensive Guide to CGT, chapter 11. */
  var BRACKETS = [
    { min: 0, max: 245100, base: 0, rate: 18 },
    { min: 245100, max: 383100, base: 44118, rate: 26 },
    { min: 383100, max: 530200, base: 79998, rate: 31 },
    { min: 530200, max: 695800, base: 125599, rate: 36 },
    { min: 695800, max: 887000, base: 185215, rate: 39 },
    { min: 887000, max: 1878600, base: 259783, rate: 41 },
    { min: 1878600, max: Infinity, base: 666339, rate: 45 }
  ];
  var REBATES = [17820, 27585, 30834];
  var CRED1 = 364, CRED2 = 246;
  var RESIDENCE = 3000000;
  var RESIDENCE_OLD = 2000000;
  var ANNUAL = 50000;
  var INCLUSION = 0.4;
  var HA_CAP = 2;

  function num(v) {
    var n = Number(v);
    return isFinite(n) ? n : 0;
  }

  function taxOn(x) {
    x = num(x);
    if (x <= 0) return 0;
    for (var i = 0; i < BRACKETS.length; i++) {
      var b = BRACKETS[i];
      if (x > b.min && x <= b.max) return b.base + (b.rate * (x - b.min)) / 100;
    }
    return 0;
  }

  function creditYear(members) {
    members = Math.max(0, Math.round(num(members)));
    if (members <= 0) return 0;
    var c = CRED1;
    if (members >= 2) c += CRED1;
    if (members > 2) c += (members - 2) * CRED2;
    return c * 12;
  }

  function normalTax(taxable, age, members) {
    var gross = taxOn(Math.max(0, num(taxable)));
    var rebate = REBATES[Math.max(0, Math.min(2, Math.round(num(age))))];
    var credit = creditYear(members);
    return Math.max(0, gross - rebate - credit);
  }

  function applyAnnual(amount, annual) {
    if (amount >= 0) {
      var used = Math.min(amount, annual);
      return { net: amount - used, used: used };
    }
    var usedLoss = Math.min(-amount, annual);
    return { net: amount + usedLoss, used: usedLoss };
  }

  function includedOf(net) {
    return Math.max(0, net) * INCLUSION;
  }

  function bandAt(at) {
    for (var i = 0; i < BRACKETS.length; i++) {
      var b = BRACKETS[i];
      if (at >= b.min && at < b.max) return b;
    }
    return BRACKETS[BRACKETS.length - 1];
  }

  function bands(from, amount) {
    var out = [];
    if (!(amount > 0)) return out;
    var left = amount;
    var at = Math.max(0, from);
    var guard = 0;
    while (left > 1e-6 && guard < 12) {
      guard += 1;
      var b = bandAt(at);
      var room = b.max === Infinity ? left : Math.min(left, b.max - at);
      if (!(room > 1e-9)) break;
      out.push({
        from: at,
        to: at + room,
        rate: b.rate,
        slice: room,
        tax: (b.rate * room) / 100
      });
      at += room;
      left -= room;
    }
    return out;
  }

  function blankHa(v) {
    return v === "" || v === null || typeof v === "undefined";
  }

  function settle(afterResidence, other, annual, income, age, members) {
    var combined = applyAnnual(afterResidence + other, annual);
    var alone = applyAnnual(other, annual);
    var incBoth = includedOf(combined.net);
    var incOther = includedOf(alone.net);
    var taxBoth = normalTax(income + incBoth, age, members);
    var taxOther = normalTax(income + incOther, age, members);
    return {
      annualUsed: combined.used,
      net: combined.net,
      included: incBoth,
      includedOther: incOther,
      assessed: Math.max(0, -combined.net),
      taxWith: taxBoth,
      taxWithoutHouse: taxOther,
      extra: taxBoth - taxOther,
      bands: bands(income + incOther, Math.max(0, incBoth - incOther))
    };
  }

  function portion(yourGain, qualFrac, cap) {
    var qualGain = yourGain * qualFrac;
    var nonQual = yourGain - qualGain;
    var disregarded, qualLeft;
    if (qualGain >= 0) {
      disregarded = Math.min(qualGain, cap);
      qualLeft = qualGain - disregarded;
    } else {
      disregarded = Math.max(qualGain, -cap);
      qualLeft = qualGain - disregarded;
    }
    return {
      qualGain: qualGain,
      nonQual: nonQual,
      disregarded: disregarded,
      after: nonQual + qualLeft
    };
  }

  function compute(o) {
    o = o || {};
    var proceeds = Math.max(0, num(o.proceeds));
    var base = Math.max(0, num(o.base));
    var sharePct = Math.min(100, Math.max(0, num(o.share)));
    var share = sharePct / 100;
    var yearsOwned = Math.max(0, num(o.yearsOwned));
    var yearsResident = Math.max(0, num(o.yearsResident));
    var tradePct = Math.min(100, Math.max(0, num(o.trade)));
    var haBlank = blankHa(o.hectares);
    var hectares = haBlank ? 0 : Math.max(0, num(o.hectares));
    var income = Math.max(0, num(o.income));
    var age = Math.max(0, Math.min(2, Math.round(num(o.age))));
    var members = Math.max(0, Math.min(12, Math.round(num(o.members))));
    var other = num(o.other);

    var error = "";
    if (!(yearsOwned > 0)) error = "Years owned has to be more than zero.";
    else if (yearsResident > yearsOwned + 1e-9) error = "Years lived there cannot exceed years owned.";

    var disqualified = tradePct >= 50 - 1e-9;
    var timeFrac = yearsOwned > 0 ? Math.min(1, yearsResident / yearsOwned) : 0;
    var domesticFrac = disqualified ? 0 : (100 - tradePct) / 100;
    var landOver = !haBlank && hectares > HA_CAP;
    var landFrac = landOver ? HA_CAP / hectares : 1;
    var qualFrac = disqualified ? 0 : timeFrac * domesticFrac * landFrac;

    var wholeGain = proceeds - base;
    var yourGain = wholeGain * share;
    var cap = RESIDENCE * share;
    var capOld = RESIDENCE_OLD * share;
    var nowPart = portion(yourGain, qualFrac, cap);
    var oldPart = portion(yourGain, qualFrac, capOld);
    var now = settle(nowPart.after, other, ANNUAL, income, age, members);
    var old = settle(oldPart.after, other, ANNUAL, income, age, members);

    return {
      error: error,
      proceeds: proceeds,
      base: base,
      wholeGain: wholeGain,
      sharePct: sharePct,
      yourGain: yourGain,
      yearsOwned: yearsOwned,
      yearsResident: yearsResident,
      tradePct: tradePct,
      hectares: hectares,
      landOver: landOver,
      disqualified: disqualified,
      timeFrac: timeFrac,
      domesticFrac: domesticFrac,
      landFrac: landFrac,
      qualFrac: qualFrac,
      qualGain: nowPart.qualGain,
      nonQual: nowPart.nonQual,
      cap: cap,
      disregarded: nowPart.disregarded,
      after: nowPart.after,
      other: other,
      annual: ANNUAL,
      annualUsed: now.annualUsed,
      net: now.net,
      included: now.included,
      includedOther: now.includedOther,
      assessed: now.assessed,
      income: income,
      age: age,
      members: members,
      taxWithoutHouse: now.taxWithoutHouse,
      taxWith: now.taxWith,
      extra: now.extra,
      extraOld: old.extra,
      savedByIncrease: old.extra - now.extra,
      bands: now.bands,
      residence: RESIDENCE,
      residenceOld: RESIDENCE_OLD
    };
  }

  return {
    compute: compute,
    taxOn: taxOn,
    normalTax: normalTax,
    RESIDENCE: RESIDENCE,
    RESIDENCE_OLD: RESIDENCE_OLD,
    ANNUAL: ANNUAL,
    INCLUSION: INCLUSION,
    brackets: BRACKETS,
    rebates: REBATES
  };
});
