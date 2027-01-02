// Builds a plane's ambience from real recordings (CC0, ../../sound-src/SOURCES.md) with ffmpeg alone: a seamless stereo
// loop, public/sounds/ambient-<name>.mp3. (Innistrad's is made by build-sounds.py, which needs Python.)
// Run (from app/): node scripts/build-ambience.mjs <path to ffmpeg.exe> [name]
import { spawnSync } from "node:child_process";
import path from "node:path";

const [FF = "ffmpeg", only] = process.argv.slice(2);
const SRC = path.resolve("../sound-src"), OUT = path.resolve("public/sounds");
const SECS = 72, FADE = 6; // loop length, and how long its end flows into its start
/** level: the whole loop's gain (dB; aim for about -25 LUFS). Layers: file, gain (dB), start (s) in the left and the right ear, filters. */
const AMBIENT = {
  // open sky: a high, thin wind over the cliffs (Innistrad's is a low, dark one)
  zendikar: { level: 10, layers: [
    ["storm_arwen_2022.flac", 0, [82, 90], "highpass=f=260,lowpass=f=4200,dynaudnorm=f=2000:g=31:p=0.2:m=8"],
  ] },
  // a city without an end: muffled wind between the houses, and now and then a bell a few districts away
  ravnica: { level: 6, layers: [
    ["storm_arwen_2022.flac", 0, [8, 15], "highpass=f=90,lowpass=f=900,dynaudnorm=f=2000:g=31:p=0.2:m=8"],
    ["gong_01.ogg", -17, [0, 0], "asetrate=33000,aresample=44100,lowpass=f=1100,apad=pad_dur=4,aecho=0.7:0.6:240|510|830:0.45|0.3|0.2,adelay=16000,apad"],
    ["gong_02.ogg", -20, [0, 0], "asetrate=30000,aresample=44100,lowpass=f=900,apad=pad_dur=4,aecho=0.7:0.6:310|620|940:0.45|0.3|0.2,adelay=49000,apad"],
  ] },
  // a warm coast: long waves of wind that come and go like surf, over a soft sea breeze
  theros: { level: 11.5, layers: [
    ["storm_arwen_2022.flac", 0, [30, 37], "highpass=f=350,lowpass=f=2600,dynaudnorm=f=2000:g=31:p=0.2:m=8,tremolo=f=0.11:d=0.75"],
    ["storm_arwen_2022.flac", -9, [60, 68], "highpass=f=120,lowpass=f=700,dynaudnorm=f=2000:g=31:p=0.2:m=8"],
  ] },
  // deep jungle: leaves rustling high up, and water running somewhere close
  ixalan: { level: 15, layers: [
    ["storm_arwen_2022.flac", -4, [12, 21], "highpass=f=1400,lowpass=f=6500,dynaudnorm=f=2000:g=31:p=0.2:m=8,tremolo=f=0.17:d=0.5"],
    ["storm_arwen_2022.flac", -12, [44, 52], "highpass=f=100,lowpass=f=500,dynaudnorm=f=2000:g=31:p=0.2:m=8"],
    ["water_2.wav", -20, [0, 0], "lowpass=f=2400,aecho=0.7:0.6:180|390:0.35|0.2,adelay=11000,apad"],
    ["water_5.wav", -21, [0, 0], "lowpass=f=2200,aecho=0.7:0.6:210|430:0.35|0.2,adelay=38000,apad"],
  ] },
  // a hollow metal world: a low rumble from below, and struck metal very far off
  phyrexia: { level: 9, layers: [
    ["storm_arwen_2022.flac", 0, [100, 91], "highpass=f=55,lowpass=f=330,dynaudnorm=f=2000:g=31:p=0.2:m=8"],
    ["gong_02.ogg", -16, [0, 0], "asetrate=15000,aresample=44100,lowpass=f=700,apad=pad_dur=6,aecho=0.7:0.6:370|790|990:0.5|0.35|0.25,adelay=9000,apad"],
    ["gong_01.ogg", -18, [0, 0], "asetrate=13000,aresample=44100,lowpass=f=600,apad=pad_dur=6,aecho=0.7:0.6:290|680|970:0.5|0.35|0.25,adelay=43000,apad"],
  ] },
  // a summer meadow that never ends: a light breeze through leaves, and a brook behind the hill
  lorwyn: { level: 13, layers: [
    ["storm_arwen_2022.flac", -3, [24, 33], "highpass=f=900,lowpass=f=5200,dynaudnorm=f=2000:g=31:p=0.2:m=8,tremolo=f=0.13:d=0.6"],
    ["storm_arwen_2022.flac", -14, [70, 78], "highpass=f=140,lowpass=f=600,dynaudnorm=f=2000:g=31:p=0.2:m=8"],
    ["water_5.wav", -22, [0, 0], "lowpass=f=2600,aecho=0.7:0.6:150|330:0.3|0.2,adelay=14000,apad"],
    ["water_2.wav", -23, [0, 0], "lowpass=f=2600,aecho=0.7:0.6:170|360:0.3|0.2,adelay=52000,apad"],
  ] },
  // a cold steppe: wind with nothing in its way, and a monastery gong on the far side of the valley
  tarkir: { level: 10, layers: [
    ["storm_arwen_2022.flac", 0, [50, 41], "highpass=f=180,lowpass=f=2400,dynaudnorm=f=2000:g=31:p=0.2:m=8,tremolo=f=0.1:d=0.45"],
    ["gong_02.ogg", -19, [0, 0], "asetrate=24000,aresample=44100,lowpass=f=900,apad=pad_dur=5,aecho=0.7:0.6:420|760|980:0.45|0.3|0.2,adelay=21000,apad"],
  ] },
  // a desert at noon: dry, thin wind that carries sand, and under it the heat itself
  amonkhet: { level: 12, layers: [
    ["storm_arwen_2022.flac", -2, [96, 87], "highpass=f=2200,lowpass=f=8000,dynaudnorm=f=2000:g=31:p=0.2:m=8,tremolo=f=0.1:d=0.8"],
    ["storm_arwen_2022.flac", -5, [15, 27], "highpass=f=200,lowpass=f=900,dynaudnorm=f=2000:g=31:p=0.2:m=8"],
  ] },
};

