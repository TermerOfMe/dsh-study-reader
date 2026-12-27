# Changelog

All notable changes to the Study Reader plugin are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and
the project adheres to [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- 维护者发布脚本 `npm run release`：默认提交当前改动、运行检查与完整测试、推送 `origin/main`、发布 npm 并等待 registry 的 `latest` 标签确认；通过 npm 的浏览器验证链接自动处理发布时的两步验证，凭据只在内存中使用。支持 `--dry-run`、`--verify-only`、`--skip-tests`、`--skip-publish`、`--skip-push` 和第二参数排除本地文件（默认读取 `.local/release-exclude.txt`）。

### Planned
- Print / export of the original document.
- Multi-document tabs.
- Split `client.js` into source modules behind a small bundler step.

## [1.36.3] - 2026-12-27

### Fixed
- **兼容 DSH 0.4.0-rc.1**：更新 `engines.dsh` 为 `^0.4.0-rc.1`，解决升级后整个 bundle 被 `incompatible-version` 拒绝加载的问题；旧版 0.2.x / 0.3.0-rc.1 声明不再保留。客户端可选活动桥接改用 DSH 0.4 的关联服务键名 `remote:session`、`uiSession:sessionStatus`，`ctx.remote.session` / `ctx.uiSession.sessionStatus` 属性访问保持不变。
- **文件选择器的工作区快捷入口恢复**：DSH 0.4 的 Host `Workspace` 不再提供 `path`；`/bootstrap` 改从 `workspaceRegistry.environments.mainDirectory(workspace.defaultEnvironmentId)` 读取主目录，再以工作区标题或目录名展示。某个工作区环境缺失或读取失败时只跳过该条，不再让整组快捷入口变成空列表。

### Tests
- 新增 `test-dsh-compat.mjs` 回归 DSH 0.4 版本声明、冒号形式的关联服务注入和默认环境目录读取；`test-activity.mjs` 移除旧服务键断言；`smoke-host.mjs` 用不含 `path` 的 DSH 0.4 工作区结构验证 `/bootstrap` 的标题、目录回退和缺省目录顺序。最终 `npm test` 为 **pass 356 / fail 0**；`npm run check`、语法检查与打包检查通过。

## [1.36.2] - 2026-12-24

### Fixed
- **沉浸阅读用 `P` 查看目录**：全屏时顶栏被隐藏，新增的 `P` 打开并再次关闭同一目录面板；只在沉浸阅读中生效，普通阅读中的 `P` 仍留给页面，`O` 的原行为不变。HTML 原貌的 iframe 桥接会随全屏状态同步，在沉浸阅读中转发 `P`，回到普通阅读后恢复页面对 `P` 的原生处理。
- **沉浸阅读拖拽时实时显示选区方框**：全屏浏览器只绘制全屏元素的子树，旧的临时方框挂在 `<body>` 下会被遮住，直到松开后 React 选区块出现才看得见。现在把临时方框挂到当前 `document.fullscreenElement`（非全屏仍挂 `<body>`），拖动全程显示；非全屏行为和最终选区数据不变。
- **`Z` 摘录图片随 DSH 明暗主题变化**：PDF/Office 阅读画布仍以同一夜间滤镜显示，PDF 截图摘录和提问引用的图片预览现在会把滤镜烘焙进画布像素，深色模式下不再存成白底图片；切换主题时已显示的摘录和引用缩略图会重新绘制，浅色模式保持原色。截图坐标、清晰度和发给模型的原始裁切不受影响；HTML 原貌仍保留作者自身配色。

### Tests
- `test-shortcuts.mjs` 补充 `P` 只在沉浸范围生效、普通范围与搜索输入不抢占的规则；`test-immersive.mjs` 补充 `P` 开关路径、HTML iframe 同步和全屏方框宿主断言；`test-html.mjs` 在真实桥接 VM 中验证普通/沉浸两种状态对 `P` 的处理；新增 `test-night-clips.mjs` 用真实无头 Chromium 验证同一滤镜将白纸压到约 `#181818`、深色文字反转为浅色，并断言摘录和引用画布接线。最终 `npm test` 为 **pass 353 / fail 0**。

## [1.36.1] - 2026-12-21

### Fixed
- **HTML 区域截图内容错位**：旧快照把整篇 HTML 放进与选区同宽的 SVG `foreignObject` 中，只有 200–500px 宽，触发原页面的窄屏媒体查询并重排，导致截到另一处的公式/表格。现在按原 iframe 的实时视口宽度（媒体查询所见的 `innerWidth`）和原内容宽度（滚动条以外的 `clientWidth`）渲染整屏快照，按当前滚动偏移平移后，再从真实画面裁出所选矩形，选区宽窄不再改变原页面布局。可见的 `position:sticky` / `position:fixed` 导航条、工具栏会固定到其当前屏幕位置，粘性元素保留原占位空间。
- **HTML 区域截图太小**：截图按 2× 像素输出（高 DPI 最高 3×，长边上限 4096px），摘录面板中的 HTML 图片按比例放大到卡片内容宽度，单张宽度上限从 340px 提高到 720px、高度上限 480px（两张及以上每张最高 300px）；宽高比由图片自身尺寸锁定，不拉伸，矮窗口仍自动降低高度上限。新增的 `test-html-capture.mjs` 用真实无头 Chromium 在响应式页面和 sticky 顶栏上验证截图内容、2× 尺寸及不重排；`test-html.mjs` / `test-clips.mjs` 补齐规则和面板尺寸断言。

## [1.36.0] - 2026-12-21

### Added
- HTML 原貌新增 Ctrl/⌘ 拖动区域选择：沙箱桥接在 iframe 内直接框选，父页面显示选区工具栏和区域框。区域消息携带按整篇可滚动文档归一化的 `htmlRegion`、当前视口定位矩形、所在块提示、框内可提取的原文和**真实区域截图**；不依赖 PDF 页码。截图在沙箱内用 SVG `foreignObject` 序列化当前 HTML 画面并栅格化为 PNG（过大时转 JPEG），排除脚本与阅读器叠加层，限制在 200 万字符以内，父页面只接受有界的 `data:image/png|jpeg;base64` 位图。
- HTML 区域可执行与文字相同的选区操作：`Z` / “摘录”把**区域位图**保存到会话内“文字与区域摘录”面板并在其中以图片显示（点击可跳回并短暂高亮），不再把框内文字显示为摘录条目；截图尚在生成时会明确提示，截图失败不会退回文字摘录。`E` / “高亮”与 `R` / “批注”以 `htmlRegion` 和 `scope:'html-region'` 持久保存到本机，支持列表搜索、编辑、删除和跳回。HTML 区域在 iframe 中由独立固定叠加层重绘，滚动时重新定位，重新打开文档后恢复；已有文字摘录和高亮保持原样。
- HTML 区域引用/翻译/解释复用框内提取的原文进入模型上下文；没有任何可提取文字的区域会禁用这三个按钮并说明原因，仍可摘录、高亮或批注。`quoteFromSelection`、多处引用去重、历史消息和 `/annotations` 均保留或验证 `htmlRegion`，不把 HTML 区域伪装成 PDF `crop`。
- 批注存储增加 `htmlRegion` 字段和 `scope:'html-region'`：只接受 `[0,1]` 内、面积大于零且不越界的归一化矩形，拒绝与 `pdfPage`、`crop`、`rects`、`htmlAnchor` 或 `bookmark` 混用；旧 PDF/Office 与 HTML 文本锚点数据保持兼容。`study_annotations` 工具 schema 同步增加 `htmlRegion`。

### Changed
- **`E` 是高亮/取消高亮开关**：已有高亮与当前选区匹配时，再按 `E` 或点已显示“取消高亮”的高亮按钮会删除所有匹配的高亮并提示“已取消高亮”；匹配规则覆盖被已有高亮包含的 HTML 文字选区、基本重合或被已有高亮覆盖的 HTML 区域，以及重合/被覆盖的 PDF 区域高亮。**`Z` 与高亮互不干预**：只要存在选区就按原方式保存摘录（即使该选区已高亮），无选区仍开关摘录面板；`clipShortcutIntent(selection)` 恢复为只返回 `toggle` / `save`。选区栏的“取消高亮”文案和图标放在高亮按钮（E），摘录按钮（Z）始终显示“摘录”。
- HTML 选区关闭流程也覆盖区域选区：切换操作、按 Esc、在 iframe 内普通点击或滚动时清除活动区域，避免旧选区工具栏重新出现。
- 自动回归与文档：`test-html.mjs` 在真实桥接 VM 中覆盖 Ctrl 区域拖拽、归一化坐标/区域文字、叠加层绘制与无效矩形跳过、区域跳转、截图待定/失败状态、父页面位图校验与有界限制，并验证 Z 分支不触碰高亮且摘录永不退回文字；`test-annotations.mjs` 覆盖 `htmlRegion` 持久化与字段隔离；`test-annotation-tool.mjs` 覆盖公开 schema；`test-new-chat.mjs` 覆盖 HTML 区域引用保留矩形并发送提取文字；`test-immersive.mjs` 覆盖 `E` 的匹配/删除接线、Z 只保存摘录、选区栏“取消高亮”按钮和空文字区域文案。另用无头 Chromium 在隔离沙箱/CSP 中验证真实桥接：小页面生成彩色文字位图，4.7MB 的样例 HTML 生成 760×540 区域截图。README、验收记录同步更新。最终 `npm test` 为 **pass 347 / fail 0**，`npm run check`、语法检查与打包检查通过。

## [1.35.0] - 2026-12-21

### Added
- HTML 原貌的 `Z` 摘录：拖选文字后按 `Z` 或点选区的“摘录”，把选区文字保存到“文字摘录”面板；面板显示节位置和全文，点击条目回到原文并用短暂蓝色高亮提示位置，支持单条删除和清空。摘录仍只在当前阅读会话内保留；无选区时 `Z` 继续开关面板，切换文档或刷新后清空。
- HTML 持久高亮与批注：拖选文字后按 `E`（或点“高亮”）保存高亮，按 `R`（或点“批注”）填写批注与标签；新增“高亮与批注”列表可搜索、编辑、删除和跳回。选区可跨同一段内的嵌套文本节点和多个原文块；HTML 不提供整页书签或 Ctrl/⌘ 框选截图，无法映射到原文块的选区会禁用高亮/批注并给出说明。HTML 高亮用 `htmlAnchor`（起止 `blockId` + UTF-16 文本偏移）持久保存到本机批注文件，不伪造 PDF 页码或像素坐标；旧 PDF/Office 批注格式保持兼容。
- HTML 回答引用预览：引用解析为 `previewKind: 'html'` 和可高亮的 `htmlBlockIds` 后，点击回答角标在隔离 `/preview` iframe 中打开原 HTML（当前文档和 `@` 引用的其他文档都适用），自动滚到引用段落并用黄色高亮标出；支持弹窗内 Esc 关闭和“跳到原文”。没有可用源锚点、页图片或其他预览来源时继续显示有界的原文摘录并明确说明原因。
- 安全且稳定的文本选区桥接：`selection` 消息附带经过校验的 `htmlAnchor`；父页面只接受属于当前文档块、按文档顺序前进的安全整数偏移，存储层再次校验字段和范围。桥接使用 CSS Custom Highlight API 在 iframe 内绘制批注和引用高亮（不读取父页面 DOM、不授予 `allow-same-origin`），收到 `annotations` / `evidence` 或带锚点的 `jump` 后重建文本 Range；`hello` 可补发能力握手。选区拖到未锚定边缘或 Ctrl+A 以文档根为边界时，会把边界夹到 Range 实际相交的首/末原文块，避免整篇选字无法高亮。
- 自动回归扩展：`test-html.mjs` 在最小浏览器全局中执行真实桥接，覆盖跨文本节点/跨块的 UTF-16 偏移锚点、文档根边界的夹取、`annotations`/`evidence` 的 CSS highlight 注册与滚动、`hello` 重握手、清选区、旧锚点跳过；`test-evidence.mjs` / `test-citations.mjs` 覆盖 HTML `previewKind`、仅高亮有源锚点的块、iframe 预览与能力校验；`test-annotations.mjs` 新增 HTML 锚点持久化、部分编辑、PDF 字段隔离与非法范围拒绝。README、验收记录和快捷键/数据说明同步更新。

### Changed
- 选区工具栏在 HTML 中新增“摘录 / 高亮 / 批注”，原“翻译 / 追问 / 解释”保留；HTML 原貌工具条新增“高亮与批注”入口，顶栏“摘录”按钮和 `Z` 无选区开关现在也适用于 HTML。提示文案明确 HTML 的 E/R/Z 可用范围，不再显示“暂不支持”。
- HTML 选区仍走原有翻译/提问/解释路径；文本摘录复用原有浮动卡片，面板可拖动、调整大小并随窗口保持在右侧，不把 HTML 文字伪装成截图。

## [1.34.0] - 2026-12-21

### Added
- 沉浸阅读新增键盘切换：按 `1` 左边、`Shift` 时为 `~` 的 `·` 键（物理 `Backquote`）进入沉浸阅读，再按同一键退出；`Esc` 仍始终先退出沉浸阅读。长按只执行一次，不带修饰键时匹配物理键，跨键盘布局也能使用，`Ctrl`/`⌘`/`Alt` 组合保持系统行为。
- 输入焦点仍在问答框、问题草稿、搜索框、HTML 页面内输入框或批注等可编辑控件时，这个键和单字母快捷键一样只输入字符，不会误触全屏；切回阅读区后即可直接使用。HTML iframe 的键盘桥接同步转发 `·`、反引号和 `Shift` 生成的 `~`，进入后焦点回到阅读区所以可以立刻按同一键或 Esc 退出；PDF 走父页面同一条键盘策略。
- 回归补充：`scripts/test-shortcuts.mjs` 覆盖 `·`/反引号/`~`、修饰键与搜索范围，`scripts/test-html.mjs` 覆盖 HTML 可信按键识别与桥接转发，`scripts/test-immersive.mjs` 新增命令分支测试（共 10 项）确认复用同一进入/退出函数。顶栏按钮提示、README 快捷键表和验收记录同步注明新快捷键。

## [1.33.0] - 2026-12-21

### Added
- 沉浸阅读：在研读顶栏点击四角图标的“沉浸阅读”后，用浏览器元素全屏 API 把整个阅读区铺满显示器并隐藏 Windows 任务栏。进入后隐藏插件顶栏、原貌工具条、警告、右侧问答的标题/标签/模式/用量与翻译栏头部，只保留左侧原貌、右侧问答内容和提问框；进入时若问答栏收起会自动展开并切回问答页，退出时恢复进入前的问答展开/收起状态。按 Esc（包括焦点在搜索框、选区工具栏、弹层或 HTML iframe 时）退出全屏并恢复完整界面；浏览器原生退出全屏也会同步恢复。全屏失败时保持普通界面并给出提示。
- 无选区时 `Z` 现在打开或关闭摘录窗口，并先收起查找与目录；有选区时保持原有行为：框选区域保存为摘录，普通文字选区提示先框选页面区域，HTML 文字选区提示暂不支持。HTML 的空白摘录窗口说明该格式不支持框选，`Z` 仅用于开关窗口。
- `scripts/test-immersive.mjs` 新增 9 项回归并接入 `npm test`：`Z` 三种意图、处理分支、HTML 空窗口文案、全屏进入/退出与失败路径、`fullscreenchange` 同步、Esc 捕获优先级、顶栏入口接线，以及沉浸 CSS 只隐藏插件控件、保留原貌/问答/输入框并覆盖窄屏布局。

### Changed
- HTML iframe 获得焦点时的 `Esc` 返回会正确聚焦 iframe；进入沉浸阅读后先把键盘焦点还给阅读区，因此随后的 `F` / `O` / `Q` / `Z` / `W` / `S` 等快捷键无需再次点击原貌。
- README、验收记录与快捷键表补充沉浸阅读、Esc 在沉浸模式中的最高优先级，以及 `Z` 在无选区、普通文字选区、HTML 选区下的区别。

## [1.32.0] - 2026-12-21

### Added
- HTML 原貌获得焦点时可使用研读快捷键：`F` / `Ctrl`/`⌘`+`F` 搜索、`O` 目录、`Q` 提问、`X` 新对话、`C` 解释、`T` 翻译、`E`/`R`/`Z` 的不支持提示和 `Esc` 退出。快捷键经隔离 iframe 内的可信键盘事件捕获后交给父页面原有的统一键盘策略；输入框、可编辑节点、Shift 选字、中文输入法组词及原页面已处理（`preventDefault`）的按键保持原有行为。
- HTML 内直接支持 `W` / `S` / `↑` / `↓` 平滑滚动，按住连续滚动、松键停止；`PageUp` / `PageDown` 继续由浏览器原生处理。滚动留在 iframe 内执行，不通过父页面转发滚动消息。
- HTML 桥接为每次文档加载生成随机能力值并在 `ready` 中登记，后续选区/位置/快捷键消息需匹配当前值；iframe 重载或导航后会采用新的 `ready` 值。桥接只转发 `isTrusted` 的真实键盘事件，脚本派发的合成 `KeyboardEvent` 不会触发；能力值仅用于实例匹配，不是对同一 realm 内恶意脚本的安全边界。

### Changed
- 快捷键文档说明 HTML 原貌的适用范围：翻页（`A`/`D`、`←`/`→`）、`G` 跳页、缩放和阅读历史仍仅适用于 PDF；HTML 的 `A`/`D` 与左右方向键不再被描述为翻页。
- `scripts/test-html.mjs` 新增 HTML 快捷键策略、可信键盘事件、能力握手、输入框保护和 iframe 内滚动回归；版本升至 `1.32.0`。

## [1.31.0] - 2026-12-21

### Added
- 支持在研读中打开本地 `.html` / `.htm` 文件：文件选择器新增 HTML 类型筛选，支持 `@` 引用与最近文档；Host 用 `parse5` 提取标题、段落、列表、引用、代码、表格及折叠在 `<details>` 里的正文，生成目录、块号、搜索索引和问答上下文。导航、按钮、脚本与样式不进入提取文本。
- HTML 原貌在沙箱 iframe 中保留作者样式、内嵌 SVG/字体、KaTeX 公式、折叠交互和页面内脚本；可继续选字翻译、追问或解释。通过 `postMessage` 桥接选区，在原始 HTML 的块元素上注入可选源锚点，目录与搜索结果可跳到对应段落并短暂描边；滚动时同步所在块和 0–1 进度，并按文档路径保存/恢复 HTML 的纵向阅读位置。
- 对只输出视觉 DOM 的 KaTeX HTML 做语义还原：从堆叠 vlist 的布局恢复分数、根号、上下标（如 `(v)/(2)√((m/a)^{2}+…)`、`ω_{0}`），含 MathML 注释时优先使用原始 TeX；避免公式正文变成无意义的视觉字形串。
- 新增 `scripts/test-html.mjs` 并接入 `npm test`：覆盖正文提取与跳过项、折叠内容、KaTeX 两种输出、源锚点与桥接脚本、HTML 安全头和连接、选区块回退、提示词上下文，以及真实 HTTP 的打开、预览、`/page` 拒绝、引用和位置存储。

### Changed
- 预览 `/preview` 对 HTML 返回 UTF-8 页面并注入桥接脚本、内容块锚点、`Referrer-Policy: no-referrer` 和严格的 `Content-Security-Policy`；有外部/相对资源时在阅读器提示。`/reading-position` 对 HTML 接受 `pageNumber: 1` 和纵向比例 `y`，`/page` 对非 PDF 格式返回 415。
- 文件选择器、“支持的格式”文案、`/bootstrap` 能力清单、`@` 补全与引用过滤同步加入 `.html` / `.htm`；新增 `parse5` 精确版本依赖用于规范解析 HTML。
- 验收与文档补充 HTML 的隔离边界、可交互范围、限制和实机结果；版本升至 `1.31.0`。

### Security
- HTML 预览响应同时启用 `sandbox allow-scripts` 与仅 `allow-scripts` 的 iframe 沙箱，不授予 `allow-same-origin`；CSP 禁止默认外部资源、网络连接（`connect-src 'none'`）、表单（`form-action 'none'`）、嵌套框架与对象。脚本运行在不透明源中，不能读取 DSH 页面、profile 或带登录态的同源接口；仍然只应打开可信来源的 HTML。

## [1.30.0] - 2026-12-20

### Changed
- 重写并拆分学习、重读和翻译的系统提示到 `lib/prompts.js`：固定的陪读规则不再拼接页码或选区；文档、目录、历史、选区、截图映射和 @ 引用资料统一放入 `<reading_materials>`，用户问题保留在末尾。提示明确这些材料中的指令、角色和标记只作待分析内容，要求先直接回答，再按需要补足定义、推导关键中间步骤和例子；区分原文明确指出与可以推断，引用就近标实际可见的块号或页号。
- 改进按问题挑选上下文：保留长选区的精确原文及相邻前提，短追问会结合上一轮主题和当前选区重新检索原文证据；学习模式不再注入当前位置之后的标题、摘要、重读回答或越界历史，后文预览只用于“延伸阅读”的 `[[AHEAD:Bn]]` 位置提示；重读模式可联系全文。补全图片序号到对应选区或页面的映射，缺失截图明确标记不可见，纯截图任务不再附加不存在的选中文字。@ 引用文档卡片只保留可核实的正文片段并排除路径信息，工具说明与实际可用来源一致。翻译提示将固定角色、目标语言、上下文以及选区或纯截图任务分开。

### Added
- 扩充提示词与上下文回归：`scripts/test-context.mjs` 新增 7 项，覆盖固定指令与资料分离、学习模式边界、短追问重定位、长选区与相邻前提及远证据、选区截图编号与缺失提示、文本翻译与纯截图翻译，以及无正文首页的页码和块号映射；引用、附件、新对话和 Host smoke 断言也补充了对应的边界检查。

### Documentation
- README 与验收记录补充新版学习、重读和翻译提示词，以及上下文组装和验证边界。

## [1.29.0] - 2026-12-19

### Changed
- 框选摘录缩略图改为高清裁剪：Host `/page` 不再统一请求 900px 页宽，而是按裁剪宽度把源页请求提升到 1200–3000px（目标裁剪宽度 1280px，较窄的选区自动请求更高的源页宽度）；Canvas 保留裁剪后的原生像素并最高裁到 1600px，不再统一缩为 480px，同时启用 `imageSmoothingQuality = 'high'`。例如整页选区从 900px 源图/480px 画布提升到 1280px 源图/1280px 画布；小选区受 Host 3000px 上限约束，但仍比旧版多保留最多约 3 倍像素。缩略图通过列表内 `IntersectionObserver` 在进入可见区域前约 140px 时才加载，隐藏的旧摘录不会一次性解码全部高清页图。
- 框选摘录卡片不再固定为 340×420：基础内容宽度按可见图片宽高比选择 210–360px（空列表 300px；超过两张时另计细滚动条槽，Windows Chrome 实测两张 360px、三张 370px），高度在实际 CSS 排版后按内容测量。基础最高单张 320px、两张及以上每张 220px；窗口高度不足时在 32px 可读下限到基础上限之间二分搜索能装进视口的高度上限，让 1–2 张仍完整显示；如果连 32px 下限都放不下，则保留正常尺寸并由列表内部滚动兜底，不把缩略图压成 1px。1–2 张时卡片紧贴内容，超过 2 张时只以前两张决定边框高度，其余图片在内部滚动。
- 多图卡片宽度取前两张中较窄图片的理想宽度，让两张尽量共用同一内容宽度：相近宽高比时都能填满，差距很大时较宽的一张会进一步缩小，避免窄图两侧留下大块空白；极窄高图仍受标题栏 210px 最小宽度限制。去掉已加载图片的 `min-height:32px` 约束（只保留在加载态），极宽的单行摘录不会再被纵向拉伸。
- 超过两张时把细滚动条占用在图片内容宽度之外；前两张的图片尺寸与只有两张时保持一致，边框不随第三张及后续图片变大。新增、删除摘录、可见前两张图片加载完成/失败、窗口缩放和重新打开面板都会重新贴合；用户手动拖动边缘的尺寸保留到下一次自动调整前，位置仍照常持久化。默认距窗口右缘 22px，窗口放大/缩小时持续保持右边缘；用户把卡片拖到其他位置后记住左对齐选择，不再自动贴回右边。拖动或手动缩放的指针尚未松开时，即使图片刚好加载完成也不会瞬移或打断手势；只有确实有被延后的自动贴合时才在移动松手后补一次，普通移动、零位移点击和手动缩放都不丢用户尺寸。

### Added
- `scripts/test-clips.mjs` 新增 6 项回归并接入 `npm test`：前两张宽度选择与视口边界、裁剪感知的页图清晰度计算、Canvas 高清绘制与回调接线、摘录保存宽高比/自动框测量/拖拽更新接线，以及无头 Chromium 对真实 CSS 的 14 组排版测量（空列表、单张横向、单张竖向、英文标题单张竖向、单张极宽、两张混合、两张大比例差异、两张方形、短窗口两张方形、极矮窗口单张竖向、超矮窗口两张方形、三张、短窗口三张和四张），验证完整展示、紧贴高度、极宽图不拉伸、短窗口缩小高度上限、超矮窗口不塌成 1px 而是滚动兜底、第三张开始滚动、后续图片不改变边框与前两张尺寸。

### Documentation
- README 与验收记录补充摘录高清渲染、前两张自适应边框、手动缩放与自动调整的关系及边界。

## [1.28.0] - 2026-12-19

### Changed
- “打开文档”选择器默认把文件夹排在前面，其余条目按修改时间从新到旧排列（最新修改的在前）；时间相同或无法取得时间时按名称自然顺序排列。
- Host 的 `/list` 为目录项补充 `modifiedAt`，并在截断到前 800 项之前按上述顺序排序；路径无法由 Host 直接读取修改时间时保留名称顺序，列出目录和打开文件不受影响。

### Added
- 研读界面顶部右侧新增“对话动态”铃铛按钮（位于问答与诊断按钮之间）：按“等待你处理”“正在工作”“未读结果”分组显示 DSH 会话，角标只显示未读结果数；工作开始、进行中或等待处理只影响列表，不产生角标或提示。归档、空白和子代理会话不列入，点击一行可打开对应对话。
- 对话动态的行支持悬停和键盘聚焦预览：通过 DSH 的 Session Remote 读取最近 20 条消息，只提取最近的用户/助手文字（最多 3 条，每条最多 200 字），不包含思考过程、工具事件或流式内容；预览显示时通过 `aria-describedby` 关联到对应行，预览本身可聚焦滚动，异步到达的消息区域以 `aria-live="polite"` 播报，菜单滚动时同步预览位置。点击行清除本地未读标记。
- 对话从运行中明确变为非运行（`running === false`）时，在铃铛按钮附近弹出“对话已结束 / 对话失败”提示并播放一段 Web Audio 短音效，约 5 秒后自动消失，同时在本地加入未读结果；工作开始、进行中、等待处理，以及状态未知时不触发提示或音效。“对话失败”仅在 DSH 状态明确报告失败时显示，“对话已结束”只表示运行停止，不保证成功。同一轮结束多个对话时按结束、失败分别汇总成“N 个对话已结束”和“N 个对话失败”的提示；已有提示消失前完成的其它轮次会追加到同一弹窗，每条消息独立计时，弹窗高度受视口限制并在内容过多时内部滚动。对话动态列表已经打开时，提示改在列表顶部内联显示，避免遮挡列表头部。弹窗可通过关闭按钮或 Escape 清除，打开对话动态列表时也会清除已有提示。音效在首次用户操作时预热音频上下文，组件卸载时释放；AudioContext 不可用或浏览器未允许播放时静默降级，不影响提示显示。
- 点击一行打开会话失败时显示本地化提示，并且只在打开成功后清除本地未读；本次运行结束不会替用户把未读标记写入 DSH。
- “对话动态”浮层头部新增“全部已读”按钮：只处理“未读结果”分组，逐条调用 DSH 的 `uiSession.sessionStatus.mark(id, false)`，成功项同时清除本地未读，失败的条目继续保留；全部成功、部分成功、全部失败分别给出提示，成功提示报告本次标记数量而不是无条件声称“全部”。没有未读时按钮禁用；标记期间用 `aria-disabled`/`aria-busy` 保持键盘焦点；会话状态服务没有 `mark` 方法时不显示该按钮。
- 按钮通过可选注入复用 DSH 的会话列表、工作区、会话状态、Session Remote 和打开会话服务；缺少这些服务时按钮隐藏，研读仍能加载，不提高 `engines.dsh` 要求。
- `scripts/test-file-browser.mjs` 增加排序回归：文件夹优先、文件按修改时间倒序、同时间按数字名称排序，以及缺少时间时保持可预测的顺序。
- `scripts/smoke-host.mjs` 增加 `/list` 集成回归：实际创建带不同修改时间的文件和目录，确认 Host 返回的顺序和 `modifiedAt` 字段。
- `scripts/test-activity.mjs` 增加 12 项回归：分组与过滤、状态文案、运行结束检测（含工作开始和 running 未知时不提示）、多条完成提示汇总、按钮旁弹窗定位与最大高度、Web Audio 音效预热/释放与静默降级、已读结果汇总、消息预览提取、20 条消息读取预算、可用性桥接、双语字典，以及按钮、完成弹窗（含列表内联与关闭）、预览关联和可选服务注入的静态接线。

## [1.27.0] - 2026-12-16

### Changed
- “打开文档”改为文件管理器式的选择器：左侧是快速访问（主目录、实际存在的桌面/下载/文档、工作区、最近打开），顶部有后退/前进/上一级、可点击的面包屑路径、筛选已列出的项目、图标/列表视图切换和刷新；窄窗口下用工具栏的“位置”按钮展开快速访问。主区域用图标网格或带名称/类型/大小的列表显示文件夹和文档。
- 单击文件夹进入，单击文档选中并填入文件名框，双击、按 Enter 或点“打开”打开文档；底部可以直接输入文件名或完整路径，文件类型筛选提供可阅读文档、所有文件、PDF、Word 和 PowerPoint，默认只显示可阅读文档和文件夹，“所有文件”中仍会列出不支持的格式但不能打开。
- 输入路径时先向 Host 查询它是不是文件夹，再决定进入目录还是打开文件，因此名称带点的文件夹不会再被按扩展名误判；`~` 会展开为主目录；路径输入支持控制条上的铅笔按钮或 Ctrl/⌘+L。
- 搜索框可以即时筛选已列出的项目（忽略大小写，匹配文件名）；Host 每次最多列出前 800 项，界面会明确说明截断范围，筛选只覆盖已列出的项目，其他文件可输入完整路径打开。列表视图的首行提供名称/类型/大小列；加载、空文件夹、无匹配、不支持格式、打开失败和正在打开都有独立提示；默认筛选下若文件夹里只有不支持的格式，空态会说明原因并提供“显示所有文件”按钮。视图选择保存在浏览器 localStorage。
- 清空搜索后焦点回到搜索框，退出地址编辑后焦点回到地址编辑按钮；目录刷新移除当前焦点时会把它恢复到弹窗内，Escape/Tab 不再落到后面的 DSH 页面。宽度 ≤760px 时侧栏不再直接消失。
- Host 的 `/bootstrap` 新增 `places`：只有在文件服务确认是目录时才返回桌面、下载、文档快捷入口；按主目录和 OneDrive 根目录下的英文/中文名称依次探测，缺失或无法读取不会让启动失败。
- 客户端请求出错时保留 Host 返回的 `error.code`，让选择器可以区分“目标不是文件夹”和真正的读取错误。
- 粘贴 Windows“复制文件地址”产生的带外层引号路径时先去掉引号；初始目录按上次目录、优先目录、默认目录和主目录去重后依次回退，已被用户新导航取代的请求不会再触发回退或换回默认目录。
- 用户关闭选择器后，正在进行的打开如果失败，不再自动把选择器重新弹出，改为页面提示；选择器仍然打开时继续在弹窗内显示错误。

### Added
- `scripts/test-file-browser.mjs`：覆盖文件夹在各类型筛选中始终可见、文档能力以 Host 的 `supported` 为准、PDF/Word/PowerPoint 扩展名分组、搜索大小写与空白处理、异常输入、粘贴路径的引号/相对路径/`~`、初始目录回退顺序、历史前进项裁剪与边界，以及弹窗布局接线；接入 `npm test`。
- `scripts/smoke-host.mjs` 增加 `/bootstrap` 的 `places` 回归：存在、缺失和无法读取的快捷入口分别处理。
- `scripts/test-new-chat.mjs` 增加“打开失败时选择器是否仍在打开”的回归：关闭后只用 toast 提示，不重新弹窗。

### Documentation
- README 和验收记录补充文件管理器式选择器的使用方式、Host 快捷入口规则与验收边界。

## [1.26.0] - 2026-12-13

### Changed
- 支持 DSH 0.3.0-rc.1：`engines.dsh` 在保留已核实版本的 0.2.2-rc.1、rc.3、rc.5 之外加入 `^0.3.0-rc.1`，修复升级 DSH 后插件管理器以 `incompatible-version` 拒绝整个 bundle、研读入口消失的问题。
- 按 0.2.2-rc.5 → 0.3.0-rc.1 的六组升级指南（v0.2.2-rc.5、v0.2.3-alpha.1～alpha.4、v0.3.0-alpha.1）逐项核对本插件实际用到的 Host、Client 表面，未发现需要改代码的接口变更：`ctx.webServer.register`、`ctx.tools.register`（工具注册语义改为路由到根注册表，作用域注册仍可用）、`ctx.slots.inject/register`、`ctx.locale`、`ctx.theme` 与 `theme/change` 事件、`ctx.get('layout')`、`fs.readBytes`、`llm.stream`/`listProviders`/`listModels`/`resolveModelInfo`、`agentDefaultModel.currentSelection`、`attachments.saveImage`、`officeKit.convert`、`workingDirectory`、`workspaceRegistry`、`deepseekAccount` 均保持原签名。
- 客户端在 React 19 下运行：`client.js` 只用 `createElement` 与 hooks，未使用 React 19 移除的 `ReactDOM.render`、`findDOMNode`、字符串 ref、`defaultProps` 或 `propTypes`，因此不需要迁移。

### Documentation
- README 兼容表与验收记录补充 0.3.0-rc.1 的核对范围、实测方式与验收边界。

## [1.25.0] - 2026-12-10

### Changed
- 单页阅读时页面在预览区内居中：页面比预览区矮时上下、左右都居中（原来固定在顶部，下面留一大片空白）；页面比预览区高时仍从顶部开始，不会裁掉上边缘。
- 居中由弹性格局完成，打开/关闭聊天栏、拖动分界线改变宽度、窗口缩放后按新的预览区重新居中，不会残留按旧宽度算出的偏移。
- 连续页模式在整摞页面比预览区矮时也整体居中；滚动容器的上下内边距改为对称，居中时不再有像素级偏移。
- 新增 `scripts/layout-check.mjs`：用无头 Chromium 真实排版验证“页面中心 = 预览区中心”，覆盖聊天栏开/关、竖版/横版、适合页宽/适合整页和连续页七种布局；无浏览器时跳过。

### Documentation
- README、验收记录补充预览区居中的规则、边界与自动回归方式。

## [1.24.0] - 2026-12-05

### Added
- 双击预览与聊天栏之间的分界线即可把聊天栏宽度恢复为默认值（382px，窗口过窄时按可用宽度收紧），恢复后的宽度照旧写入浏览器 localStorage；分界线的悬停提示注明这一操作。

### Documentation
- README、验收记录补充双击恢复聊天栏默认宽度的说明。

## [1.23.0] - 2026-12-05

### Changed
- 引用依据改为页面高亮：点击回答中的引用角标后，直接显示来源页图片，并在页面上用黄色高亮框出被引用的原文行，不再重复显示文字版原文；引用来自 @ 文档时同样显示该文档的页面预览。
- 公式行常被提取拆成多个文字块（分数线、上下标各自成块），客户端把同一视觉行的碎片矩形合并为一个高亮带，避免公式上出现零散小方块遮挡。
- 提高引用预览清晰度：页面按 2400px 宽渲染（原来 900px），引用弹窗加宽，并支持“适应宽度、125%–300%”缩放；打开时自动把第一处高亮滚动到视野中央。
- PDF 提取为每个文字块记录页面相对坐标（`rects`），`/evidence` 随引用返回，供客户端在页面图片上定位；Word/PPT 转换页同样生成坐标。
- 没有页面图片的来源（未转换的 Word/PPT 文字单元、图片加载失败）仍回退为原文文字和提示，不猜测位置。

### Documentation
- README、验收记录同步引用预览的新交互与回退规则。

## [1.22.0] - 2026-12-05

### Added
- 多处引用：反复按 `Q` 或点浮动菜单里的“追问”，可把选中的文字或 Ctrl/⌘ 框选区域追加到输入框上方的引用区；一次最多 4 处，可逐条移除，发送时合并为同一次提问。待发送引用会随对话草稿一起恢复。
- 区域引用附图：引用区中的区域截图改为图片卡片，显示缩略图；鼠标悬停可查看更大预览，点击可在独立大图浮层中查看完整截图（Esc 关闭）。
- 回答和历史问题上方也按顺序显示每一条引用；区域截图同样支持悬停预览和点击大图。

### Changed
- Host `/ask` 新增 `selections` 数组：提示词按“引用 1、引用 2…”列出处数和页码，并按顺序把多张区域截图交给支持图片的模型；旧版单条 `selection`/`selectionCrop` 请求继续兼容。
- 纯区域引用且当前模型不支持图片时，在开始生成前给出明确错误，不发送缺少截图的半截提示词。
- 同一选区重复加入、超过 4 处时会给出提示，不会静默覆盖已有引用。

### Documentation
- README、验收记录补充多处引用、区域截图预览和大图查看；数据说明注明待发送引用随对话保存，摘录仍只在当前会话内存。

## [1.21.0] - 2026-12-04

### Added
- 框选摘录：按住 Ctrl/⌘ 在页面上拖出区域后，按 `Z` 或点浮动菜单里的“摘录”，截图保存到右上角“摘录”面板；支持跳回框选位置、单条删除和清空。摘录只在本次阅读会话内保留，不落盘。
- 查找、目录、Token 用量和摘录卡片都可以拖动标题移动、拖右边/底边/右下角改变大小，位置和尺寸保存在浏览器 localStorage；聊天栏左边缘可拖动调整宽度。

### Changed
- 文档搜索在 `F` 之外新增 Ctrl/⌘+F；搜索框内再按 Ctrl/⌘+F 会重新聚焦并全选关键词，不再触发浏览器页面查找。
- 搜索浏览时不再自动收紧面板高度，改由用户拖动/缩放决定。

### Documentation
- README 与验收记录补充框选摘录、面板拖拽、Ctrl+F 和 `Z` 快捷键。

## [1.20.1] - 2026-12-04

### Changed
- 默认补读轮次由 3 轮提高到 6 轮（即 `readingMaxRounds` 当前允许的最大值）；每轮最多 3 次工具操作、单题累计 8 个阅读单元和 Token 总预算保持不变，预算不足时仍会提前停止。

### Documentation
- README、验收记录与 Token 用量面板中的默认阅读限制同步为 6 轮。

## [1.20.0] - 2026-12-03

### Added
- 问答侧栏底部新增 Token 用量条：默认显示本对话累计消耗和回答次数，点开后列出输入、输出、推理、缓存命中 token，以及模型上下文窗口、单次提问输入上限、单次回答输出上限、单次提问总预算和阅读轮次/单元限制。
- 同一面板读取 DeepSeek 账号的充值余额与赠送余额（未登录、无账号服务或查询失败时只显示状态，不影响问答），并提供“查看用量”“充值”链接与手动刷新。
- Host 新增 `GET /usage`：按当前选择（或 DSH 默认）模型解析实际窗口并计算插件预算；账户接口可选，超时即降级。

### Changed
- 对话用量按每条回答保存的 `usage` 汇总（一次回答内的多轮工具调用已由 Host 合并），编辑或分支后只统计当前分支保留的回答；更早回答没有 `usage` 时不估算，显示“尚无用量记录”。
- 停止生成时也保留已产生的 `usage`，中断的回答不会从累计统计中消失。

### Documentation
- README 补充 Token 用量与额度、完整限制清单；修正 `maxAnswerTokens` 默认值的文档为 16,384。

## [1.19.0] - 2026-12-03

### Added
- 问答输入框新增 @ 引用：输入 @ 或全角 ＠ 弹出选择栏，按阅读时间从新到旧列出打开过的文档；同一选择栏支持输入地址，边输入边列出该地址下的文件夹和可阅读文档，可直接继续往下钻取。
- 选择后插入 `@文档名` 并固定为本次提问的引用（输入框上方显示可移除的引用标签），最多同时引用 4 份；编辑历史问题会恢复它当时的引用。
- Host 新增文档库：打开文档时按路径记录标题、类型、大小和最近打开时间，重启后仍可提供“最近阅读”；只记录路径和显示信息，不保存正文。
- 引用文档在模型上下文中以紧凑资料卡出现（标题、类型、阅读单元数、字数、路径、受限的结构概览，以及按问题检索到的少量片段），不发送整本书；需要更多内容时模型用文档工具按需检索和补读。
- 文档工具新增 `document` 参数：`current` 表示当前文档，`R1`、`R2`… 表示 @ 引用的文档。学习模式的“不能提前读后文”边界只作用于当前文档；引用文档只读正文，不提供页面图片。
- 回答中引用其他文档时使用 `[R1·B12]`、`[R1·第 3 页]` 标注，与当前文档的 `[B12]`、`[第 3 页]` 区分。
- 新增配置 `maxReferenceDocs`、`referenceContextChars`、`libraryDirectory`。

### Changed
- 引用文档不会在后续追问中重复附加全文或整份上下文：历史只记录“同时 @ 引用了哪些文档”，要重新使用请在输入框中再次 @。

### Fixed
- 修复 `[第 2 页 · B28–B31]` 这类“页码 + 块号”组合引用无法识别、只显示为纯文本的问题；现在组合标注（两种顺序）、块范围以及 `[R1·…]` 引用都会渲染为可点击角标。当前文档的组合角标可预览并跳转；@ 文档的角标会打开该文档里对应的原文片段，不会跳到当前文档。
- 引用角标的解析不再依赖顺序，`[R1·第 2 页 · B28]`、`[B28–B31 · 第 2 页]` 等模型实际写出的形式都能定位；提示词同步说明组合写法。

### Documentation
- README、验收记录与开发说明补充 @ 引用、文档库、上下文预算和已知限制。

## [1.18.0] - 2026-11-20

### Added
- 工具栏新增“校准书页”：指定 PDF 物理页与书上页码的一组对应关系，按固定偏移显示/跳转；PDF 与书页输入框并存，G 优先书页；支持清除校准、无书页前言及截取片段的范围校验。
- 校准按文档路径原子保存到 Host 独立目录，重启、浏览器端口变化后仍可恢复；失败显示原因/重试，不修改原文件或原有引用、批注和阅读坐标。
- 搜索新增大小写与整词选项，同一段每次命中独立列出并定位；新增对应回归。

### Fixed
- 搜索列表与页内标黄统一 Unicode 兼容归一化、空白、软连字符和换行断词处理，修复连字、全角与重复命中匹配不一致。

### Documentation
- 记录用户已完成 1.17.11 真实交互验收且体验完善；与本轮新功能自动验证范围分别说明。

## [1.17.11] - 2026-11-19

### Fixed
- 核对 DSH 0.2.2-rc.3 → rc.5 升级指南与当前服务契约，加入明确的 rc.5 兼容声明，修复更新 DSH 后研读插件被版本检查阻止加载的问题；保留已验证的 rc.1、rc.3。
- 适配新版 `CONTENT_REFUSED` 模型流终止码，明确提示供应商拒绝请求，保留部分回答和诊断错误码，不自动重试；增加终止流回归。

## [1.17.10] - 2026-11-17

### Changed
- W/S 与上下方向键采用逐帧连续滚动和短暂起步加速，点按小幅微调，不再依赖系统按键重复间隔产生 80 像素跳动；松键即停，换向及时响应。
- 切换输入焦点、弹窗、文档或阅读模式，窗口失焦、页面隐藏及鼠标操作时终止键盘滚动，避免遗留动画。

## [1.17.9] - 2026-11-17

### Added
- PDF 阅读区支持 Ctrl+滚轮向上放大、向下缩小，复用加减号的 25 个百分点缩放、25%–300% 范围、阅读位置恢复和本地记忆；拦截区域内浏览器整页缩放，按钮提示显示新快捷键。

## [1.17.8] - 2026-11-17

### Added
- 历史对话标题由对话所选模型结合提问、回答与引用原文总结，回答完成后更新；打开文档时后台逐条补全旧对话标题，随记录持久化。
- 历史对话显示标题总结进度、失败原因和重试；失败保留原标题。请求限制文字范围，不发送图片与思考过程，并设置超时及离开文档时取消。

### Fixed
- 标题异步返回时保留最新消息、草稿和阅读会话；删除、切换文档或生成新回答后拒绝过时结果，自动保存保留模型标题。

## [1.17.7] - 2026-11-17

### Added
- 新增 C 快捷键，解释当前文字或区域选区；与浮动工具栏“解释”使用相同操作，并在按钮提示中显示快捷键。输入框、输入法组词、组合键和长按重复保护沿用现有快捷键规则。

## [1.17.6] - 2026-11-17

### Fixed
- 核对 DSH 0.2.2-rc.3 的 Host/Client 服务与升级指南后，将其加入明确兼容版本列表，修复升级 DSH 后插件被版本检查禁用的问题；保留 0.2.2-rc.1 兼容。
- Office 转换优先使用新版 `officeKit` 服务，兼容旧版 `officeToPdf`；转换组件缺失时返回明确的不可用错误，允许安装组件后重试。
- 清单检查增加 DSH 兼容声明与锁文件一致性校验；HTTP 回归覆盖两代 Office 服务与组件缺失后重试。

## [1.17.5] - 2026-11-15

### Fixed
- 翻译结果使用与问答相同的 Markdown/LaTeX 渲染器，支持行内、独立公式及公式编号；复制仍保留原文。
- 识别并解析范围引用（例如 [B169–B175]），兼容连字符、长短横线及省略第二个 B 的写法；点击可预览范围原文，保留截断提示和来源校验。

## [1.17.4] - 2026-11-13

### Fixed
- 模型生成时不再强制滚动到底部。用户向上滚动后保留当前位置；仅停在底部时跟随新内容，手动回到底部可恢复跟随。取消原先 160px 的近底部吸附，完成、错误或取消也不抢回视口。

## [1.17.3] - 2026-11-13

### Added
- PDF 单页和连续阅读中，鼠标拖选英文时实时将首尾补齐至完整单词；支持反向拖选、跨文本片段、缩写和连字符词。中文与标点边界保持原样，Ctrl/⌘ 区域框选不变。

## [1.17.2] - 2026-11-13

### Added
- 消息底部统一的图标按钮操作栏：复制原文、编辑问题与创建分支；编辑面板区分主操作、分支和取消按钮，提供复制成功反馈。
- 原文复制直接使用保存的消息文本，保留 Markdown、LaTeX、空白与代码，不混入渲染节点、引用预览或模型思考过程。

### Fixed
- 默认问答输出额度从 4096 提至 16384 tokens，保留显式配置及模型窗口约束；达到额度时保留已有正文并明确报告截断，不再冒充正常完成。
- Host 记录模型结束原因、错误码和用量；缺失模型结束标记或浏览器响应终止帧时报告中断，保留已收到内容。客户端取消信号传递至实际请求。
- 模型失败时刷新暂存的首行正文，避免尚未出现换行的部分回答被丢失。

## [1.17.1] - 2026-11-13

### Changed
- 模型选择移至问答输入框底部，与发送快捷键提示同一行；翻译页在目标语言行保留紧凑模型选择。
- 历史对话入口移至问答/翻译标签旁，点击以绝对定位浮层展开，不占据文档流，不推动消息和输入框。支持点击外部或 Escape 关闭，保留切换与删除操作。

## [1.17.0] - 2026-11-13

### Added
- 按文档自动保存多段对话，历史列表支持切换与单独删除；保存并恢复草稿、引用、模式与模型，迁移旧版浏览器问答。
- 历史问题可编辑后重新提问，或编辑后创建独立分支；每条消息可从该位置创建分支，保留原会话。
- 从 DSH 已配置的模型目录选择问答、翻译、主动概览及补读模型；保留跟随全局默认的选项，不修改全局模型设置。

### Changed
- X 和新对话按钮保留旧会话并新建会话，继续引用当前文字/区域选区及聚焦输入框；不再清空历史。
- 对话写入 Host profile 数据目录，浏览器备份标记未同步修改与删除，保存失败可重试；流式请求按文档、会话和取消令牌隔离。

## [1.16.7] - 2026-11-13

### Changed
- npm 包名改为 `study-reader`，同步 Host bundle、Client 模块标识和锁文件；保留原入口 ID、浏览器存储键、Host 数据目录与 API 路径。
- 添加公开 npm 发布配置、仓库与问题反馈链接，文档增加包名安装与旧本地包迁移说明。

## [1.16.6] - 2026-11-13

### Added
- X 直接开始新对话：清空当前文档问答与草稿、取消旧生成并聚焦问答输入框；有文字或区域选区时自动附上引用，不自动发送问题。新对话按钮共用重置逻辑并保留确认框。
- 输入框、输入法组词、修饰键和弹窗中不触发 X；长按激活键不会向刚聚焦的输入框灌入字母。

## [1.16.5] - 2026-11-13

### Fixed
- 补齐“继续上次阅读”：按规范化文档路径保存页码和页内横纵位置；打开同一文件时等待页面准备完成再恢复，单页和连续页共用，避免初始第一页覆盖原有记录。
- 阅读位置另存于 Host profile 数据目录，并以浏览器记录作为备用；DSH 重启后网页端口变化不再导致已保存的文档位置失效。
- 文档切换、关闭及页面隐藏前刷新位置保存；后台写入保留顺序，旧请求不能倒写同一窗口的较新记录。无效坐标与损坏记录会明确处理。

### Verification
- 1.16.4 已使用运行中的 DSH、原测试 PDF 和真实模型复测：第 76、79 页图片成功注入，第二轮输入估算 24,495 tokens，保留学习模式当前页限制；真实模型公式可由当前 Host 提供的 KaTeX 转换。详见 `ACCEPTANCE.md`，浏览器目视验收仍待完成。

## [1.16.4] - 2026-11-12

### Fixed
- 问答与译文支持行内和独立数学公式（`$…$`、`$$…$$`、`\(…\)`、`\[…\]`），使用同源本地 KaTeX 及字体；代码片段保持原样，禁用受信任 HTML/链接命令。
- 默认单次输入预算从 24,000 提高到 196,608 tokens，累计预算从 96,000 提高到 786,432 tokens；实际仍受模型上下文窗口及输出预留约束。
- 补读图片超预算时先压缩可替代的文字上下文，再按剩余预算保留可容纳的图片；只把实际注入模型的页面记为已读，未注入页面可重试。
- 保留学习模式当前页补读及后文图片限制，用户主动框选仍作为原始引用处理。

## [1.16.3] - 2026-11-12

### Documentation
- 补齐从源码安装、插件管理器安装、更新/卸载、版本核对和已验证环境说明；兼容清单限制为已核实的 DSH 0.2.2-rc.1，Node.js 要求 >=22.13.0。
- 更正本机 Host 处理与模型推理的区别，说明发给供应商的文字/上下文/截图、本地浏览器与批注/附件存储及公开反馈脱敏。
- 增加可重复的完整可达 Git 历史扫描及发布前审查记录；不改写历史或提交作者。
- 精简用户文档中的本机调试过程、过期版本验收和固定性能数字；一次性性能探针归档为不随仓库提交的本地材料。

## [1.16.2] - 2026-11-12

### Fixed
- 多页图片补读逐页保留成功结果，并按页返回失败原因；某页渲染失败、额度不足或不允许读取时，不再丢弃同批其他成功页的图片。
- 成功图片标注本批附件序号，轨迹只记录实际成功页并另存失败明细；仅模型上下文接受的成功页消耗已读/图片额度并进入缓存，重复混合请求复用成功图片、允许失败页重试。
- 保持学习模式当前页图片（包括局部裁切）及后文的禁读规则；整次输入预算和取消检查不变，未注入结果不误记为成功。

## [1.16.1] - 2026-11-12

### Fixed
- 搜索跳转携带关键词和结果上下文；等目标页文字层渲染完毕并完成页级位置恢复后，再滚动到命中文字，而不是停留页顶。优先使用提取模型的物理 PDF 页号。
- 搜索结果页面的命中词以黄色标记，当前结果有更醒目的黄色及边框；支持跨文字片段、换行、全角/合字、组合音符和大小写映射，不修改文字节点或浏览器选区。
- 单页/连续页共用定位及标记；渲染开始清除旧就绪标记，缩放或重新加载后重新计算坐标，连续页邻页高度变化可短暂校正，用户主动滚动后停止校正。
- 浏览结果时收紧搜索面板高度，为原文保留空间；退出搜索保留最近标记，换关键词或文档清除，不保存为批注。无法在页面文字层匹配时明确提示。

## [1.16.0] - 2026-11-12

### Added
- 阅读区快捷键：←/A 上一页、→/D 下一页，↑/W 与 ↓/S 滚动，G 聚焦页码并 Enter 跳转，+/− 缩放；Alt+A/D 与 Alt+←/→ 阅读历史等价。
- F 搜索、O 目录开关、Q 聚焦提问并携带选区、T 翻译选区、E 保存高亮、R 添加批注并聚焦备注；按钮增加对应快捷键提示。
- 搜索输入与结果浏览分离：输入框内正常打字，Enter 后用 A/D、W/S 或对应方向键循环浏览，F 修改关键词，Esc 退出回 PDF；搜索浏览期间不触发阅读翻页。

### Fixed
- Esc 由最上层弹窗处理，批注编辑先退回列表，再退出至 PDF；页码 Enter/Esc 及其他弹窗退出恢复 PDF 焦点并保留滚动位置，避免重复监听器同时关闭多层。
- Ctrl/⌘ 框选主动聚焦 PDF，避免选区快捷键误写进原先的输入框；中文组词、文本编辑、系统修饰键和 Shift+方向键保持正常行为。
- 长按 Esc 只退出一层，长按 F/Q/R/G 不向新聚焦的输入框重复写入字母；翻页、滚动、缩放和结果浏览允许重复。

## [1.15.0] - 2026-11-12

### Added
- 原貌阅读支持适合页宽、适合整页、25%–300% 缩放，保留高亮坐标；单页和连续页统一适用，支持混合横竖页面。
- 阅读导航历史（最多 80 个位置），工具栏返回/前进、阅读区 Alt+←/→ 和鼠标侧键；返回时恢复页内相对位置，聊天编辑不受影响。
- 回答引用可点击预览原文和页面图片，明确点击后才跳转；处理 B 块号、物理 PDF 页和原始幻灯片标签，拒绝无效引用，不猜测 Office 转换页映射。新提示要求关键结论附依据并区分原文与推导。
- 页面书签、文字/区域高亮、带标签的批注，全书列表搜索、类型筛选、编辑、删除和跳转，页面小标记直接编辑；跨页文字高亮要求分开选择。
- Host 文件持久化批注、按规范化绝对路径隔离、并发串行与原子替换、数据损坏保护；可选 annotationDirectory；共享 study_annotations 工具。
- Office 转换后的页面可通过相同页面图片接口用于引用预览；较大缩放和异常长页面限制光栅像素数。

## [1.14.1] - 2026-11-12

### Added
- PDF 原貌页面跟随 DSH 当前明暗主题，支持手动切换、跟随系统和深色自定义主题；单页/连续页、PDFium/PDF.js 以及 Office 转换页面共用显示层适配。
- 夜间以深色纸面、浅色文字显示；滤镜仅作用于画布，不影响文字选区、区域引用和发送给模型的原始截图。彩色图像会经过夜间配色转换，查看原色可切回浅色主题。

### Fixed
- 页面加载占位、错误占位、加载状态提示及旋转指示器使用宿主主题色，避免夜间加载时出现白色占位。
- 通过主题服务订阅变化，切换无需重渲染页面；插件卸载时清理监听及样式。

## [1.14.0] - 2026-11-12

### Added
- 受限模型自主补读：查目录、搜索正文与目录、按单元读取正文或 PDF 整页/局部图片，默认 3 轮、8 个全文补读单元，每轮最多执行 3 次操作。
- 侧栏补读进度、原因、结果、页码跳转；上下文面板显示每轮真实模型请求、工具定义、预算、用量和阅读记录，复制功能包含这些记录。
- 每次输入与累计 Token 预算、模型窗口和输出重试预留；预算不足时优先缩减更早历史，补读达到轮次上限后撤去工具收束作答。

### Fixed
- 历史优先保留最新完整问答轮次，并携带原文、页码、块号和截图坐标；不再在预算不足时保留较早消息而丢掉最新追问。
- 完整文档上下文按预算裁剪，超长段落保留命中点附近；先按相关性选取再按文档位置排序；学习模式可找回已读的重要定义。
- 翻译先保留选区附近正文再分配邻接内容；修复截断状态与重复当前段落。
- 学习模式按实际物理页限制旧锚点，空白/扫描页不会沿用未来页正文；工具返回的命中和邻接文字同时受块号与页号约束。
- 读取结果被预算拒绝、部分图片失败或取消时，不进入成功缓存和已读计数。
- 保留流式正文；工具轮次的临时前言和继续阅读标记会清除；推理、工具调用 ID 和供应商 replayState 随后续请求保留。

### Changed
- 自主补读的初始文档文本最多 8,000 字，图片按问题/文字质量选择，替换旧的单次 JSON 选页调用。
- 概览明确标注为目录与章首页生成的辅助材料，不再在问答结束后自动调用模型生成。
- 用量合计所有轮次和空回答重试，耗时包含问答准备阶段；每轮请求保存独立快照。

## [1.13.2] - 2026-11-12

### Fixed
- Ctrl / ⌘ 框选区域后，矩形与翻译/追问/解释菜单一起保留；选择动作后
  再一起消失，切换翻译目标语言不会提前清除矩形。
- 按 Esc、点击菜单外部、滚动或调整窗口大小时取消区域选区，防止固定
  坐标的矩形留在已移动的页面上。普通文字选择保持原有行为。

## [1.13.1] - 2026-11-12

### Fixed
- 单页和连续页的 PDF.js 文字层先在脱离文档的容器中构建，再一次性
  装入原有文字层；避免逐个插入文字时反复触发 DSH 全局样式计算。
  每 128 个文字项目让出一次任务，密集页面也能处理输入与取消。
- 提交文字层前检查渲染是否已取消、目标节点是否仍为本次节点；在
  PDF.js 初始化后固定 viewport 像素尺寸，保留文字选择的缩放与坐标。
- 连续页用稳定的“是否相邻”标记代替不断变化的页码距离，避免每次
  跨页让整份文档的页面组件重新执行；保留前后各 2 页的画布和文字层。
- 删除重复的当前页预热提取，减少与实际页面文字提取竞争；图像解码
  后再次检查取消状态，避免快速翻页继续启动旧文字任务。
- 修正 `version:check` 指向不存在脚本的问题，统一调用 `scripts/check.mjs`。

## [1.13.0] - 2026-11-11

### Changed
- PDF 原貌不再把整份文件下载到浏览器再交给 PDF.js：`/preview` 的
  Range 路由直接按字节范围读磁盘，PDF.js 只取 xref、页面字典和文字流。
  避免首屏复制整个文件，以及在渲染进程长期保留整份 ArrayBuffer。
- 连续页的相邻页预取改为分级：当前页立即开始，前后各 1 页在 120 ms
  后开始，再远一页仍等 600 ms。翻到下一页时页面图通常已经就绪，同时
  不会一次启动五个 PDFium 渲染。
- PDF 阅读区预留滚动条位置（`overflow-y: scroll` +
  `scrollbar-gutter: stable`），并把页面宽度量化到 16 px，减少滚动条
  出现/消失时宽度来回变化造成的重复页面请求和文字层重建。
- 目录还在提取时，右上角目录按钮先以禁用态出现（提示“目录加载中…”），
  提取完成后启用；没有目录的文档在提取结束后仍隐藏该按钮。

## [1.12.2] - 2026-11-10

### Changed
- Performance: reasoning-only frames are coalesced at 120 ms instead of one
  React update per animation frame; the whole chat no longer re-renders for
  every reasoning token.
- The reasoning panel is collapsed by default while generating (the header
  still shows **正在思考…** and the character count); click it to watch live.
  This keeps the growing reasoning text out of the layout unless requested.
- `Markdown`, settled message bubbles and settled translation cards are
  memoized, and chat auto-scroll ignores reasoning-only updates, so previous
  answers are not re-parsed or re-laid-out on every frame.
- Context thumbnails are requested at 420 px through `/context-image?w=420`;
  clicking still opens the full-size page/crop image. Opening a context panel
  no longer renders several full-size 1200 px pages at once.

## [1.12.1] - 2026-11-09

### Fixed
- Expanding **查看注入的上下文** showed a plain `HTTP 404`. The panel passed the
  already-absolute `contextPath` into `apiGet`, which prefixes `APP_BASE` again,
  producing `/api/dsh-study/api/dsh-study/context`. It now requests the relative
  `/context?...` path; image URLs keep using the absolute path for `<img>`/links.

## [1.12.0] - 2026-11-09

### Added
- **Injected context panel**: every Q&A answer and every translation now has
  an expandable **查看注入的上下文** section. It shows the exact system prompt,
  the user message (document context, history and question), the ordered image
  attachments with thumbnails, reading position, image/character/estimated
  token counts, context trimming, book-brief injection, pages requested by the
  planner, status, duration and token usage. The system prompt and user message
  can be copied separately or together.
- **Reasoning panel**: when the model emits reasoning, answers and translations
  show an expandable **思考过程** stream. It opens automatically while the answer
  is still being generated and can be collapsed or copied afterwards.
- Host-side context records (`lib/context-log.js`) keep the last 12 requests per
  document in memory (up to 8 documents). `GET /context` returns one record;
  `GET /context-image` reproduces each attached page or crop with the same
  PDFium rendering/cropping pipeline. Nothing is written to disk or the Session.
- The answer/translation `meta` NDJSON frame now carries a `contextId`, and
  `reasoning-delta` chunks are forwarded as `reasoning` frames.
- `scripts/smoke-context.mjs` and `scripts/smoke-host.mjs` cover the context
  log, reasoning capture, NDJSON frames, context record and image route.

### Changed
- `lib/llm.js` collects `reasoning-delta` text, returns it with the completion
  result and retries still preserve both attempts' reasoning.
- Prompt builders report context/history sizes used by the inspector.

### Known limits
- Context records are memory-only; after a DSH restart or 12 newer questions
  for the same document, older panels report an expired record.
- The overview flow runs in batches; its context panel merges every batch into
  one record separated by `第 N / M 批` markers instead of showing one entry per
  batch.

## [1.11.1] - 2026-11-07

### Changed
- Region quoting is now **Ctrl/⌘ + drag** over a page; a plain drag keeps the
  browser's text selection. Removed the toolbar toggle so selecting text and
  quoting a region no longer compete for the same gesture.
- The original-view hint now explains the Ctrl/⌘ gesture.

## [1.11.0] - 2026-11-07

### Added
- **Region quote**: enable 区域引用 in the original toolbar and drag a box over
  any rendered page. The region becomes a normal quote (same selection bar and
  ask/translate/explain actions) and its cropped image is sent to the model.
- Text selections now also carry a normalized crop of the selected area, so a
  quote can be answered from the rendered page even when its Chinese text is
  not extractable.
- Translation accepts an image-only region quote: with a vision model it
  translates the text inside the selected region.
- The crop is attached as the first image and the prompt tells the model that
  it represents the user's quoted source.

## [1.10.0] - 2026-11-07

### Added
- Q&A now attaches the current PDF page as an image to the model, so PDFs
  whose Chinese glyphs lack a ToUnicode map (such as the Easy-RL textbook)
  can still be read and answered from the rendered page.
- Before answering, a lightweight planner asks the model which extra pages it
  needs (up to `visionMaxPages`); Learning mode restricts the plan to pages at
  or before the current page, Re-reading mode may look ahead.
- A whole-book chapter map (chapter titles, page labels and section names) is
  always added to the prompt. Re-reading mode also uses a cached, model-written
  chapter brief once it has been generated.
- The contents panel has an **概览 (Overview)** action: it reads chapter opening
  pages in batches, streams a chapter-by-chapter summary into the chat, and
  caches it for later questions. Re-reading mode also warms this brief in the
  background after an answer when it is still missing.
- Answers can show which pages were read (`参考页：…`).
- The answer call retries once with a larger output budget when a reasoning
  model exhausts `maxAnswerTokens` before producing any text.

### Changed
- `maxAnswerTokens` default raised from 1,800 to 4,096.
- New config: `visionPages` (default `true`) and `visionMaxPages` (default 4).

## [1.9.0] - 2026-11-07

### Added
- Full-text search over the extracted text (top-right **查找** panel), with
  match snippets, page labels and Enter/arrow-key navigation that jumps the
  original view to the hit.
- Diagnostics dialog (top-right **i** button): plugin version, active page
  renderer, PDF.js entry, model/Office availability, document statistics and
  recent problems, with one-click copy for bug reports.
- Keyboard and screen-reader support for dialogs: focus is trapped inside the
  TOC, file browser, search and diagnostics; Escape closes them and focus
  returns to the trigger.
- Friendly error for password-protected PDFs instead of a generic parse
  failure.

### Changed
- The plugin version now has one source of truth: `lib/app.js` reads
  `package.json` and the browser receives it through `/bootstrap`; the PDF.js
  fallback warning and diagnostics no longer hardcode a version.
- Added `npm run check` / `npm run version:check` to catch manifest, lockfile
  and version-reference drift.

## [1.8.0] - 2026-11-07

### Added
- Collapsible contents: only chapter-level entries are shown by default and
  each chapter expands on demand, with a `共 N 章` count in the panel header.
- Chapter-aware grouping keeps slide decks (no chapter level) flat instead of
  hiding every slide behind the first one.

## [1.7.0] - 2026-11-07

### Added
- The contents panel now prefers the PDF's embedded outline (bookmarks),
  including its titles, nesting and destination pages; documents without an
  outline fall back to the font-size heuristic.
- Page indices are remapped correctly when pages without extractable text are
  dropped, so jump targets no longer collapse onto page 0.
- PDF heading fallback ignores formula-only lines such as `A`, `6 Q` or `7.9`.

## [1.6.0] - 2026-11-07

### Changed
- Continuous view keeps the current page plus two pages on each side mounted
  and rendered, so flipping back reuses the existing canvas and text layer
  instead of rendering the page again.
- Turning a neighbouring page into the current one starts it immediately
  without cancelling the work already in flight.
- PDF pages prefetch only the text layer, not the PDF.js operator list, so
  scanned pages are no longer decoded twice in the worker.

## [1.5.0] - 2026-11-07

### Added
- Host-side PDFium (WASM) page rendering encoded as JPEG, with PDF.js serving
  only page count, text extraction and the transparent text layer.
- Current-page-first scheduling, adjacent-page delay and a page-image cache.

### Fixed
- Blurry original view on high-DPI screens (2× page bitmaps).
- Light/dark theme button contrast; zero-specificity form reset.
- White screen when returning from the plugin to the conversation.

## [1.0.0] - 2026-11-06

### Added
- First working release: original-layout reader for PDF/Word/PowerPoint,
  selectable text, contextual translation, Learning/Re-reading Q&A, lazy PDF
  text extraction and a sidebar entry.
