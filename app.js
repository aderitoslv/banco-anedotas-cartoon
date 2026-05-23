/* ==========================================
   TikTok Cartoon Joke Generator - Main Logic
   ========================================== */

// ------------------------------------------
// 1. Application State & Defaults
// ------------------------------------------
const state = {
    // List of characters (up to 6)
    characters: [
        {
            id: 'char_0',
            name: 'Manel',
            gender: 'male',
            skinColor: '#ffdbac',
            hairStyle: 'short',
            hairColor: '#111111',
            shirtColor: '#3b82f6',
            eyeStyle: 'cute',
            voicePitch: 180, // Hz
            voiceSpeed: 70   // ms per character
        },
        {
            id: 'char_1',
            name: 'Maria',
            gender: 'female',
            skinColor: '#f1c27d',
            hairStyle: 'long',
            hairColor: '#f59e0b',
            shirtColor: '#ef4444',
            eyeStyle: 'normal',
            voicePitch: 290, // Hz
            voiceSpeed: 55   // ms per character
        },
        {
            id: 'char_2',
            name: 'Professor',
            gender: 'male',
            skinColor: '#e0ac69',
            hairStyle: 'curly',
            hairColor: '#4b5563',
            shirtColor: '#10b981',
            eyeStyle: 'funny',
            voicePitch: 110, // Hz
            voiceSpeed: 90   // ms per character
        }
    ],

    // Dialogue Timeline Steps
    dialogues: [
        {
            id: 'line_0',
            speakerId: 'char_0',
            text: 'Olha Maria, tu sabes por que é que os peixes não gostam de computadores?',
            emotion: 'neutral',
            soundEffect: 'none'
        },
        {
            id: 'line_1',
            speakerId: 'char_1',
            text: 'Não faço a mínima ideia, Manel! Porquê?',
            emotion: 'surprised',
            soundEffect: 'none'
        },
        {
            id: 'line_2',
            speakerId: 'char_0',
            text: 'Porque eles têm muito medo de cair na NET!',
            emotion: 'happy',
            soundEffect: 'badumtss'
        },
        {
            id: 'line_3',
            speakerId: 'char_1',
            text: 'Ahaha! Essa foi muito má, Manel!',
            emotion: 'happy',
            soundEffect: 'laughter'
        }
    ],

    // Playback State
    isPlaying: false,
    currentLineIndex: -1,
    lineTimer: null,
    speechTimers: [], // Store timeouts for character beeps

    // Stage Positions (Dynamic slide-in matching vertical screen)
    stage: {
        left: {
            characterId: 'char_0',
            currentX: 270,
            targetX: 270,
            transitionState: 'idle', // 'idle', 'sliding-out', 'sliding-in'
            nextCharacterId: null
        },
        right: {
            characterId: 'char_1',
            currentX: 810,
            targetX: 810,
            transitionState: 'idle',
            nextCharacterId: null
        },
        activeSpeakerId: 'char_0'
    },

    // Background floating particle states (for Neon gradient theme)
    particles: [],

    // Exporter State
    isExporting: false,
    mediaRecorder: null,
    recordedChunks: []
};

// Colors for selector presets
const SKIN_PALETTE = ['#ffdbac', '#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffd1a9'];
const SHIRT_PALETTE = ['#3b82f6', '#ef4444', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#06b6d4', '#14b8a6'];
const HAIR_PALETTE = ['#111111', '#78350f', '#f59e0b', '#d1d5db', '#4b5563', '#a78bfa', '#ec4899'];

// ------------------------------------------
// 2. Audio Engine (Web Audio API Synthesizer)
// ------------------------------------------
let audioCtx = null;
let masterGain = null;     // Output volume control for preview speakers
let recordGain = null;     // Output volume control for recorder (always 1.0)
let recordDestination = null;
let musicIntervalId = null;

function initAudio() {
    if (audioCtx) return;
    
    // Create audio context
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    
    // Create destination for recording
    recordDestination = audioCtx.createMediaStreamDestination();
    
    // Master gain for speakers
    masterGain = audioCtx.createGain();
    const vol = parseFloat(document.getElementById('audio-volume').value) / 100;
    masterGain.gain.value = vol;
    masterGain.connect(audioCtx.destination);
    
    // Record gain (always full volume)
    recordGain = audioCtx.createGain();
    recordGain.gain.value = 1.0;
    recordGain.connect(recordDestination);
}

function playSoundNode(node) {
    if (!audioCtx) return;
    node.connect(masterGain);
    node.connect(recordGain);
}

// Animal Crossing style Speech synthesis
function speakCartoonLine(text, speaker) {
    if (!audioCtx) return;
    
    // Clear previous speech timers
    state.speechTimers.forEach(t => clearTimeout(t));
    state.speechTimers = [];
    
    const pitch = speaker.voicePitch || 200;
    const speed = speaker.voiceSpeed || 70;
    
    let delay = 0;
    
    for (let i = 0; i < text.length; i++) {
        const char = text[i];
        
        // Skip spaces and add slight pauses for punctuation
        if (char === ' ') {
            delay += speed;
            continue;
        }
        if (char === ',' || char === ';' || char === '-') {
            delay += speed * 2.5;
            continue;
        }
        if (char === '.' || char === '!' || char === '?') {
            delay += speed * 4.5;
            continue;
        }
        
        // Schedule beep tone
        const startTime = audioCtx.currentTime + (delay / 1000);
        const timerId = setTimeout(() => {
            if (state.isPlaying) {
                // Modulate mouth opening on the active frame
                const mouthAction = 1.0; 
                scheduleBeep(pitch, speed / 1000, audioCtx.currentTime);
            }
        }, delay);
        
        state.speechTimers.push(timerId);
        delay += speed;
    }
}

function scheduleBeep(basePitch, duration, startTime) {
    if (!audioCtx) return;
    
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    const filter = audioCtx.createBiquadFilter();
    
    // Triangle wave gives a cute, flute/bubble sound
    osc.type = 'triangle';
    
    // Slight random pitch variation to sound less robotic
    const pitchVariation = (Math.random() - 0.5) * (basePitch * 0.12);
    const finalPitch = basePitch + pitchVariation;
    osc.frequency.setValueAtTime(finalPitch, startTime);
    
    // Envelope: quick attack, smooth exponential decay
    gain.gain.setValueAtTime(0, startTime);
    gain.gain.linearRampToValueAtTime(0.35, startTime + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
    
    // Lowpass filter to make it "warmer" and cut high spikes
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2000, startTime);
    filter.Q.setValueAtTime(4, startTime);
    
    osc.connect(filter);
    filter.connect(gain);
    playSoundNode(gain);
    
    osc.start(startTime);
    osc.stop(startTime + duration);
}

// -- Sound Effects Synthesis --

function playPop(startTime = audioCtx.currentTime) {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, startTime);
    osc.frequency.exponentialRampToValueAtTime(800, startTime + 0.06);
    
    gain.gain.setValueAtTime(0.3, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.06);
    
    osc.connect(gain);
    playSoundNode(gain);
    
    osc.start(startTime);
    osc.stop(startTime + 0.06);
}

function playBoing(startTime = audioCtx.currentTime) {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(150, startTime);
    
    // Build a quick frequency wobble to mimic a spring
    for (let i = 0; i <= 10; i++) {
        const t = startTime + (i * 0.03);
        const f = 150 + (i * 25) + (i % 2 === 0 ? 35 : -35);
        osc.frequency.linearRampToValueAtTime(f, t);
    }
    
    gain.gain.setValueAtTime(0.3, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.3);
    
    osc.connect(gain);
    playSoundNode(gain);
    
    osc.start(startTime);
    osc.stop(startTime + 0.3);
}

function playBaDumTss(startTime = audioCtx.currentTime) {
    // Tom 1 (Ba)
    playTomDrum(140, 0.09, startTime);
    // Tom 2 (Dum)
    playTomDrum(115, 0.09, startTime + 0.12);
    // Cymbal (Tss)
    playCymbal(startTime + 0.26);
}

function playTomDrum(pitch, duration, startTime) {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    
    osc.type = 'sine';
    osc.frequency.setValueAtTime(pitch, startTime);
    osc.frequency.exponentialRampToValueAtTime(30, startTime + duration);
    
    gain.gain.setValueAtTime(0.5, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
    
    osc.connect(gain);
    playSoundNode(gain);
    
    osc.start(startTime);
    osc.stop(startTime + duration);
}

function playCymbal(startTime) {
    const bufferSize = audioCtx.sampleRate * 0.45;
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
    }
    
    const noiseNode = audioCtx.createBufferSource();
    noiseNode.buffer = buffer;
    
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(1200, startTime);
    
    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.35, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.45);
    
    noiseNode.connect(filter);
    filter.connect(gain);
    playSoundNode(gain);
    
    noiseNode.start(startTime);
    noiseNode.stop(startTime + 0.45);
}

function playLaughter(startTime = audioCtx.currentTime) {
    // Sequence 6 high-pitched chuckles
    for (let i = 0; i < 6; i++) {
        const chirpTime = startTime + (i * 0.11);
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        const filter = audioCtx.createBiquadFilter();
        
        osc.type = 'sawtooth';
        
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(900, chirpTime);
        filter.Q.setValueAtTime(4, chirpTime);
        
        osc.frequency.setValueAtTime(500, chirpTime);
        osc.frequency.exponentialRampToValueAtTime(220, chirpTime + 0.08);
        
        gain.gain.setValueAtTime(0, chirpTime);
        gain.gain.linearRampToValueAtTime(0.25, chirpTime + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, chirpTime + 0.08);
        
        osc.connect(filter);
        filter.connect(gain);
        playSoundNode(gain);
        
        osc.start(chirpTime);
        osc.stop(chirpTime + 0.08);
    }
}

