import numpy as np,sys,json,struct,io
from PIL import Image,ImageDraw
from math import *
R=int(sys.argv[1]) if len(sys.argv)>1 else 5
V=[];F=[[],[]];U=[]
def grid(rows,box,m=0):
 h=len(rows)-1;n=len(rows[0])-1
 x,y,w,l=box
 for j,row in enumerate(rows):
  for i,p in enumerate(row):
   a=len(V);V.append(p);U.append(((x+w*i/n)/2048,(y+l*j/h)/2048))
   if i*j:F[m].extend([[a-n-2,a,a-n-1],[a-n-2,a-1,a]])
def sp(a,e):return copysign(abs(a)**e,a)
def loft(data,box,e=.8,n=40,m=0):
 rows=[]
 for y,x,z,w,d in data:
  row=[]
  for t in np.linspace(0,2*pi,n+1):
   if box[1] in (12,1010):
    fold=exp(-((y+22)/28)**2) if box[1]==12 else .42
    w0=fold*(1.5*sin(y*.27+4*sin(t*3))+.7*cos(11*t+y*.5))
   else:w0=0
   X=x+(w+w0)*sp(sin(t),e);Z=z-(d+w0)*sp(cos(t),e)
   row.append([X,y,Z])
  rows.append(row)
 if box[1] in (12,1010):
  a=np.array(rows)
  rows=np.empty((2*len(a)-1,*a.shape[1:]))
  rows[::2]=a
  rows[1::2]=(9*(a[:-1]+a[1:])-np.vstack((a[:1],a[:-2]))-np.vstack((a[2:],a[-1:])))/16
 grid(rows,box,m)
 return np.array(rows)
body=loft([(-195,3,12,.1,.1),(-194,3,12,25,23),(-190,3,12,43,38),(-181,3,12,55,49),(-166,3,12,62,55),(-148,3,14,65,56),(-125,3,19,65,52),(-105,3,23,63,47),(-85,3,22,61,44),(-66,3,20,58,41),(-47,2,16,54,38),(-28,1,11,50,36),(-10,0,7,48,35),(12,0,5,47,34)],(12,12,2024,980))
loft([(-178,5,-23,36,9),(-162,5,-33,53,18),(-144,5,-37,59,22),(-124,5,-39,59,22),(-108,5,-38,56,18),(-100,5,-34,48,12),(-98,5,-29,32,5),(-104,5,-24,25,4)],(12,1010,980,400))
loft([(-119,-32,-39,1,1),(-116,-34,-39,13,12),(-106,-40,-39,21,19),(-92,-48,-36,25,23),(-75,-54,-30,26,25),(-57,-54,-24,25,24),(-39,-48,-20,24,22),(-19,-36,-16,22,18),(3,-24,-12,16,12)],(1010,1010,1020,400),.94)
def ring(data,b,m=1):return loft([(y,0,1,w,d) for y,w,d in data],b,.85,48,m)
ring([(-6,46,37),(-5,51,42),(1,53,44),(75,56,46),(86,55,45),(90,52,42),(89,46,36)],(12,1430,1300,420),0)
ring([(89,47,37),(84,44,34),(14,41,32),(10,.1,.1)],(1400,1460,500,60))
ring([(8,52,43),(10,56,47),(14,57,48),(68,59,50),(73,58,49),(75,55,46)],(12,1870,2020,165))
white=(1400,1570,500,35);gold=(1400,1680,500,35)
for y,w,d,b in [(0,52,43,white),(87,51,41,white),(14,56,47,gold),(69,58,49,gold)]:
 ring([(y+2*sin(t),w+2*cos(t),d+2*cos(t)) for t in np.linspace(-pi,pi,9)],b)
# Round 1 vs studio leather: flat light, angular lobes, blank sides,
# disappearing stitches, rigid wrist.
def cord(path,r,b=white,n=6):
 rows=[]
 for a,d in zip(path,np.gradient(path,axis=0)):
  u=np.cross(d,[0,1,0] if abs(d[1])<.001 else [0,0,1]);u/=np.linalg.norm(u)
  v=np.cross(d,u);v/=np.linalg.norm(v)
  rows.append([a+r*(u*cos(t)-v*sin(t)) for t in np.linspace(0,2*pi,n+1)])
 grid(rows,b,1)
