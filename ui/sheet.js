/* Sheets, dialogs and the form controls they are made of. */
import { el, esc, icon, ripple, safeUrl, toast, toastUndo, toastDone } from "./dom.js?v=411d00e5c3";
import { Store } from "./store.js?v=411d00e5c3";

/* 고치는 창은 고칠 수 있는 사람에게만 열린다. 열어놓고 저장할 때 막으면
   적어둔 것이 사라지므로, 열기 전에 묻는다 — 로그인하지 않았다면 그 길로
   로그인 화면으로 간다(Store.deny). */
function mayEdit(){
  if (Store.canEdit()) return true;
  Store.deny();
  return false;
}

/* A weekday name is calendar knowledge; it belongs with the controls. */
var DOW = ["일", "월", "화", "수", "목", "금", "토"];
function dowOf(iso){ return DOW[new Date(iso + "T00:00:00").getDay()]; }

var overlay = null;
function host(){
  return overlay || (overlay = document.getElementById("overlay"));
}
/* 창은 서서히 뜨고 서서히 걷힌다. 뜨는 쪽은 CSS가 맡고(붙는 순간 움직인다),
   걷히는 쪽은 여기서 "떠나는 중"이라고 표시한 뒤 움직임이 끝나면 뗀다.
   떠나는 창은 손가락을 받지 않는다 — 그 사이에 새로 뜬 창은 건드리지 않는다. */
var LEAVE_MS = 170;
function open(){
  return Array.prototype.filter.call(host().children, function(n){ return !n._leaving; });
}
/* 창이 떠 있는 동안 뒤의 화면은 구르지 않는다. 알림도 창의 단추를 가리지 않게 올라선다. */
/* 창이 떠 있는 동안 폰이 칸을 보이려고 뒤의 화면까지 굴려 버리는 일이 있다(아이폰). 창을 열 때의 자리를 적어 두었다가
   마지막 창이 닫힐 때 되돌린다 — 그 사이 다른 화면으로 옮겨 갔으면(주소가 바뀌었으면) 두지 않는다. */
var pageAt = null;
function lock(){
  var on = open().length > 0, root = document.documentElement;
  if (on && !pageAt) pageAt = { y: window.scrollY, hash: location.hash };
  else if (!on && pageAt){
    var was = pageAt; pageAt = null;
    if (was.hash === location.hash && Math.abs(window.scrollY - was.y) > 1) window.scrollTo(0, was.y);
  }
  root.classList.toggle("modal-open", on);
}
function leave(node){
  if (!node || node._leaving) return;
  node._leaving = true;
  node.classList.add("leaving");
  lock();
  setTimeout(function(){ if (node.parentNode) node.parentNode.removeChild(node); }, LEAVE_MS);
}
export function closeOverlay(){ Array.prototype.slice.call(host().children).forEach(leave); }
export function showOverlay(node){ host().appendChild(node); lock(); }
/* 창 위에 창을 띄울 때는 그 하나만 닫는다 — 뒤에 열려 있던 것까지 치우면
   고치던 내용이 사라진다. */
export function closeTop(node){ leave(node); }

/* Esc는 맨 위의 창 하나를 닫는다 — 그 창이 닫히는 제 방식대로(적던 것이 있으면 묻는다). */
document.addEventListener("keydown", function(e){
  if (e.key !== "Escape") return;
  var top = open().pop();
  if (!top) return;
  e.preventDefault();
  if (top._shut) top._shut(); else leave(top);
});

/* 비어 있거나 틀린 칸은 그 칸이 말한다 — 테두리가 붉어지고 한 번 흔들린다.
   다시 적기 시작하면 풀린다. */
export function flag(input, said){
  if (said) toast(said);
  if (!input) return;
  var box = input.closest ? (input.closest(".pickbox, .timebox") || input) : input;
  box.classList.remove("bad");
  void box.offsetWidth;
  box.classList.add("bad");
  if (input.focus && input.type !== "hidden") input.focus();
  function clear(){ box.classList.remove("bad"); input.removeEventListener("input", clear); input.removeEventListener("change", clear); }
  input.addEventListener("input", clear);
  input.addEventListener("change", clear);
}