// Background Music synthesised loop
function startMusicLoop() {
    stopMusicLoop();
    const selection = document.getElementById('bg-music').value;
    if (selection === 'none') return;
    
    let notes = [];
    let speed = 0.4;
    
    if (selection === 'comedy_loop') {
        notes = [130.81, 164.81, 196.00, 164.81, 146.83, 185.00, 220.00, 185.00]; // C3, E3, G3, E3, D3, F#3, A3, F#3
        speed = 0.32;
    } else if (selection === 'lofi_loop') {
        notes = [261.63, 329.63, 392.00, 493.88, 349.23, 440.00, 523.25, 659.25]; // C4, E4, G4, B4, F4, A4, C5, E5
        speed = 0.55;
    }
    
    let noteIndex = 0;
    let nextNoteTime = audioCtx.currentTime;
    
    function schedule() {
        while (nextNoteTime < audioCtx.currentTime + 0.3) {
            const freq = notes[noteIndex % notes.length];
            playMusicNote(freq, speed, nextNoteTime);
            nextNoteTime += speed;
            noteIndex++;
        }
    }
    
    schedule();
    musicIntervalId = setInterval(schedule, 100);
}

function playMusicNote(freq, duration, startTime) {
    if (!audioCtx) return;
    
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, startTime);
    
    gain.gain.setValueAtTime(0, startTime);
    gain.gain.linearRampToValueAtTime(0.035, startTime + 0.05); // soft swell
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration - 0.02);
    
    osc.connect(gain);
    playSoundNode(gain);
    
    osc.start(startTime);
    osc.stop(startTime + duration);
}

function stopMusicLoop() {
    if (musicIntervalId) {
        clearInterval(musicIntervalId);
        musicIntervalId = null;
    }
}

// ------------------------------------------
// 3. Canvas Rendering Engine
// ------------------------------------------
const canvas = document.getElementById('preview-canvas');
const ctx = canvas.getContext('2d');

// Initialize background floaty circles
function initParticles() {
    state.particles = [];
    for (let i = 0; i < 20; i++) {
        state.particles.push({
            x: Math.random() * 1080,
            y: Math.random() * 1920,
            radius: Math.random() * 50 + 15,
            speed: Math.random() * 1.5 + 0.5,
            opacity: Math.random() * 0.08 + 0.02
        });
    }
}
initParticles();

// Render loop running at 60 FPS
function renderLoop() {
    updateStageTransitions();
    drawBackground();
    drawStageCharacters();
    drawSpeechBubble();
    drawSubtitles();
    
    requestAnimationFrame(renderLoop);
}

function updateStageTransitions() {
    // Smoothen left character X coordinate slide
    const left = state.stage.left;
    left.currentX += (left.targetX - left.currentX) * 0.15;
    
    if (left.transitionState === 'sliding-out' && Math.abs(left.currentX - left.targetX) < 10) {
        left.characterId = left.nextCharacterId;
        left.currentX = -350; // Place way left
        left.targetX = 270;   // slide back in to Left slot
        left.transitionState = 'sliding-in';
    } else if (left.transitionState === 'sliding-in' && Math.abs(left.currentX - left.targetX) < 5) {
        left.transitionState = 'idle';
    }

    // Smoothen right character X coordinate slide
    const right = state.stage.right;
    right.currentX += (right.targetX - right.currentX) * 0.15;
    
    if (right.transitionState === 'sliding-out' && Math.abs(right.currentX - right.targetX) < 10) {
        right.characterId = right.nextCharacterId;
        right.currentX = 1430; // Place way right
        right.targetX = 810;   // slide back in to Right slot
        right.transitionState = 'sliding-in';
    } else if (right.transitionState === 'sliding-in' && Math.abs(right.currentX - right.targetX) < 5) {
        right.transitionState = 'idle';
    }
}

function drawBackground() {
    const bgSelect = document.getElementById('video-bg').value;
    
    if (bgSelect === 'solid') {
        const keyColor = document.getElementById('chroma-color').value;
        ctx.fillStyle = keyColor;
        ctx.fillRect(0, 0, 1080, 1920);
        return;
    }
    
    if (bgSelect === 'neon') {
        // Vertical Indigo-Slate gradient
        let grad = ctx.createLinearGradient(0, 0, 0, 1920);
        grad.addColorStop(0, '#1e1b4b');
        grad.addColorStop(0.5, '#111827');
        grad.addColorStop(1, '#090d16');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 1080, 1920);
        
        // Draw floaty particles
        state.particles.forEach(p => {
            p.y -= p.speed;
            if (p.y + p.radius < 0) {
                p.y = 1920 + p.radius;
                p.x = Math.random() * 1080;
            }
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.radius, 0, 2 * Math.PI);
            ctx.fillStyle = `rgba(6, 182, 212, ${p.opacity})`;
            ctx.shadowBlur = 20;
            ctx.shadowColor = '#06b6d4';
            ctx.fill();
            ctx.shadowBlur = 0; // reset shadow
        });
        return;
    }
    
    if (bgSelect === 'street') {
        // Sunset Sky
        let skyGrad = ctx.createLinearGradient(0, 0, 0, 1350);
        skyGrad.addColorStop(0, '#701a75'); // Dark violet
        skyGrad.addColorStop(0.5, '#b45309'); // Warm orange
        skyGrad.addColorStop(1, '#fef08a'); // Yellow
        ctx.fillStyle = skyGrad;
        ctx.fillRect(0, 0, 1080, 1920);
        
        // Draw Sun
        ctx.beginPath();
        ctx.arc(900, 250, 100, 0, 2 * Math.PI);
        ctx.fillStyle = '#ffedd5';
        ctx.shadowBlur = 50;
        ctx.shadowColor = '#f97316';
        ctx.fill();
        ctx.shadowBlur = 0;
        
        // Silhouette Skyline (Houses/Buildings)
        ctx.fillStyle = '#1e1b4b';
        ctx.fillRect(50, 1000, 180, 350);
        ctx.fillRect(230, 950, 220, 400);
        ctx.fillRect(450, 1050, 150, 300);
        ctx.fillRect(600, 920, 200, 430);
        ctx.fillRect(800, 1020, 230, 330);
        
        // Road and Sidewalk
        ctx.fillStyle = '#475569'; // Sidewalk border
        ctx.fillRect(0, 1350, 1080, 40);
        ctx.fillStyle = '#64748b'; // Road
        ctx.fillRect(0, 1390, 1080, 530);
        
        // Sidewalk line detailing
        ctx.fillStyle = '#334155';
        for(let i=0; i<6; i++) {
            ctx.fillRect(i * 200, 1350, 10, 40);
        }
        
        // Vector trees
        drawTree(120, 1360);
        drawTree(960, 1360);
        return;
    }
    
    if (bgSelect === 'classroom') {
        // Walls
        ctx.fillStyle = '#f0fdf4';
        ctx.fillRect(0, 0, 1080, 1920);
        
        // Floor
        ctx.fillStyle = '#7c2d12';
        ctx.fillRect(0, 1350, 1080, 570);
        
        // Blackboard frame
        ctx.fillStyle = '#78350f';
        ctx.fillRect(80, 200, 920, 700);
        // Blackboard inside
        ctx.fillStyle = '#064e3b';
        ctx.fillRect(100, 220, 880, 660);
        
        // Classroom drawing details on blackboard
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.font = "italic 40px 'Fredoka'";
        ctx.fillText("Anedotas 101", 160, 300);
        ctx.font = "32px 'Fredoka'";
        ctx.fillText("2 + 2 = 5 ?", 160, 380);
        
        // Chalk stick
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(850, 850, 35, 12);
        
        // Teacher table
        ctx.fillStyle = '#a16207';
        ctx.fillRect(340, 1300, 400, 150);
        return;
    }
    
    if (bgSelect === 'livingroom') {
        // Wall
        ctx.fillStyle = '#fed7aa';
        ctx.fillRect(0, 0, 1080, 1920);
        
        // Wooden Floor
        ctx.fillStyle = '#854d0e';
        ctx.fillRect(0, 1350, 1080, 570);
        
        // Window
        ctx.fillStyle = '#b45309';
        ctx.fillRect(150, 250, 250, 350);
        ctx.fillStyle = '#bae6fd';
        ctx.fillRect(165, 265, 220, 320);
        // Window frame bars
        ctx.fillStyle = '#b45309';
        ctx.fillRect(270, 265, 10, 320);
        ctx.fillRect(165, 410, 220, 10);
        
        // Sofa shape outline behind characters
        ctx.fillStyle = '#991b1b';
        ctx.beginPath();
        ctx.roundRect(100, 1150, 880, 250, 40);
        ctx.fill();
        
        // Potted plant on right
        ctx.fillStyle = '#166534'; // pot
        ctx.beginPath();
        ctx.moveTo(900, 1350);
        ctx.lineTo(950, 1350);
        ctx.lineTo(940, 1430);
        ctx.lineTo(910, 1430);
        ctx.closePath();
        ctx.fill();
        
        // Leaves
        ctx.fillStyle = '#15803d';
        ctx.beginPath();
        ctx.ellipse(925, 1280, 30, 60, Math.PI/6, 0, 2*Math.PI);
        ctx.ellipse(900, 1300, 25, 50, -Math.PI/4, 0, 2*Math.PI);
        ctx.ellipse(950, 1300, 25, 50, Math.PI/4, 0, 2*Math.PI);
        ctx.fill();
    }
}

