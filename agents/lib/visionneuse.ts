// Visionneuse des photos (1/12, demande de Broise, vue sur le site actuel de Rémi) : sur les maquettes et les sites
// des PHOTOGRAPHES, un clic sur une photo du portfolio l'ouvre en quasi plein écran, sur fond sombre.
// Flèches (et touches ← →) pour passer à la suivante, glisser du doigt sur téléphone, Échap / croix / clic à côté pour
// fermer. La photo s'affiche en entier (jamais coupée) et dans une plus grande taille que dans la grille.
// Photos concernées : celles du portfolio (#galerie) et, pour la mise en page « Studio » qui n'a pas de galerie,
// la mosaïque du haut et les photos des prestations. Sans JavaScript, rien ne change.

const CSS = `<style id="dv-visionneuse">
.dv-zoomable{cursor:zoom-in}
#dv-vis{position:fixed;inset:0;z-index:10000;display:none;align-items:center;justify-content:center;
  background:#0c0b0a;opacity:0;transition:opacity .2s ease}
#dv-vis.ouvert{display:flex}#dv-vis.visible{opacity:1}
#dv-vis img{max-width:94vw;max-height:88vh;width:auto;height:auto;object-fit:contain;box-shadow:0 10px 40px rgba(0,0,0,.45);
  user-select:none;-webkit-user-drag:none}
#dv-vis button{position:absolute;border:0;background:rgba(255,255,255,.1);color:#fff;cursor:pointer;
  width:48px;height:48px;border-radius:50%;font:300 28px/48px system-ui,sans-serif;padding:0;transition:background .15s}
#dv-vis button:hover,#dv-vis button:focus-visible{background:rgba(255,255,255,.22);outline:none}
#dv-vis .fermer{top:16px;right:16px}
#dv-vis .prec{left:16px;top:50%;margin-top:-24px}#dv-vis .suiv{right:16px;top:50%;margin-top:-24px}
#dv-vis .compte{position:absolute;bottom:18px;left:0;right:0;text-align:center;color:rgba(255,255,255,.7);
  font:14px/1 system-ui,sans-serif;letter-spacing:.04em}
@media(max-width:640px){#dv-vis img{max-width:100vw;max-height:80vh;box-shadow:none}#dv-vis .prec,#dv-vis .suiv{display:none}}
@media(prefers-reduced-motion:reduce){#dv-vis{transition:none}}
</style>`;

const JS = `<script id="dv-visionneuse-js">(function(){
var imgs=[].slice.call(document.querySelectorAll("#galerie img, .mosaique img, .p-photos img"));
if(!imgs.length)return;
/* Version grande de la photo : Unsplash en 2000 px, sinon la plus grande du srcset, sinon la même. */
function grande(im){
  var s=im.currentSrc||im.src;
  if(/images\\.unsplash\\.com/.test(s))return s.replace(/([?&])w=\\d+/,"$1w=2000").replace(/([?&])q=\\d+/,"$1q=80");
  if(im.srcset){var best=null,bw=0;im.srcset.split(",").forEach(function(p){var m=p.trim().split(/\\s+/);var w=parseInt(m[1])||0;if(w>bw){bw=w;best=m[0]}});if(best)return best}
  return s;
}
var v=document.createElement("div");v.id="dv-vis";v.setAttribute("role","dialog");v.setAttribute("aria-modal","true");v.setAttribute("aria-label","Photo agrandie");
v.innerHTML='<img alt=""><button class="fermer" aria-label="Fermer">&times;</button><button class="prec" aria-label="Photo précédente">&lsaquo;</button><button class="suiv" aria-label="Photo suivante">&rsaquo;</button><div class="compte"></div>';
document.body.appendChild(v);
var grand=v.querySelector("img"),compte=v.querySelector(".compte"),i=0,avant=null,debordement="";
function liste(){var vus={};return imgs.filter(function(im){if(!im.isConnected||im.offsetParent===null)return false;var g=grande(im);if(vus[g])return false;vus[g]=1;return true})}
function montrer(n){var l=liste();if(!l.length)return;i=(n+l.length)%l.length;var im=l[i];
  grand.src=grande(im);grand.alt=im.alt||"";compte.textContent=(i+1)+" / "+l.length;
  v.querySelector(".prec").style.visibility=v.querySelector(".suiv").style.visibility=l.length>1?"visible":"hidden"}
function ouvrir(im){avant=document.activeElement;var l=liste(),g=grande(im),k=0;l.forEach(function(x,j){if(grande(x)===g)k=j});montrer(k);
  debordement=document.body.style.overflow;document.body.style.overflow="hidden";
  v.classList.add("ouvert");requestAnimationFrame(function(){v.classList.add("visible")});v.querySelector(".fermer").focus()}
function fermer(){v.classList.remove("visible","ouvert");grand.removeAttribute("src");document.body.style.overflow=debordement;if(avant&&avant.focus)avant.focus()}
imgs.forEach(function(im){im.classList.add("dv-zoomable");im.addEventListener("click",function(e){e.preventDefault();ouvrir(im)})});
v.querySelector(".fermer").addEventListener("click",fermer);
v.querySelector(".prec").addEventListener("click",function(e){e.stopPropagation();montrer(i-1)});
v.querySelector(".suiv").addEventListener("click",function(e){e.stopPropagation();montrer(i+1)});
v.addEventListener("click",function(e){if(e.target===v)fermer()});
grand.addEventListener("click",function(e){e.stopPropagation();montrer(i+1)});
addEventListener("keydown",function(e){if(!v.classList.contains("ouvert"))return;
  if(e.key==="Escape")fermer();else if(e.key==="ArrowRight")montrer(i+1);else if(e.key==="ArrowLeft")montrer(i-1)});
var x0=null,y0=null;
v.addEventListener("touchstart",function(e){x0=e.touches[0].clientX;y0=e.touches[0].clientY},{passive:true});
v.addEventListener("touchend",function(e){if(x0===null)return;var dx=e.changedTouches[0].clientX-x0,dy=e.changedTouches[0].clientY-y0;
  if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy))montrer(i+(dx<0?1:-1));else if(dy>90)fermer();x0=null},{passive:true});
})();</script>`;

/** Ajoute la visionneuse à une page de photographe déjà rendue (maquette ou vrai site). */
export function avecVisionneuse(html: string): string {
  if (html.includes('id="dv-visionneuse"')) return html;
  const avecCss = html.includes("</head>") ? html.replace("</head>", `${CSS}\n</head>`) : CSS + html;
  return avecCss.includes("</body>") ? avecCss.replace("</body>", `${JS}\n</body>`) : avecCss + JS;
}
