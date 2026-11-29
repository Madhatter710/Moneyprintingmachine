import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import os from 'node:os';

// --- CONFIGURATION ---
const DEFAULT_OUTPUT_DIR = path.join(os.homedir(), 'storage', 'shared', 'Download');
const SCRIPT_TEXT = "From the ashes of destruction, a legend is reborn. The phoenix rises, a symbol of hope and renewal.";
const VOICE_NAME = "en-US-GuyNeural";

// --- HELPER FUNCTIONS ---
const run = (cmd, silent = false) => {
  try { 
    const options = silent ? { stdio: ['ignore', 'pipe', 'pipe'] } : { stdio: 'inherit' };
    return execSync(cmd, options); 
  } catch (e) { 
    if (!silent) console.error(`❌ Command failed: ${cmd}`); 
    throw e; 
  }
};

// --- MAIN LOGIC ---
async function generateAudio(inputVideoPath) {
  let INPUT_VIDEO = inputVideoPath;

  if (!INPUT_VIDEO || !fs.existsSync(INPUT_VIDEO)) {
    console.error(`❌ Error: Video not found at ${INPUT_VIDEO}`);
    process.exit(1);
  }

  const OUTPUT_VIDEO = path.join(DEFAULT_OUTPUT_DIR, `phoenix_final_${Date.now()}.mp4`);
  const tempDir = path.join(os.homedir(), 'OpenShorts', 'temp-audio-' + Date.now());
  fs.mkdirSync(tempDir, { recursive: true });

  const voiceFile = path.join(tempDir, 'voice.mp3');
  const musicFile = path.join(tempDir, 'music.mp3');
  const sfxFile = path.join(tempDir, 'whoosh.mp3');
  
  console.log(`\n🎙️  Starting Audio Master for: ${path.basename(INPUT_VIDEO)}`);

  try {
    // 1. Voiceover
    console.log('🗣️  Generating Voiceover...');
    run(`edge-tts --text "${SCRIPT_TEXT}" --voice ${VOICE_NAME} --write-media "${voiceFile}"`);
    console.log('✅ Voiceover generated.');

    // 2. Music
    console.log('🎵 Getting Background Music...');
    const musicUrl = 'https://files.freemusicarchive.org/storage-freemusicarchive-org/music/no_curator/Tours/Enthusiast/Tours_-_01_-_Enthusiast.mp3';
    try {
      run(`curl -L -o "${musicFile}" "${musicUrl}"`, true);
      console.log('✅ Music downloaded.');
    } catch {
      console.warn('⚠️  Music download failed. Using silence.');
      run(`ffmpeg -y -f lavfi -i anullsrc=r=44100:cl=mono -t 10 -c:a libmp3lame "${musicFile}"`);
    }

    // 3. SFX
    console.log('🌬️  Creating Whoosh SFX...');
    run(`ffmpeg -y -f lavfi -i "sine=frequency=100:duration=0.5" -af "volume=0.8,afade=t=in:st=0:d=0.05,afade=t=out:st=0.45:d=0.05" "${sfxFile}"`);
    console.log('✅ SFX created.');

    // 4. Mix (FIXED: Correct single-input filter chain)
    console.log('🎚️  Mixing Audio...');
    const voiceDuration = parseFloat(run(`ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${voiceFile}"`, true).toString().trim());
    const transitionTime = (voiceDuration / 2).toFixed(2);

    // The Fix: Trim music FIRST, then mix with voice.
    const filterComplex = `
      [1:a]volume=1.0[voice];
      [2:a]aloop=loop=-1:size=2M[music_loop];
      [music_loop]atrim=0:${voiceDuration},asetpts=PTS-STARTPTS[music_trim];
      [music_trim]volume=0.15[music_low];
      [voice][music_low]amix=inputs=2:duration=first:dropout_transition=2[mixed_main];
      [3:a]adelay=${transitionTime * 1000}|${transitionTime * 1000}[sfx_delayed];
      [mixed_main][sfx_delayed]amix=inputs=2:duration=first[audio_final]
    `;

    run(`ffmpeg -y -i "${INPUT_VIDEO}" -i "${voiceFile}" -i "${musicFile}" -i "${sfxFile}" -filter_complex "${filterComplex}" -map 0:v -map "[audio_final]" -c:v copy -c:a aac -b:a 192k "${OUTPUT_VIDEO}"`);

    console.log(`\n🎉 SUCCESS! Final Video: ${OUTPUT_VIDEO}`);
    console.log(`📱 Open with: termux-open "${OUTPUT_VIDEO}"`);

  } catch (e) {
    console.error('\n💥 Error:', e.message);
  } finally {
    try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch {}
  }
}

const inputPath = process.argv[2];
generateAudio(inputPath).catch(console.error);
