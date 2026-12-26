# `notes-core.md` — 核心、人物与剧情模块编写说明

本文件记录 `parts/01-core.json`、`parts/02-characters.json`、`parts/09-story.json` 在对接引擎契约（`types/case.ts`、`lib/case-engine/schema.ts`、`lib/case-engine/validate.ts`、`lib/case-engine/solver.ts`、`lib/case-engine/reducer.ts`、`lib/case-engine/classic-adapter.ts`）时的结构化决策，所有编号与剧情事实均严格以 `bible.md` 为唯一基准。

## 1. 案件元信息与门禁（`01-core.json`）

- **`difficulty` 与 `estimatedMinutes`**：大纲定位于 7 场景、24 证物、10 拆穿、8 推演、四重错位的正式案件（60–90 分钟），取 `difficulty: 2`、`estimatedMinutes: 75`（同时令入局模式 `PHASE_SHARE` 各阶段时长取整均衡）。
- **`publicTimeline` 时间键**：全部采用标准 `HH:MM` 并同步提供自首日 `00:00` 起算的分钟数 `at`（`990`–`1278`），仅收录 `21:20` 开局时全员公知的客观节点，不提前剧透 `20:18`、`20:45`、`20:52` 等需在第一幕问话与勘查中自行发现的争议锚点。
- **`gates.act1` 防跳步与冗余度平衡**：
  - 设定为 `of: ["fa_01", "ct_02", "ct_04", "ex_06", "fa_02", "ct_01", "ct_03"]`，`need: 5`（共 7 项，富余 2 项，符合「多列 1–3 个编号」要求并消除 `solver.ts` 的 `gate_tight` 告警）。
  - 数学防穿帮保证：若未击破 `ct_04`，列表中最多只能拿到 `{fa_01, ct_02, ct_01, ct_03}` 共 4 项（`< 5`），因此玩家**绝无可能在未拆穿祝明朗（`ct_04`）前提前进入中场过场**；同时若玩家在第一幕按大纲允许的自由顺序暂跳过了支线拆穿 `ct_01` 与 `ct_03`，仅推进主线 `{fa_01, ct_02, ct_04, ex_06, fa_02}` 亦恰好集满 5 项顺利入中场。
- **`gates.accuse` 核心结论与支线弹性**：
  - 设定为 `of: ["fa_02", "fa_03", "fa_05", "fa_06", "fa_07", "fa_08", "ct_10", "fa_04"]`，`need: 7`。
  - 兼顾三项要求：① 将所有后续无 `proofs` 引用的结论卡（`fa_03`–`fa_08`）全部纳入 `gates.accuse.of`，彻底消除 `validate.ts` 中针对 `core: true` 结论的 `idle_fact` 告警；② 完美线支线结论 `fa_04`（`20:52` 共梁石钵声源）不构成结案硬门槛（完成其余 6 条主线结论 + `ct_10` 即满 7 项可结案），与大纲 §9.1「`fa_04` 不作硬门禁，用于区分完美破案与微瑕破案」及 `reducer.ts` `isPerfect()` 机制严丝合缝；③ 若未裁开画框封套（`ex_08`），`ct_10` 与 `fa_08` 均无法取得（至多 6 项 `< 7`），确保结案前必已完成当众裁封核验（同时引擎 `gateProgress` 自动校验四轮对决所需卡牌均已持有）。
- **`solution.methods` 与 `solution.motives` 选项字数配平**：四个手法选项（53–58 字）与四个动机选项（48–52 字）字数严格接近，避免触发 `validate.ts` 的 `telling_length` 告警。

## 2. 人物与双模式隔离（`02-characters.json`）

