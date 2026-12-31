#!/usr/bin/env python3
"""生成更新清单：读 apk/AndroidManifest.xml 的 versionName/versionCode + 已打好的 APK（主包/alt 包）
写出仓库根 update/latest.json，并同步到 dist/web/update/latest.json（供网页版检查更新与 Pages 部署）。

用法：python3 tools/make_latest.py [--notes "更新说明"]
打 APK 会复制 dist/web 进 APK 资源，而 build_apk.sh 已删除 assets/web/update，因此不会形成“清单写进包里”的循环。
"""
import hashlib
import json
import os
import re
import shutil
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MANIFEST = os.path.join(ROOT, 'apk', 'AndroidManifest.xml')
GITHUB_BASE = 'https://github.com/2cn79nfpnb-png/snowrush/releases/download'
PAGE_URL = 'https://2cn79nfpnb-png.github.io/snowrush/'


def sha256_of(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def main():
    notes = '自带更新：暂停菜单「检查更新」可检测新版本并下载安装新包；网页版发现新版本可一键刷新。'
    args = sys.argv[1:]
    if '--notes' in args:
        notes = args[args.index('--notes') + 1]

    m = open(MANIFEST, encoding='utf-8').read()
    ver_name = re.search(r'android:versionName="([^"]+)"', m).group(1)
    ver_code = int(re.search(r'android:versionCode="(\d+)"', m).group(1))
    tag = 'v' + ver_name

    main_apk = os.path.join(ROOT, 'dist', '极限运动模拟器-XTREME-v%s-build%d.apk' % (ver_name, ver_code))
    alt_apk = os.path.join(ROOT, 'dist', '极限运动模拟器-XTREME-v%s-build%d-alt.apk' % (ver_name, ver_code))
    if not os.path.exists(main_apk):
        raise SystemExit('缺少主 APK：%s（先打 APK）' % main_apk)

    main_name = 'XTREME-v%s-build%d.apk' % (ver_name, ver_code)
    alt_name = 'XTREME-v%s-build%d-alt.apk' % (ver_name, ver_code)
    data = {
        'versionCode': ver_code,
        'versionName': ver_name,
        'apkUrl': '%s/%s/%s' % (GITHUB_BASE, tag, main_name),
        'apkAltUrl': '%s/%s/%s' % (GITHUB_BASE, tag, alt_name),
        'sha256': sha256_of(main_apk),
        'size': os.path.getsize(main_apk),
        'notes': notes,
        'pageUrl': PAGE_URL,
    }
    if os.path.exists(alt_apk):
        data['sha256Alt'] = sha256_of(alt_apk)
        data['sizeAlt'] = os.path.getsize(alt_apk)

    os.makedirs(os.path.join(ROOT, 'update'), exist_ok=True)
    out = os.path.join(ROOT, 'update', 'latest.json')
    txt = json.dumps(data, ensure_ascii=False, indent=2) + '\n'
    open(out, 'w', encoding='utf-8').write(txt)
    os.makedirs(os.path.join(ROOT, 'dist', 'web', 'update'), exist_ok=True)
    shutil.copyfile(out, os.path.join(ROOT, 'dist', 'web', 'update', 'latest.json'))
    print(txt)
    print('written:', out)


if __name__ == '__main__':
    main()
