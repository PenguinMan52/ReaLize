"use strict";

// A single record keeps the folder hierarchy and cover blobs in one transaction.
const logStore = (() => {
  let db;
  let revision;

  function transact(update) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction("logs", "readwrite");
      const store = tx.objectStore("logs");
      const request = store.get("home");
      let record;
      request.onsuccess = () => {
        try {
          record = update(request.result);
          if (record !== request.result) store.put(record, "home");
        } catch (error) {
          reject(error);
          tx.abort();
        }
      };
      tx.onabort = () => reject(tx.error);
      tx.oncomplete = () => {
        revision = record.revision;
        resolve(record.root);
      };
    });
  }

  async function open(initialLog) {
    db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("ReaLize", 1);
      request.onupgradeneeded = () => request.result.createObjectStore("logs");
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
    return transact(existing => {
      if (existing) return existing;
      const legacy = localStorage.getItem("realize.v1");
      return { revision: 1, root: initialLog(legacy ? JSON.parse(legacy) : null) };
    });
  }

  function save(root) {
    return transact(current => {
      if (!current || current.revision !== revision) {
        throw new Error("Another tab changed this log. Copy your edits and reload before saving.");
      }
      return { revision: revision + 1, root };
    });
  }

  return { open, save };
})();
