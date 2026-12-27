import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import vm from 'node:vm'

const source = await readFile(new URL('../client.js', import.meta.url), 'utf8')

const helperNames = [
  'tr',
  'selectStudyActivity',
  'studyActivityStatus',
  'completedConversationIds',
  'activityCompletionToasts',
  'activityNoticePlacement',
  'createActivityChime',
  'activityMarkSummary',
  'activityBlockText',
  'activityClipText',
  'activityPreviewMessages',
  'loadActivityPreview',
  'createActivityBridge',
]
const helpers = helperNames.map(name => {
  const matches = [...source.matchAll(new RegExp(`^([ \\t]*)function ${name}\\([^\\n]*\\) \\{[\\s\\S]*?^\\1\\}`, 'gm'))]
  assert.equal(matches.length, 1, `expected one ${name} declaration`)
  return matches[0][0]
})
const activityConstants = [
  'ACTIVITY_NOTICE_WIDTH',
  'ACTIVITY_NOTICE_DURATION',
  'ACTIVITY_NOTICE_MIN_HEIGHT',
  'ACTIVITY_NOTICE_MAX_HEIGHT',
].map(name => {
  const match = source.match(new RegExp(`^\\s+const ${name} = [^\\n]+`, 'm'))
  assert.ok(match, `expected one ${name} constant`)
  return match[0].trim()
}).join('\n')
const {
  tr,
  selectStudyActivity,
  studyActivityStatus,
  completedConversationIds,
  activityCompletionToasts,
  activityNoticePlacement,
  createActivityChime,
  activityMarkSummary,
  activityBlockText,
  activityClipText,
  activityPreviewMessages,
  loadActivityPreview,
  createActivityBridge,
} = vm.runInNewContext(
  `${activityConstants}\n${helpers.join('\n')}\n({ ${helperNames.join(', ')} })`,
  Object.create(null),
  { filename: 'client.js:study-activity', timeout: 1000 },
)
const plain = value => JSON.parse(JSON.stringify(value))

const status = patch => ({
  running: false,
  pendingInteraction: undefined,
  completionUnread: false,
  completionFailed: false,
  ...patch,
})

test('activity groups separate waiting, working and unread sessions and skip archived subagents', () => {
  const sessions = {
    phase: 'ready',
    ids: ['working', 'waiting', 'unread', 'archived', 'blank', 'subagent', 'recent', 'idle'],
    byId: {
      working: { id: 'working', displayTitle: 'Run this', cwd: 'C:\\work', updatedAt: 500, blank: false },
      waiting: { id: 'waiting', displayTitle: 'Approve that', cwd: '', updatedAt: 600, blank: false },
      unread: { id: 'unread', displayTitle: 'Read this', cwd: '', updatedAt: 400, blank: false },
      archived: { id: 'archived', displayTitle: 'Archived', cwd: '', updatedAt: 900, blank: false },
      blank: { id: 'blank', displayTitle: 'New Session', cwd: '', updatedAt: 1000, blank: true },
      subagent: { id: 'subagent', displayTitle: 'Worker', cwd: '', updatedAt: 1100, blank: false, origin: 'subagent' },
      recent: { id: 'recent', displayTitle: 'Just ended', cwd: '', updatedAt: 700, blank: false },
      idle: { id: 'idle', displayTitle: 'Idle', cwd: '', updatedAt: 300, blank: false },
    },
  }
  const statuses = new Map([
    ['working', status({ running: true })],
    ['waiting', status({ pendingInteraction: { kind: 'approval' } })],
    ['unread', status({ completionUnread: true, completionFailed: true })],
    ['archived', status({ running: true, completionUnread: true })],
    ['blank', status({ completionUnread: true })],
    ['subagent', status({ running: true })],
    ['recent', status()],
    ['idle', status()],
  ])
  const activity = selectStudyActivity(sessions, statuses, new Set(['archived']), new Set(['recent']))
  assert.deepEqual(plain(activity.waiting.map(row => row.title)), ['Approve that'])
  assert.deepEqual(plain(activity.working.map(row => row.title)), ['Run this'])
  assert.deepEqual(plain(activity.unread.map(row => row.title)), ['Just ended', 'Read this'])
  assert.equal(activity.working[0].cwd, 'C:\\work')
  assert.equal(activity.unread[1].failed, true)
  assert.deepEqual(plain(selectStudyActivity(undefined, undefined, undefined, undefined)), {
    waiting: [],
    working: [],
    unread: [],
  })
})

