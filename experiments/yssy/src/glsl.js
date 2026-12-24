// Shared GLSL helpers.
export const NOISE = /* glsl */ `
float h12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 h22(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float h13(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float vnoise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h12(i),h12(i+vec2(1,0)),f.x),mix(h12(i+vec2(0,1)),h12(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vnoise(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.3; a*=.5; } return s; }
`;
export const FSQ = /* glsl */ `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;
export const ATMO = /* glsl */ `
const float Rg=6360., Rt=6460.; uniform float uMie;
struct Med{ vec3 sR; float sM; vec3 ext; };
Med medium(float h){ Med m; float dr=exp(-h/8.), dm=exp(-h/1.2)*uMie, dz=max(0.,1.-abs(h-25.)/15.); m.sR=vec3(5.802e-3,13.558e-3,33.1e-3)*dr; m.sM=3.996e-3*dm; m.ext=m.sR+vec3(8.4e-3*dm)*.6+vec3(.65e-3,1.881e-3,.085e-3)*dz+vec3(m.sM)*.45; return m; }
float raySph(float r,float mu,float R){ float d=r*r*(mu*mu-1.)+R*R; return d<0.?-1.:-r*mu+sqrt(d); }
float rayGround(float r,float mu){ float d=r*r*(mu*mu-1.)+Rg*Rg; if(d<0.||mu>=0.) return -1.; return -r*mu-sqrt(d); }
vec2 tUv(float r,float mu){ float H=sqrt(Rt*Rt-Rg*Rg),rho=sqrt(max(0.,r*r-Rg*Rg)),d=max(0.,raySph(r,mu,Rt)),dmin=Rt-r,dmax=rho+H; return vec2((d-dmin)/(dmax-dmin),rho/H); }
float phR(float c){ return 3./(16.*3.14159265)*(1.+c*c); }
float phM(float c){ const float g=.8; return 3./(8.*3.14159265)*((1.-g*g)*(1.+c*c))/((2.+g*g)*pow(1.+g*g-2.*g*c,1.5)); }
`;
export const SKYLUT = /* glsl */ `
uniform sampler2D tSky; uniform vec3 uSun;
vec3 skyLum(vec3 d){ float el=asin(clamp(d.y,-1.,1.)); vec2 a=normalize(d.xz+1e-6),b=normalize(uSun.xz+1e-6); float az=acos(clamp(dot(a,b),-1.,1.)); float v=.5+.5*sign(el)*sqrt(abs(el)/1.5707963); return texture2D(tSky,vec2(sqrt(az/3.14159265)*.992+.004,clamp(v,.004,.996))).rgb; }
`;
