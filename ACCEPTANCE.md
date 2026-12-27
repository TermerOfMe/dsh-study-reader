# 验收记录

## 1.36.3：适配 DSH 0.4.0-rc.1

DSH 桌面更新到 **0.4.0-rc.1**（Host `Runtime.getVersion` 与安装包清单一致）后，插件管理器报告 `study-reader@1.36.2` 的 `engines.dsh` 拒绝当前版本（`incompatible-version`），bundle 的 rows 为空，侧栏“研读”入口消失，`study_annotations` 工具也不再出现。

**升级核对：** 按已安装的 `docs/upgrade-guide/README.md`，从已核实的起点 0.3.0-rc.1 到目标 0.4.0-rc.1 检查了 `v0.3.0-rc.1`、`v0.3.0-rc.2`、`v0.3.0-rc.3`、`v0.3.0-rc.4`、`v0.4.0-alpha.1`、`v0.4.0-alpha.2`、`v0.4.0-alpha.3` 的索引，并阅读会触及本插件的指南。`cordis-associate-colon` 要求把 `ctx.inject()` 中的关联服务键改为冒号形式；`workspace-environment` 说明 Host `Workspace.path` 已移除，必须经 `workspaceRegistry.environments.mainDirectory(workspace.defaultEnvironmentId)` 读取默认环境主目录。另核对了 `workspace-client-environments`、`auxiliary-models`、`session-history-events`、`session-search-remote-stream`、`session-search-service`、`session-directory-readers` 与 `llm-type-map-declarations`：插件使用的 `workspaces.list` 快照仍含 `archivedSessionIds`，活动预览已走 `remote.session.events`，`ctx.slots`、`ctx.theme`、`ctx.locale`、`ctx.llm`、`ctx.webServer` 与工具注册接口保持不变。其余未涉及的指南属于 Agent 工厂/团队、压缩、Forge、CUA、工作区文件 RPC、会话停止/分叉、客户端命令、输入触发、PTC、转录宽度和滚动标记等本插件未使用的表面，未逐篇展开。

**改动：**

- `package.json` 与锁文件的 `engines.dsh` 从旧版的逐项声明改为 `^0.4.0-rc.1`，不再声明 0.2.x / 0.3.0-rc.1；版本升至 `1.36.3`。
- 客户端活动桥接的服务注入从 `remote.session` / `uiSession.sessionStatus` 迁为 `remote:session` / `uiSession:sessionStatus`；属性访问仍保持 `scope.remote.session` 和 `scope.uiSession.sessionStatus`，不改变活动列表的数据来源和交互。
- Host `/bootstrap` 不再读取已删除的 `workspace.path`，改从 `workspaceRegistry.environments.mainDirectory(workspace.defaultEnvironmentId)` 取得工作区主目录；标题为空时仍退回目录名，某个环境缺失或异常时跳过该工作区，前 8 个有效目录作为文件选择器快捷入口与默认目录的优先顺序。

**自动回归：** 新增 `scripts/test-dsh-compat.mjs`（3 项）验证 0.4 版本声明、冒号关联服务注入和无 `workspace.path` 的 Host 读取；`scripts/test-activity.mjs` 更新服务键断言；`scripts/smoke-host.mjs` 用 DSH 0.4 形状的工作区注册表（无 `path`，含显式标题、空标题和缺失环境三种情况）经真实本地 HTTP 校验 `/bootstrap` 返回的标题、目录与 `defaultDir`。最终 `npm test` 为 **pass 356 / fail 0**；`npm run check`（`version 1.36.3; manifest, lockfile and runtime references are consistent`）、`node --check client.js lib/app.js scripts/test-dsh-compat.mjs`、`git diff --check` 和 `npm pack --dry-run --json` 均通过。

**运行中 DSH 实机验收（Windows 桌面、DSH 0.4.0-rc.1）：**

- 重新启用 `study-reader` bundle 后，插件管理器的 bundle 列表显示 `study-reader@1.36.3`、`enabled: true`、`rows` 含 `include:study-reader` 且不再有 `incompatible-version` 错误。
- 工具目录重新出现 `study_annotations`；以现有 CS229 PDF 调用只读 `list` 返回 `{"annotations":[]}`，确认 Host 路由与注解存储可用，没有写入或修改批注。
- 客户端槽位检查显示 `sidebar.panellist` 中 `study-reader` 的注册为 `active: true`，确认新客户端 bundle 已加载并注册入口。
- 读取窗口截图时 DSH 正停留在“设置 → 账号与余额”弹层，未关闭该弹层或点击研读界面，因此本轮没有重做文件选择器目视、PDF 打开、模型问答或活动铃铛预览的界面验收；工作区 `/bootstrap` 的新结构由 Host smoke 覆盖，活动桥接的服务键由兼容回归覆盖。未修改持久批注，也未改动 DSH 安装目录或用户界面状态。

## 1.36.2：沉浸阅读 P 目录、拖拽实时方框与 Z 摘录夜间同步

用户反馈三项问题：沉浸阅读时缺少查看目录的快捷键；全屏框选时方框只在拖拽结束后出现；深色模式下按 `Z` 保存的 PDF 摘录图仍是白底。本轮只修复这三处，不改变选区数据、批注存储或 HTML 原貌的作者样式。

- **`P` 只在沉浸阅读中接管目录**：`keyboardCommand` 新增显式沉浸参数；正常阅读仍由 `O` 开关目录，`P`、带修饰键的 `P` 和搜索框里的 `P` 均保持原行为。全屏中第一次 `P` 打开现有目录面板，焦点在目录条目上时再次 `P` 由顶层对话框分支关闭；普通 `O` 继续可用。HTML iframe 桥接新增受控 `immersive` 消息，父页面在进入/退出全屏及桥接 ready 时同步状态：只有沉浸态才转发 `P`，普通阅读继续把该字母留给原页面。进入按钮提示和 README 同步写明 `P 看目录`。
- **拖拽期间实时显示区域框**：根因是全屏模式只绘制全屏元素的子树，旧代码把临时 `.dsr-region-box` 挂到 `document.body`，所以拖动时看不到，指针松开后才由 React 在阅读器内画出永久选区框。`useRegionSelection` 现在按 `document.fullscreenElement ?? document.body` 选择宿主，并检测宿主变化后重建临时框；非全屏仍挂 `<body>`，坐标、最小选区阈值和最终 `crop` 均未改变。
- **`Z` 摘录图片跟随 DSH 明暗主题**：PDF 页面仍由阅读画布的 CSS 夜间滤镜显示；PDF/Office 的 `ClipThumb`（摘录面板）和 `RegionShot`（提问引用缩略图、悬停图、放大预览）现在用同一个 `PDF_NIGHT_FILTER` 设置 2D `context.filter` 后再 `drawImage`，把夜间配色真正写入摘录位图，浅色模式显式使用 `none`。`usePdfNight` 订阅 DSH `theme/change`，`PdfNightContext` 将状态传给两处画布，改变主题时既有摘录/引用缩略图会重新绘制；抓取坐标、缩放清晰度、发给模型的原始裁切仍不受影响。HTML 原貌继续保留作者样式，不套用滤镜。

**自动回归：** `scripts/test-shortcuts.mjs` 新增 `P` 仅沉浸范围、普通范围/搜索/修饰键不触发的策略断言；`scripts/test-immersive.mjs` 新增 `P` 开关路径、HTML iframe 状态同步、全屏方框宿主断言；`scripts/test-html.mjs` 在真实桥接 VM 中验证普通态不消费 `P`、沉浸消息后才转发、退出后还原；新增并接入 `scripts/test-night-clips.mjs`，在真实无头 Chromium 中确认同一滤镜把白色 `#ffffff` 画成约 `#181818`、黑色文字反转为约 `#d8d8d8`，浅色模式保持 255，并运行源码接线断言。最终 `npm test` 为 **pass 353 / fail 0**；`npm run check`、`node --check client.js lib/html-preview.js scripts/test-night-clips.mjs`、`git diff --check` 通过。

**运行中 DSH 实机验收（Windows、DSH 0.3.0-rc.1、深色主题、用户 CS229 PDF）：**

- 重新启用 `include:study-reader` 后，诊断弹窗显示 **1.36.2**；无障碍树中“沉浸阅读”按钮的提示已更新为“按 · 进入/退出，P 看目录，Esc 退出”，确认运行的是本轮客户端。
- 点击“沉浸阅读”进入真实全屏后按 `P`：目录面板打开，显示“目录 共 10 章”及章/节列表；再按一次 `P` 目录关闭；`Esc` 正常退出全屏并恢复顶栏、工具栏与问答栏。
- 全屏深色阅读中按住 Ctrl 拖动约 580×260px：**指针尚未松开时**窗口截图已显示完整的方框边框与半透明填充；松开后出现同一区域的选区工具栏。退出全屏后无残留临时框。
- 保持深色主题，在当前全屏选区按 `Z`：底部提示“已保存到摘录”，右上“框选摘录 1 条”面板中的截图与选区对应，呈深色纸面、浅色文字，不再是白底；这是会话内的临时摘录，切换主视图后已随组件卸载清除。本轮没有修改持久批注；`study_annotations list` 对当前 PDF 返回空（原样例批注在另一份 HTML 文档）。

未在运行中实例逐项复测的项目：HTML iframe 内的沉浸 `P`、退出沉浸后的普通 `P` 实机按键、主题切换时已打开摘录的实时重绘（均有上面的自动回归；深色下新保存的摘录已实机确认），以及跨平台验证。

## 1.36.1：修正 HTML 区域截图错位并放大摘录

用户反馈两处问题：有时蓝色框选位置与按 `Z` 后显示的图片不是同一处；区域截图在摘录卡片里太小。本轮只修正 HTML 区域截图的渲染/裁剪与摘录展示，不改动文本或区域选区的数据、高亮/批注和问答语义。

- **错位根因**：旧快照把 HTML 放进 `width=选区宽度` 的 SVG `foreignObject` 中。选区通常只有 200–500 CSS px，原页面的 `@media (max-width:…)` 因此命中窄屏规则，字体、表格和公式重新排版；即使随后按原滚动位置平移和裁剪，位置也已经改变。用用户样例复现：900×600 视口中框选 300×60 的绿色公式行，旧代码生成 300×60 图片却显示下方表格的 `Ez=0`、`ωμ/β=η/s` 等另一处内容。
- **先按原视口渲染，再裁剪**：`captureRegionImage` 现在让 SVG/`foreignObject` 保持 iframe 的原始 `innerWidth × innerHeight` 视口（媒体查询看到的宽度），内部页面使用原 `documentElement.clientWidth`（扣除滚动条的内容宽度），按 `scrollX/scrollY` 平移整页，`onload` 后从这张真实画面 `drawImage(image, left, top, width, height, …)` 裁出所选矩形。300×60 选区在相同样例上得到 600×120 的 2× 位图，内容正是拖选的 `v = 1/√(με) = c/√(μr εr)`、`η`、`λ`、`k` 公式行，不再触发移动端重排或截到下方表格。
- **粘性/固定元素**：静态 SVG 没有滚动位置，`position:sticky` 的顶栏原本会回到文档流顶部而从视图消失。快照克隆遍历计算样式，把当前可见的 sticky/fixed 元素按其真实 `getBoundingClientRect()`（加上当前滚动偏移）固定到 SVG 变换前的文档坐标；sticky 的元素保留一个 `visibility:hidden` 占位以维持下方内容位置，嵌套时逆序处理。用户样例的深蓝导航栏因此仍在屏幕顶部，而下方正文不会上移。脚本和阅读器区域/高亮样式继续从快照剔除。
- **清晰的 2× 位图**：`regionCaptureScale`/`regionCaptureSize` 按设备像素比在 2×–3× 中取比例（最小 2×），长边不超过 4096px，`drawImage` 直接按目标像素尺寸栅格化 SVG，选区放大后仍清晰；PNG 仍超过父页面上限时回退 JPEG，失败仍不回退成文字摘录。
- **摘录卡片放大**：HTML 摘录继续使用同一张卡片，但 HTML 图片档单独设置 280–720px 面板宽度，单张最高 480px、两张及以上每张最高 300px（原 PDF 图片保持 210–360px、单张 320px、多张 220px 不变）。HTML 图片用 `width:100%` 铺到内容宽度，并用 `calc(var(--dsr-clip-image-max-height) * 图片宽高比)` 限制最大宽度，竖图不会被横向拉伸；`<img>` 的 `width/height` 属性使用截图真实像素尺寸，加载前就能按比例占位。`ClipPanel` 不再对 HTML 跳过 `clipPanelFrame`，会随图片、数量和窗口高度自动调整；矮窗口仍二分降低高度上限。样例中 300px 宽的公式区域由旧 300px 图/340px 卡片放大到约 720 CSS px 的面板与约 680px 宽的清晰图片，约为原来的两倍多。
- **回归**：新增 `scripts/test-html-capture.mjs` 并接入 `npm test`，用真实无头 Chromium 构造 900px 级响应式页面（窄屏媒体查询会改变绿色引导区高度和红色目标区颜色）、固定顶栏和 400×90 框选区域；断言生成 800×180 的 2× 图片、粘性顶栏像素仍为蓝色、目标区像素仍为红色。`test-html.mjs` 补充原视口宽度与裁剪/固定条源码断言；`test-clips.mjs` 新增 HTML 面板 720/480/300 及窄视口适配断言。最终 `npm test` 为 **pass 348 / fail 0**；`npm run check`、`node --check client.js lib/html-preview.js`、`git diff --check` 和打包检查均通过。

**运行中 DSH 实机验收（Windows、DSH 0.3.0-rc.1，用户样例）：**

