import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {generateSitemap} from '../scripts/generate-sitemap.mjs';

async function fixture(movies,expected=movies.length,genres=[{id:'28',name:'Action'},{id:'35',name:'Comedy'}]){
 const dir=await mkdtemp(join(tmpdir(),'trailertube-sitemap-'));
 await mkdir(join(dir,'data'));
 await writeFile(join(dir,'data/catalog.json'),JSON.stringify({feedShards:['feed-0000.json'],overview:{feedCount:expected}}));
 await writeFile(join(dir,'data/feed-0000.json'),JSON.stringify(movies));
 if(genres)await writeFile(join(dir,'data/genres.json'),JSON.stringify(genres));
 return dir;
}
const movie=id=>({id:String(id),title:`Film ${id}`,description:`Plot ${id}`,trailer:'abcdefghijk',trailerPublishedAt:id===20001?'2025-05-01T12:00:00.000Z':undefined,playable:true,genreIds:id%2?['28']:['35'],duration:90});
async function writeStatic(dir,{hubs=true,playlists=['action-adventure'],watchIds=[]}={}){
 if(hubs)for(const name of ['about.html','categories.html','playlists.html'])await writeFile(join(dir,name),'');
 if(playlists.length){await mkdir(join(dir,'p'),{recursive:true});for(const id of playlists)await writeFile(join(dir,'p',`${id}.html`),'')}
 if(watchIds.length){await mkdir(join(dir,'watch'),{recursive:true});await Promise.all(watchIds.map(id=>writeFile(join(dir,'watch',`${id}.html`),'')))}
}

test('sitemaps list only already-static pages, keep video markup, and omit feed movies or browse URLs without HTML',async()=>{
 const dir=await fixture([movie(1),movie(20001),movie(99999)]);
 try{
  await writeStatic(dir,{playlists:['action-adventure','comedy'],watchIds:[1,20001]});
  const result=await generateSitemap(dir);
  assert.equal(result.urls,7);
  assert.equal(result.maps,1);
  const index=await readFile(join(dir,'sitemap.xml'),'utf8'),first=await readFile(join(dir,'sitemap-0001.xml'),'utf8'),robots=await readFile(join(dir,'robots.txt'),'utf8');
  assert.match(index,/sitemap-0001\.xml/);
  assert.equal((first.match(/<url>/g)||[]).length,7);
  assert.match(first,/xmlns:video="http:\/\/www\.google\.com\/schemas\/sitemap-video\/1\.1"/);
  for(const path of ['/','/about','/categories','/playlists','/p/action-adventure','/watch/1','/watch/20001'])assert.match(first,new RegExp(`<loc>https://trailer\\.terryso\\.dev${path.replaceAll('/','\\/')}</loc>`));
  assert.doesNotMatch(first,/<loc>https:\/\/trailer\.terryso\.dev\/browse\?category=28<\/loc>/);
  assert.doesNotMatch(first,/<loc>https:\/\/trailer\.terryso\.dev\/p\/comedy<\/loc>/);
  assert.doesNotMatch(first,/<loc>https:\/\/trailer\.terryso\.dev\/watch\/99999<\/loc>/);
  assert.match(first,/<loc>https:\/\/trailer\.terryso\.dev\/watch\/20001<\/loc><lastmod>\d{4}-\d{2}-\d{2}<\/lastmod><video:video><video:thumbnail_loc>https:\/\/i\.ytimg\.com\/vi\/abcdefghijk\/hqdefault\.jpg<\/video:thumbnail_loc><video:title>Film 20001<\/video:title><video:description>Plot 20001<\/video:description><video:player_loc>https:\/\/www\.youtube\.com\/embed\/abcdefghijk<\/video:player_loc><video:duration>90<\/video:duration><video:publication_date>2025-05-01T12:00:00Z<\/video:publication_date><\/video:video>/);
  const staticUrl=first.match(/<url><loc>https:\/\/trailer\.terryso\.dev\/categories<\/loc>(.*?)<\/url>/);
  assert.ok(staticUrl);assert.doesNotMatch(staticUrl[1],/video:video/);
  assert.match(robots,/Sitemap: https:\/\/trailer\.terryso\.dev\/sitemap\.xml/);
  assert.match(robots,/Disallow: \/search/);
  assert.match(robots,/Disallow: \/adult/);
  assert.doesNotMatch(robots,/Disallow: \/person/);
  assert.doesNotMatch(first,/\/adult|\/search|\/history/);
 }finally{await rm(dir,{recursive:true,force:true})}
});

test('sitemaps split below the protocol limit',async()=>{
 const dir=await fixture([movie(20001)]);
 try{
  const watchIds=Array.from({length:20000},(_,i)=>i+1);
  watchIds.push(20001);
  await writeStatic(dir,{playlists:['action-adventure'],watchIds});
  const result=await generateSitemap(dir);
  assert.equal(result.urls,20006);
  assert.equal(result.maps,2);
  const index=await readFile(join(dir,'sitemap.xml'),'utf8'),first=await readFile(join(dir,'sitemap-0001.xml'),'utf8'),second=await readFile(join(dir,'sitemap-0002.xml'),'utf8');
  assert.match(index,/sitemap-0001\.xml/);assert.match(index,/sitemap-0002\.xml/);
  assert.equal((first.match(/<url>/g)||[]).length,20000);
  assert.equal((second.match(/<url>/g)||[]).length,6);
  assert.match(second,/<loc>https:\/\/trailer\.terryso\.dev\/watch\/20001<\/loc>/);
  assert.match(second,/<video:video><video:thumbnail_loc>https:\/\/i\.ytimg\.com\/vi\/abcdefghijk\/hqdefault\.jpg<\/video:thumbnail_loc><video:title>Film 20001<\/video:title><video:description>Plot 20001<\/video:description><video:player_loc>https:\/\/www\.youtube\.com\/embed\/abcdefghijk<\/video:player_loc><video:duration>90<\/video:duration><video:publication_date>2025-05-01T12:00:00Z<\/video:publication_date><\/video:video>/);
  assert.doesNotMatch(first+second,/<loc>https:\/\/trailer\.terryso\.dev\/browse\?category=/);
 }finally{await rm(dir,{recursive:true,force:true})}
});

test('generation rejects an inconsistent or duplicate feed',async()=>{
 const dir=await fixture([movie(1),movie(1)]);
 try{await assert.rejects(generateSitemap(dir),/duplicate/)}finally{await rm(dir,{recursive:true,force:true})}
 const incomplete=await fixture([movie(1)],2);
 try{await assert.rejects(generateSitemap(incomplete),/count/)}finally{await rm(incomplete,{recursive:true,force:true})}
});
