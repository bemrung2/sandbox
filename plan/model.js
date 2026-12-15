/* 여행 계획 — the data, and the reading of it.
 *
 * One record is one document, so two people editing different things never
 * overwrite each other. The paths are what the server turns into table rows:
 *
 *   travel/trips/<id>                      여행
 *   travel/trips/<id>/days/<YYYY-MM-DD>    그날 요약 + 동선
 *   travel/trips/<id>/items/<id>           일정 하나
 *   travel/trips/<id>/<목록>/<id>           가게 · 항공 · 숙소 · 예약 · 링크 · 준비물 · 메모
 *   travel/trips/<id>/attach/<id>          일정 · 숙소 · 예약에 붙인 첨부 (메모 · 링크 · 사진 · 파일)
 */
import { uid } from "../ui/dom.js?v=411d00e5c3";
import { Store } from "../ui/store.js?v=411d00e5c3";

export var ROOT = "travel/trips";
/* wx: 지나간 날의 날씨 기록(travel/trips/<id>/wx/wx-<id>-2026-11-24). */
/* tips: 메모 탭(주소 이름 tip)의 링크 · 사진 · 파일 ({type:"link", title, url} · {type:"photo", pid, memo} ·
   {type:"file", title, pid, parts, size, mime}) */
/* packGroups: 준비물의 묶음(폴더) {name}. 준비물은 grp에 묶음 id를 든다(없으면 묶지 않은 것) */
/* clothes: 가져갈 옷 {name, kind, pid(사진), memo}. outfits: 그날의 착장 {dayDate, label(상황), slots:[{kind, cloth}]} */
export var LISTS = ["items", "shops", "flights", "stays", "books", "links", "packList", "packGroups", "notes", "wx", "tips", "clothes", "outfits"];
var DOW = ["일", "월", "화", "수", "목", "금", "토"];

/* Emoji are deliberately rare: only where one carries meaning on its own
   (비행기 · 호텔 · 짐). Everything else is told by the category colour. */


export function newTrip(o){
  o = o || {};
  return {
    id: o.id || uid("tr"),
    pin: +o.pin || 0,
    title: o.title || "",
    emoji: o.emoji || "",
    city: o.city || "",
    country: o.country || "",
    start: o.start || todayISO(),
    end: o.end || o.start || todayISO(),
    dayThemes: o.dayThemes || {},
    dayRoutes: o.dayRoutes || {},
    items: o.items || [],
    shops: o.shops || [],
    flights: o.flights || [],
    stays: o.stays || [],
    books: o.books || [],
    links: o.links || [],
    packList: o.packList || [],
    packGroups: o.packGroups || [],
    notes: o.notes || [],
    wx: o.wx || [],
    tips: o.tips || [],
    clothes: o.clothes || [],
    outfits: o.outfits || [],
    attach: o.attach || {}
  };
}

/* 유럽 신혼여행. 항공편은 대한항공 예약 조회 화면에서, 현지 일정은 신혼여행
   계획표(엑셀)에서 옮겨 적었다. 첫 방문에 한 번 깔리고, 그 뒤로는 앱 안에서 고친다. */
var SEED_TRIP = { id:"europe2026", emoji:"🇪🇺", city:"유럽", country:"ROMA · PARIS",
                  start:"2026-11-23", end:"2026-12-06" };
var SEED_THEMES = {
  "2026-11-23": "인천 → 로마",
  "2026-11-24": "로마",
  "2026-11-25": "로마",
  "2026-11-26": "로마",
  "2026-11-27": "로마 → 피렌체",
  "2026-11-28": "피렌체 → 체르마트",
  "2026-11-29": "체르마트",
  "2026-11-30": "체르마트 → 그린델발트",
  "2026-12-01": "그린델발트",
  "2026-12-02": "그린델발트",
  "2026-12-03": "그린델발트 → 파리",
  "2026-12-04": "파리",
  "2026-12-05": "파리 → 인천"
};
/* 그날 어디에 있고 어디로 넘어가는지. 숙소에서 그대로 나온 동선이고,
   그날 무엇을 할지는 여기에 더 적으면 된다. */
var SEED_ROUTES = {
  "2026-11-23": ["로마 피우미치노 공항", "트라스테베레, 로마"],
  "2026-11-24": ["트라스테베레, 로마"],
  "2026-11-25": ["트라스테베레, 로마"],
  "2026-11-26": ["트라스테베레, 로마"],
  "2026-11-27": ["트라스테베레, 로마", "피렌체"],
  "2026-11-28": ["피렌체", "체르마트"],
  "2026-11-29": ["체르마트"],
  "2026-11-30": ["체르마트", "그린델발트"],
  "2026-12-01": ["그린델발트"],
  "2026-12-02": ["그린델발트"],
  "2026-12-03": ["그린델발트", "파리"],
  "2026-12-04": ["파리"],
  "2026-12-05": ["파리", "파리 샤를 드 골 공항"]
};
/* 항공편 하나가 일정 하나다 — 이동 · 항공기. 정보 탭의 항공 칸도 이것을 본다.
   (예전에는 출발 · 도착을 따로 적고 정보 탭에도 한 번 더 적었다.) */
