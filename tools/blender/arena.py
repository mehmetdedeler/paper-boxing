import bpy as b,numpy as np,random,os
from PIL import Image,ImageFilter
from math import *
from mathutils import Vector as V
b.ops.wm.read_factory_settings(use_empty=True)
s=b.context.scene
random.seed(7)
rng=np.random.default_rng(2)
N=1024
y,x=np.mgrid[-1:1:complex(N),-1:1:complex(N)]
r=np.hypot(x,y)
def noise(n):return np.asarray(Image.fromarray(rng.normal(size=(n,n)).astype('f')).resize((N,N),Image.Resampling.BICUBIC))
def tex(name,a):
 p='/private/tmp/arena'+name+'.jpg'
 Image.fromarray(np.clip(a,0,255).astype('uint8')).save(p,quality=93)
 return b.data.images.load(p)
h=noise(512)+np.sin(x*1300)*np.cos(y*1300)
dy,dx=np.gradient(h)
normal=tex('normal',np.stack([128+22*dx,128-22*dy,245+0*x],2))
def mat(name,emit=0):
 m=b.data.materials.new(name);m.use_nodes=True;t=m.node_tree;p=t.nodes.get('Principled BSDF')
 def link(a,k):t.links.new(a,p.inputs[k])
 col=t.nodes.new('ShaderNodeVertexColor').outputs[0]
 def img(i):
  a=t.nodes.new('ShaderNodeTexImage');a.image=i;return a.outputs[0]
 if name=='canvas':
  a=(1-.46*r**2)* (1-.18*np.exp(-((np.maximum(abs(x),abs(y))-.86)/.015)**2))
  c=(a*170-14*np.maximum(noise(42)-1,0)+noise(16)*4+h*5+noise(180)*4)
  mask=(abs(r-.29)<.007)|(abs(r-.264)<.002)|((abs(x)+abs(y)<.22)&(abs(x)+abs(y)>.11)&(abs(x-y)>.03))
  col=img(tex('cloth',c[:,:,None]*np.where(mask[:,:,None],[.45,.57,.68],[.65,.79,.93])))
 if name in ['canvas','wrap','pad']:
  normal.colorspace_settings.name='Non-Color';q=t.nodes.new('ShaderNodeNormalMap');t.links.new(img(normal),q.inputs[1]);link(q.outputs[0],'Normal')
  orm=tex(name,np.stack([246-6*abs(h), (115 if name=='pad' else 193)+12*h,x*0],2));orm.colorspace_settings.name='Non-Color'
  z=t.nodes.new('ShaderNodeSeparateColor');t.links.new(img(orm),z.inputs[0]);link(z.outputs[1],'Roughness');link(z.outputs[2],'Metallic')
 link(col,'Base Color')
 if emit:link(col,'Emission Color');p.inputs['Emission Strength'].default_value=emit
 return m
M=[mat('house'),mat('canvas'),mat('wrap'),mat('pad'),mat('lamp',9),mat('led',2)]
A=[];F=[];C=[];U=[];I=[]
angle=0
def face(v,c,i,uv=None):
 F.append(list(range(len(A),len(A)+len(v))));I.append(i)
 for a,d,e in v:A.append((a*cos(angle)-d*sin(angle),.6+d*cos(angle)+a*sin(angle),e));C.append((*c,1))
 U.extend(uv or [(0,0),(1,0),(1,1),(0,1)])
def box(a,d,e,w,l,h,c,i=0):
 v=[(a+j*w/2,d+k*l/2,e+m*h/2) for m in (-1,1) for j,k in [(-1,-1),(1,-1),(1,1),(-1,1)]]
 for f in [[3,2,1,0],[4,5,6,7]]+[[j,(j+1)%4,(j+1)%4+4,j+4] for j in range(4)]:face([v[k] for k in f],c,i)
def rod(a,d,r,c,i=0,n=6,end=None):
 a=V(a);d=V(d);q=(d-a).to_track_quat('Z','Y')
 def pt(o,j,t):return o+q@V((t*cos(tau*j/n),t*sin(tau*j/n),0))
 for j in range(n):face([pt(a,j,r),pt(a,j+1,r),pt(d,j+1,end or r),pt(d,j,end or r)],c,i,[(j/n,0),((j+1)/n,0),((j+1)/n,(a-d).length), (j/n,(a-d).length)])
