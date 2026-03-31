const { FFmpeg } = window.FFmpegWASM;
const { fetchFile } = window.FFmpegUtil;

const ffmpeg = new FFmpeg();

let activeTool = 'image-to-video';
let isProcessing = false;

// DOM Elements
const sections = document.querySelectorAll('.tool-section');
const tabBtns = document.querySelectorAll('.tab-btn');
const overlay = document.getElementById('processing-overlay');
const resultBox = document.getElementById('result-box');
const logText = document.getElementById('log-text');
const progressBar = document.getElementById('progress-bar');
const statusText = document.getElementById('status-text');
const downloadBtn = document.getElementById('download-btn');
const resetBtn = document.getElementById('reset-btn');

const dropzones = {
    'image-to-video': document.getElementById('itv-dropzone'),
    'compressor': document.getElementById('comp-dropzone')
};

const fileInputs = {
    'image-to-video': document.getElementById('itv-file-input'),
    'compressor': document.getElementById('comp-file-input')
};

// UI Toggling
tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
        if (isProcessing) return;
        tabBtns.forEach(b => b.classList.remove('active'));
        sections.forEach(s => s.classList.remove('active'));
        btn.classList.add('active');
        activeTool = btn.dataset.target;
        document.getElementById(activeTool).classList.add('active');
    });
});

// Drag and Drop Logic
for (const [tool, zone] of Object.entries(dropzones)) {
    zone.addEventListener('dragover', e => {
        e.preventDefault();
        zone.classList.add('dragover');
    });
    zone.addEventListener('dragleave', () => zone.classList.remove('dragover'));
    zone.addEventListener('drop', e => {
        e.preventDefault();
        zone.classList.remove('dragover');
        if (isProcessing) return;
        
        const files = e.dataTransfer.files;
        if (files.length > 0) processFiles(files, tool);
    });
    zone.addEventListener('click', () => {
        if (!isProcessing) fileInputs[tool].click();
    });
    fileInputs[tool].addEventListener('change', e => {
        if (e.target.files.length > 0) processFiles(e.target.files, tool);
    });
}

// Reset UI
resetBtn.addEventListener('click', () => {
    resultBox.classList.add('hidden');
    document.getElementById(activeTool).classList.remove('hidden');
});

function showOverlay(msg) {
    document.getElementById(activeTool).classList.add('hidden');
    overlay.classList.remove('hidden');
    resultBox.classList.add('hidden');
    statusText.innerText = msg;
    progressBar.style.width = '0%';
    logText.innerText = '';
    isProcessing = true;
}

function finishProcess(blobURL, filename) {
    overlay.classList.add('hidden');
    resultBox.classList.remove('hidden');
    downloadBtn.href = blobURL;
    downloadBtn.download = filename;
    isProcessing = false;
}

function logOutput(msg) {
    logText.innerText = msg;
    logText.scrollTop = logText.scrollHeight;
    console.log(msg);
}

// FFmpeg Initialization
async function loadFFmpeg() {
    if (!ffmpeg.loaded) {
        showOverlay('Loading FFmpeg Core...');
        ffmpeg.on('log', ({ message }) => logOutput(message));
        ffmpeg.on('progress', ({ progress, time }) => {
            progressBar.style.width = `${Math.min(progress * 100, 100)}%`;
            statusText.innerText = `Processing... ${Math.round(progress * 100)}%`;
        });
        
        const baseURL = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/umd';
        await ffmpeg.load({
            coreURL: await toBlobURL(`${baseURL}/ffmpeg-core.js`, 'text/javascript'),
            wasmURL: await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, 'application/wasm'),
        });
    }
}

// Helper to load external scripts as blob with download progress tracking
async function toBlobURL(url, type) {
    const res = await fetch(url);
    const contentLength = res.headers.get('content-length');
    
    if (!contentLength) {
        const buf = await res.arrayBuffer();
        return URL.createObjectURL(new Blob([buf], { type }));
    }

    const total = parseInt(contentLength, 10);
    const reader = res.body.getReader();
    const chunks = [];
    let loaded = 0;
    
    while(true) {
        const {done, value} = await reader.read();
        if (done) break;
        chunks.push(value);
        loaded += value.length;
        
        // Only update UI for the large .wasm core file
        if (url.includes('wasm')) {
            const progress = (loaded / total) * 100;
            progressBar.style.width = `${progress}%`;
            statusText.innerText = `Downloading FFmpeg core... ${Math.round(progress)}%`;
        }
    }
    
    const allChunks = new Uint8Array(loaded);
    let position = 0;
    for(let chunk of chunks) {
        allChunks.set(chunk, position);
        position += chunk.length;
    }
    
    return URL.createObjectURL(new Blob([allChunks.buffer], { type }));
}

// Main Processing Router
async function processFiles(filesList, tool) {
    const files = Array.from(filesList);
    
    try {
        await loadFFmpeg();
        
        if (tool === 'image-to-video') {
            await runMakeVideoStretch(files);
        } else if (tool === 'compressor') {
            if (files.length !== 1) throw new Error("Please drop a single video file.");
            await runVideoCompressor(files[0]);
        }
    } catch (err) {
        let msg = err?.message || err?.toString?.() || JSON.stringify(err);
        logOutput(`ERROR: ${msg}`);
        statusText.innerText = 'Failed!';
        progressBar.style.backgroundColor = 'var(--danger-color)';
        setTimeout(() => {
            overlay.classList.add('hidden');
            document.getElementById(tool).classList.remove('hidden');
            progressBar.style.backgroundColor = 'var(--accent-color)';
            isProcessing = false;
        }, 5000);
    }
}

