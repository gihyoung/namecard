// 회원마다 명함 목록을 따로 맡겨 두고, 다른 휴대폰에서 로그인해도 같은 목록이 보이게 합니다.
// 화면은 먼저 휴대폰에 보관된 목록으로 뜨고, 뒤에서 보관소와 맞춥니다.
(function () {
  "use strict";
  var cfg = window.NAMECARD_CONFIG || {};
  var auth = window.NamecardAuth;

  function hash(str) { var h = 5381, i = str.length; while (i) h = (h * 33) ^ str.charCodeAt(--i); return (h >>> 0).toString(36) + "." + str.length; }
  function sig(c) { return hash(JSON.stringify(c)); }
  function bare(c) { var o = Object.assign({}, c); o.photo = ""; return JSON.stringify(o); }

  function rest(method, path, body, prefer) {
    return auth.token().then(function (t) {
      var h = { apikey: cfg.key, Authorization: "Bearer " + t };
      if (body) h["Content-Type"] = "application/json";
      if (prefer) h.Prefer = prefer;
      return fetch(cfg.url + "/rest/v1/" + path, { method: method, headers: h, body: body ? JSON.stringify(body) : undefined });
    }).then(function (r) {
      if (!r.ok) { var e = new Error("보관소 오류 " + r.status); e.status = r.status; throw e; }
      return r.status === 204 ? null : r.text().then(function (t) { return t ? JSON.parse(t) : null; });
    });
  }

  // opt: { get(): 지금 목록, set(목록): 목록 바꾸기, clean(카드), state(글, 상태) }
  window.NamecardSync = function (opt) {
    var uid = auth && auth.user && auth.user.id;
    if (!uid || !cfg.url) return { changed: function () {} };
    var KEY = "namecards.sync." + uid;
    var known = {};  // 보관소에 마지막으로 맞춰 둔 모습 (id → 표시값)
    try { known = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) {}
    var timer = null, running = false, again = false, pulled = false;

    function remember() { try { localStorage.setItem(KEY, JSON.stringify(known)); } catch (e) {} }

    function push() {
      var list = opt.get(), here = {}, up = [], gone = [];
      list.forEach(function (c) { here[c.id] = 1; if (known[c.id] !== sig(c)) up.push(c); });
      Object.keys(known).forEach(function (id) { if (!here[id]) gone.push(id); });
      var p = Promise.resolve();
      for (var i = 0; i < up.length; i += 8) (function (part) {
        p = p.then(function () {
          return rest("POST", "cards?on_conflict=user_id,id", part.map(function (c) {
            return { id: c.id, data: c, updated_at: new Date().toISOString() };
          }), "resolution=merge-duplicates,return=minimal");
        }).then(function () { part.forEach(function (c) { known[c.id] = sig(c); }); remember(); });
      })(up.slice(i, i + 8));
      if (gone.length) p = p.then(function () {
        return rest("DELETE", "cards?id=in.(" + gone.map(function (id) { return '"' + id.replace(/[^\w-]/g, "") + '"'; }).join(",") + ")", null, "return=minimal");
      }).then(function () { gone.forEach(function (id) { delete known[id]; }); remember(); });
      return p;
    }

    function pull() {
      return rest("GET", "cards?select=id,data").then(function (rows) {
        var server = {}, local = opt.get(), out = [], have = {}, changed = false;
        (rows || []).forEach(function (r) { if (r && r.data && typeof r.data === "object") { r.data.id = r.id; server[r.id] = opt.clean(r.data); } });
        local.forEach(function (c) {
          var s = server[c.id];
          have[c.id] = 1;
          if (s) {
            // 이 휴대폰에서 고친 게 없으면(또는 사진만 빠진 상태면) 보관소 것을 씁니다.
            if (known[c.id] === sig(c) || bare(c) === bare(s)) { if (sig(s) !== sig(c)) changed = true; known[c.id] = sig(s); out.push(s); }
            else out.push(c);
          } else if (known[c.id]) { changed = true; delete known[c.id]; }   // 다른 휴대폰에서 지운 명함
          else out.push(c);                                                  // 아직 올리지 않은 새 명함
        });
        Object.keys(server).forEach(function (id) {
          if (have[id] || known[id]) return;                                 // known 에만 있으면 이 휴대폰에서 지운 것
          known[id] = sig(server[id]); out.push(server[id]); changed = true;
        });
        out.sort(function (a, b) { return a.at < b.at ? 1 : a.at > b.at ? -1 : 0; });
        remember(); pulled = true;
        if (changed) opt.set(out);
      });
    }

    function run() {
      if (running) { again = true; return; }
      running = true; again = false;
      opt.state("보관하는 중…", "");
      (pulled ? Promise.resolve() : pull()).then(push).then(function () {
        opt.state("보관됨", "ok");
      }).catch(function (e) {
        opt.state(e && e.status ? "보관 못 함 · 잠시 뒤 다시 시도합니다" : "인터넷 연결 안 됨 · 휴대폰에만 보관 중", "bad");
        clearTimeout(timer); timer = setTimeout(run, 20000);
      }).then(function () { running = false; if (again) run(); });
    }

    window.addEventListener("online", run);
    document.addEventListener("visibilitychange", function () { if (!document.hidden) { pulled = false; run(); } });
    run();
    return { changed: function () { clearTimeout(timer); timer = setTimeout(run, 700); } };
  };
})();
