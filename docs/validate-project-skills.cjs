// Dependency-free structural check for the deliberately restricted YAML emitted here.
// This is not a general YAML parser or the official skill-creator validator.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(process.argv[2] || 'agent-setup/project-skills');
const expected = ['circuit-analysis','mna-solver','component-creation','circuit-template','math-explanation','oscilloscope','ui-design','circuit-validation','code-review','project-memory','token-efficiency','github-deploy'];
let failures = 0, refs = 0;
const fail = message => { failures++; console.error('FAIL ' + message); };
const folders = fs.readdirSync(root, {withFileTypes:true}).filter(e => e.isDirectory()).map(e => e.name);
if (folders.length !== expected.length) fail('Expected exactly 12 skill folders');
for (const name of expected) {
  try {
    const dir = path.join(root,name), file = path.join(dir,'SKILL.md');
    const raw = fs.readFileSync(file,'utf8').replace(/\r\n/g,'\n');
    const match = raw.match(/^---\nname: ([a-z0-9-]+)\ndescription: ("[^\n]+")\n---\n([\s\S]+)$/);
    if (!match) throw Error('Frontmatter must contain only name and a quoted one-line description');
    if (match[1] !== name || name.length > 64) throw Error('Invalid or mismatched name');
    // JSON double-quoted strings without escapes are a valid YAML scalar subset.
    const description = JSON.parse(match[2]);
    if (!description.trim() || description.length > 1024 || /[<>]/.test(description)) throw Error('Invalid description');
    if (match[3].split('\n').length >= 500 || /TODO|TBD/.test(raw)) throw Error('Unfinished or oversized body');
    for (const link of raw.matchAll(/\]\((references\/[^)]+)\)/g)) {
      const target = path.resolve(dir,link[1]);
      if (!target.startsWith(dir + path.sep) || !fs.statSync(target).isFile()) throw Error('Broken reference: '+link[1]);
      refs++;
    }
    console.log('PASS ' + name);
  } catch (error) { fail(name + ': ' + error.message); }
}
const mapping = fs.readFileSync(path.join(__dirname,'agent-skills.md'),'utf8');
const agentRoot = path.join(__dirname,'..','.codex','agents');
for (const file of fs.readdirSync(agentRoot).filter(f => f.endsWith('.toml'))) {
  if (!mapping.includes('| ' + path.basename(file,'.toml'))) fail('Unmapped role: '+file);
}
for (const name of expected) if (!mapping.includes(name)) fail('Unmapped skill: '+name);
console.log(JSON.stringify({root,skills:expected.length,references:refs,failures}));
process.exitCode = failures ? 1 : 0;
