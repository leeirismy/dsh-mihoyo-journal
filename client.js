/**
 * Browser half of 旅行日记 / MiHoYo Journal.
 *
 * Registers the journal sidebar panel and uses owner-only Host routes.
 * Long-term credentials never cross this boundary.
 */
window.__ModuleLoader__.load({
  id: '@local/dsh-mys-checkin',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useRef, useCallback } = React

    const PLUGIN_ID = '@local/dsh-mys-checkin'
    const APP_NAME = { zh: '旅行日记', en: 'MiHoYo Journal' }
    const NS = 'mys-checkin'

    // Original offline vector illustrations for this plugin (MIT). Isolated SVG documents
    // keep gradient/shape IDs local even when two journal panels are open at once.
    function illustration(body) {
      return 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 360">${body}</svg>`)
    }
    const glints = Array.from({ length: 62 }, (_, i) =>
      `<path fill="white" opacity=".${i % 6 + 3}" transform="translate(${i * 163 % 715} ${i * i * 11 % 345}) scale(.${i % 5 + 2})" d="M0-7Q1-1 6 0Q1 1 0 7Q-1 1-6 0Q-1-1 0-7"/>`).join('')
    const journalArt = {
      furina: illustration(`
        <defs>
          <radialGradient id="pool"><stop stop-color="#f4ffff"/><stop offset=".26" stop-color="#70ebff"/><stop offset=".6" stop-color="#2e8ddb"/><stop offset="1" stop-color="#345ec8" stop-opacity="0"/></radialGradient>
          <linearGradient id="ribbon" x2=".3" y2="1"><stop stop-color="#c8ffff"/><stop offset=".18" stop-color="#5fc9ff"/><stop offset=".52" stop-color="#1a52ac"/><stop offset=".82" stop-color="#183580"/><stop offset="1" stop-color="#967ff9"/></linearGradient>
          <linearGradient id="glass" x2=".75" y2=".9"><stop stop-color="white"/><stop offset=".32" stop-color="#47eaff"/><stop offset=".74" stop-color="#2144b7"/><stop offset="1" stop-color="#83f7ff"/></linearGradient>
          <linearGradient id="gold" x2=".28" y2="1"><stop stop-color="#fffce0"/><stop offset=".4" stop-color="#ffda87"/><stop offset=".7" stop-color="#b87c39"/><stop offset=".91" stop-color="#ffeb9e"/><stop offset="1" stop-color="#fffce2"/></linearGradient>
          <radialGradient id="pearl" cx=".41" cy=".35" r=".66"><stop stop-color="white" stop-opacity="0"/><stop offset=".68" stop-color="#a0dfff" stop-opacity=".1"/><stop offset=".88" stop-color="#95eaff" stop-opacity=".55"/><stop offset="1" stop-color="#ffbfff" stop-opacity=".95"/></radialGradient>
          <g id="bubble"><circle r="22" fill="url(#pearl)" stroke="#cbffff" stroke-opacity=".72"/><path d="M-18-5Q-16-16-5-17M8 18L15 13" stroke="white" stroke-linecap="round" stroke-width="2.4" fill="none"/><circle cx="-4" cy="-12" r="2" fill="white"/></g>
          <g id="wing"><path d="M-6 45C-84 40-128-43-69-36C-42-31-40-5-66 6Q-37-49-111-46Q-77-57-67-37C-111-26-62 34-6 45Z" fill="url(#gold)"/><path d="M-94-17Q-78 16-47 23C-73 7-66-9-94-17M-104 3Q-85 32-48 33Q-72 26-104 3" fill="#dbffff"/></g>
        </defs>
        <ellipse cx="450" cy="205" rx="355" ry="300" fill="url(#pool)"/>
        <path fill="#a6fbff" opacity=".25" d="M363 0h54L219 350H73zM447 0h18L345 360H228zM525 0h38l37 360H464z"/>
        <g transform="translate(448 164)" fill="none" stroke="#ceefff"><circle r="168" opacity=".35"/><circle r="156" opacity=".6" stroke-dasharray="2 9"/><circle r="127" opacity=".55" stroke="#fff4ce"/><path d="M-156 0H156M0-156V156M-127 0 0-127 127 0 0 127Z" opacity=".35"/></g>
        <path fill="url(#ribbon)" d="M134 0H590C374 13 304 39 266 163S194 293 49 309C248 240 139 60 134 0M604 0H720V303Q550 335 556 261C685 216 664 91 604 0"/>
        <path fill="#0f327b" opacity=".78" d="M176 0H358C154 64 316 211 104 276C276 160 157 99 176 0M634 0H700Q738 230 574 258Q714 153 634 0"/>
        <path fill="none" stroke="#b6faff" stroke-width="3" d="M36 305C364 276 144-6 576-4M600-3C678 88 680 230 566 258"/>
        <path fill="none" stroke="url(#gold)" d="M10 318C365 272 156-16 555 5M588-5Q764 232 497 272M602 0Q773 230 502 279"/>
        <path fill="url(#glass)" opacity=".67" d="M0 301Q138 381 369 271Q251 367 607 292Q644 279 720 218V360H0Z"/>
        <g stroke="#b0ffff" fill="none" transform="translate(448 276)">
          <ellipse rx="155" ry="16" opacity=".45"/><ellipse rx="124" ry="11"/><ellipse rx="80" ry="7" opacity=".7"/><ellipse rx="59" ry="5" stroke="white" stroke-width="2"/>
          <path d="M-454 20C-185 97-174-74 289 18M-388 51C-196-8-29 99 308-16M-333 24C-147-85 193 119 330-47" opacity=".65"/>
        </g>
        <g transform="translate(448 181)">
          <use href="#wing"/><use href="#wing" transform="scale(-1 1)"/>
          <path d="M0-87C-8-49-52-29-52 3A52 52 0 0 0 52 3C52-29 8-49 0-87Z" fill="#10347a" stroke="url(#gold)" stroke-width="5"/>
          <path d="M0-67C-8-40-44-23-44 3A44 44 0 0 0 44 3C44-23 8-40 0-67Z" fill="url(#glass)" stroke="white" stroke-width="2"/>
          <path d="M0-64Q-13-20-39 1L0 43 39 1Q9-22 0-64L-13-1 0 43 13-1Z" fill="#d4ffff" opacity=".29"/>
          <path fill="white" d="M0-34Q2-3 26 0Q3 3 0 29Q-3 3-26 0Q-2-3 0-34M-36-6Q-42 12-27 23Q-32 6-36-6"/>
          <path d="M-37-71L-60-111-24-92 0-129 24-92 60-111 37-71Q0-86-37-71Z" fill="#173776" stroke="url(#gold)" stroke-linejoin="round" stroke-width="5"/>
          <path fill="url(#gold)" d="M-56-109L-23-92-34-77ZM56-109L23-92 34-77ZM0-126L15-100 0-83-15-100ZM0 52L10 66 0 83-10 66Z"/>
          <path fill="#47eaff" d="M0-116L8-100 0-91-8-100Z"/><circle cy="-132" r="5" fill="white"/>
        </g>
        ${glints}
        ${[[137,75,2],[186,130,.65],[268,215,.55],[282,151,.29],[321,92,.64],[593,149,.72],[567,228,.33],[685,251,2.45],[661,119,.45],[219,283,.85],[60,206,.38],[600,68,.22],[70,288,.28],[325,268,.26]].map(([x,y,s]) => `<use href="#bubble" transform="translate(${x} ${y}) scale(${s})"/>`).join('')}`),
      breeze: illustration(`
        <defs><g id="fir"><path d="M0-52L-14-17H-9L-20 0H20L10-17H14Z"/><path d="M0-45L2 0H17L8-18H12Z" fill="#174e4c" opacity=".25"/></g></defs>
        <circle cx="474" cy="135" r="111" fill="#fffee0"/><path fill="white" opacity=".85" d="M174 88Q233 41 268 76Q312 46 335 91L423 97H146ZM511 129Q539 85 593 97Q620 63 669 98L720 95V137Z"/>
        <path fill="#9dd2c5" d="M62 292L250 154 309 182 365 112 509 223 655 102 720 172V360H0Z"/>
        <path fill="#e0f5e8" d="M300 193L365 112 432 164 365 142 348 163 348 142ZM607 145L655 102 714 166 659 128 630 151 641 126Z"/>
        <path fill="#68b498" d="M144 308Q396 156 494 226Q606 214 720 149V360H0Z"/>
        <g transform="translate(487 151)"><path d="M-22 90L-13 5H13L22 90Z" fill="#fff6cf"/><path d="M0 90V4H14L23 90Z" fill="#e1bd90"/><path d="M-21 4L0-26 21 4ZM-6 90V75Q0 65 6 75V90Z" fill="#ad664a"/>
          ${[30,120,210,300].map(a=>`<g transform="rotate(${a})"><path d="M0 0V-94" stroke="#745a4d" stroke-width="4"/><path fill="#fffcdf" d="M3-90H25L9-21H3Z"/></g>`).join('')}<circle r="7" fill="#875043"/>
        </g>
        <g fill="#3f947e">${[252,287,301,323,384,559,610,646,684,714].map((x,i)=>`<use href="#fir" transform="translate(${x} ${223+i%4*12}) scale(${.7+i%5*.32})"/>`).join('')}</g>
        <path d="M0 324Q385 176 720 242V360H0Z" fill="#b2d881"/><path d="M477 229Q531 243 390 267T550 361H437Q298 297 364 273T477 229" fill="#f1f2bb"/>
        <path d="M99 330Q313 349 720 224V360H0Z" fill="#6bbb8e"/><g fill="none" stroke="white" stroke-width="2" opacity=".78"><path d="M-12 213Q163 304 398 116M71 233Q190 271 410 95M549 208Q650 191 763 50"/></g>
        <g fill="#39785e"><use href="#fir" transform="translate(629 302) scale(2)"/><use href="#fir" transform="translate(679 306) scale(3)"/></g>
        ${glints}`),
      starlight: illustration(`
        <defs>
          <radialGradient id="orb" cx=".22" cy=".15" r=".85"><stop stop-color="#ffe6cd"/><stop offset=".27" stop-color="#cda8ff"/><stop offset=".64" stop-color="#7056b8"/><stop offset="1" stop-color="#232551"/></radialGradient>
          <linearGradient id="tail"><stop stop-color="#f6c1ff" stop-opacity="0"/><stop offset="1" stop-color="#fff"/></linearGradient>
        </defs>
        <g fill="none" stroke="#ccb5ff" opacity=".37" transform="rotate(-24 460 187)"><ellipse cx="460" cy="187" rx="344" ry="83"/><circle cx="460" cy="187" r="169"/><circle cx="460" cy="187" r="153" stroke-dasharray="2 9" stroke-width="3"/></g>
        ${glints}
        <g transform="translate(469 183) rotate(-24)"><ellipse rx="221" ry="42" fill="none" stroke="#917ede" stroke-width="4"/><circle r="106" fill="url(#orb)" stroke="#ecd6ff" stroke-width="1.5"/>
        <path d="M-221 0A221 42 0 0 0 221 0A221 26 0 0 1-221 0Z" fill="#e5c3ff"/><path d="M-257 0A257 56 0 0 0 257 0" fill="none" stroke="#fff1d8"/><circle cx="-171" cy="40" r="9" fill="#ffeab6"/><circle cx="151" cy="-78" r="17" fill="url(#orb)"/></g>
        <path stroke="url(#tail)" stroke-width="2" d="M70 52L306 134M390 245L663 336M10 267L198 334"/><path fill="#fff3be" d="M304 110Q305 133 326 134Q305 135 304 158Q303 135 282 134Q303 133 304 110"/>`),
    }

    const CSS = `
.mys-section{max-width:820px;color:var(--dsw-alias-label-primary);display:flex;flex-direction:column;gap:14px}
.mys-head{display:flex;flex-direction:column;gap:4px}
.mys-title{margin:0;font-size:18px;font-weight:600;line-height:26px}
.mys-intro{margin:0;font-size:13px;line-height:20px;color:var(--dsw-alias-label-tertiary)}
.mys-settings-group{display:flex;flex-direction:column;gap:8px}
.mys-card-head{display:flex;align-items:flex-start;gap:12px}
.mys-card-head-text{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px}
.mys-card-title{margin:0;font-size:14px;font-weight:600;line-height:22px}
.mys-card-desc{font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary)}
.mys-actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.mys-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:6px;height:36px;padding:0 14px;font:inherit;font-size:14px;line-height:22px;border-radius:var(--dsw-radius-md,8px);cursor:pointer;white-space:nowrap;transition:background .12s ease,color .12s ease,border-color .12s ease}
.mys-btn:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary,#4d6bfe));outline-offset:2px}
.mys-btn[disabled]{opacity:.5;cursor:default}
.mys-btn-sm{height:28px;padding:0 10px;font-size:12px;line-height:18px;border-radius:var(--dsw-radius-sm,6px)}
.mys-btn-outline{border:.5px solid var(--dsw-alias-border-l3);background:transparent;color:var(--dsw-alias-label-primary)}
.mys-btn-outline:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.08))}
.mys-btn-primary{border:.5px solid transparent;background:var(--dsw-alias-button-primary-fill,#4d6bfe);color:var(--dsw-alias-label-primary-foreground,#fff);font-weight:500}
.mys-btn-primary:hover{background:var(--dsw-alias-button-primary-hover,#3f5ae0)}
.mys-btn-ghost{border:.5px solid transparent;background:transparent;color:var(--dsw-alias-label-primary)}
.mys-btn-ghost:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.08))}
.mys-danger-text{color:var(--dsw-alias-state-error-primary,#d93026)}
.mys-account{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:13px;line-height:20px;min-width:0;max-width:100%}
.mys-meta{color:var(--dsw-alias-label-tertiary);font-size:12px}
.mys-row{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.mys-row-label{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.mys-row-title{font-size:13px;line-height:20px}
.mys-row-desc{font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary)}
.mys-row input[type=checkbox]{flex:none;width:15px;height:15px;margin:0;cursor:pointer;accent-color:var(--dsw-alias-button-primary-fill,#4d6bfe)}
.mys-switch{position:relative;flex:none;box-sizing:border-box;width:36px;height:20px;padding:0;border:none;border-radius:999px;cursor:pointer;background:var(--dsw-alias-border-selected);transition:background .15s ease}
.mys-switch[aria-checked=true]{background:var(--dsw-alias-brand-primary)}
.mys-switch:disabled{opacity:.5;cursor:default}
.mys-switch:focus-visible{outline:2px solid var(--dsw-alias-brand-primary,#4d8dff);outline-offset:2px}
.mys-knob{position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:var(--dsw-alias-switch-thumb);transition:transform .15s ease}
.mys-switch[aria-checked=true] .mys-knob{transform:translateX(16px)}
.mys-window{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.mys-time{box-sizing:border-box;font:inherit;font-size:12px;height:28px;padding:0 8px;border-radius:6px;border:.5px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1,transparent);color:var(--dsw-alias-label-primary)}
.mys-time:focus-visible{outline:2px solid var(--dsw-focus-ring-color,var(--dsw-alias-brand-primary,#4d6bfe));outline-offset:1px}
.mys-banner{box-sizing:border-box;border-radius:10px;padding:10px 12px;font-size:13px;line-height:20px;display:flex;flex-direction:column;gap:6px;border:.5px solid transparent}
.mys-banner[hidden]{display:none}
.mys-banner[data-tone=error]{background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 8%,transparent);border-color:var(--dsw-alias-state-error-secondary);color:var(--dsw-alias-state-error-primary)}
.mys-banner[data-tone=warn]{background:var(--dsw-alias-state-warn-tertiary);border-color:var(--dsw-alias-state-warn-secondary);color:var(--dsw-alias-state-warn-label)}
.mys-banner[data-tone=ok]{background:var(--dsw-alias-state-success-tertiary);border-color:var(--dsw-alias-state-success-secondary);color:var(--dsw-alias-state-success-primary)}
.mys-banner-actions{display:flex;gap:8px;flex-wrap:wrap}
.mys-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(220px,100%),1fr));gap:10px}
.mys-field{display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--dsw-alias-label-tertiary)}
.mys-input{box-sizing:border-box;font:inherit;font-size:12px;height:28px;padding:0 8px;border-radius:6px;border:.5px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1,transparent);color:var(--dsw-alias-label-primary);width:100%}
.mys-input:focus-visible{outline:2px solid var(--dsw-focus-ring-color,var(--dsw-alias-brand-primary,#4d6bfe));outline-offset:1px}
.mys-table{width:100%;border-collapse:collapse;font-size:12px}
.mys-table th{text-align:left;font-weight:500;color:var(--dsw-alias-label-tertiary);padding:4px 6px;border-bottom:.5px solid var(--dsw-alias-border-l2)}
.mys-table td{padding:4px 6px;border-bottom:.5px solid var(--dsw-alias-border-l2)}
.mys-tag{display:inline-block;font-size:11px;line-height:16px;padding:0 6px;border-radius:6px;background:var(--dsw-alias-bg-layer-3,#eceff3);color:var(--dsw-alias-label-secondary,#4b5563)}
.mys-tag[data-tone=ok]{background:var(--dsw-alias-state-success-tertiary);color:var(--dsw-alias-state-success-primary)}
.mys-tag[data-tone=warn]{background:var(--dsw-alias-state-warn-tertiary);color:var(--dsw-alias-state-warn-label)}
.mys-tag[data-tone=error]{background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 13%,transparent);color:var(--dsw-alias-state-error-primary)}
.mys-logs{max-height:200px;overflow:auto;display:flex;flex-direction:column;gap:4px;font-size:12px;line-height:18px;font-family:var(--ds-font-family-code)}
.mys-log{display:flex;gap:8px}
.mys-log-time{color:var(--dsw-alias-label-tertiary);flex:none}
.mys-log[data-level=warn] .mys-log-text{color:var(--dsw-alias-state-warn-label)}
.mys-log[data-level=error] .mys-log-text{color:var(--dsw-alias-state-error-primary)}
.mys-empty{font-size:12px;color:var(--dsw-alias-label-tertiary)}
.mys-overlay{position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;background:rgba(15,23,42,.45);padding:24px}
.mys-captcha-viewport[data-active=false]{height:0;overflow:hidden}
.mys-captcha-start{font:inherit;color:inherit;border:1px solid currentColor;background:transparent;border-radius:6px;padding:6px 12px;cursor:pointer}
.mys-captcha-frame{width:100%;height:420px;border:0;background:#fff;border-radius:8px}
.mys-dialog form{display:flex;flex-direction:column;gap:12px}
.mys-dialog{max-height:calc(100dvh - 48px);overflow:auto;box-sizing:border-box;width:min(380px,100%);background:var(--dsw-alias-bg-layer-1,#fff);border-radius:14px;padding:20px;display:flex;flex-direction:column;gap:12px;box-shadow:0 24px 60px rgba(0,0,0,.35);color:var(--dsw-alias-label-primary)}
.mys-dialog-title{margin:0;font-size:16px;font-weight:600}
.mys-dialog-foot{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end}
.mys-hint{font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}
.mys-list{display:flex;flex-direction:column;gap:8px}
.mys-page{
  --mys-brand:var(--dsw-alias-brand-primary);
  --mys-soft:color-mix(in srgb,var(--mys-brand) 8%,transparent);
  --mys-line:var(--dsw-alias-border-l1);
  container:mys-shell / inline-size;box-sizing:border-box;height:100%;min-width:0;overflow:auto;
  display:flex;flex-direction:column;gap:14px;padding:24px clamp(12px,3%,32px) 36px;
  color:var(--dsw-alias-label-primary);overflow-wrap:anywhere;
  background:linear-gradient(165deg,var(--mys-soft),transparent 380px),var(--dsw-alias-bg-base);
}
.mys-page>:not(.mys-overlay){box-sizing:border-box;width:100%;max-width:880px;margin-inline:auto;flex:none}
.mys-page-head,.mys-overview,.mys-plan-head,.mys-plan-footer{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px 16px}
.mys-page-title{display:flex;align-items:center;gap:10px;margin:0;font-size:21px;font-weight:650;line-height:30px}
.mys-page-title img{border-radius:10px}
.mys-page .mys-gear{border-color:var(--mys-line);min-height:32px}
.mys-page>dialog.mys-appearance{
  container:mys-picker / inline-size;width:min(620px,100cqi,calc(100vw - 24px));margin:auto;
  border:1px solid var(--dsw-alias-border-l1);max-height:calc(100dvh - 24px);padding:clamp(14px,4cqi,22px);
  overscroll-behavior:contain;gap:16px;font-size:14px;line-height:1.5;
  --picker-line:var(--dsw-alias-border-l2);--picker-accent:var(--dsw-alias-brand-primary,#4d6bfe);
}
.mys-appearance:not([open]){display:none}
.mys-appearance::backdrop{background:rgba(8,18,42,.42)}
.mys-appearance>*{flex:none}
.mys-appearance :is(.mys-appearance-head,.mys-appearance-foot){display:flex;align-items:center;justify-content:space-between;gap:10px}
.mys-appearance .mys-appearance-head .mys-hint{margin-inline-start:auto}
.mys-appearance .mys-appearance-head .mys-btn{font-size:20px;width:30px;height:30px;border-color:transparent}
.mys-appearance .mys-appearance-grid{display:grid;gap:12px;grid-template-columns:repeat(2,minmax(0,1fr))}
.mys-appearance .mys-theme-choice{
  cursor:pointer;position:relative;display:grid;grid-template-columns:minmax(0,1fr) 18px;align-content:start;align-items:center;
  gap:4px 8px;border:1px solid var(--picker-line);border-radius:13px;padding:9px 9px 12px;
}
.mys-appearance .mys-theme-choice:has(:disabled){cursor:default}
.mys-appearance .mys-theme-choice:has(:enabled):hover{background:var(--dsw-alias-bg-layer-2)}
.mys-appearance .mys-theme-choice:has(:checked){border-color:var(--picker-accent);box-shadow:inset 0 0 0 1px var(--picker-accent);background:color-mix(in srgb,var(--picker-accent) 6%,transparent)}
.mys-appearance .mys-theme-choice:has(:focus-visible){outline:2px solid var(--dsw-alias-label-primary);outline-offset:2px}
.mys-appearance .mys-theme-choice input{position:absolute;opacity:0;inset:0;width:100%;height:100%;margin:0;cursor:inherit}
.mys-appearance .mys-theme-choice strong{font-size:13px;font-weight:600;padding-left:3px}
.mys-appearance .mys-theme-choice .mys-hint{grid-column:1/-1;padding-inline:3px}
.mys-appearance .mys-theme-mark{display:grid;place-items:center;box-sizing:border-box;width:17px;height:17px;border-radius:50%;border:1px solid var(--picker-line)}
.mys-appearance input:checked~.mys-theme-mark{border-color:var(--picker-accent);background:var(--picker-accent);color:var(--dsw-alias-bg-layer-1)}
.mys-appearance input:checked~.mys-theme-mark::before{content:'';width:8px;height:4px;border:solid currentColor;border-width:0 0 2px 2px;transform:translateY(-1px) rotate(-45deg)}
.mys-appearance .mys-theme-sample{display:block;width:100%;grid-column:1/-1;border-radius:7px;overflow:hidden;margin-bottom:5px}
.mys-appearance [data-sample=furina]{background:linear-gradient(120deg,#102958,#1666ae 55%,#87ebff)}
.mys-appearance [data-sample=breeze]{background:linear-gradient(120deg,#daf4ed,#abddcb 70%,#fdf7d7)}
.mys-appearance [data-sample=starlight]{background:radial-gradient(ellipse at 90% 0,#714996,transparent 65%),#181938}
.mys-appearance [data-sample=compact]{background:#edf2f8}
.mys-appearance .mys-appearance-foot{border-top:1px solid var(--dsw-alias-border-l1);padding-top:12px;flex-wrap:wrap}
.mys-appearance .mys-appearance-foot .mys-hint{flex:1 1 145px}
.mys-appearance .mys-appearance-foot .mys-btn{margin-inline-start:auto;border-color:var(--picker-line)}
@container mys-picker (max-width:475px){
  .mys-appearance .mys-appearance-grid{grid-template-columns:minmax(0,1fr);gap:9px}
  .mys-appearance .mys-theme-choice{grid-template-columns:minmax(0,38%) minmax(0,1fr) 18px;padding:10px;align-content:center}
  .mys-appearance .mys-theme-choice .mys-hint{grid-column:2/-1}
  .mys-appearance .mys-theme-sample{grid-column:1;grid-row:1/3;margin:0}
}
@media (prefers-reduced-motion:reduce){.mys-appearance .mys-btn,.mys-page .mys-gear{transition:none}}
.mys-switcher{display:flex;gap:4px;flex-wrap:wrap;padding:3px;border-radius:11px;background:var(--dsw-alias-bg-layer-2)}
.mys-switcher .mys-btn{border-color:transparent;font-weight:500}
.mys-switcher [aria-pressed=true]{background:var(--dsw-alias-bg-layer-1);border-color:var(--mys-line);color:var(--mys-brand);box-shadow:0 1px 3px var(--mys-line)}
.mys-page-section.mys-gs{display:grid;grid-template-columns:minmax(0,1fr);gap:14px;min-width:0}
.mys-page .mys-gs{overflow-wrap:anywhere;--mys-sea:radial-gradient(ellipse at 85% 120%,#147eae,transparent 54%),linear-gradient(110deg,#102556,#204b94 70%,#165f9f)}
.mys-page[data-mys-theme]:not([data-mys-theme=compact]) .mys-gs{--dsw-alias-bg-layer-3:var(--mys-soft)}
.mys-page .mys-gs :is(.mys-plan-head,.mys-gs-item)>*{min-width:0;max-width:100%}
.mys-page .mys-gs-detail{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;min-width:0}
.mys-gs .mys-character{cursor:pointer;width:100%;font:inherit;text-align:start;color:inherit}
.mys-gs-item{display:flex;align-items:center;gap:10px;min-width:0}
.mys-gs-item .mys-avatar{width:46px;height:46px;border-radius:10px}
.mys-gs-sub{display:flex;flex-wrap:wrap;gap:4px 12px;color:var(--dsw-alias-label-secondary);font-size:12px}
.mys-gs-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,235px),1fr));gap:10px;align-items:start}
.mys-gs-grid .mys-btn{height:auto;min-height:28px;white-space:normal;overflow-wrap:anywhere}
.mys-art{display:grid;grid-template-columns:minmax(0,1fr);align-content:start;gap:15px;min-width:0;font-size:13px;font-variant-numeric:tabular-nums}
.mys-art summary{color:var(--mys-brand);cursor:pointer;width:fit-content;font-size:12px}
.mys-art-slots,.mys-art-duo,.mys-art-body{display:grid;gap:8px;grid-template-columns:repeat(5,minmax(0,1fr))}
.mys-art-duo{grid-template-columns:repeat(2,minmax(0,1fr))}
.mys-art-body{grid-template-columns:minmax(206px,1fr) minmax(0,1.75fr);align-items:start;gap:clamp(12px,1.8cqi,22px)}
.mys-art-body aside{order:-1}
.mys-art .mys-art-body>.mys-gs-block{background:none;border:0;padding:0;gap:10px}
.mys-art-body .mys-plan-head small{color:var(--dsw-alias-label-secondary)}
.mys-art button.mys-gs-block{cursor:pointer;text-align:start;width:100%;padding:10px;align-content:start}
.mys-art button.mys-gs-block:hover,.mys-art button[aria-pressed=true]{border-color:var(--mys-brand);background:var(--mys-soft);color:var(--mys-brand)}
.mys-art button:focus-visible{outline:2px solid var(--mys-brand);outline-offset:1px}
.mys-gs .mys-grade{display:inline-flex;align-items:center;gap:5px;font-size:15px;font-weight:650;flex-wrap:wrap}
.mys-gs .mys-grade .mys-tag{color:var(--mys-brand);background:var(--mys-soft)}
.mys-gs .mys-grade [data-grade^=S]{color:var(--dsw-alias-state-warn-label);background:color-mix(in srgb,currentColor 11%,transparent)}
.mys-art [data-sign=up]{color:var(--dsw-alias-state-success-primary)}
.mys-art [data-sign=down]{color:var(--dsw-alias-state-error-primary)}
.mys-art .mys-art-warn{color:var(--dsw-alias-state-warn-label)}
.mys-art-table{width:100%;table-layout:fixed;border-collapse:collapse;font-size:12px;text-align:end}
.mys-art-table :is(td,th){padding:6px 3px;border-bottom:1px solid var(--mys-line)}
.mys-art-table th{font-weight:500;color:var(--dsw-alias-label-secondary)}
.mys-art-table th:first-child{width:32%;text-align:start}
.mys-art-table thead{background:var(--dsw-alias-bg-layer-2)}
.mys-art-note{background:var(--mys-soft);padding:10px;border-radius:9px;line-height:1.6}
.mys-art-note,.mys-art-table :is(td,th),.mys-art details{overflow-wrap:anywhere}
.mys-training-filters{padding-bottom:12px;border-bottom:1px solid var(--mys-line);font-size:13px;color:var(--dsw-alias-label-secondary)}
.mys-art-limit{display:flex;align-items:center;flex-wrap:wrap;gap:6px}
.mys-art-limit .mys-input{width:78px;height:34px;background:var(--dsw-alias-bg-layer-2)}
.mys-art-limit .mys-input[aria-invalid=true]{border-color:var(--dsw-alias-state-error-primary)}
.mys-art-lock{cursor:pointer;border:none;background:none;color:inherit;font:inherit;padding:6px 0}
.mys-art-lock:before{content:'';display:inline-block;width:14px;height:14px;line-height:14px;margin-right:6px;border:1px solid var(--mys-line);border-radius:4px;vertical-align:-2px}
.mys-art-lock[aria-pressed=true]:before{content:'✓';vertical-align:0;background:var(--mys-solid);color:white}
.mys-page .mys-art button.mys-art-lock[aria-pressed=true]{box-shadow:none;background:none}
.mys-art-result{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 10px;margin:4px 0}
.mys-art-result strong{font-size:17px}
.mys-art-list{display:grid;grid-template-columns:minmax(0,1fr);gap:7px;max-height:min(66vh,680px);overflow-y:auto;padding:3px}
.mys-art-list .mys-character-info{flex:1}.mys-art-list .mys-avatar{width:34px;height:34px;border-radius:50%}
.mys-art-slots .mys-gs-item{flex-direction:column;gap:4px;text-align:center}
.mys-art-slots .mys-character-info{justify-items:center;gap:2px}
.mys-art-slots .mys-gs-item .mys-avatar{width:clamp(34px,6cqi,60px);height:auto;aspect-ratio:1;font-size:20px;background:none}
.mys-art-slots .mys-avatar:has(img:not([hidden])){color:transparent}
.mys-art-slots button.mys-gs-block{position:relative;padding:10px 2px;justify-content:center;background:var(--dsw-alias-bg-layer-2)}
.mys-art-slots button[aria-pressed=true]:before{content:'';width:9px;height:9px;position:absolute;top:-6px;left:50%;background:var(--mys-brand);border:2px solid var(--dsw-alias-bg-layer-1);transform:translateX(-50%) rotate(45deg)}
.mys-art .mys-art-slots .mys-grade{justify-content:center;font-size:13px}
.mys-art .mys-art-slots .mys-tag{margin:0;padding:0 3px}
.mys-page .mys-art button[aria-pressed=true]{box-shadow:inset 0 0 0 1px currentColor}
.mys-page .mys-art-list button[aria-pressed=true] .mys-character-info strong:before{content:'✓ ';color:var(--mys-brand)}
.mys-page .mys-art :is(.mys-gs-item,.mys-input,.mys-switcher){min-width:0;max-width:100%}
.mys-page[data-mys-theme=furina] .mys-art button.mys-gs-block{background:linear-gradient(135deg,#fcfdff,#f1f7fe)}
.mys-page[data-mys-theme=furina] .mys-art button.mys-gs-block:is(:hover,[aria-pressed=true]){border-color:#5597db;box-shadow:inset 0 0 0 1px #5597db;background:linear-gradient(140deg,#e4f6ff,#d3e7ff)}
.mys-page[data-mys-theme=furina] .mys-art-body h3{font:600 17px/1.4 Georgia,'Songti SC',serif}
.mys-page[data-mys-theme=furina] .mys-art-table td{font-weight:650}
.mys-page[data-mys-theme=furina] .mys-art-slots .mys-grade .mys-tag{font:italic 700 14px Georgia,serif;color:#915e1b;background:none;padding:0}
.mys-page[data-mys-theme=furina] .mys-art-note{border-left:3px solid #c19c58;background:linear-gradient(120deg,#fff7e8,#ecf7ff);padding:14px}
.mys-page[data-mys-theme=furina] .mys-art-note>strong{font-size:16px}
.mys-page[data-mys-theme=breeze] .mys-art-table{background:white;border-radius:12px}
.mys-page[data-mys-theme=breeze] .mys-art-table thead{background:#def4e9}
.mys-page[data-mys-theme=breeze] .mys-art-body aside{background:white;border-radius:var(--mys-radius)}
.mys-page[data-mys-theme=starlight] .mys-art-list .mys-avatar{width:44px;height:44px;background:linear-gradient(140deg,#8663d2,#282747)}
.mys-page[data-mys-theme=starlight] .mys-art-list button[aria-pressed=true]{background:linear-gradient(120deg,#463673,#24243d)}
.mys-page[data-mys-theme=compact] :is(.mys-art,.mys-art-body,.mys-art-slots,.mys-art-list){gap:6px}
.mys-page[data-mys-theme=compact] .mys-art :is(.mys-art-head,.mys-gs-block){padding:6px;border-radius:5px;gap:3px}
.mys-page[data-mys-theme=compact] .mys-art-slots .mys-avatar{display:none}
.mys-page[data-mys-theme=compact] .mys-art-slots .mys-character-info{display:flex;gap:3px 7px;flex-wrap:wrap;justify-content:center;align-items:center}
.mys-page[data-mys-theme=compact] .mys-art-table :is(th,td){padding:3px}
.mys-page[data-mys-theme=compact] .mys-pick-row .mys-avatar{width:24px;height:24px}
.mys-page[data-mys-theme=compact] .mys-pick-row .mys-character-info{display:flex;gap:2px 8px;align-items:center;flex-wrap:wrap}
@container mys (max-width:680px){
  .mys-page .mys-art-body{grid-template-columns:minmax(0,1fr);gap:18px}
  .mys-page .mys-art-list{display:flex;overflow:auto;scroll-snap-type:x proximity}
  .mys-page .mys-art-list button.mys-gs-block{flex:0 0 max(92px,calc((100% - 14px)/3));scroll-snap-align:start;padding:7px 4px;gap:4px;text-align:center;font-size:12px}
  .mys-page .mys-art-list .mys-gs-item,.mys-page .mys-art-list .mys-plan-head{flex-direction:column;justify-content:center;gap:3px}
  .mys-page .mys-art-list .mys-character-info{font-size:10px}
  .mys-page .mys-art-list .mys-character-info strong{font-size:12px}
  .mys-page .mys-art-list .mys-grade{justify-content:center;font-size:12px}
  .mys-page .mys-art-list .mys-grade .mys-tag{padding:0 3px}
  .mys-page .mys-training-filters{font-size:12px;gap:5px}
  .mys-page .mys-art-limit .mys-input{width:62px}
}
@container mys (max-width:450px){
  .mys-page .mys-art-slots{gap:4px}
  .mys-page .mys-art-slots .mys-character-info strong,.mys-page .mys-art-slots .mys-character-info small,.mys-page .mys-art-slots .mys-grade{font-size:11px}
  .mys-page .mys-art-slots .mys-grade{gap:2px}
  .mys-page .mys-art-duo .mys-gs-item{flex-wrap:wrap}.mys-page .mys-art-duo .mys-avatar{width:34px;height:34px}
  .mys-page .mys-art .mys-gs-block{padding:8px 1px;border-radius:8px}
  .mys-page .mys-art .mys-art-body>.mys-gs-block{padding:0}
}
.mys-wishes{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;font-size:13px}
.mys-wishes input[type=file]{max-width:100%;font:inherit;min-width:0}
.mys-wishes input::file-selector-button{background:var(--mys-soft);color:var(--mys-brand);border:1px solid var(--mys-line);padding:7px 12px;border-radius:8px;cursor:pointer}
.mys-wish-row{display:grid;align-items:center;grid-template-columns:minmax(128px,1fr) auto minmax(80px,1fr) minmax(64px,1fr);gap:10px;padding:9px 0;border-bottom:1px solid var(--mys-line);font-variant-numeric:tabular-nums}
.mys-wish-row time{font-size:12px;color:var(--dsw-alias-label-secondary)}
.mys-wish-row[data-stars='5'] strong{color:var(--dsw-alias-state-warn-label)}
.mys-page .mys-wish-breakdown{display:grid;gap:9px;grid-template-columns:minmax(0,1fr)}
.mys-page .mys-intervals{width:100%;list-style:none;padding:0;margin:0;font-variant-numeric:tabular-nums}
.mys-page ol.mys-intervals{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(46%,120px),1fr));gap:9px}
@container mys (width > 715px){.mys-page ol.mys-intervals{grid-template-columns:repeat(auto-fit,minmax(15%,1fr))}}
.mys-page .mys-wishes .mys-gs-stats{display:flex;gap:7px;flex-wrap:wrap}
.mys-page .mys-wishes .mys-gs-stats .mys-gs-block{display:flex;align-items:center;gap:10px;padding:6px 10px}
.mys-page .mys-wishes .mys-gs-stats strong{font-size:15px}
.mys-page .mys-intervals li{display:grid;text-align:center;justify-items:center;gap:4px;grid-template-rows:auto auto 1fr auto;padding:12px 6px;border:1px solid var(--mys-line);border-radius:var(--mys-radius);background:var(--dsw-alias-bg-base)}
.mys-page .mys-intervals li:before{content:'✦';color:var(--mys-brand);line-height:1}
.mys-page .mys-intervals li small{color:var(--dsw-alias-label-secondary);font-size:12px}
.mys-page .mys-intervals li>span:last-child{font-size:15px;font-weight:650;color:var(--mys-brand)}
.mys-page[data-mys-theme=furina] .mys-intervals li{background:linear-gradient(160deg,#fff,#e3f2ff);border-top:2px solid #d3af6f}
.mys-page[data-mys-theme=furina] .mys-intervals li:before{color:#ae7b30}
.mys-page[data-mys-theme=furina] .mys-wish-records{padding:6px 14px;border:1px solid var(--mys-line);border-radius:var(--mys-radius);background:var(--mys-card)}
.mys-page[data-mys-theme=furina] .mys-wish-row:last-child{border:none}
.mys-page .mys-wish-timeline{margin-left:6px;padding-left:16px;border-left:2px solid var(--mys-line)}
.mys-page .mys-wish-timeline .mys-wish-row{position:relative;padding-block:12px}
.mys-page .mys-wish-timeline .mys-wish-row:before{content:'';position:absolute;left:-21px;top:18px;width:8px;height:8px;border-radius:50%;background:var(--mys-brand);box-shadow:0 0 0 3px #dbf4ea}
.mys-page .mys-wish-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,225px),1fr));gap:9px}
.mys-page .mys-wish-cards .mys-wish-row{grid-template-columns:minmax(0,1fr) auto;gap:8px;padding:12px;border-radius:12px;border:1px solid var(--mys-line);background:linear-gradient(145deg,#342d56,#161c32)}
.mys-page[data-mys-theme=starlight] .mys-intervals li:before{display:none}
.mys-page .mys-intervals .mys-avatar{width:48px;height:48px;background:linear-gradient(145deg,#6751aa,#202440);color:#f5ebff;border:1px solid #a79ada}
.mys-page[data-mys-theme=compact] .mys-wishes{gap:7px}
.mys-page[data-mys-theme=compact] .mys-wish-row{padding-block:5px}
.mys-page table.mys-intervals{border-collapse:collapse;table-layout:fixed;font-size:12px}
.mys-page .mys-intervals :is(th,td){padding:5px 3px;text-align:left;border-bottom:1px solid var(--mys-line)}
.mys-page .mys-intervals thead{background:var(--dsw-alias-bg-base)}
.mys-page .mys-intervals tr>:last-child{text-align:right}
@container mys (max-width:540px){.mys-wish-row{grid-template-columns:minmax(0,1fr) auto;gap:6px}}
.mys-gs-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,108px),1fr));gap:8px}
.mys-gs-block{display:grid;gap:7px;padding:12px;border-radius:12px;color:inherit;background:var(--dsw-alias-bg-base);border:1px solid var(--mys-line);min-width:0;text-align:start;font:inherit;font-size:13px}
.mys-character:hover{border-color:var(--mys-brand);background:var(--mys-soft)}
.mys-gs-number{font-size:22px;line-height:1.3;font-weight:650;font-variant-numeric:tabular-nums}
.mys-gs .mys-roster-tools>*{max-width:100%;box-sizing:border-box}
.mys-roster-tools{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.mys-roster-tools .mys-input{flex:1 1 135px;min-width:0;height:34px;font-size:13px}
.mys-roster-tools input.mys-input{flex-grow:2}
.mys-page :is(.mys-roster-grid,.mys-roster-preview){display:grid;gap:clamp(7px,1.3cqi,16px);grid-template-columns:repeat(auto-fill,minmax(min(46%,145px),1fr))}
.mys-page .mys-character{display:flex;flex-direction:column;gap:8px;align-items:stretch;min-width:0;padding:0;position:relative;overflow:hidden;border:1px solid var(--mys-line);border-radius:var(--mys-radius);background:var(--dsw-alias-bg-layer-1)}
.mys-page .mys-character .mys-avatar{width:100%;height:100%;color:inherit;font-size:28px;border-radius:inherit;background:none}
.mys-page .mys-portrait-flat{display:contents}
.mys-page .mys-character .mys-character-info{padding:0 10px 11px;line-height:1.4}
.mys-page .mys-character .mys-tag{background:var(--mys-soft);color:inherit}
.mys-page .mys-character:hover{border-color:var(--mys-brand);box-shadow:0 3px 12px var(--mys-soft)}
.mys-page .mys-gs [data-element=Pyro]{--tone:#f79670}.mys-page .mys-gs [data-element=Anemo]{--tone:#5cd5b8}
.mys-page .mys-gs [data-element=Geo]{--tone:#e9b450}.mys-page .mys-gs [data-element=Hydro]{--tone:#4aa7f9}
.mys-page .mys-gs [data-element=Electro]{--tone:#ad8bf3}.mys-page .mys-gs [data-element=Dendro]{--tone:#a1cc59}
.mys-page .mys-gs [data-element=Cryo]{--tone:#80d6ea}
.mys-page :is(.mys-gs-summary,.mys-talent-band){display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;font-size:13px}
.mys-page :is(.mys-gs-summary,.mys-talent-band)>*{border:1px solid var(--mys-line);border-radius:var(--mys-radius);background:var(--dsw-alias-bg-base);padding:13px 6px;display:grid;gap:3px;align-content:center;text-align:center}
.mys-page :is(.mys-gs-summary,.mys-talent-band) strong{font:700 clamp(19px,2.6cqi,28px)/1.25 system-ui;font-variant-numeric:tabular-nums}
.mys-page .mys-hero-banner{display:flex;align-items:center;justify-content:space-between;gap:12px;padding-inline:clamp(12px,3cqi,32px);border-radius:var(--mys-radius);background:var(--mys-soft);font-size:13px;overflow:hidden}
.mys-page .mys-gs .mys-hero-banner h2{font-size:clamp(19px,2.6cqi,26px);line-height:1.4;margin:5px 0;color:inherit}
.mys-page[data-mys-theme] .mys-gs .mys-hero-banner h2:before{display:none}
.mys-page .mys-hero-banner strong{color:var(--dsw-alias-state-warn-primary);letter-spacing:.13em}
.mys-page .mys-hero-banner .mys-avatar{width:clamp(96px,17cqi,175px);height:auto;aspect-ratio:1;color:inherit;font-size:32px;border-radius:0;background:none}
.mys-page :is(.mys-loadout,.mys-equipped){display:grid;grid-template-columns:minmax(0,1fr);gap:12px;align-items:start}
.mys-page .mys-equipped{align-items:stretch;grid-template-columns:repeat(auto-fit,minmax(min(100%,184px),1fr));gap:8px}
.mys-page :is(.mys-loadout>.mys-gs-detail,.mys-gs-panel,.mys-slot-empty){background:var(--dsw-alias-bg-layer-1);border:1px solid var(--mys-line);border-radius:var(--mys-radius);padding:clamp(10px,1.6cqi,18px)}
.mys-page .mys-slot-empty{font-size:12px;border-style:dashed;color:var(--dsw-alias-label-secondary)}
.mys-page .mys-stat-head{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap}
.mys-page .mys-stat-head .mys-tag{background:var(--mys-soft);color:var(--mys-brand);font-size:12px;padding:3px 8px;border-radius:12px}
.mys-page .mys-gs-panel dl{margin:6px 0 0;font-size:13px;line-height:1.55}
.mys-page .mys-gs-panel dl div{display:flex;align-items:baseline;justify-content:space-between;gap:8px;padding:10px 0;border-bottom:1px solid var(--mys-line)}
.mys-page .mys-gs-panel dt{min-width:0;overflow-wrap:anywhere}
.mys-page .mys-gs-panel dd{margin:0;min-width:0;text-align:right;font-size:15px;font-weight:650;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.mys-page .mys-gs-panel dd small{display:block;font-size:11px;font-weight:450;color:var(--dsw-alias-label-secondary)}
.mys-page .mys-gs-panel dd em{font-style:normal;color:var(--mys-brand)}
.mys-page .mys-gs-panel .mys-card-desc{display:block;margin-top:10px;line-height:1.6}
.mys-page .mys-gs-panel summary{cursor:pointer;font-size:13px;line-height:1.6;padding-top:10px;color:var(--mys-brand)}
.mys-page[data-mys-theme=compact] .mys-gs-panel dl div{padding:6px 0}
.mys-page .mys-gs-grid{align-items:stretch}
.mys-page .mys-gear-card{display:flex;flex-direction:column;gap:10px;border-radius:var(--mys-radius);padding:14px}
.mys-page .mys-gear-card>.mys-plan-head{margin-top:auto}
.mys-page .mys-gear-owner{display:flex;align-items:center;gap:8px;margin-top:auto;padding-top:9px;border-top:1px solid var(--mys-line)}
.mys-page .mys-gear-owner .mys-avatar{width:29px;height:29px}
.mys-page .mys-gear-owner .mys-btn{min-width:0}
.mys-page[data-mys-theme=furina] .mys-gs{background:linear-gradient(140deg,#ffffff9e,transparent);box-shadow:none;border:none;padding:12px 0}
.mys-page[data-mys-theme=furina] .mys-gs h2{font-family:Georgia,'Songti SC',serif}
.mys-page[data-mys-theme=furina] :is(.mys-gs-summary,.mys-talent-band,.mys-hero-banner){border-radius:var(--mys-radius);background:var(--mys-sea);color:#f6fcff;box-shadow:inset 0 0 0 1px #d6b26f99,0 4px 12px #24498812;gap:0}
.mys-page[data-mys-theme=furina] :is(.mys-gs-summary,.mys-talent-band){padding-block:14px}
.mys-page[data-mys-theme=furina] :is(.mys-gs-summary,.mys-talent-band)>*{background:none;color:inherit;border:0;border-radius:0;padding-block:2px}
.mys-page[data-mys-theme=furina] :is(.mys-gs-summary,.mys-talent-band)>*+*{border-left:1px solid #ffe59f55}
.mys-page[data-mys-theme=furina] :is(.mys-hero-banner,.mys-gs-summary,.mys-talent-band) strong{color:#ffe4a1}
.mys-page[data-mys-theme=furina] .mys-hero-banner{position:relative;isolation:isolate;background:radial-gradient(circle at 85% 48%,#c4f5ff75 8%,#93d9ff4a 14%,#f7d68f99 14.2%,transparent 14.4% 18%,#8bdfff55 18.2%,transparent 18.6%),var(--mys-sea)}
.mys-page[data-mys-theme=furina] .mys-hero-banner:before{content:'';position:absolute;inset:50% -10% -100% 20%;border-radius:50%;transform:rotate(-12deg);background:linear-gradient(#81eaff30,transparent);box-shadow:0 -1px #b5edff77,0 -8px #8abde226,0 -9px #ffdea080,0 -27px #a8daff14;z-index:-1}
.mys-page[data-mys-theme=furina] .mys-hero-banner:after{content:'✦';position:absolute;top:14%;left:37%;color:#f8eac7;text-shadow:10cqi 3cqi #afe4ff,22cqi 7cqi #ffe9a1,31cqi -1cqi #d7f2ff,50cqi 5cqi white;opacity:.8;z-index:-1}
.mys-page[data-mys-theme=furina] .mys-hero-banner .mys-avatar{margin-right:4%;filter:drop-shadow(0 4px 16px #8fdcff)}
.mys-page[data-mys-theme=furina] .mys-character{border-radius:100px 100px 15px 15px;padding:5px 5px 0;box-shadow:0 4px 10px #162e580b;text-align:center}
.mys-page .mys-arch{position:relative;aspect-ratio:1;border-radius:100% 100% 8px 8px;border:1px solid #ceb585;overflow:hidden;background:radial-gradient(circle at 50% 82%,#effdff,transparent 68%),linear-gradient(130deg,#1d4187,#43b3d8)}
.mys-page .mys-arch:after{content:'✦';position:absolute;right:0;bottom:0;left:0;color:#ffdb84;line-height:13px;background:linear-gradient(transparent,#1135708f);border-bottom:2px solid #e7c577}
.mys-page[data-mys-theme=furina] .mys-gear-card{background:linear-gradient(125deg,#fff,#f4f9ff);box-shadow:0 3px 12px #1746890b}
.mys-page[data-mys-theme=furina] .mys-gear-card .mys-avatar{background:linear-gradient(145deg,#d6f1ff,#f4f9ff);border:1px solid #dfc99b}
.mys-page[data-mys-theme=furina] .mys-gear-owner{border-color:#e5d4af}
.mys-page[data-mys-theme=breeze] :is(.mys-roster-grid,.mys-roster-preview){grid-template-columns:repeat(auto-fill,minmax(min(46%,171px),1fr));gap:14px}
.mys-page[data-mys-theme=breeze] .mys-hero-banner{background:linear-gradient(130deg,#dcf5e7,color-mix(in srgb,var(--tone,#95ead6) 42%,white));padding:12px 16px;border-radius:var(--mys-radius)}
.mys-page .mys-plate{position:relative;display:grid;justify-items:center;aspect-ratio:1.24;background:radial-gradient(circle at 65% 70%,#fff9 35%,transparent 35.5%),linear-gradient(145deg,#fff8,transparent),color-mix(in srgb,var(--tone,#abe8d7) 54%,white)}
.mys-page .mys-plate .mys-avatar{width:80%}
.mys-page .mys-plate .mys-tag{position:absolute;bottom:8px;left:8px;background:#ffffffde;padding:3px 8px;border-radius:16px}
.mys-page[data-mys-theme=breeze] .mys-gear-card{background:#f5fbf7;padding:17px;gap:13px}
.mys-page[data-mys-theme=breeze] .mys-gear-card .mys-avatar{border-radius:50%;background:#d9f3e8}
.mys-page[data-mys-theme=starlight] :is(.mys-roster-grid,.mys-roster-preview){grid-template-columns:repeat(auto-fill,minmax(min(46%,182px),1fr))}
.mys-page[data-mys-theme=starlight] .mys-gs .mys-tag{background:#383354;color:#efeaff}
.mys-page[data-mys-theme=starlight] .mys-character{isolation:isolate;justify-content:flex-end;background:radial-gradient(ellipse at top,color-mix(in srgb,var(--tone,#b193ef) 50%,#332954),#151935 80%);padding-top:74%}
.mys-page[data-mys-theme=starlight] .mys-character .mys-avatar{position:absolute;inset:0;height:auto;aspect-ratio:1;z-index:-1}
.mys-page .mys-portrait-caption{padding-top:38px;background:linear-gradient(transparent,#101129ef 36%)}
.mys-page .mys-portrait-caption .mys-character-info{color:#edebff;text-shadow:0 1px 4px #0f1135}
.mys-page .mys-portrait-caption .mys-tag{background:#383354}
.mys-page[data-mys-theme=starlight] .mys-hero-banner{background:linear-gradient(125deg,#171930 20%,#43376a,color-mix(in srgb,var(--tone,#aa95f7) 43%,#141328))}
.mys-page[data-mys-theme=starlight] .mys-hero-banner .mys-avatar{transform:scale(1.26);margin-right:6%}
.mys-page[data-mys-theme=starlight] .mys-gear-card{background:radial-gradient(ellipse at top left,#483b695c,transparent 66%),#14172d}
.mys-page[data-mys-theme=starlight] .mys-gear-card[data-stars='5']{border-top:2px solid #dfbc8a}
.mys-page[data-mys-theme=starlight] .mys-gear-card .mys-gs-item .mys-avatar{width:65px;height:65px;background:radial-gradient(#c6a3ff69,transparent 72%);filter:drop-shadow(0 2px 5px #b89bff66)}
.mys-page[data-mys-theme=compact] :is(.mys-gs-grid,.mys-roster-grid,.mys-roster-preview,.mys-equipped){grid-template-columns:minmax(0,1fr);gap:4px}
.mys-page[data-mys-theme=compact] :is(.mys-character,.mys-hero-banner,.mys-gear-line){padding:7px;display:flex;flex-direction:row;align-items:center;gap:9px;border-radius:6px}
.mys-page[data-mys-theme=compact] :is(.mys-character,.mys-hero-banner,.mys-gear-line) .mys-avatar{width:36px;height:36px;font-size:15px;border-radius:7px;background:var(--mys-soft)}
.mys-page[data-mys-theme=compact] .mys-character-info{padding:0;gap:1px}
.mys-page .mys-gear-line{flex-wrap:wrap}.mys-page .mys-gear-line>.mys-gs-item{flex:1 1 175px}
.mys-page .mys-gear-line .mys-gear-owner{margin:0 0 0 auto;border:none;padding:0}
.mys-page[data-mys-theme=compact] :is(.mys-gs-summary,.mys-gs-stats){display:flex;flex-wrap:wrap;gap:5px}
.mys-page[data-mys-theme=compact] :is(.mys-gs-summary,.mys-gs-stats)>*{display:flex;align-items:center;gap:6px;padding:5px 8px;border-radius:5px}
.mys-page[data-mys-theme=compact] :is(.mys-gs-summary,.mys-gs-stats) strong{font-size:15px}
@container mys (width > 715px){
  .mys-page .mys-loadout{grid-template-columns:minmax(0,1.8fr) minmax(210px,1fr)}
  .mys-page .mys-loadout>.mys-gs-panel{grid-column:2;grid-row:1}
  .mys-page[data-mys-theme=compact] :is(.mys-gs-grid,.mys-roster-grid,.mys-roster-preview){grid-template-columns:repeat(2,minmax(0,1fr))}
}
@container mys (max-width:560px){
  .mys-page .mys-gs-summary,.mys-page .mys-talent-band{gap:4px;font-size:12px}
  .mys-page .mys-gs-summary>*{font-size:12px}
  .mys-page .mys-character .mys-character-info{padding-inline:5px;font-size:11px}
  .mys-page .mys-hero-banner{padding-block:9px}
}
/* Keep status and verification mounted when a catalog becomes a profile or training view. */
.mys-page[data-mys-theme] .mys-gs[data-overview]{padding:0;gap:var(--mys-gap);border:none;box-shadow:none;background:none}
.mys-page .mys-inline-head{display:contents}
.mys-page[data-mys-theme] .mys-gs[data-catalog]{--catalog-inset:clamp(12px,2.25cqi,20px);--catalog-gap:clamp(10px,1.7cqi,18px);gap:var(--catalog-gap)}
.mys-page .mys-catalog-head,.mys-page .mys-catalog-filters,.mys-page .mys-wish-source{
  min-width:0;display:grid;grid-template-columns:minmax(0,1fr);gap:12px;padding:14px var(--catalog-inset);
  background:var(--dsw-alias-bg-layer-1);border:1px solid var(--mys-line);border-radius:var(--mys-radius);box-shadow:0 3px 12px #162e5808
}
.mys-page[data-mys-theme=furina] .mys-catalog-head{background:linear-gradient(115deg,#fff 25%,#f1f9ff 85%,#e2f3ff);box-shadow:inset 0 1px white,0 5px 16px #1949910a}
.mys-page .mys-catalog-title{display:flex;align-items:center;flex-wrap:wrap;gap:5px 13px}
.mys-page .mys-catalog-title h2{font-size:clamp(17px,2cqi,21px);line-height:1.4;letter-spacing:.025em}
.mys-page .mys-catalog-count{font:600 12px/1.5 system-ui;font-variant-numeric:tabular-nums;padding:3px 10px;border-radius:16px;background:var(--mys-soft);color:var(--mys-brand)}
.mys-page .mys-catalog-meta{display:flex;align-items:baseline;flex-wrap:wrap;justify-content:space-between;gap:6px 18px;padding-top:10px;border-top:1px solid var(--mys-line);color:var(--dsw-alias-label-secondary)}
.mys-page .mys-catalog-meta>*{min-width:0;max-width:100%}
.mys-page .mys-catalog-meta strong{font-size:14px;color:var(--dsw-alias-label-primary)}
.mys-page .mys-catalog-meta .mys-profile-record[open]{flex-basis:100%;line-height:1.8}
.mys-page .mys-catalog-filters{grid-template-columns:repeat(2,minmax(0,1fr));gap:clamp(8px,1.3cqi,14px)}
.mys-page .mys-catalog-filters .mys-input{height:38px;border-radius:9px;background:color-mix(in srgb,var(--dsw-alias-bg-base) 55%,var(--dsw-alias-bg-layer-1));padding-inline:10px}
.mys-page .mys-catalog-filters .mys-card-desc{grid-column:1/-1}
.mys-page [data-catalog=gsCharacters] .mys-catalog-filters{grid-template-columns:minmax(0,1.9fr) repeat(4,minmax(0,1fr))}
.mys-page [data-catalog=gsWeapons] .mys-catalog-filters{grid-template-columns:minmax(0,1.6fr) repeat(2,minmax(0,1fr))}
.mys-page [data-catalog=gsArtifacts] .mys-catalog-filters{grid-template-columns:minmax(0,1.35fr) repeat(2,minmax(0,1fr))}
.mys-page :is([data-catalog=srCharacters],[data-catalog=zzAgents]) .mys-catalog-filters{grid-template-columns:minmax(0,1.45fr) repeat(4,minmax(0,1fr))}
.mys-page :is([data-catalog=srRelics],[data-catalog=zzDiscs]) .mys-catalog-filters{grid-template-columns:minmax(0,1.35fr) repeat(2,minmax(0,1fr))}
.mys-page [data-catalog] :is(.mys-roster-grid,.mys-gs-grid,.mys-wishes){gap:var(--catalog-gap)}
.mys-page [data-catalog] .mys-wish-source select{width:auto;max-width:100%}
.mys-page .mys-wish-source label{border-top:1px solid var(--mys-line);padding-top:10px}
.mys-page[data-mys-theme=furina] .mys-roster-grid{grid-template-columns:repeat(auto-fill,minmax(min(46%,166px),1fr))}
.mys-page[data-mys-theme=furina] .mys-roster-grid .mys-character{gap:10px;padding:6px 6px 0}
.mys-page[data-mys-theme=furina] .mys-roster-grid .mys-character-info{padding-bottom:14px;gap:5px}
.mys-page[data-mys-theme=compact] .mys-gs[data-catalog]{--catalog-inset:12px;--catalog-gap:8px}
.mys-page[data-mys-theme=compact] :is(.mys-catalog-head,.mys-catalog-filters,.mys-wish-source){padding-block:9px;gap:7px;box-shadow:none}
.mys-page[data-mys-theme=compact] .mys-catalog-meta{padding-top:6px}
.mys-page[data-mys-theme=compact] .mys-catalog-title h2{font-size:16px}
.mys-page[data-mys-theme=compact] .mys-catalog-filters .mys-input{height:32px;border-radius:6px}
@container mys (max-width:820px){
  .mys-page :is([data-catalog=gsCharacters],[data-catalog=srCharacters],[data-catalog=zzAgents]) .mys-catalog-filters{grid-template-columns:repeat(4,minmax(0,1fr))}
  .mys-page :is([data-catalog=gsCharacters],[data-catalog=srCharacters],[data-catalog=zzAgents]) .mys-catalog-filters input{grid-column:1/-1}
}
@container mys (max-width:610px){
  .mys-page [data-catalog] .mys-catalog-filters{grid-template-columns:repeat(2,minmax(0,1fr))}
  .mys-page .mys-catalog-filters input,.mys-page :is([data-catalog=gsArtifacts],[data-catalog=srRelics],[data-catalog=zzDiscs]) .mys-catalog-filters select:first-of-type{grid-column:1/-1}
  .mys-page .mys-catalog-head,.mys-page .mys-wish-source,.mys-page .mys-catalog-filters{padding-block:11px;gap:9px}
  .mys-page .mys-catalog-meta .mys-profile-record{flex-basis:100%}
  .mys-page .mys-catalog-meta .mys-profile-record summary{justify-content:start;column-gap:12px}
  .mys-page .mys-catalog-title{column-gap:8px}
  .mys-page .mys-catalog-filters .mys-input{padding-inline:7px;font-size:12px}
}
@container mys (max-width:370px){
  .mys-page[lang=en-US] [data-catalog] .mys-catalog-filters{grid-template-columns:minmax(0,1fr)}
}
.mys-page .mys-profile-head{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:8px}
.mys-page .mys-game-content{display:grid;grid-template-columns:minmax(0,1fr);gap:inherit;min-width:0}
.mys-page .mys-game-progress{display:grid;gap:5px;font-size:13px;font-variant-numeric:tabular-nums}
.mys-page .mys-game-progress progress{width:100%;accent-color:var(--mys-brand)}
.mys-page .mys-identity{display:flex;align-items:center;flex-wrap:wrap;gap:5px 12px;font-size:13px;letter-spacing:.025em}
.mys-page .mys-identity>*{max-width:100%;min-width:0}
.mys-page .mys-identity>div{display:flex;align-items:center;flex-wrap:wrap;gap:4px 10px}
.mys-page .mys-identity select{width:auto;max-width:min(100%,180px);font-size:12px}
.mys-page .mys-identity>div span{font-variant-numeric:tabular-nums}
.mys-page .mys-update{position:relative;z-index:2}
.mys-page .mys-update-trigger{display:flex;align-items:center;justify-content:center;gap:7px;border-radius:9px;padding:8px 14px;font:inherit;font-weight:650;font-size:13px;cursor:pointer;color:var(--mys-brand);background:var(--dsw-alias-bg-layer-1);border:1px solid var(--mys-line)}
.mys-page .mys-update-trigger:disabled{opacity:.72;cursor:default}
.mys-page .mys-update-trigger:hover:enabled{box-shadow:0 2px 9px #142c5d33}
.mys-page .mys-update-menu{position:absolute;right:0;top:calc(100% + 6px);display:grid;width:max-content;min-width:132px;padding:6px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);box-shadow:0 12px 32px #0c224633;border:1px solid var(--mys-line);border-radius:13px}
.mys-page .mys-update-menu .mys-btn{justify-content:start;border:none;background:none;color:inherit;font-size:13px}
.mys-page .mys-update-menu .mys-btn:enabled:is(:hover,:focus-visible){background:var(--mys-soft);color:var(--mys-brand);outline-offset:-2px}
.mys-page .mys-profile-record{font-size:12px;font-variant-numeric:tabular-nums}
.mys-page .mys-profile-record summary{list-style:none;display:flex;flex-wrap:wrap;gap:4px 16px;align-items:center;cursor:pointer;padding-block:4px}
.mys-page .mys-profile-record summary::-webkit-details-marker{display:none}
.mys-page .mys-profile-record summary span{display:flex;align-items:center;gap:5px}
.mys-page .mys-profile-record summary span:first-child:before{content:'';width:6px;height:6px;border-radius:50%;background:var(--dsw-alias-state-success-primary)}
.mys-page .mys-profile-record:not([open]) summary svg:last-child{transform:rotate(-90deg)}
.mys-page .mys-profile-record[open] summary{margin-bottom:5px}
.mys-page .mys-profile{position:relative;isolation:isolate;border-radius:var(--mys-radius);background:var(--dsw-alias-bg-layer-1);padding:clamp(16px,2.8cqi,32px) clamp(16px,2.8cqi,32px) 12px;display:grid;grid-template-columns:minmax(0,1fr);gap:clamp(16px,2.25cqi,26px);font-size:12px}
.mys-page .mys-profile .mys-artwork{border-radius:inherit}
.mys-page .mys-profile .mys-artwork img{position:absolute;top:50%;transform:translateY(-50%);right:0;width:min(58%,710px);height:auto;max-width:none;mask-image:linear-gradient(90deg,transparent,#000 33%)}
.mys-page .mys-profile .mys-profile-head{align-items:start}
.mys-page .mys-profile .mys-identity>strong{font-size:clamp(22px,2.8cqi,32px);line-height:1.25;letter-spacing:.03em}
.mys-page .mys-profile .mys-identity>div{flex-basis:100%}
.mys-page .mys-rank{display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:24px;font-size:12px;font-weight:650;border:1px solid var(--mys-line);background:var(--mys-soft)}
.mys-page .mys-profile-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));width:min(100%,clamp(414px,49cqi,580px));font-size:13px;font-weight:600}
.mys-page .mys-profile-stats>*{display:grid;align-content:space-between;gap:5px;min-width:0;font:inherit;color:inherit;border:none;background:none;text-align:start;padding:0}
.mys-page .mys-profile-stats>*+*{border-left:1px solid var(--mys-line);padding-left:clamp(14px,2.8cqi,32px)}
.mys-page .mys-profile-stats button{cursor:pointer;border-radius:6px}
.mys-page .mys-profile-stats button:hover{background:#ffffff1a}
.mys-page .mys-profile-stats span{display:flex;gap:6px;align-items:center}
.mys-page .mys-profile-stats svg{flex:none}
.mys-page .mys-profile-stats strong{font-size:clamp(22px,3.1cqi,36px);line-height:1.1;font-variant-numeric:tabular-nums}
.mys-page .mys-profile .mys-profile-record{padding-top:8px;border-top:1px solid var(--mys-line)}
.mys-page[data-mys-theme=furina] .mys-profile{background:var(--mys-sea);box-shadow:0 8px 18px #18457825;border-radius:21px;color:#fff;--profile-gold:#ffe5ad}
.mys-page[data-mys-theme=furina] .mys-profile:before{content:'';position:absolute;inset:7px;border:1px solid #ffda9466;border-radius:15px;pointer-events:none}
.mys-page[data-mys-theme=furina] .mys-profile .mys-artwork:before,.mys-page[data-mys-theme=furina] .mys-profile .mys-artwork:after{content:'';position:absolute;inset:85% -22% -49% -28%;border:1px solid #abedff4d;border-radius:50%;transform:rotate(4deg);box-shadow:0 -6px 0 -5px #86d8ff4d,0 -15px 0 -14px #ffdf9559;opacity:.52}
.mys-page[data-mys-theme=furina] .mys-profile .mys-artwork:after{transform:rotate(-7deg);inset:83% -32% -34% -35%}
.mys-page[data-mys-theme=furina] .mys-profile .mys-identity>strong,.mys-page[data-mys-theme=furina] .mys-profile-stats strong,.mys-page[data-mys-theme=furina] .mys-ring strong{font-family:Georgia,'Songti SC',serif}
.mys-page[data-mys-theme=furina] .mys-profile :is(.mys-profile-record,.mys-profile-stats>*,.mys-rank){border-color:#ebf4ff38}
.mys-page[data-mys-theme=furina] .mys-profile .mys-rank{background:#f0c47816;border-color:#f8e2a257}
.mys-page[data-mys-theme=furina] .mys-profile :is(.mys-rank,.mys-profile-stats svg){color:var(--profile-gold)}
.mys-page[data-mys-theme=furina] .mys-profile :is(.mys-identity>div,.mys-profile-record,.mys-profile-stats span){color:#deefff;text-shadow:0 1px 5px #10234c}
.mys-page[data-mys-theme=furina] .mys-profile summary span:first-child:before{background:#94fbe7;box-shadow:0 0 8px #94fbe7}
.mys-page[data-mys-theme=furina] .mys-profile .mys-update-trigger,.mys-page[data-mys-theme=furina] .mys-profile-head>.mys-btn{background:linear-gradient(160deg,white,#e4f6ff);color:#174578;border-color:#def2ff}
.mys-page[data-mys-theme=furina] .mys-profile :is(button:not([role=menuitem]),summary,select):focus-visible{outline-color:var(--profile-gold)}
.mys-page:is([data-mys-theme=furina],[data-mys-theme=starlight]) .mys-profile .mys-profile-record[open]{background:#0f1939ad;border-radius:8px;padding:7px 12px;color:white}
.mys-page[data-mys-theme=breeze] .mys-profile{background:linear-gradient(130deg,#e1faee,#b5ebdc)}
.mys-page[data-mys-theme=breeze] .mys-profile .mys-artwork img{top:auto;bottom:0;transform:none;opacity:.7}
.mys-page[data-mys-theme=starlight] .mys-profile{background:linear-gradient(120deg,#29244a,#49356d)}
.mys-page[data-mys-theme=compact] .mys-profile{gap:9px;padding:12px;border:1px solid var(--mys-line)}
.mys-page[data-mys-theme=compact] .mys-profile :is(.mys-identity>strong,.mys-profile-stats strong){font-size:17px}
.mys-page .mys-profile-panel{min-width:0;display:grid;grid-template-columns:minmax(0,1fr);gap:14px;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--mys-line);border-radius:var(--mys-radius);padding:clamp(13px,2cqi,24px);font-size:13px;box-shadow:0 3px 14px #183b6f08}
.mys-page .mys-profile-panel h2{font-size:clamp(16px,1.85cqi,21px);letter-spacing:.04em}
.mys-page .mys-profile-panel button:not(.mys-character){cursor:pointer;border:none;border-radius:6px;font:inherit;font-weight:550;background:transparent;padding:4px 2px;color:inherit;min-width:0}
.mys-page .mys-profile-panel button.mys-profile-link{color:var(--mys-brand);font-size:12px}
.mys-page .mys-profile-link:after{content:'›';margin-left:7px;font-size:16px;line-height:1}
.mys-page .mys-profile-panel button:not(.mys-character):hover{background:var(--mys-soft);color:var(--mys-brand)}
.mys-page .mys-rarities{display:flex;align-items:center;flex-wrap:wrap;gap:6px 14px;font-size:12px}
.mys-page .mys-rarities strong{color:var(--mys-brand);margin-left:6px}
.mys-page .mys-rarities button:before{content:'★';margin-right:5px;color:#c38a33}
.mys-page .mys-rarities button+button:before{color:#9971cd}
.mys-page .mys-charts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--mys-gap)}
.mys-page .mys-charts .mys-profile-panel{grid-template-rows:auto 1fr}
.mys-page .mys-elements{display:grid;align-items:center;grid-template-columns:26% minmax(0,1fr);gap:4%}
.mys-page .mys-ring{display:grid;position:relative;justify-items:center;align-content:center;aspect-ratio:1}
.mys-page .mys-ring svg{position:absolute;inset:0;width:100%;height:100%}
.mys-page .mys-ring strong{font-size:clamp(19px,2.35cqi,26px);line-height:1.25}
.mys-page .mys-ring small{color:var(--dsw-alias-label-secondary)}
.mys-page .mys-legend{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:6%}
.mys-page .mys-legend button{display:flex;align-items:center;gap:6px}
.mys-page .mys-legend button:before{content:'';flex:none;width:9px;height:9px;border-radius:50%;background:var(--tone)}
.mys-page .mys-legend strong{margin-left:auto}
.mys-page .mys-levels{display:grid}
.mys-page .mys-levels button{display:grid;grid-template-columns:68px 1fr 26px;align-items:center;gap:9px;text-align:start}
.mys-page .mys-levels strong{text-align:end}
.mys-page .mys-gs-bar{display:block;background:var(--mys-soft);height:8px;border-radius:5px;overflow:hidden}
.mys-page .mys-gs-bar i{display:block;height:100%;border-radius:inherit;background:linear-gradient(90deg,var(--mys-brand),color-mix(in srgb,var(--mys-brand) 58%,#a3edff))}
.mys-page[data-mys-theme=furina] .mys-gs-bar i{background:linear-gradient(90deg,#3c76c9,#72c5f4)}
.mys-page:not([data-mys-theme=compact]) .mys-roster-preview{grid-template-columns:repeat(6,minmax(0,1fr))}
.mys-page[data-mys-theme=furina] .mys-roster-preview .mys-character{padding:0;background:linear-gradient(145deg,white,#f7fbff);border-radius:100px 100px 13px 13px}
.mys-page .mys-roster-preview .mys-arch{aspect-ratio:1.12;border-color:#ffedcb;border-radius:100px 100px 0 0;background:linear-gradient(150deg,var(--tone,#5da2ef),#ffffffbf),var(--tone,#5da2ef)}
.mys-page .mys-roster-preview .mys-arch:after{content:'';inset:3px;border:1px solid #fff9;border-radius:inherit;background:none}
.mys-page .mys-roster-preview .mys-arch .mys-avatar{border-radius:0}
.mys-page .mys-roster-preview .mys-arch .mys-tag{position:absolute;bottom:5px;left:6px;z-index:1;background:color-mix(in srgb,var(--tone,#5da2ef) 62%,#091831);color:white;border-radius:14px;padding:2px 5px;font-size:11px;font-weight:700}
@container mys (max-width:805px){
  .mys-page .mys-charts{grid-template-columns:minmax(0,1fr)}
  .mys-page .mys-elements{grid-template-columns:min(30%,130px) minmax(0,1fr)}
  .mys-page:not([data-mys-theme=compact]) .mys-roster-preview{grid-template-columns:repeat(3,minmax(0,1fr))}
  .mys-page .mys-profile .mys-artwork img{width:65%;opacity:.75;right:-5%}
}
@container mys (max-width:595px){
  .mys-page .mys-profile{padding:20px 16px 11px;gap:23px}
  .mys-page .mys-profile .mys-identity{font-size:12px;gap:6px 8px}
  .mys-page .mys-rank{font-size:11px;padding:3px 7px}
  .mys-page .mys-update-trigger{font-size:12px;padding:6px 8px;gap:4px}
  .mys-page .mys-profile .mys-artwork img{width:73%;right:0;top:41%;opacity:.56;mask-image:linear-gradient(to right,transparent 16%,#000 66%),linear-gradient(transparent,#000 30% 52%,transparent 84%);mask-composite:intersect}
  .mys-page[data-mys-theme=furina] .mys-profile .mys-artwork img{right:6%;mask-image:linear-gradient(to right,transparent 16%,#000 66% 82%,transparent),linear-gradient(transparent,#000 30% 52%,transparent 84%)}
  .mys-page .mys-profile-stats{font-size:11px;width:100%;margin-top:12px}
  .mys-page .mys-profile-stats>*{text-align:center;justify-items:center}
  .mys-page .mys-profile-stats>*+*{padding:0}
  .mys-page .mys-profile-stats span{gap:3px}
  .mys-page .mys-profile-stats svg{width:13px}
  .mys-page[lang=en-US] .mys-profile-stats span{padding-inline:5px}
  .mys-page[lang=en-US] .mys-profile-stats svg{display:none}
  .mys-page .mys-profile-record summary{justify-content:space-between;gap:5px;font-size:11px}
  .mys-page .mys-profile-panel{gap:9px;font-size:12px}
  .mys-page .mys-legend{column-gap:4%}
  .mys-page .mys-legend button{gap:4px}
  .mys-page:is([data-mys-theme=starlight],[data-mys-theme=breeze]) .mys-roster-preview{grid-template-columns:repeat(2,minmax(0,1fr))}
  .mys-page[data-mys-theme=furina] .mys-roster-preview .mys-character{gap:5px}
  .mys-page[data-mys-theme=furina] .mys-roster-preview .mys-character-info{font-size:10px;padding:0 2px 6px;gap:2px}
  .mys-page[data-mys-theme=furina] .mys-roster-preview .mys-character-info strong{font-size:12px}
}
@container mys (max-width:345px){
  .mys-page .mys-profile-stats svg,.mys-page .mys-rank svg{display:none}
  .mys-page .mys-elements{gap:3%;grid-template-columns:80px minmax(0,1fr)}
  .mys-page .mys-legend{font-size:11px;column-gap:3px}
  .mys-page .mys-ring small{font-size:9px}
}
/* One roster picker, inline or in the native modal. */
.mys-page .mys-training{display:grid;grid-template-columns:clamp(218px,21cqi,246px) minmax(0,1fr);align-items:start;gap:var(--mys-gap)}
.mys-page :is(.mys-training-picker,.mys-optimization){display:grid;grid-template-columns:minmax(0,1fr);gap:14px;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--mys-line);border-radius:var(--mys-radius);padding:clamp(12px,2cqi,24px);box-shadow:0 3px 12px #223b6308}
.mys-page .mys-training h2{font-size:clamp(17px,1.85cqi,21px);letter-spacing:.04em}
.mys-page .mys-training-picker{position:sticky;top:12px;gap:11px;padding:15px;font-size:13px;max-height:calc(100dvh - 24px);grid-template-rows:auto auto auto minmax(0,1fr);box-sizing:border-box;overflow:auto}
.mys-page .mys-training-picker h2{font-size:18px}
.mys-page .mys-training-picker .mys-tag{margin-left:auto;padding:4px 7px;font-size:12px;font-weight:600;background:var(--mys-soft);color:var(--mys-brand)}
.mys-page .mys-training-picker .mys-input{min-width:0;background:var(--dsw-alias-bg-layer-2);font-size:13px}
.mys-page .mys-training-picker input{height:40px;border-radius:10px;padding-inline:12px}
.mys-page .mys-trainees{display:grid;grid-template-columns:minmax(0,1fr);align-content:start;gap:5px;max-height:600px;overflow:auto;padding:4px;margin:-4px}
.mys-page .mys-trainee{min-width:0;background:none;cursor:pointer;border:1px solid transparent;padding:7px 9px;border-radius:12px;font:inherit;text-align:start;color:inherit;overflow-wrap:anywhere}
.mys-page .mys-trainee .mys-avatar{width:44px;height:44px;border-radius:12px;background:color-mix(in srgb,var(--tone,var(--mys-brand)) 38%,var(--dsw-alias-bg-layer-1))}
.mys-page .mys-trainee:is(:hover,[aria-pressed=true]){background:linear-gradient(115deg,var(--mys-soft),var(--dsw-alias-bg-layer-2));color:var(--mys-brand);border-color:color-mix(in srgb,var(--mys-brand) 58%,transparent)}
.mys-page .mys-trainee[aria-pressed=true] strong{color:var(--mys-brand)}
.mys-page .mys-trainee svg{margin-left:auto;flex:none}
.mys-page .mys-training-back{justify-self:start}
.mys-page .mys-training .mys-training-head{position:relative;min-height:158px;box-sizing:border-box;align-content:center;padding:24px 28px;gap:10px;overflow:hidden}
.mys-page .mys-training-head :is(.mys-identity,.mys-training-meta){padding-right:34%;position:relative}
.mys-page .mys-training-head .mys-identity h2{font-size:clamp(22px,2.6cqi,29px);color:inherit;line-height:1.3}
.mys-page[data-mys-theme] .mys-training-head h2:before{display:none}
.mys-page .mys-training-meta{font-weight:550;font-size:13px;letter-spacing:.025em}
.mys-page .mys-training-head>.mys-avatar{position:absolute;right:10%;bottom:0;width:min(33%,158px);height:auto;aspect-ratio:1;border-radius:0;background:none;color:inherit;pointer-events:none;font-size:44px;filter:drop-shadow(0 3px 9px #12245550)}
.mys-page .mys-training-head .mys-avatar:has(img:not([hidden])){color:transparent}
.mys-page .mys-training-head .mys-switcher{position:relative;align-items:center;padding:0;background:none;width:fit-content;gap:7px}
.mys-page .mys-art .mys-switcher .mys-input{width:auto}
.mys-page .mys-training-head .mys-btn,.mys-page .mys-training-switch{min-height:32px;padding:5px 11px;border-radius:18px;font-size:12px;font-weight:600;cursor:pointer;color:var(--mys-brand);background:var(--dsw-alias-bg-layer-1);border:1px solid var(--mys-line)}
.mys-page .mys-training-head .mys-btn[aria-pressed=true]{color:white;background:var(--mys-solid);box-shadow:none}
.mys-page[data-mys-theme=furina] .mys-training-head .mys-btn{color:white;border-color:#d8eefc78;background:#14366fc9}
.mys-page[data-mys-theme=furina] .mys-training-head .mys-btn[aria-pressed=true]{background:white;color:#17528f}
.mys-page[data-mys-theme=furina] .mys-training-head .mys-artwork img{width:60%;right:-3%;top:52%;opacity:.8}
.mys-page[data-mys-theme=furina] .mys-training-head .mys-training-meta{text-shadow:0 1px 5px #10234c;color:#e4f4ff}
.mys-page .mys-training-switch{display:none;align-items:center;gap:6px;border-radius:9px}
.mys-page .mys-training .mys-art-reset{color:var(--mys-brand);background:none;border:none;padding:0;font-weight:600}
.mys-page .mys-training-dialog{width:min(412px,90vw);max-height:min(840px,90dvh);padding:0}
.mys-page .mys-training-dialog::backdrop{background:#0a265777}
.mys-page .mys-training-dialog .mys-training-picker{position:relative;top:auto;padding:clamp(14px,5vw,24px);max-height:min(830px,89dvh);border:none;gap:13px}
.mys-page .mys-training-dialog .mys-trainees{max-height:655px}
.mys-page .mys-training-dialog :is(input,select,button):focus{outline:2px solid var(--mys-brand);outline-offset:2px}
.mys-page .mys-training-close{font:22px/1 system-ui;cursor:pointer;color:inherit;background:var(--mys-soft);border:0;border-radius:10px;width:32px;height:32px}
.mys-page[data-mys-theme=compact] :is(.mys-training-picker,.mys-optimization){gap:8px;padding:10px}
.mys-page[data-mys-theme=compact] .mys-trainee{padding:3px 6px;gap:6px}
.mys-page[data-mys-theme=compact] .mys-trainee .mys-avatar{width:32px;height:32px;border-radius:6px}
.mys-page[data-mys-theme=compact] .mys-art .mys-training-head{padding:12px;min-height:100px;gap:5px}
.mys-page[data-mys-theme=compact] .mys-training-head>.mys-avatar{width:min(25%,105px);right:4%}
.mys-page [data-training=true]>.mys-catalog-head{--catalog-inset:clamp(12px,2.25cqi,20px)}
.mys-page .mys-art-slots.mys-six-slots{grid-template-columns:repeat(6,minmax(0,1fr))}
.mys-page .mys-six-slots button{min-width:0;overflow-wrap:anywhere}
.mys-page .mys-six-slots + .mys-art-body .mys-art-table th:first-child{width:19%}
.mys-page .mys-six-slots + .mys-art-body .mys-art-duo>:only-child{grid-column:1/-1}
.mys-page .mys-training-picker .mys-roster-tools{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
.mys-page .mys-training-picker .mys-roster-tools select{width:100%;font-size:12px;padding-inline:5px}
@container mys (min-width:785px){
  .mys-page [data-training=true] .mys-profile-head:has(.mys-profile-record){grid-template-columns:minmax(0,1fr) minmax(0,1fr) auto;gap:16px}
  .mys-page [data-training=true] .mys-profile-record summary{justify-content:flex-end}
}
@container mys (width < 785px){
  .mys-page .mys-training{grid-template-columns:minmax(0,1fr)}
  .mys-page .mys-art-slots.mys-six-slots{grid-template-columns:repeat(3,minmax(0,1fr))}
  .mys-page .mys-training>.mys-training-picker{display:none}
  .mys-page .mys-training-switch{display:inline-flex}
  .mys-page [data-training=true] .mys-profile-record{grid-row:2;grid-column:1/-1}
}
@container mys (max-width:560px){
  .mys-page .mys-training .mys-training-head{min-height:138px;padding:18px 16px;gap:10px}
  .mys-page .mys-training-head>.mys-avatar{right:3%;width:min(38%,138px)}
  .mys-page .mys-training-head .mys-switcher{gap:5px}
  .mys-page .mys-training-head :is(.mys-btn,.mys-training-switch){padding:5px 8px;font-size:11px}
  .mys-page .mys-training-meta{font-size:11px}
  .mys-page .mys-optimization{gap:12px}
  .mys-page .mys-art-limit{flex:1 1 160px}
  .mys-page .mys-art-limit small{flex-basis:100%}
  .mys-page .mys-training-filters{align-items:flex-start}
}
.mys-character-info{display:grid;gap:4px;min-width:0;font-size:12px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
.mys-character-info strong{font-size:14px;color:var(--dsw-alias-label-primary)}
.mys-character-info .mys-tag{margin-inline-start:6px}
.mys-page-section,.mys-overview,.mys-disclosure{
  background:var(--dsw-alias-bg-layer-1);border:1px solid var(--mys-line);border-radius:16px;
  padding:16px 20px;box-shadow:0 3px 12px color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent);
}
.mys-overview{padding-block:14px}
.mys-avatar{position:relative;overflow:hidden;width:40px;height:40px;border-radius:50%;flex:none;display:grid;place-items:center;font-size:17px;font-weight:600;background:var(--mys-soft);color:var(--mys-brand)}
.mys-avatar img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.mys-account-name{font-size:15px;font-weight:600;min-width:0}
.mys-account .mys-tag{border-radius:20px;padding:2px 9px;font-size:12px}
.mys-coins{display:flex;align-items:center;gap:6px;font-size:13px;font-variant-numeric:tabular-nums}
.mys-coins svg{flex:none;color:var(--dsw-alias-state-warn-primary)}
.mys-page-section,.mys-page-section .mys-settings-group{display:flex;flex-direction:column;gap:12px}
.mys-page-section h2,.mys-page-section h3{margin:0;font-size:15px;font-weight:600;line-height:22px}
.mys-page-section h2:before{content:'';display:inline-block;width:3px;height:14px;background:var(--mys-brand);border-radius:4px;margin-right:9px;vertical-align:-1px}
.mys-page-section .mys-card-head-text{flex-direction:row;flex-wrap:wrap;align-items:baseline;gap:4px 12px}
.mys-page-section .mys-card-desc,.mys-page-section .mys-row-desc{color:var(--dsw-alias-label-secondary)}
.mys-page-section .mys-row-title{font-size:14px;font-weight:500}
.mys-choices{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
.mys-choices .mys-row{flex-wrap:nowrap;padding:10px 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:11px;cursor:pointer;transition:background .15s,border-color .15s}
.mys-choices .mys-row[data-community]{grid-column:1/-1}
.mys-choices .mys-row:has(:checked){background:var(--mys-soft);border-color:color-mix(in srgb,var(--mys-brand) 52%,var(--mys-line))}
.mys-choices .mys-row:hover:not(:has(:disabled)){border-color:var(--mys-brand)}
.mys-choices .mys-row:has(:disabled){cursor:default;opacity:.65}
.mys-choices .mys-row:has(:focus-visible),#mys-settings:focus-visible{outline:2px solid var(--mys-brand);outline-offset:2px}
.mys-choices input[type=checkbox]{accent-color:var(--mys-brand);width:17px;height:17px;cursor:inherit}
.mys-game-icon{flex:none;border-radius:50%;object-fit:cover}
.mys-choices [data-community] img{border-radius:10px}
.mys-schedule-inline{display:flex;align-items:center;gap:9px;font-size:13px}
.mys-schedule-inline label{cursor:pointer}
.mys-plan-grid{display:grid;grid-template-columns:minmax(330px,1.1fr) minmax(0,1fr);align-items:start;gap:18px}
.mys-plan-grid>.mys-row{align-items:flex-start;border-left:1px solid var(--mys-line);padding-left:18px}
.mys-plan-grid .mys-row-label{gap:6px}
.mys-plan-grid .mys-list{gap:6px}
.mys-plan-grid .mys-time{height:32px;font-size:13px;border-radius:8px;max-width:100%;font-variant-numeric:tabular-nums}
.mys-plan-grid .mys-btn-ghost:disabled{display:none}
.mys-plan-footer{padding-top:12px;border-top:1px solid var(--mys-line)}
.mys-page .mys-launch[aria-busy=true]:after{content:'';position:absolute;inset:auto 0 0;height:3px;background:currentColor;animation:mys-running 1.4s ease-in-out infinite}
@keyframes mys-running{from{transform:translateX(-100%)}to{transform:translateX(100%)}}
@media(prefers-reduced-motion:reduce){.mys-page .mys-launch[aria-busy=true]:after{animation:none}.mys-page :is(.mys-btn,.mys-switch,.mys-knob,.mys-row){transition:none}}
.mys-record-head{display:flex;align-items:baseline;flex-wrap:wrap;gap:4px 10px}
.mys-record-meta{font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}
.mys-log-snapshot{display:flex;flex-direction:column;gap:4px;padding-bottom:6px;border-bottom:1px solid var(--dsw-alias-border-l2)}
.mys-log-snapshot h4{margin:0;font-size:12px;font-weight:600;line-height:18px}
.mys-game-table{width:100%;table-layout:fixed;border-collapse:collapse;font-size:12px;line-height:18px;text-align:left;overflow-wrap:anywhere}
.mys-game-table th,.mys-game-table td{padding:10px 8px;border-bottom:1px solid var(--mys-line);vertical-align:middle}
.mys-game-table thead{background:var(--dsw-alias-bg-layer-2)}
.mys-game-table .mys-game-icon{float:left;margin:2px 9px 2px 0;width:28px;height:28px}
.mys-game-table span.mys-status{display:inline-block;border-radius:8px;padding:2px 7px;background:color-mix(in srgb,currentColor 9%,transparent);font-weight:500}
.mys-game-table .mys-empty{text-align:center;padding:16px}
.mys-game-table thead th{font-weight:400;color:var(--dsw-alias-label-secondary)}
.mys-game-table thead th:first-child{width:40%}
.mys-game-table thead th:nth-child(2){width:25%}
.mys-game-table tbody th{font-weight:500}
.mys-game-table tbody tr:last-child>*{border-bottom:0}
.mys-game-meta{display:block;font-weight:400;font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
.mys-status{color:var(--dsw-alias-label-secondary)}
.mys-status[data-outcome=signed],.mys-status[data-outcome=already],.mys-status[data-outcome=success],.mys-status[data-outcome=cached-success]{color:var(--dsw-alias-state-success-primary)}
.mys-status[data-outcome=captcha],.mys-status[data-outcome=unknown],.mys-status[data-outcome=auth-unavailable],.mys-status[data-outcome=first-bind],.mys-status[data-outcome=not-bound]{color:var(--dsw-alias-state-warn-label)}
.mys-status[data-outcome=expired],.mys-status[data-outcome=error]{color:var(--dsw-alias-state-error-primary)}
.mys-disclosure{padding-block:0}
.mys-disclosure>summary{padding:14px 0;cursor:pointer;font-size:14px;font-weight:500;line-height:20px}
.mys-disclosure>summary::marker{color:var(--dsw-alias-label-secondary)}
.mys-disclosure>.mys-grid{padding:4px 0 16px}
.mys-disclosure>summary:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-brand-primary));outline-offset:2px}
.mys-disclosure-body{display:flex;flex-direction:column;gap:16px;padding:4px 0 16px}
@container mys (max-width:710px){
  .mys-choices{grid-template-columns:repeat(2,minmax(0,1fr))}
  .mys-plan-grid{grid-template-columns:minmax(0,1fr);gap:14px}
  .mys-plan-grid>.mys-row{padding-left:0;border-left:none}
}
@container mys (max-width:490px){
  .mys-page-section,.mys-overview,.mys-disclosure{padding-inline:12px;border-radius:12px}
  .mys-choices{grid-template-columns:minmax(0,1fr);gap:7px}
  .mys-choices .mys-row{padding:8px 10px}
  .mys-game-table th,.mys-game-table td{padding:8px 3px}
  .mys-game-table .mys-game-icon{float:none;display:block;margin:0 0 5px;width:24px;height:24px}
  .mys-game-table span.mys-status{padding-inline:4px}
  .mys-game-table thead th:first-child{width:34%}
}
/* The shell includes the rail; 'mys' measures only the usable content area. */
.mys-page[data-mys-theme]{padding:0 0 30px;overflow-anchor:none;font-size:14px;line-height:1.5;--mys-gutter:clamp(12px,2.8cqi,32px);--mys-gap:clamp(12px,1.7cqi,22px);--mys-radius:16px}
.mys-page[data-mys-theme]>.mys-journal{max-width:1240px;min-width:0}
.mys-page[data-mys-theme] :is(.mys-body,.mys-content,.mys-mast,.mys-dashboard,.mys-agenda,.mys-projects,.mys-page-section,.mys-disclosure,.mys-overview,.mys-journal-nav,.mys-choices .mys-row){box-sizing:border-box;min-width:0}
.mys-page:is([data-mys-theme=furina],[data-mys-theme=breeze],[data-mys-theme=starlight]){
  --dsw-alias-label-primary:var(--mys-ink);--dsw-alias-label-secondary:var(--mys-sub);--dsw-alias-label-tertiary:var(--mys-sub);
  --dsw-alias-bg-base:var(--mys-paper);--dsw-alias-bg-layer-1:var(--mys-card);--dsw-alias-bg-layer-2:var(--mys-paper);
  --dsw-alias-border-l1:var(--mys-edge);--dsw-alias-border-l2:var(--mys-edge);--dsw-alias-border-l3:var(--mys-edge);
  --dsw-alias-brand-primary:var(--mys-accent);--dsw-alias-button-primary-fill:var(--mys-solid);--dsw-alias-button-primary-hover:var(--mys-solid);
  --dsw-alias-label-primary-foreground:white;--dsw-alias-state-warn-label:var(--mys-warn);--dsw-alias-switch-thumb:white;
  --dsw-alias-border-selected:var(--mys-edge);--dsw-alias-state-success-primary:var(--mys-good);--dsw-alias-state-error-primary:var(--mys-bad);
  --dsw-alias-state-warn-primary:var(--mys-warn);--dsw-alias-state-warn-secondary:color-mix(in srgb,var(--mys-warn) 35%,transparent);
  --dsw-alias-state-error-secondary:color-mix(in srgb,var(--mys-bad) 35%,transparent);
  color:var(--mys-ink);background:var(--mys-paper);color-scheme:light
}
.mys-page[data-mys-theme=furina]{--mys-ink:#152f55;--mys-sub:#506681;--mys-edge:#d1e2f3;--mys-card:#fdfeff;--mys-paper:#eaf4ff;--mys-solid:#225aaa;--mys-accent:#215da5;--mys-warn:#915700;--mys-good:#006f6b;--mys-bad:#b22942}
.mys-page[data-mys-theme=breeze]{--mys-ink:#163f36;--mys-sub:#49675f;--mys-edge:#d7e7df;--mys-card:white;--mys-paper:#f2f8f4;--mys-solid:#167764;--mys-accent:#116956;--mys-warn:#87501a;--mys-good:#067257;--mys-bad:#ae3040;--mys-radius:21px}
.mys-page[data-mys-theme=starlight]{--mys-ink:#f3f1ff;--mys-sub:#c1c0db;--mys-edge:#3c405d;--mys-card:#20243f;--mys-paper:#13162b;--mys-solid:#6751c5;--mys-accent:#c6b4ff;--mys-warn:#ffd184;--mys-good:#6be7ca;--mys-bad:#ff9da7;--mys-radius:14px}
.mys-page[data-mys-theme=starlight]{color-scheme:dark;background:radial-gradient(ellipse at top left,#292344,transparent 70%),var(--mys-paper)}
.mys-page[data-mys-theme=compact]{--mys-gap:10px;--mys-radius:9px;--mys-gutter:clamp(10px,2cqi,22px);--mys-solid:var(--dsw-alias-button-primary-fill,#2859b1);background:var(--dsw-alias-bg-base)}
.mys-page[data-mys-theme] .mys-dialog{border:1px solid var(--mys-line);border-radius:var(--mys-radius);border-top:3px solid var(--mys-brand);color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-1)}
.mys-page[data-mys-theme] .mys-dialog-title{color:var(--mys-brand)}
.mys-page[data-mys-theme] .mys-appearance-head{flex-wrap:wrap}
.mys-page[data-mys-theme] .mys-btn{max-width:100%;white-space:normal;height:auto;min-height:34px;padding-block:5px;overflow-wrap:anywhere;transition:none}
.mys-page[data-mys-theme] .mys-btn-sm{min-height:28px;padding-block:4px}
.mys-page[data-mys-theme] .mys-btn-outline{border-color:var(--mys-line)}
.mys-page[data-mys-theme] .mys-btn-primary{background:var(--mys-solid);color:white}
.mys-page[data-mys-theme] .mys-btn-primary:hover:enabled{filter:brightness(1.1)}
.mys-page[data-mys-theme] :is(button,summary,select,input,h2):focus-visible{outline:2px solid var(--mys-brand);outline-offset:2px}
.mys-page[data-mys-theme] .mys-switch{background:var(--dsw-alias-border-selected,#98a5b6)}
.mys-page[data-mys-theme] .mys-switch[aria-checked=true]{background:var(--mys-solid)}
.mys-page[data-mys-theme] .mys-knob{background:var(--dsw-alias-switch-thumb,#fff)}
.mys-page .mys-body,.mys-page .mys-content,.mys-page .mys-dashboard,.mys-page .mys-agenda,.mys-page .mys-projects{display:grid;grid-template-columns:minmax(0,1fr);align-content:start;gap:var(--mys-gap)}
.mys-page .mys-body{position:relative;margin:0 var(--mys-gutter);padding-top:var(--mys-gap)}
.mys-page .mys-content{container:mys / inline-size}
.mys-page .mys-mast{position:relative;isolation:isolate;overflow:hidden;color:#f4fdff;padding:20px calc(var(--mys-gutter) * 1.4) 62px;background:radial-gradient(ellipse at 70% 110%,#299ed6,transparent 62%),linear-gradient(120deg,#10224f,#1b4386 58%,#14265c)}
.mys-page .mys-artwork{position:absolute;pointer-events:none;z-index:-1;inset:0;overflow:hidden}
.mys-page .mys-scene{position:absolute;top:50%;right:0;transform:translateY(-50%);width:max(63%,610px);height:auto;max-width:none;mask-image:linear-gradient(to right,transparent,#000 27%)}
.mys-page .mys-mast[data-short=true]{padding-bottom:52px}
.mys-page .mys-mast[data-short=true] .mys-scene{opacity:.45;transform:translateY(-36%)}
.mys-page .mys-page-head{flex-wrap:nowrap;gap:8px}
.mys-page .mys-brand{display:flex;gap:10px;align-items:center;font-family:Georgia,'Songti SC',serif}
.mys-page .mys-brand>svg,.mys-page .mys-gear>svg{flex:none}
.mys-page .mys-brand .mys-page-title{font-size:20px;line-height:1.25;letter-spacing:.01em;color:inherit}
.mys-page .mys-brand small{display:block;font-size:10px;font-weight:600;letter-spacing:.35em;color:#c8efff}
.mys-page .mys-mast .mys-gear,.mys-page .mys-hero-actions .mys-btn-outline{border:1px solid #d8f0ff7a;background:#0f2355b3;color:inherit;min-height:34px;padding-inline:14px;border-radius:30px}
.mys-page .mys-mast button:focus-visible{outline-color:currentColor}
.mys-page .mys-mast .mys-gear:hover:enabled,.mys-page .mys-hero-actions .mys-btn-outline:hover:enabled{background:#173e78}
.mys-page .mys-hero{margin:clamp(22px,3.5cqi,44px) 0 0 1cqi;width:54%;display:grid;gap:20px}
.mys-page .mys-hero-copy{display:grid;gap:9px;min-width:0}
.mys-page .mys-date{font-size:12px;font-weight:600;letter-spacing:.14em;color:#c4ecff}
.mys-page .mys-date:before{content:'✦';margin-right:9px;color:#ffe7a6}
.mys-page .mys-account{flex-wrap:nowrap;gap:11px}
.mys-page .mys-account .mys-avatar{width:38px;height:38px;color:inherit;box-shadow:0 0 0 2px currentColor}
.mys-page .mys-account-name{font-size:clamp(22px,3.25cqi,39px);font-weight:650;line-height:1.3;letter-spacing:.025em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mys-page .mys-hero-meta,.mys-page .mys-hero-actions{display:flex;align-items:center;flex-wrap:wrap;gap:7px 12px;font-size:13px;line-height:1.5;font-weight:500}
.mys-page .mys-hero-meta span+span:before{content:'·';margin-right:12px}
.mys-page .mys-hero-actions #mys-run-hint{flex-basis:100%;font-size:12px}
.mys-page .mys-hero-actions .mys-launch{position:relative;overflow:hidden;min-width:152px;min-height:44px;padding:9px 20px;font-size:15px;font-weight:650;gap:9px;border-radius:24px;box-shadow:0 5px 16px #071f4526}
.mys-page .mys-launch:before{content:'✓';line-height:14px;font-size:11px;border:1px solid currentColor;border-radius:50%;width:14px}
.mys-page .mys-launch:disabled{opacity:.75;box-shadow:none}
.mys-page .mys-hero-actions .mys-launch[data-complete=true]:disabled{background:#dedede;color:#494949;border-color:#bdbdbd;outline:none;opacity:1;box-shadow:none}
.mys-page .mys-journal-nav{position:relative;z-index:3;display:grid;grid-template-columns:clamp(140px,13cqi,162px) minmax(0,1fr);gap:clamp(10px,1.6cqi,20px);align-items:stretch}
.mys-page .mys-journal-nav:where([data-pages='5']){grid-template-columns:206px minmax(0,1fr)}
.mys-page .mys-journal-nav button{display:flex;justify-content:center;align-items:center;gap:8px;min-height:42px;min-width:0;padding:7px 3px;font:inherit;line-height:1.35;font-weight:600;color:var(--dsw-alias-label-secondary);border:1px solid transparent;border-radius:10px;cursor:pointer;background:none;overflow-wrap:anywhere}
.mys-page .mys-journal-nav svg{flex:none}
.mys-page .mys-journal-nav button:where(:enabled):hover{background:var(--mys-soft)}
.mys-page .mys-journal-nav button:focus-visible{outline-offset:-3px;outline:2px solid currentColor}
.mys-page .mys-game-picker{position:relative;min-width:0;--mys-picker-icon:34px}
.mys-page .mys-game-picker .mys-game-icon{width:var(--mys-picker-icon);height:var(--mys-picker-icon);border-radius:9px}
.mys-page .mys-game-menu button>svg:first-child{width:var(--mys-picker-icon)}
.mys-page .mys-game-picker .mys-game-trigger{justify-content:start;gap:11px;width:100%;height:100%;min-height:48px;padding:5px 13px 5px 7px;color:white;background:var(--mys-solid);font-size:16px;letter-spacing:.06em;font-weight:650}
.mys-page .mys-game-picker .mys-game-trigger:hover{background:var(--mys-solid);filter:brightness(1.08)}
.mys-page .mys-game-picker .mys-game-trigger:disabled{cursor:default;opacity:.75}
.mys-page .mys-game-picker button>:last-child:not(:first-child){margin-inline-start:auto}
.mys-page .mys-game-menu{position:absolute;top:calc(100% + 10px);left:0;width:240px;box-sizing:border-box;padding:6px;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--mys-line);border-radius:16px;box-shadow:0 10px 26px #10275126}
.mys-page .mys-game-menu button{justify-content:start;gap:12px;width:100%;padding:10px;text-align:start;color:var(--dsw-alias-label-primary)}
.mys-page .mys-game-menu button[aria-checked=true]{color:var(--mys-brand);background:var(--mys-soft)}
.mys-page .mys-gs-nav,.mys-page .mys-checkin-label{min-width:0;padding-inline-start:clamp(9px,1.5cqi,20px);border-inline-start:1px solid var(--mys-line)}
.mys-page .mys-checkin-label{display:flex;align-items:center;color:var(--dsw-alias-label-secondary);font-weight:600}
.mys-page .mys-gs-nav{display:grid;grid-template-columns:repeat(var(--mys-pages),minmax(0,1fr));gap:4px}
.mys-page .mys-gs-nav button[aria-pressed=true]{color:white;background:var(--mys-solid);font-weight:700}
.mys-page[lang=en-US] .mys-game-picker .mys-game-trigger{font-size:13px;gap:7px;letter-spacing:normal}
.mys-page[lang=en-US] .mys-game-menu{width:282px;font-size:13px}
.mys-page[lang=en-US] .mys-gs-nav button{font-size:13px;gap:5px}
.mys-page .mys-dashboard{align-items:start}
.mys-page .mys-projects{gap:9px}
.mys-page .mys-dashboard :is(.mys-page-section,.mys-overview),.mys-page .mys-disclosure{border-radius:var(--mys-radius)}
.mys-page .mys-dashboard h2{font-size:17px}
.mys-page .mys-dashboard .mys-card-head-text{flex-direction:column;gap:3px}
.mys-page .mys-choices{grid-template-columns:minmax(0,1fr);gap:0}
.mys-page .mys-choices .mys-row{padding:10px 0;border:none;border-bottom:1px solid var(--mys-line);border-radius:0;background:transparent;gap:12px;transition:none}
.mys-page .mys-choices .mys-row:last-child{border-bottom:0}
.mys-page .mys-choices .mys-row:hover:not(:has(:disabled)){background:var(--mys-soft)}
.mys-page .mys-choices .mys-row-title{font-weight:620;font-size:13px}
.mys-page .mys-choices .mys-game-icon{width:39px;height:39px;border-radius:12px}
.mys-page .mys-project-record{display:flex;gap:10px;align-items:center;max-width:40%;min-width:0;font-size:12px;text-align:end;color:var(--dsw-alias-label-secondary)}
.mys-page .mys-project-record .mys-status{padding:3px 8px;border-radius:8px;background:color-mix(in srgb,currentColor 8%,transparent)}
.mys-page .mys-project-record .mys-status:not([data-outcome]),.mys-page .mys-project-record .mys-status[data-outcome=none]{background:transparent;padding:0;font-size:11px}
.mys-page .mys-project-time{font-variant-numeric:tabular-nums;font-size:11px}
.mys-page .mys-history{display:flex;gap:8px;align-items:center;justify-content:space-between;padding:0 4px;font-size:12px;color:var(--dsw-alias-label-secondary)}
.mys-page .mys-history .mys-btn{flex:none;max-width:46%;border:none;color:var(--mys-brand);font-weight:600;padding-inline:4px}
.mys-page .mys-history .mys-btn:after{content:'›';font-size:17px}
.mys-page .mys-agenda{gap:13px}
.mys-page .mys-agenda .mys-plan-grid{grid-template-columns:minmax(0,1fr);gap:14px}
.mys-page .mys-agenda .mys-plan-grid>.mys-row{padding-left:0;border:none;align-items:center}
.mys-page .mys-agenda .mys-list{background:var(--mys-soft);border-radius:12px;padding:12px;gap:7px;min-width:0}
.mys-page .mys-agenda .mys-row-label{gap:2px}
.mys-page .mys-agenda .mys-window{gap:6px}
.mys-page .mys-agenda .mys-time{font-size:15px;font-weight:650;background:var(--dsw-alias-bg-layer-1);color:var(--mys-brand);min-width:0;flex:1 1 85px;padding:2px 5px;height:36px}
.mys-page .mys-overview{display:flex;justify-content:start;align-items:center;gap:12px;background:linear-gradient(136deg,#122957,#244e9a 62%,#2f9ac4);color:#fff;border:0;position:relative;overflow:hidden;font-size:12px}
.mys-page .mys-medal{display:grid;place-items:center;width:35px;height:35px;flex:none;border-radius:50%;background:linear-gradient(160deg,#fff6ce,#ffc765);color:#795625;font:bold 17px Georgia,serif;outline:1px solid #f7da84;outline-offset:2px;box-shadow:inset 0 0 0 3px #fff5c6,inset 0 0 0 4px #b7833b}
.mys-page .mys-coin-total{display:grid;gap:3px}
.mys-page .mys-coin-total strong{font-weight:750;font-size:28px;line-height:1.2;font-variant-numeric:tabular-nums}
.mys-page .mys-coin-at{margin-left:auto;font-size:11px;max-width:48%}
.mys-page[data-mys-theme=furina] :is(.mys-brand,.mys-account-name,.mys-dashboard h2){font-family:Georgia,'Songti SC','STSong',serif}
.mys-page[data-mys-theme=furina] .mys-launch{color:#143564;background:linear-gradient(170deg,#fff,#d3f4ff);border:1px solid white;outline:1px solid #d4f8ff7d;outline-offset:2px}
.mys-page[data-mys-theme=furina] .mys-launch:focus-visible{outline:3px solid #ffdc94}
.mys-page[data-mys-theme=furina] .mys-launch:not([aria-busy=true],[data-complete=true]):after{content:'›';font-size:23px;margin-left:5px}
.mys-page[data-mys-theme=furina] .mys-body{margin-top:-29px;padding:0}
.mys-page[data-mys-theme=furina] .mys-journal-nav{padding:11px;border-radius:20px;border:1px solid #dcebf9;background:linear-gradient(white,#f6fcff);box-shadow:0 5px 16px #1436651c}
.mys-page[data-mys-theme=furina] .mys-game-picker .mys-game-trigger{background:linear-gradient(112deg,#16366f,#1c67b3);box-shadow:0 3px 10px #2964b02e}
.mys-page[data-mys-theme=furina] .mys-gs-nav button[aria-pressed=true]{position:relative;color:#16599f;background:linear-gradient(transparent,#e1f2ff);border-radius:6px}
.mys-page[data-mys-theme=furina] .mys-gs-nav button[aria-pressed=true]:before{content:'';position:absolute;inset:auto 8% -1px;height:3px;background:linear-gradient(90deg,transparent,#3272ba 30%,#4989ca 70%,transparent)}
.mys-page[data-mys-theme=furina] .mys-gs-nav button[aria-pressed=true]:after{content:'';position:absolute;bottom:-4px;width:7px;height:7px;background:linear-gradient(135deg,#f7d99c,#c6923d);border:2px solid white;transform:rotate(45deg)}
.mys-page[data-mys-theme=furina] .mys-page-section h2:before{width:9px;height:9px;transform:rotate(45deg);border-radius:0;border:2px solid white;background:linear-gradient(125deg,#8ae7ff,#2868ba);outline:1px solid #51a3d2;vertical-align:1px;margin:0 12px 0 2px}
.mys-page[data-mys-theme=furina] .mys-overview:after{content:'';position:absolute;inset:48% -15% -100% 25%;border:1px solid #ffffff4d;box-shadow:0 -9px 0 -8px #ffe4a0;border-radius:50%;transform:rotate(-15deg);pointer-events:none}
.mys-page[data-mys-theme=breeze] .mys-mast{background:linear-gradient(130deg,#eafbf0,#c9f0e3 60%,#a6e2dd);color:var(--mys-ink);padding-bottom:34px}
.mys-page[data-mys-theme=breeze] .mys-scene{top:auto;bottom:0;transform:none}
.mys-page[data-mys-theme=breeze] .mys-mast[data-short=true] .mys-scene{transform:translateY(36%)}
.mys-page[data-mys-theme=breeze] :is(.mys-date,.mys-date:before){color:var(--mys-brand)}
.mys-page[data-mys-theme=breeze] .mys-mast .mys-btn-outline{background:#f6fffbeb;border-color:#9ac9be;color:var(--mys-brand)}
.mys-page[data-mys-theme=breeze] .mys-mast .mys-btn-outline:hover:enabled{background:white}
.mys-page[data-mys-theme=breeze] .mys-journal-nav{border-bottom:1px solid var(--mys-line)}
.mys-page[data-mys-theme=breeze] .mys-journal-nav button[aria-pressed=true]{background:none;border-bottom:3px solid var(--mys-brand);color:var(--mys-brand);border-radius:0}
.mys-page[data-mys-theme=breeze] .mys-projects{background:white;border-radius:var(--mys-radius);border:1px solid var(--mys-line);padding:4px 4px 14px;gap:0}
.mys-page[data-mys-theme=breeze] .mys-projects .mys-page-section{border:none;box-shadow:none}
.mys-page[data-mys-theme=breeze] .mys-history{margin-inline:10px;padding:10px;background:#edf8f3;border-radius:13px}
.mys-page[data-mys-theme=breeze] .mys-overview{background:linear-gradient(110deg,#17665b,#318571)}
.mys-page[data-mys-theme=breeze] .mys-choices .mys-row{padding-block:14px}
.mys-page[data-mys-theme=starlight] .mys-mast{background:radial-gradient(ellipse at 85% 36%,#5d4287,transparent 66%),linear-gradient(120deg,#1c1c40,#342255);padding-bottom:32px}
.mys-page[data-mys-theme=starlight] .mys-date{color:#eed5ff}
.mys-page[data-mys-theme=starlight] .mys-gear{background:#1b1739ad;border-color:#bdb4ec88}
.mys-page[data-mys-theme=starlight] .mys-launch{color:#261847;background:linear-gradient(110deg,#e7ddff,#cab4ff);border-radius:10px}
.mys-page[data-mys-theme=starlight] .mys-segments{display:flex;gap:4px;width:min(100%,300px)}
.mys-page[data-mys-theme=starlight] .mys-segments i{flex:1;height:6px;background:#686080;border-radius:3px}
.mys-page[data-mys-theme=starlight] .mys-segments i[data-done=true]{background:linear-gradient(90deg,#af9eff,#eedfff);box-shadow:0 0 9px #c6b4ff66}
.mys-page[data-mys-theme=starlight] .mys-journal-nav{padding:6px;border-radius:14px;background:#1d203b;border:1px solid var(--mys-line)}
.mys-page[data-mys-theme=starlight] .mys-game-trigger{background:linear-gradient(110deg,#6956be,#473575)}
.mys-page[data-mys-theme=starlight] .mys-journal-nav button[aria-pressed=true]{background:linear-gradient(105deg,#6151b5,#413770);border-color:#a796fe}
.mys-page[data-mys-theme=starlight] .mys-choices{gap:9px}
.mys-page[data-mys-theme=starlight] .mys-choices .mys-row{border:1px solid var(--mys-line);background:#191d35;border-radius:12px;padding:11px;display:grid;grid-template-columns:39px minmax(0,1fr) 17px;gap:8px}
.mys-page[data-mys-theme=starlight] .mys-choices .mys-row-label{grid-column:2/-1}
.mys-page[data-mys-theme=starlight] .mys-choices .mys-row:has(:checked){background:#292947;border-color:#7565aa}
.mys-page[data-mys-theme=starlight] .mys-choices .mys-project-record{grid-column:1/3;max-width:none;text-align:start;justify-content:space-between}
.mys-page[data-mys-theme=starlight] .mys-overview{background:linear-gradient(110deg,#3c345f,#252643);border:1px solid #7565aa}
.mys-page[data-mys-theme=compact] .mys-mast{background:var(--dsw-alias-bg-layer-1);color:inherit;padding:14px var(--mys-gutter);border-bottom:1px solid var(--mys-line)}
.mys-page[data-mys-theme=compact] .mys-brand{font-family:inherit}
.mys-page[data-mys-theme=compact] .mys-brand .mys-page-title{font-size:17px}
.mys-page[data-mys-theme=compact] .mys-brand svg{width:22px;height:24px;color:var(--mys-brand)}
.mys-page[data-mys-theme=compact] .mys-mast .mys-btn-outline{color:var(--mys-brand);border:1px solid var(--mys-line);background:var(--mys-soft);border-radius:7px;min-height:28px}
.mys-page[data-mys-theme=compact] .mys-hero{display:flex;align-items:center;flex-wrap:wrap;gap:12px 24px;width:auto;margin:12px 0 0;font-size:12px}
.mys-page[data-mys-theme=compact] .mys-hero-copy{gap:3px;max-width:100%}
.mys-page[data-mys-theme=compact] :is(.mys-date,.mys-medal,.mys-launch:before,.mys-account .mys-avatar){display:none}
.mys-page[data-mys-theme=compact] .mys-account-name{font-size:16px}
.mys-page[data-mys-theme=compact] .mys-hero-meta{font-size:12px;color:var(--dsw-alias-label-secondary)}
.mys-page[data-mys-theme=compact] .mys-overview{padding:0;gap:6px;background:none;color:inherit;border-radius:0;box-shadow:none}
.mys-page[data-mys-theme=compact] .mys-coin-total strong{font-size:15px}
.mys-page[data-mys-theme=compact] .mys-coin-at{max-width:175px}
.mys-page[data-mys-theme=compact] .mys-compact-schedule{display:grid;gap:2px;flex:1 1 135px}
.mys-page[data-mys-theme=compact] .mys-hero-actions .mys-launch{min-height:33px;min-width:0;box-shadow:none;font-size:13px;padding:5px 14px;border-radius:7px}
.mys-page[data-mys-theme=compact] .mys-journal-nav button{min-height:33px;border-radius:6px;font-size:12px;padding-block:5px}
.mys-page[data-mys-theme=compact] .mys-game-picker{--mys-picker-icon:23px}
.mys-page[data-mys-theme=compact] .mys-game-picker .mys-game-icon{border-radius:5px}
.mys-page[data-mys-theme=compact] .mys-game-menu{border-radius:9px;padding:4px}
.mys-page[data-mys-theme=compact] .mys-page-section{padding:11px 14px;gap:8px;border-radius:var(--mys-radius);box-shadow:none}
.mys-page[data-mys-theme=compact] .mys-dashboard h2{font-size:14px}
.mys-page[data-mys-theme=compact] .mys-choices .mys-row{padding:6px 0;gap:8px;display:grid;grid-template-columns:24px minmax(0,1fr) minmax(0,40%) 18px}
.mys-page[data-mys-theme=compact] .mys-choices .mys-game-icon{width:24px;height:24px;border-radius:6px}
.mys-page[data-mys-theme=compact] .mys-project-record{max-width:none;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,45%);gap:4px}
.mys-page[data-mys-theme=compact] .mys-project-record .mys-status{padding:1px 3px}
.mys-page[data-mys-theme=compact] .mys-choices .mys-row-label{flex-direction:row;flex-wrap:wrap;gap:0 8px;align-items:center}
@container mys-shell (min-width:716px){
  .mys-page[lang=en-US] .mys-journal-nav{grid-template-columns:188px minmax(0,1fr)}
}
@container mys-shell (min-width:716px) and (max-width:1050px){
  .mys-page[lang=en-US] .mys-gs-nav button{flex-direction:column;gap:3px;font-size:12px;padding:4px 0}
}
@container mys-shell (min-width:840px){
  .mys-page[data-mys-theme=starlight] .mys-body{grid-template-columns:clamp(138px,15cqi,180px) minmax(0,1fr);align-items:start}
  .mys-page[data-mys-theme=starlight] .mys-journal-nav{grid-template-columns:minmax(0,1fr);position:sticky;top:12px;gap:7px;padding:10px}
  .mys-page[data-mys-theme=starlight] .mys-game-picker .mys-game-trigger{gap:5px;padding-inline:6px;font-size:13px}
  .mys-page[data-mys-theme=starlight] .mys-game-trigger .mys-game-icon{width:26px;height:26px}
  .mys-page[data-mys-theme=starlight] .mys-gs-nav{grid-template-columns:minmax(0,1fr);padding:6px 0 0;border-inline-start:none;border-top:1px solid var(--mys-line)}
  .mys-page[data-mys-theme=starlight] .mys-gs-nav button{flex-direction:row;justify-content:flex-start;gap:7px;padding:8px 4px}
  .mys-page[data-mys-theme=starlight] .mys-checkin-label{border:none;padding:4px;font-size:13px}
}
@container mys (width > 715px){
  .mys-page .mys-dashboard{grid-template-columns:minmax(0,1.4fr) minmax(300px,1fr)}
  .mys-page[data-mys-theme=starlight] .mys-dashboard{grid-template-columns:minmax(0,1.6fr) minmax(280px,1fr)}
}
@container mys (min-width:510px){
  .mys-page[data-mys-theme=starlight] .mys-choices{grid-template-columns:repeat(2,minmax(0,1fr))}
  .mys-page[data-mys-theme=starlight] .mys-choices [data-community]{grid-column:auto}
}
@container mys-shell (max-width:860px){
  .mys-page .mys-scene{width:76%;right:-6%}
  .mys-page .mys-hero{margin-left:0;width:58%}
  .mys-page .mys-hero-meta{font-size:12px;gap:6px}
  .mys-page .mys-hero-meta span+span:before{margin-right:6px}
  .mys-page .mys-gs-nav button{gap:4px;font-size:13px}
  .mys-page[data-mys-theme=furina] .mys-body{margin-top:-33px}
}
@container mys-shell (max-width:715px){
  .mys-page[data-mys-theme=furina] .mys-scene{mask-image:linear-gradient(to right,transparent 18%,#000 54%),linear-gradient(to bottom,transparent,#000 15%,#000 84%,transparent);mask-composite:intersect}
  .mys-page .mys-scene{width:88%;right:-13%;mask-image:linear-gradient(to right,transparent,#000 44%)}
  .mys-page .mys-journal-nav{grid-template-columns:minmax(0,1fr);gap:7px}
  .mys-page .mys-checkin-label{display:none}
  .mys-page .mys-game-picker .mys-game-trigger{min-height:38px;padding-block:3px;font-size:14px}
  .mys-page .mys-game-trigger .mys-game-icon{width:29px;height:29px}
  .mys-page .mys-game-picker .mys-game-menu{z-index:1;width:100%}
  .mys-page .mys-gs-nav{grid-template-columns:repeat(3,minmax(0,1fr));gap:3px;padding:0;border:none}
  .mys-page [data-pages='5'] .mys-gs-nav{grid-template-columns:repeat(6,minmax(0,1fr))}
  .mys-page [data-pages='5'] .mys-gs-nav button{grid-column:span 2}
  .mys-page [data-pages='5'] .mys-gs-nav button:nth-last-child(-n+2){grid-column:span 3}
  .mys-page .mys-gs-nav button{min-height:34px;gap:5px;padding:6px 1px;border-radius:7px;font-size:14px}
  .mys-page .mys-gs-nav svg{width:16px;height:16px}
  .mys-page[data-mys-theme=furina] .mys-journal-nav{padding:7px;border-radius:16px}
  .mys-page .mys-hero-actions .mys-launch{min-width:115px;font-size:13px;min-height:38px;padding:6px 13px}
  .mys-page .mys-hero-copy{gap:7px}
}
@container mys-shell (max-width:560px){
  .mys-page .mys-mast{padding:16px 18px 55px}
  .mys-page .mys-scene{width:410px;right:calc(18% - 145px);top:56%;mask-image:linear-gradient(to right,transparent 17%,#000 55%)}
  .mys-page[data-mys-theme=breeze] .mys-scene{right:calc(18% - 135px)}
  .mys-page .mys-brand{gap:6px}.mys-page .mys-brand svg{width:25px;height:28px}
  .mys-page .mys-brand .mys-page-title{font-size:16px}.mys-page .mys-brand small{font-size:8px}
  .mys-page .mys-mast .mys-gear{padding-inline:10px;font-size:12px}
  .mys-page .mys-hero{width:64%;gap:16px;margin-top:26px}
  .mys-page .mys-date{font-size:11px;letter-spacing:.08em}
  .mys-page .mys-account{gap:6px}.mys-page .mys-account .mys-avatar{width:24px;height:24px}
  .mys-page .mys-account-name{font-size:clamp(17px,5.25cqi,24px)}
  .mys-page .mys-hero-meta{font-size:11px}
  .mys-page[lang=en-US] .mys-gs-nav button{font-size:11px;gap:3px}
  .mys-page[lang=en-US] .mys-hero-meta span+span:before{display:none}
  .mys-page[lang=en-US] .mys-hero-meta{align-items:start;flex-direction:column;gap:3px}
  .mys-page[lang=en-US] .mys-gs-nav svg{width:14px;height:14px}
  .mys-page[lang=en-US] .mys-hero-meta span{max-width:100%}
  .mys-page .mys-choices .mys-row{gap:8px}
  .mys-page .mys-dashboard .mys-project-record{max-width:30%;flex-direction:column;gap:3px}
  .mys-page[data-mys-theme=starlight] .mys-dashboard .mys-project-record{max-width:none;flex-direction:row}
  .mys-page[data-mys-theme=compact] .mys-dashboard .mys-project-record{max-width:none;grid-template-columns:minmax(0,1fr)}
  .mys-page[data-mys-theme=compact] .mys-choices .mys-row{grid-template-columns:24px minmax(0,1fr) minmax(0,28%) 18px}
  .mys-page .mys-overview{gap:9px;padding:15px}
  .mys-page[data-mys-theme=compact] .mys-hero{gap:10px;justify-content:space-between}
}
@container mys-shell (max-width:375px){
  .mys-page .mys-mast{padding-inline:13px}.mys-page .mys-mast .mys-gear{padding-inline:7px}
  .mys-page .mys-brand .mys-page-title{font-size:14px}
  .mys-page .mys-scene{width:344px;right:-64px}
  .mys-page .mys-hero{width:67%}
  .mys-page .mys-gs-nav button{font-size:12px;gap:3px}
  .mys-page[lang=en-US] .mys-gs-nav svg{display:none}
  .mys-page .mys-game-menu button{gap:6px;padding-inline:5px}
  .mys-page .mys-choices .mys-game-icon{width:32px;height:32px}
  .mys-page .mys-coin-at{margin-left:0;max-width:100%}
}
.mys-badge{position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:55;display:flex;align-items:center;gap:8px;max-width:min(560px,calc(100vw - 32px));box-sizing:border-box;padding:6px 10px;border-radius:999px;font-size:12px;line-height:18px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-state-error-primary);border:1px solid var(--dsw-alias-state-error-secondary);pointer-events:auto}
.mys-badge[data-tone=warn]{color:var(--dsw-alias-state-warn-label);border-color:var(--dsw-alias-state-warn-secondary)}
.mys-badge-text{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mys-badge-close{flex:none;border:none;background:transparent;color:inherit;font:inherit;cursor:pointer;opacity:.8;padding:0 2px}
.mys-badge-close:hover{opacity:1}
`

    const zh = {
      pluginSettings: '插件配置', appearance: '外观', themeTitle: '界面主题', themeClose: '关闭配置', themeReset: '恢复默认',
      themeHint: '配色与布局一起切换，选择后自动保存到当前配置档。',
      themeLoading: '正在读取手记设置…', themeUpgrade: '当前宿主不支持切换主题。请升级插件宿主端。',
      themeReadOnly: '界面主题只读。当前配置档无法编辑此设置。', themeLocked: '主题未保存。当前配置档已变为只读。',
      themeFailed: '主题未保存。请检查配置后重新选择。', themeConflict: '主题已在其他窗口更改，本次未保存。请重新选择。',
      themeUnconfirmed: '主题保存结果未确认，等待与宿主同步。',
      theme_furina: '沫芒水镜 · 芙宁娜（默认）', theme_furina_desc: '深蓝水幕、悬浮导航与金边拱窗',
      theme_breeze: '风色手记', theme_breeze_desc: '浅绿插画、横向导航与留白清单',
      theme_starlight: '星轨夜航', theme_starlight_desc: '紫色星空、宽屏侧栏与双列卡片',
      theme_compact: '极简工作台', theme_compact_desc: '紧凑页签与表格，不显示大幅插画',
      smsTitle: "短信登录米游社",
      smsHint: "仅支持中国大陆 +86 手机号。点击发送后才会请求短信；如遇风控，请在下方亲自完成官方验证。不会自动重发。",
      smsPhone: "手机号（+86）",
      smsCode: "6 位短信验证码",
      smsSend: "发送验证码",
      smsResend: "重新发送",
      smsSubmit: "验证并登录",
      smsCancel: "取消",
      smsBusy: "正在处理，请稍候…",
      smsBadPhone: "请输入有效的 11 位大陆手机号。",
      smsBadCode: "请输入 6 位短信验证码。",
      smsWrongCode: "验证码不正确或已失效，请重新输入。",
      smsFailed: "请求未完成。请检查状态后重试；若发送结果不明，请先等待短信，不会自动重发。",
      smsCooldown: "请等待倒计时结束后再发送。",
      smsRateLimited: "请求过于频繁，请稍后重新登录。",
      smsOfficialAction: "账号需要官方实名、身份验证或恢复操作。请前往米游社官方客户端处理，再重新登录；插件无法代办。",
      smsGameValidation: "新登录未保存：游戏凭据只读校验失败。已有登录未被替换，请取消后核对账号并重试。",
      smsCommunityValidation: "新登录未保存：已启用社区的凭据只读校验失败。已有登录未被替换，请取消后核对账号与社区设置。",
      smsOutcomeUnknown: "请求可能已经送达，但结果未确认。不会自动重试；请先等待短信或到官方客户端核对，不要立即重复发送。",
      smsStage: "失败阶段", smsRetcode: "官方返回码",
      smsStage_sms: "发送短信", smsStage_login: "短信登录", smsStage_ltoken: "换取 LToken", smsStage_cookie: "换取 Cookie 凭据",
      smsRejected: "官方接口明确拒绝了本次请求。不会自动重试；请取消后检查账号状态，必要时前往官方客户端处理。",
      smsInvalidResponse: "官方响应格式不符合预期，本次未保存新登录。请取消后检查官方服务状态。",
      smsNetwork: "未能完成官方接口的只读请求，本次未保存新登录。请检查网络后重试。",
      smsExpired: "本轮登录已过期，请取消后重新登录。",
      smsCountdown: "{seconds} 秒后可重新发送",
      smsCodeSent: "官方已确认发送。请查看手机短信。",
      smsSendPending: "等待官方确认。请勿重复发送。",
      smsSendChallenge: "需要人工验证。请在下方完成验证。",
      smsSendChallengeUnavailable: "需要人工验证，但验证框未加载。请取消后重新登录。",
      smsSendUnknown: "结果未确认。请先查看短信，不要立即重发。",
      smsSendRejected: "本次发送请求未获受理。",
      smsVerification: "官方人工验证",
      smsWidgetLoading: "正在加载官方验证…",
      smsWidgetStart: "开始人工验证", smsWidgetOpening: "正在打开官方验证…",
      smsWidgetOpenFailed: "官方验证界面未能打开。请取消后重新登录；不会自动重发短信。",
      smsWidgetFailed: "人工验证未完成或加载失败。请取消后重新登录；不会自动发送短信。",
      smsSuccess: "登录成功，凭据已完成只读校验。",
      smsSuccessWarning: "游戏凭据校验通过；社区只读校验未通过，请查看社区状态。",
      communityItem: '大别野',
      communityNoToken: "社区凭据不完整，请重新短信登录；不影响游戏登录。",
      communityMissingMid: "V2 社区凭据缺少必要信息，请重新短信登录；不影响游戏登录。",
      communityPartial: "上次大别野签到未完成",
      communityAccepted: "积分到账未独立验证。",
      communityNoResult: "尚无社区签到记录",
      communityRisk: "需要人工验证：请在米游社 App 手动处理后再决定是否重试。",
      communityVerifyTitle: '大别野签到需要人工验证',
      communityVerifyHint: '请亲自完成极验（最多两分钟），通过后继续本轮签到。',
      communityVerifyChecking: '正在核验并继续本轮签到…',
      communityVerifyCancelled: '本轮验证已取消，未继续签到。',
      communityVerifyExpired: '本轮验证已过期，未继续签到。',
      communityVerifyInvalidated: '签到设置已变更，本轮验证已作废。',
      communityVerifyRejected: '本轮验证未通过，请在米游社 App 处理。',
      communityVerifyBadge: `大别野需要人工验证，请打开侧栏「${APP_NAME.zh}」。`,
      communityVerifyCancel: '取消验证',
      communityVerifyReload: '重新加载验证',
      communityVerifyWidgetFailed: '未能打开验证。可重新加载，或到米游社 App 处理。',
      communityVerifySubmitting: '正在提交，请查看下方签到结果。',
      communityVerifyRequestFailed: '未能确认验证操作，请查看签到结果，不要重复提交。',
      communityBalanceRisk: "查询米游币余额时需要人工验证，请在米游社 App 处理。",
      communityUnknown: "结果不明：请先在米游社 App 核对，不要盲目重复请求。",
      communityRunActive: '任务进行中',
      communityPending: '大别野签到结果尚未确认。重试前请先在米游社 App 核对。',
      communityBalanceFail: "积分查询失败；不代表大别野签到失败。",
      communityHistorical: "历史积分快照",
      communityCurrent: "今日查询快照",
      communityBalance: "米游币余额",
      communityReceived: "快照当日已获取",
      communityRemaining: "快照当日剩余",
      communitySnapshotAt: "查询时间",
      communityNoBalance: "尚无积分查询快照",
      communityOutcomeSuccess: "接口已接受",
      communityOutcomeCached: "本机已记录今日接口接受",
      communityOutcomeRecorded: "本机已记录接口接受",
      communityOutcomeCaptcha: "待人工验证",
      communityOutcomeUnknown: "结果不明",
      communityOutcomeAuth: "社区凭据不可用",
      communityOutcomeExpired: "社区凭据已失效，请重新短信登录",
      communityOutcomeError: "失败",
      communityOutcomeSkipped: "未执行",
      outcomeSkipped: "未执行",
      nav: '米游社',
      title: APP_NAME.zh,
      intro: '在同一处选择游戏与大别野签到项目，手动和定时按已保存的项目执行。登录凭据只保存在本机。',
      account: '账号',
      accountDetails: '账号详情与诊断',
      sendDiag: '最近一次发送诊断', sendDiagEmpty: '尚未记录发送尝试。',
      diag_start: '创建登录流程', diag_send: '发送短信', diag_notSent: '未提交发送', diag_confirmed: '官方已确认发送',
      diag_challenge: '需要人工验证', diag_rejected: '请求未获受理', diag_unknown: '发送结果未确认', diagPoll: '查询发送状态失败',
      planTitle: '签到计划',
      startTime: '窗口 {index} 开始时间', endTime: '窗口 {index} 结束时间',
      showTargets: '查看签到项目',
      showAccount: '查看当前账号',
      scheduleLogin: '待登录',
      scheduleNoTargets: '未安排：未选项目',
      scheduleUnplanned: '未安排',
      gameRecordSummary: '{done}/{total} 项完成',
      accountDesc: '使用大陆 +86 手机号短信登录。凭据仅保存于本机；SToken 失效后仍需重新登录。',
      login: '短信登录',
      relogin: '重新登录',
      refresh: '续期凭据',
      refreshing: '续期中…',
      noStoken: '当前凭据不含 SToken，无法自动续期。',
      noStokenHint: '请重新短信登录获取完整凭据；无法保证长期免登录。',
      upgradeLogin: '短信登录获取 SToken',
      deleteLogin: '删除登录',
      deleteConfirm: '再次点击确认删除',
      loginDeleted: '登录数据已删除',
      logout: '退出登录',
      stateAnonymous: '未登录',
      stateActive: '已登录',
      stateExpired: '登录已失效',
      uid: '米游社 UID',
      loginAt: '登录于',
      lastRefresh: '最近续期',
      never: '从未',
      auto: '自动签到',
      enabled: '启用自动签到',
      windows: '时间窗口',
      windowsDesc: '每天随机执行一次。结束时间不晚于开始时，会自动调整为开始后 1 分钟。',
      addWindow: '添加窗口',
      remove: '删除',
      runWhenMissed: '错过窗口后补跑',
      runWhenMissedDesc: '启动时若已错过窗口且当天未签到，几分钟内自动补签。',
      nextRun: '下次执行',
      noPlan: '未安排（自动签到未启用）',
      timezone: '时区',
      notQueried: '尚未读取角色',
      noRole: '无角色',
      bound: '已绑定',
      incompatibleHost: '签到宿主端不兼容。请确认宿主与面板为同一版本，再重新加载页面。',
      accountChanged: '登录账号或会话已变更。请核对当前账号，再次点击「立即签到」。未自动重试。',
      saveConflict: '其他面板修改了设置，未保存的更改已放弃。请核对已保存设置，按需重新应用。',
      saveFeedback: '签到设置保存状态',
      useSaved: '使用已保存设置',
      recordNote: '游戏与大别野分别记录，不一定来自同一轮签到。',
      recordHistorical: '历史记录',
      coinHeading: '账号米游币快照',
      projects: '签到项目',
      projectsDesc: '勾选后自动保存，手动和定时签到共用。',
      dabieye: '大别野（米游币）',
      dabieyeDesc: '默认关闭；仅签到，不看帖、点赞或分享。',
      runLoading: '正在加载已保存的签到项目…',
      runOffline: '无法连接插件宿主端；恢复连接后才能签到。',
      runBusy: '签到正在进行，请稍候。',
      runLogin: '请先短信登录。',
      runDoneToday: '今日已签到，无需重复签到。',
      noTargets: '请至少选中一个签到项目。',
      staleTargets: '签到项目刚刚变更。请查看更新后的签到项目，确认后再次点击「立即签到」。',
      targetsChanged: '已保存的签到项目已变更。请查看最新设置，再决定是否签到。未自动重试。',
      runFailed: '签到请求未确认完成。请查看结果，不要立即重复签到。',
      runNow: '立即签到',
      running: '签到中…',
      verify: '检测接口与登录',
      verifying: '检测中…',
      result: '最近一次结果',
      resultDesc: '按游戏列出本次签到结果。',
      colTime: '时间',
      colGame: '游戏',
      colResult: '结果',
      colDetail: '说明',
      noResult: '尚无游戏签到记录。',
      advanced: '高级设置',
      gap: '游戏间隔（秒）',
      gapMin: '最小',
      gapMax: '最大',
      appVersion: '客户端版本',
      appVersionDesc: '与签名 salt 必须匹配；米哈游更新客户端后可能需要同步修改。',
      salt: '签名 salt',
      retry: '失败重试',
      retryAttempts: '重试次数',
      retryDelay: '重试间隔（秒）',
      logs: '运行日志',
      logsEmpty: '暂无日志。',
      saveOk: '已保存',
      saveFail: '未能确认设置已保存，未保存的编辑已放弃。请核对宿主设置，再重新应用或选择使用已保存设置。',
      saveFailed: '保存失败：{message}',
      loadFailed: '无法连接插件宿主端：{message}',
      hostMissing: '插件宿主端未加载。请重新加载页面；若仍无效，重启 DSH。',
      bannerExpired: '登录状态已失效，自动签到无法继续。',
      bannerCaptcha: '签到因人工验证停止。请在米游社 App 手动完成验证，再决定是否重试。',
      bannerRun: '最近一次签到失败。',
      verifyOk: '接口可用，登录有效（{ms}ms）',
      verifyAnon: '尚未登录，无法检测登录状态。',
      verifyFail: '网络不可达：{message}',
      verifyInvalid: '接口可用，但登录无效：{message}',
      verifyUnavailable: '未能确认接口或登录状态，请稍后再检测。',
      riskTitle: '降低被风控的建议',
      riskList: '1) 每天只签一次，不要频繁手动补签。2) 保持固定的 device_id：本插件首次运行后不再更改，请不要删除状态文件。3) 不要在同一台机器上用同一个 DSH 反复登录多个账号。4) 触发验证码时先在米游社 App 内手动完成，不要连续重试。5) 网络出口尽量稳定，避免频繁更换 IP 或代理。',
      outcomeSigned: '成功',
      outcomeAlready: '今日已签到',
      outcomeAlreadyRecorded: '已签到',
      outcomeNoRole: '无角色',
      outcomeCaptcha: '需验证',
      outcomeExpired: '登录失效',
      outcomeNotBound: '未绑定',
      outcomeError: '失败',
      reasonWindow: '窗口内随机',
      reasonInside: '当前窗口内',
      reasonMissed: '错过窗口，补跑',
      reasonDoneToday: '今日已完成，等待明天',
      reasonPassed: '今日窗口已过',
      enabledOn: '开',
      enabledOff: '关',
      save: '保存',
      saving: '保存中…',
      lastRun: '上次执行',
      gamesCount: '{count} 个游戏',
      badgeExpired: `${APP_NAME.zh}：登录已失效，签到已停止`,
      badgeCaptcha: `${APP_NAME.zh}：需要人机验证，今日签到已停止`,
      badgeRun: `${APP_NAME.zh}：自动签到失败`,
      badgeDismiss: '忽略本次提示',
      badgeOpen: `在左侧栏「${APP_NAME.zh}」中处理`,
      panel: APP_NAME.zh,
      taskPanelTitle: APP_NAME.zh,
      dateLocale: 'zh-CN', welcomeBack: '欢迎回来，', welcome: '欢迎，旅行者', viewRecord: '查看记录',
      gameToday: '今日游戏记录', lastBatch: '最近一轮', noBatch: '暂无记录', batchTime: '最近一轮开始时间',
      gameRecordTime: '游戏记录时间',
      checkinTab: '签到', rosterTab: '原神', rosterSync: '同步角色', rosterBusy: '同步中…', rosterStopped: '已停止同步角色。',
      switchGame: '切换游戏', checkinManagement: '签到管理', starrailTab: '崩坏：星穹铁道', zzzTab: '绝区零',
      srOverview: '概览', srCharacters: '角色', srCones: '光锥', srRelics: '遗器', srTraining: '培养',
      zzOverview: '概览', zzAgents: '代理人', zzEngines: '音擎', zzDiscs: '驱动盘', zzTraining: '培养',
      gameLogin: '请先登录米游社，再同步「{game}」战绩。',
      srLevel: '开拓等级 {level}', zzLevel: '绳网等级 {level}', gameSynced: '已同步{kind}', gameKnown: '已知{kind}',
      gameCoverage: '详情覆盖 {n} / {total}', gameServer: '游戏区服', gameEmpty: '暂无本地记录。点击「更新详情」读取名录和已穿装备。',
      zzPreview: '代理人一览', zzShowAll: '全部代理人',
      srSlot1: '头部', srSlot2: '手部', srSlot3: '躯干', srSlot4: '脚部', srSlot5: '位面球', srSlot6: '连结绳', zzSlot: '{n} 号盘',
      gameSearch: '搜索{kind}', gameViewHero: '查看{kind}：{name}', gamePickHero: '选择{kind}：{name}', gameHeroes: '选择{kind}',
      srPerson: '角色', zzPerson: '代理人', zzSwitchHero: '切换代理人', zzClosePicker: '关闭选人',
      gameNoPeople: '暂无已同步的{kind}。', gameNoDetail: '未同步该{kind}的详情。', gameNoSlot: '未提供该部位的穿戴信息。',
      gameNoRolls: '缺少可供对比的装备词条。',
      gameCompare: '对比', gameEntry: '对比：{name} · {slot}', gameBack: '返回{kind}', gameHeroBack: '返回{kind}详情',
      gameSetId: '套装 #{id}', gameSetChange: '套装变化', gameSetUnknown: '无法确认套装变化', gameSetNone: '没有达到套装件数档位',
      gameLost: '失去', gameGained: '新增', gameKept: '保留', gameNone: '该位置没有其他已同步装备',
      gameMain: '主词条', gamePoints: '{n} 个百分点', gameAffix: '词条', gameSetNote: '仅比较当前人物的套装件数档位，不推断战斗触发条件。',
      srCavern: '隧洞遗器', srPlanar: '位面饰品', srRefine: '叠影 {n}', zzRefine: '星级 {n}', zzRarity: '按稀有度筛选',
      gameAttribute: '按属性筛选', srRole: '按命途筛选', zzRole: '按特性筛选', srRank: '星魂 {n}', zzRank: '影画 {n}', srSkills: '行迹', zzSkills: '技能',
      gameAllAttributes: '全部属性', srAllPaths: '全部命途', zzAllRoles: '全部特性', zzAllRarities: '全部稀有度',
      gameBase: '基础值', gameTotal: '总值', gamePanel: '属性面板', zzCount: '{n} 名代理人',
      gameTerm_Physical: '物理', gameTerm_Fire: '火', gameTerm_Ice: '冰', gameTerm_Wind: '风', gameTerm_Lightning: '雷', gameTerm_Thunder: '雷',
      gameTerm_Quantum: '量子', gameTerm_Imaginary: '虚数', gameTerm_Electric: '电', gameTerm_Ether: '以太',
      gameTerm_Destruction: '毁灭', 'gameTerm_The Hunt': '巡猎', gameTerm_Erudition: '智识', gameTerm_Harmony: '同谐', gameTerm_Nihility: '虚无',
      gameTerm_Preservation: '存护', gameTerm_Abundance: '丰饶', gameTerm_Remembrance: '记忆', gameTerm_Elation: '欢愉',
      gameTerm_Attack: '强攻', gameTerm_Stun: '击破', gameTerm_Anomaly: '异常', gameTerm_Support: '支援', gameTerm_Defense: '防护', gameTerm_Rupture: '命破',
      gameStat_hp: '生命值', gameStat_atk: '攻击力', gameStat_def: '防御力', gameStat_cr: '暴击率', gameStat_cd: '暴击伤害', gameStat_spd: '速度',
      gameStat_break: '击破特攻', gameStat_hit: '效果命中', gameStat_er: '能量恢复效率', gameStat_res: '效果抵抗', gameStat_heal: '治疗量加成',
      gameStat_impact: '冲击力', gameStat_proficiency: '异常精通', gameStat_mastery: '异常掌控', gameStat_penRatio: '穿透率', gameStat_energy: '能量自动回复', gameStat_pen: '穿透值',
      gameStat_physical: '物理属性伤害加成', gameStat_fire: '火属性伤害加成', gameStat_ice: '冰属性伤害加成', gameStat_lightning: '雷属性伤害提高',
      gameStat_wind: '风属性伤害加成', gameStat_quantum: '量子属性伤害提高', gameStat_imaginary: '虚数属性伤害提高', gameStat_electric: '电属性伤害加成', gameStat_ether: '以太属性伤害加成',
      srBasic: '普攻', srSkill: '战技', srTalent: '天赋', srUltimate: '终结技', srMemo: '忆灵技',
      zzBasic: '普通攻击', zzSpecial: '特殊技', zzDodge: '闪避', zzChain: '连携技', zzCore: '核心技', zzAssist: '支援技',
      gameProgress: '已处理 {processed} / {total} · 成功 {covered}',
      gameVerification: '需要安全验证。请在米游社 App 完成验证，再手动更新。', gameRate: '请求过于频繁，请稍后再试。',
      gameVerifyRecord: '战绩读取需要其他验证。请在米游社 App 查看该游戏战绩并完成验证，再手动更新。',
      gameAccessLimited: '该游戏战绩暂时访问受限。请在米游社 App 查看账号提示，稍后再手动更新。',
      gameVerifyCreate: '未能申请官方验证框。请稍后重试，或在米游社 App 查看该游戏战绩。',
      gameVerifyRejected: '米游社未能完成核验。请稍后重试，或在米游社 App 查看该游戏战绩。',
      gameVerifyResume: '验证后仍无法读取战绩。请在米游社 App 查看该游戏战绩并处理提示。',
      gameVerifyTitle: '{game} · {action}需要人工验证', gameVerifyHint: '请在本地时间 {deadline} 前完成下方的官方验证，通过后会从当前进度继续。',
      gameVerifyExpired: '验证或本次更新已过期，请重新更新。', gameVerifyFailed: '未能打开验证，请重新更新或在米游社 App 处理。',
      gameRequest: '战绩请求失败，请稍后再试。', gameInvalid: '返回的战绩数据异常，本轮更新已停止。',
      zzDetailIssue: '第 {number} 位代理人 · {step} · {reason}', zzDetailRead: '详情读取', zzDetailResume: '验证后续读', zzDetailProgress: '面板校验',
      gamePrivate: '战绩不可见，请在米游社检查战绩隐私设置。', gameNoRole: '当前账号未绑定该游戏的国服角色。',
      gameUnbound: '所选区服与 UID 已解绑，请核对游戏账号。', gameCleanup: '本地旧档清理失败，请检查文件和目录权限。',
      gameUnsaved: '本次更新未保存，仅在当前页面会话中可见。切换游戏或刷新后将丢失，请检查本地档案和目录权限。',
      gsUpdate: '更新角色', gsUpdateDetails: '更新详情', gsLocal: '本地记录', gsRestore: '正在读取本地角色记录…',
      gsUpdates: '更新', gsCurrent: '本次同步', gsNotSaved: '尚未保存', gsDetailsTime: '详情同步：{at}',
      gsPreview: '角色一览', gsShowAll: '全部角色', gsTotal: '角色总数', gsElementCount: '{n} 种元素', gsElementName: '{name}元素', gsTrainLink: '前往培养',
      gsTrainees: '选择角色', gsTrainee: '选择角色：{name}', gsSwitchHero: '切换角色', gsClosePicker: '关闭选人', gsOptimize: '圣遗物优化', gsCompare: '属性对比',
      gsUnsaved: '本次更新未保存，刷新或重启后将丢失。请检查本地档案、磁盘空间和目录权限。',
      gsRefreshHint: '在「更新」菜单选择「更新详情」，需要时会自动先更新角色。', gsStorage: '无法读写本地角色记录，请检查文件和目录权限。',
      gsRenewing: '正在更新角色，完成后将自动读取详情…',
      gsRound: '本轮已读取 {n} / {total}，尚未保存', gsSaving: '正在保存详情…', gsRetained: '本轮详情不完整，已保留上次保存的装备。',
      gsRemaining: '已退出登录，但本地角色和装备记录清理失败。请检查目录权限。',
      gsOverview: '概览', gsCharacters: '角色', gsWeapons: '武器', gsArtifacts: '圣遗物', gsTraining: '培养', gsWishes: '祈愿',
      gsCharactersTitle: '角色图鉴', gsWeaponsTitle: '武器一览', gsArtifactsTitle: '圣遗物一览', gsWishesTitle: '祈愿手记', gearCount: '{n} 件装备',
      gsKnownWeapons: '已知武器', gsKnownArtifacts: '已知圣遗物', gsPanel: '角色面板', gsNormal: '普通攻击', gsSkill: '元素战技', gsBurst: '元素爆发',
      gsReported: '米游社', gsEstimated: '本地估算', gsMoreStats: '更多属性', gsBaseStat: '基础 {n}',
      gsStatDamage: '{name}元素伤害加成', gsStatRes: '{name}元素抗性', gsStat_physical: '物理伤害加成', gsStat_physicalRes: '物理抗性',
      gsStat_heal: '治疗加成', gsStat_incoming: '受治疗加成', gsStat_shield: '护盾强效', gsStat_cooldown: '冷却缩减', gsStat_stamina: '体力上限',
      gsStatNote: '≈ 按等级和已穿装备估算，仅供查看。计入部分常驻效果，不含队伍与战斗增益。',
      gsStatCap: '突破状态未知，按突破前估算。', gsStatMissing: '— 表示未取得可靠数值。',
      gsStatPreview: '旧装备估算', gsStatPreviewNote: '≈ 按当前等级和上次保存的装备估算，不含队伍与战斗增益。新详情保存后会自动替换。',
      gsStatLegacy: '上次详情缺少等级，现有资料也不足以估算。',
      gsStatResume: '可在「更新」中选择「{action}」。',
      gsAdventure: '冒险等级 {level}', gsElements: '元素分布', gsLevels: '等级分布', gsOwned: '已拥有角色', gsFive: '五星角色', gsFour: '四星角色',
      gsRarity: '按星级筛选', gsAllStars: '全部星级', gsLevel: '按等级筛选', gsAllLevels: '全部等级', gsSort: '角色排序',
      gsOrder: '默认顺序', gsByLevel: '等级优先', gsByStar: '星级优先', gsByFriend: '好感优先', gsStep: '「同步角色」只读取角色列表。「更新详情」会一起读取角色、天赋和装备。',
      gsCommunity: '大别野签到等待人工验证，请切回「{tab}」。',
      gsNoMatch: '没有匹配的记录，请调整筛选条件。', gsUnreported: '接口未提供 {n} 名角色的相关数据。', gsNoGear: '未装备',
      gsVerifyTitle: '原神详情同步需要人工验证', gsVerifyDetail: '请亲自完成验证。通过后仅恢复本批详情；后续批次需点击「继续同步」。',
      gsContinue: '继续同步', gsStop: '停止', gsStopped: '已停止。可点「更新详情」重新开始。', gsStale: '列表已更新或过期，本轮未保存。请重新选择「更新详情」。',
      gsProgress: '详情 {n} / {total}', gsPrevious: '上次详情', gsPartial: '详情不完整，仅展示已读到的装备。', gsEditing: '正在同步详情…', gsMissing: '接口未提供',
      gsGearHint: '仅统计已同步角色的已装备物品，不含背包。', gsGearEmpty: '已读取的详情中没有这类装备。', gsDetailHint: '在「更新」菜单点击「{action}」读取天赋和已装备物品。',
      gsBack: '返回列表', gsTalent: '天赋 · 普攻 / 战技 / 爆发', gsOwner: '装备者：{name}', gsRefine: '精炼 {n}', gsType: '武器类型', gsWeaponQuery: '搜索武器',
      gsSet: '套装', gsSlot: '部位', gsMain: '主属性', gsAny: '全部', gsUnknown: '未知',
      gsPos1: '生之花', gsPos2: '死之羽', gsPos3: '时之沙', gsPos4: '空之杯', gsPos5: '理之冠',
      artOpen: '替换推荐', artEntry: '替换推荐：{name} · {slot}', artListBack: '返回圣遗物', artHeroBack: '返回角色详情', artReset: '重置',
      artMode: '玩法', artAuto: '自动推荐', artManual: '手动选择', artChoose: '请选择玩法', artRules: '评级说明', artLock: '保留四件套',
      artMains: '沙 / 杯 / 冠', artLocal: '本地玩法权重', artMiao: '喵喵基础权重', artC2: '二命及以上：攻击 100%', artSignature: '血染荒城：充能 −5 点',
      artLauma: '输出：攻击 50%、双暴 100%', artFavonius: '西风系列：暴击率 100%', artSource: '参考喵喵 aeeb694f；本地适配分，不复刻原分。套装建议不加分。',
      art_burst: '爆发输出', art_attack: '攻击输出', art_vitality: '生命输出', art_defense: '防御输出', art_mastery: '精通输出', art_bloom: '超绽放', art_shield: '生命辅助',
      art_cr: '暴击率', art_cd: '暴击伤害', art_er: '充能效率', art_atk: '攻击力%', art_hp: '生命值%', art_def: '防御力%', art_em: '元素精通',
      art_support: '精通辅助', artWeights: '词条权重', artFormula: '双暴分 = 副词条暴击率 × 2 + 暴击伤害。适配分按有效副词条的五星平均强化次数 × 权重 × 6.6 累加，固定攻防血不计。',
      artMainBonus: '本玩法主词条折算：{stat}，按满级五星比例另计，最多 40 分。',
      artScale: '其余 C。只比较当前数值，分差不是伤害提升率。',
      artNow: '当前', artNext: '候选', artDelta: '变化', artCV: '双暴分', artScore: '适配分', artSub: '副词条', artNA: '数据不足',
      artPick: '选择候选：{name}', artCandidates: '同部位候选 · {n}', artOrder: '按建议类型、收益、适配分排序', artNone: '没有同部位候选', artFiltered: '没有可确认保留四件套的候选，可关闭筛选查看。',
      artTier_dynamic: '动态推荐', artTier_score: '评分建议', artTier_compare: '仅对比', artProjection: '面板变化', artEffective: '有效暴击率', artOverflow: '暴击溢出',
      artTotal_hp: '生命值', artTotal_atk: '攻击力', artTotal_def: '防御力', artLimit: '最低充能效率', artOptional: '选填', artLimitHint: '100–500%，留空不设',
      artErInvalid: '请输入 100–500 之间的充能百分数', artErLow: '充能未达标', artErUnknown: '无法确认充能达标', artErDrop: '充能下降，请核对技能循环。',
      artConflict: '角色与详情不一致，请重新更新详情', artConditions: '仅支持零命、70 级以上且对应天赋与元素已确认的基准', artConversion: '无法核实武器、套装或属性转化',
      artUnmodeled: '此玩法暂未建模', artPartial: '面板字段不全', artNoPanel: '缺少面板', artImpossible: '基准为零或属性异常',
      artNewSet: '新增套装效果无法核算', artNoGain: '预计单段收益未提高', artNoScore: '适配分未提高', artEstimate: '预计单段收益', artOnly: '仅评级',
      artAssume: '静态面板 · 零命单段估算。计入自身基础提升、精通与有效双暴；不含队友及面板外的武器、套装增伤（含常驻）。实际排序可能不同，不代表整队输出。',
      hit_sandrone: '冷凝射线 · 星超导 · 辉映，含攻转精通', hit_flins: '雷霆交响 · 月感电 · 初辉，含攻转精通', hit_nefer: '幻戏虚影一段 · 月绽放 · 初辉，零层帷幕',
      hit_zibai: '灵驹飞踏第二段 · 月结晶 · 初辉，无太阴降', hit_odetteWind: '破晓终奏 · 星扩散 · 辉映，四层华彩与攻击增幅', hit_odetteIce: '破晓终奏 · 星超导 · 辉映，四层华彩与攻击增幅',
      artReplace: '推荐替换', artKeep: '建议保留', artRisk: '会拆掉「{set}」{n} 件套', artUnknown: '套装信息不足，暂不推荐', artTrade: '主词条不同或数值下降，请权衡',
      artSafe: '原有套装效果保留', artOwner: '这件目前由{name}装备。', artSet: '{set} · {n} 件', artScope: '仅对比当前区服已同步的穿戴装备，不含背包。不会更换装备。',
      gsType1: '单手剑', gsType10: '法器', gsType11: '双手剑', gsType12: '弓', gsType13: '长柄武器',
      wishLocal: '本地祈愿档案', wishFile: '选择 UIGF v4.0–4.2 文件', wishHelp: '仅导入当前 UID，最多 10 MiB。记录保存在本机，退出登录会清除。',
      wishChoose: '选择本地档案', wishFirst: '可直接查看本地档案。首次导入或更新前，请先同步对应区服的角色。', wishEmpty: '此区服暂无导入记录。',
      wishRosterStale: '角色列表已更新或过期。请点「更新角色」，再重新选择文件。',
      wishInvalid: '请检查 UIGF 版本、记录格式及当前 UID。', wishSize: '文件不能超过 10 MiB。', wishLimit: '本机祈愿归档超过 32 MiB，未保存。',
      wishPreview: '新增 {added} · 重复 {duplicates} · 冲突 {conflicts}。冲突保留原记录。', wishConfirm: '确认导入', wishCancel: '取消', wishSaved: '祈愿记录已保存。',
      wishStorage: '无法读写本地祈愿档案，请检查文件权限与空间。', wishExpired: '预览已失效，请重新选择文件。', wishClear: '清除此区服', wishSure: '确认清除', wishErased: '已清除此区服的祈愿记录。',
      wishWarn: '删除登录也会清除此账号所有区服的本地角色、装备及祈愿记录。', wishRemaining: '已退出登录，但本地祈愿档案清理失败。请检查目录权限。',
      wishScope: '仅统计导入记录 · UTC+8', wishUnknown: '有 {n} 条记录缺少星级，星级统计不完整。', wishLatest: '最近五星', wishTotal: '总抽数', wishPool: '祈愿类型',
      wishIntervals: '最近五星间隔', wishDraws: '{n} 抽', wishDate: '日期', wishItem: '物品', wishGap: '间隔', wishRecords: '祈愿记录',
      wishBasis: '按同池全部已导入记录计算，不推断保底。缺少上次五星或中途星级缺失时，间隔未知。',
      wish100: '新手祈愿', wish200: '常驻祈愿', wish301: '角色活动祈愿', wish302: '武器活动祈愿', wish500: '集录祈愿', wishPrev: '上一页', wishNext: '下一页', wishLoading: '正在读取本地档案…',
      rosterIntro: '手动读取当前账号的原神角色，不会触发签到。', rosterLogin: '请先登录米游社，再同步原神角色。',
      rosterServer: '原神区服', rosterChoose: '请选择区服', rosterSearch: '搜索角色', rosterFilter: '按元素筛选', rosterAll: '全部元素',
      rosterCount: '{n} 名角色', rosterTime: '上次同步：{at}', rosterNothing: '没有匹配的角色，请调整筛选条件。', rosterEmpty: '米游社没有返回角色。',
      rosterStars: '{n}★', rosterCons: '{n} 命', rosterFriend: '好感 {n}',
      rosterPyro: '火', rosterHydro: '水', rosterAnemo: '风', rosterElectro: '雷', rosterDendro: '草', rosterCryo: '冰', rosterGeo: '岩',
      rosterVerify: '米游社需要安全验证。请在米游社 App 查看原神战绩并完成验证，再手动同步。',
      rosterBindingVerify: '查询绑定区服时需要安全验证。请在米游社 App 确认账号状态后再同步。',
      rosterVerifyTitle: '原神角色同步需要人工验证',
      rosterVerifyHint: '请在两分钟内完成下方官方验证，通过后会自动继续本次同步。',
      rosterChecking: '正在核验并同步角色…', rosterCancelled: '已取消验证，未继续同步。',
      rosterTimeout: '等待人工验证已超过两分钟，验证已过期。请重新同步角色。', rosterRejected: '米游社战绩验证未通过，请稍后再试。',
      rosterProof: '验证控件返回的结果不完整，未提交。请重新同步角色。',
      rosterExtra: '米游社要求额外验证，请在米游社 App 查看原神战绩。',
      rosterVerifyHttp: '米游社验证服务响应异常，请稍后再试。',
      rosterVerifyResponse: '无法识别米游社验证服务的响应格式。',
      rosterTicket: '米游社未返回可用的战绩验证凭证，已停止同步。',
      rosterSubmitLate: '提交到插件时验证已过期，请重新同步角色。',
      rosterMissing: '插件找不到这次验证，请重新同步角色。',
      rosterReplaced: '新的同步已替换这次验证，请在最新的验证窗口操作。',
      rosterUsed: '本次验证已提交，未重复发送。请查看同步结果。',
      rosterUnavailable: '无法获取原神战绩验证，请稍后重试或在米游社 App 中查看战绩。',
      rosterExpired: '米游社登录已失效，请重新登录后同步。', rosterNoRole: '当前账号未绑定国服原神。',
      rosterChanged: '账号或区服已变更，请核对后重新同步。', rosterPrivate: '战绩不可见，请在米游社检查原神战绩权限。',
      rosterWait: '正在签到或同步，请稍后再试。', rosterFailed: '无法读取角色列表，请稍后重试。', rosterNetwork: '网络请求失败，请检查连接后重试。',
      taskName: '每日签到',
      taskFrequency: '运行频率',
      taskRandom: '（窗口内随机）',
      taskNextRun: '下次运行',
      taskLastRun: '最近游戏签到',
      taskPause: '暂停',
      taskResume: '启用',
      taskRunHistory: '运行记录',
      taskNoHistory: '还没有运行记录。',
      taskStateActive: '已启用',
      taskStatePaused: '已暂停',
      taskStateAnonymous: '未登录',
      taskStateExpired: '登录已失效',
      taskResumed: '已启用自动签到',
      taskPaused: '已暂停自动签到',
      runTitle: '最近签到',
      runGameSummary: '游戏：{summary}',
      colTarget: '签到项目',
      colRewardOrNote: '奖励 / 说明',
      runSigned: '该记录签到成功',
      runAccounts: '个账号',
      runAuto: '是否自动签到',
      runAt: '签到时间',
      runDone: '已完成',
      runPartial: '未完成',
      runAccountUnit: '个账号',
      colStatus: '签到状态',
      colReward: '签到奖励',
      colTotal: '累计签到',
      runFooterDone: '该游戏记录中的项目已完成。',
      runFooterPartial: '该游戏记录并未全部完成，请查看各项目结果。',
      yes: '是',
      no: '否',
      outcomeFirstBind: '待手动签到',
    }

    const en = {
      pluginSettings: 'Plugin settings', appearance: 'Appearance', themeTitle: 'Theme', themeClose: 'Close settings', themeReset: 'Restore default',
      themeHint: 'Colors and layout change together. Your choice is saved to this profile automatically.',
      themeLoading: 'Loading journal settings…', themeUpgrade: 'Upgrade the plugin host to switch themes.',
      themeReadOnly: 'The theme is read-only in this profile.', themeLocked: 'Theme not saved. This profile is now read-only.',
      themeFailed: 'Theme not saved. Check your configuration and choose again.', themeConflict: 'Theme changed elsewhere. Your choice was not saved. Choose again.',
      themeUnconfirmed: 'Theme save unconfirmed. Waiting to sync with the host.',
      theme_furina: 'Furina (default)', theme_furina_desc: 'Ocean blues, floating tabs and gilded arches',
      theme_breeze: 'Breeze', theme_breeze_desc: 'Soft greens, horizontal tabs and airy lists',
      theme_starlight: 'Starlight', theme_starlight_desc: 'Violet skies, a sidebar on wide screens and paired cards',
      theme_compact: 'Compact', theme_compact_desc: 'Slim tabs and dense tables without large illustrations',
      smsTitle: "Sign in to miHoYo by SMS",
      smsHint: "Mainland China +86 numbers only. SMS is requested only when you press Send. Complete any official verification below yourself. No automatic resend.",
      smsPhone: "Mobile number (+86)",
      smsCode: "6-digit SMS code",
      smsSend: "Send code",
      smsResend: "Resend code",
      smsSubmit: "Verify and sign in",
      smsCancel: "Cancel",
      smsBusy: "Processing…",
      smsBadPhone: "Enter a valid 11-digit mainland China mobile number.",
      smsBadCode: "Enter the 6-digit SMS code.",
      smsWrongCode: "The code is incorrect or expired. Please enter it again.",
      smsFailed: "The request did not complete. Check the state before retrying. If delivery is uncertain, wait for the SMS; it is never resent automatically.",
      smsCooldown: "Wait for the countdown before sending again.",
      smsRateLimited: "Too many requests. Please sign in again later.",
      smsOfficialAction: "Official identity verification or account recovery is required. Use the official app, then start again; this plugin cannot perform it for you.",
      smsGameValidation: "New login not saved: read-only game credential validation failed. Existing login unchanged. Cancel, check the account and try again.",
      smsCommunityValidation: "New login not saved: required community credential validation failed. Existing login unchanged. Cancel and check the account and community settings.",
      smsOutcomeUnknown: "The request may have arrived, but its result is unknown. No automatic retry. Wait for the SMS or check the official app; do not immediately send again.",
      smsStage: "Failed step", smsRetcode: "Official return code",
      smsStage_sms: "Send SMS", smsStage_login: "SMS login", smsStage_ltoken: "Exchange LToken", smsStage_cookie: "Exchange cookie credentials",
      smsRejected: "The official API rejected this request. No automatic retry. Cancel and check the account in the official app if needed.",
      smsInvalidResponse: "Unexpected official response. New login not saved. Cancel and check the official service status.",
      smsNetwork: "The official read-only request could not complete. New login not saved. Check your network before retrying.",
      smsExpired: "This login expired. Cancel and start again.",
      smsCountdown: "Resend available in {seconds}s",
      smsCodeSent: "The service confirmed sending the SMS. Check your phone.",
      smsSendPending: "Waiting for confirmation. Do not resend yet.",
      smsSendChallenge: "Human verification required. Complete the verification below.",
      smsSendChallengeUnavailable: "Human verification required, but the widget is unavailable. Cancel and start again.",
      smsSendUnknown: "Sending is unconfirmed. Check your messages before resending.",
      smsSendRejected: "This send request was not accepted.",
      smsVerification: "Official manual verification",
      smsWidgetLoading: "Loading official verification…",
      smsWidgetStart: "Start verification", smsWidgetOpening: "Opening official verification…",
      smsWidgetOpenFailed: "The verification panel could not open. Cancel and sign in again. No SMS will be resent automatically.",
      smsWidgetFailed: "Verification was not completed or could not load. Cancel and sign in again. No SMS was sent automatically.",
      smsSuccess: "Signed in; read-only credential checks passed.",
      smsSuccessWarning: "Game credentials verified; the community check did not pass. See community status.",
      communityItem: 'Dabieye',
      communityNoToken: "Community credentials are incomplete. Sign in again by SMS; game login is unaffected.",
      communityMissingMid: "Required V2 community credentials are missing. Sign in again by SMS; game login is unaffected.",
      communityPartial: "Dabieye check-in did not complete",
      communityAccepted: "Coin credit has not been independently verified.",
      communityNoResult: "No community check-in record yet",
      communityRisk: "Manual verification is required. Complete it in the Miyoushe App before deciding whether to retry.",
      communityVerifyTitle: 'Dabieye check-in needs manual verification',
      communityVerifyHint: 'Complete Geetest yourself to continue this check-in. You have up to two minutes.',
      communityVerifyChecking: 'Verifying and continuing this check-in…',
      communityVerifyCancelled: 'Verification was canceled. Check-in did not resume.',
      communityVerifyExpired: 'Verification expired. Check-in did not resume.',
      communityVerifyInvalidated: 'Settings changed. This verification is no longer valid.',
      communityVerifyRejected: 'Verification was not accepted. Use the Miyoushe App.',
      communityVerifyBadge: `Dabieye needs manual verification. Open ${APP_NAME.en} in the sidebar.`,
      communityVerifyCancel: 'Cancel verification',
      communityVerifyReload: 'Reload verification',
      communityVerifyWidgetFailed: 'Could not open verification. Reload it or use the Miyoushe App.',
      communityVerifySubmitting: 'Submitting. Check the result below.',
      communityVerifyRequestFailed: 'Could not confirm the verification action. Check the result before trying again.',
      communityBalanceRisk: "Viewing the coin balance requires manual verification in the Miyoushe App.",
      communityUnknown: "Unknown result. Check in the Miyoushe App before retrying; do not blindly resend.",
      communityRunActive: 'Run in progress',
      communityPending: 'Dabieye check-in is unconfirmed. Check the Miyoushe App before retrying.',
      communityBalanceFail: "Coin query failed; community check-in may still have succeeded.",
      communityHistorical: "Historical coin snapshot",
      communityCurrent: "Snapshot queried today",
      communityBalance: "Coin balance",
      communityReceived: "Received on snapshot day",
      communityRemaining: "Remaining on snapshot day",
      communitySnapshotAt: "Queried at",
      communityNoBalance: "No coin snapshot yet",
      communityOutcomeSuccess: "Request accepted",
      communityOutcomeCached: "Acceptance recorded locally today",
      communityOutcomeRecorded: "Acceptance recorded locally",
      communityOutcomeCaptcha: "Manual verification required",
      communityOutcomeUnknown: "Unknown result",
      communityOutcomeAuth: "Community credentials unavailable",
      communityOutcomeExpired: "Community credentials expired; sign in again by SMS",
      communityOutcomeError: "Failed",
      communityOutcomeSkipped: "Not executed",
      outcomeSkipped: "Not executed",
      nav: 'miHoYo',
      title: APP_NAME.en,
      intro: 'Choose games and Dabieye in one place. Manual and scheduled check-ins use your saved selection. Credentials stay on this device.',
      account: 'Account',
      accountDetails: 'Account details and diagnostics',
      sendDiag: 'Latest SMS send diagnostic', sendDiagEmpty: 'No send attempt recorded yet.',
      diag_start: 'Create login flow', diag_send: 'Send SMS', diag_notSent: 'Send not submitted', diag_confirmed: 'Service confirmed sending',
      diag_challenge: 'Human verification required', diag_rejected: 'Request not accepted', diag_unknown: 'Send outcome unknown', diagPoll: 'Send status query failed',
      planTitle: 'Check-in plan',
      startTime: 'Window {index} start', endTime: 'Window {index} end',
      showTargets: 'View check-in targets',
      showAccount: 'View current account',
      scheduleLogin: 'Sign-in required',
      scheduleNoTargets: 'Not scheduled: no targets selected',
      scheduleUnplanned: 'Not scheduled',
      gameRecordSummary: '{done}/{total} completed',
      accountDesc: 'Sign in with a mainland China +86 mobile number. Credentials stay on this device; an expired SToken requires signing in again.',
      login: 'Sign in by SMS',
      relogin: 'Sign in again',
      refresh: 'Refresh credentials',
      refreshing: 'Refreshing…',
      noStoken: 'This credential has no SToken, so it cannot be renewed automatically.',
      noStokenHint: 'Sign in again by SMS to obtain complete credentials. Permanent login is not guaranteed.',
      upgradeLogin: 'Sign in by SMS for SToken',
      deleteLogin: 'Delete login',
      deleteConfirm: 'Click again to delete',
      loginDeleted: 'Login data deleted',
      logout: 'Sign out',
      stateAnonymous: 'Not signed in',
      stateActive: 'Signed in',
      stateExpired: 'Session expired',
      uid: 'miHoYo UID',
      loginAt: 'Signed in',
      lastRefresh: 'Last refresh',
      never: 'never',
      auto: 'Automatic check-in',
      enabled: 'Enable automatic check-in',
      windows: 'Time windows',
      windowsDesc: 'Runs once daily at random. An end time at or before the start adjusts to 1 minute after it.',
      addWindow: 'Add window',
      remove: 'Remove',
      runWhenMissed: 'Catch up when missed',
      runWhenMissedDesc: 'If DSH starts after the window and nothing ran today, run once a few minutes later.',
      nextRun: 'Next run',
      noPlan: 'Not scheduled (automatic check-in is off)',
      timezone: 'Time zone',
      notQueried: 'Roles not read yet',
      noRole: 'No character',
      bound: 'Bound',
      incompatibleHost: 'Incompatible check-in host. Make sure the panel and host are the same version, then reload the page.',
      accountChanged: 'The account or session changed. Review the current account and click Check in now again. No retry was sent.',
      saveConflict: 'Settings changed in another panel. Your unsaved edits were discarded. Review the saved settings and reapply your edits if needed.',
      saveFeedback: 'Check-in settings save status',
      useSaved: 'Use saved settings',
      recordNote: 'Games and Dabieye are recorded independently and may not be from the same run.',
      recordHistorical: 'Historical record',
      coinHeading: 'Account coin snapshot',
      projects: 'Check-in targets',
      projectsDesc: 'Selections auto-save for both manual and scheduled check-ins.',
      dabieye: 'Dabieye (coins)',
      dabieyeDesc: 'Off by default. Check-in only: no reading, liking or sharing posts.',
      runLoading: 'Loading saved check-in targets…',
      runOffline: 'Cannot reach the plugin host. Reconnect before checking in.',
      runBusy: 'A check-in is in progress. Please wait.',
      runLogin: 'Sign in by SMS first.',
      runDoneToday: 'Already checked in today. No need to check in again.',
      noTargets: 'Select at least one check-in target.',
      staleTargets: 'The targets just changed. Review the updated selection, then click Check in now again.',
      targetsChanged: 'The saved targets changed. Review the latest settings before checking in. The request was not retried.',
      runFailed: 'The check-in request did not confirm completion. Review the results before trying again.',
      runNow: 'Check in now',
      running: 'Checking in…',
      verify: 'Test connection and session',
      verifying: 'Testing…',
      result: 'Last result',
      resultDesc: 'Per-game outcome of the last run.',
      colTime: 'Time',
      colGame: 'Game',
      colResult: 'Result',
      colDetail: 'Detail',
      noResult: 'No game check-in record yet.',
      advanced: 'Advanced',
      gap: 'Gap between games (s)',
      gapMin: 'min',
      gapMax: 'max',
      appVersion: 'Client version',
      appVersionDesc: 'Must match the signature salt. Update after a client release.',
      salt: 'Signature salt',
      retry: 'Retry',
      retryAttempts: 'Attempts',
      retryDelay: 'Delay (s)',
      logs: 'Run log',
      logsEmpty: 'No log entries yet.',
      saveOk: 'Saved',
      saveFail: 'The save could not be confirmed. Your draft was discarded. Review the host settings and reapply your edits or use the saved settings.',
      saveFailed: 'Save failed: {message}',
      loadFailed: 'Cannot reach the plugin host: {message}',
      hostMissing: 'The plugin host is not loaded. Reload the page, and restart DSH if this persists.',
      bannerExpired: 'The session expired; automatic check-in cannot continue.',
      bannerCaptcha: 'Check-in stopped for human verification. Complete it manually in the Miyoushe App before deciding whether to retry.',
      bannerRun: 'The last check-in failed.',
      verifyOk: 'API reachable, session valid ({ms}ms)',
      verifyAnon: 'Not signed in; nothing to verify.',
      verifyFail: 'Network unreachable: {message}',
      verifyInvalid: 'API reachable but the session is invalid: {message}',
      verifyUnavailable: 'Could not confirm the connection or session. Check again later.',
      riskTitle: 'Lowering risk-control flags',
      riskList: '1) One run per day; avoid repeated manual retries. 2) Keep the device id stable: it never changes after first use, so do not delete the state file. 3) Do not sign several accounts in from the same device. 4) When a captcha appears, clear it in the miHoYo app instead of retrying. 5) Keep the network egress stable; avoid hopping IPs or proxies.',
      outcomeSigned: 'Signed',
      outcomeAlready: 'Already signed',
      outcomeAlreadyRecorded: 'Already checked in',
      outcomeNoRole: 'No character',
      outcomeCaptcha: 'Needs verification',
      outcomeExpired: 'Session expired',
      outcomeNotBound: 'Not bound',
      outcomeError: 'Failed',
      reasonWindow: 'random in window',
      reasonInside: 'inside window',
      reasonMissed: 'catch-up run',
      reasonDoneToday: 'done today, waiting for tomorrow',
      reasonPassed: 'window passed',
      enabledOn: 'on',
      enabledOff: 'off',
      save: 'Save',
      saving: 'Saving…',
      lastRun: 'Last run',
      gamesCount: '{count} games',
      badgeExpired: `${APP_NAME.en}: session expired — check-in stopped`,
      badgeCaptcha: `${APP_NAME.en}: human verification required`,
      badgeRun: `${APP_NAME.en}: automatic check-in failed`,
      badgeDismiss: 'Dismiss this notice',
      badgeOpen: `Resolve it in the sidebar panel “${APP_NAME.en}”`,
      panel: APP_NAME.en,
      taskPanelTitle: APP_NAME.en,
      dateLocale: 'en-US', welcomeBack: 'Welcome back, ', welcome: 'Welcome, Traveler', viewRecord: 'View records',
      gameToday: 'Games recorded today', lastBatch: 'Last run', noBatch: 'No record', batchTime: 'Last run started',
      gameRecordTime: 'Game record time',
      checkinTab: 'Check-in', rosterTab: 'Genshin Impact', rosterSync: 'Sync characters', rosterBusy: 'Syncing…', rosterStopped: 'Stopped syncing characters.',
      switchGame: 'Switch game', checkinManagement: 'Manage check-in', starrailTab: 'Honkai: Star Rail', zzzTab: 'Zenless Zone Zero',
      srOverview: 'Overview', srCharacters: 'Characters', srCones: 'Light Cones', srRelics: 'Relics', srTraining: 'Training',
      zzOverview: 'Overview', zzAgents: 'Agents', zzEngines: 'W-Engines', zzDiscs: 'Drive Discs', zzTraining: 'Training',
      gameLogin: 'Sign in to miHoYo to sync your {game} records.',
      srLevel: 'Trailblaze Level {level}', zzLevel: 'Inter-Knot Level {level}', gameSynced: 'Synced {kind}', gameKnown: 'Known {kind}',
      gameCoverage: 'Details: {n} / {total}', gameServer: 'Game server', gameEmpty: 'No local record. Select “Update details” to read the roster and equipped items.',
      zzPreview: 'Agent preview', zzShowAll: 'All agents',
      srSlot1: 'Head', srSlot2: 'Hands', srSlot3: 'Body', srSlot4: 'Feet', srSlot5: 'Planar Sphere', srSlot6: 'Link Rope', zzSlot: 'Disc {n}',
      gameSearch: 'Search {kind}', gameViewHero: 'View {kind}: {name}', gamePickHero: 'Choose {kind}: {name}', gameHeroes: 'Choose {kind}',
      srPerson: 'character', zzPerson: 'agent', zzSwitchHero: 'Switch agent', zzClosePicker: 'Close agent picker',
      gameNoPeople: 'No {kind} synced yet.', gameNoDetail: 'No details synced for this {kind}.', gameNoSlot: 'Equipment in this slot was not reported.',
      gameNoRolls: 'No equipment stat values are available for comparison.',
      gameCompare: 'Compare', gameEntry: 'Compare: {name} · {slot}', gameBack: 'Back to {kind}', gameHeroBack: 'Back to {kind} details',
      gameSetId: 'Set #{id}', gameSetChange: 'Set changes', gameSetUnknown: 'Cannot confirm set changes', gameSetNone: 'No set thresholds reached',
      gameLost: 'Lost', gameGained: 'Gained', gameKept: 'Kept', gameNone: 'No other synced equipment in this slot',
      gameMain: 'Main stat', gamePoints: '{n} pp', gameAffix: 'Stat', gameSetNote: 'Only set thresholds for this character are compared, not combat triggers.',
      srCavern: 'Cavern Relics', srPlanar: 'Planar Ornaments', srRefine: 'Superimposition {n}', zzRefine: 'Stars {n}', zzRarity: 'Filter by rarity',
      gameAttribute: 'Filter by attribute', srRole: 'Filter by Path', zzRole: 'Filter by specialty', srRank: 'Eidolon {n}', zzRank: 'Mindscape {n}', srSkills: 'Traces', zzSkills: 'Skills',
      gameAllAttributes: 'Attribute', srAllPaths: 'All Paths', zzAllRoles: 'Specialty', zzAllRarities: 'Rarity',
      gameBase: 'Base', gameTotal: 'Total', gamePanel: 'Stats', zzCount: '{n} agents',
      gameTerm_Physical: 'Physical', gameTerm_Fire: 'Fire', gameTerm_Ice: 'Ice', gameTerm_Wind: 'Wind', gameTerm_Lightning: 'Lightning', gameTerm_Thunder: 'Lightning',
      gameTerm_Quantum: 'Quantum', gameTerm_Imaginary: 'Imaginary', gameTerm_Electric: 'Electric', gameTerm_Ether: 'Ether',
      gameTerm_Destruction: 'Destruction', 'gameTerm_The Hunt': 'The Hunt', gameTerm_Erudition: 'Erudition', gameTerm_Harmony: 'Harmony', gameTerm_Nihility: 'Nihility',
      gameTerm_Preservation: 'Preservation', gameTerm_Abundance: 'Abundance', gameTerm_Remembrance: 'Remembrance', gameTerm_Elation: 'Elation',
      gameTerm_Attack: 'Attack', gameTerm_Stun: 'Stun', gameTerm_Anomaly: 'Anomaly', gameTerm_Support: 'Support', gameTerm_Defense: 'Defense', gameTerm_Rupture: 'Rupture',
      gameStat_hp: 'HP', gameStat_atk: 'ATK', gameStat_def: 'DEF', gameStat_cr: 'CRIT Rate', gameStat_cd: 'CRIT DMG', gameStat_spd: 'SPD',
      gameStat_break: 'Break Effect', gameStat_hit: 'Effect Hit Rate', gameStat_er: 'Energy Regeneration Rate', gameStat_res: 'Effect RES', gameStat_heal: 'Outgoing Healing Boost',
      gameStat_impact: 'Impact', gameStat_proficiency: 'Anomaly Proficiency', gameStat_mastery: 'Anomaly Mastery', gameStat_penRatio: 'PEN Ratio', gameStat_energy: 'Energy Regen', gameStat_pen: 'PEN',
      gameStat_physical: 'Physical DMG Boost', gameStat_fire: 'Fire DMG Boost', gameStat_ice: 'Ice DMG Boost', gameStat_lightning: 'Lightning DMG Boost',
      gameStat_wind: 'Wind DMG Boost', gameStat_quantum: 'Quantum DMG Boost', gameStat_imaginary: 'Imaginary DMG Boost', gameStat_electric: 'Electric DMG Boost', gameStat_ether: 'Ether DMG Boost',
      srBasic: 'Basic ATK', srSkill: 'Skill', srTalent: 'Talent', srUltimate: 'Ultimate', srMemo: 'Memosprite Skill',
      zzBasic: 'Basic Attack', zzSpecial: 'Special Attack', zzDodge: 'Dodge', zzChain: 'Chain Attack', zzCore: 'Core Skill', zzAssist: 'Assist',
      gameProgress: 'Processed {processed} / {total} · Successful: {covered}',
      gameVerification: 'Verification required. Complete it in the miHoYo app, then update manually.', gameRate: 'Too many requests. Try again later.',
      gameVerifyRecord: 'The game record requires another verification method. Open the record in the miHoYo app and verify before updating again.',
      gameAccessLimited: 'Access to this game record is temporarily restricted. Check your account in the miHoYo app and try again later.',
      gameVerifyCreate: 'Could not request the official verification widget. Try again later or open the game record in the miHoYo app.',
      gameVerifyRejected: 'The verification check did not complete. Try again later or open the game record in the miHoYo app.',
      gameVerifyResume: 'The game record is still blocked after verification. Open it in the miHoYo app and follow the prompts.',
      gameVerifyTitle: '{game} · Verify to continue: {action}', gameVerifyHint: 'Complete the official check below by {deadline} local time to resume where you left off.',
      gameVerifyExpired: 'Verification or sync expired. Start the update again.', gameVerifyFailed: 'Could not open verification. Retry the update or use the miHoYo app.',
      gameRequest: 'Record request failed. Try again later.', gameInvalid: 'Invalid record data. This update has stopped.',
      zzDetailIssue: 'Agent {number} · {step} · {reason}', zzDetailRead: 'Reading details', zzDetailResume: 'After verification', zzDetailProgress: 'Panel validation',
      gamePrivate: 'Record unavailable. Check your privacy settings in the miHoYo app.', gameNoRole: 'No mainland profile for this game is bound to this account.',
      gameUnbound: 'The selected server and UID are no longer bound. Check your game account.', gameCleanup: 'Local cleanup failed. Check file and folder permissions.',
      gameUnsaved: 'Update not saved. Switching games or refreshing will discard this session’s update. Check the local archive and folder permissions.',
      gsUpdate: 'Update characters', gsUpdateDetails: 'Update details', gsLocal: 'Local snapshot', gsRestore: 'Reading saved characters…',
      gsUpdates: 'Update', gsCurrent: 'Current sync', gsNotSaved: 'Not saved', gsDetailsTime: 'Details synced: {at}',
      gsPreview: 'Roster preview', gsShowAll: 'All characters', gsTotal: 'Characters', gsElementCount: 'Elements: {n}', gsElementName: '{name}', gsTrainLink: 'Go to training',
      gsTrainees: 'Choose character', gsTrainee: 'Choose character: {name}', gsSwitchHero: 'Switch character', gsClosePicker: 'Close character picker', gsOptimize: 'Artifact optimization', gsCompare: 'Stat comparison',
      gsUnsaved: 'Update not saved. Refreshing or restarting will discard it. Check the archive, disk space and folder permissions.',
      gsRefreshHint: 'Select “Update details” in the Update menu. The character list refreshes first if needed.', gsStorage: 'Cannot read or save characters. Check the archive and folder permissions.',
      gsRenewing: 'Updating characters before loading details…',
      gsRound: 'Current update: {n} / {total} read, not saved yet', gsSaving: 'Saving details…', gsRetained: 'Incomplete update. Previous equipment was kept.',
      gsRemaining: 'Signed out, but saved characters and equipment could not be deleted. Check folder permissions.',
      gsOverview: 'Overview', gsCharacters: 'Characters', gsWeapons: 'Weapons', gsArtifacts: 'Artifacts', gsTraining: 'Training', gsWishes: 'Wishes',
      gsCharactersTitle: 'Character gallery', gsWeaponsTitle: 'Weapons', gsArtifactsTitle: 'Artifacts', gsWishesTitle: 'Wish journal', gearCount: 'Equipped: {n}',
      gsKnownWeapons: 'Known weapons', gsKnownArtifacts: 'Known artifacts', gsPanel: 'Character stats', gsNormal: 'Normal Attack', gsSkill: 'Elemental Skill', gsBurst: 'Elemental Burst',
      gsReported: 'Miyoushe', gsEstimated: 'Local estimate', gsMoreStats: 'More stats', gsBaseStat: 'Base {n}',
      gsStatDamage: '{name} DMG Bonus', gsStatRes: '{name} RES', gsStat_physical: 'Physical DMG Bonus', gsStat_physicalRes: 'Physical RES',
      gsStat_heal: 'Healing Bonus', gsStat_incoming: 'Incoming Healing Bonus', gsStat_shield: 'Shield Strength', gsStat_cooldown: 'CD Reduction', gsStat_stamina: 'Max Stamina',
      gsStatNote: '≈ Estimated from level and gear for display only. Includes some permanent effects, not team or combat buffs.',
      gsStatCap: 'Unknown ascension assumed to be pre-ascension.', gsStatMissing: '— No reliable value.',
      gsStatPreview: 'Previous gear estimate', gsStatPreviewNote: '≈ Current level with previously saved gear, excluding team and combat buffs. New details replace this preview when saved.',
      gsStatLegacy: 'The previous details lack a level and there is not enough data for an estimate.',
      gsStatResume: 'Choose “{action}” in Update.',
      gsAdventure: 'Adventure Rank {level}', gsElements: 'Elements', gsLevels: 'Levels', gsOwned: 'Characters owned', gsFive: '5-star characters', gsFour: '4-star characters',
      gsRarity: 'Filter by rarity', gsAllStars: 'All rarities', gsLevel: 'Filter by level', gsAllLevels: 'All levels', gsSort: 'Sort characters',
      gsOrder: 'Default order', gsByLevel: 'Highest level', gsByStar: 'Highest rarity', gsByFriend: 'Highest friendship', gsStep: '“Sync characters” loads only the list. “Update details” also loads talents and equipment.',
      gsCommunity: 'Dabieye needs manual verification. Return to {tab}.',
      gsNoMatch: 'No matching records. Try another filter.', gsUnreported: 'Data not reported for {n} character(s).', gsNoGear: 'Not equipped',
      gsVerifyTitle: 'Verify to sync Genshin details', gsVerifyDetail: 'Complete verification yourself to resume this batch only. Select “Continue sync” for later batches.',
      gsContinue: 'Continue sync', gsStop: 'Stop', gsStopped: 'Stopped. Select “Update details” to start again.', gsStale: 'The list changed or expired. Details were not saved. Select “Update details” to try again.',
      gsProgress: 'Details {n} / {total}', gsPrevious: 'Previous details', gsPartial: 'Partial data. Only known equipment is shown.', gsEditing: 'Syncing details…', gsMissing: 'Not reported',
      gsGearHint: 'Only equipped items from synced characters, not your inventory.', gsGearEmpty: 'No such items in the loaded details.', gsDetailHint: 'Select “{action}” in the Update menu to read talents and equipped items.',
      gsBack: 'Back to list', gsTalent: 'Talents · Normal / Skill / Burst', gsOwner: 'Equipped by {name}', gsRefine: 'Refinement {n}', gsType: 'Weapon type', gsWeaponQuery: 'Search weapons',
      gsSet: 'Set', gsSlot: 'Slot', gsMain: 'Main stat', gsAny: 'All', gsUnknown: 'Unknown',
      gsPos1: 'Flower', gsPos2: 'Plume', gsPos3: 'Sands', gsPos4: 'Goblet', gsPos5: 'Circlet',
      artOpen: 'Compare upgrades', artEntry: 'Compare upgrades: {name} · {slot}', artListBack: 'Back to artifacts', artHeroBack: 'Back to character', artReset: 'Reset',
      artMode: 'Play style', artAuto: 'Suggested', artManual: 'Manual', artChoose: 'Choose a play style', artRules: 'Rating guide', artLock: 'Keep 4-piece set',
      artMains: 'Sands / Goblet / Circlet', artLocal: 'Local build weights', artMiao: 'Miao base weights', artC2: 'C2+: ATK 100%', artSignature: 'Bloodsoaked Ruins: ER −5 pts',
      artLauma: 'DPS: ATK 50%, both CRIT stats 100%', artFavonius: 'Favonius: CRIT Rate 100%', artSource: 'Based on Miao aeeb694f. Local fit score, not an exact replica. No points for suggested sets.',
      art_burst: 'Burst DPS', art_attack: 'ATK DPS', art_vitality: 'HP DPS', art_defense: 'DEF DPS', art_mastery: 'EM DPS', art_bloom: 'Hyperbloom', art_shield: 'HP support',
      art_cr: 'CRIT Rate', art_cd: 'CRIT DMG', art_er: 'Energy Recharge', art_atk: 'ATK%', art_hp: 'HP%', art_def: 'DEF%', art_em: 'Elemental Mastery',
      art_support: 'EM support', artWeights: 'Stat weights', artFormula: 'CV = 2 × CRIT Rate + CRIT DMG from substats. Each average 5-star roll earns its weight × 6.6 points. Flat ATK, DEF and HP do not count.',
      artMainBonus: 'This build awards up to 40 points for a {stat} main stat, relative to a maxed 5-star artifact.',
      artScale: 'otherwise C. Current stats only. Differences are not damage gains.',
      artNow: 'Current', artNext: 'Candidate', artDelta: 'Change', artCV: 'Crit value', artScore: 'Fit score', artSub: 'Substats', artNA: 'Insufficient data',
      artPick: 'Select candidate: {name}', artCandidates: 'Same slot · {n}', artOrder: 'By tier, gain, then score', artNone: 'No same-slot candidates', artFiltered: 'No confirmed 4-piece matches. Turn off the filter to see more.',
      artTier_dynamic: 'Dynamic upgrade', artTier_score: 'Score suggestion', artTier_compare: 'Compare only', artProjection: 'Panel changes', artEffective: 'Effective CRIT Rate', artOverflow: 'CRIT overflow',
      artTotal_hp: 'HP', artTotal_atk: 'ATK', artTotal_def: 'DEF', artLimit: 'Minimum Energy Recharge', artOptional: 'Optional', artLimitHint: '100–500%; blank for none',
      artErInvalid: 'Enter a percentage from 100 to 500', artErLow: 'Below recharge target', artErUnknown: 'Cannot verify recharge target', artErDrop: 'Recharge decreases. Check your rotation.',
      artConflict: 'Character and details disagree. Update details.', artConditions: 'Requires C0, level 70+, confirmed talent and element', artConversion: 'Unverified weapon, set or stat conversion',
      artUnmodeled: 'No model for this build', artPartial: 'Incomplete stats', artNoPanel: 'Missing stats', artImpossible: 'Zero baseline or invalid stats',
      artNewSet: 'New set effect not modeled', artNoGain: 'No estimated hit improvement', artNoScore: 'No fit score improvement', artEstimate: 'Estimated hit gain', artOnly: 'Rating only',
      artAssume: 'Static stats, one C0 hit. Includes innate base bonus, EM and effective CRIT. Excludes teammates and off-panel weapon/set bonuses, even permanent ones. Ranking may vary. Not team DPS.',
      hit_sandrone: 'Condensation Ray · Stellar Superconduct · Radiance, ATK to EM', hit_flins: 'Thunderous Symphony · Lunar-Charged · Nascent Gleam, ATK to EM', hit_nefer: 'Phantasm I · Lunar-Bloom · Nascent Gleam, zero stacks',
      hit_zibai: 'Spirit Steed II · Lunar-Crystallize · Nascent Gleam, no flat bonus', hit_odetteWind: 'Coda · Stellar Swirl · Radiance, 4 Splendor stacks and ATK multiplier', hit_odetteIce: 'Coda · Stellar Superconduct · Radiance, 4 Splendor stacks and ATK multiplier',
      artReplace: 'Suggested upgrade', artKeep: 'Keep current', artRisk: 'Breaks {set} ({n}-piece)', artUnknown: 'Unknown set bonus, no recommendation', artTrade: 'Different or lower main stat. Review the trade-off.',
      artSafe: 'Existing set bonuses preserved', artOwner: 'Currently equipped by {name}.', artSet: '{set} · {n} pieces', artScope: 'Only synced, equipped items on this server. Excludes inventory. No equipment is changed.',
      gsType1: 'Sword', gsType10: 'Catalyst', gsType11: 'Claymore', gsType12: 'Bow', gsType13: 'Polearm',
      wishLocal: 'Local wish archive', wishFile: 'Select a UIGF v4.0–4.2 file', wishHelp: 'Only the selected UID is imported. Max 10 MiB. Stored locally until sign-out.',
      wishChoose: 'Choose local archive', wishFirst: 'Saved wishes are available offline. Sync characters for this server before importing.', wishEmpty: 'No wishes imported on this server.',
      wishRosterStale: 'The character list changed or expired. Select “Update characters”, then choose the file again.',
      wishInvalid: 'Check the UIGF version, records and selected UID.', wishSize: 'Files must be 10 MiB or smaller.', wishLimit: 'Local archive would exceed 32 MiB. Not saved.',
      wishPreview: '{added} new · {duplicates} duplicates · {conflicts} conflicts. Existing records are kept.', wishConfirm: 'Confirm import', wishCancel: 'Cancel', wishSaved: 'Wishes saved.',
      wishStorage: 'Cannot access the local archive. Check disk space and permissions.', wishExpired: 'Preview expired. Choose the file again.', wishClear: 'Clear server', wishSure: 'Confirm deletion', wishErased: 'Wishes cleared for this server.',
      wishWarn: 'Deleting this login also deletes all saved characters, equipment and wishes for this account.', wishRemaining: 'Signed out, but local wishes could not be deleted. Check folder permissions.',
      wishScope: 'Imported records only · UTC+8', wishUnknown: '{n} records have no rarity. Star totals are incomplete.', wishLatest: 'Latest 5-star', wishTotal: 'Total wishes', wishPool: 'Wish type',
      wishIntervals: 'Recent 5-star intervals', wishDraws: '{n} pulls', wishDate: 'Date', wishItem: 'Item', wishGap: 'Interval', wishRecords: 'Wish records',
      wishBasis: 'All imported pulls in the same pool, not a pity estimate. Missing rarities or no previous 5-star leave an unknown interval.',
      wish100: 'Beginners’', wish200: 'Standard', wish301: 'Character event', wish302: 'Weapon event', wish500: 'Chronicled', wishPrev: 'Previous', wishNext: 'Next', wishLoading: 'Reading local archive…',
      rosterIntro: 'Read characters for this account on demand. This does not run check-in.', rosterLogin: 'Sign in to miHoYo to sync your characters.',
      rosterServer: 'Genshin server', rosterChoose: 'Choose a server', rosterSearch: 'Search characters', rosterFilter: 'Filter by element', rosterAll: 'All elements',
      rosterCount: 'Characters: {n}', rosterTime: 'Last sync: {at}', rosterNothing: 'No matching characters. Try another filter.', rosterEmpty: 'miHoYo returned no characters.',
      rosterStars: '{n}★', rosterCons: 'C{n}', rosterFriend: 'Friendship {n}',
      rosterPyro: 'Pyro', rosterHydro: 'Hydro', rosterAnemo: 'Anemo', rosterElectro: 'Electro', rosterDendro: 'Dendro', rosterCryo: 'Cryo', rosterGeo: 'Geo',
      rosterVerify: 'Verification required. Open your Genshin record in the miHoYo app, complete verification, then sync again.',
      rosterBindingVerify: 'The server lookup needs verification. Check your account in the miHoYo app and sync again.',
      rosterVerifyTitle: 'Verify to sync Genshin characters',
      rosterVerifyHint: 'Complete the official check below within two minutes. This sync will resume automatically.',
      rosterChecking: 'Verifying and syncing characters…', rosterCancelled: 'Verification canceled. Sync did not resume.',
      rosterTimeout: 'The two-minute verification window expired. Sync again.', rosterRejected: 'Miyoushe did not accept record verification. Try again later.',
      rosterProof: 'The verification widget returned incomplete data. Nothing was submitted. Sync again.',
      rosterExtra: 'Additional verification required. Check your Genshin record in the miHoYo app.',
      rosterVerifyHttp: 'The verification service returned an HTTP error. Try again later.',
      rosterVerifyResponse: 'Unrecognized response format from the verification service.',
      rosterTicket: 'Miyoushe did not return a usable record verification ticket. Sync stopped.',
      rosterSubmitLate: 'Verification expired before the plugin received your answer. Sync again.',
      rosterMissing: 'The plugin could not find this verification. Sync again.',
      rosterReplaced: 'A newer sync replaced this verification. Use the latest verification window.',
      rosterUsed: 'Already submitted. Check the sync result. No duplicate was sent.',
      rosterUnavailable: 'Could not load Genshin verification. Retry later or check the record in the miHoYo app.',
      rosterExpired: 'Your session expired. Sign in again to sync.', rosterNoRole: 'No mainland Genshin profile is bound to this account.',
      rosterChanged: 'Account or server changed. Check your selection and sync again.', rosterPrivate: 'Record unavailable. Check Genshin record permissions in the miHoYo app.',
      rosterWait: 'A check-in or sync is in progress. Try again later.', rosterFailed: 'Cannot read the character list. Please try again later.', rosterNetwork: 'Network request failed. Check your connection and retry.',
      taskName: 'Daily check-in',
      taskFrequency: 'Schedule',
      taskRandom: ' (random inside the window)',
      taskNextRun: 'Next run',
      taskLastRun: 'Last game check-in',
      taskPause: 'Pause',
      taskResume: 'Resume',
      taskRunHistory: 'Run history',
      taskNoHistory: 'No runs recorded yet.',
      taskStateActive: 'Active',
      taskStatePaused: 'Paused',
      taskStateAnonymous: 'Not signed in',
      taskStateExpired: 'Session expired',
      taskResumed: 'Automatic check-in resumed',
      taskPaused: 'Automatic check-in paused',
      runTitle: 'Recent check-ins',
      runGameSummary: 'Games: {summary}',
      colTarget: 'Check-in target',
      colRewardOrNote: 'Reward / note',
      runSigned: 'Successful in this record:',
      runAccounts: 'accounts',
      runAuto: 'Automatic',
      runAt: 'At',
      runDone: 'Done',
      runPartial: 'Incomplete',
      runAccountUnit: ' accounts',
      colStatus: 'Status',
      colReward: 'Reward',
      colTotal: 'Total days',
      runFooterDone: 'The targets in this game record were completed.',
      runFooterPartial: 'This game record is incomplete. See the individual results.',
      yes: 'yes',
      no: 'no',
      outcomeFirstBind: 'Manual first sign-in',
    }

    const OUTCOME_TONE = {
      signed: 'ok',
      already: 'ok',
      'no-role': '',
      captcha: 'warn',
      expired: 'error',
      'not-bound': 'warn',
      'first-bind': 'warn',
      error: 'error',
    }

    const OUTCOME_KEY = {
      signed: 'outcomeSigned',
      already: 'outcomeAlready',
      'no-role': 'outcomeNoRole',
      captcha: 'outcomeCaptcha',
      expired: 'outcomeExpired',
      'not-bound': 'outcomeNotBound',
      'first-bind': 'outcomeFirstBind',
      skipped: 'outcomeSkipped',
      error: 'outcomeError',
    }

    function apiUrl(path) {
      return new URL(`api/mys/${path}`, document.baseURI).href
    }

    async function requestJson(path, init) {
      const response = await fetch(apiUrl(path), {
        credentials: 'include',
        cache: 'no-store',
        ...init,
      })
      const text = await response.text()
      if (text.trim() === '') {
        if (response.status === 404) throw new Error('host-missing')
        throw new Error(`HTTP ${response.status}`)
      }
      let body
      try {
        body = JSON.parse(text)
      } catch {
        throw new Error(`HTTP ${response.status}`)
      }
      return body
    }

    async function callJson(path, init) {
      const body = await requestJson(path, init)
      if (body !== null && typeof body === 'object' && body.ok === false) {
        const error = Object.assign(new Error(body.error?.message ?? 'request failed'), { code: body.error?.code })
        if (['genshin/characters', 'starrail/characters', 'zzz/characters'].includes(path) && Array.isArray(body.error?.bound)) error.bound = body.error.bound
        const retcode = body.error?.retcode
        if (error.code === 'invalid' && (path === 'zzz/details' || path === 'zzz/captcha')) {
          error.detailStep = path === 'zzz/captcha' ? 'zzDetailResume' : 'zzDetailRead'
          error.detailReason = zzzDetailReasons.has(body.error.detailReason) ? body.error.detailReason : 'FORMAT'
        }
        if (error.code === 'verification' && /^(starrail|zzz)\/(characters|details|captcha)$/.test(path)
          && typeof body.error.stage === 'string' && Object.hasOwn(gameVerifyStages, body.error.stage)) {
          error.stage = body.error.stage
          if (Number.isSafeInteger(retcode) && retcode !== 0 && Math.abs(retcode) <= 99999) error.retcode = retcode
        }
        if (path === 'genshin/captcha' && error.code === 'verification-failed' && Number.isSafeInteger(retcode) && Math.abs(retcode) <= 99999) error.retcode = retcode
        throw error
      }
      return body
    }

    function fill(template, values) {
      return String(template).replace(/\{(\w+)\}/g, (match, key) => (values[key] === undefined ? match : String(values[key])))
    }

    function formatTime(value) {
      if (typeof value !== 'number' || !Number.isFinite(value)) return '—'
      try {
        return new Date(value).toLocaleString('zh-CN', { hour12: false })
      } catch {
        return new Date(value).toISOString()
      }
    }

    function formatHeaderDate(locale, timeZone) {
      const options = { month: 'long', day: 'numeric', weekday: 'long' }
      const now = new Date()
      try { return new Intl.DateTimeFormat(locale, { ...options, timeZone }).format(now) }
      catch { return new Intl.DateTimeFormat(locale, options).format(now) }
    }

    function formatTarget(value, timeZone) {
      if (typeof value !== 'number' || !Number.isFinite(value)) return null
      try {
        return new Intl.DateTimeFormat('zh-CN', {
          timeZone,
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        }).format(new Date(value))
      } catch {
        return formatTime(value)
      }
    }

    function shortTime(value) {
      const text = formatTime(value)
      return text.replace(/^\d{4}[/-]/, '')
    }

    function clockToMinutes(text) {
      const match = /^(\d{1,2}):(\d{2})$/.exec(String(text ?? '').trim())
      if (match === null) return null
      const hour = Number(match[1])
      const minute = Number(match[2])
      if (hour > 23 || minute > 59) return null
      return hour * 60 + minute
    }

    function minutesToClock(minutes) {
      const value = Math.max(0, Math.min(1439, Math.round(minutes)))
      return `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`
    }

    /** One accent per game, so a multi-game result list stays scannable. */
    function awardsText(awards) {
      if (!Array.isArray(awards) || awards.length === 0) return '—'
      return awards
        .filter((award) => award !== null && typeof award === 'object')
        .map((award) => `${award.name ?? ''}${award.cnt === undefined ? '' : `×${award.cnt}`}`)
        .join('、')
    }

    // Local semantic controls; DS styles are shared through theme tokens only.
    function Button({ variant = 'outline', size = 'md', className, children, ...rest }) {
      const mapped = variant === 'primary' ? 'primary' : variant === 'danger' ? 'ghost' : 'outline'
      return h('button', {
        type: 'button',
        ...rest,
        className: ['mys-btn', `mys-btn-${mapped}`, size === 'sm' ? 'mys-btn-sm' : '', variant === 'danger' && 'mys-danger-text', className].filter(Boolean).join(' '),
        children,
      })
    }

    function Switch({ id, checked, onChange, label, disabled }) {
      return h('button', {
        type: 'button',
        id,
        role: 'switch',
        'aria-checked': checked === true,
        'aria-label': label,
        disabled: disabled === true,
        className: 'mys-switch',
        onClick: () => { if (!disabled) onChange(!checked) },
      }, h('span', { className: 'mys-knob', 'aria-hidden': true }))
    }

    function SettingsGroup({ title, desc, id, children }) {
      return h('section', { className: 'mys-settings-group', 'aria-labelledby': id && title ? `${id}-title` : undefined, 'aria-describedby': id && desc ? `${id}-desc` : undefined },
        (title || desc) ? h('div', { className: 'mys-card-head' },
          h('div', { className: 'mys-card-head-text' },
            title ? h('h2', { className: 'mys-card-title', id: id ? `${id}-title` : undefined }, title) : null,
            desc ? h('div', { className: 'mys-card-desc', id: id ? `${id}-desc` : undefined }, desc) : null)) : null,
        children)
    }

    const COMMUNITY_ZONE = 'Asia/Shanghai'
    const gameCaptcha = (code) => code === 'CAPTCHA' || code === 'CAPTCHA_REQUIRED'

    function scopeTime(at, zone, includeTime = false) {
      if (!Number.isFinite(at) || !Number.isFinite(new Date(at).getTime())) return null
      const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit',
        ...(includeTime && { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }),
      }).formatToParts(new Date(at))
      const pick = (type) => parts.find((part) => part.type === type)?.value
      const day = [pick('year'), pick('month'), pick('day')].join('-')
      return includeTime ? `${day} ${[pick('hour'), pick('minute'), pick('second')].join(':')}` : day
    }

    function recordTime(record, zone, day, t) {
      // Compare the record's own business day, never infer shared run membership.
      try {
        const when = scopeTime(record.at, zone, true)
        const historical = (day ?? when?.slice(0, 10)) < scopeTime(Date.now(), zone)
        return `${when ?? day ?? '—'} (${zone})${historical ? ` · ${t('recordHistorical')}` : ''}`
      } catch { return formatTime(record.at) }
    }

    function isCurrentCoinSnapshot(balance, balanceError) {
      return balance?.day === scopeTime(Date.now(), COMMUNITY_ZONE) && !balanceError
    }

    // Small offline identification images. Source and rights: THIRD_PARTY_NOTICES.md.
    const GAME_ICONS = {
      genshin: 'data:image/webp;base64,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',
      starrail: 'data:image/webp;base64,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',
      zzz: 'data:image/webp;base64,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',
      honkai3: 'data:image/webp;base64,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',
      tears: 'data:image/webp;base64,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',
      bh2: 'data:image/webp;base64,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',
      dabieye: 'data:image/webp;base64,UklGRv4IAABXRUJQVlA4WAoAAAAQAAAARwAARwAAQUxQSD8CAAABt+SgbSNBemdm+IO+u8cQEfnzilhk26pLCFOnYmqLU6Nu7cgMGs8esca7VeMpnHzyJ+STUNC2DdPHH/Uug4j+T4BZp5Me+JLGkGxt27Et5/W8/Ixs27Z2tVFb0LS5bdt2fd9zh9/vvRpHxAQwkUISMTJ6mtWLRq3Mi1beyZOyNcgDfPvy/sWzh6+QIhMoSUNj5KJZa9eazUar0ejkacqEfrqwDmO8ChoaQGi2eu12r9ObVhNjNTMQaDSzIPbvmIXGFDQE6t1ZvZnT57QTRjaLCAkQE2oxsrBkjCLSnDd33qJZKf9aNAkhJj+J5D+wkUJkyYaNcwFilISY2k/eKI7A9G1HBAMFRAXFqV/JCM0VYpCIqg7D1bMCI3YZpFQ4aPVsA334QMU1DItAH65QeWM6gZO/glVN9NGz42FI9brp8MS9NDrQq3HMglUOWg2OEnEwazIDq55I6/RQ9TDKpOtEkTWcKOttfGxluRN5GlwQZZm4AGWWelEIOSCKFMPFRuaDKFOczBM3MswHSrzM3AhupG4kbmTIDS8TN4IbmRupGwlywvCy7oa5EdyouWFu/H8WyInA/6a58R1zws+BG9/d+OrGe6ITz3HSnhF84O4rogNRDz/unjEIlQu26LC6u6kedqAtm9nHKqbhnGUxiuQ9ySBRdWQsJAF4ewsRoyRUgRgoUtM/vDh9YkuXEc0MgdAUMRI+RWNEEzd6C2fPmz4jz5j6dx5FRo8hRKBsNxtlXrZbZdpuZLVsKti9U3fRPwBWUDggmAYAAHAcAJ0BKkgASAA+VSKORCOiIRZsBqg4BUS2AFt97T+n2z8l/yO613grwBx5RiexzHd6iPMA8V31D+YD9iv2V94b+k/pn7iPQA/ln9Y9HT2EfQG/XX0rP25+DL9qv3H9pP//07D+M7iscC4ZvXe470K+uPQv313kHn29DPP+9QejXusxJQXL+x0t2VHIOxjjSUOhqbCSPhuX8+V0c1vOShDOLTO72daaidCwWJSD3n53LJVy8V4xTgC/EY+HDcEB/wjNIvxez5ZOuO0bNI15VKJuPtBXsikT5A8xd2q/HCJAj+yMgITODWep5yqAAP75bkUzMbGxnWPNnsJ77POpiBd9pcr8IeTw5NxTafs9DLsVJLcP3BM29Ol7i/jUGv95s28LFz8mk2c1DxVv+otvS0Ay17Re/hsbL0x5kd1AGyP5HWYKRZdeWxVcKYPUHGQ5to+kJBV9w/WG9Vq+qAs//4WpLGBAejprVjy3NfcFKltLQ4+HaWqgZ0FnVzcBXZcgyW4y0xAuw34g8d+F5BQrIz1+P5CvK28Kc/was893VmCbqyAVJnImf77hNpct9W2TPzRmJ9N/InQNwhT7pWbMh7CqfxYhwFBYRp7gdAUY22Csxkov6/Y8lEOtwmze6AFNv8MMzbSn/Uxy6a4rZGK4oewOcf/TRH8NcnXiow9CCu/GxHnMnRVgvNbqItPMkPn+tCSl9sfjxR2pW+3oY679WoKc26G+jPTIoVSHVnYQE7izYlL8t93gDI0WBfycd902uxvaJPsFbqr6rYT9Q9L0ZxXCRuiVWPmL57H5ZhqSn51ZuAod7hDRt2yXDQjMEfCEf5XD6Mbwcd93nbaWmn7CTZd3BYx67bXoEekX+06d4QkMeFLRHaIWiC5oCN/qfKLoXSp+cPUN+QOmWDdMoBFKp3s6K5WP1eVb27dqK6EvYSUWoAlmlckbfwbK23WsL7Qzq868mCS/j2kDPH6GAR0/sZZd27E//7ttYOOCFUSLQslvb/mEC5JQGviQpryEfrMQmT5qqVP7hi7R5yIyMhp9p7N5YbKahZjw2GqmfAzcKaaOsm9By5N5vD+n4MEps7duFwNRYJ14ujU+xI+rz3apXnTgCQ7F4xnRoTVvRVHCOoHvqRBUHwmJVykO7gEnM8eKIAldhKkCTV+iSkpVvYWtxVk5nKzwJ0zCGjWaGwTi3DBK7pLNejWNfesyf9U7dV825NrL3ptK6LlEI7/zSclccYhH+LUq2lyUtbzMusYPMpIf0OK9kRDfxmPw/Q9gM1Dd1+LVjnHu70aAG2Jbqkw8KkhR+2fjgKL4nQaDNvYIKdoH/GkDIbQ5FkxbAeQwb67i1nDxCoK3VA2nX15HBTUITrUt3Q8iFOsZdQxzF4P2d48+L8iUrJEuoQrl+VNTkjVPbDHFm0cCKo1gEx51Bke7sNvf1E1Cj/dpNJVFdd+xtPgEcJHQa1xe485/0gtOE/Ls6EF9wRvvPv/1jGRW8zEvwtDk42XgwiHwJSsvCDfS1/chIH5BN/Em4Uz6/I1qKZ4q1PfhQIODoUBQBoqiax6GH31rmqfyA4VsHjblVv1AdymqiIRM6b6zDpuAFtY8bSPcM+j7/ZYZpZmH0QjFsLEAFLHGixwZ0dN3rAgKPcl1KWo34x1mnVpAV/2w1fThmA0+B9if575/7MXOIOYY5Th8/cTyyurXQGk5GQX724QLzNa7jjtbcJo6ebUXPTcdf+vfsHccrwZPmVPkg85pp7lNFaTGixHczYM3dmfp+gJK9wIoH11ZO+25jaCSLZx9U3n7en4CpFc5g6diTUjBEDVD6YpIbTA8H8VAjMjfOaVum0GoX7b7BN2K2eEnQahTAOfBiQB2QJZ89irLhXpLCKPBg7aqCbHWH4p6PTbrLDMQMJp1bJHwdBUed/weELdfhH/GnVroXJHw170ovqezxniKaqxNiyV7JyA6t+jvhYMJ5QFnqVvJ3I//hjBCvlFf5YS/WP/zQ7jLyMPhKIj03G2TLD7i24AT0c4uerStwg665JTd3u78cWWlq0BoGw1sJSKA29v1FsjLek5rwvs8A/T78VjP5LzN0ecKEaBEdPdAReniW3hJZ6rhsDVjrNGyeEkZnPt/L7k9HX847XHDGtEj86PQl2Ki9s/jDpiRodChMlXYZBh7Wgb1EuK7aIhbUuIfZVDocB5oT8AVLUbDjLlZKHOVMNKzl3NDTP7/TY4vG45M25ulQRTc4lFZVvN93KmJb4Aa5GZGAAAA',
    }

    function GameIcon({ id }) {
      return Object.hasOwn(GAME_ICONS, id)
        ? h('img', { className: 'mys-game-icon', src: GAME_ICONS[id], alt: '', width: 36, height: 36 })
        : null
    }

    function coinSummary(t, { balance, balanceError }) {
      return Number.isFinite(balance?.totalPoints)
        ? `${t('communityBalance')}：${balance.totalPoints}${isCurrentCoinSnapshot(balance, balanceError) ? '' : ` · ${t('communityHistorical')}`}`
        : null
    }

    function communityRecord(t, community = {}) {
      const { uncertainAttempt } = community
      if (community.captcha || community.verificationChecking) return {
        verifying: true, outcome: 'captcha', label: t(community.verificationChecking ? 'communityVerifyChecking' : 'communityOutcomeCaptcha'),
      }
      // The host saves the marker before dispatch. A restart can leave an older result alongside it.
      const completedAt = community.lastResult?.finishedAt ?? community.lastResult?.results?.[0]?.at ?? community.lastResult?.at
      const newerAttempt = Number.isFinite(uncertainAttempt?.at) && uncertainAttempt.at > (completedAt ?? 0)
      // A combined run may still be processing games, not this particular attempt.
      const runActive = newerAttempt && community.running
      const lastResult = newerAttempt ? null : community.lastResult
      const lastError = newerAttempt ? null : community.lastError
      const item = lastResult?.results?.[0]
      const captcha = lastError?.code === 'captcha' || item?.outcome === 'captcha'
      const unknown = Boolean(uncertainAttempt) || lastError?.code === 'unknown' || item?.outcome === 'unknown'
      const outcome = runActive ? 'running' : item?.outcome ?? (captcha ? 'captcha' : unknown ? 'unknown'
        : lastError?.code || (lastResult ? lastResult.ok ? 'success' : 'error' : 'none'))
      const outcomes = {
        success: 'communityOutcomeSuccess', 'cached-success': 'communityOutcomeCached', captcha: 'communityOutcomeCaptcha',
        unknown: 'communityOutcomeUnknown', 'auth-unavailable': 'communityOutcomeAuth', expired: 'communityOutcomeExpired',
        error: 'communityOutcomeError', skipped: 'communityOutcomeSkipped', none: 'communityNoResult', running: 'communityRunActive',
      }
      const accepted = outcome === 'success' || outcome === 'cached-success'
      const verificationNote = { cancelled: 'communityVerifyCancelled', expired: 'communityVerifyExpired', invalidated: 'communityVerifyInvalidated', failed: 'communityVerifyRejected' }[item?.verificationStatus]
      const diagnostic = lastError && !['captcha', 'unknown'].includes(lastError.code) ? lastError.message : null
      const note = accepted ? t('communityAccepted') : !captcha && !unknown ? diagnostic || item?.message : null
      const record = newerAttempt ? uncertainAttempt : (item ? lastResult : null)
        ?? (outcome === lastError?.code && Number.isFinite(lastError.at) ? lastError : null)
        ?? (outcome === 'unknown' && Number.isFinite(uncertainAttempt?.at) ? uncertainAttempt : null)
        ?? lastResult
      // Dispatch may cross midnight after the batch starts. Prefer the actual community request day.
      const cachedEarlier = outcome === 'cached-success' && !recordedToday(item?.day ? item : record, COMMUNITY_ZONE)
      const label = t(cachedEarlier ? 'communityOutcomeRecorded' : outcomes[outcome] ?? 'communityOutcomeError')
      return { outcome, label, record, captcha, unknown, runActive, verificationNote, accepted, note }
    }

    function CommunityResults({ t, community = {} }) {
      const { outcome, label, verifying, record, captcha, unknown, runActive, verificationNote, accepted, note } = communityRecord(t, community)
      const balanceText = verifying ? null : coinSummary(t, community)
      return h('tr', null,
        h('th', { scope: 'row' }, h(GameIcon, { id: 'dabieye' }), t('communityItem'), record
          ? h('small', { className: 'mys-game-meta' }, recordTime(record, COMMUNITY_ZONE, record.day, t)) : null),
        h('td', null, h('span', { className: 'mys-status', 'data-outcome': outcome, role: verifying ? 'status' : undefined }, label)),
        h('td', null,
          captcha ? h('div', { className: 'mys-status', 'data-outcome': 'captcha', role: 'status' }, t(verificationNote ?? (accepted ? 'communityBalanceRisk' : 'communityRisk'))) : null,
          unknown ? h('div', { className: 'mys-status', 'data-outcome': 'unknown', role: 'status' }, t(runActive ? 'communityPending' : 'communityUnknown')) : null,
          balanceText ? h('div', null, balanceText) : null,
          note ? h('div', null, note) : (balanceText || captcha || unknown ? null : '—')))
    }

    function CoinSnapshot({ t, balance, balanceError }) {
      const current = isCurrentCoinSnapshot(balance, balanceError)
      const number = (value) => typeof value === 'number' && Number.isFinite(value) ? String(value) : '—'
      return h('section', { className: 'mys-log-snapshot', 'aria-labelledby': 'mys-coin-heading' },
        h('div', { className: 'mys-record-head' },
          h('h4', { id: 'mys-coin-heading' }, t('coinHeading')),
          h('span', { className: 'mys-record-meta' }, balance
            ? `${t('communityBalance')}：${number(balance.totalPoints)} · ${t(current ? 'communityCurrent' : 'communityHistorical')}`
            : t('communityNoBalance'))),
        balanceError ? h('div', { role: 'status', className: 'mys-hint' }, t('communityBalanceFail'), ' ', balanceError.message) : null,
        balance ? h('div', { className: 'mys-meta' },
          h('div', null, t('communityReceived'), '：', number(balance.todayReceived), ' · ', t('communityRemaining'), '：', number(balance.todayRemaining)),
          h('div', null, t('communitySnapshotAt'), '：', recordTime(balance, COMMUNITY_ZONE, balance.day, t))) : null)
    }

    const validRevision = (value) => typeof value === 'string'
      && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value)
    const compatible = (data) => data?.ok === true && data.checkinProtocol === 1
      && validRevision(data.configRevision) && validRevision(data.accountRevision)
      && data.config && typeof data.config === 'object' && !Array.isArray(data.config)

    /** The base of a dirty draft moves only with this queue's own successful saves. */
    function createConfigSaveQueue({ save, changed, initial = null }) {
      let confirmed = initial
      let revision = 0, pending = false, failed = null, queued = null, draining = null
      const view = () => ({ pending, failed, confirmed })
      const markEdited = () => {
        revision++
        pending = true
        failed = null
        changed()
        return revision
      }
      const observe = (snapshot) => {
        if (!pending) confirmed = snapshot
      }
      const acceptSaved = () => {
        failed = null
        changed()
      }
      const drain = async () => {
        while (queued !== null) {
          const job = queued
          queued = null
          if (job.revision !== revision) continue
          try {
            confirmed = await save(job.next, confirmed?.configRevision)
            if (job.revision === revision) pending = false
            changed()
          } catch (failure) {
            // Neither the failed full draft nor newer snapshots derived from it
            // may be replayed after observing another panel's settings.
            revision++
            queued = null
            pending = false
            failed = failure?.code === 'config-conflict' ? 'saveConflict' : 'saveFail'
            await changed()
          }
        }
        draining = null
      }
      const submit = (next, edited = markEdited()) => {
        if (edited !== revision) return draining
        queued = { next, revision: edited }
        draining ??= Promise.resolve().then(drain)
        return draining
      }
      return { markEdited, submit, observe, acceptSaved, view }
    }

    const themeIds = ['furina', 'breeze', 'starlight', 'compact']
    function readAppearance(value) {
      if (!themeIds.includes(value?.theme)) return { theme: 'furina', canEdit: false, reason: value == null ? 'themeUpgrade' : 'themeReadOnly' }
      return { theme: value.theme, canEdit: value.canEdit === true, reason: value.canEdit === true ? null : 'themeReadOnly' }
    }

    // Appearance has its own clock: a status read started either before or during
    // a write must not replace the final preview, even after the queue drains.
    function createAppearanceQueue({ initial, write, changed }) {
      let confirmed = readAppearance(initial), latest = confirmed.theme, feedback = null
      let inFlight = false, generation = 0
      const view = () => ({ theme: latest, canEdit: confirmed.canEdit && feedback !== 'themeUnconfirmed', feedback: feedback ?? confirmed.reason })
      function observe(ticket, appearance) {
        if (inFlight || ticket !== generation) return
        confirmed = readAppearance(appearance)
        if (feedback === 'themeUnconfirmed') feedback = latest === confirmed.theme ? null : 'themeFailed'
        if (feedback === 'saveOk' && (latest !== confirmed.theme || !confirmed.canEdit)) feedback = null
        if (confirmed.reason === 'themeUpgrade') feedback = null
        else if (!confirmed.canEdit && feedback) feedback = 'themeLocked'
        else if (feedback === 'themeLocked') feedback = 'themeFailed'
        latest = confirmed.theme
      }
      async function choose(theme) {
        if (!view().canEdit || !themeIds.includes(theme) || theme === latest) return
        latest = theme
        feedback = 'saving'
        changed()
        if (inFlight) return
        inFlight = true
        while (latest !== confirmed.theme) {
          generation++
          const target = latest
          let reply
          try { reply = await write({ expectedTheme: confirmed.theme, theme: target }) } catch { /* reconcile on the next poll */ }
          generation++
          if (reply?.ok === false) {
            const code = reply.error?.code
            if (code === 'appearance-conflict') {
              confirmed = readAppearance(reply.appearance)
              // Another window may have already saved the queued choice, not this write's target.
              if (reply.appearance?.theme === latest && typeof reply.appearance.canEdit === 'boolean') {
                feedback = null
                break
              }
            }
            if (code === 'appearance-readonly') confirmed = readAppearance({ theme: confirmed.theme, canEdit: false })
            latest = confirmed.theme
            feedback = !confirmed.canEdit ? 'themeLocked' : code === 'appearance-conflict' ? 'themeConflict' : 'themeFailed'
            break
          }
          if (reply?.ok !== true || reply.appearance?.theme !== target || typeof reply.appearance.canEdit !== 'boolean') {
            feedback = 'themeUnconfirmed'
            break
          }
          confirmed = readAppearance(reply.appearance)
          if (!confirmed.canEdit && latest !== confirmed.theme) {
            latest = confirmed.theme
            feedback = 'themeLocked'
          }
        }
        inFlight = false
        if (feedback === 'saving') feedback = 'saveOk'
        changed()
      }
      return { choose, beginRead: () => ++generation, observe, view }
    }

    function postJson(path, body) {
      return callJson(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
    }

    // Own the status/selection used by both rendering and the click callback.
    function createCheckinPanel({ initialStatus = null, changed }) {
      let status = initialStatus, draft = compatible(status) ? status.config : null, error = null
      let running = false, runIssue = null, needsRefresh = false, readVersion = 0, timer = null
      const appearance = createAppearanceQueue({
        initial: initialStatus?.appearance, changed,
        write: body => requestJson('config/appearance', {
          method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
        }),
      })
      const canEdit = () => compatible(status) && error === null && !needsRefresh && draft !== null
      const saves = createConfigSaveQueue({
        initial: compatible(status) ? status : null,
        async save(config, configRevision) {
          if (!canEdit()) throw new Error('Host unavailable')
          const originalAccount = status.accountRevision
          const data = await postJson('config/checkin', { config, configRevision })
          if (data?.ok !== true || !compatible(data.status) || data.status.configRevision === configRevision) throw new Error('Invalid check-in configuration response')
          // A settings response can predate a confirmed login/logout. Keep its
          // config acknowledgement, never its stale account, roles or results.
          if (originalAccount !== status?.accountRevision && data.status.accountRevision !== status?.accountRevision) {
            if (!compatible(status)) throw new Error('Account changed')
            status = { ...status, config: data.status.config, configRevision: data.status.configRevision, checkinComplete: undefined }
            return status
          }
          // Invalidate any older status read still in flight.
          readVersion++
          status = data.status
          error = null
          return data.status
        },
        changed() {
          const { pending, failed, confirmed } = saves.view()
          if (failed) {
            clearTimeout(timer)
            draft = null
            needsRefresh = true
            changed()
            return refresh()
          }
          if (!pending) syncConfirmed(confirmed)
          changed()
        },
      })
      function syncConfirmed(confirmed) {
        draft = confirmed?.config ?? null
        // Another window can finish a request that this one couldn't confirm.
        if (runIssue?.code === 'runFailed' && confirmed?.checkinComplete === true
          && sameTargets(runIssue.targets, selection().targets)) runIssue = null
      }
      function observeStatus(data) {
        status = data
        error = null
        needsRefresh = false
        saves.observe(compatible(data) ? data : null)
        const { pending, confirmed } = saves.view()
        if (!pending) syncConfirmed(confirmed)
      }
      function accountConfirmed(next) {
        // Drop the previous roster immediately, even if the next poll fails.
        readVersion++
        observeStatus(compatible(next) ? next : null)
        changed()
        void refresh()
      }
      async function refresh() {
        const version = ++readVersion
        const ticket = appearance.beginRead()
        try {
          const data = await callJson('status')
          if (version !== readVersion) return
          if (data?.ok === true) appearance.observe(ticket, data.appearance)
          observeStatus(data)
        } catch (failure) {
          if (version !== readVersion) return
          error = String(failure?.message ?? failure)
        }
        changed()
      }
      function patchDraft(mutate) {
        if (!canEdit()) return
        draft = mutate(structuredClone(draft))
        const edited = saves.markEdited()
        const next = draft
        clearTimeout(timer)
        timer = setTimeout(() => {
          timer = null
          return saves.submit(next, edited)
        }, 650)
      }
      function selection() {
        const { pending, failed, confirmed } = saves.view()
        const targets = {
          gameIds: Object.entries(confirmed?.config.games ?? {}).filter(([, enabled]) => enabled === true).map(([id]) => id),
          dabieye: confirmed?.config.community?.enabled === true,
          accountRevision: confirmed?.accountRevision,
        }
        const blocked = error !== null ? 'runOffline'
          : status !== null && !compatible(status) ? 'incompatibleHost'
            : running || status?.running === true ? 'runBusy'
              : pending ? 'saving'
                : failed ? failed
                  : confirmed === null || needsRefresh ? 'runLoading'
                    : !targets.gameIds.length && !targets.dabieye ? 'noTargets'
                      : !status?.login || status.login.state === 'anonymous' ? 'runLogin'
                        : confirmed.checkinComplete === true ? 'runDoneToday' : null
        return { targets, blocked }
      }
      function sameTargets(a, b) {
        return a.accountRevision === b.accountRevision && a.dabieye === b.dabieye
          && a.gameIds.length === b.gameIds.length && a.gameIds.every(id => b.gameIds.includes(id))
      }
      async function runNow(renderedTargets) {
        const { targets, blocked } = selection()
        if (blocked !== null) return
        // A poll can update the controller before React renders the new view.
        // Both targets and account must be the ones the button displayed.
        if (!sameTargets(renderedTargets, targets)) {
          runIssue = { code: renderedTargets.accountRevision !== targets.accountRevision ? 'accountChanged' : 'staleTargets' }
          changed()
          return
        }
        running = true
        runIssue = null
        changed()
        try {
          const response = await postJson('run/checkin', targets)
          const alreadyDone = response?.started === false && response.checkinComplete === true
          if (response?.ok !== true || (response.started !== true && !alreadyDone)) throw new Error('Check-in start was not confirmed')
        } catch (failure) {
          if (['targets-changed', 'account-changed'].includes(failure?.code)) {
            needsRefresh = true
            runIssue = { code: failure.code === 'account-changed' ? 'accountChanged' : 'targetsChanged' }
          } else {
            runIssue = { code: 'runFailed', targets }
          }
          changed()
        } finally {
          await refresh()
          running = false
          changed()
        }
      }
      return {
        patchDraft, refresh, runNow, accountConfirmed, chooseTheme: appearance.choose,
        acceptSaved: () => { if (canEdit()) saves.acceptSaved() },
        cancelDebounce: () => clearTimeout(timer),
        view: () => {
          const { targets, blocked } = selection()
          const { pending, failed } = saves.view()
          return { status, error, appearance: appearance.view(), draft: canEdit() ? draft : null, canEdit: canEdit(), runIssue: runIssue?.code ?? null, targets, runBlocked: blocked, saveFeedback: failed ?? (pending ? 'saving' : null) }
        },
      }
    }

    function useCheckinPanel(initialStatus) {
      const [, render] = useState(0)
      const [panel] = useState(() => createCheckinPanel({ initialStatus, changed: () => render((revision) => revision + 1) }))
      useEffect(() => {
        let stopped = false, timer
        async function tick() {
          await panel.refresh()
          if (!stopped) timer = setTimeout(tick, panel.view().status?.running ? 1500 : 4000)
        }
        void tick()
        return () => {
          stopped = true
          clearTimeout(timer)
          panel.cancelDebounce()
        }
      }, [panel])
      return panel
    }

    const sendDiagKey = 'mys-checkin:last-sms-diagnostic:v1'
    const sendCodes = new Set(['bad-phone', 'bad-request', 'flow-changed', 'flow-expired', 'flow-busy', 'flow-state', 'sms-cooldown',
      'invalid-response', 'invalid-challenge', 'invalid-proof', 'challenge-failed', 'challenge-expired', 'challenge-stale', 'challenge-limit',
      'outcome-unknown', 'network-error', 'upstream-rejected', 'rate-limited', 'login-failed', 'session-changed'])
    const challengeFields = new Set(['header', 'data', 'session_id', 'mmt_type', 'use_v4', 'gt', 'challenge', 'new_captcha', 'success', 'risk_type'])
    let lastSendDiagnostic = null
    // Always reconstruct a small record: neither responses nor free-form exceptions enter storage or the UI.
    function safeSendDiagnostic(d) {
      if (!d || !['start', 'send'].includes(d.step) || !['notSent', 'confirmed', 'challenge', 'rejected', 'unknown'].includes(d.result) ||
          !Number.isSafeInteger(d.at) || d.at < 0 || d.at > 8640000000000000) return null
      return { at: d.at, step: d.step, result: d.result, code: sendCodes.has(d.code) ? d.code : null,
        ...(d.step === 'send' && d.code === 'invalid-challenge' && challengeFields.has(d.challengeField) ? { challengeField: d.challengeField } : {}),
        retcode: Number.isInteger(d.retcode) && Math.abs(d.retcode) <= 2147483647 ? d.retcode : null, pollFailed: d.pollFailed === true }
    }
    function readSendDiagnostic() {
      if (lastSendDiagnostic) return lastSendDiagnostic
      try {
        const raw = window.localStorage.getItem(sendDiagKey)
        if (raw && raw.length <= 512) lastSendDiagnostic = safeSendDiagnostic(JSON.parse(raw))
      } catch { /* unavailable desktop storage: keep this session's diagnostic in memory */ }
      return lastSendDiagnostic
    }

    /** Memory-only callbacks, shared by the account and community login CTAs. */
    function createSmsController({ request, changed, confirmed, onDiagnostic = () => {}, now = Date.now }) {
      let state = null, generation = 0, revision = 0, locked = false
      let diagnostic = null
      const record = (step, result, code, details, pollFailed = false) => {
        diagnostic = lastSendDiagnostic = safeSendDiagnostic({ at: now(), step, result, code, retcode: details?.retcode, challengeField: details?.challengeField, pollFailed })
        try { window.localStorage.setItem(sendDiagKey, JSON.stringify(diagnostic)) } catch { /* optional persistence */ }
        onDiagnostic(diagnostic)
      }
      const publish = () => changed(state && { ...state })
      const cancelId = (flowId) => { if (flowId) void request('login/cancel', { flowId }).catch(() => {}) }
      const errorKey = (code) => ({ 'sms-code-invalid': 'smsWrongCode', 'sms-cooldown': 'smsCooldown', 'flow-expired': 'smsExpired', 'flow-changed': 'smsExpired', 'rate-limited': 'smsRateLimited', 'challenge-expired': 'smsExpired', 'official-action-required': 'smsOfficialAction', 'game-validation-failed': 'smsGameValidation', 'community-validation-failed': 'smsCommunityValidation', 'outcome-unknown': 'smsOutcomeUnknown', 'upstream-rejected': 'smsRejected', 'invalid-response': 'smsInvalidResponse', 'network-error': 'smsNetwork' })[code] ?? 'smsFailed'
      const sendRejected = code => ['upstream-rejected', 'rate-limited', 'sms-cooldown'].includes(code)
      const setError = (key, diagnostic) => {
        state.error = key
        state.stage = key && ['sms', 'login', 'ltoken', 'cookie'].includes(diagnostic?.stage) ? diagnostic.stage : null
        state.retcode = key && Number.isInteger(diagnostic?.retcode) && Math.abs(diagnostic.retcode) <= 2147483647 ? diagnostic.retcode : null
      }
      const accept = (data) => {
        if (data.state === 'confirmed' && data.ok === true) {
          generation++; revision++; locked = false; state = null; publish(); confirmed(data); return
        }
        if (data.flow && state.flow && data.flow.flowId !== state.flow.flowId) {
          state.challenge = null; setError('smsExpired'); return
        }
        if (Object.hasOwn(data, 'flow')) state.flow = data.flow
        if (data.ok === false && (data.flow === null || ['official-action-required', 'game-validation-failed', 'community-validation-failed'].includes(data.error?.code))) state.fatal = true
        state.challenge = data.challenge ?? (state.challenge?.challengeId === data.flow?.challenge?.challengeId ? state.challenge : null)
        setError(data.ok === false ? errorKey(data.error?.code) : null, data.diagnostic)
      }
      const perform = async (path, payload) => {
        if (!state || locked || state.fatal) return
        const sending = path === 'login/send' || (path === 'login/challenge' && state.flow?.challenge?.checkpoint === 'sms')
        locked = true; state.busy = true; setError(null)
        const gen = generation
        revision++; publish()
        try {
          if (path === 'login/send' && !state.flow) {
            record('start', 'notSent')
            const start = await request('login/start', { phone: state.phone })
            if (generation !== gen) { cancelId(start.flow?.flowId); return }
            state.phone = ''
            accept(start)
            if (!start.ok || !state.flow) { record('start', 'notSent', start.error?.code, start.diagnostic); return }
            payload = { flowId: state.flow.flowId }
          }
          if (sending) {
            record('send', 'unknown')
            state.sendHint = 'smsSendPending'
            state.previousResendAt = path === 'login/send' ? state.flow?.resendAt ?? 0 : null
            publish()
          }
          const data = await request(path, payload)
          if (generation !== gen) return
          state.code = ''
          accept(data)
          if (sending && state) {
            state.sendHint = data.ok === true && data.flow?.status === 'code-sent' ? 'smsCodeSent'
              : data.ok === true && data.flow?.challenge?.checkpoint === 'sms' ? (state.challenge ? 'smsSendChallenge' : 'smsSendChallengeUnavailable')
              : sendRejected(data.error?.code) ? 'smsSendRejected' : 'smsSendUnknown'
            const result = state.sendHint === 'smsCodeSent' ? 'confirmed' : state.sendHint === 'smsSendRejected' ? 'rejected'
              : state.sendHint.startsWith('smsSendChallenge') ? 'challenge' : 'unknown'
            record('send', result, data.error?.code, data.diagnostic)
          }
        } catch { if (generation === gen && state) {
          state.code = ''; setError('smsFailed')
          if (sending && state.sendHint === 'smsSendPending') state.sendHint = 'smsSendUnknown'
        } }
        finally { if (generation === gen && state) { locked = false; state.busy = false; revision++; publish() } }
      }
      const cancel = () => {
        const id = state?.flow?.flowId
        generation++; revision++; locked = false; state = null; publish(); cancelId(id)
      }
      return {
        open() { if (state) return; diagnostic = null; generation++; state = { phone: '', code: '', flow: null, challenge: null, busy: false, error: null }; publish() },
        setPhone(value) { if (state && !locked && !state.flow) { state.phone = value; publish() } },
        setCode(value) { if (state && !locked) { state.code = value; publish() } },
        send() {
          if (!state || locked) return
          if (!state.flow && !/^1[3-9]\d{9}$/.test(state.phone)) { setError('smsBadPhone'); publish(); return }
          if (state.flow?.resendAt > now()) return
          return perform('login/send', state.flow ? { flowId: state.flow.flowId } : undefined)
        },
        submit() {
          if (!state || locked) return
          if (!state.flow || !/^\d{6}$/.test(state.code)) { setError('smsBadCode'); publish(); return }
          diagnostic = null // Later login/credential errors do not describe the SMS send.
          return perform('login/submit', { flowId: state.flow.flowId, code: state.code })
        },
        solve(challengeId, result) {
          if (!state || locked || !state.challenge || state.challenge.challengeId !== challengeId || state.challenge.expiresAt <= now()) return
          state.challenge = null
          return perform('login/challenge', { flowId: state.flow.flowId, challengeId, result })
        },
        widgetError(reason) { if (state) { revision++; state.challenge = null; state.code = ''; setError(reason === 'open-failed' ? 'smsWidgetOpenFailed' : 'smsWidgetFailed'); state.fatal = true; publish() } },
        async readState() {
          if (!state?.flow || locked || state.fatal) return
          const id = state.flow.flowId, gen = generation, rev = revision
          try {
            const data = await request('login/state')
            if (gen !== generation || rev !== revision || !state) return
            if (!data.flow || data.flow.flowId !== id) { state.challenge = null; setError('smsExpired'); state.flow = { ...state.flow, status: 'expired' } }
            else {
              state.flow = data.flow
              if (state.challenge?.challengeId !== data.flow.challenge?.challengeId) state.challenge = null
              if (data.flow.status === 'expired') setError('smsExpired')
              else if (state.sendHint === 'smsSendUnknown' && data.flow.status === 'code-sent' && !data.flow.error &&
                (state.previousResendAt === null || data.flow.resendAt > state.previousResendAt)) {
                state.sendHint = 'smsCodeSent'; setError(null)
                record('send', 'confirmed')
              } else if (state.sendHint === 'smsSendUnknown' && data.flow.status === 'phone-ready' && sendRejected(data.flow.error?.code) &&
                (state.previousResendAt === null || data.flow.resendAt > state.previousResendAt)) {
                state.sendHint = 'smsSendRejected'; setError(errorKey(data.flow.error.code), data.flow.error.diagnostic)
                record('send', 'rejected', data.flow.error.code, data.flow.error.diagnostic)
              } else if (data.flow.status === 'verification-required' && data.flow.challenge?.checkpoint === 'sms') {
                state.sendHint = state.challenge ? 'smsSendChallenge' : 'smsSendChallengeUnavailable'
                if (diagnostic && diagnostic.result !== 'challenge') record('send', 'challenge')
              }
            }
            publish()
          } catch { if (gen === generation && rev === revision && state) {
            if (diagnostic && !diagnostic.pollFailed) record(diagnostic.step, diagnostic.result, diagnostic.code, diagnostic, true)
            setError('smsFailed'); publish()
          } }
        },
        cancel, dispose: cancel,
      }
    }

    function createCaptchaBridge({ getWindow, nonce, challenge, onResult, onError, onReady = () => {}, onPhase = () => {}, now = Date.now,
      arm = (fn, ms) => setTimeout(fn, ms), disarm = timer => clearTimeout(timer) }) {
      let done = false, phase = 'loading', timer = null
      const clearOpen = () => { if (timer !== null) disarm(timer); timer = null }
      const fail = () => { if (!done) { done = true; clearOpen(); onError(phase === 'opening' ? 'open-failed' : 'widget-failed') } }
      const send = (data) => getWindow()?.postMessage({ ...data, nonce }, '*')
      return {
        load() {
          if (done) return
          if (now() >= challenge.expiresAt) { fail(); return }
          const config = {}
          for (const key of ['captchaId', 'challenge', 'newCaptcha', 'offline', 'riskType', 'userInfo', 'language']) {
            if (Object.hasOwn(challenge.config, key)) config[key] = challenge.config[key]
          }
          send({ type: 'mys-captcha:init', version: challenge.version, config })
        },
        open() {
          if (done || phase !== 'ready') return
          if (now() >= challenge.expiresAt) { fail(); return }
          phase = 'opening'; onPhase(phase)
          timer = arm(fail, Math.min(12000, challenge.expiresAt - now()))
          try { send({ type: 'mys-captcha:open' }) } catch { fail() }
        },
        receive(event) {
          if (done || now() >= challenge.expiresAt || event.source !== getWindow()) return
          const data = event.data
          if (!data || data.nonce !== nonce) return
          if (data.type === 'mys-captcha:ready' && phase === 'loading') { phase = 'ready'; onReady(); onPhase(phase); return }
          if (data.type === 'mys-captcha:opened' && phase === 'opening') { clearOpen(); phase = 'opened'; onPhase(phase); return }
          if (data.type === 'mys-captcha:error') { fail(); return }

          if (data.type !== 'mys-captcha:success' || !['opening', 'opened'].includes(phase)) return
          const fields = challenge.version === 'gt4' ? ['captcha_id', 'lot_number', 'pass_token', 'gen_time', 'captcha_output'] : ['geetest_challenge', 'geetest_validate', 'geetest_seccode']
          const raw = data.result, result = {}
          if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return
          for (const field of fields) {
            const value = raw[field]
            if (typeof value !== 'string' || !/^[A-Za-z0-9_~+/.=|:-]{1,8192}$/.test(value)) return
            result[field] = value
          }
          if (JSON.stringify(result).length > 12288) return
          done = true; clearOpen(); onResult(challenge.challengeId, result)
        },
        dispose() { done = true; clearOpen(); send({ type: 'mys-captcha:destroy' }) },
      }
    }

    function CaptchaFrame({ t, challenge, onResult, onError }) {
      const frame = useRef(null), bridge = useRef(null)
      const [html, setHtml] = useState(null), [phase, setPhase] = useState('loading')
      const callbacks = useRef({ onResult, onError }); callbacks.current = { onResult, onError }
      useEffect(() => {
        let stopped = false, timeout
        const current = createCaptchaBridge({ getWindow: () => frame.current?.contentWindow, nonce: crypto.randomUUID(), challenge,
          onResult: (...args) => callbacks.current.onResult(...args), onReady: () => clearTimeout(timeout), onPhase: setPhase, onError: reason => { clearTimeout(timeout); callbacks.current.onError(reason) } })
        bridge.current = current
        window.addEventListener('message', current.receive)
        // Fetch through the authenticated owner carrier. Desktop uses IPC fetch,
        // so an iframe navigation to apiUrl() would not reach the Host there.
        void (async () => {
          try {
            const response = await fetch(apiUrl('login/captcha-frame'), { credentials: 'include', cache: 'no-store' })
            if (!response.ok || !response.headers.get('content-type')?.startsWith('text/html')) throw new Error()
            const text = await response.text()
            if (text.length > 32768) throw new Error()
            if (!stopped) setHtml(text)
          } catch { if (!stopped) callbacks.current.onError() }
        })()
        timeout = setTimeout(() => { if (!stopped) callbacks.current.onError() }, Math.min(30000, Math.max(0, challenge.expiresAt - Date.now())))
        const expiry = setTimeout(() => { if (!stopped) callbacks.current.onError() }, Math.max(0, challenge.expiresAt - Date.now()))
        return () => { stopped = true; clearTimeout(expiry); clearTimeout(timeout); current.dispose(); window.removeEventListener('message', current.receive); bridge.current = null }
      }, [challenge.challengeId])
      return h('div', null,
        phase === 'ready' ? h('button', { type: 'button', className: 'mys-captcha-start', onClick: () => bridge.current?.open() }, t('smsWidgetStart'))
          : phase !== 'opened' ? h('div', { role: 'status', className: 'mys-hint' }, t(phase === 'opening' ? 'smsWidgetOpening' : 'smsWidgetLoading')) : null,
        html !== null ? h('div', { className: 'mys-captcha-viewport', 'data-active': ['opening', 'opened'].includes(phase) }, h('iframe', {
          ref: frame, title: t('smsVerification'), sandbox: 'allow-scripts', referrerPolicy: 'no-referrer', srcDoc: html,
          tabIndex: phase === 'opened' ? 0 : -1, className: 'mys-captcha-frame', onLoad: () => bridge.current?.load(), onError,
        })) : null)
    }

    function CommunityCaptcha({ t, challenge, refresh }) {
      const [phase, setPhase] = useState('widget')
      const [widgetVersion, setWidgetVersion] = useState(0)
      const lock = useRef({ busy: false, solved: false, finished: false })
      async function submit(action, result) {
        const state = lock.current
        if (state.busy || state.finished || (action === 'solve' && (state.solved || Date.now() >= challenge.expiresAt))) return
        state.busy = true
        if (action === 'solve') state.solved = true
        setPhase('submitting')
        try {
          const response = await postJson('community/captcha', { action, challengeId: challenge.challengeId, ...(action === 'solve' ? { result } : {}) })
          if (response?.ok !== true) throw new Error()
          state.finished = true
          setPhase('done')
        } catch {
          setPhase('request-failed')
        } finally {
          await refresh()
          state.busy = false
        }
      }
      if (phase === 'done') return null
      return h('section', { className: 'mys-banner', 'data-tone': 'warn', 'aria-labelledby': 'mys-community-verification' },
        h('strong', { id: 'mys-community-verification' }, t('communityVerifyTitle')),
        h('div', { role: 'status' }, t({ widget: 'communityVerifyHint', 'widget-failed': 'communityVerifyWidgetFailed', submitting: 'communityVerifySubmitting', 'request-failed': 'communityVerifyRequestFailed' }[phase])),
        phase === 'widget' ? h(CaptchaFrame, {
          key: widgetVersion, t, challenge,
          onResult: (id, result) => id === challenge.challengeId ? submit('solve', result) : undefined,
          onError: () => { if (!lock.current.busy && !lock.current.finished) setPhase('widget-failed') },
        }) : null,
        h('div', { className: 'mys-banner-actions' },
          phase === 'widget-failed' && Date.now() < challenge.expiresAt
            ? h(Button, { size: 'sm', onClick: () => { setWidgetVersion((n) => n + 1); setPhase('widget') } }, t('communityVerifyReload')) : null,
          h(Button, { size: 'sm', disabled: phase === 'submitting', onClick: () => submit('cancel') }, t('communityVerifyCancel'))))
    }

    function useMysLogin({ t, accountConfirmed, onNotice }) {
      const [session, setSession] = useState(null)
      const [sendDiagnostic, onDiagnostic] = useState(readSendDiagnostic)
      const refs = useRef({ accountConfirmed, onNotice, t }); refs.current = { accountConfirmed, onNotice, t }
      const controller = useRef(null)
      if (!controller.current) controller.current = createSmsController({
        request: (path, body) => requestJson(path, body === undefined ? undefined : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
        changed: setSession, onDiagnostic,
        confirmed: (data) => { refs.current.onNotice?.(refs.current.t(data.warning ? 'smsSuccessWarning' : 'smsSuccess')); refs.current.accountConfirmed(data.status) },
      })
      useEffect(() => () => controller.current.dispose(), [])
      useEffect(() => {
        if (!session?.flow) return undefined
        const timer = setInterval(() => { void controller.current.readState() }, 2000)
        return () => clearInterval(timer)
      }, [session?.flow?.flowId])
      return { session, sendDiagnostic, busy: session?.busy === true, controller: controller.current, startLogin: () => controller.current.open(), cancelLogin: () => controller.current.cancel() }
    }

    function SendDiagnostic({ t, value }) {
      return h('div', { className: 'mys-meta' }, h('strong', null, t('sendDiag')), h('div', null, value ? [formatTime(value.at),
        t(`diag_${value.step}`), t(`diag_${value.result}`), value.code, value.retcode !== null ? `retcode: ${value.retcode}` : null,
        value.challengeField ? `challengeField: ${value.challengeField}` : null, value.pollFailed ? t('diagPoll') : null].filter(Boolean).join(' · ') : t('sendDiagEmpty')))
    }

    function SmsDialog({ t, session, controller, theme }) {
      const [now, setNow] = useState(Date.now)
      const dialog = useRef(null)
      const close = useRef(controller.cancel); close.current = controller.cancel
      useEffect(() => {
        const previous = document.activeElement
        const root = dialog.current
        root?.querySelector('input:not(:disabled),button:not(:disabled):not([hidden])')?.focus()
        // Focus events leaving an iframe reach the parent document. A document
        // guard also covers controls that become disabled during a request;
        // aria-modal and a bubbling keydown trap alone cannot contain those.
        const containFocus = event => { if (root && !root.contains(event.target)) root.focus() }
        document.addEventListener('focusin', containFocus, true)
        const timer = setInterval(() => setNow(Date.now()), 1000)
        return () => { document.removeEventListener('focusin', containFocus, true); clearInterval(timer); previous?.focus?.() }
      }, [])
      const flow = session.flow
      const seconds = Math.max(0, Math.ceil(((flow?.resendAt ?? 0) - now) / 1000))
      const terminal = session.fatal || (flow && (['error', 'expired', 'candidate-ready'].includes(flow.status) || flow.expiresAt <= now))
      const disabled = session.busy || flow?.busy || terminal || !!session.challenge
      const codeReady = flow?.status === 'code-sent'
      const sendHint = session.sendHint || (codeReady ? 'smsCodeSent' : null)
      const sendStatus = sendHint === 'smsSendUnknown' || sendHint === 'smsSendRejected' ? sendHint
        : terminal ? (session.error ? null : 'smsExpired')
        : session.busy && sendHint !== 'smsSendPending' ? 'smsBusy' : sendHint
      useEffect(() => {
        const root = dialog.current
        if (!root) return
        const active = document.activeElement
        if (!root.contains(active) || active?.disabled) root.focus()
        if (!disabled && codeReady && document.activeElement === root) root.querySelector('input[autocomplete="one-time-code"]:not(:disabled)')?.focus()
      }, [disabled, codeReady, session.error, !!flow])
      const onSubmit = (event) => { event.preventDefault(); if (!disabled) void (codeReady ? controller.submit() : controller.send()) }
      return h('div', { className: 'mys-overlay', role: 'presentation', onClick: event => { if (event.target === event.currentTarget) controller.cancel() } },
        h('div', { className: 'mys-dialog', 'data-mys-theme': theme, ref: dialog, role: 'dialog', tabIndex: -1, 'aria-modal': true, 'aria-label': t('smsTitle'), 'aria-busy': session.busy,
          onKeyDown: event => {
            if (event.key === 'Escape') { event.preventDefault(); close.current(); return }
            if (event.key !== 'Tab') return
            const items = [...(dialog.current?.querySelectorAll('input:not(:disabled),button:not(:disabled):not([hidden]),iframe') ?? [])]
            const first = items[0], last = items.at(-1)
            if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
            else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
          } },
          h('h3', { className: 'mys-dialog-title' }, t('smsTitle')),
          h('div', { className: 'mys-hint' }, t('smsHint')),
          h('form', { onSubmit },
            h('label', { className: 'mys-field' }, t('smsPhone'), h('input', { className: 'mys-input', type: 'tel', inputMode: 'tel', autoComplete: 'tel-national', maxLength: 11,
              value: flow ? flow.phoneMasked : session.phone, disabled: !!flow || session.busy, onChange: event => controller.setPhone(event.target.value) })),
            flow ? h('label', { className: 'mys-field' }, t('smsCode'), h('input', { className: 'mys-input', type: 'text', inputMode: 'numeric', autoComplete: 'one-time-code', maxLength: 6, value: session.code,
              disabled: !codeReady || disabled, onChange: event => controller.setCode(event.target.value) })) : null,
            session.error ? h('div', { className: 'mys-banner', role: 'alert', 'data-tone': 'warn' }, t(session.error),
              session.stage ? h('div', null, `${t('smsStage')}: ${t(`smsStage_${session.stage}`)} (${session.stage})`) : null,
              session.retcode != null ? h('div', null, `${t('smsRetcode')} (retcode): ${session.retcode}`) : null) : null,
            h('div', { role: 'status', 'aria-live': 'polite', className: 'mys-hint' }, sendStatus ? t(sendStatus) : ''),
            seconds > 0 ? h('div', { className: 'mys-hint', 'aria-live': 'off' }, fill(t('smsCountdown'), { seconds })) : null,
            session.challenge ? h(CaptchaFrame, { key: session.challenge.challengeId, t, challenge: session.challenge, onResult: controller.solve, onError: controller.widgetError }) : null,
            h('div', { className: 'mys-dialog-foot' },
              h(Button, { type: 'button', variant: 'primary', disabled: !!disabled || (!codeReady && seconds > 0), onClick: () => { if (!disabled) void (codeReady ? controller.submit() : controller.send()) } }, t(codeReady ? 'smsSubmit' : 'smsSend')),
              flow ? h(Button, { type: 'button', disabled: !!disabled || seconds > 0, onClick: () => { void controller.send() } }, t('smsResend')) : null,
              h(Button, { type: 'button', onClick: controller.cancel }, t('smsCancel'))),
            // Native form submission supports Enter without giving custom Button
            // wrappers an implicit second submission path.
            h('button', { type: 'submit', hidden: true, disabled: !!disabled, tabIndex: -1, 'aria-hidden': true }))))
    }

    const BADGE_DISMISS_KEY = 'dsh.mys-checkin.dismissed-at'

    /** Frame-wide status pill for a pending verification or the last game error. */
    function OverlayBadge({ t }) {
      const [attention, setAttention] = useState(null)
      const [dismissed, setDismissed] = useState(() => {
        try {
          return window.localStorage.getItem(BADGE_DISMISS_KEY)
        } catch {
          return null
        }
      })

      useEffect(() => {
        let stopped = false
        let timer
        const tick = async () => {
          let body = null
          try { body = await requestJson('status?purpose=attention') } catch { /* Clear stale notices. */ }
          if (stopped) return
          const expiresAt = body?.communityVerificationExpiresAt
          setAttention({ lastError: body?.lastError ?? null, expiresAt })
          const remaining = expiresAt - Date.now()
          timer = setTimeout(tick, remaining > 0 ? Math.min(15000, remaining) : 15000)
        }
        timer = setTimeout(tick, 4000)
        return () => {
          stopped = true
          clearTimeout(timer)
        }
      }, [])

      if (attention?.expiresAt > Date.now()) return h('div', { className: 'mys-badge', 'data-tone': 'warn', role: 'status' },
        h('span', { className: 'mys-badge-text' }, t('communityVerifyBadge')))
      const lastError = attention?.lastError
      if (lastError == null) return null
      const at = String(lastError.at ?? '')
      if (dismissed === at) return null
      const captcha = gameCaptcha(lastError.code)
      const text = lastError.code === 'LOGIN_EXPIRED'
        ? t('badgeExpired')
        : captcha
          ? t('badgeCaptcha')
          : t('badgeRun')
      return h('div', { className: 'mys-badge', 'data-tone': captcha ? 'warn' : 'error', role: 'status', title: t('badgeOpen') },
        h('span', { className: 'mys-badge-text' }, text),
        h('button', {
          type: 'button',
          className: 'mys-badge-close',
          'aria-label': t('badgeDismiss'),
          onClick: () => {
            setDismissed(at)
            try {
              window.localStorage.setItem(BADGE_DISMISS_KEY, at)
            } catch {
              /* private mode */
            }
          },
        }, '×'))
    }

    function revealDisclosure(ref) {
      const details = ref.current
      if (!details) return
      details.open = true
      details.firstElementChild?.focus()
    }

    // Roles select the icon and destination; declaration order only controls tab order.
    const journalPages = {
      checkin: { overview: 'checkin' },
      genshin: { overview: 'gsOverview', heroes: 'gsCharacters', weapons: 'gsWeapons', gear: 'gsArtifacts', training: 'gsTraining', wishes: 'gsWishes' },
      starrail: { overview: 'srOverview', heroes: 'srCharacters', weapons: 'srCones', gear: 'srRelics', training: 'srTraining' },
      zzz: { overview: 'zzOverview', heroes: 'zzAgents', weapons: 'zzEngines', gear: 'zzDiscs', training: 'zzTraining' },
    }
    const journalGames = Object.keys(journalPages)
    const gameForPage = page => journalGames.find(game => Object.values(journalPages[game]).includes(page))
    const journalLabel = (t, game) => t(game === 'genshin' ? 'rosterTab' : `${game}Tab`)
    const gsElements = ['Pyro', 'Hydro', 'Anemo', 'Electro', 'Dendro', 'Cryo', 'Geo']
    const gsLevels = [['90', 'Lv. 90+'], ['80', 'Lv. 80–89'], ['60', 'Lv. 60–79'], ['1', 'Lv. 1–59']]
    const levelGroup = level => gsLevels.find(([min]) => level >= Number(min))?.[0]

    const navSymbols = {
      checkin: 'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16M9 15l2 2 4-4',
      refresh: 'M21 4v6h-6M3 20v-6h6M21 10A9 9 0 0 0 4 8m-1 6a9 9 0 0 0 17 2',
      clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 6v6l4 2',
      star: 'M12 2l3 6.5 7 1-5 5 1 7-6-3.5-6 3.5 1-7-5-5 7-1Z',
      down: 'M6 9l6 6 6-6', selected: 'M4 12l5 5L20 6',
      overview: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
      heroes: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21a8 8 0 0 1 16 0',
      weapons: 'M8 13 17 4l4-1-1 4-9 9M5 12l7 7m-4-3-5 5m-1-2 3 3',
      gear: 'M12 8C7 0 3 11 9 12c-8 4 1 10 3 4 3 7 11 0 3-4 7 0 3-12-3-4ZM9 6q3-8 6 0M12 11l1 1-1 1-1-1Z',
      training: 'M12 22V11Q12 4 21 4q0 9-9 9M12 17Q3 17 3 9q9 0 9 8M7 2v5M4.5 4.5h5',
      wishes: 'M10 4Q9 13 2 14q7 1 8 8 1-7 8-8-7-1-8-10ZM18 2l1 4 4 1-4 1-1 4-1-4-4-1 4-1Z',
    }
    function navIcon(name, size = 20) {
      return h('svg', { viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor', strokeWidth: 1.6,
        strokeLinejoin: 'round', strokeLinecap: 'round', 'aria-hidden': true }, h('path', { d: navSymbols[name] }))
    }
    function navIndex(key, index, count) {
      if (key === 'Home') return 0
      if (key === 'End') return count - 1
      if (key === 'ArrowUp' || key === 'ArrowLeft') return (index + count - 1) % count
      if (key === 'ArrowDown' || key === 'ArrowRight') return (index + 1) % count
      return null
    }
    function usePopupMenu() {
      const [openAt, setOpenAt] = useState(null)
      const trigger = useRef(null)
      const picker = useRef(null)
      function close() {
        setOpenAt(null)
        trigger.current?.focus()
      }
      React.useLayoutEffect(() => {
        const root = picker.current
        if (!openAt || !root) return
        root.querySelector(openAt)?.focus()
        const outside = e => { if (!root.contains(e.target)) setOpenAt(null) }
        document.addEventListener('pointerdown', outside, true)
        document.addEventListener('focusin', outside, true)
        return () => {
          document.removeEventListener('pointerdown', outside, true)
          document.removeEventListener('focusin', outside, true)
        }
      }, [openAt])
      function menuKey(e) {
        if (e.key === 'Tab') return close()
        if (e.key === 'Escape') {
          e.preventDefault(); e.stopPropagation()
          return close()
        }
        const items = Array.from(e.currentTarget.querySelectorAll('button:enabled'))
        const next = navIndex(e.key, items.indexOf(e.target), items.length)
        if (next === null) return
        e.preventDefault()
        items[next].focus()
      }
      return { openAt, setOpenAt, trigger, picker, close, menuKey }
    }
    function GamePicker({ t, current, change, locked }) {
      const { openAt, setOpenAt, trigger, picker, close, menuKey } = usePopupMenu()
      React.useLayoutEffect(() => { if (locked) setOpenAt(null) }, [locked])
      const label = journalLabel(t, current)
      const icon = id => id === 'checkin' ? navIcon('checkin', 23) : h(GameIcon, { id })
      const open = id => { if (!locked) setOpenAt(`[data-game="${id}"]`) }
      return h('div', { className: 'mys-game-picker', ref: picker },
        h('button', { type: 'button', className: 'mys-game-trigger', ref: trigger, disabled: locked, 'aria-haspopup': 'menu', 'aria-expanded': Boolean(openAt),
          'aria-label': `${t('switchGame')} · ${label}`, onClick: () => openAt ? close() : open(current),
          onKeyDown: e => {
            if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
            e.preventDefault()
            open(e.key === 'ArrowDown' ? journalGames[0] : journalGames.at(-1))
          } }, icon(current), label, navIcon('down', 16)),
        openAt && h('div', { className: 'mys-game-menu', role: 'menu', 'aria-label': t('switchGame'), onKeyDown: menuKey },
          journalGames.map(id => h('button', { type: 'button', key: id, 'data-game': id, role: 'menuitemradio', 'aria-checked': id === current,
            onClick: () => { close(); change(journalPages[id].overview) } },
          icon(id), journalLabel(t, id), id === current ? navIcon('selected', 17) : null))))
    }
    function journalNav(t, activePage, change, locked) {
      const game = gameForPage(activePage), pages = journalPages[game], label = journalLabel(t, game)
      const roles = Object.keys(pages)
      return h('nav', { className: 'mys-journal-nav', 'data-pages': roles.length, 'aria-label': t('taskPanelTitle') },
        h(GamePicker, { t, current: game, change, locked }),
        game === 'checkin' ? h('span', { className: 'mys-checkin-label' }, t('checkinManagement')) :
          h('div', { className: 'mys-gs-nav', style: { '--mys-pages': roles.length }, role: 'group', 'aria-label': label }, roles.map((role, index) => {
            const key = pages[role]
            const title = `${label} · ${t(key)}`
            return h('button', { type: 'button', key, title, 'aria-label': title, 'aria-pressed': activePage === key, onClick: () => change(key),
              onKeyDown: e => {
                const next = navIndex(e.key, index, roles.length)
                if (next === null) return
                e.preventDefault()
                e.currentTarget.parentElement.children[next].focus()
                change(pages[roles[next]])
              } }, navIcon(role), t(key))
          })))
    }

    function gameSelect(label, value, options, update) {
      return h('select', { className: 'mys-input', 'aria-label': label, value, onChange: e => update(e.target.value) },
        options.map(([id, name]) => h('option', { key: id, value: id }, name)))
    }

    function portraitFrame(hero, theme, caption, badge) {
      // Preserve even failed image nodes when switching between framed and flat layouts.
      const frame = theme === 'furina' ? 'mys-arch' : theme === 'breeze' ? 'mys-plate' : 'mys-portrait-flat'
      return h(React.Fragment, null, h('span', { className: frame }, gameIcon(hero), badge),
        theme === 'starlight' ? h('span', { className: 'mys-portrait-caption' }, caption) : caption)
    }

    function characterCard(t, hero, theme, open, preview = false) {
      const miniature = preview && theme === 'furina'
      const stat = (key, n) => n == null ? null : fill(t(key), { n })
      const element = hero.element && h('span', { className: 'mys-tag' }, t(`roster${hero.element}`))
      const stats = [hero.level != null && `Lv. ${hero.level}`, stat('rosterStars', hero.rarity),
        stat('rosterCons', hero.constellation), stat('rosterFriend', hero.friendship)]
      const line = parts => parts.filter(Boolean).join(' · ')
      const caption = h('span', { className: 'mys-character-info' }, h('strong', null, hero.name, theme !== 'breeze' && !miniature && element),
        miniature ? h('span', null, line([stats[0], stats[2]])) : theme === 'compact' ? h('span', { className: 'mys-inline-stats' }, line(stats)) :
          h(React.Fragment, null, h('span', null, line(stats.slice(0, 2))), h('span', null, line(stats.slice(2)))))
      return h('button', { key: hero.id, type: 'button', className: 'mys-character', 'data-stars': hero.rarity,
        'data-element': hero.element, onClick: () => open(hero.id) }, portraitFrame(hero, theme, caption, (theme === 'breeze' || miniature) && element))
    }

    const detailAction = snapshot => snapshot.more ? 'gsContinue' : 'gsUpdateDetails'

    function updateControls(t, menu, snapshot, disabled, busy, sync, loadDetails, stopSync) {
      if (busy === 'sync' || busy === 'details' || busy === 'renew') return h(Button, { onClick: stopSync }, t('gsStop'))
      if (!snapshot) return h(Button, { variant: 'primary', onClick: sync, disabled }, t('rosterSync'))
      const { openAt, setOpenAt, trigger, picker, close, menuKey } = menu
      const open = last => setOpenAt(last ? '[role=menuitem]:last-child' : '[role=menuitem]:first-child')
      const action = (key, run) => h(Button, { role: 'menuitem', disabled, onClick: () => { close(); return run() } }, t(key))
      return h('div', { className: 'mys-update', ref: picker },
        h('button', { type: 'button', className: 'mys-update-trigger', ref: trigger, disabled, 'aria-label': t('gsUpdates'),
          'aria-haspopup': 'menu', 'aria-expanded': Boolean(openAt), onClick: () => openAt ? close() : open(false),
          onKeyDown: e => {
            if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
            e.preventDefault(); open(e.key === 'ArrowUp')
          } }, navIcon('refresh', 16), t('gsUpdates'), navIcon('down', 15)),
        openAt && h('div', { className: 'mys-update-menu', role: 'menu', 'aria-label': t('gsUpdates'), onKeyDown: menuKey },
          action('gsUpdate', sync), action(detailAction(snapshot), loadDetails)))
    }

    function profileStats(t, { characters, details, pending }, drill) {
      const known = characters.map(c => (details ?? pending)?.get(c.id)).filter(Boolean)
      const missing = known.filter(d => !d.weapon || !d.artifacts).length
      const weapons = known.filter(d => d.weapon).length
      const artifacts = known.filter(d => d.artifacts).map(d => d.artifacts.length)
      const count = (icon, key, value, onClick) => h(onClick ? 'button' : 'div', onClick ? {
        type: 'button', 'aria-label': `${t(key)} · ${value}`, onClick } : null,
      h('span', null, navIcon(icon, 16), t(key)), h('strong', null, value ?? '—'))
      return h(React.Fragment, null,
        h('div', { className: 'mys-profile-stats' }, count('heroes', 'gsOwned', characters.length, () => drill({})),
          count('weapons', 'gsKnownWeapons', weapons || null),
          count('gear', 'gsKnownArtifacts', artifacts.length ? artifacts.reduce((a, b) => a + b, 0) : null)),
        missing > 0 && h('span', null, fill(t('gsUnreported'), { n: missing })))
    }

    function profileRecord(t, snapshot, hint) {
      const { syncedAt, detailTime, details, pending, characters, previous } = snapshot
      const source = snapshot.unsaved ? 'gsNotSaved' : snapshot.rosterId ? 'gsCurrent' : 'gsLocal'
      const clock = formatTime(syncedAt).match(/\d{1,2}:\d{2}/)?.[0] ?? '—'
      return h('details', { className: 'mys-profile-record' },
        h('summary', null, h('span', null, t(source)),
          characters.length > 0 && h('span', null, previous ? t('gsPrevious') + ' · ' : '', fill(t('gsProgress'), { n: details?.size ?? 0, total: characters.length })),
          h('span', null, navIcon('clock', 13), fill(t('rosterTime'), { at: clock }), navIcon('down', 13))),
        h('div', null, fill(t('rosterTime'), { at: formatTime(syncedAt) }), detailTime ? ` · ${fill(t('gsDetailsTime'), { at: formatTime(detailTime) })}` : null),
        characters.length > 0 && (!snapshot.cursor || snapshot.more || !(details ?? pending)?.size) && h('div', null, hint),
        (details ?? pending)?.size > 0 && h('div', null, t('gsGearHint')))
    }

    function gameOverview(t, { characters }, drill, theme, openTraining) {
      const total = characters.length
      const elements = gsElements.map(element => ({ element, n: characters.filter(c => c.element === element).length }))
        .sort((a, b) => b.n - a.n)
      const circumference = 2 * Math.PI * 17
      let offset = 0
      // Share the full roster denominator with the bars. Unreported elements leave a neutral arc.
      const ring = h('div', { className: 'mys-ring' },
        h('svg', { viewBox: '-20 -20 40 40', 'aria-hidden': true, fill: 'none', strokeWidth: 5 },
          h('circle', { r: 17, stroke: 'var(--mys-line)' }),
          elements.filter(e => e.n).map(({ element, n }) => {
            const span = circumference * n / total
            const start = offset
            offset += span
            return h('circle', { key: element, 'data-element': element, r: 17, stroke: 'var(--tone)',
              strokeDasharray: `${span - Math.min(.45, span * .1)} ${circumference}`, strokeDashoffset: -start, transform: 'rotate(-90)' })
          })), h('strong', null, total), h('small', null, t('gsTotal')))
      const unknown = key => {
        const n = characters.filter(c => c[key] == null).length
        return n ? h('span', { className: 'mys-card-desc' }, fill(t('gsUnreported'), { n })) : null
      }
      const tile = (title, filters, count) => h('button', { key: title, 'data-element': filters.element, type: 'button',
        'aria-label': `${title} · ${count}`, onClick: () => drill(filters) },
      filters.element ? fill(t('gsElementName'), { name: title }) : title,
      filters.level && h('span', { className: 'mys-gs-bar' }, h('i', { style: { width: `${count / total * 100}%` } })), h('strong', null, count))
      const heading = (title, action) => h('div', { className: 'mys-plan-head' }, h('h2', null, t(title)), action)
      const link = (label, onClick) => h('button', { className: 'mys-profile-link', type: 'button', onClick }, t(label))
      return h(React.Fragment, null,
        h('section', { className: 'mys-profile-panel mys-preview' },
          heading('gsPreview', link('gsShowAll', () => drill({}))),
          h('div', { className: 'mys-roster-preview' }, characters.slice(0, 6).map(c => characterCard(t, c, theme, id => drill({}, id), true))),
          h('div', { className: 'mys-rarities' },
            [5, 4].map(n => tile(t(n === 5 ? 'gsFive' : 'gsFour'), { rarity: String(n) }, characters.filter(c => c.rarity === n).length)), unknown('rarity'))),
        h('div', { className: 'mys-charts' },
          h('section', { className: 'mys-profile-panel' }, heading('gsElements',
            h('span', { className: 'mys-tag' }, fill(t('gsElementCount'), { n: elements.filter(e => e.n).length }))),
          h('div', { className: 'mys-elements' }, ring, h('div', { className: 'mys-legend' },
            elements.map(({ element, n }) => tile(t(`roster${element}`), { element }, n)))), unknown('element')),
          h('section', { className: 'mys-profile-panel' }, heading('gsLevels', link('gsTrainLink', openTraining)),
            h('div', { className: 'mys-levels' }, gsLevels.map(([level, title]) => tile(title, { level }, characters.filter(c => levelGroup(c.level) === level).length))), unknown('level'))))
    }

    const weaponTypes = [1, 10, 11, 12, 13]
    const positions = [1, 2, 3, 4, 5]
    const statLabel = stat => stat && `${stat.name} ${stat.value}${stat.unverified ? ' ?' : ''}`
    const mainLabel = item => item.main && item.main.name + (item.main.value.endsWith('%') ? ' %' : '')

    // Keep play styles separate from characters. A candidate always uses the target's weights.
    const artifactModes = {
      burst: { cr: 100, cd: 100, er: 90, atk: 75 },
      attack: { cr: 100, cd: 100, atk: 80, er: 40 },
      vitality: { cr: 100, cd: 100, hp: 80, er: 40 },
      defense: { cr: 100, cd: 100, def: 80, er: 40 },
      mastery: { cr: 100, cd: 100, em: 100, er: 40 },
      bloom: { em: 100 }, support: { em: 100, er: 40 }, shield: { hp: 100 },
    }
    const artifactGrades = [['SSS', 45], ['SS', 40], ['S', 35], ['A', 28], ['B', 21]]
    // miao-plugin aeeb694f (MIT): hp, atk, def, cr, cd, em, elemental, physical, er, heal.
    // The ordered style IDs are local; the first is the default. See docs/artifact-presets.md.
    const weightRows = [
      ['10000002', '神里绫华', [0, 85, 0, 100, 100, 0, 100, 0, 55, 0], 'attack burst'],
      ['10000003', '琴', [0, 100, 0, 0, 0, 0, 0, 0, 100, 100], 'healAtk burst'],
      ['10000006', '丽莎', [0, 75, 0, 0, 0, 0, 0, 0, 100, 0], 'energy aggravate'],
      ['10000014', '芭芭拉', [100, 0, 0, 0, 0, 0, 0, 0, 55, 100], 'heal bloomCore'],
      ['10000015', '凯亚', [0, 75, 0, 0, 0, 0, 0, 0, 100, 0], 'energy burst'],
      ['10000016', '迪卢克', [0, 75, 0, 100, 100, 75, 100, 0, 0, 0], 'attack amplify'],
      ['10000020', '雷泽', [0, 75, 0, 100, 100, 0, 100, 100, 0, 0], 'physical aggravate'],
      ['10000021', '安柏', [0, 75, 0, 100, 100, 75, 100, 0, 0, 0], 'attack amplify'],
      ['10000022', '温迪', [0, 100, 0, 100, 100, 0, 100, 0, 45, 0], 'attack support'],
      ['10000023', '香菱', [0, 75, 0, 100, 100, 75, 100, 0, 100, 0], 'burst amplify'],
      ['10000024', '北斗', [75, 0, 0, 0, 0, 0, 0, 0, 100, 0], 'shield burst'],
      ['10000025', '行秋', [0, 75, 0, 100, 100, 0, 100, 0, 100, 0], 'burst energy'],
      ['10000026', '魈', [0, 75, 0, 100, 100, 0, 100, 0, 55, 0], 'attack burst'],
      ['10000027', '凝光', [0, 75, 0, 100, 100, 0, 100, 0, 30, 0], 'attack burst'],
      ['10000029', '可莉', [0, 75, 0, 100, 100, 75, 100, 0, 30, 0], 'attack amplify'],
      ['10000030', '钟离', [100, 0, 0, 0, 0, 0, 0, 0, 55, 0], 'shield burst'],
      ['10000031', '菲谢尔', [0, 75, 0, 100, 100, 75, 100, 0, 50, 0], 'attack aggravate'],
      ['10000032', '班尼特', [100, 0, 0, 0, 0, 0, 0, 0, 100, 100], 'heal burst'],
      ['10000033', '达达利亚', [0, 75, 0, 100, 100, 75, 100, 0, 30, 0], 'attack amplify'],
      ['10000034', '诺艾尔', [0, 0, 100, 0, 0, 0, 0, 0, 0, 99], 'healDef defense'],
      ['10000035', '七七', [0, 100, 0, 0, 0, 0, 0, 0, 75, 100], 'healAtk burst'],
      ['10000036', '重云', [0, 75, 0, 100, 100, 75, 100, 0, 55, 0], 'burst amplify'],
      ['10000037', '甘雨', [0, 75, 0, 100, 100, 75, 100, 0, 0, 0], 'attack amplify'],
      ['10000038', '阿贝多', [0, 0, 75, 100, 100, 0, 100, 0, 0, 0], 'defense skill'],
      ['10000039', '迪奥娜', [100, 0, 0, 0, 0, 0, 0, 0, 100, 100], 'heal shield'],
      ['10000041', '莫娜', [0, 75, 0, 100, 100, 75, 100, 0, 75, 0], 'burst amplify'],
      ['10000042', '刻晴', [0, 75, 0, 100, 100, 0, 100, 0, 0, 0], 'attack aggravate'],
      ['10000043', '砂糖', [0, 0, 0, 0, 0, 100, 0, 0, 100, 0], 'support attack'],
      ['10000044', '辛焱', [0, 75, 75, 100, 100, 0, 100, 100, 0, 0], 'physical guardDef'],
      ['10000045', '罗莎莉亚', [0, 75, 0, 100, 0, 0, 0, 0, 100, 0], 'critSupport burst'],
      ['10000046', '胡桃', [80, 50, 0, 100, 100, 75, 100, 0, 0, 0], 'vitality hpVape'],
      ['10000047', '枫原万叶', [0, 0, 0, 0, 0, 100, 0, 0, 75, 0], 'support attack'],
      ['10000048', '烟绯', [0, 75, 0, 100, 100, 75, 100, 0, 30, 0], 'attack amplify'],
      ['10000049', '宵宫', [0, 75, 0, 100, 100, 75, 100, 0, 0, 0], 'attack amplify'],
      ['10000050', '托马', [100, 0, 0, 0, 0, 0, 0, 0, 100, 0], 'shield burgeon'],
      ['10000051', '优菈', [0, 75, 0, 100, 100, 0, 40, 100, 55, 0], 'physical cryo'],
      ['10000052', '雷电将军', [0, 75, 0, 100, 100, 0, 75, 0, 90, 0], 'burst bloom aggravate'],
      ['10000053', '早柚', [0, 100, 0, 0, 0, 0, 0, 0, 100, 100], 'healAtk support'],
      ['10000054', '珊瑚宫心海', [100, 0, 0, 0, 0, 75, 100, 0, 55, 100], 'heal bloomCore'],
      ['10000055', '五郎', [0, 0, 75, 0, 0, 0, 0, 0, 100, 0], 'buffDef defense'],
      ['10000056', '九条裟罗', [0, 75, 0, 100, 100, 0, 100, 0, 100, 0], 'burst energy'],
      ['10000057', '荒泷一斗', [0, 50, 100, 100, 100, 0, 100, 0, 30, 0], 'defense defBurst'],
      ['10000058', '八重神子', [0, 75, 0, 100, 100, 75, 75, 0, 55, 0], 'attack aggravate'],
      ['10000059', '鹿野院平藏', [0, 75, 0, 100, 100, 30, 100, 0, 30, 0], 'attack support'],
      ['10000060', '夜兰', [80, 0, 0, 100, 100, 0, 100, 0, 100, 0], 'vitality hpBurst'],
      ['10000061', '绮良良', [100, 0, 0, 0, 0, 0, 0, 0, 75, 0], 'shield spread'],
      ['10000062', '埃洛伊', [0, 75, 0, 100, 100, 0, 100, 0, 0, 0], 'attack burst'],
      ['10000063', '申鹤', [0, 100, 0, 0, 0, 0, 0, 0, 100, 0], 'buffAtk burst'],
      ['10000064', '云堇', [0, 0, 100, 0, 0, 0, 0, 0, 80, 0], 'buffDef defense'],
      ['10000065', '久岐忍', [100, 0, 0, 0, 0, 100, 0, 0, 55, 100], 'bloom heal'],
      ['10000066', '神里绫人', [50, 75, 0, 100, 100, 0, 100, 0, 30, 0], 'attack burst'],
      ['10000067', '柯莱', [0, 0, 0, 0, 0, 0, 0, 0, 100, 0], 'energy burst'],
      ['10000068', '多莉', [100, 0, 0, 0, 0, 0, 0, 0, 100, 100], 'heal bloom'],
      ['10000069', '提纳里', [0, 75, 0, 100, 100, 90, 100, 0, 30, 0], 'spread mastery'],
      ['10000070', '妮露', [100, 0, 0, 0, 0, 80, 0, 0, 30, 0], 'hpBuff bloomCore'],
      ['10000071', '赛诺', [0, 75, 0, 100, 100, 75, 100, 0, 55, 0], 'aggravate attack'],
      ['10000072', '坎蒂丝', [100, 0, 0, 0, 0, 0, 0, 0, 100, 0], 'hpBuff hpBurst'],
      ['10000073', '纳西妲', [0, 55, 0, 100, 100, 100, 100, 0, 55, 0], 'mastery emBuff'],
      ['10000074', '莱依拉', [100, 0, 0, 0, 0, 0, 0, 0, 75, 0], 'shield burst'],
      ['10000075', '流浪者', [0, 80, 0, 100, 100, 0, 100, 0, 35, 0], 'attack burst'],
      ['10000076', '珐露珊', [0, 75, 0, 100, 100, 0, 100, 0, 100, 0], 'burst energy'],
      ['10000077', '瑶瑶', [100, 0, 0, 0, 0, 75, 0, 0, 100, 100], 'heal bloomCore'],
      ['10000078', '艾尔海森', [0, 55, 0, 100, 100, 100, 100, 0, 35, 0], 'spread mastery'],
      ['10000079', '迪希雅', [75, 75, 0, 100, 100, 100, 100, 0, 55, 0], 'burgeon burst'],
      ['10000080', '米卡', [100, 0, 0, 0, 0, 0, 0, 0, 100, 100], 'heal hpBuff'],
      ['10000081', '卡维', [0, 75, 0, 100, 100, 75, 100, 0, 75, 0], 'spread bloomCore'],
      ['10000082', '白术', [100, 0, 0, 0, 0, 50, 0, 0, 100, 100], 'heal bloomCore'],
      ['10000083', '琳妮特', [0, 75, 0, 0, 0, 0, 0, 0, 100, 0], 'energy burst'],
      ['10000084', '林尼', [0, 75, 0, 100, 100, 0, 100, 0, 30, 0], 'attack burst'],
      ['10000085', '菲米尼', [0, 75, 0, 100, 100, 0, 100, 100, 55, 0], 'physical cryo'],
      ['10000086', '莱欧斯利', [0, 75, 0, 100, 100, 75, 100, 0, 45, 0], 'attack amplify'],
      ['10000087', '那维莱特', [100, 0, 0, 100, 100, 0, 100, 0, 55, 0], 'vitality hpCrit'],
      ['10000088', '夏洛蒂', [0, 100, 0, 0, 0, 0, 0, 0, 100, 100], 'healAtk burst'],
      ['10000089', '芙宁娜', [100, 0, 0, 100, 100, 0, 95, 0, 100, 95], 'vitality heal'],
      ['10000090', '夏沃蕾', [100, 0, 0, 0, 0, 0, 0, 0, 55, 55], 'heal burst'],
      ['10000091', '娜维娅', [0, 75, 0, 100, 100, 0, 100, 0, 55, 0], 'attack burst'],
      ['10000092', '嘉明', [0, 75, 0, 100, 100, 75, 100, 0, 55, 0], 'attack amplify'],
      ['10000093', '闲云', [0, 100, 0, 0, 0, 0, 0, 0, 100, 75], 'healAtk attack'],
      ['10000094', '千织', [0, 50, 75, 100, 100, 0, 100, 0, 55, 0], 'defense skill'],
      ['10000095', '希格雯', [100, 0, 0, 100, 100, 0, 95, 0, 30, 100], 'vitality heal'],
      ['10000096', '阿蕾奇诺', [0, 75, 0, 100, 100, 75, 100, 0, 30, 0], 'attack amplify'],
      ['10000097', '赛索斯', [0, 30, 0, 100, 100, 100, 100, 0, 55, 0], 'aggravate attack'],
      ['10000098', '克洛琳德', [0, 100, 0, 100, 100, 30, 100, 0, 35, 0], 'attack aggravate'],
      ['10000099', '艾梅莉埃', [0, 100, 0, 100, 100, 30, 100, 0, 55, 0], 'attack burst'],
      ['10000100', '卡齐娜', [0, 0, 75, 100, 100, 0, 100, 0, 75, 0], 'defense skill'],
      ['10000101', '基尼奇', [0, 85, 0, 100, 100, 0, 100, 0, 50, 0], 'attack burst'],
      ['10000102', '玛拉妮', [100, 0, 0, 100, 100, 100, 100, 0, 45, 0], 'vitality hpVape'],
      ['10000103', '希诺宁', [0, 0, 100, 0, 0, 0, 0, 0, 100, 100], 'healDef defense'],
      ['10000104', '恰斯卡', [0, 85, 0, 100, 100, 30, 85, 0, 40, 0], 'attack burst'],
      ['10000105', '欧洛伦', [0, 75, 0, 100, 100, 50, 100, 0, 75, 0], 'attack aggravate'],
      ['10000106', '玛薇卡', [0, 75, 0, 100, 100, 85, 100, 0, 0, 0], 'attack amplify'],
      ['10000107', '茜特菈莉', [0, 50, 0, 50, 50, 100, 80, 0, 100, 0], 'emShield amplify'],
      ['10000108', '蓝砚', [0, 100, 0, 0, 0, 30, 0, 0, 75, 0], 'guardAtk support'],
      ['10000109', '梦见月瑞希', [0, 0, 0, 0, 0, 100, 0, 0, 75, 95], 'support healEm'],
      ['10000110', '伊安珊', [0, 100, 0, 0, 0, 0, 0, 0, 100, 0], 'buffAtk burst'],
      ['10000111', '瓦雷莎', [0, 90, 0, 100, 100, 0, 100, 0, 40, 0], 'attack burst'],
      ['10000112', '爱可菲', [0, 100, 0, 100, 100, 0, 99, 0, 75, 95], 'healAtk burst'],
      ['10000113', '伊法', [0, 75, 0, 0, 0, 100, 0, 0, 35, 100], 'support healEm'],
      ['10000114', '丝柯克', [0, 100, 0, 100, 100, 0, 100, 0, 0, 0], 'attack normal'],
      ['10000115', '塔利雅', [100, 0, 0, 0, 0, 0, 0, 0, 100, 0], 'shield burst'],
      ['10000116', '伊涅芙', [0, 75, 0, 100, 100, 75, 0, 0, 40, 0], 'lunarCharge guardAtk'],
      ['10000119', '菈乌玛', [0, 0, 0, 0, 0, 100, 0, 0, 100, 0], 'lunarSupport lunarBloom'],
      ['10000120', '菲林斯', [0, 100, 0, 100, 100, 50, 0, 0, 50, 0], 'lunarCharge chargeCycle'],
      ['10000121', '爱诺', [0, 0, 0, 0, 0, 100, 0, 0, 100, 0], 'emBuff energy'],
      ['10000122', '奈芙尔', [0, 0, 0, 100, 100, 100, 0, 0, 20, 0], 'lunarBloom emCycle'],
      ['10000123', '杜林', [0, 75, 0, 100, 100, 75, 100, 0, 20, 0], 'attack amplify'],
      ['10000124', '雅珂达', [0, 100, 0, 0, 0, 0, 0, 0, 100, 100], 'healAtk burst'],
      ['10000125', '哥伦比娅', [100, 0, 0, 100, 100, 75, 0, 0, 100, 0], 'lunarHp hpBuff'],
      ['10000126', '兹白', [0, 0, 100, 100, 100, 60, 0, 0, 40, 0], 'lunarCrystal defCycle'],
      ['10000127', '叶洛亚', [0, 0, 0, 0, 0, 100, 0, 0, 100, 0], 'emBuff energy'],
      ['10000128', '法尔伽', [0, 100, 0, 100, 100, 0, 99, 0, 20, 0], 'attack burst'],
      ['10000129', '洛恩', [0, 100, 0, 100, 100, 0, 100, 0, 30, 0], 'attack burst'],
      ['10000130', '莉奈娅', [0, 0, 100, 100, 100, 50, 0, 0, 50, 99], 'lunarCrystal healDef'],
      ['10000131', '尼可', [0, 100, 0, 0, 0, 0, 0, 0, 0, 0], 'buffAtk burst'],
      ['10000132', '布伦妮', [0, 100, 0, 0, 0, 0, 0, 0, 100, 0], 'energy burst'],
      ['10000133', '桑多涅', [0, 85, 0, 100, 100, 60, 0, 0, 50, 0], 'stellarIce starMaster'],
      ['10000136', '米提亚', [0, 0, 0, 100, 100, 100, 0, 0, 50, 0], 'starMaster stellarIce'],
      ['10000137', '瓦列里', [0, 100, 0, 0, 0, 0, 0, 0, 100, 0], 'guardAtk stellarIce'],
      ['10000140', '沃雅妮莎', [100, 0, 0, 0, 0, 0, 0, 0, 0, 75], 'heal hpBuff'],
      ['10000143', '薇斯纳', [0, 100, 0, 100, 100, 100, 0, 0, 50, 0], 'stellarWind starMasterWind'],
      ['10000147', '达妮卡', [0, 100, 0, 0, 0, 0, 0, 0, 100, 0], 'guardAtk stellarIce'],
      ['10000148', '阿罗夏', [0, 100, 0, 0, 0, 0, 0, 0, 100, 99], 'healAtk burst'],
      ['10000149', '安娜丝塔夏', [0, 100, 0, 100, 100, 100, 0, 0, 45, 0], 'stellarIce starMaster'],
      ['10000150', '奥黛塔', [0, 100, 0, 100, 100, 75, 0, 0, 20, 0], 'stellarWind stellarIce'],
      ['20000000', '旅行者', [0, 75, 0, 100, 100, 0, 100, 0, 55, 0], 'elemental'],
    ]
    const byAvatar = new Map(weightRows.map(row => [row[0], row]))
    const traveler = { Pyro: 'attack amplify', Hydro: 'attack burst', Anemo: 'support attack', Electro: 'energy aggravate',
      Geo: 'burst attack', Dendro: 'energy spread', Cryo: 'cryo burst' }
    const manekin = { ...traveler, Electro: 'attack aggravate', Dendro: 'spread burst' }
    const segments = { '10000133:stellarIce': 'sandrone', '10000122:lunarBloom': 'nefer', '10000120:lunarCharge': 'flins',
      '10000126:lunarCrystal': 'zibai', '10000150:stellarWind': 'odetteWind', '10000150:stellarIce': 'odetteIce' }

    // Keep bilingual rules together. Keys are registered in the same dictionaries as the panel.
    function artifactText(key, cn, english) {
      zh[key] = cn
      en[key] = english
      return key
    }
    const mainPlans = {
      atk: ['攻击 / 对应元素 / 双暴', 'ATK / Element / CRIT'], burst: ['充能或攻击 / 对应元素 / 双暴', 'ER or ATK / Element / CRIT'],
      hp: ['生命 / 生命 / 生命', 'HP / HP / HP'], heal: ['生命或充能 / 生命 / 治疗', 'HP or ER / HP / Healing'],
      healAtk: ['攻击或充能 / 攻击 / 治疗', 'ATK or ER / ATK / Healing'], healDef: ['防御或充能 / 防御 / 治疗', 'DEF or ER / DEF / Healing'],
      hpDmg: ['生命 / 对应元素 / 双暴', 'HP / Element / CRIT'], hpBurst: ['充能或生命 / 生命 / 双暴', 'ER or HP / HP / CRIT'],
      def: ['防御 / 对应元素 / 双暴', 'DEF / Element / CRIT'], defBuff: ['防御或充能 / 防御 / 防御', 'DEF or ER / DEF / DEF'],
      em: ['精通 / 精通 / 精通', 'EM / EM / EM'], emEr: ['充能或精通 / 精通 / 精通', 'ER or EM / EM / EM'],
      emDmg: ['精通 / 对应元素 / 双暴', 'EM / Element / CRIT'], emCrit: ['精通 / 精通 / 双暴', 'EM / EM / CRIT'],
      emHeal: ['精通 / 精通 / 治疗', 'EM / EM / Healing'], er: ['充能 / 对应元素 / 暴击率', 'ER / Element / CRIT Rate'],
      atkBuff: ['攻击或充能 / 攻击 / 攻击', 'ATK or ER / ATK / ATK'], phys: ['攻击 / 物伤 / 双暴', 'ATK / Physical / CRIT'],
      star: ['攻击 / 攻击或精通 / 双暴', 'ATK / ATK or EM / CRIT'], crystal: ['防御 / 防御或精通 / 双暴', 'DEF / DEF or EM / CRIT'],
      defEr: ['充能 / 防御 / 双暴', 'ER / DEF / CRIT'], atkEr: ['充能 / 攻击 / 双暴', 'ER / ATK / CRIT'],
      emCycle: ['充能 / 精通 / 双暴', 'ER / EM / CRIT'], hpVape: ['精通 / 对应元素 / 双暴', 'EM / Element / CRIT'],
    }
    const setPlans = {
      atk: ['角斗士的终幕礼', 'Gladiator’s Finale', '两件提高攻击', '2pc: ATK'],
      normal: ['角斗士的终幕礼', 'Gladiator’s Finale', '四件，近战武器普攻', '4pc: sword, claymore or polearm Normal Attacks'],
      er: ['绝缘之旗印', 'Emblem of Severed Fate', '两件补充能', '2pc: ER'],
      burst: ['绝缘之旗印', 'Emblem of Severed Fate', '四件，根据充能提高爆发伤害', '4pc: ER boosts Burst damage'],
      noblesse: ['昔日宗室之仪', 'Noblesse Oblige', '四件，施放爆发后增攻，不叠加', '4pc: team ATK after Burst; does not stack'],
      heal: ['海染砗磲', 'Ocean-Hued Clam', '两件增加治疗加成', '2pc: Healing Bonus'],
      hp: ['千岩牢固', 'Tenacity of the Millelith', '两件提高生命', '2pc: HP'],
      def: ['华馆梦醒形骸记', 'Husk of Opulent Dreams', '两件提高防御', '2pc: DEF'],
      em: ['流浪大地的乐团', 'Wanderer’s Troupe', '两件提高精通', '2pc: EM'],
      bloom: ['乐园遗落之花', 'Flower of Paradise Lost', '四件，佩戴者触发绽放、超绽放或烈绽放', '4pc: wearer triggers Bloom, Hyperbloom or Burgeon'],
      swirl: ['翠绿之影', 'Viridescent Venerer', '四件，前台扩散对应元素减抗', '4pc: Swirl on field to shred the swirled element’s RES'],
      dendro: ['深林的记忆', 'Deepwood Memories', '四件，战技或爆发命中降低草抗', '4pc: Skill or Burst hits shred Dendro RES'],
      phys: ['苍白之火', 'Pale Flame', '两件提高物伤', '2pc: Physical DMG'],
      skill: ['黄金剧团', 'Golden Troupe', '四件，后台战技额外增伤', '4pc: extra off-field Skill DMG'],
      cryo: ['冰风迷途的勇士', 'Blizzard Strayer', '两件提高冰伤', '2pc: Cryo DMG'],
    }
    for (const [id, values] of Object.entries(mainPlans)) artifactText(`main_${id}`, ...values)
    for (const [id, [cn, english, why, when]] of Object.entries(setPlans)) {
      artifactText(`set_${id}`, cn, english)
      artifactText(`when_${id}`, why, when)
    }
    const critBuild = weights => ({ cr: 100, cd: 100, ...weights })
    const builds = {}
    function build(id, cn, english, reasonZh, reasonEn, mains, set, weights, mainBonus) {
      builds[id] = { id, label: artifactText(`style_${id}`, cn, english), reason: artifactText(`reason_${id}`, reasonZh, reasonEn),
        mains: `main_${mains}`, set: `set_${set}`, condition: `when_${set}`, weights, mainBonus }
    }
    build('attack', '攻击输出', 'ATK DPS', '以攻击倍率直伤为主', 'Direct ATK scaling', 'atk', 'atk', artifactModes.attack)
    build('burst', '爆发输出', 'Burst DPS', '兼顾爆发与循环', 'Burst damage and uptime', 'burst', 'burst', artifactModes.burst)
    build('normal', '普攻输出', 'Normal Attacks', '以前台普攻为主', 'On-field Normal Attacks', 'atk', 'normal', critBuild({ atk: 100 }))
    build('amplify', '蒸发 / 融化', 'Vaporize / Melt', '自己触发增幅反应', 'Trigger amplifying reactions', 'emDmg', 'em', critBuild({ atk: 80, em: 85, er: 30 }))
    build('physical', '物理输出', 'Physical DPS', '物理直伤为主', 'Prioritize physical hits', 'phys', 'phys', artifactModes.attack)
    build('cryo', '冰伤输出', 'Cryo DPS', '优先冰元素直伤', 'Direct Cryo hits', 'atk', 'cryo', artifactModes.attack)
    build('energy', '充能辅助', 'Burst uptime', '优先循环与后台功能', 'Prioritize utility and uptime', 'er', 'noblesse', { er: 100, cr: 55, atk: 35 })
    build('critSupport', '暴击辅助', 'CRIT support', '兼顾暴击分享与循环', 'CRIT sharing and uptime', 'er', 'noblesse', { cr: 100, er: 90 })
    build('buffAtk', '攻击辅助', 'ATK support', '优先攻击与技能覆盖', 'ATK scaling and uptime', 'atkBuff', 'atk', { atk: 100, er: 75 })
    build('buffDef', '防御辅助', 'DEF support', '防御与辅助循环', 'DEF and support uptime', 'defBuff', 'er', { def: 100, er: 90 })
    build('hpBuff', '生命辅助', 'HP support', '提高生命相关效果', 'HP-based utility', 'hp', 'hp', { hp: 100, er: 60 }, 'hp')
    build('guardDef', '防御护盾', 'DEF shield', '按防御提高护盾', 'DEF-based shielding', 'defBuff', 'def', { def: 100, er: 65 })
    build('guardAtk', '攻击护盾', 'ATK shield', '按攻击提高护盾', 'ATK-based shielding', 'atkBuff', 'atk', { atk: 100, er: 60 })
    build('shield', '护盾辅助', 'HP shield', '提高生命护盾', 'HP-based shielding', 'hp', 'hp', { hp: 100, er: 55 }, 'hp')
    build('emShield', '精通护盾', 'EM shield', '按精通提高护盾', 'EM-based shielding', 'emEr', 'em', artifactModes.support)
    build('heal', '治疗辅助', 'Healing', '生命治疗与续航', 'HP-based healing', 'heal', 'heal', { hp: 100, er: 65, em: 30 })
    build('healAtk', '攻击治疗', 'ATK healing', '按攻击提高治疗', 'ATK-based healing', 'healAtk', 'heal', { atk: 100, er: 85 })
    build('healDef', '防御治疗', 'DEF healing', '按防御提高治疗', 'DEF-based healing', 'healDef', 'heal', { def: 100, er: 80 })
    build('healEm', '精通治疗', 'EM healing', '按精通提高治疗', 'EM-based healing', 'emHeal', 'heal', { em: 100, er: 70 })
    build('support', '精通辅助', 'Swirl support', '扩散与减抗', 'Swirl and RES shred', 'em', 'swirl', artifactModes.support)
    build('emBuff', '精通增益', 'EM support', '优先精通相关增益', 'Prioritize EM utility', 'emEr', 'em', { em: 100, er: 85 })
    build('bloom', '超绽放', 'Hyperbloom', '雷触发草原核', 'Trigger cores with Electro', 'em', 'bloom', artifactModes.bloom, 'em')
    build('burgeon', '烈绽放', 'Burgeon', '火触发草原核', 'Trigger cores with Pyro', 'emEr', 'bloom', { em: 100, er: 65 }, 'em')
    build('bloomCore', '绽放触发', 'Bloom trigger', '自身产核时堆精通', 'EM when creating cores', 'em', 'bloom', { em: 100, er: 45 }, 'em')
    build('aggravate', '超激化', 'Aggravate', '雷击命中激化目标', 'Electro on Quickened enemies', 'emDmg', 'em', critBuild({ atk: 65, em: 100, er: 45 }))
    build('spread', '蔓激化', 'Spread', '草伤命中激化目标', 'Dendro on Quickened enemies', 'emDmg', 'dendro', critBuild({ atk: 55, em: 90, er: 40 }))
    build('mastery', '精通输出', 'EM DPS', '优先精通与双暴', 'EM and CRIT damage', 'emDmg', 'em', artifactModes.mastery)
    build('vitality', '生命输出', 'HP DPS', '优先生命与双暴', 'Direct HP scaling', 'hpDmg', 'hp', artifactModes.vitality)
    build('hpVape', '生命蒸发', 'HP Vaporize', '生命倍率，自身蒸发', 'HP-based Vaporize', 'hpVape', 'em', critBuild({ hp: 80, em: 95 }))
    build('hpBurst', '生命爆发', 'HP Burst', '兼顾生命与循环', 'HP and Burst uptime', 'hpBurst', 'er', critBuild({ hp: 85, er: 90 }))
    build('hpCrit', '生命直伤', 'HP goblet', '已有高增伤时改用生命杯', 'HP goblet with high DMG Bonus', 'hpBurst', 'hp', critBuild({ hp: 85, er: 35 }))
    build('defense', '防御输出', 'DEF DPS', '优先防御倍率直伤', 'Direct DEF scaling', 'def', 'def', artifactModes.defense)
    build('skill', '后台战技', 'Off-field Skill', '提高后台战技伤害', 'Off-field Skill damage', 'def', 'skill', critBuild({ def: 90, atk: 35 }))
    build('defBurst', '防御循环', 'DEF uptime', '开爆发后站场', 'Stay on field after Burst', 'def', 'er', critBuild({ def: 95, er: 85 }))
    build('lunarSupport', '月绽放辅助', 'Lunar-Bloom support', '精通增益与循环', 'EM buffs and uptime', 'emEr', 'dendro', { em: 100, er: 100 })
    build('lunarBloom', '月绽放输出', 'Lunar-Bloom DPS', '精通驱动月绽放直伤', 'EM-based Lunar-Bloom hits', 'emCrit', 'em', critBuild({ em: 100, er: 40 }))
    build('emCycle', '月绽放循环', 'Lunar-Bloom uptime', '精通输出兼顾充能', 'ER for EM-based damage', 'emCycle', 'er', critBuild({ em: 100, er: 85 }))
    build('lunarCharge', '月感电', 'Lunar-Charged', '攻击驱动月感电直伤', 'ATK-based Lunar-Charged hits', 'star', 'atk', critBuild({ atk: 100, em: 65 }))
    build('chargeCycle', '月感电循环', 'Lunar-Charged uptime', '优先补足爆发循环', 'Prioritize Burst availability', 'atkEr', 'er', critBuild({ atk: 90, er: 90, em: 50 }))
    build('lunarHp', '月反应输出', 'Lunar DPS', '生命倍率月反应直伤', 'HP-based Lunar hits', 'hpBurst', 'hp', critBuild({ hp: 100, em: 75 }))
    build('lunarCrystal', '月结晶', 'Lunar-Crystallize', '防御驱动月结晶直伤', 'DEF-based Lunar-Crystallize hits', 'crystal', 'def', critBuild({ def: 100, em: 60 }))
    build('defCycle', '月结晶循环', 'Lunar-Crystallize uptime', '优先充能与防御', 'ER and DEF priority', 'defEr', 'er', critBuild({ def: 95, er: 80, em: 50 }))
    build('stellarIce', '星超导', 'Stellar Superconduct', '冰雷队中侧重攻击与双暴', 'ATK and CRIT in Cryo/Electro teams', 'star', 'atk', critBuild({ atk: 100, em: 85, er: 30 }))
    build('stellarWind', '星扩散', 'Stellar Swirl', '星扩散分支优先攻击与双暴', 'ATK and CRIT for Stellar Swirl', 'star', 'atk', critBuild({ atk: 100, em: 75 }))
    build('starMaster', '星超导·精通', 'Stellar Superconduct · EM', '攻击充足时偏精通', 'EM with sufficient ATK', 'emCrit', 'em', critBuild({ em: 100, atk: 65, er: 45 }))
    build('starMasterWind', '星扩散·精通', 'Stellar Swirl · EM', '攻击充足时偏精通', 'EM with sufficient ATK', 'emCrit', 'em', critBuild({ em: 100, atk: 65, er: 45 }))

    // For these builds the sole weighted substat cannot roll alongside the matching main.
    const supportMains = { '10000034:healDef': 'def', '10000067:energy': 'er', '10000131:buffAtk': 'atk', '10000140:heal': 'hp' }
    const mainMax = { em: 187, hp: 46.6, atk: 46.6, def: 58.3, er: 51.8 }
    const manualProfiles = Object.fromEntries(Object.entries(artifactModes).map(([id, weights]) =>
      [id, { weights, mainBonus: builds[id]?.mainBonus }]))
    const scoringProfile = mode => typeof mode === 'string' ? manualProfiles[mode] : mode

    function artifactProfiles(hero, detail) {
      const id = String(hero.id), element = detail?.panel?.element ?? (detail?.previous ? null : hero.element)
      const isTraveler = ['10000005', '10000007', '20000000'].includes(id)
      const local = ['10000117', '10000118'].includes(id)
      const row = byAvatar.get(isTraveler ? '20000000' : id)
      const styles = isTraveler ? traveler[element] : local ? manekin[element] : row?.[3]
      if (typeof styles !== 'string') return []
      const [hp, atk, def, cr, cd, em, , , er] = row?.[2] ?? []
      const weapon = detail?.weapon?.name
      return styles.split(' ').map((style, i) => {
        const build = builds[style], adjustments = []
        const original = !i && !local && !['bloom', 'burgeon'].includes(style) && (!isTraveler || style === 'attack')
        const weights = original ? { hp, atk, def, cr, cd, em, er } : { ...build.weights }
        if (!original) adjustments.push('artLocal')
        if (id === '10000133' && detail?.panel?.constellation >= 2) {
          weights.atk = 100
          adjustments.push('artC2')
        }
        if (id === '10000120' && weapon === '血染荒城') {
          weights.er -= 5
          adjustments.push('artSignature')
        }
        if (id === '10000119' && style === 'lunarBloom') {
          Object.assign(weights, { atk: 50, er: 100, cr: 100, cd: 100 })
          adjustments.push('artLauma')
        }
        if (['西风剑', '西风大剑', '西风长枪', '西风猎弓', '西风秘典'].includes(weapon)) {
          weights.cr = 100
          adjustments.push('artFavonius')
        }
        const key = `${id}:${style}`
        return { ...build, weights, adjustments, model: segments[key], mainBonus: supportMains[key] ?? build.mainBonus }
      })
    }

    const rollSize = { cr: 3.3, cd: 6.6, atk: 4.96, hp: 4.96, def: 6.2, er: 5.5, em: 19.8 }
    const statKeys = new Map([
      ['暴击率', 'cr'], ['暴击伤害', 'cd'], ['元素充能效率', 'er'], ['充能效率', 'er'], ['元素精通', 'em'],
      ['生命值', 'hp'], ['生命值上限', 'hp'], ['max hp', 'hp'], ['攻击力', 'atk'], ['防御力', 'def'],
      ['crit rate', 'cr'], ['crit dmg', 'cd'], ['energy recharge', 'er'], ['elemental mastery', 'em'],
      ['hp', 'hp'], ['atk', 'atk'], ['def', 'def'],
    ])
    const gobletStats = new Map([['物理伤害加成', 'physical'], ['physical dmg bonus', 'physical']])
    gsElements.forEach((element, i) => {
      gobletStats.set(`${'火水风雷草冰岩'[i]}元素伤害加成`, element)
      gobletStats.set(`${element.toLowerCase()} dmg bonus`, element)
    })
    // Remove floating-point noise at half-tenths (e.g. 44.949999999999996).
    const tenth = n => Math.round(Number((n * 10).toFixed(10))) / 10
    function artifactStat(stat, mainPos = null) {
      if (!stat?.name || stat.unverified || !/^\+?\d+(?:\.\d+)?%?$/.test(stat.value)) return null
      const name = stat.name.trim().toLowerCase(), percent = stat.value.endsWith('%')
      let key = statKeys.get(name)
      if (!key && mainPos === 4 && percent) key = gobletStats.get(name)
      if (!key && mainPos === 5 && percent && ['治疗加成', 'healing bonus'].includes(name)) key = 'heal'
      if (!key) return null
      if (['hp', 'atk', 'def'].includes(key)) {
        if (!percent) key += 'Flat'
      } else if (percent === (key === 'em')) return null
      const value = parseFloat(stat.value)
      // Loose upper bounds above legal rolls, including the flat flower and plume mains.
      if (value > (percent ? 100 : { em: 200, hpFlat: 5000, atkFlat: 350, defFlat: 200 }[key])) return null
      // Flat rolls and flat flower/plume mains are integers. Other slots never have flat HP/ATK/DEF mains.
      if (key.endsWith('Flat') && !Number.isInteger(value)) return null
      if (mainPos === 1 && key !== 'hpFlat' || mainPos === 2 && key !== 'atkFlat') return null
      if (mainPos >= 3 && key.endsWith('Flat')) return null
      if (mainPos && (key === 'er' && mainPos !== 3 || ['cr', 'cd'].includes(key) && mainPos !== 5)) return null
      return value > 0 && Number.isFinite(value) ? { key, value, percent, name: stat.name, raw: stat.value } : null
    }

    function rateArtifact(item, mode) {
      const main = artifactStat(item?.main, item?.pos), subs = new Map()
      const unavailable = { score: null, grade: null, cv: null, main, subs: null }
      const minimum = item?.rarity == null || item.level == null ? 4
        : Math.min(4, Math.max(0, item.rarity - 2) + Math.floor(item.level / 4))
      if (item?.main?.unverified || !item?.subs?.length || item.subs.length < minimum) return unavailable
      for (const raw of item.subs) {
        const s = artifactStat(raw)
        if (!s || s.key === main?.key || subs.has(s.key)) return unavailable
        subs.set(s.key, s)
      }
      const cv = tenth(2 * (subs.get('cr')?.value ?? 0) + (subs.get('cd')?.value ?? 0))
      const { weights, mainBonus } = scoringProfile(mode) ?? {}
      if (!weights || !main) return { ...unavailable, subs, cv }
      let score = 0
      for (const [key, weight] of Object.entries(weights)) {
        score += (subs.get(key)?.value ?? 0) / rollSize[key] * 6.6 * weight / 100
      }
      const max = main.key === mainBonus ? mainMax[mainBonus] : 0
      if (max) score += 40 * Math.min(1, main.value / max)
      score = tenth(score)
      const grade = artifactGrades.find(([, min]) => score >= min)?.[0] ?? 'C'
      return { score, grade, cv, main, subs }
    }

    const panelBases = { hp: 'baseHp', atk: 'baseAtk', def: 'baseDef' }
    const panelStats = ['hp', 'atk', 'def', 'em', 'cr', 'cd', 'er']
    const hasPanelStats = panel => panelStats.some(k => panel?.[k] != null)
    function projectPanel(panel, before, after) {
      if (!panel || !before.main || !after.main || !before.subs || !after.subs) return null
      const amount = (rating, key) => rating.main.key === key ? rating.main.value : rating.subs.get(key)?.value ?? 0
      const delta = key => amount(after, key) - amount(before, key)
      const next = { ...panel }
      for (const key of panelStats) {
        const base = panelBases[key]
        if (panel[key] == null) continue
        if (base && delta(key) && panel[base] == null) next[key] = null
        else if (base) next[key] += delta(`${key}Flat`) + (panel[base] ?? 0) * delta(key) / 100
        else next[key] += delta(key)
      }
      return next
    }

    // Static, same-target single hits. Only known weapons without stat-to-stat
    // conversions are accepted. Exclude out-of-panel weapon and set effects.
    const blades = ['无锋剑', '银剑', '西风剑', '祭礼剑', '黎明神剑', '试作斩岩', '笛剑', '天目影打刀', '息燧之笛']
    const hitModels = {
      sandrone: { element: 'Cryo', talent: 0, stat: 'atk',
        weapons: ['训练大剑', '佣兵重剑', '西风大剑', '祭礼大剑', '试作古华', '螭骨剑', '狼的末路', '天空之傲'] },
      flins: { element: 'Electro', talent: 2, stat: 'atk',
        weapons: ['新手长枪', '铁尖枪', '西风长枪', '白缨枪', '决斗之枪', '和璞鸢', '天空之脊', '血染荒城'] },
      nefer: { element: 'Dendro', talent: 1, stat: 'em',
        weapons: ['学徒笔记', '口袋魔导书', '西风秘典', '祭礼残章', '流浪乐章', '魔导绪论', '匣里日月', '万国诸海图谱', '千夜浮梦'] },
      zibai: { element: 'Geo', talent: 1, stat: 'def', weapons: blades },
      odetteWind: { element: 'Cryo', talent: 1, stat: 'atk', coda: true, weapons: blades },
      odetteIce: { element: 'Cryo', talent: 1, stat: 'atk', coda: true, weapons: blades },
    }
    const activeCrit = cr => Math.max(0, Math.min(cr, 100))
    const atkMastery = atk => Math.min(160, atk * 0.08)

    // Both ATK→EM characters ascend with CRIT. Use worn EM solely to identify
    // whether the displayed total already contains the passive, not as a panel.
    function masteryIncluded(detail) {
      const { panel, artifacts } = detail
      if (!artifacts) return null
      let raw = 0
      const sets = new Map()
      for (const item of artifacts) {
        const { main, subs } = rateArtifact(item, 'attack')
        if (!main || !subs || !item.set) return null
        raw += main.key === 'em' ? main.value : subs.get('em')?.value ?? 0
        sets.set(item.set, (sets.get(item.set) ?? 0) + 1)
      }
      for (const [set, count] of sets) {
        if (count < 2) continue
        if (['流浪大地的乐团', '饰金之梦', '乐园遗落之花', '教官', '穹境示现之夜', '晨星与月的晓歌'].includes(set)) raw += 80
        else if (!['角斗士的终幕礼', '绝缘之旗印', '追忆之注连', '冰风迷途的勇士', '黄金剧团', '如雷的盛怒', '昔日宗室之仪', '战狂',
          '纺月的夜歌', '风起之日', '天之美赐', '影中沉凝的幻灭', '血红之证', '炉火融炼之心', '肇史之遗', '遥天奉翠华引'].includes(set)) return null
      }
      const gap = panel.em - raw, passive = atkMastery(panel.atk)
      // Account for independent rounding of five display rolls and the total.
      const plain = Math.abs(gap) <= 3, included = Math.abs(gap - passive) <= 3
      return plain === included ? null : included
    }

    function hitValue(model, p, em) {
      const scale = p[model.stat]
      const base = Math.min(0.14, scale * (model.stat === 'em' ? 0.000175 : 0.00007))
      // Odette: four stacks of Splendor and the independent A4 multiplier.
      const independent = model.coda ? 1 + Math.max(0, Math.min(0.30, (scale - 1000) * 0.00015)) : 1
      const bonus = model.coda ? 0.60 : 0
      return scale * (1 + base) * independent * (1 + bonus + 6 * em / (2000 + em)) * (1 + activeCrit(p.cr) * p.cd / 10000)
    }

    function segmentGain(profile, hero, detail, panel) {
      const current = detail.panel, model = hitModels[profile?.model]
      const skip = reason => ({ gain: null, reason, panel })
      const context = ['constellation', 'level', 'element']
      if (current && context.some(k => current[k] != null && current[k] !== hero[k] && (model || detail.previous || hero[k] != null))) {
        panel = null
        return skip('artConflict')
      }
      // Weapon and passive checks belong to the character, not to a play style.
      // Changing the selected style or omitting CD must not change projected EM.
      const passive = hero.id === '10000133' ? hitModels.sandrone : hero.id === '10000120' ? hitModels.flins : null
      const rules = passive ?? model
      if (rules && !rules.weapons.includes(detail.weapon?.name)) {
        if (panel && passive) panel = { ...panel, em: null }
        return skip('artConversion')
      }
      const talent = detail.talents?.[model?.talent]
      const skillUnavailable = model && (!Number.isInteger(talent) || talent < 1 || talent > 10)
      const meetsBaseline = data => data.element === model.element && data.constellation === 0 && data.level >= 70
      if (model && (!meetsBaseline(hero) || (current && !meetsBaseline(current)))) {
        if (panel && passive) panel = { ...panel, em: null }
        return skip('artConditions')
      }
      if (!hasPanelStats(current)) return skip(skillUnavailable ? 'artConditions' : 'artNoPanel')
      if (!panel) return skip('artNA')
      let em = current.em, nextEM = panel.em
      if (passive && em != null) {
        const counted = current.atk == null ? null : masteryIncluded(detail)
        if (counted == null || current.constellation !== 0 || !(current.level >= 70)) {
          panel = { ...panel, em: null }
          return skip('artConversion')
        }
        if (panel.atk == null) {
          if (counted) panel = { ...panel, em: null }
          return skip(skillUnavailable ? 'artConditions' : 'artPartial')
        }
        if (counted) {
          nextEM += atkMastery(panel.atk) - atkMastery(current.atk)
          panel = { ...panel, em: nextEM }
        } else {
          em += atkMastery(current.atk)
          nextEM += atkMastery(panel.atk)
        }
      }
      if (!model) return skip('artUnmodeled')
      if (skillUnavailable) return skip('artConditions')
      const fields = [model.stat, 'em', 'cr', 'cd']
      if (fields.some(k => !Number.isFinite(current[k]) || !Number.isFinite(panel[k]))) return skip('artPartial')
      if ([current, panel].some(p => p[model.stat] <= 0 || p.em < 0 || p.cd < 0)) return skip('artImpossible')
      const start = hitValue(model, current, em), end = hitValue(model, panel, nextEM)
      if (!(start > 0 && end > 0 && Number.isFinite(end / start))) return skip('artImpossible')
      return { gain: tenth((end / start - 1) * 100), reason: null, panel }
    }

    // A four-piece bonus can only be lost if exactly three matching pieces remain.
    function mayBreakFour(remaining, current, next) {
      const sets = current ? [current] : [...new Set(remaining.map(a => a.set))]
      const missing = remaining.filter(a => !a.set).length
      return sets.some(set => {
        if (set && set === next) return false
        const known = set ? remaining.filter(a => a.set === set).length : 0
        return known <= 3 && known + missing >= 3
      })
    }

    function rechargeLimit(input = '') {
      const text = String(input).trim()
      if (!text) return null
      const amount = Number(text)
      return /^\d+(?:\.\d+)?$/.test(text) && amount >= 100 && amount <= 500 ? amount : NaN
    }

    const tierRank = { dynamic: 0, score: 1, compare: 2 }
    function compareArtifacts(a, b) {
      return tierRank[a.tier] - tierRank[b.tier] || Number(b.gain != null) - Number(a.gain != null)
        || b.gain - a.gain || (b.rating.score ?? -1) - (a.rating.score ?? -1) || Number(a.owner.id) - Number(b.owner.id)
    }

    function artifactChoices(characters, details, owner, pos, mode, lock, erText) {
      const detail = details.get(owner.id), worn = detail?.artifacts ?? [], limit = rechargeLimit(erText)
      const current = worn.find(a => a.pos === pos)
      if (!current) return { worn, choices: [], limit }
      const before = rateArtifact(current, mode)
      const remaining = worn.filter(a => a !== current)
      const count = worn.filter(a => a.set === current.set).length
      const unknown = worn.some(a => !a.set)
      const choices = []
      let filtered = false
      for (const hero of characters) {
        if (hero.id === owner.id) continue
        const item = details.get(hero.id)?.artifacts?.find(a => a.pos === pos)
        if (!item) continue
        const same = current.set && current.set === item.set
        const loss = same ? 0 : unknown || !item.set ? null : count === 2 || count === 4 ? count : 0
        if (lock && (loss === 4 || loss === null && mayBreakFour(remaining, current.set, item.set))) {
          filtered = true
          continue
        }
        const rating = rateArtifact(item, mode)
        const diff = rating.score == null || before.score == null ? null : tenth(rating.score - before.score)
        const mainOK = Boolean(rating.main && rating.main.key === before.main?.key && rating.main.value >= before.main.value)
        const added = !same && [1, 3].includes(remaining.filter(a => a.set === item.set).length)
        const setIssue = loss == null ? 'artUnknown' : loss ? 'artRisk' : added ? 'artNewSet' : null
        const projection = setIssue ? null : projectPanel(detail.panel, before, rating)
        const estimate = setIssue ? { gain: null, reason: setIssue } : segmentGain(mode, owner, detail, projection)
        const { panel, gain } = estimate
        const erIssue = limit === null ? null : Number.isNaN(limit) ? 'artErInvalid'
          : panel?.er == null ? 'artErUnknown' : Number(panel.er.toFixed(8)) < limit ? 'artErLow' : null
        const safety = setIssue || erIssue || (!mode ? 'artChoose' : diff == null ? 'artNA' : !mainOK ? 'artTrade' : null)
        const positive = !safety && diff > 0
        const canScore = ['artNoPanel', 'artPartial', 'artUnmodeled'].includes(estimate.reason)
        const tier = positive && gain > 0 ? 'dynamic' : positive && canScore ? 'score' : 'compare'
        const reason = safety || (gain != null && gain <= 0 ? 'artNoGain' : estimate.reason)
        choices.push({ owner: hero, item, rating, loss, diff, mainOK, panel, gain, tier, reason, erIssue,
          modelIssue: estimate.reason, recommend: tier !== 'compare' })
      }
      choices.sort(compareArtifacts)
      return { worn, current, before, choices, filtered, limit }
    }

    function setWarning(t, set, loss) {
      if (loss == null) return t('artUnknown')
      return loss ? fill(t('artRisk'), { set, n: loss }) : ''
    }

    function gameIcon(item, defer = false) {
      const source = defer && window.IntersectionObserver ? { 'data-icon': item.icon } : { src: item.icon }
      return h('span', { className: 'mys-avatar', 'aria-hidden': true }, Array.from(item.name || '—')[0],
        item.icon ? h('img', { key: item.icon, ...source, alt: '', loading: 'lazy', referrerPolicy: 'no-referrer', onError: e => { e.currentTarget.hidden = true } }) : null)
    }

    const points = n => n == null ? '—' : n.toFixed(1)
    function artifactGrade(t, rating) {
      return rating.grade ? h('span', { className: 'mys-grade' },
        h('span', { className: 'mys-tag', 'data-grade': rating.grade }, rating.grade), points(rating.score)) : h('small', null, t(rating.cv == null || !rating.main ? 'artNA' : 'artChoose'))
    }

    function artifactDelta(n, percent = false) {
      return h('strong', { 'data-sign': n > 0 ? 'up' : n < 0 ? 'down' : undefined },
        n == null ? '—' : `${n > 0 ? '+' : ''}${points(n)}${percent ? '%' : ''}`)
    }

    function artifactResult(t, current, candidate, mode, panel, limit) {
      const { gain, tier, reason, erIssue, modelIssue, loss, diff } = candidate
      const warning = setWarning(t, current.set, loss)
      const drop = limit == null && panel?.er != null && candidate.panel?.er != null && candidate.panel.er < panel.er
      const notes = new Set([warning, erIssue && t(erIssue), diff != null && diff <= 0 && t('artNoScore'),
        !warning && reason && reason !== modelIssue && t(reason), !warning && modelIssue && t(modelIssue)])
      return h('div', { className: 'mys-art-note' },
        h('strong', { 'data-sign': tier === 'dynamic' ? 'up' : erIssue ? 'down' : undefined }, t(`artTier_${tier}`),
          ' · ', t(candidate.recommend ? 'artReplace' : 'artKeep')),
        gain != null ? h('div', null, t(`hit_${mode.model}`),
          h('div', { className: 'mys-art-result' }, t('artEstimate'), artifactDelta(gain, true)),
          h('div', { className: 'mys-card-desc' }, t('artAssume'))) : diff != null && ` · ${t('artOnly')}`,
        h('div', { className: tier === 'compare' ? 'mys-art-warn' : undefined, 'data-sign': erIssue ? 'down' : undefined }, [...notes].filter(Boolean).join(' · ')),
        drop && h('div', { className: 'mys-art-warn' }, t('artErDrop')),
        h('div', null, loss === 0 && `${t('artSafe')} · `, fill(t('artOwner'), { name: candidate.owner.name })))
    }

    function artifactComparison(t, current, owner, before, candidate, mode, panel, limit, theme) {
      const after = candidate?.rating
      function card(title, item, hero, rating) {
        return h('div', { className: 'mys-gs-detail' }, h('strong', null, `${t(title)} · ${hero.name}`),
          h('div', { className: 'mys-gs-item' }, gameIcon(item), h('div', { className: 'mys-character-info' },
            h('strong', null, item.name || t('gsUnknown')), artifactGrade(t, rating))),
          h('span', { className: 'mys-card-desc' }, [item.set, item.rarity && `${item.rarity}★`, item.level != null && `+${item.level}`].filter(Boolean).join(' · ')),
          h('strong', null, statLabel(item.main) || t('gsMissing')),
          !rating.subs && h('div', { className: 'mys-gs-sub' }, item.subs?.map(statLabel).join(' · ') || t('artNA')))
      }
      function row(key, label, a, b, percent = false, left = points(a), right = points(b)) {
        return h('tr', { key }, h('th', { scope: 'row' }, label), h('td', null, left),
          candidate && h('td', null, right), candidate && h('td', null, artifactDelta(a == null || b == null ? null : tenth(b - a), percent)))
      }
      const keys = new Set([...(before.subs?.keys() ?? []), ...(after?.subs?.keys() ?? [])])
      const next = candidate?.panel
      function statRow(key, label, a, b, percent) {
        const show = n => n == null ? '—' : `${points(n)}${percent ? '%' : ''}`
        return row(key, label, a, b, percent, show(a), show(b))
      }
      const overflow = n => n == null ? null : Math.max(0, n - 100)
      const result = candidate && artifactResult(t, current, candidate, mode, panel, limit)
      return h('div', { key: 'comparison', className: 'mys-gs-block', 'aria-live': 'polite' },
        h('div', { className: 'mys-plan-head' }, h('h3', null, t('gsCompare')), h('small', null,
          [candidate?.owner.name, t(`gsPos${current.pos}`)].filter(Boolean).join(' · '))),
        theme === 'furina' && result,
        h('div', { className: candidate ? 'mys-art-duo' : undefined }, card('artNow', current, owner, before),
          candidate && card('artNext', candidate.item, candidate.owner, after)),
        h('table', { className: 'mys-art-table' }, h('thead', null, h('tr', null,
          (candidate ? ['artSub', 'artNow', 'artNext', 'artDelta'] : ['artSub', 'artNow']).map(k => h('th', { key: k, scope: 'col' }, t(k))))),
        h('tbody', null, [...keys].map(key => {
          const a = before.subs?.get(key), b = after?.subs?.get(key), s = a ?? b
          return row(key, s.name + (s.percent && ['atk', 'hp', 'def'].includes(key) ? ' %' : ''),
            before.subs ? a?.value ?? 0 : null, after?.subs ? b?.value ?? 0 : null, s.percent, a?.raw ?? '—', b?.raw ?? '—')
        }), row('cv', t('artCV'), before.cv, after?.cv), row('score', t('artScore'), before.score, after?.score))),
        panel && h('table', { className: 'mys-art-table' }, h('thead', null, h('tr', null,
          (candidate ? ['artProjection', 'artNow', 'artNext', 'artDelta'] : ['artProjection', 'artNow']).map(key => h('th', { key, scope: 'col' }, t(key))))),
        h('tbody', null, panelStats.map(k => statRow(k, t(panelBases[k] ? `artTotal_${k}` : `art_${k}`), panel[k], next?.[k], ['cr', 'cd', 'er'].includes(k))),
          statRow('effective', t('artEffective'), panel.cr == null ? null : activeCrit(panel.cr), next?.cr == null ? null : activeCrit(next.cr), true),
          statRow('overflow', t('artOverflow'), overflow(panel.cr), overflow(next?.cr), true))),
        theme !== 'furina' && result)
    }

    function elementName(t, hero) {
      return hero.element && fill(t('gsElementName'), { name: t(`roster${hero.element}`) })
    }

    function trainingPicker(t, characters, current, filters, setFilters, select, close) {
      const { search = '', element = '' } = filters, query = search.trim().toLowerCase()
      const shown = characters.filter(c => (!element || c.element === element) && c.name.toLowerCase().includes(query))
      const names = new Set(), duplicates = new Set()
      for (const c of characters) {
        if (names.has(c.name)) duplicates.add(c.name)
        names.add(c.name)
      }
      return h('section', { className: 'mys-training-picker', 'aria-label': t('gsTrainees') },
        h('div', { className: 'mys-plan-head' }, h('h2', null, t('gsTrainees')),
          h('span', { className: 'mys-tag' }, `${shown.length} / ${characters.length}`),
          close && h('button', { className: 'mys-training-close', type: 'button', 'aria-label': t('gsClosePicker'), onClick: close }, '×')),
        h('input', { className: 'mys-input', type: 'search', 'aria-label': t('rosterSearch'), placeholder: t('rosterSearch'), value: search,
          onChange: e => setFilters({ element, search: e.target.value }) }),
        gameSelect(t('rosterFilter'), element, [['', t('rosterAll')], ...gsElements.map(k => [k, t(`roster${k}`)])], value => setFilters({ search, element: value })),
        h('div', { className: 'mys-trainees' }, !shown.length ? h('div', { role: 'status' }, t('rosterNothing')) : shown.map(c => {
          const name = duplicates.has(c.name) ? `${c.name} · ${c.id}` : c.name
          return h('button', { className: 'mys-trainee mys-gs-item', key: c.id, type: 'button', 'data-element': c.element,
            'aria-label': fill(t('gsTrainee'), { name }), 'aria-pressed': c.id === current.id, onClick: () => select(c.id) },
          gameIcon(c, true), h('span', { className: 'mys-character-info' }, h('strong', null, name),
            [elementName(t, c), c.level && `Lv. ${c.level}`].filter(Boolean).join(' · ')), c.id === current.id && navIcon('selected', 18))
        })))
    }

    function artifactPanel(t, characters, details, owner, view, update, back, theme, switcher, hint) {
      const detail = details?.get(owner.id)
      function header(sets, styles) {
        return h('div', { className: 'mys-art-head mys-training-head mys-profile', 'data-element': owner.element },
          h('div', { className: 'mys-artwork' }, journalArt[theme] && h('img', { src: journalArt[theme], alt: '' })), gameIcon(owner),
          h('div', { className: 'mys-identity' }, h('h2', null, owner.name), owner.level && h('span', { className: 'mys-rank' }, `Lv. ${owner.level}`)),
          h('div', { className: 'mys-training-meta' }, [elementName(t, owner), ...sets].filter(Boolean).join('　·　')),
          h('div', { className: 'mys-switcher' }, styles, switcher))
      }
      if (!detail?.artifacts?.length) return h('section', { className: 'mys-art' }, back, header([]),
        h('div', { className: 'mys-gs-block' }, detail && t(detail.artifacts ? 'gsNoGear' : 'gsMissing'), hint))
      const { pos, lock, pick } = view, presets = artifactProfiles(owner, detail)
      const mode = presets.length ? presets.find(p => p.id === view.mode) ?? presets[0] : view.mode
      const { weights, mainBonus } = scoringProfile(mode) ?? {}
      const stats = detail.panel, panel = hasPanelStats(stats) ? stats : null
      const { worn, current, before, choices, filtered, limit } = artifactChoices(characters, details, owner, pos, mode, lock, view.erText)
      const activeSets = new Map()
      for (const a of worn) if (a.set) activeSets.set(a.set, (activeSets.get(a.set) ?? 0) + 1)
      const missing = characters.filter(c => !details.get(c.id)?.artifacts).length
      const selected = choices.find(c => c.owner.id === pick) ?? choices[0]
      const change = patch => update({ ...view, pick: null, ...patch })
      const selectMode = mode => change({ mode, erText: '' })
      const comparison = current && artifactComparison(t, current, owner, before, selected, mode, panel, limit, theme)
      return h('section', { className: 'mys-art', 'aria-label': t('artOpen') },
        back, header([...activeSets].filter(([, n]) => n >= 2).map(([set, n]) => fill(t('artSet'), { set, n })),
          presets.length ? presets.map(p => h(Button, { key: p.id, size: 'sm', 'aria-pressed': p === mode, onClick: () => selectMode(p.id) }, t(p.label)))
            : gameSelect(t('artMode'), mode ?? '', [['', t('artChoose')], ...Object.keys(artifactModes).map(m => [m, t(`art_${m}`)])], selectMode)),
        h('div', { className: 'mys-optimization' },
        h('div', { className: 'mys-plan-head' }, h('h2', null, t('gsOptimize')),
          h(Button, { size: 'sm', className: 'mys-art-reset', 'aria-label': t('artReset'), onClick: () => update({ id: owner.id, start: view.start, pos: view.start, lock: false }) }, navIcon('refresh', 15), t('artReset'))),
        h('div', { className: 'mys-art-slots' }, positions.map(p => {
          const item = worn.find(a => a.pos === p), label = t(`gsPos${p}`)
          return h('button', { key: p, type: 'button', className: 'mys-gs-block', 'aria-pressed': pos === p, 'aria-label': label, onClick: () => change({ pos: p }) },
            h('span', { className: 'mys-gs-item' }, item && gameIcon(item), h('span', { className: 'mys-character-info' },
              h('strong', null, label), item ? artifactGrade(t, item === current ? before : rateArtifact(item, mode)) : t('gsNoGear'))))
        })),
        h('details', null, h('summary', null, t(presets.length && !view.mode ? 'artAuto' : 'artManual'), ' · ', mode?.label ? t(mode.label) : t('artMode'), ' · ', t('artRules')), h('p', null, t('artFormula')),
          mainBonus && h('p', null, fill(t('artMainBonus'), { stat: t(`art_${mainBonus}`) })),
          h('p', null, artifactGrades.map(([grade, min]) => `${grade} ≥ ${min}`).join(' · '), ' · ', t('artScale')),
          mode?.label && h('div', null, h('p', null, t(mode.reason), ' · ', t('artMains'), '：', t(mode.mains)),
            h('p', null, t(mode.set), ' · ', t(mode.condition)), h('p', null, t('artSource')),
            [...(mode.adjustments.includes('artLocal') ? [] : ['artMiao']), ...mode.adjustments].map(key => t(key)).join(' · ')),
          weights && h('p', null, `${t('artWeights')} · `, Object.entries(weights).filter(([, w]) => w).map(([k, w]) => `${t(`art_${k}`)} ${w}%`).join(' · '))),
        h('div', { className: 'mys-plan-head mys-training-filters' }, h('label', { className: 'mys-art-limit' }, t('artLimit'),
          h('input', { className: 'mys-input', type: 'text', inputMode: 'decimal', value: view.erText ?? '', 'aria-label': t('artLimit'),
            'aria-invalid': Number.isNaN(limit), placeholder: t('artOptional'), onChange: e => change({ erText: e.target.value }) }),
          '%', h('small', { 'data-sign': Number.isNaN(limit) ? 'down' : undefined }, t(Number.isNaN(limit) ? 'artErInvalid' : 'artLimitHint'))),
          h('button', { type: 'button', className: 'mys-art-lock', 'aria-pressed': lock, onClick: () => change({ lock: !lock, pick }) }, t('artLock'))),
        (!panel || selected?.modelIssue === 'artPartial') && h('div', { className: 'mys-card-desc' }, t(panel ? 'artPartial' : 'artNoPanel'), ' · ', hint),
        missing > 0 && h('div', { className: 'mys-card-desc' }, fill(t('gsUnreported'), { n: missing })),
        !current ? h('div', { className: 'mys-gs-block' }, t('gsNoGear')) : h('div', { className: 'mys-art-body' },
          theme !== 'starlight' && comparison,
          h('aside', { key: 'candidates', className: 'mys-gs-block' }, h('div', { className: 'mys-plan-head' }, h('h3', null, fill(t('artCandidates'), { n: choices.length })),
            h('small', null, t(mode ? 'artOrder' : 'artChoose'))),
          !choices.length ? t(filtered ? 'artFiltered' : 'artNone') : h('div', { className: 'mys-art-list' }, choices.map(c =>
            h('button', { key: c.owner.id, type: 'button', className: theme === 'compact' ? 'mys-gs-block mys-pick-row' : 'mys-gs-block', 'aria-pressed': c === selected,
              'aria-label': fill(t('artPick'), { name: c.owner.name }), onClick: () => change({ pick: c.owner.id }) },
            h('span', { className: 'mys-gs-item' }, gameIcon(c.owner, true), h('span', { className: 'mys-character-info' }, h('strong', null, c.owner.name),
              [c.item.name, mainLabel(c.item)].filter(Boolean).join(' · ')), artifactDelta(c.diff)),
            h('span', { className: 'mys-plan-head' }, artifactGrade(t, c.rating),
              h('small', { 'data-sign': c.erIssue ? 'down' : c.recommend ? 'up' : undefined }, t(`artTier_${c.tier}`)),
              c.gain != null && artifactDelta(c.gain, true)),
            c.loss !== 0 ? h('small', { className: 'mys-art-warn' }, setWarning(t, current.set, c.loss))
              : c.erIssue && h('small', { 'data-sign': 'down' }, t(c.erIssue)))))),
          theme === 'starlight' && comparison),
        h('div', { className: 'mys-card-desc' }, t('artScope'))))
    }

    function gearCard(t, item, owner, jump, compare, detail, theme) {
      const pos = item.pos
      const kind = pos ? t(`gsPos${pos}`) : t(weaponTypes.includes(item.type) ? `gsType${item.type}` : 'gsUnknown')
      const info = [kind, item.rarity && `${item.rarity}★`, item.level != null && `${pos ? '+' : 'Lv. '}${item.level}`,
        pos ? item.set : item.refinement && fill(t('gsRefine'), { n: item.refinement })]
      return h('div', { className: `mys-gs-block mys-gear-${theme === 'compact' ? 'line' : 'card'}`, 'data-stars': item.rarity, key: `${owner.id}:${pos ?? 'w'}` },
        h('div', { className: 'mys-gs-item' }, gameIcon(item), h('div', { className: 'mys-character-info' },
          h('strong', null, item.name || t('gsUnknown')), h('span', null, info.filter(Boolean).join(' · ')))),
        pos ? h('strong', null, statLabel(item.main) || t('gsMissing')) : null,
        pos ? h('div', { className: 'mys-gs-sub' }, item.subs?.map((s, i) => h('span', { key: i }, statLabel(s)))) : null,
        pos && compare ? h('div', { className: 'mys-plan-head' }, artifactGrade(t, rateArtifact(item, artifactProfiles(owner, detail)[0])),
          h(Button, { size: 'sm', 'data-equipped': `${owner.id}:${pos}`, 'aria-label': fill(t('artEntry'), { name: owner.name, slot: kind }), onClick: () => compare(owner.id, pos) }, t('artOpen'))) : null,
        jump ? h('div', { className: 'mys-gear-owner' }, theme !== 'compact' && gameIcon({ name: owner.name }),
          h(Button, { size: 'sm', onClick: () => jump(owner.id) }, fill(t('gsOwner'), { name: owner.name }))) : null)
    }

    // Display only: never merge estimates into the panel consumed by training.
    function staticStats({ basis, panel, artifacts }) {
      if (!basis || !artifacts) return null
      const totals = { ...basis }
      for (const item of artifacts) {
        const { main, subs } = rateArtifact(item)
        if (!main || !subs) return null
        for (const { key, value } of [main, ...subs.values()]) {
          totals[key] = (totals[key] ?? 0) + value
        }
      }
      for (const [key, base] of Object.entries(panelBases)) {
        const white = panel?.[base] ?? basis[base]
        totals[key] = Math.round(white * (1 + (totals[key] ?? 0) / 100) + (totals[`${key}Flat`] ?? 0))
      }
      totals.em = Math.round(totals.em ?? 0)
      for (const element of gsElements) totals[element] = (totals[element] ?? 0) + (basis.all ?? 0)
      return totals
    }

    function characterStats(t, hero, data, action) {
      const { panel, artifacts } = data, bonuses = panel?.bonuses
      const preview = data.previous && !data.basis ? data.previewBasis : null
      const basis = data.basis ?? preview
      // Old base values belong to an unknown level, not to the preview level.
      const estimate = staticStats({ basis, artifacts, panel: preview ? null : panel })
      const element = panel?.element ?? (data.previous ? basis?.element : hero.element)
      const primary = [...panelStats, ...(element ? [element] : [])]
      const reported = key => panelStats.includes(key) ? panel?.[key] : bonuses?.[key]
      const more = [...gsElements, 'physical', 'heal', 'incoming', 'shield', 'cooldown', 'stamina', 'physicalRes', ...gsElements.map(e => `${e}Res`)]
        .filter(key => key !== element && (reported(key) != null || estimate?.[key]))
      const keys = [...primary, ...more]
      const local = keys.some(key => reported(key) == null && estimate?.[key] != null)
      const missing = primary.some(key => reported(key) == null && estimate?.[key] == null)
      const measuredBase = key => preview && estimate && reported(key) == null ? null : panel?.[panelBases[key]]
      const measured = keys.some(key => reported(key) != null || measuredBase(key) != null)
      const sources = [measured && t('gsReported'), local && t(preview ? 'gsStatPreview' : 'gsEstimated')].filter(Boolean)
      function statName(key) {
        if (panelStats.includes(key)) return t(panelBases[key] ? `artTotal_${key}` : `art_${key}`)
        const name = key.replace(/Res$/, '')
        return gsElements.includes(name) ? fill(t(name === key ? 'gsStatDamage' : 'gsStatRes'), { name: t(`roster${name}`) }) : t(`gsStat_${key}`)
      }
      function row(key) {
        const actual = reported(key), value = actual ?? estimate?.[key]
        const predicted = actual == null && value != null
        const percent = !panelBases[key] && key !== 'em' && key !== 'stamina'
        const base = panelBases[key], white = base && (measuredBase(key) ?? (predicted ? Math.round(basis[base]) : null))
        const delta = white != null && value != null ? Math.round(value - white) : null
        return h('div', { key }, h('dt', null, statName(key)), h('dd', null,
          value == null ? '—' : `${predicted ? '≈ ' : ''}${predicted && percent ? tenth(value) : value}${percent ? '%' : ''}`,
          white != null && h('small', null, fill(t('gsBaseStat'), { n: measuredBase(key) != null ? white : `≈ ${white}` }),
            delta != null && h('em', null, ` ${delta < 0 ? '−' : '+'} ${predicted ? '≈ ' : ''}${Math.abs(delta)}`))))
      }
      return h('section', { className: 'mys-gs-panel', 'aria-label': t('gsPanel') },
        h('div', { className: 'mys-stat-head' }, h('h2', null, t('gsPanel')),
          sources.length > 0 && h('span', { className: 'mys-tag' }, sources.join(' · '))),
        data.previous && panel?.level != null && panel.level !== hero.level &&
          h('span', { className: 'mys-card-desc' }, `${t('gsPrevious')} · Lv. ${panel.level}`),
        h('dl', null, primary.map(row)),
        more.length > 0 && h('details', { key: hero.id }, h('summary', null, t('gsMoreStats')), h('dl', null, more.map(row))),
        local && h('span', { className: 'mys-card-desc' }, t(preview ? 'gsStatPreviewNote' : 'gsStatNote'), basis.beforeAscension && ` ${t('gsStatCap')}`),
        missing && h('span', { className: 'mys-card-desc' }, t(data.previous && !panel?.level ? 'gsStatLegacy' : 'gsStatMissing'), ' ',
          action ? fill(t('gsStatResume'), { action }) : t('gsRefreshHint')))
    }

    function characterDetail(t, hero, data, back, compare, theme, hint, action) {
      const talents = ['gsNormal', 'gsSkill', 'gsBurst']
      return h('section', { className: 'mys-gs-detail', 'aria-label': hero.name },
        h('div', null, h(Button, { size: 'sm', onClick: back }, t('gsBack'))),
        h('div', { className: 'mys-hero-banner', 'data-element': hero.element },
          h('div', null, hero.rarity && h('strong', null, '★'.repeat(hero.rarity)), h('h2', null, hero.name),
            [hero.element && t(`roster${hero.element}`), hero.level && `Lv. ${hero.level}`,
              hero.constellation != null && fill(t('rosterCons'), { n: hero.constellation }),
              hero.friendship != null && fill(t('rosterFriend'), { n: hero.friendship })].filter(Boolean).join(' · ')), gameIcon(hero)),
        !data ? h('div', { className: 'mys-gs-block' }, hint) : h(React.Fragment, null,
          theme === 'compact' ? h('div', { className: 'mys-plan-head' }, t('gsTalent'), h('strong', null, talents.map((_, i) => data.talents?.[i] ?? '—').join(' / '))) :
            h('div', { className: 'mys-talent-band', role: 'group', 'aria-label': t('gsTalent') }, talents.map((key, i) =>
              h('div', { key }, t(key), h('strong', null, data.talents?.[i] ?? '—')))),
          h('div', { className: 'mys-loadout' },
            characterStats(t, hero, data, action),
            h('div', { className: 'mys-gs-detail' },
              h('h2', null, t('gsWeapons')), data.weapon ? gearCard(t, data.weapon, hero, null, null, data, theme) : t('gsMissing'),
              h('h2', null, t('gsArtifacts')), h('div', { className: 'mys-equipped' }, positions.map(pos => {
                const piece = data.artifacts?.find(a => a.pos === pos)
                return piece ? gearCard(t, piece, hero, null, compare, data, theme) : h('div', { key: pos, className: 'mys-slot-empty' }, `${t(`gsPos${pos}`)} · ${t(data.artifacts ? 'gsNoGear' : 'gsMissing')}`)
              }))))))
    }

    function catalogCount(t, key, shown, total) {
      const n = shown === total ? total : `${shown} / ${total}`
      return h('span', { className: 'mys-catalog-count', role: 'status' }, fill(t(key), { n }))
    }

    function equipmentView(t, weapons, characters, details, filters, update, jump, compare, theme, hint) {
      const missing = details ? [...details.values()].filter(data => !data[weapons ? 'weapon' : 'artifacts']).length : 0
      const items = characters.flatMap(owner => {
        const data = details?.get(owner.id)
        const gear = weapons ? (data?.weapon ? [data.weapon] : []) : data?.artifacts ?? []
        return gear.map(item => ({ item, owner }))
      })
      const match = (key, value) => !filters[key] || filters[key] === String(value)
      const shown = items.filter(({ item }) => weapons
        ? match('type', item.type) && match('stars', item.rarity) && (item.name ?? '').toLowerCase().includes((filters.q ?? '').trim().toLowerCase())
        : match('set', item.set) && match('pos', item.pos) && match('main', mainLabel(item)))
      const options = fn => [...new Set(items.map(({ item }) => fn(item)).filter(Boolean))].sort()
      const select = (title, key, choices, fmt = String) => gameSelect(t(title), filters[key] ?? '',
        [['', `${t('gsAny')} · ${t(title)}`], ...choices.map(id => [String(id), fmt(id)])], value => update({ ...filters, [key]: value }))
      const content = h(React.Fragment, null,
        h('div', { className: 'mys-roster-tools mys-catalog-filters' },
          h('div', { className: 'mys-card-desc' }, t('gsGearHint'),
            missing ? h('div', null, fill(t('gsUnreported'), { n: missing })) : null,
            (!details || details.size < characters.length || missing > 0) && h('div', null, hint)),
          !items.length ? null : weapons ? h(React.Fragment, null,
            h('input', { type: 'search', className: 'mys-input', 'aria-label': t('gsWeaponQuery'), placeholder: t('gsWeaponQuery'), value: filters.q ?? '', onChange: e => update({ ...filters, q: e.target.value }) }),
            select('gsType', 'type', weaponTypes, n => t(`gsType${n}`)), select('gsRarity', 'stars', [5, 4, 3, 2, 1], n => `${n}★`)) : h(React.Fragment, null,
            select('gsSet', 'set', options(a => a.set)), select('gsSlot', 'pos', positions, n => t(`gsPos${n}`)), select('gsMain', 'main', options(mainLabel)))),
        !items.length ? (missing || !details?.size ? null : t('gsGearEmpty')) :
          shown.length ? h('div', { className: 'mys-gs-grid' }, shown.map(({ item, owner }) => gearCard(t, item, owner, jump, compare, details.get(owner.id), theme))) : t('gsNoMatch'))
      return { count: items.length ? catalogCount(t, 'gearCount', shown.length, items.length) : null, content }
    }

    const wishPools = ['100', '200', '301', '302', '500']
    const wishErrors = { 'wish-storage': 'wishStorage', 'wish-expired': 'wishExpired', 'wish-limit': 'wishLimit', 'wish-invalid': 'wishInvalid', 'roster-stale': 'wishRosterStale' }

    // Independent leases: a verification may arrive while the wish confirmation is still open.
    function useThemeProtection(active, onProtectedChange) {
      React.useLayoutEffect(() => {
        if (!active) return
        onProtectedChange(true)
        return () => onProtectedChange(false)
      }, [active, onProtectedChange])
    }

    function wishIntervals(t, intervals, poolName, theme) {
      if (!intervals?.length) return null
      const compact = theme === 'compact'
      return h('section', { className: 'mys-wish-breakdown' }, h('h2', null, t('wishIntervals')),
        h('div', { className: 'mys-card-desc' }, t('wishBasis')),
        h(compact ? 'table' : 'ol', { className: 'mys-intervals', 'aria-label': t('wishIntervals') },
          compact && h('thead', null, h('tr', null, ['wishDate', 'wishItem', 'wishPool', 'wishGap'].map(key =>
            h('th', { key, scope: 'col' }, t(key))))),
          h(compact ? 'tbody' : React.Fragment, null, intervals.map(({ row, pool, draws }) => {
            const name = row.name || `ID ${row.item}`
            const gap = draws == null ? t('gsUnknown') : fill(t('wishDraws'), { n: draws })
            if (compact) return h('tr', { key: row.id }, h('td', null, h('time', { title: row.time }, row.time.slice(0, 10))),
              h('th', { scope: 'row' }, name), h('td', null, poolName(pool)), h('td', null, gap))
            // Theme-only initials must not trigger image requests, even for a known character.
            return h('li', { key: row.id }, theme === 'starlight' && gameIcon({ name }),
              h('strong', null, name), h('small', null, poolName(pool)), h('span', null, gap))
          }))))
    }

    function WishPanel({ t, visible, snapshot, bound, accountRevision, locked, onProtectedChange, theme }) {
      const [profiles, setProfiles] = useState([])
      const [selected, setSelected] = useState(null)
      const [filter, setFilter] = useState({ page: 0 })
      const [view, setView] = useState(null)
      const [busy, setBusy] = useState(false)
      const [preview, setPreview] = useState(null)
      const [clearing, setClearing] = useState(false)
      useThemeProtection(visible && clearing, onProtectedChange)
      const [feedback, setFeedback] = useState(null)
      const sequence = useRef(0)
      const call = (action, args) => postJson('genshin/wishes', { accountRevision, action, ...args })
      const target = selected ?? bound
      const profileKey = p => [p.region, p.uid].join(':')
      const sameProfile = snapshot && target && profileKey(target) === profileKey(snapshot.profile)
      const canImport = snapshot?.rosterId && sameProfile
      function fail(error) {
        setFeedback(wishErrors[error?.code] ?? rosterErrors[error?.code] ?? (error?.name === 'TypeError' ? 'rosterNetwork' : 'wishInvalid'))
      }
      async function load(profile, next, message = null, listArchives = false) {
        const run = ++sequence.current
        setClearing(false); setBusy(true); setFeedback(message); setPreview(null); setView(null)
        try {
          if (!profile || listArchives) {
            const result = await call('list')
            if (run !== sequence.current) return
            const options = result.profiles.filter(p => !bound || profileKey(p) !== profileKey(bound))
            if (bound) options.unshift(bound)
            setProfiles(options)
            profile ??= options[0]
          }
          setSelected(profile ?? null)
          setFilter(next)
          if (!profile) return
          const result = await call('read', { uid: profile.uid, region: profile.region, ...next })
          if (run === sequence.current) setView(result)
        } catch (error) { if (run === sequence.current) fail(error) }
        finally { if (run === sequence.current) setBusy(false) }
      }
      useEffect(() => {
        if (visible) void load(target, filter)
        return () => { sequence.current++ }
      }, [visible])
      if (!visible) return null

      async function chooseFile(event) {
        const file = event.target.files?.[0]
        event.target.value = ''
        if (!file || !canImport || busy || locked) return
        setPreview(null); setClearing(false); setFeedback(null)
        if (file.size > 10 * 1024 * 1024) return setFeedback('wishSize')
        const run = ++sequence.current
        setBusy(true)
        try {
          const raw = await file.text()
          if (run !== sequence.current) return
          const data = JSON.parse(raw.replace(/^\uFEFF/, ''))
          const entries = Array.isArray(data?.hk4e) ? data.hk4e.filter(p => String(p?.uid) === target.uid) : []
          if (entries.length !== 1 || !Array.isArray(entries[0].list) || !['v4.0', 'v4.1', 'v4.2'].includes(data?.info?.version)) throw new Error()
          const { uid, timezone, list } = entries[0]
          const rows = list.map(({ id, item_id, gacha_type, uigf_gacha_type, name, rank_type, time }) =>
            ({ id, item_id, gacha_type, uigf_gacha_type, name, rank_type, time }))
          const result = await call('preview', { rosterId: snapshot.rosterId, version: data.info.version, entry: { uid, timezone, list: rows } })
          if (run === sequence.current) setPreview(result)
        } catch (error) { if (run === sequence.current) fail(error) }
        finally { if (run === sequence.current) setBusy(false) }
      }

      async function save(clear) {
        if (locked || busy || !target || (clear ? !clearing : !preview || !canImport)) return
        const run = ++sequence.current
        // Leaving cancels the follow-up read, not the write. Keep rows readable on failure.
        setBusy(true); setFeedback(null); setPreview(null); setClearing(false)
        try {
          if (clear) await call('clear', { uid: target.uid, region: target.region })
          else await call('import', { rosterId: snapshot.rosterId, previewId: preview.previewId })
          if (run === sequence.current) await load(clear ? bound : target, { page: 0 }, clear ? 'wishErased' : 'wishSaved', clear && profiles.length > 0)
        } catch (error) { if (run === sequence.current) fail(error) }
        finally { if (run === sequence.current) setBusy(false) }
      }

      const stats = view?.stats
      const metric = (name, value) => h('div', { className: 'mys-gs-block', key: name }, name, h('strong', { className: 'mys-gs-number' }, value))
      const poolName = code => t(`wish${code === '400' ? '301' : code}`)
      const draw = row => h('div', { className: 'mys-wish-row', key: row.id, 'data-stars': row.star },
        h('time', null, row.time), h('span', null, row.star ? `${row.star}★` : '—'), h('strong', null, row.name || `ID ${row.item}`), h('span', null, poolName(row.type)))
      const records = theme === 'breeze' ? 'mys-wish-timeline' : theme === 'starlight' ? 'mys-wish-cards' : 'mys-wish-records'
      const inactive = busy || locked
      const change = patch => void load(target, { ...filter, page: 0, ...patch })
      return h('div', { className: 'mys-wishes' },
        h('section', { className: 'mys-wish-source' },
          h('div', { className: 'mys-plan-head' }, h('h2', null, t('wishLocal')),
            profiles.length && target ? gameSelect(t('wishLocal'), profileKey(target), profiles.map(p => [profileKey(p), `${p.region} · UID ${p.uid}`]),
              id => !inactive && load(profiles.find(p => profileKey(p) === id), { page: 0 }))
              : bound ? h(Button, { size: 'sm', disabled: inactive, onClick: () => load(bound, filter, null, true) }, t('wishChoose')) : null),
          canImport && h('label', { className: 'mys-plan-head' }, t('wishFile'), h('input', { type: 'file', accept: '.json,application/json', disabled: inactive, onChange: chooseFile })),
          h('div', { className: 'mys-card-desc' }, t(canImport ? 'wishHelp' : 'wishFirst'))),
        preview ? h('div', { className: 'mys-gs-block' }, fill(t('wishPreview'), preview.counts), h('div', { className: 'mys-roster-tools' },
          h(Button, { variant: 'primary', disabled: inactive || !preview.counts.added, onClick: () => save(false) }, t('wishConfirm')),
          h(Button, { onClick: () => setPreview(null) }, t('wishCancel')))) : null,
        busy || feedback ? h('div', { role: 'status', className: 'mys-gs-block' }, t(busy ? 'wishLoading' : feedback)) : null,
        !stats?.total ? (!busy && !feedback ? t('wishEmpty') : null) : h(React.Fragment, null,
          h('div', { className: 'mys-plan-head mys-card-desc' }, t('wishScope'), stats.from && stats.to && h('span', null, `${stats.from} – ${stats.to}`)),
          h('div', { className: 'mys-gs-summary' }, metric(t('wishTotal'), stats.total), metric('5★', stats.five), metric('4★', stats.four)),
          stats.unknown ? h('div', { className: 'mys-card-desc' }, fill(t('wishUnknown'), { n: stats.unknown })) : null,
          h('div', { className: 'mys-gs-stats' }, Object.entries(stats.pools).map(([code, n]) => metric(poolName(code), n))),
          stats.latest ? h('div', { className: 'mys-gs-block' }, t('wishLatest'), draw(stats.latest)) : null,
          h('div', { className: 'mys-roster-tools mys-catalog-filters' }, gameSelect(t('wishPool'), filter.pool ?? '', [['', t('wishPool')], ...wishPools.map(c => [c, poolName(c)])], pool => change({ pool })),
            gameSelect(t('gsRarity'), filter.star ?? '', [['', t('gsAllStars')], ['5', '5★'], ['4', '4★'], ['3', '3★']], star => change({ star }))),
          wishIntervals(t, view.fiveIntervals, poolName, theme),
          h('h2', null, t('wishRecords')),
          h('div', { className: records }, view.rows.length ? view.rows.map(draw) : t('gsNoMatch')),
          h('div', { className: 'mys-plan-head' },
            h(Button, { size: 'sm', disabled: !view.page || busy, onClick: () => change({ page: view.page - 1 }) }, t('wishPrev')),
            `${view.page + 1} / ${view.pages}`,
            h(Button, { size: 'sm', disabled: view.page + 1 >= view.pages || busy, onClick: () => change({ page: view.page + 1 }) }, t('wishNext'))),
          h('div', { className: 'mys-roster-tools' }, clearing ? h('strong', { role: 'alert' }, `${target.region} · UID ${target.uid}`) : null,
          h(Button, { size: 'sm', variant: 'danger', disabled: inactive,
            onClick: () => { if (clearing) return save(true); setClearing(true); setPreview(null) } }, t(clearing ? 'wishSure' : 'wishClear')),
          clearing ? h(Button, { size: 'sm', onClick: () => setClearing(false) }, t('wishCancel')) : null)))
    }

    // A known piece can stay in the catalog without carrying any rolls to compare.
    const readableRoll = stat => Number.isFinite(stat?.value) || /[0-9０-９]/u.test(stat?.raw ?? '')
    const gameComparable = gear => readableRoll(gear?.main) || Boolean(gear?.subs?.some(readableRoll))

    // Only this snapshot's normalized detail batch, including a retained batch.
    function gameChoices({ characters, details }, heroId, pos) {
      if (!Number.isInteger(pos) || pos < 1 || pos > 6 || !characters.some(hero => hero.id === heroId)) return []
      const slots = new Map(details.map(row => [row.id, row.slots[pos - 1]]))
      const current = slots.get(heroId)
      if (current !== null && (current?.pos !== pos || !gameComparable(current))) return []
      return characters.flatMap(({ id }) => {
        const gear = slots.get(id)
        return id !== heroId && gear?.pos === pos && gameComparable(gear) ? [{ ownerId: id, gear }] : []
      })
    }

    const sameGameStat = (a, b) => a.key === b.key && a.unit === b.unit
    // Keep the original Stat objects (names and raw displays) aligned with statDiff().subs.
    function gameSubPairs(current, candidate) {
      const remaining = [...(candidate?.subs ?? [])]
      const pairs = (current?.subs ?? []).map(a => {
        const i = remaining.findIndex(b => sameGameStat(a, b))
        return [a, i < 0 ? null : remaining.splice(i, 1)[0]]
      })
      return pairs.concat(remaining.map(b => [null, b]))
    }

    function statDiff(current, candidate) {
      function places(n) {
        const [digits, exponent = 0] = String(n).split('e')
        return Math.max(0, (digits.split('.')[1]?.length ?? 0) - exponent)
      }
      const valid = stat => (stat?.unit === 'flat' || stat?.unit === 'percent') && Number.isFinite(stat.value)
      function row(a, b, fillZero = false, conflict = false) {
        const key = a?.key ?? b?.key ?? null
        const unit = a && b && a.unit !== b.unit ? null : (a ?? b)?.unit ?? null
        const before = !a && fillZero ? 0 : a?.value ?? null
        const after = !b && fillZero ? 0 : b?.value ?? null
        const comparable = !conflict && (fillZero || (a && b && sameGameStat(a, b) && valid(a) && valid(b)))
        const precision = comparable ? Math.max(places(before), places(after)) : null
        const delta = precision !== null && precision <= 100 ? Number((after - before).toFixed(precision)) : null
        return { key, before, after, delta, unit }
      }
      const pairs = gameSubPairs(current, candidate)
      const stats = pairs.map(([a, b]) => a ?? b)
      const duplicates = stats.map((stat, i) => stats.some((other, j) => i !== j && sameGameStat(stat, other)))
      // Older snapshots could claim complete substats even with an unknown main.
      const complete = current?.subsComplete && candidate?.subsComplete && valid(current.main) && valid(candidate.main)
        && !duplicates.includes(true)
        && pairs.every(([a, b]) => (!a || valid(a)) && (!b || valid(b)))
      // Opposing unmatched units (including PEN vs PEN Ratio) aren't absent stats.
      const family = stat => stat.key === 'penRatio' ? 'pen' : stat.key
      const subs = pairs.map(([a, b], i) => {
        const missing = complete && (!a || !b) && !pairs.some(([x, y], j) =>
          (a ? !x : !y) && family(stats[j]) === family(stats[i]))
        return row(a, b, missing, duplicates[i])
      })
      return { main: row(current?.main, candidate?.main), subs }
    }

    function setDiff(game, slots, candidate) {
      const unknown = { known: false, lost: [], gained: [], kept: [] }
      const pos = candidate?.pos
      if (!candidate?.setId || !Number.isInteger(pos) || pos < 1 || pos > 6 || !['starrail', 'zzz'].includes(game)) return unknown
      const positions = game === 'zzz' ? [1, 2, 3, 4, 5, 6] : pos <= 4 ? [1, 2, 3, 4] : [5, 6]
      const group = positions.map(p => slots?.[p - 1])
      if (group.some((item, i) => item !== null && (!item?.setId || item.pos !== positions[i]))) return unknown

      // The planar group has only two slots, so it can never activate a four-piece tier.
      function tiers() {
        const counts = new Map(), active = []
        for (const item of group) {
          if (!item) continue
          const n = (counts.get(item.setId) ?? 0) + 1
          counts.set(item.setId, n)
          if (n === 2 || n === 4) active.push(`${item.setId}:${n}`)
        }
        return active.sort()
      }
      const before = tiers()
      group[positions.indexOf(pos)] = candidate
      const after = tiers()
      return { known: true, lost: before.filter(key => !after.includes(key)), gained: after.filter(key => !before.includes(key)),
        kept: before.filter(key => after.includes(key)) }
    }

    const gameTarget = profile => profile ? `${profile.region}:${profile.uid}` : ''
    const zzzDetailReasons = new Set(['LIST-MISSING', 'LIST-FORMAT', 'LIST-EMPTY', 'LIST-MULTIPLE', 'AGENT-ID', 'AGENT-MISMATCH',
      'DISC-LIST', 'DISC-SLOT', 'DISC-ID', 'DISC-MAIN', 'DISC-SUB', 'DISC-RARITY', 'DISC-LEVEL', 'SKILL-LIST', 'SKILL-DUP',
      'SKILL-LEVEL', 'PANEL', 'WEAPON-ID', 'WEAPON-STAR', 'WEAPON-RARITY', 'EMPTY', 'CONTRACT'])
    const gameVerifyStages = { record: 'gameVerifyRecord', create: 'gameVerifyCreate', verify: 'gameVerifyRejected', resume: 'gameVerifyResume' }
    const gameErrors = {
      'binding-verification': 'rosterBindingVerify', 'invalid-proof': 'rosterProof', 'widget-failed': 'gameVerifyFailed',
      'challenge-expired': 'gameVerifyExpired', 'challenge-stale': 'rosterMissing', 'challenge-used': 'rosterUsed', 'challenge-cancelled': 'rosterCancelled',
      'roster-stale': 'gsStale', verification: 'gameVerification', 'rate-limit': 'gameRate', invalid: 'gameInvalid',
      'no-role': 'gameNoRole', unbound: 'gameUnbound', private: 'gamePrivate', 'roster-storage': 'gsStorage',
      login: 'rosterExpired', 'account-changed': 'rosterChanged', busy: 'rosterWait',
    }
    function invalidGameReply() { throw Object.assign(new Error(), { code: 'invalid' }) }
    function boundRecords(records, profiles, target) {
      const bound = new Set(profiles.map(gameTarget))
      return { profiles, target: bound.has(target) ? target : '', snapshots: new Map([...records.snapshots].filter(([id]) => bound.has(id))) }
    }
    const gameSnapshot = data => data.unsaved ? { ...data.snapshot, unsaved: true } : data.snapshot
    function gameStats(t, pages, { characters, details }, changePage) {
      // An explicit empty slot counts as zero. Unknown slots and missing rows do not.
      const known = items => items.filter(item => item && item !== 'unknown').length ||
        (details.length === characters.length && items.every(item => item !== undefined && item !== 'unknown') ? 0 : '—')
      const metric = (role, value) => h('button', { type: 'button', onClick: () => changePage(pages[role]) },
        h('span', null, navIcon(role, 16), fill(t(role === 'heroes' ? 'gameSynced' : 'gameKnown'), { kind: t(pages[role]) })),
        h('strong', null, value))
      return h('div', { className: 'mys-profile-stats' }, metric('heroes', characters.length), metric('weapons', known(details.map(d => d.weapon))),
        metric('gear', known(details.flatMap(d => d.slots))))
    }

    function gameRecord(t, snapshot) {
      const { syncedAt, detailTime, previous, characters, details } = snapshot
      const time = value => new Date(value).toLocaleString(t('dateLocale'), { hour12: false })
      return h('div', { className: 'mys-profile-record' },
        h('div', null, fill(t('rosterTime'), { at: time(syncedAt) })),
        h('div', null, previous && `${t('gsPrevious')} · `, fill(t('gameCoverage'), { n: details.length, total: characters.length }),
          detailTime != null && ` · ${fill(t('gsDetailsTime'), { at: time(detailTime) })}`))
    }

    // Navigation is local to this exact snapshot. A saved origin describes the
    // entry button, never the trainee or candidate currently being inspected.
    function useGameBrowse(snapshot, page, pages, changePage) {
      const [state, setState] = useState({})
      const root = useRef(null), live = useRef(null), focus = useRef(null), dialog = useRef(null)
      const view = state.snapshot === snapshot ? state : { snapshot }
      const { origin, hero, filters = {} } = view
      const choosing = page === pages.training && view.choosing
      React.useLayoutEffect(() => {
        if (state.snapshot !== snapshot) setState({ snapshot })
        else if (page !== pages.training && (origin || view.selection || view.choosing || (hero && page !== pages.heroes))) {
          setState({ snapshot, filters, hero: page === pages.heroes ? hero : null })
        }
      }, [snapshot, page])
      React.useLayoutEffect(() => {
        live.current = update
        return () => { live.current = null }
      })
      useEffect(() => {
        const popup = dialog.current
        if (!choosing || !popup) return
        popup.showModal()
        popup.querySelector('input')?.focus()
        return () => popup.close()
      }, [choosing, snapshot])
      useEffect(() => {
        const target = focus.current
        focus.current = null
        if (!target || target.snapshot !== snapshot || target.page !== page) return
        if (target.picker) {
          // The container may have widened while the native picker was open.
          for (const selector of ['.mys-training-switch', '.mys-trainee[aria-pressed="true"]', '.mys-training-picker input']) {
            const control = root.current?.querySelector(selector)
            if (!control?.getClientRects().length) continue
            control.focus()
            if (document.activeElement === control) break
          }
        } else if (target.attribute) {
          const buttons = root.current?.querySelectorAll(`[data-${target.attribute}]`) ?? []
          Array.from(buttons).find(b => b.dataset[target.attribute] === target.key)?.focus()
        } else root.current?.querySelector(target.selector)?.focus()
      })
      function update(patch, next = page, target) {
        if (live.current !== update) return
        setState({ ...view, ...patch })
        if (target) focus.current = { ...target, snapshot, page: next }
        if (next !== page) { live.current = null; changePage(next) }
      }
      function openHero(id, entry = id) {
        update({ hero: { id, from: page, entry } }, pages.heroes, { selector: '.mys-game-back' })
      }
      function closeHero() {
        update({ hero: null }, hero.from, { attribute: 'wearer', key: hero.entry })
      }
      function openTraining(id, pos) {
        update({ selection: { id, pos }, origin: { page, id, pos } }, pages.training, { selector: '.mys-training-back' })
      }
      function returnFromTraining() {
        update({ selection: null, origin: null }, origin.page, { attribute: 'equipped', key: `${origin.id}:${origin.pos}` })
      }
      function closePicker(id) {
        update({ choosing: false, ...(id && { selection: { id } }) }, page, choosing && { picker: true })
      }
      // Invalidate before the new selection/batch commits, not just on unmount.
      function invalidate() { live.current = null; focus.current = null }
      const filter = filters[page] ?? {}
      const filterBy = (key, value) => update({ filters: { ...filters, [page]: { ...filter, [key]: value } } })
      return { root, view, update, filter, filterBy, openHero, closeHero, openTraining, returnFromTraining, dialog, closePicker, invalidate }
    }

    const gamePositions = [1, 2, 3, 4, 5, 6]
    const gameWorn = item => !!item && item !== 'unknown'
    const gameSlot = (t, game, n) => game === 'zzz' ? fill(t('zzSlot'), { n }) : t(`srSlot${n}`)
    const gameSet = (t, item) => item.setName ?? (item.setId ? fill(t('gameSetId'), { id: item.setId }) : '—')
    const gameEmptySlot = (t, item) => item === null ? t('gsNoGear') : '—'
    const gameNumber = (value, unit) => value == null ? '—' : `${value}${unit === 'percent' ? '%' : ''}`
    function gameStatName(t, stat) {
      // Unknown or conflicting labels are evidence, not safe translation keys.
      if (stat?.name && (!stat.unit || t('dateLocale') === 'zh-CN')) return stat.name
      const key = `gameStat_${stat?.key}`
      return Object.hasOwn(zh, key) ? t(key) : stat?.name ?? '—'
    }
    const gameStatText = (t, stat) => stat ? `${gameStatName(t, stat)} ${stat.raw ?? gameNumber(stat.value, stat.unit)}` : '—'
    const gamePerson = (t, game) => t(game === 'zzz' ? 'zzPerson' : 'srPerson')
    const gameHint = (t, game, key) => h('div', { className: 'mys-card-desc', role: 'status' },
      key && fill(t(key), { kind: gamePerson(t, game) }), ' ', t('gsRefreshHint'))

    function gameNames(characters) {
      const counts = new Map()
      for (const { name } of characters) counts.set(name, (counts.get(name) ?? 0) + 1)
      return new Map(characters.map(({ id, name }) => [id, counts.get(name) > 1 ? `${name} · ${id}` : name]))
    }

    function gameSearch({ t, filter, filterBy }, kind) {
      const label = fill(t('gameSearch'), { kind })
      return h('input', { className: 'mys-input', type: 'search', 'aria-label': label, placeholder: label,
        value: filter.search ?? '', onChange: e => filterBy('search', e.target.value) })
    }

    const gameAllLabels = { gameAttribute: 'gameAllAttributes', srRole: 'srAllPaths', zzRole: 'zzAllRoles',
      gsRarity: 'gsAllStars', zzRarity: 'zzAllRarities', gsLevel: 'gsAllLevels' }
    function gameFacet({ t, filter, filterBy }, key, title, rows, identify, describe) {
      const value = row => String(identify(row) ?? '')
      const options = new Map([['', gameAllLabels[title] ? t(gameAllLabels[title]) : `${t('gsAny')} · ${t(title)}`]])
      for (const row of rows) {
        const id = value(row)
        if (!options.has(id)) options.set(id, describe(row))
      }
      const control = gameSelect(t(title), filter[key] ?? '', [...options], next => filterBy(key, next))
      return { control, matches: row => !filter[key] || filter[key] === value(row) }
    }

    const gameRarity = item => item.rarity == null ? '—' : typeof item.rarity === 'number' ? `${item.rarity}★` : item.rarity
    const gameLevel = item => item.level == null ? '—' : `${item.pos ? '+' : 'Lv. '}${item.level}`
    const gameMatches = (item, filter) => (item.name ?? '').toLowerCase().includes((filter.search ?? '').trim().toLowerCase())
    const gameStars = (ctx, items) => gameFacet(ctx, 'rarity', ctx.game === 'zzz' ? 'zzRarity' : 'gsRarity', items, c => c.rarity, gameRarity)

    function gameGear(ctx, owner, item, detail) {
      const { game, theme, t, openTraining, openHero } = ctx
      const slot = item.pos && gameSlot(t, game, item.pos), name = ctx.names.get(owner.id)
      const comparable = slot && gameComparable(item)
      const entry = `${owner.id}:${item.pos ?? 'w'}`
      const info = slot ? [slot, gameSet(t, item)] : [fill(t(game === 'zzz' ? 'zzRefine' : 'srRefine'), { n: item.refinement ?? '—' })]
      return h('div', { key: entry, className: `mys-gs-block mys-gear-${theme === 'compact' ? 'line' : 'card'}`, 'data-stars': item.rarity },
        h('div', { className: 'mys-gs-item' }, gameIcon(item), h('div', { className: 'mys-character-info' },
          h('strong', null, item.name ?? '—'), [gameRarity(item), gameLevel(item), ...info].join(' · '))),
        slot && (item.main || item.subs?.length > 0) && gameRolls(t, item),
        slot && !comparable && gameHint(t, game, 'gameNoRolls'),
        comparable && h('div', { className: 'mys-plan-head' }, h(Button, { size: 'sm', 'data-equipped': entry,
          'aria-label': fill(t('gameEntry'), { name, slot }), onClick: () => openTraining(owner.id, item.pos) }, t('gameCompare'))),
        !detail && h('div', { className: 'mys-gear-owner' }, theme !== 'compact' && gameIcon(owner),
          h(Button, { size: 'sm', 'data-wearer': entry, onClick: () => openHero(owner.id, entry) }, fill(t('gsOwner'), { name }))))
    }

    function gameEquipment(ctx) {
      const { t, game, page, pages, filter, snapshot, details } = ctx
      const weapons = page === pages.weapons
      let missing = false
      const rows = snapshot.characters.flatMap(owner => {
        const detail = details.get(owner.id), gear = weapons ? [detail?.weapon] : detail?.slots ?? []
        if (!detail || gear.some(item => item === undefined || item === 'unknown')) missing = true
        return gear.filter(gameWorn).map(item => ({ owner, item }))
      })
      const items = rows.map(row => row.item)
      const facets = weapons ? [gameStars(ctx, items)] : [
        gameFacet(ctx, 'set', 'gsSet', items, a => a.setId ?? '?', a => a.setId ? gameSet(t, a) : t('gsUnknown')),
        gameFacet(ctx, 'pos', 'gsSlot', items, a => a.pos, a => gameSlot(t, game, a.pos)),
        gameFacet(ctx, 'main', 'gameMain', items, a => a.main?.unit ? `${a.main.key}:${a.main.unit}` : '?', a => {
          if (!a.main?.unit) return t('gsUnknown')
          const label = gameStatName(t, a.main)
          return a.main.unit === 'percent' ? `${label.replace(/百分比$/, '')}%` : label
        }),
      ]
      const shown = rows.filter(({ item }) => gameMatches(item, filter) && facets.every(f => f.matches(item)))
      function group(list, title) {
        return list.length ? h(React.Fragment, null, title && h('h3', null, t(title)),
          h('div', { className: 'mys-gs-grid' }, list.map(({ owner, item }) => gameGear(ctx, owner, item)))) : null
      }
      return h(React.Fragment, null, h('div', { className: 'mys-catalog-title' }, h('h2', null, t(page)),
        rows.length > 0 && catalogCount(t, 'gearCount', shown.length, rows.length)),
      h('div', { className: 'mys-roster-tools mys-catalog-filters' },
        h('div', { className: 'mys-card-desc' }, t('gsGearHint'), missing && h('div', null, t('gsRefreshHint'))),
        items.length > 0 && h(React.Fragment, null, weapons && gameSearch(ctx, t(page)), ...facets.map(f => f.control))),
      !rows.length ? !missing && t('gsGearEmpty') : !shown.length ? t('gsNoMatch') : weapons || game === 'zzz' ? group(shown) :
        h(React.Fragment, null, group(shown.filter(r => r.item.pos <= 4), 'srCavern'), group(shown.filter(r => r.item.pos > 4), 'srPlanar')))
    }

    const gameTerm = (t, value) => Object.hasOwn(zh, `gameTerm_${value}`) ? t(`gameTerm_${value}`) : value ?? '—'
    const gameHeroInfo = (t, c) => [gameTerm(t, c.element), gameTerm(t, c.role), gameRarity(c), gameLevel(c)].join(' · ')

    function gamePanel(t, game, data) {
      const core = ['hp', 'atk', 'def', 'cr', 'cd', ...(game === 'zzz'
        ? ['impact', 'proficiency', 'mastery', 'penRatio', 'energy'] : ['spd', 'break', 'hit', 'er'])]
      const stats = new Map(core.map(key => [key, { key }]))
      for (const stat of data?.panel ?? []) stats.set(stat.key, stat)
      return h('div', { className: 'mys-gs-panel' }, h('div', { className: 'mys-stat-head' }, h('h3', null, t('gamePanel')),
        data?.panel.length > 0 && h('span', { className: 'mys-tag' }, t('gsReported'))),
      h('table', { className: 'mys-art-table' }, h('thead', null, h('tr', null,
        ['gameAffix', 'gameBase', 'gameTotal'].map(key => h('th', { key, scope: 'col' }, t(key))))),
      h('tbody', null, [...stats.values()].map(stat => h('tr', { key: stat.key },
        h('th', { scope: 'row' }, gameStatName(t, stat)),
        h('td', null, gameNumber(stat.base, stat.unit)), h('td', null, gameNumber(stat.final, stat.unit)))))),
      h('small', { className: 'mys-card-desc' }, t('gsStatMissing')))
    }

    const gameSkillLabels = new Map(['srBasic', 'srSkill', 'srTalent', 'srUltimate', 'srMemo',
      'zzBasic', 'zzSpecial', 'zzDodge', 'zzChain', 'zzCore', 'zzAssist'].map(key => [zh[key], key]))

    function gameHeroDetail(ctx, hero) {
      const { t, game, pages, names, details, closeHero } = ctx
      const data = details.get(hero.id), sr = game === 'starrail'
      const missing = !data || data.weapon === undefined || data.slots.includes('unknown')
      return h('section', { className: 'mys-gs-detail' },
        h('div', { className: 'mys-plan-head' }, h(Button, { className: 'mys-game-back', size: 'sm', onClick: closeHero }, t('gsBack'))),
        h('div', { className: 'mys-hero-banner' }, h('div', null, h('h2', null, names.get(hero.id)), gameHeroInfo(t, hero), ' · ',
          fill(t(sr ? 'srRank' : 'zzRank'), { n: hero.rank ?? '—' })), gameIcon(hero)),
        missing && gameHint(t, game, !data && 'gameNoDetail'),
        h('h3', null, t(sr ? 'srSkills' : 'zzSkills')), data?.skills.length ? h('div', { className: 'mys-talent-band' },
          data.skills.map(({ name, level }, i) => h('div', { key: i }, gameSkillLabels.has(name) ? t(gameSkillLabels.get(name)) : name ?? '—',
            h('strong', null, level ?? '—')))) : '—',
        h('div', { className: 'mys-loadout' }, gamePanel(t, game, data),
          h('div', { className: 'mys-gs-detail' }, h('h3', null, t(pages.weapons)),
            data?.weapon ? gameGear(ctx, hero, data.weapon, true) : gameEmptySlot(t, data?.weapon),
            h('h3', null, t(pages.gear)), h('div', { className: 'mys-equipped' }, gamePositions.map(pos => {
              const item = data?.slots[pos - 1]
              return gameWorn(item) ? gameGear(ctx, hero, item, true) :
                h('div', { key: pos, className: 'mys-slot-empty' }, gameSlot(t, game, pos), ' · ', gameEmptySlot(t, item))
            })))))
    }

    function gameHeroes(ctx, current) {
      const { t, game, theme, snapshot, pages, filter, openHero, names } = ctx
      const { characters } = snapshot, kind = gamePerson(t, game)
      const hero = !current && characters.find(c => c.id === ctx.view.hero?.id)
      if (hero) return gameHeroDetail(ctx, hero)
      const facets = [gameFacet(ctx, 'element', 'gameAttribute', characters, c => c.element, c => gameTerm(t, c.element)),
        gameFacet(ctx, 'role', game === 'zzz' ? 'zzRole' : 'srRole', characters, c => c.role, c => gameTerm(t, c.role)),
        gameStars(ctx, characters), gameFacet(ctx, 'level', 'gsLevel', characters, c => c.level, gameLevel)]
      const shown = characters.filter(c => gameMatches(c, filter) && facets.every(f => f.matches(c)))
      const count = catalogCount(t, game === 'zzz' ? 'zzCount' : 'rosterCount', shown.length, characters.length)
      const none = h('div', { role: 'status' }, t('gsNoMatch'))
      if (current) return h('section', { className: 'mys-training-picker', 'aria-label': fill(t('gameHeroes'), { kind }) },
        h('div', { className: 'mys-plan-head' }, h('h2', null, fill(t('gameHeroes'), { kind })), count,
          ctx.view.choosing && h('button', { type: 'button', className: 'mys-training-close', 'aria-label': t(game === 'zzz' ? 'zzClosePicker' : 'gsClosePicker'), onClick: () => ctx.closePicker() }, '×')),
        gameSearch(ctx, t(pages.heroes)),
        h('div', { className: 'mys-roster-tools' }, ...facets.map(f => f.control)),
        h('div', { className: 'mys-trainees' }, !shown.length ? none : shown.map(c => h('button', { className: 'mys-trainee mys-gs-item', type: 'button', key: c.id,
          'aria-label': fill(t('gamePickHero'), { kind, name: names.get(c.id) }), 'aria-pressed': c.id === current.id,
          onClick: () => ctx.closePicker(c.id !== current.id ? c.id : null) }, gameIcon(c), h('span', { className: 'mys-character-info' },
          h('strong', null, names.get(c.id)), gameHeroInfo(t, c))))))
      return h(React.Fragment, null, h('div', { className: 'mys-catalog-title' }, h('h2', null, t(pages.heroes)), count),
        h('div', { className: 'mys-roster-tools mys-catalog-filters' }, gameSearch(ctx, t(pages.heroes)), ...facets.map(f => f.control)),
        !shown.length ? none : h('div', { className: 'mys-roster-grid' }, shown.map(c => {
          const caption = h('span', { className: 'mys-character-info' }, h('strong', null, names.get(c.id)), gameHeroInfo(t, c))
          return h('button', { key: c.id, type: 'button', className: 'mys-character', 'data-stars': c.rarity, 'data-wearer': c.id,
            'aria-label': fill(t('gameViewHero'), { kind, name: names.get(c.id) }), onClick: () => openHero(c.id) }, portraitFrame(c, theme, caption))
        })))
    }

    function gameSetChanges(t, game, slots, gear) {
      const result = setDiff(game, slots, gear)
      if (!result.known) return h('div', { className: 'mys-art-warn' }, t('gameSetUnknown'))
      const names = new Map([...slots, gear].filter(gameWorn).map(item => [item.setId, gameSet(t, item)]))
      const changes = [['gameLost', result.lost], ['gameGained', result.gained], ['gameKept', result.kept]].flatMap(([label, tiers]) => tiers.map(tier => {
        const [id, n] = tier.split(':')
        return h('div', { key: tier }, t(label), ' · ', fill(t('artSet'), { set: names.get(id), n }))
      }))
      return h('div', { className: 'mys-gs-block' }, h('strong', null, t('gameSetChange')), changes.length ? changes : t('gameSetNone'),
        h('small', null, t('gameSetNote')))
    }

    function gameRolls(t, item) {
      return h(React.Fragment, null, h('strong', null, gameStatText(t, item.main)),
        h('div', { className: 'mys-gs-sub' }, item.subs.length ? item.subs.map((s, i) => h('span', { key: i }, gameStatText(t, s))) : '—'))
    }

    function gameDeltas(t, current, gear) {
      const { main, subs } = statDiff(current, gear)
      function row(key, title, a, b, { before, after, delta, unit }) {
        const signed = delta == null ? '—' : `${delta > 0 ? '+' : ''}${delta}`
        return h('tr', { key }, h('th', { scope: 'row' }, title),
          h('td', null, a ? gameStatText(t, a) : gameNumber(before, unit)),
          h('td', null, b ? gameStatText(t, b) : gameNumber(after, unit)),
          h('td', { 'data-sign': delta > 0 ? 'up' : delta < 0 ? 'down' : undefined },
            delta != null && unit === 'percent' ? fill(t('gamePoints'), { n: signed }) : signed))
      }
      return h('table', { className: 'mys-art-table', 'aria-label': t('gsCompare') }, h('thead', null, h('tr', null,
        ['gameAffix', 'artNow', 'artNext', 'artDelta'].map(key => h('th', { key, scope: 'col' }, t(key))))),
      h('tbody', null, row('main', t('gameMain'), current.main, gear.main, main),
        gameSubPairs(current, gear).map(([a, b], i) => row(i, t('artSub'), a, b, subs[i]))))
    }

    function gameComparison({ t, game, names }, slots, current, candidate) {
      const gear = candidate?.gear
      const summary = (label, item) => h('div', { className: 'mys-gs-block' }, h('strong', null, t(label)),
        item ? `${item.name ?? '—'} · ${gameSet(t, item)}` : gameEmptySlot(t, item),
        item && !(current && gear) && gameRolls(t, item))
      return h('div', { className: 'mys-gs-block', 'aria-live': 'polite' },
        h('div', { className: 'mys-art-duo' }, summary('artNow', current), gear && summary('artNext', gear)),
        gear && fill(t('gsOwner'), { name: names.get(candidate.ownerId) }),
        current && gear && gameDeltas(t, current, gear), gear && gameSetChanges(t, game, slots, gear))
    }

    function gameTraining(ctx) {
      const { t, game, snapshot, details, pages, view, update, returnFromTraining } = ctx
      const { origin, selection } = view, { characters } = snapshot
      const owner = characters.find(c => c.id === selection?.id) ?? characters.find(c => details.get(c.id)?.slots.some(gameComparable)) ?? characters[0]
      const slots = details.get(owner.id)?.slots, pos = selection?.pos ?? slots?.find(gameComparable)?.pos ?? slots?.find(gameWorn)?.pos ?? 1
      const item = slots?.[pos - 1], choices = gameChoices(snapshot, owner.id, pos)
      const missing = !slots ? 'gameNoDetail' : !gameWorn(item) ? 'gameNoSlot' : 'gameNoRolls'
      function noCandidates() {
        const otherWorn = characters.some(c => c.id !== owner.id && gameWorn(details.get(c.id)?.slots[pos - 1]))
        return otherWorn ? gameHint(t, game, 'gameNoRolls') : t('gameNone')
      }
      const candidate = choices.find(c => c.ownerId === selection?.candidateOwnerId)
      const name = id => ctx.names.get(id)
      const picker = gameHeroes(ctx, owner), close = () => ctx.closePicker()
      const switchLabel = t(game === 'zzz' ? 'zzSwitchHero' : 'gsSwitchHero')
      return h('div', { className: 'mys-training' }, view.choosing ? h('dialog', { className: 'mys-dialog mys-training-dialog', ref: ctx.dialog,
        'aria-label': fill(t('gameHeroes'), { kind: gamePerson(t, game) }), onCancel: close, onClick: e => { if (e.target === e.currentTarget) close() },
        onKeyDown: e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close() } } }, picker) : picker,
      h('section', { className: 'mys-art' },
        origin && h(Button, { className: 'mys-training-back', size: 'sm', onClick: returnFromTraining },
          origin.page === pages.heroes ? fill(t('gameHeroBack'), { kind: gamePerson(t, game) }) : fill(t('gameBack'), { kind: t(origin.page) })),
        h('div', { className: 'mys-art-head mys-training-head mys-profile' }, gameIcon(owner), h('div', { className: 'mys-identity' }, h('h2', null, name(owner.id))),
          h('div', { className: 'mys-training-meta' }, gameHeroInfo(t, owner)), h('div', { className: 'mys-switcher' },
            h('button', { type: 'button', className: 'mys-training-switch', 'aria-label': switchLabel, 'aria-haspopup': 'dialog',
              onClick: () => update({ choosing: true }) }, switchLabel, navIcon('down', 15)))),
        h('div', { className: 'mys-optimization' }, h('div', { className: 'mys-art-slots mys-six-slots' }, gamePositions.map(n => {
          const slot = slots?.[n - 1], label = gameSlot(t, game, n)
          return h('button', { key: n, type: 'button', className: 'mys-gs-block', 'aria-label': label, 'aria-pressed': pos === n,
            onClick: () => update({ selection: { id: owner.id, pos: n } }) }, h('span', { className: 'mys-gs-item' }, gameWorn(slot) && gameIcon(slot),
          h('span', { className: 'mys-character-info' }, h('strong', null, label), gameWorn(slot) ? gameSet(t, slot) : gameEmptySlot(t, slot))))
        })),
        item !== null && !gameComparable(item) ? gameHint(t, game, missing) : h('div', { className: 'mys-art-body' },
          h('aside', { className: 'mys-gs-block' }, h('h3', null, fill(t('artCandidates'), { n: choices.length })),
            !choices.length ? noCandidates() : h('div', { className: 'mys-art-list' }, choices.map(c => h('button', { key: c.ownerId, type: 'button',
              className: 'mys-gs-block', 'aria-pressed': c === candidate, 'aria-label': fill(t('artPick'), { name: name(c.ownerId) }),
              onClick: () => update({ selection: { id: owner.id, pos, candidateOwnerId: c.ownerId } }) },
            h('strong', null, name(c.ownerId)), h('span', null, gameSet(t, c.gear)), h('span', null, gameStatText(t, c.gear.main)))))),
          gameComparison(ctx, slots, item, candidate)))))
    }

    function gamePage(ctx) {
      const { t, game, page, pages, changePage, snapshot, theme } = ctx
      if (!snapshot.characters.length) return gameHint(t, game, 'gameNoPeople')
      if (page !== pages.overview) {
        const data = { ...ctx, details: new Map(snapshot.details.map(d => [d.id, d])), names: gameNames(snapshot.characters) }
        if (page === pages.heroes) return gameHeroes(data)
        if (page === pages.training) return gameTraining(data)
        return gameEquipment(data)
      }
      return h('section', { className: 'mys-profile-panel mys-preview' },
        h('div', { className: 'mys-plan-head' }, h('h2', null, t(game === 'zzz' ? 'zzPreview' : 'gsPreview')),
          h('button', { type: 'button', className: 'mys-profile-link', onClick: () => changePage(pages.heroes) }, t(game === 'zzz' ? 'zzShowAll' : 'gsShowAll'))),
        h('div', { className: 'mys-roster-preview' }, snapshot.characters.slice(0, 6).map(hero => {
          const caption = h('span', { className: 'mys-character-info' }, h('strong', null, hero.name), hero.level != null && `Lv. ${hero.level}`)
          return h('div', { className: 'mys-character', key: hero.id }, portraitFrame(hero, theme, caption))
        })))
    }

    function gameProgress(t, busy) {
      const { processed, total, saving } = busy
      const progress = total ? fill(t('gameProgress'), busy) : ''
      const label = saving ? [t('gsSaving'), progress].filter(Boolean).join(' · ') : progress || t(busy.renew ? 'gsRenewing' : 'rosterBusy')
      return h('div', { className: 'mys-game-progress' }, h('span', { role: 'status' }, label),
        h('progress', { role: 'progressbar', 'aria-label': label, value: processed, max: total,
          'aria-valuenow': processed, 'aria-valuemax': total }))
    }

    function GameRoster({ game, t, page, changePage, accountRevision, running, refresh, theme, onProtectedChange, onSyncChange }) {
      const [records, setRecords] = useState(null)
      const [issue, setIssue] = useState(null)
      const [busy, setBusy] = useState(null)
      // A list-only grant belongs to that in-memory snapshot, never to a restored copy.
      const grants = useRef(new WeakMap()), syncRun = useRef(null), activeAction = useRef(null)
      const header = useRef(null), focusAction = useRef(false)
      const updates = usePopupMenu()
      const pages = journalPages[game], overview = page === pages.overview, training = page === pages.training
      const { profiles = [], target = '', snapshots } = records ?? {}
      const profile = profiles.find(p => gameTarget(p) === target)
      const snapshot = snapshots?.get(target)
      const browse = useGameBrowse(snapshot, page, pages, changePage)
      const restoring = !records && !issue
      const locked = !records || !!busy
      const disabled = locked || running || (profiles.length > 0 && !profile)
      useThemeProtection(!!busy, onProtectedChange)
      React.useLayoutEffect(() => { updates.setOpenAt(null) }, [page, target, running, busy])
      // A click can be delivered twice or after its original render has gone away.
      React.useLayoutEffect(() => {
        activeAction.current = locked ? null : syncGame
        return () => { activeAction.current = null }
      })
      // Restore focus only when the action just replaced the focused control.
      useEffect(() => {
        if (!focusAction.current) return
        focusAction.current = false
        if (document.activeElement && document.activeElement !== document.body) return
        header.current?.querySelector(!busy && profiles.length && !target ? 'select:enabled' : 'button:enabled')?.focus()
      })

      async function request(action, body) {
        const data = await postJson(`${game}/${action}`, { accountRevision, ...body })
        if (data?.ok !== true || data.game !== game || data.accountRevision !== accountRevision) invalidGameReply()
        return data
      }
      function reconcileBindings(bound) {
        if (!bound.some(p => gameTarget(p) === target)) browse.invalidate()
        setRecords(prev => {
          const profiles = bound.map(p => prev.profiles.find(old => gameTarget(old) === gameTarget(p)) ?? p)
          return boundRecords(prev, profiles, prev.target)
        })
      }
      function failed(error, run) {
        const code = error?.code
        if (code === 'invalid' && game === 'zzz' && run?.agentNumber) {
          setIssue({ key: 'gameInvalid', agentNumber: run.agentNumber, step: error.detailStep ?? 'zzDetailProgress',
            reason: error.detailReason ?? 'PROGRESS' })
          return
        }
        if (code === 'account-changed') {
          // This keyed view is retired even if the status refresh never returns.
          browse.invalidate()
          activeAction.current = null
          grants.current = new WeakMap()
          setRecords(null)
        } else if (error?.bound) reconcileBindings(error.bound)
        const stageKey = error?.retcode === 10041 ? 'gameAccessLimited' : gameVerifyStages[error?.stage]
        setIssue(error?.stage ? { key: stageKey, retcode: error.retcode } : gameErrors[code] ?? 'gameRequest')
        if (code === 'login' || code === 'account-changed') void refresh()
      }
      React.useLayoutEffect(function restoreSnapshots() {
        let cancelled = false
        void request('snapshots', { action: 'read' }).then(({ profiles, snapshots }) => {
          if (cancelled) return
          setRecords({ profiles, target: profiles.length === 1 ? gameTarget(profiles[0]) : '',
            snapshots: new Map(snapshots.map(item => [gameTarget(item.profile), item])) })
        }).catch(error => {
          if (cancelled) return
          failed(error)
          if (error?.code !== 'account-changed') setRecords({ profiles: [], target: '', snapshots: new Map() })
        })
        return () => {
          cancelled = true
          grants.current = new WeakMap()
          syncRun.current?.cancelCheck?.()
          if (syncRun.current) { syncRun.current = null; onSyncChange(false) }
        }
      }, [game, accountRevision])

      function endRound() {
        syncRun.current = null
        focusAction.current = true
        setBusy(null)
        onSyncChange(false)
      }
      function stopGame() {
        const run = syncRun.current
        if (!run || run !== busy?.run || run.saving) return
        run.cancelCheck?.()
        endRound()
        setIssue(busy.check ? 'rosterCancelled' : 'gsStopped')
      }
      async function readWithCheck(run, action, body) {
        const data = await request(action, body)
        if (!data.challenge) return data
        const { challenge } = data, { challengeId, version, expiresAt, config } = challenge
        if (!validRevision(challengeId)) invalidGameReply()
        const cancel = () => { void request('captcha', { challengeId, action: 'cancel' }).catch(() => {}) }
        if (syncRun.current !== run) { cancel(); return }
        if (action === 'characters' && profiles.length && Array.isArray(data.bound)) reconcileBindings(data.bound)
        if (!['gt3', 'gt4'].includes(version) || !config?.captchaId || (version === 'gt3' && !config.challenge) || !Number.isSafeInteger(expiresAt)) {
          cancel(); invalidGameReply()
        }
        // Keep the caller's stack (including the current agent and cursor) while the user verifies.
        let timer, solving = false, closed = false
        try {
          return await new Promise((resolve, reject) => {
            function abort(code = 'challenge-cancelled') {
              if (closed) return
              closed = true
              cancel()
              reject({ code })
            }
            function expire() {
              const remaining = expiresAt - Date.now()
              if (remaining <= 0) abort('challenge-expired')
              else timer = setTimeout(expire, remaining)
            }
            function submit(id, result) {
              if (closed || solving || syncRun.current !== run || id !== challengeId) return
              if (Date.now() >= expiresAt) return abort('challenge-expired')
              solving = true
              setBusy(progress => ({ ...progress, check: null, solving: true }))
              return request('captcha', { challengeId, action: 'solve', result }).then(reply => {
                if (reply.challenge) return reject({ code: 'verification' })
                resolve(reply)
              }, error => {
                // The solve may not have reached the Host. Never resend its proof.
                if (!closed && (!gameErrors[error?.code] || error.code === 'invalid')) cancel()
                reject(error?.code === 'roster-stale' ? { code: 'challenge-expired' } : error)
              })
            }
            run.cancelCheck = abort
            expire()
            const onError = () => {
              if (!solving) abort(Date.now() >= expiresAt ? 'challenge-expired' : 'widget-failed')
            }
            if (!closed) setBusy(progress => ({ ...progress, check: { challenge, onResult: submit, onError } }))
          })
        } finally {
          closed = true
          clearTimeout(timer)
          run.cancelCheck = null
          if (syncRun.current === run) setBusy(progress => ({ ...progress, check: null, solving: false }))
        }
      }
      async function readList(run, mode, selected) {
        run.agentNumber = null
        const data = await readWithCheck(run, 'characters', { mode, ...(selected && { region: selected.region, uid: selected.uid }) })
        if (syncRun.current !== run) return
        const { profiles, profile, rosterId, cursor } = data
        const id = gameTarget(profile)
        if (!selected && profile === null && profiles.length > 1) {
          setRecords(prev => boundRecords(prev, profiles, ''))
          if (data.unsaved) setIssue('gameCleanup')
          return
        }
        const snapshot = gameSnapshot(data)
        if (!id || (selected && id !== gameTarget(selected)) || !profiles.some(p => gameTarget(p) === id) ||
          gameTarget(snapshot?.profile) !== id || !snapshot.characters?.length) invalidGameReply()
        browse.invalidate()
        setRecords(prev => {
          const records = boundRecords(prev, profiles, id)
          records.snapshots.set(id, snapshot)
          return records
        })
        if (game === 'starrail' && mode === 'list') return
        if (!validRevision(rosterId) || !validRevision(cursor) || data.done !== (game === 'starrail')) invalidGameReply()
        return { rosterId, cursor, snapshot }
      }
      async function readDetails(run, { rosterId, cursor, snapshot }) {
        setBusy({ run, total: snapshot.characters.length, processed: 0, covered: 0 })
        for (let index = 0; index < snapshot.characters.length; index++) {
          run.agentNumber = index + 1
          const result = await readWithCheck(run, 'details', { rosterId, cursor })
          if (syncRun.current !== run) return
          const { total, offset, covered } = result, processed = offset + 1
          if (result.rosterId !== rosterId || !validRevision(result.cursor) || result.cursor === cursor || offset !== index ||
            total !== snapshot.characters.length || result.done !== (processed === total) || !Number.isInteger(covered) || covered < 0 || covered > processed) invalidGameReply()
          run.agentNumber = null
          cursor = result.cursor
          setBusy({ run, total, processed, covered })
        }
        return cursor
      }
      async function syncGame(mode) {
        if (disabled || activeAction.current !== syncGame || syncRun.current) return
        if (!onSyncChange(true)) return
        activeAction.current = null
        const run = { saving: false, mode }
        syncRun.current = run
        focusAction.current = true
        setIssue(null)
        setBusy({ run })
        let handle = mode === 'details' && grants.current.get(snapshot)
        grants.current.delete(snapshot)
        try {
          if (!handle) handle = await readList(run, mode, profile)
          if (!handle || syncRun.current !== run) return
          if (mode === 'list') { grants.current.set(handle.snapshot, handle); return }
          let { cursor } = handle
          if (game === 'zzz') {
            try {
              cursor = await readDetails(run, handle)
            } catch (error) {
              // Only ordinary details can renew. Pin the original server even on a cold start.
              if (error?.code !== 'roster-stale' || syncRun.current !== run) throw error
              setBusy({ run, renew: true })
              handle = await readList(run, mode, handle.snapshot.profile)
              if (!handle || syncRun.current !== run) return
              cursor = await readDetails(run, handle)
            }
          }
          if (syncRun.current !== run) return
          run.saving = true // Once dispatched, finish cannot be undone or retried.
          setBusy(progress => ({ ...progress, saving: true }))
          const result = await request('snapshots', { action: 'finish', rosterId: handle.rosterId, cursor })
          if (syncRun.current !== run) return
          const id = gameTarget(handle.snapshot.profile)
          if (gameTarget(result.snapshot?.profile) !== id || result.snapshot.syncedAt !== handle.snapshot.syncedAt) invalidGameReply()
          browse.invalidate()
          setRecords(prev => ({ ...prev, snapshots: new Map(prev.snapshots).set(id, gameSnapshot(result)) }))
          if (result.retained) setIssue('gsRetained')
        } catch (error) {
          if (syncRun.current === run) failed(error, run)
        } finally {
          if (syncRun.current === run) endRound()
        }
      }

      function choose(value) {
        if (activeAction.current !== syncGame || value === target || !profiles.some(p => gameTarget(p) === value)) return
        activeAction.current = null
        browse.invalidate()
        setIssue(null)
        setRecords({ ...records, target: value })
      }
      const list = () => syncGame('list'), details = () => syncGame('details')
      const controls = busy ? !busy.saving && h(Button, { onClick: stopGame }, t(busy.check ? 'communityVerifyCancel' : 'gsStop')) :
        snapshot ? updateControls(t, updates, snapshot, disabled, false, list, details) :
        h(Button, { disabled, onClick: list }, t('gsUpdate'))
      const region = p => p.regionName || p.region
      const server = profiles.length > 1 || (profiles.length && !target) ? h('select', { className: 'mys-input', value: target, disabled: locked, 'aria-label': t('gameServer'),
        onChange: e => choose(e.target.value) }, h('option', { value: '', disabled: true }, t('rosterChoose')),
        profiles.map(p => h('option', { key: gameTarget(p), value: gameTarget(p) }, gameTarget(p) === target ? region(p) : `${region(p)} · UID ${p.uid}`))) : profile && region(profile)
      return h('section', { ref: browse.root, className: 'mys-page-section mys-gs', 'aria-label': journalLabel(t, game),
        'data-overview': overview, 'data-training': training, 'data-catalog': !overview && !training ? page : undefined },
      h('div', { className: overview ? 'mys-profile' : 'mys-catalog-head' },
        overview && journalArt[theme] && h('div', { className: 'mys-artwork' }, h('img', { alt: '', src: journalArt[theme] })),
        h('div', { className: 'mys-profile-head', ref: header }, h('div', { className: 'mys-identity' },
          h('strong', null, profile?.nickname || journalLabel(t, game)),
          overview && profile?.level != null && h('span', { className: 'mys-rank' }, navIcon('star', 14), fill(t(game === 'zzz' ? 'zzLevel' : 'srLevel'), profile)),
          h('div', null, server, profile && h('span', null, `UID ${profile.uid}`))), controls),
        overview && snapshot && gameStats(t, pages, snapshot, changePage), snapshot && gameRecord(t, snapshot)),
      busy && (busy.solving ? h('div', { role: 'status' }, t('rosterChecking')) : gameProgress(t, busy)),
      busy?.check && h('section', { className: 'mys-banner', 'data-tone': 'warn', 'aria-labelledby': 'mys-game-verify' },
        h('strong', { id: 'mys-game-verify' }, fill(t('gameVerifyTitle'), { game: journalLabel(t, game),
          action: t(busy.run.mode === 'list' ? 'gsUpdate' : 'gsUpdateDetails') })),
        h('div', { role: 'status' }, fill(t('gameVerifyHint'), {
          deadline: new Date(busy.check.challenge.expiresAt).toLocaleTimeString(t('dateLocale'), { hourCycle: 'h23', hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        })),
        h(CaptchaFrame, { key: busy.check.challenge.challengeId, t, ...busy.check })),
      running && !locked && h('div', { role: 'status' }, t('rosterWait')),
      issue && h('div', { role: 'status', className: 'mys-banner', 'data-tone': 'warn' }, t(issue.key ?? issue),
        issue.agentNumber ? fill(t('zzDetailIssue'), { number: issue.agentNumber, step: t(issue.step), reason: issue.reason }) : null,
        issue.retcode != null ? ` (retcode: ${issue.retcode})` : null),
      snapshot?.unsaved && h('div', { role: 'status', className: 'mys-banner', 'data-tone': 'warn' }, t('gameUnsaved')),
      snapshot?.partial && h('div', { role: 'status', className: 'mys-card-desc' }, t('gsPartial')),
      restoring && h('div', { role: 'status' }, t('gsRestore')),
      h('div', { className: 'mys-game-content', 'aria-busy': restoring || !!busy },
        snapshot ? gamePage({ game, t, page, pages, changePage, snapshot, theme, ...browse }) : h('div', { className: 'mys-gs-block' },
          records && !issue && t(profiles.length && !target ? 'rosterChoose' : 'gameEmpty'),
          h('div', { className: 'mys-banner-actions' }, h(Button, { variant: 'primary', disabled, onClick: details }, t('gsUpdateDetails'))))))
    }

    const rosterErrors = {
      'roster-storage': 'gsStorage',
      'roster-stale': 'gsStale',
      verification: 'rosterVerify', login: 'rosterExpired', 'no-role': 'rosterNoRole',
      'binding-verification': 'rosterBindingVerify', 'widget-unavailable': 'rosterUnavailable',
      'verification-failed': 'rosterRejected', 'invalid-proof': 'rosterProof', 'verification-extra': 'rosterExtra',
      'verification-http': 'rosterVerifyHttp', 'verification-response': 'rosterVerifyResponse', 'verification-ticket': 'rosterTicket',
      'challenge-expired': 'rosterSubmitLate', 'challenge-stale': 'rosterMissing',
      'challenge-used': 'rosterUsed', 'challenge-replaced': 'rosterReplaced', 'challenge-cancelled': 'rosterCancelled',
      'account-changed': 'rosterChanged', unbound: 'rosterChanged', private: 'rosterPrivate',
      network: 'rosterNetwork', busy: 'rosterWait',
    }

    function savedRoster({ profile, characters, syncedAt, details, detailTime, previous }) {
      return { profile, characters, syncedAt, detailTime, previous,
        details: detailTime ? new Map(details.map(d => [d.id, previous ? { ...d, previous: true } : d])) : null }
    }

    function GenshinRoster({ t, visible, accountRevision, refresh, running, startLogin, page, changePage, visit, theme, onProtectedChange, onSyncChange }) {
      const [profiles, setProfiles] = useState([])
      const [uid, showUid] = useState('')
      const activeUid = useRef('')
      function setUid(next) { activeUid.current = next; showUid(next) }
      const [snapshot, setSnapshot] = useState(null)
      const snapshots = useRef(new Map())
      const [rarity, setRarity] = useState('')
      const [level, setLevel] = useState('')
      const [sort, setSort] = useState('')
      const [focus, setFocus] = useState(null)
      const roster = useRef(null)
      // A new selection enters the detail; revisiting it via the rail keeps keyboard focus on navigation.
      useEffect(() => {
        if (focus) roster.current?.querySelector('.mys-gs-detail button')?.focus()
      }, [focus])
      const [gearFilters, setGearFilters] = useState({})
      const [selection, setSelection] = useState(null)
      const [origin, setOrigin] = useState(null)
      const [traineeFilters, setTraineeFilters] = useState({})
      const [choosing, setChoosing] = useState(false)
      const returnEntry = useRef(null), dialog = useRef(null), switchHero = useRef(null)
      const training = visible && page === 'gsTraining'
      // WebKit can eagerly fetch even loading=lazy portraits inside a hidden picker.
      React.useLayoutEffect(() => {
        if (!training || !window.IntersectionObserver) return
        const observer = new window.IntersectionObserver(entries => {
          for (const { target, isIntersecting } of entries) if (isIntersecting) {
            observer.unobserve(target)
            target.src = target.dataset.icon
          }
        }, { rootMargin: '128px' })
        for (const image of roster.current.querySelectorAll('img[data-icon]:not([src])')) observer.observe(image)
        return () => observer.disconnect()
      }, [training, snapshot, selection, traineeFilters, choosing])
      // Only explicit equipment entry moves focus. An automatic choice must not take it from the rail.
      React.useLayoutEffect(() => {
        if (!training) {
          if (returnEntry.current) {
            const buttons = roster.current?.querySelectorAll('[data-equipped]') ?? []
            Array.from(buttons).find(b => b.dataset.equipped === returnEntry.current)?.focus()
            returnEntry.current = null
          }
          setOrigin(null)
          setChoosing(false)
        } else if (origin) roster.current?.querySelector('.mys-training-back')?.focus()
      }, [training, origin])
      React.useLayoutEffect(() => {
        const popup = dialog.current, button = switchHero.current
        if (!popup || !choosing) return
        popup.showModal()
        popup.querySelector('input')?.focus()
        return () => { popup.close(); button?.focus() }
      }, [choosing])
      const [busy, setBusy] = useState(false)
      const [issue, showIssue] = useState(null)
      function setIssue(key, retcode) { showIssue(key ? { key, retcode } : null) }
      const [search, setSearch] = useState('')
      const [element, setElement] = useState('')
      const [challenge, setChallenge] = useState(null)
      useThemeProtection(Boolean(challenge), onProtectedChange)
      const updates = usePopupMenu()
      React.useLayoutEffect(() => { updates.setOpenAt(null) }, [visible, visit, uid, running, busy, challenge])
      const [widgetFailed, setWidgetFailed] = useState(false)
      const activeId = useRef(null), syncRun = useRef(null), activeAction = useRef(null)
      React.useLayoutEffect(() => {
        activeAction.current = visible && !busy && !challenge ? syncRoster : null
        return () => { activeAction.current = null }
      })
      React.useLayoutEffect(() => () => {
        if (syncRun.current || activeId.current) onSyncChange(false)
        syncRun.current = null
        activeId.current = null
      }, [visible])
      const restoreState = useRef('idle')
      // Before the first layout effect the bound UID is still unknown. Mounting
      // WishPanel then would query another archive before the final key exists.
      const [restorePhase, setRestorePhase] = useState('idle')
      const restoring = restorePhase === 'loading'
      // Lock before paint, including callbacks captured before the state update.
      React.useLayoutEffect(function restoreSnapshots() {
        if (!visible || restoreState.current === 'ready') return
        let cancelled = false
        restoreState.current = 'loading'
        setRestorePhase('loading')
        void postJson('genshin/snapshots', { accountRevision, action: 'read' }).then(result => {
          if (cancelled) return
          if (result?.ok !== true || result.accountRevision !== accountRevision) throw new Error()
          const loaded = result.snapshots.map(savedRoster)
          snapshots.current = new Map(loaded.map(s => [s.profile.uid, s]))
          setProfiles(result.profiles)
          choose(loaded[0]?.profile.uid ?? (result.profiles.length === 1 ? result.profiles[0].uid : ''))
        }).catch(error => {
          if (!cancelled) setIssue(rosterErrors[error?.code] ?? 'gsStorage')
        }).finally(() => {
          if (cancelled) return
          restoreState.current = 'ready'
          setRestorePhase('ready')
        })
        return () => { cancelled = true }
      }, [visible, accountRevision])
      function expire(id) {
        if (activeId.current !== id) return
        activeId.current = null
        onSyncChange(false)
        setChallenge(null)
        setIssue('rosterTimeout')
      }
      useEffect(() => {
        if (!challenge) return undefined
        let timer
        function checkDeadline() {
          if (activeId.current !== challenge.challengeId) return
          const remaining = challenge.expiresAt - Date.now()
          if (remaining <= 0) expire(challenge.challengeId)
          else timer = setTimeout(checkDeadline, remaining)
        }
        checkDeadline()
        return () => clearTimeout(timer)
      }, [challenge])
      if (!visible) return null

      function resetFilters(filters = {}) {
        setFocus(null)
        setSearch('')
        setElement(filters.element ?? '')
        setRarity(filters.rarity ?? '')
        setLevel(filters.level ?? '')
      }

      function clearTraining() {
        setSelection(null)
        setOrigin(null)
        setChoosing(false)
        setTraineeFilters({})
      }

      function choose(next) {
        clearTraining()
        setGearFilters({})
        setUid(next)
        setSnapshot(snapshots.current.get(next) ?? null)
        setIssue(null)
        resetFilters()
      }

      const selected = profiles.find(p => p.uid === uid)
      const locked = Boolean(restoring || busy || challenge)
      const updateDisabled = Boolean(locked || running || (profiles.length && !selected))
      const sync = () => syncRoster('sync')
      const loadDetails = () => syncRoster(snapshot?.rosterId && snapshot.cursor ? 'details' : 'renew')

      function answer(id, action, result) {
        if (!challenge || id !== challenge.challengeId || activeId.current !== id) return
        if (Date.now() >= challenge.expiresAt) return expire(id)
        activeId.current = null
        setChallenge(null)
        const body = { challengeId: id, action, ...(action === 'solve' && { result }) }
        return syncRoster(challenge.phase, body)
      }

      function acceptChallenge(next, phase) {
        if (!validRevision(next.challengeId) || next.version !== 'gt3' || !Number.isFinite(next.expiresAt)) throw new Error()
        if (next.expiresAt <= Date.now()) return setIssue('rosterTimeout')
        activeId.current = next.challengeId
        setWidgetFailed(false)
        setChallenge({ ...next, phase })
      }

      function remember(next) {
        clearTraining()
        snapshots.current.set(next.profile.uid, next)
        setSnapshot(next)
      }

      function discardRound(stale = false) {
        // On first sync the list can select a UID after this handler was bound.
        const current = snapshots.current.get(activeUid.current)
        if (current) remember({ ...current, cursor: null, more: false, pending: null, ...(stale && { rosterId: null }) })
      }

      function failed(error) {
        if (error?.code === 'roster-stale') discardRound(true)
        if (error?.code === 'account-changed') {
          snapshots.current.clear()
          choose('')
          setProfiles([])
          void refresh()
        } else if (error?.bound) {
          // A record failure alone is not proof that a server was unbound.
          const remaining = profiles.filter(p => error.bound.some(b => b.uid === p.uid && b.region === p.region))
          for (const id of snapshots.current.keys()) {
            if (!remaining.some(p => p.uid === id)) snapshots.current.delete(id)
          }
          setProfiles(remaining)
          if (uid && !remaining.some(p => p.uid === uid)) choose(snapshots.current.keys().next().value ?? remaining[0]?.uid ?? '')
        }
        setIssue(rosterErrors[error?.code] ?? (error?.name === 'TypeError' ? 'rosterNetwork' : 'rosterFailed'), error?.retcode)
      }

      const displayedRun = syncRun.current
      function stopSync() {
        if (!displayedRun || syncRun.current !== displayedRun || displayedRun.saving) return
        syncRun.current = null
        onSyncChange(false)
        setBusy(false)
        // The in-flight cursor may have been consumed. Never replay it.
        discardRound()
        setIssue(busy === 'sync' ? 'rosterStopped' : 'gsStopped')
      }

      function acceptRoster(result, phase) {
        if (!Array.isArray(result.profiles)) throw new Error()
        if (phase === 'renew' && result.profile) {
          const { uid, region } = result.profile
          if ((selected && (selected.uid !== uid || selected.region !== region)) ||
              !result.profiles.some(p => p.uid === uid && p.region === region)) throw Object.assign(new Error(), { code: 'unbound' })
          if (!result.challenge && result.characters?.length && (!validRevision(result.rosterId) || !validRevision(result.cursor))) throw new Error()
        }
        setProfiles(result.profiles)
        for (const [id, old] of snapshots.current) {
          if (!result.profiles.some(p => p.uid === id && p.region === old.profile.region)) snapshots.current.delete(id)
        }
        if (result.profile === null) { choose(''); return }
        setUid(result.profile.uid)
        if (result.challenge) return acceptChallenge(result.challenge, phase)
        if (!Array.isArray(result.characters)) throw new Error()
        const next = { ...savedRoster(result), rosterId: result.rosterId, cursor: result.cursor, unsaved: result.unsaved }
        remember(next)
        return next
      }

      // One click owns the list refresh, detail pages and final acknowledgement.
      // Only a stale ordinary detail read can restart the round, at most once.
      async function syncRoster(phase, proof) {
        if (syncRun.current || activeId.current || restoreState.current === 'loading') return
        // One navigation lock spans the request, a possible challenge and its proof/cancel.
        if (!proof) {
          if (activeAction.current !== syncRoster || updateDisabled || activeUid.current !== uid || (snapshots.current.get(uid) ?? null) !== snapshot) return
          if (!onSyncChange(true)) return
          activeAction.current = null
        }
        const run = {}
        syncRun.current = run
        setBusy(proof?.action ?? phase)
        setIssue(null)
        let current = snapshot
        let canRenew = phase === 'details' && !proof
        try {
          while (syncRun.current === run) {
            let result
            if (proof) result = await postJson('genshin/captcha', { accountRevision, ...proof })
            else if (phase !== 'details') {
              result = await postJson('genshin/characters', { accountRevision, ...(selected && { uid: selected.uid, region: selected.region }) })
            } else {
              try {
                result = await postJson('genshin/details', { accountRevision, rosterId: current.rosterId, cursor: current.cursor })
              } catch (error) {
                if (!canRenew || error?.code !== 'roster-stale' || syncRun.current !== run) throw error
                discardRound(true)
                canRenew = false
                phase = 'renew'
                setBusy(phase)
                continue
              }
            }
            if (syncRun.current !== run) {
              if (result?.challenge) void postJson('genshin/captcha', { accountRevision, action: 'cancel', challengeId: result.challenge.challengeId }).catch(() => {})
              return
            }
            if (proof?.action === 'cancel') {
              if (result?.cancelled !== true) throw new Error()
              return setIssue('rosterCancelled')
            }
            if (result?.ok !== true) throw new Error()
            if (result.accountRevision !== accountRevision) throw Object.assign(new Error(), { code: 'account-changed' })
            if (proof && result.challenge) throw new Error()
            if (phase !== 'details') {
              current = acceptRoster(result, phase)
              if (phase === 'sync' || !current?.characters.length) return
              if (running) return setIssue('rosterWait')
              // Consume the list proof once; the next request uses only fresh handles.
              proof = null
              phase = 'details'
              setBusy(phase)
              continue
            }
            if (result.rosterId !== current.rosterId) throw new Error()
            if (result.challenge) return acceptChallenge(result.challenge, phase)
            if (!Array.isArray(result.details) || !validRevision(result.cursor) || typeof result.done !== 'boolean') throw new Error()
            if (!result.done && result.cursor === current.cursor) throw new Error()
            if (result.done) {
              run.saving = true
              setBusy('finish')
              const { rosterId } = current, { cursor } = result
              const saved = await postJson('genshin/snapshots', { accountRevision, action: 'finish', rosterId, cursor })
              if (syncRun.current !== run) return
              if (saved?.ok !== true || saved.accountRevision !== accountRevision || saved.snapshot?.profile.uid !== current.profile.uid
                || saved.snapshot.profile.region !== current.profile.region) throw new Error()
              remember({ ...savedRoster(saved.snapshot), rosterId, cursor, unsaved: saved.unsaved })
              if (saved.retained) setIssue('gsRetained')
              return
            }
            const pending = new Map(current.pending ?? [])
            for (const item of result.details) pending.set(item.id, item)
            current = { ...current, cursor: result.cursor, pending, more: true }
            remember(current)
            if (proof || result.partial) return
          }
        } catch (error) {
          if (syncRun.current === run) {
            if (error?.code === 'roster-storage') discardRound()
            failed(error)
          }
        } finally {
          if (syncRun.current === run) {
            syncRun.current = null
            if (!activeId.current) onSyncChange(false)
            setBusy(false)
          }
        }
      }

      const characters = snapshot?.characters ?? []
      const query = search.trim().toLowerCase()
      const shown = characters.filter(c => (!element || c.element === element) && c.name.toLowerCase().includes(query)
        && (!rarity || c.rarity === Number(rarity)) && (!level || levelGroup(c.level) === level))
      if (sort) shown.sort((a, b) => (b[sort] ?? -1) - (a[sort] ?? -1))
      const hero = shown.find(c => c.id === focus?.id)
      const details = snapshot?.details ?? snapshot?.pending
      const hint = snapshot?.cursor ? fill(t('gsDetailHint'), { action: t(detailAction(snapshot)) }) : t('gsRefreshHint')
      function initialTraining(id, pos) {
        const worn = details?.get(id)?.artifacts
        const start = pos ?? positions.find(p => worn?.some(a => a.pos === p))
        return { id, pos: start, start, lock: false }
      }
      function openTraining(id, pos) {
        setOrigin({ page, id, pos })
        setSelection(initialTraining(id, pos))
        setTraineeFilters({})
        changePage('gsTraining')
      }
      function returnFromTraining() {
        returnEntry.current = `${origin.id}:${origin.pos}`
        changePage(origin.page)
      }
      function trainingWorkspace() {
        const owner = characters.find(c => c.id === selection?.id) ?? characters.find(c => details?.get(c.id)?.artifacts?.length) ?? characters[0]
        const view = selection?.id === owner.id ? selection : initialTraining(owner.id)
        function selectTrainee(id) {
          if (id !== owner.id) setSelection(initialTraining(id))
          setChoosing(false)
        }
        const back = origin && h(Button, { size: 'sm', className: 'mys-training-back', onClick: returnFromTraining },
          t(origin.page === 'gsArtifacts' ? 'artListBack' : 'artHeroBack'))
        const switcher = h('button', { type: 'button', className: 'mys-training-switch', ref: switchHero, 'aria-haspopup': 'dialog',
          'aria-label': t('gsSwitchHero'), onClick: () => setChoosing(true) }, t('gsSwitchHero'), navIcon('down', 15))
        const close = () => setChoosing(false)
        const picker = trainingPicker(t, characters, owner, traineeFilters, setTraineeFilters, selectTrainee, choosing && close)
        return h('div', { className: 'mys-training' }, choosing ? h('dialog', { className: 'mys-dialog mys-training-dialog', ref: dialog,
          'aria-label': t('gsTrainees'), onCancel: close, onClick: e => { if (e.target === e.currentTarget) close() },
          onKeyDown: e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close() } } }, picker) : picker,
        artifactPanel(t, characters, details, owner, view, setSelection, back, theme, switcher, hint))
      }
      const openHero = id => { resetFilters(); setFocus({ id, from: page }); changePage('gsCharacters') }
      const closeHero = () => { setFocus(null); if (focus?.from) changePage(focus.from) }
      const overview = page === 'gsOverview'
      const profile = snapshot?.profile ?? profiles.find(p => p.uid === uid)
      const drill = (filters, id) => { resetFilters(filters); if (id) setFocus({ id }); changePage('gsCharacters') }
      const region = p => p.regionName || p.region
      const server = profiles.length > 1 ? h('select', { className: 'mys-input', 'aria-label': t('rosterServer'), disabled: locked,
        value: uid, onChange: e => choose(e.target.value) }, h('option', { value: '', disabled: true }, t('rosterChoose')),
        profiles.map(p => h('option', { key: p.uid, value: p.uid }, p.uid === uid ? region(p) : `${region(p)} · UID ${p.uid}`))) : profile && region(profile)
      const catalog = !overview && !training
      const equipment = characters.length && (page === 'gsWeapons' || page === 'gsArtifacts')
        ? equipmentView(t, page === 'gsWeapons', characters, details, gearFilters, setGearFilters, openHero, openTraining, theme, hint) : null
      const identity = h('div', { className: 'mys-identity' }, profile?.nickname && h('strong', null, profile.nickname),
        overview && profile?.level ? h('span', { className: 'mys-rank' }, navIcon('star', 14), fill(t('gsAdventure'), profile)) : null,
        h('div', null, server, profile ? h('span', null, `UID ${profile.uid}`) : !profiles.length && t('rosterIntro')))
      const head = h('div', { className: 'mys-profile-head' },
        catalog ? h('div', { className: 'mys-catalog-title' }, h('h2', null, t(`${page}Title`)),
          page === 'gsCharacters' && snapshot && !hero ? catalogCount(t, 'rosterCount', shown.length, characters.length) : equipment?.count) : identity,
        training && snapshot && profileRecord(t, snapshot, hint),
        updateControls(t, updates, snapshot, updateDisabled, busy, sync, loadDetails, stopSync))
      const header = h('div', { className: catalog ? 'mys-catalog-head' : 'mys-inline-head' },
        overview ? h('div', { className: 'mys-profile' },
          journalArt[theme] && h('div', { className: 'mys-artwork' }, h('img', { alt: '', src: journalArt[theme] })), head,
          characters.length > 0 && profileStats(t, snapshot, drill), snapshot && profileRecord(t, snapshot, hint)) : head,
        restoring ? h('div', { role: 'status', className: 'mys-card-desc' }, t('gsRestore')) : null,
        busy === 'sync' ? h('div', { role: 'status' }, t('rosterBusy')) : null,
        busy === 'finish' ? h('div', { role: 'status' }, t('gsSaving')) : null,
        snapshot?.pending ? h('div', { role: 'status', className: 'mys-card-desc' }, fill(t('gsRound'), { n: snapshot.pending.size, total: characters.length })) : null,
        busy === 'renew' || busy === 'details' ? h('div', { role: 'status' }, t(busy === 'renew' ? 'gsRenewing' : 'gsEditing')) : null,
        running && !locked ? h('div', { role: 'status', className: 'mys-card-desc' }, t('rosterWait')) : null,
        busy === 'solve' ? h('div', { role: 'status', className: 'mys-card-desc' }, t('rosterChecking')) : null,
        challenge ? h('section', { className: 'mys-banner', 'data-tone': 'warn', 'aria-labelledby': 'mys-roster-verify' },
          h('strong', { id: 'mys-roster-verify' }, t(challenge.phase === 'details' ? 'gsVerifyTitle' : 'rosterVerifyTitle')),
          h('div', { role: 'status' }, t(widgetFailed ? 'communityVerifyWidgetFailed' : challenge.phase === 'details' ? 'gsVerifyDetail' : 'rosterVerifyHint')),
          widgetFailed ? null : h(CaptchaFrame, { key: challenge.challengeId, t, challenge,
            onResult: (id, result) => answer(id, 'solve', result),
            onError: () => {
              if (activeId.current !== challenge.challengeId) return
              if (Date.now() >= challenge.expiresAt) expire(challenge.challengeId)
              else setWidgetFailed(true)
            } }),
          h('div', { className: 'mys-banner-actions' },
            widgetFailed ? h(Button, { size: 'sm', onClick: () => setWidgetFailed(false) }, t('communityVerifyReload')) : null,
            h(Button, { size: 'sm', onClick: () => answer(challenge.challengeId, 'cancel') }, t('communityVerifyCancel')))) : null,
        issue ? h('div', { role: 'status', className: 'mys-banner', 'data-tone': 'warn' },
          h('span', null, t(issue.key), issue.retcode != null ? ` (retcode: ${issue.retcode})` : null),
          issue.key === 'rosterExpired' ? h(Button, { size: 'sm', onClick: startLogin }, t('relogin')) : null) : null,
        snapshot?.unsaved ? h('div', { className: 'mys-banner', 'data-tone': 'warn', role: 'status' }, t('gsUnsaved')) : null,
        catalog && h('div', { className: 'mys-catalog-meta' }, identity, snapshot && profileRecord(t, snapshot, hint)))
      return h('section', { ref: roster, className: 'mys-page-section mys-gs', 'aria-label': t('rosterTab'), 'aria-busy': Boolean(restoring || busy),
        'data-overview': overview, 'data-training': training, 'data-catalog': catalog ? page : undefined },
        header,
        details && details.size < characters.length ? h('div', { className: 'mys-card-desc' }, t('gsPartial')) : null,
        !snapshot && h('div', { className: 'mys-gs-block' }, t('gsStep'),
          h('div', { className: 'mys-banner-actions' }, h(Button, { disabled: updateDisabled, onClick: loadDetails }, t('gsUpdateDetails')))),
        restorePhase === 'ready' && h(WishPanel, { key: snapshot?.rosterId ?? uid, visible: page === 'gsWishes', accountRevision, snapshot,
          bound: profiles.find(p => p.uid === uid), t, locked, onProtectedChange, theme }),
        page === 'gsWishes' || !snapshot ? null : !characters.length ? t('rosterEmpty') :
        overview ? gameOverview(t, snapshot, drill, theme, () => changePage('gsTraining')) :
        training ? trainingWorkspace() :
        equipment ? equipment.content :
        page !== 'gsCharacters' ? null : hero ? characterDetail(t, hero, details?.get(hero.id), closeHero, openTraining, theme, hint,
          snapshot?.cursor && t(detailAction(snapshot))) : h(React.Fragment, null,
          h('div', { className: 'mys-roster-tools mys-catalog-filters' },
            h('input', { className: 'mys-input', type: 'search', 'aria-label': t('rosterSearch'), placeholder: t('rosterSearch'), value: search, onChange: e => setSearch(e.target.value) }),
            gameSelect(t('rosterFilter'), element, [['', t('rosterAll')], ...gsElements.map(k => [k, t(`roster${k}`)])], setElement),
            gameSelect(t('gsRarity'), rarity, [['', t('gsAllStars')], ['5', '5★'], ['4', '4★']], setRarity),
            gameSelect(t('gsLevel'), level, [['', t('gsAllLevels')], ...gsLevels], setLevel),
            gameSelect(t('gsSort'), sort, [['', t('gsOrder')], ['level', t('gsByLevel')], ['rarity', t('gsByStar')], ['friendship', t('gsByFriend')]], setSort)),
          shown.length === 0 ? h('p', { className: 'mys-empty' }, t(characters.length ? 'rosterNothing' : 'rosterEmpty')) :
            h('div', { className: 'mys-roster-grid' }, shown.map(c => characterCard(t, c, theme, id => setFocus({ id }))))))
    }

    // Miniatures are local artwork, not additional page instances or live data.
    function themeSample(theme) {
      const bar = (x, y, width, height, fill, rx = 2) => h('rect', { x, y, width, height, fill, rx })
      const dot = (cx, cy, r, fill) => h('circle', { cx, cy, r, fill })
      const shape = (d, fill) => h('path', { d, fill })
      const sample = (...art) => h('svg', { viewBox: '0 0 240 92', className: 'mys-theme-sample', 'data-sample': theme, 'aria-hidden': true }, ...art)
      const tabs = (x, y, step, active, rest) => [0, 1, 2, 3, 4, 5].map(i =>
        h('g', { key: i }, bar(x + i * step, y, step - 7, 4, i ? rest : active)))
      if (theme === 'furina') return sample(
        shape('M0 28Q42 45 110 27T240 6V92H0Z', '#90dbff66'),
        shape('M0 34Q52 22 145 37T240 24V92H0Z', '#dcf3ff'),
        shape('M20 19l-3-11 7 5 4-8 4 8 7-5-3 11Z', '#ffdc98'), dot(28, 15, 2.5, '#206cae'),
        bar(46, 9, 48, 4, '#fff'), bar(46, 17, 30, 2, '#86d8fa'),
        shape('M196 1Q197 12 205 13Q197 14 196 25Q195 14 187 13Q195 12 196 1M212 12l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z', '#fff7cc'),
        bar(21, 28, 198, 14, '#fff', 7), tabs(30, 33, 31, '#2166aa', '#a6c8e4'),
        bar(14, 48, 128, 37, '#fff', 6), bar(150, 48, 76, 37, '#163f77', 6),
        [26, 56, 86, 116].map(x => h('g', { key: x }, bar(x - 6, 53, 20, 26, '#e5c389', 10), bar(x - 5, 54, 18, 24, '#bee8ff', 9), bar(x - 6, 67, 20, 12, '#70b5e7'))),
        bar(161, 56, 26, 3, '#ffdb92'), bar(161, 64, 50, 3, '#79b9eb'), bar(161, 72, 36, 4, '#fff'))
      if (theme === 'breeze') return sample(
        dot(196, 14, 10, '#fff6cc'), shape('M82 32Q124 0 163 20T240 7V42H82Z', '#9bd0ae'),
        shape('M124 34Q165 31 193 20T240 18V36Z', '#69b59b'),
        shape('M27 24Q7 23 15 6Q29 8 27 24M29 23Q26 10 42 11Q41 24 29 23', '#31816a'),
        bar(48, 12, 51, 4, '#357967'), bar(48, 20, 26, 2, '#64ac91'),
        bar(0, 30, 240, 62, '#f6fdf9', 0), tabs(15, 36, 36, '#26946c', '#badccf'),
        [52, 66, 80].map(y => h('g', { key: y }, dot(21, y, 4, '#77c7ae'), bar(32, y - 2, 57, 4, '#b4d7cd'), bar(114, y - 2, 18, 4, '#6db79f'))),
        bar(147, 47, 80, 38, '#dbf2e8', 8), bar(157, 55, 32, 4, '#93c6b5'), bar(157, 67, 60, 10, '#388c79', 5))
      if (theme === 'starlight') return sample(
        bar(8, 7, 46, 78, '#363760', 6),
        [16, 28, 40, 52, 64, 76].map(y => h('g', { key: y }, dot(17, y, 2.5, '#e3d3ff'), bar(24, y - 2, 22, 4, y === 16 ? '#f2d39c' : '#8688bf'))),
        h('ellipse', { cx: 194, cy: 16, rx: 52, ry: 9, transform: 'rotate(-18 194 16)', fill: 'none', stroke: '#e2d2ff66' }),
        shape('M189 3l2 8 7 2-7 2-2 8-2-8-7-2 7-2ZM215 17l1 4 4 1-4 1-1 4-1-4-4-1 4-1Z', '#ffe7ab'),
        bar(65, 10, 42, 5, '#e6daff'), tabs(65, 22, 17, '#f5c591', '#9891ed'),
        [0, 1, 2, 3].map(i => h('g', { key: i, transform: `translate(${65 + i % 2 * 86} ${34 + Math.floor(i / 2) * 27})` },
          bar(0, 0, 80, 23, '#494174', 5), dot(13, 11, 7, i % 3 ? '#a69bf6' : '#f2c491'), bar(26, 7, 39, 3, '#dbd4ff'), bar(26, 14, 24, 2, '#948acb'))))
      return sample(tabs(12, 9, 37, '#2c68bc', '#94a6bb'),
        bar(10, 19, 220, 16, '#fff'), bar(17, 25, 50, 4, '#455977'), bar(76, 25, 41, 4, '#c3cfde'), bar(183, 22, 42, 10, '#3269b9'),
        [40, 52, 64, 76].map(y => h('g', { key: y }, bar(10, y, 220, 11, '#fff', 0), bar(17, y + 3, 5, 5, '#77a0ce'),
          bar(29, y + 4, 48, 3, '#8496ac'), bar(92, y + 4, 23, 3, '#90c5bf'), bar(131, y + 4, 37, 3, '#c2cfdc'), bar(191, y + 4, 32, 3, '#a1b0c2'))))
    }

    function AppearanceDialog({ t, appearance, choose, close }) {
      const ref = useRef(null)
      React.useLayoutEffect(() => {
        const dialog = ref.current
        const trigger = document.activeElement
        dialog.showModal()
        dialog.querySelector('input:checked:enabled')?.focus()
        return () => { dialog.close(); trigger?.focus() }
      }, [])
      const dismiss = event => { event.preventDefault(); event.stopPropagation(); close() }
      const progress = appearance.feedback === 'saving' || appearance.feedback === 'saveOk'
      return h('dialog', {
        ref, className: 'mys-dialog mys-appearance', 'aria-modal': true, 'aria-label': t('pluginSettings'),
        onCancel: dismiss, onKeyDown: event => {
          if (event.key === 'Escape') return dismiss(event)
          if (event.key !== 'Tab') return
          const items = event.currentTarget.querySelectorAll('button:enabled,input:checked:enabled')
          const first = items[0], last = items[items.length - 1]
          if (event.target === (event.shiftKey ? first : last)) {
            event.preventDefault()
            const next = event.shiftKey ? last : first
            next.focus()
          }
        },
      },
      h('div', { className: 'mys-appearance-head' },
        h('h2', { className: 'mys-dialog-title' }, t('appearance'), ' · ', t('themeTitle')),
        h('span', { className: 'mys-hint', role: 'status' }, progress ? t(appearance.feedback) : ''),
        h(Button, { size: 'sm', 'aria-label': t('themeClose'), onClick: close }, '×')),
      h('div', { className: 'mys-appearance-grid', role: 'radiogroup', 'aria-label': t('themeTitle') },
        themeIds.map(theme => h('label', { key: theme, className: 'mys-theme-choice' },
          h('input', { type: 'radio', name: 'mys-theme', value: theme, checked: theme === appearance.theme,
            disabled: !appearance.canEdit, onChange: event => { event?.currentTarget?.focus(); return choose(theme) } }),
          themeSample(theme),
          h('strong', null, t(`theme_${theme}`)),
          h('span', { className: 'mys-theme-mark', 'aria-hidden': true }),
          h('span', { className: 'mys-hint' }, t(`theme_${theme}_desc`))))),
      h('div', { className: 'mys-appearance-foot' },
        h('div', { className: 'mys-hint', role: 'status' }, t(progress || !appearance.feedback ? 'themeHint' : appearance.feedback)),
        h(Button, { size: 'sm', disabled: !appearance.canEdit, onClick: () => choose('furina') }, t('themeReset'))))
    }

    function journalMark(theme) {
      const lines = {
        furina: 'M17 11C13 17 9 20 9 24a8 8 0 0 0 16 0C25 20 21 17 17 11ZM12 18C0 8-2 25 9 27M22 18C34 8 36 25 25 27',
        breeze: 'M5 30Q10 20 23 10M9 24C-1 9 15 8 29 4Q30 32 9 24Z',
        starlight: 'M17 2Q20 14 32 17Q20 19 17 32Q14 19 2 17Q14 14 17 2ZM25 5l4 4M27 3v8',
        compact: 'M6 4h22v26H6zM12 4v26M17 11h7M17 16h7',
      }
      return h('svg', { width: 32, height: 34, viewBox: '0 0 34 36', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinejoin: 'round', 'aria-hidden': true },
        h('path', { d: lines[theme] }), theme === 'furina' && h('path', { fill: '#ffe5a3', stroke: 'none', d: 'M10 11 6 3 13 7 17 0 21 7 28 3 24 11Q17 8 10 11ZM17 17L21 24 17 30 13 24Z' }))
    }

    // A batch timestamp is not an individual game's check-in time. Never combine game and community days.
    function recordedToday(record, zone) {
      try {
        const day = record?.date ?? record?.day ?? scopeTime(record?.at, zone)
        return day === scopeTime(Date.now(), zone)
      } catch { return false }
    }

    function projectRecord(t, record, zone, outcome, label, timeLabel = t('batchTime')) {
      const when = record && recordTime(record, zone, record.date ?? record.day, t)
      const clock = when?.match(/^(\d{4}-\d\d-\d\d) (\d\d:\d\d)/)
      const time = clock ? (recordedToday(record, zone) ? clock[2] : clock[1]) : when
      return h('span', { className: 'mys-project-record', title: when ? `${timeLabel} · ${when}` : undefined },
        h('span', { className: 'mys-status', 'data-outcome': outcome }, label || t('noBatch')),
        h('span', { className: 'mys-project-time', 'aria-label': when ? `${timeLabel} · ${when}` : undefined }, time || '—'))
    }

    // Track a visible item rather than a pixel position: columns and card heights vary by skin.
    function useJournalAnchor(theme, visit) {
      const ref = useRef(null), anchor = useRef(null), visibleFocus = useRef(null)
      function rememberFocus({ currentTarget: root }) {
        const focused = document.activeElement
        visibleFocus.current = null
        if (!root.contains(focused) || focused.closest('.mys-dialog')) return
        const edge = root.getBoundingClientRect(), box = focused.getBoundingClientRect()
        if (box.bottom > edge.top && box.top < edge.bottom) visibleFocus.current = focused
      }
      function onScroll({ currentTarget: root }) {
        rememberFocus({ currentTarget: root })
        anchor.current = null
        if (!root.scrollTop) return
        const edge = root.getBoundingClientRect()
        for (const item of root.querySelectorAll('.mys-choices label,.mys-window,.mys-record-head,.mys-game-table tr,.mys-disclosure summary,.mys-character,.mys-gs-block,.mys-wish-row,.mys-art-head')) {
          const box = item.getBoundingClientRect()
          if (box.bottom > edge.top && box.top < edge.bottom) {
            anchor.current = { item, offset: box.top - edge.top }
            break
          }
        }
      }
      React.useLayoutEffect(() => { anchor.current = null }, [visit])
      React.useLayoutEffect(() => {
        const root = ref.current, saved = anchor.current
        if (!root) return
        if (saved && root.contains(saved.item)) {
          root.scrollTop += saved.item.getBoundingClientRect().top - root.getBoundingClientRect().top - saved.offset
        }
        const focused = document.activeElement
        if (focused && focused === visibleFocus.current && root.contains(focused)) focused.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      }, [theme])
      return { ref, onScroll, onFocusCapture: rememberFocus }
    }

    // A remote poll can finish between pointerdown and click, even before a confirmation exists.
    function usePendingPress() {
      const [owner, setOwner] = useState(null)
      React.useLayoutEffect(() => {
        if (!owner) return
        const release = event => {
          // Capturing blur also sees the previously focused input lose focus on pointerdown.
          if (event.type !== 'blur' || event.target === owner) setOwner(null)
        }
        const events = ['pointerup', 'pointercancel', 'blur']
        for (const type of events) owner.addEventListener(type, release, true)
        return () => { for (const type of events) owner.removeEventListener(type, release, true) }
      }, [owner])
      const onPointerDownCapture = event => {
        if (event.button === 0 && event.target.closest('.mys-danger-text,.mys-launch')) setOwner(event.target.ownerDocument.defaultView)
      }
      return { pressing: !!owner, onPointerDownCapture }
    }

    function Section({ t, __status }) {
      const [notice, setNotice] = useState(null)
      const [busy, setBusy] = useState({ verify: false, refresh: false })
      const [verifyInfo, setVerifyInfo] = useState(null)
      const [deleteRevision, setDeleteRevision] = useState(null)
      // Only explicit navigation starts a new visit, not a theme change or background refresh.
      const [visit, setVisit] = useState({ activePage: 'checkin' })
      const { activePage } = visit
      const game = gameForPage(activePage)
      const [syncing, setSyncing] = useState(false)
      // Both directions must take effect before React commits: an old switch after
      // starting an update, or an old update after switching, must have no effect.
      const navigation = useRef({ game, locked: false })
      const onSyncChange = useCallback(active => {
        if (navigation.current.game !== game || navigation.current.locked === active) return false
        navigation.current.locked = active
        setSyncing(active)
        return true
      }, [game])
      const changePage = activePage => {
        const next = gameForPage(activePage)
        if (navigation.current.locked && next !== navigation.current.game) return
        navigation.current.game = next
        setVisit({ activePage })
      }
      const showRoster = game !== 'checkin'
      const [cleanupWarnings, setCleanupWarnings] = useState([])
      const [appearanceOpen, setAppearanceOpen] = useState(false)
      const settingsRef = useRef(null)
      const accountRef = useRef(null)
      const resultsRef = useRef(null)
      const panel = useCheckinPanel(__status)
      const { status, error, appearance, draft, runIssue, targets, runBlocked, canEdit, saveFeedback } = panel.view()
      const { refresh, patchDraft, runNow, accountConfirmed } = panel
      const deleteArmed = validRevision(deleteRevision) && status?.accountRevision === deleteRevision
      const loginFlow = useMysLogin({ t, accountConfirmed, onNotice: setNotice })
      const [protections, setProtections] = useState(0)
      const onProtectedChange = useCallback(active => setProtections(n => n + (active ? 1 : -1)), [])
      const { pressing, onPointerDownCapture } = usePendingPress()
      const protectedFlow = !!(pressing || loginFlow.session || deleteArmed || status?.community?.captcha || status?.community?.verificationChecking || protections)
      const displayed = useRef(null)
      const theme = protectedFlow && displayed.current ? displayed.current : appearance.theme
      const anchor = useJournalAnchor(theme, visit)
      React.useLayoutEffect(() => {
        if (status) displayed.current = theme
        if (protectedFlow) setAppearanceOpen(false)
      }, [!!status, theme, protectedFlow])

      useEffect(() => {
        if (notice === null) return undefined
        const timer = setTimeout(() => setNotice(null), 2600)
        return () => clearTimeout(timer)
      }, [notice])

      // A stray click on "delete" must not wipe the session: disarm after 6 s.
      useEffect(function disarmDelete() {
        if (!deleteArmed) return undefined
        const timer = setTimeout(() => setDeleteRevision(null), 6000)
        return () => clearTimeout(timer)
      }, [deleteArmed])

      const logout = useCallback(async () => {
        try {
          const data = await postJson('logout', { accountRevision: deleteRevision })
          setVerifyInfo(null)
          setCleanupWarnings([data?.rosterWarning && 'gsRemaining', data?.wishesWarning && 'wishRemaining'].filter(Boolean))
          setNotice(t('loginDeleted'))
          accountConfirmed(data?.status)
        } catch (failure) {
          setNotice(fill(t('saveFailed'), { message: String(failure?.message ?? failure) }))
        }
      }, [accountConfirmed, deleteRevision, t])

      const deleteLogin = useCallback(() => {
        if (!deleteArmed) {
          setDeleteRevision(status?.accountRevision)
          return
        }
        setDeleteRevision(null)
        void logout()
      }, [deleteArmed, logout, status?.accountRevision])

      const refreshCredentials = useCallback(async () => {
        setBusy((current) => ({ ...current, refresh: true }))
        try {
          await callJson('refresh', { method: 'POST', body: '{}' })
          setNotice(t('saveOk'))
          void refresh()
        } catch (failure) {
          setNotice(fill(t('saveFailed'), { message: String(failure?.message ?? failure) }))
        } finally {
          setBusy((current) => ({ ...current, refresh: false }))
        }
      }, [refresh, t])

      const verify = useCallback(async () => {
        setBusy((current) => ({ ...current, verify: true }))
        try {
          const data = await callJson('verify', { method: 'POST', body: '{}' })
          setVerifyInfo(data)
        } catch (failure) {
          setVerifyInfo({ reachable: false, message: String(failure?.message ?? failure) })
        } finally {
          setBusy((current) => ({ ...current, verify: false }))
        }
      }, [t])

      const config = draft
      const games = status?.games ?? []
      const gameZone = status?.timezone ?? status?.config?.timezone ?? COMMUNITY_ZONE
      const lastResult = status?.lastResult ?? null
      const lastError = status?.lastError ?? null
      const gameResults = lastResult?.results ?? []
      const eligibleResults = gameResults.filter((item) => item.outcome !== 'no-role')
      const completedCount = results => results.filter(item => item.outcome === 'signed' || item.outcome === 'already').length
      // The configured game zone may have changed since this batch ran.
      const batchTime = Number.isFinite(lastResult?.at) ? { at: lastResult.at } : lastResult
      const recent = batchTime && recordTime(batchTime, gameZone, batchTime.date, t)
      const batchToday = recordedToday(batchTime, gameZone)
      // The most recent batch may have run only the missing games.
      const daily = new Map((batchToday ? gameResults : []).map(item => [item.game, item]))
      for (const game of games) if (game.today) daily.set(game.id, game.today)
      const todayResults = [...daily.values()].filter(item => item.outcome !== 'no-role')
      const today = todayResults.length > 0
      const completedResults = completedCount(todayResults)
      const gameLabel = (outcome, current = batchToday) => t(outcome === 'already' && !current ? 'outcomeAlreadyRecorded' : OUTCOME_KEY[outcome] ?? 'outcomeError')
      const community = communityRecord(t, status?.community)

      const banner = lastError === null ? null : (() => {
        const code = lastError.code
        if (code === 'LOGIN_EXPIRED') {
          return h('div', { className: 'mys-banner', 'data-tone': 'error' },
            h('div', null, t('bannerExpired')),
            h('div', { className: 'mys-hint' }, String(lastError.message ?? '')))
        }
        if (gameCaptcha(code)) {
          return h('div', { className: 'mys-banner', 'data-tone': 'warn' },
            h('div', null, t('bannerCaptcha')),
            h('div', { className: 'mys-hint' }, String(lastError.message ?? '')))
        }
        return h('div', { className: 'mys-banner', 'data-tone': 'warn' },
          h('div', null, t('bannerRun')),
          h('div', { className: 'mys-hint' }, String(lastError.message ?? '')))
      })()

      const login = status?.login ?? { state: 'anonymous' }
      const canBrowse = login.state === 'active' && validRevision(status.accountRevision)
      const plan = status?.schedule ?? {}
      const targetText = plan.targetAt === null || plan.targetAt === undefined ? null : formatTarget(plan.targetAt, status?.timezone ?? 'Asia/Shanghai')
      const reasonKey = plan.reason === 'missed' ? 'reasonMissed' : plan.reason === 'inside' ? 'reasonInside' : plan.reason === 'done-today' ? 'reasonDoneToday' : plan.reason === 'passed' ? 'reasonPassed' : 'reasonWindow'

      const enabled = config?.enabled === true
      const verifyValid = verifyInfo?.reachable === true && verifyInfo?.sessionValid === true
      const loginLabel = t(login.state === 'active' ? 'stateActive' : login.state === 'expired' ? 'stateExpired' : 'stateAnonymous')
      const reloginNeeded = login.state === 'expired' || lastError?.code === 'LOGIN_EXPIRED'
      const needsStoken = login.state === 'active' && login.hasStoken === false
      const communityRepair = login.state !== 'anonymous' && status?.community?.capability?.available === false
      const loginAction = reloginNeeded ? 'relogin' : needsStoken ? 'upgradeLogin' : login.state === 'anonymous' ? 'login' : null
      const loginButton = status !== null && loginAction !== null
        ? h(Button, { size: 'sm', onClick: loginFlow.startLogin, disabled: loginFlow.busy }, t(loginFlow.busy ? 'smsBusy' : loginAction)) : null
      const projectsText = config === null ? '' : [
        fill(t('gamesCount'), { count: Object.values(config.games ?? {}).filter((value) => value === true).length }),
        config?.community?.enabled === true ? t('dabieye') : null,
      ].filter(Boolean).join(' · ')
      const scheduleText = config === null ? null
        : !enabled ? t('taskStatePaused')
          : login.state === 'anonymous' ? t('scheduleLogin')
            : reloginNeeded ? t('stateExpired')
              : targets.gameIds.length === 0 && !targets.dabieye ? t('scheduleNoTargets')
                : targetText === null ? t('scheduleUnplanned') : `${t('nextRun')} ${targetText}（${t(reasonKey)}）`
      const viewTargets = () => h(Button, { size: 'sm', 'aria-controls': 'mys-settings', onClick: () => settingsRef.current?.focus() }, t('showTargets'))
      const { balance, balanceError } = status?.community ?? {}
      const coins = login.state !== 'anonymous' && h('div', { className: 'mys-overview' },
        h('span', { className: 'mys-medal', 'aria-hidden': true }, 'M'),
        h('div', { className: 'mys-coin-total' }, t('communityBalance'),
          h('strong', null, Number.isFinite(balance?.totalPoints) ? balance.totalPoints : '—')),
        h('div', { className: 'mys-coin-at' }, !Number.isFinite(balance?.totalPoints) ? t('communityNoBalance')
          : !isCurrentCoinSnapshot(balance, balanceError) ? t('communityHistorical')
            : `${t('communitySnapshotAt')} · ${recordTime(balance, COMMUNITY_ZONE, balance.day, t)}`))

      const unavailable = status === null || error === 'host-missing'
      const gear = h(Button, {
        size: 'sm', className: 'mys-gear', 'aria-label': t('pluginSettings'), 'aria-haspopup': 'dialog',
        disabled: unavailable || protectedFlow,
        onClick: event => { if (!unavailable && !protectedFlow) { event?.currentTarget?.focus(); setAppearanceOpen(true) } },
      }, h('svg', { width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinejoin: 'round', 'aria-hidden': true },
        h('circle', { cx: 12, cy: 12, r: 3.4 }),
        h('path', { d: 'M10 2h4l.7 2.5 2.4 1.4 2.5-.7 2 3.5-1.9 1.9v2.8l1.9 1.9-2 3.5-2.5-.7-2.4 1.4L14 22h-4l-.7-2.5-2.4-1.4-2.5.7-2-3.5 1.9-1.9v-2.8L2.4 8.7l2-3.5 2.5.7 2.4-1.4Z' })),
      t('pluginSettings'))

      if (unavailable) {
        return h('div', { className: 'mys-page', 'aria-busy': error === null },
          h('header', { className: 'mys-page-head' }, h('h1', { className: 'mys-page-title' }, t('taskPanelTitle')), gear),
          error === null ? h('div', { className: 'mys-hint', role: 'status' }, t('themeLoading'))
            : h('div', { className: 'mys-banner', 'data-tone': 'error' }, error === 'host-missing' ? t('hostMissing') : fill(t('loadFailed'), { message: error })))
      }

      const locale = t('dateLocale') === 'en-US' ? 'en-US' : 'zh-CN'
      return h('div', { className: 'mys-page', 'data-mys-theme': theme, lang: locale, onPointerDownCapture, ...anchor },
        appearanceOpen && !protectedFlow && h(AppearanceDialog, { t, appearance, choose: panel.chooseTheme, close: () => setAppearanceOpen(false) }),
        h('div', { className: 'mys-journal' },
        h('header', { className: 'mys-mast', 'data-short': showRoster },
          journalArt[theme] && h('div', { className: 'mys-artwork' }, h('img', { className: 'mys-scene', alt: '', src: journalArt[theme] })),
          h('div', { className: 'mys-page-head' },
            h('div', { className: 'mys-brand' }, journalMark(theme), h('div', null,
              h('h1', { className: 'mys-page-title' }, t('taskPanelTitle')),
              theme === 'furina' && h('small', { 'aria-hidden': true }, 'FONTAINE'))), gear),
          !showRoster && h('div', { className: 'mys-hero' },
            h('div', { className: 'mys-hero-copy' },
              h('div', { className: 'mys-date' }, formatHeaderDate(locale, gameZone)),
              h('div', { className: 'mys-account' },
                login.avatar && h('span', { className: 'mys-avatar', 'aria-hidden': true }, Array.from(login.accountName || '')[0],
                  h('img', { src: login.avatar, alt: '', key: login.avatar, onError: event => { event.currentTarget.hidden = true } })),
                h('strong', { className: 'mys-account-name', title: login.accountName }, login.accountName ? t('welcomeBack') + login.accountName : t('welcome'))),
              h('div', { className: 'mys-hero-meta' }, h('span', { 'data-state': login.state }, loginLabel),
                h('span', null, today ? `${t('gameToday')} · ${fill(t('gameRecordSummary'), { done: completedResults, total: todayResults.length })}` : projectsText)),
              theme === 'starlight' && !!today && h('div', { className: 'mys-segments', role: 'progressbar', 'aria-label': t('gameToday'),
                'aria-valuemin': 0, 'aria-valuemax': todayResults.length, 'aria-valuenow': completedResults },
                todayResults.map((_, index) => h('i', { key: index, 'data-done': index < completedResults })))),
            theme === 'compact' && coins,
            theme === 'compact' && h('div', { className: 'mys-compact-schedule' }, t('planTitle'), h('strong', null, scheduleText)),
            h('div', { className: 'mys-hero-actions' }, loginButton,
              h(Button, { variant: 'primary', className: 'mys-launch', disabled: runBlocked !== null,
                'data-complete': runBlocked === 'runDoneToday',
                'aria-busy': runBlocked === 'runBusy',
                'aria-describedby': saveFeedback !== null ? 'mys-save-status' : runBlocked !== null ? 'mys-run-hint' : undefined,
                onClick: () => runNow(targets) }, runBlocked === 'runBusy' ? t('running') : t('runNow')),
              h('div', { id: 'mys-run-hint', role: 'status', hidden: runBlocked === null || runBlocked === saveFeedback }, runBlocked === null || runBlocked === saveFeedback ? '' : t(runBlocked)),
              runBlocked === 'noTargets' ? viewTargets() : null))),
        h('div', { className: 'mys-body' },
        journalNav(t, activePage, changePage, syncing),
        h('div', { className: 'mys-content' },
        !appearanceOpen && ['themeFailed', 'themeConflict', 'themeUnconfirmed', 'themeLocked'].includes(appearance.feedback)
          ? h('div', { className: 'mys-banner', role: 'status', 'data-tone': 'warn' }, t(appearance.feedback)) : null,

        error !== null ? h('div', { className: 'mys-banner', 'data-tone': 'error' }, fill(t('loadFailed'), { message: error })) : null,
        !showRoster && banner,
        notice !== null ? h('div', { className: 'mys-banner', 'data-tone': 'ok' }, notice) : null,
        cleanupWarnings.map(key => h('div', { key, className: 'mys-banner', 'data-tone': 'warn', role: 'alert' }, t(key))),

        showRoster && saveFeedback && saveFeedback !== 'saving' ? h('div', { className: 'mys-banner', role: 'status', 'data-tone': 'warn' },
          t(saveFeedback), h(Button, { size: 'sm', onClick: () => changePage('checkin') }, t('checkinTab'))) : null,
        showRoster && status?.community?.captcha ? h('div', { className: 'mys-banner', 'data-tone': 'warn', role: 'status' },
          fill(t('gsCommunity'), { tab: t('checkinTab') }), h(Button, { size: 'sm', onClick: () => changePage('checkin') }, t('checkinTab'))) : null,
        canBrowse
          ? h(GenshinRoster, { key: status.accountRevision, accountRevision: status.accountRevision, visible: game === 'genshin', running: status.running, t, refresh, startLogin: loginFlow.startLogin,
              page: activePage, changePage, visit, theme, onProtectedChange, onSyncChange })
          : showRoster && status ? h('div', { className: 'mys-page-section mys-gs' }, t(activePage),
              game === 'genshin' ? t('rosterLogin') : fill(t('gameLogin'), { game: journalLabel(t, game) }), loginButton) : null,
        canBrowse && (game === 'starrail' || game === 'zzz') && h(GameRoster, { key: `${game}:${status.accountRevision}`,
          game, t, page: activePage, changePage: page => { if (navigation.current.game === game) changePage(page) },
          accountRevision: status.accountRevision, running: status.running, refresh, theme, onSyncChange, onProtectedChange }),
        showRoster ? null : h(React.Fragment, null,
        needsStoken ? h('div', { className: 'mys-banner', 'data-tone': 'warn' }, `${t('noStoken')}${t('noStokenHint')}`) : null,
        communityRepair ? h('div', { className: 'mys-row' },
          h('div', { className: 'mys-row-desc mys-row-label' }, t(status.community.capability.reason === 'missing-mid' ? 'communityMissingMid' : 'communityNoToken')),
          loginAction === null ? h(Button, { size: 'sm', onClick: loginFlow.startLogin, disabled: loginFlow.busy }, t('relogin')) : null) : null,

        h('div', { className: 'mys-dashboard' },
        h('div', { className: 'mys-projects' },
        h('div', { className: 'mys-page-section', id: 'mys-settings', ref: settingsRef, tabIndex: -1 },
          h(SettingsGroup, { title: t('projects'), desc: t('projectsDesc'), id: 'mys-targets' },
            h('div', { className: 'mys-choices' },
              games.map((game) => {
                const result = game.today ?? gameResults.find(item => item.game === game.id)
                return h('label', { className: 'mys-row', key: game.id },
                h(GameIcon, { id: game.id }),
                h('span', { className: 'mys-row-label' },
                  h('span', { className: 'mys-row-title' }, game.label),
                  h('span', { className: 'mys-row-desc' },
                    game.role == null ? t('notQueried')
                      : typeof game.role === 'object' ? `${game.role.nickname ?? ''} ${game.role.uid ?? ''} ${game.role.regionName ?? ''}`.trim()
                        : t('noRole'))),
                projectRecord(t, game.today ?? (result && batchTime), gameZone, result?.outcome,
                  result && gameLabel(result.outcome, !!game.today || batchToday), game.today ? t('gameRecordTime') : undefined),
                h('input', {
                  type: 'checkbox',
                  checked: config?.games?.[game.id] === true,
                  disabled: config === null,
                  'aria-label': game.label,
                  onChange: (event) => patchDraft((next) => { next.games[game.id] = event.target.checked; return next }),
                })) }),
              h('label', { className: 'mys-row', 'data-community': true },
                h(GameIcon, { id: 'dabieye' }),
                h('span', { className: 'mys-row-label' },
                  h('span', { className: 'mys-row-title' }, t('dabieye')),
                  h('span', { className: 'mys-row-desc' }, t('dabieyeDesc'))),
                projectRecord(t, community.record, COMMUNITY_ZONE, community.outcome, community.outcome === 'none' ? null : community.label),
                h('input', {
                  type: 'checkbox',
                  checked: config?.community?.enabled === true,
                  disabled: config === null,
                  'aria-label': t('dabieye'),
                  onChange: (event) => patchDraft((next) => { next.community.enabled = event.target.checked; return next }),
                }))))),

        h('div', { className: 'mys-history' }, h('span', null, recent ? `${t('lastBatch')} · ${fill(t('runGameSummary'), { summary: recent })}` : t('noResult')),
          h(Button, { size: 'sm', 'aria-controls': 'mys-results-heading', onClick: () => resultsRef.current?.focus() }, t('viewRecord')))),
        h('div', { className: 'mys-agenda' },
        h('section', { className: 'mys-page-section', 'aria-labelledby': 'mys-plan-title' },
          h('div', { className: 'mys-plan-head' },
            h('h2', { id: 'mys-plan-title' }, t('planTitle')),
            h('div', { className: 'mys-schedule-inline' },
              h('label', { htmlFor: 'mys-auto-switch' }, t('auto')),
              h(Switch, {
                id: 'mys-auto-switch', checked: enabled, label: t('enabled'), disabled: !canEdit,
                onChange: (value) => patchDraft((next) => { next.enabled = value; return next }),
              }))),
          h('div', { className: 'mys-plan-grid' },
            h('div', { className: 'mys-list' },
              h('div', { className: 'mys-row-title' }, t('windows')),
              h('div', { className: 'mys-row-desc' }, t('windowsDesc')),
              (config?.windows ?? []).map((window, index) => h('div', { className: 'mys-window', key: `w${index}` },
                h('input', {
                  className: 'mys-time',
                  type: 'time',
                  disabled: !canEdit,
                  value: window.start,
                  'aria-label': fill(t('startTime'), { index: index + 1 }),
                  onChange: (event) => patchDraft((next) => {
                    const value = event.target.value
                    const startMin = clockToMinutes(value)
                    const endMin = clockToMinutes(next.windows[index].end)
                    next.windows[index].start = value
                    // Keep the window valid while the user is still typing: an end
                    // at or before the start snaps to a one-minute window.
                    if (startMin !== null && (endMin === null || endMin <= startMin)) {
                      next.windows[index].end = minutesToClock(Math.min(1439, startMin + 1))
                    }
                    return next
                  }),
                }),
                h('span', { className: 'mys-meta' }, '—'),
                h('input', {
                  className: 'mys-time',
                  type: 'time',
                  disabled: !canEdit,
                  value: window.end,
                  'aria-label': fill(t('endTime'), { index: index + 1 }),
                  onChange: (event) => patchDraft((next) => {
                    const value = event.target.value
                    const startMin = clockToMinutes(next.windows[index].start)
                    const endMin = clockToMinutes(value)
                    next.windows[index].end = endMin !== null && startMin !== null && endMin <= startMin
                      ? minutesToClock(startMin + 1)
                      : value
                    return next
                  }),
                }),
                h(Button, {
                  variant: 'danger',
                  size: 'sm',
                  disabled: !canEdit || (config?.windows ?? []).length <= 1,
                  onClick: () => patchDraft((next) => {
                    if (next.windows.length > 1) next.windows.splice(index, 1)
                    return next
                  }),
                }, t('remove')))),

              h('div', { className: 'mys-actions' },
                h(Button, {
                  size: 'sm',
                  disabled: !canEdit || (config?.windows ?? []).length >= 4,
                  onClick: () => patchDraft((next) => {
                    if (next.windows.length >= 4) return next
                    const last = next.windows[next.windows.length - 1] ?? { start: '18:00', end: '18:30' }
                    const lastStart = clockToMinutes(last.start) ?? 1080
                    const lastEnd = clockToMinutes(last.end) ?? lastStart + 30
                    const span = Math.min(120, Math.max(1, lastEnd - lastStart))
                    // Offset the new window so it is immediately usable; duplicate
                    // times are allowed, this is only a convenience.
                    let start = lastStart + 60
                    if (start + span > 1439) start = 1439 - span
                    next.windows.push({ start: minutesToClock(start), end: minutesToClock(start + span) })
                    return next
                  }),
                }, t('addWindow')))),
            h('div', { className: 'mys-row' },
              h('div', { className: 'mys-row-label' },
                h('div', { className: 'mys-row-title' }, t('runWhenMissed')),
                h('div', { className: 'mys-row-desc' }, t('runWhenMissedDesc'))),
              h(Switch, {
                checked: config?.runWhenMissed === true,
                label: t('runWhenMissed'),
                disabled: !canEdit,
                onChange: (value) => patchDraft((next) => { next.runWhenMissed = value; return next }),
              }))),
          theme !== 'compact' && scheduleText && h('div', { className: 'mys-plan-footer' }, h('span', { className: 'mys-record-meta' }, scheduleText))),
        theme !== 'compact' && coins)),

          h('div', { id: 'mys-save-status', role: 'status', 'aria-label': t('saveFeedback'), className: 'mys-banner', 'data-tone': saveFeedback === 'saving' ? undefined : 'warn', hidden: saveFeedback === null },
            saveFeedback === null ? '' : t(saveFeedback),
            saveFeedback !== null && saveFeedback !== 'saving' && canEdit
              ? h('div', { className: 'mys-banner-actions' }, viewTargets(), h(Button, { size: 'sm', onClick: panel.acceptSaved }, t('useSaved'))) : null),
          runIssue !== null ? h('div', { className: 'mys-banner', 'data-tone': 'warn' },
            h('div', { role: 'status' }, t(runIssue)),
            runIssue === 'targetsChanged' || runIssue === 'staleTargets' ? h('div', { className: 'mys-banner-actions' }, viewTargets())
              : runIssue === 'accountChanged' ? h('div', { className: 'mys-banner-actions' },
                   h(Button, { size: 'sm', 'aria-controls': 'mys-account-details', onClick: () => revealDisclosure(accountRef) }, t('showAccount'))) : null) : null,

        h('div', { className: 'mys-page-section' },
          status?.community?.captcha ? h(CommunityCaptcha, { key: status.community.captcha.challengeId, t, challenge: status.community.captcha, refresh }) : null,
          h('div', { className: 'mys-record-head' },
            h('h2', { id: 'mys-results-heading', tabIndex: -1, ref: resultsRef }, t('runTitle')),
            lastResult === null ? null : h('span', { className: 'mys-record-meta' },
              fill(t('runGameSummary'), { summary: [
                eligibleResults.length === 0 ? null : fill(t('gameRecordSummary'), { done: completedCount(eligibleResults), total: eligibleResults.length }),
                recent,
                `${t('runAuto')}：${lastResult.reason === 'schedule' ? t('yes') : t('no')}`,
              ].filter(Boolean).join(' · ') }))),
          h('table', { className: 'mys-game-table', 'aria-labelledby': 'mys-results-heading' },
            h('thead', null, h('tr', null,
              h('th', { scope: 'col' }, t('colTarget')),
              h('th', { scope: 'col' }, t('colStatus')),
              h('th', { scope: 'col' }, t('colRewardOrNote')))),
            h('tbody', null,
              gameResults.length === 0
                ? h('tr', null, h('td', { colSpan: 3, className: 'mys-empty' }, t(lastResult === null ? 'noResult' : 'outcomeSkipped')))
                : gameResults.map((item, index) => h('tr', { key: `${item.game}-${index}` },
                    h('th', { scope: 'row' }, h(GameIcon, { id: item.game }), item.label ?? item.game,
                      item.uid || typeof item.totalDays === 'number' ? h('small', { className: 'mys-game-meta' }, [
                        item.uid ? `UID ${item.uid}` : null,
                        typeof item.totalDays === 'number' ? `${t('colTotal')} ${item.totalDays}/25` : null,
                      ].filter(Boolean).join(' · ')) : null),
                    h('td', null, h('span', { className: 'mys-status', 'data-outcome': item.outcome }, gameLabel(item.outcome))),
                    h('td', null, awardsText(item.awards)))),
              h(CommunityResults, { t, community: status?.community }))),
          lastResult !== null && status?.community?.lastResult ? h('div', { className: 'mys-record-meta' }, t('recordNote')) : null),

        h('details', { className: 'mys-disclosure' },
          h('summary', null, t('advanced')),
          h('div', { className: 'mys-grid' },
            h('label', { className: 'mys-field' }, t('timezone'),
              h('input', {
                className: 'mys-input',
                disabled: !canEdit,
                value: draft?.timezone ?? '',
                onChange: (event) => patchDraft((next) => { next.timezone = event.target.value; return next }),
              })),
            h('label', { className: 'mys-field' }, t('appVersion'),
              h('input', {
                className: 'mys-input',
                disabled: !canEdit,
                value: draft?.client?.appVersion ?? '',
                onChange: (event) => patchDraft((next) => { next.client.appVersion = event.target.value; return next }),
              })),
            h('label', { className: 'mys-field' }, t('salt'),
              h('input', {
                className: 'mys-input',
                disabled: !canEdit,
                value: draft?.client?.salt ?? '',
                onChange: (event) => patchDraft((next) => { next.client.salt = event.target.value; return next }),
              })),
            h('label', { className: 'mys-field' }, `${t('gap')} · ${t('gapMin')}`,
              h('input', {
                className: 'mys-input',
                disabled: !canEdit,
                type: 'number',
                min: 1,
                max: 60,
                value: Math.round((draft?.gapMs?.min ?? 2000) / 1000),
                onChange: (event) => patchDraft((next) => { next.gapMs.min = Math.max(1, Number(event.target.value) || 1) * 1000; return next }),
              })),
            h('label', { className: 'mys-field' }, `${t('gap')} · ${t('gapMax')}`,
              h('input', {
                className: 'mys-input',
                disabled: !canEdit,
                type: 'number',
                min: 1,
                max: 120,
                value: Math.round((draft?.gapMs?.max ?? 8000) / 1000),
                onChange: (event) => patchDraft((next) => { next.gapMs.max = Math.max(1, Number(event.target.value) || 1) * 1000; return next }),
              })),
            h('label', { className: 'mys-field' }, `${t('retry')} · ${t('retryAttempts')}`,
              h('input', {
                className: 'mys-input',
                disabled: !canEdit,
                type: 'number',
                min: 0,
                max: 3,
                value: draft?.retry?.attempts ?? 1,
                onChange: (event) => patchDraft((next) => { next.retry.attempts = Number(event.target.value) || 0; return next }),
              })),
            h('label', { className: 'mys-field' }, `${t('retry')} · ${t('retryDelay')}`,
              h('input', {
                className: 'mys-input',
                disabled: !canEdit,
                type: 'number',
                min: 10,
                max: 900,
                value: Math.round((draft?.retry?.delayMs ?? 60000) / 1000),
                onChange: (event) => patchDraft((next) => { next.retry.delayMs = Math.max(10, Number(event.target.value) || 60) * 1000; return next }),
              })),
            h('div', { className: 'mys-hint' }, t('appVersionDesc')))),

        h('details', { className: 'mys-disclosure', id: 'mys-account-details', ref: accountRef },
          h('summary', null, t('accountDetails')),
          h('div', { className: 'mys-disclosure-body' },
            h(SettingsGroup, { title: t('account'), desc: t('accountDesc') },
              h(SendDiagnostic, { t, value: loginFlow.sendDiagnostic }),
              login.uid ? h('div', { className: 'mys-meta' }, `${t('uid')} ${login.uid}`) : null,
              login.state !== 'anonymous' ? h('div', { className: 'mys-meta' },
                [login.loginAt ? `${t('loginAt')} ${formatTime(login.loginAt)}` : null,
                  `${t('lastRefresh')} ${login.lastRefreshAt ? formatTime(login.lastRefreshAt) : t('never')}`].filter(Boolean).join(' · ')) : null,
              h('div', { className: 'mys-actions' },
                login.state === 'active' && !needsStoken
                  ? h(Button, { onClick: refreshCredentials, disabled: busy.refresh }, busy.refresh ? t('refreshing') : t('refresh')) : null,
                login.state !== 'anonymous'
                  ? h(React.Fragment, null, deleteArmed ? h('span', { role: 'alert' }, t('wishWarn')) : null,
                    h(Button, { variant: 'danger', onClick: deleteLogin }, deleteArmed ? t('deleteConfirm') : t('deleteLogin'))) : null),
              h('div', { className: 'mys-actions' },
                h(Button, { onClick: verify, disabled: busy.verify }, busy.verify ? t('verifying') : t('verify'))),
              verifyInfo === null ? null : h('div', {
                className: 'mys-banner',
                role: 'status',
                'data-tone': verifyValid ? 'ok' : verifyInfo.reachable === null ? undefined : 'warn',
              }, verifyInfo.reachable === false
                ? fill(t('verifyFail'), { message: verifyInfo.message })
                : verifyInfo.reachable === null
                  ? t('verifyAnon')
                  : verifyValid ? fill(t('verifyOk'), { ms: verifyInfo.elapsedMs ?? 0 })
                    : verifyInfo.reachable === true && verifyInfo.sessionValid === false
                      ? fill(t('verifyInvalid'), { message: verifyInfo.message ?? '—' }) : t('verifyUnavailable'))),
            h(SettingsGroup, { title: t('logs'), id: 'mys-log-group' },
               h(CoinSnapshot, { t, balance: status?.community?.balance, balanceError: status?.community?.balanceError }),
              (status?.logs ?? []).length === 0
                ? h('div', { className: 'mys-empty' }, t('logsEmpty'))
                : h('div', { className: 'mys-logs' }, (status?.logs ?? []).slice().reverse().map((entry, index) => h('div', {
                    className: 'mys-log',
                    'data-level': entry.level,
                    key: `${entry.at}-${index}`,
                  },
                  h('span', { className: 'mys-log-time' }, shortTime(entry.at)),
                  h('span', { className: 'mys-log-text' }, entry.message))))),
            h(SettingsGroup, { title: t('riskTitle') },
              h('div', { className: 'mys-hint' }, t('riskList'))))))))),

        loginFlow.session === null ? null : h(SmsDialog, { t, theme, session: loginFlow.session, controller: loginFlow.controller }))
    }

    /** Sidebar rail icon for the task panel. */
    function PanelIcon({ size }) {
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        'aria-hidden': true,
      },
      h('circle', { cx: 12, cy: 12, r: 8.25, strokeWidth: 1.5 }),
      h('path', { d: 'M8.2 12.2l2.5 2.5 5.1-5.2', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round' }))
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        const t = ctx.locale.bind(NS)
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'mys-checkin: dictionaries')

        ctx.effect(() => {
          const tag = document.createElement('style')
          tag.dataset.plugin = PLUGIN_ID
          tag.dataset.pluginCss = `${PLUGIN_ID}/settings.css`
          tag.textContent = CSS
          document.head.appendChild(tag)
          return () => tag.remove()
        }, 'mys-checkin: settings styles')

        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'mys-checkin-status',
          order: 20,
        }, (props) => h(OverlayBadge, { ...props, t })))

        // Everything lives in the sidebar task panel; DSH Settings keeps no
        // section of its own for this plugin.
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: 'mys-checkin',
          order: 11,
          locale: NS,
          label: () => t('panel'),
        }, PanelIcon))

        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: 'mys-checkin',
          locale: NS,
        }, Section))
      },
    }
  },
})