- 重新启用 `include:study-reader` 加载 1.36.1 后打开用户样例，桌面 CUA 的窗口级 `drag(..., {modifiers:['ctrl']})` 本轮成功把 Ctrl 修饰键传入 iframe。在可见的绿色公式行上拖选得到蓝色选区框和“翻译 / 简体中文 / 摘录 / 高亮 / 批注 / 追问 / 解释”工具栏；按 `Z` 底部提示“已保存到摘录”，右上角“文字与区域摘录 · 1 条”卡片显示与蓝色框完全对应的公式截图：`v = 1/√(με) = c/√(μrεr)`、`η = √(μ/ε)`，右侧在选区边界处截断，未显示上方导航以外的另一处内容或下方表格。图片在约 1680px 宽的截图中清晰可读，卡片占窗口宽度近一半（约 720 CSS px）。
- 随后通过卡片内的“删除这条摘录”按钮删除测试图片，再关闭空摘录面板；未改动任何批注。`study_annotations list` 对样例仍返回原 **6 条**高亮，界面两组蓝色高亮仍可见；测试只产生会话内摘录，没有生成持久记录。
- 自动回归的响应式/粘性像素用例与本轮 DSH 实机结果共同覆盖了本次两个问题；真实模型请求、跨平台和其它 HTML 文档未逐项手测，动态脚本状态、shadow DOM、实时媒体等 DOM 快照边界仍同 1.36.0。

## 1.36.0：E 切换高亮，以及 HTML 的 Ctrl/⌘ 区域选择

本轮把 HTML 原貌的选区从文字扩展到区域，并让 `E` 成为高亮/取消高亮开关；`Z` 只管理摘录，与选区是否已高亮无关。**HTML 的区域指页面画面：按 Z 后必须保存为并在摘录面板中显示为图片，而不是把框内文字当作摘录。** 其余文字/区域操作继续共用同一套选区路径；问答可以发送框内 HTML 原文。

- **HTML 区域拖拽**：桥接在 iframe 内监听指针事件；Ctrl/⌘ + 主键拖动时阻止原页面默认选择，绘制临时选区框，松开后发送 `region`（按整篇可滚动文档归一化的 `x/y/width/height`）、视口定位 `rect`、所在 `blockId`、框内 `text` 和截图状态。普通拖动仍是原生文字选择。选区会阻止在输入框/可编辑控件上误抢，指针取消、Esc、普通点击、iframe 滚动或父页面关闭选区时清除。
- **统一的文字/区域工具栏**：HTML 区域的选区对象 `source:'region'`、带 `htmlRegion`，和 PDF 区域同样出现“翻译 / 摘录 / 高亮 / 批注 / 追问 / 解释”。区域含可提取文字时，问答、翻译与解释继续发送框内 HTML 原文（用户已确认问答可使用原文或图片）；完全无文字的区域禁用这些文字操作并提示原因，但仍可保存截图、高亮、批注。
- **HTML 区域摘录是图片**：`Z` / “摘录”只把区域位图、`htmlRegion` 和定位信息保存到原有浮动摘录卡片（会话内内存，刷新清空），面板标题为“文字与区域摘录”，条目用 `<img>` 显示真实截图，不再显示可提取文字。截图尚在生成时提示稍候再按；截图失败时提示重选且**不会回退为文字摘录**。不写 PDF `crop` 或伪造页码；原有 PDF/Office 截图摘录与 HTML 文字摘录保持不变。
- **沙箱内截图**：截图在 iframe 内完成。把原始 `<style>` 和干净的 `body` 副本放入 SVG `foreignObject`，将视口坐标换算到整篇 HTML 的已滚动位置，通过 2D canvas 栅格化为 PNG（超过 200 万字符时改试 JPEG）；快照排除 `<script>`、阅读器区域叠加层和高亮样式，不把蓝色选区/高亮画进图片。父页面 `normalizeHtmlImage` 只接受 `data:image/png|jpeg;base64` 且长度有界的字符串，`htmlImageSize` 只接受 1–4096 的整数像素尺寸。截图不持久化，也不发送给模型作为问答附件。
- **HTML 区域持久高亮/批注**：`E` 保存高亮、`R` 保存批注，字段为 `{htmlRegion, blockId?, quote?, scope:'html-region'}`，不写 `pdfPage`、`crop`、`rects` 或 `htmlAnchor`。`lib/annotations.js` 接受且只接受归一化矩形；与 PDF/文本锚点字段或 `bookmark` 混用会被拒绝，`study_annotations` 工具 schema 同步增加 `htmlRegion`。`HtmlOriginalView` 把区域发送给桥接，桥接用独立的固定定位叠加层绘制，滚动/缩放时按当前文档尺寸重算，跳转时滚动并短暂蓝色提示；文字仍用 CSS Custom Highlight，引用预览路径不变。
- **E 是高亮/取消高亮开关**：`annotationFromSelection('highlight')` 先调用 `matchingHighlights(annotations, selection)` 识别 HTML 文字锚点（选区完全落在某个高亮内）、HTML 区域（重合或完全被已有高亮覆盖）和 PDF 区域（重合或被覆盖）。有匹配时按 `E`（或点击已显示“取消高亮”的高亮按钮）删除所有匹配的重复高亮并提示“已取消高亮”；没有匹配时按原路径保存高亮。选区栏的高亮按钮在匹配时文案变为“取消高亮”并保留 `E` 快捷键；摘录按钮（`Z`）始终显示“摘录”。**`Z` 不与高亮交互**：`clipShortcutIntent(selection)` 只返回 `toggle` / `save`，有选区时始终保存摘录（即使已高亮），无选区时开关摘录窗口。
- **入口文案与数据**：HTML 工具条、空摘录提示、文件类型和快捷键说明改成同时包含文字与区域，并说明区域摘录是截图；HTML 选中空白区域时说明仍可保存截图、高亮或批注。区域截图仍是临时数据；区域高亮/批注按文档路径落盘，与旧 `htmlAnchor`、PDF/Office 数据混存。区域高亮按比例重绘，不随屏幕坐标；原文大幅重排后位置可能变化，文件替换后无效矩形会被跳过。

**自动回归：**

- `scripts/test-html.mjs` 在最小浏览器全局中运行真实桥接：Ctrl + 拖动产生区域消息，坐标为文档归一化值与正确视口矩形；框内只提取相交原文；标注消息绘制区域叠加层、滚动后按文档计算位置，无效/零面积矩形被跳过，jump 滚到区域并短暂高亮。选区先报告 `imagePending:true`，没有截图 API 的 VM 环境会结算为 `imagePending:false,imageError:true,image:null`，但保留原文供问答；测试还断言 Z 不会保存文字回退。另在 VM 中校验 `normalizeHtmlRegion`、包含/覆盖匹配和非法矩形拒绝，以及父页面只接受有界的 PNG/JPEG data URL 和 1–4096 的整数尺寸。桥接源码断言覆盖 `foreignObject`/canvas 截图，以及从快照排除脚本、阅读器叠加层和高亮样式。
- `scripts/test-annotations.mjs` 新增 HTML 区域持久化/编辑/新 store 读取测试，并拒绝 `bookmark`、`pdfPage`、`crop`、`rects`、`htmlAnchor` 混用及越界、零面积、非数字字段；`scripts/test-annotation-tool.mjs` 校验 `htmlRegion` 参数、边界与说明。`scripts/test-new-chat.mjs` 覆盖 HTML 区域成为 `source:'region'` 引用、按矩形去重、发送时携带 `htmlRegion` 与提取文字且不带 crop/pdfPage。`scripts/test-immersive.mjs` 覆盖 `E` 的匹配/删除接线、`Z` 分支不触碰高亮、选区栏高亮按钮显示“取消高亮”、摘录按钮保持“摘录”、空文字区域禁用与说明；`scripts/test-html.mjs` 另校验 `Z` 分支没有 `matchingHighlights` / `removeHighlightMatches` 调用。
- 最终代码：`npm test` **pass 347 / fail 0**、`npm run check` 通过（`version 1.36.0; manifest, lockfile and runtime references are consistent`）、`node --check client.js lib/html-preview.js lib/annotations.js lib/annotation-tool.js` 通过、`git diff --check` 通过（仅 LF→CRLF 提示）；`npm pack --dry-run --json` 为 `study-reader@1.36.0`、29 个文件，不含 `scripts/` 或 `.local/`。
- 真实浏览器截图验证（无头 Chromium，非 npm test 的依赖）：以与 `/preview` 相同的 CSP 与 `sandbox="allow-scripts"` 加载 `injectHtmlPreview` 的 HTML，从父页面在 `ready` 后通知 iframe 派发 `PointerEvent(ctrlKey:true)`。小页面（红边、蓝标、渐变、中文）得到 **664×78** PNG（data URL 17,830 字符），解码图像含正确文字与颜色；随后对用户样例 `第5-7章考前复习.html` 用 760×540 框选重试，得到 **760×540** PNG（data URL 114,822 字符），解码图像显示复习路线标题、表格、KaTeX/导航等真实页面内容，而不是空白。样例查看器测量包含 Chrome 启动与渲染，约 **2.5 秒**完成一次截图往返。

**运行中 DSH 的实机验收（Windows、DSH 0.3.0-rc.1）：**

- 重新启用 `include:study-reader` 后打开本地测试页 `.local/region-image-fixture.html`（4 KB 自包含 HTML，含红边渐变卡片、中文标题、内嵌 SVG 图形和表格）。页面按钮派发 `PointerEvent(ctrlKey:true)` 模拟 Ctrl + 框选，DSH 出现区域框和统一的选区工具栏（翻译、摘录、高亮、批注、追问、解释）。
- **Z 图片结果**：按 `Z` 后底部出现“已保存到摘录”，右上角出现 **“文字与区域摘录 · 1 条”**，条目是一张 `<img>` 缩略图，能辨认出目标卡片的 5px 红色圆角边框、渐变背景、酒红色“图片摘录目标”标、中文标题、绿色圆形/蓝色矩形/橙色三角形、表格以及“第二行”文字；卡片之外的“页底文字”没有进入图片，区域内文字也没有作为摘录文本行显示。说明截图、处理与显示链路都在运行中的 DSH 1.36.0 生效。
- **E 仍只切换高亮**：保存截图后点“再次框选同区域”，按 `E` 出现“已保存到本机”，目标区域出现持久蓝色区域高亮；再框选一次，浮动栏同时保留“摘录”和“取消高亮”，再按 `E` 出现“已取消高亮”，蓝色区域高亮消失，`study_annotations list` 对测试页返回 `annotations: []`；截图摘录仍保留在面板中（会话内临时数据）。说明 `Z` 与高亮互不干涉。
- **用户样例数据**：本次开始实机检查时发现样例批注文件为空；用已核验含 6 条原高亮的备份恢复。随后打开样例，正文“均匀、无色散、理想导”和“。用”两组蓝色高亮重新显示，`study_annotations list` 返回 6 条；未再对样例执行任何增删。测试页的批注、会话、文档库和阅读位置缓存文件（4 个以测试文档哈希命名的文件）已删除，DSH 已返回用户样例普通阅读界面。测试留下的样例草稿不属于本轮写入，未改动。
- 说明：桌面 CUA 的窗口级 `drag`/按住 Ctrl 未把修饰键传进 iframe（观察到的是普通文字选区），因此真实 DSH 中的区域选择仍由测试页自身派发带 `ctrlKey:true` 的 `PointerEvent`；但截图的 DOM 快照、父页面收到并显示位图、Z/E 的完整链路均为实机结果。未逐项实测区域 `R` 批注编辑、`T/Q/C` 真实模型请求、拖拽跨越滚动后的截图和跨平台行为；这些由回归/接线和上述 Chromium 截图验证覆盖。截图基于当前 HTML DOM 快照，不是操作系统截图，因此 CSS 外部资源（已被沙箱拦截）、未序列化脚本状态、shadow DOM 或依赖实时媒体流的画面可能与屏幕上略有差异。

## 1.35.0：HTML 摘录、持久高亮与回答引用的原文预览

HTML 原貌此前只有选区、翻译和问答；本轮把 PDF/Office 已有的摘录、高亮/批注和引用预览接到 HTML，而不伪造 PDF 页码或页面坐标。

- **文本偏移锚点**：HTML 选区消息增加 `htmlAnchor: { start:{blockId,offset}, end:{blockId,offset} }`。偏移是相对锚定宿主元素 `Range.toString()` 的 UTF-16 长度，支持选区落在嵌套文本节点以及跨多个原文块；父页面 `normalizeHtmlAnchor` 只接受当前文档块中按顺序前进的安全整数，宿主端 `lib/annotations.js` 再校验并持久化，不读信任 iframe 发来的其他字段。拖到未锚定边缘或 Ctrl+A 从文档根开始时，桥接用 `Range.intersectsNode` 把缺失边界夹到实际相交的首/末原文块，不丢整段选字。
- **HTML 高亮与批注**：`E` / 浮动“高亮”生成带 `htmlAnchor`、`blockId`、`quote`、`scope:'html'` 的高亮；`R` / “批注”打开原有编辑器增加笔记和标签。`AnnotationDialog` 对 HTML 显示节标签（不再调用物理页码）、只提供高亮/批注类型，仍可搜索、跳回、编辑、删除。原 PDF/Office 批注字段和读取路径不变；HTML 批注不接受 `pdfPage`、`crop` 或 `rects`，`bookmark` 不使用 HTML 锚点。
- **在沙箱里渲染**：桥接使用 CSS Custom Highlight API 管理 `study-reader-annotations`（蓝）、`study-reader-evidence`（黄）和 `study-reader-reveal`（短暂定位）三个注册项，由块 ID + 偏移重建 Range；新增 `annotations`、`evidence` 消息及带 `anchor` 的 `jump`，`hello` 在父页面晚间挂监听时补发 `ready`。观察者仍在隔离 iframe 内绘制，不授予 `allow-same-origin`，也不把父页面数据交给原页面；不支持 CSS highlight API、过期锚点或找不到块时跳过高亮。
- **Z 文字摘录**：HTML 选区按 `Z` 或点“摘录”保存到原浮动摘录面板的“文字摘录”模式：仅会话内存保存文字、节标签、块和锚点，列表显示全文、支持跳回/单条删除/清空；无选区 `Z` 打开或关闭该面板，普通模式与沉浸模式共用原有路径。跳回发送带锚点的 `jump`，桥接滚动并短暂蓝色高亮。PDF/Office 的区域截图和自适应图片面板不变。
- **引用预览**：`resolveEvidence` 在 HTML 情况下返回 `documentKind:'html'`、`previewKind:'html'` 和仅含已注入源锚点块的 `htmlBlockIds`，保持 `canPreview:false`（不声称有 PDF 页）。`EvidenceDialog` 检测到 HTML 预览时渲染新的 `HtmlEvidencePreview`：只带 `allow-scripts` 的 `/preview` iframe，监听 `ready` 后检查能力值并发送 `evidence`，按 `focusBlockId` 滚到对应块并黄色高亮全部被引用块；iframe 内 Esc 也通过桥接 shortcut 消息关闭弹窗。当前 HTML 文档和 `@` 引用的其他 HTML 文档都使用同一路径；无法定位时保留原文摘录和 `evidenceHtmlNoAnchor` 说明。
- **界面入口与文案**：HTML 原貌工具条新增“高亮与批注”；选区工具栏对 HTML 提供翻译/追问/解释、摘录、高亮、批注；顶栏“摘录”按钮与 `Z` 无选区开关适用于 HTML。HTML 高亮/批注不能定位时会禁用按钮并解释“仍可复制文字或按 Z 保存摘录”。更新了 `clipsEmptyHtml`、`searchPositionHtml` 等旧“不支持”文案。

