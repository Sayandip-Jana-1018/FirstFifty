"""Rebuild every GLB source (card, shards, envelope) and export raw GLBs to build/.

    blender -b assets-src/hero/hero.blend --python assets-src/hero/scripts/build_assets.py
or, in a live session through the connector:
    exec(open(r"<repo>/assets-src/hero/scripts/build_assets.py").read())
Then: cd assets-src/hero && node scripts/optimize_glb.mjs
"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(globals().get("__file__", r"C:\Users\Sayan\Desktop\FirstFifty\assets-src\hero\scripts\build_assets.py")))
sys.path.insert(0, HERE)
import common  # noqa: E402

for name in ("build_card.py", "build_shards.py", "build_envelope.py", "export_glb.py"):
    common.run_script(os.path.join(HERE, name))

if bpy_save := ("--save" in sys.argv or bool(os.environ.get("HERO_SAVE"))):
    import bpy
    bpy.ops.wm.save_mainfile()
