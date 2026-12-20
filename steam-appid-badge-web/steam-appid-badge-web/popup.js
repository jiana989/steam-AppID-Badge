const DEFAULTS = { prefix: false, debug: false };
const statusEl = document.getElementById('status');

function render(settings) {
	for (const key of Object.keys(DEFAULTS)) {
		const input = document.getElementById(key);
		if (input) {
			input.checked = Boolean(settings[key]);
		}
	}
}

chrome.storage.local.get(DEFAULTS).then(render).catch(() => {
	statusEl.textContent = '读不到设置，扩展可能刚更新，重开一下这个弹窗';
});

for (const key of Object.keys(DEFAULTS)) {
	const input = document.getElementById(key);
	input.addEventListener('change', () => {
		chrome.storage.local.set({ [key]: input.checked }).catch(() => {
			statusEl.textContent = '保存失败，请检查扩展权限';
		});
	});
}

// 顺手显示当前标签页能不能用
chrome.tabs
	.query({ active: true, currentWindow: true })
	.then((tabs) => {
		const url = tabs && tabs[0] && tabs[0].url;
		if (!url) {
			return;
		}
		if (/store\.steampowered\.com\/app\/|steamcommunity\.com\/app\//.test(url)) {
			statusEl.textContent = '当前页面已生效';
		} else {
			statusEl.textContent = '打开一个游戏页（/app/数字/）看看';
		}
	})
	.catch(() => {});
