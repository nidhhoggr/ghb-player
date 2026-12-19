import makePlayer from "./support/makePlayer";
import GreatHighlandBagpipe from "../src/js/instruments/ghb";
import Instrument from "../src/js/instruments/sackpipa";
import FakeInstrument from "./support/fakeInstrument";
import CustomSelect from "../src/js/vanilla-js-dropdown";
import { FakeElement, installFakeDom } from "./support/fakeDom";
import testConfig from "./support/config";

const instrumentConfig = testConfig.instrument;

// _updateTuning does the real work (re-renders the tune); stand in for it with what matters
// here: it switches the instrument to the tuning at that index.
function playerWithFakeTuning() {
  const player = makePlayer();
  player._updateTuning = jest.fn((index) => {
    player.instrument.setTuningKey(player.instrument.possibleTunings[index]);
  });
  return player;
}

describe("tuning buttons", () => {
  test("tuningDown steps through the tunings and wraps to the first", () => {
    const player = playerWithFakeTuning();
    const seen = [];
    for (let i = 0; i < 4; i++) {
      player.tuningDown();
      seen.push(player.instrument.tuningKey);
    }
    expect(seen).toEqual(["D/G", "C/F", "E/A", "D/G"]);
    expect(player._updateTuning.mock.calls.map(([index]) => index)).toEqual([1, 2, 0, 1]);
  });

  test("tuningUp steps back through the tunings and wraps to the last", () => {
    const player = playerWithFakeTuning();
    const seen = [];
    for (let i = 0; i < 4; i++) {
      player.tuningUp();
      seen.push(player.instrument.tuningKey);
    }
    expect(seen).toEqual(["C/F", "D/G", "E/A", "C/F"]);
    expect(player._updateTuning.mock.calls.map(([index]) => index)).toEqual([2, 1, 0, 2]);
  });

  test("passes the tuning it came from", () => {
    const player = playerWithFakeTuning();
    player.tuningDown();
    expect(player._updateTuning).toHaveBeenCalledWith(1, { from: 0 });
  });

  test("after wrapping, the instrument's index and pitch range match the tuning", () => {
    const player = playerWithFakeTuning();
    const first = { ...player.instrument.pitchRange };
    player.tuningDown();
    player.tuningDown();
    player.tuningDown();
    expect(player.instrument.tuningKey).toBe("E/A");
    expect(player.instrument.tuningKeyIndex).toBe(0);
    expect(player.instrument.pitchRange).toEqual(first);
  });
});

describe("plug groups from the URL", () => {
  const restore = (clientParams) => {
    const player = makePlayer({ clientParams });
    player.instrumentReload = jest.fn();
    player.setCurrentSongFromClientParam = jest.fn();
    player.processClientParams(player.evaluateClientParams());
    return player;
  };

  test("fgp=0 unplugs the first group (it defaults to plugged)", () => {
    expect(makePlayer().instrumentOptions.isFirstGroupPlugged).toBe(true);
    expect(restore({ fgp: "0" }).instrumentOptions.isFirstGroupPlugged).toBe(false);
  });

  test("fgp=1 plugs the first group", () => {
    expect(restore({ fgp: "1" }).instrumentOptions.isFirstGroupPlugged).toBe(true);
  });

  test("sgp=1 plugs the second group, and sgp=0 leaves it unplugged", () => {
    expect(restore({ sgp: "1" }).instrumentOptions.isSecondGroupPlugged).toBe(true);
    expect(restore({ sgp: "0" }).instrumentOptions.isSecondGroupPlugged).toBe(false);
  });

  test("sgp=0 turns off a second group that was on", () => {
    const player = makePlayer({ clientParams: { sgp: "0" } });
    player.instrumentOptions.isSecondGroupPlugged = true;
    player.instrumentReload = jest.fn();
    player.setCurrentSongFromClientParam = jest.fn();
    player.processClientParams(player.evaluateClientParams());
    expect(player.instrumentOptions.isSecondGroupPlugged).toBe(false);
  });

  test("leaves both alone when the URL has neither", () => {
    const player = restore({});
    expect(player.instrumentOptions.isFirstGroupPlugged).toBe(true);
    expect(player.instrumentOptions.isSecondGroupPlugged).toBe(false);
  });
});

