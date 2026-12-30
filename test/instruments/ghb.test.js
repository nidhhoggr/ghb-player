import _ from "lodash";
import Instrument, {
  possibleTunings, FINGERINGS, HOLES, NOTE_LABELS, NOTE_REGISTERS, BASS_DRONE_VOLUME, GRACE_NOTE_VOLUME,
} from "../../src/js/instruments/ghb";
import { DRONE_STEP_SECONDS, DRONE_NOTE_SECONDS, DRONE_VOLUME } from "folktabs-core/src/js/instruments/base";
import { instrument as instrumentConfig } from "../../src/js/config/base";

const pitchToNoteName = require("folktabs-core/src/js/abcjs/src/synth/pitch-to-note-name");

const make = (overrides = {}) => new Instrument({ ...instrumentConfig, pitchToNoteName, ...overrides });
const sorted = (a) => [...a].sort((x, y) => x - y);
const fakeSong = (pitches) => ({ getDistinctPitches: () => pitches });
const CHANTER_PITCHES = [67, 69, 71, 73, 74, 76, 78, 79, 81];

describe("the chanter", () => {
  test("has the one tuning", () => {
    expect(possibleTunings).toEqual(["HP"]);
    expect(make().tuningKey).toBe("HP");
  });

  test("plays the nine notes of the Highland scale, as K:HP writes them", () => {
    //low G, low A, B, C#, D, E, F#, high G, high A
    expect(sorted(make().getPlayableNotes({ pitchesOnly: true }))).toEqual(CHANTER_PITCHES);
  });

  test("spans low G to high A", () => {
    expect(make().pitchRange).toEqual({ min: 67, max: 81, total: 14 });
  });

  test("can play each of its notes and nothing between or beyond them", () => {
    const inst = make();
    CHANTER_PITCHES.forEach((pitchIndex) => expect(inst.isPlayable({ pitchIndex })).toBe(true));
    //the notes are not chromatic: the G#, A# and others the range covers are not playable
    //(isPlayable answers for the range, as the base does, so the check here is against the table)
    expect(_.difference(_.range(67, 82), CHANTER_PITCHES).every((p) => !CHANTER_PITCHES.includes(p))).toBe(true);
    expect(inst.isPlayable({ pitchIndex: 66 })).toBe(false);
    expect(inst.isPlayable({ pitchIndex: 82 })).toBe(false);
  });

  test("has no extra notes and no pluggable groups", () => {
    const inst = make();
    expect(inst.capabilities.pluggableGroups).toBe(false);
    expect(inst.getPeno({ pitchIndex: 70 })).toBeUndefined();
  });

  test("tells a song's compatible, incompatible and unplayable pitches", () => {
    const result = make().getCompatiblePitches({ abcSong: fakeSong([62, 67, 69, 81, 90]) });
    expect(sorted(result.compatible)).toEqual([67, 69, 81]);
    expect(sorted(result.incompatible)).toEqual([62, 90]);
    expect(sorted(result.unplayable)).toEqual([71, 73, 74, 76, 78, 79]);
  });
});

describe("what a piper calls the notes", () => {
  test("names every note of the chanter", () => {
    expect(sorted(_.keys(NOTE_LABELS).map(Number))).toEqual(CHANTER_PITCHES);
  });

  test("the C# is C, the F# is F, and the two G's and A's are low and high", () => {
    const inst = make();
    const label = (pitchIndex) => inst.getNoteLabel({ pitchIndex, noteName: pitchToNoteName[pitchIndex] });
    const small = (word) => `<small class="register">${word}</small>`;
    expect(CHANTER_PITCHES.map(label)).toEqual([`G${small("low")}`, `A${small("low")}`, "B", "C", "D", "E", "F", `G${small("high")}`, `A${small("high")}`]);
    expect(sorted(_.keys(NOTE_REGISTERS).map(Number))).toEqual([67, 69, 79, 81]);
  });

  test("falls back to the note's own name for a pitch that is not on the chanter", () => {
    expect(make().getNoteLabel({ pitchIndex: 62, noteName: "D" })).toBe("D");
  });
});

