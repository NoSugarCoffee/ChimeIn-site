const root = document.documentElement;
const description = document.querySelector('meta[name="description"]');
const viewTabsNav = document.querySelector('.view-tabs');
const stageTabs = document.querySelector('.stage-tabs');
const privacyGroup = document.querySelector('.mode-switch');
const asrGroup = document.querySelector('[data-picker="asr"]');
const llmGroup = document.querySelector('[data-picker="llm"]');

const META = {
  zh: {
    lang: 'zh-Hans',
    titleOverview: '茶米 ChimeIn · 本地优先、模型中立的原生语音输入',
    titleRoadmap: '开源构建与跨端路线 · 茶米 ChimeIn',
    desc: '本地优先、云端可选、模型中立的原生语音输入。音频永不出本机，Apple 芯片毫秒级边说边出字，自由切换语音与文字模型。',
    navLabel: '页面导航',
    tabsLabel: '核心场景演示',
    privacyLabel: '运行模式切换',
    asrLabel: '语音模型选择',
    llmLabel: '文字模型选择',
  },
  en: {
    lang: 'en',
    titleOverview: 'ChimeIn · Voice input, on your terms',
    titleRoadmap: 'Open Source & Roadmap · ChimeIn',
    desc: 'Local-first native dictation: on-device audio, live streaming preview, and swappable models across vendors.',
    navLabel: 'Page views',
    tabsLabel: 'Core dictation demos',
    privacyLabel: 'Processing mode',
    asrLabel: 'Speech model selector',
    llmLabel: 'Writing model selector',
  },
};

let activeView = 'overview';

function syncDocumentMeta() {
  const m = root.lang === 'en' ? META.en : META.zh;
  document.title = activeView === 'roadmap' ? m.titleRoadmap : m.titleOverview;
  if (description) description.content = m.desc;
  if (viewTabsNav) viewTabsNav.setAttribute('aria-label', m.navLabel);
  if (stageTabs) stageTabs.setAttribute('aria-label', m.tabsLabel);
  if (privacyGroup) privacyGroup.setAttribute('aria-label', m.privacyLabel);
  if (asrGroup) asrGroup.setAttribute('aria-label', m.asrLabel);
  if (llmGroup) llmGroup.setAttribute('aria-label', m.llmLabel);
}

function applyLanguage(code) {
  root.lang = code === 'en' ? 'en' : 'zh-Hans';
  syncDocumentMeta();
}

// Top-level view tabs: Overview <-> Open Source & Roadmap (#roadmap)
const viewTabButtons = Array.from(document.querySelectorAll('.view-tabs [role="tab"]'));
const viewPanels = {
  overview: document.querySelector('#view-overview'),
  roadmap: document.querySelector('#view-roadmap'),
};

function switchView(view, updateHash) {
  const next = view === 'roadmap' ? 'roadmap' : 'overview';
  activeView = next;
  viewTabButtons.forEach((btn) => {
    btn.setAttribute('aria-selected', String(btn.dataset.view === next));
  });
  Object.entries(viewPanels).forEach(([key, panel]) => {
    if (panel) panel.hidden = key !== next;
  });
  if (updateHash) {
    const targetHash = next === 'roadmap' ? '#roadmap' : '#overview';
    if (window.location.hash !== targetHash) {
      history.replaceState(null, '', targetHash);
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }
  syncDocumentMeta();
}

viewTabButtons.forEach((btn, i) => {
  btn.addEventListener('click', () => switchView(btn.dataset.view, true));
  btn.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const nextBtn = viewTabButtons[(i + 1) % viewTabButtons.length];
      switchView(nextBtn.dataset.view, true);
      nextBtn.focus();
    }
  });
});

document.querySelectorAll('[data-view-link]').forEach((link) => {
  link.addEventListener('click', (e) => {
    e.preventDefault();
    switchView(link.dataset.viewLink, true);
  });
});

window.addEventListener('hashchange', () => {
  if (window.location.hash === '#roadmap') {
    switchView('roadmap', false);
  } else if (window.location.hash === '#overview' || window.location.hash === '' || window.location.hash === '#top') {
    switchView('overview', false);
  }
});

// Initialize language & view from URL
const initialParam = new URLSearchParams(window.location.search).get('lang');
if (initialParam === 'en' || initialParam === 'zh') {
  applyLanguage(initialParam);
}
if (window.location.hash === '#roadmap') {
  switchView('roadmap', false);
} else {
  syncDocumentMeta();
}

document.querySelector('#language').addEventListener('click', () => {
  applyLanguage(root.lang === 'en' ? 'zh' : 'en');
});

// Hero dictation tabs
const tabButtons = Array.from(document.querySelectorAll('.stage-tabs [role="tab"]'));
const tabPanels = Array.from(document.querySelectorAll('.hero-stage [role="tabpanel"]'));

