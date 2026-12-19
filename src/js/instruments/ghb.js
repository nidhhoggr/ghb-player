/* eslint-disable class-methods-use-this -- the chanter is one fixed table, but these are the methods the player asks any instrument */
import _ from "lodash";
import Instrument from "./base";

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
  67: "Low G",
  69: "Low A",
  71: "B",
  73: "C",
  74: "D",
  76: "E",
  78: "F",
  79: "High G",
  81: "High A",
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

//The drones sound in A. The two tenor drones are an octave below the chanter's low A and the bass
//drone two octaves below it. Where the pitch is the chanter's own, written pitch for pitch.
export const DRONES = [
  {name: "tenor", note: "A3", pitch: 57, volume: 60},
  {name: "bass", note: "A2", pitch: 45, volume: 70},
];

//2/3 of the 127 a note has at full volume, which is what abcjs means a gracenote to be
export const GRACE_NOTE_VOLUME = 85;

//how often a drone note is started again, and how long each lasts (a little longer, so they overlap)
export const DRONE_STEP_SECONDS = 2;
export const DRONE_NOTE_SECONDS = 2.3;

export default class GreatHighlandBagpipe extends Instrument {
  constructor({
    dronesOn = true,
    capabilities = {},
    ...options
  } = {}) {
    super({
      ...options,
      possibleTunings,
      capabilities: {
        pluggableGroups: false,
        drones: true, //the drones can be played with the chanter
        fingeringDiagram: true, //the player can show which holes to cover
        graceNotes: true, //the gracenotes before a note are notes to play, so the scroller lists them
        ...capabilities,
      },
    });
    this.dronesOn = dronesOn;
    this.init();
  }

  getTuningKeyAbbr() {
    return "hp";
  }

  getTuningNotes() {
    return {...CHANTER};
  }

  //What a piper calls the pitch, rather than the pitch's note name: the C# is "C" and the F# is "F"
  getNoteLabel({pitchIndex, noteName}) {
    return NOTE_LABELS[pitchIndex] || noteName;
  }

  //The names of the holes, top to bottom, that getFingering gives a position for each of
  getHoles() {
    return [...HOLES];
  }

  //The holes to cover to play the pitch, in the order of HOLES, or undefined when it is not a chanter note
  getFingering({pitchIndex}) {
    return FINGERINGS[pitchIndex];
  }

  //The drones, as { name, pitch, volume }. Empty when they are off.
  getDrones() {
    return this.dronesOn ? DRONES.map((drone) => ({...drone})) : [];
  }

  setDronesOn(on) {
    this.dronesOn = !!on;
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

  //Adds the drones to a flattened sequence (what abcjs's setUpAudio returns) as notes held for the
  //whole tune. The soundfont's samples last about 2.4 seconds, so a drone is a chain of notes that
  //overlap a little rather than one long note. secondsPerWholeNote converts the sequence's
  //durations (in whole notes) to seconds. Returns the same sequence.
  addDronesToSequence({sequence, secondsPerWholeNote, program = this.midiProgram}) {
    const drones = this.getDrones();
    if (!drones.length || !sequence?.totalDuration || !(secondsPerWholeNote > 0)) return sequence;
    const step = DRONE_STEP_SECONDS / secondsPerWholeNote;
    const length = DRONE_NOTE_SECONDS / secondsPerWholeNote;
    drones.forEach(({pitch, volume}) => {
      const track = [{cmd: "program", channel: 0, instrument: program}];
      for (let start = 0; start < sequence.totalDuration; start += step) {
        track.push({
          cmd: "note",
          pitch,
          volume,
          start,
          //the last note stops with the tune
          duration: _.min([length, sequence.totalDuration - start + 0.0001]),
          gap: 0,
          instrument: program,
        });
      }
      sequence.tracks.push(track);
    });
    return sequence;
  }
}
