/* The browser engine, checked against the same samples the Python tests use.
 *
 * Two ports of one algorithm drift apart quietly. The way to notice is to make
 * both answer the same question about the same bytes: how many frames are in
 * this file, and where does each one start. ffprobe supplies the truth.
 *
 *     node --test web/lib/engine.test.mjs
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { diagnose, repair, preview } from './repair.js';
import { parseBoxes } from './boxes.js';
import { audioClockHolds } from './build.js';

const work = mkdtempSync(join(tmpdir(), 'argano-js-'));

function ffmpegAvailable() {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

const HAVE_FFMPEG = ffmpegAvailable();

function encode(name, args) {
  const path = join(work, name);
  if (!existsSync(path)) {
    execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args, path]);
  }
  return path;
}

function probe(path) {
  const out = execFileSync('ffprobe', [
    '-v', 'error', '-show_entries',
    'format=duration:stream=codec_type,nb_frames,width,height',
    '-of', 'json', path,
  ]).toString();
  const data = JSON.parse(out);
  const result = { duration: Number(data.format.duration || 0) };
  for (const stream of data.streams || []) {
    result[stream.codec_type] = {
      frames: Number(stream.nb_frames || 0),
      width: Number(stream.width || 0),
      height: Number(stream.height || 0),
    };
  }
  return result;
}

/* Strip the index and blank the media length, which is what a recorder that
 * was interrupted leaves behind. */
function breakFile(source, name) {
  const data = new Uint8Array(readFileSync(source));
  const boxes = parseBoxes(data, 0, data.length);
  const parts = [];
  for (const box of boxes) {
    if (box.name === 'moov') continue;
    parts.push(data.subarray(box.offset, box.end));
  }
  let total = 0;
  for (const part of parts) total += part.length;
  const out = new Uint8Array(total);
  let at = 0;
  for (const part of parts) { out.set(part, at); at += part.length; }
  for (const box of parseBoxes(out, 0, out.length)) {
    if (box.name === 'mdat') out.set([0, 0, 0, 0], box.offset);
  }
  const path = join(work, name);
  writeFileSync(path, out);
  return path;
}

function asFile(path) {
  return new File([readFileSync(path)], path.split('/').pop());
}

const SAMPLE = () => encode('h264-aac.mov', [
  '-f', 'lavfi', '-i', 'testsrc2=size=320x240:rate=25:duration=6',
  '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=44100:duration=6',
  '-c:v', 'libx264', '-preset', 'ultrafast', '-g', '25', '-bf', '2',
  '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '96k', '-ac', '1', '-f', 'mov',
]);

test('an unfinalised recording is recognised for what it is', { skip: !HAVE_FFMPEG }, async () => {
  const broken = breakFile(SAMPLE(), 'broken.mov');
  const info = await diagnose(asFile(broken));
  assert.equal(info.unfinalised, true);
  assert.equal(info.needsReference, true);
  assert.ok(info.mediaSize > 0);
  assert.match(info.verdict, /final/);
});

test('every frame comes back', { skip: !HAVE_FFMPEG }, async () => {
  const source = SAMPLE();
  const broken = breakFile(source, 'broken2.mov');
  const result = await repair(asFile(broken), { reference: asFile(source) });
  const truth = probe(source);

  assert.equal(result.videoFrames, truth.video.frames);
  assert.equal(result.audioFrames, truth.audio.frames);
  assert.equal(result.width, truth.video.width);
  assert.equal(result.height, truth.video.height);
  assert.equal(result.damage.length, 0);
});

test('the repaired file plays, and its media is byte for byte the original',
  { skip: !HAVE_FFMPEG }, async () => {
    const source = SAMPLE();
    const broken = breakFile(source, 'broken3.mov');
    const result = await repair(asFile(broken), { reference: asFile(source) });

    const out = join(work, 'fixed.mov');
    writeFileSync(out, Buffer.from(await result.blob.arrayBuffer()));
    const truth = probe(source);
    const fixed = probe(out);
    assert.equal(fixed.video.frames, truth.video.frames);
    assert.ok(Math.abs(fixed.duration - truth.duration) < 0.2,
      `duration ${fixed.duration} against ${truth.duration}`);

    const media = (path) => {
      const data = new Uint8Array(readFileSync(path));
      const mdat = parseBoxes(data, 0, data.length).find((b) => b.name === 'mdat');
      return data.subarray(mdat.payload, mdat.end);
    };
    assert.deepEqual(media(out), media(broken), 'the media was not copied unchanged');
  });

