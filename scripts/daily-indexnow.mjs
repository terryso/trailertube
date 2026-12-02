import {readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {submitIndexNow} from './submit-indexnow.mjs';

// Push the current build's URLs to IndexNow only when the deployed catalog
// snapshot changed since the last push, so repeated scheduled runs are free.
const STATE='.cache/indexnow-last.json';

export async function dailyIndexNow(outputDir,{stateFile,fetcher}={}){
 const statePath=stateFile??new URL(`../${STATE}`,import.meta.url).pathname;
 const catalog=JSON.parse(await readFile(join(outputDir,'data/catalog.json'),'utf8'));
 const version=catalog.generatedAt;
 let previous=null;try{previous=JSON.parse(await readFile(statePath,'utf8')).version}catch(e){if(e.code!=='ENOENT')throw e}
 if(previous===version)return {skipped:true,reason:'unchanged-snapshot',version};
 const result=await submitIndexNow(outputDir,{fetcher});
 await writeFile(statePath+'.tmp',JSON.stringify({version,submitted:result.submitted,at:new Date().toISOString()}));
 const {rename}=await import('node:fs/promises');await rename(statePath+'.tmp',statePath);
 return {...result,version};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const result=await dailyIndexNow(resolve(process.argv[2]||'dist'));
 console.log(result.skipped?`IndexNow skipped (${result.reason})`:`IndexNow pushed ${result.submitted} URLs for ${result.version}`);
}
