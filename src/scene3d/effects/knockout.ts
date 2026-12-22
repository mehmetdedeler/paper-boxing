import {Euler,Vector3} from 'three'
import {type JointName,type Effects3D} from '../contract'
import {motion,expression,down,sides} from './motion'
import {burst} from './particles'

export const knockout:Effects3D['knockout']=(r,c)=>{
  const s={snap:0,left:0,right:0,fall:0,twist:0,spread:0,drag:0,settle:0}
  const {track,play}=motion(s)
  track('snap',[65,1,'outQuad'],[410,1],[850,-.35],[1470,0])
  track('left',[410,0],[810,1],[1410,0])
  track('right',[545,0],[980,1],[1460,0])
  track('fall',[620,0],[1020,.23],[1510,1,'inQuad'],[1640,.91,'outQuad'],[1800,1,'inQuad'])
  track('twist',[420,0],[1050,1],[1510,-.045],[2020,0])
  track('spread',[360,0],[990,1],[1510,.75],[1780,.91],[2350,.82])
  track('drag',[380,0],[920,-.48],[1380,.38],[1510,0],[1650,.19],[1840,0])
  track('settle',[1510,0],[2600,1])
  // The driver solves a stance even with tracking off. Recover its base
  // angles from the preceding pose minus our preceding contribution.
  const previous=new Map<JointName,Vector3>()
  const driven=r.boxer.joints.kneeL.rotation.x!==0
  let lastHeight=0
  down.add(r)
  r.setLive(false)
  const face=expression(r,10)
  face('hit')
  let dust:ReturnType<typeof burst>|undefined
  const zoom=c.camera.zoom
  let last=1510
  let faceFrozen=false
  return play(age=>{
    if(age>=65 && !faceFrozen){c.freeze(270);faceFrozen=true}
    if(age>=310)face('out')
    const o=r.offsets, f=s.fall
    const tilt=-Math.PI/2*f
    const height=r.boxer.size.rest.hips[1]-.135*(s.left+s.right)-.815*f
    const baseY=driven?r.boxer.joints.hips.position.y-lastHeight:r.boxer.size.rest.hips[1]
    lastHeight=height-baseY
    o.hips.py+=lastHeight
    o.hips.px+=.05*s.twist
    o.hips.pz+=.15*f
    // Turn around world up before pitching back. Offsets use XYZ.
    const turn=new Euler(tilt,1.134*f,0,'YXZ').reorder('XYZ')
    o.hips.x+=turn.x
    o.hips.y+=turn.y
    o.hips.z+=turn.z
    if(c.camera.zoom!==zoom*(1-.29*f)){
      c.camera.zoom=zoom*(1-.29*f)
      c.camera.updateProjectionMatrix()
    }
    o.head.y-=.39*f
    o.head.x+=.42*f
    o.spine.y+=.42*s.twist
    o.spine.x+=.23*s.left-.09*s.snap
    o.neck.x-=.55*s.snap+.025*s.settle
    o.head.z+=.23*s.twist
    for(const side of sides){
      if(driven){
        for(const part of ['hip','knee','ankle','shoulder','elbow','wrist'] as const){
          const name=`${part}${side}` as const
          const prev=previous.get(name)??new Vector3()
          const rot=r.boxer.joints[name].rotation
          const weight=part==='shoulder'||part==='elbow'||part==='wrist'?Math.min(1,age/700):Math.min(1,age/420)
          for(const axis of ['x','y','z'] as const){
            o[name][axis]-=(rot[axis]-prev[axis])*weight
          }
          previous.set(name,prev)
        }
      }
      const sign=side==='L'?1:-1
      const bend=.85*(sign===1?s.left:s.right)+.66*f*(sign===1?1:0)
      const foot=r.boxer.size.ankleY+.01+.04*Math.sin(Math.PI*f)
      const angle=Math.acos(Math.min(1,(height-foot)/((r.boxer.size.thigh+r.boxer.size.shin)*Math.cos(bend))))
      o[`hip${side}`].x+=-angle-bend-tilt
      o[`knee${side}`].x+=2*bend
      o[`ankle${side}`].x+=(angle-bend)*(1-f)
      o[`shoulder${side}`].z+=sign*s.spread
      o[`shoulder${side}`].x+=s.drag*.64+.22*f*f*f
      o[`elbow${side}`].x-=.47*(1-f)+.09*f
      if(side==='L'){
        const fold=f*f
        o.shoulderL.z-=.55*fold
        o.shoulderL.x-=.54*fold
        o.elbowL.z-=2.39*fold
        o.elbowL.x+=1.04*fold
      }
      o[`wrist${side}`].z+=sign*.18*s.settle
    }
    for(const [name,v] of previous){
      const {x,y,z}=o[name]
      v.set(x,y,z)
    }
    if(age>=1510){
      if(!dust){
        c.cheer(1)
        if(!c.reducedMotion)c.shake(.047,310)
        const p=r.boxer.root.localToWorld(new Vector3(-.28,0,.02))
        dust=burst(c,p,'dust',1)
      }
      dust.update(age-last)
      last=age
    }
  },()=>{
    c.camera.zoom=zoom
    c.camera.updateProjectionMatrix()
    dust?.destroy();down.delete(r);face();r.setLive(true)},'hold')
}
