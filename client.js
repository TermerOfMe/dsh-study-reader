/**
 * Browser half of the Study Reader.
 *
 * A full-width main panel (sidebar entry id `study-reader`) with an
 * original-layout document reader, a selection toolbar, a contextual
 * translation tab, and a side Q&A that switches between Learning and
 * Re-reading modes. All model and file work goes through the Host half's
 * same-origin routes; nothing is appended to the DSH Session log.
 */
globalThis.__ModuleLoader__.load({
  id: 'study-reader',
  factory(require) {
    const React = require('react')
    const { createPortal } = require('react-dom')
    const h = React.createElement
    const {
      useCallback,
      useEffect,
      useLayoutEffect,
      useMemo,
      useRef,
      useState,
      useSyncExternalStore,
    } = React

    const PANEL_ID = 'study-reader'
    const APP_BASE = (() => {
      try {
        return new URL('api/dsh-study', document.baseURI).href.replace(/\/$/, '')
      } catch {
        return '/api/dsh-study'
      }
    })()
    const STORE_PREFIX = 'dsh.study-reader.v1.'
    const HTML_CHANNEL = 'study-reader-html-v1'
    // Keep the reading surface and the Z excerpt canvases on the same night
    // transform. CSS uses this for PDF pages; 2D canvases bake it in so a
    // saved excerpt is dark even outside the filtered reader surface.
    const PDF_NIGHT_FILTER = 'invert(90%) hue-rotate(180deg) brightness(.94)'
    const MAX_SELECTION = 8000
    const TARGET_LANGUAGES = [
      ['zh-CN', '简体中文', 'Simplified Chinese'],
      ['zh-TW', '繁體中文', 'Traditional Chinese'],
      ['en', 'English', 'English'],
      ['ja', '日本語', 'Japanese'],
      ['ko', '한국어', 'Korean'],
      ['fr', 'Français', 'French'],
      ['de', 'Deutsch', 'German'],
      ['es', 'Español', 'Spanish'],
      ['ru', 'Русский', 'Russian'],
      ['ar', 'العربية', 'Arabic'],
      ['pt', 'Português', 'Portuguese'],
      ['it', 'Italiano', 'Italian'],
    ]

    const STR = {
      zh: {
        appName: '研读',
        appTag: '读 · 译 · 问',
        openDoc: '打开文档',
        open: '打开',
        close: '关闭',
        cancel: '取消',
        refresh: '刷新',
        up: '上一级',
        home: '主目录',
        workspace: '工作目录',
        recent: '最近打开',
        readingPositionFallback: '阅读位置暂用浏览器备份：本机档案存储不可用，重启后可能无法恢复。',
        noRecent: '还没有打开过文档',
        loading: '正在加载…',
        loadingDoc: '正在解析文档…',
        loadFailed: '加载失败',
        dialogTitle: '打开文档',
        dialogHint: '浏览并选择要阅读的文档，也可以直接输入路径。文件夹在前，文件按修改时间从新到旧排列。',
        pathPlaceholder: '输入文件或文件夹路径…',
        openPath: '打开路径',
        noFiles: '这个文件夹里没有可阅读的文档。',
        unsupportedFile: '暂不支持',
        folder: '文件夹',
        file: '文件',
        welcomeTitle: '把阅读变成一场对话',
        welcomeSub: '在主页面读 PDF、Word、PowerPoint 和单文件 HTML。选中一句话，就能结合上下文翻译；打开侧边问答，在第一次学习和重读之间切换。',
        getStarted: '开始阅读',
        restoreLast: '继续上次阅读',
        featureReadTitle: '原貌阅读',
        featureReadDesc: 'PDF、Word、PowerPoint 按原版式显示；HTML 保留内嵌样式、公式和交互，可直接选字引用或提问。',
        featureTranslateTitle: '带上下文的翻译',
        featureTranslateDesc: '不只翻译选中的一句，还会参考所在段落、前后文和小节标题。',
        featureModesTitle: '两种问答模式',
        featureModesDesc: '学习模式只依赖已读内容，并提醒你“后面马上会讲”；重读模式调用全文，建立跨章节联系。',
        supported: '支持 PDF · DOCX · PPTX · DOC · PPT · HTML',
        modelMissing: '请选择可用模型，或在 DSH 设置中配置模型。',
        settings: '设置',
        toc: '目录',
        tocLoading: '目录加载中…',
        noToc: '这篇文档没有标题目录',
        tocExpand: '展开本章',
        tocCollapse: '收起本章',
        tocChapterCount: '共 {n} 章',
        tocOverview: '概览',
        overviewQuestion: '请按章概括这本书的内容，说明每一章主要讲什么。',
        readPages: '参考页',
        pageShort: '第 {n} 页',
        search: '查找',
        searchInputKeys: '输入关键词后按 Enter 浏览结果；Ctrl+F 重新聚焦；Esc 返回阅读',
        searchPositionLoading: '正在定位页内文字…',
        searchPositionApproximate: '已标出此页匹配文字；Office 转换页码为近似映射，请核对是否为所选原文。',
        searchPositionUnavailable: '已到对应页，但页面文字层无法匹配该关键词，不能精确定位或标黄。',
        searchBrowseKeys: 'A/D 或 ←/→：上/下一个；W/S 或 ↑/↓ 同样可用；F 修改关键词；Esc 返回阅读',
        shortcutNeedsSelection: '请先选择文字或框选页面区域',
        shortcutQuestion: 'Q 聚焦提问',
        immersive: '沉浸阅读',
        immersiveHint: '沉浸阅读（全屏，仅保留原貌与问答；按 · 进入/退出，P 看目录，Esc 退出）',
        immersiveUnsupported: '当前窗口无法进入全屏，无法开启沉浸阅读。',
        immersiveFailed: '进入沉浸阅读失败：{message}',
        immersiveExitFailed: '无法退出沉浸阅读：{message}',
        searchPlaceholder: '搜索正文关键词…',
        searchCaseSensitive: '区分大小写',
        searchWholeWord: '整词匹配',
        searchTextUnit: '文字单元',
        searchEmpty: '输入关键词搜索正文',
        searchNoResult: '没有找到匹配内容',
        searchResults: '找到 {n} 处',
        searchMore: '仅显示前 200 处',
        searchNoText: '这篇文档没有可搜索的文字层',
        clips: '摘录',
        clipsTitle: '框选摘录',
        clipsHint: '按住 Ctrl/⌘ 框选区域后按 Z 保存到这里',
        clipsTitleHtml: '文字与区域摘录',
        clipsHintHtml: '拖选文字或按住 Ctrl/⌘ 框选区域后按 Z 保存；按 E 高亮，再按 E 取消高亮',
        clipsEmpty: '还没有摘录。按住 Ctrl/⌘ 在页面上拖出一个区域，再按 Z 保存。',
        clipsEmptyHtml: '还没有摘录。拖选 HTML 原貌中的文字，或按住 Ctrl/⌘ 框选区域，再按 Z 保存；按 E 高亮或取消高亮。',
        clipsSaved: '已保存到摘录',
        clipsNeedsRegion: '请先按住 Ctrl/⌘ 在页面上框选区域，再按 Z 保存',
        clipsJump: '回到框选位置',
        clipsJumpHtml: '回到摘录位置',
        clipsRemove: '删除这条摘录',
        clipsClear: '清空摘录',
        clipsCount: '{n} 条',
        selectionClip: '摘录',
        resizeSide: '拖动调整聊天栏宽度，双击恢复默认',
        diagnostics: '诊断',
        diagVersion: '插件版本',
        diagEngine: '页面渲染',
        diagPath: '文件路径',
        diagPages: '页数',
        diagBlocks: '文本块',
        diagToc: '目录条目',
        diagExtraction: '文字提取',
        diagModel: '默认模型',
        diagOffice: 'Office 转换',
        diagPlatform: '平台',
        diagProblems: '最近问题',
        diagNone: '无',
        diagCopy: '复制诊断信息',
        diagCopied: '诊断信息已复制',
        diagNoPdfium: 'PDFium 未生效，已回退到 PDF.js',
        pdfPassword: '这个 PDF 有密码保护，暂时无法在阅读器中打开。请用系统 PDF 阅读器打开。',
        originalLoading: '正在准备原貌，Office 文档可能需要几秒…',
        htmlLoading: '正在加载 HTML 原貌…',
        extractingText: '正在建立目录与问答上下文…',
        extractFailed: '文字提取失败：',
        pdfiumEngine: 'Host PDFium 页面渲染',
        pdfjsEngine: 'PDF.js 兼容渲染',
        pdfCompatWarning: '当前回退到 PDF.js 渲染，扫描页会明显更慢。请确认 DSH 已完全重启并加载 {version}。',
        downloadPdf: '在新标签页打开',
        parsingWarnings: '解析提示',
        position: '正在读',
        progress: '阅读进度',
        chat: '问答',
        translation: '翻译',
        chatTitle: '旁注问答',
        chatSub: '基于当前阅读位置回答',
        newChat: '新对话',
        titleGenerating: '正在总结对话标题…', titleFailed: '标题总结失败，已保留原标题', titleRetry: '重试总结标题',
        conversations: '历史对话', deleteConversation: '删除对话', deleteConversationConfirm: '删除这段对话？此操作无法撤销。',
        unnamedConversation: '新对话', branchConversation: '分支', forkHere: '从此处分支', editQuestion: '编辑问题',
        editResend: '编辑并重新提问', editFork: '编辑并创建分支', editHint: '重新提问会替换此问题之后的内容；创建分支会保留原对话。',
        followDefault: '跟随 DSH 默认模型', refreshModels: '刷新模型列表', modelLoadFailed: '模型列表加载失败',
        conversationSaveFailed: '对话保存失败，请重试保存', conversationLoadFailed: '历史对话加载失败，请重试打开文档。',
        conversationSaved: '已开始新对话，旧对话保留在历史中', retrySave: '重试保存',
        clearChat: '清空问答',
        clearChatConfirm: '清空本文档的问答记录？',
        askPlaceholder: '就当前内容提问…',
        askWithQuote: '就选中的内容提问…',
        send: '发送',
        stop: '停止',
        composerHint: 'Enter 发送 · Shift + Enter 换行 · @ 引用文档',
        quoteLabel: '引用',
        quotesLabel: '引用 {n} 处',
        quoteAdded: '已加入引用',
        quoteMax: '一次最多引用 {n} 处，请先发送或移除一条',
        quoteDuplicate: '这段内容已经在引用里了',
        quoteImageHint: '悬停查看缩略图，点击查看完整截图',
        quoteFull: '查看完整截图',
        quoteRegionOnly: '区域截图',
        removeQuote: '移除引用',
        mentionTitle: '引用其他文档',
        mentionRecent: '最近阅读',
        mentionPath: '路径补全',
        mentionEmpty: '没有匹配的文档或文件夹',
        mentionHint: '↑↓ 选择 · Enter 引用 · Esc 关闭',
        mentionFolder: '文件夹',
        mentionMissing: '文件不存在或已移动',
        mentionMax: '最多同时引用 {n} 份文档',
        mentionCurrent: '这就是当前文档，不需要引用',
        mentionFailed: '无法获取最近阅读的文档',
        mentionUnsupported: '暂不支持这种文件类型',
        referenceLabel: '引用文档',
        removeReference: '移除引用文档',
        emptyChatTitle: '从读懂这一段开始',
        emptyChatDesc: '你可以直接提问，也可以先框选一句话，再选择“追问”或“解释”。',
        emptyChatLearning: '学习模式会结合已读内容解释你的疑问。如果接下来有更详细的讲解，回答末尾会提供跳转入口。',
        emptyChatReread: '重读模式会调用全文，帮你把这一处和前后章节、概念和例子联系起来。',
        modeLearn: '学习模式',
        modeReread: '重读模式',
        modeLearnShort: '第一次学',
        modeRereadShort: '读过一遍',
        modeLearnDesc: '先结合已读内容解答，再提示后文详解的位置。',
        modeRereadDesc: '可以使用全文，主动联系其他章节和概念。',
        modeSwitch: '切换模式',
        currentPosition: '当前位置',
        jumpTo: '跳到该处',
        continueReading: '继续阅读',
        aheadTitle: '延伸阅读',
        aheadDesc: '后文会更详细地讲解这一点。',
        noAnswer: '没有收到回答',
        answerStopped: '已停止生成',
        reasoningTitle: '思考过程',
        reasoningStreaming: '正在思考…',
        reasoningChars: '{n} 字',
        reasoningCopy: '复制思考过程',
        reasoningCopied: '思考过程已复制',
        contextTitle: '注入的上下文',
        contextShow: '查看注入的上下文',
        contextHide: '收起上下文',
        contextLoading: '正在读取上下文…',
        contextMissing: '这次请求的上下文记录已失效（DSH 重启或记录已被新请求覆盖）。',
        contextSummary: '本次请求',
        contextKind: '类型',
        contextMode: '模式',
        contextModel: '模型',
        contextPosition: '阅读位置',
        contextImages: '附带图片',
        contextNoImages: '没有附带图片',
        contextChars: '文档上下文',
        contextTokens: '估算文本输入（不含图片）',
        contextReading: '阅读记录',
        contextCalls: '模型调用',
        contextCallCount: '调用次数',
        contextInputBudget: '输入预算',
        readingAction: '操作',
        readingOutline: '查看目录',
        readingSearch: '搜索文档',
        readingRead: '读取页面',
        readingReason: '目的',
        readingSummary: '结果',
        readingEmpty: '暂无记录',
        contextHistory: '历史对话',
        contextTrimmed: '上下文截断',
        contextBrief: '全书概览',
        contextVision: '页面图片',
        contextPlanned: '模型加读页面',
        contextUsage: 'Token 用量',
        contextDuration: '耗时',
        contextCopyAll: '复制全部上下文',
        contextCopied: '上下文已复制',
        contextSystem: '系统提示',
        contextUser: '用户消息',
        contextImagePage: '第 {n} 页',
        contextImageCrop: '第 {n} 页框选',
        contextImageCurrent: '当前页',
        contextStatus: '状态',
        contextStatusStreaming: '生成中',
        contextStatusDone: '已完成',
        contextStatusError: '失败',
        contextStatusAborted: '已停止',
        contextYes: '是',
        contextNo: '否',
        contextOverviewInjected: '已注入',
        contextOverviewNo: '未注入',
        usageInput: '输入',
        usageOutput: '输出',
        usageReasoning: '推理',
        usageTitle: 'Token 用量与额度',
        usageOpen: '查看本对话的 Token 用量与额度',
        usageConversation: '本次对话',
        usageShort: '本对话 {n} tokens',
        usageAnswers: '回答次数',
        usageTotal: '累计消耗',
        usageRequests: '{n} 次回答',
        usageLatest: '最近一次',
        usageCache: '缓存',
        usageCacheValue: '读取 {read} · 写入 {write}',
        usageQuota: '额度与硬上限',
        usageAccount: '账户余额',
        usageRecharge: '充值',
        usageBonus: '赠送',
        usageSignedOut: '未登录 DeepSeek 账号',
        usageUnavailable: '余额暂时不可用',
        usageUsageLink: '查看用量',
        usageTopUp: '充值',
        usageModel: '模型',
        usageContextWindow: '模型上下文窗口',
        usageInputBudget: '单次提问输入上限',
        usageAnswerBudget: '单次回答输出上限',
        usageQuestionBudget: '单次提问总预算',
        usageReading: '阅读限制',
        usageReadingValue: '最多 {rounds} 轮补读 · 每轮 {calls} 次工具 · 全题最多 {pages} 个阅读单元 · 单次读取 {units} 个',
        usageReference: '引用与图片',
        usageReferenceValue: '@ 最多 {refs} 篇 · 资料卡 {chars} 字 · 图片最多 {images} 张',
        usageNote: '额度是插件对单次提问的硬上限，不会跨提问累计扣减；账户余额来自 DeepSeek 账号。',
        usageNoRecord: '本对话尚无用量记录',
        usageLoading: '正在读取额度…',
        usageRefresh: '刷新额度',
        usageFailed: '额度读取失败',
        usageTokens: '{n} tokens',
        errorPrefix: '出错了',
        retry: '重试',
        translateTitle: '上下文翻译',
        translateSub: '选中文字后即可翻译',
        targetLanguage: '翻译为',
        emptyTranslateTitle: '在正文里框选一段试试',
        emptyTranslateDesc: '译文会出现在这里，并保留原文的段落和列表结构。',
        translating: '正在翻译…',
        translationFailed: '翻译失败',
        source: '原文',
        result: '译文',
        copy: '复制',
        copySource: '复制原文', copySourceHint: '复制未渲染的 Markdown / LaTeX 原文', editPanelTitle: '修改这条提问', forkAction: '创建分支',
        copied: '已复制',
        copyFailed: '复制失败',
        clearTranslations: '清空翻译',
        retranslate: '重新翻译',
        selectionTranslate: '翻译',
        selectionAsk: '追问',
        selectionExplain: '解释',
        explainBusy: '正在生成回答，请等待完成或停止后再解释。',
        quoteRegion: '框选区域',
        selectionTooLong: '选中的内容太长，已截取前 8000 个字符。',
        pageOf: '{current} / {total}',
        selectionLabel: '已选中 {n} 字',
        parseError: '无法打开文档',
        fileNotFound: '文件不存在或无法读取。',
        closePanel: '收起侧栏',
        openPanel: '展开问答',
        more: '更多',
        loginTitle: '文档缓存已过期',
        loginDesc: '重新打开文件即可继续。',
        jumpPosition: '定位到阅读位置',
        toastOpenFailed: '打开失败',
        restoreFailed: '上次阅读的文件已无法打开。',
        sortHint: '单击文件夹进入',
        quickNav: '快速访问',
        back: '后退',
        forward: '前进',
        editPath: '输入路径',
        fileName: '文件名',
        fileNamePlaceholder: '输入文件名或完整路径…',
        fileType: '文件类型',
        typeDocuments: '可阅读的文档',
        typeAll: '所有文件',
        typePdf: 'PDF 文档',
        typeWord: 'Word 文档',
        typePowerpoint: 'PowerPoint 文档',
        typeHtml: 'HTML 文档',
        searchFolderPlaceholder: '筛选已列出的项目…',
        clearSearch: '清除筛选',
        noMatches: '没有匹配的文件或文件夹。',
        emptyFolder: '这个文件夹是空的。',
        showAllFiles: '显示所有文件',
        truncatedList: '按当前顺序最多列出前 800 项；筛选只覆盖已列出的项目，其他文件可输入完整路径打开。',
        viewMode: '视图',
        viewGrid: '图标视图',
        viewList: '列表视图',
        placeDesktop: '桌面',
        placeDownloads: '下载',
        placeDocuments: '文档',
        nameColumn: '名称',
        typeColumn: '类型',
        sizeColumn: '大小',
        pageCount: '{n} 个阅读单元',
        chars: '{n} 字',
        modelLabel: '模型',
        note: '演讲者备注',
        you: '你',
        crashTitle: '研读页面遇到问题',
        crashDesc: '阅读器渲染中断了。刷新页面后可以重新打开文档；如果反复出现，请把浏览器控制台里的错误发给插件作者。',
        reloadPage: '刷新页面',
        backToChat: '返回对话',
        pdfjsUnavailable: '原貌框选组件未能加载。刷新页面或重启 DSH 后再试；期间会使用原生 PDF 查看器。',
        pdfRenderFailed: '原貌渲染失败',
        prevPage: '上一页',
        nextPage: '下一页',
        pageInput: 'PDF 页码',
        printedPage: '书页', physicalPage: 'PDF 页', pageNumbering: '校准书页',
        numberingHint: '输入一组对应页码，后续按固定偏移换算。例如 PDF 第 17 页对应书上第 1 页。封面、前言等无正整数书页的页面仍按 PDF 页码浏览。',
        numberingScope: '搜索、目录、引用和批注中的页码仍为 PDF 物理页码。本设置适用于连续的阿拉伯数字页码；罗马数字前言或中途重新编号请使用 PDF 页码。',
        numberingInvalid: '请输入有效的正整数；PDF 页码不能超过总页数。',
        numberingUnavailable: '书页设置未能读取，请重试后再校准。',
        numberingReset: '清除校准', numberingSaved: '书页设置已保存', numberingRetry: '重试读取书页设置',
        printedJumpInvalid: '此书页超出当前文档范围。',
        pdfSelectionHint: '直接拖选文字；按住 Ctrl（Mac 为 ⌘）拖动框选页面区域，按 Z 存入摘录或作为截图引用。',
        htmlSelectionHint: 'HTML 原貌在隔离沙箱中显示；拖选文字，或按住 Ctrl/⌘ 拖动框选区域，再按 E 高亮（再次按 E 取消高亮）、R 写批注、Z 保存文字摘录或区域截图。内嵌脚本可交互，外部资源不会加载。',
        htmlHighlightUnavailable: '这段选区不在可定位的 HTML 原文块内，无法添加高亮或批注；仍可复制文字或按 Z 保存摘录。',
        htmlClipNeedsText: '请先拖选要保存的 HTML 文字，再按 Z 摘录',
        htmlRegionUnavailable: '无法定位这个 HTML 区域，请重新按住 Ctrl/⌘ 框选。',
        htmlRegionNoText: '所选区域没有可提取的 HTML 文字；仍可保存区域截图、高亮或批注，或扩大区域后翻译、追问。',
        htmlRegionImagePending: '正在生成区域截图，请稍候再按 Z',
        htmlRegionImageUnavailable: '未能生成区域截图，请重新按住 Ctrl/⌘ 框选区域',
        htmlRegionLabel: '区域',
        htmlRegionClip: '区域摘录',
        removeHighlight: '取消高亮',
        highlightRemoved: '已取消高亮',
        annotationTitleHtml: '高亮与批注',
        notesEmptyHtml: '还没有高亮或批注。拖选 HTML 文字或按住 Ctrl/⌘ 框选区域后，按 E 添加高亮，按 R 写批注。',
        htmlOriginalLabel: 'HTML 原貌',
        originalNewTab: '新标签页打开原文件',
        annotations: '书签与批注', bookmark: '添加书签', highlight: '高亮', addNote: '批注', editNote: '编辑批注', saveNote: '保存', deleteNote: '删除', noteText: '笔记', noteTags: '标签（逗号分隔）', noteFilter: '搜索原文、笔记或标签', notesEmpty: '还没有书签或批注。选中文字或框选区域即可添加。', notesSaved: '已保存到本机', notesFailed: '批注操作失败', noteDeleteConfirm: '删除这条书签或批注？', annotationType: '类型', allNotes: '全部', noQuote: '页面书签', pageBookmark: '本页书签', onePageOnly: '请在同一页内选择要高亮的文字。', evidenceTitle: '引用依据', evidenceReferenceHint: '这条引用来自你用 @ 引用的其他文档；下方内容属于该文档，不是当前文档。', evidenceHint: '引用原文已在下方页面中高亮；需结合上下文核对回答，定位成功不代表结论已被自动验证。', evidenceHighlight: '高亮处为引用原文', evidenceNoHighlight: '这一页没有可定位的文字，已显示整页。', evidenceFit: '适应宽度', evidenceNoText: '此位置没有可提取文字，请核对页面图片。', evidenceTruncated: '预览已截取，请打开原文阅读完整上下文。', evidenceNoMapping: '这条引用对应原文文字单元，暂无法准确映射到转换后的 PDF 页。', evidenceJump: '跳到原文', evidenceFailed: '无法定位这条引用', evidenceImageFailed: '页面图片加载失败，可跳到原文查看。', noteLoading: '正在读取批注…',
        evidenceHtmlHint: '引用原文已在下方 HTML 预览中高亮；需结合上下文核对回答，定位成功不代表结论已被自动验证。',
        evidenceHtmlNoAnchor: '这段引用所在段落没有可定位的 HTML 原貌元素，已显示提取文字；仍在阅读区跳到对应段落核对上下文。',
        zoomWidth: '适合页宽', zoomPage: '适合整页', zoomLabel: '缩放', zoomWheelIn: 'Ctrl+滚轮向上', zoomWheelOut: 'Ctrl+滚轮向下', navBack: '返回阅读位置（Alt+←）', navForward: '前进（Alt+→）',
        pdfPageOf: '第 {current} / {total} 页',
        pdfPageLabel: '第 {n} 页',
        pdfPages: '{n} 页',
        originalOnlyTitle: '没有可用的原貌',
        originalOnlyDesc: '当前只显示原貌页面，需要 PDF、可转换为 PDF 的 Word / PowerPoint，或单文件 HTML 文档。',
        searchPositionHtml: '已定位到 HTML 原貌中的对应段落；查找命中暂不自动高亮。',
        pageMode: '翻页方式',
        singlePage: '单页',
        continuousPages: '连续页',
        pdfLoadingPage: '正在渲染页面…',
        activityTitle: '对话动态',
        activityClose: '关闭对话动态',
        activityMarkAll: '全部已读',
        activityMarkAllBusy: '正在标记…',
        activityMarkAllDone: '已标记 {done} 个未读结果',
        activityMarkAllPartial: '已标记 {done} 个，{failed} 个未能标记',
        activityMarkAllFailed: '无法标记全部对话为已读',
        activityAria: '对话动态：{working} 个正在工作，{waiting} 个等待处理，{unread} 个未读结果',
        activityWaiting: '等待你处理',
        activityWorking: '正在工作',
        activityUnread: '未读结果',
        activityLoading: '正在加载对话…',
        activityEmpty: '当前没有正在进行或未读的对话。',
        activityOpen: '打开对话：{title}',
        activityStatusWorking: '正在工作',
        activityStatusApproval: '等待批准',
        activityStatusPlanReview: '等待审阅计划',
        activityStatusQuestion: '等待回答',
        activityStatusWaiting: '等待处理',
        activityStatusEnded: '已结束',
        activityStatusFailed: '失败',
        activityPreviewTitle: '最近消息',
        activityPreviewLoading: '正在读取最近消息…',
        activityPreviewError: '无法读取预览，打开对话可查看完整内容。',
        activityPreviewEmpty: '还没有可以预览的消息。',
        activityPreviewUser: '你',
        activityPreviewAssistant: '助手',
        activityToastEnded: '对话已结束：{title}',
        activityToastEndedMany: '{n} 个对话已结束：{titles}',
        activityToastFailed: '对话失败：{title}',
        activityToastFailedMany: '{n} 个对话失败：{titles}',
        activityToastListSeparator: '、',
        activityOpenFailed: '无法打开这个对话',
      },
      en: {
        appName: 'Study',
        appTag: 'read · translate · ask',
        openDoc: 'Open document',
        open: 'Open',
        close: 'Close',
        cancel: 'Cancel',
        refresh: 'Refresh',
        up: 'Up',
        home: 'Home',
        workspace: 'Workspace',
        recent: 'Recent',
        readingPositionFallback: 'Reading position uses a browser backup: local profile storage is unavailable, so it may not survive a restart.',
        noRecent: 'No documents opened yet',
        loading: 'Loading…',
        loadingDoc: 'Reading document…',
        loadFailed: 'Could not load',
        dialogTitle: 'Open a document',
        dialogHint: 'Browse for a document to read, or type a path. Folders come first, followed by files newest-modified first.',
        pathPlaceholder: 'File or folder path…',
        openPath: 'Open path',
        noFiles: 'No readable documents in this folder.',
        unsupportedFile: 'Unsupported',
        folder: 'Folder',
        file: 'File',
        welcomeTitle: 'Turn reading into a conversation',
        welcomeSub: 'Read PDF, Word, PowerPoint and self-contained HTML in the main panel. Select a sentence to translate it with context, then discuss it in Learning or Re-reading mode.',
        getStarted: 'Start reading',
        restoreLast: 'Continue last document',
        featureReadTitle: 'Original page layout',
        featureReadDesc: 'PDF, Word and PowerPoint keep their original layout; HTML keeps inline styles, formulas and scripts, with selectable text for quotes and questions.',
        featureTranslateTitle: 'Translation with context',
        featureTranslateDesc: 'The selected sentence is translated using its paragraph, neighbours and section heading.',
        featureModesTitle: 'Two Q&A modes',
        featureModesDesc: 'Learning relies on what you have read and flags explanations that are just ahead. Re-reading uses the whole document to connect ideas.',
        supported: 'PDF · DOCX · PPTX · DOC · PPT · HTML',
        modelMissing: 'Select an available model, or configure one in DSH settings.',
        settings: 'Settings',
        toc: 'Contents',
        tocLoading: 'Loading contents…',
        noToc: 'This document has no heading outline',
        tocExpand: 'Expand chapter',
        tocCollapse: 'Collapse chapter',
        tocChapterCount: '{n} chapters',
        tocOverview: 'Overview',
        overviewQuestion: 'Summarize this book chapter by chapter: what does each chapter cover?',
        readPages: 'Pages read',
        pageShort: 'p. {n}',
        search: 'Find',
        searchInputKeys: 'Type a query, then Enter to browse results; Ctrl+F refocuses; Esc returns to reading',
        searchPositionLoading: 'Locating matching text on the page…',
        searchPositionApproximate: 'Matching text marked; Office page mapping is approximate. Check that this is the intended passage.',
        searchPositionUnavailable: 'Page opened, but its text layer cannot match this query for precise positioning or highlighting.',
        searchBrowseKeys: 'A/D or ←/→: previous/next; W/S or ↑/↓ also work; F edits the query; Esc returns to reading',
        shortcutNeedsSelection: 'Select text or a page region first',
        shortcutQuestion: 'Q focuses the question box',
        immersive: 'Immersive reading',
        immersiveHint: 'Immersive reading (full screen with only the original and Q&A; · toggles, P views contents, Esc exits)',
        immersiveUnsupported: 'This window cannot enter full screen, so immersive reading could not start.',
        immersiveFailed: 'Could not start immersive reading: {message}',
        immersiveExitFailed: 'Could not leave immersive reading: {message}',
        searchPlaceholder: 'Search the document…',
        searchCaseSensitive: 'Match case',
        searchWholeWord: 'Whole word',
        searchTextUnit: 'Text unit',
        searchEmpty: 'Type a keyword to search the text',
        searchNoResult: 'No matches',
        searchResults: '{n} matches',
        searchMore: 'Showing the first 200 matches',
        searchNoText: 'This document has no searchable text layer',
        clips: 'Excerpts',
        clipsTitle: 'Region excerpts',
        clipsHint: 'Hold Ctrl/⌘, drag a page region, then press Z to save it here',
        clipsTitleHtml: 'Text & region excerpts',
        clipsHintHtml: 'Select text or hold Ctrl/⌘ and drag a region, then press Z; press E to highlight and E again to remove the highlight',
        clipsEmpty: 'No excerpts yet. Hold Ctrl/⌘ and drag a page region, then press Z to save it.',
        clipsEmptyHtml: 'No excerpts yet. Select HTML text or hold Ctrl/⌘ and drag a region, then press Z; press E to highlight or remove a highlight.',
        clipsSaved: 'Saved to excerpts',
        clipsNeedsRegion: 'Hold Ctrl/⌘ and drag a page region first',
        clipsJump: 'Return to the selection',
        clipsJumpHtml: 'Return to the excerpt',
        clipsRemove: 'Remove this excerpt',
        clipsClear: 'Clear excerpts',
        clipsCount: '{n} saved',
        selectionClip: 'Excerpt',
        resizeSide: 'Drag to resize the chat panel, double-click to reset',
        diagnostics: 'Diagnostics',
        diagVersion: 'Plugin version',
        diagEngine: 'Page rendering',
        diagPath: 'File path',
        diagPages: 'Pages',
        diagBlocks: 'Text blocks',
        diagToc: 'Contents entries',
        diagExtraction: 'Text extraction',
        diagModel: 'Default model',
        diagOffice: 'Office conversion',
        diagPlatform: 'Platform',
        diagProblems: 'Recent problems',
        diagNone: 'None',
        diagCopy: 'Copy diagnostics',
        diagCopied: 'Diagnostics copied',
        diagNoPdfium: 'PDFium is unavailable; PDF.js fallback is active',
        pdfPassword: 'This PDF is password-protected and cannot be opened in the reader yet. Open it in your system PDF viewer.',
        originalLoading: 'Preparing the original view; Office files can take a few seconds…',
        htmlLoading: 'Loading the HTML original…',
        extractingText: 'Preparing contents and Q&A context…',
        extractFailed: 'Text extraction failed: ',
        pdfiumEngine: 'Host PDFium page rendering',
        pdfjsEngine: 'PDF.js compatibility rendering',
        pdfCompatWarning: 'Falling back to PDF.js rendering; scanned pages will be much slower. Confirm DSH was fully restarted and version {version} is loaded.',
        downloadPdf: 'Open in a new tab',
        parsingWarnings: 'Notes',
        position: 'Reading',
        progress: 'Reading progress',
        chat: 'Ask',
        translation: 'Translate',
        chatTitle: 'Margin Q&A',
        chatSub: 'Answers follow your reading position',
        newChat: 'New thread',
        titleGenerating: 'Summarizing conversation titles…', titleFailed: 'Title summary failed; original title kept', titleRetry: 'Retry title summaries',
        conversations: 'Conversations', deleteConversation: 'Delete conversation', deleteConversationConfirm: 'Delete this conversation? This cannot be undone.',
        unnamedConversation: 'New thread', branchConversation: 'Branch', forkHere: 'Branch from here', editQuestion: 'Edit question',
        editResend: 'Edit and ask again', editFork: 'Edit in a new branch', editHint: 'Asking again replaces the later messages. A branch keeps the original conversation.',
        followDefault: 'Follow DSH default model', refreshModels: 'Refresh models', modelLoadFailed: 'Could not load models',
        conversationSaveFailed: 'Could not save conversation (browser backup retained)', conversationLoadFailed: 'Could not load conversations. Please reopen the document to retry.',
        conversationSaved: 'New thread ready; previous conversation kept in history', retrySave: 'Retry saving',
        clearChat: 'Clear Q&A',
        clearChatConfirm: 'Clear the Q&A for this document?',
        askPlaceholder: 'Ask about what you are reading…',
        askWithQuote: 'Ask about the selected passage…',
        send: 'Send',
        stop: 'Stop',
        composerHint: 'Enter to send · Shift + Enter for a new line · @ to cite a document',
        quoteLabel: 'Quote',
        quotesLabel: '{n} quotes',
        quoteAdded: 'Added to quotes',
        quoteMax: 'You can quote at most {n} passages at once; send or remove one first',
        quoteDuplicate: 'This passage is already quoted',
        quoteImageHint: 'Hover for a preview; click to view the full image',
        quoteFull: 'View full image',
        quoteRegionOnly: 'Region image',
        removeQuote: 'Remove quote',
        mentionTitle: 'Cite another document',
        mentionRecent: 'Recently read',
        mentionPath: 'Path',
        mentionEmpty: 'No matching document or folder',
        mentionHint: '↑↓ to choose · Enter to cite · Esc to close',
        mentionFolder: 'Folder',
        mentionMissing: 'File is missing or moved',
        mentionMax: 'You can cite at most {n} documents',
        mentionCurrent: 'That is the current document; it is already in the context',
        mentionFailed: 'Could not load recently read documents',
        mentionUnsupported: 'This file type is not supported',
        referenceLabel: 'Cited documents',
        removeReference: 'Remove cited document',
        emptyChatTitle: 'Start with the passage in front of you',
        emptyChatDesc: 'Ask freely, or select a passage and choose Ask or Explain.',
        emptyChatLearning: 'Learning mode explains what you have read so far. When a fuller explanation is coming up, a link appears below the answer.',
        emptyChatReread: 'Re-reading mode uses the whole document to connect this spot with other sections, concepts and examples.',
        modeLearn: 'Learning mode',
        modeReread: 'Re-reading mode',
        modeLearnShort: 'First pass',
        modeRereadShort: 'Revisit',
        modeLearnDesc: 'Answers from what you have read, then points to further reading.',
        modeRereadDesc: 'Uses the whole document and actively connects distant ideas.',
        modeSwitch: 'Change mode',
        currentPosition: 'Current position',
        jumpTo: 'Jump there',
        continueReading: 'Continue reading',
        aheadTitle: 'Further reading',
        aheadDesc: 'The document covers this in more detail a little later.',
        noAnswer: 'No answer received',
        answerStopped: 'Generation stopped',
        reasoningTitle: 'Reasoning',
        reasoningStreaming: 'Thinking…',
        reasoningChars: '{n} characters',
        reasoningCopy: 'Copy reasoning',
        reasoningCopied: 'Reasoning copied',
        contextTitle: 'Injected context',
        contextShow: 'View injected context',
        contextHide: 'Hide context',
        contextLoading: 'Reading context…',
        contextMissing: 'This context record has expired (DSH restarted, or newer requests replaced it).',
        contextSummary: 'This request',
        contextKind: 'Kind',
        contextMode: 'Mode',
        contextModel: 'Model',
        contextPosition: 'Reading position',
        contextImages: 'Attached images',
        contextNoImages: 'No images attached',
        contextChars: 'Document context',
        contextTokens: 'Estimated text input',
        contextReading: 'Reading log',
        contextCalls: 'Model calls',
        contextCallCount: 'Call count',
        contextInputBudget: 'Input budget',
        readingAction: 'Action',
        readingOutline: 'Browse outline',
        readingSearch: 'Search document',
        readingRead: 'Read pages',
        readingReason: 'Purpose',
        readingSummary: 'Result',
        readingEmpty: 'No records yet',
        contextHistory: 'Conversation history',
        contextTrimmed: 'Context trimmed',
        contextBrief: 'Book brief',
        contextVision: 'Page images',
        contextPlanned: 'Extra pages planned',
        contextUsage: 'Token usage',
        contextDuration: 'Duration',
        contextCopyAll: 'Copy all context',
        contextCopied: 'Context copied',
        contextSystem: 'System prompt',
        contextUser: 'User message',
        contextImagePage: 'Page {n}',
        contextImageCrop: 'Page {n} selection',
        contextImageCurrent: 'current page',
        contextStatus: 'Status',
        contextStatusStreaming: 'Generating',
        contextStatusDone: 'Completed',
        contextStatusError: 'Failed',
        contextStatusAborted: 'Stopped',
        contextYes: 'Yes',
        contextNo: 'No',
        contextOverviewInjected: 'Injected',
        contextOverviewNo: 'Not injected',
        usageInput: 'Input',
        usageOutput: 'Output',
        usageReasoning: 'Reasoning',
        usageTitle: 'Token usage and limits',
        usageOpen: 'View this conversation’s token usage and limits',
        usageConversation: 'This conversation',
        usageShort: 'This chat: {n} tokens',
        usageAnswers: 'Answers',
        usageTotal: 'Total used',
        usageRequests: '{n} answers',
        usageLatest: 'Latest answer',
        usageCache: 'Cache',
        usageCacheValue: 'read {read} · write {write}',
        usageQuota: 'Limits',
        usageAccount: 'Account balance',
        usageRecharge: 'Recharge',
        usageBonus: 'Bonus',
        usageSignedOut: 'Not signed in to DeepSeek',
        usageUnavailable: 'Balance unavailable',
        usageUsageLink: 'Usage',
        usageTopUp: 'Top up',
        usageModel: 'Model',
        usageContextWindow: 'Model context window',
        usageInputBudget: 'Input limit per question',
        usageAnswerBudget: 'Answer limit per question',
        usageQuestionBudget: 'Total budget per question',
        usageReading: 'Reading limits',
        usageReadingValue: 'up to {rounds} reading rounds · {calls} tool calls per round · at most {pages} reading units per question · {units} units per read',
        usageReference: 'References & images',
        usageReferenceValue: 'up to {refs} @ documents · {chars} chars of cards · up to {images} images',
        usageNote: 'These are hard plugin limits for one question and are not deducted across questions; the balance comes from your DeepSeek account.',
        usageNoRecord: 'No usage recorded in this conversation yet',
        usageLoading: 'Reading limits…',
        usageRefresh: 'Refresh limits',
        usageFailed: 'Could not read limits',
        usageTokens: '{n} tokens',
        errorPrefix: 'Something went wrong',
        retry: 'Retry',
        translateTitle: 'Contextual translation',
        translateSub: 'Select text in the document to translate it',
        targetLanguage: 'Translate to',
        emptyTranslateTitle: 'Select a passage in the document',
        emptyTranslateDesc: 'The translation appears here and keeps the paragraph and list structure.',
        translating: 'Translating…',
        translationFailed: 'Translation failed',
        source: 'Source',
        result: 'Translation',
        copy: 'Copy',
        copySource: 'Copy source', copySourceHint: 'Copy original Markdown / LaTeX source', editPanelTitle: 'Edit this question', forkAction: 'Create branch',
        copied: 'Copied',
        copyFailed: 'Copy failed',
        clearTranslations: 'Clear translations',
        retranslate: 'Translate again',
        selectionTranslate: 'Translate',
        selectionAsk: 'Ask',
        selectionExplain: 'Explain',
        explainBusy: 'An answer is being generated. Wait for it to finish or stop it before explaining.',
        quoteRegion: 'Selected region',
        selectionTooLong: 'The selection is long; only the first 8,000 characters were used.',
        pageOf: '{current} / {total}',
        selectionLabel: '{n} characters selected',
        parseError: 'Could not open document',
        fileNotFound: 'The file is missing or unreadable.',
        closePanel: 'Hide side panel',
        openPanel: 'Show Q&A',
        more: 'More',
        loginTitle: 'Document cache expired',
        loginDesc: 'Reopen the file to continue.',
        jumpPosition: 'Jump to reading position',
        toastOpenFailed: 'Could not open',
        restoreFailed: 'The last document could not be reopened.',
        sortHint: 'Click a folder to enter it',
        quickNav: 'Quick access',
        back: 'Back',
        forward: 'Forward',
        editPath: 'Type a path',
        fileName: 'File name',
        fileNamePlaceholder: 'File name or full path…',
        fileType: 'File type',
        typeDocuments: 'Readable documents',
        typeAll: 'All files',
        typePdf: 'PDF documents',
        typeWord: 'Word documents',
        typePowerpoint: 'PowerPoint documents',
        typeHtml: 'HTML documents',
        searchFolderPlaceholder: 'Filter listed items…',
        clearSearch: 'Clear filter',
        noMatches: 'No matching files or folders.',
        emptyFolder: 'This folder is empty.',
        showAllFiles: 'Show all files',
        truncatedList: 'Showing up to the first 800 items in the current order; filtering covers only listed items. Type a full path to open another file.',
        viewMode: 'View',
        viewGrid: 'Icon view',
        viewList: 'List view',
        placeDesktop: 'Desktop',
        placeDownloads: 'Downloads',
        placeDocuments: 'Documents',
        nameColumn: 'Name',
        typeColumn: 'Type',
        sizeColumn: 'Size',
        pageCount: '{n} reading units',
        chars: '{n} characters',
        modelLabel: 'Model',
        note: 'Speaker notes',
        you: 'You',
        crashTitle: 'The study page hit a problem',
        crashDesc: 'Rendering stopped. Refresh the page to reopen the document; if it keeps happening, send the browser console error to the plugin author.',
        reloadPage: 'Refresh page',
        backToChat: 'Back to chat',
        pdfjsUnavailable: 'The selectable original-view component could not load. Refresh the page or restart DSH and try again; the native PDF viewer is used in the meantime.',
        pdfRenderFailed: 'Could not render the original view',
        prevPage: 'Previous page',
        nextPage: 'Next page',
        pageInput: 'PDF page number',
        printedPage: 'Book', physicalPage: 'PDF page', pageNumbering: 'Calibrate book pages',
        numberingHint: 'Enter one pair of corresponding pages. Later pages use the same offset. For example, PDF page 17 is book page 1. Browse covers and front matter without positive book numbers by PDF page.',
        numberingScope: 'Search, outline, citations and annotations still use physical PDF pages. Calibration supports consecutive Arabic page numbers; use PDF pages for Roman front matter or numbering restarts.',
        numberingInvalid: 'Enter positive integers; the PDF page must be within this document.',
        numberingUnavailable: 'Book page settings could not be loaded. Retry before calibrating.',
        numberingReset: 'Clear calibration', numberingSaved: 'Book page settings saved', numberingRetry: 'Retry book page settings',
        printedJumpInvalid: 'This book page is outside the document.',
        pdfSelectionHint: 'Drag to select text; hold Ctrl (⌘ on Mac) and drag to quote or excerpt a page region.',
        htmlSelectionHint: 'HTML is rendered in an isolated sandbox. Select text, or hold Ctrl/⌘ and drag to select a region, then press E to highlight (press E again to remove it), R to annotate or Z to save text or a region screenshot. Inline scripts work; external resources are blocked.',
        htmlHighlightUnavailable: 'This selection is outside a locatable HTML source block, so it cannot be highlighted or annotated. You can still copy it or press Z to save an excerpt.',
        htmlClipNeedsText: 'Select HTML text first, then press Z to save an excerpt',
        htmlRegionUnavailable: 'This HTML region could not be located. Hold Ctrl/⌘ and drag it again.',
        htmlRegionNoText: 'This region has no extractable HTML text. You can still save a region screenshot, highlight or annotate it, or enlarge the region to translate or ask about it.',
        htmlRegionImagePending: 'Creating the region screenshot; press Z again in a moment',
        htmlRegionImageUnavailable: 'Could not create the region screenshot. Hold Ctrl/⌘ and drag the region again.',
        htmlRegionLabel: 'Region',
        htmlRegionClip: 'Region excerpt',
        removeHighlight: 'Remove highlight',
        highlightRemoved: 'Highlight removed',
        annotationTitleHtml: 'HTML highlights & notes',
        notesEmptyHtml: 'No highlights or notes yet. Select HTML text or hold Ctrl/⌘ and drag a region, then press E to highlight or R to annotate.',
        htmlOriginalLabel: 'HTML original',
        originalNewTab: 'Open original in a new tab',
        annotations: 'Bookmarks & notes', bookmark: 'Add bookmark', highlight: 'Highlight', addNote: 'Add note', editNote: 'Edit annotation', saveNote: 'Save', deleteNote: 'Delete', noteText: 'Note', noteTags: 'Tags (comma separated)', noteFilter: 'Search quote, note or tags', notesEmpty: 'No bookmarks or annotations yet. Select text or a region to add one.', notesSaved: 'Saved on this computer', notesFailed: 'Annotation operation failed', noteDeleteConfirm: 'Delete this bookmark or annotation?', annotationType: 'Type', allNotes: 'All', noQuote: 'Page bookmark', pageBookmark: 'Bookmark this page', onePageOnly: 'Select text within one page to highlight.', evidenceTitle: 'Source evidence', evidenceReferenceHint: 'This citation comes from a document you cited with @; what follows belongs to that document, not to this one.', evidenceHint: 'The cited source is highlighted on the page below. Check its context; locating a source does not automatically verify the answer.', evidenceHighlight: 'Highlighted text is the cited source', evidenceNoHighlight: 'This page has no locatable text; the whole page is shown.', evidenceFit: 'Fit width', evidenceNoText: 'No extractable text here. Check the page image.', evidenceTruncated: 'Preview is shortened. Open the source for full context.', evidenceNoMapping: 'This source text unit has no exact page mapping in the converted PDF.', evidenceJump: 'Go to source', evidenceFailed: 'Cannot locate this reference', evidenceImageFailed: 'Page image unavailable. Open the source page to check.', noteLoading: 'Loading annotations…',
        evidenceHtmlHint: 'The cited text is highlighted in the HTML preview below. Check its context; locating a source does not automatically verify the answer.',
        evidenceHtmlNoAnchor: 'The cited paragraph has no locatable HTML source element, so its extracted text is shown. Use “Go to source” to check the surrounding paragraph in the reader.',
        zoomWidth: 'Fit width', zoomPage: 'Fit page', zoomLabel: 'Zoom', zoomWheelIn: 'Ctrl+Wheel up', zoomWheelOut: 'Ctrl+Wheel down', navBack: 'Reading back (Alt+Left)', navForward: 'Reading forward (Alt+Right)',
        pdfPageOf: 'Page {current} / {total}',
        pdfPageLabel: 'Page {n}',
        pdfPages: '{n} pages',
        originalOnlyTitle: 'No original view available',
        originalOnlyDesc: 'This reader shows original layout only. Open a PDF, a Word / PowerPoint file that can be converted to PDF, or a self-contained HTML document.',
        searchPositionHtml: 'Located the matching paragraph in the HTML original. Search hits are not automatically highlighted.',
        pageMode: 'Page mode',
        singlePage: 'Single page',
        continuousPages: 'Continuous',
        pdfLoadingPage: 'Rendering page…',
        activityTitle: 'Conversation activity',
        activityClose: 'Close conversation activity',
        activityMarkAll: 'Mark all read',
        activityMarkAllBusy: 'Marking…',
        activityMarkAllDone: 'Marked {done} unread results as read',
        activityMarkAllPartial: 'Marked {done} read; {failed} could not be marked',
        activityMarkAllFailed: 'Could not mark all conversations as read',
        activityAria: 'Conversation activity: {working} working, {waiting} waiting, {unread} unread',
        activityWaiting: 'Waiting for you',
        activityWorking: 'Working',
        activityUnread: 'Unread results',
        activityLoading: 'Loading conversations…',
        activityEmpty: 'No conversations are active or unread.',
        activityOpen: 'Open conversation: {title}',
        activityStatusWorking: 'Working',
        activityStatusApproval: 'Waiting for approval',
        activityStatusPlanReview: 'Plan awaiting review',
        activityStatusQuestion: 'Waiting for an answer',
        activityStatusWaiting: 'Waiting for you',
        activityStatusEnded: 'Finished',
        activityStatusFailed: 'Failed',
        activityPreviewTitle: 'Recent messages',
        activityPreviewLoading: 'Loading recent messages…',
        activityPreviewError: 'Preview unavailable. Open the conversation to see its full content.',
        activityPreviewEmpty: 'No messages are available to preview yet.',
        activityPreviewUser: 'You',
        activityPreviewAssistant: 'Assistant',
        activityToastEnded: 'Conversation ended: {title}',
        activityToastEndedMany: '{n} conversations ended: {titles}',
        activityToastFailed: 'Conversation failed: {title}',
        activityToastFailedMany: '{n} conversations failed: {titles}',
        activityToastListSeparator: ', ',
        activityOpenFailed: 'Could not open this conversation',
      },
    }

    const CSS = String.raw`
.dsr-root{box-sizing:border-box;height:100%;min-height:0;display:flex;flex-direction:column;overflow:hidden;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-family:var(--dsh-font-family-content,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif);font-size:var(--dsh-content-font-size,14px);-webkit-font-smoothing:antialiased;color-scheme:light}
body[data-ds-dark-theme] .dsr-root{color-scheme:dark}
.dsr-root option{background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary)}
.dsr-root *,.dsr-root *::before,.dsr-root *::after{box-sizing:border-box}
.dsr-root :where(button,input,textarea,select){font:inherit;color:inherit}
.dsr-root ::selection{background:var(--dsw-alias-bg-document-selection,rgba(59,130,246,.38))}
.dsr-root :focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.dsr-root:fullscreen{width:100vw;height:100vh;max-width:none;max-height:none;background:var(--dsw-alias-bg-base)}
.dsr-root.dsr-immersive{width:100vw;height:100vh;height:100dvh;max-width:none;max-height:none}
.dsr-root.dsr-immersive .dsr-header,
.dsr-root.dsr-immersive .dsr-original-warnings,
.dsr-root.dsr-immersive .dsr-original-bar,
.dsr-root.dsr-immersive .dsr-original > .dsr-warning,
.dsr-root.dsr-immersive .dsr-side-head,
.dsr-root.dsr-immersive .dsr-side-tabs,
.dsr-root.dsr-immersive .dsr-mode-box,
.dsr-root.dsr-immersive .dsr-usage-bar,
.dsr-root.dsr-immersive .dsr-translate-head,
.dsr-root.dsr-immersive .dsr-translate-clear{display:none}
.dsr-root.dsr-immersive .dsr-side{position:relative;top:auto;right:auto;bottom:auto;box-shadow:none}
.dsr-root.dsr-immersive .dsr-scrim{display:none}
.dsr-header{flex:none;position:relative;display:flex;align-items:center;gap:18px;height:62px;padding:0 22px;border-bottom:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);z-index:8}
.dsr-brand{display:flex;align-items:center;gap:10px;flex:none;min-width:0}
.dsr-brand-mark{width:30px;height:30px;border-radius:9px;display:flex;align-items:center;justify-content:center;background:var(--dsw-alias-brand-primary);color:var(--dsw-alias-label-primary-foreground,var(--dsw-alias-bg-base));flex:none;box-shadow:0 4px 14px color-mix(in srgb,var(--dsw-alias-brand-primary) 25%,transparent)}
.dsr-brand-text{display:flex;flex-direction:column;line-height:1.15;min-width:0}
.dsr-brand-name{font-size:14px;font-weight:650;letter-spacing:.01em}
.dsr-brand-tag{font-size:10px;color:var(--dsw-alias-label-secondary);letter-spacing:.06em;white-space:nowrap}
.dsr-header-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px;padding-left:18px;border-left:1px solid var(--dsw-alias-border-l1)}
.dsr-doc-title{font-size:13.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.35}
.dsr-doc-meta{display:flex;align-items:center;gap:7px;font-size:10.5px;color:var(--dsw-alias-label-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.dsr-doc-meta .dsr-file-icon{width:16px;height:16px;border-radius:4px;font-size:6.5px}
.dsr-doc-path{overflow:hidden;text-overflow:ellipsis;direction:rtl;text-align:left;opacity:.8;min-width:0}
.dsr-extracting{display:inline-flex;align-items:center;gap:4px;color:var(--dsw-alias-label-secondary);white-space:nowrap}
.dsr-header-actions{display:flex;align-items:center;gap:7px;flex:none}
.dsr-progress-track{position:absolute;left:0;right:0;bottom:-1px;height:2px;background:transparent;overflow:hidden}
.dsr-progress-fill{height:100%;background:var(--dsw-alias-brand-primary);transition:width .18s ease}
.dsr-btn{appearance:none;display:inline-flex;align-items:center;justify-content:center;gap:6px;height:31px;padding:0 11px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-size:12px;font-weight:520;cursor:pointer;white-space:nowrap;transition:background .14s,border-color .14s,transform .1s}
.dsr-btn:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,var(--dsw-alias-bg-base));border-color:var(--dsw-alias-border-l2)}
.dsr-btn:active{transform:translateY(1px)}
.dsr-btn:disabled{opacity:.45;cursor:not-allowed;transform:none}
.dsr-btn-primary{background:var(--dsw-alias-brand-primary);border-color:transparent;color:var(--dsw-alias-label-primary-foreground,var(--dsw-alias-bg-base))}
.dsr-btn-primary:hover{filter:brightness(.93);border-color:transparent}
.dsr-btn-quiet{background:transparent;border-color:transparent;color:var(--dsw-alias-label-secondary)}
.dsr-btn-quiet:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent);color:var(--dsw-alias-label-primary)}
.dsr-icon-btn{position:relative;appearance:none;width:31px;height:31px;padding:0;display:inline-flex;align-items:center;justify-content:center;border:1px solid transparent;border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;transition:background .14s,color .14s}
.dsr-icon-count{position:absolute;top:-1px;right:-1px;min-width:13px;height:13px;padding:0 3px;border-radius:99px;background:var(--dsw-alias-brand-primary);color:var(--dsw-alias-label-primary-foreground,var(--dsw-alias-bg-base));font-size:8px;line-height:13px;text-align:center;pointer-events:none}
.dsr-icon-btn:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent);color:var(--dsw-alias-label-primary)}
.dsr-icon-btn.is-active{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 12%,transparent);color:var(--dsw-alias-brand-primary)}
.dsr-icon-btn:disabled{opacity:.4;cursor:not-allowed}
.dsr-seg{display:inline-flex;align-items:center;gap:2px;padding:2px;border-radius:8px;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l1)}
.dsr-seg-btn{appearance:none;height:25px;padding:0 10px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);font-size:11.5px;font-weight:550;cursor:pointer;white-space:nowrap}
.dsr-seg-btn:hover{color:var(--dsw-alias-label-primary)}
.dsr-seg-btn.on{background:var(--dsw-alias-button-ghost-active-fill,var(--dsw-alias-bg-layer-1));color:var(--dsw-alias-label-primary);box-shadow:0 1px 3px color-mix(in srgb,var(--dsw-alias-label-primary) 12%,transparent)}
.dsr-body{flex:1;min-height:0;display:flex;position:relative}
.dsr-reader-col{flex:1;min-width:0;min-height:0;display:flex;flex-direction:column;position:relative;background:var(--dsw-alias-bg-base)}
.dsr-scroll{flex:1;min-height:0;overflow:auto;scroll-behavior:smooth;overscroll-behavior:contain;position:relative}
.dsr-doc{max-width:860px;margin:0 auto;padding:34px 36px 140px}
.dsr-page{position:relative;margin:0 0 26px;scroll-margin-top:22px}
.dsr-page-label{display:flex;align-items:center;gap:9px;margin:0 0 8px;padding:0 2px;font-size:10.5px;letter-spacing:.08em;color:var(--dsw-alias-label-secondary);text-transform:uppercase}
.dsr-page-label::after{content:"";height:1px;flex:1;background:color-mix(in srgb,var(--dsw-alias-border-l1) 80%,transparent)}
.dsr-page-title{margin-left:6px;letter-spacing:0;text-transform:none;font-weight:500;opacity:.72;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:55%}
.dsr-paper{position:relative;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1);border-radius:12px;padding:34px 42px 38px;box-shadow:0 10px 30px color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent);overflow-wrap:anywhere}
.dsr-b{position:relative}
.dsr-h{font-weight:650;line-height:1.35;color:var(--dsw-alias-label-primary);scroll-margin-top:24px}
h1.dsr-h{font-size:24px;margin:8px 0 16px;letter-spacing:-.01em}
h2.dsr-h{font-size:20px;margin:25px 0 11px;letter-spacing:-.005em}
h3.dsr-h{font-size:16.5px;margin:21px 0 9px}
.dsr-p{margin:0 0 14px;line-height:1.82;color:var(--dsw-alias-label-primary);text-wrap:pretty}
.dsr-p:last-child{margin-bottom:0}
.dsr-li{display:flex;gap:10px;margin:0 0 9px;line-height:1.75}
.dsr-li-dot{flex:none;width:5px;height:5px;border-radius:50%;background:var(--dsw-alias-brand-primary);margin-top:.7em;opacity:.8}
.dsr-table-wrap{width:100%;overflow-x:auto;margin:4px 0 18px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px}
.dsr-table{border-collapse:collapse;width:100%;min-width:360px;font-size:12.5px;line-height:1.6}
.dsr-table td,.dsr-table th{border-bottom:1px solid var(--dsw-alias-border-l1);border-right:1px solid var(--dsw-alias-border-l1);padding:8px 10px;text-align:left;vertical-align:top}
.dsr-table tr:last-child td{border-bottom:0}
.dsr-table td:last-child,.dsr-table th:last-child{border-right:0}
.dsr-table tr:nth-child(even) td{background:color-mix(in srgb,var(--dsw-alias-label-primary) 2.5%,transparent)}
.dsr-note{margin:0 0 16px;padding:11px 14px;border-left:2px solid var(--dsw-alias-state-warn-primary);border-radius:0 8px 8px 0;background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 7%,transparent);font-size:12.5px;line-height:1.7;color:var(--dsw-alias-label-secondary)}
.dsr-note-label{font-size:10px;letter-spacing:.06em;text-transform:uppercase;color:var(--dsw-alias-state-warn-primary);display:block;margin-bottom:2px}
.dsr-code{margin:0 0 16px;padding:12px 14px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-2);font-family:var(--dsh-font-family-code,ui-monospace,SFMono-Regular,Consolas,monospace);font-size:var(--dsh-code-font-size,12px);line-height:1.65;overflow:auto;white-space:pre}
.dsr-quote{margin:0 0 15px;padding:2px 0 2px 14px;border-left:2px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-secondary);line-height:1.75;font-style:italic}
.dsr-warnings{max-width:860px;margin:18px auto 0;padding:0 36px}
.dsr-original-warnings{flex:none;max-height:112px;overflow:auto;padding:7px 12px;border-bottom:1px solid var(--dsw-alias-border-l1);background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 5%,var(--dsw-alias-bg-layer-1))}
.dsr-original-warnings .dsr-warning{margin:0 0 4px;padding:6px 8px;font-size:10.5px}
.dsr-original-warnings .dsr-warning:last-child{margin-bottom:0}
.dsr-warning{display:flex;gap:8px;align-items:flex-start;padding:9px 12px;margin:0 0 6px;border:1px solid color-mix(in srgb,var(--dsw-alias-state-warn-primary) 35%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 7%,var(--dsw-alias-bg-base));color:var(--dsw-alias-label-secondary);border-radius:8px;font-size:11.5px;line-height:1.55}
.dsr-warning svg{flex:none;margin-top:1px;color:var(--dsw-alias-state-warn-primary)}
.dsr-empty-doc{max-width:660px;margin:12vh auto 0;text-align:center;padding:0 24px}
.dsr-empty-doc-icon{width:58px;height:58px;margin:0 auto 16px;border-radius:16px;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l1);display:flex;align-items:center;justify-content:center;color:var(--dsw-alias-label-secondary)}
.dsr-empty-doc h2{font-size:17px;margin:0 0 6px}
.dsr-empty-doc p{font-size:12.5px;line-height:1.65;color:var(--dsw-alias-label-secondary);margin:0 auto 18px;max-width:440px}
.dsr-side{flex:none;width:382px;min-height:0;display:flex;flex-direction:column;border-left:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);position:relative;z-index:6}
.dsr-side-head{flex:none;display:flex;align-items:center;gap:8px;padding:14px 14px 0}
.dsr-side-title{font-size:13px;font-weight:650;flex:1;min-width:0;overflow:hidden}
.dsr-side-title small{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dsr-side-title small{display:block;font-weight:450;color:var(--dsw-alias-label-secondary);font-size:10.5px;margin-top:2px}
.dsr-tabs{display:flex;gap:2px;padding:10px 14px 0;flex:none;border-bottom:1px solid var(--dsw-alias-border-l1)}
.dsr-tab{appearance:none;position:relative;border:0;background:transparent;color:var(--dsw-alias-label-secondary);font-size:12px;font-weight:550;padding:8px 10px 10px;cursor:pointer;display:inline-flex;align-items:center;gap:5px}
.dsr-tab:hover{color:var(--dsw-alias-label-primary)}
.dsr-tab.on{color:var(--dsw-alias-label-primary)}
.dsr-tab.on::after{content:"";position:absolute;left:8px;right:8px;bottom:-1px;height:2px;border-radius:2px;background:var(--dsw-alias-brand-primary)}
.dsr-count{font-size:9.5px;min-width:15px;height:15px;padding:0 4px;border-radius:99px;display:inline-flex;align-items:center;justify-content:center;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary)}
.dsr-side-tabs{position:relative;display:flex;align-items:flex-end;flex:none;border-bottom:1px solid var(--dsw-alias-border-l1);padding-right:12px;z-index:10}
.dsr-side-tabs .dsr-tabs{flex:1;min-width:0;padding-right:0;border-bottom:0}
.dsr-history-toggle{flex:none;font-size:11px;gap:4px;padding-left:8px;padding-right:6px;white-space:nowrap}
.dsr-history-toggle[aria-expanded="true"]{color:var(--dsw-alias-label-primary)}
.dsr-history-toggle svg{transition:transform .12s}
.dsr-history-toggle[aria-expanded="true"] svg{transform:rotate(180deg)}
.dsr-history-popover{position:absolute;top:calc(100% + 5px);left:12px;right:12px;padding:5px;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--dsw-alias-bg-overlay);box-shadow:0 8px 28px color-mix(in srgb,var(--dsw-alias-label-primary) 13%,transparent);z-index:30}
.dsr-history-list{max-height:min(300px,50vh);overflow:auto;overscroll-behavior:contain;display:grid;gap:2px}
.dsr-history-row{display:flex;gap:4px;align-items:center;border-radius:6px}
.dsr-history-row>button:first-child{flex:1;min-width:0;text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block;padding:9px 8px;font-size:11.5px;color:var(--dsw-alias-label-primary)}
.dsr-history-row>button:last-child{flex:none;margin-right:3px}
.dsr-history-row[aria-current="true"]{background:var(--dsw-alias-bg-layer-2)}
.dsr-history-row[aria-current="true"]>button:first-child{font-weight:600}
.dsr-model-picker{appearance:auto;flex:1 1 110px;min-width:50px;max-width:150px;height:24px;padding:0 3px;border:0;border-radius:5px;background:transparent;font-size:10px;color:var(--dsw-alias-label-secondary);cursor:pointer;text-overflow:ellipsis}
.dsr-model-picker:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.dsr-model-picker:focus-visible,.dsr-history-toggle:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.dsr-model-picker:disabled{opacity:.6;cursor:default}
.dsr-side-notice{flex:none;padding:7px 14px 0}
.dsr-message-actions{display:flex;align-items:center;gap:5px;flex-wrap:wrap;margin:7px 0 0;padding:0 1px}
.dsr-msg-user .dsr-message-actions{justify-content:flex-end}
.dsr-message-action{appearance:none;display:inline-flex;align-items:center;justify-content:center;gap:5px;min-height:28px;padding:4px 8px;border:1px solid var(--dsw-alias-border-l1);border-radius:7px;background:var(--dsw-alias-bg-base);font:inherit;font-size:10.5px;line-height:1.4;color:var(--dsw-alias-label-secondary);cursor:pointer;transition:background .12s,border-color .12s,color .12s}
.dsr-message-action:hover{background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-border-l2);color:var(--dsw-alias-label-primary)}
.dsr-message-action:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.dsr-message-action:disabled{opacity:.4;cursor:not-allowed}
.dsr-message-action[data-copied="true"]{color:var(--dsw-alias-brand-primary);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 35%,var(--dsw-alias-border-l1))}
.dsr-message-action.primary{background:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-label-primary-foreground,var(--dsw-alias-bg-base))}
.dsr-message-action.primary:hover{filter:brightness(.95)}
.dsr-edit-panel{padding:2px}
.dsr-edit-title{display:flex;align-items:center;gap:6px;font-size:12px;font-weight:600;margin:0 0 9px;color:var(--dsw-alias-label-primary)}
.dsr-edit-question{width:100%;min-height:90px;resize:vertical;padding:8px;border:1px solid var(--dsw-alias-border-l2);border-radius:7px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit}
.dsr-edit-actions{display:flex;gap:6px;flex-wrap:wrap;margin-top:7px}
.dsr-edit-hint{font-size:11px;color:var(--dsw-alias-label-secondary);margin:6px 0}
.dsr-mode-box{flex:none;padding:11px 14px 10px;border-bottom:1px solid var(--dsw-alias-border-l1);background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 55%,transparent)}
.dsr-mode-row{display:flex;align-items:center;justify-content:space-between;gap:8px}
.dsr-mode-label{font-size:10.5px;color:var(--dsw-alias-label-secondary);letter-spacing:.02em}
.dsr-mode-desc{font-size:10.5px;line-height:1.55;color:var(--dsw-alias-label-secondary);margin:7px 0 0;padding-left:1px}
.dsr-side-scroll{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain}
.dsr-chat-list{padding:14px}
.dsr-msg{display:flex;flex-direction:column;margin-bottom:14px;animation:dsr-in .16s ease both}
@keyframes dsr-in{from{opacity:0;transform:translateY(3px)}to{opacity:1;transform:none}}
.dsr-msg-user{align-items:flex-end}
.dsr-msg-assistant{align-items:flex-start}
.dsr-msg-bubble{max-width:94%;padding:10px 12px;border-radius:11px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-base);font-size:12.5px;line-height:1.72;overflow-wrap:anywhere}
.dsr-msg-status{margin-top:7px;font-size:10.5px;line-height:1.5;color:var(--dsw-alias-label-secondary)}
.dsr-msg-pages{margin-top:9px;padding-top:6px;border-top:1px solid var(--dsw-alias-border-l1);font-size:9.5px;line-height:1.5;color:var(--dsw-alias-label-secondary)}
.dsr-msg-user .dsr-msg-bubble{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 10%,var(--dsw-alias-bg-base));border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 22%,var(--dsw-alias-border-l1));max-width:90%}
.dsr-msg-meta{display:flex;align-items:center;gap:6px;margin:0 3px 5px;font-size:9.5px;color:var(--dsw-alias-label-secondary)}
.dsr-msg-user .dsr-msg-meta{flex-direction:row-reverse}
.dsr-msg-mode{font-size:9px;padding:1px 6px;border-radius:99px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1)}
.dsr-quote-chip{position:relative;margin:0 0 10px;padding:8px 10px 8px 11px;border-left:2px solid var(--dsw-alias-brand-primary);background:var(--dsw-alias-bg-layer-2);border-radius:0 6px 6px 0;font-size:11px;line-height:1.55;color:var(--dsw-alias-label-secondary);white-space:pre-wrap;max-height:130px;overflow:auto}
.dsr-quote-chip .dsr-quote-label{display:block;font-size:9px;letter-spacing:.06em;text-transform:uppercase;color:var(--dsw-alias-brand-primary);margin-bottom:2px}
.dsr-md{font-size:12.5px;line-height:1.72;overflow-wrap:anywhere}
.dsr-md > :first-child{margin-top:0}
.dsr-md > :last-child{margin-bottom:0}
.dsr-md p{margin:0 0 9px}
.dsr-md h1,.dsr-md h2,.dsr-md h3,.dsr-md h4{font-weight:650;line-height:1.35;margin:14px 0 6px}
.dsr-md h1{font-size:15.5px}.dsr-md h2{font-size:14.5px}.dsr-md h3,.dsr-md h4{font-size:13px}
.dsr-md ul,.dsr-md ol{margin:0 0 9px;padding-left:18px}
.dsr-md li{margin:0 0 4px;line-height:1.65}
.dsr-md blockquote{margin:0 0 9px;padding:1px 0 1px 10px;border-left:2px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-secondary)}
.dsr-md code{font-family:var(--dsh-font-family-code,ui-monospace,Consolas,monospace);font-size:.92em;padding:1px 4px;border-radius:4px;background:var(--dsw-alias-bg-layer-2)}
.dsr-md pre{margin:0 0 10px;padding:9px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:7px;background:var(--dsw-alias-bg-layer-2);overflow:auto;font-size:11px;line-height:1.6}
.dsr-md pre code{padding:0;background:transparent}
.dsr-md a{color:var(--dsw-alias-brand-primary);text-decoration:underline;text-underline-offset:2px}
.dsr-md hr{border:0;border-top:1px solid var(--dsw-alias-border-l1);margin:12px 0}
.dsr-md table{border-collapse:collapse;width:100%;margin:0 0 10px;font-size:11.5px}
.dsr-md td,.dsr-md th{border:1px solid var(--dsw-alias-border-l1);padding:5px 7px;text-align:left;vertical-align:top}
.dsr-cite{appearance:none;border:0;font:inherit;cursor:pointer;display:inline-block;padding:0 4px;margin:0 1px;border-radius:4px;background:color-mix(in srgb,var(--dsw-alias-brand-primary) 10%,transparent);color:var(--dsw-alias-brand-primary);font-size:10.5px;font-weight:550;white-space:nowrap}
.dsr-cite.is-reference{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 6%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--dsw-alias-brand-primary) 28%,transparent)}
.dsr-cite.is-unavailable{appearance:none;border:0;font:inherit;display:inline-block;padding:0 4px;margin:0 1px;border-radius:4px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-size:10.5px;white-space:nowrap;cursor:default}
.dsr-ahead{margin:10px 0 0;padding:10px;border:1px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 26%,var(--dsw-alias-border-l1));border-radius:8px;background:color-mix(in srgb,var(--dsw-alias-brand-primary) 6%,var(--dsw-alias-bg-layer-1));font-size:11px;line-height:1.6;color:var(--dsw-alias-label-secondary)}
.dsr-ahead-head{display:flex;align-items:center;gap:5px;font-weight:650;color:var(--dsw-alias-brand-primary);margin-bottom:3px;font-size:11px}
.dsr-ahead p{margin:0 0 7px}
.dsr-ahead .dsr-btn{height:26px;font-size:10.5px;padding:0 9px;background:var(--dsw-alias-bg-layer-1)}
.dsr-typing{display:inline-flex;gap:3px;align-items:center;padding:3px 0}
.dsr-typing i{width:4px;height:4px;border-radius:50%;background:var(--dsw-alias-label-secondary);animation:dsr-bounce 1s infinite ease-in-out}
.dsr-typing i:nth-child(2){animation-delay:.15s}.dsr-typing i:nth-child(3){animation-delay:.3s}
@keyframes dsr-bounce{0%,60%,100%{transform:translateY(0);opacity:.45}30%{transform:translateY(-3px);opacity:1}}
.dsr-error-box{margin-top:7px;padding:8px 9px;border:1px solid color-mix(in srgb,var(--dsw-alias-state-error-primary) 35%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 7%,transparent);border-radius:6px;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:1.55}
.dsr-fold{margin-top:9px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1);overflow:hidden}
.dsr-fold:first-child{margin-top:0}
.dsr-fold-head{width:100%;appearance:none;border:0;background:transparent;display:flex;align-items:center;gap:6px;padding:7px 9px;font-size:10.5px;color:var(--dsw-alias-label-secondary);cursor:pointer;text-align:left}
.dsr-fold-head:hover{background:var(--dsw-alias-bg-layer-2)}
.dsr-fold-title{font-size:10.5px;font-weight:620;color:var(--dsw-alias-label-primary);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dsr-fold-meta{margin-left:auto;font-size:9.5px;color:var(--dsw-alias-label-secondary);white-space:nowrap;opacity:.85}
.dsr-fold-caret{display:flex;align-items:center;color:var(--dsw-alias-label-secondary);transition:transform .12s ease;flex:none}
.dsr-fold-head.is-open .dsr-fold-caret{transform:rotate(90deg)}
.dsr-fold-body{border-top:1px solid var(--dsw-alias-border-l1);padding:9px 10px;background:var(--dsw-alias-bg-base)}
.dsr-reasoning .dsr-fold-body{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 3%,var(--dsw-alias-bg-base))}
.dsr-reasoning-body{white-space:pre-wrap;font-size:11px;line-height:1.65;color:var(--dsw-alias-label-secondary);max-height:260px;overflow:auto;overflow-wrap:anywhere}
.dsr-fold-actions{display:flex;align-items:center;justify-content:flex-end;gap:6px;margin-top:6px}
.dsr-ctx-note{display:flex;align-items:center;gap:6px;font-size:10.5px;line-height:1.55;color:var(--dsw-alias-label-secondary);padding:3px 0}
.dsr-ctx-note.dsr-ctx-error{justify-content:space-between;color:var(--dsw-alias-label-secondary);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 6%,transparent);border:1px solid color-mix(in srgb,var(--dsw-alias-state-error-primary) 25%,var(--dsw-alias-border-l1));border-radius:6px;padding:7px 8px;gap:10px}
.dsr-ctx-section-title{font-size:8.5px;letter-spacing:.07em;text-transform:uppercase;color:var(--dsw-alias-label-secondary);margin:10px 0 5px;opacity:.85}
.dsr-ctx-section-title:first-child{margin-top:0}
.dsr-ctx-grid{display:grid;grid-template-columns:auto minmax(0,1fr);gap:4px 10px;font-size:10.5px;line-height:1.5}
.dsr-ctx-label{color:var(--dsw-alias-label-secondary);white-space:nowrap}
.dsr-ctx-value{color:var(--dsw-alias-label-primary);overflow-wrap:anywhere;min-width:0}
.dsr-ctx-images{display:flex;gap:8px;overflow-x:auto;padding:1px 0 3px}
.dsr-ctx-image{flex:none;width:138px;display:flex;flex-direction:column;gap:3px;text-decoration:none;color:inherit;border:1px solid var(--dsw-alias-border-l1);border-radius:7px;padding:4px;background:var(--dsw-alias-bg-layer-2)}
.dsr-ctx-image:hover{border-color:var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1)}
.dsr-ctx-image img{display:block;width:100%;height:104px;object-fit:contain;border-radius:4px;background:var(--dsw-alias-bg-base)}
.dsr-ctx-image-label{font-size:9.5px;line-height:1.35;color:var(--dsw-alias-label-primary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dsr-ctx-image-meta{font-size:8.5px;line-height:1.3;color:var(--dsw-alias-label-secondary);opacity:.75}
.dsr-ctx-tabs{display:flex;flex-wrap:wrap;gap:2px;margin:10px 0 6px;border-bottom:1px solid var(--dsw-alias-border-l1)}
.dsr-ctx-tab{appearance:none;border:0;background:transparent;padding:4px 8px;font-size:10px;color:var(--dsw-alias-label-secondary);cursor:pointer;border-bottom:2px solid transparent;margin-bottom:-1px}
.dsr-ctx-tab:hover{color:var(--dsw-alias-label-primary)}
.dsr-ctx-tab.on{color:var(--dsw-alias-brand-primary);border-bottom-color:var(--dsw-alias-brand-primary);font-weight:600}
.dsr-ctx-text{margin:0;padding:8px 9px;max-height:280px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;font-family:var(--dsh-font-family-code,ui-monospace,Consolas,monospace);font-size:10px;line-height:1.55;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l1);border-radius:6px;color:var(--dsw-alias-label-secondary)}
.dsr-empty-chat{text-align:center;padding:30px 22px 20px;color:var(--dsw-alias-label-secondary)}
.dsr-empty-chat-icon{width:40px;height:40px;margin:0 auto 10px;border-radius:12px;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l1);display:flex;align-items:center;justify-content:center;color:var(--dsw-alias-label-secondary)}
.dsr-empty-chat h3{font-size:12.5px;margin:0 0 5px;color:var(--dsw-alias-label-primary)}
.dsr-empty-chat p{font-size:11px;line-height:1.65;margin:0 auto;max-width:260px}
.dsr-empty-chat .dsr-mode-hint{margin-top:10px;padding:8px 10px;border-radius:7px;background:var(--dsw-alias-bg-layer-2);font-size:10.5px;text-align:left;border:1px solid var(--dsw-alias-border-l1)}
.dsr-usage-bar{flex:none;position:relative;display:flex;justify-content:flex-end;padding:2px 12px 0;background:var(--dsw-alias-bg-layer-1)}
.dsr-usage-trigger{appearance:none;display:inline-flex;align-items:center;gap:5px;max-width:100%;padding:3px 7px;border:1px solid transparent;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:9.5px;line-height:1.4;cursor:pointer}
.dsr-usage-trigger:hover,.dsr-usage-trigger.is-open{background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-border-l1);color:var(--dsw-alias-label-primary)}
.dsr-usage-trigger:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.dsr-usage-trigger-text{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dsr-usage-trigger svg:last-child{opacity:.6;flex:none}
.dsr-usage-count{flex:none;padding:0 5px;border-radius:99px;background:var(--dsw-alias-bg-layer-2);font-size:8.5px;line-height:14px;color:var(--dsw-alias-label-secondary)}
.dsr-usage-pop{position:absolute;left:12px;right:12px;bottom:calc(100% + 4px);z-index:25;display:flex;flex-direction:column;box-sizing:border-box;padding:10px 11px;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--dsw-alias-bg-overlay);box-shadow:0 14px 40px color-mix(in srgb,var(--dsw-alias-label-primary) 20%,transparent);max-height:min(440px,70vh);overflow:hidden;overscroll-behavior:contain}
.dsr-usage-body{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain}
.dsr-usage-head{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11.5px;font-weight:650;color:var(--dsw-alias-label-primary)}
.dsr-usage-head>span{display:inline-flex;align-items:center;gap:5px}
.dsr-usage-section{margin:9px 0 4px;font-size:9px;letter-spacing:.06em;text-transform:uppercase;color:var(--dsw-alias-label-secondary)}
.dsr-usage-grid{display:grid;grid-template-columns:auto minmax(0,1fr);gap:4px 10px;font-size:10.5px;line-height:1.5}
.dsr-usage-label{color:var(--dsw-alias-label-secondary);white-space:nowrap}
.dsr-usage-value{color:var(--dsw-alias-label-primary);overflow-wrap:anywhere}
.dsr-usage-note{margin:6px 0 0;font-size:9.5px;line-height:1.55;color:var(--dsw-alias-label-secondary)}
.dsr-usage-error{display:flex;align-items:flex-start;justify-content:space-between;gap:6px}
.dsr-usage-links{display:flex;flex-wrap:wrap;gap:12px;margin-top:6px;font-size:9.5px}
.dsr-usage-links a{display:inline-flex;align-items:center;gap:3px;color:var(--dsw-alias-brand-primary);text-decoration:none}
.dsr-composer{flex:none;position:relative;padding:10px 12px 12px;border-top:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1)}
.dsr-composer-box{border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--dsw-alias-bg-base);padding:8px 9px 7px;transition:border-color .15s,box-shadow .15s}
.dsr-composer-box:focus-within{border-color:var(--dsw-alias-brand-primary);box-shadow:0 0 0 2px color-mix(in srgb,var(--dsw-alias-brand-primary) 12%,transparent)}
.dsr-composer-box textarea{display:block;width:100%;min-height:36px;max-height:170px;resize:none;border:0;outline:0;background:transparent;font-size:12.5px;line-height:1.6;padding:1px 2px;color:var(--dsw-alias-label-primary)}
.dsr-composer-box textarea::placeholder{color:var(--dsw-alias-label-secondary);opacity:.8}
.dsr-composer-row{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:5px}
.dsr-composer-hint{flex:0 1 auto;min-width:0;font-size:9.5px;color:var(--dsw-alias-label-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dsr-send{appearance:none;width:27px;height:27px;border-radius:7px;border:0;display:inline-flex;align-items:center;justify-content:center;background:var(--dsw-alias-brand-primary);color:var(--dsw-alias-label-primary-foreground,var(--dsw-alias-bg-base));cursor:pointer;flex:none}
.dsr-send:hover{filter:brightness(.93)}
.dsr-send:disabled{opacity:.35;cursor:not-allowed}
.dsr-composer .dsr-quote-chip{position:relative;margin-bottom:7px}
.dsr-quote-remove{position:absolute;top:4px;right:4px;width:18px;height:18px;border:0;border-radius:4px;background:transparent;color:var(--dsw-alias-label-secondary);display:flex;align-items:center;justify-content:center;cursor:pointer}
.dsr-mention{position:absolute;left:12px;right:12px;bottom:calc(100% + 6px);z-index:12;display:flex;flex-direction:column;max-height:min(300px,46vh);border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--dsw-alias-bg-overlay);box-shadow:0 14px 40px color-mix(in srgb,var(--dsw-alias-label-primary) 20%,transparent);overflow:hidden}
.dsr-mention-head{flex:none;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;border-bottom:1px solid var(--dsw-alias-border-l1);font-size:10px;color:var(--dsw-alias-label-secondary)}
.dsr-mention-title{font-weight:600;color:var(--dsw-alias-label-primary);white-space:nowrap}
.dsr-mention-path{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;direction:rtl;text-align:left;font-family:var(--dsh-font-family-code,ui-monospace,Consolas,monospace);font-size:9.5px}
.dsr-mention-list{flex:1;min-height:0;overflow:auto;padding:4px}
.dsr-mention-item{appearance:none;width:100%;display:flex;align-items:center;gap:8px;padding:6px 7px;border:1px solid transparent;border-radius:7px;background:transparent;color:var(--dsw-alias-label-primary);text-align:left;cursor:pointer}
.dsr-mention-item[aria-selected="true"]{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 10%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 26%,transparent)}
.dsr-mention-item:disabled{opacity:.5;cursor:not-allowed}
.dsr-mention-icon{flex:none;width:22px;height:22px;border-radius:6px;display:flex;align-items:center;justify-content:center;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary)}
.dsr-mention-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px}
.dsr-mention-name{font-size:11.5px;line-height:1.35;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dsr-mention-sub{font-size:9.5px;color:var(--dsw-alias-label-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;direction:rtl;text-align:left}
.dsr-mention-mark{color:var(--dsw-alias-brand-primary);font-weight:600}
.dsr-mention-foot{flex:none;padding:5px 10px;border-top:1px solid var(--dsw-alias-border-l1);font-size:9.5px;color:var(--dsw-alias-label-secondary);display:flex;justify-content:space-between;gap:8px}
.dsr-mention-empty{padding:16px 10px;text-align:center;font-size:10.5px;color:var(--dsw-alias-label-secondary)}
.dsr-ref-chips{display:flex;flex-wrap:wrap;gap:4px;margin:0 0 6px}
.dsr-ref-chip{display:inline-flex;align-items:center;gap:4px;max-width:100%;padding:2px 3px 2px 6px;border-radius:6px;border:1px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 24%,transparent);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 9%,transparent);font-size:10px;line-height:1.5;color:var(--dsw-alias-label-primary)}
.dsr-ref-chip .dsr-ref-chip-name{max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dsr-ref-chip button{appearance:none;border:0;background:transparent;color:var(--dsw-alias-label-secondary);display:inline-flex;align-items:center;justify-content:center;width:14px;height:14px;border-radius:3px;cursor:pointer;padding:0}
.dsr-ref-chip button:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 10%,transparent);color:var(--dsw-alias-label-primary)}
.dsr-ref-chip.is-static{padding-right:6px}
.dsr-msg-refs{display:flex;flex-wrap:wrap;gap:4px;margin:0 0 6px}
.dsr-quote-remove:hover{background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary)}
.dsr-quotes{display:flex;flex-direction:column;gap:5px;margin:0 0 7px;max-height:248px;overflow-y:auto;overscroll-behavior:contain}
.dsr-quote-card{position:relative;display:flex;flex-direction:column;gap:3px;min-width:0;padding:6px 21px 6px 8px;border:1px solid var(--dsw-alias-border-l1);border-left:2px solid var(--dsw-alias-brand-primary);border-radius:6px;background:var(--dsw-alias-bg-layer-2)}
.dsr-quote-card.is-region{flex-direction:row;align-items:center;gap:8px;padding:5px 21px 5px 5px}
.dsr-quote-copy{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px;justify-content:center}
.dsr-quote-meta{display:flex;align-items:center;gap:4px;min-width:0;font-size:9.5px;line-height:1.4;color:var(--dsw-alias-label-secondary)}
.dsr-quote-meta strong{font-size:10px;font-weight:600;color:var(--dsw-alias-label-primary);white-space:nowrap}
.dsr-quote-meta span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dsr-quote-text{white-space:pre-wrap;overflow-wrap:anywhere;max-height:104px;overflow-y:auto;font-size:11px;line-height:1.55;color:var(--dsw-alias-label-secondary)}
.dsr-quote-thumb{flex:none;width:98px;max-width:32%;align-self:center;padding:0;border:1px solid var(--dsw-alias-border-l1);border-radius:5px;background:var(--dsw-alias-bg-base);overflow:hidden;display:block;cursor:zoom-in;transition:border-color .12s,box-shadow .12s}
.dsr-quote-thumb:hover,.dsr-quote-thumb:focus-visible{outline:none;border-color:var(--dsw-alias-brand-primary);box-shadow:0 0 0 2px color-mix(in srgb,var(--dsw-alias-brand-primary) 16%,transparent)}
.dsr-quote-thumb canvas{display:block;width:100%;height:auto}
.dsr-quote-x{position:absolute;top:3px;right:3px;width:16px;height:16px;padding:0;border:0;border-radius:3px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 82%,transparent);color:var(--dsw-alias-label-secondary);display:flex;align-items:center;justify-content:center;cursor:pointer}
.dsr-quote-x:hover{background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary)}
.dsr-region-shot{display:block;width:100%;min-height:32px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent)}
.dsr-region-shot.is-failed{display:flex;align-items:center;justify-content:center;height:52px;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-layer-2)}
.dsr-quote-hover{position:fixed;z-index:1500;padding:6px;border:1px solid var(--dsw-alias-border-l2);border-radius:9px;background:var(--dsw-alias-bg-overlay);box-shadow:0 18px 50px color-mix(in srgb,var(--dsw-alias-label-primary) 26%,transparent);pointer-events:none;animation:dsr-fade .12s ease both}
.dsr-quote-hover canvas{display:block;width:100%;height:auto;max-height:68vh}
.dsr-quote-hover-label{padding:4px 2px 0;text-align:center;font-size:9.5px;line-height:1.4;color:var(--dsw-alias-label-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dsr-image-layer{position:fixed;inset:0;z-index:1500;display:flex;align-items:center;justify-content:center;padding:24px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 42%,transparent);backdrop-filter:blur(4px);animation:dsr-fade .15s ease both}
.dsr-image-dialog{width:min(1120px,96vw);max-height:94vh;display:flex;flex-direction:column;border:1px solid var(--dsw-alias-border-l2);border-radius:12px;background:var(--dsw-alias-bg-overlay);box-shadow:0 26px 70px color-mix(in srgb,var(--dsw-alias-label-primary) 34%,transparent);overflow:hidden;animation:dsr-modal-in .16s ease both}
.dsr-image-head{flex:none;display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid var(--dsw-alias-border-l1);font-size:11.5px}
.dsr-image-head strong{font-weight:650;white-space:nowrap}
.dsr-image-head span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-secondary);font-size:10px}
.dsr-image-head .dsr-icon-btn{margin-left:auto;flex:none}
.dsr-image-body{flex:1;min-height:0;display:flex;align-items:center;justify-content:center;padding:10px 14px;overflow:auto;background:var(--dsw-alias-bg-base)}
.dsr-image-body canvas{display:block;width:auto;height:auto;max-width:100%;max-height:72vh;margin:auto;background:var(--dsw-alias-bg-base)}
.dsr-image-body .dsr-region-shot{width:auto;max-width:100%;min-height:0;background:transparent}
.dsr-image-foot{flex:none;padding:6px 12px;border-top:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);text-align:center;font-size:9.5px;color:var(--dsw-alias-label-secondary)}
.dsr-translate-head{flex:none;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:11px 14px;border-bottom:1px solid var(--dsw-alias-border-l1)}
.dsr-translate-head label{font-size:10.5px;color:var(--dsw-alias-label-secondary)}
.dsr-select{appearance:auto;height:28px;padding:0 7px;border:1px solid var(--dsw-alias-border-l1);border-radius:7px;background:var(--dsw-alias-bg-base);font-size:11px;color:var(--dsw-alias-label-primary);cursor:pointer;max-width:180px}
.dsr-translate-list{padding:12px}
.dsr-trans-card{border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-base);margin:0 0 10px;overflow:hidden}
.dsr-trans-card-head{display:flex;align-items:center;gap:6px;padding:8px 10px;border-bottom:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);font-size:10px;color:var(--dsw-alias-label-secondary)}
.dsr-trans-card-head .dsr-lang-badge{font-size:9px;padding:1px 5px;border-radius:99px;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-secondary)}
.dsr-trans-card-body{padding:9px 10px 10px}
.dsr-trans-source{margin:0 0 8px;padding-left:8px;border-left:1px solid var(--dsw-alias-border-l2);font-size:10.5px;line-height:1.6;color:var(--dsw-alias-label-secondary);white-space:pre-wrap;max-height:120px;overflow:auto}
.dsr-trans-result{font-size:12.5px;line-height:1.75;overflow-wrap:anywhere}
.dsr-trans-actions{display:flex;align-items:center;justify-content:flex-end;gap:6px;margin-top:7px}
.dsr-mini-btn{appearance:none;border:0;background:transparent;color:var(--dsw-alias-label-secondary);font-size:10px;padding:3px 6px;border-radius:5px;display:inline-flex;align-items:center;gap:3px;cursor:pointer}
.dsr-mini-btn:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.dsr-trans-status{display:flex;align-items:center;gap:6px;font-size:10.5px;color:var(--dsw-alias-label-secondary);margin-top:6px}
.dsr-spinner{width:12px;height:12px;border:1.5px solid color-mix(in srgb,var(--dsw-alias-label-primary) 20%,transparent);border-top-color:var(--dsw-alias-brand-primary);border-radius:50%;animation:dsr-spin .8s linear infinite;display:inline-block;flex:none}
@keyframes dsr-spin{to{transform:rotate(360deg)}}
.dsr-selection{position:fixed;z-index:1200;display:flex;align-items:center;gap:2px;max-width:calc(100vw - 16px);overflow-x:auto;padding:4px;border:1px solid var(--dsw-alias-border-l2);border-radius:9px;background:var(--dsw-alias-bg-overlay);box-shadow:0 10px 30px color-mix(in srgb,var(--dsw-alias-label-primary) 20%,transparent);backdrop-filter:blur(10px);animation:dsr-pop .12s ease both}
@keyframes dsr-pop{from{opacity:0;transform:translate(-50%,4px)}to{opacity:1;transform:translate(-50%,0)}}
.dsr-selection-btn{appearance:none;border:0;background:transparent;color:var(--dsw-alias-label-primary);height:26px;padding:0 8px;border-radius:6px;font-size:11px;font-weight:530;display:inline-flex;align-items:center;gap:4px;cursor:pointer;white-space:nowrap}
.dsr-selection-btn:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 7%,transparent)}
.dsr-selection-btn.primary{background:var(--dsw-alias-brand-primary);color:var(--dsw-alias-label-primary-foreground,var(--dsw-alias-bg-base))}
.dsr-selection-btn.primary:hover{filter:brightness(.93)}
.dsr-selection-btn:disabled{opacity:.42;cursor:not-allowed}
.dsr-selection-btn:disabled:hover{background:transparent}
.dsr-selection-sep{width:1px;height:17px;background:var(--dsw-alias-border-l1);margin:0 2px}
.dsr-selection select{appearance:none;height:26px;border:0;border-radius:6px;background:transparent;font-size:10.5px;color:var(--dsw-alias-label-primary);max-width:82px;padding:0 4px;cursor:pointer}
.dsr-selection select:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 7%,transparent);color:var(--dsw-alias-label-primary)}
.dsr-modal-layer{position:fixed;inset:0;z-index:1400;display:flex;align-items:center;justify-content:center;padding:24px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 34%,transparent);backdrop-filter:blur(3px);animation:dsr-fade .15s ease both}
@keyframes dsr-fade{from{opacity:0}to{opacity:1}}
.dsr-modal{width:min(900px,94vw);height:min(640px,88vh);display:flex;flex-direction:column;border:1px solid var(--dsw-alias-border-l2);border-radius:14px;background:var(--dsw-alias-bg-layer-1);box-shadow:0 26px 70px color-mix(in srgb,var(--dsw-alias-label-primary) 30%,transparent);overflow:hidden;animation:dsr-modal-in .16s ease both}
@keyframes dsr-modal-in{from{opacity:0;transform:scale(.985) translateY(4px)}to{opacity:1;transform:none}}
.dsr-modal-head{flex:none;display:flex;align-items:flex-start;gap:12px;padding:17px 18px 13px}
.dsr-modal-head h2{font-size:15px;margin:0 0 3px;font-weight:650}
.dsr-modal-head p{font-size:11px;line-height:1.5;color:var(--dsw-alias-label-secondary);margin:0;max-width:680px}
.dsr-modal-head .dsr-icon-btn{margin-left:auto}
.dsr-side-label{font-size:9.5px;letter-spacing:.08em;text-transform:uppercase;color:var(--dsw-alias-label-secondary);padding:0 4px;margin:0 0 6px}
.dsr-file-icon{flex:none;width:25px;height:25px;border-radius:6px;display:flex;align-items:center;justify-content:center;font-size:8.5px;font-weight:750;letter-spacing:.02em;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary)}
.dsr-file-icon.pdf{color:var(--dsw-alias-state-error-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 28%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 7%,transparent)}
.dsr-file-icon.word{color:var(--dsw-alias-brand-primary);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 28%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-brand-primary) 7%,transparent)}
.dsr-file-icon.ppt{color:var(--dsw-alias-state-warn-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 28%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 7%,transparent)}
.dsr-file-icon.html{color:var(--dsw-alias-brand-primary);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 28%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-brand-primary) 7%,transparent)}
.dsr-file-icon.md{color:var(--dsw-alias-state-success-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 28%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 7%,transparent)}
.dsr-file-main{flex:1;min-width:0}
.dsr-file-name{display:block;font-size:11.5px;font-weight:520;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dsr-file-sub{display:block;font-size:9.5px;color:var(--dsw-alias-label-secondary);margin-top:1px}
.dsr-modal-foot{flex:none;display:flex;align-items:center;gap:10px;padding:10px 14px;border-top:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2)}
.dsr-file-dialog{width:min(1000px,95vw);height:min(680px,90vh)}
.dsr-file-dialog .dsr-modal-head{padding:14px 16px 12px;border-bottom:1px solid var(--dsw-alias-border-l1)}
.dsr-fb-heading{flex:1;display:flex;align-items:flex-start;gap:10px;min-width:0}
.dsr-fb-heading-icon{flex:none;width:31px;height:31px;border-radius:8px;display:flex;align-items:center;justify-content:center;background:color-mix(in srgb,var(--dsw-alias-brand-primary) 10%,transparent);color:var(--dsw-alias-brand-primary)}
.dsr-fb-heading>div{flex:1;min-width:0}
.dsr-fb-heading h2{font-size:14px;margin:0 0 2px}
.dsr-fb-heading p{font-size:10.5px;line-height:1.45;color:var(--dsw-alias-label-secondary);margin:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dsr-fb-toolbar{flex:none;display:flex;align-items:center;gap:7px;padding:8px 12px;border-bottom:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2)}
.dsr-fb-nav{flex:none;display:flex;align-items:center;gap:1px}
.dsr-fb-nav .dsr-icon-btn{width:28px;height:28px;border-radius:6px}
.dsr-fb-side-toggle{display:none}
.dsr-fb-address{flex:1;min-width:0;height:30px;display:flex;align-items:center;gap:3px;padding:0 3px 0 4px;border:1px solid var(--dsw-alias-border-l1);border-radius:7px;background:var(--dsw-alias-bg-base)}
.dsr-fb-address:focus-within{border-color:var(--dsw-alias-brand-primary)}
.dsr-fb-crumbs{flex:1;min-width:0;display:flex;align-items:center;overflow-x:auto;white-space:nowrap;scrollbar-width:none}
.dsr-fb-crumbs::-webkit-scrollbar{display:none}
.dsr-fb-crumbs>svg{flex:none;color:var(--dsw-alias-label-secondary);opacity:.55}
.dsr-fb-crumb{flex:none;appearance:none;border:0;background:transparent;height:24px;padding:0 6px;border-radius:5px;color:var(--dsw-alias-label-secondary);font-size:11px;cursor:pointer;max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dsr-fb-crumb:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.dsr-fb-crumb.is-current{color:var(--dsw-alias-label-primary);font-weight:560}
.dsr-fb-crumbs-empty{flex:1;min-width:0;padding:0 6px;font-size:11px;color:var(--dsw-alias-label-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dsr-fb-address-input{flex:1;min-width:0;height:26px;border:0;outline:0;background:transparent;padding:0 4px;color:var(--dsw-alias-label-primary);font-size:11px}
.dsr-fb-address-edit{flex:none;width:24px;height:24px;padding:0;border:0;border-radius:5px;background:transparent;color:var(--dsw-alias-label-secondary);display:flex;align-items:center;justify-content:center;cursor:pointer}
.dsr-fb-address-edit:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.dsr-fb-go{flex:none;height:24px;padding:0 8px;border-radius:5px;font-size:10.5px}
.dsr-fb-search{flex:none;width:188px;height:30px;display:flex;align-items:center;gap:5px;padding:0 7px;border:1px solid var(--dsw-alias-border-l1);border-radius:7px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-secondary)}
.dsr-fb-search:focus-within{border-color:var(--dsw-alias-brand-primary)}
.dsr-fb-search input{flex:1;min-width:0;height:100%;border:0;outline:0;background:transparent;padding:0;color:var(--dsw-alias-label-primary);font-size:11px}
.dsr-fb-search-clear{flex:none;width:18px;height:18px;padding:0;border:0;border-radius:4px;background:transparent;color:var(--dsw-alias-label-secondary);display:flex;align-items:center;justify-content:center;cursor:pointer}
.dsr-fb-search-clear:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.dsr-fb-view{flex:none}
.dsr-fb-view .dsr-seg-btn{height:24px;padding:0 7px}
.dsr-fb-body{flex:1;min-height:0;display:flex}
.dsr-fb-side{flex:none;width:190px;padding:10px 8px 14px;border-right:1px solid var(--dsw-alias-border-l1);background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 50%,transparent);overflow-y:auto}
.dsr-fb-side-section{margin-bottom:12px}
.dsr-fb-side-list{display:flex;flex-direction:column;gap:1px}
.dsr-fb-side-item{appearance:none;border:0;border-radius:6px;background:transparent;width:100%;min-width:0;padding:6px 7px;display:flex;align-items:center;gap:7px;color:var(--dsw-alias-label-secondary);font-size:11px;text-align:left;cursor:pointer}
.dsr-fb-side-item:hover{background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary)}
.dsr-fb-side-item.is-active{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 11%,transparent);color:var(--dsw-alias-label-primary);font-weight:550}
.dsr-fb-side-item>svg{flex:none}
.dsr-fb-side-item .dsr-file-icon{width:17px;height:17px;font-size:6px;border-radius:4px}
.dsr-fb-side-text{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dsr-fb-side-empty{padding:5px 7px;font-size:10px;line-height:1.5;color:var(--dsw-alias-label-secondary);opacity:.65}
.dsr-fb-main{flex:1;min-width:0;min-height:0;display:flex;flex-direction:column;background:var(--dsw-alias-bg-base)}
.dsr-fb-banners{flex:none;display:flex;flex-direction:column;gap:6px;padding:8px 12px 0}
.dsr-fb-banner{display:flex;align-items:flex-start;gap:6px;padding:7px 9px;border:1px solid color-mix(in srgb,var(--dsw-alias-state-error-primary) 35%,var(--dsw-alias-border-l1));border-radius:6px;background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 7%,transparent);font-size:10.5px;line-height:1.5;color:var(--dsw-alias-label-secondary)}
.dsr-fb-banner>svg{flex:none;margin-top:1px}
.dsr-fb-banner.is-note{border-color:var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary)}
.dsr-fb-results{position:relative;flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain}
.dsr-fb-results.is-loading>.dsr-fb-grid,.dsr-fb-results.is-loading>.dsr-fb-list{opacity:.45;pointer-events:none}
.dsr-fb-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(112px,1fr));gap:5px;align-content:start;padding:10px 12px 14px}
.dsr-fb-tile{appearance:none;min-width:0;display:flex;flex-direction:column;align-items:center;gap:6px;padding:10px 7px 8px;border:1px solid transparent;border-radius:9px;background:transparent;color:var(--dsw-alias-label-primary);text-align:center;cursor:pointer}
.dsr-fb-tile:hover{background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-border-l1)}
.dsr-fb-tile.is-selected{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 11%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 38%,var(--dsw-alias-border-l1))}
.dsr-fb-tile:disabled{cursor:default;opacity:.42}
.dsr-fb-tile.is-busy{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 8%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 20%,transparent)}
.dsr-fb-tile-icon{flex:none;width:56px;height:52px;display:flex;align-items:center;justify-content:center;border-radius:9px;color:var(--dsw-alias-brand-primary)}
.dsr-fb-tile-icon.is-folder{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 9%,transparent)}
.dsr-fb-tile-icon.is-unsupported{color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-layer-2)}
.dsr-fb-tile-icon .dsr-file-icon{width:42px;height:42px;border-radius:10px;font-size:12px}
.dsr-fb-tile-name{display:-webkit-box;width:100%;font-size:11px;font-weight:520;line-height:1.35;overflow:hidden;-webkit-line-clamp:2;-webkit-box-orient:vertical;word-break:break-word}
.dsr-fb-tile-meta{font-size:9px;line-height:1;color:var(--dsw-alias-label-secondary);max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dsr-fb-list{padding:0 6px 10px}
.dsr-fb-list-head{display:grid;grid-template-columns:minmax(0,1fr) 86px 64px;gap:10px;padding:0 9px;height:30px;align-items:center;border-bottom:1px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-secondary);font-size:9.5px;letter-spacing:.04em;text-transform:uppercase}
.dsr-fb-row{appearance:none;width:100%;display:grid;grid-template-columns:minmax(0,1fr) 86px 64px;gap:10px;align-items:center;height:36px;padding:0 8px;border:1px solid transparent;border-radius:6px;background:transparent;color:var(--dsw-alias-label-primary);font-size:11px;text-align:left;cursor:pointer}
.dsr-fb-row:hover{background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-border-l1)}
.dsr-fb-row.is-selected{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 11%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 38%,var(--dsw-alias-border-l1))}
.dsr-fb-row:disabled{cursor:default;opacity:.42}
.dsr-fb-row.is-busy{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 8%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 20%,transparent)}
.dsr-fb-row-name{min-width:0;display:flex;align-items:center;gap:8px}
.dsr-fb-row-name .dsr-file-icon.is-folder{color:var(--dsw-alias-brand-primary);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 24%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-brand-primary) 7%,transparent)}
.dsr-fb-row-text{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dsr-fb-row-type,.dsr-fb-row-size{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-secondary);font-size:10px}
.dsr-fb-row-size{font-variant-numeric:tabular-nums}
.dsr-fb-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;min-height:180px;padding:44px 24px;color:var(--dsw-alias-label-secondary);font-size:11.5px;line-height:1.6;text-align:center}
.dsr-fb-empty .dsr-btn{height:28px;font-size:11px}
.dsr-fb-loading{position:absolute;inset:0;z-index:3;display:flex;align-items:center;justify-content:center;gap:8px;background:color-mix(in srgb,var(--dsw-alias-bg-base) 55%,transparent);backdrop-filter:blur(1px);color:var(--dsw-alias-label-secondary);font-size:11px;pointer-events:none}
.dsr-fb-foot{flex:none;display:flex;flex-direction:column;gap:9px;padding:11px 14px 12px;border-top:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2)}
.dsr-fb-fields{display:flex;align-items:center;gap:12px;min-width:0}
.dsr-fb-field{display:flex;align-items:center;gap:8px;min-width:0;color:var(--dsw-alias-label-secondary);font-size:11px}
.dsr-fb-field>span{flex:none;white-space:nowrap}
.dsr-fb-name-field{flex:1;min-width:0}
.dsr-fb-name-field input{flex:1;min-width:0;height:30px;padding:0 9px;border:1px solid var(--dsw-alias-border-l2);border-radius:7px;outline:0;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-size:11.5px}
.dsr-fb-name-field input:focus{border-color:var(--dsw-alias-brand-primary)}
.dsr-fb-type-field select{height:30px;min-width:150px;padding:0 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:7px;outline:0;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-size:11px;cursor:pointer}
.dsr-fb-type-field select:focus{border-color:var(--dsw-alias-brand-primary)}
.dsr-fb-foot-actions{display:flex;align-items:center;gap:8px;min-height:31px}
.dsr-fb-supported{font-size:10px;letter-spacing:.02em;color:var(--dsw-alias-label-secondary)}
.dsr-fb-foot-spacer{flex:1}
.dsr-fb-foot-actions .dsr-btn{height:30px;min-width:76px}
.dsr-fb-opening{display:inline-flex;align-items:center;gap:6px;font-size:10.5px;color:var(--dsw-alias-label-secondary)}
.dsr-inline-error{display:flex;gap:6px;align-items:flex-start;margin:8px 14px 0;padding:7px 9px;border:1px solid color-mix(in srgb,var(--dsw-alias-state-error-primary) 35%,var(--dsw-alias-border-l1));border-radius:6px;background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 7%,transparent);font-size:10.5px;line-height:1.5;color:var(--dsw-alias-label-secondary)}
.dsr-hero{max-width:860px;margin:0 auto;padding:56px 38px 80px;display:flex;flex-direction:column;align-items:flex-start}
.dsr-hero-kicker{display:inline-flex;align-items:center;gap:6px;font-size:10px;letter-spacing:.09em;text-transform:uppercase;color:var(--dsw-alias-brand-primary);margin-bottom:13px;font-weight:650}
.dsr-hero h1{font-size:34px;line-height:1.18;letter-spacing:-.025em;margin:0 0 13px;max-width:620px;font-weight:680}
.dsr-hero p.lead{font-size:13.5px;line-height:1.75;color:var(--dsw-alias-label-secondary);margin:0 0 22px;max-width:610px}
.dsr-hero-actions{display:flex;align-items:center;gap:8px;margin-bottom:32px;flex-wrap:wrap}
.dsr-hero-actions .dsr-btn{height:36px;padding:0 15px;font-size:12.5px}
.dsr-hero-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;width:100%;margin-bottom:26px}
.dsr-hero-card{border:1px solid var(--dsw-alias-border-l1);border-radius:10px;padding:14px 14px 13px;background:var(--dsw-alias-bg-layer-1);min-height:116px}
.dsr-hero-card-icon{width:27px;height:27px;border-radius:7px;background:color-mix(in srgb,var(--dsw-alias-brand-primary) 9%,transparent);color:var(--dsw-alias-brand-primary);display:flex;align-items:center;justify-content:center;margin-bottom:9px}
.dsr-hero-card h3{font-size:11.5px;margin:0 0 4px;font-weight:650}
.dsr-hero-card p{font-size:10.5px;line-height:1.6;color:var(--dsw-alias-label-secondary);margin:0}
.dsr-hero-recent{width:100%;border-top:1px solid var(--dsw-alias-border-l1);padding-top:18px}
.dsr-hero-recent h3{font-size:10px;letter-spacing:.08em;text-transform:uppercase;color:var(--dsw-alias-label-secondary);margin:0 0 8px;font-weight:600}
.dsr-hero-recent-list{display:flex;flex-direction:column;gap:2px;max-width:640px}
.dsr-hero-recent-row{appearance:none;border:1px solid transparent;border-radius:7px;background:transparent;display:flex;align-items:center;gap:9px;padding:7px 8px;text-align:left;cursor:pointer;color:var(--dsw-alias-label-primary)}
.dsr-hero-recent-row:hover{background:var(--dsw-alias-bg-layer-1);border-color:var(--dsw-alias-border-l1)}
.dsr-hero-recent-row .dsr-file-main{display:flex;align-items:baseline;gap:8px}
.dsr-hero-recent-row .dsr-file-name{font-size:11.5px;max-width:70%}
.dsr-supported{font-size:10px;color:var(--dsw-alias-label-secondary);letter-spacing:.02em;margin-top:4px}
.dsr-restore{appearance:none;background:transparent;border:0;color:var(--dsw-alias-label-secondary);font-size:10.5px;text-decoration:underline;text-underline-offset:2px;cursor:pointer;padding:0}
.dsr-restore:hover{color:var(--dsw-alias-label-primary)}
.dsr-toc-layer{position:fixed;inset:0;z-index:1100}
.dsr-toc{position:absolute;top:60px;right:22px;width:min(330px,calc(100vw - 40px));box-sizing:border-box;display:flex;flex-direction:column;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--dsw-alias-bg-overlay);box-shadow:0 16px 45px color-mix(in srgb,var(--dsw-alias-label-primary) 22%,transparent);overflow:hidden;animation:dsr-pop2 .13s ease both}
@keyframes dsr-pop2{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}
.dsr-toc-head{flex:none;display:flex;align-items:center;justify-content:space-between;padding:10px 12px;border-bottom:1px solid var(--dsw-alias-border-l1);font-size:11px;font-weight:650}
.dsr-toc-heading{display:flex;align-items:baseline;gap:7px;min-width:0}
.dsr-toc-sub{font-size:9.5px;font-weight:400;opacity:.55;white-space:nowrap}
.dsr-toc-brief{flex:none;height:24px;padding:0 9px;font-size:10px;border-radius:6px;border:1px solid var(--dsw-alias-border-l2);background:transparent;color:var(--dsw-alias-label-primary);cursor:pointer;margin-left:auto;margin-right:6px}
.dsr-toc-brief:hover{background:var(--dsw-alias-bg-layer-2)}
.dsr-toc-list{flex:1;min-height:0;overflow-y:auto;padding:6px 5px 8px}
.dsr-toc-row{display:flex;align-items:center;gap:2px;margin-top:4px}
.dsr-toc-caret{flex:none;width:18px;height:18px;padding:0;border:0;border-radius:4px;background:transparent;color:var(--dsw-alias-label-secondary);display:flex;align-items:center;justify-content:center;cursor:pointer;align-self:center}
.dsr-toc-caret svg{transition:transform .12s ease}
.dsr-toc-row.is-open .dsr-toc-caret svg{transform:rotate(90deg)}
.dsr-toc-caret:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.dsr-toc-caret.is-empty{visibility:hidden;pointer-events:none}
.dsr-toc-item{width:100%;appearance:none;border:0;background:transparent;text-align:left;border-radius:5px;padding:5px 8px;font-size:11px;line-height:1.45;color:var(--dsw-alias-label-primary);cursor:pointer;display:flex;gap:7px;align-items:baseline}
.dsr-toc-row .dsr-toc-item{width:auto;flex:1;min-width:0;padding-left:2px}
.dsr-toc-chapter{font-weight:650}
.dsr-toc-item[data-level="1"]{font-weight:650;margin-top:4px}
.dsr-toc-item[data-level="3"]{font-size:10.5px;opacity:.86}
.dsr-toc-item:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.dsr-toc-item .dsr-toc-page{flex:none;font-size:9px;opacity:.65;margin-left:auto;white-space:nowrap}
.dsr-toc-empty{padding:22px 12px;text-align:center;font-size:11px;color:var(--dsw-alias-label-primary);line-height:1.6}
.dsr-modal-narrow{width:min(620px,94vw);height:auto;max-height:88vh}
.dsr-diag-body{flex:1;min-height:0;overflow-y:auto;padding:0 18px 14px;display:flex;flex-direction:column}
.dsr-diag-row{display:flex;gap:12px;padding:6px 0;border-bottom:1px solid var(--dsw-alias-border-l1);font-size:11.5px;line-height:1.45}
.dsr-diag-row:last-child{border-bottom:0}
.dsr-diag-label{flex:none;width:96px;color:var(--dsw-alias-label-secondary)}
.dsr-diag-value{flex:1;min-width:0;word-break:break-all;color:var(--dsw-alias-label-primary)}
.dsr-card-grip{flex:none;width:13px;height:13px;margin-left:2px;opacity:.42;cursor:move;touch-action:none;background-image:radial-gradient(currentColor 1px,transparent 1.3px);background-size:4px 4px}
.dsr-card-resize{position:absolute;z-index:6;touch-action:none}
.dsr-card-resize.is-e{top:0;right:0;bottom:12px;width:6px;cursor:ew-resize}
.dsr-card-resize.is-s{left:0;right:12px;bottom:0;height:6px;cursor:ns-resize}
.dsr-card-resize.is-se{right:0;bottom:0;width:14px;height:14px;cursor:nwse-resize;border-right:2px solid color-mix(in srgb,var(--dsw-alias-label-primary) 22%,transparent);border-bottom:2px solid color-mix(in srgb,var(--dsw-alias-label-primary) 22%,transparent);border-bottom-right-radius:3px}
.dsr-card-resize:hover{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 16%,transparent)}
.dsr-search-layer{position:fixed;inset:0;z-index:1100}
.dsr-search{position:absolute;top:60px;right:22px;width:min(420px,calc(100vw - 40px));box-sizing:border-box;display:flex;flex-direction:column;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--dsw-alias-bg-overlay);box-shadow:0 16px 45px color-mix(in srgb,var(--dsw-alias-label-primary) 22%,transparent);overflow:hidden;animation:dsr-pop2 .13s ease both}
.dsr-search-head{flex:none;display:flex;align-items:center;gap:7px;padding:9px 10px;border-bottom:1px solid var(--dsw-alias-border-l1)}
.dsr-search-input{flex:1;min-width:0;height:28px;padding:0 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-size:12px}
.dsr-search-meta{flex:none;padding:6px 12px;border-bottom:1px solid var(--dsw-alias-border-l1);font-size:10px;color:var(--dsw-alias-label-secondary)}
.dsr-search-list{flex:1;min-height:0;overflow-y:auto;padding:4px 5px 6px}
.dsr-search-result{width:100%;display:flex;align-items:baseline;gap:8px;border:0;background:transparent;border-radius:5px;padding:6px 8px;text-align:left;font-size:11px;line-height:1.5;color:var(--dsw-alias-label-primary);cursor:pointer}
.dsr-search-result:hover,.dsr-search-result.is-active{background:var(--dsw-alias-bg-layer-2)}
.dsr-search-snippet{flex:1;min-width:0;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.dsr-search-snippet mark{background:rgba(255,220,0,.48);color:inherit;border-radius:2px;padding:0 1px}
.dsr-search-marks{position:absolute;inset:0;pointer-events:none;z-index:4;overflow:hidden}.dsr-search-mark{position:absolute;background:rgba(255,220,0,.42);border-radius:2px;pointer-events:none}.dsr-search-mark.is-active{background:rgba(255,220,0,.62);outline:1px solid #d9a600}
.dsr-search-page{flex:none;font-size:9px;opacity:.65;margin-left:auto;white-space:nowrap}
.dsr-clip-card{position:fixed;z-index:1000;box-sizing:border-box;display:flex;flex-direction:column;border:1px solid var(--dsw-alias-border-l2);border-radius:11px;background:var(--dsw-alias-bg-overlay);box-shadow:0 18px 50px color-mix(in srgb,var(--dsw-alias-label-primary) 24%,transparent);overflow:hidden;animation:dsr-pop2 .13s ease both}
.dsr-clip-head{flex:none;display:flex;align-items:center;gap:7px;padding:9px 10px;border-bottom:1px solid var(--dsw-alias-border-l1);font-size:11.5px;font-weight:650;cursor:move;user-select:none}
.dsr-clip-head>svg{flex:none}
.dsr-clip-head strong{flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:650}
.dsr-clip-count{flex:none;padding:0 5px;border-radius:99px;background:var(--dsw-alias-bg-layer-2);font-size:8.5px;line-height:14px;color:var(--dsw-alias-label-secondary);font-weight:450}
.dsr-clip-head .dsr-icon-btn{flex:none;width:24px;height:24px}
.dsr-clip-head .dsr-icon-btn:first-of-type{margin-left:auto}
.dsr-clip-list{flex:1;min-height:0;overflow-x:hidden;overflow-y:auto;padding:8px 8px 7px;overscroll-behavior:contain;scrollbar-width:thin}
.dsr-clip-empty{padding:22px 12px;text-align:center;font-size:10.5px;line-height:1.65;color:var(--dsw-alias-label-secondary)}
.dsr-clip-row{display:flex;flex-direction:column;gap:6px;padding:7px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;margin-bottom:7px;background:var(--dsw-alias-bg-layer-1)}
.dsr-clip-row:last-child{margin-bottom:0}
.dsr-clip-row.is-text{padding:9px}
.dsr-clip-text{appearance:none;display:block;width:100%;max-height:154px;overflow:auto;padding:0;border:0;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:11px;line-height:1.65;text-align:left;white-space:pre-wrap;overflow-wrap:anywhere;cursor:pointer;scrollbar-width:thin}
.dsr-clip-text:hover,.dsr-clip-text:focus-visible{color:var(--dsw-alias-brand-primary);outline:none}
.dsr-clip-row.is-text .dsr-clip-meta{font-size:10px}
.dsr-clip-thumb{width:100%;padding:0;border:0;border-radius:5px;background:var(--dsw-alias-bg-base);cursor:pointer;overflow:hidden;display:block}
.dsr-clip-thumb:hover{box-shadow:0 0 0 1px var(--dsw-alias-brand-primary)}
.dsr-clip-crop{display:block;position:relative;width:100%;overflow:hidden;background:var(--dsw-alias-bg-layer-2)}
.dsr-clip-canvas{display:block;width:auto;height:auto;max-width:100%;max-height:var(--dsr-clip-image-max-height,220px);margin:0 auto}
.dsr-clip-html-canvas{width:100%;height:auto}
.dsr-clip-canvas.is-loading{min-height:32px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 7%,transparent)}
.dsr-clip-failed{display:flex;align-items:center;justify-content:center;height:72px;color:var(--dsw-alias-label-secondary)}
.dsr-clip-meta{width:100%;min-width:0;display:flex;flex-direction:row;gap:8px;align-items:center;justify-content:space-between}
.dsr-clip-page{appearance:none;border:0;background:transparent;padding:0;font-size:10.5px;font-weight:600;color:var(--dsw-alias-label-primary);cursor:pointer;text-align:left}
.dsr-clip-time{font-size:9px;color:var(--dsw-alias-label-secondary)}
.dsr-clip-meta .dsr-mini-btn{flex:none}
.dsr-side-resizer{position:absolute;left:-4px;top:0;bottom:0;width:8px;z-index:12;cursor:col-resize;touch-action:none;outline:none}
.dsr-side-resizer::after{content:'';position:absolute;left:3px;top:0;bottom:0;width:2px;background:transparent;transition:background .12s}
.dsr-side-resizer:hover::after,.dsr-side-resizer:focus-visible::after{background:var(--dsw-alias-brand-primary)}
.dsr-original{position:relative;flex:1;min-height:0;display:flex;flex-direction:column;background:var(--dsw-alias-bg-layer-2)}
.dsr-original-bar{flex:none;display:flex;align-items:center;gap:8px;padding:7px 12px;border-bottom:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);font-size:10.5px;color:var(--dsw-alias-label-secondary);min-height:42px;overflow-x:auto;scrollbar-width:none}
.dsr-original-bar::-webkit-scrollbar{display:none}
.dsr-original-bar .dsr-btn{height:26px;font-size:10.5px}
.dsr-original-hint{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding-left:4px}
.dsr-engine{flex:none;padding:1px 6px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;font-size:9.5px;color:var(--dsw-alias-label-secondary);white-space:nowrap}
.dsr-engine.is-fallback{color:var(--dsw-alias-state-warn-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 45%,var(--dsw-alias-border-l1))}
.dsr-pdf-pager{display:flex;align-items:center;gap:3px;flex:none}
.dsr-pdf-page-input{width:42px;height:25px;border:1px solid var(--dsw-alias-border-l1);border-radius:5px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-size:10.5px;text-align:center;outline:0;padding:0 2px}
.dsr-pdf-page-input:focus{border-color:var(--dsw-alias-brand-primary)}
.dsr-pdf-count{font-variant-numeric:tabular-nums;white-space:nowrap;padding:0 3px}
.dsr-pdf-scroll{flex:1;min-height:0;overflow:auto;overflow-y:scroll;overscroll-behavior:contain;padding:20px 16px;background:var(--dsw-alias-bg-layer-2);scrollbar-gutter:stable}
.dsr-pdf-scroll.dsr-selecting-region{cursor:crosshair;user-select:none;touch-action:none}
.dsr-pdf-scroll.dsr-selecting-region .dsr-pdf-page,.dsr-pdf-scroll.dsr-selecting-region .dsr-pdf-textLayer{cursor:crosshair;user-select:none}
.dsr-region-box{position:fixed;z-index:1300;border:1.5px solid var(--dsw-alias-brand-primary);border-radius:2px;background:color-mix(in srgb,var(--dsw-alias-brand-primary) 14%,transparent);box-shadow:0 0 0 1px color-mix(in srgb,var(--dsw-alias-brand-primary) 35%,transparent) inset;pointer-events:none}
.dsr-pdf-stage{min-height:100%;display:flex;justify-content:safe center;align-items:safe center;width:max-content;min-width:100%}
.dsr-pdf-mode{display:inline-flex;align-items:center;gap:2px;flex:none;padding:2px;border:1px solid var(--dsw-alias-border-l1);border-radius:7px;background:var(--dsw-alias-bg-layer-2)}
.dsr-pdf-mode .dsr-seg-btn{height:22px;padding:0 8px;font-size:10.5px}
.dsr-pdf-flow{min-height:100%;display:flex;flex-direction:column;justify-content:center;align-items:center;gap:16px;padding:0 0 26px;width:max-content;min-width:100%}
.dsr-zoom{display:flex;align-items:center;gap:3px;flex:none}.dsr-zoom select{max-width:100px;height:26px;font-size:10.5px}.dsr-original-bar{flex-wrap:wrap}.dsr-original-hint{min-width:60px}
.dsr-pdf-page-block{position:relative;display:flex;flex-direction:column;align-items:flex-start;flex:none;scroll-margin-top:14px}
.dsr-pdf-page-no{font-size:10px;line-height:1;color:var(--dsw-alias-label-secondary);margin:0 0 6px 2px;letter-spacing:.04em;user-select:none}
.dsr-pdf-page-block.is-current .dsr-pdf-page-no{color:var(--dsw-alias-brand-primary)}
.dsr-pdf-page-block.is-current .dsr-pdf-page{box-shadow:0 10px 34px color-mix(in srgb,var(--dsw-alias-label-primary) 22%,transparent)}
.dsr-pdf-page-placeholder{position:absolute;inset:0;z-index:3;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:8px;padding:20px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-secondary);font-size:10.5px;line-height:1.5;text-align:center;pointer-events:none}
.dsr-pdf-page-placeholder .dsr-spinner{border-color:var(--dsw-alias-border-l2);border-top-color:var(--dsw-alias-label-primary)}
.dsr-pdf-page{position:relative;flex:none;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-secondary);box-shadow:0 8px 28px color-mix(in srgb,var(--dsw-alias-label-primary) 16%,transparent);overflow:hidden}
.dsr-mark-layer{position:absolute;inset:0;z-index:3;pointer-events:none;overflow:hidden}.dsr-mark{position:absolute;background:color-mix(in srgb,var(--dsw-alias-brand-primary) 22%,transparent);border-bottom:1px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 60%,transparent)}.dsr-mark-note{position:absolute;pointer-events:auto;min-width:18px;height:19px;padding:0 3px;border:1px solid var(--dsw-alias-border-l2);border-radius:4px;background:var(--dsw-alias-bg-overlay);color:var(--dsw-alias-brand-primary);font-size:11px;cursor:pointer}.dsr-study-dialog{width:min(720px,100%);max-height:88vh;display:flex;flex-direction:column;border:1px solid var(--dsw-alias-border-l2);border-radius:12px;background:var(--dsw-alias-bg-overlay);color:var(--dsw-alias-label-primary);box-shadow:0 20px 60px color-mix(in srgb,var(--dsw-alias-label-primary) 18%,transparent);overflow:hidden}.dsr-study-dialog-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:13px 16px;border-bottom:1px solid var(--dsw-alias-border-l1)}.dsr-study-dialog-body{padding:16px;overflow:auto;min-height:0;font-size:12px;line-height:1.65}.dsr-study-dialog-body label{display:block;margin:10px 0 4px}.dsr-study-dialog-body textarea,.dsr-study-dialog-body input{width:100%;box-sizing:border-box;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);border:1px solid var(--dsw-alias-border-l1);border-radius:6px;padding:8px;font:inherit}.dsr-study-dialog-body textarea{min-height:130px;resize:vertical}.dsr-note-row{border:1px solid var(--dsw-alias-border-l1);border-radius:8px;padding:10px;margin:9px 0}.dsr-note-row blockquote,.dsr-evidence-quote{white-space:pre-wrap;margin:8px 0;padding:9px 11px;border-left:2px solid var(--dsw-alias-brand-primary);background:var(--dsw-alias-bg-layer-2);max-height:240px;overflow:auto}.dsr-note-actions{display:flex;gap:7px;align-items:center;flex-wrap:wrap;margin-top:10px}.dsr-evidence-dialog{width:min(980px,100%);max-height:92vh}.dsr-evidence-bar{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin:10px 0 6px}.dsr-evidence-hint{color:var(--dsw-alias-label-secondary);font-size:11px}.dsr-evidence-viewport{position:relative;max-height:64vh;overflow:auto;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-base)}.dsr-evidence-shot{position:relative;margin:0 auto}.dsr-evidence-page{display:block;width:100%;height:auto;user-select:none}.dsr-evidence-hit{position:absolute;pointer-events:none;border-radius:2px;background:rgba(250,204,21,.45);box-shadow:0 0 0 1px rgba(202,138,4,.5)}.dsr-evidence-actions{display:flex;justify-content:flex-end;margin-top:10px}.dsr-note-meta{color:var(--dsw-alias-label-secondary);font-size:11px}.dsr-note-filter{display:flex;gap:8px}.dsr-note-filter input{flex:1;min-width:0}
.dsr-pdf-canvas{display:block;position:absolute;inset:0;width:100%;height:100%;filter:var(--dsr-pdf-filter,none)}
.dsr-pdf-textLayer{position:absolute;inset:0;overflow:clip;opacity:1;line-height:1;text-align:initial;letter-spacing:normal;word-spacing:normal;text-size-adjust:none;forced-color-adjust:none;transform-origin:0 0;caret-color:CanvasText;z-index:2;--total-scale-factor:1;--min-font-size:1;--text-scale-factor:calc(var(--total-scale-factor) * var(--min-font-size));--min-font-size-inv:calc(1 / var(--min-font-size))}
.dsr-pdf-textLayer span,.dsr-pdf-textLayer br{color:transparent;position:absolute;white-space:pre;cursor:text;transform-origin:0% 0%;user-select:text}
.dsr-pdf-textLayer > :not(.markedContent),.dsr-pdf-textLayer .markedContent span:not(.markedContent){z-index:1;--font-height:0;font-size:calc(var(--text-scale-factor) * var(--font-height));--scale-x:1;--rotate:0deg;transform:rotate(var(--rotate)) scaleX(var(--scale-x)) scale(var(--min-font-size-inv))}
.dsr-pdf-textLayer .markedContent{display:contents}
.dsr-pdf-textLayer ::selection{background:var(--dsw-alias-bg-document-selection,rgba(59,130,246,.4));color:transparent}
.dsr-pdf-textLayer .endOfContent{display:block;position:absolute;inset:100% 0 0;z-index:0;cursor:default;user-select:none}
.dsr-pdf-busy{position:absolute;right:9px;top:9px;z-index:4;display:flex;align-items:center;gap:6px;padding:4px 8px;border-radius:99px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-overlay);color:var(--dsw-alias-label-secondary);font-size:9.5px;box-shadow:0 3px 10px color-mix(in srgb,var(--dsw-alias-label-primary) 14%,transparent)}
.dsr-pdf-busy .dsr-spinner{border-color:var(--dsw-alias-border-l2);border-top-color:var(--dsw-alias-label-primary)}
.dsr-pdf-fallback{max-width:620px;margin:10vh auto 0;padding:22px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1);text-align:center;color:var(--dsw-alias-label-secondary);font-size:11.5px;line-height:1.65}
.dsr-pdf-fallback h3{font-size:14px;margin:0 0 7px;color:var(--dsw-alias-label-primary)}
.dsr-pdf-fallback p{margin:0 0 13px}
.dsr-pdf-fallback .dsr-btn{height:29px;font-size:11px}
.dsr-original-loading{flex:1;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:9px;color:var(--dsw-alias-label-secondary);font-size:11.5px;text-align:center;padding:30px}
.dsr-native-frame{flex:1;min-height:0;width:100%;border:0;background:var(--dsw-alias-bg-layer-2)}
.dsr-html-original{background:var(--dsw-alias-bg-layer-2)}
.dsr-html-frame{flex:1;min-height:0;width:100%;border:0;background:#fff;color-scheme:light}
.dsr-html-stage{position:relative;flex:1;min-height:0;display:flex}
.dsr-html-stage .dsr-original-loading{position:absolute;inset:0;background:var(--dsw-alias-bg-layer-1)}
.dsr-evidence-html{position:relative;display:flex;min-height:320px;height:min(62vh,640px);border:1px solid var(--dsw-alias-border-l1);border-radius:8px;overflow:hidden;background:#fff}
.dsr-evidence-frame{flex:1;width:100%;min-height:0;border:0;background:#fff;color-scheme:light}
.dsr-evidence-html-loading{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;background:color-mix(in srgb,var(--dsw-alias-bg-base) 80%,transparent);color:var(--dsw-alias-label-secondary);font-size:11px;pointer-events:none}
.dsr-toast-stack{position:fixed;left:50%;bottom:32px;transform:translateX(-50%);z-index:1600;display:flex;flex-direction:column;align-items:center;gap:6px;max-width:calc(100vw - 32px);pointer-events:none}
.dsr-toast{max-width:100%;padding:8px 14px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-overlay);color:var(--dsw-alias-label-primary);font-size:11.5px;box-shadow:0 8px 26px color-mix(in srgb,var(--dsw-alias-label-primary) 20%,transparent);animation:dsr-toast-in .16s ease both}
.dsr-crash{max-width:560px;margin:14vh auto 0;padding:26px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1);text-align:center}
.dsr-crash h2{font-size:16px;margin:0 0 8px}
.dsr-crash p{font-size:12px;line-height:1.7;color:var(--dsw-alias-label-secondary);margin:0 0 16px;white-space:pre-wrap}
.dsr-crash pre{text-align:left;max-height:180px;overflow:auto;font-size:10.5px;padding:10px;border-radius:7px;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l1);white-space:pre-wrap;color:var(--dsw-alias-label-secondary)}
@keyframes dsr-toast-in{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}
.dsr-overlay-loading{position:absolute;inset:0;z-index:20;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:10px;background:color-mix(in srgb,var(--dsw-alias-bg-base) 78%,transparent);backdrop-filter:blur(3px);font-size:11.5px;color:var(--dsw-alias-label-secondary)}
.dsr-overlay-loading strong{font-size:12.5px;color:var(--dsw-alias-label-primary);font-weight:540}
.dsr-scrim{display:none}
.dsr-sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
@media (max-width:1240px){.dsr-side{width:350px}.dsr-doc{padding-left:26px;padding-right:26px}.dsr-warnings{padding-left:26px;padding-right:26px}}
@media (max-width:1080px){
  .dsr-side{position:absolute;top:0;right:0;bottom:0;width:min(390px,92vw);box-shadow:-18px 0 44px color-mix(in srgb,var(--dsw-alias-label-primary) 18%,transparent)}
  .dsr-scrim{display:block;position:absolute;inset:0;z-index:5;background:color-mix(in srgb,var(--dsw-alias-label-primary) 28%,transparent);backdrop-filter:blur(1px)}
  .dsr-header{gap:10px;padding:0 14px}
  .dsr-header-main{padding-left:12px}
  .dsr-brand-tag{display:none}
  .dsr-hero-grid{grid-template-columns:1fr 1fr}
}
@media (max-width:760px){
  .dsr-header{height:56px;padding:0 10px;gap:7px}
  .dsr-brand-text{display:none}
  .dsr-header-main{padding-left:8px;border-left:0}
  .dsr-doc-title{font-size:12.5px}
  .dsr-doc-meta{font-size:9.5px}
  .dsr-header-actions{gap:3px}
  .dsr-header-actions .dsr-btn span{display:none}
  .dsr-header-actions .dsr-btn{padding:0 8px}
  .dsr-seg-btn{padding:0 7px}
  .dsr-doc{padding:18px 12px 100px}
  .dsr-paper{padding:22px 18px 26px;border-radius:9px}
  .dsr-page-label{font-size:9.5px}
  .dsr-warnings{padding-left:12px;padding-right:12px;margin-top:12px}
  .dsr-hero{padding:32px 18px 60px}
  .dsr-hero h1{font-size:27px}
  .dsr-hero-grid{grid-template-columns:1fr}
  .dsr-modal-layer{padding:0;align-items:stretch}
  .dsr-modal{width:100%;height:100%;border-radius:0;border:0}
  .dsr-fb-side-toggle{display:inline-flex}
  .dsr-fb-body{flex-direction:column}
  .dsr-fb-side{display:none;width:100%;max-height:200px;border-right:0;border-bottom:1px solid var(--dsw-alias-border-l1)}
  .dsr-fb-body.is-side-open .dsr-fb-side{display:block}
  .dsr-fb-toolbar{flex-wrap:wrap}
  .dsr-fb-address{flex:1 1 200px}
  .dsr-fb-search{flex:1 1 150px;width:auto}
  .dsr-fb-fields{flex-wrap:wrap}
  .dsr-fb-name-field{flex:1 1 100%}
  .dsr-fb-type-field{flex:1 1 100%}
  .dsr-fb-type-field select{flex:1;width:100%;min-width:0}
  .dsr-fb-foot-actions{flex-wrap:wrap}
  .dsr-side{width:min(100vw,390px)}
  .dsr-toc{right:10px;top:55px}
  .dsr-side-head{padding-top:10px}
  .dsr-header-main{min-width:0}
  .dsr-doc-path{display:none}
  .dsr-original-hint{display:none}
  .dsr-pdf-mode .dsr-seg-btn{padding:0 6px}
  .dsr-image-layer{padding:0;align-items:stretch}
  .dsr-image-dialog{width:100%;max-height:100%;border-radius:0;border:0}
  .dsr-image-body{padding:6px}
  .dsr-quote-thumb{width:82px}
  .dsr-quote-hover{display:none}
}
@media (prefers-reduced-motion:reduce){
  .dsr-root *,.dsr-root *::before,.dsr-root *::after{animation-duration:0.001ms!important;transition-duration:0.001ms!important;scroll-behavior:auto!important}
}
.dsr-act-layer{position:fixed;z-index:1300;display:flex;align-items:flex-start;box-sizing:border-box;font-family:var(--dsh-font-family-content,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif);font-size:12px;color:var(--dsw-alias-label-primary);pointer-events:auto}
.dsr-act-layer *,.dsr-act-layer *::before,.dsr-act-layer *::after{box-sizing:border-box}
.dsr-act-layer button{font:inherit;color:inherit}
.dsr-act-layer :focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.dsr-act-menu{width:min(var(--dsr-act-menu-width,360px),calc(100vw - 24px));max-height:calc(100vh - 96px);overflow:auto;padding:6px;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--dsw-alias-bg-overlay);box-shadow:0 16px 45px color-mix(in srgb,var(--dsw-alias-label-primary) 22%,transparent);animation:dsr-pop2 .13s ease both;scrollbar-width:thin}
.dsr-act-menu:focus{outline:none}
.dsr-act-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 8px 4px}
.dsr-act-title{flex:1;min-width:0;color:var(--dsw-alias-label-primary);font-size:12px;font-weight:600;line-height:18px}
.dsr-act-head-actions{display:flex;align-items:center;gap:4px;flex:none}
.dsr-act-mark-all{appearance:none;display:inline-flex;align-items:center;gap:4px;height:24px;padding:0 7px;border:1px solid transparent;border-radius:7px;background:transparent;color:var(--dsw-alias-label-secondary);font-size:10.5px;font-weight:500;line-height:1;white-space:nowrap;cursor:pointer}
.dsr-act-mark-all:hover:not(:disabled){border-color:var(--dsw-alias-border-l1);background:color-mix(in srgb,var(--dsw-alias-label-primary) 7%,transparent);color:var(--dsw-alias-label-primary)}
.dsr-act-mark-all:active:not(:disabled){transform:translateY(1px)}
.dsr-act-mark-all:disabled{opacity:.45;cursor:default}
.dsr-act-mark-all svg{flex:none}
.dsr-act-close{width:24px;height:24px;flex:none}
.dsr-act-section{display:flex;flex-direction:column;gap:1px}
.dsr-act-section-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 8px 4px;color:var(--dsw-alias-label-secondary);font-size:9.5px;font-weight:600;letter-spacing:.04em;text-transform:uppercase}
.dsr-act-count{color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
.dsr-act-rows{display:flex;flex-direction:column;gap:1px}
.dsr-act-row{appearance:none;display:flex;align-items:center;gap:8px;width:100%;min-height:38px;padding:6px 8px;border:1px solid transparent;border-radius:7px;background:transparent;color:var(--dsw-alias-label-primary);text-align:left;cursor:pointer}
.dsr-act-row:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent);border-color:var(--dsw-alias-border-l1)}
.dsr-act-row:active{transform:translateY(1px)}
.dsr-act-glyph{flex:none;width:8px;height:8px;border-radius:50%;background:var(--dsw-alias-label-tertiary)}
.dsr-act-glyph.is-waiting{background:var(--dsw-alias-state-warn-primary)}
.dsr-act-glyph.is-failed{background:var(--dsw-alias-state-error-primary)}
.dsr-act-glyph.is-done{background:var(--dsw-alias-label-tertiary)}
.dsr-act-glyph.is-working{width:10px;height:10px;border:1.5px solid var(--dsw-alias-border-l2);border-top-color:var(--dsw-alias-brand-primary);background:transparent;animation:dsr-act-spin .8s linear infinite}
@keyframes dsr-act-spin{to{transform:rotate(360deg)}}
.dsr-act-row-body{display:flex;flex:1;flex-direction:column;gap:1px;min-width:0}
.dsr-act-row-title{font-size:11.5px;line-height:1.35;overflow-wrap:anywhere}
.dsr-act-row-meta{color:var(--dsw-alias-label-secondary);font-size:10px;line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dsr-act-empty{padding:18px 14px 20px;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:1.6;text-align:center}
.dsr-act-preview{position:absolute;top:0;right:calc(100% + 10px);width:min(var(--dsr-act-preview-width,320px),calc(100vw - 24px));max-height:min(460px,calc(100vh - 32px));overflow:auto;padding:12px;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--dsw-alias-bg-overlay);box-shadow:0 16px 45px color-mix(in srgb,var(--dsw-alias-label-primary) 22%,transparent);color:var(--dsw-alias-label-primary);animation:dsr-pop2 .13s ease both}
.dsr-act-preview-head{display:flex;flex-direction:column;gap:3px}
.dsr-act-preview-title{font-size:12px;font-weight:600;line-height:1.35;overflow-wrap:anywhere}
.dsr-act-preview-status{display:flex;align-items:center;gap:5px;color:var(--dsw-alias-label-secondary);font-size:10px;line-height:1.3}
.dsr-act-preview-path{color:var(--dsw-alias-label-secondary);font-size:10px;line-height:1.4;overflow-wrap:anywhere;word-break:break-all}
.dsr-act-preview-divider{height:1px;margin:2px 0;background:var(--dsw-alias-border-l1)}
.dsr-act-preview-label{color:var(--dsw-alias-label-secondary);font-size:9.5px;font-weight:600;letter-spacing:.04em;text-transform:uppercase}
.dsr-act-preview-messages{display:flex;flex-direction:column;gap:8px;margin-top:6px}
.dsr-act-preview-message{display:flex;flex-direction:column;gap:1px}
.dsr-act-preview-role{color:var(--dsw-alias-label-secondary);font-size:9px;font-weight:600}
.dsr-act-preview-text{color:var(--dsw-alias-label-primary);font-size:11px;line-height:1.5;overflow-wrap:anywhere;white-space:pre-wrap}
.dsr-act-preview-note{margin-top:4px;color:var(--dsw-alias-label-secondary);font-size:10.5px;line-height:1.5}
.dsr-act-notice{position:fixed;z-index:1310;display:flex;align-items:flex-start;gap:8px;box-sizing:border-box;padding:10px 8px 10px 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--dsw-alias-bg-overlay);box-shadow:0 16px 45px color-mix(in srgb,var(--dsw-alias-label-primary) 22%,transparent);color:var(--dsw-alias-label-primary);font-family:var(--dsh-font-family-content,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif);font-size:12px;pointer-events:auto;overflow:hidden;animation:dsr-pop2 .13s ease both}
.dsr-act-notice *,.dsr-act-notice *::before,.dsr-act-notice *::after{box-sizing:border-box}
.dsr-act-notice-icon{flex:none;width:22px;height:22px;display:inline-flex;align-items:center;justify-content:center;border-radius:50%;background:color-mix(in srgb,var(--dsw-alias-brand-primary) 14%,transparent);color:var(--dsw-alias-brand-primary)}
.dsr-act-notice-body{flex:1;min-width:0;min-height:0;display:flex;flex-direction:column;gap:2px;padding:1px 0 0;overflow:auto}
.dsr-act-notice-line{font-size:11.5px;line-height:1.5;overflow-wrap:anywhere}
.dsr-act-notice-close{appearance:none;flex:none;width:22px;height:22px;padding:0;display:inline-flex;align-items:center;justify-content:center;border:1px solid transparent;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;cursor:pointer}
.dsr-act-notice-close:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent);color:var(--dsw-alias-label-primary)}
.dsr-act-notice-close:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.dsr-act-notice.is-inline{position:static;z-index:auto;width:auto;max-height:180px;margin:2px 4px 6px;padding:8px 6px 8px 10px;border-radius:8px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 70%,transparent);box-shadow:none;animation:none}
@media (prefers-reduced-motion:reduce){
  .dsr-act-glyph.is-working{animation:none}
  .dsr-act-menu,.dsr-act-preview,.dsr-act-notice{animation:none}
}
`

    // ── helpers ──────────────────────────────────────────────────────────────

    function tr(t, key, vars) {
      let value = t(key)
      if (vars !== undefined && value !== key) {
        for (const [name, replacement] of Object.entries(vars)) {
          value = value.split(`{${name}}`).join(String(replacement))
        }
      }
      return value
    }

    function cls(...values) {
      return values.filter(Boolean).join(' ')
    }

    function uid() {
      try {
        return globalThis.crypto?.randomUUID?.() ?? `m${Date.now()}${Math.random().toString(16).slice(2)}`
      } catch {
        return `m${Date.now()}${Math.random().toString(16).slice(2)}`
      }
    }

    const FOCUSABLE = 'button:not([disabled]),[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'
    const SEARCH_RESULT_LIMIT = 200

    // Pure keyboard policy. Text inputs keep literal WASD; navigation scopes
    // normalize them before dispatch so every supported arrow has an alias.
    function keyboardCommand(event, scope, immersive = false) {
      if (event.defaultPrevented || event.isComposing || event.nativeEvent?.isComposing || event.keyCode === 229) return null
      const literal = String(event.key).toLowerCase()
      if (event.ctrlKey || event.metaKey) {
        // Ctrl/⌘+F belongs to the in-reader finder. Everything else keeps the
        // system/browser combination untouched.
        if (event.altKey || event.shiftKey) return null
        return literal === 'f' && (scope === 'page' || scope === 'reader' || scope === 'search')
          ? (scope === 'search' ? 'search-input' : 'search')
          : null
      }
      const key = ({ w: 'arrowup', a: 'arrowleft', s: 'arrowdown', d: 'arrowright' })[literal] ?? literal
      if (event.altKey) {
        if (scope !== 'reader' || event.shiftKey) return null
        return key === 'arrowleft' ? 'back' : key === 'arrowright' ? 'forward' : null
      }
      if (scope === 'search') {
        if (key === 'enter') return event.shiftKey ? 'previous-result' : 'next-result'
        if (event.shiftKey) return null
        if (key === 'arrowleft' || key === 'arrowup') return 'previous-result'
        if (key === 'arrowright' || key === 'arrowdown') return 'next-result'
        return literal === 'f' ? 'search-input' : null
      }
      if (literal === '+' || (literal === '=' && !event.shiftKey)) return scope === 'reader' ? 'zoom-in' : null
      if (literal === '-' && !event.shiftKey) return scope === 'reader' ? 'zoom-out' : null
      // The middle-dot key is the backquote key above Tab on the Chinese
      // keyboard. Match its physical code too so it works across layouts and
      // when Shift produces "~" instead of "·".
      if ((scope === 'page' || scope === 'reader') &&
          (event.code === 'Backquote' || literal === '·' || literal === '`' || literal === '~')) return 'immersive'
      if (event.shiftKey) return null
      // P belongs to the immersive reader only: the normal top-bar TOC button
      // already has O, while full screen hides that button. P opens the same
      // outline and closes it when the outline is the top dialog.
      if (immersive === true && literal === 'p' && (scope === 'page' || scope === 'reader')) return 'toc'
      if (scope === 'reader') return ({ arrowleft: 'previous-page', arrowright: 'next-page', arrowup: 'scroll-up', arrowdown: 'scroll-down', g: 'page-number' })[key] ?? null
      return ({ f: 'search', o: 'toc', q: 'ask', x: 'new-chat', c: 'explain', t: 'translate', e: 'highlight', r: 'note', z: 'clip' })[literal] ?? null
    }

    // Z only manages excerpts. E owns the highlight toggle (including removal).
    // Without a selection Z opens or closes the excerpt window.
    function clipShortcutIntent(selection) {
      if (selection === null || selection === undefined) return 'toggle'
      return 'save'
    }

    function bindReaderWheel(root, dispatch) {
      const onWheel = event => {
        if (event.defaultPrevented || !event.ctrlKey || event.altKey || event.metaKey || event.shiftKey || !event.cancelable || !Number.isFinite(event.deltaY) || event.deltaY === 0) return
        // Cancel browser zoom even at the reader's minimum/maximum zoom.
        event.preventDefault()
        dispatch(event.deltaY < 0 ? 'zoom-in' : 'zoom-out')
      }
      root.addEventListener('wheel', onWheel, { passive: false })
      return () => root.removeEventListener('wheel', onWheel)
    }

    function createReaderKeyScroll(root, environment = window) {
      const document = environment.document
      const held = new Map()
      let frame = null
      let previous = 0
      let velocity = 0
      const stop = () => {
        held.clear()
        if (frame !== null) environment.cancelAnimationFrame(frame)
        frame = null
        velocity = 0
        previous = 0
      }
      const eligible = () => {
        const owner = root.closest('.dsr-root')
        const active = document.activeElement
        return root.isConnected && root.getClientRects().length > 0 && !document.hidden && owner &&
          !owner.querySelector('[role="dialog"]') &&
          (active === owner || (active?.closest?.('.dsr-original') === root.closest('.dsr-original') && !isKeyboardInput(active)))
      }
      const tick = now => {
        frame = null
        if (!held.size || !eligible()) { stop(); return }
        // Time-based motion is independent of OS key-repeat delay and rate.
        // Bound a late frame so a stalled/background tab cannot jump a page.
        const dt = Math.min(32, Math.max(0, now - previous))
        previous = now
        const direction = [...held.values()].at(-1)
        velocity += (direction * 900 - velocity) * (1 - Math.exp(-dt / 55))
        root.scrollBy({ top: velocity * dt / 1000, behavior: 'instant' })
        frame = environment.requestAnimationFrame(tick)
      }
      const start = (key, direction, repeat = false) => {
        if (repeat || held.has(key) || !eligible()) return
        const oldDirection = [...held.values()].at(-1)
        held.set(key, direction)
        if (oldDirection && oldDirection !== direction) velocity = 0
        if (frame === null) {
          // A quick tap still moves even if keyup arrives before the first frame.
          root.scrollBy({ top: direction * 16, behavior: 'instant' })
          previous = environment.performance.now()
          frame = environment.requestAnimationFrame(tick)
        }
      }
      const release = event => {
        const direction = [...held.values()].at(-1)
        if (!held.delete(event.code || event.key)) return
        if (!held.size) stop()
        else if ([...held.values()].at(-1) !== direction) velocity = 0
      }
      const modifiers = event => { if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) stop() }
      const focus = () => { if (!eligible()) stop() }
      environment.addEventListener('keyup', release, true)
      environment.addEventListener('keydown', modifiers, true)
      environment.addEventListener('blur', stop)
      document.addEventListener('visibilitychange', stop)
      document.addEventListener('focusin', focus)
      document.addEventListener('pointerdown', stop, true)
      document.addEventListener('wheel', stop, { capture: true, passive: true })
      return { start, stop, destroy() {
        stop()
        environment.removeEventListener('keyup', release, true)
        environment.removeEventListener('keydown', modifiers, true)
        environment.removeEventListener('blur', stop)
        document.removeEventListener('visibilitychange', stop)
        document.removeEventListener('focusin', focus)
        document.removeEventListener('pointerdown', stop, true)
        document.removeEventListener('wheel', stop, true)
      } }
    }

    function isKeyboardInput(target) {
      return target instanceof Element && !!target.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"]')
    }

    function focusPdf(root) {
      const target = root?.querySelector('.dsr-pdf-scroll') ?? root?.querySelector('.dsr-html-frame')
      target?.focus({ preventScroll: true })
    }

    /** Keep keyboard focus inside an open dialog and close it on Escape. */
    function useModalFocus(open, onClose, containerRef, initialFocusRef) {
      const closeRef = useRef(onClose)
      closeRef.current = onClose
      useEffect(() => {
        if (!open) return undefined
        const previous = document.activeElement
        const dialog = containerRef.current
        const owner = dialog?.closest('.dsr-root')
        const focusTarget = () => {
          const target = initialFocusRef?.current ?? containerRef.current?.querySelector(FOCUSABLE) ?? containerRef.current
          try { target?.focus?.() } catch { /* the dialog may have closed */ }
        }
        const timer = window.setTimeout(focusTarget, 0)
        const onKeyDown = event => {
          if (event.defaultPrevented || event.isComposing || event.keyCode === 229) return
          const container = containerRef.current
          if (!container || !owner?.contains(event.target)) return
          // Only the top dialog owns Escape/Tab, even when a second modal opens.
          const dialogs = owner.querySelectorAll('[role="dialog"]')
          if (dialogs[dialogs.length - 1] !== container) return
          if (event.key === 'Escape') {
            event.preventDefault()
            if (event.repeat) return
            closeRef.current?.()
            return
          }
          if (event.key !== 'Tab') return
          const items = Array.from(container.querySelectorAll(FOCUSABLE)).filter(element => element.getClientRects().length > 0)
          if (items.length === 0) return
          const first = items[0]
          const last = items[items.length - 1]
          const outside = !container.contains(document.activeElement)
          if (event.shiftKey && (document.activeElement === first || outside)) {
            event.preventDefault()
            last.focus()
          } else if (!event.shiftKey && (document.activeElement === last || outside)) {
            event.preventDefault()
            first.focus()
          }
        }
        document.addEventListener('keydown', onKeyDown)
        return () => {
          window.clearTimeout(timer)
          document.removeEventListener('keydown', onKeyDown)
          // A closed layer returns to the PDF without moving its scroll offset.
          // When another dialog remains, restore focus inside that layer instead.
          const remaining = Array.from(owner?.querySelectorAll('[role="dialog"]') ?? []).filter(item => item !== dialog && item.isConnected)
          const top = remaining[remaining.length - 1]
          if (top) {
            try { (top.querySelector(FOCUSABLE) ?? top).focus({ preventScroll: true }) } catch {}
          } else if (owner?.querySelector('.dsr-pdf-scroll')) focusPdf(owner)
          else if (previous?.isConnected && typeof previous.focus === 'function') {
            try { previous.focus({ preventScroll: true }) } catch { /* focus target was removed */ }
          }
        }
      }, [open, containerRef, initialFocusRef])
    }

    /** Normalize a viewport rectangle into a 0..1 crop of one rendered page. */
    function cropForRect(pageElement, rect) {
      if (pageElement === null || pageElement === undefined) return undefined
      const pageRect = pageElement.getBoundingClientRect()
      if (!(pageRect.width > 0) || !(pageRect.height > 0)) return undefined
      const clamp = value => Math.min(1, Math.max(0, value))
      const x = clamp((rect.left - pageRect.left) / pageRect.width)
      const y = clamp((rect.top - pageRect.top) / pageRect.height)
      const right = clamp((rect.left + rect.width - pageRect.left) / pageRect.width)
      const bottom = clamp((rect.top + rect.height - pageRect.top) / pageRect.height)
      if (right - x < 0.002 || bottom - y < 0.002) return undefined
      return { x, y, width: right - x, height: bottom - y }
    }

    function rectsForRange(page, range) {
      return Array.from(range.getClientRects()).filter(rect=>rect.width>1&&rect.height>1).map(rect=>cropForRect(page,rect)).filter(Boolean)
    }

    /**
     * Ctrl/⌘ + drag over a rendered page reports the rectangle as a crop
     * candidate. A plain drag still selects text, so the same selection bar
     * can quote either text or an image region.
     */
    // Expand only boundaries inside a Latin word; punctuation, CJK and spaces
    // keep their native boundaries. Internal apostrophes and hyphens belong
    // to a word, including contractions and hyphenated technical terms.
    function englishWordBounds(text, start, end) {
      let left = start, right = end
      const words = /[\p{Script=Latin}\p{M}\d]+(?:['’\-‐‑][\p{Script=Latin}\p{M}\d]+)*/gu
      for (const match of text.matchAll(words)) {
        const from = match.index, to = from + match[0].length
        if (!/\p{Script=Latin}/u.test(match[0])) continue
        if (from < start && start < to) left = from
        if (from < end && end < to) right = to
        if (from > end) break
      }
      return { start: left, end: right }
    }

    function expandEnglishSelection(selection, root) {
      if (!selection || selection.isCollapsed || selection.rangeCount !== 1) return false
      const range = selection.getRangeAt(0)
      const elementFor = node => node?.nodeType === 1 ? node : node?.parentElement
      const firstLayer = elementFor(range.startContainer)?.closest('.dsr-pdf-textLayer')
      const lastLayer = elementFor(range.endContainer)?.closest('.dsr-pdf-textLayer')
      if (!firstLayer || !lastLayer || !root.contains(firstLayer) || !root.contains(lastLayer)) return false
      const boundary = (layer, container, offset, side) => {
        const entries = [], positions = new Map()
        let text = ''
        const visit = node => {
          const start = text.length
          if (node.nodeType === 3) {
            entries.push({ node, start, end: start + node.data.length })
            text += node.data
          } else if (node.nodeType === 1 && node.tagName === 'BR') text += '\n'
          else for (const child of node.childNodes) visit(child)
          positions.set(node, { start, end: text.length })
        }
        visit(layer)
        const position = positions.get(container)
        if (!position) return null
        const index = container.nodeType === 3 ? position.start + offset
          : offset < container.childNodes.length ? positions.get(container.childNodes[offset])?.start : position.end
        if (!Number.isInteger(index)) return null
        const bounds = englishWordBounds(text, index, index)
        const target = side === 'start' ? bounds.start : bounds.end
        if (target === index) return null
        const entry = side === 'start'
          ? entries.find(item => item.start <= target && target < item.end)
          : entries.find(item => item.start < target && target <= item.end)
        return entry ? { node: entry.node, offset: target - entry.start } : null
      }
      const start = boundary(firstLayer, range.startContainer, range.startOffset, 'start')
      const end = boundary(lastLayer, range.endContainer, range.endOffset, 'end')
      if (!start && !end) return false
      const backward = selection.anchorNode === range.endContainer && selection.anchorOffset === range.endOffset
      const expanded = range.cloneRange()
      if (start) expanded.setStart(start.node, start.offset)
      if (end) expanded.setEnd(end.node, end.offset)
      if (typeof selection.setBaseAndExtent === 'function') {
        selection.setBaseAndExtent(
          backward ? expanded.endContainer : expanded.startContainer,
          backward ? expanded.endOffset : expanded.startOffset,
          backward ? expanded.startContainer : expanded.endContainer,
          backward ? expanded.startOffset : expanded.endOffset)
      } else { selection.removeAllRanges(); selection.addRange(expanded) }
      return true
    }

    function bindEnglishWordSelection(root) {
      if (!root) return () => {}
      let dragging = null
      const down = event => {
        dragging = event.button === 0 && (!event.pointerType || event.pointerType === 'mouse')
          && !event.ctrlKey && !event.metaKey && root.contains(event.target)
          && event.target?.closest?.('.dsr-pdf-textLayer') ? event.pointerId : null
      }
      const snap = () => { if (dragging !== null) expandEnglishSelection(window.getSelection(), root) }
      const up = event => { if (event.pointerId === dragging) { snap(); dragging = null } }
      const cancel = () => { dragging = null }
      document.addEventListener('pointerdown', down, true)
      document.addEventListener('selectionchange', snap)
      document.addEventListener('pointerup', up, true)
      document.addEventListener('pointercancel', cancel, true)
      window.addEventListener('blur', cancel)
      return () => {
        document.removeEventListener('pointerdown', down, true)
        document.removeEventListener('selectionchange', snap)
        document.removeEventListener('pointerup', up, true)
        document.removeEventListener('pointercancel', cancel, true)
        window.removeEventListener('blur', cancel)
      }
    }

    function useRegionSelection(containerRef, enabled, onSelect) {
      const selectRef = useRef(onSelect)
      selectRef.current = onSelect
      useEffect(() => {
        const container = containerRef.current
        if (container === null || container === undefined || !enabled) return undefined
        let drag = null
        let box = null
        const boxElement = () => {
          const host = document.fullscreenElement ?? document.body
          if (box !== null && box.parentNode === host) return box
          if (box !== null) box.remove()
          box = document.createElement('div')
          box.className = 'dsr-region-box'
          // Fullscreen paints only the fullscreen element's subtree. A draft
          // appended to <body> is invisible while the reader is full screen,
          // which used to hide the rectangle until pointerup created the
          // ordinary selection overlay inside the reader.
          host.appendChild(box)
          return box
        }
        const removeBox = () => {
          if (box !== null) {
            box.remove()
            box = null
          }
        }
        const onPointerDown = event => {
          if (event.button !== 0) return
          // Plain drag keeps the browser's text selection; Ctrl/⌘ switches to
          // an image region quote.
          if (!event.ctrlKey && !event.metaKey) return
          const page = event.target instanceof Element ? event.target.closest('.dsr-pdf-page') : null
          if (page === null) return
          const pageNumber = Number(page.dataset.page)
          if (!Number.isInteger(pageNumber)) return
          event.preventDefault()
          container.focus({ preventScroll: true })
          try { window.getSelection()?.removeAllRanges() } catch { /* ignore */ }
          container.classList.add('dsr-selecting-region')
          drag = { page, pageNumber, startX: event.clientX, startY: event.clientY, moved: false }
          try { container.setPointerCapture(event.pointerId) } catch { /* ignore */ }
          const pageRect = page.getBoundingClientRect()
          const element = boxElement()
          element.style.left = `${Math.max(pageRect.left, event.clientX)}px`
          element.style.top = `${Math.max(pageRect.top, event.clientY)}px`
          element.style.width = '0px'
          element.style.height = '0px'
        }
        const onPointerMove = event => {
          if (drag === null) return
          const pageRect = drag.page.getBoundingClientRect()
          const x1 = Math.min(Math.max(drag.startX, pageRect.left), pageRect.right)
          const y1 = Math.min(Math.max(drag.startY, pageRect.top), pageRect.bottom)
          const x2 = Math.min(Math.max(event.clientX, pageRect.left), pageRect.right)
          const y2 = Math.min(Math.max(event.clientY, pageRect.top), pageRect.bottom)
          const width = Math.abs(x2 - x1)
          const height = Math.abs(y2 - y1)
          if (width > 4 || height > 4) drag.moved = true
          const element = boxElement()
          element.style.left = `${Math.min(x1, x2)}px`
          element.style.top = `${Math.min(y1, y2)}px`
          element.style.width = `${width}px`
          element.style.height = `${height}px`
        }
        const onPointerUp = event => {
          if (drag === null) return
          const current = drag
          drag = null
          removeBox()
          container.classList.remove('dsr-selecting-region')
          try { container.releasePointerCapture(event.pointerId) } catch { /* ignore */ }
          if (!current.moved) return
          const pageRect = current.page.getBoundingClientRect()
          const x1 = Math.min(Math.max(current.startX, pageRect.left), pageRect.right)
          const y1 = Math.min(Math.max(current.startY, pageRect.top), pageRect.bottom)
          const x2 = Math.min(Math.max(event.clientX, pageRect.left), pageRect.right)
          const y2 = Math.min(Math.max(event.clientY, pageRect.top), pageRect.bottom)
          const left = Math.min(x1, x2)
          const top = Math.min(y1, y2)
          const width = Math.abs(x2 - x1)
          const height = Math.abs(y2 - y1)
          if (width < 8 || height < 8) return
          const rect = { left, top, width, height, right: left + width, bottom: top + height }
          const crop = cropForRect(current.page, rect)
          if (crop === undefined) return
          selectRef.current?.({ pageNumber: current.pageNumber, rect, crop })
        }
        const onCancel = () => {
          drag = null
          removeBox()
          container.classList.remove('dsr-selecting-region')
        }
        container.addEventListener('pointerdown', onPointerDown)
        container.addEventListener('pointermove', onPointerMove)
        container.addEventListener('pointerup', onPointerUp)
        container.addEventListener('pointercancel', onCancel)
        return () => {
          removeBox()
          container.removeEventListener('pointerdown', onPointerDown)
          container.removeEventListener('pointermove', onPointerMove)
          container.removeEventListener('pointerup', onPointerUp)
          container.removeEventListener('pointercancel', onCancel)
        }
      }, [containerRef, enabled])
    }

    /** Search results and page marks share the same normalization and bounds. */
    function searchBlocks(doc, query, options = {}) {
      if (doc === null || !searchTextIndex(query, options).text) return []
      const results = [], pageOccurrences = new Map()
      const push = (text, blockId, page, kind) => {
        const found = searchTextMatches(text, query, '', options)
        for (const match of found.matches) {
          const start = Math.max(0, match.start - 36)
          const end = Math.min(text.length, match.end + 52)
          const pageOccurrence = kind === 'text' ? (pageOccurrences.get(page) || 0) : undefined
          if (kind === 'text') pageOccurrences.set(page, pageOccurrence + 1)
          results.push({
            blockId, page, label: doc.pages[page]?.label ?? '', kind,
            context: text, contextStart: match.start, pageOccurrence,
            query: String(query).trim(),
            options: { caseSensitive: !!options.caseSensitive, wholeWord: !!options.wholeWord },
            prefix: `${start > 0 ? '…' : ''}${text.slice(start, match.start)}`,
            match: text.slice(match.start, match.end),
            suffix: `${text.slice(match.end, end)}${end < text.length ? '…' : ''}`,
          })
          if (results.length >= SEARCH_RESULT_LIMIT) return
        }
      }
      for (const item of doc.toc ?? []) {
        push(item.title, item.blockId, item.page, 'toc')
        if (results.length >= SEARCH_RESULT_LIMIT) return results
      }
      for (const block of doc.blocks) {
        push(block.text, block.id, block.page, 'text')
        if (results.length >= SEARCH_RESULT_LIMIT) break
      }
      return results
    }

    // Preserve UTF-16 source offsets through NFKC expansion, line fragments,
    // discretionary hyphens and word-breaking hyphens at explicit line ends.
    function searchTextIndex(value, options = {}) {
      const source = String(value ?? '')
      const omitted = new Set()
      for (const match of source.matchAll(/[\p{L}\p{M}][-\u2010][ \t]*\r?\n\s*(?=\p{L})/gu)) {
        const hyphen = match.index + match[0].search(/[-\u2010]/u)
        for (let i = hyphen; i < match.index + match[0].length; i++) omitted.add(i)
      }
      let text = ''
      const starts = [], ends = []
      let offset = 0
      for (const segment of source.matchAll(/\P{M}\p{M}*|\p{M}+/gu)) {
        const character = segment[0]
        const end = offset + character.length
        let normalized = character.normalize('NFKC')
        if (!options.caseSensitive) normalized = normalized.toLowerCase()
        normalized = omitted.has(offset) ? '' : normalized.replace(/[\s\u00ad]/gu, '')
        for (let i = 0; i < normalized.length; i++) { text += normalized[i]; starts.push(offset); ends.push(end) }
        offset = end
      }
      return { text, starts, ends }
    }

    function searchTextMatches(source, query, context = '', options = {}, selection = {}) {
      source = String(source ?? '')
      const index = searchTextIndex(source, options)
      const needle = searchTextIndex(query, options).text
      if (!needle) return { matches: [], active: -1 }
      const surrounding = searchTextIndex(context, options)
      const selected = Number.isInteger(selection.contextStart)
        ? surrounding.starts.findIndex(start => start >= selection.contextStart) : -1
      const contextAt = selected >= 0 && surrounding.text.slice(selected, selected + needle.length) === needle
        ? selected : surrounding.text.indexOf(needle)
      const before = contextAt < 0 ? '' : surrounding.text.slice(Math.max(0, contextAt - 80), contextAt)
      const after = contextAt < 0 ? '' : surrounding.text.slice(contextAt + needle.length, contextAt + needle.length + 80)
      const word = value => /[\p{L}\p{N}\p{M}_]/u.test(value)
      const needleCharacters = Array.from(needle)
      const joined = gap => { const visible = gap.replace(/\u00ad/gu, ''); return visible === '' || /^[-\u2010][ \t]*\r?\n\s*$/u.test(visible) }
      const matches = []
      let active = -1, best = -1, at = 0
      while ((at = index.text.indexOf(needle, at)) >= 0 && matches.length < 2000) {
        const start = index.starts[at], end = index.ends[at + needle.length - 1]
        const left = Array.from(index.text.slice(Math.max(0, at - 2), at)).at(-1) || ''
        const right = Array.from(index.text.slice(at + needle.length, at + needle.length + 2))[0] || ''
        const leftContinues = at > 0 && joined(source.slice(index.ends[at - 1], start)) && word(left)
        const rightContinues = at + needle.length < index.text.length && joined(source.slice(end, index.starts[at + needle.length])) && word(right)
        const boundary = !options.wholeWord || ((!leftContinues || !word(needleCharacters[0])) && (!rightContinues || !word(needleCharacters.at(-1))))
        const duplicate = matches.length && matches.at(-1).start === start && matches.at(-1).end === end
        if (boundary && !duplicate) {
          let score = 0
          for (let i = 1; i <= before.length && at >= i && before[before.length-i] === index.text[at-i]; i++) score++
          for (let i = 0; i < after.length && after[i] === index.text[at+needle.length+i]; i++) score++
          if (score > best || (score === best && matches.length === selection.pageOccurrence)) { best = score; active = matches.length }
          // Compatibility expansion can produce several normalized hits in one glyph.
          matches.push({ start, end })
        }
        at += needle.length
      }
      return { matches, active }
    }

    function pageSearchGeometry(page, hit) {
      const layer = page.querySelector('.dsr-pdf-textLayer')
      if (!layer || layer.dataset.searchPage !== page.dataset.page) return null
      const walker = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT)
      const nodes = []
      let source = '', node
      while ((node = walker.nextNode())) {
        if (node.nodeType === 1) { if (node.tagName === 'BR') source += '\n'; continue }
        if (!node.textContent) continue
        nodes.push({ node, start: source.length, end: source.length + node.textContent.length })
        source += node.textContent
      }
      const found = searchTextMatches(source, hit.query, hit.context, hit.options, hit)
      const pageRect = page.getBoundingClientRect()
      const marks = []
      let target = null
      for (let index = 0; index < found.matches.length; index++) {
        const match = found.matches[index]
        const first = nodes.find(item => item.end > match.start)
        const last = nodes.find(item => item.end >= match.end)
        if (!first || !last) continue
        const range = document.createRange()
        range.setStart(first.node, match.start - first.start)
        range.setEnd(last.node, match.end - last.start)
        const rects = Array.from(range.getClientRects()).filter(rect => rect.width > 0 && rect.height > 0)
        for (const rect of rects) {
          const mark = { x: (rect.left-pageRect.left)/pageRect.width, y: (rect.top-pageRect.top)/pageRect.height, width: rect.width/pageRect.width, height: rect.height/pageRect.height, active: index === found.active }
          marks.push(mark)
          if (mark.active && !target) target = rect
        }
      }
      return { marks, target }
    }

    function useSearchMarks(scrollRef, hit, pendingPositionRef, onStatus, readyKey) {
      const located = useRef(null)
      useEffect(() => {
        const root = scrollRef.current
        if (!root) return
        if (!hit) { root.querySelectorAll('.dsr-search-marks').forEach(element => element.remove()); return }
        let frame = 0, stopped = false, userMoved = false
        let settleUntil = 0
        const interrupt = () => { userMoved = true }
        const clear = () => root.querySelectorAll('.dsr-search-marks').forEach(element => element.remove())
        const update = () => {
          frame = 0
          if (stopped) return
          clear()
          if (!hit) return
          const page = root.querySelector('.dsr-pdf-page[data-page="' + hit.pageNumber + '"]')
          if (!page) return
          resize.observe(page)
          const flow = root.querySelector('.dsr-pdf-flow,.dsr-pdf-stage')
          if (flow) resize.observe(flow)
          const geometry = pageSearchGeometry(page, hit)
          if (!geometry) return
          const overlay = document.createElement('div')
          overlay.className = 'dsr-search-marks'
          overlay.setAttribute('aria-hidden', 'true')
          const fragment = document.createDocumentFragment()
          for (const mark of geometry.marks) {
            const element = document.createElement('span')
            element.className = 'dsr-search-mark' + (mark.active ? ' is-active' : '')
            Object.assign(element.style, { left: mark.x*100+'%', top: mark.y*100+'%', width: mark.width*100+'%', height: mark.height*100+'%' })
            fragment.appendChild(element)
          }
          overlay.appendChild(fragment); page.appendChild(overlay)
          if (pendingPositionRef.current) return
          const alreadyLocated = located.current === hit.token
          if (alreadyLocated && (userMoved || performance.now() > settleUntil)) return
          if (!geometry.target) { if (!alreadyLocated) onStatus('searchPositionUnavailable'); located.current = hit.token; return }
          located.current = hit.token
          if (!alreadyLocated) settleUntil = performance.now() + 2500
          onStatus(hit.approximate ? 'searchPositionApproximate' : '')
          const rect = geometry.target, view = root.getBoundingClientRect()
          // Browsing search results keeps a compact dialog open. Put the hit
          // below it when it overlaps this reading column, without moving focus.
          const dialog = root.closest('.dsr-root')?.querySelector('.dsr-search')?.getBoundingClientRect()
          const covered = dialog && dialog.left < rect.right && dialog.right > rect.left && dialog.top < rect.bottom && dialog.bottom > rect.top
          if (alreadyLocated && !covered && rect.top >= view.top + 8 && rect.bottom <= view.bottom - 8 && rect.left >= view.left && rect.right <= view.right) return
          let top = view.top + Math.min(view.height * .35, 180)
          const nextLeft = Math.min(Math.max(0, root.scrollWidth - root.clientWidth), Math.max(0, root.scrollLeft + rect.left - view.left - 28))
          const predictedLeft = rect.left - (nextLeft - root.scrollLeft)
          if (dialog && dialog.left < predictedLeft + rect.width && dialog.right > predictedLeft && dialog.bottom > top) top = Math.min(view.bottom - Math.min(60,view.height/4), dialog.bottom + 24)
          root.scrollTo({ top: Math.max(0, root.scrollTop + rect.top - top), left: Math.max(0, root.scrollLeft + rect.left - view.left - 28), behavior: 'auto' })
        }
        const schedule = () => { if (!frame) frame = requestAnimationFrame(update) }
        const observer = new MutationObserver(records => {
          if (records.some(record => record.target.closest?.('.dsr-pdf-textLayer') || Array.from([...record.addedNodes, ...record.removedNodes]).some(node => node.nodeType === 1 && !node.matches('.dsr-search-marks,.dsr-search-mark') && (node.matches('.dsr-pdf-page,.dsr-pdf-textLayer') || node.querySelector('.dsr-pdf-page,.dsr-pdf-textLayer'))))) schedule()
        })
        observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-search-page'] })
        const resize = new ResizeObserver(schedule)
        resize.observe(root)
        const popup = root.closest('.dsr-root')?.querySelector('.dsr-search')
        if (popup) resize.observe(popup)
        root.addEventListener('dsr-position-restored', schedule)
        for (const name of ['wheel','pointerdown','touchstart','keydown']) root.addEventListener(name, interrupt, { passive: true })
        schedule()
        return () => { stopped = true; observer.disconnect(); resize.disconnect(); root.removeEventListener('dsr-position-restored', schedule); for (const name of ['wheel','pointerdown','touchstart','keydown']) root.removeEventListener(name, interrupt); if(frame)cancelAnimationFrame(frame); clear() }
      }, [scrollRef, hit, pendingPositionRef, onStatus, readyKey])
    }

    function readStore(key, fallback) {
      try {
        const raw = localStorage.getItem(STORE_PREFIX + key)
        if (raw === null) return fallback
        return JSON.parse(raw)
      } catch {
        return fallback
      }
    }

    function writeStore(key, value) {
      try {
        if (value === undefined || value === null) localStorage.removeItem(STORE_PREFIX + key)
        else localStorage.setItem(STORE_PREFIX + key, JSON.stringify(value))
      } catch {
        // Quota or private-mode failures must not break reading.
      }
    }

    function removeStore(key) {
      try { localStorage.removeItem(STORE_PREFIX + key) } catch { /* ignore */ }
    }

    const CARD_MARGIN = 8
    const CARD_DEFAULT_RIGHT_GAP = 22
    const CARD_MIN_WIDTH = 240
    const CARD_MIN_HEIGHT = 140

    /** Keep a floating card inside the viewport and above its minimum size. */
    function clampCardRect(value, minWidth = CARD_MIN_WIDTH, minHeight = CARD_MIN_HEIGHT) {
      const viewportWidth = typeof window === 'undefined' ? 1280 : window.innerWidth
      const viewportHeight = typeof window === 'undefined' ? 800 : window.innerHeight
      const width = Math.min(Math.max(Number(value?.width) || 360, minWidth), Math.max(minWidth, viewportWidth - CARD_MARGIN * 2))
      const height = Math.min(Math.max(Number(value?.height) || 360, minHeight), Math.max(minHeight, viewportHeight - CARD_MARGIN * 2))
      return {
        x: Math.min(Math.max(Number(value?.x) || CARD_MARGIN, CARD_MARGIN), Math.max(CARD_MARGIN, viewportWidth - width - CARD_MARGIN)),
        y: Math.min(Math.max(Number(value?.y) || CARD_MARGIN, CARD_MARGIN), Math.max(CARD_MARGIN, viewportHeight - height - CARD_MARGIN)),
        width,
        height,
      }
    }

    function defaultCardRect(width, height) {
      const viewportWidth = typeof window === 'undefined' ? 1280 : window.innerWidth
      return clampCardRect({ x: viewportWidth - width - CARD_DEFAULT_RIGHT_GAP, y: 62, width, height })
    }

    /**
     * Fixed-position card with a draggable header and edge/corner resizing.
     * Each card remembers its geometry in localStorage; the caller owns its
     * markup and visual class. Cards without a stored geometry can place
     * themselves lazily once opened (useful for anchors measured after mount).
     */
    function useFloatingCard(key, { open = true, initial, minWidth = CARD_MIN_WIDTH, minHeight = CARD_MIN_HEIGHT, onUserChange } = {}) {
      const [rect, setRectState] = useState(() => {
        const stored = readStore(`card.${key}`, null)
        const valid = stored !== null && typeof stored === 'object' &&
          ['x', 'y', 'width', 'height'].every(field => Number.isFinite(stored[field]))
        if (valid) return clampCardRect(stored, minWidth, minHeight)
        if (typeof initial !== 'function') return initial === undefined ? null : clampCardRect(initial, minWidth, minHeight)
        return null
      })
      const rectRef = useRef(rect)
      rectRef.current = rect
      const draggingRef = useRef(false)
      const onUserChangeRef = useRef(onUserChange)
      onUserChangeRef.current = onUserChange
      useEffect(() => {
        if (!open || rectRef.current !== null) return
        const next = typeof initial === 'function' ? initial() : initial
        if (next) setRectState(clampCardRect(next, minWidth, minHeight))
      }, [open])
      useEffect(() => {
        const onResize = () => {
          if (rectRef.current === null) return
          const next = clampCardRect(rectRef.current, minWidth, minHeight)
          const previous = rectRef.current
          if (next.x === previous.x && next.y === previous.y && next.width === previous.width && next.height === previous.height) return
          setRectState(next)
          writeStore(`card.${key}`, next)
        }
        window.addEventListener('resize', onResize)
        return () => window.removeEventListener('resize', onResize)
      }, [key, minWidth, minHeight])
      const begin = mode => event => {
        if (event.button !== 0 || rectRef.current === null) return
        if (mode === 'move' && event.target instanceof Element && event.target.closest('button,input,select,textarea,a,[data-no-drag]')) return
        event.preventDefault()
        draggingRef.current = true
        const startX = event.clientX
        const startY = event.clientY
        const start = { ...rectRef.current }
        let moved = false
        const move = current => {
          const next = { ...start }
          if (mode === 'move') {
            next.x = start.x + current.clientX - startX
            next.y = start.y + current.clientY - startY
          } else {
            if (mode.includes('e')) next.width = start.width + current.clientX - startX
            if (mode.includes('s')) next.height = start.height + current.clientY - startY
          }
          const clamped = clampCardRect(next, minWidth, minHeight)
          if (clamped.x !== start.x || clamped.y !== start.y || clamped.width !== start.width || clamped.height !== start.height) moved = true
          rectRef.current = clamped
          setRectState(clamped)
        }
        const finish = () => {
          window.removeEventListener('pointermove', move)
          window.removeEventListener('pointerup', finish)
          window.removeEventListener('pointercancel', finish)
          draggingRef.current = false
          if (rectRef.current !== null) {
            writeStore(`card.${key}`, rectRef.current)
            onUserChangeRef.current?.(rectRef.current, mode, moved)
          }
        }
        window.addEventListener('pointermove', move)
        window.addEventListener('pointerup', finish)
        window.addEventListener('pointercancel', finish)
      }
      const updateRect = useCallback(value => {
        const current = rectRef.current
        if (current === null) return false
        const patch = typeof value === 'function' ? value(current) : value
        const next = clampCardRect({ ...current, ...patch }, minWidth, minHeight)
        if (next.x === current.x && next.y === current.y && next.width === current.width && next.height === current.height) return false
        rectRef.current = next
        setRectState(next)
        writeStore(`card.${key}`, next)
        return true
      }, [key, minWidth, minHeight])
      return {
        rect,
        style: rect === null ? { visibility: 'hidden' } : {
          position: 'fixed', left: rect.x, top: rect.y, width: rect.width, height: rect.height,
          right: 'auto', bottom: 'auto',
        },
        moveProps: { onPointerDown: begin('move') },
        resizeProps: mode => ({ onPointerDown: begin(mode), 'data-no-drag': true }),
        updateRect,
        draggingRef,
      }
    }

    function CardGrip() {
      return h('span', { className: 'dsr-card-grip', 'aria-hidden': true })
    }

    function CardResizeHandles({ card }) {
      return h(React.Fragment, null,
        h('span', { className: 'dsr-card-resize is-e', ...card.resizeProps('e'), 'aria-hidden': true }),
        h('span', { className: 'dsr-card-resize is-s', ...card.resizeProps('s'), 'aria-hidden': true }),
        h('span', { className: 'dsr-card-resize is-se', ...card.resizeProps('se'), 'aria-hidden': true }))
    }

    // Positions use source paths, not Host ids (which also include file versions).
    // Keep Windows aliases together while preserving case on POSIX filesystems.
    function readingPath(path) {
      if (typeof path !== 'string' || !path || path.includes('\u0000')) return ''
      let value = path.replace(/\\/g, '/')
      value = value.replace(/^\/\/\?\/UNC\//i, '//').replace(/^\/\/\?\//, '')
      const windows = /^[a-z]:\//i.test(value) || value.startsWith('//')
      const prefix = value.startsWith('//') ? '//' : value.startsWith('/') ? '/' : ''
      const parts = []
      for (const part of value.slice(prefix.length).split('/')) {
        if (!part || part === '.') continue
        if (part === '..' && parts.length > (windows ? 1 : 0)) parts.pop()
        else if (part !== '..') parts.push(part)
      }
      value = prefix + parts.join('/')
      return windows ? value.toLowerCase() : value
    }

    function readingPosition(value, pageCount = Number.MAX_SAFE_INTEGER) {
      if (!value || typeof value !== 'object' || value.version !== 1 || !Number.isSafeInteger(value.pageNumber) || value.pageNumber < 1) return null
      if (!Number.isFinite(pageCount) || pageCount < 1) return null
      const fraction = number => typeof number === 'number' && Number.isFinite(number) ? Math.min(1, Math.max(0, number)) : 0
      return { version: 1, pageNumber: Math.min(value.pageNumber, Math.floor(pageCount)), x: fraction(value.x), y: fraction(value.y) }
    }

    function loadReadingPosition(path) {
      const key = readingPath(path)
      const entries = readStore('readingPositions', [])
      if (!key || !Array.isArray(entries)) return null
      return readingPosition(entries.find(entry => entry && entry.path === key))
    }

    function saveReadingPosition(path, position) {
      const key = readingPath(path), valid = readingPosition(position)
      if (!key || !valid) return
      const entries = readStore('readingPositions', [])
      const previous = Array.isArray(entries) ? entries.filter(entry => entry && typeof entry.path === 'string' && entry.path !== key && readingPosition(entry)) : []
      writeStore('readingPositions', [{ ...valid, path: key, updatedAt: Date.now() }, ...previous].slice(0, 100))
    }

    const readingWriterId = globalThis.crypto?.randomUUID?.() ?? ('reader-' + Date.now().toString(36) + Math.random().toString(36).slice(2))
    let readingRevision = 0
    const readingPendingWrites = new Map()
    function persistReadingPosition(docId, path, position, onWarning) {
      const valid = readingPosition(position)
      if (!valid) return
      saveReadingPosition(path, valid)
      const revision = ++readingRevision
      // Keepalive dispatch is immediate, including pagehide. The Host ignores
      // late lower revisions from this writer, so an older request cannot win.
      const key = readingPath(path)
      const pending = { position: valid, promise: null }
      const request = fetch(APP_BASE + '/reading-position', {
        method: 'POST', headers: { 'content-type': 'application/json', 'x-dsh-study': '1' }, keepalive: true,
        body: JSON.stringify({ docId, position: { pageNumber: valid.pageNumber, x: valid.x, y: valid.y }, writerId: readingWriterId, revision }),
      }).then(async response => {
        const body = await response.json()
        if (!response.ok || body.ok !== true) throw new Error('position-storage-unavailable')
        if (readingPendingWrites.get(key) === pending) {
          readingPendingWrites.delete(key)
          onWarning?.(false)
        }
        return true
      }).catch(() => { if (readingPendingWrites.get(key) === pending) onWarning?.(true); return false })
      pending.promise = request
      readingPendingWrites.set(key, pending)
      // Failed writes retain their same-window snapshot for reopening. This is
      // bounded separately from the browser backup and never sent as Host truth.
      if (readingPendingWrites.size > 100) readingPendingWrites.delete(readingPendingWrites.keys().next().value)
    }

    async function fetchReadingPosition(doc) {
      const key = readingPath(doc.path)
      for (let attempt = 0; attempt < 3; attempt++) {
        const pending = readingPendingWrites.get(key)
        if (!pending) break
        let timer
        const saved = await Promise.race([pending.promise, new Promise(resolve => { timer = setTimeout(() => resolve(false), 2000) })])
        clearTimeout(timer)
        if (!saved) { doc.readerPositionWarning = true; return readingPosition(readingPendingWrites.get(key)?.position ?? pending.position) }
      }
      const pending = readingPendingWrites.get(key)
      if (pending) return readingPosition(pending.position)
      try {
        const body = await apiGet('/reading-position?id=' + encodeURIComponent(doc.id))
        if (body.ok !== true) throw new Error('position-storage-unavailable')
        if (body.position) {
          const position = readingPosition({ ...body.position, version: 1 })
          if (!position) throw new Error('invalid-reading-position')
          return position
        }
      } catch { doc.readerPositionWarning = true }
      return loadReadingPosition(doc.path)
    }

    function captureReadingPosition(root, pageNumber) {
      const page = root?.querySelector('.dsr-pdf-page[data-page="' + pageNumber + '"]')
      if (!root || !page) return null
      const rect = page.getBoundingClientRect(), view = root.getBoundingClientRect()
      if (!(rect.width > 0 && rect.height > 0)) return null
      return readingPosition({ version: 1, pageNumber, x: (view.left + 16 - rect.left) / rect.width, y: (view.top + 16 - rect.top) / rect.height })
    }

    // Cache coordinates immediately, debounce only storage. A teardown can happen
    // after React has detached refs, so flushing must not need a live DOM node.
    function readingPositionWriter(save, delay = 180) {
      let latest = null, timer = 0
      const flush = () => {
        if (timer) clearTimeout(timer)
        timer = 0
        if (latest) { save(latest); latest = null }
      }
      return {
        record(position) {
          const valid = readingPosition(position)
          if (!valid) return
          latest = valid
          if (timer) clearTimeout(timer)
          timer = setTimeout(flush, delay)
        },
        flush,
      }
    }

    // Wait for actual text/canvas geometry, then correct delayed neighbouring
    // page layout in continuous mode. Wheel/touch/key input ends correction so
    // restoring a file never fights the reader's own navigation.
    function restoreReadingPosition(root, position, expectedWidth, onDone) {
      let stopped = false, applied = false, frame = 0, settleTimer = 0, cutoffTimer = 0
      const cleanup = () => {
        stopped = true
        if (frame) cancelAnimationFrame(frame)
        clearTimeout(settleTimer)
        clearTimeout(cutoffTimer)
        resize?.disconnect(); mutation?.disconnect()
        for (const name of ['wheel', 'pointerdown', 'touchstart', 'keydown']) root.removeEventListener(name, interrupt)
      }
      const finish = () => { if (stopped) return; cleanup(); onDone(applied) }
      const interrupt = () => finish()
      const apply = () => {
        frame = 0
        if (stopped) return
        const page = root.querySelector('.dsr-pdf-page[data-page="' + position.pageNumber + '"]')
        const layer = page?.querySelector('.dsr-pdf-textLayer[data-search-page="' + position.pageNumber + '"]')
        if (!page || !layer) return
        const rect = page.getBoundingClientRect(), view = root.getBoundingClientRect()
        if (!(rect.width > 0 && rect.height > 0) || Math.abs(rect.width - expectedWidth) > 2) return
        const top = Math.max(0, root.scrollTop + rect.top - view.top - 16 + position.y * rect.height)
        const left = Math.max(0, root.scrollLeft + rect.left - view.left - 16 + position.x * rect.width)
        root.scrollTo({ top, left, behavior: 'auto' })
        if (!applied) cutoffTimer = setTimeout(finish, 4000)
        applied = true
        clearTimeout(settleTimer)
        settleTimer = setTimeout(finish, 1000)
      }
      const schedule = () => {
        if (stopped) return
        clearTimeout(settleTimer)
        if (!frame) frame = requestAnimationFrame(apply)
      }
      const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule)
      const mutation = typeof MutationObserver === 'undefined' ? null : new MutationObserver(schedule)
      resize?.observe(root)
      // Observe the flow itself: preceding page height changes move the target
      // without changing its own size or firing a resize on the scroll root.
      const stage = root.querySelector('.dsr-pdf-flow, .dsr-pdf-stage')
      if (stage) resize?.observe(stage)
      mutation?.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'data-search-page'] })
      for (const name of ['wheel', 'pointerdown', 'touchstart', 'keydown']) root.addEventListener(name, interrupt, { passive: true })
      schedule()
      return cleanup
    }

    function formatBytes(bytes) {
      const value = Number(bytes)
      if (!Number.isFinite(value) || value <= 0) return ''
      if (value < 1024) return `${value} B`
      if (value < 1024 * 1024) return `${(value / 1024).toFixed(0)} KB`
      return `${(value / 1024 / 1024).toFixed(1)} MB`
    }

    function fileBadge(extension) {
      if (extension === 'pdf') return { label: 'PDF', cls: 'pdf' }
      if (extension === 'doc' || extension === 'docx') return { label: 'W', cls: 'word' }
      if (extension === 'ppt' || extension === 'pptx') return { label: 'P', cls: 'ppt' }
      if (extension === 'html' || extension === 'htm') return { label: 'HTML', cls: 'html' }
      if (extension === 'md' || extension === 'markdown') return { label: 'MD', cls: 'md' }
      return { label: 'TXT', cls: '' }
    }

    function pathName(path) {
      const normalized = String(path).replace(/[\\/]+$/, '')
      const parts = normalized.split(/[\\/]/)
      return parts[parts.length - 1] || normalized
    }

    function joinPath(base, name) {
      if (!base) return name
      const separator = base.includes('\\') && !base.includes('/') ? '\\' : '/'
      return base.endsWith(separator) ? `${base}${name}` : `${base}${separator}${name}`
    }

    function extensionOf(path) {
      const name = pathName(path)
      const at = name.lastIndexOf('.')
      return at === -1 ? '' : name.slice(at + 1).toLowerCase()
    }

    const HTML_DOC_EXTENSIONS = new Set(['html', 'htm'])
    const SUPPORTED_DOC_EXTENSIONS = new Set(['pdf', 'docx', 'pptx', 'doc', 'ppt', ...HTML_DOC_EXTENSIONS])
    const MAX_REFERENCE_DOCS = 4

    function supportedDocument(path) {
      return SUPPORTED_DOC_EXTENSIONS.has(extensionOf(path))
    }

    /** A selection in the opaque iframe loses its DOM Range; recover a text block if the source anchor was absent. */
    function blockForHtmlSelection(doc, selectedText) {
      const needle = String(selectedText ?? '').replace(/\s+/g, ' ').trim()
      if (doc === null || doc === undefined || needle === '' || !Array.isArray(doc.blocks)) return null
      let best = null
      let bestLength = Infinity
      for (const block of doc.blocks) {
        if (block === null || typeof block !== 'object' || typeof block.text !== 'string') continue
        const haystack = block.text.replace(/\s+/g, ' ').trim()
        if (haystack === needle || haystack.includes(needle)) {
          if (haystack.length < bestLength) {
            best = block
            bestLength = haystack.length
          }
        }
      }
      return Number.isInteger(best?.id) ? best.id : null
    }

    /**
     * The iframe is untrusted input. Accept only an ordered pair of anchored
     * text offsets that point at blocks from the current document; discard any
     * other fields from its postMessage payload before it reaches Host storage.
     */
    function normalizeHtmlAnchor(raw, doc = null) {
      if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return null
      const validPoint = point => point !== null && typeof point === 'object' &&
        Number.isSafeInteger(point.blockId) && point.blockId >= 0 &&
        Number.isSafeInteger(point.offset) && point.offset >= 0
      if (!validPoint(raw.start) || !validPoint(raw.end)) return null
      if (raw.end.blockId < raw.start.blockId ||
          (raw.end.blockId === raw.start.blockId && raw.end.offset <= raw.start.offset)) return null
      if (Array.isArray(doc?.blocks)) {
        if (!doc.blocks.some(block => block?.id === raw.start.blockId) ||
            !doc.blocks.some(block => block?.id === raw.end.blockId)) return null
      }
      return {
        start: { blockId: raw.start.blockId, offset: raw.start.offset },
        end: { blockId: raw.end.blockId, offset: raw.end.offset },
      }
    }

    /**
     * An HTML region is normalized to the whole scrollable document, never to
     * screen pixels. The iframe bridge uses the same shape; both sides reject
     * malformed or out-of-bounds rectangles before one is painted or saved.
     */
    function normalizeHtmlRegion(raw) {
      if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return null
      const x = Number(raw.x), y = Number(raw.y), width = Number(raw.width), height = Number(raw.height)
      if (![x, y, width, height].every(Number.isFinite)) return null
      if (x < 0 || y < 0 || width <= 0 || height <= 0 || x + width > 1 + 1e-6 || y + height > 1 + 1e-6) return null
      const round = value => Math.round(Math.min(1, Math.max(0, value)) * 1e6) / 1e6
      const floor = value => Math.floor(Math.min(1, Math.max(0, value)) * 1e6) / 1e6
      let nx = round(x), ny = round(y), nw = round(width), nh = round(height)
      if (nx + nw > 1) nw = floor(1 - nx)
      if (ny + nh > 1) nh = floor(1 - ny)
      const region = { x: nx, y: ny, width: nw, height: nh }
      return region.width > 0 && region.height > 0 && region.x + region.width <= 1 && region.y + region.height <= 1
        ? region
        : null
    }

    /** Accept only a bounded raster produced by the sandboxed HTML bridge. */
    function normalizeHtmlImage(raw) {
      if (typeof raw !== 'string' || raw.length < 32 || raw.length > 2_000_000) return null
      if (!/^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(raw)) return null
      return raw
    }

    function htmlImageSize(raw) {
      const value = Number(raw)
      return Number.isSafeInteger(value) && value > 0 && value <= 4096 ? value : null
    }

    function sameHtmlAnchor(left, right) {
      return Boolean(left && right &&
        left.start?.blockId === right.start?.blockId && left.start?.offset === right.start?.offset &&
        left.end?.blockId === right.end?.blockId && left.end?.offset === right.end?.offset)
    }

    function htmlAnchorContains(outer, inner) {
      if (!outer || !inner) return false
      const atOrAfter = (left, right) => left.blockId > right.blockId ||
        (left.blockId === right.blockId && left.offset >= right.offset)
      const atOrBefore = (left, right) => left.blockId < right.blockId ||
        (left.blockId === right.blockId && left.offset <= right.offset)
      return atOrAfter(inner.start, outer.start) && atOrBefore(inner.end, outer.end)
    }

    function htmlRegionOverlap(left, right) {
      const one = normalizeHtmlRegion(left)
      const two = normalizeHtmlRegion(right)
      if (one === null || two === null) return 0
      const width = Math.max(0, Math.min(one.x + one.width, two.x + two.width) - Math.max(one.x, two.x))
      const height = Math.max(0, Math.min(one.y + one.height, two.y + two.height) - Math.max(one.y, two.y))
      const intersection = width * height
      const union = one.width * one.height + two.width * two.height - intersection
      return union > 0 ? intersection / union : 0
    }

    function htmlRegionCovers(outer, inner) {
      const one = normalizeHtmlRegion(outer)
      const two = normalizeHtmlRegion(inner)
      if (one === null || two === null) return 0
      const width = Math.max(0, Math.min(one.x + one.width, two.x + two.width) - Math.max(one.x, two.x))
      const height = Math.max(0, Math.min(one.y + one.height, two.y + two.height) - Math.max(one.y, two.y))
      const area = two.width * two.height
      return area > 0 ? width * height / area : 0
    }

    /** Existing highlights that the current selection would switch off. */
    function matchingHighlights(annotations, selection) {
      if (!Array.isArray(annotations) || selection === null || selection === undefined) return []
      const highlights = annotations.filter(item => item?.type === 'highlight')
      if (selection.htmlRegion) {
        const selected = normalizeHtmlRegion(selection.htmlRegion)
        if (selected === null) return []
        return highlights.filter(item => item.htmlRegion &&
          (htmlRegionOverlap(selected, item.htmlRegion) >= 0.85 || htmlRegionCovers(item.htmlRegion, selected) >= 0.85))
      }
      if (selection.source === 'html' && selection.htmlAnchor) {
        return highlights.filter(item => item.htmlAnchor && htmlAnchorContains(item.htmlAnchor, selection.htmlAnchor))
      }
      if (selection.source === 'region' && selection.crop && Number.isInteger(selection.pdfPage)) {
        return highlights.filter(item => !item.htmlAnchor && !item.htmlRegion && item.pdfPage === selection.pdfPage &&
          item.crop && (htmlRegionOverlap(item.crop, selection.crop) >= 0.85 || htmlRegionCovers(item.crop, selection.crop) >= 0.85))
      }
      return []
    }

    /** A freshly typed "@" (or full-width ＠) opens the picker at a word boundary. */
    function mentionAfterTyping(value, caret, previous) {
      const marker = value[caret - 1]
      if (marker !== '@' && marker !== '＠') return null
      if (value.slice(0, caret - 1) + value.slice(caret) !== previous) return null
      const before = value[caret - 2]
      if (before !== undefined && /[A-Za-z0-9_@＠]/.test(before)) return null
      return { start: caret - 1, query: '' }
    }

    /** Keep the picker in step with what was typed after "@" until it no longer applies. */
    function mentionForCaret(value, caret, current) {
      if (current === null || caret <= current.start) return null
      const marker = value[current.start]
      if (marker !== '@' && marker !== '＠') return null
      const query = value.slice(current.start + 1, caret)
      if (query.length > 300 || /[\n\r]/.test(query)) return null
      const pathLike = /[\\/]/.test(query) || /^[a-zA-Z]:/.test(query) || query.startsWith('~')
      if (!pathLike && /\s/.test(query)) return null
      return { ...current, query }
    }

    /** This browser's own reading history; the Host library is authoritative when available. */
    function localRecentDocuments(recent, positions) {
      const rows = []
      const push = (path, name, extension, updatedAt) => {
        if (typeof path !== 'string' || path === '' || !supportedDocument(path)) return
        rows.push({ path, name: name || pathName(path), title: name || pathName(path), extension: extension || extensionOf(path), updatedAt: Number(updatedAt) || 0 })
      }
      for (const entry of Array.isArray(recent) ? recent : []) {
        if (entry !== null && typeof entry === 'object') push(entry.path, entry.name, entry.extension, entry.time)
      }
      for (const entry of Array.isArray(positions) ? positions : []) {
        if (entry !== null && typeof entry === 'object') push(entry.path, '', '', entry.updatedAt)
      }
      return rows
    }

    function mergeRecentDocuments(hostEntries, localEntries, query) {
      const map = new Map()
      const add = entry => {
        if (entry === null || typeof entry !== 'object' || typeof entry.path !== 'string') return
        const key = readingPath(entry.path)
        if (key === '') return
        const raw = typeof entry.updatedAt === 'number' ? entry.updatedAt : Date.parse(entry.updatedAt)
        const row = { path: entry.path, name: entry.name || pathName(entry.path), title: entry.title || entry.name || pathName(entry.path),
          extension: entry.extension || extensionOf(entry.path), updatedAt: Number.isFinite(raw) ? raw : 0, missing: entry.missing === true }
        const known = map.get(key)
        if (known === undefined) map.set(key, row)
        else {
          known.updatedAt = Math.max(known.updatedAt, row.updatedAt)
          known.title = known.title || row.title
          known.missing = known.missing && row.missing
        }
      }
      for (const entry of Array.isArray(hostEntries) ? hostEntries : []) add(entry)
      for (const entry of Array.isArray(localEntries) ? localEntries : []) add(entry)
      const needle = String(query ?? '').trim().toLowerCase()
      return [...map.values()]
        .filter(row => needle === '' || `${row.name}\n${row.title}\n${row.path}`.toLowerCase().includes(needle))
        .sort((a, b) => b.updatedAt - a.updatedAt || a.name.localeCompare(b.name))
        .slice(0, 40)
    }

    function highlightMention(name, query) {
      const value = String(name ?? '')
      const needle = String(query ?? '').trim()
      if (needle === '') return value
      const at = value.toLowerCase().indexOf(needle.toLowerCase())
      if (at < 0) return value
      return [value.slice(0, at), h('span', { key: 'mention-mark', className: 'dsr-mention-mark' }, value.slice(at, at + needle.length)), value.slice(at + needle.length)]
    }

    function mentionEntryLabel(entry, t) {
      if (entry.missing === true) return t('mentionMissing')
      if (entry.kind === 'folder') return t('mentionFolder')
      return entry.extension ? `${String(entry.extension).toUpperCase()} · ${entry.path}` : entry.path
    }

    async function apiGet(path, options = {}) {
      const response = await fetch(`${APP_BASE}${path}`, {
        method: 'GET',
        signal: options.signal,
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { accept: 'application/json' },
      })
      const body = await response.json().catch(() => undefined)
      if (!response.ok || body === undefined || body.ok === false) {
        const message = body?.error?.message ?? `HTTP ${response.status}`
        const error = new Error(message)
        if (typeof body?.error?.code === 'string') error.code = body.error.code
        throw error
      }
      return body
    }

    async function apiPost(path, payload, options = {}) {
      const response = await fetch(`${APP_BASE}${path}`, {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: {
          'content-type': 'application/json',
          'x-dsh-study': '1',
          accept: 'application/json, application/x-ndjson',
        },
        body: JSON.stringify(payload),
        signal: options.signal,
      })
      if (!response.ok) {
        const body = await response.json().catch(() => undefined)
        throw new Error(body?.error?.message ?? `HTTP ${response.status}`)
      }
      return response
    }

    function settledMessages(messages) {
      return (Array.isArray(messages) ? messages : []).filter(message => message && ['user', 'assistant'].includes(message.role))
        .map(message => message.pending ? { ...message, pending: false, aborted: true } : message)
    }
    /** Aggregate stored per-answer usage; a tool round's usage is already folded into its answer. */
    function usageTotals(messages) {
      const totals = { answers: 0, inputTokens: 0, outputTokens: 0, reasoningTokens: 0,
        cacheReadTokens: 0, cacheWriteTokens: 0, totalTokens: 0, latest: null }
      for (const message of Array.isArray(messages) ? messages : []) {
        if (message === null || typeof message !== 'object' || message.role !== 'assistant'
          || message.usage === null || typeof message.usage !== 'object') continue
        const usage = message.usage
        const count = key => Number.isFinite(Number(usage[key])) ? Math.max(0, Number(usage[key])) : 0
        const input = count('inputTokens'), output = count('outputTokens'), reasoning = count('reasoningTokens')
        const total = Number.isFinite(Number(usage.totalTokens)) ? Math.max(0, Number(usage.totalTokens)) : input + output
        totals.answers += 1
        totals.inputTokens += input
        totals.outputTokens += output
        totals.reasoningTokens += reasoning
        totals.cacheReadTokens += count('cacheReadTokens')
        totals.cacheWriteTokens += count('cacheWriteTokens')
        totals.totalTokens += total
        totals.latest = { input, output, reasoning, total }
      }
      return totals
    }
    function formatTokens(value) {
      const number = Number(value)
      if (!Number.isFinite(number) || number <= 0) return '0'
      if (number < 1000) return localNumber(Math.round(number))
      if (number < 1_000_000) return `${(number / 1000).toFixed(number < 10_000 ? 1 : 0)}k`
      return `${(number / 1_000_000).toFixed(2)}M`
    }
    function formatWallet(wallet) {
      const value = Number(wallet?.balance)
      const amount = Number.isFinite(value) ? localNumber(Number(value.toFixed(value >= 0.01 ? 2 : 4))) : '0'
      return `${wallet?.currency === 'USD' ? '$' : '¥'}${amount}`
    }
    function conversationTitle(messages, fallback) {
      return messages.find(message => message.role === 'user')?.text?.replace(/\s+/g, ' ').trim().slice(0, 60) || fallback
    }
    function conversationTitleBasis(messages) {
      if (!Array.isArray(messages) || messages.some(message => message.pending)) return ''
      const answer = [...messages].reverse().find(message => message.role === 'assistant' && !message.error && !message.aborted && message.text?.trim())
      return answer?.id || ''
    }
    function conversationTitleMessages(messages) {
      const settled = messages.filter(message => ['user', 'assistant'].includes(message.role) && !message.pending && !message.error && !message.aborted)
      const selected = settled.length > 8 ? [...settled.slice(0, 2), ...settled.slice(-6)] : settled
      return selected.map(message => ({ role: message.role, text: String(message.text || '').slice(0, 2500), quote: String(message.quote || '').slice(0, 1500) }))
    }
    function savedConversationTitle(conversation, messages, fallback) {
      return conversation.titleSource === 'model' || conversation.parentId ? conversation.title : conversationTitle(messages, fallback)
    }
    function newConversation(t, values = {}) {
      return { id: uid(), title: t('unnamedConversation'), messages: [], draft: '', quote: null,
        modelSelection: null, mode: 'learn', createdAt: Date.now(), updatedAt: Date.now(), ...values }
    }
    function forkConversation(source, messageId, t) {
      const index = source.messages.findIndex(message => message.id === messageId)
      if (index < 0) return null
      return newConversation(t, { ...source, id: uid(), title: source.title + ' · ' + t('branchConversation'),
        messages: settledMessages(source.messages.slice(0, index + 1)).map(message => ({ ...message, id: uid() })),
        draft: '', quote: null, parentId: source.id, forkMessageId: messageId, createdAt: Date.now(), updatedAt: Date.now() })
    }
    function conversationBackup(library) {
      return { conversations: library.conversations, activeId: library.activeId,
        pendingIds: [...(library.pendingIds || [])], deletedIds: [...(library.deletedIds || [])] }
    }
    function restoreConversationBackup(saved, cached) {
      const items = new Map((saved.conversations || []).map(item => [item.id, { ...item, messages: settledMessages(item.messages) }]))
      const recovered = []
      for (const item of cached?.conversations || []) {
        const previous = items.get(item.id)
        if ((cached.pendingIds || []).includes(item.id) && (!previous || Number(item.updatedAt) >= Number(previous.updatedAt))) {
          const next = { ...item, messages: settledMessages(item.messages) }
          items.set(item.id, next); recovered.push(next)
        }
      }
      for (const id of cached?.deletedIds || []) items.delete(id)
      return { conversations: [...items.values()], recovered, deletedIds: cached?.deletedIds || [] }
    }
    const MAX_QUOTES = 4
    function quoteFromMessage(message) {
      if (Array.isArray(message.quotes) && message.quotes.length > 0) return { quotes: message.quotes }
      const text = typeof message.quote === 'string' ? message.quote : ''
      if (text === '' && !message.crop) return null
      return { quotes: [{
        id: uid(), text, blockId: message.blockId ?? null, page: message.page ?? null,
        pdfPage: message.pdfPage ?? null, crop: message.crop ?? null,
        ...(normalizeHtmlRegion(message.htmlRegion) ? { htmlRegion: normalizeHtmlRegion(message.htmlRegion) } : {}),
        source: text === '' ? 'region' : 'text',
      }] }
    }
    function quotesFromStore(value) {
      if (value === null || value === undefined) return []
      const list = Array.isArray(value) ? value : Array.isArray(value.quotes) ? value.quotes : [value]
      return list
        .filter(item => item !== null && typeof item === 'object' && !Array.isArray(item))
        .map(item => ({ ...item, id: typeof item.id === 'string' && item.id !== '' ? item.id : uid() }))
    }
    function quoteStoreValue(quotes) {
      return Array.isArray(quotes) && quotes.length > 0 ? { quotes } : null
    }
    function quoteFromSelection(selected) {
      const text = typeof selected.text === 'string' ? selected.text : ''
      const crop = selected.crop !== null && typeof selected.crop === 'object' ? selected.crop : null
      const htmlRegion = normalizeHtmlRegion(selected.htmlRegion)
      return {
        id: uid(), text, blockId: selected.blockId ?? null,
        page: selected.page ?? null, pdfPage: selected.pdfPage ?? null, crop,
        ...(htmlRegion ? { htmlRegion } : {}),
        source: selected.source === 'region' || htmlRegion !== null || (text === '' && crop !== null) ? 'region' : 'text',
      }
    }
    function sameQuote(a, b) {
      if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false
      if (a.htmlRegion != null || b.htmlRegion != null) {
        return a.htmlRegion != null && b.htmlRegion != null && htmlRegionOverlap(a.htmlRegion, b.htmlRegion) >= 0.85
      }
      if ((a.pdfPage ?? null) !== (b.pdfPage ?? null)) return false
      const left = String(a.text ?? '').trim()
      const right = String(b.text ?? '').trim()
      if (left !== '' && right !== '') return left === right
      const one = a.crop, two = b.crop
      if (one === null || one === undefined || two === null || two === undefined) return false
      return ['x', 'y', 'width', 'height'].every(key => Number.isFinite(Number(one[key])) && Math.abs(Number(one[key]) - Number(two[key])) < 1e-4)
    }
    function quoteText(quotes) {
      return (Array.isArray(quotes) ? quotes : [])
        .map(item => String(item.text ?? '').trim())
        .filter(Boolean)
        .join('\n\n')
        .slice(0, 8000)
    }

    function contextQuery(docId, contextId) {
      return `/context?id=${encodeURIComponent(docId)}&entry=${encodeURIComponent(contextId)}`
    }

    function contextPath(docId, contextId, imageIndex, width) {
      const query = `id=${encodeURIComponent(docId)}&entry=${encodeURIComponent(contextId)}`
      if (imageIndex === undefined) return `${APP_BASE}/context?${query}`
      const size = Number.isFinite(Number(width)) && Number(width) > 0 ? `&w=${Math.round(Number(width))}` : ''
      return `${APP_BASE}/context-image?${query}&i=${encodeURIComponent(imageIndex)}${size}`
    }

    async function apiPageImage(docId, pageNumber, width, signal) {      const response = await fetch(
        `${APP_BASE}/page?id=${encodeURIComponent(docId)}&n=${encodeURIComponent(pageNumber)}&w=${encodeURIComponent(Math.round(width))}`,
        {
          method: 'GET',
          credentials: 'same-origin',
          cache: 'no-store',
          signal,
          headers: { accept: 'image/jpeg,image/*' },
        },
      )
      if (!response.ok) {
        const body = await response.json().catch(() => undefined)
        throw new Error(body?.error?.message ?? `HTTP ${response.status}`)
      }
      const imageWidth = Number(response.headers.get('x-page-width'))
      const imageHeight = Number(response.headers.get('x-page-height'))
      const contentType = response.headers.get('content-type') ?? ''
      const blob = await response.blob()
      if (!(imageWidth > 0) || !(imageHeight > 0) || blob.size === 0 || !contentType.toLowerCase().startsWith('image/')) {
        throw new Error('页面图像数据无效。')
      }
      return { blob, width: imageWidth, height: imageHeight }
    }

    async function streamPost(path, payload, signal, onFrame) {
      const response = await apiPost(path, payload, { signal })
      if (response.body === null) throw new Error('浏览器不支持流式响应。')
      const reader = response.body.getReader()
      const decoder = new TextDecoder('utf-8')
      let buffer = '', terminal = false, completed = false
      const acceptLine = line => {
        if (!line.trim()) return
        let frame
        try { frame = JSON.parse(line) } catch {
          throw Object.assign(new Error('响应数据不完整或格式无效；已保留收到的内容，请重试。'), { code: 'STREAM_INVALID' })
        }
        if (!frame || typeof frame !== 'object' || typeof frame.type !== 'string') throw Object.assign(new Error('响应帧格式无效。'), { code: 'STREAM_INVALID' })
        if (terminal) throw Object.assign(new Error('响应在结束标记后仍包含数据。'), { code: 'STREAM_INVALID' })
        if (['done', 'error', 'aborted'].includes(frame.type)) terminal = true
        onFrame(frame)
      }
      try {
        while (true) {
          if (signal?.aborted) throw Object.assign(new Error('已停止生成。'), { name: 'AbortError' })
          const { done, value } = await reader.read()
          if (done) break
          buffer += decoder.decode(value, { stream: true })
          let newline
          while ((newline = buffer.indexOf('\n')) !== -1) {
            const line = buffer.slice(0, newline)
            buffer = buffer.slice(newline + 1)
            acceptLine(line)
          }
        }
        buffer += decoder.decode()
        acceptLine(buffer)
        if (!terminal) throw Object.assign(new Error('响应在收到完成标记前中断；已保留收到的内容，请重试。'), { code: 'STREAM_INCOMPLETE' })
        completed = true
      } finally {
        if (!completed) await reader.cancel().catch(() => {})
        reader.releaseLock()
      }
    }

    async function copyText(text) {
      try {
        await navigator.clipboard.writeText(text)
        return true
      } catch {
        try {
          const area = document.createElement('textarea')
          area.value = text
          area.style.position = 'fixed'
          area.style.opacity = '0'
          document.body.appendChild(area)
          area.select()
          const ok = document.execCommand('copy')
          area.remove()
          return ok
        } catch {
          return false
        }
      }
    }

    async function copyMessageSource(message) {
      return copyText(typeof message?.text === 'string' ? message.text : '')
    }

    function formatModel(model) {
      if (model === undefined) return ''
      return [model.provider, model.model].filter(Boolean).join(' / ')
    }

    // ── PDF.js original view ────────────────────────────────────────────────

    let pdfjsLoader = null
    // Filled from /bootstrap so diagnostics and upgrade hints never carry a
    // second hand-maintained copy of the manifest version.
    let pluginVersion = ''

    function vendorUrl(relative) {
      if (typeof relative !== 'string' || relative === '') return ''
      return `${APP_BASE}${relative.startsWith('/') ? '' : '/'}${relative}`
    }

    function loadPdfjs(info) {
      if (info === null || info === undefined) return Promise.reject(new Error('pdfjs-unavailable'))
      if (pdfjsLoader !== null && pdfjsLoader.key === info.module) return pdfjsLoader.promise
      const key = info.module
      const promise = import(vendorUrl(info.module)).then(module => {
        if (module.GlobalWorkerOptions !== undefined && typeof info.worker === 'string') {
          module.GlobalWorkerOptions.workerSrc = vendorUrl(info.worker)
        }
        return module
      })
      pdfjsLoader = { key, promise }
      promise.catch(() => {
        if (pdfjsLoader !== null && pdfjsLoader.promise === promise) pdfjsLoader = null
      })
      return promise
    }

    function normalizeForPdfMatch(value) {
      return String(value ?? '').replace(/\s+/g, '').toLowerCase()
    }

    /**
     * Map one rendered PDF page back to the extracted document model. For a
     * PDF the labels line up exactly; for a converted Office document the PDF
     * page count differs from the section/slide count, so we map
     * proportionally and then prefer a block whose text contains the actual
     * PDF selection.
     */
    function blockForPdfPage(doc, pdfPageNumber, pdfPageCount, selectedText) {
      if (doc === null) return undefined
      if (doc.pages.length === 0) {
        if (doc.extraction === 'pending' || doc.extraction === 'error') {
          return { id: 0, page: 0, text: '', type: 'pdf-page' }
        }
        return undefined
      }
      const exact = doc.pages.find(page => page.label === `第 ${pdfPageNumber} 页`)
        ?? doc.pages.find(page => page.label === `第 ${pdfPageNumber} 张`)
      let page = exact
      if (page === undefined) {
        const ratio = pdfPageCount > 0 ? (pdfPageNumber - 1) / pdfPageCount : 0
        const index = Math.min(doc.pages.length - 1, Math.max(0, Math.floor(ratio * doc.pages.length)))
        page = doc.pages[index]
      }
      if (page === undefined || page.blockIds.length === 0) return undefined
      const needle = normalizeForPdfMatch(selectedText)
      if (needle.length >= 4) {
        for (const blockId of page.blockIds) {
          const block = doc.blocks[blockId]
          if (block === undefined) continue
          const haystack = normalizeForPdfMatch(block.text)
          if (haystack.includes(needle) || (haystack.length >= 24 && needle.includes(haystack.slice(0, Math.min(haystack.length, 80))))) {
            return block
          }
        }
      }
      return doc.blocks[page.blockIds[0]]
    }

    async function fetchPageImage(doc, pageNumber, width, signal) {
      if (doc === null || doc === undefined || doc.extension !== 'pdf') return null
      try {
        return await apiPageImage(doc.id, pageNumber, width * PDFIUM_SUPERSAMPLE, signal)
      } catch (error) {
        if (signal?.aborted !== true) {
          console.warn('[study-reader] PDFium page image unavailable; falling back to PDF.js:', error)
        }
        return null
      }
    }

    async function paintPageImage(canvas, image, viewport) {
      let source
      let close = null
      try {
        source = await createImageBitmap(image.blob)
        close = source
      } catch {
        source = await new Promise((resolve, reject) => {
          const url = URL.createObjectURL(image.blob)
          const element = new Image()
          element.onload = () => {
            URL.revokeObjectURL(url)
            resolve(element)
          }
          element.onerror = () => {
            URL.revokeObjectURL(url)
            reject(new Error('无法解码页面图像。'))
          }
          element.src = url
        })
      }
      try {
        canvas.width = source.width
        canvas.height = source.height
        const context = canvas.getContext('2d', { alpha: false })
        if (context === null) throw new Error('浏览器无法创建页面画布。')
        context.drawImage(source, 0, 0)
      } finally {
        try { close?.close?.() } catch { /* ignore */ }
      }
      canvas.style.width = `${viewport.width}px`
      canvas.style.height = `${viewport.height}px`
    }

    // Build selectable text off-document. PDF.js interleaves span insertion
    // with font measurements on a canvas attached to document.body. Doing that
    // in the live layer forces repeated global style recalculation in DSH.
    // Keep the same span nodes/styles, then commit once after cancellation is
    // checked. Bounded stream chunks also give input/cancellation a turn on
    // dense pages, without discarding neighbouring pages' selectable text.
    function prepareTextLayer(pdfjs, textContent, viewport) {
      const container = document.createElement('div')
      container.className = 'dsr-pdf-textLayer'
      container.style.setProperty('--scale-factor', String(viewport.scale))
      container.style.setProperty('--total-scale-factor', String(viewport.scale))
      let offset = 0
      let stopped = false
      const source = new ReadableStream({
        async pull(controller) {
          await new Promise(resolve => window.setTimeout(resolve, 0))
          if (stopped) return
          const end = Math.min(offset + 128, textContent.items.length)
          controller.enqueue({
            items: textContent.items.slice(offset, end),
            styles: textContent.styles,
            lang: textContent.lang,
          })
          offset = end
          if (offset === textContent.items.length) controller.close()
        },
        cancel() { stopped = true },
      }, { highWaterMark: 0 })
      const task = new pdfjs.TextLayer({
        textContentSource: source,
        container,
        viewport,
      })
      // TextLayer's constructor overwrites width/height with round() CSS
      // expressions. Pin the exact viewport box afterwards, including rotated
      // pages and hosts without PDF.js viewer scale-round variables.
      container.style.width = `${viewport.width}px`
      container.style.height = `${viewport.height}px`
      return {
        task,
        commit(target) {
          target.style.cssText = container.style.cssText
          const fragment = document.createDocumentFragment()
          while (container.firstChild !== null) fragment.append(container.firstChild)
          target.replaceChildren(fragment)
        },
      }
    }

    // Inverse of blockForPdfPage for TOC / "read ahead" jumps in the original
    // view. PDF pages usually carry a readable label ("第 N 页" / "第 N 张");
    // for Office-derived PDFs without one, fall back to the proportional
    // mapping used by the extraction layer.
    function pdfPageForBlock(doc, blockId, pdfPageCount) {
      if (doc === null || doc === undefined || pdfPageCount <= 0) return undefined
      const block = doc.blocks?.[blockId]
      if (block === undefined || doc.pages.length === 0) return undefined
      const pageIndex = Math.min(doc.pages.length - 1, Math.max(0, Number(block.page) || 0))
      const physical = doc.pages[pageIndex]?.pdfPage
      if (Number.isInteger(physical) && physical >= 1 && physical <= pdfPageCount) return physical
      const label = doc.pages[pageIndex]?.label ?? ''
      const match = label.match(/第\s*(\d+)\s*[页张]/) ?? label.match(/Page\s*(\d+)/i)
      if (match !== null) {
        const page = Number(match[1])
        if (Number.isInteger(page)) return Math.min(pdfPageCount, Math.max(1, page))
      }
      const ratio = (pageIndex + 0.5) / doc.pages.length
      return Math.min(pdfPageCount, Math.max(1, Math.round(ratio * pdfPageCount)))
    }

    // ── icons ────────────────────────────────────────────────────────────────

    function iconPaths(name) {
      switch (name) {
        case 'book':
          return [
            h('path', { key: 'a', d: 'M4 5.5c2.8-1 5.6-.7 8 1.2 2.4-1.9 5.2-2.2 8-1.2v13c-2.8-1-5.6-.7-8 1.2-2.4-1.9-5.2-2.2-8-1.2v-13Z' }),
            h('path', { key: 'b', d: 'M12 6.7v13' }),
          ]
        case 'spark':
          return [
            h('path', { key: 'a', d: 'm12 3 1.5 4.5L18 9l-4.5 1.5L12 15l-1.5-4.5L6 9l4.5-1.5L12 3Z' }),
            h('path', { key: 'b', d: 'm18.5 14 .8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2Z' }),
          ]
        case 'folder':
          return [h('path', { key: 'a', d: 'M3.5 6.8A2.3 2.3 0 0 1 5.8 4.5h3.1l1.8 2h7.5a2.3 2.3 0 0 1 2.3 2.3v7.4a2.3 2.3 0 0 1-2.3 2.3H5.8a2.3 2.3 0 0 1-2.3-2.3V6.8Z' })]
        case 'home':
          return [h('path', { key: 'a', d: 'm4 11 8-7 8 7v9H4v-9Z' }), h('path', { key: 'b', d: 'M9.5 20v-6h5v6' })]
        case 'chat':
          return [
            h('path', { key: 'a', d: 'M20 11.5a7.5 7.5 0 0 1-8.2 7.4 8 8 0 0 1-2.8-.6L4 20l1.5-4.2A7.5 7.5 0 1 1 20 11.5Z' }),
            h('path', { key: 'b', d: 'M8.5 10.5h7M8.5 13.5h4.5' }),
          ]
        case 'translate':
          return [
            h('path', { key: 'a', d: 'M4 5.5h8M8 3.5v2M10.3 5.5c-.4 4-2.6 7.3-6.3 9.2M6.3 9.3c1.2 3 3.5 4.7 6.2 5.7' }),
            h('path', { key: 'b', d: 'M13 20l3.4-8 3.4 8M14.1 17.4h4.6' }),
          ]
        case 'send':
          return [h('path', { key: 'a', d: 'M4 11.5 20 4l-4.5 16-3.4-6.1L4 11.5Z' }), h('path', { key: 'b', d: 'M12.1 13.9 20 4' })]
        case 'stop':
          return [h('rect', { key: 'a', x: '7', y: '7', width: '10', height: '10', rx: '2', fill: 'currentColor', stroke: 'none' })]
        case 'close':
          return [h('path', { key: 'a', d: 'm6 6 12 12M18 6 6 18' })]
        case 'chevron':
          return [h('path', { key: 'a', d: 'm9 5 7 7-7 7' })]
        case 'up':
          return [h('path', { key: 'a', d: 'm6 14 6-6 6 6' })]
        case 'down':
          return [h('path', { key: 'a', d: 'm6 9 6 6 6-6' })]
        case 'back':
          return [h('path', { key: 'a', d: 'm14.5 6-6 6 6 6' })]
        case 'forward':
          return [h('path', { key: 'a', d: 'm9.5 6 6 6-6 6' })]
        case 'grid':
          return [
            h('rect', { key: 'a', x: '4', y: '4', width: '6', height: '6', rx: '1.2' }),
            h('rect', { key: 'b', x: '14', y: '4', width: '6', height: '6', rx: '1.2' }),
            h('rect', { key: 'c', x: '4', y: '14', width: '6', height: '6', rx: '1.2' }),
            h('rect', { key: 'd', x: '14', y: '14', width: '6', height: '6', rx: '1.2' }),
          ]
        case 'desktop':
          return [
            h('rect', { key: 'a', x: '3', y: '4', width: '18', height: '12', rx: '2' }),
            h('path', { key: 'b', d: 'M8 20h8M12 16v4' }),
          ]
        case 'download':
          return [h('path', { key: 'a', d: 'M12 4v11M8 11l4 4 4-4M4.5 20h15' })]
        case 'document':
          return [
            h('path', { key: 'a', d: 'M6 3h8l4 4v14H6V3Z' }),
            h('path', { key: 'b', d: 'M14 3v5h4M9 12h6M9 16h6' }),
          ]
        case 'refresh':
          return [h('path', { key: 'a', d: 'M20 11a8 8 0 1 0-2.1 6.3M20 5v6h-6' })]
        case 'edit':
          return [h('path', { key: 'a', d: 'm15 4 5 5M4 20l4-1 12-12a2.1 2.1 0 0 0-3-3L5 16l-1 4Z' })]
        case 'branch':
          return [h('circle', { key: 'a', cx: '6', cy: '5', r: '2' }), h('circle', { key: 'b', cx: '6', cy: '19', r: '2' }), h('circle', { key: 'c', cx: '18', cy: '5', r: '2' }), h('path', { key: 'd', d: 'M6 7v10M6 14c7 0 12-1 12-7' })]
        case 'copy':
          return [
            h('rect', { key: 'a', x: '8', y: '8', width: '11', height: '11', rx: '2' }),
            h('path', { key: 'b', d: 'M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2' }),
          ]
        case 'check':
          return [h('path', { key: 'a', d: 'm5 12 4.5 4.5L19 7' })]
        case 'list':
          return [h('path', { key: 'a', d: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01' })]
        case 'alert':
          return [h('path', { key: 'a', d: 'M12 3 2.8 20h18.4L12 3Z' }), h('path', { key: 'b', d: 'M12 9v5M12 17h.01' })]
        case 'external':
          return [h('path', { key: 'a', d: 'M14 4h6v6M20 4l-8 8M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5' })]
        case 'panel':
          return [h('rect', { key: 'a', x: '3', y: '4', width: '18', height: '16', rx: '2' }), h('path', { key: 'b', d: 'M14 4v16' })]
        case 'immersive':
          return [
            h('path', { key: 'a', d: 'M8 4H4v4M16 4h4v4M20 16v4h-4M8 20H4v-4' }),
            h('path', { key: 'b', d: 'M8 9h8v6H8z' }),
          ]
        case 'file':
          return [h('path', { key: 'a', d: 'M6 3h8l4 4v14H6V3Z' }), h('path', { key: 'b', d: 'M14 3v5h4' })]
        case 'search':
          return [h('circle', { key: 'a', cx: '10.5', cy: '10.5', r: '6.5' }), h('path', { key: 'b', d: 'm16 16 4.5 4.5' })]
        case 'info':
          return [h('circle', { key: 'a', cx: '12', cy: '12', r: '8.5' }), h('path', { key: 'b', d: 'M12 11v5M12 7.6h.01' })]
        case 'crop':
          return [
            h('path', { key: 'a', d: 'M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3' }),
            h('path', { key: 'b', d: 'M9 9h6v6H9z' }),
          ]
        case 'trash':
          return [h('path', { key: 'a', d: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7M14 10v7' })]
        case 'code':
          return [h('path', { key: 'a', d: 'm8 8-4 4 4 4M16 8l4 4-4 4M13.5 4.5l-3 15' })]
        case 'gauge':
          return [
            h('path', { key: 'a', d: 'M4 17a8 8 0 1 1 16 0' }),
            h('path', { key: 'b', d: 'm12 17 4-5' }),
          ]
        case 'bell':
          return [
            h('path', { key: 'a', d: 'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9' }),
            h('path', { key: 'b', d: 'M10 20a2.2 2.2 0 0 0 4 0' }),
          ]
        default:
          return [h('circle', { key: 'a', cx: '12', cy: '12', r: '8' })]
      }
    }

    function Icon({ name, size = 16, strokeWidth = 1.7 }) {
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
        focusable: 'false',
      }, iconPaths(name))
    }

    // ── i18n ─────────────────────────────────────────────────────────────────

    function useI18n(ctx) {
      const [snapshot, setSnapshot] = useState(() => {
        try { return ctx.locale.getLocale() } catch { return { active: 'zh-CN' } }
      })
      useEffect(() => {
        let unsubscribe = () => {}
        try {
          const result = ctx.locale.subscribe(() => {
            try { setSnapshot(ctx.locale.getLocale()) } catch { /* ignore */ }
          })
          if (typeof result === 'function') unsubscribe = result
        } catch { /* locale service unavailable */ }
        return () => {
          try { unsubscribe() } catch { /* already disposed */ }
        }
      }, [ctx])
      const lang = typeof snapshot?.active === 'string' && snapshot.active.startsWith('en') ? 'en' : 'zh'
      const t = useCallback(key => {
        const table = STR[lang] ?? STR.zh
        return table[key] ?? STR.zh[key] ?? key
      }, [lang])
      return { lang, t }
    }

    function isPdfNight(snapshot) {
      return snapshot?.active?.colorScheme === 'dark'
    }

    /** Follow DSH's active theme for PDF excerpts and quote previews. */
    function usePdfNight(ctx) {
      const [night, setNight] = useState(() => {
        try { return isPdfNight(ctx.theme.getTheme()) } catch { return false }
      })
      useEffect(() => {
        let stop = null
        try {
          stop = ctx.on('theme/change', snapshot => setNight(isPdfNight(snapshot)))
        } catch { /* the reading view still works without theme events */ }
        try { setNight(isPdfNight(ctx.theme.getTheme())) } catch {}
        return () => {
          if (typeof stop === 'function') {
            try { stop() } catch { /* already disposed */ }
          }
        }
      }, [ctx])
      return night
    }

    function panelLabel(ctx) {
      try {
        return ctx.locale.getLocale().active.startsWith('en') ? 'Study' : '研读'
      } catch {
        return '研读'
      }
    }

    // ── markdown ─────────────────────────────────────────────────────────────

    const CitationContext = React.createContext(null)
    const CitationReferencesContext = React.createContext(null)
    const PdfNightContext = React.createContext(false)
    function citationReferenceId(token) {
      const match = /^\[R(\d+)[·.]/.exec(token)
      return match === null ? '' : 'R' + match[1]
    }
    function Citation({ token }) {
      const open = React.useContext(CitationContext)
      const references = React.useContext(CitationReferencesContext)
      const referenceId = citationReferenceId(token)
      const referencePath = referenceId === '' ? '' : (references?.[referenceId] ?? '')
      const label = token.slice(1, -1)
      if (!open) return h('span', { className: 'dsr-cite' }, label)
      // An old answer may name a referenced document that is not part of this
      // conversation any more; keep it readable instead of opening the wrong file.
      if (referenceId !== '' && referencePath === '') {
        return h('span', { className: 'dsr-cite is-unavailable', title: label }, label)
      }
      return h('button', {
        type: 'button',
        className: cls('dsr-cite', referenceId !== '' && 'is-reference'),
        onClick: () => open(token, referencePath === '' ? null : { path: referencePath }),
        title: referencePath === '' ? label : `${label}\n${referencePath}`,
      }, label)
    }
    // Protect TeX before Markdown parses brackets, underscores, pipes or line breaks.
    // Code is copied verbatim. Unclosed streaming delimiters remain readable text.
    function protectMarkdownMath(value) {
      const source = String(value ?? '').replace(/\r\n?/g, '\n')
      let prefix = '\uE000DSRMATH:'
      while (source.includes(prefix)) prefix += ':'
      const formulas = []
      let text = '', i = 0, fence = null
      const escaped = at => {
        let count = 0
        while (at > 0 && source[--at] === '\\') count++
        return count % 2 === 1
      }
      while (i < source.length) {
        const lineStart = i === 0 || source[i - 1] === '\n'
        if (lineStart) {
          const lineEnd = source.indexOf('\n', i)
          const end = lineEnd < 0 ? source.length : lineEnd + 1
          const line = source.slice(i, end)
          const match = /^ {0,3}(\x60{3,}|~{3,})/.exec(line)
          if (fence !== null || match) {
            if (fence === null) fence = { char: match[1][0], size: match[1].length }
            else if (match && match[1][0] === fence.char && match[1].length >= fence.size && line.slice(match[0].length).trim() === '') fence = null
            text += line; i = end; continue
          }
        }
        if (source[i] === '\x60' && !escaped(i)) {
          const run = /^\x60+/.exec(source.slice(i))[0]
          let end = source.indexOf(run, i + run.length)
          while (end >= 0 && (source[end - 1] === '\x60' || source[end + run.length] === '\x60')) end = source.indexOf(run, end + run.length)
          if (end >= 0) { text += source.slice(i, end + run.length); i = end + run.length; continue }
        }
        const linkTarget = source[i] === ']' ? /^\]\(https?:\/\/[^\s)]+\)/.exec(source.slice(i)) : null
        if (linkTarget) { text += linkTarget[0]; i += linkTarget[0].length; continue }
        let open = '', close = '', display = false
        if (!escaped(i)) {
          if (source.startsWith('\\[', i)) { open = '\\['; close = '\\]'; display = true }
          else if (source.startsWith('\\(', i)) { open = '\\('; close = '\\)' }
          else if (source.startsWith('$$', i)) { open = close = '$$'; display = true }
          else if (source[i] === '$' && !/\s/.test(source[i + 1] ?? ' ') && source[i + 1] !== '$') { open = close = '$' }
        }
        if (open) {
          const start = i + open.length
          let end = source.indexOf(close, start)
          while (end >= 0 && (escaped(end) || (close === '$' && (source[end + 1] === '$' || source[end - 1] === '$' || /\s/.test(source[end - 1]) || /\d/.test(source[end + 1] ?? ''))))) end = source.indexOf(close, end + close.length)
          if (end >= 0 && (open !== '$' || !source.slice(start, end).includes('\n')) && source.slice(start, end).trim()) {
            const tex = source.slice(start, end)
            const token = prefix + formulas.length + '\uE001'
            formulas.push({ tex, display, raw: source.slice(i, end + close.length) })
            text += display ? '\n' + token + '\n' : token
            i = end + close.length; continue
          }
        }
        text += source[i++]
      }
      return { text, prefix, formulas }
    }

    let katexLoader = null
    function loadKatex() {
      if (katexLoader === null) {
        const promise = import(vendorUrl('/vendor/katex/katex.mjs')).then(module => module.default ?? module)
        katexLoader = promise
        promise.catch(() => { if (katexLoader === promise) katexLoader = null })
      }
      return katexLoader
    }

    function renderMathHtml(katex, tex, display) {
      // A new macros object per render prevents global definitions leaking across answers.
      return katex.renderToString(tex, {
        displayMode: display, output: 'htmlAndMathml', throwOnError: true,
        trust: false, strict: 'ignore', maxExpand: 1000, maxSize: 20, macros: {},
      })
    }

    const MathRuntimeContext = React.createContext(null)
    function MathFormula({ formula }) {
      const engine = React.useContext(MathRuntimeContext)
      let html = null
      if (engine !== null && formula.tex.length <= 32000) {
        try { html = renderMathHtml(engine, formula.tex, formula.display) } catch { /* readable TeX fallback */ }
      }
      return h('span', { className: cls('dsr-math', formula.display && 'dsr-math-display') },
        html === null
          ? h('span', { className: 'dsr-math-source' }, formula.raw)
          : h('span', { dangerouslySetInnerHTML: { __html: html } })
      )
    }

    // Combined page+block labels ("第 2 页 · B28–B31") are exactly what the
    // reading tools return and what models copy, so they must be citations too.
    const INLINE_RE = /(\*\*[^*\n]+\*\*|`[^`\n]+`|\*[^*\n]+\*|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\)|\[(?:R\d+[·.｜|][ \t]*)?(?:第[ \t]*\d+[ \t]*[页张](?:(?:[ \t]*[·.｜|][ \t]*|[ \t]+)B\d+(?:[ \t]*[-–—−~～][ \t]*B?\d+)?)?|B\d+(?:[ \t]*[-–—−~～][ \t]*B?\d+)?(?:(?:[ \t]*[·.｜|][ \t]*|[ \t]+)第[ \t]*\d+[ \t]*[页张])?)\])/g

    function inlineNodes(text, keyPrefix, math = null) {
      const nodes = []
      let last = 0
      let match
      let index = 0
      const mathPattern = math === null ? '' : math.prefix + '\\d+\uE001|'
      const pattern = new RegExp(mathPattern + INLINE_RE.source, 'g')
      while ((match = pattern.exec(text)) !== null) {
        if (match.index > last) nodes.push(text.slice(last, match.index))
        const token = match[0]
        const key = `${keyPrefix}-i${index++}`
        if (math !== null && token.startsWith(math.prefix)) {
          const formula = math.formulas[Number(token.slice(math.prefix.length, -1))]
          nodes.push(formula ? h(MathFormula, { key, formula }) : token)
        } else if (token.startsWith('**') && token.endsWith('**')) {
          nodes.push(h('strong', { key }, inlineNodes(token.slice(2, -2), key, math)))
        } else if (token.startsWith('`') && token.endsWith('`')) {
          nodes.push(h('code', { key }, token.slice(1, -1)))
        } else if (token.startsWith('*') && token.endsWith('*')) {
          nodes.push(h('em', { key }, inlineNodes(token.slice(1, -1), key, math)))
        } else if (token.startsWith('[') && token.includes('](')) {
          const link = /^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/.exec(token)
          if (link !== null) {
            nodes.push(h('a', { key, href: link[2], target: '_blank', rel: 'noreferrer noopener' }, inlineNodes(link[1], key, math)))
          } else nodes.push(token)
        } else {
          nodes.push(h(Citation, { key, token }))
        }
        last = match.index + token.length
      }
      if (last < text.length) nodes.push(text.slice(last))
      return nodes.length === 0 ? text : nodes
    }

    // Rendering a long answer is the expensive part of a streaming update.
    // Memoizing both the Markdown tree and each settled message keeps a
    // reasoning-only frame from re-rendering every previous answer.
    const Markdown = React.memo(function Markdown({ text }) {
      const math = useMemo(() => protectMarkdownMath(text), [text])
      const lines = useMemo(() => math.text.split('\n'), [math])
      const [mathEngine, setMathEngine] = useState(null)
      const [mathCssReady, setMathCssReady] = useState(false)
      const hasMath = math.formulas.length > 0
      useEffect(() => {
        if (!hasMath) return undefined
        let active = true
        loadKatex().then(value => { if (active) setMathEngine(value) }).catch(() => {})
        return () => { active = false }
      }, [hasMath])
      const blocks = useMemo(() => {
        const out = []
        let index = 0
        let key = 0
        const isBlockStart = line => line.trim().startsWith(math.prefix) || /^\s*(#{1,6})\s+/.test(line)
          || /^ {0,3}(?:`{3,}|~{3,})/.test(line)
          || /^\s*(?:[-*+]|\d+[.)])\s+/.test(line)
          || /^\s*>\s?/.test(line)
          || /^\s*(?:---+|\*\*\*+)\s*$/.test(line)
          || /^\s*\|.*\|/.test(line)
        while (index < lines.length) {
          const line = lines[index]
          if (line.trim() === '') {
            index += 1
            continue
          }
          if (line.trim().startsWith(math.prefix)) {
            const token = line.trim()
            const formula = math.formulas[Number(token.slice(math.prefix.length, -1))]
            if (formula?.display) {
              out.push(h('div', { key: `b${key++}`, className: 'dsr-math-block' }, h(MathFormula, { formula })))
              index += 1
              continue
            }
          }
          const fence = /^ {0,3}(`{3,}|~{3,})/.exec(line)
          if (fence !== null) {
            const fenceChar = fence[1][0]
            const fenceSize = fence[1].length
            const closesFence = value => {
              const close = /^ {0,3}(`{3,}|~{3,})\s*$/.exec(value)
              return close !== null && close[1][0] === fenceChar && close[1].length >= fenceSize
            }
            index += 1
            const code = []
            while (index < lines.length && !closesFence(lines[index])) {
              code.push(lines[index])
              index += 1
            }
            index += 1
            out.push(h('pre', { key: `b${key++}` }, h('code', null, code.join('\n'))))
            continue
          }
          const heading = /^(#{1,6})\s+(.+)$/.exec(line)
          if (heading !== null) {
            const level = Math.min(4, heading[1].length)
            out.push(h(`h${level}`, { key: `b${key++}` }, inlineNodes(heading[2], `h${key}`, math)))
            index += 1
            continue
          }
          if (/^\s*>\s?/.test(line)) {
            const quote = []
            while (index < lines.length && /^\s*>\s?/.test(lines[index])) {
              quote.push(lines[index].replace(/^\s*>\s?/, ''))
              index += 1
            }
            out.push(h('blockquote', { key: `b${key++}` }, h('p', null, inlineNodes(quote.join(' '), `q${key}`, math))))
            continue
          }
          if (/^\s*(?:[-*+]|\d+[.)])\s+/.test(line)) {
            const ordered = /^\s*\d+[.)]\s+/.test(line)
            const items = []
            while (index < lines.length && /^\s*(?:[-*+]|\d+[.)])\s+/.test(lines[index])) {
              items.push(lines[index].replace(/^\s*(?:[-*+]|\d+[.)])\s+/, ''))
              index += 1
            }
            out.push(h(ordered ? 'ol' : 'ul', { key: `b${key++}` }, items.map((item, itemIndex) => h('li', { key: itemIndex }, inlineNodes(item, `li${key}-${itemIndex}`, math)))))
            continue
          }
          if (/^\s*(?:---+|\*\*\*+)\s*$/.test(line)) {
            out.push(h('hr', { key: `b${key++}` }))
            index += 1
            continue
          }
          if (/^\s*\|.*\|\s*$/.test(line) && index + 1 < lines.length && /^\s*\|?[\s:|-]+\|?\s*$/.test(lines[index + 1])) {
            const splitRow = row => row.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(cell => cell.trim())
            const header = splitRow(line)
            index += 2
            const rows = []
            while (index < lines.length && /^\s*\|.*\|\s*$/.test(lines[index])) {
              rows.push(splitRow(lines[index]))
              index += 1
            }
            out.push(h('table', { key: `b${key++}` },
              h('thead', null, h('tr', null, header.map((cell, cellIndex) => h('th', { key: cellIndex }, inlineNodes(cell, `th${key}-${cellIndex}`, math))))),
              h('tbody', null, rows.map((row, rowIndex) => h('tr', { key: rowIndex }, row.map((cell, cellIndex) => h('td', { key: cellIndex }, inlineNodes(cell, `td${key}-${rowIndex}-${cellIndex}`, math))))))
            ))
            continue
          }
          const paragraph = [line]
          index += 1
          while (index < lines.length && lines[index].trim() !== '' && !isBlockStart(lines[index])) {
            paragraph.push(lines[index])
            index += 1
          }
          out.push(h('p', { key: `b${key++}` }, inlineNodes(paragraph.join(' '), `p${key}`, math)))
        }
        return out
      }, [lines, math])
      if (blocks.length === 0) return null
      return h(MathRuntimeContext.Provider, { value: mathCssReady ? mathEngine : null },
        h('div', { className: 'dsr-md' },
        hasMath ? h('link', { rel: 'stylesheet', href: vendorUrl('/vendor/katex/katex.min.css'), onLoad: () => setMathCssReady(true), onError: () => setMathCssReady(false) }) : null,
        h('style', null, '.dsr-md .dsr-math{white-space:normal}.dsr-md .dsr-math-block{overflow-x:auto;max-width:100%;margin:.8em 0}.dsr-md .dsr-math-display{display:block}.dsr-md .dsr-math-source{white-space:pre-wrap;overflow-wrap:anywhere;font-family:monospace}.dsr-md .katex-display{margin:.4em 0}.dsr-md .katex{color:inherit}'),
        blocks))
    })

    // ── small controls ───────────────────────────────────────────────────────

    function CopyButton({ text, t, onToast, label }) {
      const [copied, setCopied] = useState(false)
      return h('button', {
        type: 'button',
        className: 'dsr-mini-btn',
        onClick: async () => {
          const ok = await copyText(text)
          if (ok) {
            setCopied(true)
            onToast?.(t('copied'))
            setTimeout(() => setCopied(false), 1500)
          } else {
            onToast?.(t('copyFailed'))
          }
        },
      }, h(Icon, { name: copied ? 'check' : 'copy', size: 11 }), label ?? t('copy'))
    }

    function Spinner() {
      return h('span', { className: 'dsr-spinner', 'aria-hidden': true })
    }

    function FileBadge({ extension }) {
      const badge = fileBadge(extension)
      return h('span', { className: cls('dsr-file-icon', badge.cls), 'aria-hidden': true }, badge.label)
    }

    function ModeSwitch({ mode, onChange, t, compact }) {
      return h('div', { className: 'dsr-seg', role: 'group', 'aria-label': t('modeSwitch') },
        h('button', {
          type: 'button',
          className: cls('dsr-seg-btn', mode === 'learn' && 'on'),
          onClick: () => onChange('learn'),
          title: t('modeLearnDesc'),
        }, compact ? t('modeLearnShort') : t('modeLearn')),
        h('button', {
          type: 'button',
          className: cls('dsr-seg-btn', mode === 'reread' && 'on'),
          onClick: () => onChange('reread'),
          title: t('modeRereadDesc'),
        }, compact ? t('modeRereadShort') : t('modeReread'))
      )
    }

    // A render failure anywhere in the reader must not blank the whole center
    // panel. React's event handlers still report themselves; this covers the
    // render/lifecycle path that would otherwise remove the slot entry.
    class StudyBoundary extends React.Component {
      constructor(props) {
        super(props)
        this.state = { error: null }
      }

      static getDerivedStateFromError(error) {
        return { error }
      }

      componentDidCatch(error, info) {
        console.error('[study-reader] render failed:', error, info)
      }

      render() {
        const { ctx, children } = this.props
        if (this.state.error === null) return children
        let lang = 'zh'
        try { lang = ctx?.locale?.getLocale().active.startsWith('en') ? 'en' : 'zh' } catch { /* default */ }
        const t = key => STR[lang]?.[key] ?? STR.zh[key] ?? key
        return h('div', { className: 'dsr-root' },
          h('div', { className: 'dsr-crash', role: 'alert' },
            h('h2', null, t('crashTitle')),
            h('p', null, t('crashDesc')),
            h('pre', null, this.state.error instanceof Error ? this.state.error.message : String(this.state.error)),
            h('button', { type: 'button', className: 'dsr-btn dsr-btn-primary', onClick: () => window.location.reload() }, t('reloadPage'))
          )
        )
      }
    }

    // ── panel icon ───────────────────────────────────────────────────────────

    function PanelIcon({ size }) {
      return h('svg', {
        width: size || 20,
        height: size || 20,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.55,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
      },
        h('path', { d: 'M4 5.4c2.6-.9 5.3-.6 8 1.2 2.7-1.8 5.4-2.1 8-1.2v13c-2.6-.9-5.3-.6-8 1.2-2.7-1.8-5.4-2.1-8-1.2v-13Z' }),
        h('path', { d: 'M12 6.6v13' }),
        h('path', { d: 'm18.1 3 .8 2.1 2.1.8-2.1.8-.8 2.1-.8-2.1-2.1-.8 2.1-.8.8-2.1Z', strokeWidth: 1.1 })
      )
    }

    // ── file browser ─────────────────────────────────────────────────────────

    // The file-type list mirrors the Host's supported extensions. Folders are
    // navigation, so they stay visible under every type filter.
    const FILE_BROWSER_FILTERS = [
      { id: 'documents', label: 'typeDocuments' },
      { id: 'all', label: 'typeAll' },
      { id: 'pdf', label: 'typePdf', extensions: ['pdf'] },
      { id: 'word', label: 'typeWord', extensions: ['doc', 'docx'] },
      { id: 'powerpoint', label: 'typePowerpoint', extensions: ['ppt', 'pptx'] },
      { id: 'html', label: 'typeHtml', extensions: ['html', 'htm'] },
    ]
    const FILE_BROWSER_PLACES = {
      desktop: { label: 'placeDesktop', icon: 'desktop' },
      downloads: { label: 'placeDownloads', icon: 'download' },
      documents: { label: 'placeDocuments', icon: 'document' },
    }

    function fileBrowserEntryMatches(entry, filter) {
      if (entry === null || entry === undefined) return false
      if (entry.type === 'directory') return true
      if (filter === 'all') return true
      if (filter === 'documents') return entry.supported === true
      const group = FILE_BROWSER_FILTERS.find(item => item.id === filter)
      return group !== undefined && Array.isArray(group.extensions)
        && group.extensions.includes(String(entry.extension ?? '').toLowerCase())
    }

    function filterFileBrowserEntries(entries, query, filter) {
      const needle = String(query ?? '').trim().toLowerCase()
      return (Array.isArray(entries) ? entries : []).filter(entry => {
        if (!fileBrowserEntryMatches(entry, filter)) return false
        return needle === '' || String(entry.name ?? '').toLowerCase().includes(needle)
      })
    }

    /** Windows “Copy as path” wraps the whole path in quotes; accept it. */
    function trimFileBrowserPath(value) {
      let text = String(value ?? '').trim()
      while (text.length >= 2) {
        const first = text[0]
        const last = text[text.length - 1]
        if ((first === '"' && last === '"') || (first === "'" && last === "'")) text = text.slice(1, -1).trim()
        else break
      }
      return text
    }

    function resolveFileBrowserPath(value, baseDir, homeDir) {
      const typed = trimFileBrowserPath(value)
      if (typed === '') return ''
      if (typed === '~') return homeDir || typed
      if (/^~[\\/]/.test(typed)) return homeDir ? joinPath(homeDir, typed.slice(2)) : typed
      if (/^(?:[a-zA-Z]:[\\/]|[\\/]{2}|[\\/])/.test(typed)) return typed
      return joinPath(baseDir, typed)
    }

    function fileBrowserInitialDirectories(lastDir, defaultDir, homeDir) {
      const preferred = typeof defaultDir === 'string' && defaultDir !== '' && !/[\\/]\.dsh[\\/]/i.test(defaultDir)
        ? defaultDir
        : homeDir
      const candidates = []
      const seen = new Set()
      const add = value => {
        if (typeof value !== 'string' || value === '' || seen.has(value)) return
        seen.add(value)
        candidates.push(value)
      }
      add(lastDir)
      add(preferred)
      add(defaultDir)
      add(homeDir)
      if (candidates.length === 0) candidates.push('')
      return { preferred, candidates }
    }

    function fileBrowserPushHistory(history, path) {
      const entries = history.entries.slice(0, history.index + 1)
      if (entries[entries.length - 1] !== path) entries.push(path)
      return { entries, index: entries.length - 1 }
    }

    function fileBrowserHistoryTarget(history, delta) {
      const index = history.index + delta
      if (index < 0 || index >= history.entries.length) return null
      return { index, path: history.entries[index] }
    }

    function fileBrowserEntryBadge(entry) {
      if (entry.type === 'directory') {
        return h('span', { className: 'dsr-file-icon is-folder', 'aria-hidden': true }, h(Icon, { name: 'folder', size: 14 }))
      }
      if (!entry.supported) {
        return h('span', { className: 'dsr-file-icon', 'aria-hidden': true }, h(Icon, { name: 'file', size: 14 }))
      }
      return h(FileBadge, { extension: entry.extension })
    }

    function fileBrowserEntryType(entry, t) {
      if (entry.type === 'directory') return t('folder')
      if (!entry.supported) return t('unsupportedFile')
      return entry.extension ? String(entry.extension).toUpperCase() : t('file')
    }

    function fileBrowserEntryMeta(entry, t) {
      if (entry.type === 'directory') return t('folder')
      if (!entry.supported) return t('unsupportedFile')
      const type = entry.extension ? String(entry.extension).toUpperCase() : t('file')
      return entry.size ? `${type} · ${formatBytes(entry.size)}` : type
    }

    function FileBrowser({ t, defaultDir, homeDir, workspaces, places, recent, onClose, onOpenPath, openingPath, openError }) {
      const [path, setPath] = useState('')
      const [listing, setListing] = useState(null)
      const [loading, setLoading] = useState(true)
      const [error, setError] = useState('')
      const [actionError, setActionError] = useState('')
      const [address, setAddress] = useState('')
      const [addressEditing, setAddressEditing] = useState(false)
      const [query, setQuery] = useState('')
      const [filter, setFilter] = useState('documents')
      const [view, setView] = useState(() => readStore('fileView', 'grid') === 'list' ? 'list' : 'grid')
      const [selected, setSelected] = useState('')
      const [fileName, setFileName] = useState('')
      const [sideOpen, setSideOpen] = useState(false)
      const historyRef = useRef({ entries: [], index: -1 })
      const [history, setHistory] = useState(historyRef.current)
      const dialogRef = useRef(null)
      const fileNameRef = useRef(null)
      const addressRef = useRef(null)
      const crumbsRef = useRef(null)
      const searchRef = useRef(null)
      const editPathRef = useRef(null)
      const refocusAddressRef = useRef(false)
      const mountedRef = useRef(true)
      const requestRef = useRef(0)
      const openPathRef = useRef(onOpenPath)
      openPathRef.current = onOpenPath

      useModalFocus(true, onClose, dialogRef, fileNameRef)

      useEffect(() => {
        mountedRef.current = true
        return () => { mountedRef.current = false }
      }, [])

      useEffect(() => {
        if (addressEditing) {
          const input = addressRef.current
          if (input === null) return
          input.focus()
          input.select()
          return
        }
        if (!refocusAddressRef.current) return
        refocusAddressRef.current = false
        try { editPathRef.current?.focus({ preventScroll: true }) } catch { /* the control moved */ }
      }, [addressEditing])

      useEffect(() => {
        if (addressEditing) return
        const crumbs = crumbsRef.current
        if (crumbs !== null) crumbs.scrollLeft = crumbs.scrollWidth
      }, [addressEditing, listing])

      useEffect(() => {
        if (loading || openingPath !== null) return
        const dialog = dialogRef.current
        if (dialog === null) return
        const active = document.activeElement
        if (active !== null && dialog.contains(active)) return
        // A reload can remove the focused entry; return focus inside the
        // dialog so Escape and Tab keep working instead of falling to <body>.
        const target = dialog.querySelector('.dsr-fb-tile:not(:disabled), .dsr-fb-row:not(:disabled)')
          ?? fileNameRef.current
        try { target?.focus?.({ preventScroll: true }) } catch { /* focus target may be gone */ }
      }, [loading, listing, openingPath])

      const writeHistory = useCallback(next => {
        historyRef.current = next
        setHistory(next)
      }, [])

      const load = useCallback(async (nextPath, options = {}) => {
        const request = requestRef.current + 1
        requestRef.current = request
        setLoading(true)
        setError('')
        setActionError('')
        try {
          const result = await apiGet(`/list?path=${encodeURIComponent(nextPath ?? '')}`)
          if (!mountedRef.current || request !== requestRef.current) return false
          setListing(result)
          setPath(result.path)
          setAddress(result.path)
          setAddressEditing(false)
          setQuery('')
          setSelected('')
          setFileName('')
          writeStore('lastDir', result.path)
          if (options.history !== 'none') {
            const previous = historyRef.current
            if (options.history === 'reset') {
              writeHistory({ entries: [result.path], index: 0 })
            } else {
              writeHistory(fileBrowserPushHistory(previous, result.path))
            }
          }
          return true
        } catch (loadError) {
          if (!mountedRef.current || request !== requestRef.current) return false
          const code = loadError !== null && typeof loadError === 'object' ? loadError.code : ''
          // A typed file path is probed by trying to list it first. That
          // distinguishes a real folder (even one whose name contains a dot)
          // from a file without guessing from the extension alone.
          if (options.openOnFile === true && (code === 'not-directory' || (code === 'not-found' && extensionOf(nextPath) !== ''))) {
            setLoading(false)
            openPathRef.current?.(nextPath)
            return false
          }
          if (options.silent === true) return false
          setError(loadError instanceof Error ? loadError.message : String(loadError))
          return false
        } finally {
          if (mountedRef.current && request === requestRef.current) setLoading(false)
        }
      }, [writeHistory])

      // The initial directory is chosen once. Defaults arriving with a later
      // bootstrap response must not replace a folder the user already chose.
      useEffect(() => {
        let cancelled = false
        const last = readStore('lastDir', '')
        const { candidates } = fileBrowserInitialDirectories(last, defaultDir, homeDir)
        void (async () => {
          for (const [index, candidate] of candidates.entries()) {
            // Only fall through when the attempt actually failed. If the user
            // already navigated elsewhere, requestRef moved on and must win.
            const attempt = requestRef.current + 1
            const ok = await load(candidate, {
              history: 'reset',
              silent: index < candidates.length - 1,
            })
            if (cancelled || ok) return
            if (requestRef.current !== attempt) return
          }
        })()
        return () => { cancelled = true }
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [load])

      const entries = listing !== null && Array.isArray(listing.entries) ? listing.entries : []
      const visibleEntries = filterFileBrowserEntries(entries, query, filter)
      const parent = listing !== null && typeof listing.parent === 'string' ? listing.parent : null
      const crumbs = listing !== null && Array.isArray(listing.crumbs) ? listing.crumbs : []
      const currentPath = path || (listing !== null && typeof listing.path === 'string' ? listing.path : '')
      const baseDir = currentPath || defaultDir || homeDir || ''
      const safePlaces = Array.isArray(places) ? places : []
      const safeWorkspaces = Array.isArray(workspaces) ? workspaces : []
      const safeRecent = Array.isArray(recent) ? recent : []
      const truncated = listing !== null && listing.truncated === true

      const openFolder = nextPath => {
        if (loading || openingPath !== null) return
        setSideOpen(false)
        void load(typeof nextPath === 'string' ? nextPath : '')
      }

      const chooseEntry = entry => {
        if (entry === null || entry === undefined) return
        if (loading || openingPath !== null) return
        if (entry.type === 'directory') {
          openFolder(entry.path)
          return
        }
        if (!entry.supported) {
          setActionError(t('unsupportedFile'))
          return
        }
        setActionError('')
        setSelected(entry.path)
        setFileName(entry.name)
      }

      const openEntry = entry => {
        if (entry === null || entry === undefined) return
        if (loading || openingPath !== null) return
        if (entry.type === 'directory') {
          openFolder(entry.path)
          return
        }
        if (!entry.supported) {
          setActionError(t('unsupportedFile'))
          return
        }
        openPathRef.current?.(entry.path)
      }

      const entryKeyDown = (event, entry) => {
        if (event.key === 'Enter') {
          event.preventDefault()
          openEntry(entry)
        }
      }

      const submitInput = value => {
        const typed = trimFileBrowserPath(value)
        if (typed === '') return
        if (loading || openingPath !== null) return
        setActionError('')
        const match = entries.find(entry => entry.path === typed)
          ?? entries.find(entry => String(entry.name ?? '').toLowerCase() === typed.toLowerCase())
        if (match !== undefined) {
          if (match.type === 'directory') {
            openFolder(match.path)
          } else if (match.supported) {
            openPathRef.current?.(match.path)
          } else {
            setActionError(t('unsupportedFile'))
          }
          return
        }
        const resolved = resolveFileBrowserPath(typed, baseDir, homeDir)
        if (resolved !== '') void load(resolved, { openOnFile: true })
      }

      const stepHistory = delta => {
        if (loading) return
        const state = historyRef.current
        const target = fileBrowserHistoryTarget(state, delta)
        if (target === null) return
        void (async () => {
          const ok = await load(target.path, { history: 'none' })
          if (!ok) return
          const latest = historyRef.current
          if (latest.index === state.index && latest.entries[target.index] === target.path) {
            writeHistory({ entries: latest.entries, index: target.index })
          }
        })()
      }

      const startAddressEdit = () => {
        setAddress(currentPath)
        setAddressEditing(true)
      }

      const stopAddressEdit = () => {
        refocusAddressRef.current = true
        setAddress(currentPath)
        setAddressEditing(false)
      }

      const onDialogKeyDown = event => {
        if (event.defaultPrevented) return
        if ((event.ctrlKey || event.metaKey) && !event.altKey && (event.key === 'l' || event.key === 'L')) {
          event.preventDefault()
          startAddressEdit()
        }
      }

      const clearSelection = () => {
        if (selected !== '') {
          const chosen = entries.find(entry => entry.path === selected)
          if (chosen !== undefined && fileName === chosen.name) setFileName('')
        }
        setSelected('')
        setActionError('')
      }

      const changeQuery = event => {
        setQuery(event.target.value)
        clearSelection()
      }

      const selectFilter = next => {
        setFilter(next)
        clearSelection()
      }

      const changeFilter = event => {
        selectFilter(event.target.value)
      }

      const changeView = next => {
        setView(next)
        writeStore('fileView', next)
      }

      const entryTitle = entry => {
        if (entry.type === 'directory') return `${entry.path}\n${t('sortHint')}`
        if (entry.type === 'file' && !entry.supported) return `${entry.path}\n${t('unsupportedFile')}`
        return entry.path
      }

      const banners = []
      if (openError !== '') banners.push({ key: 'open', text: openError })
      if (error !== '' && listing !== null) banners.push({ key: 'load', text: error })
      if (actionError !== '') banners.push({ key: 'action', text: actionError })

      const hasQuery = query.trim() !== ''
      const emptyText = entries.length === 0
        ? t('emptyFolder')
        : !hasQuery && filter === 'documents'
          ? t('noFiles')
          : t('noMatches')
      const showAllShortcut = filter === 'documents' && entries.length > 0 && visibleEntries.length === 0
        && !loading && openingPath === null
      let emptyBlock = null
      if (listing === null) {
        emptyBlock = loading
          ? h('div', { className: 'dsr-fb-empty' }, h(Spinner, null), h('span', null, t('loading')))
          : h('div', { className: 'dsr-fb-empty' },
            h(Icon, { name: 'alert', size: 22 }),
            h('span', null, error || t('loadFailed')),
            h('button', {
              type: 'button',
              className: 'dsr-btn',
              onClick: () => void load(path || defaultDir || homeDir || ''),
            }, h(Icon, { name: 'refresh', size: 12 }), t('refresh'))
          )
      } else if (visibleEntries.length === 0) {
        emptyBlock = h('div', { className: 'dsr-fb-empty' },
          h(Icon, { name: hasQuery || filter !== 'documents' ? 'search' : 'folder', size: 22 }),
          h('span', null, emptyText),
          showAllShortcut
            ? h('button', { type: 'button', className: 'dsr-btn', onClick: () => selectFilter('all') }, t('showAllFiles'))
            : null
        )
      }

      let content
      if (emptyBlock !== null) {
        content = emptyBlock
      } else if (view === 'grid') {
        content = h('div', { className: 'dsr-fb-grid' },
          visibleEntries.map(entry => {
            const isOpening = openingPath === entry.path
            const disabled = entry.type !== 'directory' && !entry.supported
            const icon = entry.type === 'directory'
              ? h('span', { className: 'dsr-fb-tile-icon is-folder', 'aria-hidden': true }, h(Icon, { name: 'folder', size: 34 }))
              : entry.supported
                ? h('span', { className: 'dsr-fb-tile-icon', 'aria-hidden': true }, h(FileBadge, { extension: entry.extension }))
                : h('span', { className: 'dsr-fb-tile-icon is-unsupported', 'aria-hidden': true }, h(Icon, { name: 'file', size: 30 }))
            return h('button', {
              type: 'button',
              key: entry.path,
              className: cls('dsr-fb-tile', selected === entry.path && 'is-selected', isOpening && 'is-busy'),
              onClick: () => chooseEntry(entry),
              onDoubleClick: entry.type === 'file' && entry.supported ? () => openEntry(entry) : undefined,
              onKeyDown: event => entryKeyDown(event, entry),
              disabled,
              'aria-disabled': loading || openingPath !== null ? true : undefined,
              'aria-pressed': entry.type === 'file' ? selected === entry.path : undefined,
              title: entryTitle(entry),
            }, icon,
            h('span', { className: 'dsr-fb-tile-name' }, entry.name),
            h('span', { className: 'dsr-fb-tile-meta' }, fileBrowserEntryMeta(entry, t)))
          })
        )
      } else {
        content = h('div', { className: 'dsr-fb-list' },
          h('div', { className: 'dsr-fb-list-head', 'aria-hidden': true },
            h('span', null, t('nameColumn')),
            h('span', null, t('typeColumn')),
            h('span', null, t('sizeColumn'))
          ),
          visibleEntries.map(entry => {
            const isOpening = openingPath === entry.path
            const disabled = entry.type !== 'directory' && !entry.supported
            return h('button', {
              type: 'button',
              key: entry.path,
              className: cls('dsr-fb-row', selected === entry.path && 'is-selected', isOpening && 'is-busy'),
              onClick: () => chooseEntry(entry),
              onDoubleClick: entry.type === 'file' && entry.supported ? () => openEntry(entry) : undefined,
              onKeyDown: event => entryKeyDown(event, entry),
              disabled,
              'aria-disabled': loading || openingPath !== null ? true : undefined,
              'aria-pressed': entry.type === 'file' ? selected === entry.path : undefined,
              title: entryTitle(entry),
            },
              h('span', { className: 'dsr-fb-row-name' },
                fileBrowserEntryBadge(entry),
                h('span', { className: 'dsr-fb-row-text' }, entry.name)
              ),
              h('span', { className: 'dsr-fb-row-type' }, fileBrowserEntryType(entry, t)),
              h('span', { className: 'dsr-fb-row-size' }, entry.type === 'file' && entry.size ? formatBytes(entry.size) : '')
            )
          })
        )
      }

      return h('div', { className: 'dsr-modal-layer', onMouseDown: event => { if (event.target === event.currentTarget) onClose() } },
        h('div', {
          ref: dialogRef,
          className: 'dsr-modal dsr-file-dialog',
          role: 'dialog',
          'aria-modal': 'true',
          'aria-labelledby': 'dsr-open-title',
          onKeyDown: onDialogKeyDown,
        },
          h('div', { className: 'dsr-modal-head' },
            h('div', { className: 'dsr-fb-heading' },
              h('span', { className: 'dsr-fb-heading-icon', 'aria-hidden': true }, h(Icon, { name: 'folder', size: 17 })),
              h('div', null,
                h('h2', { id: 'dsr-open-title' }, t('dialogTitle')),
                h('p', null, t('dialogHint'))
              )
            ),
            h('button', { type: 'button', className: 'dsr-icon-btn', onClick: onClose, title: t('close'), 'aria-label': t('close') }, h(Icon, { name: 'close', size: 16 }))
          ),
          h('div', { className: 'dsr-fb-toolbar' },
            h('button', {
              type: 'button',
              className: cls('dsr-icon-btn dsr-fb-side-toggle', sideOpen && 'is-active'),
              title: t('quickNav'),
              'aria-label': t('quickNav'),
              'aria-expanded': sideOpen,
              'aria-controls': 'dsr-fb-places',
              onClick: () => setSideOpen(value => !value),
            }, h(Icon, { name: 'panel', size: 15 })),
            h('div', { className: 'dsr-fb-nav' },
              h('button', {
                type: 'button',
                className: 'dsr-icon-btn',
                title: t('back'),
                'aria-label': t('back'),
                disabled: loading || history.index <= 0,
                onClick: () => stepHistory(-1),
              }, h(Icon, { name: 'back', size: 15 })),
              h('button', {
                type: 'button',
                className: 'dsr-icon-btn',
                title: t('forward'),
                'aria-label': t('forward'),
                disabled: loading || history.index < 0 || history.index >= history.entries.length - 1,
                onClick: () => stepHistory(1),
              }, h(Icon, { name: 'forward', size: 15 })),
              h('button', {
                type: 'button',
                className: 'dsr-icon-btn',
                title: t('up'),
                'aria-label': t('up'),
                disabled: loading || parent === null,
                onClick: () => { if (parent !== null) openFolder(parent) },
              }, h(Icon, { name: 'up', size: 15 }))
            ),
            h('div', { className: 'dsr-fb-address' },
              addressEditing
                ? h(React.Fragment, null,
                  h('input', {
                    ref: addressRef,
                    className: 'dsr-fb-address-input',
                    value: address,
                    onChange: event => setAddress(event.target.value),
                    onKeyDown: event => {
                      if (event.key === 'Enter') {
                        event.preventDefault()
                        submitInput(address)
                      } else if (event.key === 'Escape') {
                        event.preventDefault()
                        event.stopPropagation()
                        stopAddressEdit()
                      }
                    },
                    placeholder: t('pathPlaceholder'),
                    'aria-label': t('pathPlaceholder'),
                    spellCheck: false,
                  }),
                  h('button', { type: 'button', className: 'dsr-btn dsr-fb-go', onClick: () => submitInput(address) }, t('openPath'))
                )
                : h(React.Fragment, null,
                  h('div', { ref: crumbsRef, className: 'dsr-fb-crumbs' },
                    crumbs.length === 0
                      ? h('span', { className: 'dsr-fb-crumbs-empty' }, currentPath)
                      : crumbs.map((crumb, index) => h(React.Fragment, { key: crumb.path },
                        index > 0 ? h(Icon, { name: 'chevron', size: 10 }) : null,
                        h('button', {
                          type: 'button',
                          className: cls('dsr-fb-crumb', index === crumbs.length - 1 && 'is-current'),
                          title: crumb.path,
                          onClick: () => openFolder(crumb.path),
                        }, crumb.name)
                      ))
                  ),
                  h('button', {
                    ref: editPathRef,
                    type: 'button',
                    className: 'dsr-fb-address-edit',
                    title: `${t('editPath')} (Ctrl/⌘+L)`,
                    'aria-label': t('editPath'),
                    onClick: startAddressEdit,
                  }, h(Icon, { name: 'edit', size: 12 }))
                )
            ),
            h('div', { className: 'dsr-fb-search', role: 'search' },
              h(Icon, { name: 'search', size: 13 }),
              h('input', {
                ref: searchRef,
                value: query,
                onChange: changeQuery,
                placeholder: t('searchFolderPlaceholder'),
                'aria-label': t('searchFolderPlaceholder'),
                spellCheck: false,
                onKeyDown: event => {
                  if (event.key === 'Escape' && query !== '') {
                    event.preventDefault()
                    event.stopPropagation()
                    setQuery('')
                    clearSelection()
                  }
                },
              }),
              query !== ''
                ? h('button', {
                  type: 'button',
                  className: 'dsr-fb-search-clear',
                  title: t('clearSearch'),
                  'aria-label': t('clearSearch'),
                  onClick: () => { setQuery(''); clearSelection(); searchRef.current?.focus() },
                }, h(Icon, { name: 'close', size: 10 }))
                : null
            ),
            h('div', { className: 'dsr-fb-view dsr-seg', role: 'group', 'aria-label': t('viewMode') },
              h('button', {
                type: 'button',
                className: cls('dsr-seg-btn', view === 'grid' && 'on'),
                title: t('viewGrid'),
                'aria-label': t('viewGrid'),
                'aria-pressed': view === 'grid',
                onClick: () => changeView('grid'),
              }, h(Icon, { name: 'grid', size: 14 })),
              h('button', {
                type: 'button',
                className: cls('dsr-seg-btn', view === 'list' && 'on'),
                title: t('viewList'),
                'aria-label': t('viewList'),
                'aria-pressed': view === 'list',
                onClick: () => changeView('list'),
              }, h(Icon, { name: 'list', size: 14 }))
            ),
            h('button', {
              type: 'button',
              className: 'dsr-icon-btn',
              title: t('refresh'),
              'aria-label': t('refresh'),
              disabled: loading || currentPath === '',
              onClick: () => { if (currentPath !== '') void load(currentPath) },
            }, h(Icon, { name: 'refresh', size: 15 }))
          ),
          h('div', { className: cls('dsr-fb-body', sideOpen && 'is-side-open') },
            h('aside', { id: 'dsr-fb-places', className: 'dsr-fb-side' },
              h('div', { className: 'dsr-fb-side-section' },
                h('p', { className: 'dsr-side-label' }, t('quickNav')),
                h('div', { className: 'dsr-fb-side-list' },
                  h('button', {
                    type: 'button',
                    className: cls('dsr-fb-side-item', homeDir !== '' && path === homeDir && 'is-active'),
                    title: homeDir,
                    onClick: () => openFolder(homeDir),
                  }, h(Icon, { name: 'home', size: 14 }), h('span', { className: 'dsr-fb-side-text' }, t('home'))),
                  safePlaces.map(place => {
                    const meta = FILE_BROWSER_PLACES[place?.id]
                    if (meta === undefined || typeof place.path !== 'string') return null
                    return h('button', {
                      type: 'button',
                      key: `place:${place.id}`,
                      className: cls('dsr-fb-side-item', path === place.path && 'is-active'),
                      title: place.path,
                      onClick: () => openFolder(place.path),
                    }, h(Icon, { name: meta.icon, size: 14 }), h('span', { className: 'dsr-fb-side-text' }, t(meta.label)))
                  })
                )
              ),
              h('div', { className: 'dsr-fb-side-section' },
                h('p', { className: 'dsr-side-label' }, t('workspace')),
                h('div', { className: 'dsr-fb-side-list' },
                  safeWorkspaces.length === 0
                    ? h('button', {
                      type: 'button',
                      className: 'dsr-fb-side-item',
                      onClick: () => openFolder(defaultDir),
                    }, h(Icon, { name: 'folder', size: 14 }), h('span', { className: 'dsr-fb-side-text' }, t('workspace')))
                    : safeWorkspaces.slice(0, 5).map(workspace => h('button', {
                      type: 'button',
                      key: workspace.path,
                      className: cls('dsr-fb-side-item', path === workspace.path && 'is-active'),
                      title: workspace.path,
                      onClick: () => openFolder(workspace.path),
                    }, h(Icon, { name: 'folder', size: 14 }), h('span', { className: 'dsr-fb-side-text' }, workspace.title || pathName(workspace.path))))
                )
              ),
              h('div', { className: 'dsr-fb-side-section' },
                h('p', { className: 'dsr-side-label' }, t('recent')),
                h('div', { className: 'dsr-fb-side-list' },
                  safeRecent.length === 0
                    ? h('div', { className: 'dsr-fb-side-empty' }, t('noRecent'))
                    : safeRecent.map(entry => h('button', {
                      type: 'button',
                      key: entry.path,
                      className: 'dsr-fb-side-item',
                      title: entry.path,
                      onClick: () => openPathRef.current?.(entry.path),
                    }, h(FileBadge, { extension: entry.extension }), h('span', { className: 'dsr-fb-side-text' }, entry.name)))
                )
              )
            ),
            h('div', { className: 'dsr-fb-main' },
              banners.length > 0 || truncated
                ? h('div', { className: 'dsr-fb-banners' },
                  banners.map(banner => h('div', { key: banner.key, className: 'dsr-fb-banner', role: 'alert' },
                    h(Icon, { name: 'alert', size: 12 }),
                    h('span', null, banner.text)
                  )),
                  truncated
                    ? h('div', { className: 'dsr-fb-banner is-note' },
                      h(Icon, { name: 'info', size: 12 }),
                      h('span', null, t('truncatedList'))
                    )
                    : null
                )
                : null,
              h('div', {
                className: cls('dsr-fb-results', (loading || openingPath !== null) && 'is-loading'),
                'aria-busy': loading || openingPath !== null,
              },
                content,
                loading && listing !== null
                  ? h('div', { className: 'dsr-fb-loading' }, h(Spinner, null), h('span', null, t('loading')))
                  : null
              )
            )
          ),
          h('div', { className: 'dsr-fb-foot' },
            h('div', { className: 'dsr-fb-fields' },
              h('label', { className: 'dsr-fb-field dsr-fb-name-field' },
                h('span', null, t('fileName')),
                h('input', {
                  ref: fileNameRef,
                  value: fileName,
                  onChange: event => { setFileName(event.target.value); setActionError('') },
                  onKeyDown: event => {
                    if (event.key === 'Enter') {
                      event.preventDefault()
                      submitInput(fileName)
                    }
                  },
                  placeholder: t('fileNamePlaceholder'),
                  'aria-label': t('fileName'),
                  spellCheck: false,
                })
              ),
              h('label', { className: 'dsr-fb-field dsr-fb-type-field' },
                h('span', null, t('fileType')),
                h('select', {
                  value: filter,
                  onChange: changeFilter,
                  'aria-label': t('fileType'),
                }, FILE_BROWSER_FILTERS.map(group => h('option', { key: group.id, value: group.id }, t(group.label))))
              )
            ),
            h('div', { className: 'dsr-fb-foot-actions' },
              h('span', { className: 'dsr-fb-supported' }, t('supported')),
              openingPath !== null
                ? h('span', { className: 'dsr-fb-opening' }, h(Spinner, null), t('loadingDoc'))
                : null,
              h('span', { className: 'dsr-fb-foot-spacer' }),
              h('button', { type: 'button', className: 'dsr-btn', onClick: onClose }, t('cancel')),
              h('button', {
                type: 'button',
                className: 'dsr-btn dsr-btn-primary',
                title: t('openDoc'),
                disabled: fileName.trim() === '' || openingPath !== null || loading,
                onClick: () => submitInput(fileName),
              }, t('open'))
            )
          )
        )
      )
    }

    // ── side panel: Q&A ──────────────────────────────────────────────────────

    // ── model reasoning and injected context ─────────────────────────────────

    function modeNameFor(mode, t) {
      if (mode === 'reread') return t('modeReread')
      if (mode === 'translate') return t('translation')
      if (mode === 'overview') return t('tocOverview')
      return t('modeLearn')
    }

    function localNumber(value) {
      const number = Number(value)
      return Number.isFinite(number) ? number.toLocaleString() : '0'
    }

    // Reasoning can be long; keep enough for inspection without letting one
    // answer exhaust the localStorage quota used for chat history.
    const REASONING_LIMIT = 40_000

    function appendReasoning(previous, chunk) {
      const value = typeof previous === 'string' ? previous : ''
      if (typeof chunk !== 'string' || chunk === '' || value.length >= REASONING_LIMIT) return value
      return value + chunk.slice(0, REASONING_LIMIT - value.length)
    }

    function ReasoningBlock({ text, pending, t, onToast }) {
      const value = typeof text === 'string' ? text : ''
      const [open, setOpen] = useState(false)
      if (value === '') return null
      const copy = () => {
        void copyText(value).then(ok => onToast?.(ok ? t('reasoningCopied') : t('copyFailed')))
      }
      return h('div', { className: 'dsr-fold dsr-reasoning' },
        h('button', {
          type: 'button',
          className: cls('dsr-fold-head', open && 'is-open'),
          'aria-expanded': open,
          onClick: () => setOpen(current => !current),
        },
          h(Icon, { name: 'spark', size: 12 }),
          h('span', { className: 'dsr-fold-title' }, pending ? t('reasoningStreaming') : t('reasoningTitle')),
          h('span', { className: 'dsr-fold-meta' }, tr(t, 'reasoningChars', { n: localNumber(value.length) })),
          h('span', { className: 'dsr-fold-caret' }, h(Icon, { name: 'chevron', size: 11 }))
        ),
        open
          ? h('div', { className: 'dsr-fold-body' },
            h('div', { className: 'dsr-reasoning-body' }, value),
            h('div', { className: 'dsr-fold-actions' },
              h('button', { type: 'button', className: 'dsr-mini-btn', onClick: copy },
                h(Icon, { name: 'copy', size: 12 }), t('reasoningCopy'))
            )
          )
          : null
      )
    }

    const CONTEXT_STATUS = {
      streaming: 'contextStatusStreaming',
      done: 'contextStatusDone',
      error: 'contextStatusError',
      aborted: 'contextStatusAborted',
    }

    function contextImageLabel(image, t) {
      const page = Number(image.page) || 0
      const base = image.kind === 'crop' ? tr(t, 'contextImageCrop', { n: page }) : tr(t, 'contextImagePage', { n: page })
      return image.current ? `${base} · ${t('contextImageCurrent')}` : base
    }

    function ContextBlock({ docId, contextId, t, onToast, compact, live }) {
      const [open, setOpen] = useState(false)
      const [data, setData] = useState(null)
      const [error, setError] = useState('')
      const [loading, setLoading] = useState(false)
      const [attempt, setAttempt] = useState(0)
      const [tab, setTab] = useState('prompt')
      const refreshed = useRef(false)

      useEffect(() => {
        setData(null)
        setError('')
        setAttempt(0)
        refreshed.current = false
      }, [contextId])

      useEffect(() => {
        if (!open || data !== null || error !== '') return undefined
        let alive = true
        setLoading(true)
        void apiGet(contextQuery(docId, contextId))
          .then(body => {
            if (!alive) return
            if (body?.entry === null || typeof body?.entry !== 'object') throw new Error(t('contextMissing'))
            setData(body.entry)
          })
          .catch(problem => {
            if (alive) setError(problem instanceof Error ? problem.message : String(problem))
          })
          .finally(() => {
            if (alive) setLoading(false)
          })
        return () => { alive = false }
      }, [open, data, error, attempt, docId, contextId, t])

      useEffect(() => {
        if (!open || live === true || data === null || data.status !== 'streaming' || refreshed.current) return
        // The answer finished while the panel was open: reload the record so
        // status, duration and usage reflect the settled request. Only once,
        // so a stale Host record cannot cause a fetch loop.
        refreshed.current = true
        setData(null)
        setError('')
        setAttempt(value => value + 1)
      }, [open, live, data])

      if (typeof contextId !== 'string' || contextId === '') return null

      const rows = []
      const push = (label, value) => {
        if (value === undefined || value === null || String(value) === '') return
        rows.push([label, String(value)])
      }
      if (data !== null) {
        const notes = data.notes ?? {}
        const stats = data.stats ?? {}
        const listSeparator = t('source') === 'Source' ? ', ' : '、'
        push(t('contextKind'), data.mode === 'overview'
          ? t('tocOverview')
          : data.kind === 'translate' ? t('translation') : t('chat'))
        push(t('contextMode'), modeNameFor(data.mode, t))
        push(t('contextModel'), `${data.provider || '—'} / ${data.model || '—'}`)
        push(t('contextPosition'), notes.anchorLabel || '—')
        if (notes.targetLanguage) push(t('targetLanguage'), notes.targetLanguage)
        push(t('contextImages'), data.images.length > 0
          ? `${data.images.length} · ${[...new Set(data.images.map(image => image.page))].map(page => tr(t, 'pageShort', { n: page })).join(listSeparator)}`
          : t('contextNoImages'))
        push(t('contextChars'), tr(t, 'chars', { n: localNumber(stats.contextChars) }))
        push(t('contextTokens'), `≈ ${localNumber(stats.estimatedTokens)} tokens`)
        if (Array.isArray(data.calls)) push(t('contextCallCount'), data.calls.length)
        if (Number(notes.inputBudgetTokens) > 0) push(t('contextInputBudget'), `${localNumber(notes.inputBudgetTokens)} tokens`)
        push(t('contextHistory'), Number(notes.historyChars) > 0 ? tr(t, 'chars', { n: localNumber(notes.historyChars) }) : '—')
        if (data.kind === 'ask' && data.mode !== 'overview') push(t('contextTrimmed'), notes.trimmed ? t('contextYes') : t('contextNo'))
        if (data.kind === 'ask' && data.mode !== 'overview') push(t('contextBrief'), notes.briefInjected ? t('contextOverviewInjected') : t('contextOverviewNo'))
        if (Array.isArray(notes.references) && notes.references.length > 0) {
          push(t('referenceLabel'), notes.references
            .map(reference => `${reference.id}《${reference.title || ''}》${reference.error ? ' ⚠' : ''}`)
            .join(listSeparator))
        }
        if (Array.isArray(notes.plannedPages) && notes.plannedPages.length > 0) {
          push(t('contextPlanned'), notes.plannedPages.map(page => tr(t, 'pageShort', { n: page })).join(listSeparator))
        }
        push(t('contextStatus'), t(CONTEXT_STATUS[data.status] ?? 'contextStatusDone'))
        push(t('contextDuration'), data.durationMs > 0 ? `${(data.durationMs / 1000).toFixed(1)} s` : '—')
        if (data.usage !== null && typeof data.usage === 'object') {
          const usage = []
          if (Number.isFinite(Number(data.usage.inputTokens))) usage.push(`${t('usageInput')} ${localNumber(data.usage.inputTokens)}`)
          if (Number.isFinite(Number(data.usage.outputTokens))) usage.push(`${t('usageOutput')} ${localNumber(data.usage.outputTokens)}`)
          if (Number.isFinite(Number(data.usage.reasoningTokens))) usage.push(`${t('usageReasoning')} ${localNumber(data.usage.reasoningTokens)}`)
          push(t('contextUsage'), usage.join(' · '))
        }
      }

      const copyAll = () => {
        if (data === null) return
        const text = `# ${t('contextSystem')}\n${data.system}\n\n# ${t('contextUser')}\n${data.prompt}\n\n# ${t('contextReading')}\n${JSON.stringify(data.reading ?? [], null, 2)}\n\n# ${t('contextCalls')}\n${JSON.stringify(data.calls ?? [], null, 2)}`
        void copyText(text).then(ok => onToast?.(ok ? t('contextCopied') : t('copyFailed')))
      }

      return h('div', { className: cls('dsr-fold dsr-context', compact && 'is-compact') },
        h('button', {
          type: 'button',
          className: cls('dsr-fold-head', open && 'is-open'),
          'aria-expanded': open,
          onClick: () => setOpen(current => !current),
        },
          h(Icon, { name: 'code', size: 12 }),
          h('span', { className: 'dsr-fold-title' }, open ? t('contextHide') : t('contextShow')),
          data !== null
            ? h('span', { className: 'dsr-fold-meta' }, `≈ ${localNumber(data.stats?.estimatedTokens)} tokens`)
            : null,
          h('span', { className: 'dsr-fold-caret' }, h(Icon, { name: 'chevron', size: 11 }))
        ),
        open
          ? h('div', { className: 'dsr-fold-body' },
            loading ? h('div', { className: 'dsr-ctx-note' }, h(Spinner, null), t('contextLoading')) : null,
            error !== ''
              ? h('div', { className: 'dsr-ctx-note dsr-ctx-error' },
                h('span', null, error),
                h('button', {
                  type: 'button',
                  className: 'dsr-mini-btn',
                  onClick: () => {
                    setError('')
                    setAttempt(value => value + 1)
                  },
                }, t('retry'))
              )
              : null,
            data !== null
              ? h(React.Fragment, null,
                h('div', { className: 'dsr-ctx-section-title' }, t('contextSummary')),
                h('div', { className: 'dsr-ctx-grid' },
                  rows.map(([label, value]) => h(React.Fragment, { key: label },
                    h('span', { className: 'dsr-ctx-label' }, label),
                    h('span', { className: 'dsr-ctx-value', title: value }, value)
                  ))
                ),
                h('div', { className: 'dsr-ctx-section-title' }, t('contextImages')),
                data.images.length === 0
                  ? h('div', { className: 'dsr-ctx-note' }, t('contextNoImages'))
                  : h('div', { className: 'dsr-ctx-images' },
                    data.images.map(image => {
                      const label = contextImageLabel(image, t)
                      return h('a', {
                        key: image.index,
                        className: 'dsr-ctx-image',
                        href: contextPath(docId, contextId, image.index),
                        target: '_blank',
                        rel: 'noreferrer',
                        title: label,
                      },
                        h('img', { src: contextPath(docId, contextId, image.index, 420), alt: label, loading: 'lazy' }),
                        h('span', { className: 'dsr-ctx-image-label' }, label),
                        image.width > 0 && image.height > 0
                          ? h('span', { className: 'dsr-ctx-image-meta' }, `${image.width}×${image.height} · ${formatBytes(image.bytes)}`)
                          : null
                      )
                    })
                  ),
                h('div', { className: 'dsr-ctx-tabs', role: 'tablist' },
                  h('button', {
                    type: 'button',
                    role: 'tab',
                    'aria-selected': tab === 'prompt',
                    className: cls('dsr-ctx-tab', tab === 'prompt' && 'on'),
                    onClick: () => setTab('prompt'),
                  }, t('contextUser')),
                  h('button', {
                    type: 'button',
                    role: 'tab',
                    'aria-selected': tab === 'system',
                    className: cls('dsr-ctx-tab', tab === 'system' && 'on'),
                    onClick: () => setTab('system'),
                  }, t('contextSystem')),
                  ...[['reading', 'contextReading'], ['calls', 'contextCalls']].map(([key, label]) => h('button', {
                    key,
                    type: 'button',
                    role: 'tab',
                    'aria-selected': tab === key,
                    className: cls('dsr-ctx-tab', tab === key && 'on'),
                    onClick: () => setTab(key),
                  }, t(label)))
                ),
                h('pre', { className: 'dsr-ctx-text', role: 'tabpanel' },
                  tab === 'calls' || tab === 'reading'
                    ? JSON.stringify(data[tab] ?? [], null, 2)
                    : tab === 'system' ? data.system : data.prompt),
                h('div', { className: 'dsr-fold-actions' },
                  h('button', { type: 'button', className: 'dsr-mini-btn', onClick: copyAll },
                    h(Icon, { name: 'copy', size: 12 }), t('contextCopyAll'))
                )
              )
              : null
          )
          : null
      )
    }

    function UsagePanel({ t, messages, modelSelection }) {
      const [open, setOpen] = useState(false)
      const [data, setData] = useState(null)
      const [error, setError] = useState('')
      const [loading, setLoading] = useState(false)
      const [attempt, setAttempt] = useState(0)
      const areaRef = useRef(null)
      const triggerRef = useRef(null)
      const card = useFloatingCard('usage', {
        open,
        minWidth: 280,
        minHeight: 180,
        initial: () => {
          const anchor = triggerRef.current?.getBoundingClientRect()
          const width = Math.min(380, window.innerWidth - 24)
          const height = Math.min(440, Math.max(240, window.innerHeight - 120))
          const top = anchor?.top ?? window.innerHeight - 60
          const right = anchor?.right ?? window.innerWidth
          return { x: right - width - 12, y: top - height - 6, width, height }
        },
      })
      const totals = useMemo(() => usageTotals(messages), [messages])
      const provider = modelSelection?.provider ?? ''
      const model = modelSelection?.model ?? ''

      useEffect(() => {
        if (!open) return undefined
        const outside = event => { if (!areaRef.current?.contains(event.target)) setOpen(false) }
        const escape = event => {
          if (event.key !== 'Escape') return
          event.stopPropagation()
          setOpen(false)
          triggerRef.current?.focus({ preventScroll: true })
        }
        document.addEventListener('pointerdown', outside, true)
        window.addEventListener('keydown', escape, true)
        return () => {
          document.removeEventListener('pointerdown', outside, true)
          window.removeEventListener('keydown', escape, true)
        }
      }, [open])

      useEffect(() => {
        if (!open) return undefined
        let alive = true
        const query = new URLSearchParams()
        if (provider !== '') query.set('provider', provider)
        if (model !== '') query.set('model', model)
        setLoading(true)
        setError('')
        void apiGet(`/usage?${query.toString()}`, { signal: AbortSignal.timeout(12000) })
          .then(body => { if (alive) setData(body) })
          .catch(problem => { if (alive) setError(problem instanceof Error ? problem.message : String(problem)) })
          .finally(() => { if (alive) setLoading(false) })
        return () => { alive = false }
      }, [open, provider, model, attempt])

      const trigger = totals.answers > 0
        ? tr(t, 'usageShort', { n: formatTokens(totals.totalTokens) })
        : t('usageNoRecord')
      const account = data?.account
      const limits = data?.limits ?? {}
      const accountText = account === null || account === undefined
        ? ''
        : account.available
          ? [
            `${t('usageRecharge')} ${(account.wallets ?? []).map(formatWallet).join(' · ') || '—'}`,
            (account.bonusWallets ?? []).some(wallet => Number(wallet.balance) > 0)
              ? `${t('usageBonus')} ${(account.bonusWallets ?? []).filter(wallet => Number(wallet.balance) > 0).map(formatWallet).join(' · ')}`
              : '',
          ].filter(Boolean).join(' · ')
          : account.reason === 'signed-out' ? t('usageSignedOut') : t('usageUnavailable')
      const quotaRows = []
      if (data !== null && data.model != null) {
        quotaRows.push([t('usageModel'), `${data.model.name || data.model.model}${data.model.provider ? ` · ${data.model.provider}` : ''}`])
      }
      if (Number(limits.contextWindow) > 0) quotaRows.push([t('usageContextWindow'), `${localNumber(limits.contextWindow)} tokens`])
      if (Number(limits.inputBudget) > 0) quotaRows.push([t('usageInputBudget'), `${localNumber(limits.inputBudget)} tokens`])
      if (Number(limits.answerBudget) > 0) quotaRows.push([t('usageAnswerBudget'), `${localNumber(limits.answerBudget)} tokens`])
      if (Number(limits.readingTotalTokens) > 0) quotaRows.push([t('usageQuestionBudget'), `${localNumber(limits.readingTotalTokens)} tokens`])
      if (Number(limits.readingMaxRounds) > 0) {
        quotaRows.push([t('usageReading'), tr(t, 'usageReadingValue', {
          rounds: limits.readingMaxRounds, calls: limits.readingMaxCallsPerRound,
          pages: limits.readingMaxPages, units: limits.readingMaxUnitsPerCall,
        })])
      }
      if (Number(limits.maxReferenceDocs) > 0) {
        quotaRows.push([t('usageReference'), tr(t, 'usageReferenceValue', {
          refs: limits.maxReferenceDocs, chars: localNumber(limits.referenceContextChars),
          images: limits.maxVisionPages,
        })])
      }

      return h('div', { className: 'dsr-usage-bar', ref: areaRef },
        h('button', {
          ref: triggerRef,
          type: 'button',
          className: cls('dsr-usage-trigger', open && 'is-open'),
          'aria-expanded': open,
          'aria-haspopup': 'dialog',
          title: t('usageOpen'),
          onClick: () => setOpen(value => !value),
        },
          h(Icon, { name: 'gauge', size: 11 }),
          h('span', { className: 'dsr-usage-trigger-text' }, trigger),
          totals.answers > 0 ? h('span', { className: 'dsr-usage-count' }, tr(t, 'usageRequests', { n: totals.answers })) : null,
          h(Icon, { name: 'chevron', size: 9 })
        ),
        open
          ? h('div', { className: 'dsr-usage-pop', role: 'dialog', 'aria-label': t('usageTitle'), style: { ...card.style, right: 'auto', bottom: 'auto', maxHeight: 'none' } },
            h('div', { className: 'dsr-usage-head', ...card.moveProps },
              h('span', null, h(Icon, { name: 'gauge', size: 12 }), t('usageTitle')),
              h('button', {
                type: 'button',
                className: 'dsr-mini-btn',
                title: t('usageRefresh'),
                'aria-label': t('usageRefresh'),
                disabled: loading,
                onClick: () => setAttempt(value => value + 1),
              }, h(Icon, { name: 'refresh', size: 11 })),
              h(CardGrip, null)
            ),
            h('div', { className: 'dsr-usage-body' },
            h('div', { className: 'dsr-usage-section' }, t('usageConversation')),
            totals.answers === 0
              ? h('div', { className: 'dsr-usage-note' }, t('usageNoRecord'))
              : h(React.Fragment, null,
                h('div', { className: 'dsr-usage-grid' },
                  h('span', { className: 'dsr-usage-label' }, t('usageTotal')),
                  h('span', { className: 'dsr-usage-value' }, tr(t, 'usageTokens', { n: localNumber(totals.totalTokens) })),
                  h('span', { className: 'dsr-usage-label' }, t('usageInput')),
                  h('span', { className: 'dsr-usage-value' }, tr(t, 'usageTokens', { n: localNumber(totals.inputTokens) })),
                  h('span', { className: 'dsr-usage-label' }, t('usageOutput')),
                  h('span', { className: 'dsr-usage-value' }, tr(t, 'usageTokens', { n: localNumber(totals.outputTokens) })),
                  totals.reasoningTokens > 0
                    ? h(React.Fragment, null,
                      h('span', { className: 'dsr-usage-label' }, t('usageReasoning')),
                      h('span', { className: 'dsr-usage-value' }, tr(t, 'usageTokens', { n: localNumber(totals.reasoningTokens) })))
                    : null,
                  totals.cacheReadTokens + totals.cacheWriteTokens > 0
                    ? h(React.Fragment, null,
                      h('span', { className: 'dsr-usage-label' }, t('usageCache')),
                      h('span', { className: 'dsr-usage-value' }, tr(t, 'usageCacheValue', {
                        read: localNumber(totals.cacheReadTokens), write: localNumber(totals.cacheWriteTokens),
                      })))
                    : null,
                  h('span', { className: 'dsr-usage-label' }, t('usageAnswers')),
                  h('span', { className: 'dsr-usage-value' }, String(totals.answers)),
                  totals.latest
                    ? h(React.Fragment, null,
                      h('span', { className: 'dsr-usage-label' }, t('usageLatest')),
                      h('span', { className: 'dsr-usage-value' }, tr(t, 'usageTokens', { n: localNumber(totals.latest.total) })))
                    : null
                )
              ),
            h('div', { className: 'dsr-usage-section' }, t('usageQuota')),
            loading && data === null ? h('div', { className: 'dsr-usage-note' }, t('usageLoading')) : null,
            error !== ''
              ? h('div', { className: 'dsr-usage-note dsr-usage-error' },
                h('span', null, `${t('usageFailed')}: ${error}`),
                h('button', { type: 'button', className: 'dsr-mini-btn', onClick: () => setAttempt(value => value + 1) }, t('retry')))
              : null,
            data !== null
              ? h(React.Fragment, null,
                h('div', { className: 'dsr-usage-grid' },
                  h('span', { className: 'dsr-usage-label' }, t('usageAccount')),
                  h('span', { className: 'dsr-usage-value' }, accountText || '—'),
                  quotaRows.map(([label, value]) => h(React.Fragment, { key: label },
                    h('span', { className: 'dsr-usage-label' }, label),
                    h('span', { className: 'dsr-usage-value' }, value)
                  ))
                ),
                account?.links?.usageUrl || account?.links?.topUpUrl
                  ? h('div', { className: 'dsr-usage-links' },
                    account.links?.usageUrl
                      ? h('a', { href: account.links.usageUrl, target: '_blank', rel: 'noreferrer' }, t('usageUsageLink'), h(Icon, { name: 'external', size: 10 }))
                      : null,
                    account.links?.topUpUrl
                      ? h('a', { href: account.links.topUpUrl, target: '_blank', rel: 'noreferrer' }, t('usageTopUp'), h(Icon, { name: 'external', size: 10 }))
                      : null)
                  : null
              )
              : null,
            h('p', { className: 'dsr-usage-note' }, t('usageNote')),
            ),
            h(CardResizeHandles, { card })
          )
          : null
      )
    }

    function ReadingLog({ entries, t, onReadPage }) {
      if (!Array.isArray(entries) || entries.length === 0) return null
      return h('details', { className: 'dsr-fold' },
        h('summary', { className: 'dsr-fold-head' },
          h('span', { className: 'dsr-fold-title' }, t('contextReading')),
          h('span', { className: 'dsr-fold-meta' }, entries.length)),
        h('div', { className: 'dsr-fold-body' }, entries.slice(-12).map((entry, index) => {
          const pages = [...new Set((Array.isArray(entry.pages) ? entry.pages : []).map(Number).filter(page => Number.isInteger(page) && page > 0))]
          const actionKey = { document_outline: 'readingOutline', document_search: 'readingSearch', document_read: 'readingRead' }[entry.action]
          return h('div', { key: entry.id ?? index, style: { marginBottom: 10 } },
            h('div', { className: 'dsr-ctx-section-title' },
              `${index + 1}. ${actionKey ? t(actionKey) : entry.action || t('readingAction')}${entry.document ? ' · ' + entry.document : ''}`,
              entry.status ? ` · ${t(CONTEXT_STATUS[entry.status] ?? 'contextStatusStreaming')}` : '',
              Number(entry.durationMs) > 0 ? ` · ${(entry.durationMs / 1000).toFixed(1)} s` : ''),
            entry.reason ? h('div', { style: { whiteSpace: 'pre-wrap' } }, `${t('readingReason')}: ${entry.reason}`) : null,
            entry.summary ? h('div', { style: { whiteSpace: 'pre-wrap' } }, `${t('readingSummary')}: ${entry.summary}`) : null,
            entry.error ? h('div', { className: 'dsr-error-box' }, String(entry.error)) : null,
            h('div', { className: 'dsr-fold-actions', style: { flexWrap: 'wrap', justifyContent: 'flex-start' } }, pages.map(page => h('button', {
              key: page,
              type: 'button',
              className: 'dsr-mini-btn',
              onClick: () => onReadPage?.(page, entry.locations?.find(location => Number(location.page) === page)?.blockId),
            }, tr(t, 'pageShort', { n: page }))))
          )
        }))
      )
    }

    function RegionShot({ docId, pdfPage, crop, pixelWidth = 480, className }) {
      const canvasRef = useRef(null)
      const pdfNight = React.useContext(PdfNightContext)
      const [state, setState] = useState('loading')
      useEffect(() => {
        const page = Number(pdfPage)
        if (typeof docId !== 'string' || docId === '' || !Number.isInteger(page) || page < 1 || crop === null || typeof crop !== 'object') {
          setState('failed')
          return undefined
        }
        let cancelled = false
        setState('loading')
        const image = new Image()
        image.onload = () => {
          if (cancelled) return
          const canvas = canvasRef.current
          const context = canvas?.getContext?.('2d')
          if (!canvas || !context || image.naturalWidth === 0 || image.naturalHeight === 0) { setState('failed'); return }
          const x = Math.min(Math.max(Number(crop.x) || 0, 0), 1)
          const y = Math.min(Math.max(Number(crop.y) || 0, 0), 1)
          const width = Math.min(Math.max(Number(crop.width) || 0, 0.001), 1 - x)
          const height = Math.min(Math.max(Number(crop.height) || 0, 0.001), 1 - y)
          const sourceWidth = Math.max(1, width * image.naturalWidth)
          const sourceHeight = Math.max(1, height * image.naturalHeight)
          const outputWidth = Math.max(1, Math.round(pixelWidth))
          const outputHeight = Math.max(1, Math.round(outputWidth * sourceHeight / sourceWidth))
          canvas.width = outputWidth
          canvas.height = outputHeight
          context.imageSmoothingQuality = 'high'
          context.filter = pdfNight ? PDF_NIGHT_FILTER : 'none'
          context.drawImage(image, x * image.naturalWidth, y * image.naturalHeight, sourceWidth, sourceHeight, 0, 0, outputWidth, outputHeight)
          context.filter = 'none'
          setState('ready')
        }
        image.onerror = () => { if (!cancelled) setState('failed') }
        const requestWidth = Math.max(900, Math.min(1800, Math.round(pixelWidth * 1.6)))
        image.src = `${APP_BASE}/page?id=${encodeURIComponent(docId)}&n=${encodeURIComponent(page)}&w=${requestWidth}`
        return () => {
          cancelled = true
          image.onload = null
          image.onerror = null
        }
      }, [docId, pdfPage, crop, pixelWidth, pdfNight])
      if (state === 'failed') return h('span', { className: cls('dsr-region-shot', 'is-failed', className) }, h(Icon, { name: 'alert', size: 12 }))
      return h('span', { className: cls('dsr-region-shot', state !== 'ready' && 'is-loading', className) },
        h('canvas', { ref: canvasRef, 'aria-hidden': true }))
    }

    function QuoteImage({ docId, quote, t, onOpen }) {
      const anchorRef = useRef(null)
      const [hover, setHover] = useState(null)
      const show = () => {
        const rect = anchorRef.current?.getBoundingClientRect()
        if (!rect) return
        const width = Math.max(240, Math.min(420, window.innerWidth - 32))
        const height = Math.min(640, Math.round(window.innerHeight * 0.7))
        const left = rect.left > width + 24
          ? rect.left - width - 10
          : rect.right + width + 10 <= window.innerWidth
            ? rect.right + 10
            : Math.max(8, Math.min(rect.left, window.innerWidth - width - 8))
        setHover({
          left,
          top: Math.max(8, Math.min(rect.top, window.innerHeight - height - 8)),
          width,
        })
      }
      const hide = () => setHover(null)
      useEffect(() => {
        if (hover === null) return undefined
        const dismiss = () => setHover(null)
        window.addEventListener('scroll', dismiss, true)
        window.addEventListener('resize', dismiss)
        return () => {
          window.removeEventListener('scroll', dismiss, true)
          window.removeEventListener('resize', dismiss)
        }
      }, [hover !== null])
      return h(React.Fragment, null,
        h('button', {
          ref: anchorRef,
          type: 'button',
          className: 'dsr-quote-thumb',
          title: t('quoteImageHint'),
          'aria-label': t('quoteFull'),
          onMouseEnter: show,
          onMouseLeave: hide,
          onFocus: show,
          onBlur: hide,
          onClick: () => onOpen?.({ docId, pdfPage: quote.pdfPage, crop: quote.crop }),
        }, h(RegionShot, { docId, pdfPage: quote.pdfPage, crop: quote.crop, pixelWidth: 480 })),
        hover === null
          ? null
          : h('div', {
            className: 'dsr-quote-hover',
            style: { left: hover.left, top: hover.top, width: hover.width },
          },
            h(RegionShot, { docId, pdfPage: quote.pdfPage, crop: quote.crop, pixelWidth: 900 }),
            h('div', { className: 'dsr-quote-hover-label' }, `${tr(t, 'pdfPageLabel', { n: quote.pdfPage })} · ${t('quoteFull')}`))
      )
    }

    function QuoteCard({ quote, docId, t, onRemove, onOpen }) {
      const text = String(quote.text ?? '').trim()
      const region = quote.source === 'region' || (text === '' && quote.crop !== null && quote.crop !== undefined)
      const page = Number.isInteger(Number(quote.pdfPage)) ? tr(t, 'pdfPageLabel', { n: Number(quote.pdfPage) }) : ''
      const remove = onRemove === undefined
        ? null
        : h('button', {
          type: 'button',
          className: 'dsr-quote-x',
          title: t('removeQuote'),
          'aria-label': t('removeQuote'),
          onClick: event => { event.stopPropagation(); onRemove(quote) },
        }, h(Icon, { name: 'close', size: 10 }))
      if (region && quote.crop !== null && quote.crop !== undefined && typeof docId === 'string' && docId !== '') {
        return h('div', { className: 'dsr-quote-card is-region' },
          h(QuoteImage, { docId, quote, t, onOpen }),
          h('div', { className: 'dsr-quote-copy' },
            h('div', { className: 'dsr-quote-meta' },
              h(Icon, { name: 'crop', size: 10 }),
              h('strong', null, t('quoteRegionOnly')),
              page === '' ? null : h('span', null, page)),
            h('div', { className: 'dsr-quote-meta' }, h('span', null, t('quoteImageHint')))),
          remove
        )
      }
      return h('div', { className: 'dsr-quote-card' },
        h('div', { className: 'dsr-quote-meta' },
          h(Icon, { name: 'file', size: 10 }),
          h('strong', null, t('quoteLabel')),
          page === '' ? null : h('span', null, page)),
        h('div', { className: 'dsr-quote-text' }, text === '' ? t('quoteRegion') : text),
        remove
      )
    }

    function ImageLightbox({ preview, t, onClose }) {
      const closeRef = useRef(null)
      useEffect(() => {
        if (preview === null) return undefined
        const previous = document.activeElement
        closeRef.current?.focus?.({ preventScroll: true })
        const onKeyDown = event => {
          if (event.key !== 'Escape') return
          event.preventDefault()
          event.stopPropagation()
          onClose()
        }
        window.addEventListener('keydown', onKeyDown, true)
        return () => {
          window.removeEventListener('keydown', onKeyDown, true)
          if (previous !== null && previous !== undefined && previous.isConnected && typeof previous.focus === 'function') previous.focus({ preventScroll: true })
        }
      }, [preview, onClose])
      if (preview === null) return null
      return h('div', { className: 'dsr-image-layer', role: 'presentation', onMouseDown: event => { if (event.target === event.currentTarget) onClose() } },
        h('div', { className: 'dsr-image-dialog', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('quoteFull'), onMouseDown: event => event.stopPropagation() },
          h('div', { className: 'dsr-image-head' },
            h(Icon, { name: 'crop', size: 13 }),
            h('strong', null, tr(t, 'pdfPageLabel', { n: preview.pdfPage })),
            h('span', null, t('quoteFull')),
            h('button', { ref: closeRef, type: 'button', className: 'dsr-icon-btn', title: t('close'), 'aria-label': t('close'), onClick: onClose }, h(Icon, { name: 'close', size: 13 }))),
          h('div', { className: 'dsr-image-body' },
            h(RegionShot, { docId: preview.docId, pdfPage: preview.pdfPage, crop: preview.crop, pixelWidth: 1400 })),
          h('div', { className: 'dsr-image-foot' }, t('quoteImageHint'))))
    }

    const MessageBubble = React.memo(function MessageBubble({ message, t, docId, onAhead, onReadPage, onToast, onEdit, onFork, busy, onPreviewImage }) {
      const [editing, setEditing] = useState(false)
      const [editedText, setEditedText] = useState('')
      const [copied, setCopied] = useState(false)
      const copyTimerRef = useRef(null)
      const mountedRef = useRef(true)
      useEffect(() => { mountedRef.current = true; return () => { mountedRef.current = false; window.clearTimeout(copyTimerRef.current) } }, [])
      const copySource = async () => {
        const ok = await copyMessageSource(message)
        if (!mountedRef.current) return
        if (!ok) { onToast?.(t('copyFailed')); return }
        setCopied(true)
        window.clearTimeout(copyTimerRef.current)
        copyTimerRef.current = window.setTimeout(() => setCopied(false), 1600)
      }
      const submitEdit = branch => {
        if (!editedText.trim() || busy) return
        onEdit(message.id, editedText.trim(), branch)
        setEditing(false)
      }
      const isUser = message.role === 'user'
      const referencePaths = useMemo(() => {
        const map = {}
        const list = Array.isArray(message.references) ? message.references
          : Array.isArray(message.citationReferences) ? message.citationReferences : []
        list.forEach((reference, index) => {
          if (reference && typeof reference.path === 'string' && reference.path !== '') map[reference.id || `R${index + 1}`] = reference.path
        })
        return map
      }, [message.references, message.citationReferences])
      const modeLabel = message.mode === 'reread' ? t('modeReread') : t('modeLearn')
      const quotes = useMemo(() => {
        if (Array.isArray(message.quotes) && message.quotes.length > 0) return message.quotes
        if ((typeof message.quote === 'string' && message.quote !== '') || message.crop) {
          const region = message.quote === '' || message.quote === t('quoteRegion')
          return [{
            id: 'legacy', text: typeof message.quote === 'string' ? message.quote : '',
            blockId: message.blockId ?? null, page: message.page ?? null, pdfPage: message.pdfPage ?? null,
            crop: message.crop ?? null, source: region ? 'region' : 'text',
          }]
        }
        return []
      }, [message.quotes, message.quote, message.crop, message.blockId, message.page, message.pdfPage, t])
      return h('div', { className: cls('dsr-msg', isUser ? 'dsr-msg-user' : 'dsr-msg-assistant') },
        h('div', { className: 'dsr-msg-meta' },
          h('span', null, isUser ? t('you') : t('appName')),
          !isUser && message.mode ? h('span', { className: 'dsr-msg-mode' }, modeLabel) : null
        ),
        h('div', { className: 'dsr-msg-bubble' },
          Array.isArray(message.references) && message.references.length > 0
            ? h('div', { className: 'dsr-msg-refs' }, message.references.map(ref => h('span', {
              key: ref.path || ref.name,
              className: 'dsr-ref-chip is-static',
              title: ref.path || ref.name,
            },
              h(Icon, { name: 'file', size: 10 }),
              h('span', { className: 'dsr-ref-chip-name' }, `@${ref.title || ref.name || pathName(ref.path)}`)
            )))
            : null,
          quotes.length > 0
            ? h('div', { className: 'dsr-quotes' }, quotes.map((quote, index) => h(QuoteCard, {
              key: quote.id ?? `quote-${index}`,
              quote,
              docId,
              t,
              onOpen: onPreviewImage,
            })))
            : null,
          isUser
            ? editing ? h('div', { className: 'dsr-edit-panel' },
              h('div', { className: 'dsr-edit-title' }, h(Icon, { name: 'edit', size: 14 }), t('editPanelTitle')),
              h('textarea', { className: 'dsr-edit-question', value: editedText, autoFocus: true, 'aria-label': t('editQuestion'), onChange: event => setEditedText(event.target.value), onKeyDown: event => { if (event.key === 'Escape') { event.stopPropagation(); setEditing(false) } } }),
              h('p', { className: 'dsr-edit-hint' }, t('editHint')),
              h('div', { className: 'dsr-edit-actions' },
                h('button', { type: 'button', className: 'dsr-message-action primary', disabled: busy || !editedText.trim(), onClick: () => submitEdit(false) }, h(Icon, { name: 'send', size: 12 }), t('editResend')),
                h('button', { type: 'button', className: 'dsr-message-action', disabled: busy || !editedText.trim(), onClick: () => submitEdit(true) }, h(Icon, { name: 'branch', size: 12 }), t('editFork')),
                h('button', { type: 'button', className: 'dsr-message-action', onClick: () => setEditing(false) }, t('cancel'))))
              : h('div', { style: { whiteSpace: 'pre-wrap' } }, message.text)
            : h('div', null,
              h(ReasoningBlock, {
                text: message.reasoning,
                pending: message.pending === true,
                t,
                onToast,
              }),
              message.text !== '' ? h(CitationReferencesContext.Provider, { value: referencePaths }, h(Markdown, { text: message.text })) : null,
              !isUser && Array.isArray(message.pages) && message.pages.length > 0
                ? h('div', { className: 'dsr-msg-pages' },
                  `${t('readPages')}：${message.pages.map(page => tr(t, 'pageShort', { n: page })).join('、')}`)
                : null,
              message.pending && message.status ? h('div', { className: 'dsr-msg-status' }, message.status) : null,
              message.pending && message.text === '' ? h('span', { className: 'dsr-typing', 'aria-label': t('loading') }, h('i'), h('i'), h('i')) : null,
              message.ahead ? h('div', { className: 'dsr-ahead' },
                h('div', { className: 'dsr-ahead-head' }, h(Icon, { name: 'book', size: 13 }), t('aheadTitle'), message.ahead.pageLabel ? ' · ' + message.ahead.pageLabel : ''),
                h('p', null, t('aheadDesc')),
                h('button', { type: 'button', className: 'dsr-btn', onClick: () => onAhead?.(message.ahead.blockId) }, t('jumpTo'))
              ) : null,
              message.error ? h('div', { className: 'dsr-error-box' }, h('strong', null, `${t('errorPrefix')}: `), message.error) : null,
              message.aborted ? h('div', { className: 'dsr-error-box' }, t('answerStopped')) : null,
              h(ReadingLog, { entries: message.reading, t, onReadPage }),
              h(ContextBlock, {
                docId,
                contextId: message.contextId,
                t,
                onToast,
                compact: true,
                live: message.pending === true,
              })
            )
        ),
        !editing ? h('div', { className: 'dsr-message-actions', role: 'group', 'aria-label': isUser ? t('editQuestion') : t('appName') },
          h('button', { type: 'button', className: 'dsr-message-action', disabled: !message.text, title: t('copySourceHint'), 'aria-label': t('copySourceHint'), 'data-copied': copied, onClick: () => void copySource() },
            h(Icon, { name: copied ? 'check' : 'copy', size: 12 }), copied ? t('copied') : t('copySource')),
          isUser ? h('button', { type: 'button', className: 'dsr-message-action', disabled: busy, title: t('editQuestion'), onClick: () => { setEditedText(message.text); setEditing(true) } }, h(Icon, { name: 'edit', size: 12 }), t('editQuestion')) : null,
          h('button', { type: 'button', className: 'dsr-message-action', disabled: busy || message.pending, title: t('forkHere'), onClick: () => onFork(message.id) }, h(Icon, { name: 'branch', size: 12 }), t('forkAction'))) : null
      )
    })

    function ModelPicker({ t, models, modelSelection, onModelChange, onRefreshModels, busy }) {
      const selected = models.find(item => item.provider === modelSelection?.provider && item.model === modelSelection?.model)
      return h('select', {
        className: 'dsr-model-picker', disabled: busy,
        'aria-label': t('modelLabel'), title: modelSelection ? formatModel(modelSelection) : t('followDefault'),
        value: modelSelection ? JSON.stringify(modelSelection) : '',
        onFocus: onRefreshModels,
        onChange: event => onModelChange(event.target.value ? JSON.parse(event.target.value) : null),
      },
        h('option', { value: '' }, t('followDefault')),
        modelSelection && !selected ? h('option', { value: JSON.stringify(modelSelection), disabled: true }, formatModel(modelSelection) + ' ⚠') : null,
        [...new Set(models.map(item => item.provider))].map(provider => h('optgroup', {
          key: provider, label: models.find(item => item.provider === provider)?.providerName || provider,
        }, models.filter(item => item.provider === provider).map(item => h('option', {
          key: item.model, value: JSON.stringify({ provider: item.provider, model: item.model }),
          title: item.providerName + ' / ' + (item.name || item.model),
        }, item.name || item.model)))))
    }

    // Only an explicit return to the bottom resumes following. New tokens and
    // generation status changes must never override the reader's scroll choice.
    function createAnswerScroll() {
      let following = true
      return {
        onScroll: event => {
          const element = event.currentTarget
          following = element.scrollHeight - element.scrollTop - element.clientHeight <= 4
        },
        onWheel: event => { if (event.deltaY < 0) following = false },
        follow: element => {
          if (element && following) element.scrollTop = element.scrollHeight
        },
      }
    }

    function MentionPicker({ t, mode, path, query, entries, index, loading, error, onPick, onSelectIndex }) {
      const listRef = useRef(null)
      useEffect(() => {
        const list = listRef.current
        if (list === null) return
        list.querySelector('[data-active="true"]')?.scrollIntoView?.({ block: 'nearest' })
      }, [index, entries])
      const heading = mode === 'path' ? t('mentionPath') : t('mentionRecent')
      return h('div', { className: 'dsr-mention', role: 'dialog', 'aria-label': t('mentionTitle') },
        h('div', { className: 'dsr-mention-head' },
          h('span', { className: 'dsr-mention-title' }, heading),
          path !== '' ? h('span', { className: 'dsr-mention-path', title: path }, path) : null
        ),
        entries.length === 0
          ? h('div', { className: 'dsr-mention-empty' }, loading ? t('loading') : error ? t('mentionFailed') : t('mentionEmpty'))
          : h('div', { className: 'dsr-mention-list', ref: listRef, role: 'listbox', 'aria-label': t('mentionTitle') },
            entries.map((entry, ordinal) => h('button', {
              key: `${entry.kind ?? 'file'}\u0000${entry.path}`,
              type: 'button',
              role: 'option',
              'aria-selected': ordinal === index,
              'data-active': ordinal === index ? 'true' : 'false',
              disabled: entry.missing === true,
              className: 'dsr-mention-item',
              title: entry.path,
              onMouseDown: event => event.preventDefault(),
              onMouseEnter: () => onSelectIndex(ordinal),
              onClick: () => onPick(entry),
            },
              h('span', { className: 'dsr-mention-icon' }, h(Icon, { name: entry.kind === 'folder' ? 'folder' : 'file', size: 12 })),
              h('span', { className: 'dsr-mention-main' },
                h('span', { className: 'dsr-mention-name' }, highlightMention(entry.name, query)),
                h('span', { className: 'dsr-mention-sub' }, mentionEntryLabel(entry, t))
              )
            ))
          ),
        h('div', { className: 'dsr-mention-foot' },
          h('span', null, t('mentionHint')),
          entries.length > 0 ? h('span', null, `${Math.min(index + 1, entries.length)}/${entries.length}`) : null
        )
      )
    }

    function ChatBody({ t, mode, setMode, messages, busy, onSend, onStop, quotes, onRemoveQuote, onPreviewImage, onClear, empty, onAhead, onReadPage, scrollRef, docId, onToast, draft, setDraft, onEdit, onFork, modelPicker, modelSelection, references, onAddReference, onRemoveReference, baseDir, currentPath, maxReferences, recent }) {
      const inputRef = useRef(null)
      const composerRef = useRef(null)
      const scrollFollowingRef = useRef(null)
      if (scrollFollowingRef.current === null) scrollFollowingRef.current = createAnswerScroll()
      const lastMessage = messages.length > 0 ? messages[messages.length - 1] : undefined
      const lastTextLength = lastMessage?.text?.length ?? 0
      const lastId = lastMessage?.id ?? ''

      useEffect(() => {
        if (quotes.length > 0) {
          const timer = setTimeout(() => inputRef.current?.focus(), 40)
          return () => clearTimeout(timer)
        }
        return undefined
      }, [quotes.length])

      useEffect(() => {
        scrollFollowingRef.current.follow(scrollRef.current)
        // Reasoning-only updates change neither the message count nor the
        // answer text length, so they must not force a layout + scroll on
        // every throttled reasoning frame.
      }, [messages.length, lastId, lastTextLength, busy, scrollRef])

      const [mention, setMention] = useState(null)
      const [mentionData, setMentionData] = useState(null)
      const [mentionIndex, setMentionIndex] = useState(0)
      const [mentionBusy, setMentionBusy] = useState(false)
      const [mentionError, setMentionError] = useState(false)
      const mentionRequestRef = useRef(0)
      const pendingCaretRef = useRef(null)
      const mentionQuery = mention === null ? '' : mention.query
      const mentionEntries = mentionData === null ? [] : mentionData.entries

      // One request per typed query; a newer keystroke invalidates an older reply.
      useEffect(() => {
        const token = mentionRequestRef.current + 1
        mentionRequestRef.current = token
        if (mention === null) {
          setMentionData(null)
          setMentionError(false)
          setMentionBusy(false)
          return undefined
        }
        setMentionBusy(true)
        const timer = window.setTimeout(() => {
          void apiGet(`/mention?text=${encodeURIComponent(mentionQuery)}&base=${encodeURIComponent(baseDir || '')}`, {
            signal: AbortSignal.timeout(8000),
          }).then(body => {
            if (mentionRequestRef.current !== token) return
            const entries = body.mode === 'path'
              ? (Array.isArray(body.entries) ? body.entries : [])
              : mergeRecentDocuments(body.entries, localRecentDocuments(recent, readStore('readingPositions', [])), mentionQuery)
            setMentionData({ mode: body.mode === 'path' ? 'path' : 'recent', path: typeof body.path === 'string' ? body.path : '', entries })
            setMentionIndex(0)
            setMentionError(false)
          }).catch(() => {
            if (mentionRequestRef.current !== token) return
            setMentionData({ mode: 'recent', path: '', entries: [] })
            setMentionError(true)
          }).finally(() => {
            if (mentionRequestRef.current === token) setMentionBusy(false)
          })
        }, 120)
        return () => window.clearTimeout(timer)
      }, [mention === null, mentionQuery, baseDir, recent])

      // A click outside the composer dismisses the picker; clicks on its own
      // scrollbar must keep it open, so this replaces a blur handler.
      useEffect(() => {
        if (mention === null) return undefined
        const outside = event => {
          if (composerRef.current !== null && composerRef.current.contains(event.target)) return
          setMention(null)
          setMentionData(null)
        }
        document.addEventListener('pointerdown', outside, true)
        return () => document.removeEventListener('pointerdown', outside, true)
      }, [mention])

      useEffect(() => {
        if (pendingCaretRef.current === null) return
        const element = inputRef.current
        const caret = pendingCaretRef.current
        pendingCaretRef.current = null
        if (element === null) return
        element.focus()
        element.setSelectionRange(caret, caret)
      }, [draft])

      const addMention = entry => {
        if (mention === null) return
        const path = entry?.path
        if (typeof path !== 'string' || path === '') return
        if (entry.missing === true) return
        const start = mention.start
        const end = start + 1 + mention.query.length
        if (entry.kind === 'folder') {
          // Clicking a folder fills its path and keeps the picker open there.
          const separator = path.includes('\\') ? '\\' : '/'
          const token = `@${path}${path.endsWith(separator) ? '' : separator}`
          const next = `${draft.slice(0, start)}${token}${draft.slice(end)}`
          pendingCaretRef.current = start + token.length
          setDraft(next)
          setMention({ start, query: token.slice(1) })
          return
        }
        if (!supportedDocument(path)) { onToast?.(t('mentionUnsupported')); setMention(null); return }
        if (currentPath !== undefined && currentPath !== '' && readingPath(currentPath) === readingPath(path)) {
          onToast?.(t('mentionCurrent'))
          setMention(null)
          return
        }
        const referenceLimit = Math.max(1, Math.min(8, Number(maxReferences) || MAX_REFERENCE_DOCS))
        if (Array.isArray(references) && references.length >= referenceLimit
          && !references.some(item => readingPath(item.path) === readingPath(path))) {
          onToast?.(tr(t, 'mentionMax', { n: referenceLimit }))
          setMention(null)
          return
        }
        const token = `@${entry.title || entry.name || pathName(path)} `
        const next = `${draft.slice(0, start)}${token}${draft.slice(end)}`
        pendingCaretRef.current = start + token.length
        setDraft(next)
        setMention(null)
        setMentionData(null)
        onAddReference?.({ path, name: entry.name || pathName(path), title: entry.title || entry.name || pathName(path), extension: extensionOf(path), addedAt: Date.now() })
      }

      const submit = () => {
        const text = draft.trim()
        if (text === '' || busy) return
        setMention(null)
        setMentionData(null)
        onSend(text, quotes)
        setDraft('')
        if (inputRef.current !== null) inputRef.current.style.height = 'auto'
      }

      const onDraftChange = event => {
        const value = event.target.value
        const caret = event.target.selectionStart
        const opened = mentionAfterTyping(value, caret, draft)
        if (opened !== null) { setMention(opened); setMentionIndex(0) }
        else if (mention !== null) setMention(mentionForCaret(value, caret, mention))
        setDraft(value)
      }

      const syncMentionToCaret = event => {
        if (mention === null) return
        setMention(mentionForCaret(event.currentTarget.value, event.currentTarget.selectionStart, mention))
      }

      const onKeyDown = event => {
        if (mention !== null && event.nativeEvent.isComposing !== true) {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            if (mentionEntries.length > 0) {
              event.preventDefault()
              setMentionIndex(current => event.key === 'ArrowDown'
                ? (current + 1) % mentionEntries.length
                : (current - 1 + mentionEntries.length) % mentionEntries.length)
              return
            }
          }
          if (event.key === 'Enter' && mentionEntries.length > 0) {
            event.preventDefault()
            addMention(mentionEntries[Math.min(mentionIndex, mentionEntries.length - 1)])
            return
          }
          if (event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            setMention(null)
            setMentionData(null)
            return
          }
        }
        if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
          event.preventDefault()
          submit()
        }
      }

      useEffect(() => {
        const element = inputRef.current
        if (element === null) return
        element.style.height = 'auto'
        element.style.height = `${Math.min(170, element.scrollHeight)}px`
      }, [draft])

      const picker = mention === null
        ? null
        : h(MentionPicker, {
          t,
          mode: mentionData === null ? 'recent' : mentionData.mode,
          path: mentionData === null ? '' : mentionData.path,
          query: mention.query,
          entries: mentionEntries,
          index: Math.min(mentionIndex, Math.max(0, mentionEntries.length - 1)),
          loading: mentionBusy,
          error: mentionError,
          onPick: addMention,
          onSelectIndex: setMentionIndex,
        })

      return h(React.Fragment, null,
        h('div', { className: 'dsr-mode-box' },
          h('div', { className: 'dsr-mode-row' },
            h('span', { className: 'dsr-mode-label' }, t('modeSwitch')),
            h(ModeSwitch, { mode, onChange: setMode, t, compact: false })
          ),
          h('p', { className: 'dsr-mode-desc' }, mode === 'reread' ? t('modeRereadDesc') : t('modeLearnDesc'))
        ),
        h('div', { className: 'dsr-side-scroll', ref: scrollRef, onScroll: scrollFollowingRef.current.onScroll, onWheel: scrollFollowingRef.current.onWheel },
          messages.length === 0
            ? h('div', { className: 'dsr-empty-chat' },
              h('div', { className: 'dsr-empty-chat-icon' }, h(Icon, { name: 'spark', size: 20 })),
              h('h3', null, t('emptyChatTitle')),
              h('p', null, t('emptyChatDesc')),
              h('div', { className: 'dsr-mode-hint' }, mode === 'reread' ? t('emptyChatReread') : t('emptyChatLearning'))
            )
            : h('div', { className: 'dsr-chat-list' },
              messages.map(message => h(MessageBubble, { key: message.id, message, t, docId, onAhead, onReadPage, onToast, onEdit, onFork, busy, onPreviewImage }))
            )
        ),
        h(UsagePanel, { t, messages, modelSelection }),
        h('div', { className: 'dsr-composer', tabIndex: -1, ref: composerRef },
          picker,
          h('div', { className: 'dsr-composer-box' },
            Array.isArray(references) && references.length > 0
              ? h('div', { className: 'dsr-ref-chips' }, references.map(ref => h('span', { key: ref.path, className: 'dsr-ref-chip', title: ref.path },
                h(Icon, { name: 'file', size: 10 }),
                h('span', { className: 'dsr-ref-chip-name' }, `@${ref.title || ref.name}`),
                h('button', {
                  type: 'button',
                  onClick: () => onRemoveReference?.(ref.path),
                  title: t('removeReference'),
                  'aria-label': t('removeReference'),
                }, h(Icon, { name: 'close', size: 9 }))
              )))
              : null,
            quotes.length > 0 ? h('div', { className: 'dsr-quotes', 'aria-label': tr(t, 'quotesLabel', { n: quotes.length }) },
              quotes.map((quote, index) => h(QuoteCard, {
                key: quote.id ?? `quote-${index}`,
                quote,
                docId,
                t,
                onOpen: onPreviewImage,
                onRemove: onRemoveQuote,
              }))
            ) : null,
            h('textarea', {
              ref: inputRef,
              value: draft,
              onChange: onDraftChange,
              onSelect: syncMentionToCaret,
              onClick: syncMentionToCaret,
              onKeyDown,
              placeholder: quotes.length > 0 ? t('askWithQuote') : t('askPlaceholder'),
              rows: 1,
              'aria-label': t('askPlaceholder'),
              disabled: busy,
            }),
            h('div', { className: 'dsr-composer-row' },
              h('span', { className: 'dsr-composer-hint', title: t('composerHint') }, t('composerHint')),
              modelPicker,
              busy
                ? h('button', { type: 'button', className: 'dsr-send', onClick: onStop, title: t('stop'), 'aria-label': t('stop') }, h(Icon, { name: 'stop', size: 13 }))
                : h('button', { type: 'button', className: 'dsr-send', onClick: submit, disabled: draft.trim() === '', title: t('send'), 'aria-label': t('send') }, h(Icon, { name: 'send', size: 13 }))
            )
          )
        )
      )
    }

    const TranslationCard = React.memo(function TranslationCard({ item, t, docId, onCopy, onRetranslate }) {
      return h('div', { className: 'dsr-trans-card' },
        h('div', { className: 'dsr-trans-card-head' },
          h(Icon, { name: 'translate', size: 12 }),
          h('span', null, item.pageLabel || t('translation')),
          h('span', { className: 'dsr-lang-badge' }, languageLabel(item.targetLanguage, t))
        ),
        h('div', { className: 'dsr-trans-card-body' },
          h('div', { className: 'dsr-trans-source' }, item.source),
          h(ReasoningBlock, {
            text: item.reasoning,
            pending: item.status === 'streaming',
            t,
            onToast: onCopy,
          }),
          item.text !== ''
            ? h('div', { className: 'dsr-trans-result' }, h(Markdown, { text: item.text }))
            : null,
          item.status === 'streaming' ? h('div', { className: 'dsr-trans-status' }, h(Spinner, null), t('translating')) : null,
          item.status === 'error' ? h('div', { className: 'dsr-error-box' }, item.error || t('translationFailed')) : null,
          item.status === 'aborted' ? h('div', { className: 'dsr-error-box' }, t('answerStopped')) : null,
          h(ContextBlock, {
            docId,
            contextId: item.contextId,
            t,
            onToast: onCopy,
            compact: true,
            live: item.status === 'streaming',
          }),
          item.text !== '' || item.status === 'error'
            ? h('div', { className: 'dsr-trans-actions' },
              item.status === 'error'
                ? h('button', { type: 'button', className: 'dsr-mini-btn', onClick: () => onRetranslate(item) }, t('retranslate'))
                : null,
              item.text !== ''
                ? h(CopyButton, { text: item.text, t, onToast: text => onCopy(text) })
                : null
            )
            : null
        )
      )
    })

    function TranslationBody({ t, targetLanguage, setTargetLanguage, translations, onClear, onCopy, onRetranslate, scrollRef, docId, modelPicker }) {
      return h(React.Fragment, null,
        h('div', { className: 'dsr-translate-head' },
          h('label', { htmlFor: 'dsr-target-lang' }, t('targetLanguage')),
          h('select', {
            id: 'dsr-target-lang',
            className: 'dsr-select',
            value: targetLanguage,
            onChange: event => setTargetLanguage(event.target.value),
          }, TARGET_LANGUAGES.map(([value, zhLabel, enLabel]) => h('option', { key: value, value }, t('source') === 'Source' ? enLabel : zhLabel))),
          modelPicker
        ),
        h('div', { className: 'dsr-side-scroll', ref: scrollRef },
          translations.length === 0
            ? h('div', { className: 'dsr-empty-chat' },
              h('div', { className: 'dsr-empty-chat-icon' }, h(Icon, { name: 'translate', size: 20 })),
              h('h3', null, t('emptyTranslateTitle')),
              h('p', null, t('emptyTranslateDesc'))
            )
            : h('div', { className: 'dsr-translate-list' },
              translations.map(item => h(TranslationCard, {
                key: item.id,
                item,
                t,
                docId,
                onCopy,
                onRetranslate,
              }))
            )
        ),
        translations.length > 0
          ? h('div', { style: { padding: '0 12px 10px', display: 'flex', justifyContent: 'flex-end' } },
            h('button', { type: 'button', className: 'dsr-mini-btn dsr-translate-clear', onClick: onClear }, t('clearTranslations'))
          )
          : null
      )
    }

    function languageLabel(code, t) {
      const entry = TARGET_LANGUAGES.find(item => item[0] === code)
      if (entry === undefined) return code
      return t('source') === 'Source' ? entry[2] : entry[1]
    }

    const SIDE_DEFAULT_WIDTH = 382
    const SIDE_RESET_GAP = 360

    // A press on the side divider either starts a drag or means "double-click":
    // a second press soon after an undragged grab restores the default width.
    function sideGrabAction(previous, now, button) {
      if (button !== 0) return 'ignore'
      const gap = now - previous.at
      return previous.moved === false && gap >= 0 && gap < SIDE_RESET_GAP ? 'reset' : 'drag'
    }

    function SidePanel({
      doc, t, mode, setMode, panelTab, setPanelTab, messages, busy, onSend, onStop,
      quotes, onRemoveQuote, onPreviewImage, onClearChat, onAhead, onReadPage, translations, targetLanguage, setTargetLanguage,
      onClearTranslations, onTranslateAgain, onToast, onClose, modelAvailable, positionLabel, chatOpen, draft, setDraft,
      conversations, activeConversationId, onSwitchConversation, onDeleteConversation, models, modelSelection, onModelChange, onRefreshModels, modelError, saveError, onRetrySave, onEdit, onFork, titleStatus, titleError, onRetryTitles,
      references, onAddReference, onRemoveReference, baseDir, recent, maxReferences,
    }) {
      const [historyOpen, setHistoryOpen] = useState(false)
      const historyAreaRef = useRef(null)
      const historyTriggerRef = useRef(null)
      const [sideWidth, setSideWidth] = useState(() => {
        const stored = readStore('sideWidth', SIDE_DEFAULT_WIDTH)
        return Number.isFinite(stored) ? Math.min(760, Math.max(300, stored)) : SIDE_DEFAULT_WIDTH
      })
      const sideWidthLimit = () => Math.max(300, Math.min(760, Math.round(window.innerWidth * 0.66)))
      // The stylesheet default is 382px, but the inline width always wins, so a
      // reset reproduces the initial mount: 382px clamped to the window limit.
      const sideDefaultWidth = () => Math.min(sideWidthLimit(), SIDE_DEFAULT_WIDTH)
      const lastGrab = useRef({ at: 0, moved: false })
      const resetSide = () => {
        const next = sideDefaultWidth()
        setSideWidth(next)
        writeStore('sideWidth', next)
      }
      const beginSideResize = event => {
        if (event.button !== 0) return
        event.preventDefault()
        const startX = event.clientX
        const startWidth = sideWidth
        let latest = startWidth
        const move = current => {
          latest = Math.min(sideWidthLimit(), Math.max(300, startWidth - (current.clientX - startX)))
          if (Math.abs(current.clientX - startX) > 3) lastGrab.current.moved = true
          setSideWidth(latest)
        }
        const finish = () => {
          window.removeEventListener('pointermove', move)
          window.removeEventListener('pointerup', finish)
          window.removeEventListener('pointercancel', finish)
          writeStore('sideWidth', latest)
        }
        window.addEventListener('pointermove', move)
        window.addEventListener('pointerup', finish)
        window.addEventListener('pointercancel', finish)
      }
      const grabSide = event => {
        if (sideGrabAction(lastGrab.current, Date.now(), event.button) === 'reset') {
          event.preventDefault()
          lastGrab.current = { at: 0, moved: false }
          resetSide()
          return
        }
        lastGrab.current = { at: event.button === 0 ? Date.now() : 0, moved: false }
        beginSideResize(event)
      }
      const nudgeSide = delta => {
        setSideWidth(current => {
          const next = Math.min(sideWidthLimit(), Math.max(300, current + delta))
          writeStore('sideWidth', next)
          return next
        })
      }
      useEffect(() => {
        const onResize = () => setSideWidth(current => Math.min(current, sideWidthLimit()))
        window.addEventListener('resize', onResize)
        return () => window.removeEventListener('resize', onResize)
      }, [])
      useEffect(() => { setHistoryOpen(false) }, [doc?.id, panelTab])
      useEffect(() => {
        if (!historyOpen) return undefined
        const outside = event => { if (!historyAreaRef.current?.contains(event.target)) setHistoryOpen(false) }
        const escape = event => {
          if (event.key !== 'Escape') return
          event.preventDefault()
          event.stopPropagation()
          setHistoryOpen(false)
          historyTriggerRef.current?.focus({ preventScroll: true })
        }
        document.addEventListener('pointerdown', outside, true)
        window.addEventListener('keydown', escape, true)
        const target = historyAreaRef.current?.querySelector('[aria-current="true"] button')
          || historyAreaRef.current?.querySelector('.dsr-history-row button')
        target?.focus({ preventScroll: true })
        return () => {
          document.removeEventListener('pointerdown', outside, true)
          window.removeEventListener('keydown', escape, true)
        }
      }, [historyOpen])
      const modelPicker = h(ModelPicker, { t, models, modelSelection, onModelChange, onRefreshModels, busy })
      const chatScroll = useRef(null)
      const transScroll = useRef(null)
      return h('aside', { className: 'dsr-side', style: { width: sideWidth, maxWidth: 'calc(100vw - 24px)' }, 'aria-label': t('chatTitle') },
        h('div', {
          className: 'dsr-side-resizer',
          role: 'separator',
          'aria-orientation': 'vertical',
          'aria-label': t('resizeSide'),
          title: t('resizeSide'),
          tabIndex: 0,
          onPointerDown: grabSide,
          onKeyDown: event => {
            if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
            event.preventDefault()
            nudgeSide(event.key === 'ArrowLeft' ? 24 : -24)
          },
        }),
        h('div', { className: 'dsr-side-head' },
          h('div', { className: 'dsr-side-title' },
            panelTab === 'chat' ? t('chatTitle') : t('translateTitle'),
            h('small', null, panelTab === 'chat' ? positionLabel : t('translateSub'))
          ),
          panelTab === 'chat'
            ? h('button', { type: 'button', className: 'dsr-icon-btn', onClick: onClearChat, title: t('newChat') + ' (X)', 'aria-label': t('newChat') }, h(Icon, { name: 'refresh', size: 14 }))
            : null,
          h('button', { type: 'button', className: 'dsr-icon-btn', onClick: onClose, title: t('closePanel'), 'aria-label': t('closePanel') }, h(Icon, { name: 'panel', size: 15 }))
        ),
        h('div', { className: 'dsr-side-tabs', ref: historyAreaRef },
          h('div', { className: 'dsr-tabs', role: 'tablist' },
            h('button', { type: 'button', role: 'tab', 'aria-selected': panelTab === 'chat', className: cls('dsr-tab', panelTab === 'chat' && 'on'), onClick: () => { setHistoryOpen(false); setPanelTab('chat') } },
              h(Icon, { name: 'chat', size: 13 }), t('chat'),
              messages.length > 0 ? h('span', { className: 'dsr-count' }, messages.length > 99 ? '99+' : messages.length) : null),
            h('button', { type: 'button', role: 'tab', 'aria-selected': panelTab === 'translate', className: cls('dsr-tab', panelTab === 'translate' && 'on'), onClick: () => { setHistoryOpen(false); setPanelTab('translate') } },
              h(Icon, { name: 'translate', size: 13 }), t('translation'),
              translations.length > 0 ? h('span', { className: 'dsr-count' }, translations.length) : null)),
          h('button', {
            ref: historyTriggerRef, type: 'button', className: 'dsr-tab dsr-history-toggle',
            'aria-expanded': historyOpen, 'aria-haspopup': 'dialog', 'aria-controls': 'dsr-history-popover',
            onClick: () => setHistoryOpen(value => !value),
          }, t('conversations'), h('span', { className: 'dsr-count' }, conversations.length), h(Icon, { name: 'down', size: 11 })),
          historyOpen ? h('div', { id: 'dsr-history-popover', className: 'dsr-history-popover', role: 'dialog', 'aria-label': t('conversations') },
            titleStatus ? h('div', { className: 'dsr-side-notice', role: 'status' }, titleStatus) : null,
            titleError ? h('div', { className: 'dsr-side-notice', role: 'status' }, titleError,
              h('button', { type: 'button', className: 'dsr-mini-btn', onClick: onRetryTitles }, t('titleRetry'))) : null,
            h('div', { className: 'dsr-history-list' }, conversations.map(item => h('div', { key: item.id, className: 'dsr-history-row', 'aria-current': item.id === activeConversationId },
              h('button', { type: 'button', className: 'dsr-mini-btn', title: item.title, onClick: () => { onSwitchConversation(item.id); setHistoryOpen(false); historyTriggerRef.current?.focus({ preventScroll: true }) } }, item.title),
              h('button', { type: 'button', className: 'dsr-mini-btn', 'aria-label': t('deleteConversation') + ': ' + item.title, title: t('deleteConversation'), onClick: () => onDeleteConversation(item.id) }, h(Icon, { name: 'trash', size: 12 })))))) : null),
        modelError ? h('div', { className: 'dsr-side-notice' }, h('div', { className: 'dsr-inline-error', role: 'status' }, modelError,
          h('button', { type: 'button', className: 'dsr-mini-btn', onClick: onRefreshModels }, t('refreshModels')))) : null,
        saveError ? h('div', { className: 'dsr-side-notice' }, h('div', { className: 'dsr-inline-error', role: 'status' }, saveError,
          h('button', { type: 'button', className: 'dsr-mini-btn', onClick: onRetrySave }, t('retrySave')))) : null,
        panelTab === 'chat'
          ? h(React.Fragment, null,
            !modelAvailable
              ? h('div', { className: 'dsr-inline-error', style: { margin: '10px 14px 0' } }, h(Icon, { name: 'alert', size: 12 }), h('span', null, t('modelMissing')))
              : null,
            h(ChatBody, {
              t, mode, setMode, messages, busy, onSend, onStop, quotes, onRemoveQuote, onPreviewImage,
              onClear: onClearChat, onAhead, onReadPage, scrollRef: chatScroll,
              docId: doc?.id ?? '', onToast, draft, setDraft, onEdit, onFork, modelPicker,
              modelSelection,
              references, onAddReference, onRemoveReference, baseDir, currentPath: doc?.path ?? '', maxReferences, recent,
            })
          )
          : h(TranslationBody, {
            t, targetLanguage, setTargetLanguage, translations,
            onClear: onClearTranslations,
            onCopy: onToast,
            onRetranslate: onTranslateAgain,
            scrollRef: transScroll,
            modelPicker,
            docId: doc?.id ?? '',
          })
      )
    }

    // ── top bar / hero ───────────────────────────────────────────────────────

    function TopBar({ doc, t, chatOpen, setChatOpen, onOpen, onToc, onBack, progress, activePage, pages, onSearch, onClips, clipsOpen, clipsCount, onDiagnostics, activityButton, onImmersive }) {
      const searchable = doc !== null && ((doc.blocks?.length ?? 0) > 0 || (doc.toc?.length ?? 0) > 0)
      const tocAvailable = (doc?.toc?.length ?? 0) > 0
      const tocPending = doc !== null && doc.canPreview && !tocAvailable && doc.extraction === 'pending'
      return h('header', { className: 'dsr-header' },
        h('div', { className: 'dsr-brand' },
          h('div', { className: 'dsr-brand-mark' }, h(Icon, { name: 'book', size: 18 })),
          h('div', { className: 'dsr-brand-text' },
            h('span', { className: 'dsr-brand-name' }, t('appName')),
            h('span', { className: 'dsr-brand-tag' }, t('appTag'))
          )
        ),
        h('div', { className: 'dsr-header-main' },
          h('div', { className: 'dsr-doc-title' }, doc?.title ?? t('appName')),
          h('div', { className: 'dsr-doc-meta' },
            doc !== null
              ? h(React.Fragment, null,
                h(FileBadge, { extension: doc.extension }),
                h('span', null, pages > 0 ? tr(t, 'pdfPages', { n: pages }) : formatBytes(doc.size)),
                doc.extraction === 'pending'
                  ? h('span', { className: 'dsr-extracting' }, h(Spinner, null), h('span', null, t('extractingText')))
                  : null,
                h('span', { className: 'dsr-doc-path', title: doc.path }, doc.path)
              )
              : h('span', null, t('supported'))
          )
        ),
        h('div', { className: 'dsr-header-actions' },
          doc !== null
            ? h('button', {
              type: 'button',
              className: cls('dsr-icon-btn', clipsOpen && 'is-active'),
              title: t(HTML_DOC_EXTENSIONS.has(doc.extension) ? 'clipsHintHtml' : 'clipsHint'),
              'aria-label': t('clips'),
              'aria-expanded': clipsOpen,
              onClick: onClips,
            },
              h(Icon, { name: HTML_DOC_EXTENSIONS.has(doc.extension) ? 'document' : 'crop', size: 15 }),
              clipsCount > 0 ? h('span', { className: 'dsr-icon-count' }, clipsCount > 99 ? '99+' : clipsCount) : null)
            : null,
          doc !== null
            ? h('button', {
              type: 'button',
              className: 'dsr-icon-btn',
              title: searchable ? t('search') + ' (F / Ctrl+F)' : t('searchNoText'),
              'aria-label': t('search'),
              disabled: !searchable,
              onClick: onSearch,
            }, h(Icon, { name: 'search', size: 15 }))
            : null,
          doc !== null && doc.canPreview && (tocAvailable || tocPending)
            ? h('button', {
              type: 'button',
              className: 'dsr-icon-btn',
              title: tocAvailable ? t('toc') + ' (O)' : t('tocLoading'),
              'aria-label': tocAvailable ? t('toc') : t('tocLoading'),
              disabled: !tocAvailable,
              onClick: onToc,
            }, h(Icon, { name: 'list', size: 15 }))
            : null,
          doc !== null
            ? h('button', {
              type: 'button',
              className: cls('dsr-icon-btn', chatOpen && 'is-active'),
              title: (chatOpen ? t('closePanel') : t('openPanel')) + ' · ' + t('shortcutQuestion'),
              'aria-label': chatOpen ? t('closePanel') : t('openPanel'),
              onClick: () => setChatOpen(value => !value),
            }, h(Icon, { name: 'chat', size: 15 }))
            : null,
          doc !== null && doc.canPreview
            ? h('button', {
              type: 'button',
              className: 'dsr-icon-btn',
              title: t('immersiveHint'),
              'aria-label': t('immersive'),
              onClick: onImmersive,
            }, h(Icon, { name: 'immersive', size: 15 }))
            : null,
          activityButton,
          h('button', { type: 'button', className: 'dsr-icon-btn', onClick: onDiagnostics, title: t('diagnostics'), 'aria-label': t('diagnostics') },
            h(Icon, { name: 'info', size: 15 })
          ),
          h('button', { type: 'button', className: 'dsr-icon-btn', onClick: onBack, title: t('backToChat'), 'aria-label': t('backToChat') },
            h('span', { style: { display: 'flex', transform: 'rotate(180deg)' } }, h(Icon, { name: 'chevron', size: 15 }))
          ),
          h('button', { type: 'button', className: 'dsr-btn dsr-btn-primary', onClick: onOpen, title: t('openDoc') },
            h(Icon, { name: 'folder', size: 14 }),
            h('span', null, t('openDoc'))
          )
        ),
        h('div', { className: 'dsr-progress-track', 'aria-hidden': true }, h('div', { className: 'dsr-progress-fill', style: { width: `${progress}%` } })),
        pages > 0 ? h('span', { className: 'dsr-sr-only' }, tr(t, 'pageOf', { current: activePage + 1, total: pages })) : null
      )
    }

    const CLIP_PANEL_FRAME_WIDTH = 34
    const CLIP_PANEL_MIN_WIDTH = 210
    const CLIP_PANEL_MAX_WIDTH = 360
    const CLIP_PANEL_EMPTY_WIDTH = 300
    const CLIP_PANEL_MIN_HEIGHT = 80
    const CLIP_SINGLE_IMAGE_MAX_HEIGHT = 320
    const CLIP_MULTI_IMAGE_MAX_HEIGHT = 220
    const HTML_CLIP_PANEL_MIN_WIDTH = 280
    const HTML_CLIP_PANEL_MAX_WIDTH = 720
    const HTML_CLIP_SINGLE_IMAGE_MAX_HEIGHT = 480
    const HTML_CLIP_MULTI_IMAGE_MAX_HEIGHT = 300
    const CLIP_MIN_IMAGE_HEIGHT = 32
    const CLIP_IMAGE_TARGET_WIDTH = 1280
    const CLIP_IMAGE_CANVAS_MAX_WIDTH = 1600
    const CLIP_PAGE_MIN_RENDER_WIDTH = 1200
    const CLIP_PAGE_MAX_RENDER_WIDTH = 3000

    function clipAspect(value) {
      const aspect = Number(value)
      return Number.isFinite(aspect) && aspect > 0 ? Math.min(20, Math.max(0.05, aspect)) : 4 / 3
    }

    /**
     * Size the excerpt card to its content. Only the newest two excerpts
     * determine the visible frame; older ones stay in the scroll area.
     */
    function clipPanelFit(aspects, viewportWidth = 1280, maxImageHeight, htmlImages = false) {
      const visible = Array.isArray(aspects) ? aspects.slice(0, 2) : []
      const heightCeiling = htmlImages
        ? (visible.length <= 1 ? HTML_CLIP_SINGLE_IMAGE_MAX_HEIGHT : HTML_CLIP_MULTI_IMAGE_MAX_HEIGHT)
        : (visible.length <= 1 ? CLIP_SINGLE_IMAGE_MAX_HEIGHT : CLIP_MULTI_IMAGE_MAX_HEIGHT)
      const heightCap = Number.isFinite(maxImageHeight) && maxImageHeight > 0
        ? Math.min(heightCeiling, Math.max(1, maxImageHeight))
        : heightCeiling
      const maxPanelWidth = htmlImages ? HTML_CLIP_PANEL_MAX_WIDTH : CLIP_PANEL_MAX_WIDTH
      const minPanelWidth = htmlImages
        ? Math.min(HTML_CLIP_PANEL_MIN_WIDTH, Math.max(CLIP_PANEL_MIN_WIDTH, viewportWidth - CARD_MARGIN * 2))
        : CLIP_PANEL_MIN_WIDTH
      const viewportMax = Math.max(minPanelWidth, viewportWidth - CARD_MARGIN * 2)
      if (visible.length === 0) {
        return { width: Math.min(CLIP_PANEL_EMPTY_WIDTH, viewportMax), maxImageHeight: heightCap }
      }
      const maxImageWidth = maxPanelWidth - CLIP_PANEL_FRAME_WIDTH
      // Use the narrowest visible image's ideal width. With a shared frame,
      // both images can then fill the same column width (instead of making
      // the narrower one look lost inside a wide blank row).
      const imageWidth = Math.min(...visible.map(aspect => Math.min(maxImageWidth, heightCap * clipAspect(aspect))))
      const maxWidth = Math.min(maxPanelWidth, viewportMax)
      return {
        width: Math.min(maxWidth, Math.max(minPanelWidth, Math.round(imageWidth + CLIP_PANEL_FRAME_WIDTH))),
        maxImageHeight: heightCap,
      }
    }

    function clipPageRenderWidth(cropWidth) {
      const fraction = Math.min(1, Math.max(0.02, Number(cropWidth) || 1))
      return Math.min(
        CLIP_PAGE_MAX_RENDER_WIDTH,
        Math.max(CLIP_PAGE_MIN_RENDER_WIDTH, Math.ceil(CLIP_IMAGE_TARGET_WIDTH / fraction))
      )
    }

    /**
     * Measure the card's content-hugging geometry against the real CSS layout.
     * The inline width/overflow overrides are restored before returning; the
     * caller commits the returned geometry through its floating-card state.
     */
    function clipPanelFrame(root, aspects, clipCount, viewportWidth = 1280, viewportHeight = 800, htmlImages = false) {
      const list = root?.querySelector?.('.dsr-clip-list')
      const header = root?.querySelector?.('.dsr-clip-head')
      if (!root || !list || !header) return null
      const previousWidth = root.style.width
      const previousMaxImageHeight = root.style.getPropertyValue('--dsr-clip-image-max-height')
      const previousOverflow = list.style.overflowY
      list.style.overflowY = clipCount > 2 ? 'scroll' : 'hidden'
      const listStyle = getComputedStyle(list)
      const listPaddingBottom = parseFloat(listStyle.paddingBottom) || 0
      const rootStyle = getComputedStyle(root)
      const borderHeight = (parseFloat(rootStyle.borderTopWidth) || 0) + (parseFloat(rootStyle.borderBottomWidth) || 0)
      const measure = heightCap => {
        const fitted = clipPanelFit(aspects, viewportWidth, heightCap, htmlImages)
        root.style.width = `${fitted.width}px`
        root.style.setProperty('--dsr-clip-image-max-height', `${fitted.maxImageHeight}px`)
        const scrollbarWidth = clipCount > 2 ? Math.max(0, list.offsetWidth - list.clientWidth) : 0
        const minWidth = htmlImages
          ? Math.min(HTML_CLIP_PANEL_MIN_WIDTH, Math.max(CLIP_PANEL_MIN_WIDTH, viewportWidth - CARD_MARGIN * 2))
          : CLIP_PANEL_MIN_WIDTH
        const width = Math.min(
          fitted.width + scrollbarWidth,
          Math.max(minWidth, viewportWidth - CARD_MARGIN * 2)
        )
        root.style.width = `${width}px`
        const listRect = list.getBoundingClientRect()
        let contentHeight
        if (clipCount > 2) {
          const third = list.querySelectorAll('.dsr-clip-row')[2]
          contentHeight = third
            ? third.getBoundingClientRect().top - listRect.top + list.scrollTop
            : list.scrollHeight
        } else {
          const visibleRows = list.querySelectorAll('.dsr-clip-row')
          const last = visibleRows[visibleRows.length - 1] ?? list.firstElementChild
          if (last) {
            const lastMargin = parseFloat(getComputedStyle(last).marginBottom) || 0
            contentHeight = last.getBoundingClientRect().bottom - listRect.top + list.scrollTop + lastMargin + listPaddingBottom
          } else {
            contentHeight = list.scrollHeight
          }
        }
        const measuredHeight = header.getBoundingClientRect().height + contentHeight + borderHeight
        // With extra rows, floor keeps the third row's border below the clip
        // edge; without them, ceil avoids a spurious sub-pixel scrollbar.
        const height = clipCount > 2 ? Math.floor(measuredHeight) : Math.ceil(measuredHeight)
        return { width, height, maxImageHeight: fitted.maxImageHeight }
      }
      let frame = measure(clipPanelFit(aspects, viewportWidth, undefined, htmlImages).maxImageHeight)
      const availableHeight = Math.max(1, viewportHeight - CARD_MARGIN * 2)
      if (clipCount > 0 && frame.height > availableHeight) {
        // Short windows must still show all current images (up to two) in
        // full. Search for the largest image-height cap that fits the
        // viewport; the store remains untouched until the caller commits.
        let low = Math.min(CLIP_MIN_IMAGE_HEIGHT, frame.maxImageHeight)
        let high = frame.maxImageHeight
        let best = measure(low)
        if (best.height <= availableHeight) {
          for (let attempt = 0; attempt < 12 && low < high; attempt++) {
            const middle = Math.ceil((low + high) / 2)
            const trial = measure(middle)
            if (trial.height <= availableHeight) {
              best = trial
              low = middle
            } else {
              high = middle - 1
            }
          }
          frame = best
        }
        // If even a minimally readable image cap cannot fit, keep the normal
        // size and let the clamped card's inner list scroll instead of
        // collapsing thumbnails to an unreadable one-pixel strip.
      }
      list.style.overflowY = previousOverflow
      root.style.width = previousWidth
      if (previousMaxImageHeight) root.style.setProperty('--dsr-clip-image-max-height', previousMaxImageHeight)
      else root.style.removeProperty('--dsr-clip-image-max-height')
      return frame
    }

    function ClipThumb({ docId, clip, t, onAspect, onSettled }) {
      const canvasRef = useRef(null)
      const pdfNight = React.useContext(PdfNightContext)
      const [failed, setFailed] = useState(false)
      const [loaded, setLoaded] = useState(false)
      const [shouldLoad, setShouldLoad] = useState(() => typeof IntersectionObserver === 'undefined')
      useEffect(() => {
        if (shouldLoad) return undefined
        const canvas = canvasRef.current
        if (!canvas || typeof IntersectionObserver === 'undefined') {
          setShouldLoad(true)
          return undefined
        }
        const observer = new IntersectionObserver(entries => {
          if (!entries.some(entry => entry.isIntersecting)) return
          observer.disconnect()
          setShouldLoad(true)
        }, { root: canvas.closest('.dsr-clip-list'), rootMargin: '140px 0px' })
        observer.observe(canvas)
        return () => observer.disconnect()
      }, [shouldLoad])
      useEffect(() => {
        if (!shouldLoad) return undefined
        setFailed(false)
        setLoaded(false)
        const image = new Image()
        let cancelled = false
        const settle = () => { if (!cancelled) onSettled?.() }
        image.onload = () => {
          if (cancelled) return
          const canvas = canvasRef.current
          const context = canvas?.getContext?.('2d')
          if (!canvas || !context || image.naturalWidth === 0 || image.naturalHeight === 0) {
            setFailed(true)
            settle()
            return
          }
          const crop = clip.crop
          const sourceWidth = Math.max(1, crop.width * image.naturalWidth)
          const sourceHeight = Math.max(1, crop.height * image.naturalHeight)
          const width = Math.max(1, Math.min(CLIP_IMAGE_CANVAS_MAX_WIDTH, Math.round(sourceWidth)))
          const height = Math.max(1, Math.round(width * sourceHeight / sourceWidth))
          canvas.width = width
          canvas.height = height
          context.imageSmoothingEnabled = true
          context.imageSmoothingQuality = 'high'
          context.filter = pdfNight ? PDF_NIGHT_FILTER : 'none'
          context.drawImage(image, crop.x * image.naturalWidth, crop.y * image.naturalHeight, sourceWidth, sourceHeight, 0, 0, width, height)
          context.filter = 'none'
          onAspect?.(width / height)
          setLoaded(true)
          settle()
        }
        image.onerror = () => {
          if (cancelled) return
          setFailed(true)
          settle()
        }
        image.src = `${APP_BASE}/page?id=${encodeURIComponent(docId)}&n=${clip.pdfPage}&w=${clipPageRenderWidth(clip.crop?.width)}`
        return () => { cancelled = true; image.onload = null; image.onerror = null }
      }, [docId, clip, shouldLoad, pdfNight])
      if (failed) return h('span', { className: 'dsr-clip-crop dsr-clip-failed' }, h(Icon, { name: 'alert', size: 12 }))
      return h('span', { className: 'dsr-clip-crop' },
        h('canvas', { ref: canvasRef, className: cls('dsr-clip-canvas', !loaded && 'is-loading'), 'aria-hidden': true }))
    }

    function ClipPanel({ doc, t, clips, onClose, onJump, onRemove, onClear }) {
      const htmlClips = HTML_DOC_EXTENSIONS.has(doc.extension)
      const anchorRightRef = useRef(null)
      const anchorNeedsSaveRef = useRef(false)
      if (anchorRightRef.current === null) {
        const savedAnchor = readStore('card.clips.anchorRight', null)
        if (typeof savedAnchor === 'boolean') {
          anchorRightRef.current = savedAnchor
        } else {
          const stored = readStore('card.clips', null)
          anchorRightRef.current = stored === null || !Number.isFinite(stored.x) || !Number.isFinite(stored.width) ||
            stored.x + stored.width >= window.innerWidth - 40
          anchorNeedsSaveRef.current = true
        }
      }
      useEffect(() => {
        if (!anchorNeedsSaveRef.current) return
        writeStore('card.clips.anchorRight', anchorRightRef.current)
        anchorNeedsSaveRef.current = false
      }, [])
      const initialFit = clipPanelFit(
        clips.slice(0, 2).map(clip => clip.aspect),
        typeof window === 'undefined' ? 1280 : window.innerWidth,
        undefined,
        htmlClips
      )
      const initialWidth = initialFit.width
      const card = useFloatingCard('clips', {
        initial: () => defaultCardRect(initialWidth, clips.length > 0 ? (htmlClips ? 520 : 420) : (htmlClips ? 190 : 160)),
        minWidth: CLIP_PANEL_MIN_WIDTH,
        minHeight: CLIP_PANEL_MIN_HEIGHT,
        onUserChange: (nextRect, mode, moved) => {
          if (mode === 'move' && moved) {
            const anchoredRight = nextRect.x + nextRect.width >= window.innerWidth - 40
            anchorRightRef.current = anchoredRight
            writeStore('card.clips.anchorRight', anchoredRight)
          }
          // Only replay a fit that was actually deferred during the pointer
          // gesture. A plain click/move must not discard a manual resize.
          if (mode !== 'move') {
            fitPendingRef.current = false
            return
          }
          if (fitPendingRef.current) {
            fitPendingRef.current = false
            setViewportVersion(value => value + 1)
          }
        },
      })
      const rootRef = useRef(null)
      const [aspects, setAspects] = useState({})
      const [mediaVersion, setMediaVersion] = useState(0)
      const [viewportVersion, setViewportVersion] = useState(0)
      const [imageHeight, setImageHeight] = useState(null)
      const visibleClipIdsRef = useRef([])
      const fitPendingRef = useRef(false)
      useEffect(() => {
        const onResize = () => setViewportVersion(value => value + 1)
        window.addEventListener('resize', onResize)
        return () => window.removeEventListener('resize', onResize)
      }, [])
      const visibleAspects = clips.slice(0, 2).map(clip => aspects[clip.id] ?? clip.aspect)
      visibleClipIdsRef.current = clips.slice(0, 2).map(clip => clip.id)
      const visibleAspectKey = visibleAspects.map(clipAspect).join('|')
      const fallbackFit = clipPanelFit(visibleAspects, typeof window === 'undefined' ? 1280 : window.innerWidth, undefined, htmlClips)

      useLayoutEffect(() => {
        const root = rootRef.current
        const list = root?.querySelector('.dsr-clip-list')
        const header = root?.querySelector('.dsr-clip-head')
        const rect = card.rect
        if (!root || !list || !header || rect === null) return
        if (card.draggingRef.current) {
          fitPendingRef.current = true
          return
        }
        const frame = clipPanelFrame(
          root,
          clips.slice(0, 2).map(clip => aspects[clip.id] ?? clip.aspect),
          clips.length,
          window.innerWidth,
          window.innerHeight,
          htmlClips
        )
        if (frame === null) return
        setImageHeight(previous => previous === frame.maxImageHeight ? previous : frame.maxImageHeight)
        // The default card stays 22px from the right edge. Once the user
        // moves it elsewhere, keep that chosen left edge across resizes.
        const next = {
          x: anchorRightRef.current ? window.innerWidth - frame.width - CARD_DEFAULT_RIGHT_GAP : rect.x,
          y: rect.y,
          width: frame.width,
          height: frame.height,
        }
        if (next.x !== rect.x || next.y !== rect.y || next.width !== rect.width || next.height !== rect.height) {
          card.updateRect(next)
        }
      }, [htmlClips, clips, visibleAspectKey, mediaVersion, viewportVersion, card.rect === null, card.updateRect])

      return h('div', {
        ref: rootRef,
        className: 'dsr-clip-card',
        style: { ...card.style, '--dsr-clip-image-max-height': `${imageHeight ?? fallbackFit.maxImageHeight}px` },
        role: 'region',
        'aria-label': t(htmlClips ? 'clipsTitleHtml' : 'clipsTitle'),
      },
        h('div', { className: 'dsr-clip-head', ...card.moveProps },
          h(Icon, { name: 'crop', size: 13 }),
          h('strong', null, t(htmlClips ? 'clipsTitleHtml' : 'clipsTitle')),
          clips.length > 0 ? h('span', { className: 'dsr-clip-count' }, tr(t, 'clipsCount', { n: clips.length })) : null,
          h('button', { type: 'button', className: 'dsr-icon-btn', disabled: clips.length === 0, title: t('clipsClear'), 'aria-label': t('clipsClear'), onClick: onClear }, h(Icon, { name: 'trash', size: 12 })),
          h('button', { type: 'button', className: 'dsr-icon-btn', title: t('close'), 'aria-label': t('close'), onClick: onClose }, h(Icon, { name: 'close', size: 13 })),
          h(CardGrip, null)
        ),
        h('div', { className: 'dsr-clip-list' },
          clips.length === 0
            ? h('div', { className: 'dsr-clip-empty' }, t(HTML_DOC_EXTENSIONS.has(doc.extension) ? 'clipsEmptyHtml' : 'clipsEmpty'))
            : htmlClips
              ? clips.map(clip => {
                const image = clip.kind === 'html-region' ? normalizeHtmlImage(clip.htmlImage) : null
                const meta = h('div', { className: 'dsr-clip-meta' },
                  h('button', { type: 'button', className: 'dsr-clip-page', title: t('clipsJumpHtml'), onClick: () => onJump(clip) },
                    (doc.pages?.[clip.page]?.label || t('htmlOriginalLabel')) + (clip.htmlRegion ? ' · ' + t('htmlRegionLabel') : '')),
                  h('button', { type: 'button', className: 'dsr-mini-btn', title: t('clipsRemove'), 'aria-label': t('clipsRemove'), onClick: () => onRemove(clip.id) }, h(Icon, { name: 'trash', size: 10 }), t('clipsRemove'))
                )
                if (image !== null) {
                  const imageWidth = htmlImageSize(clip.imageWidth)
                  const imageHeight = htmlImageSize(clip.imageHeight)
                  const aspect = clipAspect(imageWidth !== null && imageHeight !== null ? imageWidth / imageHeight : clip.aspect)
                  return h('div', { key: clip.id, className: 'dsr-clip-row is-image is-html-region' },
                    h('button', { type: 'button', className: 'dsr-clip-thumb', title: t('clipsJumpHtml'), 'aria-label': t('quoteRegionOnly'), onClick: () => onJump(clip) },
                      h('img', {
                        className: 'dsr-clip-canvas dsr-clip-html-canvas', src: image, alt: t('quoteRegionOnly'), draggable: false,
                        width: imageWidth ?? undefined, height: imageHeight ?? undefined,
                        style: { maxWidth: `calc(var(--dsr-clip-image-max-height, 320px) * ${aspect.toFixed(4)})` },
                      })),
                    meta
                  )
                }
                return h('div', { key: clip.id, className: cls('dsr-clip-row', 'is-text', clip.htmlRegion && 'is-html-region') },
                  h('button', { type: 'button', className: 'dsr-clip-text', title: clip.text || t('htmlRegionClip'), onClick: () => onJump(clip) }, clip.text || t('htmlRegionClip')),
                  meta
                )
              })
              : clips.map(clip => h('div', { key: clip.id, className: 'dsr-clip-row' },
              h('button', { type: 'button', className: 'dsr-clip-thumb', title: t('clipsJump'), 'aria-label': t('clipsJump'), onClick: () => onJump(clip) },
                h(ClipThumb, {
                  docId: doc.id, clip, t,
                  onAspect: aspect => setAspects(previous => {
                    const current = previous[clip.id] ?? clip.aspect
                    if (Number.isFinite(current) && Math.abs(current - aspect) < 0.001) return previous
                    return { ...previous, [clip.id]: aspect }
                  }),
                  onSettled: () => {
                    if (visibleClipIdsRef.current.includes(clip.id)) setMediaVersion(value => value + 1)
                  },
                })),
              h('div', { className: 'dsr-clip-meta' },
                h('button', { type: 'button', className: 'dsr-clip-page', title: t('clipsJump'), onClick: () => onJump(clip) }, tr(t, 'pdfPageLabel', { n: clip.pdfPage })),
                h('button', { type: 'button', className: 'dsr-mini-btn', title: t('clipsRemove'), 'aria-label': t('clipsRemove'), onClick: () => onRemove(clip.id) }, h(Icon, { name: 'trash', size: 10 }), t('clipsRemove'))
              )
            ))
        ),
        h(CardResizeHandles, { card })
      )
    }

    function OriginalUnavailable({ doc, t, onOpen }) {
      return h('div', { className: 'dsr-reader-col' },
        h('div', { className: 'dsr-scroll' },
          doc.warnings?.length > 0
            ? h('div', { className: 'dsr-warnings' }, doc.warnings.map((warning, index) => h('div', { key: index, className: 'dsr-warning' }, h(Icon, { name: 'alert', size: 13 }), h('span', null, warning))))
            : null,
          h('div', { className: 'dsr-empty-doc' },
            h('div', { className: 'dsr-empty-doc-icon' }, h(Icon, { name: 'file', size: 24 })),
            h('h2', null, t('originalOnlyTitle')),
            h('p', null, t('originalOnlyDesc')),
            h('button', { type: 'button', className: 'dsr-btn dsr-btn-primary', onClick: onOpen },
              h(Icon, { name: 'folder', size: 14 }),
              t('openDoc')
            )
          )
        )
      )
    }

    function SearchDialog({ doc, t, onJump, onClose, onQuery, positionStatus }) {
      const [query, setQuery] = useState('')
      const [options, setOptions] = useState({ caseSensitive: false, wholeWord: false })
      const [active, setActive] = useState(0)
      const [browsing, setBrowsing] = useState(false)
      const panelRef = useRef(null)
      const inputRef = useRef(null)
      const resultRef = useRef(null)
      const card = useFloatingCard('search', { initial: () => defaultCardRect(420, 520), minWidth: 300, minHeight: 220 })
      useModalFocus(true, onClose, panelRef, inputRef)
      const results = useMemo(() => searchBlocks(doc, query, options), [doc, query, options])
      const changeOption = key => {
        setOptions(previous => ({ ...previous, [key]: !previous[key] }))
        setActive(0); setBrowsing(false); onQuery()
      }
      const searchable = doc.blocks.length > 0 || (doc.toc?.length ?? 0) > 0
      const choose = index => {
        if (!results.length) return
        const next = (index + results.length) % results.length
        setActive(next)
        setBrowsing(true)
        onJump(results[next])
        resultRef.current?.focus({ preventScroll: true })
      }
      useEffect(() => {
        if (browsing) panelRef.current?.querySelector('.dsr-search-result.is-active')?.scrollIntoView({ block: 'nearest' })
      }, [active, browsing])
      const onKeyDown = event => {
        if (isKeyboardInput(event.target)) return
        const command = keyboardCommand(event, 'search')
        if (!command) return
        event.preventDefault()
        event.stopPropagation()
        if (command === 'search-input') { setBrowsing(false); inputRef.current?.focus(); inputRef.current?.select(); return }
        if (event.target === resultRef.current || browsing) choose(active + (command === 'previous-result' ? -1 : 1))
        else choose(active)
      }
      const meta = !searchable ? t('searchNoText') : query.trim() === '' ? t('searchEmpty') : !results.length ? t('searchNoResult')
        : tr(t, 'searchResults', { n: results.length }) + (results.length >= SEARCH_RESULT_LIMIT ? ' · ' + t('searchMore') : '')
      return h('div', { className: 'dsr-search-layer', onMouseDown: event => { if (event.target === event.currentTarget) onClose() } },
        h('div', { ref: panelRef, className: cls('dsr-search', browsing && 'is-browsing'), role: 'dialog', 'aria-modal': 'true', 'aria-label': t('search'), onKeyDown, style: { ...card.style, maxHeight: 'none' } },
          h('div', { className: 'dsr-search-head', ...card.moveProps },
            h(Icon, { name: 'search', size: 14 }),
            h('input', {
              ref: inputRef, className: 'dsr-search-input', value: query,
              onFocus: () => setBrowsing(false),
              onChange: event => { setQuery(event.target.value); setActive(0); setBrowsing(false); onQuery() },
              onKeyDown: event => {
                if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && String(event.key).toLowerCase() === 'f') {
                  event.preventDefault(); event.stopPropagation(); inputRef.current?.select(); return
                }
                if (event.key !== 'Enter' || event.isComposing || event.nativeEvent?.isComposing || event.keyCode === 229 || event.ctrlKey || event.metaKey || event.altKey) return
                event.preventDefault(); event.stopPropagation(); choose(active)
              },
              placeholder: t('searchPlaceholder'), 'aria-label': t('searchPlaceholder'), spellCheck: false, autoComplete: 'off',
            }),
            h('button', { type: 'button', className: 'dsr-icon-btn', onClick: onClose, title: t('close'), 'aria-label': t('close') }, h(Icon, { name: 'close', size: 13 })),
            h(CardGrip, null)
          ),
          h('div', { className: 'dsr-search-meta', style: { display: 'flex', gap: '12px', flexWrap: 'wrap' } },
            [['caseSensitive', 'searchCaseSensitive'], ['wholeWord', 'searchWholeWord']].map(([key, label]) =>
              h('label', { key, style: { display: 'inline-flex', alignItems: 'center', gap: '4px', cursor: 'pointer' } },
                h('input', { type: 'checkbox', checked: options[key], onChange: () => changeOption(key) }), t(label)))),
          h('div', { className: 'dsr-search-meta' }, meta),
          positionStatus ? h('div', { className: 'dsr-search-meta', role: 'status' }, t(positionStatus)) : null,
          h('div', { className: 'dsr-search-meta', 'aria-live': 'polite' }, t(browsing ? 'searchBrowseKeys' : 'searchInputKeys')),
          h('div', { className: 'dsr-search-list', ref: resultRef, tabIndex: -1, 'aria-label': t('search') },
            results.map((result, index) => h('button', {
              type: 'button', key: result.blockId + '-' + index,
              className: cls('dsr-search-result', index === active && 'is-active'),
              'aria-current': index === active ? 'true' : undefined,
              onClick: () => choose(index),
            },
              h('span', { className: 'dsr-search-snippet' }, result.prefix, h('mark', null, result.match), result.suffix),
              h('span', { className: 'dsr-search-page' }, Number.isInteger(doc.pages[result.page]?.pdfPage) && doc.pages[result.page].pdfPage >= 1
                ? 'PDF ' + doc.pages[result.page].pdfPage
                : doc.extension === 'pdf' ? 'PDF ' + (result.page + 1) : [result.label, t('searchTextUnit')].filter(Boolean).join(' · '))
            )))
        ),
        h(CardResizeHandles, { card })
      )
    }

    function Diagnostics({ open, onClose, t, boot, doc, engine, problems, onToast }) {
      const panelRef = useRef(null)
      useModalFocus(open, onClose, panelRef)
      if (!open) return null
      const entries = []
      const add = (label, value) => {
        if (value === undefined || value === null || String(value) === '') return
        entries.push([label, String(value)])
      }
      add(t('diagVersion'), boot?.version || pluginVersion || '—')
      add(t('diagEngine'), engine === 'pdfium' ? t('pdfiumEngine') : engine === 'pdfjs' ? t('pdfjsEngine') : '—')
      add('PDF.js', boot?.pdfjs?.module ?? '—')
      add(t('diagModel'), boot === null ? undefined : (boot.model ? formatModel(boot.model) : t('diagNone')))
      add(t('diagOffice'), boot === null ? undefined : (boot.officeAvailable ? '✓' : '—'))
      if (doc !== null) {
        add(t('diagPages'), doc.pages.length)
        add(t('diagBlocks'), doc.blocks.length)
        add(t('diagToc'), doc.toc?.length ?? 0)
        add(t('diagExtraction'), doc.extraction ?? '')
        add(t('diagPath'), doc.path)
      }
      add(t('diagPlatform'), `${navigator.platform || 'unknown'} · dpr ${window.devicePixelRatio || 1}`)
      add(t('diagProblems'), problems.length > 0 ? problems.join(' | ') : t('diagNone'))
      const copy = () => {
        const text = [
          'Study Reader diagnostics',
          ...entries.map(([label, value]) => `${label}: ${value}`),
          `UA: ${navigator.userAgent}`,
        ].join('\n')
        void copyText(text).then(ok => onToast?.(ok ? t('diagCopied') : t('copyFailed')))
      }
      return h('div', {
        className: 'dsr-modal-layer',
        onMouseDown: event => { if (event.target === event.currentTarget) onClose() },
      },
        h('div', {
          ref: panelRef,
          className: 'dsr-modal dsr-modal-narrow',
          role: 'dialog',
          'aria-modal': 'true',
          'aria-labelledby': 'dsr-diag-title',
        },
          h('div', { className: 'dsr-modal-head' },
            h('div', null,
              h('h2', { id: 'dsr-diag-title' }, t('diagnostics')),
              h('p', null, `${t('appName')} · ${boot?.version || pluginVersion || '—'}`)
            ),
            h('button', { type: 'button', className: 'dsr-icon-btn', onClick: onClose, title: t('close'), 'aria-label': t('close') }, h(Icon, { name: 'close', size: 16 }))
          ),
          h('div', { className: 'dsr-diag-body' },
            entries.map(([label, value]) => h('div', { className: 'dsr-diag-row', key: label },
              h('span', { className: 'dsr-diag-label' }, label),
              h('span', { className: 'dsr-diag-value', title: value }, value)
            ))
          ),
          h('div', { className: 'dsr-modal-foot' },
            h('button', { type: 'button', className: 'dsr-btn', onClick: copy }, h(Icon, { name: 'copy', size: 13 }), t('diagCopy')),
            h('button', { type: 'button', className: 'dsr-btn dsr-btn-primary', onClick: onClose }, t('close'))
          )
        )
      )
    }

    function Hero({ t, onOpen, recent, onOpenRecent, loadingPath, boot, onRestore }) {      return h('div', { className: 'dsr-scroll' },
        h('div', { className: 'dsr-hero' },
          h('div', { className: 'dsr-hero-kicker' }, h(Icon, { name: 'spark', size: 13 }), t('appName')),
          h('h1', null, t('welcomeTitle')),
          h('p', { className: 'lead' }, t('welcomeSub')),
          h('div', { className: 'dsr-hero-actions' },
            h('button', { type: 'button', className: 'dsr-btn dsr-btn-primary', onClick: onOpen, disabled: loadingPath !== null },
              h(Icon, { name: 'folder', size: 15 }), t('getStarted')),
            boot?.recentPath
              ? h('button', { type: 'button', className: 'dsr-restore', onClick: onRestore }, t('restoreLast'))
              : null
          ),
          h('div', { className: 'dsr-hero-grid' },
            h('div', { className: 'dsr-hero-card' },
              h('div', { className: 'dsr-hero-card-icon' }, h(Icon, { name: 'book', size: 15 })),
              h('h3', null, t('featureReadTitle')),
              h('p', null, t('featureReadDesc'))
            ),
            h('div', { className: 'dsr-hero-card' },
              h('div', { className: 'dsr-hero-card-icon' }, h(Icon, { name: 'translate', size: 15 })),
              h('h3', null, t('featureTranslateTitle')),
              h('p', null, t('featureTranslateDesc'))
            ),
            h('div', { className: 'dsr-hero-card' },
              h('div', { className: 'dsr-hero-card-icon' }, h(Icon, { name: 'spark', size: 15 })),
              h('h3', null, t('featureModesTitle')),
              h('p', null, t('featureModesDesc'))
            )
          ),
          h('p', { className: 'dsr-supported' }, t('supported')),
          recent.length > 0
            ? h('div', { className: 'dsr-hero-recent' },
              h('h3', null, t('recent')),
              h('div', { className: 'dsr-hero-recent-list' },
                recent.slice(0, 5).map(entry => h('button', {
                  type: 'button',
                  key: entry.path,
                  className: 'dsr-hero-recent-row',
                  onClick: () => onOpenRecent(entry.path),
                  title: entry.path,
                },
                  h(FileBadge, { extension: entry.extension }),
                  h('span', { className: 'dsr-file-main' },
                    h('span', { className: 'dsr-file-name' }, entry.name),
                    h('span', { className: 'dsr-file-sub' }, entry.path)
                  ),
                  h(Icon, { name: 'chevron', size: 13 })
                ))
              )
            )
            : null
        )
      )
    }

    // ── selection toolbar ────────────────────────────────────────────────────

    function SelectionBar({ selection, t, targetLanguage, setTargetLanguage, onTranslate, onAsk, onExplain, onHighlight, onNote, onClip, highlighted = false }) {
      const [lang, setLang] = useState(targetLanguage)
      useEffect(() => { setLang(targetLanguage) }, [targetLanguage])
      const top = selection.rect.top > 82 ? selection.rect.top - 44 : selection.rect.bottom + 10
      const left = Math.min(Math.max(selection.rect.left + selection.rect.width / 2, 150), window.innerWidth - 150)
      const keepSelection = event => event.preventDefault()
      const html = selection.source === 'html'
      const anchorUnavailable = html && selection.htmlAnchor === null
      const unavailableTitle = anchorUnavailable ? t('htmlHighlightUnavailable') : undefined
      const regionNoText = Boolean(selection.htmlRegion) && String(selection.text ?? '').trim() === ''
      const regionTitle = regionNoText ? t('htmlRegionNoText') : undefined
      return h('div', {
        className: 'dsr-selection',
        style: { top, left, transform: 'translateX(-50%)' },
        role: 'toolbar',
        'aria-label': t('selectionTranslate'),
      },
        h('button', { type: 'button', className: 'dsr-selection-btn primary', disabled: regionNoText, title: regionTitle || t('selectionTranslate') + ' (T)', onMouseDown: keepSelection, onClick: () => onTranslate(lang) },
          h(Icon, { name: 'translate', size: 13 }), t('selectionTranslate')),
        h('select', {
          value: lang,
          'aria-label': t('targetLanguage'),
          disabled: regionNoText,
          onChange: event => {
            setLang(event.target.value)
            setTargetLanguage(event.target.value)
          },
        }, TARGET_LANGUAGES.map(([value, zhLabel, enLabel]) => h('option', { key: value, value }, t('source') === 'Source' ? enLabel : zhLabel))),
        selection.source === 'region' || html
          ? h('button', { type: 'button', className: 'dsr-selection-btn', title: t('selectionClip') + ' (Z)', onMouseDown: keepSelection, onClick: onClip },
            h(Icon, { name: 'crop', size: 13 }), t('selectionClip'))
          : null,
        h('button', { type: 'button', className: 'dsr-selection-btn', disabled: anchorUnavailable, title: unavailableTitle || (highlighted ? t('removeHighlight') : t('highlight')) + ' (E)', onMouseDown: keepSelection, onClick: onHighlight }, highlighted ? t('removeHighlight') : t('highlight')),
        h('button', { type: 'button', className: 'dsr-selection-btn', disabled: anchorUnavailable, title: unavailableTitle || t('addNote') + ' (R)', onMouseDown: keepSelection, onClick: onNote }, t('addNote')),
        h('span', { className: 'dsr-selection-sep', 'aria-hidden': true }),
        h('button', { type: 'button', className: 'dsr-selection-btn', disabled: regionNoText, title: regionTitle || t('selectionAsk') + ' (Q)', onMouseDown: keepSelection, onClick: onAsk },
          h(Icon, { name: 'chat', size: 13 }), t('selectionAsk')),
        h('button', { type: 'button', className: 'dsr-selection-btn', disabled: regionNoText, title: regionTitle || t('selectionExplain') + ' (C)', onMouseDown: keepSelection, onClick: onExplain },
          h(Icon, { name: 'spark', size: 13 }), t('selectionExplain'))
      )
    }

    // ── continuous original view ─────────────────────────────────────────────

    const CONTINUOUS_PAGE_MAX_PIXELS = 9_000_000
    const PDFIUM_SUPERSAMPLE = 2
    // Give the page under the reading line a head start before neighbours
    // start fetching/rendering. A jump to an unvisited page should not queue
    // behind the pages above and below it.
    const CONTINUOUS_NEIGHBOUR_DELAY = 600
    // Pages this close to the reading position stay mounted and rendered even
    // after they leave the viewport, so flipping one page back or forward
    // reuses the existing canvas and text layer instead of rebuilding them.
    // Every retained page holds one full-resolution page canvas, so this is a
    // deliberate memory/revisit trade-off rather than a scroll prefetch.
    const CONTINUOUS_NEARBY_PAGES = 2

    function pageHostFor(node) {
      let element = node
      if (element !== null && element !== undefined && element.nodeType !== 1) element = element.parentElement
      if (element === null || element === undefined || typeof element.closest !== 'function') return null
      return element.closest('.dsr-pdf-page-block')
    }

    // One page inside the continuous flow. Pages are mounted as placeholders and
    // only rasterized while the IntersectionObserver marks them near the
    // viewport, so a long PDF does not allocate dozens of full-page canvases.
    const ContinuousPage = React.memo(function ContinuousPage({
      pdfApi, doc, pageNumber, pageWidth, defaultHeight, active, current, adjacent, registerPage, onEngine, t, marks, onEditNote,
    }) {
      const hostRef = useRef(null)
      const canvasRef = useRef(null)
      const textLayerRef = useRef(null)
      const renderTaskRef = useRef(null)
      const textLayerApiRef = useRef(null)
      const renderedRef = useRef(false)
      // Scheduling state kept outside the render effect so that a page turning
      // current can start immediately without cancelling the work already done
      // for a neighbour.
      const startRenderRef = useRef(null)
      const pendingTimerRef = useRef(0)
      const startedRef = useRef(null)
      const currentRef = useRef(current)
      currentRef.current = current
      const adjacentRef = useRef(adjacent)
      adjacentRef.current = adjacent
      const docRef = useRef(doc)
      docRef.current = doc
      const [size, setSize] = useState(null)
      const [rendering, setRendering] = useState(false)
      const [error, setError] = useState('')
      const label = tr(t, 'pdfPageLabel', { n: pageNumber })
      const height = size !== null ? size.height * pageWidth / size.width : defaultHeight

      useEffect(() => {
        registerPage(pageNumber, hostRef.current)
        return () => registerPage(pageNumber, null)
      }, [pageNumber, registerPage])

      useEffect(() => {
        renderedRef.current = false
      }, [pdfApi, pageWidth])

      useEffect(() => {
        if (!active) {
          renderedRef.current = false
          startRenderRef.current = null
          return undefined
        }
        if (pdfApi === null || pageWidth <= 0) return undefined
        if (renderedRef.current) return undefined
        let cancelled = false
        let timer = 0
        let imageController = null
        // Only a page that actually put pixels on its canvas is marked done.
        // A run that lost its canvas mid-flight must stay retryable.
        let painted = false
        // Identity token rather than a boolean: a cancelled render can finish
        // after the next one starts, and it must not clear the new run's flag.
        const runToken = {}
        const run = async () => {
          if (startedRef.current === runToken) return
          startedRef.current = runToken
          if (pendingTimerRef.current !== 0) {
            window.clearTimeout(pendingTimerRef.current)
            pendingTimerRef.current = 0
          }
          setRendering(true)
          setError('')
          if (textLayerRef.current) delete textLayerRef.current.dataset.searchPage
          try {
            const page = await pdfApi.pdf.getPage(pageNumber)
            if (cancelled) return
            const base = page.getViewport({ scale: 1 })
            const viewport = page.getViewport({ scale: pageWidth / base.width })
            const canvas = canvasRef.current
            const textLayerElement = textLayerRef.current
            if (canvas === null || textLayerElement === null) return
            imageController = new AbortController()
            const image = await fetchPageImage(docRef.current, pageNumber, pageWidth, imageController.signal)
            if (cancelled) return
            onEngine?.(image !== null ? 'pdfium' : 'pdfjs')
            textLayerElement.replaceChildren()
            textLayerElement.style.setProperty('--scale-factor', String(viewport.scale))
            textLayerElement.style.setProperty('--total-scale-factor', String(viewport.scale))
            if (image !== null) {
              await paintPageImage(canvas, image, viewport)
              if (cancelled) return
              painted = true
              setSize({ width: viewport.width, height: viewport.height })
            } else {
              let ratio = Math.min(2, Math.max(1.5, window.devicePixelRatio || 1))
              ratio = Math.min(ratio, Math.sqrt(CONTINUOUS_PAGE_MAX_PIXELS / (viewport.width * viewport.height)))
              canvas.width = Math.max(1, Math.floor(viewport.width * ratio))
              canvas.height = Math.max(1, Math.floor(viewport.height * ratio))
              canvas.style.width = `${viewport.width}px`
              canvas.style.height = `${viewport.height}px`
              const context = canvas.getContext('2d', { alpha: false })
              if (context === null) throw new Error('浏览器无法创建 PDF 画布。')
              context.save()
              context.fillStyle = '#ffffff'
              context.fillRect(0, 0, canvas.width, canvas.height)
              context.restore()
              setSize({ width: viewport.width, height: viewport.height })
              const renderTask = page.render({
                canvasContext: context,
                viewport,
                background: '#ffffff',
                transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0],
              })
              renderTaskRef.current = renderTask
              await renderTask.promise
              if (cancelled) return
              painted = true
            }
            const textContent = await page.getTextContent()
            if (cancelled) return
            const textLayer = prepareTextLayer(pdfApi.pdfjs, textContent, viewport)
            textLayerApiRef.current = textLayer.task
            await textLayer.task.render()
            if (cancelled || textLayerRef.current !== textLayerElement) return
            textLayer.commit(textLayerElement)
            textLayerElement.dataset.searchPage = String(pageNumber)
          } catch (renderError) {
            if (cancelled) return
            if (renderError?.name === 'RenderingCancelledException') return
            if (textLayerRef.current) {
              textLayerRef.current.replaceChildren()
              textLayerRef.current.dataset.searchPage = String(pageNumber)
            }
            setError(renderError instanceof Error ? renderError.message : String(renderError))
          } finally {
            if (startedRef.current === runToken) startedRef.current = null
            if (!cancelled) {
              if (painted) renderedRef.current = true
              setRendering(false)
            }
          }
        }
        // The page under the reading position gets the renderer first. Pages
        // already on screen as neighbours wait briefly so a jump to an
        // unvisited page does not queue behind the pages around it.
        startRenderRef.current = run
        if (currentRef.current) {
          void run()
        } else {
          // The page immediately before/after the reading position is the
          // one a page turn needs next. Start it soon after the current page
          // rather than making every neighbour wait the full delay; pages
          // two away stay lazy so a normal page turn does not launch five
          // PDFium renders at once.
          const delay = adjacentRef.current ? 120 : CONTINUOUS_NEIGHBOUR_DELAY
          timer = window.setTimeout(() => { void run() }, delay)
          pendingTimerRef.current = timer
        }
        return () => {
          cancelled = true
          startRenderRef.current = null
          if (startedRef.current === runToken) startedRef.current = null
          if (timer !== 0) window.clearTimeout(timer)
          if (textLayerRef.current) delete textLayerRef.current.dataset.searchPage
          pendingTimerRef.current = 0
          try { imageController?.abort() } catch { /* ignore */ }
          try { renderTaskRef.current?.cancel() } catch { /* ignore */ }
          try { textLayerApiRef.current?.cancel() } catch { /* ignore */ }
          renderTaskRef.current = null
          textLayerApiRef.current = null
        }
      }, [active, pdfApi, pageNumber, pageWidth])

      // A queued neighbour that turns into the page under the reading position
      // starts at once. The render effect itself is left alone, so the canvas
      // and text layer of the page just left behind are not torn down.
      useEffect(() => {
        if (!current || !active || renderedRef.current) return
        startRenderRef.current?.()
      }, [current, active])

      return h('div', {
        ref: hostRef,
        className: cls('dsr-pdf-page-block', current && 'is-current'),
        'data-page': pageNumber,
        style: { width: `${pageWidth}px` },
      },
        h('div', { className: 'dsr-pdf-page-no' }, label),
        h('div', {
          className: 'dsr-pdf-page',
          'data-page': pageNumber,
          style: { width: `${pageWidth}px`, height: `${height}px` },
        },
          active
            ? h(React.Fragment, null,
              h('canvas', { ref: canvasRef, className: 'dsr-pdf-canvas', 'aria-hidden': true }),
              h('div', { ref: textLayerRef, className: 'dsr-pdf-textLayer' }),
              h(AnnotationLayer, { marks, onEdit: onEditNote, t }),
              error !== ''
                ? h('div', { className: 'dsr-pdf-page-placeholder' }, h(Icon, { name: 'alert', size: 13 }), h('span', null, error))
                : rendering || size === null
                  ? h('div', { className: 'dsr-pdf-page-placeholder' }, h(Spinner, null), h('span', null, t('pdfLoadingPage')))
                  : null
            )
            : h('div', { className: 'dsr-pdf-page-placeholder' }, h('span', null, label))
        )
      )
    })

    const ContinuousPdf = React.memo(function ContinuousPdf({ pdfApi, width, doc, pageCount, pageNumber, t, onSelect, onPageChange, onPositionBlock, onEngine, scrollRef, marksByPage, onEditNote, currentAspect }) {
      const pageWidth = width
      const [defaultHeight, setDefaultHeight] = useState(() => Math.round(pageWidth * 1.414))
      const [activePages, setActivePages] = useState(() => new Set())
      const pageElementsRef = useRef(new Map())
      const observerRef = useRef(null)
      const reportedPageRef = useRef(0)
      const lastPageRef = useRef(pageNumber)
      const docRef = useRef(doc)
      const onSelectRef = useRef(onSelect)
      const onPageChangeRef = useRef(onPageChange)
      const onPositionBlockRef = useRef(onPositionBlock)
      docRef.current = doc
      onSelectRef.current = onSelect
      onPageChangeRef.current = onPageChange
      onPositionBlockRef.current = onPositionBlock

      useEffect(() => {
        const previous = lastPageRef.current
        lastPageRef.current = pageNumber
        const jumped = Math.abs(pageNumber - previous) > 1
        setActivePages(prev => {
          if (!jumped && prev.has(pageNumber)) return prev
          const next = jumped ? new Set() : new Set(prev)
          next.add(pageNumber)
          return next
        })
      }, [pageNumber])

      useEffect(() => {
        let cancelled = false
        setDefaultHeight(Math.round(pageWidth * 1.414))
        void (async () => {
          try {
            const first = await pdfApi.pdf.getPage(1)
            if (cancelled) return
            const viewport = first.getViewport({ scale: 1 })
            if (viewport.width > 0) setDefaultHeight(Math.round(pageWidth * viewport.height / viewport.width))
          } catch { /* keep the A4 fallback */ }
        })()
        return () => { cancelled = true }
      }, [pdfApi, pageWidth])

      const registerPage = useCallback((number, element) => {
        const previous = pageElementsRef.current.get(number)
        if (previous === element) return
        if (previous !== undefined && observerRef.current !== null) {
          try { observerRef.current.unobserve(previous) } catch { /* ignore */ }
        }
        if (element === null || element === undefined) {
          pageElementsRef.current.delete(number)
        } else {
          pageElementsRef.current.set(number, element)
          try { observerRef.current?.observe(element) } catch { /* ignore */ }
        }
      }, [])

      useEffect(() => {
        const root = scrollRef.current
        if (root === null || root === undefined) return undefined
        if (typeof IntersectionObserver === 'undefined') {
          const all = new Set()
          for (let number = 1; number <= pageCount; number += 1) all.add(number)
          setActivePages(all)
          return undefined
        }
        const observer = new IntersectionObserver(entries => {
          setActivePages(previous => {
            let changed = false
            const next = new Set(previous)
            for (const entry of entries) {
              const number = Number(entry.target.dataset.page)
              if (!Number.isInteger(number)) continue
              if (entry.isIntersecting) {
                if (!next.has(number)) {
                  next.add(number)
                  changed = true
                }
              } else if (next.delete(number)) {
                changed = true
              }
            }
            return changed ? next : previous
          })
        }, { root, rootMargin: '600px 0px 600px 0px', threshold: 0 })
        observerRef.current = observer
        for (const element of pageElementsRef.current.values()) observer.observe(element)
        return () => {
          observer.disconnect()
          observerRef.current = null
        }
      }, [scrollRef, pageCount])

      // Scroll the container when the pager (or a mode switch) selects a page.
      // reportedPageRef prevents a programmatic scroll from bouncing back into
      // onPageChange.
      useEffect(() => {
        const container = scrollRef.current
        if (container === null || container === undefined) return
        const element = pageElementsRef.current.get(pageNumber)
        if (element === undefined) return
        if (reportedPageRef.current === pageNumber) return
        const top = element.getBoundingClientRect().top - container.getBoundingClientRect().top + container.scrollTop - 10
        container.scrollTo({ top: Math.max(0, top), behavior: 'auto' })
        reportedPageRef.current = pageNumber
      }, [pageNumber, scrollRef, pageCount])

      useEffect(() => {
        const container = scrollRef.current
        if (container === null || container === undefined) return undefined
        let frame = 0
        const update = () => {
          frame = 0
          const line = container.getBoundingClientRect().top + 36
          let current = 1
          for (let number = 1; number <= pageCount; number += 1) {
            const element = pageElementsRef.current.get(number)
            if (element === undefined) continue
            const rect = element.getBoundingClientRect()
            if (rect.top <= line) current = number
            else break
          }
          // A short final page cannot reach the reading line; make the bottom
          // of the scroll container count as the last page explicitly.
          if (container.scrollTop + container.clientHeight >= container.scrollHeight - 4) current = pageCount
          if (current === reportedPageRef.current) return
          reportedPageRef.current = current
          onSelectRef.current?.(null)
          try { window.getSelection()?.removeAllRanges() } catch { /* ignore */ }
          onPageChangeRef.current?.(current)
          const block = blockForPdfPage(docRef.current, current, pageCount, '')
          if (block !== undefined) onPositionBlockRef.current?.(block.id)
        }
        const onScroll = () => {
          if (frame === 0) frame = requestAnimationFrame(update)
        }
        container.addEventListener('scroll', onScroll, { passive: true })
        frame = requestAnimationFrame(update)
        return () => {
          container.removeEventListener('scroll', onScroll)
          if (frame !== 0) cancelAnimationFrame(frame)
        }
      }, [scrollRef, pageCount])

      useEffect(() => {
        const onChange = () => {
          const selection = window.getSelection()
          if (selection === null || selection.isCollapsed || selection.rangeCount === 0) {
            const focused = document.activeElement
            if (focused !== null && typeof focused.closest === 'function' && focused.closest('.dsr-selection') !== null) return
            onSelectRef.current?.(null)
            return
          }
          const range = selection.getRangeAt(0)
          const startElement = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement
          if (startElement !== null && startElement !== undefined && typeof startElement.closest === 'function' && startElement.closest('.dsr-selection') !== null) return
          if (startElement === null || startElement === undefined || typeof startElement.closest !== 'function' || startElement.closest('.dsr-pdf-textLayer') === null) {
            onSelectRef.current?.(null)
            return
          }
          const host = pageHostFor(range.startContainer)
          if (host === null) {
            onSelectRef.current?.(null)
            return
          }
          const page = Number(host.dataset.page)
          if (!Number.isInteger(page)) return
          const text = selection.toString().replace(/\u00a0/g, ' ').trim()
          if (text.length < 2) {
            onSelectRef.current?.(null)
            return
          }
          const rect = range.getBoundingClientRect()
          if (rect.width === 0 && rect.height === 0) return
          const block = blockForPdfPage(docRef.current, page, pageCount, text)
          if (block === undefined) {
            onSelectRef.current?.(null)
            return
          }
          onSelectRef.current?.({
            text: text.slice(0, MAX_SELECTION),
            blockId: block.id,
            page: block.page,
            pdfPage: page,
            crop: cropForRect(host.querySelector('.dsr-pdf-page'), rect),
            rects: rectsForRange(host.querySelector('.dsr-pdf-page'), range),
            crossPage: pageHostFor(range.endContainer) !== host,
            rect: { top: rect.top, left: rect.left, width: rect.width, height: rect.height, bottom: rect.bottom },
            truncated: text.length > MAX_SELECTION,
            source: 'original',
          })
        }
        const unbindWords = bindEnglishWordSelection(scrollRef.current)
        document.addEventListener('selectionchange', onChange)
        return () => { unbindWords(); document.removeEventListener('selectionchange', onChange) }
      }, [pageCount])

      const readingPage = Math.min(Math.max(pageNumber, 1), Math.max(pageCount, 1))
      const nearbyFrom = readingPage - CONTINUOUS_NEARBY_PAGES
      const nearbyTo = readingPage + CONTINUOUS_NEARBY_PAGES

      return h('div', { className: 'dsr-pdf-flow' },
        Array.from({ length: pageCount }, (_, index) => {
          const number = index + 1
          return h(ContinuousPage, {
            key: number,
            pdfApi,
            doc,
            pageNumber: number,
            pageWidth,
            defaultHeight: number === pageNumber && currentAspect ? pageWidth * currentAspect : defaultHeight,
            active: activePages.has(number) || (number >= nearbyFrom && number <= nearbyTo),
            current: number === pageNumber,
            adjacent: Math.abs(number - pageNumber) === 1,
            registerPage,
            marks: marksByPage.get(number), onEditNote,
            onEngine,
            t,
          })
        })
      )
    })

    // ── original view ────────────────────────────────────────────────────────

    function validPageNumbering(value, pageCount = Number.MAX_SAFE_INTEGER) {
      return value && Number.isSafeInteger(value.physicalPage) && value.physicalPage >= 1 && value.physicalPage <= pageCount
        && Number.isSafeInteger(value.printedPage) && value.printedPage >= 1
        ? { physicalPage: value.physicalPage, printedPage: value.printedPage } : null
    }

    function printedPageNumber(physicalPage, numbering) {
      const valid = validPageNumbering(numbering)
      const printed = valid ? physicalPage - valid.physicalPage + valid.printedPage : null
      return Number.isSafeInteger(printed) && printed >= 1 ? printed : null
    }

    function physicalPageNumber(printed, numbering, pageCount) {
      const valid = validPageNumbering(numbering, pageCount)
      if (!valid || !Number.isSafeInteger(printed) || printed < 1) return null
      const physical = printed - valid.printedPage + valid.physicalPage
      return Number.isSafeInteger(physical) && physical >= 1 && physical <= pageCount ? physical : null
    }

    function PageNumberingDialog({ numbering, pageNumber, pageCount, t, onSave, onClose }) {
      const ref = useRef(null)
      const [physical, setPhysical] = useState(String(pageNumber))
      const [printed, setPrinted] = useState(String(printedPageNumber(pageNumber, numbering) ?? 1))
      const [saving, setSaving] = useState(false)
      const [error, setError] = useState('')
      const printedRef = useRef(null)
      const close = () => { if (!saving) onClose() }
      useModalFocus(true, close, ref, printedRef)
      const save = async reset => {
        if (saving) return
        const next = reset ? null : validPageNumbering({ physicalPage: Number(physical), printedPage: Number(printed) }, pageCount)
        if (!reset && !next) { setError(t('numberingInvalid')); return }
        setSaving(true); setError('')
        try { await onSave(next); onClose() }
        catch (err) { setError(err.message) }
        finally { setSaving(false) }
      }
      return h('div', { className: 'dsr-modal-layer', onMouseDown: event => { if (event.target === event.currentTarget) close() } },
        h('div', { className: 'dsr-study-dialog', ref, role: 'dialog', 'aria-modal': true, 'aria-label': t('pageNumbering'), tabIndex: -1 },
          h('div', { className: 'dsr-study-dialog-head' }, h('strong', null, t('pageNumbering')), h('button', { type: 'button', className: 'dsr-icon-btn', disabled: saving, onClick: close, 'aria-label': t('close') }, h(Icon, { name: 'close', size: 14 }))),
          h('form', { className: 'dsr-study-dialog-body', onSubmit: event => { event.preventDefault(); void save(false) } },
            h('p', null, t('numberingHint')),
            h('label', null, t('physicalPage'), h('input', { type: 'number', min: 1, max: pageCount, step: 1, required: true, value: physical, disabled: saving, onChange: event => setPhysical(event.target.value) })),
            h('label', null, t('printedPage'), h('input', { ref: printedRef, type: 'number', min: 1, step: 1, required: true, value: printed, disabled: saving, onChange: event => setPrinted(event.target.value) })),
            h('p', { className: 'dsr-note-meta' }, t('numberingScope')),
            error ? h('div', { className: 'dsr-error-box', role: 'alert' }, error) : null,
            h('div', { className: 'dsr-note-actions' },
              h('button', { type: 'submit', className: 'dsr-btn dsr-btn-primary', disabled: saving }, saving ? t('loading') : t('saveNote')),
              numbering ? h('button', { type: 'button', className: 'dsr-btn', disabled: saving, onClick: () => void save(true) }, t('numberingReset')) : null,
              h('button', { type: 'button', className: 'dsr-btn', disabled: saving, onClick: close }, t('cancel'))))
        ))
    }

    function HtmlOriginalView({ doc, t, annotations, immersive, onNotes, onSelect, onPositionBlock, onProgress, controlsRef, jumpRequest, onShortcutRelease, clearSelectionToken }) {
      const frameRef = useRef(null)
      const bridgeCapabilityRef = useRef('')
      const immersiveRef = useRef(immersive)
      immersiveRef.current = immersive === true
      const annotationsRef = useRef(annotations)
      annotationsRef.current = annotations
      const loadedRef = useRef(false)
      const restoredRef = useRef(false)
      const pendingJumpRef = useRef(null)
      const pendingRestoreRef = useRef(readingPosition(doc.readerPosition, 1) ?? loadReadingPosition(doc.path))
      const [loaded, setLoaded] = useState(false)
      const [positionWarning, setPositionWarning] = useState(doc.readerPositionWarning === true)
      const positionWriterRef = useRef(null)
      if (positionWriterRef.current === null) {
        positionWriterRef.current = readingPositionWriter(position => {
          persistReadingPosition(doc.id, doc.path, position, warning => setPositionWarning(warning))
        }, 220)
      }
      const postToFrame = useCallback(message => {
        try { frameRef.current?.contentWindow?.postMessage({ channel: HTML_CHANNEL, ...message }, '*') } catch { /* frame not ready */ }
      }, [])
      const postAnnotations = useCallback(() => {
        const items = (Array.isArray(annotationsRef.current) ? annotationsRef.current : [])
          .filter(item => item?.htmlAnchor || item?.htmlRegion)
          .map(item => ({ id: item.id, anchor: item.htmlAnchor ?? null, region: item.htmlRegion ?? null }))
        postToFrame({ type: 'annotations', items })
      }, [postToFrame])

      const restoreAndJump = useCallback(() => {
        if (!restoredRef.current) {
          restoredRef.current = true
          const saved = pendingRestoreRef.current
          if (saved !== null && saved.y > 0) postToFrame({ type: 'restore', y: saved.y })
        }
        const pending = pendingJumpRef.current
        if (pending !== null && (Number.isInteger(pending.blockId) || pending.htmlAnchor !== null || pending.htmlRegion !== null)) {
          postToFrame({
            type: 'jump', blockId: pending.blockId,
            anchor: normalizeHtmlAnchor(pending.htmlAnchor, doc),
            region: normalizeHtmlRegion(pending.htmlRegion),
          })
        }
        postToFrame({ type: 'snapshot' })
      }, [doc, postToFrame])

      useEffect(() => {
        const onMessage = event => {
          const frame = frameRef.current
          if (frame === null || event.source !== frame.contentWindow) return
          const data = event.data
          if (data === null || typeof data !== 'object' || data.channel !== HTML_CHANNEL) return
          if (data.type === 'ready') {
            if (typeof data.capability !== 'string' || data.capability.length < 16) return
            // A same-frame navigation or reload creates a new bridge and a new
            // capability. Adopt the latest ready value; this value correlates
            // messages with one bridge instance, not a security boundary
            // against scripts already running inside the document.
            bridgeCapabilityRef.current = data.capability
            loadedRef.current = true
            setLoaded(true)
            restoreAndJump()
            postAnnotations()
            postToFrame({ type: 'immersive', active: immersiveRef.current })
            return
          }
          if (bridgeCapabilityRef.current === '' || data.capability !== bridgeCapabilityRef.current) return
          if (data.type === 'shortcut') {
            if (data.phase === 'keyup') {
              onShortcutRelease?.(
                typeof data.code === 'string' ? data.code : '',
                typeof data.key === 'string' ? data.key : '',
              )
              return
            }
            if (data.phase !== 'keydown' || typeof data.key !== 'string' || data.key.length > 32) return
            // Re-enter the reader's ordinary keyboard path with a synthetic
            // event on the iframe element. The actual keyboard focus remains
            // inside the sandboxed document; only its allowed command is
            // carried across the postMessage boundary.
            try {
              frame.dispatchEvent(new KeyboardEvent('keydown', {
                key: data.key,
                code: typeof data.code === 'string' ? data.code.slice(0, 32) : '',
                altKey: data.altKey === true,
                ctrlKey: data.ctrlKey === true,
                metaKey: data.metaKey === true,
                shiftKey: data.shiftKey === true,
                repeat: data.repeat === true,
                bubbles: true,
                cancelable: true,
              }))
            } catch { /* an old browser without KeyboardEvent construction */ }
            return
          }
          if (data.type === 'position') {
            const y = Number(data.y)
            if (Number.isFinite(y)) {
              const fraction = Math.min(1, Math.max(0, y))
              onProgress?.(Math.round(fraction * 100))
              positionWriterRef.current?.record({ version: 1, pageNumber: 1, x: 0, y: fraction })
            }
            const blockId = Number(data.blockId)
            if (Number.isInteger(blockId) && blockId >= 0 && blockId < doc.blocks.length) onPositionBlock?.(blockId)
            return
          }
          if (data.type === 'selection') {
            const raw = data.selection
            if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) { onSelect?.(null); return }
            const htmlRegion = normalizeHtmlRegion(raw.region)
            if (typeof raw.text !== 'string' && htmlRegion === null) { onSelect?.(null); return }
            const text = typeof raw.text === 'string' ? raw.text.replace(/\u00a0/g, ' ').trim().slice(0, MAX_SELECTION) : ''
            const frameRect = frame.getBoundingClientRect()
            const sourceRect = raw.rect !== null && typeof raw.rect === 'object' ? raw.rect : {}
            const width = Math.max(0, Math.min(frameRect.width, Number(sourceRect.width) || 0))
            const height = Math.max(0, Math.min(frameRect.height, Number(sourceRect.height) || 0))
            if (!(width > 0 && height > 0)) { onSelect?.(null); return }
            const sourceTop = Math.min(frameRect.height - height, Math.max(0, Number(sourceRect.top) || 0))
            const sourceLeft = Math.min(frameRect.width - width, Math.max(0, Number(sourceRect.left) || 0))
            const top = frameRect.top + sourceTop
            const left = frameRect.left + sourceLeft
            const rect = { top, left, width, height, bottom: top + height }
            if (htmlRegion !== null) {
              const htmlImage = normalizeHtmlImage(raw.image)
              const imageInvalid = raw.image !== undefined && raw.image !== null && htmlImage === null
              let blockId = Number(raw.blockId)
              if (!Number.isInteger(blockId) || blockId < 0 || blockId >= doc.blocks.length) {
                blockId = blockForHtmlSelection(doc, text) ?? 0
              }
              const block = doc.blocks[blockId] ?? doc.blocks[0]
              onSelect?.({
                text, blockId: block?.id ?? 0, page: block?.page ?? 0, pdfPage: null, crop: undefined,
                htmlAnchor: null, htmlRegion, rect, source: 'region',
                htmlImage, htmlImagePending: raw.imagePending === true && htmlImage === null,
                htmlImageError: raw.imageError === true || imageInvalid,
                htmlImageWidth: htmlImageSize(raw.imageWidth), htmlImageHeight: htmlImageSize(raw.imageHeight),
                truncated: raw.truncated === true || String(raw.text ?? '').length > MAX_SELECTION,
              })
              return
            }
            if (text.length < 2) { onSelect?.(null); return }
            const htmlAnchor = normalizeHtmlAnchor(raw.anchor, doc)
            let blockId = htmlAnchor ? htmlAnchor.start.blockId : Number(raw.blockId)
            if (!Number.isInteger(blockId) || blockId < 0 || blockId >= doc.blocks.length) {
              blockId = htmlAnchor?.start.blockId ?? blockForHtmlSelection(doc, text) ?? 0
            }
            const block = doc.blocks[blockId] ?? doc.blocks[0]
            onSelect?.({
              text, blockId: block?.id ?? 0, page: block?.page ?? 0, pdfPage: null, crop: undefined,
              htmlAnchor, rect, source: 'html',
              truncated: raw.truncated === true || raw.text.length > MAX_SELECTION,
            })
          }
        }
        window.addEventListener('message', onMessage)
        return () => window.removeEventListener('message', onMessage)
      }, [doc.blocks, onPositionBlock, onProgress, onSelect, onShortcutRelease, postAnnotations, restoreAndJump])

      useEffect(() => {
        if (jumpRequest === null || jumpRequest === undefined ||
            (!Number.isInteger(jumpRequest.blockId) && jumpRequest.htmlAnchor === undefined && jumpRequest.htmlRegion === undefined)) return
        const pending = {
          ...jumpRequest,
          htmlAnchor: normalizeHtmlAnchor(jumpRequest.htmlAnchor, doc),
          htmlRegion: normalizeHtmlRegion(jumpRequest.htmlRegion),
        }
        pendingJumpRef.current = pending
        if (loadedRef.current) postToFrame({ type: 'jump', blockId: pending.blockId, anchor: pending.htmlAnchor, region: pending.htmlRegion })
      }, [jumpRequest?.token, jumpRequest?.blockId, jumpRequest?.htmlAnchor, jumpRequest?.htmlRegion, postToFrame, doc])

      useEffect(() => {
        if (!loadedRef.current) return
        postAnnotations()
      }, [annotations, postAnnotations])

      // P is an immersive-only shortcut. Tell the opaque iframe bridge when
      // that mode changes so it can forward P without taking the letter away
      // from the page in ordinary reading.
      useEffect(() => {
        if (loadedRef.current) postToFrame({ type: 'immersive', active: immersiveRef.current })
      }, [immersive, postToFrame])

      useEffect(() => {
        if (clearSelectionToken > 0) postToFrame({ type: 'clear-selection' })
      }, [clearSelectionToken, postToFrame])

      useEffect(() => {
        const control = command => {
          if (command === 'flush-position') {
            positionWriterRef.current?.flush()
            return true
          }
          if (command === 'scroll-up' || command === 'scroll-down') {
            const height = frameRef.current?.clientHeight || window.innerHeight
            postToFrame({ type: 'scroll', delta: (command === 'scroll-down' ? 1 : -1) * Math.max(240, Math.round(height * 0.8)) })
            return true
          }
          return false
        }
        controlsRef.current = control
        return () => { if (controlsRef.current === control) controlsRef.current = null }
      }, [controlsRef, postToFrame])

      useEffect(() => () => {
        positionWriterRef.current?.flush()
        onSelect?.(null)
      }, [])

      const handleLoad = () => {
        loadedRef.current = true
        setLoaded(true)
        restoreAndJump()
        // The bridge usually announces ready before load; ask again so a slow
        // parent effect can never miss the capability and annotation handshake.
        postToFrame({ type: 'hello' })
      }
      const previewUrl = `${APP_BASE}/preview?id=${encodeURIComponent(doc.id)}`
      return h('div', { className: 'dsr-original dsr-html-original' },
        h('div', { className: 'dsr-original-bar' },
          h(Icon, { name: 'file', size: 12 }),
          h('span', { className: 'dsr-original-hint' }, t('htmlSelectionHint')),
          h('button', { type: 'button', className: 'dsr-btn', title: t('annotationTitleHtml'), onClick: onNotes },
            h(Icon, { name: 'edit', size: 12 }), t('annotationTitleHtml')),
          h('span', { className: 'dsr-engine', title: 'sandbox allow-scripts; opaque origin' }, 'HTML'),
          h('a', { className: 'dsr-btn', href: previewUrl, target: '_blank', rel: 'noreferrer noopener' }, t('originalNewTab'))
        ),
        positionWarning ? h('div', { className: 'dsr-warning', role: 'status', style: { padding: '7px 12px' } }, t('readingPositionFallback')) : null,
        h('div', { className: 'dsr-html-stage' },
          h('iframe', {
            ref: frameRef,
            className: 'dsr-html-frame',
            src: previewUrl,
            title: doc.title || doc.name,
            sandbox: 'allow-scripts',
            referrerPolicy: 'no-referrer',
            onLoad: handleLoad,
          }),
          !loaded ? h('div', { className: 'dsr-original-loading' }, h(Spinner, null), h('span', null, t('htmlLoading'))) : null
        )
      )
    }

    function OriginalView({ doc, t, pdfjsInfo, onSelect, onPositionBlock, onPageChange, jumpRequest, onEngine, annotations, onEditNote, onBookmark, onNotes, controlsRef, searchHit, onSearchStatus }) {
      const marksByPage = useMemo(() => { const map = new Map(); for (const item of annotations) { if (!map.has(item.pdfPage)) map.set(item.pdfPage, []); map.get(item.pdfPage).push(item) } return map }, [annotations])
      const [status, setStatus] = useState('loading')
      const [error, setError] = useState('')
      const [pdfApi, setPdfApi] = useState(null)
      const [positionWarning, setPositionWarning] = useState(doc.readerPositionWarning === true)
      const resumePositionRef = useRef(readingPosition(doc.readerPosition) ?? loadReadingPosition(doc.path))
      const [pageNumber, setPageNumber] = useState(1)
      const [pageCount, setPageCount] = useState(0)
      const [availableWidth, setAvailableWidth] = useState(0)
      const [availableHeight, setAvailableHeight] = useState(0)
      const [naturalSize, setNaturalSize] = useState({ pageNumber: 0, width: 612, height: 792 })
      const [zoom, setZoom] = useState(() => {
        const stored = readStore('pdfZoom', { mode: 'width', percent: 100 })
        return ['width', 'page', 'custom'].includes(stored?.mode)
          ? { mode: stored.mode, percent: Math.min(300, Math.max(25, Number(stored.percent) || 100)) }
          : { mode: 'width', percent: 100 }
      })
      const width = availableWidth <= 0 ? 0 : Math.max(100, Math.min(3600,
        zoom.mode === 'custom' ? naturalSize.width * zoom.percent / 100
          : zoom.mode === 'page' ? Math.min(availableWidth, availableHeight * naturalSize.width / naturalSize.height)
            : availableWidth))
      const [navigation, setNavigation] = useState(null)
      const historyRef = useRef({ back: [], forward: [] })
      const [, refreshHistory] = useState(0)
      const restoringRef = useRef(resumePositionRef.current !== null)
      const pendingPositionRef = useRef(null)
      const positionWriterRef = useRef(null)
      const persistenceStateRef = useRef(null)
      const [pageSize, setPageSize] = useState({ width: 0, height: 0 })
      const [rendering, setRendering] = useState(false)
      const [pageDraft, setPageDraft] = useState('1')
      const [numbering, setNumbering] = useState(null)
      const [numberingReady, setNumberingReady] = useState(false)
      const [numberingError, setNumberingError] = useState('')
      const [numberingReload, setNumberingReload] = useState(0)
      const [numberingOpen, setNumberingOpen] = useState(false)
      const [printedDraft, setPrintedDraft] = useState('')
      const [printedError, setPrintedError] = useState(false)
      const currentPrinted = printedPageNumber(pageNumber, numbering)
      useEffect(() => {
        let alive = true
        const controller = new AbortController()
        const timer = setTimeout(() => controller.abort(), 15000)
        setNumberingReady(false); setNumberingError(''); setNumbering(null)
        void apiGet('/page-numbering?id=' + encodeURIComponent(doc.id), { signal: controller.signal }).then(body => {
          if (!alive) return
          if (body.ok !== true || (body.numbering !== null && !validPageNumbering(body.numbering))) throw new Error(tRef.current('numberingUnavailable'))
          setNumbering(body.numbering); setNumberingReady(true)
        }).catch(err => { if (alive) setNumberingError(err.message) }).finally(() => clearTimeout(timer))
        return () => { alive = false; clearTimeout(timer); controller.abort() }
      }, [doc.id, numberingReload])
      useEffect(() => { setPrintedDraft(currentPrinted === null ? '' : String(currentPrinted)); setPrintedError(false) }, [pageNumber, numbering])
      const saveNumbering = async next => {
        const response = await apiPost('/page-numbering', { docId: doc.id, numbering: next }, { signal: AbortSignal.timeout(15000) })
        const body = await response.json()
        if (body.ok !== true || (body.numbering !== null && !validPageNumbering(body.numbering, pageCount))) throw new Error(body.error?.message || tRef.current('numberingUnavailable'))
        setNumbering(body.numbering)
      }
      const commitPrintedDraft = () => {
        const target = physicalPageNumber(Number(printedDraft), numbering, pageCount)
        if (target === null) { setPrintedError(true); return }
        setPrintedError(false); goPage(target)
      }
      const [engine, setEngine] = useState('')
      const [mode, setMode] = useState(() => readStore('originalMode', 'single') === 'continuous' ? 'continuous' : 'single')
      const stageRef = useRef(null)
      const scrollRef = useRef(null)
      const keyScrollRef = useRef(null)
      const canvasRef = useRef(null)
      const textLayerRef = useRef(null)
      const renderTaskRef = useRef(null)
      const loadingTaskRef = useRef(null)
      const textLayerApiRef = useRef(null)
      const onSelectRef = useRef(onSelect)
      const onPositionBlockRef = useRef(onPositionBlock)
      const onPageChangeRef = useRef(onPageChange)
      const jumpTokenRef = useRef(0)
      const tRef = useRef(t)
      const docRef = useRef(doc)
      const onEngineRef = useRef(onEngine)
      onSelectRef.current = onSelect
      onPositionBlockRef.current = onPositionBlock
      onPageChangeRef.current = onPageChange
      tRef.current = t
      docRef.current = doc
      onEngineRef.current = onEngine

      persistenceStateRef.current = { status, pageNumber, mode, rendering, width }
      const capturePosition = () => captureReadingPosition(scrollRef.current, pageNumber) ?? { version: 1, pageNumber, x: 0, y: 0 }
      const navigateTo = (target, { remember = true, position = null } = {}) => {
        target = Math.min(pageCount, Math.max(1, Math.floor(Number(target) || 1)))
        if (remember) {
          historyRef.current.back.push(capturePosition())
          historyRef.current.back = historyRef.current.back.slice(-80)
          historyRef.current.forward = []
          refreshHistory(n => n + 1)
        }
        onSelectRef.current?.(null)
        try { window.getSelection()?.removeAllRanges() } catch { /* ignore */ }
        restoringRef.current = true
        pendingPositionRef.current = position ?? { pageNumber: target, x: 0, y: 0 }
        setNavigation({ token: Date.now() + Math.random(), pageNumber: target })
        setPageNumber(target)
        setPageDraft(String(target))
      }
      const travel = direction => {
        const source = historyRef.current[direction]
        if (!source.length) return
        const destination = source.pop()
        historyRef.current[direction === 'back' ? 'forward' : 'back'].push(capturePosition())
        refreshHistory(n => n + 1)
        navigateTo(destination.pageNumber, { remember: false, position: destination })
      }
      const changeZoom = next => {
        pendingPositionRef.current = capturePosition()
        restoringRef.current = true
        setNavigation({ token: Date.now() + Math.random(), pageNumber })
        setZoom(next)
        writeStore('pdfZoom', next)
        onSelectRef.current?.(null)
      }
      useEffect(() => {
        if (!pdfApi) return undefined
        let cancelled = false
        void pdfApi.pdf.getPage(pageNumber).then(page => {
          if (cancelled) return
          const size = page.getViewport({ scale: 1 })
          setNaturalSize(old => old.pageNumber === pageNumber && old.width === size.width && old.height === size.height ? old : { pageNumber, width: size.width, height: size.height })
        }).catch(() => {})
        return () => { cancelled = true }
      }, [pdfApi, pageNumber])
      useEffect(() => {
        if (status !== 'ready') return undefined
        const root = scrollRef.current
        if (!root) return undefined
        const onMouse = event => {
          if (event.button !== 3 && event.button !== 4) return
          event.preventDefault(); travel(event.button === 3 ? 'back' : 'forward')
        }
        root.addEventListener('mouseup', onMouse)
        const preventAux = event => { if (event.button === 3 || event.button === 4) event.preventDefault() }
        root.addEventListener('mousedown', preventAux)
        root.addEventListener('auxclick', preventAux)
        return () => { root.removeEventListener('mouseup', onMouse); root.removeEventListener('mousedown', preventAux); root.removeEventListener('auxclick', preventAux) }
      }, [status, pageNumber, pageCount, mode])
      useEffect(() => {
        if (status !== 'ready' || !pendingPositionRef.current || width <= 0) return undefined
        const position = pendingPositionRef.current
        if (position.pageNumber !== pageNumber || naturalSize.pageNumber !== pageNumber) return undefined
        const root = scrollRef.current
        if (!root) return undefined
        return restoreReadingPosition(root, position, width, () => {
          if (pendingPositionRef.current !== position) return
          pendingPositionRef.current = null
          restoringRef.current = false
          root.dispatchEvent(new Event('dsr-position-restored'))
        })
      }, [navigation, width, pageNumber, mode, status, naturalSize])

      useEffect(() => {
        if (status !== 'ready') return undefined
        const root = scrollRef.current
        if (!root) return undefined
        let active = true
        const writer = readingPositionWriter(position => persistReadingPosition(doc.id, doc.path, position, warning => { if (active) setPositionWarning(warning) }))
        positionWriterRef.current = writer
        const record = () => {
          const state = persistenceStateRef.current
          if (!state || state.status !== 'ready' || restoringRef.current || pendingPositionRef.current) return
          if (state.mode === 'single' && state.rendering) return
          const page = root.querySelector('.dsr-pdf-page[data-page="' + state.pageNumber + '"]')
          if (!page?.querySelector('.dsr-pdf-textLayer[data-search-page="' + state.pageNumber + '"]')) return
          const position = captureReadingPosition(root, state.pageNumber)
          if (position) writer.record(position)
        }
        const flush = () => { record(); writer.flush() }
        const hide = () => { if (document.visibilityState === 'hidden') flush() }
        root.addEventListener('scroll', record, { passive: true })
        root.addEventListener('dsr-position-restored', record)
        window.addEventListener('pagehide', flush)
        document.addEventListener('visibilitychange', hide)
        record()
        return () => {
          root.removeEventListener('scroll', record)
          root.removeEventListener('dsr-position-restored', record)
          window.removeEventListener('pagehide', flush)
          document.removeEventListener('visibilitychange', hide)
          active = false
          writer.flush()
          if (positionWriterRef.current === writer) positionWriterRef.current = null
        }
      }, [status, mode, doc.id, doc.path])

      useEffect(() => {
        if (status !== 'ready' || restoringRef.current || pendingPositionRef.current) return
        const position = captureReadingPosition(scrollRef.current, pageNumber)
        const page = scrollRef.current?.querySelector('.dsr-pdf-textLayer[data-search-page="' + pageNumber + '"]')
        if (page && !rendering && position) positionWriterRef.current?.record(position)
      }, [status, pageNumber, rendering, pageSize, mode])

      useSearchMarks(scrollRef, searchHit, pendingPositionRef, onSearchStatus, status + ':' + mode)

      // Surface the active renderer to the panel-level diagnostics.
      useEffect(() => {
        onEngineRef.current?.(engine)
      }, [engine])

      useEffect(() => {
        if (mode === 'continuous') setPageDraft(String(pageNumber))
      }, [mode, pageNumber])

      useEffect(() => {
        if (status !== 'ready' || pageCount <= 0) return
        onPageChangeRef.current?.(pageNumber, pageCount)
      }, [status, pageNumber, pageCount])

      useEffect(() => {
        if (status !== 'ready' || pageCount <= 0 || doc.pages.length === 0) return
        const block = blockForPdfPage(doc, pageNumber, pageCount, '')
        if (block !== undefined) onPositionBlockRef.current?.(block.id)
      }, [doc.pages.length, status, pageNumber, pageCount])

      useEffect(() => {
        if (jumpRequest === null || jumpRequest === undefined) return
        if (status !== 'ready' || pageCount <= 0) return
        if (jumpRequest.token === jumpTokenRef.current) return
        jumpTokenRef.current = jumpRequest.token
        const requestedPage = Number(jumpRequest.pageNumber)
        const target = Number.isInteger(requestedPage) && requestedPage >= 1 && requestedPage <= pageCount
          ? requestedPage
          : pdfPageForBlock(doc, jumpRequest.blockId, pageCount)
        if (target === undefined) return
        navigateTo(target, { position: jumpRequest.position ?? (jumpRequest.crop ? { pageNumber: target, x: jumpRequest.crop.x, y: jumpRequest.crop.y } : null) })
      }, [jumpRequest, status, pageCount, doc])

      const handleContinuousPage = useCallback(next => {
        if (restoringRef.current) return
        setPageNumber(next)
        setPageDraft(String(next))
      }, [])

      const switchMode = next => {
        if (next === mode) return
        const position = capturePosition()
        positionWriterRef.current?.record(position)
        positionWriterRef.current?.flush()
        pendingPositionRef.current = position
        restoringRef.current = true
        setNavigation({ token: Date.now() + Math.random(), pageNumber })
        onSelectRef.current?.(null)
        try { window.getSelection()?.removeAllRanges() } catch { /* ignore */ }
        setMode(next)
        writeStore('originalMode', next)
      }

      useEffect(() => {
        let cancelled = false
        let pdfDocument = null
        onSelectRef.current?.(null)
        setStatus('loading')
        setError('')
        setPdfApi(null)
        setPageCount(0)
        restoringRef.current = true
        pendingPositionRef.current = null
        setPageNumber(1)
        setPageDraft('1')
        setPageSize({ width: 0, height: 0 })
        setRendering(false)
        setEngine('')
        void (async () => {
          try {
            if (pdfjsInfo === undefined || pdfjsInfo === null) {
              throw new Error(tRef.current('pdfjsUnavailable'))
            }
            const pdfjs = await loadPdfjs(pdfjsInfo)
            if (cancelled) return
            const previewUrl = `${APP_BASE}/preview?id=${encodeURIComponent(doc.id)}`
            const common = {
              cMapUrl: vendorUrl(pdfjsInfo.cMapUrl),
              cMapPacked: true,
              standardFontDataUrl: vendorUrl(pdfjsInfo.standardFontDataUrl),
              wasmUrl: vendorUrl(pdfjsInfo.wasmUrl),
              iccUrl: vendorUrl(pdfjsInfo.iccUrl),
              isEvalSupported: false,
              useSystemFonts: true,
              verbosity: 0,
            }
            let loaded = null
            if (doc.extension === 'pdf') {
              // Load the PDF by URL so PDF.js uses the host's byte-range
              // endpoint. Large scanned PDFs are routinely hundreds of
              // megabytes; downloading and copying the whole file into the
              // renderer before the first page appears freezes the panel and
              // doubles memory use. The host serves Range requests directly
              // from disk, and disableAutoFetch keeps PDF.js from walking the
              // whole file for text.
              const task = pdfjs.getDocument({
                ...common,
                url: previewUrl,
                disableAutoFetch: true,
                rangeChunkSize: 1024 * 1024,
              })
              loadingTaskRef.current = task
              loaded = await task.promise
            } else {
              // Converted Office files are already a small in-memory PDF.
              const task = pdfjs.getDocument({
                ...common,
                url: previewUrl,
                disableAutoFetch: true,
                rangeChunkSize: 262144,
              })
              loadingTaskRef.current = task
              loaded = await task.promise
            }
            loadingTaskRef.current = null
            pdfDocument = loaded
            if (cancelled) {
              try { void pdfDocument.destroy().catch(() => {}) } catch { /* ignore */ }
              pdfDocument = null
              return
            }
            const position = readingPosition(resumePositionRef.current, pdfDocument.numPages) ?? { version: 1, pageNumber: 1, x: 0, y: 0 }
            pendingPositionRef.current = position
            restoringRef.current = true
            setPageNumber(position.pageNumber)
            setPageDraft(String(position.pageNumber))
            setNavigation({ token: Date.now() + Math.random(), pageNumber: position.pageNumber })
            setPdfApi({ pdfjs, pdf: pdfDocument })
            setPageCount(pdfDocument.numPages)
            setStatus('ready')
            const first = blockForPdfPage(docRef.current, position.pageNumber, pdfDocument.numPages, '')
            if (first !== undefined) onPositionBlockRef.current?.(first.id)
          } catch (loadError) {
            if (cancelled) return
            const message = loadError instanceof Error ? loadError.message : String(loadError)
            const password = loadError?.name === 'PasswordException'
              || message === 'password-protected'
              || /password/i.test(message)
            setError(password ? tRef.current('pdfPassword') : message === 'pdfjs-unavailable' ? tRef.current('pdfjsUnavailable') : message)
            setStatus('error')
          }
        })()
        return () => {
          cancelled = true
          try { renderTaskRef.current?.cancel() } catch { /* ignore */ }
          try { textLayerApiRef.current?.cancel() } catch { /* ignore */ }
          try { loadingTaskRef.current?.destroy()?.catch?.(() => {}) } catch { /* ignore */ }
          renderTaskRef.current = null
          textLayerApiRef.current = null
          loadingTaskRef.current = null
          if (pdfDocument !== null) {
            try { void pdfDocument.destroy().catch(() => {}) } catch { /* ignore */ }
          }
        }
      }, [doc.id, pdfjsInfo?.module])

      useEffect(() => {
        if (status !== 'ready') return undefined
        const element = scrollRef.current
        if (element === null) return undefined
        const measure = () => {
          // Measure the scroll container's border box, not the stage inside
          // it. The stage loses 16 px when a vertical scrollbar appears, so
          // measuring it re-rendered the current page at a new width (and
          // re-requested every visible page image) right after first paint.
          // The container width is stable; subtract both 16 px paddings and
          // one scrollbar allowance, then quantize to 16 px.
          const available = Math.max(260, element.getBoundingClientRect().width - 48)
          // Fit the page to the reading area. The cap only guards against
          // absurdly wide windows; it must stay high enough that ordinary
          // desktop panels render the page at full size.
          const next = Math.floor(Math.min(1440, available) / 16) * 16
          // ResizeObserver also fires when the rendered page height changes.
          // Only treat a real width change as a re-render trigger.
          setAvailableWidth(previous => Math.abs(previous - next) < 8 ? previous : next)
          const height = Math.max(120, element.clientHeight - 44)
          setAvailableHeight(previous => Math.abs(previous - height) < 4 ? previous : height)
        }
        measure()
        if (typeof ResizeObserver === 'undefined') {
          window.addEventListener('resize', measure)
          return () => window.removeEventListener('resize', measure)
        }
        const observer = new ResizeObserver(measure)
        observer.observe(element)
        return () => observer.disconnect()
      }, [status, mode, scrollRef])

      useEffect(() => {
        if (status !== 'ready' || pdfApi === null || width <= 0 || mode !== 'single') return undefined
        let cancelled = false
        let imageController = null
        setRendering(true)
        setError('')
        if (textLayerRef.current) delete textLayerRef.current.dataset.searchPage
        const run = async () => {
          try {
            const page = await pdfApi.pdf.getPage(pageNumber)
            if (cancelled) return
            const base = page.getViewport({ scale: 1 })
            const scale = width / base.width
            const viewport = page.getViewport({ scale })
            const canvas = canvasRef.current
            const textLayerElement = textLayerRef.current
            if (canvas === null || textLayerElement === null) return
            imageController = new AbortController()
            const image = await fetchPageImage(docRef.current, pageNumber, width, imageController.signal)
            if (cancelled) return
            setEngine(image !== null ? 'pdfium' : 'pdfjs')
            textLayerElement.replaceChildren()
            textLayerElement.style.setProperty('--scale-factor', String(viewport.scale))
            textLayerElement.style.setProperty('--total-scale-factor', String(viewport.scale))
            if (image !== null) {
              await paintPageImage(canvas, image, viewport)
              if (cancelled) return
              setPageSize({ width: viewport.width, height: viewport.height })
            } else {
              // Supersample on ordinary 1x displays and render at native
              // density on HiDPI ones (both capped at 2x). Under-sampling the
              // reading surface makes every glyph look washed out.
              let ratio = Math.min(2, Math.max(1.5, window.devicePixelRatio || 1))
              // Bound the canvas backing store so a pathological page or a
              // 4K display cannot exhaust the renderer process. A single A4
              // page at 1440 CSS px wide and 2x is ~11.7 MP, below this cap.
              const maxPixels = 12_000_000
              ratio = Math.min(ratio, Math.sqrt(maxPixels / (viewport.width * viewport.height)))
              canvas.width = Math.max(1, Math.floor(viewport.width * ratio))
              canvas.height = Math.max(1, Math.floor(viewport.height * ratio))
              canvas.style.width = `${viewport.width}px`
              canvas.style.height = `${viewport.height}px`
              const context = canvas.getContext('2d', { alpha: false })
              if (context === null) throw new Error('浏览器无法创建 PDF 画布。')
              // With alpha disabled the backing store starts black; paint the
              // paper first so pages with transparent backgrounds stay white.
              context.save()
              context.fillStyle = '#ffffff'
              context.fillRect(0, 0, canvas.width, canvas.height)
              context.restore()
              const renderTask = page.render({
                canvasContext: context,
                viewport,
                background: '#ffffff',
                transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0],
              })
              renderTaskRef.current = renderTask
              await renderTask.promise
              if (cancelled) return
              setPageSize({ width: viewport.width, height: viewport.height })
            }
            const textContent = await page.getTextContent()
            if (cancelled) return
            const textLayer = prepareTextLayer(pdfApi.pdfjs, textContent, viewport)
            textLayerApiRef.current = textLayer.task
            await textLayer.task.render()
            if (cancelled || textLayerRef.current !== textLayerElement) return
            textLayer.commit(textLayerElement)
            textLayerElement.dataset.searchPage = String(pageNumber)
            setPageSize({ width: viewport.width, height: viewport.height })
            setPageDraft(String(pageNumber))
          } catch (renderError) {
            if (cancelled) return
            if (renderError?.name === 'RenderingCancelledException') return
            if (textLayerRef.current) {
              textLayerRef.current.replaceChildren()
              textLayerRef.current.dataset.searchPage = String(pageNumber)
            }
            setError(renderError instanceof Error ? renderError.message : String(renderError))
          } finally {
            if (!cancelled) setRendering(false)
          }
        }
        void run()
        return () => {
          cancelled = true
          try { imageController?.abort() } catch { /* ignore */ }
          try { renderTaskRef.current?.cancel() } catch { /* ignore */ }
          try { textLayerApiRef.current?.cancel() } catch { /* ignore */ }
          renderTaskRef.current = null
          textLayerApiRef.current = null
        }
      }, [status, pdfApi, pageNumber, width, mode])

      useEffect(() => {
        if (status !== 'ready' || mode !== 'single') return
        scrollRef.current?.scrollTo({ top: 0, behavior: 'auto' })
      }, [status, pageNumber, mode])

      useEffect(() => {
        if (status !== 'ready' || pageCount === 0 || mode !== 'single') return
        onSelectRef.current?.(null)
        const block = blockForPdfPage(docRef.current, pageNumber, pageCount, '')
        if (block !== undefined) onPositionBlockRef.current?.(block.id)
      }, [status, pageNumber, pageCount, mode])

      useEffect(() => {
        if (status !== 'ready' || mode !== 'single') return undefined
        const layer = textLayerRef.current
        if (layer === null) return undefined
        const onChange = () => {
          const selection = window.getSelection()
          if (selection === null || selection.isCollapsed || selection.rangeCount === 0) {
            const focused = document.activeElement
            if (focused !== null && typeof focused.closest === 'function' && focused.closest('.dsr-selection') !== null) return
            onSelectRef.current?.(null)
            return
          }
          const range = selection.getRangeAt(0)
          if (!layer.contains(range.commonAncestorContainer)) {
            onSelectRef.current?.(null)
            return
          }
          const text = selection.toString().replace(/\u00a0/g, ' ').trim()
          if (text.length < 2) {
            onSelectRef.current?.(null)
            return
          }
          const rect = range.getBoundingClientRect()
          if (rect.width === 0 && rect.height === 0) return
          const block = blockForPdfPage(docRef.current, pageNumber, pageCount, text)
          if (block === undefined) {
            onSelectRef.current?.(null)
            return
          }
          onSelectRef.current?.({
            text: text.slice(0, MAX_SELECTION),
            blockId: block.id,
            page: block.page,
            pdfPage: pageNumber,
            crop: cropForRect(textLayerRef.current?.closest('.dsr-pdf-page'), rect),
            rects: rectsForRange(textLayerRef.current?.closest('.dsr-pdf-page'), range),
            rect: { top: rect.top, left: rect.left, width: rect.width, height: rect.height, bottom: rect.bottom },
            truncated: text.length > MAX_SELECTION,
            source: 'original',
          })
        }
        const unbindWords = bindEnglishWordSelection(layer)
        document.addEventListener('selectionchange', onChange)
        return () => { unbindWords(); document.removeEventListener('selectionchange', onChange) }
      }, [status, pageNumber, pageCount, mode])

      const goPage = next => {
        const target = Math.min(pageCount, Math.max(1, Number(next) || 1))
        if (target === pageNumber) {
          setPageDraft(String(pageNumber))
          return
        }
        navigateTo(target)
      }

      const handleRegion = useCallback(({ pageNumber: pdfPage, rect, crop }) => {
        const block = blockForPdfPage(docRef.current, pdfPage, pageCount, '')
        if (block === undefined) return
        onSelectRef.current?.({
          text: '',
          blockId: block.id,
          page: block.page,
          pdfPage,
          crop,
          rect,
          source: 'region',
        })
      }, [pageCount])

      useRegionSelection(scrollRef, status === 'ready', handleRegion)

      const commitPageDraft = () => {
        const next = Number(pageDraft)
        if (Number.isInteger(next) && next >= 1 && next <= pageCount) goPage(next)
        else setPageDraft(String(pageNumber))
      }

      useEffect(() => {
        const root = scrollRef.current
        if (status !== 'ready' || !root) return undefined
        const scroller = createReaderKeyScroll(root)
        keyScrollRef.current = scroller
        return () => {
          scroller.destroy()
          if (keyScrollRef.current === scroller) keyScrollRef.current = null
        }
      }, [status, doc.id, mode])

      useEffect(() => {
        const control = (command, event) => {
          if (status !== 'ready') return false
          if (command !== 'scroll-up' && command !== 'scroll-down') keyScrollRef.current?.stop()
          const root = scrollRef.current
          if (!root) return false
          if (command === 'flush-position') {
            if (!restoringRef.current && !pendingPositionRef.current) {
              const position = capturePosition()
              positionWriterRef.current?.record(position)
            }
            positionWriterRef.current?.flush()
          } else if (command === 'previous-page' || command === 'next-page') goPage(pageNumber + (command === 'next-page' ? 1 : -1))
          else if (command === 'scroll-up' || command === 'scroll-down') {
            if (event) keyScrollRef.current?.start(event.code || event.key, command === 'scroll-down' ? 1 : -1, event.repeat)
          }
          else if (command === 'back' || command === 'forward') travel(command)
          else if (command === 'page-number') {
            const pager = root.closest('.dsr-original')
            const input = pager?.querySelector('.dsr-printed-page-input') || pager?.querySelector('.dsr-pdf-page-input')
            input?.focus({ preventScroll: true }); input?.select()
          } else if (command === 'zoom-in' || command === 'zoom-out') changeZoom({ mode: 'custom', percent: Math.min(300, Math.max(25, Math.round(width / naturalSize.width * 100) + (command === 'zoom-in' ? 25 : -25))) })
          else return false
          return true
        }
        controlsRef.current = control
        return () => { if (controlsRef.current === control) controlsRef.current = null }
      })

      useEffect(() => {
        const root = scrollRef.current
        if (status !== 'ready' || !root) return undefined
        return bindReaderWheel(root, command => controlsRef.current?.(command))
      }, [status, controlsRef])

      const fallbackUrl = `${APP_BASE}/preview?id=${encodeURIComponent(doc.id)}`
      return h('div', { className: 'dsr-original' },
        h('div', { className: 'dsr-original-bar' },
          h(Icon, { name: 'file', size: 12 }),
          h('span', { className: 'dsr-original-hint' }, t('pdfSelectionHint')),
          engine === ''
            ? null
            : h('span', {
              className: cls('dsr-engine', engine === 'pdfjs' && 'is-fallback'),
              title: engine === 'pdfium' ? t('pdfiumEngine') : t('pdfjsEngine'),
            }, engine === 'pdfium' ? 'PDFium' : 'PDF.js'),
          h('div', { className: 'dsr-zoom', role: 'group', 'aria-label': t('zoomLabel') },
            h('button', { type: 'button', className: 'dsr-icon-btn', title: t('navBack') + ' (Alt+← / Alt+A)', 'aria-label': t('navBack'), disabled: !historyRef.current.back.length, onClick: () => travel('back') }, '↶'),
            h('button', { type: 'button', className: 'dsr-icon-btn', title: t('navForward') + ' (Alt+→ / Alt+D)', 'aria-label': t('navForward'), disabled: !historyRef.current.forward.length, onClick: () => travel('forward') }, '↷'),
            h('button', { type: 'button', className: 'dsr-icon-btn', 'aria-label': t('zoomLabel') + ' −', title: t('zoomLabel') + ' (− / ' + t('zoomWheelOut') + ')', disabled: status !== 'ready', onClick: () => changeZoom({ mode: 'custom', percent: Math.max(25, Math.round(width / naturalSize.width * 100) - 25) }) }, '−'),
            h('select', { className: 'dsr-select', value: zoom.mode === 'custom' ? String(zoom.percent) : zoom.mode, 'aria-label': t('zoomLabel'), disabled: status !== 'ready', onChange: event => changeZoom(['width','page'].includes(event.target.value) ? { mode: event.target.value, percent: zoom.percent } : { mode: 'custom', percent: Number(event.target.value) }) },
              h('option', { value: 'width' }, t('zoomWidth')), h('option', { value: 'page' }, t('zoomPage')),
              [...new Set([25,50,75,100,125,150,175,200,250,300,zoom.percent])].sort((a,b)=>a-b).map(value => h('option', { key: value, value: String(value) }, value + '%'))),
            h('button', { type: 'button', className: 'dsr-icon-btn', 'aria-label': t('zoomLabel') + ' +', title: t('zoomLabel') + ' (+ / ' + t('zoomWheelIn') + ')', disabled: status !== 'ready', onClick: () => changeZoom({ mode: 'custom', percent: Math.min(300, Math.round(width / naturalSize.width * 100) + 25) }) }, '+')
          ),
          h('div', { className: 'dsr-pdf-mode', role: 'group', 'aria-label': t('pageMode') },
            h('button', {
              type: 'button',
              className: cls('dsr-seg-btn', mode === 'single' && 'on'),
              'aria-pressed': mode === 'single',
              onClick: () => switchMode('single'),
            }, t('singlePage')),
            h('button', {
              type: 'button',
              className: cls('dsr-seg-btn', mode === 'continuous' && 'on'),
              'aria-pressed': mode === 'continuous',
              onClick: () => switchMode('continuous'),
            }, t('continuousPages'))
          ),
          h('div', { className: 'dsr-pdf-pager' },
            h('button', {
              type: 'button',
              className: 'dsr-icon-btn',
              disabled: status !== 'ready' || pageNumber <= 1,
              onClick: () => goPage(pageNumber - 1),
              title: t('prevPage') + ' (← / A)',
              'aria-label': t('prevPage'),
            }, h('span', { style: { display: 'flex', transform: 'rotate(180deg)' } }, h(Icon, { name: 'chevron', size: 13 }))),
            h('span', { className: 'dsr-pdf-count' }, t('physicalPage')),
            h('input', {
              className: 'dsr-pdf-page-input',
              inputMode: 'numeric',
              value: pageDraft,
              onChange: event => setPageDraft(event.target.value.replace(/[^\d]/g, '')),
              onKeyDown: event => {
                if (event.nativeEvent.isComposing || event.keyCode === 229) return
                if (event.key === 'Enter' || event.key === 'Escape') {
                  event.preventDefault(); event.stopPropagation()
                  if (event.key === 'Enter') commitPageDraft()
                  else setPageDraft(String(pageNumber))
                  scrollRef.current?.focus({ preventScroll: true })
                }
              },
              'aria-label': t('pageInput'), title: t('pageInput') + ' (G)',
              disabled: status !== 'ready',
            }),
            h('span', { className: 'dsr-pdf-count' }, `/ ${pageCount || '—'}`),
            h('button', {
              type: 'button',
              className: 'dsr-icon-btn',
              disabled: status !== 'ready' || pageNumber >= pageCount,
              onClick: () => goPage(pageNumber + 1),
              title: t('nextPage') + ' (→ / D)',
              'aria-label': t('nextPage'),
            }, h(Icon, { name: 'chevron', size: 13 }))
          ),
          numbering ? h('div', { className: 'dsr-pdf-pager' },
            h('label', { className: 'dsr-pdf-count', htmlFor: 'dsr-printed-page' }, t('printedPage')),
            h('input', {
              id: 'dsr-printed-page', className: 'dsr-pdf-page-input dsr-printed-page-input', inputMode: 'numeric', value: printedDraft,
              placeholder: '—', disabled: status !== 'ready', 'aria-label': t('printedPage'), 'aria-invalid': printedError,
              title: t('printedPage') + ' (G)',
              onChange: event => { setPrintedDraft(event.target.value.replace(/[^\d]/g, '')); setPrintedError(false) },
              onKeyDown: event => {
                if (event.nativeEvent.isComposing || event.keyCode === 229) return
                if (event.key === 'Enter' || event.key === 'Escape') {
                  event.preventDefault(); event.stopPropagation()
                  if (event.key === 'Enter') { if (physicalPageNumber(Number(printedDraft), numbering, pageCount) === null) { setPrintedError(true); return }; commitPrintedDraft() }
                  else { setPrintedDraft(currentPrinted === null ? '' : String(currentPrinted)); setPrintedError(false) }
                  scrollRef.current?.focus({ preventScroll: true })
                }
              },
            })) : null,
          h('button', { type: 'button', className: 'dsr-btn', disabled: status !== 'ready' || !numberingReady, onClick: () => setNumberingOpen(true) }, t('pageNumbering')),
          h('button', { type: 'button', className: 'dsr-btn', disabled: status !== 'ready', onClick: () => onBookmark(pageNumber), title: t('pageBookmark') }, '◆'),
          h('button', { type: 'button', className: 'dsr-btn', onClick: onNotes }, t('annotations')),
          h('a', { className: 'dsr-btn', href: fallbackUrl, target: '_blank', rel: 'noreferrer noopener' }, t('originalNewTab'))
        ),
        engine === 'pdfjs'
          ? h('div', { className: 'dsr-original-warnings' },
            h('div', { className: 'dsr-warning' }, h(Icon, { name: 'alert', size: 12 }), h('span', null, tr(t, 'pdfCompatWarning', { version: pluginVersion || '?' }))))
          : null,
        numberingOpen ? h(PageNumberingDialog, { numbering, pageNumber, pageCount, t, onSave: saveNumbering, onClose: () => setNumberingOpen(false) }) : null,
        numberingError ? h('div', { className: 'dsr-warning', role: 'status', style: { padding: '7px 12px' } }, t('numberingUnavailable'), ' ', h('button', { type: 'button', className: 'dsr-mini-btn', onClick: () => setNumberingReload(value => value + 1) }, t('numberingRetry'))) : null,
        printedError ? h('div', { className: 'dsr-warning', role: 'alert', style: { padding: '7px 12px' } }, t('printedJumpInvalid')) : null,
        positionWarning ? h('div', { className: 'dsr-warning', role: 'status', style: { padding: '7px 12px' } }, t('readingPositionFallback')) : null,
        status === 'loading'
          ? h('div', { className: 'dsr-original-loading' }, h(Spinner, null), h('span', null, t('originalLoading')))
          : status === 'error'
            ? h(React.Fragment, null,
              h('div', { className: 'dsr-pdf-fallback', style: { margin: '14px auto' } },
                h('h3', null, t('pdfRenderFailed')),
                h('p', null, error),
                h('a', { className: 'dsr-btn', href: fallbackUrl, target: '_blank', rel: 'noreferrer noopener' }, t('originalNewTab'))
              ),
              // Keep a readable original even when the selectable PDF.js
              // layer cannot load (for example, a blocked dynamic import).
              h('iframe', {
                className: 'dsr-native-frame',
                src: fallbackUrl,
                title: doc.name,
              })
            )
            : h('div', { className: 'dsr-pdf-scroll', ref: scrollRef, tabIndex: 0, 'aria-label': doc.name },
              mode === 'single' && error !== ''
                ? h('div', { className: 'dsr-inline-error', style: { margin: '0 auto 14px', maxWidth: 760 } }, h(Icon, { name: 'alert', size: 13 }), h('span', null, error))
                : null,
              mode === 'single'
                ? h('div', { className: 'dsr-pdf-stage', ref: stageRef },
                  width > 0
                    ? h('div', {
                      className: 'dsr-pdf-page',
                      'data-page': pageNumber,
                      style: {
                        width: `${pageSize.width > 0 ? pageSize.width : width}px`,
                        height: `${pageSize.height > 0 ? pageSize.height : Math.round(width * 1.4)}px`,
                      },
                    },
                      h('canvas', { ref: canvasRef, className: 'dsr-pdf-canvas', 'aria-hidden': true }),
                      h('div', { ref: textLayerRef, className: 'dsr-pdf-textLayer' }),
                      h(AnnotationLayer, { marks: marksByPage.get(pageNumber), onEdit: onEditNote, t }),
                      rendering || pageSize.width === 0
                        ? h('div', { className: 'dsr-pdf-busy' }, h(Spinner, null), t('pdfLoadingPage'))
                        : null
                    )
                    : h('div', { className: 'dsr-original-loading' }, h(Spinner, null), h('span', null, t('pdfLoadingPage')))
                )
                : h('div', { className: 'dsr-pdf-flow', ref: stageRef },
                  width > 0
                    ? h(ContinuousPdf, {
                      key: doc.id,
                      pdfApi,
                      width,
                      doc,
                      pageCount,
                      pageNumber,
                      t,
                      onSelect,
                      onPageChange: handleContinuousPage,
                      onPositionBlock: blockId => { if (!restoringRef.current) onPositionBlockRef.current?.(blockId) },
                      onEngine: setEngine,
                      marksByPage, onEditNote,
                      currentAspect: naturalSize.pageNumber === pageNumber ? naturalSize.height / naturalSize.width : null,
                      scrollRef,
                    })
                    : h('div', { className: 'dsr-original-loading' }, h(Spinner, null), h('span', null, t('pdfLoadingPage')))
                )
            )
      )
    }

    function AnnotationLayer({ marks = [], onEdit, t }) {
      if (!marks.length) return null
      return h('div', { className: 'dsr-mark-layer' }, marks.map((item,index) => {
        const rects = item.rects?.length ? item.rects : item.crop ? [item.crop] : []
        const first = rects[0]
        return h(React.Fragment, { key: item.id },
          rects.map((rect,i) => h('div', { key: i, className: 'dsr-mark', style: { left: rect.x*100+'%', top: rect.y*100+'%', width: rect.width*100+'%', height: rect.height*100+'%' } })),
          h('button', { type: 'button', className: 'dsr-mark-note', title: item.note || item.quote || t('noQuote'), 'aria-label': t('editNote'), onClick: () => onEdit?.(item), style: { left: first ? Math.min(96, first.x*100)+'%' : '1%', top: first ? Math.max(0, first.y*100)+'%' : 1 + index*2+'%' } }, item.type === 'bookmark' ? '◆' : '✎'))
      }))
    }

    // Math-heavy PDFs split one visual line into several text blocks (a fraction's
    // numerator, denominator and glyphs land in different blocks), so raw block
    // rectangles must be clustered into per-line highlight bands first. Separate
    // citations on the same line stay separate unless their boxes nearly touch.
    const EVIDENCE_HIT_GAP = 0.012
    function mergeEvidenceHits(rects) {
      const items = []
      for (const rect of Array.isArray(rects) ? rects : []) {
        if (!Array.isArray(rect) || rect.length < 4) continue
        const [x,y,width,height] = rect.map(Number)
        if (![x,y,width,height].every(Number.isFinite)) continue
        if (width <= 0 || height <= 0 || x < 0 || y < 0 || x + width > 1.0001 || y + height > 1.0001) continue
        items.push({ x, y, width, height })
      }
      items.sort((a,b) => (a.y + a.height/2) - (b.y + b.height/2) || a.x - b.x)
      const bands = []
      for (const item of items) {
        const center = item.y + item.height/2
        const band = bands.find(candidate => Math.abs(candidate.center - center) <= Math.max(candidate.height, item.height) * 0.7)
        if (band === undefined) {
          bands.push({ center, top: item.y, bottom: item.y + item.height, height: item.height, items: [item] })
        } else {
          band.items.push(item)
          band.top = Math.min(band.top, item.y)
          band.bottom = Math.max(band.bottom, item.y + item.height)
          band.height = band.bottom - band.top
          band.center = (band.top + band.bottom) / 2
        }
      }
      const boxes = []
      for (const band of bands) {
        let box = null
        for (const item of band.items.sort((a,b) => a.x - b.x)) {
          const right = item.x + item.width
          const bottom = item.y + item.height
          if (box !== null && item.x <= box.right + EVIDENCE_HIT_GAP) {
            box.right = Math.max(box.right, right)
            box.top = Math.min(box.top, item.y)
            box.bottom = Math.max(box.bottom, bottom)
          } else {
            if (box !== null) boxes.push(box)
            box = { left: item.x, right, top: item.y, bottom }
          }
        }
        if (box !== null) boxes.push(box)
      }
      return boxes.map(box => [box.left, box.top, box.right - box.left, box.bottom - box.top])
    }

    /**
     * Sandboxed citation preview for HTML. It shares the reader's opaque-origin
     * bridge but has its own capability listener because this iframe is a
     * separate document from the reading pane. Highlighting happens inside the
     * iframe with CSS Custom Highlight ranges built from the cited block ids.
     */
    function HtmlEvidencePreview({ documentId, blockIds, focusBlockId, title, t, onClose }) {
      const frameRef = useRef(null)
      const capabilityRef = useRef('')
      const loadedRef = useRef(false)
      const [loaded, setLoaded] = useState(false)
      const latestRef = useRef({ blockIds, focusBlockId })
      latestRef.current = { blockIds, focusBlockId }
      const postFrame = useCallback(message => {
        try { frameRef.current?.contentWindow?.postMessage({ channel: HTML_CHANNEL, ...message }, '*') } catch { /* frame not ready */ }
      }, [])
      const sendEvidence = useCallback(() => {
        const current = latestRef.current
        postFrame({ type: 'evidence', blockIds: Array.isArray(current.blockIds) ? current.blockIds : [], focusBlockId: current.focusBlockId })
      }, [postFrame])
      useEffect(() => {
        const onMessage = event => {
          const frame = frameRef.current
          if (!frame || event.source !== frame.contentWindow) return
          const data = event.data
          if (!data || typeof data !== 'object' || data.channel !== HTML_CHANNEL) return
          if (data.type === 'ready') {
            if (typeof data.capability !== 'string' || data.capability.length < 16) return
            capabilityRef.current = data.capability
            loadedRef.current = true
            setLoaded(true)
            sendEvidence()
            return
          }
          if (capabilityRef.current === '' || data.capability !== capabilityRef.current) return
          if (data.type === 'shortcut' && data.phase === 'keydown' && data.key === 'Escape' && !data.repeat) onClose?.()
        }
        window.addEventListener('message', onMessage)
        return () => window.removeEventListener('message', onMessage)
      }, [documentId, onClose, sendEvidence])
      const blockKey = (Array.isArray(blockIds) ? blockIds : []).join(',')
      useEffect(() => {
        capabilityRef.current = ''
        loadedRef.current = false
        setLoaded(false)
      }, [documentId])
      useEffect(() => {
        if (loadedRef.current) sendEvidence()
      }, [documentId, blockKey, focusBlockId, loaded, sendEvidence])
      return h('div', { className: 'dsr-evidence-html' },
        h('iframe', {
          key: documentId,
          ref: frameRef,
          className: 'dsr-evidence-frame',
          src: APP_BASE + '/preview?id=' + encodeURIComponent(documentId),
          title: title || documentId,
          sandbox: 'allow-scripts',
          referrerPolicy: 'no-referrer',
          onLoad: () => postFrame({ type: 'hello' }),
        }),
        !loaded ? h('div', { className: 'dsr-evidence-html-loading' }, h(Spinner, null), h('span', null, t('loading'))) : null
      )
    }

    function EvidenceDialog({ doc, reference, referencePath = '', pageCount, t, onClose, onJump }) {
      const ref = useRef(null)
      const viewportRef = useRef(null)
      const [data,setData] = useState(null), [error,setError] = useState(''), [imageError,setImageError] = useState(false)
      const [zoom,setZoom] = useState(1)
      const external = typeof referencePath === 'string' && referencePath !== ''
      useModalFocus(true,onClose,ref)
      useEffect(() => {
        let alive=true
        setData(null);setError('');setImageError(false);setZoom(1)
        const query = external
          ? '/evidence?ref='+encodeURIComponent(reference)+'&path='+encodeURIComponent(referencePath)
          : '/evidence?id='+encodeURIComponent(doc.id)+'&ref='+encodeURIComponent(reference)+'&pages='+pageCount
        apiGet(query)
          .then(body => { if(alive) { if(body.ok !== true) throw new Error(body.error?.message || t('evidenceFailed')); setData(body.evidence) } })
          .catch(err => {if(alive)setError(err.message)})
        return ()=>{alive=false}
      },[doc.id,reference,referencePath,external,pageCount,t])
      // Prefer the source page itself: the cited lines are highlighted on it, so
      // the dialog does not repeat the excerpt as text.
      const showHtmlPreview = data !== null && data.previewKind === 'html' && Array.isArray(data.htmlBlockIds) &&
        data.htmlBlockIds.length > 0 && typeof data.documentId === 'string' && data.documentId !== ''
      const htmlBlockIds = showHtmlPreview ? data.htmlBlockIds.filter(id => Number.isSafeInteger(id)) : []
      const sourceIsHtml = data?.documentKind === 'html'
      const shotPage = data !== null && !imageError && Number.isInteger(data.pdfPage) && data.canPreview === true ? data.pdfPage : null
      const shotId = shotPage === null ? '' : (typeof data.documentId === 'string' && data.documentId !== '' ? data.documentId : doc.id)
      const rawHits = []
      if (shotPage !== null) {
        for (const block of Array.isArray(data.blocks) ? data.blocks : []) {
          // A range can span pages; only rectangles from the previewed page fit.
          if (block?.pdfPage !== shotPage) continue
          for (const rect of Array.isArray(block?.rects) ? block.rects : []) {
            if (!Array.isArray(rect) || rect.length < 4) continue
            const [x,y,width,height] = rect.map(Number)
            if (![x,y,width,height].every(Number.isFinite)) continue
            if (width <= 0 || height <= 0 || x < 0 || y < 0 || x + width > 1.0001 || y + height > 1.0001) continue
            rawHits.push([x,y,width,height])
          }
        }
      }
      const hits = mergeEvidenceHits(rawHits)
      const step = delta => setZoom(current => {
        const levels = [1,1.25,1.5,2,2.5,3]
        const nearest = levels.reduce((best,level) => Math.abs(level-current) < Math.abs(best-current) ? level : best, levels[0])
        return levels[Math.max(0, Math.min(levels.length-1, levels.indexOf(nearest)+delta))]
      })
      // Keep the cited lines in view when the page is taller than the preview.
      const revealCitation = () => {
        const viewport = viewportRef.current
        if (!viewport || zoom !== 1 || hits.length === 0) return
        const pageHeight = viewport.scrollHeight
        const target = hits[0][1]*pageHeight + hits[0][3]*pageHeight/2 - viewport.clientHeight/2
        viewport.scrollTop = Math.max(0, Math.min(viewport.scrollHeight - viewport.clientHeight, target))
      }
      return h('div',{className:'dsr-modal-layer',onMouseDown:event=>{if(event.target===event.currentTarget)onClose()}},
        h('div',{className:'dsr-study-dialog dsr-evidence-dialog',ref,role:'dialog','aria-modal':true,'aria-label':t('evidenceTitle'),tabIndex:-1},
          h('div',{className:'dsr-study-dialog-head'},h('strong',null,t('evidenceTitle')+' · '+reference),h('button',{type:'button',className:'dsr-icon-btn',onClick:onClose,'aria-label':t('close')},h(Icon,{name:'close',size:14}))),
          h('div',{className:'dsr-study-dialog-body'},
            external ? h('p',{className:'dsr-note-meta'},t('evidenceReferenceHint')) : null,
            data === null && !external && !HTML_DOC_EXTENSIONS.has(doc.extension)
              ? h('p',{className:'dsr-note-meta'},t('evidenceHint')) : null,
            data !== null && showHtmlPreview ? h('p',{className:'dsr-note-meta'},t('evidenceHtmlHint')) : null,
            data !== null && sourceIsHtml && !showHtmlPreview ? h('p',{className:'dsr-note-meta'},t('evidenceHtmlNoAnchor')) : null,
            error ? h('div',{className:'dsr-error-box'},error) : !data ? h(Spinner) : h(React.Fragment,null,
              data.documentTitle ? h('p',{className:'dsr-note-meta'}, t('referenceLabel')+' · '+data.documentTitle) : null,
              data.label ? h('p',{className:'dsr-note-meta'}, data.label) : null,
              showHtmlPreview ? h(HtmlEvidencePreview, {
                documentId: data.documentId,
                blockIds: htmlBlockIds,
                focusBlockId: Number.isInteger(data.blockId) ? data.blockId : htmlBlockIds[0],
                title: data.label || reference,
                t,
                onClose,
              }) : shotPage !== null ? h(React.Fragment,null,
                h('div',{className:'dsr-evidence-bar'},
                  h('span',{className:'dsr-evidence-hint'}, hits.length > 0 ? t('evidenceHighlight') : t('evidenceNoHighlight')),
                  h('div',{className:'dsr-zoom',role:'group','aria-label':t('zoomLabel')},
                    h('button',{type:'button',className:'dsr-icon-btn','aria-label':t('zoomLabel')+' −',title:t('zoomLabel')+' −',disabled:zoom<=1,onClick:()=>step(-1)},'−'),
                    h('select',{className:'dsr-select',value:zoom===1?'fit':String(Math.round(zoom*100)),'aria-label':t('zoomLabel'),onChange:event=>setZoom(event.target.value==='fit'?1:Number(event.target.value)/100)},
                      h('option',{value:'fit'},t('evidenceFit')),
                      [125,150,200,250,300].map(value=>h('option',{key:value,value:String(value)},value+'%'))),
                    h('button',{type:'button',className:'dsr-icon-btn','aria-label':t('zoomLabel')+' +',title:t('zoomLabel')+' +',disabled:zoom>=3,onClick:()=>step(1)},'+')
                  )
                ),
                h('div',{className:'dsr-evidence-viewport',ref:viewportRef},
                  h('div',{className:'dsr-evidence-shot',style:{width:(zoom*100)+'%'}},
                    h('img',{className:'dsr-evidence-page',src:APP_BASE+'/page?id='+encodeURIComponent(shotId)+'&n='+shotPage+'&w=2400',alt:data.label || reference,draggable:false,onLoad:revealCitation,onError:()=>setImageError(true)}),
                    hits.map((rect,index)=>h('span',{key:index,className:'dsr-evidence-hit','aria-hidden':true,style:{left:rect[0]*100+'%',top:rect[1]*100+'%',width:rect[2]*100+'%',height:rect[3]*100+'%'}}))
                  )
                )
              ) : h(React.Fragment,null,
                imageError ? h('p',{className:'dsr-note-meta'},t('evidenceImageFailed')) : null,
                data.quote ? h('blockquote',{className:'dsr-evidence-quote'},data.quote) : h('p',null,t('evidenceNoText')),
                !external && !sourceIsHtml && !Number.isInteger(data.pdfPage) ? h('p',{className:'dsr-note-meta'},t('evidenceNoMapping')) : null
              ),
              shotPage === null && data.truncated ? h('p',{className:'dsr-note-meta'},t('evidenceTruncated')) : null,
              !external && (Number.isInteger(data.pdfPage) || (sourceIsHtml && Number.isInteger(data.blockId))) ? h('div',{className:'dsr-evidence-actions'},
                h('button',{type:'button',className:'dsr-btn dsr-btn-primary',onClick:()=>{onJump(data.pdfPage ?? undefined,data.blockId);onClose()}},t('evidenceJump'))
              ) : null
            )
          )
        ))
    }

    function AnnotationDialog({ doc, items, loading, loadError, initial, t, onSave, onRemove, onJump, onClose }) {
      const ref=useRef(null), [editing,setEditing]=useState(initial ?? null), [filter,setFilter]=useState(''), [kind,setKind]=useState('all'), [saving,setSaving]=useState(false), [error,setError]=useState('')
      const noteInputRef = useRef(null)
      const htmlDoc = HTML_DOC_EXTENSIONS.has(doc.extension)
      useModalFocus(true,()=>{if(saving)return;if(editing)setEditing(null);else onClose()},ref,noteInputRef)
      useEffect(() => {
        const target = editing ? ref.current?.querySelector('textarea') : ref.current?.querySelector(FOCUSABLE)
        target?.focus({ preventScroll: true })
      }, [!!editing])
      const update=(key,value)=>setEditing(old=>({...old,[key]:value}))
      const save=async()=>{if(!editing || saving)return;setSaving(true);setError('');try{await onSave({...editing,tags:typeof editing.tags==='string'?editing.tags.split(/[,，]/).map(x=>x.trim()).filter(Boolean):editing.tags??[]});setEditing(null)}catch(err){setError(err.message)}finally{setSaving(false)}}
      const remove=async item=>{if(!window.confirm(t('noteDeleteConfirm')))return;setSaving(true);setError('');try{await onRemove(item.id);if(editing?.id===item.id)setEditing(null)}catch(err){setError(err.message)}finally{setSaving(false)}}
      const needle=filter.trim().toLocaleLowerCase()
      const labelFor=item=>{
        if(Number.isInteger(item.pdfPage)) return tr(t,'pdfPageLabel',{n:item.pdfPage})
        const block=Array.isArray(doc.blocks)?doc.blocks.find(candidate=>candidate.id===item.blockId):null
        const label=doc.pages?.[block?.page]?.label||t('htmlOriginalLabel')
        return item.htmlRegion?label+' · '+t('htmlRegionLabel'):label
      }
      const order=item=>Number.isInteger(item.pdfPage)?item.pdfPage:100000+(Number(item.blockId)||0)
      const filtered=items.filter(item=>(kind==='all'||item.type===kind)&&(!needle||[item.quote,item.note,...(item.tags??[]),labelFor(item)].join(' ').toLocaleLowerCase().includes(needle))).sort((a,b)=>order(a)-order(b)||a.createdAt.localeCompare(b.createdAt))
      const editingTypes=editing?.htmlAnchor||editing?.htmlRegion?[['highlight','highlight'],['note','addNote']]:[['bookmark','bookmark'],['highlight','highlight'],['note','addNote']]
      const kinds=htmlDoc?[['all','allNotes'],['highlight','highlight'],['note','addNote']]:[['all','allNotes'],['bookmark','bookmark'],['highlight','highlight'],['note','addNote']]
      const title=editing?t('editNote'):t(htmlDoc?'annotationTitleHtml':'annotations')
      return h('div',{className:'dsr-modal-layer',onMouseDown:event=>{if(event.target===event.currentTarget&&!saving)onClose()}},
        h('div',{className:'dsr-study-dialog',ref,role:'dialog','aria-modal':true,'aria-label':t(htmlDoc?'annotationTitleHtml':'annotations'),tabIndex:-1},
          h('div',{className:'dsr-study-dialog-head'},h('strong',null,title),h('button',{type:'button',className:'dsr-icon-btn',disabled:saving,onClick:onClose,'aria-label':t('close')},h(Icon,{name:'close',size:14}))),
          h('div',{className:'dsr-study-dialog-body'},
            error||loadError?h('div',{className:'dsr-error-box'},error||loadError):null,
            editing ? h(React.Fragment,null,
              h('div',{className:'dsr-note-meta'},labelFor(editing)),
              editing.quote?h('blockquote',{className:'dsr-evidence-quote'},editing.quote):null,
              h('label',null,t('annotationType'),h('select',{className:'dsr-select',value:editing.type,onChange:e=>update('type',e.target.value)},editingTypes.map(([value,key])=>h('option',{key:value,value},t(key))))),
              h('label',null,t('noteText'),h('textarea',{ref:noteInputRef,value:editing.note??'',maxLength:20000,onChange:e=>update('note',e.target.value)})),
              h('label',null,t('noteTags'),h('input',{value:Array.isArray(editing.tags)?editing.tags.join(', '):editing.tags??'',onChange:e=>update('tags',e.target.value)})),
              h('div',{className:'dsr-note-actions'},h('button',{type:'button',className:'dsr-btn dsr-btn-primary',disabled:saving||loading,onClick:()=>void save()},saving?t('loading'):t('saveNote')),h('button',{type:'button',className:'dsr-btn',disabled:saving,onClick:()=>setEditing(null)},t('cancel')),editing.id?h('button',{type:'button',className:'dsr-btn',disabled:saving,onClick:()=>void remove(editing)},t('deleteNote')):null)
            ) : h(React.Fragment,null,
              h('div',{className:'dsr-note-filter'},h('input',{value:filter,placeholder:t('noteFilter'),'aria-label':t('noteFilter'),onChange:e=>setFilter(e.target.value)}),h('select',{className:'dsr-select',value:kind,'aria-label':t('annotationType'),onChange:e=>setKind(e.target.value)},kinds.map(([value,key])=>h('option',{key:value,value},t(key))))),
              loading?h('p',null,t('noteLoading')):filtered.length===0?h('p',null,t(htmlDoc?'notesEmptyHtml':'notesEmpty')):filtered.map(item=>h('div',{key:item.id,className:'dsr-note-row'},
                h('div',{className:'dsr-note-meta'},labelFor(item)+' · '+t({bookmark:'bookmark',highlight:'highlight',note:'addNote'}[item.type])+(item.tags?.length?' · '+item.tags.join(' · '):'')),
                item.quote?h('blockquote',null,item.quote):null,item.note?h('div',{style:{whiteSpace:'pre-wrap'}},item.note):null,
                h('div',{className:'dsr-note-actions'},h('button',{type:'button',className:'dsr-mini-btn',onClick:()=>{onJump(item);onClose()}},t('jumpTo')),h('button',{type:'button',className:'dsr-mini-btn',disabled:saving,onClick:()=>setEditing(item)},t('editNote')),h('button',{type:'button',className:'dsr-mini-btn',disabled:saving,onClick:()=>void remove(item)},t('deleteNote')))
              ))
            )
          )
        ))
    }

    // ── main page ────────────────────────────────────────────────────────────

    // Turn the flat outline list into rows: chapter rows stay visible, their
    // descendants are emitted only while that chapter is expanded. Documents
    // without a chapter level (for example slide decks) stay a flat list.
    function buildTocPlan(toc, expanded) {
      const nodes = []
      if (toc.length === 0) return { chapters: 0, nodes }
      const levelOf = item => Math.min(3, Math.max(1, Number(item?.level) || 1))
      const starts = []
      for (let index = 0; index < toc.length; index += 1) {
        if (levelOf(toc[index]) === 1) starts.push(index)
      }
      const pushItem = (item, index) => nodes.push({ kind: 'item', item, index, level: levelOf(item) })
      if (starts.length === 0) {
        for (let index = 0; index < toc.length; index += 1) pushItem(toc[index], index)
        return { chapters: 0, nodes }
      }
      // A few outlines start with entries above the first chapter; keep those
      // visible instead of hiding them under a chapter that does not own them.
      for (let index = 0; index < starts[0]; index += 1) pushItem(toc[index], index)
      starts.forEach((start, ordinal) => {
        const end = ordinal + 1 < starts.length ? starts[ordinal + 1] : toc.length
        const children = end - start - 1
        const open = expanded.has(start)
        nodes.push({ kind: 'chapter', item: toc[start], index: start, level: 1, children, open })
        if (children > 0 && open) {
          for (let index = start + 1; index < end; index += 1) pushItem(toc[index], index)
        }
      })
      return { chapters: starts.length, nodes }
    }

    const ACTIVITY_MENU_ID = 'dsr-activity-menu'
    const ACTIVITY_PREVIEW_ID = 'dsr-activity-preview'
    const ACTIVITY_MENU_WIDTH = 360
    const ACTIVITY_PREVIEW_WIDTH = 320
    const ACTIVITY_NOTICE_WIDTH = 300
    const ACTIVITY_NOTICE_DURATION = 5000
    const ACTIVITY_NOTICE_MIN_HEIGHT = 64
    const ACTIVITY_NOTICE_MAX_HEIGHT = 260

    /** Build the reader's Conversation activity groups from the shared Session APIs. */
    function selectStudyActivity(sessions, statuses, archived, recent) {
      const waiting = []
      const working = []
      const unread = []
      const ids = Array.isArray(sessions?.ids) ? sessions.ids : []
      const byId = sessions?.byId !== null && typeof sessions?.byId === 'object' ? sessions.byId : {}
      const statusAt = id => (statuses !== null && typeof statuses?.get === 'function' ? statuses.get(id) : undefined)
      const isArchived = id => archived !== null && typeof archived?.has === 'function' && archived.has(id)
      const inRecent = id => recent !== null && typeof recent?.has === 'function' && recent.has(id)
      for (const id of ids) {
        const summary = byId[id]
        if (summary === null || summary === undefined) continue
        if (isArchived(id) || summary.blank === true || summary.origin === 'subagent') continue
        const status = statusAt(id)
        if (status === null || status === undefined) continue
        const pending = status.pendingInteraction !== null
          && typeof status.pendingInteraction === 'object'
          && typeof status.pendingInteraction.kind === 'string'
          ? status.pendingInteraction.kind
          : ''
        const row = {
          id,
          title: typeof summary.displayTitle === 'string' && summary.displayTitle !== '' ? summary.displayTitle : id,
          cwd: typeof summary.cwd === 'string' ? summary.cwd : '',
          updatedAt: Number.isFinite(summary.updatedAt) ? summary.updatedAt : 0,
          running: status.running === true,
          pending,
          failed: status.completionFailed === true,
          unread: status.completionUnread === true || inRecent(id),
        }
        if (pending !== '') waiting.push(row)
        else if (row.running) working.push(row)
        else if (row.unread) unread.push(row)
      }
      const byRecency = (left, right) => right.updatedAt - left.updatedAt
        || left.title.localeCompare(right.title, undefined, { numeric: true, sensitivity: 'base' })
      waiting.sort(byRecency)
      working.sort(byRecency)
      unread.sort(byRecency)
      return { waiting, working, unread }
    }

    /** The status line and glyph tone for one Conversation activity row. */
    function studyActivityStatus(row) {
      if (row?.pending === 'approval') return { key: 'activityStatusApproval', tone: 'waiting' }
      if (row?.pending === 'plan-review') return { key: 'activityStatusPlanReview', tone: 'waiting' }
      if (row?.pending === 'question') return { key: 'activityStatusQuestion', tone: 'waiting' }
      if (row?.pending !== undefined && row?.pending !== null && row?.pending !== '') {
        return { key: 'activityStatusWaiting', tone: 'waiting' }
      }
      if (row?.running === true) return { key: 'activityStatusWorking', tone: 'working' }
      if (row?.failed === true) return { key: 'activityStatusFailed', tone: 'failed' }
      return { key: 'activityStatusEnded', tone: 'done' }
    }

    /** Session ids whose work stopped during one status-table update. */
    function completedConversationIds(previous, next) {
      const ids = []
      if (previous === null || previous === undefined || typeof previous.forEach !== 'function') return ids
      if (next === null || next === undefined || typeof next.get !== 'function') return ids
      previous.forEach((before, id) => {
        const after = next.get(id)
        if (before?.running === true && after !== undefined && after.running === false) ids.push(id)
      })
      return ids
    }

    /** Turn one status-table update into at most two concise completion toasts. */
    function activityCompletionToasts(t, completed) {
      if (!Array.isArray(completed) || completed.length === 0) return []
      const ended = completed.filter(item => item.failed !== true)
      const failed = completed.filter(item => item.failed === true)
      const messages = []
      const titles = items => items.map(item => item.title).join(t('activityToastListSeparator'))
      if (ended.length === 1) messages.push(tr(t, 'activityToastEnded', { title: ended[0].title }))
      else if (ended.length > 1) messages.push(tr(t, 'activityToastEndedMany', { n: ended.length, titles: titles(ended) }))
      if (failed.length === 1) messages.push(tr(t, 'activityToastFailed', { title: failed[0].title }))
      else if (failed.length > 1) messages.push(tr(t, 'activityToastFailedMany', { n: failed.length, titles: titles(failed) }))
      return messages
    }

    /** Anchor a completion notice just below the bell, keeping it inside the viewport. */
    function activityNoticePlacement(anchor, viewport, width = ACTIVITY_NOTICE_WIDTH) {
      if (anchor === null || anchor === undefined) return null
      const viewportWidth = Number.isFinite(viewport?.width) ? viewport.width : 1024
      const viewportHeight = Number.isFinite(viewport?.height) ? viewport.height : 768
      const margin = 12
      const noticeWidth = Math.max(120, Math.min(width, viewportWidth - margin * 2))
      const right = Math.min(
        Math.max(margin, viewportWidth - anchor.right),
        Math.max(margin, viewportWidth - margin - noticeWidth),
      )
      const preferredTop = anchor.bottom + 8
      const top = Math.min(
        Math.max(margin, preferredTop),
        Math.max(margin, viewportHeight - margin - ACTIVITY_NOTICE_MIN_HEIGHT),
      )
      const maxHeight = Math.min(
        ACTIVITY_NOTICE_MAX_HEIGHT,
        Math.max(ACTIVITY_NOTICE_MIN_HEIGHT, viewportHeight - margin - top),
      )
      return { top, right, width: noticeWidth, maxHeight }
    }

    /**
     * Create a short completion chime using Web Audio. A missing, suspended or
     * unavailable audio context must never interrupt the completion notice.
     */
    function createActivityChime(win) {
      let context = null
      const start = audio => {
        const now = audio.currentTime
        const gain = audio.createGain()
        gain.gain.setValueAtTime(0.0001, now)
        gain.gain.exponentialRampToValueAtTime(0.06, now + 0.02)
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34)
        gain.connect(audio.destination)
        const oscillator = audio.createOscillator()
        oscillator.type = 'sine'
        oscillator.frequency.setValueAtTime(740, now)
        oscillator.frequency.exponentialRampToValueAtTime(988, now + 0.2)
        oscillator.connect(gain)
        oscillator.start(now)
        oscillator.stop(now + 0.36)
      }
      const ensure = () => {
        if (context === null) {
          const AudioCtor = win?.AudioContext ?? win?.webkitAudioContext
          if (typeof AudioCtor !== 'function') return null
          context = new AudioCtor()
        }
        return context
      }
      const play = () => {
        try {
          const audio = ensure()
          if (audio === null) return false
          if (audio.state === 'suspended' && typeof audio.resume === 'function') {
            const resumed = audio.resume()
            if (resumed !== null && typeof resumed?.then === 'function') {
              resumed.then(
                () => {
                  if (context !== audio) return
                  try { start(audio) } catch { /* audio is best-effort */ }
                },
                () => {},
              )
              return true
            }
          }
          start(audio)
          return true
        } catch (error) {
          return false
        }
      }
      play.warm = () => {
        try {
          const audio = ensure()
          if (audio === null) return false
          if (audio.state === 'suspended' && typeof audio.resume === 'function') {
            const resumed = audio.resume()
            if (resumed !== null && typeof resumed?.catch === 'function') resumed.catch(() => {})
          }
          return true
        } catch (error) {
          return false
        }
      }
      play.dispose = () => {
        const audio = context
        context = null
        if (audio === null) return
        try {
          const closed = audio.close?.()
          if (closed !== null && typeof closed?.catch === 'function') closed.catch(() => {})
        } catch (error) {
          /* the audio context is already closed */
        }
      }
      return play
    }

    /** Split settled mark-read requests into successfully marked and failed ids. */
    function activityMarkSummary(ids, results) {
      const marked = []
      const failed = []
      if (!Array.isArray(ids)) return { marked, failed }
      ids.forEach((id, index) => {
        const result = Array.isArray(results) ? results[index] : undefined
        if (result?.status === 'fulfilled') marked.push(id)
        else failed.push(id)
      })
      return { marked, failed }
    }

    /** Text parts of one message-like content value; non-text blocks are intentionally absent. */
    function activityBlockText(content) {
      if (typeof content === 'string') return content
      if (!Array.isArray(content)) return ''
      const parts = []
      for (const block of content) {
        if (block !== null && typeof block === 'object' && block.type === 'text' && typeof block.text === 'string') {
          parts.push(block.text)
        }
      }
      return parts.join(' ')
    }

    /** Collapse whitespace and cap one message preview. */
    function activityClipText(text, limit = 200) {
      const normalized = String(text ?? '').replace(/\s+/g, ' ').trim()
      if (normalized.length <= limit) return normalized
      return `${normalized.slice(0, Math.max(1, limit - 1)).trimEnd()}…`
    }

    /** Keep only human/assistant text for a preview, in order, capped to the newest entries. */
    function activityPreviewMessages(records, limit = 3) {
      if (!Array.isArray(records)) return []
      const messages = []
      for (const record of records) {
        if (record === null || typeof record !== 'object') continue
        const event = record.type === 'event' ? record.event : undefined
        if (event === null || event === undefined || typeof event !== 'object') continue
        if (event.type === 'user/message') {
          if (event.data?.source?.kind !== 'user') continue
          const text = activityClipText(activityBlockText(event.data?.content))
          if (text !== '') messages.push({ role: 'user', text })
        } else if (event.type === 'assistant/message') {
          const text = activityClipText(activityBlockText(event.data?.message?.content))
          if (text !== '') messages.push({ role: 'assistant', text })
        }
      }
      return messages.slice(-Math.max(1, limit))
    }

    /** Read recent durable messages through the existing passive Session Remote. */
    function loadActivityPreview(remote, sessionId, signal) {
      try {
        return Promise.resolve(remote.session.events({
          address: { kind: 'session', sessionId },
          maxMessages: 20,
        }, signal)).then(result => {
          if (result === null || result === undefined || result.ok !== true) {
            throw new Error('conversation preview unavailable')
          }
          return activityPreviewMessages(result.value?.records ?? [], 3)
        })
      } catch (error) {
        return Promise.reject(error)
      }
    }

    /** Availability bridge so the Study Reader stays loadable without Session status services. */
    function createActivityBridge() {
      let sources = null
      const listeners = new Set()
      return {
        getSnapshot: () => sources,
        subscribe: listener => {
          listeners.add(listener)
          return () => { listeners.delete(listener) }
        },
        set: next => {
          if (sources === next) return
          sources = next
          for (const listener of [...listeners]) listener()
        },
      }
    }

    function ActivityPreview({ t, row, status, side, top, state, previewId, onMouseEnter, onMouseLeave, onFocus }) {
      const loading = state.id !== previewId || state.status === 'idle' || state.status === 'loading'
      const messages = state.id === previewId ? state.messages : []
      const style = { top: `${top}px` }
      if (side === 'right') {
        style.left = 'calc(100% + 10px)'
        style.right = 'auto'
      }
      const content = loading
        ? h('div', { className: 'dsr-act-preview-note', role: 'status' }, t('activityPreviewLoading'))
        : state.status === 'error'
          ? h('div', { className: 'dsr-act-preview-note', role: 'status' }, t('activityPreviewError'))
          : messages.length === 0
            ? h('div', { className: 'dsr-act-preview-note', role: 'status' }, t('activityPreviewEmpty'))
            : h('div', { className: 'dsr-act-preview-messages', 'aria-live': 'polite' },
              messages.map((message, index) => h('div', { key: String(index), className: 'dsr-act-preview-message' },
                h('span', { className: 'dsr-act-preview-role' },
                  message.role === 'user' ? t('activityPreviewUser') : t('activityPreviewAssistant')
                ),
                h('span', { className: 'dsr-act-preview-text' }, message.text)
              ))
            )
      return h('div', {
        id: ACTIVITY_PREVIEW_ID,
        className: 'dsr-act-preview',
        role: 'group',
        'aria-label': t('activityPreviewTitle'),
        tabIndex: 0,
        style,
        onMouseEnter,
        onMouseLeave,
        onFocus,
      },
        h('div', { className: 'dsr-act-preview-head' },
          h('div', { className: 'dsr-act-preview-title' }, row.title),
          h('div', { className: 'dsr-act-preview-status' },
            h('span', { className: `dsr-act-glyph is-${status.tone}`, 'aria-hidden': true }),
            t(status.key)
          )
        ),
        row.cwd !== '' ? h('div', { className: 'dsr-act-preview-path' }, row.cwd) : null,
        h('div', { className: 'dsr-act-preview-divider' }),
        h('div', { className: 'dsr-act-preview-label' }, t('activityPreviewTitle')),
        content
      )
    }

    function ConversationActivity({ bridge, t, onToast }) {
      const sources = useSyncExternalStore(bridge.subscribe, bridge.getSnapshot)
      if (sources === null) return null
      return h(ConversationActivityInner, { sources, t, onToast })
    }

    function ConversationActivityInner({ sources, t, onToast }) {
      const sessions = useSyncExternalStore(sources.subscribeSessions, sources.getSessions)
      const statuses = useSyncExternalStore(sources.subscribeStatuses, sources.getStatuses)
      const workspaces = useSyncExternalStore(sources.subscribeWorkspaces, sources.getWorkspaces)
      const [open, setOpen] = useState(false)
      const [recent, setRecent] = useState(() => new Set())
      const [anchor, setAnchor] = useState(null)
      const [viewport, setViewport] = useState(() => ({
        width: typeof window === 'undefined' ? 1024 : window.innerWidth,
        height: typeof window === 'undefined' ? 768 : window.innerHeight,
      }))
      const [previewId, setPreviewId] = useState('')
      const [previewState, setPreviewState] = useState({ id: '', status: 'idle', messages: [] })
      const [previewTop, setPreviewTop] = useState(0)
      const [markingRead, setMarkingRead] = useState(false)
      const [completionNotices, setCompletionNotices] = useState([])
      const [playChime] = useState(() => createActivityChime(typeof window === 'undefined' ? undefined : window))
      const buttonRef = useRef(null)
      const layerRef = useRef(null)
      const noticeRef = useRef(null)
      const menuRef = useRef(null)
      const previewAnchorRef = useRef(null)
      const previewTimerRef = useRef(undefined)
      const previousStatusesRef = useRef(undefined)
      const markingReadRef = useRef(false)
      const noticeIdRef = useRef(0)
      const noticeTimersRef = useRef(new Map())

      const archived = useMemo(
        () => new Set(Array.isArray(workspaces?.archivedSessionIds) ? workspaces.archivedSessionIds : []),
        [workspaces],
      )
      const activity = useMemo(
        () => selectStudyActivity(sessions, statuses, archived, recent),
        [sessions, statuses, archived, recent],
      )
      const workingCount = activity.working.length
      const waitingCount = activity.waiting.length
      const unreadCount = activity.unread.length
      const activeCount = workingCount + waitingCount
      const hasAttention = activeCount + unreadCount > 0
      const label = hasAttention
        ? tr(t, 'activityAria', { working: workingCount, waiting: waitingCount, unread: unreadCount })
        : t('activityTitle')
      // Only a completed conversation is a notification; active work just
      // changes what the bell's list contains.
      const badgeCount = unreadCount
      const noticeOpen = completionNotices.length > 0

      const clearPreviewTimer = useCallback(() => {
        if (previewTimerRef.current === undefined) return
        window.clearTimeout(previewTimerRef.current)
        previewTimerRef.current = undefined
      }, [])

      const previewAfter = useCallback((id, delay, element) => {
        clearPreviewTimer()
        if (element !== null && element !== undefined) previewAnchorRef.current = element
        previewTimerRef.current = window.setTimeout(() => {
          previewTimerRef.current = undefined
          setPreviewId(id)
        }, delay)
      }, [clearPreviewTimer])

      const hidePreviewAfter = useCallback((delay = 180) => {
        clearPreviewTimer()
        previewTimerRef.current = window.setTimeout(() => {
          previewTimerRef.current = undefined
          setPreviewId('')
        }, delay)
      }, [clearPreviewTimer])

      const closeMenu = useCallback(options => {
        clearPreviewTimer()
        previewAnchorRef.current = null
        setPreviewId('')
        setOpen(false)
        if (options?.restoreFocus === true) {
          try { buttonRef.current?.focus({ preventScroll: true }) } catch { /* trigger may have unmounted */ }
        }
      }, [clearPreviewTimer])

      const clearCompletionNotices = useCallback(() => {
        for (const timer of noticeTimersRef.current.values()) window.clearTimeout(timer)
        noticeTimersRef.current.clear()
        setCompletionNotices([])
      }, [])

      useEffect(() => () => {
        for (const timer of noticeTimersRef.current.values()) window.clearTimeout(timer)
        noticeTimersRef.current.clear()
      }, [])

      const closeCompletionNotices = useCallback(() => {
        const focused = document.activeElement
        const restoreFocus = focused !== null && focused !== undefined
          && noticeRef.current !== null
          && typeof noticeRef.current.contains === 'function'
          && noticeRef.current.contains(focused)
        clearCompletionNotices()
        if (restoreFocus) {
          try { buttonRef.current?.focus({ preventScroll: true }) } catch { /* trigger may have unmounted */ }
        }
      }, [clearCompletionNotices])

      useEffect(() => {
        if (!noticeOpen || open) return undefined
        const onKeyDown = event => {
          if (event.key !== 'Escape') return
          event.preventDefault()
          event.stopPropagation()
          closeCompletionNotices()
        }
        document.addEventListener('keydown', onKeyDown, true)
        return () => { document.removeEventListener('keydown', onKeyDown, true) }
      }, [noticeOpen, open, closeCompletionNotices])

      useEffect(() => {
        let active = true
        const warm = () => {
          if (active) playChime.warm?.()
          window.removeEventListener('pointerdown', warm, true)
          window.removeEventListener('keydown', warm, true)
        }
        window.addEventListener('pointerdown', warm, { capture: true, passive: true })
        window.addEventListener('keydown', warm, { capture: true })
        return () => {
          active = false
          window.removeEventListener('pointerdown', warm, true)
          window.removeEventListener('keydown', warm, true)
          playChime.dispose?.()
        }
      }, [playChime])

      const placement = useMemo(() => {
        if (!open || anchor === null || anchor === undefined) return null
        const width = viewport.width
        const height = viewport.height
        const top = anchor.bottom + 8
        const menuWidth = Math.min(ACTIVITY_MENU_WIDTH, width - 24)
        const desiredRight = Math.max(12, width - anchor.right)
        const maxRight = Math.max(12, width - 12 - menuWidth)
        const right = Math.min(desiredRight, maxRight)
        const maxMenuHeight = Math.max(180, Math.min(520, height - top - 16))
        const previewWidth = Math.min(ACTIVITY_PREVIEW_WIDTH, width - 24)
        const layerLeft = width - right - menuWidth
        const layerRight = width - right
        const previewSide = layerLeft - 10 - previewWidth >= 12
          ? 'left'
          : layerRight + 10 + previewWidth <= width - 12
            ? 'right'
            : ''
        return { top, right, maxMenuHeight, previewSide }
      }, [open, anchor, viewport])

      const previewRow = useMemo(() => {
        if (previewId === '') return null
        return activity.waiting.find(row => row.id === previewId)
          ?? activity.working.find(row => row.id === previewId)
          ?? activity.unread.find(row => row.id === previewId)
          ?? null
      }, [previewId, activity])

      useEffect(() => () => { clearPreviewTimer() }, [clearPreviewTimer])

      useEffect(() => {
        if (!open) return undefined
        const frame = window.requestAnimationFrame(() => {
          try { menuRef.current?.focus({ preventScroll: true }) } catch { /* the menu closed first */ }
        })
        return () => { window.cancelAnimationFrame(frame) }
      }, [open])

      useEffect(() => {
        if (!open) return undefined
        const within = (element, target) => element !== null && target instanceof Node && element.contains(target)
        const onPointerDown = event => {
          const target = event.target
          if (within(buttonRef.current, target) || within(layerRef.current, target) || within(noticeRef.current, target)) return
          closeMenu()
        }
        const onFocusIn = event => {
          const target = event.target
          if (target === document.body || target === document.documentElement) return
          if (within(buttonRef.current, target) || within(layerRef.current, target) || within(noticeRef.current, target)) return
          closeMenu()
        }
        const onKeyDown = event => {
          if (event.key !== 'Escape') return
          event.preventDefault()
          event.stopPropagation()
          closeMenu({ restoreFocus: true })
        }
        document.addEventListener('pointerdown', onPointerDown, true)
        document.addEventListener('focusin', onFocusIn, true)
        document.addEventListener('keydown', onKeyDown, true)
        return () => {
          document.removeEventListener('pointerdown', onPointerDown, true)
          document.removeEventListener('focusin', onFocusIn, true)
          document.removeEventListener('keydown', onKeyDown, true)
        }
      }, [open, closeMenu])

      useEffect(() => {
        if (!open && !noticeOpen) return undefined
        const update = () => {
          const element = buttonRef.current
          if (element !== null) {
            const rect = element.getBoundingClientRect()
            setAnchor({ top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right })
          }
          setViewport({ width: window.innerWidth, height: window.innerHeight })
        }
        window.addEventListener('resize', update)
        return () => { window.removeEventListener('resize', update) }
      }, [open, noticeOpen])

      useEffect(() => {
        const previous = previousStatusesRef.current
        previousStatusesRef.current = statuses
        if (previous === undefined || previous === statuses) return
        const ended = completedConversationIds(previous, statuses)
        if (ended.length === 0) return
        const completed = []
        for (const id of ended) {
          if (archived.has(id)) continue
          if (!Array.isArray(sessions.ids) || !sessions.ids.includes(id)) continue
          const summary = sessions.byId?.[id]
          if (summary === null || summary === undefined || summary.blank === true || summary.origin === 'subagent') continue
          const status = statuses.get(id)
          if (status === null || status === undefined || status.pendingInteraction != null) continue
          completed.push({
            id,
            title: typeof summary.displayTitle === 'string' && summary.displayTitle !== '' ? summary.displayTitle : id,
            failed: status.completionFailed === true,
          })
        }
        if (completed.length === 0) return
        setRecent(current => {
          let changed = false
          const next = new Set(current)
          for (const item of completed) {
            if (!next.has(item.id)) {
              next.add(item.id)
              changed = true
            }
          }
          return changed ? next : current
        })
        const messages = activityCompletionToasts(t, completed)
        if (messages.length === 0) return
        const element = buttonRef.current
        if (element !== null) {
          const rect = element.getBoundingClientRect()
          setAnchor({ top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right })
        }
        setViewport({ width: window.innerWidth, height: window.innerHeight })
        const entries = messages.map(message => {
          noticeIdRef.current += 1
          return { id: noticeIdRef.current, message }
        })
        setCompletionNotices(current => [...current, ...entries])
        for (const entry of entries) {
          const timer = window.setTimeout(() => {
            const notice = noticeRef.current
            const focused = document.activeElement
            const restoreFocus = notice !== null
              && focused !== null
              && typeof notice.contains === 'function'
              && notice.contains(focused)
            const remaining = notice === null
              ? 0
              : notice.querySelectorAll('.dsr-act-notice-line').length - 1
            noticeTimersRef.current.delete(entry.id)
            setCompletionNotices(current => current.filter(item => item.id !== entry.id))
            if (restoreFocus && remaining <= 0) {
              try { buttonRef.current?.focus({ preventScroll: true }) } catch { /* trigger may have unmounted */ }
            }
          }, ACTIVITY_NOTICE_DURATION)
          noticeTimersRef.current.set(entry.id, timer)
        }
        playChime()
      }, [statuses, sessions, archived, t, playChime])

      useEffect(() => {
        if (recent.size === 0) return
        let changed = false
        for (const id of recent) {
          if (archived.has(id)) {
            changed = true
            break
          }
        }
        if (!changed) return
        setRecent(current => {
          const next = new Set(current)
          for (const id of current) if (archived.has(id)) next.delete(id)
          return next
        })
      }, [archived, recent])

      useEffect(() => {
        if (previewId !== '' && previewRow === null) setPreviewId('')
      }, [previewId, previewRow])

      useEffect(() => {
        if (previewId === '' || previewRow === null) return undefined
        const controller = new AbortController()
        let cancelled = false
        setPreviewState({ id: previewId, status: 'loading', messages: [] })
        sources.loadPreview(previewId, controller.signal).then(
          messages => {
            if (cancelled || controller.signal.aborted) return
            setPreviewState({ id: previewId, status: 'ready', messages })
          },
          () => {
            if (cancelled || controller.signal.aborted) return
            setPreviewState({ id: previewId, status: 'error', messages: [] })
          },
        )
        return () => {
          cancelled = true
          controller.abort()
        }
      }, [previewId, previewRow === null, sources])

      const syncPreviewTop = useCallback(() => {
        if (placement === null || previewRow === null || previewId === '' || placement.previewSide === '') return
        const row = previewAnchorRef.current
        const layer = layerRef.current
        if (row === null || row === undefined || layer === null || layer === undefined) return
        const rowRect = row.getBoundingClientRect()
        const layerRect = layer.getBoundingClientRect()
        const maxPreviewHeight = Math.min(460, viewport.height - 24)
        const maxTop = Math.max(0, viewport.height - layerRect.top - maxPreviewHeight - 12)
        const nextTop = Math.max(0, Math.min(rowRect.top - layerRect.top, maxTop))
        setPreviewTop(previous => previous === nextTop ? previous : nextTop)
      }, [placement, previewId, previewRow, viewport.height])

      useLayoutEffect(() => {
        syncPreviewTop()
      }, [syncPreviewTop])

      const openConversation = useCallback(id => {
        closeMenu()
        try {
          sources.openSession(id)
          setRecent(current => {
            if (!current.has(id)) return current
            const next = new Set(current)
            next.delete(id)
            return next
          })
        } catch (error) {
          console.error('[study-reader] could not open conversation:', error)
          onToast(t('activityOpenFailed'))
        }
      }, [closeMenu, onToast, sources, t])

      const markAllRead = useCallback(() => {
        if (markingReadRef.current) return
        const ids = activity.unread.map(row => row.id)
        if (ids.length === 0 || typeof sources.markRead !== 'function') return
        markingReadRef.current = true
        setMarkingRead(true)
        const tasks = ids.map(id => {
          try {
            return Promise.resolve(sources.markRead(id))
          } catch (error) {
            return Promise.reject(error)
          }
        })
        Promise.allSettled(tasks).then(results => {
          const outcome = activityMarkSummary(ids, results)
          if (outcome.marked.length > 0) {
            setRecent(current => {
              let changed = false
              const next = new Set(current)
              for (const id of outcome.marked) if (next.delete(id)) changed = true
              return changed ? next : current
            })
          }
          if (outcome.failed.length === 0) onToast(tr(t, 'activityMarkAllDone', { done: outcome.marked.length }))
          else if (outcome.marked.length === 0) onToast(t('activityMarkAllFailed'))
          else onToast(tr(t, 'activityMarkAllPartial', {
            done: outcome.marked.length,
            failed: outcome.failed.length,
          }))
        }).finally(() => {
          markingReadRef.current = false
          setMarkingRead(false)
        })
      }, [activity.unread, onToast, sources, t])

      const toggleMenu = useCallback(() => {
        if (open) {
          closeMenu()
          return
        }
        const element = buttonRef.current
        if (element === null) return
        const rect = element.getBoundingClientRect()
        setAnchor({ top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right })
        setViewport({ width: window.innerWidth, height: window.innerHeight })
        clearCompletionNotices()
        setOpen(true)
      }, [open, closeMenu, clearCompletionNotices])

      const renderRow = row => {
        const status = studyActivityStatus(row)
        const statusText = t(status.key)
        return h('button', {
          key: row.id,
          type: 'button',
          className: 'dsr-act-row',
          'aria-label': `${tr(t, 'activityOpen', { title: row.title })} ${statusText}`,
          'aria-describedby': previewId === row.id && placement !== null && placement.previewSide !== ''
            ? ACTIVITY_PREVIEW_ID
            : undefined,
          onClick: () => openConversation(row.id),
          onMouseEnter: event => previewAfter(row.id, 180, event.currentTarget),
          onMouseLeave: () => hidePreviewAfter(180),
          onFocus: event => previewAfter(row.id, 0, event.currentTarget),
          onBlur: () => hidePreviewAfter(180),
        },
          h('span', { className: `dsr-act-glyph is-${status.tone}`, 'aria-hidden': true }),
          h('span', { className: 'dsr-act-row-body' },
            h('span', { className: 'dsr-act-row-title' }, row.title),
            h('span', { className: 'dsr-act-row-meta' }, statusText)
          )
        )
      }

      const renderSection = (labelKey, rows) => rows.length === 0 ? null : h('div', { className: 'dsr-act-section' },
        h('div', { className: 'dsr-act-section-head' },
          h('span', null, t(labelKey)),
          h('span', { className: 'dsr-act-count' }, String(rows.length))
        ),
        h('div', { className: 'dsr-act-rows' }, rows.map(renderRow))
      )

      const body = activity.waiting.length + activity.working.length + activity.unread.length === 0
        ? h('div', { className: 'dsr-act-empty', role: 'status' },
          sessions?.phase === 'ready' ? t('activityEmpty') : t('activityLoading')
        )
        : h(React.Fragment, null,
          renderSection('activityWaiting', activity.waiting),
          renderSection('activityWorking', activity.working),
          renderSection('activityUnread', activity.unread)
        )

      const previewStatus = previewRow === null ? null : studyActivityStatus(previewRow)
      const markAllAvailable = typeof sources.markRead === 'function'
      const markAllLabel = markingRead ? t('activityMarkAllBusy') : t('activityMarkAll')
      const noticeContent = completionNotices.length === 0 ? null : [
        h('span', { key: 'icon', className: 'dsr-act-notice-icon', 'aria-hidden': true },
          h(Icon, { name: 'bell', size: 14 })
        ),
        h('div', {
          key: 'body',
          className: 'dsr-act-notice-body',
          role: 'status',
          'aria-live': 'polite',
        }, completionNotices.map(entry => h('div', {
          key: String(entry.id),
          className: 'dsr-act-notice-line',
        }, entry.message))),
        h('button', {
          key: 'close',
          type: 'button',
          className: 'dsr-act-notice-close',
          title: t('close'),
          'aria-label': t('close'),
          onClick: closeCompletionNotices,
        }, h(Icon, { name: 'close', size: 13 })),
      ]
      const button = h('button', {
        ref: buttonRef,
        type: 'button',
        className: cls('dsr-icon-btn dsr-activity-btn', open && 'is-active'),
        title: label,
        'aria-label': label,
        'aria-haspopup': 'dialog',
        'aria-expanded': open,
        'aria-controls': open ? ACTIVITY_MENU_ID : undefined,
        onClick: toggleMenu,
      },
        h(Icon, { name: 'bell', size: 15 }),
        badgeCount > 0
          ? h('span', { className: 'dsr-icon-count', 'aria-hidden': true }, badgeCount > 99 ? '99+' : String(badgeCount))
          : null
      )

      const layer = placement === null ? null : createPortal(
        h('div', {
          ref: layerRef,
          className: 'dsr-act-layer',
          style: {
            top: `${placement.top}px`,
            right: `${placement.right}px`,
            '--dsr-act-menu-width': `${ACTIVITY_MENU_WIDTH}px`,
            '--dsr-act-preview-width': `${ACTIVITY_PREVIEW_WIDTH}px`,
          },
        },
          h('div', {
            ref: menuRef,
            id: ACTIVITY_MENU_ID,
            className: 'dsr-act-menu',
            role: 'dialog',
            'aria-label': t('activityTitle'),
            tabIndex: -1,
            style: { maxHeight: `${placement.maxMenuHeight}px` },
            onScroll: syncPreviewTop,
            onKeyDown: event => {
              if (event.key === 'Escape') {
                event.preventDefault()
                event.stopPropagation()
                closeMenu({ restoreFocus: true })
                return
              }
              event.stopPropagation()
            },
          },
            h('div', { className: 'dsr-act-head' },
              h('div', { className: 'dsr-act-title' }, t('activityTitle')),
              h('div', { className: 'dsr-act-head-actions' },
                markAllAvailable
                  ? h('button', {
                    type: 'button',
                    className: 'dsr-act-mark-all',
                    title: markAllLabel,
                    'aria-label': markAllLabel,
                    disabled: unreadCount === 0 && !markingRead,
                    'aria-disabled': markingRead || unreadCount === 0,
                    'aria-busy': markingRead,
                    onClick: markAllRead,
                  }, h(Icon, { name: 'check', size: 13 }), h('span', null, markAllLabel))
                  : null,
                h('button', {
                  type: 'button',
                  className: 'dsr-icon-btn dsr-act-close',
                  title: t('activityClose'),
                  'aria-label': t('activityClose'),
                  onClick: () => closeMenu({ restoreFocus: true }),
                }, h(Icon, { name: 'close', size: 14 }))
              )
            ),
            noticeContent !== null
              ? h('div', {
                ref: noticeRef,
                className: 'dsr-act-notice is-inline',
                role: 'region',
                'aria-label': t('activityTitle'),
              }, noticeContent)
              : null,
            body
          ),
          previewRow !== null && previewId !== '' && placement.previewSide !== '' && previewStatus !== null
            ? h(ActivityPreview, {
              t,
              row: previewRow,
              status: previewStatus,
              side: placement.previewSide,
              top: previewTop,
              state: previewState,
              previewId,
              onMouseEnter: clearPreviewTimer,
              onMouseLeave: () => hidePreviewAfter(180),
              onFocus: clearPreviewTimer,
            })
            : null
        ),
        document.body
      )

      const noticePlacement = completionNotices.length === 0 || open
        ? null
        : activityNoticePlacement(anchor, viewport)
      const notice = noticePlacement === null ? null : createPortal(
        h('div', {
          ref: noticeRef,
          className: 'dsr-act-notice',
          role: 'region',
          'aria-label': t('activityTitle'),
          style: {
            top: `${noticePlacement.top}px`,
            right: `${noticePlacement.right}px`,
            width: `${noticePlacement.width}px`,
            maxHeight: `${noticePlacement.maxHeight}px`,
          },
        },
          noticeContent
        ),
        document.body
      )

      return h(React.Fragment, null, button, layer, notice)
    }

    function StudyShell(props) {
      const { t } = useI18n(props.ctx)
      return h(StudyBoundary, { t }, h(StudyPage, props))
    }

    function StudyPage({ ctx, activityBridge }) {
      const { t, lang } = useI18n(ctx)
      const pdfNight = usePdfNight(ctx)
      const [boot, setBoot] = useState(null)
      const [bootError, setBootError] = useState('')
      const [doc, setDoc] = useState(null)
      const [openingPath, setOpeningPath] = useState(null)
      const [openError, setOpenError] = useState('')
      const [browserOpen, setBrowserOpen] = useState(false)
      const [recent, setRecent] = useState(() => {
        const value = readStore('recent', [])
        return Array.isArray(value) ? value.filter(entry => entry !== null && typeof entry === 'object' && typeof entry.path === 'string') : []
      })
      const [mode, setMode] = useState(() => readStore('mode', 'learn') === 'reread' ? 'reread' : 'learn')
      const [targetLanguage, setTargetLanguage] = useState(() => readStore('targetLanguage', ''))
      const [chatOpen, setChatOpen] = useState(() => {
        const stored = readStore('chatOpen', null)
        return typeof stored === 'boolean' ? stored : (typeof window !== 'undefined' ? window.innerWidth > 1180 : true)
      })
      const [panelTab, setPanelTab] = useState('chat')
      const [questionFocus, setQuestionFocus] = useState(0)
      const [questionDraft, setQuestionDraft] = useState('')
      const [references, setReferences] = useState([])
      const rootRef = useRef(null)
      const readerControlsRef = useRef(null)
      const heldActivationRef = useRef(null)
      const immersiveRef = useRef(false)
      const immersiveChatRestoreRef = useRef(null)
      const releaseHeldActivation = useCallback((code, key) => {
        if ((code || key) === heldActivationRef.current) heldActivationRef.current = null
      }, [])
      const [messages, setMessages] = useState([])
      const [conversations, setConversations] = useState([])
      const [activeConversationId, setActiveConversationId] = useState(null)
      const [modelSelection, setModelSelection] = useState(null)
      const [models, setModels] = useState([])
      const [modelError, setModelError] = useState('')
      const [saveError, setSaveError] = useState('')
      const libraryRef = useRef(null)
      const saveQueueRef = useRef(Promise.resolve())
      const dirtyConversationsRef = useRef(new Map())
      const liveChatRef = useRef(null)
      const modelLoadRef = useRef(null)
      const titleRequestRef = useRef(null)
      const titleAttemptsRef = useRef(new Set())
      const [titleRevision, setTitleRevision] = useState(0)
      const [titleStatus, setTitleStatus] = useState('')
      const [titleError, setTitleError] = useState('')
      const [busy, setBusy] = useState(false)
      const [pendingQuotes, setPendingQuotes] = useState([])
      const [imagePreview, setImagePreview] = useState(null)
      const [translations, setTranslations] = useState([])
      const [translationBusy, setTranslationBusy] = useState(false)
      const [selection, setSelection] = useState(null)
      const [htmlSelectionClearToken, setHtmlSelectionClearToken] = useState(0)
      const htmlSelectionActiveRef = useRef(false)
      const [activePage, setActivePage] = useState(0)
      const [pdfPageCount, setPdfPageCount] = useState(0)
      const [jumpRequest, setJumpRequest] = useState(null)
      const [positionBlock, setPositionBlock] = useState(0)
      const [progress, setProgress] = useState(0)
      const [tocOpen, setTocOpen] = useState(false)
      const tocCard = useFloatingCard('toc', { open: tocOpen, initial: () => defaultCardRect(330, 520), minWidth: 280, minHeight: 200 })
      const [expandedToc, setExpandedToc] = useState(() => new Set())
      const [searchOpen, setSearchOpen] = useState(false)
      const [searchHit, setSearchHit] = useState(null)
      const [searchPositionStatus, setSearchPositionStatus] = useState('')
      const [clips, setClips] = useState([])
      const [clipsOpen, setClipsOpen] = useState(false)
      const [immersive, setImmersive] = useState(false)
      const [diagnosticsOpen, setDiagnosticsOpen] = useState(false)
      const [annotations, setAnnotations] = useState([])
      const annotationsRevisionRef = useRef(0)
      const [annotationsLoading, setAnnotationsLoading] = useState(false)
      const [annotationsError, setAnnotationsError] = useState('')
      const [notesDialog, setNotesDialog] = useState(null)
      const [evidenceRef, setEvidenceRef] = useState(null)
      const openEvidence = useCallback((reference, extra) => {
        setEvidenceRef({ reference, path: typeof extra?.path === 'string' ? extra.path : '' })
      }, [])
      const [engine, setEngine] = useState('')
      const [toasts, setToasts] = useState([])
      const toastIdRef = useRef(0)
      const toastTimersRef = useRef(new Map())
      const askAbortRef = useRef(null)
      const translationAbortRef = useRef(null)
      const restoredRef = useRef(false)
      const chatSaveAtRef = useRef(0)
      const translationDocRef = useRef(null)
      const openingRef = useRef(null)
      const browserDismissedRef = useRef(false)
      const docRef = useRef(null)
      const tocRef = useRef(null)
      liveChatRef.current = { messages, draft: questionDraft, quote: quoteStoreValue(pendingQuotes), modelSelection, mode, activeId: activeConversationId }

      const refreshModels = useCallback(() => {
        if (modelLoadRef.current) return modelLoadRef.current
        const request = apiGet('/models').then(body => {
          setModels(Array.isArray(body.models) ? body.models : [])
          setModelError(body.errors?.length ? body.errors.map(error => typeof error === 'string' ? error : error.message || error.error || '').filter(Boolean).join('; ') : '')
        }).catch(error => setModelError(t('modelLoadFailed') + ': ' + error.message))
          .finally(() => { modelLoadRef.current = null })
        modelLoadRef.current = request
        return request
      }, [t])
      useEffect(() => { void refreshModels() }, [refreshModels])

      const queueConversation = useCallback((docId, path, payload) => {
        const key = path + '\0' + (payload.conversation?.id || payload.id)
        dirtyConversationsRef.current.set(key, { docId, path, payload })
        const library = libraryRef.current?.path === path ? libraryRef.current : null
        if (library) {
          if (payload.action === 'remove') { library.deletedIds.add(payload.id); library.pendingIds.delete(payload.id) }
          else library.pendingIds.add(payload.conversation.id)
          writeStore('conversations:' + path, conversationBackup(library))
        }
        const request = saveQueueRef.current.catch(() => {}).then(async () => {
          if (dirtyConversationsRef.current.get(key)?.payload !== payload) return
          const response = await apiPost('/conversations', { docId, ...payload }, { signal: AbortSignal.timeout(15000) })
          const body = await response.json()
          if (body.ok !== true) throw new Error(body.error?.message || t('conversationSaveFailed'))
          if (dirtyConversationsRef.current.get(key)?.payload === payload) {
            dirtyConversationsRef.current.delete(key)
            if (library) {
              if (payload.action === 'remove') library.deletedIds.delete(payload.id)
              else if (library.conversations.find(item => item.id === payload.conversation.id) === payload.conversation) library.pendingIds.delete(payload.conversation.id)
              writeStore('conversations:' + path, conversationBackup(library))
            }
          }
          if (!dirtyConversationsRef.current.size) setSaveError('')
        })
        saveQueueRef.current = request.catch(error => { setSaveError(t('conversationSaveFailed') + ': ' + error.message) })
        return request
      }, [t])
      const retrySave = useCallback(() => {
        for (const item of [...dirtyConversationsRef.current.values()]) {
          const library = libraryRef.current?.path === item.path ? libraryRef.current : null
          const payload = { ...item.payload, ...(library ? { activeId: library.activeId } : {}) }
          // Saving a new active conversation must precede references to its id.
          if (library && (payload.action === 'remove' || payload.conversation.id !== library.activeId)) delete payload.activeId
          void queueConversation(item.docId, item.path, payload).catch(() => {})
        }
        const library = libraryRef.current
        const active = library?.conversations.find(item => item.id === library.activeId)
        if (active) void queueConversation(library.docId, library.path, { action: 'save', conversation: active, activeId: active.id }).catch(() => {})
      }, [queueConversation])
      const cacheLibrary = useCallback(library => {
        writeStore('conversations:' + library.path, conversationBackup(library))
        setConversations([...library.conversations])
      }, [])
      const commitConversation = useCallback((conversation, library = libraryRef.current) => {
        if (!library) return
        library.conversations = [conversation, ...library.conversations.filter(item => item.id !== conversation.id)]
        library.pendingIds.add(conversation.id)
        cacheLibrary(library)
        void queueConversation(library.docId, library.path, { action: 'save', conversation, ...(conversation.id === library.activeId ? { activeId: library.activeId } : {}) }).then(() => {
          // Only remove the pre-multiconversation backup after a durable save.
          removeStore('chat:' + library.path)
        }).catch(() => {})
      }, [cacheLibrary, queueConversation])
      const saveCurrentConversation = useCallback((settle = false) => {
        const library = libraryRef.current
        const live = liveChatRef.current
        if (!library || live?.activeId !== library.activeId) return null
        const previous = library.conversations.find(item => item.id === library.activeId)
        if (!previous) return null
        const next = { ...previous, ...live, id: previous.id,
          messages: settle ? settledMessages(live.messages) : live.messages, updatedAt: Date.now(),
          title: savedConversationTitle(previous, live.messages, t('unnamedConversation')) }
        delete next.activeId
        commitConversation(next, library)
        return next
      }, [commitConversation, t])
      const activateConversation = useCallback((conversation, library = libraryRef.current) => {
        if (!library) return
        library.activeId = conversation.id
        setActiveConversationId(conversation.id)
        setMessages(settledMessages(conversation.messages))
        setQuestionDraft(conversation.draft || '')
        setPendingQuotes(quotesFromStore(conversation.quote))
        setModelSelection(conversation.modelSelection || null)
        setMode(conversation.mode === 'reread' ? 'reread' : 'learn')
        setBusy(false)
        cacheLibrary(library)
      }, [cacheLibrary])

      useEffect(() => {
        const release = event => {
          if ((event.code || event.key) === heldActivationRef.current) heldActivationRef.current = null
        }
        const blur = () => { heldActivationRef.current = null }
        window.addEventListener('keyup', release, true)
        window.addEventListener('blur', blur)
        return () => {
          window.removeEventListener('keyup', release, true)
          window.removeEventListener('blur', blur)
          heldActivationRef.current = null
        }
      }, [])

      useEffect(() => { docRef.current = doc }, [doc])

      // A new document starts with every chapter collapsed.
      useEffect(() => {
        setExpandedToc(new Set())
        setSearchHit(null)
        setSearchPositionStatus('')
        setSearchOpen(false)
        setEngine('')
        setImagePreview(null)
      }, [doc?.id])

      useModalFocus(tocOpen, () => setTocOpen(false), tocRef)

      const toggleTocChapter = useCallback(index => {
        setExpandedToc(previous => {
          const next = new Set(previous)
          if (next.has(index)) next.delete(index)
          else next.add(index)
          return next
        })
      }, [])

      const tocPlan = useMemo(
        () => buildTocPlan(doc?.toc ?? [], expandedToc),
        [doc?.toc, expandedToc],
      )

      const showToast = useCallback((message, duration = 2400) => {
        const id = ++toastIdRef.current
        setToasts(current => [...current.slice(-2), { id, message }])
        const timer = window.setTimeout(() => {
          toastTimersRef.current.delete(id)
          setToasts(current => current.filter(item => item.id !== id))
        }, duration)
        toastTimersRef.current.set(id, timer)
      }, [])

      useEffect(() => () => {
        for (const timer of toastTimersRef.current.values()) window.clearTimeout(timer)
        toastTimersRef.current.clear()
      }, [])

      const closeImagePreview = useCallback(() => setImagePreview(null), [])

      const rememberRecent = useCallback(nextDoc => {
        const entry = {
          path: nextDoc.path,
          name: nextDoc.name,
          extension: nextDoc.extension,
          size: nextDoc.size,
          time: Date.now(),
        }
        setRecent(previous => {
          const next = [entry, ...previous.filter(item => item.path !== entry.path)].slice(0, 12)
          writeStore('recent', next)
          return next
        })
      }, [])

      const addReference = useCallback(reference => {
        if (!reference || typeof reference.path !== 'string' || reference.path === '') return
        const limit = Math.max(1, Math.min(8, Number(boot?.defaults?.maxReferenceDocs) || MAX_REFERENCE_DOCS))
        setReferences(previous => {
          if (previous.some(item => readingPath(item.path) === readingPath(reference.path))) return previous
          return [...previous, reference].slice(0, limit)
        })
      }, [boot?.defaults?.maxReferenceDocs])

      const removeReference = useCallback(path => {
        setReferences(previous => previous.filter(item => item.path !== path))
      }, [])

      const mentionBase = useMemo(() => {
        const path = typeof doc?.path === 'string' ? doc.path : ''
        const cut = Math.max(path.lastIndexOf('\\'), path.lastIndexOf('/'))
        return cut >= 0 ? path.slice(0, cut + 1) : ''
      }, [doc?.path])

      const openBrowser = useCallback(() => {
        browserDismissedRef.current = false
        setOpenError('')
        setBrowserOpen(true)
      }, [])

      const openPath = useCallback(async (path, options = {}) => {
        if (openingRef.current !== null) return
        readerControlsRef.current?.('flush-position')
        saveCurrentConversation(true)
        browserDismissedRef.current = false
        openingRef.current = path
        setOpeningPath(path)
        setOpenError('')
        try {
          askAbortRef.current?.abort()
          askAbortRef.current = null
          setBusy(false)
          translationAbortRef.current?.abort()
          const body = await (async () => {
            const response = await apiPost('/open', { path })
            return response.json()
          })()
          if (body?.ok !== true || body.doc === undefined) throw new Error(body?.error?.message ?? t('parseError'))
          const nextDoc = body.doc
          nextDoc.readerPosition = await fetchReadingPosition(nextDoc)
          await saveQueueRef.current
          let saved
          try { saved = await apiGet('/conversations?id=' + encodeURIComponent(nextDoc.id)) }
          catch (error) { throw new Error(t('conversationLoadFailed') + ' ' + error.message) }
          const cached = readStore('conversations:' + nextDoc.path, null)
          const legacy = readStore('chat:' + nextDoc.path, [])
          const restored = restoreConversationBackup(saved, cached)
          let items = restored.conversations
          const migrate = items.length === 0
          if (items.length === 0 && Array.isArray(legacy) && legacy.length) items = [newConversation(t, {
            messages: settledMessages(legacy), title: conversationTitle(legacy, t('unnamedConversation')), mode })]
          if (items.length === 0) items = [newConversation(t, { mode, modelSelection })]
          const activeId = cached?.pendingIds?.length ? cached.activeId : saved.activeId || cached?.activeId
          const active = items.find(item => item.id === activeId) || items[0]
          const library = { path: nextDoc.path, docId: nextDoc.id, conversations: items, activeId: active.id, pendingIds: new Set(), deletedIds: new Set(restored.deletedIds) }
          libraryRef.current = library
          docRef.current = nextDoc
          activateConversation(active, library)
          // Save active first so other migrated records can reference its id.
          commitConversation(active, library)
          for (const item of items) if (item.id !== active.id && (migrate || restored.recovered.some(recovered => recovered.id === item.id))) commitConversation(item, library)
          for (const id of restored.deletedIds) void queueConversation(library.docId, library.path, { action: 'remove', id, activeId: active.id }).catch(() => {})
          setDoc(nextDoc)
          setReferences([])
          setActivePage(0)
          setPdfPageCount(0)
          setJumpRequest(null)
          setPositionBlock(nextDoc.blocks[0]?.id ?? 0)
          setProgress(0)
          setSelection(null)
          setBrowserOpen(false)
          setTocOpen(false)
          writeStore('current', nextDoc.path)
          rememberRecent(nextDoc)
          translationDocRef.current = nextDoc.path
          const storedTranslations = readStore(`translations:${nextDoc.path}`, [])
          setTranslations(Array.isArray(storedTranslations)
            ? storedTranslations
              .filter(item => item !== null && typeof item === 'object' && typeof item.id === 'string')
              .map(item => item.status === 'streaming' ? { ...item, status: 'aborted' } : item)
            : [])
          if (typeof window !== 'undefined' && window.innerWidth <= 1080) setChatOpen(false)
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error)
          if (options.restore === true) {
            setOpenError('')
            showToast(t('restoreFailed'))
            removeStore('current')
          } else if (browserDismissedRef.current) {
            // The user closed the picker while this open was still running.
            // Report the failure without popping the picker back up.
            showToast(message)
          } else {
            setOpenError(message)
            setBrowserOpen(true)
          }
        } finally {
          openingRef.current = null
          setOpeningPath(null)
        }
      }, [rememberRecent, showToast, t, saveCurrentConversation, activateConversation, commitConversation, mode, modelSelection, queueConversation])

      useEffect(() => {
        if (doc === null || doc.extraction !== 'pending') return undefined
        let alive = true
        void (async () => {
          try {
            const response = await apiPost('/extract', { docId: doc.id })
            const body = await response.json().catch(() => undefined)
            if (!alive) return
            if (body?.ok !== true || body.doc === undefined) {
              throw new Error(body?.error?.message ?? t('extractFailed'))
            }
            setDoc(previous => previous !== null && previous.id === body.doc.id ? body.doc : previous)
          } catch (error) {
            if (!alive) return
            const message = error instanceof Error ? error.message : String(error)
            setDoc(previous => previous !== null && previous.id === doc.id
              ? { ...previous, extraction: 'error', warnings: [...(previous.warnings ?? []), `${t('extractFailed')}${message}`] }
              : previous)
          }
        })()
        return () => { alive = false }
      }, [doc?.id, doc?.extraction, t])

      useEffect(() => {
        let alive = true
        void (async () => {
          try {
            const body = await apiGet('/bootstrap')
            if (!alive) return
            setBoot(body)
            pluginVersion = typeof body.version === 'string' ? body.version : ''
            if (targetLanguage === '') {
              const next = body.defaults?.defaultTargetLanguage ?? 'zh-CN'
              setTargetLanguage(next)
              writeStore('targetLanguage', next)
            }
            if (!restoredRef.current) {
              restoredRef.current = true
              const current = readStore('current', '')
              if (typeof current === 'string' && current !== '' && docRef.current === null) {
                void openPath(current, { restore: true })
              }
            }
          } catch (error) {
            if (alive) setBootError(error instanceof Error ? error.message : String(error))
          }
        })()
        return () => { alive = false }
        // Bootstrap only once; openPath stabilizes on its own state dependencies.
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [])

      useEffect(() => {
        writeStore('chatOpen', chatOpen)
      }, [chatOpen])

      useEffect(() => {
        if (!doc || libraryRef.current?.path !== doc.path || libraryRef.current?.activeId !== activeConversationId) return undefined
        // Keep a synchronous browser backup; Host writes coalesce streaming deltas.
        const library = libraryRef.current
        const previous = library.conversations.find(item => item.id === activeConversationId)
        if (!previous) return undefined
        const next = { ...previous, messages, draft: questionDraft, quote: quoteStoreValue(pendingQuotes), modelSelection, mode,
          title: savedConversationTitle(previous, messages, t('unnamedConversation')), updatedAt: Date.now() }
        library.conversations = library.conversations.map(item => item.id === next.id ? next : item)
        library.pendingIds.add(next.id)
        writeStore('conversations:' + library.path, conversationBackup(library))
        const timer = window.setTimeout(() => {
          chatSaveAtRef.current = Date.now()
          // A title request may finish while this autosave timer is waiting.
          const current = library.conversations.find(item => item.id === next.id)
          if (!current) return
          commitConversation({ ...next, title: current.title, ...(current.titleSource ? { titleSource: current.titleSource, titleBasis: current.titleBasis } : {}) }, library)
        }, Math.max(0, 1000 - (Date.now() - chatSaveAtRef.current)))
        return () => window.clearTimeout(timer)
      }, [doc?.id, messages, questionDraft, pendingQuotes, modelSelection, mode, activeConversationId, commitConversation, t])
      // Summarize one conversation at a time, only between answer/translation requests.
      // Existing records are upgraded lazily for the currently opened document.
      useEffect(() => {
        const library = libraryRef.current
        if (!doc || openingPath || busy || translationBusy || !library || library.path !== doc.path || titleRequestRef.current) return undefined
        const ordered = [...library.conversations].sort((a, b) => Number(b.id === library.activeId) - Number(a.id === library.activeId))
        const candidate = ordered.find(item => {
          const basis = conversationTitleBasis(item.messages)
          return basis && !(item.titleSource === 'model' && item.titleBasis === basis) && !titleAttemptsRef.current.has(library.path + '\0' + item.id + '\0' + basis)
        })
        if (!candidate) { setTitleStatus(''); return undefined }
        const basis = conversationTitleBasis(candidate.messages)
        const key = library.path + '\0' + candidate.id + '\0' + basis
        const timer = window.setTimeout(() => {
          const controller = new AbortController()
          titleRequestRef.current = controller
          titleAttemptsRef.current.add(key)
          setTitleStatus(t('titleGenerating'))
          void (async () => {
            try {
              const response = await apiPost('/conversation-title', {
                docId: library.docId, messages: conversationTitleMessages(candidate.messages),
                modelSelection: candidate.modelSelection, language: lang,
              }, { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(45000)]) })
              const body = await response.json()
              if (body.ok !== true || typeof body.title !== 'string' || !body.title.trim()) throw new Error(body.error?.message || t('titleFailed'))
              const current = library.conversations.find(item => item.id === candidate.id)
              // Never resurrect a deleted record, overwrite a newer conversation,
              // or apply a response after switching documents or unmounting.
              if (controller.signal.aborted || libraryRef.current !== library || !current || conversationTitleBasis(current.messages) !== basis) return
              commitConversation({ ...current, title: body.title.trim(), titleSource: 'model', titleBasis: basis }, library)
            } catch (error) {
              if (!controller.signal.aborted && libraryRef.current === library) setTitleError(t('titleFailed') + ': ' + error.message)
            } finally {
              if (controller.signal.aborted) titleAttemptsRef.current.delete(key)
              if (titleRequestRef.current === controller) {
                titleRequestRef.current = null
                setTitleStatus('')
                setTitleRevision(value => value + 1)
              }
            }
          })()
        }, 800)
        return () => window.clearTimeout(timer)
      }, [doc?.id, openingPath, conversations, busy, translationBusy, titleRevision, commitConversation, lang, t])
      const retryTitles = useCallback(() => {
        titleAttemptsRef.current.clear()
        setTitleError('')
        setTitleRevision(value => value + 1)
      }, [])
      useEffect(() => {
        titleAttemptsRef.current.clear()
        setTitleError('')
        setTitleStatus('')
        return () => {
          titleRequestRef.current?.abort()
          titleRequestRef.current = null
        }
      }, [doc?.id])

      useEffect(() => {
        const flush = () => saveCurrentConversation(true)
        window.addEventListener('pagehide', flush)
        const hidden = () => { if (document.visibilityState === 'hidden') flush() }
        document.addEventListener('visibilitychange', hidden)
        return () => { flush(); window.removeEventListener('pagehide', flush); document.removeEventListener('visibilitychange', hidden) }
      }, [saveCurrentConversation])

      useEffect(() => {
        if (doc === null || translationDocRef.current !== doc.path) return undefined
        const timer = window.setTimeout(() => {
          if (translations.length === 0) removeStore(`translations:${doc.path}`)
          else writeStore(`translations:${doc.path}`, translations.slice(0, 20))
        }, 220)
        return () => window.clearTimeout(timer)
      }, [doc, translations])

      useEffect(() => () => {
        try { askAbortRef.current?.abort() } catch { /* request already settled */ }
        try { translationAbortRef.current?.abort() } catch { /* request already settled */ }
      }, [])

      useEffect(() => {
        if (selection?.source !== 'region') return undefined
        const dismiss = event => {
          // The language picker and action buttons belong to this selection.
          // Choosing a language must leave the crop visible until an action.
          if (event.target instanceof Element && event.target.closest('.dsr-selection') !== null) return
          setSelection(null)
        }
        document.addEventListener('pointerdown', dismiss, true)
        document.addEventListener('scroll', dismiss, true)
        window.addEventListener('resize', dismiss)
        return () => {
          document.removeEventListener('pointerdown', dismiss, true)
          document.removeEventListener('scroll', dismiss, true)
          window.removeEventListener('resize', dismiss)
        }
      }, [selection])

      useEffect(() => {
        setAnnotations([]);setAnnotationsError('');setNotesDialog(null);setEvidenceRef(null)
        setClips([]);setClipsOpen(false)
        if (!doc) return undefined
        let alive = true
        const revision = ++annotationsRevisionRef.current
        setAnnotationsLoading(true)
        apiGet('/annotations?id='+encodeURIComponent(doc.id)).then(body=>{
          if(!alive)return
          if(body.ok!==true)throw new Error(body.error?.message||t('notesFailed'))
          if(annotationsRevisionRef.current===revision)setAnnotations(body.annotations)
        }).catch(error=>{if(alive)setAnnotationsError(error.message)}).finally(()=>{if(alive)setAnnotationsLoading(false)})
        return ()=>{alive=false}
      },[doc?.id])
      const editAnnotation = useCallback(item => setNotesDialog({initial:item}), [])
      const saveAnnotation = async value => {
        if (annotationsLoading) throw new Error(t('noteLoading'))
        const id=doc.id
        const response=await apiPost('/annotations',{docId:id,action:'upsert',annotation:value})
        const body=await response.json()
        if(body.ok!==true)throw new Error(body.error?.message||t('notesFailed'))
        annotationsRevisionRef.current += 1
        if(docRef.current?.id===id)setAnnotations(old=>[...old.filter(item=>item.id!==body.annotation.id),body.annotation])
        showToast(t('notesSaved'))
      }
      const removeAnnotation = async id => {
        if (annotationsLoading) throw new Error(t('noteLoading'))
        const docId=doc.id
        const response=await apiPost('/annotations',{docId,action:'remove',id})
        const body=await response.json()
        if(body.ok!==true)throw new Error(body.error?.message||t('notesFailed'))
        annotationsRevisionRef.current += 1
        if(docRef.current?.id===docId)setAnnotations(old=>old.filter(item=>item.id!==id))
      }
      const removeHighlightMatches = matches => {
        if (!Array.isArray(matches) || matches.length === 0) return
        void Promise.all(matches.map(item => removeAnnotation(item.id))).then(() => {
          setSelection(null)
          showToast(t('highlightRemoved'))
        }).catch(error => showToast(error.message))
      }
      const annotationFromSelection = type => {
        if(!selection || selection.crossPage) {showToast(t('onePageOnly'));return}
        if(type==='highlight') {
          const matches=matchingHighlights(annotations,selection)
          if(matches.length>0) {removeHighlightMatches(matches);return}
        }
        if(selection.htmlRegion) {
          const region=normalizeHtmlRegion(selection.htmlRegion)
          if(region===null) {showToast(t('htmlRegionUnavailable'));return}
          const value={type,blockId:selection.blockId,htmlRegion:region,quote:selection.text??'',note:'',tags:[]}
          if(type==='highlight')void saveAnnotation(value).then(()=>setSelection(null)).catch(error=>showToast(error.message))
          else {setNotesDialog({initial:value});setSelection(null)}
          return
        }
        if(selection.source==='html') {
          const anchor=normalizeHtmlAnchor(selection.htmlAnchor,doc)
          if(anchor===null) {showToast(t('htmlHighlightUnavailable'));return}
          const value={type,blockId:anchor.start.blockId,htmlAnchor:anchor,quote:selection.text??'',note:'',tags:[]}
          if(type==='highlight')void saveAnnotation(value).then(()=>setSelection(null)).catch(error=>showToast(error.message))
          else {setNotesDialog({initial:value});setSelection(null)}
          return
        }
        const value={type,pdfPage:selection.pdfPage,blockId:selection.blockId,crop:selection.crop,rects:selection.rects??[],quote:selection.text??'',note:'',tags:[]}
        if(type==='highlight')void saveAnnotation(value).then(()=>setSelection(null)).catch(error=>showToast(error.message))
        else {setNotesDialog({initial:value});setSelection(null)}
      }

      // Excerpts are deliberately session-only. PDF and HTML regions keep the
      // same visual form: a crop or a real raster screenshot. HTML text keeps
      // its text/anchor, and durable highlights live in annotations above.
      const saveClip = selected => {
        if (selected?.source === 'region' && selected.htmlRegion) {
          const region = normalizeHtmlRegion(selected.htmlRegion)
          if (region === null) {
            showToast(t('htmlRegionUnavailable'))
            return false
          }
          const image = normalizeHtmlImage(selected.htmlImage)
          if (image === null) {
            showToast(t(selected.htmlImagePending ? 'htmlRegionImagePending' : 'htmlRegionImageUnavailable'))
            return false
          }
          const imageWidth = htmlImageSize(selected.htmlImageWidth)
          const imageHeight = htmlImageSize(selected.htmlImageHeight)
          setClips(previous => [{
            id: uid(), kind: 'html-region', htmlImage: image, pdfPage: null,
            page: selected.page, blockId: selected.blockId, htmlRegion: region,
            imageWidth, imageHeight, aspect: imageWidth !== null && imageHeight !== null ? imageWidth / imageHeight : undefined,
            at: Date.now(),
          }, ...previous].slice(0, 60))
          setClipsOpen(true)
          setSelection(null)
          showToast(t('clipsSaved'))
          return true
        }
        if (selected?.source === 'html') {
          const text = String(selected.text ?? '').trim()
          if (text === '') {
            showToast(t('htmlClipNeedsText'))
            return false
          }
          setClips(previous => [{
            id: uid(), kind: 'html', text, pdfPage: null, page: selected.page,
            blockId: selected.blockId, htmlAnchor: normalizeHtmlAnchor(selected.htmlAnchor, doc), at: Date.now(),
          }, ...previous].slice(0, 60))
          setClipsOpen(true)
          setSelection(null)
          showToast(t('clipsSaved'))
          return true
        }
        if (!selected || selected.source !== 'region' || !selected.crop) {
          showToast(t('clipsNeedsRegion'))
          return false
        }
        const aspect = selected.rect && selected.rect.width > 0 && selected.rect.height > 0
          ? selected.rect.width / selected.rect.height
          : undefined
        setClips(previous => [{
          id: uid(), pdfPage: selected.pdfPage, page: selected.page,
          blockId: selected.blockId, crop: selected.crop, aspect, at: Date.now(),
        }, ...previous].slice(0, 60))
        setClipsOpen(true)
        setSelection(null)
        showToast(t('clipsSaved'))
        return true
      }

      const onPdfSelection = useCallback(selection => {
        setSelection(selection)
        if (selection !== null) {
          setPositionBlock(selection.blockId)
        }
      }, [])

      // The sandboxed selection lives in the iframe, not in window.getSelection().
      // Whenever the parent dismisses an HTML selection (E/Z/R, Esc, clicking
      // elsewhere), explicitly clear its native highlight too; otherwise the
      // next scroll snapshot would resurrect the old toolbar.
      useEffect(() => {
        if (selection?.source === 'html' || (selection?.source === 'region' && selection.htmlRegion)) {
          htmlSelectionActiveRef.current = true
          return
        }
        if (selection === null && htmlSelectionActiveRef.current) {
          htmlSelectionActiveRef.current = false
          setHtmlSelectionClearToken(value => value + 1)
        }
      }, [selection])

      const onPdfPosition = useCallback(blockId => {
        setPositionBlock(blockId)
      }, [])

      const onPdfPage = useCallback((page, total) => {
        const safePage = Math.max(1, Number(page) || 1)
        const safeTotal = Math.max(0, Number(total) || 0)
        setActivePage(safePage - 1)
        setPdfPageCount(safeTotal)
        setProgress(safeTotal <= 1
          ? 100
          : Math.min(100, Math.max(0, ((safePage - 1) / (safeTotal - 1)) * 100)))
      }, [])

      const setModePersisted = useCallback(next => {
        setMode(next)
        writeStore('mode', next)
      }, [])

      const setTargetLanguagePersisted = useCallback(next => {
        setTargetLanguage(next)
        writeStore('targetLanguage', next)
      }, [])

      const setChatOpenPersisted = useCallback(updater => {
        setChatOpen(updater)
      }, [])

      const currentBlock = doc?.blocks?.[positionBlock] ?? doc?.blocks?.[0]
      const currentHeading = currentBlock !== undefined && doc !== null
        ? [...(doc.toc ?? [])].reverse().find(item => item.blockId <= currentBlock.id)
        : undefined
      const positionLabel = currentBlock !== undefined
        ? `${doc.pages[currentBlock.page]?.label ?? ''}${currentHeading === undefined ? '' : ` · ${currentHeading.title}`}`
        : ''

      const sendQuestion = useCallback(async (question, quote = null, options = {}) => {
        if (doc === null || busy) return
        const clean = String(question).trim()
        if (clean === '') return
        const quoted = quotesFromStore(quote).slice(0, MAX_QUOTES)
        const primaryQuote = quoted[0] ?? null
        const selectionText = quoteText(quoted)
        const requestSelections = quoted.map(item => ({
          text: String(item.text ?? '').slice(0, 4000),
          crop: item.crop ?? null,
          pdfPage: item.pdfPage ?? null,
          page: item.page ?? null,
          blockId: item.blockId ?? null,
          ...(normalizeHtmlRegion(item.htmlRegion) ? { htmlRegion: normalizeHtmlRegion(item.htmlRegion) } : {}),
          source: item.source === 'region' ? 'region' : 'text',
        }))
        const cropQuote = quoted.find(item => item.crop !== null && item.crop !== undefined && Number.isInteger(Number(item.pdfPage))) ?? null
        const referenceLimit = Math.max(1, Math.min(8, Number(boot?.defaults?.maxReferenceDocs) || MAX_REFERENCE_DOCS))
        const requestReferences = (Array.isArray(options.references) ? options.references : references)
          .filter(reference => reference !== null && typeof reference === 'object' && typeof reference.path === 'string' && reference.path !== '')
          .slice(0, referenceLimit)
          .map((reference, index) => ({
            id: `R${index + 1}`,
            path: reference.path,
            name: reference.name || pathName(reference.path),
            title: reference.title || reference.name || pathName(reference.path),
          }))
        const baseMessages = options.history ?? messages
        const history = baseMessages
          .filter(message => message.pending !== true && message.error === undefined && message.aborted !== true)
          .slice(-10)
          .map(message => ({
            role: message.role,
            content: message.text,
            mode: message.mode,
            quote: message.quote ?? '',
            page: message.page ?? message.pdfPage ?? null,
            blockId: message.blockId ?? null,
            pdfPage: message.pdfPage ?? null,
            crop: message.crop ?? null,
            references: Array.isArray(message.references) ? message.references.map(reference => reference.name || reference.title || pathName(reference.path)) : null,
          }))
        const userMessage = {
          id: uid(),
          role: 'user',
          text: clean,
          quote: selectionText || (requestSelections.some(item => item.crop !== null) ? t('quoteRegion') : null),
          quotes: quoted,
          page: primaryQuote?.pdfPage ?? options.currentPage ?? activePage + 1,
          pdfPage: primaryQuote?.pdfPage ?? null,
          blockId: primaryQuote?.blockId ?? options.blockId ?? positionBlock,
          crop: primaryQuote?.crop ?? null,
          references: requestReferences,
          time: Date.now(),
          mode,
        }
        const assistantId = uid()
        const assistantMessage = {
          id: assistantId,
          role: 'assistant',
          text: '',
          reasoning: '',
          contextId: '',
          pending: true,
          mode,
          status: '',
          citationReferences: requestReferences,
          time: Date.now(),
        }
        const requestConversationId = libraryRef.current?.activeId
        const requestDocId = doc.id
        const updateRequestMessages = update => {
          if (libraryRef.current?.activeId === requestConversationId && libraryRef.current?.docId === requestDocId && !controller.signal.aborted && askAbortRef.current === controller) setMessages(update)
        }
        setMessages(() => [...baseMessages, userMessage, assistantMessage])
        // References belong to the question that was just asked; the message keeps them.
        if (requestReferences.length > 0) setReferences([])
        setPendingQuotes([])
        setBusy(true)
        setPanelTab('chat')
        setChatOpenPersisted(true)
        const controller = new AbortController()
        askAbortRef.current = controller
        const blockId = primaryQuote?.blockId ?? options.blockId ?? positionBlock
        let streamError = null
        // DeepSeek emits one character per delta. Coalesce deltas into one
        // React update per frame rather than re-rendering the Markdown tree
        // hundreds of times for a single answer.
        let pendingText = ''
        let pendingReasoning = ''
        let frameHandle = 0
        let reasoningTimer = 0
        const flushText = () => {
          if (pendingText === '' && pendingReasoning === '') return
          const chunk = pendingText
          const thought = pendingReasoning
          pendingText = ''
          pendingReasoning = ''
          updateRequestMessages(previous => previous.map(message => message.id === assistantId
            ? {
              ...message,
              text: message.text + chunk,
              reasoning: appendReasoning(message.reasoning, thought),
            }
            : message))
        }
        const scheduleFlush = () => {
          if (pendingText !== '') {
            if (reasoningTimer !== 0) {
              window.clearTimeout(reasoningTimer)
              reasoningTimer = 0
            }
            if (frameHandle !== 0) return
            frameHandle = window.requestAnimationFrame(() => {
              frameHandle = 0
              flushText()
            })
            return
          }
          // Reasoning-only frames are throttled: a long chain of thought
          // would otherwise re-render the whole message at 60 fps.
          if (reasoningTimer !== 0) return
          reasoningTimer = window.setTimeout(() => {
            reasoningTimer = 0
            flushText()
          }, 120)
        }
        const stopFlush = () => {
          if (frameHandle !== 0) {
            window.cancelAnimationFrame(frameHandle)
            frameHandle = 0
          }
          if (reasoningTimer !== 0) {
            window.clearTimeout(reasoningTimer)
            reasoningTimer = 0
          }
          flushText()
        }
        try {
          await streamPost('/ask', {
            docId: doc.id,
            modelSelection,
            question: clean,
            mode,
            blockId,
            selection: selectionText,
            selectionCrop: cropQuote?.crop ?? null,
            selectionPage: cropQuote?.pdfPage ?? null,
            selections: requestSelections,
            currentPage: options.currentPage ?? activePage + 1,
            history,
            references: requestReferences,
            overview: options.overview === true,
          }, controller.signal, frame => {
            if (frame.type === 'meta') {
              updateRequestMessages(previous => previous.map(message => message.id === assistantId
                ? {
                  ...message,
                  contextId: typeof frame.contextId === 'string' ? frame.contextId : '',
                  provider: frame.provider,
                  model: frame.model,
                }
                : message))
            } else if (frame.type === 'reasoning') {
              if (typeof frame.text === 'string') {
                pendingReasoning += frame.text
                scheduleFlush()
              }
            } else if (frame.type === 'delta') {
              pendingText += frame.text
              scheduleFlush()
            } else if (frame.type === 'resetText') {
              stopFlush()
              updateRequestMessages(previous => previous.map(message => message.id === assistantId
                ? { ...message, text: '', ahead: null }
                : message))
            } else if (frame.type === 'status') {
              updateRequestMessages(previous => previous.map(message => message.id === assistantId
                ? { ...message, status: frame.text }
                : message))
            } else if (frame.type === 'reading' && frame.entry !== null && typeof frame.entry === 'object') {
              updateRequestMessages(previous => previous.map(message => message.id === assistantId
                ? { ...message, reading: [...(Array.isArray(message.reading) ? message.reading : []), frame.entry].slice(-12) }
                : message))
            } else if (frame.type === 'pages') {
              updateRequestMessages(previous => previous.map(message => message.id === assistantId
                ? { ...message, pages: Array.isArray(frame.pages) ? frame.pages : [] }
                : message))
            } else if (frame.type === 'ahead') {
              stopFlush()
              updateRequestMessages(previous => previous.map(message => message.id === assistantId
                ? { ...message, ahead: { blockId: frame.blockId, page: frame.page, pageLabel: frame.pageLabel } }
                : message))
            } else if (frame.type === 'done') {
              stopFlush()
              updateRequestMessages(previous => previous.map(message => message.id === assistantId
                ? { ...message, pending: false, model: frame.model, provider: frame.provider, finishReason: frame.finishReason || 'stop', usage: frame.usage }
                : message))
            } else if (frame.type === 'error') {
              stopFlush()
              streamError = frame.message
              updateRequestMessages(previous => previous.map(message => message.id === assistantId
                ? { ...message, pending: false, error: frame.message, errorCode: frame.code, finishReason: frame.finishReason, usage: frame.usage }
                : message))
            } else if (frame.type === 'aborted') {
              stopFlush()
              updateRequestMessages(previous => previous.map(message => message.id === assistantId
                ? { ...message, pending: false, aborted: true, usage: frame.usage ?? message.usage }
                : message))
            }
          })
          stopFlush()
          if (streamError === null) {
            updateRequestMessages(previous => previous.map(message => message.id === assistantId && message.pending
              ? { ...message, pending: false, text: message.text || t('noAnswer') }
              : message))
          }
        } catch (error) {
          stopFlush()
          if (controller.signal.aborted) {
            updateRequestMessages(previous => previous.map(message => message.id === assistantId
              ? { ...message, pending: false, aborted: true }
              : message))
          } else {
            const message = error instanceof Error ? error.message : String(error)
            updateRequestMessages(previous => previous.map(item => item.id === assistantId
              ? { ...item, pending: false, error: message, errorCode: error.code || 'STREAM_ERROR' }
              : item))
          }
        } finally {
          stopFlush()
          if (askAbortRef.current === controller) {
            askAbortRef.current = null
            setBusy(false)
          }
        }
      }, [busy, doc, messages, mode, positionBlock, activePage, modelSelection, references, boot?.defaults?.maxReferenceDocs, setChatOpenPersisted, t])

      const stopQuestion = useCallback(() => {
        askAbortRef.current?.abort()
        askAbortRef.current = null
        setMessages(previous => settledMessages(previous))
        setBusy(false)
      }, [])

      const askFromSelection = useCallback((fresh = false) => {
        if (selection !== null) {
          const quote = quoteFromSelection(selection)
          const existing = fresh ? [] : pendingQuotes
          if (existing.length >= MAX_QUOTES) showToast(tr(t, 'quoteMax', { n: MAX_QUOTES }))
          else if (existing.some(item => sameQuote(item, quote))) showToast(t('quoteDuplicate'))
          else {
            if (fresh) setPendingQuotes([quote])
            else setPendingQuotes(previous => [...previous, quote])
            showToast(t('quoteAdded'))
          }
        }
        setChatOpenPersisted(true)
        setPanelTab('chat')
        setSelection(null)
        setQuestionFocus(value => value + 1)
      }, [selection, pendingQuotes, setChatOpenPersisted, showToast, t])

      useEffect(() => {
        if (!questionFocus || !chatOpen || panelTab !== 'chat') return
        const target = rootRef.current?.querySelector('.dsr-composer-box textarea:not(:disabled)')
          ?? rootRef.current?.querySelector('.dsr-composer')
        target?.focus({ preventScroll: true })
      }, [questionFocus, chatOpen, panelTab])

      const explainSelection = useCallback(() => {
        if (selection === null || doc === null) return
        if (busy) { showToast(t('explainBusy')); return }
        const quote = {
          text: selection.text,
          blockId: selection.blockId,
          page: selection.page,
          pdfPage: selection.pdfPage,
          crop: selection.crop,
          ...(selection.htmlRegion && normalizeHtmlRegion(selection.htmlRegion) ? { htmlRegion: normalizeHtmlRegion(selection.htmlRegion) } : {}),
        }
        setSelection(null)
        void sendQuestion(lang === 'en'
          ? 'Please explain what this passage means in the context of the document.'
          : '请解释这段内容在上下文中的含义，以及它为什么重要。', quote)
      }, [busy, doc, lang, selection, sendQuestion, showToast, t])

      const translateSelection = useCallback(async (target, selected = selection) => {
        if (doc === null || selected === null) return
        setSelection(null)
        setPanelTab('translate')
        setChatOpenPersisted(true)
        translationAbortRef.current?.abort()
        const id = uid()
        const pageLabel = doc.pages[selected.page]?.label ?? ''
        const entry = {
          id,
          source: selected.text || t('quoteRegion'),
          targetLanguage: target || targetLanguage,
          text: '',
          reasoning: '',
          contextId: '',
          status: 'streaming',
          blockId: selected.blockId,
          pageLabel,
          time: Date.now(),
        }
        setTranslations(previous => [entry, ...previous].slice(0, 20))
        setTranslationBusy(true)
        const controller = new AbortController()
        translationAbortRef.current = controller
        let pendingText = ''
        let pendingReasoning = ''
        let frameHandle = 0
        let reasoningTimer = 0
        const flushText = () => {
          if (pendingText === '' && pendingReasoning === '') return
          const chunk = pendingText
          const thought = pendingReasoning
          pendingText = ''
          pendingReasoning = ''
          setTranslations(previous => previous.map(item => item.id === id
            ? {
              ...item,
              text: item.text + chunk,
              reasoning: appendReasoning(item.reasoning, thought),
            }
            : item))
        }
        const scheduleFlush = () => {
          if (pendingText !== '') {
            if (reasoningTimer !== 0) {
              window.clearTimeout(reasoningTimer)
              reasoningTimer = 0
            }
            if (frameHandle !== 0) return
            frameHandle = window.requestAnimationFrame(() => {
              frameHandle = 0
              flushText()
            })
            return
          }
          // Reasoning-only frames are throttled: a long chain of thought
          // would otherwise re-render the whole message at 60 fps.
          if (reasoningTimer !== 0) return
          reasoningTimer = window.setTimeout(() => {
            reasoningTimer = 0
            flushText()
          }, 120)
        }
        const stopFlush = () => {
          if (frameHandle !== 0) {
            window.cancelAnimationFrame(frameHandle)
            frameHandle = 0
          }
          if (reasoningTimer !== 0) {
            window.clearTimeout(reasoningTimer)
            reasoningTimer = 0
          }
          flushText()
        }
        try {
          await streamPost('/translate', {
            modelSelection,
            docId: doc.id,
            selection: selected.text,
            selectionCrop: selected.crop ?? null,
            selectionPage: selected.pdfPage ?? null,
            blockId: selected.blockId,
            targetLanguage: target || targetLanguage,
          }, controller.signal, frame => {
            if (frame.type === 'meta') {
              setTranslations(previous => previous.map(item => item.id === id
                ? {
                  ...item,
                  contextId: typeof frame.contextId === 'string' ? frame.contextId : '',
                  targetLanguage: typeof frame.targetLanguage === 'string' ? frame.targetLanguage : item.targetLanguage,
                }
                : item))
            } else if (frame.type === 'reasoning') {
              if (typeof frame.text === 'string') {
                pendingReasoning += frame.text
                scheduleFlush()
              }
            } else if (frame.type === 'delta') {
              pendingText += frame.text
              scheduleFlush()
            } else if (frame.type === 'done') {
              stopFlush()
              setTranslations(previous => previous.map(item => item.id === id ? { ...item, status: 'done' } : item))
            } else if (frame.type === 'error') {
              stopFlush()
              setTranslations(previous => previous.map(item => item.id === id ? { ...item, status: 'error', error: frame.message, errorCode: frame.code, finishReason: frame.finishReason, usage: frame.usage } : item))
            } else if (frame.type === 'aborted') {
              stopFlush()
              setTranslations(previous => previous.map(item => item.id === id ? { ...item, status: 'aborted' } : item))
            }
          })
          stopFlush()
          setTranslations(previous => previous.map(item => item.id === id && item.status === 'streaming'
            ? { ...item, status: 'done' }
            : item))
        } catch (error) {
          stopFlush()
          if (controller.signal.aborted) {
            setTranslations(previous => previous.map(item => item.id === id ? { ...item, status: 'aborted' } : item))
          } else {
            setTranslations(previous => previous.map(item => item.id === id
              ? { ...item, status: 'error', error: error instanceof Error ? error.message : String(error) }
              : item))
          }
        } finally {
          stopFlush()
          if (translationAbortRef.current === controller) translationAbortRef.current = null
          setTranslationBusy(false)
        }
      }, [doc, selection, setChatOpenPersisted, targetLanguage, modelSelection])

      const retranslate = useCallback(item => {
        if (doc === null) return
        setTranslations(previous => previous.filter(entry => entry.id !== item.id))
        void translateSelection(item.targetLanguage, { text: item.source, blockId: item.blockId, page: doc.blocks[item.blockId]?.page ?? 0 })
      }, [doc, translateSelection])

      const clearChat = useCallback(() => {
        if (doc === null) return
        saveCurrentConversation(true)
        askAbortRef.current?.abort()
        askAbortRef.current = null
        const conversation = newConversation(t, { mode, modelSelection })
        const library = libraryRef.current
        library.activeId = conversation.id
        commitConversation(conversation, library)
        activateConversation(conversation, library)
        askFromSelection(true)
        showToast(t('conversationSaved'))
      }, [doc, mode, modelSelection, saveCurrentConversation, commitConversation, activateConversation, askFromSelection, showToast, t])

      const switchConversation = useCallback(id => {
        const library = libraryRef.current
        if (!library || id === library.activeId) return
        saveCurrentConversation(true)
        askAbortRef.current?.abort()
        askAbortRef.current = null
        const item = library.conversations.find(entry => entry.id === id)
        if (!item) return
        activateConversation(item, library)
        commitConversation({ ...item, messages: settledMessages(item.messages) }, library)
        setPanelTab('chat')
        setQuestionFocus(value => value + 1)
      }, [saveCurrentConversation, activateConversation, commitConversation])

      const deleteConversation = useCallback(id => {
        const library = libraryRef.current
        if (!library || !window.confirm(t('deleteConversationConfirm'))) return
        if (id === library.activeId) {
          askAbortRef.current?.abort()
          askAbortRef.current = null
          library.conversations = library.conversations.filter(item => item.id !== id)
          const next = library.conversations[0] || newConversation(t, { mode, modelSelection })
          if (!library.conversations.length) library.conversations = [next]
          activateConversation(next, library)
          void queueConversation(library.docId, library.path, { action: 'remove', id, activeId: null }).catch(() => {})
          commitConversation(next, library)
        } else {
          library.conversations = library.conversations.filter(item => item.id !== id)
          cacheLibrary(library)
          void queueConversation(library.docId, library.path, { action: 'remove', id, activeId: library.activeId }).catch(() => {})
        }
      }, [t, mode, modelSelection, activateConversation, commitConversation, cacheLibrary, queueConversation])

      const forkChat = useCallback(messageId => {
        if (busy) return
        const source = saveCurrentConversation()
        if (!source) return
        const branch = forkConversation(source, messageId, t)
        if (!branch) return
        const library = libraryRef.current
        library.activeId = branch.id
        commitConversation(branch, library)
        activateConversation(branch, library)
        setQuestionFocus(value => value + 1)
      }, [busy, saveCurrentConversation, commitConversation, activateConversation, t])

      const editQuestion = useCallback((messageId, text, branch) => {
        if (busy || !text.trim()) return
        const source = saveCurrentConversation()
        if (!source) return
        const index = source.messages.findIndex(item => item.id === messageId && item.role === 'user')
        if (index < 0) return
        const original = source.messages[index]
        const originalReferences = Array.isArray(original.references) ? original.references : []
        const history = source.messages.slice(0, index)
        setReferences(originalReferences)
        if (branch) {
          const fork = forkConversation(source, messageId, t)
          // The edited question is appended by sendQuestion; exclude the old one.
          fork.messages = history.map(item => ({ ...item, id: uid() }))
          libraryRef.current.activeId = fork.id
          commitConversation(fork)
          activateConversation(fork)
          void sendQuestion(text, quoteFromMessage(original), { history: fork.messages, blockId: original.blockId, currentPage: original.page, references: originalReferences })
        } else {
          setMessages(history)
          void sendQuestion(text, quoteFromMessage(original), { history, blockId: original.blockId, currentPage: original.page, references: originalReferences })
        }
      }, [busy, saveCurrentConversation, commitConversation, activateConversation, sendQuestion, t])

      const clearTranslations = useCallback(() => {
        translationAbortRef.current?.abort()
        setTranslations([])
        if (doc !== null) removeStore(`translations:${doc.path}`)
      }, [doc])

      const scrollToBlock = useCallback(blockId => {
        setTocOpen(false)
        setSelection(null)
        setPositionBlock(blockId)
        setJumpRequest(previous => ({ blockId, token: (previous?.token ?? 0) + 1 }))
      }, [])

      const jumpToSearch = useCallback(result => {
        if (HTML_DOC_EXTENSIONS.has(doc?.extension)) {
          setSelection(null)
          setSearchHit(null)
          setSearchPositionStatus('searchPositionHtml')
          setPositionBlock(result.blockId)
          setJumpRequest(previous => ({ blockId: result.blockId, token: (previous?.token ?? 0) + 1 }))
          return
        }
        const physical = doc?.pages[result.page]?.pdfPage
        const pageNumber = Number.isInteger(physical) && physical >= 1 && physical <= pdfPageCount ? physical : pdfPageForBlock(doc, result.blockId, pdfPageCount)
        if (!pageNumber) return
        const token = uid()
        setSelection(null)
        setSearchPositionStatus('searchPositionLoading')
        setSearchHit({ pageNumber, query: result.query, context: result.context, contextStart: result.contextStart, pageOccurrence: result.pageOccurrence, options: result.options, token, approximate: doc.extension !== 'pdf' && physical !== pageNumber })
        setPositionBlock(result.blockId)
        setJumpRequest(previous => ({ pageNumber, blockId: result.blockId, token: (previous?.token ?? 0) + 1 }))
      }, [doc, pdfPageCount])

      const readPage = useCallback((page, blockId) => {
        if (doc?.extension !== 'pdf' && Number.isInteger(blockId)) {
          scrollToBlock(blockId)
          return
        }
        const pageNumber = Number(page)
        if (!Number.isInteger(pageNumber) || pageNumber < 1) return
        setTocOpen(false)
        setSelection(null)
        if (Number.isInteger(blockId)) setPositionBlock(blockId)
        setJumpRequest(previous => ({ pageNumber, blockId, token: (previous?.token ?? 0) + 1 }))
      }, [doc?.extension, scrollToBlock])

      const exitImmersive = useCallback(() => {
        const root = rootRef.current
        if (!root || document.fullscreenElement !== root) {
          if (immersiveRef.current) {
            immersiveRef.current = false
            setImmersive(false)
          }
          return
        }
        if (typeof document.exitFullscreen !== 'function') {
          immersiveRef.current = false
          setImmersive(false)
          return
        }
        const fail = error => {
          console.error('[study-reader] could not leave full screen:', error)
          showToast(tr(t, 'immersiveExitFailed', { message: error instanceof Error ? error.message : String(error) }))
        }
        try {
          const pending = document.exitFullscreen()
          if (pending && typeof pending.catch === 'function') pending.catch(fail)
        } catch (error) {
          fail(error)
        }
      }, [showToast, t])

      const enterImmersive = useCallback(async () => {
        const root = rootRef.current
        if (!root || doc === null || !doc.canPreview || document.fullscreenElement === root) return
        if (document.fullscreenEnabled === false || typeof root.requestFullscreen !== 'function') {
          showToast(t('immersiveUnsupported'))
          return
        }
        let pending
        try {
          // Keep this call synchronous inside the click so the browser can see
          // the user gesture required by the Fullscreen API.
          pending = root.requestFullscreen()
        } catch (error) {
          console.error('[study-reader] could not enter full screen:', error)
          showToast(tr(t, 'immersiveFailed', { message: error instanceof Error ? error.message : String(error) }))
          return
        }
        try {
          await pending
        } catch (error) {
          console.error('[study-reader] could not enter full screen:', error)
          showToast(tr(t, 'immersiveFailed', { message: error instanceof Error ? error.message : String(error) }))
          return
        }
        if (rootRef.current !== root || document.fullscreenElement !== root) {
          showToast(t('immersiveUnsupported'))
          return
        }
        // The request may resolve before or after fullscreenchange. Confirm
        // both the browser state and React state here.
        immersiveRef.current = true
        setImmersive(true)
        setTocOpen(false)
        setSearchOpen(false)
        setClipsOpen(false)
        setDiagnosticsOpen(false)
        setSelection(null)
        setNotesDialog(null)
        setEvidenceRef(null)
        setImagePreview(null)
        setBrowserOpen(false)
        if (immersiveChatRestoreRef.current === null) immersiveChatRestoreRef.current = chatOpen
        setChatOpen(true)
        setPanelTab('chat')
      }, [chatOpen, doc, showToast, t])

      // The browser can leave full screen without sending a key event to the
      // page (for example the native Esc accelerator). Always derive the
      // immersive UI from the real fullscreen element, never from our intent.
      useEffect(() => {
        const root = rootRef.current
        const onFullscreenChange = () => {
          const active = root !== null && document.fullscreenElement === root
          immersiveRef.current = active
          setImmersive(active)
          if (!active) {
            heldActivationRef.current = null
            if (immersiveChatRestoreRef.current !== null) {
              setChatOpen(immersiveChatRestoreRef.current)
              immersiveChatRestoreRef.current = null
            }
          }
        }
        document.addEventListener('fullscreenchange', onFullscreenChange)
        return () => {
          document.removeEventListener('fullscreenchange', onFullscreenChange)
          if (root && document.fullscreenElement === root && typeof document.exitFullscreen === 'function') {
            try { void document.exitFullscreen().catch(() => {}) } catch {}
          }
        }
      }, [])

      useEffect(() => {
        if (!immersive) return undefined
        const onEscape = event => {
          if (event.key !== 'Escape' || event.isComposing || event.keyCode === 229) return
          event.preventDefault()
          event.stopPropagation()
          event.stopImmediatePropagation?.()
          if (!event.repeat) exitImmersive()
        }
        // Capture before dialogs and the HTML iframe bridge. Esc is the one
        // universal way out of immersive reading, so it must not be consumed
        // first by a search field, selection toolbar or context menu.
        window.addEventListener('keydown', onEscape, true)
        return () => window.removeEventListener('keydown', onEscape, true)
      }, [immersive, exitImmersive])

      useEffect(() => {
        if (!immersive) return undefined
        const frame = window.requestAnimationFrame(() => focusPdf(rootRef.current))
        return () => window.cancelAnimationFrame(frame)
      }, [immersive])

      // F/Q/X/R/G may move focus to an editor. Do not let the same held key
      // start typing there before its matching keyup or window blur.
      const onReaderKeyCapture = event => {
        if (event.isComposing || event.nativeEvent?.isComposing || event.keyCode === 229) return
        const key = event.code || event.key
        if (event.repeat && heldActivationRef.current === key) {
          event.preventDefault(); event.stopPropagation(); return
        }
        if (isKeyboardInput(event.target)) return
        const action = keyboardCommand(event, 'page')
        if (['search','ask','new-chat','note'].includes(action) || keyboardCommand(event, 'reader') === 'page-number') heldActivationRef.current = key
      }

      const onReaderKeyDown = event => {
        if (event.defaultPrevented || event.nativeEvent?.isComposing || event.isComposing || event.keyCode === 229) return
        const root = rootRef.current
        if (!root || openingPath) return
        const dialogs = root.querySelectorAll('[role="dialog"]')
        if (dialogs.length) {
          // O is also the close shortcut while the outline is open. Other
          // dialogs own their keys; none can accidentally flip the PDF.
          if (tocOpen && dialogs[dialogs.length - 1] === tocRef.current && !isKeyboardInput(event.target) && keyboardCommand(event, 'page', immersiveRef.current) === 'toc' && !event.repeat) {
            event.preventDefault(); event.stopPropagation(); setTocOpen(false)
          }
          return
        }
        if (event.key === 'Escape') {
          event.preventDefault(); event.stopPropagation()
          if (event.repeat) return
          if (selection) { setSelection(null); try { window.getSelection()?.removeAllRanges() } catch {} }
          else if (pendingQuotes.length > 0 && event.target.closest?.('.dsr-side')) setPendingQuotes([])
          else if (clipsOpen) setClipsOpen(false)
          else if (event.target.closest?.('.dsr-side')) setChatOpenPersisted(false)
          focusPdf(root)
          return
        }
        if (!doc || isKeyboardInput(event.target)) return
        const reading = event.target.closest?.('.dsr-original') || event.target === root
        const command = keyboardCommand(event, 'page', immersiveRef.current) ??
          (reading ? keyboardCommand(event, 'reader', immersiveRef.current) : null)
        if (!command) return
        event.preventDefault(); event.stopPropagation()
        if (['previous-page','next-page','scroll-up','scroll-down','zoom-in','zoom-out'].includes(command)) { readerControlsRef.current?.(command, event); return }
        if (event.repeat) return
        if (command === 'immersive') {
          if (immersiveRef.current) exitImmersive()
          else void enterImmersive()
        }
        else if (command === 'search') { setSelection(null); setTocOpen(false); setSearchOpen(true) }
        else if (command === 'toc') { setSelection(null); setSearchOpen(false); setTocOpen(true) }
        else if (command === 'ask') {
          if (selection?.htmlRegion && String(selection.text ?? '').trim() === '') { showToast(t('htmlRegionNoText')); return }
          askFromSelection()
        }
        else if (command === 'clip') {
          const intent = clipShortcutIntent(selection)
          if (intent === 'save') saveClip(selection)
          else {
            setSearchOpen(false)
            setTocOpen(false)
            setClipsOpen(value => !value)
          }
        }
        else if (command === 'new-chat') clearChat(true)
        else if (command === 'translate' || command === 'explain' || command === 'highlight' || command === 'note') {
          if (!selection) { showToast(t('shortcutNeedsSelection')); return }
          if ((command === 'translate' || command === 'explain') && selection.htmlRegion && String(selection.text ?? '').trim() === '') {
            showToast(t('htmlRegionNoText')); return
          }
          if (command === 'explain') explainSelection()
          else if (command === 'translate') void translateSelection(targetLanguage || boot?.defaults?.defaultTargetLanguage || 'zh-CN')
          else annotationFromSelection(command === 'highlight' ? 'highlight' : 'note')
        } else readerControlsRef.current?.(command)
      }

      const chatVisible = doc !== null && chatOpen

      // Ctrl/⌘+F opens the document finder even when focus is in the question
      // box or search input, instead of the browser's page-level finder.
      useEffect(() => {
        if (!doc) return undefined
        const onFind = event => {
          if (event.key !== 'f' && event.key !== 'F') return
          if (event.repeat || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || event.isComposing) return
          const root = rootRef.current
          const active = document.activeElement
          if (!root || (active !== document.body && !root.contains(active))) return
          if (root.querySelector('.dsr-search-layer') || root.querySelector('.dsr-modal-layer') || root.querySelector('.dsr-image-layer')) return
          event.preventDefault()
          event.stopPropagation()
          setSelection(null)
          setTocOpen(false)
          setSearchOpen(true)
        }
        window.addEventListener('keydown', onFind, true)
        return () => window.removeEventListener('keydown', onFind, true)
      }, [doc])

      const problems = []
      if (bootError !== '') problems.push(bootError)
      if (openError !== '') problems.push(openError)
      if (doc?.extractionError) problems.push(doc.extractionError)
      if (engine === 'pdfjs') problems.push(t('diagNoPdfium'))

      return h(PdfNightContext.Provider, { value: pdfNight }, h(CitationContext.Provider, { value: openEvidence }, h('div', { className: cls('dsr-root', immersive && 'dsr-immersive'), ref: rootRef, tabIndex: -1, onKeyDownCapture: onReaderKeyCapture, onKeyDown: onReaderKeyDown },
        h(TopBar, {
          doc,
          t,
          chatOpen,
          setChatOpen: setChatOpenPersisted,
          onOpen: openBrowser,
          onBack: () => {
            saveCurrentConversation(true)
            askAbortRef.current?.abort()
            askAbortRef.current = null
            setBusy(false)
            try {
              ctx.get('layout')?.selectPanel(null)
            } catch (error) {
              console.error('[study-reader] could not return to the conversation:', error)
            }
          },
          onToc: () => {
            setSearchOpen(false)
            setTocOpen(value => !value)
          },
          onSearch: () => {
            setTocOpen(false)
            setSearchOpen(value => !value)
          },
          onClips: () => {
            setSearchOpen(false)
            setTocOpen(false)
            setClipsOpen(value => !value)
          },
          clipsOpen,
          clipsCount: clips.length,
          onDiagnostics: () => {
            setTocOpen(false)
            setSearchOpen(false)
            setDiagnosticsOpen(true)
          },
          progress,
          activePage,
          pages: pdfPageCount,
          activityButton: h(ConversationActivity, { bridge: activityBridge, t, onToast: showToast }),
          onImmersive: () => { void enterImmersive() },
        }),
        h('div', { className: 'dsr-body' },
          bootError !== ''
            ? h('div', { className: 'dsr-warning', style: { position: 'absolute', top: 10, left: 16, right: 16, zIndex: 9 } }, h(Icon, { name: 'alert', size: 13 }), h('span', null, bootError))
            : null,
          doc === null
            ? h(Hero, {
              t,
              onOpen: openBrowser,
              recent,
              onOpenRecent: path => void openPath(path),
              loadingPath: openingPath,
              boot: boot === null ? null : { ...boot, recentPath: readStore('current', '') },
              onRestore: () => {
                const current = readStore('current', '')
                if (typeof current === 'string' && current !== '') void openPath(current, { restore: true })
              },
            })
            : doc.canPreview
              ? h('div', { className: 'dsr-reader-col' },
                doc.warnings?.length > 0
                  ? h('div', { className: 'dsr-original-warnings' }, doc.warnings.map((warning, index) => h('div', { key: index, className: 'dsr-warning' }, h(Icon, { name: 'alert', size: 12 }), h('span', null, warning))))
                  : null,
                HTML_DOC_EXTENSIONS.has(doc.extension)
                  ? h(HtmlOriginalView, {
                    key: doc.id,
                    doc,
                    t,
                    annotations,
                    immersive,
                    onNotes: () => setNotesDialog({initial:null}),
                    onSelect: onPdfSelection,
                    onPositionBlock: onPdfPosition,
                    onProgress: setProgress,
                    jumpRequest,
                    controlsRef: readerControlsRef,
                    onShortcutRelease: releaseHeldActivation,
                    clearSelectionToken: htmlSelectionClearToken,
                  })
                  : h(OriginalView, {
                    key: doc.id,
                    doc,
                    t,
                    pdfjsInfo: boot?.pdfjs,
                    onEngine: setEngine,
                    onSelect: onPdfSelection,
                    onPositionBlock: onPdfPosition,
                    onPageChange: onPdfPage,
                    jumpRequest,
                    annotations, onEditNote: editAnnotation, controlsRef: readerControlsRef, searchHit, onSearchStatus: setSearchPositionStatus,
                    onBookmark: page => setNotesDialog({initial:{type:"bookmark",pdfPage:page,note:"",tags:[],quote:""}}),
                    onNotes: () => setNotesDialog({initial:null}),
                  })
              )
              : h(OriginalUnavailable, {
                doc,
                t,
                onOpen: openBrowser,
              }),
          chatVisible
            ? h(SidePanel, {
              doc, t, mode, setMode: setModePersisted, panelTab, setPanelTab,
              messages, busy, onSend: sendQuestion, onStop: stopQuestion, draft: questionDraft, setDraft: setQuestionDraft,
              quotes: pendingQuotes,
              onRemoveQuote: quote => setPendingQuotes(previous => previous.filter(item => item.id !== quote.id)),
              onPreviewImage: setImagePreview,
              onClearChat: () => clearChat(),
              onAhead: scrollToBlock,
              onReadPage: readPage,
              translations, targetLanguage, setTargetLanguage: setTargetLanguagePersisted,
              onClearTranslations: clearTranslations, onTranslateAgain: retranslate,
              onToast: showToast,
              onClose: () => setChatOpenPersisted(false),
              modelAvailable: modelSelection ? models.some(item => item.provider === modelSelection.provider && item.model === modelSelection.model) : boot?.modelAvailable !== false,
               conversations, activeConversationId, onSwitchConversation: switchConversation, onDeleteConversation: deleteConversation,
               models, modelSelection, onModelChange: setModelSelection, onRefreshModels: refreshModels, modelError,
               saveError, onRetrySave: retrySave, titleStatus, titleError, onRetryTitles: retryTitles, onEdit: editQuestion, onFork: forkChat,
              positionLabel: positionLabel || t('currentPosition'),
              references, onAddReference: addReference, onRemoveReference: removeReference, baseDir: mentionBase, recent,
              maxReferences: Math.max(1, Math.min(8, Number(boot?.defaults?.maxReferenceDocs) || MAX_REFERENCE_DOCS)),
            })
            : null,
          chatVisible ? h('div', { className: 'dsr-scrim', onClick: () => setChatOpenPersisted(false) }) : null,
          openingPath !== null
            ? h('div', { className: 'dsr-overlay-loading' },
              h(Spinner, null),
              h('strong', null, t('loadingDoc')),
              h('span', null, openingPath))
            : null
        ),
        tocOpen && doc !== null
          ? h('div', { className: 'dsr-toc-layer', onMouseDown: event => { if (event.target === event.currentTarget) setTocOpen(false) } },
            h('div', {
              ref: tocRef,
              className: 'dsr-toc',
              role: 'dialog',
              'aria-modal': 'true',
              'aria-label': t('toc'),
              onClick: event => event.stopPropagation(),
              style: { ...tocCard.style, maxHeight: 'none' },
            },
              h('div', { className: 'dsr-toc-head', ...tocCard.moveProps },
                h('span', { className: 'dsr-toc-heading' },
                  h('span', null, t('toc')),
                  tocPlan.chapters > 0
                    ? h('span', { className: 'dsr-toc-sub' }, tr(t, 'tocChapterCount', { n: tocPlan.chapters }))
                    : null
                ),
                h('button', {
                  type: 'button',
                  className: 'dsr-toc-brief',
                  disabled: busy,
                  title: t('tocOverview'),
                  onClick: () => {
                    setTocOpen(false)
                    void sendQuestion(t('overviewQuestion'), null, { overview: true })
                  },
                }, t('tocOverview')),
                h('button', { type: 'button', className: 'dsr-icon-btn', onClick: () => setTocOpen(false), title: t('close'), 'aria-label': t('close') }, h(Icon, { name: 'close', size: 13 })),
                h(CardGrip, null)
              ),
              h('div', { className: 'dsr-toc-list' },
                tocPlan.nodes.length === 0
                  ? h('div', { className: 'dsr-toc-empty' }, t('noToc'))
                  : tocPlan.nodes.map(node => {
                    const item = node.item
                    const pageLabel = doc.pages[item.page]?.label ?? ''
                    if (node.kind === 'chapter') {
                      return h('div', {
                        key: `c-${node.index}-${item.blockId}-${item.title}`,
                        className: cls('dsr-toc-row', node.open && 'is-open'),
                      },
                        node.children > 0
                          ? h('button', {
                            type: 'button',
                            className: 'dsr-toc-caret',
                            'aria-expanded': node.open,
                            'aria-label': node.open ? t('tocCollapse') : t('tocExpand'),
                            title: node.open ? t('tocCollapse') : t('tocExpand'),
                            onClick: () => toggleTocChapter(node.index),
                          }, h(Icon, { name: 'chevron', size: 11 }))
                          : h('span', { className: 'dsr-toc-caret is-empty', 'aria-hidden': true }),
                        h('button', {
                          type: 'button',
                          className: 'dsr-toc-item dsr-toc-chapter',
                          title: item.title,
                          onClick: () => scrollToBlock(item.blockId),
                        },
                          h('span', { className: 'dsr-toc-label' }, item.title),
                          h('span', { className: 'dsr-toc-page' }, pageLabel)
                        )
                      )
                    }
                    return h('button', {
                      type: 'button',
                      key: `i-${node.index}-${item.blockId}-${item.title}`,
                      className: 'dsr-toc-item',
                      'data-level': node.level,
                      style: { paddingLeft: `${8 + (node.level - 1) * 12}px` },
                      title: item.title,
                      onClick: () => scrollToBlock(item.blockId),
                    },
                      h('span', { className: 'dsr-toc-label' }, item.title),
                      h('span', { className: 'dsr-toc-page' }, pageLabel)
                    )
                  })
              ),
              h(CardResizeHandles, { card: tocCard })
            )
          )
          : null,
        evidenceRef && doc ? h(EvidenceDialog, { key: `${doc.id}|${evidenceRef.reference}|${evidenceRef.path}`, doc, reference: evidenceRef.reference, referencePath: evidenceRef.path, pageCount: pdfPageCount, t, onClose: () => setEvidenceRef(null), onJump: (page,blockId) => {
          setSelection(null);setJumpRequest(previous => ({pageNumber:page,blockId,token:(previous?.token??0)+1}))
        } }) : null,
        notesDialog && doc ? h(AnnotationDialog, { key: doc.id, doc, items: annotations, loading: annotationsLoading, loadError: annotationsError, initial: notesDialog.initial, t, onClose: () => setNotesDialog(null), onSave: saveAnnotation, onRemove: removeAnnotation, onJump: item => {
          setSelection(null)
          setJumpRequest(previous => HTML_DOC_EXTENSIONS.has(doc.extension)
            ? {blockId:item.blockId,htmlAnchor:item.htmlAnchor??null,htmlRegion:item.htmlRegion??null,token:(previous?.token??0)+1}
            : {pageNumber:item.pdfPage,crop:item.crop,htmlAnchor:item.htmlAnchor??null,token:(previous?.token??0)+1})
        } }) : null,
        searchOpen && doc !== null
          ? h(SearchDialog, { doc, t, onJump: jumpToSearch, onQuery: () => { setSearchHit(null); setSearchPositionStatus('') }, positionStatus: searchPositionStatus, onClose: () => setSearchOpen(false) })
          : null,
        clipsOpen && doc !== null
          ? h(ClipPanel, {
            doc, t, clips,
            onClose: () => setClipsOpen(false),
            onJump: clip => {
              setSelection(null)
              setJumpRequest(previous => HTML_DOC_EXTENSIONS.has(doc.extension)
                ? { blockId: clip.blockId, htmlAnchor: clip.htmlAnchor ?? null, htmlRegion: clip.htmlRegion ?? null, token: (previous?.token ?? 0) + 1 }
                : { pageNumber: clip.pdfPage, crop: clip.crop, htmlAnchor: clip.htmlAnchor ?? null, token: (previous?.token ?? 0) + 1 })
            },
            onRemove: id => setClips(previous => previous.filter(clip => clip.id !== id)),
            onClear: () => setClips([]),
          })
          : null,
        h(ImageLightbox, { preview: imagePreview, t, onClose: closeImagePreview }),
        h(Diagnostics, {
          open: diagnosticsOpen,
          onClose: () => setDiagnosticsOpen(false),
          t,
          boot,
          doc,
          engine,
          problems,
          onToast: showToast,
        }),
        selection?.source === 'region'
          ? h('div', {
            className: 'dsr-region-box',
            'aria-hidden': true,
            style: {
              left: selection.rect.left,
              top: selection.rect.top,
              width: selection.rect.width,
              height: selection.rect.height,
              zIndex: 1199,
            },
          })
          : null,
        selection !== null
          ? h(SelectionBar, {
            selection,
            t,
            targetLanguage: targetLanguage || boot?.defaults?.defaultTargetLanguage || 'zh-CN',
            setTargetLanguage: setTargetLanguagePersisted,
            onTranslate: target => void translateSelection(target),
            onAsk: () => askFromSelection(),
            onExplain: explainSelection,
            onHighlight: () => annotationFromSelection('highlight'),
            onNote: () => annotationFromSelection('note'),
            highlighted: matchingHighlights(annotations, selection).length > 0,
            onClip: () => saveClip(selection),
          })
          : null,
        browserOpen
          ? h(FileBrowser, {
            t,
            defaultDir: boot?.defaultDir ?? '',
            homeDir: boot?.homeDir ?? '',
            workspaces: boot?.workspaces ?? [],
            places: boot?.places ?? [],
            recent,
            onClose: () => {
              browserDismissedRef.current = true
              setBrowserOpen(false)
              setOpenError('')
            },
            onOpenPath: path => void openPath(path),
            openingPath,
            openError,
          })
          : null,
        toasts.length > 0 || selection?.truncated
          ? h('div', { className: 'dsr-toast-stack' },
            selection?.truncated ? h('div', { className: 'dsr-toast', role: 'status', 'aria-live': 'polite' }, t('selectionTooLong')) : null,
            toasts.map(item => h('div', {
              key: String(item.id),
              className: 'dsr-toast',
              role: 'status',
              'aria-live': 'polite',
            }, item.message))
          )
          : null
      )))
    }

    return {
      inject: ['slots', 'locale', 'theme'],
      apply(ctx) {
        const activityBridge = createActivityBridge()
        // The reader remains loadable without the Session status stack. The
        // activity button appears only while all of these optional services are
        // available; its cleanup removes the button when any dependency unloads.
        ctx.inject([
          'sessions',
          'workspaces',
          'uiWorkspace',
          'remote',
          'remote:session',
          'uiSession',
          'uiSession:sessionStatus',
        ], scope => {
          scope.effect(() => {
            const sessionList = scope.sessions.list
            const workspaceList = scope.workspaces.list
            const statusTable = scope.uiSession.sessionStatus
            activityBridge.set({
              subscribeSessions: listener => sessionList.subscribe(listener),
              getSessions: () => sessionList.getSnapshot(),
              subscribeWorkspaces: listener => workspaceList.subscribe(listener),
              getWorkspaces: () => workspaceList.getSnapshot(),
              subscribeStatuses: listener => statusTable.subscribe(listener),
              getStatuses: () => statusTable.getSnapshot(),
              openSession: id => scope.uiWorkspace.openSession(id),
              markRead: typeof statusTable.mark === 'function' ? id => statusTable.mark(id, false) : undefined,
              loadPreview: (id, signal) => loadActivityPreview(scope.remote, id, signal),
            })
            return () => { activityBridge.set(null) }
          }, 'study-reader: conversation activity sources')
        })

        // The stylesheet lives for the plugin lifetime, not for one selected
        // main panel. This avoids a large style node being inserted/removed
        // while the host switches between main panels.
        ctx.effect(() => {
          const style = document.createElement('style')
          style.dataset.studyReader = 'styles'
          style.textContent = CSS
          const night = document.createElement('style')
          night.dataset.studyReader = 'pdf-night'
          // Display-only: keep source pixels, text selection and model crops
          // intact. Both PDFium and PDF.js, in either paging mode, share this
          // canvas class. Hue rotation keeps chart hues closer to the source;
          // brightness softens white text and gives white paper a #181818 base.
          night.textContent = `.dsr-root{--dsr-pdf-filter:${PDF_NIGHT_FILTER}}`
          const syncTheme = snapshot => {
            night.media = isPdfNight(snapshot) ? 'all' : 'not all'
          }
          syncTheme(ctx.theme.getTheme())
          document.head.appendChild(style)
          document.head.appendChild(night)
          const stopTheme = ctx.on('theme/change', syncTheme)
          return () => {
            stopTheme()
            night.remove()
            style.remove()
          }
        }, 'study-reader: styles')

        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: PANEL_ID,
          order: 30,
          label: () => panelLabel(ctx),
        }, PanelIcon))

        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: PANEL_ID,
          inject: () => ({}),
        }, props => h(StudyBoundary, { ctx }, h(StudyShell, { ...props, ctx, activityBridge }))))
      },
    }
  },
})