describe("durational margins from the URL", () => {
  const withButtons = (clientParams) => {
    const player = makePlayer({ clientParams });
    const button = () => ({ hide: jest.fn(), show: jest.fn() });
    player.domBinding = { disableDurationalMargins: button(), enableDurationalMargins: button() };
    return player;
  };

  test("ddm=1 disables them", () => {
    const player = withButtons({ ddm: "1" });
    player.disableDurationalMarginsFromClientParam();
    expect(player.isEnabled.disableDurationalMargins).toBe(true);
    expect(player.domBinding.enableDurationalMargins.show).toHaveBeenCalled();
  });

  test("drs=1 alone does not disable them", () => {
    const player = withButtons({ drs: "1" });
    player.disableDurationalMarginsFromClientParam();
    expect(player.isEnabled.disableDurationalMargins).toBe(false);
    expect(player.domBinding.enableDurationalMargins.show).not.toHaveBeenCalled();
  });

  test("ddm=0 leaves them enabled", () => {
    const player = withButtons({ ddm: "0" });
    player.disableDurationalMarginsFromClientParam();
    expect(player.isEnabled.disableDurationalMargins).toBe(false);
  });
});

describe("handleError", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  function errorPlayer(overrides = {}) {
    const player = makePlayer();//replaces the global window
    global.window.location.reload = jest.fn();
    Object.assign(player.options, { errorReloadLimit: 5, errorReloadDisabled: false, errorReloadResetDuration: 20000 }, overrides);
    //updateState normally persists and then calls onFinish; run it straight through
    player.updateState = jest.fn((args) => args.onFinish?.());
    return player;
  }

  test("reloads with the error count bumped, after a delay", () => {
    const player = errorPlayer();
    player.handleError({ message: "boom" });
    expect(player.updateState).not.toHaveBeenCalled();
    jest.advanceTimersByTime(2000);
    expect(player.updateState).toHaveBeenCalledWith(expect.objectContaining({ errorReloadCount: 1 }));
    expect(window.location.reload).toHaveBeenCalledTimes(1);
  });

  test("a rejected promise (PromiseRejectionEvent) is handled", () => {
    const player = errorPlayer();
    player.handleError({ reason: new Error("rejected") });
    jest.advanceTimersByTime(2000);
    expect(window.location.reload).toHaveBeenCalledTimes(1);
  });

  test("an AudioBufferSourceNode error does not reload", () => {
    const player = errorPlayer();
    const reason = new Error("Failed to set the 'buffer' property on 'AudioBufferSourceNode': nope");
    player.handleError({ reason });//unhandledrejection
    player.handleError({ message: reason.message });//error event
    jest.advanceTimersByTime(2000);
    expect(player.updateState).not.toHaveBeenCalled();
    expect(window.location.reload).not.toHaveBeenCalled();
  });

  test("does not reload when errorReloadDisabled", () => {
    const player = errorPlayer({ errorReloadDisabled: true });
    player.handleError({ message: "boom" });
    jest.advanceTimersByTime(2000);
    expect(window.location.reload).not.toHaveBeenCalled();
  });

  test("at the limit it stops reloading and resets the count after errorReloadResetDuration", () => {
    const player = errorPlayer();
    player.errorReloadCount = 5;
    player.handleError({ message: "boom" });
    jest.advanceTimersByTime(2000);
    expect(window.location.reload).not.toHaveBeenCalled();
    expect(player.errorReloadCount).toBe(5);
    jest.advanceTimersByTime(18000);
    expect(player.errorReloadCount).toBe(0);
  });
});

