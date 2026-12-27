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

## Files

| File | What it holds |
| --- | --- |
| `index.html` | The whole app. The word list is the `W` array, 50 words per topic, in topic order |
| `examples.json` | One example per word, in the same order: Chinese, pinyin, English |
| `links.js` | Character meanings, sound and meaning parts, opposites and pairs, extra words, and pinyin per character |
| `strokes/t0.json` to `t19.json` | Stroke data for the characters in each topic |
| `sw.js`, `manifest.webmanifest` | Offline use and installing |

There is no build step. Keep the words in order when editing: a word's position is its ID in saved progress.
To run it locally: `python3 -m http.server`, then open http://localhost:8000.

The example sentences were written by Claude and their pinyin was partly generated automatically. Corrections are welcome in `examples.json`.
The character meanings and most of the pairs in `links.js` were also written by Claude. The meanings are short memory aids, not dictionary entries.

## Credits

- [Hanzi Writer](https://hanziwriter.org) (MIT licence)
- Stroke data from [Make Me a Hanzi](https://github.com/skishore/makemeahanzi), Arphic Public License
- Sound and meaning parts adapted from the Make Me a Hanzi dictionary data, LGPL
- [LXGW WenKai](https://github.com/lxgw/LxgwWenKai) and Outfit fonts, SIL Open Font License
