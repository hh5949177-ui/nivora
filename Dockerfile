FROM python:3.12-slim
WORKDIR /app
ENV PYTHONUNBUFFERED=1 PORT=8000
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
EXPOSE 8000
# 1 worker + banyak thread: cache di memori dipakai bersama & streaming musik/video tidak terputus
CMD ["sh", "-c", "gunicorn app:app --worker-class gthread --workers 1 --threads 24 --timeout 0 --keep-alive 30 --bind 0.0.0.0:${PORT}"]