describe("onKeyDown", () => {
  function keyPlayer() {
    const player = makePlayer();
    player.ldCover = { isOn: () => false };
    Object.assign(player, {
      start: jest.fn(),
      songPrev: jest.fn(),
      songNext: jest.fn(),
      reloadWindow: jest.fn(),
      enableFullscreen: jest.fn(),
    });
    return player;
  }
  const key = (keyCode, extra = {}) => ({ keyCode, preventDefault: jest.fn(), ...extra });
  const { keyCodes } = makePlayer().playerOptions;

  test.each([
    ["prev", "songPrev"],
    ["play", "start"],
    ["next", "songNext"],
    ["refresh", "reloadWindow"],
    ["esc", "reloadWindow"],
    ["fullscreen", "enableFullscreen"],
  ])("%s runs %s and stops the browser acting on the key too", (name, method) => {
    const player = keyPlayer();
    const evt = key(keyCodes[name]);
    player.onKeyDown(evt);
    expect(player[method]).toHaveBeenCalledTimes(1);
    expect(evt.preventDefault).toHaveBeenCalled();
  });

  test("F5 is not left to the browser (it would reload without the player's state)", () => {
    const player = keyPlayer();
    const evt = key(116);
    player.onKeyDown(evt);
    expect(evt.preventDefault).toHaveBeenCalled();
  });

  test("other keys are left alone", () => {
    const player = keyPlayer();
    const evt = key(65);
    player.onKeyDown(evt);
    expect(evt.preventDefault).not.toHaveBeenCalled();
    expect(player.start).not.toHaveBeenCalled();
  });

  test("ignores shortcuts while the song editor is open", () => {
    const player = keyPlayer();
    player.ldCover = { isOn: () => true };
    const evt = key(keyCodes.play);
    player.onKeyDown(evt);
    expect(player.start).not.toHaveBeenCalled();
    expect(evt.preventDefault).not.toHaveBeenCalled();
  });

  test("ignores keys typed into an input", () => {
    const player = keyPlayer();
    const evt = key(keyCodes.fullscreen, { target: { tagName: "INPUT" } });
    player.onKeyDown(evt);
    expect(player.enableFullscreen).not.toHaveBeenCalled();
    expect(evt.preventDefault).not.toHaveBeenCalled();
  });
});

describe("noteScrollerItemOnClick", () => {
  function clickPlayer() {
    const player = makePlayer();
    player.assessState = jest.fn();
    player.synthControl = { randomAccessBy: jest.fn() };
    player.audioParams = { visualObj: { noteTimings: { 2: { start: 0 } } } };
    return player;
  }

  //a note's <section>, the h4/div inside it, and the pnWrapper div around it
  function noteDom(ensindex = "7") {
    const section = {
      localName: "section",
      dataset: { ensindex, notetimingindex: "2", percentage: "0_5" },
      closest: (sel) => (sel === "section[data-ensindex]" ? section : null),
      querySelector: () => null,
    };
    const child = { localName: "h4", closest: (sel) => (sel === "section[data-ensindex]" ? section : null), querySelector: () => null };
    const wrapper = { localName: "div", closest: () => null, querySelector: (sel) => (sel === "section[data-ensindex]" ? section : null) };
    return { section, child, wrapper };
  }

  test.each(["section", "child", "wrapper"])("a click on the %s seeks to the note and records its index", (where) => {
    const player = clickPlayer();
    const dom = noteDom("7");
    player.noteScrollerItemOnClick({ target: dom[where] });
    expect(player.assessState).toHaveBeenCalledWith({ currentNoteIndex: 7 });
    expect(player.synthControl.randomAccessBy).toHaveBeenCalledWith({ percent: 0.5 });
  });

  test("an explicit currentNoteIndex wins", () => {
    const player = clickPlayer();
    const dom = noteDom("7");
    player.getNoteScrollerItem = () => dom.section;
    player.noteScrollerItemOnClick(undefined, { currentNoteIndex: 3 });
    expect(player.assessState).toHaveBeenCalledWith({ currentNoteIndex: 3 });
  });

  test("a click that is not on a note does nothing", () => {
    const player = clickPlayer();
    player.noteScrollerItemOnClick({ target: { closest: () => null, querySelector: () => null } });
    player.noteScrollerItemOnClick(undefined);
    player.noteScrollerItemOnClick({});
    expect(player.assessState).not.toHaveBeenCalled();
    expect(player.synthControl.randomAccessBy).not.toHaveBeenCalled();
  });
});

describe("abc clickListener", () => {
  function listenerPlayer() {
    const player = makePlayer();
    player.noteScrollerItemOnClick = jest.fn();
    player.assessState = jest.fn();
    player.setNoteDiagram = jest.fn();
    player.synthControl = { visualObj: { millisecondsPerMeasure: () => 1000 } };
    player.abcjs = { synth: { playEvent: jest.fn(() => Promise.resolve()) } };
    return player;
  }

  //clickListener returns nothing; let the playEvent promise settle
  const settle = () => new Promise((resolve) => setImmediate(resolve));

  test("a clicked note selects it in the scroller", () => {
    const player = listenerPlayer();
    player.abcOptions.clickListener({ midiPitches: [{ cmd: "note", pitch: 60, duration: 1, ensIndexes: [4] }] });
    return settle().then(() => {
      expect(player.noteScrollerItemOnClick).toHaveBeenCalledWith(undefined, { currentNoteIndex: 4 });
      expect(player.assessState).toHaveBeenCalledWith({ currentNoteIndex: 4 });
    });
  });

  test("a note with no usable index does not assess state with undefined", () => {
    const player = listenerPlayer();
    player.abcOptions.clickListener({ midiPitches: [{ cmd: "note", pitch: 60, duration: 1 }] });
    return settle().then(() => {
      expect(player.noteScrollerItemOnClick).not.toHaveBeenCalled();
      expect(player.assessState).not.toHaveBeenCalled();
    });
  });
});