// --- Image to Video Logic ---
async function runMakeVideoStretch(files) {
    if (files.length === 0) throw new Error("No files selected");
    
    const form = new FormData(document.getElementById('itv-settings'));
    const resolution = form.get('orientation');
    const stretch = form.get('stretch') === 'true';
    const duration = parseInt(form.get('duration'));
    const container = form.get('format');
    const fadeDuration = 1;
    const fps = 24;
    
    showOverlay('Writing files to memory...');
    
    // Sort files by name (alphanumeric if possible)
    files.sort((a,b) => a.name.localeCompare(b.name, undefined, {numeric: true}));
    
    let args = [];
    let inputs = [];
    let filterGraph = "";
    
    const clipDur = files.length > 1 ? duration + fadeDuration : duration;
    const outName = `MakeVideo_${Date.now()}.${container}`;
    
    for (let i = 0; i < files.length; i++) {
        const ext = files[i].name.split('.').pop();
        const fname = `img${i}.${ext}`;
        await ffmpeg.writeFile(fname, await fetchFile(files[i]));
        
        args.push('-loop', '1', '-t', clipDur.toString(), '-i', fname);
        
        if (stretch) {
            filterGraph += `[${i}:v]scale=${resolution},setsar=1,format=yuv420p[v${i}];`;
        } else {
            filterGraph += `[${i}:v]scale=${resolution}:force_original_aspect_ratio=decrease,pad=${resolution}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,format=yuv420p[v${i}];`;
        }
    }
    
    let totalDur = (files.length * clipDur) - (fadeDuration * (files.length - 1));
    
    // Build CrossFades
    let xfades = "";
    let offset = duration; // The batch says offset starts at duration
    let prev = "v0";
    
    for (let i = 1; i < files.length; i++) {
        xfades += `[${prev}][v${i}]xfade=transition=fade:duration=${fadeDuration}:offset=${offset}[x${i}];`;
        offset += duration;
        prev = `x${i}`;
    }
    
    filterGraph += xfades;
    
    if (filterGraph.endsWith(';')) filterGraph = filterGraph.slice(0, -1);
    
    args.push('-f', 'lavfi', '-t', totalDur.toString(), '-i', 'anullsrc=r=44100:cl=stereo');
    args.push('-filter_complex', filterGraph);
    args.push('-map', `[${prev}]`, '-map', `${files.length}:a`);
    args.push('-shortest', '-r', fps.toString(), '-c:v', 'libx264', '-profile:v', 'main', '-pix_fmt', 'yuv420p', '-preset', 'ultrafast');
    
    if (container === 'mp4') {
        args.push('-c:a', 'aac', '-movflags', '+faststart');
    } else {
        args.push('-c:a', 'pcm_s16le');
    }
    
    args.push(outName);
    
    showOverlay('Encoding Video... (This may take a while)');
    const ret = await ffmpeg.exec(args);
    if (ret !== 0 && (ret && ret.code !== 0)) {
        throw new Error(`FFmpeg exited with error (code: ${ret?.code ?? ret})`);
    }
    
    const data = await ffmpeg.readFile(outName);
    const blobURL = URL.createObjectURL(new Blob([data.buffer], { type: `video/${container}` }));
    
    const firstFileName = files[0].name;
    const baseName = firstFileName.includes('.') ? firstFileName.substring(0, firstFileName.lastIndexOf('.')) : firstFileName;
    const downloadName = files.length > 1 ? `${baseName}_batch_video.${container}` : `${baseName}_video.${container}`;
    
    finishProcess(blobURL, downloadName);
}

// --- Video Compressor Logic ---
async function runVideoCompressor(file) {
    const form = new FormData(document.getElementById('comp-settings'));
    const targetSizeMB = parseFloat(form.get('targetSize'));
    
    showOverlay('Extracting Metadata...');
    
    // Get Duration via HTML5 Video element
    const fileURL = URL.createObjectURL(file);
    const duration = await new Promise((resolve, reject) => {
        const v = document.createElement('video');
        v.preload = 'metadata';
        v.onloadedmetadata = () => resolve(v.duration);
        v.onerror = () => reject('Failed to read video metadata');
        v.src = fileURL;
    });
    
    const durationSec = Math.floor(duration);
    if (!durationSec) throw new Error("Could not detect video duration.");
    
    const targetSizeBits = targetSizeMB * 8388608;
    const audioBitrate = 128000; // 128k
    const videoBitrate = Math.floor((targetSizeBits / durationSec) - audioBitrate);
    
    if (videoBitrate <= 0) throw new Error("Target size is too small for this video length.");
    
    showOverlay(`Compressing... (Target Video Bitrate: ~${Math.round(videoBitrate/1000)}kbps)`);
    
    const fname = `input_${Date.now()}.mp4`;
    const outName = `compressed_${Date.now()}.mp4`;
    
    await ffmpeg.writeFile(fname, await fetchFile(file));
    
    const ret = await ffmpeg.exec([
        '-y', 
        '-i', fname, 
        '-c:v', 'libx264', 
        '-b:v', videoBitrate.toString(), 
        '-preset', 'ultrafast', 
        '-c:a', 'aac', 
        '-b:a', '128k', 
        outName
    ]);
    if (ret !== 0 && (ret && ret.code !== 0)) {
        throw new Error(`FFmpeg exited with error (code: ${ret?.code ?? ret})`);
    }
    
    const data = await ffmpeg.readFile(outName);
    const blobURL = URL.createObjectURL(new Blob([data.buffer], { type: 'video/mp4' }));
    
    const originalName = file.name;
    const baseName = originalName.includes('.') ? originalName.substring(0, originalName.lastIndexOf('.')) : originalName;
    const downloadName = `${baseName}_compressed.mp4`;
    
    finishProcess(blobURL, downloadName);
}