describe("fingerings", () => {
  test("has the eight holes, the thumb first", () => {
    expect(HOLES).toHaveLength(8);
    expect(HOLES[0]).toBe("Left thumb");
    expect(make().getHoles()).toEqual(HOLES);
  });

  test("has a position of eight holes for each note, and no two notes share one", () => {
    expect(sorted(_.keys(FINGERINGS).map(Number))).toEqual(CHANTER_PITCHES);
    CHANTER_PITCHES.forEach((pitch) => {
      expect(FINGERINGS[pitch]).toHaveLength(8);
      expect(FINGERINGS[pitch].every((h) => h === 0 || h === 1)).toBe(true);
    });
    expect(_.uniqBy(_.values(FINGERINGS), (f) => f.join("")).length).toBe(9);
  });

  test("low G has every hole covered and low A only the pinky open", () => {
    const inst = make();
    expect(inst.getFingering({ pitchIndex: 67 })).toEqual([1, 1, 1, 1, 1, 1, 1, 1]);
    expect(inst.getFingering({ pitchIndex: 69 })).toEqual([1, 1, 1, 1, 1, 1, 1, 0]);
  });

  test("high G keeps the thumb hole covered and high A opens it", () => {
    const inst = make();
    expect(inst.getFingering({ pitchIndex: 79 })[0]).toBe(1);
    expect(inst.getFingering({ pitchIndex: 81 })[0]).toBe(0);
  });

  test("has none for a pitch that is not on the chanter", () => {
    expect(make().getFingering({ pitchIndex: 62 })).toBeUndefined();
  });
});

describe("drones", () => {
  test("are the two tenors and the bass, in A, and their notes can be loaded", () => {
    const drones = make().getDrones();
    expect(drones.map(({ note }) => note)).toEqual(["A3", "A2"]);
    //the bass is a little louder
    expect(drones.map(({ volume }) => volume)).toEqual([DRONE_VOLUME, BASS_DRONE_VOLUME]);
    //an octave and two octaves below the chanter's low A
    expect(drones.map(({ pitch }) => pitch)).toEqual([69 - 12, 69 - 24]);
    drones.forEach(({ pitch, note }) => expect(pitchToNoteName[pitch]).toBe(note));
  });

  test("can be turned off", () => {
    const inst = make({ dronesOn: false });
    expect(inst.getDrones()).toEqual([]);
    inst.setDronesOn(true);
    expect(inst.getDrones()).toHaveLength(2);
  });

  describe("in a sequence", () => {
    const totalDuration = 4; //whole notes
    const secondsPerWholeNote = 2; //so 8 seconds
    const sequence = () => ({ tempo: 60, instrument: 109, totalDuration, tracks: [[{ cmd: "note", pitch: 74, start: 0, duration: 1 }]] });
    const notesOf = (track) => track.filter(({ cmd }) => cmd === "note");

    test("adds a track for each drone and leaves the tune's own alone", () => {
      const seq = make().addDronesToSequence({ sequence: sequence(), secondsPerWholeNote });
      expect(seq.tracks).toHaveLength(3);
      expect(seq.tracks[0]).toEqual([{ cmd: "note", pitch: 74, start: 0, duration: 1 }]);
    });

    test("plays each drone in the instrument's sound", () => {
      const seq = make().addDronesToSequence({ sequence: sequence(), secondsPerWholeNote, program: 109 });
      seq.tracks.slice(1).forEach((track) => {
        expect(track[0]).toMatchObject({ cmd: "program", instrument: 109 });
        notesOf(track).forEach((note) => expect(note.instrument).toBe(109));
      });
    });

    test("holds each drone for the whole tune with notes that overlap, as the samples are short", () => {
      const seq = make().addDronesToSequence({ sequence: sequence(), secondsPerWholeNote });
      const notes = notesOf(seq.tracks[1]);
      const toSeconds = (wholeNotes) => wholeNotes * secondsPerWholeNote;
      expect(toSeconds(notes[0].start)).toBe(0);
      notes.forEach((note, i) => {
        expect(toSeconds(note.start)).toBeCloseTo(i * DRONE_STEP_SECONDS);
        //no longer than a sample, so it is not cut short, and long enough to run into the next
        expect(toSeconds(note.duration)).toBeLessThanOrEqual(DRONE_NOTE_SECONDS + 0.001);
      });
      const last = _.last(notes);
      expect(last.start + last.duration).toBeGreaterThanOrEqual(totalDuration);
      //none starts after the tune is over
      expect(last.start).toBeLessThan(totalDuration);
      //the notes overlap
      expect(notes[0].start + notes[0].duration).toBeGreaterThan(notes[1].start);
    });

    test("follows the tempo: a faster tune needs more whole notes per drone note", () => {
      const slow = make().addDronesToSequence({ sequence: sequence(), secondsPerWholeNote: 4 });
      const fast = make().addDronesToSequence({ sequence: sequence(), secondsPerWholeNote: 1 });
      expect(notesOf(fast.tracks[1])[1].start).toBeGreaterThan(notesOf(slow.tracks[1])[1].start);
    });

    test("adds nothing when the drones are off, the tune is empty or the tempo is unknown", () => {
      expect(make({ dronesOn: false }).addDronesToSequence({ sequence: sequence(), secondsPerWholeNote }).tracks).toHaveLength(1);
      expect(make().addDronesToSequence({ sequence: { ...sequence(), totalDuration: 0 }, secondsPerWholeNote }).tracks).toHaveLength(1);
      expect(make().addDronesToSequence({ sequence: sequence(), secondsPerWholeNote: 0 }).tracks).toHaveLength(1);
    });
  });
});

