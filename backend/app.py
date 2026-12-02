import logging

from flask import Flask, jsonify
from flask_cors import CORS
from werkzeug.exceptions import HTTPException, RequestEntityTooLarge

from config import load_config
from database import initialize_history_database
from routes.health import api as health_api
from routes.export import api as export_api
from routes.history import api as history_api
from routes.humanize import api as humanize_api
from routes.analysis import api as analysis_api


def create_app(test_config=None):
    """Create the Flask application with environment-backed, overridable config."""
    app = Flask(__name__)
    app.config.from_mapping(load_config())
    if test_config:
        app.config.from_mapping(test_config)

    app.extensions["similarity_providers"] = {}
    initialize_history_database(app.config["HISTORY_DATABASE_PATH"])
    app.logger.setLevel(getattr(logging, app.config["LOG_LEVEL"]))
    CORS(
        app,
        resources={
            r"/api/*": {
                "origins": app.config["CORS_ORIGINS"],
                "methods": ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
                "allow_headers": ["Content-Type"],
            }
        },
    )
    app.register_blueprint(health_api)
    app.register_blueprint(humanize_api)
    app.register_blueprint(history_api)
    app.register_blueprint(export_api)
    app.register_blueprint(analysis_api)

    @app.errorhandler(RequestEntityTooLarge)
    def handle_request_too_large(_error):
        return jsonify({"error": "Request body is too large."}), 413

    @app.errorhandler(HTTPException)
    def handle_http_error(error):
        return jsonify({"error": error.description}), error.code

    @app.errorhandler(Exception)
    def handle_unexpected_error(error):
        # Never log request bodies, provider errors, or user text.
        app.logger.error("Unhandled API error (type=%s)", type(error).__name__)
        return jsonify({"error": "An internal error occurred."}), 500

    return app


app = create_app()


if __name__ == "__main__":
    app.run(
        host=app.config["FLASK_HOST"],
        port=app.config["FLASK_PORT"],
        debug=False,
    )