var SEED_ITEMS = [
  { id:"fl-f1", d:"2026-11-23", s:"14:05", e:"19:35", cat:"move", mode:"plane", emo:"✈️",
    t:"대한항공 KE931",
    places:["인천국제공항 제2여객터미널", "로마 피우미치노 공항 제3터미널"],
    lines:["가는 편 · A350-900 · 일반석(K)", "14:05 인천 T2 — 19:35 로마 T3 · 13시간 30분",
           "KIM MINWOO 36F · KIM SOYEONG 36E"] },
  { id:"fl-f2", d:"2026-12-05", s:"15:05", e:"11:15", cat:"move", mode:"plane", emo:"✈️",
    t:"대한항공 KE5902",
    places:["파리 샤를 드 골 공항 제2E터미널", "인천국제공항 제2여객터미널"],
    lines:["오는 편 · A350-900 · 일반석(U) · 에어프랑스 운항",
           "15:05 파리 T2E — 12.06 11:15 인천 T2 · 12시간 10분",
           "KIM MINWOO 32D · KIM SOYEONG 32E"] },

  /* ---- 신혼여행 계획표(엑셀 '신혼여행계획')에서 옮겨 온 현지 일정. 아이디는 hm-로
     시작한다 — 이미 쓰고 있는 여행에도 이 묶음만 따로 불러올 수 있게. ---- */
  /* 11.23 로마 도착 */
  { id:"hm-1123a", d:"2026-11-23", s:"20:00", cat:"food", meal:"dinner", t:"Mr.Clood Bistrot",
    places:["Mr.Clood Bistrot Roma"], lines:["사과농어구이, 피스타치오 파스타"] },
  /* 11.24 로마 — 오전 개선문 · 포로 로마노 · 팔라티노, 오후 콜로세움 (계획표 개정판) */
  { id:"hm2-1124a", d:"2026-11-24", s:"09:00", cat:"sight", t:"콘스탄티누스 개선문",
    places:["콘스탄티누스 개선문"] },
  { id:"hm2-1124b", d:"2026-11-24", s:"10:00", cat:"sight", t:"포로 로마노", places:["포로 로마노"] },
  { id:"hm2-1124c", d:"2026-11-24", s:"11:00", cat:"sight", t:"팔라티노 언덕",
    places:["팔라티노 언덕", "진실의 입"] },
  { id:"hm-1124c", d:"2026-11-24", s:"12:00", cat:"food", meal:"lunch", t:"피자" },
  { id:"hm-1124a", d:"2026-11-24", s:"13:00", cat:"food", meal:"cafe", t:"Regoli Pasticceria",
    places:["Regoli Pasticceria Roma"], lines:["커피와 빵"] },
  { id:"hm2-1124d", d:"2026-11-24", s:"14:00", e:"16:00", cat:"sight", t:"콜로세움", places:["콜로세움"] },
  { id:"hm-1124f", d:"2026-11-24", s:"16:00", cat:"etc", t:"스냅 촬영", marks:["booked"] },
  { id:"hm-1124g", d:"2026-11-24", s:"17:00", cat:"food", meal:"dinner", t:"Tonnarello",
    places:["Tonnarello Roma"], lines:["까르보나라, 미트볼, 아마트리치아나"] },
  { id:"hm-1124h", d:"2026-11-24", s:"18:00", cat:"food", meal:"snack", t:"Fiordiluna",
    places:["Fiordiluna Roma"], lines:["젤라또"] },
  { id:"hm-1124i", d:"2026-11-24", s:"20:00", cat:"food", meal:"drink", t:"마트에서 장보고 2차" },
  /* 11.25 로마 — 바티칸, 천사의 성 */
  { id:"hm-1125a", d:"2026-11-25", s:"07:40", cat:"sight", t:"바티칸 투어", marks:["booked"],
    places:["바티칸 박물관"], lines:["07:40 시작"] },
  { id:"hm-1125b", d:"2026-11-25", s:"14:00", cat:"food", meal:"lunch", t:"Ristorante Arlù", marks:["booked"],
    places:["Ristorante Arlù Roma"],
    lines:["까르보나라, 아마트리치아나, 티라미수", "Soyeong Kim 이름으로 14시 예약 · 15분 지나면 취소"] },
  { id:"hm-1125c", d:"2026-11-25", s:"15:00", cat:"food", meal:"cafe", t:"카페" },
  { id:"hm-1125d", d:"2026-11-25", s:"16:00", cat:"food", meal:"snack", t:"Supplizio",
    places:["Supplizio Roma"], lines:["수플리 간식 — 맥주랑 같이"] },
  { id:"hm-1125e", d:"2026-11-25", s:"17:00", cat:"sight", t:"야경 투어", marks:["booked"],
    places:["천사의 성"], lines:["17:00 천사의 성 정문 앞"] },
  { id:"hm-1125f", d:"2026-11-25", s:"20:00", cat:"food", meal:"dinner", t:"저녁" },
  { id:"hm-1125g", d:"2026-11-25", s:"21:00", cat:"food", meal:"drink", t:"마트에서 장보고 2차" },
  /* 11.26 로마 — 트레비 · 판테온 · 나보나 · 스페인 계단 */
  { id:"hm-1126a", d:"2026-11-26", s:"08:30", cat:"food", meal:"cafe", t:"La Casa del Caffè Tazza d'Oro",
    places:["La Casa del Caffè Tazza d'Oro Roma"], lines:["커피, 피스타치오 크루아상"] },
  { id:"hm-1126b", d:"2026-11-26", s:"09:00", cat:"sight", t:"트레비 분수", places:["트레비 분수"], lines:["예약 필요"] },
  { id:"hm-1126c", d:"2026-11-26", s:"10:00", cat:"sight", t:"판테온", places:["판테온 로마"], lines:["예약 필요"] },
  { id:"hm-1126d", d:"2026-11-26", s:"11:00", cat:"sight", t:"나보나 광장", places:["나보나 광장"] },
  { id:"hm-1126e", d:"2026-11-26", s:"12:00", cat:"sight", t:"스페인 계단", places:["스페인 계단"] },
  { id:"hm-1126f", d:"2026-11-26", s:"13:00", cat:"food", meal:"lunch", t:"Osteria da Fortunata - Pantheon",
    places:["Osteria da Fortunata Pantheon Roma"] },
  { id:"hm-1126g", d:"2026-11-26", s:"14:00", cat:"food", meal:"snack", t:"Giolitti",
    places:["Giolitti Roma"], lines:["젤라또"] },
  { id:"hm-1126h", d:"2026-11-26", s:"15:00", cat:"food", meal:"drink", t:"Dar Filettaro a Santa Barbara",
    places:["Dar Filettaro a Santa Barbara Roma"], lines:["대구튀김 & 맥주"] },
  { id:"hm-1126i", d:"2026-11-26", s:"19:00", cat:"food", meal:"dinner", t:"저녁" },
  { id:"hm-1126j", d:"2026-11-26", s:"21:00", cat:"food", meal:"drink", t:"마트에서 장보고 2차" },
  /* 11.27 피렌체 */
  { id:"hm-1127a", d:"2026-11-27", s:"11:00", cat:"food", meal:"cafe", t:"Caffè Gilli",
    places:["Caffè Gilli Firenze"] },
  { id:"hm-1127b", d:"2026-11-27", s:"12:00", cat:"food", meal:"lunch", t:"Bottega di Fattoria - Trattoria Toscana",
    marks:["booked"], places:["Bottega di Fattoria Trattoria Toscana Firenze"],
    lines:["12시 2명 예약완료", "또는 NUTI Il Grande Nuti Trattoria"] },
  { id:"hm-1127c", d:"2026-11-27", s:"13:00", cat:"food", meal:"drink", t:"View on Art Rooftop Cocktail Bar",
    places:["View on Art Rooftop Cocktail Bar Firenze"] },
  { id:"hm-1127d", d:"2026-11-27", s:"14:15", cat:"sight", t:"두오모 쿠폴라", marks:["booked"],
    places:["Cupola del Brunelleschi Firenze"], lines:["14:15 쿠폴라 예약 완료"] },
  { id:"hm-1127e", d:"2026-11-27", s:"15:00", cat:"food", meal:"cafe", t:"Vivoli",
    places:["Vivoli Firenze"], lines:["피스타치오 커피"] },
  { id:"hm-1127f", d:"2026-11-27", s:"16:00", cat:"sight", t:"베키오 궁전 전망대 · 우피치 미술관",
    places:["베키오 궁전", "우피치 미술관"] },
  { id:"hm-1127g", d:"2026-11-27", s:"17:00", cat:"sight", t:"미켈란젤로 언덕", places:["미켈란젤로 광장 피렌체"] },
  { id:"hm-1127h", d:"2026-11-27", s:"18:00", cat:"shop", t:"피렌체 쇼핑" },
  { id:"hm-1127i", d:"2026-11-27", s:"19:00", cat:"food", meal:"dinner", t:"Trattoria Dalloste", marks:["booked"],
    places:["Trattoria Dalloste Firenze"], lines:["19시 2명 예약완료 (The Fork 앱)"] },
  { id:"hm-1127j", d:"2026-11-27", s:"19:00", cat:"food", meal:"dinner", t:"Trattoria Zà Zà", marks:["booked"],
    places:["Trattoria Zà Zà Firenze"], lines:["19시 2명 예약완료"] },
  { id:"hm-1127k", d:"2026-11-27", s:"20:00", cat:"food", meal:"drink", t:"Buca San Giovanni Frigest",
    places:["Buca San Giovanni Firenze"], lines:["두오모 성당 야경 보면서 와인 한잔"] },
  /* 11.28 피렌체 → 체르마트 */
  { id:"hm-1128a", d:"2026-11-28", s:"07:00", cat:"food", meal:"breakfast", t:"All'Antico Vinaio",
    places:["All'Antico Vinaio Firenze"], lines:["아침 샌드위치"] },
  { id:"hm-1128b", d:"2026-11-28", s:"09:00", e:"15:00", cat:"move", mode:"other", t:"피렌체 → 밀라노 → 체르마트",
    lines:["15:00 체르마트 도착 예상"] },
  { id:"hm-1128c", d:"2026-11-28", s:"16:00", cat:"stay", t:"알펜리조트 체크인",
    places:["알펜리조트 체르마트"], lines:["근처 3분 거리에 마트 — 토블론 초콜릿 구매"] },
  { id:"hm-1128d", d:"2026-11-28", s:"17:00", cat:"sight", t:"반호프슈트라세 산책",
    places:["Bahnhofstrasse Zermatt"] },
  { id:"hm-1128e", d:"2026-11-28", s:"18:00", cat:"shop", t:"쿱마트 장보기",
    places:["Coop Zermatt"], lines:["쿱마트는 20시까지"] },
  { id:"hm-1128f", d:"2026-11-28", s:"19:00", cat:"food", meal:"dinner", t:"저녁" },
  { id:"hm-1128g", d:"2026-11-28", s:"20:00", cat:"etc", t:"수영장 · 루프탑 자쿠지",
    lines:["실내 수영장, 실내 자쿠지, 루프탑 자쿠지 (07:00–22:00)"] },
  /* 11.29 체르마트 — 고르너그라트 */
  { id:"hm-1129a", d:"2026-11-29", s:"06:00", cat:"sight", t:"일출 — 황금 호른 보기",
    map:"https://www.google.com/maps?q=46.019271,7.748542",
    lines:["뷰포인트 46° 1' 9.3756\" N 7° 44' 54.7512\" E", "또는 키르히다리"] },
  { id:"hm-1129b", d:"2026-11-29", s:"08:00", cat:"food", meal:"breakfast", t:"호텔 조식",
    lines:["주문 가능한 에그 메뉴 — 알펜 리조트 스페셜 추천"] },
  { id:"hm-1129c", d:"2026-11-29", s:"09:00", cat:"move", mode:"walk", t:"조식 후 역으로 이동" },
  { id:"hm-1129d", d:"2026-11-29", s:"10:00", cat:"sight", t:"고르너그라트 전망대",
    places:["고르너그라트"],
    lines:["체르마트 → 고르너그라트 (열차)", "고르너그라트 → 로텐보덴역 (열차)",
           "로텐보덴역 → 리펠제 호수 → 리펠베르크역 (하이킹 — 당일 날씨 보고 결정)",
           "리펠베르크역 → 체르마트 (열차)",
           "스위스 패스 있으면 반값 · 입구 쪽 오른편 창가에 앉아야 마테호른이 잘 보임",
           "점심은 피크닉 — 마트에서 장봐서 도시락"] },
  { id:"hm-1129e", d:"2026-11-29", s:"14:00", cat:"sight", t:"체르마트 마을 산책",
    places:["Hinterdorf Zermatt", "Kirchbrücke Zermatt", "Fuchs Bakery Zermatt"],
    lines:["구시가지 힌터도르프 — 오래된 목조 가옥", "키르히브뤼케 — 전망 포인트",
           "쿱마트 장보기", "Fuchs Bakery & Cafe — 맛있는 빵집"] },
  { id:"hm-1129f", d:"2026-11-29", s:"18:00", cat:"food", meal:"dinner", t:"Restaurant Pinte", marks:["booked"],
    places:["Restaurant Pinte Zermatt"], lines:["18시 예약완료", "베이컨 & 에그 뢰스티 (25프랑) · 라클렛"] },
  { id:"hm-1129g", d:"2026-11-29", s:"20:00", cat:"etc", t:"수영장 · 루프탑 자쿠지",
    lines:["실내 수영장, 실내 자쿠지, 루프탑 자쿠지 (07:00–22:00)"] },
  { id:"hm-1129h", d:"2026-11-29", cat:"food", meal:"drink", t:"Brown Cow Pub",
    places:["Brown Cow Pub Zermatt"], lines:["맥주"] },
  /* 11.30 체르마트 → 그린델발트 */
  { id:"hm-1130a", d:"2026-11-30", s:"08:00", cat:"food", meal:"breakfast", t:"호텔 조식" },
  { id:"hm-1130b", d:"2026-11-30", s:"09:30", cat:"move", mode:"other", t:"그린델발트로 이동",
    lines:["체크아웃 후 기차역으로", "체르마트 → 비스프(Visp) → 슈피츠(Spiez) → 인터라켄 오스트 → 그린델발트"] },
  /* 12.1 · 12.2 그린델발트 */
  { id:"hm-1201a", d:"2026-12-01", s:"09:00", cat:"sight", t:"융프라우", places:["융프라우요흐"], lines:["VIP 패스 구매"] },
  { id:"hm-1202a", d:"2026-12-02", s:"09:00", cat:"sight", t:"피르스트", places:["피르스트 그린델발트"],
    lines:["플라이어 · 글라이더"] },
  /* 12.3 파리 */
  { id:"hm2-1203a", d:"2026-12-03", s:"19:00", cat:"sight", t:"바토무슈 (야경)", places:["Bateaux Mouches Paris"],
    lines:["센 강 야경 크루즈"] }
];

