"""Entry point: `python main.py` or `uvicorn main:app --host 0.0.0.0 --port 8000`."""

import logging
import os

import uvicorn

from app.main import create_app

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
app = create_app()

if __name__ == "__main__":
    uvicorn.run(app, host=os.environ.get("AQUASUN_HOST", "0.0.0.0"),
                port=int(os.environ.get("AQUASUN_PORT", "8000")))