describe("instrumentReload", () => {
  function reloadPlayer() {
    const player = makePlayer();
    player.ioc.Instrument = Instrument;
    const classList = { remove: jest.fn(), add: jest.fn() };
    player.domBinding = { firstGroup: { classList }, secondGroup: { classList } };
    player._updateTuning = jest.fn();
    player.updateState = jest.fn();
    return player;
  }

  test("builds a new instrument from the updated options", () => {
    const player = reloadPlayer();
    const before = player.instrument;
    player.instrumentReload({ isFirstGroupPlugged: false });
    expect(player.instrument).not.toBe(before);
    expect(player.instrument.isFirstGroupPlugged).toBe(false);
    expect(player.instrumentOptions.isFirstGroupPlugged).toBe(false);
  });

  test("does not keep skipUpdate or tuning in the instrument options", () => {
    const player = reloadPlayer();
    player.instrumentReload({ isSecondGroupPlugged: true, skipUpdate: true, tuning: "D/G" });
    expect(player.instrumentOptions).not.toHaveProperty("skipUpdate");
    expect(player.instrumentOptions).not.toHaveProperty("tuning");
    expect(player.instrumentOptions.isSecondGroupPlugged).toBe(true);
  });

  test("skipUpdate skips the tuning and state update, otherwise they run", () => {
    const player = reloadPlayer();
    player.instrumentReload({ skipUpdate: true });
    expect(player._updateTuning).not.toHaveBeenCalled();
    expect(player.updateState).not.toHaveBeenCalled();
    player.instrumentReload();
    expect(player._updateTuning).toHaveBeenCalledTimes(1);
    expect(player.updateState).toHaveBeenCalledTimes(1);
  });

  test("a later reload without skipUpdate still updates (the flag does not stick)", () => {
    const player = reloadPlayer();
    player.instrumentReload({ skipUpdate: true });
    player.instrumentReload({ isFirstGroupPlugged: true });
    expect(player._updateTuning).toHaveBeenCalledTimes(1);
  });

  test("changing the plug groups does not write into the shared config", () => {
    const config = JSON.stringify(instrumentConfig);
    const player = reloadPlayer();
    player.instrumentReload({ isFirstGroupPlugged: false, isSecondGroupPlugged: true, skipUpdate: true });
    expect(JSON.stringify(instrumentConfig)).toBe(config);
    //and not into the options the player was built with
    expect(player.options.instrument.isFirstGroupPlugged).toBe(true);
    expect(player.options.instrument.isSecondGroupPlugged).toBe(false);
    expect(player.options.instrument).not.toHaveProperty("skipUpdate");
  });
});

