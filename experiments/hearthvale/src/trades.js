// The work is posed from the tool back to the elbows. Targets are in the
// worker's frame, so the same grip works for different builds and headings.
const Trades = (() => {
  const {sin,cos,PI}=Math, {Vector3,Group}=THREE;
  const down=new Vector3(0,-1,0);
  function grip(g,side,point) {
    const {clavicle,shoulder,elbow,wrist}=g.userData.limbs.find(l=>l.side===side);
    const aim=clavicle.worldToLocal(g.localToWorld(point)).sub(shoulder.position);
    const a=-elbow.position.y, b=0.03-wrist.position.y;
    const d=Math.min(a+b-0.0001,Math.max(Math.abs(a-b)+0.0001,aim.length()));
    const forward=aim.normalize(), along=(a*a+d*d-b*b)/(2*d);
    const bend=new Vector3(side*0.55,-1,-0.35);
    bend.addScaledVector(forward,-bend.dot(forward)).normalize();
    const joint=forward.clone().multiplyScalar(along).addScaledVector(bend,Math.sqrt(Math.max(0,a*a-along*along)));
    // Sleeve width scales the mesh, not the length of the forearm.
    shoulder.scale.setScalar(1);
    shoulder.quaternion.setFromUnitVectors(down,joint.clone().normalize());
    elbow.quaternion.setFromUnitVectors(down,forward.multiplyScalar(d).sub(joint)
      .applyQuaternion(shoulder.quaternion.clone().invert()).normalize());
    wrist.rotation.set(0,0,0);
  }

  function row(g,oars) {
    for (const blade of oars)
      grip(g,Math.sign(blade.position.x),g.worldToLocal(blade.localToWorld(blade.userData.handle.clone())));
  }

  // Along the open frontage, in the building's frame. The two smiths
  // have to line up with existing ironwork, including the forge's step.
  const stations={
    Smith:[0.46,1.068,PI,0.18], Farrier:[-0.38,1.114,PI,0],
    Baker:[-0.52,1.65,-0.7], Innkeeper:[-0.44,1.93,1.11],
    Brewer:[-0.52,1.82,-0.64], Miller:[0.61,1.43,0.58],
    Weaver:[0.49,1.71,0.54], 'Grain keeper':[-0.51,1.66,-0.73],
  };
  function station(role,building) {
    if (!stations[role] || !building) return;
    const [u,w,turn,step]=stations[role], a=building.rotation.y;
    const {x,y,z}=building.position;
    return {x:x+cos(a)*u+sin(a)*w,z:z+cos(a)*w-sin(a)*u,
      angle:a+turn, floor:step==null ? null : y+step};
  }
  const oak=0x87502d, ash=0xc08b51, iron=0x403e3d, brass=0xcc8839, cream=0xfce5b0;
  function tools(g,role) {
    const root=new Group();
    g.add(root);
    function part(draw,x=0,y=0,z=0) {
      const b=new Models.Batch(g.userData.head.material);
      draw(b);
      const mesh=b.mesh();
      mesh.position.set(x,y,z);
      root.add(mesh);
      return mesh;
    }
    const bench=()=>part(b=>{
      b.box(ash,0,0.348,0.283,0.56,0.036,0.221);
      for (const x of [-0.219,0.219]) {
        b.box(oak,x,0.171,0.28,0.042,0.342,0.136);
        b.box(oak,x,0.019,0.28,0.066,0.038,0.236);
      }
    });
    const hold=(side,x,y,z)=>grip(g,side,new Vector3(x,y,z));
    const {spine,head}=g.userData;
    let act;
    if (role==='Baker') {
      bench();
      part(b=>{
        b.orb(0xbc682a,-0.197,0.4,0.277,0.059,0.051,0.103,true);
        for (let i=-1;i<=1;i++) b.box(0xe6ac5d,-0.197,0.445,0.277+i*0.033,0.068,0.008,0.009,0,0.32);
      });
      const dough=part(b=>b.orb(cream,0,0.041,0,0.097,0.045,0.063,true),0,0.366);
      act=t=>{
        const press=0.5+0.5*sin(t*4);
        spine.rotation.x=0.29+0.29*press;
        dough.scale.set(1+0.2*press,1-0.46*press,1+0.32*press);
        dough.position.z=0.216+0.092*press;
        for (const side of [-1,1]) hold(side,0.047*side,0.477-0.048*press,dough.position.z-0.016);
      };
    } else if (role==='Miller') {
      bench();
      part(b=>b.pole(0x756655,0,0.386,0.277,0.149,0.043));
      const stone=part(b=>{
        b.pole(0xb4a087,0,0,0,0.143,0.056,0.114);
        b.pole(iron,0,0.029,0,0.034,0.018);
        b.pole(ash,0.088,0.076,0,0.016,0.123);
        for(let j=0;j<7;j++) b.orb(cream,0.019*sin(4*j),0.041,0.016*cos(4*j),0.009);
      },0,0.432,0.277);
      act=t=>{
        stone.rotation.y=3*t;
        spine.rotation.x=0.38-0.19*sin(3*t);
        spine.rotation.y=-0.23*cos(3*t);
        hold(1,0.088*cos(3*t),0.524,0.277-0.088*sin(3*t));
        hold(-1,-0.163,0.395,0.212);
      };
    } else if (role==='Brewer') {
      part(b=>{
        b.pole(0xa55a32,0,0.188,0.327,0.146,0.372,0.19);
        for(const y of [0.07,0.348]) b.pole(iron,0,y,0.327,0.151+y*0.12,0.023);
        b.pole(0xd89d46,0,0.371,0.327,0.183,0.009);
        for(let j=0;j<19;j++) b.orb(cream,0.15*cos(j*2),0.38,0.327+0.14*sin(j*2),0.021,0.013,0.026);
      });
      const paddle=part(b=>b.pole(ash,0,0,0,0.016,0.386));
      act=t=>{
        const x=0.097*cos(2.9*t),z=0.252+0.069*sin(2.9*t);
        paddle.position.set(x,0.49,z);
        paddle.rotation.z=-0.36;
        spine.rotation.x=0.3+0.11*sin(2.9*t);
        hold(-1,x-0.017,0.445,z);
        hold(1,x+0.044,0.607,z);
      };
    } else if (role==='Innkeeper') {
      const mug=(b,x,y)=>{
        b.pole(0xab6032,x,y+0.043,0,0.038,0.086,0.032);
        b.pole(cream,x,y+0.087,0,0.035,0.012);
        b.orb(ash,x+0.035,y+0.048,0,0.019,0.026,0.009);
      };
      part(b=>{
        b.pole(oak,0,0,0,0.122,0.019);
        mug(b,-0.052,0.009);
        b.orb(0xdd903b,0.045,0.032,0.029,0.041,0.036,0.049);
      },-0.127,0.501,0.189);
      const ale=part(b=>mug(b,0,0));
      act=t=>{
        const serve=0.5-0.5*cos(2.1*t);
        spine.rotation.x=0.29*serve;
        head.rotation.x=-0.14*serve;
        ale.position.set(0.059+0.067*serve,0.506+0.07*sin(2.1*t),0.124+0.199*serve);
        hold(-1,-0.128,0.47,0.177);
        hold(1,ale.position.x+0.042,ale.position.y+0.04,ale.position.z);
      };
    } else if (role==='Weaver') {
      part(b=>{
        for(const x of [-0.2,0.2]) b.box(oak,x,0.347,0.29,0.035,0.694,0.05);
        for(const y of [0.279,0.68]) b.box(ash,0,y,0.29,0.454,0.035,0.049);
        for(let i=-11;i<=11;i++) b.box(cream,i*0.015,0.566,0.29,0.005,0.205,0.005);
        for(let i=0;i<10;i++) b.box([0x366270,cream,0xaa4830,cream][i%4],0,0.302+0.016*i,0.29,0.348,0.017,0.019);
      });
      const shuttle=part(b=>b.orb(ash,0,0,0,0.084,0.017,0.026,true));
      act=t=>{
        const x=0.147*sin(t*3.1);
        shuttle.position.set(x,0.487+0.018*cos(t*6.2),0.261);
        spine.rotation.x=0.28;
        head.rotation.y=x*2;
        for(const side of [-1,1]) hold(side,side*0.087+x*0.59,shuttle.position.y,0.236);
      };
    } else if (role==='Grain keeper') {
      bench();
      const balance=part(b=>{
        b.box(brass,0,0,0,0.37,0.014,0.017);
        for(const x of [-0.157,0.157]) {
          for(const s of [-1,1]) b.beam(iron,[x,0,0],[x+s*0.062,-0.155,0],0.006);
          b.pole(brass,x,-0.167,0,0.034,0.031,0.069);
          b.orb(x<0 ? iron : 0xe4b957,x,-0.15,0,0.046,0.032,0.046);
        }
      },0,0.6,0.236);
      act=t=>{
        balance.rotation.z=0.187*sin(2.7*t);
        spine.rotation.x=0.19;
        head.rotation.y=0.26*cos(2.7*t);
        hold(-1,-0.015,0.601,0.226);
        hold(1,0.154,0.424+0.032*sin(2.7*t),0.229);
      };
    } else if (role==='Teacher') {
      const book=part(b=>{
        for(const s of [-1,1]) {
          b.box(0x8c3326,s*0.055,0,0,0.113,0.027,0.134,0,0,s*0.25);
          b.box(cream,s*0.055,0.017,0,0.109,0.012,0.126,0,0,s*0.25);
          for(let i=-2;i<=2;i++) b.box(oak,s*0.055,0.024,i*0.019,0.076,0.003,0.004,0,0,s*0.25);
        }
      },-0.072,0.553,0.198);
      book.rotation.x=0.41;
      act=(t,watch)=>{
        const wave=sin(t*3.5);
        head.rotation.x=watch ? 0.12 : 0.19+0.23*cos(2*t);
        head.rotation.y=0.37*sin(1.4*t);
        hold(-1,-0.086,0.524,0.188);
        hold(1,0.137+0.065*cos(3.5*t),0.619+0.107*wave,watch ? 0.17 : 0.21);
      };
    } else if (role==='Shepherd') {
      part(b=>{
        b.pole(ash,-0.17,0.421,0.149,0.014,0.841);
        const hook=a=>[-0.109-0.061*cos(a),0.84+0.061*sin(a),0.149];
        for(let j=0;j<10;j++) b.beam(ash,hook(0.37*j),hook(0.37*(j+1)),0.025);
      });
      act=t=>{
        head.rotation.x=-0.063;
        head.rotation.y=0.48*sin(1.2*t);
        hold(-1,-0.17,0.54,0.149);
        hold(1,0.075+0.063*sin(1.2*t),0.734,0.149);
      };
    } else {
      const smith=role==='Smith', shoe=role==='Farrier', wood=role==='Forester';
      const forge=smith || shoe, top=forge ? (smith ? 0.64 : 0.55)/g.userData.height : 0.353;
      const z=forge ? 0.288/g.userData.width : 0.304;
      part(b=>{
        if(wood) {
          b.pole(oak,0,0.173,z,0.138,0.35,0.107);
          b.pole(ash,0,0.349,z,0.101,0.01);
        } else if (!forge) b.box(0x9b9282,0,0.174,z,0.37,0.353,0.251);
        else {
          b.beam(iron,[-0.151,top+0.04,0.157],[0,top+0.02,z],0.021);
          if(smith) b.box(0xff7726,0,top+0.012,z,0.164,0.023,0.04);
          else {
            const arc=a=>[0.059*sin(a),top+0.012,z+0.059*cos(a)];
            for(let i=-6;i<6;i++) b.beam(iron,arc(i*0.37),arc((i+1)*0.37),0.024);
          }
        }
      });
      const hammer=part(b=>{
        b.pole(ash,0,0.044,0,0.013,0.271);
        if(wood) b.box(iron,0,0.148,0.031,0.036,0.101,0.098);
        else b.box(iron,0,0.151,0,0.056,0.065,forge ? 0.119 : 0.262);
      });
      const chips=part(b=>{
        for(let j=0;j<7;j++) b.orb(forge ? 0xffb531 : wood ? ash : 0xb1a191,
          sin(j*41)*0.117,0.047+0.027*j,cos(j*41)*0.09,0.009,0.017,0.009);
      },0,top,z);
      act=t=>{
        const beat=t*(shoe ? 5.4 : smith ? 4.7 : 3.5);
        const lift=(1-cos(beat))*0.5;
        spine.rotation.x=(forge ? 0.18 : 0.59)*(1-0.69*lift);
        head.rotation.x=0.2+0.11*lift;
        const x=0.048+0.062*lift,y=top+(forge ? 0.083 : wood ? 0.081 : 0.13)+0.146*lift;
        const reach=z-0.151+0.039*lift;
        hammer.position.set(x,y,reach);
        hammer.rotation.x=PI/2-1.64*lift;
        chips.visible=sin(beat)>0 && lift<0.3;
        chips.scale.setScalar(Math.sqrt(lift*3));
        hold(1,x,y,reach);
        hold(-1,-0.146,forge ? top+0.04 : 0.425,forge ? 0.157 : 0.206);
      };
    }
    return {root,act};
  }

  function pastryStation(task,building) {
    if (!building) return;
    const a=building.rotation.y, sign=task.slot?1:-1;
    const {x,z}=building.position, u=sign*0.292;
    return {x:x+cos(a)*u+sin(a)*1.72,z:z+cos(a)*1.72-sin(a)*u,angle:a-sign*PI/2};
  }
  // A single loaf changes hands at the midpoint. Use each worker's local
  // scale for the reach, so two different heights meet over the same spot.
  function bake(g,task) {
    const data=g.userData;
    if (!data.lessonLoaf) {
      const b=new Models.Batch(data.head.material);
      b.orb(0xe59c43,0,0,0,0.117,0.065,0.077,true);
      for(let i=-1;i<=1;i++) b.box(cream,0.043*i,0.058,0,0.014,0.009,0.063,0,0.35);
      data.lessonLoaf=b.mesh();
      g.add(data.lessonLoaf);
    }
    const f=task.progress, pupil=task.pupil;
    const pass=Math.min(1,Math.max(0,(f-0.65)/0.35));
    const press=task.partner && (pupil?f<0.34:f>=0.34) ? 0 : 0.5-0.5*cos(10*PI*f);
    const hold=0.21+0.03*press;
    const middle=0.292/g.scale.z, reach=sin(PI*pass);
    const y=(0.56-0.055*press)*(1-reach)+0.58/g.scale.y*reach;
    const z=hold+(middle-hold)*reach;
    data.head.rotation.x=0.21;
    data.spine.rotation.x=0.13+0.14*press;
    data.lessonLoaf.visible=!task.partner || pupil===(pass>=0.5);
    data.lessonLoaf.position.set(0,y,z);
    data.lessonLoaf.scale.set(1+0.16*press,1-0.22*press,1);
    for(const side of [-1,1]) grip(g,side,new Vector3(side*0.094,y-0.018,z-0.014));
  }

  function furnish(g,task,time) {
    const {type,slot}=task;
    const a=3.5*time, sweep=sin(a), lift=cos(a);
    if (type==='Church' && slot) return;
    for (const side of [-1,1]) {
      let x=0.1*side, y=0.535, z=0.285;
      if(type==='Cottage' && !slot) {
        x+=0.074*sweep; y=0.36+0.026*lift; z+=0.067*lift;
        g.userData.spine.rotation.x=0.39;
      } else if(slot && ['Cottage','Bakehouse','Smithy'].includes(type)) {
        y=0.45+0.061*sweep; z+=0.075*lift;
      } else if(type==='Weaver') {
        x+=0.082*sweep; y+=0.078*lift*side; z+=0.046*side*sweep;
      } else if(['Schoolhouse','Town hall','Church'].includes(type)) {
        x=side>0 ? 0.101+0.05*sweep : -0.14; z+=0.03*lift;
        g.userData.head.rotation.x=0.29;
      } else if (type==='Brewhouse' || type==='Windmill') {
        x=0.06*side+0.09*sweep; z+=0.045*lift; y+=0.04*side;
      } else {
        y+=0.057*side*lift; z+=0.045*sweep;
      }
      grip(g,side,new Vector3(x,y/g.scale.y,z));
    }
  }
  function animate(g,p,time,mode) {
    const data=g.userData;
    if (data.kit) data.kit.root.visible=!!mode.trade;
    if (data.lessonLoaf) data.lessonLoaf.visible=false;
    if (mode.brace) {
      for (const side of [-1,1]) grip(g,side,new Vector3(0.12*side,0.62+0.02*sin(time),0.308));
    } else if (mode.baking) bake(g,mode.activity);
    else if (mode.indoor && !mode.moving && !mode.working) furnish(g,mode.activity,time);
    else if (mode.trade) {
      data.kit ??= tools(g,mode.trade);
      data.head.rotation.x=0.18;
      data.kit.act(time+p.id,mode.watch);
    } else if (mode.oars && mode.boat.board===1 && !mode.boat.net) row(g,mode.oars);
  }
  return {station,animate,grip,pastryStation};
})();
