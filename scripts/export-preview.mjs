import {cp,mkdir,readFile,writeFile} from 'node:fs/promises';
await mkdir('dist/_next',{recursive:true});
await cp('.next/static','dist/_next/static',{recursive:true});
await cp('public','dist',{recursive:true});
await cp('.next/server/app/index.html','dist/index.html');
console.log('Offline preview exported to dist/. API routes run with npm start.');
