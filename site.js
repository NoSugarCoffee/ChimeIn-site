const $ = selector => document.querySelector(selector);
const root = document.documentElement;
const hero = $('.hero');
const stage = $('.stage');
const demo = $('.demo');
const sentence = $('#sentence');
const replay = $('#replay');
const wave = $('.wave');
const statusWrap = $('.demo-status');
const statusLabel = $('.status-label');
const sceneButtons = [...document.querySelectorAll('.scenes button')];
const screenButtons = [...document.querySelectorAll('[data-screen]')];
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

const strings = {
  zh: {
    title: document.title,
    play: '播放演示', stop: '结束演示', edit: '听写示例，可编辑', ready: '现在可以接着打字。',
    scenes: '输入演示', settings: '查看 Mac 设置截图', copy: '复制', copied: '已复制', manual: '已选中，请手动复制',
    dictionary: '词典中的改字建议，科色 → Cursor', voice: '语音输入中已开启千问实时预览', models: '模型设置中的五款本地语音模型',
    keyboard: 'iPhone 拼音键盘与「你好」候选词',
    status: { speaking: '听写中', striking: '整理中', command: '翻译中', done: '已定稿', paused: '已暂停' },
    examples: [
      ['今天先不要', '发布这个版本，', '\n等 Lisa 确认一下 API，', '明天再决定。'],
      ['周二开会，', '不对，', '改到周三', '下午三点。'],
      ['明天的评审会', '改到', '下午三点。', '翻译一下。']
    ],
    // Semantic markup for Smart Cleanup / Voice Command strike phase
    cleanup: [
      null,
      {
        mode: 'striking',
        parts: [
          { text: '周二开会，', cut: 1 },
          { text: '不对，', cut: 2 },
          { text: '改到', cut: 3 },
          { text: '周三下午三点。', keep: true }
        ]
      },
      {
        mode: 'command',
        parts: [
          { text: '明天的评审会改到下午三点。', keep: true },
          { text: '翻译一下。', cmd: true }
        ]
      }
    ],
    finals: [null, '周三下午三点开会。', 'Tomorrow’s review is moving to 3 PM.']
  },
  en: {
    title: 'ChimeIn · Let your mind chime in.',
    play: 'Play demo', stop: 'End demo', edit: 'Editable dictation sample', ready: 'You can keep typing now.',
    scenes: 'Input examples', settings: 'View Mac screenshots', copy: 'Copy', copied: 'Copied', manual: 'Selected, copy manually',
    dictionary: 'A dictionary suggestion to replace 科色 with Cursor', voice: 'Voice Input with Qwen Live Preview enabled', models: 'The five local speech models in Settings',
    keyboard: 'ChimeIn Pinyin keyboard suggesting 你好 on iPhone',
    status: { speaking: 'Listening', striking: 'Tidying', command: 'Translating', done: 'Ready', paused: 'Paused' },
    examples: [
      ['Don’t ship', ' this build yet.', '\nLet Lisa check the API', ' tomorrow.'],
      ['Let’s meet on Tuesday,', ' sorry,', ' Wednesday', ' at 3 PM.'],
      ['Move tomorrow’s review', ' to', ' 3 PM.', ' Translate this.']
    ],
    cleanup: [
      null,
      {
        mode: 'striking',
        parts: [
          { text: 'Let’s meet ', keep: true },
          { text: 'on Tuesday,', cut: 1 },
          { text: ' ', keep: true },
          { text: 'sorry,', cut: 2 },
          { text: ' Wednesday at 3 PM.', keep: true }
        ]
      },
      {
        mode: 'command',
        parts: [
          { text: 'Move tomorrow’s review to 3 PM.', keep: true },
          { text: ' ', keep: true },
          { text: 'Translate this.', cmd: true }
        ]
      }
    ],
    finals: [null, 'Let’s meet on Wednesday at 3 PM.', '把明天的评审会改到下午三点。']
  }
};

