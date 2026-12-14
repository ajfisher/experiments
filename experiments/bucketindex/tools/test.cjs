const assert=require('node:assert/strict'),S=require('../src/study.js'),{create}=require('../server/index.cjs');
const {once}=require('node:events');
(async()=>{
  const ticks=[0,67,151,252,325,395,459,544];
  for(const [i,n] of ticks.entries()){assert.equal(S.stage(n),i);if(i)assert.equal(S.stage(n-1),i-1)}
  const server=create(':memory:');server.listen(0,'127.0.0.1');await once(server,'listening');
  try{
    const url='http://127.0.0.1:'+server.address().port+'/bucketindex/api/results';
    const post=(tick,id='a')=>fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({tick,id:id.repeat(32)})});
    const first=await(await fetch(url)).json();
    assert.equal(S.summarise(first.counts,500).median,null);
    for(const n of [-1,3.5,'4',545,null])assert.equal((await post(n)).status,400);
    assert.equal((await(await post(544)).json()).added,true);
    assert.equal((await(await post(89)).json()).added,false);
    for(const [i,val] of [23,23,511].entries())await post(val,String(i));
    const stats=S.summarise((await(await fetch(url)).json()).counts,511);
    assert.deepEqual(stats,{n:4,converts:3,bins:[2,0,0,0,0,0,1,1],median:23,earlier:2});
    console.log('Passed reveal boundaries, validation, repeat votes, ties, median and non-conversion');
  }finally{server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