function activateTab(index) {
  tabButtons.forEach((btn, i) => {
    const active = i === index;
    btn.setAttribute('aria-selected', String(active));
    tabPanels[i].hidden = !active;
  });
}

tabButtons.forEach((btn, i) => {
  btn.addEventListener('click', () => activateTab(i));
  btn.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') {
      const next = (i + 1) % tabButtons.length;
      activateTab(next);
      tabButtons[next].focus();
    } else if (e.key === 'ArrowLeft') {
      const prev = (i - 1 + tabButtons.length) % tabButtons.length;
      activateTab(prev);
      tabButtons[prev].focus();
    }
  });
});

// Privacy band: Offline <-> Cloud BYOK toggle
const privacyStage = document.querySelector('.privacy-stage');
const privacyButtons = Array.from(document.querySelectorAll('[data-privacy-mode]'));

privacyButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    privacyStage.dataset.mode = btn.dataset.privacyMode;
    privacyButtons.forEach((b) => {
      const active = b === btn;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', String(active));
    });
  });
});

// Model-Neutral band: interactive Speech x Writing selector
const asrButtons = Array.from(document.querySelectorAll('[data-picker="asr"] button'));
const llmButtons = Array.from(document.querySelectorAll('[data-picker="llm"] button'));
const comboBar = document.querySelector('#combo-bar');
const comboAsr = document.querySelector('#combo-asr');
const comboLlmZh = document.querySelector('#combo-llm-zh');
const comboLlmEn = document.querySelector('#combo-llm-en');

asrButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    asrButtons.forEach((b) => {
      const active = b === btn;
      b.classList.toggle('is-selected', active);
      b.setAttribute('aria-pressed', String(active));
    });
    comboAsr.textContent = btn.dataset.name;
  });
});

llmButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    llmButtons.forEach((b) => {
      const active = b === btn;
      b.classList.toggle('is-selected', active);
      b.setAttribute('aria-pressed', String(active));
    });
    comboLlmZh.textContent = btn.dataset.nameZh;
    comboLlmEn.textContent = btn.dataset.nameEn;
    comboBar.dataset.cloud = btn.dataset.cloud;
  });
});

// Streaming Live Preview replay
const replayBtn = document.querySelector('#replay-stream');
const streamZh = document.querySelector('#stream-text-zh');
const streamEn = document.querySelector('#stream-text-en');
if (replayBtn && streamZh && streamEn) {
  const fullZh = streamZh.textContent;
  const fullEn = streamEn.textContent;
  const chunksZh = ['今天', '下午三点，', '一起过一遍', '新版', '发布计划'];
  const chunksEn = ['Walk through ', 'the ', 'release ', 'plan ', 'at 3 PM'];
  let streamTimer = null;

  replayBtn.addEventListener('click', () => {
    if (streamTimer) window.clearInterval(streamTimer);
    let step = 0;
    streamZh.textContent = '';
    streamEn.textContent = '';
    streamTimer = window.setInterval(() => {
      step += 1;
      streamZh.textContent = chunksZh.slice(0, step).join('');
      streamEn.textContent = chunksEn.slice(0, step).join('');
      if (step >= chunksZh.length) {
        window.clearInterval(streamTimer);
        streamTimer = null;
        streamZh.textContent = fullZh;
        streamEn.textContent = fullEn;
      }
    }, 240);
  });
}

// Copy build command on Roadmap tab
const copyBtn = document.querySelector('#copy-cmd');
const buildCmd = document.querySelector('#build-cmd');
if (copyBtn && buildCmd) {
  const defaultLabel = copyBtn.querySelector('.copy-default');
  const doneLabel = copyBtn.querySelector('.copy-done');
  copyBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(buildCmd.textContent.trim());
      defaultLabel.hidden = true;
      doneLabel.hidden = false;
      window.setTimeout(() => {
        defaultLabel.hidden = false;
        doneLabel.hidden = true;
      }, 1800);
    } catch {
      const range = document.createRange();
      range.selectNodeContents(buildCmd);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    }
  });
}

// Subtle acoustic ribbon curves behind the open hero
const ribbon = document.querySelector('#ribbon');
if (ribbon) {
  for (let line = 0; line <= 28; line++) {
    const t = line / 28;
    const path = document.createElementNS(ribbon.namespaceURI, 'path');
    path.setAttribute('d', [
      `M-20 ${120 + 140 * t}`,
      `C180 ${-40 + 420 * t} 260 ${380 - 280 * t} 480 ${185 - 50 * t}`,
      'S680 175 760 175',
      `C880 175 960 ${70 + 210 * t} 1120 ${170 + 20 * t}`,
      `C1280 ${270 - 160 * t} 1350 ${-40 + 460 * t} 1460 ${150 + 70 * t}`,
    ].join(' '));
    path.setAttribute('opacity', String((0.12 + 0.28 * Math.sin(t * Math.PI)).toFixed(3)));
    ribbon.append(path);
  }
}