// The player works from what the instrument says about itself, so these run it with an
// instrument that is not the sackpipa.
describe("a player with a different instrument", () => {
  const buttons = () => ({ hide: jest.fn(), show: jest.fn(), classList: { remove: jest.fn(), add: jest.fn() } });

  function otherPlayer(clientParams = {}) {
    const player = makePlayer({ clientParams });
    player.ioc.Instrument = FakeInstrument;
    player.instrument = new FakeInstrument();
    player.domBinding = { firstGroup: buttons(), secondGroup: buttons(), noteDiagram: { removeAttribute: jest.fn() } };
    player._updateTuning = jest.fn();
    player.updateState = jest.fn();
    return player;
  }

  test("plays with the instrument's MIDI program", () => {
    const player = otherPlayer();
    player.applyInstrument();
    expect(player.audioParams.options.program).toBe(71);
  });

  test("the sackpipa keeps the bagpipe", () => {
    const player = makePlayer();
    player.applyInstrument();
    expect(player.audioParams.options.program).toBe(109);
  });

  test("an instrument without a MIDI program leaves the configured one", () => {
    const player = otherPlayer();
    const configured = player.audioParams.options.program;
    player.instrument.midiProgram = undefined;
    player.applyInstrument();
    expect(player.audioParams.options.program).toBe(configured);
  });

  test("instrumentReload applies the new instrument's sound", () => {
    const player = makePlayer();
    player.ioc.Instrument = FakeInstrument;
    player.domBinding = { firstGroup: buttons(), secondGroup: buttons() };
    player._updateTuning = jest.fn();
    player.updateState = jest.fn();
    player.instrumentReload({ midiProgram: 71 });
    expect(player.audioParams.options.program).toBe(71);
  });

  test("the sackpipa has pluggable groups, the other instrument does not", () => {
    expect(makePlayer().hasPluggableGroups()).toBe(true);
    expect(otherPlayer().hasPluggableGroups()).toBe(false);
  });

  test("the group buttons do nothing", () => {
    const player = otherPlayer();
    player.instrumentReload = jest.fn();
    player.firstGroup();
    player.secondGroup();
    expect(player.instrumentReload).not.toHaveBeenCalled();
  });

  test("the group buttons are hidden when the instrument loads", () => {
    const player = otherPlayer();
    player.instrumentReload();
    expect(player.domBinding.firstGroup.hide).toHaveBeenCalled();
    expect(player.domBinding.secondGroup.hide).toHaveBeenCalled();
    expect(player.domBinding.firstGroup.classList.remove).not.toHaveBeenCalled();
  });

  test("fgp and sgp in the URL are not read", () => {
    const toSet = otherPlayer({ fgp: "0", sgp: "1" }).evaluateClientParams();
    expect(toSet).not.toHaveProperty(["instrumentOptions.isFirstGroupPlugged"]);
    expect(toSet).not.toHaveProperty(["instrumentOptions.isSecondGroupPlugged"]);
  });

  test("they are read for the sackpipa", () => {
    const toSet = makePlayer({ clientParams: { fgp: "0", sgp: "1" } }).evaluateClientParams();
    expect(toSet["instrumentOptions.isFirstGroupPlugged"]).toBe(false);
    expect(toSet["instrumentOptions.isSecondGroupPlugged"]).toBe(true);
  });

  test("the note diagram asks the instrument whether a pitch is playable", () => {
    const player = otherPlayer();
    player.playerOptions.showNoteDiagram = true;
    const diagram = (pitchIndex) => {
      player.setNoteDiagram({ pitchIndex, currentNote: "n" });
      return player.domBinding.noteDiagram.innerHTML;
    };
    expect(diagram(62)).not.toContain("unplayable-note");
    expect(diagram(63)).toContain("unplayable-note");//in the middle of its notes, so not "out of range"
  });

  test("the tuning buttons use the instrument's tunings", () => {
    const player = otherPlayer();
    player.tuningDown();
    player.tuningUp();
    expect(player._updateTuning.mock.calls.map(([index]) => index)).toEqual([0, 0]);
  });
});

describe("changeSong", () => {
  function songPlayer() {
    const player = makePlayer();
    player.synthControl = { stop: jest.fn() };
    player.unsetUrlTransposition = jest.fn();
    player.unsetUrlTempo = jest.fn();
    player.unsetUrlTuning = jest.fn();
    player.onChangeSong = jest.fn();
    player.stop = jest.fn();
    return player;
  }

  test("only reflects the song in the dropdown, silently", () => {
    const player = songPlayer();
    player.songSelector = { selectByIndex: jest.fn() };
    player.currentTuneIndex = 7;
    player.changeSong({ currentTuneIndex: 7 });
    expect(player.songSelector.selectByIndex).toHaveBeenCalledWith(7, { silent: true });
  });

  test("a selector that reports changes does not call changeSong again", () => {
    const player = songPlayer();
    let depth = 0;
    //like the dropdown: selecting reports onChange (which calls changeSong) unless silent
    player.songSelector = {
      selectByIndex: jest.fn((index, { silent } = {}) => {
        if (!silent && depth++ < 20) player.changeSong({ currentTuneIndex: index });
      }),
    };
    player.currentTuneIndex = 3;
    player.changeSong({ currentTuneIndex: 3 });
    expect(player.stop).toHaveBeenCalledTimes(1);
  });
});

