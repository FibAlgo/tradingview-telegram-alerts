# TradingView 警报推送到 Telegram

[English](README.md) · **简体中文**

让 TradingView 的警报通过你自己的机器人发到 Telegram：私聊、群组、话题或频道都可以。不需要服务器，也不需要 Python。可以把一个地址和一行 JSON 粘贴到警报里，也可以用 Cloudflare 的免费套餐部署一个小文件。

<img src="images/alert.svg" width="860" alt="左边是 TradingView 的警报：Webhook URL 填 Telegram 的地址，消息是 JSON。右边是 Telegram 收到的消息：BTCUSD, price 47856.48。">

**你需要准备：** 付费的 TradingView 套餐（Essential 或更高，[免费套餐没有 Webhook](https://www.tradingview.com/pricing/)），并已在 TradingView 开启[双重验证](https://www.tradingview.com/support/solutions/43000572460-how-to-configure-2fa/)；一个免费的 Telegram 机器人。

## 选哪种方式？

| | 方式一：直接发到 Telegram | 方式二：经过 Cloudflare 上的一个免费小脚本 |
|---|---|---|
| 设置 | 粘贴一个地址和 JSON | 一个文件，免费的 Cloudflare 和 GitHub 账户 |
| 机器人令牌保存在 | TradingView 的警报里 | 你的 Cloudflare 账户里 |
| 警报内容 | 必须是 JSON | 任意文字 |
| 短时间内消息太多，被 Telegram 限流 | 这条警报会丢失 | 最多等 25 秒再发送。如果还不够，TradingView 会再试，最多三次 |
| 超过 4096 个字符 | Telegram 拒收 | 拆成几条消息 |
| 20 秒内内容相同的警报 | 会再收到一次 | 只收到一次，所以请在文字里写上 `{{ticker}}` |

自己用、警报不多，方式一就够了。如果警报文字由指标自己生成（“Any alert() function call”，即任何 alert() 函数调用）、很多警报发到同一个群，或者你不想把令牌放在 TradingView，请用方式二。

## 机器人和聊天 ID

1. 在 Telegram 打开 [@BotFather](https://t.me/BotFather)，发送 `/newbot` 并按提示回答。你会得到一个令牌（token），形如 `110201543:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw`。
2. 让机器人能发消息。私聊：打开机器人，点 Start。群组：把机器人加进群，并在群里发送 `/start`。频道：把机器人设为有发消息权限的管理员，然后在频道里发一条消息。
3. 在浏览器打开下面的地址，把 `YOUR_TOKEN` 换成你的令牌。前面紧挨着的 `bot` 要保留：

   ```text
   https://api.telegram.org/botYOUR_TOKEN/getUpdates
   ```

   在显示的文字里，`"chat":{"id":` 后面的数字就是聊天 ID。如果有好几个，请选你的群组或频道名称旁边的那个。如果只看到 `"result":[]`，请再发一次 `/start`（频道里则再发一条消息），然后刷新。

| 发到哪里 | 聊天 ID 的样子 |
|---|---|
| 自己 | `123456789` |
| 群组或私有频道 | `-1001234567890`，要带负号。小群的数字可能更短，升级为超级群组后会改变 |
| 公开频道 | `@yourchannel` |
| 群组里的话题 | 群组的 ID，再加上话题编号。话题里某条消息的链接是 `t.me/c/1234567890/7/85`，其中的 7 就是话题编号 |

## 方式一：直接发到 Telegram

**1. 先测试令牌和聊天 ID。** 把两者填进下面的地址，在浏览器打开，Telegram 就会收到一条消息：

```text
https://api.telegram.org/botYOUR_TOKEN/sendMessage?chat_id=YOUR_CHAT_ID&text=test
```

**2. 填地址。** 在警报窗口打开 **Notifications**（通知），勾选 **Webhook URL**，粘贴下面的地址，并换成你自己的令牌：

```text
https://api.telegram.org/botYOUR_TOKEN/sendMessage
```

**3. 填消息。** 打开 **Message**（消息），删掉原有的文字，粘贴下面其中一行。换成你自己的聊天 ID，引号要保留。

自己：

```json
{"chat_id": "123456789", "text": "{{ticker}} 价格 {{close}}\n{{timenow}}"}
```

群组：

```json
{"chat_id": "-1001234567890", "text": "{{ticker}} 价格 {{close}}\n{{timenow}}"}
```

群组里的话题（7 也要改）：

```json
{"chat_id": "-1001234567890", "message_thread_id": 7, "text": "{{ticker}} 价格 {{close}}\n{{timenow}}"}
```

频道：

```json
{"chat_id": "@yourchannel", "text": "{{ticker}} 价格 {{close}}\n{{timenow}}"}
```

TradingView 会自动填入[占位符](https://www.tradingview.com/support/solutions/43000531021-how-to-use-a-variable-value-in-alert/)的值。`{{timenow}}` 是 UTC 时间。想马上试一下，可以把警报设在离当前价格很近的地方。

TradingView 会记住 **Webhook URL** 这个选项：下次新建警报时，它已经勾选好了。如果那条警报不该发到 Telegram，请取消勾选。

**有三种情况会让 JSON 失效，而 TradingView 不会提醒你：**

- 文字里直接按了回车换行。请写成 `\n`。
- 文字里有英文双引号。请写成 `\"`。
- 占位符填入的内容带有引号或换行，例如 `{{strategy.order.comment}}`。请去掉它，或者用方式二，直接写纯文本。

这时 TradingView 会按纯文本发送，Telegram 读不懂。

**令牌现在保存在 TradingView 里。** TradingView [不建议](https://www.tradingview.com/support/solutions/43000722015-using-credentials-for-webhooks/)在 Webhook 地址里放登录信息，而机器人令牌正是这类信息：谁拿到它，谁就能以你的机器人的名义发消息。请专门用一个机器人来发警报，令牌泄露时到 @BotFather 换一个新的。或者用方式二。

## 方式二：Cloudflare Worker

[`worker.js`](worker.js) 接收警报，再转发到 Telegram。免费套餐[每天可处理 100,000 次请求](https://developers.cloudflare.com/workers/platform/limits/)。

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/FibAlgo/tradingview-telegram-alerts)

1. 点上面的按钮，登录 Cloudflare，并连接你的 GitHub 账户。Cloudflare 会把这个仓库复制过去，并要求填写三个值：
   - `BOT_TOKEN`：@BotFather 给你的令牌，前面不要加 `bot`
   - `CHAT_ID`：你在上面找到的聊天 ID
   - `SECRET`：现在自己编一个密码，至少 20 个字母和数字。第 2 步要用
2. 部署完成后，Cloudflare 会显示你的 Worker 地址，以 `.workers.dev` 结尾。在后面加上 `/` 和你的 `SECRET`，在浏览器打开：`https://….workers.dev/YOUR_SECRET`。Telegram 会收到一条测试消息。如果没收到，页面会显示 Telegram 返回的信息。
3. 把同一个地址填到警报的 **Webhook URL**。现在消息可以是任意文字。请在里面写上 `{{ticker}}`：如果两个警报在 20 秒内发出完全相同的文字，只有第一条会送达。

这个地址不要告诉别人。拿到它的人可以用你的机器人，在它所在的每个聊天里发消息，但看不到你的令牌。

<details>
<summary>不用按钮，用命令行</summary>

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

| 警报消息 | Telegram 收到 |
|---|---|
| 纯文本 | 同样的文字 |
| 带 `text` 的 JSON（同方式一） | `text` 里的文字。`chat_id`、`message_thread_id`、`parse_mode` 和 `disable_notification` 同样有效，所以一个 Worker 可以发到多个聊天 |
| 其他 JSON | 每个字段一行，例如 `symbol: XAUUSD` |
| 有错误的 JSON | 整行原样发到 `CHAT_ID` 的聊天，包括大括号 |

还有两个可选设置，请在 Cloudflare 里你的 Worker 的设置中，在 Variables and Secrets 下以 Secret 类型添加：`THREAD_ID` 是话题编号；`REPEAT_SECONDS` 是去重时间，在这段时间内相同的文字只发一次（默认 20 秒，填 0 关闭）。完全同一时刻到达的两条相同警报，仍可能都发出去。

## 没收到消息？

卡住了？可以在[我们的 Telegram 群](https://t.me/FibAlgoCommunity)里用中文提问，或者[提一个 issue](https://github.com/FibAlgo/tradingview-telegram-alerts/issues)。不要写出你的机器人令牌。

TradingView 的警报日志会显示每次 Webhook 的结果：

| 日志显示 | 检查什么 |
|---|---|
| 400 Bad Request | 聊天 ID 不对，或机器人不在群里。方式一还可能是 JSON 有错，或者 `parse_mode` 为 HTML 时文字里有单独的 `<` |
| 401 Unauthorized | Telegram 不认识这个令牌。请从 @BotFather 重新复制 |
| 403 Forbidden | 机器人被屏蔽，或者被移出了聊天 |
| 404 Not Found | 方式一：`YOUR_TOKEN` 没有替换，或者前面少了 `bot`。方式二：地址结尾不是你的 `SECRET`，或者 `BOT_TOKEN` 不完整 |
| 429 Too Many Requests | 方式一：Telegram 大约允许[每个聊天每秒 1 条、每个群每分钟 20 条](https://core.telegram.org/bots/faq#my-bot-is-hitting-limits-how-do-i-avoid-this)。方式二：当天的免费请求次数已用完 |
| 503 | 方式二：Telegram 没有回应，或要求等待超过 25 秒。TradingView 最多会再试三次 |
| Request took too long and timed out | 三秒内没有回应。消息仍有可能已经送达 |
| 显示已送达，但 Telegram 没有消息 | 方式二：20 秒内已经发过相同的文字，或者 Telegram 一直要求等待。Worker 的日志里能看到 |

使用方式二时，在浏览器打开那个地址，可以看到 Telegram 返回的原话。

如果 Webhook 要发到你自己的服务器：TradingView [只使用 80 和 443 端口，也不支持 IPv6](https://www.tradingview.com/support/solutions/43000529348-how-to-configure-webhook-alerts/)。

## 对方出错时，TradingView 会怎么做？

2026 年 12 月 24 日，我们把真实警报发送到一个测试地址，结果如下：

| 测试地址的回应 | TradingView 的做法 |
|---|---|
| `200` | 只发了一次 |
| `503` | 又发了三次，每次间隔 5 到 6 秒 |
| `429` | 没有重发 |
| `200`，但过了 5 秒才回应 | 请求其实已送达，日志写“timed out”，没有重发 |

TradingView 的[说明](https://www.tradingview.com/support/solutions/43000735201-webhook-resubmission/)是：除 504 以外的 5xx 错误会重发。所以在方式一里，Telegram 回应 429 时警报就丢了。Worker 总是在三秒内回应，只有重发有用时才返回 503。

## 哪些测试过，哪些没有

2026 年 12 月 24 日，使用 Premium 账户的 BTCUSD 价格警报：

| 步骤 | 是否测试过 |
|---|---|
| TradingView 填好 JSON 并发送 | 是 |
| Telegram 接受同样的 JSON，私聊和群组 | 是 |
| TradingView 能连到 `api.telegram.org` | 是，用的是虚构的令牌：警报日志显示 401 |
| `worker.js` 在 Cloudflare 自己的运行环境中 | 是，每次改动都会运行 [20 项测试](test/worker.test.mjs) |
| TradingView → Worker → 发给 Telegram 的请求 | 是，纯文本，含换行、引号和中文，当时 Worker 通过隧道（tunnel）对外提供访问 |
| 同一条警报在 Cloudflare 网络上发十次，每次间隔一秒 | 是，只发出一条消息 |
| 用真实令牌从头到尾走一遍方式一 | 否，只分别测试了上面的前后两段 |
| 话题和频道 | 否，根据 [Telegram 文档](https://core.telegram.org/bots/api#sendmessage)编写 |
| 部署按钮，以及 TradingView → 普通 Cloudflare 账户上的 Worker | 否。我们用的是临时测试账户，Cloudflare 在那里要求访问者通过浏览器验证，所以 TradingView 得到 403 |

最后三项你试过吗？不管成功还是失败，都欢迎提一个 issue，写一句话就很有帮助。

运行测试：先 `npm install`，再 `npm test`。

---

本项目只转发消息，不下单，也不构成投资建议。与 TradingView、Telegram 和 Cloudflare 没有关联。[MIT 许可证](LICENSE)。

FibAlgo 的其他开源代码：[更新 Pine Script 会不会重置用户的设置？](https://github.com/FibAlgo/pine-script-update-check/blob/main/README.zh-CN.md) · [TradingView 开源指标](https://github.com/FibAlgo/free-tradingview-indicators/blob/main/README.zh-CN.md) · [仓位计算器](https://github.com/FibAlgo/position-size-calculator/blob/main/README.zh-CN.md)

[35 个免费 TradingView 指标](https://fibalgo.com/zh/library?utm_source=github&utm_medium=referral&utm_campaign=tradingview-telegram-alerts&utm_content=readme-zh)（订单块、公允价值缺口、流动性、威科夫），用[免费的 FibAlgo 账户](https://fibalgo.com/zh/signup?plan=basic&utm_source=github&utm_medium=referral&utm_campaign=tradingview-telegram-alerts&utm_content=readme-zh-signup)即可打开。