/* 이미 불러간 일정을 계획표 개정판에 맞추는 손질. 불러온 뒤 한 글자도 안 고친 줄만 건드린다 —
   고쳐 쓰고 있는 것은 그대로 둔다. was(지금 그 줄)가 참이면 to로 바꾸고, to가 null이면 지운다. */
function oldBooked(i){ return !i.marks && /^예약\s*(완료|확정)$/.test(String(i.tag || "").trim()); }
export var SEED_REVISIONS = {
  "items/hm-1124a": { was: function(i){ return i.title === "Regoli Pasticceria" && i.s === "10:00"; }, to: { s: "13:00" } },
  "items/hm-1124b": { was: function(i){ return i.title === "콜로세움 · 포로 로마노 · 팔라티노 언덕" && i.s === "10:30"; }, to: null },
  "items/hm-1124d": { was: function(i){ return i.title === "카페" && i.s === "13:00"; }, to: null },
  "items/hm-1124e": { was: function(i){ return i.title === "트라스테베레 산책" && i.s === "14:00"; }, to: null },
  /* 계획표에서 노란 칸 = 예약 확정. 처음엔 태그에 적었다 — 이제 표시(marks)다. 태그가 비어 있던
     줄은 표시만 달고, '예약 확정 · 예약완료' 태그였던 줄은 태그를 비우고 표시로 옮긴다. */
  "items/hm-1124f": { was: function(i){ return i.title === "스냅 촬영" && !i.tag && !i.marks; }, to: { marks: ["booked"] } },
  "items/hm-1125a": { was: function(i){ return i.title === "바티칸 투어" && !i.tag && !i.marks; }, to: { marks: ["booked"] } },
  "items/hm-1125e": { was: function(i){ return i.title === "야경 투어" && !i.tag && !i.marks; }, to: { marks: ["booked"] } },
  "items/hm-1125b": { was: oldBooked, to: { tag: null, marks: ["booked"] } },
  "items/hm-1127b": { was: oldBooked, to: { tag: null, marks: ["booked"] } },
  "items/hm-1127d": { was: oldBooked, to: { tag: null, marks: ["booked"] } },
  "items/hm-1127i": { was: oldBooked, to: { tag: null, marks: ["booked"] } },
  "items/hm-1127j": { was: oldBooked, to: { tag: null, marks: ["booked"] } },
  "items/hm-1129f": { was: oldBooked, to: { tag: null, marks: ["booked"] } }
};
var SEED_SHOPS = [];
var SEED_FLIGHTS = [];   /* 항공편은 일정(SEED_ITEMS)에 있다 */
/* 예약된 숙소. 묵는 밤으로 적혀 온 것을 체크인–체크아웃으로 옮겨 적었다. */
var SEED_STAYS = [
  { id:"st1", name:"비밀의 안뜰 - 트라스테베레", area:"이탈리아 · 로마",
    period:"11.23 (월) – 11.27 (금) · 4박" },
  { id:"st2", name:"Hotel Ester", area:"이탈리아 · 피렌체",
    period:"11.27 (금) – 11.28 (토) · 1박" },
  { id:"st3", name:"알펜리조트", area:"스위스 · 체르마트",
    period:"11.28 (토) – 11.30 (월) · 2박" },
  { id:"st4", name:"벨베데르", area:"스위스 · 그린델발트",
    period:"11.30 (월) – 12.3 (목) · 3박" },
  { id:"st5", name:"풀만", area:"프랑스 · 파리",
    period:"12.3 (목) – 12.5 (토) · 2박" }
];
var SEED_BOOKS = [
  { id:"k1", name:"좌석 · 가는 편 KE931", when:"11.23 (월)",
    detail:"KIM MINWOO 36F · KIM SOYEONG 36E" },
  { id:"k2", name:"좌석 · 오는 편 KE5902", when:"12.05 (토)",
    detail:"KIM MINWOO 32D · KIM SOYEONG 32E" }
];
var SEED_PACK = [
  "여권", "항공권 (모바일)", "유로 현금", "신용카드",
  "유럽 어댑터 (C타입)", "보조배터리", "충전기 · 케이블",
  "우산", "상비약", "캐리어 여유 공간"
];

export function seedId(){ return SEED_TRIP.id; }