def mesh(name):
 m=b.data.meshes.new(name);m.from_pydata(A,[],F)
 for matl in M:m.materials.append(matl)
 m.polygons.foreach_set('material_index',np.array(I,'i'))
 m.color_attributes.new(name='Color',type='FLOAT_COLOR',domain='POINT').data.foreach_set('color',np.array(C,'f').flatten())
 m.uv_layers.new().data.foreach_set('uv',np.array(U,'f').flatten())
 o=b.data.objects.new(name,m);s.collection.objects.link(o)
 print(name,len(F)*2,flush=True)
 for l in [A,F,C,U,I]:l.clear()
 return o
def export(name):
 b.ops.export_scene.gltf(filepath=os.path.abspath('public/models/v3/'+name+'.glb'),export_yup=True,export_image_format='JPEG',export_apply=True)
D=(.009,.015,.03);W=(.78,.8,.85);R=(.55,.012,.017);B=(.012,.07,.47);L=(.6,.83,1)
people=[]
for k in range(3):
 skin=[(.34,.17,.11),(.16,.074,.043),(.53,.29,.18)][k]
 shirt=[D,(.05,.035,.032),(.028,.045,.08)][k]
 rod((0,0,.41),(0,0,.91),.15,shirt,n=8,end=.225)
 rod((0,0,.91),(0,0,1),.225,shirt,n=8,end=.07)
 for z,t,u in [(.97,.064,.065),(1.035,.065,.1),(1.14,.1,.096),(1.19,.098,.075),(1.24,.075,.001)]:rod((0,0,z),(0,0,z+(.105 if z==1.035 else .065 if z==.97 else .05)),t,skin if z<1.19 else D,n=8,end=u)
 for j in [-1,1]:
  e=(j*.32,-.16,.68 if not k else 1.09)
  f=(j*.18,-.39,.6 if not k else 1.31+k*.07)
  for a,d,t,u,c in [((j*.11,0,.45),(j*.12,-.39,.44),.11,.082,D),((j*.12,-.39,.44),(j*.13,-.43,.05),.083,.052,D),((j*.18,0,.9),e,.086,.06,shirt),(e,f,.057,.036,skin),(f,V(f)+V((0,0,.09)),.048,.035,skin)]:rod(a,d,t,c,n=6,end=u)
 if k==1:box(.18,-.4,1.46,.064,.022,.105,L,4)
 for sign in [-1,1]:
  box(sign*.13,-.49,.055,.132,.24,.106,D)
  box(sign*.097,0,1.12,.026,.043,.065,skin)
 box(0,0,.345,.47,.42,.075,D)
 box(0,.2,.57,.45,.072,.44,D)
 if k!=1:box(0,.067,1.17,.14,.069,.109,D)
 people.append(mesh('fan'+str(k)))
export('crowd')
for o in people:s.collection.objects.unlink(o)
box(0,0,-.51,7.1,7.1,1.02,W,1)
def drape():
 grid=b.data.meshes.new('skirt')
 grid.from_pydata([(-3.57+j*.0595,.021*sin(j*2.5)+.03*sin(j*.52)-k*.008,-k*.125) for k in range(9) for j in range(121)],[],[(i,i+1,i+122,i+121) for k in range(8) for j in range(120) for i in [k*121+j]])
 obj=b.data.objects.new('skirt',grid);s.collection.objects.link(obj)
 pin=obj.vertex_groups.new(name='piping');pin.add(list(range(121)),1,'REPLACE')
 cloth=obj.modifiers.new('gravity','CLOTH');cloth.settings.vertex_group_mass=pin.name
 for frame in range(1,10):s.frame_set(frame)
 verts=[v.co.copy() for v in obj.evaluated_get(b.context.evaluated_depsgraph_get()).data.vertices]
 b.data.objects.remove(obj,do_unlink=True);s.frame_set(1)
 return verts
