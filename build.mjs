import fs from 'node:fs';
import path from 'node:path';
const root=path.dirname(new URL(import.meta.url).pathname);
function expand(name,stack=[]) {if(stack.includes(name))throw Error('Include loop');return fs.readFileSync(path.join(root,name),'utf8').replace(/<!-- include: ([a-zA-Z0-9_./-]+) -->/g,(_,p)=>{if(!/^(pages|components)\//.test(p)||p.includes('..'))throw Error('Invalid include');return expand(p,[...stack,name]);});}
fs.writeFileSync(path.join(root,'index.html'),expand('index.template.html'));
console.log('Đã tạo index.html');
