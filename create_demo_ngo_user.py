# create_demo_ngo_user.py
from ngo_app import app
from ngo_backend import db, NGO, User

with app.app_context():
    db.create_all()
    ngo = NGO.query.filter_by(name="Green Watch").first()
    if not ngo:
        ngo = NGO(name="Green Watch", description="Another demo NGO", area="Karnataka", country="India", latitude=12.97, longitude=77.59, contact_phone="+91-9876543210", website="https://greenwatch.example")
        db.session.add(ngo)
        db.session.commit()
    user = User.query.filter_by(username="greenadmin").first()
    if not user:
        user = User(username="greenadmin", email="green@example.com", ngo_id=ngo.id, is_admin=True)
        user.set_password("green123")
        db.session.add(user)
        db.session.commit()
    print("Created Green Watch / greenadmin / green123 (if not existed)")
