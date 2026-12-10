/* DREAMS globe: local spherical geometry, projected in Canvas 2D.
   No texture downloads, WebGL, libraries, analytics, or simulated live data. */
(function () {
  'use strict';
  function init() {
    const canvas = document.getElementById('globe-canvas');
    if (!canvas || canvas.dataset.fsGlobe === 'ready') return;
    const stage = canvas.closest('.fs-globe-stage') || canvas.parentElement;
    const button = stage.querySelector('[data-globe-motion]');
    let ctx;
    try { ctx = canvas.getContext('2d', { alpha: true }); } catch (_) { /* Static CSS fallback. */ }
    if (!ctx) {
      stage.dataset.globeUnavailable = 'true';
      const fallback = document.createElement('p');
      fallback.className = 'fs-globe-fallback';
      fallback.textContent = 'A world of possibility. One connected DREAMS ecosystem.';
      stage.appendChild(fallback);
      if (button) button.hidden = true;
      return;
    }
    canvas.dataset.fsGlobe = 'ready';
    const PI = Math.PI, TAU = PI * 2, DEG = PI / 180;
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const storageKey = 'dreams-globe-motion';
    let stored;
    try { stored = localStorage.getItem(storageKey); } catch (_) { /* Storage is optional. */ }
    let paused = motionQuery.matches || stored === 'paused';
    let visible = true, running = false, frame = 0, lastTime = 0, lastDraw = 0;
    let elapsed = 0, width = 0, height = 0, radius = 0, cx = 0, cy = 0, dpr = 1;
    const tilt = 11 * DEG, tiltCos = Math.cos(tilt), tiltSin = Math.sin(tilt);
    let turn = 24 * DEG, turnCos = Math.cos(turn), turnSin = Math.sin(turn);

    // Simplified geographic silhouettes. Longitude/latitude coordinates are local
    // geometry, not a political or navigational map. Islands preserve recognizable detail.
    const land = [
      [[-168,71],[-156,72],[-141,69],[-132,70],[-122,74],[-110,74],[-99,69],[-92,73],[-81,72],[-79,65],[-69,62],[-61,58],[-55,52],[-58,47],[-67,44],[-71,42],[-74,40],[-76,35],[-81,26],[-80,25],[-82,25],[-84,30],[-88,30],[-90,29],[-96,28],[-98,25],[-98,22],[-95,18],[-92,16],[-89,16],[-87,13],[-84,10],[-82,8],[-79,9],[-78,8],[-81,7],[-84,9],[-87,12],[-91,14],[-95,16],[-102,17],[-106,21],[-110,24],[-111,28],[-115,32],[-117,32],[-114,28],[-111,24],[-110,23],[-113,24],[-117,29],[-119,34],[-123,38],[-124,42],[-124,48],[-130,54],[-136,58],[-141,60],[-147,61],[-153,58],[-161,55],[-166,56],[-158,60],[-163,64],[-168,65]],
      [[-73,59],[-61,61],[-51,60],[-43,66],[-35,67],[-26,72],[-20,76],[-20,81],[-33,83],[-46,83],[-58,79],[-67,76],[-69,70]],
      [[-81,12],[-74,11],[-71,12],[-66,10],[-61,10],[-58,7],[-52,4],[-50,0],[-44,-2],[-35,-5],[-35,-10],[-39,-17],[-41,-22],[-45,-24],[-48,-28],[-52,-33],[-55,-35],[-58,-39],[-63,-43],[-65,-48],[-68,-55],[-73,-52],[-75,-46],[-74,-40],[-72,-33],[-71,-27],[-70,-19],[-75,-14],[-78,-8],[-81,-4],[-81,1],[-77,7]],
      [[-17,21],[-13,28],[-9,31],[-5,35],[0,36],[8,37],[12,33],[19,31],[25,32],[32,31],[34,27],[36,22],[40,16],[43,12],[50,11],[51,8],[44,1],[41,-4],[39,-11],[35,-18],[35,-23],[31,-29],[26,-34],[19,-35],[16,-29],[12,-18],[13,-11],[9,-2],[9,4],[4,5],[0,5],[-5,5],[-9,5],[-13,9],[-17,15]],
      [[-10,36],[-9,43],[-2,44],[-1,47],[4,49],[7,54],[9,55],[8,58],[5,59],[5,63],[12,68],[20,71],[27,71],[30,69],[33,66],[42,67],[49,69],[58,69],[67,72],[76,73],[87,76],[100,77],[110,74],[120,73],[129,71],[141,72],[150,71],[160,69],[170,66],[179,66],[179,62],[169,60],[164,59],[162,55],[158,52],[155,52],[155,58],[150,60],[142,59],[138,55],[141,51],[141,47],[136,43],[131,42],[129,40],[127,34],[125,36],[125,40],[121,40],[119,36],[122,31],[120,25],[115,23],[111,21],[107,21],[106,16],[109,12],[106,9],[103,10],[101,7],[104,1],[101,1],[98,6],[98,15],[94,18],[91,22],[88,22],[85,18],[81,13],[78,8],[75,12],[72,20],[68,23],[64,25],[60,25],[57,25],[56,22],[52,16],[44,12],[42,16],[39,21],[36,28],[33,31],[35,36],[30,37],[26,40],[23,39],[23,36],[20,39],[18,42],[16,39],[13,38],[12,42],[9,44],[5,43],[3,41],[0,39],[-2,36]],
      [[-8,50],[-5,50],[-3,52],[-1,53],[0,55],[-3,56],[-3,59],[-6,58],[-5,55],[-7,54]],
      [[-10,51],[-6,52],[-6,55],[-9,55],[-10,53]],
      [[-24,64],[-22,66],[-17,67],[-13,65],[-17,63],[-22,63]],
      [[130,31],[132,34],[135,34],[137,36],[140,39],[141,42],[145,44],[145,42],[142,40],[140,36],[136,33],[133,32]],
      [[113,-22],[114,-27],[116,-34],[123,-34],[129,-32],[134,-32],[138,-35],[141,-38],[147,-39],[151,-34],[153,-27],[149,-21],[145,-17],[142,-11],[139,-17],[136,-15],[133,-12],[129,-15],[124,-15],[121,-18],[117,-20]],
      [[47,-13],[50,-16],[49,-22],[45,-26],[43,-24],[44,-19]],
      [[95,5],[99,2],[104,-4],[105,-6],[102,-5],[98,-1]],
      [[108,7],[116,7],[119,2],[116,-3],[111,-4],[108,0]],
      [[105,-6],[114,-7],[115,-9],[110,-9],[106,-8]],
      [[120,-2],[121,1],[125,2],[124,-1],[122,-3],[124,-5],[122,-6],[120,-4]],
      [[131,-1],[139,-2],[145,-5],[150,-6],[148,-10],[141,-9],[137,-5],[132,-4]],
      [[120,18],[123,17],[124,13],[125,10],[126,7],[123,7],[121,12]],
      [[173,-34],[178,-37],[177,-40],[174,-42],[172,-40]],
      [[172,-41],[174,-42],[169,-47],[166,-46],[168,-43]],
      [[-84,23],[-79,23],[-74,20],[-78,20],[-82,22]],
      [[-73,20],[-68,19],[-69,18],[-73,18]],
      [[80,10],[82,8],[81,6],[80,7]]
    ];
    // Original procedural cartography. This texture is generated locally from the
    // silhouettes above; no third-party image or external map service is involved.
    const TEX_W=1024, TEX_H=512;
    function createSurfaceTexture(){
      const map=document.createElement('canvas');map.width=TEX_W;map.height=TEX_H;
      const mapCtx=map.getContext('2d');if(!mapCtx)return null;
      mapCtx.fillStyle='#000';mapCtx.fillRect(0,0,TEX_W,TEX_H);mapCtx.fillStyle='#fff';
      land.forEach(function(poly){
        mapCtx.beginPath();poly.forEach(function(p,i){
          const x=(p[0]+180)/360*TEX_W,y=(90-p[1])/180*TEX_H;
          if(i)mapCtx.lineTo(x,y);else mapCtx.moveTo(x,y);
        });mapCtx.closePath();mapCtx.fill();
      });
      // Major inland seas and lakes help the silhouettes read as Earth.
      mapCtx.fillStyle='#000';
      const lakes=[[[47,47],[51,47],[54,42],[52,37],[49,37],[48,42]],
        [[-92,48],[-87,49],[-84,46],[-87,46]], [[-88,46],[-86,46],[-86,42],[-87,42]],
        [[-84,46],[-81,45],[-82,42],[-84,44]], [[-82,42],[-78,43],[-79,41]],
        [[31,-1],[34,-1],[34,-3],[32,-3]]];
      lakes.forEach(function(poly){mapCtx.beginPath();poly.forEach(function(p,i){const x=(p[0]+180)/360*TEX_W,y=(90-p[1])/180*TEX_H;if(i)mapCtx.lineTo(x,y);else mapCtx.moveTo(x,y);});mapCtx.closePath();mapCtx.fill();});
      const mask=mapCtx.getImageData(0,0,TEX_W,TEX_H).data;
      const pixels=new Uint8ClampedArray(TEX_W*TEX_H*4);
      function landAt(x,y){return mask[(Math.max(0,Math.min(TEX_H-1,y))*TEX_W+(x&TEX_W-1))*4]>127;}
      for(let y=0;y<TEX_H;y++)for(let x=0;x<TEX_W;x++){
        const i=(y*TEX_W+x)*4, isLand=mask[i]>127;
        const lon=x/TEX_W*360-180, lat=90-y/TEX_H*180;
        const wide=Math.sin(x*.047+Math.sin(y*.037)*3)*Math.cos(y*.067-x*.013);
        const fine=Math.sin(x*.61+y*.37)*Math.cos(y*.79-x*.23);
        const terrain=.5+wide*.32+fine*.18;
        const nearLand=landAt(x-3,y)||landAt(x+3,y)||landAt(x,y-3)||landAt(x,y+3);
        const coast=isLand&&(!landAt(x-1,y)||!landAt(x+1,y)||!landAt(x,y-1)||!landAt(x,y+1));
        let r,g,b;
        if(isLand){
          const dry=((lat>12&&lat<33&&lon>-18&&lon<65)||(lat<-18&&lat>-31&&lon>115&&lon<143));
          r=(dry?51:18)+terrain*25;g=(dry?104:102)+terrain*46;b=(dry?105:111)+terrain*38;
          if(coast){r=104+terrain*24;g=223+terrain*25;b=216+terrain*25;}
          if(lat>67){r+=36;g+=28;b+=27;}
        }else{
          r=4+terrain*7;g=32+terrain*23;b=69+terrain*39;
          if(nearLand){r+=6;g+=34;b+=27;}
          // Subtle broad cloud wisps break up the oceans without hiding the map.
          const cloud=Math.sin(x*.022+y*.075+Math.sin(x*.013)*2)*Math.cos(x*.011-y*.023);
          if(cloud>.72&&Math.abs(lat)<62){const haze=(cloud-.72)*45;r+=haze;g+=haze;b+=haze*.8;}
        }
        pixels[i]=r;pixels[i+1]=g;pixels[i+2]=b;pixels[i+3]=isLand?255:0;
      }
      return pixels;
    }
    const surfaceTexture=createSurfaceTexture();
    const surfaceCanvas=document.createElement('canvas'),surfaceCtx=surfaceCanvas.getContext('2d');
    let surfaceImage,surfaceCount=0,surfaceSize=0,surfaceU,surfaceRow,surfacePixel,surfaceLight,surfaceSpec;
    function prepareSurface(){
      if(!surfaceTexture||!surfaceCtx)return;
      const next=Math.max(128,Math.min(440,Math.round(radius*2*dpr)));
      if(surfaceSize===next)return;
      surfaceSize=next;surfaceCanvas.width=next;surfaceCanvas.height=next;
      surfaceImage=surfaceCtx.createImageData(next,next);
      const count=next*next;surfaceU=new Uint16Array(count);surfaceRow=new Uint32Array(count);
      surfacePixel=new Uint32Array(count);surfaceLight=new Float32Array(count);surfaceSpec=new Float32Array(count);surfaceCount=0;
      for(let y=0;y<next;y++)for(let x=0;x<next;x++){
        const nx=(x+.5)/next*2-1,ny=1-(y+.5)/next*2,square=nx*nx+ny*ny;if(square>1)continue;
        const nz=Math.sqrt(1-square),worldY=ny*tiltCos+nz*tiltSin,worldZ=-ny*tiltSin+nz*tiltCos;
        const u=Math.floor((Math.atan2(nx,worldZ)+PI)/TAU*TEX_W);
        const v=Math.min(TEX_H-1,Math.floor((PI/2-Math.asin(worldY))/PI*TEX_H));
        const n=surfaceCount++;surfaceU[n]=u;surfaceRow[n]=v*TEX_W*4;surfacePixel[n]=(y*next+x)*4;
        surfaceLight[n]=.20+Math.max(0,nx*-.43+ny*.35+nz*.82)*.91;
        surfaceSpec[n]=Math.pow(Math.max(0,nx*-.31+ny*.34+nz*.887),30)*48;
        surfaceImage.data[surfacePixel[n]+3]=Math.min(255,(1-square)*next*220);
      }
    }
    function drawSurface(){
      if(!surfaceImage||!surfaceTexture)return;
      const pixels=surfaceImage.data,offset=Math.round(turn/TAU*TEX_W);
      for(let n=0;n<surfaceCount;n++){
        const s=surfaceRow[n]+((surfaceU[n]-offset)&(TEX_W-1))*4,d=surfacePixel[n],light=surfaceLight[n];
        const spec=surfaceSpec[n]*(surfaceTexture[s+3]>.5?.1:.65);
        pixels[d]=surfaceTexture[s]*light+spec*.22;
        pixels[d+1]=surfaceTexture[s+1]*light+spec*.62;
        pixels[d+2]=surfaceTexture[s+2]*light*1.07+spec;
      }
      surfaceCtx.putImageData(surfaceImage,0,0);
      ctx.drawImage(surfaceCanvas,cx-radius,cy-radius,radius*2,radius*2);
    }
    function onLand(lon, lat) {
      return land.some(function (poly) {
        let inside = false;
        for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
          const a = poly[i], b = poly[j];
          if (((a[1] > lat) !== (b[1] > lat)) &&
              lon < (b[0] - a[0]) * (lat - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
        }
        return inside;
      });
    }
    function sphere(lon, lat, scale) {
      const a = lon * DEG, b = lat * DEG, c = Math.cos(b), r = scale || 1;
      return { x: Math.sin(a) * c * r, y: Math.sin(b) * r, z: Math.cos(a) * c * r };
    }
    function project(p, rotate) {
      const x = rotate ? p.x * turnCos + p.z * turnSin : p.x;
      const z = rotate ? p.z * turnCos - p.x * turnSin : p.z;
      const y = p.y * tiltCos - z * tiltSin;
      const depth = p.y * tiltSin + z * tiltCos;
      return { x: cx + x * radius, y: cy - y * radius, z: depth };
    }
    let seed = 28491;
    function random() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
    const dots = [];
    for (let lat = -58; lat <= 82; lat += 2.1) {
      const step = 2.1 / Math.max(.27, Math.cos(lat * DEG));
      for (let lon = -179; lon < 180; lon += step) {
        if (onLand(lon, lat)) dots.push({ p: sphere(lon, lat, 1.002), color: random() > .88 ? 1 : 0, shimmer: random() * TAU });
      }
    }
    const grid = [];
    for (let lat = -60; lat <= 60; lat += 20) {
      const line = [];
      for (let lon = -180; lon <= 180; lon += 3) line.push(sphere(lon, lat));
      grid.push(line);
    }
    for (let lon = -180; lon < 180; lon += 20) {
      const line = [];
      for (let lat = -90; lat <= 90; lat += 3) line.push(sphere(lon, lat));
      grid.push(line);
    }
    const cityCoordinates=[[-117.2,32.7],[-74,40.7],[-.12,51.5],[2.35,48.9],[28,-26.2],[55.3,25.2],[103.8,1.35],[139.7,35.7],[151.2,-33.9],[-46.6,-23.5],
      [-122.4,37.8],[-118.2,34],[-87.6,41.9],[-95.4,29.8],[-80.2,25.8],[-77,38.9],[-71.1,42.4],[-79.4,43.7],[-99.1,19.4],[-74.1,4.7],[-58.4,-34.6],
      [-3.7,40.4],[4.9,52.4],[13.4,52.5],[12.5,41.9],[28.9,41],[31.2,30],[3.4,6.5],[36.8,-1.3],[72.8,19.1],[77.2,28.6],[77.6,13],[100.5,13.8],[114.2,22.3],[121.5,31.2],[116.4,39.9],[127,37.6],[135.5,34.7],[106.8,-6.2],[144.9,-37.8]];
    const cities=cityCoordinates.map(p=>sphere(p[0],p[1],1.012));
    const cityLights=[];
    cityCoordinates.forEach(function(city){for(let i=0;i<11;i++){
      const angle=random()*TAU,spread=.1+random()*1.25;
      cityLights.push({p:sphere(city[0]+Math.cos(angle)*spread/Math.max(.4,Math.cos(city[1]*DEG)),city[1]+Math.sin(angle)*spread*.6,1.004),size:.4+random()*.5});
    }});
    const links = [[0,1],[1,2],[2,5],[2,4],[1,9],[5,6],[6,7],[6,8],[2,24],[6,29],[0,18]];
    const routes = links.map(function (pair, i) {
      const a = cities[pair[0]], b = cities[pair[1]], points = [];
      for (let n = 0; n <= 50; n++) {
        const t = n / 50, x = a.x * (1-t) + b.x*t, y = a.y*(1-t)+b.y*t, z = a.z*(1-t)+b.z*t;
        const length = Math.sqrt(x*x+y*y+z*z), lift = 1.012 + Math.sin(t*PI) * .16;
        points.push({x:x/length*lift,y:y/length*lift,z:z/length*lift});
      }
      return {points: points, gold: i % 3 === 0};
    });
    const stars = Array.from({length: 44}, () => ({x:random(),y:random(),size:.35+random()*.8,alpha:.12+random()*.32}));
    const orbitSpecs = [
      { radius: 1.25, incline: 1.04, angle: -.32, speed: .34, phase: .5, gold: false, nodes: 3 },
      { radius: 1.39, incline: 1.24, angle: .58, speed: -.24, phase: 3.7, gold: true, nodes: 3 },
      { radius: 1.18, incline: .92, angle: 1.23, speed: .18, phase: 2.1, gold: false, nodes: 2 }
    ];
    function orbitPoint(spec, t) {
      const x = Math.cos(t)*spec.radius, y = Math.sin(t)*spec.radius*Math.cos(spec.incline), z = Math.sin(t)*spec.radius*Math.sin(spec.incline);
      return {x:x*Math.cos(spec.angle)-y*Math.sin(spec.angle),y:x*Math.sin(spec.angle)+y*Math.cos(spec.angle),z:z};
    }
    const orbitLines = orbitSpecs.map(spec => Array.from({length:181},(_,i)=>orbitPoint(spec,i/180*TAU)));

    function strokePath(points, rotate, front, color, lineWidth, outside) {
      ctx.beginPath();
      let active = false;
      for (let i=0;i<points.length;i++) {
        const p=project(points[i],rotate);
        const isFront = p.z >= 0;
        const allowed = front === isFront || (outside && Math.hypot(p.x-cx,p.y-cy)>radius*1.008);
        if (allowed) { if(active)ctx.lineTo(p.x,p.y);else ctx.moveTo(p.x,p.y); active=true; }
        else active=false;
      }
      ctx.strokeStyle=color;ctx.lineWidth=lineWidth;ctx.stroke();
    }
    function glow(x,y,size,gold,strength) {
      const rgb=gold?'255,211,130':'108,247,255';
      const gradient=ctx.createRadialGradient(x,y,0,x,y,size*6);
      gradient.addColorStop(0,'rgba('+rgb+','+strength+')');
      gradient.addColorStop(.18,'rgba('+rgb+','+(strength*.52)+')');
      gradient.addColorStop(.48,'rgba('+rgb+','+(strength*.12)+')');
      gradient.addColorStop(1,'rgba('+rgb+',0)');
      ctx.fillStyle=gradient;ctx.beginPath();ctx.arc(x,y,size*6,0,TAU);ctx.fill();
      ctx.fillStyle=gold?'#fff3d3':'#eaffff';ctx.beginPath();ctx.arc(x,y,size,0,TAU);ctx.fill();
    }
    function drawOrbits(front) {
      orbitSpecs.forEach(function(spec,index){
        const rgb=spec.gold?'255,207,121':'106,241,252';
        if(front)strokePath(orbitLines[index],false,true,'rgba('+rgb+',.075)',5,false);
        strokePath(orbitLines[index],false,front,'rgba('+rgb+','+(front?.64:.23)+')',front?1.3:.9,false);
        for(let node=0;node<spec.nodes;node++){
        const phase=elapsed*spec.speed+spec.phase+node/spec.nodes*TAU;
        const direction=spec.speed>0?1:-1;
        for(let j=29;j>=0;j--){
          const t=phase-j*.02*direction, p=project(orbitPoint(spec,t),false);
          if((p.z>=0)!==front)continue;
          const q=project(orbitPoint(spec,t-.023*direction),false);
          ctx.strokeStyle='rgba('+rgb+','+((1-j/30)*(front?1:.34))+')';
          ctx.lineWidth=1.1+(1-j/30)*1.7;ctx.beginPath();ctx.moveTo(q.x,q.y);ctx.lineTo(p.x,p.y);ctx.stroke();
        }
        const head=project(orbitPoint(spec,phase),false);
        if((head.z>=0)===front){
          glow(head.x,head.y,Math.max(2,radius*.0155),spec.gold,front?1:.45);
          if(front&&node===0&&index<2){
            const badge=Math.max(9,radius*.07);ctx.save();
            ctx.shadowColor=spec.gold?'#ffcf67':'#38e8f2';ctx.shadowBlur=12;
            ctx.fillStyle='#08263be8';ctx.strokeStyle=spec.gold?'#efc466':'#56e6ed';ctx.lineWidth=1;
            ctx.beginPath();ctx.arc(head.x,head.y,badge,0,TAU);ctx.fill();ctx.stroke();ctx.shadowBlur=0;
            ctx.fillStyle=spec.gold?'#ffe7a0':'#95fff2';ctx.beginPath();ctx.arc(head.x,head.y-badge*.25,badge*.23,0,TAU);ctx.fill();
            ctx.beginPath();ctx.arc(head.x,head.y+badge*.34,badge*.4,PI,TAU);ctx.lineTo(head.x+badge*.4,head.y+badge*.58);ctx.lineTo(head.x-badge*.4,head.y+badge*.58);ctx.closePath();ctx.fill();ctx.restore();
          }
        }
        }
      });
    }
    function render() {
      if (!width || !height) return;
      ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,width,height);
      turn=24*DEG+elapsed*.115;turnCos=Math.cos(turn);turnSin=Math.sin(turn);
      stars.forEach(function(s){ctx.fillStyle='rgba(148,224,242,'+s.alpha+')';ctx.beginPath();ctx.arc(s.x*width,s.y*height,s.size,0,TAU);ctx.fill();});
      // Grounding light and precision rings keep the sphere visually anchored.
      ctx.save();ctx.translate(cx,cy+radius*1.18);ctx.scale(1,.14);
      const ground=ctx.createRadialGradient(0,0,0,0,0,radius*1.26);
      ground.addColorStop(0,'#b5fff36b');ground.addColorStop(.34,'#49f4e95c');ground.addColorStop(.65,'#12cce33d');ground.addColorStop(.86,'#08759822');ground.addColorStop(1,'#00b8d000');
      ctx.fillStyle=ground;ctx.beginPath();ctx.arc(0,0,radius*1.26,0,TAU);ctx.fill();
      [.57,.78,.98,1.16].forEach(function(r,i){
        ctx.strokeStyle=i===2?'#7afbf4b3':i===1?'#f9ce7680':'#49cbdc66';ctx.lineWidth=i===2?1.5:.8;
        ctx.beginPath();ctx.arc(0,0,radius*r,0,TAU);ctx.stroke();
      });
      for(let i=0;i<64;i++){
        const a=i/64*TAU,inner=i%4===0?1.03:1.10;
        ctx.strokeStyle=i%8===0?'#f5c77b99':'#55dfed66';ctx.lineWidth=i%4===0?1.3:.65;
        ctx.beginPath();ctx.moveTo(Math.cos(a)*radius*inner,Math.sin(a)*radius*inner);
        ctx.lineTo(Math.cos(a)*radius*1.16,Math.sin(a)*radius*1.16);ctx.stroke();
      }
      for(let i=0;i<3;i++){
        const a=elapsed*.13+i*TAU/3;
        ctx.strokeStyle=i===1?'#ffda8ab3':'#a8fff1b3';ctx.lineWidth=2;
        ctx.beginPath();ctx.arc(0,0,radius*.98,a,a+.26);ctx.stroke();
      }
      ctx.restore();
      // Keep the primary pedestal edges crisp after perspective compression.
      [.78,.98,1.16].forEach(function(r,i){
        ctx.strokeStyle=i===0?'#ffd58a9e':i===1?'#a6fff1bd':'#5ce7ef66';
        ctx.lineWidth=i===1?1.1:.7;ctx.beginPath();
        ctx.ellipse(cx,cy+radius*1.18,radius*r,radius*r*.14,0,0,TAU);ctx.stroke();
      });
      drawOrbits(false);
      const atmosphere=ctx.createRadialGradient(cx,cy,radius*.88,cx,cy,radius*1.22);
      atmosphere.addColorStop(0,'#10bcd200');atmosphere.addColorStop(.34,'#5beef579');atmosphere.addColorStop(.55,'#169dde37');atmosphere.addColorStop(1,'#087fc300');
      ctx.fillStyle=atmosphere;ctx.beginPath();ctx.arc(cx,cy,radius*1.22,0,TAU);ctx.fill();
      const ocean=ctx.createRadialGradient(cx-radius*.36,cy-radius*.4,radius*.03,cx+radius*.1,cy+radius*.05,radius*1.12);
      ocean.addColorStop(0,'#155d70');ocean.addColorStop(.36,'#0a3852');ocean.addColorStop(.72,'#06243b');ocean.addColorStop(1,'#021326');
      ctx.fillStyle=ocean;ctx.beginPath();ctx.arc(cx,cy,radius,0,TAU);ctx.fill();
      drawSurface();
      ctx.save();ctx.beginPath();ctx.arc(cx,cy,radius,0,TAU);ctx.clip();
      grid.forEach(line=>strokePath(line,true,true,'rgba(104,204,225,.19)',.65,false));
      // Point size and luminance fall off with surface depth, showing true rotation.
      dots.forEach(function(dot){
        const p=project(dot.p,true);if(p.z<.015)return;
        const light=.12+.31*Math.pow(p.z,.45);
        const size=Math.max(.48,radius*.0048)*(.5+.5*p.z);
        ctx.fillStyle=dot.color?'rgba(115,214,255,'+light+')':'rgba(117,255,234,'+light+')';
        ctx.beginPath();ctx.arc(p.x,p.y,size,0,TAU);ctx.fill();
      });
      const shade=ctx.createLinearGradient(cx-radius,cy,cx+radius,cy);
      shade.addColorStop(0,'#00263b00');shade.addColorStop(.6,'#01091500');shade.addColorStop(1,'#01071150');
      ctx.fillStyle=shade;ctx.fillRect(cx-radius,cy-radius,radius*2,radius*2);ctx.restore();
      routes.forEach(route=>strokePath(route.points,true,true,route.gold?'rgba(255,203,125,.48)':'rgba(113,235,239,.4)',.8,true));
      cityLights.forEach(function(light){
        const p=project(light.p,true);if(p.z<.03)return;
        ctx.fillStyle='rgba(255,225,167,'+(.46+p.z*.44)+')';ctx.beginPath();ctx.arc(p.x,p.y,light.size*(.6+p.z*.65),0,TAU);ctx.fill();
      });
      cities.forEach(function(city,i){const p=project(city,true);if(p.z>.06)glow(p.x,p.y,Math.max(.9,radius*(i<10?.009:.005))*(.65+p.z*.35),i%4!==0,.32+p.z*(i<10?.34:.2));});
      const rim=ctx.createLinearGradient(cx-radius,cy-radius,cx+radius,cy+radius);
      rim.addColorStop(0,'#c9fffaff');rim.addColorStop(.35,'#66f1f6d9');rim.addColorStop(.65,'#2db5de80');rim.addColorStop(1,'#a5e9ff8c');
      ctx.strokeStyle='#36c5ef45';ctx.lineWidth=4.5;ctx.beginPath();ctx.arc(cx,cy,radius+1,0,TAU);ctx.stroke();
      ctx.strokeStyle=rim;ctx.lineWidth=1.8;ctx.beginPath();ctx.arc(cx,cy,radius+.1,0,TAU);ctx.stroke();
      drawOrbits(true);
      stage.dataset.globeReady='true';
    }
    function canRun(){return !paused&&visible&&!document.hidden&&width>0&&height>0;}
    function tick(now){
      if(!canRun()){running=false;frame=0;lastTime=0;return;}
      if(!lastTime)lastTime=now;
      elapsed+=Math.min((now-lastTime)/1000,.08);lastTime=now;
      if(now-lastDraw>=(width<480?1000/30:1000/45)){render();lastDraw=now;}
      frame=requestAnimationFrame(tick);
    }
    function reconcile(){
      if(canRun()&&!running){running=true;lastTime=0;frame=requestAnimationFrame(tick);}
      else if(!canRun()&&running){cancelAnimationFrame(frame);frame=0;running=false;lastTime=0;}
    }
    function resize(){
      const box=stage.getBoundingClientRect();
      width=Math.round(box.width);height=Math.round(box.height);
      if(!width||!height){reconcile();return;}
      dpr=Math.min(window.devicePixelRatio||1,1.75);
      canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
      radius=Math.min(width*.36,height*.39);cx=width*.5;cy=height*.44;
      prepareSurface();
      render();reconcile();
    }
    function updateButton(){
      if(!button)return;
      button.hidden=false;button.setAttribute('aria-pressed',String(paused));
      button.setAttribute('aria-label',paused?'Play globe animation':'Pause globe animation');
      button.title=paused?'Play globe animation':'Pause globe animation';
      const label=button.querySelector('[data-globe-motion-label]');
      if(label)label.textContent=paused?'Play animation':'Pause animation';
    }
    if(button)button.addEventListener('click',function(){
      paused=!paused;updateButton();
      try{localStorage.setItem(storageKey,paused?'paused':'playing');}catch(_){/* Optional preference. */}
      reconcile();
    });
    const motionChanged=function(event){if(event.matches){paused=true;updateButton();reconcile();}};
    if(motionQuery.addEventListener)motionQuery.addEventListener('change',motionChanged);else motionQuery.addListener(motionChanged);
    document.addEventListener('visibilitychange',reconcile);
    window.addEventListener('pagehide',function(){visible=false;reconcile();});
    window.addEventListener('pageshow',function(){visible=true;resize();});
    if('IntersectionObserver'in window){
      const observer=new IntersectionObserver(function(entries){visible=entries[0].isIntersecting;reconcile();},{threshold:.02});
      observer.observe(stage);
    }
    if('ResizeObserver'in window)new ResizeObserver(resize).observe(stage);
    else window.addEventListener('resize',resize,{passive:true});
    window.addEventListener('storage',function(event){
      if(event.key!==storageKey||!['paused','playing'].includes(event.newValue))return;
      paused=event.newValue==='paused'||motionQuery.matches;updateButton();reconcile();
    });
    updateButton();resize();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
