// Shader sources: laboratory light, velvet skin, fungal colonies, wet agar, glass, brushed steel. Text only, no WebGL calls.
;(function() {
    'use strict'
    var HEAD = '#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler2DArray;\nprecision highp sampler2DShadow;\n'

    var NOISE = `
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float hash3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*noise(p);p=p*2.03+17.3;a*=.5;}return s;}
`
    // One big softbox above on the left, a window behind, pale walls and a steel table below.
    var LIGHT = NOISE + `
uniform sampler2DShadow uShade;uniform mat4 uSun;uniform vec3 uEye,uMood;uniform float uTexel,uTime;
const vec3 L=vec3(-.52,.80,-.30);const vec3 KEY=vec3(2.35,2.25,2.08);
vec3 lin(vec3 c){return c*(c*(c*.305306011+.682171111)+.012522878);}
vec3 film(vec3 c){c*=.74*uMood;c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);return pow(clamp(c,0.,1.),vec3(1./2.2));}
vec3 sky(vec3 n){return mix(vec3(.22,.215,.22),vec3(.74,.79,.88),n.y*.5+.5)+vec3(.24,.215,.18)*max(0.,n.z);}
vec3 env(vec3 d,float r){
 vec3 c=mix(vec3(.07,.073,.08),vec3(.34,.38,.43),smoothstep(-.25,.75,d.y));
 float b=.03+r*.55;vec2 q=d.xz/max(.12,d.y);
 float a=smoothstep(b,-b,abs(q.x+.62)-.42)*smoothstep(b,-b,abs(q.y+.5)-.62);
 float w=smoothstep(b,-b,abs(q.x-1.25)-.2)*smoothstep(b,-b,abs(q.y+.7)-.9);
 float front=smoothstep(.1+b,-b,abs(d.y-.42)-.16)*smoothstep(.2,.75,d.z);
 return c+smoothstep(0.,.2,d.y)*(a*vec3(4.2,4.1,3.9)+w*vec3(1.7,1.95,2.3))/(1.+r*1.6)+front*vec3(.55,.54,.5);}
float sunlit(vec3 p,vec3 n){
 vec3 q=(uSun*vec4(p+n*.05,1.)).xyz*.5+.5;if(q.x<0.||q.y<0.||q.x>1.||q.y>1.)return 1.;
 float a=hash(gl_FragCoord.xy)*6.283,s=0.;mat2 m=mat2(cos(a),sin(a),-sin(a),cos(a));
 const vec2 T[6]=vec2[6](vec2(-.9,-.2),vec2(.3,-.95),vec2(.95,.25),vec2(-.35,.9),vec2(.2,.1),vec2(-.3,-.45));
 for(int i=0;i<6;i++)s+=texture(uShade,vec3(q.xy+m*T[i]*uTexel*2.6,q.z-.0012));return s/6.;}
float ggx(vec3 n,vec3 v,float r){vec3 h=normalize(L+v);float a=r*r,d=max(dot(n,h),0.);d=d*d*(a*a-1.)+1.;return a*a/(3.14159*d*d)*max(dot(n,L),0.)*.25;}
float voronoi(vec2 p,out vec2 to,float keep){vec2 i=floor(p),f=fract(p);float b=9.;to=vec2(0.);
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),k=i+g;if(hash(k+7.7)>keep)continue;float s=.18+.3*hash(k+3.1);vec2 o=g+.5+(vec2(hash(k),hash(k+31.))-.5)*.7-f;float d=length(o)/s;if(d<b){b=d;to=-o/s;}}return b;}
`

    // ---------- skin, caps, liquids ----------
    var BODY_V = HEAD + `
in vec3 aP,aN,aC,aM;uniform mat4 uView;uniform mat3 uTurn;uniform vec3 uPos,uForm;uniform float uLayers,uFur,uFirst;
out vec3 vW,vN,vC,vO,vM;out float vS;
void main(){vS=(uFirst+float(gl_InstanceID))/uLayers;vec3 p=aP+aN*vS*uFur*aM.x;p.y-=vS*vS*uFur*aM.x*.35;
 vW=uTurn*(p*uForm)+uPos;vN=uTurn*(aN/uForm);vC=aC;vM=aM;vO=aP;gl_Position=uView*vec4(vW,1.);}`
    var BODY_F = HEAD + LIGHT + `
in vec3 vW,vN,vC,vO,vM;in float vS;uniform vec3 uMul;uniform float uAlpha,uFlash,uDim,uFine,uGrain;out vec4 o;
void main(){
 vec3 n=normalize(vN),v=normalize(uEye-vW);float tip=1.;
 if(vS>0.){if(vM.x<.1)discard;float h=hash3(floor(vO*uGrain));if(h<vS*1.05)discard;tip=.86+vS*.34;}
 if(uFine>.5&&vM.y<.6){vec3 q=vO*17.;vec2 e=vec2(.35,0.);float a=noise(q.xy+q.z*1.7);n=normalize(n+vec3(a-noise(q.xy+e.xy+q.z*1.7),a-noise(q.xy+e.yx+q.z*1.7),0.)*.55);}
 vec3 c=lin(vC*uMul)*tip;float nl=dot(n,L),nv=max(dot(n,v),0.),sh=sunlit(vW,n);
 float wrap=smoothstep(-.45,1.,nl),lit=wrap*mix(.18,1.,sh)*(nl<0.?.8:1.);
 vec3 out3=c*(sky(n)*uDim*.72+KEY*lit*.62);
 float thru=pow(clamp(dot(v,-normalize(L+n*.45)),0.,1.),2.)+(1.-abs(nl))*.22;out3+=c*sqrt(c)*KEY*thru*.42*(1.-vM.y*.7);
 float rim=pow(1.-nv,2.6);out3+=mix(c,vec3(1.),.22)*rim*vM.x*(sky(n)*.55+KEY*wrap*sh*.3);
 float f=.035+.965*pow(1.-nv,5.);out3+=vM.y*(env(reflect(-v,n),mix(.5,.04,vM.y))*f+KEY*ggx(n,v,mix(.5,.13,vM.y))*sh*.35);
 out3+=c*vM.z*2.6;out3=mix(out3,vec3(1.5,1.45,1.35),uFlash);
 o=vec4(film(out3),uAlpha);}`

    // ---------- fungal colonies ----------
    var BAKE_V = HEAD + 'in vec2 aP;out vec2 vQ;void main(){vQ=aP;gl_Position=vec4(aP,0.,1.);}'
    // Four habits: a velvety one with radial folds, a ringed one with lobes, a heap of wet domes, a fan of white threads.
    var BAKE_F = HEAD + NOISE + `
in vec2 vQ;uniform int uKind;layout(location=0) out vec4 o0;layout(location=1) out vec4 o1;
float edge(float a){float k=float(uKind);return .87+.022*sin(a*5.+k)+.018*sin(a*9.-k*2.)+(k==1.?.035:.014)*sin(a*17.+k*3.)+.06*(noise(vec2(cos(a),sin(a))*3.+k*9.)-.5);}
float domes(vec2 p,float s,float keep){vec2 i=floor(p*s),f=fract(p*s);float h=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),k=i+g;vec2 at=(k+.5+(vec2(hash(k),hash(k+31.))-.5)*.6);if(length(at/s)>.70||hash(k+5.)>keep)continue;float r=.34+.34*hash(k+9.),d=length(at-p*s)/r;if(d<1.)h=max(h,sqrt(1.-d*d)*r);}return h/s;}
float high(vec2 q){float r0=length(q),a=atan(q.y,q.x),r=r0/edge(a);float dome=pow(max(0.,1.-r*r),.55);float n=fbm(q*7.)-.5;
 if(uKind==0){float w=a+.35*(fbm(q*3.)-.5)+r*.25,few=1.-abs(sin(w*6.5)),many=1.-abs(sin(w*15.+1.));float fold=mix(few,many*.7,smoothstep(.30,.75,r))*smoothstep(.12,.42,r)*smoothstep(1.02,.62,r);
  return dome*.62+fold*.17*dome+n*.12*dome-smoothstep(.2,.0,r)*.10+smoothstep(.09,.0,r)*.12;}
 if(uKind==1){float w=a+.5*(fbm(q*2.5+4.)-.5);float ring=sin(r*24.+fbm(q*4.)*7.)*.5+.5,lob=pow(1.-abs(sin(w*4.+sin(r*5.))),1.4)*smoothstep(.1,.5,r);
  float brain=1.-abs(sin(fbm(q*3.4+2.)*15.));return dome*(.5+ring*.07+lob*.16+brain*.20*smoothstep(.75,.1,r)+n*.1);}
 if(uKind==2)return max(domes(q,3.2,.95)*1.45,max(domes(q+.37,6.,.8)*1.5,domes(q-.21,12.,.65)*1.4))+dome*.05;
 float ray=noise(vec2(a*14.,r*3.))*.6+noise(vec2(a*34.,r*6.))*.4;return dome*(.24+ray*.3*smoothstep(.1,.5,r)+n*.2);}
void main(){vec2 q=vQ,e=vec2(1./256.,0.);float h=high(q),a=atan(q.y,q.x),r=length(q)/edge(a);
 vec2 g=vec2(high(q+e.xy)-high(q-e.xy),high(q+e.yx)-high(q-e.yx))/(2.*e.x);vec3 n=normalize(vec3(-g.x,1.7,-g.y));
 float f=fbm(q*9.+3.),mask=smoothstep(1.,.93,r+(f-.5)*.12),pig,fuzz;
 if(uKind==0){float w=a+.35*(fbm(q*3.)-.5)+r*.25,fold=1.-abs(sin(w*6.5));pig=smoothstep(.90,.66,r+(f-.5)*.13-fold*.05)*(.78+.22*smoothstep(.25,.7,f)+.16*sin(r*19.));pig+=smoothstep(.40,.0,r+(f-.5)*.25)*.8;fuzz=.45+.55*smoothstep(.62,.95,r);}
 else if(uKind==1){pig=smoothstep(.95,.78,r+(f-.5)*.2)*(.84+.20*sin(r*24.+fbm(q*4.)*7.));pig+=smoothstep(.55,.1,r+(f-.5)*.3)*.75;fuzz=.35+.4*smoothstep(.7,.95,r);}
 else if(uKind==2){float d=high(q);mask=smoothstep(.012,.035,d);pig=.62+.5*hash(floor(q*3.2))-.35*smoothstep(.1,.3,d);fuzz=0.;}
 else{pig=.12+.25*f*smoothstep(.8,.2,r);fuzz=.8;mask*=smoothstep(1.,.6,r+(noise(vec2(a*30.,r*4.))-.5)*.5);}
 float ao=clamp(1.-(high(q+e.xy*6.)+high(q-e.xy*6.)+high(q+e.yx*6.)+high(q-e.yx*6.)-4.*h)*2.2,.25,1.15);
 o0=vec4(n.xz*.5+.5,clamp(h,0.,1.),mask);o1=vec4(clamp(pig*.5,0.,1.),fuzz,ao*.8,1.);}`
    var COLONY_V = HEAD + `
in vec3 aP;uniform mat4 uView;uniform sampler2DArray uRelief,uCoat;uniform vec3 uPos;uniform vec4 uGrow;uniform float uKind,uLayers;
out vec2 vQ;out vec3 vW;out float vS;
void main(){vS=float(gl_InstanceID)/uLayers;vQ=aP.xz;vec3 k=vec3(vQ*.5+.5,uKind);float h=textureLod(uRelief,k,1.).z,z=textureLod(uCoat,k,2.).y;
 float c=cos(uGrow.w),s=sin(uGrow.w);vec2 q=vec2(vQ.x*c-vQ.y*s,vQ.x*s+vQ.y*c)*uGrow.x;
 vW=uPos+vec3(q.x,h*uGrow.y+vS*z*uGrow.z,q.y);gl_Position=uView*vec4(vW,1.);}`
    var COLONY_F = HEAD + LIGHT + `
in vec2 vQ;in vec3 vW;in float vS;uniform sampler2DArray uRelief,uCoat;uniform sampler2D uHair;uniform float uKind,uAlpha,uFlash;uniform vec4 uGrow;uniform vec3 uHeart,uBody,uPale;out vec4 o;
void main(){vec3 k=vec3(vQ*.5+.5,uKind);vec4 t=texture(uRelief,k),m=texture(uCoat,k);float hair=texture(uHair,vQ*3.1).x,a=t.a;
 if(vS>0.)a*=smoothstep(vS,vS+.35,hair*1.35)*step(.05,m.y);if(a<.03)discard;
 vec3 n;n.xz=t.xy*2.-1.;n.y=sqrt(max(.05,1.-dot(n.xz,n.xz)));float c0=cos(uGrow.w),s0=sin(uGrow.w);n.xz=vec2(n.x*c0-n.z*s0,n.x*s0+n.z*c0);
 vec3 v=normalize(uEye-vW);float p=m.x*2.;vec3 c=mix(uPale,uBody,smoothstep(0.,1.,p));c=mix(c,uHeart,smoothstep(1.,1.8,p));c=lin(c);
 float dust=noise(vQ*23.)*.6+noise(vQ*9.+4.)*.4;c=mix(c,vec3(dot(c,vec3(.33)))*1.5+.10,smoothstep(.45,.85,dust)*.34*step(.05,m.y)*min(p,1.));
 c*=mix(.66,1.14,hair)*(.78+vS*.5);float wet=uKind>1.5&&uKind<2.5?1.:.06,sh=sunlit(vW,n),nl=dot(n,L),nv=max(dot(n,v),0.);
 vec3 r=c*(sky(n)*m.z*.80+KEY*smoothstep(-.3,1.,nl)*mix(.2,1.,sh)*.62)+c*sqrt(c)*KEY*.14;
 r+=mix(c,vec3(1.),.4)*pow(1.-nv,2.5)*m.y*.5;float f=.035+.965*pow(1.-nv,5.);
 r+=wet*(env(reflect(-v,n),.05)*(f*1.5+.03)+KEY*ggx(n,v,.10)*sh*.7);
 o=vec4(film(mix(r,vec3(1.5),uFlash)),a*uAlpha);}`

    // ---------- agar ----------
    // uDish 0: the shared field with hexes; 1: a private dish with sixteen wells.
    var AGAR_V = HEAD + 'in vec3 aP;uniform mat4 uView;uniform vec3 uPos;uniform float uSize;out vec3 vW;out vec2 vL;void main(){vL=aP.xz*uSize;vW=uPos+vec3(vL.x,0.,vL.y);gl_Position=uView*vec4(vW,1.);}'
    var AGAR_F = HEAD + LIGHT + `
in vec3 vW;in vec2 vL;uniform sampler2D uInk,uOwn;uniform float uSize,uDish,uFlip,uHex,uStep,uAlarm;uniform vec3 uJelly,uGlow;out vec4 o;
const float S3=1.7320508;
// Distance to the nearest hex border; k is the hex centre.
float comb(vec2 p,out vec2 k,out float on){float q=(p.x*S3/3.-p.y/3.)/uHex,r=p.y*2./3./uHex,s=-q-r;float a=floor(q+.5),b=floor(r+.5),c=floor(s+.5);float x=abs(a-q),y=abs(b-r),z=abs(c-s);
 if(x>y&&x>z)a=-b-c;else if(y>z)b=-a-c;k=vec2(uHex*S3*(a+b*.5),uHex*1.5*b);on=max(max(abs(a),abs(b)),abs(a+b))<3.5||(abs(b)==4.&&abs(a+b*.5)<.1)?1.:0.;
 vec2 d=abs(p-k);return uHex*S3*.5-max(d.x,d.x*.5+d.y*S3*.5);}
float well(vec2 p){vec2 g=p/uStep+2.,i=floor(g);if(i.x<0.||i.x>3.||i.y<0.||i.y>3.)return -1.;vec2 d=abs(fract(g)-.5)*uStep-(uStep*.45-.22);return .22-(length(max(d,0.))+min(max(d.x,d.y),0.));}
void main(){
 vec3 v=normalize(uEye-vW);float rim=length(vL)/uSize;vec2 p=vL*uFlip;
 vec2 deep=-v.xz/max(v.y,.3)*uFlip;vec2 w=vec2(fbm(p*1.15+uTime*.03),fbm(p*1.15+9.-uTime*.025))-.5,w2=vec2(noise(p*4.5+3.),noise(p*4.5+20.))-.5;
 vec2 q=(p+deep*.10+w*.55+w2*.12)/uSize*.5+.5,q2=(p+deep*.38+w*1.1-w2*.2)/uSize*.5+.5;
 vec4 ink=texture(uInk,q),low=texture(uInk,q2);float thick=smoothstep(.02,.95,ink.a),under=smoothstep(.05,1.,low.a);
 vec3 base=lin(uJelly);float line=9.,on=0.;vec2 k;vec3 n=vec3(0.,1.,0.);
 float cloud=fbm(p*.8+w*2.);base=mix(base*base*.92,base*1.06,smoothstep(.22,.72,cloud));
 if(uDish<.5){line=comb(p,k,on);
  vec2 qo=(p+w*.95+w2*.22)/uSize*.5+.5;float own=texture(uOwn,qo).x*2.-1.;float mine=smoothstep(.08,.5,own),his=smoothstep(-.08,-.5,own);
  vec3 milk=vec3(.93,.92,.88)*mix(.86,1.06,cloud),night=mix(vec3(.010,.012,.022),vec3(.045,.05,.085),smoothstep(.3,.75,cloud));
  float rot=smoothstep(.2,.75,texture(uOwn,qo).y+(cloud-.5)*.35);
  base=mix(base,milk,mine*.93);base=mix(base,night,his*.96);
  base=mix(base,mix(vec3(.035,.045,.018),vec3(.13,.16,.07),smoothstep(.3,.7,cloud)),rot*.94);
  float froth=smoothstep(.0,.35,own)*smoothstep(.75,.2,own);base+=froth*.10*fbm(p*6.);
 }else{line=well(p);on=1.;if(line>0.)base=mix(base,vec3(.93,.94,.94),.26);base=mix(base,vec3(.8,.12,.06),uAlarm*.45);}
 // Paint swallows light like real pigment: thin is bright, thick is deep.
 vec3 a1=lin(ink.rgb),a2=lin(low.rgb);base=mix(base,a2*mix(vec3(1.),a2,.35)*.85,under*.62);base=mix(base,a1*mix(vec3(1.),a1,thick*.45),thick*.82);
 float groove=on*(smoothstep(.13,.02,abs(line-.02)));float side=smoothstep(.0,.16,line)*smoothstep(.32,.12,line)*on;
 vec2 dn=vec2(dFdx(line),dFdy(line));vec2 gx=vec2(dFdx(vL.x),dFdy(vL.y));vec2 dir=normalize(vec2(dn.x/(gx.x+1e-6),dn.y/(gx.y+1e-6))+1e-5);
 if(line<1.)n.xz+=dir*(-smoothstep(.0,.08,line)*smoothstep(.24,.08,line)*.55+(uDish<.5?smoothstep(.05,.0,abs(line+.0))*.2:0.))*on;
 vec2 rp=vL*3.2;float r0=noise(rp+w*3.);n.xz+=vec2(r0-noise(rp+vec2(.25,0.)+w*3.),r0-noise(rp+vec2(0.,.25)+w*3.))*.22;
 float wall=smoothstep(.93,1.,rim);n.xz-=normalize(vL+1e-4)*wall*.7;
 vec2 to;float bub=voronoi(vL*2.2,to,smoothstep(.70,1.,rim)*.75);if(bub<1.){n.xz+=to*.75;base=mix(base,base*1.25+.03,.5);}
 n=normalize(n);float sh=sunlit(vW,vec3(0.,1.,0.)),nl=max(0.,dot(n,L)),nv=max(dot(n,v),0.);
 // Light spreads inside the jelly, so shadows are soft and coloured.
 vec3 body=base*(sky(n)*.72+KEY*(nl*.62)*mix(.30,1.,sh)+KEY*.10)+base*uGlow*(1.2-rim*.5);
 body*=1.-groove*.42;body+=side*.05*base;body*=1.-smoothstep(.955,.985,rim)*.45;body+=smoothstep(.02,.0,abs(rim-.945))*base*.55;
 if(bub<1.)body+=smoothstep(.25,.0,length(to-vec2(-.35,-.35)))*1.6+smoothstep(.75,1.,bub)*.10;
 float f=.05+.95*pow(1.-nv,5.);body*=mix(1.06,.80,smoothstep(.35,.98,rim));body+=env(reflect(-v,n),.05)*f*1.35*mix(.55,1.,sh)+KEY*ggx(n,v,.14)*sh*.42;
 o=vec4(film(body),1.);}`

    // ---------- glass ----------
    var GLASS_V = HEAD + 'in vec3 aP,aN;uniform mat4 uView;uniform mat3 uTurn;uniform vec3 uPos,uForm;out vec3 vW,vN,vO;void main(){vO=aP;vW=uTurn*(aP*uForm)+uPos;vN=uTurn*(aN/uForm);gl_Position=uView*vec4(vW,1.);}'
    var GLASS_F = HEAD + LIGHT + `
in vec3 vW,vN,vO;uniform vec3 uMul;uniform float uAlpha,uWet,uFrost,uLip;out vec4 o;
void main(){vec3 n=normalize(vN),v=normalize(uEye-vW);if(dot(n,v)<0.)n=-n;float drop=0.;
 if(uWet>0.){vec2 to,q=vec2(atan(vO.z,vO.x)*length(vO.xz),vO.y)*3.4;float b=abs(vN.y)>.7?9.:voronoi(q,to,uWet*.42*smoothstep(.40,.70,noise(q*.22)));if(b<1.){vec3 t=normalize(vec3(-n.z,0.,n.x));n=normalize(n+t*to.x*.8+vec3(0.,1.,0.)*to.y*.8);drop=smoothstep(1.,.5,b);}}
 float nv=abs(dot(n,v)),f=.045+.955*pow(1.-nv,3.6);vec3 r=reflect(-v,n);vec3 c=env(r,.03)*f*1.15+KEY*ggx(n,v,.10)*.8;
 float skin=pow(1.-nv,1.6);vec3 tint=lin(uMul);float a=clamp(f*.95+skin*.26+.03+drop*.10,0.,1.);
 float ice=uFrost*smoothstep(.35,.8,fbm(vO.xz*2.5+vO.y*5.)+skin*.4);c+=ice*vec3(.75,.85,.95)*.6;a=max(a,ice*.75);
 c+=tint*(skin*.34+.012);
 if(uLip>0.){float e=smoothstep(uLip-.13,uLip-.02,vO.y)+smoothstep(-.20,-.29,vO.y)*.7;c+=e*(.10+.55*sunlit(vW,n))*vec3(.92,1.,1.03);a=max(a,e*.42);}a=max(a,.02);o=vec4(film(c/a)*a,a)*uAlpha;}`

    // ---------- the table ----------
    var STEEL_V = HEAD + 'in vec3 aP;uniform mat4 uView;uniform vec3 uPos;uniform float uSize;out vec3 vW;void main(){vW=uPos+vec3(aP.x*uSize,0.,aP.z*uSize);gl_Position=uView*vec4(vW,1.);}'
    var STEEL_F = HEAD + LIGHT + `
in vec3 vW;uniform vec4 uFeet[3];uniform vec3 uHue[3];out vec4 o;
void main(){vec3 v=normalize(uEye-vW);float far=length(fwidth(vW.xz));float st=mix(noise(vec2(vW.x*.6,vW.z*52.)),.5,smoothstep(.015,.10,far))*.55+mix(noise(vec2(vW.x*.22+4.,vW.z*15.)),.5,smoothstep(.05,.3,far))*.45;
 vec3 n=normalize(vec3((noise(vW.xz*vec2(.4,3.))-.5)*.05,1.,(st-.5)*.20));vec3 c=vec3(.37,.39,.415)*(.90+st*.2);
 float sh=sunlit(vW,n),ao=1.;vec3 caustic=vec3(0.);
 for(int i=0;i<3;i++){vec4 k=uFeet[i];if(k.z<=0.)continue;vec2 d=vW.xz-k.xy;float r=length(d);ao*=1.-.72*smoothstep(k.z*1.16,k.z*.97,r)*step(k.z*.5,r);
  vec2 sd=d-normalize(-L.xz)*k.z*.075;float far2=length(sd),dir=smoothstep(.15,1.,dot(normalize(d),normalize(-L.xz)));
  float shade=smoothstep(k.z*1.05,k.z*.98,far2);ao*=1.-.35*shade;caustic+=uHue[i]*dir*smoothstep(k.z*.05,0.,abs(far2-k.z*1.045))*(.65+.5*noise(d*5.));}
 vec3 r=reflect(-v,n);vec3 l=c*(sky(n)*.42+KEY*.22*sh)*ao+c*env(r,.42)*.75*ao+caustic*.42;l*=mix(1.06,.62,smoothstep(8.,34.,length(vW.xz-vec2(-6.,-4.))));
 o=vec4(film(l),1.);}`

    // ---------- flat marks: contact shade, rings, beams ----------
    var MARK_V = GLASS_V
    var MARK_F = HEAD + 'in vec3 vW,vN,vO;uniform vec3 uMul;uniform float uAlpha,uSoft;out vec4 o;void main(){float k=uSoft>.5?smoothstep(1.,.1,length(vO.xz)):1.;o=vec4(uMul,uAlpha*k*k);}'

    // ---------- porcelain number plates ----------
    var PLATE_V = HEAD + 'in vec3 aP;in vec4 aQ;in vec4 aK;uniform mat4 uView;out vec4 vQ;flat out vec4 vK;void main(){vQ=aQ;vK=aK;gl_Position=uView*vec4(aP,1.);}'
    var PLATE_F = HEAD + `
in vec4 vQ;flat in vec4 vK;uniform sampler2D uGlyph;out vec4 o;
void main(){if(vK.x<.5){float a=texture(uGlyph,vQ.xy).a;if(a<.02)discard;o=vec4(vec3(vK.y),a);return;}
 vec2 p=vQ.xy,h=vQ.zw;vec2 d=abs(p)-(h-1.);float s=length(max(d,0.))+min(max(d.x,d.y),0.)-1.,w=fwidth(s);float a=smoothstep(w,-w,s);if(a<.01)discard;
 vec2 g=vec2(dFdx(s),dFdy(s));float lift=smoothstep(-.34,0.,s);vec2 dir=d.x>0.&&d.y>0.?normalize(d)*sign(p):d.x>d.y?vec2(sign(p.x),0.):vec2(0.,sign(p.y));
 float l=dot(dir,normalize(vec2(-.5,.85)))*lift;vec3 c=vK.yzw*(1.+l*.38)+max(0.,l)*.14+smoothstep(.55,.95,p.y/h.y)*.0;c+=smoothstep(.16,.0,abs(p.y-.52))*smoothstep(h.x,h.x-1.2,abs(p.x))*.07;
 o=vec4(c,a);}`

    // ---------- shadows ----------
    var CAST_F = HEAD + 'void main(){}'

    window.petriShade = {
        body: [BODY_V, BODY_F], bake: [BAKE_V, BAKE_F], colony: [COLONY_V, COLONY_F], agar: [AGAR_V, AGAR_F], glass: [GLASS_V, GLASS_F],
        steel: [STEEL_V, STEEL_F], mark: [MARK_V, MARK_F], plate: [PLATE_V, PLATE_F], castBody: [BODY_V, CAST_F], castColony: [COLONY_V, CAST_F]
    }
})()
