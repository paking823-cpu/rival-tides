const float FAR=420.;
float hill(vec2 q){ // ground height, without the quay
  float z=q.y,x=q.x;
  float h=1.9+smoothstep(25.,62.,z)*9.+smoothstep(48.,170.,z)*(5.+38.*fb3(q*.017+seed))+ (fb3(q*.09+seed)-.45)*5.*smoothstep(26.,50.,z);
  h=mix(h,13.5,smoothstep(21.,13.,length((q-vec2(gx,53.))*vec2(.8,1.15))));
  if(world==1){ float d=length((q-vec2(50.,190.))*vec2(1.,.8)); float r=fb3(q*.06)*9.; h=max(h,84.-d*1.0-r-max(0.,9.-d)*1.3); }
  float beach=.085*((x-27.)+.62*z+fb3(q*.12)*9.);
  float sea=clamp(beach,-6.,2.3)+(fb3(q*.5)-.4)*.28*step(-1.,beach);
  return z<1.?sea:max(h,sea);
}
float pathD(vec2 q){ return abs(q.x-gx-sin(q.y*.17-1.)*7.*smoothstep(50.,34.,q.y)); }
vec2 trees(vec3 p,float gh){
  if(p.z<22.||p.z>150.||p.y>gh+11.) return vec2(max(p.y-gh-9.,2.),0.);
  float S=5.2; vec2 b=floor(p.xz/S-.5); vec2 best=vec2(1e3,0.);
  for(int j=0;j<2;j++)for(int i=0;i<2;i++){
    vec2 id=b+vec2(i,j),r=h2(id+seed); vec2 c=(id+.5+(r-.5)*.7)*S;
    if(c.y<25.||h1(id+7.)<.10) continue;
    if(length((c-vec2(gx,53.))*vec2(.72,1.05))<14.5&&c.y>38.) continue;
    if(pathD(c)<3.3&&c.y<50.) continue;
    float s=1.9+r.x*1.7; if(abs(c.x-gx)<17.&&c.y<50.) s*=.72;
    vec3 o=p-vec3(c.x,gh+s*1.05,c.y); // the ground is nearly flat across one tree
    float d=length(o*vec3(1.,.86,1.))-s; best=U(best,vec2(d,h1(id+3.)));
  }
  if(best.x<2.) best.x+= (n3(p*1.15)-.5)*1.7+(n3(p*3.1)-.5)*.75;
  return vec2(best.x*.62,best.y);
}
float palm(vec3 p,vec3 o,float H,float lean){
  p-=o; float b=length(p-vec3(lean*.5,H*.6,0.))-H*.95; if(b>2.) return b;
  float t=clamp(p.y/H,0.,1.); vec3 q=p-vec3(lean*t*t,0.,0.); float d=max(length(q.xz)-(.36-.16*t),abs(p.y-H*.5)-H*.5);
  vec3 c=p-vec3(lean,H,0.); float a=atan(c.z,c.x); float k=6.2832/9.; float id=floor(a/k+.5); a-=id*k; float r=length(c.xz);
  float L=3.9+sin(id*4.)*.5; float u=r/L; float y=c.y-(1.15*sin(u*2.5)-1.75*u*u)-sin(id*2.3)*.35; float w=r*sin(a);
  float leaf=max(max(abs(y+abs(w)*.55)-.10,abs(w)-.62*sin(clamp(u,0.,1.)*3.)*(.75+.25*sin(r*16.))-.02),r-L);
  return min(d,leaf*.55);
}
// each building stands on y=0 and faces -z
vec2 building(vec3 p,int t){
  vec2 r=vec2(1e3,0.);
  if(t==0){ // market hall
    r=vec2(box(p-vec3(0,2.5,0),vec3(6.4,2.5,3.6)),1.); r=U(r,vec2(hip(p-vec3(0,4.9,0),7.3,3.1,4.6),2.));
    vec3 q=p-vec3(0,3.35,-4.6); q.yz=mat2(.93,.36,-.36,.93)*q.yz; r=U(r,vec2(box(q,vec3(6.5,.09,1.35)),6.));
    float x=clamp(floor(p.x/3.2+.5),-2.,2.)*3.2; r=U(r,vec2(cyl(p-vec3(x,1.5,-5.7),.11,1.5),3.));
    r=U(r,vec2(box(p-vec3(-3.6,.55,-4.8),vec3(1.5,.55,.55)),3.)); r=U(r,vec2(box(p-vec3(.4,.5,-4.9),vec3(1.2,.5,.5)),3.)); r=U(r,vec2(cyl(p-vec3(4.1,.65,-5.),.55,.65),3.));
    r=U(r,vec2(length((p-vec3(-3.6,1.2,-4.8))*vec3(.5,1.,1.))-.42,12.));
  } else if(t==1){ // tavern
    r=vec2(box(p-vec3(0,4.,0),vec3(4.4,4.,3.6)),1.); r=U(r,vec2(gable(p-vec3(0,7.9,0),5.,4.1,4.5),2.)); r=U(r,vec2(box(p-vec3(2.8,11.,.6),vec3(.6,1.9,.6)),7.));
    r=U(r,vec2(box(p-vec3(0,4.15,-3.62),vec3(4.45,.14,.12)),3.)); r=U(r,vec2(box(p-vec3(-5.6,1.6,.3),vec3(1.5,1.6,2.6)),1.)); r=U(r,vec2(gable((p-vec3(-5.6,3.1,.3)),1.8,1.3,3.1),2.));
    r=U(r,vec2(box(p-vec3(3.9,4.9,-4.6),vec3(.06,.06,1.)),8.)); r=U(r,vec2(box(p-vec3(3.9,4.,-5.),vec3(.08,.7,.6)),10.));
  } else if(t==2){ // shipyard: a hull on the slip and a crane
    vec3 q=p-vec3(-.6,2.6,-1.); float u=clamp(abs(q.x)/6.4,0.,1.); float w=2.1*(1.-u*u*u*.9); float y=(q.y-.8*u*u)/2.1;
    float hull=length(vec2(q.z/w,min(y-.55,0.)/1.35))-1.; hull=max(hull*1.1,max(abs(q.x)-6.3,y-.62)); float in_=length(vec2(q.z/(w-.25),min(y-.55,0.)/1.2))-1.; hull=max(hull,-in_*1.);
    float ribs=abs(fract(q.x/1.05)-.5)*1.05-.17; if(q.x>0.) hull=max(hull,ribs); r=vec2(hull*.55,3.);
    for(int i=0;i<4;i++){ float x=-5.+float(i)*3.; r=U(r,vec2(seg(p,vec3(x,0,-4.),vec3(x,2.7,-2.6),.13),3.)); }
    r=U(r,vec2(box(p-vec3(-.6,.25,-1.),vec3(6.8,.25,.6)),3.));
    r=U(r,vec2(seg(p,vec3(6.2,0,1.2),vec3(6.2,10.5,1.2),.24),3.)); r=U(r,vec2(seg(p,vec3(6.2,6.2,1.2),vec3(-.4,11.2,.2),.17),3.)); r=U(r,vec2(seg(p,vec3(6.2,10.4,1.2),vec3(-.3,11.2,.2),.05),8.));
    r=U(r,vec2(seg(p,vec3(-.4,11.2,.2),vec3(-.4,6.9,.2),.05),8.)); r=U(r,vec2(box(p-vec3(-.4,6.3,.2),vec3(1.5,.22,.3)),3.));
    r=U(r,vec2(box(p-vec3(3.8,1.7,4.6),vec3(3.6,1.7,1.7)),3.)); r=U(r,vec2(gable(p-vec3(3.8,3.3,4.6),4.1,1.5,2.3),2.));
  } else if(t==3){ // bank
    r=vec2(box(p-vec3(0,.3,-.4),vec3(6.1,.3,4.7)),4.); r=U(r,vec2(box(p-vec3(0,.75,-.2),vec3(5.7,.2,4.2)),4.)); r=U(r,vec2(box(p-vec3(0,3.7,.9),vec3(5.,3.,2.7)),4.));
    float x=clamp(floor(p.x/1.96+.5),-2.5,2.5); x=(floor(clamp(p.x/1.96,-2.99,2.99))+.5)*1.96; r=U(r,vec2(cyl(p-vec3(x,3.6,-3.2),.42,2.8),4.)); r=U(r,vec2(box(p-vec3(x,6.3,-3.2),vec3(.58,.2,.58)),4.));
    r=U(r,vec2(box(p-vec3(0,6.8,-.4),vec3(5.7,.42,4.)),4.)); vec3 q=p-vec3(0,7.2,-.4); r=U(r,vec2(gable(q.zyx,4.3,2.5,6.1),9.));
  } else if(t==4){ // moneylender: a narrow tower house
    r=vec2(box(p-vec3(0,6.,0),vec3(2.7,6.,2.7)),1.); vec3 q=p-vec3(0,11.9,0); float m=max(abs(q.x),abs(q.z)); r=U(r,vec2(max((m*4.6+(q.y-4.6)*3.3)/5.66,-q.y),2.));
    r=U(r,vec2(box(p-vec3(0,8.1,0),vec3(2.95,.17,2.95)),4.)); r=U(r,vec2(box(p-vec3(-2.9,5.6,-3.2),vec3(.06,.06,.9)),8.));
    vec3 g=p-vec3(-2.9,0,-3.7); r=U(r,vec2(min(length(g-vec3(0,5.,0))-.42,min(length(g-vec3(-.42,4.3,0))-.42,length(g-vec3(.42,4.3,0))-.42)),10.));
  } else if(t==5){ // warehouse
    r=vec2(box(p-vec3(0,3.2,0),vec3(5.2,3.2,4.6)),13.); vec3 q=p-vec3(0,6.3,0); float g=gable(q.zyx,4.6,3.9,5.2); r=U(r,vec2(g,13.)); float o=max(gable((q-vec3(0,.12,0)).zyx,5.3,4.3,5.9),-gable((q+vec3(0,.36,0)).zyx,6.,4.3,5.9)); r=U(r,vec2(o,2.));
    r=U(r,vec2(box(p-vec3(0,9.3,-5.4),vec3(.12,.12,.9)),3.)); r=U(r,vec2(seg(p,vec3(0,9.2,-6.1),vec3(0,7.2,-6.1),.04),8.)); r=U(r,vec2(box(p-vec3(5.,.6,-6.),vec3(.7,.6,.7)),3.)); r=U(r,vec2(box(p-vec3(4.4,1.6,-5.9),vec3(.5,.45,.5)),3.)); r=U(r,vec2(cyl(p-vec3(-4.6,.7,-5.8),.55,.7),3.));
  } else { // governor
    r=vec2(box(p-vec3(0,2.7,.6),vec3(10.4,2.7,2.8)),14.); r=U(r,vec2(hip(p-vec3(0,5.3,.6),11.,1.9,3.5),9.)); r=U(r,vec2(box(p-vec3(0,3.8,-.4),vec3(3.5,3.8,3.6)),4.));
    float x=(floor(clamp(p.x/2.1,-1.5,1.49)+.5))*2.1; r=U(r,vec2(cyl(p-vec3(x,3.4,-4.6),.3,3.4),4.)); r=U(r,vec2(box(p-vec3(0,7.1,-2.2),vec3(3.9,.4,3.)),4.));
    r=U(r,vec2(box(p-vec3(0,.2,-3.4),vec3(4.4,.3,2.4)),4.)); r=U(r,vec2(cyl(p-vec3(0,8.3,-.2),2.7,.9),4.)); r=U(r,vec2(max(length((p-vec3(0,9.1,-.2))*vec3(1,.86,1))-2.75,9.-p.y),9.));
    r=U(r,vec2(seg(p,vec3(0,11.,-.2),vec3(0,16.2,-.2),.1),8.)); r=U(r,vec2(box(p-vec3(1.6,15.3+sin(p.x*2.)*.16,-.2),vec3(1.5,.85,.05)),15.));
  }
  return r;
}
int hitB;
vec2 map(vec3 p){
  float gh=hill(p.xz); vec2 r=vec2((p.y-gh)*.62,20.);
  r=U(r,vec2(box(p-vec3(0,-.92,13.),vec3(120.,3.,12.6)),21.)); // quay
  if(p.z<2.5&&p.y<4.){ float x=floor(p.x/4.2+.5)*4.2; r=U(r,vec2(cyl(p-vec3(x,-.4,-.35),.38,3.5),3.)); r=U(r,vec2(box(p-vec3(p.x,1.55,-.1),vec3(1.,.2,.32)),3.)); }
  vec2 t=trees(p,gh); r=U(r,vec2(t.x,30.+t.y));
  hitB=-1;
  for(int i=0;i<N;i++){ vec3 o=p-vec3(B[i].x,B[i].w,B[i].y); float b=box(o-vec3(0,8.,0),vec3(11.6,9.,7.5)); if(b>1.5){ r=U(r,vec2(b,0.)); continue; } vec2 d=building(o,int(B[i].z)); if(d.x<r.x){ r=d; hitB=i; } }
  float pm=min(palm(p,vec3(39.,1.4,-9.),10.5,-2.6),min(palm(p,vec3(-50.5,1.9,6.),11.,2.4),palm(p,vec3(44.5,1.6,-4.),8.,1.8)));
  r=U(r,vec2(pm,40.));
  if(world==6){ vec3 q=p-vec3(43.,0.,58.); float y=hill(vec2(43.,58.)); q.y-=y-2.; float k=clamp(q.y/18.,0.,1.); r=U(r,vec2(max(length(q.xz)-(2.5-k*.8),abs(q.y-9.)-9.)*.9,16.)); r=U(r,vec2(cyl(q-vec3(0,18.3,0),2.4,.25),8.)); r=U(r,vec2(cyl(q-vec3(0,19.8,0),1.25,1.3),17.)); r=U(r,vec2(max(length(q.xz)+(q.y-23.2)*.9,21.-q.y)*.7,2.)); }
  if(world==7){ vec3 q=p-vec3(21.,-2.,-27.); q.xy=mat2(.995,.09,-.09,.995)*q.xy; float b=max(box(q-vec3(0,3.8,0),vec3(1.9,3.8,1.9)),-box(q-vec3(0,5.6,0),vec3(1.1,1.4,3.))); b=max(b,-box(q-vec3(0,5.6,0),vec3(3.,1.4,1.1))); r=U(r,vec2(b,18.)); float m=max(abs(q.x),abs(q.z)); r=U(r,vec2(max((m*3.4+(q.y-11.)*2.2)/4.05,7.5-q.y),9.)); r=U(r,vec2(max(length((q-vec3(0,5.9,0))*vec3(1,.75,1))-.75,5.1-q.y),10.)); }
  return r;
}
vec3 nor(vec3 p,float e){ vec2 k=vec2(1,-1); return normalize(k.xyy*map(p+k.xyy*e).x+k.yyx*map(p+k.yyx*e).x+k.yxy*map(p+k.yxy*e).x+k.xxx*map(p+k.xxx*e).x); }
float shadow(vec3 o,vec3 d){ float t=.35,r=1.; for(int i=0;i<44;i++){ float h=map(o+d*t).x; r=min(r,11.*h/t); t+=clamp(h,.16,5.); if(r<.02||t>95.) break; } return smoothstep(0.,1.,clamp(r,0.,1.)); }
float occ(vec3 p,vec3 n){ float s=0.,w=1.; for(int i=1;i<=5;i++){ float h=.35*float(i)*float(i)*.5+.1; s+=(h-map(p+n*h).x)*w; w*=.62; } return clamp(1.-s*.62,0.,1.); }
float win(vec2 q,vec2 c,vec2 s){ vec2 d=abs(q-c)-s; return max(d.x,d.y); }
// colour of a surface. glow is light it gives out
vec3 paint(float m,vec3 p,vec3 n,inout vec3 nn,out vec3 glow){
  glow=vec3(0.); vec3 c=vec3(.5); float g=n3(p*2.3),f=n3(p*7.);
  if(m>=30.&&m<31.1){ float k=m-30.; c=k<.4?leafA:k<.75?leafB:leafC; c*=.62+.62*n3(p*2.6)+.3*(f-.5); c*=.55+.5*smoothstep(-1.,1.,n.y); nn=normalize(n+(vec3(n3(p*4.),n3(p*4.+9.),n3(p*4.+19.))-.5)*1.1); return c; }
  if(m==40.){ c=p.y>8.?(world==4?vec3(.13,.22,.05):mix(leafB,leafC,.35))*(.75+.5*f):vec3(.30,.21,.13)*(.7+.5*step(.5,fract(p.y*1.4))); return c; }
  if(m==20.){ // ground
    if(p.z<1.5){ c=sandC*(.86+.28*f+.1*g); float wet=smoothstep(.75,.1,p.y); c*=1.-.45*wet; return c; }
    c=mix(leafA,leafB,g)*(.55+.4*f); float rk=smoothstep(.74,.52,n.y); c=mix(c,rockC*(.6+.7*fb3(p.xy*.5+p.z*.3)),rk); if(p.z>150.) c=mix(c,rockC*(.7+.5*g),smoothstep(34.,52.,p.y));
    float pd=pathD(p.xz); if(p.z<52.&&p.z>24.) c=mix(c,sandC*(.62+.3*f),smoothstep(2.6,1.9,pd+g*.8));
    if(length((p.xz-vec2(gx,50.))*vec2(.8,1.15))<11.) c=mix(c,sandC*(.6+.25*f),.55);
    if(world==1&&p.z>120.){ vec2 q=p.xz-vec2(50.,190.); float a=atan(q.x,-q.y),r=length(q); c=vec3(.085,.06,.07)*(.6+g); float lv=smoothstep(.12,.0,abs(sin(a*3.+fb3(vec2(r*.09,a*2.))*5.))-.10-r*.0013)*smoothstep(64.,16.,r); lv=max(lv,smoothstep(12.,8.,r)); glow=mix(vec3(1.5,.22,.02),vec3(2.2,1.05,.22),lv*n2(vec2(r*.5,a*9.)))*lv; }
    return c; }
  if(m==21.){ if(n.y>.5){ float s=floor(p.z/1.1); c=mix(vec3(.42,.34,.26),vec3(.56,.47,.36),h1(vec2(floor(p.x/1.5+h1(vec2(s,1.))*3.),s)))*(.75+.4*f); vec2 e=vec2(fract(p.x/1.5+h1(vec2(s,1.))*3.),fract(p.z/1.1)); c*=1.-.35*max(step(e.x,.07),step(e.y,.1)); }
    else { vec2 q=vec2(p.x/1.9+step(1.,mod(p.y/.8,2.))*.5,p.y/.8); c=rockC*.9*(.65+.5*h1(floor(q)))*(.8+.4*f); vec2 e=fract(q); c*=1.-.45*max(step(e.x,.06),step(e.y,.12)); c=mix(c,vec3(.10,.17,.09),smoothstep(1.,-.2,p.y+g*.6)*.75); } return c; }
  if(m==16.){ c=mix(vec3(.82,.79,.73),vec3(.62,.14,.10),step(.5,fract((p.y-hill(vec2(43.,58.))+2.)/9.)))*(.8+.25*g); return c; }
  if(m==17.){ glow=vec3(3.,2.1,.9); return vec3(1.); }
  if(m==18.){ vec2 q=vec2((p.x+p.z)/1.1+step(1.,mod(p.y/.5,2.))*.5,p.y/.5); c=vec3(.34,.38,.38)*(.65+.5*h1(floor(q)))*(.8+.4*f); c=mix(c,vec3(.12,.2,.12),smoothstep(3.,0.,p.y+g)); return c; }
  vec3 wc=hitB>=0?W[hitB]:vec3(.8); vec3 q=hitB>=0?p-vec3(B[hitB].x,B[hitB].w,B[hitB].y):p; int t=hitB>=0?int(B[hitB].z):9; bool front=n.z<-.6, side=abs(n.x)>.6; vec2 u=front?q.xy:q.zy;
  if(m==2.){ float s=length(vec2(n.y,1.))*1.; float row=q.y/.62; float along=abs(n.x)>abs(n.z)?q.z:q.x; vec2 k=vec2(along/.62+step(1.,mod(row,2.))*.5,row); c=mix(vec3(.46,.17,.10),vec3(.66,.29,.16),h1(floor(k)+float(t)))*(.78+.35*g); c*=.62+.5*smoothstep(0.,.55,fract(row)); c*=1.-.22*step(fract(k.x),.14); c=mix(c,vec3(.16,.2,.1),smoothstep(.62,.8,g)*.35); return c; }
  if(m==3.){ c=mix(vec3(.25,.15,.085),vec3(.43,.28,.16),n3(p*vec3(1.2,5.,5.)))*(.75+.45*f); c=mix(c,vec3(.09,.12,.07),smoothstep(.9,-.3,p.y)*step(p.z,1.)*.8); return c; }
  if(m==6.){ c=step(.5,fract(q.x/1.62))>.5?vec3(.68,.13,.10):vec3(.86,.80,.68); return c*(.85+.2*g); }
  if(m==7.){ c=vec3(.42,.22,.16)*(.7+.5*h1(floor(vec2(q.x/.4,q.y/.25)))); return c; }
  if(m==8.) return vec3(.10,.09,.09);
  if(m==9.){ c=mix(vec3(.20,.40,.37),vec3(.33,.55,.48),g)*(.8+.3*f); c*=.86+.16*step(.12,fract(q.x/.8)); return c; }
  if(m==10.){ nn=n; return vec3(.86,.58,.17)*(.8+.4*g); }
  if(m==12.) return mix(vec3(.75,.38,.08),vec3(.55,.60,.12),step(.5,f))*1.;
  if(m==15.) return mix(vec3(.55,.10,.16),vec3(.80,.62,.26),step(abs(q.y-15.3),.22));
  // walls: plaster, stone, or boards, with weather stains
  float stain=smoothstep(.45,.85,n3(vec3(u.x*1.6,u.y*.35,4.)+p.z*.0))*smoothstep(0.,6.,u.y);
  if(m==1.||m==14.){ c=(m==14.?mix(wc,vec3(.85),.35):wc)*(.86+.2*g+.1*f); c=mix(c,c*vec3(.62,.56,.50),stain*.55); c=mix(c,vec3(.40,.37,.34)*(.7+.5*h1(floor(vec2(u.x/.7+step(1.,mod(u.y/.4,2.))*.5,u.y/.4)))),smoothstep(1.,.75,u.y)*.85); c=mix(c,vec3(.45,.26,.18)*(.7+.5*h1(floor(u/vec2(.5,.22)))),smoothstep(.70,.76,n3(vec3(u*.42,float(t)+W[max(hitB,0)].x*9.)))); }
  if(m==4.){ c=vec3(.80,.77,.70)*(.82+.2*g+.1*f); c=mix(c,c*vec3(.66,.64,.60),stain*.6); }
  if(m==13.){ float bd=floor(u.x/.55); c=mix(wc*.62,wc*.86,h1(vec2(bd,3.)))*(.72+.45*n3(vec3(u.x*7.,u.y*.7,1.))); c*=1.-.45*step(fract(u.x/.55),.13); }
  if(front||side){ float d=1e3,fr=1e3,dr=1e3; float r_=.0;
    if(t==0&&front) d=min(win(u,vec2(-4.2,4.1),vec2(.55,.42)),min(win(u,vec2(0,4.1),vec2(.55,.42)),win(u,vec2(4.2,4.1),vec2(.55,.42)))), dr=min(win(u,vec2(-4.,1.4),vec2(1.3,1.4)),min(win(u,vec2(0.,1.4),vec2(1.3,1.4)),win(u,vec2(4.,1.4),vec2(1.3,1.4))));
    if(t==1&&q.x>-4.45){ d=min(win(u,vec2(-2.5,5.9),vec2(.62,.9)),min(win(u,vec2(0.,5.9),vec2(.62,.9)),win(u,vec2(2.5,5.9),vec2(.62,.9)))); if(front) d=min(d,min(win(u,vec2(-2.8,2.2),vec2(.75,.85)),win(u,vec2(2.9,2.2),vec2(.75,.85)))),dr=win(u,vec2(.1,1.4),vec2(.75,1.4)); }
    if(t==3&&front&&q.z>-2.2) d=min(win(u,vec2(-2.9,3.6),vec2(.55,1.1)),win(u,vec2(2.9,3.6),vec2(.55,1.1))),dr=win(u,vec2(0,2.4),vec2(.9,1.6));
    if(t==4){ d=min(win(u,vec2(-1.2,9.7),vec2(.45,.8)),win(u,vec2(1.2,9.7),vec2(.45,.8))); d=min(d,win(u,vec2(1.2,6.2),vec2(.5,.8))); d=min(d,win(u,vec2(-1.2,6.2),vec2(.5,.8))); if(front) d=min(d,win(u,vec2(-1.3,2.6),vec2(.5,.7))),dr=win(u,vec2(.9,1.4),vec2(.7,1.4)); }
    if(t==5&&front){ d=win(u,vec2(0,7.6),vec2(.7,.7)); dr=win(u,vec2(0,2.4),vec2(2.3,2.4)); }
    if(t==6&&front){ float x=abs(q.x); if(m==14.) d=min(win(vec2(x,u.y),vec2(5.4,2.9),vec2(.6,1.1)),win(vec2(x,u.y),vec2(8.3,2.9),vec2(.6,1.1))); if(m==4.&&q.z>-4.3) dr=win(u,vec2(0,2.),vec2(.9,1.8)),d=min(win(vec2(x,u.y),vec2(2.2,3.),vec2(.5,1.1)),win(u,vec2(0,5.7),vec2(.6,.7))); }
    if(d<.16){ if(d<0.){ vec2 bar=abs(fract(u*1.05)-.5); vec3 room=vec3(.05,.07,.10)+.35*skyM*(.5+.5*n2(u*3.)); c=room; float on=step(.22,h1(floor(u/2.2)+float(hitB)*3.)); if(lit>.05){ glow=vec3(1.7,.93,.32)*lit*mix(.25,1.,on)*(.75+.4*n2(u*4.)); c=vec3(.3,.2,.1); } if(min(bar.x,bar.y)<.055){ c=vec3(.28,.2,.14); glow*=.15; } } else c=vec3(.70,.66,.58)*(.8+.2*g); }
    else if(d<.62&&(t==1||t==4)&&abs(u.y-(t==4?6.2:5.9))<1.1){ c=vec3(.16,.30,.30)*(.7+.35*step(.5,fract(u.y*3.4))); }
    if(dr<.18){ if(dr<0.){ c=mix(vec3(.20,.11,.065),vec3(.30,.18,.10),h1(vec2(floor(u.x/.32),2.)))*(.75+.4*f); if(t==5){ vec2 a=abs(vec2(u.x,u.y-2.4)); if(abs(a.x/2.3-a.y/2.4)<.09||a.x>2.1||a.y>2.2) c=vec3(.36,.23,.13); } if(t==0){ c=vec3(.10,.075,.06); if(lit>.05) glow=vec3(.8,.42,.14)*lit; } } else c=vec3(.52,.47,.40)*(.8+.3*g); }
  }
  return c;
}
vec3 lamps(vec3 p,vec3 n){ vec3 s=vec3(0.); if(lit<.05) return s; for(int i=0;i<N;i++){ vec3 l=vec3(B[i].x+2.,B[i].w+3.6,B[i].y-6.6)-p; float d=dot(l,l); s+=vec3(1.25,.60,.20)*max(dot(n,normalize(l)),0.)*18./(d+9.)*1.; } return s*lit; }
vec4 march(vec3 o,vec3 d,int steps,float far){ float t=.4; vec2 h=vec2(1.); for(int i=0;i<210;i++){ if(i>=steps) break; h=map(o+d*t); if(h.x<.0011*t+.004){ return vec4(t,h.y,1.,0.); } t+=h.x*.92; if(t>far) break; } return vec4(far,0.,0.,0.); }
vec3 fog(vec3 c,vec3 o,vec3 d,float t){ float a=1.-exp(-t*fogK*fogK*t); vec3 fc=mix(fogC,sunC,.22*pow(max(dot(d,sunD),0.),5.)); c=mix(c,fc,a);
  if(world==2){ for(int i=0;i<2;i++){ float z=i==0?38.:74.; float s=(z-o.z)/d.z; if(s<t){ vec3 p=o+d*s; float m=smoothstep(11.+float(i)*13.,3.+float(i)*9.,p.y)*smoothstep(.25,.7,fbm(vec2(p.x*.028+float(i)*7.,p.y*.10))); c=mix(c,fogC*1.05,m*.5); } } }
  return c; }
