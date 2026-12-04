import {curatedPlaylistCanonicalPath} from './curated-playlists.js';

export const SITE_ORIGIN='https://trailer.terryso.dev';
const HOME_DESCRIPTION='Discover movie trailers, explore films by genre, and find your next movie to watch on TrailerTube.';
const STATIC_TITLES={
 '/categories':'Movie Trailer Categories | TrailerTube',
 '/playlists':'Curated Movie Trailer Playlists | TrailerTube',
 '/about':'About TrailerTube',
 '/settings':'Settings - TrailerTube',
 '/liked':'Liked videos - TrailerTube',
 '/history':'History - TrailerTube',
 '/later':'Watch later - TrailerTube',
};
const STATIC_DESCRIPTIONS={
 '/':HOME_DESCRIPTION,
 '/categories':'Browse movie trailers by genre, from action and comedy to horror and documentary.',
 '/playlists':'Start with recently released and popular movie trailers, or explore curated playlists by genre.',
 '/about':'TrailerTube is a movie trailer discovery site powered by TMDB metadata with trailers played through YouTube.',
};

// Compute document.title, canonical URL and meta description for the current
// SPA route so client hydration matches server-rendered / static HTML instead
// of overwriting canonicals, stripping meta descriptions, or dropping years.
export function computeRouteHead({path,cat='',query='',long=false,watchedId=null,video=null,detailError='',categoryName='',categoryTitle='All videos',curatedLists=[],curatedLoaded=false,personalPlaylists=[],currentTitle='',currentCanonical='',hasCurrentDescription=false}){
 const origin=SITE_ORIGIN;
 const numericCat=/^\d+$/.test(cat)?cat:'';
 const playlistId=path.startsWith('/p/')?decodeURIComponent(path.slice(3)):null;
 const curated=playlistId?curatedLists.find(p=>p.id===playlistId):null;

 // 1. Canonical URL (null removes canonical on non-indexable/noindex routes)
 let canonical=null;
 if(watchedId)canonical=`${origin}/watch/${encodeURIComponent(watchedId)}`;
 else if(/^\/person\/[1-9]\d*$/.test(path))canonical=`${origin}/person/${path.slice(8)}`;
 else if(playlistId&&/^[a-z0-9-]+$/.test(playlistId))canonical=`${origin}${curatedPlaylistCanonicalPath(playlistId)}`;
 else if(path==='/browse'&&numericCat)canonical=`${origin}/browse?category=${encodeURIComponent(numericCat)}`;
 else if(['/','/categories','/playlists','/about'].includes(path))canonical=`${origin}${path}`;

 const preserveServerHead=Boolean(canonical&&currentCanonical===canonical);

 // 2. Document title
 let title=null;
 if(path.startsWith('/person/')){
  title=null; // Managed by PersonPage
 }else if(path==='/'){
  title='Movie Trailers and Film Discovery | TrailerTube';
 }else if(watchedId){
  if(video?.title){
   const year=/^\d{4}/.exec(String(video.createdAt||''))?.[0]||'';
   title=`${video.title}${year?` (${year})`:''} - TrailerTube`;
  }else if(detailError){
   title='Video not found - TrailerTube';
  }else{
   title=preserveServerHead&&currentTitle&&currentTitle!=='TrailerTube'?currentTitle:'TrailerTube';
  }
 }else if(path==='/search'){
  title=query?`Search: ${query} - TrailerTube`:'Search - TrailerTube';
 }else if(path==='/browse'){
  if(numericCat){
   title=categoryName?`${categoryName} Movie Trailers | TrailerTube`:(preserveServerHead&&currentTitle?currentTitle:`${categoryTitle} - TrailerTube`);
  }else{
   title=`${long?'Longs':categoryTitle} - TrailerTube`;
  }
 }else if(playlistId){
  title=curated?.title?`${curated.title} | TrailerTube`:(!curatedLoaded&&preserveServerHead&&currentTitle?currentTitle:'Playlist - TrailerTube');
 }else if(path.startsWith('/playlist/')){
  const id=decodeURIComponent(path.slice(10));
  title=`${(personalPlaylists||[]).find(p=>p.id===id)?.name||'Playlist'} - TrailerTube`;
 }else if(STATIC_TITLES[path]){
  title=STATIC_TITLES[path];
 }else{
  title='TrailerTube';
 }

 // 3. Meta description (undefined = keep existing SSR/static description, null = remove)
 let description=null;
 if(watchedId){
  if(video?.title){
   const synopsis=String(video.description||'').trim().replace(/\s+/g,' ').slice(0,155);
   description=synopsis||`Watch the trailer for ${video.title} on TrailerTube.`;
  }else if(!detailError&&preserveServerHead&&hasCurrentDescription){
   description=undefined;
  }
 }else if(path==='/browse'&&numericCat){
  if(preserveServerHead&&hasCurrentDescription)description=undefined;
  else if(categoryName)description=`Watch the most popular ${categoryName} movie trailers on TrailerTube.`;
 }else if(playlistId){
  if(preserveServerHead&&hasCurrentDescription)description=undefined;
  else if(curated)description=`${curated.description} ${curated.videos.length} movie trailers on TrailerTube.`;
 }else if(Object.hasOwn(STATIC_DESCRIPTIONS,path)){
  description=preserveServerHead&&hasCurrentDescription?undefined:STATIC_DESCRIPTIONS[path];
 }

 // 4. Active JSON-LD path identifiers
 const itemListPath=path==='/browse'&&numericCat?`/browse?category=${encodeURIComponent(numericCat)}`:path;
 const keepCanonical=Boolean(canonical&&(video||!watchedId||(!detailError&&preserveServerHead)));

 return {title,canonical:keepCanonical?canonical:null,description,itemListPath};
}
