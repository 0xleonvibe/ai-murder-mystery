# 组件库

屏幕只用 `@/components/kit` 里的组件拼装。「控件」讲材质与控件，「舞台」讲人物、场景、灯、对白和大段演出。

## 控件

都要放在 `<Stage theme>` 里面。示例里的 `assets` 是 `CaseAssets`。陈列页 `/dev/kit` 有每个组件的每种状态；`/dev/kit?view=interview&theme=tang&text=long` 单独看一屏，`view` 可以是 `interview`、`evidence`、`home`、`confront`、`dossier`、`controls`、`marks`，`text=long` 换成很长的名字和句子。

对全部组件都成立的事：

- **声音和震动自带**，屏幕不要再放一遍。自己写的按钮调 `feedback('tap')`。
- **要紧的动作现在不能用，就写 `disabledReason`**（`Stub`、`InkButton`、`CardFace`），不要藏起来，也不要自己做灰。按钮照样能点：响一声锁住的声音，旁边出一张纸条，写的就是这句话。
- **一个屏幕只有一个朱色动作**：一个 `InkButton`，或者一张 `tone="zhu"` 的 `Stub`。
- **画上不直接写字**，字底下要有纸（`Paper`、`Slip`、`Sheet`）或黑铜（`.brass`）。
- `className` 只用来定位置和大小，写 Tailwind 工具类，或者屏幕自己的一个类。**它总是压得住组件自己的样式**：组件库的 CSS 在 `kit` 层，屏幕的在后面的 `components` 层，所以不用写双类名（`.paper.my-note`），也不用 `!important`。
- 组件内部的类名不是接口，不要在屏幕的 CSS 里点名。能改的变量在各节里写明了，写在组件上，或者写在它外面的任何一层上都行；要的样子两个屏幕都用得着，就请组件库开一个变体。
- 能点的地方都够 44×44，看上去小的也是。减少动态时直接到终态。

### Stage 与 useStage：根容器

```tsx
<Stage theme="storm">…</Stage>

const { layout, remark } = useStage();
<button onClick={event => remark('先选一句证词', event.currentTarget)}>…</button>
<div className="absolute left-[calc(var(--rail-l)+16px)] bottom-4 tall:bottom-[calc(var(--rail-b)+16px)]" />
```

| `useStage()` 返回 | |
|---|---|
| `layout` | `'wide' \| 'tall' \| 'short'`，只看 `Stage` 自己的宽高 |
| `size` | `'compact' \| 'regular'`，短边是否不足 600 |
| `reducedMotion` | 自己用脚本做动画时要看它；CSS 动画和 `motion` 组件已经管好 |
| `remark(text, about)` | 在 `about` 旁边说一句话，读完的时间过了或下一次触摸就收走 |
| `overlay`、`content` | 弹层挂在哪里、盖住谁。平常用 `Layer` 就够 |

- 不同布局写 `wide:` `tall:` `short:` `compact:` `regular:`，不要写 `md:` 这类断点。量好大小之前不画子元素，不会先闪一下别的布局。
- 定位用的变量：`--rail-l`、`--rail-b` 是导航占掉的左边和下边，`--plate-h` 铜牌的高，`--edge` 纸到屏幕边的距离，`--page-w` 右边那张纸的宽、`--tag-w` 吊牌的宽（只有 `wide` 和 `short` 有；`short` 里带百分比，按所在的盒子算），`--card-h` 手里一张卡的高，`--safe-t`、`--safe-r`、`--safe-b`、`--safe-l` 安全区，`--kb` 屏幕键盘的高。
- 字号用 `text-title`、`text-say`（台词）、`text-body`、`text-label`、`text-small`。只有 `say` 和 `body` 跟着设置里的字号走；自己定字号的阅读文字要乘 `var(--fs)`。
- 颜色：纸上 `text-ink`、`text-ink-soft`，红字 `text-print-type`；暗处 `text-core`、`text-engrave`。`print` 这个红只画线，写字不够深。
- 上下次序：`Sheet` 4，`Rail`、`Cord` 5，`Plate` 6，弹层和大段演出 50，`Ticker` 54，`Toast` 55，`remark` 的纸条 60。

### Paper：任意一张纸

```tsx
<Paper cut="chit" className="px-5 py-4">…</Paper>
<Paper stock="kraft" cut="tag" lift="high" className="w-64 px-5 pt-14 pb-6">…</Paper>
```

| 属性 | |
|---|---|
| `stock?: 'paper' \| 'kraft' \| 'form'` | 这个案件的纸（默认）、牛皮纸、带格线的表格纸 |
| `cut?: 'sheet' \| 'chit' \| 'slip' \| 'strip' \| 'tag'` | 裁边：整页（默认）、小纸片、题签、从笔录上撕下的一条、切角吊牌 |
| `lift?: 'flat' \| 'low' \| 'high'` | 离底下多高，决定影子，默认 `low` |
| `div` 的其余属性 | 包括 `ref` |

- 吊牌切掉多大的角写在 `--corner` 上（默认 40px），影子会跟着变。
- `cut="slip"` 自带一圈印好的框线，离纸边多远写在 `--frame` 上（默认 `8px 7px`，写法同 `inset`）。
- 纸纹和影子占用了 `::before` 和 `::after`，影子还伸到纸外面：父元素不要 `overflow: hidden`，要裁就在里面裁。
- 纸上再放一张纸，上面那张会自己亮一点，不用调颜色。

- `dim?: boolean` 退到暗处：现在用不上，但还在桌上。纸照样不透明。不要用 `opacity` 表示不能用：后面的画会透出来。

### 字级与 SheetHead：标题

标题只有四级，大小、行高、字距、字重一起定好，写类名就行，不要再乘系数，也不要另写字距：