let lang = 'zh';
let scene = 0;
let timer;
let copyTimer;
let langTimer;
let screenToken = 0;
let runId = 0;
let autoCycle = true;
let isPlaying = false;
let isHovered = false;
let isOffscreen = false;
let isUserEditing = false;
let pendingCallback = null;
let pendingRemaining = 0;
let pendingStartedAt = 0;
let currentStatusKey = '';

// Preload Mac screenshots gently for instant crossfade
for (const name of ['dictionary', 'voice', 'models']) {
  const preload = new Image();
  preload.src = './media/' + name + '.webp';
}

function showScreen(selected, animate = true) {
  const name = selected.dataset.screen;
  for (const button of screenButtons) button.setAttribute('aria-pressed', button === selected);
  const image = $('#screen');
  const nextSrc = './media/' + name + '.webp';
  $('#zoom').href = nextSrc;
  image.alt = strings[lang][name];
  if (!animate || reduced.matches || image.getAttribute('src') === nextSrc) {
    image.classList.remove('is-switching');
    image.src = nextSrc;
    image.width = name === 'models' ? 1160 : 1400;
    image.height = name === 'models' ? 1020 : 1304;
    return;
  }
  const token = ++screenToken;
  image.classList.add('is-switching');
  const loader = new Image();
  loader.src = nextSrc;
  const swap = () => {
    if (token !== screenToken) return;
    image.src = nextSrc;
    image.width = name === 'models' ? 1160 : 1400;
    image.height = name === 'models' ? 1020 : 1304;
    requestAnimationFrame(() => {
      if (token === screenToken) image.classList.remove('is-switching');
    });
  };
  if (loader.decode) {
    loader.decode().then(swap, swap);
  } else {
    loader.onload = loader.onerror = swap;
  }
}
for (const button of screenButtons) button.addEventListener('click', () => showScreen(button, true));

// Demo phase helpers
function setStagePhase(phase) {
  stage.classList.remove('is-speaking', 'is-striking', 'is-command', 'is-cleaning', 'is-done', 'is-exiting-text');
  wave.classList.remove('playing', 'cleaning');
  sentence.classList.remove('strike-active', 'is-exiting');
  if (phase === 'speaking') {
    stage.classList.add('is-speaking');
    wave.classList.add('playing');
  } else if (phase === 'striking') {
    stage.classList.add('is-striking', 'is-cleaning');
    wave.classList.add('cleaning');
  } else if (phase === 'command') {
    stage.classList.add('is-command', 'is-cleaning');
    wave.classList.add('cleaning');
  } else if (phase === 'exiting') {
    stage.classList.add('is-cleaning', 'is-exiting-text');
    wave.classList.add('cleaning');
    sentence.classList.add('is-exiting');
  } else if (phase === 'done') {
    stage.classList.add('is-done');
  }
}

function setStatusBadge(key) {
  currentStatusKey = key || '';
  if (!key) {
    statusWrap.classList.remove('is-visible');
    statusLabel.textContent = '';
    return;
  }
  statusLabel.textContent = strings[lang].status[key] || '';
  statusWrap.classList.add('is-visible');
}

function updateReplayControl(playing) {
  isPlaying = playing;
  replay.querySelector('use').setAttribute('href', playing ? '#stop' : '#play');
  replay.querySelector('.' + lang).textContent = strings[lang][playing ? 'stop' : 'play'];
}

function clearDemoTimer() {
  clearTimeout(timer);
  timer = undefined;
  pendingCallback = null;
  pendingRemaining = 0;
}

function schedule(fn, delay) {
  clearDemoTimer();
  pendingCallback = fn;
  pendingRemaining = delay;
  if (isHovered || isOffscreen || document.hidden) {
    stage.classList.toggle('is-paused', isHovered && isPlaying);
    if (isHovered && isPlaying) setStatusBadge('paused');
    return;
  }
  pendingStartedAt = performance.now();
  timer = setTimeout(() => {
    timer = undefined;
    const cb = pendingCallback;
    pendingCallback = null;
    pendingRemaining = 0;
    if (cb) cb();
  }, delay);
}