// The real dropdown wired to the real changeSong, the way reloadSongSelector does it. Without
// the browser's rule that element.click() ignores a nested click on the same element, every
// song change used to call changeSong again, without end.
describe("changeSong with the real dropdown", () => {
  afterEach(() => { FakeElement.clickGuard = true; });

  function wired() {
    const player = makePlayer();
    player.synthControl = { stop: jest.fn() };
    player.unsetUrlTransposition = jest.fn();
    player.unsetUrlTempo = jest.fn();
    player.unsetUrlTuning = jest.fn();
    player.onChangeSong = jest.fn();
    player.stop = jest.fn();
    let calls = 0;
    const realChangeSong = player.changeSong.bind(player);
    player.changeSong = (args) => {
      if (++calls > 25) throw new Error("changeSong is recursing");
      return realChangeSong(args);
    };
    const { select } = installFakeDom(["One", "Two", "Three"]);
    player.songSelector = new CustomSelect({
      elem: select,
      onChange: (songIndex) => {
        player.currentTuneIndex = songIndex;
        player.changeSong({ currentTuneIndex: songIndex });
      },
    });
    return { player, calls: () => calls };
  }

  test.each([true, false])("one song change is one changeSong (click guard: %s)", (guard) => {
    FakeElement.clickGuard = guard;
    const { player, calls } = wired();
    player.currentTuneIndex = 2;
    player.changeSong({ currentTuneIndex: 2 });
    expect(calls()).toBe(1);
    expect(player.stop).toHaveBeenCalledTimes(1);
    expect(player.songSelector.getSelectedIndex()).toBe(2);
  });

  test.each([true, false])("choosing a song in the dropdown is one changeSong (click guard: %s)", (guard) => {
    FakeElement.clickGuard = guard;
    const { player, calls } = wired();
    player.songSelector.selectByIndex(1);
    expect(calls()).toBe(1);
    expect(player.currentTuneIndex).toBe(1);
    expect(player.songSelector.getSelectedIndex()).toBe(1);
  });
});

describe("setTune", () => {
  //setTune used to drop a call when it got the same arguments three times in a row
  test("does the work every time, however often it is called with the same arguments", () => {
    const player = makePlayer();
    player.settingTuneStart = jest.fn();
    player.settingTuneFinish = jest.fn();
    player.noteScroller = undefined;
    const song = { abc: "X:1\nK:C\nC", name: "x", original: {} };
    const args = { userAction: true, isSameSong: true, currentSong: song, calledFrom: "stop" };
    const results = [];
    for (let i = 0; i < 5; i++) {
      results.push(player.setTune(args).catch(() => {}));
    }
    return Promise.all(results).then(() => {
      expect(player.settingTuneStart).toHaveBeenCalledTimes(5);
    });
  });
});

describe("the play button", () => {
  function buttonPlayer() {
    const player = makePlayer();
    const names = new Set();
    player.domBinding = {
      start: {
        dataset: { tooltip: "Play" },
        classList: {
          contains: (n) => names.has(n),
          toggle: jest.fn((n, on) => (on ? names.add(n) : names.delete(n))),
        },
      },
    };
    return player;
  }
  const running = (isRunning) => ({ timer: { isRunning } });

  test("isPlaying follows the synth timer", () => {
    const player = makePlayer();
    expect(player.isPlaying()).toBe(false);
    player.synthControl = running(true);
    expect(player.isPlaying()).toBe(true);
    player.synthControl = running(false);
    expect(player.isPlaying()).toBe(false);
    player.synthControl = {};
    expect(player.isPlaying()).toBe(false);
  });

  test("shows pause while playing, and play again once paused", () => {
    const player = buttonPlayer();
    const { start } = player.domBinding;
    player.synthControl = running(true);
    player.updatePlayButton();
    expect(start.classList.contains("playing")).toBe(true);
    expect(start.dataset.tooltip).toBe("Pause");
    player.synthControl = running(false);
    player.updatePlayButton();
    expect(start.classList.contains("playing")).toBe(false);
    expect(start.dataset.tooltip).toBe("Play");
  });

  test("only touches the button when the state changed", () => {
    const player = buttonPlayer();
    player.synthControl = running(true);
    player.updatePlayButton();
    player.updatePlayButton();
    player.updatePlayButton();
    expect(player.domBinding.start.classList.toggle).toHaveBeenCalledTimes(1);
  });

  test("does nothing without a play button, or before there is a synth", () => {
    const player = makePlayer();
    player.domBinding = {};
    expect(() => player.updatePlayButton()).not.toThrow();
    const withButton = buttonPlayer();
    withButton.updatePlayButton();
    expect(withButton.domBinding.start.classList.toggle).not.toHaveBeenCalled();
  });
});

