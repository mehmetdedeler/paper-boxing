import * as T from 'three'
import type {FightContext} from '../contract'
import {motion,clamp} from './motion'

function pool(){
  const mesh=new T.InstancedMesh(new T.IcosahedronGeometry(1,1),new T.MeshStandardMaterial({roughness:.48}),160)
  mesh.frustumCulled=false
  mesh.count=0
  const free=Array.from({length:160},(_,i)=>159-i)
  return {mesh,free,users:0}
}
const pools=new WeakMap<T.Scene,ReturnType<typeof pool>>()
type Kind='hit'|'block'|'dust'|'party'
const colors=[0xf5b82e,0xf4e9d8,0xe4432d,0x12908e]

/** A soft flash of light where the glove lands. */
function glow(){
  return new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({transparent:true,depthWrite:false,depthTest:false,blending:T.AdditiveBlending,
    vertexShader:'varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec2 v;void main(){float d=length(v);gl_FragColor=vec4(1.,.9,.75,.55*exp(-5.*d*d)*(1.-smoothstep(.8,1.,d)));}'}))
}

export function burst(c:FightContext,p:T.Vector3,kind:Kind,power:number){
  const party=kind==='party', dust=kind==='dust', block=kind==='block'
  const size=block?.48:power<.35?.68:power>.7?1.32:1
  const count=party?96:dust?32:block?8:Math.round(14+34*power)
  const batch=pools.get(c.scene)??pool()
  const {mesh,free}=batch
  if(!batch.users++){pools.set(c.scene,batch);c.scene.add(mesh)}
  const ids=free.splice(-Math.floor(count/(c.reducedMotion?2:1)))
  const obj=new T.Object3D()
  const ring=!dust?null:new T.Mesh(new T.RingGeometry(.93,1,48),
    new T.MeshBasicMaterial({color:colors[1],transparent:true,side:T.DoubleSide,depthWrite:false}))
  const flash=kind==='hit'||block?glow():null
  for(const m of [ring,flash])if(m){
    m.position.copy(p)
    m.quaternion.copy(c.camera.getWorldQuaternion(new T.Quaternion()))
    if(dust){m.rotation.set(-Math.PI/2,0,0);m.position.y=.009}
    m.visible=false
    c.scene.add(m)
  }
  const end=party?2500:dust?690:420
  const s={pop:0,wave:0,time:0}
  const {track,play}=motion(s)
  track('pop',[42,1,'outQuad'],[78,.92],[180,0,'inQuad'])
  track('wave',[dust?560:160,1,'outQuad'])
  track('time',[end,end/1000,'linear'])
  ids.forEach((id,i)=>{
    mesh.setColorAt(id,new T.Color(dust?colors[1]:party?colors[i%4]:block?0xb9b2a6:0xd9ecf5))
    mesh.count=Math.max(mesh.count,id+1)
    mesh.setMatrixAt(id,new T.Matrix4().makeScale(0,0,0))
  })
  if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
  return play(age=>{
    if(flash){
      flash.visible=age<180
      flash.scale.setScalar(.2*size*s.pop)
      
    }
    if(ring){
      ring.visible=age<(dust?560:160)
      ring.scale.setScalar((dust?.98:block?.28:.17*size)*s.wave)
      ring.material.opacity=dust?1-s.wave:clamp((160-age)/110)*.92
    }
    ids.forEach((id,i)=>{
      const a=i*2.39996, u=(i*37%101)/101
      const t=Math.max(0,s.time-(party?u*1.34:0))
      const radius=(party?.026:dust?.03:.0042)*(.55+.45*u)*clamp((end-age)/220)
      const d=(dust?1.7:2.8*size)*t*(.58+u*.42)
      if(party){
        obj.position.set(p.x+1.65*Math.sin(a)+.1*Math.cos(8*t+a),3.05-2.85*t,p.z+.52*Math.cos(a))
        obj.scale.set(radius,.45*radius,.09*radius)
      }else if(dust){
        obj.position.set(p.x+d*Math.cos(a),radius*.55,p.z+d*Math.sin(a))
        obj.scale.set(radius*1.6,radius*.6,radius)
      }else{
        const travel=(1-(1-t/.42)**2)*(.62+.38*u)*Math.min(1,size)
        obj.position.set(.72*Math.cos(a),.36*Math.sin(a),.12*(u-.5))
          .multiplyScalar(travel).add(p)
        obj.position.y-=.8*t*t
        obj.scale.set(radius,.42*radius,.28*radius)
      }
      obj.rotation.set(a+t*7,t*4,a+t*6)
      obj.updateMatrix()
      mesh.setMatrixAt(id,obj.matrix)
    })
    mesh.instanceMatrix.needsUpdate=true
  },()=>{
    for(const m of [ring,flash])if(m){m.removeFromParent();m.geometry.dispose();m.material.dispose()}
    obj.scale.setScalar(0);obj.updateMatrix()
    for(const id of ids)mesh.setMatrixAt(id,obj.matrix)
    mesh.instanceMatrix.needsUpdate=true
    free.push(...ids)
    if(!--batch.users){
      pools.delete(c.scene)
      mesh.removeFromParent();mesh.dispose();mesh.geometry.dispose();mesh.material.dispose()
    }
  })
}