/* 여러 줄 칸은 적은 만큼 자란다. 두 줄 높이에서 잘려 보이면 무엇을 적었는지 모른다. */
export function grow(area){
  /* 높이를 잠깐 auto로 풀면 창 안의 글이 짧아져, 아래쪽에서 적던 창의 스크롤이 위로 잘려 올라간다
     (칠 때마다 화면이 위로 튀던 자리). 굴러 있던 자리를 적어 두었다가 되돌린다. */
  function fit(){
    var box = scrollBox(area), at = box ? box.scrollTop : 0;
    area.style.height = "auto";
    area.style.height = Math.min(+area.dataset.max || 220, area.scrollHeight + 2) + "px";
    if (box && box.scrollTop !== at) box.scrollTop = at;
  }
  area.addEventListener("input", fit);
  requestAnimationFrame(fit);
  return area;
}
function growAll(root){
  Array.prototype.forEach.call(root.querySelectorAll("textarea"), function(a){
    if (!a._grows){ a._grows = true; grow(a); }
  });
}

/* 지우기 전에 한 번 묻는다. 창 위에 뜨는 작은 창이라, 아니라고 하면 그것만 닫힌다. */
export function openAskDialog(opts, onYes){
  var scrim = el('<div class="scrim mid"><div class="dialog ask" role="alertdialog" aria-modal="true">' +
    '<h3>' + esc(opts.title || "삭제하시겠습니까?") + '</h3>' +
    (opts.body ? '<p class="dialog-body">' + esc(opts.body) + '</p>' : '') +
    '<div class="dialog-actions"><span class="spacer"></span>' +
      '<button class="btn-text" data-a="no">취소</button>' +
      '<button class="btn-text danger" data-a="yes">' + esc(opts.okLabel || "삭제") + '</button>' +
    '</div></div></div>');
  function no(){ closeTop(scrim); }
  scrim.querySelector('[data-a="no"]').addEventListener("click", no);
  scrim.addEventListener("click", function(e){ if (e.target === scrim) no(); });
  scrim.querySelector('[data-a="yes"]').addEventListener("click", function(){
    closeTop(scrim);
    onYes();
  });
  showOverlay(scrim);
}

/* 지우기 → 묻고 → 모든 창을 닫고 → 지운 뒤 되돌리기를 내민다. 어디서 지우든 이 길이다. */
export function askThenDelete(what, onDelete){
  openAskDialog({ title: "삭제하시겠습니까?", body: what ? "'" + what + "'" + objectMark(what) + " 삭제합니다." : "" }, function(){
    closeOverlay();
    var undo = onDelete();
    if (undo) toastUndo("삭제했습니다.", undo); else toast("삭제했습니다.");
  });
}
/* '을'과 '를'은 마지막 글자의 받침이 정한다. 한글로 끝나지 않으면 읽는 소리를
   알 수 없으니 둘 다 적는다. */
function objectMark(word){
  var c = String(word).trim().slice(-1).charCodeAt(0) - 0xAC00;
  if (!(c >= 0 && c < 11172)) return "을(를)";
  return c % 28 ? "을" : "를";
}
/* 고친 것도 몇 초간 되돌릴 수 있다 */
export function savedToast(isEdit, undo){
  if (!isEdit) return toastDone("추가했습니다.");
  /* 고친 것이 없으면 되돌릴 것도 없다 — 말하지 않는다 */
  if (undo) toastUndo("수정했습니다.", undo, "edit");
}

export function sheetShell(title, sub){
  var s = el(
    '<div class="scrim"><div class="sheet" role="dialog" aria-modal="true">' +
      '<div class="sheet-grip"></div>' +
      '<div class="sheet-head"><div style="flex:1;min-width:0">' +
        '<p class="sheet-title">' + esc(title) + '</p>' +
        (sub ? '<p class="sheet-sub">' + esc(sub) + '</p>' : '') +
      '</div><button class="icon-btn" data-x aria-label="닫기">' + icon("x") + '</button></div>' +
      '<div class="sheet-body"></div>' +
      '<div class="sheet-foot"></div>' +
    '</div></div>'
  );
  /* 적던 것이 있으면 닫기 전에 한 번 묻는다. 바깥을 스친 손가락 하나에 다 적은
     것이 사라지면 안 된다. 적은 것이 없으면 그냥 닫힌다. */
  var dirty = false;
  function touched(){ dirty = true; }
  s.addEventListener("input", touched);
  s.addEventListener("change", touched);
  s._clean = function(){ dirty = false; };   /* 방금 저장했다 — 남은 것이 없다 */
  s._shut = function(){
    if (!dirty) return closeOverlay();
    openAskDialog({ title: "닫으시겠습니까?", body: "작성 중인 내용은 저장되지 않습니다.", okLabel: "닫기" },
      closeOverlay);
  };
  ripple(s.querySelector("[data-x]"), s._shut);
  s.addEventListener("click", function(e){ if (e.target === s) s._shut(); });
  dragToClose(s);
  /* 칸은 나중에 채워진다 — 올라간 뒤에 여러 줄 칸을 찾아 자라게 한다 */
  requestAnimationFrame(function(){ growAll(s); });
  return s;
}

