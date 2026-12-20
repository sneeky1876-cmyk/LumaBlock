import {execFileSync} from 'node:child_process'

const run = (cmd, args) => {
  console.log('\n>', cmd, args.join(' '))
  execFileSync(cmd, args, {stdio: 'inherit'})
}

run('node', ['--test', 'tests/core.test.js', 'tests/filters.test.js', 'tests/imports.test.js', 'tests/strict.test.js'])
run('node', ['scripts/build.mjs'])
run('node', ['scripts/pack-store.mjs'])
run('node', ['tests/v30.mjs'])
run('node', ['tests/strict.mjs'])
run('node', ['tests/ui25.mjs'])
run('node', ['tests/preferences.mjs'])
run('node', ['tests/memory.mjs'])
console.log('\nRelease verification PASSED!')
