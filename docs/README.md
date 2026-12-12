# 开发模块化改良计划开发与验证

- [产品设计](../DESIGN.md)：定位、目标体验、边界与成功标准。
- [使用说明](../README.zh.md) · [English README](../README.md)：插件安装、工作区路径配置及来源切换入口。

## 定位与边界

- `@miorin/dsh-atlas-dev` 专为插件开发者与维护者设计，不纳入任何模块化改良计划聚合包（也不纳入 `dsh-atlas-atlas`）。
- Host `Config` 仅持久化 `localWorkspaceDir`（默认 `''`），
  启用或停用 `@miorin/dsh-atlas-dev` 本身即对应全局本地开发开关；停用时自动卸载所有详情页 slot 与路由。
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

## 本地安装与开发检查

```sh
pnpm install --frozen-lockfile
npm test
npm run check
```

从工作区根目录运行 `node tools/new-dsh-plugin/cli.mts --check plugins/dsh-atlas-dev`。
开发约定见 [AGENTS.md](../AGENTS.md) 与 [AGENTS.local.md](../AGENTS.local.md)。