/* 손잡이를 아래로 끌어내리면 닫힌다. 손잡이와 제목 줄에서만 잡힌다 — 내용은 굴러야 한다. */
function dragToClose(scrim){
  var sheet = scrim.querySelector(".sheet");
  var from = null, dy = 0;
  function down(e){
    if (e.target.closest("button, input, textarea, a")) return;
    from = e.clientY; dy = 0;
    sheet.style.transition = "none";
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  }
  function move(e){
    if (from === null) return;
    dy = Math.max(0, e.clientY - from);
    sheet.style.transform = "translateY(" + dy + "px)";
  }
  function up(){
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    window.removeEventListener("pointercancel", up);
    if (from === null) return;
    from = null;
    sheet.style.transition = "transform 220ms cubic-bezier(0.2, 0, 0, 1)";
    sheet.style.transform = "";
    if (dy > 90) scrim._shut();
  }
  [scrim.querySelector(".sheet-grip"), scrim.querySelector(".sheet-head")].forEach(function(n){
    n.style.touchAction = "none";
    n.addEventListener("pointerdown", down);
  });
}

/* Generic record form — used by every 정보 section and 쇼핑 가게. */
export function openFormSheet(opts, rec, onSave, onDelete){
  if (!mayEdit()) return;
  var sheet = sheetShell(opts.title);
  var body = sheet.querySelector(".sheet-body");
  var foot = sheet.querySelector(".sheet-foot");
  var inputs = {};

  opts.fields.forEach(function(f){
    var v = rec ? (rec[f.key] || "") : "";
    var control = f.area
      ? '<textarea id="f-' + f.key + '"' + (f.tall ? ' class="tall" data-max="420"' : '') + ' placeholder="' + esc(f.placeholder || "") + '">' + esc(v) + '</textarea>'
      : '<input id="f-' + f.key + '" type="' + (f.time ? "time" : "text") + '" placeholder="' +
        esc(f.placeholder || "") + '" value="' + esc(v) + '">';
    var fld = el('<div class="fld"><label for="f-' + f.key + '">' + esc(f.label) + '</label>' + control + '</div>');
    body.appendChild(fld);
    inputs[f.key] = fld.querySelector("#f-" + f.key);
  });

  if (onDelete){
    var del = el('<button class="btn btn-danger" type="button">삭제</button>');
    ripple(del, function(){ askThenDelete(rec && (rec[opts.fields[0].key] || ""), onDelete); });
    foot.appendChild(del);
  }
  var save = el('<button class="btn btn-primary" type="button">저장</button>');
  ripple(save, function(){
    var out = {};
    for (var i = 0; i < opts.fields.length; i++){
      var f = opts.fields[i];
      var val = inputs[f.key].value.trim();
      if (f.required && !val) return flag(inputs[f.key], f.label + objectMark(f.label) + " 적어 주세요.");
      if (f.url){
        var u = safeUrl(val);
        if (!u) return flag(inputs[f.key], "링크를 확인해 주세요.");
        val = u;
      }
      out[f.key] = val;
    }
    closeOverlay();
    savedToast(!!rec, onSave(out));
  });
  foot.appendChild(save);
  /* 한 줄 칸에서 엔터는 저장이다 */
  body.addEventListener("keydown", function(e){
    if (e.key === "Enter" && e.target.tagName === "INPUT" && !e.isComposing) save.click();
  });

  showOverlay(sheet);
  /* 새로 적을 때만 첫 칸을 잡는다. 고치러 들어왔을 때 자판이 먼저 올라오면
     고칠 곳을 가린다. */
  if (!rec) setTimeout(function(){ inputs[opts.fields[0].key].focus(); }, 60);
}

