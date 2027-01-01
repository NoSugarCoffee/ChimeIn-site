const root = document.documentElement;
const description = document.querySelector('meta[name="description"]');
const defaultTitle = document.title;
const defaultDescription = description.content;

document.querySelector('#language').addEventListener('click', () => {
  const english = root.lang !== 'en';
  root.lang = english ? 'en' : 'zh-Hans';
  document.querySelector('.steps').setAttribute('aria-label', english ? 'Dictation demo' : '听写示例');
  document.title = english ? 'ChimeIn · Local-first, model-neutral voice input for Mac' : defaultTitle;
  description.content = english
    ? 'Local-first, cloud-optional, model-neutral voice input for Mac. Rust-native app shell with local Metal ASR on Apple silicon—swap speech and text models freely with explicit voice commands.'
    : defaultDescription;
});

const steps = document.querySelectorAll('.steps button');
const examples = document.querySelectorAll('#example > div');
const next = document.querySelector('#next');
const labels = next.querySelectorAll(':scope > span');
let current = 0;

function showStep(index) {
  current = index;
  steps.forEach((button, i) => {
    button.setAttribute('aria-pressed', String(i === index));
    examples[i].hidden = labels[i].hidden = i !== index;
  });
}

steps.forEach((button, i) => button.addEventListener('click', () => showStep(i)));
next.addEventListener('click', () => showStep((current + 1) % steps.length));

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
