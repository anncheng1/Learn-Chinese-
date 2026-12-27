# Learn Chinese: 1,000 words

A web app for learning 1,000 intermediate Chinese words in 20 topics.

**Open it:** https://anncheng1.github.io/Learn-Chinese-/

- **Learn:** flashcards with spaced repetition and an example sentence for every word
- **Quiz:** meaning, pinyin, characters, listening, opposites and building words from their characters
- **Links:** opposites and pairs side by side, and the characters that build many words
- **Write:** stroke-by-stroke character practice
- **Words:** search by Chinese, pinyin or English, and back up or restore progress

On a phone, use **Add to Home Screen** to install it. After the first visit it works offline.
Progress is saved only in the browser it was made in, so save a backup from the Words page to move it.

## My Chinese scanner

**Open it:** https://anncheng1.github.io/Learn-Chinese-/scan/

Photograph a sign, menu or book, tap any word to see its pinyin, meaning and an example, and save it. Saved words get spaced flashcards, a quiz and an Excel export that adds a sheet to an existing workbook. Photos are read on the device and are not uploaded. Saved words live in the browser (IndexedDB `zh-scan`).

## Files

| File | What it holds |
| --- | --- |
| `index.html` | The whole app. The word list is the `W` array, 50 words per topic, in topic order |
| `examples.json` | One example per word, in the same order: Chinese, pinyin, English |
| `links.js` | Character meanings, sound and meaning parts, opposites and pairs, extra words, and pinyin per character |
| `strokes/t0.json` to `t19.json` | Stroke data for the characters in each topic |
| `scan/index.html`, `scan/app.js` | The scanner page |
| `scan/ocr-worker.js` | Reads Chinese text from a photo |
| `scan/lib/` | Text reader, dictionary (`dict.txt`) and sentences. Kept offline once downloaded, so raise `LIB` in `sw.js` when one changes |
| `sw.js`, `manifest.webmanifest` | Offline use and installing |

There is no build step. Keep the words in order when editing: a word's position is its ID in saved progress.
To run it locally: `python3 -m http.server`, then open http://localhost:8000.

The example sentences were written by Claude and their pinyin was partly generated automatically. Corrections are welcome in `examples.json`.
The character meanings and most of the pairs in `links.js` were also written by Claude. The meanings are short memory aids, not dictionary entries.

## Credits

- Text recognition: [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR) PP-OCRv6 models and [eSearch-OCR](https://github.com/xushengfeng/eSearch-OCR) (Apache 2.0), [ONNX Runtime Web](https://onnxruntime.ai) (MIT)
- Dictionary: [CC-CEDICT](https://cc-cedict.org) ([CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)), shortened and reformatted in `scan/lib/dict.txt`, which stays under the same licence. Word frequencies from [jieba](https://github.com/fxsjy/jieba) (MIT), picture names from [emojilib](https://github.com/muan/emojilib) (MIT)
- Scanner example sentences: [Tatoeba](https://tatoeba.org) (CC BY 2.0 FR), converted to Simplified
- Excel files: [ExcelJS](https://github.com/exceljs/exceljs) (MIT)
- [Hanzi Writer](https://hanziwriter.org) (MIT licence)
- Stroke data from [Make Me a Hanzi](https://github.com/skishore/makemeahanzi), Arphic Public License
- Sound and meaning parts adapted from the Make Me a Hanzi dictionary data, LGPL
- [LXGW WenKai](https://github.com/lxgw/LxgwWenKai) and Outfit fonts, SIL Open Font License
