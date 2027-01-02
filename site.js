const $ = selector => document.querySelector(selector);
const root = document.documentElement;
const sentence = $('#sentence');
const replay = $('#replay');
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
    examples: [
      ['今天先不要', '发布这个版本，', '\n等 Lisa 确认一下 API，', '明天再决定。'],
      ['周二开会，', '不对，', '改到周三', '下午三点。'],
      ['明天的评审会', '改到', '下午三点。', '翻译一下。']
    ],
    finals: [null, '周三下午三点开会。', 'Tomorrow’s review is moving to 3 PM.']
  },
  en: {
    title: 'ChimeIn · ' + $('h1').textContent,
    play: 'Play demo', stop: 'End demo', edit: 'Editable dictation sample', ready: 'You can keep typing now.',
    scenes: 'Input examples', settings: 'View Mac screenshots', copy: 'Copy', copied: 'Copied', manual: 'Selected, copy manually',
    dictionary: 'A dictionary suggestion to replace 科色 with Cursor', voice: 'Voice Input with Qwen Live Preview enabled', models: 'The five local speech models in Settings',
    keyboard: 'ChimeIn Pinyin keyboard suggesting 你好 on iPhone',
    examples: [
      ['Don’t ship', ' this build yet.', '\nLet Lisa check the API', ' tomorrow.'],
      ['Let’s meet on Tuesday,', ' sorry,', ' Wednesday', ' at 3 PM.'],
      ['Move tomorrow’s review', ' to', ' 3 PM.', ' Translate this.']
    ],
    finals: [null, 'Let’s meet on Wednesday at 3 PM.', '把明天的评审会改到下午三点。']
  }
};

let lang = 'zh';
let scene = 0;
let timer;
let copyTimer;
function showScreen(selected) {
  const name = selected.dataset.screen;
  for (const button of screenButtons) button.setAttribute('aria-pressed', button === selected);
  const image = $('#screen');
  image.src = $('#zoom').href = './media/' + name + '.webp';
  image.alt = strings[lang][name];
  image.width = name === 'models' ? 1160 : 1400;
  image.height = name === 'models' ? 1020 : 1304;
}
for (const button of screenButtons) button.addEventListener('click', () => showScreen(button));

// Local text-only examples. Never request a microphone or send the visitor's edits.
function setPlayback(playing) {
  clearTimeout(timer);
  timer = undefined;
  $('.wave').classList.toggle('playing', playing);
  replay.querySelector('use').setAttribute('href', playing ? '#stop' : '#play');
  replay.querySelector('.' + lang).textContent = strings[lang][playing ? 'stop' : 'play'];
}
function preview(count) {
  const parts = strings[lang].examples[scene];
  sentence.removeAttribute('contenteditable');
  sentence.setAttribute('aria-readonly', 'true');
  const marked = document.createElement('span');
  marked.textContent = parts[count - 1];
  sentence.replaceChildren(parts.slice(0, count - 1).join(''), marked);
}
function finish() {
  setPlayback(false);
  const text = strings[lang];
  const final = text.finals[scene] || text.examples[scene].join('');
  sentence.textContent = final;
  sentence.setAttribute('contenteditable', 'plaintext-only');
  sentence.setAttribute('aria-readonly', 'false');
  $('#result').textContent = final + ' ' + text.ready;
}
function play(index) {
  setPlayback(true);
  scene = index;
  sceneButtons.forEach((button, i) => button.setAttribute('aria-pressed', i === index));
  $('#result').textContent = '';
  const parts = strings[lang].examples[scene];
  let count = reduced.matches ? parts.length : 1;
  function next() {
    preview(count);
    const last = count === parts.length;
    count += 1;
    timer = setTimeout(last ? finish : next, last ? 1400 : 640);
  }
  next();
}
sceneButtons.forEach((button, index) => button.addEventListener('click', () => play(index)));
replay.addEventListener('click', () => timer ? finish() : play(scene));
sentence.addEventListener('focus', () => {
  if (sentence.isContentEditable) return;
  finish();
  getSelection().selectAllChildren(sentence);
  getSelection().collapseToEnd();
});

function setLanguage(code) {
  lang = code === 'en' ? 'en' : 'zh';
  const text = strings[lang];
  root.lang = lang === 'zh' ? 'zh-Hans' : 'en';
  document.title = $('meta[property="og:title"]').content = text.title;
  $('meta[name=description]').content = $('meta[property="og:description"]').content = $('.lead.' + lang).textContent;
  $('.phone img').alt = text.keyboard;
  $('.options').setAttribute('aria-label', text.settings);
  $('.scenes').setAttribute('aria-label', text.scenes);
  sentence.setAttribute('aria-label', text.edit);
  showScreen($('.options [aria-pressed=true]'));
  $('#result').textContent = '';
  setPlayback(false);
  preview(text.examples[scene].length);
}
setLanguage(new URL(location.href).searchParams.get('lang'));
$('#language').addEventListener('click', () => {
  setLanguage(lang === 'zh' ? 'en' : 'zh');
  const url = new URL(location.href);
  url.searchParams.set('lang', lang);
  history.replaceState(null, '', url);
});

$('#copy-build').addEventListener('click', async () => {
  const code = $('pre code');
  const label = $('#copy-build .' + lang);
  const text = strings[lang];
  clearTimeout(copyTimer);
  try {
    await navigator.clipboard.writeText(code.textContent);
    label.textContent = text.copied;
  } catch {
    getSelection().selectAllChildren(code);
    label.textContent = text.manual;
  }
  copyTimer = setTimeout(() => { label.textContent = text.copy; }, 2400);
});

// The decorative lines are fixed Bézier curves, independent of the demo.
const ribbon = document.querySelector('#ribbon');
for (let line = 0; line <= 48; line++) {
  const t = line / 48;
  const path = document.createElementNS(ribbon.namespaceURI, 'path');
  path.setAttribute('d', [
    `M-20 ${130 + 190 * t}`,
    `C120 ${-145 + 640 * t} 155 ${550 - 440 * t} 350 ${235 - 85 * t}`,
    'S610 210 720 210',
    `C835 210 890 ${55 + 285 * t} 1070 ${205 + 16 * t}`,
    `C1250 ${355 - 253 * t} 1320 ${-150 + 715 * t} 1460 ${172 + 92 * t}`,
  ].join(' '));
  path.setAttribute('opacity', String(.19 + .46 * Math.sin(t * Math.PI)));
  ribbon.append(path);
}
