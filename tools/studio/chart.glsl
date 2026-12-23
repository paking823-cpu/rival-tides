// The sea chart, seen from above, with real slopes and shadows.
uniform vec4 P[8]; // x, y, radius, dock angle
uniform vec3 la[8],lb[8],lc[8],sd_[8];
int who;
float edge(vec2 p){ // distance inside the coast. Above zero is land
  float e=-1e3; who=-1; float k=(fbm(p*.030+3.)-.48)*30.+(n2(p*.16)-.5)*5.;
  for(int i=0;i<8;i++){ float d=P[i].z*1.10-length(p-P[i].xy)+k*P[i].z/62.; if(d>e){ e=d; who=i; } }
  vec2 a=normalize(vec2(165.,310.)); float s=dot(p-vec2(690.,622.),a)*1.+k*1.3; if(s>e){ e=s; who=-1; }
  float w=(1.-length((p-vec2(-34.,332.))/vec2(72.,122.)))*72.+k*.8; if(w>e){ e=w; who=-1; } return e;
}
float H(vec2 p){ float e=edge(p); int w=who; if(e<0.) return max(e*.12,-6.); float a=smoothstep(3.,30.,e); float n=fbm(p*.055+7.); float r=1.-abs(2.*fb3(p*.045+2.)-1.); float h=min(e*.22,1.2)+a*(n*10.+r*r*17.);
  if(w==1){ float d=length(p-P[1].xy+vec2(0,8.)); h=max(h*.6,31.-d*1.15-max(0.,5.5-d)*3.2+n*5.); } return h+a*(n2(p*.75)-.5)*2.6+a*(n2(p*.36)-.5)*2.2; }
void main(){
  vec2 p=(vec2(gl_FragCoord.x,R.y-gl_FragCoord.y)+J*vec2(1,-1))/R*vec2(1000.,620.); float e=edge(p); int w=who; float h=H(p); vec3 c; vec3 sn=normalize(vec3(-.62,-.50,.60)); // light from the top left
  vec3 A=leafA,Bb=leafB,C=leafC,S=sandC; if(w>=0){ A=la[w];Bb=lb[w];C=lc[w];S=sd_[w]; }
  float sh=1.; for(int i=1;i<14;i++){ float t=float(i)*2.1; float k=H(p+sn.xy/length(sn.xy)*t)-max(h,0.)-t*.72; sh=min(sh,1.-smoothstep(-1.,2.5,k)); }
  if(e>0.){ vec2 q=vec2(1.5,0.); vec3 n=normalize(vec3(H(p-q.xy)-H(p+q.xy),H(p-q.yx)-H(p+q.yx),3.4)); float g=n2(p*.42),f=n2(p*1.1); c=mix(A,Bb,g); c=mix(c,C,smoothstep(.62,.8,f)); c*=.55+.75*n2(p*.8+5.); c=mix(c,rockC*vec3(.62,.56,.48)*(.5+.6*f),smoothstep(14.,22.,h)); c=mix(S*(.85+.25*f),c,smoothstep(3.5,6.5,e+g*2.)); c*=1.-.3*smoothstep(2.,0.,e);
    c*=vec3(1.05,1.,.9)*(1.75*max(dot(n,sn),0.)*mix(.25,1.,sh)+.34);
    if(w==1){ float d=length(p-P[1].xy+vec2(0,8.)); float l=max(smoothstep(6.,3.5,d),smoothstep(.55,.8,n2(vec2(atan(p.x-P[1].x,p.y-P[1].y)*2.6,d*.05)))*smoothstep(24.,9.,d)); c=mix(c,mix(vec3(.9,.10,.01),vec3(1.7,.75,.15),n2(p*.6)),l*.95); }
    if(w==6) c*=vec3(.42,.50,.80); if(w==7) c*=vec3(.72,.80,.86);
  } else { float dp=-e; vec3 sh2=waterS; c=mix(sh2,vec3(.045,.27,.47),smoothstep(0.,24.,dp)); c=mix(c,vec3(.018,.125,.30),smoothstep(14.,110.,dp+fbm(p*.012)*50.)); float wv=fbm(p*vec2(.06,.13)); c*=.80+.40*wv; c+=vec3(.10,.16,.18)*smoothstep(.70,.80,n2(p*vec2(.12,.42)+wv*3.))*.5; c=mix(c,vec3(.9,.96,.95),smoothstep(3.2,1.2,abs(dp-2.8+n2(p*.3)*3.)-.6)*.55); c*=mix(.62,1.,sh); }
  for(int i=0;i<8;i++){ // pier and houses
    float a=P[i].w; vec2 dir=vec2(cos(a),sin(a)),nr=vec2(-dir.y,dir.x),q=p-P[i].xy; float al=dot(q,dir),ac=dot(q,nr); if(abs(ac)<2.2&&al>P[i].z*.80&&al<P[i].z+12.) c=vec3(.33,.19,.09)*(.8+.5*step(.3,fract(al/2.4)));
    for(int k=0;k<7;k++){ float fk=float(k)-3.; vec2 o=dir*(P[i].z*(.70-.14*mod(float(k),2.)))+nr*fk*6.6; vec2 u=q-o; vec2 s=u-vec2(2.2,1.8); if(max(abs(s.x)-3.4,abs(s.y)-2.7)<0.&&e>2.) c*=.55; if(max(abs(u.x)-3.3,abs(u.y)-2.6)<0.){ c=mix(vec3(.62,.20,.10),vec3(.30,.085,.05),step(0.,u.y)); if(h1(vec2(float(i),fk))>.6) c=c.xxx*vec3(1.1,1.05,.95)*.9; if(i==6&&abs(u.x)<1.6&&u.y>.6) c=vec3(1.5,.9,.3); } } }
  vec2 cq=p-vec2(680.,420.); float cr=length(cq); { vec2 a=abs(cq); float big=max(a.x*4.2+a.y,a.x+a.y*4.2)-0.; float star=min(a.x+a.y*4.6,a.y+a.x*4.6); vec2 rt=abs(mat2(.707,.707,-.707,.707)*cq); float st2=min(rt.x+rt.y*4.6,rt.y+rt.x*4.6); if(abs(cr-31.)<1.3) c=mix(c,vec3(.8,.62,.28),.85); if(st2<27.) c=mix(vec3(.55,.40,.18),vec3(.85,.68,.36),step(0.,cq.x*cq.y)); if(star<45.) c=mix(vec3(.50,.09,.05),vec3(.95,.78,.42),step(0.,cq.x*cq.y*(a.x>a.y?1.:-1.))); }
  float b=min(min(p.x,1000.-p.x),min(p.y,620.-p.y)); if(b<9.){ float k=step(.5,fract((p.x<9.||p.x>991.?p.y:p.x)/80.)); c=mix(vec3(.80,.66,.40),vec3(.11,.05,.03),k)*(.8+.35*n2(p*.5)); if(b>7.4) c=vec3(.06,.03,.02); }
  O=vec4(finish(c*1.12),1.);
}
