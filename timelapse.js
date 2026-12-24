const createTimelapse = (() => {
    'use strict';

    // 本体と共有するのは合成画像、描画情報、翻訳、共通ダイアログの操作のみ。
    function createTimelapse({
        getCanvas, getElapsedTimeSec, formatDrawingStatusLabel,
        makeDrawingFileStem, currentTranslations, closeDialog, onError
    }) {
        const timelapseDialogModal = document.getElementById('timelapse-dialog-modal');
        const closeTimelapseDialogButton = document.getElementById('close-timelapse-dialog-button');
        const timelapsePreviewCanvas = document.getElementById('timelapse-preview-canvas');
        const timelapseEstimatedDurationLabel = document.getElementById('timelapse-estimated-duration');
        const timelapseFpsSelect = document.getElementById('timelapse-fps-select');
        const timelapseExportButton = document.getElementById('timelapse-export-button');
        const timelapseProgressLine = document.getElementById('timelapse-progress-line');
        const timelapseProgressBar = document.getElementById('timelapse-progress-bar');
        const storage = createFrameStore();
        const video = createVideoExporter(formatDrawingStatusLabel);
        let timelapseFrameCount = 0;

        const bgmToggle = document.getElementById('bgm-toggle');
        let bgmEnabled = false;
        const mood = document.getElementById('bgm-mood');
        const details = document.getElementById('bgm-details');
        const character = document.getElementById('bgm-character');
        const key = document.getElementById('bgm-key');
        const seed = document.getElementById('bgm-seed');
        const random = document.getElementById('bgm-random');
        const controls = [timelapseFpsSelect, mood, character, key, seed, random];
        let recording = null;
        let result = null;

        function randomizeSeed() {
            const next = 100000 + Math.floor(Math.random() * 900000);
            seed.value = next === Number(seed.value) ? (next === 999999 ? 100000 : next + 1) : next;
        }

        function changeRandomly(select) {
            const choices = select.length;
            const offset = 1 + Math.floor(Math.random() * (choices - 1));
            select.selectedIndex = (select.selectedIndex + offset) % choices;
        }

        function initialize() {
            const labels = currentTranslations.bgmLabels;
            mood.setAttribute('aria-label', labels[3]);
            bgmToggle.addEventListener('click', () => {
                bgmEnabled = !bgmEnabled;
                discard();
            });
            character.setAttribute('aria-label', labels[0]);
            key.setAttribute('aria-label', labels[1]);
            random.title = labels[2];
            random.setAttribute('aria-label', labels[2]);
            ['soft','playful','ambient','retro','bittersweet','sparkle','quirky','japanese','jazz','rush'].forEach((value, i) =>
                mood.add(new Option(currentTranslations.bgmMoods[i], value)));
            ['bouncy','rolling','sparse','floaty'].forEach((value, i) =>
                character.add(new Option(currentTranslations.bgmCharacters[i], value)));
            for (const value of ['C','G','F','D','Am','Dm','Em']) {
                key.add(new Option(value, value));
            }
            character.selectedIndex = Math.floor(Math.random() * character.length);
            key.selectedIndex = Math.floor(Math.random() * key.length);
            randomizeSeed();
            random.addEventListener('click', () => {
                changeRandomly(mood);
                changeRandomly(character);
                changeRandomly(key);
                randomizeSeed();
                discard();
            });
            for (const control of [timelapseFpsSelect, mood, character, key, seed]) {
                control.addEventListener(control === seed ? 'input' : 'change', discard);
            }
            discard();
            closeTimelapseDialogButton.addEventListener('click', closeDialog);
            timelapseFpsSelect.addEventListener('change', updateTimelapseEstimatedDuration);
            timelapseExportButton.addEventListener('click', exportTimelapseVideoDialog);
            enqueue(refreshCount);
            return pending;
        }

        async function refreshCount() {
            timelapseFrameCount = await storage.count();
            updateTimelapseEstimatedDuration();
        }

        // 画像化は一筆ごとにすぐ開始し、保存とクリアだけを呼び出し順に実行する。
        let pending = Promise.resolve();
        function enqueue(operation) {
            pending = pending.then(operation).catch(onError);
        }

        function capture() {
            const elapsedTimeSec = getElapsedTimeSec();
            const image = encodeFrame(getCanvas()).catch(onError);
            enqueue(async () => {
                const blob = await image;
                if (!blob) return;
                await storage.add(blob, elapsedTimeSec, timelapseFrameCount + 1);
                timelapseFrameCount++;
                updateTimelapseEstimatedDuration();
            });
        }

        async function encodeFrame(canvas) {
            const blob = await canvasToBlob(canvas, 'image/webp', 1.0)
                || await canvasToBlob(canvas, 'image/png');
            if (!blob) throw new Error('Cannot encode timelapse frame');
            return blob;
        }

        function canvasToBlob(canvas, type, quality){
            return new Promise(resolve => canvas.toBlob(resolve, type, quality));
        }

        function clear() {
            enqueue(async () => {
                await storage.clear();
                timelapseFrameCount = 0;
                updateTimelapseEstimatedDuration();
            });
        }

        // プレビューと出力設定
        async function open() {
            await pending;
            await refreshCount();
            const combinedCanvas = getCanvas();
            // Draw the current combined canvas to the preview canvas with details
            const previewCtx = timelapsePreviewCanvas.getContext('2d');
            previewCtx.clearRect(0, 0, timelapsePreviewCanvas.width, timelapsePreviewCanvas.height);
            const bitmap = await createImageBitmap(combinedCanvas);
            video.drawPreview(previewCtx, bitmap, timelapseFrameCount, getElapsedTimeSec());
            bitmap.close();
            timelapseExportButton.disabled = timelapseFrameCount === 0;
            timelapseDialogModal.style.display = 'block';
        }

        function parseTimelapseExportMode(){
            const value = timelapseFpsSelect.value;
            if (value === '30fps') return { mode: '30fps' };
            return { mode: 'duration', durationSec: Number(value.replace('sec', '')) };
        }

        function formatTimeLabel(seconds){
            const totalSeconds = Math.max(0, Math.round(seconds));
            const minutes = Math.floor(totalSeconds / 60);
            const secs = totalSeconds % 60;
            return `${minutes}:${String(secs).padStart(2, '0')}`;
        }

        function formatFpsLabel(fps){
            if (fps <= 0) return '0 fps';
            const rounded = Math.round(fps);
            if (Math.abs(fps - rounded) < 0.05) {
                return `${rounded} fps`;
            }
            return `${fps.toFixed(1)} fps`;
        }

        function updateTimelapseEstimatedDuration(){
            const mode = parseTimelapseExportMode();
            if (timelapseFrameCount === 0) {
                timelapseEstimatedDurationLabel.textContent = '0:00';
                return;
            }
            if (mode.mode === '30fps') {
                const mainDuration = timelapseFrameCount / 30;
                const totalSeconds = mainDuration + TIMELAPSE_EXPORT_OVERHEAD_SECONDS;
                timelapseEstimatedDurationLabel.textContent = formatTimeLabel(totalSeconds);
                return;
            }
            const targetSeconds = mode.durationSec;
            const mainDuration = Math.max(0, targetSeconds - TIMELAPSE_EXPORT_OVERHEAD_SECONDS);
            if (mainDuration <= 0) {
                timelapseEstimatedDurationLabel.textContent = '30fps';
                return;
            }
            const requiredFps = timelapseFrameCount / mainDuration;
            if (requiredFps <= 30) {
                timelapseEstimatedDurationLabel.textContent = formatFpsLabel(requiredFps);
                return;
            }
            const keptFrames = Math.max(1, Math.round(30 * mainDuration));
            const ratio = `${timelapseFrameCount}->${keptFrames}`;
            timelapseEstimatedDurationLabel.textContent = `30 fps (${ratio})`;
        }

        function updateControls(preparing = false) {
            const busy = !!recording;
            const fixedFps = timelapseFpsSelect.value === '30fps';
            if (fixedFps) bgmEnabled = false;
            bgmToggle.textContent = bgmEnabled ? '♫ ON' : '♫ OFF';
            bgmToggle.setAttribute('aria-pressed', String(bgmEnabled));
            details.hidden = !bgmEnabled;
            for (const control of controls) control.disabled = busy;
            bgmToggle.disabled = busy || fixedFps;
            timelapseProgressLine.style.visibility = busy ? 'visible' : 'hidden';
            timelapseExportButton.disabled = busy || !!result?.saving || !timelapseFrameCount;
            timelapseExportButton.textContent = preparing ? currentTranslations.exportTimelapseButtonLabelPreparing
                : busy ? currentTranslations.exportTimelapseButtonLabelGenerating
                : result?.status === 'saved' ? currentTranslations.videoSaved
                : result?.status === 'downloadRequested' ? currentTranslations.downloadAgain
                : result ? currentTranslations.saveVideo : currentTranslations.exportTimelapseButtonLabel;
            timelapseExportButton.title = result ? currentTranslations.saveVideo : currentTranslations.exportTimelapseButton;
            if (result) timelapseExportButton.dataset.saveState = result.status;
            else delete timelapseExportButton.dataset.saveState;
        }

        function discard() {
            recording?.abort();
            recording = null;
            result = null;
            updateControls();
        }

        async function exportTimelapseVideoDialog(){
            if (recording || result?.saving) return;
            if (result) {
                // 閉じるか設定を変えるまでは同じ動画を再保存できるようにする。
                const videoResult = result;
                videoResult.saving = true;
                updateControls();
                try {
                    const status = await FileSave.saveBlob(videoResult.blob, videoResult.filename);
                    if (status && videoResult.status !== 'saved') videoResult.status = status;
                } finally {
                    videoResult.saving = false;
                    if (result === videoResult) updateControls();
                }
                return;
            }
            if (bgmEnabled && !seed.reportValidity()) return;
            const settings = bgmEnabled ? {
                mood: mood.value, character: character.value, key: key.value, seed: Number(seed.value)
            } : null;
            const mode = parseTimelapseExportMode();
            const job = recording = new AbortController();
            const { signal } = job;
            timelapseProgressBar.value = 0;
            let preparing = !!settings;
            updateControls(preparing);
            let audio;
            try {
                // Unlock playback during the button gesture, before IndexedDB or synthesis.
                if (settings) {
                    audio = new (window.AudioContext || window.webkitAudioContext)();
                    signal.addEventListener('abort', () => audio.close(), { once: true });
                    await audio.resume();
                }
                const frames = await storage.all();
                signal.throwIfAborted();
                if (!frames.length) throw new Error("No frames available");
                const exportFrames = video.prepare(frames, mode);
                const duration = mode.durationSec ?? frames.length / 30 + TIMELAPSE_EXPORT_OVERHEAD_SECONDS;
                const drawingEnd = duration - 2.5;
                // 暗転の中央で完成絵への切り替えと最後の和音を同時に始める。
                const timeline = { duration, drawingStart: 1, drawingEnd, finalStart: drawingEnd + 0.25 };
                const music = settings ? await renderTimelapseBgm(settings, timeline) : null;
                signal.throwIfAborted();
                const blob = await video.exportVideo(exportFrames, getCanvas(), frames.length,
                    progress => {
                        if (signal.aborted) return;
                        if (preparing) {
                            preparing = false;
                            updateControls();
                        }
                        timelapseProgressBar.value = progress;
                    },
                    timelapsePreviewCanvas, timeline, audio, music, signal);
                signal.throwIfAborted();
                if (!blob.size) throw new Error('Empty recording');
                const suffix = settings ? `_${settings.mood}-${settings.character}-${settings.key}-${duration}s-${settings.seed}` : '';
                result = { blob, filename: makeTimelapseFileName(blob.type, suffix), status: 'ready' };
            } catch (e) {
                if (!signal.aborted) {
                    console.error(e);
                    alert('Failed to export timelapse.');
                }
            } finally {
                if (audio && audio.state !== 'closed') audio.close();
                if (recording === job) {
                    recording = null;
                    updateControls();
                }
            }
        }

        function makeTimelapseFileName(mimeType, suffix){
            const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
            return `${makeDrawingFileStem('_timelapse')}${suffix}.${ext}`;
        }

        return { initialize, capture, clear, open, discard };
    }

    // 保存形式は従来の IndexedDB v1 と共通。読み出し順は自動採番の主キー順。
    function createFrameStore() {
        let connection;
        function open() {
            if (!connection) connection = new Promise((resolve, reject) => {
                const request = window.indexedDB.open('rakugaki_pao_timelapse', 1);
                request.onupgradeneeded = () => {
                    const db = request.result;
                    if (!db.objectStoreNames.contains('frames')) {
                        const store = db.createObjectStore('frames', { keyPath: 'id', autoIncrement: true });
                        store.createIndex('timestamp', 'timestamp');
                    }
                };
                request.onsuccess = () => resolve(request.result);
                request.onerror = () => reject(request.error);
            });
            return connection;
        }

        async function run(mode, operation) {
            const db = await open();
            return new Promise((resolve, reject) => {
                const tx = db.transaction('frames', mode);
                const request = operation(tx.objectStore('frames'));
                tx.oncomplete = () => resolve(request.result);
                tx.onabort = () => reject(tx.error);
            });
        }

        return {
            count: () => run('readonly', store => store.count()),
            all: () => run('readonly', store => store.getAll()),
            clear: () => run('readwrite', store => store.clear()),
            add: (blob, elapsedTimeSec, frameNumber) => run('readwrite', store =>
                store.add({ blob, elapsedTimeSec, timestamp: Date.now(), frameNumber }))
        };
    }

    // 動画生成は保存先やダイアログの要素に依存させない。
    const TIMELAPSE_EXPORT_OVERHEAD_SECONDS = 0.5 + 0.25 * 4 + 2.0;

    function createVideoExporter(formatDrawingStatusLabel) {
        function selectFramesEvenly(frames, count){
            if (count >= frames.length) return frames.slice();
            if (count <= 1) return [frames[0]];
            const step = (frames.length - 1) / (count - 1);
            const selected = [];
            for (let i = 0; i < count; i++) {
                const index = Math.round(i * step);
                selected.push(frames[index]);
            }
            return selected;
        }

        function prepareTimelapseExportFrames(frames, mode){
            if (mode.mode === '30fps') return frames;
            const limit = Math.round(30 * (mode.durationSec - TIMELAPSE_EXPORT_OVERHEAD_SECONDS));
            return frames.length <= limit ? frames : selectFramesEvenly(frames, limit);
        }

        async function exportTimelapseVideo(frames, combinedCanvas, frameCount, onProgress,
            previewCanvas, timeline, audio, music, signal) {
            const canvas = document.createElement('canvas');
            canvas.width = combinedCanvas.width;
            canvas.height = 960;
            const ctx = canvas.getContext('2d');
            const preview = previewCanvas.getContext('2d');
            const { duration, drawingStart, drawingEnd, finalStart } = timeline;
            const finalBitmap = await createImageBitmap(combinedCanvas);
            const stream = canvas.captureStream(30);
            const cache = new Map();
            let silent, recorder, source;
            const stop = () => {
                if (recorder?.state === 'recording') recorder.stop();
                stream.getTracks().forEach(track => track.stop());
            };

            // Keep only the current drawing and a short look-ahead in memory.
            function bitmapAt(index) {
                if (!cache.has(index)) {
                    cache.set(index, createImageBitmap(frames[index].blob).catch(() => finalBitmap));
                }
                return cache.get(index);
            }
            function releaseBefore(index) {
                for (const [i, pending] of cache) {
                    if (i >= index) continue;
                    pending.then(bitmap => { if (bitmap !== finalBitmap) bitmap.close(); });
                    cache.delete(i);
                }
            }

            try {
                signal.throwIfAborted();
                signal.addEventListener('abort', stop, { once: true });
                if (music) {
                    const destination = audio.createMediaStreamDestination();
                    source = audio.createBufferSource();
                    source.buffer = music;
                    source.connect(destination);
                    source.connect(audio.destination);
                    stream.addTrack(destination.stream.getAudioTracks()[0]);
                } else {
                    silent = createSilentAudioTrack();
                    if (silent) stream.addTrack(silent.track);
                }
                const mimeType = getExportMimeType();
                recorder = new MediaRecorder(stream, { mimeType });
                const chunks = [];
                let failure;
                const finished = new Promise(resolve => {
                    recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
                    recorder.onerror = e => { failure = e.error || new Error('MediaRecorder error'); resolve(); };
                    recorder.onstop = resolve;
                });
                await bitmapAt(0);
                signal.throwIfAborted();
                const last = frames[frames.length - 1];
                const clock = audio ? () => audio.currentTime : () => performance.now() / 1000;
                recorder.start(1000);
                const start = clock();
                source?.start(start);
                // Sample the shared clock on every tick. Slow decodes must not extend the film.
                for (let tick = 0; tick < duration * 30; tick++) {
                    signal.throwIfAborted();
                    if (failure) throw failure;
                    if (audio && audio.state !== 'running') throw new Error('Audio interrupted');
                    const elapsed = clock() - start;
                    if (elapsed >= duration) break;
                    tick = Math.max(tick, Math.floor(elapsed * 30));
                    const t = tick / 30;
                    const drawing = t >= drawingStart - 0.25 && t < finalStart;
                    let bitmap = finalBitmap, number = frameCount, seconds = last.elapsedTimeSec;
                    if (drawing) {
                        const fraction = (t - drawingStart) / (drawingEnd - drawingStart);
                        const index = Math.min(frames.length - 1, Math.max(0, Math.floor(fraction * frames.length + 1e-7)));
                        releaseBefore(index);
                        for (let i = index; i < Math.min(index + 3, frames.length); i++) bitmapAt(i);
                        bitmap = await bitmapAt(index);
                        signal.throwIfAborted();
                        number = frames[index].frameNumber ?? frames[index].id ?? index + 1;
                        seconds = frames[index].elapsedTimeSec;
                    }
                    const fadeCenter = t < drawingStart ? drawingStart - 0.25 : finalStart;
                    const alpha = Math.min(1, Math.abs(t - fadeCenter) / 0.25);
                    const gray = Math.round(240 * alpha);
                    const background = t < drawingEnd ? '#F0F0F0' : `rgb(${gray}, ${gray}, ${gray})`;
                    drawExportFrame(ctx, bitmap, canvas.width, canvas.height, number, seconds, alpha, background);
                    drawPreviewFrameWithDetails(preview, bitmap, number, seconds, alpha, background);
                    onProgress(100 * t / duration);
                    await preciseSleep(1000 * (start + (tick + 1) / 30 - clock()));
                }
                signal.throwIfAborted();
                recorder.stop();
                await finished;
                if (failure) throw failure;
                return new Blob(chunks, { type: mimeType });
            } finally {
                signal.removeEventListener('abort', stop);
                stop();
                silent?.cleanup();
                releaseBefore(Infinity);
                finalBitmap.close();
            }
        }

        function getExportMimeType(){
            const candidates = [
                'video/mp4;codecs=avc1.42E01F,mp4a.40.2',
                'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
                'video/mp4;codecs=avc1,mp4a.40.2',
                'video/mp4',
                'video/webm;codecs=vp9,opus',
                'video/webm;codecs=vp9',
                'video/webm'
            ];
            for (const type of candidates) {
                if (MediaRecorder.isTypeSupported(type)) return type;
            }
            throw new Error('No supported export mime type');
        }

        function createSilentAudioTrack(){
            const AudioContextClass = window.AudioContext || window.webkitAudioContext;
            if (!AudioContextClass) return null;
            const audioContext = new AudioContextClass();
            const destination = audioContext.createMediaStreamDestination();
            const constantSource = audioContext.createConstantSource();
            const gainNode = audioContext.createGain();
            gainNode.gain.value = 0;
            constantSource.connect(gainNode).connect(destination);
            constantSource.start();
            const track = destination.stream.getAudioTracks()[0];
            return {
                track,
                cleanup(){
                    try { constantSource.stop(); } catch (e) {}
                    try { constantSource.disconnect(); } catch (e) {}
                    try { gainNode.disconnect(); } catch (e) {}
                    try { track.stop(); } catch (e) {}
                    try { audioContext.close(); } catch (e) {}
                }
            };
        }

        function drawExportFrame(ctx, bitmap, width, height, frameCount, elapsedTimeSec, alpha = 1, background = '#F0F0F0'){
            ctx.save();
            ctx.globalAlpha = 1;
            ctx.fillStyle = background;
            ctx.fillRect(0, 0, width, height);
            ctx.globalAlpha = alpha;
            const canvasTop = 120;
            ctx.drawImage(bitmap, 0, canvasTop, bitmap.width, bitmap.height);
            drawExportTopText(ctx, width, canvasTop, frameCount, elapsedTimeSec);
            drawExportBottomText(ctx, width, canvasTop + bitmap.height + 48);
            ctx.restore();
        }

        function drawExportTopText(ctx, width, topHeight, frameCount, elapsedTimeSec){
            ctx.save();
            ctx.font = '24px "Yu Gothic UI", sans-serif';
            ctx.fillStyle = '#AAAAAA';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'bottom';
            const topText = formatDrawingStatusLabel(frameCount, elapsedTimeSec);
            ctx.fillText(topText, width/2, topHeight - 16);
            ctx.restore();
        }

        function drawExportBottomText(ctx, width, baseline){
            ctx.save();
            ctx.fillStyle = '#AAAAAA';
            ctx.font = '28px "Yu Gothic UI", sans-serif';
            ctx.textBaseline = 'alphabetic';
            const text = '#rakugaki_pao';
            const letterSpacing = 6;
            const totalWidth = ctx.measureText(text).width + letterSpacing * (text.length - 1);
            let x = width/2 - totalWidth/2;
            for (const char of text) {
                ctx.fillText(char, x, baseline);
                x += ctx.measureText(char).width + letterSpacing;
            }
            ctx.restore();
        }

        function drawPreviewFrameWithDetails(ctx, bitmap, frameCount, elapsedTimeSec, alpha = 1, background = '#F0F0F0'){
            if (!ctx || !bitmap) return;

            const width = ctx.canvas.width;   // 360
            const height = ctx.canvas.height; // 480
            const scale = width / 720;        // 0.5

            ctx.save();
            ctx.globalAlpha = 1;
            ctx.fillStyle = background;
            ctx.fillRect(0, 0, width, height);

            ctx.globalAlpha = alpha;

            // スケーリングして画像を描画
            const canvasTop = (height - 720 * scale) / 2;     // 60
            const canvasSize = 720 * scale;                    // 360
            ctx.drawImage(bitmap, 0, canvasTop, canvasSize, canvasSize);

            // テキスト描画
            drawPreviewTopText(ctx, width, canvasTop, frameCount, elapsedTimeSec, scale);
            drawPreviewBottomText(ctx, width, canvasTop + canvasSize + 60 * scale, scale);

            ctx.restore();
        }

        function drawPreviewTopText(ctx, width, topHeight, frameCount, elapsedTimeSec, scale){
            ctx.save();
            ctx.font = `${Math.round(24 * scale)}px "Yu Gothic UI", sans-serif`;
            ctx.fillStyle = '#AAAAAA';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'bottom';
            const topText = formatDrawingStatusLabel(frameCount, elapsedTimeSec);
            ctx.fillText(topText, width/2, topHeight - 16 * scale);
            ctx.restore();
        }

        function drawPreviewBottomText(ctx, width, baseline, scale){
            ctx.save();
            ctx.fillStyle = '#AAAAAA';
            ctx.font = `${Math.round(28 * scale)}px "Yu Gothic UI", sans-serif`;
            ctx.textBaseline = 'alphabetic';
            const text = '#rakugaki_pao';
            const letterSpacing = 6 * scale;
            const totalWidth = ctx.measureText(text).width + letterSpacing * (text.length - 1);
            let x = width/2 - totalWidth/2;
            for (const char of text) {
                ctx.fillText(char, x, baseline);
                x += ctx.measureText(char).width + letterSpacing;
            }
            ctx.restore();
        }

        // 精度の高い待機: 長めは setTimeout、短い残り時間は requestAnimationFrame で合わせる
        function preciseSleep(ms){
            const target = performance.now() + ms;
            return new Promise(resolve => {
                function loop(){
                    const now = performance.now();
                    if (now >= target) return resolve();
                    const remaining = target - now;
                    if (remaining > 16) {
                        // 少し手前でセットタイムアウトに戻す
                        setTimeout(loop, Math.max(0, remaining - 8));
                    } else {
                        requestAnimationFrame(loop);
                    }
                }
                loop();
            });
        }

        return {
            prepare: prepareTimelapseExportFrames,
            drawPreview: drawPreviewFrameWithDetails,
            exportVideo: exportTimelapseVideo
        };
    }

    return createTimelapse;
})();
