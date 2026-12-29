FROM python:3.13-alpine
ARG BUILD_VERSION=dev
ARG BUILD_ARCH=amd64
RUN pip install --no-cache-dir --root-user-action=ignore aiohttp==3.14.5
COPY panel.py /panel.py
COPY integracja /integracja
ENV WERSJA=${BUILD_VERSION} PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
LABEL io.hass.version="${BUILD_VERSION}" io.hass.arch="${BUILD_ARCH}" io.hass.type="app"
CMD ["python", "/panel.py"]
