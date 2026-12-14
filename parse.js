/* 명함에서 읽은 글자를 이름·회사·직함·전화번호 칸으로 나눕니다. */
(function (root) {
  "use strict";

  var TITLES = [
    "대표이사", "공동대표", "부대표", "대표", "회장", "부회장", "부사장", "사장", "전무이사", "상무이사",
    "전무", "상무", "이사", "감사", "본부장", "사업부장", "센터장", "지점장", "공장장", "소장", "원장", "점장",
    "실장", "팀장", "파트장", "부장", "차장", "과장", "대리", "주임", "계장", "사원", "수석", "책임", "선임",
    "매니저", "컨설턴트", "변호사", "세무사", "회계사", "노무사", "법무사", "변리사", "교수", "박사", "기자",
    "CEO", "CTO", "CFO", "COO", "CMO", "Director", "Manager", "President"
  ];
  var TITLE_RE = new RegExp("(" + TITLES.join("|") + ")(?![가-힣A-Za-z])", "i");
  var DEPT_RE = /[가-힣A-Za-z0-9·&]+(?:사업부|본부|팀|실|부|과|지점|영업소|연구소)$/;
  var CORP_RE = /(\(주\)|㈜|주식회사|유한회사|\(유\)|\(사\)|사단법인|재단법인|협동조합|co\.?,?\s*ltd|corp\.?|inc\.?|company)/i;
  var REGION_RE = /(서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주|충청[남북]도|전라[남북]도|경상[남북]도)/;
  var EMAIL_RE = /[A-Za-z0-9._%+\-]+@[A-Za-z0-9\-]+(?:\.[A-Za-z0-9\-]+)+/;
  var URL_RE = /((?:https?:\/\/|www\.)[^\s,]+|\b[a-z0-9\-]+(?:\.[a-z0-9\-]+)*\.(?:com|net|org|kr|io|biz|shop|store)\b(?:\/[^\s,]*)?)/i;
  var COMPANY_END_RE = /(사무소|법무법인|세무법인|회계법인|법인|상사|물산|산업|공업|전자|건설|개발|유통|푸드|식품|병원|의원|약국|학원|그룹|컴퍼니|스튜디오|연구소|센터|마트|상회|통닭|치킨|식당|카페)$/;
  var TEL_RE = /(?<!\d)(?:\+?\s?82[\s.\-]{0,2}\(?0?\)?[\s.\-]{0,2}\d{1,2}|\(?0\d{1,3}\)?)[\s.\-)]{0,3}\d{3,4}[\s.\-]{0,3}\d{4}(?!\d)|(?<!\d)1[5-8]\d{2}[\s.\-]{0,2}\d{4}(?!\d)/g;

  function formatTel(s) {
    var d = s.replace(/[^\d+]/g, "");
    if (d.indexOf("+82") === 0) d = "0" + d.slice(3).replace(/^0/, "");
    else if (d.indexOf("82") === 0 && d.length >= 11) d = "0" + d.slice(2).replace(/^0/, "");
    d = d.replace(/\+/g, "");
    if (/^1[5-8]\d{6}$/.test(d)) return d.slice(0, 4) + "-" + d.slice(4);
    var m5 = d.match(/^(050\d)(\d{3,4})(\d{4})$/);
    if (m5) return m5[1] + "-" + m5[2] + "-" + m5[3];
    var m = d.indexOf("02") === 0 ? d.match(/^(02)(\d{3,4})(\d{4})$/) : d.match(/^(0\d{2})(\d{3,4})(\d{4})$/);
    return m ? m[1] + "-" + m[2] + "-" + m[3] : s.trim();
  }

  function parseCard(text) {
    var c = { name: "", company: "", department: "", title: "", mobile: "", phone: "", fax: "", email: "", address: "", website: "", memo: "" };
    var lines = String(text || "").split(/\r?\n/).map(function (s) { return s.replace(/\s+/g, " ").trim(); }).filter(Boolean);
    var used = lines.map(function () { return false; });
    var i, m, sure = false;

    // 이메일
    for (i = 0; i < lines.length; i++) {
      m = lines[i].replace(/\s*@\s*/, "@").match(EMAIL_RE);
      if (m) {
        var em = m[0];
        // 소문자 주소 안에서 숫자 옆의 대문자 O는 숫자 0을 잘못 읽은 것으로 봅니다.
        if (!/[A-NP-Z]/.test(em)) em = em.replace(/O(?=\d)/g, "0").replace(/(\d)O/g, "$10");
        if (!c.email) c.email = em;
        used[i] = true;
      }
    }

    // 전화번호: 번호 앞의 글자(M, T, F, 휴대폰, 팩스 등)로 나눕니다.
    for (i = 0; i < lines.length; i++) {
      if (EMAIL_RE.test(lines[i])) continue;
      var ln = lines[i], last = 0, hit;
      TEL_RE.lastIndex = 0;
      while ((hit = TEL_RE.exec(ln))) {
        var label = ln.slice(last, hit.index).toLowerCase();
        last = hit.index + hit[0].length;
        var num = formatTel(hit[0]);
        var kind;
        if (/(fax|팩스|(^|[^a-z])f\s*[.:)]?\s*$)/.test(label)) kind = "fax";
        else if (/(mobile|cell|h\.?\s?p|휴대|핸드|(^|[^a-z])m\s*[.:)]?\s*$)/.test(label)) kind = "mobile";
        else if (/^01[016789]/.test(num)) kind = "mobile";
        else kind = "phone";
        if (!c[kind]) c[kind] = num;
        else if (kind === "mobile" && !c.phone && c.mobile !== num) c.phone = num;
        used[i] = true;
      }
    }

    // 홈페이지
    for (i = 0; i < lines.length; i++) {
      if (used[i]) continue;
      m = lines[i].match(URL_RE);
      if (m) { if (!c.website) c.website = m[0]; used[i] = true; }
    }

    // 주소
    for (i = 0; i < lines.length; i++) {
      if (used[i]) continue;
      if (REGION_RE.test(lines[i]) && /(시|군|구|읍|면|동|로|길)(\s|\d|$)/.test(lines[i])) {
        var addr = lines[i].replace(/^(주소|address|add|addr|a)\s*[.:)]?\s*/i, "");
        used[i] = true;
        if (i + 1 < lines.length && !used[i + 1] && /(\d+\s*(층|호|동)|빌딩|타워|B\/D)/i.test(lines[i + 1])) {
          addr += " " + lines[i + 1];
          used[i + 1] = true;
        }
        if (!c.address) c.address = addr;
      }
    }

    // 직함이 있는 줄: 남은 글자가 이름인지, 부서인지, 회사인지 가립니다.
    for (i = 0; i < lines.length; i++) {
      if (used[i]) continue;
      m = lines[i].match(TITLE_RE);
      if (!m) continue;
      var rest = (lines[i].slice(0, m.index) + " " + lines[i].slice(m.index + m[0].length)).replace(/[\/|·,:ㅣ]/g, " ").replace(/(^|\s)[A-Za-z!](?=\s|$)/g, " ").replace(/\s+/g, " ").trim();
      var bare = rest.replace(/\s/g, "");
      if (lines[i].length > 30) continue;            // 긴 설명 줄은 직함 줄이 아닙니다.
      if (!c.title) c.title = m[0];
      used[i] = true;
      if (!bare) continue;
      if (/^[가-힣]{2,4}$/.test(bare) && !DEPT_RE.test(bare) && !c.name) { c.name = bare; sure = true; continue; }
      rest.split(" ").forEach(function (tok) {
        if (/^[가-힣]{2,4}$/.test(tok) && !c.name && !DEPT_RE.test(tok)) { c.name = tok; sure = true; }
        else if (DEPT_RE.test(tok) && tok.length <= 10 && !CORP_RE.test(tok)) c.department = c.department ? c.department + " " + tok : tok;
        else if (/[가-힣A-Za-z]{3,}/.test(tok) || CORP_RE.test(tok)) c.company = c.company ? c.company + " " + tok : tok;
      });
    }

    // 회사: (주), 주식회사 같은 표시가 있는 줄
    for (i = 0; i < lines.length; i++) {
      if (used[i]) continue;
      if (CORP_RE.test(lines[i]) && lines[i].length <= 40) {
        if (!c.company) c.company = lines[i];
        used[i] = true;
      }
    }

    // 회사: 사무소·상사·병원처럼 상호에 흔한 말로 끝나는 짧은 줄
    if (!c.company) {
      for (i = 0; i < lines.length; i++) {
        if (used[i]) continue;
        var co = lines[i].replace(/^[^가-힣A-Za-z0-9(]+/, "").replace(/[^가-힣A-Za-z0-9)]+$/, "");
        var coN = co.replace(/\s/g, "");                 // 글자 사이를 벌려 인쇄한 상호는 붙여서 봅니다.
        if (!COMPANY_END_RE.test(co) && /^[가-힣]+$/.test(coN)) co = coN;
        if (co.length >= 3 && co.length <= 16 && /^[가-힣A-Za-z0-9 ()&]+$/.test(co) && COMPANY_END_RE.test(co)) { c.company = co; used[i] = true; break; }
      }
    }

    // 이름: 한글 2~4자만 있는 줄 ("홍 길 동"처럼 띄어 쓴 것 포함)
    if (!c.name) {
      for (i = 0; i < lines.length; i++) {
        if (used[i]) continue;
        var b = lines[i].replace(/\s/g, "");
        if (/^[가-힣]{2,4}$/.test(b) && !DEPT_RE.test(b)) { c.name = b; used[i] = true; break; }
      }
    }

    // 부서: 짧은 줄이 팀·부·실로 끝날 때
    if (!c.department) {
      for (i = 0; i < lines.length; i++) {
        if (used[i]) continue;
        if (lines[i].length <= 14 && DEPT_RE.test(lines[i]) && lines[i].replace(/\s/g, "") !== c.company.replace(/\s/g, "")) {
          c.department = lines[i]; used[i] = true; break;
        }
      }
    }

    // 매장 이름: "동수원점"처럼 점으로 끝나는 짧은 줄은 부서 칸에 넣습니다.
    if (!c.department) {
      for (i = 0; i < lines.length; i++) {
        if (used[i]) continue;
        m = lines[i].match(/(?:^|\s)([가-힣0-9]{2,8}점)$/);
        if (m && lines[i].length <= 16) { c.department = m[1]; used[i] = true; break; }
      }
    }

    // 계좌번호 줄은 메모에 남깁니다.
    for (i = 0; i < lines.length; i++) {
      if (used[i]) continue;
      m = lines[i].match(/[가-힣]*(?:은행|농협|수협|신협|새마을금고|우체국|뱅크)\s*[\d\- ]{8,}.*$/);
      if (m) { c.memo = c.memo ? c.memo + " / " + m[0].trim() : m[0].trim(); used[i] = true; }
    }

    // 한글 이름이 없으면 영문 이름 줄(두세 낱말, 첫 글자 대문자)
    if (!c.name) {
      for (i = 0; i < lines.length; i++) {
        if (used[i]) continue;
        if (/^[A-Z][a-z]+(?:[ \-][A-Z][a-z]+){1,2}$/.test(lines[i])) { c.name = lines[i]; used[i] = true; break; }
      }
    }

    // 직함 옆에서 찾은 이름인지 표시합니다. 여러 번 읽은 결과를 합칠 때 씁니다.
    Object.defineProperty(c, "nameSure", { value: sure, enumerable: false });
    return c;
  }

  root.parseCard = parseCard;
  if (typeof module !== "undefined" && module.exports) module.exports = parseCard;
})(typeof window !== "undefined" ? window : globalThis);