function pauseDemo() {
  if (!pendingCallback) return;
  if (timer !== undefined) {
    clearTimeout(timer);
    timer = undefined;
    pendingRemaining = Math.max(80, pendingRemaining - (performance.now() - pendingStartedAt));
  }
  if (isHovered && isPlaying) {
    stage.classList.add('is-paused');
    setStatusBadge('paused');
  }
}

function resumeDemo() {
  stage.classList.remove('is-paused');
  if (isPlaying && currentStatusKey === 'paused') {
    if (stage.classList.contains('is-speaking')) setStatusBadge('speaking');
    else if (stage.classList.contains('is-striking')) setStatusBadge('striking');
    else if (stage.classList.contains('is-command')) setStatusBadge('command');
    else if (stage.classList.contains('is-done')) setStatusBadge('done');
  }
  if (!pendingCallback || timer !== undefined || isHovered || isOffscreen || document.hidden) return;
  const cb = pendingCallback;
  const delay = pendingRemaining;
  pendingStartedAt = performance.now();
  timer = setTimeout(() => {
    timer = undefined;
    pendingCallback = null;
    pendingRemaining = 0;
    cb();
  }, delay);
}

// Local text-only examples. Never request a microphone or send the visitor's edits.
function preview(count, animateChunk = false) {
  const parts = strings[lang].examples[scene];
  sentence.removeAttribute('contenteditable');
  sentence.setAttribute('aria-readonly', 'true');
  const marked = document.createElement('span');
  if (animateChunk && !reduced.matches) marked.className = 'chunk-fresh';
  marked.textContent = parts[count - 1];
  sentence.replaceChildren(parts.slice(0, count - 1).join(''), marked);
}

function renderCleanupMarkup(spec) {
  sentence.removeAttribute('contenteditable');
  sentence.setAttribute('aria-readonly', 'true');
  const nodes = spec.parts.map(part => {
    const span = document.createElement('span');
    if (part.cut) {
      span.className = 'seg-cut';
      span.dataset.strike = String(part.cut);
    } else if (part.cmd) {
      span.className = 'seg-cmd';
    } else {
      span.className = 'seg-keep';
    }
    span.textContent = part.text;
    return span;
  });
  sentence.replaceChildren(...nodes);
}

function settleEditable(announce = true, highlight = false) {
  const text = strings[lang];
  const final = text.finals[scene] || text.examples[scene].join('');
  setStagePhase('done');
  setStatusBadge('done');
  if (highlight && !reduced.matches) {
    const span = document.createElement('span');
    span.className = text.cleanup[scene] ? 'final-reveal' : 'final-commit';
    span.textContent = final;
    sentence.replaceChildren(span);
  } else {
    sentence.textContent = final;
  }
  sentence.setAttribute('contenteditable', 'plaintext-only');
  sentence.setAttribute('aria-readonly', 'false');
  if (announce) $('#result').textContent = final + ' ' + text.ready;
}

function stopPlayback(announce = true) {
  runId += 1;
  clearDemoTimer();
  stage.classList.remove('is-paused');
  updateReplayControl(false);
  settleEditable(announce, false);
}

