# 提灯问案

A Chinese detective game for tablets and phones, played in the browser: search painted scenes, question suspects, tear their
lies apart with the evidence, connect what you know and face the culprit in a final confrontation. Alone, or up to four
detectives in one room with a shared case file.

- **Detective mode**: authored cases that can always be solved. A language model may answer the questions players type in
  their own words, but it never carries the plot, and the game is complete without one.
- **Classic mode (入局模式)**: a 剧本杀 on the same cases. Everybody plays one of the suspects, one of whom did it; the
  model plays those who are missing.
- **Content**: a short tutorial without a murder and three full cases, each with its own look, music and period.

> Working on the code? Start with [`CLAUDE.md`](./CLAUDE.md) and [`docs/agent/`](./docs/agent). The rules of the game are in
> [`docs/design/GDD.md`](./docs/design/GDD.md).

## 开玩

游戏开在一台电脑上，平板和手机连同一个 Wi-Fi，用浏览器玩。下面以 Windows 为例，Mac 和 Linux 在终端里用同样的命令。

**第一次**

1. 下载 [Node.js 安装包](https://nodejs.org/dist/v24.24.0/node-v24.24.0-x64.msi)，双击，一路点 Next 装好。
2. 打开游戏所在的文件夹，点一下上方的地址栏，输入 `cmd`，按回车。会出来一个黑色窗口，命令都输在这里。
3. 输入 `npm install`，按回车，等几分钟，直到又能输入为止。
4. 输入 `npm run play`，按回车，等一两分钟，会出现一个二维码。Windows 问要不要让 Node.js 联网时，点「允许」。
5. 用平板或手机自带的相机扫二维码。

**以后**只做第 2、4、5 步，几秒钟就好。玩的时候别关窗口，也别让电脑睡着。玩完关掉窗口，进度都存着。

**约人一起玩**：开了房间，给朋友扫房间里的二维码，或者告诉他五位的房间码。朋友也要连同一个 Wi-Fi，访客 Wi-Fi 往往不行。

**装到桌面**：iPad 在 Safari 里点「分享」→「添加到主屏幕」，打开时就没有浏览器的边框。安卓要有 https 才能安装，家里的网址是
http，在浏览器里玩就行。

**换新版**：用 git 的，先 `git pull`，再做第 3、4 步。下载压缩包的，解压到新文件夹，把旧文件夹 `data` 里 `game.db` 开头的几个文件和
`seat-secret` 拷到新的 `data` 里，再从第 2 步做起，进度就都在。

**不顺利的时候**

| 遇到什么 | 怎么办 |
|---|---|
| `npm install` 报错，里面提到 `better-sqlite3` | 输入 `node -v` 看版本，要 v22 到 v26，不是就照第 1 步重装。版本没错，就是有个文件没能从 GitHub 下载：先输入 `set npm_config_better_sqlite3_binary_host=https://registry.npmmirror.com/-/binary/better-sqlite3`，再 `npm install` 一次。 |
| 电脑上能打开，平板打不开 | 先看是不是同一个 Wi-Fi。是的话，就是防火墙拦着：Windows 安全中心 → 防火墙和网络保护 → 允许应用通过防火墙 → 更改设置，把「Node.js JavaScript Runtime」后面的两个框都勾上。 |
| 电脑连着两个网络，朋友扫了打不开 | 启动时列出的网址不止一个。在电脑上用另一个网址打开游戏，再开房间，二维码就是它。 |
| 换了 Wi-Fi，网址打不开了 | 网址跟着网络变。关掉窗口重新启动，扫新的二维码，再用房间码进原来的房间接着查。入局模式开了局就进不去了，只能重开一局。 |

**想要 https**：能在安卓上安装，屏幕不会自己熄灭，打开也更快。最省事的办法是 [Tailscale](https://tailscale.com/download)：电脑和平板都装上，
登录同一个账号，在电脑上另开一个黑色窗口，输入 `tailscale serve 3000`，用它给出的网址打开。

## 自带剧本

入局模式可以换成自己写的剧本：在案子那一页选「入局模式」，「用自己的剧本」里选文件，或者把内容贴进去。剧本是一个 `.json` 文件，从
[空白模板](./public/scenario-template.json)改起最省事，每一格都写着该填什么。开局时会检查一遍，哪里不对会指出位置；想先查，用
`node scripts/validate-scenario.ts 剧本.json`。

| 哪一格 | 要点 |
|---|---|
| `characters` | 至少两个人，几个人就是几个座位。恰好一个人的 `isKiller` 是 `true`。 |
| `publicInfo` | 至少五十个字，人人看得到。 |
| `privateScript` | 只有演他的人看得到，连同他要说的话至少一百个字。不用写谁是凶手，第一页会按 `isKiller` 写明。 |
| 他要说的话 | 演他的人照着说，没有人演时程序替他说。省事的写法是 `testimony`：`open` 是能放心说的真话，`claimed` 是对别人的说法，`admitted` 是谎话被拆穿后才认的事。细的写法是 `introduction`（开场白）、`knowledge`（知道的事）和下面的 `lines`，模板里人物一就是这样写的。都不写，没人演的时候他就只作介绍和投票。 |
| `lines` | 一句一条：从第几轮起说（`availableInRound`）、要先摆出哪些线索（`needs`）、别人问到什么词（`keywords`）、说的是谁（`about`：人物的 `id`，或者 `victim`、`event`、`self`）。`isClaim` 标出对外的说法，`brokenBy` 写哪些线索上桌就戳穿它，`retreat` 是改口以后的话，`after` 是要等哪一句被戳穿才说。 |
| `phrases`、`spares` | 可以不写。前者是没人演时他推托、否认、质问别人的口头话，不写就用通用的；后者是他不肯当众指认的人。 |
| `goals` | 可以不写。揭晓时按它算分，写法看模板，不写就是三件通用的：没被错当成凶手、一票没得、投对凶手。 |
| `locations` 里的 `clues` | 写成「名字：正文」。`public` 是搜到就给大家看，`private` 只有搜到的人知道。`availableInRound` 是第几轮起能搜到，`prerequisite` 是要先有哪条线索，几条就写成列表。 |
| `significance` | 线索说明什么、指向谁。玩家看不到，检查时用它看凶手有没有线索指着。 |
| `timeline` | `isPublicKnowledge` 是 `true` 的才给玩家看。 |
| `estimatedDuration` | 标准局大约几分钟，各阶段按它分。想自己定，加一格 `phaseDurations`，写法同 `narrations`，单位是分钟。 |
| `theme` | `storm`、`tang`、`shanghai` 或 `tutorial`，决定纸张和配色。可以不写。 |
| `picture`、`portrait` | 可以不写，写的话只能是这台服务器上的图片。 |

## Environment

A model key is optional. Copy `.env.local.example` to `.env.local` and fill one in to let the characters speak freely:

```bash
GOOGLE_GENERATIVE_AI_API_KEY=...      # https://aistudio.google.com/apikey (has a free tier)
# GOOGLE_MODEL=gemini-helium          # default: gemini-3.5-flash-lite
# ANTHROPIC_API_KEY=...               # https://platform.claude.com/docs/en/get-api-key, used if there is no Google key
# ANTHROPIC_MODEL=claude-sonnet-5-6   # default: claude-haiku-5-5
# LLM_PROVIDER=anthropic              # only needed if both keys are set, default: google
# DATABASE_PATH=./data/game.db        # SQLite file with all rooms
# ROOM_AUTH_SECRET=...                # signs the players' seats. Default: made up once and kept next to the database
```

**Without a key** every game can still be played to its end. In detective mode only free questions change: the suspects
answer them with prepared excuses. In classic mode the characters that nobody plays introduce themselves, speak and answer
with the testimony their script gives them, and vote by what has been said and shown at the table. If a single reply of the
model fails, is declined or takes more than 15 seconds, detective mode falls back to an excuse and classic mode asks the
player to try again; the server log then names the model and the reason (`[llm] …`).

**Limits.** A player can ask one question at a time and 20 a minute, the table of a classic room answers ten times a minute,
and all rooms together make at most 60 calls to the model a minute. Beyond that the characters do without it, so a public server cannot run up an unlimited bill.

**Where a model may be used.** Both providers allow it only in certain countries, and that goes for the players as well
as for the server: see the lists of [Google](https://aistudio.google.com/docs/available-regions) and
[Anthropic](https://www.anthropic.com/supported-countries). Mainland China, Hong Kong and Macao are on neither (December
2026). For players there, run the game without a key.

**Google's [terms](https://aistudio.google.com/docs/terms)** also exclude games that people under 18 are likely to play,
and ask for a paid key if players are in the EEA, Switzerland or the UK. On the free tier its reviewers may read what
players type, so nobody should enter anything personal. The free limits are shown only in
[AI Studio](https://aistudio.google.com/rate-limit). If every call fails with status 403, look there for a pending
verification of your project.

**For development** `MM_FAKE_LLM=reply` replaces the model with canned text (more values in `lib/agents/fake-model.ts`),
and `node scripts/dev/talk.ts` puts a fixed set of questions to the configured model and reports answers, times and
leaks.

## Develop

```bash
npm run dev                   # http://localhost:3000
npm test                      # all test files in parallel; `npm test case-` runs the matching ones
npm run typecheck
npm run lint
npm run build
```

Rules, server and client foundation are covered by `tests/*.test.ts`, the running game by `scripts/e2e/*.mjs`. More tools
(extra instances, a room at any moment of a case, screenshots in Chrome and WebKit) are described in
[`docs/agent/ARCHITECTURE.md`](./docs/agent/ARCHITECTURE.md#development).

## Deploy

```bash
cp .env.local.example .env.local   # only for a model key
docker compose up -d --build       # Docker Compose 2.24 or newer. Serves on :3000
```

The games live in the volume `game-data` and survive an update: `git pull`, then the second line again. Rooms and live
events are kept in one process, so run one container.

Put a proxy with https in front of it. If it runs on the same machine, publish the port as `127.0.0.1:3000:3000` in
`docker-compose.yml`, so that nobody gets around the proxy. Caddy needs no more than this:

```
game.example.com {
	reverse_proxy localhost:3000
}
```

nginx has to be told three things:

```nginx
location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header X-Forwarded-For $remote_addr;   # new rooms and seats are limited by the visitor's address
    proxy_set_header X-Forwarded-Proto $scheme;      # over https, the cookies of the seats are marked as secure
    proxy_buffering off;                             # or nginx keeps the live events to itself
}
```

## Stack

Next.js (App Router) and TypeScript, Tailwind CSS and an own component kit, Zustand, Motion, Vercel AI SDK, SQLite
(`better-sqlite3`), Server-Sent Events. The scripts were written with Gemini, the pictures and sounds generated through the
Codex CLI; `scripts/assets/` and `scripts/case/` turn them into what ships.
