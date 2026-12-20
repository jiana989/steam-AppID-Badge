# Steam AppID Badge（浏览器扩展）

在浏览器里打开 Steam 商店 / 社区的游戏页面时，**游戏名后面直接显示这个游戏的 AppID**，点一下就复制。

和 Millennium 版（`steam-appid-badge/`）是两个独立的东西：这个是浏览器扩展，管 Chrome / Edge 里打开的网页；那个是 Steam 客户端插件，管客户端里的库和内置商店页。

## 功能

- **商店页、社区页都能显示**：`store.steampowered.com/app/730/...`、`steamcommunity.com/app/730/...`
- **字号等于游戏名**：用 `getComputedStyle` 实测名字渲染的字号（字号设在外层容器时会往上多看两级），以 `!important` 写进行内，窗口缩放、页面换字号都跟得上
- **单击复制**：点徽标把 AppID 放进剪贴板，闪绿显示「已复制」，900ms 后恢复；双击不会复制两次
- **能拖选**：Steam 页面整体禁了选中，这里单独打开，可以连着名字一起选、`Ctrl+C`
- **自动补回**：Steam 会重渲染标题、异步补价格/图片，插件用 `MutationObserver` + 800ms 兜底扫描把徽标补回去；离开游戏页自动清理
- **两个开关**：显示 "AppID" 前缀、排错高亮（弹出扩展图标即可设置）

## 安装（Chrome / Edge，无需构建）

1. 解压 `steam-appid-badge-web.zip` 到任意目录（比如 `D:\ext\steam-appid-badge-web`）
2. 打开 `chrome://extensions`（Edge 是 `edge://extensions`）
3. 右上角打开 **开发者模式**
4. 点 **加载已解压的扩展程序**，选中解压出来的文件夹（里面有 `manifest.json` 那一层）
5. 打开任意游戏页，比如 `https://store.steampowered.com/app/730/`

改完 `content.js` 后在扩展页点一下刷新按钮，再刷新页面就生效——没有打包步骤。

## 设置

点浏览器工具栏上的扩展图标：

- **显示 "AppID" 前缀**：关 → `730`，开 → `AppID 730`
- **高亮命中元素**：给被贴标的元素画橙色虚线框，用来确认有没有贴对地方

设置存在 `chrome.storage.local`，改完当前页面立即生效，不用刷新。

## 原理

1. 从地址里取 AppID：`/app/730/xxx`，兼容 `#/app/730` 和 `?appid=730`
2. 找名字元素：类名/ID 命中 `appHubAppName`、`apphub_AppName`、`apphub_name`、`pageheader`
3. 往下钻到"只包着这段文字"的最内层元素，把 `<span class="steam-appid-badge">` 追加进去
4. 字号：`getComputedStyle` 量宿主元素及其两级祖先，取最大字号
5. 位置变化 / 元素被 React 抹掉：`MutationObserver`（200ms 去抖）+ 800ms 轮询补回

## 排错

- **没显示**：先开「高亮命中元素」看有没有橙框。没有橙框说明名字元素没匹配上，去控制台跑 `__steamAppIdBadge.sweep()`，再看 `document.querySelector('#appHubAppName')` 是否存在
- **字号不对**：看徽标上的 `data-steam-appid-font` 属性（例如 `26px`），这就是量到的值
- **点了没复制**：页面在 iframe 里或者焦点不在页面时，浏览器会拦剪贴板；这时会自动退化成"选中 AppID"，按 `Ctrl+C` 即可
- **改了代码没效果**：扩展页点刷新 → 关掉标签页重开（内容脚本只在页面加载时注入）

## 目录结构

```
steam-appid-badge-web/
├── manifest.json      # MV3 清单
├── content.js         # 全部逻辑：找名字、贴徽标、复制、字号、设置同步
├── content.css        # 徽标样式（尺寸都用 em，跟着字号缩放）
├── popup.html         # 工具栏弹窗
├── popup.js           # 弹窗逻辑（读/写 chrome.storage.local）
├── icons/             # 16 / 48 / 128 图标
├── README.md
└── CHANGELOG.md
```

## 已知限制

- 只在 `store.steampowered.com` 和 `steamcommunity.com` 生效，Steam 客户端内部页面（`steamloopback.host`）归 Millennium 插件管
- 不支持 Firefox（用的是 MV3 + `chrome.*` API；Firefox 的 MV3 需要额外适配 `browser.*` 和 `background.scripts`）
- 商店页的某些 A/B 版式可能改了类名，遇到没显示就开排错高亮，把类名发我加进 `NAME_HINTS`
