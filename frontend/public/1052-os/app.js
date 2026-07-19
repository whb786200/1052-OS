const shell = document.querySelector(".os-shell");
const bootScreen = document.getElementById("bootScreen");
const launchButton = document.getElementById("launchButton");
const desktopGrid = document.getElementById("desktopGrid");
const windowLayer = document.getElementById("windowLayer");
const startButton = document.getElementById("startButton");
const startMenu = document.getElementById("startMenu");
const clock = document.getElementById("clock");

const apps = [
  {
    id: "about",
    label: "关于 1052",
    icon: "terminal",
    title: "关于 / 我是谁",
    content: `
      <h1>吴华兵的 1052 OS</h1>
      <p>这是工程人的个人数字工作台：项目经历、知识库、AI Agent 工作流、公开作品和服务入口集中在一个桌面里。</p>
      <div class="metric-row">
        <div class="metric"><b>工程</b><span>现场、建设、项目管理</span></div>
        <div class="metric"><b>知识</b><span>IMA、Obsidian、公众号沉淀</span></div>
        <div class="metric"><b>AI</b><span>Agent、自动化、个人系统</span></div>
      </div>
      <div class="chip-row">
        <span>工程人的智库</span>
        <span>个人网站与数字名片</span>
        <span>AI 工作流搭建</span>
        <span>项目资料结构化</span>
      </div>
    `,
  },
  {
    id: "works",
    label: "项目案例",
    icon: "folder",
    title: "项目案例",
    content: `
      <h2>项目经历与作品展示</h2>
      <p>网站不是文件堆放处，而是清楚表达：我是谁、做过什么、能解决什么问题。</p>
      <div class="card-grid">
        <article class="card"><h3>工程项目</h3><p>铁路、市政、房建、片区开发等项目经历，按时间线组织。</p></article>
        <article class="card"><h3>数字化交付</h3><p>BIM、知识库、自动化脚本、资料整理和在线展示。</p></article>
        <article class="card"><h3>培训学习</h3><p>阶段性学习、证书、培训班和专业成长记录。</p></article>
        <article class="card"><h3>媒体报道</h3><p>保留报道栏目、封面和文字说明，视频按需压缩上传。</p></article>
      </div>
    `,
  },
  {
    id: "knowledge",
    label: "知识库",
    icon: "document",
    title: "知识库",
    content: `
      <h2>工程人的智库</h2>
      <p>把文章、海报、项目资料、工具教程和经验记录变成可检索、可复用、可发布的知识资产。</p>
      <div class="card-grid">
        <article class="card"><h3>IMA 知识库墙</h3><p>统一裁剪、统一版面，适合公开展示和社群入口引导。</p></article>
        <article class="card"><h3>Obsidian 模板</h3><p>用于项目复盘、资料归档、知识卡片和公众号选题。</p></article>
        <article class="card"><h3>开源观察</h3><p>跟踪 Agent、网页抓取、知识管理、自动化部署项目。</p></article>
        <article class="card"><h3>公众号记录</h3><p>把建设过程写成可读的普及篇和工程实践笔记。</p></article>
      </div>
    `,
  },
  {
    id: "agent",
    label: "AI 工作台",
    icon: "network",
    title: "AI Agent 工作台",
    content: `
      <h2>从个人执行到系统执行</h2>
      <p>1052 OS 的目标不是堆工具，而是把常用任务变成稳定流程：素材整理、网站生成、资料脱敏、文章发布、服务器部署。</p>
      <div class="chip-row">
        <span>Codex 本地协作</span>
        <span>飞书 / 微信资料流转</span>
        <span>静态站点生成</span>
        <span>服务器发布检查</span>
        <span>PDF / 图片处理</span>
        <span>公众号内容管线</span>
      </div>
    `,
  },
  {
    id: "github",
    label: "GitHub",
    icon: "network",
    title: "GitHub / 开源仓库",
    content: `
      <h2>公开仓库</h2>
      <p>代码、工具、实验项目和自动化流程可以从 GitHub 继续整理成公开入口。</p>
      <div class="link-list">
        <a href="https://github.com/whb786200" target="_blank" rel="noreferrer">github.com/whb786200</a>
      </div>
    `,
  },
  {
    id: "blog",
    label: "公众号",
    icon: "document",
    title: "公众号 / 内容平台",
    content: `
      <h2>工程人的智库公众号</h2>
      <p>用于记录网站建设、开源工具观察、工程数字化实践、AI Agent 工作流和个人能力展示。</p>
      <div class="card-grid">
        <article class="card"><h3>建设记录</h3><p>把服务器、域名、部署、静态站点和素材治理讲清楚。</p></article>
        <article class="card"><h3>案例拆解</h3><p>记录 Context.dev、Firecrawl、Crawl4AI 等工具的产品启发。</p></article>
      </div>
    `,
  },
  {
    id: "service",
    label: "网站建设",
    icon: "folder",
    title: "网站建设服务",
    content: `
      <h2>个人网站 / 专业主页</h2>
      <p>适合摄影人、工程人、专家顾问、小微公司：先整理素材，再做公开版素材包，最后上线轻量站点。</p>
      <div class="card-grid">
        <article class="card"><h3>素材治理</h3><p>图片、视频、证书、项目资料分类，标记公开、脱敏、不公开。</p></article>
        <article class="card"><h3>页面表达</h3><p>首页、项目、证书、案例、知识库、联系方式按职业线索组织。</p></article>
      </div>
    `,
  },
  {
    id: "deploy",
    label: "部署",
    icon: "terminal",
    title: "服务器与部署",
    content: `
      <h2>已有服务器后的下一步</h2>
      <p>先把网站做成轻量静态包，再上传服务器或 Pages 平台。视频等大文件单独压缩，不放进首版站点。</p>
      <div class="chip-row">
        <span>静态 HTML / CSS / JS</span>
        <span>轻量素材包</span>
        <span>远程桌面上传</span>
        <span>后续绑定域名</span>
      </div>
    `,
  },
  {
    id: "contact",
    label: "联系",
    icon: "document",
    title: "联系",
    content: `
      <h2>联系入口</h2>
      <p>邮箱：195860435@qq.com</p>
      <div class="link-list">
        <a href="mailto:195860435@qq.com">发送邮件</a>
        <a href="https://github.com/whb786200" target="_blank" rel="noreferrer">访问 GitHub</a>
      </div>
    `,
  },
];

