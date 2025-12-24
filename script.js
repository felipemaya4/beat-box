// --- VARIABLES GLOBALES ---
let isRecording = false;
let isEditMode = false;
let startTime = 0;
let recordedTrack = [];
let loopDuration = 0;
let loopInterval = null;
let audioTimeouts = [];
let keySettings = {}; // Guarda configuración de inicio de audio

// Contexto de Audio (Metrónomo)
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
let metronomeInterval = null;

// Elementos DOM
const recBtn = document.getElementById('recBtn');
const stopBtn = document.getElementById('stopBtn');
const playBtn = document.getElementById('playBtn');
const configBtn = document.getElementById('configBtn');
const statusText = document.getElementById('status');
const metroToggle = document.getElementById('metroToggle');
const bpmInput = document.getElementById('bpmInput');
const body = document.body;

// --- INICIALIZACIÓN ---
// Inicializamos settings para cada tecla
document.querySelectorAll('.key').forEach(k => {
    keySettings[k.getAttribute('data-key')] = { startTime: 0 };
});

// --- METRÓNOMO ---
function playMetronomeSound() {
    const osc = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();
    osc.connect(gainNode);
    gainNode.connect(audioCtx.destination);
    osc.type = 'square';
    osc.frequency.value = 800;
    gainNode.gain.value = 0.1;
    osc.start();
    osc.stop(audioCtx.currentTime + 0.1);
}

function startMetronome() {
    const bpm = parseInt(bpmInput.value);
    const msPerBeat = 60000 / bpm;
    playMetronomeSound();
    metronomeInterval = setInterval(playMetronomeSound, msPerBeat);
}

function stopMetronome() {
    clearInterval(metronomeInterval);
}

// --- CORE: REPRODUCIR SONIDO ---
function playSound(e) {
    // Si estamos editando y tocamos con mouse/touch, no sonar (para dejar usar inputs)
    if (isEditMode && e.type !== 'keydown' && !e.isAutoPlay) return;

    let keyCode;

    if (e.isAutoPlay) keyCode = e.keyCode;
    else if (e.type === 'keydown') keyCode = e.keyCode;
    else if (e.type === 'click' || e.type === 'touchstart') {
        // En touchstart prevenimos comportamiento por defecto
        if (e.type === 'touchstart') e.preventDefault();
        // Buscamos el elemento .key más cercano (por si toco el label o input)
        const target = e.target.closest('.key');
        if (!target) return;
        keyCode = target.getAttribute('data-key');
    }

    const audio = document.querySelector(`audio[data-key="${keyCode}"]`);
    const key = document.querySelector(`.key[data-key="${keyCode}"]`);

    if (!audio || !key) return;

    // Lógica Grabación
    if (isRecording && !e.isAutoPlay) {
        const timeOffset = Date.now() - startTime;
        recordedTrack.push({ keyCode: keyCode, time: timeOffset });
    }

    // Configuración Personalizada (Trim)
    const start = keySettings[keyCode] ? keySettings[keyCode].startTime : 0;

    // Solo reproducir si tiene source válido
    const audioSrc = audio.getAttribute('src');
    if (audioSrc && audioSrc !== "") {
        audio.currentTime = start;
        audio.play().catch(e => console.log('No audio loaded for this key'));
    }

    key.classList.add('playing');
}

function removeTransition(e) {
    if (e.propertyName !== 'transform' && e.propertyName !== 'border-color') return;
    this.classList.remove('playing');
}

// --- GESTIÓN DE EDICIÓN Y ARCHIVOS ---
const soundModal = document.getElementById('soundModal');
const soundListContainer = document.getElementById('soundList');
const soundSearch = document.getElementById('soundSearch');
const closeModalBtn = document.getElementById('closeModalBtn');
const uploadCustomBtn = document.getElementById('uploadCustomBtn');
const globalFileInput = document.getElementById('globalFileInput');
let currentKeyForSound = null;

// --- GESTIÓN DE EDICIÓN Y ARCHIVOS ---
configBtn.addEventListener('click', () => {
    isEditMode = !isEditMode;
    body.classList.toggle('edit-mode');
    configBtn.classList.toggle('active');

    if (isEditMode) {
        configBtn.innerText = "✅ OK";
        stopAllPlayback();
        statusText.innerText = "Modo Edición Activado";
    } else {
        configBtn.innerText = "⚙️ EDITAR";
        statusText.innerText = "Configuración Guardada";
    }
});

// Populamos la lista de sonidos
function populateSoundList(filter = '') {
    soundListContainer.innerHTML = '';
    soundFiles.forEach(file => {
        if (file.toLowerCase().includes(filter.toLowerCase())) {
            const div = document.createElement('div');
            div.className = 'sound-option';
            div.innerText = file;
            div.onclick = () => selectSoundFromList(file);
            soundListContainer.appendChild(div);
        }
    });
}

// Abrir Modal
function openSoundModal(keyCode) {
    currentKeyForSound = keyCode;
    soundSearch.value = '';
    populateSoundList();
    soundModal.classList.add('show');
}

// Cerrar Modal
function closeSoundModal() {
    soundModal.classList.remove('show');
    currentKeyForSound = null;
}

