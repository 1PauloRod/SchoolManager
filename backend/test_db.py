import os
import django
import psycopg

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "school.settings")
django.setup()

from django.conf import settings

db = settings.DATABASES["default"]


try:
    conn = psycopg.connect(
        dbname=db["NAME"],
        user=db["USER"],
        password=db["PASSWORD"],
        host="127.0.0.1",
        port=db["PORT"]
    )

    print("CONEXÃO OK!")

    conn.close()

except Exception as e:
    print("ERRO:", repr(e))
