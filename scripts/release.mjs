#!/usr/bin/env node
/**
 * Study Reader release helper.
 *
 * Stages all working-tree changes except paths listed in
 * `.local/release-exclude.txt` (or --exclude), runs checks/tests, commits,
 * pushes the current main branch, and publishes the package version in
 * package.json to npm.
 *
 * npm's browser 2FA is handled here instead of requiring a TTY: the first
 * publish request supplies the browser approval URL and polling URL, this
 * script opens the browser, waits for the passkey/Windows Hello approval,
 * and retries the publish with the one-time credential in memory. The token
 * and one-time credential are never printed or written to disk.
 */
import { spawn, spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const manifest = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'))
const args = parseArgs(process.argv.slice(2))
const sleep = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds))

if (args.help) {
  console.log(helpText())
  process.exit(0)
}

function parseArgs(argv) {
  const parsed = {
    excludes: [],
    message: '',
    tag: 'latest',
    waitSeconds: 600,
    authTimeoutSeconds: 600,
  }
  const valueFlags = new Map([
    ['--message', 'message'],
    ['--tag', 'tag'],
    ['--wait', 'waitSeconds'],
    ['--auth-timeout', 'authTimeoutSeconds'],
  ])
  for (let index = 0; index < argv.length; index += 1) {
    const flag = argv[index]
    if (flag === '--help' || flag === '-h') parsed.help = true
    else if (flag === '--exclude') {
      if (!argv[index + 1]) throw new Error('--exclude requires a path or git pathspec')
      parsed.excludes.push(argv[++index])
    } else if (valueFlags.has(flag)) {
      if (!argv[index + 1]) throw new Error(`${flag} requires a value`)
      const key = valueFlags.get(flag)
      const value = argv[++index]
      parsed[key] = key === 'waitSeconds' || key === 'authTimeoutSeconds' ? Number(value) : value
      if ((key === 'waitSeconds' || key === 'authTimeoutSeconds') && (!Number.isFinite(parsed[key]) || parsed[key] <= 0)) {
        throw new Error(`${flag} must be a positive number of seconds`)
      }
    } else if (flag === '--skip-tests' || flag === '--skip-publish' || flag === '--skip-push'
      || flag === '--dry-run' || flag === '--verify-only') {
      parsed[flag.slice(2).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = true
    } else {
      throw new Error(`Unknown option: ${flag}\n\n${helpText()}`)
    }
  }
  return parsed
}

function helpText() {
  return [
    `Usage: npm run release -- [options]   (study-reader@${manifest.version})`,
    '',
    'Default: stage changes, run checks/tests, commit if needed, push main, publish to npm and wait for registry.',
    '',
    'Options:',
    '  --message <text>         Commit message (default: release: study-reader <version>)',
    '  --exclude <pathspec>     Leave matching paths out of the commit (repeatable)',
    '  --skip-tests             Skip the full npm test suite',
    '  --skip-push              Do not push to origin',
    '  --skip-publish           Do not publish to npm',
    '  --dry-run                Run preflight checks and print the plan without changing git/npm',
    '  --verify-only            Only wait for the current version to appear on the npm dist-tag',
    '  --tag <dist-tag>         npm dist-tag to publish/verify (default: latest)',
    '  --wait <seconds>         Registry propagation timeout (default: 600)',
    '  --auth-timeout <seconds> Browser 2FA timeout (default: 600)',
    '  -h, --help               Show this help',
    '',
    'Local exclusions may also be placed one per line in .local/release-exclude.txt.',
  ].join('\n')
}

function locateNpmCli() {
  const candidates = [
    process.env.npm_execpath,
    path.join(path.dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js'),
    path.resolve(path.dirname(process.execPath), '..', 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js'),
  ].filter(Boolean)
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate
  }
  throw new Error('Cannot locate npm-cli.js. Run this script through `npm run release` with Node/npm installed.')
}

const npmCli = locateNpmCli()
const npmRequire = createRequire(npmCli)
const semver = npmRequire('semver')
const npmVersion = JSON.parse(readFileSync(path.join(path.dirname(npmCli), '..', 'package.json'), 'utf8')).version

function run(command, commandArgs, { cwd = root, env = process.env, capture = true } = {}) {
  const result = spawnSync(command, commandArgs, {
    cwd,
    env,
    encoding: 'utf8',
    stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit',
    windowsHide: true,
  })
  if (result.error) throw result.error
  if (result.status !== 0) {
    const detail = capture ? `${result.stdout ?? ''}${result.stderr ?? ''}`.trim() : ''
    throw new Error(`${path.basename(command)} ${commandArgs.join(' ')} failed (exit ${result.status})${detail ? `\n${detail}` : ''}`)
  }
  return result.stdout ?? ''
}

function runNpm(npmArgs, options = {}) {
  return run(process.execPath, [npmCli, ...npmArgs], options)
}

function git(gitArgs) {
  return run('git', gitArgs)
}

function gitStatus() {
  return git(['status', '--porcelain'])
}

function readLines(file) {
  if (!existsSync(file)) return []
  return readFileSync(file, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/)
    .map(line => line.trim()).filter(line => line !== '' && !line.startsWith('#'))
}

function readNpmrc(file) {
  const entries = new Map()
  if (!existsSync(file)) return entries
  for (const rawLine of readFileSync(file, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const line = rawLine.trim()
    if (line === '' || line.startsWith('#') || line.startsWith(';')) continue
    const separator = line.indexOf('=')
    if (separator <= 0) continue
    const key = line.slice(0, separator).trim()
    let value = line.slice(separator + 1).trim()
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1)
    }
    value = value.replace(/\$\{([A-Za-z_][A-Za-z0-9_]*)\}/g, (_, name) => process.env[name] ?? '')
    entries.set(key, value)
  }
  return entries
}

function npmTokenFor(registry) {
  const url = new URL(registry)
  const key = `//${url.host}${url.pathname.endsWith('/') ? url.pathname : `${url.pathname}/`}:_authToken`
  const userConfig = process.env.npm_config_userconfig || process.env.NPM_CONFIG_USERCONFIG || path.join(os.homedir(), '.npmrc')
  const merged = new Map([
    ...readNpmrc(userConfig),
    ...readNpmrc(path.join(root, '.npmrc')),
  ])
  const token = merged.get(key) || process.env.NODE_AUTH_TOKEN || process.env.NPM_TOKEN
  if (typeof token !== 'string' || token === '') {
    throw new Error(`No npm token for ${registry}. Run \`npm login --auth-type=web\` first (${key} was not found).`)
  }
  return token
}

function registryConfig() {
  const configured = manifest.publishConfig?.registry || 'https://registry.npmjs.org/'
  const url = new URL(configured)
  if (!url.pathname.endsWith('/')) url.pathname += '/'
  return {
    registry: url.href,
    access: manifest.publishConfig?.access || 'public',
    tag: args.tag,
  }
}

async function getPackument(registry, name) {
  const url = new URL(encodeURIComponent(name), registry)
  const response = await fetch(url, {
    cache: 'no-store',
    headers: { accept: 'application/json', 'cache-control': 'no-cache' },
  })
  if (response.status === 404) return { versions: {}, 'dist-tags': {} }
  if (!response.ok) throw new Error(`npm registry lookup failed (${response.status}) for ${url}`)
  return response.json()
}

async function waitForRegistry(config, version, timeoutSeconds) {
  const started = Date.now()
  const deadline = started + timeoutSeconds * 1000
  let last = { versions: {}, 'dist-tags': {} }
  while (Date.now() < deadline) {
    last = await getPackument(config.registry, manifest.name)
    const hasVersion = Object.prototype.hasOwnProperty.call(last.versions ?? {}, version)
    if (hasVersion && last['dist-tags']?.[config.tag] === version) {
      console.log(`npm verified: ${manifest.name}@${version} -> dist-tag ${config.tag}`)
      return true
    }
    const state = hasVersion ? 'version present, waiting for dist-tag' : 'version not visible yet'
    console.log(`Waiting for npm propagation (${state}, ${Math.round((Date.now() - started) / 1000)}s)...`)
    await sleep(Math.min(5000, Math.max(1000, deadline - Date.now())))
  }
  throw new Error(`Timed out after ${timeoutSeconds}s waiting for ${manifest.name}@${version} on dist-tag ${config.tag}. `
    + `The publish may still be processing; run \`npm run release -- --verify-only --wait ${timeoutSeconds}\` later.`)
}

function openBrowser(url) {
  try {
    let child
    if (process.platform === 'win32') {
      child = spawn('rundll32.exe', ['url.dll,FileProtocolHandler', url], { detached: true, stdio: 'ignore', windowsHide: true })
    } else if (process.platform === 'darwin') {
      child = spawn('open', [url], { detached: true, stdio: 'ignore' })
    } else {
      child = spawn('xdg-open', [url], { detached: true, stdio: 'ignore' })
    }
    child.on('error', () => {})
    child.unref()
    return true
  } catch {
    return false
  }
}

async function waitForOtp(doneUrl, timeoutSeconds) {
  const deadline = Date.now() + timeoutSeconds * 1000
  while (Date.now() < deadline) {
    let response
    try {
      response = await fetch(doneUrl, { cache: 'no-store' })
    } catch (error) {
      console.log(`npm approval poll network error, retrying: ${error instanceof Error ? error.message : String(error)}`)
      await sleep(2000)
      continue
    }
    if (response.status === 200) {
      const body = await response.json()
      if (typeof body.token === 'string' && body.token !== '') return body.token
      throw new Error('npm approval response did not contain a one-time credential')
    }
    if (response.status === 202) {
      const retryAfter = Number(response.headers.get('retry-after'))
      await sleep((Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : 1) * 1000)
      continue
    }
    throw new Error(`npm browser approval failed (HTTP ${response.status}). Rerun the release to get a new link.`)
  }
  throw new Error(`Timed out after ${timeoutSeconds}s waiting for npm browser approval. Rerun the release to retry.`)
}

async function packTarball() {
  const destination = await mkdtemp(path.join(os.tmpdir(), 'study-reader-release-'))
  try {
    let stdout
    try {
      stdout = runNpm(['pack', '--json', '--ignore-scripts', '--pack-destination', destination])
    } catch (error) {
      const combined = `${error.message}`
      stdout = combined.slice(combined.indexOf('[')).trim()
      if (!stdout.startsWith('[')) throw error
    }
    const info = JSON.parse(stdout)[0]
    if (!info?.filename) throw new Error('npm pack did not return a tarball filename')
    const tarball = await readFile(path.join(destination, info.filename))
    console.log(`Packed ${info.name}@${info.version}: ${info.entryCount} files, ${info.size} bytes`)
    return tarball
  } finally {
    await rm(destination, { recursive: true, force: true })
  }
}

async function publishToRegistry(config, version) {
  const packument = await getPackument(config.registry, manifest.name)
  const alreadyVisible = Object.prototype.hasOwnProperty.call(packument.versions ?? {}, version)
  if (alreadyVisible) {
    if (packument['dist-tags']?.[config.tag] === version) {
      console.log(`npm already has ${manifest.name}@${version} on ${config.tag}; skipping publish`)
      return
    }
    console.log(`npm already has ${manifest.name}@${version}; waiting for dist-tag ${config.tag}`)
    await waitForRegistry(config, version, args.waitSeconds)
    return
  }
  const latest = packument['dist-tags']?.latest
  if (config.tag === 'latest' && typeof latest === 'string' && semver.valid(latest) && semver.valid(version)
    && semver.gte(latest, version)) {
    throw new Error(`Refusing to publish ${manifest.name}@${version} as latest because ${latest} is already latest. `
      + 'Bump package.json version first, or pass --tag for a non-latest release.')
  }

  const tarball = await packTarball()
  const token = npmTokenFor(config.registry)
  const authKey = (() => {
    const url = new URL(config.registry)
    return `//${url.host}${url.pathname.endsWith('/') ? url.pathname : `${url.pathname}/`}:_authToken`
  })()
  const libpublish = npmRequire('libnpmpublish').publish
  const opts = {
    registry: config.registry,
    access: config.access,
    defaultTag: config.tag,
    npmVersion,
    npmSession: randomUUID(),
    npmCommand: 'publish',
    authType: 'web',
    [authKey]: token,
  }
  const authFile = path.join(root, '.local', 'release-auth-url.txt')
  let publishError
  try {
    try {
      await libpublish(manifest, tarball, opts)
    } catch (error) {
      if (error?.code !== 'EOTP' || !error.body?.authUrl || !error.body?.doneUrl) throw error
      const authUrl = new URL(error.body.authUrl)
      const doneUrl = new URL(error.body.doneUrl)
      if (!authUrl.hostname.endsWith('npmjs.com') || !doneUrl.hostname.endsWith('npmjs.org')) {
        throw new Error('npm returned an unexpected browser-approval host; refusing to open it')
      }
      mkdirSync(path.dirname(authFile), { recursive: true })
      writeFileSync(authFile, `${authUrl.href}\n`, { encoding: 'utf8', mode: 0o600 })
      console.log('npm requires browser confirmation. Opening the approval page...')
      console.log(`Complete the security key / Windows Hello prompt. Link also saved to ${path.relative(root, authFile)}`)
      if (!openBrowser(authUrl.href)) console.log(`Could not open a browser automatically; open ${authUrl.href}`)
      const otp = await waitForOtp(doneUrl.href, args.authTimeoutSeconds)
      rmSync(authFile, { force: true })
      console.log('Browser approval received; retrying npm publish...')
      try {
        await libpublish(manifest, tarball, { ...opts, otp })
      } catch (retryError) {
        publishError = retryError
      }
    }
  } catch (error) {
    publishError = error
  } finally {
    rmSync(authFile, { force: true })
  }

  if (publishError) {
    const message = String(publishError.message || publishError)
    const code = String(publishError.code || '')
    if (/previously staged|already published|Cannot publish over|E409|409/i.test(`${code} ${message}`)) {
      const now = await getPackument(config.registry, manifest.name)
      if (Object.prototype.hasOwnProperty.call(now.versions ?? {}, version)) {
        console.log('npm reports this version is already staged/published; checking registry propagation...')
      } else {
        throw publishError
      }
    } else if (code === 'EOTP' || /one-time pass|otp/i.test(message)) {
      throw new Error('npm rejected the one-time browser approval. Rerun the release to generate a fresh approval link.')
    } else {
      throw publishError
    }
  } else {
    console.log(`${manifest.name}@${version} accepted by npm; waiting for registry propagation...`)
  }
  await waitForRegistry(config, version, args.waitSeconds)
}

function preflight() {
  if (!args.skipTests) {
    console.log('Running full test suite...')
    runNpm(['test'], { capture: false })
  } else {
    console.log('Skipping npm test (--skip-tests)')
  }
  console.log('Running manifest/runtime consistency check...')
  runNpm(['run', 'check'], { capture: false })
  const packed = JSON.parse(runNpm(['pack', '--dry-run', '--json']))
  if (!Array.isArray(packed) || packed.length !== 1) throw new Error('npm pack --dry-run did not return exactly one package')
  console.log(`Package dry-run: ${manifest.name}@${manifest.version}, ${packed[0].entryCount} files, ${packed[0].size} bytes`)
}

function releaseExcludes() {
  return [...readLines(path.join(root, '.local', 'release-exclude.txt')), ...args.excludes]
}

async function main() {
  const config = registryConfig()
  if (args.verifyOnly) {
    await waitForRegistry(config, manifest.version, args.waitSeconds)
    return
  }

  preflight()
  const branch = git(['branch', '--show-current']).trim()
  if (branch !== 'main') throw new Error(`Release must run from main (current branch: ${branch || 'detached HEAD'}).`)
  const excludes = releaseExcludes()
  const pending = gitStatus()
  const version = manifest.version
  const message = args.message || `release: ${manifest.name} ${version}`

  if (args.dryRun) {
    console.log('\nDRY RUN — no git or npm changes made')
    console.log(`Branch: ${branch}; version: ${version}; dist-tag: ${config.tag}`)
    console.log(`Commit message: ${message}`)
    console.log(`Excluded from staging: ${excludes.length ? excludes.join(', ') : '(none)'}`)
    console.log(pending.trim() ? `Pending changes:\n${pending.trimEnd()}` : 'Working tree clean; no commit needed.')
    if (!args.skipPublish) {
      npmTokenFor(config.registry)
      if (typeof npmRequire('libnpmpublish').publish !== 'function') throw new Error('The installed npm does not expose libnpmpublish')
      console.log('npm publish prerequisites: local authentication token found; libnpmpublish available')
    }
    console.log(`Plan: ${args.skipPush ? 'skip push' : `push origin ${branch}`}; ${args.skipPublish ? 'skip npm publish' : `publish to ${config.registry} and verify ${config.tag}`}`)
    return
  }

  console.log(`Preparing ${manifest.name}@${version} on ${branch}...`)
  const addArgs = ['add', '-A', '--', '.']
  for (const exclude of excludes) addArgs.push(`:(exclude)${exclude}`)
  git(addArgs)
  git(['diff', '--cached', '--check'])
  const staged = spawnSync('git', ['diff', '--cached', '--quiet'], { cwd: root })
  if (staged.status === 1) {
    console.log(`Committing staged changes: ${message}`)
    git(['commit', '-m', message])
  } else if (staged.status === 0) {
    console.log('No staged changes; skipping commit.')
  } else {
    throw new Error('Could not determine whether staged changes exist.')
  }

  if (!args.skipPush) {
    git(['fetch', 'origin', branch])
    const remoteRef = `refs/remotes/origin/${branch}`
    const hasRemote = spawnSync('git', ['show-ref', '--verify', '--quiet', remoteRef], { cwd: root }).status === 0
    if (hasRemote) {
      const ancestor = spawnSync('git', ['merge-base', '--is-ancestor', remoteRef, 'HEAD'], { cwd: root }).status
      if (ancestor !== 0) throw new Error(`origin/${branch} has commits not in local HEAD; refusing a non-fast-forward push.`)
    }
    console.log(`Pushing HEAD to origin/${branch}...`)
    git(['push', 'origin', `HEAD:${branch}`])
    const head = git(['rev-parse', 'HEAD']).trim()
    const remoteHead = git(['rev-parse', `origin/${branch}`]).trim()
    if (head !== remoteHead) throw new Error(`Push verification failed: HEAD ${head} != origin/${branch} ${remoteHead}`)
    console.log(`Pushed ${head.slice(0, 12)} to origin/${branch}`)
  } else {
    console.log('Skipping git push (--skip-push)')
  }

  if (!args.skipPublish) {
    await publishToRegistry(config, version)
  } else {
    console.log('Skipping npm publish (--skip-publish)')
  }
  console.log('Release finished.')
}

await main()
