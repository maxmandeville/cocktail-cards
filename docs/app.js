(function () {
  "use strict";
  var L = window.Logic;
  var app = document.getElementById("app");
  var IDX = null, SRC = null, FACETS = null;

  /* ---------- small helpers ---------- */
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } }
  };
  function esc(s) {
    return String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function enc(s) { return encodeURIComponent(s); }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function debounce(fn, ms) { var t; return function () { var a = arguments; clearTimeout(t); t = setTimeout(function () { fn.apply(null, a); }, ms); }; }

  var state = {
    query: "", showFilters: false,
    f: { spirits: new Set(), tags: new Set(), glass: new Set(), method: new Set(), source: new Set(), noAlcohol: false, noPrep: false, canMake: false },
    owned: new Set(store.get("ccOwned", [])),
    loose: store.get("ccLoose", true), home: store.get("ccHome", true),
    barTab: "list", barQuery: ""
  };
  function saveBar() { store.set("ccOwned", Array.from(state.owned)); store.set("ccLoose", state.loose); store.set("ccHome", state.home); }
  function opts(extra) { return Object.assign({ loose: state.loose, home: state.home }, extra || {}); }

  /* ---------- shared fragments ---------- */
  function recipeCard(r, extra) {
    var bits = [];
    if (r.base_spirits && r.base_spirits.length) bits.push(r.base_spirits.join(", "));
    if (r.glassware) bits.push(r.glassware);
    if (r.method) bits.push(r.method);
    var tags = (r.tags || []).slice(0, 4).map(function (t) { return '<span class="tag">' + esc(t) + "</span>"; }).join("");
    return '<a class="card" href="#/recipe/' + enc(r.id) + '"><div class="t">' + esc(L.titleOf(r)) + '</div>' +
      '<div class="s">' + esc(bits.join(" \u00B7 ")) + "</div><div>" + tags + "</div>" +
      (extra ? '<div class="s">' + extra + "</div>" : "") + "</a>";
  }
  function setTab(name) {
    document.querySelectorAll(".tabs a").forEach(function (a) { a.classList.toggle("on", a.getAttribute("data-tab") === name); });
  }
  function chipRow(items, set, key) {
    return '<div class="chips">' + items.map(function (it) {
      return '<button class="chip" data-f="' + key + '" data-v="' + esc(it.name) + '" aria-pressed="' + set.has(it.name) + '">' + esc(it.name) + " (" + it.count + ")</button>";
    }).join("") + "</div>";
  }

  /* ---------- browse ---------- */
  function renderBrowse() {
    setTab("browse");
    var f = state.f;
    app.innerHTML =
      '<input id="q" type="search" placeholder="Search drinks, ingredients, bars\u2026" value="' + esc(state.query) + '" aria-label="Search" autocomplete="off">' +
      '<div class="row between" style="margin:8px 0"><div class="row"><button id="ftoggle" aria-expanded="' + state.showFilters + '">Filters</button>' +
      '<button id="rand">Random drink</button></div><span id="n" class="muted small"></span></div>' +
      '<div id="filters" class="panel" ' + (state.showFilters ? "" : "hidden") + ">" +
        '<h3>Base spirit</h3>' + chipRow(FACETS.spirits, f.spirits, "spirits") +
        '<h3>Style</h3>' + chipRow(FACETS.tags, f.tags, "tags") +
        '<h3>Glass</h3>' + chipRow(FACETS.glass, f.glass, "glass") +
        '<h3>Method</h3>' + chipRow(FACETS.method, f.method, "method") +
        '<h3>Source</h3>' + chipRow(FACETS.source, f.source, "source") +
        '<label class="switch"><input type="checkbox" data-t="noAlcohol"' + (f.noAlcohol ? " checked" : "") + '> No alcohol</label>' +
        '<label class="switch"><input type="checkbox" data-t="noPrep"' + (f.noPrep ? " checked" : "") + '> Skip drinks that need house-made prep</label>' +
        '<label class="switch"><input type="checkbox" data-t="canMake"' + (f.canMake ? " checked" : "") + '> Only what I can make (' + state.owned.size + ' in my bar)</label>' +
        '<div class="row" style="margin:6px 0"><button id="clear">Clear filters</button></div>' +
      "</div><div id=\"results\"></div>";

    var current = [];
    function update() {
      current = L.search(IDX, state.query, f, state.owned, opts());
      $("#n").textContent = current.length + (current.length === 1 ? " drink" : " drinks");
      $("#results").innerHTML = current.length ? current.map(function (r) { return recipeCard(r); }).join("") :
        '<p class="empty">Nothing matches. Try fewer filters.</p>';
    }
    update();
    $("#q").addEventListener("input", debounce(function (e) { state.query = e.target.value; update(); }, 120));
    $("#ftoggle").addEventListener("click", function () {
      state.showFilters = !state.showFilters;
      $("#filters").hidden = !state.showFilters;
      this.setAttribute("aria-expanded", state.showFilters);
    });
    $("#rand").addEventListener("click", function () {
      if (current.length) location.hash = "#/recipe/" + enc(current[Math.floor(Math.random() * current.length)].id);
    });
    $("#filters").addEventListener("click", function (e) {
      var b = e.target.closest("button[data-f]");
      if (b) {
        var set = f[b.getAttribute("data-f")], v = b.getAttribute("data-v");
        if (set.has(v)) set.delete(v); else set.add(v);
        b.setAttribute("aria-pressed", set.has(v));
        update();
      } else if (e.target.id === "clear") {
        ["spirits", "tags", "glass", "method", "source"].forEach(function (k) { f[k].clear(); });
        f.noAlcohol = f.noPrep = f.canMake = false; state.query = "";
        renderBrowse();
      }
    });
    $("#filters").addEventListener("change", function (e) {
      var t = e.target.getAttribute("data-t");
      if (t) { f[t] = e.target.checked; update(); }
    });
  }

  /* ---------- recipe ---------- */
  function sourceLine(r) {
    var s = r.source || {}, parts = [];
    if (s.type === "handwritten card") return "Handwritten card";
    if (s.type === "standard") return "Standard recipe";
    if (s.creator) parts.push(s.creator);
    if (s.bar) parts.push(s.bar);
    if (s.city) parts.push(s.city);
    return parts.join(" \u00B7 ");
  }
  function sourceDetail(r) {
    var s = r.source || {}, out = [];
    if (s.type && s.type !== "handwritten card" && s.type !== "standard") {
      var from = s.name ? s.name + (s.issue ? " (" + s.issue + ")" : "") : (s.type === "web" ? "a web recipe" : L.cap(s.type));
      out.push((s.adapted ? "Adapted, from " : "From ") + from);
    }
    return out.join("");
  }
  function kv(label, value) { return value ? "<dt>" + label + "</dt><dd>" + esc(value) + "</dd>" : ""; }

  function renderRecipe(id) {
    setTab("browse");
    var r = IDX.byId[id];
    if (!r) { app.innerHTML = '<p class="empty">Recipe not found. <a href="#/">Back to all drinks</a></p>'; return; }
    var haveBar = state.owned.size > 0;
    var ings = r.ingredients.map(function (ing) {
      var line = L.ingredientLine(ing);
      var miss = haveBar ? L.missingFor(IDX, { ingredients: [ing] }, state.owned, state.loose, state.home).length : 0;
      var mark = haveBar ? (miss ? "Need" : "Have") : "";
      return '<li class="ing ' + (haveBar ? (miss ? "lack" : "have") : "") + '"><span class="q">' + esc(line.qty) + '</span><span class="nm">' +
        '<a href="#/ingredient/' + enc(ing.canonical) + '">' + esc(line.name) + "</a>" +
        (ing.homemade ? '<span class="badge">house-made</span>' : "") + '</span><span class="mk">' + mark + "</span></li>";
    }).join("");
    var missingAll = haveBar ? L.missingFor(IDX, r, state.owned, state.loose, state.home) : [];
    var status = haveBar ? (missingAll.length === 0 ?
      '<div class="note">You have everything for this one.</div>' :
      '<div class="note">Missing from your bar: ' + esc(missingAll.join(", ")) + ".</div>") : "";

    var method = [r.method ? L.cap(r.method) : "", r.strain || ""].filter(Boolean).join(", ");
    var preps = (r.preps || []).map(function (p) {
      return "<details><summary>" + esc(p.name) + "</summary><p>" + esc(p.summary) + "</p></details>";
    }).join("");
    var src = sourceLine(r), srcd = sourceDetail(r);
    var sim = L.similar(IDX, r.id, 6).map(function (s) {
      return recipeCard(s.recipe, s.shared + " shared ingredient" + (s.shared === 1 ? "" : "s"));
    }).join("");

    app.innerHTML =
      '<a class="back" href="#/" id="back">Back to all drinks</a>' +
      "<h1>" + esc(L.titleOf(r)) + "</h1>" +
      (r.title_invented ? '<div class="muted small">This name was made up for the collection; the original had none visible.</div>' : "") +
      (src ? '<div class="muted">' + esc(src) + "</div>" : "") +
      (srcd ? '<div class="muted small">' + esc(srcd) + "</div>" : "") +
      '<div style="margin-top:6px">' + (r.tags || []).map(function (t) {
        return '<button class="tag" data-tag="' + esc(t) + '">' + esc(t) + "</button>"; }).join("") + "</div>" +
      status +
      "<h2>Ingredients</h2><ul class=\"plain\">" + ings + "</ul>" +
      ((r.preps || []).length ? "<h2>House-made components</h2>" + preps : "") +
      "<h2>Method</h2>" +
      (r.method_detail ? "<p>" + esc(r.method_detail) + "</p>" : "") +
      '<dl class="kv">' + kv("Technique", method) + kv("Glass", r.glassware) + kv("Ice", r.ice) +
        kv("Garnish", r.garnish) + kv("Tools", (r.tools || []).join(", ")) + kv("Serves", r.servings) + "</dl>" +
      (!r.method_detail && !r.method && !r.glassware ? '<p class="muted">No method was recorded for this one.</p>' : "") +
      (r.notes ? '<div class="note">' + esc(r.notes) + "</div>" : "") +
      (r.needs_review ? '<div class="note">Not fully verified: ' + esc((r.review_notes || []).join("; ")) +
        (r.source && r.source.type === "handwritten card" ? ". Check the original card." : ".") + "</div>" : "") +
      (sim ? "<h2>Similar drinks</h2>" + sim : "");

    $("#back").addEventListener("click", function (e) {
      if (history.length > 1) { e.preventDefault(); history.back(); }
    });
    app.querySelectorAll("button[data-tag]").forEach(function (b) {
      b.addEventListener("click", function () {
        state.f.tags.clear(); state.f.tags.add(b.getAttribute("data-tag")); state.query = ""; state.showFilters = true;
        location.hash = "#/";
      });
    });
  }

  /* ---------- ingredient ---------- */
  function renderIngredient(name) {
    setTab("browse");
    var ids = IDX.byIngredient[name] || [];
    var recs = L.search(IDX, "", {}, new Set(), {}).filter(function (r) { return ids.indexOf(r.id) >= 0; });
    var hm = IDX.rules.homemadeInfo[name];
    var owned = state.owned.has(name);
    app.innerHTML =
      '<a class="back" href="#/" id="back">Back to all drinks</a><h1>' + esc(L.cap(name)) + "</h1>" +
      (hm ? '<div class="muted">House-made component' + (hm.made_from.length ? ", made from " + esc(hm.made_from.join(", ")) : "") + "</div>" :
        '<div class="muted">' + esc(IDX.rules.category[name] || "") + "</div>") +
      (hm ? "" : '<div class="row" style="margin:10px 0"><button id="own" class="' + (owned ? "" : "primary") + '">' + (owned ? "Remove from my bar" : "I have this") + "</button></div>") +
      "<h2>" + recs.length + " drink" + (recs.length === 1 ? "" : "s") + "</h2>" + recs.map(function (r) { return recipeCard(r); }).join("");
    $("#back").addEventListener("click", function (e) { if (history.length > 1) { e.preventDefault(); history.back(); } });
    var b = $("#own");
    if (b) b.addEventListener("click", function () {
      if (state.owned.has(name)) state.owned.delete(name); else state.owned.add(name);
      saveBar(); renderIngredient(name);
    });
  }

  /* ---------- my bar ---------- */
  var CAT_ORDER = ["spirit", "liqueur", "amaro", "fortified wine", "wine & beer", "bitters", "juice", "syrup", "cream & egg", "coffee & tea", "mixer", "fruit & herb", "pantry"];

  function renderBar() {
    setTab("bar");
    app.innerHTML =
      "<h1>My bar</h1>" +
      '<p class="muted" id="sum"></p>' +
      '<div class="seg" role="group" aria-label="View">' +
        '<button data-b="list">Checklist</button><button data-b="can">Can make</button><button data-b="near">One away</button></div>' +
      '<label class="switch"><input type="checkbox" id="loose"' + (state.loose ? " checked" : "") + '> Flexible matching (any rum for "rum", any amaro for "amaro", Cointreau for triple sec)</label>' +
      '<label class="switch"><input type="checkbox" id="home"' + (state.home ? " checked" : "") + '> Count drinks whose house-made parts I can make from my bottles</label>' +
      '<div id="body"></div>';
    function sum() { $("#sum").textContent = state.owned.size ? state.owned.size + " ingredients selected." : "Tick the bottles and ingredients you own. The app lists what you can make now and what is one ingredient short."; }
    function seg() { app.querySelectorAll(".seg button").forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-b") === state.barTab); }); }
    function body() {
      seg(); sum();
      if (state.barTab === "list") return renderChecklist();
      var near = state.barTab === "near";
      var list = L.makeable(IDX, state.owned, opts({ maxMissing: near ? 1 : 0 }));
      if (near) list = list.filter(function (m) { return m.missing.length === 1; });
      list.sort(function (a, b) { return L.titleOf(a.recipe).toLowerCase().localeCompare(L.titleOf(b.recipe).toLowerCase()); });
      var h = "";
      if (!state.owned.size) h = '<p class="empty">Nothing selected yet. Use the checklist first.</p>';
      else if (near) {
        var shop = L.shoppingList(list);
        h = "<h2>Buy next</h2>" + (shop.length ? '<div class="chips">' + shop.slice(0, 12).map(function (s) {
          return '<a class="chip" style="text-decoration:none;display:inline-flex;align-items:center" href="#/ingredient/' + enc(s.name.replace(/ \(house-made\)$/, "")) + '">' + esc(s.name) + " \u00B7 " + s.recipes.length + "</a>";
        }).join("") + "</div>" : '<p class="muted">Nothing.</p>') +
        "<h2>" + list.length + (list.length === 1 ? " drink" : " drinks") + ", one ingredient short</h2>" +
        list.map(function (m) { return recipeCard(m.recipe, "Missing: " + esc(m.missing[0])); }).join("");
      } else {
        h = "<h2>" + list.length + " drink" + (list.length === 1 ? "" : "s") + " you can make</h2>" +
          (list.length ? list.map(function (m) { return recipeCard(m.recipe); }).join("") : '<p class="empty">None yet. Check \u201COne away\u201D for what to buy.</p>');
      }
      $("#body").innerHTML = h;
    }
    function renderChecklist() {
      var q = state.barQuery.toLowerCase();
      var groups = {};
      IDX.ingredients.forEach(function (x) {
        if (q && x.name.indexOf(q) < 0) return;
        (groups[x.category] = groups[x.category] || []).push(x);
      });
      var cats = CAT_ORDER.filter(function (c) { return groups[c]; }).concat(Object.keys(groups).filter(function (c) { return CAT_ORDER.indexOf(c) < 0; }));
      var h = '<input id="bq" type="search" placeholder="Filter ingredients\u2026" value="' + esc(state.barQuery) + '" aria-label="Filter ingredients" style="margin:8px 0">' +
        '<div class="row" style="margin-bottom:6px"><button id="clearbar">Clear all</button></div>';
      cats.forEach(function (c) {
        var items = groups[c].sort(function (a, b) { return a.name.localeCompare(b.name); });
        var have = items.filter(function (x) { return state.owned.has(x.name); }).length;
        h += '<details class="cat"' + (q || have ? " open" : "") + "><summary>" + esc(L.cap(c)) + ' <span class="muted small">(' + have + "/" + items.length + ")</span></summary>" +
          items.map(function (x) {
            return '<label class="check"><input type="checkbox" data-name="' + esc(x.name) + '"' + (state.owned.has(x.name) ? " checked" : "") + '><span class="n">' + esc(x.name) +
              '</span><span class="muted small">' + x.recipes + "</span></label>";
          }).join("") + "</details>";
      });
      $("#body").innerHTML = h || '<p class="empty">No ingredient matches.</p>';
      $("#bq").addEventListener("input", debounce(function (e) { state.barQuery = e.target.value; renderChecklist(); var i = $("#bq"); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 150));
      $("#clearbar").addEventListener("click", function () { state.owned.clear(); saveBar(); renderChecklist(); sum(); });
    }
    app.querySelector(".seg").addEventListener("click", function (e) {
      var b = e.target.closest("button[data-b]"); if (!b) return;
      state.barTab = b.getAttribute("data-b"); body();
    });
    $("#loose").addEventListener("change", function (e) { state.loose = e.target.checked; saveBar(); if (state.barTab !== "list") body(); });
    $("#home").addEventListener("change", function (e) { state.home = e.target.checked; saveBar(); if (state.barTab !== "list") body(); });
    $("#body").addEventListener("change", function (e) {
      var n = e.target.getAttribute && e.target.getAttribute("data-name"); if (!n) return;
      if (e.target.checked) state.owned.add(n); else state.owned.delete(n);
      saveBar(); sum();
      var det = e.target.closest("details"); // refresh the "(have/total)" count in the summary
      if (det) {
        var boxes = det.querySelectorAll("input[data-name]"), have = det.querySelectorAll("input[data-name]:checked").length;
        det.querySelector("summary .muted").textContent = "(" + have + "/" + boxes.length + ")";
      }
    });
    body();
  }

  /* ---------- sources ---------- */
  function renderSources() {
    setTab("sources");
    app.innerHTML = "<h1>Bars &amp; people</h1>" +
      '<input id="sq" type="search" placeholder="Filter\u2026" aria-label="Filter bars and people">' +
      '<div id="sl"></div>';
    function list() {
      var q = $("#sq").value.toLowerCase();
      function sec(title, kind, arr) {
        var items = arr.filter(function (x) { return !q || x.name.toLowerCase().indexOf(q) >= 0; });
        if (!items.length) return "";
        return "<h2>" + title + " (" + items.length + ")</h2>" + items.map(function (x) {
          return '<a class="card" href="#/source/' + kind + "/" + enc(x.name) + '"><span class="t">' + esc(x.name) + '</span> <span class="muted small">' + x.recipes.length + " drink" + (x.recipes.length === 1 ? "" : "s") + "</span></a>";
        }).join("");
      }
      $("#sl").innerHTML = sec("Bars", "bar", SRC.bars) + sec("Creators", "creator", SRC.creators) ||
        '<p class="empty">No matches.</p>';
    }
    list();
    $("#sq").addEventListener("input", debounce(list, 120));
  }
  function renderSourceDetail(kind, name) {
    setTab("sources");
    var arr = kind === "bar" ? SRC.bars : SRC.creators;
    var item = arr.filter(function (x) { return x.name === name; })[0];
    var recs = item ? item.recipes.map(function (id) { return IDX.byId[id]; }).filter(Boolean) : [];
    recs.sort(function (a, b) { return L.titleOf(a).localeCompare(L.titleOf(b)); });
    app.innerHTML = '<a class="back" href="#/sources">Back to bars &amp; people</a><h1>' + esc(name) + '</h1><div class="muted">' +
      (kind === "bar" ? "Bar" : "Creator") + "</div>" + recs.map(function (r) { return recipeCard(r); }).join("") +
      (recs.length ? "" : '<p class="empty">Nothing found.</p>');
  }

  /* ---------- router ---------- */
  function route() {
    if (!IDX) return;
    var h = location.hash.replace(/^#\/?/, ""), parts = h.split("/").map(decodeURIComponent);
    window.scrollTo(0, 0);
    if (parts[0] === "recipe" && parts[1]) renderRecipe(parts[1]);
    else if (parts[0] === "ingredient" && parts[1]) renderIngredient(parts[1]);
    else if (parts[0] === "bar") renderBar();
    else if (parts[0] === "sources") renderSources();
    else if (parts[0] === "source" && parts[2]) renderSourceDetail(parts[1], parts[2]);
    else renderBrowse();
  }

  function load(url) { return fetch(url).then(function (r) { if (!r.ok) throw new Error(url); return r.json(); }); }
  Promise.all([load("recipes.json"), load("ingredients.json"), load("sources.json")]).then(function (d) {
    SRC = d[2];
    IDX = L.buildIndex(d[0], d[1], d[2]);
    FACETS = L.facets(IDX);
    $("#count").textContent = IDX.recipes.length + " recipes";
    window.addEventListener("hashchange", route);
    route();
  }).catch(function (err) {
    app.innerHTML = '<p class="pad">Could not load the recipe data (' + esc(err.message) + "). If you opened this file directly, serve the folder instead, for example with <code>python -m http.server</code>.</p>";
  });

  if ("serviceWorker" in navigator && location.protocol.indexOf("http") === 0) {
    window.addEventListener("load", function () { navigator.serviceWorker.register("sw.js").catch(function () {}); });
  }
})();
