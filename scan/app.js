{
const $ = i => document.getElementById(i), on = (i, f, e = 'click') => $(i).addEventListener(e, f);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt() + ';');
const day = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5);
const shuf = a => { a = [...a]; for (let i = a.length; i > 1;) { const j = Math.random() * i-- | 0; [a[i], a[j]] = [a[j], a[i]] } return a };
const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f\s'’-]/g, '').toLowerCase();
const STEP = [0, 1, 3, 7, 14, 30, 60, 120], KNOWN = 4, CATS = ['Signs', 'Menus', 'Books', 'Documents', 'Other'];
const isHan = c => /[\u3400-\u9fff]/.test(c);
let tm;
const toast = t => { $('toast').textContent = t; $('toast').hidden = false; clearTimeout(tm); tm = setTimeout(() => $('toast').hidden = true, 2800) };

// ---- saved words, in IndexedDB so the little photos fit. One record per word, keyed by its Simplified form.
const db = new Promise((ok, no) => { const r = indexedDB.open('zh-scan', 1); r.onupgradeneeded = () => r.result.createObjectStore('words', { keyPath: 'w' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) });
const tx = async f => { const t = (await db).transaction('words', 'readwrite'); f(t.objectStore('words')); return new Promise((ok, no) => { t.oncomplete = ok; t.onabort = t.onerror = () => no(t.error) }) };
const M = new Map(); // word -> record
const store = r => { M.set(r.w, r); return tx(s => s.put(r)).catch(() => toast('Could not save. This browser may be out of space or in private mode.')) };
let D = {}; try { D = JSON.parse(localStorage.getItem('zh-scan-days') || '{}') } catch {}
const tick = () => { D[day()] = (D[day()] || 0) + 1; try { localStorage.setItem('zh-scan-days', JSON.stringify(D)) } catch {} };
const due = () => [...M.values()].filter(r => r.due <= day()).sort((a, b) => a.due - b.due);

// ---- dictionary: word -> [simplified, traditional forms, pinyin, meanings, frequency, place in the 1,000 words, emoji, other readings]
let DICT, TRAD, SENT, longest = 10;
const dict = () => dict.p ??= fetch('lib/dict.txt').then(r => { if (!r.ok) throw 0; return r.text() }).then(t => {
  DICT = new Map(); TRAD = new Map();
  for (const l of t.split('\n')) { const a = l.split('\t'); DICT.set(a[0], a); if (a[1]) for (const x of a[1].split(',')) if (!TRAD.has(x)) TRAD.set(x, a[0]) }
}).catch(e => { dict.p = null; throw e });
const sents = () => sents.p ??= fetch('lib/sentences.txt').then(r => { if (!r.ok) throw 0; return r.text() }).then(t => SENT = t.split('\n').map(l => l.split('\t'))).catch(() => { sents.p = null; SENT = null });
let EX; const examples = () => examples.p ??= fetch('../examples.json').then(r => r.json()).then(a => EX = a).catch(() => { examples.p = null });
const look = w => DICT.get(w) || DICT.get(TRAD.get(w));
const gloss = a => a[3].split(';').slice(0, 2).join(';');

// Split text into words: the most likely path through the dictionary.
const LOG = Math.log(6e7);
function split(s) {
  const c = [...s], n = c.length, best = Array(n + 1).fill(-Infinity), from = []; best[0] = 0;
  for (let i = 0; i < n; i++) {
    const put = (j, v) => { if (best[i] + v > best[j]) { best[j] = best[i] + v; from[j] = i } };
    if (!isHan(c[i])) { let j = i + 1; while (j < n && !isHan(c[j])) j++; put(j, 0); continue }
    for (let j = i + 1; j <= Math.min(n, i + longest); j++) { if (!isHan(c[j - 1])) break;
      const a = look(c.slice(i, j).join('')); if (a) put(j, Math.log((+a[4] || 0) + (j - i > 1 ? 2 : 1)) - LOG - (j - i > 3 && +a[4] < 10 && a[5] === '' ? 9 : 0)) /* a set phrase such as 请勿吸烟 is split into its common words */; else if (j === i + 1) put(j, -LOG - 3) }
  }
  const o = []; for (let j = n; j > 0; j = from[j]) o.unshift(c.slice(from[j], j).join('')); return o;
}

// ---- speech
const voice = () => { const v = (self.speechSynthesis?.getVoices() || []).filter(v => /^(zh|cmn)/i.test(v.lang) && !/HK|yue|TW/i.test(v.lang)); return v.find(x => x.localService) || v[0] };
try { speechSynthesis.getVoices() } catch {}
function speak(t) { const v = voice(); if (!v) return toast('No Mandarin voice is available on this device'); speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.voice = v; u.lang = v.lang; u.rate = .8; speechSynthesis.speak(u) }

// ---- scan
let worker, job = 0, scan = null; // scan = {parts:[{text, words, lines}], canvas}
const cat = () => $('cat').value;
$('cat').innerHTML = $('dCat').innerHTML = CATS.map(c => `<option>${c}</option>`).join('');
try { $('cat').value = localStorage.getItem('zh-scan-cat') || 'Signs' } catch {}
on('cat', () => { try { localStorage.setItem('zh-scan-cat', cat()) } catch {} }, 'change');
on('bCam', () => $('fCam').click()); on('bPic', () => $('fPic').click());
for (const f of ['fCam', 'fPic']) on(f, e => { const x = e.target.files[0]; e.target.value = ''; if (x) read(x) }, 'change');

async function toCanvas(file, max) {
  const url = URL.createObjectURL(file), im = new Image(); im.src = url;
  try { await im.decode() } finally { URL.revokeObjectURL(url) }
  const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
  c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
  const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); return c;
}
// Files fetched before the offline helper took over are added to its store afterwards.
const keepOffline = async () => { try { const c = await caches.open('scan-lib-v1'); for (const f of ['ort.wasm.min.mjs', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm', 'esearch-ocr.js', 'det.onnx', 'rec.onnx', 'rec-chars.txt', 'dict.txt', 'sentences.txt', 'exceljs.min.js']) { const u = new URL('lib/' + f, location.href).href; if (!await c.match(u)) await c.add(u) } } catch {} };
function mode(m) { // start, work, found
  $('start').hidden = $('typed').hidden = m !== 'start'; $('work').hidden = m !== 'work'; $('found').hidden = m !== 'found'; $('again').hidden = m === 'start'; if (m === 'start') { $('shot').hidden = true; $('shot').innerHTML = ''; scan = null; job++ } }
on('again', () => { mode('start'); scrollTo(0, 0) });

async function read(file) {
  let c; try { c = await toCanvas(file, 1600) } catch { return toast('That picture could not be opened') }
  mode('work'); const me = ++job; $('shot').innerHTML = ''; $('shot').append(c); $('shot').hidden = false;
  const say = (t, p) => { $('workT').textContent = t; $('workB').hidden = p == null; $('workB').firstChild.style.width = 100 * (p || 0) + '%' };
  say('Getting ready…'); const words = dict(); words.catch(() => {});
  try {
    worker ??= new Worker('ocr-worker.js', { type: 'module' });
    const image = c.getContext('2d').getImageData(0, 0, c.width, c.height);
    const lines = await new Promise((ok, no) => {
      worker.onmessage = ({ data: d }) => { if (me !== job) return;
        if (d.progress != null) say(d.progress < 1 ? `Downloading the text reader, first time only (${Math.round(d.progress * 100)}%)` : 'Starting the text reader…', d.progress);
        else if (d.reading) say('Reading the Chinese…'); else if (d.id === me) d.error ? no(Error(d.error)) : ok(d.lines) };
      worker.onerror = e => { worker = null; no(e) }; worker.postMessage({ id: me, image }) });
    say('Finding the words…'); await words; if (me !== job) return;
    const han = lines.filter(l => [...l.text].some(isHan));
    if (!han.length) { mode('start'); return toast('No Chinese found. Try again closer, with the words level and in good light.') }
    $('shot').insertAdjacentHTML('beforeend', `<svg viewBox="0 0 ${c.width} ${c.height}">${han.map(l => `<polygon points="${l.box.map(p => p.map(Math.round).join(',')).join(' ')}"/>`).join('')}</svg>`);
    show(join(han), c); keepOffline();
  } catch (e) { if (me !== job) return; mode('start'); toast(navigator.onLine === false ? 'The text reader has not been downloaded yet. Connect to the internet and try again.' : 'The scan did not work. Check your connection and try again.'); console.warn(e) }
}
// Printed lines that run on belong to one sentence, so a word cut at the end of a line is found whole.
function join(lines) {
  const o = [], X = l => Math.min(...l.box.map(p => p[0])), R = l => Math.max(...l.box.map(p => p[0])), H = l => Math.hypot(l.box[3][0] - l.box[0][0], l.box[3][1] - l.box[0][1]);
  for (const l of lines) { const p = o.at(-1), a = p?.lines.at(-1);
    if (a && [...a.text].length >= 9 && !/[。！？!?：:]$/.test(a.text) && Math.abs(H(a) - H(l)) < H(a) * .35 && Math.abs(X(a) - X(l)) < H(a) * 2.5 && R(l) <= R(a) + H(a) * 2) { p.text += l.text; p.lines.push(l) } else o.push({ text: l.text, lines: [l] }) }
  return o }
function show(parts, canvas) { scan = { parts: parts.map(p => ({ ...p, words: split(p.text) })), canvas }; mode('found'); $('fix').hidden = true; all = false; paint() }
const typed = t => t.split(/\n+/).map(x => x.trim()).filter(Boolean).map(text => ({ text, lines: [] }));
async function useText(t, canvas) { if (![...t].some(isHan)) return toast('Type or paste some Chinese first'); try { await dict() } catch { return toast('The dictionary did not load. Check your connection and try again.') } show(typed(t), canvas) }
on('bText', () => useText($('paste').value)); on('fixOk', () => { const keep = scan; useText($('fixT').value, keep.canvas).then(() => { // keep each line's place in the photo when its text is only corrected
  if (scan !== keep && scan.parts.length === keep.parts.length) scan.parts.forEach((p, i) => p.lines = keep.parts[i].lines.length === 1 ? [{ ...keep.parts[i].lines[0], text: p.text }] : keep.parts[i].text === p.text ? keep.parts[i].lines : []) }) });
on('bFix', () => { $('fix').hidden = !$('fix').hidden; $('fix').style.display = 'grid'; $('fixT').value = scan.parts.map(p => p.text).join('\n') });

// Beginner words, left out of the suggestions. Any of them can still be tapped and saved.
const BASIC = new Set('我们 你们 他们 她们 它们 自己 大家 这个 那个 这些 那些 这里 那里 这儿 那儿 哪里 哪儿 什么 怎么 怎么样 为什么 多少 几个 一个 两个 三个 一些 一点 一下 一起 一样 非常 真的 已经 可以 可能 应该 不是 不要 不会 不能 不用 没有 还有 还是 就是 只是 但是 可是 不过 因为 所以 如果 虽然 而且 或者 然后 现在 今天 明天 昨天 今年 明年 去年 早上 上午 中午 下午 晚上 时候 时间 小时 分钟 星期 朋友 老师 学生 学校 同学 先生 小姐 爸爸 妈妈 哥哥 姐姐 弟弟 妹妹 孩子 儿子 女儿 中国 中文 汉语 吃饭 喝水 睡觉 起床 上班 下班 上学 回家 出去 进来 出来 回来 过来 起来 看见 听见 知道 觉得 喜欢 希望 认识 学习 工作 说话 告诉 帮助 开始 高兴 快乐 漂亮 好吃 谢谢 你好 再见 请问 东西 事情 问题 地方 里面 外面 上面 下面 前面 后面 旁边 电话 手机 电脑 电视 衣服 水果 苹果 米饭 鸡蛋 牛奶 周末 生日 名字'.split(' '));
const key = w => look(w)?.[0] || w;
const tapText = (words, p, hot) => words.map((w, k) => isHan(w[0]) ? `<button data-p="${p}" data-k="${k}" class="${M.has(key(w)) ? 'in ' : ''}${hot === k ? 'on' : ''}">${w}</button>` : esc(w)).join('').replace(/(<button[^>]*>[^<]*<\/button>)([，。！？、；：,.!?”》）]+)/g, '<span style="white-space:nowrap">$1$2</span>');
let known = {}; const loadKnown = () => { try { known = JSON.parse(localStorage.getItem('zh1000') || '{}').w || {} } catch {} };
let all = false;
function paint() { if (!scan) return;
  $('text').innerHTML = scan.parts.map((p, i) => `<div>${tapText(p.words, i)}</div>`).join('');
  $('gt').href = 'https://translate.google.com/?sl=zh-CN&tl=en&op=translate&text=' + encodeURIComponent(scan.parts.map(p => p.text).join('\n')); loadKnown();
  const seen = new Set(), l = []; scan.parts.forEach((p, i) => p.words.forEach((w, k) => { const a = isHan(w[0]) && look(w); if (!a || seen.has(a[0])) return; seen.add(a[0]);
    if (+a[4] < ([...w].length > 1 ? 60000 : 2500) && !BASIC.has(a[0]) && !(a[5] !== '' && known[a[5]]?.[0] >= KNOWN)) l.push([a, i, k]) }));
  $('useful').hidden = !l.length;
  $('uList').innerHTML = (all ? l : l.slice(0, 12)).map(([a, i, k]) => `<div class="item"><button class="open" data-p="${i}" data-k="${k}"><span class="zh" lang="zh-CN">${a[0]}</span><span>${esc(gloss(a))}<small>${esc(a[2])}</small></span></button><button data-save="${i},${k}" ${M.has(a[0]) ? 'disabled' : 'class="pri"'} aria-label="Save ${a[0]}">${M.has(a[0]) ? 'Saved' : 'Save'}</button></div>`).join('');
  $('uAll').hidden = all || l.length <= 12; $('uAll').textContent = `Show all ${l.length} words` }
on('uAll', () => { all = true; paint() });
on('found', async e => { const s = e.target.closest('[data-save]'), b = e.target.closest('[data-p]');
  if (s) { const [p, k] = s.dataset.save.split(',').map(Number); await add(ctx(p, k)); paint(); toast('Saved. It’s ready in Review.') } else if (b) open(ctx(+b.dataset.p, +b.dataset.k)) });
const ctx = (p, k) => ({ w: scan.parts[p].words[k], p, k, part: scan.parts[p], canvas: scan.canvas });

// The piece of the photo that holds the word.
function crop({ w, k, part, canvas }) { if (!canvas || !part?.lines.length) return '';
  let at = part.words.slice(0, k).join('').length, l; for (l of part.lines) { if (at < l.text.length) break; at -= l.text.length }
  const wide = c => c.charCodeAt() > 255 ? 1 : .55, sum = s => [...s].reduce((a, c) => a + wide(c), 0), full = sum(l.text) || 1, a = sum(l.text.slice(0, at)) / full, z = Math.min(1, a + sum(w) / full);
  const [A, B, C, E] = l.box, mix = (P, Q, t) => [P[0] + (Q[0] - P[0]) * t, P[1] + (Q[1] - P[1]) * t], pt = [mix(A, B, a), mix(A, B, z), mix(E, C, a), mix(E, C, z)];
  const xs = pt.map(q => q[0]), ys = pt.map(q => q[1]), h = Math.max(...ys) - Math.min(...ys), m = h * .18;
  const x = Math.max(0, Math.min(...xs) - m), y = Math.max(0, Math.min(...ys) - m), W = Math.min(canvas.width, Math.max(...xs) + m) - x, H = Math.min(canvas.height, Math.max(...ys) + m) - y; if (!(W > 4 && H > 4)) return '';
  return shrink(canvas, x, y, W, H) }
function shrink(src, x, y, W, H) { const s = Math.min(1, 360 / W, 220 / H), c = document.createElement('canvas'); c.width = Math.max(1, W * s); c.height = Math.max(1, H * s); c.getContext('2d').drawImage(src, x, y, W, H, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .72) }

async function example(w, a) { // from the 1,000 words, else the shortest natural sentence that really uses it as a word
  if (a?.[5] !== '' && a) { await examples(); const x = EX?.[a[5]]; if (x) return [x[0], x[2]] }
  await sents(); if (!SENT) return null; let n = 0;
  const hit = SENT.filter(s => s[0].includes(w)).map(s => [s, Math.abs(s[0].length - 11)]).sort((p, q) => p[1] - q[1]); for (const [s] of hit) { if (n++ > 25) break; if (split(s[0]).includes(w)) return s }
  return null }
// The sentence around the word, not the whole page.
const near = ({ w, k, part }) => { const a = part.words.slice(0, k).join(''), b = part.words.slice(k + 1).join(''); return (a.split(/[。！？!?]/).pop().slice(-60) + w + (b.match(/^[^。！？!?]*[。！？!?]?/)[0]).slice(0, 60)).trim() };
async function add(c) { const a = look(c.w), w = a?.[0] || c.w; if (M.has(w)) return M.get(w);
  const r = { w, t: a?.[1].split(',')[0] || '', py: a?.[2] || '', en: a?.[3] || '', src: c.part ? near(c) : '', eg: null, cat: cat(), pic: crop(c), emo: a?.[6] || '', note: '', at: Date.now(), box: 0, due: day(), ok: 0, no: 0 };
  await store(r); navigator.storage?.persist?.().catch(() => {}); r.eg = await example(w, a).catch(() => null); if (M.has(w)) await store(r); return r }

// ---- word sheet
let cur = null, turn = 0;
async function open(c) { cur = c; const me = ++turn; try { await dict() } catch { if (!M.has(c.w)) return toast('The dictionary did not load. Check your connection and try again.') } if (me !== turn) return;
  const a = DICT && look(c.w), w = a?.[0] || c.w, r = M.get(w); cur.key = w;
  $('dH').textContent = w; $('dPy').textContent = a?.[2] || r?.py || ''; const tr = a?.[1] || r?.t; $('dTr').textContent = tr ? 'Traditional: ' + tr.replace(/,/g, ' or ') : ''; $('dTr').hidden = !tr;
  $('dSave').textContent = r ? 'Saved in my vocabulary' : 'Save this word'; $('dSave').disabled = !!r;
  $('dEn').innerHTML = (a?.[3] || r?.en || 'Not in the dictionary. Look at its characters below, or correct the text.').split('; ').map(x => `<li>${esc(x)}</li>`).join('');
  $('dAlt').textContent = a?.[7] ? 'Also read ' + a[7].split('|').join('. Or ') : ''; $('dIn').hidden = !(a && a[5] !== ''); $('dIn').textContent = 'This is one of your 1,000 words.';
  const src = c.part ? c.part.words : r?.src && DICT ? split(r.src) : null; $('dSeen').hidden = !src || src.length < 2; if (src) { const hot = c.part ? c.k : src.findIndex(x => key(x) === w); $('dSrc').innerHTML = src.map((x, k) => k === hot ? `<span class="hot">${esc(x)}</span>` : esc(x)).join('') }
  const pic = r ? r.pic : crop(c), emo = r?.emo || a?.[6]; $('dMemS').hidden = !pic && !emo; $('dMem').innerHTML = (pic ? `<img src="${pic}" alt="The word in your photo">` : '') + (emo ? `<span role="img" aria-label="Picture for ${esc(w)}">${emo}</span>` : '');
  const cs = [...w].filter(isHan), P = self.LINKS?.chars || {}; $('dBk').hidden = cs.length < 2 || !DICT; if (DICT) $('dBk').querySelector('.bk').innerHTML = cs.map(x => `<button data-w="${x}"><b lang="zh-CN">${x}</b><small class="soft">${esc((P[w + '/' + x] || P[x] || look(x)?.[3] || '').split(';')[0])}</small></button>`).join('');
  // other dictionary words that touch this spot, in case the split picked the wrong one
  let more = []; if (c.part && DICT) { const t = [...c.part.text], at = [...c.part.words.slice(0, c.k).join('')].length, n = [...c.w].length; for (let i = Math.max(0, at - 3); i < at + n; i++) for (let j = Math.max(i + 2, at + 1); j <= Math.min(t.length, i + 6); j++) { const x = t.slice(i, j).join(''); if (x !== c.w && [...x].every(isHan) && look(x)) more.push(x) } }
  more = [...new Set(more)].filter(x => key(x) !== w).slice(0, 8); $('dMore').hidden = !more.length; $('dMore').querySelector('.bk').innerHTML = more.map(x => `<button data-at="${x}"><b lang="zh-CN">${x}</b><small class="soft">${esc(look(x)[3].split(';')[0])}</small></button>`).join('');
  $('dMine').hidden = !r; $('dDel').hidden = false; $('dDelQ').hidden = true; if (r) { $('dNote').value = r.note; $('dCat').value = r.cat }
  $('dEg').hidden = true; if (!$('dlg').open) $('dlg').showModal(); $('dlg').scrollTop = 0;
  const eg = r?.eg || (DICT && await example(w, a).catch(() => null)); if (me !== turn || !eg) return; $('dEg').hidden = false; $('dEz').innerHTML = esc(eg[0]).replaceAll(w, `<span class="hot">${w}</span>`); $('dEe').textContent = eg[1]; cur.eg = eg[0] }
on('dSave', async () => { const c = cur; await add(c); refresh(); if (cur === c) open(c) }); on('dSay', () => speak(cur.key)); on('dES', () => speak(cur.eg)); on('dX', () => $('dlg').close());
on('dlg', e => { if (e.target === $('dlg')) return $('dlg').close(); const w = e.target.closest('[data-w]'), a = e.target.closest('[data-at]');
  if (w) open({ w: w.dataset.w }); else if (a) { const p = cur.part, x = a.dataset.at, t = p.text, i = Math.max(0, t.indexOf(x, Math.max(0, p.words.slice(0, cur.k).join('').length - 3))), ws = [...(i ? split(t.slice(0, i)) : []), x, ...(i + x.length < t.length ? split(t.slice(i + x.length)) : [])]; p.words = ws; paint(); open({ ...cur, w: x, k: i ? split(t.slice(0, i)).length : 0 }) } });
on('dNote', () => { const r = M.get(cur.key); if (r) { r.note = $('dNote').value; store(r) } }, 'change'); on('dCat', () => { const r = M.get(cur.key); if (r) { r.cat = $('dCat').value; store(r); refresh() } }, 'change');
on('dPic', () => $('dFile').click()); on('dFile', async e => { const f = e.target.files[0], c0 = cur; e.target.value = ''; if (!f) return; try { const c = await toCanvas(f, 1000), r = M.get(c0.key); r.pic = shrink(c, 0, 0, c.width, c.height); await store(r); open(c0) } catch { toast('That picture could not be opened') } }, 'change');
on('dDel', () => { $('dDel').hidden = true; $('dDelQ').hidden = false }); on('dDelN', () => { $('dDel').hidden = false; $('dDelQ').hidden = true });
on('dDelY', async () => { const w = cur.key; M.delete(w); await tx(s => s.delete(w)).catch(() => {}); Q = Q.filter(x => x !== w); $('dlg').close(); refresh(); toast('Word removed') });
const refresh = () => { paint(); if (tab === 'words') words(); if (tab === 'home') home(); if (tab === 'review') review() };

// ---- my vocabulary
$('fCat').innerHTML = '<option value="">All categories</option>' + CATS.map(c => `<option>${c}</option>`).join('');
const state = r => r.box >= KNOWN ? 'Mastered' : r.due <= day() ? 'Due' : 'Learning';
function words() { const s = $('q').value.trim(), p = plain(s), c = $('fCat').value, o = $('fSort').value;
  const l = [...M.values()].filter(r => (!c || r.cat === c) && (!s || r.w.includes(s) || r.t.includes(s) || (p && plain(r.py).includes(p)) || r.en.toLowerCase().includes(s.toLowerCase()) || r.note.toLowerCase().includes(s.toLowerCase())))
    .sort((a, b) => o === 'py' ? plain(a.py).localeCompare(plain(b.py)) : o === 'due' ? a.due - b.due : o === 'old' ? a.at - b.at : b.at - a.at);
  $('wList').innerHTML = l.map(r => `<div class="item"><button class="open" data-w="${r.w}"><span class="zh" lang="zh-CN">${r.w}</span><span>${esc(gloss([, , , r.en]))}<small>${esc(r.py)}</small></span></button><span class="sm soft">${state(r)}</span></div>`).join('') || `<p class="soft">${M.size ? 'No words match.' : 'No words yet. Scan a sign or a menu and save the words you want to learn.'}</p>`;
  $('exp').hidden = !M.size; $('bkSave').disabled = !M.size }
on('q', words, 'input'); on('fCat', words, 'change'); on('fSort', words, 'change'); on('wList', e => { const b = e.target.closest('[data-w]'); if (b) open({ w: b.dataset.w }) });

// ---- review: spaced flashcards, and a ten-question quiz
let Q = [], shown = false, how = 'cards', z = null;
const ago = n => n === 1 ? 'tomorrow' : n < 30 ? `in ${n} days` : `in ${Math.round(n / 30)} month${n < 45 ? '' : 's'}`;
document.querySelector('.seg').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { how = b.dataset.m; z = null; start() } });
function start() { Q = due().map(r => r.w); shown = false; review() }
const idea = r => (r.pic ? `<img src="${r.pic}" alt="Your photo of the word">` : '') + (r.emo && !r.pic ? `<span style="font-size:64px;line-height:1.1">${r.emo}</span>` : '');
function review() { document.querySelectorAll('.seg button').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === how)); if (how === 'quiz') return quiz();
  Q = Q.filter(w => M.has(w)); const r = M.get(Q[0]); $('rN').textContent = r ? `${Q.length} left` : '';
  if (!r) { const n = Math.min(...[...M.values()].map(x => x.due)); $('rCard').innerHTML = `<p class="mid">${M.size ? 'All caught up' : 'No words to review yet'}</p><p>${M.size ? `Your next review is ${ago(Math.max(1, n - day()))}.` : 'Save a word from a scan and it appears here.'}</p>`; $('rBody').innerHTML = `<button class="pri wide" data-go="scan">Scan new words</button>`; return }
  $('rCard').innerHTML = `<p class="big" lang="zh-CN" style="${[...r.w].length > 4 ? 'font-size:44px' : ''}">${r.w}</p>${shown ? `<p class="mid">${esc(r.py)}</p>${idea(r)}` : ''}`;
  $('rBody').innerHTML = shown ? `<p style="font-size:20px;text-align:center">${esc(r.en.split('; ').slice(0, 3).join('; '))}</p>${r.eg ? `<div style="text-align:center"><p class="zh" style="font-size:22px" lang="zh-CN">${esc(r.eg[0]).replaceAll(r.w, `<span class="hot">${r.w}</span>`)}</p><p class="soft">${esc(r.eg[1])}</p></div>` : ''}${r.note ? `<p style="text-align:center"><b>My note:</b> ${esc(r.note)}</p>` : ''}
   <div class="grades"><button data-g="0">Again<small>later today</small></button><button data-g="1" class="pri">Good<small>${ago(STEP[Math.min(r.box + 1, 7)])}</small></button><button data-g="2">Easy<small>${ago(STEP[Math.min(r.box + 3, 7)])}</small></button></div><div class="row" style="justify-content:center"><button data-say="${r.w}">Listen</button><button data-w="${r.w}">Details</button></div>`
    : `<button class="pri wide" id="flip">Show answer</button><div class="row" style="justify-content:center"><button data-say="${r.w}">Listen</button></div>` }
