// Firestore-shaped store for tests and offline preview only. Transactions queue,
// enforce read-before-write ordering and commit atomically on success.
export function memory() {
  const records = new Map();
  let n = 0,
    tail = Promise.resolve();
  function collection(key, filters = [], sort, cap = Infinity) {
    const doc = (name = "d" + ++n) => {
      const path = key + "/" + name;
      const ref = {
        id: name,
        path,
        collection: (x) => collection(path + "/" + x),
        get: async () => {
          const value = structuredClone(records.get(path));
          return { id: name, exists: !!value, ref, data: () => value };
        },
      };
      return ref;
    };
    return {
      doc,
      where: (key2, op, value) =>
        collection(key, [...filters, [key2, op, value]], sort, cap),
      limit: (n) => collection(key, filters, sort, n),
      select: (...fields) => ({
        get: async () => {
          const snap = await collection(key, filters, sort, cap).get();
          return {
            ...snap,
            docs: snap.docs.map((d) => ({
              ...d, data: () => Object.fromEntries(fields.map((f) => [f, d.data()[f]])),
            })),
          };
        },
      }),
      orderBy: (k, o) => collection(key, filters, [k, o], cap),
      get: async () => {
        const docs = await Promise.all(
          [...records.keys()]
            .filter(
              (k) =>
                k.startsWith(key + "/") &&
                !k.slice(key.length + 1).includes("/"),
            )
            .map((k) => doc(k.slice(key.length + 1)).get()),
        );
        const out = docs.filter((d) =>
          filters.every(([k, op, v]) =>
            op === "array-contains"
                ? d.data()[k]?.includes(v)
                : op === "==" ? d.data()[k] === v : d.data()[k] <= v,
          ),
        );
        if (sort)
          out.sort(
            (a, b) =>
              (a.data()[sort[0]] - b.data()[sort[0]]) *
              (sort[1] === "desc" ? -1 : 1),
          );
        return { docs: out.slice(0, cap), size: out.length };
      },
    };
  }
  function runTransaction(fn) {
    const run = tail.then(async () => {
      const writes = [];
      const result = await fn({
        get: (ref) => {
          if (writes.length) throw Error("Read after write");
          return ref.get();
        },
        set: (ref, value) => writes.push([ref.path, value]),
        update: (ref, value) => {
          if (!records.has(ref.path)) throw Error("Missing record");
          writes.push([ref.path, { ...records.get(ref.path), ...value }]);
        },
        create: (ref, value) => {
          if (records.has(ref.path)) throw Error("Duplicate key");
          writes.push([ref.path, value]);
        },
        delete: (ref) => writes.push([ref.path, null]),
      });
      for (const [k, v] of writes) {
        if (v === null) records.delete(k);
        else records.set(k, structuredClone(v));
      }
      return result;
    });
    tail = run.catch(() => {});
    return run;
  }
  return { collection, runTransaction, records };
}
