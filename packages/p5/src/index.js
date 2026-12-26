// p5.js for the IDE: the library itself, and what it knows.
const read = async (name, as) => {
  const answer = await fetch(new URL(name, import.meta.url));
  if (!answer.ok) throw new Error(`${name}: ${answer.status}`);
  return answer[as]();
};
let all = null;
/** { library: bytes of p5.min.js, names: { all, vector }: [[name, signature, about, type]] } */
export default () => all ??= Promise.all([read("./p5.min.js", "arrayBuffer"), read("./names.json", "json")]).then(([library, names]) => ({ library: new Uint8Array(library), names }), e => {
  all = null; // the next project tries again
  throw e;
});