for i in [9,31]:
 cord(body[4:,i],1.65,gold)
 for off in [-1,1]:cord(body[4:,i+off],.86)
# Round 2 vs product shots: strap stitches stretch, glossy vinyl band,
# piping spike, empty palm, no ventilation.
for y,z in [(-22,-26),(-38,-23),(-54,-21),(-70,-20),(-86,-23)]:
 for side in [-1,1]:
  cord(np.array([[side*14,y+6,z+3],[side*10,y+4,z-2],[0,y,z-4-side],[-side*10,y-4,z-3],[-side*14,y-6,z+2]],float),1.65)
# Round 3: vents on wrong side, blunt piping ends, no palm inset,
# pristine knuckles, unbroken strap.
cord(body[4,9:32],1.65,gold)
for x in [-11,11]:
 cord(np.array([[x,y,z] for y,z in [(-98.,-24),(-85,-22),(-66,-20),(-47,-21),(-28,-25),(-5,-28)]]),2)
S=2048;rng=np.random.default_rng(12)
def noise(n):return np.asarray(Image.fromarray(rng.normal(size=(n,n)).astype('f')).resize((S,S),Image.Resampling.BICUBIC))
grain=noise(780);H=grain*.08+noise(2048)*.025+noise(80)*.18
C=np.full((S,S,3),207,'f');C[1860:]=32;C[1420:,1350:]=26;C[1540:1650,1350:]=239;C[1650:1750,1350:]=[211,155,64]
D=Image.new('L',(S,S));p=ImageDraw.Draw(D)
for y in (1938,1941,1964,1967,1448,1458):
 for x in range(12,2030 if y>1860 else 1312,19):p.rounded_rectangle((x,y,x+12,y),0,255)
A=np.array(D)/255;H+=A*.65;C[A>0]=120
for x in [38,82,126,170,834,878,922,966]:
 for y in [1185,1211]:
  mask=np.hypot(*np.mgrid[-5:5,-5:5])<4.5;H[y-5:y+5,x-5:x+5][mask]-=1
  C[y-5:y+5,x-5:x+5][mask]=55
