export function convertSpkiToPem(spkiBuffer) {
    const base64 = btoa(String.fromCharCode(...new Uint8Array(spkiBuffer)));
    const formatted = base64.match(/.{1,64}/g).join('\n');
    return `-----BEGIN PUBLIC KEY-----\n${formatted}\n-----END PUBLIC KEY-----`;
}

export async function generateECDHKeyPair() {
    const keyPair = await window.crypto.subtle.generateKey(
        {
            name: "ECDH",
            namedCurve: "P-256",
        },
        true,
        ["deriveBits"]
    );
    const publicKeySpki = await window.crypto.subtle.exportKey("spki", keyPair.publicKey);
    const publicKeyPem = convertSpkiToPem(publicKeySpki);

    return {
        privateKey: keyPair.privateKey,
        publicKey: keyPair.publicKey,
        publicKeyPem,
    };
}



export async function deriveSharedSecret(privateKey, serverPublicKey) {
    const shared = await window.crypto.subtle.deriveBits(
        {
            name: "ECDH",
            public: serverPublicKey,
        },
        privateKey,
        256
    );
    return new Uint8Array(shared);
}










async function importPemPublicKey(pem) {
    const pemHeader = "-----BEGIN PUBLIC KEY-----";
    const pemFooter = "-----END PUBLIC KEY-----";

    const pemContents = pem
        .replace(pemHeader, "")
        .replace(pemFooter, "")
        .replace(/\s/g, "");

    const binaryDer = Uint8Array.from(atob(pemContents), c => c.charCodeAt(0));

    return await window.crypto.subtle.importKey(
        "spki",
        binaryDer.buffer,
        {
            name: "ECDH",
            namedCurve: "P-256"
        },
        true,
        []
    );
}




// === Основная функция хендшейка ===
export async function handshake(websocket, inMessages, send) {
    const clientKeys = await generateECDHKeyPair();
    const KEYS = {
        "ecdh": {
            'client': {
                'private_key': clientKeys['privateKey'],
                'public_key': clientKeys['publicKey'],
                'public_key_pem': clientKeys['publicKeyPem']
            }
        }
    };

    return new Promise((resolve, reject) => {
        // websocket.onmessage = async (event) => {
while ("handshake_msg" in Object.keys(inMessages))     {
    try {
                let pem;
                const event = inMessages.findIndex(item => item.type === "handshake_msg");
                if (typeof inMessages === 'string') {
                    pem = event.data;
                } else if (event.data instanceof Blob) {
                    pem = event.data.text();
                } else if (event.data instanceof ArrayBuffer) {
                    pem = new TextDecoder().decode(event.data);
                } else {
                    throw new Error("Unknown message data type");
                }

                KEYS['ecdh']['server'] = {};
                KEYS['ecdh']['server']['pub_key_pem'] = pem;

                const serverPublicKey = importPemPublicKey(pem);
                KEYS['ecdh']['server']['pub_key'] = serverPublicKey;

                const sharedSecret = deriveSharedSecret(clientKeys.privateKey, serverPublicKey);

                // Преобразуем raw shared secret в CryptoKey
                const aesKey = crypto.subtle.importKey(
                    "raw",
                    sharedSecret,
                    { name: "AES-GCM" },
                    true,
                    ["encrypt", "decrypt"]
                );

                KEYS['key'] = aesKey;

                resolve(KEYS); // 🔥 теперь возвращается ПОСЛЕ получения server key
            } catch (err) {
                console.error("Handshake error:", err);
                reject(err);
            }
        };

        if (websocket.readyState === WebSocket.OPEN) {
            // websocket.send(JSON.stringify({
            //     "type": "handshake_request",
            //     "client_public_key": KEYS['ecdh']['client']['public_key_pem'],
            // }));
            send({
                    "type": "handshake_request",
                    "client_public_key": KEYS['ecdh']['client']['public_key_pem'],
                });
        } else {
            reject(new Error("WebSocket is not open."));
        }
    });
}




export async function encrypt(data: string, key: CryptoKey): Promise<Uint8Array> {
    const encodedData = new TextEncoder().encode(data);
    const nonce = crypto.getRandomValues(new Uint8Array(12));

    const encrypted = await crypto.subtle.encrypt(
        { name: "AES-GCM", iv: nonce },
        key,
        encodedData
    );

    const encryptedBytes = new Uint8Array(encrypted);
    const tagLength = 16;

    const tag = encryptedBytes.slice(encryptedBytes.length - tagLength);
    const ciphertext = encryptedBytes.slice(0, encryptedBytes.length - tagLength);

    const result = new Uint8Array(nonce.length + tag.length + ciphertext.length);
    result.set(nonce, 0);
    result.set(tag, nonce.length);
    result.set(ciphertext, nonce.length + tag.length);

    return result;
}

export async function decrypt(encryptedData: ArrayBuffer | Uint8Array, key: CryptoKey): Promise<string> {

    // Если это ArrayBuffer — обернуть в Uint8Array
    if (!(encryptedData instanceof Uint8Array)) {
        encryptedData = new Uint8Array(encryptedData);
    }

    const nonceLength = 12;
    const tagLength = 16;

    const nonce = encryptedData.subarray(0, nonceLength);
    const tag = encryptedData.subarray(nonceLength, nonceLength + tagLength);
    const ciphertext = encryptedData.subarray(nonceLength + tagLength);

    const ciphertextWithTag = new Uint8Array(ciphertext.length + tag.length);
    ciphertextWithTag.set(ciphertext, 0);
    ciphertextWithTag.set(tag, ciphertext.length);

    const decryptedBuffer = await crypto.subtle.decrypt(
        {
            name: "AES-GCM",
            iv: nonce,
        },
        key,
        ciphertextWithTag
    );

    return new TextDecoder().decode(decryptedBuffer);
}


export async function loadKey() {
    const base64Key = localStorage.getItem("DC1_SRV_KEY");
    if (base64Key) {
        const raw = Uint8Array.from(atob(base64Key), c => c.charCodeAt(0));
        const key = await crypto.subtle.importKey(
            "raw",
            raw,
            { name: "AES-GCM" },
            false,
            ["encrypt", "decrypt"]
        );
        return key;  // если ты используешь объект KEYSS['key']
    }
}