**自动回归：**

- `scripts/test-html.mjs` 补充最小浏览器全局下的真实桥接执行：两段文字、嵌套文本节点、跨块选区产生精确 UTF-16 偏移；文档根边界选区被夹到首/末锚定块；`annotations` 消息写入 CSS highlight、过期锚点被跳过；`evidence` 消息高亮两个块并调用滚动；`hello` 重发 ready；`clear-selection` 清原生选区；`/evidence` HTTP 返回 `previewKind:'html'`/`htmlBlockIds`/`documentKind:'html'`。另校验 `normalizeHtmlAnchor` 的合法/非法形状和客户端接线。
- `scripts/test-evidence.mjs` 新增 HTML 证据测试：只返回 6 个有界预览块中带源锚点的 `htmlBlockIds`，`canPreview` 仍为 `false`、不修改源块，未启用预览或不支持时返回空预览信息。`scripts/test-citations.mjs` 检查 `HtmlEvidencePreview` 的 sandbox、`/preview?id=`、能力校验、`evidence` 消息、iframe 内 Esc 关闭及 `EvidenceDialog` 的 HTML 分支。
- `scripts/test-annotations.mjs` 新增 HTML 锚点持久化/round-trip 测试：保存 `scope:'html'` 与 `htmlAnchor`、不带 `pdfPage`、部分编辑保留锚点；拒绝 bookmark+htmlAnchor、同时带 pdfPage、crop 或 rects、块号不匹配、反向/空/负数/非整数偏移和未知字段。`scripts/test-immersive.mjs` 更新 `Z` 的 HTML 语义为 `save` 及新空状态文案。
- 最终代码上 `npm test` 返回 0（各 node:test 脚本累计 `pass 344`、`fail 0`）；`npm run check`、`node --check client.js`、`node --check lib/html-preview.js`、`node --check lib/annotations.js`、`node --check lib/evidence.js` 通过；`npm pack --dry-run --json` 为 `study-reader@1.35.0`、29 个文件，包含新桥接与存储校验，不含 `scripts/` 或 `.local/`。

**运行中 DSH 的实机验收（Windows、DSH 0.3.0-rc.1，用户样例 `第5-7章考前复习.html`，普通模式）：**

- 在隔离 HTML 原貌中用鼠标拖选正文，浮动工具栏显示“翻译 / 摘录 / 高亮 / 批注 / 追问 / 解释”。按 `E` 后出现“已保存到本机”；本机批注文件中生成 `htmlAnchor`：start/end 同一原文块，offset 0→9，`quote` 为“默认无损、均匀、无”，`scope:'html'` 且无 `pdfPage`。原文对应文字显示持久蓝色高亮；打开“高亮与批注”显示“第 2 节 · 高亮”和该原文，可编辑/删除。
- 在另一段拖选文字后按 `Z`：显示“已保存到摘录”，右上角出现“文字摘录 / 1 条”，条目含选中文字和“第 2 节”，并列出“删除这条摘录”“清空摘录”。这验证文字摘录不再提示 HTML 不支持；摘录面板复用原浮动卡片。
- 关闭批注弹窗后点击回答中的 `B17`：出现“引用依据 · [B17]”弹窗，文案为“引用原文已在下方 HTML 预览中高亮…”，来源标题/“第 2 节 · B17”正确；加载完成后弹窗内 iframe 自动滚到第 2 节，并用黄色高亮整段“统一约定 沿 +z 传播，相量取峰值”（B17 对应块），没有显示旧的纯文字框。弹窗内尚有“跳到原文”，关闭后回到阅读器。
- 删除测试生成的批注并确认后，列表显示“还没有高亮或批注”空状态，磁盘批注文件中的 `annotations` 为 `[]`，原高亮不再显示。测试用批注已清理；Z 摘录仅会话内存，未写入任何存储。最后重新打开文档并保留正常阅读状态。
- 实机过程中还确认了 HTML 选区文本高亮在清晰截图里只覆盖存储的 9 个字符，并非恢复整段选区；关闭批注/引用弹窗、清空选区后能回到原阅读区。最终重新加载页面、重开研读后诊断显示 1.35.0，保留普通阅读状态，未修改 DSH 配置或用户原文件。

**验收边界：**

- 这轮实机验证了 HTML 当前文档的 E 高亮、批注列表显示、Z 文字摘录面板、B17 引用预览与块高亮、删除高亮；“R 写批注并编辑保存”“点击摘录跳回并高亮”“按 Esc 关闭引用 iframe”“`@` 引用其他 HTML 文档的预览”由自动回归/接线检查覆盖，未逐项在窗口手动执行。没有用真实模型发起新回答，因此引用预览使用现有历史回答中仍有效的 B17 角标；不评价新回答质量。
- CSS Custom Highlight API 是浏览器能力；旧浏览器或页面脚本阻止时高亮会安静跳过，不会退回不准确的像素高亮。HTML 仍只支持可注入源锚点的提取块：导航、按钮、脚本生成内容或没有明确元素的页面段落可能无法高亮/批注，但可提问、翻译或摘录。跨平台（macOS/Linux）和移动端未验证。仍未提交 Git 或发布 npm。

## 1.34.0：用 `1` 左边的 `·` 键进入 / 退出沉浸阅读

新增的切换键就是键盘 `1` 左边的键（`Esc` 下方、`Tab` 上方），在中文键盘上可输出 `·`，按住 `Shift` 时输出 `~`。物理键位由 `event.code === 'Backquote'` 识别，`event.key` 为 `·`、反引号或 `~` 时也会命中，因此不依赖当前键盘布局或 Shift 状态。

- **按键策略**：`keyboardCommand(event, 'page' | 'reader')` 在该键未带 `Ctrl`/`⌘`/`Alt` 且不是搜索范围时返回新命令 `immersive`；`Shift` 生成的 `~` 在原本的 Shift 过滤之前处理，所以 `Shift+~` 同样可用。`Ctrl`/`⌘`/`Alt` 组合、搜索输入框内的字符输入和已由 `preventDefault` 处理的事件都不被抢占；`search` 范围不映射此命令。`onReaderKeyDown` 原有的 `if (event.repeat) return` 在命令分支之前，因此长按只切换一次。
- **复用同一路径**：`onReaderKeyDown` 收到 `immersive` 时，用 `immersiveRef.current` 判断当前状态：已沉浸则调用已有的 `exitImmersive()`，否则 `void enterImmersive()`。没有为快捷键新建第二套全屏、状态恢复或聊天栏展开/收起逻辑；顶栏按钮、`Esc` 和本快捷键仍走相同的请求、校验、`fullscreenchange` 同步和失败提示。顶栏按钮提示文案更新为“沉浸阅读（全屏，仅保留原貌与问答；按 · 进入/退出，Esc 退出）”。
- **HTML 原貌**：`htmlFrameShortcut` 在过滤 Shift 之前识别 `·`、`` ` ``、`~` 以及 `event.code === 'Backquote'` 并返回 `command`；桥接脚本沿用可信 `keydown` 校验和能力值消息，把原始 `key`/`code` 发给父页面。`HtmlOriginalView` 派发的合成键盘事件带 `code: 'Backquote'`，父页面统一策略命中同一条 `immersive` 分支。输入框、`contenteditable`、`select`、`role=textbox` 仍直接返回 `null`，原页面提前 `preventDefault` 的按键仍优先。
- **输入保护**：父页面 `isKeyboardInput(event.target)` 和 `onReaderKeyDown` 的对话框早退保持原样，因此在问题框、搜索框、批注、页码等编辑控件内按此键仍只输入字符，不会误触全屏；PDF/HTML 阅读区或问答区普通控件获得焦点时才切换。进入沉浸后的焦点归还逻辑会让焦点回到阅读区，由此可立刻再按同一键退出。

**自动回归：**`scripts/test-shortcuts.mjs` 新增 1 项（16 项）：`page`/`reader` 范围的 `·`、反引号（`Backquote`）、`Shift+~` 都映射为 `immersive`，`Ctrl`/`⌘`/`Alt` 组合返回 `null`，`search` 范围不映射。`scripts/test-html.mjs` 补充可信键盘识别及在最小浏览器全局中运行真实桥接脚本，验证 `·`/`Backquote` 被 `preventDefault`、转发带能力的 `shortcut` 消息且 `keyup` 释放；`scripts/test-immersive.mjs` 新增命令分支测试（共 10 项）核对两分支分别调用已有 `exitImmersive` / `enterImmersive`。最终代码上全量 `npm test` 返回 0，各 node:test 脚本累计 `pass 341`、`fail 0`；`npm run check`、`node --check client.js`、`node --check lib/html-preview.js` 和 `node --check scripts/test-immersive.mjs` 通过；`npm pack --dry-run --json` 为 `study-reader@1.34.0`、29 个文件，实际运行文件为最新的 `client.js` 与 `lib/html-preview.js`。

**运行中 DSH 的实机验收（Windows、DSH 0.3.0-rc.1）：**

- 经插件管理器禁用再启用本机研读插件后，重新打开用户 HTML 样例；诊断面板显示插件版本 **1.34.0**，顶栏“沉浸阅读”按钮的 accessibility `helpText` 已更新为提示 `·` 可进入/退出。初始为普通模式，窗口 bounds 为 3072×1824。
- 先点击 HTML 原貌正文让焦点进入 iframe，再通过 CUA 发送反引号物理键（`1` 左边，与 `·` 同一键位）：窗口变为 **3072×1920**，顶栏与 DSH 侧栏消失，只留 HTML 原貌和右侧问答，确认这是 HTML iframe 焦点下经桥接触发的真实全屏；再次发送同一键，窗口恢复 3072×1824，顶栏、原貌工具条、侧栏与问答栏全部恢复。随后用 `Shift+反引号`（实际产生 `~`）再次进入和退出，窗口同样完成 1824→1920→1824 的切换，证明 `·` 与 `Shift+~` 两个键面值都可用。
- 在普通模式把焦点放进“就当前内容提问…”输入框，按反引号键后窗口 bounds 保持 3072×1824、顶栏仍在，输入框的值变为 `` ` ``（随后用 Backspace 清除），说明输入文字不被快捷键抢占。退出/输入测试后未发送任何模型请求。
- 打开本地 2 页 PDF 测试文档，点击阅读区后按反引号键：普通窗口 3072×1824 进入 3072×1920 沉浸，PDF 页面与问答可见且工具条隐藏；再按同一键回到普通窗口与工具条。最后重新打开用户的 HTML 样例并恢复普通模式、问答栏可见。

**验收边界：**CUA 以反引号物理键模拟“1 左边的键”，未接入真实中文输入法或逐一验证其他键盘布局；`Ctrl`/`⌘`/`Alt` 组合由纯策略回归覆盖，未在实机逐个按下；本轮未使用真实模型，未重做模型相关快捷键；1.33.0 的 Esc、Z、摘录、选区与全屏清理路径未改动，沿用上一节实机结果。仍未提交 Git 或发布 npm。

## 1.33.0：沉浸阅读与无选区 Z 开关摘录窗口

“沉浸阅读”是研读页面自己的显示模式：只在有原貌的文档（`doc.canPreview`）的顶栏出现四角图标按钮。点击时在用户手势内同步调用 `.dsr-root.requestFullscreen()`，只有 Fullscreen API 成功且 `document.fullscreenElement` 确认为阅读区根节点后，才给根节点加 `dsr-immersive` 并进入该模式；无 API、被拒绝或 `fullscreenEnabled === false` 时保持普通界面并提示原因。`fullscreenchange` 是唯一的状态来源，浏览器原生退出全屏也会恢复；组件卸载时若根节点仍全屏会调用 `exitFullscreen()` 清理。

- **两栏布局**：沉浸激活后隐藏插件顶栏、原貌工具条、解析/位置警告、右侧问答的标题、问答/翻译标签、历史下拉、学习/重读模式区、Token 用量条、翻译头部与清空翻译按钮，以及窄屏遮罩；不隐藏原貌内容（HTML iframe 或 PDF 滚动页）、聊天消息、侧栏滚动区与提问框。原来在窄屏下覆盖左栏的侧栏改为仍与左栏并排（`position:relative`），不会遮挡原貌。右侧消息内操作、选区浮动工具栏、查找、目录和摘录窗口等按需交互仍保留，所有读写状态与快捷键路径未另写一套。
- **进入与退出状态**：进入时收起查找、目录、摘录和诊断等常驻浮层并打开问答、把右侧切到问答页，随后在下一帧把焦点还给阅读区（PDF 滚动层或 HTML iframe），因此不用再次点击原貌就能直接使用快捷键。进入前问答栏若收起的，退出时会恢复为收起；若本来就打开则保持打开。全屏过渡和退出均由真实浏览器状态驱动，失败不会只隐藏按钮假装进入。
- **`Esc` 优先级**：沉浸期间在 `window` 捕获阶段监听 `keydown`，先于搜索框、选区工具栏、弹层文档监听和 HTML iframe 的快捷键桥接识别 Escape；阻止同一事件继续分发并调用 `document.exitFullscreen()`。因此第一次 Esc 只退出沉浸阅读，不顺手关闭已打开的搜索、摘录窗口或选区；退出后第二次 Esc 再按原有逐层规则处理。`fullscreenchange` 同步恢复常驻控件，普通模式下的 Esc 逻辑未改。
- **焦点**：`focusPdf` 现在同时查找 `.dsr-pdf-scroll` 和 `.dsr-html-frame`，后者用于 HTML 原貌；这也修正了从 HTML 内关闭搜索/目录后的焦点返回。
- **`Z` 语义**：新增纯函数 `clipShortcutIntent(selection)`，`null`/`undefined` 返回 `toggle`，`source:'html'` 返回 `unsupported`，其余选区返回 `save`。页面处理中只有在 `toggle` 分支才先关闭搜索和目录并执行 `setClipsOpen(value => !value)`；有选区仍走原有 `saveClip`，普通文字选区提示先框选区域，HTML 文字选区仍提示暂不支持摘录。摘录窗口角色是 `region` 而非 `dialog`，所以窗口打开时第二次 `Z` 不会被“先有对话框就忽略快捷键”的分支挡住，可以正常关闭。HTML 文档的空摘录窗口另给出“HTML 暂不支持框选摘录，仍可按 Z 打开或关闭本窗口”的准确说明，不会提示用户做不可用的框选。