function drawTree(x, y) {
    ctx.fillStyle = '#78350f'; // trunk
    ctx.fillRect(x - 20, y - 200, 40, 200);
    
    ctx.fillStyle = '#15803d'; // foliage
    ctx.beginPath();
    ctx.arc(x, y - 250, 100, 0, 2 * Math.PI);
    ctx.arc(x - 60, y - 220, 75, 0, 2 * Math.PI);
    ctx.arc(x + 60, y - 220, 75, 0, 2 * Math.PI);
    ctx.fill();
}

function drawStageCharacters() {
    const leftChar = state.characters.find(c => c.id === state.stage.left.characterId);
    const rightChar = state.characters.find(c => c.id === state.stage.right.characterId);
    
    // Draw Left Character
    if (leftChar) {
        const isSpeaking = state.isPlaying && state.stage.activeSpeakerId === leftChar.id;
        const currentDialogue = state.dialogues[state.currentLineIndex];
        const emotion = (isSpeaking && currentDialogue) ? currentDialogue.emotion : 'neutral';
        
        drawCharacter(
            ctx, 
            state.stage.left.currentX, 
            1350, 
            leftChar, 
            isSpeaking, 
            emotion
        );
    }
    
    // Draw Right Character
    if (rightChar) {
        const isSpeaking = state.isPlaying && state.stage.activeSpeakerId === rightChar.id;
        const currentDialogue = state.dialogues[state.currentLineIndex];
        const emotion = (isSpeaking && currentDialogue) ? currentDialogue.emotion : 'neutral';
        
        drawCharacter(
            ctx, 
            state.stage.right.currentX, 
            1350, 
            rightChar, 
            isSpeaking, 
            emotion
        );
    }
}

// Global Avatar Render (Used for both Canvas loop and sidebar static previews)
function drawCharacter(cContext, x, y, char, isSpeaking, emotion) {
    cContext.save();
    
    // Bouncing Animation based on speech
    let bounce = 0;
    let speakMouthHeight = 0;
    
    if (isSpeaking) {
        bounce = Math.sin(Date.now() / 90) * 12; // fast bounce
        speakMouthHeight = Math.abs(Math.sin(Date.now() / 60)) * 24; // moving mouth
    } else {
        bounce = Math.sin(Date.now() / 800) * 3; // slow breathing breathe
    }
    
    const charY = y + bounce;
    
    // 1. Torso/Shirt
    cContext.fillStyle = char.shirtColor;
    cContext.beginPath();
    cContext.roundRect(x - 110, charY - 140, 220, 250, [50, 50, 0, 0]);
    cContext.fill();
    cContext.lineWidth = 6;
    cContext.strokeStyle = '#1e293b';
    cContext.stroke();
    
    // Shirt Details (Bow tie / tie)
    if (char.gender === 'male') {
        // Red tie
        cContext.fillStyle = '#ef4444';
        cContext.beginPath();
        cContext.moveTo(x - 15, charY - 140);
        cContext.lineTo(x + 15, charY - 140);
        cContext.lineTo(x + 25, charY - 120);
        cContext.lineTo(x, charY - 50);
        cContext.lineTo(x - 25, charY - 120);
        cContext.closePath();
        cContext.fill();
    } else {
        // Cute necklace
        cContext.strokeStyle = '#facc15';
        cContext.lineWidth = 4;
        cContext.beginPath();
        cContext.arc(x, charY - 140, 35, 0, Math.PI);
        cContext.stroke();
        cContext.fillStyle = '#3b82f6'; // pendant
        cContext.beginPath();
        cContext.arc(x, charY - 105, 10, 0, 2*Math.PI);
        cContext.fill();
    }
    
    // 2. Neck
    cContext.fillStyle = char.skinColor;
    cContext.fillRect(x - 25, charY - 190, 50, 60);
    cContext.strokeStyle = '#1e293b';
    cContext.lineWidth = 6;
    cContext.strokeRect(x - 25, charY - 190, 50, 60);
    
    // 3. Head
    cContext.fillStyle = char.skinColor;
    cContext.beginPath();
    cContext.arc(x, charY - 260, 85, 0, 2 * Math.PI);
    cContext.fill();
    cContext.stroke();
    
    // Cute blush cheeks
    cContext.fillStyle = 'rgba(244, 63, 94, 0.25)';
    cContext.beginPath();
    cContext.arc(x - 45, charY - 235, 15, 0, 2*Math.PI);
    cContext.arc(x + 45, charY - 235, 15, 0, 2*Math.PI);
    cContext.fill();
    
    // 4. Eyes (dependent on emotion and blink state)
    const isBlinking = (Math.floor(Date.now() / 2000) % 2 === 0) && (Math.floor(Date.now() / 200) % 10 === 0);
    cContext.fillStyle = '#000000';
    cContext.strokeStyle = '#000000';
    cContext.lineWidth = 6;
    
    if (isBlinking && emotion !== 'surprised') {
        // Closed eyes (blinking)
        cContext.beginPath();
        cContext.moveTo(x - 45, charY - 260);
        cContext.lineTo(x - 25, charY - 260);
        cContext.moveTo(x + 25, charY - 260);
        cContext.lineTo(x + 45, charY - 260);
        cContext.stroke();
    } else {
        if (emotion === 'happy') {
            // Curvy happy eyes (arcs ^ ^)
            cContext.beginPath();
            cContext.arc(x - 35, charY - 255, 12, Math.PI, 2 * Math.PI);
            cContext.moveTo(x + 47, charY - 255);
            cContext.arc(x + 35, charY - 255, 12, Math.PI, 2 * Math.PI);
            cContext.stroke();
        } else if (emotion === 'sad') {
            // Drooping slanted lines
            cContext.beginPath();
            cContext.moveTo(x - 45, charY - 265);
            cContext.lineTo(x - 25, charY - 255);
            cContext.moveTo(x + 45, charY - 265);
            cContext.lineTo(x + 25, charY - 255);
            cContext.stroke();
        } else if (emotion === 'angry') {
            // Angled eyebrows and focus pupils
            cContext.beginPath();
            cContext.moveTo(x - 50, charY - 280);
            cContext.lineTo(x - 20, charY - 265);
            cContext.moveTo(x + 50, charY - 280);
            cContext.lineTo(x + 20, charY - 265);
            cContext.stroke();
            
            // Pupils
            cContext.beginPath();
            cContext.arc(x - 35, charY - 255, 7, 0, 2*Math.PI);
            cContext.arc(x + 35, charY - 255, 7, 0, 2*Math.PI);
            cContext.fill();
        } else if (emotion === 'surprised') {
            // Big open round eyes (comic style)
            cContext.fillStyle = '#ffffff';
            cContext.beginPath();
            cContext.arc(x - 35, charY - 260, 18, 0, 2 * Math.PI);
            cContext.arc(x + 35, charY - 260, 18, 0, 2 * Math.PI);
            cContext.fill();
            cContext.stroke();
            
            cContext.fillStyle = '#000000';
            cContext.beginPath();
            cContext.arc(x - 35, charY - 260, 7, 0, 2 * Math.PI);
            cContext.arc(x + 35, charY - 260, 7, 0, 2 * Math.PI);
            cContext.fill();
        } else {
            // Normal Cute Eyes: big black circles with small white reflection shine
            cContext.beginPath();
            cContext.arc(x - 35, charY - 260, 14, 0, 2 * Math.PI);
            cContext.arc(x + 35, charY - 260, 14, 0, 2 * Math.PI);
            cContext.fill();
            
            cContext.fillStyle = '#ffffff';
            cContext.beginPath();
            cContext.arc(x - 39, charY - 264, 4, 0, 2 * Math.PI);
            cContext.arc(x + 31, charY - 264, 4, 0, 2 * Math.PI);
            cContext.fill();
        }
    }
    
    // Glasses (accessory detail)
    if (char.eyeStyle === 'funny') {
        cContext.strokeStyle = '#000000';
        cContext.lineWidth = 6;
        cContext.beginPath();
        // Left frame
        cContext.arc(x - 35, charY - 260, 22, 0, 2*Math.PI);
        // Right frame
        cContext.arc(x + 35, charY - 260, 22, 0, 2*Math.PI);
        // Middle bridge
        cContext.moveTo(x - 13, charY - 260);
        cContext.lineTo(x + 13, charY - 260);
        // Sides
        cContext.moveTo(x - 57, charY - 260);
        cContext.lineTo(x - 80, charY - 263);
        cContext.moveTo(x + 57, charY - 260);
        cContext.lineTo(x + 80, charY - 263);
        cContext.stroke();
    }
    
    // 5. Mouth (dynamic speak size or smile/frown)
    cContext.fillStyle = '#3a090b';
    cContext.strokeStyle = '#1e293b';
    cContext.lineWidth = 5;
    
    if (isSpeaking && speakMouthHeight > 3) {
        cContext.beginPath();
        cContext.ellipse(x, charY - 215, 12, speakMouthHeight / 2, 0, 0, 2 * Math.PI);
        cContext.fill();
        cContext.stroke();
    } else {
        cContext.beginPath();
        if (emotion === 'happy') {
            // Large open smile
            cContext.arc(x, charY - 220, 18, 0, Math.PI);
            cContext.fill();
            cContext.stroke();
        } else if (emotion === 'sad' || emotion === 'angry') {
            // Sad curve
            cContext.arc(x, charY - 202, 12, Math.PI, 2 * Math.PI);
            cContext.stroke();
        } else {
            // Normal simple smile
            cContext.arc(x, charY - 218, 14, 0.1 * Math.PI, 0.9 * Math.PI);
            cContext.stroke();
        }
    }
    
    // 6. Hair
    cContext.fillStyle = char.hairColor;
    cContext.strokeStyle = '#1e293b';
    cContext.lineWidth = 6;
    
    const style = char.hairStyle;
    
    if (style === 'short') {
        cContext.beginPath();
        // Arc over the top of the head
        cContext.arc(x, charY - 270, 92, Math.PI - 0.2, 2 * Math.PI + 0.2);
        // Sideburns and spikes
        cContext.lineTo(x + 90, charY - 230);
        cContext.lineTo(x + 70, charY - 250);
        cContext.lineTo(x + 40, charY - 275);
        cContext.lineTo(x, charY - 270);
        cContext.lineTo(x - 40, charY - 275);
        cContext.lineTo(x - 70, charY - 250);
        cContext.lineTo(x - 90, charY - 230);
        cContext.closePath();
        cContext.fill();
        cContext.stroke();
    } else if (style === 'long') {
        // Long hair flowing down the sides
        cContext.beginPath();
        cContext.arc(x, charY - 268, 92, Math.PI - 0.1, 2 * Math.PI + 0.1);
        // Right side flows down
        cContext.lineTo(x + 92, charY - 140);
        cContext.arc(x + 75, charY - 140, 17, 0, Math.PI);
        cContext.lineTo(x + 58, charY - 220);
        // Left side flows down
        cContext.lineTo(x - 58, charY - 220);
        cContext.lineTo(x - 58, charY - 140);
        cContext.arc(x - 75, charY - 140, 17, 0, Math.PI);
        cContext.lineTo(x - 92, charY - 220);
        cContext.closePath();
        cContext.fill();
        cContext.stroke();
    } else if (style === 'curly') {
        // Puff of small overlapping circles
        cContext.beginPath();
        const curlRadii = 34;
        const offsetPositions = [
            [-70, -70], [-40, -90], [0, -100], [40, -90], [70, -70],
            [-80, -30], [80, -30], [-50, -40], [50, -40], [0, -50]
        ];
        offsetPositions.forEach(offset => {
            cContext.arc(x + offset[0], charY - 260 + offset[1], curlRadii, 0, 2*Math.PI);
        });
        cContext.fill();
        // Stroke outer outline roughly by doing a general arc
        cContext.beginPath();
        cContext.arc(x, charY - 280, 110, Math.PI - 0.2, 2*Math.PI + 0.2);
        cContext.stroke();
    } else if (style === 'spiky') {
        cContext.beginPath();
        cContext.arc(x, charY - 270, 92, Math.PI, 2 * Math.PI);
        // Draw dramatic spikes
        for (let i = 0; i < 7; i++) {
            const angle = Math.PI + (i * Math.PI / 6);
            const spikeX = x + Math.cos(angle) * 115;
            const spikeY = charY - 270 + Math.sin(angle) * 115;
            cContext.lineTo(spikeX, spikeY);
            
            const innerAngle = Math.PI + ((i + 0.5) * Math.PI / 6);
            const innerX = x + Math.cos(innerAngle) * 88;
            const innerY = charY - 270 + Math.sin(innerAngle) * 88;
            cContext.lineTo(innerX, innerY);
        }
        cContext.closePath();
        cContext.fill();
        cContext.stroke();
    }
    
    cContext.restore();
}

