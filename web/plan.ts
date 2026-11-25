export type Rect=[number,number,number,number];
type Opening=[number,number,'door'|'window'|'terrace'];
type Wall={rect:Rect;axis:'x'|'z';openings?:Opening[]};
export const unit=.3048/19.43;
export const height=2.76;
export const worldX=(x:number)=>(x-456)*unit;
export const worldZ=(z:number)=>(z-300)*unit;
export const planX=(x:number)=>x/unit+456;
export const planZ=(z:number)=>z/unit+300;
const walls:Wall[]=[
  {rect:[172,75,649,83],axis:'x'},
  {rect:[172,520,757,528],axis:'x',openings:[[176,327,'window'],[383,486,'window']]},
  {rect:[172,83,179,520],axis:'z',openings:[[92,209,'window'],[265,391,'terrace'],[401,502,'window']]},
  {rect:[642,83,650,264],axis:'z'},
  {rect:[650,180,757,189],axis:'x'},
  {rect:[750,189,757,520],axis:'z',openings:[[278,334,'door'],[391,489,'window']]},
  {rect:[520,83,535,263],axis:'z'},
  {rect:[535,256,642,264],axis:'x',openings:[[582,635,'door']]},
  {rect:[516,341,525,520],axis:'z'},
  {rect:[525,341,750,349],axis:'x',openings:[[536,591,'door']]}
];
export const rooms=[
  {name:'Living & dining',x:538,z:302,aimX:200,aimZ:342,labelX:352,labelZ:292},
  {name:'Balcony',x:112,z:324,aimX:31,aimZ:322,labelX:105,labelZ:333},
  {name:'Kitchen',x:387,z:221,aimX:461,aimZ:106,labelX:458,labelZ:153},
  {name:'Bedroom',x:601,z:368,aimX:662,aimZ:462,labelX:648,labelZ:433},
  {name:'Bathroom',x:608,z:230,aimX:580,aimZ:118,labelX:589,labelZ:177},
  {name:'Entry',x:718,z:303,aimX:291,aimZ:312,labelX:681,labelZ:299},
];
export function splitWalls(){
  return walls.flatMap(({rect,axis,openings=[]})=>{
    const [l,t,r,b]=rect;
    let start=axis==='x'?l:t;
    const stop=axis==='x'?r:b;
    const pieces:{rect:Rect;axis:Wall['axis'];kind:'solid'|Opening[2]}[]=[];
    const segment=(a:number,c:number,kind:typeof pieces[number]['kind'])=>{
      const rect:Rect=axis==='x'?[a,t,c,b]:[l,a,r,c];
      pieces.push({rect,axis,kind});
    };
    for(const [a,c,kind] of openings){
      if(a>start)segment(start,a,'solid');
      segment(a,c,kind);
      start=c;
    }
    if(start<stop)segment(start,stop,'solid');
    return pieces;
  });
}
export function roomAt(x:number,z:number){
  if(x<172)return 'Balcony';
  if(x>525&&z>347)return 'Bedroom';
  if(x>535&&x<644&&z<258)return 'Bathroom';
  if(x>555)return 'Entry';
  if(z<225&&x>337)return 'Kitchen';
  return 'Living & dining';
}
export const furniture:Rect[]=[
  [212,125,302,246],
  [202,127,222,159],[202,169,222,201],[202,209,222,239],
  [293,127,322,159],[293,169,322,201],[293,209,322,239],
  [286,429,454,509],[303,380,375,427],
  [234,385,280,434],[306,323,351,365],[365,323,410,365],
  [492,371,517,479],[188,464,228,512],
  [88,433,141,494],[49,218,91,266],[49,306,75,361],
  [347,83,520,122],[481,122,520,256],
  [595,385,710,518],[527,413,560,519],
  [536,84,589,145],[537,151,572,188],[537,196,573,254],
  [670,193,742,231]
];
export const guide=[
  {t:0,p:[718,301,1.59],aim:[277,310,1.32]},
  {t:2.35,p:[518,304,1.59],aim:[181,320,1.29]},
  {t:4.20,p:[338,298,1.58],aim:[116,333,1.34]},
  {t:6.1,p:[225,305,1.58],aim:[41,331,1.40]},
  {t:8,p:[150,319,1.58],aim:[32,383,1.45]},
  {t:9.55,p:[114,331,1.58],aim:[96,453,1.42]},
  {t:11.7,p:[103,333,1.58],aim:[384,346,1.34]},
];