**自动回归：**新增 `scripts/test-immersive.mjs` 并接入 `npm test`，9 项测试均通过：Z 三种意图、页面 `clip` 分支的开关与保存接线、HTML 空窗口文案、进入回调在 `await` 前调用 `requestFullscreen` 且成功后校验元素并打开问答、退出 API 的失败提示、`fullscreenchange` 同步与卸载清理、问答展开/收起状态恢复、Esc 捕获优先级与退出调用、顶栏入口接线，以及真实内嵌 CSS 的规则解析（11 个必须隐藏的插件选择器均 `display:none`，原貌/问答/输入框等 5 个选择器未被隐藏，窄屏侧栏定位覆盖存在，全屏根节点尺寸规则存在）。最终代码上 `npm test` 返回 0、全部 node:test 脚本 `fail 0`；`npm run check`、`node --check client.js`、`node --check scripts/test-immersive.mjs` 通过；`npm pack --dry-run --json` 为 `study-reader@1.33.0`、29 个文件，包含 `client.js`，不含 `scripts/` 测试或 `.local/` 材料。

**运行中 DSH 的实机验收（Windows、DSH 0.3.0-rc.1，用户样例 `第5-7章考前复习.html`）：**

- 1.33.0 经插件管理器禁用再启用两次均返回 `changed:true, application:applied, warnings:[]`；重新打开研读后诊断面板显示版本 **1.33.0**，HTML 统计仍为 23 节 / 1257 文本块 / 94 目录条目，原文档顶部导航、公式、表格与折叠脚本正常显示。
- 点击顶栏“沉浸阅读”后，CUA 看到的 DSH 窗口 bounds 从 3072×1824 变为 3072×1920（多出任务栏所占高度），随后恢复为 3072×1824。用 DPI-aware 方式抓取的完整 3072×1920 桌面截图只含左侧 HTML 原貌与右侧问答内容、输入框，没有 DSH 顶栏、全局侧栏、Windows 标题栏/任务栏或插件常驻按钮；原 HTML 自带的顶部专题导航仍保留，属于“原貌”本身。可访问性树中“沉浸阅读”等顶栏按钮消失，而提问框仍在。
- 从问答栏已收起的状态进入时，沉浸画面自动出现右侧问答和输入框；按 Esc 退出后问答栏恢复为进入前的收起状态，顶栏、原貌工具条和 DSH 侧栏均恢复。再以正常方式从普通界面进入，布局与 Esc 退出也通过。
- 沉浸中不点击原貌、直接按 `F` 打开“搜索正文关键词”查找窗口；按 Esc 后先退出全屏并恢复普通界面，查找窗口保持打开；再按 Esc 才关闭查找，说明 Esc 的退出优先级和不误关浮层均实际生效。用 `Z` 在无选区时打开空摘录窗口（HTML 专用说明），再按 `Z` 关闭；`Ctrl+A` 选中 HTML 文字后按 `Z` 仍只显示“HTML 原貌暂不支持书签、高亮批注或框选摘录…”提示，没有打开空窗口；退出沉浸后普通模式下的 `Z` 打开、`Z` 关闭和 Esc 关闭也正常。

**运行中 DSH 的 PDF 补充验收（本地 2 页 `resume-probe.pdf`）：**

- 普通模式下无选区 `Z` 打开 PDF 版空摘录说明，再 `Z` 关闭；进入沉浸后隐藏 PDF 原貌工具条（缩放、页码、模式、校准书页等），只留页图与问答。直接按 `D` 从第 1 页翻到第 2 页，键盘焦点确已回到 PDF。
- 在沉浸中的第 2 页按住 Ctrl 拖出区域，仍出现“翻译 / 摘录 / 高亮 / 批注 / 追问 / 解释”选区工具栏；按 `Z` 后显示“已保存到摘录”并打开“框选摘录 · 1 条”，说明截图裁剪与摘录保存路径在沉浸模式下未变。随后无选区再按 `Z` 关闭已有条目窗口、再按 `Z` 打开；按 Esc 先退出全屏并保留摘录窗口，普通界面下第二次 Esc 关闭窗口。
- 测试结束后重新打开用户 HTML 样例并恢复普通布局、问答栏保持可见，未改变任何书签/批注记录；本次生成的 PDF 摘录为会话内临时数据，切换文档后已清空。

**验收边界：**未用真实模型发起沉浸中的问答或翻译，`C`/`T`/`X` 等模型相关快捷键只在自动策略与原路径复用层面覆盖；未实机用浏览器菜单或系统级按键退出全屏（代码以 `fullscreenchange` 同步）、未实机触发全屏请求失败的提示；窄屏 `<1080px` 并排 CSS 仅由规则解析回归覆盖。未做移动端、macOS/Linux 或跨浏览器验证。改动仍未提交 Git 或发布 npm。

## 1.32.0：在 HTML 原貌中使用研读快捷键

1.31.0 的 HTML 原貌把键盘焦点留在沙箱 iframe 内，父页面的研读快捷键收不到 `keydown`，因此 `F` / `O` / `Q` 等没有反应。本次在原有隔离桥接上补充可信键盘事件转发，沿用父页面同一套 `keyboardCommand`、焦点管理和提示，不另写一份快捷键动作；PDF 的键盘路径未改。

- **转发路径**：iframe 内的桥接脚本在冒泡阶段检查真实、可用的按键，确认原页面没有 `preventDefault` 后，先阻止浏览器默认动作，再带能力值发送 `shortcut`。父页面校验来源 iframe 和能力值，在 iframe 元素上派发合成 `keydown`，让事件走原有 React 键盘处理；转发 `keyup` 释放“长按激活键后切换输入焦点”的保护。输入框、文本域、选择控件、`contenteditable`、Shift 选字、中文输入法组词和页面已处理的按键不被拦截。
- **能力值与边界**：桥接脚本为每次文档加载生成随机能力值，并在 `ready` / 位置 / 选区 / 快捷键消息中携带；`HtmlOriginalView` 记录最新 `ready` 的能力值，此后拒绝不匹配的消息，iframe 重载后会采用新值。桥接只转发 `isTrusted === true` 的事件，原 HTML 脚本派发的合成 `KeyboardEvent` 不会触发研读命令；但内联脚本与注入桥同处一个 realm，仍可直接发送符合协议的 `postMessage`。能力值只是实例匹配，不是对恶意脚本的权限边界；现有 CSP/sandbox 仍隔离 DSH 源与网络，且只应打开可信来源的 HTML。
- **快捷键范围**：HTML iframe 聚焦时可用 `F` 或 `Ctrl`/`⌘`+`F` 搜索、`O` 目录、`Q` 聚焦提问、`X` 新对话、`C` 解释选区、`T` 翻译选区、`E`/`R`/`Z` 的 HTML 不支持提示与 `Esc` 退出。`W`/`S`/`↑`/`↓` 改由桥接脚本在 iframe 内用 `requestAnimationFrame` 做 900 px/s 的平滑滚动，点按先移动 18 px，松键/失焦/指针/滚轮停止；`PageUp`/`PageDown` 仍由浏览器原生处理。翻页 `A`/`D` 与左右方向键、`G` 跳页、缩放和历史仍仅适用于 PDF，不会触发浏览器返回。
- **测试与文档**：`scripts/test-html.mjs` 新增快捷键策略矩阵（修饰键、输入框、已处理/合成/组词事件）、在最小浏览器全局中实际执行桥接脚本以核对能力握手、可信 `F`、`Ctrl+F`、`W` 按住滚动/松开停止；README、CHANGELOG 同步说明 HTML 与 PDF 的快捷键差异；版本升至 `1.32.0`。

**自动回归：**`node scripts/test-html.mjs`、`npm run check`、`node --check client.js`、`node --check lib/html-preview.js`、`node --check scripts/test-html.mjs` 均通过；全量 `npm test` 通过（`fail 0`）；`npm pack --dry-run --json` 为 `study-reader@1.32.0`、29 个文件、size 296775、unpackedSize 1091589，发布包含 `lib/html-preview.js` 且不含测试脚本或 `.local`。

**运行中 DSH 的实机验收（Windows、DSH 0.3.0-rc.1、用户样例 `第5-7章考前复习.html`）：**

- 禁用再启用 `include:study-reader` 均返回 `changed:true, application:applied, warnings:[]`；重开“研读”后诊断显示插件版本 **1.32.0**，文档仍为 23 节 / 1257 文本块 / 94 目录条目，滚动位置恢复。
- 鼠标点击 iframe 正文后按 `F`，父页面“查找”窗口打开并聚焦输入框；输入“截止频率”回车显示 **6 处**，自动定位并滚动到“第 3 节 · 单模区间由第二低的截止频率决定”，页面内定位状态文案为 HTML 提示。`Esc` 关闭查找后无需重新点击，`O` 立即打开“目录 · 共 23 章”；再按 `Esc` 关闭。
- `Q` 把焦点移到右侧“就当前内容提问…”输入框，未发送请求；按 `Ctrl+F` 同样打开研读查找窗口而非浏览器查找，`Esc` 可关闭。
- 在 iframe 中 `Ctrl+A` 后浮动工具栏显示“翻译 / 追问 / 解释”和 8000 字截断提示；按 `E` 弹出“HTML 原貌暂不支持书签、高亮批注或框选摘录；仍可复制、翻译或引用文字提问。”，没有调用 PDF 批注保存。
- 在 iframe 中按住 `W` 约 0.65 秒，侧栏当前位置由“第 3 节”滚到“第 2 节 · 平行板…”，页面平滑上移；随后按住 `S` 约 0.65 秒回到“第 3 节 · 单模区间由第二低的截止频率决定”。证明 `W`/`S` 的按住连续滚动和松键停止在实际浏览器内生效。

**验收边界：**本轮没有用真实模型触发 `C`/`T` 的翻译或解释请求，没有按 `X`（会改动当前对话历史）；它们与已验证的 `Q`/`E` 共用同一个桥接策略、父页面键盘分发和既有动作路径，并由自动回归覆盖策略。未重新做跨平台或移动端验证；改动仍未提交到 Git 或发布到 npm。

## 1.31.0：在研读中打开自包含 HTML

`.html` / `.htm` 现在与 PDF、Word、PowerPoint 一起出现在文件选择器的可阅读文档中。打开后，研读主区域显示原 HTML 的样式、字体、SVG 和数学排版；独立于 PDF 的正文提取继续为目录、查找、`@` 引用、引用依据和问答提示提供文本块。没有 Office 转换或 PDFium 的 HTML 不需要额外服务。

- **正文提取**：`lib/extract.js` 使用 `parse5` 规范解析 HTML，跳过 `nav`、脚本、样式、表单控件及隐藏的 MathML 重复副本，提取标题（1–3 级目录）、段落、列表、引用、代码块、表格和图片替代文本；折叠在 `<details>` 里的正文仍进入上下文。首个标题前的页眉等短内容并入第一节，避免产生空白章节。含外部 `<script src>`、样式表或 `<img src="…">` 时返回提示，明确这些资源被拦截。
- **数学公式**：对样例导出的纯 HTML KaTeX（无 MathML）按布局读取堆叠层，恢复 `\frac`、`\sqrt`、上下标、组合重音等为可读线性文本，例如 `f_{mnp}=(v)/(2)√((m/a)^{2}+(n/b)^{2}+(p/d)^{2})`，`Q=(ω_{0}W)/(P_{loss})`；存在 MathML/TeX 注释时使用原 TeX。提取文本是给模型和搜索的语义近似，不参与原貌显示；原貌仍使用浏览器渲染原 HTML 的 KaTeX，二者互不覆盖。
- **原貌与安全隔离**：`/preview?id=…` 对 HTML 读取原始字节、解码为 UTF-8、给提取块对应的开始标签注入 `data-dsr-block-id`，再附加只读桥接脚本。响应设置 `sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'` 等 CSP；客户端 iframe 仅设置 `sandbox="allow-scripts"`，不含 `allow-same-origin`。脚本可在不透明源中运行并保留页面折叠、跳转等交互，但不能以 DSH 源读取父页面、profile 或同源 API；外链资源和网络请求被拦截。页面没有脚本时桥接仍可工作；HTML 元数据标题、内嵌字体和 SVG 在实测中正常显示。原 HTML 文件不写回，预览的注入仅在 HTTP 响应内存中发生。
- **选区与交互**：注入桥接脚本监听 `selectionchange`/`mouseup`，通过 `postMessage` 发送文字、截图所需的视口矩形和最近的源块号；父页面校验 `event.source` 为 iframe 后，将坐标加回 iframe 偏移再显示工具栏。找不到源块时按规范化文本选择最短匹配块作为回退。HTML 选区工具栏只显示翻译、追问和解释，隐藏高亮/批注；键盘 E/R/Z 给出明确的不支持提示，而非调用 PDF 专用接口。页面自身的内嵌脚本、折叠 `<details>`、导航下拉和打印按钮保持可用；导航、按钮等仍不进入问答上下文。
- **目录、查找与位置**：`HtmlOriginalView` 通过同一桥接收父页面发来的 `jump`/`scroll`/`restore` 消息，滚动到 `data-dsr-block-id` 对应元素并短暂描边；滚动时回报最靠近阅读线的块和纵向进度，研究侧栏的当前位置、进度条随之更新。目录使用提取的 H1/H2 标题；搜索结果点击后跳到对应块并提示“已定位到 HTML 原貌中的对应段落；页面内高亮暂不可用”，不伪造 PDF 页码或文字层。打开文档时读取并恢复该路径的阅读位置；Host 对 HTML 只接受 `pageNumber:1` 的纵向比例并持久化。`/page` 对 HTML 返回 415，不尝试用 PDFium 打开 HTML。
- **提示词与引用**：提取块带 `kind:'html'`、`canPreview:true`、标题、节标签、统计、目录和 `htmlAnchors`；`buildAskPrompt` 可把 HTML 标题、正文、公式文本与选中原文送入模型上下文；`/evidence` 对 `[Bn]` 返回 HTML 文本、`pdfPage:null`、`canPreview:false`，客户端以文字依据显示并提供“跳到原文”定位。引用 HTML 原文档不会声称有页面图片；`@` 引用的 HTML 也使用相同正文读取路径。
- **文件类型与文档**：Host 的处理扩展名、`/bootstrap.supported`、列表 `supported`、`@` 补全、最近文档、客户端设置、文件筛选、徽章和提示文案均已加入 `html`/`htm`；`parse5@8.0.0` 作为精确版本依赖进入锁文件。README、CHANGELOG、包描述和关键词同步更新，版本升至 `1.31.0`。

