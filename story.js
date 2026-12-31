// IG 限動模板，1080×1920
const SANS='"M PLUS 1 Latin","Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif';
export const TPL=['滿版海報','電影票根','心得語錄','極簡留白'];
export const cv=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h});
export const fd=d=>d.replaceAll('-','.')+' '+['sun','mon','tue','wed','thu','fri','sat'][new Date(d+'T00:00').getDay()]+'.';
export const fontsFor=text=>Promise.race([Promise.allSettled(['300','700'].map(w=>document.fonts.load(`${w} 40px ${SANS}`,text+'0123456789. abcdefghijklmnopqrstuvwxyz日期影院串流一起看的人評分與…　'))),new Promise(k=>setTimeout(k,6000))]);
// 沒有海報時的底圖
export function blankPoster(title){const c=cv(600,900),x=c.getContext('2d');wash(x,600,900);x.fillStyle='#333333';x.textAlign='center';x.font=`700 60px ${SANS}`;const L=lines(x,title,460,5);L.forEach((l,i)=>x.fillText(l,300,470+(i-(L.length-1)/2)*84));return c.toDataURL('image/jpeg',.9)}
function lines(c,t,w,max){const out=[];for(const para of t.split('\n')){let l='';for(const k of para.match(/[\x21-\x7e]+|[\s\S]/gu)||[]){if(l&&c.measureText(l+k).width>w&&!/[，。、！？；：」』）]/.test(k)){out.push(l);l=k.trim()}else l+=k}if(l)out.push(l)}
 if(out.length>max){out.length=max;out[max-1]=out[max-1].slice(0,-1)+'…'}return out}
