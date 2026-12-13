// /watchlist -> the signed-in user's watchlist and the titles they've rated. Private, so it isn't indexed,
// and drawn in the browser from Supabase (library table). Signed out, it offers the "Sign in to save" prompt.
import { page } from './_layout.js';

export default function handler(req, res) {
  const body = `<div class="crumbs"><a href="/">Home</a> / Your watchlist</div>
<section class="intro"><h1>Your watchlist</h1><p id="wlSub">Loading…</p></section>
<div id="wl"></div>
<script>
(()=>{const IMG='https://image.tmdb.org/t/p/w342',box=document.getElementById('wl'),sub=document.getElementById('wlSub');
const e=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
const LBL={loved:'Loved it',disliked:'Not for me'};
const tile=x=>'<a class="mt" href="/title?id='+e(x.title_id)+'"><div class="ph">'+(x.poster?'<img class="pst" src="'+IMG+e(x.poster)+'" alt="" loading="lazy">':'')+'</div><b>'+e(x.title)+'</b><small>'+(LBL[x.status]||(x.title_id.startsWith('tv/')?'Series':'Movie'))+'</small></a>';
const sec=(h,xs)=>xs.length?'<section class="day"><h2>'+h+'</h2><div class="wgrid">'+xs.map(tile).join('')+'</div></section>':'';
let shown=null;
async function load(){const A=window.WSAuth;if(!A)return;const s=A.session,uid=s?s.user.id:'';if(uid===shown)return;shown=uid;
 if(!s){sub.textContent='Sign in to save titles you want to watch and rate the ones you’ve seen.';
  box.innerHTML='<button type="button" class="nsign" style="border:0;cursor:pointer;margin-top:24px" id="wlIn">Sign in</button>';
  document.getElementById('wlIn').addEventListener('click',()=>A.prompt('watchlist'));return}
 const {data,error}=await A.sb.from('library').select('title_id,status,title,poster,updated_at').eq('user_id',uid).order('updated_at',{ascending:false});
 if(error){sub.textContent='Your watchlist didn’t load. Try again in a minute.';return}
 const wl=data.filter(x=>x.status==='watchlist'),seen=data.filter(x=>x.status!=='watchlist');
 sub.textContent=data.length?(wl.length+' to watch'+(seen.length?' · '+seen.length+' rated':'')):'Nothing here yet. Tap “Add to watchlist” on any movie or show to save it here.';
 box.innerHTML=sec('Want to watch',wl)+sec('You’ve watched',seen)}
if(window.WSAuth)load();addEventListener('wsauth',load);addEventListener('wslib',()=>{if(shown!==null&&shown!=='')setTimeout(()=>{shown=null;load()},600)});
setTimeout(()=>{if(!window.WSAuth)sub.textContent='Sign-in isn’t live yet. Check back soon.'},6000)})();
</script>`;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=86400');
  res.status(200).send(page({ title: 'Your watchlist | Whatshouldwewatch.tv', desc: 'Movies and shows you want to watch, and the ones you’ve rated.', robots: 'noindex', body }));
}
