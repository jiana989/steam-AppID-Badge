# steam-AppID-Badge
这是我的第一个项目,能在steam游戏名字右侧直接显示能复制的appid
版本	主要改动
1.6.0	新增「徽标字号」滑块（8–28px，默认 11px）；字号改由 CSS 变量 --millennium-appid-badge-size 下发；内边距和圆角改 em 跟随缩放；非游戏页调整也立即生效；数值区间限制 8–28
1.5.0	尺寸回退为固定 11px 小胶囊（撤销 1.2.0 的 1em 方案）
1.4.1	修复双击复制与浏览器 “选中整词” 冲突：mousedown 按 event.detail 分流，第二下拦截并清选区
1.4.0	复制从单击改为双击触发，单击只拦截事件不动作
1.3.0	修复选不中或复制不了：user-select: text !important + pointer-events: auto !important；复制三级回退（clipboard → execCommand → 留选中等 Ctrl+C）
1.2.0	徽标改为 1em 与游戏名同字号，并新增内层元素定位保证 1em 准确
1.1.0	徽标由 ::after 伪元素改为真实 <span>，可选中、可复制，支持点击复制
1.0.0	首个版本：库内 + 客户端内置商店页显示 AppID，含前缀开关与排错高亮
