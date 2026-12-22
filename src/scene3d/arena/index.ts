import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { MakeRing } from '../contract'

/** The main light over the ring. */
const KEY=78
let assets: T.Group[] | undefined
let loading: Promise<void> | undefined
export function loadArena(): Promise<void> {
  const loader = new GLTFLoader()
  return loading ??= Promise.all(['arena','crowd'].map(async name =>
    (await loader.loadAsync('/models/v3/'+name+'.glb')).scene
  )).then(groups => { assets = groups }).catch(error => { loading = undefined; throw error })
}

function studio(renderer:T.WebGLRenderer) {
  const room = new T.Scene()
  room.background = new T.Color(0x030509)
  const cube = new T.BoxGeometry()
  const panels = [[0,5,0,6,.1,4,4],[0,4,4,4,.1,2,2],[-4,2,-2,.1,4,1,3],[4,2,-2,.1,4,1,3],[0,-2,0,15,.1,15,.018]].map(
    ([x,y,z,w,h,d,intensity]) => {
      const panel = new T.Mesh(cube,new T.MeshBasicMaterial({color:new T.Color(x?0xbadfff:0xfff7ef).multiplyScalar(intensity)}))
      panel.position.set(x,y,z)
      panel.scale.set(w,h,d)
      room.add(panel)
      return panel
    })
  const generator = new T.PMREMGenerator(renderer)
  const env = generator.fromScene(room,.04)
  generator.dispose()
  cube.dispose()
  panels.forEach(p=>p.material.dispose())
  return env
}

