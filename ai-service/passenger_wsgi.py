import os
import sys

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
if BASE_DIR not in sys.path:
    sys.path.insert(0, BASE_DIR)

# Batasi jumlah thread BLAS/OpenMP sebelum numpy & onnxruntime dimuat
# agar tidak melewati batas proses (NPROC) di shared hosting CloudLinux/cPanel.
os.environ.setdefault("OMP_NUM_THREADS", "1")
os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")
os.environ.setdefault("MKL_NUM_THREADS", "1")
os.environ.setdefault("NUMEXPR_NUM_THREADS", "1")

from a2wsgi import ASGIMiddleware
from app import app

application = ASGIMiddleware(app)
