# TradingView alerts to Telegram

**English** · [简体中文](README.zh-CN.md)

Get your TradingView alerts as Telegram messages from your own bot: in a private chat, a group, a topic or a channel. No server, no Python. Paste one address and one line of JSON into the alert, or put one small file on Cloudflare's free plan.

<img src="images/alert.svg" width="860" alt="Left: an alert in TradingView with the Telegram address as Webhook URL and a JSON message. Right: the message in Telegram, BTCUSD, price 47856.48.">

**You need** a paid TradingView plan (Essential or higher, [the free plan has no webhooks](https://www.tradingview.com/pricing/)), [two-factor authentication](https://www.tradingview.com/support/solutions/43000572460-how-to-configure-2fa/) switched on in TradingView, and a Telegram bot, which is free.

## Which way?

| | 1. Straight to Telegram | 2. Through a small free script on Cloudflare |
|---|---|---|
| Setup | paste an address and JSON | one file, free Cloudflare and GitHub accounts |
| Your bot token is stored | in the TradingView alert | in your Cloudflare account |
| Alert text | has to be JSON | anything |
| Too many messages at once | Telegram refuses, the alert is lost | waits up to 25 seconds, then sends. If that isn't enough, TradingView tries again, up to 3 times |
| More than 4,096 characters | Telegram refuses it | split into several messages |
| Same text to the same chat within 20 seconds | arrives again | arrives once, so put `{{ticker}}` in the text |

Way 1 is enough for a few alerts of your own. Take way 2 if the indicator writes the alert text itself (“Any alert() function call”), if many alerts go to one group, or if you do not want the token in TradingView.

## Your bot and your chat ID

1. In Telegram, open [@BotFather](https://t.me/BotFather), send `/newbot` and answer the questions. You get a token that looks like `110201543:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw`.
2. Let the bot in. For yourself: open the bot and press Start. For a group: add the bot and send `/start` there. For a channel: make the bot an administrator who may post, then post something.
3. Open this address in your browser, with your token in place of `YOUR_TOKEN`. The word `bot` stays directly in front of it:

   ```text
   https://api.telegram.org/botYOUR_TOKEN/getUpdates
   ```

   In the text you see, the number after `"chat":{"id":` is your chat ID. If there are several, take the one next to the name of your group or channel. If you see only `"result":[]`, send `/start` again (in a channel, post something) and reload.

| Where | A chat ID looks like this |
|---|---|
| You | `123456789` |
| Group or private channel | `-1001234567890`, with the minus. A small group can have a shorter number, which changes when it becomes a supergroup |
| Public channel | `@yourchannel` |
| Topic in a group | the ID of the group, and the topic number. In the link of a message there, `t.me/c/1234567890/7/85`, it is the 7 |

## Way 1: straight to Telegram

**1. Test your token and chat ID.** Put both into this address and open it in your browser. A message arrives in Telegram:

```text
https://api.telegram.org/botYOUR_TOKEN/sendMessage?chat_id=YOUR_CHAT_ID&text=test
```

**2. Set the address.** In the alert, open **Notifications**, tick **Webhook URL** and paste this, with your own token:

```text
https://api.telegram.org/botYOUR_TOKEN/sendMessage
```

**3. Set the message.** Open **Message**, delete the text that is already there and paste one of these lines. Put in your own chat ID and keep the quotes.

You:

```json
{"chat_id": "123456789", "text": "{{ticker}}, price {{close}}\n{{timenow}}"}
```

Group:

```json
{"chat_id": "-1001234567890", "text": "{{ticker}}, price {{close}}\n{{timenow}}"}
```

Topic in a group (change the 7 too):

```json
{"chat_id": "-1001234567890", "message_thread_id": 7, "text": "{{ticker}}, price {{close}}\n{{timenow}}"}
```

Channel:

```json
{"chat_id": "@yourchannel", "text": "{{ticker}}, price {{close}}\n{{timenow}}"}
```

TradingView fills in the [placeholders](https://www.tradingview.com/support/solutions/43000531021-how-to-use-a-variable-value-in-alert/). `{{timenow}}` is in UTC. To try it out, set an alert very close to the current price.

TradingView remembers the **Webhook URL** box: your next alert opens with it already ticked. Untick it if that alert shouldn't go to Telegram.

**Three things break the JSON, and TradingView does not warn you:**

- a real line break inside the text. Write `\n` instead.
- a double quote inside the text. Write `\"` instead.
- a placeholder whose value has quotes or line breaks in it, such as `{{strategy.order.comment}}`. Leave it out, or take way 2 and write plain text.

TradingView then sends the alert as plain text, and Telegram cannot read it.

**Your token is now stored in TradingView.** TradingView [advises against](https://www.tradingview.com/support/solutions/43000722015-using-credentials-for-webhooks/) login data in webhook addresses, and a bot token is just that: whoever has it can write as your bot. Use a bot that does nothing else, and get a new token from @BotFather if it leaks. Or take way 2.

## Way 2: a Cloudflare Worker

[`worker.js`](worker.js) receives the alert and passes it on to Telegram. The free plan allows [100,000 requests a day](https://developers.cloudflare.com/workers/platform/limits/).

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/FibAlgo/tradingview-telegram-alerts)

1. Press the button, sign in to Cloudflare and connect your GitHub account. Cloudflare copies this repository there and asks for three values:
   - `BOT_TOKEN`: the token from @BotFather, without `bot` in front
   - `CHAT_ID`: your chat ID from above
   - `SECRET`: a password you make up now, 20 or more letters and digits. You need it in step 2
2. When it is finished, Cloudflare shows the address of your Worker, ending in `.workers.dev`. Add `/` and your `SECRET`, and open it in your browser: `https://….workers.dev/YOUR_SECRET`. A test message arrives in Telegram. If not, the page shows what Telegram answered.
3. Paste the same address as the **Webhook URL** of your alert. The message can now be any text. Put `{{ticker}}` in it: if two alerts send exactly the same text within 20 seconds, only the first arrives.

Keep that address to yourself. Whoever has it can write as your bot in every chat the bot is in, but does not see your token.

<details>
<summary>With the command line instead of the button</summary>

```text
git clone https://github.com/FibAlgo/tradingview-telegram-alerts
cd tradingview-telegram-alerts
npm install
npx wrangler login
npx wrangler deploy
npx wrangler secret put BOT_TOKEN
npx wrangler secret put CHAT_ID
npx wrangler secret put SECRET
```

</details>

| Alert message | In Telegram |
|---|---|
| Plain text | the same text |
| JSON with `text`, as in way 1 | the text. `chat_id`, `message_thread_id`, `parse_mode` and `disable_notification` work too, so one Worker can serve several chats |
| Any other JSON | one line per field, such as `symbol: XAUUSD` |
| Broken JSON | the whole line with its braces, in your `CHAT_ID` chat |

Two more settings are optional. Add them in Cloudflare as secrets, in the settings of your Worker under Variables and Secrets: `THREAD_ID`, the topic number, and `REPEAT_SECONDS`, the time in which the same text is sent only once (20, or 0 to turn it off). Two copies in the very same moment can still both arrive.

## No message?

Stuck? Ask in [our Telegram group](https://t.me/FibAlgoCommunity) or [open an issue](https://github.com/FibAlgo/tradingview-telegram-alerts/issues). Leave your bot token out.

TradingView shows the result of every webhook in the alert log:

| The log says | What to check |
|---|---|
| 400 Bad Request | Wrong chat ID, or the bot is not in the group. Way 1: also broken JSON, or a bare `<` with `parse_mode` HTML |
| 401 Unauthorized | Telegram does not know this token. Copy it again from @BotFather |
| 403 Forbidden | The bot was blocked, or removed from the chat |
| 404 Not Found | Way 1: `YOUR_TOKEN` was not replaced, or `bot` is missing in front of it. Way 2: the address does not end with your `SECRET`, or `BOT_TOKEN` is incomplete |
| 429 Too Many Requests | Way 1: Telegram allows about [one message per second in a chat and 20 per minute in a group](https://core.telegram.org/bots/faq#my-bot-is-hitting-limits-how-do-i-avoid-this). Way 2: the free requests of the day are used up |
| 503 | Way 2: Telegram did not answer, or asked for more than 25 seconds. TradingView tries up to three more times |
| Request took too long and timed out | No answer within three seconds. The message may still have arrived |
| Delivered, but nothing in Telegram | Way 2: the same text went there within the last 20 seconds, or Telegram kept asking for pauses. The logs of the Worker show it |

In way 2, open the address in your browser to read Telegram's own words.

If you send webhooks to a server of your own: TradingView [uses only ports 80 and 443, and no IPv6](https://www.tradingview.com/support/solutions/43000529348-how-to-configure-webhook-alerts/).

## What does TradingView do when the other side fails?

We let real alerts run against a test address on 24 December 2026:

| The address answered | TradingView |
|---|---|
| `200` | sent the alert once |
| `503` | sent it again three times, 5 to 6 seconds apart |
| `429` | did not send it again |
| `200`, but after 5 seconds | had delivered it, wrote “timed out” in the log, did not send it again |

TradingView [describes the repeats](https://www.tradingview.com/support/solutions/43000735201-webhook-resubmission/) for 5xx errors except 504. This is why way 1 loses an alert when Telegram answers 429. The Worker always answers within three seconds, and answers 503 only when another try can help.

## What we tested, and what we did not

On 24 December 2026, with BTCUSD price alerts from a Premium account:

| Step | Tested? |
|---|---|
| TradingView fills in the JSON and sends it | yes |
| Telegram accepts that same JSON, private chat and group | yes |
| TradingView reaches `api.telegram.org` | yes, with an invented token: 401 in the alert log |
| `worker.js` in Cloudflare's own runtime | yes, [20 tests](test/worker.test.mjs) on every change |
| TradingView → Worker → the request for Telegram | yes, plain text with line breaks, quotes and Chinese, the Worker running behind a tunnel |
| Ten copies of an alert on Cloudflare's network, a second apart | yes, one message |
| Way 1 from start to end with a real token | no, only the two halves above |
| Topic and channel | no, written from [Telegram's documentation](https://core.telegram.org/bots/api#sendmessage) |
| The deploy button, and TradingView → a Worker on a normal Cloudflare account | no. We used a temporary test account, where Cloudflare asks visitors for a browser check, so TradingView got 403 there |

Have you tried one of the last three? An issue with one line helps, whether it worked or not.

To run the tests: `npm install`, then `npm test`.

---

This passes messages on. It places no orders and is not investment advice. Not connected with TradingView, Telegram or Cloudflare. [MIT license](LICENSE).

More open code from FibAlgo: [will my Pine Script update reset my users' settings?](https://github.com/FibAlgo/pine-script-update-check) · [open-source TradingView indicators](https://github.com/FibAlgo/free-tradingview-indicators) · [position size calculator](https://github.com/FibAlgo/position-size-calculator)

[35 free TradingView indicators](https://fibalgo.com/library?utm_source=github&utm_medium=referral&utm_campaign=tradingview-telegram-alerts&utm_content=readme) (order blocks, fair value gaps, liquidity, Wyckoff) open with a [free FibAlgo account](https://fibalgo.com/signup?plan=basic&utm_source=github&utm_medium=referral&utm_campaign=tradingview-telegram-alerts&utm_content=readme-signup).