test('a file that still has an index does not need a second one',
  { skip: !HAVE_FFMPEG }, async () => {
    const source = SAMPLE();
    const result = await repair(asFile(source), {});
    assert.equal(result.videoFrames, probe(source).video.frames);
    assert.match(result.profileSource, /own/);
  });

test('with no reference and no index, it says so rather than guessing',
  { skip: !HAVE_FFMPEG }, async () => {
    const broken = breakFile(SAMPLE(), 'broken4.mov');
    await assert.rejects(
      () => repair(asFile(broken), {}),
      (err) => /reference/i.test(err.message),
    );
  });

/* Digital silence, a muted microphone: its AAC frames are six bytes, so the
 * sound beside a frame of video is shorter than a run is usually allowed to
 * be. On 28/10/2026 such a file came back with 9 audio frames out of 658 and
 * 0.17 seconds long instead of 14. */
test('a recording with the microphone muted keeps every frame and its length',
  { skip: !HAVE_FFMPEG }, async () => {
    const source = encode('h264-muted.mov', [
      '-f', 'lavfi', '-i', 'testsrc2=size=320x240:rate=30:duration=6',
      '-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000', '-t', '6',
      '-c:v', 'libx264', '-preset', 'ultrafast', '-g', '30', '-bf', '2',
      '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-ac', '2', '-f', 'mov',
    ]);
    const broken = breakFile(source, 'broken-muted.mov');
    const result = await repair(asFile(broken), { reference: asFile(source) });
    const truth = probe(source);
    assert.equal(result.videoFrames, truth.video.frames);
    assert.equal(result.audioFrames, truth.audio.frames);
    assert.equal(result.damage.length, 0);

    const out = join(work, 'fixed-muted.mov');
    writeFileSync(out, Buffer.from(await result.blob.arrayBuffer()));
    const fixed = probe(out);
    assert.ok(Math.abs(fixed.duration - truth.duration) < 0.15,
      `duration ${fixed.duration} against ${truth.duration}`);
  });

/* Slow motion: at 120 frames a second a run of video between two runs of sound
 * is two or three frames, and until 31/10/2026 the runs of two were thrown away
 * with the sound. */
test('every frame comes back at 120 frames a second', { skip: !HAVE_FFMPEG }, async () => {
  const source = encode('h264-120.mov', [
    '-f', 'lavfi', '-i', 'testsrc2=size=320x240:rate=120:duration=3',
    '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000:duration=3',
    '-c:v', 'libx264', '-preset', 'ultrafast', '-g', '120', '-bf', '0',
    '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-ac', '2', '-f', 'mov',
  ]);
  const broken = breakFile(source, 'broken-120.mov');
  const result = await repair(asFile(broken), { reference: asFile(source) });
  const truth = probe(source);
  assert.equal(result.videoFrames, truth.video.frames);
  assert.equal(result.audioFrames, truth.audio.frames);
  assert.equal(result.damage.length, 0);
});

/* With no sound there is no clock, and the rate comes from the reference.
 * Thirty was the guess, and a sixty a second recording played at half speed. */
test('a recording with no sound plays at the rate of its reference', { skip: !HAVE_FFMPEG }, async () => {
  const source = encode('h264-silent-60.mov', [
    '-f', 'lavfi', '-i', 'testsrc2=size=320x240:rate=60:duration=4',
    '-c:v', 'libx264', '-preset', 'ultrafast', '-g', '60', '-bf', '2',
    '-pix_fmt', 'yuv420p', '-f', 'mov',
  ]);
  const broken = breakFile(source, 'broken-silent-60.mov');
  const result = await repair(asFile(broken), { reference: asFile(source) });
  const out = join(work, 'fixed-silent-60.mov');
  writeFileSync(out, Buffer.from(await result.blob.arrayBuffer()));
  assert.ok(Math.abs(probe(out).duration - probe(source).duration) < 0.05,
    `duration ${probe(out).duration} against ${probe(source).duration}`);
});

