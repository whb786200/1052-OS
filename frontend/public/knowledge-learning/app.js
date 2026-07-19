const data = window.KB_SYSTEM_DATA;
const storeKey = "ima-learning-system-state-v2";
const iconNS = "http://www.w3.org/2000/svg";

const icons = {
  search: ["circle 11 11 8", "path M21 21l-4.3-4.3"],
  upload: ["path M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4", "polyline 17 8 12 3 7 8", "line 12 3 12 15"],
  download: ["path M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4", "polyline 7 10 12 15 17 10", "line 12 15 12 3"],
  close: ["line 18 6 6 18", "line 6 6 18 18"],
  check: ["path M20 6 9 17l-5-5"],
  pin: ["path M12 17v5", "path M5 3h14l-2 7 3 3v2H4v-2l3-3-2-7z"],
  arrow: ["path M5 12h14", "path M12 5l7 7-7 7"],
  book: ["path M4 19.5A2.5 2.5 0 0 1 6.5 17H20", "path M4 4.5A2.5 2.5 0 0 1 6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5z"],
  layers: ["path M12 2 2 7l10 5 10-5-10-5z", "path M2 17l10 5 10-5", "path M2 12l10 5 10-5"],
  sparkles: ["path M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6L12 3z", "path M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15z"],
  file: ["path M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z", "path M14 2v6h6", "line 8 13 16 13", "line 8 17 16 17"]
};

const state = {
  spaceId: data.spaces[0].id,
  filter: "all",
  query: "",
  tag: "",
  selectedId: null,
  completed: new Set(),
  pinned: new Set(),
  customItems: []
};

let audioContext;

function playArrowSound() {
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    audioContext ||= new AudioContext();
    if (audioContext.state === "suspended") audioContext.resume();

    const now = audioContext.currentTime;
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    const filter = audioContext.createBiquadFilter();

    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(740, now);
    oscillator.frequency.exponentialRampToValueAtTime(1180, now + 0.055);
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(2200, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.045, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);

    oscillator.connect(filter);
    filter.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start(now);
    oscillator.stop(now + 0.1);
  } catch {
    // Browsers can block audio in strict modes; the visual action should still work.
  }
}

function openReaderWithSound(id) {
  playArrowSound();
  openReader(id);
}

const els = {
  headerSpaces: document.querySelector("#headerSpaces"),
  heroStats: document.querySelector("#heroStats"),
  architectureMap: document.querySelector("#architectureMap"),
  spaceTitle: document.querySelector("#spaceTitle"),
  spaceDescription: document.querySelector("#spaceDescription"),
  spaceTabs: document.querySelector("#spaceTabs"),
  typeTabs: document.querySelector("#typeTabs"),
  tagStrip: document.querySelector("#tagStrip"),
  queuePills: document.querySelector("#queuePills"),
  planList: document.querySelector("#planList"),
  moduleCount: document.querySelector("#moduleCount"),
  moduleGrid: document.querySelector("#moduleGrid"),
  matrixSummary: document.querySelector("#matrixSummary"),
  matrixGrid: document.querySelector("#matrixGrid"),
  searchInput: document.querySelector("#searchInput"),
  reader: document.querySelector("#reader"),
  readerKind: document.querySelector("#readerKind"),
  readerTitle: document.querySelector("#readerTitle"),
  readerMeta: document.querySelector("#readerMeta"),
  readerBody: document.querySelector("#readerBody"),
  importDrawer: document.querySelector("#importDrawer"),
  importForm: document.querySelector("#importForm")
};

