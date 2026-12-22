import os
import bpy as b,numpy as np,sys
from PIL import Image
from mathutils import Vector
R=int(sys.argv[-1]) if sys.argv[-1].isdigit() else 5
out='public/models/v3/skin-'
def sculpt(p,w):
 x,h,z=p.T*100;x=abs(x)
 if w:
  x=x*np.interp(h,[60,90,110,137,150],[1,1,1.14,1.15,1]).astype('f')
  h=h*1.04
  z=z-2
 def g(a):return np.exp(-a*a)
 def E(X,H,A,B,k=0):return g((x-X-k*(h-H))/A)*g((h-H)/B)
 def L(t):return np.clip(.5+t*.5,0,1)
 f=L((z-4)/4);back=L(-z/4)
 a=-.085*E(0,122,1.32,18)
 for i,H in enumerate([126,120,114,107]):
  a+=.65*E(4,H,3.6,2.83+i*.32,.06)
  a-=.098*g((h-H+2.9-.14*x)/1.05)*g((x-4)/4)
 a-=.11*E(8,116,1.45,11,.12)
 a+=.47*E(11,114,2.8,10,.24)
 for H in [120,123,126]:a+=.29*g((h-H-.66*(x-13))/1.14)*g((x-13)/3.6)
 a+=(.15 if w else 1)*(.64*E(9,137,8,5)-.245*g((h-131-.021*(x-7)**2)/1)*g((x-8)/8))
 a+=.24*g((h-145-.22*x-.5*np.sin(x*.5))/1)*g((x-9)/9)
 d=f*a+back*(-.31*E(0,128,1.4,23)+.45*E(3,123,2.6,19)+.91*E(12,126,3.5,12,.27)+.63*E(11,139,4.3,6,-.35)+.46*E(6,146,4,9,-.63)-.115*E(8,136,1.45,6,-.42))
 # shoulder, upper arm and forearm axes from 5 cm section bands
 u=x-31+.92*(h-130)
 v=x-46+.76*(h-115)
 F=L((z-1)/3)
 d+=.65*E(23,143,5,6,-.4)+.32*E(27,141,2,6,-.7)
 d+=g((h-132)/8)*(.78*g((u+1)/4)*F+.73*g((u-3)/4)*(1-F)+.24*g((u-5)/2))
 d+=g((h-115)/5)*(.39*g((v-2)/3)+.22*g((v+3)/2))
 for j in [-2,0,2]:d+=.19*g((v-j)/.78)*g((h-109)/4)
 d+=.108*g((u-1-1.5*np.sin(.42*h)-.3*np.sin(2*h))/.64)*g((h-132)/12)*F
 d+=.206*g((v-1-1.2*np.sin(.49*h)-.27*np.sin(h*2))/.63)*g((h-113)/7)
 d+=.103*g((v-3-.48*(h-113))/.54)*g((h-116)/3.6)
 d+=.069*E(21,143,.65,5,-.61)*F
 d+=F*(.87*E(11,57,2.4,5,.17)+.64*E(17,68,3,13,-.14)+.5*E(13,71,3,14,-.18)+.62*E(16,49,2.55,2.85)-.14*E(16,46,4,1))
 d+=(1-F)*(.56*E(15,38,3,8,-.1)+.48*E(21,36,2.5,9,-.12))
 d+=.022*np.sin(h*6)*(E(43,120,5,2)+E(57,101,3,1.6))

 return d*(.74 if w else 1)*L(154-h)*.01 + .00012*np.sin(x*19)*E(0,161,3,1)*L(z-14)
def arr(seq,key,n=3):
 a=np.empty(len(seq)*n,'f');seq.foreach_get(key,a);return a.reshape(-1,n)
