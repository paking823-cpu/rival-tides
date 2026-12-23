#version 300 es
precision highp float;
precision highp int;
out vec4 O;
uniform vec2 R, J;
uniform int N, world;
uniform vec4 B[8];
uniform vec3 W[8];
uniform vec3 sunD, sunC, skyT, skyM, skyH, fogC, leafA, leafB, leafC, sandC, rockC, waterD, waterS, cloudC, cloudS;
uniform float fogK, cloudA, lit, amb, gx, seed, wave;
float h1(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
vec2 h2(vec2 p){ return vec2(h1(p),h1(p+17.3)); }
float h3(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+1.),f.x),f.y); }
float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); vec2 e=vec2(0,1);
  return mix(mix(mix(h3(i),h3(i+e.yxx),f.x),mix(h3(i+e.xyx),h3(i+e.yyx),f.x),f.y),mix(mix(h3(i+e.xxy),h3(i+e.yxy),f.x),mix(h3(i+e.xyy),h3(i+e.yyy),f.x),f.y),f.z); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*n2(p); p=mat2(1.6,1.2,-1.2,1.6)*p+3.1; a*=.5; } return s; }
float fb3(vec2 p){ float a=.5,s=0.; for(int i=0;i<3;i++){ s+=a*n2(p); p=mat2(1.6,1.2,-1.2,1.6)*p+3.1; a*=.5; } return s; }
float box(vec3 p,vec3 b){ vec3 q=abs(p)-b; return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.); }
float cyl(vec3 p,float r,float h){ vec2 d=vec2(length(p.xz)-r,abs(p.y)-h); return min(max(d.x,d.y),0.)+length(max(d,0.)); }
float seg(vec3 p,vec3 a,vec3 b,float r){ vec3 q=p-a,s=b-a; return length(q-s*clamp(dot(q,s)/dot(s,s),0.,1.))-r; }
// roofs: base at y=0. w,d half sizes, h height
float gable(vec3 p,float w,float h,float d){ float l=length(vec2(h,d)); return max(max(abs(p.x)-w,-p.y),(abs(p.z)*h+(p.y-h)*d)/l); }
float hip(vec3 p,float w,float h,float d){ float l=length(vec2(h,d)); return max(max((abs(p.x)-w+d)*h/l+(p.y-h)*d/l,-p.y),(abs(p.z)*h+(p.y-h)*d)/l); }
vec2 U(vec2 a,vec2 b){ return a.x<b.x?a:b; }

vec3 sky(vec3 rd){
  float e=max(rd.y,0.); vec3 c=mix(skyH,skyM,smoothstep(0.,.16,e)); c=mix(c,skyT,smoothstep(.12,.46,e));
  float s=max(dot(rd,sunD),0.);
  c+=sunC*(pow(s,6.)*.10+pow(s,60.)*.16)*(world==6?.35:1.);
  float az=atan(rd.x,rd.z);
  if(world==6){ // stars and moon
    vec2 q=vec2(az,e)*230.; vec2 i=floor(q); float k=h1(i); if(k>.985) c+=vec3(.9,.95,1.)*smoothstep(.45,.1,length(fract(q)-.5))*(k-.985)*62.;
    vec2 m=(vec2(az,rd.y)-vec2(.135,.182)); float d=length(m); float cr=fb3(m*70.+4.);
    c+=vec3(.35,.42,.6)*exp(-d*11.)*.55;
    c=mix(c,vec3(1.,.95,.80)*(.72+.5*cr)*mix(.16,1.,smoothstep(-.012,.012,m.x*-.8-m.y*.2+.006)),smoothstep(.034,.031,d));
  } else if(world==6-1){ c=mix(c,vec3(1.,.98,.85)*1.5,smoothstep(.9992,.9996,s)); } else c=mix(c,sunC*1.15,smoothstep(.9989,.9994,s)*(1.-cloudA*.7));
  // heaped clouds with flat bases, lit from the sun side
  vec2 sp=normalize(vec2(sunD.x,max(sunD.y,.12)));
  for(int L=0;L<3;L++){
    float l=float(L); vec2 q=vec2(az*(3.4+l*1.6)+seed*3.7+l*9.,e*(9.+l*5.));
    float base=.05+l*.075; float n=fbm(q*1.25+l*4.); float m=fbm(q*1.25+l*4.+sp*.34);
    float shape=n-abs(e-base-.05)*(4.4)+cloudA*.36-.47;
    float a=smoothstep(.0,.13,shape)*smoothstep(base-.02,base+.02,e+n*.03);
    float light=clamp(.34+(n-m)*4.4+(e-base)*3.6,0.,1.); light=light*light*(3.-2.*light);
    vec3 cc=mix(cloudS,cloudC,light); cc=mix(cc,skyH,.32-.13*l);
    c=mix(c,cc,a*(world==2?.55:.94));
  }
  return c;
}
// small pictures of light: warm lamps near the buildings, used at night and at dusk
vec3 finish(vec3 c){ float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,1.14); c=max(c,0.); c=c/(1.+max(c-0.75,0.)*.62); c=mix(c,c*c*(3.-2.*min(c,1.)),.32); return pow(clamp(c,0.,1.),vec3(1./2.2)); }