function createIcon(name) {
  const svg = document.createElementNS(iconNS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", "18");
  svg.setAttribute("height", "18");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  svg.style.width = "1em";
  svg.style.height = "1em";
  svg.style.display = "block";
  svg.style.flexShrink = "0";

  for (const shape of icons[name] || icons.file) {
    const [kind, ...rest] = shape.split(" ");
    const el = document.createElementNS(iconNS, kind === "polyline" ? "polyline" : kind);
    if (kind === "path") el.setAttribute("d", rest.join(" "));
    if (kind === "circle") {
      el.setAttribute("cx", rest[0]);
      el.setAttribute("cy", rest[1]);
      el.setAttribute("r", rest[2]);
    }
    if (kind === "line") {
      el.setAttribute("x1", rest[0]);
      el.setAttribute("y1", rest[1]);
      el.setAttribute("x2", rest[2]);
      el.setAttribute("y2", rest[3]);
    }
    if (kind === "polyline") el.setAttribute("points", rest.join(" "));
    svg.appendChild(el);
  }
  return svg;
}

function escapeHTML(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function loadState() {
  try {
    const raw = JSON.parse(localStorage.getItem(storeKey) || "{}");
    state.spaceId = raw.spaceId || state.spaceId;
    state.completed = new Set(raw.completed || []);
    state.pinned = new Set(raw.pinned || []);
    state.customItems = Array.isArray(raw.customItems) ? raw.customItems : [];
    if (!data.spaces.some((space) => space.id === state.spaceId)) state.spaceId = data.spaces[0].id;
  } catch {
    localStorage.removeItem(storeKey);
  }
}

function saveState() {
  localStorage.setItem(
    storeKey,
    JSON.stringify({
      spaceId: state.spaceId,
      completed: [...state.completed],
      pinned: [...state.pinned],
      customItems: state.customItems
    })
  );
}

function allItems() {
  return [...data.items, ...state.customItems];
}

function currentSpace() {
  return data.spaces.find((space) => space.id === state.spaceId) || data.spaces[0];
}

function itemTags(item) {
  return Array.isArray(item.tags) ? item.tags : [];
}

function typeLabel(type) {
  return { all: "全部", course: "课程", playbook: "手册", project: "项目" }[type] || "条目";
}

function itemMeta(item) {
  return [item.duration, item.level, item.fileCount ? `${item.fileCount} 项资料` : ""].filter(Boolean);
}

function itemProgress(item) {
  if (!item.lessons?.length) return state.completed.has(item.id) ? 100 : 0;
  const done = item.lessons.filter((_, index) => state.completed.has(`${item.id}:${index}`)).length;
  return Math.round((done / item.lessons.length) * 100);
}

function filteredItems() {
  const query = state.query.trim().toLowerCase();
  return allItems().filter((item) => {
    const inSpace = item.spaceId === state.spaceId;
    const inType = state.filter === "all" || item.type === state.filter;
    const inTag = !state.tag || itemTags(item).includes(state.tag);
    const haystack = [
      item.title,
      item.summary,
      item.level,
      item.duration,
      item.audience,
      item.source,
      item.sourcePath,
      ...(itemTags(item) || []),
      ...(item.outcomes || []),
      ...(item.body || []),
      ...(item.playbook || []),
      ...(item.lessons || []).flatMap((lesson) => [lesson.title, lesson.note])
    ]
      .join(" ")
      .toLowerCase();
    return inSpace && inType && inTag && (!query || haystack.includes(query));
  });
}

function setSpace(spaceId) {
  state.spaceId = spaceId;
  state.tag = "";
  state.filter = "all";
  saveState();
  render();
  document.querySelector("#catalog").scrollIntoView({ behavior: "smooth", block: "start" });
}

function renderShellIcons() {
  document.querySelector("#searchIcon").replaceChildren(createIcon("search"));
  document.querySelector("#importButton").replaceChildren(createIcon("upload"));
  document.querySelector("#exportButton").replaceChildren(createIcon("download"));
  document.querySelector("#pinButton").replaceChildren(createIcon("pin"));
  document.querySelector("#completeButton").replaceChildren(createIcon("check"));
  document.querySelector("#closeReader").replaceChildren(createIcon("close"));
  document.querySelector("#closeDrawer").replaceChildren(createIcon("close"));
}

function renderHero() {
  const items = allItems();
  const fileCount = items.reduce((sum, item) => sum + (item.fileCount || 0), 0);
  const lessonCount = items.reduce((sum, item) => sum + (item.lessons?.length || 0), 0);
  const completeCount = items.filter((item) => itemProgress(item) === 100).length;
  const stats = [
    ["学习空间", data.spaces.length],
    ["学习条目", items.length],
    ["资料项", fileCount],
    ["已完成", completeCount],
    ["学习节点", lessonCount]
  ];

  els.heroStats.replaceChildren(
    ...stats.map(([label, value]) => {
      const item = document.createElement("div");
      item.className = "hero-stat";
      item.innerHTML = `<strong>${value}</strong><span>${label}</span>`;
      return item;
    })
  );
}

function renderSpaceControls() {
  const makeButton = (space, className) => {
    const count = allItems().filter((item) => item.spaceId === space.id).length;
    const button = document.createElement("button");
    button.type = "button";
    button.className = `${className}${space.id === state.spaceId ? " active" : ""}`;
    button.dataset.space = space.id;
    button.innerHTML = `
      <span class="space-icon" style="background:${space.color}22;color:${space.color}"></span>
      <span>${escapeHTML(space.title)}</span>
      <em>${count}</em>
    `;
    button.querySelector(".space-icon").replaceChildren(createIcon(space.icon));
    button.addEventListener("click", () => setSpace(space.id));
    return button;
  };

  els.headerSpaces.replaceChildren(...data.spaces.map((space) => makeButton(space, "header-space")));
  els.spaceTabs.replaceChildren(...data.spaces.map((space) => makeButton(space, "space-tab")));
}

function renderArchitecture() {
  if (!els.architectureMap || !Array.isArray(data.architecture)) return;
  els.architectureMap.replaceChildren(
    ...data.architecture.map((layer, index) => {
      const count = allItems().filter((item) => item.spaceId === layer.spaceId).length;
      const card = document.createElement("button");
      card.type = "button";
      card.className = `architecture-card${layer.spaceId === state.spaceId ? " active" : ""}`;
      card.innerHTML = `
        <span>${String(index + 1).padStart(2, "0")}</span>
        <em>${escapeHTML(layer.subtitle)}</em>
        <strong>${escapeHTML(layer.title)}</strong>
        <p>${escapeHTML(layer.description)}</p>
        <i>${count} 个模块</i>
      `;
      card.addEventListener("click", () => setSpace(layer.spaceId));
      return card;
    })
  );
}

function renderFilters() {
  const types = ["all", "course", "playbook", "project"];
  els.typeTabs.replaceChildren(
    ...types.map((type) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `segment${state.filter === type ? " active" : ""}`;
      button.textContent = typeLabel(type);
      button.addEventListener("click", () => {
        state.filter = type;
        renderContent();
      });
      return button;
    })
  );

  const tags = [...new Set(allItems().filter((item) => item.spaceId === state.spaceId).flatMap((item) => itemTags(item)))].sort();
  const limited = tags.slice(0, 18);
  els.tagStrip.replaceChildren(
    ...limited.map((tag) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `tag-chip${state.tag === tag ? " active" : ""}`;
      button.textContent = tag;
      button.addEventListener("click", () => {
        state.tag = state.tag === tag ? "" : tag;
        renderContent();
      });
      return button;
    })
  );
}

