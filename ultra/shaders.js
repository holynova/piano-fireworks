// Lake Hanabi shaders, adapted to the concert camera and score clock.
window.HanabiShaders = {
  vertex: `#version 300 es
precision highp float;
layout(location=0) in vec4 path;
layout(location=1) in vec4 info;
layout(location=2) in vec4 color;
layout(location=3) in vec4 shape;
layout(location=4) in float segment;
uniform vec4 burst; // x, y, radius, local age
uniform vec4 view;  // aspect, pixel height, rise time, focal length
uniform mat3 camera;
uniform vec3 bank; // vector to the pontoon in stage coordinates / projected depth
uniform vec2 wind;
uniform vec4 params; // visibility of tracer, onset, energy, size ratio
uniform vec2 plane; // waterline, projected size of one stage unit
uniform bool crossShape;
out vec3 radiance;
out vec2 edge;
out float kind;


vec2 project(vec3 q){
  vec3 d=camera*q;
  vec2 center=burst.xy-vec2(0.,.52);
  return (center+d.xy)*view.w/max(.1,view.w-d.z)-center;
}
vec3 flight(float t){
  vec3 p=path.xyz*burst.z*(1.-exp(-path.w*t));
  p.y+=plane.y*(.42*t-.56*t*t/(1.+.16*t));
  if(crossShape){
    float split=mod(floor(info.y),4.);
    p.xy+=vec2(cos(1.5707963*split),sin(1.5707963*split))*max(0.,t-.47)*burst.z*.56;
  }
  p.xz+=wind*t*(1.-exp(-t*.8));
  p.xy+=.0012*min(1.,t)*vec2(sin(info.y+t*4.),cos(info.y*8.+t*5.));
  return p;
}
vec2 ascent(float f){
  // Match Fireworks.flight at both endpoints and at every intermediate score time.
  float phase=1.7*(1.-f);
  float a=exp(phase)-1.;
  vec3 p=bank*vec3(a/4.4739474,(a-phase)/2.7739474,a/4.4739474);
  float elapsed=f*view.z;
  p.xz+=wind*.28*(elapsed+(exp(-.54*elapsed)-1.)/.54);
  return project(p);
}
void main(){
  float t=burst.w;
  kind=info.z;
  float life=info.x, id=info.y, e=info.w;
  float elapsed=t-e;
  float launch=t+view.z;
  bool rising=kind==4. || kind==5. || kind==6.;
  bool noteFlash=kind==7. && shape.w>0.;
  if(rising) elapsed=launch-e*view.z;
  gl_Position=vec4(2.,2.,0.,1.);
  gl_PointSize=1.;
  radiance=vec3(0.);
  edge=vec2(0.);
  if((rising || kind==8.) && params.x<.5)return;
  if((kind==0. || kind==9.) && (t<0. || t>life))return;
  if(kind==5. && (launch<0. || t>=0.))return;
  if(kind==7. && (t<0. || params.y<=0. || (!noteFlash && t>.48)))return;
  if(kind==8. && (launch<0. || launch>.32))return;
  if(shape.z>0. && (elapsed<0. || elapsed>shape.z))return;
  vec2 pos;
  float size=shape.x;
  float pix=view.y/920.;
  float glow=color.a;
  float energy=params.z;
  vec3 tint=color.rgb;
  if(kind==0.){
    // A curved strip with a sub-pixel core and a fast shutter at ignition.
    float s=segment;
    float dt=min(min(shape.y,t*.82),.045+t*.33);
    float a=t-dt*s;
    vec2 p=project(flight(a));
    vec2 tangent=project(flight(a+.015))-p;
    vec2 normal=normalize(vec2(-tangent.y,tangent.x)+1.e-9);
    float side=float(gl_VertexID%2)*2.-1.;
    float w=max(1.05,pix*size*(1.1-.36*s));
    pos=p+normal*side*w/view.y;
    edge=vec2(side,s);
    float strobe=.5+.5*cos(t*33.+id);
    glow*=1.-smoothstep(life*.54,life,t);
    glow*=mix(1.,.12+1.32*strobe,shape.w*smoothstep(.42,1.5,t));
    glow*=1.04+.63*exp(-t*3.);
    tint=mix(tint,vec3(1.,.79,.42),.5*exp(-a*7.));
    glow*=1.-.58*smoothstep(1.1,2.5,t);
  }else if(kind==9.){
    pos=project(flight(t));
    float flicker=.5+.5*sin(id+t*(18.+7.*cos(id)));
    glow*=smoothstep(.12,.49,t)*(1.-smoothstep(life*.64,life,t));
    glow*=mix(.55+flicker,.035+2.6*flicker*flicker,shape.w);
    tint+=.075;
  }else if(noteFlash){
    pos=vec2(0.);
    glow*=params.y;
    size*=.75*max(.62,params.w);
    energy=max(.77,energy);
  }else if(kind==7. || kind==8.){
    float age=kind==7.?t:launch;
    pos=kind==7.?vec2(0.):ascent(0.);
    glow*=exp(-age*14.);
    if(kind==7.)glow*=params.y;
    size*=params.w;
    size*=.75+age*2.;
  }else if(kind==5.){
    float f=launch/view.z;
    pos=ascent(f);
    glow*=.78+.21*sin(45.*t);
  }else{
    float d=elapsed;
    float a=d/shape.z;
    float rnd=id+shape.y*104.;
    vec2 dir=vec2(sin(rnd*118.),cos(rnd*71.));
    vec3 p=flight(e);
    pos=rising?ascent(e):project(p);
    if(kind==3. || kind==6.){
      size=(size+.038*d)*params.w;
      pos+=(camera*vec3(wind.x,.004,wind.y)).xy*d+dir*.003*d;
      glow*=pow(shape.x/size,1.23)*(1.-a);
      size*=920.;
    }else{
      vec2 v=path.xy*burst.z*path.w*exp(-path.w*e);
      if(rising) v=vec2(0.,.074);
      pos+=(camera*vec3(v,0.)).xy*(1.-exp(-d*8.))*.078;
      pos+=dir*(kind==2.?.081:.011)*d/(1.+d*.9);
      pos+=(camera*vec3(wind.x*.76,-.012*min(e,2.)-.019*d,wind.y*.76)).xy*d;
      float twinkle=.5+.5*sin(23.*t+id+shape.y*34.);
      glow*=(1.-a)*(.19+twinkle*twinkle*2.1);
      tint.g*=1.-.52*a;
      tint.b*=1.-.87*a;
    }
  }
  pos+=burst.xy;
  glow*=energy*smoothstep(plane.x-.008,plane.x+.008,pos.y);
  radiance=tint*glow;
  gl_PointSize=max(1.45,size*pix*1.73);
  gl_Position=vec4(pos.x*2./view.x,pos.y*2.-1.,0.,1.);
}
`,
  fragment: `#version 300 es
precision highp float;
in vec3 radiance;
in vec2 edge;
in float kind;
out vec4 result;
void main(){
  float light;
  if(kind<.5){
    light=exp(-5.2*edge.x*edge.x)*(exp(-4.*edge.y)+.58*exp(-32.*edge.y));
  }else{
    vec2 v=gl_PointCoord*2.-1.;
    float r=dot(v,v);
    light=exp(-4.8*r);
    if(kind>6.5 && kind<8.5)light=exp(-36.*r)+.1*light;
    if(kind==5.)light+=.24*exp(-7.*v.x*v.x-.8*v.y*v.y);
  }
  result=vec4(radiance*light,1.);
}
`,
  screen: `#version 300 es
out vec2 uv;
void main(){
  uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(uv*2.-1.,0.,1.);
}
`,
  blur: `#version 300 es
precision highp float;
uniform sampler2D frame;
uniform vec2 delta;
in vec2 uv;
out vec4 result;
void main(){
  // Progressive tent filter keeps the widest halos round on narrow displays.
  vec2 d=delta*2.;
  vec2 k=vec2(d.x,-d.y);
  result=texture(frame,uv)*.25+
    (texture(frame,uv+d.xy)+texture(frame,uv-d.xy)+
     texture(frame,uv+k)+texture(frame,uv-k))*.0625+
    (texture(frame,uv+vec2(d.x,0.))+texture(frame,uv-vec2(d.x,0.))+
     texture(frame,uv+vec2(0.,d.y))+texture(frame,uv-vec2(0.,d.y)))*.125;
}
`,
  lake: `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D plate,noiseMap,fire,smoke,nearGlow,midGlow,farGlow,haze;
uniform float time,aspect;
uniform vec4 lights[12],tints[12];
uniform int count;
out vec4 result;
uniform float lake,brightness,pan;
uniform bool photo;
float noise(vec2 p){
  return texture(noiseMap,(p+.5)/256.).r;
}
float clouds(vec2 p){
  float n=noise(p)*.47;
  mat2 rot=mat2(1.73,1.17,-1.17,1.73);
  p=rot*p;
  n+=noise(p)*.26;
  p=rot*p;
  n+=noise(p)*.15;
  p=rot*p;
  return n+.08*noise(p)+.04*noise(rot*p);
}
vec3 glow(vec2 p){
  return .56*texture(nearGlow,p).rgb+.78*texture(midGlow,p).rgb+
    1.35*texture(farGlow,p).rgb+1.42*texture(haze,p).rgb;
}
void main(){
  vec2 p=vec2((uv.x-.5)*aspect,uv.y-lake);
  float t=time;
  float sceneWidth=max(1.48,aspect*1.06);
  vec2 st=vec2(.5+pan+p.x/sceneWidth,.615-p.y*2.4/sceneWidth);
  float water=lake-uv.y;
  float depth=clamp(water/max(lake,.001),0.,1.);
  // Two crossing bands of capillary waves, seen at a grazing angle.
  vec2 w=vec2(p.x*50./(.5+depth),log(.13+depth)*87.);
  float chop=noise(w+vec2(t*.95,t*2.1))-.5;
  float rip=noise(w*vec2(2.16,1.89)-vec2(.44,2.8)*t+chop)-.5;
  float swell=noise(w*vec2(.19,.22)+vec2(-.36,.58)*t)-.5;
  float slope=chop*.55+rip*.45+swell*.34;
  if(water>0.)st+=vec2(.004*slope,.009*(chop+rip))*smoothstep(0.,.08,depth);
  if(water>0.)st.y=.615+(st.y-.615)*min(1.,sceneWidth*.156/max(.001,lake));
  vec3 base=texture(plate,st).rgb;
  float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  base=mix(vec3(.008,.014,.041),base,.79*smoothstep(-.12,.36,st.y));
  vec3 color=vec3(0.);
  vec2 q=p-vec2(.014,.003)*t;
  float fog=clouds(q*8.7+noise(q*5.4+t*.03)*1.9);
  float air=smoothstep(-.02,.27,p.y);
  if(water<0.){
    vec3 core=texture(fire,uv).rgb;
    color=core+glow(uv);
    vec3 soot=texture(smoke,uv+vec2(fog-.5,noise(q*14.)-.5)*.031).rgb;
    float plume=dot(soot,vec3(.8));
    vec2 eddies=vec2(fog,clouds(q*10.+8.))*2.6;
    float f=clouds(q*29.+eddies+.112*t)*.78+clouds(q*90.+eddies*3.)*.22;
    float density=(.1+1.26*f*f)*min(1.8,plume*3.7);
    vec3 illum=vec3(0.);
    for(int i=0;i<12;i++){
      if(i>=count)break;
      vec4 l=lights[i];
      vec2 d=p-l.xy;
      float r2=dot(d,d);
      illum+=tints[i].rgb*l.w/(1.+r2*l.z);
    }
    color+=illum*(.023+.055*fog*fog+.59*density)+vec3(.018,.022,.029)*density;
    base+=air*vec3(.022,.027,.048)*fog*fog;
    // Sparse faint stars in the clear upper sky.
    vec2 stars=p*69.;
    vec2 cell=floor(stars);
    vec2 delta=fract(stars)-vec2(noise(cell),noise(cell+26.));
    base+=air*smoothstep(.18,.62,p.y)*step(.905,noise(cell-9.))*
       exp(-225.*dot(delta,delta))*.25*noise(cell+3.);
  }else{
    float dist=clamp(.03+depth*.62+slope*(.39+depth*.68),0.,.77);
    vec2 refl=vec2(uv.x+(chop-rip+swell)*(.034+.12*depth)/aspect,min(.999,lake+dist));
    float sparkle=pow(max(0.,.58+slope),5.);
    color=(glow(refl)*.55+texture(nearGlow,refl).rgb*.9+
          texture(fire,refl).rgb*.43)*(.19+sparkle*5.1);
    for(int i=0;i<12;i++){
      if(i>=count)break;
      vec4 l=lights[i];
      float dx=(refl.x-.5)*aspect-l.x;
      float glint=exp(-dx*dx*l.z*3.);
      color+=tints[i].rgb*l.w*glint*(.009+.42*sparkle)*(.38+.62*depth);
    }
    color*=smoothstep(0.,.018,depth);
  }
  color=pow(1.-exp(-color*1.28),vec3(.73));
  color*=brightness;
  if(!photo){result=vec4(color,1.);return;}
  vec3 image=base+(1.-base)*color;
  float vignette=dot(uv-.5,uv-.5);
  image*=1.-.42*vignette;
  result=vec4(image+(grain-.5)*.012,1.);
}
`,
};
