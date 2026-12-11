// Build-time only. Runtime uses the precompiled Win32 executable directly.
const fs = require('node:fs')
const path = require('node:path')
const { spawnSync } = require('node:child_process')

if (process.platform === 'win32') {
  const root = path.resolve(__dirname, '..')
  const source = path.join(root, 'native/process-supervisor')
  const build = path.join(source, 'build')
  const tests = process.argv.includes('--tests')
  const inputs = [
    __filename,
    ...['CMakeLists.txt', 'main.cpp', 'windowsCommandLine.h'].map(file => path.join(source, file)),
    ...(tests ? [path.join(root, 'tests/fixtures/processTreeWrapper.cpp')] : []),
  ]
  const targets = ['cortex-process-supervisor', ...(tests ? ['process-tree-fixture'] : [])]
  const newestInput = Math.max(...inputs.map(file => fs.statSync(file).mtimeMs))
  const ready = targets.every(name => {
    const binary = path.join(build, 'Release', name + '.exe')
    return fs.existsSync(binary) && fs.statSync(binary).mtimeMs >= newestInput
  })
  if (ready) {
    console.log('Native process supervisor is up to date')
  } else {
    const run = args => {
      const result = spawnSync('cmake', args, { stdio: 'inherit', windowsHide: true })
      if (result.error)
        throw new Error(
          'Native build requires CMake, MSVC C++ Build Tools and the Windows 10 SDK',
          { cause: result.error },
        )
      if (result.status !== 0)
        throw new Error(`Native process supervisor build failed (${result.status})`)
    }
    run(['-S', source, '-B', build, '-A', 'x64', `-DCORTEX_BUILD_TESTS=${tests ? 'ON' : 'OFF'}`])
    run(['--build', build, '--config', 'Release', '--target', ...targets])
  }
}
