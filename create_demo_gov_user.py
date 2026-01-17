# create_demo_gov_user.py
from government_app import app
from ngo_backend import db, GovernmentUser

# Make sure to run this within the application context
with app.app_context():
    # This ensures all tables, including the new 'government_user' table, are created
    db.create_all()

    # Check if a user with the username 'govadmin' already exists to prevent duplicates
    if not GovernmentUser.query.filter_by(username='govadmin').first():
        print("Creating demo government user...")
        
        # Create a new instance of the GovernmentUser
        gov_user = GovernmentUser(
            username='govadmin',
            email='gov@example.com',
            agency='National Forest Authority' # You can customize this
        )
        
        # Set a secure password using the method defined in your model
        gov_user.set_password('govpass123')
        
        # Add the new user to the database session and commit the changes
        db.session.add(gov_user)
        db.session.commit()
        
        print("\n" + "="*40)
        print("✅ Demo government user created successfully!")
        print(f"   Username: govadmin")
        print(f"   Password: govpass123")
        print("="*40 + "\n")
    else:
        print("\n" + "="*40)
        print("ℹ️ Demo government user 'govadmin' already exists.")
        print("   No new user was created.")
        print("="*40 + "\n")