| 类名 | `wide` · `tall` 平板 · `tall` 手机 · `short` | 给谁 |
|---|---|---|
| `text-hero` | 46 · 46 · 38 · 30 | 一屏只说一件事的大字：找到了什么，是谁 |
| `text-title` | 40 · 40 · 34 · 26 | 一张纸的标题 |
| `text-head` | 32 · 32 · 27 · 22 | 好几页里的一页，弹层，旁边有更大的东西时；放不下 `text-title` 的长名称 |
| `text-sub` | 26 · 26 · 22 · 19 | 纸里面的小标题 |

再往下是 `text-label`（标签）、`text-say`（台词）、`text-body`（正文）、`text-small`（最小的字，16px）；台词和正文跟着设置里的字号变，其余不变。CSS 里要用时是同名的变量：`var(--t-hero)`、`var(--t-title)`、`var(--t-head)`、`var(--t-sub)`。印成木活字的另加 `woodtype`。

```tsx
<SheetHead title="现场图" note="江城·旧仓库" />
<SheetHead size="head" level={2} title="证物" note="已有十二件"><TextButton label="全部记录" onPress={open} /></SheetHead>
```

一页开头的标题、备注和文武线。备注放不下时整段换到标题下面。

| 属性 | |
|---|---|
| `title: string`、`note?: string` | |
| `size?: 'title' \| 'head'` | 哪一级，默认 `title` |
| `level?: 1 \| 2 \| 3` | `h1` 到 `h3`，默认 1 |
| `children?` | 放在标题那一行的右端 |
| `className?` | 下面自带 16px 空白（`short` 里 10px），不要就写 `m-0` |

### Sheet：正在读的那一页

```tsx
<Sheet key={id} label="询问笔录" stock="form" binding={<Stitches broken={2} />} footer={<Stubs>…</Stubs>}>…</Sheet>
<Sheet spread label="卷宗" tabs={<Tabs … />}>…</Sheet>
<Sheet stock="kraft" label="证物" eyeletRef={eyelet}>…</Sheet>
```

| 属性 | |
|---|---|
| `label: string` | 读屏念的名字 |
| `children` | 放不下时在纸里滚动，边缘淡出 |
| `leaves?: 0 \| 1 \| 2` | 底下露出几张散页，默认 2 |
| `stock?` | 同 `Paper`。`kraft` 就成了证物吊牌：窄一些，切角，带铜眼，没有散页 |
| `spread?: boolean` | 铺满导航以外的地方：地图、卷宗、文件 |
| `flow?: boolean` | 不自己站位，放在父元素给它的地方，把那里填满 |
| `footer?` | 一直在下沿，不跟着滚：`Stubs` 或 `InkButton` |
| `binding?` | 左边的装订边：`Stitches` |
| `tabs?` | 纸边的索引标签：`Tabs` |
| `eyeletRef?` | 吊牌上的铜眼，拿来给 `Cord` 系绳子 |
| `column?: boolean` | 里面的东西竖着排，一样不压缩；整页至少和纸一样高，要沉到底的那一样写 `mt-auto` |
| `struck?: boolean` | 换成 `true` 时整张纸挨一下震：章落在上面，或者被拍了一掌 |
| `covered?: boolean` | 上面压着别的东西，例如册子合上的封面：正文读不到、滚不动，键盘也选不中 |

- 每种布局下自己找位置，从那一边滑进来；放在 `AnimatePresence` 里，拿走时原路滑出去。键盘弹出时自己变矮，站到键盘上面。
- 一个屏幕一张。小块内容用 `Paper`。没有导航的屏幕用 `className` 挪位置。
- 字到纸边的距离写在 `--margins` 上（写法同 `padding`），所有布局和吊牌都认它。

### ScrollFade：会滚动的地方

```tsx
<ScrollFade className="min-h-0 flex-1">…</ScrollFade>
<ScrollFade axis="x" className="flex gap-3">…</ScrollFade>
```

`axis?: 'x' | 'y'`（默认 `y`）加上 `div` 的属性。要给它一个有限的高或宽；只有放不下时才淡出。`Sheet`、`Layer`、`CardTray` 里面已经有了，不要再套一层。

- 往下还有时，下沿留出 16px，露出一个小小的鱼尾（线装书版心上的记号），划到底就收走。它不盖住字，也不接触摸，屏幕不要另外写「往下看」。纸上是印刷红，别处是黄铜，要换就写 `--mark`。
- 转了屏、纸变大变小以后，原来最上面的那一条还在最上面，原来在底的还在底。屏幕不用自己记位置。里面的东西要按宽度重新排时（例如 `CardTray` 让盘边压住一张卡），写在 `arrange?(page)` 里：先排好，再回到原处。

### Rule 与 Perforation：线

`<Rule />` 是文武线，粗的在上，`flip` 倒过来（放页脚）。`<Perforation />` 是打孔线，`vertical` 竖着走。`Stubs` 自己带打孔线。

### Slip：题签

```tsx
<Slip level={1} title={caseTitle} sub={subtitle} vertical size="large" className="absolute right-10 top-0" />
<Slip title="旧仓库" sub="看过两处" />
```

| 属性 | |
|---|---|
| `title: string` | 2–20 字，换行时不拆词。带「·」的译名只在「·」后面断行 |
| `sub?: string` | 下面一行红色小字，换行时也不拆词。竖排时不会比案名那一截更长：先缩小，最小 14px，再不够就分成两列 |
| `vertical?: boolean` | 竖排，像贴在书皮上。字能写多长在 `--run` 上改，整张签大约再高 48px（`large` 是 68px） |
| `size?: 'small' \| 'caption' \| 'large'` | 默认 `small`；`caption` 贴在照片下沿，小屏上比 `small` 薄；`large` 用木活字印，给案名用 |
| `level?: 1 \| 2 \| 3` | 它同时是页面的标题时写 |

贴在照片下沿时加 `w-max`，不然会被挤成一字一行：`<Slip size="caption" className="absolute -bottom-5 left-1/2 w-max -translate-x-1/2" … />`。

### Tied：段末不留孤字

