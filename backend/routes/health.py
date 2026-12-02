from flask import Blueprint, jsonify


api = Blueprint("health_api", __name__, url_prefix="/api")


@api.get("/health")
def health():
    return jsonify({"status": "ok", "version": "1.0.0"})
