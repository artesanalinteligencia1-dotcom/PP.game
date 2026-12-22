"""Builds every 3D model of the crewed missions and exports them for the game.

    blender --background --factory-startup --python art/blender/build.py -- [--preview <folder>]

Output: src/assets/models/moon.glb (one file, loaded once). `--preview` also renders pictures to check the shapes."""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import bpy  # noqa: E402
from mathutils import Vector  # noqa: E402

import astronaut  # noqa: E402
import capsule  # noqa: E402
import props  # noqa: E402
import satellite  # noqa: E402
import station  # noqa: E402
from kit import fresh  # noqa: E402

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = os.path.normpath(os.path.join(HERE, '../../src/assets/models/moon.glb'))

fresh()
bpy.context.scene.render.fps = 24
man = astronaut.build()
hands = astronaut.first_person_hands()
ship = props.lander()
cab = props.cockpit()
props.charm()
rocks = props.boulders()
crystals = props.ice()
capsule.build()
satellite.build()
station.build()

tris = {}
for o in bpy.data.objects:
    if o.type == 'MESH':
        o.data.calc_loop_triangles()
        tris[o.name] = len(o.data.loop_triangles)
print('TRIANGULOS', tris, 'total', sum(tris.values()))

os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, export_apply=False, export_normals=True, export_texcoords=False,
                          export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True,
                          export_animations=True, export_animation_mode='ACTIONS', export_force_sampling=True, export_optimize_animation_size=True, export_skins=True,
                          export_extras=False, export_cameras=False, export_lights=False)
print('EXPORTADO', OUT, round(os.path.getsize(OUT) / 1024), 'KB')

