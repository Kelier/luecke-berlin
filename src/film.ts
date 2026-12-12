/** 胶片合成，包含雨滴高光、车窗倒影、环境漫射和日光变化。 */
export const FILM = `
varying vec2 st;
uniform sampler2D frame,depthTex,nearTex;
uniform float focusZ;
float distanceAt(vec2 uv){
 float z=texture2D(depthTex,uv).x;
 return .4/(20.-z*19.98);
}
uniform float time,aspect,rain,lights,ride,day,fade,calm,blur,screen;
uniform vec2 focus;
float hash(vec2 p){
 vec3 a=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
 a+=dot(a,a.yzx+33.33);
 return fract((a.x+a.y)*a.z);
}
vec3 glass(vec2 p,float scale,float speed){
 vec2 q=p*scale;
 float id=floor(q.x);
 float s=hash(vec2(id,scale));
 q.y+=time*speed*(.26+s*.62)+s*31.;
 vec2 cell=floor(q);
 float r=hash(cell);
 vec2 d=fract(q)-.5;
 d.x+=.32*sin(r*51.)+.033*sin(p.y*32.+id);
 d.y*=.68;
 float a=(1.-smoothstep(.015,.082,length(d)))*smoothstep(.45,.85,r);
 float trail=(1.-smoothstep(.001,.033,abs(d.x)))*smoothstep(.0,.13,d.y)*(1.-smoothstep(.11,.34,d.y))*step(.67,r);
 return vec3(d*a,(.11+.15*sin(d.y*68.))*a+.041*trail);
}
void main(){
 vec2 p=(st-.5)*vec2(aspect,1.);
 vec2 uv=st;
 vec3 dr=vec3(0.);
 if(rain>.01&&calm>.5){
   dr=glass(p,14.,.72)+glass(p,29.,.35)*.62+glass(p,51.,.04)*.37;
   uv+=dr.xy*.19*rain;
 }
 vec3 color=texture2D(frame,uv).rgb;
 vec2 delta=vec2(1./aspect,1.)*.003;
 float z=distanceAt(uv);
 float coc=smoothstep(.064,.72,abs(z-focusZ))*screen;
 float radius=blur+coc*(z<focusZ?4.8:2.65)+screen*.97*smoothstep(.21,.79,abs(p.x-focus.x));
 vec3 sum=vec3(0.);
 vec3 shine=vec3(0.);
 float w=0.;
 // 黄金角分布的散景采样，阻止焦外颜色越过清晰轮廓。
 for(int i=0;i<16;i++){
   float a=float(i)*2.399963;
   vec2 offset=vec2(sin(a),cos(a))*delta*sqrt((float(i)+.5)*.0625);
   vec2 sampleUV=uv+offset*(radius+.46);
   vec3 c=texture2D(frame,sampleUV).rgb;
   float weight=mix(1.,smoothstep(-.18,.0,distanceAt(sampleUV)-z),screen);
   sum+=c*weight;
   w+=weight;
   shine+=max(texture2D(frame,uv+offset*13.).rgb-.62,0.);
 }
 sum/=max(.1,w);
 color=mix(color,sum,clamp(.17+radius*1.31,0.,1.));
 color+=shine*.064;
 color+=dr.z*rain*vec3(.62,.78,.94);
 float sweep=sin(time*.42)*1.5;
 float light=exp(-pow(abs(p.x-sweep+p.y*.53)*3.,2.))*.067;
 color+=lights*calm*vec3(.65,.81,1.)*light*(color+.18);
 if(ride>.0){
   float post=abs(fract(st.x*.69+time*.27)-.5);
   color*=1.-calm*.39*(1.-smoothstep(.01,.07,post))*ride;
   color+=vec3(.072,.056,.026)*exp(-abs(p.y-.17)*60.)*ride;
 }
 vec3 grade=vec3(1.);
 if(day==1.)grade=vec3(.91,1.,1.1);
 if(day==2.)grade=vec3(1.09,.98,.91);
 if(day==3.)grade=vec3(.86,.94,1.06);
 if(day==4.)grade=vec3(1.11,1.02,.95);
 color*=grade;
 if(screen>.0){
   float overhead=exp(-4.*pow(abs(p.x-.28*sin(time*.48*calm)),2.))*smoothstep(-.28,.68,p.y);
   color+=vec3(.13,.16,.2)*overhead;
   color=mix(color,vec3(.009,.021,.11),smoothstep(.26,.94,z-focusZ)*.075);
   color=mix(color,vec3(.007,.014,.115),smoothstep(.24,.6,focusZ-z)*.68);
 }
 if(screen>.0){
   vec4 soft=vec4(0.);
   for(int i=-2;i<=2;i++){
     for(int j=-2;j<=2;j++){
       vec2 at=vec2(float(i),float(j));
       soft+=texture2D(nearTex,uv+delta*at*2.7)*exp(-.48*dot(at,at));
     }
   }
   soft/=6.44;
   color=mix(color,soft.rgb*.28+vec3(.012,.026,.12),min(1.,soft.a));
 }
 float vignette=dot(st-.5,st-.5);
 color*=1.-.83*vignette;
 color*=1.-screen*.8*(1.-smoothstep(.0,.255,st.y));
 color+=.014*(hash(gl_FragCoord.xy+floor(time*15.)*calm)-.5);
 gl_FragColor=vec4(mix(vec3(.026,.043,.061),color,fade),1.);
}`
