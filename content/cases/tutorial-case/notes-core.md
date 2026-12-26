# 编剧自决备忘（notes-core.md）

在将 `bible.md` 转化为 `parts/01-core.json`、`parts/02-characters.json` 与 `parts/09-story.json` 的过程中，针对大纲与运行时校验契约（`types/case.ts`、`lib/case-engine/schema.ts`、`lib/case-engine/validate.ts`）之间的细微差异，做出如下自决处理：

1. **单幕教学案的 `gates` 结构（省略 `gates.act1`）**
   - `bible.md` 明确本案为单幕教学案，不设中场转折（`interlude` 缺省）。
   - `validate.ts` 第 233 行强制校验 `Boolean(file.interlude) === Boolean(file.gates.act1)`，因此 `01-core.json` 的 `gates` 中严格省略 `act1`，仅保留 `accuse`。
   - `gates.accuse` 设为 `of: ["ct_01", "ct_02", "ct_03", "fa_01", "fa_02", "fa_03"], need: 6`。本案 DAG 中三处拆穿与三条推演全部在通往 `fa_03` 的必经链路上，写入全部 6 个节点既能消除 `fa_03` 的 `idle_fact` 警告，也能让客户端的粗粒度调查进度条（`0 → 0.25 → 0.5 → 0.75 → 1`）随每次关键突破平滑推进。

2. **结案陈词 `solution.methods` 与 `solution.motives` 补足为 4 项**
   - `bible.md` 第九节仅列出了 A/B/C 三个手法选项与 A/B/C 三个动机选项，但 `schema.ts` 严格要求 `methods: z.array(choice).length(4)` 与 `motives: z.array(choice).length(4)`（选项 id 为 `a`–`d`）。
   - 已在保持原有 `c`（手法正确项）与 `b`（动机正确项）位置不变的前提下，各补充了一个符合案情逻辑的第四干扰项 `d`（手法 `d`：出门前预松弹簧夹令铜片落地滑入底座暗格；动机 `d`：升灯前私自把玩头马失手摔裂怕责罚藏匿），并将四项字数严格平衡在 30–32 字之间，避免触发 `telling_length` 警告。

3. **对决轮次 `showdown.rounds[].cardIds` 兼容对应结论卡**
   - `bible.md` 第九节指定 `sd_1` 核心物证为 `ev_07`、`sd_2` 核心物证为 `ev_06`；同时编剧规范要求「`cardIds` 列出**所有**说得通的卡」。
   - 在游戏中结论卡（`fa_*`）同样在玩家出牌抽屉内：推演结论 `fa_02`（必须持有 `ev_07` 才能推导出，内容即方大成扶灯开门抽走红纸替身并藏入天井废料篓）同样能严密驳倒 `sd_1`；推演结论 `fa_03`（必须持有 `ev_06` 才能推导出，内容即方大成在金工台暗打护扣加固头马并锁入匠箱）同样能严密驳倒 `sd_2`。因此将 `sd_1.cardIds` 设为 `["ev_07", "fa_02"]`，`sd_2.cardIds` 设为 `["ev_06", "fa_03"]`，两轮卡池完全不相交，既保留物证直击体验，也不误判打出高阶结论卡的玩家。

4. **失主 `ch_v` 与助手 `ch_z` 在演出与回放中的字段合规映射**
   - `schema.ts` 中对白说话人 `speaker` 仅允许 `ch_[a-e] | "ch_z" | "narrator" | "detective"`（不含 `"ch_v"`）。因此在 `prologue` 与 `showdown` 中，秦万山（`ch_v`）的动作与台词统一归入 `speaker: "narrator"` 旁白演出。
   - `schema.ts` 中 `epilogues[].characterId` 明确支持 `"ch_v"`，故完整收录了大纲第十二节中包括秦万山、三名嫌疑人及助手简七在内的全部 5 段人物尾声。
   - `schema.ts` 中 `truthReplay[].characterIds` 仅支持 `ch_[a-e] | "ch_v"`（不含 `"ch_z"`），故在 `17:15` 回放条目中仅将 `["ch_v", "ch_c"]` 放入 `characterIds`，简七与侦探的门外目击保留在回放正文中。

5. **真相当事人 `ch_b` 的自由提问保密边界（`hides` vs `privateScript`）**
   - 按 `bible.md` 第六节第 2 条护栏要求，方大成在拆穿 `ct_03` 后仅退守承认 17:56 去天井倒茶洗脸，在结案对决结束前绝不承认剪纸马或加固真铜马。
   - 因此 `ch_b.hides` 仅配置 `revealedWhen: { "all": ["ct_03"] }` 的退守托词，而将剪红纸替身、鹿皮敲护扣及小匠箱藏马的完整真相仅写入服务端专用的 `privateScript`、`secrets` 与 `alibi.truth`，从机制根源上确保 AI 自由提问绝不会在对决前提前泄底认罪。
