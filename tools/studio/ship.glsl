uniform int T; uniform float dark;
float L,D,Bm; int nm; vec3 mast[3]; // x, height, sail size
void setup(){
  if(T==0){ L=4.5;D=.85;Bm=1.25;nm=1;mast[0]=vec3(0,7.2,0); }
  if(T==1){ L=5.2;D=.9;Bm=1.3;nm=2;mast[0]=vec3(1.6,7.6,0);mast[1]=vec3(-2.1,7.1,0); }
  if(T==2){ L=5.4;D=1.05;Bm=1.45;nm=2;mast[0]=vec3(2.05,8.4,1.9);mast[1]=vec3(-1.9,7.9,1.9); }
  if(T==3){ L=5.7;D=1.45;Bm=1.9;nm=3;mast[0]=vec3(3.1,8.,1.9);mast[1]=vec3(-.23,9.6,2.3);mast[2]=vec3(-3.4,6.9,1.35); }
  if(T==4){ L=6.1;D=1.3;Bm=1.6;nm=3;mast[0]=vec3(3.3,8.7,2.);mast[1]=vec3(0,10.,2.2);mast[2]=vec3(-3.3,8.,1.65); }
}
float sheer(float x){ float u=x/L; float s=D+.42*u*u+(u>0.?.35*u*u*u:0.); if(T==3) s+=smoothstep(-.42,-.46,u)*.75+smoothstep(-.72,-.76,u)*.55+smoothstep(.62,.66,u)*.45; if(T==4) s+=smoothstep(-.55,-.59,u)*.4; return s; }
float hullD(vec3 p,float in_){ float u=p.x/L; float bow=clamp(1.-pow(max(u,0.),2.6),0.,1.),st=mix(1.,.72,smoothstep(-.3,-1.,u)); float w=Bm*bow*st-in_; float top=sheer(p.x); float y=clamp((top-p.y)/(top+1.3),0.,1.); float ww=w*sqrt(max(1.-y*y*.9,0.))*(1.-.10*(1.-y)); float d=abs(p.z)-ww; return max(max(d*.75,p.y-top+in_*.9),max(-1.3-p.y,max(p.x-L*(.90+.075*p.y),-p.x-L*(.94+.03*p.y)))); }
float tri(vec2 p,vec2 a,vec2 b,vec2 c){ vec2 e0=b-a,e1=c-b,e2=a-c,v0=p-a,v1=p-b,v2=p-c; vec2 q0=v0-e0*clamp(dot(v0,e0)/dot(e0,e0),0.,1.),q1=v1-e1*clamp(dot(v1,e1)/dot(e1,e1),0.,1.),q2=v2-e2*clamp(dot(v2,e2)/dot(e2,e2),0.,1.); float s=sign(e0.x*e2.y-e0.y*e2.x); vec2 d=min(min(vec2(dot(q0,q0),s*(v0.x*e0.y-v0.y*e0.x)),vec2(dot(q1,q1),s*(v1.x*e1.y-v1.y*e1.x))),vec2(dot(q2,q2),s*(v2.x*e2.y-v2.y*e2.x))); return -sqrt(d.x)*sign(d.y); }
float fore(vec3 p,vec2 a,vec2 b,vec2 c,float belly){ float d=tri(p.xy,a,b,c); float z=p.z+belly*smoothstep(0.,1.6,-d); return max(abs(z)-.05,d)*.7; }
vec2 map(vec3 p){
  vec2 r=vec2(max(hullD(p,0.),-max(hullD(p,.16),sheer(p.x)-.38-p.y)),1.);
  r=U(r,vec2(max(hullD(p,.1),p.y-sheer(p.x)+.42),2.));
  r=U(r,vec2(seg(p,vec3(L*.9,sheer(L*.9)-.15,0),vec3(L*1.0+(T==0?1.5:2.0),sheer(L)+ .75,0),.09),3.));
  float top=sheer(p.x); r=U(r,vec2(max(abs(abs(p.z)-Bm*.9)-.0,1e3),3.));
  if(T>=3){ vec3 q=p-vec3(-L*.90,D+1.1,0.); r=U(r,vec2(box(q,vec3(.18,.65,Bm*.55)),6.)); }
  for(int i=0;i<nm;i++){ float x=mast[i].x,h=mast[i].y; r=U(r,vec2(seg(p,vec3(x,.2,0),vec3(x,h,0),.13-.05*p.y/h),3.));
    for(int s=-1;s<=1;s+=2){ for(int k=0;k<2;k++) r=U(r,vec2(seg(p,vec3(x-.35-float(k)*.55,D+.2,float(s)*Bm*.92),vec3(x,h*.72,0),.022),4.)); }
    if(mast[i].z>0.){ float w=mast[i].z; r=U(r,vec2(max(cyl(p-vec3(x,h*.60,0),.38,.10),-1e3),3.));
      vec3 q=p-vec3(x,0,0); float c=cos(-.62),s=sin(-.62); q.xz=vec2(c*q.x+s*q.z,-s*q.x+c*q.z);
      for(int k=0;k<3;k++){ float a=k==0?.225:k==1?.60:.86,b=k==0?.52:k==1?.82:.975; if(T==3&&k==2&&i!=1) continue; float y0=h*a+(k==0?.55:0.),y1=h*b,ww=w*(k==0?1.12:k==1?.92:.62); if(i==2&&k==0){ continue; }
        float m=(y0+y1)*.5,hh=(y1-y0)*.5; float v=(q.y-m)/hh; float xx=q.z/(ww*(1.-.09*v)); float bel=.62*w*.55*(1.-xx*xx)*(1.-v*v*.8); float d=max(abs(q.x-.16-bel)-.05,max((abs(xx)-1.)*ww,(abs(v)-1.)*hh+.07*xx*xx*step(v,0.))); r=U(r,vec2(d*.55,5.));
        r=U(r,vec2(seg(q,vec3(.1,y1+.03,-ww*.98),vec3(.1,y1+.03,ww*.98),.07),3.)); }
      if(i==2){ r=U(r,vec2(min(fore(q*vec3(1),vec2(-.1,h*.56),vec2(-.1,D+1.5),vec2(-2.5,D+1.7),.35),fore(q,vec2(-.1,h*.56),vec2(-2.5,D+1.7),vec2(-1.5,h*.64),.3)),5.)); }
    } }
  if(T==0){ r=U(r,vec2(min(fore(p,vec2(-.15,5.),vec2(-.15,1.55),vec2(-4.3,1.65),.55),fore(p,vec2(-.15,5.),vec2(-4.3,1.65),vec2(-2.7,6.4),.5)),5.)); r=U(r,vec2(fore(p,vec2(.15,6.5),vec2(.7,1.6),vec2(5.5,1.75),.5),5.)); r=U(r,vec2(seg(p,vec3(-.1,1.45,0),vec3(-4.5,1.6,0),.08),3.)); r=U(r,vec2(seg(p,vec3(-.1,4.95,0),vec3(-2.8,6.5,0),.07),3.)); }
  if(T==1){ for(int i=0;i<2;i++){ float x=mast[i].x,e=i==0?-3.1:-3.6,h=mast[i].y; r=U(r,vec2(min(fore(p,vec2(x-.15,h*.70),vec2(x-.15,1.6),vec2(x+e,1.7),.5),fore(p,vec2(x-.15,h*.70),vec2(x+e,1.7),vec2(x+e*.62,h*.9),.45)),5.)); r=U(r,vec2(seg(p,vec3(x,1.5,0),vec3(x+e-.1,1.62,0),.07),3.)); r=U(r,vec2(seg(p,vec3(x,h*.69,0),vec3(x+e*.65,h*.91,0),.06),3.)); } }
  if(T>=1){ float x=mast[0].x,h=mast[0].y; r=U(r,vec2(fore(p,vec2(x+.35,h*.86),vec2(x+1.1,2.),vec2(L+1.8,sheer(L)+.75),.45),5.)); }
  return r;
}
vec3 nor(vec3 p){ vec2 k=vec2(1,-1)*.02; return normalize(k.xyy*map(p+k.xyy).x+k.yyx*map(p+k.yyx).x+k.yxy*map(p+k.yxy).x+k.xxx*map(p+k.xxx).x); }
void main(){
  setup(); vec2 uv=(gl_FragCoord.xy+J)/R; vec2 s=vec2(-7.2+14.4*uv.x,-1.6+13.4*uv.y);
  float a=.50; mat2 m=mat2(cos(a),sin(a),-sin(a),cos(a)); vec3 d=normalize(vec3(0,-.13,1.)); vec3 o=vec3(s.x,s.y,0.)-d*22.; o.y+=0.; vec3 sd=sunD;
  // turn the ship so that its side and its sails both show
  o.xz=m*o.xz; d.xz=m*d.xz; sd.xz=m*sd.xz; float t=6.; vec2 h=vec2(1.); bool hit=false;
  for(int i=0;i<170;i++){ h=map(o+d*t); if(h.x<.006){ hit=true; break; } t+=h.x*.85; if(t>38.) break; }
  vec3 p=o+d*t; if(!hit||p.y<-.02){ O=vec4(0.); return; }
  vec3 n=nor(p); float mt=h.y,g=n3(p*3.),f=n3(p*9.); vec3 c=vec3(.3,.18,.1); bool sail=mt==5.;
  if(mt==1.){ float y=sheer(p.x)-p.y; c=mix(vec3(.23,.125,.06),vec3(.36,.21,.11),h1(vec2(floor(p.y/.2),floor(p.x/1.7+h1(vec2(floor(p.y/.2),1.))*3.))))*(.75+.5*f); c*=1.-.35*step(fract(p.y/.2),.16); if(abs(y-.30)<.13) c=dark>.5?vec3(.10,.03,.03):vec3(.55,.36,.12); if(y<.07) c=vec3(.13,.075,.04); if(T>=2&&abs(y-.72)<.17&&abs(fract(p.x/1.05)-.5)<.17&&abs(p.x)<L*.78) c=vec3(.02); if(T>=3&&abs(y-.72)<.26&&abs(p.x)<L*.86&&c.x>.03) c=mix(c,dark>.5?vec3(.07,.06,.07):vec3(.62,.50,.30),.75); c=mix(c,vec3(.05,.08,.06),smoothstep(.45,-.1,p.y)); c*=dark>.5?.20:.62; }
  if(mt==2.) c=vec3(.50,.36,.21)*(.7+.4*step(.15,fract(p.z/.25))); if(mt==3.) c=vec3(.24,.14,.075)*(.8+.4*f)*(dark>.5?.4:1.); if(mt==4.) c=vec3(.08,.06,.05); if(mt==6.) c=.45*mix(vec3(.62,.42,.14),vec3(.95,.7,.3),step(abs(fract(p.z/.7)-.5),.28));
  if(sail){ c=vec3(.86,.77,.60)*(.86+.2*g+.06*f); c*=1.-.13*step(fract((abs(n.x)>.5?p.z:p.x)/.55+.08),.13); c*=1.-.12*step(fract(p.y/1.5),.06); c=mix(c,c*vec3(.72,.62,.50),smoothstep(.5,.8,n3(p*.9+3.))*.6); if(dark>.5) c=vec3(.055,.05,.062)*(.7+.8*g); }
  float sh=1.,q=.25; for(int i=0;i<34;i++){ float k=map(p+n*.08+sd*q).x; sh=min(sh,9.*k/q); q+=clamp(k,.06,.8); if(sh<.02||q>14.) break; } sh=smoothstep(0.,1.,clamp(sh,0.,1.));
  float ao=clamp(.45+.55*map(p+n*.5).x/.5,0.,1.); float df=max(dot(n,sd),0.); if(sail) df=max(df*sh,.42*max(-dot(n,sd),0.)); else df*=sh;
  vec3 col=c*(sunC*df*1.75+mix(skyH*.35,skyT*.6+skyM*.55,.5+.5*n.y)*amb*ao); float e=1.-max(dot(n,-d),0.); col+=skyM*pow(e,4.)*.10;
  O=vec4(finish(col),1.);
}