export function openTextDialog(opts, onSave, onDelete, onCancel){
  if (!mayEdit()) return;
  var field = opts.multiline
    ? '<textarea id="dlg-v" placeholder="' + esc(opts.placeholder || "") + '">' + esc(opts.value || "") + '</textarea>'
    : '<input id="dlg-v" type="text" placeholder="' + esc(opts.placeholder || "") + '" value="' + esc(opts.value || "") + '">';
  var scrim = el('<div class="scrim mid"><div class="dialog" role="dialog" aria-modal="true">' +
    '<h3>' + esc(opts.title) + '</h3><div class="fld">' + field +
    (opts.hint ? '<p class="fld-hint">' + esc(opts.hint) + '</p>' : '') + '</div>' +
    (opts.choices ? '<div class="fld dlg-choice">' + (opts.choices.title ? '<label>' + esc(opts.choices.title) + '</label>' : '') +
      '<div class="pickrow fit' + (opts.choices.scroll ? ' scroll' : '') + '" role="group" aria-label="' + esc(opts.choices.label || "") + '"></div></div>' : '') +
    /* opts.extra: {label, icon, run} — 이 창에서 갈 수 있는 다른 일 하나(예: 요약 창의 '다른 날과 일정 바꾸기'). 이 창을 닫고 연다. */
    (opts.extra ? '<button type="button" class="dlg-extra" data-a="extra">' + (opts.extra.icon || '') + '<span>' + esc(opts.extra.label) + '</span></button>' : '') +
    '<div class="dialog-actions">' +
      (onDelete ? '<button class="btn-text danger" data-a="del">삭제</button>' : '') +
      '<span class="spacer"></span>' +
      '<button class="btn-text" data-a="no">취소</button>' +
      '<button class="btn-text go" data-a="ok">' + esc(opts.okLabel || "저장") + '</button>' +
    '</div></div></div>');
  function give(){ closeTop(scrim); if (onCancel) onCancel(); }
  scrim._shut = give;
  scrim.addEventListener("click", function(e){ if (e.target === scrim) give(); });
  var input = scrim.querySelector("#dlg-v");
  /* 글 아래의 고르는 줄(opts.choices: {label, options:[{key,label}], value}) — 고른 것은 onSave의 둘째 값으로 간다 */
  var choice = opts.choices ? (opts.choices.value || "") : undefined;
  /* choices.fill: 고르면 그 이름이 글 칸에 들어간다(제안 — 눌러 채우고 고쳐 쓸 수도 있다) */
  if (opts.choices) pickGroup(scrim.querySelector(".dlg-choice .pickrow"), opts.choices.options,
    function(){ return opts.choices.fill ? (input.value.trim() === choice ? choice : "") : choice; },
    function(k){
      choice = k;
      if (opts.choices.fill){ input.value = k; input.classList.remove("bad"); input.dispatchEvent(new Event("input", { bubbles: true })); }
    });
  scrim.querySelector('[data-a="no"]').addEventListener("click", give);
  if (opts.extra) scrim.querySelector('[data-a="extra"]').addEventListener("click", function(){ closeTop(scrim); opts.extra.run(); });
  if (onDelete) scrim.querySelector('[data-a="del"]').addEventListener("click", function(){
    askThenDelete(opts.what || opts.value, onDelete);
  });
  scrim.querySelector('[data-a="ok"]').addEventListener("click", function(){
    var v = input.value.trim();
    if (!v && !opts.optional) return flag(input);   /* optional: 비워서 지우는 것도 저장이다 */
    closeOverlay();
    var undo = onSave(v, choice);
    /* 있던 것을 바꿨을 때만 되돌리기를 내민다 — 새로 적은 것은 지우면 된다 */
    if (opts.value && undo) savedToast(true, undo);
  });
  input.addEventListener("keydown", function(e){
    if (e.key === "Enter" && !opts.multiline && !e.isComposing) scrim.querySelector('[data-a="ok"]').click();
  });
  if (opts.multiline) grow(input);
  showOverlay(scrim);
  setTimeout(function(){ input.focus(); if (input.setSelectionRange) input.setSelectionRange(input.value.length, input.value.length); }, 60);
}

/* Something that cannot be undone asks you to write it out. A tap can happen
   by accident; typing 삭제하기 cannot. */
export function openConfirmDialog(opts, onYes){
  if (!mayEdit()) return;
  var scrim = el('<div class="scrim mid"><div class="dialog" role="dialog" aria-modal="true">' +
    '<h3>' + esc(opts.title) + '</h3>' +
    '<p class="dialog-body">' + esc(opts.body) + '</p>' +
    '<div class="fld"><label for="cfm-v">' + esc(opts.label || opts.phrase) + '</label>' +
    '<input id="cfm-v" type="text" autocomplete="off" autocapitalize="off" ' +
    'spellcheck="false" placeholder="' + esc(opts.phrase) + '"></div>' +
    '<div class="dialog-actions">' +
      '<span class="spacer"></span>' +
      '<button class="btn-text" data-a="no">취소</button>' +
      '<button class="btn-text danger" data-a="ok" disabled>' + esc(opts.okLabel || "삭제") + '</button>' +
    '</div></div></div>');
  var input = scrim.querySelector("#cfm-v");
  var ok = scrim.querySelector('[data-a="ok"]');
  function check(){ ok.disabled = input.value.trim() !== opts.phrase; }
  function done(){
    if (ok.disabled) return flag(input);
    closeOverlay();
    onYes();
  }
  input.addEventListener("input", check);
  input.addEventListener("keydown", function(e){ if (e.key === "Enter") done(); });
  scrim.querySelector('[data-a="no"]').addEventListener("click", closeOverlay);
  ok.addEventListener("click", done);
  scrim.addEventListener("click", function(e){ if (e.target === scrim) closeOverlay(); });
  showOverlay(scrim);
  setTimeout(function(){ input.focus(); }, 60);
}