test('a clock that would play the video faster than any camera records is not used', () => {
  assert.equal(audioClockHolds([0, 1600, 3200, 4800], 48000), true);
  assert.equal(audioClockHolds([0, 1, 2, 3, 4], 48000), false);
  assert.equal(audioClockHolds([0], 48000), true);
});

test('the output has the shape a player expects', { skip: !HAVE_FFMPEG }, async () => {
  const source = SAMPLE();
  const broken = breakFile(source, 'broken5.mov');
  const result = await repair(asFile(broken), { reference: asFile(source) });
  const data = new Uint8Array(await result.blob.arrayBuffer());
  const names = parseBoxes(data, 0, data.length).map((b) => b.name);
  assert.deepEqual(names, ['ftyp', 'mdat', 'moov']);
  assert.equal(result.findings.filter((f) => f.level === 'error').length, 0);
});

for (const [ext, codec] of [['mp4', 'libx264'], ['m4v', 'libx264'], ['mov', 'libx265']]) {
  test(`recovered ${codec} ${ext} decodes with a separate reference`, { skip: !HAVE_FFMPEG }, async () => {
    const clip = (seconds) => encode(`clip-${seconds}.${ext}`, [
      '-f', 'lavfi', '-i', `testsrc2=size=320x240:rate=30:duration=${seconds}`,
      '-f', 'lavfi', '-i', `sine=sample_rate=48000:duration=${seconds}`,
      '-c:v', codec, '-preset', 'ultrafast', '-g', '30',
      ...(codec === 'libx265' ? ['-tag:v', 'hvc1', '-x265-params', 'log-level=error'] : []),
      '-c:a', 'aac', '-f', ext === 'm4v' ? 'ipod' : ext,
    ]);
    const src = clip(3);
    const damaged = asFile(breakFile(src, `broken.${ext}`));
    const result = await repair(damaged, { reference: asFile(clip(1)) });
    const output = join(work, `restored-${ext}.mov`);
    writeFileSync(output, new Uint8Array(await result.blob.arrayBuffer()));
    execFileSync('ffmpeg', ['-v', 'error', '-xerror', '-i', output, '-enc_time_base:v', 'demux', '-f', 'null', '-']);
    const actual = probe(output);
    const expected = probe(src);
    assert.deepEqual(actual.video, expected.video);
    assert.equal(actual.audio.frames, expected.audio.frames);
    assert.ok(Math.abs(actual.duration - expected.duration) < 0.1);
    assert.deepEqual(result.findings, []);
  });
}

test('empty and unrelated data cannot be sold as recovered video', async () => {
  for (const bytes of ['', 'not an mp4']) {
    const file = new File([bytes], 'invalid.mp4');
    assert.equal((await diagnose(file)).repairable, false);
    await assert.rejects(repair(file), /no mdat/i);
  }
});

test('reads a trailing index beyond the initial 8 MiB', { skip: !HAVE_FFMPEG }, async () => {
  const data = readFileSync(SAMPLE());
  const index = parseBoxes(data, 0, data.length).find(b => b.name === 'moov');
  const padding = Buffer.alloc(9 << 20);
  padding.writeUInt32BE(padding.length);
  padding.write('free', 4);
  const file = new File([data.subarray(0, index.offset), padding, data.subarray(index.offset)], 'large.mov');
  assert.equal((await diagnose(file)).indexReadable, true);
});

test('multiple segments never silently produce a first-segment-only repair', async () => {
  const segment = Buffer.from('000000096d646174ff', 'hex');
  const file = new File([segment, segment], 'segmented.mp4');
  assert.equal((await diagnose(file)).repairable, false);
  await assert.rejects(repair(file), /multiple media segments/);
});

