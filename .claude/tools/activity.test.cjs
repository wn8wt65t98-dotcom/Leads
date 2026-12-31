/* node .claude/tools/activity.test.cjs */
const A = require("assert"), { doc, bash, KIND } = require("./activity.cjs"), path = require("path"), R = path.resolve(__dirname, "..", "..");
let n = 0; const t = (k, f) => { try { f(); n++; } catch (e) { console.log("СБОЙ", k, e.message); process.exitCode = 1; } };
const use = (id, name, input, s) => JSON.stringify({ agentId: "a1", timestamp: `2026-12-31T06:00:0${s}.000Z`, message: { content: [{ type: "tool_use", id, name, input }] } });
const res = (id, s, err) => JSON.stringify({ timestamp: `2026-12-31T06:00:0${s}.000Z`, message: { content: [{ type: "tool_result", tool_use_id: id, is_error: err, content: "секрет +7 701 000 00 00" }] } });
const log = [use("1", "Read", { file_path: R + "/index.html" }, 0), res("1", 1), use("2", "Bash", { command: "curl -H 'Authorization: abc' x" }, 2), res("2", 3, true), use("2", "Bash", { command: "повтор" }, 3), use("3", "Edit", { file_path: R + "/.env", new_string: "KEY=1" }, 4), '{"не дописано'].join("\n");
t("события по порядку, ошибка и длительность", () => { const d = doc(log, { agent: "qa-engineer", project: "p" }).data; A.deepEqual(d.items.map(x => x.t), ["read", "run", "edit"]); A.equal(d.items[0].f, "index.html"); A.equal(d.items[0].ms, 1000); A.equal(d.items[1].err, 1); A.equal(d.n.err, 1); });
t("секреты не попадают", () => A(!/Authorization|секрет|KEY|\.env|701/.test(JSON.stringify(doc(log)))));
t("повторная выгрузка пишет в тот же документ", () => A.equal(doc(log, { agent: "x" }).id, doc(log + "\n" + use("9", "Grep", {}, 5), { agent: "x" }).id));
t("только новые", () => A.equal(doc(log, { since: Date.parse("2026-12-31T06:00:04Z") }).data.items.length, 1));
t("имена чужих и скрытых файлов не показаны", () => { const f = x => doc(use("1", "Read", { file_path: x }, 0)).data.items[0].f; A.equal(f(R + "/.claude/site-check-out/hq/find.json"), undefined); A.equal(f("/tmp/+77010000000.txt"), undefined); A.equal(f(R + "/token.txt"), undefined); A.equal(f(R + "/CLAUDE.md"), "CLAUDE.md"); });
t("пусто", () => A.equal(doc(""), null));
t("вид команды", () => { for (const [c, k] of [["node .claude/shtab/test.cjs", "test"], ["cd /x && git log", "git"], ["grep -n a b", "find"], ["cat a", "read"], ["node .claude/tools/site-check.cjs first a", "look"], ["python3 x.py", "run"]]) A.equal(bash(c), k, c); });
t("у каждого вида есть слово", () => { for (const k of ["read", "edit", "find", "test", "look", "run", "git", "web", "skill", "say", "other"]) A(KIND[k]); });
console.log("Действия агентов: пройдено " + n);
