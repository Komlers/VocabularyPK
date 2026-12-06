/* ================== 老内核兼容检测 ==================
   ① flex gap：Chromium < 84、Safari < 14.1 不支持，用 margin 兜底（见 style.css 末尾）；
   ② :focus-visible：Chromium < 86 不支持，用 :focus 兜底。
   不用 @supports 判断 gap —— 该属性在 grid 上早已支持，老内核会误判为「支持」。 */
(function detectLegacyCSS(){
  try{
    const box = document.createElement("div");
    box.style.cssText = "position:absolute;left:-9999px;top:0;display:flex;gap:5px;visibility:hidden";
    const a = document.createElement("i"), b = document.createElement("i");
    a.style.cssText = b.style.cssText = "width:1px;height:1px;flex:none";
    box.appendChild(a); box.appendChild(b);
    document.body.appendChild(box);
    const gapOk = Math.round(b.getBoundingClientRect().left - a.getBoundingClientRect().left) === 6;
    document.body.removeChild(box);
    if(!gapOk) document.documentElement.classList.add("no-flex-gap");
  }catch(e){}
  try{
    if(!(window.CSS && CSS.supports && CSS.supports("selector(:focus-visible)")))
      document.documentElement.classList.add("no-focus-visible");
  }catch(e){ document.documentElement.classList.add("no-focus-visible"); }
})();

