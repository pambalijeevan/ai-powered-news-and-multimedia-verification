// One source of truth for active navigation. Hash is honored on direct links,
// while settled scroll position updates the highlight during manual navigation.
export function navFromHash(hash){return hash==='#method'?'method':'analyze'}
export function navFromScroll({methodTop,viewportHeight,scrollY,documentHeight}){
  const nearBottom=scrollY>0&&scrollY+viewportHeight>=documentHeight-8;
  return methodTop<=Math.min(viewportHeight*.42,260)||nearBottom?'method':'analyze';
}
