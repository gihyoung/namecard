// 회원가입 · 로그인. Supabase 인증 기능을 그대로 부릅니다.
(function () {
  "use strict";
  var cfg = window.NAMECARD_CONFIG || {};
  var KEY = "namecard.auth.v1";
  var $ = function (id) { return document.getElementById(id); };
  var view = $("auth-view"), app = $("app"), form = $("auth-form");
  var email = $("auth-email"), pw = $("auth-pw"), pw2 = $("auth-pw2"), pw2Row = $("auth-pw2-row");
  var msg = $("auth-msg"), submit = $("auth-submit"), who = $("auth-who"), userBar = $("user-bar");
  var tabIn = $("tab-in"), tabUp = $("tab-up");
  var mode = "in", busy = false, fresh = null; // fresh: 메일 링크로 받아 온 임시 출입증
  var pwRow = $("auth-pw-row"), pwLabel = $("auth-pw-label"), emailRow = $("auth-email-row");
  var forgot = $("auth-forgot"), tabs = tabIn.parentNode;
  var here = function () { return encodeURIComponent(location.origin + location.pathname); };

  var ERR = {
    invalid_credentials: "이메일이나 비밀번호가 맞지 않습니다.",
    user_already_exists: "이미 가입된 이메일입니다. 로그인해 주세요.",
    email_exists: "이미 가입된 이메일입니다. 로그인해 주세요.",
    email_not_confirmed: "이메일 확인이 아직 안 됐습니다. 메일함에서 확인 링크를 눌러 주세요.",
    same_password: "전에 쓰던 비밀번호와 같습니다. 다른 것으로 정해 주세요.",
    weak_password: "비밀번호가 너무 쉽습니다. 더 길게 정해 주세요.",
    email_address_invalid: "이메일 주소를 다시 확인해 주세요.",
    validation_failed: "이메일 주소를 다시 확인해 주세요.",
    over_email_send_rate_limit: "확인 메일을 너무 자주 보냈습니다. 잠시 뒤에 다시 해 주세요.",
    over_request_rate_limit: "요청이 너무 잦습니다. 잠시 뒤에 다시 해 주세요.",
    signup_disabled: "지금은 회원가입을 받지 않습니다."
  };

  function load() { try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { return null; } }
  function save(s) { try { if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY); } catch (e) {} }

  function call(path, body, token, method) {
    return fetch(cfg.url + "/auth/v1/" + path, {
      method: method || "POST",
      headers: { "Content-Type": "application/json", apikey: cfg.key, Authorization: "Bearer " + (token || cfg.key) },
      body: method === "GET" ? undefined : JSON.stringify(body || {})
    }).then(function (r) {
      return r.text().then(function (t) {
        var j = {}; try { j = t ? JSON.parse(t) : {}; } catch (e) {}
        if (!r.ok) { var err = new Error(j.msg || j.error_description || "오류"); err.code = j.error_code || j.error || ""; err.status = r.status; throw err; }
        return j;
      });
    });
  }

  function idOf(token) {
    try { return JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).sub || ""; } catch (e) { return ""; }
  }
  function keep(j) {
    var s = { access: j.access_token, refresh: j.refresh_token, until: Date.now() + (j.expires_in || 3600) * 1000, email: (j.user && j.user.email) || "", id: idOf(j.access_token) };
    save(s); return s;
  }
  // 로그인·로그아웃이 끝나면 화면을 새로 열어, 그 회원의 명함 목록으로 바꿉니다.
  function enter(j) { keep(j); location.reload(); }

  var renewing = null;
  function token() {
    var s = load();
    if (!s) return Promise.reject(new Error("로그인 필요"));
    if (s.until - Date.now() > 60 * 1000) return Promise.resolve(s.access);
    if (!renewing) renewing = call("token?grant_type=refresh_token", { refresh_token: s.refresh })
      .then(function (j) { renewing = null; return keep(j).access; })
      .catch(function (err) { renewing = null; if (err.status) { save(null); location.reload(); } throw err; });
    return renewing;
  }

  function say(text, kind) { msg.textContent = text || ""; msg.className = "auth-msg" + (kind ? " " + kind : ""); }

  function show(s) {
    var on = !!s;
    view.hidden = on; app.hidden = !on; userBar.hidden = !on;
    if (on) who.textContent = s.email;
  }

  function setMode(m) {
    mode = m;
    tabIn.setAttribute("aria-selected", m === "in"); tabUp.setAttribute("aria-selected", m === "up");
    var setting = m === "up" || m === "new";
    pw2Row.hidden = !setting;
    pwRow.hidden = m === "find";
    emailRow.hidden = m === "new";
    tabs.hidden = m === "new";
    pwLabel.textContent = m === "new" ? "새 비밀번호" : "비밀번호";
    pw.autocomplete = setting ? "new-password" : "current-password";
    submit.textContent = { "in": "로그인", up: "가입하기", find: "비밀번호 다시 정하는 메일 받기", "new": "비밀번호 바꾸기" }[m];
    forgot.hidden = m === "up" || m === "new";
    forgot.textContent = m === "find" ? "로그인으로 돌아가기" : "비밀번호를 잊으셨나요?";
    say("");
  }
  forgot.addEventListener("click", function () { setMode(mode === "find" ? "in" : "find"); });
  tabIn.addEventListener("click", function () { setMode("in"); });
  tabUp.addEventListener("click", function () { setMode("up"); });

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (busy) return;
    var em = email.value.trim(), p = pw.value;
    if (mode !== "new" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) { say("이메일 주소를 다시 확인해 주세요.", "bad"); email.focus(); return; }
    if (mode === "up" || mode === "new") {
      if (p.length < 8) { say("비밀번호는 8자 이상으로 정해 주세요.", "bad"); pw.focus(); return; }
      if (p !== pw2.value) { say("비밀번호 두 칸이 서로 다릅니다.", "bad"); pw2.focus(); return; }
    } else if (mode === "in" && !p) { say("비밀번호를 넣어 주세요.", "bad"); pw.focus(); return; }
    if (!cfg.url || !cfg.key) { say("회원 기능이 아직 연결되지 않았습니다.", "bad"); return; }

    busy = true; submit.disabled = true;
    say({ "in": "로그인하는 중…", up: "가입하는 중…", find: "메일을 보내는 중…", "new": "바꾸는 중…" }[mode]);
    var was = mode, req;
    if (mode === "up") req = call("signup?redirect_to=" + here(), { email: em, password: p });
    else if (mode === "find") req = call("recover?redirect_to=" + here(), { email: em });
    else if (mode === "new") req = call("user", { password: p }, fresh.access_token, "PUT");
    else req = call("token?grant_type=password", { email: em, password: p });
    req.then(function (j) {
      if (was === "find") {
        setMode("in");
        say("가입된 이메일이면 " + em + " 으로 메일을 보냈습니다. 메일의 링크를 눌러 새 비밀번호를 정해 주세요.", "good");
        return;
      }
      if (was === "new") {
        pw.value = ""; pw2.value = "";
        fresh.user = { email: j.email }; enter(fresh);
        return;
      }
      if (j.access_token) { pw.value = ""; pw2.value = ""; enter(j); return; }
      // 가입은 됐지만 이메일 확인이 남은 경우
      if (j.identities && j.identities.length === 0) { setMode("in"); say("이미 가입된 이메일입니다. 로그인해 주세요.", "bad"); return; }
      setMode("in");
      say("가입됐습니다. " + em + " 메일함에서 확인 링크를 누른 뒤 로그인해 주세요.", "good");
    }).catch(function (err) {
      say(ERR[err.code] || (err.status ? "잘 안 됐습니다. 잠시 뒤에 다시 해 주세요." : "인터넷 연결을 확인해 주세요."), "bad");
    }).then(function () { busy = false; submit.disabled = false; });
  });

  $("btn-logout").addEventListener("click", function () {
    var s = load();
    save(null);
    var done = function () { location.reload(); };
    if (s && cfg.url) call("logout", {}, s.access).then(done, done); else done();
  });

  // 메일의 링크를 누르고 돌아온 경우: 주소 뒤에 붙어 온 값을 읽고 바로 지웁니다.
  var back = new URLSearchParams(location.hash.replace(/^#/, ""));
  if (back.get("access_token") || back.get("error")) history.replaceState(null, "", location.pathname + location.search);

  // 시작: 로그인 기록이 있으면 바로 들어가고, 기한이 다 됐으면 새로 받아 옵니다.
  var s = load();
  if (s && !s.id && s.access) { s.id = idOf(s.access); save(s); }
  window.NamecardAuth = { user: s && s.refresh && s.id ? { id: s.id, email: s.email } : null, token: token };
  setMode("in");
  if (back.get("error")) {
    show(null);
    say(back.get("error_code") === "otp_expired" ? "링크의 기한이 지났거나 이미 쓴 링크입니다. 메일을 다시 받아 주세요." : "링크가 맞지 않습니다. 메일을 다시 받아 주세요.", "bad");
  } else if (back.get("access_token")) {
    fresh = { access_token: back.get("access_token"), refresh_token: back.get("refresh_token"), expires_in: Number(back.get("expires_in")) || 3600 };
    if (back.get("type") === "recovery") { save(null); show(null); setMode("new"); say("새 비밀번호를 정해 주세요."); }
    else {
      // 가입 확인 링크로 돌아온 경우: 바로 로그인된 상태로 들어갑니다.
      show(null); say("확인하는 중…");
      call("user", null, fresh.access_token, "GET").then(function (u) { fresh.user = { email: u.email }; enter(fresh); })
        .catch(function () { fresh = null; say("이메일 확인이 끝났습니다. 로그인해 주세요.", "good"); });
    }
  } else if (s && s.refresh) {
    show(s);
    if (s.until - Date.now() < 5 * 60 * 1000 && cfg.url) {
      call("token?grant_type=refresh_token", { refresh_token: s.refresh }).then(function (j) { show(keep(j)); })
        .catch(function (err) { if (err.status) { save(null); show(null); say("다시 로그인해 주세요."); } });
    }
  } else show(null);
})();