function mark(r, g) { r.box = g ? Math.min(r.box + (g === 2 ? 3 : 1), 7) : 0; r.due = day() + STEP[r.box]; g ? r.ok++ : r.no++; tick(); return store(r) }
function quiz() { if (M.size < 1) { how = 'quiz'; $('rN').textContent = ''; $('rCard').innerHTML = '<p class="mid">No words to quiz yet</p><p>Save a word from a scan first.</p>'; $('rBody').innerHTML = '<button class="pri wide" data-go="scan">Scan new words</button>'; return }
  if (!DICT) { $('rCard').innerHTML = '<p>Loading…</p>'; $('rBody').innerHTML = ''; dict().then(() => tab === 'review' && how === 'quiz' && quiz(), () => { $('rCard').innerHTML = '<p>The dictionary did not load. Check your connection and try again.</p>' }); return }
  if (!z) { const d = shuf(due()), x = shuf([...M.values()].filter(r => r.due > day())); z = { l: [...d, ...x].slice(0, 10).map(r => r.w), n: 0, ok: 0, miss: [], o: null } }
  if (z.n >= z.l.length) { $('rN').textContent = ''; $('rCard').innerHTML = `<p class="mid" style="font-size:44px">${z.ok} of ${z.l.length}</p><p>${z.miss.length ? 'Look over the ones you missed.' : 'Every one correct.'}</p>`; $('rBody').innerHTML = `<div>${z.miss.map(w => M.get(w)).filter(Boolean).map(r => `<div class="item"><button class="open" data-w="${r.w}"><span class="zh">${r.w}</span><span>${esc(gloss([, , , r.en]))}<small>${esc(r.py)}</small></span></button></div>`).join('')}</div><button class="pri wide" id="qAgain">New quiz</button>`; return }
  const r = M.get(z.l[z.n]); if (!r) { z.l.splice(z.n, 1); return quiz() }
  if (!z.o) { z.pick = null; z.k = shuf(['zh', 'en', ...(voice() ? ['au'] : [])])[0]; const n = [...r.w].length, own = shuf([...M.values()].map(x => look(x.w)).filter(Boolean)), pool = z.pool ??= [...DICT.values()].filter(a => a[5] !== ''), bad = [], g = x => x.split(';')[0].toLowerCase();
    for (const a of [...own.slice(0, 2), ...shuf(pool)]) { if (bad.length === 3) break; if (a[0] !== r.w && ([...a[0]].length === n || n > 3 || n < 2) && ![r.en, ...bad.map(b => b[3])].some(e => g(e) === g(a[3]) || e.toLowerCase().includes(g(a[3])) || a[3].toLowerCase().includes(g(e))) && plain(a[2]) !== plain(r.py)) bad.push(a) }
    z.o = shuf([[r.w, , r.py, r.en], ...bad]) }
  const p = z.pick != null; $('rN').textContent = `${z.n + 1} of ${z.l.length}`; $('rCard').innerHTML = z.k === 'zh' ? `<p class="big" lang="zh-CN">${r.w}</p>${p ? `<p class="mid">${esc(r.py)}</p>` : ''}` : z.k === 'en' ? `<p class="mid">${esc(gloss([, , , r.en]))}</p>${r.emo ? `<span style="font-size:56px;line-height:1.1">${r.emo}</span>` : ''}` : `<button data-say="${r.w}" style="background:#0003;min-width:170px;min-height:80px;font-size:20px">Play the word</button>`;
  $('rBody').innerHTML = `<div class="opts">${z.o.map((a, i) => `<button data-o="${i}" ${p ? 'disabled' : ''} class="${p ? a[0] === r.w ? 'ok' : i === z.pick ? 'no' : '' : ''}">${z.k === 'zh' ? esc(gloss(a)) : `<span class="zh" lang="zh-CN">${a[0]}</span>`}${p && z.k !== 'zh' ? `<span class="sm soft">${esc(a[2])}, ${esc(a[3].split(';')[0])}</span>` : ''}</button>`).join('')}</div>${p ? `<button class="pri wide" id="qNext">${z.n + 1 < z.l.length ? 'Next' : 'See score'}</button>` : ''}` }
