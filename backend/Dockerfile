FROM python:3.12-slim

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

EXPOSE 5000

CMD ["sh", "-c", "flask --app 'app:create_app()' db upgrade && flask --app 'app:create_app()' seed-demo && gunicorn -w 2 -b 0.0.0.0:${PORT:-5000} 'app:create_app()'"]
