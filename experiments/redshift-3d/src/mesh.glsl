  // Barycentric distance to each edge in screen pixels. Both triangles
  // in Redshift's ABC / CDA quads have their shared edge opposite vertex 1.
  if(pass>=2){
    if(material==1) discard;
    if(pass==2){pixel=vec4(ink,1.);return;}
    vec3 b=bary;
    vec3 dx=dFdx(b),dy=dFdy(b);
    vec3 width=max(sqrt(dx*dx+dy*dy),vec3(.00001));
    vec3 dist=b/width;
    vec3 normal=cross(dFdx(world),dFdy(world));
    vec3 face=abs(normal)/max(length(normal),.000001);
    float w=material>=11 ? .86 : .57;
    vec3 edges=1.-smoothstep(vec3(w-.55),vec3(w+.55),dist);
    edges.y*=.46;
    float edge=max(max(edges.x,edges.y),edges.z);
    float area=1./max(width.x,max(width.y,width.z));
    float thin=smoothstep(.08,2.2,area);
    float fog=exp(-max(0.,depth-60.)*.00026);
    float value=.25*face.x+.68*face.y+.42*face.z;
    vec3 fill=mix(vec3(.034,.059,.126),vec3(.059,.112,.184),value);
    vec3 wire=vec3(.39,.95,.99);
    if(material==4){fill=vec3(.058,.21,.28);wire=vec3(.42,.9,.96);}
    if(material==2){fill+=vec3(.026,.035,.073);wire=vec3(.54,.70,1.);}
    if(material==5){fill=vec3(.06,.12,.265);wire=vec3(.23,.39,.59);}
    if(material==6){wire=vec3(.63,.95,1.);}
    if(world.y<.05 && material==0){fill=vec3(.042,.069,.135);edge*=.2;}
    if(material>=11){
      float pulse=exp(-abs(tex.y-driver.y)*.065);
      fill=mix(vec3(.18,.043,.148),vec3(.82,.068,.26),lift)+pulse*mix(vec3(.083,.018,.025),vec3(.86,1.3,.81),lift);
      wire=vec3(1.,.47,.52)+pulse*vec3(0.,.49,.22);
      thin=max(.65,thin);fog=.65+.35*fog;
    }
    float edgeWeight=edge*mix(.26,1.,thin)*mix(.7,1.,fog);
    vec3 result=mix(fill,wire,edgeWeight);
    pixel=vec4(mix(vec3(.086,.142,.246),result,fog),1.);
    return;
  }
