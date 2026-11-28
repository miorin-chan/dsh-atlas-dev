# 版本日志

## 未发布

- 从 `@miorin/dsh-atlas-atlas` 拆分为独立的开发者插件 `@miorin/dsh-atlas-dev`。
- 支持切换 `@miorin/dsh-atlas-atlas`、聚合插件包及独立插件包在 npm 与本地工作区源码仓库之间的来源。
- 支持上级聚合包处于本地模式时对单个子插件在本地检出与随包 npm 依赖间分别切换，
  并通过 `<profileDir>/dsh-atlas-local-dev/overlays/` 组装混合或全本地 overlay。
- 在所有可管理的插件包及可匹配的聚合成员详情页顶部提供原生 npm / 本地切换控件。
- 启用后在「模块模块化改良计划」详情页的成员包列表标题行右端提供跳转入口，显示开发插件图标、
  标题与跳转箭头，悬停时提示用途。