describe("gracenote volume", () => {
  //what abcjs makes of a tune when every note is flattened to full volume (volume: true) and a
  //gracenote gets 2/3 of that, which is 1
  const sequence = () => ({
    totalDuration: 1,
    tracks: [[
      { cmd: "program", channel: 0, instrument: 109 },
      { cmd: "note", pitch: 79, volume: 1, start: 0, duration: 0.125, gap: 0 },
      { cmd: "note", pitch: 69, volume: true, start: 0.125, duration: 0.25, gap: 0 },
    ]],
  });

  test("is two thirds of full volume, as abcjs means it to be", () => {
    expect(GRACE_NOTE_VOLUME).toBe(Math.round(127 * 2 / 3));
  });

  test("gives the gracenotes that volume, and leaves the notes alone", () => {
    const seq = make().fixGraceNoteVolume({ sequence: sequence() });
    const [, grace, note] = seq.tracks[0];
    expect(grace.volume).toBe(GRACE_NOTE_VOLUME);
    expect(note.volume).toBe(true);
  });

  test("fixes the gracenotes of the timings too, which play when a note is clicked", () => {
    const timings = [{ midiGraceNotePitches: [{ pitch: 79, volume: 1 }, { pitch: 74, volume: 1 }] }, {}];
    make().fixGraceNoteVolume({ sequence: sequence(), timings });
    expect(timings[0].midiGraceNotePitches.map(({ volume }) => volume)).toEqual([GRACE_NOTE_VOLUME, GRACE_NOTE_VOLUME]);
  });

  test("leaves a volume that was set on purpose alone", () => {
    const seq = sequence();
    seq.tracks[0][1].volume = 60;
    make().fixGraceNoteVolume({ sequence: seq });
    expect(seq.tracks[0][1].volume).toBe(60);
  });

  test("copes with a tune that has no sequence yet", () => {
    expect(() => make().fixGraceNoteVolume({ sequence: undefined })).not.toThrow();
  });
});

describe("shortening the gracenotes", () => {
  //the tune as abcjs makes the audio of it: the gracenotes are the notes of volume 1, and take half of their note's time
  const abcjs = require("folktabs-core/src/js/abcjs");

  const audioOf = (abc) => {
    const tune = abcjs.renderAbcHeadless("*", abc, {})[0];
    const sequence = tune.setUpAudio({ qpm: 80, defaultQpm: 80, voicesOff: true });
    const meter = tune.getMeterFraction();
    const secondsPerWholeNote = tune.millisecondsPerMeasure() / 1000 / (meter.num / meter.den);
    return { tune, sequence, secondsPerWholeNote };
  };
  const notes = (sequence) => sequence.tracks[0].filter((event) => event.cmd === "note");
  const ABC = "X:1\nM:6/8\nL:1/8\nQ:80\nK:HP\n{gfg}f2A|{g}A3|\n";

  test("keeps each gracenote to the longest there is, in time, whatever the tempo", () => {
    const { sequence, secondsPerWholeNote } = audioOf(ABC);
    const before = notes(sequence).map((n) => ({ ...n }));
    expect(before.filter((n) => n.volume === 1).map((n) => n.duration * secondsPerWholeNote)).toEqual(
      [0.25, 0.25, 0.25, 1.125].map((s) => expect.closeTo(s, 5)),
    );
    make().shortenGraceNotes({ sequence, secondsPerWholeNote, maxMs: 35 });
    const graces = notes(sequence).filter((n) => n.volume === 1);
    expect(graces).toHaveLength(4);
    graces.forEach((g) => expect(g.duration * secondsPerWholeNote).toBeLessThanOrEqual(0.035 + 1e-9));
  });

  test("the gracenotes follow each other, and the note starts when they end and ends where it did", () => {
    const { sequence, secondsPerWholeNote } = audioOf(ABC);
    const before = notes(sequence).map((n) => ({ ...n }));
    make().shortenGraceNotes({ sequence, secondsPerWholeNote, maxMs: 35 });
    const after = notes(sequence);
    expect(after.map((n) => n.pitch)).toEqual(before.map((n) => n.pitch));
    const [g1, g2, g3, f] = after;
    expect(g1.start).toBeCloseTo(before[0].start, 9); //still where the note was
    expect(g2.start).toBeCloseTo(g1.start + g1.duration, 9);
    expect(g3.start).toBeCloseTo(g2.start + g2.duration, 9);
    expect(f.start).toBeCloseTo(g3.start + g3.duration, 9);
    expect(f.start + f.duration).toBeCloseTo(before[3].start + before[3].duration, 9); //the end is where it was
    expect(f.duration).toBeGreaterThan(before[3].duration);
    //what follows is untouched
    expect(after[4].start).toBeCloseTo(before[4].start, 9);
  });

  test("the gracenotes that the player is told of are as short", () => {
    const { sequence, secondsPerWholeNote } = audioOf(ABC);
    const timings = [{ midiGraceNotePitches: [{ durationInMeasures: 0.1 }, { durationInMeasures: 0.0001 }] }, {}];
    make().shortenGraceNotes({ sequence, timings, secondsPerWholeNote, maxMs: 35 });
    expect(timings[0].midiGraceNotePitches[0].durationInMeasures * secondsPerWholeNote).toBeCloseTo(0.035, 9);
    expect(timings[0].midiGraceNotePitches[1].durationInMeasures).toBe(0.0001); //shorter than that: left
  });

  test("a gracenote that is shorter than that is left as it is", () => {
    const { sequence, secondsPerWholeNote } = audioOf(ABC);
    const before = notes(sequence).map((n) => ({ ...n }));
    make().shortenGraceNotes({ sequence, secondsPerWholeNote, maxMs: 10000 });
    expect(notes(sequence)).toEqual(before);
  });

  test("does nothing when how long a whole note lasts is not known", () => {
    const { sequence } = audioOf(ABC);
    const before = JSON.stringify(sequence);
    make().shortenGraceNotes({ sequence, secondsPerWholeNote: undefined });
    expect(JSON.stringify(sequence)).toBe(before);
  });
});

