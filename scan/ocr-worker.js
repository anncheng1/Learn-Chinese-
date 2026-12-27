// Reads Chinese text from a picture, on this device. The picture never leaves the phone.
// PaddleOCR PP-OCRv6 models, run by ONNX Runtime Web through eSearch-OCR.
import * as ort from './lib/ort.wasm.min.mjs';
import { init } from './lib/esearch-ocr.js';

ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = new URL('./lib/', import.meta.url).href;

// Rough sizes in bytes, for the progress bar on the first scan.
const FILES = { det: ['lib/det.onnx', 1780590], rec: ['lib/rec.onnx', 21159378], chars: ['lib/rec-chars.txt', 74947] };
const total = Object.values(FILES).reduce((a, f) => a + f[1], 0);
let got = 0;

async function load([path, size]) {
  const res = await fetch(new URL(path, import.meta.url));
  if (!res.ok) throw new Error('download');
  const buf = new Uint8Array(size), rd = res.body.getReader();
  let n = 0;
  for (;;) {
    const { done, value } = await rd.read();
    if (done) break;
    if (n + value.length > size) throw new Error('size');
    buf.set(value, n); n += value.length; got += value.length;
    postMessage({ progress: got / total });
  }
  return buf.slice(0, n).buffer; // a plain ArrayBuffer: the reader rejects typed arrays on ordinary pages
}

let engine;
const start = () => engine ??= (async () => {
  got = 0;
  const [det, rec, chars] = await Promise.all([load(FILES.det), load(FILES.rec), load(FILES.chars)]);
  return init({ ort, det: { input: det }, rec: { input: rec, decodeDic: new TextDecoder().decode(chars), optimize: { space: false } } });
})().catch(e => { engine = null; throw e; });

onmessage = async ({ data: { id, image } }) => {
  try {
    const e = await start();
    postMessage({ reading: true });
    const out = await e.ocr(image);
    postMessage({ id, lines: out.src.filter(l => l.text.trim() && l.mean > 0.5).map(l => ({ text: l.text, box: l.box })) });
  } catch (err) { postMessage({ id, error: String(err?.message || err) }); }
};