export function seedTrip(){
  return newTrip({
    id: SEED_TRIP.id, emoji: SEED_TRIP.emoji, city: SEED_TRIP.city, country: SEED_TRIP.country,
    start: SEED_TRIP.start, end: SEED_TRIP.end,
    dayThemes: Object.assign({}, SEED_THEMES),
    dayRoutes: JSON.parse(JSON.stringify(SEED_ROUTES)),
    items: SEED_ITEMS.map(function(s){
      return {
        id: s.id, dayDate: s.d, s: s.s, e: s.e || null, cat: s.cat, meal: s.meal || null,
        mode: s.mode || null, title: s.t, emo: s.emo || "", tag: s.tag || null, marks: (s.marks || []).slice(),
        places: (s.places || []).slice(), lines: (s.lines || []).slice(),
        mapUrl: s.map || null, buys: []
      };
    }),
    shops: SEED_SHOPS.map(function(s){
      return {
        id: s.id, dayDate: s.d, time: s.time, area: s.area, name: s.name, map: s.map,
        items: s.items.map(function(t){ return { id: uid("i"), text: t, got: false }; })
      };
    }),
    flights: SEED_FLIGHTS.map(function(x){ return Object.assign({}, x); }),
    stays: SEED_STAYS.map(function(x){ return Object.assign({ room: "", memo: "", perks: [] }, x); }),
    books: SEED_BOOKS.map(function(x){ return Object.assign({}, x); }),
    /* 아이디가 매번 달라지면 "이미 들어와 있는지"를 알 수 없다. 씨앗은 늘 같다. */
    packList: SEED_PACK.map(function(t, i){ return { id: "pk" + (i + 1), text: t, on: false, ord: i }; })
  });
}

/* 고를 수 있는 분류는 CAT_ORDER다. CAT에는 예전에 쓰던 것(항공 · 자유 · 준비)도
   남아 있다 — 이미 그렇게 저장된 일정이 그대로 보여야 하기 때문이다. */
export var CAT = {
  food:  { label:"식사", color:"var(--c-food)" },
  sight: { label:"관광", color:"var(--c-sight)" },
  shop:  { label:"쇼핑", color:"var(--c-shop)" },
  move:  { label:"이동", color:"var(--c-move)" },
  stay:  { label:"숙소", color:"var(--c-stay)" },
  etc:   { label:"기타", color:"var(--c-etc)" },

  air:   { label:"항공", color:"var(--c-air)" },
  free:  { label:"자유", color:"var(--c-free)" },
  todo:  { label:"준비", color:"var(--c-todo)" }
};
/* 고를 수 있는 분류. '기타'는 걷어냈다 — 분류는 안 골라도 된다. 예전에 기타로 저장된 일정은 CAT에 남아 있어 그대로 보인다. */
export var CAT_ORDER = ["food","sight","shop","move","stay"];
/* 이동은 무엇으로 가는지까지 적는다. 항공기는 정보 탭의 항공 칸에도 선다. */
export var MODES = [
  { key:"walk", label:"도보" }, { key:"bus", label:"버스" }, { key:"subway", label:"지하철" }, { key:"train", label:"기차" },
  { key:"taxi", label:"택시" }, { key:"car", label:"자차(렌트)" }, { key:"plane", label:"항공기" }, { key:"other", label:"기타" }
];
export var MODE_LABEL = { plane:"항공기", bus:"버스", subway:"지하철", train:"기차", taxi:"택시", car:"자차(렌트)", walk:"도보", other:"기타" };
/* 이동 수단마다의 대표 이모티콘 — 편집 창에서 수단을 고르면 아이콘 칸이 비어 있을 때 이것으로 채운다. */
export var MODE_EMO = { plane:"✈️", bus:"🚌", subway:"🚇", train:"🚆", taxi:"🚕", car:"🚗", walk:"🚶" };
/* 숙소의 소분류 — 이동의 수단처럼 `mode` 칸에 적는다 */
export var STAY_KINDS = [ { key:"checkin", label:"체크인" }, { key:"checkout", label:"체크아웃" } ];
export var STAY_KIND_LABEL = { checkin:"체크인", checkout:"체크아웃" };
/* 줄의 소분류 글자 — 식사는 끼니, 이동은 수단, 숙소는 체크인 · 체크아웃 */
export function subLabel(it){
  if (!it) return "";
  if (it.cat === "food") return MEAL_LABEL[it.meal] || "";
  if (it.cat === "move") return MODE_LABEL[it.mode] || "";
  if (it.cat === "air") return "항공기";
  if (it.cat === "stay") return STAY_KIND_LABEL[it.mode] || "";
  return "";
}
/* 알약에 적는 글자: 대분류 · 소분류. 분류를 안 골랐으면 비어 있다. */
export function catBadgeText(it){
  if (!it || !CAT[it.cat]) return "";
  var base = it.cat === "air" ? CAT.move.label : CAT[it.cat].label, sub = subLabel(it);
  return sub ? base + " · " + sub : base;
}
/* 항공기로 가는 이동 — 예전 분류 '항공'도 같은 것이다 */
export function isFlight(it){ return it && (it.cat === "air" || (it.cat === "move" && it.mode === "plane")); }
/* 줄에 다는 표시 셋. 손으로 적는 태그와는 따로다 — 화면에서도 이 셋이 먼저, 색도 다르다.
   현금과 카드는 둘 중 하나만 쓴다. */
export var MARKS = [
  { key:"booked", label:"예약 확정", icon:"check" },
  { key:"cash",   label:"현금 Only", icon:"cash" },
  { key:"card",   label:"카드 Only", icon:"card" }
];
export function marksOf(it){
  var have = (it && it.marks) || [];
  return MARKS.filter(function(m){ return have.indexOf(m.key) >= 0; });
}
/* 예전에는 예약 확정을 태그에 글자로 적었다 — 읽을 때 표시로 옮긴다 */
var OLD_BOOKED = /^예약\s*(완료|확정)$/;
function normItem(it){
  if (OLD_BOOKED.test(String(it.tag || "").trim())){
    it.tag = null;
    if (!Array.isArray(it.marks)) it.marks = ["booked"];
    else if (it.marks.indexOf("booked") < 0) it.marks = it.marks.concat("booked");
  }
  if (!Array.isArray(it.marks)) it.marks = [];
  return it;
}
export var MEALS = [
  { key:"all", label:"전체" }, { key:"breakfast", label:"아침" }, { key:"lunch", label:"점심" },
  { key:"dinner", label:"저녁" }, { key:"snack", label:"간식" },
  { key:"drink", label:"술" }, { key:"cafe", label:"카페" }
];
export var MEAL_LABEL = { breakfast:"아침", lunch:"점심", dinner:"저녁", snack:"간식",
                          drink:"술", cafe:"카페" };

/* ---------- time ---------- */
/* Every clock on screen is the one you are travelling by: the times are
   written down as they were given, and the device clock reads them as is. */
export function mins(hhmm){
  if (!hhmm) return null;
  var p = String(hhmm).split(":");
  return (+p[0]) * 60 + (+p[1]);
}
/* 시계는 5분 단위로 돌린다. 1분을 고르게 하면 아무도 고르지 않고, 적어둔 시간도
   10:07처럼 쓸데없이 정확해진다. */
export function hhmm(m){
  m = Math.max(0, Math.min(24 * 60 - 5, Math.round(m)));
  return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
}
export function step5(v){
  var m = mins(v);
  return m === null ? "" : hhmm(Math.round(m / 5) * 5);
}
export function isoOf(d){
  return d.getFullYear() + "-" + String(d.getMonth()+1).padStart(2,"0") + "-" + String(d.getDate()).padStart(2,"0");
}
export function fmtMD(iso){ var p = iso.split("-"); return (+p[1]) + "." + (+p[2]); }
export function dowOf(iso){ return DOW[new Date(iso + "T00:00:00").getDay()]; }
export function todayISO(){ return isoOf(new Date()); }
export function dayDiff(a, b){ return Math.round((new Date(a + "T00:00:00") - new Date(b + "T00:00:00")) / 86400000); }
export function nowMins(){ var d = new Date(); return d.getHours() * 60 + d.getMinutes(); }

/* ---------- reading the plan ---------- */
export function trip(){ return Plan.cur(); }
export function isPinned(t){ return (+t.pin || 0) > 0; }

/* 핀을 꽂은 여행이 꽂은 순서대로 맨 위에, 그 아래로 다가오는 여행이 임박한
   순서대로, 지난 여행은 최근 다녀온 것부터. */
