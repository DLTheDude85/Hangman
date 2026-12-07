# Hangman

> Guess the hidden word one letter at a time before the drawing is finished.

![Hangman screenshot](screenshot.webp)

**Play it live:** <https://devinleetech.com/games/hangman/index.html>  
Part of my [browser games collection](https://devinleetech.com/games.html) · Category: Puzzle and logic · Build level: Beginner to intermediate

## How to play

- Pick a category, then tap the on-screen letters or type on your keyboard.
- Each wrong letter costs a life and draws another part of the stick figure (6 lives).
- Press **Hint** to reveal a letter, at the cost of one life. Press Enter for a new word.

## Features

- Six word categories: animals, food, school, nature, sports and places
- Win and loss counts with a current and best win streak
- Hint button, on-screen keyboard and physical keyboard
- Gallows drawn as an SVG whose parts appear one by one

## What I built and what it shows

- Kept all the state of a round in one `game` object and redrew the screen from it, so the screen can never get out of sync with the rules.
- Drew the gallows as inline SVG so it scales cleanly with no image files.
- Made the word list easy to extend: add or remove words in one place.

## Tech

The board is built from normal HTML elements and styled with CSS, so it stays sharp at any size. The sounds are generated with the Web Audio API, so there are no audio files to download. It is a static site: no server, no build step and no external libraries, so it runs from any static host (I use GitHub and Cloudflare Pages).

## Files

```text
index.html  Page layout and the SVG gallows
style.css   All styling
script.js   Word lists, rules, drawing and stats
```

## Run it on your own computer

Open `index.html` in a browser. Nothing else is needed. (Optional: run `python3 -m http.server 8000` in this folder and open <http://localhost:8000/index.html>.)

## Customising

`WORDS` (the categories and words) and `MAX_LIVES` at the top of `script.js`. `MAX_LIVES` must match the number of `.part` pieces in the SVG. Each file starts with comments explaining how it is organised.

## Saved data

Chosen category, sound setting and stats (wins, losses, streaks), in `localStorage`. If the browser blocks storage (for example in private mode) the game still works, it just won't remember anything.

## Notes

- The **Back to Games** link in `index.html` points to `../../games.html`, the Games page of my website. If you run this folder on its own, change or remove that link.
- Works with mouse, touch and keyboard where the game allows it, on both phones and desktops.