folds=drape()
for side in range(4):
 angle=side*pi/2
 def hem(j,k):
  a,d,z=folds[k*121+j]
  return (a,3.59+d,z)
 for k in range(0,8,2):
  for j in range(120):face([hem(j,k),hem(j+1,k),hem(j+1,k+2),hem(j,k+2)],(.014,.024,.058),2)
 for sign in [-1,1]:
  rod((sign*2.6,7,5.1),(sign*2.6,7,10),.025,D)
  rod((sign*3.8,3.8,5.5),(sign*3.8,3.8,10),.035,D)
 box(0,11,2.45,22,.15,.42,D)
 box(0,10.9,2.46,22,.05,.045,(.03,.12,.31),5)
 box(0,3.65,-.11,7.14,.02,.025,B)
 rod((3.34,3.34,-1),(3.34,3.34,1.52),.095,D,n=12)
 rod((3.34,3.34,1.52),(3.34,3.34,1.55),.095,D,n=12,end=.001)
 for j,c in enumerate([B,W,W,R]):
  z=.4+j*.305
  def point(t):return (t,3.075,z-.042*(1-(t/3.075)**2))
  for a,d in zip(range(-6,6),range(-5,7)):rod(point(a*.5125),point(d*.5125),.025,c,2,10)
  for sign in [-1,1]:rod(point(sign*3.075),(sign*3.34,3.34,z),.048,D)
 for a in [-1.36,1.36]:box(a,3.075,.82,.064,.062,.98,W,2)
 angle+=pi/4
 for z,t,u,dz in [(.26,.085,.165,.065),(.325,.165,.165,1.08),(1.405,.165,.085,.065),(1.47,.085,.001,.01)]:
  rod((4.38,0,z),(4.38,0,z+dz),t,[R,W,B,W][side],3,24,u)
 angle-=pi/4
 for j in range(5):box(0,5.8+j*1.3,-1.25+j*.54,12+j*2.6,1.32,.48,D)
 for z in [5.2,5.56]:
  for d in [3.8,4.15]:rod((-4,d,z),(4,d,z),.048,(.12,.14,.18))
 for j in range(16):
  a=-4+j*.5
  rod((a,3.8,5.2),(a+.5,3.8,5.56),.025,W)
  if j%2:continue
  rod((a,3.8,5.2),(a,3.55,4.9),.19,D,n=12)
  box(a,3.48,4.81,.33,.32,.06,L,4)
 box(0,7,4,6,.2,2.3,D)
 for j in range(48):box(-2.82+j*.12,6.88,4,.117,.02,2.1,tuple(v*(.08+.92*cos(j*.09)**12) for v in (.014,.075,.21)),5)