export function tripsForList(){
  var today = todayISO();
  var pinned = [], soon = [], past = [];
  Plan.trips.forEach(function(t){
    if (isPinned(t)) pinned.push(t);
    else if (dayDiff(t.end, today) >= 0) soon.push(t);
    else past.push(t);
  });
  pinned.sort(function(a, b){ return (+a.pin) - (+b.pin) || a.start.localeCompare(b.start); });
  soon.sort(function(a, b){ return a.start.localeCompare(b.start); });
  past.sort(function(a, b){ return b.end.localeCompare(a.end); });
  return pinned.concat(soon, past);
}
export function pinnedTrips(){ return tripsForList().filter(isPinned); }
export function tripDaysOf(t){
  var out = [], guard = 0;
  var d = new Date(t.start + "T00:00:00"), end = new Date(t.end + "T00:00:00");
  while (d <= end && guard++ < 60){
    var iso = isoOf(d);
    out.push({ date: iso, dow: dowOf(iso), theme: t.dayThemes[iso] || "", route: t.dayRoutes[iso] || [] });
    d.setDate(d.getDate() + 1);
  }
  if (!out.length){
    out.push({ date: t.start, dow: dowOf(t.start), theme: t.dayThemes[t.start] || "", route: t.dayRoutes[t.start] || [] });
  }
  return out;
}
export function tripDays(){ var t = trip(); return t ? tripDaysOf(t) : []; }
export function nightsOf(t){
  var n = dayDiff(t.end, t.start);
  return n > 0 ? n + "박 " + (n + 1) + "일" : "당일";
}
export function nightsLabel(){ var t = trip(); return t ? nightsOf(t) : ""; }
/* D-7 / 여행 중 / 다녀옴 — one label, used by both the list and the header. */
export function tripStatus(t){
  var d = dayDiff(t.start, todayISO()), back = dayDiff(t.end, todayISO());
  if (d > 0) return { kind:"soon", label:"D-" + d };
  if (d === 0) return { kind:"live", label:"오늘 출발" };
  if (back >= 0) return { kind:"live", label:"여행 중 " + (1 - d) + "일차" };
  return { kind:"past", label:"다녀옴" };
}
export function spanLabel(m){
  if (m <= 1) return "곧";
  if (m < 60) return m + "분";
  var h = Math.floor(m / 60), r = m % 60;
  return r ? h + "시간 " + r + "분" : h + "시간";
}
/* An item shows an emoji only if one was actually set on it. */
export function emoPrefix(it){ return it.emo ? it.emo + " " : ""; }
/* 시간 미정이 맨 위, 그 다음이 시계 순. */
export function byStart(a, b){
  var x = mins(a.s), y = mins(b.s);
  if (x === null || y === null) return x === y ? 0 : (x === null ? -1 : 1);
  return x - y;
}
/* "11.23" 같은 날짜를 이 여행의 해에 맞춰 읽는다. 해가 바뀌는 여행이면 다음 해로. */
function mdToIso(text, t){
  var m = /(\d{1,2})\.(\d{1,2})/.exec(text || "");
  if (!m || !t) return "";
  var y = +t.start.slice(0, 4), mo = +m[1], d = +m[2];
  if (mo < +t.start.slice(5, 7)) y++;
  return y + "-" + String(mo).padStart(2, "0") + "-" + String(d).padStart(2, "0");
}
function flightToItem(f, t){
  var times = (f.detail || "").match(/\b\d{1,2}:\d{2}\b/g) || [];
  var s = times[0] || null;
  /* 도착이 출발보다 이르면 다음 날 도착이다 (overnight) — 그래도 끝 시각이다 */
  var e = times[1] || null;
  var kind = String(f.label || "").split("·")[0].trim();
  return {
    dayDate: mdToIso(f.label, t) || mdToIso(f.detail, t) || t.start,
    s: s, e: e, cat: "move", mode: "plane", emo: "✈️",
    title: [f.airline, f.no].filter(Boolean).join(" ") || "항공편",
    places: [], lines: [kind, f.detail].filter(Boolean)
  };
}
function shopToItem(sh, t){
  return {
    dayDate: sh.dayDate || t.start, s: sh.time || null, cat: "shop",
    title: sh.name || "쇼핑", places: [sh.map || sh.name].filter(Boolean),
    lines: sh.area ? [sh.area] : [], buys: (sh.items || []).slice()
  };
}

/* 숙소는 이름 · 지역 · 타입(room) · 기간(period) · 메모(memo)다. 예전에는 기간과 메모가
   detail 한 칸에 섞여 있었다 — 두 날짜가 보이면 기간이고, 아니면 메모로 가른다.
   읽을 때만 가르고 저장은 고칠 때 새 모양으로 간다. */
/* 숙소에 달아둘 수 있는 시설. 메모와는 따로 모은다. */
/* 옷의 종류 — 착장에 더할 때 고르는 순서이기도 하다(착장 안에서는 이 순서로 선다). 이모티콘은 사진 없는 옷의 얼굴이다. */
export var CLOTH_KINDS = [
  { key:"outer", label:"아우터", ico:"w-outer" }, { key:"top", label:"상의", ico:"w-top" }, { key:"inner", label:"이너", ico:"w-inner" },
  { key:"bottom", label:"하의", ico:"w-bottom" }, { key:"shoes", label:"신발", ico:"w-shoes" }, { key:"bag", label:"가방", ico:"w-bag" },
  { key:"acc", label:"액세서리", ico:"w-glasses" }, { key:"sleep", label:"잠옷", ico:"w-sleep" },
  { key:"sport", label:"운동복", ico:"w-sport" }, { key:"swim", label:"수영복", ico:"w-swim" },
  { key:"etc", label:"기타", ico:"w-socks" }
];
export var CLOTH_OF = {};
CLOTH_KINDS.forEach(function(k, i){ CLOTH_OF[k.key] = Object.assign({ i: i }, k); });
/* 소분류 — 고르지 않아도 된다(목걸이는 그냥 액세서리, 수영복도 그냥 수영복). 그림은 소분류가 있으면 그것.
   그림은 이모티콘이 아니라 모두 같은 굵기 · 같은 칸으로 그린 선 아이콘(ICONS의 w-*)이다 — 이모티콘은 기기마다 모양 · 크기가 제각각이다.
   잠옷은 상하의를 그림으로 가르지 않는다. 수영복은 남자 수영복처럼 — 상의는 래시가드, 하의는 수영 반바지.
   저장은 종류와 한 칸(entries.tag = "acc.hat") — 새 칸이 없다. */
export var CLOTH_PARTS = {
  acc:   [{ key:"sunglasses", label:"선글라스", ico:"w-glasses" }, { key:"hat", label:"모자", ico:"w-hat" }, { key:"belt", label:"벨트", ico:"w-belt" },
          { key:"necklace", label:"목걸이", ico:"w-necklace" }, { key:"ring", label:"반지", ico:"w-ring" }, { key:"etc", label:"기타", ico:"w-glasses" }],
  sleep: [{ key:"top", label:"상의", ico:"w-sleep" }, { key:"bottom", label:"하의", ico:"w-sleep" }],
  swim:  [{ key:"top", label:"상의", ico:"w-rash" }, { key:"bottom", label:"하의", ico:"w-swim" }]
};
export function clothPart(kind, part){
  var list = CLOTH_PARTS[kind] || [];
  for (var i = 0; i < list.length; i++) if (list[i].key === part) return Object.assign({ i: i + 1 }, list[i]);
  return null;
}
/* 고를 수 없게 된 예전 종류 — 그렇게 저장된 옷 · 칸이 그대로 보여야 해서 이름만 남긴다(가져갈 옷에서는 기타에 모인다). */
CLOTH_OF.dress = { key:"dress", label:"원피스", ico:"w-dress", i: 2.5, old: true };
/* 고르는 자리(가져갈 옷의 무리 · 고르는 창)에서의 종류 — 예전 종류는 기타로 */
export function wearKind(k){ return CLOTH_OF[k] && !CLOTH_OF[k].old ? k : "etc"; }
/* 숙소를 예약한 곳 — 고르는 줄의 선택지. 여기 없는 곳은 '기타'로 직접 적는다(적은 글이 그대로 저장된다). */
export var PLATFORMS = ["아고다", "부킹닷컴", "호텔스닷컴", "익스피디아", "트립닷컴", "에어비앤비", "야놀자", "여기어때", "공식 홈페이지"];
export var AMENITIES = ["조식", "피트니스", "수영장", "대욕탕(온천)", "사우나", "세탁"];
function normStay(st){
  if (st.period === undefined){
    var d = st.detail || "";
    var dated = (String(d).match(/\d{1,2}\.\d{1,2}/g) || []).length >= 2;
    st.period = dated ? d : "";
    st.memo = st.memo !== undefined ? st.memo : (dated ? "" : d);
  }
  delete st.detail;
  st.room = st.room || "";
  st.memo = st.memo || "";
  st.mapUrl = st.mapUrl || "";
  st.inAt = st.inAt || "";      /* 체크인 · 체크아웃 예상 시간 "HH:MM" */
  st.outAt = st.outAt || "";
  st.platform = st.platform || "";   /* 예약 플랫폼(아고다 · 부킹닷컴 …) — 준비 탭에만 보인다 */
  /* 시설이 메모 한 줄로 적혀 있던 때(바로 앞 모양)의 것은 시설로 옮겨 읽는다 */
  if (!Array.isArray(st.perks)){
    var rows = st.memo.split("\n").map(function(x){ return x.trim(); }).filter(Boolean);
    st.perks = rows.filter(function(x){ return AMENITIES.indexOf(x) >= 0; });
    st.memo = rows.filter(function(x){ return AMENITIES.indexOf(x) < 0; }).join("\n");
  }
  return st;
}
/* 체크인 · 체크아웃을 날짜로 — 기간 글자에서 읽는다. 못 읽으면 null. */
export function stayDates(st, t){
  t = t || trip();
  var both = String((st && st.period) || "").match(/\d{1,2}\.\d{1,2}/g) || [];
  if (both.length < 2 || !t) return null;
  var a = mdToIso(both[0], t), b = mdToIso(both[1], t);
  return a && b ? { a: a, b: b } : null;
}
/* "11.28 (토) – 11.30 (월) · 2박" */
export function periodText(a, b){
  var n = dayDiff(b, a);
  return fmtMD(a) + " (" + dowOf(a) + ") – " + fmtMD(b) + " (" + dowOf(b) + ")" + (n > 0 ? " · " + n + "박" : "");
}

