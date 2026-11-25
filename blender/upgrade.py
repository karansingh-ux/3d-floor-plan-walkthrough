import bpy, math, random
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parent
S=bpy.context.scene
UNIT=.3048/19.43
def xyz(x,z,h):return Vector(((x-456)*UNIT,(300-z)*UNIT,h))
def mat(name,color,rough=.47,metal=0):
    m=bpy.data.materials.new(name);m.use_nodes=True;m.diffuse_color=(*color,1)
    bs=m.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value=(*color,1);bs.inputs['Roughness'].default_value=rough;bs.inputs['Metallic'].default_value=metal
    return m
def solid(name,p,dimensions,m,role=None,bevel=0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=xyz(*p));o=bpy.context.object
    o.name=name;o.dimensions=dimensions;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    o.data.materials.append(m)
    if role:o['preview_role']=role
    if bevel:
        b=o.modifiers.new('Soft edges','BEVEL');b.width=bevel;b.segments=2
        o.modifiers.new('Weighted normals','WEIGHTED_NORMAL')
    return o
def cylinder(name,p,r,h,m,role):
    bpy.ops.mesh.primitive_cylinder_add(vertices=36,radius=r,depth=h,location=xyz(*p));o=bpy.context.object
    o.name=name;o.data.materials.append(m);o['preview_role']=role
    for f in o.data.polygons:f.use_smooth=len(f.vertices)==4
    b=o.modifiers.new('Chamfer','BEVEL');b.width=min(.009,h*.18);b.segments=3
    o.modifiers.new('Weighted normals','WEIGHTED_NORMAL')
    return o

# Give the sofa real clearance from the glazing and stop the door leaf slicing the jamb.
for obj in S.objects:
    if obj.name.startswith(('Sofa ','Top cushion piping')):
        obj.location.y+=.145
    if obj.name.startswith('Botanical container plant 2'):
        obj['preview_role']='wind-plant'
    if obj.name.startswith('Canopy tree'):
        obj['preview_role']='wind-tree'
    if obj.name.startswith(('Left gathered terrace linen','Right gathered terrace linen','Dining window gathered linen','Dining window sheer','Living side sheer')):
        obj['preview_role']='wind-curtain'

# Use the original UV-authored chair surface, including its fabric and grain.
before=set(S.objects)
bpy.ops.import_scene.gltf(filepath=str(ROOT.parent/'balcony'/'assets'/'dining_chair_02'/'asset.gltf'))
imported=[o for o in S.objects if o not in before]
finish=next(o.data.materials[0] for o in imported if o.type=='MESH')
for obj in S.objects:
    if obj not in imported and obj.name.startswith('Dining chair') and obj.type=='MESH':
        obj.data.materials[0]=finish
for obj in imported:bpy.data.objects.remove(obj,do_unlink=True)

black=bpy.data.materials['Textured espresso aluminum']
fanwood=bpy.data.materials['Open-pore walnut veneer']
milk=mat('Fan opal diffuser',(.78,.70,.56),.35)
cylinder('Fan ceiling canopy',(365,410,2.722),.112,.073,black,'ceiling')
cylinder('Fan downrod',(365,410,2.621),.023,.155,black,'ceiling')
cylinder('Fan stationary motor',(365,410,2.511),.147,.091,black,'ceiling')
cylinder('Fan opal cap',(365,410,2.455),.101,.027,milk,'ceiling')
cylinder('Fan rotor flange',(365,410,2.537),.152,.027,black,'ceiling')
points=[(.107,-.044),(.205,-.072),(.36,-.094),(.54,-.080),(.712,-.044),(.766,-.017),(.739,.052),(.60,.089),(.40,.094),(.205,.063)]
verts=[];faces=[];uv=[]
for j in range(3):
    theta=j*math.tau/3
    n=len(points);start=len(verts)
    for level in [-1,1]:
        for x,y in points:
            z=level*(.011-.006*x/.766)+.028*(y/.094)
            verts.append((math.cos(theta)*x-math.sin(theta)*y,math.sin(theta)*x+math.cos(theta)*y,z))
            uv.append((x/.8,(y+.105)/.21))
    faces.append(tuple(start+i for i in reversed(range(n))))
    faces.append(tuple(start+n+i for i in range(n)))
    for i in range(n):
        k=(i+1)%n
        faces.append((start+i,start+k,start+n+k,start+n+i))
