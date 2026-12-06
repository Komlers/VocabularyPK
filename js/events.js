/* ================== 抽人 ==================
   没有名单（临时体验）时，点红蓝框直接展开手输区并聚焦对应输入框，
   而不是弹一句「名单人数不足」把路堵死。 */
$("redBox").addEventListener("click", ()=>{
  /* 抽人动画期间再点会让两个动画并行，还会白白消耗名单名额 */
  if($("redBox").classList.contains("drawing")) return;
  if(!hasRoster()){ enterManualMode("m1"); return; }
  const name = takeName(blueName);
  if(!name){ $("drawInfo").textContent = "名单人数不足，无法抽取红方。请先在名单编辑器里补充学生。"; return; }
  animateDraw("redNameBox", name, ()=>{ redName = name; champFixed = false; renderHistory(); syncAnswerHint(); });
});
$("blueBox").addEventListener("click", ()=>{
  if($("blueBox").classList.contains("drawing")) return;
  if(!hasRoster()){ enterManualMode("m2"); return; }
  const name = takeName(redName);
  if(!name){ $("drawInfo").textContent = "名单人数不足，无法抽取蓝方。请先在名单编辑器里补充学生。"; return; }
  animateDraw("blueNameBox", name, ()=>{ blueName = name; renderHistory(); syncAnswerHint(); });
});
/* 抽人框的键盘同款：回车 / 空格等于点一下 */
["redBox", "blueBox"].forEach(id=>{
  $(id).addEventListener("keydown", e=>{
    if(e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault(); $(id).click();
  });
});
$("manualBtn").addEventListener("click", ()=>{
  manualMode = !manualMode;
  $("manualRow").classList.toggle("hidden", !manualMode);
  $("manualBtn").textContent = manualMode ? "收起" : "输入";
  refreshNameBoxes();   /* 打开手输时，把手输框预填为当前名字 */
});
$("m1").addEventListener("input", e=>{
  redName = resolveGhostName(e.target.value.trim());
  $("redNameBox").textContent = dispName(redName) || "待抽取";
  champFixed = false;
  renderHistory();
  syncAnswerHint();      /* 输入时只改名字框，别整体 refreshNameBoxes（会把光标顶掉） */
});
$("m2").addEventListener("input", e=>{
  blueName = resolveGhostName(e.target.value.trim());
  $("blueNameBox").textContent = dispName(blueName) || "待抽取";
  renderHistory();
  syncAnswerHint();
});

/* ================== 选名弹窗 ================== */
$("pickBtn").addEventListener("click", ()=>{
  pickSide = "red";
  document.querySelectorAll(".pickTab").forEach(t=>{
    t.classList.toggle("on", t.dataset.side === "red");
    t.classList.toggle("red-on", t.dataset.side === "red");
    t.classList.remove("blue-on");
  });
  renderPickGrid();
  $("pickModal").classList.remove("hidden");
});
document.querySelectorAll(".pickTab").forEach(t=>{
  t.addEventListener("click", ()=>{
    pickSide = t.dataset.side;
    document.querySelectorAll(".pickTab").forEach(x=>{
      const on = x.dataset.side === pickSide;
      x.classList.toggle("on", on);
      x.classList.toggle("red-on", on && pickSide === "red");
      x.classList.toggle("blue-on", on && pickSide === "blue");
    });
    renderPickGrid();
  });
});
$("pickCancel").addEventListener("click", ()=>$("pickModal").classList.add("hidden"));
$("pickModal").addEventListener("click", e=>{
  if(e.target.classList.contains("modalMask")) $("pickModal").classList.add("hidden");
});

/* ================== 班级切换 / 删除 ================== */
$("classChips").addEventListener("click", async e=>{
  const chip = e.target.closest(".chip");
  if(!chip) return;
  const cls = chip.dataset.cls;
  if(e.target.closest(".clsDel")){
    const ok = await dlgConfirm(
      "确定删除班级「" + cls + "」的名单？其对战历史、擂主和配置也会一并清除。",
      { type: "error", title: "删除班级", okText: "确认删除", cancelText: "保留" });
    if(!ok) return;
    const rs = rosters();
    delete rs[cls];
    saveRosters(rs);
    try{
      localStorage.removeItem(hisKey(cls));
      localStorage.removeItem(champKey(cls));
      localStorage.removeItem("vpk_cfg_" + cls);
    }catch(err){}
    if(S.cls === cls){ S.cls = ""; redName = ""; blueName = ""; champFixed = false; }
    autoSelectClass();
    saveUI({cls:S.cls});
    resetDrawn(); refreshNameBoxes(); restoreCfg(); renderHistory();
    /* 删到没有班级了：直接进入临时体验的手输形态 */
    if(!S.cls) enterManualMode();
    return;
  }
  document.querySelectorAll("#classChips .chip").forEach(x=>x.classList.remove("on"));
  chip.classList.add("on");
  S.cls = cls;
  saveUI({cls:cls});   /* 记住这次选的班级，下次打开直接进来 */
  redName = ""; blueName = "";
  redName = loadChamp(S.cls);
  champFixed = !!redName;
  resetDrawn(); refreshNameBoxes(); restoreCfg(); renderHistory();
});
/* 班级 chip 的键盘同款：回车 / 空格切班，× 上回车删除 */
$("classChips").addEventListener("keydown", e=>{
  if(e.key !== "Enter" && e.key !== " ") return;
  const t = e.target;
  const del = t.closest && t.closest(".clsDel");
  if(del){ e.preventDefault(); del.click(); return; }
  const chip = t.closest && t.closest(".chip");
  if(chip){ e.preventDefault(); chip.click(); }
});

/* ================== 导入 TXT 名单 ==================
   流程：先选 TXT 文件，读完再定班级名（默认用文件名，也可用下拉框里选中的班级），
   最后才建班级 / 覆盖导入。文件名的扩展名会去掉，只留班级名。 */
function rosterBaseName(fileName){
  return String(fileName || "").replace(/\.[^.]+$/, "").trim();
}
$("rosterFile").addEventListener("change", async e=>{
  const file = e.target.files && e.target.files[0];
  if(!file) return;
  e.target.value = "";
  const reader = new FileReader();
  reader.onload = async ()=>{
    const {names, stat} = parseRosterText(reader.result);
    if(!names.length){
      dlgAlert("文件里没有解析出有效名字。请确认 TXT 是一行一个名字，且名字只含中文 / 字母 / 数字。",
        { type: "error", title: "导入失败" });
      return;
    }
    /* 班级名：默认用 TXT 文件名（去掉扩展名），可直接改；
       文件名取不到时退回下拉框里选中的班级 */
    const picked = pendingClass; pendingClass = "";
    const def = (rosterBaseName(file.name) || picked).trim();
    const answer = await dlgPrompt({
      title: "导入班级名单",
      message: "已读入 " + names.length + " 个名字，给这份名单起个班级名（默认取文件名，可直接改）：",
      value: def,
      placeholder: "例如：高一3班",
      maxlength: 20,
      validate: v => v.trim() ? "" : "班级名称不能为空。"
    });
    if(answer === null) return;
    const cls = answer.trim();
    if(!cls) return;
    const existing = rosters();
    if(existing[cls] && existing[cls].length){
      const overwrite = await dlgConfirm(
        "班级「" + cls + "」已有名单（" + existing[cls].length + " 人），导入将覆盖旧名单，确定继续？",
        { type: "warning", title: "覆盖名单", okText: "覆盖导入", cancelText: "取消" });
      if(!overwrite) return;
    }
    existing[cls] = names;
    saveRosters(existing);
    const skip = [];
    if(stat.empty)   skip.push("空行 " + stat.empty);
    if(stat.comment) skip.push("注释行 " + stat.comment);
    if(stat.invalid)  skip.push("特殊字符行 " + stat.invalid);
    if(stat.dup)      skip.push("重复名 " + stat.dup);
    /* 导入始终在名单编辑器里进行：不改变主页面当前班级/选手，只刷新编辑器与班级 chips */
    refreshEditor(cls);
    renderChips();
    dlgAlert("已导入「" + esc(cls) + "」共 " + names.length + " 人。"
      + (skip.length ? "<br>跳过：" + skip.join("、") : ""),
      { type: "success", title: "导入成功", html: true });
  };
  reader.readAsText(file, "UTF-8");
});

/* 名单编辑器内的「📥 导入」：直接选 TXT 文件，读完再定班级名（默认取文件名）。 */
$("edImportBtn").addEventListener("click", ()=>{
  pendingClass = $("edClassSelect").value || "";
  $("rosterFile").click();
});

/* 「❓ 添加帮助」：从 res/import.md 加载并转 HTML 显示
   （先弹窗、正文位置先摆加载占位，见 ui.js 的 loadMdInto） */
$("edHelpBtn").addEventListener("click", ()=>{
  loadMdInto("importHelpModal", "importHelpContent", "res/import.md");
});
$("importHelpClose").addEventListener("click", ()=>$("importHelpModal").classList.add("hidden"));
$("importHelpModal").addEventListener("click", e=>{
  if(e.target.classList.contains("modalMask")) $("importHelpModal").classList.add("hidden");
});

/* 自定义词库面板「如何制作自定义词库」：从 res/custom.md 加载并转 HTML */
$("customHelpBtn").addEventListener("click", ()=>{
  loadMdInto("customHelpModal", "customHelpContent", "res/custom.md");
});
$("customHelpClose").addEventListener("click", ()=>$("customHelpModal").classList.add("hidden"));
$("customHelpModal").addEventListener("click", e=>{
  if(e.target.classList.contains("modalMask")) $("customHelpModal").classList.add("hidden");
});

$("clearBtn").addEventListener("click", async ()=>{
  const ok = await dlgConfirm(
    "确定清空 " + S.cls + " 的全部对战历史和擂主记录吗？此操作不可恢复。",
    { type: "error", title: "清空历史", okText: "确认清空", cancelText: "保留" });
  if(!ok) return;
  localStorage.removeItem(hisKey(S.cls));
  saveChamp(S.cls, "");
  redName = ""; blueName = ""; champFixed = false;
  refreshNameBoxes(); renderHistory();
});

/* ================== 词库弹窗 ================== */
$("openLibModal").addEventListener("click", ()=>{
  tempUnits = S.units.slice();
  /* 每次打开：只展开已选词库所在的册，其余收起 */
  libOpenBooks = new Set(tempUnits.map(bookOfTag).filter(Boolean));
  renderLibChips();
  /* 每次打开从顶部开始，否则会停在上次浏览的位置、连册标题都看不到 */
  const libPanel = $("builtinPanel");
  if(libPanel) libPanel.scrollTop = 0;
  /* 每次打开默认显示内置词库选项卡 */
  switchLibTab("builtin");
  $("libModal").classList.remove("hidden");
});
$("libCancel").addEventListener("click", ()=>$("libModal").classList.add("hidden"));
$("libModal").addEventListener("click", e=>{
  if(e.target.classList.contains("modalMask")) $("libModal").classList.add("hidden");
});
/* 全部内置单元：一键全选 / 清空（自定义词库不受影响，它在另一个页签） */
$("libSelectAll").addEventListener("click", ()=>setLibUnits(builtinTags(), true));
$("libSelectNone").addEventListener("click", ()=>setLibUnits(builtinTags(), false));

/* ================== 词库选项卡切换 ================== */
function switchLibTab(name){
  document.querySelectorAll(".libTab").forEach(t => t.classList.toggle("active", t.dataset.tab === name));
  $("builtinPanel").classList.toggle("hidden", name !== "builtin");
  $("customPanel").classList.toggle("hidden", name !== "custom");
  /* 全选 / 清空只管内置单元，切到自定义页签时收起 */
  $("libBulkRow").classList.toggle("hidden", name !== "builtin");
}
document.querySelectorAll(".libTab").forEach(tab => {
  tab.addEventListener("click", () => switchLibTab(tab.dataset.tab));
});

/* chip 点击（事件委托到整个弹窗，覆盖内置和自定义两个面板）
   点的是 chip 右侧的「👁」时改为打开预览，不切换选中状态 */
$("libModal").addEventListener("click", e=>{
  const eye = e.target.closest(".libEye");
  if(eye){ openLibView(eye.dataset.tag); return; }
  const chip = e.target.closest(".libChip");
  if(!chip) return;
  const tag = chip.dataset.tag;
  if(tempUnits.includes(tag)) tempUnits = tempUnits.filter(t => t !== tag);
  else tempUnits.push(tag);
  renderLibChips();
});
/* 键盘同款：chip 回车 / 空格切换选中，👁 打开预览，× 删除 */
$("libModal").addEventListener("keydown", e=>{
  if(e.key !== "Enter" && e.key !== " ") return;
  const t = e.target;
  const eye = t.closest && t.closest(".libEye");
  if(eye){ e.preventDefault(); openLibView(eye.dataset.tag); return; }
  const del = t.closest && t.closest(".libDel");
  if(del){ e.preventDefault(); del.click(); return; }
  const chip = t.closest && t.closest(".libChip");
  if(chip){ e.preventDefault(); chip.click(); }
});

/* ================== 词库预览 / 导出 ================== */
$("libViewClose").addEventListener("click", ()=>$("libViewModal").classList.add("hidden"));
$("libViewModal").addEventListener("click", e=>{
  if(e.target.classList.contains("modalMask")) $("libViewModal").classList.add("hidden");
});
$("libViewSearch").addEventListener("input", renderLibView);
$("libViewExport").addEventListener("click", exportLibView);

/* ================== 导入本地词库 ================== */
$("importLibBtn").addEventListener("click", ()=>$("libFile").click());
$("libFile").addEventListener("change", e=>{
  const file = e.target.files && e.target.files[0];
  if(!file) return;
  const reader = new FileReader();
  reader.onload = async ()=>{
    e.target.value = "";
    try{
      const r = importCustomLib(reader.result);
      tempUnits.push(r.tag);
      renderLibChips();
      await dlgAlert("已导入词库「" + esc(r.name) + "」：" + r.count + " 个单词"
        + (r.chunks ? " + " + r.chunks + " 个词块" : "") + "。"
        + (r.skipped ? "<br>已跳过 " + r.skipped + " 条格式不正确的条目（每条需要 [英文, 中文] 两个非空字段）。" : "")
        + "<br>已自动选中，点确定后生效。",
        { type: "success", title: "✅ 词库导入成功", html: true });
    }catch(err){
      dlgAlert("导入失败：" + err.message,
        { type: "error", title: "❌ 词库导入失败" });
    }
  };
  reader.readAsText(file, "UTF-8");
});
$("libConfirm").addEventListener("click", async ()=>{
  if(!tempUnits.length){
    dlgAlert("请至少选择一个词库！", { type: "warning", title: "未选择词库" });
    return;
  }
  S.units = tempUnits;
  syncUseChunks();
  saveCfg();
  updateLibBtn();
  planInfo();
  $("libModal").classList.add("hidden");
});

/* ================== 只加载纯单词 ================== */
$("wordsOnlyChk").addEventListener("change", e=>{
  S.wordsOnly = e.target.checked;
  syncUseChunks();
  saveCfg();
  planInfo();
  renderSettingStatus();
});
/* 计分模式（无限制 / 淘汰制 / 累加制）与满分档位：
   两种限分模式的加减分固定，切换时把连击加分 / 答错扣分隐藏 */
$("scoreModeRow").addEventListener("click", e=>{
  const btn = e.target.closest(".scoreModeOpt");
  if(!btn || btn.dataset.mode === S.scoreMode) return;
  S.scoreMode = btn.dataset.mode;
  renderScoreModeUI();
  renderSettingStatus();
  planInfo();
  saveCfg();
});
$("capRow").addEventListener("click", e=>{
  const btn = e.target.closest(".capOpt");
  if(!btn) return;
  S.scoreCap = parseInt(btn.dataset.cap);
  renderScoreModeUI();
  renderSettingStatus();
  planInfo();
  saveCfg();
});
/* 出题模式（混合 / 中→英 / 英→中）：只决定单词题的题干方向，题池与词块题不变 */
$("qModeRow").addEventListener("click", e=>{
  const btn = e.target.closest(".qModeOpt");
  if(!btn || btn.dataset.mode === S.mode) return;
  S.mode = btn.dataset.mode;
  renderQModeUI();
  renderSettingStatus();
  saveCfg();
});
/* 连击加分 / 答错扣分：只影响计分，不改变题型与题池 */
$("comboBonusChk").addEventListener("change", e=>{
  S.comboBonus = e.target.checked;
  saveCfg();
  renderSettingStatus();
});
$("wrongPenaltyChk").addEventListener("change", e=>{
  S.wrongPenalty = e.target.checked;
  saveCfg();
  renderSettingStatus();
});

/* ================== 临时赛 / 双人·单人 ==================
   两项都随改随存，下次打开保持上次的选择（跟设备走，不分班级） */
$("tempBtn").addEventListener("click", ()=>{
  S.noRecord = !S.noRecord;
  saveUI({noRecord:S.noRecord});
  syncRuleUI();
});
/* 双人 / 单人：单人只出单列选项（淡紫），一题只答一次 */
$("soloSeg").addEventListener("click", e=>{
  const btn = e.target.closest(".miniSegOpt");
  if(!btn) return;
  S.solo = btn.dataset.solo === "1";
  saveUI({solo:S.solo});
  syncRuleUI();
});

/* ================== 渲染设置弹窗 ==================
   只影响本机显示：动画档位、计分飘字、音效、自动朗读，改动即落盘。 */
$("renderBtn").addEventListener("click", ()=>$("renderModal").classList.remove("hidden"));
$("renderClose").addEventListener("click", ()=>$("renderModal").classList.add("hidden"));
$("renderModal").addEventListener("click", e=>{
  if(e.target.classList.contains("modalMask")) $("renderModal").classList.add("hidden");
});
/* 全局字体：换完立即生效（写 --font），只影响本机 */
$("fontSel").addEventListener("change", e=>{
  S.font = e.target.value;
  saveUI({font:S.font});
  applyFont();
});
$("fxChk").addEventListener("change", e=>{ S.fx = e.target.checked; saveUI({fx:S.fx}); });
$("soundChk").addEventListener("change", e=>{ S.sound = e.target.checked; saveUI({sound:S.sound}); });
$("speakChk").addEventListener("change", e=>{ S.speakWord = e.target.checked; saveUI({speakWord:S.speakWord}); });

/* ================== 擂台设置弹窗 ================== */
$("settingBtn").addEventListener("click", ()=>$("settingModal").classList.remove("hidden"));
$("settingClose").addEventListener("click", ()=>$("settingModal").classList.add("hidden"));
$("settingModal").addEventListener("click", e=>{
  if(e.target.classList.contains("modalMask")) $("settingModal").classList.add("hidden");
});
$("rememberWrongChk").addEventListener("change", e=>{
  S.rememberWrong = e.target.checked;
  saveCfg();
  planInfo();
  renderSettingStatus();
});
/* 渲染动画三档（完全 / 部分 / 禁用）：切完立即生效，存 vpk_ui，不分班级 */
$("animRow").addEventListener("click", e=>{
  const btn = e.target.closest(".animOpt");
  if(!btn) return;
  S.anim = btn.dataset.anim;
  saveUI({anim:S.anim});
  applyAnimUI();
});
/* 擂台超时检测开关 */
$("questionTimeoutChk").addEventListener("change", e=>{
  S.questionTimeout = e.target.checked;
  renderQuestionTimeoutUI();
  renderSettingStatus();
  saveCfg();
});
/* 每题限时 3s / 5s / 7s */
$("qTimeoutRow").addEventListener("click", e=>{
  const btn = e.target.closest(".qTimeoutOpt");
  if(!btn || !S.questionTimeout) return;
  S.questionTimeoutDur = parseInt(btn.dataset.sec);
  renderQuestionTimeoutUI();
  renderSettingStatus();
  saveCfg();
});

/* ================== 更新提示弹窗 ================== */
/* 「我知道了」：记录当前版本为已读，以后不再弹 */
$("updateGotIt").addEventListener("click", ()=>{
  try{ localStorage.setItem(UPDATE_READ_KEY, APP_VERSION); }catch(e){}
  $("updateModal").classList.add("hidden");
});
/* 「稍后处理」：不记录，下次进入仍弹出 */
$("updateLater").addEventListener("click", ()=>{
  $("updateModal").classList.add("hidden");
});
/* 「关于项目 → 数据只存本机 · 更新说明」：手动打开更新弹窗再次阅读 */
$("aboutUpdateBtn").addEventListener("click", ()=>showUpdateModal());

/* ================== 关于项目弹窗 ==================
   头部（版本号、更新说明入口）与底部按钮固定在页面里，中间正文从 res/about.md 加载，
   与其他文档弹窗一致：点击即弹窗，正文位置先摆加载占位。
   版本号取自 config.js 的 APP_VERSION，避免两处写死不一致 */
$("aboutBtn").addEventListener("click", ()=>{
  $("aboutVer").textContent = APP_VERSION;
  loadMdInto("aboutModal", "aboutBody", "res/about.md");
});
$("aboutClose").addEventListener("click", ()=>$("aboutModal").classList.add("hidden"));
$("aboutModal").addEventListener("click", e=>{
  if(e.target.classList.contains("modalMask")) $("aboutModal").classList.add("hidden");
});

/* ================== 使用说明弹窗（内容从 res/tips.md 加载） ==================
   两个入口共用：页脚文字链接「使用说明」、「关于项目」底部的「使用说明」按钮。
   从关于窗口打开时叠在关于之上，关闭后回到关于；点击即弹窗，正文稍后填入。 */
function openTips(){
  loadMdInto("tipsModal", "tipsContent", "res/tips.md");
}
$("aboutTipsBtn").addEventListener("click", openTips);

/* ================== 页脚文字入口：更新说明 · 数据管理 · 使用说明 ==================
   数据管理的绑定在 data.js 里（那里也有 dataOpen） */
$("footUpdate").addEventListener("click", () => showUpdateModal());
$("footTips").addEventListener("click", openTips);
$("tipsClose").addEventListener("click", ()=>$("tipsModal").classList.add("hidden"));
$("tipsModal").addEventListener("click", e=>{
  if(e.target.classList.contains("modalMask")) $("tipsModal").classList.add("hidden");
});

/* ================== 错词记录弹窗 ==================
   全库累计的错词台账：按册 / 单元展示，支持单单元、单册、全部导出 HTML。
   数据由结算时的 recordWrongBook() 写入，与班级无关。 */
$("wrongbookBtn").addEventListener("click", ()=>{
  wbCollapsed = new Set();
  renderWrongBook();
  $("wrongbookModal").classList.remove("hidden");
});
$("wbClose").addEventListener("click", ()=>$("wrongbookModal").classList.add("hidden"));
$("wrongbookModal").addEventListener("click", e=>{
  if(e.target.classList.contains("modalMask")) $("wrongbookModal").classList.add("hidden");
});
$("wbExportAll").addEventListener("click", ()=>wbExport({type:"all"}));
$("wbClear").addEventListener("click", ()=>wbClearAll());
/* 册的折叠与「导出本册 / 本单元」按钮都是动态生成的，统一在容器上委托 */
$("wbBody").addEventListener("click", e=>{
  const exp = e.target.closest("[data-wb-export]");
  if(exp){
    if(exp.dataset.wbExport === "book") wbExport({type:"book", book:exp.dataset.book});
    else wbExport({type:"unit", tag:exp.dataset.tag});
    return;
  }
  const toggle = e.target.closest("[data-wb-book]");
  if(toggle){
    const book = toggle.closest(".wbBook");
    const key = toggle.dataset.wbBook;
    const collapsed = book.classList.toggle("collapsed");
    if(collapsed) wbCollapsed.add(key); else wbCollapsed.delete(key);
  }
});

/* ================== 历史战绩弹窗 ================== */
$("hisBtn").addEventListener("click", ()=>{
  renderHistory();
  $("hisModal").classList.remove("hidden");
});
$("hisClose").addEventListener("click", ()=>$("hisModal").classList.add("hidden"));
$("hisModal").addEventListener("click", e=>{
  if(e.target.classList.contains("modalMask")) $("hisModal").classList.add("hidden");
});
/* 范围切换：列表与「导出当前范围」都跟着走 */
$("hisTabs").addEventListener("click", e=>{
  const btn = e.target.closest(".hisTab");
  if(!btn) return;
  hisRange = Number(btn.dataset.days) || 0;
  renderHisBody();
});
$("hisExportBtn").addEventListener("click", ()=> hisExport({ type: "range" }));
/* 列表里的 ⬇：日期标题导出一整天，条目导出一场 */
$("hisBody").addEventListener("click", e=>{
  const btn = e.target.closest(".hisExp");
  if(!btn) return;
  if(btn.dataset.day) hisExport({ type: "day", key: btn.dataset.day });
  else if(btn.dataset.t) hisExport({ type: "match", t: Number(btn.dataset.t) });
});

/* ================== 开始 PK / 限时 ================== */
$("startBtn").addEventListener("click", async ()=>{
  /* 单人作答只要一位选手：两边都填则取红方；比赛只出单列，没有对侧补救 */
  const soloPlayer = redName || blueName;
  if(S.solo){
    if(!soloPlayer){
      dlgAlert(hasRoster() ? "请先抽取（或手输）一位选手！" : "请先输入选手名字。",
        { type: "warning", title: "选手未就位" });
      if(!hasRoster()) enterManualMode("m1");
      return;
    }
    if(!validName(soloPlayer)){
      dlgAlert("选手名字只能包含中文、英文字母、数字及 · . - 等符号。",
        { type: "warning", title: "名字无效" });
      return;
    }
  }else{
    if(!redName || !blueName){
      dlgAlert(hasRoster()
        ? "请先抽取（或手输）红蓝双方选手！"
        : "请先输入红蓝双方选手的名字。",
        { type: "warning", title: "选手未就位" });
      if(!hasRoster()) enterManualMode(redName ? "m2" : "m1");
      return;
    }
    /* 手输名字与名单共用一套字符规则，避免出现奇怪的符号进到战绩里 */
    if(!validName(redName) || !validName(blueName)){
      dlgAlert("选手名字只能包含中文、英文字母、数字及 · . - 等符号。",
        { type: "warning", title: "名字无效" });
      return;
    }
    if(dispName(redName) === dispName(blueName)){
      const same = await dlgConfirm(
        "红蓝双方名字相同（" + dispName(redName) + "），仍要开始吗？",
        { type: "warning", title: "名字重复", okText: "仍要开始", cancelText: "改一下" });
      if(!same) return;
    }
  }
  if(!S.units.length){
    dlgAlert("请先选择词库！", { type: "warning", title: "未选择词库" });
    return;
  }
  syncUseChunks();
  saveCfg();
  if(S.solo){ S.p1 = soloPlayer; S.p2 = ""; }
  else { S.p1 = redName; S.p2 = blueName; }
  /* 未全屏则自动进入全屏，保证对战体验（这一下算自动，本局结束会退出） */
  autoFullscreenForBattle();
  /* startBattle 可能因题池为空而拒绝开局，此时把刚补的全屏退回去 */
  if(startBattle(false) === false) dropAutoFullscreen();
});
/* ================== 时长选择弹窗 ================== */
let tempDur = 60;
$("openDurModal").addEventListener("click", ()=>{
  tempDur = S.dur;
  renderDurPicker(tempDur);
  $("durModal").classList.remove("hidden");
});
$("durMinus").addEventListener("click", ()=>{
  if(tempDur > 30){ tempDur -= 30; renderDurPicker(tempDur); }
});
$("durPlus").addEventListener("click", ()=>{
  if(tempDur < 300){ tempDur += 30; renderDurPicker(tempDur); }
});
$("durConfirm").addEventListener("click", ()=>{
  S.dur = tempDur;
  updateDurBtn();
  planInfo();
  saveCfg();
  $("durModal").classList.add("hidden");
});
$("durCancel").addEventListener("click", ()=>$("durModal").classList.add("hidden"));
$("durModal").addEventListener("click", e=>{
  if(e.target.classList.contains("modalMask")) $("durModal").classList.add("hidden");
});

/* ================== 对战答题 ================== */
$("side1").addEventListener("click", e=>answer(1, e));
$("side2").addEventListener("click", e=>answer(2, e));

/* ================== 结算页按钮 ================== */
/* 「下一局」已并入「返回主页」：主页会按擂主规则回填红方，重开一局更快。
   这里只保留保存作答结果。 */
$("saveBtn").addEventListener("click", saveResult);
$("reviveBtn").addEventListener("click", ()=>startBattle(true));
$("homeBtn").addEventListener("click", ()=>{
  show("setup");
  if(S.solo){ redName = S.p1; blueName = ""; }
  else { redName = S.cls ? loadChamp(S.cls) : S.trialChamp; blueName = ""; }
  champFixed = !!redName;
  refreshNameBoxes(); renderHistory();
  dropAutoFullscreen();   /* 开局时自动补的全屏，回主页顺手退出 */
});

/* ================== 比赛中终止 ==================
   左上角的「终止」只在比赛进行中显示（显隐见 ui.js 的 syncCornerBtns）。
   弹窗期间暂停计时（否则光看确认框就可能被判超时），确认后按临时赛处理：
   不计战绩、不收录错词、擂主不变，直接回主页。 */
$("abortBtn").addEventListener("click", async ()=>{
  if($("battle").classList.contains("hidden") || S.ended) return;
  const snap = pauseBattleClock();
  const ok = await dlgConfirm(
    "本局会立即结束：不计入战绩、不收录错词记录，擂主也不变更。确定终止吗？",
    { type: "warning", danger: true, title: "终止本场比赛", okText: "终止比赛", cancelText: "继续比赛" });
  if(!ok){ resumeBattleClock(snap); return; }   /* 继续比赛：计时原样续上 */
  abortBattle();
});

/* ================== 全屏 ==================
   按钮固定在右上角，三个界面都可点；F 键切换，Esc 由浏览器直接退出。
   兼容各种叫法（标准 / webkit / 旧版 ms）。 */
function fsElement(){
  return document.fullscreenElement || document.webkitFullscreenElement || document.msFullscreenElement || null;
}
function fsSupported(){
  const e = document.documentElement;
  return !!(e.requestFullscreen || e.webkitRequestFullscreen || e.msRequestFullscreen);
}
function syncFsBtn(){
  const on = !!fsElement();
  $("fsBtn").classList.toggle("on", on);
  /* 安装 / 终止按钮与全屏按钮同步：全屏时一起变淡，窗口模式时都是实心 */
  [$("installBtn"), $("abortBtn")].forEach(b=>{ if(b) b.classList.toggle("on", on); });
  $("fsLabel").textContent = on ? "退出" : "全屏";
}
/* 自动全屏标记：点「开始 PK」时若本来不是全屏，由代码补一次，保证投屏观感；
   这种「不是用户自己点的」全屏记在 fsAuto 上，本局结束（终止或返回主页）时
   自动退出。用户中途自己按全屏 / 退出 / F 键即视为本意，fsAuto 立刻清掉。 */
let fsAuto = false;
function toggleFullscreen(){
  fsAuto = false;          /* 用户自己按的（按钮 / F 键），之后不再自动退出全屏 */
  try{
    if(fsElement()){
      (document.exitFullscreen || document.webkitExitFullscreen || document.msExitFullscreen).call(document);
    }else{
      const e = document.documentElement;
      (e.requestFullscreen || e.webkitRequestFullscreen || e.msRequestFullscreen).call(e);
    }
  }catch(err){ /* 浏览器拒绝时静默忽略，不影响使用 */ }
}
function autoFullscreenForBattle(){
  if(fsElement()){ fsAuto = false; return; }   /* 本来就全屏：用户本意，结束时不处理 */
  fsAuto = true;
  try{
    const e = document.documentElement;
    (e.requestFullscreen || e.webkitRequestFullscreen || e.msRequestFullscreen).call(e);
  }catch(err){ fsAuto = false; }
}
/* 本局结束（终止 / 结算后返回主页）时调用：只退出「自动进入」的全屏 */
function dropAutoFullscreen(){
  if(!fsAuto) return;
  fsAuto = false;
  if(!fsElement()) return;
  try{
    (document.exitFullscreen || document.webkitExitFullscreen || document.msExitFullscreen).call(document);
  }catch(err){ /* 浏览器拒绝时静默忽略 */ }
}
$("fsBtn").addEventListener("click", toggleFullscreen);
["fullscreenchange","webkitfullscreenchange","MSFullscreenChange"].forEach(ev=>{
  document.addEventListener(ev, syncFsBtn);
});
document.addEventListener("keydown", e=>{
  if(e.key === "f" || e.key === "F"){
    const tag = (e.target && e.target.tagName || "").toLowerCase();
    if(tag === "input" || tag === "textarea" || tag === "select" || e.target.isContentEditable) return;
    e.preventDefault(); toggleFullscreen();
  }
});
syncFsBtn();
if(!fsSupported()){ $("fsBtn").style.display = "none"; }

/* ================== 临时体验 ==================
   一个班级都没有时（首次使用），直接展开手输区：
   红蓝框提示「点此输入」，用户不必先导入名单也能试打一局（该局不记录战绩）。 */
if(!S.cls) enterManualMode();

/* ================== 比赛中禁止右键菜单 ==================
   触屏大屏上学生长按容易触发 Windows 右键，弹出浏览器菜单影响答题。
   只在比赛界面（#battle 可见）时拦截，主页 / 弹窗 / 结算页保持正常：
   文档里让用户「右键→另存为」下载模板，全局拦截会让那句提示失效。 */
document.addEventListener("contextmenu", e=>{
  const b = $("battle");
  if(b && !b.classList.contains("hidden")) e.preventDefault();
});

/* ================== 对局中的离开保护 ==================
   比赛进行中（含错词加时赛）刷新、关闭标签页、返回上一页时，浏览器会弹
   「更改可能不会保存」的确认框，避免误触直接丢掉这一局的比分与作答记录。
   结算页 / 主页不再拦截；确认框文案由浏览器决定，returnValue 只用于触发它。 */
window.addEventListener("beforeunload", e=>{
  const b = $("battle");
  if(!b || b.classList.contains("hidden") || S.ended) return;
  e.preventDefault();
  e.returnValue = "本局 PK 尚未结束，离开会丢失当前比分与作答记录。";
  return e.returnValue;
});
