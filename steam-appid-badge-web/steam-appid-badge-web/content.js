/**
 * Steam AppID Badge —— 浏览器扩展的内容脚本。
 *
 * 做的事情很单一：在 Steam 商店 / 社区页面的"游戏名"后面插一个 AppID 徽标，
 * 点一下就复制。徽标是真实 <span>，可以选中，也能跟着页面重渲染自动补回。
 *
 * 为什么不用 React / 打包工具：扩展要求"解压就能装"，这里全部是原生 JS，
 * 没有构建步骤，改了 content.js 刷新页面就生效。
 */
(() => {
	'use strict';

	if (window.__steamAppIdBadgeLoaded) {
		return;
	}
	window.__steamAppIdBadgeLoaded = true;

	const VERSION = '1.0.0';

	const BADGE_CLASS = 'steam-appid-badge';
	const HOST_ATTR = 'data-steam-appid-host';
	const FONT_ATTR = 'data-steam-appid-font';
	const DEBUG_ATTR = 'data-steam-appid-debug';
	const COPIED_ATTR = 'data-copied';

	const COPIED_TEXT = '已复制';
	const COPIED_DURATION_MS = 900;
	/** 连点保护：双击的第二下不再重复复制 */
	const COPY_COOLDOWN_MS = 300;
	/** 兜底扫描周期 */
	const SWEEP_INTERVAL_MS = 800;
	const MUTATION_DEBOUNCE_MS = 200;
	const MAX_FONT_PX = 64;
	const MAX_LABEL_LENGTH = 160;

	/** 商店页 / 社区页里"游戏名"的类名或 id。 */
	const NAME_HINTS = [
		'appHubAppName', // 新版商店页标题（id 和 class 都在用）
		'apphub_AppName', // 旧版商店页标题、社区页标题
		'apphub_name', // 个别老页面
		'pageheader', // 更老的标题容器，最后兜底
	];

	const DEFAULT_SETTINGS = { prefix: false, debug: false };
	const settings = { ...DEFAULT_SETTINGS };

	let sweepTimer;
	let observer;
	let debounceTimer;

	/* ---------- AppID ---------- */

	/** 从地址里取 AppID：/app/730/xxx，兼容 hash 与 ?appid=。 */
	function readAppId(loc) {
		if (!loc) {
			return null;
		}
		const sources = [loc.pathname, loc.hash, loc.search].filter(Boolean);
		for (const source of sources) {
			const matched = /\/app\/(\d{1,10})/.exec(source) || /[?&]appid=(\d{1,10})/i.exec(source);
			if (matched) {
				return matched[1];
			}
		}
		return null;
	}

	/* ---------- 字号：量出游戏名实际渲染的字号 ---------- */

	function readFontPx(el) {
		if (!el || typeof window.getComputedStyle !== 'function') {
			return 0;
		}
		try {
			const num = parseFloat(window.getComputedStyle(el).fontSize || '');
			return Number.isFinite(num) && num > 0 ? num : 0;
		} catch {
			return 0;
		}
	}

	/** 量游戏名字号：以宿主元素为准，往上多看两级（字号有时设在容器上），取最大。 */
	function measureNameFontPx(holder) {
		let px = readFontPx(holder);
		let node = holder.parentElement;
		for (let i = 0; i < 2 && node; i++, node = node.parentElement) {
			px = Math.max(px, readFontPx(node));
		}
		return px ? Math.min(px, MAX_FONT_PX) : 0;
	}

	function nameFontSize(badge) {
		const holder = badge.parentElement;
		const px = holder ? measureNameFontPx(holder) : 0;
		return px > 0 ? `${Math.round(px * 100) / 100}px` : '';
	}

	/** 行内写 !important，主题/站点样式压不掉。 */
	function applyNameFontSize(badge) {
		const size = nameFontSize(badge);
		if (size) {
			badge.style.setProperty('font-size', size, 'important');
			badge.setAttribute(FONT_ATTR, size);
		} else {
			badge.style.removeProperty('font-size');
			badge.removeAttribute(FONT_ATTR);
		}
	}

	/** 窗口缩放 / 换页面后实测值会变，只有值变了才重写。 */
	function syncNameFontSize(badge) {
		const want = nameFontSize(badge);
		const has = badge.style.getPropertyValue('font-size');
		if (want) {
			if (has === want && badge.style.getPropertyPriority('font-size') === 'important') {
				return;
			}
			applyNameFontSize(badge);
			return;
		}
		if (has) {
			applyNameFontSize(badge);
		}
	}

	/* ---------- 徽标 ---------- */

	function badgeLabel(appid) {
		return settings.prefix ? `AppID ${appid}` : appid;
	}

	function selectBadgeText(badge) {
		const selection = window.getSelection && window.getSelection();
		if (!selection) {
			return false;
		}
		try {
			const range = document.createRange();
			range.selectNodeContents(badge);
			selection.removeAllRanges();
			selection.addRange(range);
			return true;
		} catch {
			return false;
		}
	}

	function clearSelection() {
		try {
			const selection = window.getSelection && window.getSelection();
			if (selection) {
				selection.removeAllRanges();
			}
		} catch {
			/* ignore */
		}
	}

	function execCopy() {
		try {
			return document.execCommand('copy');
		} catch {
			return false;
		}
	}

	/** 三档兜底：剪贴板 API → 选中后 execCommand → 停在已选中。 */
	async function copyText(badge, appid) {
		if (navigator.clipboard && navigator.clipboard.writeText) {
			try {
				await navigator.clipboard.writeText(appid);
				return true;
			} catch {
				/* 没权限，继续兜底 */
			}
		}
		if (selectBadgeText(badge) && execCopy()) {
			return true;
		}
		selectBadgeText(badge);
		return false;
	}

	function flashCopied(badge, appid, original) {
		badge.setAttribute(COPIED_ATTR, '');
		badge.textContent = COPIED_TEXT;
		setTimeout(() => {
			// 期间换了游戏或被扫描逻辑收拾过，就别用旧文案覆盖
			if (!badge.hasAttribute(COPIED_ATTR) || badge.getAttribute('data-appid') !== appid) {
				return;
			}
			badge.removeAttribute(COPIED_ATTR);
			badge.textContent = original;
		}, COPIED_DURATION_MS);
	}

	function createBadge(appid) {
		const badge = document.createElement('span');
		badge.className = BADGE_CLASS;
		badge.textContent = badgeLabel(appid);
		badge.setAttribute('data-appid', appid);
		badge.setAttribute('title', `AppID ${appid} · 点击复制`);
		badge.setAttribute('draggable', 'false');

		// 徽标常落在可点击的容器里，拦掉事件，避免触发 Steam 自己的跳转
		for (const type of ['pointerdown', 'pointerup', 'mouseup']) {
			badge.addEventListener(type, (event) => event.stopPropagation());
		}

		badge.addEventListener('mousedown', (event) => {
			event.stopPropagation();
			// 双击的第二下：压掉浏览器"双击选词"，第一下放行，拖选还能用
			if (event.detail > 1) {
				event.preventDefault();
				clearSelection();
			}
		});

		let lastCopyAt = 0;
		badge.addEventListener('click', (event) => {
			event.preventDefault();
			event.stopPropagation();

			const now = Date.now();
			if (now - lastCopyAt < COPY_COOLDOWN_MS) {
				return;
			}
			lastCopyAt = now;

			const shown = badge.hasAttribute(COPIED_ATTR) ? badgeLabel(appid) : badge.textContent || badgeLabel(appid);
			void copyText(badge, appid).then((copied) => {
				if (copied) {
					clearSelection();
					flashCopied(badge, appid, shown);
				}
			});
		});

		badge.addEventListener('dblclick', (event) => {
			event.preventDefault();
			event.stopPropagation();
		});

		return badge;
	}

	/* ---------- 找位置、贴徽标 ---------- */

	function nameSelector() {
		const set = new Set();
		for (const hint of NAME_HINTS) {
			set.add(`[class*="${hint}"]`);
		}
		set.add('#appHubAppName');
		return [...set].join(',');
	}

	/**
	 * 名字外面常再套一层 span 来设字号，这里往下钻到"只包着这段文字"的最内层，
	 * 徽标插在那里才会正好跟着名字的字号走。
	 */
	function resolveTextHolder(node) {
		let current = node;
		for (let depth = 0; depth < 4; depth++) {
			if (current.children.length !== 1) {
				break;
			}
			const child = current.children[0];
			if (!child || child.classList.contains(BADGE_CLASS)) {
				break;
			}
			const parentText = (current.textContent || '').trim();
			const childText = (child.textContent || '').trim();
			if (!childText || childText !== parentText) {
				break;
			}
			current = child;
		}
		return current;
	}

	function annotate(appid) {
		if (!appid || !document.body) {
			return 0;
		}
		const selector = nameSelector();
		let count = 0;

		document.querySelectorAll(selector).forEach((node) => {
			// 父子都命中时，交给最里层那个
			if (node.querySelector(selector)) {
				return;
			}
			const holder = resolveTextHolder(node);
			let badge = holder.querySelector(`:scope > .${BADGE_CLASS}`);

			if (!badge) {
				// 只处理看起来像"标题"的元素，避免误伤容器
				const label = (holder.textContent || '').trim();
				if (!label || label.length > MAX_LABEL_LENGTH) {
					return;
				}
				badge = createBadge(appid);
				holder.appendChild(badge);
				applyNameFontSize(badge);
			} else {
				if (badge.getAttribute('data-appid') !== appid) {
					// 换了游戏：立刻更新，并结束可能还挂着的"已复制"
					badge.setAttribute('data-appid', appid);
					badge.setAttribute('title', `AppID ${appid} · 点击复制`);
					badge.removeAttribute(COPIED_ATTR);
				}
				if (!badge.hasAttribute(COPIED_ATTR) && badge.textContent !== badgeLabel(appid)) {
					badge.textContent = badgeLabel(appid);
				}
				syncNameFontSize(badge);
			}

			holder.setAttribute(HOST_ATTR, '');
			count++;
		});

		return count;
	}

	function clearBadges() {
		document.querySelectorAll(`.${BADGE_CLASS}`).forEach((node) => node.remove());
		document.querySelectorAll(`[${HOST_ATTR}]`).forEach((node) => node.removeAttribute(HOST_ATTR));
	}

	function setDebug(enabled) {
		const root = document.documentElement;
		if (!root) {
			return;
		}
		if (enabled) {
			root.setAttribute(DEBUG_ATTR, '');
		} else {
			root.removeAttribute(DEBUG_ATTR);
		}
	}

	function sweep() {
		if (!document.documentElement) {
			return;
		}
		const appid = readAppId(window.location);
		if (!appid) {
			// 列表页、首页、库页面：清掉残留，别在无关页面留徽标
			clearBadges();
			setDebug(false);
			return;
		}
		setDebug(settings.debug);
		annotate(appid);
	}

	/* ---------- 生命周期 ---------- */

	function observe() {
		if (!document.documentElement || observer) {
			return;
		}
		observer = new MutationObserver(() => {
			if (debounceTimer) {
				clearTimeout(debounceTimer);
			}
			debounceTimer = setTimeout(sweep, MUTATION_DEBOUNCE_MS);
		});
		observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
	}

	function start() {
		observe();
		sweep();
		if (!sweepTimer) {
			sweepTimer = setInterval(sweep, SWEEP_INTERVAL_MS);
		}
		window.addEventListener('popstate', sweep);
		// Steam 商店的图片/价格是异步补的，等一下再扫一次更稳
		setTimeout(sweep, 600);
		setTimeout(sweep, 1800);
	}

	function stop() {
		if (sweepTimer) {
			clearInterval(sweepTimer);
			sweepTimer = undefined;
		}
		if (debounceTimer) {
			clearTimeout(debounceTimer);
			debounceTimer = undefined;
		}
		if (observer) {
			observer.disconnect();
			observer = undefined;
		}
	}

	/* ---------- 设置 ---------- */

	function applyStoredSettings(stored) {
		if (!stored || typeof stored !== 'object') {
			return;
		}
		for (const key of Object.keys(DEFAULT_SETTINGS)) {
			if (key in stored) {
				settings[key] = Boolean(stored[key]);
			}
		}
		sweep();
	}

	function loadSettings() {
		try {
			const area = chrome && chrome.storage && chrome.storage.local;
			if (!area) {
				return;
			}
			const result = area.get({ ...DEFAULT_SETTINGS });
			if (result && typeof result.then === 'function') {
				result.then(applyStoredSettings).catch(() => {});
			} else {
				area.get({ ...DEFAULT_SETTINGS }, applyStoredSettings);
			}
		} catch {
			/* 没有扩展环境（比如被当成普通脚本注入）时就用默认值 */
		}

		try {
			chrome.storage.onChanged.addListener((changes, areaName) => {
				if (areaName !== 'local') {
					return;
				}
				const patch = {};
				for (const key of Object.keys(DEFAULT_SETTINGS)) {
					if (key in changes) {
						patch[key] = changes[key].newValue;
					}
				}
				applyStoredSettings(patch);
			});
		} catch {
			/* ignore */
		}
	}

	// 调试入口：控制台里 __steamAppIdBadge.sweep() 可以手动触发一轮
	window.__steamAppIdBadge = {
		version: VERSION,
		sweep,
		annotate,
		clearBadges,
		readAppId,
		measureNameFontPx,
		stop,
	};

	loadSettings();
	start();
})();
