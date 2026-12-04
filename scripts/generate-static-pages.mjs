import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {makeCuratedPlaylists,curatedPlaylistCanonicalPath,isStandaloneCuratedPlaylist} from '../src/curated-playlists.js';

const origin='https://trailer.terryso.dev';
const escapeHtml=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const text=value=>escapeHtml(String(value||'').trim().replace(/\s+/g,' '));

export async function generateStaticPages(outputDir){
 const readJson=async path=>JSON.parse(await readFile(path,'utf8'));
 const dataDir=join(outputDir,'data'),manifest=await readJson(join(dataDir,'catalog.json'));
 if(!Array.isArray(manifest.feedShards)||!Number.isSafeInteger(manifest.overview?.feedCount))throw new Error('Catalog does not contain a verifiable trailer feed');
 const movies=[];
 for(const name of manifest.feedShards){
  if(!/^feed-\d{4,}\.json$/.test(name))throw new Error('Invalid feed shard name');
  for(const movie of await readJson(join(dataDir,name)))movies.push(movie);
 }
 if(movies.length!==manifest.overview.feedCount)throw new Error('Trailer feed count does not match its manifest');
 let genres=[];try{genres=await readJson(join(dataDir,'genres.json'));if(!Array.isArray(genres)||genres.some(g=>!/^\d+$/.test(String(g?.id))||typeof g?.name!=='string'||!g.name.trim()))throw Error('Invalid genre list')}catch(e){if(e.code!=='ENOENT')throw e}
 const playlists=makeCuratedPlaylists(movies);
 if(!playlists.length)throw new Error('No curated playlists are available');
 const template=await readFile(join(outputDir,'index.html'),'utf8');
 if(!template.includes('<div id="root"></div>')||!/<title>[^<]*<\/title>/.test(template)||!/<meta name="description"[^>]*\/>/.test(template))throw new Error('Unexpected HTML template');
 const page=({path,canonicalPath=path,title,description,h1,body})=>template
  .replace(/<title>[^<]*<\/title>/,`<title>${escapeHtml(title)}</title>`)
  .replace(/<meta name="description"[^>]*\/>/,`<meta name="description" content="${escapeHtml(description)}"/><link rel="canonical" href="${origin}${canonicalPath}"/>`)
  .replace('<div id="root"></div>',`<div id="root"><main><h1>${escapeHtml(h1)}</h1>${body}</main></div>`);
 const link=(href,label)=>`<a href="${escapeHtml(href)}">${text(label)}</a>`;
 const genreLinks=genres.map(g=>link(`/browse?category=${encodeURIComponent(String(g.id))}`,`${g.name} trailers`)).join(' · ');
 const sectionOrder=['Start here','Explore genres'];
 const playlistLinks=sectionOrder.map(section=>{const lists=playlists.filter(p=>p.section===section);return lists.length?`<p>${lists.map(p=>link(`/p/${encodeURIComponent(p.id)}`,p.title)).join(' · ')}</p>`:''}).filter(Boolean).join('\n');
 const aboutBody=`<p>Discover movie trailers. TrailerTube collects trailers for recently released movies and plays them through YouTube.</p><p>Movie information and images are provided by The Movie Database (TMDB). This product uses the TMDB API but is not endorsed or certified by TMDB.</p><p>Trailer availability can change and may depend on your region.</p><p>${link('/','Latest trailers')} · ${link('/categories','Browse by genre')} · ${link('/playlists','Curated playlists')}</p>`;
 const pages=[
  {file:'categories.html',content:page({path:'/categories',title:'Movie Trailer Categories | TrailerTube',description:`Browse movie trailers by genre, from action and comedy to horror and documentary. ${genres.length} categories with verified trailers.`,h1:'Movie trailer categories',body:`<p>Explore available movie trailers by genre.</p><p>${genreLinks}</p><p>${link('/playlists','Curated playlists')} · ${link('/','Latest trailers')}</p>`})},
  {file:'playlists.html',content:page({path:'/playlists',title:'Curated Movie Trailer Playlists | TrailerTube',description:'Start with recently released and popular movie trailers, or explore curated playlists by genre.',h1:'Curated movie trailer playlists',body:`<p>Explore recently released movies and popular trailers grouped by genre.</p>${playlistLinks}<p>${link('/categories','Browse by genre')} · ${link('/','Latest trailers')}</p>`})},
  {file:'about.html',content:page({path:'/about',title:'About TrailerTube',description:'TrailerTube is a movie trailer discovery site powered by TMDB metadata with trailers played through YouTube.',h1:'About TrailerTube',body:aboutBody})},
 ];
 // Every sitemap playlist URL gets a real page: the movie links double as a
 // crawl path into the prerendered watch pages.
 const year=m=>/^\d{4}/.exec(String(m.createdAt||''))?.[0]||'';
 const validId=id=>/^[1-9]\d*$/.test(String(id??''));
 for(const playlist of playlists){
  const items=playlist.videos.filter(m=>validId(m.id)&&String(m.title||'').trim());
  if(!items.length)continue;
  const list=items.map(m=>`<li>${link(`/watch/${m.id}`,m.title)}${year(m)?` (${year(m)})`:''}</li>`).join('');
  const canonicalPath=curatedPlaylistCanonicalPath(playlist);
  const standalone=isStandaloneCuratedPlaylist(playlist);
  const itemJson=standalone?JSON.stringify({'@context':'https://schema.org','@type':'ItemList',name:playlist.title,itemListElement:items.map((m,idx)=>({'@type':'ListItem',position:idx+1,url:`https://trailer.terryso.dev/watch/${m.id}`,name:m.title}))}).replaceAll('<','\\u003c').replaceAll('>','\\u003e').replaceAll('&','\\u0026'):'';
  const html=page({path:`/p/${playlist.id}`,canonicalPath,title:`${playlist.title} | TrailerTube`,description:`${playlist.description} ${items.length} movie trailers on TrailerTube.`,h1:playlist.title,body:`<p>${text(playlist.description)}</p><ol>${list}</ol><p>${link('/playlists','All playlists')} · ${link('/categories','Browse by genre')}</p>`});
  pages.push({file:join('p',`${playlist.id}.html`),content:itemJson?html.replace(/<meta name="description"[^>]*\/>/,m=>m+`<script type="application/ld+json" data-itemlist-path="/p/${playlist.id}">${itemJson}</script>`):html});
 }
 await mkdir(join(outputDir,'p'),{recursive:true});
 for(const {file,content} of pages)await writeFile(join(outputDir,file),content);
 return {pages:pages.length,playlistPages:playlists.filter(p=>p.videos.some(m=>validId(m.id))).length,playlists:playlists.length,genres:genres.length};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){const result=await generateStaticPages(resolve(process.argv[2]||'dist'));console.log(`Generated ${result.pages} static hub pages (${result.playlists} playlists, ${result.genres} genres)`)}