function play(index, options = {}) {
  const { cycle = false, manual = true } = options;
  runId += 1;
  const currentRun = runId;
  clearDemoTimer();
  isUserEditing = false;
  autoCycle = cycle;
  scene = index;
  sceneButtons.forEach((button, i) => button.setAttribute('aria-pressed', i === index));
  $('#result').textContent = '';

  const text = strings[lang];
  const parts = text.examples[scene];
  const cleanupSpec = text.cleanup[scene];

  if (reduced.matches) {
    updateReplayControl(false);
    settleEditable(manual, false);
    return;
  }

  updateReplayControl(true);
  setStagePhase('speaking');
  setStatusBadge('speaking');

  let count = 1;
  function stepSpeech() {
    if (currentRun !== runId) return;
    preview(count, true);
    const isLast = count === parts.length;
    count += 1;
    if (!isLast) {
      schedule(stepSpeech, 480);
      return;
    }
    if (cleanupSpec) {
      schedule(stepStrike, 520);
    } else {
      schedule(stepCommitDirect, 760);
    }
  }

  function stepStrike() {
    if (currentRun !== runId) return;
    setStagePhase(cleanupSpec.mode);
    setStatusBadge(cleanupSpec.mode);
    renderCleanupMarkup(cleanupSpec);
    // Double rAF guarantees initial scaleX(0) is committed before transitioning to scaleX(1)
    requestAnimationFrame(() => {
      if (currentRun !== runId) return;
      requestAnimationFrame(() => {
        if (currentRun !== runId) return;
        sentence.classList.add('strike-active');
      });
    });
    schedule(stepExitRaw, 1280);
  }

  function stepExitRaw() {
    if (currentRun !== runId) return;
    setStagePhase('exiting');
    schedule(stepRevealFinal, 210);
  }

  function stepRevealFinal() {
    if (currentRun !== runId) return;
    settleEditable(manual, true);
    schedule(stepNextLoop, 2600);
  }

  function stepCommitDirect() {
    if (currentRun !== runId) return;
    settleEditable(manual, true);
    schedule(stepNextLoop, 2200);
  }

  function stepNextLoop() {
    if (currentRun !== runId || isUserEditing) return;
    const nextIndex = autoCycle ? (scene + 1) % text.examples.length : scene;
    play(nextIndex, { cycle: autoCycle, manual: false });
  }

  stepSpeech();
}

sceneButtons.forEach((button, index) => {
  button.addEventListener('click', () => {
    isHovered = false;
    play(index, { cycle: false, manual: true });
  });
});

replay.addEventListener('click', () => {
  isHovered = false;
  if (isPlaying) {
    stopPlayback(true);
  } else {
    play(scene, { cycle: false, manual: true });
  }
});

demo.addEventListener('mouseenter', () => {
  if (!isPlaying || isUserEditing) return;
  isHovered = true;
  pauseDemo();
});
demo.addEventListener('mouseleave', () => {
  if (!isHovered) return;
  isHovered = false;
  resumeDemo();
});

sentence.addEventListener('focus', () => {
  isUserEditing = true;
  if (isPlaying || !sentence.isContentEditable) {
    stopPlayback(true);
  }
  const sel = getSelection();
  if (sel) {
    sel.selectAllChildren(sentence);
    sel.collapseToEnd();
  }
});

function setLanguage(code, isToggle = false) {
  lang = code === 'en' ? 'en' : 'zh';
  const text = strings[lang];
  if (isToggle && !reduced.matches) {
    clearTimeout(langTimer);
    root.classList.remove('is-lang-switching');
    void root.offsetWidth;
    root.classList.add('is-lang-switching');
    langTimer = setTimeout(() => root.classList.remove('is-lang-switching'), 240);
  }
  root.lang = lang === 'zh' ? 'zh-Hans' : 'en';
  document.title = $('meta[property="og:title"]').content = text.title;
  $('meta[name=description]').content = $('meta[property="og:description"]').content = $('.lead.' + lang).textContent;
  $('.phone img').alt = text.keyboard;
  $('.options').setAttribute('aria-label', text.settings);
  $('.scenes').setAttribute('aria-label', text.scenes);
  sentence.setAttribute('aria-label', text.edit);
  showScreen($('.options [aria-pressed=true]'), false);
  $('#result').textContent = '';

  const wasPlaying = isPlaying;
  runId += 1;
  clearDemoTimer();
  stage.classList.remove('is-paused');

  if (wasPlaying && !reduced.matches) {
    play(scene, { cycle: autoCycle, manual: false });
  } else {
    updateReplayControl(false);
    setStagePhase('idle');
    setStatusBadge('');
    preview(text.examples[scene].length, false);
  }
}

const initialParams = new URL(location.href).searchParams;
const initialSceneParam = Number(initialParams.get('scene'));
if (Number.isInteger(initialSceneParam) && initialSceneParam >= 0 && initialSceneParam <= 2) {
  scene = initialSceneParam;
  sceneButtons.forEach((button, i) => button.setAttribute('aria-pressed', i === scene));
}
setLanguage(initialParams.get('lang'), false);