def bake(o,w):
 m=o.data
 hi=o.copy();hi.data=m.copy();b.context.collection.objects.link(hi)
 b.context.view_layer.objects.active=hi
 mod=hi.modifiers.new('sculpt','SUBSURF');mod.levels=4;mod.uv_smooth='NONE'
 b.ops.object.modifier_apply(modifier=mod.name)
 M=hi.data;V=M.vertices;print(len(V),flush=True)
 def world(a):return a[:,[0,2,1]]*np.array([1,1,-1],'f')
 p=arr(V,'co');n=arr(V,'normal')
 V.foreach_set('co',(p+n*sculpt(world(p),w)[:,None]).ravel());M.update()
 delta=arr(V,'normal')-n
 # UV splat high surface normal change, then project into low Mikk basis
 N=2048
 def uv(mesh):
  a=arr(mesh.uv_layers.active.data,'uv',2)
  return np.clip(a*N,0,N-1).astype('i')
 U=uv(M);idx=np.empty(len(M.loops),'i');M.loops.foreach_get('vertex_index',idx)
 key=U[:,1]*N+U[:,0]
 def avg(v):
  return np.bincount(key,weights=v[idx],minlength=N*N).astype('f').reshape(N,N)
 count=avg(np.ones(len(V),'f'))
 D=np.stack([avg(c) for c in delta.T],2)
 for _ in range(2):
  for a in [count,D]:
   for axis in [0,1]:a[:]=2*a+np.roll(a,1,axis)+np.roll(a,-1,axis)
 D/=np.maximum(count[:,:,None],1)
 b.data.objects.remove(hi,do_unlink=True);b.data.meshes.remove(M)
 m.calc_tangents()
 t=arr(m.loops,'tangent');no=arr(m.loops,'normal');bt=np.cross(no,t)*arr(m.loops,'bitangent_sign',1)
 pos=world(arr(m.vertices,'co'))*100
 A=np.column_stack((t,bt,pos[[l.vertex_index for l in m.loops]]))
 U=arr(m.uv_layers.active.data,'uv',2)*N
 im=np.zeros((N,N,4),'f')
 for tri in m.loop_triangles:
  ids=list(tri.loops);q=U[ids];a,b1,c=q
  i,j=np.maximum(0,np.floor(q.min(0)).astype(int));k,l=np.minimum(N,np.ceil(q.max(0)).astype(int))
  y,x=np.mgrid[j:l,i:k];dx=x+.5-a[0];dy=y+.5-a[1]
  r,s=b1-a;u,v=c-a;det=r*v-s*u
  if abs(det)<1e-7:continue
  B=(dx*v-dy*u)/det;C=(dy*r-dx*s)/det
  mask=(B>=0)&(C>=0)&(B+C<=1);x=x[mask];y=y[mask]
  B=B[mask];C=C[mask]
  P=np.stack([1-B-C,B,C],1).astype('f')@A[ids]
  X,H,Z=P[:,6:].T;X=abs(X)
  d=D[y,x]
  im[y,x,0]=(d*P[:,:3]).sum(1);im[y,x,1]=(d*P[:,3:6]).sum(1)
  im[y,x,2]=.55-.17*np.maximum(np.exp(-((H-142)/10)**2-(X/29)**4)*np.clip((Z+5)/7,0,1),np.exp(-((H-171)/6)**4-(X/5.4)**4)*np.clip(Z-9,0,1))
  im[y,x,2]=np.minimum(im[y,x,2],.55-.17*np.exp(-((H-165)/5)**2-(X/2)**2)*np.clip(Z-11,0,1))
  im[y,x,3]=1+((Z<0)|(abs(H-143)<6))*.55
 rng=np.random.default_rng(31)
 # Pits from a sparse height field, plus fine grain
 pits=np.minimum(rng.standard_normal((N,N),dtype='f')+1.05,0)
 grain=rng.standard_normal((N,N,2),dtype='f')
 im[:,:,:2]+=(grain*.024-.12*np.stack(np.gradient(pits)[::-1],2))*im[:,:,3:]
 for _ in range(12):
  valid=im[:,:,3]>0
  for ax in [0,1]:
   for step in [-1,1]:
    y,x=np.where(~valid & np.roll(valid,step,ax));im[y,x]=im[y-step*(ax==0),x-step*(ax==1)]
 if not w:
  Image.fromarray(np.uint8(np.where(im[:,:,2],im[:,:,2],.55)[::-1]*255)).resize((1024,1024)).save(out+'rough.webp',quality=90)
 im[:,:,2]=1
 rgb=im[:,:,:3];rgb/=np.linalg.norm(rgb,axis=2,keepdims=True)
 img=Image.fromarray(np.uint8(128+127*rgb[::-1]))
 for quality in [96,92,88,82,75]:
  img.save(out+'normal-'+name+'.webp',quality=quality)
  if os.path.getsize(out+'normal-'+name+'.webp')<900000:break