function star(c,x,y,r,col,ln){c.fillStyle=col;c.beginPath();for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,q=i%2?r*.42:r;c.lineTo(x+Math.cos(a)*q,y+Math.sin(a)*q)}c.closePath();c.fill();if(ln){c.strokeStyle=ln;c.lineWidth=3;c.lineJoin='round';c.stroke()}}
const stars=(c,x,y,r,n,on,off,ln)=>{for(let i=0;i<5;i++){const X=x+r+i*r*2.4,v=Math.max(0,Math.min(1,n-i));star(c,X,y,r,v===1?on:off,v===1&&ln);if(v===.5){c.save();c.beginPath();c.rect(X-r-3,y-r-3,r+3,r*2+6);c.clip();star(c,X,y,r,on,ln);c.restore()}}};
export function cover(c,i,x,y,w,h){const k=Math.max(w/i.width,h/i.height),W=w/k,H=h/k;c.drawImage(i,(i.width-W)/2,(i.height-H)/2,W,H,x,y,w,h)}
function wash(c,W,H){c.fillStyle='#f1f0f3';c.fillRect(0,0,W,H);[[0,0,'#f8e2c8'],[W,H*.12,'#ddd2f2'],[W*.4,H*.45,'#d5e1f3'],[W,H*.95,'#f8e6d0']].forEach(([x,y,k])=>{const g=c.createRadialGradient(x,y,0,x,y,W);g.addColorStop(0,k);g.addColorStop(1,k+'00');c.fillStyle=g;c.fillRect(0,0,W,H)})}
// r：記錄，f：電影，post：已載入的海報圖，n：模板編號，o：顯示選項
export function drawStory(r,f0,post,n,o){
 const f={t:f0.title,o:f0.original||'',y:f0.year},c0=cv(1080,1920),c=c0.getContext('2d'),W=1080,H=1920;
 const T=(s,x,y,size,col,wt=400,fam=SANS,al='left',mw)=>{c.font=`${wt<700?300:700} ${size}px ${fam}`;c.fillStyle=col;c.textAlign=al;c.fillText(s,x,y,mw)};
 const fit=(s,size,w,wt)=>{do c.font=`${wt<700?300:700} ${size}px ${SANS}`;while(c.measureText(s).width>w&&(size-=4)>30);return size};
 const info=[fd(r.date),o.place&&(r.place||r.kind),o.who&&r.who&&'與 '+r.who].filter(Boolean),rate=o.rate&&r.rate;
 if(n===0){cover(c,post,0,0,W,H);const g=c.createLinearGradient(0,H*.45,0,H);g.addColorStop(0,'#0000');g.addColorStop(.55,'#000b');g.addColorStop(1,'#000e');c.fillStyle=g;c.fillRect(0,0,W,H);
  c.font=`300 42px ${SANS}`;const L=o.text?lines(c,o.text,900,4):[];let y=1610-L.length*64;
  T(f.t,90,y-(rate?170:100),fit(f.t,112,900,900),'#fff',900);T(f.o,90,y-(rate?105:35),40,'#fff',400,SANS,'left',900);if(rate)stars(c,90,y-40,24,r.rate,'#fff','#fff5');
  L.forEach((l,i)=>T(l,90,y+45+i*64,42,'#fff'));T(info.join('　'),90,1672,36,'#fff',500,SANS,'left',900)}
 const G='#333333',K='#333333',O='#e2e2e2';
 if(n===1){// 票根：海報以 2:3 完整呈現，高度依資訊多寡調整
  const cell=[['日期',fd(r.date)],o.place&&(r.place?[r.kind,r.place]:['地點',r.kind]),o.who&&r.who&&['一起看的人',r.who],rate&&['評分']].filter(Boolean);
  const w=700,pw=w-64,ph=pw*1.5,h=32+ph+34+286+(Math.ceil(cell.length/2)-1)*118,x=(W-w)/2,y=Math.round(250+(1430-h)/2),cut=y+32+ph+34,L=x+48;
  wash(c,W,H);c.save();c.shadowColor='#0002';c.shadowBlur=50;c.shadowOffsetY=14;c.fillStyle='#fff';c.beginPath();c.roundRect(x,y,w,h,40);c.fill();c.restore();
  // 兩側打孔：把背景畫回來
  c.save();c.beginPath();c.rect(x,y,w,h);c.clip();c.beginPath();c.arc(x,cut,30,0,7);c.closePath();c.moveTo(x+w+30,cut);c.arc(x+w,cut,30,0,7);c.clip();wash(c,W,H);c.restore();
  c.save();c.beginPath();c.roundRect(x+32,y+32,pw,ph,24);c.clip();cover(c,post,x+32,y+32,pw,ph);c.restore();
  c.strokeStyle='#cfcfcf';c.lineWidth=4;c.setLineDash([14,14]);c.beginPath();c.moveTo(x+52,cut);c.lineTo(x+w-52,cut);c.stroke();c.setLineDash([]);
  T(f.t,L,cut+94,fit(f.t,68,w-96,700),K,700,SANS,'left',w-96);T([f.o,f.y].filter(Boolean).join('　'),L,cut+142,30,G,300,SANS,'left',w-96);
  cell.forEach(([a,b],i)=>{const X=L+(i%2)*320,Y=cut+204+(i>>1)*118;T(a,X,Y,26,G);b?T(b,X,Y+42,33,K,700,SANS,'left',284):stars(c,X,Y+34,20,r.rate,K,O)})}
 if(n===2){wash(c,W,H);const x=80,y=280,w=920,h=1360;c.fillStyle='#fff';c.beginPath();c.roundRect(x,y,w,h,48);c.fill();
  c.fillStyle='#0d0d0d';c.beginPath();c.roundRect(x,y+h-340,w,340,[0,0,48,48]);c.fill();
  const txt=o.text||f.t,size=txt.length<40?76:txt.length<90?60:48,lh=size*1.65;c.font=`700 ${size}px ${SANS}`;const L=lines(c,txt,710,Math.floor(860/lh)),y0=y+80+(860-L.length*lh)/2+size;
  L.forEach((l,i)=>T(l,x+75,y0+i*lh,size,K,700));
  const Y=y+h-340;c.save();c.beginPath();c.roundRect(x+60,Y+50,160,240,16);c.clip();cover(c,post,x+60,Y+50,160,240);c.restore();
  T(f.t,x+260,Y+112,fit(f.t,54,600,900),'#fff',900);T(f.o,x+260,Y+160,30,'#fff',400,SANS,'left',600);if(rate)stars(c,x+260,Y+206,19,r.rate,'#fff','#555');T(info.join('　'),x+260,Y+280,30,'#fff',400,SANS,'left',600)}
 if(n===3){c.fillStyle='#fff';c.fillRect(0,0,W,H);c.save();c.beginPath();c.roundRect(230,270,620,930,28);c.clip();cover(c,post,230,270,620,930);c.restore();T(f.t,W/2,1310,fit(f.t,70,860,900),K,900,SANS,'center');T(f.o,W/2,1366,34,G,400,SANS,'center',860);
  if(rate)stars(c,W/2-127,1424,22,r.rate,K,O);(c.font=`300 36px ${SANS}`,o.text?lines(c,o.text,800,2):[]).forEach((l,i)=>T(l,W/2,1520+i*56,36,K,400,SANS,'center'));T(info.join('　'),W/2,1655,32,G,400,SANS,'center',860)}
 return c0}
