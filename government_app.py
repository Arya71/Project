# government_app.py

import os
import json
from flask import Flask, render_template, request, redirect, url_for, flash, jsonify
from flask_login import LoginManager, login_user, login_required, logout_user, current_user

# --- DB Import ---
from ngo_backend import db, NGO, GovernmentUser

app = Flask(__name__,
            static_folder="static",
            template_folder="templates")

# --- Explicit & Absolute Database Path ---
BASE_DIR = os.path.abspath(os.path.dirname(__file__))
DATABASE_PATH = os.path.join(BASE_DIR, "ngo_dashboard.db")
app.config["SQLALCHEMY_DATABASE_URI"] = f"sqlite:///{DATABASE_PATH}"
# --- END MODIFICATION ---

app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False
app.config["SECRET_KEY"] = os.environ.get("FLASK_SECRET_KEY_GOV", "dev-secret-gov")

db.init_app(app)

login_manager = LoginManager()
login_manager.login_view = "login"
login_manager.init_app(app)

@login_manager.user_loader
def load_user(user_id):
    return GovernmentUser.query.get(int(user_id))

# --- Routes ---

@app.route("/")
def index():
    if current_user.is_authenticated:
        return redirect(url_for("dashboard"))
    return redirect(url_for("login"))

@app.route("/login", methods=["GET", "POST"])
def login():
    if request.method == "POST":
        username = request.form.get("username", "").strip()
        password = request.form.get("password", "").strip()
        user = GovernmentUser.query.filter_by(username=username).first()
        if user and user.check_password(password):
            login_user(user)
            return redirect(url_for("dashboard"))
        flash("Invalid username or password.", "danger")
    return render_template("government/login.html")

@app.route("/logout")
@login_required
def logout():
    logout_user()
    return redirect(url_for("login"))

@app.route("/dashboard")
@login_required
def dashboard():
    return render_template("government/dashboard.html")

# --- API Endpoints ---

@app.route("/api/ngos", methods=["GET"])
@login_required
def api_list_ngos():
    try:
        ngos = NGO.query.all()
        total_aois = sum(len(n.aois) for n in ngos)
        
        result = [{
            "id": ngo.id,
            "name": ngo.name,
            "area": ngo.area,
            "country": ngo.country,
            "latitude": ngo.latitude,
            "longitude": ngo.longitude,
            "aoi_count": len(ngo.aois)
        } for ngo in ngos]
            
        stats = {"total_ngos": len(ngos), "total_aois": total_aois}
        return jsonify({"ok": True, "ngos": result, "stats": stats})
    except Exception as e:
        print(f"Error in /api/ngos: {e}")
        return jsonify({"ok": False, "error": "An internal server error occurred."}), 500

# --- Main ---
if __name__ == "__main__":
    print("--- Government App Starting ---")
    with app.app_context():
        print("Checking and updating database schema if necessary...")
        # This command is safe and will not delete existing data.
        # It only adds missing tables like 'government_user'.
        db.create_all()
        print("✅ Database is ready.")
    
    print(f"Starting server on http://127.0.0.1:5003")
    app.run(debug=True, port=5003)

