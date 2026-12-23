// Open sea for battles. The horizon sits two fifths of the way down.
float wv(vec2 p){ return fbm(p*vec2(.10,.26)+seed)*1.1+fb3(p*vec2(.42,1.05)+9.)*.42; }
void main(){
  vec2 uv=(gl_FragCoord.xy+J-vec2(.5,.6)*R)/R.x; vec3 rd=normalize(vec3(uv.x*.95,uv.y*.95,1.)); vec3 ro=vec3(0,13.,0),c;
  if(rd.y>-.0008) c=sky(rd); else { float t=-ro.y/rd.y; vec3 p=ro+rd*t; vec2 e=vec2(.25+t*.002,0.); float k=(.34+wave)*(60./(60.+t)); vec3 n=normalize(vec3((wv(p.xz-e.xy)-wv(p.xz+e.xy))*k,.5,(wv(p.xz-e.yx)-wv(p.xz+e.yx))*k*1.3));
    vec3 rf=reflect(rd,n); rf.y=abs(rf.y)+.01; rf=normalize(rf); float fr=clamp(.06+1.1*pow(1.-max(dot(-rd,n),0.),5.),0.,.9); float w=wv(p.xz); vec3 body=mix(waterD,waterS,smoothstep(.5,1.25,w)*.55)*(.65+.55*w); c=mix(body,sky(rf),fr); c+=sunC*pow(max(dot(rf,sunD),0.),120.)*1.4;
    float cr=smoothstep(.93,1.12,w+n2(p.xz*vec2(1.2,3.))*.16); c=mix(c,(skyM+sunC)*.62,cr*.55*smoothstep(160.,20.,t)); c=mix(c,mix(fogC,skyH,.5),1.-exp(-t*.0016)); }
  if(world==7){ vec2 q=gl_FragCoord.xy; float k=floor((q.x*3.-q.y)/43.); float on=step(h1(vec2(k,floor((q.y+h1(vec2(k,1.))*90.)/11.))),.17)*step(mod(q.x*3.-q.y,43.),2.9); c=mix(c,vec3(.55,.63,.68),on*.42); }
  O=vec4(finish(c),1.);
}
