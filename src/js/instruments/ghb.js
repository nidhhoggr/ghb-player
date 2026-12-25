/* eslint-disable class-methods-use-this -- the chanter is one fixed table, but these are the methods the player asks any instrument */
import Instrument from "folktabs-core/src/js/instruments/base";

//The Great Highland Bagpipe is written in ABC as K:HP: the F and C are sharp and the G is natural, so
//the nine notes of the chanter written G A B c d e f g a sound as G A B C# D E F# G A.
export const possibleTunings = ["HP"];

//The pitches (MIDI, as abcjs plays K:HP) of the chanter's nine notes, by the name abcjs gives the pitch.
//Pipers call the C# "C" and the F# "F", and the two G's and A's "low" and "high": see NOTE_LABELS.
const CHANTER = {
  "G": [67, 79],
  "A": [69, 81],
  "B": 71,
  "Db": 73, //C#
  "D": 74,
  "E": 76,
  "Gb": 78, //F#
};

//What a piper calls each pitch
export const NOTE_LABELS = {
  67: "G",
  69: "A",
  71: "B",
  73: "C",
  74: "D",
  76: "E",
  78: "F",
  79: "G",
  81: "A",
};

//The two G's and the two A's are told apart by a small word beside the note (see .register in the style sheet),
//so that the note, and the diagram under it, stay where they are
export const NOTE_REGISTERS = {
  67: "low",
  69: "low",
  79: "high",
  81: "high",
};

//The eight holes of the chanter, top to bottom: the left thumb (on the back), then the left hand's
//index, middle and ring fingers, then the right hand's index, middle, ring and pinky.
export const HOLES = [
  "Left thumb", "Left index", "Left middle", "Left ring",
  "Right index", "Right middle", "Right ring", "Right pinky",
];

//Which holes are covered for each pitch, in the order of HOLES (1 covered, 0 open).
//From https://bagpipejourney.com/articles/finger_positions.shtml
export const FINGERINGS = {
  67: [1, 1, 1, 1, 1, 1, 1, 1], //low G
  69: [1, 1, 1, 1, 1, 1, 1, 0], //low A
  71: [1, 1, 1, 1, 1, 1, 0, 0], //B
  73: [1, 1, 1, 1, 1, 0, 0, 1], //C
  74: [1, 1, 1, 1, 0, 0, 0, 1], //D
  76: [1, 1, 1, 0, 1, 1, 1, 0], //E
  78: [1, 1, 0, 0, 1, 1, 1, 0], //F
  79: [1, 0, 0, 0, 1, 1, 1, 0], //high G
  81: [0, 0, 0, 1, 1, 1, 1, 0], //high A
};

//The drones sound in A: the two tenor drones, an octave below the chanter's low A, and the bass drone two octaves
//below it (config.instrument.dronesEnabled: A3 and A2, in that order). The bass drone is a little louder.
export const DRONE_NOTES = ["A3", "A2"];
export const BASS_DRONE_INDEX = 1;
export const BASS_DRONE_VOLUME = 70; //of 127

//2/3 of the 127 a note has at full volume, which is what abcjs means a gracenote to be
export const GRACE_NOTE_VOLUME = 85;

export default class GreatHighlandBagpipe extends Instrument {
  constructor({
    dronesEnabled = DRONE_NOTES, //the notes of the drones
    capabilities = {},
    ...options
  } = {}) {
    super({
      ...options,
      dronesEnabled,
      possibleTunings,
      capabilities: {
        pluggableGroups: false,
        drones: true, //the drones can be played with the chanter
        fingeringDiagram: true, //the player can show which holes to cover
        graceNotes: true, //the gracenotes before a note are notes to play, so the scroller lists them
        ...capabilities,
      },
    });
    this.init();
  }

  getTuningKeyAbbr() {
    return "hp";
  }

  getTuningNotes() {
    return {...CHANTER};
  }

  //What a piper calls the pitch, rather than the pitch's note name: the C# is "C" and the F# is "F". The label is HTML:
  //the G's and A's have "low" or "high" in a small word after the note
  getNoteLabel({pitchIndex, noteName}) {
    const label = NOTE_LABELS[pitchIndex] || noteName;
    const register = NOTE_REGISTERS[pitchIndex];
    return register ? `${label}<small class="register">${register}</small>` : label;
  }

  //The names of the holes, top to bottom, that getFingering gives a position for each of
  getHoles() {
    return [...HOLES];
  }

  //The holes to cover to play the pitch, in the order of HOLES, or undefined when it is not a chanter note
  getFingering({pitchIndex}) {
    return FINGERINGS[pitchIndex];
  }

  //The drones (see the base instrument), with the bass drone's own volume
  getDrones() {
    return super.getDrones().map((drone) => (drone.index === BASS_DRONE_INDEX && !drone.extra ? {...drone, volume: BASS_DRONE_VOLUME} : drone));
  }

  //abcjs plays a gracenote at 2/3 of its note's volume. The player flattens every note to the full
  //volume (its voicesOff option), and 2/3 of that comes out of abcjs as a volume of 1 in 127: the
  //gracenotes are written but nobody hears them. This gives them 2/3 of the full volume.
  //sequence is what abcjs's setUpAudio returns, and timings are the tune's noteTimings, whose
  //gracenotes play when a note is clicked. Returns the same sequence.
  fixGraceNoteVolume({sequence, timings = []}) {
    const isSilent = (event) => event.volume === 1;
    (sequence?.tracks || []).forEach((track) => {
      track.forEach((event) => {
        if (event.cmd === "note" && isSilent(event)) event.volume = GRACE_NOTE_VOLUME;
      });
    });
    timings.forEach((timing) => {
      (timing?.midiGraceNotePitches || []).forEach((grace) => {
        if (isSilent(grace)) grace.volume = GRACE_NOTE_VOLUME;
      });
    });
    return sequence;
  }
}
