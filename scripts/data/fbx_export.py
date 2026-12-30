# Exporte les maillages d un fichier FBX (repere du monde) : nom, sommets, triangles. Module bpy (pip install bpy).
# usage : python3 fbx_export.py <fichier.fbx> <sortie sans extension>
import bpy,sys,json,numpy as np,os
src,out=sys.argv[-2:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=src,use_anim=False)
dg=bpy.context.evaluated_depsgraph_get()
items=[];blob=bytearray()
for o in bpy.data.objects:
    if o.type!='MESH':
        items.append(dict(name=o.name,type=o.type,parent=o.parent.name if o.parent else None)); continue
    m=o.data; m.calc_loop_triangles()
    v=np.empty(len(m.vertices)*3,np.float32); m.vertices.foreach_get('co',v)
    M=np.array(o.matrix_world); v=v.reshape(-1,3); v=(v@M[:3,:3].T+M[:3,3]).astype(np.float32)
    t=np.empty(len(m.loop_triangles)*3,np.uint32); m.loop_triangles.foreach_get('vertices',t)
    if np.linalg.det(M[:3,:3])<0: t=t.reshape(-1,3)[:,::-1].reshape(-1)
    a=len(blob); blob+=v.tobytes(); b=len(blob); blob+=t.astype(np.uint32).tobytes()
    items.append(dict(name=o.name,type='MESH',parent=o.parent.name if o.parent else None,v=len(v),t=len(t)//3,vo=a,to=b,min=v.min(0).tolist() if len(v) else None,max=v.max(0).tolist() if len(v) else None,mat=[s.name for s in m.materials if s][:3]))
json.dump(items,open(out+'.json','w')); open(out+'.bin','wb').write(blob); print('OK',src,len(items))
