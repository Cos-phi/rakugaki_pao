'use strict';

function setupPaletteCamera({ root, localize, apply, camera, capture, extractColors, hexToOklab }) {
    const get = id => root.getElementById(id);
    const video = get('cameraVideo');
    const still = get('cameraStill');
    const panel = get('cameraPanel');
    const strip = get('cameraColors');
    const cancel = get('cameraCancel');
    const shot = get('cameraShot');
    const confirm = get('cameraConfirm');
    const sample = document.createElement('canvas');
    sample.width = sample.height = 128;
    const ctx = sample.getContext('2d', { willReadFrequently: true });
    let session = 0;
    let timer;
    let colors = [];

    camera.title = localize('カメラから配色を作る', 'Create palette with camera');
    camera.setAttribute('aria-label', camera.title);
    cancel.textContent = localize('キャンセル', 'Cancel');
    confirm.textContent = localize('決定', 'Use colors');
    video.setAttribute('aria-label', localize('カメラ映像', 'Camera preview'));
    still.setAttribute('aria-label', localize('撮影した写真', 'Captured photo'));

    function stop(stream) {
        stream?.getTracks().forEach(track => track.stop());
    }

    function close() {
        if (panel.hidden) return;
        session++;
        clearInterval(timer);
        stop(video.srcObject);
        video.srcObject = null;
        still.getContext('2d').clearRect(0, 0, still.width, still.height);
        ctx.clearRect(0, 0, sample.width, sample.height);
        panel.hidden = video.hidden = still.hidden = true;
        get('previewCanvas').hidden = false;
        get('app').classList.remove('camera-active');
        get('paletteSetListContainer').inert = false;
        colors = [];
        strip.replaceChildren();
        camera.focus({ preventScroll: true });
    }

    // object-fit: cover と同じ中央の正方形を解析・撮影する。
    function drawFrame(context) {
        const w = video.videoWidth, h = video.videoHeight;
        const size = Math.min(w, h);
        context.drawImage(video, (w-size)/2, (h-size)/2, size, size,
            0, 0, context.canvas.width, context.canvas.height);
    }

    // 抽出順位が入れ替わっても、前回の色に近い候補を同じ位置に置く。
    function matchColors(next) {
        const candidates = next.map(color => ({ color, lab: hexToOklab(color) }));
        const ordered = [];
        for (const previous of colors) {
            if (!candidates.length) break;
            const lab = hexToOklab(previous);
            const distance = c => Math.hypot(...c.lab.map((v, i) => v - lab[i]));
            const best = candidates.reduce((a, b) => distance(a) <= distance(b) ? a : b);
            ordered.push(best.color);
            candidates.splice(candidates.indexOf(best), 1);
        }
        return ordered.concat(candidates.map(c => c.color));
    }

    function update() {
        if (video.readyState < 2 || !video.videoWidth || !video.videoHeight) return;
        drawFrame(ctx);
        colors = matchColors(extractColors(ctx.getImageData(0, 0, sample.width, sample.height).data));
        shot.disabled = colors.length < 2;
        if (shot.disabled) {
            strip.textContent = localize('黒ペンや背景と区別できる色を2色以上映してください。',
                'Include at least two colors distinct from the pen and background.');
            return;
        }
        if (strip.childElementCount !== colors.length) {
            strip.replaceChildren(...colors.map(() => document.createElement('span')));
        }
        colors.forEach((color, i) => strip.children[i].style.backgroundColor = color);
    }

    function live() {
        panel.classList.remove('frozen');
        still.hidden = confirm.hidden = true;
        video.hidden = false;
        shot.disabled = true;
        shot.textContent = localize('撮影', 'Capture');
        update();
        timer = setInterval(update, 250);
    }

    camera.addEventListener('click', async () => {
        if (!navigator.mediaDevices?.getUserMedia) {
            capture.click();
            return;
        }
        const id = ++session;
        get('app').classList.add('camera-active');
        get('paletteSetListContainer').inert = true;
        get('previewCanvas').hidden = confirm.hidden = shot.disabled = true;
        video.hidden = panel.hidden = false;
        shot.textContent = localize('撮影', 'Capture');
        strip.textContent = localize('カメラを起動中…', 'Starting camera…');
        cancel.focus({ preventScroll: true });
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: { ideal: 'environment' } }, audio: false
            });
            if (id !== session) return stop(stream);
            video.srcObject = stream;
            stream.getVideoTracks()[0].addEventListener('ended', () => {
                if (id === session) close();
            });
            await video.play();
            if (id === session) live();
        } catch (error) {
            if (id !== session) return;
            close();
            if (error.name === 'NotAllowedError') {
                alert(localize('カメラの使用を許可するか、画像読み込みをご利用ください。',
                    'Allow camera access or import an image instead.'));
            } else {
                alert(localize('カメラを起動できませんでした。画像読み込みをご利用ください。',
                    'Camera unavailable. Please import an image instead.'));
            }
        }
    });
    shot.addEventListener('click', () => {
        if (!still.hidden) return live();
        if (video.readyState < 2) return;
        drawFrame(still.getContext('2d'));
        clearInterval(timer);
        panel.classList.add('frozen');
        video.hidden = true;
        still.hidden = confirm.hidden = false;
        shot.textContent = localize('撮り直す', 'Retake');
    });
    confirm.addEventListener('click', () => {
        // close() が静止画を消去する前にプレビューへ転写する。
        try {
            apply({ colors }, still);
        } finally {
            close();
        }
    });
    cancel.addEventListener('click', close);
    root.addEventListener('keydown', event => {
        if (!panel.hidden && event.key === 'Escape' && !event.isComposing) {
            event.stopImmediatePropagation();
            close();
        }
    }, true);
    root.host.addEventListener('paletteclose', close);
    window.addEventListener('pagehide', close);
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) close();
    });
}
