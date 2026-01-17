# init_db.py
from ngo_app import app
from ngo_backend import db, NGO, User, AOI
import json

with app.app_context():
    db.create_all()
    ngo = NGO.query.filter_by(name="Demo NGO").first()
    if not ngo:
        ngo = NGO(
            name="Demo NGO",
            description="Hackathon demo NGO",
            area="Bengaluru Rural",
            country="India",
            latitude=12.94,
            longitude=77.56,
            contact_phone="+91-99999-00000",
            website="https://demo.ngo",
            address="Demo Park, Bangalore"
        )
        db.session.add(ngo)
        db.session.commit()

    user = User.query.filter_by(username="demo").first()
    if not user:
        user = User(username="demo", email="demo@example.com", ngo_id=ngo.id, is_admin=True)
        user.set_password("demo123")
        db.session.add(user)
        db.session.commit()

    if AOI.query.filter_by(ngo_id=ngo.id).count() == 0:
        sample_geojson = {
            "type": "Feature",
            "properties": {},
            "geometry": {
                "type": "Polygon",
                "coordinates": [[
                    [77.55, 12.93],
                    [77.55, 12.95],
                    [77.57, 12.95],
                    [77.57, 12.93],
                    [77.55, 12.93]
                ]]
            }
        }
        aoi = AOI(name="Sample Park", ngo_id=ngo.id, geojson=json.dumps(sample_geojson))
        db.session.add(aoi)
        db.session.commit()

    print("DB initialized. Demo user -> username: demo  password: demo123")