function renderPlan() {
  const space = currentSpace();
  const items = allItems().filter((item) => item.spaceId === state.spaceId);
  const queue = allItems().filter((item) => state.pinned.has(item.id));
  const planItems = items
    .slice()
    .sort((a, b) => itemProgress(a) - itemProgress(b))
    .slice(0, 5);

  els.spaceTitle.textContent = space.title;
  els.spaceDescription.textContent = space.description;

  const queueItems = queue.length ? queue.slice(0, 5) : planItems.slice(0, 3);
  els.queuePills.replaceChildren(
    ...queueItems.map((item) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "queue-pill";
      button.textContent = item.title;
      button.addEventListener("click", () => openReader(item.id));
      return button;
    })
  );

  els.planList.replaceChildren(
    ...planItems.map((item, index) => {
      const row = document.createElement("button");
      const progress = itemProgress(item);
      row.type = "button";
      row.className = "plan-row";
      row.innerHTML = `
        <span>${String(index + 1).padStart(2, "0")}</span>
        <strong>${escapeHTML(item.title)}</strong>
        <em>${progress}%</em>
        <i><b style="width:${progress}%"></b></i>
      `;
      row.addEventListener("click", () => openReader(item.id));
      return row;
    })
  );
}

function renderModules() {
  const items = filteredItems();
  els.moduleCount.textContent = `${currentSpace().title} · ${items.length} 个模块`;

  if (!items.length) {
    els.moduleGrid.innerHTML = `<div class="empty-state">没有匹配内容</div>`;
    return;
  }

  els.moduleGrid.replaceChildren(
    ...items.map((item, index) => {
      const progress = itemProgress(item);
      const card = document.createElement("article");
      card.className = `module-card module-${item.type}`;
      card.innerHTML = `
        <div class="module-number">${String(index + 1).padStart(2, "0")}</div>
        <div class="module-meta">
          <span>${typeLabel(item.type)}</span>
          <span>${itemMeta(item).map(escapeHTML).join(" · ")}</span>
        </div>
        <h4>${escapeHTML(item.title)}</h4>
        <p>${escapeHTML(item.summary)}</p>
        <div class="module-tags">${itemTags(item)
          .slice(0, 4)
          .map((tag) => `<span>${escapeHTML(tag)}</span>`)
          .join("")}</div>
        <div class="module-bottom">
          <div class="progress-line" aria-label="学习进度"><span style="width:${progress}%"></span></div>
          <button class="round-action" type="button" title="打开模块" aria-label="打开模块"></button>
        </div>
      `;
      card.querySelector(".round-action").replaceChildren(createIcon("arrow"));
      card.querySelector(".round-action").addEventListener("click", () => openReaderWithSound(item.id));
      card.addEventListener("dblclick", () => openReaderWithSound(item.id));
      return card;
    })
  );
}

