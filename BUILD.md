# Building BlunMiner

1. Kernels: `pip install nvidia-cuda-nvrtc-cu12==12.9.86` then `python3 tools/build_kernels.py`
   (writes `src/blun_kernels_gen.h`: cubins sm_50..sm_120 + PTX compute_50).
2. Engine (`pip install ziglang`):
   - Linux:   `python3 -m ziglang c++ -target x86_64-linux-gnu.2.17 -O2 -std=c++17 -Isrc src/blun_host.cpp -o build/blun_gpu -lpthread -ldl`
   - Windows: `python3 -m ziglang c++ -target x86_64-windows-gnu -O2 -std=c++17 -Isrc src/blun_host.cpp -o build/blun_gpu.exe`
   No CUDA toolkit is needed: the engine loads the CUDA driver (nvcuda.dll / libcuda.so.1) at run time.
3. Packages: `BLOKUN_REPO=<clone of lumenluz/blokun at 09877a2> NODE_DIR=<folder with node-v24.14.1 archives + SHASUMS256.txt> tools/make_packages.sh`
