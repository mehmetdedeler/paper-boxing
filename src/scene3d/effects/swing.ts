import * as T from 'three'
import {BODY,type Effects3D} from '../contract'
import {motion} from './motion'

export const swing:Effects3D['swing']=(glove,c,{power})=>{
  const sample=()=>glove.localToWorld(new T.Vector3(0,-BODY.gloveCenter,0))
  let root=glove
  while(root.parent && root.parent!==c.scene)root=root.parent
  const own=root.getWorldDirection(new T.Vector3()).dot(c.camera.getWorldDirection(new T.Vector3()))>0
  const path=[sample()]
  const geometry=new T.PlaneGeometry(1,1,16,4)
  const position=geometry.attributes.position
  const material=new T.MeshBasicMaterial({color:0xf4e9d8,transparent:true,depthWrite:false,side:T.DoubleSide})
  const colors=new T.Float32BufferAttribute(new Float32Array(position.count*4),4)
  geometry.setAttribute('color',colors)
  material.vertexColors=true
  material.forceSinglePass=true
  const ribbon=new T.Mesh(geometry,material)
  ribbon.frustumCulled=false
  const s={opacity:0}
  const {track,play}=motion(s)
  track('opacity',[45,.09],[105,.07],[200,0])
  let distance=0
  return play(()=>{
    const point=sample()
    if(point.distanceTo(path[path.length-1])>.001){
      distance+=point.distanceTo(path[path.length-1])
      path.push(point)
    }
    if(distance<.08)return
    if(!ribbon.parent)c.scene.add(ribbon)
    const curve=new T.CatmullRomCurve3(path)
    for(let i=0;i<=16;i++){
      const u=i/16,p=curve.getPoint(u)
      const normal=curve.getTangent(u).cross(c.camera.position.clone().sub(p)).normalize()
      const taper=i===16?0:Math.sin(Math.PI*u)
      normal.multiplyScalar((own?.009:.018+.012*power)*taper)
      for(let j=0;j<=4;j++){
        const k=i+17*j,v=1-j/2
        colors.setXYZW(k,1,1,1,taper*taper*(1-Math.abs(v))**2)
        position.setXYZ(k,p.x+normal.x*v,p.y+normal.y*v,p.z+normal.z*v)
      }
    }
    colors.needsUpdate=true
    position.needsUpdate=true
    material.opacity=s.opacity
  },()=>{ribbon.removeFromParent();geometry.dispose();material.dispose()})
}
