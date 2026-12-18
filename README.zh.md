# 开发模块化改良计划

[English](README.md)

在不修改源码目录的前提下，
将 DeepSeek Harness 当前 profile 中已安装的插件包与聚合子插件在 npm 与本地工作区源码仓库之间切换。
在开发用的 profile 中打开 **插件 → 添加插件** 选择本目录，或输入 `@miorin/dsh-atlas-dev` 安装。

需要 DeepSeek Harness `0.2.2-rc.5` 或更新版本。
由于 `@miorin/dsh-atlas-dev` 独立于所有模块化改良计划聚合包之外，它只保护自身不被替换，
因此可以直接切换 `@miorin/dsh-atlas-atlas` 总控卡及其他聚合包或独立插件包的来源。

打开 **插件 → 开发模块化改良计划**，或在启用本插件后从「模块模块化改良计划」成员包列表标题右侧的入口跳转。
保存存放同级插件仓库的绝对路径（例如 `/work/plugins`），即可在本面板或任意可管理插件的详情页顶部使用 **npm / 本地**。
对于处于本地模式的聚合包，可在成员列表或子插件详情页顶部将单个子插件在本地检出与随包 npm 依赖之间切换，
所有混合或全本地 overlay 均合成于 `<dshHome>/dsh-atlas-local-dev/overlays/<profile>/`。
在 **插件集合 → 新建集合** 中按名称或 ID 搜索。
点击整行选中或取消，点右侧箭头可展开并单独选择子插件。
选中行带有勾号和底色。右上角显示整个集合的已选数量，整包计一项，单选的子插件各计一项。
点击 **已选 N 项** 可按所属包核对已选成员，也可以在其中搜索或取消选择。
误点时，点击搜索框下方的 **撤销** 即可恢复刚移除的成员。
连续移除时只能撤销最后一次。再次点击 **已选 N 项** 会回到原来的搜索结果、展开状态和滚动位置。
保存后，用三段式开关一起开启或关闭集合成员。
部分开启时可朝全关或全开方向拖动。开启行成员时会先选中所属包。
集合保存在当前 profile 的 DSH Host 存储中，编辑或删除集合不会改变插件的启停状态。
同时监听宿主公开的插槽异常、静默退槽、客户端模块加载或激活失败及可单包归因的长帧阻塞：健康时保持静默，
出现插槽退槽或加载失败时在右下角亮起琥珀色诊断胶囊，并在本面板与对应插件详情页展示受损插槽与首行堆栈。
在 **插件** 页停用本插件即可移除全部本地开发切换控制与诊断监听。

## 实拍截图

在「开发模块化改良计划」中，「移动端模块化改良计划」来自本地，两个成员插件来自 npm。

![移动端模块化改良计划来自本地、两个成员插件来自 npm 的来源列表](docs/assets/screenshots/main-light.png)

[深色模式主图](docs/assets/screenshots/main-dark.png)

[选择集合成员](docs/assets/screenshots/collection-light.png) · [只看已选](docs/assets/screenshots/collection-selected-light.png)
· [窄屏深色模式](docs/assets/screenshots/collection-mobile-dark.png)

[开发与验证](docs/README.md)