`<Tied text={text} />` 把每段最后两个字连同后面的标点绑在一起，紧挨着的时间、数字、外文词也一起带上，最后一行不会只剩一个字，「20:15」也不会从中间断开。正文、台词、选项、说明都用它，不要用 `text-wrap: pretty`：Safari 会把整段收窄。它是一个 `span`，可以直接放进 flex 和 grid；外面的 `p` 自己写。`Speech`、`Option`、`CardFace` 里面已经有了。

### Words 与 rowOf：名称不拆词

`<Words text={card.title} />` 用在证物、结论、地点、头衔、案名这类短名称上：只在词与词之间换行，「·」和括号跟着前面的字，不会跑到行首，「WG-88」这样的代号也不拆；地方窄得放不下一整个词时才照常断开，所以不会撑破。它只给出文字，外面的 `h2`、`span` 自己写，照样可以加 `text-wrap: balance`。正文和台词不要用它，那是 `Tied` 的事。`CardFace`、`Slip`、`Layer` 的标题里面已经有了。

词不拆开，几行就不一样长。字号或宽度按字数算的地方，用 `rowOf(name, rows)` 代替 `Math.ceil(字数 / rows)`：分成 `rows` 行、一个词也不拆时，最长的一行有几个字。

```tsx
<h2 style={{ '--letters': rowOf(card.title, rows) } as CSSProperties}><Words text={card.title} /></h2>
```

词典是浏览器自己的，和服务器上的可能不同，所以只用在 `Stage` 里面（那里只在浏览器里画）。

### Stamp：印

```tsx
<Stamp kind="untrue" animate className="absolute top-2 right-3" />
<Photo asset={assets.scenes[id]} small><Stamp chit kind="seen" className="absolute right-1 bottom-1" /></Photo>
```

| 属性 | |
|---|---|
| `kind` | `recorded` 记录在案、`untrue` 不实、`concluded` 定论、`closed` 结案、`cold` 悬案、`seen` 已勘、`sealed` 封、`rank-S`、`rank-A`、`rank-B`、`rank-C` |
| `animate?: boolean` | 现在才盖下来，带声音和震动。本来就在纸上的印不要写 |
| `chit?: boolean` | 盖在画和照片上时写：自带一小片纸，不然看不清 |
| `corner?: boolean` | 盖在纸的右下角（纸要有定位），小一号 |

大小用 `--stamp` 改，例如 `[--stamp:64px]`，写在印上或者它外面的任何一层；指的是面积相同的方印的边长。形状由案件定，长章、方章看上去一样重。

### Stubs 与 Stub：纸下沿的撕票

```tsx
<Stubs>
  <Stub label="话题" active={panel === 'topics'} fresh={news} onPress={…} />
  <Stub label="拆穿" tone="zhu" disabledReason={ready ? undefined : '先问出一句证词'} onPress={…} />
</Stubs>
```

| `Stub` 的属性 | |
|---|---|
| `label: string`、`note?: string` | 二到四个字；要解释就写在 `note` 里，也只有一行 |
| `tone?: 'plain' \| 'zhu'` | `zhu` 给不能反悔的那一个动作 |
| `active?: boolean` | 它打开的那一栏正开着：这一张折下来 |
| `fresh?: boolean` | 里面有没看过的东西，点一个朱点 |
| `disabledReason?`、`onPress()` | 不能用时朱块也不沾墨，只压出印子 |

放在 `Sheet` 的 `footer` 里，两到四张，宽度自己分。整排暂时用不上（在等回答）时写 `<Stubs dim>`。

### InkButton、BrassButton、TextButton：三种按钮

```tsx
<InkButton label="进入下一幕" note="去过的地方，以后都能再来" onPress={next} />
<InkButton hold label="按住落印" onPress={sign} />
<InkButton hold={{ ms: 1250 }} label="按住落印" sound="stamp" onCharge={phase => setDark(phase === 'held')} onPress={sign} />
<BrassButton icon="back" aria-label="返回" onPress={back} />
<TextButton label="全部记录" onPress={open} />
```

| `InkButton` 的属性 | |
|---|---|
| `label: string`、`note?: string`、`onPress()` | 和容器一样宽 |
| `hold?: boolean \| { ms }` | 要按住才算数：先是 450 毫秒的长按，再等印泥吃满，`true` 是 650 毫秒。轻点，或者没按够就松手，都会提示怎么按；键盘和读屏按一下就算。按的时候声音和震动越来越密，松手会弹回来 |
| `onCharge?(phase)` | 给跟着它一起动的东西：`touched` 手指落下，`held` 开始吃墨，`done` 吃满了，`up` 松开了。同一个词也写在按钮的 `data-press` 上 |
| `sound?: SfxName` | 做成时的声音，默认 `confirm` |
| `disabledReason?`、`ref?`、`className?` | |

- `BrassButton`：`onPress`、`active?`（亮起来）、`className?`，再加 `label`（可以带 `icon`）；或者只有 `icon`，那就必须写 `aria-label`。放在画上，自己是一块铜牌。
- `TextButton`：`label`、`onPress`、`className?`。只写在纸上。文字和左边的正文对齐，手指能点到的地方向外多 6px。
- 后两种没有 `disabledReason`：不能用时就不要出现。

### Option：几条里的一条

```tsx
<li><Option label="问那晚的灯" fresh={isNew} used={isAsked} onPress={ask} /></li>
<Option label="他换过表" chosen={picked === id} onPress={pick} />
```

| 属性 | |
|---|---|
| `label: string`、`note?: string` | `note` 是第二行：代价，或者错在哪里 |
| `chosen?: boolean` | 几条里要选一条时写，`false` 也要写：前面会有一个方框，选中的打勾 |
| `mark?: string` | 前面不放方框，写这个字：甲、乙、丙。选中的那条划红铅笔 |
| `used?: boolean` | 问过了，还能再问 |
| `struck?: boolean` | 排除了：用红铅笔划掉，不再是按钮 |
| `fresh?: boolean` | 还没看过 |
| `onPress(option)` | `option` 是按下的那个元素，要让它飞走时用 |

一条挨一条放，或者每条包一个 `<li>`，裁边和角度会自己错开。