function renderMatrix() {
  const items = allItems().filter((item) => item.spaceId === "knowledge-assets");
  const buckets = new Map();

  for (const item of items) {
    const tag = itemTags(item).find((entry) => !["IMA", "工程资料"].includes(entry)) || "工程资料";
    const bucket = buckets.get(tag) || { title: tag, items: 0, files: 0 };
    bucket.items += 1;
    bucket.files += item.fileCount || 0;
    buckets.set(tag, bucket);
  }

  const matrix = [...buckets.values()].sort((a, b) => b.files - a.files).slice(0, 10);
  const max = Math.max(...matrix.map((item) => item.files), 1);
  const totalFiles = items.reduce((sum, item) => sum + (item.fileCount || 0), 0);
  els.matrixSummary.textContent = `${items.length} 个 IMA 专题库，${totalFiles} 个顶层资料项`;
  els.matrixGrid.replaceChildren(
    ...matrix.map((item) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "matrix-item";
      card.innerHTML = `
        <span>${escapeHTML(item.title)}</span>
        <strong>${item.files}</strong>
        <i><b style="width:${Math.max(8, Math.round((item.files / max) * 100))}%"></b></i>
        <em>${item.items} 个专题</em>
      `;
      card.addEventListener("click", () => {
        state.spaceId = "knowledge-assets";
        state.tag = item.title;
        state.filter = "all";
        render();
        document.querySelector("#catalog").scrollIntoView({ behavior: "smooth", block: "start" });
      });
      return card;
    })
  );
}

function renderContent() {
  renderFilters();
  renderPlan();
  renderModules();
}

function render() {
  renderHero();
  renderSpaceControls();
  renderArchitecture();
  renderContent();
  renderMatrix();
}

function openReader(id) {
  const item = allItems().find((entry) => entry.id === id);
  if (!item) return;

  state.selectedId = id;
  const progress = itemProgress(item);
  const meta = [...itemMeta(item), ...itemTags(item)];
  const outcomes = item.outcomes || [];
  const lessons = item.lessons || [];
  const playbook = item.playbook || [];
  const body = item.body || [];

  els.reader.hidden = false;
  els.readerKind.textContent = typeLabel(item.type);
  els.readerTitle.textContent = item.title;
  els.readerMeta.replaceChildren(
    ...meta.map((label) => {
      const chip = document.createElement("span");
      chip.textContent = label;
      return chip;
    })
  );

  const content = document.createElement("div");
  content.innerHTML = `
    <p class="reader-summary">${escapeHTML(item.summary)}</p>
    <section>
      <h3>学习目标</h3>
      <ul>${outcomes.map((outcome) => `<li>${escapeHTML(outcome)}</li>`).join("")}</ul>
    </section>
    <section>
      <h3>学习节点</h3>
      <div class="lesson-list"></div>
    </section>
    ${
      playbook.length
        ? `<section><h3>推荐用法</h3><ol>${playbook.map((step) => `<li>${escapeHTML(step)}</li>`).join("")}</ol></section>`
        : ""
    }
    <section>
      <h3>正文</h3>
      ${body.map((paragraph) => `<p>${escapeHTML(paragraph)}</p>`).join("")}
    </section>
    ${
      item.source || item.sourcePath || item.audience
        ? `<section><h3>资料线索</h3><div class="source-box">
            ${item.audience ? `<p><strong>适合对象：</strong>${escapeHTML(item.audience)}</p>` : ""}
            ${item.source ? `<p><strong>来源：</strong>${escapeHTML(item.source)}</p>` : ""}
            ${item.sourcePath ? `<p><strong>路径：</strong>${escapeHTML(item.sourcePath)}</p>` : ""}
          </div></section>`
        : ""
    }
    <section>
      <h3>当前进度</h3>
      <div class="reader-progress"><span style="width:${progress}%"></span><em>${progress}%</em></div>
    </section>
  `;

  const lessonList = content.querySelector(".lesson-list");
  lessonList.replaceChildren(
    ...lessons.map((lesson, index) => {
      const key = `${item.id}:${index}`;
      const row = document.createElement("button");
      row.type = "button";
      row.className = `lesson-row${state.completed.has(key) ? " done" : ""}`;
      row.innerHTML = `
        <span class="lesson-check"></span>
        <span><strong>${escapeHTML(lesson.title)}</strong><em>${escapeHTML(lesson.note)}</em></span>
      `;
      row.querySelector(".lesson-check").replaceChildren(createIcon("check"));
      row.addEventListener("click", () => {
        state.completed.has(key) ? state.completed.delete(key) : state.completed.add(key);
        if (lessons.every((_, lessonIndex) => state.completed.has(`${item.id}:${lessonIndex}`))) {
          state.completed.add(item.id);
        } else {
          state.completed.delete(item.id);
        }
        saveState();
        openReader(item.id);
        render();
      });
      return row;
    })
  );

  els.readerBody.replaceChildren(content);
  document.querySelector("#pinButton").classList.toggle("active", state.pinned.has(item.id));
  document.querySelector("#completeButton").classList.toggle("active", progress === 100);
}

