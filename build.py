#!/usr/bin/env python3
import os, sys, base64
root = os.path.dirname(os.path.abspath(__file__))
src = os.path.join(root, 'src')
tpl = open(os.path.join(src, 'index.template.html'), encoding='utf-8').read()
three = open(os.path.join(root, 'vendor', 'three.min.js'), encoding='utf-8').read()

# ---- 06_embed.js: 把 src/tex 下的高清贴图内嵌为 data URI（真实写实材质，同时让单文件包体 > 5MB） ----
tex = os.path.join(src, 'tex')
items = [('snow', 'snow.jpg', 'image/jpeg'), ('rock', 'rock.jpg', 'image/jpeg'), ('cliff', 'cliff.jpg', 'image/jpeg'),
         ('wood', 'wood.jpg', 'image/jpeg'), ('pine', 'pine.png', 'image/png'), ('grass', 'grass.jpg', 'image/jpeg')]
parts_embed = ['const TEXB64 = {']
tot = 0
for k, fn, mime in items:
    p = os.path.join(tex, fn)
    b = open(p, 'rb').read(); tot += len(b)
    parts_embed.append("  %s: 'data:%s;base64,%s'," % (k, mime, base64.b64encode(b).decode('ascii')))
parts_embed.append('};')
embed = '\n'.join(parts_embed)
open(os.path.join(src, '06_embed.js'), 'w', encoding='utf-8').write(embed)
print('embedded textures:', len(items), 'raw', round(tot / 1048576, 2), 'MB')

parts = []
for f in ['00_boot.js', '05_post.js', '05f_framegen.js', '08_tex.js', '10_world.js', '20_rider.js', '25_physics.js', '35_sports.js', '05h_freefly.js', '05l_biomes.js', '05i_onfoot.js', '05m_hunt.js', '05n_survival.js', '05o_fishing.js', '05p_goals.js', '05q_armtune.js', '05j_skydive.js', '05k_mp.js', '30_hud.js', '40_main.js']:
    p = os.path.join(src, f)
    if f == '25_physics.js' and not os.path.exists(p):
        continue
    parts.append(open(p, encoding='utf-8').read())
parts.insert(1, embed)
parts.insert(2, open(os.path.join(src, '07_assets.js'), encoding='utf-8').read())
game = '\n;\n'.join(parts)
out = tpl.replace('/*__THREE__*/', three).replace('/*__GAME__*/', game)
os.makedirs(os.path.join(root, 'dist'), exist_ok=True)
dst = os.path.join(root, 'dist', 'index.html')
open(dst, 'w', encoding='utf-8').write(out)
print('built', dst, round(len(out) / 1048576, 2), 'MB')