### Rail 与 Plate：导航和铜牌

```tsx
<Rail items={[{ id: 'map', label: '地图' }, { id: 'talk', label: '问话', fresh: true }]} current="map" onGo={go} />
<Plate credibility={4} progress={0.62} status={offline ? '断线，正在重连' : undefined} onSettings={open} />
<Plate onSettings={open}>第一轮讨论</Plate>
<Plate fit onSettings={open}><PlateKey label="回去再查" onPress={back} /></Plate>
```

- `Rail`：最多五键，每键两个字。`current: null` 就一个都不亮。
- `Plate`：`credibility`（0–5）和 `progress`（0–1）一起写，或者都不写，改放 `children`。`status?` 会占掉进度的位置。信誉升降自己会响。放不下时先去掉「进度」两个字，只留刻度；`short` 里没有地方画进度。可以往下走了就写 `onProgress`：刻度尽头亮起来，整个进度是一个按钮，点了去能往下走的地方（`short` 里没有）。`fit?` 让它和上面的东西一样宽，不再和纸对齐。
- `PlateKey`：刻在铜牌左端的退路，`label`、`onPress`、`className?`。
- 前两个自己站位，直接放在 `Stage` 里面。
- 铜牌上的两样仪表也能单独用在黑铜上：`<Studs lit={2} of={4} label="还能搜两处" />` 是一排铜钉，亮几颗，一颗多大写在 `--stud` 上（默认 15px）；`<Scale at={0.4} label="…" />` 是刻度尺，指到 0–1 的哪里。

### Tabs：索引标签

```tsx
<Sheet spread label="卷宗" tabs={<Tabs label="卷宗分类" tabs={[{ id: 'evidence', label: '证物', count: 6, fresh: true }, …]} current={tab} onSelect={setTab} />}>…</Sheet>
```

放在 `Sheet` 的 `tabs` 里，会自己找到纸边：`tall` 在上沿，其余在左边。放在别处就是一横排，紧贴在纸的上面。

### Layer：弹层

```tsx
<Layer open={layers.includes('record')} title="全部记录" onClose={() => closeLayer('record')} footer={…}>…</Layer>
```

| 属性 | |
|---|---|
| `open: boolean` | 一直挂着，用它开关，才有退场 |
| `title: string`、`children` | 内容自己会滚动，不要再套 `ScrollFade` |
| `onClose()` | 关闭键、点外面、往回拉标题、Esc。返回键由导航处理，它再来改 `open` |
| `footer?` | 一直在下沿 |
| `footerBeside?: boolean` | 手机横过来时，`footer` 不在下沿，站到正文右边：给放了 `CardTray` 的弹层用，上下叠着两样都看不全 |
| `surface?: 'paper' \| 'brass'` | 读的东西用纸（默认），调的东西用黑铜 |

`tall` 从下边出来，其余从右边。焦点、`inert` 和声音都管好了，可以叠在另一个弹层上面。

自己做的弹层（例如铺满屏幕的证物特写）挂在 `useStage().overlay` 里，用 `useCover(root, onEscape)` 做同样的事：`root` 是挂上去的那个元素的 `ref`，要有 `tabIndex={-1}`；焦点要交给里面的某一处时写第三个参数。

### Toast：左上角的小纸条

```tsx
<Toast notice={notice} onDone={() => setNotice(null)} />
```

- `notice: { id, text } | null`，换 `id` 就换一张。停多久看字数，点一下就收走，两种情况都调 `onDone`。
- 整个 `Stage` 放一个，放哪里都行：它自己挂到弹层上面，读屏也念得到。
- 有 `.book-back` 的屏幕（大厅、门口、摊开的案卷）标题就在返回键下面：字条站到返回键旁边，手机横过来时站到右页上沿。
- 自己做的全屏演出放进 `Curtain`，字条就会等它演完再出来（`lib/client/feed.ts`）。

### Ticker：铜牌上的一行字

```tsx
<Ticker news={news} onDone={onDone} />
<Ticker news={{ id, text: '沈砚带大家进入第一幕' }} action={{ label: '跟上', onPress: follow }} onDone={onDone} />
```

- 说合作者的动静。从铜牌的旋钮后面抽出来，压在刻度上；没有刻度的屏幕在左上角，过场里在「跳过」旁边。这几处底下都没有按钮、标签和标题，手指点得穿。改了铜牌、标题或者左上角，跑一遍 `node scripts/e2e/news.mjs w3`。
- 只有一行，写不下的截掉。最窄的手机上放得下十三个字，带按钮的十一个，铜牌上有「翻回案卷」时九个。
- 停多久看字数，然后调 `onDone`。有 `action` 的一直留着，按钮占 44 高。

### CardFace、CardTray、CardSlot：卡片

```tsx
<CardTray cards={cards} assets={assets.evidence} selected={picked} onSelect={setPicked} max={2} filters used={tried} fresh={unseen} />
<CardFace card={card} asset={assets.evidence[card.id]} size="full" />
<CardSlot label="空位" />
```

| `CardTray` 的属性 | |
|---|---|
| `cards: CardView[]` | 按找到的先后给，不用自己排。盘里没看过的在最前，然后是证物、证词、结论，每一种都是最近的在前 |
| `selected: Id[]`、`onSelect(ids)` | 选中的卡抽出来一截 |
| `max?: number` | 默认 1：点另一张就换过去。多于 1 时卡上写次序，满了再点会说「位置满了，先放回一张」 |
| `filters?: boolean` | 下沿多四个键：全部、证物、证词、结论。满七句证词、又不止一个人说的，按下「证词」，卡片后面会竖起各人的名签，再点一次名签回到全部证词；四个键不会挪动。每一类记得自己滑到哪里 |
| `memory?: string` | 给一个名字，盘收走再拿出来，看的还是那一类、那个位置（刷新页面就忘了；有了新卡就从头看起）。名字里带上房间，例如 `` `${roomId}/board` `` |
| `assets?: Record<Id, ImageAsset>` | 证物照片，`assets.evidence` |
| `used?: Id[]`、`fresh?: Id[]` | 在这里试过的（斜着一道红铅笔，照样能选）、还没看过的（朱点） |
| `away?: boolean \| Id[]` | 现在放在别处的卡：盘里留着暗下去的一张，不抽出来，也不写次序。`true` 是选中的那几张（钉在推演板上）；还有正拿在手里的，就把编号都列出来 |
| `wall?: boolean` | 竖着立在旁边的一整栏（手机横放）：卡片一排排往下放，往下划，把给它的高度填满。证词的高由字数定，栏够宽（380px）就两张并排。要把卡拖出来就往旁边拖 |