/* ================== 音效与特效 ================== */
function speak(txt){
  if(S.speakWord === false) return;     /* 渲染设置里关掉自动朗读 */
  try{
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(txt);
    u.lang = "en-US"; u.rate = 0.85;
    speechSynthesis.speak(u);
  }catch(e){}
}
function beep(freq, dur){
  if(S.sound === false) return;         /* 渲染设置里关掉音效 */
  try{
    const ctx = beep.ctx || (beep.ctx = new (window.AudioContext||window.webkitAudioContext)());
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = freq; o.type = "sine";
    g.gain.setValueAtTime(0.12, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    o.connect(g); g.connect(ctx.destination);
    o.start(); o.stop(ctx.currentTime + dur);
  }catch(e){}
}
function fx(txt, color, xPct){
  if(S.fx === false) return;            /* 渲染设置里关掉计分飘字 */
  const d = document.createElement("div");
  d.className = "fx"; d.textContent = txt;
  d.style.color = color;
  d.style.left = xPct + "%"; d.style.top = "34%";
  document.body.appendChild(d);
  setTimeout(()=>d.remove(), 1000);
}

/* ================== 渲染动画（三档） ==================
   「擂台设置 → 渲染动画效果」分三档，默认 full：
     · full  完全：页面切换、弹窗开关、开局入场、切题都有过渡；
     · part  部分：只保留「小动效」（+N/-N/超时漂浮字、答对答错反馈、奖杯 pop、
                  计时器闪烁、抽人脉冲），页面 / 弹窗 / 切题全部瞬间完成；
     · off   禁用：动画与过渡一律不加载，最省性能。
   档位属于设备偏好，存 vpk_ui（跟设备走），不随班级变化。
   系统开了「减少动态效果」时按 off 处理，只影响效果、不改用户的选择。 */
let reduceMotion = false;
try{
  reduceMotion = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
}catch(e){}

/* 规范化档位：旧版本存的是布尔开关（true / false），这里一并兼容 */
function normAnim(v){
  if(v === "part" || v === "off") return v;
  if(v === false) return "off";
  return "full";
}
/* 当前生效档位（系统要求减少动态时按禁用处理） */
function animLevel(){
  return reduceMotion ? "off" : normAnim(S.anim);
}
/* 页面切换、弹窗、切题这类「过渡」是否播放：只有完全档播 */
function animOn(){
  return animLevel() === "full";
}
/* 把档位落到 <html> 与设置面板上；换档时调用即可立即生效 */
function applyAnimUI(){
  const lv = animLevel();
  try{
    document.documentElement.classList.toggle("no-anim", lv === "off");
    document.documentElement.classList.toggle("part-anim", lv === "part");
  }catch(e){}
  /* 分段按钮只反映用户的选择，不反映系统偏好 */
  const cur = normAnim(S.anim);
  document.querySelectorAll("#animRow .animOpt").forEach(b =>
    b.classList.toggle("active", b.dataset.anim === cur));
}
/* 启动即应用：脚本在 body 末尾，早于首帧渲染，避免先播一次入场动画再被改掉 */
(function initAnim(){
  try{ S.anim = normAnim(loadUI().anim); }catch(e){}
  applyAnimUI();
})();

/* ================== 全局字体（渲染设置） ==================
   选中哪款就把它提到 --font 最前面，后面照旧接 FONT_STACK 的兜底顺序；
   本机没装该字体时浏览器自动往下回退，观感不会崩。
   新用户（或存了已下线的字体）按操作系统猜一个：Windows 雅黑、macOS 苹方、
   鸿蒙鸿蒙黑体、其它 Noto Sans SC，并顺手落盘，之后不再变。 */
function defaultFont(){
  const ua = navigator.userAgent || "";
  if(/HarmonyOS|OpenHarmony/i.test(ua)) return "HarmonyOS Sans SC";
  if(/Macintosh|Mac OS X|iPhone|iPad|iPod/i.test(ua)) return "PingFang SC";
  if(/Windows/i.test(ua)) return "Microsoft YaHei";
  if(/Android|Linux|X11/i.test(ua)) return "Noto Sans SC";
  return "Microsoft YaHei";
}
function isFontChoice(v){ return FONT_OPTIONS.some(o => o.v === v); }
/* 当前实际使用的字体族 */
function currentFont(){
  return isFontChoice(S.font) ? S.font : defaultFont();
}
/* 把字体落到 <html> 的 --font、下拉框与预览行上；换字体时调用即可立即生效 */
function applyFont(){
  const fam = currentFont();
  /* 把选中那款从兜底串里摘掉，避免列表里出现两次同一个字体族 */
  const quoted = '"' + fam + '"';
  const tail = FONT_STACK.split(",").filter(x => x !== quoted);
  const stack = quoted + "," + tail.join(",");
  try{ document.documentElement.style.setProperty("--font", stack); }catch(e){}
  const sel = $("fontSel");
  if(sel){
    if(!sel.options.length){
      FONT_OPTIONS.forEach(o => {
        const op = document.createElement("option");
        op.value = o.v;
        op.textContent = o.name + " · " + o.en;
        sel.appendChild(op);
      });
    }
    sel.value = fam;
  }
  const prev = $("fontPrev");
  if(prev){
    prev.style.fontFamily = stack;
    prev.textContent = "词汇擂台 · Vocabulary 1234";
  }
}
/* 启动即应用，早于首帧，避免先按兜底字体渲染再跳一下 */
(function initFont(){
  let v = "";
  try{ v = loadUI().font || ""; }catch(e){}
  if(!isFontChoice(v)){
    v = defaultFont();
    saveUI({ font:v });
  }
  S.font = v;
  applyFont();
})();

/* ================== 角按钮显隐（安装 / 终止） ==================
   左上角：主界面显示「安装」（浏览器允许安装时），比赛中换成「终止」；
   右上角的全屏按钮三种界面都在，不参与切换。
   inBattle 由 show() 直接传入，避免旧页面淡出期间状态滞后 160ms。 */
function syncCornerBtns(inBattle){
  if(inBattle === undefined) inBattle = !$("battle").classList.contains("hidden");
  const install = $("installBtn");
  if(install) install.classList.toggle("hidden", inBattle || install.dataset.ready !== "1");
  const abort = $("abortBtn");
  if(abort) abort.classList.toggle("hidden", !inBattle);
}

/* ================== 页面切换 ================== */
/* 入场：新页面靠 .screen:not(.hidden) 的 screenIn 淡入。
   出场：旧页面加 .leaving 变成 fixed 并淡出，动画结束后才真正 hidden；
        关闭渲染动画时直接切换，不留任何延时。 */
const SCREENS = ["setup","battle","result"];
const SCREEN_LEAVE_MS = 160;
const screenLeaveTimers = {};
function show(id){
  SCREENS.forEach(x=>{
    const el = $(x);
    if(!el) return;
    if(x === id){
      if(screenLeaveTimers[x]){ clearTimeout(screenLeaveTimers[x]); screenLeaveTimers[x] = null; }
      el.classList.remove("leaving");
      el.style.top = "";
      el.style.bottom = "";
      el.classList.remove("hidden");
      return;
    }
    if(el.classList.contains("hidden")) return;
    if(!animOn()){ el.classList.add("hidden"); return; }
    /* 先读滚动位置：加了 .leaving 之后页面高度骤减，滚动会被立刻夹到 0 */
    const y = window.pageYOffset || document.documentElement.scrollTop || 0;
    el.classList.add("leaving");
    /* 页面切出后变成 fixed，若用户已经向下滚动过，用负 top 把旧页面钉在原来的
       位置，淡出过程中就不会突然跳到页首 */
    if(y){ el.style.top = (-y) + "px"; el.style.bottom = "auto"; }
    if(screenLeaveTimers[x]) clearTimeout(screenLeaveTimers[x]);
    screenLeaveTimers[x] = setTimeout(()=>{
      el.classList.remove("leaving");
      el.style.top = "";
      el.style.bottom = "";
      el.classList.add("hidden");
      screenLeaveTimers[x] = null;
    }, SCREEN_LEAVE_MS);
  });
  /* 角按钮跟着目标页面走：比赛中才有「终止」，回到主页才恢复「安装」 */
  syncCornerBtns(id === "battle");
}

/* ================== 轻量 Markdown 转 HTML ==================
   够渲染 res/ 里的说明文档，覆盖 CommonMark / GFM 的常用语法，零依赖：
     · 块级：ATX / Setext 标题、围栏代码（``` 与 ~~~）、水平线、引用（可嵌套）、
             有序 / 无序列表（可嵌套、支持任务清单）、GFM 表格（可对齐、可省首尾竖线）、段落
     · 行内：反斜杠转义、行内代码（多反引号）、图片、链接、自动链接、
             粗体 / 斜体 / 粗斜体 / 删除线
   安全：正文先整体 HTML 转义再拼标签，源码里的尖括号不会变成真标签；代码只转义不解析。
   兼容：段落内的单个换行按 <br> 处理（CommonMark 默认是空格），沿用旧文档的排版习惯。 */
/* 代码块右上角的复制图标：内联 SVG，不依赖外部文件，离线也能显示 */
const MD_COPY_ICON = '<svg class="mdCopyIcon" viewBox="0 0 24 24" width="17" height="17"'
  + ' aria-hidden="true" focusable="false">'
  + '<rect x="9" y="9" width="12" height="12" rx="2.5"></rect>'
  + '<path d="M5 15V5.5A2.5 2.5 0 0 1 7.5 3H17"></path></svg>';

function mdToHtml(md){
  const escHtml = s => String(s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  /* 行内代码、转义字符、链接地址先换成占位符，避免被后面的强调 / 链接规则
     二次解析（比如地址里的 _ 被当成斜体）。占位符用不可见的 \x7f 包裹。 */
  const stash = [];
  const keep = html => "\x7f" + (stash.push(html) - 1) + "\x7f";

  /* 链接与图片：带协议的只放行 http(s) / mailto / tel，其余（相对路径、锚点、
     根路径）一律放行；javascript:、data: 这类危险协议落到 # */
  const safeUrl = u => {
    const t = String(u).trim();
    if(/^[a-z][a-z0-9+.\-]*:/i.test(t)) return /^(https?|mailto|tel):/i.test(t) ? t : "#";
    return t.charAt(0) === "\\" ? "#" : t;
  };
  const NEWTAB = ' target="_blank" rel="noopener noreferrer"';
  /* 指向 .json / .md 等文件的链接加 download：浏览器直接存盘，而不是打开预览。
     跨域时浏览器会忽略 download、退回「新标签打开」，正文里已写明可另存为。 */
  const fileAttr = u => /\.(json|md|txt|csv|zip)(?:$|[?#])/i.test(String(u))
    ? ' download class="mdFile"' : "";
  /* 属性值转义：正文已整体转义过 & < >，但双引号没有，
     alt 文字或地址里出现 " 会把属性截断（例如 ![他说"你好"](a.png)） */
  const attr = s => String(s).replace(/"/g, "&quot;");

  /* ---------- 行内 ---------- */
  function inline(text){
    let s = escHtml(text);
    /* 反斜杠转义：\* \_ \` 等原样输出，放在最前，避免被后面的规则吃掉 */
    s = s.replace(/\\([\\`*_{}\[\]()#+\-.!>~|"'])/g, (m, c) => keep(c));
    /* 行内代码：`x` 与 ``x`y``；内容在上面已整体转义，这里直接包 <code> */
    s = s.replace(/(`+)([\s\S]*?)\1(?!`)/g, (m, fence, code) => keep("<code>" + code + "</code>"));
    /* 图片：![替代文字](地址 "标题") */
    s = s.replace(/!\[([^\]]*)\]\(\s*([^)\s]+)(?:\s+["']([^"']*)["'])?\s*\)/g,
      (m, alt, src, title) => '<img src="' + keep(attr(safeUrl(src))) + '" alt="' + attr(alt) + '"'
        + (title ? ' title="' + attr(title) + '"' : "") + ">");
    /* 链接：[文字](地址 "标题")；地址进占位符，里面的 * _ 不会被当成强调 */
    s = s.replace(/\[([^\]]*)\]\(\s*([^)\s]+)(?:\s+["']([^"']*)["'])?\s*\)/g,
      (m, txt, url, title) => '<a href="' + keep(attr(safeUrl(url))) + '"'
        + (title ? ' title="' + attr(title) + '"' : "") + fileAttr(url) + NEWTAB + ">" + txt + "</a>");
    /* 自动链接：<https://…> 与裸链接（末尾标点留在链接外） */
    s = s.replace(/&lt;((?:https?:\/\/|mailto:)[^\s&]+)&gt;/g,
      (m, url) => '<a href="' + keep(attr(url)) + '"' + fileAttr(url) + NEWTAB + ">" + url + "</a>");
    s = s.replace(/(^|[\s(（])(https?:\/\/[^\s<>"'）】]+)/g, (m, pre, url) => {
      const tail = (url.match(/[.,;:!?。，；：！？、]+$/) || [""])[0];
      const href = tail ? url.slice(0, url.length - tail.length) : url;
      if(!href) return m;
      return pre + '<a href="' + keep(attr(href)) + '"' + fileAttr(href) + NEWTAB + ">" + href + "</a>" + tail;
    });
    /* 删除线 */
    s = s.replace(/~~([^\s~](?:[\s\S]*?[^\s~])?)~~/g, "<del>$1</del>");
    /* 粗斜体 → 粗体 → 斜体，顺序不能反（否则 ***x*** 会先被当成斜体） */
    s = s.replace(/\*\*\*([^\s*](?:[\s\S]*?[^\s*])?)\*\*\*/g, "<strong><em>$1</em></strong>");
    s = s.replace(/(^|[^\w])___([^\s_](?:[\s\S]*?[^\s_])?)___(?!\w)/g, "$1<strong><em>$2</em></strong>");
    s = s.replace(/\*\*([^\s*](?:[\s\S]*?[^\s*])?)\*\*/g, "<strong>$1</strong>");
    s = s.replace(/(^|[^\w])__([^\s_](?:[\s\S]*?[^\s_])?)__(?!\w)/g, "$1<strong>$2</strong>");
    s = s.replace(/\*([^\s*](?:[^*]*?[^\s*])?)\*/g, "<em>$1</em>");
    s = s.replace(/(^|[^\w])_([^\s_](?:[^_]*?[^\s_])?)_(?!\w)/g, "$1<em>$2</em>");
    return s;
  }

  /* ---------- 块级 ---------- */
  const RE_ATX    = /^ {0,3}(#{1,6})\s+(.*)$/;
  const RE_FENCE  = /^ {0,3}(`{3,}|~{3,})\s*(\S*)\s*$/;
  const RE_HR     = /^ {0,3}(?:(?:\*\s*){3,}|(?:-\s*){3,}|(?:_\s*){3,})$/;
  const RE_QUOTE  = /^ {0,3}> ?/;
  const RE_ITEM   = /^(\s*)([-*+]|\d{1,9}[.)])\s+([\s\S]*)$/;
  const RE_SETEXT = /^ {0,3}(=+|-+)\s*$/;
  const RE_TASK   = /^\[([ xX])\]\s+([\s\S]*)$/;

  const indentOf = l => (l.match(/^[ \t]*/) || [""])[0].length;
  /* 表格：表头行含竖线、下一行是分隔行，且两行列数一致 */
  const isTableSep = l => l.indexOf("-") >= 0 && /^ {0,3}\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(l);
  function splitRow(l){
    const s = l.trim().replace(/^\|/, "").replace(/\|$/, "");
    const cells = [];
    let cur = "";
    for(let k = 0; k < s.length; k++){
      const ch = s.charAt(k);
      if(ch === "\\" && s.charAt(k + 1) === "|"){ cur += "|"; k++; continue; }
      if(ch === "|"){ cells.push(cur.trim()); cur = ""; continue; }
      cur += ch;
    }
    cells.push(cur.trim());
    return cells;
  }
  const alignAttr = c => /^:.*:$/.test(c) ? ' style="text-align:center"'
                         : /:$/.test(c) ? ' style="text-align:right"' : "";
  const isTableStart = (l, next) =>
    l.indexOf("|") >= 0 && next !== undefined && isTableSep(next) &&
    splitRow(next).length === splitRow(l).length;
  /* 这一行是否开启一个新块（段落遇到它就得收尾） */
  const startsBlock = (l, next) =>
    RE_ATX.test(l) || RE_HR.test(l) || RE_QUOTE.test(l) || RE_FENCE.test(l) ||
    RE_ITEM.test(l) || isTableStart(l, next);

  /* 列表：按缩进收集每一项的内容，再递归解析，天然支持嵌套与项内代码块 */
  function listBlock(lines, start){
    const first = lines[start].match(RE_ITEM);
    const ordered = /\d/.test(first[2].charAt(0));
    const baseIndent = first[1].length;
    const startNo = ordered ? (parseInt(first[2], 10) || 1) : 1;
    const items = [];
    let loose = false, i = start, endList = false;
    while(i < lines.length && !endList){
      const m = lines[i].match(RE_ITEM);
      if(!m || m[1].length !== baseIndent || /\d/.test(m[2].charAt(0)) !== ordered) break;
      const contentAt = m[1].length + m[2].length + 1;   /* 标记后的内容起点 */
      const item = [m[3]];
      i++;
      while(i < lines.length){
        const L = lines[i];
        if(!L.trim()){
          /* 空行：看它后面那行属于本项、还是同一层的下一项 */
          let j = i;
          while(j < lines.length && !lines[j].trim()) j++;
          if(j >= lines.length){ endList = true; break; }
          const nx = lines[j].match(RE_ITEM);
          if(indentOf(lines[j]) > baseIndent){ item.push(""); i++; continue; }
          if(nx && nx[1].length === baseIndent && /\d/.test(nx[2].charAt(0)) === ordered){
            loose = true;          /* 项与项之间空行 → 松散列表 */
            i = j;
            break;
          }
          endList = true;
          break;
        }
        if(indentOf(L) > baseIndent){
          /* 去掉与标记等宽的缩进，更深的部分留给递归（嵌套列表靠它） */
          item.push(L.slice(Math.min(contentAt, indentOf(L))));
          i++;
          continue;
        }
        break;
      }
      items.push(item);
    }
    const tag = ordered ? "ol" : "ul";
    /* 松散列表项内保留 <p>，紧凑列表去掉首个段落的外壳，和浏览器默认排版一致 */
    if(items.some(it => it.indexOf("") >= 0)) loose = true;
    let out = "<" + tag + (ordered && startNo !== 1 ? ' start="' + startNo + '"' : "") + ">";
    items.forEach(item => {
      let check = "";
      const tm = item[0].match(RE_TASK);
      if(tm){ check = tm[1] === " " ? "☐" : "☑"; item[0] = tm[2]; }
      let inner = blocks(item);
      if(!loose) inner = inner.replace(/^<p>([\s\S]*?)<\/p>/, "$1");
      out += "<li" + (check ? ' class="mdTask"' : "") + ">"
           + (check ? '<span class="mdCheck">' + check + "</span>" : "") + inner + "</li>";
    });
    return { html: out + "</" + tag + ">", next: i };
  }

  function blocks(lines){
    let html = "", i = 0;
    while(i < lines.length){
      const line = lines[i];
      if(!line.trim()){ i++; continue; }

      /* 围栏代码块：内容原样保留，只转义 HTML */
      let m = line.match(RE_FENCE);
      if(m){
        const fence = m[1].charAt(0), len = m[1].length;
        const closeRe = new RegExp("^ {0,3}" + fence + "{" + len + ",}\\s*$");
        const buf = [];
        i++;
        while(i < lines.length && !closeRe.test(lines[i])){ buf.push(lines[i]); i++; }
        if(i < lines.length) i++;
        html += '<div class="mdCode"><button type="button" class="mdCopy" '
          + 'aria-label="复制代码" title="复制代码">' + MD_COPY_ICON + "</button>"
          + "<pre><code>" + escHtml(buf.join("\n")) + "</code></pre></div>";
        continue;
      }

      /* ATX 标题：结尾那串 # 是装饰，去掉 */
      m = line.match(RE_ATX);
      if(m){
        const lv = m[1].length;
        html += "<h" + lv + ">" + inline(m[2].replace(/\s+#+\s*$/, "").trim()) + "</h" + lv + ">";
        i++;
        continue;
      }

      /* 引用：连续 > 行（中间夹的 > 空行也算），内容递归解析；
         只有 > 没有内容的空引用不输出，免得留一条空色条 */
      if(RE_QUOTE.test(line)){
        const buf = [];
        while(i < lines.length){
          if(RE_QUOTE.test(lines[i])){ buf.push(lines[i].replace(RE_QUOTE, "")); i++; }
          else if(!lines[i].trim() && i + 1 < lines.length && RE_QUOTE.test(lines[i + 1])){ buf.push(""); i++; }
          else break;
        }
        const inner = blocks(buf);
        if(inner) html += "<blockquote>" + inner + "</blockquote>";
        continue;
      }

      /* 列表 */
      if(RE_ITEM.test(line)){
        const r = listBlock(lines, i);
        html += r.html;
        i = r.next;
        continue;
      }

      /* 表格 */
      if(isTableStart(line, lines[i + 1])){
        const headers = splitRow(line), seps = splitRow(lines[i + 1]);
        i += 2;
        let t = "<table><thead><tr>";
        headers.forEach((h, idx) => { t += "<th" + alignAttr(seps[idx]) + ">" + inline(h) + "</th>"; });
        t += "</tr></thead><tbody>";
        while(i < lines.length && lines[i].trim() && lines[i].indexOf("|") >= 0){
          const cells = splitRow(lines[i]);
          t += "<tr>";
          headers.forEach((h, idx) => {
            t += "<td" + alignAttr(seps[idx]) + ">" + inline(cells[idx] === undefined ? "" : cells[idx]) + "</td>";
          });
          t += "</tr>";
          i++;
        }
        html += t + "</tbody></table>";
        continue;
      }

      /* Setext 标题：本行是文字、下一行是 === 或 --- */
      if(i + 1 < lines.length && RE_SETEXT.test(lines[i + 1]) && !startsBlock(line, lines[i + 2])){
        const lv = lines[i + 1].trim().charAt(0) === "=" ? 1 : 2;
        html += "<h" + lv + ">" + inline(line.trim()) + "</h" + lv + ">";
        i += 2;
        continue;
      }

      /* 水平线 */
      if(RE_HR.test(line)){ html += "<hr>"; i++; continue; }

      /* 段落：连续普通行，行间保留换行 */
      const para = [];
      while(i < lines.length && lines[i].trim() && !startsBlock(lines[i], lines[i + 1])
            && !(i + 1 < lines.length && RE_SETEXT.test(lines[i + 1]))){
        para.push(lines[i]);
        i++;
      }
      if(!para.length){ para.push(line); i++; }
      html += "<p>" + para.map(inline).join("<br>") + "</p>";
    }
    return html;
  }

  const out = blocks(String(md).replace(/\r\n?/g, "\n").split("\n"));
  /* 最后统一还原占位符（链接地址、行内代码、转义字符） */
  return out.replace(/\x7f(\d+)\x7f/g, (m, n) => stash[n] === undefined ? "" : stash[n]);
}

/* ================== 代码块复制按钮 ==================
   文档弹窗（更新说明 / 使用说明 / 添加帮助 / 词库制作帮助）里的代码块右上角
   有一枚复制按钮，点一下把整段代码复制到剪贴板。
   mdToHtml() 只负责生成按钮，这里用事件委托统一处理点击——文档是异步塞进
   各个弹窗的，逐个绑监听会漏。 */
const MD_CHECK_ICON = '<svg class="mdCopyIcon" viewBox="0 0 24 24" width="17" height="17"'
  + ' aria-hidden="true" focusable="false"><path d="M4 12.5 9.5 18 20 6.5"></path></svg>';

function mdCopyText(text){
  /* 优先用剪贴板 API；非安全上下文（http 打开）或浏览器拒绝时退回旧方法 */
  if(navigator.clipboard && window.isSecureContext){
    return navigator.clipboard.writeText(text).then(()=>true).catch(()=>mdCopyFallback(text));
  }
  return Promise.resolve(mdCopyFallback(text));
}
function mdCopyFallback(text){
  try{
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0";
    document.body.appendChild(ta);
    ta.focus(); ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  }catch(e){ return false; }
}
document.addEventListener("click", e=>{
  const btn = e.target && e.target.closest ? e.target.closest(".mdCopy") : null;
  if(!btn) return;
  e.preventDefault();
  const box = btn.closest(".mdCode");
  const code = box ? box.querySelector("pre > code") : null;
  if(!code) return;
  mdCopyText(code.textContent).then(ok=>{
    if(btn.dataset.timer) clearTimeout(parseInt(btn.dataset.timer, 10));
    btn.classList.toggle("done", ok);
    btn.innerHTML = ok ? MD_CHECK_ICON : MD_COPY_ICON;
    btn.setAttribute("aria-label", ok ? "已复制" : "复制失败");
    btn.title = ok ? "已复制" : "复制失败，请手动选中";
    const t = setTimeout(()=>{
      btn.classList.remove("done");
      btn.innerHTML = MD_COPY_ICON;
      btn.setAttribute("aria-label", "复制代码");
      btn.title = "复制代码";
      delete btn.dataset.timer;
    }, 1600);
    btn.dataset.timer = String(t);
  });
});

/* ================== Markdown 文档弹窗 ==================
   更新说明 / 使用说明 / 添加帮助 / 词库制作帮助的正文都是从 res/*.md 现取的。
   以前是「取完再弹」，网络慢的时候点了像没反应，过几秒才蹦出来；
   现在先把弹窗打开、正文位置摆一行加载占位，拿到并转换完再换成正文。
   同一个弹窗可能被连点或关掉重开，用 token 认领结果：过期的响应直接丢掉，
   不会出现「后点的请求先回来，被先点的旧内容盖掉」。
   noWait = true 用于自动弹窗（版本更新提示）：不摆占位，取到再弹，免得一进页面
   先闪一下「正在加载」。 */
const mdLoadToken = {};
function mdLoadingHtml(){
  return '<div class="mdLoading" role="status" aria-live="polite">'
    + '<span class="mdSpin" aria-hidden="true"></span>正在加载…</div>';
}
function mdErrorHtml(err){
  const raw = String((err && err.message) || err || "");
  /* HTTP 状态类错误直接说清楚；fetch 本身失败（离线、服务器不可达）给一句人话 */
  const msg = /HTTP/.test(raw) ? raw : "网络请求失败，请检查网络后重试。";
  return '<div class="mdLoading mdLoadFail" role="alert">'
    + "<b>内容加载失败</b>"
    + '<span class="mdFailMsg">' + esc(msg) + "</span>"
    + '<button type="button" class="drawBtn mdRetry">重试</button></div>';
}
/* 打开弹窗 → 占位 → 取 md → 转 HTML 填进正文 */
function loadMdInto(modalId, contentId, url, noWait){
  const m = $(modalId), box = $(contentId);
  if(!m || !box) return;
  const token = (mdLoadToken[modalId] || 0) + 1;
  mdLoadToken[modalId] = token;
  const stale = () => mdLoadToken[modalId] !== token;
  if(!noWait){
    box.innerHTML = mdLoadingHtml();
    m.classList.remove("hidden");
  }
  fetch(url, {cache:"no-cache"})
    .then(res => {
      if(!res.ok) throw new Error(url + " 加载失败（HTTP " + res.status + "）");
      return res.text();
    })
    .then(md => {
      if(stale()) return;
      box.innerHTML = mdToHtml(md);
      if(noWait) m.classList.remove("hidden");
    })
    .catch(err => {
      if(stale()) return;
      /* 自动弹窗不去打扰用户：这次取不到就算了，下次进入还会再试 */
      if(noWait) return;
      box.innerHTML = mdErrorHtml(err);
      const retry = box.querySelector(".mdRetry");
      if(retry) retry.addEventListener("click", ()=>loadMdInto(modalId, contentId, url));
    });
}

/* ================== 更新提示 ==================
   拉取 update.md 转 HTML 并显示更新弹窗。
   auto = true 时是启动时的自动检查：不摆加载占位，取到才弹；取不到就静默跳过。
   手动入口（页脚「更新说明」、关于窗口里的链接）走自动弹窗的即时弹出。 */
function showUpdateModal(auto){
  $("updateVer").textContent = APP_VERSION;
  loadMdInto("updateModal", "updateContent", UPDATE_MD_URL, !!auto);
}
/* 已读版本号 !== 当前版本号时，自动弹出更新提示 */
async function checkUpdate(){
  let readVer = "";
  try{ readVer = localStorage.getItem(UPDATE_READ_KEY) || ""; }catch(e){}
  if(readVer === APP_VERSION) return;
  showUpdateModal(true);
}

/* ================== 班级与战绩渲染 ================== */
/* 班级选择：根据 LocalStorage 中的名单动态渲染 chips */
function renderChips(){
  const box = $("classChips");
  const rs = rosters();
  const names = Object.keys(rs);
  box.innerHTML = "";
  names.forEach(cls=>{
    const chip = document.createElement("div");
    chip.className = "chip" + (cls === S.cls ? " on" : "");
    chip.dataset.cls = cls;
    /* 键盘也能选班：chip 可聚焦，回车 / 空格切换（与词库 chip 同一套做法） */
    chip.tabIndex = 0;
    chip.setAttribute("role", "button");
    chip.setAttribute("aria-pressed", cls === S.cls ? "true" : "false");
    const cnt = document.createElement("span");
    cnt.className = "cnt";
    cnt.textContent = (rs[cls]||[]).length + " 人";
    const del = document.createElement("span");
    del.className = "clsDel";
    del.textContent = "×";
    del.title = "删除该班名单";
    del.tabIndex = 0;
    del.setAttribute("role", "button");
    del.setAttribute("aria-label", "删除班级名单：" + cls);
    chip.appendChild(document.createTextNode(cls));
    chip.appendChild(cnt);
    chip.appendChild(del);
    box.appendChild(chip);
  });
  const tip = $("noRosterTip");
  if(tip) tip.style.display = names.length ? "none" : "";
  const row = document.querySelector(".classRow");
  if(row) row.classList.toggle("has-roster", names.length > 0);
}
/* 战绩列表的日期标题：今天 / 昨天 / 11月2日 周日（跨年带年份） */
function dayLabel(d){
  const now = new Date();
  const dayStart = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((dayStart(now) - dayStart(d)) / 86400000);
  if(diff === 0) return "今天";
  if(diff === 1) return "昨天";
  const md = (d.getMonth()+1) + "月" + d.getDate() + "日";
  const w = "日一二三四五六"[d.getDay()];
  const date = d.getFullYear() === now.getFullYear() ? md : d.getFullYear() + "年" + md;
  return date + " 周" + w;
}
/* ================== 战绩列表 ==================
   窗口顶部可切「全部 / 近 30 天 / 近 7 天」，列表与「导出当前范围」都跟着走；
   每一天、每一场右侧的 ⬇ 可以单独导出那一天 / 那一场。范围含今天，共 N 个自然日。 */
let hisRange = 0;                 /* 0 = 全部，7 / 30 = 近 N 天 */
function hisDayStart(offset){
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - offset);
  return d.getTime();
}
/* 当前班级的全部记录（倒序），再按范围过滤 */
function hisFiltered(){
  const all = loadHis(S.cls).matches.slice().sort((a, b) => b.t - a.t);
  if(!hisRange) return all;
  const from = hisDayStart(hisRange - 1);
  return all.filter(m => m.t >= from);
}
/* 范围内的胜负统计：胜场只算双人局 */
function hisStats(list){
  const wins = {};
  let solo = 0;
  list.forEach(m => {
    if(m.solo){ solo++; return; }
    if(m.s1 > m.s2) wins[m.p1] = (wins[m.p1] || 0) + 1;
    else if(m.s2 > m.s1) wins[m.p2] = (wins[m.p2] || 0) + 1;
  });
  const top = Object.entries(wins).sort((a, b) => b[1] - a[1])[0];
  return {
    total: list.length, solo: solo, duo: list.length - solo,
    winTop: top ? { name: top[0], n: top[1] } : null
  };
}
const hisDayKey = d => d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
/* 一场比赛的说明行：模式 / 词库 / 题量 / 时分（旧记录没有题量就不显示） */
function hisMetaText(m, d){
  const parts = [];
  if(m.mode === "knockout") parts.push("淘汰制 " + (m.cap || 100));
  else if(m.mode === "accumulate") parts.push("累加制 " + (m.cap || 100));
  if(m.unit) parts.push(m.unit);
  if(m.q) parts.push(m.q + " 题");
  parts.push(pad2(d.getHours()) + ":" + pad2(d.getMinutes()));
  return parts.join(" · ");
}

function renderHisBody(){
  const body = $("hisBody"), clearBtn = $("clearBtn"), expBtn = $("hisExportBtn");
  if(!body) return;
  const h = loadHis(S.cls);
  const list = hisFiltered();
  document.querySelectorAll("#hisTabs .hisTab").forEach(b =>
    b.classList.toggle("on", (Number(b.dataset.days) || 0) === hisRange));
  if(!list.length){
    body.innerHTML = h.matches.length
      ? '<div class="hisEmpty">这个范围里还没有比赛记录。<br>切到「全部」就能看到更早的战绩。</div>'
      : '<div class="hisEmpty">这个班级还没有比赛记录。<br>打完一局，这里会按日期列出每场比分，并可导出成 HTML。</div>';
    if(clearBtn) clearBtn.classList.toggle("hidden", !h.matches.length);
    if(expBtn) expBtn.disabled = true;
    return;
  }
  if(clearBtn) clearBtn.classList.remove("hidden");
  if(expBtn) expBtn.disabled = false;

  const st = hisStats(list);
  const rec = Object.entries(h.streaks || {}).sort((a, b) => b[1] - a[1])[0];
  let html = '<div class="hisStats">'
    + '<div class="hisStat"><b>' + st.total + '</b><i>场次</i></div>';
  if(st.winTop) html += '<div class="hisStat"><b>' + esc(dispName(st.winTop.name)) + ' ' + st.winTop.n
    + '</b><i>胜场王</i></div>';
  /* 连击纪录按班级整库存，不随范围缩小，所以单独标「纪录」 */
  if(rec) html += '<div class="hisStat"><b>x' + rec[1] + '</b><i>' + esc(dispName(rec[0])) + ' 连击纪录</i></div>';
  if(st.solo) html += '<div class="hisStat"><b>' + st.duo + ' / ' + st.solo + '</b><i>双人 / 单人</i></div>';
  html += "</div>";

  /* 按日期分组，同一天折叠在一个日期标题下 */
  const groups = [];
  list.forEach(m => {
    const d = new Date(m.t), k = hisDayKey(d);
    let g = groups[groups.length - 1];
    if(!g || g.key !== k){ g = { key: k, d: d, items: [] }; groups.push(g); }
    g.items.push(m);
  });
  groups.forEach(g => {
    html += '<div class="dateHead"><span>' + dayLabel(g.d) + '</span><i>' + g.items.length + ' 场</i>'
      + '<button class="hisExp" data-day="' + g.key + '" title="导出这一天">⬇</button></div>';
    g.items.forEach(m => {
      const d = new Date(m.t);
      const meta = '<div class="hisMeta">' + esc(hisMetaText(m, d)) + "</div>";
      if(m.solo){
        html += '<div class="hisItem"><div class="hisLeft">'
          + '<div class="hisMain">' + esc(dispName(m.p)) + ' <b>' + m.s + '</b> 分'
          + '<i class="tagSolo">单人</i></div>' + meta + "</div>"
          + '<div class="hisRight"><button class="hisExp" data-t="' + m.t + '" title="导出这一场">⬇</button></div>'
          + "</div>";
        return;
      }
      const resCls = m.s1 === m.s2 ? "draw" : (m.s1 > m.s2 ? "red" : "blue");
      const resTxt = m.s1 === m.s2 ? "平局" : ((m.s1 > m.s2 ? dispName(m.p1) : dispName(m.p2)) + " 胜");
      html += '<div class="hisItem"><div class="hisLeft">'
        + '<div class="hisMain">' + esc(dispName(m.p1)) + ' <b>' + m.s1 + '</b> : <b>' + m.s2 + '</b> '
        + esc(dispName(m.p2)) + '</div>' + meta + "</div>"
        + '<div class="hisRight"><span class="hisRes ' + resCls + '">' + esc(resTxt) + "</span>"
        + '<button class="hisExp" data-t="' + m.t + '" title="导出这一场">⬇</button></div>'
        + "</div>";
    });
  });
  body.innerHTML = html;
}

function renderHistory(){
  const t = $("hisTitle"); if(t) t.textContent = S.cls ? ("📊 " + S.cls + " 战绩") : "📊 战绩";
  renderChips();
  renderHisBody();
  /* 未开启「错词优先复现」时不显示待复现错词（即使历史上有 wrongs 数据） */
  const rw = S.rememberWrong ? reviewWords(S.cls).length : 0;
  let info = "";
  /* 临时体验（无班级）的擂主只在本会话内有效，不标注「本地记忆」 */
  if(redName) info += "擂主已就位：" + esc(dispName(redName)) + (champFixed && S.cls ? "（本地记忆）" : "") + "。";
  if(rw) info += "🔁 待复现 " + rw + " 个错词。";
  /* 临时体验没有「抽取」动作，底部状态行留空，避免与上方提示重复 */
  $("drawInfo").textContent = info || (S.cls
    ? "先抽擂主（红方），再抽挑战者（蓝方）。"
    : "");

  /* 名单载入状态：直观确认名单已导入、还剩多少人没抽 */
  if(!S.cls){
    $("rosterInfo").textContent = "💡 还没有班级名单：可直接在下方输入名字体验一局，或点「✏️ 名单编辑器」新建班级后导入 TXT。";
    return;
  }
  const roster = rosters()[S.cls] || [];
  $("rosterInfo").textContent = roster.length
    ? "✅ 名单已载入：" + S.cls + " · 共 " + roster.length + " 人"
    : "⚠ 「" + S.cls + "」名单为空：可在「✏️ 名单编辑器」里导入 TXT 或逐个添加，也可直接输入名字（这局的战绩会记到本班）。";
}

/* ================== 战绩导出（HTML） ==================
   scope：{type:"range"} 当前范围 / {type:"day", key} 某一天 / {type:"match", t} 某一场。
   导出内容与窗口里看到的范围一致，且只取当前班级的记录（按班级隔离）。
   产物是自带样式的独立网页，双击能看，也能直接打印或发到班级群。 */
const HIS_HTML_CSS = [
":root{--red:#e05555;--red-d:#c0392b;--red-bg:#fdecea;--blue:#4a7fe0;--blue-d:#2c5cb8;",
"      --blue-bg:#ecf2fe;--ink:#1f242e;--ink2:#3a4150;--muted:#79808f;--line:#e3e8f1;}",
"*{box-sizing:border-box;}",
"body{margin:0;padding:34px 5vw 48px;background:#f4f6fb;color:var(--ink);",
"     font-family:'PingFang SC','Microsoft YaHei','Noto Sans SC','Noto Sans CJK SC','MiSans','HarmonyOS Sans SC','HarmonyOS Sans',sans-serif;font-size:17px;line-height:1.55;}",
".sheet{max-width:1040px;margin:0 auto;}",
"h1{font-size:32px;margin:0 0 6px;}",
".meta{font-size:15px;color:var(--muted);margin-bottom:6px;}",
".meta b{color:var(--blue-d);}",
".sum{display:flex;gap:26px;flex-wrap:wrap;background:#fff;border:1px solid var(--line);",
"     border-radius:14px;padding:14px 20px;margin:18px 0 22px;box-shadow:0 2px 10px rgba(28,39,72,.05);}",
".sum div{display:flex;flex-direction:column;}",
".sum span{font-size:13px;color:var(--muted);letter-spacing:1px;}",
".sum b{font-size:26px;font-weight:800;color:var(--ink);font-variant-numeric:tabular-nums;}",
".hero{background:#fff;border:1px solid var(--line);border-radius:16px;padding:22px 24px;margin:18px 0 22px;",
"      text-align:center;box-shadow:0 2px 10px rgba(28,39,72,.05);}",
".hero .score{font-size:44px;font-weight:800;line-height:1.2;font-variant-numeric:tabular-nums;}",
".hero .score .r{color:var(--red);} .hero .score .b{color:var(--blue);}",
".hero .res{display:inline-block;margin-top:10px;font-size:17px;font-weight:700;border-radius:10px;padding:4px 16px;}",
".hero .res.red{background:var(--red-bg);color:var(--red-d);}",
".hero .res.blue{background:var(--blue-bg);color:var(--blue-d);}",
".hero .res.draw{background:#eef2f9;color:var(--muted);}",
".day{margin-bottom:24px;}",
".day h2{font-size:20px;margin:0 0 10px;padding:8px 14px;border-left:5px solid var(--blue);",
"        border-radius:0 8px 8px 0;background:linear-gradient(90deg,#e8f0fe,transparent);}",
".day h2 small{font-size:14px;font-weight:600;color:var(--muted);margin-left:10px;}",
"table{width:100%;border-collapse:collapse;background:#fff;border:1px solid var(--line);",
"      border-radius:12px;overflow:hidden;}",
"th,td{padding:9px 12px;text-align:left;border-bottom:1px solid var(--line);font-size:16px;}",
"th{background:#eef2f9;color:var(--ink2);font-size:14px;letter-spacing:1px;white-space:nowrap;}",
"tr:last-child td{border-bottom:none;}",
"td.hm{width:72px;color:var(--muted);font-variant-numeric:tabular-nums;}",
"td.num{font-weight:800;font-variant-numeric:tabular-nums;text-align:center;white-space:nowrap;}",
"td.res{width:96px;font-weight:700;}",
"td.res.red{color:var(--red-d);} td.res.blue{color:var(--blue-d);} td.res.draw{color:var(--muted);}",
"td.mini{color:var(--muted);font-size:15px;}",
".solo{font-size:13px;color:var(--blue-d);background:var(--blue-bg);border-radius:8px;padding:1px 8px;}",
".foot{margin-top:30px;font-size:13px;color:var(--muted);text-align:center;letter-spacing:1px;}",
".empty{padding:40px;text-align:center;color:var(--muted);background:#fff;border-radius:14px;}",
"@media (max-width:760px){",
"  body{font-size:15px;padding:20px 14px 32px;}",
"  h1{font-size:24px;} .sum b{font-size:22px;} .hero .score{font-size:32px;}",
"  th,td{padding:7px 8px;font-size:14px;}",
"  td.unit,th.unit{display:none;}",
"}",
"@media print{",
"  body{background:#fff;padding:0;}",
"  .sum,.hero,table{box-shadow:none;}",
"  .day{break-inside:avoid;}",
"}"
].join("\n");

function hisScopeMatches(scope){
  const all = loadHis(S.cls).matches.slice().sort((a, b) => b.t - a.t);
  if(scope.type === "day") return all.filter(m => hisDayKey(new Date(m.t)) === scope.key);
  if(scope.type === "match") return all.filter(m => m.t === scope.t);
  if(!hisRange) return all;
  return all.filter(m => m.t >= hisDayStart(hisRange - 1));
}
/* 范围文案：窗口里怎么叫，导出文件里就怎么写 */
function hisScopeLabel(scope){
  if(scope.type === "day"){
    const p = scope.key.split("-").map(Number);
    return dayLabel(new Date(p[0], p[1] - 1, p[2]));
  }
  if(scope.type === "match"){
    const d = new Date(scope.t);
    return dayLabel(d) + " " + pad2(d.getHours()) + ":" + pad2(d.getMinutes()) + " 单场";
  }
  return hisRange ? ("近 " + hisRange + " 天") : "全部";
}
function hisBuildHtml(scope, list){
  const st = resultStamp();
  const cls = S.cls || "未选班级";
  const label = hisScopeLabel(scope);
  const s = hisStats(list);
  /* 单场：顶部给一块大比分，多场：按日期分表 */
  let hero = "";
  if(scope.type === "match" && list[0]){
    const m = list[0], d = new Date(m.t);
    const when = '<div class="meta">' + esc(hisMetaText(m, d)) + "</div>";
    if(m.solo){
      hero = '<div class="hero"><div class="score"><span class="r">' + esc(dispName(m.p)) + " " + m.s
        + '</span></div><div class="res draw">单人作答</div>' + when + "</div>";
    }else{
      const rc = m.s1 === m.s2 ? "draw" : (m.s1 > m.s2 ? "red" : "blue");
      const rt = m.s1 === m.s2 ? "平局" : ((m.s1 > m.s2 ? dispName(m.p1) : dispName(m.p2)) + " 胜");
      hero = '<div class="hero"><div class="score"><span class="r">' + esc(dispName(m.p1)) + " " + m.s1
        + '</span> : <span class="b">' + m.s2 + " " + esc(dispName(m.p2)) + "</span></div>"
        + '<div class="res ' + rc + '">' + esc(rt) + "</div>" + when + "</div>";
    }
  }
  /* 按日期分组的小节 */
  const groups = [];
  list.forEach(m => {
    const d = new Date(m.t), k = hisDayKey(d);
    let g = groups[groups.length - 1];
    if(!g || g.key !== k){ g = { key: k, d: d, items: [] }; groups.push(g); }
    g.items.push(m);
  });
  const sections = groups.map(g => {
    const rows = g.items.map(m => {
      const d = new Date(m.t), hm = pad2(d.getHours()) + ":" + pad2(d.getMinutes());
      const mode = m.mode === "knockout" ? "淘汰制 " + (m.cap || 100)
                 : m.mode === "accumulate" ? "累加制 " + (m.cap || 100) : "无限制";
      if(m.solo) return "<tr>"
        + '<td class="hm">' + hm + "</td>"
        + "<td>" + esc(dispName(m.p)) + ' <span class="solo">单人</span></td>'
        + '<td class="mini">—</td>'
        + '<td class="num">' + m.s + " 分</td>"
        + '<td class="res draw">单人</td>'
        + "<td>" + mode + "</td>"
        + '<td class="mini unit">' + esc(m.unit || "—") + "</td>"
        + '<td class="num">' + (m.q ? m.q + " 题" : "—") + "</td>"
        + "</tr>";
      const rc = m.s1 === m.s2 ? "draw" : (m.s1 > m.s2 ? "red" : "blue");
      const rt = m.s1 === m.s2 ? "平局" : ((m.s1 > m.s2 ? dispName(m.p1) : dispName(m.p2)) + " 胜");
      return "<tr>"
        + '<td class="hm">' + hm + "</td>"
        + "<td>" + esc(dispName(m.p1)) + "</td>"
        + "<td>" + esc(dispName(m.p2)) + "</td>"
        + '<td class="num">' + m.s1 + " : " + m.s2 + "</td>"
        + '<td class="res ' + rc + '">' + esc(rt) + "</td>"
        + "<td>" + mode + "</td>"
        + '<td class="mini unit">' + esc(m.unit || "—") + "</td>"
        + '<td class="num">' + (m.q ? m.q + " 题" : "—") + "</td>"
        + "</tr>";
    }).join("");
    return '<section class="day">'
      + "<h2>" + dayLabel(g.d) + "<small>" + g.items.length + " 场</small></h2>"
      + "<table><thead><tr><th>时间</th><th>红方 / 选手</th><th>蓝方</th><th>比分</th>"
      + "<th>结果</th><th>计分模式</th><th class='unit'>词库</th><th>题量</th></tr></thead>"
      + "<tbody>" + rows + "</tbody></table></section>";
  }).join("");

  return [
    "<!DOCTYPE html>",
    '<html lang="zh-CN">',
    "<head>",
    '<meta charset="UTF-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    "<title>战绩记录 · " + esc(cls) + " · " + esc(label) + "</title>",
    "<style>", HIS_HTML_CSS, "</style>",
    "</head>",
    "<body>",
    '<div class="sheet">',
    "<h1>📊 战绩记录</h1>",
    '<div class="meta">班级：<b>' + esc(cls) + "</b>　·　范围：<b>" + esc(label)
      + "</b>　·　导出时间：" + st.day + " " + st.hm + "</div>",
    hero,
    '<div class="sum">',
    "<div><span>场次</span><b>" + s.total + "</b></div>",
    "<div><span>双人 / 单人</span><b>" + s.duo + " / " + s.solo + "</b></div>",
    s.winTop ? "<div><span>胜场王</span><b>" + esc(dispName(s.winTop.name)) + " " + s.winTop.n + " 胜</b></div>" : "",
    "</div>",
    sections || '<div class="empty">该范围内还没有比赛记录。</div>',
    '<div class="foot">词汇擂台 PK · 战绩记录　·　' + esc(cls) + "　·　" + st.day + "</div>",
    "</div>",
    "</body>",
    "</html>"
  ].join("\n");
}
function hisFileName(scope){
  const st = resultStamp();
  const cls = (S.cls || "未选班级").replace(/[\\/:*?"<>|\s　]/g, "");
  let tag = "全部";
  if(scope.type === "day") tag = scope.key;
  else if(scope.type === "match"){
    const d = new Date(scope.t);
    tag = "单场_" + hisDayKey(d) + "-" + pad2(d.getHours()) + pad2(d.getMinutes());
  }else if(hisRange) tag = "近" + hisRange + "天";
  return "战绩_" + cls + "_" + tag + "_" + st.file + ".html";
}
function hisExport(scope){
  const list = hisScopeMatches(scope);
  if(!list.length){
    dlgAlert("这个范围里还没有比赛记录。", { type: "warning", title: "暂无数据" });
    return;
  }
  const name = hisFileName(scope);
  try{
    downloadHtmlFile(hisBuildHtml(scope, list), name);
    dlgAlert("已导出「" + esc(name) + "」<br>双击就能用浏览器打开，也可以直接打印或发到班级群。",
      { type: "success", title: "已导出", html: true });
  }catch(e){
    dlgAlert("导出失败：" + esc(e.message), { type: "error", title: "导出失败" });
  }
}

/* ================== 抽人 ================== */
function resetDrawn(){ drawnPool = shuffle(rosters()[S.cls] || []); }
function takeName(exclude){
  if(!rosters()[S.cls] || !rosters()[S.cls].length) return "";
  if(!drawnPool.length) resetDrawn();
  /* 以 @ 开头的名字不计入随机抽取（仅手动输入/选择可用） */
  const isGhost = n => n.replace(/^\s+/, "").startsWith("@");
  let idx = drawnPool.findIndex(n => n !== exclude && !isGhost(n));
  if(idx < 0){ resetDrawn(); idx = drawnPool.findIndex(n => n !== exclude && !isGhost(n)); }
  if(idx < 0) return "";
  return drawnPool.splice(idx, 1)[0];
}
/* 手输名字解析：若名单中存在 @前缀 的对应名字（@张三 / @ 张三），则返回带@的原始名；
   否则返回用户输入本身。显示层统一用 dispName 去掉@，内部存储与抽人逻辑保留@标记。 */
function resolveGhostName(input){
  if(!input) return "";
  if(input.replace(/^\s+/, "").startsWith("@")) return input;
  const roster = rosters()[S.cls] || [];
  const match = roster.find(n => n.replace(/^@\s*/, "") === input);
  return match || input;
}
function animateDraw(boxId, finalName, done){
  const names = rosters()[S.cls] || ["?"];
  const box = $(boxId);
  const shell = box.parentElement;                 /* 抽取中给外框加虚线闪烁 */
  if(shell) shell.classList.add("drawing");
  let ticks = 0;
  const iv = setInterval(()=>{
    box.textContent = dispName(names[(Math.random()*names.length)|0]);
    if(++ticks > 15){
      clearInterval(iv);
      box.textContent = dispName(finalName) || "—";
      if(shell) shell.classList.remove("drawing");
      beep(880, .1);
      if(done) done();
    }
  }, 70);
}
function refreshNameBoxes(){
  $("redNameBox").textContent = dispName(redName) || "待抽取";
  $("blueNameBox").textContent = dispName(blueName) || "待抽取";
  const h = $("drawHint");
  if(h) h.textContent = hasRoster()
    ? "点名字框抽取，也可手动输入"
    : "直接输入名字即可开始";
  /* 没有名单时「选择」无意义（选名列表为空），收起入口 */
  const pick = $("pickBtn");
  if(pick) pick.style.display = hasRoster() ? "" : "none";
  /* 手输框显示不带@的名字，内部 redName/blueName 可能存的是带@的幽灵名 */
  $("m1").value = dispName(redName);
  $("m2").value = dispName(blueName);
  syncAnswerHint();
}
/* 临时体验：没有名单时直接展开手输区，免去用户去找「输入」小链接 */
function enterManualMode(focusId){
  manualMode = true;
  $("manualRow").classList.remove("hidden");
  $("manualBtn").textContent = "收起";
  if(focusId){
    const el = $(focusId);
    if(el){ el.focus(); el.select(); }
  }
}

/* ================== 选名弹窗 ================== */
function renderPickGrid(){
  const grid = $("pickGrid");
  const roster = rosters()[S.cls] || [];
  grid.innerHTML = "";
  if(!roster.length){
    grid.innerHTML = '<div class="pickEmpty">当前班级还没有名单，请在「✏️ 名单编辑器」里导入 TXT 或添加名字</div>';
    return;
  }
  const cur = pickSide === "red" ? redName : blueName;
  roster.forEach(n=>{
    const el = document.createElement("div");
    el.className = "pickName" + (n === cur ? " cur" : "");
    el.textContent = dispName(n);
    /* 选名列表同样支持键盘：聚焦后回车 / 空格即选中 */
    el.tabIndex = 0;
    el.setAttribute("role", "button");
    const choose = ()=>{
      if(pickSide === "red"){ redName = n; champFixed = false; }
      else { blueName = n; }
      refreshNameBoxes(); renderHistory();
      $("pickModal").classList.add("hidden");
    };
    el.addEventListener("click", choose);
    el.addEventListener("keydown", e=>{
      if(e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault(); choose();
    });
    grid.appendChild(el);
  });
}

/* ================== 词库弹窗与限时 ================== */
/* 创建一个词库 chip（含选中状态和删除按钮） */
function createLibChip(tag, file, displayText){
  const chip = document.createElement("div");
  chip.className = "libChip" + (tempUnits.includes(tag) ? " on" : "");
  chip.dataset.tag = tag;
  /* 键盘也能选：chip 本身可聚焦，回车 / 空格切换选中（同主页的「临时赛」开关） */
  chip.tabIndex = 0;
  chip.setAttribute("role", "button");
  chip.setAttribute("aria-pressed", tempUnits.includes(tag) ? "true" : "false");
  /* 名字与操作分成两个子元素：名字可以换行，右侧的预览 / 删除始终贴边 */
  const name = document.createElement("span");
  name.className = "libName";
  name.textContent = displayText || file;
  chip.appendChild(name);

  const acts = document.createElement("span");
  acts.className = "libBtns";
  const eye = document.createElement("span");
  eye.className = "libEye";
  eye.dataset.tag = tag;
  eye.textContent = "👁";
  eye.title = "预览词库内容";
  eye.tabIndex = 0;
  eye.setAttribute("role", "button");
  eye.setAttribute("aria-label", "预览词库：" + (displayText || file));
  acts.appendChild(eye);

  if(file === "custom"){
    chip.classList.add("customLib");
    const del = document.createElement("span");
    del.className = "libDel";
    del.textContent = "×";
    del.title = "删除此自定义词库";
    del.tabIndex = 0;
    del.setAttribute("role", "button");
    del.setAttribute("aria-label", "删除词库：" + (displayText || file));
    del.addEventListener("click", async e=>{
      e.stopPropagation();
      const ok = await dlgConfirm(
        "确定删除自定义词库「" + ((LIB_INFO[tag] && LIB_INFO[tag].name) || tag) + "」吗？此操作不可恢复。",
        { type: "error", title: "删除词库", okText: "确认删除", cancelText: "保留" });
      if(!ok) return;
      deleteCustomLib(tag);
      tempUnits = tempUnits.filter(t => t !== tag);
      renderLibChips();
    });
    acts.appendChild(del);
  }
  chip.appendChild(acts);
  return chip;
}

/* ================== 词库预览 / 导出 ==================
   预览与导出共用一份内容：直接从游戏正在用的 LIB / CHUNKS 里按 tag 取，
   而不是回头再读 lib/*.json——这样自定义词库走同一条路，导出的也就是实际出题用的那份数据。 */
const CHUNK_FAMILY = { prep:"介词搭配", phr:"动词短语", coll:"固定搭配" };
let libViewTag = "";
function libViewName(tag){
  const info = LIB_INFO[tag] || {};
  return (info.label && info.name) ? info.label + "　" + info.name : (info.name || tag);
}
function libWordsOf(tag){
  return LIB.filter(w => w[2] === tag).map(w => [w[0], w[1]]);
}
function libChunksOf(tag){
  /* 片段不足两段按「没有」处理，和出题时一致，导回去也不会多出一个假的重组题 */
  return CHUNKS.filter(c => c[6] === tag)
    .map(c => [c[0], c[1], c[2], c[3], c[4], (c[5] && c[5].length > 1) ? c[5].slice() : null]);
}
function openLibView(tag){
  if(!LIB_INFO[tag]) return;
  libViewTag = tag;
  $("libViewTitle").textContent = "📖 " + libViewName(tag);
  $("libViewSearch").value = "";
  renderLibView();
  /* 标题带上了词库名，读屏的对话框标签也一起换 */
  const box = $("libViewModal").querySelector(".modalBox");
  if(box) box.setAttribute("aria-label", "预览词库：" + libViewName(tag));
  $("libViewModal").classList.remove("hidden");
}
function renderLibView(){
  const tag = libViewTag;
  if(!tag) return;
  const words = libWordsOf(tag), chunks = libChunksOf(tag);
  const kw = $("libViewSearch").value.trim().toLowerCase();
  const hit = x => !kw || String(x[0]).toLowerCase().indexOf(kw) >= 0
    || String(x[1] || "").toLowerCase().indexOf(kw) >= 0;
  const w = words.filter(hit), c = chunks.filter(hit);
  $("libViewMeta").textContent = words.length + " 个单词 · " + chunks.length + " 个词块"
    + (kw ? "　筛选出 " + (w.length + c.length) + " 条" : "");
  const row = (en, cn, kind) => '<div class="lvRow">'
    + '<span class="lvEn">' + esc(String(en)) + "</span>"
    + '<span class="lvCn">' + esc(String(cn || "")) + "</span>"
    + (kind ? '<span class="lvTag">' + esc(kind) + "</span>" : "")
    + "</div>";
  const sec = (title, list, kindOf) => list.length
    ? '<div class="lvSec">' + title + " · " + list.length + " 条</div>"
      + list.map(x => row(x[0], x[1], kindOf ? kindOf(x) : "")).join("")
    : "";
  $("libViewBody").innerHTML =
    sec("单词", w) + sec("词块", c, x => CHUNK_FAMILY[x[2]] || "词块")
    || '<div class="lvEmpty">没有匹配的内容，换个关键词试试。</div>';
}
function exportLibView(){
  const tag = libViewTag;
  if(!tag) return;
  const info = LIB_INFO[tag] || {};
  const name = info.name || tag;
  const data = { name, title: info.title || name, words: libWordsOf(tag), chunks: libChunksOf(tag) };
  if(info.label) data.label = info.label;      /* 保留「必修1 U1」；导入时用不上也不碍事 */
  const file = ("词库_" + libViewName(tag)).replace(/[\\/:*?"<>|\s　]+/g, "_") + ".json";
  try{
    const blob = new Blob([JSON.stringify(data, null, 1)], {type:"application/json;charset=utf-8"});
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = file;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(()=>URL.revokeObjectURL(url), 15000);
    dlgAlert("已导出「" + esc(file) + "」<br>可以直接改里面的词条，再用「📥 导入本地词库（JSON）」加回来。",
      { type:"success", title:"已导出", html:true });
  }catch(e){
    dlgAlert("导出失败：" + esc(e.message), { type:"error", title:"导出失败" });
  }
}

/* 词库 tag 属于哪一册（b1~b7）；自定义词库返回空串 */
function bookOfTag(tag){
  const f = WORD_BANK_FILES.find(x => x.tag === tag);
  const m = f && /^(b[1-7])u/.exec(f.file);
  return m ? m[1] : "";
}

/* 内置词库的全部 tag */
function builtinTags(){
  return WORD_BANK_FILES.filter(x => x.file !== "custom").map(x => x.tag);
}
/* 批量选中 / 取消：一次改完再重绘，避免连点多次 */
function setLibUnits(tags, on){
  if(on) tags.forEach(t => { if(!tempUnits.includes(t)) tempUnits.push(t); });
  else tempUnits = tempUnits.filter(t => !tags.includes(t));
  renderLibChips();
}

function renderLibChips(){
  /* ===== 内置词库：按册分组，每册可折叠（默认收起，已选词库所在册展开） ===== */
  const groupsBox = $("builtinGroups");
  const panel = $("builtinPanel");
  const keepScroll = panel ? panel.scrollTop : 0;
  groupsBox.innerHTML = "";
  const builtin = WORD_BANK_FILES.filter(x => x.file !== "custom");
  BOOK_ORDER.forEach(bk => {
    const items = builtin.filter(x => x.file.startsWith(bk));
    if(!items.length) return;
    const group = document.createElement("div");
    group.className = "libGroup" + (libOpenBooks.has(bk) ? "" : " collapsed");
    group.dataset.book = bk;

    const tags = items.map(x => x.tag);
    const picked = items.filter(x => tempUnits.includes(x.tag)).length;

    /* 标题条：左侧是可点击的折叠开关，右侧是本册的全选 / 清空 */
    const head = document.createElement("div");
    head.className = "libGroupHead";

    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "libGroupTitle";
    toggle.innerHTML = '<span class="libGTName">' + BOOK_NAMES[bk] + '</span>'
      + '<span class="libGTMeta">' + (picked ? "已选 " + picked + " 个" : "共 " + items.length + " 个单元") + '</span>'
      + '<span class="libGTArrow" aria-hidden="true"></span>';
    toggle.addEventListener("click", ()=>{
      const collapsed = group.classList.toggle("collapsed");
      if(collapsed) libOpenBooks.delete(bk);
      else{
        libOpenBooks.add(bk);
        /* 展开靠下的册时，把它带进可视区，免得只看到半截内容 */
        group.scrollIntoView({block:"nearest", behavior:"smooth"});
      }
    });
    head.appendChild(toggle);

    const acts = document.createElement("span");
    acts.className = "libGTActs";
    const mkAct = (label, fn) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "libAct";
      btn.textContent = label;
      btn.addEventListener("click", fn);
      return btn;
    };
    acts.appendChild(mkAct("全选", ()=>{
      libOpenBooks.add(bk);          /* 选完顺手展开，让用户看到结果 */
      setLibUnits(tags, true);
      const g = groupsBox.querySelector('.libGroup[data-book="' + bk + '"]');
      if(g) g.scrollIntoView({block:"nearest", behavior:"smooth"});
    }));
    acts.appendChild(mkAct("清空", ()=> setLibUnits(tags, false)));
    head.appendChild(acts);
    group.appendChild(head);

    const chipsBox = document.createElement("div");
    chipsBox.className = "libChips";
    items.forEach(({file, tag}) => {
      const info = LIB_INFO[tag];
      const uNum = "U" + file.replace(/^b\d+u/, "");
      const text = info ? (uNum + " - " + info.name) : file;
      chipsBox.appendChild(createLibChip(tag, file, text));
    });
    group.appendChild(chipsBox);
    groupsBox.appendChild(group);
  });
  if(panel) panel.scrollTop = keepScroll;
  /* ===== 自定义词库 ===== */
  const customBox = $("customChips");
  customBox.innerHTML = "";
  const custom = WORD_BANK_FILES.filter(x => x.file === "custom");
  if(!custom.length){
    customBox.innerHTML = '<div style="color:#999;font-size:18px;padding:24px 0;text-align:center">暂无自定义词库，点击上方按钮导入</div>';
  }else{
    custom.forEach(({file, tag}) => {
      const info = LIB_INFO[tag];
      customBox.appendChild(createLibChip(tag, file, info ? info.name : tag));
    });
  }
  $("libHint").textContent = tempUnits.length === 0 ? "点击切换选中，点 👁 看词条"
    : (tempUnits.length === 1 ? "已选 1 个词库" : "已选 " + tempUnits.length + " 个词库（混合出题）");
}
function updateLibBtn(){
  const n = S.units.length;
  $("openLibModal").textContent = n ? "📚 已选 " + n + " 个词库" : "📚 选择词库";
  renderLibPrev();
}
/* 已选词库预览：显示「必修1 Unit1」这样的小标签，最多 5 个，其余用省略号 */
function renderLibPrev(){
  const box = $("libPrev");
  if(!box) return;
  const tags = S.units || [];
  box.innerHTML = "";
  box.classList.toggle("hidden", !tags.length);
  if(!tags.length) return;
  const nameOf = tag => {
    const info = LIB_INFO[tag];
    if(!info) return tag;
    /* 内置词库的 label 形如「必修1 U1」，换成更易读的「必修1 Unit1」；
       必修1 U0 是 Welcome Unit，没有「Unit0」这种叫法，直接写「必修1 Welcome」 */
    const base = info.label || info.name || tag;
    if(/\s*U0$/i.test(base)) return base.replace(/\s*U0$/i, " Welcome");
    return base.replace(/\s*U(\d+)$/i, " Unit$1");
  };
  tags.slice(0, 5).forEach(tag => {
    const el = document.createElement("span");
    el.className = "libPrevTag";
    el.textContent = nameOf(tag);
    box.appendChild(el);
  });
  if(tags.length > 5){
    const more = document.createElement("span");
    more.className = "libPrevMore";
    more.textContent = "…";
    box.appendChild(more);
  }
  box.title = "已选 " + tags.length + " 个词库：" + tags.map(nameOf).join("、");
}
/* 限时：格式化秒数为 m:ss */
function fmtDur(sec){
  const m = Math.floor(sec/60), s = sec%60;
  return m + ":" + (s<10?"0":"") + s;
}
/* 限时按钮文字 */
function updateDurBtn(){
  $("openDurModal").textContent = "⏱ 限时 " + fmtDur(S.dur);
}
/* 弹窗中间显示当前选择的限时 */
function renderDurPicker(val){
  $("durValue").textContent = fmtDur(val);
}

/* ================== 配置恢复 ================== */
function restoreCfg(){
  /* 先按当前班级重置，避免沿用上一个班级的词库/时长 */
  S.units = [];
  S.dur = 60;
  S.wordsOnly = true;      /* 新用户默认只出单词题，词块需自行开启 */
  S.rememberWrong = false;
  S.questionTimeout = true;
  S.questionTimeoutDur = 5;
  S.comboBonus = true;
  S.wrongPenalty = false;
  S.scoreMode = "open";
  S.scoreCap = 100;
  S.mode = "mix";          /* 单词出题方向：混合 / 中→英 / 英→中 */
  try{
    const c = JSON.parse(localStorage.getItem("vpk_cfg_" + S.cls));
    if(c){
      if(Array.isArray(c.units) && c.units.length) S.units = c.units.filter(t => LIB_INFO[t]);
      if(c.dur) S.dur = c.dur;
      if(c.wordsOnly !== undefined) S.wordsOnly = !!c.wordsOnly;
      if(c.rememberWrong !== undefined) S.rememberWrong = !!c.rememberWrong;
      if(c.questionTimeout !== undefined) S.questionTimeout = !!c.questionTimeout;
      if(c.questionTimeoutDur) S.questionTimeoutDur = c.questionTimeoutDur;
      if(c.comboBonus !== undefined) S.comboBonus = !!c.comboBonus;
      if(c.wrongPenalty !== undefined) S.wrongPenalty = !!c.wrongPenalty;
      /* 计分模式与满分只接受白名单值，避免旧数据或手改配置把界面带崩 */
      if(["open","knockout","accumulate"].includes(c.scoreMode)) S.scoreMode = c.scoreMode;
      if([50,100,150].includes(c.scoreCap)) S.scoreCap = c.scoreCap;
      if(["mix","c2e","e2c"].includes(c.mode)) S.mode = c.mode;
    }
  }catch(e){}
  /* 首次使用不默认勾选任何词库，由用户手动选择；
     含词块的词库会自动启用词块题型，勾选「只加载纯单词」时强制关闭 */
  syncUseChunks();
  $("wordsOnlyChk").checked = S.wordsOnly;
  $("rememberWrongChk").checked = S.rememberWrong;
  $("questionTimeoutChk").checked = S.questionTimeout;
  $("comboBonusChk").checked = S.comboBonus;
  $("wrongPenaltyChk").checked = S.wrongPenalty;
  renderQuestionTimeoutUI();
  renderScoreModeUI();
  renderQModeUI();
  renderSettingStatus();
  /* 临时赛 / 单人作答 / 渲染设置：沿用上次退出前的选择，改动即落盘（不分班级） */
  const ui = loadUI();
  S.noRecord = !!ui.noRecord;
  S.solo = !!ui.solo;
  syncRuleUI();
  S.fx = ui.fx !== false;
  S.sound = ui.sound !== false;
  S.speakWord = ui.speakWord !== false;
  if($("fxChk")) $("fxChk").checked = S.fx;
  if($("soundChk")) $("soundChk").checked = S.sound;
  if($("speakChk")) $("speakChk").checked = S.speakWord;
  S.anim = normAnim(ui.anim);
  applyAnimUI();
  /* 全局字体：跟设备走，切班级不影响；存的值失效时退回系统默认 */
  S.font = isFontChoice(ui.font) ? ui.font : defaultFont();
  applyFont();
  updateDurBtn();
  updateLibBtn();
}
/* 擂台超时检测 UI：更新 3s/5s/7s 按钮选中态，关闭开关时整行变灰 */
function renderQuestionTimeoutUI(){
  const row = $("qTimeoutRow");
  row.classList.toggle("disabled", !S.questionTimeout);
  row.querySelectorAll(".qTimeoutOpt").forEach(b=>{
    b.classList.toggle("active", parseInt(b.dataset.sec) === S.questionTimeoutDur);
  });
}
/* 计分模式说明：无限制沿用连击算法，另两种的加减分是定死的 */
function scoreModeHintText(){
  if(S.scoreMode === "knockout")
    return "开局满分，答对 +5、答错 -10；先归零者输，时间到分少者输。";
  if(S.scoreMode === "accumulate")
    return "0 分起，答对 +5、答错 -10；先到满分者赢，时间到分多者赢。";
  return "答对 +10，连击最高 +30；答错是否扣分见下方开关。";
}
/* 计分模式 UI：三选一按钮、满分档位、连击 / 扣分开关的可用性 */
function renderScoreModeUI(){
  const row = $("scoreModeRow");
  if(!row) return;
  row.querySelectorAll(".scoreModeOpt").forEach(b=>{
    b.classList.toggle("active", b.dataset.mode === S.scoreMode);
  });
  const limited = S.scoreMode !== "open";
  const capRow = $("capRow");
  if(capRow){
    capRow.classList.toggle("hidden", !limited);
    capRow.querySelectorAll(".capOpt").forEach(b=>{
      b.classList.toggle("active", parseInt(b.dataset.cap) === S.scoreCap);
    });
  }
  const hint = $("scoreModeHint");
  if(hint) hint.textContent = scoreModeHintText();
  /* 限分模式的加减分是定死的：连击加分 / 答错扣分整项隐藏，避免误以为可调 */
  ["comboBonusChk", "wrongPenaltyChk"].forEach(id=>{
    const el = $(id);
    if(!el) return;
    const box = el.closest(".setItem");
    if(box) box.classList.toggle("hidden", limited);
  });
}
/* 出题模式 UI：混合出题 / 中→英 / 英→中 三选一（只影响单词题） */
function renderQModeUI(){
  const row = $("qModeRow");
  if(!row) return;
  row.querySelectorAll(".qModeOpt").forEach(b=>{
    b.classList.toggle("active", b.dataset.mode === S.mode);
  });
}
/* 主页第 4 段：临时赛开关与双人 / 单人切换的选中态 */
function syncRuleUI(){
  const chip = $("tempBtn");
  if(chip){
    chip.classList.toggle("on", !!S.noRecord);
    chip.setAttribute("aria-pressed", S.noRecord ? "true" : "false");
  }
  document.querySelectorAll("#soloSeg .miniSegOpt").forEach(b =>
    b.classList.toggle("active", (b.dataset.solo === "1") === !!S.solo));
  syncAnswerHint();
}

/* 「谁在作答」提示（在双人 / 单人开关右边）：
   双人局两侧各答各的，两个名字都列出来；单人局只有红方那一列，只显示红方选手。
   名字用本侧颜色（红方偏红、蓝方偏蓝），还没填名字时显示浅灰的「待定」。 */
function syncAnswerHint(){
  const el = $("answerHint");
  if(!el) return;
  const one = (name, side, cls) => name
    ? '<b class="' + cls + '">' + esc(name) + "（" + side + "）</b>"
    : '<b class="tod">待定（' + side + "）</b>";
  const r = dispName(redName), b = dispName(blueName);
  el.innerHTML = S.solo
    ? one(r, "红方", "rd")
    : one(r, "红方", "rd") + '<span class="sep">·</span>' + one(b, "蓝方", "bl");
}

/* 主页「当前擂台设置」状态行：错词复现 / 是否只加载纯单词 / 单题超时 */
function renderSettingStatus(){
  const box = $("setStatusLine");
  if(!box) return;
  const parts = [];
  if(S.scoreMode === "open"){
    parts.push(S.comboBonus ? "连击加分" : "连击不加分",
               S.wrongPenalty ? "答错扣分" : "答错不扣分");
  }else{
    parts.push(S.scoreMode === "knockout" ? "淘汰制 " + S.scoreCap + " 分" : "累加制 " + S.scoreCap + " 分",
               "答对 +5 / 答错 -10");
  }
  parts.push(
    S.rememberWrong ? "错词优先复现" : "错词不复现",
    S.wordsOnly ? "只加载纯单词" : "加载完整词库",
    S.mode === "c2e" ? "单词中→英" : (S.mode === "e2c" ? "单词英→中" : "单词双向"),
    S.questionTimeout ? "单题超时：" + S.questionTimeoutDur + "s" : "单题不限时"
  );
  box.innerHTML = parts.map(t => '<span>' + esc(t) + '</span>')
                       .join('<span class="setSep">|</span>');
}
/* 题池提示：随选词库与时长实时更新 */
/* 题池提示：时长 · 词库数 · 词条量（只做概览，不再推算本局题数） */
function planInfo(){
  const mins = (S.dur/60).toFixed(1).replace(/\.0$/, "");
  const rg = poolRange();
  /* 计分模式已在绿色状态行显示，这里只讲时长与词库，避免重复 */
  const parts = [mins + "分钟", S.units.length ? S.units.length + "个词库" : "未选择词库"];
  if(rg.words) parts.push(rg.words + "个单词");
  if(rg.chunks) parts.push(rg.chunks + "个词块");
  $("planInfo").innerHTML = parts.map(t => '<span>' + esc(t) + '</span>')
                                 .join('<span class="setSep">|</span>');
}
/* 没有指定班级时，自动选 LocalStorage 里第一个班级 */
function autoSelectClass(){
  if(S.cls && rosters()[S.cls]) return;
  /* 优先回到上次退出前选中的班级，其次才退到第一个班级 */
  const last = loadUI().cls;
  if(last && rosters()[last]){ S.cls = last; return; }
  S.cls = Object.keys(rosters())[0] || "";
  saveUI({cls:S.cls});
}
