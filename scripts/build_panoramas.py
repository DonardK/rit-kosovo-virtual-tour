"""Build the tour's panoramas from the real 360° captures.

Each capture in FIRSTFLOOR_3D/ is a .glb: a sphere mesh whose only texture is
an 8192x4096 equirectangular JPEG. This script pulls that JPEG out, rotates it
horizontally so the node's walking direction (`pano.forward` in tour.json, in
degrees from the image centre, + = right) lands at yaw 0, and writes
  public/panos/<id>.jpg      4096x2048 (full)
  public/panos/<id>_low.jpg  1024x512  (instant first paint)
Plain .jpg/.png equirectangular files work as `pano.file` too.

Usage: python scripts/build_panoramas.py [source_dir] [out_dir] [node_id ...]
(defaults: ../../FIRSTFLOOR_3D relative to this script, and public/panos)
"""
import json, os, struct, sys
import cv2
import numpy as np

PW, PH = 4096, 2048
LW, LH = 1024, 512


def glb_image(path):
    """Return the bytes of the first embedded image in a binary glTF file."""
    b = open(path, 'rb').read()
    magic, _, _ = struct.unpack('<4sII', b[:12])
    if magic != b'glTF':
        raise ValueError(f'{path}: not a GLB file')
    json_len = struct.unpack('<I', b[12:16])[0]
    gltf = json.loads(b[20:20 + json_len])
    bin_start = 20 + json_len + 8  # skip BIN chunk header
    img = gltf['images'][0]
    view = gltf['bufferViews'][img['bufferView']]
    off = bin_start + view.get('byteOffset', 0)
    return b[off:off + view['byteLength']]


def load(path):
    if path.lower().endswith('.glb'):
        data = np.frombuffer(glb_image(path), np.uint8)
        img = cv2.imdecode(data, cv2.IMREAD_COLOR)
    else:
        img = cv2.imread(path, cv2.IMREAD_COLOR)
    if img is None:
        raise ValueError(f'{path}: could not decode image')
    return img


def build(src, forward):
    pano = cv2.resize(src, (PW, PH), interpolation=cv2.INTER_AREA)
    # output column for yaw t samples the source at yaw t + forward
    shift = int(round(forward / 360 * PW))
    return np.roll(pano, -shift, axis=1)


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    src_dir = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', '..', 'FIRSTFLOOR_3D')
    out_dir = sys.argv[2] if len(sys.argv) > 2 else os.path.join(here, '..', 'public', 'panos')
    os.makedirs(out_dir, exist_ok=True)
    data = json.load(open(os.path.join(here, '..', 'src', 'data', 'tour.json'), encoding='utf-8'))
    only = set(sys.argv[3:])
    for node in data['nodes']:
        if only and node['id'] not in only:
            continue
        p = node['pano']
        pano = build(load(os.path.join(src_dir, p['file'])), p.get('forward', 0))
        cv2.imwrite(os.path.join(out_dir, f"{node['id']}.jpg"), pano,
                    [cv2.IMWRITE_JPEG_QUALITY, 82, cv2.IMWRITE_JPEG_PROGRESSIVE, 1])
        low = cv2.resize(pano, (LW, LH), interpolation=cv2.INTER_AREA)
        cv2.imwrite(os.path.join(out_dir, f"{node['id']}_low.jpg"), low, [cv2.IMWRITE_JPEG_QUALITY, 70])
        print('built', node['id'])


if __name__ == '__main__':
    main()
