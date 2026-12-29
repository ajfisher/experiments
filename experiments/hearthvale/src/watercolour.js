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
      uniform vec2 pixel;
      varying vec2 coord;
      vec3 colour(vec2 pos){
        return sqrt(max(texture2D(paint,pos).rgb,vec3(0.)));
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
        vec3 wet=(colour(uv+bleed)+colour(uv-bleed)+colour(uv+vec2(bleed.x,-bleed.y))
          +colour(uv-vec2(bleed.x,-bleed.y)))*.25;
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
        gl_FragColor=vec4(c,1.);
      }`,
  });
  page.add(new T.Mesh(new T.PlaneGeometry(2, 2), material));
  return (scene, camera) => {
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