describe("an instrument with drones and a fingering diagram", () => {
  const pitchToNoteName = require("../src/js/abcjs/src/synth/pitch-to-note-name");

  function playerWithBagpipe() {
    const player = makePlayer();
    player.instrument = new GreatHighlandBagpipe({ pitchToNoteName });
    player.audioParams.options.program = 109;
    return player;
  }

  //what abcjs's tune object offers the player here: the audio sequence, and the tune's tempo and meter
  function fakeVisualObj({ totalDuration = 2, millisecondsPerMeasure = 2000, meter = { num: 4, den: 4 } } = {}) {
    return {
      setUpAudio: jest.fn(() => ({ totalDuration, tracks: [[{ cmd: "note", pitch: 74, start: 0, duration: 1 }]] })),
      getMeterFraction: () => meter,
      millisecondsPerMeasure: () => millisecondsPerMeasure,
    };
  }

  test("the drones are added to the sequence abcjs sets up for the audio", () => {
    const player = playerWithBagpipe();
    const visualObj = fakeVisualObj();
    const setUpAudio = visualObj.setUpAudio;
    player.adaptSequenceToInstrument(visualObj);
    const sequence = visualObj.setUpAudio({ some: "params" });
    expect(setUpAudio).toHaveBeenCalledWith({ some: "params" });
    expect(sequence.tracks).toHaveLength(3);
    expect(sequence.tracks[1][0]).toMatchObject({ cmd: "program", instrument: 109 });
  });

  test("they are timed by the tune's tempo and meter, as the synth controller does", () => {
    const player = playerWithBagpipe();
    //a 3/4 measure of 1.5 seconds is 2 seconds a whole note
    const visualObj = fakeVisualObj({ millisecondsPerMeasure: 1500, meter: { num: 3, den: 4 }, totalDuration: 4 });
    player.adaptSequenceToInstrument(visualObj);
    const notes = visualObj.setUpAudio().tracks[1].filter(({ cmd }) => cmd === "note");
    expect(notes[1].start).toBeCloseTo(1); //2 seconds, which is 1 whole note
  });

  test("the gracenotes are given a volume when every note is flattened to full volume", () => {
    const player = playerWithBagpipe();
    const visualObj = fakeVisualObj();
    visualObj.noteTimings = [{ midiGraceNotePitches: [{ pitch: 79, volume: 1 }] }];
    visualObj.setUpAudio = jest.fn(() => ({ totalDuration: 2, tracks: [[{ cmd: "note", pitch: 79, volume: 1, start: 0, duration: 0.1 }]] }));
    player.adaptSequenceToInstrument(visualObj);
    const sequence = visualObj.setUpAudio({ voicesOff: true });
    expect(sequence.tracks[0][0].volume).toBe(85);
    expect(visualObj.noteTimings[0].midiGraceNotePitches[0].volume).toBe(85);
  });

  test("but not when the notes have volumes of their own", () => {
    const player = playerWithBagpipe();
    const visualObj = fakeVisualObj();
    visualObj.noteTimings = [];
    visualObj.setUpAudio = jest.fn(() => ({ totalDuration: 2, tracks: [[{ cmd: "note", pitch: 79, volume: 1, start: 0, duration: 0.1 }]] }));
    player.adaptSequenceToInstrument(visualObj);
    expect(visualObj.setUpAudio({ voicesOff: false }).tracks[0][0].volume).toBe(1);
  });

  test("they are not added for an instrument without drones", () => {
    const player = makePlayer();
    const visualObj = fakeVisualObj();
    const original = visualObj.setUpAudio;
    player.adaptSequenceToInstrument(visualObj);
    expect(visualObj.setUpAudio).toBe(original);
  });

  test("a tune that has not been set up yet is left alone", () => {
    expect(() => playerWithBagpipe().adaptSequenceToInstrument(undefined)).not.toThrow();
  });

  test("notes are named as a piper names them, when the instrument does", () => {
    const player = playerWithBagpipe();
    expect(player.getNoteLabel({ pitchIndex: 73, noteName: "Db" })).toBe("C");
    expect(player.getNoteLabel({ pitchIndex: 81, noteName: "A" })).toBe("High A");
    //and by their own name when it does not
    expect(makePlayer().getNoteLabel({ pitchIndex: 73, noteName: "Db" })).toBe("Db");
  });

  test("shows the holes to cover for a note", () => {
    const html = playerWithBagpipe().getFingeringDiagram({ pitchIndex: 74 });
    expect(html).toMatch(/^<svg class="fingering"/);
    expect((html.match(/<circle/g) || []).length).toBe(8);
  });

  test("shows no diagram for an instrument without one, or a pitch it cannot play", () => {
    expect(makePlayer().getFingeringDiagram({ pitchIndex: 74 })).toBe("");
    expect(playerWithBagpipe().getFingeringDiagram({ pitchIndex: 62 })).toBe("");
  });
});

