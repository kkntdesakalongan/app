import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const desiredBranch = 'main'

const packages = [
  {
    name: '@southneuhof/spool',
    dir: 'packages/spool',
    remote: 'https://github.com/southneuhof/spool.git',
    remoteName: 'pkg-spool',
    branch: 'carta',
  },
  {
    name: '@southneuhof/loom',
    dir: 'packages/loom',
    remote: 'https://github.com/southneuhof/loom.git',
    remoteName: 'pkg-loom',
  },
  {
    name: '@southneuhof/sprindle',
    dir: 'packages/sprindle',
    remote: 'https://github.com/southneuhof/sprindle.git',
    remoteName: 'pkg-sprindle',
  },
  {
    name: '@southneuhof/utilities',
    dir: 'packages/utilities',
    remote: 'https://github.com/southneuhof/utilities.git',
    remoteName: 'pkg-utilities',
  },
]

const command = process.argv[2]

function runGit(args, options = {}) {
  const output = execFileSync('git', args, {
    cwd: repoRoot,
    encoding: 'utf8',
    stdio: options.capture === false ? 'inherit' : ['ignore', 'pipe', 'pipe'],
  })
  return typeof output === 'string' ? output.trim() : ''
}

function ensureCleanWorkingTree() {
  const status = runGit(['status', '--short'])
  if (status) {
    throw new Error('Working tree must be clean before syncing package branches.')
  }
}

function ensureRemote(pkg) {
  if (!runGit(['remote']).split('\n').includes(pkg.remoteName)) {
    runGit(['remote', 'add', pkg.remoteName, pkg.remote], { capture: false })
    return
  }

  if (runGit(['remote', 'get-url', pkg.remoteName]) !== pkg.remote) {
    runGit(['remote', 'set-url', pkg.remoteName, pkg.remote], { capture: false })
  }
}

function remoteRefs(...args) {
  try {
    return runGit(['ls-remote', '--exit-code', ...args])
  } catch (error) {
    if (error.status === 2) return ''
    throw error
  }
}

function selectSourceBranch(pkg) {
  const preferred = pkg.branch ?? desiredBranch
  if (remoteRefs('--heads', pkg.remote, `refs/heads/${preferred}`)) return preferred
  if (pkg.branch) return
  return remoteRefs('--symref', pkg.remote, 'HEAD').match(/^ref: refs\/heads\/([^\s]+)\s+HEAD$/m)?.[1]
}

function packageExists(pkg) {
  return fs.existsSync(path.join(repoRoot, pkg.dir, 'package.json'))
}

function bootstrap() {
  ensureCleanWorkingTree()

  for (const pkg of packages) {
    ensureRemote(pkg)

    if (packageExists(pkg)) {
      console.log(`ok ${pkg.dir} already present`)
      continue
    }

    const branch = selectSourceBranch(pkg)
    if (!branch) {
      console.log(`skip ${pkg.dir} because no source branch exists`)
      continue
    }

    console.log(`add ${pkg.dir} from ${pkg.remoteName}#${branch}`)
    runGit(
      ['subtree', 'add', `--prefix=${pkg.dir}`, pkg.remoteName, branch, '--squash'],
      { capture: false },
    )
  }
}

function pull() {
  ensureCleanWorkingTree()

  for (const pkg of packages) {
    ensureRemote(pkg)
    const branch = selectSourceBranch(pkg)
    if (!branch) {
      console.log(`skip ${pkg.dir} because no source branch exists`)
      continue
    }

    console.log(`pull ${pkg.dir} from ${pkg.remoteName}#${branch}`)
    runGit(
      ['subtree', 'pull', `--prefix=${pkg.dir}`, pkg.remoteName, branch, '--squash'],
      { capture: false },
    )
  }
}

function pushPackages() {
  ensureCleanWorkingTree()

  for (const pkg of packages) {
    ensureRemote(pkg)
    const branch = pkg.branch ?? desiredBranch
    console.log(`split ${pkg.dir}`)
    const splitSha = runGit(['subtree', 'split', `--prefix=${pkg.dir}`])
    console.log(`push ${pkg.dir} to ${pkg.remoteName}#${branch}`)
    runGit(['push', pkg.remoteName, `${splitSha}:refs/heads/${branch}`], { capture: false })
  }
}

function status() {
  for (const pkg of packages) {
    const branch = selectSourceBranch(pkg)
    const changed = runGit(['--no-optional-locks', 'status', '--short', '--', pkg.dir])
      .split('\n')
      .filter(Boolean)
      .length
    const lastCommit = runGit(['log', '-1', '--format=%h %s', '--', pkg.dir]) || 'untracked in history'
    console.log(
      [
        pkg.dir,
        `branch=${branch ?? 'missing'}`,
        `changes=${changed}`,
        `last=${lastCommit}`,
      ].join(' | '),
    )
  }
}

function pushAll() {
  pushPackages()
  const branch = runGit(['branch', '--show-current'])
  if (!branch) {
    throw new Error('Cannot push the mirror repo from a detached HEAD.')
  }

  console.log(`push repo branch ${branch}`)
  runGit(['push', 'origin', branch], { capture: false })
}

const actions = {
  bootstrap,
  pull,
  push: pushPackages,
  status,
  'push-all': pushAll,
}

if (!command || !actions[command]) {
  throw new Error(`Usage: node scripts/package-repos.mjs <${Object.keys(actions).join('|')}>`)
}

actions[command]()