test('row status keys keep pending interactions and failure ahead of a generic end', () => {
  assert.deepEqual(plain(studyActivityStatus({ pending: 'approval' })), { key: 'activityStatusApproval', tone: 'waiting' })
  assert.deepEqual(plain(studyActivityStatus({ pending: 'plan-review' })), { key: 'activityStatusPlanReview', tone: 'waiting' })
  assert.deepEqual(plain(studyActivityStatus({ pending: 'question' })), { key: 'activityStatusQuestion', tone: 'waiting' })
  assert.deepEqual(plain(studyActivityStatus({ pending: 'other' })), { key: 'activityStatusWaiting', tone: 'waiting' })
  assert.deepEqual(plain(studyActivityStatus({ running: true })), { key: 'activityStatusWorking', tone: 'working' })
  assert.deepEqual(plain(studyActivityStatus({ failed: true })), { key: 'activityStatusFailed', tone: 'failed' })
  assert.deepEqual(plain(studyActivityStatus({})), { key: 'activityStatusEnded', tone: 'done' })
})

test('a stopped conversation is detected only when it was previously running', () => {
  const previous = new Map([
    ['a', status({ running: true })],
    ['b', status({ running: true })],
    ['c', status()],
    ['d', status({ running: true })],
  ])
  const next = new Map([
    ['a', status({ completionUnread: true })],
    ['b', status({ running: true })],
    ['c', status()],
    ['e', status()],
  ])
  assert.deepEqual(plain(completedConversationIds(previous, next)), ['a'])
  assert.deepEqual(plain(completedConversationIds(undefined, next)), [])
  assert.deepEqual(plain(completedConversationIds(previous, undefined)), [])
  assert.deepEqual(
    plain(completedConversationIds(
      new Map([['starting', status()]]),
      new Map([['starting', status({ running: true })]]),
    )),
    [],
  )
  assert.deepEqual(
    plain(completedConversationIds(
      new Map([['unknown', status({ running: true })]]),
      new Map([['unknown', status({ running: undefined })]]),
    )),
    [],
  )
})

test('completion toasts summarize simultaneous endings and failures in at most two messages', () => {
  const dictionary = {
    activityToastEnded: 'ended:{title}',
    activityToastEndedMany: '{n} ended:{titles}',
    activityToastFailed: 'failed:{title}',
    activityToastFailedMany: '{n} failed:{titles}',
    activityToastListSeparator: ', ',
  }
  const t = key => dictionary[key] ?? key
  assert.deepEqual(plain(activityCompletionToasts(t, [])), [])
  assert.deepEqual(
    plain(activityCompletionToasts(t, [
      { id: 'a', title: 'A', failed: false },
      { id: 'b', title: 'B', failed: false },
      { id: 'c', title: 'C', failed: true },
    ])),
    ['2 ended:A, B', 'failed:C'],
  )
  assert.deepEqual(
    plain(activityCompletionToasts(t, [
      { id: 'a', title: 'A', failed: true },
      { id: 'b', title: 'B', failed: true },
    ])),
    ['2 failed:A, B'],
  )
  assert.equal(tr(t, 'activityToastEnded', { title: 'A' }), 'ended:A')
})