on('review', async e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.say) return speak(b.dataset.say); if (b.dataset.w) return open({ w: b.dataset.w });
  if (b.id === 'flip') { shown = true; review() } else if (b.dataset.g) { const r = M.get(Q.shift()); shown = false; if (b.dataset.g === '0') Q.splice(Math.min(4, Q.length), 0, r.w); mark(r, +b.dataset.g); review() }
  else if (b.dataset.o) { const r = M.get(z.l[z.n]); z.pick = +b.dataset.o; const ok = z.o[z.pick][0] === r.w; if (ok) { z.ok++; if (r.due <= day()) mark(r, 1); else { r.ok++; tick(); store(r) } } else { z.miss.push(r.w); r.no++; r.box = Math.min(r.box, 1); r.due = day(); tick(); store(r) } quiz() }
  else if (b.id === 'qNext') { z.n++; z.o = null; quiz(); if (z.n < z.l.length && z.k === 'au') speak(z.l[z.n]) } else if (b.id === 'qAgain') { z = null; quiz() } });

// ---- home and progress
const nums = x => x.map(([n, t]) => `<div><b>${n}</b>${t}</div>`).join(''), mastered = () => [...M.values()].filter(r => r.box >= KNOWN).length;
function home() { $('hNums').innerHTML = nums([[M.size, 'words collected'], [mastered(), 'words mastered'], [due().length, 'due for review']]) }
function stats() { let n = 0, d = day(); if (!D[d]) d--; while (D[d--]) n++; $('sNums').innerHTML = nums([[M.size, 'words collected'], [mastered(), 'words mastered'], [due().length, 'due for review'], [n, 'day streak'], [D[day()] || 0, 'answers today'], [[...M.values()].filter(r => r.at > Date.now() - 7 * 864e5).length, 'new this week']]);
  const L = Array.from({ length: 14 }, (_, i) => day() - 13 + i), m = Math.max(1, ...L.map(x => D[x] || 0)); $('days').innerHTML = L.map(x => `<div>${D[x] || ''}<i style="height:${80 * (D[x] || 0) / m}px;min-height:2px"></i>${new Date(x * 864e5).getUTCDate()}</div>`).join('');
  const c = CATS.map(k => [k, [...M.values()].filter(r => r.cat === k).length]), t = Math.max(1, ...c.map(x => x[1])); $('byCat').innerHTML = c.map(([k, v]) => `<div><span>${k}</span><i style="width:${100 * v / t}%"></i><span>${v}</span></div>`).join('') }

