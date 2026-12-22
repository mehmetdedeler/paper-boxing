import {Vector3} from 'three'
import {type Effects3D,type Effect,type Rival} from '../contract'
import {motion,expression,down,sides,rebound,clamp} from './motion'
import {burst} from './particles'
import {knockout} from './knockout'
import {swing} from './swing'

function together(a:Effect,b:Effect):Effect{
  return {update(dt){const active=a.update(dt);return b.update(dt)||active},destroy(){a.destroy();b.destroy()}}
}
function bend(r:Rival,angle:number){
  r.offsets.hips.py-=(r.boxer.size.thigh+r.boxer.size.shin)*(1-Math.cos(angle))
  for(const side of sides){
    r.offsets[`hip${side}`].x-=angle
    r.offsets[`knee${side}`].x+=2*angle
    r.offsets[`ankle${side}`].x-=angle
  }
}

export const effects:Effects3D={
  swing,knockout,
  idle(r){
    const s={phase:0,breath:0}
    const {track,play}=motion(s)
    track('phase',[3600,Math.PI*8,'linear'])
    track('breath',[1540,1],[3600,0])
    const face=expression(r,0)
    return play(age=>{
      if(down.has(r)){face();return}
      const o=r.offsets
      bend(r,.13+.045*Math.cos(2*s.phase))
      const shift=.037*Math.sin(s.phase)
      o.hips.px+=shift
      for(const side of sides){
        o[`hip${side}`].z-=shift/.87
        o[`ankle${side}`].z+=shift/.87
      }
      o.chest.x-=.039*s.breath
      o.chest.py+=.009*s.breath
      o.head.z+=.031*Math.sin(s.phase-.54)
      o.neck.x+=.024*Math.cos(2*s.phase-.85)
      face(age%3600>3490?'blink':undefined)
    },()=>face(),'loop')
  },
  hit(r,c,{point,power,from,kind="straight",body=false}){
    // A straight punch pushes the head back. A hook turns it to the side. An uppercut lifts the chin. A body punch folds the body.
    const way={straight:{turn:.65,back:1.25,roll:.6,push:1.3},hook:{turn:1.6,back:.35,roll:1.9,push:.6},uppercut:{turn:.25,back:2.3,roll:.4,push:.8},overhand:{turn:1,back:-.9,roll:1.2,push:1.1}}[kind]
    const s={head:0,chest:0,legs:0}
    const {track,play}=motion(s)
    const stop=50+40*power
    track('head',[50,1,'outQuad'],[510,0,rebound])
    track('chest',[40,0],[116,1,'outQuad'],[558,0,rebound])
    track('legs',[70,0],[158,1],[595,0,rebound])
    const local=r.boxer.root.worldToLocal(point.clone())
    const high=body?0:clamp((local.y-1.12)/.45)
    const dir=Math.abs(local.x)>.04?-Math.sign(local.x):from==='left'?1:-1
    const face=expression(r,3)
    face('hit')
    c.freeze(stop)
    if(power>.7)c.cheer(power)
    return together(play(age=>{
      if(age>345)face()
      if(down.has(r))return
      const o=r.offsets,k=.32+.68*power
      o.head.y+=dir*s.head*k*(.14+.43*high)*way.turn
      o.neck.x-=s.head*k*.26*high*way.back
      o.head.z-=dir*.18*k*s.head*way.roll
      if(kind==="uppercut")o.hips.py+=.035*k*s.head*high
      o.spine.x+=(.57-.79*high)*s.chest*k
      o.chest.y+=dir*.24*s.chest*k*way.turn
      if(body&&kind==="hook")o.spine.z+=dir*.3*s.chest*k
      o.hips.pz-=.084*k*s.legs*way.push*(body?1.5:1)
      o.hips.px+=dir*.044*k*s.legs
      bend(r,.31*k*s.legs)
    },()=>face()),burst(c,point.clone(),'hit',power))
  },
  blocked(r,c,{point,power}){
    const s={slide:0}
    const {track,play}=motion(s)
    track('slide',[72,.03,'outQuad'],[330,0,rebound])
    return together(play(()=>{if(!down.has(r))r.offsets.hips.pz-=s.slide}),burst(c,point.clone(),'block',power))
  },
  damageUp(r,c,{level}){
    r.boxer.setDamage(level)
    const face=expression(r,2)
    face('tired')
    const s={step:0,lean:0,lift:0}
    const {track,play}=motion(s)
    track('step',[252,1],[390,1],[875,0])
    track('lean',[152,1],[720,0,rebound],[1180,0])
    track('lift',[155,1],[315,0],[535,0],[670,1],[875,0])
    return play(()=>{
      if(down.has(r))return
      const o=r.offsets
      o.hips.pz-=.13*s.step
      o.spine.z+=.18*s.lean
      o.chest.x+=.26*s.lean
      o.hipR.x+=.16*s.step-.36*s.lift
      o.kneeR.x+=.82*s.lift
      o.hipL.x-=.145*s.step
    },()=>face())
  },
  win(r,c){
    const face=expression(r,5)
    face('happy')
    const s={hop:0,crouch:0,chest:0}
    const {track,play}=motion(s)
    track('chest',[215,1],[2040,1],[2500,0])
    track('hop',[165,0],[386,.19,'outQuad'],[607,0,'inQuad'],[745,0],[935,.145,'outQuad'],[1125,0,'inQuad'])
    track('crouch',[104,.44],[165,0],[607,0],[677,.39],[745,0],[1125,0],[1210,.36],[1550,0,rebound])
    return together(play(()=>{
      if(down.has(r))return
      r.offsets.chest.x-=.19*s.chest
      r.offsets.hips.py+=s.hop
      bend(r,s.crouch)
    },()=>face()),burst(c,r.boxer.root.getWorldPosition(new Vector3()),'party',1))
  },
  hurt(c,{power,blocked,addCamera,kind="straight",body=false,from="left"}){
    const side=from==="left"?1:-1
    // The camera is my head, so it moves the same way: back, to the side, up, or down and forward for a body punch.
    const v=body?[0,-.075,-.02,-.05,0,.02*side]:kind==="hook"?[.045*side,-.02,.01,-.01,.11*side,.09*side]:kind==="uppercut"?[0,.03,.03,.12,0,.02*side]:[.01*side,-.02,.05,.06,.03*side,.02*side]
    const s={jolt:0}
    const {track,play}=motion(s)
    track('jolt',[44,power/(blocked?3:1),'outQuad'],[350,0,rebound])
    let last=0
    function apply(value:number){
      const d=value-last
      if(d)addCamera(v[0]*d,v[1]*d,v[2]*d,v[3]*d,v[4]*d,v[5]*d)
      last=value
    }
    return play(()=>apply(c.reducedMotion?0:s.jolt),()=>apply(0))
  }
}
