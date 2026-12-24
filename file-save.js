const FileSave = (() => {
    'use strict';

    function reportError(error) {
        console.error('Failed to start download', error);
        alert(navigator.language.startsWith('ja')
            ? 'ダウンロードを開始できませんでしたの。もう一度お試しくださいませ。'
            : 'Could not start the download. Please try again.');
    }

    function saveBlob(blob, filename) {
        let url, link;
        function release() {
            link?.remove();
            if (url) URL.revokeObjectURL(url);
        }
        try {
            if (!blob?.size) throw new Error('Empty file');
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
            reportError(error);
        }
    }

    function saveCanvas(canvas, filename) {
        try {
            canvas.toBlob(blob => saveBlob(blob, filename), 'image/png');
        } catch (error) {
            reportError(error);
        }
    }

    return { saveCanvas, saveBlob };
})();