vec3 shade(vec3 o,vec3 d,float t,float m,bool cheap){
  vec3 p=o+d*t; map(p); int hb=hitB; vec3 n=nor(p,max(.02,t*.0009)),nn=n,gl; hitB=hb; vec3 a=paint(m,p,n,nn,gl); a*=a*.6+.44; // deepen
  float sh=cheap?1.:shadow(p+n*.12,sunD), ao=cheap?.8:occ(p,n); float df=max(dot(nn,sunD),0.);
  if(m>=30.&&m<41.) df=mix(df,.5+.5*dot(nn,sunD),.35); // light passes through leaves
  vec3 up=mix(mix(skyH,sandC,.4)*.35,mix(skyM,skyT,.4),.5+.5*nn.y);
  vec3 c=a*(sunC*df*sh*1.55+up*amb*ao+sandC*sunC*.10*max(-nn.y+.25,0.)*ao+lamps(p,n)*ao)+gl;
  return fog(c,o,d,t);
}
float wv(vec2 p){ return fb3(p*vec2(.16,.42)+seed)*.9+n2(p*vec2(.55,1.7)+4.)*.16; }
void main(){
  vec2 uv=(gl_FragCoord.xy+J-vec2(.5*R.x,149.))/R.x; vec3 ro=vec3(0,21.,-108.),ta=vec3(0,14.2,20.); vec3 f=normalize(ta-ro),r=normalize(cross(vec3(0,1,0),f)),u=cross(f,r); vec3 rd=normalize(uv.x*r*.88+uv.y*u*.88+f);
  float tw=rd.y<0.?-ro.y/rd.y:1e5; vec4 h=march(ro,rd,210,FAR); vec3 c;
  if(tw<h.x){ // water
    vec3 p=ro+rd*tw; float dist=tw; vec2 e=vec2(.18,0.); float k=(.17+wave)*(40./(40.+dist*.2)); vec3 n=normalize(vec3((wv(p.xz-e.xy)-wv(p.xz+e.xy))*k,.36,(wv(p.xz-e.yx)-wv(p.xz+e.yx))*k*1.15));
    vec3 rf=reflect(rd,n); rf.y=abs(rf.y)+.01; rf=normalize(rf); vec4 q=march(p+vec3(0,.05,0),rf,90,170.); vec3 s=q.z>.5?shade(p,rf,q.x,q.y,true):sky(rf);
    float fr=.045+.955*pow(1.-max(dot(-rd,n),0.),5.); fr=clamp(fr*1.5+.05,0.,.92); float depth=max(-hill(p.xz),0.); if(p.z>-1.5) depth=max(depth,2.);
    vec3 body=mix(waterS,waterD,1.-exp(-depth*.62)); body*=.72+.55*wv(p.xz*.7); float sh=shadow(p+vec3(0,.1,0),sunD); body*=mix(.62,1.,sh);
    c=mix(body,s,fr); float sp=pow(max(dot(rf,sunD),0.),190.); c+=sunC*sp*1.7*sh;
    float fm=smoothstep(.30,.02,depth-.16*sin(p.x*.9+p.z*.6)-.1*n2(p.xz*2.)); c=mix(c,vec3(.88,.93,.92)*(sunC*.55+.45*skyM+.1),fm*.8); float px=abs(fract(p.x/4.2+.5)-.5)*4.2; c=mix(c,skyM+.15,smoothstep(.75,.45,length(vec2(px,p.z+.35)))*.45);
    c=fog(c,ro,rd,tw*.8);
  } else if(h.z>.5) c=shade(ro,rd,h.x,h.y,false); else c=sky(rd);
  if(world==6){ // the lighthouse beam
    vec3 L=vec3(43.,hill(vec2(43.,58.))+17.8,58.); vec3 bd=normalize(vec3(-1.,.10,-.30)); vec3 w=ro-L; float b=dot(rd,bd),d1=dot(rd,w),e1=dot(bd,w),den=1.-b*b; float sc=(e1-b*d1)/den,tc=(b*e1-d1)/den; if(sc>0.&&tc<h.x){ float dd=length(w+rd*tc-bd*sc),wd=.7+sc*.075; c+=vec3(1.,.84,.5)*smoothstep(wd,wd*.2,dd)*.42*exp(-sc*.016); } vec3 v=L-ro; float gd=length(cross(rd,v)); c+=vec3(1.,.62,.24)*(.5*exp(-gd*.5)+.10*exp(-gd*.11)); for(int i=0;i<N;i++){ vec3 l=vec3(B[i].x+2.,B[i].w+3.6,B[i].y-6.6)-ro; float g=length(cross(rd,l)); c+=vec3(1.,.52,.18)*(.32*exp(-g*1.1)+.05*exp(-g*.22)); } }
  if(world==1){ vec3 v=vec3(50.,76.,190.)-ro; float g=length(cross(rd,v)); c+=vec3(1.,.26,.06)*.55*exp(-g*.045); vec2 s=vec2(dot(rd,r),rd.y)*330./dot(rd,f)-vec2(dot(normalize(v),r),normalize(v).y)*330./dot(normalize(v),f); if(s.y>-2.&&h.z<.5){ float w=5.+s.y*.42; float sm=fbm(vec2(s.x*.055+s.y*.02,s.y*.05-3.)); float a=smoothstep(w,w*.25,abs(s.x-s.y*.42+(sm-.5)*22.))*smoothstep(-2.,5.,s.y)*smoothstep(.22,.55,sm); c=mix(c,mix(vec3(.10,.055,.075),vec3(.62,.20,.08),exp(-s.y*.055)*sm*1.4),a*.92); } }
  if(world==7){ vec2 q=gl_FragCoord.xy; float k=floor((q.x*3.+q.y*-1.)/43.); float on=step(h1(vec2(k,floor((q.y+h1(vec2(k,1.))*90.)/11.))),.17)*step(mod(q.x*3.-q.y,43.),2.9); c=mix(c,vec3(.55,.63,.68),on*.42); }
  O=vec4(finish(c),1.);
}