function drawSpeechBubble() {
    if (!state.isPlaying || state.currentLineIndex < 0 || state.currentLineIndex >= state.dialogues.length) return;
    
    const dialogue = state.dialogues[state.currentLineIndex];
    const speaker = state.characters.find(c => c.id === dialogue.speakerId);
    if (!speaker) return;
    
    // Find speaker's stage side
    let anchorX = 540;
    let arrowDir = 'left';
    
    if (state.stage.left.characterId === speaker.id) {
        anchorX = state.stage.left.currentX;
        arrowDir = 'left';
    } else if (state.stage.right.characterId === speaker.id) {
        anchorX = state.stage.right.currentX;
        arrowDir = 'right';
    } else {
        // If not active on stage, don't draw speech bubble (will draw subtitles instead)
        return;
    }
    
    const bubbleY = 700; // Above characters heads
    const bubbleWidth = 720;
    const bubbleHeight = 220;
    const bubbleX = 540 - (bubbleWidth / 2);
    
    // Comic bubble shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
    ctx.beginPath();
    ctx.roundRect(bubbleX + 8, bubbleY + 8, bubbleWidth, bubbleHeight, 30);
    ctx.fill();
    
    // Bubble Fill
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.roundRect(bubbleX, bubbleY, bubbleWidth, bubbleHeight, 30);
    ctx.fill();
    ctx.stroke();
    
    // Arrow pointing to character head
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    if (arrowDir === 'left') {
        // arrow left side pointing down-left
        ctx.moveTo(anchorX, bubbleY + bubbleHeight + 20);
        ctx.lineTo(anchorX + 40, bubbleY + bubbleHeight - 5);
        ctx.lineTo(anchorX + 90, bubbleY + bubbleHeight - 5);
    } else {
        // arrow right side pointing down-right
        ctx.moveTo(anchorX, bubbleY + bubbleHeight + 20);
        ctx.lineTo(anchorX - 40, bubbleY + bubbleHeight - 5);
        ctx.lineTo(anchorX - 90, bubbleY + bubbleHeight - 5);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    
    // Re-draw connection lines (to cover outline where arrow meets bubble)
    ctx.beginPath();
    if (arrowDir === 'left') {
        ctx.moveTo(anchorX + 42, bubbleY + bubbleHeight - 3);
        ctx.lineTo(anchorX + 88, bubbleY + bubbleHeight - 3);
    } else {
        ctx.moveTo(anchorX - 42, bubbleY + bubbleHeight - 3);
        ctx.lineTo(anchorX - 88, bubbleY + bubbleHeight - 3);
    }
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 10;
    ctx.stroke();
    
    // Text inside bubble
    ctx.fillStyle = '#1e293b';
    ctx.font = "bold 38px 'Fredoka'";
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    
    wrapText(ctx, dialogue.text, 540, bubbleY + (bubbleHeight / 2), bubbleWidth - 80, 50);
}

function drawSubtitles() {
    if (!state.isPlaying || state.currentLineIndex < 0 || state.currentLineIndex >= state.dialogues.length) return;
    
    const dialogue = state.dialogues[state.currentLineIndex];
    
    // TikTok subtitle overlay styled large and clear
    ctx.save();
    ctx.font = "bold 60px 'Fredoka'";
    ctx.textAlign = 'center';
    
    const subtitleY = 1600;
    const subtitleX = 540;
    const maxSubWidth = 920;
    
    // Stroke (thick black border)
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 14;
    ctx.lineJoin = 'round';
    
    // Fill color (high-visibility yellow)
    ctx.fillStyle = '#facc15';
    
    // Draw wrapped subtitles
    wrapTextSubtitles(ctx, dialogue.text, subtitleX, subtitleY, maxSubWidth, 75);
    
    ctx.restore();
}

function wrapText(context, text, x, y, maxWidth, lineHeight) {
    const words = text.split(' ');
    let line = '';
    let lines = [];
    
    for (let n = 0; n < words.length; n++) {
        let testLine = line + words[n] + ' ';
        let metrics = context.measureText(testLine);
        let testWidth = metrics.width;
        if (testWidth > maxWidth && n > 0) {
            lines.push(line);
            line = words[n] + ' ';
        } else {
            line = testLine;
        }
    }
    lines.push(line);
    
    // Draw centered lines vertically
    const startY = y - ((lines.length - 1) * lineHeight / 2);
    for (let i = 0; i < lines.length; i++) {
        context.fillText(lines[i].trim(), x, startY + (i * lineHeight));
    }
}

function wrapTextSubtitles(context, text, x, y, maxWidth, lineHeight) {
    const words = text.split(' ');
    let line = '';
    let lines = [];
    
    for (let n = 0; n < words.length; n++) {
        let testLine = line + words[n] + ' ';
        let metrics = context.measureText(testLine);
        let testWidth = metrics.width;
        if (testWidth > maxWidth && n > 0) {
            lines.push(line);
            line = words[n] + ' ';
        } else {
            line = testLine;
        }
    }
    lines.push(line);
    
    for (let i = 0; i < lines.length; i++) {
        const textStr = lines[i].trim();
        context.strokeText(textStr, x, y + (i * lineHeight));
        context.fillText(textStr, x, y + (i * lineHeight));
    }
}

// ------------------------------------------
// 4. Timeline Playback Controller
// ------------------------------------------
function startPlayback() {
    initAudio();
    if (state.isPlaying) return;
    
    state.isPlaying = true;
    state.currentLineIndex = 0;
    
    // Toggle UI buttons
    document.getElementById('btn-play').disabled = true;
    document.getElementById('btn-stop').disabled = false;
    document.getElementById('canvas-overlay').style.display = 'none';
    
    startMusicLoop();
    playTimelineStep();
}

function stopPlayback() {
    state.isPlaying = false;
    state.currentLineIndex = -1;
    
    // Reset stage speakers to default positions
    state.stage.activeSpeakerId = null;
    
    if (state.lineTimer) {
        clearTimeout(state.lineTimer);
        state.lineTimer = null;
    }
    state.speechTimers.forEach(t => clearTimeout(t));
    state.speechTimers = [];
    
    stopMusicLoop();
    
    // Restore UI buttons
    document.getElementById('btn-play').disabled = false;
    document.getElementById('btn-stop').disabled = true;
    document.getElementById('canvas-overlay').style.display = 'flex';
    
    // Un-highlight dialogue rows
    document.querySelectorAll('.dialogue-card').forEach(card => {
        card.classList.remove('active-playing');
    });
}

function playTimelineStep() {
    if (!state.isPlaying || state.currentLineIndex >= state.dialogues.length) {
        stopPlayback();
        if (state.isExporting) {
            finishVideoExport();
        }
        return;
    }
    
    const dialogue = state.dialogues[state.currentLineIndex];
    const speaker = state.characters.find(c => c.id === dialogue.speakerId);
    
    // Update Active speaking Card UI in sidebar
    document.querySelectorAll('.dialogue-card').forEach((card, idx) => {
        if (idx === state.currentLineIndex) {
            card.classList.add('active-playing');
            card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        } else {
            card.classList.remove('active-playing');
        }
    });
    
    if (!speaker) {
        // Skip step if speaker missing
        state.currentLineIndex++;
        playTimelineStep();
        return;
    }
    
    // Calculate speaker transitions on screen
    let isSpeakerOnStage = (state.stage.left.characterId === speaker.id || state.stage.right.characterId === speaker.id);
    let transitionDelay = 0;
    
    if (!isSpeakerOnStage) {
        // Replace inactive listener
        const activePartnerId = state.stage.activeSpeakerId;
        
        if (state.stage.left.characterId === activePartnerId) {
            // Replace RIGHT character
            state.stage.right.targetX = 1480; // slide out right
            state.stage.right.transitionState = 'sliding-out';
            state.stage.right.nextCharacterId = speaker.id;
        } else {
            // Replace LEFT character
            state.stage.left.targetX = -400; // slide out left
            state.stage.left.transitionState = 'sliding-out';
            state.stage.left.nextCharacterId = speaker.id;
        }
        transitionDelay = 650; // Give slide time to look neat before speaking
    }
    
    // Wait for transition if needed before playing audio
    setTimeout(() => {
        if (!state.isPlaying) return;
        
        state.stage.activeSpeakerId = speaker.id;
        
        // Speak characters beeps
        speakCartoonLine(dialogue.text, speaker);
        
        // Schedule custom Sound Effects
        const textDurationMs = dialogue.text.length * speaker.voiceSpeed;
        const sfx = dialogue.soundEffect;
        
        if (sfx && sfx !== 'none') {
            if (sfx === 'pop') {
                playPop(audioCtx.currentTime + 0.1);
            } else if (sfx === 'boing') {
                playBoing(audioCtx.currentTime + 0.1);
            } else if (sfx === 'badumtss') {
                // Play at the end of sentence
                playBaDumTss(audioCtx.currentTime + (textDurationMs / 1000));
            } else if (sfx === 'laughter') {
                // Play laughter track slightly after sentence finish
                playLaughter(audioCtx.currentTime + (textDurationMs / 1000) + 0.25);
            }
        }
        
        // Calculate reading gap (1.2s minimum, scale up based on length)
        const lineDurationMs = textDurationMs + Math.max(1200, dialogue.text.length * 20);
        
        // Progress export bar if recording
        if (state.isExporting) {
            const pct = Math.round(((state.currentLineIndex + 1) / state.dialogues.length) * 100);
            document.getElementById('export-progress').style.width = `${pct}%`;
            document.getElementById('export-percent').innerText = `${pct}%`;
        }
        
        // Set timer to jump to next dialogue
        state.lineTimer = setTimeout(() => {
            state.currentLineIndex++;
            playTimelineStep();
        }, lineDurationMs);
        
    }, transitionDelay);
}

// ------------------------------------------
// 5. Video Exporter (Canvas + Audio Capture)
// ------------------------------------------
function startVideoExport() {
    initAudio();
    if (state.isExporting || state.isPlaying) return;
    
    // Mute master output to speaker so it exports silently to user, but records normally!
    masterGain.gain.setValueAtTime(0, audioCtx.currentTime);
    
    state.isExporting = true;
    state.recordedChunks = [];
    
    // Show overlay
    document.getElementById('export-overlay').style.display = 'flex';
    document.getElementById('export-progress').style.width = '0%';
    document.getElementById('export-percent').innerText = '0%';
    
    // Capture Canvas frame stream
    const canvasStream = canvas.captureStream(30); // 30 FPS
    
    // Join visual and synthesised audio tracks
    const combinedTracks = [
        ...canvasStream.getVideoTracks(),
        ...recordDestination.stream.getAudioTracks()
    ];
    
    const stream = new MediaStream(combinedTracks);
    
    // Setup Media Recorder with codec fallback logic
    let options = { mimeType: 'video/webm;codecs=vp9,opus' };
    if (!MediaRecorder.isTypeSupported(options.mimeType)) {
        options = { mimeType: 'video/webm;codecs=vp8,opus' };
        if (!MediaRecorder.isTypeSupported(options.mimeType)) {
            options = { mimeType: 'video/webm' };
            if (!MediaRecorder.isTypeSupported(options.mimeType)) {
                options = { mimeType: 'video/mp4' }; // Safari fallback
            }
        }
    }
    
    try {
        state.mediaRecorder = new MediaRecorder(stream, options);
    } catch(e) {
        console.error("Failed to create MediaRecorder: ", e);
        alert("Erro ao iniciar gravador do navegador. Certifica-te que o teu browser suporta gravação de canvas.");
        state.isExporting = false;
        document.getElementById('export-overlay').style.display = 'none';
        return;
    }
    
    state.mediaRecorder.ondataavailable = function(e) {
        if (e.data && e.data.size > 0) {
            state.recordedChunks.push(e.data);
        }
    };
    
    state.mediaRecorder.onstop = function() {
        // Compile recorded segments into single video download link
        const blob = new Blob(state.recordedChunks, { type: state.mediaRecorder.mimeType });
        const url = URL.createObjectURL(blob);
        
        const a = document.createElement('a');
        a.style.display = 'none';
        a.href = url;
        a.download = `anedota_tiktok_${Date.now()}.webm`;
        document.body.appendChild(a);
        a.click();
        
        setTimeout(() => {
            document.body.removeChild(a);
            window.URL.revokeObjectURL(url);
        }, 100);
        
        // Restore speaker volume level
        const vol = parseFloat(document.getElementById('audio-volume').value) / 100;
        masterGain.gain.setValueAtTime(vol, audioCtx.currentTime);
        
        state.isExporting = false;
        document.getElementById('export-overlay').style.display = 'none';
    };
    
    // Start recording segments
    state.mediaRecorder.start();
    
    // Start joke playback timeline
    state.isPlaying = true;
    state.currentLineIndex = 0;
    
    startMusicLoop();
    playTimelineStep();
}

function finishVideoExport() {
    if (state.mediaRecorder && state.mediaRecorder.state !== 'inactive') {
        state.mediaRecorder.stop();
    }
}

// ------------------------------------------
// 6. UI Renderers & Setup List
// ------------------------------------------
function renderCharactersList() {
    const list = document.getElementById('characters-list');
    list.innerHTML = '';
    
    document.getElementById('char-count').innerText = state.characters.length;
    
    // Update select options in dialog cards dynamically later
    state.characters.forEach((char, index) => {
        const card = document.createElement('div');
        card.className = 'character-card';
        card.innerHTML = `
            <div class="char-setup-row">
                <div class="char-avatar-preview-box">
                    <canvas id="avatar-canvas-${char.id}" class="char-avatar-canvas" width="120" height="120"></canvas>
                </div>
                
                <div class="char-fields-grid">
                    <div class="char-field-full">
                        <input type="text" value="${char.name}" placeholder="Nome" class="form-control char-name-input" data-id="${char.id}">
                    </div>
                    
                    <div>
                        <select class="form-control char-gender-select" data-id="${char.id}">
                            <option value="male" ${char.gender === 'male' ? 'selected' : ''}>Estilo A (Masc)</option>
                            <option value="female" ${char.gender === 'female' ? 'selected' : ''}>Estilo B (Fem)</option>
                        </select>
                    </div>
                    
                    <div>
                        <select class="form-control char-hair-select" data-id="${char.id}">
                            <option value="short" ${char.hairStyle === 'short' ? 'selected' : ''}>Cabelo Curto</option>
                            <option value="long" ${char.hairStyle === 'long' ? 'selected' : ''}>Cabelo Comprido</option>
                            <option value="curly" ${char.hairStyle === 'curly' ? 'selected' : ''}>Cabelo Encaracolado</option>
                            <option value="spiky" ${char.hairStyle === 'spiky' ? 'selected' : ''}>Cabelo Espetado</option>
                            <option value="none" ${char.hairStyle === 'none' ? 'selected' : ''}>Sem Cabelo</option>
                        </select>
                    </div>
                    
                    <div class="char-field-full color-pickers-row">
                        <div class="color-picker-wrapper">
                            <label>Pele</label>
                            <input type="color" value="${char.skinColor}" class="form-control color-picker char-skin-color" data-id="${char.id}">
                        </div>
                        <div class="color-picker-wrapper">
                            <label>Cabelo</label>
                            <input type="color" value="${char.hairColor}" class="form-control color-picker char-hair-color" data-id="${char.id}">
                        </div>
                        <div class="color-picker-wrapper">
                            <label>Roupa</label>
                            <input type="color" value="${char.shirtColor}" class="form-control color-picker char-shirt-color" data-id="${char.id}">
                        </div>
                    </div>
                    
                    <div class="char-field-full">
                        <label style="font-size:0.75rem; color:var(--text-muted);">Tom de Voz (Hz)</label>
                        <div class="slider-container">
                            <input type="range" min="80" max="400" value="${char.voicePitch}" class="form-slider char-pitch-slider" data-id="${char.id}">
                            <span style="font-size:0.8rem; font-weight:600; width:45px;">${char.voicePitch}Hz</span>
                        </div>
                    </div>

                    <div class="char-field-full">
                        <label style="font-size:0.75rem; color:var(--text-muted);">Velocidade Voz</label>
                        <div class="slider-container">
                            <input type="range" min="40" max="150" value="${char.voiceSpeed}" class="form-slider char-speed-slider" data-id="${char.id}">
                            <span style="font-size:0.8rem; font-weight:600; width:45px;">${char.voiceSpeed}ms</span>
                        </div>
                    </div>
                </div>
            </div>
            
            ${state.characters.length > 2 ? `
                <div style="display:flex; justify-content:flex-end; margin-top:0.75rem;">
                    <button class="btn btn-danger btn-sm delete-char-btn" data-id="${char.id}">Eliminar</button>
                </div>
            ` : ''}
        `;
        list.appendChild(card);
        
        // Draw static avatar preview close up
        drawAvatarPreview(char);
    }
    );
    
    // Bind change listeners to character fields
    document.querySelectorAll('.char-name-input').forEach(el => {
        el.addEventListener('input', e => {
            const char = state.characters.find(c => c.id === e.target.dataset.id);
            char.name = e.target.value;
            // Update any dialogue dropdown displays
            updateDialogueSpeakerDropdowns();
        });
    });
    
    document.querySelectorAll('.char-gender-select').forEach(el => {
        el.addEventListener('change', e => {
            const char = state.characters.find(c => c.id === e.target.dataset.id);
            char.gender = e.target.value;
            if (char.gender === 'female') {
                char.eyeStyle = 'normal';
            } else {
                char.eyeStyle = Math.random() > 0.5 ? 'cute' : 'funny';
            }
            drawAvatarPreview(char);
        });
    });
    
    document.querySelectorAll('.char-hair-select').forEach(el => {
        el.addEventListener('change', e => {
            const char = state.characters.find(c => c.id === e.target.dataset.id);
            char.hairStyle = e.target.value;
            drawAvatarPreview(char);
        });
    });
    
    document.querySelectorAll('.char-skin-color').forEach(el => {
        el.addEventListener('input', e => {
            const char = state.characters.find(c => c.id === e.target.dataset.id);
            char.skinColor = e.target.value;
            drawAvatarPreview(char);
        });
    });
    
    document.querySelectorAll('.char-hair-color').forEach(el => {
        el.addEventListener('input', e => {
            const char = state.characters.find(c => c.id === e.target.dataset.id);
            char.hairColor = e.target.value;
            drawAvatarPreview(char);
        });
    });

    document.querySelectorAll('.char-shirt-color').forEach(el => {
        el.addEventListener('input', e => {
            const char = state.characters.find(c => c.id === e.target.dataset.id);
            char.shirtColor = e.target.value;
            drawAvatarPreview(char);
        });
    });
    
    document.querySelectorAll('.char-pitch-slider').forEach(el => {
        el.addEventListener('input', e => {
            const char = state.characters.find(c => c.id === e.target.dataset.id);
            char.voicePitch = parseInt(e.target.value);
            e.target.nextElementSibling.innerText = `${char.voicePitch}Hz`;
            
            // Preview a test squeak of the voice when editing
            initAudio();
            scheduleBeep(char.voicePitch, 0.1, audioCtx.currentTime);
        });
    });

    document.querySelectorAll('.char-speed-slider').forEach(el => {
        el.addEventListener('input', e => {
            const char = state.characters.find(c => c.id === e.target.dataset.id);
            char.voiceSpeed = parseInt(e.target.value);
            e.target.nextElementSibling.innerText = `${char.voiceSpeed}ms`;
        });
    });
    
    document.querySelectorAll('.delete-char-btn').forEach(btn => {
        btn.addEventListener('click', e => {
            const id = e.target.dataset.id;
            state.characters = state.characters.filter(c => c.id !== id);
            // Fallback speaker if dialogue relied on deleted speaker
            const fallbackId = state.characters[0].id;
            state.dialogues.forEach(d => {
                if (d.speakerId === id) d.speakerId = fallbackId;
            });
            // Re-stage check
            if (state.stage.left.characterId === id) state.stage.left.characterId = state.characters[0].id;
            if (state.stage.right.characterId === id) state.stage.right.characterId = state.characters[1] ? state.characters[1].id : state.characters[0].id;
            
            renderCharactersList();
            renderDialogueList();
        });
    });
}

function drawAvatarPreview(char) {
    const avCanvas = document.getElementById(`avatar-canvas-${char.id}`);
    if (!avCanvas) return;
    const avCtx = avCanvas.getContext('2d');
    avCtx.clearRect(0, 0, avCanvas.width, avCanvas.height);
    
    // Draw character close up scaled down inside side card (120x120 canvas)
    // Map avatar chest center to X=60, Y=140
    drawCharacter(avCtx, 60, 140, char, false, 'neutral');
}

function renderDialogueList() {
    const list = document.getElementById('dialogue-list');
    list.innerHTML = '';
    
    state.dialogues.forEach((dia, index) => {
        const card = document.createElement('div');
        card.className = 'dialogue-card';
        card.dataset.index = index;
        card.innerHTML = `
            <div class="dialogue-header">
                <div class="dialogue-meta">
                    <span class="dialogue-number">${index + 1}</span>
                    <select class="form-control char-select" style="width: 150px; display:inline-block;" data-id="${dia.id}">
                        ${state.characters.map(c => `
                            <option value="${c.id}" ${c.id === dia.speakerId ? 'selected' : ''}>${c.name}</option>
                        `).join('')}
                    </select>
                </div>
                <div style="display:flex; gap:0.5rem; align-items:center;">
                    <!-- Move up/down buttons -->
                    <button class="btn btn-secondary btn-sm btn-move-up" data-index="${index}" ${index === 0 ? 'disabled' : ''}>▲</button>
                    <button class="btn btn-secondary btn-sm btn-move-down" data-index="${index}" ${index === state.dialogues.length - 1 ? 'disabled' : ''}>▼</button>
                    <button class="btn-close delete-line-btn" data-id="${dia.id}">✕</button>
                </div>
            </div>
            
            <div class="dialogue-text-container">
                <textarea class="form-control dialogue-textarea" placeholder="O que diz a personagem..." data-id="${dia.id}">${dia.text}</textarea>
            </div>
            
            <div class="dialogue-body">
                <div>
                    <label style="font-size:0.75rem; color:var(--text-muted); display:block; margin-bottom:0.25rem;">Expressão</label>
                    <select class="form-control emotion-select" data-id="${dia.id}">
                        <option value="neutral" ${dia.emotion === 'neutral' ? 'selected' : ''}>Normal</option>
                        <option value="happy" ${dia.emotion === 'happy' ? 'selected' : ''}>Contente</option>
                        <option value="sad" ${dia.emotion === 'sad' ? 'selected' : ''}>Triste</option>
                        <option value="angry" ${dia.emotion === 'angry' ? 'selected' : ''}>Zangado</option>
                        <option value="surprised" ${dia.emotion === 'surprised' ? 'selected' : ''}>Surpreso</option>
                    </select>
                </div>
                
                <div style="grid-column: span 2">
                    <label style="font-size:0.75rem; color:var(--text-muted); display:block; margin-bottom:0.25rem;">Efeito Sonoro (SFX)</label>
                    <select class="form-control sfx-select" data-id="${dia.id}">
                        <option value="none" ${dia.soundEffect === 'none' ? 'selected' : ''}>Sem Efeito</option>
                        <option value="pop" ${dia.soundEffect === 'pop' ? 'selected' : ''}>Pop (Cartoon)</option>
                        <option value="boing" ${dia.soundEffect === 'boing' ? 'selected' : ''}>Boing (Mola)</option>
                        <option value="badumtss" ${dia.soundEffect === 'badumtss' ? 'selected' : ''}>Ba-dum-tss (Punchline)</option>
                        <option value="laughter" ${dia.soundEffect === 'laughter' ? 'selected' : ''}>Risos (Laughter Track)</option>
                    </select>
                </div>
            </div>
        `;
        list.appendChild(card);
    });
    
    // Bind listeners
    document.querySelectorAll('.char-select').forEach(el => {
        el.addEventListener('change', e => {
            const dia = state.dialogues.find(d => d.id === e.target.dataset.id);
            dia.speakerId = e.target.value;
        });
    });
    
    document.querySelectorAll('.dialogue-textarea').forEach(el => {
        el.addEventListener('input', e => {
            const dia = state.dialogues.find(d => d.id === e.target.dataset.id);
            dia.text = e.target.value;
        });
    });
    
    document.querySelectorAll('.emotion-select').forEach(el => {
        el.addEventListener('change', e => {
            const dia = state.dialogues.find(d => d.id === e.target.dataset.id);
            dia.emotion = e.target.value;
        });
    });
    
    document.querySelectorAll('.sfx-select').forEach(el => {
        el.addEventListener('change', e => {
            const dia = state.dialogues.find(d => d.id === e.target.dataset.id);
            dia.soundEffect = e.target.value;
            
            // Preview sound effect on click/select
            initAudio();
            if (e.target.value === 'pop') playPop();
            if (e.target.value === 'boing') playBoing();
            if (e.target.value === 'badumtss') playBaDumTss();
            if (e.target.value === 'laughter') playLaughter();
        });
    });
    
    document.querySelectorAll('.delete-line-btn').forEach(btn => {
        btn.addEventListener('click', e => {
            const id = e.target.dataset.id;
            state.dialogues = state.dialogues.filter(d => d.id !== id);
            renderDialogueList();
        });
    });
    
    document.querySelectorAll('.btn-move-up').forEach(btn => {
        btn.addEventListener('click', e => {
            const idx = parseInt(e.target.dataset.index);
            if (idx > 0) {
                // Swap array items
                const temp = state.dialogues[idx];
                state.dialogues[idx] = state.dialogues[idx - 1];
                state.dialogues[idx - 1] = temp;
                renderDialogueList();
            }
        });
    });

    document.querySelectorAll('.btn-move-down').forEach(btn => {
        btn.addEventListener('click', e => {
            const idx = parseInt(e.target.dataset.index);
            if (idx < state.dialogues.length - 1) {
                // Swap array items
                const temp = state.dialogues[idx];
                state.dialogues[idx] = state.dialogues[idx + 1];
                state.dialogues[idx + 1] = temp;
                renderDialogueList();
            }
        });
    });
}

function updateDialogueSpeakerDropdowns() {
    document.querySelectorAll('.char-select').forEach(sel => {
        const diaId = sel.dataset.id;
        const dia = state.dialogues.find(d => d.id === diaId);
        sel.innerHTML = state.characters.map(c => `
            <option value="${c.id}" ${c.id === dia.speakerId ? 'selected' : ''}>${c.name}</option>
        `).join('');
    });
}

// ------------------------------------------
// 7. Event Handlers & Bindings
// ------------------------------------------
document.getElementById('add-character-btn').addEventListener('click', () => {
    if (state.characters.length >= 6) {
        alert("Lamento! O limite é de 6 personagens por anedota.");
        return;
    }
    
    // Generate new unique character params
    const id = `char_${Date.now()}`;
    const name = `Boneco ${state.characters.length + 1}`;
    const hair = ['short', 'long', 'curly', 'spiky', 'none'][Math.floor(Math.random()*5)];
    const skin = SKIN_PALETTE[Math.floor(Math.random()*SKIN_PALETTE.length)];
    const hairCol = HAIR_PALETTE[Math.floor(Math.random()*HAIR_PALETTE.length)];
    const shirt = SHIRT_PALETTE[Math.floor(Math.random()*SHIRT_PALETTE.length)];
    const pitch = Math.floor(Math.random()*250) + 120; // 120Hz to 370Hz
    const speed = Math.floor(Math.random()*40) + 50;   // 50ms to 90ms
    
    state.characters.push({
        id, name, skinColor: skin, hairStyle: hair, hairColor: hairCol, shirtColor: shirt,
        gender: Math.random() > 0.5 ? 'male' : 'female',
        eyeStyle: Math.random() > 0.5 ? 'cute' : 'funny',
        voicePitch: pitch,
        voiceSpeed: speed
    });
    
    renderCharactersList();
    // Update speaker dropdown options in dialog list
    renderDialogueList();
});

document.getElementById('add-dialogue-btn').addEventListener('click', () => {
    const id = `line_${Date.now()}`;
    // Select last speaker to continue or toggle
    let lastSpeakerId = state.characters[0].id;
    if (state.dialogues.length > 0) {
        const lastLine = state.dialogues[state.dialogues.length - 1];
        // Toggle speakers to be helpful
        const otherSpeakers = state.characters.filter(c => c.id !== lastLine.speakerId);
        if (otherSpeakers.length > 0) {
            lastSpeakerId = otherSpeakers[0].id;
        } else {
            lastSpeakerId = lastLine.speakerId;
        }
    }
    
    state.dialogues.push({
        id,
        speakerId: lastSpeakerId,
        text: 'Escreve a tua piada aqui...',
        emotion: 'neutral',
        soundEffect: 'none'
    });
    
    renderDialogueList();
});

// Setup tab switches
document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
        
        btn.classList.add('active');
        document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
        
        // Redraw avatar previews if character tab opened
        if (btn.dataset.tab === 'characters') {
            state.characters.forEach(drawAvatarPreview);
        }
        // Re-render story bank list when opened
        if (btn.dataset.tab === 'storybank') {
            renderJokeBank();
        }
    });
});

