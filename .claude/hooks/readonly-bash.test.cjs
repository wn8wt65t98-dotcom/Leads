#!/usr/bin/env node
// Тест стража: node .claude/hooks/readonly-bash.test.cjs. Команды не выполняются, проверяется только решение.
const { spawnSync } = require('child_process');
const path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');

const code = (command, args = [], agent_type) => spawnSync(process.execPath, [path.join(__dirname, 'readonly-bash.cjs'), ...args], { input: JSON.stringify({ tool_name: 'Bash', cwd: ROOT, agent_type, tool_input: { command } }) }).status;

const allowed = [
  'ls -la work', 'ls work/*.html', 'git diff HEAD~1 -- work', 'git status && git log --oneline', `git -C ${ROOT} status --short`,
  "grep -n 'a|b;{$x}#' work/README.md | head -5", 'cat work/none 2>/dev/null | wc -l', 'cd work && ls',
  'node .claude/tools/site-check.cjs --help 2>&1', `node ${ROOT}/.claude/tools/site-check.cjs --help`, `cd ${ROOT} && node .claude/tools/site-check.cjs --help`,
  'node .claude/tools/check.js', 'node .claude/tools/check.js okto work | tail -3', 'node .claude/tools/site-check.cjs shot work/ --ref HEAD --block glb',
  `node .claude/tools/site-check.cjs run work/ --steps '[["click","#go"]]'`,
];
const denied = [
  '', "'", 'rm a', '/bin/rm a', 'env rm a', 'X=1 ls', 'touch a', 'tee a', 'ls | tee a', 'ls || rm a', 'ls & rm a', 'cat a; rm a', 'ls\nrm a', 'ls \\\nrm',
  'echo x > a', 'echo x >> a', 'echo x 2>a', 'ls 2>/dev/null>a', 'ls 2>&1>a', 'cat <(rm a)', 'ls $(rm a)', 'ls `rm a`', 'echo "$(rm a)"',
  "echo #'\ntouch a\n#'", "echo #' x", 'git diff {--output=a,HEAD}', 'git diff --{output=a,stat}', 'git diff --outpu?=a',
  'git push', 'git checkout .', 'git -c a=b status', 'git -C . push', 'git -C', 'git diff --output=a', 'git diff --outp a', "git diff '--output=a'", 'git log --ext-diff',
  'node .claude/tools/check.js okto --shots /tmp/a', 'node -e 1', 'node x.js', 'cd /tmp && node .claude/tools/site-check.cjs', 'ls && cd /tmp', 'cd /tmp | ls', 'cd /tmp && rm a', 'node ~/../.claude/tools/site-check.cjs',
  'sed -i s/a/b/ a', 'find . -delete', 'sort -o a a', 'python3 -c 1', 'curl -X POST http://x', 'npm install x', 'npm test',
];
const bad = [
  ...allowed.filter((c) => code(c) !== 0).map((c) => `зря запрещено: ${c}`),
  ...denied.filter((c) => code(c) !== 2).map((c) => `пропущено: ${JSON.stringify(c)}`),
];
const expect = (name, got, want) => { if (got !== want) bad.push(`${name}: ${got}, ожидалось ${want}`); };
expect('--tests, npm test', code('npm test', ['--tests']), 0);
expect('--tests, npm run test:e2e', code('npm run test:e2e', ['--tests']), 0);
expect('--tests, npm run deploy', code('npm run deploy', ['--tests']), 2);
expect('--by-agent, основная сессия', code('touch a', ['--by-agent']), 0);
expect('--by-agent, разработчик', code('touch a', ['--by-agent'], 'frontend-developer'), 0);
expect('--by-agent, рецензент', code('touch a', ['--by-agent'], 'independent-reviewer'), 2);
expect('--by-agent, QA и npm test', code('npm test', ['--by-agent'], 'qa-engineer'), 0);

if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
console.log(`Страж в порядке: разрешённых ${allowed.length}, запрещённых ${denied.length}, режимов 7`);