// ---- Excel: a sheet in the same columns as the 1,000-word workbook, plus where each word came from
const lib = u => lib[u] ??= new Promise((ok, no) => { const s = document.createElement('script'); s.src = u; s.onload = ok; s.onerror = () => { lib[u] = null; s.remove(); no(Error('load')) }; document.head.append(s) });
const save = (b, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 3e4) };
async function excel(file) { const say = t => $('xMsg').textContent = t; say('Preparing the workbook…');
  try { await lib('lib/exceljs.min.js'); const wb = new ExcelJS.Workbook(), name = 'My scanned words'; if (file) await wb.xlsx.load(await file.arrayBuffer());
    const like = wb.worksheets.find(s => s.getCell('A1').value === 'No.' && s.getCell('B1').value === 'Chinese'), old = wb.getWorksheet(name), pos = old?.orderNo; if (old) wb.removeWorksheet(old.id);
    const s = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] }); if (pos != null) s.orderNo = pos;
    s.columns = [['No.', 7], ['Chinese', 16], ['Pinyin', 20], ['English meaning', 36], ['Example sentence (Chinese)', 40], ['Example sentence (English)', 44], ['Reviewed', 11], ['Traditional', 14], ['Category', 13], ['Where you saw it', 36], ['Memory note', 30], ['Date saved', 13]].map(([header, width]) => ({ header, width }));
    [...M.values()].sort((a, b) => a.at - b.at).forEach((r, i) => { const d = new Date(r.at); s.addRow([i + 1, r.w, r.py, r.en, r.eg?.[0] || '', r.eg?.[1] || '', r.ok + r.no ? '☑' : '☐', r.t, r.cat, r.src, r.note, new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))]) });
    const H = like?.getRow(1), B = like?.getRow(2), cp = x => x && JSON.parse(JSON.stringify(x));
    s.eachRow((row, n) => { if (n === 1 && H?.height) row.height = H.height; row.eachCell({ includeEmpty: true }, (c, k) => { const m = (n === 1 ? H : B)?.getCell(Math.min(k, 7)); if (m) c.style = cp(m.style) || {}; else if (n === 1) { c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFC3231B' } } } c.alignment = { ...c.alignment, wrapText: true, vertical: 'middle' }; if (n > 1 && k === 12) c.numFmt = 'yyyy-mm-dd' }) });
    s.autoFilter = { from: 'A1', to: { row: 1, column: 12 } };
    const out = await wb.xlsx.writeBuffer(); save(new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), file ? file.name.replace(/\.xlsx$/i, '') + ' with my words.xlsx' : 'My scanned words.xlsx'); say(`Exported ${M.size} word${M.size === 1 ? '' : 's'}. Check your downloads.`) }
  catch (e) { console.warn(e); say(e.message === 'load' ? 'The Excel tool did not load. Check your connection and try again.' : 'That file could not be opened. Choose an .xlsx workbook.') } }
on('xNew', () => excel()); on('xAdd', () => $('xFile').click()); on('xFile', e => { const f = e.target.files[0]; e.target.value = ''; if (f) excel(f) }, 'change');

// ---- backup
on('bkSave', () => { const d = new Date(), p = n => String(n).padStart(2, '0'); save(new Blob([JSON.stringify({ app: 'zh-scan', words: [...M.values()], days: D })], { type: 'application/json' }), `my-chinese-backup-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.json`) });
on('bkLoad', () => $('bkFile').click());
on('bkFile', async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const o = JSON.parse(await f.text()); if (o.app !== 'zh-scan' || !Array.isArray(o.words)) throw 0; let n = 0; const num = (x, d) => Number.isFinite(x) ? x : d, str = x => typeof x === 'string' ? x : '';
  for (const r of o.words) { if (typeof r?.w !== 'string' || !/^[\u3400-\u9fff]{1,20}$/.test(r.w) || M.has(r.w)) continue; n++; await store({ w: r.w, t: str(r.t), py: str(r.py), en: str(r.en), src: str(r.src), eg: Array.isArray(r.eg) ? r.eg.slice(0, 2).map(str) : null, cat: CATS.includes(r.cat) ? r.cat : 'Other', pic: /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(r.pic) ? r.pic : '', emo: str(r.emo).replace(/[<>&"']/g, '').slice(0, 12), note: str(r.note), at: num(r.at, Date.now()), box: Math.min(7, Math.max(0, num(r.box, 0) | 0)), due: num(r.due, day()), ok: num(r.ok, 0), no: num(r.no, 0) }) }
  for (const k in o.days || {}) if (/^\d+$/.test(k) && Number.isFinite(o.days[k])) D[k] = Math.max(D[k] || 0, o.days[k]); try { localStorage.setItem('zh-scan-days', JSON.stringify(D)) } catch {} words(); toast(`Restored ${n} word${n === 1 ? '' : 's'}`) } catch { toast('That file is not a backup from this app') } }, 'change');

// ---- sections
const TABS = ['home', 'scan', 'words', 'review', 'stats']; let tab;
function go(t) { tab = t; for (const x of TABS) $(x).hidden = x !== t; document.querySelectorAll('nav button').forEach(b => b.dataset.go === t ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')); if (location.hash.slice(1) !== t) history.replaceState(null, '', '#' + t);
  if (t === 'home') home(); if (t === 'words') words(); if (t === 'stats') stats(); if (t === 'review') { z = null; start() } if (t === 'scan') { dict().catch(() => {}); paint() } scrollTo(0, 0) }
document.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go) });
addEventListener('hashchange', () => { const h = location.hash.slice(1); if (h !== tab && TABS.includes(h)) go(h) });
db.then(d => new Promise(ok => { const r = d.transaction('words').objectStore('words').getAll(); r.onsuccess = () => { r.result.forEach(x => M.set(x.w, x)); ok() }; r.onerror = ok }), () => toast('Words cannot be saved in this browser window')).then(() => { const h = location.hash.slice(1); go(TABS.includes(h) ? h : 'home') });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('../sw.js', { scope: '../' }).catch(() => {});
}
