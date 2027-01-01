// Unproject the depth at each visible point. Sample pigment in the village's
// coordinates so the marks stay on a roof, bank or tree when the camera moves.
function watercolour(renderer) {
  const T = THREE;
  const random = Land.random(877);
  const bytes = new Uint8Array(256 * 256 * 4);
  for (let i = 0; i < bytes.length; i++) bytes[i] = random() * 256;
  const texture = new T.DataTexture(bytes, 256, 256);
  texture.magFilter = T.LinearFilter;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.needsUpdate = true;
  const target = new T.WebGLRenderTarget(1, 1, {
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
    colorSpace: T.SRGBColorSpace,
  });
  const page = new T.Scene(),
    lens = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const step = new T.Vector2();
  const toWorld = new T.Matrix4(),
    toClip = new T.Matrix4();
  const material = new T.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      eye: {value:new T.Vector4()},
      region: {value:new T.Vector2()},
      toWorld: { value: toWorld },
      toClip: { value: toClip },
      depthMap: { value: target.depthTexture },
      paint: { value: target.texture },
      paper: { value: texture },
      pixel: { value: step },
    },
    vertexShader: `
      varying vec2 coord;
      void main(){
        coord=uv;
        gl_Position=vec4(position.xy,0.,1.);
      }`,
    fragmentShader: `
      uniform sampler2D paint,paper,depthMap;
      uniform mat4 toWorld,toClip;
      uniform vec4 eye;
      uniform vec2 region;
      // The sky is sampled by bearing and elevation. Unlike a far clipping
      // plane, distant cloud banks keep their shape as the camera turns.
      vec3 skyline(vec3 ray) {
        vec2 dir=normalize(ray.xz+vec2(0.00001));
        float h=ray.y;
        // Wrap noise around a circle, with altitude along its radius.
        // This avoids a seam or directional streaks at any compass bearing.
        vec2 uv=dir*(.027+h*.067)+region.y;
        uv+=(texture2D(paper,uv*2.1).xy-.5)*.00165;
        vec4 large=texture2D(paper,uv);
        vec4 mid=texture2D(paper,uv*3.4);
        vec4 small=texture2D(paper,uv*10.7);
        vec4 dust=texture2D(paper,uv*51.);
        float cloud=.56*large.x+.26*mid.z+.14*small.w+.04*dust.y;
        vec3 blue=mix(vec3(.99,.913,.758),vec3(.52,.725,.85),smoothstep(-.07,.28,h));
        float sun=pow(max(0.,dot(ray,normalize(vec3(-.76,.32,.54)))),7.);
        blue+=vec3(.16,.099,.04)*sun;
        vec3 white=mix(vec3(.735,.772,.825),vec3(1.,.985,.93),smoothstep(.39,.63,cloud+.26*h));
        vec3 c=mix(blue,white,smoothstep(.41,.60,cloud)*smoothstep(-.01,.14,h));
        vec4 rise=texture2D(paper,dir*.013+region.y);
        vec4 ridge=texture2D(paper,dir*.053+region.y);
        float coast=region.x==2. ? smoothstep(.45,.84,-dir.x) : 0.;
        float hills=(region.x==1. ? .24:.14)*(1.-.51*coast);
        float farLine=(rise.r*.87+ridge.b*.2+.029*dust.x)*hills-.018;
        float nearLine=(rise.g*.63+ridge.a*.16+.036*small.g)*hills-.028;
        c=mix(c,vec3(.675,.754,.795)+.047*(mid.g-.5),1.-smoothstep(farLine-.006,farLine+.002,h));
        c=mix(c,vec3(.516,.657,.689)+.068*mid.r,1.-smoothstep(nearLine-.003,nearLine+.002,h));
        float low=.008*ridge.r+.016*rise.a-.021;
        c=mix(c,vec3(.54,.644,.589)+.055*small.b,(1.-coast)*(1.-smoothstep(low-.002,low+.003,h)));
        // Continue the horizontal water plane beyond the scene. Depth fog
        // otherwise paints a curved white stripe in the middle of the sea.
        float reach=eye.y/max(.0001,-h);
        vec2 water=eye.xz+ray.xz*reach;
        float farSea=smoothstep(22.,96.,-water.x);
        vec3 sea=mix(vec3(.42,.686,.705),vec3(.77,.839,.837),farSea);
        vec2 waves=water*vec2(.013,.002);
        sea+=(.083*(texture2D(paper,waves).b-.5)+.036*(texture2D(paper,waves*3.1).r-.5))*(1.-farSea);
        c=mix(c,sea,coast*(1.-smoothstep(-.005,0.,h)));
        return c+.037*(small.x-.5)+.026*(dust.a-.5);
      }
      uniform vec2 pixel;
      varying vec2 coord;
      vec3 colour(vec2 pos){
        return sqrt(max(texture2D(paint,pos).rgb,vec3(0.)));
      }
      vec3 pigment(vec2 p,float depth,float tolerance,vec3 fallback){
        float split=abs(texture2D(depthMap,p).x-depth);
        return mix(colour(p),fallback,smoothstep(tolerance,2.*tolerance,split));
      }
      // Choose broad, relatively even patches along the contours. This
      // lets the washes flow within a roof or tree without blurring its edge.
      vec4 stroke(vec3 a, vec3 b, vec3 c, vec3 d){
        vec3 mean=(a+b+c+d)*.25;
        vec3 variance=(a*a+b*b+c*c+d*d)*.25-mean*mean;
        float w=1./(.003+dot(variance,vec3(.24,.61,.15)));
        return vec4(mean,1.)*w*w;
      }
      void main(){
        float depth=texture2D(depthMap,coord).x;
        vec4 visible=toWorld*vec4(vec3(coord,depth)*2.-1.,1.);
        vec3 world=visible.xyz/visible.w;
        float farFade=smoothstep(eye.w+22.,eye.w+48.,1./visible.w);
        if (region.x==2. && world.x< -15. && depth<.999999) {
          farFade=smoothstep(eye.w+34.,eye.w+55.,1./visible.w);
        }
        if (region.x==2. && abs(world.y)<.025 && world.x< -15.) {
          float offshore=smoothstep(15.,37.,-world.x);
          farFade=max(farFade,offshore*smoothstep(.80,.85,normalize(eye.xz-world.xz).x));
        }
        vec3 sky=vec3(0.);
        if (farFade>0.) sky=skyline(normalize(world-eye.xyz));
        if (depth>.999999) {
          gl_FragColor=vec4(sky,1.);
          return;
        }
        vec2 field=(world.xz+world.y*vec2(.71,-.87))/256.;
        vec4 grain=texture2D(paper,field*92.)-.5;
        vec4 fleck=texture2D(paper,field*12.)-.5;
        vec4 wash=texture2D(paper,field*2.8)-.5;
        vec4 cloud=texture2D(paper,field*.53)-.5;
        // Project a small offset in world space, limiting its screen footprint
        // so very close portraits retain their finer details.
        float scale=clamp(.001/pixel.y,.77,1.62);
        vec3 flow=.081*wash.xyz+.05*fleck.xyz+.022*grain.xyz+.06*cloud.xyz;
        vec4 projected=toClip*vec4(world+flow,1.);
        vec2 shift=projected.xy/projected.w*.5+.5-coord;
        float limit=mix(1.15,4.2,smoothstep(5.,24.,1./visible.w));
        vec2 displacement=shift/(pixel*scale);
        vec2 uv=coord+pixel*scale*displacement*limit/(limit+length(displacement));
        vec2 radius=pixel*scale*(2.78+fleck.a+wash.z*1.3);
        // Do not pull a second silhouette from a different depth into
        // the wash. The raw depth threshold scales with perspective.
        float tolerance=max(0.000002,0.38*(1.-depth)*visible.w);
        float split=abs(texture2D(depthMap,uv).x-depth);
        uv=mix(uv,coord,smoothstep(tolerance,2.*tolerance,split));
        vec3 core=colour(uv);
        vec2 dx=vec2(radius.x,0.),dy=vec2(0.,radius.y);
        vec3 n=colour(uv+dy),s=colour(uv-dy),e=colour(uv+dx),w=colour(uv-dx);
        vec4 patches=stroke(core,n,e,colour(uv+dx+dy))+
          stroke(core,n,w,colour(uv-dx+dy))+
          stroke(core,s,e,colour(uv+dx-dy))+
          stroke(core,s,w,colour(uv-dx-dy));
        vec3 around=(n+s+e+w)*.25;
        vec3 c=mix(core,patches.rgb/patches.a,.68);
        float pool=length(max(around-core,vec3(0.)));
        // Cap the spread of light across dark timbers and fine silhouettes.
        // Within areas of similar tone the pigment can still run freely.
        float edge=smoothstep(.09,.42,length(around-core));
        c=mix(c,around,(.19+.11*wash.a)*(1.-.7*edge));
        vec2 bleed=radius*(3.8+wash.x);
        // Reject cross-depth samples individually before averaging.
        // Opposing light and dark edges can otherwise cancel in the mean.
        vec2 crossBleed=vec2(bleed.x,-bleed.y);
        vec3 wet=(pigment(uv+bleed,depth,tolerance,c)+pigment(uv-bleed,depth,tolerance,c)
          +pigment(uv+crossBleed,depth,tolerance,c)+pigment(uv-crossBleed,depth,tolerance,c))*.25;
        float spread=1.-.86*smoothstep(.10,.46,length(wet-c));
        c=mix(c,wet,(.095+wash.w*.065)*spread);
        // The thin, dark edge of a drying wash. Shadows retain a trace of
        // indigo while lit paper shows through the transparent paint.
        float value=dot(c,vec3(.27,.58,.15));
        c=mix(vec3(value),c,1.035);
        vec3 tint=mix(vec3(.066,.081,.125),vec3(.20,.166,.104),smoothstep(.09,.59,value));
        c+=tint*(1.-smoothstep(.62,1.,value));
        c-=vec3(.23,.214,.185)*min(.32,pool)*(.84+fleck.y);
        c+=.029*grain.b+.034*fleck.z+.064*wash.z+.061*cloud.z;
        // Reserve the colour of the paper for the brightest spots. The
        // camera already provides aerial perspective beyond the subject.
        c=mix(c,vec3(1.,.981,.93),.33*smoothstep(.76,1.,value));
        gl_FragColor=vec4(mix(c,sky,farFade),1.);
      }`,
  });
  page.add(new T.Mesh(new T.PlaneGeometry(2, 2), material));
  return (scene, camera, map, radius) => {
    material.uniforms.eye.value.set(...camera.position.toArray(),radius);
    material.uniforms.region.value.set(map.kind,(map.seed%193)/193);
    const { width, height } = renderer.domElement;
    if (target.width !== width || target.height !== height) {
      target.setSize(width, height);
      step.set(1 / width, 1 / height);
    }
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    toClip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    toWorld.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    renderer.setRenderTarget(null);
    renderer.render(page, lens);
  };
}
