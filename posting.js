// 画面遷移と描画は呼び出し側で扱う。保存キーは既存のWeb版と共通。
function createPostingClient({ storage, request, redirectUri, development = false }) {
    const mastodonServerDataMain = {
        "mistodon.cloud": {
            app_type: "mistodon",
            hostname: "mistodon.cloud",
            client_id:"kxcPRIOf0YfLnd_RP9kzjycaRdxiAAJfS2yPCYopB-4",
            client_secret:"lDCqUUok59GkUUfbOcLKVU4n1H8vOM3s97bB6KC6bZ4",
        },
        "fedibird.com": {
            app_type: "mastodon",
            hostname: "fedibird.com",
            client_id:"5BeHayqwh2hVzj_rWA_JwITrUs1u5jX3nkFd32b6JTE",
            client_secret:"PsMoMYAj4qXwBH36NGGAhJA2SjytPvbY9m9GAJ1Erl8",
        },
        "pawoo.net": {
            app_type: "mastodon",
            hostname: "pawoo.net",
            client_id:"zOFX6S8B6SIrRNktQbbEAy_R_Nuah9yHWeuDsFCqHpM",
            client_secret:"3P6EWn-MA3ZK8HA1RDNdilnAzfOM8OGkmw9Ipr-uWvw",
        },
        "social.vivaldi.net": {
            app_type: "mastodon",
            hostname: "social.vivaldi.net",
            client_id:"tbOnSdwUzVSJFK830t7Uy_z_M95nHZ7UBwVPS1Vgltw",
            client_secret:"NAEhDNKn0-75uz5psais6he26ZnkkBRImlDUtWeQDbs",
        },
    };
    const mastodonServerDataDev = {
        "mistodon.cloud": {
            app_type: "mistodon",
            hostname: "mistodon.cloud",
            client_id:"ahEQR-_jEZYLC1UjgBx9M5yJGFtmzxunRPCjqGz-ZAY",
            client_secret:"D9_84dg-8gDfuXe4Qp2wrEwbWfJEMxdIoNjlCHHBgt0",
        },
        "fedibird.com": {
            app_type: "mastodon",
            hostname: "fedibird.com",
            client_id:"kS_5YdvHvVYor577pNlro2FXEazbp91f79QACC4gkKo",
            client_secret:"ciPBpCvLc6UuAY5ljuKH6wXffCcVC_-9CswTmgvO7Gw",
        },
        "pawoo.net": {
            app_type: "mastodon",
            hostname: "pawoo.net",
            client_id:"NpSF1ecT6DMWbJ_jubfst8izkLMT0wucNvlplW0CIoA",
            client_secret:"yVuZae0um2mwTHtEWVHi614FwG4OpVnZiY4E-paGaRQ",
        },
        "social.vivaldi.net": {
            app_type: "mastodon",
            hostname: "social.vivaldi.net",
            client_id:"Ne7kEjFyWPypJfogOzWrBNN5Yeytgt9mjnPrW-rjAO0",
            client_secret:"IyQl0JURx-I-SZ3easfikM5ajQgp1qcQ3d-aJsxV9V0",
        },
    };
    const misskeyServerData = {
        "tanoshii.site": {
            app_type: "misskey",
            hostname: "tanoshii.site",
        },
        "sushi.ski": {
            app_type: "misskey",
            hostname: "sushi.ski",
        },
        "misskey.io": {
            app_type: "misskey",
            hostname: "misskey.io",
        },
        "misskey.favskey.online": {
            app_type: "misskey",
            hostname: "misskey.favskey.online",
        },
    };
    const servers = {
        ...(development ? mastodonServerDataDev : mastodonServerDataMain),
        ...misskeyServerData
    };
    const destinationKey = 'destinationservernamekey';
    const mastodonKey = 'accesstokenkey';
    const misskeyKey = host => 'destinationmisskeyserveraccesstokenkey_' + host;
    const hostName = storage.getItem(destinationKey) || 'mistodon.cloud';
    const app = servers[hostName] ?? { app_type: 'misskey', hostname: hostName };
    const isMisskey = app.app_type === 'misskey';
    const tokenKey = isMisskey ? misskeyKey(hostName) : mastodonKey;
    const serverUrl = 'https://' + hostName;
    let token = storage.getItem(tokenKey);

    function authorizationUrl(server) {
        const origin = 'https://' + server.hostname;
        if (server.app_type === 'misskey') {
            const session = crypto.randomUUID();
            storage.setItem('miauth_session', session);
            return origin + '/miauth/' + session + '?' + new URLSearchParams({
                name: 'rakugaki_pao', callback: redirectUri, permission: 'write:notes,write:drive'
            });
        }
        return origin + '/oauth/authorize?' + new URLSearchParams({
            response_type: 'code', redirect_uri: redirectUri, scope: 'write', client_id: server.client_id
        });
    }

    // 保存済みのMisskey認証を再利用できる場合は再読み込みだけでよい。
    function selectServer(host) {
        const server = servers[host] ?? { app_type: 'misskey', hostname: host };
        storage.setItem(destinationKey, host);
        storage.removeItem(mastodonKey);
        if (server.app_type === 'misskey' && storage.getItem(misskeyKey(host))) return null;
        return authorizationUrl(server);
    }

    async function findMisskeyServer(input) {
        const value = input.trim();
        const url = new URL(/^https?:\/\//i.test(value) ? value : 'https://' + value);
        if (url.protocol !== 'https:' || url.username || url.password) throw new TypeError('Invalid URL');
        return await isMisskeyUrl(url.origin) ? url.host : null;
    }

    async function isMisskeyUrl(url) {
        const apiMetaUrl = `${url}/api/meta`;
        try {
            const response = await request(apiMetaUrl, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: "{}"
            });
            if (!response.ok) return false;
            const data = await response.json();
            const misskeyKeys = ["version", "name", "features"];
            const hitCount = misskeyKeys.filter(key => key in data).length;
            return hitCount >= 2;   // Misskey 固有のキーが複数存在していれば Misskey と判定
        } catch (e) {
            return false; // fetch 失敗 → Misskey でない
        }
    }

    async function authenticate(params) {
        if (token) return 'ready';
        const code = params.get('code');
        const session = params.get('session');
        if (isMisskey && session && session === storage.getItem('miauth_session')) {
            const response = await request(serverUrl + '/api/miauth/' + encodeURIComponent(session) + '/check', {
                method: 'POST'
            });
            const data = await response.json();
            storage.removeItem('miauth_session');
            if (response.ok && data.ok) token = data.token;
        } else if (!isMisskey && code) {
            const response = await request(serverUrl + '/oauth/token', {
                method: 'POST',
                body: new URLSearchParams({
                    code, client_id: app.client_id, client_secret: app.client_secret,
                    grant_type: 'authorization_code', redirect_uri: redirectUri, scope: 'write'
                })
            });
            if (!response.ok) return 'reauthorize';
            token = (await response.json()).access_token;
        } else {
            return 'idle';
        }
        if (token) storage.setItem(tokenKey, token);
        return 'reload';
    }

    async function send(path, body) {
        const headers = { Authorization: 'Bearer ' + token };
        if (!(body instanceof FormData)) {
            headers['Content-Type'] = 'application/json';
            body = JSON.stringify(body);
        }
        const response = await request(serverUrl + path, { method: 'POST', headers, body });
        if (response.status === 401) {
            token = null;
            storage.removeItem(tokenKey);
        }
        if (!response.ok) throw response;
        return response;
    }

    async function post({ image, filename, text, visibility, sensitive }) {
        const form = new FormData();
        form.append('file', image, filename);
        if (isMisskey) form.append('isSensitive', sensitive);
        const upload = await send(isMisskey ? '/api/drive/files/create' : '/api/v1/media', form);
        const file = await upload.json();
        if (!file.id) throw new Error('Missing uploaded file ID');
        if (isMisskey) {
            await send('/api/notes/create', {
                text, fileIds: [file.id], visibility: convertVisibilityForMisskey(visibility)
            });
        } else {
            await send('/api/v1/statuses', { status: text, media_ids: [file.id], visibility, sensitive });
        }
    }

    function convertVisibilityForMisskey(mastodonVisibility) {
        switch (mastodonVisibility) {
            case "public": return "public";
            case "unlisted": return "home";
            case "private": return "followers";
            case "direct": return "specified";
            default: return "public";
        }
    }

    return {
        hostName, appType: app.app_type, serverNames: Object.keys(servers),
        selectServer, findMisskeyServer, authenticate, post,
        reauthorize: () => authorizationUrl(app)
    };
}