$('#language').addEventListener('click', () => {
  setLanguage(lang === 'zh' ? 'en' : 'zh', true);
  const url = new URL(location.href);
  url.searchParams.set('lang', lang);
  history.replaceState(null, '', url);
});

$('#copy-build').addEventListener('click', async () => {
  const button = $('#copy-build');
  const code = $('pre code');
  const label = $('#copy-build .' + lang);
  const icon = button.querySelector('use');
  const text = strings[lang];
  clearTimeout(copyTimer);
  try {
    await navigator.clipboard.writeText(code.textContent);
    label.textContent = text.copied;
    button.classList.add('is-copied');
    if (icon) icon.setAttribute('href', '#check');
  } catch {
    const sel = getSelection();
    if (sel) sel.selectAllChildren(code);
    label.textContent = text.manual;
  }
  copyTimer = setTimeout(() => {
    label.textContent = text.copy;
    button.classList.remove('is-copied');
    if (icon) icon.setAttribute('href', '#copy');
  }, 2400);
});

// Decorative soundwave Bézier curves grouped into 3 GPU-composited harmonic bands
const ribbon = document.querySelector('#ribbon');
const ns = ribbon.namespaceURI;
const bands = [0, 1, 2].map(i => {
  const g = document.createElementNS(ns, 'g');
  g.setAttribute('class', `ribbon-band ribbon-band-${i}`);
  ribbon.append(g);
  return g;
});
for (let line = 0; line <= 48; line++) {
  const t = line / 48;
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', [
    `M-20 ${130 + 190 * t}`,
    `C120 ${-145 + 640 * t} 155 ${550 - 440 * t} 350 ${235 - 85 * t}`,
    'S610 210 720 210',
    `C835 210 890 ${55 + 285 * t} 1070 ${205 + 16 * t}`,
    `C1250 ${355 - 253 * t} 1320 ${-150 + 715 * t} 1460 ${172 + 92 * t}`,
  ].join(' '));
  path.setAttribute('opacity', String(.19 + .46 * Math.sin(t * Math.PI)));
  bands[line % 3].append(path);
}

// Pause offscreen ambient animations and demo playback cleanly
if ('IntersectionObserver' in window) {
  const heroObserver = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const hidden = !entry.isIntersecting;
      isOffscreen = hidden;
      hero.classList.toggle('is-offscreen', hidden);
      stage.classList.toggle('is-offscreen', hidden);
      if (hidden) pauseDemo();
      else resumeDemo();
    }
  }, { threshold: 0.05 });
  heroObserver.observe(hero);

  const phone = $('.phone');
  if (phone) {
    const phoneObserver = new IntersectionObserver(entries => {
      for (const entry of entries) {
        phone.classList.toggle('is-offscreen', !entry.isIntersecting);
      }
    }, { threshold: 0.05 });
    phoneObserver.observe(phone);
  }

  // Progressive scroll-triggered section choreography (never hides above-the-fold items)
  if (!reduced.matches) {
    const revealTargets = [...document.querySelectorAll('[data-reveal]')];
    const viewportGate = window.innerHeight * 0.94;
    const toObserve = [];
    for (const el of revealTargets) {
      if (el.getBoundingClientRect().top > viewportGate) {
        el.classList.add('reveal-pending');
        toObserve.push(el);
      }
    }
    if (toObserve.length) {
      const revealObserver = new IntersectionObserver(entries => {
        for (const entry of entries) {
          if (entry.isIntersecting || entry.boundingClientRect.top < 0) {
            entry.target.classList.remove('reveal-pending');
            entry.target.classList.add('is-revealed');
            revealObserver.unobserve(entry.target);
          }
        }
      }, { threshold: 0.12, rootMargin: '0px 0px -44px 0px' });
      for (const el of toObserve) revealObserver.observe(el);
    }
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) pauseDemo();
  else resumeDemo();
});

