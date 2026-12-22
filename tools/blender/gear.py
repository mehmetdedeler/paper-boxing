import bpy as b,numpy as np,sys,os
from math import *
from mathutils import Vector
from PIL import Image
R=int(sys.argv[-1]) if sys.argv[-1].isdigit() else 5
D='art-source/renders/gear-'
S=b.context.scene
def pos(x,y,z):return Vector((x,-z,y))*.01
def material(name,c):
 m=b.data.materials.new(name);m.use_nodes=True
 p=m.node_tree.nodes.get('Principled BSDF');p.inputs[0].default_value=(*c,1);p.inputs['Roughness'].default_value=.32
 return m
def start():
 global V,F,M,U
 V=[];F=[];M=[];U=[]
def grid(rows,c,flip=False,closed=True):
 k=len(V);n=len(rows[0]);h=len(rows)-1
 for j,row in enumerate(rows):
  V.extend(row)
  if j==h:break
  for i in range(n-1+closed):
   a=k+j*n+i;d=k+j*n+(i+1)%n
   f=[a,d,d+n,a+n];uv=[(i/n,j/h),((i+1)/n,j/h),((i+1)/n,(j+1)/h),(i/n,(j+1)/h)]
   F.append(f[::-1] if flip else f);U.extend(uv[::-1] if flip else uv);M.append(c(i,j) if callable(c) else c)
def finish(name):
 m=b.data.meshes.new(name);m.from_pydata(V,[],F);m.update()
 o=b.data.objects.new(name,m);S.collection.objects.link(o)
 for i in range(len(mat)):m.materials.append(mat[i])
 for p,c in zip(m.polygons,M):p.material_index=c;p.use_smooth=True
 m.uv_layers.new().data.foreach_set('uv',np.array(U,'f').flatten())
 print(name,len(m.polygons)*2,flush=True)
 return o
def tube(path,r,c,n=6):
 rows=[]
 for j,p in enumerate(path):
  t=(path[min(j+1,len(path)-1)]-path[max(j-1,0)]).normalized()
  u=t.cross(Vector((0,0,1)) if abs(t.z)<.9 else Vector((0,1,0))).normalized();v=t.cross(u)
  rows.append([p+.01*r*(u*cos(a)+v*sin(a)) for a in np.arange(n)*tau/n])
 grid(rows,c)
