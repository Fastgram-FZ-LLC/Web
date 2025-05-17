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
export async function handshake(websocket) {
    const clientKeys = await generateECDHKeyPair();
    let KEYS = {
        "ecdh": {
            'client': {
                'private_key': clientKeys['privateKey'],
                'public_key': clientKeys['publicKey'],
                'public_key_pem': clientKeys['publicKeyPem']
            }
        }
    }
    websocket.send(JSON.stringify({
        "type": "handshake_request",
        "client_public_key": KEYS['ecdh']['client']['public_key_pem'],
    }))

    websocket.onmessage = async (event) => {
        const pem = await event.data.text();


        try {
            const serverPublicKey = await importPemPublicKey(pem);
            const sharedSecret = await deriveSharedSecret(clientKeys.privateKey, serverPublicKey);

        } catch (err) {
            console.error("Handshake error:", err);
        }
    };


}