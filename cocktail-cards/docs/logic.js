/* Pure logic for the cocktail site. Works in the browser (window.Logic) and in Node (for tests). */
(function (root) {
  "use strict";

  var FRACTIONS = [[0.125, "\u215B"], [0.25, "\u00BC"], [0.33, "\u2153"], [0.375, "\u215C"],
                   [0.5, "\u00BD"], [0.67, "\u2154"], [0.75, "\u00BE"]];

  function formatAmount(a) {
    if (a === null || a === undefined) return "";
    var whole = Math.floor(a + 1e-9), frac = a - whole;
    if (frac < 0.02) return String(whole);
    for (var i = 0; i < FRACTIONS.length; i++) {
      if (Math.abs(frac - FRACTIONS[i][0]) < 0.02) return (whole ? String(whole) : "") + FRACTIONS[i][1];
    }
    return String(Math.round(a * 100) / 100);
  }

  function unitLabel(unit, amount) {
    var plural = amount !== null && amount !== undefined && amount > 1;
    switch (unit) {
      case "oz": case "ml": case "g": return unit;
      case "dash": return plural ? "dashes" : "dash";
      case "drop": return plural ? "drops" : "drop";
      case "barspoon": return plural ? "barspoons" : "barspoon";
      case "slice": return plural ? "slices" : "slice";
      case "sprigs": return plural ? "sprigs" : "sprig";
      case "pinch": return plural ? "pinches" : "pinch";
      case "can": return plural ? "cans" : "can";
      case "leaves": return "leaves";
      default: return "";
    }
  }

  /* One display line for an ingredient: {text, prefix} where prefix may be "Top:" etc. */
  function ingredientLine(ing) {
    var a = ing.amount, u = ing.unit, item = ing.item;
    if (u === "top") return { prefix: "Top", qty: "Top", name: item, text: item };
    if (u === "float") return { prefix: "Float", qty: "Float", name: item, text: item };
    if (u === "rinse") return { prefix: "Rinse", qty: "Rinse", name: item, text: item };
    if (a === null || a === undefined) return { prefix: "", qty: "", name: item, text: item };
    var qty = [formatAmount(a), unitLabel(u, a)].filter(Boolean).join(" ");
    return { prefix: "", qty: qty, name: item, text: [qty, item].filter(Boolean).join(" ") };
  }

  function titleOf(r) { return r.title || "Untitled"; }

  function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }

  /* ---------- index ---------- */
  function buildIndex(recipesJson, ingJson, sourcesJson) {
    var recipes = recipesJson.recipes.slice();
    var rules = {
      assume: new Set(ingJson.assume_on_hand),
      generic: new Set(ingJson.generic_spirits),
      anyAmaro: new Set(ingJson.any_amaro),
      groups: ingJson.substitute_groups,
      family: {}, category: {}, known: new Set(), homemadeInfo: {}
    };
    ingJson.ingredients.forEach(function (x) {
      rules.category[x.name] = x.category;
      if (x.family) rules.family[x.name] = x.family;
      rules.known.add(x.name);
    });
    ingJson.homemade.forEach(function (x) {
      rules.category[x.name] = x.category;
      rules.known.add(x.name);
      rules.homemadeInfo[x.name] = x;
    });
    var byId = {}, byIngredient = {};
    recipes.forEach(function (r) {
      byId[r.id] = r;
      var names = new Set();
      r.ingredients.forEach(function (i) { names.add(i.canonical); });
      r._names = names;
      names.forEach(function (n) { (byIngredient[n] = byIngredient[n] || []).push(r.id); });
      var src = r.source || {};
      r._hay = [
        r.title, r.glassware, r.method, r.garnish, src.creator, src.bar, src.city, src.name,
        (r.tags || []).join(" "), (r.base_spirits || []).join(" "),
        r.ingredients.map(function (i) { return i.item + " " + i.canonical; }).join(" ")
      ].filter(Boolean).join(" ").toLowerCase();
    });
    return { recipes: recipes, byId: byId, byIngredient: byIngredient, rules: rules,
             ingredients: ingJson.ingredients, homemade: ingJson.homemade, sources: sourcesJson || null };
  }

  /* ---------- "can I make it" ---------- */
  function satisfiedName(idx, name, owned, loose) {
    var R = idx.rules;
    if (owned.has(name) || R.assume.has(name)) return true;
    if (!loose) return false;
    var o;
    if (R.generic.has(name)) {
      var fam = R.family[name];
      for (o of owned) if (R.family[o] && R.family[o] === fam) return true;
    }
    if (R.anyAmaro.has(name)) {
      for (o of owned) if (R.category[o] === "amaro") return true;
    }
    for (var g = 0; g < R.groups.length; g++) {
      if (R.groups[g].indexOf(name) >= 0) {
        for (var k = 0; k < R.groups[g].length; k++) if (owned.has(R.groups[g][k])) return true;
      }
    }
    return false;
  }

  /* Returns null when satisfied, otherwise a label for what is missing. */
  function missingLabel(idx, ing, owned, loose, home) {
    if (satisfiedName(idx, ing.canonical, owned, loose)) return null;
    if (ing.homemade && home) {
      var bases = (ing.made_from || []).filter(function (m) { return idx.rules.known.has(m); });
      var unmet = bases.filter(function (m) { return !satisfiedName(idx, m, owned, loose); });
      if (unmet.length === 0) return null;
      if (unmet.length === 1) return unmet[0];
      return ing.canonical + " (house-made)";
    }
    return ing.homemade ? ing.canonical + " (house-made)" : ing.canonical;
  }

  function missingFor(idx, r, owned, loose, home) {
    var out = [];
    r.ingredients.forEach(function (ing) {
      var m = missingLabel(idx, ing, owned, loose, home);
      if (m !== null) out.push(m);
    });
    return out;
  }

  function makeable(idx, owned, opts) {
    opts = opts || {};
    var max = opts.maxMissing || 0, res = [];
    idx.recipes.forEach(function (r) {
      var miss = missingFor(idx, r, owned, opts.loose !== false, opts.home !== false);
      if (miss.length <= max) res.push({ recipe: r, missing: miss });
    });
    return res;
  }

  function shoppingList(near) {
    var counts = {};
    near.forEach(function (n) {
      if (n.missing.length === 1) {
        var k = n.missing[0];
        (counts[k] = counts[k] || []).push(n.recipe);
      }
    });
    return Object.keys(counts).map(function (k) { return { name: k, recipes: counts[k] }; })
      .sort(function (a, b) { return b.recipes.length - a.recipes.length || a.name.localeCompare(b.name); });
  }

  /* ---------- search ---------- */
  function sortByTitle(list) {
    return list.sort(function (a, b) { return titleOf(a).toLowerCase().localeCompare(titleOf(b).toLowerCase()); });
  }

  function anyIn(set, values) {
    for (var i = 0; i < values.length; i++) if (set.has(values[i])) return true;
    return false;
  }

  function search(idx, query, f, owned, opts) {
    f = f || {};
    var tokens = (query || "").toLowerCase().split(/\s+/).filter(Boolean);
    var okIds = null;
    if (f.canMake) {
      okIds = new Set(makeable(idx, owned, opts).map(function (m) { return m.recipe.id; }));
    }
    var out = idx.recipes.filter(function (r) {
      for (var i = 0; i < tokens.length; i++) if (r._hay.indexOf(tokens[i]) < 0) return false;
      if (f.spirits && f.spirits.size && !anyIn(f.spirits, r.base_spirits || [])) return false;
      if (f.tags && f.tags.size) { for (var t of f.tags) if ((r.tags || []).indexOf(t) < 0) return false; }
      if (f.glass && f.glass.size && !(r.glassware && f.glass.has(r.glassware))) return false;
      if (f.method && f.method.size && !(r.method && f.method.has(r.method))) return false;
      if (f.source && f.source.size && !(r.source && f.source.has(r.source.type))) return false;
      if (f.noAlcohol && !r.non_alcoholic) return false;
      if (f.noPrep && (r.tags || []).indexOf("needs-prep") >= 0) return false;
      if (okIds && !okIds.has(r.id)) return false;
      return true;
    });
    return sortByTitle(out);
  }

  function facets(idx) {
    function count(fn) {
      var m = {};
      idx.recipes.forEach(function (r) {
        var v = fn(r); if (!v) return;
        (Array.isArray(v) ? v : [v]).forEach(function (x) { m[x] = (m[x] || 0) + 1; });
      });
      return Object.keys(m).map(function (k) { return { name: k, count: m[k] }; })
        .sort(function (a, b) { return b.count - a.count || a.name.localeCompare(b.name); });
    }
    return {
      spirits: count(function (r) { return r.base_spirits; }),
      tags: count(function (r) { return (r.tags || []).filter(function (t) { return t !== "non-alcoholic" && t !== "needs-prep"; }); }),
      glass: count(function (r) { return r.glassware; }),
      method: count(function (r) { return r.method; }),
      source: count(function (r) { return r.source && r.source.type; })
    };
  }

  /* ---------- similar drinks ---------- */
  function similar(idx, id, n) {
    var base = idx.byId[id]; if (!base) return [];
    var skip = idx.rules.assume;
    var A = new Set(Array.from(base._names).filter(function (x) { return !skip.has(x); }));
    var scored = [];
    idx.recipes.forEach(function (r) {
      if (r.id === id) return;
      var B = new Set(Array.from(r._names).filter(function (x) { return !skip.has(x); }));
      var inter = 0; A.forEach(function (x) { if (B.has(x)) inter++; });
      var union = A.size + B.size - inter;
      if (inter > 0 && union > 0) scored.push({ recipe: r, score: inter / union, shared: inter });
    });
    scored.sort(function (a, b) { return b.score - a.score || titleOf(a.recipe).localeCompare(titleOf(b.recipe)); });
    return scored.slice(0, n || 6);
  }

  var api = { formatAmount: formatAmount, ingredientLine: ingredientLine, titleOf: titleOf, cap: cap,
              buildIndex: buildIndex, satisfiedName: satisfiedName, missingFor: missingFor,
              makeable: makeable, shoppingList: shoppingList, search: search, facets: facets, similar: similar };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Logic = api;
})(typeof window !== "undefined" ? window : this);