test('completion notices anchor below the bell with a bounded scrollable height', () => {
  assert.equal(activityNoticePlacement(null, { width: 800, height: 600 }), null)
  assert.deepEqual(
    plain(activityNoticePlacement(
      { top: 10, bottom: 41, left: 700, right: 731 },
      { width: 800, height: 600 },
    )),
    { top: 49, right: 69, width: 300, maxHeight: 260 },
  )
  assert.deepEqual(
    plain(activityNoticePlacement(
      { top: 10, bottom: 41, left: 290, right: 321 },
      { width: 320, height: 600 },
    )),
    { top: 49, right: 12, width: 296, maxHeight: 260 },
  )
  assert.deepEqual(
    plain(activityNoticePlacement(
      { top: 70, bottom: 101, left: 700, right: 731 },
      { width: 800, height: 120 },
    )),
    { top: 44, right: 69, width: 300, maxHeight: 64 },
  )
})

test('the completion chime uses Web Audio once and degrades quietly without it', async () => {
  const calls = []
  class FakeParam {
    setValueAtTime(value, time) { calls.push(['set', value, time]) }
    exponentialRampToValueAtTime(value, time) { calls.push(['ramp', value, time]) }
  }
  class FakeGain {
    gain = new FakeParam()
    connect(destination) { calls.push(['gain-connect', destination]) }
  }
  class FakeOscillator {
    frequency = new FakeParam()
    connect(destination) { calls.push(['oscillator-connect', destination]) }
    start(time) { calls.push(['start', time]) }
    stop(time) { calls.push(['stop', time]) }
  }
  let contexts = 0
  let closed = 0
  class FakeAudioContext {
    state = 'running'
    currentTime = 2
    destination = { kind: 'speaker' }
    constructor() { contexts += 1 }
    createGain() { return new FakeGain() }
    createOscillator() { return new FakeOscillator() }
    close() {
      closed += 1
      this.state = 'closed'
      return Promise.resolve()
    }
  }

  const play = createActivityChime({ AudioContext: FakeAudioContext })
  assert.equal(play(), true)
  assert.equal(play(), true)
  assert.equal(contexts, 1)
  assert.ok(calls.some(call => call[0] === 'start' && call[1] === 2))
  assert.ok(calls.some(call => call[0] === 'stop' && call[1] === 2.36))
  assert.ok(calls.some(call => call[0] === 'gain-connect' && call[1]?.kind === 'speaker'))
  assert.equal(play.warm(), true)
  assert.equal(play.dispose(), undefined)
  assert.equal(closed, 1)
  assert.equal(play.dispose(), undefined)
  assert.equal(closed, 1)
  assert.equal(play(), true)
  assert.equal(contexts, 2)

  assert.equal(createActivityChime(undefined)(), false)
  assert.equal(createActivityChime({ AudioContext: class { constructor() { throw new Error('blocked') } } })(), false)

  let resumed = 0
  let started = 0
  class SuspendedAudioContext {
    state = 'suspended'
    currentTime = 5
    destination = {}
    resume() {
      resumed += 1
      this.state = 'running'
      return Promise.resolve()
    }
    createGain() {
      return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }
    }
    createOscillator() {
      return {
        type: 'sine',
        frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {},
        start() { started += 1 },
        stop() {},
      }
    }
  }
  const warmPlay = createActivityChime({ AudioContext: SuspendedAudioContext })
  assert.equal(warmPlay.warm(), true)
  await Promise.resolve()
  assert.equal(resumed, 1)
  assert.equal(started, 0)
  assert.equal(warmPlay.dispose(), undefined)
  resumed = 0
  const playSuspended = createActivityChime({ AudioContext: SuspendedAudioContext })
  assert.equal(playSuspended(), true)
  await Promise.resolve()
  assert.equal(resumed, 1)
  assert.equal(started, 1)
})

