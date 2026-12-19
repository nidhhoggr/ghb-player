import Instrument, { possibleTunings } from "../../src/js/instruments/sackpipa";
import { instrument as instrumentConfig } from "../../src/js/config/base";

const pitchToNoteName = require("../../src/js/abcjs/src/synth/pitch-to-note-name");

// Same options the app passes: the shared instrument config plus abcjs's pitch table.
const make = (overrides = {}) => new Instrument({ ...instrumentConfig, pitchToNoteName, ...overrides });
const sorted = (a) => [...a].sort((x, y) => x - y);
const fakeSong = (pitches) => ({ getDistinctPitches: () => pitches });

describe("E/A chanter (the default)", () => {
  test("offers the three tunings", () => {
    expect(possibleTunings).toEqual(["E/A", "D/G", "C/F"]);
  });

  test("playable pitches with the first group plugged", () => {
    expect(sorted(make().getPlayableNotes({ pitchesOnly: true })))
      .toEqual([62, 64, 66, 67, 68, 69, 71, 72, 74, 76, 77]);
  });

  test("playable pitches with the first group unplugged swap C for Db", () => {
    const inst = make({ isFirstGroupPlugged: false });
    expect(sorted(inst.getPlayableNotes({ pitchesOnly: true })))
      .toEqual([62, 64, 66, 67, 68, 69, 71, 73, 74, 76, 77]);
  });

  test("pitch range spans the lowest to the highest playable pitch", () => {
    expect(make().pitchRange).toEqual({ min: 62, max: 77, total: 15 });
  });

  // Documents the current range-based semantics. PR 6 replaces isPitchInRange with a
  // set-membership isPlayable(pitch), which a fixed-scale chanter needs.
  test("isPitchInRange is true for any pitch between min and max, playable or not", () => {
    const inst = make();
    expect(inst.isPitchInRange({ pitchIndex: 62 })).toBe(true);
    expect(inst.isPitchInRange({ pitchIndex: 63 })).toBe(true); // Eb: in range, not playable
    expect(inst.isPitchInRange({ pitchIndex: 77 })).toBe(true);
    expect(inst.isPitchInRange({ pitchIndex: 61 })).toBe(false);
    expect(inst.isPitchInRange({ pitchIndex: 78 })).toBe(false);
  });

  test("getPeno describes extra notes only", () => {
    const inst = make();
    expect(inst.getPeno({ pitchIndex: 77 }).note_name).toBe("F");
    expect(inst.getPeno({ pitchIndex: 62 })).toBeUndefined();
  });
});

describe("compatibility", () => {
  test("splits a song's pitches into compatible and incompatible", () => {
    const res = make().getCompatiblePitches({ abcSong: fakeSong([62, 63, 64]) });
    expect(res.compatible).toEqual([62, 64]);
    expect(res.incompatible).toEqual([63]);
    expect(sorted(res.unplayable)).toEqual([66, 67, 68, 69, 71, 72, 74, 76, 77]);
  });

  test("getCompatibleNotes maps the same pitches to note names", () => {
    const res = make().getCompatibleNotes({ abcSong: fakeSong([62, 63, 64]) });
    expect(res.compatible).toEqual([pitchToNoteName[62], pitchToNoteName[64]]);
    expect(res.incompatible).toEqual([pitchToNoteName[63]]);
  });
});

describe("tuning", () => {
  test.each([["E/A", "ea"], ["D/G", "dg"], ["C/F", "cf"]])("abbreviates %s as %s", (key, abbr) => {
    const inst = make();
    inst.setTuningKey(key);
    expect(inst.getTuningKeyAbbr()).toBe(abbr);
  });

  test("setTuningKey switches key, index and range", () => {
    const inst = make();
    inst.setTuningKey("D/G");
    expect(inst.tuningKey).toBe("D/G");
    expect(inst.tuningKeyIndex).toBe(1);
    expect(inst.pitchRange.min).toBe(60);
  });

  test("setTuningKey ignores keys it does not know", () => {
    const inst = make();
    inst.setTuningKey("X/Y");
    expect(inst.tuningKey).toBe("E/A");
  });

  test("setTuningKey() with no argument resets to the default tuning, index and range", () => {
    const inst = make();
    const defaultRange = { ...inst.pitchRange };
    inst.setTuningKey("C/F");
    inst.setTuningKey();
    expect(inst.tuningKey).toBe("E/A");
    expect(inst.tuningKeyIndex).toBe(0);
    expect(inst.pitchRange).toEqual(defaultRange);
  });

  test("getTuningKeyByIndex wraps around", () => {
    const inst = make();
    expect(inst.getTuningKeyByIndex(3)).toBe("E/A");
    expect(inst.getTuningKeyByIndex(4)).toBe("D/G");
  });

  test("getTuningKeyByIndex rejects non-numbers", () => {
    expect(() => make().getTuningKeyByIndex(NaN)).toThrow();
  });
});

