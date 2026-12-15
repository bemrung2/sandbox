/* 여행 계획 — every screen of it. */
import { el, esc, icon, ripple, tap, toast, toastUndo, toastDone, safeUrl, hostOf, uid } from "../ui/dom.js?v=411d00e5c3";
import { Store } from "../ui/store.js?v=411d00e5c3";
import { themeButton } from "../ui/theme.js?v=411d00e5c3";
import {
  sheetShell, openFormSheet, openTextDialog, openConfirmDialog, openAskDialog, askThenDelete,
  savedToast, pickerField, pickGroup, rollEdges, showOverlay, closeOverlay, closeTop, flag
} from "../ui/sheet.js?v=411d00e5c3";
import { storePhoto, dropPhoto, thumb, fillPhoto } from "../ui/photos.js?v=411d00e5c3";
import { storeFile, dropFile, openFile, fileMeta, FILE_MAX } from "../ui/files.js?v=411d00e5c3";
import { reorder, holdReorder } from "../ui/reorder.js?v=411d00e5c3";
import { swipePager, swipeIn } from "../ui/swipe.js?v=411d00e5c3";
import { richEditor, cleanRich, safeRich, richFromText, richText } from "../ui/rich.js?v=411d00e5c3";
import { accountFooter, brandMark } from "../ui/shell.js?v=411d00e5c3";
import {
  Plan, ROOT, CAT, CAT_ORDER, MEALS, MEAL_LABEL, MODES, MODE_LABEL, MODE_EMO, STAY_KIND_LABEL, catBadgeText, isFlight, AMENITIES, PLATFORMS, CLOTH_KINDS, CLOTH_OF, CLOTH_PARTS, clothPart, wearKind, SEED_REVISIONS, MARKS, marksOf, stayOn, stayRowsOn, stayDates, periodText, overnight, spanOf, ordered, seedTrip, seedId, tripToMap,
  mins, hhmm, step5, fmtMD, dowOf, todayISO, dayDiff,
  trip, tripsForList, isPinned, tripDaysOf, tripDays, nightsOf, nightsLabel, tripStatus,
  tripName, tripPlace, spanLabel, emoPrefix, itemsOn, itemsOfCat, shopsOn,
  timedOn, currentPair
} from "./model.js?v=411d00e5c3";
import { state, go, repaint } from "./nav.js?v=411d00e5c3";
import { peek, weatherOn } from "./weather.js?v=411d00e5c3";

/* 고치는 일은 고칠 수 있는 사람만. 창을 열기 전에, 또는 손이 닿는 즉시 묻는다 —
   로그인하지 않았으면 그대로 카카오 로그인 화면으로 보낸다. */
function mayEdit(){
  if (Store.canEdit()) return true;
  Store.deny();
  return false;
}
/* 지우거나 고친 뒤 몇 초 동안 되돌릴 수 있게. 되돌리고 나면 화면도 다시 그린다. */
function undoOf(restore, said){
  if (!restore) return null;
  return function(){ restore(); repaint(); toastDone(said || "되살렸습니다."); };
}
function undoEdit(restore){ return undoOf(restore, "되돌렸습니다."); }
function editing(fn){
  return function(){
    if (!mayEdit()) return;
    return fn.apply(this, arguments);
  };
}

/* 예약 화면에 적혀 있던 것 — 비행편 · 좌석 · 숙소. 비어 있는 칸만 채운다.
   그래서 이미 만들어둔 여행에도 쓸 수 있다: 항공을 손으로 고쳐뒀다면 그 칸은 통째로
   건너뛰고, 아직 아무것도 없는 숙소만 들어온다. 하루 한 줄(days)은 날짜가 열쇠라서
   비어 있는 날만 채운다. */
/* 씨앗은 묶음으로 들어온다. 묶음은 목록 이름에, 아이디가 "hm-…"처럼 앞머리를
   달고 있으면 그 앞머리까지 — 그래서 항공편(fl-)을 이미 쓰고 있는 여행에도 나중에
   더한 현지 일정(hm-)만 따로 들어올 수 있다. 한 묶음에서 하나라도 남아 있으면
   그 묶음은 손댄 것으로 보고 건드리지 않는다. */
function seedGroup(p){
  var cut = p[1].indexOf("-");
  return p[0] + (cut > 0 ? "/" + p[1].slice(0, cut) : "");
}
function bookedMissing(){
  var map = tripToMap(seedTrip(), {});
  var base = ROOT + "/" + seedId() + "/";
  var have = Store.map, filled = {};
  Object.keys(have).forEach(function(path){
    if (path.indexOf(base) !== 0) return;
    var p = path.slice(base.length).split("/");
    if (p.length === 2) filled[seedGroup(p)] = true;
  });
  var out = {};
  Object.keys(map).forEach(function(path){
    var p = path.indexOf(base) === 0 ? path.slice(base.length).split("/") : [];
    var mine = have[path];
    if (mine){
      /* 하루 한 줄은 그대로 두고, 비어 있는 동선만 채운다. */
      if (p[0] !== "days" || !map[path].route || !map[path].route.length) return;
      if (mine.route && mine.route.length) return;
      out[path] = { theme: mine.theme || map[path].theme || "", route: map[path].route };
      return;
    }
    if (p.length === 2 && p[0] !== "days" && filled[seedGroup(p)]) return;
    out[path] = map[path];
  });
  /* 계획표가 고쳐진 곳. 불러온 그대로인 줄만 바꾸거나(null이면 지우거나) 한다. */
  Object.keys(SEED_REVISIONS).forEach(function(key){
    var path = base + key, rev = SEED_REVISIONS[key], mine = have[path];
    if (!mine || !rev.was(mine)) return;
    /* 첨부가 붙은 줄은 지우지 않는다 — 붙인 것이 함께 사라진다 */
    if (!rev.to && Plan.attachOf(key.split("/")[1]).length) return;
    out[path] = rev.to ? Object.assign({}, mine, rev.to) : null;
  });
  return out;
}
function bookedWaiting(){ return Object.keys(bookedMissing()).length > 0; }

function loadBooked(){
  if (!mayEdit()) return;
  var missing = bookedMissing(), paths = Object.keys(missing);
  if (!paths.length) return;
  var wrote = true;
  paths.forEach(function(path){ if (!Store.write(path, missing[path])) wrote = false; });
  if (!wrote) return;
  /* 쓴 것을 다시 읽는다 — 화면은 언제나 저장된 것을 그린다. */
  Plan.reread();
  Plan.open(seedId());
  toastDone("불러왔습니다.");
  go({ screen:"trip", tripId: seedId(), tab:"sched", meal:"all", day:0 });
}

/* Nothing here yet. One tap should start a trip, and a second way in for
   someone who would rather look at a finished one first. */
function emptyState(){
  var box = el(
    '<div class="blankstate">' +
      '<div class="blankstate-mark">' + icon("compass") + '</div>' +
      '<h2>아직 여행이 없습니다.</h2>' +
      '<button class="btn btn-primary" type="button" data-new>' + icon("plus") + '여행 만들기</button>' +
      (bookedWaiting() ? '<button class="btn btn-quiet" type="button" data-booked>' +
        icon("plane") + '예약 내용 불러오기</button>' : '') +
    '</div>'
  );
  ripple(box.querySelector("[data-new]"), function(){ openTripEditor(null); });
  if (bookedWaiting()) ripple(box.querySelector("[data-booked]"), loadBooked);
  return box;
}

/* 이름 아래 한 줄: 어디로 가는지(여행지)와 그 라벨.
   여행지는 읽으라고 있는 말이니 라벨보다 또렷하게 둔다. */
function subLine(t, who){
  var place = tripPlace(t);
  if (!place) return "";
  return '<span class="' + who + '-sub"><span class="sub-place">' + icon("pin", "sub-pin") + esc(place) + '</span></span>';
}

/* 지도 검색은 열어둔 여행의 도시를 함께 넣는다 — 같은 이름의 가게가 다른 나라에도 있다.
   스스로 어디인지 적어둔 것(숙소의 지역 등)은 그대로 찾는 게 낫다. */
function mapUrl(q, exact){
  var t = trip();
  var city = (t && t.city) || "";
  var query = !exact && city && q.indexOf(city) === -1 ? q + " " + city : q;
  return "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(query);
}
function placeHtml(text, place, exact){
  if (!place) return esc(text);
  return linkHtml(text, mapUrl(place, exact));
}
/* 일정의 이름에 다는 지도 링크. 직접 적은 구글 지도 주소가 먼저다. */
function titleHtml(it){
  var places = it.places || [];
  if (it.mapUrl && safeUrl(it.mapUrl)) return linkHtml(it.title, safeUrl(it.mapUrl));
  return places.length === 1 ? placeHtml(it.title, places[0]) : esc(it.title);
}
function linkHtml(text, href){
  return '<a class="placelink" href="' + esc(href) + '" target="_blank" rel="noopener">' + esc(text) +
    '<svg class="pinch" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.6"/></svg></a>';
}

/* ---------- the trips: the first screen there is ---------- */
export function renderTrips(root, keepScroll){
  var wrap = el(
    '<div class="pad">' +
      '<div class="page-head">' +
        '<div class="page-title">' + brandMark() + '</div>' +
      '</div>' +
    '</div>'
  );
  wrap.querySelector(".page-head").appendChild(themeButton());

  var list = tripsForList();
  var box = el('<div class="trip-list"></div>');

  if (!list.length){
    box.appendChild(emptyState());
  } else {
    list.forEach(function(t){ box.appendChild(tripCard(t, box)); });
    var add = el('<button class="addcard trip-add" type="button">' + icon("plus") + '여행 추가</button>');
    ripple(add, function(){ openTripEditor(null); });
    box.appendChild(add);
    if (bookedWaiting()){
      var booked = el('<button class="addcard" type="button">' + icon("plane") + '예약 내용 불러오기</button>');
      ripple(booked, loadBooked);
      box.appendChild(booked);
    }
  }
  wrap.appendChild(box);
  wrap.appendChild(accountFooter());

  root.innerHTML = "";
  root.appendChild(wrap);
  if (!keepScroll) window.scrollTo(0, 0);
}

/* The pinned cards are the ones that may be dragged, and they are the top of
   the list, so their order is simply their order in the DOM. */
function pinnedRows(box){
  return Array.prototype.filter.call(box.children, function(node){
    return node.classList.contains("pinned");
  });
}

function tripCard(t, box){
  var st = tripStatus(t);

  var pinned = isPinned(t);
  var card = el(
    '<div class="trip-card ' + st.kind + (pinned ? ' pinned' : '') + '">' +
      '<button class="trip-open" type="button">' +
        '<span class="trip-top">' +
          '<span class="trip-flag">' + (t.emoji ? esc(t.emoji) : icon("pin")) + '</span>' +
          '<span class="trip-id">' +
            '<span class="trip-city">' + esc(tripName(t)) + '</span>' +
            subLine(t, "trip") +
          '</span>' +
          '<span class="trip-status ' + st.kind + '">' + esc(st.label) + '</span>' +
        '</span>' +
        '<span class="trip-dates">' +
          '<span class="td-day mono">' + esc(fmtMD(t.start)) + '<small>' + dowOf(t.start) + '</small></span>' +
          '<span class="td-wave">~</span>' +
          '<span class="td-day mono">' + esc(fmtMD(t.end)) + '<small>' + dowOf(t.end) + '</small></span>' +
          '<span class="trip-nights">' + esc(nightsOf(t)) + '</span></span>' +
      '</button>' +
      '<div class="trip-acts"></div>' +
    '</div>'
  );
  ripple(card.querySelector(".trip-open"), function(){
    Plan.open(t.id);
    var p = currentPair();
    go({ screen:"trip", tripId: t.id, tab:"sched", meal:"all", day: p ? p.dayIndex : 0 });
  });

  var acts = card.querySelector(".trip-acts");
  /* Only the pinned ones are hand-ordered — the rest sort themselves by how
     near they are, and dragging one would be undone by the next render. */
  if (pinned){
    var grip = el('<span class="trip-grip" aria-hidden="true">' + icon("grip") + '</span>');
    acts.appendChild(grip);
    reorder(grip, card, function(){ return pinnedRows(box); }, function(rows){
      if (!mayEdit()) return repaint();
      Plan.setPins(rows.map(function(node){ return node.dataset.trip; }));
      toastDone("핀 순서를 바꿨습니다.");
      repaint();
    });
  }
  var pin = el('<button class="trip-pin' + (pinned ? ' on' : '') + '" type="button" aria-pressed="' +
    pinned + '" aria-label="' + (pinned ? "핀 해제" : "맨 위에 고정") + '">' + icon("tack") + '</button>');
  ripple(pin, editing(function(){
    if (pinned){ Plan.unpin(t.id); toastDone("핀을 뺐습니다."); }
    else { Plan.pin(t.id); toastDone("맨 위에 고정했습니다."); }
    repaint();
  }));
  acts.appendChild(pin);

  card.dataset.trip = t.id;
  return card;
}

/* ---------- trip ---------- */
/* 탭을 옮길 때는 내용이 제자리에서 서서히 떠오른다. 밀리지 않는다 — 움직이는
   것은 목록과 여행 사이뿐이다. */
var lastTab = "", lastTrip = "", tabsX = 0;
/* 탭: 주소에 쓰는 이름과 화면의 말. '준비'의 주소 이름은 예전 그대로 info다(예전 링크가 살아 있게). */
var TABS = [["sched","일정"],["food","식사"],["shop","쇼핑"],["tip","메모"],["info","준비"],["wear","착장"]];
export function renderTrip(root, keepScroll){
  var days = tripDays();
  var tabTurned = lastTab && lastTab !== state.tripId + "/" + state.tab && lastTab.split("/")[0] === state.tripId;
  /* 같은 여행 안에서 탭 · 날짜 · 끼니만 바꿨다면 보던 자리를 지킨다. 맨 위로 튀어
     오르면 방금 누른 것이 화면 밖으로 달아난다. 탭 줄 아래로 내려가 있었다면 탭 줄이
     맨 위에 붙는 자리까지만 올린다. */
  var sameTrip = lastTrip === state.tripId && !!root.querySelector(".tabs");
  var wasAt = window.scrollY;
  lastTrip = state.tripId;
  lastTab = state.tripId + "/" + state.tab;
  if (state.day >= days.length) state.day = days.length - 1;

  var frag = document.createDocumentFragment();
  frag.appendChild(renderHero());

  /* 탭은 다섯이고 옆으로 구른다. 띠(.tabs)는 화면에 붙어 있고, 그 안의 줄(.tabs-roll)이 구른다 —
     더 있는 쪽 가장자리의 글자만 옅어지고 띠의 바탕은 그대로다. */
  var tabs = el('<div class="tabs"><div class="tabs-roll" role="tablist"></div></div>');
  var roll = tabs.firstChild, onTab = null;
  TABS.forEach(function(t){
    var b = el('<button class="tab" role="tab" type="button" aria-selected="' + (state.tab === t[0]) + '">' + t[1] + '</button>');
    ripple(b, function(){ go({ tab: t[0] }); });
    roll.appendChild(b);
    if (state.tab === t[0]) onTab = b;
  });
  frag.appendChild(tabs);

  var body = el('<div class="tabpad' + (tabTurned ? " tab-in" : "") + '"></div>');
  frag.appendChild(body);

  root.innerHTML = "";
  root.appendChild(frag);

  if (state.tab === "sched"){ renderSchedule(body, days); dayPager(body, days); }
  else if (state.tab === "food") renderFood(body, days);
  else if (state.tab === "shop") renderShop(body, days);
  else if (state.tab === "tip") renderTips(body);
  else if (state.tab === "wear") renderWear(body, days);
  else renderInfo(body);

  /* 날짜 줄은 탭 줄 바로 아래에 붙는다. 탭 줄의 높이는 글꼴에 따라 달라지니 재서 알려준다.
     내용을 다 채운 뒤에 잰다 — 비어 있을 때 재면 화면이 잠깐 짧아져 브라우저가 스크롤을 맨 위로 끌어올린다. */
  root.style.setProperty("--tabs-h", tabs.offsetHeight + "px");
  /* 고른 탭이 줄 가운데로 온다 — 있던 자리에서 부드럽게 굴러가서, 옆에 탭이 더 있다는 것이 보인다 */
  rollEdges(roll);
  if (onTab && roll.scrollWidth > roll.clientWidth + 1){
    var to = Math.max(0, Math.min(roll.scrollWidth - roll.clientWidth, onTab.offsetLeft - (roll.clientWidth - onTab.offsetWidth) / 2));
    roll.scrollLeft = sameTrip ? tabsX : to;
    if (roll.scrollLeft !== to) roll.scrollTo({ left: to, behavior: "smooth" });
    tabsX = to;
  }

  if (!keepScroll){
    var pin = sameTrip ? Math.max(0, tabs.offsetTop - (parseFloat(getComputedStyle(tabs).top) || 0)) : 0;
    window.scrollTo(0, sameTrip ? Math.min(wasAt, pin) : 0);
  }
  if (focusId) landOn(root);
}
/* 일정 탭: 그날의 내용(날짜 줄 아래)을 옆으로 밀어 전날 · 다음 날로 넘긴다. 날짜 줄은 붙은 채 그대로다.
   너무 쉽게 넘어가지 않게 — 가로가 확실히 크고(1.7배), 화면 폭의 1/4쯤 밀거나 빠르게 튕겨야 넘어간다(swipe.js). */
var swipedDir = 0;
function dayPager(body, days){
  var row = body.querySelector(".dayrow");
  var pane = el('<div class="day-pane"></div>');
  var kids = [].slice.call(body.children).filter(function(n){ return n !== row; });
  kids.forEach(function(n){ pane.appendChild(n); });
  body.appendChild(pane);
  var lab = function(i){ return i >= 0 && i < days.length ? { label: fmtMD(days[i].date) + " " + days[i].dow } : null; };
  swipePager(pane, {
    prev: lab(state.day - 1), next: lab(state.day + 1),
    go: function(dir){ swipedDir = dir; go({ day: state.day + dir }); }
  });
  swipeIn(pane, swipedDir);
  swipedDir = 0;
}
/* 목록으로 나가면 다음에 여는 여행은 처음부터 본다 */
export function leftTrip(){ lastTrip = ""; }

/* 머리의 '지금 · 출발까지' 카드를 누르면 그 일정이 있는 날의 시간표로 내려가
   그 줄을 짚는다. 주소가 바뀌어 화면을 새로 그린 뒤에 찾아야 하므로, 무엇을 찾을지만
   적어두고 그리고 나서 내려간다. */
var focusId = null;
function focusItem(it){
  var di = tripDays().findIndex(function(d){ return d.date === it.dayDate; });
  if (di < 0) return;
  focusId = it.id;
  go({ tab: "sched", day: di });
}
/* 일정 탭의 '쇼핑리스트 2/5' — 누르면 쇼핑 탭의 그 가게 카드로 가서 짚는다 */
function buysLine(list, key){
  var got = list.filter(function(i){ return i.got; }).length;
  var line = el('<p class="tl-line tl-buys-line"></p>');
  var btn = el('<button type="button" class="tl-buys" aria-label="쇼핑리스트 ' + list.length + '개 중 ' + got + '개 삼 · 쇼핑 탭에서 보기">' +
    '쇼핑리스트<b class="mono">' + got + '/' + list.length + '</b>' + icon("go") + '</button>');
  ripple(btn, function(e){ if (e) e.stopPropagation(); focusShop(key); });
  line.appendChild(btn);
  return line;
}
function focusShop(key){
  focusId = key;
  go({ tab: "shop" });
}
function landOn(root){
  var id = focusId;
  focusId = null;
  /* 일정 탭의 줄(.tl-item[data-id]) 또는 다른 탭의 카드(data-focus) */
  var row = [].filter.call(root.querySelectorAll(".tl-item[data-id], [data-focus]"), function(r){
    return (r.dataset.focus || r.dataset.id) === id;
  })[0];
  if (!row) return;
  requestAnimationFrame(function(){
    var tabs = root.querySelector(".tabs"), strip = root.querySelector(".dayrow");
    var chrome = (tabs ? tabs.offsetHeight : 0) + (strip ? strip.offsetHeight : 0);
    var box = row.getBoundingClientRect();
    var seen = box.top >= chrome && box.bottom <= window.innerHeight;
    var still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    /* 이미 보이는 줄은 옮기지 않는다 — 짚어주기만 한다 */
    if (!seen) window.scrollTo({ top: Math.max(0, box.top + window.scrollY - chrome - 10), behavior: still ? "auto" : "smooth" });
    row.classList.add("focus");
    setTimeout(function(){ row.classList.remove("focus"); }, 1800);
  });
}
/* 카드가 가리키는 일정이 있을 때만 누를 수 있다 */
function pointsAt(card, it){
  if (!it) return card;
  card.classList.add("tappable");
  card.setAttribute("role", "button");
  card.setAttribute("aria-label", it.title + " 일정으로 이동");
  card.appendChild(el(icon("go", "pulse-go")));
  ripple(card, function(){ focusItem(it); });
  return card;
}

function renderHero(){
  var t = trip();
  var pair = currentPair();
  var d = dayDiff(t.start, todayISO());

  var hero = el(
    '<div class="hero">' +
      '<div class="hero-top">' +
      '<button class="quietbtn hero-back" type="button" aria-label="여행 목록으로">' + icon("back") + '</button>' +
      '<div class="hero-id">' +
        '<h1 class="hero-city">' + (t.emoji ? '<span class="hero-flag">' + esc(t.emoji) + '</span>' : '') +
        esc(tripName(t)) + '</h1>' +
        subLine(t, "hero") +
      '</div></div>' +
    '</div>'
  );
  hero.querySelector(".hero-top").appendChild(themeButton());
  ripple(hero.querySelector(".hero-back"), function(){ go({ screen:"list" }); });
  /* 날짜는 글자다. 떠나는 날과 돌아오는 날을 굵게, 요일은 흐리게, 며칠인지는
     옅게 칠한 알약 하나 — 그 이상은 하지 않는다. */
  var dates = el(
    '<p class="hero-dates">' +
      '<span class="hd-range">' +
        '<span class="hd-day mono">' + fmtMD(t.start) + '<small>' + dowOf(t.start) + '</small></span>' +
        '<span class="hd-arrow">~</span>' +
        '<span class="hd-day mono">' + fmtMD(t.end) + '<small>' + dowOf(t.end) + '</small></span>' +
      '</span>' +
      '<span class="hd-nights">' + esc(nightsLabel()) + '</span>' +
    '</p>'
  );
  var pen = el('<button class="quietbtn hd-pen" type="button" aria-label="여행 정보 수정">' + icon("edit") + '</button>');
  ripple(pen, function(){ openTripEditor(t); });
  dates.appendChild(pen);
  hero.appendChild(dates);

  hero.appendChild(pair ? nowCard(pair) : countCard(t, d));
  return hero;
}

