# GHB Player

## Features

* Great Highland Bagpipe: tunes are written in ABC with `K:HP` (G A B c d e f g a, with the F and C sharp), the note scroller and the note diagram show which holes of the chanter to cover, and the two tenor drones and the bass drone sound with the chanter, and the grace notes before a note are played and listed in the note scroller.
* Bootstrapped with [Webpack4 Boiler Plate](https://weareathlon.github.io/frontend-webpack-boilerplate/)
* Built on top of a customized version of [ABCJS](https://paulrosen.github.io/abcjs/)
* Build with local ABC files and add more ABC songs at runtime.
* Page View Mode to view the entire song in portait view instead of in a sliding scroller.
* Full Screen Mode with mobile compatibility in mind.
* Disable Repeating Segments to remove any repeating bars. This helps when you need to learn the song without scrolling everywhere.
* Realtime compatibility shows which notes are incompatible with the selected chanter.
* Open a tune and it starts playing at once: the audio is made in the background and the first seconds play while the rest is still being built.
* Drones that sound with the tune: switch each one off or on, move them up or down a semitone, and add an extra one (see [Drones](#drones)).
* The player's state (tune, tempo, transposition, tuning, page view, drones) is kept in the URL, so a link opens the player as you left it.
* Works on a phone: the controls are centred, a tune does not take over the screen when it starts, and the scrolling notes scroll by touch or wheel.
* Installable, and works offline: a service worker keeps the files of the build, and a new version is picked up when there is a connection.
* The tests run on GitHub Actions (Node 20 and 22) for every push and pull request to `master`.
* **Simple setup** instructions
  * Start development of a project right away with *simple*, *configured*, *browser synced*, *linter monitored* asset files.
* Example assets directory for reference and **demo** building of:
  * *JavaScript*
  * *SASS*
  * *Images*
  * *Fonts*
* Support for **assets optimization** for production:
  * **Minification** of *JavaScript* and *CSS* files.
  * **Inline** **images** / **fonts** files having file size below a *configurable* threshold value.
* Code style and formatting **linters** configuration and setup for:
  * *SASS*
  * *JavaScript*
* Latest [Webpack 4](https://github.com/webpack/webpack) - *JavaScript* module bundler.
* Latest [SASS/CSS](https://github.com/sass/node-sass) compiler based on `node-sass` which provides bindings to `libsass`.
* Latest [Babel 7](https://github.com/babel/babel) (`@babel/core`) - JavaScript compiler - _Use next generation JavaScript, today._
* Configured and ready to use **BrowserSync** plugin - `browser-sync-webpack-plugin`

## Custom ABC Directives

### BPM

* The BPM can be controlled using native abcjs implementation with major difficulties. A convenience directive was added to simplify this.
* The directive must be wrapped in double qoutes
```
Q: "BPM=100"
```

### Transposition

* Not reccomended, it's instead ideal to transpose the song to your preference before adding it to the player. 
* This will add additional steps to the rendering process which could introduce bugs and slower load times.
* This can be added to the Key header (K:) but do not specify this header twice or one will be ignored (as with all headers).
```
K: Amin transpose=1
```

### Setting the chanter tuning

* You can specify an interger value for tuning.
- `0` Bb (B flat)

```
K: Amin tuning=1
```

### Ommiting DMCA protected Songs

This is useful when you want to load a song in the loader without both committing it to git and deploying it to your production environment. I have several songs that are copyrighted and would otherwise feel best not making them available to the general public, yet still want it to load in my non-production environment:

> simply prefix the filename with `dmca-{songnamehere}.abc`

### Disabling Songs

This is useful when you want to disable a song without completely removing it from your project directory. Any file matching this criteria won't load in any environment(prod, dev or mobile) nor be commited to version control.

> simply prefix the filename with `disabled-{songnamehere}.abc` or put it in the `src/abc/disabled` folder.

## Drones

The tenor drones (drone 1, A3) and the bass drone (drone 2, A2, a little louder) sound with the chanter. The controls are in the Drones group:

* `Both`, `1` and `2` turn the drones off and on, together or one by one.
* The arrows move the drones up or down a semitone, up to an octave either way.
* `+` adds an extra drone, which starts on the bass drone and has its own arrows and mute button.

The state is in the URL: `dro` (drones on), `drd` (the drones that are off, as a mask: drone 1 is 1, drone 2 is 2), `drt` (their transposition in semitones), `dre` (the extra drone is on), `drx` (its transposition) and `drm` (it is muted).

## Instruments

The three players (Sackpipa, Tagelharpa and GHB) are copies of one codebase, and are kept so that everything but the instrument is the same file in each. What differs is the markup (`src/index.html`), the styles, the config, the images and the instrument, which is a class in `src/js/instruments/` that extends `base.js`. It supplies the tunings and the notes of each, the plugs and the drones, and says which of these the instrument has (its `capabilities`), so that the player has no code of its own for any one instrument.

## Requirements

* `node` : `^10 || ^12 || >=14`
* `npm`

# Setup

## Installation

1. Install all dependencies using `npm` clean install. 

```sh 
$ npm ci
```

> More on the clean install npm command can be read here [`npm ci`](https://docs.npmjs.com/cli/ci.html)

> You can still use `npm install` in cases the `npm ci` raises system error due to specific platform incompatibilities.

## Development / Build Assets

### Assets Source

* ABC files are located under `/src/abc/`
* _SASS_ files are located under `/src/scss/`
* _JavaScript_ files with support of _ES6 / ECMAScript 2016(ES7)_ files are located under `/src/js/`
* _Image_ files are located under `/src/images/`
* _Font_ files are located under `/src/fonts/`
* _HTML_ files are located under `/src/`

### Build Assets

```sh
$ npm run build
```

### Enable Source Files Watcher

```sh
$ npm run watch
```

> Define any other files that needs syncing in `files:[]` section under `BrowserSyncPlugin` in `webpack.config.js`

*BrowserSync UI* can be reached by default on this location: http://localhost:3001

## Testing

```
npm test
```

Jest runs the tests in `test/` (the vendored `src/js/abcjs` suite is not included).
Tests marked `test.failing` document known bugs: the suite stays green, and the change that
fixes a bug turns its test into a plain `test`. `npm run lint-js` lints `src/js/`.

The same tests run on GitHub Actions (`.github/workflows/test.yml`).
