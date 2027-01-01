// Places own the available tasks and their capacity. The simulation owns
// reservations. No camera, elapsed wall time or scene graph is required.
function activityBook(sim) {
  const uses={
    Cottage:['Making the bed','Tending the hearth'],
    'The Stag Inn':['Serving supper','Drawing ale'], Bakehouse:['Kneading dough','Tending the oven'],
    Smithy:['Working the bellows','Shaping iron'], Weaver:['Winding wool','Working the loom'],
    Brewhouse:['Checking the mash','Stirring the malt'], Church:['Lighting candles','Sitting in the pews'],
    Stables:['Sorting tack','Filling the manger'], Schoolhouse:['Practising letters','Reading a lesson'],
    'Town hall':['Consulting the register','Signing the ledger'], Windmill:['Tying sacks','Grinding grain'],
    Granary:['Sorting sacks','Weighing grain'],
  };
  const offers=new Map();
  function define(types,eligibility,slots) {
    for(const type of types) offers.set(type,{eligibility,slots});
  }
  const both=(p)=>((p.arrive+p.id)&1)?[1,0]:[0,1];
  define(['Cottage'],(v,p)=>p.home===p.to && p.age>=6 && !sim.gardenVisit(v,p,v.tick),both);
  define(['Church','Town hall'],(v,p)=>p.age>=6,both);
  define(['Schoolhouse'],(v,p)=>(p.age>=6 && p.age<16 || p.job===p.to || sim.mentor(v,p)?.job===p.to) &&
    !sim.recess(v,p),p=>p.job===p.to?[1]:[0]);
  define(['Bakehouse','Smithy','Weaver','Brewhouse','Stables','Windmill','Granary','The Stag Inn'],
    (v,p)=>p.job===p.to || sim.mentor(v,p)?.job===p.to,
    p=>p.job===p.to?[1]:[0]);

  // Outdoor trades can teach without a room. A fishing trip at sea cannot
  // host a pupil on the pier, and a school class takes priority over coaching.
  const outdoor=['Pasture','Woodland','Quarry','Fishing pier'];
  define(outdoor,(v,p)=>!sim.netTrip(v,p) && (p.job===p.to || sim.mentor(v,p)?.job===p.to),
    p=>p.job===p.to?[1]:[0]);
  function canJoin(v,p) {
    const a=sim.mentor(v,p);
    return !!(a && !p.join && !p.intent && p.to!==a.job && a.job===a.to && a.arrive<=v.tick &&
      !a.withId && !sim.netTrip(v,a) && a.to!==v.map.fishing && !sim.invited(v,a) && !sim.invited(v,p) &&
      p.until-v.tick<=20 && !v.baskets.some(([id])=>id===p.id) && v.ride?.[0]!==p.id);
  }
  function join(v,p) {
    if (!canJoin(v,p)) return false;
    const a=sim.mentor(v,p);
    p.join=a.id;
    if (p.wish===sim.workWish) p.wish=0;
    const travel=Math.ceil(v.map.routes[p.to][a.job].length/1.1);
    a.until=Math.max(a.until,p.until+travel+13);
    return true;
  }
  function booked(v,p) {
    const b=sim.apprentice(v,p);
    return (b?.join===p.id && p.job===p.to) || (p.join && sim.mentor(v,p)?.job===p.to);
  }
  const benches=v=>[v.bench??null,v.secondBench??null];
  const moving=(v,id)=>!!v.benchMoves && benches(v).some((spot,i)=>spot===id && v.benchMoves[i]!=null);
  const hasBench=(v,id)=>id!=null && (v.bench===id || v.secondBench===id);
  define(['Landmark','Wayside'],(v,p)=>hasBench(v,p.to) && p.age>=6 && v.ride?.[0]!==p.id &&
    !shelter(v) && (!p.withId || p.meeting===0),both);
  function allowed(v,p,offer) {
    if (p.arrive>v.tick || p.until<=v.tick || p.age<3 || !offer || p.stool!=null ||
        sim.attending(v,p) || sim.repairing(v,p) || sim.mounted(v,p)) return false;
    if (p.withId && !hasBench(v,p.to) && !(p.meeting===1 && (sim.mentor(v,p)?.id===p.withId ||
        sim.apprentice(v,p)?.id===p.withId))) return false;
    return offer.eligibility(v,p);
  }
  // Preserve existing claims first. A new arrival can only take a spare place.
  // Leaving, being interrupted or changing trades releases it on the same tick.
  function reserve(v) {
    const previous=v.stations, next=new Map(), taken=new Map(), waiting=[];
    function claim(p,slot,since) {
      const bit=1<<slot, used=taken.get(p.to)||0;
      if (bit&used) return false;
      if (hasBench(v,p.to) && used) {
        const q=v.people.find(q=>next.get(q.id)?.site===p.to);
        if (feeling(p,q)<0 || feeling(q,p)<0 || p.withId && p.withId!==q.id ||
            q.withId && q.withId!==p.id) return false;
      }
      taken.set(p.to,used|bit);
      next.set(p.id,{site:p.to,slot,since});
      return true;
    }
    for (const p of v.people) {
      if (p.arrive>v.tick) continue;
      const type=v.map.sites[p.to].type, offer=offers.get(type);
      if (!allowed(v,p,offer) || !v.built.includes(p.to)) continue;
      const slots=offer.slots(p), old=previous?.get(p.id);
      if (old && old.site===p.to && old.since>=p.arrive && slots.includes(old.slot) &&
          claim(p,old.slot,old.since)) continue;
      // A promised move lets seated neighbours finish without a new queue.
      if (p.until-v.tick>=3 && (!hasBench(v,p.to) || (p.arrive===v.tick && !moving(v,p.to)))) waiting.push({p,slots});
    }
    waiting.sort((a,b)=>a.p.arrive-b.p.arrive || a.p.id-b.p.id);
    for(const {p,slots} of waiting) for(const slot of slots) if(claim(p,slot,v.tick)) break;
    v.stations=next;
    for (const [site,mask] of taken) if (mask===3 && hasBench(v,site)) {
      const [a,b]=sitters(v,site);
      // A reservation may be interrupted before both visitors sit down.
      // Keep a single dated encounter per place, even after a bench moves.
      if (sim.interaction(a,v.tick).settle<1 || sim.interaction(b,v.tick).settle<1) continue;
      const visits=v.benchVisits??=[], index=visits.findIndex(row=>row[0]===site);
      const since=Math.max(next.get(a.id).since,next.get(b.id).since);
      if (index>=0 && visits[index][3]>=since) continue;
      visits[index<0?visits.length:index]=[site,a.id,b.id,v.tick];
    }
    if (v.benchMoves) for (const [i,id] of benches(v).entries()) {
      const destination=v.benchMoves?.[i];
      if (destination!=null && !taken.has(id)) {
        cancelMove(v,i);
        moveBench(v,destination,i);
      }
    }
    for (const p of v.people) if (p.join) {
      const a=sim.mentor(v,p);
      if (p.join!==a?.id || a.to!==a.job || sim.invited(v,p) || sim.invited(v,a)) delete p.join;
    }
  }
  function current(v,p) {
    const record=v.stations?.get(p.id);
    if(record && record.site===p.to && p.arrive<=v.tick && p.until>v.tick) return record;
  }
  function task(v,p,t=v.tick) {
    const claim=current(v,p);
    if(!claim) return;
    const {slot,since,site}=claim, type=v.map.sites[site].type;
    if (hasBench(v,site)) {
      const other=sim.person(v,p.withId);
      const partner=other && current(v,other)?.site===site?other:null;
      return {site,slot,since,type,partner,label:partner?'Sharing the bench with '+sim.name(partner):
        'Resting on the bench at '+v.map.sites[site].label};
    }
    const partner=slot===0?sim.mentor(v,p):sim.apprentice(v,p);
    const other=partner && current(v,partner);
    const paired=other?.site===site && other.slot!==slot && (p.job===site || partner.job===site) &&
      Math.min(p.until,partner.until)-Math.max(since,other.since)>=6;
    const start=paired ? Math.max(since,other.since) : since;
    const end=paired ? Math.min(p.until,partner.until) : p.until;
    const progress=Math.min(1,Math.max(0,(t-start-1.5)/(end-start-3 || 1)));
    const phase=!paired ? 'solo' : progress<0.34 ? 'show' : progress<0.65 ? 'copy' : 'pass';
    const pupil=p.job!==site && sim.mentor(v,p)?.job===site;
    let label=uses[type]?.[slot];
    if (paired) {
      const who=sim.name(partner);
      if (type==='Bakehouse') {
        label=phase==='show' ? (pupil?'Watching '+who+' knead':'Showing '+who+' how to knead') :
          phase==='copy' ? (pupil?'Kneading alongside ':'Checking the dough with ')+who :
          (pupil?'Taking the loaf from ':'Passing the loaf to ')+who;
      } else label=(pupil?'Learning from ':'Teaching ')+who+' · '+(label || sim.role(v,pupil?partner:p));
    } else if (pupil) label='Practising alone · '+(label || sim.role(v,sim.mentor(v,p)));
    return {site,slot,since,type,partner:paired?partner:null,start,end,progress,phase,pupil,label};
  }
  function crew(v,job) {
    return v.people.filter(p=>sim.repairing(v,p)===job).sort((a,b)=>a.arrive-b.arrive || a.id-b.id);
  }
  function repairRole(v,p,job) {
    const group=crew(v,job), index=group.indexOf(p), field=v.map.sites[p.to].type==='Field';
    const early=job[1]<5;
    const label=index===0 ? early?'Clearing debris':field?'Mending a broken fence':'Repairing the cottage' :
      index===1 ? early?'Carrying away debris':field?'Holding the fence rail':'Steadying the boards' :
      'Fetching timber';
    return {index,label,offset:index===0?0.51:index===1?-0.22:index%2? -0.94:1.21,
      brace:index===1 && !early};
  }
  const surfaces={Bakehouse:'bakehouse oven',Smithy:'forge',Weaver:'loom',Windmill:'millstone',
    Granary:'grain scales',Brewhouse:'mash tun',Stables:'anvil','The Stag Inn':'ale cask',Schoolhouse:'school desk'};
  // Record the first completed lesson of this succession. Keep the latest
  // pair per object in links. The local chronicle keeps older generations.
  function finishLessons(v) {
    for (const [a,b,site] of v.apprentices||[]) {
      const surface=surfaces[v.map.sites[site].type];
      if (!surface) continue;
      const pupil=sim.person(v,b), activity=task(v,pupil);
      if (activity?.partner?.id!==a || activity.site!==site || activity.end!==v.tick+1) continue;
      const book=v.lessons??=[];
      const index=book.findIndex(row=>row[0]===site);
      if (book[index]?.[1]===a && book[index][2]===b) continue;
      book[index<0?book.length:index]=[site,a,b,v.tick];
      sim.note(v,sim.name(activity.partner)+' taught '+sim.name(pupil)+' at the '+surface+' in '+
        v.map.sites[site].label+'.',a,site,b);
    }
  }
  function familiar(v,site) {
    return v.map.walks.includes(site) || v.map.rests.includes(site) || v.map.sites[site]?.type==='The Stag Inn';
  }
  function remember(v,p,q) {
    if (p.meeting!==0 || !familiar(v,p.to) || p.to!==q.to) return;
    const count=p.habit?.[0]===p.to ? p.habit[2] : 0;
    p.habit=[p.to,q.id,Math.min(9,count+1)];
  }
  const feeling=(p,q)=>p.links.find(([id])=>id===q?.id)?.[1]||0;
  function suggest(v,p,choices) {
    if (p.age<6 || p.wish || p.intent || p.join) return;
    const [site,id,times]=p.habit||[];
    if ((times>=2 || (times && hasBench(v,site))) && (!v.map.rests.includes(site) || (hasBench(v,site) && !moving(v,site))) && p.to!==site && (v.tick+p.id)%5===0) {
      const friend=sim.person(v,id);
      if (feeling(p,friend)>=0 && (!v.map.walks.includes(site) || !shelter(v))) {
        choices.push(site);
        if (friend?.to===site || p.trait===0) choices.push(site,site);
      }
    }
    if ((!v.bench && !v.secondBench) || hasBench(v,p.to) || shelter(v)) return;
    for(const [index,spot] of benches(v).entries()) {
      if (!spot || moving(v,spot)) continue;
      const enRoute=v.people.filter(q=>q.to===spot && q.until>v.tick);
      if (enRoute.length>=2 || enRoute.some(q=>feeling(p,q)<0 || feeling(q,p)<0)) continue;
      const score=1+(p.age>=55?3:0)+(p.trait===2 && !enRoute.length?2:0)+
        (enRoute.length && p.trait===0?4:0)+(enRoute.some(q=>feeling(p,q)>1 || q.id===id)?5:0);
      if ((v.tick+p.id*17+6*index)%12<score) choices.push(spot,spot);
    }
  }
  function shelter(v) {
    const sky=sim.forecast(v);
    return sky.active && (sky.wet || sky.snow || sky.extreme);
  }
  const suitable=(v,id)=>v.map.walks.includes(id) || v.map.rests.includes(id);
  const canPlace=(v,id)=>suitable(v,id) && !v.map.sites[id].retired && !hasBench(v,id) && !v.benchMoves?.includes(id);
  function cancelMove(v,index) {
    if (!v.benchMoves || (index!==0 && index!==1)) return;
    v.benchMoves[index]=null;
    if (!v.benchMoves.some(Boolean)) delete v.benchMoves;
  }
  function moveBench(v,id,index=0) {
    if (index!==0 && index!==1 || id!==null && !canPlace(v,id)) return false;
    if (occupied(v,benches(v)[index])) {
      if (id===null) return false;
      v.benchMoves??=[null,null];
      v.benchMoves[index]=id;
      return true;
    }
    cancelMove(v,index);
    if (index===0) v.bench=id;
    else v.secondBench=id;
    return true;
  }
  function company(v,p,q) {
    if (!hasBench(v,p.to)) return true;
    const seats=v.people.filter(r=>r!==p && r!==q && current(v,r)?.site===p.to);
    return !seats.length && p.age>=6 && q.age>=6 && feeling(p,q)>=0 && feeling(q,p)>=0;
  }
  function sitters(v,id) {
    return hasBench(v,id) ? v.people.filter(p=>current(v,p)?.site===id) : [];
  }
  function benchVisit(v,id) {
    return v.benchVisits?.find(row=>row[0]===id);
  }
  function occupied(v,id) {
    return hasBench(v,id) && v.people.some(p=>current(v,p)?.site===id);
  }
  // A change of home or trade can precede the next reservation pass.
  // Only write a claim that this exact snapshot could restore.
  function validSlot(v,p,slot) {
    const offer=offers.get(v.map.sites[p.to].type);
    return v.built.includes(p.to) && allowed(v,p,offer) && offer.slots(p).includes(slot);
  }
  function pack(v) {
    const slots=[];
    for (const p of v.people) {
      const r=current(v,p);
      if (r && r.since>=p.arrive && validSlot(v,p,r.slot)) slots.push([p.id,r.slot,r.since]);
    }
    const habits=v.people.filter(p=>p.habit).map(p=>[p.id,...p.habit]);
    return {slots,habits,bench:v.bench??null,secondBench:v.secondBench??null,
      moves:v.benchMoves,benchVisits:v.benchVisits,lessons:v.lessons||[],joins:v.people.filter(p=>p.join).map(p=>[p.id,p.join])};
  }
  function restore(v,data,check,int) {
    if (data===undefined) return reserve(v);
    check(data && Array.isArray(data.slots) && data.slots.length<=v.people.length);
    check(data.bench==null || suitable(v,data.bench));
    check(data.secondBench==null || (suitable(v,data.secondBench) && data.secondBench!==data.bench));
    v.secondBench=data.secondBench??null;
    v.bench=data.bench??null;
    if (data.moves!==undefined) {
      check(Array.isArray(data.moves) && data.moves.length===2);
      for (const [i,id] of data.moves.entries()) {
        if (id===null) continue;
        check(benches(v)[i]!=null && canPlace(v,id));
        v.benchMoves??=[null,null];
        v.benchMoves[i]=id;
      }
    }
    if (data.benchVisits!==undefined) {
      const visits=data.benchVisits;
      check(Array.isArray(visits) && visits.length<=v.map.rests.length+v.map.walks.length);
      const sites=new Set();
      for (const row of visits) {
        check(Array.isArray(row) && row.length===4);
        const [site,a,b,t]=row;
        check(suitable(v,site) && !sites.has(site) && a!==b &&
          int(a,v.next-1,1) && int(b,v.next-1,1) && int(t,v.tick));
        sites.add(site);
      }
      v.benchVisits=visits;
    }
    const habits=data.habits??[];
    check(Array.isArray(habits) && habits.length<=v.people.length);
    for(const row of habits) {
      check(Array.isArray(row) && row.length===4);
      const [id,site,friend,times]=row, p=sim.person(v,id);
      check(p && !p.habit && v.built.includes(site) && familiar(v,site) && id!==friend &&
        int(friend,v.next-1,1) && int(times,9,1));
      p.habit=[site,friend,times];
    }
    const lessons=data.lessons??[];
    check(Array.isArray(lessons) && lessons.length<=v.built.length);
    const seen=new Set();
    for(const row of lessons) {
      check(Array.isArray(row) && row.length===4);
      const [site,a,b,t]=row;
      check(v.built.includes(site) && surfaces[v.map.sites[site].type] && !seen.has(site) &&
        a!==b && int(a,v.next-1,1) && int(b,v.next-1,1) && int(t,v.tick));
      seen.add(site);
    }
    v.lessons=lessons;
    const joins=data.joins??[];
    check(Array.isArray(joins) && joins.length<=(v.apprentices?.length||0));
    for (const row of joins) {
      check(Array.isArray(row) && row.length===2);
      const p=sim.person(v,row[0]);
      check(p && !p.join && row[1]>0 && sim.mentor(v,p)?.id===row[1]);
      p.join=row[1];
    }
    const taken=new Set();
    v.stations=new Map();
    for (const row of data.slots) {
      check(Array.isArray(row) && row.length===3);
      const [id,slot,since]=row, p=sim.person(v,id);
      check(p && !v.stations.has(id) && int(slot,1) && int(since,v.tick,Math.max(0,p.arrive)));
      const site=p.to, key=site*2+slot;
      check(!taken.has(key) && validSlot(v,p,slot));
      taken.add(key);
      v.stations.set(id,{site,slot,since});
    }
  }
  return {uses,reserve,current,task,pack,restore,canJoin,join,booked,surfaces,finishLessons,crew,repairRole,
    remember,suggest,moveBench,cancelMove,canPlace,occupied,company,benches,hasBench,sitters,benchVisit};
}
if(typeof module!=='undefined') module.exports=activityBook;
