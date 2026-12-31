
"use strict";
const $=id=>document.getElementById(id);
const original=$('original'), cleaned=$('cleaned'), oc=original.getContext('2d',{willReadFrequently:true}), cc=cleaned.getContext('2d',{willReadFrequently:true}), video=$('video');
let mode='image', step='empty', media=null, bitmap=null, objectURL=null, box=null, drag=null, previousBox=null, sample=true, exporting=false, raf=0, recording=null, previewPlaying=false, generation=0, audioCtx=null, videoAudio=null, webmBackup=null, sourceVideoFile=null, activeExportWorker=null;
let selectionReady=false;const defaults={corner:'br',size:8,padding:4,strength:100,cleanupMethod:'sparkle',opacity:50,gain:'1.00',maskSoftness:.7};let gainDescription='Ready to estimate the visible sparkle’s opacity.',automaticPreset=true,logoEstimateCache=null,detectionMemo=null,outlineLevel=1;const scaledMaskCache=new Map();
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const formatClock=s=>Math.floor((s||0)/60)+':'+String(Math.floor((s||0)%60)).padStart(2,'0');
function status(s,error=false){$('messageText').textContent=s;$('message').dataset.error=String(error)}
function setStep(next){step=next;$('editor').dataset.step=next;const order=next==='empty'||next==='loaded'?0:next==='adjust'?1:2;for(const [i,id] of ['stepUpload','stepAdjust','stepResult'].entries()){const e=$(id);e.classList.toggle('active',i===order);e.classList.toggle('done',i<order);if(i===order)e.setAttribute('aria-current','step');else e.removeAttribute('aria-current')}const isVideo=mode==='video';const copy={empty:[isVideo?'Upload your video':'Upload your image','Choose a file to see it here before editing.'],loaded:[isVideo?'Video ready to edit':'Image ready to edit','Find the corner mark automatically or select it yourself.'],adjust:['Adjust the selected watermark area','Drag the box or fine-tune the settings. Review the zoomed comparison.'],result:[isVideo?'Video preview ready for export':'Image cleanup complete','Compare your original and cleaned media before downloading.']};$('stateTitle').textContent=copy[next][0];$('stateInfo').textContent=copy[next][1];$('stateFlag').classList.toggle('hidden',next!=='result');$('stateFlag').textContent=isVideo?'✓ Preview ready':'✓ Cleanup applied';requestAnimationFrame(()=>{updateSelection();updateZoom()})}
function available(){return media!==null&&original.width>0&&original.height>0}
function syncControls(){const ready=available();for(const id of ['corner','size','padding','strength','reset','download','seek','play','positionX','positionY','cleanupMethod','opacity','gain','autoGainToggle','recalcGain','hideSelected','hideLoaded','hideResult','faintSelected','faintResult','maskSoftness','manualAdjust','applyClean','editAgain','backUpload'])$(id).disabled=!ready||exporting;for(const id of ['imageTab','videoTab','file','demo','trySample','startOver','openVideo'])$(id).disabled=exporting;$('download').textContent=mode==='image'?'↓ Download PNG':exporting?'Exporting Full HD…':'↓ Download MP4 · Fast HD';$('originalTag').textContent=sample?'Sample':'Original';$('resultTag').textContent=box?'Edited':'Preview';$('empty1').classList.toggle('hidden',ready);$('empty2').classList.toggle('hidden',ready);$('mediaControls').classList.toggle('on',ready&&mode==='video');$('sizeOut').textContent=$('size').value+'%';$('padOut').textContent=$('padding').value+' px';$('strengthOut').textContent=$('strength').value+'%';$('softnessOut').textContent=Number($('maskSoftness').value).toFixed(1)+' px';$('opacityOut').textContent=$('opacity').value+'%';$('opacityField').classList.toggle('hidden',$('cleanupMethod').value!=='sparkle');$('gainOut').textContent=Number($('gain').value).toFixed(2)+'x';$('gainState').textContent=gainDescription;$('gain').disabled=!ready||exporting||$('cleanupMethod').value!=='sparkle';if(box&&ready){const px=Math.round(100*box.x/Math.max(1,original.width-box.w)),py=Math.round(100*box.y/Math.max(1,original.height-box.h));$('positionX').value=px;$('positionY').value=py;$('positionXOut').textContent=px+'%';$('positionYOut').textContent=py+'%';}}
function resize(w,h){original.width=cleaned.width=w;original.height=cleaned.height=h;}
function release(){sourceVideoFile=null;cancelAnimationFrame(raf);previewPlaying=false;video.pause();video.removeAttribute('src');video.load();if(objectURL){URL.revokeObjectURL(objectURL);objectURL=null;}if(bitmap){bitmap.close();bitmap=null;}media=null;box=null;drag=null;selectionReady=false;logoEstimateCache=null;detectionMemo=null;outlineLevel=1;}
function selectMode(next){if(exporting)return;generation++;release();mode=next;sample=false;for(const [id,m] of [['imageTab','image'],['videoTab','video']])$(id).setAttribute('aria-selected',String(mode===m));$('file').accept=mode==='image'?'image/png,image/jpeg,image/webp':'video/mp4,video/webm,video/quicktime';$('dropTitle').textContent=mode==='image'?'Drop an image here':'Drop a video here';$('dropInfo').textContent=mode==='image'?'PNG, JPG or WebP · up to 24 megapixels':'MP4, WebM or MOV · up to 60 seconds · Full HD export';$('file').value='';$('dimensions').textContent='No file selected';resize(0,0);setStep('empty');syncControls();updateSelection();updateZoom();status(mode==='image'?'Choose an image or try the built-in sample.':'Choose a short video, then mark a fixed corner area.')}
$('imageTab').onclick=()=>{if(mode!=='image')selectMode('image')};$('videoTab').onclick=()=>{if(mode!=='video')selectMode('video')};
function resetSettings(){for(const [k,v] of Object.entries(defaults))$(k).value=v;$('autoGainToggle').checked=true;automaticPreset=true;gainDescription='Ready to estimate the visible sparkle’s opacity.';box=null;selectionReady=false;logoEstimateCache=null;outlineLevel=1;}
function sampleArt(canvas,mark=true){const x=canvas.getContext('2d'),w=canvas.width,h=canvas.height;x.clearRect(0,0,w,h);let g=x.createLinearGradient(0,0,w*.8,h);g.addColorStop(0,'#1e5260');g.addColorStop(.55,'#86a6a0');g.addColorStop(1,'#f3c392');x.fillStyle=g;x.fillRect(0,0,w,h);let sun=x.createRadialGradient(w*.74,h*.25,2,w*.74,h*.25,w*.16);sun.addColorStop(0,'#fff8cf');sun.addColorStop(.28,'#ffe7ad');sun.addColorStop(.31,'#ffdeb4a0');sun.addColorStop(1,'#ffe2b400');x.fillStyle=sun;x.fillRect(0,0,w,h);
function hill(color,pts){x.fillStyle=color;x.beginPath();x.moveTo(0,h);x.lineTo(0,pts[0][1]*h);for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i];x.quadraticCurveTo(a[0]*w,a[1]*h,(a[0]+b[0])*w/2,(a[1]+b[1])*h/2)}x.lineTo(w,pts.at(-1)[1]*h);x.lineTo(w,h);x.closePath();x.fill()}
hill('#416f77',[[0,.48],[.16,.28],[.35,.52],[.55,.39],[.75,.64],[1,.44]]);hill('#548b86',[[0,.70],[.24,.47],[.44,.71],[.77,.50],[1,.63]]);hill('#2b6867',[[0,.78],[.25,.64],[.50,.85],[.72,.69],[1,.78]]);hill('#204f54',[[0,.92],[.22,.78],[.45,.91],[.7,.86],[1,.9]]);if(mark){const r=w*.034,cx=w-r-w*.03,cy=h-r-w*.03;x.fillStyle='rgba(255,255,255,.78)';x.beginPath();x.moveTo(cx,cy-r);x.quadraticCurveTo(cx+r*.12,cy-r*.12,cx+r,cy);x.quadraticCurveTo(cx+r*.12,cy+r*.12,cx,cy+r);x.quadraticCurveTo(cx-r*.12,cy+r*.12,cx-r,cy);x.quadraticCurveTo(cx-r*.12,cy-r*.12,cx,cy-r);x.fill()}}
function demo(){if(exporting)return;selectMode('image');resetSettings();sample=true;media=document.createElement('canvas');media.width=960;media.height=720;sampleArt(media);resize(media.width,media.height);drawOriginal();setBox(detectMark('br')||{x:media.width-100,y:media.height-100,w:78,h:78},false);selectionReady=true;render();$('dimensions').textContent='Built-in sample · '+original.width+' × '+original.height;setStep('loaded');status('Sample ready. Detect the corner mark or adjust the selection yourself.');syncControls();}
function drawOriginal(){if(!available())return;try{oc.clearRect(0,0,original.width,original.height);oc.drawImage(media,0,0,original.width,original.height)}catch{}}
function defaultSize(){return Math.round(Math.min(original.width,original.height)*Number($('size').value)/100)}
function cornerBox(c){const w=original.width,h=original.height,s=Math.max(4,defaultSize()),m=Math.round(Math.min(w,h)*.025);return {x:c.endsWith('r')?w-m-s:m,y:c.startsWith('b')?h-m-s:m,w:s,h:s}}
function normalize(b,limit=true){if(!b)return null;let x=clamp(Math.round(b.x),0,original.width-1),y=clamp(Math.round(b.y),0,original.height-1),w=clamp(Math.round(b.w),1,original.width-x),h=clamp(Math.round(b.h),1,original.height-y);if(limit&&(w*h>original.width*original.height*.25||w<2||h<2))return null;return{x,y,w,h}}
function setBox(b,manual=true){box=normalize(b);selectionReady=!!box&&manual;logoEstimateCache=null;if(!box){status('Select a small area around the mark, up to 25% of the frame.',true);return false}if(manual)$('corner').value='manual';$('size').value=clamp(Math.round(Math.max(box.w,box.h)/Math.min(original.width,original.height)*100),2,22);syncControls();return true}
function fitted(){const q=$('sourceWrap').getBoundingClientRect(),r=original.width/original.height;let w=q.width,h=w/r;if(h>q.height){h=q.height;w=h*r}return{x:q.left+(q.width-w)/2,y:q.top+(q.height-h)/2,w,h}}
function updateSelection(){let s=$('selection');if(!box||!available()){s.classList.remove('on');return}const q=$('sourceWrap').getBoundingClientRect(),f=fitted();s.style.left=(f.x-q.left+box.x/original.width*f.w)+'px';s.style.top=(f.y-q.top+box.y/original.height*f.h)+'px';s.style.width=(box.w/original.width*f.w)+'px';s.style.height=(box.h/original.height*f.h)+'px';s.classList.add('on')}
function point(e){const f=fitted();return{x:clamp(Math.round((e.clientX-f.x)/f.w*original.width),0,original.width),y:clamp(Math.round((e.clientY-f.y)/f.h*original.height),0,original.height)}}
const sourceWrap=$('sourceWrap');sourceWrap.addEventListener('pointerdown',e=>{if(!available()||exporting||step!=='adjust'||e.button!==0)return;sourceWrap.setPointerCapture(e.pointerId);previousBox=box?{...box}:null;drag=point(e);e.preventDefault()});sourceWrap.addEventListener('pointermove',e=>{if(!drag)return;let p=point(e);const b=normalize({x:Math.min(drag.x,p.x),y:Math.min(drag.y,p.y),w:Math.abs(drag.x-p.x),h:Math.abs(drag.y-p.y)},false);box=b;updateSelection()});sourceWrap.addEventListener('pointerup',e=>{if(!drag)return;let p=point(e),b={x:Math.min(drag.x,p.x),y:Math.min(drag.y,p.y),w:Math.abs(drag.x-p.x),h:Math.abs(drag.y-p.y)};drag=null;if(setBox(b)){recalcIfAdaptive();render();status('Selection updated. Compare both previews before downloading.')}else{box=previousBox;render();}});sourceWrap.addEventListener('pointercancel',()=>{drag=null;box=previousBox;render()});window.addEventListener('resize',updateSelection);
// Independent editor procedural four-point mask. All samples are computed from geometry.
// No downloaded calibration bitmap, learned template, or third-party alpha array.
function analyticCoverageRaw(u,v,size){
 if(u<0||u>1||v<0||v>1)return 0;
 const x=Math.abs(2*u-1),y=Math.abs(2*v-1);
 // A rounded diamond: four concave circular arcs with symmetric tips.
 const distance=Math.hypot(1-x,1-y)-1;
 const feather=Math.max(.012,1.25/Math.max(1,size));
 const a=clamp(.5+distance/feather,0,1);
 return a*a*(3-2*a);
}
function analyticCoverage(u,v,size,softness=0){
 if(softness<.05)return analyticCoverageRaw(u,v,size);
 const d=softness/Math.max(1,size);
 return (analyticCoverageRaw(u,v,size)*4+
  (analyticCoverageRaw(u+d,v,size)+analyticCoverageRaw(u-d,v,size)+analyticCoverageRaw(u,v+d,size)+analyticCoverageRaw(u,v-d,size))*2+
  analyticCoverageRaw(u+d,v+d,size)+analyticCoverageRaw(u-d,v+d,size)+analyticCoverageRaw(u+d,v-d,size)+analyticCoverageRaw(u-d,v-d,size))/16;
}
function sparkleMask(x,y,b,pad=0){const i=x-b.x,j=y-b.y;if(i<0||j<0||i>=b.w||j>=b.h)return 0;const softness=Number($('maskSoftness').value)||0,key=[b.w,b.h,pad,softness].join(':');let mask=scaledMaskCache.get(key);
 if(!mask){const rX=Math.max(1,b.w/2+pad*.25),rY=Math.max(1,b.h/2+pad*.25);mask=new Float32Array(b.w*b.h);for(let v=0;v<b.h;v++)for(let u=0;u<b.w;u++)mask[v*b.w+u]=analyticCoverage((u+.5-b.w/2)/(2*rX)+.5,(v+.5-b.h/2)/(2*rY)+.5,Math.max(b.w,b.h),softness);if(scaledMaskCache.size>300)scaledMaskCache.clear();scaledMaskCache.set(key,mask)}
 return mask[j*b.w+i]||0;
}
function weightedMedian(samples){const a=[...samples].sort((x,y)=>x.value-y.value),total=a.reduce((n,z)=>n+z.weight,0);let running=0;for(const z of a){running+=z.weight;if(running>=total/2)return z.value}return a.at(-1)?.value??0}
function estimateGain(context,b,pad=0){
 if(!b||b.w<5||b.h<5)return null;
 const W=context.canvas.width,H=context.canvas.height,margin=Math.max(3,pad,Math.round(Math.min(b.w,b.h)*.12)),x0=Math.max(0,b.x-margin),y0=Math.max(0,b.y-margin),x1=Math.min(W-1,b.x+b.w-1+margin),y1=Math.min(H-1,b.y+b.h-1+margin),rw=x1-x0+1,rh=y1-y0+1;
 if(rw<4||rh<4)return null;
 const data=context.getImageData(x0,y0,rw,rh).data;
 const lum=(x,y)=>{const k=((y-y0)*rw+x-x0)*4;return .2126*data[k]+.7152*data[k+1]+.0722*data[k+2]};
 // Estimate the underlying luminance by interpolating unmarked boundary samples.
 const stride=Math.max(1,Math.floor(Math.max(b.w,b.h)/70)),samples=[];let clipped=0,considered=0;
 for(let y=b.y;y<b.y+b.h;y+=stride)for(let x=b.x;x<b.x+b.w;x+=stride){
  const shape=sparkleMask(x,y,b,pad);if(shape<.72)continue;
  const l=b.x>0?1/Math.max(1,x-x0):0,r=b.x+b.w<W?1/Math.max(1,x1-x):0,t=b.y>0?1/Math.max(1,y-y0):0,q=b.y+b.h<H?1/Math.max(1,y1-y):0,den=l+r+t+q;if(!den)continue;
  const bg=(l*lum(x0,y)+r*lum(x1,y)+t*lum(x,y0)+q*lum(x,y1))/den,observed=lum(x,y),signal=shape*(255-bg);
  if(signal<20)continue;considered++;if(observed>=249)clipped++;
  const estimate=(observed-bg)/signal;if(estimate>=-.35&&estimate<=1.4)samples.push({value:estimate,weight:shape*shape*Math.min(180,signal)});
 }
 if(samples.length<12||considered<12)return null;
 const alpha=weightedMedian(samples),mad=weightedMedian(samples.map(z=>({value:Math.abs(z.value-alpha),weight:z.weight})));
 if(clipped/considered>.45||alpha>.88)return {opaque:true,alpha:clamp(alpha,0,1),spread:mad};
 if(alpha<.055||mad>.26||mad>alpha*.9)return null;
 // Use a trimmed robust fit around the median to avoid bright texture outliers.
 const tolerance=Math.max(.075,mad*2.7);let sum=0,weights=0;
 for(const z of samples)if(Math.abs(z.value-alpha)<=tolerance){sum+=z.value*z.weight;weights+=z.weight}
 return {opaque:false,alpha:clamp(weights?sum/weights:alpha,.05,.88),spread:mad};
}
function fitAutoGain({force=false,allowFallback=false}={}){
 if(!available()||!selectionReady||!normalize(box)||!isSmallLogo(box))return false;
 if(!force&&!$('autoGainToggle').checked)return false;
 drawOriginal();const estimate=estimateGain(oc,box,Number($('padding').value));
 if(!estimate||estimate.opaque){
  if(allowFallback){$('cleanupMethod').value='hide';gainDescription=estimate?.opaque?'Opaque mark detected · logo-only repair.':'Gain uncertain · logo-only repair.';}
  else gainDescription=estimate?.opaque?'This mark appears opaque. Try Auto Hide By AI.':'No reliable gain estimate. Adjust selection or gain manually.';
  syncControls();return false;
 }
 $('cleanupMethod').value='sparkle';let reference=Number($('opacity').value)/100;
 if(!(reference>0))reference=.5;
 let gain=estimate.alpha/reference;
 // Keep the multiplier editable even if a custom reference falls outside its range.
 if(gain<.10||gain>1.80){$('opacity').value=50;reference=.5;gain=estimate.alpha/reference;}
 $('gain').value=clamp(gain,.10,1.80).toFixed(2);
 gainDescription='Auto gain matched · '+Number($('gain').value).toFixed(2)+'x · estimated opacity '+Math.round(estimate.alpha*100)+'%';
 syncControls();return true;
}
function recalcIfAdaptive(){if($('autoGainToggle').checked&&(automaticPreset||$('cleanupMethod').value==='sparkle'))fitAutoGain({allowFallback:automaticPreset})}
function patch(context,b,pad,strength,method='region',opacity=.5){if(!b)return;const W=context.canvas.width,H=context.canvas.height,x=Math.max(0,b.x-pad),y=Math.max(0,b.y-pad),right=Math.min(W,b.x+b.w+pad),bottom=Math.min(H,b.y+b.h+pad),w=right-x,h=bottom-y;const sx=Math.max(0,x-1),sy=Math.max(0,y-1),ex=Math.min(W,right+1),ey=Math.min(H,bottom+1),region=context.getImageData(sx,sy,ex-sx,ey-sy),d=region.data,stride=region.width*4,out=context.createImageData(w,h);const left=x>0,rt=right<W,top=y>0,bot=bottom<H,ox=x-sx,oy=y-sy;
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){const a=left?1/(i+1):0,c=rt?1/(w-i):0,f=top?1/(j+1):0,g=bot?1/(h-j):0,den=a+c+f+g;if(!den)continue;const row=(oy+j)*stride,orig=row+(ox+i)*4,to=(j*w+i)*4,li=row+(ox-1)*4,ri=row+(ox+w)*4,ti=(oy-1)*stride+(ox+i)*4,bi=(oy+h)*stride+(ox+i)*4;const feather=pad>0?Math.min(1,(i+1)/(pad+1),(j+1)/(pad+1),(w-i)/(pad+1),(h-j)/(pad+1)):1,kStrength=strength*feather;for(let k=0;k<4;k++){const val=((left?a*d[li+k]:0)+(rt?c*d[ri+k]:0)+(top?f*d[ti+k]:0)+(bot?g*d[bi+k]:0))/den;let repaired=val,blend=kStrength;if(method==='sparkle'){const shape=sparkleMask(x+i,y+j,b,pad);const alpha=clamp(opacity*shape,0,.92);if(k===3||alpha<.005){blend=0}else{const inv=clamp((d[orig+k]-255*alpha)/(1-alpha),0,255);const clip=clamp((d[orig+k]-245)/10,0,1);repaired=inv*(1-clip)+val*clip;blend=strength;}}out.data[to+k]=d[orig+k]+(repaired-d[orig+k])*blend}}context.putImageData(out,x,y)}
function maxLogoSide(){return Math.max(12,Math.floor(Math.min(original.width,original.height)*.095))}
function isSmallLogo(b){return !!b&&b.w<=maxLogoSide()&&b.h<=maxLogoSide()&&b.w/b.h>=.55&&b.w/b.h<=1.82}
function logoSupport(x,y,b){
 const u=Math.abs((x+.5-b.x-b.w/2)/Math.max(1,b.w/2)),v=Math.abs((y+.5-b.y-b.h/2)/Math.max(1,b.h/2));
 if(u>=1||v>=1)return 0;
 // A slightly softened four-point footprint catches the outline without changing its diagonal surroundings.
 return Math.max(sparkleMask(x,y,b,0),clamp(((1-u)**2+(1-v)**2-.68)/.25,0,1)*.90);
}
function fitMaskEdges(context,b){
 if(!isSmallLogo(b))return null;const W=context.canvas.width,H=context.canvas.height,x0=Math.max(0,b.x-3),y0=Math.max(0,b.y-3),x1=Math.min(W,b.x+b.w+3),y1=Math.min(H,b.y+b.h+3),rw=x1-x0,src=context.getImageData(x0,y0,rw,y1-y0).data;
 const idx=(x,y)=>((y-y0)*rw+x-x0)*4,pts=[],weights=[],step=Math.max(1,Math.floor(Math.min(b.w,b.h)/38)),jump=Math.max(1,Math.round(Math.min(b.w,b.h)/20)),dirs=[[jump,0],[0,jump],[jump,jump],[jump,-jump]];
 for(let y=b.y-1;y<=b.y+b.h;y+=step)for(let x=b.x-1;x<=b.x+b.w;x+=step){
  if(x<x0||y<y0||x>=x1||y>=y1)continue;const A=sparkleMask(x,y,b,0)*.5;
  for(const [dx,dy] of dirs){const qx=x+dx,qy=y+dy;if(qx<x0||qy<y0||qx>=x1||qy>=y1)continue;const B=sparkleMask(qx,qy,b,0)*.5,md=Math.abs(A-B);if(md<.065)continue;
   const p=idx(x,y),q=idx(qx,qy);let dot=0,den=0,raw=0;const D=[],Q=[];
   for(let k=0;k<3;k++){const d=src[p+k]-src[q+k],v=A*(255-src[q+k])-B*(255-src[p+k]);D.push(d);Q.push(v);dot+=d*v;den+=v*v;raw+=d*d}
   if(den<45)continue;const g=dot/den,err=Math.sqrt(D.reduce((z,d,k)=>z+(d-g*Q[k])**2,0)/3);
   const weight=md*Math.sqrt(den)/(1+err*.15);pts.push({g,err,weight,den,D,Q,raw});
   if(g>.07&&g<2.2&&err<Math.max(8,Math.sqrt(raw/3)*.7))weights.push({value:g,weight});
  }
 }
 if(weights.length<10||pts.length<16)return null;
 const med=weightedMedian(weights),spread=weightedMedian(weights.map(z=>({value:Math.abs(z.value-med),weight:z.weight})));if(spread>Math.max(.22,med*.72))return null;
 let sw=0,sg=0;for(const z of weights)if(Math.abs(z.value-med)<Math.max(.13,spread*2.8)){sw+=z.weight;sg+=z.value*z.weight}const gain=clamp(sw?sg/sw:med,.08,1.95);
 let improved=0,before=0,total=0,positive=0;
 for(const z of pts){const raw=Math.sqrt(z.raw/3),after=Math.sqrt(z.D.reduce((n,d,k)=>n+(d-gain*z.Q[k])**2,0)/3),w=z.weight;before+=Math.min(40,raw)*w;improved+=(Math.min(40,raw)-Math.min(40,after))*w;total+=w;if(z.g>0&&Math.abs(z.g-gain)<Math.max(.20,gain*.55))positive+=w}
 const quality=improved/Math.max(1,before),agreement=positive/Math.max(1,total);
 if(quality<.12||agreement<.24)return null;return{gain,score:quality*.72+agreement*.28,quality,agreement,spread,pairs:pts.length};
}
function alignProceduralMask(context,b){
 if(!isSmallLogo(b))return b;let best=null;const max=maxLogoSide(),base=Math.round((b.w+b.h)/2),span=Math.max(2,Math.min(5,Math.round(base*.17))),shift=Math.max(2,Math.min(4,Math.round(base*.12))),centerX=b.x+b.w/2,centerY=b.y+b.h/2;
 for(let size=Math.max(5,base-span);size<=Math.min(max,base+span);size++)for(let dy=-shift;dy<=shift;dy++)for(let dx=-shift;dx<=shift;dx++){
  const x=Math.round(centerX-size/2)+dx,y=Math.round(centerY-size/2)+dy,c={x,y,w:size,h:size};if(x<0||y<0||x+size>context.canvas.width||y+size>context.canvas.height)continue;
  const f=fitMaskEdges(context,c);if(!f)continue;
  const score=f.score-.003*(Math.abs(dx)+Math.abs(dy))-.004*Math.abs(size-base);
  if(!best||score>best.score)best={b:c,fit:f,score};
 }
 return best&&best.fit.quality>.20?best.b:b
}
function logoOnlyRepair(context,b,strength=1){
 if(!isSmallLogo(b))return false;
 const W=context.canvas.width,H=context.canvas.height,margin=Math.max(3,Math.round(Math.min(b.w,b.h)*.15)),x0=Math.max(0,b.x-margin),y0=Math.max(0,b.y-margin),x1=Math.min(W,b.x+b.w+margin),y1=Math.min(H,b.y+b.h+margin),rw=x1-x0,rh=y1-y0,src=context.getImageData(x0,y0,rw,rh).data,out=context.getImageData(b.x,b.y,b.w,b.h);
 const idx=(x,y)=>((y-y0)*rw+x-x0)*4,key=[W,H,b.x,b.y,b.w,b.h].join(':'),frameTime=mode==='video'&&Number.isFinite(video.currentTime)?video.currentTime:0;
 const pixels=[],fits=[],dirs=[[1,0],[0,1],[1,1],[1,-1]],maxWalk=Math.max(b.w,b.h)+margin;
 function sampleEnd(x,y,dx,dy){
  for(let t=1;t<=maxWalk;t++){const xx=x+dx*t,yy=y+dy*t;if(xx<x0||xx>=x1||yy<y0||yy>=y1)return null;
   if(logoSupport(xx,yy,b)<.006){let xx2=xx+dx,yy2=yy+dy;if(xx2>=x0&&xx2<x1&&yy2>=y0&&yy2<y1&&logoSupport(xx2,yy2,b)<.006){const k=idx(xx2,yy2);return{rgb:[src[k],src[k+1],src[k+2]],t:(t+1)*Math.hypot(dx,dy)}}const k=idx(xx,yy);return{rgb:[src[k],src[k+1],src[k+2]],t:t*Math.hypot(dx,dy)}}
  }return null
 }
 function predict(x,y){
  let candidates=[];
  for(const [dx,dy] of dirs){
   const a=sampleEnd(x,y,-dx,-dy),c=sampleEnd(x,y,dx,dy);if(!a&&!c)continue;
   if(a&&c){const gap=a.t+c.t,delta=Math.sqrt(a.rgb.reduce((z,v,k)=>z+(v-c.rgb[k])**2,0)/3),rgb=a.rgb.map((v,k)=>(v*c.t+c.rgb[k]*a.t)/gap),cost=(delta+7)**2*(gap+2);candidates.push({rgb,cost,delta,gap})}
   else{const q=a||c;candidates.push({rgb:q.rgb,cost:1500*(q.t+2),delta:55,gap:q.t*2})}
  }
  if(!candidates.length)return null;candidates.sort((a,c)=>a.cost-c.cost);
  // Prefer a direction whose endpoints have similar colors; horizontal and diagonal edges stay aligned.
  let wsum=0,rgb=[0,0,0];const best=candidates[0];for(const q of candidates){const w=1/(q.cost+1)**1.65;if(q.cost>best.cost*5)continue;for(let k=0;k<3;k++)rgb[k]+=w*q.rgb[k];wsum+=w}
  const conf=clamp(1-best.delta/100,0.18,1)*clamp(1-best.gap/(Math.max(b.w,b.h)*2.5),.5,1);
  return {rgb:rgb.map(v=>v/wsum),confidence:conf,delta:best.delta};
 }
 function whiteProjection(observed,bg){
  let dot=0,den=0;for(let k=0;k<3;k++){const v=255-bg[k];dot+=(observed[k]-bg[k])*v;den+=v*v}
  if(den<350)return{a:0,err:100,signal:den};
  const a=dot/den,err=Math.sqrt(observed.reduce((n,v,k)=>n+(v-bg[k]-a*(255-bg[k]))**2,0)/3);
  return{a,err,signal:den};
 }
 for(let j=0;j<b.h;j++)for(let i=0;i<b.w;i++){
  const x=b.x+i,y=b.y+j,support=logoSupport(x,y,b);if(support<=0)continue;const p=predict(x,y);if(!p)continue;
  const k=idx(x,y),observed=[src[k],src[k+1],src[k+2]],shape=sparkleMask(x,y,b,0),proj=whiteProjection(observed,p.rgb);
  pixels.push({i,j,observed,shape,support,p,proj});
  if(shape>.55&&proj.signal>850&&proj.err<24&&p.confidence>.25){const v=proj.a/shape;if(v>-.12&&v<1.24)fits.push({value:v,weight:shape*shape*p.confidence*Math.min(16000,proj.signal)/(8+proj.err)})}
 }
 let measured=null,spread=1;
 if(fits.length>=8){const med=weightedMedian(fits);spread=weightedMedian(fits.map(z=>({value:Math.abs(z.value-med),weight:z.weight})));if(med>.025&&med<1.15&&spread<.36){let n=0,w=0;for(const z of fits)if(Math.abs(z.value-med)<Math.max(.09,spread*2.6)){n+=z.value*z.weight;w+=z.weight}if(w)measured=clamp(n/w,.025,.99)}}
 const edgeFit=fitMaskEdges(context,b);if(edgeFit&&edgeFit.quality>.20&&edgeFit.agreement>.35){const edgeAlpha=clamp(edgeFit.gain*.5,.025,.975);measured=measured===null?edgeAlpha:edgeAlpha*.80+measured*.20;}let fallback=null;if(measured===null)fallback=estimateGain(context,b,0);
 if(measured===null&&fallback)measured=fallback.opaque?.96:clamp(fallback.alpha,.025,.9);
 // The selected region is fixed, but gain is re-estimated on each video frame.
 const previous=logoEstimateCache&&logoEstimateCache.key===key?logoEstimateCache:null,nearFrame=previous&&Math.abs(frameTime-previous.time)<=.20;
 let alphaBase=measured;
 if(mode==='video'&&nearFrame&&previous.alpha!==null){if(alphaBase===null)alphaBase=previous.alpha;else alphaBase=previous.alpha*.32+alphaBase*.68}
 logoEstimateCache={key,time:frameTime,alpha:alphaBase};
 const opaque=alphaBase!==null&&alphaBase>.89;
 for(const z of pixels){
  const {i,j,observed,shape,support,p,proj}=z,k=(j*b.w+i)*4,expected=(alphaBase??0)*shape;
  // Correct the actual alpha once. Do not feather the inverse correction a second time.
  let local=expected,localConfidence=p.confidence*clamp(1-proj.err/28,0,1);
  if(!opaque&&alphaBase!==null&&localConfidence>.28){
   const maxExtra=Math.max(.07,alphaBase*.26),low=Math.max(0,expected-maxExtra),high=Math.min(.90,Math.max(expected+maxExtra,alphaBase*support*.68));
   local=expected+(clamp(proj.a,low,high)-expected)*localConfidence*(edgeFit&&edgeFit.quality>.20?.18:.55);
  }
  if(shape<.025)local=Math.min(local,Math.max(0,proj.a)*support*.78);
  local=clamp(local,0,.90);
  const inverse=observed.map(v=>local>0?clamp((v-255*local)/(1-local),0,255):v);
  const correctedResidual=Math.sqrt(inverse.reduce((n,v,c)=>n+(v-p.rgb[c])**2,0)/3);
  const tolerance=4+p.delta*.20+(1-p.confidence)*15;
  let residualBlend=shape>.02?clamp((correctedResidual-tolerance)/(14+tolerance),0,.88)*p.confidence:0;
  if(alphaBase===null){ // uncertain faint outline: correct only pixels with convincing local white-overlay evidence.
   if(proj.a>.035&&proj.err<15&&p.confidence>.48){local=clamp(proj.a,0,.8);for(let c=0;c<3;c++)inverse[c]=clamp((observed[c]-255*local)/(1-local),0,255);residualBlend=Math.min(.65,p.confidence*.6)}else continue;
  }
  for(let c=0;c<3;c++){
   let value;
   if(opaque){value=observed[c]+(p.rgb[c]-observed[c])*support}
   else{
    let blend=residualBlend;if(observed[c]>=249&&shape>.3)blend=Math.max(blend,clamp((observed[c]-249)/6,0,1));
    value=inverse[c]*(1-blend)+p.rgb[c]*blend;
    // Feather only the fringe of the residual repair, not the alpha-unblend inside the mark.
    if(shape<.025){const fringeEvidence=clamp((Math.abs(proj.a)-.025)/.10,0,1)*clamp(1-proj.err/30,0,1);value=observed[c]+((value*(1-fringeEvidence*.55)+p.rgb[c]*fringeEvidence*.55)-observed[c])*support;}
   }
   out.data[k+c]=observed[c]+(value-observed[c])*strength;
  }
 }
 // Local residual pass: solve the faint outline using immediate neighbors and edge-aware weights.
// The guide is restricted to the visible logo footprint; all other pixels remain their original values.
 const count=b.w*b.h,mask=new Float32Array(count),guide=new Float32Array(count*3),initial=new Float32Array(count*3),working=new Float32Array(count*3);
 for(let j=0;j<b.h;j++)for(let i=0;i<b.w;i++){const q=j*b.w+i;for(let c=0;c<3;c++){const v=out.data[q*4+c];guide[q*3+c]=initial[q*3+c]=working[q*3+c]=v}}
 for(const z of pixels){const q=z.j*b.w+z.i;mask[q]=z.support;for(let c=0;c<3;c++){guide[q*3+c]=z.p.rgb[c];if(z.support>.10)working[q*3+c]=out.data[q*4+c]*(1-z.support*.30)+z.p.rgb[c]*z.support*.30}}
 const offsets=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]];
 for(let iter=0;iter<(outlineLevel===2?27:12);iter++){
  for(let j=0;j<b.h;j++)for(let i=0;i<b.w;i++){const q=j*b.w+i;if(mask[q]<.025)continue;let total=0,sum=[0,0,0];
   for(const [dx,dy] of offsets){const xx=i+dx,yy=j+dy;let rgb,g;
    if(xx>=0&&xx<b.w&&yy>=0&&yy<b.h){const n=yy*b.w+xx;rgb=[working[n*3],working[n*3+1],working[n*3+2]];g=[guide[n*3],guide[n*3+1],guide[n*3+2]]}
    else{const ix=b.x+xx,iy=b.y+yy;if(ix<x0||ix>=x1||iy<y0||iy>=y1)continue;const n=idx(ix,iy);rgb=g=[src[n],src[n+1],src[n+2]]}
    const difference=g.reduce((n,v,c)=>n+(v-guide[q*3+c])**2,0)/3,w=(dx&&dy?.707:1)/(1+difference/900);for(let c=0;c<3;c++)sum[c]+=w*rgb[c];total+=w;
   }
   if(total>0)for(let c=0;c<3;c++)working[q*3+c]=(sum[c]+initial[q*3+c]*(outlineLevel===2?.08:.30))/(total+(outlineLevel===2?.08:.30));
  }
 }
 for(let q=0;q<count;q++)if(mask[q]>.025){const blend=clamp(mask[q]*(outlineLevel===2?1.40:.80),0,.98)*strength;for(let c=0;c<3;c++)out.data[q*4+c]=initial[q*3+c]+(working[q*3+c]-initial[q*3+c])*blend}
 context.putImageData(out,b.x,b.y);return true;
}
function render(){if(!available())return;drawOriginal();cc.clearRect(0,0,cleaned.width,cleaned.height);cc.drawImage(original,0,0);const b=normalize(box),method=$('cleanupMethod').value;if(b&&selectionReady){if(method==='hide'){if(isSmallLogo(b))logoOnlyRepair(cc,b,Number($('strength').value)/100)}else if(method==='sparkle'){if(isSmallLogo(b)){if(mode==='video'&&$('autoGainToggle').checked)logoOnlyRepair(cc,b,Number($('strength').value)/100);else patch(cc,b,0,Number($('strength').value)/100,'sparkle',clamp(Number($('opacity').value)/100*Number($('gain').value),.01,.92))}}else patch(cc,b,0,Number($('strength').value)/100,'region');}if(!exporting){updateSelection();$('resultTag').textContent=b&&selectionReady?'Preview':'Original';updateZoom();}}
function updateZoom(){if(step!=='adjust'||!$('inspect').open)return;const valid=available()&&normalize(box);for(const [id,source] of [['zoomOriginal',original],['zoomCleaned',cleaned]]){const canvas=$(id),context=canvas.getContext('2d');context.clearRect(0,0,canvas.width,canvas.height);if(!valid)continue;const b=valid,margin=Math.max(8,Math.round(Math.max(b.w,b.h)*.4)),x=Math.max(0,b.x-margin),y=Math.max(0,b.y-margin),w=Math.min(original.width-x,b.w+2*margin),h=Math.min(original.height-y,b.h+2*margin),scale=Math.min(canvas.width/w,canvas.height/h),dw=w*scale,dh=h*scale;const px=(canvas.width-dw)/2,py=(canvas.height-dh)/2;context.drawImage(source,x,y,w,h,px,py,dw,dh);context.strokeStyle=id==='zoomOriginal'?'#4169e1':'#18a05f';context.lineWidth=1.5;context.strokeRect(px+(b.x-x)*scale,py+(b.y-y)*scale,b.w*scale,b.h*scale)}}$('inspect').addEventListener('toggle',updateZoom);
function detectMark(corner){const frame=mode==='video'?Math.round(video.currentTime*30):0;if(detectionMemo&&detectionMemo.media===media&&detectionMemo.frame===frame&&detectionMemo.corner===corner)return detectionMemo.box?{...detectionMemo.box}:null;const coarse=findMark(corner),result=coarse?alignProceduralMask(oc,coarse):null;detectionMemo={media,frame,corner,box:result?{...result}:null};return result}
function findMark(corner){
 if(!available())return null;
 const W=original.width,H=original.height,mn=Math.min(W,H),zone=Math.min(mn,Math.max(32,Math.round(mn*.29))),x0=corner.endsWith('r')?W-zone:0,y0=corner.startsWith('b')?H-zone:0,n=144,tmp=document.createElement('canvas');tmp.width=tmp.height=n;
 const ctx=tmp.getContext('2d',{willReadFrequently:true});ctx.drawImage(original,x0,y0,zone,zone,0,0,n,n);const d=ctx.getImageData(0,0,n,n).data,lum=new Float32Array(n*n);for(let i=0;i<lum.length;i++)lum[i]=.2126*d[i*4]+.7152*d[i*4+1]+.0722*d[i*4+2];
 const scale=zone/n,maxR=Math.max(4,Math.floor((maxLogoSide()-2)/(2*scale))),minR=Math.max(3,Math.round(mn*.012/scale)),memo=new Map();let best=null;
 function samples(r){if(memo.has(r))return memo.get(r);let pts=[],seen=new Set();const sampleStep=Math.max(1,Math.round(r/7)),radius=r+Math.max(2,sampleStep*2);
  // Symmetric grid with an outer ring for estimating the local background plane.
  for(let dy=-radius;dy<=radius;dy+=sampleStep)for(let dx=-radius;dx<=radius;dx+=sampleStep){
   const m=analyticCoverage((dx/r+1)/2,(dy/r+1)/2,2*r*scale,Number($('maskSoftness').value)||0);
   const arm=Math.abs(dx)>Math.abs(dy)?dx>=0?0:1:dy>=0?2:3;
   pts.push({dx,dy,m,arm});
  }memo.set(r,{pts,radius});return memo.get(r)}
 function check(x,y,r){const {pts,radius}=samples(r);if(x-radius<0||y-radius<0||x+radius>=n||y+radius>=n)return;const cx=corner.endsWith('r')?n-x:x,cy=corner.startsWith('b')?n-y:y;if(cx>n*.83||cy>n*.83||cx<r||cy<r||cx>r*6.5||cy>r*6.5||Math.abs(cx-cy)>r*1.9)return;
  let count=0,sum=0,sx=0,sy=0,sxx=0,syy=0,sxy=0,sxi=0,syi=0;
  for(const z of pts)if(z.m<.01){const v=lum[(y+z.dy)*n+x+z.dx];count++;sum+=v;sx+=z.dx;sy+=z.dy;sxx+=z.dx*z.dx;syy+=z.dy*z.dy;sxy+=z.dx*z.dy;sxi+=z.dx*v;syi+=z.dy*v}if(count<10)return;
  const mx=sx/count,my=sy/count,mi=sum/count,vx=sxx-sx*mx,vy=syy-sy*my,cxy=sxy-sx*my,det=vx*vy-cxy*cxy;if(det<1)return;
  const bx=((sxi-sx*mi)*vy-(syi-sy*mi)*cxy)/det,by=((syi-sy*mi)*vx-(sxi-sx*mi)*cxy)/det,b0=mi-bx*mx-by*my;
  let dot=0,signalSq=0,resSq=0,core=0,arms=[0,0,0,0],armS=[0,0,0,0],bgSq=0,bgN=0;
  for(const z of pts){const bg=clamp(b0+bx*z.dx+by*z.dy,0,255),obs=lum[(y+z.dy)*n+x+z.dx],delta=obs-bg,a=z.m*(255-bg);if(z.m<.01){bgSq+=delta*delta;bgN++}
   dot+=a*delta;signalSq+=a*a;resSq+=delta*delta;if(z.m>.45){arms[z.arm]+=a*delta;armS[z.arm]+=a*a;core++}}
  if(core<8||signalSq<80||resSq<80||dot<=0)return;const alpha=dot/signalSq,corr=dot/Math.sqrt(signalSq*resSq),contrast=alpha*Math.max(1,255-b0),noise=Math.sqrt(bgSq/Math.max(1,bgN));
  if(alpha<.10||alpha>1.16||corr<.64||contrast<9||contrast<noise*1.6)return;
  const perArm=arms.map((v,i)=>armS[i]>1?v/armS[i]:-1);if(perArm.some(v=>v<Math.max(.035,alpha*.36)))return;
  if(Math.max(...perArm)-Math.min(...perArm)>Math.max(.30,alpha*.85))return;
  // Shape agreement dominates the score; use contrast only to break close matches.
  const score=corr*100+Math.min(26,contrast)*.35-Math.hypot(cx,cy)*.035;
  if(!best||score>best.score)best={x,y,r,score,corr,alpha,contrast};
 }
 for(let r=minR;r<=maxR;r+=Math.max(1,Math.round(r*.22)))for(let y=r+2;y<n-r-2;y+=3)for(let x=r+2;x<n-r-2;x+=3)check(x,y,r);
 if(!best)return null;const coarse={...best};for(let r=Math.max(minR,coarse.r-3);r<=Math.min(maxR,coarse.r+3);r++)for(let y=coarse.y-3;y<=coarse.y+3;y++)for(let x=coarse.x-3;x<=coarse.x+3;x++)check(x,y,r);
 if(best.corr<.69)return null;const x=x0+Math.round((best.x-best.r)*scale),y=y0+Math.round((best.y-best.r)*scale),w=Math.min(maxLogoSide(),Math.round(best.r*2*scale)),b=normalize({x,y,w,h:w});return isSmallLogo(b)?b:null;
}
$('corner').onchange=()=>{if($('corner').value==='manual'){status('Drag a small rectangle over the mark in the original preview.');return}setBox(cornerBox($('corner').value),false);recalcIfAdaptive();render()};$('size').oninput=()=>{let v=$('corner').value;if(v==='manual'&&box){let s=defaultSize();let centerX=box.x+box.w/2,centerY=box.y+box.h/2;box=normalize({x:clamp(centerX-s/2,0,original.width-s),y:clamp(centerY-s/2,0,original.height-s),w:s,h:s})}else box=normalize(cornerBox(v==='manual'?'br':v));selectionReady=!!box;logoEstimateCache=null;syncControls();render()};for(const id of ['padding','strength'])$(id).oninput=()=>{syncControls();render()};
$('opacity').oninput=()=>{$('autoGainToggle').checked=false;gainDescription='Manual reference opacity and gain.';syncControls();render()};
$('gain').oninput=()=>{$('autoGainToggle').checked=false;gainDescription='Manual gain · '+Number($('gain').value).toFixed(2)+'x';syncControls();render()};
$('autoGainToggle').onchange=()=>{if($('autoGainToggle').checked){automaticPreset=true;const fitted=fitAutoGain({force:true,allowFallback:true});render();status(fitted?'Auto Gain matched. Inspect the zoomed result before applying.':gainDescription)}else{gainDescription='Manual gain · '+Number($('gain').value).toFixed(2)+'x';syncControls()}};
$('recalcGain').onclick=()=>{if(!available()||!selectionReady||!normalize(box)){status('Select the visible mark before estimating gain.',true);return}$('autoGainToggle').checked=true;automaticPreset=true;const fitted=fitAutoGain({force:true,allowFallback:true});render();status(fitted?'Auto Gain matched the selected mark. Review the zoomed result.':gainDescription)};
$('cleanupMethod').onchange=()=>{automaticPreset=false;if($('cleanupMethod').value==='sparkle'){if($('autoGainToggle').checked)fitAutoGain();status('Adaptive preset selected. Check the gain and zoomed result.')}else if($('cleanupMethod').value==='hide'){gainDescription='Auto Hide · protected logo-only repair.';$('autoGainToggle').checked=false;logoEstimateCache=null;status('Logo-only repair selected. Adjust the box or press Auto Hide By AI.')}else{gainDescription='Classic corner · region repair.';status('Region repair estimates missing colors from pixels around the selection.')}syncControls();render()};
for(const id of ['size','positionX','positionY','padding'])$(id).addEventListener('change',()=>{recalcIfAdaptive();render()});for(const id of ['positionX','positionY'])$(id).oninput=()=>{if(!box||!available())return;box=normalize({...box,x:Math.round((original.width-box.w)*Number($('positionX').value)/100),y:Math.round((original.height-box.h)*Number($('positionY').value)/100)});$('corner').value='manual';selectionReady=!!box;logoEstimateCache=null;syncControls();render()};$('reset').onclick=()=>{resetSettings();syncControls();render();status('Original restored. Choose a corner or drag a new selection.')};$('demo').onclick=demo;$('trySample').onclick=demo;
function beginAdjustment(matchGain=false){if(!available()||exporting)return;if(!box)setBox(cornerBox('br'),false);if(matchGain&&$('autoGainToggle').checked)fitAutoGain({allowFallback:true});setStep('adjust');render();status('Adjust the box and review the zoomed result.');}
$('manualAdjust').onclick=()=>beginAdjustment(true);$('editAgain').onclick=()=>beginAdjustment(false);
$('backUpload').onclick=()=>{if(!exporting){setStep('loaded');status('Review the uploaded file before cleanup.')}};
$('startOver').onclick=()=>selectMode(mode);
$('applyClean').onclick=()=>{if(!available()||exporting)return;if(!selectionReady||!normalize(box)){status('Draw a tight box over the visible logo before applying cleanup.',true);return}if($('cleanupMethod').value!=='region'&&!isSmallLogo(box)){status('Make the selected box smaller so only the logo is included.',true);return}render();setStep('result');status(mode==='image'?'Cleanup applied. Review the result and download when ready.':'Cleanup preview ready. Review the frames and export when ready.')};
function autoHideLogo(fromUpload=false,stayAdjust=false){
 if(!available()||exporting)return;
 let b=normalize(box);
 if(fromUpload){drawOriginal();const corner=$('corner').value==='manual'?'br':$('corner').value;const detected=detectMark(corner);if(detected){setBox(detected,false);selectionReady=true;b=box}else{selectionReady=false;if(!b)setBox(cornerBox(corner),false);beginAdjustment(false);status('No confident logo found. Drag the blue box tightly around the mark, then press Auto Hide By AI.');return;}}
 if(!b||!selectionReady){beginAdjustment(false);status('Draw a tight box around the visible logo, then press Auto Hide By AI. The original is unchanged.',true);return}
 if(!isSmallLogo(b)){beginAdjustment(false);status('The selected box is too large for logo-only cleanup. Draw a smaller box around the sparkle only.',true);return}
 $('cleanupMethod').value='hide';$('autoGainToggle').checked=false;automaticPreset=false;$('strength').value=100;gainDescription=mode==='video'?'Auto Hide · frame-by-frame gain and outline cleanup.':'Auto Hide · protected outline cleanup.';logoEstimateCache=null;syncControls();render();setStep(stayAdjust?'adjust':'result');status(stayAdjust?'Logo-only preview applied. Inspect the green zoomed area, then apply the selected cleanup.':mode==='image'?'Logo-only cleanup applied. Compare the original and cleaned result.':'Auto Hide preview ready. Check the fixed area through the video before export.');
}

