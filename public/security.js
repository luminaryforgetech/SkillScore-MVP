class CameraManager {
    constructor() {
        this.stream = null;
        this.videoElement = null;
        this.isActive = false;
    }

    async start() {
        if (this.isActive) return;
        try {
            this.stream = await navigator.mediaDevices.getUserMedia({ video: true });
            this.createVideoElement();
            this.isActive = true;
        } catch (err) {
            console.error("Camera access denied:", err);
            alert("Secure Assessment Violation: Camera access is mandatory. The test cannot proceed.");
            window.location.href = 'index.html';
        }
    }

    createVideoElement() {
        if (document.getElementById('secure-camera-pip')) return;

        const video = document.createElement('video');
        video.id = 'secure-camera-pip';
        video.autoplay = true;
        video.muted = true;
        video.playsInline = true;

        // PiP Styles
        Object.assign(video.style, {
            position: 'fixed',
            bottom: '24px',
            right: '24px',
            width: '160px',
            height: '120px',
            borderRadius: '12px',
            border: '2px solid #DFFF00',
            zIndex: '9999',
            boxShadow: '0 10px 30px rgba(0,0,0,0.5)',
            objectFit: 'cover',
            transform: 'scaleX(-1)', // Mirror
            backgroundColor: '#000'
        });

        document.body.appendChild(video);
        if (this.stream) {
            video.srcObject = this.stream;
        }
        this.videoElement = video;
    }

    stop() {
        if (this.stream) {
            this.stream.getTracks().forEach(track => track.stop());
        }
        if (this.videoElement) {
            this.videoElement.remove();
        }
        this.isActive = false;
        this.stream = null;
    }
}

class SecuritySystem {
    constructor(onViolation) {
        this.onViolation = onViolation;
        this.active = false;
    }

    start() {
        this.active = true;
        this.startTime = Date.now();
        document.addEventListener('fullscreenchange', this.handleFullscreen);
        document.addEventListener('visibilitychange', this.handleVisibility);
        document.addEventListener('contextmenu', this.preventDefault);
        document.addEventListener('copy', this.preventDefault);
        document.addEventListener('paste', this.preventDefault);
        // document.addEventListener('keydown', this.handleKeys); // Optional: Block Alt+Tab detection? Hard to do perfectly.
    }

    stop() {
        this.active = false;
        document.removeEventListener('fullscreenchange', this.handleFullscreen);
        document.removeEventListener('visibilitychange', this.handleVisibility);
        document.removeEventListener('contextmenu', this.preventDefault);
        document.removeEventListener('copy', this.preventDefault);
        document.removeEventListener('paste', this.preventDefault);
    }

    handleFullscreen = () => {
        if (!this.active) return;

        // Give 3 seconds head-start for fullscreen transition
        if (Date.now() - this.startTime < 3000) return;

        if (!document.fullscreenElement) {
            this.onViolation("Exited Fullscreen Mode");
        }
    };

    handleVisibility = () => {
        if (this.active && document.hidden) {
            this.onViolation("Switched Tabs / Window Lost Focus");
        }
    };

    preventDefault = (e) => {
        e.preventDefault();
        return false;
    };
}

class VerificationManager {
    constructor(cameraManager, onSuccess, onFail) {
        this.cameraManager = cameraManager;
        this.onSuccess = onSuccess;
        this.onFail = onFail;
        this.canvas = document.createElement('canvas'); // Hidden canvas
    }

    async verify() {
        if (!this.cameraManager.isActive || !this.cameraManager.stream) {
            this.onFail("Camera stream lost during verification.");
            return;
        }

        // CREATE MODAL
        const modal = document.createElement('div');
        modal.id = 'verification-modal';
        modal.className = 'fixed inset-0 z-[10000] bg-black/95 flex flex-col items-center justify-center p-4 animate-pop-in';
        modal.innerHTML = `
            <div class="text-center w-full max-w-md">
                <div class="inline-flex items-center gap-2 px-3 py-1 bg-white/10 rounded-full border border-white/20 text-lime font-mono text-sm mb-6">
                    <span class="w-2 h-2 bg-lime rounded-full animate-pulse"></span>
                    LIVENESS CHECK
                </div>
                <h2 class="text-3xl font-bold font-display text-white mb-2">Human Verification</h2>
                <p class="text-white/50 mb-8">Please wave your hand or move your head to confirm you are present.</p>
                
                <div class="relative w-64 h-64 mx-auto rounded-2xl overflow-hidden border-4 border-white/10 shadow-2xl bg-black">
                     <video id="verify-preview" autoplay playsinline muted class="w-full h-full object-cover transform scale-x-[-1]"></video>
                     <div class="absolute inset-0 border-[3px] border-dashed border-lime/30 rounded-2xl"></div>
                </div>

                <div class="mt-8 mx-auto w-64">
                    <div class="h-1 w-full bg-white/10 rounded-full overflow-hidden">
                        <div id="verify-timer-bar" class="h-full bg-lime w-full"></div>
                    </div>
                    <p class="text-xs text-white/30 mt-2 font-mono">VERIFYING...</p>
                </div>
            </div>
        `;
        document.body.appendChild(modal);

        const vid = modal.querySelector('#verify-preview');
        vid.srcObject = this.cameraManager.stream;

        // START CHECK PROCESS
        // We will give the user 2.5 seconds.
        // We capture frame at 0.5s and frame at 2.0s

        // Disable Fullscreen check temporarily? No, overlay should be in fullscreen.

        // Animation
        requestAnimationFrame(() => {
            const bar = document.getElementById('verify-timer-bar');
            if (bar) {
                bar.style.transition = 'width 2s linear';
                bar.style.width = '0%';
            }
        });

        await new Promise(r => setTimeout(r, 500)); // Wait for render

        const ctx = this.canvas.getContext('2d');
        this.canvas.width = 320;
        this.canvas.height = 240;

        const capture = () => {
            ctx.drawImage(vid, 0, 0, 320, 240);
            return ctx.getImageData(0, 0, 320, 240);
        };

        const frame1 = capture();

        setTimeout(() => {
            const frame2 = capture();
            const diff = this.calculateDiff(frame1, frame2);

            // Cleanup
            const m = document.getElementById('verification-modal');
            if (m) m.remove();

            // Threshold
            // If user waves hand, diff should be significant.
            // If static image/fake, diff is near 0.
            console.log("Verification Diff Score:", diff);

            if (diff > 25) { // Threshold adjusted for robust liveness
                this.onSuccess();
            } else {
                this.onFail("Liveness Check Failed: No motion detected.");
            }

        }, 1500); // 1.5s interval for motion
    }

    calculateDiff(img1, img2) {
        let diff = 0;
        const data1 = img1.data;
        const data2 = img2.data;
        // Check every 4th pixel for speed
        for (let i = 0; i < data1.length; i += 16) {
            diff += Math.abs(data1[i] - data2[i]); // R
            diff += Math.abs(data1[i + 1] - data2[i + 1]); // G
            diff += Math.abs(data1[i + 2] - data2[i + 2]); // B
        }
        return diff / (data1.length / 16);
    }
}

// Attach to window
window.TestSecurity = {
    CameraManager,
    SecuritySystem,
    VerificationManager
};
