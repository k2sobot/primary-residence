"use strict";
var assert = require("assert");
var c = require("./calc.js");

function close(actual, expected, label) {
  var gap = Math.abs(actual - expected);
  var tol = Math.max(0.05, Math.abs(expected) * 1e-9);
  assert.ok(gap <= tol, label + ": " + actual + " vs " + expected);
}

var FULL = { share: 100, yearsOwned: 10, yearsResident: 10, trade: 0, hectares: "", income: 400000, age: 0, members: 0, other: 0 };

function run(over) {
  var o = {};
  Object.keys(FULL).forEach(function (k) { o[k] = FULL[k]; });
  Object.keys(over).forEach(function (k) { o[k] = over[k]; });
  return c.compute(o);
}

(function brackets() {
  close(c.taxOn(245100), 44118, "18% top");
  close(c.taxOn(383100), 79998, "26% top");
  close(c.taxOn(530200), 125599, "31% top");
  close(c.taxOn(695800), 185215, "36% top");
  close(c.taxOn(887000), 259783, "39% top");
  close(c.taxOn(1878600), 666339, "41% top");
  close(c.normalTax(400000, 0, 0), 67417, "tax on R400 000 under 65");
  close(c.rebates[0], 17820, "primary rebate");
  close(c.rebates[1], 27585, "65+ cumulative");
  close(c.rebates[2], 30834, "75+ cumulative");
})();

/* The card opens on a R4 million gain. R3 million comes off, then the
   R50 000 annual exclusion, and 40% of the rest is taxed on R400 000. */
(function defaults() {
  var r = run({ proceeds: 5500000, base: 1500000, yearsOwned: 12, yearsResident: 12 });
  assert.strictEqual(r.error, "");
  close(r.wholeGain, 4000000, "gain");
  close(r.qualFrac, 1, "all qualifies");
  close(r.disregarded, 3000000, "R3 million disregarded");
  close(r.after, 1000000, "R1 million left");
  close(r.net, 950000, "after the annual exclusion");
  close(r.included, 380000, "40% included");
  close(r.extra, 132816, "extra tax");
  close(r.extraOld, 294676, "tax if the exclusion were still R2 million");
  close(r.savedByIncrease, 161860, "what the 2026 increase saves");
  var bandTax = r.bands.reduce(function (s, b) { return s + b.tax; }, 0);
  close(bandTax, 132816, "bands add up to the extra tax");
  assert.deepStrictEqual(r.bands.map(function (b) { return b.rate; }), [31, 36, 39]);
})();

/* ABC guide example: proceeds R3,5 million, base cost R1,05 million,
   gain R2,45 million. The guide stopped at a R450 000 gain because the
   exclusion was R2 million. Under the R3 million exclusion the gain is nil.
   SARS's own updated example page still prints R450 000. That arithmetic is wrong. */
(function sarsExample() {
  var r = run({ proceeds: 3500000, base: 1050000 });
  close(r.wholeGain, 2450000, "ABC gain");
  close(r.after, 0, "fully inside R3 million");
  close(r.extra, 0, "no tax");
  close(r.extraOld, 51090, "the leftover under a R2 million exclusion, on this table");
})();

/* Comprehensive guide, example 1. Mary lived there 7 of 12 years.
   5/12 of a R3 million gain stays taxable. The exclusion is not scaled. */
(function mary() {
  var r = run({ proceeds: 4000000, base: 1000000, yearsOwned: 12, yearsResident: 7 });
  close(r.qualGain, 1750000, "7/12 untainted");
  close(r.nonQual, 1250000, "5/12 let");
  close(r.disregarded, 1750000, "untainted portion under the cap");
  close(r.after, 1250000, "guide's capital gain before the annual exclusion");
  close(r.net, 1200000, "annual exclusion then applies");
})();

/* Comprehensive guide, example 2. Yolandi: 10 of 25 years resident,
   35% of the floor in trade. Untainted R533 000, tainted R1 517 000.
   The higher cap does not change her result. */