/* Where the day is, right now: what is running, how far through it is, and
   what follows. One accent, a hairline, and numbers that line up. */
function nowCard(pair){
  var cur = pair.current, nx = pair.next;
  var card = el('<div class="pulse"></div>');

  var head = el('<div class="pulse-head"></div>');
  head.appendChild(el('<span class="pulse-live' + (cur ? '' : ' idle') + '"><i></i>' +
    (cur ? '지금' : '여유 시간') + '</span>'));
  if (cur){
    head.appendChild(el('<span class="pulse-clock mono">' +
      esc(spanOf(cur)) + '</span>'));
  }
  card.appendChild(head);

  if (cur){
    card.appendChild(el('<p class="pulse-title">' + esc(emoPrefix(cur) + cur.title) + '</p>'));
    var span = Math.max(1, pair.to - pair.from);
    var done = Math.min(100, Math.max(0, Math.round((pair.now - pair.from) / span * 100)));
    var bar = el('<div class="pulse-bar"><span></span></div>');
    bar.firstElementChild.style.width = done + "%";
    card.appendChild(bar);
    card.appendChild(el('<p class="pulse-left mono">' + esc(spanLabel(pair.to - pair.now)) + ' 남음</p>'));
  } else {
    card.appendChild(el('<p class="pulse-title muted">' +
      (nx ? '다음 일정까지 비어 있습니다' : '오늘 일정은 여기까지입니다') + '</p>'));
  }

  if (nx){
    card.appendChild(el(
      '<div class="pulse-next">' +
        '<span class="pulse-when mono">' + esc(nx.s) + '</span>' +
        '<span class="pulse-name">' + esc(emoPrefix(nx) + nx.title) + '</span>' +
        '<span class="pulse-in mono">' + esc(spanLabel(mins(nx.s) - pair.now)) + ' 뒤</span>' +
      '</div>'
    ));
  }
  return pointsAt(card, cur || nx);
}

function countCard(t, d){
  var label = d > 0 ? "D-" + d : (d === 0 ? "D-DAY" : "다녀온 여행");
  var kicker = d > 0 ? "출발까지" : (d === 0 ? "오늘 출발" : "여행 기록");
  var first = timedOn(t.start)[0];
  var sub = d >= 0 && first
    ? fmtMD(t.start) + " (" + dowOf(t.start) + ") " + first.s + " · " + first.title
    : fmtMD(t.start) + " – " + fmtMD(t.end);
  var card = el(
    '<div class="pulse count' + (d === 0 ? " live" : "") + '">' +
      '<span class="pulse-live' + (d === 0 ? '' : ' idle') + '"><i></i>' + esc(kicker) + '</span>' +
      '<p class="count-big mono">' + esc(label) + '</p>' +
      '<p class="count-sub">' + esc(sub) + '</p>' +
    '</div>'
  );
  return pointsAt(card, d >= 0 ? first : null);
}

/* The row of days. */
function dayRow(days){
  var pair = currentPair();
  var dayrow = el('<div class="dayrow"></div>');
  days.forEach(function(day, i){
    var isToday = pair && pair.dayIndex === i;
    var b = el('<button class="daybtn' + (isToday ? " today" : "") + '" type="button" aria-pressed="' +
      (state.day === i) + '"' + (isToday ? ' aria-label="' + fmtMD(day.date) + ' ' + day.dow + ' 오늘"' : '') +
      '><b>' + fmtMD(day.date) + '</b><span>' + (isToday ? "오늘" : day.dow) + '</span></button>');
    ripple(b, function(){ go({ day: i }); });
    dayrow.appendChild(b);
  });

  /* A fortnight does not fit on a phone, so the row scrolls. Bring the day you
     are actually on into it — otherwise day 12 looks like an empty row of 1s.
     Only the row moves; the page stays where it is. */
  requestAnimationFrame(function(){
    var on = dayrow.children[state.day];
    if (!on || dayrow.scrollWidth <= dayrow.clientWidth) return;
    dayrow.scrollLeft = on.offsetLeft - (dayrow.clientWidth - on.offsetWidth) / 2;
  });
  return dayrow;
}

/* ---------- 그날의 날씨 ---------- */
function paintWeather(node, w){
  node.className = "wx";
  if (w && w.ok){
    node.className = "wx t-" + w.desc.tone + (w.far ? " far" : "");
    node.setAttribute("role", "img");
    node.setAttribute("aria-label", w.city + " " + w.desc.label + " 최고 " + w.hi + "도 최저 " + w.lo + "도");
    node.title = w.city + " · " + w.desc.label + (w.recorded ? " · 그날의 기록" : w.far ? " · 7일 넘게 남은 예보라 바뀔 수 있습니다." : " · Open-Meteo");
    node.innerHTML = icon(w.desc.icon) + '<span class="wx-txt"><span class="wx-temp"><b class="wx-hi">' + w.hi +
      '°</b><span class="wx-lo">' + w.lo + '°</span></span><span class="wx-city">' + esc(w.city) + '</span></span>';
  } else if (w){
    /* 어느 도시인지는 읽었는데 예보가 아직 없는 날(16일보다 먼 날)이면 도시 이름은 적어 둔다 — 장소를 못 읽은 것과 갈린다 */
    var city = w.place && w.place.city ? w.place.city : "";
    node.className = "wx none";
    node.setAttribute("role", "img");
    node.setAttribute("aria-label", "날씨 없음" + (city ? " · " + city : ""));
    node.title = w.far ? "예보는 16일 뒤까지만 있습니다." : "";
    node.innerHTML = '<span class="wx-txt"><span class="wx-word">날씨 없음</span>' +
      (city ? '<span class="wx-city">' + esc(city) + '</span>' : '') + '</span>';
  } else {
    node.className = "wx wait";
    node.setAttribute("role", "img");
    node.setAttribute("aria-label", "날씨를 불러오는 중");
    node.innerHTML = icon("wx-cloud") + '<span class="wx-word">···</span>';
  }
}
/* 기억에 있으면 바로 그리고, 없으면 기다리는 모양으로 두었다가 도착하면 바꾼다.
   실패는 '날씨 없음'이다. 누르는 곳이 아니라서 span이다. */
function weatherChip(date){
  var node = document.createElement("span");
  var now = peek(date);
  paintWeather(node, now);
  keepWeather(date, now);
  if (!now) weatherOn(date).then(function(w){ paintWeather(node, w); keepWeather(date, w); });
  return node;
}
/* 그날이 지나면 그날의 날씨를 여행에 적어 둔다 — 예보는 며칠 지나면 사라지지만 기록은 계속 보인다.
   적을 수 있는 사람이 볼 때 한 번(이미 있으면 쓰지 않는다). 아무 말도 띄우지 않는다. */
function keepWeather(date, w){
  if (!w || !w.ok || w.recorded || date >= todayISO() || !Store.canEdit()) return;
  Plan.recordWeather(date, w);
}

/* ---------- tab: schedule ---------- */
function renderSchedule(root, days){
  var pair = currentPair();
  root.appendChild(dayRow(days));

  var day = days[state.day];
  var list = timedOn(day.date);
  /* 쇼핑 탭에 시각까지 적어둔 가게는 그 시각의 일정이기도 하다. */
  var rows = list.map(function(it){
    return { at: it.s, draw: function(){ return timelineItem(it, pair); } };
  }).concat(shopsOn(day.date).map(function(sh){
    return { at: sh.time, draw: function(){ return shopTimelineRow(sh); } };
  })).concat(stayRowsOn(day.date).map(function(r){
    return { at: r.at, draw: function(){ return stayTimelineRow(r); } };
  }));
  rows.sort(function(a, b){ return (mins(a.at) || 0) - (mins(b.at) || 0); });

  /* 요약 줄: 왼쪽은 요약을 고치는 단추, 오른쪽 끝은 그날의 날씨 (누르면 소스 사이트). */
  var themeRow = el(
    '<div class="theme-row">' +
      '<button class="theme-main" type="button">' +
        '<span class="theme-body"><span class="theme-text' + (day.theme ? "" : " blank") + '">' +
        esc(day.theme || "이 날의 한 줄 요약 추가") + '</span></span>' +
      '</button>' +
    '</div>'
  );
  /* 이미 다녀온 여행(끝나는 날이 오늘보다 앞)에는 날씨를 아예 내지 않는다 — 칩도 없고, 예보를 부르지도 · 기록하지도 않는다 */
  var t = trip();
  if (t && tripStatus(t).kind === "past") themeRow.classList.add("no-wx");
  else themeRow.appendChild(weatherChip(day.date));
  ripple(themeRow.firstChild, function(){
    openTextDialog({ title:"이 날의 요약", value: day.theme, placeholder:"예: 로마 시내",
      extra: tripDays().length > 1 ? { label: "다른 날과 일정 바꾸기", icon: icon("swap"), run: function(){ openSwapDays(day); } } : null },
      function(v){ var undo = undoEdit(Plan.setDay(day.date, { theme: v })); repaint(); return undo; },
      day.theme ? function(){
        var undo = undoOf(Plan.setDay(day.date, { theme: "" }));
        repaint();
        return undo;
      } : null);
  });
  root.appendChild(themeRow);

  var attCount = list.reduce(function(n, it){ return n + Plan.attachOf(it.id).length; }, 0);
  /* 긴 날은 맨 아래의 더하기까지 한참 내려가야 한다. 머리에도 하나 둔다. */
  var stat = el('<div class="day-stat"><span class="mono">' + rows.length + '개 일정' +
    (attCount ? ' · 첨부 ' + attCount : '') + '</span></div>');
  stat.appendChild(quickAdd(function(){ openItemEditor(null, day.date); }));
  root.appendChild(stat);

  if (rows.length){
    var tl = el('<div class="tl"></div>');
    rows.forEach(function(r){ tl.appendChild(r.draw()); });
    root.appendChild(tl);
    /* 접을 것이 있는 날에만 머리에 '모두 접기'가 선다 */
    if (tl.querySelector(".can-fold")) stat.insertBefore(foldAllBtn(tl), stat.lastChild);
  } else {
    root.appendChild(el('<div class="card dashed"><p class="card-kind">아직 일정이 없습니다.</p></div>'));
  }
  /* 일정 탭에는 맨 아래의 '일정 추가'가 없다 — 더하는 자리는 머리의 작은 '추가'(quickAdd) 하나다. */
}

/* 두 날의 일정을 통째로 맞바꾼다(요약 창의 '다른 날과 일정 바꾸기'). 바꿀 날을 고르고 '바꾸기' — 바꾼 뒤에는 되돌릴 수 있다.
   일정 · 요약 · 동선 · 착장이 함께 가고, 숙소와 날씨 기록은 날짜의 것이라 그대로다. 보던 날에 그대로 머문다(바뀐 일정이 바로 보인다). */
function openSwapDays(day){
  if (!mayEdit()) return;
  var days = tripDays(), at = days.findIndex(function(d){ return d.date === day.date; });
  var others = days.filter(function(d){ return d.date !== day.date; });
  var pick = (days[at + 1] || days[at - 1] || others[0]).date;
  var label = function(d){ return fmtMD(d.date) + " " + d.dow; };
  var scrim = el('<div class="scrim mid"><div class="dialog" role="dialog" aria-modal="true">' +
    '<h3>일정 바꾸기</h3>' +
    '<p class="dialog-body">' + esc(fmtMD(day.date) + " (" + day.dow + ")") + '의 일정 · 요약 · 착장을 고른 날과 통째로 바꿉니다.</p>' +
    '<div class="fld dlg-choice"><label>바꿀 날</label><div class="pickrow fit scroll" role="group" aria-label="바꿀 날"></div></div>' +
    '<div class="dialog-actions"><span class="spacer"></span>' +
      '<button class="btn-text" data-a="no">취소</button>' +
      '<button class="btn-text go" data-a="ok">바꾸기</button>' +
    '</div></div></div>');
  function shut(){ closeTop(scrim); }
  scrim._shut = shut;
  scrim.addEventListener("click", function(e){ if (e.target === scrim) shut(); });
  pickGroup(scrim.querySelector(".pickrow"), others.map(function(d){ return { key: d.date, label: label(d) }; }),
    function(){ return pick; }, function(k){ pick = k; });
  scrim.querySelector('[data-a="no"]').addEventListener("click", shut);
  scrim.querySelector('[data-a="ok"]').addEventListener("click", function(){
    var other = days.filter(function(d){ return d.date === pick; })[0];
    closeOverlay();
    var undo = undoEdit(Plan.swapDays(day.date, pick));
    repaint();
    if (undo) toastUndo(fmtMD(day.date) + " · " + fmtMD(other.date) + " 일정을 바꿨습니다.", undo, "edit");
    else toast("두 날 모두 아직 일정이 없습니다.");
  });
  showOverlay(scrim);
}

/* 쇼핑 탭의 가게가 시간표에 설 때. 고치는 일은 쇼핑 탭에서 한다. */
function shopTimelineRow(sh){
  var cat = CAT.shop;
  var row = el(
    '<div class="tl-item">' +
      '<div class="tl-time mono">' + esc(sh.time) + '</div>' +
      '<div class="tl-rail"><span class="tl-dot" style="border-color:' + cat.color + '"></span></div>' +
      '<div class="tl-body"><p class="tl-title">' + placeHtml(sh.name, sh.map || sh.name) + '</p></div>' +
    '</div>'
  );
  var body = row.querySelector(".tl-body");
  if (sh.items.length) body.appendChild(buysLine(sh.items, "shop-" + sh.id));
  var meta = el('<div class="tl-meta"></div>');
  meta.appendChild(el('<span class="badge cat" style="color:' + cat.color + '">쇼핑</span>'));
  if (sh.area) meta.appendChild(el('<span class="badge">' + esc(sh.area) + '</span>'));
  var actions = el('<span class="tl-actions"></span>');
  actions.appendChild(penBtn(function(){ openShopEditor(sh); }));
  meta.appendChild(actions);
  body.appendChild(meta);
  return foldable(row, "shop-" + sh.id);
}

/* 정보 탭의 숙소를 그날에 세운 줄 — 체크인하는 날과 체크아웃하는 날. 시설은 여기 보이지 않는다(정보 탭에만).
   고치는 곳은 정보 탭과 같은 숙소 폼이다. */
function stayTimelineRow(r){
  var st = r.stay, cat = CAT.stay;
  var label = "숙소 · " + STAY_KIND_LABEL[r.kind];
  var row = el(
    '<div class="tl-item stayrow" data-id="' + esc(st.id) + '-' + r.kind + '">' +
      '<div class="tl-time mono' + (r.at ? '' : ' undated') + '">' + esc(r.at || "미정") + '</div>' +
      '<div class="tl-rail"><span class="tl-dot" style="border-color:' + cat.color + '"></span></div>' +
      '<div class="tl-body"><div class="tl-head"><p class="tl-title">' +
        (st.mapUrl && safeUrl(st.mapUrl) ? linkHtml(st.name, safeUrl(st.mapUrl)) :
          placeHtml(st.name, st.area ? st.name + " " + st.area.replace(/\s*·\s*/g, " ") : st.name, !!st.area)) +
      '</p></div></div>' +
    '</div>'
  );
  var body = row.querySelector(".tl-body");
  if (st.room) body.appendChild(el('<p class="tl-line">' + esc(st.room) + '</p>'));
  String(st.memo || "").split("\n").map(function(x){ return x.trim(); }).filter(Boolean).forEach(function(l){
    body.appendChild(el('<p class="tl-line">' + esc(l) + '</p>'));
  });
  var atts = Plan.attachOf(st.id);
  if (atts.length) body.appendChild(attachStrip(st.id, atts));
  var meta = el('<div class="tl-meta"></div>');
  meta.appendChild(el('<span class="badge cat" style="color:' + cat.color + '">' + esc(label) + '</span>'));
  var actions = el('<span class="tl-actions"></span>');
  actions.appendChild(clipBtn(st));
  actions.appendChild(penBtn(function(){ openStayEditor(st); }));
  meta.appendChild(actions);
  body.appendChild(meta);
  return foldable(row, st.id + "-" + r.kind);
}

/* ---------- 접기 ----------
   메모 · 첨부 · 태그가 긴 줄은 접어 둘 수 있다. 접으면 이름 · 분류 알약 · 표시(예약 확정 등)만 남는다.
   · 접는 단추는 줄 왼쪽의 시간 칸이다(시각 아래 작은 화살표). 접혀 있든 펴져 있든 같은 자리이고, 오른쪽 단추들의
     세로줄(첨부 · 연필 · 표시)을 건드리지 않는다. 칸 전체가 눌린다 — 긴 줄의 아래쪽에서도 닿는다.
   · 다시 그리지 않는다. 그 줄의 클래스만 바꾸므로 스크롤이 움직이지 않고, 높이는 부드럽게 줄어든다.
   · 접어 둔 것은 이 기기가 기억한다(여행마다). 보는 방식이지 계획을 고치는 것이 아니라서 누구나 접을 수 있다. */
var FOLD_KEY = "bemtrip.fold.v1";
var folds = null;
function foldsOf(){
  if (!folds){
    try{ folds = JSON.parse(localStorage.getItem(FOLD_KEY) || "{}") || {}; }catch(e){ folds = {}; }
  }
  var id = trip().id;
  return folds[id] || (folds[id] = {});
}
function saveFolds(){
  try{ localStorage.setItem(FOLD_KEY, JSON.stringify(folds)); }catch(e){ /* 기억하지 못해도 접히기는 한다 */ }
}
function markFold(row, on){
  row.classList.toggle("folded", on);
  var m = foldsOf();
  if (on) m[row.dataset.fold] = 1; else delete m[row.dataset.fold];
  var btn = row.querySelector(".tl-toggle");
  btn.setAttribute("aria-expanded", String(!on));
  btn.setAttribute("aria-label", (btn.dataset.at ? btn.dataset.at + " " : "") + (on ? "펼치기" : "접기"));
}
/* 줄 하나를 접을 수 있게 만든다. 접을 것(메모 줄 · 첨부 · 태그 · 장소 알약)이 없는 줄은 그대로 둔다 —
   단추만 숨기자고 화살표를 달지 않는다. */
function foldable(row, key){
  var body = row.querySelector(".tl-body");
  var head = body.querySelector(".tl-head") || body.firstElementChild;
  var meta = [].filter.call(body.children, function(c){ return c.classList.contains("tl-meta"); })[0] || null;
  var extra = [].filter.call(body.children, function(c){ return c !== head && c !== meta; });
  var tags = meta ? (meta.querySelector(".tl-tags") || meta) : null;
  var chips = tags ? [].filter.call(tags.children, function(c){
    return !c.classList.contains("tl-actions") && !c.classList.contains("cat") && !c.classList.contains("live");
  }) : [];
  if (!extra.length && !chips.length) return row;

  /* 이름 줄과 알약 줄 사이의 것들은 한 상자에 담아 높이를 줄인다 */
  if (extra.length){
    var fold = el('<div class="tl-fold"><div class="tl-fold-in"></div></div>');
    extra.forEach(function(c){ fold.firstChild.appendChild(c); });
    body.insertBefore(fold, head.nextSibling);
  }
  /* 접으면 사라지는 것들: 분류 알약이 아닌 알약, 단추 */
  chips.forEach(function(c){ c.classList.add("fold-x"); });
  [].forEach.call(row.querySelectorAll(".tl-actions"), function(a){ a.classList.add("fold-x"); });
  if (meta && !tags.querySelector(".badge.cat, .badge.live")) meta.classList.add("fold-x");

  var time = row.querySelector(".tl-time");
  var btn = el('<button type="button" class="' + time.className + ' tl-toggle"></button>');
  btn.dataset.at = (time.firstChild && time.firstChild.nodeType === 3 ? time.firstChild.nodeValue : "").trim();
  while (time.firstChild) btn.appendChild(time.firstChild);
  btn.appendChild(el('<span class="tl-chev">' + icon("down") + '</span>'));
  time.parentNode.replaceChild(btn, time);
  row.classList.add("can-fold");
  row.dataset.fold = key;
  markFold(row, !!foldsOf()[key]);
  ripple(btn, function(){ toggleFold(row); });
  /* 접힌 줄은 줄을 눌러도 펴진다 (이름의 지도 링크는 링크대로 간다) */
  body.addEventListener("click", function(e){
    if (!row.classList.contains("folded")) return;
    if (e.target.closest && e.target.closest("a[href], button")) return;
    toggleFold(row, false);
  });
  return row;
}
function toggleFold(row, want){
  var on = want == null ? !row.classList.contains("folded") : want;
  /* 긴 줄을 아래쪽에서 접으면 줄의 머리는 이미 화면 위로 넘어가 있다 — 그대로 접으면 줄이 통째로 화면 밖으로 사라지고
     아래 일정들이 딸려 올라온다. 그때는 움직임 없이 접고, 그 줄의 머리를 날짜 줄 바로 아래에 세운다. */
  var bar = document.querySelector(".dayrow");
  var edge = bar ? Math.max(0, bar.getBoundingClientRect().bottom) : 0;
  var lost = on && row.getBoundingClientRect().top < edge;
  if (lost) row.classList.add("nofx");
  markFold(row, on);
  saveFolds();
  if (lost){
    window.scrollBy(0, row.getBoundingClientRect().top - edge - 6);
    requestAnimationFrame(function(){ requestAnimationFrame(function(){ row.classList.remove("nofx"); }); });
  }
  var all = document.querySelector(".foldall");
  if (all && all._sync) all._sync();
}
/* 머리의 '모두 접기 · 모두 펼치기'. 접을 수 있는 줄이 전부 접혀 있을 때만 '모두 펼치기'다. */
function foldAllBtn(tl){
  var b = el('<button class="quietbtn foldall" type="button"></button>');
  function rows(){ return [].slice.call(tl.querySelectorAll(".tl-item.can-fold")); }
  function allFolded(){ return rows().every(function(r){ return r.classList.contains("folded"); }); }
  b._sync = function(){ b.textContent = allFolded() ? "모두 펼치기" : "모두 접기"; };
  b._sync();
  ripple(b, function(){
    var on = !allFolded();
    rows().forEach(function(r){ markFold(r, on); });
    saveFolds();
    b._sync();
  });
  return b;
}