// Paint the full-screen work state before running the existing synchronous cleanup.
let autoHideWorking=false;
async function runAutoHideWithOverlay(fromUpload=false,stayAdjust=false){
 if(autoHideWorking||exporting||!available())return;
 autoHideWorking=true;
 const overlay=$('aiWorkingOverlay'),active=document.activeElement,started=performance.now();
 const pausedVideo=mode==='video'&&!video.paused;
 if(pausedVideo){video.pause();cancelAnimationFrame(raf);previewPlaying=false;$('play').textContent='▶ Play';}
 const blockers=[document.querySelector('header'),document.querySelector('main')].filter(Boolean);
 const previous=blockers.map(el=>el.inert);
 overlay.hidden=false;document.body.classList.add('ai-modal-open');$('editor').setAttribute('aria-busy','true');
 blockers.forEach(el=>{el.inert=true;});overlay.focus({preventScroll:true});
 try{
  // Allow the overlay to be painted even on a large image before intensive work.
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  if(!fromUpload)outlineLevel=1;
  autoHideLogo(fromUpload,stayAdjust);
 }catch(e){status(e?.message||'Automatic cleanup could not finish. Adjust the selection and try again.',true);}
 finally{
  const remaining=Math.max(0,480-(performance.now()-started));
  if(remaining)await new Promise(resolve=>setTimeout(resolve,remaining));
  overlay.hidden=true;document.body.classList.remove('ai-modal-open');$('editor').removeAttribute('aria-busy');
  blockers.forEach((el,i)=>{el.inert=previous[i];});autoHideWorking=false;
  if(active&&active.getClientRects().length&&!active.disabled)active.focus({preventScroll:true});
  else{
   const next=step==='result'?$('download'):step==='adjust'?$('hideSelected'):$('hideLoaded');
   if(next&&next.getClientRects().length&&!next.disabled)next.focus({preventScroll:true});
  }
 }
}
$('hideLoaded').onclick=()=>runAutoHideWithOverlay(true);
$('hideSelected').onclick=()=>runAutoHideWithOverlay(false,true);
$('hideResult').onclick=()=>runAutoHideWithOverlay(false);