C+=(grain*4+noise(48)*4)[:,:,None]
for i in range(150):
 x=int(rng.normal(1010,186));y=int(rng.normal(325,55))
 if 10<x<1980:
  for j in range(int(rng.integers(5,46))):
   H[y+j//4,x+j]-=.18
   C[y+j//4,x+j]+=27
C[1870:2036,811:825]=9
H[1870:2036,811:825]-=1
for start,end in [(715,990),(1210,1408)]:
 yy,xx=np.mgrid[start:end,0:S]
 f=yy+22*np.sin(xx/73)+5*np.cos(xx/23)+noise(60)[start:end]*3
 H[start:end]+=np.sin(f*.21)*.48*np.sin(xx/105)**4*np.sin(pi*(yy-start)/(end-start))
dy,dx=np.gradient(H)
N=np.stack([128-220*dx,128-220*dy,255-180*(dx*dx+dy*dy)],2)
O=np.stack([np.full_like(H,255),91+grain*9+noise(32)*10,H*0],2);O[1650:1750,1350:,2]=190
O[1860:,:,1]+=52
def unit(a):return a/np.maximum(1e-10,np.linalg.norm(a,axis=-1,keepdims=True))
V=np.array(V);U=np.array(U);T=np.array(sum(F,[]))
a,b,c=V[T].transpose(1,0,2);norm=np.zeros_like(V)
for i in T.T:np.add.at(norm,i,unit(np.cross(b-a,c-a)))
_,idx=np.unique(V.round(4),axis=0,return_inverse=True);sm=norm*0;np.add.at(sm,idx,norm);norm=unit(sm[idx])
# Round 4: square vents, outsized stitches, shiny lining, weak
# contact shadows, lack of wrinkles around thumb and wrist.
import bpy
from mathutils.bvhtree import BVHTree
from mathutils import Vector
tree=BVHTree.FromPolygons(V.tolist(),T.tolist(),all_triangles=True)
ao=Image.new('L',(S,S),255);draw=ImageDraw.Draw(ao)
rays=rng.normal(size=(24,3));rays=unit(rays)
shade=[]
for point,nn in zip(V,norm):
 origin=Vector(point+.35*nn)
 hit=[tree.ray_cast(origin,Vector(d),18)[3] for d in rays if d@nn>.05]
 shade.append(int(255-155*np.mean([1-(h or 18)/18 for h in hit] or [0])))
for face in T:
 if U[face[0],1]<.695:
  draw.polygon(list(map(tuple,U[face]*S)),int(np.mean(np.array([shade[i] for i in face]))))
from PIL import ImageFilter
O[:,:,0]=np.array(ao.filter(ImageFilter.GaussianBlur(8)))
O[1440:1540,1350:,1]=205
buf=bytearray();views=[];acc=[];images=[]
def add(data):
 buf.extend(bytes(-len(buf)%4));views.append(dict(buffer=0,byteOffset=len(buf),byteLength=len(data)));buf.extend(data);return len(views)-1
for im,q in zip([C,N,O],[83,79,73]):
 f=io.BytesIO();Image.fromarray(im.clip(0,255).astype('uint8')).save(f,'JPEG',quality=q,optimize=True);images.append(dict(bufferView=add(f.getvalue()),mimeType='image/jpeg'))
def attr(a,t):
 a=np.array(a,'H' if t=='SCALAR' else 'f');acc.append(dict(bufferView=add(a.tobytes()),componentType=5123 if t=='SCALAR' else 5126,count=len(a),type=t,min=a.min(0).tolist(),max=a.max(0).tolist()));return len(acc)-1
attrs=dict(POSITION=attr(V/1000,'VEC3'),NORMAL=attr(norm,'VEC3'),TEXCOORD_0=attr(U,'VEC2'))
pr=[dict(attributes=attrs,indices=attr(np.array(f).flatten()[:,None],'SCALAR'),material=i) for i,f in enumerate(F)]
mat=[dict(name=s,pbrMetallicRoughness=dict(baseColorTexture=dict(index=0),metallicRoughnessTexture=dict(index=2)),normalTexture=dict(index=1),occlusionTexture=dict(index=2)) for s in ['leather','trim']]
buf.extend(bytes(-len(buf)%4))
assert np.isfinite(norm).all() and len(T)<=14000
j=json.dumps(dict(asset=dict(version='2.0'),scene=0,scenes=[dict(nodes=[0])],nodes=[dict(mesh=0)],meshes=[dict(primitives=pr)],materials=mat,images=images,textures=[dict(source=i) for i in range(3)],buffers=[dict(byteLength=len(buf))],bufferViews=views,accessors=acc)).encode();j+=b' '*(-len(j)%4)
path='public/models/v3/glove.glb'
open(path,'wb').write(struct.pack('<4s4I',b'glTF',2,28+len(j)+len(buf),len(j),0x4e4f534a)+j+struct.pack('<I4s',len(buf),b'BIN\0')+buf)
print(len(T),len(buf),np.ptp(V,0))
import bpy
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=path)
s=bpy.context.scene;s.render.engine='CYCLES';s.cycles.device='CPU';s.cycles.samples=24;s.cycles.use_denoising=True;s.cycles.max_bounces=3
s.render.resolution_x=456;s.render.resolution_y=600;s.render.resolution_percentage=100
s.world=bpy.data.worlds.new('Studio');s.world.color=(.045,)*3
def aim(o):o.rotation_euler=(Vector((0,0,-.052))-o.location).to_track_quat('-Z','Y').to_euler()
for pos,power in [((-.35,-.3,.2),6),((.28,.32,.12),5),((.3,-.22,-.15),2),((-.3,.1,-.25),2)]:
 bpy.ops.object.light_add(type='AREA',location=pos);o=bpy.context.object;aim(o);o.data.energy=power*.48;o.data.size=.28;o.data.shape='RECTANGLE';o.data.size_y=.11
bpy.ops.object.camera_add();s.camera=o=bpy.context.object;o.data.type='ORTHO';o.data.ortho_scale=.34
for k,pos in enumerate([(.26,-1,.28),(-.28,1,.06),(-1,-.24,-.48)]):
 o.location=pos;aim(o);s.render.filepath=f'art-source/renders/glove-{R}-{k}.png';bpy.ops.render.render(write_still=True)