function timelineItem(it, pair){
  var cat = isFlight(it) ? CAT.move : (CAT[it.cat] || { label:"", color:"var(--ink-faint)" });
  var isCurrent = pair && pair.current && pair.current.id === it.id;
  var places = it.places || [];

  var row = el(
    '<div class="tl-item' + (isCurrent ? " current" : "") + '" data-id="' + esc(it.id) + '">' +
      '<div class="tl-time mono">' + esc(it.s) + (it.e ? '<small>' + esc(it.e) +
        (overnight(it) ? '<sup class="nextday">+1</sup>' : '') + '</small>' : '') + '</div>' +
      '<div class="tl-rail"><span class="tl-dot"' +
        (isCurrent ? '' : ' style="border-color:' + cat.color + '"') + '></span></div>' +
      '<div class="tl-body"><div class="tl-head"><p class="tl-title">' +
        (it.emo ? '<span class="emo">' + esc(it.emo) + '</span>' : '') + titleHtml(it) + '</p></div></div>' +
    '</div>'
  );
  var body = row.querySelector(".tl-body");
  var mk = markPills(it);
  if (mk) row.querySelector(".tl-head").appendChild(mk);
  (it.lines || []).forEach(function(l){ body.appendChild(el('<p class="tl-line">' + esc(l) + '</p>')); });
  var buys = it.buys || [];
  if (buys.length) body.appendChild(buysLine(buys, it.id));

  /* 일정 탭의 쇼핑 줄에는 첨부한 사진을 내지 않는다 — 가게마다 사진이 줄줄이 서면 하루가 길어진다(사진은 쇼핑 탭에서 본다).
     메모 · 링크 · 파일은 그대로 보인다. 첨부 수(클립의 숫자)는 사진까지 센다. */
  var atts = Plan.attachOf(it.id);
  var shown = it.cat === "shop" ? atts.filter(function(a){ return a.type !== "photo"; }) : atts;
  if (shown.length) body.appendChild(attachStrip(it.id, shown));

  /* 알약은 왼쪽 상자(.tl-tags)에서 줄을 바꾸고, 단추는 그 오른쪽 아래 끝에 선다 — 알약이 줄을 꽉 채워도
     단추만 다음 줄로 밀려 빈 줄을 만들지 않는다. */
  var wrap = el('<div class="tl-meta"><div class="tl-tags"></div></div>');
  var meta = wrap.firstChild;
  if (isCurrent) meta.appendChild(el('<span class="badge live">지금</span>'));
  /* 대분류 · 소분류가 알약 하나다 (식사 · 저녁 / 이동 · 택시 / 숙소 · 체크인). 분류를 안 골랐으면 알약이 없다. */
  var catLabel = catBadgeText(it);
  if (catLabel) meta.appendChild(el('<span class="badge cat" style="color:' + cat.color + '">' + esc(catLabel) + '</span>'));
  if (it.meal && MEAL_LABEL[it.meal] && it.cat !== "food") meta.appendChild(el('<span class="badge">' + esc(MEAL_LABEL[it.meal]) + '</span>'));
  var tg = tagBadge(it);
  if (tg) meta.appendChild(tg);
  if (places.length > 1){
    places.forEach(function(p){
      meta.appendChild(el('<a class="maplink" href="' + esc(mapUrl(p)) + '" target="_blank" rel="noopener">' +
        icon("pin") + esc(shortPlace(p)) + '</a>'));
    });
  }

  var actions = el('<span class="tl-actions"></span>');
  actions.appendChild(clipBtn(it));
  actions.appendChild(penBtn(function(){ openItemEditor(it, null); }));
  /* 알약도 지도 링크도 없으면 아래 줄은 단추만 덩그러니 남는다 — 단추를 이름 줄 오른쪽으로 올리고 그 줄을 없앤다.
     다만 이름 줄에 표시(예약 확정 등)가 있으면 올리지 않는다 — 표시와 단추가 한 줄에 몰려 겹쳐 보인다. 그때는 다른 줄처럼 아래에 둔다. */
  var last = body.lastElementChild;
  if (!meta.children.length && !mk){
    actions.classList.add("in-head");
    row.querySelector(".tl-head").appendChild(actions);
  } else if (!meta.children.length && last && !last.classList.contains("tl-head")){
    /* 표시는 있는데 알약이 없는 줄: 단추만으로 한 줄을 쓰지 않는다 — 마지막 내용(첨부나 메모 줄)의 오른쪽 아래 끝에 붙인다.
       그러면 그 아래에 빈 줄이 남지 않고, 단추의 세로줄도 다른 줄과 같다. */
    var dock = el('<div class="tl-dock"></div>');
    body.insertBefore(dock, last);
    dock.appendChild(last);
    dock.appendChild(actions);
  } else {
    wrap.appendChild(actions);
    body.appendChild(wrap);
  }
  return foldable(row, it.id);
}
/* 줄의 표시(예약 확정 · 현금 Only · 카드 Only)는 이름 줄 오른쪽 끝에, 위아래로 쌓아 둔다 —
   분류 · 태그 알약 틈에 섞이면 가장 중요한 것이 묻힌다. 색도 갈린다: 예약 확정은 초록,
   현금 · 카드는 주황. (손으로 적은 태그는 아래 알약 줄에서 파랑이다.) */