test('a cut inside the media retains a playable prefix', { skip: !HAVE_FFMPEG }, async () => {
  const source = SAMPLE();
  const data = readFileSync(source);
  const media = parseBoxes(data, 0, data.length).find(box => box.name === 'mdat');
  const cut = new File([data.subarray(0, media.payload + Math.floor(media.size * 0.75))], 'cut.mov');
  assert.equal((await diagnose(cut)).truncated, true);
  const result = await repair(cut, { reference: asFile(source) });
  const path = join(work, 'partial.mov');
  writeFileSync(path, new Uint8Array(await result.blob.arrayBuffer()));
  assert.ok(result.videoFrames > 90 && result.videoFrames < probe(source).video.frames);
  execFileSync('ffmpeg', ['-v', 'error', '-xerror', '-i', path, '-enc_time_base:v', 'demux', '-f', 'null', '-']);
});

test('preview contains only selected samples, even for a short recording', { skip: !HAVE_FFMPEG }, async () => {
  for (const seconds of [1, 6, 45]) {
    const source = encode(`preview-${seconds}.mp4`, [
      '-f', 'lavfi', '-i', `testsrc2=size=160x120:rate=25:duration=${seconds}`,
      '-f', 'lavfi', '-i', `sine=sample_rate=44100:duration=${seconds}`,
      '-c:v', 'libx264', '-preset', 'ultrafast', '-bf', '2', '-g', '25', '-c:a', 'aac',
    ]);
    const damaged = breakFile(source, `no-index-${seconds}.mp4`);
    const result = await preview(asFile(damaged), { reference: asFile(source) });
    const path = join(work, `preview-${seconds}.mov`);
    const data = Buffer.from(await result.blob.arrayBuffer());
    writeFileSync(path, data);
    const actual = probe(path);
    assert.ok(actual.video.frames > 0 && actual.video.frames <= result.videoFrames / 2);
    assert.ok(actual.audio.frames > 0 && actual.audio.frames <= result.audioFrames / 2);
    assert.ok(actual.duration <= 20);
    const packets = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'packet=size', '-of', 'json', path]));
    const media = parseBoxes(data, 0, data.length).find(b => b.name === 'mdat');
    assert.equal(media.end - media.payload, packets.packets.reduce((sum, p) => sum + Number(p.size), 0));
    execFileSync('ffmpeg', ['-v', 'error', '-xerror', '-i', path, '-enc_time_base:v', 'demux', '-f', 'null', '-']);
  }
});

test('unsupported codecs cannot reach checkout', { skip: !HAVE_FFMPEG }, async () => {
  for (const [codec, audio] of [['mpeg4', 'aac'], ['libx264', 'pcm_s16le']]) {
    const file = encode(codec + '-unsupported.mov', [
      '-f', 'lavfi', '-i', 'testsrc2=size=160x120:duration=1',
      '-f', 'lavfi', '-i', 'sine=duration=1', '-c:v', codec, '-c:a', audio,
    ]);
    await assert.rejects(preview(asFile(file)), /H.264|AAC/);
  }
});

test('a single video frame is never returned as a complete free preview', { skip: !HAVE_FFMPEG }, async () => {
  const file = encode('one-frame.mp4', [
    '-f', 'lavfi', '-i', 'testsrc2=size=160x120:rate=25', '-frames:v', '1', '-c:v', 'libx264',
  ]);
  await assert.rejects(preview(asFile(file)), /Too few intact video frames/);
});

test('fragmented MP4 and audio-only files are rejected before preview', { skip: !HAVE_FFMPEG }, async () => {
  const fragmented = encode('fragmented.mp4', [
    '-f', 'lavfi', '-i', 'testsrc2=size=160x120:duration=2', '-c:v', 'libx264', '-g', '12',
    '-movflags', 'frag_keyframe+empty_moov',
  ]);
  await assert.rejects(preview(asFile(fragmented)), /multiple media segments/);
  const audioOnly = encode('audio.mp4', ['-f', 'lavfi', '-i', 'sine=duration=1', '-c:a', 'aac']);
  await assert.rejects(preview(asFile(audioOnly)), /Audio-only/);
});
