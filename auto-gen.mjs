import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { generateNvidiaText } from './src/sources/nvidia-text.mjs';
import { generateNvidiaImage } from './src/sources/nvidia-image.mjs';

const OUTPUT_DIR = path.join(process.env.HOME, 'OpenShorts', 'auto-generated');
const TEMP_DIR = path.join(OUTPUT_DIR, 'temp');
const SHARED_DIR = path.join(process.env.HOME, 'storage', 'shared', 'Movies');

fs.mkdirSync(TEMP_DIR, { recursive: true });
fs.mkdirSync(SHARED_DIR, { recursive: true });

function createFallbackImage(filename) {
  const pngHeader = Buffer.from([
    0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D,
    0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
    0x08, 0x02, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x0C, 0x49, 0x44,
    0x41, 0x54, 0x08, 0xD7, 0x63, 0xF8, 0xCF, 0xC0, 0x00, 0x00, 0x00, 0x01,
    0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4E, 0x44, 0xAE, 0x42, 0x60, 0x82
  ]);
  fs.writeFileSync(filename, pngHeader);
}

async function generateVideoFromTopic(topic) {
  console.log(`🚀 Starting generation for: "${topic}"`);
  
  console.log('✍️  Writing script...');
  const prompt = `Write a short, engaging 30-second video script about: ${topic}. 
  Format it as a JSON array of objects: [{"scene": "description", "narration": "voiceover text"}]. 
  Keep it visual and exciting. Output ONLY valid JSON.`;
  
  try {
    const { text: scriptJson } = await generateNvidiaText(prompt, { 
      model: 'nvidia/nemotron-3-ultra-550b-a55b',
      log: (m) => process.stdout.write('.') 
    });
    
    let scenes;
    try {
      const cleanJson = scriptJson.replace(/```json|```/g, '').trim();
      scenes = JSON.parse(cleanJson);
      console.log(`\n✅ Script generated: ${scenes.length} scenes`);
    } catch (e) {
      console.error('❌ Failed to parse script JSON:', e.message);
      return;
    }

    console.log('🎨 Generating images...');
    const imageFiles = [];
    
    for (let i = 0; i < scenes.length; i++) {
      const scene = scenes[i];
      console.log(`   🖼️  Scene ${i+1}/${scenes.length}: ${scene.scene.substring(0, 60)}...`);
      
      let imageGenerated = false;
      for (const model of ['klein4', 'flux']) {
        if (imageGenerated) break;
        try {
          const { file } = await generateNvidiaImage(scene.scene, {
            model: model,
            outDir: TEMP_DIR,
            log: () => {}
          });
          imageFiles.push(file);
          console.log(`      ✅ Saved: ${path.basename(file)}`);
          imageGenerated = true;
        } catch (e) {
          console.log(`      ⚠️  ${model} failed, trying next...`);
        }
      }
      
      if (!imageGenerated) {
        const fallback = path.join(TEMP_DIR, `fallback_${i}.png`);
        createFallbackImage(fallback);
        imageFiles.push(fallback);
        console.log(`      🔄  Used fallback image`);
      }
    }

    console.log('🎬 Rendering video...');
    const timestamp = Date.now();
    const outputFile = path.join(OUTPUT_DIR, `${timestamp}_output.mp4`);
    const sharedOutput = path.join(SHARED_DIR, `${timestamp}_output.mp4`);
    
    // SIMPLE FFmpeg: Create a files.txt with durations
    const fileList = path.join(TEMP_DIR, 'files.txt');
    const durationPerScene = 5;
    
    let concatContent = '';
    imageFiles.forEach(file => {
      const escapedFile = file.replace(/'/g, "'\\''");
      concatContent += `file '${escapedFile}'\nduration ${durationPerScene}\n`;
    });
    
    fs.writeFileSync(fileList, concatContent);
    
    // SIMPLE FFmpeg command - no complex filters
    const ffmpegCmd = `ffmpeg -y -f concat -safe 0 -i "${fileList}" -vf "scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2,setsar=1" -c:v libx264 -preset ultrafast -pix_fmt yuv420p -r 30 "${outputFile}"`;
    
    console.log('   Running FFmpeg...');
    
    try {
      execSync(ffmpegCmd, { stdio: 'inherit' });
      
      fs.copyFileSync(outputFile, sharedOutput);
      
      console.log(`\n🎉 SUCCESS!`);
      console.log(`📁 Video saved to: ${sharedOutput}`);
      console.log(`📱 Open your Gallery app and look in the "Movies" folder!`);
    } catch (e) {
      console.error('❌ FFmpeg rendering failed:', e.message);
    }
  } catch (e) {
    console.error('❌ Script generation failed:', e.message);
  }
}

const topic = process.argv[2];
if (!topic) {
  console.log('Usage: node auto-gen.mjs "Your Topic Here"');
  process.exit(1);
}

generateVideoFromTopic(topic).catch(console.error);