let zIndex = 30;
const openWindows = new Map();

function launch() {
  shell.dataset.launched = "true";
  if (location.hash === "#about") {
    openApp("about");
  }
}

function renderDesktop() {
  desktopGrid.innerHTML = apps
    .map(
      (app) => `
        <button class="desktop-icon" data-open="${app.id}">
          <span class="icon-art ${app.icon}" aria-hidden="true"></span>
          <small>${app.label}</small>
        </button>
      `,
    )
    .join("");
}

function openApp(id) {
  const app = apps.find((item) => item.id === id);
  if (!app) return;

  startMenu.classList.remove("open");
  if (openWindows.has(id)) {
    const existing = openWindows.get(id);
    existing.style.zIndex = `${++zIndex}`;
    existing.classList.remove("minimized");
    return;
  }

  const offset = openWindows.size * 28;
  const windowEl = document.createElement("article");
  windowEl.className = "window";
  windowEl.dataset.window = id;
  windowEl.style.left = `${Math.min(360 + offset, window.innerWidth - 780)}px`;
  windowEl.style.top = `${Math.min(82 + offset, window.innerHeight - 460)}px`;
  windowEl.style.zIndex = `${++zIndex}`;
  windowEl.innerHTML = `
    <header class="window-titlebar">
      <strong>${app.title}</strong>
      <div class="window-actions">
        <button type="button" data-minimize aria-label="最小化">-</button>
        <button type="button" data-maximize aria-label="最大化">□</button>
        <button type="button" data-close aria-label="关闭">×</button>
      </div>
    </header>
    <section class="window-content">${app.content}</section>
  `;
  windowLayer.appendChild(windowEl);
  openWindows.set(id, windowEl);
  wireWindow(windowEl, id);
  setActiveTask(id);
}

function wireWindow(windowEl, id) {
  const titlebar = windowEl.querySelector(".window-titlebar");
  let startX = 0;
  let startY = 0;
  let baseX = 0;
  let baseY = 0;
  let dragging = false;

  windowEl.addEventListener("pointerdown", () => {
    windowEl.style.zIndex = `${++zIndex}`;
    setActiveTask(id);
  });

  titlebar.addEventListener("pointerdown", (event) => {
    if (event.target.closest("button") || windowEl.classList.contains("maximized")) return;
    dragging = true;
    startX = event.clientX;
    startY = event.clientY;
    baseX = windowEl.offsetLeft;
    baseY = windowEl.offsetTop;
    titlebar.setPointerCapture(event.pointerId);
  });

  titlebar.addEventListener("pointermove", (event) => {
    if (!dragging) return;
    const nextX = Math.max(8, Math.min(window.innerWidth - 120, baseX + event.clientX - startX));
    const nextY = Math.max(8, Math.min(window.innerHeight - 92, baseY + event.clientY - startY));
    windowEl.style.left = `${nextX}px`;
    windowEl.style.top = `${nextY}px`;
  });

  titlebar.addEventListener("pointerup", () => {
    dragging = false;
  });

  windowEl.querySelector("[data-close]").addEventListener("click", () => {
    openWindows.delete(id);
    windowEl.remove();
    setActiveTask();
  });

  windowEl.querySelector("[data-maximize]").addEventListener("click", () => {
    windowEl.classList.toggle("maximized");
  });

  windowEl.querySelector("[data-minimize]").addEventListener("click", () => {
    windowEl.style.display = "none";
    setActiveTask();
  });
}

function setActiveTask(id) {
  document.querySelectorAll(".task-button").forEach((button) => {
    button.classList.toggle("active", button.dataset.open === id);
  });
}

function tickClock() {
  const now = new Date();
  clock.textContent = now.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });
}

document.addEventListener("click", (event) => {
  const openButton = event.target.closest("[data-open]");
  if (openButton) {
    const id = openButton.dataset.open;
    if (openWindows.has(id) && openWindows.get(id).style.display === "none") {
      openWindows.get(id).style.display = "";
      openWindows.get(id).style.zIndex = `${++zIndex}`;
      setActiveTask(id);
    } else {
      openApp(id);
    }
    return;
  }

  if (!event.target.closest(".start-menu") && !event.target.closest(".start-button")) {
    startMenu.classList.remove("open");
  }
});

bootScreen.addEventListener("click", launch);
bootScreen.addEventListener("keydown", (event) => {
  if (event.key === "Enter" || event.key === " ") launch();
});
launchButton.addEventListener("click", launch);
startButton.addEventListener("click", (event) => {
  event.stopPropagation();
  startMenu.classList.toggle("open");
});

window.addEventListener("hashchange", () => {
  if (location.hash === "#about") {
    launch();
    openApp("about");
  }
});

renderDesktop();
tickClock();
setInterval(tickClock, 30_000);

if (location.hash === "#about") {
  launch();
}
