// Shared HTML for the server-rendered sports pages (/sports, /sports/<sport>, /game/<slug>).
import { SVC } from './_sports.js';
import { TMDB_IMG } from './_util.js';

export const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const json = o => JSON.stringify(o).replace(/</g, '\\u003c');
const IMG = TMDB_IMG + 'w92';

// Times are written in Eastern for search engines and no-JS readers, then switched to the reader's own time zone.
const fmt = (iso, opts) => new Date(iso).toLocaleString('en-US', { timeZone: 'America/New_York', ...opts });
export const timeEl = (iso, kind = 't') => {
  const txt = kind === 'd' ? fmt(iso, { weekday: 'long', month: 'short', day: 'numeric' })
    : kind === 'dt' ? `${fmt(iso, { weekday: 'short', month: 'short', day: 'numeric' })}, ${fmt(iso, { hour: 'numeric', minute: '2-digit' })} ET`
    : kind === 'r' ? `${fmt(iso, { weekday: 'short' })} ${fmt(iso, { hour: 'numeric', minute: '2-digit' })} ET`
    : `${fmt(iso, { hour: 'numeric', minute: '2-digit' })} ET`;
  return `<time datetime="${esc(iso)}" data-k="${kind}">${esc(txt)}</time>`;
};

export const svcPill = (o, L) => {
  const s = SVC[o.k];
  return `<span class="sv">${L[o.k] ? `<img class="svi" src="${IMG}${esc(L[o.k])}" alt="">` : ''}${esc(s.n)}${o.via && o.via !== s.n ? `<span class="via"> · ${esc(o.via)}</span>` : ''}</span>`;
};

// time: true = the time only (cards already under a day heading); 'day' = the day too ("Today 7:00 PM", "Wed 6:30 PM").
export function card(g, L, { time = true } = {}) {
  const o = g.on[0], s = SVC[o.k], more = g.on.length - 1;
  return `<a class="gm${s.t !== '#fff' ? ' light' : ''}" style="--c:${s.c};--t:${s.t}" href="/game/${esc(g.slug)}" data-on="${esc(JSON.stringify(g.on.map(x => ({ k: x.k, via: x.via || '' }))))}">
  <div class="gm-top"><span class="gm-lg">${esc(g.lg)}</span>${g.live ? '<span class="gm-live">Live</span>' : time ? timeEl(g.at, time === 'day' ? 'r' : 't') : ''}</div>
  <div class="gm-teams">${[g.away, g.home].map(t => `<div class="gm-t">${t.logo ? `<img src="${esc(t.logo)}" alt="" loading="lazy">` : '<i></i>'}<b>${esc(t.n)}</b>${g.live && t.score ? `<span>${esc(t.score)}</span>` : ''}</div>`).join('')}</div>
  ${g.live && g.st ? `<div class="gm-st">${esc(g.st)}</div>` : ''}
  <div class="gm-sv">${svcPill(o, L).replace(/<\/span>$/, more ? ` +${more}</span>` : '</span>')}</div></a>`;
}

// Back button, same as the title pages. Shown only when the visitor came from another page on this site
// (it returns there, keeping the scroll spot); visitors from Google get the breadcrumbs instead.
function backBtn(body) {
  const c = /class="crumbs"[^>]*>([\s\S]*?)<\/div>/.exec(body || '');
  const links = c ? [...c[1].matchAll(/href="([^"]+)"/g)].map(m => m[1]) : [];
  const up = links.length ? links[links.length - 1] : '/';
  return `<a class="backbtn" id="back" href="${up}" hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>Back</a>`;
}

