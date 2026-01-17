# populate_demo_data.py
# Safely populate the Demo NGO row and sample AOIs with demo profile data.
# Run while the Flask app is NOT running.

from ngo_app import app
from ngo_backend import db, NGO, User, AOI, clear_aoi_cache
import json
import os

with app.app_context():
    # ensure DB/tables exist
    db.create_all()

    # Find or create Demo NGO
    ngo = NGO.query.filter_by(name="Demo NGO").first()
    if not ngo:
        ngo = NGO(name="Demo NGO")
        db.session.add(ngo)
        db.session.commit()
        print("Created new Demo NGO row.")

    # Update demo NGO profile fields to good demo values
    ngo.description = "Hackathon demo NGO — shows profile, map and AOIs."
    ngo.area = "Bengaluru Rural"
    ngo.country = "India"
    ngo.latitude = 12.945  # demo coordinates (Bengaluru area)
    ngo.longitude = 77.565
    ngo.contact_phone = "+91-99999-00000"
    ngo.website = "https://demo.ngo"
    ngo.address = "Demo Park, Bengaluru"

    db.session.commit()
    print("Demo NGO profile updated with address, coords and contact.")

    # Ensure demo user exists and is attached to this NGO
    demo_user = User.query.filter_by(username="demo").first()
    if not demo_user:
        demo_user = User(username="demo", email="demo@example.com", ngo_id=ngo.id, is_admin=True)
        demo_user.set_password("demo123")
        db.session.add(demo_user)
        db.session.commit()
        print("Created demo user (demo / demo123)")
    else:
        if demo_user.ngo_id != ngo.id:
            demo_user.ngo_id = ngo.id
            db.session.commit()
            print("Attached existing demo user to Demo NGO")

    # Remove existing sample AOIs for this NGO (keep others if present) and add 3 clear AOIs
    existing = AOI.query.filter_by(ngo_id=ngo.id).all()
    for e in existing:
        # optional: keep them, but we'll update for consistency
        db.session.delete(e)
    db.session.commit()
    print("Cleared existing AOIs for Demo NGO (to reset demo set).")

    # AOI 1: Sample Park (small polygon near ngo coords)
    sample_geojson_1 = {
        "type": "Feature",
        "properties": {},
        "geometry": {
            "type": "Polygon",
            "coordinates": [[
                [77.56, 12.944],
                [77.56, 12.946],
                [77.57, 12.946],
                [77.57, 12.944],
                [77.56, 12.944]
            ]]
        }
    }

    # AOI 2: Buffer Park (slightly bigger)
    sample_geojson_2 = {
        "type": "Feature",
        "properties": {},
        "geometry": {
            "type": "Polygon",
            "coordinates": [[
                [77.562, 12.942],
                [77.562, 12.948],
                [77.574, 12.948],
                [77.574, 12.942],
                [77.562, 12.942]
            ]]
        }
    }

    # AOI 3: Far-away mock AOI (to show multiple entries)
    sample_geojson_3 = {
        "type": "Feature",
        "properties": {},
        "geometry": {
            "type": "Polygon",
            "coordinates": [[
                [77.58, 12.90],
                [77.58, 12.905],
                [77.585, 12.905],
                [77.585, 12.90],
                [77.58, 12.90]
            ]]
        }
    }

    # Create AOI rows with thresholds tuned for demo
    aois = [
        ("Sample Park", sample_geojson_1, 0.10),   # sensitive threshold (0.10)
        ("Buffer Park", sample_geojson_2, 0.20),   # slightly less sensitive
        ("Demo Outlier", sample_geojson_3, 0.15)   # default-ish
    ]

    for name, geojson_obj, thr in aois:
        a = AOI(name=name, ngo_id=ngo.id, geojson=json.dumps(geojson_obj), threshold=float(thr))
        db.session.add(a)
    db.session.commit()
    print("Added 3 demo AOIs for Demo NGO.")

    # Clear NDVI cache files for these AOIs (safe to run)
    ndvi_cache_dir = "ndvi_cache"
    if os.path.isdir(ndvi_cache_dir):
        # remove any cache files whose filename hash matches the AOI geojson hashes
        for a in AOI.query.filter_by(ngo_id=ngo.id).all():
            clear_aoi_cache(a)
        print("Cleared NDVI cache files for Demo AOIs (if any).")

    print("Demo population complete. Restart your Flask app and open /dashboard.")