angle=0
for j in range(4):box(-2, -3.8-j*.35,-.61-j*.12,1,.36,.8-j*.24,D)
box(0,0,-1.15,28,28,.2,D)
for j in range(4):box(-2,-3.97-j*.35,-.22-j*.24,1,.035,.026,W)
arena=mesh('arena')
# Camera comparison notes, judged against broadcast framing from memory.
# 1 Gray void, floor gap, square pads, uniform heights, meter-like graphics.
# 2 World node unchanged, floating displays, board apron, glaring phones, LED clipping.
# 3 Missing seats, bare feet, bald heads, hidden stair edges, recessed lamps.
# 4 Flat canvas, uniform roughness falloff, weak contact, faceted pads, blunt post ends.
def bake():
 s.render.engine='CYCLES';s.cycles.samples=3
 b.ops.mesh.primitive_plane_add(size=7.1,location=(0,.6,.002))
 low=b.context.object
 target=b.data.materials.new('target');target.use_nodes=True;low.data.materials.append(target)
 node=target.node_tree.nodes.new('ShaderNodeTexImage');target.node_tree.nodes.active=node
 high=low.copy();high.data=low.data.copy();s.collection.objects.link(high)
 high.location.z=.009;high.data.materials[0]=M[1]
 sub=high.modifiers.new('canvas grid','SUBSURF');sub.subdivision_type='SIMPLE';sub.render_levels=7
 disp=high.modifiers.new('tension','DISPLACE');disp.texture=b.data.textures.new('folds','CLOUDS');disp.texture.noise_scale=.23;disp.strength=.012
 lights=[]
 for a in [-2,2]:
  b.ops.object.light_add(type='AREA',location=(a,.6,5));lamp=b.context.object;lamp.data.energy=500;lamp.data.size=4;lights.append(lamp)
 b.ops.object.select_all(action='DESELECT');low.select_set(True);high.select_set(True);b.context.view_layer.objects.active=low
 def grab(kind,filters=None):
  im=b.data.images.new('pass',width=N,height=N,float_buffer=True);im.colorspace_settings.name='Non-Color';node.image=im
  b.ops.object.bake(type=kind,use_selected_to_active=True,cage_extrusion=.025,**({'pass_filter':filters} if filters else {}))
  data=np.empty(N*N*4,'f');im.pixels.foreach_get(data);b.data.images.remove(im)
  return data.reshape(N,N,4)[::-1,:,:3].copy()
 albedo=grab('DIFFUSE',{'COLOR'})
 relief=grab('NORMAL')
 rough=grab('ROUGHNESS')[:,:,0]
 ao=grab('AO')[:,:,0]
 light=grab('DIFFUSE',{'DIRECT'}).mean(2)
 print('bake',[(v.min(),v.mean(),v.max()) for v in [albedo,relief,rough,ao,light]],flush=True)
 def smooth(v):
  return np.asarray(Image.fromarray(np.clip(v*255,0,255).astype('uint8')).filter(ImageFilter.GaussianBlur(6)))/255
 ao=.35+.65*smooth(ao)
 light=smooth(light/10)
 lit=np.clip(light/max(.001,light.mean()),.5,1.3)
 maps={'cloth':255*np.maximum(0,albedo*(.6+.4*lit[:,:,None])*ao[:,:,None])**(1/2.2),'normal':255*relief,'canvas':255*np.stack([ao,rough,x*0],2)}
 for n in M[1].node_tree.nodes:
  if n.type=='TEX_IMAGE':
   for key,arr in maps.items():
    if 'arena'+key+'.jpg' in n.image.filepath:
     n.image=tex('final'+key,arr)
     if key!='cloth':n.image.colorspace_settings.name='Non-Color'
 for obj in [low,high]+lights:b.data.objects.remove(obj,do_unlink=True)
bake()
# Preserve packed ORM red channel when Blender repacks metallic/roughness.
export('arena')
import json,struct
path='public/models/v3/arena.glb'
raw=open(path,'rb').read()
stop=20+struct.unpack_from('<I',raw,12)[0]
doc=json.loads(raw[20:stop])
for m in doc['materials']:
 orm=m['pbrMetallicRoughness'].get('metallicRoughnessTexture')
 if orm:m['occlusionTexture']=orm
chunk=json.dumps(doc,separators=(',',':')).encode()
chunk+=b' '*(-len(chunk)%4)
open(path,'wb').write(raw[:8]+struct.pack('<II',20+len(chunk)+len(raw)-stop,len(chunk))+b'JSON'+chunk+raw[stop:])
for side in range(4):
 for j in range(4):
  for k in range(12):
   o=people[random.choice([0,0,0,1,2])].copy();s.collection.objects.link(o);a=side*pi/2;d=5.8+j*1.3;t=(k-5.5)*d/6.2
   o.location=(t*cos(a)-d*sin(a),.6+d*cos(a)+t*sin(a),-1+j*.54);o.scale*=random.uniform(.89,1.13);o.rotation_euler.z=a+random.uniform(-.35,.35)
s.render.engine='CYCLES';s.cycles.samples=4;s.cycles.use_denoising=True;s.render.resolution_x=480;s.render.resolution_y=320;s.render.resolution_percentage=100
s.world=b.data.worlds.new('night');s.world.color=(.001,.002,.006)
s.world.node_tree.nodes.get('Background').inputs[0].default_value=(.001,.002,.006,1)
for a in [-2,2]:
 b.ops.object.light_add(type='AREA',location=(a,0,5));o=b.context.object;o.data.energy=550;o.data.size=4
for j,(p,t) in enumerate([((0,-.35,1.6),(0,4,1.25)),((7,-9,4),(0,0,1)),((2,-5,12),(0,0,0))]):
 b.ops.object.camera_add(location=p);s.camera=o=b.context.object;o.rotation_euler=(V(t)-V(p)).to_track_quat('-Z','Y').to_euler();o.data.lens=24
 s.render.filepath=os.path.abspath(f'art-source/renders/arena-6-{j}.png');b.ops.render.render(write_still=True)