(function yolandi() {
  var r = run({ proceeds: 2650000, base: 600000, yearsOwned: 25, yearsResident: 10, trade: 35 });
  close(r.qualGain, 533000, "untainted");
  close(r.after, 1517000, "balance subject to CGT before the annual exclusion");
  close(r.disregarded, 533000, "the whole untainted portion");
})();

/* Half share. The R3 million is per residence, split by the interest. */
(function spouse() {
  var r = run({ proceeds: 5500000, base: 1500000, share: 50, yearsOwned: 12, yearsResident: 12 });
  close(r.yourGain, 2000000, "half the gain");
  close(r.cap, 1500000, "half the exclusion");
  close(r.after, 500000, "left after her half of the exclusion");
  close(r.extra, 58290, "her tax on R400 000 of other income");
})();

/* A loss inside the exclusion is disregarded. It is not a capital loss. */
(function smallLoss() {
  var r = run({ proceeds: 1000000, base: 1700000 });
  close(r.yourGain, -700000, "loss");
  close(r.after, 0, "disregarded");
  close(r.assessed, 0, "nothing to carry forward");
  close(r.extra, 0, "no tax");
})();

/* Only the loss above R3 million survives, and the annual exclusion shrinks it. */
(function bigLoss() {
  var r = run({ proceeds: 1000000, base: 5000000 });
  close(r.yourGain, -4000000, "loss");
  close(r.after, -1000000, "R1 million left");
  close(r.net, -950000, "annual exclusion reduces the loss");
  close(r.assessed, 950000, "carried forward");
  close(r.included, 0, "a loss is not deducted from salary");
})();

/* The house can use annual-exclusion room the other gains would have had. */
(function otherGains() {
  var r = run({ proceeds: 2000000, base: 1000000, other: 80000 });
  close(r.after, 0, "the house itself is inside the exclusion");
  close(r.extra, 0, "it does not eat the annual exclusion");
  var bite = run({ proceeds: 4030000, base: 1000000, other: 80000 });
  /* gain 3 030 000, after residence 30 000, plus other 80 000. */
  close(bite.after, 30000, "R30 000 left from the house");
  close(bite.extra, 3720, "31% of the R12 000 of inclusion the house adds");
})();

/* Half the floor or more given over to trade: not mainly a home. */
(function mainly() {
  var r = run({ proceeds: 2000000, base: 1000000, trade: 50 });
  assert.strictEqual(r.disqualified, true);
  close(r.after, 1000000, "no exclusion");
  var office = run({ proceeds: 2000000, base: 1000000, trade: 20 });
  close(office.qualGain, 800000, "the domestic 80%");
  close(office.after, 200000, "the office");
})();

/* Four hectares: only two qualify. Area split, which the note admits. */
(function land() {
  var r = run({ proceeds: 5000000, base: 1000000, hectares: 4 });
  close(r.landFrac, 0.5, "two of four hectares");
  close(r.qualGain, 2000000, "untainted half");
  close(r.after, 2000000, "the extra land");
  var plot = run({ proceeds: 5000000, base: 1000000, hectares: "" });
  close(plot.landFrac, 1, "blank means within two hectares");
})();

(function errors() {
  assert.ok(run({ proceeds: 1, base: 0, yearsOwned: 0, yearsResident: 0 }).error);
  assert.ok(run({ proceeds: 1, base: 0, yearsOwned: 5, yearsResident: 6 }).error);
})();

/* A 65-year-old's rebate changes the tax. R153 250 is the threshold. */
(function older() {
  var young = run({ proceeds: 5500000, base: 1500000, income: 0, yearsOwned: 12, yearsResident: 12 });
  var old = run({ proceeds: 5500000, base: 1500000, income: 0, age: 1, yearsOwned: 12, yearsResident: 12 });
  assert.ok(old.extra < young.extra, "the secondary rebate lowers the tax: " + old.extra + " vs " + young.extra);
  close(c.normalTax(153250, 1, 0), 0, "no tax at the 65+ threshold");
})();

console.log("primary-residence tests pass");
