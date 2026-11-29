import os
from flask import Flask, jsonify, request
from flask_cors import CORS
from dotenv import load_dotenv
from humanizer import humanize

load_dotenv()
app = Flask(__name__)
CORS(app, resources={r"/api/*": {"origins": ["http://localhost:3000", "http://127.0.0.1:3000"]}})
app.config["MAX_CONTENT_LENGTH"] = 1 * 1024 * 1024

@app.get("/api/health")
def health():
    return jsonify({"status": "ok", "version": "1.0.0"})

@app.post("/api/humanize")
def humanize_route():
    data = request.get_json(silent=True) or {}
    text = data.get("text", "")
    if not isinstance(text, str) or not text.strip():
        return jsonify({"error": "Please enter some text."}), 400
    if len(text) > 30000:
        return jsonify({"error": "Please keep the input under 30,000 characters."}), 400
    provider = data.get("provider", "openai")
    if provider not in ("openai", "ollama"):
        return jsonify({"error": "Provider must be openai or ollama."}), 400
    tone = data.get("tone", "natural")
    if tone not in ("natural", "simpler", "academic", "casual", "professional"):
        return jsonify({"error": "Invalid tone."}), 400
    review_citations = data.get("review_citations", False)
    if not isinstance(review_citations, bool):
        return jsonify({"error": "review_citations must be a boolean."}), 400
    try:
        temperature = float(data.get("temperature", 0.72))
        passes = int(data.get("passes", 3))
        if not 0.4 <= temperature <= 1.0:
            raise ValueError("Temperature must be between 0.4 and 1.0.")
        if passes not in (1, 2, 3):
            raise ValueError("Passes must be 1, 2, or 3.")
        model = data.get("model") or None
        result = humanize(text, provider, model, tone, temperature, passes, include_citation_review=review_citations)
        return jsonify(result)
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400
    except Exception as exc:
        return jsonify({"error": str(exc)}), 500

if __name__ == "__main__":
    app.run(host=os.getenv("FLASK_HOST", "127.0.0.1"), port=int(os.getenv("FLASK_PORT", "5000")), debug=False)
