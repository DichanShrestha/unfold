/**
 * Isolated launcher styles. Every selector is rooted at `mvl-` classes, and
 * the reset lives on the injected root rather than on generic elements, so
 * customer page CSS cannot reshape the launcher and the launcher cannot leak
 * styles into the page.
 */
export const LAUNCHER_CSS = `
.mvl-root{position:fixed;z-index:2147483005;display:flex;align-items:flex-end;font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;font-size:14px;line-height:1.5;letter-spacing:normal;text-align:left;color:#111114;-webkit-font-smoothing:antialiased;}
.mvl-root,.mvl-root *{box-sizing:border-box;}
.mvl-root[data-position="bottom-right"],.mvl-root[data-position="bottom-left"]{bottom:calc(16px + env(safe-area-inset-bottom,0px));}
.mvl-root[data-position="top-right"],.mvl-root[data-position="top-left"]{top:calc(16px + env(safe-area-inset-top,0px));}
.mvl-root[data-position="bottom-right"],.mvl-root[data-position="top-right"]{right:16px;}
.mvl-root[data-position="bottom-left"],.mvl-root[data-position="top-left"]{left:16px;}
.mvl-trigger{appearance:none;-webkit-appearance:none;display:inline-flex;align-items:center;gap:8px;height:44px;margin:0;padding:0 15px 0 9px;border:1px solid rgba(15,15,20,.14);border-radius:999px;background:#111114;color:#fff;font-family:inherit;font-size:13px;font-weight:600;line-height:1;letter-spacing:normal;cursor:pointer;box-shadow:0 14px 36px -10px rgba(15,15,20,.45),0 2px 6px rgba(15,15,20,.18);transition:background .15s ease,transform .1s ease,box-shadow .15s ease;}
.mvl-trigger:hover{background:#26262c;box-shadow:0 16px 40px -10px rgba(15,15,20,.5),0 2px 6px rgba(15,15,20,.2);}
.mvl-trigger:active{transform:translateY(1px);}
.mvl-trigger:focus-visible{outline:2px solid #4f46e5;outline-offset:3px;}
.mvl-trigger-icon{display:grid;place-items:center;width:26px;height:26px;border-radius:999px;background:rgba(255,255,255,.16);font-family:inherit;font-size:13px;font-weight:700;line-height:1;}
.mvl-trigger-label{white-space:nowrap;}
.mvl-panel{position:absolute;display:flex;flex-direction:column;width:376px;max-width:calc(100vw - 24px);max-height:min(560px,calc(100vh - 104px));overflow:hidden;border:1px solid rgba(15,15,20,.1);border-radius:18px;background:#fff;color:#111114;box-shadow:0 26px 70px -18px rgba(15,15,20,.42),0 8px 20px -10px rgba(15,15,20,.2),0 1px 2px rgba(15,15,20,.06);animation:mvl-in .18s cubic-bezier(.16,1,.3,1);}
.mvl-panel[hidden]{display:none;}
.mvl-panel:focus{outline:none;}
.mvl-root[data-position$="right"] .mvl-panel{right:0;}
.mvl-root[data-position$="left"] .mvl-panel{left:0;}
.mvl-root[data-position^="bottom"] .mvl-panel{bottom:calc(100% + 12px);}
.mvl-root[data-position^="top"] .mvl-panel{top:calc(100% + 12px);}
.mvl-head{display:flex;align-items:flex-start;gap:12px;padding:18px 18px 10px;}
.mvl-head-copy{flex:1;min-width:0;}
.mvl-eyebrow{margin:0 0 5px;padding:0;font-size:10.5px;font-weight:650;line-height:1.2;letter-spacing:.08em;text-transform:uppercase;color:#6b6b76;}
.mvl-title{margin:0;padding:0;font-family:inherit;font-size:17px;font-weight:650;line-height:1.3;letter-spacing:-.02em;color:#111114;}
.mvl-close{appearance:none;-webkit-appearance:none;flex:none;display:grid;place-items:center;width:28px;height:28px;margin:-3px -5px 0 0;padding:0;border:1px solid transparent;border-radius:9px;background:transparent;color:#71717a;font-family:inherit;font-size:18px;line-height:1;cursor:pointer;transition:background .15s ease,color .15s ease;}
.mvl-close:hover{background:#f4f4f5;color:#111114;}
.mvl-close:focus-visible{outline:2px solid #4f46e5;outline-offset:2px;}
.mvl-body{flex:1;min-height:0;overflow-y:auto;padding:0 12px 12px;}
.mvl-section{padding-top:6px;}
.mvl-section-title{margin:0 0 4px;padding:0 8px;font-size:10.5px;font-weight:650;line-height:1.3;letter-spacing:.07em;text-transform:uppercase;color:#71717a;}
.mvl-list{display:flex;flex-direction:column;gap:3px;margin:0;padding:0;list-style:none;}
.mvl-list-item{margin:0;padding:0;list-style:none;}
.mvl-guide{appearance:none;-webkit-appearance:none;display:flex;align-items:flex-start;gap:10px;width:100%;margin:0;padding:10px;border:1px solid transparent;border-radius:12px;background:transparent;font-family:inherit;color:inherit;text-align:left;letter-spacing:normal;cursor:pointer;transition:background .14s ease,border-color .14s ease;}
.mvl-guide:hover{background:#f6f6fb;border-color:rgba(79,70,229,.14);}
.mvl-guide:active{background:#f1f1f8;}
.mvl-guide:focus-visible{outline:2px solid #4f46e5;outline-offset:1px;}
.mvl-guide[disabled]{opacity:.58;cursor:default;}
.mvl-guide-copy{flex:1;min-width:0;}
.mvl-guide-title{display:block;margin:0;padding:0;font-family:inherit;font-size:13.5px;font-weight:620;line-height:1.35;color:#111114;overflow-wrap:anywhere;}
.mvl-guide-desc{margin:2px 0 0;padding:0;font-size:12px;line-height:1.45;color:#5b5b66;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere;}
.mvl-guide-meta{display:flex;align-items:center;gap:5px;margin-top:5px;font-size:10.5px;font-weight:600;letter-spacing:.02em;color:#71717a;}
.mvl-guide-arrow{flex:none;display:grid;place-items:center;width:24px;height:24px;margin-top:1px;border-radius:8px;background:#f4f4f8;color:#6b6b76;font-family:inherit;font-size:14px;line-height:1;transition:background .14s ease,color .14s ease;}
.mvl-guide:hover .mvl-guide-arrow{background:#4f46e5;color:#fff;}
.mvl-guide[disabled]:hover .mvl-guide-arrow{background:#f4f4f8;color:#6b6b76;}
.mvl-empty{margin:0;padding:12px 8px;font-size:12.5px;line-height:1.55;color:#62626c;}
.mvl-note{margin:2px 8px 8px;padding:9px 11px;border:1px solid rgba(15,15,20,.08);border-radius:10px;background:#f8f8fa;font-size:11.5px;line-height:1.5;color:#62626c;}
.mvl-error{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:4px 8px 10px;padding:9px 11px;border:1px solid rgba(220,38,38,.18);border-radius:10px;background:#fef2f2;font-size:12px;line-height:1.45;color:#991b1b;}
.mvl-retry{appearance:none;-webkit-appearance:none;flex:none;margin:0;padding:5px 9px;border:1px solid rgba(153,27,27,.25);border-radius:8px;background:#fff;color:#991b1b;font-family:inherit;font-size:11px;font-weight:600;line-height:1;cursor:pointer;}
.mvl-retry:hover{background:#fee2e2;}
.mvl-retry:focus-visible{outline:2px solid #4f46e5;outline-offset:2px;}
.mvl-loading{padding:6px 8px 14px;}
.mvl-skeleton{display:block;height:44px;margin-top:8px;border-radius:12px;background:linear-gradient(90deg,#f3f3f6 25%,#fafafc 37%,#f3f3f6 63%);background-size:400% 100%;animation:mvl-shimmer 1.3s ease infinite;}
.mvl-footer{padding:9px 18px;border-top:1px solid rgba(15,15,20,.07);background:#fcfcfd;font-size:10.5px;line-height:1.4;color:#7a7a85;}
.mvl-sr-only{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0;}
@keyframes mvl-in{from{opacity:0;transform:translateY(6px) scale(.98);}to{opacity:1;transform:none;}}
@keyframes mvl-shimmer{0%{background-position:100% 0;}100%{background-position:0 0;}}
@media (prefers-reduced-motion:reduce){
  .mvl-panel{animation:none;}
  .mvl-skeleton{animation:none;}
  .mvl-trigger,.mvl-guide,.mvl-guide-arrow{transition:none;}
}
@media (max-width:520px){
  .mvl-root[data-position] .mvl-panel{position:fixed;left:12px;right:12px;width:auto;max-width:none;max-height:min(68vh,560px);}
  .mvl-root[data-position^="bottom"] .mvl-panel{bottom:calc(72px + env(safe-area-inset-bottom,0px));top:auto;}
  .mvl-root[data-position^="top"] .mvl-panel{top:calc(72px + env(safe-area-inset-top,0px));bottom:auto;}
}
`;