function closeReader() {
  els.reader.hidden = true;
  state.selectedId = null;
}

function bindEvents() {
  els.searchInput.addEventListener("input", (event) => {
    state.query = event.target.value;
    renderContent();
  });

  document.querySelector("#jumpLibrary").addEventListener("click", () => setSpace("knowledge-assets"));
  document.querySelector("#clearFilters").addEventListener("click", () => {
    state.query = "";
    state.tag = "";
    state.filter = "all";
    els.searchInput.value = "";
    renderContent();
  });

  document.querySelector("#readerBackdrop").addEventListener("click", closeReader);
  document.querySelector("#closeReader").addEventListener("click", closeReader);
  document.querySelector("#importButton").addEventListener("click", () => (els.importDrawer.hidden = false));
  document.querySelector("#closeDrawer").addEventListener("click", () => (els.importDrawer.hidden = true));
  document.querySelector("#drawerBackdrop").addEventListener("click", () => (els.importDrawer.hidden = true));

  document.querySelector("#pinButton").addEventListener("click", () => {
    if (!state.selectedId) return;
    state.pinned.has(state.selectedId) ? state.pinned.delete(state.selectedId) : state.pinned.add(state.selectedId);
    saveState();
    openReader(state.selectedId);
    renderPlan();
  });

  document.querySelector("#completeButton").addEventListener("click", () => {
    const item = allItems().find((entry) => entry.id === state.selectedId);
    if (!item) return;
    const shouldComplete = itemProgress(item) < 100;
    if (shouldComplete) {
      state.completed.add(item.id);
      item.lessons?.forEach((_, index) => state.completed.add(`${item.id}:${index}`));
    } else {
      state.completed.delete(item.id);
      item.lessons?.forEach((_, index) => state.completed.delete(`${item.id}:${index}`));
    }
    saveState();
    openReader(item.id);
    render();
  });

  document.querySelector("#exportButton").addEventListener("click", () => {
    const payload = JSON.stringify({ exportedAt: new Date().toISOString(), items: allItems() }, null, 2);
    const blob = new Blob([payload], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "ima-learning-system-export.json";
    link.click();
    URL.revokeObjectURL(url);
  });

  els.importForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const title = document.querySelector("#importTitle").value.trim();
    const body = document.querySelector("#importBody").value.trim();
    if (!title || !body) return;

    const tags = document
      .querySelector("#importTags")
      .value.split(/[,，]/)
      .map((tag) => tag.trim())
      .filter(Boolean);

    const item = {
      id: `custom-${Date.now()}`,
      spaceId: state.spaceId,
      type: document.querySelector("#importType").value,
      title,
      summary: body.split(/\n+/)[0].slice(0, 110),
      duration: "自定义",
      level: "本地导入",
      tags: tags.length ? tags : ["未分类"],
      source: "本地导入",
      outcomes: ["完成阅读", "提取要点", "沉淀下一步动作"],
      lessons: [
        { title: "划分结构", note: "把内容拆成背景、方法、案例和行动项。" },
        { title: "提取知识点", note: "把关键内容改写成可搜索标题。" },
        { title: "绑定场景", note: "明确它能服务哪个学习或工作场景。" }
      ],
      body: body.split(/\n+/).filter(Boolean),
      playbook: ["补齐来源", "提取关键词", "绑定到一个学习场景"]
    };

    state.customItems.unshift(item);
    saveState();
    els.importForm.reset();
    els.importDrawer.hidden = true;
    render();
    openReader(item.id);
  });

  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeReader();
      els.importDrawer.hidden = true;
    }
  });
}

function registerServiceWorker() {
  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }
}

loadState();
renderShellIcons();
bindEvents();
render();
registerServiceWorker();