**自动回归：**`scripts/test-html.mjs` 新增并接入 `npm test`，覆盖：标题/段落/列表/引用/代码/表格/图片替代文本、折叠正文、跳过导航按钮脚本、外部资源提示、KaTeX HTML-only 的分数根号上下标语义、HTML+MathML 的 TeX 优先级、`htm` 扩展名、源块唯一锚点注入、含 `>` 的属性边界、恶意/重复锚点的拒绝、桥接脚本文本可编译、CSP sandbox/同源/连接/表单策略、选区回退、`buildAskPrompt` 的 HTML 公式与选区上下文，以及真实临时 HTTP 服务的 `/list`、`/bootstrap`、`/open`、`/preview`、`/page`、`/evidence`、`/reading-position` 全链路。全量 `npm test`、`npm run check`、`node --check` 与 `npm pack --dry-run` 结果见本轮最终验证。

**运行中 DSH 的实机验收（Windows 桌面、DSH 0.3.0-rc.1）：**

- 禁用再启用 `include:study-reader` 两次均返回 `changed:true, application:applied, warnings:[]`；插件为 active，工具恢复注册。
- 通过“打开文档”输入用户提供的 `第5-7章考前复习.html`（约 4.6 MB）完整路径，阅读器显示标题、HTML 徽章和“HTML 4.6 MB”。原 HTML 的内嵌字体、KaTeX 分式/根号/上下标、表格配色、顶部导航、SVG 图表按原样渲染；没有外部资源警告（该样例自包含）。折叠题解一开始收起，鼠标点击 `6.2 金属波导矩形谐振腔` 展开并显示公式，说明原页面脚本/原生折叠均工作。
- 最终重载后诊断面板显示插件版本 **1.31.0**、页数 **23**、文本块 **1257**、目录条目 **94**、最近问题“无”，页面渲染为“—”（非 PDF）；加载提示更新为“正在加载 HTML 原貌…”。再次进入“研读”时自动恢复到上次 HTML 的滚动位置，侧栏显示“第 3 节 · 核算 5.2 BJ-32 的内尺寸为 72.14 × 34.04 mm”，确认阅读位置经 Host 保存并恢复。
- 在 iframe 中点击后 Ctrl+A，浮动工具栏出现“翻译 / 追问 / 解释”，没有高亮/批注/摘录按钮，并提示选段超过 8000 字截断；证明沙箱选区和桥接可用。点击另一区域后取消选区，Ctrl+End 滚到题解和公式索引，侧栏当前位置随滚动更新。目录显示“共 23 章”，点击“矩形波导怎样选模式”后页面跳到对应 H1，带蓝色短暂描边；查找“截止频率”显示 6 条结果，点击其中一条跳到相应小节的段落并显示 HTML 定位状态提示。Host `/page` 对 HTML 返回 415 由自动回归验证；实机界面不显示 PDF 页码、缩放控件或批注工具。

**验收边界：**本轮实际验证了 HTML 的显示、样式/公式、脚本折叠、选区桥接、目录/搜索跳转、位置更新和候选打开流程；未使用真实模型发送 HTML 问答或翻译请求，因此不评价真实回答质量，仅由提示词/上下文回归和 Host 路由测试覆盖数据通路。未穷举任意外部 HTML 的脚本兼容性；CSP 有意禁止外链资源、`eval` 等能力，依赖这些的页面可能不完整。未测试 Bash/远程文件系统、移动端或跨平台；未把本轮改动发布到 npm 或 Git 远端。

## 1.30.0：提示词与上下文组装优化

将原先随页码、选区和资料动态拼接的学习/重读/翻译提示重构为固定系统指令加结构化资料。`lib/prompts.js` 统一提供陪读助教、来源引用规则、模式规则、工具使用提示和翻译规则；提示文本读取实际请求的模式、是否有 @ 辅助资料及是否开启自适应补读，不再在系统提示中写入当前页码。文档、目录、历史、引用原文、图片映射和辅助资料全部封入 `<reading_materials>`，本轮问题作为最后一段；材料中的指令、伪造角色和标记只作待分析内容。陪读要求先直接回答眼前问题，按概念或推导展开；推导沿用原符号并补足关键中间步骤，明确区分原文结论和推断。翻译只输出选区译文，目标语言和源材料分离；只有截图时只翻译截图中可辨认文字。

- **按模式与问题组装证据**：学习模式过滤当前位置之后的目录标题、重读回答和越界历史；后文预览只用于首行 `[[AHEAD:Bn]]` 的延伸阅读位置提示，不把预览当成已经读过的正文证据。重读模式仍可联系全文。长选区保留精确原文、相邻前提和相关远处证据；短追问会结合上一轮主题和当前选区重新检索原文，不引用助手回答充当证据。
- **图片、引用和翻译边界**：图片列表逐项映射到实际选区与页码，缺失截图写明不可见，纯截图请求不附加空的选中文字段落；无正文的首页不伪造指向后页的 B0。@ 引用文档资料卡只使用有依据的正文片段，不发送私有路径或仅由目录生成的命中；工具说明与实际可用来源一致。源 PDF 丢弃空页后，目录、搜索、正文和图片仍使用相同的物理页与块号。

**自动回归：**`scripts/test-context.mjs` 新增 7 项提示词回归，覆盖固定指令与资料分离、学习模式边界、短追问重定位、长选区/相邻前提/远证据、选区截图编号与缺失提示、文本与纯截图翻译、无正文首页的映射；`scripts/test-references.mjs`、`scripts/test-partial-images.mjs`、`scripts/smoke-host.mjs` 等补充对应断言。全量 `npm test`、`npm run check` 与 `npm pack --dry-run` 的结果见本轮发布记录。运行中的 DSH Host 在本轮代码保存后重新启动，已加载最新提示词模块；Plugin 为 active，Client `main` 槽位 `study-reader` 也 active。

**验收边界：**自动回归验证了提示文本、上下文选择、附件映射和接线，未用真实模型对同一问题逐条比较新旧回答质量；当前环境没有实时浏览器控制，未在运行页面逐项目视核对系统提示展示。学习模式仍允许有界的后文预览用于推荐下一处阅读位置，不代表只发送了选区文字。

## 1.29.0：摘录图片高清化与自适应边框

“Z 暂存图片”（框选摘录）保持原有的保存、跳回、单条删除、清空、点击缩略图跳转和卡片拖动功能，本次只调整缩略图清晰度与卡片/列表的可见尺寸。

- **更高清的裁剪**：`ClipThumb` 不再对所有摘录固定请求 900px 页宽、再统一缩到 480px 画布，而是按 `clip.crop.width` 反算所需源页宽度：目标裁剪宽度 1280px，请求值限制在 1200–3000px；Host 原有的 `/page` 路由仍负责 PDFium 渲染，没有新增路由。Canvas 使用裁剪后的原生像素（上限 1600px），并启用平滑绘制。整页选区现在通常是 1280px 源图/1280px 画布；中等选区维持约 1280px 的裁剪像素；小选区受 Host 3000px 上限约束，仍比旧版最多多保留约 3 倍线性源像素。
- **按需加载**：每张缩略图在 `.dsr-clip-list` 内通过 `IntersectionObserver` 观察，进入可见区域前后约 140px 时才请求和绘制；没有靠近可见区域的图片不会发起请求。浏览器不支持该 API 时直接加载，不影响功能。这样打开包含多条旧摘录的面板时，不会一次性解码所有高清页图。
- **只有 1–2 张时**：卡片不再固定 340×420。基础内容宽度按可见图片宽高比计算为 210–360px（空列表 300px，超过两张另计细滚动条槽），高度在实际 CSS 排版后测量。基础展示高度上限为单张 320px、两张及以上每张 220px；窗口高度不足时，`clipPanelFrame` 在 32px 可读下限到基础上限之间二分搜索能装进 `window.innerHeight - 16px` 的最大高度上限，再应用同一结果计算宽度与卡片高度。无头实测 600px 高窗口的两张方形从 589px/220px 缩到 583px/217px，200px 高窗口的单张竖图缩到 184px/83px，全部内容仍在卡片边框内完整显示。窗口矮到连 32px 缩略图都放不下时（无头用 150px 高、两张方形复现），不会把图压成 1px，而是保留正常尺寸由 `clampCardRect` 限高后让列表内部滚动。
- **紧贴的宽度**：单张按自身宽高比取理想宽度；两张取两张理想宽度中较小的一个，使较宽的一张继续缩小，两张在相近比例或大比例差（如 2:1 与 0.8:1）时都能填满同一内容宽度，避免窄图两侧留出大块空白。极窄高图仍受 210px 标题栏最小宽度限制，两侧可能有剩余。已加载图片不再受旧的 `min-height:32px` 拉伸，`min-height` 只作用于加载态：30:1 的极宽单行摘录在无头实测显示为约 325.58×10.94px，而不是被拉高到 32px。
- **超过 2 张时**：列表按保存顺序倒序展示（顶部为最近保存）。卡片宽度只由顶部前两张宽高比决定，只展示并测量前两行确定高度，第 3 张起位于滚动区；第三行的顶部紧贴列表底边、不会露出半截。滚动条线宽额外计入边框外侧，前两张的图片内容宽度与只有两张时相同。再添加第 3、4 张不会扩大前两张或卡片高度（高度仅有不超过 1px 的亚像素取整差异）。短窗口下同样降低高度上限，先保证前两张完整可见（无头 360px 高窗口的三张方案为 220×344px，前两张完整，第三张可滚动）。
- **重新贴合时机**：打开面板、保存/删除/清空摘录、可见前两张图片加载完成或失败、窗口缩放都会重新测量；卡片仍可拖动，用户手动拖右/底/右下角调整的尺寸保留到下一次自动调整前，位置仍通过原有 `card.clips` localStorage 持久化。卡片另把“是否贴右”保存为 `card.clips.anchorRight`：初始或旧版布局按几何推断并落盘；默认状态在窗口放大/缩小时始终距右边缘 22px，用户拖到离右边 40px 以外后写入左对齐，之后保持左边缘。窗口尺寸变化时自定义 hook 先 clamp，自动框 effect 再按同一锚点重算，不会因为窗口变大而误判为“已离开右边”。拖动或手动缩放的指针按下期间 hook 暴露 `draggingRef`，自动框 effect 会跳过布局修正并记录 `fitPendingRef`，避免图片加载完成把正在拖动的卡片瞬移回右缘；只有确实跳过过贴合时，`onUserChange` 才在松手后补一次，普通移动或零位移点击不会清掉手动尺寸，手动缩放结束则清除待办贴合并保留用户尺寸。
- **样式与无障碍**：头部标题可收缩并用省略号，图标按钮和计数不收缩；摘录卡片继续保留原按钮、标题属性、`aria-label`、键盘焦点和跳转行为。

**自动回归：**新增 `scripts/test-clips.mjs`（6 项，已接入 `npm test`）：前两张宽高比到卡片宽度的换算（空列表、单张、两张、取较小理想宽度、更多图片不影响宽度、视口边界、非法比例回退、高度上限覆盖）、裁剪感知渲染宽度（整页/半页/小选区/缺省值）、高分辨率 Canvas 与懒加载及回调静态接线、`ClipPanel` 自动测量/保存宽高比/保留原有操作/拖动中延迟贴合/锚点持久化的接线、关键 CSS 约束，以及无头 Chromium 对真实 CSS 和抽取出的 `clipPanelFit`/`clipPanelFrame` 的 14 组排版测量：空列表、单张横向、单张竖向、英文标题单张竖向、单张极宽、两张混合比例、两张宽高比差异较大、两张方形、600px 高窗口两张方形、200px 高窗口单张竖向、150px 高窗口两张方形、三张、360px 高窗口三张和四张。断言完整展示、紧贴内容高度、最小宽度下中英文标题不溢出、极宽图不拉伸、短窗口降低高度上限、超矮窗口回退到滚动而不塌成 1px、第三张开始滚动、后续图片不改变边框与前两张尺寸。全量 `npm test` 与 `npm run check` 在本轮最终代码上通过，版本 `1.29.0`。运行中的插件管理器已对 `include:study-reader` 执行禁用再启用（两次均 `changed: true`、`application: applied`），`cordis_inspect` 显示 Client `main` 槽位仍由 `study-reader` 占用且 `active: true`。

**验收边界：**本环境没有可用的实时浏览器控制/截图交互，未在运行中的 DSH 页面打开真实 PDF/Office 摘录并目视确认裁剪像素清晰度、暗色主题、不同系统滚动条宽度、触摸滚动，或真实执行拖拽/手动缩放。无头 Chromium 测试使用真实 CSS 与提取出的测量函数，但缩略图是合成的 canvas 尺寸而非实际 PDF 渲染像素；React 挂载/更新生命周期由代码接线测试覆盖，未做运行页面交互回放。查询值与 canvas 尺寸已由纯函数/静态接线测试覆盖，尚未对真实页面截图做清晰度对比。

## 1.28.0：文件选择器按修改时间排序，研读界面显示对话动态

文件选择器的目录列表现在默认把文件夹排在前面，其余条目按修改时间从新到旧排列；时间相同或无法取得时间时按名称自然顺序排列。排序由 Host 的 `/list` 在截断到前 800 项之前完成，因此大目录不会先按名称截掉较新的文件。

