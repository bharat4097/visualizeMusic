class AudioVisualizer {
    constructor() {
        this.fileInput = document.getElementById('audioInput');
        this.artInput = document.getElementById('artInput');
        this.playPauseBtn = document.getElementById('playPauseBtn');
        this.themeBtn = document.getElementById('themeBtn');
        this.trackName = document.getElementById('trackName');
        this.canvas = document.getElementById('visualizerCanvas');
        this.albumArt = document.getElementById('albumArt');
        this.albumArtContainer = document.getElementById('albumArtContainer');
        this.ctx = this.canvas.getContext('2d');

        // Settings elements
        this.settingsPanel = document.getElementById('settingsPanel');
        this.settingsBtn = document.getElementById('settingsBtn');
        this.inputs = {
            barCount: document.getElementById('barCount'),
            barWidth: document.getElementById('barWidth'),
            heightMult: document.getElementById('barHeight'),
            gap: document.getElementById('barGap'),
            color: document.getElementById('barColor'),
            roundness: document.getElementById('barRoundness'),
            // Art settings
            artWidth: document.getElementById('artWidth'),
            artHeight: document.getElementById('artHeight'),
            artRadius: document.getElementById('artRadius'),
            artOpacity: document.getElementById('artOpacity')
        };

        this.settings = {
            barCount: 10,
            barWidth: 50,
            heightMult: 1.5,
            gap: 20,
            color: '#ffffff',
            roundness: 30,
            artWidth: 400,
            artHeight: 200,
            artRadius: 12,
            artOpacity: 1
        };

        // Cache to store last frame's data so we can redraw when paused
        this.lastDataArray = new Uint8Array(512).fill(10);

        this.audioCtx = null;
        this.audioElement = new Audio();
        this.audioSource = null;
        this.analyser = null;

        this.isPlaying = false;
        this.animationId = null;

        this.themes = ['default', 'neon', 'fire', 'ocean'];
        this.currentThemeIndex = 0;

        // Recording
        this.mediaRecorder = null;
        this.recordedChunks = [];
        this.isRecording = false;
        this.recordBtn = document.getElementById('recordBtn');
        this.recordStatus = document.getElementById('recordStatus');
        this.recordTimer = document.getElementById('recordTimer');
        this.exportRes = document.getElementById('exportRes');
        this.recordingStartTime = 0;
        this.timerInterval = null; // Initialize timerInterval

        this.initEventListeners();
        this.initSettingsListeners();
        this.resizeCanvas(); // Initial draw happens here

        this.updateArtStyles(); // Keep DOM styling for reference, though hidden

        window.addEventListener('resize', () => {
            if (!this.isRecording) {
                this.resizeCanvas();
                this.drawVisualizer(this.lastDataArray);
            }
        });
    }

    initEventListeners() {
        this.fileInput.addEventListener('change', (e) => this.handleFileUpload(e));
        this.artInput.addEventListener('change', (e) => this.handleArtUpload(e));
        this.playPauseBtn.addEventListener('click', () => this.togglePlayPause());
        this.themeBtn.addEventListener('click', () => this.cycleTheme());

        this.settingsBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.settingsPanel.classList.toggle('hidden');
        });

        document.addEventListener('click', (e) => {
            if (!this.settingsPanel.contains(e.target) && e.target !== this.settingsBtn) {
                this.settingsPanel.classList.add('hidden');
            }
        });

        this.audioElement.addEventListener('ended', () => {
            this.isPlaying = false;
            this.updatePlayPauseIcon();
            cancelAnimationFrame(this.animationId);
            if (this.isRecording) this.stopRecording();
        });

        this.recordBtn.addEventListener('click', () => {
            if (this.isRecording) {
                this.stopRecording();
            } else {
                this.startRecording();
            }
        });
    }

    initSettingsListeners() {
        Object.keys(this.inputs).forEach(key => {
            if (!this.inputs[key]) return;
            this.inputs[key].addEventListener('input', (e) => {
                let val = e.target.value;
                if (key !== 'color') val = parseFloat(val);
                this.settings[key] = val;

                // Real-time updates
                if (key.startsWith('art')) {
                    this.updateArtStyles();
                } else {
                    // Update preview if not playing
                    if (!this.isPlaying) {
                        this.generatePreviewData();
                    }
                    this.drawVisualizer(this.lastDataArray);
                }
            });
        });
    }

    generatePreviewData() {
        // Create a nice sine-wave pattern for previewing settings
        const bufferLength = this.analyser ? this.analyser.frequencyBinCount : 512;
        this.lastDataArray = new Uint8Array(bufferLength);
        for (let i = 0; i < bufferLength; i++) {
            // Simulated wave: some bass (left), some mids (center), drop off (right)
            const val = Math.sin(i * 0.05) * 50 + 100 + Math.random() * 20;
            this.lastDataArray[i] = Math.max(0, Math.min(255, val));
        }
    }

    updateArtStyles() {
        const { artWidth, artHeight, artRadius, artOpacity } = this.settings;
        this.albumArtContainer.style.width = `${artWidth}px`;
        this.albumArtContainer.style.height = `${artHeight}px`;
        this.albumArtContainer.style.borderRadius = `${artRadius}px`;
        this.albumArt.style.borderRadius = `${artRadius}px`;
        this.albumArtContainer.style.opacity = artOpacity;
    }

    resizeCanvas() {
        const dpr = window.devicePixelRatio || 1;
        this.canvas.width = window.innerWidth * dpr;
        this.canvas.height = window.innerHeight * dpr;

        // Scale context to match
        this.ctx.scale(dpr, dpr);

        // CSS display size needs to match window
        this.canvas.style.width = `${window.innerWidth}px`;
        this.canvas.style.height = `${window.innerHeight}px`;

        // Redraw on resize if we have data
        if (this.lastDataArray) {
            this.drawVisualizer(this.lastDataArray);
        }
    }

    initAudioContext() {
        if (!this.audioCtx) {
            this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
            this.analyser = this.audioCtx.createAnalyser();
            // Higher FFT size = more detailed data, allowing us to find specific bass peaks better
            this.analyser.fftSize = 2048;
            // Lower smoothing = faster, "snappier" visual response (dances more)
            this.analyser.smoothingTimeConstant = 0.6;

            this.audioSource = this.audioCtx.createMediaElementSource(this.audioElement);
            this.audioSource.connect(this.analyser);
            this.analyser.connect(this.audioCtx.destination);
        }
    }

    handleFileUpload(event) {
        const file = event.target.files[0];
        if (!file) return;

        this.trackName.textContent = file.name;

        const fileUrl = URL.createObjectURL(file);
        this.audioElement.src = fileUrl;

        this.isPlaying = false;
        this.updatePlayPauseIcon();
        this.playPauseBtn.disabled = false;

        // Re-init context on new file
        this.initAudioContext();
        this.togglePlayPause();
    }

    handleArtUpload(event) {
        const file = event.target.files[0];
        if (!file) return;

        const fileUrl = URL.createObjectURL(file);
        this.albumArt.src = fileUrl;
        this.albumArt.classList.add('visible');
    }

    async togglePlayPause() {
        if (!this.audioCtx) {
            this.initAudioContext();
        }

        // Always check and resume context state
        if (this.audioCtx.state === 'suspended') {
            await this.audioCtx.resume();
        }

        if (this.isPlaying) {
            this.audioElement.pause();
            cancelAnimationFrame(this.animationId);
            this.isPlaying = false;
        } else {
            try {
                await this.audioElement.play();
                this.isPlaying = true;
                this.animate();
            } catch (err) {
                console.error("Playback failed", err);
                this.isPlaying = false;
            }
        }

        this.updatePlayPauseIcon();
    }

    updatePlayPauseIcon() {
        const playIcon = this.playPauseBtn.querySelector('.icon-play');
        const pauseIcon = this.playPauseBtn.querySelector('.icon-pause');

        if (this.isPlaying) {
            playIcon.classList.add('hidden');
            pauseIcon.classList.remove('hidden');
        } else {
            playIcon.classList.remove('hidden');
            pauseIcon.classList.add('hidden');
        }
    }

    cycleTheme() {
        this.currentThemeIndex = (this.currentThemeIndex + 1) % this.themes.length;
        const theme = this.themes[this.currentThemeIndex];

        if (theme === 'default') {
            document.body.removeAttribute('data-theme');
        } else {
            document.body.setAttribute('data-theme', theme);
        }
    }

    startRecording() {
        const res = this.exportRes.value;
        if (res !== 'screen') {
            const [w, h] = res.split('x').map(Number);
            this.canvas.width = w;
            this.canvas.height = h;
            this.canvas.style.width = '100vw'; // Keep it fitting on screen
            this.canvas.style.height = '100vh';
            this.ctx.scale(1, 1); // Reset scale for export
        } else {
            // Screen res, just ensure high quality
            this.resizeCanvas();
        }

        const stream = this.canvas.captureStream(60);
        const options = { mimeType: 'video/webm;codecs=vp9' };

        try {
            this.mediaRecorder = new MediaRecorder(stream, options);
        } catch (e) {
            console.log("VP9 not supported, trying default");
            this.mediaRecorder = new MediaRecorder(stream);
        }

        this.mediaRecorder.ondataavailable = (e) => {
            if (e.data.size > 0) this.recordedChunks.push(e.data);
        };

        this.mediaRecorder.onstop = () => {
            const blob = new Blob(this.recordedChunks, { type: 'video/webm' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.style.display = 'none';
            a.href = url;
            a.download = `visualizer_export_${Date.now()}.webm`;
            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(url);
            this.recordedChunks = []; // Clear

            // Reset canvas to screen
            this.resizeCanvas();
        };

        this.mediaRecorder.start();
        this.isRecording = true;
        this.recordingStartTime = Date.now();

        // Change icon to Stop (Square)
        this.recordBtn.innerHTML = `
        <svg viewBox="0 0 24 24" width="24" height="24" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round" style="color: #ff0055;">
            <rect x="6" y="6" width="12" height="12" fill="#ff0055" stroke="none"></rect>
        </svg>`;
        this.recordBtn.style.borderColor = '#ff0055';
        this.recordBtn.title = "Stop Recording";

        this.recordStatus.style.display = 'block';

        // Timer
        this.timerInterval = setInterval(() => {
            const diff = Math.floor((Date.now() - this.recordingStartTime) / 1000);
            const mins = Math.floor(diff / 60).toString().padStart(2, '0');
            const secs = (diff % 60).toString().padStart(2, '0');
            this.recordTimer.textContent = `${mins}:${secs}`;
        }, 1000);
    }

    stopRecording() {
        if (!this.isRecording) return;
        this.mediaRecorder.stop();
        this.isRecording = false;
        clearInterval(this.timerInterval);

        // Revert icon
        this.recordBtn.innerHTML = `
        <svg id="recordIcon" viewBox="0 0 24 24" width="24" height="24" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round" style="color: #ff0055;">
            <circle cx="12" cy="12" r="10"></circle>
            <circle cx="12" cy="12" r="3" fill="#ff0055" stroke="none"></circle>
        </svg>`;
        this.recordBtn.style.borderColor = 'rgba(255,255,255,0.1)';
        this.recordBtn.title = "Start Recording";

        this.recordStatus.style.display = 'none';
    }

    animate() {
        if (!this.isPlaying && !this.isRecording) return;

        // Always animate if recording, even if audio is paused (though usually you record while playing)

        if (!this.analyser) {
            this.animationId = requestAnimationFrame(() => this.animate());
            return;
        }

        const bufferLength = this.analyser.frequencyBinCount;
        const dataArray = new Uint8Array(bufferLength);
        this.analyser.getByteFrequencyData(dataArray);

        this.lastDataArray = dataArray;

        this.drawVisualizer(dataArray);
        this.animationId = requestAnimationFrame(() => this.animate());
    }

    drawVisualizer(dataArray) {
        // Handle export resolution logic vs screen resolution
        let cWidth, cHeight;
        if (this.isRecording && this.exportRes.value !== 'screen') {
            cWidth = this.canvas.width;
            cHeight = this.canvas.height;
        } else {
            cWidth = window.innerWidth;
            cHeight = window.innerHeight;
        }

        // Clear canvas
        this.ctx.clearRect(0, 0, cWidth, cHeight);

        // Draw Art Background first (so it's recorded)
        if (this.albumArt.src && this.albumArt.classList.contains('visible')) {
            const { artWidth, artHeight, artRadius, artOpacity } = this.settings;

            this.ctx.save();
            this.ctx.globalAlpha = artOpacity;

            // Draw image centered
            const x = (cWidth - artWidth) / 2;
            const y = (cHeight - artHeight) / 2;

            this.ctx.beginPath();
            if (this.ctx.roundRect) {
                this.ctx.roundRect(x, y, artWidth, artHeight, artRadius);
            } else {
                this.ctx.rect(x, y, artWidth, artHeight);
            }
            this.ctx.clip(); // Clip subsequent drawing to rounded rect

            // Draw DOM image to canvas
            try {
                this.ctx.drawImage(this.albumArt, x, y, artWidth, artHeight);
            } catch (e) {
                // Image might not be loaded yet
            }

            this.ctx.restore();
        }

        const { barCount, barWidth, heightMult, gap, color, roundness } = this.settings;

        const centerX = cWidth / 2;
        const centerY = cHeight / 2;

        const totalWidth = barCount * (barWidth + gap) - gap;
        const startX = centerX - (totalWidth / 2);

        this.ctx.fillStyle = color;

        // Use a safe chunk of the spectrum (0 to ~60%)
        const safeStartIndex = 2;
        const usefulLength = Math.floor(dataArray.length * 0.6);

        // Mirror Layout: Bass in Center
        const middleBar = (barCount - 1) / 2;

        for (let i = 0; i < barCount; i++) {
            // Distance from center (0 = center, 1 = edge)
            const dist = Math.abs(i - middleBar) / (barCount / 2);

            // Map freq: Bass (low index) -> Center (dist 0)
            const freqIdx = Math.floor(safeStartIndex + dist * usefulLength);

            // Sample a small window
            const windowSize = Math.floor(usefulLength / barCount) || 1;
            let maxVal = 5;

            for (let w = 0; w < windowSize; w++) {
                const idx = freqIdx + w;
                if (idx < dataArray.length) {
                    if (dataArray[idx] > maxVal) maxVal = dataArray[idx];
                }
            }

            // Power curve
            const scale = Math.max(0, maxVal) / 255;
            const boosted = Math.pow(scale, 1.2) * 255;

            let height = Math.max(boosted * heightMult * 1.5, 10);

            const x = startX + i * (barWidth + gap);
            const y = centerY - (height / 2);

            this.ctx.beginPath();
            if (this.ctx.roundRect) {
                this.ctx.roundRect(x, y, barWidth, height, roundness);
            } else {
                this.ctx.rect(x, y, barWidth, height);
            }
            this.ctx.fill();
        }
    }
}

// Polyfill for roundRect
if (!CanvasRenderingContext2D.prototype.roundRect) {
    CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
        if (w < 2 * r) r = w / 2;
        if (h < 2 * r) r = h / 2;
        this.beginPath();
        this.moveTo(x + r, y);
        this.arcTo(x + w, y, x + w, y + h, r);
        this.arcTo(x + w, y + h, x, y + h, r);
        this.arcTo(x, y + h, x, y, r);
        this.arcTo(x, y, x + w, y, r);
        this.closePath();
        return this;
    };
}

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    new AudioVisualizer();
});