describe("gracenotes in the note sequence", () => {
  const pitchToNoteName = require("../src/js/abcjs/src/synth/pitch-to-note-name");

  //two notes with a high G gracenote on the first and a rest between them, as abcjs's noteTimings has them
  const noteTimings = () => [
    { type: "event", duration: 0.25, midiPitches: [{ cmd: "note", pitch: 69 }], midiGraceNotePitches: [{ pitch: 79, durationInMeasures: 0.125 }, { pitch: 74, durationInMeasures: 0.125 }], measureStart: true },
    { type: "event", duration: 0.25, midiPitches: [{ cmd: "rest" }], midiGraceNotePitches: [{ pitch: 79, durationInMeasures: 0.125 }] },
    { type: "event", duration: 0.5, midiPitches: [{ cmd: "note", pitch: 71 }] },
    { type: "end" },
  ];

  function sequenceFor(instrument) {
    const player = makePlayer();
    player.instrument = instrument;
    player.abcjs = { synth: { pitchToNoteName } };
    player.currentSong = {};
    player.midiBuffer = { flattened: { totalDuration: 4 } };
    player.audioParams.visualObj = { noteTimings: noteTimings() };
    const onFinish = jest.fn();
    player.setCurrentSongNoteSequence({ onFinish });
    return { player, sequence: player.currentSong.entireNoteSequence, onFinish };
  }

  const bagpipe = () => new GreatHighlandBagpipe({ pitchToNoteName });

  test("lists the gracenotes of a note just before it", () => {
    const { sequence } = sequenceFor(bagpipe());
    //the rest, which has no pitch, is in the sequence as it always was
    expect(sequence.map(({ pitchIndex }) => pitchIndex)).toEqual([79, 74, 69, undefined, 71]);
    expect(sequence.map(({ isGraceNote }) => !!isGraceNote)).toEqual([true, true, false, false, false]);
  });

  test("says how many gracenotes a note has, so the player can show them as it plays", () => {
    const { sequence } = sequenceFor(bagpipe());
    expect(sequence[2].graceNotes).toBe(2);
    expect(sequence[3].graceNotes).toBe(0);
    expect(sequence[4].graceNotes).toBe(0);
  });

  test("puts a gracenote at its note's place in the tune, and indexes every item", () => {
    const { sequence } = sequenceFor(bagpipe());
    expect(sequence.map(({ ensIndex }) => ensIndex)).toEqual([0, 1, 2, 3, 4]);
    expect(sequence[0].percentage).toBe(sequence[2].percentage);
    expect(sequence[0].noteTimingIndex).toBe(0);
    expect(sequence[1].noteTimingIndex).toBe(0);
  });

  test("points the tune's timing at the note, not at its gracenotes", () => {
    const { player } = sequenceFor(bagpipe());
    expect(player.audioParams.visualObj.noteTimings[0].ensIndex).toBe(2);
  });

  test("a rest has no gracenotes", () => {
    const { sequence } = sequenceFor(bagpipe());
    //the gracenote on the rest is not listed: the rest is one item, between the notes
    expect(sequence.filter(({ isGraceNote }) => isGraceNote)).toHaveLength(2);
    expect(sequence[3].graceNotes).toBe(0);
  });

  test("the gracenotes count in what the song needs the chanter to play", () => {
    const { sequence } = sequenceFor(bagpipe());
    expect(new Set(sequence.map(({ pitchIndex }) => pitchIndex))).toEqual(new Set([79, 74, 69, 71, undefined]));
  });

  test("an instrument that does not list gracenotes is unchanged", () => {
    const { sequence, onFinish } = sequenceFor(new FakeInstrument());
    expect(sequence.map(({ pitchIndex }) => pitchIndex)).toEqual([69, undefined, 71]);
    expect(sequence.some(({ isGraceNote }) => isGraceNote)).toBe(false);
    expect(sequence[0].graceNotes).toBe(0);
    expect(onFinish).toHaveBeenCalled();
  });
});