export const createRing: MakeRing = (scene, renderer) => {
  if (!assets) throw Error('Await loadArena() before creating the ring')
  const previous = {background:scene.background, fog:scene.fog, environment:scene.environment, environmentIntensity:scene.environmentIntensity}
  const {toneMapping,toneMappingExposure} = renderer
  const {enabled,type} = renderer.shadowMap
  const env = studio(renderer)
  scene.environment = env.texture
  scene.environmentIntensity = .5
  scene.background = new T.Color(0x02040a)
  scene.fog = new T.FogExp2(0x040919,.092)
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const root = new T.Group()
  const time = {value:0}, excitement = {value:0}
  const materials: T.Material[] = []
  const instances: T.InstancedMesh[] = []
  const lamps:T.MeshStandardMaterial[] = []
  function finish(source:T.MeshStandardMaterial, fan:boolean) {
    const m = source.clone()
    materials.push(m)
    const screen = m.name==='led'
    const lamp = m.name==='lamp'
    if(lamp) lamps.push(m)
    if(screen) m.emissiveIntensity=1.6
    if(m.roughnessMap) m.aoMap=m.roughnessMap
    m.customProgramCacheKey=()=>[fan,screen,lamp].join('/')
    m.onBeforeCompile = shader=>{
      Object.assign(shader.uniforms,{time,excitement})
      const header='uniform float time, excitement; varying vec3 localPos;\n'
      shader.vertexShader=header+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        localPos=position;
        ${fan?`
        float phase=dot(instanceMatrix[3].xz,vec2(18.71,7.23));
        float weight=smoothstep(.42,1.45,position.y);
        transformed.x+=weight*(.035+.105*excitement)*sin(time*2.1+phase);
        transformed.y+=weight*excitement*.19*abs(sin(time*7.+phase));
        `:''}`)
      shader.fragmentShader=header+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        ${screen||lamp?'totalEmissiveRadiance*=vColor.rgb;':''}
        ${screen?`
          float wave=sin((localPos.x+localPos.z)*3.+localPos.y*4.-time*2.);
          totalEmissiveRadiance+=vec3(.04,.22,.43)*pow(.5+.5*wave,8.)*(.7+.3*sin(localPos.y*160.));
        `:''}`)
    }
    return m
  }
  const hall=assets[0].clone()
  hall.traverse(o=>{
    if(o instanceof T.Mesh){
      o.material=finish(o.material,false)
      o.receiveShadow=true
    }
  })
  root.add(hall)
  const seats:T.Matrix4[][]=[[],[],[]]
  const sparks:number[]=[]
  const dummy=new T.Object3D()
  for(let side=0;side<4;side++) for(let row=0;row<4;row++) for(let k=0;k<12;k++){
    const angle=side*Math.PI/2, d=5.8+row*1.3, t=(k-5.5)*d/6.2
    dummy.position.set(t*Math.cos(angle)-d*Math.sin(angle),-1+row*.54,-.6-d*Math.cos(angle)-t*Math.sin(angle))
    dummy.rotation.y=angle+Math.atan(t/d)+Math.random()*.32-.16
    dummy.scale.setScalar(.93+Math.random()*.15)
    dummy.updateMatrix()
    const id=Math.random()<.7?0:Math.random()<.35?1:2
    seats[id].push(dummy.matrix.clone())
    sparks.push(dummy.position.x+.46*Math.sin(angle),dummy.position.y+1.24,dummy.position.z+.46*Math.cos(angle))
  }
  for(let id=0;id<3;id++){
    assets[1].getObjectByName('fan'+id)!.traverse(o=>{
      if(!(o instanceof T.Mesh)) return
      const fans=new T.InstancedMesh(o.geometry,finish(o.material,true),seats[id].length)
      seats[id].forEach((mat,i)=>{
        fans.setMatrixAt(i,mat)
        fans.setColorAt(i,new T.Color().setScalar(.8+Math.random()*.8))
      })
      instances.push(fans)
      root.add(fans)
    })
  }
  const key=new T.SpotLight(0xfff3e6,KEY,12,.8,.6,2)
  key.position.set(-1.3,4.7,.35)
  key.target.position.set(0,.65,-.95)
  key.castShadow=true
  key.shadow.mapSize.set(2048,2048)
  Object.assign(key.shadow.camera,{near:2,far:9})
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.radius=3
  key.shadow.normalBias=.009
  root.add(key,key.target)
  for(const [x,y,z,color,power] of [[-2,3,-3,0x9acfff,29],[2,3,-3,0xffbf89,21]]){
    const light=new T.PointLight(color,power,7)
    light.position.set(x,y,z)
    root.add(light)
  }
  // A narrow light for the face of the rival. It passes over my own gloves.
  const front=new T.SpotLight(0xfff1e2,8,6,.2,.7,2)
  front.position.set(.25,2.35,1.3)
  front.target.position.set(0,1.62,-1.1)
  root.add(front,front.target,new T.HemisphereLight(0xa9c0e8,0x23262e,.5))
  const beam=new T.CylinderGeometry(.12,1.25,5.7,12,1,true)
  const mist=new T.ShaderMaterial({
    blending:T.AdditiveBlending,transparent:true,depthWrite:false,
    vertexShader:`varying vec2 v; void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 v; void main(){gl_FragColor=vec4(.61,.77,1.,.045*v.y*v.y);}`
  })
  for(const x of [-1,1]) for(const z of [-1,1]){
    const cone=new T.Mesh(beam,mist)
    const axis=new T.Vector3(x*2,4.7,z*2)
    cone.position.copy(axis).multiplyScalar(.5).add(new T.Vector3(x,.1,z*1.55-.6))
    cone.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),axis.normalize())
    root.add(cone)
  }
  const flashes=new T.BufferGeometry()
  flashes.setAttribute('position',new T.Float32BufferAttribute(sparks,3))
  const flash=new T.ShaderMaterial({
    uniforms:{time,excitement},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`uniform float time,excitement; void main(){
      vec4 p=modelViewMatrix*vec4(position,1.);
      gl_Position=projectionMatrix*p;
      float seed=dot(position,vec3(73.1,31.2,9.7));
      gl_PointSize=fract(sin(seed+floor(time*12.))*4312.)<.025*excitement?240./(-p.z):0.;
    }`,
    fragmentShader:`void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(.72,.89,1.,exp(-12.*d));}`
  })
  const points=new T.Points(flashes,flash)
  points.visible=false
  root.add(points)
  return {root,
    cheer(power){excitement.value=Math.max(excitement.value,Math.min(power,1))},
    update(dt){
      time.value+=dt*.001
      excitement.value*=Math.exp(-dt*.0018)
      points.visible=excitement.value>.02
      const pulse=excitement.value*(1+Math.sin(time.value*14))
      key.intensity=KEY+8*pulse
      lamps.forEach(m=>m.emissiveIntensity=6+4*pulse)
    },
    dispose(){
      root.removeFromParent()
      Object.assign(scene,previous)
      Object.assign(renderer,{toneMapping,toneMappingExposure})
      Object.assign(renderer.shadowMap,{enabled,type})
      instances.forEach(i=>i.dispose())
      materials.forEach(m=>m.dispose())
      key.shadow.dispose()
      env.dispose()
      beam.dispose()
      mist.dispose()
      flashes.dispose()
      flash.dispose()
    }}
}