mesh=bpy.data.meshes.new('Three shaped fan blades')
mesh.from_pydata(verts,[],faces);mesh.update()
muv=mesh.uv_layers.new(name='UVMap')
for f in mesh.polygons:
    for j in f.loop_indices:muv.data[j].uv=uv[mesh.loops[j].vertex_index]
o=bpy.data.objects.new('Fan rotor',mesh);S.collection.objects.link(o);o.location=xyz(365,410,2.536)
o.data.materials.append(fanwood);o['preview_role']='fan-rotor'
bevel=o.modifiers.new('Rounded blade edge','BEVEL');bevel.width=.004;bevel.segments=3
o.modifiers.new('Weighted blade normals','WEIGHTED_NORMAL')

# A short common hallway closes the blue void visible through the entry.
entry=bpy.data.materials['Warm chalk plaster']
floor=bpy.data.materials['Honed warm marble tiles']
for p,size,m in [
    ((779,304,-.083),(1.00,1.20,.158),floor),
    ((811,304,1.35),(.15,1.20,2.70),entry),
    ((779,263,1.35),(1.00,.12,2.70),entry),
    ((779,345,1.35),(1.00,.12,2.70),entry),
    ((779,304,2.72),(1.00,1.20,.13),entry),
]:solid('Common entry landing',p,size,m)

# An actual street at the base of the skyline, with a quieter dark surface and lane marks.
road=mat('Road asphalt',(.064,.070,.072),.92)
paint=mat('Road painted markings',(.54,.47,.36),.84)
concrete=mat('City sidewalk aggregate',(.22,.24,.23),.84)
for px,pz,w,d in [(-551,430,7.4,37),(-660,-860,6.1,17.1)]:
    solid('Neighbourhood road',(px,pz,-9.217),(w,d,.027),road,'outside')
    solid('Pedestrian pavement',(px+((w+.94)/2)/UNIT,pz,-9.186),(.94,d,.071),concrete,'outside')
    solid('Opposite pavement',(px-((w+.94)/2)/UNIT,pz,-9.186),(.94,d,.071),concrete,'outside')
    for j in range(int(d/3.6)):
        z=pz+(j+.5-int(d/3.6)/2)*3.6/UNIT
        solid('Road lane dash',(px,z,-9.20),(.08,1.39,.009),paint,'outside')

randomizer=random.Random(818)
windows=bpy.data.materials.new('Occupied apartment windows')
windows.use_nodes=True
bs=windows.node_tree.nodes.get('Principled BSDF')
bs.inputs['Base Color'].default_value=(.18,.22,.25,1)
bs.inputs['Roughness'].default_value=.52
bs.inputs['Emission Color'].default_value=(.90,.43,.15,1)
bs.inputs['Emission Strength'].default_value=0
for obj in S.objects:
    if obj.name.startswith('Recessed skyline glass') and randomizer.random()<.25:
        obj.data.materials[0]=windows

def practical(name,x,z,h,aim,energy,size,color):
    a=bpy.data.lights.new(name,'AREA');a.energy=energy;a.shape='DISK';a.size=size;a.color=color
    ob=bpy.data.objects.new(name,a);S.collection.objects.link(ob);ob.location=xyz(x,z,h)
    ob.rotation_euler=(xyz(*aim)-ob.location).to_track_quat('-Z','Y').to_euler()
    ob.visible_camera=False;ob.visible_transmission=False
    return ob