function cleanFaintOutline(stayAdjust=false){if(!available()||!selectionReady||!isSmallLogo(box)){status('Select a small logo first.',true);return}outlineLevel=2;const current=Number($('maskSoftness').value)||0;$('maskSoftness').value=clamp(Math.max(current,mode==='video'?.95:.75),0,2.5).toFixed(1);logoEstimateCache=null;autoHideLogo(false,stayAdjust);status('Extra outline cleanup applied within the logo footprint. Review the preview.')}
$('faintSelected').onclick=()=>cleanFaintOutline(true);$('faintResult').onclick=()=>cleanFaintOutline(false);
$('maskSoftness').oninput=()=>{logoEstimateCache=null;syncControls();render()};
$('openVideo').onclick=()=>{if(exporting)return;if(mode!=='video')selectMode('video');$('editor').scrollIntoView({behavior:'smooth'})};
function waitEvent(el,name,ms=12000){return new Promise((res,rej)=>{let t=setTimeout(()=>done(false,new Error('File loading timed out.')),ms);function done(ok,value){clearTimeout(t);el.removeEventListener(name,good);el.removeEventListener('error',bad);ok?res(value):rej(value)}function good(e){done(true,e)}function bad(){done(false,new Error('This file format could not be decoded.'))}el.addEventListener(name,good,{once:true});el.addEventListener('error',bad,{once:true})})}
async function load(f){if(!f||exporting)return;const inferred=f.type.startsWith('video/')||/\.(mp4|webm|mov)$/i.test(f.name)?'video':'image';if(inferred!==mode)selectMode(inferred);let token=++generation;release();sample=false;resetSettings();resize(0,0);setStep('empty');syncControls();status('Opening '+f.name+'…');try{if(mode==='image'){const im=await createImageBitmap(f);if(token!==generation){im.close();return}if(im.width*im.height>24000000){im.close();throw Error('Choose an image up to 24 megapixels.')}bitmap=im;media=im;resize(im.width,im.height);$('dimensions').textContent=f.name+' · '+im.width+' × '+im.height;drawOriginal();const detected=detectMark('br');if(detected){setBox(detected,false);selectionReady=true;}}else{objectURL=URL.createObjectURL(f);const loaded=waitEvent(video,'loadeddata');video.src=objectURL;await loaded;if(token!==generation)return;if(!Number.isFinite(video.duration)||video.duration<=0||video.duration>60.05)throw Error('Choose a video up to 60 seconds long.');let scale=Math.min(1,1920/Math.max(video.videoWidth,video.videoHeight),1080/Math.min(video.videoWidth,video.videoHeight));let w=Math.max(2,Math.floor(video.videoWidth*scale/2)*2),h=Math.max(2,Math.floor(video.videoHeight*scale/2)*2);sourceVideoFile=f;media=video;resize(w,h);$('maskSoftness').value=clamp(Math.min(w,h)*.0023,.7,1.5).toFixed(1);$('dimensions').textContent=f.name+' · '+w+' × '+h+' · '+formatClock(video.duration);$('seek').max=video.duration;$('seek').value=0;$('time').textContent='0:00';box=normalize(cornerBox('br'));}render();setStep('loaded');syncControls();status(mode==='image'?'Image ready. Detect the corner mark automatically or adjust manually.':'Video ready. Select automatic cleanup or adjust the fixed location.');}catch(e){if(token!==generation)return;release();setStep('empty');syncControls();status(e.message||'Could not open that file.',true)}}
$('file').onchange=e=>load(e.target.files[0]);const drop=$('drop');for(const ev of ['dragenter','dragover'])drop.addEventListener(ev,e=>{e.preventDefault();if(!exporting)drop.classList.add('over')});for(const ev of ['dragleave','drop'])drop.addEventListener(ev,e=>{e.preventDefault();drop.classList.remove('over')});drop.addEventListener('drop',e=>load(e.dataTransfer.files[0]));
function previewTick(){if(mode!=='video'||!media||exporting)return;render();$('seek').value=video.currentTime;$('time').textContent=formatClock(video.currentTime);if(!video.paused&&!video.ended)raf=requestAnimationFrame(previewTick);else{$('play').textContent='▶ Play';previewPlaying=false}}
$('seek').oninput=()=>{if(mode==='video'&&media&&!exporting)video.currentTime=Number($('seek').value)};video.addEventListener('seeked',()=>{if(mode==='video'&&media&&!exporting){logoEstimateCache=null;render();$('time').textContent=formatClock(video.currentTime)}});$('play').onclick=async()=>{if(mode!=='video'||!media||exporting)return;if(!video.paused){video.pause();return}try{if(video.ended)video.currentTime=0;video.muted=true;await video.play();previewPlaying=true;$('play').textContent='❚❚ Pause';cancelAnimationFrame(raf);previewTick()}catch{status('Playback is not supported for this video.',true)}};
function downloadBlob(blob,name){const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),30000)}

