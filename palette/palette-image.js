const PaletteImage = (() => {
    'use strict';

    // image.cgi と同じ座標を、描画と読み取りで共有する。
    const size = 630, side = 110, pitch = 140;
    function layout(count) {
        const rows = count <= 4 ? [count] : [Math.ceil(count / 2), Math.floor(count / 2)];
        const start = n => (size - side - (n - 1) * pitch) / 2;
        return rows.flatMap((n, row) => Array.from({ length: n }, (_, col) =>
            [start(n) + col * pitch, start(rows.length) + row * pitch]));
    }

    function canvas(width, height) {
        const element = document.createElement('canvas');
        element.width = width;
        element.height = height;
        return element.getContext('2d');
    }

    function render({ pen, background, colors }) {
        const ctx = canvas(size, size);
        ctx.fillStyle = background;
        ctx.fillRect(0, 0, size, size);
        ctx.strokeStyle = pen;
        ctx.lineWidth = 2;
        layout(colors.length).forEach(([x, y], i) => {
            ctx.fillStyle = colors[i];
            ctx.fillRect(x, y, side, side);
            ctx.strokeRect(x, y, side, side);
        });
        return ctx.canvas;
    }

    const hex = rgb => '#' + rgb.toString(16).padStart(6, '0').toUpperCase();
    const rgbAt = (data, i) => (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];

    function restore(image) {
        if (image.width !== size || image.height !== size) return;
        const ctx = canvas(size, size);
        ctx.drawImage(image, 0, 0);
        const data = ctx.getImageData(0, 0, size, size).data;
        const pixel = (x, y) => {
            const i = (y * size + x) * 4;
            return data[i + 3] === 255 ? rgbAt(data, i) : -1;
        };
        const bg = pixel(0, 0);
        if (bg < 0 || pixel(size - 1, size - 1) !== bg) return;
        for (let count = 2; count <= 8; count++) {
            const boxes = layout(count);
            const pen = pixel(boxes[0][0], boxes[0][1] + side / 2);
            if (pen < 0) continue;
            const colors = boxes.map(([x, y]) => pixel(x + side / 2, y + side / 2));
            if (colors.includes(-1) || (pen === bg && colors.every(c => c === bg))) continue;
            // 枠線と各マスの内側を確認。配色の除外判定は復元後に行う。
            if (!boxes.every(([x, y], i) => [15, 55, 95].every(d =>
                pixel(x, y + d) === pen && pixel(x + side, y + d) === pen &&
                pixel(x + d, y) === pen && pixel(x + d, y + side) === pen &&
                pixel(x + d, y + d) === colors[i]))) continue;
            // 5px 間隔で枠線上も調べ、背景と同色のマスを見落とさない。
            let matches = true;
            for (let y = 0; y < size && matches; y += 5) {
                for (let x = 0; x < size; x += 5) {
                    let expected = bg;
                    for (let i = 0; i < boxes.length; i++) {
                        const dx = x - boxes[i][0], dy = y - boxes[i][1];
                        if (dx < 0 || dx > side || dy < 0 || dy > side) continue;
                        expected = dx === 0 || dx === side || dy === 0 || dy === side ? pen : colors[i];
                        break;
                    }
                    if (pixel(x, y) !== expected) {
                        matches = false;
                        break;
                    }
                }
            }
            if (matches) return { pen: hex(pen), background: hex(bg), colors: colors.map(hex) };
        }
    }

    function sample(image, smooth) {
        const scale = Math.min(1, 256 / Math.max(image.width, image.height));
        const width = Math.max(1, Math.round(image.width * scale));
        const height = Math.max(1, Math.round(image.height * scale));
        const ctx = canvas(width, height);
        ctx.imageSmoothingEnabled = smooth;
        ctx.drawImage(image, 0, 0, width, height);
        return ctx.getImageData(0, 0, width, height).data;
    }

    function flatColors(data) {
        // Map の挿入順で、左上から最初に現れた順を保つ。
        const counts = new Map();
        let total = 0;
        for (let i = 0; i < data.length; i += 4) {
            if (data[i + 3] < 128) continue;
            const rgb = rgbAt(data, i);
            counts.set(rgb, (counts.get(rgb) || 0) + 1);
            total++;
        }
        const major = [...counts].filter(([, n]) => n >= total * 0.02);
        if (major.length >= 2 && major.length <= 8 &&
            major.reduce((sum, [, n]) => sum + n, 0) >= total * 0.85) {
            return major.map(([rgb]) => hex(rgb));
        }
    }

    function representativeColors(data, hexToOklab, acceptsColor) {
        const bins = new Map();
        for (let i = 0; i < data.length; i += 4) {
            if (data[i + 3] < 128) continue;
            const key = rgbAt(data, i) & 0xf0f0f0;
            if (!bins.has(key)) bins.set(key, { sum: [0, 0, 0], count: 0 });
            const bin = bins.get(key);
            bin.count++;
            for (let c = 0; c < 3; c++) bin.sum[c] += data[i + c];
        }
        const candidates = [];
        for (const { sum, count } of bins.values()) {
            const rgb = sum.reduce((v, channel) => v * 256 + Math.round(channel / count), 0);
            const color = hex(rgb);
            const lab = hexToOklab(color);
            if (!acceptsColor(lab)) continue;
            const [lightness, a, b] = lab;
            // 小面積の鮮やかな色も拾い、黒に近い影の優先度を下げる。
            // 重みには下限を設け、夜景や白黒写真でも色を選べるようにする。
            const chroma = Math.hypot(a, b);
            const vividness = 1 + 2 * Math.min(1, chroma / 0.16);
            const brightness = 0.1 + 0.9 * Math.min(1, lightness / 0.45) ** 2;
            const weight = Math.cbrt(count) * vividness * brightness;
            candidates.push({ color, lab, weight, distance: Infinity });
        }
        // 2色目以降は、選択済みの色と見分けやすい候補を優先する。
        const colors = [];
        while (candidates.length && colors.length < 8) {
            const score = c => c.weight * Math.min(1, c.distance);
            const best = candidates.reduce((a, b) => score(a) >= score(b) ? a : b);
            colors.push(best.color);
            candidates.splice(candidates.indexOf(best), 1);
            for (const c of candidates) {
                const distance = Math.hypot(...c.lab.map((v, i) => v - best.lab[i]));
                c.distance = Math.min(c.distance, distance);
            }
        }
        return colors;
    }

    function extract(image, hexToOklab, acceptsColor) {
        const original = restore(image);
        if (original) return original;
        const flat = flatColors(sample(image, false))?.filter(color => acceptsColor(hexToOklab(color)));
        if (flat && flat.length >= 2) return { colors: flat };
        return { colors: representativeColors(sample(image, true), hexToOklab, acceptsColor) };
    }

    function excludeBaseColors(palette, active) {
        // 保存PNGでは、読み込み前の設定よりもPNGから復元したペン色・背景色を優先する。
        const pen = (palette.pen ?? active.pen).toLowerCase();
        const background = (palette.background ?? active.background).toLowerCase();
        return palette.colors.filter(color => {
            const value = color.toLowerCase();
            return value !== pen && value !== background;
        });
    }

    function setup({ root, localize, hexToOklab, getColorFilter, current, apply }) {
        const download = root.getElementById('downloadPalette');
        const open = root.getElementById('openPalette');
        const input = root.getElementById('paletteFile');
        const camera = root.getElementById('openCamera');
        const capture = root.getElementById('cameraFile');
        setupPaletteCamera({ root, localize, apply, camera, capture,
            extractColors: data => representativeColors(data, hexToOklab, getColorFilter()), hexToOklab });
        download.title = localize('パレットをPNGで保存', 'Download palette as PNG');
        open.title = localize('画像から配色を読み込む', 'Import colors from an image');
        for (const button of [download, open]) button.setAttribute('aria-label', button.title);
        download.addEventListener('click', () => {
            const link = document.createElement('a');
            link.download = 'rakugaki_pao-palette.png';
            link.href = render(current()).toDataURL('image/png');
            link.click();
        });
        open.addEventListener('click', () => input.click());
        input.addEventListener('change', importFile);
        capture.addEventListener('change', importFile);
        async function importFile({ target: input }) {
            const file = input.files[0];
            if (!file) return;
            input.value = '';
            open.disabled = camera.disabled = true;
            const url = URL.createObjectURL(file);
            try {
                const image = new Image();
                image.src = url;
                await image.decode();
                const palette = extract(image, hexToOklab, getColorFilter());
                palette.colors = excludeBaseColors(palette, current());
                if (palette.colors.length < 2) {
                    alert(localize('黒ペンや背景と区別できる色が2色以上ある画像を選んでください。',
                        'Choose an image with at least two colors distinct from the pen and background.'));
                    return;
                }
                apply(palette, image);
            } catch {
                alert(localize('画像を読み込めませんでした。', 'Could not load the image.'));
            } finally {
                URL.revokeObjectURL(url);
                open.disabled = camera.disabled = false;
            }
        }
    }

    return { setup };
})();
