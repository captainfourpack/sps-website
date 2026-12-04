// SPS website: loads content from the Google Sheet (or the built-in demo copy) and renders it in English or Thai.
(function () {
  "use strict";

  var cfg = window.SPS_CONFIG || {};
  var LABELS = {
    en: { nav_sessions: "Sessions", nav_events: "Events", nav_courts: "Courts", nav_membership: "Membership", nav_sponsors: "Sponsors",
          club_code: "Club code", stat_members: "players on Reclub", stat_sessions: "weekly sessions", stat_courts: "courts in Sukhumvit",
          map: "Open map", visit: "Visit", switchTo: "ไทย", sourceSheet: "Content from the SPS Google Sheet", sourceDemo: "Showing built-in demo content" },
    th: { nav_sessions: "เซสชัน", nav_events: "อีเวนต์", nav_courts: "สนาม", nav_membership: "สมาชิก", nav_sponsors: "สปอนเซอร์",
          club_code: "โค้ดคลับ", stat_members: "ผู้เล่นใน Reclub", stat_sessions: "เซสชันต่อสัปดาห์", stat_courts: "สนามย่านสุขุมวิท",
          map: "ดูแผนที่", visit: "เยี่ยมชม", switchTo: "EN", sourceSheet: "เนื้อหาจาก Google Sheet ของ SPS", sourceDemo: "กำลังแสดงเนื้อหาตัวอย่าง" }
  };

  var data = {};
  var source = "demo";
  var lang = pickLanguage();

  function pickLanguage() {
    var q = new URLSearchParams(location.search).get("lang");
    if (q === "th" || q === "en") return q;
    try { var saved = localStorage.getItem("sps-lang"); if (saved) return saved; } catch (e) {}
    if ((navigator.language || "").toLowerCase().indexOf("th") === 0) return "th";
    return cfg.defaultLanguage || "en";
  }

  // CSV parser that handles quotes, commas and line breaks inside cells.
  function parseCSV(text) {
    var rows = [], row = [], cell = "", i = 0, q = false;
    text = text.replace(/^﻿/, "");
    while (i < text.length) {
      var c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else { q = false; } }
        else cell += c;
      } else if (c === '"') q = true;
      else if (c === ",") { row.push(cell); cell = ""; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        row.push(cell); rows.push(row); row = []; cell = "";
      } else cell += c;
      i++;
    }
    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
    var head = (rows.shift() || []).map(function (h) { return h.trim().toLowerCase(); });
    return rows
      .filter(function (r) { return r.some(function (v) { return v.trim() !== ""; }); })
      .map(function (r) { var o = {}; head.forEach(function (h, k) { o[h] = (r[k] || "").trim(); }); return o; });
  }

  function visible(rows) {
    return (rows || []).filter(function (r) { return !r.show || /^(yes|y|true|1|ใช่)$/i.test(r.show); });
  }

  function sheetUrl(tab) {
    return "https://docs.google.com/spreadsheets/d/" + encodeURIComponent(cfg.sheetId) +
      "/gviz/tq?tqx=out:csv&headers=1&sheet=" + encodeURIComponent(tab) + "&t=" + Date.now();
  }

  function loadDemo() {
    var demo = window.SPS_DEMO || {};
    (cfg.tabs || []).forEach(function (t) { data[t] = parseCSV(demo[t] || ""); });
    source = "demo";
  }

  function loadSheet() {
    var id = new URLSearchParams(location.search).get("sheet");
    if (id) cfg.sheetId = id;
    if (!cfg.sheetId) return Promise.reject(new Error("no sheet"));
    return Promise.all((cfg.tabs || []).map(function (t) {
      return fetch(sheetUrl(t)).then(function (r) {
        if (!r.ok) throw new Error(t + ": " + r.status);
        return r.text();
      }).then(function (txt) {
        if (/^\s*</.test(txt)) throw new Error(t + ": the Sheet is not shared for viewing");
        return [t, parseCSV(txt)];
      });
    })).then(function (pairs) {
      pairs.forEach(function (p) { data[p[0]] = p[1]; });
      source = "sheet";
    });
  }

  // Pick the field for the current language, falling back to English.
  function pick(row, field) {
    if (!row) return "";
    return row[field + "_" + lang] || row[field + "_en"] || row[field] || "";
  }

  function setting(key) {
    var row = (data.Settings || []).filter(function (r) { return r.key === key; })[0];
    if (!row) return "";
    return (lang === "th" && row.th) ? row.th : (row.en || "");
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  }

  function safeUrl(u) {
    return /^(https?:\/\/|assets\/)/i.test(u || "") ? u : "";
  }

  function fill(id, rows, build) {
    var box = document.getElementById(id);
    box.innerHTML = "";
    rows.forEach(function (r) { box.appendChild(build(r)); });
    return rows.length;
  }

  function render() {
    var L = LABELS[lang];
    document.documentElement.lang = lang;
    document.body.classList.toggle("thai", lang === "th");
    document.getElementById("lang").textContent = L.switchTo;

    document.querySelectorAll("[data-t]").forEach(function (e) { e.textContent = setting(e.getAttribute("data-t")); });
    document.querySelectorAll("[data-label]").forEach(function (e) { e.textContent = L[e.getAttribute("data-label")] || ""; });
    document.querySelectorAll("[data-href]").forEach(function (e) {
      var u = safeUrl(setting(e.getAttribute("data-href")));
      if (u) e.setAttribute("href", u); else e.removeAttribute("href");
    });

    var sessions = visible(data.Sessions);
    fill("sessions-list", sessions, function (r) {
      var c = el("article", "card session");
      c.appendChild(el("p", "day", pick(r, "day")));
      c.appendChild(el("p", "time", r.time));
      c.appendChild(el("h3", "", pick(r, "name")));
      c.appendChild(el("p", "", pick(r, "details")));
      var a = el("a", "link", setting("hero_button"));
      var u = safeUrl(setting("reclub_url")); if (u) { a.href = u; a.target = "_blank"; a.rel = "noopener"; }
      c.appendChild(a);
      return c;
    });

    fill("events-list", visible(data.Events), function (r) {
      var c = el("article", "card event");
      c.appendChild(el("span", "icon", r.icon));
      c.appendChild(el("h3", "", pick(r, "title")));
      c.appendChild(el("p", "", pick(r, "text")));
      return c;
    });

    var mvps = visible(data.MVP);
    document.getElementById("mvp").hidden = !mvps.length;
    fill("mvp-list", mvps, function (r) {
      var c = el("article", "card mvp-card");
      var p = safeUrl(r.photo); if (p) { var i = el("img"); i.src = p; i.alt = r.name; i.loading = "lazy"; c.appendChild(i); }
      c.appendChild(el("p", "day", r.period));
      c.appendChild(el("h3", "", r.name));
      c.appendChild(el("p", "", pick(r, "text")));
      return c;
    });

    var courts = visible(data.Courts);
    fill("courts-list", courts, function (r) {
      var c = el("article", "card court");
      c.appendChild(el("h3", "", r.name));
      c.appendChild(el("p", "addr", pick(r, "address")));
      c.appendChild(el("p", "", pick(r, "notes")));
      var u = safeUrl(r.map_url);
      if (u) { var a = el("a", "link", L.map); a.href = u; a.target = "_blank"; a.rel = "noopener"; c.appendChild(a); }
      return c;
    });

    fill("perks-list", visible(data.Membership), function (r) { return el("li", "", pick(r, "perk")); });

    var gallery = visible(data.Gallery);
    document.getElementById("gallery").hidden = !gallery.length;
    fill("gallery-list", gallery, function (r) {
      var f = el("figure");
      var u = safeUrl(r.image);
      if (u) { var i = el("img"); i.src = u; i.alt = pick(r, "caption"); i.loading = "lazy"; f.appendChild(i); }
      f.appendChild(el("figcaption", "", pick(r, "caption")));
      return f;
    });

    fill("sponsors-list", visible(data.Sponsors), function (r) {
      var c = el("article", "card sponsor");
      var lg = safeUrl(r.logo); if (lg) { var i = el("img"); i.src = lg; i.alt = r.name; c.appendChild(i); }
      c.appendChild(el("h3", "", r.name));
      c.appendChild(el("p", "", pick(r, "text")));
      var u = safeUrl(r.link);
      if (u) { var a = el("a", "link", L.visit); a.href = u; a.target = "_blank"; a.rel = "noopener"; c.appendChild(a); }
      return c;
    });

    document.getElementById("stat-sessions").textContent = sessions.length;
    document.getElementById("stat-courts").textContent = courts.length;
    document.getElementById("source").textContent = source === "sheet" ? L.sourceSheet : L.sourceDemo;
  }

  document.getElementById("lang").addEventListener("click", function () {
    lang = lang === "en" ? "th" : "en";
    try { localStorage.setItem("sps-lang", lang); } catch (e) {}
    render();
  });

  loadDemo();
  render();
  loadSheet().then(render).catch(function (err) {
    if (cfg.sheetId) console.warn("SPS: could not read the Google Sheet, showing demo content.", err);
  });
})();