// Settings volume slider change
document.getElementById('audio-volume').addEventListener('input', e => {
    const vol = parseFloat(e.target.value) / 100;
    document.getElementById('volume-val').innerText = `${e.target.value}%`;
    if (masterGain) {
        masterGain.gain.setValueAtTime(vol, audioCtx.currentTime);
    }
});

// Settings change toggles
document.getElementById('video-bg').addEventListener('change', e => {
    const colorGroup = document.getElementById('chroma-key-color-group');
    if (e.target.value === 'solid') {
        colorGroup.style.display = 'block';
    } else {
        colorGroup.style.display = 'none';
    }
});

// Controls triggers
document.getElementById('btn-play').addEventListener('click', () => {
    startPlayback();
});

document.getElementById('btn-stop').addEventListener('click', () => {
    stopPlayback();
});

document.getElementById('overlay-play-btn').addEventListener('click', () => {
    startPlayback();
});

document.getElementById('btn-export').addEventListener('click', () => {
    startVideoExport();
});

// ------------------------------------------
// 8. Initialization Call
// ------------------------------------------
// Speech Recognition Global State
let recognition = null;
let isRecordingSpeech = false;
let speechFinalTranscript = '';
let isRecognitionInitialized = false;

function initSpeechRecognition() {
    if (isRecognitionInitialized) return;
    
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
        document.getElementById('speech-status').innerText = 'Não suportado';
        document.getElementById('speech-status').classList.remove('active');
        document.getElementById('btn-record-voice').disabled = true;
        alert("O seu navegador não suporta a funcionalidade de gravação de voz (Speech-to-Text). Por favor use o Google Chrome no seu telemóvel Android.");
        return;
    }
    
    recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'pt-PT'; // Idioma padrão Português
    
    recognition.onstart = () => {
        isRecordingSpeech = true;
        document.getElementById('speech-status').innerText = 'A Gravar Voz...';
        document.getElementById('speech-status').classList.add('active');
        document.getElementById('btn-record-voice').classList.add('recording');
        document.getElementById('voice-wave').style.display = 'flex';
    };
    
    recognition.onresult = (event) => {
        let interimTranscript = '';
        for (let i = event.resultIndex; i < event.results.length; ++i) {
            if (event.results[i].isFinal) {
                speechFinalTranscript += event.results[i][0].transcript + ' ';
            } else {
                interimTranscript += event.results[i][0].transcript;
            }
        }
        
        const transcriptArea = document.getElementById('speech-transcript');
        transcriptArea.value = (speechFinalTranscript + interimTranscript).trim();
        transcriptArea.scrollTop = transcriptArea.scrollHeight;
        
        // Enable save button if text is not empty
        document.getElementById('btn-save-joke').disabled = transcriptArea.value.trim().length === 0;
    };
    
    recognition.onerror = (event) => {
        console.error('Speech recognition error', event.error);
        if (event.error === 'not-allowed') {
            alert('Acesso ao microfone recusado. Por favor, dê permissão nas definições do navegador.');
            stopSpeechRecognition();
        }
    };
    
    recognition.onend = () => {
        if (isRecordingSpeech) {
            try {
                recognition.start();
            } catch (e) {
                console.error("Erro ao reiniciar SpeechRecognition:", e);
            }
        } else {
            stopSpeechRecognitionUI();
        }
    };
    
    isRecognitionInitialized = true;
}