export function pickerField(o){
  if (o.type === "time") return timeField(o);

  function show(v){ return v ? v.replace(/-/g, ".") + " (" + dowOf(v) + ")" : "날짜 선택"; }
  var wrap = el(
    '<div class="' + (o.col ? "fld-col" : "fld") + '">' +
      '<label for="' + o.id + '">' + esc(o.label) + '</label>' +
      '<div class="pickbox' + (o.value ? "" : " blank") + '">' +
        '<span class="pickval">' + esc(show(o.value)) + '</span>' +
        '<input id="' + o.id + '" type="date" value="' + esc(o.value || "") + '">' +
      '</div>' +
    '</div>'
  );
  var input = wrap.querySelector("input");
  var box = wrap.querySelector(".pickbox");
  var val = wrap.querySelector(".pickval");
  function sync(){
    val.textContent = show(input.value);
    box.classList.toggle("blank", !input.value);
  }
  input.addEventListener("input", sync);
  input.addEventListener("change", sync);
  return wrap;
}

/* ---------- 시각 ----------
   시와 분을 휠로 돌려 고른다.
   `<input type="time">`에 기대지 않는 이유는 두 가지다: 폰의 시계 휠은 step을 무시해
   1분씩 돌아가고, 종료 시각에서 "시작보다 이른 시각"을 숨길 방법도 없다. 둘 다 고를 수
   있는 것만 내놓으면 끝나는 일이라, 휠을 직접 돌린다.
   값은 같은 id의 숨은 칸에 "HH:MM"으로 들어가므로 읽는 쪽은 예전 그대로다. */
var MINUTES = ["00", "05", "10", "15", "20", "25", "30", "35", "40", "45", "50", "55"];
var HOURS = [];
for (var _h = 0; _h < 24; _h++) HOURS.push(String(_h).padStart(2, "0"));
var WHEEL_ITEM = 38;   /* .wheel-item 한 칸의 높이 — CSS와 맞춰 둔다 */

function parts(v){
  return /^\d\d:\d\d$/.test(String(v || "")) ? [v.slice(0, 2), v.slice(3, 5)] : ["", ""];
}
function onFive(mm){
  if (!mm) return "";
  var i = MINUTES.indexOf(mm);
  return i >= 0 ? mm : MINUTES[Math.min(11, Math.round(+mm / 5))];
}

export function timeField(o){
  var p = parts(o.value);
  var hh = p[0], mm = onFive(p[1]);
  var wrap = el(
    '<div class="' + (o.col ? "fld-col" : "fld") + '">' +
      '<label for="' + o.id + '-open">' + esc(o.label) + '</label>' +
      '<button class="timebox' + (hh && mm ? "" : " blank") + '" type="button" id="' + o.id + '-open">' +
        '<span class="timeval mono">' + (hh && mm ? hh + ":" + mm : "--:--") + '</span>' +
      '</button>' +
      '<input id="' + o.id + '" type="hidden" value="' + esc(hh && mm ? hh + ":" + mm : "") + '">' +
    '</div>'
  );
  var box = wrap.querySelector(".timebox");
  var val = wrap.querySelector(".timeval");
  var hidden = wrap.querySelector("input");

  function put(next){
    hidden.value = next;
    val.textContent = next || "--:--";
    box.classList.toggle("blank", !next);
    box.classList.remove("bad");
    hidden.dispatchEvent(new Event("change", { bubbles: true }));
  }
  /* 다른 칸이 이 칸의 값을 맞춰 놓아야 할 때 쓴다 (시작이 끝을 넘어서면 끝이 따라온다) */
  wrap._set = put;
  ripple(box, function(){
    openTimeWheel({
      title: o.label,
      value: hidden.value,
      min: o.min ? o.min() : ""
    }, put);
  });
  return wrap;
}