| `CardFace` 的属性 | |
|---|---|
| `card: CardView` | `kind` 决定样子。证词的 `title` 是那句话，`brief` 是说话的人 |
| `asset?: ImageAsset` | 证物照片，没有就是一张没曝光的相纸 |
| `size: 'tray' \| 'wall' \| 'full'` | `tray` 高 `--card-h`，宽由内容定；`wall` 是它在 `<CardTray wall>` 里的样子，从那里拖出来的卡也这样写；`full` 和容器一样宽，写出全文 |
| `onPress?()` | 有它才是按钮 |
| `selected?`、`order?`、`fresh?`、`used?`、`dim?`、`disabledReason?` | `dim` 是退到暗处，和 `Paper` 的一样 |

- 竖屏有空地方时可以排成几排：`--rows` 写几就是几排（默认 1，只在 `tall` 里有用），写在盘外面的任何一层上，可以放进 `@media (min-height: …)`。先从上往下排，再往右，新的都在眼前。
- 盘里没有卡时也保持原来的高度，上面的东西不会跳。只有名签竖起来时高一点：平板 18px，手机 12px，横放时 16px。
- 放不下时，盘边总是压在一张卡上，露出三分之一到三分之二：前几张为此会各宽一点，好让人看出后面还有。盘的宽度变了，选中的那张自己回到眼前。
- 放在纸里（`Layer` 的 `footer`）时，盘底是纸上刻出来的一道槽，不是黑的。
- 盘先出来，卡片晚一次渲染才落进去。要量某一张卡在哪里，等用到的时候再量。
- 证词 50 字以内在盘里总是全文，不管屏幕多小、字号多大（现有案件里最长 48 字）：卡有多高就排几行，宽度跟着字数走，最宽和盘一样宽。更长的在矮手机上以省略号收尾，全文在 `full` 上看。
- 从盘里拖出来的那张，外面的盒子和盘的 `.tray-cards` 一样宽（`container-type: inline-size`），再把 `--card-least` 写成它在盘里的宽，手里的就和盘里的一模一样。
- 每张卡片的外层都写着 `data-card="<卡片 id>"`，可以靠它认出手指下是哪一张（推演板和机器人都在用）。
- 卡片放在盘外面时，最宽不超过最近的 `container-type` 容器。纸上沿要让出地方（例如给图钉）时，把卡上的 `--card-room` 改成正文能用的高度（如 `calc(var(--card-h) - 68px)`），行数和宽度会自己算；容器太窄、卡宽不起来时，正文会用满能用的行，还放不下才以省略号收尾。
- `CardSlot` 是粉笔画的空位，和盘里的一张证物一样大，只有 `label`。

### Photo、Pin、Cord：照片、图钉、绳子

```tsx
<div className="relative">
  <Photo asset={assets.evidence[id]} tilt={-2} className="w-60" />
  <Pin ref={pin} className="top-2 left-1/2" />
</div>
<Cord from={pin} to={eyelet} taut={pulling} />
```

| `Photo` 的属性 | |
|---|---|
| `asset?: ImageAsset` | 没有，或者还没下载到，就是一张没曝光的相纸 |
| `tilt?: number` | 歪几度 |
| `tone?: 'color' \| 'print'` | `print` 是档案上的网点印刷 |
| `small?: boolean` | 用半尺寸的图：列表、地图、卡片盘 |
| `dim?: boolean` | 隐在暗处：还没去过，或者正在看另一张 |
| `sealed?: boolean` | 用绳子捆住，贴了封条：现在还不能去 |
| `children?` | 盖在照片上的印 |

- `Photo` 的高跟着图片走；要别的比例，在 `className` 上写 `aspect-[4/3]` 或者高度。白边的宽写在 `--border` 上（默认 6px）。照片只是给人看的，读屏读不到，它是什么要在旁边写出来。
- `Pin` 是 `absolute` 的，`left`、`top` 指钉帽的正中。紧跟在 `CardFace` 后面时，卡上的铜眼会让开。
- `Cord` 的两头是两个 `ref`，系在元素正中：绕在 `Pin` 上，或者穿进铜眼。写在两个元素的**后面**，放在没有旋转的祖先里。两头移动、换布局它都会跟上；`taut` 是拉直。

### Portrait：证件照

```tsx
<Portrait sprites={assets.sprites[id]} name={name} tilt={-2} className="w-24" />
<Portrait painting={assets.victim} className="w-14 [--border:3px]" />
```

一个人的头像，白边，灰布背景，和容器一样宽。名单、档案、地图、呈文上都用这一个。

| 属性 | |
|---|---|
| `sprites?: SpriteSet` | `CaseAssets.sprites[id]`，没有就是逆光的人影 |
| `painting?: ImageAsset` | 用一幅画代替：死者没有立绘 |
| `name?: string` | 印在照片下沿的白边上 |
| `tilt?: number`、`dim?: boolean` | 同 `Photo` |
| `initial?: string` | 没有图片时印这一个木活字，给可能一张图都没有的案件用（玩家带来的剧本） |
| `className?` | 宽度；白边写在 `--border` 上（默认 4px），比例写在 `--shape` 上（默认 `5 / 6`） |

### Stitches：装订线

`<Stitches broken={2} />` 放进 `Sheet` 的 `binding`。固定五针，从上往下断，最多断四针，看不出一共有几句谎话。单独用时，父元素要有确定的高度。

