# `notes-core.md` — 核心、人物与剧情部分编写说明

本文件记录编写 `parts/01-core.json`、`parts/02-characters.json`、`parts/09-story.json` 时，为对齐引擎 Schema、校验器规则与无剧透隔离要求所做的具体技术处理（所有 ID、人名、时刻、尺寸与剧情事实均严格遵循 `bible.md`）：

1. **`subtitle` 字数与案件元数据对齐**
   - `meta.json` 中原副标题为 39 字，超出 `lib/case-engine/validate.ts` 中 `subtitle` ≤ 24 字上限；已凝练为 20 字无剧透钩子「暮鼓锁断前后两院，钦差三更竟陈尸锁闭书车」，`title`、`era`、`place` 与 `meta.json` 及 `bible.md` 保持一致。
   - 根据正式双幕机关推理案件体量（5 嫌疑人、7 场景、23 证物、10 拆穿、8 推演、4 轮对决），设定 `difficulty: 3`、`estimatedMinutes: 75`。

2. **`publicTimeline` 排序键 `at` 与防剧透处理**
   - 所有传统时辰描述均补充自当日 `00:00` 起算的整数分钟 `at`（`900, 1020, 1080, 1125, 1140, 1260, 1380`）。
   - 为防止开局时间线提前泄露「暮鼓与二更鼓各顺延一刻（15 分钟）」的第一幕推演谜底，「暮鼓绝槌」与「二更鼓响」在公开时间线中不标注具体钟点，并采用标准名义时刻（`1140` / `1260`）作为排序锚点。

3. **关卡推进条件 `gates.act1` 与 `gates.accuse`**
   - `gates.act1` 设为 `of: ["fa_01", "fa_02", "fa_03", "st_10", "ct_01", "ct_05"], need: 5`：比需求多列 1 个编号以消除 `solver.ts` 的 `gate_tight` 告警并留出自由探索空间；同时由于 `fa_03` 依赖 `fa_01` 与 `fa_02`，任取 5 项在数学上必包含 `fa_01` 与 `fa_02`（含 `st_03`），保证进入中场演出时前院移车与更漏时序均已查明。
   - `gates.accuse` 设为 `of: ["fa_03", "fa_04", "fa_05", "fa_06", "fa_07", "fa_08", "ct_09", "ct_10"], need: 7`：覆盖全部核心推演结论与真凶关键拆穿（消除 `validate.ts` 的 `idle_fact` 告警），同时保留 `GDD.md` R15 中「核心疑问是否全部解决」对 `perfect` 与 `solved` 结局的区分度；对决四轮所需卡牌（`fa_06`、`ev_17`、`ev_22`、`ev_18`）由引擎 R12 自动兜底校验。

4. **中场演出 `interlude.gives` 自动补录 `st_04`**
   - 依 `bible.md` 第十章与第十三章防卡死设计（若玩家第一幕跳过 `tp_04`，中场破开第四间封泥前由窦奉先自动夸口补录 `st_04`），在 `interlude` 第 2 拍安排窦奉先说出该句台词，并通过 `interlude.gives: { "statements": ["st_04"] }` 原生发放 `st_04`（不将 `sc_5`、`sc_6` 写入 `gives.scenes`，以免触发 `givenScenes` 要求额外 `lockedHint`）。

5. **人物问话背景场景 `homeSceneId`**
   - 依 `validate.ts` 的 `home_scene` 规则（问话背景须为第一幕初始开放场景），`ch_b` 武棠所宿西厢（`sc_6`）属第二幕场景，故将其 `homeSceneId` 设为其门外紧邻的第一幕初始开放场景 `sc_3`（后院西廊）；其余四人分别对应 `ch_a: sc_2`、`ch_c: sc_2`、`ch_d: sc_1`、`ch_e: sc_4`。

6. **自由提问防剧透隔离（`knowledge` 与 `hides`）**
   - 全部 `knowledge` 与 `hides[].behaviour` 仅含公开日常、器物规制与回避姿态，不含任何秘密或第二幕才浮现的案件线索，且与 `hides[].secret` 零 12 字重叠。
   - 真凶 `ch_c` 在 `ct_10` 解锁的 `hides[2].secret` 中严格保持公堂对决前的抗辩立场（仅承认底簿缺页与护页凹痕无法否认，继续咬定无红印原牒正本做不得数，绝不在自由提问中提前认罪杀人）。

7. **结局与全员尾声结构适配**
   - `CaseFile.endings.cold` 为静态段落数组（引擎中于对决累计失误 3 次触发），已按 `bible.md` 结局四公堂失辩主线整理为 3 段完整叙事；四大结局均为 3 段。
   - `epilogues` 完整收录 `bible.md` 第十二章第 2 节全部 7 条尾声（五名嫌疑人 `ch_a`–`ch_e`、助手 `ch_z` 及 `schema.ts` 显式支持的 `ch_v` 郑元礼与归籍漕丁孟大郎），保留全案「账册上的死人与活人」收束余韵。
