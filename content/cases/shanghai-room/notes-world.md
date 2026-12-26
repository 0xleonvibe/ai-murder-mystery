# 世界、场景、证物与推演编剧裁定记录（notes-world.md）

本文件记录无头运行编写 `parts/03-scenes.json`、`parts/04-evidence.json`、`parts/08-deductions.json` 时，为使 `bible.md` 定稿剧情与 `schema.ts`、`validate.ts`、`GDD.md` 第 3 节规则严丝合缝闭环所作的细项裁定：

1. **ID 与数量零改动**：
   - 场景 7 个：`sc_1`–`sc_7`（第一幕 `sc_1`–`sc_4`，第二幕 `sc_5`–`sc_7`），可点击处 34 个：`hs_101`–`hs_704`（其中 22 个热点直出证物，`ev_13` 由 `ct_03` 交付、`ev_24` 由 `tp_41` 交付）。
   - 证物 24 件：`ev_01`–`ev_24`；细看点 10 处：`ex_01`–`ex_10`。
   - 推演疑问与结论 8 组：`dd_01`–`dd_08` / `fa_01`–`fa_08`（全部设为 `core: true`，对齐大纲第十二章完美破案要求集齐 `fa_01`–`fa_08`）。

2. **引擎单次触发热点（GDD R3）与 `hs_303`、`hs_403` 衔接裁定**：
   - 根据 `GDD.md` R3，同一 `hs_*` 只能首次点击发放 `gives`，重复点击为 `noop`，且严禁增删改 `hs_*` 编号。
   - **`hs_303`（创刊号合订本）与 `sc_7` 解锁**：第一幕进入 `sc_3` 时，已在场景 `description` 中交代「北墙立满黑皮烫金的历年画报合订本，最左一册封脊微凸半寸」作为视觉伏笔；`hs_303` 本身设为 `act: 2, requires: { all: ["st_23"] }, gives: { scenes: ["sc_7"] }`，`sc_7` 同步设 `act: 2, unlock: { all: ["hs_303"] }` 与 `lockedHint`，确保无论话题编剧是否在 `tp_28` 额外写 `gives.scenes`，玩家完成 `ct_05` → `tp_28`（得 `st_23`）后回 `sc_3` 点击 `hs_303` 抽出空心书脊双齿铜匙即可解锁 `sc_7`。
   - **`hs_403`（住客黄铜信箱格）与 `ev_23` 唯一开箱**：第一幕的门厅目击与信箱圆窗伏笔（丁小满 `20:26–20:35` 全程守门厅、`20:27` 见唐佩仪往双号信箱排塞粉绿单时闻招呼偏头，以及 `#302` 圆窗空空、紧邻 `#304 空户` 圆窗露粉绿折单）完整落入第一幕常开的 `hs_405`；`hs_403` 设为 `act: 2, requires: { all: ["ev_22"] }, gives: { evidence: ["ev_23"] }`，使玩家在第二幕取得附带 `#304` 唯一专匙的 `ev_22` 后回 `sc_4` 点击 `hs_403` 开箱直取 `ev_23`，且 `hs_403` 的解锁状态恰好对应 `#304` 是否已开箱（供 `tp_42` 等条件安全引用）。
   - **`sc_5` 与 `sc_6` 的 `lockedHint`**：两场景均为 `act: 2` 直开（无 `unlock`），但同时补写 `lockedHint`，确保即使过场编剧在 `interlude.gives.scenes` 中点名 `sc_5`、`sc_6`，`validate.ts` 的 `canBeLocked -> lockedHint` 校验也零报错。

3. **细看点 `ex_02` 的 Schema 兼容写法**：
   - `schema.ts` 中 `ExaminePoint` 为 `z.strictObject({ id, label, text, gives? })`，不含 `act` 或 `requires` 字段（`GDD.md` R4：持有该证物即可细看）。因此 `ex_02` 的描写采用纯客观微距检视表述（不假定走廊电闸已合上），无论玩家在第一幕或第二幕点开 `ex_02`，旁白均完全诚实自洽；而依赖 `ex_02` 破案的 `dd_04` 与 `tp_32` 均锁定在 `act: 2`。

4. **字数上限与可读文书细节**：
   - 严格对齐 `validate.ts` 的 `wording` 阈值：场景 `name` ≤ 8 字、`description` ≤ 160 字；热点 `label` ≤ 8 字、`text` ≤ 140 字；证物 `name` ≤ 10 字、`brief` ≤ 28 字、`text` ≤ 180 字、`document` ≤ 420 字；细看 `label` ≤ 8 字、`text` ≤ 140 字；推演 `question` ≤ 32 字、选项 `text` ≤ 60 字（同题三项字数相近，规避 `telling_length`）、`feedback` ≤ 80 字、结论 `title` ≤ 14 字、`text` ≤ 90 字。
   - 凡票据、契约、支票、歌单、登记簿、定金条、电车票、查线回执等可读件（及附带空白契或包装打样单的 `ev_05`、`ev_23`），均编写了仿真排版的 `document` 字段。
   - 推演 `proofs` 在保持每题固定 3 张卡的前提下，为 `dd_01`、`dd_06`、`dd_08` 增列了同阶段逻辑等价的 3 卡组合（且保证错误选项 `feedback` 引用的冲突卡在每组 `proofs` 中恒定在场），防止玩家因合理替代选卡受阻。
