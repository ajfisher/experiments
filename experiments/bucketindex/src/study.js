// First spoken introduction of each feature, rounded to the nearest tenth.
const Study=(()=>{
  const length=544;
  const stages=[
    [0,'Introduction','Early adopter','You were in before he even got to the features. You may already own a shed.'],
    [67,'Built-in dustpan','Dustpan maximalist','You thought about that little line of dirt the dustpan leaves behind. It was all over.'],
    [151,'Integrated paint tray','Latent renovator','A nine-inch roller fits all the way to the bottom. You have mentally repainted the hallway.'],
    [252,'Pour spout','Pour spout enthusiast','You saw a clean pour and briefly imagined a world in which everything worked this well.'],
    [325,'Bottom grip','Reluctant pragmatist','You held out until he gave your fingertips somewhere comfortable to go. Fair enough.'],
    [395,'Measurement markings','Committed measurer','You were doing fine until it transpired that you could read the measurements from both sides.'],
    [459,'Non-vacuum stacking','Vacuum lock survivor','You remembered the two buckets in the garage. They’re still together.'],
    [544,'No conversion','Clinically resistant','You watched the entire demonstration without wanting the bucket. We will need to repeat the study with a really good ladder.']
  ];
  const stage=t=>stages.findLastIndex(s=>s[0]<=t);
  const time=t=>'00:'+String(Math.floor(t/10)).padStart(2,'0')+'.'+t%10;
  const valid=t=>Number.isInteger(t)&&t>=0&&t<=length;
  function summarise(counts,at){
    let n=0,earlier=0;
    const bins=stages.map(()=>0);
    counts.forEach((count,t)=>{bins[stage(t)]+=count;n+=count;if(t<at)earlier+=count});
    const converts=n-bins[7];
    let cumulative=0;
    const median=converts?counts.findIndex(v=>(cumulative+=v)>=Math.ceil(converts/2)):null;
    return {n,converts,bins,median,earlier};
  }
  return {length,stages,stage,time,valid,summarise};
})();
if(typeof module!=='undefined')module.exports=Study;
