// Runs worker.js in workerd, Cloudflare's own runtime, against a stand-in for Telegram.
import assert from "node:assert/strict";
import { after, beforeEach, test } from "node:test";
import { Miniflare, Response } from "miniflare";

const TOKEN = "123456789:TEST";
let calls = [];
let answers = [];
const ok = { status: 200, body: { ok: true, result: {} } };
const fail = (status, description, parameters) => ({ status, body: { ok: false, error_code: status, description, parameters } });

async function telegram(request) {
  assert.equal(request.url, `https://api.telegram.org/bot${TOKEN}/sendMessage`);
  assert.equal(request.headers.get("content-type"), "application/json");
  calls.push({ ...(await request.json()), at: Date.now() });
  const next = answers.shift() ?? ok;
  if (next === "down") return new Response("<html>Bad gateway</html>", { status: 502 });
  return new Response(JSON.stringify(next.body), { status: next.status });
}

const running = [];
function start(bindings = {}) {
  const worker = new Miniflare({
    modules: true,
    scriptPath: "worker.js",
    compatibilityDate: "2026-06-01",
    bindings: { BOT_TOKEN: TOKEN, CHAT_ID: "111", SECRET: "s3cret", ...bindings },
    outboundService: telegram,
  });
  running.push(worker);
  return async (body, path = "/s3cret", method = "POST") => {
    await worker.ready;
    const began = Date.now();
    const response = await worker.dispatchFetch(`http://worker.test${path}`, method === "POST" ? { method, body } : { method });
    return { status: response.status, note: await response.text(), ms: Date.now() - began };
  };
}

beforeEach(() => { calls = []; answers = []; });
after(() => Promise.all(running.map((worker) => worker.dispose())));
const seconds = (n) => new Promise((done) => setTimeout(done, 1000 * n));
const texts = () => calls.map((call) => call.text);

test("plain text goes to CHAT_ID", async () => {
  const alert = start();
  const result = await alert("BTCUSD Greater than 1,000");
  assert.equal(result.status, 200);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].chat_id, "111");
  assert.equal(calls[0].text, "BTCUSD Greater than 1,000");
  assert.equal(calls[0].parse_mode, undefined);
});

test("a body that TradingView really sent, 24 December 2026", async () => {
  const alert = start();
  const body = '{"chat_id": "123456789", "text": "BTCUSD on BITSTAMP, 1 chart\\nPrice: 47856.48\\nTime: 2026-12-24T06:26:19Z (UTC)"}';
  assert.equal((await alert(body)).status, 200);
  assert.equal(calls[0].chat_id, "123456789");
  assert.equal(calls[0].text, "BTCUSD on BITSTAMP, 1 chart\nPrice: 47856.48\nTime: 2026-12-24T06:26:19Z (UTC)");
});

test("topic: from the settings, or from the message", async () => {
  const alert = start({ THREAD_ID: "7" });
  await alert("a");
  await alert('{"text":"b","message_thread_id":9}');
  await alert('{"text":"c","chat_id":"222"}');
  assert.deepEqual(calls.map((call) => call.message_thread_id), [7, 9, undefined]);
});

test("JSON without text becomes one line per field", async () => {
  const alert = start();
  await alert('{"symbol":"XAUUSD","stop":3588.5,"targets":[3610,3630]}');
  assert.equal(calls[0].text, "symbol: XAUUSD\nstop: 3588.5\ntargets: [3610,3630]");
});

test("broken JSON still arrives, as it is", async () => {
  const alert = start();
  await alert('{"text": "BTCUSD\n47812.71"}');
  assert.equal(calls[0].text, '{"text": "BTCUSD\n47812.71"}');
});

test("the same text twice is sent once, another text or chat is sent", async () => {
  const alert = start();
  assert.match((await alert("same")).note, /Sent/);
  const second = await alert("same");
  assert.equal(second.status, 200);
  assert.match(second.note, /Repeat/);
  await alert("other");
  await alert('{"text":"same","chat_id":"222"}');
  assert.deepEqual(texts(), ["same", "other", "same"]);
});

test("REPEAT_SECONDS: 0 turns it off, 1 forgets after a second", async () => {
  const off = start({ REPEAT_SECONDS: "0" });
  await off("x"); await off("x");
  assert.equal(calls.length, 2);
  const short = start({ REPEAT_SECONDS: "1" });
  await short("y"); await seconds(1.2); await short("y");
  assert.equal(calls.length, 4);
});

