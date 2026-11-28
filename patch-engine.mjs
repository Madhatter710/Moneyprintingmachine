import fs from 'fs';

const file = './bin/openshorts.mjs';
let code = fs.readFileSync(file, 'utf8');

const newBlock = `
// 🎬 CINEMATIC DIRECTOR ENGINE v2 - PRO FIX
const cameraAngles = [
  "extreme close-up macro shot, shallow depth of field, bokeh background",
  "low angle worm's-eye view, dramatic upward perspective",
  "wide environmental shot, sweeping landscape composition",
  "top-down overhead view, bird's eye perspective",
  "dutch angle dynamic shot, tilted frame, energetic mood",
  "over-the-shoulder tracking shot, cinematic follow"
];
const lightingStyles = [
  "golden hour warm backlighting, volumetric light rays",
  "soft morning mist, diffused natural lighting",
  "dramatic side lighting, deep shadows, high contrast",
  "overcast softbox lighting, even exposure, muted tones",
  "rim lighting, silhouette against bright sky",
  "dappled sunlight through trees, natural speckled lighting"
];
const shotIndex = project.shots.indexOf(shot);
const cameraAngle = cameraAngles[shotIndex % cameraAngles.length];
const lighting = lightingStyles[shotIndex % lightingStyles.length];
const basePrompt = shot.imagePrompt || shot.query || shot.visualIntent || "";
const proPromptA = \`Cinematic wildlife photography, \${basePrompt}, \${cameraAngle}, \${lighting}, hyper-detailed texture, 8k resolution, photorealistic, color graded, film grain, shot on 35mm lens, National Geographic style, award-winning composition\`;
log(\`🎬 [\${shot.id}] Directing Shot \${shotIndex + 1}: \${cameraAngle}\`);
const imgA = await generateNvidiaImage(proPromptA, { model: process.env.NVIDIA_IMAGE_MODEL || 'flux', outDir: work, log, width: 1024, height: 1024 });
shot.visual = { ...shot.visual, file: imgA.file, source: 'nvidia', provider: 'nvidia', model: imgA.model, kind: 'image' };
if (shot.durationSec > 6) {
  const nextAngle = cameraAngles[(shotIndex + 1) % cameraAngles.length];
  const nextLighting = lightingStyles[(shotIndex + 1) % lightingStyles.length];
  const proPromptB = \`Cinematic wildlife photography, \${basePrompt}, \${nextAngle}, \${nextLighting}, different perspective from previous shot, hyper-detailed texture, 8k resolution, photorealistic, color graded, film grain, shot on 85mm lens, National Geographic style\`;
  log(\`🎬 [\${shot.id}] Generating B-Roll: \${nextAngle}\`);
  try {
    const imgB = await generateNvidiaImage(proPromptB, { model: process.env.NVIDIA_IMAGE_MODEL || 'flux', outDir: work, log, width: 1024, height: 1024 });
    extras.push({ file: imgB.file, kind: 'image', id: 'nvidia-broll', source: 'nvidia' });
    log(\`✅ [\${shot.id}] B-Roll secured for mid-shot cut\`);
  } catch (e) { log(\`⚠️ [\${shot.id}] B-Roll failed, sticking to A-Roll: \${e.message}\`); }
}
// END CINEMATIC DIRECTOR ENGINE v2
`;

const startMarker = 'const cameraAngles = [';
const endMarker = "B-Roll failed, sticking to A-Roll";

const startIdx = code.indexOf(startMarker);
const endIdx = code.indexOf(endMarker);

if (startIdx !== -1 && endIdx !== -1) {
    const closeBraceIdx = code.indexOf('}', endIdx);
    if (closeBraceIdx !== -1) {
        const before = code.substring(0, startIdx);
        const after = code.substring(closeBraceIdx + 1);
        code = before + newBlock + after;
        fs.writeFileSync(file, code);
        console.log('✅ Engine patched successfully! The Klein4 crash is fixed and prompts are now PRO level.');
    } else {
        console.log('❌ Could not find the end of the old block.');
    }
} else {
    console.log('❌ Old block not found. Make sure you ran the previous injection script first.');
}