/* 하나의 휠. 고른 자리가 가운데 와서 멈춘다. */
function wheel(list, on, onPick){
  var w = el('<div class="wheel"></div>');
  function paint(){
    w.innerHTML = "";
    w.appendChild(el('<div class="wheel-pad"></div>'));
    list.forEach(function(v){
      var it = el('<div class="wheel-item' + (v === on ? " on" : "") + '">' + esc(v) + '</div>');
      it.addEventListener("click", function(){ set(v, true); });
      w.appendChild(it);
    });
    w.appendChild(el('<div class="wheel-pad"></div>'));
  }
  function set(v, tell){
    on = v;
    var i = list.indexOf(v);
    if (i < 0) return;
    w.querySelectorAll(".wheel-item").forEach(function(x, n){ x.classList.toggle("on", n === i); });
    w.scrollTop = i * WHEEL_ITEM;
    if (tell && onPick) onPick(v);
  }
  var settle = null;
  w.addEventListener("scroll", function(){
    clearTimeout(settle);
    settle = setTimeout(function(){
      var i = Math.max(0, Math.min(list.length - 1, Math.round(w.scrollTop / WHEEL_ITEM)));
      if (list[i] === on) return;
      on = list[i];
      w.querySelectorAll(".wheel-item").forEach(function(x, n){ x.classList.toggle("on", n === i); });
      if (onPick) onPick(on);
    }, 90);
  });
  paint();
  return {
    node: w,
    get value(){ return on; },
    set: set,
    reload: function(next, keep){
      list = next;
      if (list.indexOf(keep) < 0) keep = list[0];
      on = keep;
      paint();
      set(keep, false);
    }
  };
}

function openTimeWheel(opts, onDone){
  var lower = parts(opts.min);
  var lowH = lower[0], lowM = onFive(lower[1]);
  /* 시작이 14:05면 종료에는 14시부터만, 그 14시 안에서는 05분부터만 보인다. */
  function hours(){ return lowH ? HOURS.filter(function(h){ return h >= lowH; }) : HOURS.slice(); }
  function minutes(h){ return lowH && h === lowH ? MINUTES.filter(function(m){ return m >= lowM; }) : MINUTES.slice(); }

  var now = parts(opts.value);
  var hh = now[0] || lowH || "12";
  var mm = onFive(now[1]) || (hh === lowH ? lowM : "00");
  if (hours().indexOf(hh) < 0) hh = hours()[0];
  if (minutes(hh).indexOf(mm) < 0) mm = minutes(hh)[0];

  var scrim = el('<div class="scrim mid"><div class="dialog" role="dialog" aria-modal="true">' +
    '<h3>' + esc(opts.title || "시각") + '</h3>' +
    '<div class="wheels"><span class="wheel-bar"></span></div>' +
    '<div class="dialog-actions">' +
      '<button class="btn-text" data-a="clear">비우기</button>' +
      '<span class="spacer"></span>' +
      '<button class="btn-text" data-a="no">취소</button>' +
      '<button class="btn-text go" data-a="ok">확인</button>' +
    '</div></div></div>');

  var box = scrim.querySelector(".wheels");
  var mWheel = wheel(minutes(hh), mm, function(v){ mm = v; });
  var hWheel = wheel(hours(), hh, function(v){
    hh = v;
    var next = minutes(v);
    if (next.indexOf(mm) < 0) mm = next[0];
    mWheel.reload(next, mm);
  });
  box.appendChild(hWheel.node);
  box.appendChild(el('<span class="wheel-sep">:</span>'));
  box.appendChild(mWheel.node);

  function shut(){ closeTop(scrim); }
  scrim.querySelector('[data-a="no"]').addEventListener("click", shut);
  scrim.querySelector('[data-a="clear"]').addEventListener("click", function(){ shut(); onDone(""); });
  scrim.querySelector('[data-a="ok"]').addEventListener("click", function(){
    shut();
    onDone(hWheel.value + ":" + mWheel.value);
  });
  scrim.addEventListener("click", function(e){ if (e.target === scrim) shut(); });
  showOverlay(scrim);
  /* 자리를 잡으려면 화면에 올라간 뒤라야 한다 */
  requestAnimationFrame(function(){ hWheel.set(hh, false); mWheel.set(mm, false); });
}

