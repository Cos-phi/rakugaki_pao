'use strict';

// file:// でも読み込める通常のスクリプトを使い、素材はこのファイルを基準に解決する。
const paletteEditorURL = new URL('.', document.currentScript.src);

function createPaletteEditor(host, { onApply, onCancel, embedded = false }) {
    const images = new URL('../image/', paletteEditorURL);
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `
    <link rel="stylesheet" href="${new URL('../style.css?v=28', paletteEditorURL)}">
    <link rel="stylesheet" href="${new URL('editor.css?v=5', paletteEditorURL)}">
    <div id="app">
        <div id="controls-top">
            <div class="top-left-buttons">
                <button id="back" class="controls-top-button" title="rakugaki_paoに戻る">
                    <img src="${images}back.svg" style="height: 100%;" alt="Back">
                </button>
            </div>
            <div class="top-right-buttons" >
                <input type="text" id="palette-url-preview" readonly>
                <button id="copyPaletteUrlBtn">
                    <img src="${images}copytoclipboard.svg" alt="Copy" style="height : 80%; width: 80%;">
                </button>
                <button type="button" id="downloadPalette">
                    <img src="${images}download.svg" alt="" style="width:80%; height:80%">
                </button>
            </div>
        </div>
        <div id="paletteeditor-content">

            <div class="preview-container">
                <canvas id="previewCanvas" width="360" height="360" aria-label="Palette Preview"></canvas>
                <video id="cameraVideo" muted playsinline hidden></video>
                <canvas id="cameraStill" width="360" height="360" hidden></canvas>
            </div>

            <div class="palette-row" style="display: none;">
                <input type="color" id="blackPenColor" value="#36364A" class="pen-background-input">
                <input type="color" id="backgroundColor" value="#F2EEE6" class="pen-background-input">
            </div>


            <div class="palette-row">
                <div id="paletteColors" class="color-list"></div>
                <div id="cameraPanel" hidden>
                    <div id="cameraColors" class="color-list"></div>
                    <div id="cameraActions">
                        <button id="cameraCancel" type="button"></button>
                        <button id="cameraShot" type="button"></button>
                        <button id="cameraConfirm" type="button" hidden></button>
                    </div>
                </div>
            </div>


            <div class="output-row">
                <div class="random-controls">
                    <button type="button" id="randomPaletteBtn">
                        <img src="${images}roulette.svg" width="28" height="28" alt="">
                    </button>
                    <button type="button" id="randomSettingsBtn" aria-haspopup="dialog" aria-controls="randomSettings">
                        <img src="${images}slider.svg" width="18" height="18" alt="">
                    </button>
                </div>
                <button type="button" id="openPalette">
                    <img src="${images}open.svg" width="24" height="24" alt="">
                </button>
                <input type="file" id="paletteFile" accept="image/*" hidden>
                <button type="button" id="openCamera">
                    <img src="${images}camera.svg" width="24" height="24" alt="">
                </button>
                <input type="file" id="cameraFile" accept="image/*" capture="environment" hidden>
                <button id="applyRakugakiPaoBtn">▶ Start with this palette</button>
            </div>


        </div>
        <div id ="paletteSetListContainer">
            <div class="output-row">
                <div id="paletteSetList"></div>
            </div>
        </div>
    </div>

    <dialog id="randomSettings" class="modal-content">
        <div class="dialog-title-container">
            <button type="button" id="closeSettings" class="close-dialog-button">×</button>
            <input id="randomUrl" type="text" readonly>
            <button type="button" id="copyRandomUrl">
                <img src="${images}copytoclipboard_gray.svg" alt="" style="height:70%;width:70%">
            </button>
        </div>
        <label for="palettePattern" id="patternLabel"></label>
        <select id="palettePattern" aria-describedby="patternHelp"></select>
        <p id="patternHelp" aria-live="polite"></p>
        <label for="randomCount" id="countLabel"></label>
        <select id="randomCount"></select>
        <div class="select-container">
            <span id="copyStatus" role="status"></span>
            <button type="button" id="generateRandom" class="submit-button"></button>
        </div>
    </dialog>
    `;
    // 初期値
    const defaultColors = ["#FBA9A7", "#FAC48D", "#F9F19A", "#7BB07F", "#9DBEEA", "#D4C8F4", "#F0C6F0"];
    let blackPenColor = "#36364A";
    let backgroundColor = "#F2EEE6";
    let paletteColors;
    let changeableColor = "#C3C3C3";
    let paletteStr = '';
    // 要素取得
    const backButton = root.getElementById('back');
    const blackPenColorInput = root.getElementById('blackPenColor');
    const backgroundColorInput = root.getElementById('backgroundColor');
    const paletteColorsDiv = root.getElementById('paletteColors');
    const applyRakugakiPaoBtn = root.getElementById('applyRakugakiPaoBtn');
    const randomPaletteBtn = root.getElementById('randomPaletteBtn');
    const palettePattern = root.getElementById('palettePattern');
    const randomSettings = root.getElementById('randomSettings');
    const randomSettingsBtn = root.getElementById('randomSettingsBtn');
    const randomCount = root.getElementById('randomCount');
    const randomUrl = root.getElementById('randomUrl');
    const copyRandomUrl = root.getElementById('copyRandomUrl');
    const copyStatus = root.getElementById('copyStatus');
    const generateRandom = root.getElementById('generateRandom');
    const closeSettings = root.getElementById('closeSettings');
    const settingsKey = 'randomPaletteSettings';
    const isJapanese = (navigator.languages?.[0] || navigator.language || '').toLowerCase().startsWith('ja');
    const localize = (ja, en) => isJapanese ? ja : en;
    const patterns = {
        free: {
            name: localize('ランダム', 'Free Random'),
            help: localize('色相・彩度・明度を限定せずパレットを生成します。',
                'Generates a mix of colors without restricting hue, chroma or lightness.')
        },
        palecolor: {
            name: localize('ペールカラー', 'Pale Colors'),
            help: localize('明るくやわらかな、淡い色を中心に生成します。',
                'Creates a palette of soft, light colors.')
        },
        similar: {
            name: localize('同系色', 'Analogous Colors'),
            help: localize('色相の近い統一感のある配色を生成します。',
                'Combines similar hues for a harmonious palette.')
        },
        accent: {
            name: localize('アクセントカラー', 'Accent Color'),
            help: localize('同系色を中心に、1色だけ反対色にします。',
                'Places a contrasting accent on the left and groups similar hues to its right.')
        },
        pair: {
            name: localize('明暗ペア', 'Light & Dark Pairs'),
            help: localize('近い色相の明色と暗色をペアで並べます。奇数のときは右端が単独色になります。',
                'Pairs light and dark shades of similar hues. An odd last color stands alone.')
        }
    };
    const copyPaletteUrlBtn = root.getElementById('copyPaletteUrlBtn');
    const paletteSetList = root.getElementById('paletteSetList');
    const paletteSetListContainer = root.getElementById('paletteSetListContainer');
    const paletteEditorContent = root.getElementById('paletteeditor-content');
    const paletteSetStorageKey = 'paletteSetList';
    const paletteUrlPreview = root.getElementById('palette-url-preview');

    // ボタンイベントリスナー登録
    backButton.addEventListener('click', onCancel);
    if (embedded) {
        root.addEventListener('keydown', event => {
            if (event.key === 'Escape' && !event.isComposing && !randomSettings.open) onCancel();
        });
        host.addEventListener('paletteclose', () => randomSettings.close());
    }

    // デフォルトパレットセット（URLエンコードされた文字列）
    const defaultPaletteSets = [
        "NjZK8u7m-.6mn.sSN.fGae7B_nb7q1Mj08Mbw-w8PD",
        "NjZK8u7m-_9cA_4wA_2m0iiviAM7RIosi3BQ8-.vr6",
        "NjZK8u7m-6N.wi8uP5qOjiKl.jc645aqLW3Zy-w8PD",
        "NjZK8u7m-e7B___Hl_d7JyMONT2aruV9fzNTg-9_f3"
    ];



    // 初期描画

    // ロケールに応じたラベル設定
    function setLocaleLabels(){
        host.lang = isJapanese ? 'ja' : 'en';
        applyRakugakiPaoBtn.textContent = embedded
            ? localize('▶ このパレットを適用', '▶ Apply palette')
            : localize('▶ このパレットではじめる', '▶ Start with this palette');
        randomPaletteBtn.title = localize('ランダム配色', 'Randomize colors');
        randomPaletteBtn.setAttribute('aria-label', randomPaletteBtn.title);
        const title = localize('ランダム配色の生成オプション', 'Random palette options');
        randomSettings.setAttribute('aria-label', title);
        randomSettingsBtn.setAttribute('aria-label', title);
        closeSettings.setAttribute('aria-label', localize('閉じる', 'Close'));
        randomUrl.setAttribute('aria-label', localize('ランダム配色URL', 'Random palette URL'));
        copyRandomUrl.title = localize('ランダム配色URLをコピー', 'Copy random palette URL');
        copyRandomUrl.setAttribute('aria-label', copyRandomUrl.title);
        generateRandom.textContent = randomPaletteBtn.title;
        root.getElementById('patternLabel').textContent = localize('ランダム配色パターン', 'Random color pattern');
        root.getElementById('countLabel').textContent = localize('色数', 'Number of colors');
        for (const [key, pattern] of Object.entries(patterns)) {
            palettePattern.add(new Option(pattern.name, key));
        }
        randomCount.add(new Option(localize('ランダム（2～8色）', 'Random (2–8 colors)'), '0'));
        for (let i = 2; i <= paletteConfig.maxColors; i++) {
            randomCount.add(new Option(localize(i + '色', i + ' colors'), String(i)));
        }
        randomPaletteBtn.dataset.error = isJapanese ? '配色を生成できませんでした。もう一度お試しくださいませ。' : 'Could not generate colors. Please try again.';
    }

    const paletteConfig = {
        minPenDistance: 0.20,
        // 標準背景 #F2EEE6 に対して淡い肌色 #FFF1E5、#FFEFE8 を許容する。
        minBackgroundDistance: 0.018,
        minColorDistance: 0.15,
        distanceFloor: 0.08,
        relaxInterval: 100,
        relaxFactor: 1.1,
        maxAttempts: 1000,
        maxColors: 8,
        paleLightness: [0.70, 0.95],
        paleChroma: [0.055, 0.115],
        hueTolerance: 30,
        pairHueTolerance: 15,
        pairLightnessGap: 0.12,
        pairMinLightness: 0.40
    };

    // URLとlocalStorageで同じ形式を使用。末尾なしは現在の色数、0は毎回抽選。
    function parseRandomSettings(value) {
        const match = /^([a-z]+)([02-8]?)$/.exec(value || '');
        if (!match || !Object.hasOwn(patterns, match[1])) return null;
        return { pattern: match[1], count: match[2] };
    }

    function updateRandomSettings() {
        const pattern = palettePattern.value;
        const code = pattern + randomCount.value;
        localStorage.setItem(settingsKey, code);
        root.getElementById('patternHelp').textContent = patterns[pattern].help;
        randomSettingsBtn.title = randomSettingsBtn.getAttribute('aria-label') + '\n' +
            patterns[pattern].name + ' / ' + randomCount.selectedOptions[0].text;
        randomUrl.value = new URL('./?random=' + code, paletteEditorURL).href;
        randomUrl.scrollLeft = randomUrl.scrollWidth;
        copyStatus.textContent = '';
    }

    function initializeRandomSettings(params) {
        const requested = parseRandomSettings(params.get('random'));
        const settings = requested || parseRandomSettings(localStorage.getItem(settingsKey));
        if (settings) palettePattern.value = settings.pattern;
        randomCount.value = settings?.count || String(paletteColors.length + 1);
        updateRandomSettings();
        if (requested) randomizePalette();
    }

    palettePattern.addEventListener('change', updateRandomSettings);
    randomCount.addEventListener('change', updateRandomSettings);
    randomSettingsBtn.addEventListener('click', () => {
        randomSettings.showModal();
        randomUrl.scrollLeft = randomUrl.scrollWidth;
        copyStatus.textContent = '';
    });
    closeSettings.addEventListener('click', () => randomSettings.close());
    randomSettings.addEventListener('click', event => {
        if (event.target !== randomSettings) return;
        const rect = randomSettings.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right ||
            event.clientY < rect.top || event.clientY > rect.bottom) randomSettings.close();
    });
    copyRandomUrl.addEventListener('click', async () => {
        try {
            await navigator.clipboard.writeText(randomUrl.value);
            copyStatus.textContent = localize('コピーしました', 'URL copied');
        } catch {
            randomUrl.select();
            copyStatus.textContent = localize('URLを手動でコピーしてください', 'Please copy the selected URL manually.');
        }
    });

    // パレットセットリスト取得
    function getPaletteSetList() {
        let list = JSON.parse(window.localStorage.getItem(paletteSetStorageKey) || '[]');
        // 先頭は固定。ほかのパレットがなくなったらプリセットを復元する。
        if (list.length <= 1) {
            list = defaultPaletteSets.map(encoded => ({ encoded, locked: true }));
            setPaletteSetList(list);
        } else if (typeof list[0] === 'string') {
            // 旧形式の文字列配列から、従来の削除可否を引き継ぐ。
            list = list.map((encoded, idx) => ({ encoded, locked: idx < defaultPaletteSets.length }));
            setPaletteSetList(list);
        }
        return list;
    }
    // パレットセットリスト保存
    function setPaletteSetList(list) {
        window.localStorage.setItem(paletteSetStorageKey, JSON.stringify(list));
    }
    // パレットセット追加
    function addPaletteSet(str) {
        let list = getPaletteSetList();
        list.push({ encoded: encodePalette(str), locked: false });
        setPaletteSetList(list);
        renderPaletteSetList();
    }
    // パレットセット削除
    function deletePaletteSet(idx) {
        let list = getPaletteSetList();
        if (idx === 0 || !list[idx] || list[idx].locked) return;
        list.splice(idx,1);
        setPaletteSetList(list);
        renderPaletteSetList();
    }

    function togglePaletteLock(idx) {
        const list = getPaletteSetList();
        if (idx === 0 || !list[idx]) return;
        list[idx].locked = !list[idx].locked;
        setPaletteSetList(list);
        renderPaletteSetList();
    }

    function movePaletteSet(idx, direction) {
        const list = getPaletteSetList();
        const next = idx + direction;
        if (idx <= 0 || next <= 0 || !list[idx] || !list[next]) return;
        [list[idx], list[next]] = [list[next], list[idx]];
        setPaletteSetList(list);
        renderPaletteSetList();
    }

    // パレットセットリスト描画
    function renderPaletteSetList() {
        let list = getPaletteSetList();
        paletteSetList.innerHTML = '';
        paletteSetList.style.display = 'flex';
        paletteSetList.style.flexWrap = 'wrap';
        list.forEach(({ encoded, locked }, idx) => {
            const div = document.createElement('div');
            div.className = 'palette-set-item';

            div.appendChild(createPalettePreview(encoded, idx));
            const controls = document.createElement('div');
            controls.className = 'palette-set-item-buttons';
            function addButton(content, label, action, disabled = false) {
                const button = document.createElement('button');
                button.type = 'button';
                button.append(content);
                button.title = label;
                button.setAttribute('aria-label', label);
                button.disabled = disabled;
                button.addEventListener('click', action);
                controls.appendChild(button);
            }

            const lockIcon = document.createElement('img');
            lockIcon.src = idx === 0 || locked ? images + 'lock.svg' : images + 'unlock.svg';
            lockIcon.alt = '';
            lockIcon.width = 24;
            if (idx === 0) {
                addButton(lockIcon, 'デフォルトパレット（固定）', null, true);
            } else {
                const trash = document.createElement('img');
                trash.src = images + 'delete.svg';
                trash.alt = '';
                trash.width = 24;
                addButton('＜', '左に移動', () => movePaletteSet(idx, -1), idx === 1);
                addButton(trash, '削除', () => deletePaletteSet(idx), locked);
                addButton(lockIcon, locked ? 'ロック解除' : '削除をロック', () => togglePaletteLock(idx));
                addButton('＞', '右に移動', () => movePaletteSet(idx, 1), idx === list.length - 1);
            }
            div.appendChild(controls);
            paletteSetList.appendChild(div);
        });
        const addToListBtn = document.createElement('div');
        addToListBtn.textContent = '＋';
        addToListBtn.id = 'add-palette-set-btn';
        addToListBtn.className = 'palette-preview-div';
        addToListBtn.addEventListener('click', () => {
            addPaletteSet(paletteStr);
        });
        paletteSetList.appendChild(addToListBtn);
    }

    // rakugaki_pao反映ボタン
    applyRakugakiPaoBtn.addEventListener('click', () => {
        blackPenColor = blackPenColorInput.value;
        backgroundColor = backgroundColorInput.value;
        updateAll();
        onApply(paletteStr);
    });

    // パレットURL生成
    function getPaletteUrl() {
        const url = `https://kurajo.ivory.ne.jp/rakugaki_pao/c.php?p=${encodePalette(paletteStr)}`;
        return url;
    }
    function createPalettePreview(encoded, index) {
        const [main, palette, extra] = decodePalette(encoded).split('|');
        const [pen, background] = main.split(',');
        const colors = [palette, extra].filter(Boolean).join(',').split(',').filter(Boolean);
        const preview = document.createElement('button');
        preview.type = 'button';
        preview.className = 'palette-preview-div';
        preview.classList.toggle('three-columns', colors.length === 5 || colors.length === 6);
        preview.style.backgroundColor = background || '#F2EEE6';
        preview.style.color = pen || '#464658';
        preview.setAttribute('aria-label', localize(`パレット${index + 1}を適用`, `Apply palette ${index + 1}`));
        for (const color of colors) {
            const swatch = document.createElement('span');
            swatch.style.backgroundColor = color;
            preview.appendChild(swatch);
        }
        preview.addEventListener('click', () => applyPaletteSet(encoded));
        return preview;
    }
    // パレットURLプレビュー更新
    function updatePaletteUrlPreview(){
        const url = getPaletteUrl();
        paletteUrlPreview.value = url;
    }
    // パレットURLコピー
    copyPaletteUrlBtn.addEventListener('click', () => {
        const url = getPaletteUrl();
        navigator.clipboard.writeText(url);
        //alert('パレットURLをコピーしました');
    });

    function encodePalette(str) {
        return str.split('|').map(section => {
            // # を除去し、カンマで分割。空要素を除去
            const hexes = section.replace(/#/g, '').split(',').filter(h => h.length === 6);

            const bytes = new Uint8Array(hexes.length * 3);
            hexes.forEach((hex, idx) => {
                for (let i = 0; i < 3; i++) {
                    bytes[idx * 3 + i] = parseInt(hex.substr(i * 2, 2), 16);
                }
            });

            // Uint8ArrayからBase64へ変換 (URL安全な形式に置換)
            const binary = String.fromCharCode(...bytes);
            return btoa(binary)
                .replace(/\+/g, '.')
                .replace(/\//g, '_')
                .replace(/=/g, ''); // 末尾のパディング = は不要なので除去
        }).join('-');
    }

    function decodePalette(encodedStr) {
        return encodedStr.split('-').map(part => {
            // Base64を復元
            let base64 = part.replace(/\./g, '+').replace(/_/g, '/');
            while (base64.length % 4) base64 += '=';

            let binary;
            try {
                binary = atob(base64);
            } catch (e) {
                return ''; // デコード失敗時は空を返す
            }

            const hexes = [];
            // 3バイト(24bit)揃っている時のみ色として抽出
            // 端数（1〜2バイト）はループの条件 i + 2 < binary.length で自動的に捨てられます
            for (let i = 0; i + 2 < binary.length; i += 3) {
                const r = binary.charCodeAt(i).toString(16).padStart(2, '0');
                const g = binary.charCodeAt(i + 1).toString(16).padStart(2, '0');
                const b = binary.charCodeAt(i + 2).toString(16).padStart(2, '0');
                hexes.push(`#${r}${g}${b}`.toUpperCase());
            }
            return hexes.join(',');
        }).join('|');
    }



    // #RRGGBB → 線形sRGB → OKLab（Lは0～1）
    function hexToOklab(hex) {
        const [r, g, b] = [1, 3, 5].map(offset => {
            const v = parseInt(hex.slice(offset, offset + 2), 16) / 255;
            return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
        });
        const l = Math.cbrt(0.4122214708*r + 0.5363325363*g + 0.0514459929*b);
        const m = Math.cbrt(0.2119034982*r + 0.6806995451*g + 0.1073969566*b);
        const s = Math.cbrt(0.0883024619*r + 0.2817188376*g + 0.6299787005*b);
        return [
            0.2104542553*l + 0.7936177850*m - 0.0040720468*s,
            1.9779984951*l - 2.4285922050*m + 0.4505937099*s,
            0.0259040371*l + 0.7827717662*m - 0.8086757660*s
        ];
    }

    function colorDistance(a, b) {
        return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    }

    // OKLabのa,bからOKLCHのクロマと色相を求める。無彩色は基準にしない。
    function hueOf([, a, b]) {
        return Math.hypot(a, b) < 0.02 ? null : Math.atan2(b, a) * 180 / Math.PI;
    }

    function matchesPattern(pattern, lab, baseHue, partner) {
        if (pattern === 'free') return true;
        if (pattern === 'palecolor') {
            const [minL, maxL] = paletteConfig.paleLightness;
            const [minC, maxC] = paletteConfig.paleChroma;
            const chroma = Math.hypot(lab[1], lab[2]);
            return lab[0] >= minL && lab[0] <= maxL && chroma >= minC && chroma <= maxC;
        }
        const hue = hueOf(lab);
        if (hue === null) return false;
        if (pattern === 'pair') {
            if (lab[0] < paletteConfig.pairMinLightness) return false;
            if (!partner) return true;
            if (Math.abs(lab[0] - partner[0]) < paletteConfig.pairLightnessGap) return false;
            const partnerHue = hueOf(partner);
            if (partnerHue === null) return true;
            const diff = Math.abs(hue - partnerHue);
            return Math.min(diff, 360 - diff) <= paletteConfig.pairHueTolerance;
        }
        if (baseHue === undefined) return true;
        const diff = Math.abs(hue - baseHue);
        const distance = Math.min(diff, 360 - diff);
        // 左端を差し色とし、残りはその反対色の周辺に集める。
        return (pattern === 'accent' ? 180 - distance : distance) <= paletteConfig.hueTolerance;
    }

    // ペアの色相付近で明度とクロマを選び、OKLabからsRGBに戻す。
    function shadeCandidate(partner) {
        const hue = hueOf(partner) ?? Math.random() * 360;
        const angle = (hue + (Math.random() * 2 - 1) * paletteConfig.pairHueTolerance) * Math.PI / 180;
        const chroma = 0.025 + Math.random() * 0.25;
        const a = chroma * Math.cos(angle);
        const b = chroma * Math.sin(angle);
        const minL = paletteConfig.pairMinLightness;
        const lightness = minL + Math.random() * (1 - minL);
        const l = (lightness + 0.3963377774*a + 0.2158037573*b) ** 3;
        const m = (lightness - 0.1055613458*a - 0.0638541728*b) ** 3;
        const s = (lightness - 0.0894841775*a - 1.2914855480*b) ** 3;
        const rgb = [
            4.0767416621*l - 3.3077115913*m + 0.2309699292*s,
            -1.2684380046*l + 2.6097574011*m - 0.3413193965*s,
            -0.0041960863*l - 0.7034186147*m + 1.7076147010*s
        ];
        if (rgb.some(v => v < 0 || v > 1)) return null;
        return '#' + rgb.map(v => {
            const value = v <= 0.0031308 ? 12.92*v : 1.055*v ** (1/2.4) - 0.055;
            return Math.round(value * 255).toString(16).padStart(2, '0');
        }).join('').toUpperCase();
    }

    function generateRandomPalette(count, pen, background, existing = []) {
        // 明暗の相手が見つからない場合、全体生成時だけ基準色から選び直す。
        const attempts = palettePattern.value === 'pair' && !existing.length ? 3 : 1;
        for (let i = 0; i < attempts; i++) {
            const colors = tryGeneratePalette(count, pen, background, existing);
            if (colors) return colors;
        }
        return null;
    }

    function makeBaseColorFilter(pen, background) {
        const penLab = hexToOklab(pen);
        const backgroundLab = hexToOklab(background);
        return lab => colorDistance(penLab, lab) >= paletteConfig.minPenDistance &&
            colorDistance(backgroundLab, lab) >= paletteConfig.minBackgroundDistance;
    }

    function tryGeneratePalette(count, pen, background, existing) {
        const config = paletteConfig;
        const pattern = palettePattern.value;
        const acceptsColor = makeBaseColorFilter(pen, background);
        const chosen = existing.map(hex => ({ hex, lab: hexToOklab(hex) }));
        let baseHue = chosen.map(color => hueOf(color.lab)).find(hue => hue !== null);
        const newCount = Math.min(count, config.maxColors - existing.length);
        for (let i = 0; i < newCount; i++) {
            // 「＋」では変更可能色の直前に挿入するため、その位置のペア相手を参照する。
            const position = existing.length ? existing.length - 1 : chosen.length;
            const partner = pattern === 'pair' ? chosen[position % 2 ? position - 1 : position] : null;
            let threshold = config.minColorDistance;
            let best = null;
            let bestDistance = 0;
            for (let attempt = 0; attempt < config.maxAttempts; attempt++) {
                if (attempt > 0 && attempt % config.relaxInterval === 0) {
                    threshold = Math.max(config.distanceFloor, threshold / config.relaxFactor);
                }
                const hex = partner
                    ? shadeCandidate(partner.lab)
                    : '#' + Math.floor(Math.random() * 0x1000000).toString(16).padStart(6, '0').toUpperCase();
                if (!hex) continue;
                const lab = hexToOklab(hex);
                if (!matchesPattern(pattern, lab, baseHue, partner?.lab)) continue;
                if (!acceptsColor(lab)) continue;

                // 1色目は比較対象がなく、最小距離は Infinity。
                const distance = Math.min(...chosen.map(color => colorDistance(color.lab, lab)));
                if (distance > bestDistance) {
                    best = { hex, lab };
                    bestDistance = distance;
                }
                if (bestDistance >= threshold) break;
            }
            // 試行上限では、背景・ペンの条件を満たす最良候補を使う。
            if (!best) return null;
            chosen.push(best);
            if (pattern === 'pair' && !existing.length && chosen.length % 2 === 0) {
                const last = chosen.length - 1;
                if (chosen[last - 1].lab[0] < best.lab[0]) {
                    [chosen[last - 1], chosen[last]] = [best, chosen[last - 1]];
                }
            }
            if (baseHue === undefined) baseHue = hueOf(best.lab) ?? undefined;
        }
        return chosen.slice(existing.length).map(color => color.hex);
    }

    let revealTimer;
    let displayedColors = null;

    function finishReveal() {
        if (!displayedColors) return;
        clearTimeout(revealTimer);
        displayedColors = null;
        const colors = [...paletteColors, changeableColor];
        paletteColorsDiv.querySelectorAll('.palette-input').forEach((input, i) => {
            input.value = colors[i];
        });
        drawPreview();
    }

    // 色を直接編集するときは、カラーピッカーを開く前に確定色を表示する。
    paletteColorsDiv.addEventListener('pointerdown', finishReveal);
    paletteColorsDiv.addEventListener('focusin', finishReveal);

    function revealColors(previous) {
        const inputs = paletteColorsDiv.querySelectorAll('.palette-input');
        const colors = [...paletteColors, changeableColor];
        displayedColors = colors.map((_, i) => previous[i] ?? backgroundColor);
        inputs.forEach((input, i) => input.value = displayedColors[i]);
        let index = 0;
        function revealNext() {
            const input = inputs[index];
            displayedColors[index] = colors[index];
            input.value = colors[index];
            drawPreview();
            index++;
            if (index < colors.length) revealTimer = setTimeout(revealNext, 80);
            else displayedColors = null;
        }
        revealNext();
    }

    function randomizePalette() {
        const count = randomCount.value === '0' ? 2 + Math.floor(Math.random() * (paletteConfig.maxColors - 1))
            : Number(randomCount.value);
        const colors = generateRandomPalette(count, blackPenColor, backgroundColor);
        if (!colors) {
            alert(randomPaletteBtn.dataset.error);
            return;
        }
        const previous = displayedColors ?? [...paletteColors, changeableColor];
        changeableColor = colors.pop();
        paletteColors = colors;
        updateAll(previous);
        return true;
    }

    randomPaletteBtn.addEventListener('click', randomizePalette);
    generateRandom.addEventListener('click', () => {
        if (randomizePalette()) randomSettings.close();
    });

    // 色リスト描画
    function renderPaletteColors() {
        paletteColorsDiv.innerHTML = '';
        const colors = [...paletteColors, changeableColor];
        const last = colors.length - 1;

        // 編集後の右端を変更可能色として、従来の保存形式に戻す。
        function commitColors(mergeDuplicates = false) {
            changeableColor = colors[colors.length - 1];
            paletteColors = colors.slice(0, -1);
            if (mergeDuplicates) mergePaletteColors();
            updateAll();
        }

        function swapColors(a, b) {
            [colors[a], colors[b]] = [colors[b], colors[a]];
            commitColors();
        }

        colors.forEach((color, idx) => {
            const item = document.createElement('div');
            item.className = 'color-item';
            const colorInput = document.createElement('input');
            colorInput.type = 'color';
            colorInput.value = color;
            colorInput.className = 'palette-input';
            if (idx === last) colorInput.id = 'changeableColor';
            colorInput.addEventListener('input', () => {
                if (idx === last) {
                    changeableColor = colorInput.value;
                } else {
                    paletteColors[idx] = colorInput.value;
                }
                drawPreview();
            });
            colorInput.addEventListener('change', () => {
                colors[idx] = colorInput.value;
                commitColors(idx !== last);
            });
            item.appendChild(colorInput);

            function addControl(text, action, disabled = false) {
                const button = document.createElement('button');
                button.className = 'color-edit-btn';
                button.textContent = text;
                button.disabled = disabled;
                button.addEventListener('click', action);
                item.appendChild(button);
            }
            addControl('<', () => swapColors(idx, idx - 1), idx === 0);
            // 固定色と変更可能色を最低1色ずつ残す。
            if (colors.length > 2) {
                addControl('-', () => {
                    colors.splice(idx, 1);
                    commitColors();
                });
            }
            addControl('>', () => swapColors(idx, idx + 1), idx === last);
            paletteColorsDiv.appendChild(item);
        });

        if (paletteColors.length + 1 < paletteConfig.maxColors) {
            const addButton = document.createElement('button');
            addButton.textContent = '+';
            addButton.className = 'add-color-btn';
            addButton.addEventListener('click', () => {
                const existing = [...paletteColors, changeableColor];
                const colors = generateRandomPalette(1, blackPenColor, backgroundColor, existing);
                if (!colors) {
                    alert(randomPaletteBtn.dataset.error);
                    return;
                }
                paletteColors.push(...colors);
                updateAll();
            });
            paletteColorsDiv.insertBefore(addButton, paletteColorsDiv.lastElementChild);
        }
    }

    // パレット色重複除去（後ろを消す）
    function mergePaletteColors() {
        let seen = new Set();
        paletteColors = paletteColors.filter((color, idx) => {
            if (seen.has(color)) return false;
            seen.add(color);
            return true;
        });
    }

    function currentPaletteString() {
        return `${blackPenColor},${backgroundColor}|${paletteColors.join(',')}|${changeableColor}`;
    }

    let previousColorCount;
    // 出力更新
    function updateAll(previous = null) {
        clearTimeout(revealTimer);
        displayedColors = null;
        const count = paletteColors.length + 1;
        if (previousColorCount !== undefined && previousColorCount !== count && randomCount.value !== '0') {
            randomCount.value = String(count);
            updateRandomSettings();
        }
        previousColorCount = count;
        renderPaletteColors();
        paletteStr = currentPaletteString();
        updatePaletteUrlPreview();
        if (previous && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            revealColors(previous);
        } else {
            drawPreview();
        }
    }

    // 入力イベント
    blackPenColorInput.addEventListener('input', e => {
        blackPenColor = e.target.value;
        updateAll();
    });
    backgroundColorInput.addEventListener('input', e => {
        backgroundColor = e.target.value;
        updateAll();
    });

    // 変数→input要素へ反映
    function syncInputs() {
        blackPenColorInput.value = blackPenColor;
        backgroundColorInput.value = backgroundColor;
    }

    // パレットセット反映
    function applyPaletteSet(encodedStr) {
        setPalette(decodePalette(encodedStr));
    }

    function setPalette(str) {
        let [mainPart, palettePart, changeablePart] = str.split('|');
        let [bpc, bgc] = (mainPart || '').split(',');
        if(bpc) blackPenColor = bpc;
        if(bgc) backgroundColor = bgc;
        paletteColors = palettePart ? palettePart.split(',') : [...defaultColors];
        changeableColor = changeablePart || '#C3C3C3';
        syncInputs();
        updateAll();
    }

    // --- Preview rendering ---
    const previewCanvas = root.getElementById('previewCanvas');
    const previewCtx = previewCanvas ? previewCanvas.getContext('2d') : null;
    let importedPalette = null;

    function showImportedImage(image) {
        // 抽出対象の全体が見えるよう、縦横比を保って中央に収める。
        const { width, height } = previewCanvas;
        const sourceWidth = image.naturalWidth ?? image.width;
        const sourceHeight = image.naturalHeight ?? image.height;
        const scale = Math.min(width / sourceWidth, height / sourceHeight);
        const w = sourceWidth * scale, h = sourceHeight * scale;
        previewCtx.clearRect(0, 0, width, height);
        previewCtx.drawImage(image, (width - w) / 2, (height - h) / 2, w, h);
        importedPalette = paletteStr.toLowerCase();
    }

    host.addEventListener('paletteclose', () => {
        if (!importedPalette) return;
        importedPalette = null;
        drawPreview();
    });
    const previewImagePaths = [
        'palette_color1.png','palette_color2.png','palette_color3.png','palette_color4.png','palette_color5.png','palette_color6.png','palette_color7.png'
    ];
    let previewImages = [];
    let lineImage = null;

    function loadImage(src){
        return new Promise((resolve) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = () => resolve(null);
            img.src = new URL(src, paletteEditorURL);
        });
    }

    async function loadPreviewImages(){
        [lineImage, ...previewImages] = await Promise.all(
            ['palette_line.png', ...previewImagePaths].map(loadImage)
        );
        drawPreview();
    }

    function colorizeToCanvas(img, color){
        if(!img) return null;
        const cv = document.createElement('canvas');
        cv.width = img.naturalWidth || img.width;
        cv.height = img.naturalHeight || img.height;
        const ctx = cv.getContext('2d');
        ctx.clearRect(0,0,cv.width,cv.height);
        ctx.drawImage(img,0,0);
        ctx.globalCompositeOperation = 'source-in';
        ctx.fillStyle = color;
        ctx.fillRect(0,0,cv.width,cv.height);
        ctx.globalCompositeOperation = 'source-over';
        return cv;
    }

    function drawPreview(){
        if (!previewCtx || !paletteColors) return;
        // 色の入力中は保存用の paletteStr がまだ更新されていない。
        if (importedPalette && currentPaletteString().toLowerCase() === importedPalette) return;
        importedPalette = null;
        // clear and fill background
        previewCtx.clearRect(0,0,previewCanvas.width,previewCanvas.height);
        previewCtx.fillStyle = backgroundColor;
        previewCtx.fillRect(0,0,previewCanvas.width,previewCanvas.height);

        // draw palette color layers (palette_color1..7)
        for(let i=0;i<7;i++){
            const img = previewImages[i];
            const color = i < paletteColors.length ? (displayedColors ?? paletteColors)[i] : null;
            if(!img || !color) continue;
            const colored = colorizeToCanvas(img, color);
            if(colored) previewCtx.drawImage(colored, 0, 0, previewCanvas.width, previewCanvas.height);
        }

        // draw line layer with pen color
        if(lineImage){
            const coloredLine = colorizeToCanvas(lineImage, blackPenColor);
            if(coloredLine) previewCtx.drawImage(coloredLine, 0, 0, previewCanvas.width, previewCanvas.height);
        }
    }

    PaletteImage.setup({
        root,
        localize, hexToOklab,
        getColorFilter: () => makeBaseColorFilter(blackPenColor, backgroundColor),
        current: () => ({ pen: blackPenColor, background: backgroundColor, colors: [...paletteColors, changeableColor] }),
        apply({ pen, background, colors }, image) {
            if (pen) blackPenColor = pen;
            if (background) backgroundColor = background;
            paletteColors = colors.slice(0, -1);
            changeableColor = colors[colors.length - 1];
            syncInputs();
            updateAll();
            if (image) showImportedImage(image);
        }
    });
    setLocaleLabels();
    // オフラインで初めて一覧を開く場合にも使えるようにする
    for (const icon of ['lock.svg', 'unlock.svg', 'delete.svg']) {
        new Image().src = images + icon;
    }
    loadPreviewImages();

    return function open(value, params = new URLSearchParams()) {
        const encoded = params.get('p');
        previousColorCount = undefined;
        setPalette(encoded ? decodePalette(encoded) : value);
        initializeRandomSettings(params);
        renderPaletteSetList();
        if (embedded) backButton.focus({ preventScroll: true });
    };
}