test("a long alert is cut at line ends and nothing is lost", async () => {
  const alert = start();
  const lines = Array.from({ length: 400 }, (_, i) => `Line ${i}: BTCUSD 47,856.48`);
  assert.equal((await alert(lines.join("\n"))).status, 200);
  assert.ok(calls.length >= 3);
  assert.ok(calls.every((call) => call.text.length <= 4096));
  assert.deepEqual(texts().join("\n").split("\n"), lines);
});

test("text without a break is cut at 4096, not through an emoji", async () => {
  const alert = start();
  const long = "a" + "\u{1F680}".repeat(3000);
  await alert(long);
  assert.equal(texts().join(""), long);
  assert.ok(texts().every((text) => text.length <= 4096 && text.isWellFormed()));
});

test("short pause: waits, sends, answers 200", async () => {
  const alert = start();
  answers = [fail(429, "Too Many Requests: retry after 1", { retry_after: 1 })];
  const result = await alert("pause");
  assert.equal(result.status, 200);
  assert.equal(calls.length, 2);
  assert.ok(calls[1].at - calls[0].at >= 1000);
});

test("longer pause: TradingView gets its answer within 3 seconds, the message follows", async () => {
  const alert = start();
  answers = [fail(429, "Too Many Requests: retry after 5", { retry_after: 5 })];
  const result = await alert("long pause");
  assert.equal(result.status, 202);
  assert.ok(result.ms < 3000, `answered after ${result.ms} ms`);
  assert.equal(calls.length, 1);
  await seconds(3.5);
  assert.equal(calls.length, 2);
});

test("pause longer than Cloudflare allows: 503, so TradingView sends again", async () => {
  const alert = start();
  answers = [fail(429, "Too Many Requests: retry after 40", { retry_after: 40 })];
  assert.equal((await alert("group is full")).status, 503);
  assert.equal((await alert("group is full")).status, 200);
  assert.equal(calls.length, 2);
});

test("Telegram down: 503, and the second try is not taken for a repeat", async () => {
  const alert = start();
  answers = ["down"];
  assert.equal((await alert("down")).status, 503);
  assert.match((await alert("down")).note, /Sent/);
});

test("second part fails: the next try sends only that part", async () => {
  const alert = start();
  const long = `${"a".repeat(4000)}\n${"b".repeat(4000)}`;
  answers = [ok, fail(500, "Internal Server Error")];
  assert.equal((await alert(long)).status, 503);
  assert.equal((await alert(long)).status, 200);
  assert.deepEqual(texts().map((text) => text[0]), ["a", "b", "b"]);
});

test("wrong chat, wrong token, removed bot: Telegram's own number and words, without the token", async () => {
  const alert = start();
  for (const [status, words] of [[400, "Bad Request: chat not found"], [401, "Unauthorized"], [403, "Forbidden: bot was kicked from the group chat"]]) {
    answers = [fail(status, words)];
    const result = await alert("x");
    assert.equal(result.status, status);
    assert.ok(result.note.includes(words));
    assert.ok(!result.note.includes(TOKEN));
  }
  assert.equal(calls.length, 3);
});

test("HTML that Telegram cannot read is sent as plain text", async () => {
  const alert = start();
  answers = [fail(400, "Bad Request: can't parse entities: Unsupported start tag")];
  assert.equal((await alert('{"text":"EMA 9 < EMA 21","parse_mode":"HTML"}')).status, 200);
  assert.deepEqual(calls.map((call) => call.parse_mode), ["HTML", undefined]);
});

test("a group that became a supergroup: follows the new ID", async () => {
  const alert = start();
  answers = [fail(400, "Bad Request: group chat was upgraded", { migrate_to_chat_id: -100999 })];
  assert.equal((await alert("x")).status, 200);
  assert.equal(calls[1].chat_id, -100999);
});

test("wrong address or missing settings: nothing is sent", async () => {
  const alert = start();
  assert.equal((await alert("x", "/")).status, 404);
  assert.equal((await alert("x", "/guess")).status, 404);
  assert.equal((await start({ BOT_TOKEN: "" })("x")).status, 400);
  assert.equal((await start({ SECRET: "" })("x", "/")).status, 400);
  assert.equal((await alert("  ")).status, 400);
  assert.equal(calls.length, 0);
});

test("settings pasted with a space or a line end still work", async () => {
  const alert = start({ BOT_TOKEN: `${TOKEN}\n`, CHAT_ID: " 111 ", SECRET: "s3cret " });
  assert.equal((await alert("x")).status, 200);
  assert.equal(calls[0].chat_id, "111");
});

test("opening the address in a browser sends a test message", async () => {
  const alert = start();
  assert.equal((await alert(undefined, "/s3cret", "GET")).status, 200);
  assert.match(calls[0].text, /^Test from your Worker/);
});
