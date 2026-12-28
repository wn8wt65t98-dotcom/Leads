#!/usr/bin/env node
// PreToolUse-страж для Bash у агентов без права записи.
// Подключается в frontmatter агента. Работает по белому списку: всё незнакомое запрещено.
// Аргумент --tests дополнительно разрешает npm test и npm run test|lint|typecheck|check.
// Аргумент --by-agent нужен для подключения из settings.json: проверяются только агенты из READONLY_AGENTS.
const fs = require('fs');
const path = require('path');

let allowTests = process.argv.includes('--tests');
const byAgent = process.argv.includes('--by-agent');
const READONLY_AGENTS = new Set(['ui-ux-auditor', 'creative-director', 'qa-engineer', 'performance-seo-specialist', 'independent-reviewer']);
const ROOT = path.resolve(__dirname, '..', '..');
const SITE_CHECK = path.join(ROOT, '.claude', 'tools', 'site-check.cjs');

const CHECK = path.join(ROOT, '.claude', 'tools', 'check.js');

const READERS = new Set(['ls', 'cat', 'head', 'tail', 'wc', 'grep', 'du', 'stat', 'cut', 'tr', 'jq', 'diff', 'pwd', 'echo']);
const GIT_READ = new Set(['status', 'log', 'diff', 'show', 'ls-files', 'blame', 'rev-parse']);

class Denied extends Error {}
const deny = (why) => { throw new Denied(why); };

// Разбор с учётом кавычек. Возвращает команды { words, glob, before }, где before это разделитель слева.
function parse(src) {
  // Перевод строки опасен даже в кавычках: «#'» для bash начинает комментарий, и кавычка там не открывается.
  if (/[\n\r\0]/.test(src)) deny('команда должна быть в одну строку');
  const segments = [{ words: [], glob: false, before: '' }];
  const last = () => segments[segments.length - 1];
  let word = null;
  const push = () => { if (word !== null) { last().words.push(word); word = null; } };
  const next = (before) => { push(); if (!last().words.length) deny('пустая команда'); segments.push({ words: [], glob: false, before }); };

  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    const quiet = word === null && /^2>(\/dev\/null|&1)(?=[ \t]|$)/.exec(src.slice(i));
    if (quiet) i += quiet[0].length - 1;
    else if (c === "'") {
      const end = src.indexOf("'", i + 1);
      if (end < 0) deny('незакрытая кавычка');
      word = (word ?? '') + src.slice(i + 1, end);
      i = end;
    } else if (c === '"') {
      word = word ?? '';
      for (i++; i < src.length && src[i] !== '"'; i++) {
        if (src[i] === '$' || src[i] === '`') deny('подстановки запрещены');
        if (src[i] === '\\' && '"\\$`'.includes(src[i + 1])) i++;
        word += src[i];
      }
      if (i >= src.length) deny('незакрытая кавычка');
    } else if (c === ' ' || c === '\t') push();
    else if (c === '&' && src[i + 1] === '&') { next('&&'); i++; }
    else if (c === '|' && src[i + 1] !== '|' && src[i + 1] !== '&') next('|');
    else if ('<>;&|`$(){}\\#'.includes(c)) deny(`символ ${JSON.stringify(c)} вне кавычек запрещён`);
    else if (c === '~' && word === null) deny('путь с ~ запрещён, пиши полный');
    else { if ('*?['.includes(c)) last().glob = true; word = (word ?? '') + c; }
  }
  push();
  if (!last().words.length) deny('пустая команда');
  return segments;
}

function check({ words: [cmd, ...args], glob }, cwd) {
  if (READERS.has(cmd)) return;
  if (cmd === 'git') {
    if (args[0] === '-C') args.splice(0, 2);
    if (!GIT_READ.has(args[0])) deny(`git ${args[0] ?? ''} не входит в список чтения`);
    if (glob) deny('маски в аргументах git бери в кавычки');
    // --output пишет в файл, git принимает и сокращения; --ext-diff и --textconv запускают программы.
    if (args.some((a) => /^--(ou|ext|textc)/.test(a))) deny('этот параметр git пишет в файл или запускает программу');
    return;
  }
  if (cmd === 'node') {
    let target;
    try { target = fs.realpathSync(path.resolve(cwd, args[0] ?? '')); } catch { /* файла нет */ }
    if (target === fs.realpathSync(SITE_CHECK)) return;
    // check.js со --shots пишет в любую папку, поэтому проверяющим доступен только без него.
    if (target === fs.realpathSync(CHECK) && !args.some((a) => a.startsWith('--'))) return;
    deny('node разрешён только для .claude/tools/site-check.cjs и check.js без --shots');
  }
  if (cmd === 'npm' && allowTests) {
    if (args.length === 1 && args[0] === 'test') return;
    if (args.length === 2 && args[0] === 'run' && /^(test|lint|typecheck|check)(:[\w-]+)*$/.test(args[1])) return;
  }
  deny(`команда «${cmd}» не входит в список`);
}

function checkAll(command, cwd) {
  const segments = parse(command);
  // «cd папка && …» допустимо только в начале: дальше пути считаются от этой папки.
  if (segments[0].words[0] === 'cd' && segments[0].words.length === 2 && segments[1]?.before === '&&') {
    cwd = path.resolve(cwd, segments.shift().words[1]);
  }
  for (const segment of segments) check(segment, cwd);
}

try {
  const input = JSON.parse(fs.readFileSync(0, 'utf8'));
  if (input.tool_name !== 'Bash') process.exit(0);
  if (byAgent && !READONLY_AGENTS.has(input.agent_type)) process.exit(0);
  if (input.agent_type === 'qa-engineer') allowTests = true;
  checkAll(input.tool_input.command.trim(), input.cwd || ROOT);
} catch (e) {
  const why = e instanceof Denied ? e.message : `страж не смог разобрать вызов (${e.message})`;
  console.error(`Отклонено: ${why}. Этот агент работает только на чтение. Доступно: ${[...READERS].join(', ')}, git ${[...GIT_READ].join('|')}, node .claude/tools/site-check.cjs, node .claude/tools/check.js. Правки опиши в отчёте, их внесёт разработчик.`);
  process.exit(2);
}
