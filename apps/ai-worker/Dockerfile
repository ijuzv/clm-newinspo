# Python Lambda — document extract + Bedrock summarize.
# Shelf base bundles LibreOffice for legacy .doc conversion (see legacy_office.py).
FROM public.ecr.aws/shelf/lambda-libreoffice-base:26.2-python3.12-x86_64

# Set Lambda runtime cache dirs to /tmp to prevent read-only filesystem errors
ENV HOME=/tmp
ENV TMPDIR=/tmp

# rapidocr/opencv need libGL; LibreOffice base omits these (see CloudWatch libGL.so.1 errors).
# Also install Google Noto Arabic fonts for proper Arabic doc rendering and PDF conversion.
RUN dnf install -y \
    libgomp glib2 libxcb libX11 libXext libXrender mesa-libGL \
    google-noto-sans-arabic-vf-fonts google-noto-naskh-arabic-vf-fonts \
    && dnf clean all

COPY requirements.txt ${LAMBDA_TASK_ROOT}/
RUN pip install --no-cache-dir -r requirements.txt

# Bake English + Arabic RapidOCR models into the image. At runtime Lambda's
# site-packages is read-only; missing Arabic models otherwise fail with:
#   [Errno 30] Read-only file system: '.../arabic_PP-OCRv*_rec_mobile.onnx'
# and Arabic scans/images end as SUMMARY_UNAVAILABLE.
# We also run a dummy inference on both engines during build to guarantee all
# models, classification nets, and character dictionaries are fully cached.
RUN python - <<'PY'
import numpy as np
from rapidocr import LangDet, LangRec, ModelType, OCRVersion, RapidOCR

# English (same params as ocr_router._EN_PARAMS)
ocr_en = RapidOCR(
    params={
        "Det.lang_type": LangDet.EN,
        "Rec.lang_type": LangRec.EN,
        "Det.model_type": ModelType.SMALL,
        "Rec.model_type": ModelType.SMALL,
        "Det.ocr_version": OCRVersion.PPOCRV6,
        "Rec.ocr_version": OCRVersion.PPOCRV6,
    }
)
# Arabic recognition (same params as ocr_router._AR_PARAMS)
ocr_ar = RapidOCR(
    params={
        "Det.lang_type": LangDet.EN,
        "Rec.lang_type": LangRec.ARABIC,
        "Rec.model_type": ModelType.MOBILE,
        "Rec.ocr_version": OCRVersion.PPOCRV5,
    }
)

dummy = np.zeros((64, 64, 3), dtype=np.uint8)
ocr_en(dummy)
ocr_ar(dummy)
print("rapidocr en+ar models cached and verified")
PY

COPY src ${LAMBDA_TASK_ROOT}/src

CMD ["src.main.handler"]

