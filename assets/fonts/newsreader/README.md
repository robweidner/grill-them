# Newsreader for the Please Clarify social card

`app/clarify/social-card/route.tsx` reads these files to set the card in the same serif face as the page. The image renderer accepts only static `ttf`, `otf` and `woff` files, so these are static copies of the variable font.

- Source: `ofl/newsreader/Newsreader[opsz,wght].ttf` and `Newsreader-Italic[opsz,wght].ttf` from https://github.com/google/fonts, downloaded on 2026-12-11.
- License: SIL Open Font License 1.1, in `OFL.txt` beside these files. The license names no Reserved Font Name.
- Changes: fixed instances made with fontTools 4.61.1, then subset to Basic Latin and a few punctuation marks.
  - `Newsreader-Medium-Display.ttf`: weight 500, optical size 72 (the headline).
  - `Newsreader-MediumItalic-Display.ttf`: italic, weight 500, optical size 72 (the green accent).
  - `Newsreader-Regular-Text.ttf`: weight 400, optical size 36 (the "Please Clarify" mark).
