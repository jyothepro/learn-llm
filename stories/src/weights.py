# Reads the saved models in checkpoints/ (safetensors files) into the PyTorch model.
import json, os, torch
from safetensors.torch import load_file, save_file
from model import GPT
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NAMES = {0: 'stage-0-untrained', 1: 'stage-1-pretrained', 2: 'stage-2-fine-tuned', 3: 'stage-3-practiced'}
def load_stage(stage):
    path = os.path.join(ROOT, 'checkpoints', NAMES[stage] + '.safetensors'); w = load_file(path)
    config = json.load(open(os.path.join(ROOT, 'checkpoints', 'config.json')))
    m = GPT(**config); m.load_state_dict({k: v.float() for k, v in w.items()}); m.eval(); return m
def save_stage(m, stage):
    os.makedirs(os.path.join(ROOT, 'checkpoints'), exist_ok=True)
    save_file({k: v.half().contiguous() for k, v in m.state_dict().items()}, os.path.join(ROOT, 'checkpoints', NAMES[stage] + '.safetensors'), metadata={'stage': NAMES[stage]})
    json.dump(m.config, open(os.path.join(ROOT, 'checkpoints', 'config.json'), 'w'), indent=1)