for w,name in enumerate(['man','woman']):
 b.ops.wm.read_factory_settings(use_empty=True)
 b.ops.wm.obj_import(filepath=os.path.abspath('art-source/'+name+'.obj'),forward_axis='NEGATIVE_Z',up_axis='Y')
 o=b.context.object
 print(o.matrix_world,o.dimensions,flush=True)
 b.ops.object.transform_apply(location=True,rotation=True,scale=True)
 for poly in o.data.polygons:poly.use_smooth=True
 bake(o,w)
 mat=b.data.materials.new('skin');mat.use_nodes=True;o.data.materials.clear();o.data.materials.append(mat)
 tree=mat.node_tree;new=tree.nodes.new;link=tree.links.new;bs=tree.nodes.get('Principled BSDF')
 def tex(path,data=True):
  t=new('ShaderNodeTexImage');t.image=b.data.images.load(os.path.abspath(path))
  if data:t.image.colorspace_settings.name='Non-Color'
  return t.outputs[0]
 link(tex('art-source/skin_young_'+('african' if w else 'caucasian')+'_male.webp',False),bs.inputs['Base Color'])
 link(tex(out+'rough.webp'),bs.inputs['Roughness'])
 normal=new('ShaderNodeNormalMap');link(tex(out+'normal-'+name+'.webp'),normal.inputs['Color']);link(normal.outputs[0],bs.inputs['Normal'])
 sc=b.context.scene;sc.render.engine='CYCLES';sc.cycles.device='CPU';sc.cycles.samples=20;sc.cycles.use_denoising=True
 sc.render.resolution_x=520;sc.render.resolution_y=416;sc.render.resolution_percentage=100
 sc.world=b.data.worlds.new('studio');sc.world.color=(.24,)*3
 for loc,power in [((-1.6,-.68,2.4),85),((1.3,.8,2),80)]:
  b.ops.object.light_add(type='AREA',location=loc);light=b.context.object;light.data.energy=power;light.data.shape='DISK';light.data.size=.45
  light.rotation_euler=(Vector((0,0,1.3))-light.location).to_track_quat('-Z','Y').to_euler()
 b.ops.object.camera_add();cam=sc.camera=b.context.object;cam.data.type='ORTHO'
 for i,(x,y,h,size) in enumerate([(0,-3,1.305,.82) if not w else (0,-3,1.16,.36),(.8,3,1.36,.89),(-1,-3,.54,.65),(-.6,-3,1.17,.42),(.4,-3,1.668,.305)]):
  cam.location=(x+.435*(i==3),y,h-.05*w);cam.rotation_euler=Vector((-x,-y,0)).to_track_quat('-Z','Y').to_euler();cam.data.ortho_scale=size
  sc.render.filepath=os.path.abspath(f'art-source/renders/skin-{R}-{name}-{i}.png')
  b.ops.render.render(write_still=True)

# Review notes (visual judgement against a broadcast lighting target).
# 1 washed chest, square abs, faint serratus, undivided arms, flat lats
# 2 soft abs, deep midline, flat patella, soft medial quad, lost grain
# 3 faint veins, blurred tendons, sharp scapula, flat abs, noisy grain
# 4 chest groove, deep midline, strong shoulder veins, weak forearm veins,
#   low contrast female rectus
# Landmarks in cm, sampled within +/-2.5 cm of section height (positive x).
# h    male x range     female x range (outer component at 115/120)
#  50    9-21             8-20
# 110    0-15             0-12 (torso)
# 115   39-53            30-44
# 120   34-49            26-40
# 140    0-31             0-24
# 145    0-29             0-19
# Muscle insertions within these bands are artistic approximations.
