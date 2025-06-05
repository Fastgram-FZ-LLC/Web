import { openDB } from 'idb';

let dbPromise = null;

export function initDB(dbName, storeName) {
    if (!dbPromise) {
        dbPromise = openDB(dbName, 1, {
            upgrade(db) {
                if (!db.objectStoreNames.contains(storeName)) {
                    db.createObjectStore(storeName);
                }
            },
        });
    }
    return dbPromise;
}

export default async function dbmgr(dbName, storeName, operation, data = {}) {
    const db = await initDB(dbName, storeName);

    switch (operation) {
        case "get":
            return db.get(storeName, data.key);
        case "set":
            return db.put(storeName, data.value, data.key);
        case "del":
            return db.delete(storeName, data.key);
        case "clear":
            return db.clear(storeName);
        case "keys":
            return db.getAllKeys(storeName);
        default:
            throw new Error("Unknown operation: " + operation);
    }
}


export async function get(dbPromise, table, key) {
    return (await dbPromise).get(table, key);
}

export async function set(dbPromise, table, key, val) {
    return (await dbPromise).put(table, val, key);
}

export async function del(dbPromise, table, key) {
    return (await dbPromise).delete(table, key);
}

export async function clear(dbPromise, table) {
    return (await dbPromise).clear(table);
}

export async function keys(dbPromise, table) {
    return (await dbPromise).getAllKeys(table);
}