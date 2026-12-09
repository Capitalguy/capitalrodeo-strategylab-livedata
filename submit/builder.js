/* Strategy Lab rule builder: turns form choices into an inbox file for capitalrodeo-strategylab-model.
   Every number the user picks is a setting (max 3). Generated code uses only numpy/pandas and closed bars. */
(function (root) {
  var ETFS = ["SPY", "QQQ", "IWM", "EFA", "EEM", "TLT", "IEF", "GLD", "DBC", "UUP"];
  var FAMILIES = ["trend", "carry", "value", "mean_reversion", "seasonal", "volatility", "cross_asset", "flow", "other"];

  // Condition types. fields: which inputs the form shows; params: numeric settings (name, label, default, min, max).
  var TYPES = {
    ma:      {label: "Price vs. its moving average", dirs: ["above", "below"], params: [["ma_days", "days", 200, 5, 400]]},
    ret_thr: {label: "Return over N days vs. a level", dirs: ["above", "below"], params: [["ret_days", "days", 63, 2, 400], ["ret_pct", "%", 0, -50, 50]]},
    ret_vs:  {label: "Return over N days vs. another ETF", dirs: ["above", "below"], other: true, params: [["rel_days", "days", 63, 5, 400]]},
    rsi:     {label: "RSI vs. a level", dirs: ["below", "above"], params: [["rsi_days", "days", 2, 2, 50], ["rsi_level", "level", 10, 1, 99]]},
    vol:     {label: "20-day volatility vs. its average", dirs: ["below", "above"], params: [["vol_avg_days", "days", 50, 20, 400]]},
    obv:     {label: "OBV trend (volume behind the move)", dirs: ["rising", "falling"], params: [["obv_days", "days", 20, 5, 200]]},
    macd:    {label: "MACD line vs. signal line (12/26/9)", dirs: ["above", "below"], params: []},
    calm:    {label: "Market not stormy (regime Calm or Ranging)", dirs: [], noEtf: true, params: []}
  };

  function words(s) { return (s || "").trim().split(/\s+/).filter(Boolean).length; }
  function slug(s) { return (s || "idea").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50) || "idea"; }
  function py(s) { return JSON.stringify(String(s == null ? "" : s)); }   // valid Python string literal

  // Assign PARAMS names. The same kind of setting with the same value (e.g. RSI days = 2 for buying and selling)
  // is ONE setting: one choice, one knob.
  function collectParams(conds) {
    var params = [], used = {}, byKey = {};
    conds.forEach(function (c) {
      c._p = [];
      (TYPES[c.type].params || []).forEach(function (spec, i) {
        var v = Number(c.values && c.values[i] != null ? c.values[i] : spec[2]);
        var key = spec[0] + "=" + v;
        if (byKey[key]) { c._p.push(byKey[key]); return; }
        var name = spec[0], k = 2;
        while (used[name]) { name = spec[0] + "_" + k; k++; }
        used[name] = true; byKey[key] = name;
        params.push([name, v]);
        c._p.push(name);
      });
    });
    return params;
  }

  function describe(c) {
    var t = c.type, p = c.values || [], e = c.etf;
    if (t === "ma") return e + " closes " + c.dir + " its " + p[0] + "-day moving average";
    if (t === "ret_thr") return e + "'s " + p[0] + "-day return is " + c.dir + " " + p[1] + "%";
    if (t === "ret_vs") return e + "'s " + p[0] + "-day return is " + c.dir + " " + c.other + "'s";
    if (t === "rsi") return e + "'s " + p[0] + "-day RSI is " + c.dir + " " + p[1];
    if (t === "vol") return e + "'s 20-day volatility is " + c.dir + " its " + p[0] + "-day average";
    if (t === "obv") return e + "'s " + p[0] + "-day OBV trend is " + c.dir;
    if (t === "macd") return e + "'s MACD line is " + c.dir + " its signal line";
    if (t === "calm") return "the market regime (SPY) is Calm or Ranging, not Nervous or Free fall";
    return "?";
  }

  function signalText(cfg) {
    var s = "Hold " + cfg.trade + " when " + cfg.entry.map(describe).join(" and ");
    if (cfg.exit && cfg.exit.length) s += "; once in, stay until " + cfg.exit.map(describe).join(" and ");
    s += ". Otherwise " + (cfg.otherwise ? "hold " + cfg.otherwise : "cash") + ".";
    s += cfg.rebalance === "monthly" ? " Checked on the first trading day of each month." : " Checked every day at the close.";
    return s;
  }

  function condExpr(c) {
    var P = function (i) { return "params[" + py(c._p[i]) + "]"; };
    var C = function (e) { return "c[" + py(e) + "]"; };
    var gt = function (d) { return d === "above" || d === "rising" ? ">" : "<"; };
    switch (c.type) {
      case "ma": return "(" + C(c.etf) + " " + gt(c.dir) + " " + C(c.etf) + ".rolling(" + P(0) + ").mean())";
      case "ret_thr": return "((" + C(c.etf) + " / " + C(c.etf) + ".shift(" + P(0) + ") - 1) * 100 " + gt(c.dir) + " " + P(1) + ")";
      case "ret_vs": return "((" + C(c.etf) + " / " + C(c.etf) + ".shift(" + P(0) + ")) " + gt(c.dir) + " (" + C(c.other) + " / " + C(c.other) + ".shift(" + P(0) + ")))";
      case "rsi": return "(_rsi(" + C(c.etf) + ", " + P(0) + ") " + gt(c.dir) + " " + P(1) + ")";
      case "vol": return "(_vol20(" + C(c.etf) + ") " + gt(c.dir) + " _vol20(" + C(c.etf) + ").rolling(" + P(0) + ").mean())";
      case "obv": return "(_obv(" + C(c.etf) + ", v[" + py(c.etf) + "]).diff(" + P(0) + ") " + gt(c.dir) + " 0)";
      case "macd": return "(_macd(" + C(c.etf) + ") " + gt(c.dir) + " 0)";
      case "calm": return "_calm(c[\"SPY\"])";
    }
  }

  function universe(cfg) {
    var u = [cfg.trade];
    if (cfg.otherwise) u.push(cfg.otherwise);
    cfg.entry.concat(cfg.exit || []).forEach(function (c) {
      if (c.type === "calm") u.push("SPY"); else u.push(c.etf);
      if (TYPES[c.type].other && c.other) u.push(c.other);   // only blocks that compare two ETFs
    });
    return u.filter(function (x, i) { return u.indexOf(x) === i; });
  }

  function validate(cfg) {
    var problems = [];
    if (!cfg.title || cfg.title.trim().length < 4) problems.push("Give the idea a short title.");
    if (words(cfg.effect) < 4) problems.push("Describe the effect in a sentence.");
    if (words(cfg.why) < 8) problems.push("Give the economic reason in at least 8 words (risk premium, behaviour, money flows...).");
    if (!cfg.entry || !cfg.entry.length) problems.push("Add at least one buy condition.");
    if (cfg.otherwise && cfg.otherwise === cfg.trade) problems.push("'Otherwise' must be a different ETF than the one you trade.");
    var n = collectParams((cfg.entry || []).concat(cfg.exit || [])).length;
    cfg.entry.concat(cfg.exit || []).forEach(function (c) {
      if (TYPES[c.type].other && c.other === c.etf) problems.push("Compare an ETF with a different ETF.");
      (TYPES[c.type].params || []).forEach(function (spec, i) {
        var v = Number(c.values && c.values[i]);
        if (!isFinite(v) || v < spec[3] || v > spec[4]) problems.push(TYPES[c.type].label + ": " + spec[1] + " must be between " + spec[3] + " and " + spec[4] + ".");
        if (spec[1] === "days" && v !== Math.round(v)) problems.push(TYPES[c.type].label + ": days must be a whole number.");
      });
    });
    if (n > 3) problems.push("You use " + n + " settings (numbers). The lab allows at most 3: fewer knobs, less luck.");
    if (!(cfg.fee_bps > 0) && !(cfg.slip_bps > 0)) problems.push("Trading costs must be above zero.");
    return {ok: problems.length === 0, problems: problems, settings: n};
  }

  function generate(cfg) {
    var conds = cfg.entry.concat(cfg.exit || []);
    var params = collectParams(conds);
    var uses = function (t) { return conds.some(function (c) { return c.type === t; }); };
    var L = [];
    L.push('"""' + "Submitted with the Strategy Lab rule builder. Edit freely; the referee checks it the same way.\n" + '"""');
    L.push("import numpy as np");
    L.push("import pandas as pd");
    L.push("");
    L.push("META = {");
    L.push("    \"title\": " + py(cfg.title.trim()) + ",");
    L.push("    \"family\": " + py(cfg.family) + ",");
    L.push("    \"universe\": " + JSON.stringify(universe(cfg)) + ",");
    L.push("    \"effect\": " + py(cfg.effect.trim()) + ",");
    L.push("    \"why\": " + py(cfg.why.trim()) + ",");
    L.push("    \"signal\": " + py(signalText(cfg)) + ",");
    L.push("}");
    L.push("PARAMS = {" + params.map(function (p) { return py(p[0]) + ": " + p[1]; }).join(", ") + "}");
    L.push("COSTS = {\"fee_bps\": " + Number(cfg.fee_bps) + ", \"slip_bps\": " + Number(cfg.slip_bps) + "}");
    L.push("");
    if (uses("rsi")) L.push("def _rsi(c, n):\n    d = c.diff()\n    up = d.clip(lower=0).ewm(alpha=1 / n, adjust=False).mean()\n    dn = (-d.clip(upper=0)).ewm(alpha=1 / n, adjust=False).mean()\n    return 100 - 100 / (1 + up / dn)\n\n");
    if (uses("vol")) L.push("def _vol20(c):\n    return c.pct_change().rolling(20).std() * np.sqrt(252)\n\n");
    if (uses("obv")) L.push("def _obv(c, v):\n    return (np.sign(c.diff()).fillna(0) * v).cumsum()\n\n");
    if (uses("macd")) L.push("def _macd(c):\n    line = c.ewm(span=12, adjust=False).mean() - c.ewm(span=26, adjust=False).mean()\n    return line - line.ewm(span=9, adjust=False).mean()\n\n");
    if (uses("calm")) L.push("def _calm(c):\n    vol = c.pct_change().rolling(20).std() * np.sqrt(252)\n    q75 = vol.rolling(252).quantile(0.75)\n    q90 = vol.rolling(252).quantile(0.90)\n    below_ma = c < c.rolling(200).mean()\n    free_fall = (vol > q90) & below_ma & (c / c.shift(20) - 1 < -0.08)\n    nervous = vol > q75\n    return q75.notna() & ~(free_fall | nervous)\n\n");
    L.push("def weights(px, params):");
    L.push("    \"\"\"Target holdings decided at each day's close, using only that day and earlier.\"\"\"");
    L.push("    c = px.close");
    if (uses("obv")) L.push("    v = px.volume");
    L.push("    entry = " + cfg.entry.map(condExpr).join(" & ") + "");
    L.push("    entry = entry.fillna(False).astype(bool)");
    if (cfg.exit && cfg.exit.length) {
      L.push("    leave = " + cfg.exit.map(condExpr).join(" & ") + "");
      L.push("    leave = leave.fillna(False).astype(bool)");
      L.push("    held = np.zeros(len(c))");
      L.push("    inside = False");
      L.push("    for i in range(len(c)):");
      L.push("        if not inside and entry.iloc[i]:");
      L.push("            inside = True");
      L.push("        elif inside and leave.iloc[i]:");
      L.push("            inside = False");
      L.push("        held[i] = 1.0 if inside else 0.0");
      L.push("    hold = pd.Series(held, index=c.index)");
    } else {
      L.push("    hold = entry.astype(float)");
    }
    if (cfg.rebalance === "monthly") {
      L.push("    d = c.index.to_series()");
      L.push("    first_day = (d.dt.month != d.shift(1).dt.month).values");
      L.push("    hold = hold[first_day].reindex(c.index).ffill().fillna(0.0)");
    }
    L.push("    w = pd.DataFrame(0.0, index=c.index, columns=META[\"universe\"])");
    L.push("    w[" + py(cfg.trade) + "] = hold");
    if (cfg.otherwise) L.push("    w[" + py(cfg.otherwise) + "] = 1.0 - hold");
    L.push("    return w");
    return L.join("\n") + "\n";
  }

  var api = {ETFS: ETFS, FAMILIES: FAMILIES, TYPES: TYPES, validate: validate, generate: generate, slug: slug, signalText: signalText};
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.LabBuilder = api;
})(this);
