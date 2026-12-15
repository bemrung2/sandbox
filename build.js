#!/usr/bin/env node
/*
 * Wraps src/app.html into a complete, standalone index.html and copies the
 * module tree (src/ui, src/plan, src/style) next to it.
 *
 * Why this exists: src/app.html is written for the Claude Artifact viewer,
 * which supplies the document shell itself. Serving that file as-is on plain
 * static hosting means no <head> and, crucially, no viewport meta — so a
 * phone lays the page out at 980px and shrinks it to fit. This build adds the
 * shell that only the artifact platform was providing.
 *
 * Usage: node build.js   (no dependencies)
 */

const fs = require("fs");
const path = require("path");

const ROOT = __dirname;
const SRC = path.join(ROOT, "src");
const OUT = path.join(ROOT, "index.html");

function section(source, name) {
  const open = `<!--${name}-->`;
  const close = `<!--/${name}-->`;
  const start = source.indexOf(open);
  const end = source.indexOf(close);
  if (start === -1 || end === -1) {
    throw new Error(`src/app.html is missing its ${open} ... ${close} markers`);
  }
  return source.slice(start + open.length, end).trim();
}

/* every file the page loads, at the path it loads it from */
function assets(dir, base) {
  const out = [];
  for (const name of fs.readdirSync(path.join(SRC, dir || ""))) {
    const rel = dir ? dir + "/" + name : name;
    const full = path.join(SRC, rel);
    if (fs.statSync(full).isDirectory()) out.push(...assets(rel));
    else if (/\.(js|css)$/.test(name)) out.push(rel);
  }
  return out;
}

/* 판 표시 — 내보내는 파일들의 내용으로 만든 짧은 해시. 주소마다 ?v=로 붙여, 새 판이 나오면 폰(특히 홈 화면에 올린 앱)이
   예전 파일을 붙들고 있지 못하게 한다. 내용이 같으면 값도 같다 — 다시 빌드해도 쓸데없이 바뀌지 않는다.
   모듈 안의 상대 경로 import도 모두 같은 값을 단다 — 한 모듈을 ?v 있는 주소와 없는 주소로 따로 부르면 두 번 실행된다. */
const crypto = require("crypto");
const LIST = assets("").sort();
const hash = crypto.createHash("sha1");
for (const rel of LIST) hash.update(rel + "\0" + fs.readFileSync(path.join(SRC, rel)));
hash.update(fs.readFileSync(path.join(SRC, "app.html")));
const V = hash.digest("hex").slice(0, 10);
const versioned = (src) => src.replace(/(\bfrom\s*)(["'])(\.\.?\/[^"'?]+\.js)\2/g, "$1$2$3?v=" + V + "$2");

const source = fs.readFileSync(path.join(SRC, "app.html"), "utf8");
const head = section(source, "head");
const body = section(source, "body");

/* 페이지가 부르는 우리 파일(app.js · style/ · plan/ …의 .js · .css)에만 판 표시를 단다 — 밖의 주소 · icons/ · vendor/는 그대로 */
const stamp = (src) => src.replace(/\b(src|href)="((?!https?:|\/\/|vendor\/|icons\/)[^"?]+\.(?:js|css))"/g, '$1="$2?v=' + V + '"');

const html = `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content">
<meta name="color-scheme" content="light dark">
<meta name="theme-color" content="#F4F6FA" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#0D1016" media="(prefers-color-scheme: dark)">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="BEMTRIP">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<!-- 홈 화면에 올렸을 때의 얼굴 — BEMESTATE와 한 식구(어두운 단색 바탕 · 흰 BEM · 그라데이션 TRIP · 비행 경로). icons/ 와 manifest는 생성물이 아니다. -->
<link rel="icon" type="image/png" sizes="32x32" href="icons/favicon-32.png">
<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">
<link rel="manifest" href="manifest.webmanifest">
${stamp(head)}
</head>
<body>
${stamp(body)}
</body>
</html>
`;

fs.writeFileSync(OUT, html, "utf8");

/* the modules sit beside index.html, at the same relative paths */
const copied = [];
for (const rel of LIST) {
  const to = path.join(ROOT, rel);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  if (/\.js$/.test(rel)) fs.writeFileSync(to, versioned(fs.readFileSync(path.join(SRC, rel), "utf8")), "utf8");
  else fs.copyFileSync(path.join(SRC, rel), to);
  copied.push(rel);
}

/* 판 표시가 빠진 상대 import가 하나라도 남으면 그 모듈은 두 번 돈다 — 빌드를 멈춘다 */
const loose = [];
for (const rel of LIST.filter((r) => /\.js$/.test(r))) {
  const out = fs.readFileSync(path.join(ROOT, rel), "utf8");
  const m = out.match(/\bfrom\s*["']\.\.?\/[^"']+\.js["']/g);
  if (m) loose.push(rel + ": " + m.join(", "));
}
if (loose.length) { console.error("build failed: unversioned imports\n  " + loose.join("\n  ")); process.exit(1); }

// The one thing this build exists to guarantee.
if (!/name="viewport"/.test(html)) {
  console.error("build failed: no viewport meta in the output");
  process.exit(1);
}
console.log(`built index.html + ${copied.length} module files — viewport meta present · v=${V}`);
console.log(copied.map((f) => "  " + f).join("\n"));