function startSpeechRecognition() {
    initSpeechRecognition();
    if (!recognition) return;
    
    speechFinalTranscript = '';
    const currentVal = document.getElementById('speech-transcript').value.trim();
    if (currentVal) {
        if (confirm("Deseja continuar a gravação no texto existente?")) {
            speechFinalTranscript = currentVal + ' ';
        } else {
            document.getElementById('speech-transcript').value = '';
        }
    }
    
    try {
        recognition.start();
    } catch(e) {
        console.error("Erro ao iniciar reconhecimento:", e);
    }
}

function stopSpeechRecognition() {
    isRecordingSpeech = false;
    if (recognition) {
        try {
            recognition.stop();
        } catch(e) {
            console.error("Erro ao parar reconhecimento:", e);
        }
    }
    stopSpeechRecognitionUI();
}

function stopSpeechRecognitionUI() {
    document.getElementById('speech-status').innerText = 'Pronto';
    document.getElementById('speech-status').classList.remove('active');
    document.getElementById('btn-record-voice').classList.remove('recording');
    document.getElementById('voice-wave').style.display = 'none';
    
    const text = document.getElementById('speech-transcript').value.trim();
    document.getElementById('btn-save-joke').disabled = text.length === 0;
}

// Database Functions (localStorage)
function getSavedJokes() {
    const data = localStorage.getItem('joke_bank_stories');
    if (!data) return [];
    try {
        return JSON.parse(data);
    } catch(e) {
        console.error("Erro ao ler JSON da base de dados local:", e);
        return [];
    }
}