for (const [name, a] of Object.entries(AMBIENT)) {
  if (only && only !== name) continue;
  const args = ["-v", "error", "-y"], parts = [], ears = [[], []];
  let i = 0;
  for (const [file, gain, starts, filters] of a.layers) for (const ear of [0, 1]) {
    args.push("-i", path.join(SRC, file));
    parts.push(`[${i}:a]aresample=44100,aformat=channel_layouts=mono,atrim=start=${starts[ear]},asetpts=N/SR/TB,${filters},atrim=duration=${SECS + FADE},volume=${gain}dB[l${i}]`);
    ears[ear].push(`[l${i}]`);
    i++;
  }
  ears.forEach((ls, e) => parts.push(`${ls.join("")}amix=inputs=${ls.length}:normalize=0:duration=shortest[e${e}]`));
  // stereo; its last FADE seconds are laid over the start, so the loop has no seam
  parts.push(`[e0][e1]join=inputs=2:channel_layout=stereo,asplit[x][y]`,
    `[x]atrim=duration=${SECS},afade=t=in:d=${FADE}:curve=qsin[body]`,
    `[y]atrim=start=${SECS},asetpts=N/SR/TB,afade=t=out:d=${FADE}:curve=qsin,apad=whole_dur=${SECS}[tail]`,
    `[body][tail]amix=inputs=2:normalize=0,volume=${a.level}dB[o]`);
  const out = path.join(OUT, `ambient-${name}.mp3`);
  const r = spawnSync(FF, [...args, "-filter_complex", parts.join(";"), "-map", "[o]", "-c:a", "libmp3lame", "-b:a", "96k", out], { encoding: "utf8" });
  if (r.status) { console.error(r.stderr); process.exit(1); }
  console.log("made", out);
}
