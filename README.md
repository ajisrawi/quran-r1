# Quran for rabbit r1

An r1 creation that streams all 114 surahs from the reciters on [mp3quran.net](https://mp3quran.net).
It also has a Mushaf reader: the 604 pages of the Madinah Mushaf, with the verse being recited highlighted.
It is a plain static site with no build step.

## Controls

| r1 control | Player | Mushaf | Lists |
|---|---|---|---|
| Scroll wheel | Volume | Turn the screen | Move selection |
| Side button | Play / pause | Play / pause | Choose |
| Side button, double click | Next surah | Next screen | |
| Side button, hold | Open surahs | Close | Back |

Touch works everywhere. In the Mushaf, tap a verse to hear it, swipe to turn the page, and tap the top line for the buttons (index, play, night colors). Nothing scrolls: each page is cut into screens of whole lines, shown as 2/4 beside the page number. Tap a star to pin a reciter to the top.

On a computer: arrow up/down is the wheel, Enter is the side button, Escape is hold.

## Install

1. Host this folder on an https address, such as GitHub Pages.
2. Open `install.html` at that address on a computer.
3. Scan the QR code with the r1 camera.

## Run locally

    npx serve .

## Quran text

`data/mushaf.json` holds the King Fahd Complex (KFGQPC) Hafs text, from [quran.com](https://quran.com).
Never edit it by hand. `node scripts/build-mushaf.mjs` rebuilds it and stops if the letters of any verse differ
from the [Tanzil Project](https://tanzil.net) text. Vowel signs are encoded differently in the two sources and are not compared.

Ta'anuq (mu'anaqah) stops follow the Indo-Pak text on quran.com: 34 pairs, stored as word positions in the same file
and drawn over the words, so the text itself stays unaltered. Add `--list` to the command above to print them.

Verse highlighting uses timings from mp3quran.net. It works for Hafs recitations that have them; other readings number verses differently.

## Update the bundled reciters

The app loads the current list each time it opens, and uses the bundled copy if that fails.
To refresh the bundled copy and the icon:

    node scripts/build-data.mjs