// Seleccionar sonido de la lista
function selectSoundFromList(fileName) {
    if (!currentKeyForSound) return;

    const audio = document.querySelector(`audio[data-key="${currentKeyForSound}"]`);
    const keyDiv = document.querySelector(`.key[data-key="${currentKeyForSound}"]`);
    const soundNameSpan = keyDiv.querySelector('.sound');

    audio.src = `sounds/${fileName}`;
    soundNameSpan.innerText = fileName.length > 10 ? fileName.substring(0, 10) + '..' : fileName;

    closeSoundModal();
}

// Listeners del Modal
closeModalBtn.addEventListener('click', closeSoundModal);
soundSearch.addEventListener('input', (e) => populateSoundList(e.target.value));

uploadCustomBtn.addEventListener('click', () => {
    globalFileInput.click();
});

globalFileInput.addEventListener('change', function () {
    if (!currentKeyForSound || !this.files[0]) return;

    const file = this.files[0];
    const fileUrl = URL.createObjectURL(file);
    const audio = document.querySelector(`audio[data-key="${currentKeyForSound}"]`);
    const keyDiv = document.querySelector(`.key[data-key="${currentKeyForSound}"]`);
    const soundNameSpan = keyDiv.querySelector('.sound');

    audio.src = fileUrl;
    soundNameSpan.innerText = file.name.substring(0, 8) + "..";

    closeSoundModal();
    this.value = ''; // Reset input
});

// Listeners para inputs de archivo y sliders
document.querySelectorAll('.key').forEach(keyDiv => {
    const keyCode = keyDiv.getAttribute('data-key');
    const soundSelectBtn = keyDiv.querySelector('.btn-sound-select');
    const slider = keyDiv.querySelector('.start-slider');

    // 1. Abrir Modal de Sonido
    if (soundSelectBtn) {
        const openModalHandler = (e) => {
            e.preventDefault(); // Evitar comportamientos extraños en móvil
            e.stopPropagation(); // Evitar que suene la tecla
            openSoundModal(keyCode);
        };

        soundSelectBtn.addEventListener('click', openModalHandler);
        soundSelectBtn.addEventListener('touchstart', openModalHandler, { passive: false });
    }

    // 3. Ajustar Slider
    slider.addEventListener('input', function () {
        keySettings[keyCode].startTime = parseFloat(this.value);
    });

    // 4. Previsualizar Slider
    slider.addEventListener('change', function () {
        const audio = document.querySelector(`audio[data-key="${keyCode}"]`);
        audio.currentTime = keySettings[keyCode].startTime;
        audio.play();
        setTimeout(() => audio.pause(), 400);
    });

    // Evitar propagación de clics dentro del panel settings
    keyDiv.querySelector('.settings-panel').addEventListener('click', (e) => e.stopPropagation());
    keyDiv.querySelector('.settings-panel').addEventListener('touchstart', (e) => e.stopPropagation());
});


// --- CONTROLES DE GRABACIÓN ---
recBtn.addEventListener('click', () => {
    if (audioCtx.state === 'suspended') audioCtx.resume();

    isRecording = true;
    startTime = Date.now();
    recordedTrack = [];

    statusText.innerText = "GRABANDO...";
    recBtn.classList.add('active');
    recBtn.disabled = true;
    playBtn.disabled = true;
    stopBtn.disabled = false;
    configBtn.disabled = true;

    if (metroToggle.checked) startMetronome();
});

stopBtn.addEventListener('click', () => {
    stopMetronome();

    if (isRecording) {
        isRecording = false;
        loopDuration = Date.now() - startTime;
        statusText.innerText = "Loop Guardado (" + (loopDuration / 1000).toFixed(1) + "s)";
        recBtn.classList.remove('active');
    } else {
        stopAllPlayback();
        statusText.innerText = "Detenido.";
    }

    recBtn.disabled = false;
    stopBtn.disabled = true;
    playBtn.disabled = false;
    configBtn.disabled = false;
});

playBtn.addEventListener('click', () => {
    if (recordedTrack.length === 0) return;

    playLoopSequence();
    loopInterval = setInterval(playLoopSequence, loopDuration);

    statusText.innerText = "REPRODUCIENDO LOOP...";
    playBtn.classList.add('active');
    playBtn.disabled = true;
    recBtn.disabled = true;
    stopBtn.disabled = false;
    configBtn.disabled = true;
});

function playLoopSequence() {
    recordedTrack.forEach(note => {
        const timeoutId = setTimeout(() => {
            playSound({ keyCode: note.keyCode, isAutoPlay: true });
        }, note.time);
        audioTimeouts.push(timeoutId);
    });
}

function stopAllPlayback() {
    clearInterval(loopInterval);
    audioTimeouts.forEach(id => clearTimeout(id));
    audioTimeouts = [];
    playBtn.classList.remove('active');
}

// --- EVENT LISTENERS GENERALES ---
const keys = document.querySelectorAll('.key');
keys.forEach(key => {
    key.addEventListener('transitionend', removeTransition);
    key.addEventListener('click', playSound);
    key.addEventListener('touchstart', playSound, { passive: false });
});
window.addEventListener('keydown', playSound);