export function page({ title, desc, canon, robots, ld, body }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
${robots ? `<meta name="robots" content="${robots}">` : `<link rel="canonical" href="${esc(canon)}">`}
<meta property="og:type" content="website">
<meta property="og:site_name" content="Whatshouldwewatch.tv">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
${canon ? `<meta property="og:url" content="${esc(canon)}">` : ''}
<meta property="og:image" content="https://www.whatshouldwewatch.tv/og.png">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/favicon-32.png" type="image/png" sizes="32x32">
<link rel="icon" href="/icon-192.png" type="image/png" sizes="192x192">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
${ld ? `<script type="application/ld+json">${json(ld)}</script>` : ''}
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@400;500&display=swap" rel="stylesheet">
<style>
:root{--gut:clamp(16px,4.4445vw,64px);--max:1600px;color-scheme:dark;--bg:#1c1c1c;--panel:#252525;--line:#333;--ink:#f5f5f5;--dim:#a3a3a3}
*{box-sizing:border-box;min-width:0}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 "Hanken Grotesk",system-ui,sans-serif}
h1,h2,h3{font-weight:500;margin:0;line-height:1.1;text-wrap:balance}
a{color:inherit}
:focus-visible{outline:2px solid var(--ink);outline-offset:2px}
.wrap{max-width:var(--max);margin:0 auto}
.nav{border-bottom:1px solid var(--line);padding:20px var(--gut)}
.nav .wrap{display:grid;grid-template-columns:minmax(max-content,1fr) minmax(180px,440px) minmax(max-content,1fr);align-items:center;gap:16px}.nav .wrap>.nsign{justify-self:end}.nsearch{display:flex;align-items:center;gap:10px;width:100%;min-height:44px;box-sizing:border-box;padding:0 10px 0 16px;border-radius:999px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.08);color:rgba(255,255,255,.75);font:400 15px/1 "Hanken Grotesk",system-ui,sans-serif;text-decoration:none;cursor:pointer}.nsearch:hover{background:rgba(255,255,255,.14);color:#fff}.nsearch svg{width:18px;height:18px;flex:none}.nsearch span{flex:1;text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.nsearch kbd{font:500 12px/1 "Hanken Grotesk",system-ui,sans-serif;border:1px solid rgba(255,255,255,.25);border-radius:6px;padding:4px 7px;color:rgba(255,255,255,.7)}@media(max-width:1024px){.nsearch kbd{display:none}}@media(max-width:860px){.nav .wrap{grid-template-columns:auto minmax(0,1fr) auto}}@media(max-width:600px){.nsearch{width:44px;height:44px;padding:0;justify-content:center;justify-self:start}.nsearch span,.nsearch kbd{display:none}}
.brand{display:inline-flex;align-items:center;gap:12px;text-decoration:none}
.brand .mark{width:28px;height:28px;flex:none;border-radius:6px;display:block}
.brand span{font:500 17px/1.2 "Hanken Grotesk",system-ui,sans-serif}
.nsign{display:inline-flex;align-items:center;min-height:44px;padding:0 20px;border-radius:999px;background:linear-gradient(135deg,#F4F5F7 0%,#AEB3BB 45%,#E6E8EB 70%,#9EA3AB 100%);color:#15171A;font:500 15px/1 "Hanken Grotesk",system-ui,sans-serif;text-decoration:none;white-space:nowrap}
.nsign.in{background:none;color:#fff;padding:0 12px}.nsign.in:hover{filter:none;background:rgba(255,255,255,.08)}.nsign .nsi{color:rgba(255,255,255,.6);white-space:pre}@media(max-width:600px){.nsign .nsi{display:none}}.nsign .nchev{width:14px;height:14px;flex:none;margin-left:6px;opacity:.7;transition:transform .2s cubic-bezier(.16,1,.3,1)}.nsign[aria-expanded=true] .nchev{transform:rotate(180deg)}
main{padding:clamp(28px,4vw,48px) var(--gut) clamp(40px,5vw,64px)}
.backbtn[hidden]{display:none}.backbtn{display:inline-flex;align-items:center;gap:6px;height:40px;padding:0 16px 0 10px;margin-bottom:20px;border-radius:999px;background:rgba(255,255,255,.08);color:#fff;text-decoration:none;font:500 14px/1 "Hanken Grotesk",system-ui,sans-serif}.backbtn:hover{background:rgba(255,255,255,.14)}.backbtn svg{width:18px;height:18px}
.crumbs{font-size:14px;color:var(--dim);margin-bottom:18px}.crumbs a{text-decoration:none}.crumbs a:hover{color:var(--ink)}
.intro h1{font-size:clamp(32px,4vw,56px);letter-spacing:-.02em}.intro h1 a.tl{color:inherit;text-decoration:none;text-decoration-thickness:2px;text-underline-offset:.12em}.intro h1 a.tl:hover{text-decoration:underline}.intro h1 .hd{color:var(--dim);font-weight:inherit}
.intro p{color:var(--dim);margin:12px 0 0}
.tabs{display:flex;flex-wrap:wrap;gap:8px;margin:28px 0 8px}
.chip{display:inline-flex;align-items:center;height:44px;padding:0 16px;border-radius:999px;border:2px solid var(--line);color:var(--dim);text-decoration:none;font:500 14px/1 "Hanken Grotesk",system-ui,sans-serif}
.chip:hover{color:var(--ink);border-color:var(--dim)}
.chip[aria-current=page]{background:linear-gradient(135deg,#F4F5F7 0%,#AEB3BB 45%,#E6E8EB 70%,#9EA3AB 100%);border-color:transparent;color:#15171A}
.day{margin-top:clamp(32px,4vw,48px)}
.day h2{font-size:clamp(22px,2vw,28px);letter-spacing:-.01em;margin-bottom:16px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,240px),1fr));gap:16px}
.empty{color:var(--dim);margin-top:32px}
[hidden]{display:none!important}
button.chip{background:none;gap:8px;cursor:pointer;flex:none}
.chip[aria-pressed=true]{background:linear-gradient(135deg,#F4F5F7 0%,#AEB3BB 45%,#E6E8EB 70%,#9EA3AB 100%);border-color:transparent;color:#15171A}
.chip[aria-pressed=true]:hover{filter:brightness(1.06)}
.chip .lg{width:28px;height:28px;border-radius:50%;flex:none;object-fit:cover;margin-left:-10px}
.chip .x{width:14px;height:14px;flex:none;margin-right:-4px;opacity:.85}.chip:hover .x{opacity:1}
.bar-f{display:flex;flex-wrap:nowrap;gap:12px;align-items:center;min-height:44px;margin:28px 0 8px}
.pwrap{position:relative;flex:1 1 auto;min-width:0}
.pwrap .chips{display:flex;flex-wrap:nowrap;gap:8px;overflow-x:auto;scrollbar-width:none;padding:3px 2px;margin:-3px -2px;scroll-behavior:smooth}
.pwrap .chips::-webkit-scrollbar{display:none}
.pwrap::before,.pwrap::after{content:'';position:absolute;top:-3px;bottom:-3px;width:96px;pointer-events:none;z-index:2;transition:opacity .2s}
.pwrap::before{left:-2px;background:linear-gradient(90deg,var(--bg) 0,color-mix(in srgb,var(--bg) 70%,transparent) 35%,transparent);opacity:0}
.pwrap::after{right:-2px;background:linear-gradient(270deg,var(--bg) 0,color-mix(in srgb,var(--bg) 85%,transparent) 30%,color-mix(in srgb,var(--bg) 40%,transparent) 65%,transparent)}
.pwrap.l::before{opacity:1}.pwrap.e::after{opacity:0}
.gsel{display:flex;align-items:center;gap:10px;flex:none}
.gl2{font:500 14px/1 "Hanken Grotesk",system-ui,sans-serif;color:var(--dim)}
.gsel.on .gl2{color:var(--ink)}
.gbox{position:relative;display:block}
.dd-btn{appearance:none;font:500 14px/1 "Hanken Grotesk",system-ui,sans-serif;color:var(--ink);background:var(--panel);border:2px solid var(--line);border-radius:999px;height:44px;padding:0 40px 0 16px;cursor:pointer;min-width:110px;text-align:left;white-space:nowrap;transition:background-color .2s,color .2s,border-color .2s}
.dd-btn:hover{border-color:var(--dim)}
.gsel.on .dd-btn{background:linear-gradient(135deg,#F4F5F7 0%,#AEB3BB 45%,#E6E8EB 70%,#9EA3AB 100%);color:#15171A;border-color:transparent}
.gbox>svg.chev{position:absolute;right:12px;top:50%;width:16px;height:16px;transform:translateY(-50%);pointer-events:none;color:var(--dim);transition:transform .2s}
.gsel.on .gbox>svg.chev{color:#15171A}
.gbox.open>svg.chev{transform:translateY(-50%) rotate(180deg)}
.dd-menu{position:absolute;top:calc(100% + 8px);right:0;z-index:30;min-width:max(100%,220px);max-width:calc(100vw - 24px);max-height:min(380px,60vh);overflow:auto;margin:0;padding:6px;list-style:none;background:#262626;border:1px solid rgba(255,255,255,.08);border-radius:16px;box-shadow:0 18px 50px rgba(0,0,0,.5);opacity:0;transform:translateY(-8px) scale(.98);transform-origin:top right;pointer-events:none;transition:opacity .24s cubic-bezier(.2,.7,.2,1),transform .28s cubic-bezier(.2,.7,.2,1)}
.gbox.open .dd-menu{opacity:1;transform:none;pointer-events:auto}
.dd-menu button{display:flex;align-items:center;justify-content:space-between;gap:16px;width:100%;border:0;background:none;color:var(--ink);font:500 14px/1.2 "Hanken Grotesk",system-ui,sans-serif;text-align:left;padding:11px 12px;border-radius:10px;cursor:pointer}
.dd-menu button:hover,.dd-menu button:focus-visible{background:rgba(255,255,255,.07);outline:none}
.dd-menu button[aria-selected=true]{background:rgba(255,255,255,.05);color:#fff}
.dd-menu button svg{width:16px;height:16px;flex:none;opacity:0}
.dd-menu button[aria-selected=true] svg{opacity:1}
#sched{transition:opacity .2s}#sched.ld{opacity:.45}
@media(max-width:760px){.bar-f{flex-wrap:wrap}.pwrap{flex-basis:100%}}
.gm{background:var(--c);color:var(--t);border-radius:16px;padding:18px;aspect-ratio:4/5;display:flex;flex-direction:column;justify-content:space-between;gap:14px;text-decoration:none;overflow:hidden;transition:transform .15s}
.gm:hover{transform:translateY(-3px)}
.gm-top{display:flex;align-items:center;justify-content:space-between;gap:8px;font:500 14px/1 "Hanken Grotesk",system-ui,sans-serif}
.gm-lg{opacity:.85;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gm-live,.live{display:inline-flex;align-items:center;gap:6px;padding:6px 10px;border-radius:999px;background:rgba(0,0,0,.28);color:#fff;font:500 13px/1 "Hanken Grotesk",system-ui,sans-serif}
.gm-live::before,.live::before{content:'';width:6px;height:6px;border-radius:50%;background:#ef3e36}
.gm-teams{display:grid;gap:12px}
.gm-t{display:grid;grid-template-columns:36px minmax(0,1fr) auto;align-items:center;gap:12px;font:500 19px/1.15 "Hanken Grotesk",system-ui,sans-serif}
.gm-t img,.gm-t i{width:36px;height:36px;border-radius:50%;background:#fff;object-fit:contain;padding:5px;display:block}
.gm-t b{font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gm-st{font-size:13px;opacity:.85;margin-top:-6px}
.sv{font:500 13px/1 "Hanken Grotesk",system-ui,sans-serif;padding:6px 10px;border-radius:999px;background:rgba(0,0,0,.28);width:fit-content;display:inline-flex;align-items:center;gap:6px;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.light .sv{background:rgba(0,0,0,.12)}
.gm{background:var(--panel);color:var(--ink);border:1px solid var(--line);transition:transform .15s,border-color .15s}
.gm:hover{border-color:var(--dim)}
.gm .gm-lg{color:var(--dim);opacity:1}
.gm .gm-live{background:rgba(255,255,255,.08)}
.gm .sv,.gm.light .sv{background:var(--c);color:var(--t);box-shadow:inset 0 0 0 1px rgba(255,255,255,.12)}
.slot+.slot{margin-top:28px}
.slot h3{font:500 15px/1.2 "Hanken Grotesk",system-ui,sans-serif;margin:0 0 12px}.slot h3 .n{color:var(--dim)}
.svi{width:20px;height:20px;border-radius:50%;object-fit:cover;flex:none;margin:-3px 0 -3px -5px}
.match{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,400px);gap:clamp(24px,4vw,56px);align-items:start;margin-top:28px}
@media(max-width:900px){.match{grid-template-columns:minmax(0,1fr)}}
.teams{display:flex;align-items:center;gap:clamp(16px,3vw,32px);margin:24px 0 8px}
.team{display:flex;align-items:center;gap:14px;font:500 clamp(20px,2.4vw,30px)/1.1 "Hanken Grotesk",system-ui,sans-serif}
.team img{width:clamp(48px,6vw,72px);height:clamp(48px,6vw,72px);border-radius:50%;background:#fff;padding:8px;object-fit:contain}
.team .sc{font-variant-numeric:tabular-nums;margin-left:6px}
.at{color:var(--dim);font-size:18px}
/* Game page matchup banner: desktop only, the two team colours split on a diagonal, darkened for white text. */
.ghero{display:none}
@media(min-width:761px){.ghero{display:grid;grid-template-columns:1fr 1fr;align-items:center;height:240px;margin:0 0 24px;border-radius:24px;overflow:hidden;
 background:linear-gradient(105deg,color-mix(in srgb,var(--a) 60%,#121212) 0 50%,color-mix(in srgb,var(--h) 60%,#121212) 50% 100%)}
 .ghero .gh-s{display:flex;align-items:center;justify-content:center;gap:28px;color:#fff;text-decoration:none;font:500 28px/1.1 "Hanken Grotesk",system-ui,sans-serif}
 .ghero img{width:112px;height:112px;object-fit:contain;filter:drop-shadow(0 4px 12px rgba(0,0,0,.35))}

 .ghero~.match .teams{display:none}}
.facts{display:grid;grid-template-columns:max-content minmax(0,1fr);gap:8px 20px;margin:24px 0 0;font-size:15px}
.facts dt{color:var(--dim)}.facts dd{margin:0}
.watch{background:var(--panel);border:1px solid var(--line);border-radius:16px;padding:20px}
.watch h2{font-size:20px;margin-bottom:4px}
.opt{display:flex;align-items:center;gap:12px;text-decoration:none;border:1px solid var(--line);border-radius:12px;padding:14px 16px;margin-top:10px;transition:background .15s,border-color .15s}
.opt:hover{background:rgba(255,255,255,.05);border-color:var(--dim)}
.opt.go{background:var(--c);color:var(--t);border-color:var(--c)}
.opt img{width:32px;height:32px;border-radius:8px;flex:none}
.opt b{display:block;font-weight:500}.opt small{display:block;color:var(--dim);font-size:14px}.opt.go small{color:inherit;opacity:.85}
.note{font-size:12px;color:var(--dim);margin:14px 0 0}
.more{margin-top:clamp(40px,5vw,64px)}
.qa{border-top:1px solid var(--line);border-bottom:1px solid var(--line);margin-top:36px}.qa>summary{list-style:none;cursor:pointer;display:flex;justify-content:space-between;align-items:center;gap:16px;padding:16px 0}.qa>summary::-webkit-details-marker{display:none}.qa>summary h2{margin:0}.qa>summary svg{width:20px;height:20px;flex:none;color:var(--dim);transition:transform .2s}.qa[open]>summary svg{transform:rotate(180deg)}.qa dl{margin:0;padding:0 0 20px;overflow:hidden}.qa dt{font-weight:500;margin:16px 0 0}.qa dt:first-child{margin-top:0}.qa dd{margin:4px 0 0;color:var(--dim);max-width:70ch}footer{color:var(--dim);font-size:13px;border-top:1px solid var(--line);padding:24px var(--gut)}footer .flinks{display:flex;flex-wrap:wrap;gap:6px 18px;margin:0 0 14px}footer .flinks a{color:var(--dim);text-decoration:none}footer .flinks a:hover{color:var(--ink)}
footer p{margin:0}
/* New this week: highlight card, poster tiles, links to other services and weeks */
.hl{position:relative;display:block;margin-top:clamp(24px,3vw,36px);border-radius:16px;overflow:hidden;height:clamp(240px,24vw,360px);background:var(--panel);text-decoration:none;color:#fff}
.hl>img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.hl::after{content:'';position:absolute;inset:0;background:linear-gradient(0deg,rgba(0,0,0,.85) 0,rgba(0,0,0,.35) 50%,transparent 80%)}
.hl-tx{position:absolute;left:0;right:0;bottom:0;z-index:1;padding:clamp(20px,3vw,36px);max-width:720px}
.hl-k{font-size:14px;color:rgba(255,255,255,.75)}
.hl h2{font-size:clamp(26px,3vw,40px);letter-spacing:-.02em;margin:6px 0 0}
.hl p{margin:8px 0 14px;color:rgba(255,255,255,.8);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.hl .sv,.mt .sv,.fc .sv{display:inline-flex;align-items:center;gap:6px;padding:4px 10px 4px 4px;border-radius:999px;background:rgba(10,10,10,.55);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);color:#fff;font:500 12px/1 "Hanken Grotesk",system-ui,sans-serif;white-space:nowrap}
.hl .sv img,.mt .sv img,.fc .sv img{width:18px;height:18px;border-radius:50%;flex:none}
.feat{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;margin-top:clamp(24px,3vw,36px)}
.fc{display:block;text-decoration:none;color:inherit}
.fc .fi{position:relative;aspect-ratio:16/9;border-radius:14px;overflow:hidden;background:var(--panel);box-shadow:inset 0 0 0 1px var(--line);transition:transform .25s cubic-bezier(.2,.7,.2,1)}
.fc:hover .fi{transform:translateY(-3px)}
.fc .fi>img{width:100%;height:100%;object-fit:cover;object-position:center 25%;display:block}
.fc .fi::after{content:'';position:absolute;inset:0;background:linear-gradient(0deg,rgba(0,0,0,.8) 0,rgba(0,0,0,.35) 35%,transparent 60%);pointer-events:none}
.fc .sv{position:absolute;left:10px;top:10px;z-index:2;max-width:calc(100% - 20px);overflow:hidden;text-overflow:ellipsis}
.fc .ft{position:absolute;left:0;right:0;bottom:0;z-index:2;padding:16px;color:#fff}
.fc b{display:block;font-weight:500;font-size:20px;line-height:1.2;letter-spacing:-.01em;text-shadow:0 1px 8px rgba(0,0,0,.4)}
.fc small{display:block;color:rgba(255,255,255,.78);font-size:14px;margin-top:4px}
@media(max-width:700px){.feat{grid-template-columns:none;grid-auto-flow:column;grid-auto-columns:80%;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none}.feat::-webkit-scrollbar{display:none}.fc{scroll-snap-align:start}}
.wgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(45%,170px),1fr));gap:20px 16px}
.mt{text-decoration:none;color:inherit;display:block}
.mt .ph{position:relative;aspect-ratio:2/3;border-radius:14px;overflow:hidden;background:var(--panel);box-shadow:inset 0 0 0 1px var(--line);transition:transform .25s cubic-bezier(.2,.7,.2,1)}
.mt:hover .ph{transform:translateY(-3px)}
.mt .pst{width:100%;height:100%;object-fit:cover;display:block}
.mt .sv{position:absolute;left:8px;bottom:8px;max-width:calc(100% - 16px);overflow:hidden;text-overflow:ellipsis}
.mt b{display:block;font-weight:500;margin-top:10px;line-height:1.3}
.mt small{display:block;color:var(--dim);font-size:14px;margin-top:2px}
.wk-more{display:grid;gap:28px;margin-top:clamp(48px,6vw,72px);padding-top:clamp(28px,4vw,40px);border-top:1px solid var(--line)}
.wk-more h2{font-size:18px;margin-bottom:12px}
.wk-links{display:flex;flex-wrap:wrap;gap:8px}
.wk-links a{display:inline-flex;align-items:center;height:40px;padding:0 16px;border-radius:999px;border:1px solid var(--line);color:var(--dim);text-decoration:none;font-size:14px}
.wk-links a:hover{color:var(--ink);border-color:var(--dim)}
@media(prefers-reduced-motion:reduce){*{transition:none!important}}
/* Phones: Type, Genre and Sport read as plain text with a dropdown, lined up on the left. */
@media(max-width:760px){.bar-f{column-gap:24px;row-gap:12px}.gsel{margin-left:0;gap:6px}.dd-btn{background:none;border:0;border-radius:0;min-width:0;height:44px;padding:0 22px 0 0;font-weight:600}.dd-btn:hover{border-color:transparent;color:var(--ink)}.gsel.on .dd-btn{background:none;color:var(--ink)}.gbox>svg.chev,.gsel.on .gbox>svg.chev{right:0;color:var(--ink)}.gbox.open .dd-menu{right:auto;left:0;transform-origin:top left}}
</style>
</head>
<body>
<nav class="nav"><div class="wrap"><a class="brand" href="/" aria-label="Whatshouldwewatch.tv home"><svg class="mark" viewBox="0 0 40 40" aria-hidden="true"><defs><linearGradient id="mkG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F4F5F7"/><stop offset=".45" stop-color="#AEB3BB"/><stop offset=".7" stop-color="#E6E8EB"/><stop offset="1" stop-color="#9EA3AB"/></linearGradient><clipPath id="mkC"><rect width="40" height="40" rx="8"/></clipPath></defs><g clip-path="url(#mkC)"><rect width="40" height="40" fill="rgba(0,0,0,.6)"/><g fill="url(#mkG)" font-family="Helvetica Neue,Arial,sans-serif" font-weight="700" font-size="22" text-anchor="middle"><text x="10.5" y="18">W</text><text x="30" y="18">S</text><text x="10.5" y="39">W</text><text x="30" y="39">W</text></g></g><rect x=".5" y=".5" width="39" height="39" rx="7.5" fill="none" stroke="rgba(255,255,255,.14)"/></svg></a><a class="nsearch" href="/#search" aria-label="Search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><span>Describe what you want to watch…</span><kbd>/</kbd></a><a class="nsign" href="/#signin">Sign in</a></div></nav>
<main><div class="wrap">
${backBtn(body)}${body}
</div></main>
<footer><nav class="flinks" aria-label="Site"><a href="/">Home</a><a href="/this-week">New this week</a><a href="/holiday-movies">Holiday movies</a><a href="/sports">Sports on TV</a><a href="/sports/football">NFL</a><a href="/sports/college-football">College football</a><a href="/sports/basketball">Basketball</a><a href="/sports/hockey">Hockey</a><a href="/sports/baseball">Baseball</a><a href="/sports/soccer">Soccer</a><a href="/privacy">Privacy</a></nav><p>Schedules and team logos: ESPN. Service logos: TMDB. Game times and channels can change; check the service before kickoff.</p></footer>
<script>
// Back returns to the exact spot on the previous page when they came from this site.
(function(){var b=document.getElementById('back');if(!b)return;var on=false;try{on=!!document.referrer&&new URL(document.referrer).origin===location.origin&&history.length>1}catch(x){}
 if(!on)return;b.hidden=false;b.addEventListener('click',function(e){e.preventDefault();history.back()})})();
document.querySelectorAll('time[data-k]').forEach(el=>{const d=new Date(el.dateTime);if(isNaN(d))return;const k=el.dataset.k;
 const t=d.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',timeZoneName:'short'});
 if(k==='r'){const day=x=>new Date(x.getFullYear(),x.getMonth(),x.getDate()),n=Math.round((day(d)-day(new Date()))/864e5),tt=t.replace(/ [A-Z]{2,4}$/,'');
  el.textContent=(n===0?'Today':n===1?'Tomorrow':n>1&&n<7?d.toLocaleDateString('en-US',{weekday:'short'}):d.toLocaleDateString('en-US',{month:'short',day:'numeric'}))+' · '+tt;return}
 el.textContent=k==='d'?d.toLocaleDateString('en-US',{weekday:'long',month:'short',day:'numeric'}):k==='dt'?d.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'})+', '+t:t.replace(/ [A-Z]{2,4}$/,'')});
</script>
<script>window.va=window.va||function(){(window.vaq=window.vaq||[]).push(arguments)};(function(){var S=[['netflix.','Netflix'],['hbomax.','HBO Max'],['amazon.','Prime Video'],['disneyplus.','Disney+'],['hulu.','Hulu'],['tv.apple.','Apple TV'],['paramountplus.','Paramount+'],['peacocktv.','Peacock'],['mgmplus.','MGM+'],['tv.youtube.','YouTube TV'],['fubo.','Fubo'],['sling.','Sling'],['fandango.','Fandango'],['justwatch.','JustWatch']];function pg(){var p=location.pathname;if(p==='/'||p==='/index.html')return new URLSearchParams(location.search).get('type')==='sports'?'home-sports':'home';return p.split('/')[1]||'home'}function on(e){if(e.type==='auxclick'&&e.button!==1)return;var a=e.target&&e.target.closest&&e.target.closest('a[href]');if(!a)return;var h;try{h=new URL(a.href,location.href).hostname}catch(_){return}if(h===location.hostname)return;for(var i=0;i<S.length;i++)if(h.indexOf(S[i][0])>-1){window.va('event',{name:'Watch click',data:{service:S[i][1],page:pg()}});return}}document.addEventListener('click',on,true);document.addEventListener('auxclick',on,true)})();</script>
<script defer src="/_vercel/insights/script.js"></script>
<script>/* Quick answers: glide open and closed instead of snapping. */document.querySelectorAll('details.qa').forEach(function(d){var s=d.querySelector('summary'),c=d.querySelector('dl');if(!s||!c)return;s.addEventListener('click',function(e){if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;e.preventDefault();if(d._a)return;var ease='cubic-bezier(.2,.7,.2,1)';if(!d.open){d.open=true;var h=c.scrollHeight-20;d._a=c.animate([{height:'0px',paddingBottom:'0px',opacity:0},{height:h+'px',paddingBottom:'20px',opacity:1}],{duration:320,easing:ease});d._a.onfinish=function(){d._a=null}}else{var h2=c.offsetHeight;d._a=c.animate([{height:(h2-20)+'px',paddingBottom:'20px',opacity:1},{height:'0px',paddingBottom:'0px',opacity:0}],{duration:260,easing:ease});d._a.onfinish=function(){d.open=false;d._a=null}}})});</script>
<script src="/library.js"></script>
<script src="/auth.js"></script>
<script src="/nav.js"></script>
</body>
</html>`;
}