### Spot 与 Dab：可疑处和朱点

```tsx
<button aria-label="挂钟，看过了" className="absolute" style={{ left: '42%', top: '63%', width: '9%', height: '12%' }} onClick={look}>
  <Spot state="seen" number={3} glint={glints} lit={lampUp} />
</button>
```

- `Spot` 只是看得见的部分，填满它所在的按钮；位置、点按和读屏的名字由屏幕给。
- `state`：`hidden` 什么也没有，`glint` 每加一就闪一下；`seen` 画一个红圈；`taken` 立一块号牌，写着 `number`（1–10 写成壹、贰……）。`lit?` 是有灯照着，或者设置了常亮。
- `<Dab />` 点在 `relative` 盒子的右上角，`className` 可以挪地方。带 `fresh` 的组件已经有了，自己写的才需要。

### Field、LockWheels、Wheels：写字的地方

```tsx
<Field label="落款" value={name} onChange={setName} placeholder="你的称呼" maxLength={12} />
<Field label="自由提问" hideLabel value={text} onChange={setText} submitLabel="问" onSubmit={ask} busy={waiting} />
<LockWheels value={code} onChange={setCode} onSubmit={join} busy={looking} />
```

- `Field`：写了 `onSubmit` 和 `submitLabel`，行尾才有按钮，回车也算。空着不会交；`busy` 时再交会说「正在等上一句的回答」。剩不到十个字开始报数。
- `LockWheels`：五位房间码。粘贴整段邀请也能找出码来，输入法拼到一半不会打断。只有五位齐了才调 `onSubmit(code)`。宽度由屏幕给，至少 246px；窄于 324px 时「房间码」三个字让位，空着的轮子上改写「输入房间码」。
- `<Wheels code="KQ7M2" />`：只给人看的房间码，还是那排轮子。轮子多高写在 `--wheel` 上（默认 48px），字多大写在 `--letter` 上；M、W 太宽，自己会收窄。

### KeyRow、Switch、Slider：设置里的三样

```tsx
<KeyRow label="字号" options={[{ value: 1, label: '标准' }, { value: 1.15, label: '大' }]} value={scale} onChange={setScale} />
<Switch label="减少动态" note="东西直接到位，不滑不晃" on={calm} onChange={setCalm} />
<Slider label="音乐" value={0.6} onChange={setMusic} />
```

都是画在黑铜上的，放进 `surface="brass"` 的 `Layer`。`KeyRow` 适合二到五个短词；`Slider` 是 0–1，每格 0.05；手指竖着划过它时算滚动，值不会变。

### Shelf 与 Volume：书架和线装书

```tsx
<Shelf volumes={cases.map(({ id, theme, title, keyart, bestRank }) => ({ id, theme, title, art: keyart, rank: bestRank }))} current={index} onTurn={setIndex} />
<Volume theme="tang" title={title} art={keyart} turn="facing" />
```

- `Shelf` 铺满最近的定位祖先。`current` 是第几本，拨、点旁边的一本、按方向键都会调 `onTurn(index)`。两边露出多少写在外面一层的 `--peek` 上（默认 44px）。
- 盖在书架上、又不是控件的东西要写 `pointer-events-none`，否则从那里起手的滑动会丢。
- `<Spine />` 是线装的书脊，贴在所在盒子的右缘，有几处自己做的封面在用；多宽写在 `--spine` 上（默认 34px）。
- `Volume` 填满容器，自带案件的材质，不受外面的 `theme` 影响。`turn: 'left' | 'facing' | 'right'`：正面只有画，两侧能看见题签；有 `rank` 就盖上结案印。写了 `onPress` 才能点。`standIn` 给叠在另一本同样的书上面、要替它动起来的那本：画没解码好之前先不露面，不会闪出一团底色。

### 小零件

- `<Icon name="lens" />`：`settings` `lamp` `lens` `pencil` `seal` `back` `next` `lock` `close` `check` `share`。颜色跟着文字，在 `.brass` 里自动带刻痕。只是装饰，按钮的名字要另外写。
- `feedback(sound, buzz = 'tap')`：声音名在 `lib/client/audio.ts`，震动是 `tap`、`success`、`warning`、`heavy`。
- 文字用的类：`.woodtype` 木活字，给大标题；`.printed` 表格上印好的红色小字；`.ruled` 每行底下有横线，配 `text-say`；`.kept` 红铅笔划线，记下来的证词；`.struck` 红铅笔划掉，写在 `<s>` 上。
- `.dashed`：表格上留出来的空框，等着贴照片、盖印、放证物；颜色用 `--dash` 改。不要用虚线边框，Safari 会漏画其中两条边。
- 表面用的类：`.brass` 黑铜，`.brass brass-bright` 磨亮的铜，`.eyelet` 铜眼（`absolute`）。

### 改材质

`public/ui/` 里的图（`stage/` 和画出来的四张推演板 `board.webp` 除外）和 `components/kit/` 里的 `cuts.css`、`icons.json`、`stamps.json` 都是生成的，不要手改：

```bash
node scripts/assets/ui/build.mjs               # 全部
node scripts/assets/ui/build.mjs paper stamps  # 只做这几样，名字写错会列出可选的
```

四个案件的差别全在 `components/kit/themes.css` 的变量里。加一个案件的材质，就在那里加一段，再到脚本里加一套颜色。

## 舞台

都要放在 `<Stage theme>` 里面。示例里的 `assets` 是 `CaseAssets`。陈列页 `/dev/stage` 可以单独看每一段，也可以放慢。

对全部组件都成立的事：

- `Art`、`ScenePan`、`Sprite`、`LampBeam` 自己铺满最近的定位祖先（`absolute inset-0`），外面给它一个有大小的 `relative` 盒子就行。
- 画、灯、人物是装饰，读屏读不到。地名、人名要另外写出来。
- `Speech`、`Tear`、`CinemaFrame` 自带声音和震动，不要再放一遍。其余几个没有声音。
- 减少动态时直接到终态，屏幕不用判断。
- 图片没到、到不了，组件自己有交代：先是占位色，人物换成主题的人影，拆穿改成不撕纸的一版。没取到的图（`Photo` 也一样）自己再取几次，间隔越来越长；网一恢复又从头来过，到了就换上。