/* 한 줄로 구르는 줄은 더 있는 쪽 가장자리가 옅어진다 — 거기에 더 있다는 뜻이다. 보이는 폭이 바뀌어도(숨었다 나타나도) 다시 잰다. */
export function rollEdges(row){
  function edges(){
    var max = row.scrollWidth - row.clientWidth;
    row.classList.toggle("more-l", row.scrollLeft > 2);
    row.classList.toggle("more-r", max > 2 && row.scrollLeft < max - 2);
  }
  if (!row._rolls){
    row._rolls = true;
    row.addEventListener("scroll", edges, { passive: true });
    if (typeof ResizeObserver === "function") new ResizeObserver(edges).observe(row);
  }
  requestAnimationFrame(edges);
}
export function pickGroup(row, options, get, set){
  row.innerHTML = "";
  var rolls = row.classList.contains("scroll");
  options.forEach(function(o){
    /* o.html이 있으면 그것으로(아이콘이 든 단추) — 부르는 쪽이 만든 것이다 */
    var b = el('<button class="pick" type="button" aria-pressed="' + (get() === o.key) + '" aria-label="' + esc(o.label) + '">' +
      (o.html || esc(o.label)) + '</button>');
    ripple(b, function(){
      set(o.key);
      row.querySelectorAll(".pick").forEach(function(x, i){
        x.setAttribute("aria-pressed", String(options[i].key === get()));
      });
      /* 고른 것이 가운데로 오도록 굴린다 — 양옆에 이전 것과 다음 것이 보인다 */
      if (rolls && b.scrollIntoView) b.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
      row.dispatchEvent(new Event("change", { bubbles: true }));
    });
    row.appendChild(b);
  });
  if (rolls) rollEdges(row);
  /* 옆으로 구르는 줄이면 고른 것이 보이는 자리에 오게 한다 */
  requestAnimationFrame(function(){
    var on = row.querySelector('.pick[aria-pressed="true"]');
    if (on && row.scrollWidth > row.clientWidth) row.scrollLeft = on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2;
  });
}

/* ---------- 자판이 올라올 때 ----------
   폰의 자판은 화면 아래를 덮을 뿐 창을 밀어 올리지 않는다(아이폰 · 요즘 크롬). 그래서 아래에서 올라오는 창의
   아래쪽 칸(메모 · 개수 …)이나 적는 줄이 자판 밑으로 들어가 커서가 안 보였다.
   · 보이는 영역(visualViewport)의 높이 · 위치를 --vvh · --vvt로 적어 두고, 자판이 떠 있는 동안(html.kb-open)
     창의 바탕(.scrim)을 그 영역에 맞춘다 — 창이 자판 위에 서고 저장 단추도 보인다.
   · 칸을 누르거나 글을 칠 때마다, 그 칸(여러 줄 칸 · 모양 있는 글은 커서가 있는 줄)이 창 안에서 보이게 굴린다.
   자판이 없으면(--kb 0) 아무것도 바꾸지 않는다 — 손가락으로 확대한 화면은 자판으로 치지 않는다. */
function editable(n){
  return !!n && n.nodeType === 1 && (n.isContentEditable || n.tagName === "TEXTAREA" ||
    (n.tagName === "INPUT" && !/^(checkbox|radio|button|submit|file|range|color|hidden)$/i.test(n.type || "")));
}
/* 보이게 할 자리: 모양 있는 글은 커서, 여러 줄 칸은 끝에서 적고 있으면 마지막 줄, 그 밖에는 칸 전체 */
function caretBox(n){
  var r = n.getBoundingClientRect();
  if (n.isContentEditable){
    var s = window.getSelection();
    if (s && s.rangeCount){
      var rg = s.getRangeAt(0).cloneRange(); rg.collapse(false);
      var rs = rg.getClientRects();
      if (rs.length) return rs[rs.length - 1];
      var at = rg.startContainer; if (at && at.nodeType === 3) at = at.parentNode;
      if (at && at.getBoundingClientRect && n.contains(at)) return at.getBoundingClientRect();
    }
    return r;
  }
  if (n.tagName === "TEXTAREA" && n.selectionEnd === n.value.length){
    var lh = parseFloat(getComputedStyle(n).lineHeight) || 24;
    return { top: Math.max(r.top, r.bottom - lh * 1.6), bottom: r.bottom };
  }
  return r;
}
function scrollBox(n){
  for (var p = n.parentElement; p && p !== document.body; p = p.parentElement){
    var oy = getComputedStyle(p).overflowY;
    if ((oy === "auto" || oy === "scroll") && p.scrollHeight > p.clientHeight + 1) return p;
  }
  return null;
}
/* 화면에 보이는 영역을 getBoundingClientRect와 같은 좌표로. 폰마다 그 좌표가 보이는 영역 기준이기도 하고
   화면 전체(layout) 기준이기도 하다 — 맨 위에 붙인 고정 점 하나의 자리로 가른다(앞의 것이면 그 점이 -offsetTop에 있다).
   이걸 섞으면 자판에 밀린 화면에서 보이는 칸을 '위로 넘어갔다'고 읽어 창을 위로 굴려 버린다. */