describe("extra notes are per tuning", () => {
  test("the E/A chanter has its squeezed high F; D/G does not", () => {
    const inst = make();
    expect(inst.pitchRange.max).toBe(77);
    inst.setTuningKey("D/G");
    expect(inst.pitchRange.max).toBe(74);
    expect(sorted(inst.getPlayableNotes({ pitchesOnly: true }))).not.toContain(77);
  });

  test("C/F does not get them either", () => {
    const inst = make();
    inst.setTuningKey("C/F");
    expect(inst.pitchRange).toEqual({ min: 58, max: 72, total: 14 });
  });

  test("switching back to E/A restores them", () => {
    const inst = make();
    inst.setTuningKey("D/G");
    inst.setTuningKey("E/A");
    expect(inst.pitchRange.max).toBe(77);
    expect(inst.getPeno({ pitchIndex: 77 }).note_name).toBe("F");
  });

  test("their descriptions follow the tuning", () => {
    const inst = make();
    inst.setTuningKey("D/G");
    expect(inst.getPeno({ pitchIndex: 77 })).toBeUndefined();
  });

  test("a song's high F is incompatible on D/G but compatible on E/A", () => {
    const inst = make();
    expect(inst.getCompatiblePitches({ abcSong: fakeSong([74, 77]) }).incompatible).toEqual([]);
    inst.setTuningKey("D/G");
    expect(inst.getCompatiblePitches({ abcSong: fakeSong([74, 77]) }).incompatible).toEqual([77]);
  });

  test("a tuning with its own extra notes gets exactly those", () => {
    const inst = make({
      playableExtraNotes: { 0: { F: [77] }, 1: { Eb: [75] } },
      playableExtraNotesOptions: { 0: { 77: { note_name: "F" } }, 1: { 75: { note_name: "Eb" } } },
    });
    inst.setTuningKey("D/G");
    expect(inst.pitchRange.max).toBe(75);
    expect(inst.getPeno({ pitchIndex: 75 }).note_name).toBe("Eb");
    expect(inst.getPeno({ pitchIndex: 77 })).toBeUndefined();
  });

  test("constructing at a tuning uses that tuning's extra notes", () => {
    const inst = make({ tuningKeyIndex: 1 });
    expect(inst.tuningKey).toBe("D/G");
    expect(inst.pitchRange.max).toBe(74);
  });

  test("the config's extra notes are not modified", () => {
    const before = JSON.stringify(instrumentConfig.playableExtraNotes);
    const inst = make();
    inst.setTuningKey("D/G");
    inst.setTuningKey("E/A");
    expect(JSON.stringify(instrumentConfig.playableExtraNotes)).toBe(before);
  });
});

describe("what the instrument says about itself", () => {
  test("midiProgram is the bagpipe from the config", () => {
    expect(make().midiProgram).toBe(109);
  });

  test("another instrument can have another midiProgram", () => {
    expect(make({ midiProgram: 71 }).midiProgram).toBe(71);
  });

  test("the sackpipa has pluggable groups", () => {
    expect(make().capabilities).toEqual({ pluggableGroups: true });
  });

  test("capabilities can be turned off, without losing the others", () => {
    expect(make({ capabilities: { pluggableGroups: false } }).capabilities.pluggableGroups).toBe(false);
  });

  test("isPlayable agrees with the pitch range", () => {
    const inst = make();
    [61, 62, 70, 77, 78].forEach((pitchIndex) => {
      expect(inst.isPlayable({ pitchIndex })).toBe(inst.isPitchInRange({ pitchIndex }));
    });
    expect(inst.isPlayable({ pitchIndex: 77 })).toBe(true);
    expect(inst.isPlayable({ pitchIndex: 78 })).toBe(false);
  });

  test("isPlayable follows the tuning", () => {
    const inst = make();
    inst.setTuningKey("D/G");
    expect(inst.isPlayable({ pitchIndex: 77 })).toBe(false);
    expect(inst.isPlayable({ pitchIndex: 60 })).toBe(true);
  });
});