test('mark-all summaries keep successful ids and report rejected or missing results', () => {
  assert.deepEqual(
    plain(activityMarkSummary(['a', 'b', 'c'], [
      { status: 'fulfilled' },
      { status: 'rejected' },
      { status: 'fulfilled' },
    ])),
    { marked: ['a', 'c'], failed: ['b'] },
  )
  assert.deepEqual(plain(activityMarkSummary(['a'], [])), { marked: [], failed: ['a'] })
  assert.deepEqual(plain(activityMarkSummary(null, [])), { marked: [], failed: [] })
})

test('preview text keeps only the newest human and assistant text and skips the rest', () => {
  assert.equal(activityBlockText('direct text'), 'direct text')
  assert.equal(
    activityBlockText([
      { type: 'text', text: 'a' },
      { type: 'reasoning', text: 'hidden' },
      { type: 'text', text: 'b' },
    ]),
    'a b',
  )
  assert.equal(activityClipText('  a   b  '), 'a b')
  const long = activityClipText('x'.repeat(250))
  assert.equal(long.length, 200)
  assert.ok(long.endsWith('…'))

  const records = [
    { type: 'event', event: { type: 'user/message', data: { source: { kind: 'user' }, content: [{ type: 'text', text: 'first question' }] } } },
    { type: 'event', event: { type: 'assistant/message', data: { message: { content: [{ type: 'reasoning', text: 'hidden reasoning' }, { type: 'text', text: 'first answer' }] } } } },
    { type: 'event', event: { type: 'user/message', data: { source: { kind: 'retry' }, content: [{ type: 'text', text: 'should skip' }] } } },
    { type: 'event', event: { type: 'tool/result', data: {} } },
    { type: 'event', event: { type: 'user/message', data: { source: { kind: 'user' }, content: [{ type: 'text', text: 'second question' }] } } },
    { type: 'event', event: { type: 'assistant/message', data: { message: { content: 'string answer' } } } },
  ]
  assert.deepEqual(plain(activityPreviewMessages(records)), [
    { role: 'assistant', text: 'first answer' },
    { role: 'user', text: 'second question' },
    { role: 'assistant', text: 'string answer' },
  ])
  assert.deepEqual(plain(activityPreviewMessages(records, 2)), [
    { role: 'user', text: 'second question' },
    { role: 'assistant', text: 'string answer' },
  ])
  assert.deepEqual(plain(activityPreviewMessages(null)), [])
  assert.deepEqual(plain(activityPreviewMessages([null, {}, { type: 'event' }])), [])
})

test('the preview reader budgets twenty messages and returns text-only results', async () => {
  const calls = []
  const records = [
    { type: 'event', event: { type: 'user/message', data: { source: { kind: 'user' }, content: [{ type: 'text', text: 'hello' }] } } },
  ]
  const signal = new AbortController().signal
  const remote = {
    session: {
      events(request, requestSignal) {
        calls.push({ request, requestSignal })
        return Promise.resolve({ ok: true, value: { records } })
      },
    },
  }
  assert.deepEqual(plain(await loadActivityPreview(remote, 'session-1', signal)), [{ role: 'user', text: 'hello' }])
  assert.deepEqual(plain(calls[0].request), {
    address: { kind: 'session', sessionId: 'session-1' },
    maxMessages: 20,
  })
  assert.equal(calls[0].requestSignal, signal)

  await assert.rejects(loadActivityPreview({
    session: { events: () => Promise.resolve({ ok: false, error: { code: 'gateway/internal', message: 'no' } }) },
  }, 'session-1', signal))
  await assert.rejects(loadActivityPreview({
    session: { events: () => { throw new Error('sync failure') } },
  }, 'session-1', signal))
})

test('the activity bridge publishes availability changes only when sources change', () => {
  const bridge = createActivityBridge()
  let notifications = 0
  const unsubscribe = bridge.subscribe(() => { notifications += 1 })
  assert.equal(bridge.getSnapshot(), null)
  const sources = { key: 'sources' }
  bridge.set(sources)
  assert.equal(bridge.getSnapshot(), sources)
  assert.equal(notifications, 1)
  bridge.set(sources)
  assert.equal(notifications, 1)
  unsubscribe()
  bridge.set(null)
  assert.equal(notifications, 1)
})

