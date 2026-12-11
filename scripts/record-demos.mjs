#!/usr/bin/env node
// Records the landing-page demo clips into public/demos as H.264 MP4s plus one poster JPG each.
//
//   node scripts/record-demos.mjs                 all three clips
//   node scripts/record-demos.mjs personal work   only the simulated walkthroughs
//   node scripts/record-demos.mjs live --dry      rehearse the live clip with the API answered locally
//
// personal-demo and work-demo are simulated walkthroughs drawn by this script.
// live-try-it is a real recording of SITE. Without --dry it creates and answers one real demo grill,
// and the demo endpoint allows 60 of those per hour for all visitors combined. Rehearse with --dry.
//
// Playwright is not a project dependency (it would only slow the Vercel install). Before running:
//   npm install --no-save playwright && npx playwright install chromium
// ffmpeg comes from $FFMPEG, then /opt/homebrew/bin/ffmpeg, then PATH.
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "public", "demos");
const FFMPEG = process.env.FFMPEG || (existsSync("/opt/homebrew/bin/ffmpeg") ? "/opt/homebrew/bin/ffmpeg" : "ffmpeg");
const SITE = (process.env.DEMO_SITE || "https://grillthem.app").replace(/\/$/, "");
const W = 1280;
const H = 720;
// Playwright records in CSS pixels, so a device scale factor adds no detail. Instead the page is drawn
// at twice the size (CSS zoom) in a 2560x1440 viewport and ffmpeg scales the video back down.
const Z = 2;
const argv = process.argv.slice(2);
const DRY = argv.includes("--dry");
const only = argv.filter((a) => !a.startsWith("--"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Runs in every page before its own scripts: applies the zoom and draws a pointer that follows the real mouse.
function overlay(Z) {
  const zoom = () => {
    if (!document.documentElement) return false;
    document.documentElement.style.zoom = String(Z);
    return true;
  };
  if (!zoom()) new MutationObserver((_, o) => { if (zoom()) o.disconnect(); }).observe(document, { childList: true });

  const boot = () => {
    if (document.getElementById("__cur")) return;
    zoom();
    const st = document.createElement("style");
    // Viewport units ignore CSS zoom, so a full-height page would become two screens tall.
    st.textContent =
      ".min-h-screen{min-height:" + 100 / Z + "vh!important}" +
      "#__cur{position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;width:26px;height:26px;margin:-3px 0 0 -4px;opacity:0;filter:drop-shadow(0 2px 3px rgba(0,0,0,.6))}" +
      "#__cur.on{opacity:1}#__cur svg{display:block;transition:transform .08s;transform-origin:4px 3px}#__cur.down svg{transform:scale(.84)}" +
      ".__rip{position:fixed;left:0;top:0;z-index:2147483646;pointer-events:none;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;border:2px solid rgba(255,179,71,.95);background:rgba(255,179,71,.25);animation:__rip .5s ease-out forwards}" +
      "@keyframes __rip{from{opacity:1;scale:.25}to{opacity:0;scale:1.3}}";
    document.head.appendChild(st);
    const cur = document.createElement("div");
    cur.id = "__cur";
    cur.innerHTML = '<svg width="26" height="26" viewBox="0 0 26 26"><path d="M4 3v17.5l4.9-4.4 3.3 7.2 3-1.4-3.3-7.1 6.6-.3z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>';
    document.body.appendChild(cur);
    // Mouse events report viewport pixels; anything positioned inside the zoomed page needs them divided by Z.
    const place = (x, y) => { cur.style.translate = x / Z + "px " + y / Z + "px"; cur.classList.add("on"); };
    try { const s = sessionStorage.getItem("__cur"); if (s) { const [x, y] = s.split(","); place(+x, +y); } } catch { /* file: pages */ }
    addEventListener("mousemove", (e) => {
      place(e.clientX, e.clientY);
      try { sessionStorage.setItem("__cur", e.clientX + "," + e.clientY); } catch { /* file: pages */ }
    }, true);
    addEventListener("mousedown", (e) => {
      cur.classList.add("down");
      const r = document.createElement("div");
      r.className = "__rip";
      r.style.translate = e.clientX / Z + "px " + e.clientY / Z + "px";
      document.body.appendChild(r);
      setTimeout(() => r.remove(), 600);
    }, true);
    addEventListener("mouseup", () => cur.classList.remove("down"), true);
  };
  if (document.body) boot(); else document.addEventListener("DOMContentLoaded", boot);
}

// Eased mouse travel and clicks through Playwright's real mouse, so every click is a genuine one.
function pointer(page) {
  let x = W * Z * 0.52;
  let y = H * Z * 0.62;
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const api = {
    async show() { await page.mouse.move(x, y); },
    async to(target, ms = 600) {
      await target.scrollIntoViewIfNeeded();
      let b = await target.boundingBox();
      // A fixed footer can cover the bottom of the page, and a raw mouse click would land on it.
      const over = b.y + b.height - (H - 130) * Z;
      if (over > 0) {
        for (let i = 0; i < 20; i++) { await page.mouse.wheel(0, over / 20); await sleep(16); }
        await sleep(120);
        b = await target.boundingBox();
      }
      const tx = b.x + b.width / 2;
      const ty = b.y + b.height / 2;
      const sx = x;
      const sy = y;
      const n = Math.max(6, Math.round(ms / 16));
      const t0 = Date.now();
      for (let i = 1; i <= n; i++) {
        const e = ease(i / n);
        x = sx + (tx - sx) * e;
        y = sy + (ty - sy) * e;
        await page.mouse.move(x, y);
        const wait = t0 + (ms * i) / n - Date.now();
        if (wait > 0) await sleep(wait);
      }
    },
    async click(target, ms = 600) {
      await api.to(target, ms);
      await sleep(110);
      await page.mouse.down();
      await sleep(70);
      await page.mouse.up();
    },
  };
  return api;
}

async function type(page, text, per = 46) {
  for (const ch of text) {
    await page.keyboard.type(ch);
    await sleep(per * (0.55 + Math.random() * 0.9));
  }
}

function ff(args) {
  execFileSync(FFMPEG, ["-hide_banner", "-loglevel", "error", "-y", ...args], { stdio: ["ignore", "inherit", "inherit"] });
}

// One clip: record a fresh context, cut the loading time off the front, transcode, pull a poster.
async function record(browser, name, run) {
  const dir = mkdtempSync(join(tmpdir(), "grill-demo-"));
  const ctx = await browser.newContext({
    viewport: { width: W * Z, height: H * Z },
    recordVideo: { dir, size: { width: W * Z, height: H * Z } },
    colorScheme: "dark",
    reducedMotion: "no-preference",
  });
  await ctx.addInitScript(overlay, Z);
  const born = Date.now();
  const page = await ctx.newPage();
  const clip = { from: 0, mark() { this.from = (Date.now() - born) / 1000; } };
  let to = 0;
  try {
    await run(page, pointer(page), clip, dir);
    to = (Date.now() - born) / 1000;
  } catch (e) {
    const shot = join(tmpdir(), `grill-demo-${name}-failed.png`);
    await page.screenshot({ path: shot }).catch(() => {});
    console.error(`${name} failed. Last screen: ${shot}`);
    throw e;
  } finally {
    await ctx.close(); // the .webm is complete only after the context closes
  }
  const webm = join(dir, readdirSync(dir).find((f) => f.endsWith(".webm")));
  const mp4 = join(OUT, name + ".mp4");
  const jpg = join(OUT, name + ".jpg");
  ff(["-ss", clip.from.toFixed(2), "-i", webm, "-t", (to - clip.from).toFixed(2), "-vf", `scale=${W}:${H}:flags=lanczos`,
    "-c:v", "libx264", "-preset", "slow", "-pix_fmt", "yuv420p", "-crf", "24", "-movflags", "+faststart", "-an", mp4]);
  // The poster is the finished state: it says the most as a still, and a loop passes through it anyway.
  ff(["-sseof", "-0.5", "-i", mp4, "-frames:v", "1", "-update", "1", "-q:v", "3", jpg]);
  rmSync(dir, { recursive: true, force: true });
  console.log(`${name}.mp4  ${(statSync(mp4).size / 1024).toFixed(0)} KB  ${(to - clip.from).toFixed(1)} s`);
}

// ---------- simulated walkthroughs ----------

const FLAME = '<svg viewBox="0 0 24 24" width="14" height="14" fill="#fff"><path d="M12 2c.6 3.2-.7 5-2.2 6.6C8.2 10.3 7 12 7 14.5A5 5 0 0 0 12 22a5 5 0 0 0 5-7.5c-.6 1-1.5 1.6-2.4 1.6 1-2.6.2-5.4-2.6-7.1.8-2.3.6-4.6 0-7Z"/></svg>';

const BASE_CSS = `
*{box-sizing:border-box;margin:0;padding:0}
html,body{background:#0b0a0a}
body{width:${W}px;height:${H}px;overflow:hidden;font-family:Inter,-apple-system,"SF Pro Text",system-ui,sans-serif;color:#f5f1ee;-webkit-font-smoothing:antialiased}
button,input{font:inherit;color:inherit}
button{cursor:pointer}
.stage{width:${W}px;height:${H}px;display:grid;grid-template-rows:46px 1fr;background:radial-gradient(900px 420px at 28% -12%,rgba(255,106,26,.17),transparent 70%),#0b0a0a}
.bar{display:flex;align-items:center;gap:11px;padding:0 22px;border-bottom:1px solid rgba(255,255,255,.08);font-size:14.5px;color:rgba(255,255,255,.6)}
.bar b{color:#fff;font-weight:600}
.flame{width:24px;height:24px;border-radius:7px;display:grid;place-items:center;background:linear-gradient(100deg,#ff8a2b,#ff4d1f 60%,#e11d2e);box-shadow:0 0 18px rgba(255,106,26,.55)}
.sim{margin-left:auto;font-size:11px;font-weight:500;letter-spacing:.13em;text-transform:uppercase;color:rgba(255,255,255,.45);border:1px solid rgba(255,255,255,.15);border-radius:99px;padding:4px 11px}
.cols{display:grid;min-height:0}
.pane{position:relative;min-height:0;display:flex;flex-direction:column;padding:16px 22px 18px}
.pane+.pane{border-left:1px solid rgba(255,255,255,.08)}
.label{font-size:11.5px;font-weight:600;letter-spacing:.15em;text-transform:uppercase;color:#ffb347}
.fire{background:linear-gradient(100deg,#ff8a2b,#ff4d1f 60%,#e11d2e)}
.btn{border:0;border-radius:14px;padding:11px 18px;font-size:16px;font-weight:600;color:#fff;box-shadow:0 12px 34px -12px rgba(255,77,31,.9)}
.pill{display:inline-flex;align-items:center;gap:8px;border-radius:99px;padding:6px 12px;font-size:13.5px;font-weight:500;border:1px solid rgba(252,211,77,.4);background:rgba(252,211,77,.1);color:#fde68a}
.pill em{width:8px;height:8px;border-radius:50%;background:#fcd34d;animation:amber 1.6s ease-in-out infinite}
.pill.ok{border-color:rgba(52,211,153,.5);background:rgba(16,185,129,.2);color:#a7f3d0;animation:badge .28s ease-out both}
.pill.ok em{background:#34d399;animation:none}
.pop{animation:pop .34s cubic-bezier(.2,.8,.3,1.15) both}
.dots{display:inline-flex;gap:5px;padding:4px 2px}
.dots i{width:7px;height:7px;border-radius:50%;background:#ffb347;animation:typing 1.2s ease-in-out infinite}
.dots i:nth-child(2){animation-delay:.18s}.dots i:nth-child(3){animation-delay:.36s}
.confetti{position:absolute;inset:0;overflow:hidden;pointer-events:none}
.confetti i{position:absolute;top:0;width:7px;height:11px;border-radius:2px;opacity:0;animation:fall 1.7s cubic-bezier(.2,.6,.4,1) both}
@keyframes pop{from{opacity:0;transform:translateY(10px) scale(.97)}to{opacity:1;transform:none}}
@keyframes badge{0%{transform:scale(.4)}70%{transform:scale(1.15)}100%{transform:scale(1)}}
@keyframes amber{0%,100%{box-shadow:0 0 0 0 rgba(252,211,77,.7)}50%{box-shadow:0 0 0 7px rgba(252,211,77,0)}}
@keyframes typing{0%,60%,100%{opacity:.25;transform:translateY(0)}30%{opacity:1;transform:translateY(-3px)}}
@keyframes fall{0%{opacity:0;transform:translate3d(0,-12px,0) rotate(0)}12%{opacity:1}100%{opacity:0;transform:translate3d(var(--dx),260px,0) rotate(var(--rot))}}
@keyframes drop{0%{opacity:0;transform:translateY(-24px) scale(.96)}60%{opacity:1;transform:translateY(3px) scale(1.01)}100%{opacity:1;transform:none}}
@keyframes draw{to{stroke-dashoffset:0}}
/* the answer card, as the real /a/[id] page draws it: no product branding */
.from{font-size:14px;font-weight:500;color:rgba(252,211,77,.9)}
.q{margin-top:6px;font-size:20px;font-weight:600;line-height:1.28}
.ctx{margin-top:6px;font-size:14px;color:rgba(255,255,255,.58)}
.opt{display:flex;width:100%;align-items:center;justify-content:space-between;gap:10px;text-align:left;border-radius:16px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.04);color:rgba(255,255,255,.88);font-size:15.5px;padding:13px 14px;transition:all .16s}
.opt i{width:22px;height:22px;flex:none;border-radius:50%;border:1px solid rgba(255,255,255,.25);display:grid;place-items:center;font-style:normal;font-size:13px;font-weight:800;color:#000}
.opt.on{border-color:#fcd34d;background:rgba(252,211,77,.15);color:#fff;font-weight:500;box-shadow:0 0 0 2px rgba(252,211,77,.7),0 10px 30px -12px rgba(251,191,36,.6)}
.opt.on i{background:#fcd34d;border-color:#fcd34d;animation:badge .28s ease-out both}
.opt.on i::after{content:"✓"}
.go{width:100%;border:1px solid rgba(255,255,255,.1);border-radius:99px;padding:14px;font-size:16px;font-weight:600;background:rgba(255,255,255,.06);color:rgba(255,255,255,.35);transition:all .2s}
.go.ready{border-color:transparent;background:#fbbf24;color:#000;box-shadow:0 14px 40px -12px rgba(251,191,36,.75)}
.go.busy{background:rgba(251,191,36,.6);color:rgba(0,0,0,.7)}
.done{position:relative;overflow:hidden;text-align:center}
.tick{position:relative;margin:0 auto;width:74px;height:74px;border-radius:50%;display:grid;place-items:center;background:rgba(52,211,153,.15);box-shadow:0 0 0 1px rgba(110,231,183,.5),0 0 50px -8px rgba(52,211,153,.7);animation:badge .28s ease-out both}
.tick path{stroke-dasharray:24;stroke-dashoffset:24;animation:draw .45s .2s ease-out forwards}
.thanks{position:relative;margin-top:16px;font-size:20px;font-weight:600;line-height:1.3}
.sent{position:relative;margin-top:14px;text-align:left;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.06);border-radius:14px;padding:11px 13px;font-size:15px;color:rgba(255,255,255,.88)}
`;

const BASE_JS = `
const $ = (s) => document.querySelector(s);
const el = (html) => { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstChild; };
function confetti(host, n) {
  const colors = ["#fde68a", "#6ee7b7", "#ffffff", "#fbbf24", "#a7f3d0", "#fdba74"];
  const box = el('<span class="confetti"></span>');
  for (let i = 0; i < n; i++) {
    const p = document.createElement("i");
    p.style.left = ((i * 61 + 7) % 100) + "%";
    p.style.background = colors[i % colors.length];
    p.style.animationDelay = (i % 5) * 0.07 + "s";
    p.style.setProperty("--dx", (((i * 37) % 60) - 30) + "px");
    p.style.setProperty("--rot", (200 + ((i * 83) % 360)) + "deg");
    box.appendChild(p);
  }
  host.prepend(box);
}
const TICK = '<div class="tick"><svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="#6ee7b7" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round"><path d="M5 13l4 4L19 7"/></svg></div>';
`;

const page = (title, css, body, js) => `<!doctype html><html lang="en"><head><meta charset="utf-8">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<style>${BASE_CSS}${css}</style></head><body>
<div class="stage"><div class="bar"><span class="flame">${FLAME}</span><b>Grill Them</b><span>${title}</span><span class="sim">Simulated walkthrough</span></div>${body}</div>
<script>${BASE_JS}${js}</script></body></html>`;

const PERSONAL = page("Personal · a Christmas gift for Sam", `
.cols{grid-template-columns:770px 1fr}
.chat{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:flex-end;gap:11px;overflow:hidden;padding:10px 0 14px}
.row{display:flex;gap:10px;align-items:flex-start}
.row.me{flex-direction:row-reverse}
.av{width:32px;height:32px;flex:none;border-radius:50%;display:grid;place-items:center;font-size:12px;font-weight:700;background:rgba(255,255,255,.1);color:rgba(255,255,255,.85)}
.bub{max-width:80%;padding:10px 15px;border-radius:18px;font-size:17px;line-height:1.42;background:rgba(255,255,255,.07);color:rgba(255,255,255,.92)}
.ai .bub{border-top-left-radius:6px}
.me .bub,.me .av{background:linear-gradient(100deg,#ff8a2b,#ff4d1f 60%,#e11d2e);color:#fff}
.me .bub{border-top-right-radius:6px;box-shadow:0 10px 36px -14px rgba(255,77,31,.85)}
.tool{display:inline-block;margin-top:7px;font:500 12.5px ui-monospace,Menlo,monospace;color:#ffb347;border:1px solid rgba(255,106,26,.35);background:rgba(255,106,26,.1);border-radius:8px;padding:3px 8px}
.composer{display:flex;align-items:center;gap:10px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.05);border-radius:16px;padding:7px 7px 7px 16px}
.composer input{flex:1;min-width:0;background:none;border:0;outline:0;font-size:17px}
.composer input::placeholder{color:rgba(255,255,255,.35)}
.composer button{width:38px;height:38px;border:0;border-radius:12px;font-size:18px;font-weight:700;color:#fff}
.share{margin-left:42px;border-radius:22px;border:1px solid rgba(255,106,26,.32);background:rgba(20,17,16,.96);padding:15px 17px;box-shadow:0 0 0 1px rgba(255,122,43,.14),0 30px 70px -30px rgba(255,77,31,.5)}
.share .hd{display:flex;align-items:center;gap:12px}
.share h3{font-size:20px;font-weight:700;letter-spacing:-.01em}
.share h3 span{background:linear-gradient(100deg,#ffd28a,#ff8a2b 35%,#ff4d1f 70%,#e11d2e);-webkit-background-clip:text;color:transparent}
.msg{margin:12px 0 12px auto;max-width:94%;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.07);border-radius:22px 22px 8px 22px;padding:11px 15px;font-size:16px;line-height:1.45;color:rgba(255,255,255,.92)}
.msg u{text-decoration:none;font-weight:500;color:#ffb347}
.acts{display:flex;align-items:center;gap:14px;font-size:13.5px;color:rgba(255,255,255,.5)}
.banner{position:relative;overflow:hidden;margin-left:42px;border-radius:18px;border:1px solid rgba(167,243,208,.7);background:linear-gradient(135deg,#047857,#115e59);padding:14px 17px;box-shadow:0 24px 70px -18px rgba(16,185,129,.85);animation:drop .5s cubic-bezier(.2,.8,.3,1) both}
.banner .t{position:relative;font-size:20px;font-weight:700}
.banner .a{position:relative;margin-top:9px;border-radius:12px;background:#fff;color:#022c22;padding:10px 14px;font-size:17px;font-weight:600}
.banner .m{position:relative;margin-top:7px;font-size:12.5px;color:rgba(236,253,245,.85)}
.list{margin-top:9px;display:grid;gap:7px}
.it{display:flex;align-items:baseline;gap:10px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.05);border-radius:12px;padding:8px 12px;font-size:15.5px}
.it b{background:linear-gradient(100deg,#ffd28a,#ff8a2b 35%,#ff4d1f);-webkit-background-clip:text;color:transparent;font-weight:800}
.it span{color:rgba(255,255,255,.55);font-size:14px}
.right{align-items:center;justify-content:center;gap:12px}
.phone{position:relative;width:308px;height:600px;border-radius:46px;border:9px solid #201c1a;background:#0b0a0a;overflow:hidden;box-shadow:0 0 0 1.5px rgba(255,255,255,.13),0 40px 90px -30px rgba(255,106,26,.4)}
.island{position:absolute;z-index:5;top:9px;left:50%;width:86px;height:24px;margin-left:-43px;border-radius:14px;background:#000}
.scr{position:absolute;inset:0;display:flex;flex-direction:column;padding:48px 14px 16px}
.lock{align-items:center;background:radial-gradient(260px 260px at 50% 0,rgba(255,106,26,.22),transparent 70%)}
.lock .d{margin-top:16px;font-size:15px;color:rgba(255,255,255,.7)}
.lock .c{font-size:66px;font-weight:600;letter-spacing:-.03em;line-height:1.05}
.notif{margin-top:auto;margin-bottom:26px;width:100%;text-align:left;border:1px solid rgba(255,255,255,.12);background:rgba(44,40,38,.94);border-radius:20px;padding:11px 13px;animation:drop .45s cubic-bezier(.2,.8,.3,1) both}
.notif .h{display:flex;align-items:center;gap:8px;font-size:13px;color:rgba(255,255,255,.55)}
.notif .h b{color:#fff;font-size:14.5px}
.notif .h i{width:24px;height:24px;border-radius:7px;background:#34c759;display:grid;place-items:center;font-style:normal;font-size:12px}
.notif .h span{margin-left:auto}
.notif p{margin-top:5px;font-size:14.5px;line-height:1.38;color:rgba(255,255,255,.9)}
.ans{justify-content:center;gap:9px;background:radial-gradient(260px 220px at 50% 0,rgba(251,191,36,.16),transparent 70%)}
.ans .ctx{margin-bottom:8px}
.ans .go{margin-top:8px}
.safe{text-align:center;font-size:11.5px;color:rgba(255,255,255,.4)}
.cap{font-size:13.5px;color:rgba(255,255,255,.5)}
`, `
<div class="cols">
  <div class="pane">
    <div class="label">Rob and his AI</div>
    <div class="chat" id="chat"></div>
    <div class="composer"><input id="ask" placeholder="Ask your AI anything" autocomplete="off" spellcheck="false"><button id="send" class="fire">↑</button></div>
  </div>
  <div class="pane right">
    <div class="phone"><div class="island"></div>
      <div class="scr lock" id="scr"><div class="d">Thursday, December 10</div><div class="c">9:41</div></div>
    </div>
    <div class="cap">Sam's phone · no app, no sign-in</div>
  </div>
</div>`, `
const chat = $("#chat");
const add = (html) => { const n = el(html); chat.appendChild(n); return n; };
const S = window.S = {
  ask() { const i = $("#ask"); add('<div class="row me pop"><div class="av fire">R</div><div class="bub fire"></div></div>').querySelector(".bub").textContent = i.value; i.value = ""; i.blur(); },
  think() { add('<div class="row ai pop" id="think"><div class="av">AI</div><div class="bub"><span class="dots"><i></i><i></i><i></i></span></div></div>'); },
  grill() {
    $("#think").remove();
    add('<div class="row ai pop"><div class="av">AI</div><div class="bub">I need one answer from Sam first. Grilling them now.<br><span class="tool">grill_them · ask Sam</span></div></div>');
  },
  share() {
    add('<div class="share pop" id="share"><div class="hd"><h3>Ready to <span>share!</span></h3><span class="pill" id="pill"><em></em>Waiting for Sam…</span></div>' +
      '<p class="msg">Hey Sam! Quick question to help pick your Christmas grill: Charcoal, gas, or pellet? Tap to answer (takes 5 sec): <u>grillthem.app/a/7f3k</u></p>' +
      '<div class="acts"><button class="btn fire" id="copy">Copy message</button>Paste it anywhere you already talk to Sam.</div></div>');
    $("#copy").onclick = (e) => { e.target.textContent = "✓ Copied!"; };
  },
  notify() {
    const n = el('<button class="notif" id="notif"><div class="h"><i>💬</i><b>Rob</b><span>now</span></div><p>Hey Sam! Quick question to help pick your Christmas grill: Charcoal, gas, or pellet? Tap to answer (takes 5 sec)</p></button>');
    n.onclick = S.open; $("#scr").appendChild(n);
  },
  open() {
    const s = $("#scr"); s.className = "scr ans pop";
    s.innerHTML = '<p class="from">Quick question from Rob\\'s AI</p><h2 class="q">Charcoal, gas, or pellet for your Christmas grill?</h2><p class="ctx">To help pick the right Christmas BBQ gift</p>' +
      '<button class="opt">Charcoal — smoky flavor<i></i></button><button class="opt">Gas — fast weeknight cooking<i></i></button><button class="opt">Pellet — set it and forget it<i></i></button>' +
      '<button class="go" id="go">Send answer</button><p class="safe">It never asks for passwords, codes, or payment.</p>';
    s.querySelectorAll(".opt").forEach((o) => { o.onclick = () => { s.querySelectorAll(".opt").forEach((x) => x.classList.toggle("on", x === o)); $("#go").classList.add("ready"); }; });
    $("#go").onclick = (e) => { e.target.className = "go busy"; e.target.textContent = "Sending…"; setTimeout(S.thanks, 420); };
  },
  thanks() {
    const s = $("#scr"); s.className = "scr ans done pop";
    s.innerHTML = TICK + '<p class="thanks">Got it, thanks! Rob\\'s AI has your answer.</p><p class="sent">Charcoal — smoky flavor</p><p class="ctx" style="position:relative">You can close this page.</p>';
    confetti(s, 18); window.sent = true;
  },
  answered() {
    const b = el('<div class="banner"><p class="t">🔔 Sam answered your grill!</p><p class="a">Charcoal — smoky flavor</p><p class="m">Answered via link · just now</p></div>');
    $("#share").replaceWith(b); confetti(b, 16);
  },
  shortlist() {
    const n = add('<div class="row ai pop"><div class="av">AI</div><div class="bub">Charcoal it is. A shortlist for Sam:<div class="list"></div></div></div>');
    [["22-inch kettle", "the classic, easy to learn"], ["Ceramic kamado", "holds heat for hours"], ["Barrel smoker", "brisket-ready"]].forEach(([a, b], i) =>
      setTimeout(() => n.querySelector(".list").appendChild(el('<div class="it pop"><b>' + (i + 1) + '</b>' + a + '<span>' + b + '</span></div>')), 260 + i * 300));
  },
};
`);

const WORK = page("Work · a vague ask becomes a ready ticket", `
.cols{grid-template-columns:770px 1fr}
.slack{display:grid;grid-template-columns:186px 1fr;min-height:0;background:#1a1d21}
.slack aside{background:#19171d;border-right:1px solid rgba(255,255,255,.07);padding:14px 10px;font-size:14.5px;color:rgba(255,255,255,.62)}
.slack aside b{display:block;padding:2px 8px 12px;font-size:16px;color:#fff}
.slack aside small{display:block;padding:10px 8px 4px;font-size:11.5px;letter-spacing:.08em;text-transform:uppercase;color:rgba(255,255,255,.38)}
.slack aside p{padding:5px 8px;border-radius:7px}
.slack aside p.on{background:#1264a3;color:#fff;font-weight:600}
.slack main{display:flex;flex-direction:column;min-width:0;min-height:0}
.slack header{padding:12px 18px;border-bottom:1px solid rgba(255,255,255,.08);font-size:13.5px;color:rgba(255,255,255,.5)}
.slack header b{font-size:16.5px;color:#fff;margin-right:10px}
.msgs{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:flex-end;gap:14px;overflow:hidden;padding:12px 18px}
.m{display:flex;gap:11px}
.sq{width:38px;height:38px;flex:none;border-radius:9px;display:grid;place-items:center;font-size:15px;font-weight:700;color:#fff}
.who{display:flex;align-items:baseline;gap:8px;font-size:12.5px;color:rgba(255,255,255,.45)}
.who b{font-size:15.5px;color:#fff}
.who i{font-style:normal;font-size:10px;font-weight:700;letter-spacing:.05em;border-radius:3px;padding:1px 4px;background:rgba(255,255,255,.14);color:rgba(255,255,255,.75)}
.m p{margin-top:2px;font-size:16.5px;line-height:1.42;color:rgba(255,255,255,.9)}
.qs{margin-top:8px;border-left:3px solid #ff6a1a;padding:2px 0 2px 12px;display:grid;gap:5px;font-size:15px;color:rgba(255,255,255,.75)}
.qs b{display:inline-block;width:62px;color:#ffb347;font-weight:600}
.m .btn{margin-top:10px;font-size:15px;padding:9px 16px;border-radius:10px}
.chip{display:inline-flex;align-items:center;gap:7px;margin-top:8px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.05);border-radius:9px;padding:6px 11px;font-size:14.5px;color:rgba(255,255,255,.85)}
.chip b{color:#8b9cf7}
.box{margin:0 18px 16px;border:1px solid rgba(255,255,255,.2);border-radius:10px;padding:11px 14px}
.box input{width:100%;background:none;border:0;outline:0;font-size:16.5px}
.box input::placeholder{color:rgba(255,255,255,.35)}
.r{padding:16px 20px 18px}
.r .label{display:flex;align-items:center;gap:8px}
.r .label span{color:rgba(255,255,255,.45);letter-spacing:.04em;text-transform:none;font-weight:500;font-size:12.5px}
.hold{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center}
.ghost{border:1.5px dashed rgba(255,255,255,.16);border-radius:18px;padding:34px 22px;text-align:center;font-size:17px;font-weight:600;color:rgba(255,255,255,.55)}
.ghost span{display:block;margin-top:6px;font-size:14.5px;font-weight:400;color:rgba(255,255,255,.4)}
.card{border-radius:24px;border:1px solid rgba(255,255,255,.1);background:rgba(23,19,15,.97);padding:20px;box-shadow:0 30px 80px -30px rgba(251,191,36,.35)}
.card .q{font-size:19px}
.g{margin-top:13px}
.g small{display:block;margin-bottom:6px;font-size:11.5px;font-weight:600;letter-spacing:.13em;text-transform:uppercase;color:rgba(255,255,255,.5)}
.g div{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.card .opt{padding:10px 12px;font-size:14.5px;border-radius:13px}
.card .go{margin-top:16px}
.tix{border-radius:16px;border:1px solid rgba(255,255,255,.12);background:#16171b;padding:18px 20px;box-shadow:0 30px 80px -30px rgba(94,106,210,.75);animation:drop .55s cubic-bezier(.2,.8,.3,1) both}
.tix .hd{display:flex;align-items:center;gap:8px;font-size:12.5px;color:rgba(255,255,255,.6)}
.tix .hd b{font:600 13px ui-monospace,Menlo,monospace;color:#8b9cf7}
.tix .hd span{border:1px solid rgba(255,255,255,.14);border-radius:99px;padding:3px 9px}
.tix h3{margin-top:10px;font-size:20px;font-weight:650;line-height:1.28}
.tix section{margin-top:12px;animation:pop .34s ease-out both}
.tix h4{font-size:11.5px;font-weight:600;letter-spacing:.13em;text-transform:uppercase;color:#8b9cf7}
.tix section p,.tix li{margin-top:5px;font-size:15px;line-height:1.42;color:rgba(255,255,255,.85)}
.tix li{list-style:none;display:flex;gap:9px}
.tix li::before{content:"";flex:none;width:15px;height:15px;margin-top:3px;border-radius:4px;border:1.5px solid rgba(255,255,255,.35)}
.tix footer{margin-top:13px;padding-top:11px;border-top:1px solid rgba(255,255,255,.08);font-size:12.5px;color:rgba(255,255,255,.45)}
`, `
<div class="cols">
  <div class="slack">
    <aside><b>Grill Them HQ</b><small>Channels</small><p># general</p><p class="on"># feature-requests</p><p># engineering</p><p># launches</p><small>Apps</small><p>Grill Them</p><p>Linear</p></aside>
    <main>
      <header><b># feature-requests</b>Slack · asks for the product team</header>
      <div class="msgs" id="msgs">
        <div class="m"><div class="sq" style="background:#2b6cb0">D</div><div><div class="who"><b>Dev</b>10:31 AM</div><p>Share card is live. What should we pick up next?</p></div></div>
      </div>
      <div class="box"><input id="ask" placeholder="Message #feature-requests" autocomplete="off" spellcheck="false"></div>
    </main>
  </div>
  <div class="pane r">
    <div class="label" id="rl">Linear <span>· Grill Them team</span></div>
    <div class="hold" id="hold"><div class="ghost">No ticket yet<span>A vague ask is not ready to build.</span></div></div>
  </div>
</div>`, `
const msgs = $("#msgs");
const add = (html) => { const n = el(html); msgs.appendChild(n); return n; };
const BOT = '<div class="sq fire">${FLAME.replace('width="14" height="14"', 'width="19" height="19"')}</div>';
const S = window.S = {
  post() { const i = $("#ask"); add('<div class="m pop"><div class="sq" style="background:#7c3aed">M</div><div><div class="who"><b>Maya</b>product · 10:42 AM</div><p></p></div></div>').querySelector("p").textContent = i.value; i.value = ""; i.blur(); },
  think() { add('<div class="m pop" id="think">' + BOT + '<div><div class="who"><b>Grill Them</b><i>APP</i></div><p><span class="dots"><i></i><i></i><i></i></span></p></div></div>'); },
  grill() {
    $("#think").remove();
    add('<div class="m pop">' + BOT + '<div><div class="who"><b>Grill Them</b><i>APP</i>10:42 AM</div><p>“Better onboarding” could mean a lot. Three taps and I will write the ticket:</p>' +
      '<div class="qs"><div><b>Goal</b>What should a new visitor do first?</div><div><b>Scope</b>Sign in before they try it?</div><div><b>Target</b>When does it ship?</div></div>' +
      '<button class="btn fire" id="open">Answer in 1 tap →</button></div></div>');
    $("#open").onclick = S.open;
  },
  open() {
    $("#rl").innerHTML = 'Maya’s 1-tap link <span>· no sign-in</span>';
    const g = (name, a, b) => '<div class="g"><small>' + name + '</small><div><button class="opt">' + a + '<i></i></button><button class="opt">' + b + '<i></i></button></div></div>';
    $("#hold").innerHTML = '<div class="card pop"><p class="from">Quick questions from Grill Them</p><h2 class="q">What does “better onboarding” mean?</h2>' +
      g("Goal", "5-sec Try It on landing", "Guided product tour") + g("Scope", "No login required", "Sign in first") + g("Target", "Ship tonight", "Next sprint") +
      '<button class="go" id="go">Send answer</button></div>';
    document.querySelectorAll(".g").forEach((grp) => grp.querySelectorAll(".opt").forEach((o) => { o.onclick = () => {
      grp.querySelectorAll(".opt").forEach((x) => x.classList.toggle("on", x === o));
      if (document.querySelectorAll(".opt.on").length === 3) $("#go").classList.add("ready");
    }; }));
    $("#go").onclick = (e) => { e.target.className = "go busy"; e.target.textContent = "Sending…"; setTimeout(() => { window.sent = true; }, 420); };
  },
  ticket() {
    add('<div class="m pop">' + BOT + '<div><div class="who"><b>Grill Them</b><i>APP</i>10:42 AM</div><p>✅ Maya answered in 5 seconds. Ticket created in Linear:</p>' +
      '<div class="chip"><b>GRI-42</b>Add a 5-second Try It demo to the landing page</div></div></div>');
    $("#rl").innerHTML = 'Linear <span>· Grill Them team</span>';
    const sec = (i, h, body) => '<section style="animation-delay:' + (0.35 + i * 0.28) + 's"><h4>' + h + '</h4>' + body + '</section>';
    $("#hold").innerHTML = '<div class="tix"><div class="hd"><b>GRI-42</b><span>○ Todo</span><span>High</span><span>onboarding</span></div>' +
      '<h3>Add a 5-second Try It demo to the landing page</h3>' +
      sec(0, "Problem", "<p>New visitors cannot feel the loop before they sign in.</p>") +
      sec(1, "Acceptance criteria", "<ul><li>Try It on the landing hero opens a real grill</li><li>Works with no login</li><li>Answer is confirmed in under 5 seconds</li></ul>") +
      sec(2, "Scope", "<p>Landing page and answer page only. Ships tonight.</p>") +
      '<footer>Created by Grill Them from Maya’s answers in #feature-requests</footer></div>';
  },
};
`);

async function mock(page, html, dir) {
  const file = join(dir, "scene.html");
  writeFileSync(file, html);
  await page.goto(pathToFileURL(file).href, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  await sleep(250);
}
const call = (page, step) => page.evaluate((s) => window.S[s](), step);

async function personal(page, cur, clip, dir) {
  await mock(page, PERSONAL, dir);
  await cur.show();
  clip.mark();
  await sleep(500);
  await cur.click(page.locator("#ask"), 600);
  await type(page, "Pick a Christmas BBQ for Sam");
  await sleep(220);
  await cur.click(page.locator("#send"), 380);
  await call(page, "ask");
  await sleep(300);
  await call(page, "think");
  await sleep(650);
  await call(page, "grill");
  await sleep(650);
  await call(page, "share");
  await sleep(650);
  await cur.click(page.locator("#copy"), 520);
  await sleep(380);
  await call(page, "notify");
  await sleep(420);
  await cur.click(page.locator("#notif"), 720);
  await sleep(800);
  await cur.click(page.locator(".opt").first(), 520);
  await sleep(450);
  await cur.click(page.locator("#go"), 480);
  await page.waitForFunction(() => window.sent);
  await sleep(700);
  await call(page, "answered");
  await sleep(950);
  await call(page, "shortlist");
  await sleep(2500);
}

async function work(page, cur, clip, dir) {
  await mock(page, WORK, dir);
  await cur.show();
  clip.mark();
  await sleep(500);
  await cur.click(page.locator("#ask"), 600);
  await type(page, "We need a better onboarding flow for Grill Them", 38);
  await sleep(220);
  await page.keyboard.press("Enter");
  await call(page, "post");
  await sleep(450);
  await call(page, "think");
  await sleep(650);
  await call(page, "grill");
  await sleep(750);
  await cur.click(page.locator("#open"), 620);
  await sleep(600);
  const opt = (text) => page.locator(".opt", { hasText: text });
  await cur.click(opt("5-sec Try It on landing"), 560);
  await sleep(280);
  await cur.click(opt("No login required"), 400);
  await sleep(280);
  await cur.click(opt("Ship tonight"), 400);
  await sleep(320);
  await cur.click(page.locator("#go"), 460);
  await page.waitForFunction(() => window.sent);
  await call(page, "ticket");
  await sleep(3600);
}

// ---------- real recording of the live site ----------

async function live(page, cur, clip) {
  if (DRY) {
    // Rehearsal: the real pages, with every API call answered here. Nothing is written.
    const grill = { status: "pending", asker: "Rob's AI", context: "To help pick the right Christmas BBQ gift",
      question: "Charcoal, gas, or pellet for your Christmas grill?",
      options: ["Charcoal — smoky flavor", "Gas — fast weeknight cooking", "Pellet — set it and forget it"] };
    await page.route("**/api/grill", (r) => r.fulfill({ json: { answer_page_url: SITE + "/a/dry-run?t=dry" } }));
    await page.route("**/api/answer", (r) => r.fulfill({ json: { ok: true } }));
    await page.route("**/api/status**", (r) => r.fulfill({ json: r.request().url().includes("count=1") ? { answered_count: 42 } : grill }));
  }
  await page.goto(SITE + "/", { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  const cta = page.getByRole("button", { name: /Try it now/ }).first();
  await cta.waitFor();
  await cur.show();
  await sleep(1600); // the hero finishes its entrance animation
  clip.mark();
  await sleep(500);
  const wheel = async (total, ms) => {
    const n = Math.round(ms / 16);
    let done = 0;
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const at = total * (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
      await page.mouse.wheel(0, at - done);
      done = at;
      await sleep(16);
    }
  };
  await wheel(480 * Z, 1000);
  await sleep(450);
  await wheel(-480 * Z, 800);
  await sleep(350);
  await cur.click(cta, 750);
  await page.waitForURL(/\/a\//, { timeout: 30000 });
  const charcoal = page.getByRole("radio", { name: /Charcoal/ });
  await charcoal.waitFor({ timeout: 30000 });
  await sleep(900);
  await cur.click(charcoal, 650);
  await sleep(450);
  await cur.click(page.getByRole("button", { name: /Edit or add a note/ }), 520);
  await sleep(550);
  await page.locator("#ans").evaluate((t) => t.setSelectionRange(t.value.length, t.value.length));
  await type(page, ". Love smoky brisket", 52);
  await sleep(450);
  await cur.click(page.getByRole("button", { name: "Send answer" }), 620);
  await page.getByText(/Got it, thanks/).waitFor({ timeout: 30000 });
  await sleep(2500);
}

const clips = { "personal-demo": personal, "work-demo": work, "live-try-it": live };
const chosen = Object.keys(clips).filter((n) => !only.length || only.some((o) => n.startsWith(o)));
if (!chosen.length) throw new Error(`Unknown clip. Choose from: ${Object.keys(clips).join(", ")}`);
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
try {
  for (const name of chosen) await record(browser, DRY && name === "live-try-it" ? "live-try-it.dry" : name, clips[name]);
} finally {
  await browser.close();
}