- **时间来源：**Host 为每个目录项补充 `modifiedAt`。本地可访问的显示路径用 Node 的 `stat` 读取 mtime，并限制并发数为 24，避免一次性启动大量文件系统请求；无法由 Host 直接读取时间的路径（例如仅通过抽象 FsTarget 暴露的远程文件系统）不写入时间，保留名称顺序，列目录和打开文件不受影响。
- **比较规则：**文件夹先在；同类条目按 `modifiedAt` 降序；缺失时间排在有时间的条目之后；时间相同时用数字感知、忽略大小写的名称顺序作为稳定回退。
- **界面接线：**选择器继续显示 Host 返回的顺序，原有搜索、类型筛选、800 项提示、图标/列表视图和双击/Enter 打开行为不变。

**研读界面内的对话动态（同一版本补充）：**

- **入口与分组：**铃铛按钮位于研读顶栏右侧、问答按钮与诊断按钮之间。列表按“等待你处理 / 正在工作 / 未读结果”分组；归档会话、空白会话和子代理会话不列入，待处理交互优先归入等待组，其次才是运行中，最后才是未读。角标只显示未读结果数；工作开始、进行中或等待处理只改变列表内容，不产生角标、弹窗或音效。
- **预览：**鼠标悬停约 180ms 或键盘聚焦行时，通过 DSH 现有的 Session Remote 读取最近 20 条消息，只提取最近的用户/助手文字（最多 3 条、每条最多 200 字），不包含思考过程、工具事件、重试记录或流式内容；标题、状态和工作目录同时显示。读取失败只在预览中提示，不阻断列表。预览优先放在列表左侧，空间不足时换到右侧；窗口窄到两侧都放不下时不显示消息预览。预览显示时以稳定 id 关联到对应行（`aria-describedby`），预览本身可键盘聚焦滚动，异步写入的消息区域使用 `aria-live="polite"`，菜单内部滚动时重新计算预览的垂直位置。
- **打开与完成提示：**点击一行调用 DSH 的打开会话服务，只有打开成功后才清除该会话在本地的未读标记；打开失败会显示本地化提示并保留本地未读。某个会话的状态从运行中明确变为非运行（`running === false`）时，研读页在铃铛按钮附近弹出持续约 5 秒的“对话已结束”或“对话失败”提示，并播放一段 Web Audio 短音效，同时把它加入本地未读；工作开始、进行中、等待处理以及 `running` 未知时不触发提示或音效。“对话失败”只在 DSH 明确报告失败时使用，“对话已结束”只表示运行停止，不表示成功。同一轮结束多个对话时，按结束和失败分别汇总成“N 个对话已结束”和“N 个对话失败”的提示；已有提示消失前完成的其它轮次会追加到同一弹窗，每条消息独立计时约 5 秒，避免较早完成的提示被后一条覆盖；独立弹窗的高度按可用视口限制，内容过多时在弹窗内滚动。对话动态列表已经打开时，提示改在列表顶部内联显示，不覆盖列表头部。完成提示不再复用页面底部 toast。弹窗可用关闭按钮或 Escape 清除；如果关闭时焦点位于提示内，会把焦点还给铃铛；打开对话动态列表时也会清除已有提示。音频上下文在首次用户操作时预热，组件卸载时释放；AudioContext 不可用或浏览器拒绝自动播放时静默降级，不影响弹窗和未读状态。本地未读和完成提示只存在于研读组件挂载期间，离开研读页或刷新后清除，不写入 DSH 会话或本插件数据目录。
- **全部已读：**“对话动态”浮层头部提供“全部已读”按钮，只针对当前的“未读结果”分组，不处理“等待你处理”或“正在工作”。点击后对每个未读会话调用 DSH 现有的 `uiSession.sessionStatus.mark(id, false)`，并用 `Promise.allSettled` 汇总结果：成功的会话从本地最近完成集合中清除，失败的会话继续保留；全部成功显示“已标记 N 个未读结果”，部分成功显示已标记和未标记数量，全部失败显示无法标记提示。没有未读结果时按钮禁用；标记期间使用 `aria-disabled`/`aria-busy` 保留键盘焦点，不用原生 `disabled` 中断焦点；如果会话状态服务没有 `mark` 方法，按钮不渲染，不影响其他动态功能。若标记期间有新会话完成，成功提示只报告本次实际标记的数量，不会把新到达的未读误称为已读。
- **兼容、焦点与主题：**通过可选注入获取 `sessions`、`workspaces`、`uiWorkspace`、`remote`、`remote.session`、`uiSession` 和 `uiSession.sessionStatus`；缺少任一服务时只隐藏铃铛，阅读、查找和问答仍能加载，`engines.dsh` 不变。按钮暴露分组计数的 `aria-label`、`aria-haspopup`/`aria-expanded`/`aria-controls`；打开菜单时焦点进入菜单，Escape、关闭按钮、焦点移出菜单或点击外部都会关闭，Escape 和关闭按钮把焦点还给铃铛。浮层通过 portal 使用宿主主题 token，跟随明暗主题，并尊重减少动效设置。
- **不新增数据与请求：**只订阅现有会话列表、工作区列表和会话状态，复用现有打开会话入口和会话事件读取；不创建会话、不新增 Host HTTP 路由，也不发起模型请求。

**自动回归：**

- `scripts/test-file-browser.mjs` 增加到 10 项测试，新增文件夹优先、修改时间倒序、同时间数字名称排序和缺失时间回退的回归。
- `scripts/smoke-host.mjs` 新增 `/list` 集成回归：在临时目录实际创建带不同 mtime 的文件和文件夹，经路由请求验证返回顺序和 `modifiedAt` 字段。
- `scripts/test-activity.mjs` 增加 12 项测试：分组与过滤、行状态文案、运行结束检测（含工作开始和 `running` 未知时不提示）、多条完成提示汇总、按钮旁弹窗定位与最大高度、Web Audio 音效预热/释放与静默降级、已读结果汇总、预览文字提取、`maxMessages: 20` 预算与只返回文字、可用性桥接通知、双语字典完整性，以及铃铛、完成弹窗（含列表内联与关闭）、预览关联、已读按钮和可选服务注入的静态接线。
- 全量 `npm test` 与 `npm run check` 在最新修改后再次通过，版本 1.28.0。运行中的插件管理器显示 bundle 版本 1.28.0；`include:study-reader` 禁用再启用（`changed: true`）的结果均为 `application: applied`。重新启用后，运行中的 Client 槽位 `main` 与 `sidebar.panellist` 仍显示 `study-reader` 注册且 active；独立插件 `dsh-conversation-activity` 已从 profile 移除并删除源码目录，`conversation.session.header.utilities` 也不再包含该插件的占用者。

**界面体验审查：**按项目约定用 `activity-ux-reviewer` 子代理对整合后的研读界面实现做了只读 UI/UX 审查（无浏览器控制，只读源码、测试与验收记录）。最初结论为无阻断、无高优先级问题；审查提出的多会话同时完成时提示互相覆盖、预览缺少读屏关联和键盘滚动、菜单滚动后预览位置不更新、打开会话失败时静默等问题已在本版修复。随后针对“全部已读”按钮的增量审查结论同样无阻断、无高优先级，并修复了标记期间原生 `disabled` 可能丢失键盘焦点、并发新未读导致“全部”文案不准确、未检查服务是否真的提供 `mark` 方法等问题。最新一次针对“完成提示改为按钮旁弹窗”的增量审查仍为无阻断、无高优先级；中优先级的“列表已打开时提示覆盖菜单头部”和“按固定高度估算导致累积提示溢出”已修复：列表打开时提示改在列表顶部内联显示，独立弹窗改为按可用视口限制最大高度并在内部滚动；低优先级的 `running` 未知被误判为完成、Escape 关闭与焦点恢复、Web Audio 预热和 AudioContext 释放也已处理。标记请求未额外增加超时，仍依赖 DSH Remote 自身的结算；成功和失败提示使用默认 2.4 秒时长。保留的已声明边界包括：窗口放不下侧边预览时只显示行不显示消息预览；`completionFailed` 若晚于运行停止到达，列表会按最新状态更新，但已显示的“对话已结束”提示不会事后改写；DSH 的会话状态只提供运行布尔值，用户主动停止或中断也会按运行停止显示“对话已结束”，没有单独的取消原因提示；独立提示不因点击外部而关闭，只通过关闭按钮、Escape、约 5 秒计时或打开列表清除；浏览器自动播放策略仍可能使实际音效静音；本地未读仍按“研读页挂载期间”的生命周期管理。极窄窗口顶栏可能拥挤、状态表尚未就绪时的空态、失败标记晚到这三类低优先级问题未另行处理。

**验收边界：**本环境没有浏览器控制/截图工具，未在运行中的文件选择器里目视确认排序结果和修改时间字段的显示效果；排序由比较器测试和带真实文件时间戳的 Host `/list` 集成测试覆盖。Host 路由需要鉴权，未从本机命令行用带认证的请求读取真实 profile 的 `/list` 响应；远程文件系统、非本地路径和跨平台时间戳精度没有实机验证。关闭文件选择器、类型筛选、搜索和原来 9 项行为均由既有回归继续覆盖。

对话动态的铃铛是研读顶栏内部组件，不是独立 slot，因此槽位检查只能确认插件包已重新注册且 active，不能证明当前页面已渲染铃铛。本环境同样未在运行中的 DSH 页面里实际悬停/聚焦对话、观察按钮旁完成弹窗及其 5 秒自动消失、列表已打开时的内联提示、试听音效、点击打开会话、按下“全部已读”，或在真实多会话运行中确认完成状态转换；这些由源码、静态接线测试和状态逻辑及 Web Audio 假对象单测覆盖。没有真实浏览器控制，无法验证窄窗口预览换边、弹窗的最终尺寸、位置和内部滚动、暗色 token、焦点循环、Escape 关闭与焦点恢复、减少动效，以及浏览器自动播放策略下首次手势预热和实际音效；也没有带认证请求或浏览器访问来直接观察可选的 Session 服务注入是否在运行页面触发。若刷新后研读顶栏没有铃铛，应先确认当前 Profile 的会话服务可用并重启 DSH；阅读、查找和问答不依赖铃铛。

## 1.27.0：文件管理器式文档选择器

“打开文档”原来是路径输入、工作目录/主目录快捷链接和一列文件。本次重做为更接近桌面文件管理器的选择器，仍由 Host 的 `/list` 读取目录、原有 `/open` 打开文档，不复制或上传文档。

- **目录浏览**：左侧快速访问列出主目录、Host 确认存在的桌面/下载/文档目录、工作区（最多 5 个）和最近打开；Host 的 `/bootstrap` 新增 `places`，按主目录和 OneDrive 根目录下的英文/中文名称依次探测，缺失或无法读取的目录跳过，不影响启动。
- **工具栏与主区域**：顶部提供后退、前进、上一级、可点击的面包屑路径、筛选已列出的项目、图标/列表视图切换和刷新；铅笔按钮或 Ctrl/⌘+L 可把地址栏切为路径输入，≤760px 时用“位置”按钮展开侧栏。成功导航才记录后退/前进历史；加载时导航按钮禁用。主区域可切图标网格或列表（名称/类型/大小）；文件夹单击进入；文档单击选中并填入文件名框，双击、Enter 或“打开”打开。视图选择写入浏览器 localStorage。
- **筛选与路径输入**：文件类型可选可阅读文档、所有文件、PDF、Word、PowerPoint，默认仅显示可阅读文档和文件夹；不支持的格式只在“所有文件”中出现并禁用，列表类型列/网格副标题会显示“暂不支持”。搜索对当前已列出项目的文件名做忽略大小写的子串筛选；默认筛选下只有不支持格式时，空态会说明原因并提供“显示所有文件”按钮。路径输入先请求 `/list` 判断目录，只有 Host 明确返回不是目录（或未找到且输入带扩展名）才交给 `/open`，因此带点的目录名不会被误判为文件；`~` 展开为主目录，相对名称按当前目录解析，带外层引号的 Windows“复制文件地址”路径会先去掉引号。初始目录按上次目录、优先目录、默认目录和主目录去重回退；被用户新导航取代的请求不会触发回退。
- **底部和状态反馈**：底部显示文件名/完整路径输入、文件类型下拉、支持格式提示、取消和打开；空文件夹、筛选无结果、800 项截断、加载中、正在打开和错误均有独立反馈。加载或正在打开时条目不可操作；目录刷新移除焦点时恢复到弹窗内，清空搜索后回到搜索框，退出地址编辑后回到编辑按钮。用户已经关闭选择器时，正在进行的打开若失败改为页面提示，不再重新弹出选择器。客户端遇到 HTTP 错误时保留 `error.code`，用于区分“目标不是文件夹”。新增代码没有导入 DSH 客户端包，新增样式规则只使用主题 token。

**自动回归：**

- `scripts/test-file-browser.mjs` 的 9 项测试通过：文件夹在各类型筛选下保留、可阅读文档以 Host 的 `supported` 为准、PDF/Word/PowerPoint 分组、搜索大小写与空白处理、异常输入不抛错、带引号/相对/`~` 路径解析、初始目录回退顺序与去重、历史前进项裁剪与边界、弹窗布局与数据接线。
- `scripts/smoke-host.mjs` 的 `/bootstrap` 新断言通过：桌面快捷入口存在时返回，缺失和不可读目录被跳过。
- `scripts/test-new-chat.mjs` 新增回归通过：打开失败时，选择器仍处于打开状态才把错误放回弹窗并重新打开；用户已关闭选择器时只显示 toast。
- 全量 `npm test`（含原有布局检查）与 `npm run check` 通过，版本 1.27.0。

**界面体验审查：**按项目约定用子代理做了一次只读 UI/UX 审查（无浏览器控制，只能基于源码与测试）。结论是没有阻断或高优先级问题；提出并在本版处理了：清空搜索/退出地址编辑后的焦点丢失、默认筛选空态的误导与“显示所有文件”入口、筛选/800 项截断的范围说明、≤760px 侧栏直接消失、打开中关闭选择器后失败会重新弹窗、不支持格式缺少可见说明、初始目录回退与被新导航取代的请求、粘贴 Windows 带引号路径。审查快照早于最后的焦点与路径修复；这些修复未在真实界面复验。