### Art：一张铺满的画

```tsx
<Art asset={assets.scenes[id]} />
<Art asset={assets.scenes[id]} blur dim={0.45} />   // 人物背后的虚景，再压暗一些
```

| 属性 | |
|---|---|
| `asset: ImageAsset` | 换一张就交叉淡化，所以**不要**给它写 `key` |
| `blur?: boolean` | 用小图 `asset.blur` 画成柔和的底，不做实时模糊 |
| `dim?: number` | 0–1，压上多少夜色 |
| `className?` | |

窄屏上对准画自己的 `asset.focusX`。

### ScenePan：可以拖着看的场景

```tsx
<ScenePan key={sceneId} asset={assets.scenes[sceneId]} sight={[6, 89]} autoPan={firstVisit} onMiss={({ x, y }) => …} onLight={setLit}>
  <button className="absolute" style={{ left: '42%', top: '63%' }} onClick={…} aria-label="挂钟" />
</ScenePan>
```

| 属性 | |
|---|---|
| `asset: ImageAsset` | 换一处地方要换 `key`，新画从自己的 `focusX` 开始 |
| `children?` | 用百分比的 `left`、`top`（和 `width`、`height`）放在画上，跟着画走 |
| `sight?: [from, to]` | 要找的东西从画的百分之几到百分之几：放得下就全停在眼前，至少不停在导航后面。进屋以后才知道的，知道了镜头再滑过去 |
| `autoPan?: boolean` | 进场时镜头自己走一趟：横着，或者（手机横放时）从顶上下来。手一碰就停在当场 |
| `onMiss?(at, picture)` | 点在子元素以外。`at` 是画上的百分比，`picture` 是画的像素宽高，用来算离得多近 |
| `onLight?(lit)` | 给了它，长按就会提灯：四周暗下去，光跟着手指。按下和松开各调一次 |

- 只为好看的子元素要写 `pointer-events: none`，否则点在上面算点到了它，不会触发 `onMiss`。子元素自己的 `onClick` 不必拦截冒泡。
- 没人碰过时，它按 `sight` 自己站位；拖过以后就停在玩家看的地方，转了屏也一样。
- 画比屏幕多拖得出一截，被导航挡住的左缘能整个露出来；手机横放时画直接从导航右边开始。所以画的左边不在滚动区的 0：要换算屏幕位置就加上 `.scene-picture` 的 `offsetLeft`。
- 提灯时根元素带 `data-lit`，子元素画在黑暗之上，可以用 `[data-lit] .我的点` 让它们亮起来。

### Sprite：站着的人

```tsx
<Sprite sprites={assets.sprites[id]} emotion={emotion} speaking={talking} align="aside" />          // 问话，旁边有纸
<Sprite sprites={assets.sprites[id]} crop="face" small />                                           // 证件照、名单
<Sprite sprites={assets.sprites[id]} crop={layout === 'tall' ? 'half' : 'full'} dim={0.6} small />  // 列队
```

| 属性 | |
|---|---|
| `sprites?: SpriteSet` | 没有就是逆光的人影，衣着随主题 |
| `emotion?: Emotion` | 默认 `neutral`。缺哪个表情就用 `neutral` 的画，身体动作照旧（受惊、发怒、崩溃各有一下） |
| `crop?: 'full' \| 'half' \| 'face'` | 全身、到腰、只有脸，默认 `half`。后两种在容器边上裁断 |
| `align?: 'center' \| 'aside'` | `aside` 给 `Sheet` 让出位置 |
| `dim?: number` | 0–1，隐在暗处多少。要从暗里慢慢亮起来，就一直传着，亮的时候传 `0` |
| `lit?: boolean` | 站在一个按钮里：手指按住、键盘选中时，灯光落到这个人身上（`dim` 暂时归零） |
| `speaking?: boolean` | 略微前倾 |
| `small?: boolean` | 一群人里的一个：用半尺寸的图，自己不呼吸。`half` 会比格子宽、比格子低一截，前排挡住后排，像合影；格子不要裁切 |
| `className?` | |

- 换人要换 `key`，换表情不要换。
- 屏幕可以在 `className` 上改这几个变量：`--head-at` 头的水平位置（默认 `50cqw`），`--fade` 换表情的时间；几个人自己排位时，在 `.sprite-layer` 上改 `--h`（身高）和 `--top`。
- `spriteFor(theme, sprites, emotion)` 返回最合适的那张 `ImageAsset`，用在 `Tear` 和预加载上。
- `isFigureAt(figure, x, y)`：窗口上的这一点是不是这个人，而不是图上空着的地方。几个人前后错开站时，点到了谁要这样问：从最前面的人往后，第一个答 `true` 的就是。`figure` 是 `Sprite`，或者装着它的盒子；图还没到时答 `false`。

### Speech：对白

```tsx
const speech = useRef<SpeechHandle>(null);
<div onClick={() => speech.current?.next()}><Sprite … /></div>
<Sheet label="笔录">
  <Speech key={exchange.id} ref={speech} lines={exchange.lines} onLine={line => setEmotion(line.emotion)} onDone={close} />
</Sheet>
```

| 属性 | |
|---|---|
| `lines: DialogueLine[]` | 另一段对话要换 `key`。同一段里可以往后加句子，最后一句可以变长（流式回答） |
| `onLine?(line, index)` | 开始说这一句：换表情、换名字 |
| `onRecord?(statement)` | 这一句写完，正在盖「记录在案」；给的是证词的编号 |
| `onDone()` | 最后一句读完并点掉 |
| `pending?: boolean` | 后面还有：最后一句暂时点不掉 |
| `plain?: boolean` | 句首不写「问」「答」 |
| `roomy?: boolean` | 一开始就给最长的一句留好地方，纸不会跟着句子忽高忽低。`tall` 里总是这样 |
| `ref?: Ref<SpeechHandle>`、`className?` | `next()` 等于点一下文字，用在点人物也算数的地方 |