- **`homeSceneId` 初始开放约束**：`validate.ts` 规定 `homeSceneId` 必须为第一幕初始无锁场景，故将 `ch_a`、`ch_b`、`ch_d` 置于 `sc_2`（一楼会客大厅），`ch_c` 置于 `sc_3`（二楼走廊与茶水间），`ch_e` 置于 `sc_4`（一楼玄关与设备工具间）。
- **`knowledge` 与 `hides` 保密隔离**：
  - `knowledge`（每人 7–8 条）与 `hides[].behaviour` 绝不含任何秘密或暗示，且与各自 `hides[].secret` 做过逐字滑窗比对，确保无任何 ≥12 字连续重合片段（通过 `secrecy()` 校验）。
  - 真凶 `ch_d` 的三条 `hides` 分别绑定 `ct_05`、`ct_09`、`ct_10`，其 `ct_10` 解锁后的 `secret` 严格停留在「画框被裁封见赃后退守 `st_28`（坚称离开时乔老完好、反咬旁人入 `201` 塞纸栽赃）」的阶段口径，**不在 `hides[].secret` 中写入认罪自白**，防止玩家在第二幕结案前自由打字提问时 AI 提前认罪。真正的作案全貌写入仅供入局模式与终局揭秘读取的 `privateScript`、`secrets` 与 `alibi.truth`。

## 3. 过场、对决、结局与回放（`09-story.json`）

- **中场过场补录保障（`interlude.gives`）**：为落实大纲 §6.1 / §10.4「中场开启 `201–204` 四室联查前，若玩家第一幕未问 `tp_02` 或 `tp_17`，先当众核录房号口径 `st_02`、`st_15` 入档」的状态机设计，在中场过场加入开门前核准归档的叙事节拍，并设置 `"gives": { "statements": ["st_02", "st_15"] }`（引擎 `unlock` 幂等：已拿过不重复发放，未拿过则在进入第二幕瞬间自动补齐，杜绝第二幕缺少 `st_15` 无法触发 `ct_05` 的死锁风险）。同时中场叙事采用「核准此前登记口径 + 温书仪当场重申住 `202`」的写法，无论玩家是否在第一幕已完成 `ct_01` 均无时空冲突。
- **对决可接受卡牌（`showdown.rounds[].cardIds`）**：
  - 在严格保留大纲 §9.2 四轮主证据卡（`sd_1: ev_14`、`sd_2: ev_12`、`sd_3: ev_22`、`sd_4: ev_04`）的基础上，按「`cardIds` 列出所有说得通的卡」原则，将逻辑上同样直接证明当轮命题的结论卡/配对物证一并纳入：`sd_1: ["ev_14", "fa_02"]`、`sd_2: ["ev_12", "fa_06"]`、`sd_3: ["ev_22", "fa_05"]`、`sd_4: ["ev_04", "ev_19"]`。四轮之间无公共通吃卡，且玩家无论习惯打原始物证还是打已证结论均不会误扣生命值。
- **静态结局段落适配（`endings`）**：引擎 `reducer.ts`（及 `GDD.md` R13–R15）中，`accuse` 指对凶手即进入 `showdown`（手法/动机对错与 `core` 推演完成度影响 `perfect` vs `solved`），且 `Ending.paragraphs` 为纯静态字符串数组、无运行时占位符替换；因此移除了大纲草稿中的 `{所指嫌疑人}` 与 `*(动态拼接...)*` 元注释，将无辜者各自的抗辩与温书仪顺水推舟要求冻结画框的台词落入 `wrongAccusation[ch_a/b/c/e]`，令四个结局的静态段落在任何触发分支下均自然连贯。
- **尾声与真相回放（`epilogues` & `truthReplay`）**：
  - `epilogues` 将大纲合并书写的角色拆分为独立条目，覆盖全部 5 名嫌疑人（`ch_a`–`ch_e`）、助手（`ch_z`）及大纲 §12.2 专设的死者身后展签（`ch_v`，`schema.ts` 已原生支持 `'ch_v'`），共 7 条。
  - `truthReplay` 完整收录大纲 §3.3 的 12 个时间节点，去除 `schema.ts` `strictObject` 不允许的 `tb_*` 键，并在 `characterIds` 中覆盖全部 `ch_a`–`ch_e` 与 `ch_v`（不含 `'ch_z'`），同时满足入局模式 `solvability.ts` 的全员时间线覆盖校验。
