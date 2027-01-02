# Packs a model for the web page. SOURCE is a checkpoint number (0 to 3) or a .pt file from runs/.
#   python src/export.py 3 stage-3 nets/stage-3.js
# Every weight table is rounded to 1 byte (int8) with one scale per row,
# the small lists (biases, layer norms) kept as 4-byte numbers. Writes a .js file that a page can load, even from disk.
import base64, json, struct, sys, numpy as np, torch
sys.path.insert(0, __file__.rsplit('/', 1)[0]); from common import load
def pack(path):
    if str(path).isdigit(): from weights import load_stage; m = load_stage(int(path))
    else: m, _ = load(path)
    sd = {k: v.float().numpy() for k, v in m.state_dict().items()}
    head, parts, at = [], [], 0
    for k, v in sd.items():
        if v.ndim == 2:
            scale = np.abs(v).max(1) / 127 + 1e-12; q = np.clip(np.round(v / scale[:, None]), -127, 127).astype(np.int8)
            for kind, arr in (('s', scale.astype(np.float32)), ('q', q)):
                b = arr.tobytes(); pad = (-at - len(b)) % 4
                head.append([k, kind, list(v.shape), at]); parts.append(b + b'\0' * pad); at += len(b) + pad
        else:
            b = v.astype(np.float32).tobytes(); head.append([k, 'f', list(v.shape), at]); parts.append(b); at += len(b)
    return {'config': m.config, 'tensors': head}, b''.join(parts)
if __name__ == '__main__':
    src, name, out = sys.argv[1], sys.argv[2], sys.argv[3]
    info, data = pack(src)
    js = f'(window.STORY_FILES=window.STORY_FILES||{{}})[{json.dumps(name)}]={{info:{json.dumps(info)},data:"{base64.b64encode(data).decode()}"}};\n'
    open(out, 'w').write(js); print(out, len(data), 'bytes,', len(js), 'as text')
