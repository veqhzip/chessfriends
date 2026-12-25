import { Chess } from '../js/lib/chess.js';
import { OPENINGS, lineMoves } from '../js/chess/openings.js';
let ok=true;
for (const o of OPENINGS){
  const answers=new Map();
  for (const v of o.variants){
    const c=new Chess(); const mv=lineMoves(v.line);
    if(o.id!=='londres'&&!v.line.startsWith(o.base)) {console.log('BASE MISMATCH',v.id); ok=false;}
    for (const [i,m] of mv.entries()){
      const fen=c.fen().split(' ').slice(0,4).join(' ');
      const turn=c.turn();
      try{ c.move(m);}catch(e){console.log('ILLEGAL',v.id,i,m); ok=false; break;}
      if(turn===o.color){ if(answers.has(fen)&&answers.get(fen)!==m){console.log('CONFLICT',o.id,v.id,m,answers.get(fen)); ok=false;} answers.set(fen,m);}
    }
    // line must end with user's move
    const last=mv.length%2===1?'w':'b';
    if(last!==o.color) console.log('ends with bot move',v.id);
  }
}
console.log(ok?'ALL OK':'ERRORS');
if (!ok) process.exit(1);
