# 开发模块化改良计划开发与验证

- [产品设计](../DESIGN.md)：定位、目标体验、边界与成功标准。
- [使用说明](../README.zh.md) · [English README](../README.md)：插件安装、工作区路径配置及来源切换入口。
- [已安装列表搜索](#已安装列表搜索)说明检索范围、状态判定与临时展开。
- [单项启停](#单项启停)：原生开关的状态来源、权限和刷新范围。
- [插件集合与三段式开关](#插件集合与三段式开关)：集合存储、批量执行和面板交互契约。

## 定位与边界

- `@miorin/dsh-atlas-dev` 专为插件开发者与维护者设计，不纳入任何模块化改良计划聚合包（也不纳入 `dsh-atlas-atlas`）。
- 「开发」通过 `plugins.tab` 注册，ID 为 `dsh-atlas-dev`，顺序值为 `-800`，保留用户选择的默认页签。
  插件自带[页签排序适配](../src/client/tab-order.tsx)，与搜索、模块插件共用 `shell.overlay` 的一个位置。
  单独启用时，「开发」仍排在「已安装」之前。
  该页签与 `plugins.bundle.config` 的 `page` 视图共用 `DevPanel`。
  [通用页签组件](../src/client/plugin-tab.tsx)负责注册页签和渲染纯文字标题。
  插件自身的详情入口保留在「已安装」。
  页签内打开插件包详情时使用宿主传入的 `openPackage`，让返回操作回到来源页签。
  「模块」页签也将此回调传给 `dsh-atlas-dev.manager-shortcut`，原生详情页上的入口沿用 `pluginNavigation.openBundle`。
- Host `Config` 仅持久化 `localWorkspaceDir`（默认 `''`），
  启用或停用 `@miorin/dsh-atlas-dev` 本身即对应全局本地开发开关；停用时自动卸载所有详情页 slot 与路由。
  插件集合是独立的用户数据，通过宿主 `storageDomain` 按 profile 保存，不进入 `Config`；停用插件不会主动清空它。
- 插件仅保护自身 `@miorin/dsh-atlas-dev`，因此可以切换 `@miorin/dsh-atlas-atlas`、
  各 `dsh.aggregate` 聚合包及普通独立插件包的来源。

## 无状态切换与 Overlay 组装

Host 通过受浏览器会话鉴权的 `POST /api/dsh-atlas-local-dev` 路由提供 `overview`、`inspect`、
`switch` 与 `switch-member` 四个动作：

- **无状态单一事实源**：直接读取 DSH 的 `BundleInfo.source`（`link:` 判定为 `local`，
  registry 判定为 `npm`）及已安装聚合包 `node_modules/<member>` 软链真实路径判定当前状态，不在磁盘写入 `state.json`。
- **切换到本地（`mode: 'local'`）与陈旧 overlay 重建**：
  - 独立插件包直接链接 `link:<localWorkspaceDir>/<basename>`；
  - 聚合包在全部成员均已本地检出时，在 `<dshHome>/dsh-atlas-local-dev/overlays/<profile>/<safePkg>/overlay-*` 合成
    全本地 overlay（置于 `profiles/` 目录外以便 DSH 运行时重定位热更新目录）；若部分成员仅存在于聚合包自带依赖中，
    也可先直接链接 `link:<localWorkspaceDir>/<basename>`，随后再用 **全部切到本地** 升级为全本地 overlay。
  - 当托管 overlay 处于本地模式时，`isOverlayStale` 比对已安装 overlay 与工作区检出的顶层清单（`version`、
    `engines`、`peerDependencies`、`exports`、`dsh.aggregate`、`dsh.client`、`dsh.bundle.platforms`）、
    构建入口文件字节（`index.js` / `client.js`）以及宿主 `BundleInfo.error`。
    任一项漂移或报错即标记 `overlayStale: true` 并开放 `canSwitchToLocal`，
    在总览页（含顶部「重建陈旧快照」批量按钮）与详情页顶部/分区支持原地重建并回收旧目录。
- **上级本地门控的逐成员切换（`switch-member`）**：仅当聚合包本身处于 `local` 模式时开放；
  将单个成员切到 `local` 会合成混合 overlay（本地成员链向 `<localWorkspaceDir>/<member>`，
  其余 `npm` 成员链向 `<localWorkspaceDir>/<basename>/node_modules` 中的随包依赖）；
  当全部成员切回 `npm` 时自动退回直接链接 `link:<localWorkspaceDir>/<basename>` 并回收旧 overlay。
- **切回 npm（`mode: 'npm'`）**：先按当前运行的 DSH 版本查询宿主配置的注册表列表，
  优先解析兼容的 `dsh-<版本线>` dist-tag 或声明匹配 `engines.dsh` 的活跃 tag；
  若已成功读到注册表 packument 且确认不存在兼容当前 DSH 版本的发布包，则在卸载本地包之前直接拒绝切换以保住原安装。
  有可用目标（或离线回退至包名）时再执行移除与重装（保留原 `enabled` 状态；不需要先配置 `localWorkspaceDir`），
  成功后保留当前进程用到的旧 overlay 直至再次切换回本地或 DSH 重启时清理；失败时尽最大努力恢复原安装，
  若旧 overlay 本身已被当前 DSH 拒绝则在工作区可用时重建兼容 overlay 兜底。
- **详情页联动**：全局 `plugins.detail.actions` 使用原生分段控件，
  覆盖可管理的 `bundle` 与可匹配的聚合成员 `row`，不按插件系列筛选。
  父包处于 npm 模式时，成员只显示来源并提示先切换父包。
  `plugins.detail.badge`、顶部控件与 `plugins.detail.section` 共用切换状态，底部保留成员管理和状态提示。
  三个插槽均以 `@miorin/dsh-atlas-dev` 注册，详情徽章仍与 `@miorin/dsh-local-plugin-reload` 联动。
- **运行期退槽与长帧显影**：由 `src/client/plugin-catalog.ts` 与 `src/client/runtime-diagnostics.ts` 按
  「原始采集 → 已安装目录归属 → 纯投影与确认水位」三层解耦实现，仅依赖公开的 `ctx.slots.onEntryError()`、
  `ctx.slots.snapshot()`、可选 `ctx.get('modules')`（含 `importError()` 与 `entries.state` 激活失败及热
  重载订阅）与被动 `PerformanceObserver`（`long-animation-frame`），全部监听均在 `ctx.effect` 内启停。
  退槽快照与崩溃事件按 `SlotCore` 唯一槽位主键 `(slot, key, id, priority)` 一对一关联，
  并通过运行期已安装 bundle / 模块清单将压缩 `registrant`、无作用域 `id` 或 `locale` 还原为规范包名与所属可跳转 bundle；
  「清除」动作推进确认水位（详情页仅确认当前插件，面板确认全部），
  不会抹除堆栈证据或重新弹出已关闭的 `shell.overlay` 浮标，新故障或恢复后复发会自动重现。
  单包 15 秒内累计 ≥ 3 次 ≥ 100 ms 的阻塞帧仅在脚本 URL 可明确归因到单包时（如懒加载分片或客户端 HMR 单独
  热替换后的脚本；启动期多插件 combo 脚本 `/plugins/??...` 刻意跳过以避免误伤邻居）在面板与详情页提示，不弹全局胶囊。

## 已安装列表搜索

[开发面板](../src/client/index.tsx)在工作区路径与已安装列表之间渲染[搜索框和筛选按钮](../src/client/bundle-search.tsx)。
[搜索索引](../src/lib/bundle-search.ts)以来源总览的包和成员为准，沿用现有 `listBundles` 与 `listPlugins` 的结果。
输入关键词、点选筛选条件和展开结果都在客户端完成，不额外读取清单。

- [匹配逻辑](../src/lib/search-match.ts)、[高亮和命中依据](../src/client/search-evidence.tsx)及
  [筛选按钮](../src/client/search-filters.tsx)沿用工作区 `tools/dsh-plugin-ts` 的模块页模板，随开发插件独立打包。
  开发插件的[状态列表](../src/lib/search-state.ts)只包含「全部」「已启用」「已停用」。
- 整包使用包开关。父包停用时子插件也视为停用。
  父包开启但读取不到行状态时，该子插件只出现在「全部」，按状态筛选时提示信息不全。
  匹配包名或包标题后，其余关键词和状态须落在同一行。
  同一源码对应多行时，展示命中行并按源码计一次，开关仍按完整清单判定。
- 搜索结果的展开状态独立保存。来源比例使用完整成员清单。
  筛选期间收起批量重建入口，部分成员命中时也收起整包切到本地的快捷操作。
  清空关键词并回到「全部」后恢复原来的展开状态和批量操作。

## 单项启停

「开发」页签和本插件详情页共用 `DevPanel`。
面板通过 [共享开关](../src/client/plugin-switches.tsx) 展示状态点、状态文字和 DSH 原生 `Switch`。
整包看 `BundleInfo.enabled`，子插件通过所属包的 `rowId` 找到当前 `entryId`，再从 `PluginInfo` 读取启用状态和运行阶段。
面板随包列表读取 `listPlugins()`，失去读取权限或读取失败时清空插件列表。
清单请求失败时，面板或已打开的集合编辑器提供重试入口。
重试只刷新状态，不重复写入。

- 来源列表按 `moduleName` 的包名归属匹配聚合成员，多个插件行共用一个仓库时仍可换来源，无法据此代选一行启停。
  其他包的原生详情页复用成员列表时只传入来源控件。
- 集合大纲与编辑器按集合成员的包名和行 ID 定位。关闭所属包后，子插件只显示已关闭。
  缺少写权限时禁用相应开关。自身、被阻止或已失效的集合成员保留原提示。
  无从确认当前入口时不提供开关。
- 单项操作直接调用 `pluginManager.setBundleEnabled` 或 `setPluginEnabled`，
  同一面板内与来源切换、集合写入和批量操作互斥。
  操作结束后重新读取包、插件和集合快照，即使没有收到 `plugin-manager/changed` 也会刷新。
  失败、需要重启或被覆盖等结果通过原生 `Toast` 提示。

## 插件集合与三段式开关

### 数据与存储

- 集合类型和请求解析在 `src/lib/collection-types.ts`。一条集合记录只包含 `id`、名称、成员、修订号与创建时间；
  成员是整包 `bundle`（包名）或插件行 `row`（包名 + patch 行 id），不持久化运行时 `entryId`、模块名或标题。
- `src/lib/collection-store.ts` 在 `storageDomain` 中打开领域 `atlas_dev_collections`（版本 1、`per-record`、
  `collections` 表）；记录在读入时重新校验，不能解析的旧记录使领域打开失败并让面板提示存储不可用，不自动删除集合。
  `storageDomain` 不可用时来源切换照常工作，集合区只显示说明。
- 集合只保存成员关系；当前开关状态由 `listBundles()` 与 `listPlugins()` 即时推导。
  可用成员全部开启、全部关闭或混合时，分别返回 `on`、`off`、`mixed`；没有可用成员时为 `empty`。
  失效成员和只读、自保护成员单独计数，不参与开关状态判定。
- `src/lib/collection-visibility.ts` 复用 `@deepseek-ai/dsh-official-bundles` 公开导出的 `HIDDEN_BUNDLES`。
  构建时将名单分别内联到 Host 模块和客户端。
  按所属包名判断整包及包内所有行，普通包中同名的行不受影响。
  Host 从目录中排除隐藏包，拒绝新增隐藏目标。
  旧记录仍按原格式读取，保存时按原位置补回保留项，再校验 200 项上限。
- 集合可以重叠。实际状态始终只有 DSH 的 profile 状态一份；另一个集合或原生插件页改动成员后，集合状态随下次读取变化，
  后执行的集合命令覆盖先执行的结果。

### 批量命令与并发

- Host 路由 `/api/dsh-atlas-dev/collections` 与来源切换路由一样经 `connection.fetch` 的 owner 准入注册，
  请求体上限 256 KiB，动作为 `snapshot`、`operation`、`save`、`delete` 与 `toggle`。
  `save`/`delete` 校验修订号；失效修订返回 `conflict`，避免覆盖另一窗口的修改。
- `src/lib/collection-service.ts` 负责计划与执行。
  `toggle` 先按集合和 `pluginManager` 的当前状态构造每一步：开启时先选中所属包未开启的行成员所需的前置包，
  再开启整包成员，最后重新解析并开启行成员；关闭时先停用行成员，再取消整包成员。
  已经达到目标或明确不可用的项直接记为 `unchanged`/`skipped`。
- 执行只调用 `pluginManager.setBundleEnabled` 与 `setPluginEnabled`，不是原生事务：
  某项出现错误或返回 `application: 'failed'` 时停止后续步骤，保留已完成部分，剩余项记为 `not-run`；
  `restart-required`、`overridden` 作为各自的成员结果返回，不折算成普通成功，也不自动重启 DSH。
  同一目标重试会跳过已达标项。
- Host 在内存中保留最近一次操作及其逐步结果，`operation` 供客户端轮询。
  `src/lib/operation-gate.ts` 让来源切换、集合批量与集合保存/删除互斥，忙时返回 `busy`。
  进程重启后面板重新读取实际状态；集合数据仍在 `storageDomain` 中。
- 集合不能以 `@miorin/dsh-atlas-dev` 自身为成员；目录也不列出该包，解析为自保护原因 `self`。
  DSH 标记 `management-required` 或 `unaddressable` 的包、行以及已卸载的包或已移除的行以对应原因跳过，成员保留。
- 旧集合中的隐藏成员以 `blocked` 和原因 `hidden` 标记。
  批量命令记录 `skipped`，不会为它们开启前置包。
  面板单独说明保留数量，进度和未生效提示都排除这类预期跳过的成员。

### 面板交互

- `src/client/collections.tsx` 在共用的开发面板末尾渲染「插件集合」区域，集合及其编辑器始终使用完整清单。
  `src/client/collections-api.ts` 复用 `src/client/transport.ts` 的 owner 路由请求。
- 集合行沿用已安装插件包行的外观。36px 图标框内固定排成 2×2 四格，按成员顺序显示图标并跳过重复图案。
  空位、缺失或加载失败的图标使用 DSH 原生 `PluginArtworkDefault` 补齐。
  占位图标不参与 `开启数/总数` 计数。
  点击图标或名称展开成员大纲，在成员状态旁可[单独启停](#单项启停)。
- `src/client/collection-switch.tsx` 实现三段式开关。
  轨道、滑块、配色、焦点环与禁用透明度照搬原生 `Switch`，轨道加宽一档并在中点放一个停靠点，
  品牌色填充随滑块增长，部分开启时滑块带原生 `Checkbox` 的半选短横。
  控件是一个 `role="checkbox"` 的焦点点，部分开启报告 `aria-checked="mixed"`；规则如下：
  - 点按：部分开启时朝所点的半边执行，端点处切到另一端；空格与回车把全开切为全关，其余切为全开。
  - 拖动：超过 3px 才算拖动；从中点出发至少拉动 6px 才按方向执行，从端点出发按松手时较近的一端执行。
    拖动结束后 300ms 内的点击属于这次拖动，不再单独计数。
  - 键盘：ArrowLeft/Home 选择全关，ArrowRight/End 选择全开。
  - 目标与当前端点相同、集合为空或控件禁用时不发起操作。
  - 请求中：滑块停在目标位置直到快照更新；该开关改用 `aria-disabled` 并忽略输入，保留键盘焦点，其余开关与编辑入口禁用。
- 编辑器使用原生 `Modal`，列表在独立区域滚动。
  选择器和已存集合共用成员信息，显示本地化标题、完整包名或行 ID。
  子插件优先使用自己的图标，缺失时依次使用所属包图标和系统默认图标。
  标题已经是标识时只显示一次。`PickerChoice` 将选择区域呈现为带 `aria-pressed` 的按钮，点击、回车和空格均可选择或取消。
  启停开关和展开按钮与选择按钮并列，单项启停保留搜索、勾选、展开状态和撤销记录。
  选中行显示勾号和底色。整包计一项，展开后提示子插件已包含在内。
  单选子插件时，所属包显示 `已选/总数` 和 `mixed` 状态。
  已选总数包含草稿中所有可编辑的已选成员，不随搜索结果增减。
  名称、模块名和行 ID 都参与筛选。仅命中子插件时自动展开所属包，用户仍可收起。
  独立插件的单一根行只在单独命中或已加入集合时展开供选择。
- 右上角的计数按钮切换「只看已选」。打开后使用独立的搜索词和折叠状态，按包展开已选子插件。
  部分选择的父包仅作分组，选中的整包显示一行。
  取消选择会立即更新草稿，清空后仍可点计数按钮返回。
  关闭筛选时恢复原列表，在布局更新后按进入时记录的滚动位置定位。
- 在「只看已选」中移除成员后，搜索框下方的提示行显示成员名称和「撤销」。
  只保留最近一次移除前的草稿，撤销时按原顺序恢复。
  下一次移除会替换这条记录，退出筛选或关闭弹窗会清除记录。
  如果列表缩短导致滚动位置提前，撤销会补回偏移。
  若用户随后换词、折叠分组或滚动，撤销保留新的浏览位置。
- 编辑器在搜索框上方说明已有的隐藏成员数量。
  它们不出现在选择器、“只看已选”或“不可用成员”中，也不计入已选数。
  仅有隐藏成员的集合可以改名。超过总上限时说明需要减少的项数。
- 其他被阻止、失效或不存在的成员在“不可用成员”中保留并可移除，保存前展示开启时会被一并选中的前置包。
  修改名称和勾选、保存或删除集合都不会改变插件启停状态。
  删除在第二个原生对话框中确认，按钮沿用插件管理页的危险样式。
  来源切换、单项启停或批量操作期间，面板禁用集合写入，已打开的编辑器仍可搜索和勾选。
- 批量执行时行内状态显示 `正在开启… 已完成/总数`。
  只有本次访问中由面板发起并看到运行的操作，在结束后留下未达标项时才在该行下方展开结果块：只列出失败、
  跳过、未执行、需要重启或被覆盖的项及原因与错误码，可以重试同一命令或收起。

## 本地安装与开发检查

```sh
pnpm install --frozen-lockfile
npm test
npm run check
```

从工作区根目录运行 `node tools/new-dsh-plugin/cli.mts --check plugins/dsh-atlas-dev`。
跨插件页签回归运行 `node tools/dsh-web-drive/verify-plugin-tabs.mts`，所需插件见工作区的 Web 驱动说明。
集合逻辑的测试在 `test/collection-service.test.mts`、`test/collection-host.test.mts` 与 `test/client.test.mts`。
开发约定见 [AGENTS.md](../AGENTS.md) 与 [AGENTS.local.md](../AGENTS.local.md)。

## 嵌套本地成员的宿主重载

DSH `0.3.0-rc.4` 的宿主在重组配置时比较已加载的文件。
检查范围包含当前 profile 及其直接链接指向的目录。
本地聚合包的链接指向 overlay，成员又从 overlay 链到工作区，成员实际目录可能落在检查范围以外。
客户端有单独的产物更新机制，因此两端可能执行不同版本。

`src/lib/member-hmr.ts` 在开发插件启动、配置重组和插件管理器报告变化时核对链接。
它仅处理本地聚合包声明的成员，要求嵌套链接解析到已配置工作区的对应同级仓库且包名一致。
已有覆盖的目录直接复用。
其余目录在当前 profile 的 `node_modules` 下各有一个 `.dsh-atlas-hmr-<摘要>` 链接，摘要来自目标绝对路径。
链接覆盖整个成员目录，包括宿主入口和私有模块，不改变包名、安装来源、配置或启用状态。
成员切回 npm、链接失效或停用开发插件时，仅清理名称和实际链接目标吻合的受管项。
遇到同名文件时保留文件并记录警告。

构建完成后，用 `plugin_manager` 的 `list_plugins` 找到已启用成员的 `entryId`，
再执行 `set_plugin`，将 `target` 设为该编号，`enabled` 保持 `true`。
重组可能同时更新其他已构建的插件。先确认相关工作已结束，再检查返回结果、警告及实际宿主行为。
开发插件不自动触发重组，不改变宿主要求重启的模块限制。

## 验证记录

### 2026-12-20 聚合成员重载

在 DSH `0.3.0-rc.4` 中，`npm test` 与 `npm run check` 各通过 54 项测试。
在已构建的源码目录运行下列命令，可在独立临时配置档中复现对照和修复结果。

```sh
node fixtures/check-host-reload.mjs --control
node fixtures/check-host-reload.mjs
```

仅修改嵌套成员私有模块，再应用相同启用状态。
对照组仍返回 v1，启用开发插件的宿主返回 v2，配置内容保持一致。
成员停启、开发插件停启、宿主进程退出和再次启动后，分别验证链接回收、重建和宿主入口更新。

桌面生产实例的 8 个聚合包共 49 个本地成员，已有 9 个直接覆盖，补齐 40 个，未链入其他目录。
在运行时与工作区两个聚合包中，分别为 ACP 路由模块和工作区默认预设入口加入临时观测点。
一次原状态重组后，两处在同一宿主进程执行。
恢复原构建并再次重组后，两处均已卸下，两个成员都保持激活。
27 份运行产物及 3 份桌面配置与验证前的校验值一致。
生产验证没有重启桌面应用。

### 2026-12-18 补齐集合图标

DSH `0.3.0-rc.4` 下通过 48 项自动化测试。集合图标测试覆盖零到五个成员、重复图标、缺图与加载失败。
在浅色和深色的一次性 Web profile 中，分别保存含一到四个不同图标的集合，默认图标依次为三、二、一、零个。
在 1280、390 和 320 像素宽度下，每格图标均为 13px，横纵间隙均为 3px。
点击图标可展开集合，成员计数保持准确。

### 2026-12-18 在开发面板查找已安装的插件

DSH `0.3.0-rc.4` 下通过 47 项自动化测试。
覆盖跨语言名称和描述、别称、包名和行 ID、同源多行、未知状态、输入法组字、展开还原及集合编辑器独立搜索。
组件测试同时检查筛选期间清单读取和 HTTP 请求次数保持不变。

在浅色和深色的一次性 Web profile 中检查「开发」页签和插件详情页。
搜索框高度与「模块」页一致，集合位于面板末尾。
用 `bookmarks` 定位子插件，切换启停后检查结果随筛选条件更新。
验证 Esc、清空后回焦和零结果时的新建集合搜索。
在 1280、390 和 320 像素宽度检查面板、搜索框、列表、命中行及集合，均无横向溢出。

### 2026-12-18 排除 DSH 隐藏成员

在 DSH `0.3.0-rc.4` 下通过 43 项自动化测试。
覆盖官方隐藏名单、相似包名、同名子插件、拒绝新增或替换内部目标、保存上限、启停跳过以及前置包保护。

在浅色和深色的一次性 Web profile 中，验证新建、搜索、保存、编辑、只看已选和改名，并检查 390 和 320 像素宽的对话框。
用修改前的 Host（`108e7a0`）保存含 `@deepseek-ai/dsh-base`、桌面宿主的 `remote-config` 和普通插件的集合。
新版编辑器仅将普通插件计入已选。移除它并保存后，再次读取存储仍有两个只读成员，集合开关禁用，改名成功。

### 2026-12-18 在开发面板启停整包和子插件

DSH `0.3.0-rc.4` 下的 39 项自动化测试通过。
测试覆盖 npm 与本地来源、写入互斥、权限变更、条目失效、重读失败与重试。
在一次性 Web profile 中检查了[深色详情页](assets/screenshots/main-dark.png)、中文浅深色及英文浅色开发页，
并模拟 320 和 390 像素宽的触屏。

- 在「开发」里关闭「会话草稿」，返回「搜索」时该行显示已关闭，所属包仍开启。
  整包关闭后子插件显示已关闭，重新开启后可单独操作。
- [搜索并选择两个子插件](assets/screenshots/collection-switches.png)，关闭「本地插件重载」后勾选与搜索词保持不变。
  另选一个整包，进入[只看已选](assets/screenshots/collection-switches-selected.png)，
  移除一项后启停另一项，仍可撤销移除。
- 在[窄屏弹窗](assets/screenshots/collection-switches-mobile-dark.png)关闭一个子插件后取消编辑，集合显示部分开启。
  展开集合重新开启该成员，集合开关恢复为全开。

### 2026-12-18 撤销移除成员

在 DSH `0.3.0-rc.4` 的一次性 Web 环境中，分别用浅色和深色主题操作集合弹窗。

- 移除整包或子插件后，搜索框与列表之间出现[移除提示和撤销按钮](assets/screenshots/collection-undo.png)。
  连续移除两项后，撤销只恢复最后一项。
  用键盘移除最后一项时可直接按回车撤销，保存后重新打开仍保留恢复的成员。
- 在长列表末尾移除整包，滚动位置从 565 像素变成 502 像素，撤销后回到 565 像素。
  移除后主动滚动至 139 像素再撤销，位置仍为 139 像素。
  改动搜索词或折叠分组后撤销也保留最新状态。
- 390 和 320 像素宽的触摸视口均可点按撤销，按钮未遮挡输入框或成员，提示出现前后的列表高度一致。
  [移除最后一个成员后的深色窄屏弹窗](assets/screenshots/collection-undo-mobile-dark.png)

### 2026-12-18 只看已选

在 DSH `0.3.0-rc.4` 的一次性 Web profile 中，使用一个整包和另一个包的两个子插件验证筛选。
分别测试浅色和深色主题，覆盖 1360、820、390 和 320 像素宽度。

- 在普通列表中搜索并滚动到 423 像素处，进入「只看已选」后收起分组并更换搜索词。
  退出时，搜索词、展开的两个包、首个可见成员和 423 像素的滚动位置均与进入前一致。
- 在已选列表里搜索到一个成员并保存，重开后仍有三个成员。
  触摸取消至零项后可正常退出筛选，取消编辑保留已保存的成员。
- 在 320 像素宽的窗口中，用回车取消一项。
  与下一成员相隔五个收起的分组时，列表会滚动到能看到新焦点的位置。

[普通列表](assets/screenshots/collection-light.png) · [只看已选](assets/screenshots/collection-selected-light.png)
· [窄屏深色弹窗](assets/screenshots/collection-mobile-dark.png)

### 2026-12-18 集合选择与标识

在 DSH `0.3.0-rc.4` 的一次性 Web profile 中，链接本插件、插件模块化改良计划和移动端模块化改良计划。
在浅色与深色主题下分别检查 1360、820、390 和 320 像素宽度。

- 点击图标、ID 或行内空白可切换选中。按回车或空格也能操作。
  箭头只展开或收起列表。
- 从两个子插件切换到整包后总数从 2 变为 1，取消整包后回到 0。
  搜索无结果时，已选数量和弹窗高度保持不变。
- 保存并重新打开集合后，名称、成员、图标与 ID 一致。
  窄屏未出现横向溢出，浏览器控制台无错误。

### 2026-12-17：一次性 Web profile 中的集合与三段式开关

通过 `tools/dsh-web-dev.mts` 建立一次性 Web profile，以预构建方式链接本插件并在真实 DSH Web 页面操作：

- 通过编辑器创建整包集合，集合从“全部关闭”用目标按钮切到“全部开启”再切回，并确认对应 bundle 的启用状态随之变化。
- 为未启用包 `@deepseek-ai/dsh-experimental-auto-review` 创建行成员集合；编辑器提示需要一并选中的包，
  朝开启方向拖动后 Host 结果先报告前置包已应用、再处理成员行，所属 bundle 变为已启用。
- 让集合处于部分开启，分别向关闭和开启方向拖动三段式开关，集合与成员状态按拖动方向变化。
- 刷新页面并重新进入插件详情页后，六个集合仍可读取；全程无控制台错误、异常或失败日志。

### 2026-12-17：重新设计后的集合面板

在新的一次性 Web profile 中链接本插件与三个 atlas 聚合包，在深色、浅色主题与 1280px、720px、400px 宽度下检查：

- 集合行、拼图图标、计数与成员大纲和已安装插件包列表对齐；窄宽度下开关像来源切换控件一样换行到标题下方。
- 编辑对话框中整包复选框、半选状态、`3/10` 计数、搜索自动展开与删除确认对话框均按原生样式显示，新建集合可保存。
- 部分开启时点按右半边全开、向左拖动全关；端点处点按与拖动切到另一端；用方向键切换后焦点仍留在开关上，
  操作结束后可直接用空格或回车再次切换。