practical('Evening common hall practical',775,302,2.59,(781,306,.8),21,.28,(1,.72,.45))
practical('Evening terrace lantern bounce',66,254,.19,(135,280,.7),0,.21,(1,.67,.34))
practical('Evening terrace wall light',152,485,2.42,(116,457,.38),0,.39,(1,.63,.32))
practical('Evening soft exterior fill',77,321,4.4,(214,355,.82),0,3.2,(.50,.65,1.0))
# Bring the bedroom nightstand out of the window recess.
for obj in S.objects:
    if obj.name.startswith(('Bedroom nightstand','Bedside lamp base','Bedside lampshade','Bedside practical')) and obj.location.x>xyz(690,0,0).x:
        obj.location.x-=.085

bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'Balcony Residence - Atmosphere.blend'))

def select(objects):
    bpy.ops.object.select_all(action='DESELECT')
    for ob in objects:ob.select_set(True)
    bpy.context.view_layer.objects.active=objects[0]
meshes=[o for o in S.objects if o.type in {'MESH','CURVE'}]
select(meshes)
bpy.ops.object.convert(target='MESH')
static=[o for o in bpy.context.selected_objects if 'preview_role' not in o]
others=[o for o in bpy.context.selected_objects if 'preview_role' in o]
city=[o for o in others if o.get('preview_role')=='outside']
if city:
    keep=[o for o in others if o not in city]
    select(city);bpy.ops.object.join()
    c=bpy.context.object;c.name='City exterior';c['preview_role']='outside'
    others=keep+[c]
select(static);bpy.ops.object.join()
baked=bpy.context.object;baked.name='Lightmapped interior';baked['preview_role']='baked'
base=baked.data.uv_layers.get('UVMap') or baked.data.uv_layers.new(name='UVMap')
uv=baked.data.uv_layers.new(name='LightUV',do_init=True)
baked.data.uv_layers.active=uv
bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(67),island_margin=.0019,area_weight=.18,correct_aspect=False,scale_to_bounds=True)
bpy.ops.object.mode_set(mode='OBJECT')
image=bpy.data.images.new('Diffuse light state',1280,1280,alpha=False,float_buffer=True)
image.colorspace_settings.name='Linear Rec.709'
bake_nodes=[]
for slot in baked.material_slots:
    m=slot.material
    if m and m.use_nodes:
        nodes=m.node_tree.nodes;n=nodes.new('ShaderNodeTexImage');n.image=image;nodes.active=n
        bake_nodes.append((nodes,n))
S.render.engine='CYCLES';S.cycles.samples=15;S.cycles.use_denoising=False
S.cycles.max_bounces=5;S.cycles.diffuse_bounces=3
S.render.bake.margin=5;S.render.bake.use_clear=True
def bake(name):
    select([baked])
    print('Baking '+name,flush=True)
    bpy.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT','INDIRECT'},margin=5,uv_layer=uv.name)
    image.filepath_raw=str(ROOT/(name+'.exr'));image.file_format='OPEN_EXR';image.save()
bake('day')
background=S.world.node_tree.nodes.get('Background')
for link in list(background.inputs[0].links):S.world.node_tree.links.remove(link)
background.inputs[0].default_value=(.065,.097,.19,1);background.inputs[1].default_value=.19
for o in S.objects:
    if o.type!='LIGHT':continue
    if o.data.type=='SUN' or o.name.startswith(('Window bounce','South window bounce','Bedroom window bounce')):
        o.data.energy*=.045
    elif o.name.startswith('Evening terrace lantern'):
        o.data.energy=15
    elif o.name.startswith('Evening terrace wall'):
        o.data.energy=48
    elif o.name.startswith('Evening soft exterior'):
        o.data.energy=14
    elif o.name.startswith(('Warm ceiling cove','Dining pendant glow','Lounge table lamp','Bedside practical','Media wall wash','Under-cabinet strip bounce')):
        o.data.energy*=1.30
    else:o.data.energy*=.64
bake('night')
for nodes,node in bake_nodes:nodes.remove(node)
baked.data.uv_layers.active=base;base.active_render=True
select([baked]+others)
bpy.ops.export_scene.gltf(filepath=str(ROOT/'apartment.glb'),export_format='GLB',use_selection=True,export_extras=True,export_cameras=False,export_lights=False,export_yup=True)
print('Apartment geometry and both lighting states exported',flush=True)