**验收边界：**本环境没有浏览器控制/截图工具，未在运行中的 DSH 页面里目视确认新布局、明暗主题、窄窗口、滚动、焦点和点击/双击手感，也没有在真实窗口里重新打开文档；上述 UI/UX 审查也不能替代真实界面验收。运行中的 Client `sidebar.panellist` 仍显示 `study-reader` 注册且 active，但未确认当前页面已加载本次修改后的 `client.js`（未刷新或重启页面）。`places` 的 Host 逻辑由伪文件系统回归验证，未另行通过带认证的 HTTP 请求核对真实环境。macOS/Linux、OneDrive 重定向和本地化目录名组合只做了代码层探测，未实机验证。阅读、问答、Office 转换、批注、阅读位置、`/open` 的校验和数据目录均未改动。

## 1.26.0：兼容 DSH 0.3.0-rc.1

DSH 升级到 0.3.0-rc.1（Inspect 的 Host `Runtime.getVersion` 返回 `0.3.0-rc.1`）后，插件管理器以 `incompatible-version` 拒绝整个 `study-reader` bundle：`engines.dsh` 只列了 `0.2.2-rc.1 || 0.2.2-rc.3 || 0.2.2-rc.5`，被拒绝时 bundle 的 rows 为空，左侧入口消失。

**判定：**属于声明过期，不是接口变更。逐个核对了从 0.2.2-rc.5 到 0.3.0-rc.1 的升级指南目录（v0.2.2-rc.5、v0.2.3-alpha.1、v0.2.3-alpha.2、v0.2.3-alpha.3、v0.2.3-alpha.4、v0.3.0-alpha.1），没有一条改动本插件实际调用的表面：

| 指南条目 | 对本插件的影响 |
| --- | --- |
| `theme` 标准 prop（v0.2.3-alpha.2） | Slot 组件新增 `useTheme`，本插件一直经 `ctx.theme.getTheme()` 与 `theme/change` 读取主题，未注入私有 hooks，无需改。 |
| 客户端 React 19（v0.2.3-alpha.2） | `client.js` 只用 `createElement` 与 hooks；`ReactDOM.render`、`findDOMNode`、字符串 ref、`defaultProps`、`propTypes` 均未使用。 |
| ui-slots / ui-primitives / ui-dockkit 改为动态插件（v0.2.3-alpha.2） | 本插件不 import 这些包，只经 `ctx.slots` 服务注册面板。 |
| Factory / hoc / list 槽位的 DOM 根元素（v0.2.3-alpha.2） | 插件的 CSS 与 DOM 查询只匹配自有的 `.dsr-*` 元素，没有 `[data-slot-factory]` 或跨槽位直接子选择器。 |
| 工具执行器改为根注册表（v0.2.3-alpha.2） | `ctx.tools.register(tool)` 仍按作用域送达根注册表，`study_annotations` 的注册方式不变。 |
| `dsh-tool-office` → `dsh-tool-document`（v0.2.3-alpha.2） | 只改模型工具名；本插件调用的是 `officeKit` 服务，服务名与 `convert()` 未变。 |
| 工具执行环境改名为执行主机（v0.2.3-alpha.4） | 改名的 `environment*` 包与服务本插件未使用；`workingDirectory`、`workspaceRegistry` 未变。 |
| models Remote（v0.2.3-alpha.3） | 插件的模型目录来自自己的 Host 路由 `/api/dsh-study/models`（`llm.listProviders`/`listModels`），不读客户端 Remote。 |
| 会话投影、Session data、subagent、Forge、CUA、PTC、pi-ai 目录、SQLite 存储、语音、`client-ui-rewind` 移除等 | 插件不涉及这些表面，跳过。 |

**运行中的契约核对：**用 Inspect 读取 Host 服务目录，确认 `fs`、`llm`、`officeKit`、`attachments`、`agentDefaultModel`、`workingDirectory`、`workspaceRegistry`、`webServer`、`tools`、`deepseekAccount` 仍在，方法签名与插件用法一致（`llm.stream(options)`、`officeKit.convert(request, signal)`、`attachments.saveImage(input)`、`fs.readBytes(target, signal, maxBytes)`）；Client 服务目录确认 `slots`、`locale`、`theme`、`layout` 仍提供 `register`/`inject`、`getLocale`/`subscribe`、`getTheme`、`selectPanel`，客户端事件表确认 `theme/change(snapshot)` 仍在且签名不变。

**实测：**

- 清单：只改 `engines.dsh` 后重新启用该 bundle，`plugin_manager` 返回 `application: applied`；`list_bundles` 中 `study-reader` 的 `error` 消失，并列出 `study-reader` 行。
- Host：`study_annotations` 工具重新出现在工具表，并从对话里实际调用：对 `.local/` 下的探针 PDF 执行 `list` 返回 `{"annotations": []}`；对非文档路径返回插件自己的“目标不是支持的文档文件”校验错误，说明参数校验、路径授权与执行链路完整。
- Client：运行中的页面里 `sidebar.panellist` 与 `main` 两个槽位都有 `study-reader` 的注册且 `active: true`，说明客户端 bundle 在 React 19 下真的执行了 `apply()` 并完成注册。
- HTTP：未带桌面会话凭据请求 `GET /api/dsh-study/bootstrap` 返回 401，与升级前一致，说明路由仍挂在 `webServer` 上并仍受 DSH 认证保护。
- 全量 `npm test` 与 `npm run check` 通过（版本 1.26.0）。

**验收边界：**本次没有改运行代码，只改清单与文档，因此没有在真实窗口里逐项点开研读面板重做交互验收（模型问答、Office 转换、框选截图、阅读位置等路径与 1.25.0 相同）；保留的 0.2.2-rc.1/rc.3/rc.5 声明按上一版已验证的结论保留，本次未回归，若要收紧可只声明 `^0.3.0-rc.1`。客户端验证到“注册成功且活跃”为止，没有在页面里观察面板内部渲染与滚动。

## 1.25.0：预览区居中

单页阅读时，PDF 页面原本固定在预览区顶部，横版幻灯片、适合整页或小倍率下会在下方留下一大片空白，看起来“页面中心”和“预览中心”没有对齐：

- **居中规则**：页面比预览区矮时上下、左右都居中；页面比预览区高时仍从顶部开始，不裁掉上边缘；页面比预览区宽（放大到超出宽度）时不做横向挪动，保留用户当前的水平滚动位置。
- **随布局重新居中**：居中由 `.dsr-pdf-stage` 的 flex 对齐完成（`min-height:100%` + `justify-content:safe center` + `align-items:safe center`），不缓存任何按旧尺寸算出的偏移。打开/关闭聊天栏、拖动分界线、窗口缩放、切换倍率后，页面按新的预览区重新居中。连续页的整摞页面比预览区矮时整体居中（`.dsr-pdf-flow` 增加 `justify-content:center`）。
- **像素级对齐**：滚动容器上下内边距改为对称（`20px 16px`），连续页的底部留白改由 `.dsr-pdf-flow` 的 `26px` 内边距承担，居中时不再有 7px 的垂直偏差。

自动回归（`scripts/layout-check.mjs`，无头 Chromium 真实排版，已接入 `npm test`）：

| 布局 | 阅读列宽 | 页面 | dx | dy |
| --- | --- | --- | --- | --- |
| 横版，适合页宽，聊天栏关闭 | 1159 | 1104×621 | 0 | 0 |
| 横版，适合页宽，聊天栏打开 | 777 | 720×405 | 0 | 0 |
| 竖版，适合页宽，聊天栏关闭 | 1159 | 1104×1561 | 0（超高，顶部对齐） | — |
| 竖版，适合页宽，聊天栏打开 | 777 | 720×1018 | 0（超高，顶部对齐） | — |
| 竖版，适合整页 | 1159 | 537×760 | 0 | 0 |
| 横版，适合整页，聊天栏打开 | 777 | 720×405 | 0 | 0 |
| 连续页，单页短文档 | 1159 | 1104×621 | 0 | 0 |

dx/dy 是页面中心相对预览区中心的像素偏差；把 `align-items` 改回 `flex-start` 后该检查立即失败（横版偏差 69.5px），说明它确实在验证居中而不是复述实现。全量 `npm test` 与 `npm run check` 通过（版本 1.25.0）。

**验收边界：**只验证了布局几何，没有在真实 DSH 窗口里目视确认观感；未覆盖横向超宽页面（放大到超过预览宽度）的“居中”诉求——这种页面按设计保留用户的水平滚动位置，裁剪区域可见。若需要放大后也强制横向居中，需另行讨论是否放弃阅读位置。

## 1.24.0：双击分界线恢复聊天栏默认宽度

预览（原文页）与聊天栏之间的分界线原本只能拖动改宽度，现在双击即可回到默认宽度：

- **双击判定**：分界线上的两次按下若间隔小于 360ms、且第一次没有拖动（横向位移 ≤ 3px），第二次按下即视为双击，直接把宽度恢复为默认值；真正拖动过的按下不会被误判，慢速双击或拖动后紧接着再按仍按正常拖动处理。
- **默认宽度**：恢复为 382px，并受当前窗口的最大宽度限制约束（窗口过窄时按可用宽度收紧）；恢复后的宽度与其他拖动结果一样写入 localStorage。
- **可达性**：悬停提示与无障碍标签改为“拖动调整聊天栏宽度，双击恢复默认”；分界线仍可用 Tab 聚焦、方向键调整宽度。

自动回归覆盖：

- 双击判定：首次按下为拖动；120ms 内的第二次按下（未拖动）为恢复；中键/右键忽略；间隔达到 360ms 或之间发生过拖动时仍为拖动；时钟倒退不误判。
- 接线：分界线的 `onPointerDown` 使用能识别双击的处理器，拖动分支会记录“已拖动”标记；`resetSide` 使用默认宽度并写回 localStorage；中英文提示都写明双击恢复。
- 全量 `npm test` 与 `npm run check` 通过（版本 1.24.0）。

**验收边界：**本次为纯客户端交互改动，只做了源码级与逻辑级回归，尚未在真实浏览器中目视验收双击手感（尤其触控板双击与触摸屏双击）、窄窗口下的回退宽度，以及恢复后再次拖动的连续性。触屏上双击等价于两次快速轻点；若系统把双击识别为缩放，以浏览器默认行为为准。

## 1.23.0：引用依据改为页面高亮

点击回答中的引用角标后，引用依据不再排印文字版原文，而是打开来源页图片并在页面上框出被引用的行：

- **页面高亮**：PDF 提取为每个文字块记录页面相对矩形（`rects`，0–1 比例）；`/evidence` 随引用返回，客户端用半透明黄色在页图上层绘制高亮框，不再渲染 `blockquote` 原文。分数、上下标常被提取拆成多个文字块，客户端先按视觉行把碎片矩形合并为一个高亮带，避免公式上出现零散小方块；同一行相距较远的引用仍保持独立。来自 @ 文档的引用同样预览该文档自己的页面。
- **清晰度**：页图由 900px 宽改为 2400px 宽渲染；引用弹窗加宽到 980px，提供“适应宽度”和 125%–300% 缩放；打开时把第一处高亮滚动到预览中部。
- **回退**：没有页图（未转换的 Word/PPT 文字单元、页图加载失败）时仍显示文字原文和提示，不猜测位置；整页无文字图层时显示整页并注明“这一页没有可定位的文字”。

自动回归覆盖：

- 提取：真实 PDF 的文字块带 `rects`，坐标落在 0–1 内且宽高大于 0；同一段落多行合并为多个矩形；无几何信息时不写出 `rects`。
- 解析：`resolveEvidence` 原样转发 `rects`，并返回 `documentId`、`canPreview`；不支持页面预览的文档 `canPreview` 为 false；纯文本引用块不带 `rects`。
- 客户端：引用弹窗包含高亮层、2400px 页图、缩放控件和图片失败回退；文本原文只作为无页图时的回退。
- 高亮带：公式所在行的分子、公式本体、分母三个碎片矩形合并为一个矩形；同一行相距较远的引用保持独立；黄色高亮样式不再使用混合模式。
- Host：`/evidence` 的 `documentId` 指向实际缓存文档，@ 文档引用返回该文档自己的 id 与页图能力；高亮矩形不越出页面。
- 全量 `npm test` 与 `npm run check` 通过（版本 1.23.0）。

**实际运行检查（2026-12-05）：**待重载运行中的 DSH 后确认 `/api/dsh-study/bootstrap` 返回 `1.23.0`，并核对已安装链接 `client.js` 哈希与工作区一致。

**验收边界：**高亮矩形已用真实 PDF 的页图叠加核对（《06_July_支持向量机通俗导论》标题与正文行、CS229 讲义 LMS 页的公式高亮带），位置对齐；但尚未在真实浏览器中目视验收弹窗布局、缩放和自动滚动。仍需在实际文档（含双栏、旋转页、扫描页）和 Office 转换页上确认高亮框与文字行对齐，以及 300% 缩放下的滚动手感。2400px 页图会占用更多内存与带宽，长文档连续打开多个引用时可能触发页面图片缓存淘汰。

## 1.22.0：多处引用与区域截图预览

新增两项面向引用体验的功能：

- **多处引用**：逐次选择文字或 Ctrl/⌘ 框选区域后按 `Q`/点“追问”，内容追加到输入框上方的引用区，最多 4 处；可逐条移除，发送时合并为同一次提问。同一选区重复加入、超过上限会提示，不静默覆盖。待发送引用随对话草稿保存。
- **区域截图卡片**：引用区与历史提问中的区域截图改为图片卡片，显示缩略图；悬停出现更大预览，点击打开独立大图浮层（Esc 关闭）。文字引用继续显示原文摘要。

自动回归覆盖：

- 客户端多引用：两次选择累积为 2 条（保留 `text`、`crop`、`pdfPage` 和 `source`）；发送请求同时带 `selections` 数组、合并后的 `selection` 以及首张截图的 `selectionCrop`/`selectionPage`；已发送消息保留全部 `quotes`；发送后清空待发送引用。
- 引用去重与上限：同文同页重复选择只保留一条；达到 4 条后不再追加。
- 上下文提示：多条引用在提示词中按“引用 1 / 引用 2 / 引用 3”编号并带页码；纯区域引用明确标注“区域截图，见随附图片”；`stats.selectionCount` 正确。
- Host：`/ask` 兼容旧版单条 `selection`/`selectionCrop`，并解析新的 `selections` 数组；多张区域截图按 `imageLimit` 顺序注入，`augmentForImages` 逐张标注；纯区域引用遇到不支持图片的模型时在生成前报错；上下文记录保存引用数量、字符数与截图元数据。
- 全量 `npm test` 与 `npm run check` 通过（版本 1.22.0）。