if '--preview' in args:
    folder = args[args.index('--preview') + 1]
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_EEVEE'
    sc.render.resolution_x, sc.render.resolution_y = 760, 760
    sc.render.film_transparent = False
    w = bpy.data.worlds.new('w')
    sc.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.22, 0.23, 0.28, 1)
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy = 4
    sun.rotation_euler = (0.9, 0.1, 0.7)
    sc.collection.objects.link(sun)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    sc.collection.objects.link(cam)
    sc.camera = cam

    def shot(name, show, at, frm, lens=50):
        for o in bpy.data.objects:
            if o.type in ('MESH', 'EMPTY'):
                o.hide_render = not any(o.name.startswith(s) or (o.parent and o.parent.name.startswith(s) and s != 'Astronaut') for s in show)
        cam.location = Vector(frm)
        cam.rotation_euler = (Vector(at) - Vector(frm)).to_track_quat('-Z', 'Y').to_euler()
        cam.data.lens = lens
        cam.data.clip_start = 0.01
        sc.render.filepath = os.path.join(folder, name + '.png')
        bpy.ops.render.render(write_still=True)

    def act(name, frame):
        man.animation_data.action = bpy.data.actions[name]
        sc.frame_set(frame)

    if '--eva' in args:
        for i in range(6):
            o = bpy.data.objects['Eva_panel'] if i == 0 else bpy.data.objects['Eva_panel'].copy()
            if i:
                sc.collection.objects.link(o)
                o.name = f'Eva_panel{i}'
            o.location, o.rotation_euler = (1.38 + 1.55 * i, 0, 0), (0, 0, 0.25 * (-1) ** i)
        for n, at in (('Eva_strap0', (1.95, -1, 0.3)), ('Eva_strap1', (1.95, -1, 0.3)), ('Eva_latch', (1.55, -1.6, -1.25)), ('Eva_lever', (1.67, -1.68, -1.25)), ('Eva_memory', (0, 5.6, 1.15))):
            bpy.data.objects[n].location = at
        sat = ['Eva_body', 'Eva_name', 'Eva_panel', 'Eva_latch', 'Eva_lever', 'Eva_memory', 'Eva_strap']
        shot('eva_sat', sat, (1.6, 0, -0.6), (6.5, -14, 3.5), 40)
        shot('eva_back', sat, (0, 2.5, 0.4), (-7, 11, 4.5), 42)
        shot('eva_near', sat, (1.2, -1.4, -0.4), (2.6, -5.6, 0.5), 40)
        shot('eva_ship', ['Eva_ship'], (0, -2.5, 0), (4.5, 6.5, 2.2), 45)
        shot('eva_tools', ['Eva_cutter', 'hand_R'], (0, -0.2, 0), (0.5, 0.6, 0.6), 45)
        shot('eva_arm', ['Eva_arm_R', 'hand_R'], (0, 0, 0), (0.5, 0.6, 0.6), 45)
        for a, f in (('Fix', 14), ('Tumble', 0), ('Hold', 0)):
            act(a, f)
            shot('eva_' + a, ['suit', 'pack', 'keep_chicho'], (0, 0, 1.0), (2.6, -3.0, 1.5), 50)
        print('LISTO')
        sys.exit()

    if '--sta' in args:
        sun.data.energy = 2.5
        if '--front' in args:
            shot('sta_front', ['Sta_out', 'Sta_name'], (0, 0, 0), (0.6, -5.2, 0.4), 40)
            sys.exit()
        shot('sta_front', ['Sta_out', 'Sta_name'], (0, 0, 0), (0.6, -5.2, 0.4), 40)
        shot('sta_all', ['Sta_out', 'Sta_name'], (0, 9, 0), (13, -13, 6), 40)
        torch = bpy.data.objects.new('torch', bpy.data.lights.new('torch', 'POINT'))
        torch.data.energy = 60
        sc.collection.objects.link(torch)
        sun.data.energy = 0
        for name, y, look in (('sta_in1', 0.6, 6), ('sta_node', 7.6, 12), ('sta_far', 13, 22), ('sta_window', 9.6, None)):
            torch.location = (0.1, y + 0.4, 0.2)
            shot(name, ['Sta_in', 'Sta_lamps'], (0, look, 0) if look else (-2, 10, 0), (0.2 if look else 1.1, y, 0.05), 20)
        torch.location = (0.4, -1.2, 0.5)
        shot('sta_hatch', ['Sta_hatch'], (0.66, 0, 0), (0.3, -1.8, 0.3), 45)
        for i, n in enumerate(('Sta_junk0', 'Sta_junk1', 'Sta_junk2', 'Sta_junk3')):
            bpy.data.objects[n].location = (-0.6 + i * 0.42, 0, -0.6)
        for n in ('Sta_joined',):
            bpy.data.objects[n].location = (0.9, 0, 0)
        shot('sta_bits', ['Sta_plug', 'Sta_loose', 'Sta_led', 'Sta_joined', 'Sta_junk'], (0.2, 0, -0.2), (0.3, -2.3, 0.2), 45)
        print('LISTO')
        sys.exit()

    act('Idle', 0)
    shot('bl_front', ['suit', 'keep_franchesca'], (0, 0, 1.0), (1.3, -3.6, 1.45), 60)
    shot('bl_back', ['suit', 'keep_chicho'], (0, 0, 1.0), (-1.5, 3.5, 1.6), 60)
    act('Walk', 0)
    shot('bl_walk', ['suit', 'keep_roberto'], (0, 0, 1.0), (3.4, -1.7, 1.3), 60)
    act('Hurt', 18)
    shot('bl_hurt', ['suit', 'keep_goicochea'], (0, 0.1, 0.5), (2.6, -2.4, 1.6), 55)
    act('Sit', 0)
    man.location, man.rotation_euler = (0.96, -0.05, -1.735), (0, 0, math.pi)
    seat = ['suit', 'Cap', 'Capsule']
    shot('bl_cap1', seat, (0, 1, 0.02), (0, 0, 0), 24)
    shot('bl_cap2', seat, (0.9, 0.35, -0.2), (-0.1, 0, 0), 22)
    shot('bl_cap3', seat, (-0.9, 0.7, 0.1), (0.1, -0.1, 0), 24)
    man.location, man.rotation_euler = (0, 0, 0), (0, 0, 0)
    shot('bl_lander', ['Lander'], (0, 0, 3.0), (7.5, -13.5, 4.2), 50)
    shot('bl_cockpit', ['Cockpit'], (0, 1, 0), (0, 0, 0), 18)
    shot('bl_hands', ['hand_R'], (0, 0, 0), (0.45, 0.5, 0.45), 50)
    for i, o in enumerate(rocks):
        o.location = ((i % 3) * 2.6, (i // 3) * 2.8, 0)
    for i, o in enumerate(crystals):
        o.location = (i * 2.6, -3.0, 0)
    shot('bl_rocks', ['Rock', 'Ice'], (2.6, 0, 0.2), (4.5, -9.5, 5.5), 50)
print('LISTO')
