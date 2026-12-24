const FileSave = (() => {
    'use strict';

    const formats = {
        png: 'image/png',
        mp4: 'video/mp4',
        webm: 'video/webm'
    };

    // 同じページでは直前に保存できたファイルの親フォルダから開く。
    let lastSaveHandle = null;

    async function save(data, filename) {
        try {
            let handle;
            if (typeof window.showSaveFilePicker === 'function') {
                const ext = filename.split('.').pop().toLowerCase();
                try {
                    // ユーザー操作が有効なうちに、PNG変換の完了を待たずに開く。
                    handle = await window.showSaveFilePicker({
                        id: 'rakugaki-pao',
                        startIn: lastSaveHandle ?? 'downloads',
                        suggestedName: filename,
                        types: [{ accept: { [formats[ext]]: ['.' + ext] } }]
                    });
                } catch (error) {
                    if (error.name === 'AbortError') return;
                    // 埋め込みページなどで選択画面を開けない場合は通常のダウンロードを使う。
                    if (error.name !== 'SecurityError' && error.name !== 'NotSupportedError') throw error;
                }
            }

            const blob = await data;
            if (!blob?.size) throw new Error('Empty file');
            if (!handle) {
                downloadBlob(blob, filename);
                return 'downloadRequested';
            }

            const writable = await handle.createWritable();
            try {
                await writable.write(blob);
                await writable.close();
                lastSaveHandle = handle;
                return 'saved';
            } catch (error) {
                await writable.abort().catch(() => {});
                throw error;
            }
        } catch (error) {
            console.error('Failed to save file', error);
            alert(navigator.language.startsWith('ja')
                ? 'ファイルを保存できませんでしたの。もう一度お試しくださいませ。'
                : 'Could not save the file. Please try again.');
        }
    }

    function downloadBlob(blob, filename) {
        let url, link;
        function release() {
            link?.remove();
            if (url) URL.revokeObjectURL(url);
        }
        try {
            url = URL.createObjectURL(blob);
            link = document.createElement('a');
            link.href = url;
            link.download = filename;
            link.hidden = true;
            document.body.appendChild(link);
            link.click();
            // 保存先の選択中にURLをすぐ破棄しない。保存完了は検知できない。
            setTimeout(release, 60000);
        } catch (error) {
            release();
            throw error;
        }
    }

    function saveCanvas(canvas, filename) {
        // 保存先を選んでいる間に描画が変わっても、クリック時点の画像を保存する。
        const png = new Promise(resolve => canvas.toBlob(resolve, 'image/png'))
            .catch(() => null);
        return save(png, filename);
    }

    return { saveCanvas, saveBlob: save };
})();
