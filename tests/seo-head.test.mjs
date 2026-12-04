import test from 'node:test';
import assert from 'node:assert/strict';
import {computeRouteHead,SITE_ORIGIN} from '../src/seo-head.js';

test('browse genre route keeps category canonical and preserves SSR description/title',()=>{
 const serverCanonical=`${SITE_ORIGIN}/browse?category=14`;
 // Hydration before categories finish loading
 let head=computeRouteHead({path:'/browse',cat:'14',currentTitle:'Fantasy Movie Trailers | TrailerTube',currentCanonical:serverCanonical,hasCurrentDescription:true});
 assert.equal(head.canonical,serverCanonical);
 assert.equal(head.title,'Fantasy Movie Trailers | TrailerTube');
 assert.equal(head.description,undefined);
 assert.equal(head.itemListPath,'/browse?category=14');
 // Hydration after categories load
 head=computeRouteHead({path:'/browse',cat:'14',categoryName:'Fantasy',categoryTitle:'Fantasy',currentTitle:'Fantasy Movie Trailers | TrailerTube',currentCanonical:serverCanonical,hasCurrentDescription:true});
 assert.equal(head.canonical,serverCanonical);
 assert.equal(head.title,'Fantasy Movie Trailers | TrailerTube');
 assert.equal(head.description,undefined);
 // Client-side navigation to another genre produces fresh metadata
 head=computeRouteHead({path:'/browse',cat:'28',categoryName:'Action',categoryTitle:'Action',currentTitle:'Fantasy Movie Trailers | TrailerTube',currentCanonical:serverCanonical,hasCurrentDescription:true});
 assert.equal(head.canonical,`${SITE_ORIGIN}/browse?category=28`);
 assert.equal(head.title,'Action Movie Trailers | TrailerTube');
 assert.match(head.description,/Action movie trailers/);
});

test('parameterless or filtered /browse without numeric category omits canonical',()=>{
 let head=computeRouteHead({path:'/browse',cat:'',long:true,categoryTitle:'All videos'});
 assert.equal(head.canonical,null);
 assert.equal(head.title,'Longs - TrailerTube');
 assert.equal(head.description,null);
 head=computeRouteHead({path:'/browse',cat:'action-adventure',categoryTitle:'Action & Adventure'});
 assert.equal(head.canonical,null);
});

test('single-genre playlists canonicalize to /browse?category=* while standalone playlists self-canonicalize',()=>{
 let head=computeRouteHead({path:'/p/fantasy',curatedLists:[{id:'fantasy',title:'Fantasy',description:'Magic.',videos:[{id:'1'}]}],curatedLoaded:true});
 assert.equal(head.canonical,`${SITE_ORIGIN}/browse?category=14`);
 assert.equal(head.title,'Fantasy | TrailerTube');
 assert.match(head.description,/Magic\./);
 head=computeRouteHead({path:'/p/popular-trailers',curatedLists:[{id:'popular-trailers',title:'Popular movie trailers',description:'Popular.',videos:[{id:'1'}]}],curatedLoaded:true});
 assert.equal(head.canonical,`${SITE_ORIGIN}/p/popular-trailers`);
 assert.equal(head.title,'Popular movie trailers | TrailerTube');
});

test('watch route preserves release year, fallback description and SSR loading head',()=>{
 const canonical=`${SITE_ORIGIN}/watch/683127`;
 let head=computeRouteHead({path:'/watch/683127',watchedId:'683127',currentTitle:'Earwig and the Witch (2021) - TrailerTube',currentCanonical:canonical,hasCurrentDescription:true});
 assert.equal(head.canonical,canonical);
 assert.equal(head.title,'Earwig and the Witch (2021) - TrailerTube');
 assert.equal(head.description,undefined);
 // Video loaded with year and empty description
 head=computeRouteHead({path:'/watch/683127',watchedId:'683127',video:{id:'683127',title:'Earwig and the Witch',createdAt:'2021-01-01',description:''},currentTitle:'Earwig and the Witch (2021) - TrailerTube',currentCanonical:canonical,hasCurrentDescription:true});
 assert.equal(head.title,'Earwig and the Witch (2021) - TrailerTube');
 assert.equal(head.description,'Watch the trailer for Earwig and the Witch on TrailerTube.');
 // Missing movie drops canonical
 head=computeRouteHead({path:'/watch/999',watchedId:'999',detailError:'Movie not found',currentCanonical:`${SITE_ORIGIN}/watch/999`,hasCurrentDescription:true});
 assert.equal(head.canonical,null);
 assert.equal(head.title,'Video not found - TrailerTube');
});

test('static hub routes preserve descriptions while search drops canonical and description',()=>{
 let head=computeRouteHead({path:'/categories',currentCanonical:`${SITE_ORIGIN}/categories`,hasCurrentDescription:true});
 assert.equal(head.canonical,`${SITE_ORIGIN}/categories`);
 assert.equal(head.description,undefined);
 head=computeRouteHead({path:'/about'});
 assert.equal(head.canonical,`${SITE_ORIGIN}/about`);
 assert.match(head.description,/TrailerTube/);
 head=computeRouteHead({path:'/search',query:'dune'});
 assert.equal(head.canonical,null);
 assert.equal(head.description,null);
 assert.equal(head.title,'Search: dune - TrailerTube');
});