/* 그날 밤 묵는 숙소. 체크인한 밤부터 체크아웃 전날 밤까지가 그 숙소다.
   기간을 못 읽으면 없는 것으로 친다. */
export function stayOn(date){
  var t = trip(), hit = null;
  if (!t) return null;
  (t.stays || []).forEach(function(st){
    if (hit) return;
    var r = stayDates(st, t);
    if (r && date >= r.a && date < r.b) hit = st;
  });
  return hit;
}

/* 일정 탭에 서는 숙소의 줄 — 체크인하는 날과 체크아웃하는 날에 한 줄씩. 숙소는 정보 탭의 것 하나뿐이고(같은 입력 폼),
   일정 탭은 그것을 그날에 세워 보여줄 뿐이다. 예상 시간(inAt · outAt)이 없으면 시간 미정으로 그날 맨 앞에 선다. */
export function stayRowsOn(date){
  var t = trip(), out = [];
  if (!t) return out;
  ordered(t.stays).forEach(function(st){
    var r = stayDates(st, t);
    if (!r) return;
    if (r.a === date) out.push({ stay: st, kind: "checkin", at: st.inAt || "" });
    if (r.b === date) out.push({ stay: st, kind: "checkout", at: st.outAt || "" });
  });
  return out;
}

/* 그날의 날씨 기록(지나간 날만 있다). 없으면 null. */
export function weatherOf(date){
  var t = trip();
  if (!t) return null;
  return (t.wx || []).filter(function(w){ return w.date === date; })[0] || null;
}

/* 그날 체크아웃하는 숙소 — 떠나는 날 아침에는 간밤에 묵은 곳이 그 숙소다. */
export function stayLeaving(date){
  var t = trip(), hit = null;
  if (!t) return null;
  (t.stays || []).forEach(function(st){
    if (hit) return;
    var r = stayDates(st, t);
    if (r && r.b === date) hit = st;
  });
  return hit;
}

/* 한 분류의 일정 전부, 날짜 순으로. 일정 탭에 적은 것이 그 탭에서도 보이게 하는 데 쓴다. */
export function itemsOfCat(cat){
  var t = trip();
  if (!t) return [];
  return t.items.filter(function(i){ return i.cat === cat; })
    .sort(function(a, b){ return a.dayDate.localeCompare(b.dayDate) || byStart(a, b); });
}
/* 시각이 적힌 가게 — 일정 탭의 시간표에도 함께 선다. */
export function shopsOn(date){
  var t = trip();
  if (!t) return [];
  return t.shops.filter(function(sh){ return sh.dayDate === date && sh.time; });
}
export function itemsOn(date){
  return trip().items.filter(function(i){ return i.dayDate === date; }).sort(byStart);
}
/* The timeline is a clock, so only items with a time belong on it. An item
   without one is a candidate — it lives in 음식, at the top of its day. */
export function timedOn(date){
  return itemsOn(date).filter(function(i){ return !!i.s; });
}
/* 끝이 시작보다 이르면 다음 날 끝난다. 밤을 넘는 비행이 그렇다. */
export function overnight(it){
  return !!(it && it.s && it.e && mins(it.e) < mins(it.s));
}
/* "14:05–19:35", 다음 날 끝나면 "15:05–11:15 +1" */
export function spanOf(it){
  if (!it || !it.s) return "";
  return it.s + (it.e ? "–" + it.e + (overnight(it) ? " +1" : "") : "");
}

export function currentPair(){
  var days = tripDays(), today = todayISO(), di = -1;
  if (!days.length) return null;
  days.forEach(function(d, i){ if (d.date === today) di = i; });
  if (di < 0) return null;
  var list = timedOn(days[di].date), n = nowMins(), cur = null, next = null, from = null, to = null;
  for (var i = 0; i < list.length; i++){
    var s = mins(list[i].s), e = list[i].e ? mins(list[i].e) : null;
    if (e !== null && e < s) e = 24 * 60;          /* 다음 날 끝나는 것은 오늘 내내 */
    if (e === null){
      for (var j = i + 1; j < list.length; j++){
        var ns = mins(list[j].s);
        if (ns > s){ e = ns; break; }
      }
      if (e === null) e = s + 90;
    }
    if (!cur && n >= s && n < e){ cur = list[i]; from = s; to = e; }
    if (!next && s > n) next = list[i];
  }
  return { dayIndex: di, current: cur, next: next, from: from, to: to, now: n };
}

/* ---------- the plan itself ---------- */
export function metaOf(t){
  return { pin: +t.pin || 0, title: t.title || "", emoji: t.emoji || "", city: t.city,
           country: t.country || "", start: t.start, end: t.end };
}

/* 제목과 여행지는 서로를 대신하지 않는다. 이름은 제목이고, 어디로 가는지는
   그 아래에 따로 선다 — 둘 다 적혀 있으면 둘 다 보인다.
   (제목 없이 만들어둔 여행은 여행지가 이름 자리에 서고, 아래에서는 빠진다.) */
export function tripName(t){
  return (t && (t.title || t.city)) || "이름 없는 여행";
}
export function tripPlace(t){
  return t && t.title && t.city ? t.city : "";
}
export function bodyOf(rec){
  var body = Object.assign({}, rec);
  delete body.id;
  return body;
}
export function byOrd(a, b){
  return (a.ord || 0) - (b.ord || 0) || String(a.id).localeCompare(String(b.id));
}
export function ordered(list){ return (list || []).slice().sort(byOrd); }

/* The stored documents are the truth; trips are a reading of them. */
function modelFrom(map){
  var trips = {};
  function slot(id){ return trips[id] || (trips[id] = { t: newTrip({ id: id }), meta: false }); }
  Object.keys(map).forEach(function(path){
    var body = map[path];
    if (!body || path.indexOf(ROOT + "/") !== 0) return;
    var p = path.slice(ROOT.length + 1).split("/");
    var here = slot(p[0]), t = here.t;
    if (p.length === 1){
      if (!body.city) return;
      Object.assign(t, metaOf(body));
      here.meta = true;
    } else if (p[1] === "days" && p[2]){
      if (body.theme) t.dayThemes[p[2]] = body.theme;
      if (body.route && body.route.length) t.dayRoutes[p[2]] = body.route;
    } else if (p[1] === "attach" && p[2]){
      var a = Object.assign({ id: p[2] }, body);
      (t.attach[a.itemId] = t.attach[a.itemId] || []).push(a);
    } else if (LISTS.indexOf(p[1]) >= 0 && p[2]){
      var rec = Object.assign({ id: p[2] }, body);
      t[p[1]].push(p[1] === "stays" ? normStay(rec) : p[1] === "items" ? normItem(rec) : rec);
    }
  });
  return Object.keys(trips)
    .filter(function(id){ return trips[id].meta; })
    .map(function(id){ return trips[id].t; });
}