**实际运行检查（2026-12-05）：**重载后的 `/api/dsh-study/bootstrap` 返回 `1.22.0`，`/usage` 仍返回 6 轮补读、8 个阅读单元和 4 张图片上限；已安装 `node_modules/study-reader` 指向工作区的 junction，`client.js` 哈希与工作区一致。`scripts/smoke-host.mjs` 额外走通了两条 `selections` 的 `/ask`，上下文记录中提示词包含“用户引用了多处原文（共 2 处）”和两条页码，`notes.selectionCount` 为 2。

**验收边界：**本次尚未在真实浏览器中执行“多选文字/区域 → 多张引用卡片 → 悬停 → 点击大图”和发送后的目视验收；缩略图使用 Host `/page` 图片在 canvas 中裁剪，仍需在真实 PDF（尤其扫描页和 Office 转换页）上核对裁剪比例、悬停定位和大图层级。多张区域截图会占用模型单条消息的图片额度，超过当前模型额度时只发送前几张，界面会保留全部引用并记录省略数量。

## 1.21.0：框选摘录、面板拖拽与 Ctrl+F

新增三项客户端功能：

- **框选摘录**：按住 Ctrl/⌘ 拖出页面区域后，按 `Z` 或点浮动菜单里的“摘录”，把该区域截图保存到右上角摘录面板；列表支持跳回框选位置、单条删除和清空。摘录只保存在本次阅读会话的内存中，刷新、切换文档即清空，不写书签/批注或 Host。
- **可拖动/缩放的面板**：查找、目录、Token 用量和摘录卡片可拖标题移动、拖右边/底边/右下角改变大小，几何写入浏览器 localStorage；聊天栏左边缘可拖动调整宽度，宽度同样保存在 localStorage。
- **Ctrl/⌘+F**：在保留 `F` 的同时打开插件内文档查找；搜索框内再按会重新聚焦并全选关键词，不再触发浏览器页面查找。

自动回归覆盖：

- 快捷键策略：`Z` 映射到 `clip`；Ctrl/⌘+F 在 `page`、`reader` 作用域返回 `search`，在 `search` 作用域返回 `search-input`；Ctrl/⌘+Alt+F、Ctrl/⌘+Shift+F 与其余 Ctrl/⌘ 组合仍返回空；原有 WASD、翻页、缩放和搜索导航不受影响。
- 搜索对话框回归：选项重置、Enter、结果浏览、页码标签与原有行为一致；新增的浮动卡片样式属性和拖动事件不改变结果渲染。
- 全量 `npm test` 与 `npm run check` 通过；构建后的包版本和锁文件一致。

**实际运行检查（2026-12-04）：**重载运行中的 DSH 后，`/api/dsh-study/bootstrap` 返回 `1.21.0`，`/usage` 仍返回 6 轮补读和 8 个阅读单元；已安装链接的 `client.js` 与工作区文件哈希一致。

**验收边界：**本次未在真实浏览器中执行框选截图、卡片拖动/缩放、聊天栏拖宽和 Ctrl+F 的目视与交互验收；`ClipThumb` 使用 Host `/page` 图片在 canvas 中裁剪，需在实际文档上确认 PDF 与 Office 转换页的裁剪比例。摘录不落盘属于设计行为，不是缺陷。

## 1.20.1：默认补读轮次提高到 6

默认 `readingMaxRounds` 从 3 改为 6；仍保留配置范围 1–6、每轮最多 3 次工具操作、单题累计 8 个阅读单元、单次读取 3 个单元，以及 786,432 tokens 的单次提问总预算。补读轮次增加不会绕过阅读单元、图片数量或 token 预算，任一预算耗尽仍会提前停止。

自动回归覆盖：

- Host `/usage` 冒烟返回 `readingMaxRounds === 6`，其余阅读限制不变。
- 既有 `answerWithReading` 轮次、工具调用上限、页面配额和预算停止回归全部通过；显式配置 1–6 轮的测试不受默认值影响。
- `npm test`、`npm run check` 通过。

**实际运行检查（2026-12-04）：**重载运行中的 DSH 后，`/usage` 返回 `readingMaxRounds: 6`，Token 用量面板的“阅读限制”行由该字段生成，因此刷新页面后应显示“最多 6 轮补读”。

**验收边界：**本次未单独做真实浏览器目视或 6 轮实际模型调用验收；轮次上限与预算交互由现有自动回归覆盖，达到预算时仍可能少于 6 轮。

## 1.20.0：对话 Token 用量与额度

问答侧栏底部新增 Token 用量条：汇总本对话每条回答保存的 `usage`（输入、输出、推理、缓存命中、回答次数），点开后显示当前模型的上下文窗口、单次提问输入上限、单次回答输出上限、单次提问总预算、阅读轮次/单元限制，以及 DeepSeek 账号的充值/赠送余额与用量、充值链接。Host 新增 `GET /usage`，按当前选择或 DSH 默认模型解析窗口并计算预算；账户服务可选，未登录、缺失或超时均降级，不影响问答。

自动回归覆盖：

- 客户端汇总：忽略用户消息和无 `usage` 的旧回答；合并多次回答的 input/output/reasoning/cache；缺少 `totalTokens` 时按输入+输出计算；负数/非数字钳制为 0；空对话显示 0 回答、无最近一次；`1.5k`、`13k`、`1.05M` 等缩写；中断的回答保留已产生的 `usage`，不会因停止生成而从统计中消失。
- Host `/usage` 冒烟：按所选 provider/model 返回模型名和窗口；按窗口计算输入预算（min(196,608, window − 输出预留 − 1,024)）与回答预算；返回 `readingTotalTokens`、`readingMaxPages`、`readingMaxUnitsPerCall`、`readingMaxCallsPerRound`、`readingMaxRounds`、`maxReferenceDocs`、`questionChars`、`adaptiveContextChars`；账户余额、赠送余额和用量/充值链接原样返回。
- 全量 `npm test`（含新增 `scripts/test-usage.mjs`）与 `npm run check` 通过。

**实际运行检查（2026-12-03）：**运行中的 DSH 0.2.2-rc.5 桌面版（`deepseek-flash`）请求 `/api/dsh-study/usage` 返回模型窗口 1,048,576 tokens、输入预算 196,608、回答预算 16,384、单次提问总预算 786,432，以及当时的 DeepSeek 账号充值余额、赠送余额和平台用量/充值链接；刷新后余额随账号实际消费变化。读取余额不会发起模型请求。

**验收边界：**以上为自动回归、HTTP 冒烟和实际 Host 接口检查；尚未对刷新后的用量条做真实浏览器点击、展开、刷新和明/暗主题目视验收，账户余额的显示格式也需人工确认。用量条只统计保存了 `usage` 的回答；旧对话不估算。

## 1.19.0：@ 引用与最近阅读文档

新增问答输入框的 @ 引用：选择栏按阅读时间列出打开过的文档，输入地址时列出文件夹和可阅读文档；Host 记录最近打开文档；引用文档以有界资料卡（结构概览 + 按问题检索片段）进入上下文，并可用带 `document` 参数的文档工具继续检索和补读。

自动回归覆盖：

- 文档库：按路径去重、最近优先、标题/大小保留、损坏记录跳过、重开 Host 后仍可读取、默认目录归属当前 profile。
- @ 选择栏路由：最近模式与查询筛选、缺失文件标记、路径模式的文件夹与文档列举、不支持类型隐藏、完整文件夹名下钻、相对路径按当前文档目录解析、未知目录返回 `unfound`、引用数上限与失败文件标注。
- 上下文：资料卡字符预算、只含结构与相关片段（不发送整本正文）、失败/无文本资料卡、系统提示规则、历史只记录引用名称。
- 文档工具：`document` 参数、引用文档可检索与读取、当前文档学习边界不受引用影响、未知编号和引用图片给出明确错误、累计阅读单元预算。
- 客户端辅助逻辑：@ 触发边界（不劫持邮箱式 `@`）、查询跟随光标、路径中的空格、最近文档合并与排序、本地历史过滤。
- 引用角标：`[第 2 页 · B28–B31]`、`[B28–B31 · 第 2 页]`、`[第 2 页 B28]` 等页码+块号组合（两种顺序）与 `[R1·B12]`、`[R1·第 2 页 · B28]` 都能识别；Host 证据解析支持组合形式与 R 前缀，`/evidence?path=` 可在 @ 文档内取原文，近似的 `[R1]`、`[B12.5]`、`[第 2 节]` 不会误判。
- Host HTTP 冒烟：`/library`、`/mention`、带引用的 `/ask` 实际走通并记录引用元数据；组合引用与按路径的 `/evidence` 也在冒烟中覆盖。

**真实运行复测（2026-12-03）：**本机 DSH 0.2.2-rc.5 + Electron 桌面版，插件 1.19.0 用 `link:` 安装到 desktop profile。通过运行中的 `/open` 打开一份真实 PDF，再以 `/ask` 引用另一份 PDF；`/library` 与 `/mention` 返回真实路径和最近打开时间，路径模式能列出真实文件夹及可阅读文档。实际配置的 `deepseek-flash` 模型收到资料卡与 @ 引用规则后，调用 `document_read`（`document: "R1"`，第 1、2 页）和 `document_outline`（`document: "R1"`），回答以 `[R1·第 1 页 · B0]`、`[R1·第 2 页 · B1]` 标注引用；当前文档仍遵守学习模式“未读到的后文不能引用”。引用资料卡为 168 字符，未包含整份引用正文。

**验收边界：**以上为自动回归、HTTP 冒烟与一次真实模型调用；模型与文件操作为实际运行，但未对 @ 选择栏做真实浏览器点击、键盘导航与中文输入法验收，页面刷新后的视觉效果与焦点行为仍需人工确认。

## 1.17.11：用户真实交互验收（2026-11-20）

用户反馈已完成真实交互验收，整体感觉完善。该反馈确认此前阅读交互体验；未提供逐项测试明细，因此不追加具体浏览器、文档或操作结论。下文较早版本的“待验收”表述保留为当时的历史记录。

## 1.18.0：搜索与书页校准

新增搜索归一化、逐次命中、大小写/整词选项与按文档持久化的书页校准。新增回归覆盖文本到原文区间映射、重复命中定位、校准换算边界、重启恢复、物理页数校验与存储隔离。此轮新增功能的验证结果与原有用户交互反馈分别记录；当前环境未对新增界面执行浏览器操作验收。

## 1.16.4：真实运行复测（2026-11-13）

环境为 Windows x64、DSH 0.2.2-rc.1；通过当前运行的 Study Reader HTTP 路由调用实际配置的 `pro / gpt-6.1-sol` 模型。此次使用此前失败的同一份 PDF、同一问题与第 86 页框选；具体路径、原文、截图与完整模型请求仅保留在忽略的本地诊断目录，不纳入公开仓库。

| 检查项 | 实际结果 |
|---|---|
| 运行版本 | `/bootstrap` 返回 1.16.4，Client `main` 槽位存在 `study-reader` |
| 本地公式资源 | 当前 Host 提供的 KaTeX 模块、CSS、WOFF2 字体均返回 HTTP 200，类型正确且内容非空 |
| 第 76、79 页渲染 | 当前 Host 实际生成两页 JPEG，均成功 |
| 真实工具补读 | 第一轮模型请求补读第 86、76、79 页；第 76、79 页成功注入，保留各页位置记录 |
| 实际预算 | 两轮输入估算为 9,425 和 24,495 tokens；输入预算 196,608 tokens，第二轮不再被旧 24,000 上限拦截 |
| 学习模式范围 | 第 86 页整页补读被拒绝；用户主动提供的第 86 页框选保留 |
| 真实模型回答 | 请求正常结束且无流式错误；转写公式 4.17，并描述第 76 页代码/公式与第 79 页图 4.1 |
| 图片内容核对 | 直接检查 Host 实际渲染的第 76、79 页图片，与回答中代码框、三列组成部分、两行例子及括号标注的描述相符 |
| 真实答案公式转换 | 使用当前 Host 实际提供的 KaTeX 模块转换本次模型返回的公式 4.17 与行内 epsilon，均生成 HTML/MathML，无解析错误 |
| 真实批注接口 | 在当前文档创建临时书签、重新读取并确认页码，随后删除临时记录；测试前后原有批注记录一致 |

**验收边界：**以上是实际运行中的 Host、文档、模型和公式转换检查，不能代替真实浏览器目视验收。当前工具未提供可操作当前页面的浏览器控制，因此尚未确认最终页面中的公式视觉排版、明暗主题、用户交互，以及关闭/重开应用后的界面位置恢复。请求上下文可能随 Host 重启或缓存淘汰而失效。

## 1.16.5：阅读位置恢复修复

1.16.4 仅保留上次打开的文件路径，没有按文档保存页码和页内偏移。1.16.5 增加 Host 持久化位置、浏览器备用记录，以及打开同一文件时的页面就绪后恢复。

- 14 项客户端回归通过，覆盖路径隔离、位置校验、保存节流与关闭刷新、页面就绪等待、连续页布局校正、用户输入停止校正、清理、跨浏览器 origin 的 Host 记录恢复、快速重开与未完成写入。测试使用实际客户端辅助函数及受控几何/计时器，不是浏览器交互实测。
- 8 项存储回归通过，覆盖跨实例持久化、Windows 路径别名、并发和请求版本排序、参数校验、损坏数据保护与原子替换。
- Host HTTP 集成回归通过：文本提取前读写位置、未知文档和越界页拒绝、旧写入不能覆盖新位置、销毁并重新创建 Host 后重新打开文档恢复同一记录、Office 转换后的实际页数验证。
- `npm run check`、客户端语法检查、完整 `npm test` 和 `git diff --check` 均通过。

**仍待真实浏览器验收：**安装修复版并重启后，阅读至非第一页且滚动至页中，关闭重开同一文档，再分别检查单页/连续页和应用重启后的实际显示位置。浏览器目视与应用重启交互尚未由本次工具完成，不应据自动回归宣称已全部验收。
