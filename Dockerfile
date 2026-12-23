FROM python:3.10-slim

# System dependencies for audio decoding/encoding
RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    libsndfile1 \
    && rm -rf /var/lib/apt/lists/*

# Create non-root user (required by Hugging Face Spaces)
RUN useradd -m -u 1000 user

WORKDIR /home/user/app

COPY requirements.txt ./
RUN pip install --no-cache-dir --upgrade pip \
    && pip install --no-cache-dir -r requirements.txt

COPY --chown=user:user app ./app
COPY --chown=user:user static ./static

USER user

ENV HOME=/home/user \
    PATH="/home/user/.local/bin:${PATH}" \
    TORCH_HOME=/home/user/.cache/torch \
    STEM_STUDIO_DATA_DIR=/tmp/stem-studio-data \
    PYTHONUNBUFFERED=1

# Pre-download default 6-stem Demucs model so students don't wait on first run
RUN python -c "from demucs.pretrained import get_model; get_model('htdemucs_6s')"

EXPOSE 7860

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "7860"]
