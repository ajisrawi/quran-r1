# Quran for rabbit r1

An r1 creation that streams all 114 surahs from the reciters on [mp3quran.net](https://mp3quran.net).
It is a plain static site with no build step.

## Controls

| r1 control | Player | Lists |
|---|---|---|
| Scroll wheel | Volume | Move selection |
| Side button | Play / pause | Choose |
| Side button, double click | Next surah | |
| Side button, hold | Open surahs | Back |

Touch works everywhere. Tap a star to pin a reciter to the top.

On a computer: arrow up/down is the wheel, Enter is the side button, Escape is hold.

## Install

1. Host this folder on an https address, such as GitHub Pages.
2. Open `install.html` at that address on a computer.
3. Scan the QR code with the r1 camera.

## Run locally

    npx serve .

## Update the bundled reciters

The app loads the current list each time it opens, and uses the bundled copy if that fails.
To refresh the bundled copy and the icon:

    node scripts/build-data.mjs