var probe = null;
function seenArea(){
  var vv = window.visualViewport;
  if (!vv) return { top: 0, bottom: window.innerHeight };
  if (!probe || !probe.isConnected){
    probe = document.createElement("div");
    probe.setAttribute("aria-hidden", "true");
    probe.style.cssText = "position:fixed;top:0;left:0;width:0;height:0;visibility:hidden;pointer-events:none";
    document.body.appendChild(probe);
  }
  var t = vv.offsetTop + probe.getBoundingClientRect().top;
  return { top: t, bottom: t + vv.height };
}
export function keepInView(n){
  n = n || document.activeElement;
  if (!editable(n) || !n.closest("#overlay")) return;
  var seen = seenArea(), top = seen.top, bottom = seen.bottom;
  var box = scrollBox(n);
  if (box){
    var br = box.getBoundingClientRect();
    top = Math.max(top, br.top); bottom = Math.min(bottom, br.bottom);
  }
  /* 자판이 떠 있는 동안 창 아래에 붙어 있는 단추(.body-go)는 그만큼 가린다 */
  var go = box && document.documentElement.classList.contains("kb-open") ? box.querySelector(".body-go") : null;
  if (go && !go.contains(n)){ var gr = go.getBoundingClientRect(); if (gr.height && gr.top < bottom) bottom = Math.min(bottom, gr.top); }
  var c = caretBox(n), pad = 14, d = 0;
  if (c.bottom > bottom - pad) d = c.bottom - (bottom - pad);
  else if (c.top < top + pad) d = c.top - (top + pad);
  if (d && box) box.scrollTop += d;
}
(function watchKeyboard(){
  if (typeof window === "undefined") return;
  var root = document.documentElement, vv = window.visualViewport, open = false;
  function measure(){
    if (!vv) return;
    var focused = editable(document.activeElement);
    /* 자판의 높이는 화면 높이 − 보이는 높이다. 보이는 영역이 밀려 내려간 만큼(offsetTop)을 빼면, 아래쪽 칸을 눌러
       크게 밀린 아이폰에서 자판이 없는 것으로 읽혀 창이 자판 밑에 깔린 채 남았다. */
    /* 아이폰의 innerHeight는 자판에 맞춰 함께 줄기도 한다 — 자판이 줄이지 않는 화면 높이(clientHeight)도 같이 본다.
       안드로이드(resizes-content)는 둘 다 줄어 0이 된다 — 거기서는 화면이 이미 자판 위에 있다. */
    var kb = Math.round(Math.max(window.innerHeight, root.clientHeight) - vv.height);
    var on = focused && kb > 80 && Math.abs((vv.scale || 1) - 1) < 0.05;
    if (on){
      root.style.setProperty("--vvh", Math.round(vv.height) + "px");
      root.style.setProperty("--vvt", Math.round(vv.offsetTop) + "px");
    }
    if (on !== open){
      open = on;
      root.classList.toggle("kb-open", on);
      if (!on){ root.style.removeProperty("--vvh"); root.style.removeProperty("--vvt"); }
    }
    /* 창의 높이가 바뀐 그 자리에서 곧바로 칸을 다시 세운다 — 한 장면이라도 칸이 사라졌다 돌아오면 튀어 보인다 */
    if (on){ keepInView(); requestAnimationFrame(function(){ keepInView(); }); }
  }
  if (vv){ vv.addEventListener("resize", measure); vv.addEventListener("scroll", measure); }
  /* 칸을 누른 직후에는 자판이 아직 올라오는 중이다 — 조금 뒤에 한 번 더 */
  document.addEventListener("focusin", function(e){
    if (!editable(e.target)) return;
    measure();
    setTimeout(function(){ measure(); keepInView(e.target); }, 320);
  });
  document.addEventListener("focusout", function(){ setTimeout(measure, 60); });
  /* 적는 동안 커서가 내려가면(줄이 늘어나면) 따라 굴린다 */
  document.addEventListener("input", function(e){ if (editable(e.target)) requestAnimationFrame(function(){ keepInView(e.target); }); }, true);
  document.addEventListener("keyup", function(e){ if (e.key === "Enter" && editable(e.target)) keepInView(e.target); }, true);
})();
