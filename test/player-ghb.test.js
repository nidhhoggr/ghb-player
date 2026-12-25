//The parts of the player that the Great Highland Bagpipe uses: its fingering diagram, gracenotes and drones.
//The rest of the player is tested in folktabs-core, against instruments that are not the bagpipe's.
import makePlayer from "folktabs-core/test/support/makePlayer";
import FakeInstrument from "folktabs-core/test/support/fakeInstrument";
import GreatHighlandBagpipe from "../src/js/instruments/ghb";

describe("an instrument with drones and a fingering diagram", () => {
  const pitchToNoteName = require("folktabs-core/src/js/abcjs/src/synth/pitch-to-note-name");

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
    player.instrument = new FakeInstrument();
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
    expect(player.getNoteLabel({ pitchIndex: 81, noteName: "A" })).toBe("A<small class=\"register\">high</small>");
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
  const pitchToNoteName = require("folktabs-core/src/js/abcjs/src/synth/pitch-to-note-name");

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