for w,s in enumerate(['man','woman']):
 b.ops.wm.read_factory_settings(use_empty=True);S=b.context.scene
 b.ops.wm.obj_import(filepath=os.path.abspath('art-source/'+s+'.obj'),forward_axis='NEGATIVE_Z',up_axis='Y')
 body=b.context.object;body.data.materials.clear();body.data.materials.append(material('skin',(.48,.15,.075)))
 mat=[material(k,c) for k,c in zip(['fabric','ink','ivory','gold','leather'],[(.65,.65,.68),(.009,.011,.019),(.89,.86,.8),(.76,.42,.095),(.014,.017,.022)])]
 clothes=[];start()
 for l in (-1,1):
  rows=[]
  for j,(y,x,r,z,d) in enumerate([(56,14,10,3,11),(57,14,10,3,11),(58,14,10,3,11),(63,13,10,3,11),(69,12,10.3,4,11),(75,11,10.5,4,11),(80,10,10.5,4,11),(84,9,11,3,11),(88,8,12,2,12),(93,8,11,1.5,12),(98,7,11,2,12),(102,6,11,3,12),(102.4,6,11,3,11.8),(103,6,11,3,11.8),(110,6,9.7,4,10.7),(111,6,9.7,4,10.7)]):
   row=[]
   for i in range(32):
    a=(i-4)*tau/32;t=min(1,max(0,(j-5)/3))
    f=(.72*sin(9*a+y*.08)+.42*cos(14*a-y*.09)+.28*sin(5*a+y*.32))*(1 if j<11 else .08)
    X=(x+(r+f)*sin(a))*(1-t)+t*(r+x+f+1.4*(j<11))*sin(i*pi/24 if i<=24 else pi)
    Z=z+(d+f+1.1*(j<11))*(cos(a)*(1-t)+t*(cos(i*pi/24) if i<=24 else (i-28)/4))
    row.append(pos(l*max(0,X),y-4*w+(max(0,3-j)*2.6 if i==12 else 0),Z+w*1.4))
   rows.append(row)
  grid(rows,lambda i,j: (3 if j in (12,14) else 1) if j>=11 else 3 if j==1 or i in (9,14) else 1 if j==0 or 10<=i<14 else 0,l<0)
 clothes.append(finish('shorts'));start()
 for l in (-1,1):
  x=21-3*w
  profile=[(-1,0,8,0),(-1,6.1,8,15),(0,6.2,8,15),(1,6,8,14.9),(3,5.9,8,14.6),(5,5.6,7,13),(7,5,4,10),(10,4.4,2,7),(13,3.9,1,5),(17,4,1,5),(22,4.6,1,5.2),(25,5,1,5.5),(26,5,1,5.5),(26,4.6,1,5),(28,4.9,1,5.3)]
  def boot(y,r,z,d,a):
   return pos(l*(x-max(0,y-14)*.13+r*sin(a)*(1+.32*cos(a)**2 if y<7 else 1)),y,z+d*cos(a)+w*max(0,min(2,(y-4)*.25)))
  grid([[boot(*p,i*tau/24) for i in range(24)] for p in profile],lambda i,j:2 if j in (1,12,13) or 7<=j<=10 and min(i,23-i) in (3,4) or j==11 else 4,l<0)
  for j in range(10):
   def lace(h,q):
    return pos(l*(x-max(0,h-14)*.13+q*1.65),h,np.interp(h,[p[0] for p in profile],[p[2]+p[3] for p in profile])+w*min(2,(h-4)*.25)-.12)
   h=7+j*1.7
   for q in (-1,1):
    tube([lace(h,q),lace(h+.85,0)+Vector((0,-.006,0)),lace(h+1.7,-q)],.18,2,5)
    P=lace(h,q)
    tube([P+pos(.35*cos(a),.35*sin(a),0) for a in np.linspace(0,tau,7)],.11,2,4)
 clothes.append(finish('boots'))
 if w:
  start()
  grid([[pos(r*sin(a),y- (6*max(0,cos(a))**4 if y==133 else 0),z+d*cos(a)*1.09) for a in np.arange(40)*tau/40] for y,r,z,d in [(113,13.5,6,9.5),(116,13.7,6,9.7),(117,13.9,6,9.9),(122,15,5,11.8),(126,16.6,5,12.6),(130,17.4,4,12.6),(133,17.7,3,12)]],lambda i,j:1 if j==0 else 3 if j==1 else 0)
  for l in (-1,1):
   grid([[pos(l*(x+i),y,z) for i in [-2.6,-2,2,2.6]] for x,y,z in [(9,129,14),(10,133,14),(11,140,10),(11,146,6),(11,147,1),(11,145,-4),(10,139,-8),(9,131,-7)]],lambda i,j:0 if i==1 else 1,l<0,False)
  clothes.append(finish('top'))
 from mathutils.bvhtree import BVHTree
 tree=BVHTree.FromPolygons([body.matrix_world@v.co for v in body.data.vertices],[p.vertices[:] for p in body.data.polygons])
 def fit(o):
  for v in o.data.vertices:
   for _ in range(5):
    q,n,_,d=tree.find_nearest(v.co)
    gap=(v.co-q).dot(n)
    if gap>=.0059:break
    v.co+=n*(.006-gap)
  o.data.update()
 for o in clothes:fit(o)
 # Pinned cloth settle, measured in metres
 o=clothes[0];g=o.vertex_groups.new(name='elastic')
 g.add([v.index for v in o.data.vertices if v.co.z>.97-.04*w],1,'REPLACE')
 b.context.view_layer.objects.active=o
 mod=o.modifiers.new('drape','CLOTH');mod.settings.vertex_group_mass=g.name;mod.settings.quality=5
 for frame in range(1,6):S.frame_set(frame);b.context.view_layer.update()
 b.ops.object.modifier_apply(modifier=mod.name);fit(o)
 for garment in [ob for ob in clothes if ob.name!='boots']:
  b.context.view_layer.objects.active=garment
  sub=garment.modifiers.new('Tailoring','SUBSURF');sub.levels=1
  b.ops.object.modifier_apply(modifier=sub.name)
  fit(garment)
 # Bake periodic fine displacement at twice texture resolution, downsample tangent normals and cavity
 def bake(name,colors):
  N=1024
  y,x=np.mgrid[:2*N,:2*N].astype('f')/(2*N)
  v=y*len(colors);idx=np.minimum(v.astype(int),len(colors)-1);v=v%1
  grain=np.random.default_rng(38).normal(size=x.shape).astype('f')
  h=.12*grain+.21*np.sin(tau*(x*330+v*40))
  if name=='fabric':h+=1.15*np.sin(tau*(x*24+.33*np.sin(v*9+x*44)))+.45*np.sin(tau*(x*41+v*.7))
  if name=='trim':h+=.85*np.sin(tau*x*212)*(idx==0)
  if name=='boot':h=.25*grain+.35*np.sin(tau*x*60)*(idx==1)
  edge=np.minimum(v,1-v)
  h+=2*np.exp(-((edge-.045)/.014)**2)*(.6+.4*np.cos(tau*x*95))
  dy,dx=np.gradient(h);n=np.stack([-dx,-dy,np.ones_like(x)],2);n/=np.linalg.norm(n,axis=2)[:,:,None]
  ao=np.clip(.95+.035*h-.28*np.exp(-((edge-.065)/.02)**2),.45,1)
  rgb=np.array(colors)[idx]*(.98+.024*grain[:,:,None])
  orm=np.stack([ao,np.clip((.32 if name=='fabric' else .45)+grain*.045-.025*h,.22,.7),.76*(idx==2)*(name=='trim')],2)
  m=material(name,(1,1,1));nt=m.node_tree;P=nt.nodes.get('Principled BSDF');new=nt.nodes.new;link=nt.links.new
  for typ,A in [('base',rgb),('normal',.5+.5*n),('orm',orm)]:
   path='/tmp/gear-'+name+typ+'.jpg'
   Image.fromarray(np.uint8(np.clip(A,0,1)*255)).resize((N,N),Image.Resampling.LANCZOS).save(path,quality=86,subsampling=0)
   t=new('ShaderNodeTexImage');t.image=b.data.images.load(path)
   if typ=='base':link(t.outputs[0],P.inputs[0]);continue
   t.image.colorspace_settings.name='Non-Color'
   if typ=='normal':
    a=new('ShaderNodeNormalMap');link(t.outputs[0],a.inputs[1]);link(a.outputs[0],P.inputs['Normal'])
   else:
    a=new('ShaderNodeSeparateColor');link(t.outputs[0],a.inputs[0]);link(a.outputs[1],P.inputs['Roughness']);link(a.outputs[2],P.inputs['Metallic'])
    group=b.data.node_groups.get('glTF Material Output')
    if not group:
     group=b.data.node_groups.new('glTF Material Output','ShaderNodeTree');group.interface.new_socket(name='Occlusion',in_out='INPUT',socket_type='NodeSocketFloat')
    a2=new('ShaderNodeGroup');a2.node_tree=group;link(a.outputs[0],a2.inputs[0])
  return m
 mat[0].name='draft'
 fabric=bake('fabric',[[.83,.83,.85]])
 trim=bake('trim',[[.075,.085,.12],[.98,.97,.93],[.96,.71,.29]])
 bootmat=bake('boot',[[.085,.095,.12],[.93,.92,.88]])
 for o in clothes:
  m=o.data;booted=o.name=='boots'
  for p in m.polygons:
   c=p.material_index;p.material_index=0 if booted or c==0 else 1
   for k in p.loop_indices:
    uv=m.uv_layers.active.data[k].uv
    if booted or c:uv.y=1-((int(c==2) if booted else c-1)+.02+.96*uv.y)/(2 if booted else 3)
  m.materials[0]=bootmat if booted else fabric;m.materials[1]=trim
  while len(m.materials)>2:m.materials.pop(index=2)
 b.ops.object.select_all(action='DESELECT')
 for ob in clothes:ob.select_set(True)
 b.ops.export_scene.gltf(filepath=os.path.abspath('public/models/v3/gear-'+s+'.glb'),use_selection=True,export_yup=True,export_image_format='JPEG',export_jpeg_quality=83)
 S.render.engine='CYCLES';S.cycles.samples=8;S.cycles.use_denoising=True;S.render.resolution_percentage=100;S.render.resolution_x=300;S.render.resolution_y=540
 S.world=b.data.worlds.new('studio');S.world.color=(.11,.12,.15)
 for x,y,z,e in [(-2,-2,3,240),(2,1,2,280),(0,2,1,65)]:
  b.ops.object.light_add(type='AREA',location=(x,y,z));o=b.context.object;o.data.energy=e;o.data.size=1.6;o.rotation_euler=(Vector((0,0,.8))-o.location).to_track_quat('-Z','Y').to_euler()
 b.ops.object.camera_add();C=S.camera=b.context.object;C.data.type='ORTHO';C.data.ortho_scale=1.65
 for k,(x,y,z) in enumerate([(0,-3,1),(1,3,1),(3,-.3,.6),(1,-3,-1),(3,-2,1)]):
  if k==4:
   for obj in [body,*clothes]:
    for v in obj.data.vertices:
     p=obj.matrix_world@v.co
     a=.85*min(1,max(0,(.99-.04*w-p.z)/.26))*min(1,max(0,(p.x+.025)/.05))
     y=p.y+.03;z=p.z-.9+.04*w
     p.y=y*cos(a)+z*sin(a)-.03;p.z=z*cos(a)-y*sin(a)+.9-.04*w
     v.co=obj.matrix_world.inverted()@p
    obj.data.update()
  C.location=(x,y,z);C.rotation_euler=(Vector((0,0,.75))-C.location).to_track_quat('-Z','Y').to_euler()
  S.render.filepath=os.path.abspath(D+str(R)+s+str(k)+'.png');b.ops.render.render(write_still=True)
