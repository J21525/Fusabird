// react-query needs comparable keys and functions can't be serialized,
// so each loader gets a stable identifier.
const functionIds = new WeakMap();
let nextId = 0;

export const getFunctionId = (fn) => {
  if (!functionIds.has(fn)) {
    functionIds.set(fn, `fn${nextId}`);
    nextId += 1;
  }
  return functionIds.get(fn);
};
