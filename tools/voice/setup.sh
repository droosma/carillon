#!/bin/sh
# Everything the voices need, in .cache/voice only: a Python of its own and three open models, about 17 GB. Needs uv and an NVIDIA card.
set -e
cd "$(dirname "$0")/../.." && mkdir -p .cache/voice && cd .cache/voice
export UV_CACHE_DIR="$PWD/uv-cache" HF_HOME="$PWD/models" HF_HUB_DISABLE_TELEMETRY=1
nice -n 10 uv venv --python 3.12 env
nice -n 10 uv pip install --python env/bin/python torch torchaudio --index-url https://download.pytorch.org/whl/cu130 || nice -n 10 uv pip install --python env/bin/python torch torchaudio --index-url https://download.pytorch.org/whl/cu128
nice -n 10 uv pip install --python env/bin/python qwen-tts soundfile numpy lameenc "huggingface_hub[hf_xet]"
env/bin/python -c "import torch;print('torch',torch.__version__,'cuda',torch.cuda.is_available(),torch.cuda.get_device_name(0) if torch.cuda.is_available() else '')"
for m in Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign Qwen/Qwen3-TTS-12Hz-1.7B-Base openai/whisper-large-v3-turbo; do nice -n 10 env/bin/python -c "from huggingface_hub import snapshot_download as d;import sys;print(d(sys.argv[1],ignore_patterns=['*.msgpack','*.h5','*fp32*','*.onnx']))" $m; done
echo ALL SET