/* 고친 칸이 하나라도 있나. 비어 있음(없음 · null · "" · [])은 모두 같은 것으로 본다 —
   저장하면 null이 되는 칸이 처음엔 없었다는 이유로 '고쳤다'고 하지 않도록. */
function blank(v){ return v === undefined || v === null || v === "" || (Array.isArray(v) && !v.length); }
function sameValue(a, b){ return blank(a) && blank(b) ? true : JSON.stringify(a) === JSON.stringify(b); }
export function changed(was, patch){
  return Object.keys(patch).some(function(k){ return !sameValue(was[k], patch[k]); });
}

export var Plan = {
  trips: [],
  active: null,

  reread(){ this.trips = modelFrom(Store.map); },

  tripById(id){
    var found = null;
    this.trips.forEach(function(t){ if (t.id === id) found = t; });
    return found;
  },
  cur(){ return this.tripById(this.active) || null; },

  /* which trip YOU have open is yours: sharing it would drag everyone else's
     screen along when one person taps a trip */
  open(id){
    this.active = id;
    try{ localStorage.setItem("plan.trip", id); }catch(e){ /* private mode */ }
  },
  lastOpened(){ try{ return localStorage.getItem("plan.trip"); }catch(e){ return null; } },

  path(key){ return ROOT + "/" + this.active + "/" + key; },
  write(path, body){ return Store.write(path, body); },

  /* 지나간 날의 날씨를 한 번 적어 둔다 — 그날이 지나면 예보는 사라지지만 기록은 남는다.
     아이디는 여행과 날짜로 정해진다(wx-<여행>-<날짜>) — 두 사람이 동시에 적어도 한 줄이고, 여행끼리 섞이지 않는다.
     이미 있으면 쓰지 않는다. */
  recordWeather(date, w){
    var t = this.cur();
    if (!t || weatherOf(date)) return false;
    var rec = { id: "wx-" + t.id + "-" + date, date: date, city: w.city || "", hi: w.hi, lo: w.lo, code: w.code };
    t.wx.push(rec);
    this.write(this.path("wx") + "/" + rec.id, bodyOf(rec));
    return true;
  },

  listAdd(key, rec){
    var full = Object.assign({ id: uid("x"), ord: Date.now() }, rec);
    this.cur()[key].push(full);
    this.write(this.path(key) + "/" + full.id, bodyOf(full));
    return full;
  },
  /* 고친 것도 되돌릴 수 있다: 고치기 전의 모습을 쥐고 있다가 그대로 다시 쓴다. */
  listEdit(key, id, patch){
    var self = this, c = this.cur(), next = null, was = null;
    var here = this.path(key) + "/" + id;
    c[key] = c[key].map(function(x){
      if (x.id !== id) return x;
      was = JSON.parse(JSON.stringify(x));
      /* 바뀐 칸이 없으면 쓰지 않는다 — 돌려주는 것이 없으니 '고쳤다'는 말도 나오지 않는다 */
      if (!changed(x, patch)) return x;
      next = Object.assign({}, x, patch);
      return next;
    });
    if (!next) return null;
    this.write(here, bodyOf(next));
    return function(){ self.write(here, bodyOf(was)); };
  },
  /* 줄의 순서를 손으로 바꾼다. `refs`는 화면에 놓인 순서대로의 [{key, id}] — 한 목록일 수도, 한 화면에 섞여 놓인 두 목록
     (메모 탭의 notes · tips)일 수도 있다. `desc`면 큰 ord가 앞이다(새것 먼저 놓는 화면).
     쓰던 ord 값들을 놓인 순서대로 다시 나눠 주므로 자리가 바뀐 줄만 쓴다. 값이 겹쳐 있으면(예전 자료) 새로 매긴다 —
     지금 시각을 끝으로 잡아, 나중에 더하는 것이 여전히 제 끝(목록은 맨 아래, 새것 먼저인 화면은 맨 앞)에 선다.
     바뀐 것이 없으면 null, 아니면 되돌리는 함수. */
  setOrder(refs, desc){
    var self = this, c = this.cur();
    var recs = refs.map(function(r){
      var rec = (c[r.key] || []).filter(function(x){ return x.id === r.id; })[0];
      return rec ? { key: r.key, rec: rec } : null;
    }).filter(Boolean);
    var ords = recs.map(function(r){ return r.rec.ord || 0; }).sort(function(a, b){ return desc ? b - a : a - b; });
    var distinct = ords.every(function(v, i){ return !i || v !== ords[i - 1]; });
    if (!distinct){
      var base = Date.now();
      ords = recs.map(function(_, i){ return desc ? base - i : base - recs.length + 1 + i; });
    }
    var was = [];
    recs.forEach(function(r, i){
      if ((r.rec.ord || 0) === ords[i]) return;
      was.push({ key: r.key, rec: r.rec, ord: r.rec.ord });
      r.rec.ord = ords[i];
      self.write(self.path(r.key) + "/" + r.rec.id, bodyOf(r.rec));
    });
    if (!was.length) return null;
    return function(){
      was.forEach(function(w){
        w.rec.ord = w.ord;
        self.write(self.path(w.key) + "/" + w.rec.id, bodyOf(w.rec));
      });
    };
  },
  /* 지운 것들은 되살릴 수 있게 돌려준다: 부른 쪽이 그 함수를 쥐고 있다가
     "되돌리기"를 누르면 지우기 전 모습 그대로 다시 쓴다. */
  listRemove(key, id){
    var self = this, c = this.cur(), rec = null;
    c[key] = c[key].filter(function(x){
      if (x.id !== id) return true;
      rec = x; return false;
    });
    if (!rec) return null;
    /* 붙어 있던 첨부도 함께 지우고, 되돌리면 함께 돌아온다 — 어느 목록의 것이든 */
    var atts = (c.attach[id] || []).slice();
    var here = this.path(key), attHere = this.path("attach");
    this.write(here + "/" + id, null);
    atts.forEach(function(a){ self.write(attHere + "/" + a.id, null); });
    delete c.attach[id];
    return function(){
      self.write(here + "/" + id, bodyOf(rec));
      atts.forEach(function(a){ self.write(attHere + "/" + a.id, Object.assign(bodyOf(a), { itemId: id })); });
    };
  },

  /* 하루 한 줄과 동선도 지운 것은 지운 것이다 — 되살리는 함수를 돌려준다. */
  setDay(date, patch){
    var self = this, t = this.cur();
    var here = this.path("days") + "/" + date;
    var was = { theme: t.dayThemes[date] || "", route: (t.dayRoutes[date] || []).slice() };
    if (!changed(was, patch)) return null;
    if (patch.theme !== undefined){
      if (patch.theme) t.dayThemes[date] = patch.theme; else delete t.dayThemes[date];
    }
    if (patch.route !== undefined){
      if (patch.route && patch.route.length) t.dayRoutes[date] = patch.route;
      else delete t.dayRoutes[date];
    }
    var theme = t.dayThemes[date] || "", route = t.dayRoutes[date] || [];
    if (!theme && !route.length) this.write(here, null);
    else this.write(here, { theme: theme, route: route });

    return function(){
      /* 저장된 것만 되돌린다. 화면은 다시 읽어 그리므로 그걸로 충분하다. */
      if (!was.theme && !was.route.length) self.write(here, null);
      else self.write(here, { theme: was.theme, route: was.route });
    };
  },

  /* 두 날의 일정을 통째로 맞바꾼다: 그날의 일정(items) · 옛 가게(shops) · 착장(outfits)의 날짜와, 한 줄 요약 · 동선.
     숙소(기간) · 날씨 기록은 날짜 자체의 것이라 그대로 둔다. 첨부는 일정의 id를 따라가므로 저절로 함께 간다.
     바뀐 것이 없으면 null, 아니면 한꺼번에 되돌리는 함수. */
  swapDays(a, b){
    if (!a || !b || a === b) return null;
    var self = this, t = this.cur(), undos = [];
    ["items", "shops", "outfits"].forEach(function(key){
      (t[key] || []).filter(function(x){ return x.dayDate === a || x.dayDate === b; }).forEach(function(x){
        undos.push(self.listEdit(key, x.id, { dayDate: x.dayDate === a ? b : a }));
      });
    });
    var da = { theme: t.dayThemes[a] || "", route: (t.dayRoutes[a] || []).slice() };
    var db = { theme: t.dayThemes[b] || "", route: (t.dayRoutes[b] || []).slice() };
    undos.push(this.setDay(a, db));
    undos.push(this.setDay(b, da));
    undos = undos.filter(Boolean);
    if (!undos.length) return null;
    return function(){ undos.slice().reverse().forEach(function(f){ f(); }); };
  },

  attachOf(id){
    var t = this.cur();
    return (t && t.attach[id]) || [];
  },
  addAttach(itemId, att){
    var t = this.cur();
    var full = Object.assign({ id: uid("t"), itemId: itemId }, att);
    (t.attach[itemId] = t.attach[itemId] || []).push(full);
    this.write(this.path("attach") + "/" + full.id, bodyOf(full));
  },
  /* 첨부 하나를 고친다(메모의 글 · 체크). 바뀐 것이 없으면 쓰지 않고 null, 아니면 되돌리는 함수 */
  editAttach(itemId, attId, patch){
    var self = this, a = this.attachOf(itemId).filter(function(x){ return x.id === attId; })[0];
    if (!a || !changed(a, patch)) return null;
    var was = {};
    Object.keys(patch).forEach(function(k){ was[k] = a[k]; });
    var here = this.path("attach") + "/" + attId;
    Object.assign(a, patch);
    this.write(here, Object.assign(bodyOf(a), { itemId: itemId }));
    return function(){
      Object.assign(a, was);
      self.write(here, Object.assign(bodyOf(a), { itemId: itemId }));
    };
  },
  removeAttach(itemId, attId){
    var self = this, t = this.cur(), gone = null;
    t.attach[itemId] = this.attachOf(itemId).filter(function(a){
      if (a.id !== attId) return true;
      gone = a; return false;
    });
    var here = this.path("attach");
    this.write(here + "/" + attId, null);
    if (!gone) return null;
    return function(){ self.write(here + "/" + attId, Object.assign(bodyOf(gone), { itemId: itemId })); };
  },

  addTrip(rec){
    var t = newTrip(rec);
    this.trips.push(t);
    this.write(ROOT + "/" + t.id, metaOf(t));
    return t;
  },
  editTrip(id, rec){
    var self = this, t = this.tripById(id);
    if (!t) return null;
    var was = metaOf(t);
    if (!changed(was, rec)) return null;
    Object.assign(t, rec);
    this.write(ROOT + "/" + id, metaOf(t));
    return function(){ self.write(ROOT + "/" + id, was); };
  },

  /* 예전 모양의 기록을 지금 모양으로 옮긴다. 항공편과 가게는 따로 적던 것을 이제
     일정 하나로 적는다 — 한 자리에 적어야 탭들이 같은 것을 본다. 옮긴 것은 원래
     자리에서 지운다(두 군데 남기면 어긋난다). 이미 옮긴 것은 다시 만들지 않는다.
     고칠 수 있는 사람이 열었을 때만 돈다. 옮긴 개수를 돌려준다. */
  migrate(){
    var self = this, t = this.cur();
    if (!t) return 0;
    var moved = 0, items = this.path("items"), have = Store.map;
    function adopt(id, it){
      if (!have[items + "/" + id]){
        var full = Object.assign({ id: id, ord: Date.now() + moved }, it);
        t.items.push(full);
        self.write(items + "/" + id, bodyOf(full));
      }
      moved++;
    }
    (t.flights || []).slice().forEach(function(f){
      adopt("fl-" + f.id, flightToItem(f, t));
      self.write(self.path("flights") + "/" + f.id, null);
    });
    t.flights = [];
    (t.shops || []).slice().forEach(function(sh){
      adopt("sh-" + sh.id, shopToItem(sh, t));
      self.write(self.path("shops") + "/" + sh.id, null);
    });
    t.shops = [];
    /* 예전에 옮겨 온 항공편은 다음 날 도착을 끝 시각으로 적지 않았다. 줄에 적힌
       '출발 — 도착'에서 도착을 찾아 채운다 (조용히, 한 번). */
    t.items.forEach(function(it){
      if (!isFlight(it) || !it.s || it.e) return;
      var times = (it.lines || []).join(" ").match(/\b\d{1,2}:\d{2}\b/g) || [];
      if (times.length < 2 || times[0] !== it.s) return;
      it.e = times[1].length === 4 ? "0" + times[1] : times[1];
      self.write(items + "/" + it.id, bodyOf(it));
    });
    return moved;
  },
  /* A pin is a number: nonzero means pinned, and the order among the pinned
     is the order of those numbers. Dragging rewrites them 1, 2, 3… */
  setPins(ids){
    var self = this;
    ids.forEach(function(id, i){
      var t = self.tripById(id);
      if (!t || t.pin === i + 1) return;
      t.pin = i + 1;
      self.write(ROOT + "/" + id, metaOf(t));
    });
  },
  pin(id){
    var t = this.tripById(id);
    if (!t) return;
    var ids = pinnedTrips().map(function(x){ return x.id; });
    if (ids.indexOf(id) < 0) ids.push(id);
    this.setPins(ids);
  },
  unpin(id){
    var t = this.tripById(id);
    if (!t) return;
    t.pin = 0;
    this.write(ROOT + "/" + id, metaOf(t));
    this.setPins(pinnedTrips().filter(function(x){ return x.id !== id; }).map(function(x){ return x.id; }));
  },

  removeTrip(id){
    var self = this, t = this.tripById(id);
    if (!t) return null;
    /* 여행 하나는 문서 수십 개다. 지우기 전의 전부를 그대로 떠둔다. */
    var was = tripToMap(t, {});
    this.trips = this.trips.filter(function(x){ return x.id !== id; });
    if (this.active === id) this.active = this.trips.length ? this.trips[0].id : null;
    var base = ROOT + "/" + id + "/";
    Object.keys(t.dayThemes).concat(Object.keys(t.dayRoutes)).forEach(function(d){
      self.write(base + "days/" + d, null);
    });
    LISTS.forEach(function(key){
      (t[key] || []).forEach(function(rec){ self.write(base + key + "/" + rec.id, null); });
    });
    Object.keys(t.attach || {}).forEach(function(itemId){
      (t.attach[itemId] || []).forEach(function(a){ self.write(base + "attach/" + a.id, null); });
    });
    this.write(ROOT + "/" + id, null);
    return function(){
      Object.keys(was).forEach(function(path){ self.write(path, was[path]); });
    };
  },

  /* A brand new trip, laid out the way the seed is, so "처음부터 만들기" and
     "예시로 시작" are the same code path. */
  create(rec, withSeed){
    var t = withSeed ? seedTrip() : newTrip(rec);
    if (!withSeed) { /* keep the given dates */ }
    else Object.assign(t, metaOf(Object.assign({}, t, rec)), { id: t.id });
    this.trips.push(t);
    var map = {};
    tripToMap(t, map);
    var self = this;
    Object.keys(map).forEach(function(path){ self.write(path, map[path]); });
    return t;
  }
};

export function tripToMap(t, into){
  var base = ROOT + "/" + t.id + "/";
  into[ROOT + "/" + t.id] = metaOf(t);
  var days = {};
  Object.keys(t.dayThemes || {}).concat(Object.keys(t.dayRoutes || {})).forEach(function(d){ days[d] = true; });
  Object.keys(days).forEach(function(d){
    into[base + "days/" + d] = { theme: t.dayThemes[d] || "", route: t.dayRoutes[d] || [] };
  });
  LISTS.forEach(function(key){
    (t[key] || []).forEach(function(rec, i){
      into[base + key + "/" + rec.id] = bodyOf(Object.assign({ ord: i }, rec));
    });
  });
  Object.keys(t.attach || {}).forEach(function(itemId){
    (t.attach[itemId] || []).forEach(function(a){
      into[base + "attach/" + a.id] = Object.assign(bodyOf(a), { itemId: itemId });
    });
  });
  return into;
}