function markPills(it){
  var have = marksOf(it);
  if (!have.length) return null;
  /* 줄에서는 아이콘만 — 이름이 길어도 한 줄에 다 놓인다. 글자는 편집 창에 있다. */
  return el('<span class="marks">' + have.map(function(m){
    return '<span class="badge mark mark-' + m.key + '" role="img" aria-label="' + esc(m.label) + '" title="' + esc(m.label) + '">' +
      icon(m.icon) + '</span>';
  }).join("") + '</span>');
}
function tagBadge(it){
  return it.tag ? el('<span class="badge tag">' + esc(it.tag) + '</span>') : null;
}
function shortPlace(p){
  var city = trip().city;
  return city ? p.replace(new RegExp("\\s*" + city.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$"), "") : p;
}

/* 줄마다 달리는 두 단추. 글자 없이 아이콘 하나씩 — 정보 탭의 연필과 같은 무게다.
   첨부는 붙은 것이 있으면 몇 개인지 함께 적는다. */
function clipBtn(target){
  var n = Plan.attachOf(target.id).length;
  var b = el('<button class="quietbtn ico' + (n ? " has" : "") + '" type="button" aria-label="첨부' +
    (n ? " " + n + "개" : "") + '">' + icon("clip") + (n ? '<span class="cnt">' + n + '</span>' : "") + '</button>');
  ripple(b, function(){ openAttachSheet(target); });
  return b;
}
function penBtn(run){
  var b = el('<button class="quietbtn ico" type="button" aria-label="수정">' + icon("edit") + '</button>');
  ripple(b, run);
  return b;
}

function attachStrip(itemId, atts){
  var box = el('<div class="att"></div>');
  var photos = atts.filter(function(a){ return a.type === "photo"; });
  if (photos.length){
    var strip = el('<div class="att-photos"></div>');
    photos.forEach(function(a){ strip.appendChild(thumb(a.pid)); });
    box.appendChild(strip);
  }
  atts.forEach(function(a){
    if (a.type === "link"){
      var u = safeUrl(a.url);
      if (!u) return;
      box.appendChild(el('<a class="att-link" href="' + esc(u) + '" target="_blank" rel="noopener">' +
        icon("link") + '<span>' + esc(a.title || hostOf(u)) + '</span></a>'));
    } else if (a.type === "file"){
      box.appendChild(fileChip(a));
    } else if (a.type === "note"){
      box.appendChild(attNote(itemId, a));
    }
  });
  return box;
}
/* 첨부한 파일 한 줄: 누르면 이 화면 안에서 열린다(새 탭도, 다른 앱도 아니다) */
function fileChip(a){
  var b = el('<button class="att-link att-file" type="button">' + icon("file") +
    '<span>' + esc(a.title || "파일") + '</span><small>' + esc(fileMeta(a)) + '</small></button>');
  ripple(b, function(e){ e.stopPropagation(); openFile(a); });
  return b;
}
/* 첨부한 메모: 모양이 있는 글이다(메모 탭의 메모와 같은 편집기 · 같은 체). 체크 상자는 그 자리에서 켜고 끈다. */
function attHtml(a){ return a.rich ? safeRich(a.text) : richFromText(a.text); }
function attNote(itemId, a){
  var box = el('<div class="att-note rich">' + attHtml(a) + '</div>');
  box.addEventListener("click", function(e){
    var line = e.target.closest ? e.target.closest(".mk") : null;
    if (!line || !box.contains(line) || e.clientX - line.getBoundingClientRect().left > 28) return;
    e.stopPropagation();
    if (!mayEdit()) return;
    line.setAttribute("data-on", line.getAttribute("data-on") === "1" ? "0" : "1");
    Plan.editAttach(itemId, a.id, { text: cleanRich(box), rich: true });
  });
  return box;
}
var FILE_ACCEPT = "application/pdf,.pdf,.txt,.csv,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.hwp,.hwpx,.zip";
/* 파일 고르기: 고르면 조각내어 올리고(얼마나 올라갔는지 단추에 적힌다), 다 올라가면 기억할 것을 건넨다 */
function filePick(sheet, onStored){
  /* accept에 사진 · 영상 종류를 넣지 않는다 — 넣거나 비워 두면 폰이 '사진 찍기 · 사진 보관함'을 먼저 내민다.
     문서 종류만 적어 두면 바로 파일 고르는 화면이 뜬다. 사진은 '사진' 칸이 따로 있다. */
  var h = el('<div><label class="btn btn-primary" style="width:100%">' + icon("file") + '<span>파일 고르기</span>' +
    '<input type="file" accept="' + FILE_ACCEPT + '" hidden></label></div>');
  var input = h.querySelector("input"), word = h.querySelector("span");
  input.addEventListener("change", async function(){
    var file = input.files[0];
    if (!file || !mayEdit()) return;
    if (file.size > FILE_MAX){ input.value = ""; sheet._clean(); return toast("10MB보다 큰 파일은 넣을 수 없습니다."); }
    word.textContent = "올리는 중...";
    input.disabled = true;
    try{
      var meta = await storeFile(file, function(done){ word.textContent = "올리는 중... " + Math.round(done * 100) + "%"; });
      return onStored(meta);
    }catch(e){
      var why = String((e && e.message) || "");
      if (why === "empty") toast("빈 파일은 넣을 수 없습니다.");
      else if (Store.kind === "remote" && why && why !== "read") Store.failed(why);
      else toast("파일을 저장하지 못했습니다.");
    }
    /* 붙은 것이 없으니 적던 것도 없다 — 닫을 때 묻지 않는다 */
    sheet._clean();
    word.textContent = "파일 고르기";
    input.disabled = false;
    input.value = "";
  });
  return h;
}

/* ---------- tab: food ---------- */
function renderFood(root, days){
  /* 분류가 '식사'면 종류를 고르지 않았어도 식사다. 일정 탭에서 적은 것이
     여기 없으면, 두 탭이 서로 다른 계획을 들고 있는 셈이 된다. */
  var all = [];
  days.forEach(function(day, i){
    itemsOn(day.date).forEach(function(it){
      if (it.meal || it.cat === "food") all.push({ item: it, day: day, dayIndex: i });
    });
  });

  var chips = el('<div class="chiprow"></div>');
  MEALS.forEach(function(m){
    var n = m.key === "all" ? all.length : all.filter(function(f){ return f.item.meal === m.key; }).length;
    if (n === 0 && m.key !== "all") return;
    var b = el('<button class="chip" type="button" aria-pressed="' + (state.meal === m.key) + '">' +
      m.label + ' <span class="mono">' + n + '</span></button>');
    ripple(b, function(){ go({ meal: m.key }); });
    chips.appendChild(b);
  });
  var addDate = days[state.day] ? days[state.day].date : days[0].date;
  function addFood(){
    openItemEditor(null, addDate, { cat:"food", meal: state.meal === "all" ? "" : state.meal });
  }
  var bar = el('<div class="chipbar"></div>');
  bar.appendChild(chips);
  bar.appendChild(quickAdd(addFood));
  root.appendChild(bar);

  var list = state.meal === "all" ? all : all.filter(function(f){ return f.item.meal === state.meal; });
  var lastDay = -1;
  list.forEach(function(f){
    if (f.dayIndex !== lastDay){
      lastDay = f.dayIndex;
      var n = list.filter(function(x){ return x.dayIndex === f.dayIndex; }).length;
      root.appendChild(el('<div class="group-label"><h3>' + fmtMD(f.day.date) + ' (' + f.day.dow + ')</h3>' +
        '<span class="group-count mono">' + n + '</span></div>'));
    }
    root.appendChild(foodCard(f));
  });
  if (!list.length) root.appendChild(el('<div class="card dashed"><p class="card-kind">아직 식사가 없습니다.</p></div>'));

  var add = el('<button class="addcard" type="button">' + icon("plus") + '식사 추가</button>');
  ripple(add, addFood);
  root.appendChild(add);
}

/* 목록 머리의 작은 더하기. 정보 탭 카드 머리의 '추가'와 같은 것이다. */
function quickAdd(run){
  var b = el('<button class="quietbtn quickadd" type="button">' + icon("plus") + '추가</button>');
  ripple(b, run);
  return b;
}

function foodCard(f){
  var it = f.item;
  var places = it.places || [];
  var card = el('<div class="card t-food"></div>');
  /* 머리 줄: 언제인지가 왼쪽, 하는 일(첨부 · 수정)이 오른쪽 — 쇼핑 카드와 같은 자리다 */
  var head = el('<div class="card-row"><p class="card-when mono' + (it.s ? '' : ' undated') + '">' +
    (it.s ? esc(spanOf(it)) : '시간 미정') +
    (MEAL_LABEL[it.meal] ? ' · ' + esc(MEAL_LABEL[it.meal]) : '') + '</p></div>');
  card.appendChild(head);
  var top = el('<div class="card-top"><p class="card-name">' +
    (it.emo ? '<span class="emo">' + esc(it.emo) + '</span>' : '') +
    titleHtml(it) + '</p></div>');
  var mk = markPills(it);
  if (mk) top.appendChild(mk);
  card.appendChild(top);
  (it.lines || []).forEach(function(l){ card.appendChild(el('<p class="card-kind">' + esc(l) + '</p>')); });

  var atts = Plan.attachOf(it.id);
  if (atts.length) card.appendChild(attachStrip(it.id, atts));

  var meta = el('<div class="card-meta"></div>');
  var tg = tagBadge(it);
  if (tg) meta.appendChild(tg);
  if (places.length > 1){
    places.forEach(function(p){
      meta.appendChild(el('<a class="maplink" href="' + esc(mapUrl(p)) + '" target="_blank" rel="noopener">' +
        icon("pin") + esc(shortPlace(p)) + '</a>'));
    });
  }
  var actions = el('<span class="tl-actions"></span>');
  actions.appendChild(clipBtn(it));
  actions.appendChild(penBtn(function(){ openItemEditor(it, null); }));
  head.appendChild(actions);
  if (meta.children.length) card.appendChild(meta);
  return card;
}

/* ---------- tab: shopping ---------- */
function renderShop(root, days){
  /* 쇼핑은 일정의 한 분류다. 어디서 더했든 같은 가게 카드로 보이고, 고치는 창도
     일정 편집기 하나다. 예전에 가게로 따로 적어둔 것은 옮겨질 때까지 그대로 보인다. */
  var rows = itemsOfCat("shop").map(function(it){
    return { date: it.dayDate || "", at: it.s || "", buys: it.buys || [], draw: function(){ return shopItemCard(it); } };
  }).concat(trip().shops.map(function(sh){
    return { date: sh.dayDate || "", at: sh.time || "", buys: sh.items || [], draw: function(){ return shopCard(sh); } };
  }));
  rows.sort(function(a, b){
    return a.date === b.date ? (mins(a.at) || 0) - (mins(b.at) || 0) : a.date.localeCompare(b.date);
  });

  var total = 0, got = 0;
  rows.forEach(function(r){ r.buys.forEach(function(i){ total++; if (i.got) got++; }); });
  function addShop(){ openItemEditor(null, days[state.day] ? days[state.day].date : days[0].date, { cat: "shop" }); }
  var head = el('<div class="group-label"><h3>쇼핑 목록</h3>' +
    '<span class="group-count mono">' + rows.length + '곳' + (total ? ' · 쇼핑리스트 ' + got + '/' + total : '') + '</span></div>');
  head.appendChild(quickAdd(addShop));
  root.appendChild(head);

  if (!rows.length){
    root.appendChild(el('<div class="card dashed"><p class="card-kind">아직 쇼핑이 없습니다.</p></div>'));
  }

  var lastDay = "";
  rows.forEach(function(r){
    if (r.date && r.date !== lastDay){
      lastDay = r.date;
      var n = rows.filter(function(x){ return x.date === r.date; }).length;
      root.appendChild(el('<div class="group-label"><h3>' + fmtMD(r.date) + ' (' + dowOf(r.date) + ')</h3>' +
        '<span class="group-count mono">' + n + '곳</span></div>'));
    }
    root.appendChild(r.draw());
  });

  var add = el('<button class="addcard" type="button">' + icon("plus") + '쇼핑 추가</button>');
  ripple(add, addShop);
  root.appendChild(add);
}

function shopHead(when, onEdit, target){
  var head = el('<div class="card-head">' +
    '<span class="card-ic">' + icon("bag") + '</span>' +
    '<h3 class="mono' + (when ? '' : ' undated') + '">' + (when ? esc(when) : '시간 미정') + '</h3></div>');
  var acts = el('<span class="tl-actions"></span>');
  if (target) acts.appendChild(clipBtn(target));
  acts.appendChild(penBtn(onEdit));
  head.appendChild(acts);
  return head;
}

function shopItemCard(it){
  var card = el('<div class="card t-shop"></div>');
  card.dataset.focus = it.id;
  card.appendChild(shopHead(spanOf(it), function(){ openItemEditor(it, null); }, it));
  var top = el('<div class="card-top"><p class="card-name">' +
    (it.emo ? '<span class="emo">' + esc(it.emo) + '</span>' : '') + titleHtml(it) + '</p></div>');
  var mk = markPills(it);
  if (mk) top.appendChild(mk);
  card.appendChild(top);
  (it.lines || []).forEach(function(l){ card.appendChild(el('<p class="card-kind">' + esc(l) + '</p>')); });
  var atts = Plan.attachOf(it.id);
  if (atts.length) card.appendChild(attachStrip(it.id, atts));
  buyList(card, it.buys || [], function(next){ return Plan.listEdit("items", it.id, { buys: next }); });
  return card;
}

/* 예전에 쇼핑 탭에서 가게로 따로 적어둔 것. 옮겨지기 전까지만 보인다. */
function shopCard(s){
  var card = el('<div class="card t-shop"></div>');
  card.dataset.focus = "shop-" + s.id;
  card.appendChild(shopHead(s.time || "", function(){ openShopEditor(s); }));
  card.appendChild(el('<div class="card-top"><p class="card-name">' + placeHtml(s.name, s.map || s.name) + '</p></div>'));
  if (s.area) card.appendChild(el('<p class="card-kind">' + esc(s.area) + '</p>'));
  buyList(card, s.items || [], function(next){ return Plan.listEdit("shops", s.id, { items: next }); });
  return card;
}

/* 가게 하나의 쇼핑리스트. save(다음 목록)는 되살리는 함수를 돌려준다. */
/* 여러 줄로 적은 것을 줄마다 하나로 — 빈 줄은 버린다 */
function linesOf(v){
  return String(v).split("\n").map(function(x){ return x.trim(); }).filter(Boolean);
}
function addedMsg(n){ return n > 1 ? n + "개 추가했습니다." : "추가했습니다."; }

/* 살 것마다 '필수' · '고민'을 고를 수 있다(`pri`: "must" | "maybe", 없으면 보통). 줄의 글 앞에 작은 알약 하나로 선다 —
   필수는 빨간 별, 고민은 보라 물음표(둘 다 같은 크기의 그림 · 같은 폭의 알약). 산 것(체크)은 알약도 옅어진다. 순서는 손으로 정한다(길게 눌러 옮기기) — 필수를 저절로 올리지 않는다. */
var PRI_WORD = { must: "필수", maybe: "고민" };
var PRI = [{ key:"", label:"보통" },
  { key:"must", label:"필수", html: '<span class="pi pi-must">' + icon("pri-must") + '</span>필수' },
  { key:"maybe", label:"고민", html: '<span class="pi pi-maybe">' + icon("pri-maybe") + '</span>고민' }];
function priPill(pri){
  if (!PRI_WORD[pri]) return "";
  return '<span class="pri pri-' + pri + '">' + icon("pri-" + pri) + '<span>' + PRI_WORD[pri] + '</span></span>';
}
function priChoices(value){ return { label: "중요도", options: PRI, value: value || "" }; }
function buyList(card, list, save){
  list.forEach(function(i){
    var row = checkRow(i.text, i.got,
      function(){
        save(list.map(function(x){ return x.id === i.id ? Object.assign({}, x, { got: !x.got }) : x; }));
        repaint();
      },
      function(){
        openTextDialog({ title:"쇼핑리스트 수정", value:i.text, choices: priChoices(i.pri) },
          function(v, pri){
            var undo = undoEdit(save(list.map(function(x){ return x.id === i.id ? Object.assign({}, x, { text: v, pri: pri || null }) : x; })));
            repaint();
            return undo;
          },
          function(){
            var undo = undoOf(save(list.filter(function(x){ return x.id !== i.id; })));
            repaint();
            return undo;
          });
      }, PRI_WORD[i.pri] ? i.pri : "");
    /* 길게 눌러 옮긴다 — 같은 가게의 살 것끼리. 연필은 손잡이가 아니다. */
    row.dataset.bid = i.id;
    holdReorder(row, function(){ return [].slice.call(card.querySelectorAll(".checkrow")); }, function(rows){
      var at = {};
      list.forEach(function(x){ at[x.id] = x; });
      var done = save(rows.map(function(r){ return at[r.dataset.bid]; }).filter(Boolean));
      repaint();
      if (done) toastDone("순서를 바꿨습니다.");
    }, { can: mayEdit, axis: "y", skip: ".rowedit" });
    card.appendChild(row);
  });

  var addBtn = el('<button class="quietbtn buyadd" type="button">' + icon("plus") + '쇼핑리스트 추가하기</button>');
  ripple(addBtn, function(){
    /* 줄을 바꾸면 한 줄이 하나다 — 여러 개를 한 번에 적는다. 고른 중요도는 이번에 적은 것 모두에 붙는다. */
    openTextDialog({ title:"쇼핑리스트 추가", placeholder:"한 줄에 하나씩 적어 주세요.\n예: 티셔츠", multiline:true, okLabel:"추가",
      choices: priChoices("") }, function(v, pri){
      var texts = linesOf(v);
      save(list.concat(texts.map(function(t){ return { id: uid("i"), text: t, got: false, pri: pri || null }; })));
      repaint();
      toastDone(addedMsg(texts.length));
    });
  });
  card.appendChild(addBtn);
}

/* ---------- tab: tip ----------
   링크와 사진을 모아 두는 곳. 세 칸짜리 정사각 격자다(새것이 먼저). 링크 칸은 제목을 글로, 사진 칸은 사진을 보인다.
   링크 칸을 누르면 링크가 열리고(고치는 것은 칸 모서리의 연필), 사진 칸을 누르면 크게 보며 메모를 단다. */
function renderTips(root){
  /* 메모는 `notes`, 링크와 사진은 `tips`에 있다 — 한 격자에 새것부터 섞어 놓는다 */
  var list = ordered(trip().notes).map(function(n){ return { kind: "memo", rec: n }; })
    .concat(ordered(trip().tips).map(function(t){ return { kind: t.type === "photo" ? "photo" : t.type === "file" ? "file" : "link", rec: t }; }))
    .sort(function(a, b){ return (b.rec.ord || 0) - (a.rec.ord || 0) || String(b.rec.id).localeCompare(String(a.rec.id)); });
  var n = { memo: 0, link: 0, photo: 0, file: 0 };
  list.forEach(function(x){ n[x.kind]++; });
  var head = el('<div class="day-stat"><span class="mono">' +
    (list.length ? '메모 ' + n.memo + ' · 링크 ' + n.link + ' · 사진 ' + n.photo + ' · 파일 ' + n.file : '') + '</span></div>');
  head.appendChild(quickAdd(function(){ openTipAdd(); }));
  root.appendChild(head);
  if (!list.length){
    root.appendChild(el('<div class="card dashed"><p class="card-kind">아직 메모가 없습니다.</p></div>'));
    return;
  }
  var grid = el('<div class="tipgrid"></div>');
  list.forEach(function(x){
    var tile = x.kind === "memo" ? memoTile(x.rec) : tipTile(x.rec);
    /* 칸을 길게 눌러 옮긴다(홈 화면의 아이콘처럼). 메모와 링크 · 사진 · 파일이 한 격자에 섞여 있으므로 순서도 함께 매긴다. */
    tile.dataset.key = x.kind === "memo" ? "notes" : "tips"; tile.dataset.id = x.rec.id;
    holdReorder(tile, function(){ return [].slice.call(grid.children); },
      function(tiles){ reordered(tiles, true); }, { can: mayEdit, skip: ".tip-pen" });
    grid.appendChild(tile);
  });
  root.appendChild(grid);
}
/* 메모 칸: 글의 모양 그대로 작게 비친다. 누르면 크게 본다. */
function memoTile(m){
  var tile = el('<button class="tip tip-memo" type="button" aria-label="메모"><div class="rich tip-memo-body">' + memoHtml(m) + '</div></button>');
  ripple(tile, function(){ openMemoView(m); });
  return tile;
}
function tipTile(t){
  if (t.type === "photo"){
    var ph = el('<button class="tip tip-photo" type="button" aria-label="사진' + (t.memo ? " · " + esc(t.memo) : "") + '">' +
      '<img alt="">' + (t.memo ? '<span class="tip-cap">' + esc(t.memo) + '</span>' : '') + '</button>');
    fillPhoto(ph.querySelector("img"), t.pid, ph, function(){ ph.classList.add("lost"); });
    ripple(ph, function(){ openTipPhoto(t); });
    return ph;
  }
  if (t.type === "file"){
    /* 칸 전체가 '열기'다 — 이 화면 안의 뷰어로. 이름을 고치거나 지우는 것은 모서리의 연필 */
    var ft = el('<div class="tip tip-link tip-file">' +
      '<button class="tip-go" type="button" aria-label="' + esc(t.title || "파일") + ' 열기"></button>' +
      '<span class="tip-ic">' + icon("file") + '</span>' +
      '<span class="tip-title">' + esc(t.title || "파일") + '</span>' +
      '<span class="tip-host">' + esc(fileMeta(t)) + '</span></div>');
    tap(ft.querySelector(".tip-go"), function(){ openFile(t); });
    var fpen = el('<button class="quietbtn ico tip-pen" type="button" aria-label="수정">' + icon("edit") + '</button>');
    ripple(fpen, function(){ openTipFile(t); });
    ft.appendChild(fpen);
    return ft;
  }
  var u = safeUrl(t.url);
  /* 칸 전체가 링크다. 연필은 그 위에 따로 얹는다(링크 안에 단추를 넣지 않는다). */
  var tile = el('<div class="tip tip-link">' +
    '<a class="tip-go" href="' + esc(u || "#") + '" target="_blank" rel="noopener" aria-label="' + esc(t.title || "") + ' 열기"></a>' +
    '<span class="tip-ic">' + icon("link") + '</span>' +
    '<span class="tip-title">' + esc(t.title || (u ? hostOf(u) : "링크")) + '</span>' +
    '<span class="tip-host">' + esc(u ? hostOf(u) : "잘못된 주소") + '</span></div>');
  var pen = el('<button class="quietbtn ico tip-pen" type="button" aria-label="수정">' + icon("edit") + '</button>');
  ripple(pen, function(){ openTipLink(t); });
  tile.appendChild(pen);
  return tile;
}
function tipName(t){ return t.type === "photo" ? (t.memo || "사진") : t.type === "file" ? (t.title || "파일") : (t.title || "링크"); }
/* 지운 사진은 되돌릴 시간이 지나면 저장소에서도 치운다 */
function removeTip(t){
  var back = Plan.listRemove("tips", t.id), gone = true;
  if (t.type === "photo" && t.pid) setTimeout(function(){ if (gone) dropPhoto(t.pid); }, 6000);
  if (t.type === "file" && t.pid) setTimeout(function(){ if (gone) dropFile(t); }, 6000);
  repaint();
  return undoOf(back ? function(){ gone = false; back(); } : null);
}
function openTipAdd(){
  if (!mayEdit()) return;
  var sheet = sheetShell("추가");
  var body = sheet.querySelector(".sheet-body");
  sheet.querySelector(".sheet-foot").remove();
  var picker = el('<div class="attpick">' +
    '<button type="button" data-k="memo" aria-pressed="true">' + icon("note") + '메모</button>' +
    '<button type="button" data-k="link" aria-pressed="false">' + icon("link") + '링크</button>' +
    '<button type="button" data-k="photo" aria-pressed="false">' + icon("image") + '사진</button>' +
    '<button type="button" data-k="file" aria-pressed="false">' + icon("file") + '파일</button></div>');
  var form = el('<div></div>');
  body.appendChild(picker); body.appendChild(form);
  var kind = "memo";
  picker.querySelectorAll("button").forEach(function(b){
    ripple(b, function(){
      kind = b.getAttribute("data-k");
      picker.querySelectorAll("button").forEach(function(x){ x.setAttribute("aria-pressed", String(x.getAttribute("data-k") === kind)); });
      paint();
    });
  });
  function added(){
    sheet._clean();
    closeTop(sheet);
    repaint();
    toastDone("추가했습니다.");
  }
  function paint(){
    form.innerHTML = "";
    if (kind === "memo"){
      /* 메모는 모양이 있는 글 — 준비 탭에 있던 메모와 같은 편집기다 */
      var ed = richEditor({ label: "메모" });
      var m = el('<div><div class="fld"></div><button class="btn btn-primary body-go" type="button" style="width:100%">메모 추가</button></div>');
      m.firstChild.appendChild(ed.node);
      ripple(m.querySelector("button.btn"), editing(function(){
        var html = ed.html();
        if (!html) return flag(ed.field, "메모를 적어 주세요.");
        Plan.listAdd("notes", { text: html, rich: true });
        added();
      }));
      form.appendChild(m);
      setTimeout(function(){ if (ed.field.isConnected) ed.focus(); }, 80);
    } else if (kind === "link"){
      var g = el('<div><div class="fld"><label for="tp-u">링크</label><input id="tp-u" type="text" inputmode="url" autocomplete="off" placeholder="https://"></div>' +
        '<div class="fld"><label for="tp-t">제목 <span class="opt">선택</span></label><input id="tp-t" type="text" placeholder="예: 공항버스 타는 법"></div>' +
        '<button class="btn btn-primary body-go" type="button" style="width:100%">링크 추가</button></div>');
      ripple(g.querySelector("button"), editing(function(){
        var u = safeUrl(g.querySelector("#tp-u").value);
        if (!u) return flag(g.querySelector("#tp-u"), "링크를 확인해 주세요.");
        Plan.listAdd("tips", { type:"link", url: u, title: g.querySelector("#tp-t").value.trim() || hostOf(u) });
        added();
      }));
      form.appendChild(g);
      setTimeout(function(){ var i = g.querySelector("#tp-u"); if (i.isConnected) i.focus(); }, 80);
    } else if (kind === "file"){
      form.appendChild(filePick(sheet, function(meta){
        Plan.listAdd("tips", Object.assign({ type:"file" }, meta));
        added();
      }));
    } else {
      var h = el('<div><div class="fld"><label for="tp-m">메모 <span class="opt">선택</span></label>' +
        '<input id="tp-m" type="text" placeholder="예: 이 메뉴 꼭 먹기"></div>' +
        '<label class="btn btn-primary" style="width:100%">' + icon("image") + '사진 고르기' +
        '<input type="file" accept="image/*" hidden></label></div>');
      var file = h.querySelector('input[type="file"]');
      file.addEventListener("change", async function(){
        var f = file.files[0];
        if (!f || !mayEdit()) return;
        var label = h.querySelector("label.btn");
        label.textContent = "저장 중...";
        try{
          var pid = await storePhoto(f);
          Plan.listAdd("tips", { type:"photo", pid: pid, memo: h.querySelector("#tp-m").value.trim() });
          return added();
        }catch(e){ toast("사진을 저장하지 못했습니다."); }
        label.innerHTML = icon("image") + "사진 고르기";
        label.appendChild(file);
        file.value = "";
      });
      form.appendChild(h);
    }
  }
  paint();
  showOverlay(sheet);
}
/* 사진 하나를 크게: 누구나 볼 수 있고, 메모를 달거나 지우는 것은 누르는 순간에 묻는다 */
function openTipPhoto(t){
  var sheet = sheetShell("사진");
  var body = sheet.querySelector(".sheet-body");
  var view = el('<div class="tipview"><img alt="">' + (t.memo ? '<p class="tipview-memo">' + esc(t.memo) + '</p>' : '') + '</div>');
  fillPhoto(view.querySelector("img"), t.pid, null, function(){ toast("사진을 불러오지 못했습니다."); });
  body.appendChild(view);
  var foot = sheet.querySelector(".sheet-foot");
  var del = el('<button class="btn btn-danger" type="button">삭제</button>');
  ripple(del, editing(function(){ askThenDelete(tipName(t), function(){ return removeTip(t); }); }));
  foot.appendChild(del);
  var memo = el('<button class="btn btn-primary" type="button">' + (t.memo ? "메모 수정" : "메모 추가") + '</button>');
  ripple(memo, function(){
    openTextDialog({ title: "사진 메모", value: t.memo || "", placeholder: "예: 이 메뉴 꼭 먹기", multiline: true, optional: true },
      function(v){ var undo = undoEdit(Plan.listEdit("tips", t.id, { memo: v })); repaint(); return undo; });
  });
  foot.appendChild(memo);
  showOverlay(sheet);
}
/* 파일의 이름을 고치거나 지운다 (여는 것은 칸을 누르면 된다) */
function openTipFile(t){
  openFormSheet({ title: "파일 수정", fields: [
      { key:"title", label:"이름", required:true }
    ] }, t,
    function(v){
      var undo = undoEdit(Plan.listEdit("tips", t.id, { title: (v.title || "").trim() || t.title }));
      repaint();
      return undo;
    },
    function(){ return removeTip(t); });
}
function openTipLink(t){
  openFormSheet({ title: "링크 수정", fields: [
      { key:"title", label:"제목", placeholder:"예: 공항버스 타는 법" },
      { key:"url", label:"링크", placeholder:"https://", required:true, url:true }
    ] }, t,
    function(v){
      var undo = undoEdit(Plan.listEdit("tips", t.id, { title: (v.title || "").trim() || hostOf(v.url), url: v.url }));
      repaint();
      return undo;
    },
    function(){ return removeTip(t); });
}

/* ---------- tab: info ---------- */
function renderInfo(root){
  root.appendChild(sectionCard({
    title: "항공", key: "flights", ic: "plane", tone: "air", attach: true,
    empty: "아직 항공편이 없습니다.",
    /* 항공편은 일정의 '이동 · 항공기'다. 여기서 더해도 일정에 적힌다. */
    mirror: function(){
      return trip().items.filter(isFlight)
        .sort(function(a, b){ return a.dayDate.localeCompare(b.dayDate) || (mins(a.s) || 0) - (mins(b.s) || 0); });
    },
    mirrorRow: function(it){
      return '<span class="lbl mono">' + esc(fmtMD(it.dayDate)) + ' (' + dowOf(it.dayDate) + ')' +
        (it.s ? ' · ' + esc(spanOf(it)) : '') + '</span>' +
        '<b><span class="airline-name">' + esc(it.title) + '</span></b>' +
        (it.lines || []).map(function(l){ return '<small>' + esc(l) + '</small>'; }).join("");
    },
    addItem: { cat: "move", mode: "plane" },
    render: function(f){
      return '<span class="lbl mono">' + esc(f.label || "") + '</span>' +
        '<b><span class="airline-name">' + esc(f.airline || "") + '</span>' +
        (f.no ? '<span class="flightno">' + esc(f.no) + '</span>' : '') + '</b>' +
        (f.detail ? '<small>' + esc(f.detail) + '</small>' : '');
    },
    fields: [
      { key:"label", label:"구분", placeholder:"예: 가는 편 · 11.23 (월)" },
      { key:"airline", label:"항공사", required:true },
      { key:"no", label:"편명" },
      { key:"detail", label:"시간", placeholder:"예: 14:05 인천 — 19:35 로마" }
    ]
  }));

  root.appendChild(sectionCard({
    title: "숙소", key: "stays", ic: "bed", tone: "stay", attach: true,
    mirror: function(){ return itemsOfCat("stay"); },
    mirrorRow: function(it){
      return '<span class="lbl mono">' + esc(fmtMD(it.dayDate)) + ' (' + dowOf(it.dayDate) + ')' +
        (it.s ? ' · ' + esc(it.s) : '') + '</span><b>' + esc(it.title) + '</b>' +
        '<small>' + (STAY_KIND_LABEL[it.mode] ? esc(STAY_KIND_LABEL[it.mode]) + ' · ' : '') + '일정에서 추가</small>';
    },
    empty: "아직 숙소가 없습니다.",
    editor: openStayEditor,
    render: function(h){
      /* 같은 이름의 호텔은 어느 나라에나 있다. 지역을 적어뒀으면 같이 찾는다. */
      var where = h.area ? h.name + " " + h.area.replace(/\s*·\s*/g, " ") : h.name;
      var notes = String(h.memo || "").split("\n").map(function(x){ return x.trim(); }).filter(Boolean);
      /* 직접 적은 지도 링크가 있으면 그 주소로, 없으면 이름으로 찾는다 */
      var link = h.mapUrl && safeUrl(h.mapUrl) ? linkHtml(h.name, safeUrl(h.mapUrl)) : placeHtml(h.name, where, !!h.area);
      return (h.area ? '<span class="lbl mono">' + esc(h.area) + '</span>' : '') +
        '<b>' + link + '</b>' +
        (h.room ? '<span class="roomtag">' + esc(h.room) + '</span>' : '') +
        /* 예약 플랫폼은 기간 줄 끝에 조용히 붙는다(기간이 없으면 그 자리에 혼자) */
        (h.period || h.platform ? '<small>' + esc(h.period || "") +
          (h.platform ? (h.period ? '<span class="via-sep"> · </span>' : '') + '<span class="via">' + esc(h.platform) + '</span>' : '') + '</small>' : '') +
        (h.inAt || h.outAt ? '<small>' + (h.inAt ? '체크인 ' + esc(h.inAt) : '') + (h.inAt && h.outAt ? ' · ' : '') +
          (h.outAt ? '체크아웃 ' + esc(h.outAt) : '') + '</small>' : '') +
        notes.map(function(x){ return '<small>' + esc(x) + '</small>'; }).join("");
    },
    /* 시설은 줄 폭 전체로, 한 줄에 */
    below: function(h){
      var perks = (h.perks || []).slice().sort(function(a, c){ return AMENITIES.indexOf(a) - AMENITIES.indexOf(c); });
      return perks.length ? '<div class="perks">' + perks.map(function(x){
        return '<span class="perk">' + esc(x) + '</span>'; }).join("") + '</div>' : "";
    },
    fields: []
  }));

  root.appendChild(packCard());
  root.appendChild(dangerCard());
}

/* One card shape for every editable list in 정보. */
function sectionCard(o){
  var list = ordered(trip()[o.key]);
  var mirrored = o.mirror ? o.mirror() : [];
  var count = list.length + mirrored.length;
  var card = el('<div class="card t-' + (o.tone || "link") + '"></div>');
  var head = el('<div class="card-head">' +
    '<span class="card-ic">' + icon(o.ic) + '</span>' +
    '<h3>' + esc(o.title) + (count ? '<span class="card-n">' + count + '</span>' : '') + '</h3></div>');
  var add = el('<button class="quietbtn" type="button">' + icon("plus") + '추가</button>');
  ripple(add, function(){
    if (o.editor){ o.editor(null); return; }
    if (o.addItem){ openItemEditor(null, trip().start, o.addItem); return; }
    openFormSheet({ title: o.title + " 추가", fields: o.fields }, null, function(v){
      Plan.listAdd(o.key, v); repaint();
    });
  });
  head.appendChild(add);
  card.appendChild(head);

  if (!count){
    card.appendChild(el('<p class="card-empty">' + esc(o.empty) + '</p>'));
    return card;
  }

  list.forEach(function(rec){
    var row = el('<div class="rowline"></div>');
    var inner = '<span class="rowbody">' + o.render(rec) + '</span>' + icon("edit", "rowpen");
    if (o.linkMode){
      var u = safeUrl(rec.url);
      var a = el('<a class="rowbtn" href="' + esc(u || "#") + '" target="_blank" rel="noopener">' +
        icon("link") + '<span class="rowbody">' + o.render(rec) + '</span></a>');
      row.appendChild(a);
      var pen = el('<button class="quietbtn" type="button" aria-label="수정">' + icon("edit") + '</button>');
      ripple(pen, function(){ editRec(o, rec); });
      row.appendChild(pen);
    } else if (o.attach){
      attachRow(card, row, icon(o.ic) + '<span class="rowbody">' + o.render(rec) + '</span>',
        { id: rec.id, title: (o.fields[0] ? rec[o.fields[0].key] : rec.name) || o.title }, function(){ editRec(o, rec); },
        o.below ? o.below(rec) : "");
      return;
    } else {
      var btn = el('<button class="rowbtn" type="button">' +
        (o.simple ? "" : icon(o.ic)) + inner + '</button>');
      ripple(btn, function(){ editRec(o, rec); });
      row.appendChild(btn);
    }
    card.appendChild(row);
  });
  mirrored.forEach(function(it){
    attachRow(card, el('<div class="rowline"></div>'),
      icon(o.ic) + '<span class="rowbody">' + o.mirrorRow(it) + '</span>', it,
      function(){ openItemEditor(it, null); });
  });

  return card;
}
/* 숙소 입력 폼: 이름 · 타입(룸) · 지역 · 체크인/체크아웃(날짜와 예상 시간) · 시설(버튼) · 메모 · 지도 링크.
   정보 탭의 숙소와 일정 탭에서 분류 '숙소'를 고를 때가 **같은 폼**이다 — 같은 것을 두 군데 적지 않는다.
   box에 폼을 채우고, 저장할 값을 읽는 collect()를 돌려준다(비었거나 틀린 칸은 flag하고 null). */
function buildStayFields(sheet, box, st, fromDate){
  var t = trip();
  var now = st ? stayDates(st, t) : null;
  var from = now ? now.a : fromDate;
  var to = now ? now.b : "";

  box.appendChild(el('<div class="fld"><label for="s-name">이름</label>' +
    '<input id="s-name" type="text" placeholder="예: 알펜리조트" value="' + esc(st ? st.name : "") + '"></div>'));
  box.appendChild(el('<div class="fld"><label for="s-room">타입 <span class="opt">선택</span></label>' +
    '<input id="s-room" type="text" placeholder="예: 스탠다드 트윈룸" value="' + esc(st ? st.room : "") + '"></div>'));
  box.appendChild(el('<div class="fld"><label for="s-area">지역 <span class="opt">선택</span></label>' +
    '<input id="s-area" type="text" placeholder="예: 스위스 · 체르마트" value="' + esc(st ? st.area : "") + '"></div>'));
  var dr = el('<div class="fld"><div class="fld-row"></div></div>');
  var row = dr.querySelector(".fld-row");
  row.appendChild(pickerField({ type:"date", id:"s-in", label:"체크인", value: from, col:true }));
  row.appendChild(pickerField({ type:"date", id:"s-out", label:"체크아웃", value: to, col:true }));
  box.appendChild(dr);
  var inEl = dr.querySelector("#s-in"), outEl = dr.querySelector("#s-out");
  /* 체크아웃은 체크인보다 이를 수 없다 — 체크인을 고르면 하루 뒤로 따라온다 */
  inEl.addEventListener("change", function(){
    outEl.min = inEl.value;
    if (inEl.value && (!outEl.value || outEl.value <= inEl.value)){
      var d = new Date(inEl.value + "T00:00:00"); d.setDate(d.getDate() + 1);
      outEl.value = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
      outEl.dispatchEvent(new Event("change", { bubbles: true }));
    }
  });
  outEl.min = inEl.value;
  /* 예상 시간은 일정 탭의 그 시각에 선다. 비워도 된다 — 그러면 그날 맨 앞에 시간 미정으로 선다. */
  var tr = el('<div class="fld"><div class="fld-row"></div></div>');
  var trow = tr.querySelector(".fld-row");
  trow.appendChild(pickerField({ type:"time", id:"s-in-t", label:"체크인 예상 시간", value: st ? st.inAt : "", col:true }));
  trow.appendChild(pickerField({ type:"time", id:"s-out-t", label:"체크아웃 예상 시간", value: st ? st.outAt : "", col:true }));
  box.appendChild(tr);

  /* 예약 플랫폼 — 시설 바로 위. 하나만 고르고, 고른 것을 다시 누르면 풀린다. 목록에 없는 곳은 '기타'를 고르고 적는다.
     일정 탭에는 보이지 않는다(준비 탭의 숙소 줄에만). */
  var had = st && st.platform ? st.platform : "";
  var platform = had && PLATFORMS.indexOf(had) < 0 ? "기타" : had;
  var platFld = el('<div class="fld"><label>예약 플랫폼 <span class="opt">선택</span></label>' +
    '<div class="pickrow fit scroll" id="s-plat"></div>' +
    '<input id="s-plat-etc" type="text" class="plat-etc" placeholder="예: 마이리얼트립" value="' + esc(platform === "기타" ? had : "") + '"' +
    (platform === "기타" ? "" : " hidden") + '></div>');
  box.appendChild(platFld);
  var platRow = platFld.querySelector("#s-plat"), platEtc = platFld.querySelector("#s-plat-etc");
  PLATFORMS.concat(["기타"]).forEach(function(name){
    var b = el('<button class="pick" type="button" aria-pressed="' + (platform === name) + '">' + esc(name) + '</button>');
    ripple(b, function(){
      platform = platform === name ? "" : name;
      platRow.querySelectorAll(".pick").forEach(function(x){ x.setAttribute("aria-pressed", String(x.textContent === platform)); });
      platEtc.hidden = platform !== "기타";
      if (platform === "기타") setTimeout(function(){ platEtc.focus(); }, 30);
      if (platform && b.scrollIntoView) b.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
      platRow.dispatchEvent(new Event("change", { bubbles: true }));
    });
    platRow.appendChild(b);
  });
  rollEdges(platRow);
  requestAnimationFrame(function(){
    var on = platRow.querySelector('.pick[aria-pressed="true"]');
    if (on && platRow.scrollWidth > platRow.clientWidth) platRow.scrollLeft = on.offsetLeft - (platRow.clientWidth - on.offsetWidth) / 2;
  });

  /* 시설은 메모와 따로다 — 눌러서 켜고 끈다. 한 줄로 구르고, 더 있는 쪽 가장자리는 옅어진다. */
  var perksFld = el('<div class="fld"><label>시설 <span class="opt">선택</span></label><div class="pickrow fit scroll" id="s-perks"></div></div>');
  box.appendChild(perksFld);
  var perks = perksFld.querySelector("#s-perks");
  var on = (st && st.perks ? st.perks : []).slice();
  AMENITIES.forEach(function(name){
    var b = el('<button class="pick" type="button" aria-pressed="' + (on.indexOf(name) >= 0) + '">' + esc(name) + '</button>');
    ripple(b, function(){
      var i = on.indexOf(name);
      if (i >= 0) on.splice(i, 1); else on.push(name);
      b.setAttribute("aria-pressed", String(i < 0));
      perks.dispatchEvent(new Event("change", { bubbles: true }));
    });
    perks.appendChild(b);
  });
  rollEdges(perks);
  box.appendChild(el('<div class="fld"><label for="s-memo">메모 <span class="opt">선택</span></label>' +
    '<textarea id="s-memo" rows="1" placeholder="한 줄에 하나씩 적어 주세요.">' + esc(st ? st.memo : "") + '</textarea></div>'));
  var memo = box.querySelector("#s-memo");
  /* 이름으로 찾아지지 않는 숙소만 직접 주소를 적는다 */
  box.appendChild(el('<div class="fld"><label for="s-map">구글 지도 링크 <span class="opt">선택</span></label>' +
    '<input id="s-map" type="url" inputmode="url" autocomplete="off" placeholder="장소 이름으로 찾아지지 않을 때만 적어 주세요." value="' +
    esc(st && st.mapUrl ? st.mapUrl : "") + '"></div>'));
  function lines(){ return memo.value.split("\n").map(function(x){ return x.trim(); }).filter(Boolean); }

  return {
    focus: function(){ sheet.querySelector("#s-name").focus(); },
    collect: function(){
      var nameEl = sheet.querySelector("#s-name");
      var name = nameEl.value.trim();
      if (!name) return flag(nameEl, "이름을 적어 주세요."), null;
      if (!inEl.value) return flag(inEl, "날짜를 골라 주세요."), null;
      if (!outEl.value) return flag(outEl, "날짜를 골라 주세요."), null;
      if (outEl.value <= inEl.value) return flag(outEl, "체크아웃이 체크인보다 늦어야 합니다."), null;
      var mapEl = sheet.querySelector("#s-map"), mapRaw = mapEl.value.trim(), mapLink = "";
      if (mapRaw){
        mapLink = safeUrl(mapRaw) || "";
        if (!mapLink) return flag(mapEl, "링크를 확인해 주세요."), null;
      }
      return {
        name: name, area: sheet.querySelector("#s-area").value.trim(),
        room: sheet.querySelector("#s-room").value.trim(),
        period: periodText(inEl.value, outEl.value),
        inAt: sheet.querySelector("#s-in-t").value || "", outAt: sheet.querySelector("#s-out-t").value || "",
        perks: AMENITIES.filter(function(x){ return on.indexOf(x) >= 0; }),
        /* 고른 적이 없으면 아예 보내지 않는다 — 비워 둔 숙소는 예약 플랫폼 칸이 없는 표에도 그대로 저장된다 */
        platform: (platform === "기타" ? platEtc.value.trim() : platform) || (had ? "" : undefined),
        memo: lines().join("\n"),
        mapUrl: mapLink
      };
    },
    checkIn: function(){ return inEl.value; }
  };
}

function openStayEditor(st){
  if (!mayEdit()) return;
  var t = trip(), adding = !st;
  var sheet = sheetShell(adding ? "숙소 추가" : "숙소 수정");
  var body = sheet.querySelector(".sheet-body");
  /* 새 숙소는 앞 숙소가 끝나는 날에서 시작한다 */
  var last = ordered(t.stays).map(function(x){ return stayDates(x, t); }).filter(Boolean)
    .map(function(r){ return r.b; }).sort().pop();
  var form = buildStayFields(sheet, body, st, (adding && last) || t.start);

  var foot = sheet.querySelector(".sheet-foot");
  if (st){
    var del = el('<button class="btn btn-danger" type="button">삭제</button>');
    ripple(del, function(){
      askThenDelete(st.name, function(){
        var undo = undoOf(Plan.listRemove("stays", st.id));
        repaint();
        return undo;
      });
    });
    foot.appendChild(del);
  }
  var save = el('<button class="btn btn-primary" type="button">저장</button>');
  ripple(save, function(){
    var rec = form.collect();
    if (!rec) return;
    closeOverlay();
    if (adding){ Plan.listAdd("stays", rec); savedToast(false); repaint(); return; }
    var undo = undoEdit(Plan.listEdit("stays", st.id, rec));
    savedToast(true, undo);
    repaint();
  });
  foot.appendChild(save);
  showOverlay(sheet);
  if (adding) setTimeout(form.focus, 60);
}

/* 첨부를 받는 줄(항공 · 숙소 · 예약): 줄을 누르면 수정, 끝에 첨부와 연필.
   붙은 것은 그 줄 바로 아래에 보인다. */
function attachRow(card, row, inner, target, edit, below){
  /* 안에 지도 링크가 있으므로 button이 아니라 div다 — 링크를 button 안에 두면 어떤 브라우저는 링크가 안 열린다 */
  var btn = el('<div class="rowbtn" role="button" tabindex="0">' + inner + '</div>');
  ripple(btn, edit);
  btn.addEventListener("keydown", function(e){
    if ((e.key === "Enter" || e.key === " ") && e.target === btn){ e.preventDefault(); btn.click(); }
  });
  row.appendChild(btn);
  var acts = el('<span class="tl-actions"></span>');
  acts.appendChild(clipBtn(target));
  acts.appendChild(penBtn(edit));
  row.appendChild(acts);
  card.appendChild(row);
  if (below) card.appendChild(el('<div class="rowbelow">' + below + '</div>'));
  var atts = Plan.attachOf(target.id);
  if (atts.length){
    var under = el('<div class="rowatt"></div>');
    under.appendChild(attachStrip(target.id, atts));
    card.appendChild(under);
  }
}
function editRec(o, rec){
  if (o.editor) return o.editor(rec);
  openFormSheet({ title: o.title + " 수정", fields: o.fields }, rec,
    function(v){ var undo = undoEdit(Plan.listEdit(o.key, rec.id, v)); repaint(); return undo; },
    function(){
      var undo = undoOf(Plan.listRemove(o.key, rec.id));
      repaint();
      return undo;
    });
}

/* ---------- 메모 ----------
   메모는 모양이 있는 글이다(굵게 · 밑줄 · 취소선 · 체크 줄 · 크기 · 색 — `src/ui/rich.js`). 저장하는 것은 걸러 낸 HTML이고
   (`rich: true`), 그 전에 적은 맨글자 메모는 줄마다 한 줄로 읽는다 — 줄을 바꿔 적은 것이 한 줄로 붙어 보이지 않게. */
function memoHtml(n){ return n.rich ? safeRich(n.text) : richFromText(n.text); }
/* 메모 하나를 크게 본다: 보는 것은 누구나. 체크 상자는 그 자리에서 켜고 끄고(누르는 순간에 묻는다),
   고치는 것은 아래의 '수정'이 편집기를 연다. */
function openMemoView(n){
  var sheet = sheetShell("메모");
  var body = sheet.querySelector(".sheet-body");
  var box = el('<div class="rich memo memoview">' + memoHtml(n) + '</div>');
  box.addEventListener("click", function(e){
    var line = e.target.closest ? e.target.closest(".mk") : null;
    if (!line || !box.contains(line) || e.clientX - line.getBoundingClientRect().left > 30) return;
    if (!mayEdit()) return;
    line.setAttribute("data-on", line.getAttribute("data-on") === "1" ? "0" : "1");
    Plan.listEdit("notes", n.id, { text: cleanRich(box), rich: true });
    repaint();
  });
  body.appendChild(box);
  var foot = sheet.querySelector(".sheet-foot");
  var del = el('<button class="btn btn-danger" type="button">삭제</button>');
  ripple(del, editing(function(){
    askThenDelete(richText(memoHtml(n)).split("\n")[0].slice(0, 24), function(){
      var undo = undoOf(Plan.listRemove("notes", n.id));
      repaint();
      return undo;
    });
  }));
  foot.appendChild(del);
  var edit = el('<button class="btn btn-primary" type="button">수정</button>');
  /* 방금 켜고 끈 체크까지 그대로 들고 편집기로 간다 */
  ripple(edit, function(){ openMemoEditor({ id: n.id, text: cleanRich(box), rich: true }); });
  foot.appendChild(edit);
  showOverlay(sheet);
}
function openMemoEditor(n){
  if (!mayEdit()) return;
  var sheet = sheetShell(n ? "메모 수정" : "메모 추가");
  var body = sheet.querySelector(".sheet-body");
  var was = n ? memoHtml(n) : "";
  var ed = richEditor({ html: was, label: "메모" });
  body.appendChild(el('<div class="fld"></div>')).appendChild(ed.node);

  var foot = sheet.querySelector(".sheet-foot");
  if (n){
    var del = el('<button class="btn btn-danger" type="button">삭제</button>');
    ripple(del, function(){
      askThenDelete(richText(was).split("\n")[0].slice(0, 24), function(){
        var undo = undoOf(Plan.listRemove("notes", n.id));
        repaint();
        return undo;
      });
    });
    foot.appendChild(del);
  }
  var save = el('<button class="btn btn-primary" type="button">저장</button>');
  ripple(save, function(){
    var html = ed.html();
    if (!html) return flag(ed.field, "메모를 적어 주세요.");
    closeOverlay();
    if (!n){ Plan.listAdd("notes", { text: html, rich: true }); savedToast(false); repaint(); return; }
    /* 바뀐 것이 없으면 쓰지도 말하지도 않는다 (예전 맨글자 메모를 열었다 그냥 닫은 것도 그렇다) */
    if (html === was) return;
    var undo = undoEdit(Plan.listEdit("notes", n.id, { text: html, rich: true }));
    savedToast(true, undo);
    repaint();
  });
  foot.appendChild(save);
  showOverlay(sheet);
  if (!n) setTimeout(ed.focus, 80);
}

/* ---------- tab: 착장 ----------
   가져갈 옷을 등록해 두고(`clothes`), 날마다 상황별 착장(`outfits` — 관광 · 수영 · 저녁 …)을 그 옷들로 맞춘다.
   · 착장은 칸이 정해져 있지 않다 — '+ 아우터' · '+ 상의'처럼 그날 입을 것만 더하고, 더하는 순간 그 종류의 옷을 고르는 창이 뜬다.
     같은 종류를 여럿 더할 수도 있다(액세서리 둘). 착장 안에서는 종류의 차례(아우터 → 상의 → … → 액세서리)로 선다.
   · 고르는 창에는 그 종류의 가져갈 옷이 사진(없으면 이모티콘)으로 놓이고, 없으면 그 자리에서 새로 등록해 바로 고른다.
   · 가져갈 옷 카드는 종류별로 모아 보이고, 옷마다 몇 번 입는지(착장 수)를 적는다 — 한 번도 안 입는 옷은 빼고 가도 된다.
   · 옷을 지워도 착장은 그대로 두고 그 칸만 비어 보인다(되돌리면 다시 채워진다). */
/* 받침이 있으면 '이', 없으면 '가' — "아직 아우터가 없습니다." · "아직 수영복이 없습니다." */
function withIga(w){
  var c = String(w).charCodeAt(String(w).length - 1) - 0xAC00;
  return w + (c >= 0 && c < 11172 && c % 28 ? "이" : "가");
}
function clothesOf(){ return ordered(trip().clothes || []); }
function clothById(id){ return (trip().clothes || []).filter(function(c){ return c.id === id; })[0] || null; }
function wearCount(id){
  var n = 0;
  (trip().outfits || []).forEach(function(o){ (o.slots || []).forEach(function(sl){ if (sl.cloth === id) n++; }); });
  return n;
}
/* 옷의 그림 — 소분류가 있으면 소분류의 것(모자, 수영복 상의 = 래시가드), 없으면 종류의 것. 모두 같은 체로 그린 선 아이콘(ICONS의 w-*). */
function lookOf(kind, part){ return clothPart(kind, part) || CLOTH_OF[kind] || CLOTH_OF.etc; }
function lookHtml(lk){ return lk.ico ? icon(lk.ico, "cface-ico").replace("<svg ", '<svg data-ico="' + lk.ico + '" ') : esc(lk.emo || ""); }
/* 종류의 색 — 종류마다 하나(.k-outer …, core.css). 옷 얼굴 · 종류 글자 · ＋단추 · 무리 머리가 같은 색을 쓴다. */
function kindCls(kind){ return "k-" + (CLOTH_OF[kind] ? kind : "etc"); }
/* 종류 이름 — 소분류가 있으면 '수영복 · 상의' */
function kindText(kind, part){
  var p = clothPart(kind, part);
  return (CLOTH_OF[kind] || CLOTH_OF.etc).label + (p ? " · " + p.label : "");
}
/* 옷의 얼굴: 사진이 있으면 사진, 없으면 소분류 · 종류의 그림 */
function clothFace(c, kind, cls){
  var lk = c ? lookOf(c.kind, c.part) : lookOf(kind);
  var box = el('<span class="cface ' + kindCls(c ? c.kind : kind) + ' ' + (cls || "") + '"><span class="cface-emo" aria-hidden="true">' + lookHtml(lk) + '</span></span>');
  if (c && c.pid){
    var img = el('<img alt="" role="img" aria-label="' + esc(c.name) + '">');
    box.appendChild(img);
    box.classList.add("has-photo");
    fillPhoto(img, c.pid, box, function(){ box.classList.remove("has-photo"); img.remove(); });
  }
  return box;
}
function partRank(c){ var p = c && clothPart(c.kind, c.part); return p ? p.i : 0; }
function sortSlots(slots){
  return slots.map(function(sl, i){ return { sl: sl, i: i, c: sl.cloth ? clothById(sl.cloth) : null }; }).sort(function(a, b){
    return ((CLOTH_OF[a.sl.kind] || CLOTH_OF.etc).i - (CLOTH_OF[b.sl.kind] || CLOTH_OF.etc).i) || (partRank(a.c) - partRank(b.c)) || (a.i - b.i);
  });
}
function renderWear(root, days){
  root.appendChild(dayRow(days));
  var day = days[state.day];
  var outs = ordered(trip().outfits || []).filter(function(o){ return o.dayDate === day.date; });
  var stat = el('<div class="day-stat"><span class="mono">' + (outs.length ? "착장 " + outs.length : "") + '</span></div>');
  stat.appendChild(quickAdd(function(){ openOutfitDialog(null, day.date); }));
  root.appendChild(stat);
  if (!outs.length) root.appendChild(el('<div class="card dashed"><p class="card-kind">아직 착장이 없습니다.</p></div>'));
  /* 착장은 길게 눌러 그날 안에서 순서를 바꾼다(카드 전체가 손잡이 — 칸 줄 · 단추는 짧게 누르는 곳 그대로) */
  outs.forEach(function(o){
    var card = outfitCard(o);
    card.dataset.key = "outfits"; card.dataset.id = o.id;
    holdReorder(card, function(){ return [].slice.call(root.querySelectorAll(".card.outfit[data-id]")); },
      function(nodes){ reordered(nodes, false); }, { can: mayEdit, axis: "y", skip: ".wear-add, .wear-out, .wear-done, .card-head .quietbtn" });
    root.appendChild(card);
  });
  var add = el('<button class="addcard" type="button">' + icon("plus") + '착장 추가</button>');
  ripple(add, function(){ openOutfitDialog(null, day.date); });
  root.appendChild(add);
  root.appendChild(wardrobeCard());
}
/* 착장 카드. 확정하면(done) 칸을 더하는 줄 · 빼기 · 바꾸기가 걷히고 고른 옷만 단정하게 남는다 — 확정 단추를 다시 누르면 풀린다. */
function outfitCard(o){
  var slots = o.slots || [], done = !!o.done && slots.length > 0;
  var card = el('<div class="card t-wear outfit' + (done ? " done" : "") + '" data-focus="' + esc(o.id) + '"></div>');
  var head = el('<div class="card-head">' +
    '<h3 class="outfit-name">' + esc(o.label || "착장") + (slots.length ? '<span class="card-n">' + slots.length + '</span>' : '') + '</h3></div>');
  if (slots.length){
    var lock = el('<button type="button" class="wear-done" aria-pressed="' + done + '">' + icon("check") + '<span>확정</span></button>');
    ripple(lock, editing(function(){
      /* 확정은 다시 누르면 풀리는 단추라 되돌리기를 내밀지 않는다 — 됐다는 말만 */
      Plan.listEdit("outfits", o.id, { done: done ? null : true });
      repaint();
      toastDone(done ? "확정을 풀었습니다." : "확정했습니다.");
    }));
    head.appendChild(lock);
  }
  head.appendChild(penBtn(editing(function(){ openOutfitDialog(o); })));
  card.appendChild(head);
  var list = el('<div class="wear-slots"></div>');
  sortSlots(slots).forEach(function(x){
    var sl = x.sl, c = x.c, k = CLOTH_OF[sl.kind] || CLOTH_OF.etc;
    var kt = c && c.kind === sl.kind ? kindText(c.kind, c.part) : k.label;
    var row = el('<div class="wear-slot ' + kindCls(c && c.kind === sl.kind ? c.kind : sl.kind) + '"></div>');
    /* 확정된 착장의 칸은 누르는 곳이 아니다 — 보기만. 그래도 같은 단추로 그린다(div로 바꾸면 글자 간격이 달라져 글씨가 살짝 움직였다). */
    var pick = el('<button type="button" class="wear-pick"' + (done ? ' tabindex="-1" aria-disabled="true"' : '') +
      ' aria-label="' + esc(kt) + (c ? " · " + esc(c.name) : " 고르기") + '"></button>');
    pick.appendChild(clothFace(c, sl.kind, "sm"));
    pick.appendChild(el('<span class="wear-txt"><small>' + esc(kt) + '</small>' +
      (c ? '<b>' + esc(c.name) + (c.qty > 1 ? ' <i class="wear-q">×' + c.qty + '</i>' : '') + '</b>' : '<b class="wear-none">' + (sl.cloth ? "지운 옷" : "옷 고르기") + '</b>') + '</span>'));
    row.appendChild(pick);
    if (!done){
      ripple(pick, editing(function(){
        openClothPicker(sl.kind, c ? c.id : null, function(id){
          var next = slots.slice(); next[x.i] = { kind: next[x.i].kind, cloth: id };
          var undo = undoEdit(Plan.listEdit("outfits", o.id, { slots: next })); repaint();
          if (undo && c) toastUndo("바꿨습니다.", undo, "edit");
        });
      }));
      var out = el('<button type="button" class="quietbtn ico wear-out" aria-label="' + esc(k.label) + ' 빼기">' + icon("x") + '</button>');
      ripple(out, editing(function(){
        var undo = undoEdit(Plan.listEdit("outfits", o.id, { slots: slots.filter(function(_, i){ return i !== x.i; }) }));
        repaint();
        if (undo) toastUndo("뺐습니다.", undo, "edit");
      }));
      row.appendChild(out);
    } else {
      /* ×만 사라진다 — 자리는 그대로 두어 이름이 넓어지거나(말줄임이 바뀌거나) 줄 높이가 달라지지 않게 */
      row.appendChild(el('<span class="quietbtn ico wear-out gone" aria-hidden="true">' + icon("x") + '</span>'));
    }
    list.appendChild(row);
  });
  if (slots.length) card.appendChild(list);
  /* 입을 것 더하기 — 종류를 누르면 바로 그 종류의 옷을 고른다. 고르면 칸이 생긴다(고르지 않고 닫으면 아무것도 생기지 않는다).
     확정된 착장에는 없다. */
  if (!done){
    var more = el('<div class="wear-add"><div class="wear-add-row" role="group" aria-label="입을 것 더하기"></div></div>');
    var rowEl = more.firstChild;
    CLOTH_KINDS.forEach(function(k){
      var b = el('<button type="button" class="wear-chip ' + kindCls(k.key) + '">' + icon("plus") + esc(k.label) + '</button>');
      ripple(b, editing(function(){
        openClothPicker(k.key, null, function(id){
          Plan.listEdit("outfits", o.id, { slots: (o.slots || []).concat([{ kind: k.key, cloth: id }]) });
          repaint();
        });
      }));
      rowEl.appendChild(b);
    });
    rollEdges(rowEl);
    card.appendChild(more);
  }
  return card;
}
/* 착장 만들기 · 이름 바꾸기 · 지우기. 이름은 상황이다 — 관광 · 수영 · 저녁 … 을 눌러 채우거나 직접 적는다. */
function openOutfitDialog(o, date){
  openTextDialog({ title: o ? "착장 이름" : "착장 추가", value: o ? o.label : "", placeholder: "예: 로마 시내", okLabel: o ? "저장" : "추가",
    what: o ? o.label : "" },
    function(v){
      if (!o){ Plan.listAdd("outfits", { dayDate: date, label: v, slots: [] }); repaint(); toastDone("추가했습니다."); return null; }
      var undo = undoEdit(Plan.listEdit("outfits", o.id, { label: v })); repaint(); return undo;
    },
    o ? function(){ var undo = undoOf(Plan.listRemove("outfits", o.id)); repaint(); return undo; } : null);
}
/* 옷 고르기: 그 종류의 가져갈 옷이 사진으로 놓인다. 위의 줄에서 종류를 바꿔 볼 수도 있다(상의 대신 이너 …).
   고르면 닫히며 onPick(옷 id). 없으면 그 자리에서 새 옷을 등록해 바로 고른다. */
function openClothPicker(kind, current, onPick){
  var shown = wearKind(kind);
  var sheet = sheetShell((CLOTH_OF[kind] || CLOTH_OF.etc).label + " 고르기");
  sheet.classList.add("t-wear");   /* 카드 밖에서도 착장의 색 — 옷 얼굴의 옅은 바탕이 거기서 나온다 */
  var body = sheet.querySelector(".sheet-body");
  sheet.querySelector(".sheet-foot").remove();
  var kinds = el('<div class="pickrow fit scroll wear-kinds"></div>');
  body.appendChild(kinds);
  var grid = el('<div class="cgrid"></div>');
  body.appendChild(grid);
  function paint(){
    grid.innerHTML = "";
    var list = clothesOf().filter(function(c){ return wearKind(c.kind) === shown; });
    if (!list.length) grid.appendChild(el('<p class="cgrid-empty">아직 ' + withIga((CLOTH_OF[shown] || CLOTH_OF.etc).label) + ' 없습니다.</p>'));
    list.forEach(function(c){
      var t = el('<button type="button" class="ctile' + (c.id === current ? " on" : "") + '" aria-pressed="' + (c.id === current) + '"></button>');
      t.appendChild(clothFace(c));
      tileName(t, c);
      ripple(t, function(){ closeTop(sheet); onPick(c.id); });
      grid.appendChild(t);
    });
    var nu = el('<button type="button" class="ctile ctile-new">' + '<span class="cface"><span class="cface-plus">' + icon("plus") + '</span></span><span class="ctile-name">새 옷 등록</span></button>');
    ripple(nu, function(){
      openClothEditor(null, { kind: shown, onSaved: function(id){ closeTop(sheet); onPick(id); } });
    });
    grid.appendChild(nu);
  }
  pickGroup(kinds, CLOTH_KINDS.map(function(k){ return { key: k.key, label: k.label }; }),
    function(){ return shown; }, function(k){ shown = k; paint(); });
  paint();
  showOverlay(sheet);
}
/* 옷 하나: 이름 · 종류 · 사진(선택) · 메모(선택). 새로 등록하거나 고친다. */
function openClothEditor(c, opt){
  opt = opt || {};
  if (!mayEdit()) return;
  var kind = c ? c.kind : (opt.kind || "top");
  var part = c ? (c.part || "") : "";
  var pid = c ? (c.pid || "") : "", pidWas = pid;
  var sheet = sheetShell(c ? "옷 수정" : "옷 등록");
  sheet.classList.add("t-wear");
  var body = sheet.querySelector(".sheet-body");
  body.appendChild(el('<div class="fld"><label for="cl-name">이름</label><input id="cl-name" type="text" placeholder="예: 스톤아일랜드 오버셔츠" value="' + esc(c ? c.name : "") + '"></div>'));
  var kf = el('<div class="fld"><label>종류</label><div class="pickrow fit scroll" id="cl-kind"></div></div>');
  body.appendChild(kf);
  pickGroup(kf.querySelector("#cl-kind"), CLOTH_KINDS.map(function(k){ return { key: k.key, label: k.label, html: '<span class="cl-part-emo ' + kindCls(k.key) + '" aria-hidden="true">' + lookHtml(k) + '</span>' + esc(k.label) }; }),
    function(){ return kind; }, function(k){ if (k !== kind) part = ""; kind = k; paintPart(); });
  /* 소분류 — 종류 바로 밑. 소분류가 있는 종류(액세서리 · 잠옷 · 수영복)에서만 선다. 고르지 않아도 되고, 다시 누르면 풀린다. */
  var partF = el('<div class="fld cl-partf"><label>소분류 <span class="opt">선택</span></label><div class="pickrow fit scroll" id="cl-part"></div></div>');
  body.appendChild(partF);
  function paintPart(){
    var parts = CLOTH_PARTS[kind] || [];
    partF.style.display = parts.length ? "" : "none";
    if (!parts.length) return;
    pickGroup(partF.querySelector("#cl-part"), parts.map(function(p){
        return { key: p.key, label: p.label, html: '<span class="cl-part-emo ' + kindCls(kind) + '" aria-hidden="true">' + lookHtml(p) + '</span>' + esc(p.label) }; }),
      function(){ return part; }, function(k){ part = part === k ? "" : k; });
  }
  paintPart();
  var pf = el('<div class="fld"><label>사진 <span class="opt">선택</span></label><div class="cl-photo"></div></div>');
  body.appendChild(pf);
  var pbox = pf.querySelector(".cl-photo");
  function paintPhoto(){
    pbox.innerHTML = "";
    if (pid){
      var face = clothFace({ name: "", kind: kind, pid: pid }, kind, "lg");
      pbox.appendChild(face);
      var rm = el('<button type="button" class="quietbtn">' + icon("x") + '사진 빼기</button>');
      ripple(rm, function(){ pid = ""; paintPhoto(); sheet.dispatchEvent(new Event("change")); });
      pbox.appendChild(rm);
    } else {
      var lab = el('<label class="btn cl-pick">' + icon("image") + '<span>사진 고르기</span><input type="file" accept="image/*" hidden></label>');
      var input = lab.querySelector("input");
      input.addEventListener("change", async function(){
        var f = input.files[0];
        if (!f) return;
        lab.querySelector("span").textContent = "저장 중...";
        try{ pid = await storePhoto(f); }catch(e){ toast("사진을 저장하지 못했습니다."); }
        paintPhoto();
      });
      pbox.appendChild(lab);
    }
  }
  paintPhoto();
  body.appendChild(el('<div class="fld"><label for="cl-memo">메모 <span class="opt">선택</span></label><input id="cl-memo" type="text" placeholder="예: 비 오는 날" value="' + esc(c && c.memo ? c.memo : "") + '"></div>'));
  /* 몇 개 가져가나 — 양말 7켤레처럼. 비우거나 1이면 하나(적지 않는다). − ＋로도, 숫자로도. */
  var qf = el('<div class="fld"><label for="cl-qty">개수 <span class="opt">선택</span></label><div class="qty">' +
    '<button type="button" class="qty-b" data-d="-1" aria-label="하나 빼기">' + icon("minus") + '</button>' +
    '<input id="cl-qty" type="text" inputmode="numeric" maxlength="2" placeholder="1" value="' + (c && c.qty > 1 ? c.qty : "") + '">' +
    '<button type="button" class="qty-b" data-d="1" aria-label="하나 더하기">' + icon("plus") + '</button></div></div>');
  body.appendChild(qf);
  var qIn = qf.querySelector("#cl-qty");
  function qVal(){ var n = parseInt(qIn.value, 10); return n > 0 ? Math.min(n, 99) : 1; }
  qIn.addEventListener("input", function(){ qIn.value = qIn.value.replace(/\D/g, "").slice(0, 2); });
  qf.querySelectorAll(".qty-b").forEach(function(b){
    ripple(b, function(){
      var n = Math.max(1, Math.min(99, qVal() + Number(b.dataset.d)));
      qIn.value = n > 1 ? String(n) : "";
      sheet.dispatchEvent(new Event("change"));
    });
  });
  var foot = sheet.querySelector(".sheet-foot");
  if (c){
    var del = el('<button class="btn btn-danger" type="button">삭제</button>');
    ripple(del, function(){
      var n = wearCount(c.id);
      openAskDialog({ title: "삭제하시겠습니까?", body: "'" + c.name + "'을(를) 삭제합니다." + (n ? " 착장 " + n + "곳에서 그 칸이 비어 보입니다." : "") }, function(){
        closeOverlay();
        var back = Plan.listRemove("clothes", c.id), gone = true;
        if (c.pid) setTimeout(function(){ if (gone) dropPhoto(c.pid); }, 6000);
        var undo = undoOf(back ? function(){ gone = false; back(); } : null);
        repaint();
        if (undo) toastUndo("삭제했습니다.", undo);
      });
    });
    foot.appendChild(del);
  }
  var save = el('<button class="btn btn-primary" type="button">' + (c ? "저장" : "등록") + '</button>');
  ripple(save, function(){
    var nameEl = sheet.querySelector("#cl-name"), name = nameEl.value.trim();
    if (!name) return flag(nameEl, "이름을 적어 주세요.");
    var rec = { name: name, kind: kind, part: (CLOTH_PARTS[kind] || []).some(function(p){ return p.key === part; }) ? part : null, pid: pid || null, memo: sheet.querySelector("#cl-memo").value.trim() || null, qty: qVal() > 1 ? qVal() : null };
    closeTop(sheet);
    if (!c){
      var made = Plan.listAdd("clothes", rec);
      repaint();
      toastDone("등록했습니다.");
      if (opt.onSaved) opt.onSaved(made.id);
      return;
    }
    if (pidWas && pidWas !== pid) setTimeout(function(){ dropPhoto(pidWas); }, 6000);
    var undo = undoEdit(Plan.listEdit("clothes", c.id, rec));
    savedToast(true, undo);
    repaint();
  });
  foot.appendChild(save);
  showOverlay(sheet);
  if (!c) setTimeout(function(){ var i = sheet.querySelector("#cl-name"); if (i && i.isConnected) i.focus(); }, 80);
}
/* 가져갈 옷: 종류별로 모아 사진 칸으로. 칸마다 몇 번 입는지(착장 수)를 적는다. 누르면 고친다. */
/* 칸의 이름 — 소분류가 있으면 그 위에 작게(사진이면 그림으로는 모자인지 알 수 없다) */
function tileName(t, c){
  var p = clothPart(c.kind, c.part);
  /* 여럿 가져가는 옷은 얼굴 왼쪽 아래에 ×7 */
  var face = t.querySelector(".cface");
  if (c.qty > 1 && face) face.appendChild(el('<span class="ctile-q" aria-label="' + c.qty + '개">×' + c.qty + '</span>'));
  if (p) t.appendChild(el('<span class="ctile-part">' + esc(p.label) + '</span>'));
  t.appendChild(el('<span class="ctile-name">' + esc(c.name) + '</span>'));
}
/* 챙긴 수/전체 — 다 챙기면 초록 */
function packedText(n, of){ return n + "/" + of; }
function wardrobeCard(){
  var list = clothesOf();
  var got = list.filter(function(c){ return c.on; }).length;
  var card = el('<div class="card t-wear wardrobe"></div>');
  var head = el('<div class="card-head"><span class="card-ic">' + icon("hanger") + '</span>' +
    '<h3>가져갈 옷' + (list.length ? '<span class="card-n wr-total' + (got === list.length ? ' all' : '') + '" aria-label="챙긴 옷 ' + got + ' / ' + list.length + '">' +
      packedText(got, list.length) + '</span>' : '') + '</h3></div>');
  /* 칸의 체크를 바꾸면 그 자리에서 수만 다시 센다 — 다시 그리지 않으니 체크가 그려지는 모습이 그대로 보인다 */
  function recount(){
    var all = card.querySelectorAll(".ctile-cell").length, on = card.querySelectorAll(".ctile-cell.packed").length;
    var tot = card.querySelector(".wr-total");
    if (tot){ tot.textContent = packedText(on, all); tot.classList.toggle("all", on === all); tot.setAttribute("aria-label", "챙긴 옷 " + on + " / " + all); }
    [].forEach.call(card.querySelectorAll(".cgrid"), function(g){
      var n = g._count; if (!n) return;
      var a = g.querySelectorAll(".ctile-cell").length, o = g.querySelectorAll(".ctile-cell.packed").length;
      n.textContent = packedText(o, a); n.classList.toggle("all", o === a);
    });
  }
  var add = el('<button class="quietbtn" type="button">' + icon("plus") + '추가</button>');
  ripple(add, function(){ openClothEditor(null); });
  head.appendChild(add);
  card.appendChild(head);
  if (!list.length){ card.appendChild(el('<p class="card-empty">아직 옷이 없습니다.</p>')); return card; }
  CLOTH_KINDS.forEach(function(k){
    var mine = list.filter(function(c){ return wearKind(c.kind) === k.key; });
    if (!mine.length) return;
    var kgot = mine.filter(function(c){ return c.on; }).length;
    var kh = el('<p class="wr-kind ' + kindCls(k.key) + '"><span aria-hidden="true">' + lookHtml(k) + '</span>' + esc(k.label) +
      '<span class="mono wr-n' + (kgot === mine.length ? ' all' : '') + '">' + packedText(kgot, mine.length) + '</span></p>');
    card.appendChild(kh);
    var grid = el('<div class="cgrid"></div>');
    grid._count = kh.querySelector(".wr-n");
    mine.forEach(function(c){
      var n = wearCount(c.id);
      /* 칸 전체가 챙김 단추다 — 누르면 챙기고, 다시 누르면 푼다. 고치는 것은 오른쪽 위의 연필(칸 단추 안에 넣지 않고 위에 얹는다).
         챙긴 칸은 얼굴이 물러나고 가운데에 초록 도장이 찍힌다. */
      var cell = el('<div class="ctile-cell' + (c.on ? ' packed' : '') + '"></div>');
      var t = el('<button type="button" class="ctile ctile-pack" aria-pressed="' + !!c.on + '" aria-label="' + esc(c.name) + ' 챙김' + (n ? " · 착장 " + n : " · 아직 안 입음") + '"></button>');
      t.appendChild(clothFace(c));
      tileName(t, c);
      var face = t.querySelector(".cface");
      face.appendChild(el('<span class="ctile-stamp" aria-hidden="true">' + icon("check") + '</span>'));
      face.appendChild(el('<span class="ctile-n' + (n ? '' : ' zero') + '">' + (n ? n + "회" : "0회") + '</span>'));
      ripple(t, editing(function(){
        var now = !cell.classList.contains("packed");
        Plan.listEdit("clothes", c.id, { on: now });
        cell.classList.toggle("packed", now);
        cell.classList.remove("just"); void cell.offsetWidth; if (now) cell.classList.add("just");
        t.setAttribute("aria-pressed", String(now));
        try{ if (now && navigator.vibrate) navigator.vibrate(8); }catch(e){}
        recount();
      }));
      var chk = el('<button class="quietbtn ico ctile-pen" type="button" aria-label="' + esc(c.name) + ' 수정">' + icon("edit") + '</button>');
      ripple(chk, function(){ openClothEditor(c); });
      cell.appendChild(t);
      cell.appendChild(chk);
      /* 길게 눌러 옮긴다 — 같은 종류 안에서(종류끼리는 섞지 않는다). 이 순서가 고르는 창의 순서다. 연필은 손잡이가 아니다. */
      cell.dataset.key = "clothes"; cell.dataset.id = c.id;
      holdReorder(cell, function(){ return [].slice.call(grid.children); }, function(tiles){ reordered(tiles, false); }, { can: mayEdit, skip: ".ctile-pen" });
      grid.appendChild(cell);
    });
    card.appendChild(grid);
  });
  return card;
}

/* ---------- 준비물: 묶음(폴더) ----------
   준비물은 묶음으로 나눠 둘 수 있다(예: 기내 — 마스크 · 목베개). 묶음은 목록 `packGroups`({name}), 준비물은 `grp`에 묶음 id를 든다.
   · 카드 머리: '묶음'(새 묶음) · '추가'(준비물 — 묶음이 있으면 어느 묶음에 넣을지 고른다).
   · 묶음 머리를 누르면 접히고 펴진다(이 기기가 기억한다). 머리의 ＋는 그 묶음에 바로 더하고, 연필은 이름 · 담을 준비물 · 삭제를 한 창에서.
   · 이미 있는 준비물은 묶음 창의 '담을 준비물'에서 골라 한 번에 넣는다. 준비물 하나의 수정 창에서도 묶음을 바꿀 수 있다.
   · 묶지 않은 준비물은 묶음들 아래에 '묶지 않은 준비물'로 모인다(묶음이 하나도 없으면 머리 없이 예전 그대로).
   · 묶음을 지우면 안의 준비물은 지우지 않고 묶음 밖으로 옮긴다(되돌리면 함께 돌아온다). */
var PACK_FOLD = "bemtrip.packfold.v1";
function packFolds(){
  var all = {};
  try{ all = JSON.parse(localStorage.getItem(PACK_FOLD) || "{}") || {}; }catch(e){ all = {}; }
  return { all: all, mine: all[trip().id] || (all[trip().id] = {}) };
}
function packGroupsOf(){ return ordered(trip().packGroups || []); }
function groupChoices(value, title){
  var gs = packGroupsOf();
  if (!gs.length) return null;
  return { title: title || "묶음", label: "묶음", scroll: true, value: value || "",
    options: [{ key: "", label: "묶지 않음" }].concat(gs.map(function(g){ return { key: g.id, label: g.name }; })) };
}
/* 되돌리는 함수 여럿을 하나로 — 거꾸로 차례대로 */
function undoAll(fns){
  fns = fns.filter(Boolean);
  return fns.length ? function(){ fns.slice().reverse().forEach(function(f){ f(); }); } : null;
}
function packRow(card, p){
  var row = checkRow(p.text, p.on,
    function(){ Plan.listEdit("packList", p.id, { on: !p.on }); repaint(); },
    function(){
      openTextDialog({ title:"준비물 수정", value:p.text, choices: groupChoices(p.grp, "묶음") },
        function(v, grp){
          var patch = { text: v };
          if (grp !== undefined) patch.grp = grp || null;
          var undo = undoEdit(Plan.listEdit("packList", p.id, patch)); repaint(); return undo;
        },
        function(){
          var undo = undoOf(Plan.listRemove("packList", p.id));
          repaint();
          return undo;
        });
    });
  /* 길게 눌러 옮긴다. 줄 전체가 손잡이다(연필만 빼고). 같은 묶음 안의 순서도, 다른 묶음으로 넣는 것도(묶지 않은 것을
     묶음에 · 묶음에서 다른 묶음으로 · 묶음 밖으로) 같은 손짓이다 — 놓인 곳의 묶음이 그 준비물의 묶음이 된다. */
  row.dataset.key = "packList"; row.dataset.id = p.id;
  holdReorder(row, function(){ return [].slice.call(card.querySelectorAll(".pgroup:not(.shut) .checkrow")); },
    function(rows){ packMoved(row, p, rows); },
    { can: mayEdit, axis: "y", skip: ".rowedit", zone: card._packZone, lift: card._packLift, moved: card._packMark, end: card._packEnd,
      drop: function(r, sec){ packInto(p, sec.dataset.id); } });
  return row;
}
/* 접힌 묶음의 머리에 놓았을 때: 그 묶음의 맨 끝으로 넣는다(펴지기를 기다리지 않는다) */
function packInto(p, gid){
  var g = packGroupsOf().filter(function(x){ return x.id === gid; })[0];
  if (!g || p.grp === gid) return;
  var end = ordered(trip().packList).reduce(function(m, x){ return Math.max(m, x.ord || 0); }, 0) + 1;
  var undo = undoEdit(Plan.listEdit("packList", p.id, { grp: gid, ord: end }));
  repaint();
  toastUndo("'" + g.name + "'에 넣었습니다.", undo, "edit");
}
/* 줄을 놓은 뒤: 묶음이 바뀌었으면 묶음과 순서를 한꺼번에 적고(되돌리기도 한 번에), 아니면 순서만 */
function packMoved(row, p, rows){
  var sec = row.closest(".pgroup"), to = (sec && sec.dataset.id) || null;
  var groups = packGroupsOf(), names = {};
  groups.forEach(function(g){ names[g.id] = g.name; });
  var from = p.grp && names[p.grp] !== undefined ? p.grp : null;
  if (to === from){ reordered(rows, false); return; }
  var undos = [];
  undos.push(Plan.listEdit("packList", p.id, { grp: to }));
  undos.push(Plan.setOrder(rows.map(function(n){ return { key: n.dataset.key, id: n.dataset.id }; }), false));
  var undo = undoEdit(undoAll(undos));
  repaint();
  toastUndo(to ? "'" + names[to] + "'에 넣었습니다." : "묶음에서 뺐습니다.", undo, "edit");
}
function addPacks(grp){
  var gname = grp ? (packGroupsOf().filter(function(g){ return g.id === grp; })[0] || {}).name : "";
  openTextDialog({ title: gname ? "'" + gname + "'에 추가" : "준비물 추가", placeholder:"한 줄에 하나씩 적어 주세요.\n예: 멀티탭",
    multiline:true, okLabel:"추가", choices: grp ? null : groupChoices("", "넣을 묶음") }, function(v, chosen){
    var into = grp || chosen || null;
    var texts = linesOf(v);
    texts.forEach(function(t){ Plan.listAdd("packList", { text: t, on: false, grp: into }); });
    /* 접어 둔 묶음에 넣었으면 펴서 보여준다 */
    if (into){ var f = packFolds(); if (f.mine[into]){ delete f.mine[into]; try{ localStorage.setItem(PACK_FOLD, JSON.stringify(f.all)); }catch(e){} } }
    repaint();
    toastDone(addedMsg(texts.length));
  });
}
function packCard(){
  var list = ordered(trip().packList);
  var groups = packGroupsOf();
  var gids = groups.map(function(g){ return g.id; });
  var done = list.filter(function(p){ return p.on; }).length;
  var card = el('<div class="card t-pack"></div>');
  packDrag(card);
  var head = el('<div class="card-head">' +
    '<span class="card-ic">' + icon("bag") + '</span>' +
    '<h3>준비물<span class="card-n">' + done + '/' + list.length + '</span></h3></div>');
  var acts = el('<span class="card-acts"></span>');
  var mk = el('<button class="quietbtn" type="button">' + icon("folder") + '묶음</button>');
  ripple(mk, editing(function(){ openPackGroup(null); }));
  var add = el('<button class="quietbtn" type="button">' + icon("plus") + '추가</button>');
  ripple(add, function(){ addPacks(null); });
  acts.appendChild(mk); acts.appendChild(add);
  head.appendChild(acts);
  card.appendChild(head);

  if (!list.length && !groups.length){
    card.appendChild(el('<p class="card-empty">아직 준비물이 없습니다.</p>'));
    return card;
  }
  var folds = packFolds();
  groups.forEach(function(g){
    var inside = list.filter(function(p){ return p.grp === g.id; });
    var got = inside.filter(function(p){ return p.on; }).length;
    var shut = !!folds.mine[g.id];
    var sec = el('<div class="pgroup' + (shut ? ' shut' : '') + '" data-key="packGroups" data-id="' + esc(g.id) + '"></div>');
    var ph = el('<div class="pg-head"></div>');
    var tog = el('<button type="button" class="pg-toggle" aria-expanded="' + !shut + '">' +
      '<span class="pg-ic">' + icon("folder") + '</span>' +
      '<span class="pg-name">' + esc(g.name) + '</span>' +
      '<span class="pg-n mono' + (inside.length && got === inside.length ? ' all' : '') + '">' + got + '/' + inside.length + '</span>' +
      '<span class="pg-chev">' + icon("down") + '</span></button>');
    function fold(now){
      var f = packFolds();
      sec.classList.toggle("shut", now);
      tog.setAttribute("aria-expanded", String(!now));
      if (now) f.mine[g.id] = 1; else delete f.mine[g.id];
      try{ localStorage.setItem(PACK_FOLD, JSON.stringify(f.all)); }catch(e){}
    }
    ripple(tog, function(){ fold(!sec.classList.contains("shut")); });
    sec._open = function(){ fold(false); };
    ph.appendChild(tog);
    var plus = el('<button class="quietbtn ico" type="button" aria-label="' + esc(g.name) + '에 추가">' + icon("plus") + '</button>');
    ripple(plus, function(){ addPacks(g.id); });
    ph.appendChild(plus);
    ph.appendChild(penBtn(editing(function(){ openPackGroup(g); })));
    sec.appendChild(ph);
    var body = el('<div class="pg-body"><div class="pg-in"></div></div>');
    var inner = body.firstChild;
    if (!inside.length) inner.appendChild(el('<p class="pg-empty">아직 준비물이 없습니다.</p>'));
    inside.forEach(function(p){ inner.appendChild(packRow(card, p)); });
    sec.appendChild(body);
    /* 묶음도 길게 눌러 옮긴다 — 머리를 잡고. 안의 준비물 줄은 그 줄의 차례다. */
    holdReorder(sec, function(){ return [].slice.call(card.querySelectorAll(".pgroup[data-id]")); },
      function(nodes){ reordered(nodes, false); }, { can: mayEdit, axis: "y", skip: ".checkrow, .pg-empty, .quietbtn" });
    card.appendChild(sec);
  });
  var loose = list.filter(function(p){ return !p.grp || gids.indexOf(p.grp) < 0; });
  /* 묶지 않은 준비물이 하나도 없어도, 묶음에서 빼려고 끄는 동안에는 놓을 자리가 있어야 한다 — 끌 때만 보인다 */
  if (!loose.length && groups.length){
    card.appendChild(el('<div class="pgroup loose drop-only"><p class="pg-loose">묶지 않은 준비물</p><div class="pg-in"></div></div>'));
  }
  if (loose.length){
    var ls = el('<div class="pgroup loose"></div>');
    if (groups.length) ls.appendChild(el('<p class="pg-loose">묶지 않은 준비물</p>'));
    var li = el('<div class="pg-in"></div>');
    loose.forEach(function(p){ li.appendChild(packRow(card, p)); });
    ls.appendChild(li);
    card.appendChild(ls);
  }
  return card;
}
/* 준비물을 끄는 동안의 일 — 어느 묶음 위에 있는지 읽고(접힌 묶음은 잠깐 머물면 펴진다), 들어갈 묶음을 밝힌다. */
function packDrag(card){
  var home = null, wait = null, waitSec = null;
  function stopWait(){ clearTimeout(wait); wait = null; waitSec = null; }
  card._packZone = function(x, y, row){
    var secs = [].slice.call(card.querySelectorAll(".pgroup"));
    for (var i = 0; i < secs.length; i++){
      var sec = secs[i], r = sec.getBoundingClientRect();
      if (!r.height || y < r.top || y > r.bottom) continue;
      if (sec.classList.contains("shut")){
        /* 접힌 묶음: 여기서 놓으면 바로 그 안으로. 잠깐 머물면 펴져서 자리를 골라 넣을 수도 있다 */
        if (waitSec !== sec){ stopWait(); waitSec = sec; wait = setTimeout(function(){ if (sec._open) sec._open(); stopWait(); }, 450); }
        return sec === home ? null : { into: sec };
      }
      stopWait();
      var box = sec.querySelector(".pg-in");
      if (!box || box === row.parentNode) return null;
      var head = sec.querySelector(".pg-head, .pg-loose");
      return { box: box, first: !!head && y < head.getBoundingClientRect().bottom };
    }
    stopWait();
    return null;
  };
  card._packLift = function(row){ home = row.closest(".pgroup"); card.classList.add("pk-drag"); };
  card._packMark = function(row, into){
    var at = into || row.closest(".pgroup");
    [].forEach.call(card.querySelectorAll(".pgroup"), function(s){ s.classList.toggle("drop-here", s === at && s !== home); });
  };
  card._packEnd = function(){
    stopWait();
    card.classList.remove("pk-drag");
    [].forEach.call(card.querySelectorAll(".drop-here"), function(s){ s.classList.remove("drop-here"); });
  };
}
/* 묶음 하나: 이름 · 담을 준비물 · 삭제를 한 창에서. 새로 만들 때도 같은 창 — 이미 있는 준비물을 골라 바로 담는다. */
function openPackGroup(g){
  if (!mayEdit()) return;
  var t = trip(), list = ordered(t.packList), groups = packGroupsOf();
  var nameOf = {}; groups.forEach(function(x){ nameOf[x.id] = x.name; });
  var sheet = sheetShell(g ? "묶음 수정" : "묶음 추가");
  var body = sheet.querySelector(".sheet-body");
  body.appendChild(el('<div class="fld"><label for="pg-name">이름</label>' +
    '<input id="pg-name" type="text" placeholder="예: 기내 · 세면도구 · 전자기기" value="' + esc(g ? g.name : "") + '"></div>'));
  var picked = {};
  list.forEach(function(p){ if (g && p.grp === g.id) picked[p.id] = true; });
  if (list.length){
    var fld = el('<div class="fld"><label>담을 준비물 <span class="opt">선택</span></label><div class="pg-pick" role="group" aria-label="담을 준비물"></div></div>');
    var box = fld.querySelector(".pg-pick");
    /* 묶지 않은 것이 먼저 — 정리할 때 가장 먼저 찾는 것들 */
    list.slice().sort(function(a, b){ return (a.grp && nameOf[a.grp] ? 1 : 0) - (b.grp && nameOf[b.grp] ? 1 : 0); }).forEach(function(p){
      var where = p.grp && nameOf[p.grp] && (!g || p.grp !== g.id) ? nameOf[p.grp] : "";
      var b = el('<button type="button" class="pg-opt" role="checkbox" aria-checked="' + !!picked[p.id] + '">' +
        '<span class="check" aria-pressed="' + !!picked[p.id] + '">' + icon("check") + '</span>' +
        '<span class="pg-opt-t">' + esc(p.text) + '</span>' + (where ? '<span class="pg-opt-w">' + icon("folder") + esc(where) + '</span>' : '') + '</button>');
      ripple(b, function(){
        picked[p.id] = !picked[p.id];
        b.setAttribute("aria-checked", String(picked[p.id]));
        b.querySelector(".check").setAttribute("aria-pressed", String(picked[p.id]));
        b.dispatchEvent(new Event("change", { bubbles: true }));
      });
      box.appendChild(b);
    });
    body.appendChild(fld);
  }
  var foot = sheet.querySelector(".sheet-foot");
  if (g){
    var del = el('<button class="btn btn-danger" type="button">삭제</button>');
    ripple(del, function(){
      openAskDialog({ title: "삭제하시겠습니까?", body: "'" + g.name + "' 묶음을 삭제합니다. 안의 준비물은 지우지 않고 묶음 밖으로 옮깁니다." }, function(){
        closeOverlay();
        var undos = list.filter(function(p){ return p.grp === g.id; }).map(function(p){ return Plan.listEdit("packList", p.id, { grp: null }); });
        undos.unshift(Plan.listRemove("packGroups", g.id));
        var undo = undoOf(undoAll(undos));
        repaint();
        if (undo) toastUndo("삭제했습니다.", undo);
      });
    });
    foot.appendChild(del);
  }
  var save = el('<button class="btn btn-primary" type="button">' + (g ? "저장" : "만들기") + '</button>');
  ripple(save, function(){
    var nameEl = sheet.querySelector("#pg-name"), name = nameEl.value.trim();
    if (!name) return flag(nameEl, "이름을 적어 주세요.");
    closeOverlay();
    var id = g ? g.id : Plan.listAdd("packGroups", { name: name }).id;
    var undos = g ? [Plan.listEdit("packGroups", g.id, { name: name })] : [];
    list.forEach(function(p){
      var inNow = p.grp === id;
      if (picked[p.id] && !inNow) undos.push(Plan.listEdit("packList", p.id, { grp: id }));
      else if (!picked[p.id] && inNow) undos.push(Plan.listEdit("packList", p.id, { grp: null }));
    });
    repaint();
    if (!g){
      var n = Object.keys(picked).filter(function(k){ return picked[k]; }).length;
      return toastDone(n ? "묶음을 만들고 " + n + "개를 담았습니다." : "묶음을 만들었습니다.");
    }
    savedToast(true, undoEdit(undoAll(undos)));
  });
  foot.appendChild(save);
  showOverlay(sheet);
  if (!g) setTimeout(function(){ var i = sheet.querySelector("#pg-name"); if (i && i.isConnected) i.focus(); }, 80);
}

/* 손으로 옮긴 순서를 적는다. 화면은 이미 그 순서라 다시 그리지 않는다 — 되돌릴 때만 그린다. */
/* 순서만 바꾼 것은 되돌리기를 내밀지 않는다 — 다시 끌어 놓으면 된다. 됐다는 말만. */
function reordered(nodes, desc){
  if (Plan.setOrder(nodes.map(function(n){ return { key: n.dataset.key, id: n.dataset.id }; }), desc)) toastDone("순서를 바꿨습니다.");
}

/* 체크하는 줄. 줄 어디를 눌러도 체크가 바뀐다 — 가장 자주 하는 일이 가장 큰 자리를
   가진다. 글을 고치는 것은 끝의 연필이다. */
function checkRow(text, on, toggle, edit, pri){
  /* 줄에는 중요도 클래스를 달지 않는다 — 알약의 .pri-must가 줄 글자까지 빨갛게 칠한다 */
  var row = el('<div class="rowline checkrow' + (on ? " on" : "") + '"></div>');
  var main = el('<button class="rowbtn" type="button" role="checkbox" aria-checked="' + !!on + '">' +
    '<span class="check" aria-pressed="' + !!on + '">' + icon("check") + '</span>' +
    /* 중요도 알약은 글과 나란히 선다 — 글이 길어 줄을 바꿔도 둘째 줄은 알약 밑이 아니라 글 밑에서 시작한다 */
    '<span class="rowbody">' + (pri ? '<b class="has-pri">' + priPill(pri) + '<span class="txt">' + esc(text) + '</span></b>'
                                    : '<b>' + esc(text) + '</b>') + '</span></button>');
  ripple(main, editing(toggle));
  row.appendChild(main);
  var pen = el('<button class="quietbtn rowedit" type="button" aria-label="' + esc(text) + ' 수정">' + icon("edit") + '</button>');
  ripple(pen, edit);
  row.appendChild(pen);
  return row;
}

/* 정보의 맨 끝. 작은 글씨 하나 — 경고는 누른 다음에 나온다. */
function dangerCard(){
  var t = trip();
  var box = el('<div class="dangerfoot"></div>');
  var btn = el('<button class="linkbtn danger" type="button">' + icon("trash") + '여행 삭제</button>');
  ripple(btn, function(){
    if (!Store.canEdit()){ Store.deny(); return; }
    openConfirmDialog({
      title: "여행을 삭제하시겠습니까?",
      body: "'" + tripName(t) + "'의 모든 내용이 삭제되며 되돌릴 수 없습니다.",
      label: "'삭제하기'를 입력해 주세요",
      phrase: "삭제하기",
      okLabel: "삭제하기"
    }, function(){
      var undo = undoOf(Plan.removeTrip(t.id));
      go({ screen:"list", tripId: null });
      if (undo) toastUndo("여행을 삭제했습니다.", undo);
    });
  });
  box.appendChild(btn);
  return box;
}

export function openTripEditor(t){
  if (!mayEdit()) return;
  var adding = !t;
  var sheet = sheetShell(adding ? "여행 추가" : "여행 정보");
  var body = sheet.querySelector(".sheet-body");
  /* 제목이 맨 위다 — 이 여행을 뭐라고 부를지가 먼저고, 어디로 가는지가 그다음이다. */
  body.appendChild(el('<div class="fld"><label for="t-title">제목</label>' +
    '<input id="t-title" type="text" value="' + esc(t && t.title ? t.title : "") + '"></div>'));
  var flagRow = el('<div class="fld"><div class="fld-row"></div></div>');
  var inner = flagRow.querySelector(".fld-row");
  inner.appendChild(el('<div class="fld-col flag-col"><label for="t-emoji">아이콘</label>' +
    '<input id="t-emoji" type="text" maxlength="4" placeholder="없음" value="' + esc(t ? t.emoji : "") + '"></div>'));
  inner.appendChild(el('<div class="fld-col"><label for="t-city">여행지</label>' +
    '<input id="t-city" type="text" placeholder="예: 로마" value="' + esc(t ? t.city : "") + '"></div>'));
  body.appendChild(flagRow);
  var dateRow = el('<div class="fld"><div class="fld-row"></div></div>');
  var dr = dateRow.querySelector(".fld-row");
  dr.appendChild(pickerField({ type:"date", id:"t-start", label:"시작일", value: t ? t.start : "", col:true }));
  dr.appendChild(pickerField({ type:"date", id:"t-end", label:"종료일", value: t ? t.end : "", col:true }));
  body.appendChild(dateRow);
  /* 돌아오는 날이 떠나는 날보다 앞설 수는 없다 — 시작을 고르면 종료가 따라온다 */
  var startEl = dateRow.querySelector("#t-start"), endEl = dateRow.querySelector("#t-end");
  function follow(){
    endEl.min = startEl.value;
    if (startEl.value && (!endEl.value || endEl.value < startEl.value)){
      endEl.value = startEl.value;
      endEl.dispatchEvent(new Event("change", { bubbles: true }));
    }
  }
  startEl.addEventListener("change", follow);
  endEl.min = startEl.value;

  var foot = sheet.querySelector(".sheet-foot");
  /* 삭제는 여기 없다 — 정보 탭 맨 아래, 한 번 더 묻는 곳에 있다. */
  var save = el('<button class="btn btn-primary" type="button">저장</button>');
  ripple(save, function(){
    var title = sheet.querySelector("#t-title").value.trim();
    var city = sheet.querySelector("#t-city").value.trim();
    var start = sheet.querySelector("#t-start").value;
    var end = sheet.querySelector("#t-end").value;
    if (!title) return flag(sheet.querySelector("#t-title"), "제목을 적어 주세요.");
    if (!city) return flag(sheet.querySelector("#t-city"), "여행지를 적어 주세요.");
    if (!start) return flag(startEl, "날짜를 골라 주세요.");
    if (!end) return flag(endEl, "날짜를 골라 주세요.");
    if (end < start) return flag(endEl, "종료일이 시작일보다 빠릅니다.");
    var rec = {
      title: title,
      emoji: sheet.querySelector("#t-emoji").value.trim(),
      city: city,
      start: start, end: end
    };
    closeOverlay();
    if (adding){
      var made = Plan.addTrip(rec);
      Plan.open(made.id);
      toastDone("여행을 만들었습니다.");
      go({ screen:"trip", tripId: made.id, tab:"sched", meal:"all", day:0 });
      return;
    }
    var undo = undoEdit(Plan.editTrip(t.id, rec));
    if (undo) state.day = 0;
    savedToast(true, undo);
    repaint();
  });
  foot.appendChild(save);
  showOverlay(sheet);
  if (adding) setTimeout(function(){ sheet.querySelector("#t-title").focus(); }, 60);
}

/* 예전에 가게로 따로 적어둔 쇼핑은, 고치려는 순간 일정으로 옮겨 일정 편집기로 연다.
   고치는 창이 둘이면 같은 쇼핑이 탭마다 다르게 보인다. */
function openShopEditor(shop){
  if (!mayEdit()) return;
  Plan.migrate();
  repaint();
  var it = trip().items.filter(function(i){ return i.id === "sh-" + shop.id; })[0];
  if (it) openItemEditor(it, null);
}

/* A date or time field whose box never moves: the value is painted as text
   and the native input sits invisible over it. */

/* ---------- item editor ---------- */
/* 새 일정은 그날 마지막 일정이 끝난 시각에서 시작한다 — 끝 시각이 없으면
   시작 시각을. 하루를 채워 넣을 때 시계를 매번 처음부터 돌리지 않게. */
function afterLast(date){
  var list = timedOn(date);
  if (!list.length) return "";
  var last = list[list.length - 1];
  return step5(last.e && !overnight(last) ? last.e : last.s);
}

/* 항공은 '항공사'와 '편명'을 따로 받는다. 일정의 이름은 둘을 이어 붙인 것이다("대한항공 KE931") —
   고칠 때는 끝의 편명 꼴을 떼어 다시 둘로 나눠 읽는다. */
function splitFlight(title){
  var m = String(title || "").trim().match(/^(.*?)\s*([A-Za-z0-9]{2}\s?\d{1,4}[A-Za-z]?)$/);
  return m ? { airline: m[1].trim(), no: m[2].replace(/\s+/g, "") } : { airline: String(title || "").trim(), no: "" };
}

/* 일정 편집기. 맨 위가 분류다 — 분류가 아래 칸들의 모양을 정한다:
   · 숙소를 고르면 정보 탭의 숙소와 같은 폼이 뜬다(`buildStayFields`) — 숙소는 하나뿐이고 일정 탭은 그것을 그날에 세운다.
   · 이동 · 항공기를 고르면 일정 이름 대신 항공사와 편명을 따로 받는다. */
function openItemEditor(item, defaultDate, presets){
  if (!mayEdit()) return;
  var days = tripDays();
  var cur = {
    dayDate: item ? item.dayDate : defaultDate,
    cat: item ? (item.cat === "air" ? "move" : (item.cat || "")) : ((presets && presets.cat) || ""),
    meal: item ? (item.meal || "") : ((presets && presets.meal) || ""),
    mode: item ? (item.cat === "air" ? "plane" : (item.mode || "")) : ((presets && presets.mode) || "")
  };
  /* 일정 탭에서 더할 때만 앞 일정에 이어 붙인다. 식사는 시간을 비워두는 것이
     흔한 일이라, 채워두면 오히려 지워야 한다. */
  var startAt = item ? item.s : (!presets && defaultDate ? afterLast(defaultDate) : "");
  var sheet = sheetShell(item ? "일정 수정" : "일정 추가");
  var body = sheet.querySelector(".sheet-body");
  var legacyStay = !!(item && item.cat === "stay");   /* 예전에 일정으로 적은 숙소는 일정 폼 그대로 고친다 */

  /* ---- 맨 위: 분류와 그 소분류 ---- */
  body.appendChild(el('<div class="fld"><label>분류</label><div class="pickrow scroll" id="ed-cat"></div></div>'));
  var mealFld = el('<div class="fld"><label>식사 종류</label><div class="pickrow scroll" id="ed-meal"></div></div>');
  body.appendChild(mealFld);
  var modeFld = el('<div class="fld"><label>이동 수단</label><div class="pickrow scroll" id="ed-mode"></div></div>');
  body.appendChild(modeFld);

  var form = el('<div id="ed-itemform"></div>');       /* 일정 폼 */
  var stayBox = el('<div id="ed-stayform" hidden></div>');   /* 숙소 폼(분류가 숙소일 때) */
  body.appendChild(form);
  body.appendChild(stayBox);
  var stayCtl = null;

  /* 일정 이름 줄: 아이콘 + (일정 | 항공사 · 편명) */
  var nameRow = el('<div class="fld"><div class="fld-row"></div></div>');
  var nameInner = nameRow.querySelector(".fld-row");
  nameInner.appendChild(el('<div class="fld-col flag-col"><label for="ed-emo">아이콘</label>' +
    '<input id="ed-emo" type="text" maxlength="4" placeholder="없음" value="' +
    esc(item && item.emo ? item.emo : "") + '"></div>'));
  nameInner.appendChild(el('<div class="fld-col" id="ed-title-col"><label for="ed-title">일정</label>' +
    '<input id="ed-title" type="text" value="' + esc(item ? item.title : "") + '"></div>'));
  var fl = item && cur.mode === "plane" ? splitFlight(item.title) : { airline: "", no: "" };
  nameInner.appendChild(el('<div class="fld-col" id="ed-air-col" hidden><label for="ed-airline">항공사</label>' +
    '<input id="ed-airline" type="text" placeholder="예: 대한항공" value="' + esc(fl.airline) + '"></div>'));
  nameInner.appendChild(el('<div class="fld-col narrow" id="ed-no-col" hidden><label for="ed-flightno">편명</label>' +
    '<input id="ed-flightno" type="text" autocapitalize="characters" placeholder="KE931" value="' + esc(fl.no) + '"></div>'));
  form.appendChild(nameRow);
  /* 날짜는 한 줄로 흐른다 — 열나흘이 네 줄을 차지하면 그 아래 칸들이 화면 밖으로 밀린다 */
  /* 일정 탭에서 더할 때는 날짜를 묻지 않는다 — 날짜를 골라 놓고 더하는 것이다. (고칠 때는 다른 날로 옮길 수 있게 둔다.) */
  var dayFld = el('<div class="fld"><label>날짜</label><div class="pickrow scroll" id="ed-day"></div></div>');
  dayFld.hidden = !item && !presets && state.tab === "sched";
  form.appendChild(dayFld);
  var timeRow = el('<div class="fld"><div class="fld-row"></div></div>');
  var row = timeRow.querySelector(".fld-row");
  var sFld = pickerField({ type:"time", id:"ed-s", label:"시작", value: startAt, col:true });
  /* 끝나는 시각에는 시작보다 이른 시각이 아예 보이지 않는다. 고를 때의 시작을
     그때 읽어야 하므로, 값이 아니라 읽는 방법을 건넨다. 이동만은 예외다 —
     밤을 넘는 비행은 시작보다 이른 시각에 다음 날 도착한다. */
  var eFld = pickerField({ type:"time", id:"ed-e", label:"종료", value: item && item.e ? item.e : "", col:true,
    min: function(){ return cur.cat === "move" ? "" : sFld.querySelector("input").value; } });
  /* 시작을 끝보다 늦게 옮기면 끝이 시작을 따라온다(03:00–03:00에서 시작을 04:00으로 → 04:00–04:00).
     끝이 시작보다 이른 채로 남지 않게. 어느 탭에서 열었든, 어느 분류든 같다 — 이동도 그렇다.
     다만 이동에서 **이미 다음 날 도착이던 것**(고치기 전에도 끝이 시작보다 일렀던 것, 23:00–06:45)은 그대로 둔다 —
     시작을 조금 옮겼다고 도착 시각이 지워지면 안 된다. 끝이 비어 있으면 비워 둔다. */
  var prevS = step5(startAt) || "";
  function pullEnd(){
    var sv = sFld.querySelector("input").value, ev = eFld.querySelector("input").value;
    var was = prevS;
    prevS = sv;
    if (!sv || !ev || ev >= sv) return;
    if (cur.cat === "move" && (!was || ev < was)) return;
    eFld._set(sv);
  }
  sFld.querySelector("input").addEventListener("change", pullEnd);
  row.appendChild(sFld);
  row.appendChild(eFld);
  timeRow.appendChild(el('<p class="fld-hint" id="ed-nextday">종료가 시작보다 이르면 다음 날 도착입니다.</p>'));
  form.appendChild(timeRow);
  form.appendChild(el('<div class="fld"><label for="ed-places">장소</label>' +
    '<textarea id="ed-places" rows="1" placeholder="한 줄에 한 곳씩 적어 주세요.">' + esc(item ? (item.places || []).join("\n") : "") + '</textarea></div>'));
  form.appendChild(el('<div class="fld"><label for="ed-lines">메모</label>' +
    '<textarea id="ed-lines" rows="1" placeholder="한 줄에 하나씩 적어 주세요.">' + esc(item ? (item.lines || []).join("\n") : "") + '</textarea></div>'));
  /* 아래 둘은 적지 않아도 되는 칸이다 — 그래서 맨 끝에 둔다 */
  /* 예약 확정 · 현금 Only · 카드 Only는 버튼이다 — 태그 칸과는 따로, 태그에는 아무것도 들어가지 않는다.
     현금과 카드는 둘 중 하나만 켜진다. */
  var marks = (item && item.marks ? item.marks : []).slice();
  var markFld = el('<div class="fld"><label>예약 · 결제 <span class="opt">선택</span></label>' +
    '<div class="pickrow fit scroll" id="ed-marks"></div></div>');
  form.appendChild(markFld);
  var markRow = markFld.querySelector("#ed-marks");
  MARKS.forEach(function(m){
    var b = el('<button class="pick mark-pick mark-' + m.key + '" type="button" data-mark="' + m.key +
      '" aria-pressed="' + (marks.indexOf(m.key) >= 0) + '">' + icon(m.icon) + esc(m.label) + '</button>');
    ripple(b, function(){
      var on = marks.indexOf(m.key) >= 0;
      marks = marks.filter(function(k){
        return k !== m.key && !(!on && (m.key === "cash" || m.key === "card") && (k === "cash" || k === "card"));
      });
      if (!on) marks.push(m.key);
      markRow.querySelectorAll(".pick").forEach(function(x){
        x.setAttribute("aria-pressed", String(marks.indexOf(x.dataset.mark) >= 0));
      });
      markRow.dispatchEvent(new Event("change", { bubbles: true }));
    });
    markRow.appendChild(b);
  });
  rollEdges(markRow);
  form.appendChild(el('<div class="fld"><label for="ed-tag">태그 <span class="opt">선택</span></label>' +
    '<input id="ed-tag" type="text" placeholder="예: 17:15 입장" value="' + esc(item && item.tag ? item.tag : "") + '"></div>'));
  /* 장소 이름으로 찾아지지 않는 곳만 직접 주소를 적는다. 적어두면 그 일정의 지도는 이 주소로 열린다. */
  form.appendChild(el('<div class="fld"><label for="ed-map">구글 지도 링크 <span class="opt">선택</span></label>' +
    '<input id="ed-map" type="url" inputmode="url" autocomplete="off" placeholder="장소 이름으로 찾아지지 않을 때만 적어 주세요." value="' +
    esc(item && item.mapUrl ? item.mapUrl : "") + '"></div>'));

  pickGroup(sheet.querySelector("#ed-day"),
    days.map(function(d){ return { key:d.date, label: fmtMD(d.date) + " (" + d.dow + ")" }; }),
    function(){ return cur.dayDate; }, function(v){ cur.dayDate = v; });

  var mealRow = sheet.querySelector("#ed-meal"), modeRow = sheet.querySelector("#ed-mode");
  var titleEl = sheet.querySelector("#ed-title"), airEl = sheet.querySelector("#ed-airline"), noEl = sheet.querySelector("#ed-flightno");
  /* 편명은 적는 대로 대문자로 */
  noEl.addEventListener("input", function(){
    var up = noEl.value.toUpperCase();
    if (up === noEl.value) return;
    var at = noEl.selectionStart;
    noEl.value = up;
    try{ noEl.setSelectionRange(at, at); }catch(e){}
  });
  /* 이동 수단을 고르면 그 수단의 대표 이모티콘이 아이콘 칸에 들어간다. 칸이 비어 있거나 방금 우리가 넣은 것일 때만 바꾸고,
     직접 적은 것은 건드리지 않는다. 이동이 아니게 되면 넣어둔 것은 도로 비운다. */
  var emoEl = sheet.querySelector("#ed-emo");
  var autoEmo = item && item.mode && item.emo === MODE_EMO[item.mode] ? item.emo : "";
  var primed = !item;          /* 있던 일정을 열기만 해서는 아이콘을 바꾸지 않는다 */
  function fillEmo(){
    if (!primed) return;
    var want = cur.cat === "move" ? (MODE_EMO[cur.mode] || "") : "";
    var now = emoEl.value.trim();
    if (!now || now === autoEmo){ emoEl.value = want; autoEmo = want; }
  }
  var wasFlight = false;
  /* 분류가 정하는 것: 소분류 줄, 이름 칸의 모양, 숙소 폼 */
  function syncKinds(){
    var food = cur.cat === "food", move = cur.cat === "move", stay = cur.cat === "stay" && !legacyStay;
    var plane = move && cur.mode === "plane";
    mealFld.hidden = !food;
    modeFld.hidden = !move;
    form.hidden = stay;
    stayBox.hidden = !stay;
    if (stay && !stayCtl) stayCtl = buildStayFields(sheet, stayBox, null, cur.dayDate);
    timeRow.querySelector("#ed-nextday").hidden = !move;
    if (!food && cur.meal){
      cur.meal = "";
      mealRow.querySelectorAll(".pick").forEach(function(x, i){ x.setAttribute("aria-pressed", String(i === 0)); });
    }
    if (cur.mode && !(move ? MODE_LABEL[cur.mode] : (cur.cat === "stay" && STAY_KIND_LABEL[cur.mode]))){
      cur.mode = "";
      modeRow.querySelectorAll(".pick").forEach(function(x){ x.setAttribute("aria-pressed", "false"); });
    }
    /* 항공기면 일정 이름 칸 자리에 항공사와 편명. 오가는 동안 적은 것은 잃지 않는다. */
    /* 항공기면 순서가 날짜 → 시간 → 아이콘 · 항공사 · 편명. 그 밖에는 이름이 먼저다. */
    if (plane) timeRow.after(nameRow); else dayFld.before(nameRow);
    sheet.querySelector("#ed-title-col").hidden = plane;
    sheet.querySelector("#ed-air-col").hidden = !plane;
    sheet.querySelector("#ed-no-col").hidden = !plane;
    if (plane && !wasFlight && !airEl.value && !noEl.value && titleEl.value.trim()){
      var sp = splitFlight(titleEl.value); airEl.value = sp.airline; noEl.value = sp.no;
    }
    if (!plane && wasFlight && !titleEl.value.trim()) titleEl.value = (airEl.value.trim() + " " + noEl.value.trim()).trim();
    wasFlight = plane;
    fillEmo();
  }
  /* 숙소는 새로 적을 때만 고른다 — 있던 일정을 숙소로 바꾸는 길은 없다 */
  var cats = [{ key:"", label:"없음" }].concat(CAT_ORDER.filter(function(k){ return k !== "stay" || !item || legacyStay; })
    .map(function(k){ return { key:k, label: CAT[k].label }; }));
  pickGroup(sheet.querySelector("#ed-cat"), cats,
    function(){ return cur.cat; }, function(v){
      cur.cat = v; syncKinds();
      /* 이동이 아니게 되면 '다음 날 도착'도 없다 — 시작보다 이른 끝은 시작에 맞춘다. 고를 때만 한다(열기만 해서는 바꾸지 않는다). */
      pullEnd();
    });
  pickGroup(mealRow,
    [{ key:"", label:"없음" }].concat(Object.keys(MEAL_LABEL).map(function(k){ return { key:k, label:MEAL_LABEL[k] }; })),
    function(){ return cur.meal; }, function(v){ cur.meal = v; });
  pickGroup(modeRow, MODES, function(){ return cur.mode; }, function(v){ cur.mode = v; syncKinds(); });
  syncKinds();
  primed = true;

  var foot = sheet.querySelector(".sheet-foot");
  if (item){
    var del = el('<button class="btn btn-danger" type="button">삭제</button>');
    ripple(del, function(){
      askThenDelete(item.title, function(){
        var undo = undoOf(Plan.listRemove("items", item.id));
        repaint();
        return undo;
      });
    });
    foot.appendChild(del);
  }
  var save = el('<button class="btn btn-primary" type="button">저장</button>');
  ripple(save, function(){
    /* 숙소: 정보 탭의 숙소 하나를 더한다. 일정 탭에는 체크인 · 체크아웃 날에 그 시각으로 선다. */
    if (cur.cat === "stay" && !legacyStay){
      var srec = stayCtl && stayCtl.collect();
      if (!srec) return;
      closeOverlay();
      Plan.listAdd("stays", srec);
      savedToast(false);
      if (state.tab === "sched"){
        var si = tripDays().findIndex(function(d){ return d.date === stayCtl.checkIn(); });
        if (si >= 0 && si !== state.day) return go({ day: si });
      }
      repaint();
      return;
    }
    var sEl = sheet.querySelector("#ed-s");
    var plane = cur.cat === "move" && cur.mode === "plane";
    /* 편명은 공백 없이 대문자로 — "tw 123" → "TW123" */
    var title = plane ? (airEl.value.trim() + " " + noEl.value.replace(/\s+/g, "").toUpperCase()).trim() : titleEl.value.trim();
    if (plane && !airEl.value.trim()) return flag(airEl, "항공사를 적어 주세요.");
    if (!plane && !title) return flag(titleEl, "일정을 적어 주세요.");
    /* 시간이 없는 일정은 시간표에 설 수 없다. 식사와 쇼핑은 제 탭에 '시간 미정'으로
       모이므로 비워도 되고, 그 밖의 분류는 시각이 있어야 어딘가에 선다. */
    if (!sEl.value && cur.cat !== "food" && cur.cat !== "shop"){
      return flag(sheet.querySelector("#ed-s-open"), "시작 시간을 골라 주세요.");
    }
    var mapEl = sheet.querySelector("#ed-map"), mapUrlRaw = mapEl.value.trim(), mapUrl = null;
    if (mapUrlRaw){
      mapUrl = safeUrl(mapUrlRaw);
      if (!mapUrl) return flag(mapEl, "링크를 확인해 주세요.");
    }
    var lines = function(id){
      return sheet.querySelector(id).value.split("\n").map(function(x){ return x.trim(); }).filter(Boolean);
    };
    var rec = {
      dayDate: cur.dayDate, s: step5(sEl.value) || null, e: step5(sheet.querySelector("#ed-e").value) || null,
      cat: cur.cat, meal: cur.meal || null, mode: cur.cat === "move" || cur.cat === "stay" ? (cur.mode || null) : null,
      title: title, mapUrl: mapUrl,
      tag: sheet.querySelector("#ed-tag").value.trim() || null,
      marks: MARKS.map(function(m){ return m.key; }).filter(function(k){ return marks.indexOf(k) >= 0; }),
      places: lines("#ed-places"), lines: lines("#ed-lines"),
      emo: sheet.querySelector("#ed-emo").value.trim()
    };
    var undo = null, savedId = item ? item.id : null;
    if (item) undo = undoEdit(Plan.listEdit("items", item.id, rec));
    else savedId = Plan.listAdd("items", Object.assign({ buys: [] }, rec)).id;
    closeOverlay();
    savedToast(!!item, undo);
    /* 일정 탭에서는 방금 적은 줄을 찾아간다 — 날짜를 옮겼으면 그 날로 가고, 주소도 따라간다 */
    if (state.tab === "sched"){
      var di = tripDays().findIndex(function(d){ return d.date === rec.dayDate; });
      if (rec.s) focusId = savedId;
      if (di >= 0 && di !== state.day) return go({ day: di });
    }
    repaint();
  });
  foot.appendChild(save);
  showOverlay(sheet);
  if (!item) setTimeout(function(){ (cur.cat === "move" && cur.mode === "plane" ? airEl : titleEl).focus(); }, 60);
}

/* ---------- attachments sheet ---------- */
function openAttachSheet(item){
  var sheet = sheetShell("첨부", (item.s ? item.s + " " : "") + item.title);
  var body = sheet.querySelector(".sheet-body");
  sheet.querySelector(".sheet-foot").remove();

  var picker = el('<div class="attpick">' +
    '<button type="button" data-k="note" aria-pressed="true">' + icon("note") + '메모</button>' +
    '<button type="button" data-k="link" aria-pressed="false">' + icon("link") + '링크</button>' +
    '<button type="button" data-k="photo" aria-pressed="false">' + icon("image") + '사진</button>' +
    '<button type="button" data-k="file" aria-pressed="false">' + icon("file") + '파일</button></div>');
  var form = el('<div></div>');
  var listBox = el('<div class="attlist"></div>');
  body.appendChild(picker); body.appendChild(form); body.appendChild(listBox);

  var kind = "note";
  picker.querySelectorAll("button").forEach(function(b){
    ripple(b, function(){
      kind = b.getAttribute("data-k");
      picker.querySelectorAll("button").forEach(function(x){
        x.setAttribute("aria-pressed", String(x.getAttribute("data-k") === kind));
      });
      paintForm();
    });
  });

  /* 하나 붙이면 창을 닫는다 — 붙이는 화면에 머물러 있지 않는다 */
  function added(){
    sheet._clean();
    closeTop(sheet);
    repaint();
    toastDone("추가했습니다.");
  }
  function paintForm(){
    form.innerHTML = "";
    if (kind === "note"){
      /* 메모는 모양이 있는 글 — 메모 탭의 메모와 같은 편집기다 */
      var ed = richEditor({ label: "메모" });
      var f = el('<div><div class="fld"></div><button class="btn btn-primary body-go" type="button" style="width:100%">메모 추가</button></div>');
      f.firstChild.appendChild(ed.node);
      ripple(f.querySelector("button.btn"), editing(function(){
        var html = ed.html();
        if (!html) return flag(ed.field, "메모를 적어 주세요.");
        Plan.addAttach(item.id, { type:"note", text: html, rich: true });
        added();
      }));
      form.appendChild(f);
    } else if (kind === "link"){
      var g = el('<div><div class="fld"><label for="a-lu">링크</label><input id="a-lu" type="text" inputmode="url" placeholder="https://"></div>' +
        '<div class="fld"><label for="a-lt">제목 <span class="opt">선택</span></label><input id="a-lt" type="text"></div>' +
        '<button class="btn btn-primary body-go" type="button" style="width:100%">링크 추가</button></div>');
      ripple(g.querySelector("button"), editing(function(){
        var t = g.querySelector("#a-lt").value.trim();
        var u = safeUrl(g.querySelector("#a-lu").value);
        if (!u) return flag(g.querySelector("#a-lu"), "링크를 확인해 주세요.");
        Plan.addAttach(item.id, { type:"link", title: t || hostOf(u), url: u });
        added();
      }));
      form.appendChild(g);
    } else if (kind === "file"){
      form.appendChild(filePick(sheet, function(meta){
        Plan.addAttach(item.id, Object.assign({ type:"file" }, meta));
        added();
      }));
    } else {
      var h = el('<div><label class="btn btn-primary" style="width:100%">' + icon("image") + '사진 고르기' +
        '<input type="file" accept="image/*" hidden></label></div>');
      var fileInput = h.querySelector("input");
      fileInput.addEventListener("change", async function(){
        var file = fileInput.files[0];
        if (!file) return;
        if (!mayEdit()) return;
        var label = h.querySelector("label");
        label.textContent = "저장 중...";
        try{
          var pid = await storePhoto(file);
          Plan.addAttach(item.id, { type:"photo", pid: pid });
          return added();
        }catch(e){ toast("사진을 저장하지 못했습니다."); }
        sheet._clean();
        label.innerHTML = icon("image") + "사진 고르기";
        label.appendChild(fileInput);
        fileInput.value = "";
      });
      form.appendChild(h);
    }
  }

  function paintList(){
    listBox.innerHTML = "";
    var atts = Plan.attachOf(item.id);
    if (!atts.length){
      listBox.appendChild(el('<p class="card-empty" style="padding:12px 0">아직 첨부가 없습니다.</p>'));
      return;
    }
    atts.forEach(function(a){
      var row = el('<div class="attlist-row"></div>');
      if (a.type === "photo"){
        row.appendChild(thumb(a.pid));
        row.appendChild(el('<div class="attlist-body"><b>사진</b></div>'));
      } else if (a.type === "link"){
        row.appendChild(el('<div class="attlist-body"><b>' + esc(a.title) + '</b><small>' + esc(hostOf(a.url)) + '</small></div>'));
      } else if (a.type === "file"){
        /* 파일 줄을 누르면 이 화면 안에서 열린다 */
        var open = el('<button class="attlist-file" type="button"><span class="fileic">' + icon("file") + '</span>' +
          '<span class="attlist-body"><b>' + esc(a.title || "파일") + '</b><small>' + esc(fileMeta(a)) + '</small></span></button>');
        ripple(open, function(){ openFile(a); });
        row.appendChild(open);
      } else {
        row.appendChild(el('<div class="attlist-body"><div class="rich att-prev">' + attHtml(a) + '</div></div>'));
        row.appendChild(penBtn(function(){ openAttachMemo(item, a); }));
      }
      var del = el('<button class="quietbtn" type="button" aria-label="삭제">' + icon("x") + '</button>');
      ripple(del, editing(function(){ openAskDialog({ title: "삭제하시겠습니까?",
        body: a.type === "photo" ? "사진 한 장을 삭제합니다." : a.type === "link" ? "'" + a.title + "' 링크를 삭제합니다."
            : a.type === "file" ? "'" + (a.title || "파일") + "' 파일을 삭제합니다." : "메모 하나를 삭제합니다." },
        function(){
        var undo = undoOf(Plan.removeAttach(item.id, a.id));
        paintList(); repaint();
        /* 사진 한 장은 무겁다. 그래도 되돌릴 수 있는 동안은 지우지 않고,
           그 시간이 지나야 정말로 버린다. */
        var gone = true;
        if (a.type === "photo"){
          if (!undo) dropPhoto(a.pid);
          else setTimeout(function(){ if (gone) dropPhoto(a.pid); }, 4500);
        }
        if (a.type === "file"){
          if (!undo) dropFile(a);
          else setTimeout(function(){ if (gone) dropFile(a); }, 4500);
        }
        if (undo) toastUndo("삭제했습니다.", function(){ gone = false; undo(); paintList(); });
      }); }));
      row.appendChild(del);
      listBox.appendChild(row);
    });
  }

  paintForm(); paintList();
  showOverlay(sheet);
}
/* 붙여 둔 메모를 고친다 — 첨부 창 위에 뜨고, 저장하면 함께 닫힌다 */
function openAttachMemo(item, a){
  if (!mayEdit()) return;
  var sheet = sheetShell("메모 수정", (item.s ? item.s + " " : "") + (item.title || ""));
  var was = attHtml(a);
  var ed = richEditor({ html: was, label: "메모" });
  sheet.querySelector(".sheet-body").appendChild(el('<div class="fld"></div>')).appendChild(ed.node);
  var save = el('<button class="btn btn-primary" type="button">저장</button>');
  ripple(save, function(){
    var html = ed.html();
    if (!html) return flag(ed.field, "메모를 적어 주세요.");
    closeOverlay();
    if (html === was) return;
    var undo = undoEdit(Plan.editAttach(item.id, a.id, { text: html, rich: true }));
    savedToast(true, undo);
    repaint();
  });
  sheet.querySelector(".sheet-foot").appendChild(save);
  showOverlay(sheet);
}