reduced.addEventListener('change', () => {
  if (reduced.matches) {
    for (const el of document.querySelectorAll('[data-reveal].reveal-pending')) {
      el.classList.remove('reveal-pending');
    }
    if (isPlaying) stopPlayback(false);
  }
});

// Crisp character-by-character typewriter on hero "chime in." + restrained period "." ripple
const heroChime = $('.hero-chime');
const chimeSizer = $('.chime-sizer');
const CHIME_PHRASE = 'chime in.';
// Natural typewriter cadence (~75-95ms per char, crisp slight beat on space after "chime")
const CHIME_DELAYS = [85, 75, 80, 85, 140, 95, 80, 90];

if (heroChime && chimeSizer) {
  let typeTimer;
  let rippleTimer;
  let typeRunId = 0;
  let replayLockUntil = 0;

  const resetToComplete = () => {
    typeRunId += 1;
    clearTimeout(typeTimer);
    clearTimeout(rippleTimer);
    chimeSizer.textContent = CHIME_PHRASE;
    heroChime.classList.remove('is-typing', 'is-rippling');
  };

  const runTypewriter = (initialDelay = 0) => {
    if (reduced.matches) {
      resetToComplete();
      return;
    }
    typeRunId += 1;
    const run = typeRunId;
    clearTimeout(typeTimer);
    clearTimeout(rippleTimer);
    heroChime.classList.remove('is-rippling');
    heroChime.classList.add('is-typing');
    chimeSizer.textContent = '';

    let index = 0;
    const step = () => {
      if (run !== typeRunId) return;
      index += 1;
      chimeSizer.textContent = CHIME_PHRASE.slice(0, index);
      if (index < CHIME_PHRASE.length) {
        typeTimer = setTimeout(step, CHIME_DELAYS[index - 1] || 85);
      } else {
        heroChime.classList.remove('is-typing');
        void heroChime.offsetWidth;
        heroChime.classList.add('is-rippling');
        rippleTimer = setTimeout(() => {
          if (run === typeRunId) heroChime.classList.remove('is-rippling');
        }, 950);
      }
    };

    if (initialDelay > 0) {
      typeTimer = setTimeout(step, initialDelay);
    } else {
      step();
    }
  };

  const triggerReplay = () => {
    if (reduced.matches) return;
    const now = performance.now();
    if (now < replayLockUntil) return;
    replayLockUntil = now + 1750;
    runTypewriter(0);
  };

  if (!reduced.matches) {
    // Clear synchronously before paint so "chime in." never flashes full before typing starts
    chimeSizer.textContent = '';
    heroChime.classList.add('is-typing');
    replayLockUntil = performance.now() + 1850;
    runTypewriter(240);
  }

  heroChime.addEventListener('mouseenter', triggerReplay);
  heroChime.addEventListener('click', triggerReplay);
  heroChime.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      triggerReplay();
    }
  });
  reduced.addEventListener('change', () => {
    if (reduced.matches) resetToComplete();
  });
}

// Start gentle auto-cycle once hero entrance settles (skipped under prefers-reduced-motion)
// Hold initial Scene 0 full sentence cleanly, then open with Scene 1 (Smart Cleanup) so nothing wipes abruptly.
if (!reduced.matches) {
  const hasExplicitScene = initialParams.has('scene');
  const startDelay = hasExplicitScene ? 850 : 1650;
  const startScene = hasExplicitScene ? scene : 1;
  const startTimer = setTimeout(() => {
    if (!isUserEditing && !isPlaying && !reduced.matches) {
      play(startScene, { cycle: !hasExplicitScene, manual: false });
    }
  }, startDelay);
  // Cancel auto-start if visitor interacts first
  const cancelAutoStart = () => clearTimeout(startTimer);
  replay.addEventListener('click', cancelAutoStart, { once: true });
  sentence.addEventListener('focus', cancelAutoStart, { once: true });
  for (const button of sceneButtons) button.addEventListener('click', cancelAutoStart, { once: true });
}