describe("the scales and exercises", () => {
  const fs = require("fs");
  const path = require("path");
  const abcjs = require("folktabs-core/src/js/abcjs");

  const dir = path.join(__dirname, "../../src/abc");
  //every .abc file under the abc folder, with its path from there ("Exercises/ChanterScale.abc")
  const abcFiles = (folder = "") => fs.readdirSync(path.join(dir, folder), { withFileTypes: true }).flatMap((entry) => {
    const relative = path.join(folder, entry.name);
    if (entry.isDirectory()) return abcFiles(relative);
    return entry.name.endsWith(".abc") ? [relative] : [];
  });
  const exercises = abcFiles("Exercises").map((file) => ({ file, abc: fs.readFileSync(path.join(dir, file), "utf8") }));

  test("the \"?\" opens the chanter scale, which is bundled", () => {
    const file = make().getScaleTuneFile();
    expect(file).toBe("ChanterScale.abc");
    expect(abcFiles().some((bundled) => path.basename(bundled) === file)).toBe(true);
  });

  test("the scales and exercises are in a folder of their own, so the player lists them under its name", () => {
    expect(exercises.length).toBeGreaterThan(0);
    exercises.forEach(({ abc }) => expect(abc).toMatch(/^R:\s*Exercise/m));
  });

  test("there are scales and exercises to practice with", () => {
    expect(exercises.length).toBeGreaterThanOrEqual(13);
  });

  test.each(exercises.map(({ file, abc }) => [file, abc]))("%s only uses notes the chanter has, gracenotes too", (file, abc) => {
    const tune = abcjs.renderAbcHeadless("*", abc, {})[0];
    const sequence = tune.setUpAudio({ qpm: 80, defaultQpm: 80, voicesOff: true });
    const pitches = sequence.tracks.flat().filter((event) => event.cmd === "note").map((event) => event.pitch);
    expect(pitches.length).toBeGreaterThan(0);
    expect(_.uniq(pitches).filter((pitch) => !CHANTER_PITCHES.includes(pitch))).toEqual([]);
  });

  test.each(exercises.map(({ file, abc }) => [file, abc]))("%s plays all its notes when the gracenotes are off", (file, abc) => {
    const tune = abcjs.renderAbcHeadless("*", abc, {})[0];
    const sequence = tune.setUpAudio({ qpm: 80, defaultQpm: 80, voicesOff: true });
    const events = (s) => s.tracks[0].filter((event) => event.cmd === "note");
    const written = events(sequence).filter((event) => event.volume !== 1);
    const end = Math.max(...events(sequence).map((event) => event.start + event.duration));
    make().removeGraceNotes({ sequence });
    expect(events(sequence).filter((event) => event.volume === 1)).toEqual([]);
    expect(events(sequence)).toHaveLength(written.length);
    expect(Math.max(...events(sequence).map((event) => event.start + event.duration))).toBeCloseTo(end, 6);
  });
});
