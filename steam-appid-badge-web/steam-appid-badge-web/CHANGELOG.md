# 更新日志

版本号遵循 `主版本.次版本.修订号`。

## 1.0.0

- 首个浏览器扩展版本（MV3），支持 Chrome / Edge 解压加载，无需构建
- 商店页（`store.steampowered.com/app/...`）与社区页（`steamcommunity.com/app/...`）游戏名旁显示 AppID
- 徽标字号 = 游戏名实测字号（行内 `!important`，往上两级容器取最大），`padding`/`border-radius`/`margin` 用 `em` 等比缩放
- 单击复制 + 900ms「已复制」反馈 + 300ms 连点保护；双击不会重复复制
- 允许拖选复制，双击第二下不选中整词
- `MutationObserver` + 800ms 兜底扫描：重渲染、换游戏、异步内容都能跟上；离开游戏页自动清理
- 工具栏弹窗：显示 "AppID" 前缀、高亮命中元素（排错）
- 调试接口 `window.__steamAppIdBadge`（`sweep` / `annotate` / `clearBadges` / `readAppId` / `measureNameFontPx`）
