const GS1_SSR_CSS = `
:root{--bg:#F8FAFC;--sf:#FFF;--bd:#E2E8F0;--ink:#0F172A;--mt:#475569;--br:#047857;--bs:#ECFDF5;--bb:#A7F3D0;--inf:#0369A1}
*{box-sizing:border-box}
body{margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:var(--bg);color:var(--ink);line-height:1.5}
.wrap{max-width:680px;margin:0 auto;padding:16px}
.hdr{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px}
.langs{display:flex;gap:6px}
.lang{display:inline-flex;align-items:center;justify-content:center;min-width:44px;min-height:44px;padding:0 12px;border-radius:10px;border:1px solid var(--bd);background:var(--sf);color:var(--ink);font-weight:700;font-size:13px;text-decoration:none}
.lang.on{background:var(--bs);border-color:var(--bb);color:var(--br)}
.card{background:var(--sf);border:1px solid var(--bd);border-radius:16px;padding:16px;margin-bottom:14px}
.media{width:100%;aspect-ratio:16/9;border-radius:12px;background:var(--bs);border:1px solid var(--bb);overflow:hidden;display:flex;align-items:center;justify-content:center;margin-bottom:12px}
.media img{width:100%;height:100%;object-fit:cover}
.pills{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0 12px}
.pill{display:inline-flex;align-items:center;gap:6px;padding:6px 10px;border-radius:999px;font-size:12px;font-weight:700;background:var(--bs);border:1px solid var(--bb);color:var(--br)}
h1{font-size:20px;margin:0 0 6px;line-height:1.25}
h2{font-size:15px;margin:0 0 12px}
.grid{display:grid;grid-template-columns:1fr;gap:8px;font-size:13.5px}
.kv{display:flex;justify-content:space-between;gap:12px;padding:6px 0;border-top:1px solid var(--bd)}
.k{color:var(--mt)}
.v{font-weight:700;text-align:right}
.tl{list-style:none;padding:0;margin:0}
.tl li{position:relative;padding:0 0 14px 18px;border-left:2px solid var(--bb);margin-left:6px}
.tl li:last-child{padding-bottom:0;border-left-color:transparent}
.dot{position:absolute;left:-7px;top:3px;width:12px;height:12px;border-radius:50%;background:var(--br);border:2px solid var(--sf)}
.dt{font-size:12px;color:var(--mt);font-weight:700}
.tt{font-size:14px;font-weight:700}
.nt{font-size:13px;color:var(--mt)}
summary{cursor:pointer;font-weight:700;font-size:14.5px;min-height:44px;display:flex;align-items:center;justify-content:space-between}
.copy-row{display:flex;align-items:center;justify-content:space-between;gap:8px;background:var(--bg);border:1px solid var(--bd);border-radius:10px;padding:8px 10px;margin:8px 0}
.mono{font-family:ui-monospace,monospace;font-size:12px;word-break:break-all}
.btn{min-width:44px;min-height:44px;padding:0 12px;border-radius:10px;border:1px solid var(--bb);background:var(--bs);color:var(--br);font-weight:700;font-size:12.5px;cursor:pointer}
.lnk{color:var(--inf);font-weight:700;font-size:13px;display:inline-flex;align-items:center;min-height:44px}
@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
`;

module.exports = { GS1_SSR_CSS };