// Deterministic offline export; the source file, not a live canvas recording, is decoded.
async function exportVideo(){
 if(!sourceVideoFile||!box||!selectionReady){status('Select a video and its fixed watermark area first.',true);return;}
 if(!window.Worker||!window.WebAssembly||typeof HD_EXPORT_WORKER_SOURCE!=='string'){status('Full HD export needs a current desktop Chrome, Edge or compatible browser.',true);return;}
 if(sourceVideoFile.size>250*1024*1024){status('Choose a source clip smaller than 250 MB. Full HD processing is memory-intensive.',true);return;}
 exporting=true;cancelAnimationFrame(raf);video.pause();syncControls();
 const progress=$('progress'),cancel=$('cancelExport');
 progress.style.display='block';cancel.hidden=false;
 const meter=p=>{p=clamp(p,0,100);progress.querySelector('i').style.width=p+'%';progress.setAttribute('aria-valuenow',String(Math.round(p)));};
 meter(0);status('Preparing frame-by-frame Full HD MP4…');
 const url=URL.createObjectURL(new Blob([HD_EXPORT_WORKER_SOURCE],{type:'text/javascript'}));
 let worker,timer,aborted=false,rejectJob;
 cancel.onclick=()=>{aborted=true;rejectJob?.(Error('Export cancelled.'));};
 try{
  worker=new Worker(url);activeExportWorker=worker;
  const settings={};
  for(const key of ['maskSoftness','padding','strength','cleanupMethod','opacity','gain'])settings[key]=$(key).value;
  settings.autoGainToggle=$('autoGainToggle').checked;
  const config={width:original.width,height:original.height,duration:video.duration,box:{...box},settings,outlineLevel,engineURL:new URL('media-engine.mjs',document.baseURI).href};
  const result=await new Promise((resolve,reject)=>{
   rejectJob=reject;
   timer=setTimeout(()=>reject(Error('Export timed out. Try a shorter clip or a faster device.')),40*60*1000);
   worker.onerror=()=>reject(Error('Unable to load the Full HD encoder. Check your internet connection and try a current desktop Chrome or Edge.'));
   worker.onmessage=({data})=>{
    if(data.type==='progress'){meter(data.progress);status(data.message+' '+Math.round(data.progress)+'%');}
    else if(data.type==='fallback'){status('Fast encoding unavailable for this clip. Using slower compatibility export…');console.info('Fast MP4 fallback:',data.reason);}
    else if(data.type==='done')resolve(data);
    else if(data.type==='error')reject(Error(data.message||'Full HD export failed.'));
   };
   worker.postMessage({file:sourceVideoFile,config});
  });
  const blob=new Blob([result.output],{type:'video/mp4'});
  if(blob.size<32||String.fromCharCode(...new Uint8Array(await blob.slice(4,8).arrayBuffer()))!=='ftyp')throw Error('Invalid MP4 output.');
  meter(100);downloadBlob(blob,'gemini-clean-'+result.width+'x'+result.height+'-30fps.mp4');
  status((result.engine==='fast'?'Fast Full HD MP4 downloaded · ':'Compatibility Full HD MP4 downloaded · ')+result.width+' × '+result.height+' · 30 FPS · '+(blob.size/1048576).toFixed(1)+' MB. Review your result.');
 }catch(e){status(aborted?'Export cancelled. Your original video is unchanged.':(e.message||'Video export failed.'),!aborted);}
 finally{
  clearTimeout(timer);worker?.terminate();activeExportWorker=null;URL.revokeObjectURL(url);cancel.hidden=true;rejectJob=null;
  exporting=false;progress.style.display='none';$('play').textContent='▶ Play';syncControls();render();
 }
}
$('download').onclick=()=>{if(!available()||exporting)return;if(mode==='video'){exportVideo();return}render();cleaned.toBlob(blob=>{if(blob){downloadBlob(blob,'gemini-clean-image.png');status('PNG downloaded at '+cleaned.width+' × '+cleaned.height+' pixels.')}else status('Image export failed.',true)},'image/png')};
sampleArt($('exampleBefore'));const ex=$('exampleAfter').getContext('2d');ex.drawImage($('exampleBefore'),0,0);patch(ex,{x:287,y:207,w:25,h:25},2,1);selectMode('image');
