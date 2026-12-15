const createTimelapse = (() => {
    'use strict';

    // 本体と共有するのは合成画像、描画情報、翻訳、共通ダイアログの操作のみ。
    function createTimelapse({
        getCanvas, getElapsedTimeSec, formatDrawingStatusLabel,
        getDrawingStatusTextForFilename, currentTranslations, closeDialog, onError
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

        function initialize() {
            timelapseExportButton.title = currentTranslations.exportTimelapseButton;
            timelapseExportButton.textContent = currentTranslations.exportTimelapseButtonLabel;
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

        async function exportTimelapseVideoDialog(){
            const frameCount = timelapseFrameCount;
            if (frameCount === 0) {
                alert('No timelapse frames available.');
                return;
            }

            timelapseExportButton.disabled = true;
            timelapseExportButton.textContent = currentTranslations.exportTimelapseButtonLabelGenerating;
            timelapseFpsSelect.disabled = true;
            timelapseProgressLine.style.visibility = 'visible';
            timelapseProgressBar.value = 0;
            try {
                const frames = await storage.all();
                const { exportFps, exportFrames } = video.prepare(frames, parseTimelapseExportMode());
                const blob = await video.exportVideo(exportFps, exportFrames, getCanvas(), frames.length, progress => {
                    timelapseProgressBar.value = Math.min(100, Math.max(0, progress));
                }, timelapsePreviewCanvas);
                const filename = makeTimelapseFileName(blob.type);
                downloadBlob(blob, filename);
                // 保存完了後のラベル表示
                timelapseExportButton.textContent = currentTranslations.exportTimelapseButtonLabelSaved;
                timelapseExportButton.style.backgroundColor = '#49E49E'; // 緑色に変更
                timelapseExportButton.disabled = false;
                setTimeout(() => {
                    timelapseExportButton.textContent = currentTranslations.exportTimelapseButtonLabel;
                    timelapseExportButton.style.backgroundColor = ''; // 元の色に戻す
                }, 3600);
            } catch (e) {
                console.error(e);
                alert('Failed to export timelapse.');
                timelapseExportButton.textContent = currentTranslations.exportTimelapseButtonLabel;
                timelapseExportButton.disabled = false;
            } finally {
                timelapseFpsSelect.disabled = false;
                timelapseProgressLine.style.visibility = 'hidden';
            }
        }

        function makeTimelapseFileName(mimeType){
            const nowTime = new Date();
            const timeString = nowTime.toLocaleString('ja-JP', {year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}).replaceAll('/','').replaceAll(':','').replaceAll(' ','-');
            const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
            return `${timeString}_rakugaki_pao_timelapse(${getDrawingStatusTextForFilename()}).${ext}`;
        }

        function downloadBlob(blob, filename){
            const link = document.createElement('a');
            link.href = URL.createObjectURL(blob);
            link.download = filename;
            link.click();
            setTimeout(() => URL.revokeObjectURL(link.href), 2000);
        }

        return { initialize, capture, clear, open };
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
            if (mode.mode === '30fps') {
                return { exportFps: 30, exportFrames: frames };
            }
            const targetSeconds = mode.durationSec;
            const mainDuration = Math.max(0, targetSeconds - TIMELAPSE_EXPORT_OVERHEAD_SECONDS);
            if (mainDuration <= 0) {
                return { exportFps: 30, exportFrames: frames };
            }
            const requiredFps = frames.length / mainDuration;
            if (requiredFps <= 30) {
                return { exportFps: requiredFps, exportFrames: frames };
            }
            const keptFrames = Math.max(1, Math.round(30 * mainDuration));
            return { exportFps: 30, exportFrames: selectFramesEvenly(frames, keptFrames) };
        }

        async function exportTimelapseVideo(fps, frames, combinedCanvas, timelapseFrameCount, onProgress, previewCanvas = null){
            if (frames.length === 0) throw new Error('No timelapse frames to export');
            const width = combinedCanvas.width;
            const height = 960;
            const exportCanvas = document.createElement('canvas');
            exportCanvas.width = width;
            exportCanvas.height = height;
            const exportCtx = exportCanvas.getContext('2d');
            const previewCtx = previewCanvas ? previewCanvas.getContext('2d') : null;
            const stream = exportCanvas.captureStream(fps);
            const silentAudio = createSilentAudioTrack();
            if (silentAudio && silentAudio.track) {
                stream.addTrack(silentAudio.track);
            }
            const track = stream.getVideoTracks()[0];
            const mimeType = getExportMimeType();
            const recorder = new MediaRecorder(stream, { mimeType });
            const chunks = [];
            recorder.ondataavailable = e => { if (e.data && e.data.size > 0) chunks.push(e.data); };
            const recorderPromise = new Promise((resolve, reject) => {
                recorder.onstop = () => {
                    if (silentAudio) {
                        try { silentAudio.cleanup(); } catch (e) {}
                    }
                    resolve(new Blob(chunks, { type: mimeType }));
                };
                recorder.onerror = event => {
                    if (silentAudio) {
                        try { silentAudio.cleanup(); } catch (e) {}
                    }
                    reject(event.error || new Error('MediaRecorder error'));
                };
            });
            recorder.start(1000);
            await preciseSleep(100);
            const totalFrames = Math.ceil(0.5*fps) + Math.ceil(0.25*fps)*4 + frames.length + Math.ceil(2*fps);
            let emitted = 0;
            const finalBitmap = await buildFinalFrameBitmap(combinedCanvas);
            const prefetchCount = 3;
            let firstFrameBitmap = finalBitmap;
            let lastFrameBitmap = finalBitmap;

            async function decodeFrameBitmap(frame, fallbackBitmap = finalBitmap) {
                try {
                    return await createImageBitmap(frame.blob);
                } catch (e) {
                    const frameNumber = frame.frameNumber != null ? frame.frameNumber : (frame.id != null ? frame.id : 'unknown');
                    console.warn('createImageBitmap failed for frame', frameNumber, e);
                    return fallbackBitmap;
                }
            }

            if (frames.length > 0) {
                firstFrameBitmap = await decodeFrameBitmap(frames[0], finalBitmap);
                lastFrameBitmap = await decodeFrameBitmap(frames[frames.length - 1], finalBitmap);
            }

            const progressStep = 100 / totalFrames;
            const frameInterval = 1000 / fps;
            const startTime = performance.now() + 100; // 開始タイミングを少し先にずらす
            const updateProgress = () => onProgress(Math.round(emitted * progressStep));
            const lastExportedFrame = frames[frames.length - 1];
            const lastExportedFrameNumber = lastExportedFrame?.frameNumber != null ? lastExportedFrame.frameNumber : frames.length;
            const finalElapsedTimeSec = lastExportedFrame?.elapsedTimeSec ?? 0;
            // 前後の固定フレーム
            // Prelude: 描画→requestFrame→スケジュール待機 の流れで正確な間隔を目指す
            for (let i = 0; i < Math.ceil(0.5*fps); i++) {
                drawExportFrame(exportCtx, finalBitmap, width, height, timelapseFrameCount, finalElapsedTimeSec);
                if (previewCtx) drawPreviewFrameWithDetails(previewCtx, finalBitmap, timelapseFrameCount, finalElapsedTimeSec);
                if (track && track.requestFrame) try { track.requestFrame(); } catch(e){}
                emitted++;
                updateProgress();
                await preciseSleep(Math.max(0, startTime + emitted * frameInterval - performance.now()));
            }
            await renderFade(exportCtx, finalBitmap, null, 0.25, fps, '#F0F0F0', false, (count) => { emitted += count; updateProgress(); }, timelapseFrameCount, finalElapsedTimeSec, previewCtx, track);
            await renderFade(exportCtx, null, firstFrameBitmap, 0.25, fps, '#F0F0F0', true, (count) => { emitted += count; updateProgress(); }, 1, frames[0].elapsedTimeSec, previewCtx, track);

            const pendingBitmaps = [];
            let nextIndex = 0;
            async function enqueueNextBitmaps() {
                while (pendingBitmaps.length < prefetchCount && nextIndex < frames.length) {
                    const frame = frames[nextIndex];
                    nextIndex += 1;
                    pendingBitmaps.push((async () => {
                        const bitmap = await decodeFrameBitmap(frame, finalBitmap);
                        return { bitmap, frame };
                    })());
                }
            }

            await enqueueNextBitmaps();
            for (let index = 0; index < frames.length; index++) {
                const { bitmap, frame } = await pendingBitmaps.shift();
                const frameNumber = frame.frameNumber != null ? frame.frameNumber : (frame.id != null ? frame.id : index + 1);
                drawExportFrame(exportCtx, bitmap, width, height, frameNumber, frame.elapsedTimeSec);
                if (previewCtx) drawPreviewFrameWithDetails(previewCtx, bitmap, frameNumber, frame.elapsedTimeSec);
                if (track && track.requestFrame) try { track.requestFrame(); } catch(e){}
                if (bitmap && bitmap !== finalBitmap) {
                    try { bitmap.close(); } catch (e) {}
                }
                emitted++;
                updateProgress();
                await preciseSleep(Math.max(0, startTime + emitted * frameInterval - performance.now()));
                await enqueueNextBitmaps();
            }
            await renderFade(exportCtx, lastFrameBitmap, null, 0.25, fps, '#000000', false, (count) => { emitted += count; updateProgress(); }, lastExportedFrameNumber, finalElapsedTimeSec, previewCtx, track);
            await renderFade(exportCtx, null, finalBitmap, 0.25, fps, '#000000', true, (count) => { emitted += count; updateProgress(); }, timelapseFrameCount, finalElapsedTimeSec, previewCtx, track);
            for (let i = 0; i < Math.ceil(2*fps); i++) {
                drawExportFrame(exportCtx, finalBitmap, width, height, timelapseFrameCount, frames[frames.length - 1].elapsedTimeSec);
                if (previewCtx) drawPreviewFrameWithDetails(previewCtx, finalBitmap, timelapseFrameCount, frames[frames.length - 1].elapsedTimeSec);
                if (track && track.requestFrame) try { track.requestFrame(); } catch(e){}
                emitted++;
                updateProgress();
                await preciseSleep(Math.max(0, startTime + emitted * frameInterval - performance.now()));
            }
            recorder.stop();
            try { finalBitmap.close(); } catch (e) {}
            try { if (firstFrameBitmap && firstFrameBitmap !== finalBitmap) firstFrameBitmap.close(); } catch(e){}
            try { if (lastFrameBitmap && lastFrameBitmap !== finalBitmap) lastFrameBitmap.close(); } catch(e){}
            return recorderPromise;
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

        async function buildFinalFrameBitmap(combinedCanvas){
            const blob = await new Promise(resolve => combinedCanvas.toBlob(resolve, 'image/png'));
            return await createImageBitmap(blob);
        }

        async function renderFade(ctx, fromBitmap, toBitmap, duration, fps, background, fadeIn, progressCallback, frameCount, elapsedTimeSec, previewCtx = null, track = null){
            const frameTotal = Math.ceil(duration * fps);
            for (let index = 0; index < frameTotal; index++) {
                const progress = (index + 1) / frameTotal;
                ctx.fillStyle = background;
                ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
                if (previewCtx) {
                    previewCtx.fillStyle = background;
                    previewCtx.fillRect(0, 0, previewCtx.canvas.width, previewCtx.canvas.height);
                }
                if (fromBitmap && !fadeIn) {
                    drawExportFrame(ctx, fromBitmap, ctx.canvas.width, ctx.canvas.height, frameCount, elapsedTimeSec, 1 - progress);
                    if (previewCtx) drawPreviewFrameWithDetails(previewCtx, fromBitmap, frameCount, elapsedTimeSec, 1 - progress);
                }
                if (toBitmap && fadeIn) {
                    drawExportFrame(ctx, toBitmap, ctx.canvas.width, ctx.canvas.height, frameCount, elapsedTimeSec, progress);
                    if (previewCtx) drawPreviewFrameWithDetails(previewCtx, toBitmap, frameCount, elapsedTimeSec, progress);
                }
                if (track && track.requestFrame) try { track.requestFrame(); } catch(e){}
                await preciseSleep(1000/fps);
                progressCallback(1);
            }
        }

        function drawExportFrame(ctx, bitmap, width, height, frameCount, elapsedTimeSec, alpha = 1){
            ctx.save();
            ctx.globalAlpha = 1;
            ctx.fillStyle = '#F0F0F0';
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

        function drawPreviewFrameWithDetails(ctx, bitmap, frameCount, elapsedTimeSec, alpha = 1){
            if (!ctx || !bitmap) return;

            const width = ctx.canvas.width;   // 360
            const height = ctx.canvas.height; // 480
            const scale = width / 720;        // 0.5

            ctx.save();
            ctx.globalAlpha = 1;
            ctx.fillStyle = '#F0F0F0';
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