function saveJokes(jokes) {
    localStorage.setItem('joke_bank_stories', JSON.stringify(jokes));
}

function saveNewJoke() {
    const titleInput = document.getElementById('speech-joke-title');
    const textInput = document.getElementById('speech-transcript');
    
    const text = textInput.value.trim();
    if (!text) return;
    
    let title = titleInput.value.trim();
    if (!title) {
        title = `Sem Título (${new Date().toLocaleDateString('pt-PT')})`;
    }
    
    const jokes = getSavedJokes();
    jokes.unshift({
        id: `joke_${Date.now()}`,
        title: title,
        text: text,
        date: new Date().toISOString()
    });
    
    saveJokes(jokes);
    
    titleInput.value = '';
    textInput.value = '';
    document.getElementById('btn-save-joke').disabled = true;
    
    renderJokeBank();
}

function renderJokeBank() {
    const list = document.getElementById('joke-bank-list');
    if (!list) return; // safety
    
    const countSpan = document.getElementById('joke-bank-count');
    const searchVal = document.getElementById('joke-bank-search').value.toLowerCase().trim();
    
    const allJokes = getSavedJokes();
    let filteredJokes = allJokes;
    
    if (searchVal) {
        filteredJokes = allJokes.filter(j => 
            j.title.toLowerCase().includes(searchVal) || 
            j.text.toLowerCase().includes(searchVal)
        );
    }
    
    if (countSpan) countSpan.innerText = allJokes.length;
    list.innerHTML = '';
    
    if (filteredJokes.length === 0) {
        list.innerHTML = `
            <div class="empty-bank-message">
                ${searchVal ? '🔍 Nenhuma história corresponde à pesquisa.' : '📭 O teu banco está vazio. Grava a tua primeira história acima!'}
            </div>
        `;
        return;
    }
    
    filteredJokes.forEach(joke => {
        const dateStr = new Date(joke.date).toLocaleDateString('pt-PT', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
        
        const card = document.createElement('div');
        card.className = 'joke-card';
        card.dataset.id = joke.id;
        card.innerHTML = `
            <div class="joke-card-header">
                <div class="joke-card-title">${joke.title}</div>
                <div class="joke-card-date">${dateStr}</div>
            </div>
            <div class="joke-card-text">${joke.text}</div>
            <div class="joke-card-actions">
                <button class="btn btn-secondary btn-sm btn-copy-joke" data-id="${joke.id}">📋 Copiar</button>
                <button class="btn btn-primary btn-sm btn-import-joke" data-id="${joke.id}">🎬 Usar no Vídeo</button>
                <button class="btn btn-danger btn-sm btn-delete-joke" data-id="${joke.id}">✕</button>
            </div>
        `;
        list.appendChild(card);
    });
    
    // Bind actions
    document.querySelectorAll('.btn-copy-joke').forEach(btn => {
        btn.addEventListener('click', e => {
            const id = e.target.dataset.id;
            const joke = allJokes.find(j => j.id === id);
            if (joke) {
                navigator.clipboard.writeText(joke.text).then(() => {
                    const originalText = e.target.innerText;
                    e.target.innerText = 'Copiado!';
                    e.target.classList.add('btn-success');
                    setTimeout(() => {
                        e.target.innerText = originalText;
                        e.target.classList.remove('btn-success');
                    }, 1200);
                });
            }
        });
    });
    
    document.querySelectorAll('.btn-delete-joke').forEach(btn => {
        btn.addEventListener('click', e => {
            if (confirm("Tens a certeza que queres apagar esta história do teu banco?")) {
                const id = e.target.dataset.id;
                const jokes = getSavedJokes().filter(j => j.id !== id);
                saveJokes(jokes);
                renderJokeBank();
            }
        });
    });
    
    document.querySelectorAll('.btn-import-joke').forEach(btn => {
        btn.addEventListener('click', e => {
            const id = e.target.dataset.id;
            const joke = allJokes.find(j => j.id === id);
            if (joke) {
                importJokeToTimeline(joke.text);
            }
        });
    });
}

function importJokeToTimeline(text) {
    if (!state.characters || state.characters.length === 0) {
        alert("Erro: Não existem personagens configuradas.");
        return;
    }
    
    // Split sentences by punctuation: . ! ? or newlines
    const rawLines = text.split(/(?<=[.!?])\s+|\n+/);
    const sentences = rawLines
        .map(line => line.trim())
        .filter(line => line.length > 3);
        
    if (sentences.length === 0) {
        alert("Erro: Não foi possível extrair frases válidas da história.");
        return;
    }
    
    const char1 = state.characters[0].id;
    const char2 = state.characters[1] ? state.characters[1].id : state.characters[0].id;
    
    const dialogues = sentences.map((sentence, idx) => {
        const speakerId = (idx % 2 === 0) ? char1 : char2;
        
        let emotion = 'neutral';
        let sfx = 'none';
        
        const isLast = (idx === sentences.length - 1);
        
        if (isLast) {
            emotion = 'happy';
            sfx = Math.random() > 0.5 ? 'badumtss' : 'laughter';
        } else if (sentence.includes('?') || sentence.includes('como') || sentence.includes('quê')) {
            emotion = 'surprised';
        } else if (sentence.includes('!') || sentence.includes('fogo') || sentence.includes('mau')) {
            emotion = 'angry';
        }
        
        return {
            id: `line_imported_${idx}_${Date.now()}`,
            speakerId: speakerId,
            text: sentence,
            emotion: emotion,
            soundEffect: sfx
        };
    });
    
    if (confirm(`Atenção: Isto irá substituir as ${state.dialogues.length} falas atuais da timeline pelas ${dialogues.length} frases da história importada. Continuar?`)) {
        state.dialogues = dialogues;
        renderDialogueList();
        
        // Switch tab to Timeline immediately to show imported content
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
        
        const timelineBtn = document.querySelector('.tab-btn[data-tab="timeline"]');
        if (timelineBtn) {
            timelineBtn.classList.add('active');
            document.getElementById('tab-timeline').classList.add('active');
        }
    }
}

// Database Backup Export / Import
function exportDatabase() {
    const jokes = getSavedJokes();
    if (jokes.length === 0) {
        alert("O teu banco de histórias está vazio. Não há nada para exportar.");
        return;
    }
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(jokes, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `banco_de_anedotas_backup_${new Date().toISOString().slice(0,10)}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
}

function importDatabase(event) {
    const file = event.target.files[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = function(e) {
        try {
            const importedJokes = JSON.parse(e.target.result);
            if (!Array.isArray(importedJokes)) {
                throw new Error("O ficheiro JSON deve conter uma lista de histórias.");
            }
            
            const isValid = importedJokes.every(item => item.title && item.text && item.date);
            if (!isValid) {
                throw new Error("Algumas histórias no ficheiro estão mal formatadas.");
            }
            
            const existing = getSavedJokes();
            const merged = [...importedJokes, ...existing];
            const unique = [];
            const seen = new Set();
            for (const joke of merged) {
                const signature = `${joke.title}|||${joke.text}`;
                if (!seen.has(signature)) {
                    seen.add(signature);
                    unique.push(joke);
                }
            }
            
            saveJokes(unique);
            renderJokeBank();
            alert(`Sucesso! Importadas ${unique.length - existing.length} novas histórias de um total de ${importedJokes.length} carregadas.`);
        } catch(err) {
            alert("Erro ao importar base de dados: " + err.message);
        }
    };
    reader.readAsText(file);
    event.target.value = '';
}

function initVoiceAndDatabaseModule() {
    const recordBtn = document.getElementById('btn-record-voice');
    if (recordBtn) {
        recordBtn.addEventListener('click', () => {
            if (isRecordingSpeech) {
                stopSpeechRecognition();
            } else {
                startSpeechRecognition();
            }
        });
    }
    
    const clearBtn = document.getElementById('btn-clear-transcript');
    if (clearBtn) {
        clearBtn.addEventListener('click', () => {
            if (confirm("Tens a certeza que queres limpar a transcrição atual?")) {
                document.getElementById('speech-transcript').value = '';
                document.getElementById('speech-joke-title').value = '';
                speechFinalTranscript = '';
                document.getElementById('btn-save-joke').disabled = true;
            }
        });
    }
    
    const saveBtn = document.getElementById('btn-save-joke');
    if (saveBtn) {
        saveBtn.addEventListener('click', () => {
            saveNewJoke();
        });
    }
    
    const searchInput = document.getElementById('joke-bank-search');
    if (searchInput) {
        searchInput.addEventListener('input', () => {
            renderJokeBank();
        });
    }
    
    const exportBtn = document.getElementById('btn-export-db');
    if (exportBtn) {
        exportBtn.addEventListener('click', () => {
            exportDatabase();
        });
    }
    
    const importBtn = document.getElementById('btn-import-db');
    const importFileInput = document.getElementById('import-db-file');
    if (importBtn && importFileInput) {
        importBtn.addEventListener('click', () => {
            importFileInput.click();
        });
        importFileInput.addEventListener('change', (e) => {
            importDatabase(e);
        });
    }
    
    renderJokeBank();
}

function init() {
    renderCharactersList();
    renderDialogueList();
    initVoiceAndDatabaseModule();
    
    // Start Canvas Frame Loop
    requestAnimationFrame(renderLoop);
}

window.onload = init;
