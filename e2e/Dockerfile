# Chromium y Playwright ya vienen en la imagen; la versión debe coincidir con requirements.txt.
FROM mcr.microsoft.com/playwright/python:v1.65.3-noble
WORKDIR /e2e
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
CMD ["pytest", "-q", "-p", "no:cacheprovider"]
