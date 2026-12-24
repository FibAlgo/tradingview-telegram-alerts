// TradingView alerts to Telegram. One file, no packages.
//
// Settings of the Worker in Cloudflare:
//   BOT_TOKEN       the token of your bot, from @BotFather
//   CHAT_ID         where the alerts go: 123456789, -1001234567890 or @yourchannel
//   SECRET          a long random word (letters and digits), the last part of your webhook address
//   THREAD_ID       optional: the topic inside a group
//   REPEAT_SECONDS  optional: the same text to the same chat within this time is sent once. 20 if empty, 0 = off

const MESSAGE_LIMIT = 4096; // characters in one Telegram message
const ANSWER_AFTER = 2500; // ms, because TradingView hangs up after 3 seconds
const KEEP_TRYING = 25000; // ms, because Cloudflare stops the Worker 30 seconds after its answer

export default {
  async fetch(request, env, ctx) {
    const settings = {};
    for (const name of ["BOT_TOKEN", "CHAT_ID", "SECRET", "THREAD_ID", "REPEAT_SECONDS"]) {
      settings[name] = String(env[name] ?? "").trim();
    }
    if (!settings.BOT_TOKEN || !settings.CHAT_ID || !settings.SECRET) {
      return new Response("Add BOT_TOKEN, CHAT_ID and SECRET to the settings of the Worker.\n", { status: 400 });
    }
    const { origin, pathname } = new URL(request.url);
    if (pathname !== `/${settings.SECRET}`) {
      return new Response("Not found. The address has to end with your SECRET.\n", { status: 404 });
    }

    // Opening the address in a browser sends a test message.
    const message = request.method === "POST"
      ? readAlert(await request.text())
      : { text: `Test from your Worker, ${new Date().toISOString()}` };

    const job = deliver(message, settings, origin);
    ctx.waitUntil(job); // goes on after the answer
    const late = sleep(ANSWER_AFTER).then(() => ({ status: 202, note: "Telegram has not taken it yet, still trying" }));
    const { status, note } = await Promise.race([job, late]);
    return new Response(`${note}\n`, { status });
  },
};

// An alert is plain text, or JSON with "text", or any other JSON, which becomes one line per field.
function readAlert(body) {
  let data;
  try {
    data = JSON.parse(body);
  } catch {
    return { text: body };
  }
  if (data === null || typeof data !== "object") return { text: body };
  if (typeof data.text === "string") return data;
  const line = ([name, value]) => `${name}: ${typeof value === "object" ? JSON.stringify(value) : value}`;
  return { text: Object.entries(data).map(line).join("\n") };
}

async function deliver(message, settings, origin) {
  const payload = { chat_id: message.chat_id ?? settings.CHAT_ID };
  const thread = message.message_thread_id ?? (message.chat_id === undefined ? settings.THREAD_ID : "");
  if (thread) payload.message_thread_id = Number(thread);
  for (const name of ["parse_mode", "disable_notification", "link_preview_options"]) {
    if (message[name] !== undefined) payload[name] = message[name];
  }

  const parts = split(message.text);
  if (!parts.length) return { status: 400, note: "The alert has no text" };

  const deadline = Date.now() + KEEP_TRYING;
  const keepFor = Math.round(Number(settings.REPEAT_SECONDS || 20));
  let repeats = 0;
  for (const [index, text] of parts.entries()) {
    const mark = await markFor(origin, [payload.chat_id, thread, index, text]);
    if (keepFor > 0 && await caches.default.match(mark)) {
      repeats += 1;
      continue;
    }
    const problem = await send({ ...payload, text }, settings.BOT_TOKEN, deadline);
    if (problem) {
      console.error(problem.note);
      return problem;
    }
    if (keepFor > 0) {
      await caches.default.put(mark, new Response("sent", { headers: { "cache-control": `max-age=${keepFor}` } }));
    }
  }
  return { status: 200, note: repeats === parts.length ? "Repeat, not sent again" : "Sent" };
}

// Sent messages are remembered in Cloudflare's cache. A list in memory is not enough:
// Cloudflare runs several copies of a Worker, and each has its own memory.
async function markFor(origin, message) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(message)));
  const name = [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${origin}/sent/${name}`;
}

// Returns nothing when Telegram took the message, otherwise the answer for TradingView.
// After 503 TradingView sends the alert again (up to 3 times, 5 seconds apart), after 4xx it does not.
async function send(payload, token, deadline) {
  for (;;) {
    let response, answer;
    try {
      response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      answer = await response.json();
    } catch {
      return { status: 503, note: "Telegram did not answer" };
    }
    if (answer.ok) return;

    const pause = answer.parameters?.retry_after;
    if (pause !== undefined && Date.now() + 1000 * pause < deadline) {
      await sleep(1000 * pause);
      continue;
    }
    if (answer.parameters?.migrate_to_chat_id) { // the group became a supergroup and has a new ID
      payload.chat_id = answer.parameters.migrate_to_chat_id;
      continue;
    }
    if (payload.parse_mode && /can't parse entities/.test(answer.description)) { // better plain than lost
      delete payload.parse_mode;
      continue;
    }
    const again = response.status === 429 || response.status >= 500;
    return { status: again ? 503 : response.status, note: `Telegram: ${answer.description}` };
  }
}

// Cuts at a line end or a space where it can, and never through an emoji.
function split(text) {
  const parts = [];
  let rest = text.trim();
  while (rest.length > MESSAGE_LIMIT) {
    let cut = rest.lastIndexOf("\n", MESSAGE_LIMIT);
    if (cut < MESSAGE_LIMIT / 2) cut = rest.lastIndexOf(" ", MESSAGE_LIMIT);
    if (cut < MESSAGE_LIMIT / 2) cut = /[\uD800-\uDBFF]/.test(rest[MESSAGE_LIMIT - 1]) ? MESSAGE_LIMIT - 1 : MESSAGE_LIMIT;
    parts.push(rest.slice(0, cut).trimEnd());
    rest = rest.slice(cut).trimStart();
  }
  if (rest) parts.push(rest);
  return parts;
}

function sleep(ms) {
  return new Promise((done) => setTimeout(done, ms));
}
