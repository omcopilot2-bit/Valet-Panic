// Stable collection IDs keep discoveries from previous releases.
export const fleet = [
  {id:'comet', name:'Comet GT', icon:'🏎️', file:'race.glb', length:2.85, paint:8, color:0xff612b, tip:'Faster launch and top speed', speed:1.18},
  {id:'sundae', name:'Sunday Scoop', icon:'🍦', file:'delivery.glb', length:3.38, paint:10, color:0xff98ce, tip:'Wide turns · double clean tips',steer:.91},
  {id:'bee', name:'Bumble Tractor', icon:'🐝', file:'tractor.glb', length:2.65, paint:0, color:0xffce18, tip:'Slow pull · turns 25% tighter', steer:1.25,speed:.84},
  {id:'ghost', name:'Moon Phantom', icon:'👻', file:'race-future.glb', length:2.85, paint:7, color:0x65ffe6, tip:'Extra grip on turns, even in rain'},
  {id:'royal', name:'Crown Limousine', icon:'👑', file:'limousine.glb', length:4.2, paint:5, color:0x211a34, tip:'Long wheelbase · perfect park +50',steer:.76,speed:.91},
  {id:'rescue', name:'Engine 06', icon:'🚒', file:'firetruck.glb', length:3.76, paint:2, color:0xff4643, tip:'Heavy engine · brake early',steer:.84,speed:.86,coast:.974},
  {id:'hauler', name:'Trail Boss', icon:'🛻', file:'truck.glb', length:3.25, paint:1, color:0x54dbc5, tip:'Long bed · watch your tail',steer:.92}
];
export const specialFor = (shift, index) => fleet[(shift-1+index)%fleet.length];