test('all activity copy exists in both baseline dictionaries', () => {
  const keys = [
    'activityTitle', 'activityClose', 'activityAria', 'activityWaiting', 'activityWorking', 'activityUnread',
    'activityMarkAll', 'activityMarkAllBusy', 'activityMarkAllDone', 'activityMarkAllPartial', 'activityMarkAllFailed',
    'activityLoading', 'activityEmpty', 'activityOpen', 'activityStatusWorking', 'activityStatusApproval',
    'activityStatusPlanReview', 'activityStatusQuestion', 'activityStatusWaiting', 'activityStatusEnded',
    'activityStatusFailed', 'activityPreviewTitle', 'activityPreviewLoading', 'activityPreviewError',
    'activityPreviewEmpty', 'activityPreviewUser', 'activityPreviewAssistant', 'activityToastEnded',
    'activityToastEndedMany', 'activityToastFailed', 'activityToastFailedMany', 'activityToastListSeparator',
    'activityOpenFailed',
  ]
  const strStart = source.indexOf('    const STR = {')
  const enStart = source.indexOf('      en: {', strStart)
  const cssStart = source.indexOf('    const CSS = String.raw', enStart)
  assert.ok(strStart >= 0 && enStart > strStart && cssStart > enStart, 'client.js must keep the STR dictionaries before the CSS')
  const zhBlock = source.slice(strStart, enStart)
  const enBlock = source.slice(enStart, cssStart)
  for (const key of keys) {
    assert.ok(zhBlock.includes(`        ${key}:`), `Chinese dictionary is missing ${key}`)
    assert.ok(enBlock.includes(`        ${key}:`), `English dictionary is missing ${key}`)
  }
})

test('the reader wires the activity button and optional session sources', () => {
  assert.ok(source.includes("require('react-dom')"))
  assert.ok(source.includes('useSyncExternalStore'))
  assert.ok(source.includes('activityBridge'))
  assert.ok(source.includes('activityButton'))
  assert.ok(source.includes("name: 'bell'"))
  assert.ok(source.includes('markAllRead'))
  assert.ok(source.includes("className: 'dsr-act-mark-all'"))
  assert.ok(source.includes("typeof statusTable.mark === 'function'"))
  assert.ok(source.includes("'aria-busy': markingRead"))
  assert.ok(source.includes('ACTIVITY_PREVIEW_ID'))
  assert.ok(source.includes("'aria-describedby'"))
  assert.ok(source.includes("tabIndex: 0"))
  assert.ok(source.includes('ACTIVITY_NOTICE_DURATION = 5000'))
  assert.ok(source.includes("className: 'dsr-act-notice'"))
  assert.ok(source.includes('setCompletionNotices'))
  assert.ok(source.includes('clearCompletionNotices'))
  assert.ok(source.includes('closeCompletionNotices'))
  assert.ok(source.includes('noticeTimersRef'))
  assert.ok(source.includes('createActivityChime'))
  assert.ok(source.includes('playChime.warm'))
  assert.ok(source.includes('playChime.dispose'))
  assert.ok(source.includes("className: 'dsr-act-notice is-inline'"))
  assert.ok(source.includes('completionNotices.length === 0 || open'))
  assert.ok(source.includes('const badgeCount = unreadCount'))
  assert.ok(!source.includes('for (const message of activityCompletionToasts(t, completed)) onToast'))
  assert.ok(source.includes('conversation activity sources'))
  assert.ok(source.includes("ctx.inject(["))
  assert.ok(source.includes("    'sessions',\n"))
  assert.ok(source.includes("    'uiSession',\n"))
  assert.ok(source.includes("    'remote:session',\n"))
  assert.ok(source.includes("    'uiSession:sessionStatus',\n"))
  assert.ok(!source.includes("'remote.session'"))
  assert.ok(!source.includes("'uiSession.sessionStatus'"))
})