- 点一下写完整句，再点下一句，长按快进；带 `records` 的句子写完会划红线、盖「记录在案」。
- 放在能滚动的纸（`Sheet`、`ScrollFade`）里，纸会跟着笔走；一句超过一页时，点一下先翻页。
- `lines` 为空就什么也不画，也**不会**调用 `onDone`：没有话可说时由屏幕自己往下走。
- 有录音的句子（`DialogueLine.voice`）自己念出来，这一句不放打字声；快进时不念。

### Tear 与 preloadTear：拆穿

```tsx
useEffect(() => { preloadTear(theme).catch(() => {}); }, [theme]);   // 问话一开始就调

<Tear
  statement={statement.title} card={card} asset={assets.evidence[card.id]}
  sprite={spriteFor(theme, assets.sprites[id], 'shock')} backdrop={assets.scenes[homeSceneId]}
  breaks={2} credibility={{ from: 4, to: 5 }} onDone={leave}
/>
```

| 属性 | |
|---|---|
| `statement: string` | 说谎的那句。60 字以内在所有屏幕上都完整显示，再长会以省略号收尾 |
| `card: CardView`、`asset?: ImageAsset` | 击破它的卡，和卡上的照片 |
| `sprite?: ImageAsset` | 纸后面的脸，默认是主题的人影 |
| `backdrop?: ImageAsset` | 脸背后的虚景 |
| `breaks?: number` | 这个人第几次被拆穿，连同这一次 |
| `credibility?: { from, to }` | 不给就没有铜牌；两个数可以一样 |
| `onDone()` | 玩家看完点掉：这时把它拿走 |

- 它盖住整个屏幕和已经打开的弹层，自己管焦点。点一下直接到最后一幕，刚出现就点也算数；再点一下结束。它不会自己退场。
- 图片四秒没到，或者玩家等不及先点了，就只盖「不实」、不撕纸，`onDone` 照常。

### CinemaFrame：两幕之间的过场

```tsx
<CinemaFrame title="第二幕" beats={beats} onDone={next} />
```

- `title?`：先在黑底上打出幕名。永远一行，字多就小一些。
- `beats: CinemaBeat[]`：`{ text, speaker?, picture?, figure?, voice? }`。`picture` 不写就留着上一张，`null` 是黑场；`figure` 是画里站着的人 `{ sprites?, emotion? }`。
- `onDone()`：放完或跳过之后。点一下下一句，长按快进，右上角有「跳过」。
- 每一句都整句看得见。下面的黑幅按这一场最长的一句留好高度，不会一句一跳；屏幕小、字又大时先让画变矮，还不够，那一句自己降一档字号。箭头和「跳过」各有自己的位置，不会压着字。剧本不用为它限制字数。

### Lamp 与 LampBeam：灯

```tsx
<Lamp level={2} size={150} />                       // 按案子换灯：煤油灯、绢灯、绿罩灯、乳白罩灯
<Lamp busy size={56} label="正在核对" />             // 等待：火苗在跳
<Lamp scenic size="100%" className="absolute …" />  // 画面里的一件东西
<LampBeam active={lit} x={x} y={y} />               // 四周暗下去，x、y 处有光
```

- `Lamp`：`level?: 0 | 1 | 2 | 3`（默认 3，变化时自己点燃、压暗、冒烟）、`size?: number | string`（高度，默认 160）、`busy?`、`label?`（旁边没有字说明它时才写）、`className?`。`scenic?` 在灯是画面里的一件东西、不是字旁边的记号时写：绢灯没有底座，会从画面上沿用一根长绳挂下来，其余三盏照旧立着。
- `LampBeam`：`active: boolean`、`x`、`y`（容器内的像素，数字或 `MotionValue`；跟手时传 `MotionValue`，不会反复渲染）。放在 `ScenePan` 里时，光圈内会把画里暗处照亮；放在别处只有光斑和四周的黑。

### Curtain：自己做一段全屏演出时用

```tsx
<Curtain><section className="absolute inset-0">…<button data-next onClick={next}>继续</button></section></Curtain>
```

挂上时，屏幕和弹层都够不着，焦点交给带 `data-next` 的按钮；拿走时焦点回到原处。`Tear`、`CinemaFrame` 已经包在里面。

### 小工具

- `bringIntoView(element, behavior, to)`：滚到看得见。`behavior` 默认 `instant`，写 `smooth` 时减少动态会自己改成直接到位；`to` 默认 `nearest`（够看就停，比纸还高就停在开头），还有 `start`、`center`。只滚动那张纸，横竖都行，不要用 `scrollIntoView`：它会把整个屏幕也推上去。滚到半路上面的东西变矮了，它照样滚到位；自己写平滑的 `scrollTo` 时，那张纸要加 `overflow-anchor: none`，不然 Safari 会停在半路。
- `isReadToTheEnd(element)`、`readOn(element)`：这一段看完了没有，翻到下一截。
- `leaveAtTop`：写在换页内容的 `ref` 上，下一页从头开始。
- `takeFocus(element)`：新的一段内容出来时调，原来有焦点的东西走了或者够不着了，键盘就从这里接着走。元素要有 `tabIndex={-1}`。
- `spring(at, speed, goal, { stiffness, damping }, elapsed)`：脚本逐帧带着走的弹簧，返回新的位置和速度。
- `useTypewriter`：`Speech` 用的逐字节奏，用在不是对白的地方。
- `useSecondTake(src)`：自己画的图片（不是 `Photo`、`Art`、`Sprite`）也要能自己再取。取失败时调 `onLost()`，`isLost` 期间别把破图露出来；取到以后 `take` 变一个数，把它写成 `<img>` 的 `key`，或者放进加载它的那个 effect 的依赖。
- `useControl(onPress, disabledReason)`：自己写的按钮要有 `disabledReason` 的行为时，把它摊开在 `<button>` 上。
